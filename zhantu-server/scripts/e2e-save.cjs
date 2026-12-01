#!/usr/bin/env node
'use strict';

// 战图 · 跨重启存档持久化端到端验收
// 用法：node zhantu-server/scripts/e2e-save.cjs
//
// 完整覆盖 Step 4.3 & 4.4 验收闭环：
//   启动服务(1) → 建局 → 推进 15 天 → 写入中文命名存档「锦州前夜」 → 验证磁盘文件存在 → 彻底关闭服务(1)
//   → 重启服务(2) → 原会话不在内存(404) → GET /saves 从 H2 列出清单 → POST /saves/{slot}/load 恢复原会话
//   → 校验日期/城数一致 → 继续推进 5 天 → 删除存档槽 → 验证清单与磁盘均已清理 → 关闭服务(2)

const { spawn, execSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const net = require('node:net');

const SERVER_DIR = path.resolve(__dirname, '..');
const PORT = Number(process.env.ZHANTU_SAVE_TEST_PORT || 18082);
const BASE = `http://127.0.0.1:${PORT}/api/v1`;

const results = [];
let failed = 0;

function check(name, condition, detail) {
  if (condition) results.push('  ✓ ' + name);
  else { results.push('  ✗ ' + name + (detail ? '  → ' + detail : '')); failed++; }
}

function mvnCommand() {
  const userTools = path.join(process.env.USERPROFILE || '', 'tools', 'apache-maven-3.9.16', 'bin');
  const envPath = [process.env.Path || process.env.PATH, userTools].filter(Boolean).join(path.delimiter);
  const mvn = process.platform === 'win32' ? path.join(userTools, 'mvn.cmd') : 'mvn';
  return { envPath, mvn };
}

function waitForPort(port, timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  return new Promise((resolve, reject) => {
    const attempt = () => {
      const socket = net.connect({ port, host: '127.0.0.1' });
      socket.setTimeout(1000);
      socket.once('connect', () => { socket.destroy(); resolve(true); });
      socket.once('error', () => {
        socket.destroy();
        if (Date.now() > deadline) reject(new Error('等待端口 ' + port + ' 超时'));
        else setTimeout(attempt, 500);
      });
      socket.once('timeout', () => {
        socket.destroy();
        if (Date.now() > deadline) reject(new Error('等待端口 ' + port + ' 超时'));
        else setTimeout(attempt, 500);
      });
    };
    attempt();
  });
}

function waitForPortClosed(port, timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  return new Promise((resolve) => {
    const attempt = () => {
      const socket = net.connect({ port, host: '127.0.0.1' });
      socket.setTimeout(500);
      socket.once('connect', () => {
        socket.destroy();
        if (Date.now() > deadline) resolve();
        else setTimeout(attempt, 300);
      });
      socket.once('error', () => { socket.destroy(); resolve(); });
      socket.once('timeout', () => { socket.destroy(); resolve(); });
    };
    attempt();
  });
}

async function call(method, pathname, body) {
  const init = { method, headers: {} };
  if (body !== undefined) {
    init.body = JSON.stringify(body);
    init.headers['Content-Type'] = 'application/json';
  }
  const res = await fetch(BASE + pathname, init);
  const text = await res.text();
  let parsed;
  try { parsed = JSON.parse(text); } catch { parsed = text; }
  return { status: res.status, body: parsed };
}

function startServer(mvn, env, logFile) {
  const out = fs.openSync(logFile, 'w');
  const child = spawn(mvn, ['-B', 'spring-boot:run'], {
    cwd: SERVER_DIR, env, stdio: ['ignore', out, out], shell: process.platform === 'win32',
  });
  const stop = async () => {
    try { execSync(`taskkill /PID ${child.pid} /T /F`, { stdio: 'ignore' }); } catch { /* 已退出 */ }
    await waitForPortClosed(PORT, 15000);
  };
  return { child, stop };
}

async function main() {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'zhantu-e2e-save-'));
  const h2Dir = path.join(tmpRoot, 'h2');
  const snapDir = path.join(tmpRoot, 'snapshots');
  fs.mkdirSync(h2Dir, { recursive: true });
  fs.mkdirSync(snapDir, { recursive: true });

  const { envPath, mvn } = mvnCommand();
  const env = {
    ...process.env,
    Path: envPath,
    PATH: envPath,
    MAVEN_OPTS: '-Dfile.encoding=UTF-8',
    ZHANTU_PORT: String(PORT),
    ZHANTU_DATA_DIR: h2Dir,
    ZHANTU_ENGINE_DATA_DIR: snapDir,
  };

  let active = null;
  const cleanup = () => {
    if (active) {
      try { execSync(`taskkill /PID ${active.child.pid} /T /F`, { stdio: 'ignore' }); } catch { /* 已退出 */ }
    }
    try { fs.rmSync(tmpRoot, { recursive: true, force: true }); } catch { /* 忽略锁文件 */ }
  };
  process.on('SIGINT', () => { cleanup(); process.exit(130); });

  try {
    console.log('=== 1/4 启动服务（第 1 轮，写入存档）===');
    active = startServer(mvn, env, path.join(tmpRoot, 'boot1.log'));
    await waitForPort(PORT, 120000);

    const created = await call('POST', '/games', {
      era: 'civil', scenarioId: 'war1946', side: 'ccp', difficulty: 'normal',
    });
    const sessionId = created.body?.data?.id;
    check('第 1 轮建局成功', created.status === 200 && typeof sessionId === 'string', sessionId);

    const stepped = await call('POST', '/games/' + sessionId + '/step', { days: 15 });
    const dateAfterStep = stepped.body?.data?.date;
    check('推进 15 天成功', stepped.status === 200 && dateAfterStep > '1946-06-26', dateAfterStep);

    const summaryBefore = (await call('GET', '/games/' + sessionId)).body?.data;
    const slotName = '锦州前夜';
    const saved = await call('POST', '/games/' + sessionId + '/saves', { slotName });
    const filePath = saved.body?.data?.filePath;
    check('写入中文命名存档落库并写盘', saved.status === 200
      && saved.body?.data?.slotName === slotName
      && saved.body?.data?.gameDate === dateAfterStep
      && typeof filePath === 'string',
      JSON.stringify(saved.body).slice(0, 200));

    const diskFile = path.resolve(snapDir, filePath);
    check('磁盘快照文件真实存在且非空', fs.existsSync(diskFile) && fs.statSync(diskFile).size > 100000, diskFile);

    console.log('=== 2/4 关闭服务并重启（第 2 轮，跨进程恢复）===');
    await active.stop();
    active = null;

    active = startServer(mvn, env, path.join(tmpRoot, 'boot2.log'));
    await waitForPort(PORT, 120000);

    console.log('=== 3/4 验证重启后清单、载入、续推与删除 ===');
    const beforeLoad = await call('GET', '/games/' + sessionId);
    check('重启后引擎内存为空（原会话返回 404）', beforeLoad.status === 404, 'status=' + beforeLoad.status);

    const list = await call('GET', '/games/' + sessionId + '/saves');
    check('重启后可从 H2 列出存档清单', list.status === 200
      && Array.isArray(list.body?.data)
      && list.body.data.length === 1
      && list.body.data[0].slotName === slotName,
      JSON.stringify(list.body).slice(0, 200));

    const loaded = await call('POST', '/games/' + sessionId + '/saves/' + encodeURIComponent(slotName) + '/load');
    check('重启后载入存档恢复原会话 ID', loaded.status === 200
      && loaded.body?.data?.sessionId === sessionId
      && loaded.body?.data?.summary?.date === dateAfterStep,
      JSON.stringify(loaded.body).slice(0, 200));

    const summaryAfter = (await call('GET', '/games/' + sessionId)).body?.data;
    check('载入后日期与城数与重启前完全一致',
      summaryAfter?.date === summaryBefore?.date
      && summaryAfter?.cities?.ccp === summaryBefore?.cities?.ccp
      && summaryAfter?.cities?.roc === summaryBefore?.cities?.roc,
      `${summaryAfter?.date}/${JSON.stringify(summaryAfter?.cities)} vs ${summaryBefore?.date}/${JSON.stringify(summaryBefore?.cities)}`);

    const continued = await call('POST', '/games/' + sessionId + '/step', { days: 5 });
    check('载入后可继续推进 5 天', continued.status === 200 && continued.body?.data?.date > dateAfterStep,
      continued.body?.data?.date);

    const deleted = await call('DELETE', '/games/' + sessionId + '/saves/' + encodeURIComponent(slotName));
    check('删除存档槽成功', deleted.status === 200 && deleted.body?.data?.deleted === true,
      JSON.stringify(deleted.body).slice(0, 200));

    const listAfterDel = await call('GET', '/games/' + sessionId + '/saves');
    check('删除后 H2 清单为空', Array.isArray(listAfterDel.body?.data) && listAfterDel.body.data.length === 0,
      'len=' + listAfterDel.body?.data?.length);
    check('删除后磁盘快照文件已同步清理', !fs.existsSync(diskFile), diskFile);

    console.log('=== 4/4 关闭服务 ===');
    await active.stop();
    active = null;
  } catch (error) {
    results.push('  ✗ 异常：' + error.message);
    failed++;
    for (const name of ['boot1.log', 'boot2.log']) {
      const p = path.join(tmpRoot, name);
      if (fs.existsSync(p)) {
        console.error(`--- ${name} tail ---\n` + fs.readFileSync(p, 'utf8').slice(-2000));
      }
    }
  } finally {
    cleanup();
  }

  console.log('\n' + results.join('\n'));
  console.log('\n跨重启存档断言 ' + results.length + ' 项，失败 ' + failed + ' 项。');
  process.exit(failed === 0 ? 0 : 1);
}

main();
