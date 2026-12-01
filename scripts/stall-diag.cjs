// 停摆诊断：复现「连续 45 天无归属变化」的对局，打印当时双方部队/命令/补给的真实状态，
// 用来判断是 AI 没下令、命令卡死、还是单纯打不动。
// 用法：node scripts/stall-diag.cjs [对局数] [每局天数]
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');

function loadWorld() {
  for (const file of ['engine-service/src/data/world.js', 'engine-service/src/data/ww2.js', 'engine-service/src/data/korea.js', 'human-3d.js', 'engine-service/src/data/civil.js', 'engine-service/src/core/engine.js', 'engine-service/src/core/timeline.js', 'region-cards.js']) {
    require(path.join(ROOT, file));
  }
  const UT = require(path.join(ROOT, 'engine-service/src/data/adapters.js'));
  const World = globalThis.CivilWarWorld;
  const cache = new Map();
  const era = (mode) => {
    if (cache.has(mode)) return cache.get(mode);
    let data;
    if (mode === 'korea') data = UT.buildKoreanWarCivilData(globalThis.KoreanWarData, World);
    else if (mode === 'ww2') data = UT.buildWW2CivilData(globalThis.WW2Data, World);
    else if (mode === 'grand') data = UT.buildGrandWorldData(globalThis.WW2Data, globalThis.KoreanWarData, World);
    else data = globalThis.CivilWarData;
    cache.set(mode, data);
    return data;
  };
  return { Engine: globalThis.CivilWarEngine, era };
}

function rngOf(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const GAMES = Number(process.argv[2] || 120);
const DAYS = Number(process.argv[3] || 220);

function neighborsOf(data) {
  const map = new Map(data.cities.map((city) => [city.id, []]));
  for (const [a, b] of data.links || []) { map.get(a)?.push(b); map.get(b)?.push(a); }
  return map;
}

// 到「敌方相邻城镇」的最少跳数，用来判断部队离前线有多远
function hopsToFront(data, state, side, neighbors) {
  const dist = new Map();
  const queue = [];
  for (const city of data.cities) {
    if (state.owners[city.id] !== side) continue;
    if ((neighbors.get(city.id) || []).some((id) => state.owners[id] !== side)) { dist.set(city.id, 0); queue.push(city.id); }
  }
  for (let i = 0; i < queue.length; i++) {
    const city = queue[i];
    for (const next of neighbors.get(city) || []) {
      if (state.owners[next] !== side || dist.has(next)) continue;
      dist.set(next, dist.get(city) + 1);
      queue.push(next);
    }
  }
  return dist;
}

function sideReport(Engine, state, side) {
  const units = Engine.activeUnits(state).filter((unit) => unit.side === side && !unit.parent && unit.strength > 0);
  const orders = {};
  let noOrder = 0;
  let fresh = 0;
  for (const unit of units) {
    const type = unit.order?.type || 'none';
    orders[type] = (orders[type] || 0) + 1;
    if (!unit.order) noOrder++;
    if (unit.order && (unit.orderDays ?? 0) > 60) fresh++;
  }
  const sum = (key) => units.reduce((n, unit) => n + Number(unit[key] ?? 0), 0);
  return {
    units: units.length, orders, noOrder, stuckOrders: fresh,
    strength: Math.round(sum('strength')),
    food: units.length ? Math.round(sum('food') / units.length) : 0,
    org: units.length ? Math.round(sum('org') / units.length) : 0,
    delegated: units.filter((unit) => unit.delegated).length,
  };
}

function main() {
  const world = loadWorld();
  const { Engine, era } = world;
  const random = rngOf(20261201);
  const modes = ['civil', 'civil', 'civil', 'ww2', 'korea', 'grand'];
  let stalled = 0;
  const reports = [];
  let lastState = null;
  let lastTrace = [];
  let lastNeighbors = new Map();

  for (let game = 0; game < GAMES; game++) {
    const mode = modes[Math.floor(random() * modes.length)];
    const data = era(mode);
    const neighbors = neighborsOf(data);
    const scenario = data.scenarios[Math.floor(random() * data.scenarios.length)];
    const side = random() < 0.5 ? 'ccp' : 'roc';
    const state = Engine.createGame(data, {
      scenarioId: scenario.id, side, difficulty: 'normal',
      historyMode: random() < 0.5 ? 'dynamic' : 'historical', scope: 'national', goal: 'mainland',
    });
    for (const unit of Engine.activeUnits(state)) {
      if (!unit.parent && unit.side === side) { try { Engine.setDelegated(state, unit.id, true); } catch { /* 编制内 */ } }
    }
    try { Engine.setAirMission(state, 'superiority'); } catch { /* 无空军 */ }

    let signature = Object.values(state.owners).join('');
    globalThis.__civilTrace = [];
    let quiet = 0;
    let stalledNow = false;
    let maxQuiet = 0;
    let played = 0;
    const quietStart = { day: 0, date: state.date };
    const dates = [];
    for (; played < DAYS; played++) {
      const before = state.date;
      Engine.step(data, state, 1);
      dates.push(state.date);
      if (globalThis.__civilTrace.length > 4000) globalThis.__civilTrace.splice(0, 3000);
      const next = Object.values(state.owners).join('');
      if (next !== signature) { quiet = 0; signature = next; quietStart.day = played; quietStart.date = before; }
      else {
        quiet++;
        if (quiet > maxQuiet) maxQuiet = quiet;
        // 刚满 45 天就抓现场：这才是停摆发生的那一刻，继续跑到结束会把现场冲掉
        if (quiet === 45 && !stalledNow) { stalledNow = true; break; }
      }
      if (state.winner || state.ceasefire) break;
      if ((played + 1) % 30 === 0) {
        for (const unit of Engine.activeUnits(state)) {
          if (!unit.parent && unit.side === side && !unit.delegated) { try { Engine.setDelegated(state, unit.id, true); } catch { /* 编制内 */ } }
        }
      }
    }
    if (maxQuiet < 45 || state.winner || state.ceasefire || played < 60) continue;
    stalled++;
    console.log('日期序列尾部：' + dates.slice(-12).join(','));
    console.log('STALL 起始 ' + quietStart.date + ' → 结束时 ' + state.date + '，共跑 ' + played + ' 天；winner=' + String(state.winner) + ' ceasefire=' + String(state.ceasefire) + ' prep=' + String(state.prepDaysLeft));
    lastState = state;
    lastTrace = globalThis.__civilTrace.slice(-6000);
    lastNeighbors = neighbors;

    const plan = (state.plans || []).find((item) => item.aiGenerated && item.status === 'active');
    const hops = { ccp: hopsToFront(data, state, 'ccp', neighbors), roc: hopsToFront(data, state, 'roc', neighbors) };
    const farUnits = {};
    for (const who of ['ccp', 'roc']) {
      const map = hops[who];
      farUnits[who] = Engine.activeUnits(state)
        .filter((unit) => unit.side === who && !unit.parent && unit.strength > 0)
        .reduce((count, unit) => count + ((map.get(unit.city) ?? 99) >= 3 ? 1 : 0), 0);
    }
    const lastBattle = state.lastBattleDate || '-';
    reports.push({
      game, mode, scenario: scenario.id, side, played, maxQuiet,
      quietFrom: quietStart.date, lastBattle,
      plan: plan ? { target: plan.target, units: plan.units.length, stance: plan.stance, updated: plan.updated } : null,
      ccp: sideReport(Engine, state, 'ccp'),
      roc: sideReport(Engine, state, 'roc'),
      farUnits,
      battles: Object.keys(state.battles || {}).length,
    });
  }

  reports.sort((a, b) => b.maxQuiet - a.maxQuiet);
  if (process.env.DUMP) {
    const top = reports[0];
    if (top && lastState) {
      console.log('—— 明细（停摆 ' + top.maxQuiet + ' 天）——');
      const logs = (lastState.log || []).slice(-18);
      for (const entry of logs) console.log('LOG ' + entry.date + ' [' + entry.type + '] ' + String(entry.text || '').slice(0, 110));
      for (const unit of Engine.activeUnits(lastState)) {
        if (unit.parent || unit.strength <= 0) continue;
        console.log([unit.side, unit.id, unit.name, 'at=' + unit.city,
          'order=' + (unit.order ? unit.order.type + '>' + unit.order.target + '/' + (unit.orderDays ?? 0) : 'none'),
          'del=' + Boolean(unit.delegated), 'auto=' + Boolean(unit.automatedOrder),
          'man=' + Boolean(unit.manualAssignment), 'garr=' + (unit.garrison || '-'),
          'inactive=' + Boolean(unit.inactive), 'food=' + Math.round(unit.food), 'org=' + Math.round(unit.org),
          'str=' + Math.round(unit.strength)].join(' '));
      }
      const byCity = new Map();
      for (const unit of Engine.activeUnits(lastState)) {
        if (unit.strength <= 0) continue;
        const key = unit.city + '|' + unit.side;
        byCity.set(key, (byCity.get(key) || 0) + unit.strength);
      }
      const seen = new Set();
      for (const unit of Engine.activeUnits(lastState)) {
        if (unit.parent || unit.strength <= 0 || seen.has(unit.city + unit.side)) continue;
        seen.add(unit.city + unit.side);
        const around = (lastNeighbors.get(unit.city) || []).map((id) => id + ':' + (lastState.owners[id] || '?')
          + '=' + Math.round((byCity.get(id + '|' + (lastState.owners[id] || '')) || 0) / 1000) + 'k');
        console.log('FRONT ' + unit.side + ' ' + unit.city + ' 本城 ' + Math.round((byCity.get(unit.city + '|' + unit.side) || 0) / 1000) + 'k ← ' + around.join(' '));
      }
      const idleIds = Engine.activeUnits(lastState).filter((unit) => !unit.parent && unit.strength > 0 && !unit.order)
        .map((unit) => unit.id).slice(0, 3);
      const trace = lastTrace;
      const childOf = new Map();
      for (const unit of lastState.units) if (unit.parent) { if (!childOf.has(unit.parent)) childOf.set(unit.parent, []); childOf.get(unit.parent).push(unit.id); }
      const leavesOf = (id) => (childOf.get(id) ? childOf.get(id).flatMap(leavesOf) : [id]);
      for (const id of idleIds) {
        const family = [id, ...leavesOf(id)];
        const rows = trace.filter((row) => family.includes(row.id)).slice(-10);
        console.log('TRACE ' + id + '（链条 ' + family.length + ' 个）: ' + (rows.length ? rows.map((row) => row.id + ' ' + row.date + ' ' + row.act + (row.act === 'assign' ? '(' + row.type + '>' + row.target + ' @' + String(row.from||'').slice(0,34) + ')' : row.from ? '(' + row.from + ')' : '')).join(' | ') : '全程没有任何命令'));
      }
      const cands = trace.filter((row) => row.act === 'cand');
      console.log('最后一天的分支评估（末 8 条）：');
      for (const row of cands.slice(-8)) console.log('  CAND ' + row.id + ' ' + row.from);
      const steps = trace.filter((row) => row.act === 'step');
      console.log('step 记录（末尾 4 条）：' + steps.slice(-4).map((row) => row.date + ' ' + row.from).join(' | '));
      const calls = trace.filter((row) => row.act === 'aiOrders');
      console.log('aiOrders 调用记录（末尾 3 条）：' + (calls.slice(-3).map((row) => row.date + ' ' + row.from).join(' | ') || '一次都没有'));
      console.log('状态：prepDaysLeft=' + (lastState.prepDaysLeft ?? 0) + ' 日期=' + lastState.date);
      const lastDates = [...new Set(trace.map((row) => row.date))].slice(-2);
      const assigns = trace.filter((row) => row.act === 'assign' && lastDates.includes(row.date));
      console.log('最后两天被下令的部队数：' + assigns.length + '（' + assigns.slice(0, 6).map((row) => row.id + ':' + row.type).join(', ') + '）');
    }
  }
  for (const item of reports.slice(0, 12)) console.log(JSON.stringify(item));
  console.log('\n停摆局 ' + stalled + '/' + GAMES + '；其中计划卡住 '
    + reports.filter((item) => item.plan && item.plan.updated === item.quietFrom).length
    + '，远离前线(≥3 跳)的部队总数 ' + reports.reduce((n, item) => n + item.farUnits.ccp + item.farUnits.roc, 0));
}

main();
