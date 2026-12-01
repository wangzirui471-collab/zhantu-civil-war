#!/usr/bin/env node
'use strict';

// 战图 · 基线固化脚本
// 用法：node scripts/capture-baseline.cjs [输出目录]
// 作用：用固定种子与固定命令脚本跑一遍真实引擎，产出可比对的语义指纹。
// 用途：重构前后各跑一次，比对 date/winner/tally/owners 等语义字段，验证行为等价。

const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const outDir = path.resolve(process.argv[2] || path.join(ROOT, 'docs', 'parity', 'baseline'));

for (const file of ['engine-service/src/data/civil.js', 'engine-service/src/data/ww2.js', 'engine-service/src/data/korea.js', 'engine-service/src/data/world.js', 'engine-service/src/data/world-cities-ext.js', 'engine-service/src/data/adapters.js', 'engine-service/src/core/engine.js', 'engine-service/src/core/timeline.js']) {
  require(path.join(ROOT, file));
}

const Data = globalThis.CivilWarData;
const Engine = globalThis.CivilWarEngine;
const Timeline = globalThis.CivilWarTimeline;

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

// 语义指纹：只取与玩法等价相关的字段，避开 Date.now() 生成的部队 ID（见 refactor-plan §1.4）。
function fingerprint(state, data) {
  const cityOwners = {};
  for (const city of data.cities) cityOwners[city.id] = state.owners[city.id] || null;
  const units = state.units
    .map(u => ({
      name: u.name, side: u.side, city: u.city,
      strength: Math.round(u.strength || 0),
      org: Math.round(u.org ?? 0),
      morale: Math.round(u.morale ?? 0),
      order: u.order?.type || null,
      orderTarget: u.order?.target || null,
    }))
    .sort((a, b) => (a.name + a.city).localeCompare(b.name + b.city, 'zh'));
  const economy = {};
  for (const side of ['ccp', 'roc']) {
    economy[side] = {};
    for (const key of ['food', 'arms', 'manpower', 'treasury']) {
      economy[side][key] = Math.round(state.economy?.[side]?.[key] ?? 0);
    }
  }
  return {
    date: state.date,
    player: state.player,
    scenarioId: state.scenarioId,
    winner: state.winner || null,
    ceasefire: Boolean(state.ceasefire),
    cityOwners,
    ownedCount: {
      ccp: Object.values(cityOwners).filter(s => s === 'ccp').length,
      roc: Object.values(cityOwners).filter(s => s === 'roc').length,
    },
    units,
    unitCount: units.length,
    economy,
    tally: JSON.parse(JSON.stringify(state.tally || {})),
    plans: (state.plans || []).map(p => ({ id: p.id, mode: p.mode, target: p.target, status: p.status })),
    logTail: (state.log || []).slice(-40).map(e => ({ date: e.date, text: e.text, type: e.type })),
  };
}

// 固定命令脚本：每 10 天给每支可指挥部队下达一次确定性命令。
function applyScript(state, data, day, random) {
  const side = state.player;
  const roots = Engine.activeUnits(state).filter(u => u.side === side && !u.parent && u.strength > 0);
  if (!roots.length) return 0;
  let issued = 0;
  const count = Math.min(6, roots.length);
  for (let i = 0; i < count; i++) {
    const unit = roots[Math.floor(random() * roots.length)];
    if (!unit) continue;
    const neighbors = (data.links || [])
      .filter(pair => pair.includes(unit.city))
      .map(pair => (pair[0] === unit.city ? pair[1] : pair[0]));
    if (!neighbors.length) continue;
    const enemies = neighbors.filter(c => state.owners[c] !== side);
    const friends = neighbors.filter(c => state.owners[c] === side);
    const pool = enemies.length && day % 20 === 0 ? enemies : (friends.length ? friends : enemies);
    if (!pool.length) continue;
    const target = pool[Math.floor(random() * pool.length)];
    const type = state.owners[target] === side ? 'move' : 'advance';
    try {
      const result = Engine.order(data, state, unit.id, type, target);
      if (result && result.ok) issued++;
    } catch { /* 命令非法则跳过，保持脚本确定性 */ }
  }
  return issued;
}

const RUNS = [
  { scenarioId: 'war1946', side: 'ccp', difficulty: 'normal', days: 180, seed: 20261201 },
  { scenarioId: 'liaoshen', side: 'ccp', difficulty: 'hard', days: 90, seed: 20261202 },
  { scenarioId: 'liaoshen', side: 'roc', difficulty: 'normal', days: 90, seed: 20261203 },
  { scenarioId: 'huaihai', side: 'ccp', difficulty: 'devil', days: 120, seed: 20261204 },
];

const results = [];
fs.mkdirSync(outDir, { recursive: true });

for (const run of RUNS) {
  const random = rngOf(run.seed);
  const started = Date.now();
  const state = Engine.createGame(Data, {
    scenarioId: run.scenarioId, side: run.side, difficulty: run.difficulty,
    historyMode: 'dynamic', scope: 'national', goal: 'mainland',
  });
  const timeline = Timeline.create(state, Engine);
  let orders = 0;
  for (let day = 0; day < run.days; day++) {
    if (day % 10 === 0 && !state.winner && !state.ceasefire) orders += applyScript(state, Data, day, random);
    Engine.step(Data, state, 1);
    if (state.winner || state.ceasefire) break;
  }
  const fp = fingerprint(state, Data);
  const raw = Timeline.serialize(state, timeline);
  const file = path.join(outDir, `${run.scenarioId}-${run.side}-${run.difficulty}.json`);
  fs.writeFileSync(file, JSON.stringify({ run, orders, fingerprint: fp }, null, 1));
  results.push({
    run, orders, file: path.relative(ROOT, file),
    date: fp.date, winner: fp.winner, ceasefire: fp.ceasefire,
    ownedCount: fp.ownedCount, unitCount: fp.unitCount,
    saveKB: Math.round(raw.length / 1024), ms: Date.now() - started,
  });
  console.log(`[baseline] ${run.scenarioId}/${run.side}/${run.difficulty} → ${fp.date} `
    + `winner=${fp.winner || '-'} ccp=${fp.ownedCount.ccp} roc=${fp.ownedCount.roc} `
    + `units=${fp.unitCount} ${Math.round(raw.length / 1024)}KB ${Date.now() - started}ms`);
}

fs.writeFileSync(path.join(outDir, 'index.json'), JSON.stringify({
  generatedAt: new Date().toISOString(),
  engineApiCount: Object.keys(Engine).filter(k => k !== 'metadata').length,
  metadataKeys: Object.keys(Engine.metadata).length,
  cities: Data.cities.length,
  links: Data.links.length,
  unitDefs: Data.units.length,
  scenarios: Data.scenarios.length,
  runs: results,
}, null, 1));

console.log('\n基线已写入 ' + path.relative(ROOT, outDir));
