// 局部地图截图：用来人工核对新增战场节点的标签排布。
// 用法：node scripts/map-shot.cjs <cityId> <输出png> [缩放级别]
// 复用 browser-smoke 的静态服务 + CDP 注入思路，但不跑任何断言。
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
  const focus = process.argv[2] || 'menglianggu';
  const out = process.argv[3] || 'docs/focus.png';
  const zoom = Number(process.argv[4]) || 6;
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
  const profile = await fs.mkdtemp(path.join(os.tmpdir(), 'civil-war-shot-'));
  const child = spawn(binary, ['--headless', '--no-sandbox', '--disable-gpu', '--no-first-run',
    '--remote-debugging-port=0', '--window-size=1440,930', '--user-data-dir=' + profile, 'about:blank'],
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
    // 跳过教程与大厅，直接以 1946 全面内战开局。
    await evaluate('(() => { const skip = document.querySelector("#tutorial-skip"); if (skip) skip.click(); })()');
    await evaluate('(() => { const close = document.querySelector("#dialog-close"); if (close && !close.disabled) close.click(); const s = document.querySelector("[data-scenario=war1946]"); if (s) s.click(); const form = document.querySelector("#start-form"); if (form) form.requestSubmit(); })()');
    await poll(() => evaluate('!!window.testMap'), Boolean);
    await wait(1200);
    const region = await evaluate(`(() => {
      const list = (window.CivilWarData && window.CivilWarData.cities) || [];
      const city = list.find(item => item.id === ${JSON.stringify(focus)});
      return city && city.region;
    })()`);
    // detail 把镜头拉到该城并放大到 620 级，再由 zoom 系数收到“看得见周边县名”的尺度。
    await evaluate(`(() => { window.testMap.detail(${JSON.stringify(focus)}); window.testMap.zoom(${zoom / 20}); })()`);
    await wait(1400);
    const shot = await request('Page.captureScreenshot', { format: 'png' });
    await fs.writeFile(out, Buffer.from(shot.data, 'base64'));
    console.log('已截图', out, '焦点', focus, '区域', region);
  } finally {
    child.kill();
    server.close();
  }
}

main().catch((error) => { console.error(error.message); process.exit(1); });
