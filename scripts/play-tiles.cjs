// 只截地图几块高倍局部，方便看兵牌是否互相压字。
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const { setTimeout: wait } = require('node:timers/promises');
const { spawn } = require('node:child_process');

const WIDTH = 1440, HEIGHT = 900;
const TILES = [
  ['t1-manchuria', 700, 95, 360, 210],
  ['t2-northchina', 660, 240, 380, 220],
  ['t3-eastchina', 760, 300, 380, 220],
  ['t4-northwest', 500, 200, 300, 200],
];

async function main() {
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
  const profile = await fs.mkdtemp(path.join(os.tmpdir(), 'civil-war-tiles-'));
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
    return r.result?.result?.value;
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
  await wait(2500);
  await evaluate(`(() => { const c = document.querySelector('#dialog-close'); if (c && c.offsetParent && !c.disabled) c.click();
    const t = document.querySelector('#tutorial-card'); if (t) t.hidden = true; return true; })()`);
  await wait(600);
  for (const [name, x, y, w, h] of TILES) {
    const s = await send('Page.captureScreenshot', { format: 'png', clip: { x, y, width: w, height: h, scale: 3 } });
    await fs.writeFile(path.join(outDir, `${name}.png`), Buffer.from(s.result.data, 'base64'));
  }
  socket.close(); child.kill(); server.close();
}
main().catch((e) => { console.error(e); process.exit(1); });
