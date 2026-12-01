// 新手引导 + 手机竖屏 + 帧耗时，三个角度各取一张证据图。
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const { setTimeout: wait } = require('node:timers/promises');
const { spawn } = require('node:child_process');

async function run(label, WIDTH, HEIGHT, fn) {
  const root = path.resolve(__dirname, '..');
  const outDir = path.resolve(root, 'docs/tour');
  const server = http.createServer(async (request, response) => {
    try {
      const relative = decodeURIComponent(new URL(request.url, 'http://localhost').pathname).replace(/^\/+/, '') || 'index.html';
      const filename = path.resolve(root, relative);
      const data = await fs.readFile(filename);
      const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png' }[path.extname(filename)] || 'application/octet-stream';
      response.writeHead(200, { 'Content-Type': mime }); response.end(data);
    } catch { response.writeHead(404); response.end(); }
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  const binary = path.join(process.env.ProgramFiles || 'C:/Program Files', 'Google/Chrome/Application/chrome.exe');
  const profile = await fs.mkdtemp(path.join(os.tmpdir(), 'civil-war-m-'));
  const child = spawn(binary, ['--headless=new', '--remote-debugging-port=0', '--no-first-run',
    '--no-default-browser-check', '--disable-gpu', '--hide-scrollbars', '--mute-audio',
    `--user-data-dir=${profile}`, `--window-size=${WIDTH},${HEIGHT}`, 'about:blank'], { stdio: 'ignore' });
  const endpoint = await (async () => {
    for (let i = 0; i < 200; i++) {
      try { const [p] = (await fs.readFile(path.join(profile, 'DevToolsActivePort'), 'utf8')).trim().split('\n'); return { port: Number(p) }; }
      catch { await wait(100); }
    }
    throw new Error('CDP 未就绪');
  })();
  const wsUrl = `ws://127.0.0.1:${endpoint.port}/devtools/page/${(await (await fetch(`http://127.0.0.1:${endpoint.port}/json/list`)).json()).find((t) => t.type === 'page').id}`;
  const socket = new WebSocket(wsUrl);
  await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
  let id = 0; const pending = new Map();
  socket.onmessage = (event) => { const m = JSON.parse(event.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } };
  const send = (method, params = {}) => new Promise((resolve) => { const mid = ++id; pending.set(mid, resolve); socket.send(JSON.stringify({ id: mid, method, params })); });
  const evaluate = async (expression) => {
    const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (r.result?.exceptionDetails) return { __error: String(r.result.exceptionDetails.text).slice(0, 200) };
    return r.result?.result?.value;
  };
  const snap = async (name) => { const s = await send('Page.captureScreenshot', { format: 'png' }); await fs.writeFile(path.join(outDir, `${name}.png`), Buffer.from(s.result.data, 'base64')); };
  await send('Page.enable'); await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: WIDTH, height: HEIGHT, deviceScaleFactor: 1, mobile: WIDTH < 600 });
  await send('Page.navigate', { url: `http://127.0.0.1:${port}/index.html` });
  for (let i = 0; i < 250; i++) { if (await evaluate('document.readyState') === 'complete' && await evaluate('!!document.querySelector("#map")')) break; await wait(120); }
  await wait(1500);
  await evaluate(`(() => { document.querySelector('[data-scenario=war1946]')?.click(); return true; })()`);
  await wait(300);
  await evaluate(`(() => { document.querySelector('#start-form')?.requestSubmit(); return true; })()`);
  for (let i = 0; i < 200; i++) { if (await evaluate('!!window.testMap')) break; await wait(100); }
  await wait(2200);
  const result = await fn({ evaluate, send, snap, wait });
  console.log(label, JSON.stringify(result));
  socket.close(); child.kill(); server.close();
}

(async () => {
  // 1) 手机竖屏
  await run('mobile', 390, 844, async ({ evaluate, snap, wait }) => {
    const info = await evaluate(`(() => { const c = document.querySelector('#dialog-close'); if (c && !c.disabled && c.offsetParent) c.click(); return true; })()`);
    await wait(800);
    await snap('m1-mobile-390');
    return await evaluate(`(() => ({ overflowX: document.documentElement.scrollWidth > innerWidth,
      dock: (() => { const d = document.querySelector('.map-dock'); return d ? getComputedStyle(d).display : null; })(),
      inspHidden: document.querySelector('.inspector')?.className,
      topbarH: Math.round(document.querySelector('.topbar').getBoundingClientRect().height),
      mapH: Math.round(document.querySelector('#map').getBoundingClientRect().height),
      tinyText: [...document.querySelectorAll('button, span, small')].filter((e) => e.offsetParent && parseFloat(getComputedStyle(e).fontSize) < 10).length }))()`);
  });

  // 2) 新手引导 + 帧耗时
  await run('tutorial', 1440, 900, async ({ evaluate, snap, wait }) => {
    await evaluate(`(() => { const c = document.querySelector('#dialog-close'); if (c && !c.disabled && c.offsetParent) c.click(); return true; })()`);
    await wait(500);
    await evaluate(`(() => { document.querySelector('#tutorial-open')?.click(); return true; })()`);
    await wait(1200);
    await snap('n1-tutorial');
    const tut = await evaluate(`(() => ({ title: document.querySelector('#dialog-title')?.textContent,
      body: (document.querySelector('#dialog-body')?.innerText || '').slice(0, 600) }))()`);
    await evaluate(`(() => { const c = document.querySelector('#dialog-close'); if (c && !c.disabled) c.click();
      document.querySelector('#pause')?.click(); return true; })()`);
    const fps = await evaluate(`(() => new Promise((resolve) => {
      const gaps = []; let last = performance.now(); let n = 0;
      const tick = (t) => { gaps.push(t - last); last = t; n++; if (n < 120) requestAnimationFrame(tick);
        else { gaps.sort((a, b) => a - b); resolve({ median: Math.round(gaps[60]), p95: Math.round(gaps[114]), max: Math.round(gaps[119]) }); } };
      requestAnimationFrame(tick);
    }))()`);
    return { tut, fps };
  });
})().catch((e) => { console.error(e); process.exit(1); });
