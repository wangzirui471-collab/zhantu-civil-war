// 多尺寸界面扫描：一次加载，循环切换视口，逐尺寸校验布局不变量。
// 用法：node scripts/ui-sweep.cjs [尺寸列表，逗号分隔 如 1440x900,1100x620]
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const { setTimeout: wait } = require('node:timers/promises');

const SIZES = (process.argv[2] || '1920x1080,1600x900,1440x900,1366x768,1280x800,1200x700,1100x620,1024x760,980x720,900x700,820x700,800x600,768x1024,390x844')
  .split(',').map((s) => s.trim()).filter(Boolean)
  .map((s) => { const [w, h] = s.split('x').map(Number); return { w, h }; });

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
  const profile = await fs.mkdtemp(path.join(os.tmpdir(), 'civil-war-sweep-'));
  const { spawn } = require('node:child_process');
  const child = spawn(binary, ['--headless=new', '--remote-debugging-port=0', '--no-first-run',
    '--no-default-browser-check', '--disable-gpu', '--hide-scrollbars',
    `--user-data-dir=${profile}`, `--window-size=${SIZES[0].w},${SIZES[0].h}`, 'about:blank'], { stdio: 'ignore' });
  const endpoint = await (async () => {
    for (let i = 0; i < 300; i++) {
      try {
        const list = await fs.readFile(path.join(profile, 'DevToolsActivePort'), 'utf8');
        const [p] = list.trim().split('\n');
        return { port: Number(p) };
      } catch { await wait(100); }
    }
    throw new Error('CDP 未就绪');
  })();
  const target = (await (await fetch(`http://127.0.0.1:${endpoint.port}/json/list`)).json()).find((t) => t.type === 'page');
  const socket = new WebSocket(`ws://127.0.0.1:${endpoint.port}/devtools/page/${target.id}`);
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
  await send('Emulation.setDeviceMetricsOverride', { width: SIZES[0].w, height: SIZES[0].h, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url: `http://127.0.0.1:${port}/index.html` });
  for (let i = 0; i < 300; i++) {
    if (await evaluate('document.readyState').catch(() => null) === 'complete' && await evaluate('!!document.querySelector("#map")').catch(() => false)) break;
    await wait(120);
  }
  await wait(1500);
  await evaluate(`(() => {
    const skip = document.querySelector('#tutorial-skip'); if (skip) skip.click();
    const close = document.querySelector('#dialog-close'); if (close && !close.disabled) close.click();
    document.querySelector('[data-scenario=war1946]')?.click();
    document.querySelector('#start-form')?.requestSubmit();
    return true;
  })()`);
  // 就绪判据：地图画布已铺开、开局弹窗已关（window.testMap / #map-canvas 都不存在）
  const READY = `(() => {
    const canvas = document.querySelector('#map');
    const open = [...document.querySelectorAll('.dialog, dialog')].filter((d) => d.getBoundingClientRect().width > 0);
    return Boolean(canvas && canvas.getBoundingClientRect().width > 200 && open.length === 0);
  })()`;
  let started = false;
  for (let i = 0; i < 200; i++) { if (await evaluate(READY).catch(() => false)) { started = true; break; } await wait(100); }
  await wait(1800);
  if (!started) {
    const diag = await evaluate(`(() => ({
      ready: document.readyState,
      dialogs: [...document.querySelectorAll('.dialog, dialog')].filter((d) => d.getBoundingClientRect().width > 0).map((d) => d.textContent.replace(/\\s+/g, ' ').slice(0, 120)),
      toast: (document.querySelector('.toast') || {}).textContent || null,
      hasMap: !!document.querySelector('#map'),
      mapW: document.querySelector('#map') ? document.querySelector('#map').getBoundingClientRect().width : null,
    }))()`);
    const shot = await send('Page.captureScreenshot', { format: 'png' });
    await fs.writeFile(path.resolve(root, 'docs/sweep-fail.png'), Buffer.from(shot.result.data, 'base64'));
    throw new Error('游戏未开局：' + JSON.stringify(diag));
  }
  await evaluate('document.querySelector("#hoi-battle-plans") && (document.querySelector("#hoi-battle-plans").style.display = "")');

  const MEASURE = `(() => {
    const R = (sel) => { const el = document.querySelector(sel); if (!el) return null;
      const s = getComputedStyle(el); if (s.display === 'none' || s.visibility === 'hidden') return { hidden: true };
      const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, right: r.right, bottom: r.bottom }; };
    const overlap = (a, b) => {
      if (!a || !b || a.hidden || b.hidden) return 0;
      const ix = Math.max(0, Math.min(a.right, b.right) - Math.max(a.x, b.x));
      const iy = Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.y, b.y));
      return Math.round(ix * iy);
    };
    const dock = R('.map-view-modes');
    const ws = R('.map-workspace');
    const deck = R('.command-deck');
    const generals = R('.general-dock');
    const legend = R('.map-legend');
    const help = R('.map-help');
    const zoom = R('.map-zoom');
    const bar = R('#hoi-battle-plans');
    const insp = R('.inspector');
    const canvas = document.querySelector('#map');
    const canvasBox = canvas ? canvas.getBoundingClientRect() : null;
    const scale = canvas ? Math.min(2, devicePixelRatio || 1) : 1;
    const buttons = [...document.querySelectorAll('.map-view-modes button')].map((b) => {
      const r = b.getBoundingClientRect();
      const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      const at = cx >= 0 && cy >= 0 && cx <= innerWidth && cy <= innerHeight ? document.elementFromPoint(cx, cy) : null;
      return { text: b.textContent.trim(), w: Math.round(r.width), h: Math.round(r.height),
        onscreen: r.top >= -1 && r.left >= -1 && r.bottom <= innerHeight + 1 && r.right <= innerWidth + 1,
        reachable: Boolean(at && (at === b || b.contains(at) || at.contains(b))),
        clipped: b.scrollWidth > b.clientWidth + 1,
        hit: at ? at.tagName.toLowerCase() + '.' + String(at.className || '').split(' ')[0] : null };
    });
    return {
      viewport: innerWidth + 'x' + innerHeight,
      dock: dock && !dock.hidden ? { x: Math.round(dock.x), y: Math.round(dock.y), w: Math.round(dock.w), h: Math.round(dock.h) } : dock,
      mapW: ws && !ws.hidden ? Math.round(ws.w) : ws,
      mapH: ws && !ws.hidden ? Math.round(ws.h) : ws,
      dockInMap: Boolean(dock && ws && !dock.hidden && !ws.hidden
        && dock.x >= ws.x - 2 && dock.y >= ws.y - 2 && dock.right <= ws.right + 2 && dock.bottom <= ws.bottom + 2),
      hits: { deck: overlap(dock, deck), generals: overlap(dock, generals), legend: overlap(dock, legend), help: overlap(dock, help), zoom: overlap(dock, zoom), bar: overlap(dock, bar), inspector: overlap(dock, insp) },
      inspectorBox: insp && !insp.hidden ? { x: Math.round(insp.x), w: Math.round(insp.w) } : insp,
      canvasSync: canvasBox ? { css: Math.round(canvasBox.width) + 'x' + Math.round(canvasBox.height), bitmap: canvas.width + 'x' + canvas.height,
        ok: Math.abs(canvasBox.width - canvas.width / scale) <= 2 && Math.abs(canvasBox.height - canvas.height / scale) <= 2 } : null,
      overflowX: document.documentElement.scrollWidth - innerWidth,
      overflowY: document.documentElement.scrollHeight - innerHeight,
      buttons,
    };
  })()`;

  const failures = [];
  const rows = [];
  for (const size of SIZES) {
    await send('Emulation.setDeviceMetricsOverride', { width: size.w, height: size.h, deviceScaleFactor: 1, mobile: false });
    await wait(700);
    await evaluate('window.dispatchEvent(new Event("resize"))');
    await wait(500);
    const data = await evaluate(MEASURE);
    const problems = [];
    if (data.mapW && data.mapW < 320) problems.push('地图宽度只有 ' + data.mapW);
    if (data.dock && !data.dock.hidden) {
      if (!data.dockInMap) problems.push('面板超出地图区');
      for (const [name, area] of Object.entries(data.hits)) if (area > 400) problems.push('压住 ' + name + ' ' + area + 'px²');
    }
    const dead = data.buttons.filter((b) => !b.reachable).map((b) => b.text + '@' + b.hit);
    if (dead.length) problems.push('按钮点不到: ' + dead.join(', '));
    const off = data.buttons.filter((b) => !b.onscreen).map((b) => b.text);
    if (off.length) problems.push('按钮出屏: ' + off.join(', '));
    const clipped = data.buttons.filter((b) => b.clipped).map((b) => b.text);
    if (clipped.length) problems.push('文字被裁: ' + clipped.join(', '));
    if (data.canvasSync && !data.canvasSync.ok) problems.push('画布尺寸不同步 ' + JSON.stringify(data.canvasSync));
    if (data.overflowX > 2) problems.push('横向溢出 ' + data.overflowX + 'px');
    if (data.overflowY > 2) problems.push('纵向溢出 ' + data.overflowY + 'px');

    // 收起态同样要过一遍
    await evaluate('document.querySelector("#dock-collapse")?.click()');
    await wait(450);
    const folded = await evaluate(MEASURE);
    if (folded.dock && !folded.dock.hidden) {
      if (!folded.dockInMap) problems.push('收起后面板超出地图区');
      if (folded.hits.generals > 400) problems.push('收起后压住将领栏 ' + Math.round(folded.hits.generals));
    }
    await evaluate('document.querySelector("#dock-collapse")?.click()');
    await wait(450);

    // 抽屉展开态：右下角面板要整体让到抽屉左侧，不能越出地图区或被抽屉压住
    await evaluate(`(() => {
      const ws = document.querySelector('.workspace');
      ws.classList.add('inspector-open');
      const panel = document.querySelector('.inspector');
      if (panel) { panel.classList.remove('is-hidden'); panel.classList.add('is-open'); }
      window.dispatchEvent(new Event('resize'));
      return true;
    })()`);
    await wait(500);
    const drawer = await evaluate(MEASURE);
    if (drawer.dock && !drawer.dock.hidden) {
      if (!drawer.dockInMap) problems.push('抽屉打开后面板越出地图区');
      if (drawer.hits.inspector > 400) problems.push('抽屉打开后面板被抽屉压住 ' + Math.round(drawer.hits.inspector));
      const deadInDrawer = drawer.buttons.filter((b) => !b.reachable).map((b) => b.text);
      if (deadInDrawer.length) problems.push('抽屉打开后按钮点不到: ' + deadInDrawer.join(', '));
    }
    await evaluate(`(() => {
      const ws = document.querySelector('.workspace');
      ws.classList.remove('inspector-open');
      const panel = document.querySelector('.inspector');
      if (panel) { panel.classList.add('is-hidden'); panel.classList.remove('is-open'); }
      return true;
    })()`);
    await wait(400);

    rows.push({ size: data.viewport, dock: data.dock, mapW: data.mapW, drawer: { dock: drawer.dock, inspector: drawer.inspectorBox }, problems });
    if (problems.length) failures.push({ size: data.viewport, problems });
    process.stdout.write((problems.length ? '✗ ' : '✓ ') + data.viewport + '  地图 ' + data.mapW + 'px  面板 '
      + (data.dock && !data.dock.hidden ? data.dock.w + 'x' + data.dock.h : String(data.dock && data.dock.hidden ? 'hidden' : 'null'))
      + (problems.length ? '  ← ' + problems.join('；') : '') + '\n');
  }

  process.stdout.write('\n' + (failures.length ? '共 ' + failures.length + ' 个尺寸有问题' : '全部 ' + SIZES.length + ' 个尺寸通过') + '\n');
  if (process.env.SWEEP_OUT) await fs.writeFile(process.env.SWEEP_OUT, JSON.stringify({ rows, failures }, null, 2));
  socket.close();
  child.kill();
  server.close();
  process.exit(failures.length ? 1 : 0);
}
main().catch((error) => { console.error(error); process.exit(2); });
