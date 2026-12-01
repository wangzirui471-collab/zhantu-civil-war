#!/usr/bin/env node
'use strict';

// 战图 · 大规模自动推演
// 用法：node scripts/mass-sim.cjs [局数] [并发数]
// 环境变量：MASS_SEED（默认 20261128）、MASS_WORKERS（并发）、MASS_OUT（结果路径）、MASS_TRACE（逐局日志）、MASS_TRACE_DAY（逐日日志，值为局号）
// 说明：全部走真实引擎与真实存档序列化；玩家方部队交给司令员 AI，等价于“全自动托管”。
// 并发用独立子进程而不是 worker_threads：每个进程有自己的堆与 GC，实测吞吐高得多。

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const SIDES = ['ccp', 'roc'];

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

function loadEngineWorld() {
  for (const file of ['engine-service/src/data/world.js', 'engine-service/src/data/ww2.js', 'engine-service/src/data/korea.js', 'human-3d.js', 'engine-service/src/data/civil.js', 'engine-service/src/core/engine.js', 'engine-service/src/core/timeline.js']) {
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
  return { Engine: globalThis.CivilWarEngine, Timeline: globalThis.CivilWarTimeline, era };
}

function problemOf(state, data) {
  const problems = [];
  const ids = Object.keys(state.owners || {});
  if (ids.length !== data.cities.length) problems.push('城镇归属数量 ' + ids.length + '/' + data.cities.length);
  for (const city of data.cities) {
    if (!SIDES.includes(state.owners[city.id])) { problems.push('归属异常 ' + city.id + '=' + state.owners[city.id]); break; }
  }
  if (state.winner && !SIDES.includes(state.winner)) problems.push('胜方异常 ' + state.winner);
  for (const unit of state.units) {
    if (!Number.isFinite(unit.strength) || unit.strength < 0) { problems.push('兵力异常 ' + unit.id); break; }
    if (!Number.isFinite(unit.food) || unit.food < 0 || unit.food > 100) { problems.push('补给异常 ' + unit.id + '=' + unit.food); break; }
    if (!Number.isFinite(unit.org) || unit.org < 0) { problems.push('组织度异常 ' + unit.id + '=' + unit.org); break; }
    if (!data.cities.some((city) => city.id === unit.city)) { problems.push('部队驻地不存在 ' + unit.id); break; }
  }
  for (const side of SIDES) {
    for (const key of ['food', 'arms', 'manpower']) {
      const value = state.economy?.[side]?.[key];
      if (!Number.isFinite(value) || value < 0) { problems.push('经济异常 ' + side + '.' + key + '=' + value); break; }
    }
  }
  if (state.units.length > 6000) problems.push('部队数量膨胀 ' + state.units.length);
  if ((state.log || []).length > 40000) problems.push('日志膨胀 ' + state.log.length);
  return problems;
}

function playOne(index, seed, world) {
  const { Engine, Timeline, era } = world;
  const random = rngOf(seed + index * 7919);
  const pick = (list) => list[Math.floor(random() * list.length)];
  const roll = random();
  const mode = roll < 0.7 ? 'civil' : roll < 0.9 ? 'ww2' : roll < 0.96 ? 'korea' : 'grand';
  const data = era(mode);
  const scenario = pick(data.scenarios);
  const side = random() < 0.5 ? 'ccp' : 'roc';
  const difficulty = pick(['normal', 'hard', 'devil']);
  const tier = random();
  // 覆盖面优先：多数局打到半年内（战役剧本通常几十天就分胜负），少数长局盯后期经济与编制膨胀。
  const horizon = tier < 0.55 ? 45 : tier < 0.85 ? 90 : tier < 0.97 ? 180 : 540;
  const checkRoundTrip = index % 3 === 0;
  const record = { index, mode, scenario: scenario.id, side, difficulty, horizon };
  const started = Date.now();
  try {
    let state = Engine.createGame(data, { scenarioId: scenario.id, side, difficulty, historyMode: random() < 0.5 ? 'dynamic' : 'historical', scope: 'national', goal: 'mainland' });
    let timeline = Timeline.create(state, Engine);
    for (const unit of Engine.activeUnits(state)) {
      if (!unit.parent && unit.side === side) { try { Engine.setDelegated(state, unit.id, true); } catch { /* 编制内单位忽略 */ } }
    }
    try { Engine.setAirMission(state, 'superiority'); } catch { /* 该剧本无空军 */ }
    try { Engine.setNavalMission(state, state.seaZones?.[0] || '黄海', 'patrol'); } catch { /* 内陆剧本 */ }
    const issues = [];
    const startOwners = Object.keys(state.owners).filter((id) => state.owners[id] === side).length;
    let lastSignature = '';
    let quiet = 0;
    let roundTrips = 0;
    let maxSaveKB = 0;
    let day = 0;
    const traceDay = process.env.MASS_TRACE_DAY === String(index);
    while (day < horizon) {
      if (traceDay) process.stderr.write('[day] ' + (day + 1) + ' ' + state.date + ' units=' + state.units.length
        + ' plans=' + (state.plans || []).length + '\n');
      Engine.step(data, state, 1);
      day++;
      // 全自动托管：新征募、整编、事件生成的部队也要交给司令员，否则它们会长期停在“无命令”状态，
      // 让托管方凭空少掉一大截战力，测出来的胜率也就失真。
      if (day % 10 === 0) {
        for (const unit of Engine.activeUnits(state)) {
          if (!unit.parent && unit.side === side && !unit.delegated) {
            try { Engine.setDelegated(state, unit.id, true); } catch { /* 编制内单位忽略 */ }
          }
        }
      }
      if (day % 30 === 0) {
        const problems = problemOf(state, data);
        if (problems.length) { issues.push('第' + day + '天：' + problems[0]); }
        const signature = Object.values(state.owners).join('');
        if (signature === lastSignature) { quiet += 1; } else { quiet = 0; }
        lastSignature = signature;
        record.quietMax = Math.max(record.quietMax || 0, quiet);
        record.playerCities = Object.keys(state.owners).filter((id) => state.owners[id] === state.player).length;
      }
      if (day % 90 === 0) {
        try { Engine.setAirMission(state, pick(['superiority', 'cas', 'interdiction', 'airdrop'])); } catch { /* 无空军 */ }
      }
      if (checkRoundTrip && (day === 45 || day % 60 === 0)) {
        // 真实存档回环：序列化 → 解析 → 补全 → 继续推演
        const raw = Timeline.serialize(state, timeline);
        maxSaveKB = Math.max(maxSaveKB, raw.length / 1024);
        const parsed = Timeline.parse(raw);
        Engine.prepare(data, parsed.state);
        Engine.prepare(data, parsed.timeline.origin);
        if (parsed.state.date !== state.date || parsed.state.units.length !== state.units.length
          || Object.keys(parsed.state.owners).length !== Object.keys(state.owners).length) {
          issues.push('读档回环不一致（第' + day + '天）');
        }
        state = parsed.state;
        timeline = parsed.timeline;
        roundTrips++;
      }
      if (state.winner || state.ceasefire) break;
    }
    const mine = Object.keys(state.owners).filter((id) => state.owners[id] === state.player).length;
    record.days = day;
    record.winner = state.winner || null;
    record.ceasefire = Boolean(state.ceasefire);
    record.playerCities = mine;
    record.totalCities = data.cities.length;
    record.startCities = startOwners;
    record.battles = state.tally?.[state.player]?.battles || 0;
    record.wins = state.tally?.[state.player]?.wins || 0;
    record.casualties = state.tally?.[state.player]?.casualties || 0;
    record.unitsEnd = state.units.length;
    record.logEnd = (state.log || []).length;
    record.saveKB = Math.round(maxSaveKB);
    record.roundTrips = roundTrips;
    record.quietMax = record.quietMax || 0;
    record.end = state.winner ? 'victory' : state.ceasefire ? 'ceasefire' : day >= horizon ? 'limit' : 'other';
    record.issues = issues.slice(0, 6);
    record.ms = Date.now() - started;
  } catch (error) {
    record.error = String(error?.stack || error).slice(0, 600);
    record.ms = Date.now() - started;
  }
  return record;
}

function quantile(list, q) {
  if (!list.length) return 0;
  const sorted = [...list].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * q))];
}

function summarize(records, meta) {
  const ok = records.filter((item) => !item.error);
  const failed = records.filter((item) => item.error);
  const errorSamples = failed.slice(0, 8).map((item) => ({ index: item.index, mode: item.mode, scenario: item.scenario, error: item.error }));
  const byEra = {};
  for (const item of ok) {
    const bucket = byEra[item.mode] || (byEra[item.mode] = { games: 0, ccp: 0, roc: 0, none: 0, ceasefire: 0, limit: 0, days: [], saveKB: [] });
    bucket.games++;
    if (item.winner === 'ccp') bucket.ccp++;
    else if (item.winner === 'roc') bucket.roc++;
    else bucket.none++;
    if (item.ceasefire) bucket.ceasefire++;
    if (item.end === 'limit') bucket.limit++;
    bucket.days.push(item.days);
    bucket.saveKB.push(item.saveKB);
  }
  for (const bucket of Object.values(byEra)) {
    bucket.medianDays = Math.round(quantile(bucket.days, 0.5));
    bucket.p95Days = Math.round(quantile(bucket.days, 0.95));
    bucket.medianSaveKB = Math.round(quantile(bucket.saveKB, 0.5));
    bucket.maxSaveKB = Math.max(0, ...bucket.saveKB);
    delete bucket.days;
    delete bucket.saveKB;
  }
  const issueCounts = {};
  for (const item of ok) for (const issue of item.issues || []) {
    const key = issue.replace(/第\d+天[:：]?/, '').replace(/[（(].*?[)）]/g, '').trim().slice(0, 60);
    issueCounts[key] = (issueCounts[key] || 0) + 1;
  }
  const stalled = ok.filter((item) => item.quietMax >= 4 && !item.winner).length;
  return {
    generatedAt: new Date().toISOString(), seed: meta.seed, requested: meta.total, completed: ok.length, failed: failed.length,
    workers: meta.workers, wallSeconds: Math.round((Date.now() - meta.started) / 1000),
    totalDays: ok.reduce((sum, item) => sum + item.days, 0),
    winners: {
      ccp: ok.filter((item) => item.winner === 'ccp').length,
      roc: ok.filter((item) => item.winner === 'roc').length,
      none: ok.filter((item) => !item.winner).length,
      ceasefire: ok.filter((item) => item.ceasefire).length,
      hitLimit: ok.filter((item) => item.end === 'limit').length,
    },
    days: { median: Math.round(quantile(ok.map((item) => item.days), 0.5)), p95: Math.round(quantile(ok.map((item) => item.days), 0.95)), max: Math.max(0, ...ok.map((item) => item.days)) },
    saveKB: { median: Math.round(quantile(ok.map((item) => item.saveKB), 0.5)), p95: Math.round(quantile(ok.map((item) => item.saveKB), 0.95)), max: Math.max(0, ...ok.map((item) => item.saveKB)) },
    issues: Object.entries(issueCounts).sort((a, b) => b[1] - a[1]).slice(0, 20),
    stalledGames: stalled,
    gamesWithIssues: ok.filter((item) => (item.issues || []).length).length,
    byEra, errorSamples,
    slowest: [...ok].sort((a, b) => b.ms - a.ms).slice(0, 8).map((item) => ({ mode: item.mode, scenario: item.scenario, days: item.days, ms: item.ms, units: item.unitsEnd })),
  };
}

// 子进程批量模式：node mass-sim.cjs --batch <from> <count> <seed> <outfile>
if (process.argv[2] === '--batch') {
  const from = Number(process.argv[3]);
  const count = Number(process.argv[4]);
  const seed = Number(process.argv[5]);
  const outFile = process.argv[6];
  const world = loadEngineWorld();
  const records = [];
  for (let i = 0; i < count; i++) {
    const record = playOne(from + i, seed, world);
    if (process.env.MASS_TRACE) {
      process.stderr.write('[trace] ' + record.index + ' ' + (record.mode || '?') + '/' + (record.scenario || '?') + ' '
        + (record.days || 0) + 'd ' + (record.ms || 0) + 'ms ' + (record.error ? 'ERR' : (record.winner || '-')) + '\n');
    }
    records.push(record);
    if (i % 10 === 9) process.stdout.write('PROGRESS ' + records.length + '\n');
  }
  fs.writeFileSync(outFile, JSON.stringify(records));
  process.exit(0);
}

function main() {
  const total = Math.max(1, Number(process.argv[2]) || 20000);
  const workers = Math.max(1, Math.min(Number(process.env.MASS_WORKERS) || Math.max(2, os.cpus().length - 4), total));
  const seed = Number(process.env.MASS_SEED) || 20261128;
  const taskSize = Math.max(10, Number(process.env.MASS_TASK) || 250);
  const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const outPath = process.env.MASS_OUT || path.join(ROOT, 'docs', 'mass-sim-' + stamp + '.json');
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mass-sim-'));
  const started = Date.now();

  const tasks = [];
  for (let from = 0; from < total; from += taskSize) tasks.push({ from, count: Math.min(taskSize, total - from) });
  let cursor = 0;
  let active = 0;
  let lastPrint = 0;
  let lastSnapshot = 0;
  const records = [];
  const failures = [];

  const partial = (final) => {
    records.sort((a, b) => a.index - b.index);
    const summary = summarize(records, { total, seed, workers, started });
    summary.partial = !final;
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, JSON.stringify({ summary, records }, null, 1));
    return summary;
  };

  console.log('战图 · 大规模自动推演：' + total + ' 局 / ' + workers + ' 进程 / 每批 ' + taskSize + ' 局（种子 ' + seed + '）');

  let settle;
  const donePromise = new Promise((resolve) => { settle = resolve; });
  const ticker = setInterval(() => {
    if (records.length - lastPrint < 100) return;
    lastPrint = records.length;
    fs.writeSync(1, '\r  已完成 ' + records.length + '/' + total + '，用时 ' + Math.round((Date.now() - started) / 1000) + 's   ');
  }, 2000);

  const launch = () => {
    if (cursor >= tasks.length) {
      if (active === 0) { clearInterval(ticker); settle(); }
      return;
    }
    const task = tasks[cursor++];
    active++;
    const outFile = path.join(tmpDir, 't' + task.from + '.json');
    const child = spawn(process.execPath, [__filename, '--batch', String(task.from), String(task.count), String(seed), outFile], {
      stdio: ['ignore', 'ignore', 'inherit'], windowsHide: true,
    });
    const next = () => { active--; if (cursor < tasks.length) launch(); else if (active === 0) { clearInterval(ticker); settle(); } };
    child.on('error', () => { failures.push(task); next(); });
    child.on('exit', (code) => {
      if (code === 0) {
        try {
          const batch = JSON.parse(fs.readFileSync(outFile, 'utf8'));
          records.push(...batch);
          if (records.length - lastSnapshot >= 1000) { lastSnapshot = records.length; partial(false); }
        } catch { failures.push(task); }
      } else failures.push(task);
      next();
    });
  };
  for (let i = 0; i < workers; i++) launch();

  donePromise.then(() => {
    fs.writeSync(1, '\n');
    const summary = partial(true);
    summary.failedTasks = failures.length;
    console.log(JSON.stringify(summary, null, 2));
    console.log('明细已写入 ' + outPath);
    process.exit(summary.failed ? 1 : 0);
  });
}

if (require.main === module) main();
