// 视图模式回归：默认 / 只看地图 / 只看师团 / 详细 + 全屏按钮 + 顶部控件不重叠。
// 用法：node scripts/view-check.cjs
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

const failures = [];
function check(name, ok, detail = '') {
  if (ok) console.log('  ✓ ' + name);
  else { failures.push(name + (detail ? ' — ' + detail : '')); console.log('  ✗ ' + name + (detail ? ' — ' + detail : '')); }
}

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
  const binary = process.env.CIVIL_WAR_CHROMIUM
    || path.join(process.env.ProgramFiles || 'C:/Program Files', 'Google/Chrome/Application/chrome.exe');
  const profile = await fs.mkdtemp(path.join(os.tmpdir(), 'civil-war-viewcheck-'));
  const child = spawn(binary, ['--headless', '--no-sandbox', '--disable-gpu', '--no-first-run',
    '--remote-debugging-port=0', '--window-size=1280,860', '--user-data-dir=' + profile, 'about:blank'],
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
    await wait(1400);

    const overlapProbe = `(() => {
      const rect = (selector) => { const node = document.querySelector(selector); if (!node) return null; const box = node.getBoundingClientRect(); return box.width ? { left: box.left, right: box.right, top: box.top, bottom: box.bottom, width: box.width, height: box.height } : null; };
      const hit = (a, b) => a && b && a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
      const badges = rect('.alert-badges');
      const controls = rect('.map-top-controls');
      const heading = rect('.map-heading');
      const modes = rect('.map-view-modes');
      const theaters = rect('.hoi-theaters');
      const deck = rect('.command-deck');
      const generals = rect('.general-dock');
      const zoomBox = rect('.map-zoom');
      const legend = rect('.map-legend');
      const canvas = rect('#map');
      const raw = document.querySelector('#map').getBoundingClientRect();
      return {
        rawCanvas: Math.round(raw.width) + 'x' + Math.round(raw.height),
        workspace: (() => { const w = document.querySelector('.workspace').getBoundingClientRect(); return Math.round(w.width) + 'x' + Math.round(w.height); })(),
        badgesVsControls: hit(badges, controls), badgesVsHeading: hit(badges, heading), modesVsHeading: hit(modes, heading),
        controlsVsTheaters: hit(controls, theaters), modesVsTheaters: hit(modes, theaters),
        modesVsZoom: hit(modes, zoomBox), modesVsLegend: hit(modes, legend),
        modesVsDeck: hit(modes, deck), modesVsGenerals: hit(modes, generals),
        dockInMap: (() => { const m = rect('.map-workspace'); return Boolean(modes && m && modes.top >= m.top - 1 && modes.bottom <= m.bottom + 1 && modes.left >= m.left - 1 && modes.right <= m.right + 1); })(),
        dockButtons: (() => {
          const all = [...document.querySelectorAll('.map-view-modes button')];
          const dead = all.filter((b) => { const r = b.getBoundingClientRect(); if (!r.width) return true; const at = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !(at === b || b.contains(at) || at?.contains(b)); });
          return all.length + '/' + dead.map((b) => { const r = b.getBoundingClientRect(); const at = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return b.textContent.trim() + '@' + (at ? at.tagName.toLowerCase() + '.' + String(at.className || '').split(' ')[0] : 'none'); }).join('|');
        })(),
        canvasWidth: canvas ? Math.round(canvas.width) : 0,
        badgeCount: document.querySelectorAll('.alert-badges button').length,
        badgesRight: badges ? Math.round(badges.right) : 0, controlsLeft: controls ? Math.round(controls.left) : 0,
      };
    })()`;

    const pressView = async (label) => {
      await evaluate(`(() => { const button = [...document.querySelectorAll('[data-view]')].find(item => item.textContent.trim() === ${JSON.stringify(label)}); button.click(); })()`);
      await wait(650);
    };
    const pressDensity = async (key) => {
      await evaluate(`document.querySelector('[data-density="${key}"]').click()`);
      await wait(500);
    };
    const tierNow = () => evaluate(`(() => { const on = document.querySelector('[data-density][aria-pressed=true]'); return window.testMap.density(on ? on.dataset.density : 'auto'); })()`);
    const pressOverlay = async (key) => { await evaluate(`document.querySelector('[data-overlay="${key}"]').click()`); await wait(120); };

    const state = `(() => ({
      body: document.body.className,
      topbar: getComputedStyle(document.querySelector('.topbar')).display,
      rail: getComputedStyle(document.querySelector('.rail')).display,
      layers: (() => { const row = document.querySelector('.map-dock .dock-body'); return row && row.getBoundingClientRect().height > 0 ? 'flex' : 'none'; })(),
      dock: getComputedStyle(document.querySelector('.map-view-modes')).display,
      deck: getComputedStyle(document.querySelector('.command-deck')).display,
      exitHidden: document.querySelector('#view-exit').hidden,
      pressed: [...document.querySelectorAll('[data-view]')].map(b => (b.textContent.trim() + '=' + b.getAttribute('aria-pressed'))).join(','),
      density: [...document.querySelectorAll('[data-density]')].map(b => (b.textContent.trim() + '=' + b.getAttribute('aria-pressed'))).join(','),
      overlays: ['supply','battle','fort','models3d'].map(k => k + '=' + document.querySelector('[data-overlay="' + k + '"]').getAttribute('aria-pressed')).join(','),
    }))()`;

    console.log('【默认视图】');
    let probe = await evaluate(overlapProbe);
    check('提醒与视角控件不重叠', !probe.badgesVsControls, 'badgesRight=' + probe.badgesRight + ' controlsLeft=' + probe.controlsLeft);
    check('提醒不压战役标题', !probe.badgesVsHeading);
    check('视图面板不压战役标题', !probe.modesVsHeading);
    check('顶部控件不压战区速览', !probe.controlsVsTheaters);
    check('视图面板不压战区速览', !probe.modesVsTheaters);
    check('面板不压命令栏', !probe.modesVsDeck);
    check('面板不压将领栏', !probe.modesVsGenerals);
    check('面板整体在地图区内', probe.dockInMap);
    check('面板按钮全部可点', probe.dockButtons.split('/')[1] === '', probe.dockButtons);
    check('视图面板不压缩放键', !probe.modesVsZoom);
    check('视图面板不压图例', !probe.modesVsLegend);
    let view = await evaluate(state);
    check('默认模式无 body 视图类', view.body.trim() === '', view.body);
    check('默认模式图层按钮可见', view.layers !== 'none');

    console.log('【只看地图】');
    await pressView('地图');
    view = await evaluate(state);
    probe = await evaluate(overlapProbe);
    check('body 加上 view-map-only', view.body.includes('view-map-only'), view.body);
    check('顶栏隐藏', view.topbar === 'none');
    check('左侧栏隐藏', view.rail === 'none');
    check('命令栏隐藏', view.deck === 'none');
    check('面板整体隐藏', view.dock === 'none');
    check('退出按钮出现', view.exitHidden === false);
    const wideCanvas = probe.canvasWidth;
    check('画布铺满（宽>1000）', wideCanvas > 1000, String(wideCanvas));
    await evaluate('document.querySelector("#view-exit").click()');
    await wait(500);
    probe = await evaluate(overlapProbe);
    check('退出后画布退回栏内', probe.canvasWidth < wideCanvas - 100, String(probe.canvasWidth) + ' < ' + wideCanvas);

    console.log('【只看师团】');
    await pressView('师团');
    view = await evaluate(state);
    check('body 加上 view-divisions', view.body.includes('view-divisions'), view.body);
    check('底图与叠加收起', view.layers === 'none');
    check('面板仍在（可继续操作）', view.rail !== 'none');
    check('按钮态同步', view.pressed.includes('师团=true'), view.pressed);
    check('师团视图不改动兵牌粒度', view.density.includes('自动=true'), view.density);

    console.log('【详细】');
    await pressView('详细');
    view = await evaluate(state);
    check('body 加上 view-detail', view.body.includes('view-detail'), view.body);
    check('补给自动打开', view.overlays.includes('supply=true'), view.overlays);
    check('战役线自动打开', view.overlays.includes('battle=true'), view.overlays);
    check('工事自动打开', view.overlays.includes('fort=true'), view.overlays);
    check('三维兵模自动打开', view.overlays.includes('models3d=true'), view.overlays);

    console.log('【退出详细还原图层】');
    await pressOverlay('supply'); // 关闭补给
    await pressView('默认');
    view = await evaluate(state);
    check('回到默认无视图类', view.body.trim() === '', view.body);
    check('补给关闭', view.overlays.includes('supply=false'), view.overlays);
    check('图层按钮恢复', view.layers !== 'none');

    console.log('【兵牌粒度】');
    await pressDensity('region');
    let tier = await tierNow();
    check('地区粒度生效', tier.tier === 'region', JSON.stringify(tier));
    await pressDensity('corps');
    tier = await tierNow();
    check('纵队粒度生效', tier.tier === 'corps', JSON.stringify(tier));
    await pressDensity('division');
    tier = await tierNow();
    check('师粒度生效', tier.tier === 'division', JSON.stringify(tier));
    await pressDensity('auto');
    tier = await tierNow();
    check('自动粒度回到 auto', tier.density === 'auto', JSON.stringify(tier));
    check('粒度按钮互斥', (await evaluate(state)).density.split(',').filter(x => x.endsWith('true')).length === 1);

    console.log('【面板收起】');
    const dockState = `(() => ({
      collapsed: document.querySelector('.map-dock').classList.contains('dock-collapsed'),
      h: Math.round(document.querySelector('.map-dock').getBoundingClientRect().height),
      rows: [...document.querySelectorAll('.map-dock .dock-body')].map((row) => getComputedStyle(row).display).join(','),
      expanded: document.querySelector('#dock-collapse').getAttribute('aria-expanded'),
    }))()`;
    await evaluate('document.querySelector("#dock-collapse").click()');
    await wait(400);
    let dock = await evaluate(dockState);
    check('收起后只剩视图与兵牌两行', dock.collapsed && dock.h < 60, JSON.stringify(dock));
    check('收起后底图与叠加行隐藏', dock.rows.split(',').every((d) => d === 'none'), dock.rows);
    await evaluate('document.querySelector("#dock-collapse").click()');
    await wait(400);
    dock = await evaluate(dockState);
    check('再展开恢复四行', !dock.collapsed && dock.h > 70 && dock.expanded === 'true', JSON.stringify(dock));

    console.log('【快捷键】');
    await evaluate(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'm', bubbles: true }))`);
    await wait(450);
    check('M 进入只看地图', (await evaluate(state)).body.includes('view-map-only'));
    await evaluate(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))`);
    await wait(450);
    check('Esc 退出只看地图', (await evaluate(state)).body.trim() === '');
    await evaluate(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'd', bubbles: true }))`);
    await wait(450);
    check('D 进入只看师团', (await evaluate(state)).body.includes('view-divisions'));
    await evaluate(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'd', bubbles: true }))`);
    await wait(450);
    check('再按 D 回到默认', (await evaluate(state)).body.trim() === '');

    console.log('【窄屏 1024×760】');
    await request('Emulation.setDeviceMetricsOverride', { width: 1024, height: 760, deviceScaleFactor: 1, mobile: false });
    await wait(700);
    probe = await evaluate(overlapProbe);
    check('窄屏提醒不压视角控件', !probe.badgesVsControls, 'badgesRight=' + probe.badgesRight + ' controlsLeft=' + probe.controlsLeft);
    check('窄屏视角控件不压战区速览', !probe.controlsVsTheaters);
    check('窄屏视图面板不压战役标题', !probe.modesVsHeading);
    await request('Emulation.clearDeviceMetricsOverride');
    await wait(400);

    console.log('【窄屏 980×720 + 详情抽屉】');
    await request('Emulation.setDeviceMetricsOverride', { width: 980, height: 720, deviceScaleFactor: 1, mobile: false });
    await evaluate(`(() => { const city = window.CivilWarData.cities.find(c => c.id === 'beijing') || window.CivilWarData.cities[0]; window.testMap.focus('national'); })()`);
    await evaluate(`document.querySelector('#mobile-inspector').click()`);
    await wait(800);
    probe = await evaluate(overlapProbe);
    check('抽屉展开时提醒不压视角控件', !probe.badgesVsControls, 'badgesRight=' + probe.badgesRight + ' controlsLeft=' + probe.controlsLeft);
    await request('Emulation.clearDeviceMetricsOverride');
  } finally {
    child.kill();
    server.close();
  }
  console.log(failures.length ? '失败 ' + failures.length + ' 项：' + failures.join(' | ') : '视图模式全部通过');
  if (failures.length) process.exitCode = 1;
}

main().catch((error) => { console.error(error.message); process.exit(1); });
