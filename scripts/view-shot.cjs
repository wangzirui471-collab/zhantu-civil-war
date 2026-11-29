// 视图模式截图：分别验证「默认 / 只看地图 / 只看师团 / 详细」四种模式的界面。
// 用法：node scripts/view-shot.cjs <mode> <out.png> [national|theater|keep] [zoomFactor]
//   mode: normal | map | divisions | detail
// 复用 browser-smoke 的静态服务 + CDP 注入思路，不跑断言，只出图。
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const http = require('node:http');
const { setTimeout: wait } = require('node:timers/promises');

async function poll(read, predicate = Boolean) {
  for (let count = 0; count < 300; count++) {
    try { const value = await read(); if (predicate(value)) return value; } catch { /* 页面未就绪 */ }
    await wait(70);
  }
  throw new Error('页面加载超时');
}

async function main() {
  const mode = process.argv[2] || 'normal';
  const out = process.argv[3] || ('docs/view-' + mode + '.png');
  const viewport = process.argv[4] || 'keep';
  const zoom = Number(process.argv[5]) || 0;
  const size = process.argv[6] || '1440,930';
  const density = process.argv[7] || '';
  const root = path.resolve(__dirname, '..');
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
  const binary = process.env.CIVIL_WAR_CHROMIUM
    || path.join(process.env.ProgramFiles || 'C:/Program Files', 'Google/Chrome/Application/chrome.exe');
  const profile = await fs.mkdtemp(path.join(os.tmpdir(), 'civil-war-view-'));
  const child = spawn(binary, ['--headless', '--no-sandbox', '--disable-gpu', '--no-first-run',
    '--remote-debugging-port=0', '--window-size=' + size, '--user-data-dir=' + profile, 'about:blank'],
  { windowsHide: true, stdio: 'ignore' });
  try {
    const endpoint = await poll(() => fs.readFile(path.join(profile, 'DevToolsActivePort'), 'utf8'));
    const port = endpoint.split(/\s+/)[0];
    const targets = await poll(async () => (await fetch('http://127.0.0.1:' + port + '/json/list')).json(),
      (items) => items.some((item) => item.type === 'page'));
    const socket = new WebSocket(targets.find((item) => item.type === 'page').webSocketDebuggerUrl);
    await new Promise((resolve, reject) => {
      socket.addEventListener('open', resolve, { once: true });
      socket.addEventListener('error', reject, { once: true });
    });
    let id = 0;
    const callbacks = new Map();
    socket.addEventListener('message', (event) => {
      const reply = JSON.parse(event.data);
      const callback = callbacks.get(reply.id);
      if (!callback) return;
      callbacks.delete(reply.id);
      if (reply.error) callback.reject(Error(reply.error.message));
      else callback.resolve(reply.result);
    });
    const request = (method, params = {}) => new Promise((resolve, reject) => {
      callbacks.set(++id, { resolve, reject });
      socket.send(JSON.stringify({ id, method, params }));
    });
    const evaluate = async (expression) => {
      const reply = await request('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
      if (reply.exceptionDetails) throw new Error(reply.exceptionDetails.exception?.description || reply.exceptionDetails.text);
      return reply.result.value;
    };
    await request('Runtime.enable');
    await request('Page.enable');
    await request('Page.addScriptToEvaluateOnNewDocument', { source: `
      Object.defineProperty(globalThis, 'CivilWarMap', { configurable: true, set(object) {
        const mount = object.mount;
        object.mount = function (...args) { window.testMap = mount(...args); return window.testMap; };
        Object.defineProperty(globalThis, 'CivilWarMap', { value: object });
      } });
    ` });
    await request('Page.navigate', { url: 'http://127.0.0.1:' + server.address().port + '/' });
    await poll(() => evaluate('document.querySelector("#date") && document.querySelector("#date").textContent'),
      (label) => label === '1946.06.26');
    await evaluate('(() => { const skip = document.querySelector("#tutorial-skip"); if (skip) skip.click(); })()');
    await evaluate('(() => { const close = document.querySelector("#dialog-close"); if (close && !close.disabled) close.click(); const s = document.querySelector("[data-scenario=war1946]"); if (s) s.click(); const form = document.querySelector("#start-form"); if (form) form.requestSubmit(); })()');
    await poll(() => evaluate('!!window.testMap'), Boolean);
    await wait(1200);
    if (mode !== 'normal') {
      const label = { map: '地图', divisions: '师团', detail: '详细' }[mode] || mode;
      await evaluate(`(() => { const button = [...document.querySelectorAll('[data-view]')].find(item => item.textContent.trim() === ${JSON.stringify(label)}); if (button) button.click(); })()`);
    }
    if (density) {
      await evaluate(`(() => { const button = document.querySelector('[data-density="' + ${JSON.stringify(density)} + '"]'); if (button) button.click(); })()`);
    }
    if (viewport === 'national') await evaluate('window.testMap.focus("national")');
    else if (viewport === 'theater') await evaluate('window.testMap.detail("beijing"), window.testMap.zoom(1.4)');
    if (zoom) await evaluate(`window.testMap.zoom(${zoom})`);
    await wait(1600);
    const report = await evaluate(`(() => ({
      view: document.body.className,
      topbar: getComputedStyle(document.querySelector('.topbar')).display,
      rail: getComputedStyle(document.querySelector('.rail')).display,
      layers: getComputedStyle(document.querySelector('.map-view-modes .map-layer-toggles')).display,
      canvas: (() => { const box = document.querySelector('#map').getBoundingClientRect(); return Math.round(box.width) + 'x' + Math.round(box.height); })(),
      cards: (window.testMap.markers?.() || []).length,
      tier: (() => { const on = document.querySelector('[data-density][aria-pressed=true]'); return window.testMap.density ? window.testMap.density(on ? on.dataset.density : 'auto') : null; })(),
    }))()`);
    const shot = await request('Page.captureScreenshot', { format: 'png' });
    await fs.writeFile(out, Buffer.from(shot.data, 'base64'));
    console.log('已截图', out, JSON.stringify(report));
  } finally {
    child.kill();
    server.close();
  }
}

main().catch((error) => { console.error(error.message); process.exit(1); });
