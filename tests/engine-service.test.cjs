const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { spawn } = require('node:child_process');

const ENTRY = path.resolve(__dirname, '../engine-service/bin/engine-service.js');

// 拉起真实引擎服务进程，解析握手端口。
function launch() {
  const child = spawn(process.execPath, [ENTRY], {
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, ZHANTU_DATA_DIR: path.resolve(__dirname, '../.tmp-data') },
  });
  const port = new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('握手超时')), 15000);
    let buffer = '';
    child.stdout.on('data', (chunk) => {
      buffer += chunk.toString();
      const match = buffer.match(/ENGINE_READY (\{[^\n]*\})/);
      if (match) { clearTimeout(timer); resolve(JSON.parse(match[1]).port); }
    });
    child.stderr.on('data', () => {});
    child.on('exit', (code) => { clearTimeout(timer); reject(new Error('服务退出 code=' + code)); });
  });
  return { child, port };
}

async function call(port, method, pathname, body) {
  const init = { method, headers: {} };
  if (body !== undefined) {
    init.body = JSON.stringify(body);
    init.headers['Content-Type'] = 'application/json';
  }
  const res = await fetch('http://127.0.0.1:' + port + pathname, init);
  return { status: res.status, body: await res.json() };
}

test('引擎服务可启动并完成握手', async () => {
  const { child, port } = launch();
  try {
    const p = await port;
    assert.ok(Number.isInteger(p) && p > 0, '握手端口应为正整数');
    const health = await call(p, 'GET', '/health');
    assert.equal(health.body.data.healthy, true);
  } finally {
    child.kill();
  }
});

test('四个时代数据集均可加载并可建局', async () => {
  const { child, port } = launch();
  try {
    const p = await port;
    const eras = await call(p, 'GET', '/catalog/eras');
    assert.deepEqual(eras.body.data, ['civil', 'ww2', 'korea', 'grand']);
    for (const era of eras.body.data) {
      const created = await call(p, 'POST', '/sessions', { era });
      assert.equal(created.body.ok, true, era + ' 建局失败');
      assert.ok(created.body.data.summary.date, era + ' 缺少开局日期');
    }
  } finally {
    child.kill();
  }
});

test('建局摘要与原引擎完全一致', async () => {
  // 直接调核心，作为独立参照，避免「服务自己验证自己」。
  const core = require('../engine-service/src/core');
  const expected = core.Engine.createGame(core.Data, {
    scenarioId: 'war1946', side: 'ccp', difficulty: 'normal', historyMode: 'dynamic', goal: 'mainland',
  });

  const { child, port } = launch();
  try {
    const p = await port;
    const created = await call(p, 'POST', '/sessions', {
      scenarioId: 'war1946', side: 'ccp', difficulty: 'normal', historyMode: 'dynamic', goal: 'mainland',
    });
    const s = created.body.data.summary;
    assert.equal(s.date, expected.date);
    assert.equal(s.scenarioId, expected.scenarioId);
    assert.equal(s.player, expected.player);
    let ccp = 0;
    let roc = 0;
    for (const city of core.Data.cities) {
      if (expected.owners[city.id] === 'ccp') ccp++;
      else if (expected.owners[city.id] === 'roc') roc++;
    }
    assert.deepEqual(s.cities, { ccp, roc });
  } finally {
    child.kill();
  }
});

test('推进结果与直接调用引擎逐日一致', async () => {
  const core = require('../engine-service/src/core');
  const expected = core.Engine.createGame(core.Data, { scenarioId: 'war1946', side: 'ccp' });
  core.Engine.step(core.Data, expected, 12);

  const { child, port } = launch();
  try {
    const p = await port;
    const created = await call(p, 'POST', '/sessions', { scenarioId: 'war1946', side: 'ccp' });
    const id = created.body.data.id;
    const stepped = await call(p, 'POST', '/sessions/' + id + '/step', { days: 12 });
    assert.equal(stepped.body.data.date, expected.date, '推进后日期应一致');

    const summary = await call(p, 'GET', '/sessions/' + id);
    const serviced = summary.body.data;
    let ccp = 0;
    for (const city of core.Data.cities) if (expected.owners[city.id] === 'ccp') ccp++;
    assert.equal(serviced.cities.ccp, ccp, '推进后控制城镇数应一致');
    assert.equal(serviced.logLength, expected.log.length, '日志条数应一致');
  } finally {
    child.kill();
  }
});

test('玩法动作经时间线记录，只读查询不记录', async () => {
  const { child, port } = launch();
  try {
    const p = await port;
    const created = await call(p, 'POST', '/sessions', { scenarioId: 'war1946', side: 'ccp' });
    const id = created.body.data.id;

    const query = await call(p, 'POST', '/sessions/' + id + '/commands/supplyReading', { args: [] });
    assert.equal(query.body.ok, true);
    assert.equal(query.body.data.tracked, false);

    const readonlyPreview = await call(p, 'POST', '/sessions/' + id + '/commands/previewPlan', { args: [] });
    assert.equal(readonlyPreview.body.ok, true);
    assert.equal(readonlyPreview.body.data.tracked, false);

    const units = await call(p, 'GET', '/sessions/' + id + '/units?side=ccp&size=5');
    const unit = units.body.data.items[0];
    const preview = await call(p, 'GET', '/sessions/' + id + '/orders/preview/' + unit.id);
    assert.equal(preview.body.ok, true);
    // previewOrders 返回「目标城镇 → {命令类型: {ok, days, route, error}}」的映射。
    const targets = Object.keys(preview.body.data || {});
    assert.ok(targets.length > 0, '预览应返回可执行目标');
    const first = preview.body.data[targets[0]];
    assert.ok(first && typeof first === 'object', '每个目标应包含命令预览');
    assert.ok(Object.keys(first).length > 0, '目标应至少有一条命令预览');
  } finally {
    child.kill();
  }
});

test('非法指令与会话返回规范错误', async () => {
  const { child, port } = launch();
  try {
    const p = await port;
    const created = await call(p, 'POST', '/sessions', { scenarioId: 'war1946', side: 'ccp' });
    const id = created.body.data.id;

    const bad = await call(p, 'POST', '/sessions/' + id + '/commands/notReal', { args: [] });
    assert.equal(bad.status, 400);
    assert.equal(bad.body.ok, false);
    assert.equal(bad.body.code, 'PARAM_INVALID');

    const lifecycle = await call(p, 'POST', '/sessions/' + id + '/commands/step', { args: [5] });
    assert.equal(lifecycle.status, 400);
    assert.equal(lifecycle.body.code, 'PARAM_INVALID');

    const missing = await call(p, 'GET', '/sessions/nope');
    assert.equal(missing.status, 404);
    assert.equal(missing.body.code, 'SESSION_NOT_FOUND');
  } finally {
    child.kill();
  }
});

test('导出存档可原样导入并继续推进', async () => {
  const { child, port } = launch();
  try {
    const p = await port;
    const created = await call(p, 'POST', '/sessions', { scenarioId: 'war1946', side: 'ccp' });
    const id = created.body.data.id;
    await call(p, 'POST', '/sessions/' + id + '/step', { days: 20 });

    const exported = await fetch('http://127.0.0.1:' + p + '/sessions/' + id + '/export');
    const raw = await exported.text();
    const parsed = JSON.parse(raw);
    assert.equal(parsed.format, 'civil-war-map');
    assert.equal(parsed.version, 1);

    const imported = await call(p, 'POST', '/sessions/import', { era: 'civil', raw });
    assert.equal(imported.body.ok, true);
    const newId = imported.body.data.id;

    const before = await call(p, 'GET', '/sessions/' + newId);
    const continued = await call(p, 'POST', '/sessions/' + newId + '/step', { days: 5 });
    assert.equal(continued.body.ok, true);
    assert.ok(continued.body.data.date > before.body.data.date, '导入后应可继续推进');
  } finally {
    child.kill();
  }
});

test('白名单三类划分完整覆盖引擎方法', () => {
  const w = require('../engine-service/src/protocol/whitelist');
  const accounted = new Set([
    ...w.actionMethods, ...w.queryMethods, ...w.untrackedMethods, ...w.LIFECYCLE,
  ]);
  for (const name of w.engineMethods) {
    assert.ok(accounted.has(name), '方法未归类：' + name);
  }
  assert.equal(accounted.size, w.engineMethods.length, '不应有重复归类');
  assert.ok(w.actionMethods.length >= 55, '动作方法数量异常：' + w.actionMethods.length);

  // 已知未纳入撤销/回放的方法必须如实归入 UNTRACKED，不能被当成可回放动作。
  for (const name of w.untrackedMethods) {
    assert.equal(w.COMMANDS.has(name), false, name + ' 不应被当作可回放动作');
    assert.equal(w.UNTRACKED.has(name), true);
  }
});

test('静态目录端点返回完整数据且支持过滤分页', async () => {
  const { child, port } = launch();
  try {
    const p = await port;

    const cities = await call(p, 'GET', '/catalog/cities?page=0&size=25');
    assert.equal(cities.status, 200);
    assert.equal(cities.body.data.total, 711);
    assert.equal(cities.body.data.items.length, 25);
    assert.equal(cities.body.data.totalPages, Math.ceil(711 / 25));

    const northeast = await call(p, 'GET', '/catalog/cities?region=northeast&size=500');
    assert.ok(northeast.body.data.total > 0);
    assert.ok(northeast.body.data.items.every((c) => c.region === 'northeast'));

    const search = await call(p, 'GET', '/catalog/cities?search=' + encodeURIComponent('锦州') + '&size=50');
    assert.ok(search.body.data.items.some((c) => c.name.includes('锦州')));

    const units = await call(p, 'GET', '/catalog/units?side=ccp&size=200');
    assert.ok(units.body.data.total > 0);
    assert.ok(units.body.data.items.every((u) => u.side === 'ccp'));

    const leaders = await call(p, 'GET', '/catalog/leaders?size=100');
    assert.ok(leaders.body.data.total >= 71, '将领数=' + leaders.body.data.total);

    const groups = await call(p, 'GET', '/catalog/groups?size=100');
    assert.equal(groups.body.data.total, 18);

    const events = await call(p, 'GET', '/catalog/events?from=1948-09-01&to=1948-12-31&size=200');
    assert.ok(events.body.data.items.every((e) => e.date >= '1948-09-01' && e.date <= '1948-12-31'));

    const checkpoints = await call(p, 'GET', '/catalog/checkpoints?scenarioId=liaoshen&size=50');
    assert.ok(checkpoints.body.data.items.every((c) => c.scenarioId === 'liaoshen'));

    const scenarios = await call(p, 'GET', '/catalog/scenarios');
    assert.equal(scenarios.body.data.length, 30);
    assert.ok(scenarios.body.data.every((s) => s.id && s.title && s.date));
  } finally {
    child.kill();
  }
});

test('目录端点与引擎实际数据源一致', async () => {
  const core = require('../engine-service/src/core');
  const { child, port } = launch();
  try {
    const p = await port;
    const cities = await call(p, 'GET', '/catalog/cities?size=1');
    assert.equal(cities.body.data.total, core.Data.cities.length,
      '城镇总数应与引擎数据集一致');

    const units = await call(p, 'GET', '/catalog/units?size=1');
    assert.equal(units.body.data.total, core.Data.units.length,
      '部队定义数应与引擎数据集一致');

    const scenarios = await call(p, 'GET', '/catalog/scenarios');
    assert.deepEqual(
      scenarios.body.data.map((s) => s.id),
      core.Data.scenarios.map((s) => s.id),
      '剧本 ID 顺序应与引擎一致');
  } finally {
    child.kill();
  }
});

test('作战计划 9 端点与命名快照保存/载入/删除完整闭环', async () => {
  const { child, port } = launch();
  try {
    const p = await port;
    const created = await call(p, 'POST', '/sessions', { scenarioId: 'war1946', side: 'ccp' });
    const id = created.body.data.id;

    // 选一支己方部队和一个敌方城镇创建计划
    const units = await call(p, 'GET', '/sessions/' + id + '/units?side=ccp&size=5');
    const unit = units.body.data.items[0];
    const enemyCities = await call(p, 'GET', '/sessions/' + id + '/cities?side=roc&size=5');
    const targetCity = enemyCities.body.data.items[0].id;

    const createdPlan = await call(p, 'POST', '/sessions/' + id + '/plans', {
      name: '测试进攻计划',
      units: [unit.id],
      target: targetCity,
      mode: 'advance',
      stance: 'spearhead',
    });
    assert.equal(createdPlan.status, 200);
    const planId = createdPlan.body.data.id;
    assert.equal(createdPlan.body.data.status, 'draft');

    const listPlans = await call(p, 'GET', '/sessions/' + id + '/plans');
    assert.equal(listPlans.body.data.length, 1);

    const singlePlan = await call(p, 'GET', '/sessions/' + id + '/plans/' + planId);
    assert.equal(singlePlan.body.data.name, '测试进攻计划');

    const updated = await call(p, 'PUT', '/sessions/' + id + '/plans/' + planId, {
      name: '修改后计划',
      stance: 'push',
    });
    assert.equal(updated.status, 200);
    assert.equal(updated.body.data.name, '修改后计划');
    assert.equal(updated.body.data.stance, 'push');

    const preview = await call(p, 'GET', '/sessions/' + id + '/plans/' + planId + '/preview');
    assert.equal(preview.status, 200);
    assert.equal(preview.body.ok, true);
    assert.ok(Array.isArray(preview.body.data.rows) && preview.body.data.rows.length === 1);

    const delegated = await call(p, 'POST', '/sessions/' + id + '/plans/' + planId + '/delegate', { delegated: true });
    assert.equal(delegated.status, 200);
    const afterDelegate = await call(p, 'GET', '/sessions/' + id + '/plans/' + planId);
    assert.equal(afterDelegate.body.data.delegated, true);
    assert.equal(afterDelegate.body.data.status, 'active');

    const paused = await call(p, 'POST', '/sessions/' + id + '/plans/' + planId + '/pause');
    assert.equal(paused.status, 200);
    const afterPause = await call(p, 'GET', '/sessions/' + id + '/plans/' + planId);
    assert.equal(afterPause.body.data.status, 'paused');

    const removed = await call(p, 'DELETE', '/sessions/' + id + '/plans/' + planId);
    assert.equal(removed.status, 200);
    const missingPlan = await call(p, 'GET', '/sessions/' + id + '/plans/' + planId);
    assert.equal(missingPlan.status, 404);

    // 命名快照保存 → 销毁会话 → 按原 ID 载入恢复 → 删除快照
    await call(p, 'POST', '/sessions/' + id + '/step', { days: 5 });
    const saved = await call(p, 'POST', '/sessions/' + id + '/save-slot', { slotName: '测试槽' });
    assert.equal(saved.status, 200);
    assert.ok(saved.body.data.file && saved.body.data.bytes > 100000);

    await call(p, 'DELETE', '/sessions/' + id);
    const loaded = await call(p, 'POST', '/sessions/load', {
      era: 'civil', file: saved.body.data.file, sessionId: id,
    });
    assert.equal(loaded.status, 200);
    assert.equal(loaded.body.data.id, id);
    assert.equal(loaded.body.data.summary.date, saved.body.data.date);

    const delSnap = await call(p, 'DELETE', '/snapshots?file=' + encodeURIComponent(saved.body.data.file));
    assert.equal(delSnap.status, 200);
    assert.equal(delSnap.body.data.removed, true);
  } finally {
    child.kill();
  }
});
