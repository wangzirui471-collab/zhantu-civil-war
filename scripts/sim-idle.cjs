const path = require('node:path');
const ROOT = path.resolve(__dirname, '..');
for (const file of ['engine-service/src/data/world.js', 'engine-service/src/data/civil.js', 'engine-service/src/core/engine.js', 'engine-service/src/core/timeline.js', 'region-cards.js']) require(path.join(ROOT, file));
const Engine = globalThis.CivilWarEngine;
const Data = globalThis.CivilWarData;
const GAMES = Number(process.argv[2] || 8);
const results = [];
for (let g = 0; g < GAMES; g++) {
  const state = Engine.createGame(Data, { scenarioId: 'war1946', side: 'ccp', difficulty: 'normal', historyMode: 'dynamic', scope: 'national', goal: 'mainland' });
  let days = 0; const marks = {}; const supportAt = {};
  while (!state.winner && !state.ceasefire && days < 1500) {
    Engine.step(Data, state, 1); days++;
    if ([30, 60, 84, 120, 180].includes(days)) supportAt[days] = { s: Math.round(state.warSupport?.ccp ?? 0), c: Data.cities.filter((c) => state.owners[c.id] === 'ccp').length, cap: state.owners[state.capitals?.ccp] === 'ccp' ? 'ok' : 'LOST' };
    if (state.owners[state.capitals?.ccp] !== 'ccp' && !marks.capital) marks.capital = days;
  }
  results.push({ days, winner: state.winner, reason: state.endReason, capitalLostDay: marks.capital ?? null, supportAt });
}
console.log(JSON.stringify(results, null, 1));
const ds = results.map((r) => r.days).sort((a, b) => a - b);
console.log('崩溃天数 中位', ds[Math.floor(ds.length / 2)], '最短', ds[0], '最长', ds[ds.length - 1]);
