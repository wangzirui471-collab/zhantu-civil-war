// 试玩核心循环：点兵牌 → 看命令栏 → 下令 → 推进几天 → 看战斗反馈。
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const { setTimeout: wait } = require('node:timers/promises');
const { spawn } = require('node:child_process');

const WIDTH = 1440, HEIGHT = 900;
const POINTS = [[818, 358], [690, 390], [890, 300], [880, 420], [700, 300], [760, 250], [860, 250]];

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
  const profile = await fs.mkdtemp(path.join(os.tmpdir(), 'civil-war-play-'));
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
  const click = async (x, y) => {
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
    await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
    await wait(450);
  };
  const snap = async (name) => { const s = await send('Page.captureScreenshot', { format: 'png' }); await fs.writeFile(path.join(outDir, `${name}.png`), Buffer.from(s.result.data, 'base64')); };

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

  for (const [x, y] of POINTS) {
    await click(x, y);
    const info = await evaluate(`(() => ({ deck: document.querySelector('#deck-unit')?.textContent,
      hint: document.querySelector('#deck-hint')?.textContent,
      cmds: [...document.querySelectorAll('#command-bar button')].map((b) => b.textContent.trim() + (b.disabled ? '(禁)' : '')),
      inspHead: (document.querySelector('#inspector-body')?.innerText || '').split('\\n').slice(0, 3).join(' / ') }))()`);
    console.log(x, y, JSON.stringify(info));
  }
  await snap('p1-unit-selected');

  // 试图选中的部队发起进攻：点命令栏第一个可点命令
  const order = await evaluate(`(() => { const b = [...document.querySelectorAll('#command-bar button')].find((x) => !x.disabled && /攻|进攻|突击|行军/.test(x.textContent));
    if (!b) return '没有可用命令'; b.click(); return b.textContent.trim(); })()`);
  await wait(500);
  console.log('ORDER', order);
  await snap('p2-order-pending');

  // 右键一个邻城（西安）当目标
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: 745, y: 330, button: 'right', clickCount: 1 });
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 745, y: 330, button: 'right', clickCount: 1 });
  await wait(700);
  console.log('AFTER RIGHTCLICK', JSON.stringify(await evaluate(`(() => ({ latest: document.querySelector('#latest-event')?.textContent,
    deck: document.querySelector('#deck-unit')?.textContent }))()`)));

  // 推进 10 天
  for (let i = 0; i < 10; i++) { await evaluate(`(() => { document.querySelector('#step')?.click(); return 1; })()`); await wait(150); }
  await wait(800);
  console.log('AFTER 10 DAYS', JSON.stringify(await evaluate(`(() => ({ date: document.querySelector('#date')?.textContent,
    latest: document.querySelector('#latest-event')?.textContent,
    brief: [...document.querySelectorAll('#log-list > *')].slice(-5).map((x) => x.innerText.slice(0, 120)) }))()`), null, 1));
  await snap('p3-after-orders');

  socket.close(); child.kill(); server.close();
}
main().catch((e) => { console.error(e); process.exit(1); });
