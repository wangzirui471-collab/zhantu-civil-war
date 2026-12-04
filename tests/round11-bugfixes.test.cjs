'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');

require('../legacy-web/models-3d.js');
const Human3D = require('../legacy-web/human-3d.js');
require('../engine-service/src/data/civil.js');
require('../engine-service/src/data/world.js');
require('../engine-service/src/data/ww2.js');
require('../engine-service/src/data/world-cities-ext.js');
require('../engine-service/src/data/korea.js');
require('../engine-service/src/data/adapters.js');
require('../engine-service/src/core/engine.js');

const ROOT = path.resolve(__dirname, '..');
const CivilData = globalThis.CivilWarData;
const World = globalThis.CivilWarWorld;
const WW2 = globalThis.WW2Data;
const Korea = globalThis.KoreanWarData;
const UnifiedTheaters = globalThis.UnifiedTheaters;
const Engine = globalThis.CivilWarEngine;

test('各国专属写实单兵三维模型不再退化成默认内战兵模且顶点完整', () => {
  const baseline = Human3D.buildKindScene('human', 'ccp', 'idle', 0, '').data;
  const baselineHash = Buffer.from(baseline.buffer).toString('base64');

  const allSoldiers = [
    ['soldier_usa', 'ccp'],
    ['soldier_usa_usmc', 'ccp'],
    ['soldier_ussr', 'ccp'],
    ['soldier_uk', 'ccp'],
    ['soldier_uk_desert', 'ccp'],
    ['soldier_france', 'ccp'],
    ['soldier_china_ww2', 'ccp'],
    ['soldier_pva', 'ccp'],
    ['soldier_china_kw', 'ccp'],
    ['soldier_kpa', 'ccp'],
    ['soldier_japan', 'roc'],
    ['soldier_jpn_pacific', 'roc'],
    ['soldier_germany', 'roc'],
    ['soldier_ger_dak', 'roc'],
    ['soldier_ita_africa', 'roc'],
  ];

  const distinct = new Set();
  for (const [kind, side] of allSoldiers) {
    const built = Human3D.buildKindScene(kind, side, 'idle', 0, '');
    assert.ok(built && built.data && built.data.length > 10000, `${kind} 应包含足够精细的网格数据`);
    for (let i = 0; i < built.data.length; i += 7) {
      assert.ok(Number.isFinite(built.data[i]), `${kind} 不应出现非有限顶点坐标`);
    }
    const hash = Buffer.from(built.data.buffer).toString('base64');
    assert.notEqual(hash, baselineHash, `${kind} 不应短路退化为默认八路军兵模`);
    distinct.add(hash);
  }
  // 志愿军 pva 与 china_kw 共享棉衣模型，其余 14 种涂装装具均应各具形态
  assert.ok(distinct.size >= 14, `应产出至少 14 套独立差异化兵模，实际 ${distinct.size}`);
});

test('二战全球与无缝大沙盘地图全连通且不存在孤岛城镇与悬空航线', () => {
  const ww2Data = UnifiedTheaters.buildWW2CivilData(WW2, World);
  const grandData = UnifiedTheaters.buildGrandWorldData(WW2, Korea, World);

  for (const [label, dataset] of [['二战全球', ww2Data], ['全球大沙盘', grandData]]) {
    const cityIds = new Set(dataset.cities.map((c) => c.id));
    const adj = new Map(dataset.cities.map((c) => [c.id, []]));
    for (const [a, b] of dataset.links) {
      assert.ok(cityIds.has(a) && cityIds.has(b), `${label} 存在无效边端点: ${a}-${b}`);
      adj.get(a).push(b);
      adj.get(b).push(a);
    }
    const visited = new Set([dataset.cities[0].id]);
    const queue = [dataset.cities[0].id];
    while (queue.length) {
      const cur = queue.shift();
      for (const nxt of adj.get(cur)) {
        if (!visited.has(nxt)) {
          visited.add(nxt);
          queue.push(nxt);
        }
      }
    }
    const unreached = dataset.cities.filter((c) => !visited.has(c.id)).map((c) => c.id);
    assert.equal(unreached.length, 0, `${label} 存在无法到达的孤岛城镇: ${unreached.join(',')}`);
  }
});

test('开场点将台所有将领出征剧本编号均真实存在于对应战区', () => {
  const introSrc = fs.readFileSync(path.join(ROOT, 'legacy-web', 'game-intro.js'), 'utf8');
  const civilIds = new Set(CivilData.scenarios.map((s) => s.id));
  const koreaIds = new Set(UnifiedTheaters.buildKoreanWarCivilData(Korea, World).scenarios.map((s) => s.id));
  const ww2Ids = new Set(UnifiedTheaters.buildWW2CivilData(WW2, World).scenarios.map((s) => s.id));

  for (const m of introSrc.matchAll(/startCivil\('([^']*)',\s*'([^']*)'/g)) {
    assert.ok(civilIds.has(m[2]), `国共内战点将台引用了不存在的剧本: ${m[2]}`);
  }
  for (const m of introSrc.matchAll(/startKorea\('([^']*)',\s*'([^']*)'/g)) {
    assert.ok(koreaIds.has(m[2]), `抗美援朝点将台引用了不存在的剧本: ${m[2]}`);
  }
  for (const m of introSrc.matchAll(/startWW2\('([^']*)',\s*'([^']*)'/g)) {
    assert.ok(ww2Ids.has(m[2]), `二战点将台引用了不存在的剧本: ${m[2]}`);
  }

  const ww2ScenMap = { ww2_1940: 'ww2-1940', ww2_1942: 'ww2-1942-africa', ww2_1944: 'ww2-1944-dday' };
  for (const m of introSrc.matchAll(/\{\s*name:\s*'([^']+)'[^}]*side:\s*'([^']+)'[^}]*scen:\s*'([^']+)'\s*\}/g)) {
    const [, name, side, raw] = m;
    if (side.startsWith('kw-')) {
      assert.ok(koreaIds.has(raw), `${name} 引用了不存在的朝战剧本: ${raw}`);
    } else {
      let mapped = ww2ScenMap[raw] || raw;
      if (raw === 'ww2_1941') mapped = (side === 'ussr' || side === 'ger') ? 'ww2-1941-barbarossa' : 'ww2-1941-pacific';
      assert.ok(ww2Ids.has(mapped), `${name} 引用了不存在的二战剧本: ${mapped}`);
    }
  }
});

test('全战区所有 87 个剧本双阵营开局与多日推演零崩溃且兵力数值正常', () => {
  const datasets = [
    ['国共内战', CivilData],
    ['抗美援朝', UnifiedTheaters.buildKoreanWarCivilData(Korea, World)],
    ['二战全球', UnifiedTheaters.buildWW2CivilData(WW2, World)],
    ['全球大沙盘', UnifiedTheaters.buildGrandWorldData(WW2, Korea, World)],
  ];
  for (const [label, ds] of datasets) {
    for (const sc of ds.scenarios) {
      for (const side of ['ccp', 'roc']) {
        const st = Engine.createGame(ds, { scenarioId: sc.id, side });
        assert.ok(st && !st.ended, `${label} ${sc.id} (${side}) 不应开局即结束`);
        for (let d = 0; d < 5; d++) {
          if (!st.ended) Engine.step(ds, st, 1);
        }
        for (const u of st.units) {
          assert.ok(Number.isFinite(u.strength) && Number.isFinite(u.org ?? 50), `${label} ${sc.id} 推演出现非有限部队数值`);
        }
      }
    }
  }
});

test('近景师级展开时不再被首位空壳母部占用资格而吞掉同城三维兵模', () => {
  const mapSrc = fs.readFileSync(path.join(ROOT, 'legacy-web', 'map.js'), 'utf8');
  assert.ok(
    !mapSrc.includes('const allowSprite = idx === 0 || isNavyUnit || isAirUnit || focused;'),
    'map.js 不应继续把同城陆军绘制资格绑死在 idx === 0',
  );
  assert.ok(
    mapSrc.includes('drawnLandSprites < maxLandSpritesInCity'),
    'map.js 应改用实兵绘制计数 drawnLandSprites 控制同城陆军三维兵模名额',
  );
  assert.ok(
    mapSrc.includes('if (!isNavyUnit && !isAirUnit) drawnLandSprites += 1;'),
    'map.js 仅在真正绘制出非空陆军三维兵模后才累加同城已画名额',
  );
});
