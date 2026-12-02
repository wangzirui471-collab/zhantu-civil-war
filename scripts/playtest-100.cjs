#!/usr/bin/env node
'use strict';

// 战图 · 100 局全战区全剧本自动化实战压测脚本
const fs = require('node:fs');
const path = require('node:path');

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
const KoreaData = Engine && globalThis.UnifiedTheaters.buildKoreanWarCivilData(globalThis.KoreanWarData, globalThis.CivilWarWorld);
const WW2Data = Engine && globalThis.UnifiedTheaters.buildWW2CivilData(globalThis.WW2Data, globalThis.CivilWarWorld);

function assertFiniteNumbers(state, gameIdx, day) {
  for (const u of Object.values(state.units || {})) {
    const fields = ['strength', 'org', 'morale', 'supply', 'ammo', 'equipment'];
    for (const k of fields) {
      if (u[k] !== undefined && !Number.isFinite(u[k])) {
        throw new Error(`第${gameIdx}局 第${day}天 部队 ${u.name || u.id} 字段 ${k} 出现异常值: ${u[k]}`);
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
  for (const side of ['ccp', 'roc']) {
    const pol = state.political && state.political[side];
    if (pol) {
      for (const k of ['pp', 'cp', 'warSupport', 'stability']) {
        if (pol[k] !== undefined && !Number.isFinite(pol[k])) {
          throw new Error(`第${gameIdx}局 第${day}天 阵营 ${side} 政治数值 ${k} 异常: ${pol[k]}`);
        }
      }
    }
  }
}

function buildMatrix() {
  const cases = [];
  const civilScenarios = (CivilData.scenarios || []).map((s) => s.id);
  const koreaScenarios = KoreaData ? (KoreaData.scenarios || []).map((s) => s.id) : [];
  const ww2Scenarios = WW2Data ? (WW2Data.scenarios || []).map((s) => s.id) : [];
  const diffs = ['easy', 'normal', 'hard'];

  // 分配 100 局：64 局国共内战、18 局抗美援朝、18 局二战全球
  for (let i = 0; i < 64; i++) {
    cases.push({
      theater: '内战',
      data: CivilData,
      scenarioId: civilScenarios[i % civilScenarios.length],
      side: i % 2 === 0 ? 'ccp' : 'roc',
      difficulty: diffs[i % diffs.length],
      tactic: i % 4,
    });
  }
  for (let i = 0; i < 18; i++) {
    cases.push({
      theater: '抗美援朝',
      data: KoreaData,
      scenarioId: koreaScenarios[i % koreaScenarios.length],
      side: i % 2 === 0 ? 'ccp' : 'roc',
      difficulty: diffs[i % diffs.length],
      tactic: i % 4,
    });
  }
  for (let i = 0; i < 18; i++) {
    cases.push({
      theater: '二战全球',
      data: WW2Data,
      scenarioId: ww2Scenarios[i % ww2Scenarios.length],
      side: i % 2 === 0 ? 'ccp' : 'roc',
      difficulty: diffs[i % diffs.length],
      tactic: i % 4,
    });
  }
  return cases;
}

function pickPlayerCommands(state, data, tactic) {
  const side = state.player || 'ccp';
  const myUnits = Engine.activeUnits ? Engine.activeUnits(state, side) : Object.values(state.units || {}).filter((u) => u.side === side && u.strength > 0);
  const adj = new Map();
  for (const [a, b] of (data.links || [])) {
    if (!adj.has(a)) adj.set(a, []);
    if (!adj.has(b)) adj.set(b, []);
    adj.get(a).push(b);
    adj.get(b).push(a);
  }
  let issued = 0;
  for (const u of myUnits.slice(0, 6)) {
    const neighbors = adj.get(u.city) || [];
    const enemyNeighbors = neighbors.filter((cid) => state.owners && state.owners[cid] && state.owners[cid] !== side);
    if (tactic === 0 && enemyNeighbors.length) {
      Engine.order(data, state, u.id, 'attack', enemyNeighbors[0]);
      issued++;
    } else if (tactic === 1 && enemyNeighbors.length) {
      Engine.order(data, state, u.id, 'hold', u.city);
      issued++;
    } else if (tactic === 2 && neighbors.length) {
      const target = enemyNeighbors[0] || neighbors[0];
      Engine.order(data, state, u.id, enemyNeighbors.length ? 'attack' : 'move', target);
      issued++;
    } else {
      if (Engine.setDelegated) Engine.setDelegated(state, u.id, true, enemyNeighbors[0] || neighbors[0] || u.city);
    }
  }
  try {
    if (Engine.setBattlePosture && myUnits[0]) {
      Engine.setBattlePosture(data, state, myUnits[0].city, tactic % 2 === 0 ? 'offensive' : 'balanced');
    }
  } catch {}
  return issued;
}

function main() {
  const t0 = Date.now();
  const cases = buildMatrix();
  const summary = {
    total: cases.length,
    passed: 0,
    failed: 0,
    byTheater: {},
    outcomes: { ccp: 0, roc: 0, draw: 0, ongoing: 0 },
    totalBattles: 0,
    totalCaptures: 0,
    totalDaysSimulated: 0,
    failures: [],
  };

  cases.forEach((c, index) => {
    const idx = index + 1;
    summary.byTheater[c.theater] = summary.byTheater[c.theater] || { total: 0, pass: 0, battles: 0, captures: 0 };
    summary.byTheater[c.theater].total++;

    try {
      const state = Engine.createGame(c.data, {
        scenarioId: c.scenarioId,
        side: c.side,
        difficulty: c.difficulty,
        historyMode: idx % 3 === 0 ? 'historical' : 'sandbox',
      });
      if (!state || !state.owners || !state.units) {
        throw new Error('初始化状态缺失核心字段');
      }
      const timeline = Timeline.create(state, Engine);
      assertFiniteNumbers(state, idx, 0);

      const initCitiesOwned = Engine.ownedCityCount ? Engine.ownedCityCount(c.data, state, c.side) : 0;
      let battles = 0;
      let captures = 0;
      let days = 0;
      const maxDays = 60;

      for (let d = 1; d <= maxDays; d++) {
        if (d === 1 || d % 10 === 0) {
          pickPlayerCommands(state, c.data, c.tactic);
        }
        const beforeLogLen = (state.log || []).length;
        Engine.step(c.data, state, 1);
        days = d;
        assertFiniteNumbers(state, idx, d);

        const newLogs = (state.log || []).slice(beforeLogLen);
        for (const lg of newLogs) {
          const msg = typeof lg === 'string' ? lg : (lg.text || lg.msg || '');
          const kind = lg && lg.type ? lg.type : '';
          if (kind === 'battle' || /交战|激战|击退|攻势|进攻/.test(msg)) battles++;
          if (kind === 'capture' || /攻克|光复|占领|易手/.test(msg)) captures++;
        }

        if (state.winner) {
          if (d <= 1 && c.scenarioId !== 'y1945' && c.scenarioId !== 'hainan') {
            throw new Error(`剧本 ${c.scenarioId} 在第 ${d} 天异常提前结束: ${state.winner}`);
          }
          break;
        }
      }

      // 存档校验
      if (Engine.validateSave) {
        const check = Engine.validateSave(c.data, JSON.parse(JSON.stringify({ state, timeline })));
        if (check && check.ok === false) {
          throw new Error(`存档校验失败: ${check.reason || '未知原因'}`);
        }
      }

      const endCitiesOwned = Engine.ownedCityCount ? Engine.ownedCityCount(c.data, state, c.side) : initCitiesOwned;
      if (endCitiesOwned !== initCitiesOwned) captures = Math.max(captures, Math.abs(endCitiesOwned - initCitiesOwned));

      if (state.winner === 'ccp') summary.outcomes.ccp++;
      else if (state.winner === 'roc') summary.outcomes.roc++;
      else if (state.winner) summary.outcomes.draw++;
      else summary.outcomes.ongoing++;

      summary.totalBattles += battles;
      summary.totalCaptures += captures;
      summary.totalDaysSimulated += days;
      summary.byTheater[c.theater].pass++;
      summary.byTheater[c.theater].battles += battles;
      summary.byTheater[c.theater].captures += captures;
      summary.passed++;
    } catch (err) {
      summary.failed++;
      summary.failures.push({ idx, theater: c.theater, scenarioId: c.scenarioId, side: c.side, error: err.message });
    }
  });

  const elapsed = ((Date.now() - t0) / 1000).toFixed(2);
  const reportLines = [
    '# 战图 · 100 局自动化实战推演测试报告',
    '',
    `- 测试时间：${new Date().toISOString()}`,
    `- 总测试局数：${summary.total} 局`,
    `- 通过局数：${summary.passed} 局`,
    `- 失败局数：${summary.failed} 局`,
    `- 累计推演天数：${summary.totalDaysSimulated} 天（耗时 ${elapsed} 秒）`,
    `- 累计产生真实交战：${summary.totalBattles} 次`,
    `- 累计发生城镇易手/攻克：${summary.totalCaptures} 次`,
    `- 结局分布：红方胜 ${summary.outcomes.ccp} 局 ｜ 蓝方胜 ${summary.outcomes.roc} 局 ｜ 平局/停战 ${summary.outcomes.draw} 局 ｜ 持续拉锯 ${summary.outcomes.ongoing} 局`,
    '',
    '## 分战区统计',
    '',
    '| 战区 | 局数 | 通过 | 交战次数 | 城镇易手 |',
    '| --- | ---: | ---: | ---: | ---: |',
    ...Object.entries(summary.byTheater).map(
      ([t, v]) => `| ${t} | ${v.total} | ${v.pass} | ${v.battles} | ${v.captures} |`
    ),
    '',
  ];
  if (summary.failures.length) {
    reportLines.push('## 异常清单', '');
    for (const f of summary.failures) {
      reportLines.push(`- 第${f.idx}局 [${f.theater}/${f.scenarioId}/${f.side}]: ${f.error}`);
    }
  } else {
    reportLines.push('## 结论', '', '100 局全剧本推演零异常、零数值损坏、零首日误判，存档与战局逻辑全部通过。');
  }

  const outPath = path.resolve(__dirname, '../docs/playtest-100-report.md');
  fs.writeFileSync(outPath, reportLines.join('\n'), 'utf8');

  console.log(`100 局实战压测完成：通过 ${summary.passed}/${summary.total}，失败 ${summary.failed}，耗时 ${elapsed}s`);
  console.log(`累计交战 ${summary.totalBattles} 次，城镇易手 ${summary.totalCaptures} 次`);
  if (summary.failures.length) {
    console.error(summary.failures);
    process.exit(1);
  }
}

main();
