// 右下角浮层遮挡探针：在给定视口下量各面板的盒子，并检测按钮是否被别的元素盖住。
// 用法：node scripts/ui-probe.cjs [宽] [高]
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const { setTimeout: wait } = require('node:timers/promises');

const WIDTH = Number(process.argv[2] || 1100);
const HEIGHT = Number(process.argv[3] || 620);

async function main() {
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
  const port = server.address().port;
  const binary = process.env.CIVIL_WAR_CHROMIUM
    || path.join(process.env.ProgramFiles || 'C:/Program Files', 'Google/Chrome/Application/chrome.exe');
  const profile = await fs.mkdtemp(path.join(os.tmpdir(), 'civil-war-probe-'));
  const { spawn } = require('node:child_process');
  const child = spawn(binary, ['--headless=new', '--remote-debugging-port=0', '--no-first-run',
    '--no-default-browser-check', '--disable-gpu', '--hide-scrollbars',
    `--user-data-dir=${profile}`, `--window-size=${WIDTH},${HEIGHT}`, 'about:blank'], { stdio: 'ignore' });
  const endpoint = await (async () => {
    for (let i = 0; i < 200; i++) {
      try {
        const list = await fs.readFile(path.join(profile, 'DevToolsActivePort'), 'utf8');
        const [p, ws] = list.trim().split('\n');
        return { port: Number(p), ws };
      } catch { await wait(100); }
    }
    throw new Error('CDP 未就绪');
  })();
  const wsUrl = `ws://127.0.0.1:${endpoint.port}/devtools/page/${(await (await fetch(`http://127.0.0.1:${endpoint.port}/json/list`)).json()).find((t) => t.type === 'page').id}`;
  const socket = new WebSocket(wsUrl);
  await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
  let id = 0;
  const pending = new Map();
  socket.onmessage = (event) => {
    const message = JSON.parse(event.data);
    if (message.id && pending.has(message.id)) { pending.get(message.id)(message); pending.delete(message.id); }
  };
  const send = (method, params = {}) => new Promise((resolve) => {
    const mid = ++id;
    pending.set(mid, resolve);
    socket.send(JSON.stringify({ id: mid, method, params }));
  });
  const evaluate = async (expression) => {
    const result = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (result.result?.exceptionDetails) throw new Error(JSON.stringify(result.result.exceptionDetails));
    return result.result?.result?.value;
  };
  await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: WIDTH, height: HEIGHT, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url: `http://127.0.0.1:${port}/index.html` });
  for (let i = 0; i < 200; i++) {
    if (await evaluate('document.readyState').catch(() => null) === 'complete' && await evaluate('!!document.querySelector("#map-canvas")').catch(() => false)) break;
    await wait(120);
  }
  await wait(1200);
  // 按正常流程开局，量的是真实游戏界面
  await evaluate(`(() => {
    const skip = document.querySelector('#tutorial-skip'); if (skip) skip.click();
    const close = document.querySelector('#dialog-close'); if (close && !close.disabled) close.click();
    document.querySelector('[data-scenario=war1946]')?.click();
    document.querySelector('#start-form')?.requestSubmit();
    return true;
  })()`);
  for (let i = 0; i < 120; i++) { if (await evaluate('!!window.testMap').catch(() => false)) break; await wait(100); }
  await wait(1600);
  await evaluate('window.testMap && document.querySelector("#hoi-battle-plans") && (document.querySelector("#hoi-battle-plans").style.display = "")');
  if (process.env.DRAWER) {
    await evaluate(`(() => {
      document.querySelector('.workspace').classList.add('inspector-open');
      const panel = document.querySelector('.inspector');
      if (panel) { panel.classList.remove('is-hidden'); panel.classList.add('is-open'); }
      document.querySelector('#hoi-battle-plans') && (document.querySelector('#hoi-battle-plans').style.display = '');
      return true;
    })()`);
    await wait(600);
  }
  await wait(1200);
  const report = await evaluate(`(() => {
    const names = ['.map-view-modes', '.map-workspace', '.command-deck', '.workspace', '.map-zoom', '.map-legend', '.map-help', '.map-top-right', '.bottom', '.command-deck', '.general-dock'];
    const box = (el) => { const r = el.getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), bottom: Math.round(r.bottom), right: Math.round(r.right) }; };
    const out = { viewport: { w: innerWidth, h: innerHeight }, panels: {}, buttons: [], overlaps: [] };
    const dockEl = document.querySelector('.map-view-modes');
    out.dockInfo = dockEl ? {
      cls: dockEl.className, ws: document.querySelector('.workspace').className,
      right: getComputedStyle(dockEl).right, bottom: getComputedStyle(dockEl).bottom,
      width: getComputedStyle(dockEl).width, mapW: Math.round(document.querySelector('.map-workspace').getBoundingClientRect().width),
      inspOpen: document.querySelector('.workspace').classList.contains('inspector-open'),
    } : null;
    const appEl = document.querySelector('.app');
    out.layout = {
      body: innerWidth + 'x' + innerHeight,
      appW: Math.round(appEl.getBoundingClientRect().width),
      appDisplay: getComputedStyle(appEl).display,
      appCols: getComputedStyle(appEl).gridTemplateColumns,
      wsCols: getComputedStyle(document.querySelector('.workspace')).gridTemplateColumns,
      wsW: Math.round(document.querySelector('.workspace').getBoundingClientRect().width),
      mq820: matchMedia('(max-width: 820px)').matches,
      mq1100: matchMedia('(max-width: 1100px)').matches,
      wsClass: document.querySelector('.workspace').className,
      scrollW: document.documentElement.scrollWidth,
      bodyScrollW: document.body.scrollWidth,
    };
    const bar = document.querySelector('#hoi-battle-plans');
    out.bar = bar ? { rect: box(bar), left: getComputedStyle(bar).left, transform: getComputedStyle(bar).transform, display: getComputedStyle(bar).display } : null;
    for (const name of names) {
      const el = document.querySelector(name);
      if (!el) { out.panels[name] = null; continue; }
      const style = getComputedStyle(el);
      out.panels[name] = { ...box(el), display: style.display, visibility: style.visibility, z: style.zIndex };
    }
    for (const button of document.querySelectorAll('.map-view-modes button')) {
      const r = button.getBoundingClientRect();
      const cx = Math.round(r.x + r.width / 2), cy = Math.round(r.y + r.height / 2);
      const hit = document.elementFromPoint(cx, cy);
      out.buttons.push({ text: button.textContent.trim(), box: box(button),
        onscreen: r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth,
        hit: hit ? (hit.tagName.toLowerCase() + '.' + (hit.className || '').toString().split(' ')[0]) : null,
        reachable: hit === button || (hit && button.contains(hit) || (hit && hit.contains(button))),
        raw: hit ? (hit.tagName.toLowerCase() + '#' + (hit.id || '') + '.' + (hit.className || '').toString().trim().replace(/\s+/g, '.')) : null });
    }
    const keys = Object.keys(out.panels).filter((k) => out.panels[k]);
    for (let i = 0; i < keys.length; i++) for (let j = i + 1; j < keys.length; j++) {
      const a = out.panels[keys[i]], b = out.panels[keys[j]];
      const ix = Math.max(0, Math.min(a.right, b.right) - Math.max(a.x, b.x));
      const iy = Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.y, b.y));
      if (ix > 4 && iy > 4) out.overlaps.push([keys[i], keys[j], ix + 'x' + iy]);
    }
    return out;
  })()`);
  console.log(JSON.stringify(report, null, 2));
  const shot = await send('Page.captureScreenshot', { format: 'png' });
  await fs.writeFile(path.resolve(root, `docs/probe-${WIDTH}x${HEIGHT}.png`), Buffer.from(shot.result.data, 'base64'));
  socket.close();
  child.kill();
  server.close();
}
main().catch((error) => { console.error(error); process.exit(1); });
