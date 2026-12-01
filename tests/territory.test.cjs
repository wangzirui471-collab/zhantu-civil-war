const assert = require('node:assert/strict');
const { test } = require('node:test');
require('../legacy-web/map.js');
require('../engine-service/src/core/engine.js');
require('../engine-service/src/data/civil.js');
const { territoryNodes, nearestTerritory } = globalThis.CivilWarMap;

test('势力范围按城镇归属变化，敌方驻军不会被当作占领派系', () => {
  const data = { cities: [{id:'a',lon:100,lat:30},{id:'b',lon:101,lat:30}] };
  const state = { owners: {a:'ccp',b:'roc'}, units:[
    {city:'b',side:'ccp',group:'dongye',strength:40000},
    {city:'b',side:'roc',group:'guixi',strength:10000},
  ] };
  let nodes = territoryNodes(data, state, true);
  assert.equal(nearestTerritory(100, 30, nodes).owner, 'ccp');
  assert.equal(nearestTerritory(101, 30, nodes).group, 'guixi');
  assert.equal(nearestTerritory(120, 40, nodes), null);
  state.owners.a = 'roc';
  nodes = territoryNodes(data, state, true);
  assert.equal(nearestTerritory(100, 30, nodes).owner, 'roc');
});

test('全面内战开局为1946年6月26日，旧1945和辽沈剧本仍可进入', () => {
  const data = globalThis.CivilWarData, engine = globalThis.CivilWarEngine;
  const state = engine.createGame(data, {scenarioId:'war1946',scope:'national',side:'ccp',historyMode:'dynamic'});
  assert.equal(state.date, '1946-06-26');
  assert.equal(state.scope, 'national');
  assert.equal(state.owners.xuanhuadian, 'ccp');
  assert.ok(state.units.some(unit => unit.id === 'central-area' && unit.strength > 0));
  assert.ok(data.scenarios.some(item => item.id === 'full' && item.date === '1945-08-15'));
  assert.ok(data.scenarios.some(item => item.id === 'liaoshen' && item.date === '1948-09-12'));
});

test('渡江和上海剧本在主要目标城市有可指挥的守军', () => {
  const data = globalThis.CivilWarData;
  for (const [scenarioId, city] of [['dujiang','nanjing'], ['shanghai','shanghai']]) {
    const state = globalThis.CivilWarEngine.createGame(data, { scenarioId, side:'roc' });
    assert(state.units.some(u => !u.parent && u.side === 'roc' && u.city === city && u.strength > 0), scenarioId + ' 缺少目标守军');
  }
});

test('海南战役默认包含台湾目标，开局不会在第一天自动结束', () => {
  const data=globalThis.CivilWarData, api=globalThis.CivilWarEngine;
  for (const side of ['ccp','roc']) {
    const state=api.createGame(data,{scenarioId:'hainan',side});
    assert.equal(state.goal,'all');
    api.step(data,state,1);
    assert.equal(state.winner,null);
  }
});
