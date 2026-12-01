#!/usr/bin/env node
'use strict';

// 战图 · 后端验收脚本
// 用法：node zhantu-server/scripts/verify.cjs
//
// 自动完成：编译 → 启动 Spring Boot → 等待就绪 → 跑 e2e → 关闭服务 → 汇总
// 退出码非 0 表示验收失败。

const { spawn, execSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const net = require('node:net');

const SERVER_DIR = path.resolve(__dirname, '..');
const ROOT = path.resolve(SERVER_DIR, '..');
const BOOT_LOG = path.join(SERVER_DIR, 'boot.log');
const PORT = Number(process.env.ZHANTU_PORT || 18080);

function mvnCommand() {
  // Maven 装在用户目录，需显式补 PATH（当前 shell 可能没继承）。
  const userTools = path.join(process.env.USERPROFILE || '', 'tools', 'apache-maven-3.9.16', 'bin');
  const envPath = [process.env.Path || process.env.PATH, userTools].filter(Boolean).join(path.delimiter);
  const mvn = process.platform === 'win32'
    ? path.join(userTools, 'mvn.cmd')
    : 'mvn';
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

async function main() {
  const { envPath, mvn } = mvnCommand();
  const env = {
    ...process.env,
    Path: envPath,
    PATH: envPath,
    MAVEN_OPTS: '-Dfile.encoding=UTF-8',
    // 端口通过环境变量传入，避免 jvmArguments 里的空格被 shell 拆散。
    ZHANTU_PORT: String(PORT),
  };

  console.log('=== 1/4 编译 ===');
  try {
    execSync(`"${mvn}" -B -DskipTests compile`, {
      cwd: SERVER_DIR, env, stdio: 'pipe', shell: process.platform === 'win32', encoding: 'utf8',
    });
  } catch (error) {
    const output = (error.stdout || '') + (error.stderr || '');
    const lines = output.split(/\r?\n/).filter((l) => /ERROR|BUILD/.test(l));
    console.error(lines.slice(0, 30).join('\n') || output.slice(-2000));
    throw new Error('编译失败');
  }
  console.log('编译通过');

  console.log('\n=== 2/4 启动服务（端口 ' + PORT + '）===');
  if (fs.existsSync(BOOT_LOG)) fs.rmSync(BOOT_LOG);
  const out = fs.openSync(BOOT_LOG, 'w');
  const child = spawn(mvn, ['-B', 'spring-boot:run'], {
    cwd: SERVER_DIR, env, stdio: ['ignore', out, out], shell: process.platform === 'win32',
  });

  let exiting = false;
  const cleanup = () => {
    if (exiting) return;
    exiting = true;
    try { execSync(`taskkill /PID ${child.pid} /T /F`, { stdio: 'ignore' }); } catch { /* 已退出 */ }
  };
  process.on('exit', cleanup);
  process.on('SIGINT', () => { cleanup(); process.exit(130); });

  try {
    await waitForPort(PORT, 120000);
    console.log('服务已就绪');

    console.log('\n=== 3/4 端到端验证 ===');
    const e2e = spawn(process.execPath, [path.join(__dirname, 'e2e.cjs'), `http://127.0.0.1:${PORT}/api/v1`], {
      stdio: 'inherit',
    });
    const code = await new Promise((resolve) => e2e.on('exit', resolve));

    console.log('\n=== 4/4 关闭服务 ===');
    cleanup();

    if (code === 0) {
      console.log('\n✓ 后端验收通过');
      process.exit(0);
    }
    console.log('\n✗ 端到端验证失败');
    process.exit(1);
  } catch (error) {
    cleanup();
    console.error('\n✗ 启动失败：' + error.message);
    if (fs.existsSync(BOOT_LOG)) {
      const log = fs.readFileSync(BOOT_LOG, 'utf8');
      console.error(log.slice(-3000));
    }
    process.exit(1);
  }
}

main();
