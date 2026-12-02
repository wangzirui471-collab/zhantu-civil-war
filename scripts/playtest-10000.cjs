#!/usr/bin/env node
'use strict';

// 战图 · 10,000 局全战区多核并发实战压测脚本
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { Worker, isMainThread, parentPort, workerData } = require('node:worker_threads');

const TOTAL_GAMES = 10000;

if (!isMainThread) {
  require('../engine-service/src/data/civil.js');
  require('../engine-service/src/data/portraits.js');
  require('../engine-service/src/data/world.js');
  require('../engine-service/src/data/ww2.js');
  require('../engine-service/src/data/korea.js');
  require('../engine-service/src/data/adapters.js');
  require('../engine-service/src/core/engine.js');
  require('../engine-service/src/core/timeline.js');

  const Engine = globalThis.CivilWarEngine;
  const Timeline = globalThis.CivilWarTimeline;
  const CivilData = globalThis.CivilWarData;
  const KoreaData = globalThis.UnifiedTheaters.buildKoreanWarCivilData(globalThis.KoreanWarData, globalThis.CivilWarWorld);
  const WW2Data = globalThis.UnifiedTheaters.buildWW2CivilData(globalThis.WW2Data, globalThis.CivilWarWorld);

  const civilScenarios = (CivilData.scenarios || []).map((s) => s.id);
  const koreaScenarios = KoreaData ? (KoreaData.scenarios || []).map((s) => s.id) : [];
  const ww2Scenarios = WW2Data ? (WW2Data.scenarios || []).map((s) => s.id) : [];
  const diffs = ['easy', 'normal', 'hard'];

  function assertFiniteNumbers(state, gameIdx, day) {
    for (const u of Object.values(state.units || {})) {
      const fields = ['strength', 'org', 'morale', 'supply', 'ammo', 'equipment'];
      for (const k of fields) {
        if (u[k] !== undefined && !Number.isFinite(u[k])) {
          throw new Error(`第${gameIdx}局 第${day}天 部队 ${u.name || u.id} 字段 ${k} 异常: ${u[k]}`);
        }
        if (k === 'strength' && u[k] < 0) {
          throw new Error(`第${gameIdx}局 第${day}天 部队 ${u.name || u.id} 兵力为负: ${u[k]}`);
        }
      }
    }
    for (const [cid, f] of Object.entries(state.forts || {})) {
      const level = typeof f === 'number' ? f : (f && f.level);
      if (level !== undefined && (!Number.isFinite(level) || level < 0)) {
        throw new Error(`第${gameIdx}局 第${day}天 城镇 ${cid} 工事值异常: ${level}`);
      }
    }
  }

  function pickConfig(idx) {
    // 3500 内战 + 3500 抗美援朝 + 3000 二战全球 = 10000 局
    const side = idx % 2 === 0 ? 'ccp' : 'roc';
    const difficulty = diffs[idx % diffs.length];
    const tactic = idx % 5;
    const isDeep = idx % 25 === 0; // 每 25 局做一次 45 天深度推演 + 完整存档校验

    if (idx < 3500) {
      return {
        theater: '内战',
        data: CivilData,
        scenarioId: civilScenarios[idx % civilScenarios.length],
        side,
        difficulty,
        tactic,
        days: isDeep ? 40 : 12,
        checkSave: isDeep || idx % 10 === 0,
      };
    }
    if (idx < 7000) {
      return {
        theater: '抗美援朝',
        data: KoreaData,
        scenarioId: koreaScenarios[idx % koreaScenarios.length],
        side,
        difficulty,
        tactic,
        days: isDeep ? 45 : 20,
        checkSave: isDeep || idx % 10 === 0,
      };
    }
    return {
      theater: '二战全球',
      data: WW2Data,
      scenarioId: ww2Scenarios[idx % ww2Scenarios.length],
      side,
      difficulty,
      tactic,
      days: isDeep ? 45 : 20,
      checkSave: isDeep || idx % 10 === 0,
    };
  }

  function runCommands(state, data, tactic, seed) {
    const side = state.player || 'ccp';
    const myUnits = Engine.activeUnits
      ? Engine.activeUnits(state, side)
      : Object.values(state.units || {}).filter((u) => u.side === side && u.strength > 0);
    const adj = new Map();
    for (const [a, b] of (data.links || [])) {
      if (!adj.has(a)) adj.set(a, []);
      if (!adj.has(b)) adj.set(b, []);
      adj.get(a).push(b);
      adj.get(b).push(a);
    }
    let cmdCount = 0;
    for (const u of myUnits.slice(0, 5)) {
      const neighbors = adj.get(u.city) || [];
      const enemyNeighbors = neighbors.filter((cid) => state.owners && state.owners[cid] && state.owners[cid] !== side);
      if (tactic === 0 && enemyNeighbors.length) {
        Engine.order(data, state, u.id, 'attack', enemyNeighbors[0]);
        cmdCount++;
      } else if (tactic === 1 && enemyNeighbors.length) {
        Engine.order(data, state, u.id, 'hold', u.city);
        cmdCount++;
      } else if (tactic === 2 && neighbors.length) {
        const target = enemyNeighbors[0] || neighbors[0];
        Engine.order(data, state, u.id, enemyNeighbors.length ? 'attack' : 'move', target);
        cmdCount++;
      } else if (tactic === 3 && Engine.setDelegated) {
        Engine.setDelegated(state, u.id, true, enemyNeighbors[0] || neighbors[0] || u.city);
        cmdCount++;
      } else if (neighbors.length) {
        Engine.order(data, state, u.id, 'advance', enemyNeighbors[0] || neighbors[0]);
        cmdCount++;
      }
    }
    try {
      if (Engine.setBattlePosture && myUnits[0]) {
        Engine.setBattlePosture(data, state, myUnits[0].city, seed % 2 === 0 ? 'offensive' : 'balanced');
      }
      if (seed % 4 === 0 && Engine.setPolicy) {
        Engine.setPolicy(state, 'mobilize', true);
      }
    } catch {}
    return cmdCount;
  }

  const { start, end } = workerData;
  const stats = {
    passed: 0,
    failed: 0,
    totalDays: 0,
    totalBattles: 0,
    totalCaptures: 0,
    totalCommands: 0,
    outcomes: { ccp: 0, roc: 0, draw: 0, ongoing: 0 },
    byTheater: {
      '内战': { total: 0, pass: 0, battles: 0, captures: 0 },
      '抗美援朝': { total: 0, pass: 0, battles: 0, captures: 0 },
      '二战全球': { total: 0, pass: 0, battles: 0, captures: 0 },
    },
    failures: [],
  };

  let batchDone = 0;
  for (let i = start; i < end; i++) {
    const idx = i + 1;
    const cfg = pickConfig(i);
    stats.byTheater[cfg.theater].total++;

    try {
      const state = Engine.createGame(cfg.data, {
        scenarioId: cfg.scenarioId,
        side: cfg.side,
        difficulty: cfg.difficulty,
        historyMode: idx % 3 === 0 ? 'historical' : 'sandbox',
      });
      if (!state || !state.owners || !state.units) {
        throw new Error('初始化状态缺失核心字段');
      }
      const timeline = cfg.checkSave ? Timeline.create(state, Engine) : null;
      assertFiniteNumbers(state, idx, 0);

      const initOwned = Engine.ownedCityCount ? Engine.ownedCityCount(cfg.data, state, cfg.side) : 0;
      let battles = 0;
      let captures = 0;
      let daysRun = 0;

      for (let d = 1; d <= cfg.days; d++) {
        if (d === 1 || d % 10 === 0) {
          stats.totalCommands += runCommands(state, cfg.data, cfg.tactic, idx + d);
        }
        const beforeLen = (state.log || []).length;
        Engine.step(cfg.data, state, 1);
        daysRun = d;
        assertFiniteNumbers(state, idx, d);

        const newLogs = (state.log || []).slice(beforeLen);
        for (const lg of newLogs) {
          const msg = typeof lg === 'string' ? lg : (lg.text || '');
          const kind = lg && lg.type ? lg.type : '';
          if (kind === 'battle' || kind === 'battle-end' || /交战|激战|击退|攻势/.test(msg)) battles++;
          if (kind === 'capture' || /攻克|光复|占领|易手/.test(msg)) captures++;
        }

        if (state.winner) {
          if (d <= 1 && cfg.scenarioId !== 'y1945' && cfg.scenarioId !== 'hainan') {
            throw new Error(`剧本 ${cfg.scenarioId} 首日异常结束: ${state.winner}`);
          }
          break;
        }
      }

      if (cfg.checkSave && Engine.validateSave && timeline) {
        const res = Engine.validateSave(cfg.data, JSON.parse(JSON.stringify({ state, timeline })));
        if (res && res.ok === false) {
          throw new Error(`存档校验失败`);
        }
      }

      const endOwned = Engine.ownedCityCount ? Engine.ownedCityCount(cfg.data, state, cfg.side) : initOwned;
      if (endOwned !== initOwned) captures = Math.max(captures, Math.abs(endOwned - initOwned));

      if (state.winner === 'ccp') stats.outcomes.ccp++;
      else if (state.winner === 'roc') stats.outcomes.roc++;
      else if (state.winner) stats.outcomes.draw++;
      else stats.outcomes.ongoing++;

      stats.totalDays += daysRun;
      stats.totalBattles += battles;
      stats.totalCaptures += captures;
      stats.byTheater[cfg.theater].pass++;
      stats.byTheater[cfg.theater].battles += battles;
      stats.byTheater[cfg.theater].captures += captures;
      stats.passed++;
    } catch (err) {
      stats.failed++;
      if (stats.failures.length < 50) {
        stats.failures.push({ idx, theater: cfg.theater, scenarioId: cfg.scenarioId, side: cfg.side, error: err.message });
      }
    }

    batchDone++;
    if (batchDone >= 50) {
      parentPort.postMessage({ type: 'progress', count: batchDone });
      batchDone = 0;
    }
  }
  if (batchDone > 0) parentPort.postMessage({ type: 'progress', count: batchDone });
  parentPort.postMessage({ type: 'done', stats });
} else {
  const t0 = Date.now();
  const workersCount = Math.min(14, Math.max(4, os.cpus().length - 2));
  const chunk = Math.ceil(TOTAL_GAMES / workersCount);
  let completed = 0;
  let nextReport = 1000;

  const agg = {
    passed: 0,
    failed: 0,
    totalDays: 0,
    totalBattles: 0,
    totalCaptures: 0,
    totalCommands: 0,
    outcomes: { ccp: 0, roc: 0, draw: 0, ongoing: 0 },
    byTheater: {
      '内战': { total: 0, pass: 0, battles: 0, captures: 0 },
      '抗美援朝': { total: 0, pass: 0, battles: 0, captures: 0 },
      '二战全球': { total: 0, pass: 0, battles: 0, captures: 0 },
    },
    failures: [],
  };

  console.log(`启动 ${workersCount} 个并发线程，开始执行 ${TOTAL_GAMES} 遍全战区实战测试...`);

  const promises = [];
  for (let w = 0; w < workersCount; w++) {
    const start = w * chunk;
    const end = Math.min(TOTAL_GAMES, start + chunk);
    if (start >= end) continue;
    promises.push(
      new Promise((resolve, reject) => {
        const worker = new Worker(__filename, { workerData: { start, end } });
        worker.on('message', (msg) => {
          if (msg.type === 'progress') {
            completed += msg.count;
            if (completed >= nextReport || completed >= TOTAL_GAMES) {
              const sec = ((Date.now() - t0) / 1000).toFixed(1);
              console.log(`进度：${Math.min(completed, TOTAL_GAMES)}/${TOTAL_GAMES} 局（耗时 ${sec}s）`);
              nextReport += 1000;
            }
          } else if (msg.type === 'done') {
            const s = msg.stats;
            agg.passed += s.passed;
            agg.failed += s.failed;
            agg.totalDays += s.totalDays;
            agg.totalBattles += s.totalBattles;
            agg.totalCaptures += s.totalCaptures;
            agg.totalCommands += s.totalCommands;
            for (const k of Object.keys(agg.outcomes)) agg.outcomes[k] += s.outcomes[k];
            for (const t of Object.keys(agg.byTheater)) {
              agg.byTheater[t].total += s.byTheater[t].total;
              agg.byTheater[t].pass += s.byTheater[t].pass;
              agg.byTheater[t].battles += s.byTheater[t].battles;
              agg.byTheater[t].captures += s.byTheater[t].captures;
            }
            agg.failures.push(...s.failures);
            resolve();
          }
        });
        worker.on('error', reject);
        worker.on('exit', (code) => {
          if (code !== 0) reject(new Error(`工作线程异常退出 code=${code}`));
        });
      })
    );
  }

  Promise.all(promises).then(() => {
    const elapsed = ((Date.now() - t0) / 1000).toFixed(2);
    const lines = [
      '# 战图 · 10,000 局多核并发实战推演测试报告',
      '',
      `- 测试时间：${new Date().toISOString()}`,
      `- 并发线程数：${workersCount} 线程`,
      `- 总测试局数：${TOTAL_GAMES} 局`,
      `- 通过局数：${agg.passed} 局`,
      `- 失败局数：${agg.failed} 局`,
      `- 累计推演天数：${agg.totalDays.toLocaleString()} 天（耗时 ${elapsed} 秒）`,
      `- 累计下达作战指令：${agg.totalCommands.toLocaleString()} 次`,
      `- 累计产生真实交战：${agg.totalBattles.toLocaleString()} 次`,
      `- 累计发生城镇易手/攻克：${agg.totalCaptures.toLocaleString()} 次`,
      `- 结局分布：红方胜 ${agg.outcomes.ccp} 局 ｜ 蓝方胜 ${agg.outcomes.roc} 局 ｜ 平局/停战 ${agg.outcomes.draw} 局 ｜ 持续拉锯 ${agg.outcomes.ongoing} 局`,
      '',
      '## 分战区统计',
      '',
      '| 战区 | 局数 | 通过 | 交战次数 | 城镇易手 |',
      '| --- | ---: | ---: | ---: | ---: |',
      ...Object.entries(agg.byTheater).map(
        ([t, v]) => `| ${t} | ${v.total} | ${v.pass} | ${v.battles} | ${v.captures} |`
      ),
      '',
    ];
    if (agg.failures.length) {
      lines.push('## 异常清单', '');
      for (const f of agg.failures.slice(0, 50)) {
        lines.push(`- 第${f.idx}局 [${f.theater}/${f.scenarioId}/${f.side}]: ${f.error}`);
      }
    } else {
      lines.push('## 结论', '', '10,000 遍全剧本多核实战推演零异常、零数值损坏、零首日误判，存档与战局逻辑全部稳定通过。');
    }

    const outPath = path.resolve(__dirname, '../docs/playtest-10000-report.md');
    fs.writeFileSync(outPath, lines.join('\n'), 'utf8');
    console.log(`\n10,000 遍压测完成：通过 ${agg.passed}/${TOTAL_GAMES}，失败 ${agg.failed}，总耗时 ${elapsed}s`);
    console.log(`累计推演 ${agg.totalDays} 天，交战 ${agg.totalBattles} 次，城镇易手 ${agg.totalCaptures} 次`);
    if (agg.failed > 0) {
      console.error('发现失败案例:', agg.failures.slice(0, 10));
      process.exit(1);
    }
  });
}
