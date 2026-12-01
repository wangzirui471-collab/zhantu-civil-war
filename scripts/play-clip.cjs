// 细节走查：截图放大局部、探测地图交互 API、试着下一条命令，看玩家实际能不能上手。
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const { setTimeout: wait } = require('node:timers/promises');
const { spawn } = require('node:child_process');

const WIDTH = 1440, HEIGHT = 900;

async function main() {
  const root = path.resolve(__dirname, '..');
  const outDir = path.resolve(root, 'docs/tour');
  await fs.mkdir(outDir, { recursive: true });
  const server = http.createServer(async (request, response) => {
    try {
      const relative = decodeURIComponent(new URL(request.url, 'http://localhost').pathname).replace(/^\/+/, '') || 'index.html';
      const filename = path.resolve(root, relative);
      const data = await fs.readFile(filename);
      const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png' }[path.extname(filename)] || 'application/octet-stream';
      response.writeHead(200, { 'Content-Type': mime, 'Cache-Control': 'no-store' }); response.end(data);
    } catch { response.writeHead(404); response.end(); }
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  const binary = path.join(process.env.ProgramFiles || 'C:/Program Files', 'Google/Chrome/Application/chrome.exe');
  const profile = await fs.mkdtemp(path.join(os.tmpdir(), 'civil-war-clip-'));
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
    const result = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (result.result?.exceptionDetails) return { __error: JSON.stringify(result.result.exceptionDetails).slice(0, 400) };
    return result.result?.result?.value;
  };
  const clip = async (name, x, y, w, h, scale = 2) => {
    const s = await send('Page.captureScreenshot', { format: 'png', clip: { x, y, width: w, height: h, scale } });
    await fs.writeFile(path.join(outDir, `${name}.png`), Buffer.from(s.result.data, 'base64'));
  };

  await send('Page.enable'); await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: WIDTH, height: HEIGHT, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url: `http://127.0.0.1:${port}/index.html` });
  for (let i = 0; i < 250; i++) { if (await evaluate('document.readyState') === 'complete' && await evaluate('!!document.querySelector("#map")')) break; await wait(120); }
  await wait(1500);
  await evaluate(`(() => { document.querySelector('[data-scenario=war1946]')?.click(); return true; })()`);
  await wait(300);
  await evaluate(`(() => { document.querySelector('#start-form')?.requestSubmit(); return true; })()`);
  for (let i = 0; i < 200; i++) { if (await evaluate('!!window.testMap')) break; await wait(100); }
  await wait(2200);
  await evaluate(`(() => { const c = document.querySelector('#dialog-close'); if (c && c.offsetParent && !c.disabled) c.click();
    const t = document.querySelector('#tutorial-card'); if (t) t.hidden = true; return true; })()`);
  await wait(500);

  const api = await evaluate(`(() => ({ mapApi: window.testMap ? Object.keys(window.testMap) : null,
    globals: Object.keys(window).filter((k) => /test|debug|civil|game|map/i.test(k)).slice(0, 40),
    state: window.testState ? Object.keys(window.testState).slice(0, 40) : null }))()`);
  console.log('API', JSON.stringify(api));

  await clip('c1-topbar', 0, 0, 1440, 100, 2);
  await clip('c2-left', 0, 55, 200, 620, 2);
  await clip('c3-dock', 650, 690, 790, 210, 2);
  await clip('c4-manchuria', 600, 60, 380, 220, 2);
  await clip('c5-warroom-topright', 1170, 60, 270, 320, 2);

  // 试着用 canvas 坐标点部队：先问 canvas 上已知部队的屏幕位置
  const hit = await evaluate(`(() => {
    const c = document.querySelector('#map');
    const r = c.getBoundingClientRect();
    return { rect: { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) },
      dpr: devicePixelRatio, cw: c.width, ch: c.height };
  })()`);
  console.log('CANVAS', JSON.stringify(hit));

  // 用真实鼠标事件点几个点，看右侧详情是否切换
  const probe = [];
  for (const [lx, ly] of [[0.62, 0.34], [0.66, 0.30], [0.70, 0.36], [0.55, 0.45]]) {
    const x = Math.round(hit.rect.x + hit.rect.w * lx), y = Math.round(hit.rect.y + hit.rect.h * ly);
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'none', clickCount: 0 });
    await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
    await wait(500);
    probe.push(await evaluate(`(() => ({ deck: document.querySelector('#deck-unit')?.textContent,
      hint: document.querySelector('#deck-hint')?.textContent,
      insp: (document.querySelector('#inspector-body')?.innerText || '').slice(0, 160),
      cmds: [...document.querySelectorAll('#command-bar button')].map((b) => b.textContent.trim()) }))()`));
  }
  console.log('CLICKS', JSON.stringify(probe, null, 1));
  await clip('c6-after-click', 660, 520, 780, 380, 2);

  socket.close(); child.kill(); server.close();
}
main().catch((e) => { console.error(e); process.exit(1); });
