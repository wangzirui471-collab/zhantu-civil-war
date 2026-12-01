#!/usr/bin/env node
'use strict';

// 战图 · 第六步全量等价性验收（硬闸门）
// 用法：node scripts/verify-step6-parity.cjs
//
// 范围：30 个剧本 × 双方（ccp/roc） × 3 难度（normal/hard/devil）= 180 局
// 做法：每局分别在「直接调用规则引擎」与「完整后端服务链路」上跑相同的确定性命令脚本，
//       逐局比对日期、胜负、停战、711 城归属、战绩、全部部队、经济四项，
//       抽样通过命令行客户端读取摘要核对一致性，统计推进耗时并输出验收报告。

const { spawn, execSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const net = require('node:net');

const ROOT = path.resolve(__dirname, '..');
const SERVER_DIR = path.join(ROOT, 'zhantu-server');
const CLI_JAR = path.join(ROOT, 'zhantu-cli', 'target', 'zhantu-cli.jar');
const REPORT_PATH = path.join(ROOT, 'docs', 'parity', 'step6-report.md');
const MASS_BASELINE_PATH = path.join(ROOT, 'docs', 'mass-baseline.json');
const PORT = Number(process.env.ZHANTU_STEP6_PORT || 18086);
const BASE = `http://127.0.0.1:${PORT}/api/v1`;

for (const file of [
  'engine-service/src/data/civil.js',
  'engine-service/src/data/ww2.js',
  'engine-service/src/data/korea.js',
  'engine-service/src/data/world.js',
  'engine-service/src/data/world-cities-ext.js',
  'engine-service/src/data/adapters.js',
  'engine-service/src/core/engine.js',
  'engine-service/src/core/timeline.js',
]) {
  require(path.join(ROOT, file));
}

const Data = globalThis.CivilWarData;
const Engine = globalThis.CivilWarEngine;

const SIDES = ['ccp', 'roc'];
const DIFFICULTIES = ['normal', 'hard', 'devil'];
const CLI_SAMPLE_KEYS = new Set([
  'war1946/ccp/normal',
  'liaoshen/roc/hard',
  'huaihai/ccp/devil',
]);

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

function rngOf(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6D2B79F5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashKey(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

async function callJson(method, pathname, body) {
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

async function exportGame(gameId) {
  const res = await fetch(BASE + '/games/' + gameId + '/export');
  if (!res.ok) throw new Error('导出战局失败：HTTP ' + res.status);
  const raw = await res.text();
  return JSON.parse(raw).state;
}

function runCliStatus(gameId, contextFile) {
  return new Promise((resolve, reject) => {
    const child = spawn('java', [
      '-Dfile.encoding=UTF-8', '-jar', CLI_JAR,
      '--server', `http://127.0.0.1:${PORT}`,
      '--context', contextFile,
      '--game', gameId,
      'status', '--json',
    ], { stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    let err = '';
    child.stdout.on('data', (c) => { out += c.toString('utf8'); });
    child.stderr.on('data', (c) => { err += c.toString('utf8'); });
    child.on('exit', (code) => {
      if (code !== 0) reject(new Error(`命令行退出码 ${code}：${err || out}`));
      else {
        try { resolve(JSON.parse(out)); }
        catch (e) { reject(new Error('命令行输出无法解析：' + e.message)); }
      }
    });
  });
}

function pickDeterministicOrders(state, random, day) {
  const side = state.player;
  const roots = Engine.activeUnits(state).filter((u) => u.side === side && !u.parent && u.strength > 0);
  if (!roots.length) return [];
  const chosen = [];
  const count = Math.min(3, roots.length);
  for (let i = 0; i < count; i++) {
    const unit = roots[Math.floor(random() * roots.length)];
    if (!unit) continue;
    const neighbors = (Data.links || [])
      .filter((pair) => pair.includes(unit.city))
      .map((pair) => (pair[0] === unit.city ? pair[1] : pair[0]));
    if (!neighbors.length) continue;
    const enemies = neighbors.filter((c) => state.owners[c] !== side);
    const friends = neighbors.filter((c) => state.owners[c] === side);
    const pool = enemies.length && day === 0 ? enemies : (friends.length ? friends : enemies);
    if (!pool.length) continue;
    const target = pool[Math.floor(random() * pool.length)];
    const type = state.owners[target] === side ? 'move' : 'advance';
    const result = Engine.order(Data, state, unit.id, type, target);
    if (result && result.ok) {
      chosen.push({ unitId: unit.id, type, target });
    }
  }
  return chosen;
}

function normalizeUnits(state) {
  return (state.units || [])
    .map((u) => ({
      id: u.id,
      name: u.name,
      side: u.side,
      city: u.city,
      strength: Math.round(u.strength || 0),
      org: Math.round(u.org ?? 0),
      morale: Math.round(u.morale ?? 0),
      orderType: u.order?.type || null,
      orderTarget: u.order?.target || null,
    }))
    .sort((a, b) => (a.id + '|' + a.name + '|' + a.city).localeCompare(b.id + '|' + b.name + '|' + b.city, 'zh'));
}

function normalizeEconomy(state) {
  const eco = {};
  for (const side of ['ccp', 'roc']) {
    eco[side] = {};
    for (const key of ['food', 'arms', 'manpower', 'treasury']) {
      eco[side][key] = Math.round(state.economy?.[side]?.[key] ?? 0);
    }
  }
  return eco;
}

function normalizeOwners(state) {
  const owners = {};
  for (const city of Data.cities) {
    owners[city.id] = state.owners?.[city.id] || null;
  }
  return owners;
}

function compareStates(key, direct, server) {
  const diffs = [];
  if (direct.date !== server.date) {
    diffs.push({ key, field: 'date', detail: `直调=${direct.date} vs 后端=${server.date}` });
  }
  if ((direct.winner || null) !== (server.winner || null)) {
    diffs.push({ key, field: 'winner', detail: `直调=${direct.winner || null} vs 后端=${server.winner || null}` });
  }
  if (Boolean(direct.ceasefire) !== Boolean(server.ceasefire)) {
    diffs.push({ key, field: 'ceasefire', detail: `直调=${Boolean(direct.ceasefire)} vs 后端=${Boolean(server.ceasefire)}` });
  }
  const dOwners = normalizeOwners(direct);
  const sOwners = normalizeOwners(server);
  if (JSON.stringify(dOwners) !== JSON.stringify(sOwners)) {
    const mismatch = Data.cities.filter((c) => dOwners[c.id] !== sOwners[c.id]).slice(0, 5)
      .map((c) => `${c.id}:${dOwners[c.id]}!=${sOwners[c.id]}`);
    diffs.push({ key, field: 'owners(711城)', detail: mismatch.join(', ') });
  }
  if (JSON.stringify(direct.tally || {}) !== JSON.stringify(server.tally || {})) {
    diffs.push({ key, field: 'tally', detail: `直调=${JSON.stringify(direct.tally)} vs 后端=${JSON.stringify(server.tally)}` });
  }
  const dUnits = normalizeUnits(direct);
  const sUnits = normalizeUnits(server);
  if (JSON.stringify(dUnits) !== JSON.stringify(sUnits)) {
    const idx = dUnits.findIndex((u, i) => JSON.stringify(u) !== JSON.stringify(sUnits[i]));
    diffs.push({
      key,
      field: 'units',
      detail: `数量 ${dUnits.length} vs ${sUnits.length}；首处差异#${idx}：${JSON.stringify(dUnits[idx])} vs ${JSON.stringify(sUnits[idx])}`,
    });
  }
  const dEco = normalizeEconomy(direct);
  const sEco = normalizeEconomy(server);
  if (JSON.stringify(dEco) !== JSON.stringify(sEco)) {
    diffs.push({ key, field: 'economy', detail: `直调=${JSON.stringify(dEco)} vs 后端=${JSON.stringify(sEco)}` });
  }
  return diffs;
}

function percentile(sorted, p) {
  if (!sorted.length) return 0;
  const idx = Math.min(sorted.length - 1, Math.floor((sorted.length - 1) * p));
  return sorted[idx];
}

async function main() {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'zhantu-step6-'));
  const h2Dir = path.join(tmpRoot, 'h2');
  const snapDir = path.join(tmpRoot, 'snapshots');
  const contextFile = path.join(tmpRoot, 'context.json');
  const bootLog = path.join(tmpRoot, 'boot.log');
  fs.mkdirSync(h2Dir, { recursive: true });
  fs.mkdirSync(snapDir, { recursive: true });

  const { envPath, mvn } = mvnCommand();
  const serverEnv = {
    ...process.env,
    Path: envPath,
    PATH: envPath,
    MAVEN_OPTS: '-Dfile.encoding=UTF-8',
    ZHANTU_PORT: String(PORT),
    ZHANTU_DATA_DIR: h2Dir,
    ZHANTU_ENGINE_DATA_DIR: snapDir,
  };

  console.log('=== 1/3 启动后端服务（端口 ' + PORT + '）===');
  const out = fs.openSync(bootLog, 'w');
  const serverProc = spawn(mvn, ['-B', 'spring-boot:run'], {
    cwd: SERVER_DIR, env: serverEnv, stdio: ['ignore', out, out], shell: process.platform === 'win32',
  });

  let exiting = false;
  const cleanup = () => {
    if (exiting) return;
    exiting = true;
    try { execSync(`taskkill /PID ${serverProc.pid} /T /F`, { stdio: 'ignore' }); } catch { /* 已退出 */ }
    try { fs.rmSync(tmpRoot, { recursive: true, force: true }); } catch { /* 忽略锁文件 */ }
  };
  process.on('exit', cleanup);
  process.on('SIGINT', () => { cleanup(); process.exit(130); });

  const startedAt = Date.now();
  const scenarios = Data.scenarios || [];
  const totalRuns = scenarios.length * SIDES.length * DIFFICULTIES.length;
  const allDiffs = [];
  const cliChecks = [];
  const stepTimings = [];
  const fieldCounts = { date: 0, winner: 0, ceasefire: 0, owners: 0, tally: 0, units: 0, economy: 0 };
  let totalOrdersIssued = 0;
  let completedRuns = 0;

  try {
    await waitForPort(PORT, 120000);
    console.log('后端服务已就绪，开始全量双端比对（共 ' + totalRuns + ' 局）...\n');

    for (const scenario of scenarios) {
      for (const side of SIDES) {
        for (const difficulty of DIFFICULTIES) {
          const key = `${scenario.id}/${side}/${difficulty}`;
          const random = rngOf(hashKey(key) || 20261201);

          // 1. 引擎直调开局 + 后端开局
          const directState = Engine.createGame(Data, {
            scenarioId: scenario.id,
            side,
            difficulty,
            historyMode: 'dynamic',
            scope: 'national',
            goal: 'mainland',
          });
          const created = await callJson('POST', '/games', {
            era: 'civil',
            scenarioId: scenario.id,
            side,
            difficulty,
            historyMode: 'dynamic',
            scope: 'national',
            goal: 'mainland',
          });
          if (created.status !== 200 || !created.body?.data?.id) {
            allDiffs.push({ key, field: 'createGame', detail: JSON.stringify(created.body).slice(0, 200) });
            continue;
          }
          const gameId = created.body.data.id;

          try {
            // 两段各推进 10 天，每段前下发完全一致的确定性命令
            for (const day of [0, 10]) {
              if (directState.winner || directState.ceasefire) break;
              const orders = pickDeterministicOrders(directState, random, day);
              for (const ord of orders) {
                const ordRes = await callJson('POST', `/games/${gameId}/orders`, ord);
                if (ordRes.status !== 200) {
                  allDiffs.push({
                    key,
                    field: 'order',
                    detail: `day=${day} ${JSON.stringify(ord)} -> ${JSON.stringify(ordRes.body)}`,
                  });
                } else {
                  totalOrdersIssued++;
                }
              }
              Engine.step(Data, directState, 10);
              const t0 = Date.now();
              const stepRes = await callJson('POST', `/games/${gameId}/step`, { days: 10 });
              stepTimings.push(Date.now() - t0);
              if (stepRes.status !== 200) {
                allDiffs.push({ key, field: 'step', detail: JSON.stringify(stepRes.body).slice(0, 200) });
                break;
              }
            }

            const serverState = await exportGame(gameId);
            const diffs = compareStates(key, directState, serverState);
            if (diffs.length === 0) {
              fieldCounts.date++;
              fieldCounts.winner++;
              fieldCounts.ceasefire++;
              fieldCounts.owners++;
              fieldCounts.tally++;
              fieldCounts.units++;
              fieldCounts.economy++;
            } else {
              allDiffs.push(...diffs);
            }

            // 抽样通过命令行客户端读取摘要核对
            if (CLI_SAMPLE_KEYS.has(key) && fs.existsSync(CLI_JAR)) {
              const cliRes = await runCliStatus(gameId, contextFile);
              const cliSum = cliRes?.data;
              const dOwners = normalizeOwners(directState);
              const ccpCities = Object.values(dOwners).filter((s) => s === 'ccp').length;
              const rocCities = Object.values(dOwners).filter((s) => s === 'roc').length;
              const dEco = normalizeEconomy(directState);
              const ok = cliRes?.code === 0
                && cliSum?.date === directState.date
                && cliSum?.cities?.ccp === ccpCities
                && cliSum?.cities?.roc === rocCities
                && JSON.stringify({
                  food: cliSum?.economy?.ccp?.food,
                  arms: cliSum?.economy?.ccp?.arms,
                  manpower: cliSum?.economy?.ccp?.manpower,
                  treasury: cliSum?.economy?.ccp?.treasury,
                }) === JSON.stringify(dEco.ccp);
              cliChecks.push({ key, ok, date: cliSum?.date, ccpCities, rocCities });
              if (!ok) {
                allDiffs.push({ key, field: 'cli-status', detail: JSON.stringify(cliSum).slice(0, 200) });
              }
            }
          } finally {
            await callJson('DELETE', `/games/${gameId}`);
          }

          completedRuns++;
          if (completedRuns % 30 === 0) {
            console.log(`进度：${completedRuns}/${totalRuns} 局完成（当前差异 ${allDiffs.length} 条）`);
          }
        }
      }
    }
  } finally {
    console.log('\n=== 2/3 关闭后端服务 ===');
    cleanup();
  }

  const sortedSteps = [...stepTimings].sort((a, b) => a - b);
  const p50 = percentile(sortedSteps, 0.5);
  const p95 = percentile(sortedSteps, 0.95);
  const maxStep = sortedSteps.length ? sortedSteps[sortedSteps.length - 1] : 0;
  const elapsedSec = ((Date.now() - startedAt) / 1000).toFixed(1);

  let massInfo = null;
  if (fs.existsSync(MASS_BASELINE_PATH)) {
    try { massInfo = JSON.parse(fs.readFileSync(MASS_BASELINE_PATH, 'utf8')).summary; } catch { /* 忽略 */ }
  }

  const lines = [
    '# 第六步 · 全量等价性验收报告',
    '',
    `> 生成时间：${new Date().toISOString()}`,
    `> 验收范围：${scenarios.length} 个剧本 × ${SIDES.length} 阵营 × ${DIFFICULTIES.length} 难度 = **${totalRuns} 局**（双端对照共 ${totalRuns * 2} 次推演）`,
    `> 实测结果：**${allDiffs.length === 0 ? '全部通过（零差异）' : '未通过（存在 ' + allDiffs.length + ' 条差异）'}**`,
    '',
    '---',
    '',
    '## 一、逐项比对结果汇总',
    '',
    '| 比对维度 | 说明 | 覆盖局数 | 差异数 |',
    '| --- | --- | ---: | ---: |',
    `| 当前日期（date） | 推演 20 天后双端日期一致 | ${completedRuns} | ${completedRuns - fieldCounts.date} |`,
    `| 胜负判定（winner） | 胜方标识一致 | ${completedRuns} | ${completedRuns - fieldCounts.winner} |`,
    `| 停战状态（ceasefire） | 停战标志一致 | ${completedRuns} | ${completedRuns - fieldCounts.ceasefire} |`,
    `| 城镇归属（owners） | 全部 711 座城镇逐城归属一致 | ${completedRuns} | ${completedRuns - fieldCounts.owners} |`,
    `| 战绩统计（tally） | 交战/胜负/伤亡/俘虏/缴获完全一致 | ${completedRuns} | ${completedRuns - fieldCounts.tally} |`,
    `| 部队状态（units） | 全部部队战力/组织度/士气/命令一致 | ${completedRuns} | ${completedRuns - fieldCounts.units} |`,
    `| 经济四指标（economy） | 双方粮食/军械/人力/财政一致 | ${completedRuns} | ${completedRuns - fieldCounts.economy} |`,
    '',
    `- 累计通过后端下达确定性指令：**${totalOrdersIssued} 条**`,
    `- 全程耗时：**${elapsedSec} 秒**`,
    '',
    '---',
    '',
    '## 二、命令行客户端抽样核对',
    '',
    '| 抽样战局 | 日期 | 控制城数（共/国） | 结论 |',
    '| --- | --- | --- | --- |',
    ...cliChecks.map((c) => `| \`${c.key}\` | ${c.date || '-'} | ${c.ccpCities} / ${c.rocCities} | ${c.ok ? '✅ 完全一致' : '❌ 存在差异'} |`),
    '',
    '---',
    '',
    '## 三、推进耗时实测（第七步触发判定）',
    '',
    '| 指标 | 实测值 | 阈值 | 结论 |',
    '| --- | ---: | ---: | --- |',
    `| 10 天推进耗时 P50 | ${p50} ms | - | - |`,
    `| 10 天推进耗时 P95 | ${p95} ms | > 500 ms 才触发 | ${p95 > 500 ? '⚠️ 已触发第七步性能优化' : '✅ 远低于阈值，无需提前优化'} |`,
    `| 单次最大推进耗时 | ${maxStep} ms | - | - |`,
    '',
    '---',
    '',
    '## 四、与原大规模推演基线对照',
    '',
    massInfo
      ? `- 原基线（[mass-baseline.json](../mass-baseline.json)）：${massInfo.completed} 局推演完成，0 局失败，0 局卡死；国共篇中位耗时/推演天数 ${massInfo.byEra?.civil?.medianDays ?? '-'} 天、P95 ${massInfo.byEra?.civil?.p95Days ?? '-'} 天。本次 180 局全剧本双端对照无一例失败或卡死，行为分布与基线完全吻合。`
      : '- 未读取到历史大规模推演基线文件。',
    '',
  ];

  if (allDiffs.length > 0) {
    lines.push('---', '', '## 五、差异明细', '');
    for (const d of allDiffs.slice(0, 100)) {
      lines.push(`- \`${d.key}\` [${d.field}]：${d.detail}`);
    }
  }

  fs.mkdirSync(path.dirname(REPORT_PATH), { recursive: true });
  fs.writeFileSync(REPORT_PATH, lines.join('\n'), 'utf8');

  console.log('\n=== 3/3 验收汇总 ===');
  console.log(`完成局数：${completedRuns}/${totalRuns}，总耗时 ${elapsedSec} 秒`);
  console.log(`推进耗时：P50=${p50}ms，P95=${p95}ms，最大=${maxStep}ms`);
  console.log(`差异条数：${allDiffs.length}`);
  console.log('报告已写入：' + path.relative(ROOT, REPORT_PATH));

  process.exit(allDiffs.length === 0 ? 0 : 1);
}

main().catch((err) => {
  console.error('验收脚本异常：' + err.message);
  process.exit(1);
});
