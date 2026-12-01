// 玩家视角走查：正常开局 → 跑一段时间 → 逐个打开核心面板截图，并收集控制台报错。
// 用法：node scripts/play-tour.cjs [宽] [高] [快进天数]
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const { setTimeout: wait } = require('node:timers/promises');
const { spawn } = require('node:child_process');

const WIDTH = Number(process.argv[2] || 1440);
const HEIGHT = Number(process.argv[3] || 900);
const DAYS = Number(process.argv[4] || 90);

async function main() {
  const root = path.resolve(__dirname, '..');
  const outDir = path.resolve(root, 'docs/tour');
  await fs.mkdir(outDir, { recursive: true });
  const server = http.createServer(async (request, response) => {
    try {
      const relative = decodeURIComponent(new URL(request.url, 'http://localhost').pathname).replace(/^\/+/, '') || 'index.html';
      const filename = path.resolve(root, relative);
      if (!filename.startsWith(root + path.sep)) { response.writeHead(403); response.end(); return; }
      const data = await fs.readFile(filename);
      const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css',
        '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml' }[path.extname(filename)] || 'application/octet-stream';
      response.writeHead(200, { 'Content-Type': mime, 'Cache-Control': 'no-store' }); response.end(data);
    } catch { response.writeHead(404); response.end(); }
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  const binary = process.env.CIVIL_WAR_CHROMIUM
    || path.join(process.env.ProgramFiles || 'C:/Program Files', 'Google/Chrome/Application/chrome.exe');
  const profile = await fs.mkdtemp(path.join(os.tmpdir(), 'civil-war-tour-'));
  const child = spawn(binary, ['--headless=new', '--remote-debugging-port=0', '--no-first-run',
    '--no-default-browser-check', '--disable-gpu', '--hide-scrollbars', '--mute-audio',
    `--user-data-dir=${profile}`, `--window-size=${WIDTH},${HEIGHT}`, 'about:blank'], { stdio: 'ignore' });
  const endpoint = await (async () => {
    for (let i = 0; i < 200; i++) {
      try {
        const list = await fs.readFile(path.join(profile, 'DevToolsActivePort'), 'utf8');
        const [p] = list.trim().split('\n');
        return { port: Number(p) };
      } catch { await wait(100); }
    }
    throw new Error('CDP 未就绪');
  })();
  const wsUrl = `ws://127.0.0.1:${endpoint.port}/devtools/page/${(await (await fetch(`http://127.0.0.1:${endpoint.port}/json/list`)).json()).find((t) => t.type === 'page').id}`;
  const socket = new WebSocket(wsUrl);
  await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
  let id = 0;
  const pending = new Map();
  const errors = [];
  socket.onmessage = (event) => {
    const message = JSON.parse(event.data);
    if (message.id && pending.has(message.id)) { pending.get(message.id)(message); pending.delete(message.id); return; }
    if (message.method === 'Runtime.consoleAPICalled' && message.params.type === 'error') {
      errors.push(message.params.args.map((a) => a.value ?? a.description ?? a.type).join(' ').slice(0, 300));
    }
    if (message.method === 'Runtime.exceptionThrown') {
      errors.push('EXC ' + (message.params.exceptionDetails.exception?.description || message.params.exceptionDetails.text).slice(0, 300));
    }
  };
  const send = (method, params = {}) => new Promise((resolve) => {
    const mid = ++id;
    pending.set(mid, resolve);
    socket.send(JSON.stringify({ id: mid, method, params }));
  });
  const evaluate = async (expression) => {
    const result = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (result.result?.exceptionDetails) return { __error: JSON.stringify(result.result.exceptionDetails).slice(0, 300) };
    return result.result?.result?.value;
  };
  const shot = async (name) => {
    const s = await send('Page.captureScreenshot', { format: 'png' });
    await fs.writeFile(path.join(outDir, `${name}.png`), Buffer.from(s.result.data, 'base64'));
  };

  await send('Page.enable');
  await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: WIDTH, height: HEIGHT, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url: `http://127.0.0.1:${port}/index.html` });
  for (let i = 0; i < 250; i++) {
    if (await evaluate('document.readyState').catch(() => null) === 'complete' && await evaluate('!!document.querySelector("#map")').catch(() => false)) break;
    await wait(120);
  }
  await wait(1500);
  await shot('00-lobby');

  // 正常流程开局
  await evaluate(`(() => {
    const skip = document.querySelector('#tutorial-skip'); if (skip && skip.offsetParent) skip.click();
    const close = document.querySelector('#dialog-close'); if (close && close.offsetParent && !close.disabled) close.click();
    document.querySelector('[data-scenario=war1946]')?.click();
    return true;
  })()`);
  await wait(400);
  await shot('01-scenario-pick');
  await evaluate(`(() => { document.querySelector('#start-form')?.requestSubmit(); return true; })()`);
  for (let i = 0; i < 200; i++) { if (await evaluate('!!window.testMap').catch(() => false)) break; await wait(100); }
  await wait(2000);
  await shot('02-game-start');
  // 关掉可能弹出的引导
  await evaluate(`(() => { const c = document.querySelector('#dialog-close'); if (c && c.offsetParent && !c.disabled) c.click();
    const t = document.querySelector('#tutorial-card'); if (t) t.hidden = true; return true; })()`);
  await wait(400);
  await shot('03-game-clean');

  // 快进：直接推时间
  const before = await evaluate(`(() => ({ date: document.querySelector('#date')?.textContent, hud: document.querySelector('#hoi-hud-stats')?.innerText }))()`);
  await evaluate(`(() => { const b = document.querySelector('[data-speed="3"]'); if (b) b.click();
    document.querySelector('#pause')?.click(); return true; })()`);
  const t0 = Date.now();
  await wait(Math.min(45000, DAYS * 260));
  await evaluate(`(() => { if (document.querySelector('#clock-label')?.textContent !== '已暂停') document.querySelector('#pause')?.click(); return true; })()`);
  await wait(600);
  const after = await evaluate(`(() => ({ date: document.querySelector('#date')?.textContent, hud: document.querySelector('#hoi-hud-stats')?.innerText,
    log: [...document.querySelectorAll('#log-list li')].slice(0, 8).map((li) => li.innerText),
    latest: document.querySelector('#latest-event')?.innerText }))()`);
  await shot('04-after-fastforward');

  // 逐个面板
  const panels = [
    ['politics', '05-politics'], ['economy', '06-economy'], ['gear', '07-gear'],
    ['supply', '08-supply'], ['air-command', '09-air'], ['navy-command', '10-navy'],
    ['history-mode', '11-history'], ['plans', '12-plans'], ['defense', '13-defense'],
    ['archive', '14-archive'], ['save-menu', '15-saves'], ['help', '16-help'],
    ['territory-report', '17-territory'], ['forecast', '18-forecast'],
  ];
  for (const [buttonId, name] of panels) {
    const opened = await evaluate(`(() => {
      const b = document.querySelector('#${buttonId}');
      if (!b) return '缺按钮';
      if (b.closest('details') && !b.closest('details').open) b.closest('details').open = true;
      b.click();
      return 'ok';
    })()`);
    await wait(900);
    const info = await evaluate(`(() => { const d = document.querySelector('#dialog');
      if (!d || !d.open) return { open: false };
      const body = document.querySelector('#dialog-body');
      const t = document.querySelector('#dialog-title')?.textContent;
      return { open: true, title: t, len: body ? body.innerText.length : 0,
        text: body ? body.innerText.slice(0, 400) : '',
        buttons: body ? body.querySelectorAll('button').length : 0,
        scrollH: body ? body.scrollHeight : 0, clientH: body ? body.clientHeight : 0 }; })()`);
    await shot(name);
    console.log(name, buttonId, opened, JSON.stringify(info));
    await evaluate(`(() => { const d = document.querySelector('#dialog'); if (d && d.open) { const c = document.querySelector('#dialog-close'); if (c && !c.disabled) c.click(); } return true; })()`);
    await wait(350);
  }

  // 地图交互：点击一支自己的部队，看作战命令
  const army = await evaluate(`(() => {
    const layers = [...document.querySelectorAll('[data-army], .army-chip, .unit-chip')];
    if (layers.length) { layers[0].click(); return 'chip ' + layers.length; }
    return 'none';
  })()`);
  await wait(700);
  await shot('19-army-select');

  const perf = await evaluate(`(() => {
    const nav = performance.getEntriesByType('navigation')[0] || {};
    const paints = performance.getEntriesByType('paint').map((p) => [p.name, Math.round(p.startTime)]);
    return { domReady: Math.round(nav.domContentLoadedEventEnd || 0), load: Math.round(nav.loadEventEnd || 0), paints,
      count: window.__civilTrace ? 'trace-on' : 'no-trace' };
  })()`);

  console.log(JSON.stringify({ size: `${WIDTH}x${HEIGHT}`, ranMs: Date.now() - t0, before, after, army, perf, errors: errors.slice(0, 30) }, null, 2));
  socket.close();
  child.kill();
  server.close();
}
main().catch((error) => { console.error(error); process.exit(1); });
