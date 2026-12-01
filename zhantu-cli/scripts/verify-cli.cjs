#!/usr/bin/env node
'use strict';

// 战图 · 命令行客户端全链路实测脚本
// 用法：node zhantu-cli/scripts/verify-cli.cjs
//
// 自动完成：打包 zhantu-cli → 启动隔离端口 zhantu-server → 逐条调用真实 JAR 验证全部命令 → 关闭服务并清理

const { spawn, execSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const net = require('node:net');

const CLI_DIR = path.resolve(__dirname, '..');
const ROOT = path.resolve(CLI_DIR, '..');
const SERVER_DIR = path.join(ROOT, 'zhantu-server');
const JAR = path.join(CLI_DIR, 'target', 'zhantu-cli.jar');
const PORT = Number(process.env.ZHANTU_CLI_TEST_PORT || 18084);
const SERVER_URL = `http://127.0.0.1:${PORT}`;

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

function runCli(args, contextFile) {
  return new Promise((resolve) => {
    const child = spawn('java', ['-Dfile.encoding=UTF-8', '-jar', JAR, '--server', SERVER_URL, '--context', contextFile, ...args], {
      cwd: CLI_DIR,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (chunk) => { stdout += chunk.toString('utf8'); });
    child.stderr.on('data', (chunk) => { stderr += chunk.toString('utf8'); });
    child.on('exit', (code) => resolve({ code, stdout, stderr }));
  });
}

async function main() {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'zhantu-cli-e2e-'));
  const h2Dir = path.join(tmpRoot, 'h2');
  const snapDir = path.join(tmpRoot, 'snapshots');
  const contextFile = path.join(tmpRoot, 'context.json');
  const bootLog = path.join(tmpRoot, 'boot.log');
  fs.mkdirSync(h2Dir, { recursive: true });
  fs.mkdirSync(snapDir, { recursive: true });

  const { envPath, mvn } = mvnCommand();
  const mvnEnv = {
    ...process.env,
    Path: envPath,
    PATH: envPath,
    MAVEN_OPTS: '-Dfile.encoding=UTF-8',
  };

  console.log('=== 1/4 编译并打包命令行客户端 ===');
  try {
    execSync(`"${mvn}" -B package`, {
      cwd: CLI_DIR, env: mvnEnv, stdio: 'pipe', shell: process.platform === 'win32', encoding: 'utf8',
    });
  } catch (error) {
    const output = (error.stdout || '') + (error.stderr || '');
    console.error(output.slice(-3000));
    throw new Error('命令行客户端编译打包失败');
  }
  if (!fs.existsSync(JAR)) throw new Error('未找到打包产物：' + JAR);
  console.log('打包成功：' + JAR);

  console.log('\n=== 2/4 启动后端服务（端口 ' + PORT + '）===');
  const out = fs.openSync(bootLog, 'w');
  const serverEnv = {
    ...mvnEnv,
    ZHANTU_PORT: String(PORT),
    ZHANTU_DATA_DIR: h2Dir,
    ZHANTU_ENGINE_DATA_DIR: snapDir,
  };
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

  try {
    await waitForPort(PORT, 120000);
    console.log('后端服务已就绪');

    console.log('\n=== 3/4 实测命令行全部核心指令 ===');

    const rNew = await runCli(['new', '--scenario', 'war1946', '--side', 'ccp', '--difficulty', 'normal'], contextFile);
    check('new 开局成功', rNew.code === 0 && rNew.stdout.includes('已开局：') && rNew.stdout.includes('1946-06-26'),
      `code=${rNew.code} out=${rNew.stdout} err=${rNew.stderr}`);

    const rStatus = await runCli(['status'], contextFile);
    check('status 展示中文战局总览', rStatus.code === 0 && rStatus.stdout.includes('共产党') && rStatus.stdout.includes('国民政府'),
      `code=${rStatus.code} out=${rStatus.stdout} err=${rStatus.stderr}`);

    const rStatusJson = await runCli(['status', '--json'], contextFile);
    let statusParsed = null;
    try { statusParsed = JSON.parse(rStatusJson.stdout); } catch { /* 交给断言 */ }
    check('status --json 输出合法 Result JSON', rStatusJson.code === 0 && statusParsed?.code === 0 && statusParsed?.data?.date === '1946-06-26',
      `code=${rStatusJson.code} out=${rStatusJson.stdout.slice(0, 200)}`);

    const rUnitsJson = await runCli(['units', '--side', 'ccp', '--size', '5', '--json'], contextFile);
    const unitsParsed = JSON.parse(rUnitsJson.stdout);
    const firstUnit = unitsParsed?.data?.items?.[0];
    check('units --json 返回部队分页', rUnitsJson.code === 0 && Boolean(firstUnit?.id), firstUnit?.id);

    const rUnits = await runCli(['units', '--side', 'ccp', '--size', '5'], contextFile);
    check('units 表格输出正常', rUnits.code === 0 && rUnits.stdout.includes('部队') && rUnits.stdout.includes(firstUnit.id),
      rUnits.stdout.slice(0, 200));

    const rCities = await runCli(['cities', '--side', 'roc', '--region', 'northeast', '--size', '5'], contextFile);
    check('cities 表格输出正常', rCities.code === 0 && rCities.stdout.includes('城镇'),
      rCities.stdout.slice(0, 200));

    const rPreviewOrder = await runCli(['order', '--preview', firstUnit.id, '--json'], contextFile);
    const previewMap = JSON.parse(rPreviewOrder.stdout)?.data || {};
    let targetCity = null;
    let orderType = null;
    for (const [cid, modes] of Object.entries(previewMap)) {
      for (const m of ['advance', 'move', 'defend']) {
        if (modes?.[m]?.ok) { targetCity = cid; orderType = m; break; }
      }
      if (targetCity) break;
    }
    check('order --preview 找到可执行目标', rPreviewOrder.code === 0 && Boolean(targetCity && orderType),
      `${orderType} -> ${targetCity}`);

    const rOrder = await runCli(['order', firstUnit.id, orderType, targetCity], contextFile);
    check('order 下令成功', rOrder.code === 0 && rOrder.stdout.includes('已下达命令'),
      `code=${rOrder.code} out=${rOrder.stdout} err=${rOrder.stderr}`);

    const rStep = await runCli(['step', '10'], contextFile);
    check('step 10 推进成功', rStep.code === 0 && rStep.stdout.includes('1946-07-06'),
      `code=${rStep.code} out=${rStep.stdout} err=${rStep.stderr}`);

    // 计划创建 / 列表 / 预览 / 委任 / 暂停 / 执行 / 撤销
    const rPlanCreate = await runCli([
      'plan', 'create', '--units', firstUnit.id, '--mode', orderType, '--target', targetCity, '--name', '测试推进计划', '--json',
    ], contextFile);
    let planId = null;
    try { planId = JSON.parse(rPlanCreate.stdout)?.data?.id; } catch { /* 交给断言 */ }
    check('plan create 成功', rPlanCreate.code === 0 && Boolean(planId),
      `code=${rPlanCreate.code} out=${rPlanCreate.stdout} err=${rPlanCreate.stderr}`);

    const rPlanList = await runCli(['plan', 'list'], contextFile);
    check('plan list 表格含新计划', rPlanList.code === 0 && rPlanList.stdout.includes(planId), rPlanList.stdout.slice(0, 200));

    const rPlanPreview = await runCli(['plan', 'preview', planId], contextFile);
    check('plan preview 展示逐队评估', rPlanPreview.code === 0 && rPlanPreview.stdout.includes(firstUnit.id),
      rPlanPreview.stdout.slice(0, 200));

    const rPlanDelegate = await runCli(['plan', 'delegate', planId], contextFile);
    check('plan delegate 委任成功', rPlanDelegate.code === 0 && rPlanDelegate.stdout.includes('已委任'), rPlanDelegate.stdout);

    const rPlanPause = await runCli(['plan', 'pause', planId], contextFile);
    check('plan pause 暂停成功', rPlanPause.code === 0 && rPlanPause.stdout.includes('已暂停'), rPlanPause.stdout);

    const rPlanRemove = await runCli(['plan', 'remove', planId], contextFile);
    check('plan remove 撤销成功', rPlanRemove.code === 0 && rPlanRemove.stdout.includes('已撤销'), rPlanRemove.stdout);

    // 通用命令网关 + 友好玩法拒绝
    const rCmdOk = await runCli(['command', 'setNightMode', '--args', 'true'], contextFile);
    check('command setNightMode 成功且标明可回放', rCmdOk.code === 0 && rCmdOk.stdout.includes('可撤销/回放：是'),
      `code=${rCmdOk.code} out=${rCmdOk.stdout}`);

    const rCmdRejected = await runCli(['command', 'artilleryFire', '--args', `${firstUnit.id},${firstUnit.city}`], contextFile);
    check('玩法拒绝返回退出码 2 且友好提示（不含 409）',
      rCmdRejected.code === 2 && rCmdRejected.stderr.includes('提示：') && !rCmdRejected.stderr.includes('409'),
      `code=${rCmdRejected.code} err=${rCmdRejected.stderr}`);

    const rCmdBad = await runCli(['command', 'notARealAction'], contextFile);
    check('非法命令返回退出码 1', rCmdBad.code === 1 && rCmdBad.stderr.includes('失败：'),
      `code=${rCmdBad.code} err=${rCmdBad.stderr}`);

    const rLog = await runCli(['log', '--since', '0', '--limit', '5'], contextFile);
    check('log 增量查询正常', rLog.code === 0 && rLog.stdout.includes('next='), rLog.stdout.slice(0, 200));

    // 中文命名存档保存 → 继续推进 → 读档回退日期 → 删除存档
    const rSave = await runCli(['save', '--slot', '锦州前夜'], contextFile);
    check('save 保存中文存档槽成功', rSave.code === 0 && rSave.stdout.includes('锦州前夜') && rSave.stdout.includes('1946-07-06'),
      `code=${rSave.code} out=${rSave.stdout} err=${rSave.stderr}`);

    const rSaves = await runCli(['saves'], contextFile);
    check('saves 列出中文存档槽', rSaves.code === 0 && rSaves.stdout.includes('锦州前夜'), rSaves.stdout);

    await runCli(['step', '5'], contextFile);
    const rLoad = await runCli(['load', '--slot', '锦州前夜'], contextFile);
    check('load 读档恢复至 1946-07-06', rLoad.code === 0 && rLoad.stdout.includes('1946-07-06'),
      `code=${rLoad.code} out=${rLoad.stdout} err=${rLoad.stderr}`);

    const rDelSave = await runCli(['delete-save', '--slot', '锦州前夜'], contextFile);
    check('delete-save 删除存档槽成功', rDelSave.code === 0 && rDelSave.stdout.includes('已删除'), rDelSave.stdout);
  } catch (error) {
    results.push('  ✗ 异常：' + error.message);
    failed++;
    if (fs.existsSync(bootLog)) {
      console.error('--- boot.log tail ---\n' + fs.readFileSync(bootLog, 'utf8').slice(-2000));
    }
  } finally {
    console.log('\n=== 4/4 关闭服务并汇总 ===');
    cleanup();
  }

  console.log('\n' + results.join('\n'));
  console.log('\n命令行客户端实测 ' + results.length + ' 项，失败 ' + failed + ' 项。');
  process.exit(failed === 0 ? 0 : 1);
}

main();
