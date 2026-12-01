#!/usr/bin/env node
'use strict';

// 战图 · 三模块十万次压力测试
//   模块 save   ：存档序列化 → 解析 → 再序列化，验证字节级幂等、不含运行时地形、体积上限、
//                读档后再推进的结果与原状态一致（RNG 必须随档走，否则读档改命）。
//   模块 engine ：逐日推进并校验不变量（归属、兵力、补给、组织度、经济、支持度、胜负、日期），
//                同时统计推进度，抓“全国地图上一动不动”这类停摆回归。
//   模块 render ：区域集群兵牌布局，验证不重叠、不越界、宽度合规、兵力守恒、同输入同输出。
//
// 用法：node scripts/stress-100k.cjs <save|engine|render|all> [次数] [并发]
// 环境变量：STRESS_SEED（默认 20261129）、STRESS_OUT（结果前缀）

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const SIDES = ['ccp', 'roc'];

const WORKER_FLAG = '--worker';

function rngOf(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6D2B79F5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashOf(text) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16);
}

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
  return {
    Engine: globalThis.CivilWarEngine,
    Timeline: globalThis.CivilWarTimeline,
    RegionCards: globalThis.CivilWarRegionCards,
    era,
  };
}

function fingerprint(state) {
  const owners = Object.keys(state.owners).sort().map((id) => id + ':' + state.owners[id]).join(',');
  const units = state.units
    .map((unit) => unit.id + ':' + Math.round((unit.strength || 0) * 100) + ':' + unit.city + ':' + Math.round((unit.org || 0) * 10))
    .sort().join('|');
  return [state.date, hashOf(owners), hashOf(units), state.winner || '-', state.ceasefire ? 'cf' : '-'].join('#');
}

// ───────────────────────── 模块 save ─────────────────────────

// 单条存档样本。一局打完只需要补这一条，不能整池重建——
// 原来任何一条结束就重建 12 局，一次白烧十几秒，十万次跑不完就是这个原因。
function makeEntry(world, seed, mode) {
  const { Engine, Timeline, era } = world;
  const random = rngOf(seed);
  const data = era(mode);
  const scenario = data.scenarios[Math.floor(random() * data.scenarios.length)];
  const side = random() < 0.5 ? 'ccp' : 'roc';
  const state = Engine.createGame(data, { scenarioId: scenario.id, side, historyMode: 'dynamic', scope: 'national', goal: 'mainland' });
  const timeline = Timeline.create(state, Engine);
  const warm = 10 + Math.floor(random() * 70);
  Engine.step(data, state, warm);
  return { data, state, timeline, mode, scenario: scenario.id, side, warm };
}

function savePool(world, seed) {
  const entries = [];
  for (const mode of ['civil', 'ww2', 'korea', 'grand']) {
    for (let slot = 0; slot < 3; slot++) entries.push(makeEntry(world, seed + entries.length * 131, mode));
  }
  return entries;
}

function runSave(world, start, end, seed) {
  const { Engine, Timeline } = world;
  // 每个分片用不同种子：否则所有 worker 造出同一批存档，十万次只剩十分之一的独立样本。
  const pool = savePool(world, seed + start * 7919);
  const failures = [];
  const stats = { iterations: 0, maxKB: 0, minKB: Infinity, continueChecks: 0, steps: 0, maxGen: 0 };
  const note = (message, sample) => { if (failures.length < 25) failures.push({ at: stats.iterations, message, sample }); };

  for (let i = start; i < end; i++) {
    const entry = pool[i % pool.length];
    stats.iterations++;
    // 每 250 次让存档往前走两天：链条既能测幂等，也能测状态演化后是否还能稳定回环。
    if (i % 250 === 0) {
      try {
        Engine.step(entry.data, entry.state, 2);
        stats.steps += 2;
      } catch (error) {
        note('推进异常：' + String(error && error.message), { mode: entry.mode, scenario: entry.scenario });
        pool[i % pool.length] = makeEntry(world, seed + i, entry.mode);
        continue;
      }
      if (entry.state.winner || entry.state.ceasefire) {
        pool[i % pool.length] = makeEntry(world, seed + i, entry.mode);
        continue;
      }
    }

    let raw;
    try {
      raw = Timeline.serialize(entry.state, entry.timeline);
    } catch (error) {
      note('序列化抛错：' + String(error && error.message), { mode: entry.mode, scenario: entry.scenario });
      continue;
    }
    const kb = raw.length / 1024;
    stats.maxKB = Math.max(stats.maxKB, kb);
    stats.minKB = Math.min(stats.minKB, kb);
    if (raw.indexOf('terrainData') !== -1) note('存档里混入了运行时地形 terrainData', { mode: entry.mode, kb: Math.round(kb) });
    if (kb > 3072) note('存档体积超标 ' + Math.round(kb) + 'KB', { mode: entry.mode, scenario: entry.scenario });

    let parsed;
    try {
      parsed = Timeline.parse(raw);
      Engine.prepare(entry.data, parsed.state);
      Engine.prepare(entry.data, parsed.timeline.origin);
    } catch (error) {
      note('解析抛错：' + String(error && error.message), { mode: entry.mode, scenario: entry.scenario, kb: Math.round(kb) });
      continue;
    }

    if (parsed.state.date !== entry.state.date) note('回环日期漂移 ' + entry.state.date + ' → ' + parsed.state.date, { mode: entry.mode });
    if (parsed.state.units.length !== entry.state.units.length) {
      note('回环部队数不一致 ' + entry.state.units.length + ' → ' + parsed.state.units.length, { mode: entry.mode });
    }
    if (Object.keys(parsed.state.owners || {}).length !== Object.keys(entry.state.owners || {}).length) {
      note('回环城镇数不一致', { mode: entry.mode });
    }

    let raw2;
    try {
      raw2 = Timeline.serialize(parsed.state, parsed.timeline);
    } catch (error) {
      note('二次序列化抛错：' + String(error && error.message), { mode: entry.mode });
      continue;
    }
    if (raw2 !== raw) {
      let k = 0;
      while (k < Math.min(raw.length, raw2.length) && raw[k] === raw2[k]) k++;
      note('回环不幂等（字节差异 @' + k + '）', {
        mode: entry.mode, scenario: entry.scenario,
        left: raw.slice(Math.max(0, k - 60), k + 60), right: raw2.slice(Math.max(0, k - 60), k + 60),
      });
    }
    // 链条继续：把解析结果当成下一代输入，累计漂移会在字节比对里暴露。
    entry.state = parsed.state;
    entry.timeline = parsed.timeline;

    if (i % 1000 === 0) {
      stats.continueChecks++;
      const a = Timeline.parse(raw);
      const b = Timeline.parse(raw);
      Engine.prepare(entry.data, a.state);
      Engine.prepare(entry.data, b.state);
      Engine.prepare(entry.data, a.timeline.origin);
      Engine.prepare(entry.data, b.timeline.origin);
      const before = a.state.date;
      try {
        Engine.step(entry.data, a.state, 3);
        Engine.step(entry.data, b.state, 3);
      } catch (error) {
        note('读档后推进抛错：' + String(error && error.message), { mode: entry.mode });
        continue;
      }
      if (fingerprint(a.state) !== fingerprint(b.state)) {
        note('同一存档读两次，再各推进三天，结果不同（RNG 未随档保存）', { mode: entry.mode, scenario: entry.scenario });
      }
      // 三天应该正好推三个日期；差一天就说明读档后日历被重置或多走了一天。
      const expect = new Date(Date.parse(before) + 3 * 86400000).toISOString().slice(0, 10);
      if (a.state.date !== expect) note('读档后推进日期不连续 ' + before + ' +3天 → ' + a.state.date, { mode: entry.mode });
    }
  }
  return { module: 'save', range: [start, end], failures, stats };
}

// ───────────────────────── 模块 engine ─────────────────────────

function checkDay(state, data, index) {
  const problems = [];
  const ownerIds = Object.keys(state.owners || {});
  if (ownerIds.length !== data.cities.length) problems.push('归属数量 ' + ownerIds.length + '/' + data.cities.length);
  let foreign = null;
  for (const id in state.owners) {
    if (!SIDES.includes(state.owners[id])) { foreign = id + '=' + state.owners[id]; break; }
  }
  if (foreign) problems.push('归属异常 ' + foreign);

  for (const side of SIDES) {
    const support = state.warSupport?.[side];
    if (!Number.isFinite(support) || support < 0 || support > 100) problems.push('支持度异常 ' + side + '=' + support);
    const economy = state.economy?.[side] || {};
    for (const key of ['food', 'arms', 'manpower']) {
      const value = economy[key];
      if (!Number.isFinite(value) || value < 0) { problems.push('经济异常 ' + side + '.' + key + '=' + value); break; }
    }
  }
  for (const unit of state.units) {
    if (!Number.isFinite(unit.strength) || unit.strength < 0) { problems.push('兵力异常 ' + unit.id + '=' + unit.strength); break; }
    if (!Number.isFinite(unit.food) || unit.food < 0 || unit.food > 100) { problems.push('补给异常 ' + unit.id + '=' + unit.food); break; }
    if (!Number.isFinite(unit.org) || unit.org < 0 || unit.org > 100) { problems.push('组织度异常 ' + unit.id + '=' + unit.org); break; }
  }
  if (state.winner && !SIDES.includes(state.winner)) problems.push('胜方异常 ' + state.winner);
  if (!Number.isFinite(Date.parse(state.date))) problems.push('日期非法 ' + state.date);
  if (state.units.length > 8000) problems.push('部队膨胀 ' + state.units.length);
  if ((state.log || []).length > 60000) problems.push('日志膨胀 ' + (state.log || []).length);

  // 一方已占全部城镇却既不判胜也不停战：胜负判定漏掉的典型形态。
  const total = data.cities.length;
  let ccp = 0;
  for (const id in state.owners) if (state.owners[id] === 'ccp') ccp++;
  const sweep = ccp === total || ccp === 0;
  if (sweep && !state.winner && !state.ceasefire) problems.push('全境已归一方但未判胜负');
  return problems;
}

const neighborCache = new WeakMap();
function neighborsOf(data) {
  let map = neighborCache.get(data);
  if (!map) {
    map = new Map(data.cities.map((city) => [city.id, []]));
    for (const [a, b] of data.links || []) {
      map.get(a)?.push(b);
      map.get(b)?.push(a);
    }
    neighborCache.set(data, map);
  }
  return map;
}

function runEngine(world, start, end, seed) {
  const { Engine, Timeline, era } = world;
  const random = rngOf(seed + 977 + start * 131);
  const failures = [];
  const stats = {
    days: 0, games: 0, maxDays: 0, maxUnits: 0, changes: 0, stalledGames: 0,
    holdingStalemates: 0, holdingStalematesMaxRatio: 0,
    byMode: {}, victories: { ccp: 0, roc: 0 }, ceasefire: 0, unfinished: 0,
  };
  const note = (message, sample) => { if (failures.length < 25) failures.push({ at: stats.days, message, sample }); };

  let target = end - start;
  let done = 0;
  while (done < target) {
    const mode = ['civil', 'civil', 'civil', 'ww2', 'korea', 'grand'][Math.floor(random() * 6)];
    const data = era(mode);
    const mapNeighbors = neighborsOf(data);
    const scenario = data.scenarios[Math.floor(random() * data.scenarios.length)];
    const side = random() < 0.5 ? 'ccp' : 'roc';
    const budget = Math.min(target - done, 30 + Math.floor(random() * 180));
    let state;
    let timeline;
    try {
      state = Engine.createGame(data, { scenarioId: scenario.id, side, difficulty: ['normal', 'hard', 'devil'][Math.floor(random() * 3)], historyMode: random() < 0.5 ? 'dynamic' : 'historical', scope: 'national', goal: 'mainland' });
      timeline = Timeline.create(state, Engine);
      for (const unit of Engine.activeUnits(state)) {
        if (!unit.parent && unit.side === side) { try { Engine.setDelegated(state, unit.id, true); } catch { /* 编制内单位 */ } }
      }
      try { Engine.setAirMission(state, 'superiority'); } catch { /* 无空军 */ }
    } catch (error) {
      note('建局失败：' + String(error && error.message), { mode, scenario: scenario.id });
      done += 1;
      continue;
    }
    stats.games++;
    const bucket = stats.byMode[mode] || (stats.byMode[mode] = { games: 0, days: 0 });
    bucket.games++;

    const battlesNow = () => Object.values(state.tally || {}).reduce((sum, item) => sum + (item.battles || 0), 0);
    let signature = Object.values(state.owners).join('');
    let quiet = 0;
    let maxQuiet = 0;
    let battlesMark = battlesNow();
    let played = 0;
    let changes = 0;
    while (played < budget) {
      try {
        Engine.step(data, state, 1);
      } catch (error) {
        note('推演抛错：' + String(error && error.stack || error).slice(0, 300), { mode, scenario: scenario.id, day: played + 1, date: state.date });
        break;
      }
      played++;
      stats.days++;
      done++;
      bucket.days++;
      if (state.units.length > stats.maxUnits) stats.maxUnits = state.units.length;

      const problems = checkDay(state, data, stats.days);
      if (problems.length) {
        note('第 ' + played + ' 天（' + state.date + '）：' + problems[0], { mode, scenario: scenario.id, side });
      }

      const next = Object.values(state.owners).join('');
      if (next !== signature) {
        changes++;
        stats.changes++;
        quiet = 0;
        signature = next;
        battlesMark = battlesNow();
      } else {
        quiet++;
        if (quiet > maxQuiet) maxQuiet = quiet;
      }
      if (state.winner || state.ceasefire) break;
      if (played % 30 === 0) {
        for (const unit of Engine.activeUnits(state)) {
          if (!unit.parent && unit.side === side && !unit.delegated) {
            try { Engine.setDelegated(state, unit.id, true); } catch { /* 编制内单位 */ }
          }
        }
      }
    }
    stats.maxDays = Math.max(stats.maxDays, played);
    if (state.winner === 'ccp' || state.winner === 'roc') stats.victories[state.winner]++;
    else if (state.ceasefire) stats.ceasefire++;
    else stats.unfinished++;
    // 一个半月地图上没换过一城，而双方都还有部队：这就是“停摆”。
    if (quiet >= 45 && !state.winner && played >= 60) {
      stats.stalledGames++;
      let frontier = 0;
      for (const city of data.cities) {
        if (state.owners[city.id] !== 'ccp') continue;
        for (const neighbor of mapNeighbors.get(city.id) || []) if (state.owners[neighbor] === 'roc') frontier++;
      }
      const battles = battlesNow();
      const fought = battles - battlesMark;
      // 兵力悬殊时弱势方固守是正确战术，不该算"停摆"：单独统计，不塞进失败样本。
      const strengthOf = (who) => Engine.activeUnits(state)
        .filter((unit) => unit.side === who && !unit.parent && unit.strength > 0)
        .reduce((sum, unit) => sum + unit.strength, 0);
      const imbalance = Math.max(strengthOf('ccp'), strengthOf('roc'))
        / Math.max(1, Math.min(strengthOf('ccp'), strengthOf('roc')));
      if (!fought && frontier > 0 && imbalance >= 1.6) {
        stats.holdingStalemates = (stats.holdingStalemates || 0) + 1;
        stats.holdingStalematesMaxRatio = Math.max(stats.holdingStalematesMaxRatio || 0, Math.round(imbalance * 10) / 10);
      } else {
        // 战斗还在打却一城不落 = 久攻不下；连战斗都停了 = 真的不动了。两者严重程度完全不同。
        note((fought > 0 ? '久攻不下：' : '停摆：') + '连续 ' + quiet + ' 天无归属变化（' + scenario.id + '/' + mode + '）',
          { mode, scenario: scenario.id, side, played, frontierEdges: frontier, battlesSince: fought,
            imbalance: Math.round(imbalance * 10) / 10, units: state.units.length });
      }
    }
  }
  stats.avgChangesPer30 = stats.days ? Number((stats.changes / stats.days * 30).toFixed(2)) : 0;
  return { module: 'engine', range: [start, end], failures, stats };
}

// ───────────────────────── 模块 render ─────────────────────────

function runRender(world, start, end, seed) {
  const { RegionCards } = world;
  const data = globalThis.CivilWarData;
  const regions = [...new Set(data.cities.map((city) => city.region))];
  const byRegion = new Map();
  for (const city of data.cities) {
    if (!byRegion.has(city.region)) byRegion.set(city.region, []);
    byRegion.get(city.region).push(city);
  }
  const viewports = [[390, 780], [414, 896], [768, 1024], [1280, 720], [1440, 900], [1920, 1080], [2560, 1440]];
  const random = rngOf(seed + 4241 + start * 131);
  const failures = [];
  const stats = {
    iterations: 0, cards: 0, dropped: 0, maxCards: 0, narrow: 0, wide: 0,
    viewports: {}, dropHistogram: {},
  };
  const note = (message, sample) => { if (failures.length < 25) failures.push({ at: stats.iterations, message, sample }); };

  // 与 map.js 一致的近似投影：把国共战区的经纬度装进画布。
  const project = (lon, lat, width, height) => [
    ((lon - 73) / (135 - 73)) * width * 0.92 + width * 0.04,
    ((54 - lat) / (54 - 18)) * height * 0.92 + height * 0.04,
  ];

  for (let i = start; i < end; i++) {
    stats.iterations++;
    const [width, height] = viewports[Math.floor(random() * viewports.length)];
    const narrow = width < 520;
    if (narrow) stats.narrow++; else stats.wide++;
    const key = width + 'x' + height;
    stats.viewports[key] = (stats.viewports[key] || 0) + 1;

    const clusterCount = random() < 0.15 ? 1 : 1 + Math.floor(random() * (regions.length * 2));
    const clusters = [];
    for (let c = 0; c < clusterCount; c++) {
      const region = regions[Math.floor(random() * regions.length)];
      const pool = byRegion.get(region);
      const sample = Math.max(1, Math.min(pool.length, 1 + Math.floor(random() * 60)));
      let lon = 0;
      let lat = 0;
      for (let k = 0; k < sample; k++) {
        const city = pool[Math.floor(random() * pool.length)];
        lon += city.lon;
        lat += city.lat;
      }
      lon /= sample;
      lat /= sample;
      // 10% 的集群故意落在画布边缘外，验证越界时会被丢弃而不是画到 UI 上。
      const outside = random() < 0.1;
      const [x, y] = project(lon, lat, width, height);
      clusters.push({
        area: region,
        side: random() < 0.5 ? 'ccp' : 'roc',
        x: outside ? (random() < 0.5 ? -60 : width + 60) : x + (random() - 0.5) * 40,
        y: outside ? (random() < 0.5 ? -60 : height + 60) : y + (random() - 0.5) * 40,
        total: Math.round(Math.exp(7 + random() * 4)),
        memberIds: ['u' + i + '_' + c],
      });
    }
    const takenCount = Math.floor(random() * 32);
    const taken = [];
    for (let t = 0; t < takenCount; t++) {
      taken.push({
        left: random() * width, top: random() * height,
        width: 42 + random() * 60, height: 14 + random() * 12,
      });
    }

    const input = { clusters, width, height, taken };
    const result = RegionCards.layout(input);
    const again = RegionCards.layout(input);

    stats.cards += result.cards.length;
    stats.dropped += result.dropped.length;
    stats.maxCards = Math.max(stats.maxCards, result.cards.length);
    const dropRate = clusters.length ? result.dropped.length / clusters.length : 0;
    const bucket = dropRate === 0 ? '0' : dropRate < 0.2 ? '<20%' : dropRate < 0.5 ? '<50%' : '>=50%';
    stats.dropHistogram[bucket] = (stats.dropHistogram[bucket] || 0) + 1;

    // 同输入必须同输出，否则每次重绘兵牌都会跳位置。
    if (JSON.stringify(result.cards) !== JSON.stringify(again.cards)) note('布局不稳定：同输入两次结果不同', { width, height });

    // 1. 卡片之间不重叠。必须用矩形相交判：两张卡宽度不等时，“中心距 < 最大宽”会把并排的牌误判成重叠。
    const intersects = (first, second) => first.left < second.left + second.width
      && second.left < first.left + first.width
      && first.top < second.top + second.height
      && second.top < first.top + first.height;
    for (let a = 0; a < result.cards.length; a++) {
      for (let b = a + 1; b < result.cards.length; b++) {
        const first = result.cards[a];
        const second = result.cards[b];
        if (intersects(first, second)) {
          note('卡片重叠：' + first.text + ' / ' + second.text, {
            width, height,
            a: { l: +first.left.toFixed(1), t: +first.top.toFixed(1), w: +first.width.toFixed(1) },
            b: { l: +second.left.toFixed(1), t: +second.top.toFixed(1), w: +second.width.toFixed(1) },
          });
          a = result.cards.length;
          b = result.cards.length;
        }
      }
    }
    // 2. 不越界
    for (const card of result.cards) {
      if (card.left < -10 || card.top < -10 || card.left + card.width > width + 10 || card.top + card.height > height + 10) {
        note('卡片越界：' + card.text + ' @' + Math.round(card.left) + ',' + Math.round(card.top), { width, height });
        break;
      }
    }
    // 3. 宽度与字号合规
    for (const card of result.cards) {
      const min = narrow ? 40 : 52;
      if (card.width < min || card.width > 84) { note('卡片宽度越限 ' + card.width, { width }); break; }
      if (card.fontPx !== (narrow ? 9 : 10)) { note('字号与视口不匹配 ' + card.fontPx, { width }); break; }
    }
    // 4. 兵力守恒：画出来的 + 丢弃的 = 输入总量
    const inputTotal = clusters.reduce((sum, cluster) => sum + cluster.total, 0);
    const outputTotal = result.cards.reduce((sum, card) => sum + card.total, 0)
      + result.dropped.reduce((sum, cluster) => sum + cluster.total, 0);
    if (inputTotal !== outputTotal) note('兵力不守恒 ' + inputTotal + ' → ' + outputTotal, { width, height });
    // 5. 文案格式：地名 + 势力 + 兵力缩写
    for (const card of result.cards) {
      if (!/^(东北|华北|华东|中原|华南|西南|西北|台湾|战区) (共|国) (\d+\.\d万|\d+k)$/.test(card.text)) {
        note('文案格式异常 ' + JSON.stringify(card.text), { width });
        break;
      }
    }
    // 6. 不遮挡已有兵牌
    for (const card of result.cards) {
      const hit = taken.find((marker) => intersects(card, { ...marker, height: marker.height || 19 }));
      if (hit) {
        note('卡片压住了已有兵牌：' + card.text, {
          width,
          card: { l: +card.left.toFixed(1), t: +card.top.toFixed(1), w: +card.width.toFixed(1) },
          marker: { l: +hit.left.toFixed(1), t: +hit.top.toFixed(1), w: +hit.width.toFixed(1), h: +hit.height.toFixed(1) },
        });
        break;
      }
    }
  }
  return { module: 'render', range: [start, end], failures, stats };
}

// ───────────────────────── 调度 ─────────────────────────

const MODULES = { save: runSave, engine: runEngine, render: runRender };
const MAX_KEYS = new Set(['maxKB', 'maxDays', 'maxUnits', 'maxCards', 'maxGen', 'holdingStalematesMaxRatio']);

function runWorker(moduleName, start, end, seed, outFile) {
  const world = loadWorld();
  const runner = MODULES[moduleName];
  const result = runner(world, start, end, seed);
  fs.writeFileSync(outFile, JSON.stringify(result), 'utf8');
}

function spawnWorker(moduleName, start, end, seed, outFile, timeoutMs) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [__filename, WORKER_FLAG, moduleName, String(start), String(end), String(seed), outFile], {
      // stdin 必须显式 ignore：后台/nohup 运行时发起 shell 一退出，继承来的 stdin 句柄就失效，
      // 后续 spawn 会直接 access denied（退出码 5），表现为“第一批之后全是缺片”。
      cwd: ROOT, stdio: ['ignore', 'inherit', 'inherit'],
    });
    let settled = false;
    // 没有超时的话，只要有一个子进程没回执（机器休眠、被杀）整个调度就永远等下去。
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      try { child.kill('SIGKILL'); } catch { /* 已退出 */ }
      process.stderr.write('[timeout] ' + moduleName + ' ' + start + '-' + end + ' 超时终止\n');
      resolve({ code: -1, file: outFile, start, end, timeout: true });
    }, timeoutMs);
    const finish = (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({ code, file: outFile, start, end });
    };
    child.on('exit', finish);
    child.on('error', () => finish(-1));
  });
}

function merge(moduleName, parts, meta) {
  const failures = [];
  const stats = {};
  for (const part of parts) {
    if (!part) continue;
    failures.push(...(part.failures || []));
    for (const [key, value] of Object.entries(part.stats || {})) {
      if (typeof value === 'number') {
        // 极值字段必须取 max/min：之前一律相加，把“最大存档”变成了八个进程的最大值之和。
        if (key === 'minKB') stats[key] = Math.min(stats[key] ?? Infinity, value);
        else if (MAX_KEYS.has(key)) stats[key] = Math.max(stats[key] ?? 0, value);
        else stats[key] = (stats[key] || 0) + value;
      } else if (value && typeof value === 'object') {
        stats[key] = stats[key] || {};
        for (const [k2, v2] of Object.entries(value)) {
          if (typeof v2 === 'number') stats[key][k2] = (stats[key][k2] || 0) + v2;
          else if (v2 && typeof v2 === 'object') {
            stats[key][k2] = stats[key][k2] || {};
            for (const [k3, v3] of Object.entries(v2)) stats[key][k2][k3] = (stats[key][k2][k3] || 0) + v3;
          }
        }
      }
    }
  }
  if (stats.minKB === Infinity) delete stats.minKB;
  return { module: moduleName, meta, stats, failures };
}

async function main() {
  const argv = process.argv.slice(2);
  if (argv[0] === WORKER_FLAG) {
    const [, moduleName, start, end, seed, outFile] = argv;
    runWorker(moduleName, Number(start), Number(end), Number(seed), outFile);
    return;
  }
  const moduleArg = argv[0] || 'all';
  const iterations = Number(argv[1] || 100000);
  const workers = Number(argv[2] || Math.max(2, Math.min(10, os.cpus().length - 6)));
  const seed = Number(process.env.STRESS_SEED || 20261129);
  const outPrefix = path.resolve(process.env.STRESS_OUT || path.join(ROOT, 'docs', 'stress-100k-' + new Date().toISOString().slice(0, 10).replace(/-/g, '')));
  fs.mkdirSync(path.dirname(outPrefix), { recursive: true });
  const list = moduleArg === 'all' ? ['save', 'engine', 'render'] : [moduleArg];
  for (const name of list) {
    if (!MODULES[name]) { console.error('未知模块：' + name); process.exit(2); }
  }

  const started = Date.now();
  // STRESS_RANGE=起始-结束：只补跑整轮中的一段（种子按全局批次推导，与整轮完全一致），
  // 用于补上被误删/被杀掉的缺片。此时命令行给的次数应等于区间长度。
  const range = (process.env.STRESS_RANGE || '').match(/^(\d+)\s*-\s*(\d+)$/);
  const offset = range ? Number(range[1]) : 0;
  if (range) {
    const span = Number(range[2]) - offset;
    if (span !== iterations) {
      console.error('STRESS_RANGE 区间长度 ' + span + ' 与命令行次数 ' + iterations + ' 不一致');
      process.exit(2);
    }
  }
  const report = { seed, iterations, offset, workers, at: new Date().toISOString(), modules: [] };
  // 一次跑完几十万次时单分片会超过进程超时被 SIGKILL，留下“缺片”的假数据。
  // 分批（STRESS_BATCH，默认 20 万）后既能不超时，也能逐批看到进展与失败样本。
  const batchSize = Math.max(workers, Number(process.env.STRESS_BATCH || 0) || Math.min(iterations, 200000));
  for (const name of list) {
    const batches = Math.max(1, Math.ceil(iterations / batchSize));
    const t0 = Date.now();
    const parts = [];
    let missingTotal = 0;
    let timeoutTotal = 0;
    const logged = new Set();
    process.stdout.write('[' + name + '] ' + iterations + ' 次 / ' + workers + ' 进程'
      + (batches > 1 ? ' / ' + batches + ' 批' : '') + ' …\n');
    for (let b = 0; b < batches; b++) {
      const from = offset + b * batchSize;
      const to = Math.min(offset + iterations, from + batchSize);
      const count = to - from;
      const chunk = Math.ceil(count / workers);
      const jobs = [];
      for (let w = 0; w < workers; w++) {
        const start = from + w * chunk;
        const end = Math.min(to, start + chunk);
        if (start >= end) break;
        jobs.push({ start, end, file: outPrefix + '.' + name + '.' + w + '.json' });
      }
      // 每批换种子，否则同一批样本会被重复跑 N 次；按全局批次号推导，补跑时段与整轮对齐
      const batchSeed = seed + Math.floor(from / batchSize) * 100003;
      // 超时按分片规模自动放大（基线 12 次/秒，留 5 倍余量），显式 STRESS_TIMEOUT 仍然优先
      const timeoutMs = Number(process.env.STRESS_TIMEOUT || Math.max(2400, Math.ceil(chunk / 5))) * 1000;
      const done = await Promise.all(jobs.map((job) => spawnWorker(name, job.start, job.end, batchSeed, job.file, timeoutMs)));
      let bad = 0;
      let got = 0;
      for (const job of done) {
        let part = null;
        try { part = JSON.parse(fs.readFileSync(job.file, 'utf8')); } catch { /* 进程异常退出时缺片 */ }
        try { fs.unlinkSync(job.file); } catch { /* 忽略 */ }
        if (part) { parts.push(part); got++; bad += (part.failures || []).length; }
        for (const failure of (part && part.failures) || []) {
          const key = failure.message + JSON.stringify(failure.sample || {});
          if (logged.has(key) || logged.size > 40) continue;
          logged.add(key);
          process.stdout.write('   ✗ [' + name + ' ' + (from + 1) + '-' + to + '] ' + failure.message
            + '  ' + JSON.stringify(failure.sample || {}) + '\n');
        }
      }
      const batchTimeouts = done.filter((job) => job.timeout).length;
      missingTotal += jobs.length - got;
      timeoutTotal += batchTimeouts;
      const batchMissing = jobs.length - got;
      if (batchMissing) {
        const codes = done.filter((job, i) => i >= got).map((job) => job.code).join(',');
        process.stdout.write('   ! 批 ' + (b + 1) + ' 缺 ' + batchMissing + ' 片，退出码 ' + codes + '\n');
      }
      process.stdout.write('[' + name + '] 批 ' + (b + 1) + '/' + batches + ' · ' + from + '–' + to
        + ' · 失败 ' + bad + (batchMissing ? ' · 缺片 ' + batchMissing : '') + (batchTimeouts ? ' · 超时片 ' + batchTimeouts : '') + '\n');
    }
    const seconds = Math.round((Date.now() - t0) / 1000);
    const merged = merge(name, parts, { iterations, offset, workers, missing: missingTotal, timeouts: timeoutTotal, seconds });
    report.modules.push(merged);
    const lossy = missingTotal > 0 || timeoutTotal > 0;
    process.stdout.write('[' + name + '] 完成 ' + seconds + 's  失败样本 ' + merged.failures.length
      + (missingTotal ? '  缺片 ' + missingTotal : '') + (timeoutTotal ? '  超时 ' + timeoutTotal : '') + '\n');
    if (lossy) {
      // 分片被杀等于样本根本没跑，写“0 失败”会被误读成全绿
      process.stdout.write('   ! 结果不完整：' + (missingTotal || timeoutTotal) + ' 个分片没跑完，本次数据不能作为通过依据\n');
      report.complete = false;
    }
    for (const failure of merged.failures.slice(0, 6)) {
      process.stdout.write('   ✗ ' + failure.message + '  ' + JSON.stringify(failure.sample || {}) + '\n');
    }
  }
  report.seconds = Math.round((Date.now() - started) / 1000);
  report.complete = report.complete !== false;
  const outFile = outPrefix + '.json';
  fs.writeFileSync(outFile, JSON.stringify(report, null, 1), 'utf8');
  process.stdout.write('\n结果写入 ' + outFile + '（总 ' + report.seconds + 's，'
    + (report.complete ? '完整' : '不完整') + '）\n');
}

main().catch((error) => { console.error(error); process.exit(1); });
