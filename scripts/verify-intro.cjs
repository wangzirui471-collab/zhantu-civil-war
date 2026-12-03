#!/usr/bin/env node
'use strict';

// 实测黑屏片头、加载页、领袖选择大厅与点击出征跳转，并截图留存。
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const { spawn } = require('node:child_process');
const { setTimeout: wait } = require('node:timers/promises');

const ROOT = path.resolve(__dirname, '..');

async function main() {
  const mime = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.webp': 'image/webp',
    '.mp4': 'video/mp4',
    '.webm': 'video/webm',
    '.svg': 'image/svg+xml',
    '.ico': 'image/x-icon',
    '.mp3': 'audio/mpeg',
    '.wav': 'audio/wav',
  };
  const server = http.createServer(async (req, res) => {
    try {
      const rel = decodeURIComponent(new URL(req.url, 'http://localhost').pathname).replace(/^\/+/, '') || 'legacy-web/index.html';
      const file = path.resolve(ROOT, rel);
      const data = await fs.readFile(file);
      const ctype = mime[path.extname(file)] || 'application/octet-stream';
      const range = req.headers.range;
      if (range && /^bytes=(\d*)-(\d*)$/.test(range)) {
        const [, sRaw, eRaw] = range.match(/^bytes=(\d*)-(\d*)$/);
        let start = sRaw ? Number(sRaw) : 0;
        let end = eRaw ? Number(eRaw) : data.length - 1;
        if (!sRaw && eRaw) {
          start = Math.max(0, data.length - Number(eRaw));
          end = data.length - 1;
        }
        if (start <= end && end < data.length) {
          const slice = data.subarray(start, end + 1);
          res.writeHead(206, {
            'Content-Type': ctype,
            'Accept-Ranges': 'bytes',
            'Content-Range': `bytes ${start}-${end}/${data.length}`,
            'Content-Length': slice.length,
            'Cache-Control': 'no-store',
          });
          res.end(slice);
          return;
        }
      }
      res.writeHead(200, { 'Content-Type': ctype, 'Accept-Ranges': 'bytes', 'Content-Length': data.length, 'Cache-Control': 'no-store' });
      res.end(data);
    } catch {
      res.writeHead(404); res.end();
    }
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const httpPort = server.address().port;

  const chrome = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
  const profile = await fs.mkdtemp(path.join(os.tmpdir(), 'zhantu-intro-check-'));
  const child = spawn(chrome, [
    '--headless', '--no-sandbox', '--disable-gpu', '--no-first-run',
    '--remote-debugging-port=0', '--window-size=1440,900', '--user-data-dir=' + profile, 'about:blank',
  ], { windowsHide: true, stdio: 'ignore' });

  let ws;
  const errors = [];
  try {
    let activePort = null;
    for (let i = 0; i < 100; i++) {
      try {
        const txt = await fs.readFile(path.join(profile, 'DevToolsActivePort'), 'utf8');
        activePort = txt.split(/\s+/)[0];
        break;
      } catch { await wait(60); }
    }
    const list = await (await fetch(`http://127.0.0.1:${activePort}/json/list`)).json();
    const page = list.find((t) => t.type === 'page');
    ws = new WebSocket(page.webSocketDebuggerUrl);
    await new Promise((r) => { ws.onopen = r; });

    let nextId = 1;
    const pending = new Map();
    ws.onmessage = (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && pending.has(msg.id)) {
        pending.get(msg.id)(msg);
        pending.delete(msg.id);
      } else if (msg.method === 'Runtime.exceptionThrown') {
        errors.push(msg.params?.exceptionDetails?.text || 'RuntimeError');
      }
    };
    const send = (method, params = {}) => new Promise((resolve) => {
      const id = nextId++;
      pending.set(id, (msg) => resolve(msg.result));
      ws.send(JSON.stringify({ id, method, params }));
    });
    const evalJs = async (expression) => {
      const r = await send('Runtime.evaluate', { expression, returnByValue: true });
      return r?.result?.value;
    };

    await send('Page.enable');
    await send('Runtime.enable');
    await send('Page.navigate', { url: `http://127.0.0.1:${httpPort}/legacy-web/index.html?forceIntro=1` });

    // 1. 截一张纯黑屏片头截图
    await wait(1200);
    const splashShot = await send('Page.captureScreenshot', { format: 'png' });
    await fs.writeFile(path.join(ROOT, 'docs', 'intro-splash.png'), Buffer.from(splashShot.data, 'base64'));

    // 2. 等待自动进入领袖选择大厅（约 3.5 秒）
    let lobbyActive = false;
    for (let i = 0; i < 80; i++) {
      lobbyActive = await evalJs('Boolean(document.querySelector("#zi-lobby.is-active"))');
      if (lobbyActive) break;
      await wait(150);
    }
    assert.equal(lobbyActive, true, '应进入领袖选择大厅');
    const leaderCount = await evalJs('document.querySelectorAll(".zi-leader-card").length');
    assert.equal(leaderCount, 7, '应展示 7 位历史统帅');

    // 切换到丘吉尔并截一张领袖大厅截图
    await evalJs('document.querySelector("[data-leader=churchill]").click()');
    await wait(250);
    const lobbyShot = await send('Page.captureScreenshot', { format: 'png' });
    await fs.writeFile(path.join(ROOT, 'docs', 'intro-lobby.png'), Buffer.from(lobbyShot.data, 'base64'));

    // 点击「以 温斯顿·丘吉尔 统帅出征」验证切入二战战区
    await evalJs('document.querySelector("#zi-launch-selected").click()');
    await wait(500);
    const introHidden = await evalJs('document.querySelector("#zhantu-intro-root").hidden === true');
    assert.equal(introHidden, true, '点击出征后片头大厅应隐藏并进入游戏');
    assert.deepEqual(errors, [], '片头与领袖大厅不应有任何 JS 报错');
    console.log('✓ 片头动画、7位领袖选择大厅与点击出征实测全部通过！');
  } finally {
    ws?.close();
    child.kill();
    server.close();
    await fs.rm(profile, { recursive: true, force: true }).catch(() => {});
  }
}

main().catch((e) => { console.error(e); process.exit(1); });
