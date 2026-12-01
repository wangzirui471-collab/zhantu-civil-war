'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const core = require('../engine-service/src/core');

const { Engine, Timeline, Data } = core;

test('BUG-01: 原本未跟踪的 9 个操作现已全部纳入时间线并可分支回放', () => {
  const names = [
    'upgradeCivilMIO', 'designCivilEquipment', 'buildCivilRadar', 'relocateCivilIndustry',
    'suppressCivilResistance', 'civilNavalThreeLineBattle', 'endPrepEarly', 'declareSandboxWar',
    'continueSandboxMode',
  ];
  const w = require('../engine-service/src/protocol/whitelist');
  for (const name of names) {
    assert.equal(w.COMMANDS.has(name), true, name + ' 应在 COMMANDS 中');
    assert.equal(w.UNTRACKED.has(name), false, name + ' 不应再是 UNTRACKED');
  }

  const state = Engine.createGame(Data, { scenarioId: 'war1946', side: 'ccp', difficulty: 'normal' });
  state.political.ccp.points = 100;
  const tl = Timeline.create(state, Engine);

  const r1 = Timeline.apply(tl, Engine, Data, state, 'relocateCivilIndustry', []);
  assert.equal(r1.ok, true, '工业内迁应成功');
  const r2 = Timeline.apply(tl, Engine, Data, state, 'upgradeCivilMIO', ['infantry']);
  assert.equal(r2.ok, true, '升级 MIO 应成功');
  assert.equal(tl.commands.length, 2, '时间线应记录 2 条命令');

  const replayed = Timeline.branch(tl, Engine, Data, state.date, state.date);
  assert.equal(replayed.state.hoiExtra.ccp.relocated, true, '回放后工业内迁状态应还原');
  assert.equal(replayed.state.hoiExtra.ccp.mio.infantry, 2, '回放后 MIO 等级应还原');
  assert.equal(replayed.state.political.ccp.points, state.political.ccp.points, '回放后政治点应一致');
});

test('BUG-02 & BUG-03: 部队 ID 使用单调计数器且炮击时间戳确定性', () => {
  const s1 = Engine.createGame(Data, { scenarioId: 'war1946', side: 'ccp' });
  const s2 = Engine.createGame(Data, { scenarioId: 'war1946', side: 'ccp' });
  s1.political.ccp.points = 100;
  s2.political.ccp.points = 100;
  s1.command.ccp.points = 100;
  s2.command.ccp.points = 100;

  const d1 = Engine.deployDirectForceCivil(Data, s1, 'tank');
  const d2 = Engine.deployDirectForceCivil(Data, s2, 'tank');
  assert.equal(d1.ok, true);
  assert.equal(d1.unit.id, 'direct-tank-1', '单调计数器首号应为 direct-tank-1');
  assert.equal(d1.unit.id, d2.unit.id, '相同步骤生成的部队 ID 必须完全一致');

  const g1 = Engine.guerrillaOperation(Data, s1, 'uprising');
  const g2 = Engine.guerrillaOperation(Data, s2, 'uprising');
  assert.equal(g1.ok, true);
  assert.equal(g2.ok, true);
  assert.equal(s1.units.at(-1).id, 'guer-2');
  assert.equal(s1.units.at(-1).id, s2.units.at(-1).id);

  const heavy = s1.units.find((u) => u.side === 'ccp' && !u.parent && u.strength >= 8000);
  const det = Engine.fieldLogisticsAction(Data, s1, 'detach', heavy.id);
  assert.equal(det.ok, true);
  assert.equal(det.unitId, 'detach-3');

  // 炮击战报时间戳用 state.date 而非 Date.now()
  const missile = Engine.deployDirectForceCivil(Data, s1, 'missile');
  assert.equal(missile.ok, true);
  const enemyCity = Data.cities.find((c) => s1.owners[c.id] !== 'ccp'
    && Engine.haversineKm(
      Data.cities.find((f) => f.id === missile.unit.city).lon,
      Data.cities.find((f) => f.id === missile.unit.city).lat,
      c.lon, c.lat,
    ) <= Engine.unitArtilleryRangeKm(missile.unit));
  if (enemyCity) {
    const fire = Engine.artilleryFire(Data, s1, missile.unit.id, enemyCity.id);
    assert.equal(fire.ok, true);
    assert.equal(s1.artilleryStrikes.at(-1).at, s1.date, '炮击战报 at 应等于游戏日期');
  }
});

test('BUG-04: ownedCityCount / evaluateDefectTier / validateSave 下沉引擎可用', () => {
  const state = Engine.createGame(Data, { scenarioId: 'war1946', side: 'ccp' });
  const ccpCities = Engine.ownedCityCount(Data, state, 'ccp');
  const rocCities = Engine.ownedCityCount(Data, state, 'roc');
  assert.equal(ccpCities + rocCities, Data.cities.length, '双方城数之和应等于 711');

  // 找一支有己方邻城接触的敌军，验证招降档位判定
  const enemies = Engine.activeUnits(state).filter((u) => !u.parent && u.side === 'roc');
  const contactEnemy = enemies.find((u) => {
    const tier = Engine.evaluateDefectTier(Data, state, u.id);
    return tier.contact;
  });
  assert.ok(contactEnemy, '开局应存在接敌敌军');
  state.political.ccp.points = 10;
  assert.equal(Engine.evaluateDefectTier(Data, state, contactEnemy.id).reason, 'no-points');

  state.political.ccp.points = 50;
  state.political.ccp.cooldowns.defect = 5;
  assert.equal(Engine.evaluateDefectTier(Data, state, contactEnemy.id).reason, 'cooldown');

  state.political.ccp.cooldowns.defect = 0;
  const okTier = Engine.evaluateDefectTier(Data, state, contactEnemy.id);
  assert.equal(okTier.canAttempt, true);
  assert.ok(['low', 'mid', 'high'].includes(okTier.key));

  // validateSave 自动补全缺失城镇归属，并对残缺存档抛错
  const tl = Timeline.create(state, Engine);
  const raw = Timeline.serialize(state, tl);
  const parsed = JSON.parse(raw);
  const removedCity = Data.cities.find((c) => c.id !== 'jinzhou' && c.id !== 'beiping').id;
  delete parsed.state.owners[removedCity];
  const validated = Engine.validateSave(Data, JSON.stringify(parsed), Timeline);
  assert.ok(validated.state.owners[removedCity], '缺失城镇归属应被自动补全');

  const broken = JSON.parse(raw);
  broken.state.player = 'unknown';
  assert.throws(() => Engine.validateSave(Data, JSON.stringify(broken), Timeline), /存档缺少地图或部队数据/);
});
