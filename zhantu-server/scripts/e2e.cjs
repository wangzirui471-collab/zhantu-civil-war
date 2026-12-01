'use strict';

// 战图 · 后端端到端冒烟
// 用法：node zhantu-server/scripts/e2e.cjs [baseUrl]
// 说明：本文件不在 tests/ 下，避免被 node --test 当作单元测试直接执行（它需要服务在运行）。
// 验证：建局 → 推进 → 摘要 → 部队/城镇/战报 → 目录 → 存档往返 → 错误路径

const BASE = process.argv[2] || 'http://127.0.0.1:8080/api/v1';
const results = [];
let failed = 0;

function check(name, condition, detail) {
  if (condition) results.push('  ✓ ' + name);
  else { results.push('  ✗ ' + name + (detail ? '  → ' + detail : '')); failed++; }
}

async function call(method, path, body) {
  const init = { method, headers: {} };
  if (body !== undefined) {
    init.body = JSON.stringify(body);
    init.headers['Content-Type'] = 'application/json';
  }
  const res = await fetch(BASE + path, init);
  const text = await res.text();
  let parsed;
  try { parsed = JSON.parse(text); } catch { parsed = text; }
  return { status: res.status, body: parsed };
}

async function main() {
  const health = await call('GET', '/catalog/eras');
  check('GET /catalog/eras', Array.isArray(health.body?.data) && health.body.data.length === 4,
    JSON.stringify(health.body?.data));

  const created = await call('POST', '/games', {
    era: 'civil', scenarioId: 'war1946', side: 'ccp', difficulty: 'normal', historyMode: 'dynamic', goal: 'mainland',
  });
  const id = created.body?.data?.id;
  check('POST /games 建局', created.status === 200 && typeof id === 'string',
    JSON.stringify(created.body).slice(0, 300));
  check('建局走统一 Result 结构', created.body?.code === 0 && typeof created.body?.timestamp === 'number');
  check('摘要日期正确', created.body?.data?.summary?.date === '1946-06-26',
    created.body?.data?.summary?.date);
  check('玩家阵营正确', created.body?.data?.summary?.player === 'ccp');

  const summary = await call('GET', '/games/' + id);
  const s = summary.body?.data;
  check('GET 摘要 城镇总数 711', (s?.cities?.ccp ?? 0) + (s?.cities?.roc ?? 0) === 711,
    JSON.stringify(s?.cities));

  const stepped = await call('POST', '/games/' + id + '/step', { days: 30 });
  check('POST step 30 天', stepped.status === 200 && typeof stepped.body?.data?.date === 'string',
    JSON.stringify(stepped.body).slice(0, 300));
  check('推进后日期前进', stepped.body?.data?.date > '1946-06-26', stepped.body?.data?.date);

  const units = await call('GET', '/games/' + id + '/units?side=ccp&size=10');
  check('GET units 分页', units.body?.data?.items?.length <= 10 && units.body?.data?.total > 0,
    'total=' + units.body?.data?.total);

  const cities = await call('GET', '/games/' + id + '/cities?size=20');
  check('GET cities 分页', cities.body?.data?.items?.length === 20);

  const logs = await call('GET', '/games/' + id + '/logs?since=0&limit=5');
  check('GET logs 增量', Array.isArray(logs.body?.data?.items));

  const meta = await call('GET', '/catalog/metadata?era=civil');
  check('GET metadata 城镇数', meta.body?.data?.counts?.cities === 711,
    JSON.stringify(meta.body?.data?.counts));
  check('GET metadata 剧本数', meta.body?.data?.counts?.scenarios === 30);
  check('GET metadata 事件数', meta.body?.data?.counts?.events === 78,
    String(meta.body?.data?.counts?.events));
  check('GET metadata 历史节点数', meta.body?.data?.counts?.checkpoints === 11,
    String(meta.body?.data?.counts?.checkpoints));

  // ── Step 3：静态目录 ──
  const scenarios = await call('GET', '/catalog/scenarios');
  check('GET /catalog/scenarios', Array.isArray(scenarios.body?.data) && scenarios.body.data.length === 30,
    'len=' + scenarios.body?.data?.length);
  check('剧本含史料来源', typeof scenarios.body?.data?.[0]?.source === 'string');

  const catCities = await call('GET', '/catalog/cities?page=0&size=25');
  check('GET /catalog/cities 分页', catCities.body?.data?.items?.length === 25,
    'items=' + catCities.body?.data?.items?.length);
  check('城镇总数 711', catCities.body?.data?.total === 711, String(catCities.body?.data?.total));

  const northeast = await call('GET', '/catalog/cities?region=northeast&size=500');
  check('按战区过滤', northeast.body?.data?.total > 0
    && northeast.body.data.items.every((c) => c.region === 'northeast'),
    'total=' + northeast.body?.data?.total);

  const searchCity = await call('GET', '/catalog/cities?search=锦州&size=50');
  check('按关键词搜城镇', searchCity.body?.data?.items?.length > 0,
    'items=' + searchCity.body?.data?.items?.length);

  const catUnits = await call('GET', '/catalog/units?size=200');
  check('GET /catalog/units', catUnits.body?.data?.total === 125,
    String(catUnits.body?.data?.total));

  const ccpUnits = await call('GET', '/catalog/units?side=ccp&size=200');
  check('按阵营过滤部队', ccpUnits.body?.data?.items?.every((u) => u.side === 'ccp'),
    'total=' + ccpUnits.body?.data?.total);

  const leaders = await call('GET', '/catalog/leaders?size=200');
  check('GET /catalog/leaders', leaders.body?.data?.total > 0,
    String(leaders.body?.data?.total));
  check('将领含照片字段', leaders.body?.data?.items?.some((l) => 'photo' in l));

  const groups = await call('GET', '/catalog/groups?size=100');
  check('GET /catalog/groups', groups.body?.data?.total === 18,
    String(groups.body?.data?.total));

  const events = await call('GET', '/catalog/events?from=1948-09-01&to=1948-12-31&size=200');
  check('GET /catalog/events 日期过滤', events.body?.data?.total > 0
    && events.body.data.items.every((e) => e.date >= '1948-09-01' && e.date <= '1948-12-31'),
    'total=' + events.body?.data?.total);

  const checkpoints = await call('GET', '/catalog/checkpoints?size=100');
  check('GET /catalog/checkpoints', checkpoints.body?.data?.total > 0,
    String(checkpoints.body?.data?.total));

  const liaoCp = await call('GET', '/catalog/checkpoints?scenarioId=liaoshen&size=50');
  check('按剧本过滤历史节点', liaoCp.body?.data?.items?.every((c) => c.scenarioId === 'liaoshen'),
    'total=' + liaoCp.body?.data?.total);

  // ── Step 3：强类型摘要 ──
  const typed = await call('GET', '/games/' + id);
  const t = typed.body?.data;
  check('摘要含 playerLabel', t?.playerLabel === '共产党', t?.playerLabel);
  check('摘要含 strength 字段', typeof t?.strength?.ccp === 'number',
    JSON.stringify(t?.strength));
  check('摘要含 logLength', typeof t?.logLength === 'number', String(t?.logLength));

  const missing = await call('GET', '/games/not-a-real-id');
  check('未知会话 → 404', missing.status === 404 && missing.body?.code !== 0,
    'status=' + missing.status + ' code=' + missing.body?.code);

  const badParam = await call('POST', '/games', { era: 'nope' });
  check('非法参数 → 400', badParam.status === 400 && badParam.body?.code === 40001,
    'status=' + badParam.status + ' code=' + badParam.body?.code);

  const badStep = await call('POST', '/games/' + id + '/step', { days: 99999 });
  check('超范围天数 → 400', badStep.status === 400, 'status=' + badStep.status);

  const badEra = await call('POST', '/games', { era: 'civil', side: 'xx' });
  check('非法阵营 → 400', badEra.status === 400, 'status=' + badEra.status);

  const list = await call('GET', '/games');
  check('GET /games 列表', Array.isArray(list.body?.data) && list.body.data.length >= 1,
    'count=' + list.body?.data?.length);

  // ── Step 3：存档往返 ──
  const exported = await fetch(BASE + '/games/' + id + '/export');
  const raw = await exported.text();
  check('GET export 返回原始 JSON', exported.headers.get('content-type')?.includes('json') === true,
    exported.headers.get('content-type'));
  let parsed = null;
  try { parsed = JSON.parse(raw); } catch { /* 交给下一条断言 */ }
  check('导出格式与网页版一致', parsed?.format === 'civil-war-map' && parsed?.version === 1,
    parsed ? `${parsed.format}/${parsed.version}` : 'parse-failed');
  check('导出含 state 与 timeline', Boolean(parsed?.state?.date && parsed?.timeline?.origin),
    'bytes=' + raw.length);

  const imported = await call('POST', '/games/import', { era: 'civil', raw });
  const importedId = imported.body?.data?.id;
  check('POST /games/import', typeof importedId === 'string',
    JSON.stringify(imported.body).slice(0, 200));

  const importedSummary = await call('GET', '/games/' + importedId);
  check('导入后日期与导出前一致',
    importedSummary.body?.data?.date === stepped.body?.data?.date,
    importedSummary.body?.data?.date + ' vs ' + stepped.body?.data?.date);

  const continued = await call('POST', '/games/' + importedId + '/step', { days: 3 });
  check('导入后可继续推进', continued.body?.ok !== false && continued.body?.data?.date > stepped.body?.data?.date,
    continued.body?.data?.date);

  const snapshot = await call('POST', '/games/' + id + '/snapshot');
  check('POST snapshot 落盘', typeof snapshot.body?.data?.bytes === 'number' && snapshot.body.data.bytes > 100000,
    String(snapshot.body?.data?.bytes));

  // ── Step 4.1：作战计划 9 端点 ──
  const ownUnits = await call('GET', '/games/' + id + '/units?side=ccp&size=10');
  const enemyCities = await call('GET', '/games/' + id + '/cities?side=roc&size=20');
  const planUnit = ownUnits.body?.data?.items?.[0];
  const enemyTarget = enemyCities.body?.data?.items?.[0]?.id;
  check('获取计划测试用部队与目标', Boolean(planUnit?.id && enemyTarget),
    `${planUnit?.id} -> ${enemyTarget}`);

  const createdPlan = await call('POST', '/games/' + id + '/plans', {
    name: '东野测试计划',
    units: [planUnit.id],
    target: enemyTarget,
    mode: 'advance',
    stance: 'spearhead',
  });
  const planId = createdPlan.body?.data?.id;
  check('POST /plans 创建计划', createdPlan.status === 200 && typeof planId === 'string',
    JSON.stringify(createdPlan.body).slice(0, 200));

  const listedPlans = await call('GET', '/games/' + id + '/plans');
  check('GET /plans 列出计划', Array.isArray(listedPlans.body?.data)
    && listedPlans.body.data.some((p) => p.id === planId),
    'count=' + listedPlans.body?.data?.length);

  const fetchedPlan = await call('GET', '/games/' + id + '/plans/' + planId);
  check('GET /plans/{planId} 详情', fetchedPlan.status === 200 && fetchedPlan.body?.data?.name === '东野测试计划',
    fetchedPlan.body?.data?.name);

  const updatedPlan = await call('PUT', '/games/' + id + '/plans/' + planId, {
    name: '东野修正计划',
    stance: 'push',
  });
  check('PUT /plans/{planId} 修改计划', updatedPlan.status === 200
    && updatedPlan.body?.data?.name === '东野修正计划'
    && updatedPlan.body?.data?.stance === 'push',
    JSON.stringify(updatedPlan.body?.data).slice(0, 200));

  const planPreview = await call('GET', '/games/' + id + '/plans/' + planId + '/preview');
  check('GET /plans/{planId}/preview 返回逐队评估', planPreview.status === 200
    && Array.isArray(planPreview.body?.data?.rows)
    && planPreview.body.data.rows.length === 1,
    JSON.stringify(planPreview.body?.data).slice(0, 200));

  // 故意改一个「defend 敌方城镇」验证预览返回中文不可执行原因而非静默失败
  await call('PUT', '/games/' + id + '/plans/' + planId, { mode: 'defend' });
  const badPreview = await call('GET', '/games/' + id + '/plans/' + planId + '/preview');
  check('不可执行计划预览返回中文原因', badPreview.status === 200
    && badPreview.body?.data?.ok === false
    && typeof badPreview.body?.data?.rows?.[0]?.error === 'string'
    && badPreview.body.data.rows[0].error.length > 0,
    JSON.stringify(badPreview.body?.data).slice(0, 200));

  // 改回 advance 尝试执行/委任/暂停
  await call('PUT', '/games/' + id + '/plans/' + planId, { mode: 'advance' });
  const delegatedPlan = await call('POST', '/games/' + id + '/plans/' + planId + '/delegate', { delegated: true });
  check('POST /plans/{planId}/delegate 委任计划', delegatedPlan.status === 200 && delegatedPlan.body?.code === 0,
    JSON.stringify(delegatedPlan.body).slice(0, 200));

  const afterDel = await call('GET', '/games/' + id + '/plans/' + planId);
  check('委任后计划状态为 active 且 delegated=true',
    afterDel.body?.data?.delegated === true && afterDel.body?.data?.status === 'active',
    JSON.stringify(afterDel.body?.data).slice(0, 200));

  const pausedPlan = await call('POST', '/games/' + id + '/plans/' + planId + '/pause');
  check('POST /plans/{planId}/pause 暂停计划', pausedPlan.status === 200 && pausedPlan.body?.code === 0,
    JSON.stringify(pausedPlan.body).slice(0, 200));

  const afterPause = await call('GET', '/games/' + id + '/plans/' + planId);
  check('暂停后计划状态为 paused', afterPause.body?.data?.status === 'paused',
    afterPause.body?.data?.status);

  // 从 orders/preview 找出该部队真正可执行的 (target, mode) 来验证 execute 端点
  const unitPreviewForPlan = await call('GET', '/games/' + id + '/orders/preview/' + planUnit.id);
  let execTarget = null;
  let execMode = null;
  const previewMap = unitPreviewForPlan.body?.data || {};
  for (const [cityId, modes] of Object.entries(previewMap)) {
    for (const m of ['advance', 'move', 'defend']) {
      if (modes?.[m]?.ok) { execTarget = cityId; execMode = m; break; }
    }
    if (execTarget) break;
  }
  check('预览中找到至少一个可执行计划目标', Boolean(execTarget && execMode),
    `${execMode} -> ${execTarget}`);

  const execPlan = await call('POST', '/games/' + id + '/plans', {
    name: '可执行作战计划',
    units: [planUnit.id],
    target: execTarget,
    mode: execMode,
    stance: 'spearhead',
  });
  const execPlanId = execPlan.body?.data?.id;
  const executed = await call('POST', '/games/' + id + '/plans/' + execPlanId + '/execute');
  check('POST /plans/{planId}/execute 执行计划', executed.status === 200
    && Array.isArray(executed.body?.data?.applied)
    && executed.body.data.applied.length === 1,
    JSON.stringify(executed.body).slice(0, 200));

  const afterExec = await call('GET', '/games/' + id + '/plans/' + execPlanId);
  check('执行后计划状态为 active', afterExec.body?.data?.status === 'active', afterExec.body?.data?.status);

  // 玩法拒绝透传中文消息（409 / 40901）：尝试对不存在或非敌方城镇开炮
  const rejectedCmd = await call('POST', '/games/' + id + '/commands/artilleryFire', {
    args: [planUnit.id, planUnit.city],
  });
  check('引擎玩法拒绝 → 409 / 40901 且透传中文消息',
    rejectedCmd.status === 409 && rejectedCmd.body?.code === 40901
    && /不能向己方/.test(rejectedCmd.body?.message || ''),
    JSON.stringify(rejectedCmd.body).slice(0, 200));

  const removedPlan = await call('DELETE', '/games/' + id + '/plans/' + planId);
  check('DELETE /plans/{planId} 撤销计划', removedPlan.status === 200, JSON.stringify(removedPlan.body).slice(0, 200));
  const missingPlan = await call('GET', '/games/' + id + '/plans/' + planId);
  check('已撤销计划查询 → 404', missingPlan.status === 404, 'status=' + missingPlan.status);
  await call('DELETE', '/games/' + id + '/plans/' + execPlanId);

  // ── Step 4.2：通用命令网关与单兵下令 ──
  const cmdTracked = await call('POST', '/games/' + id + '/commands/setNightMode', { args: [true] });
  check('POST /commands/setNightMode（可回放动作）', cmdTracked.status === 200
    && cmdTracked.body?.data?.tracked === true
    && cmdTracked.body?.data?.untracked === false,
    JSON.stringify(cmdTracked.body).slice(0, 200));

  // 原 BUG-01 方法纳入回放后应 tracked=true, untracked=false
  const cmdBug01 = await call('POST', '/games/' + id + '/commands/continueSandboxMode', { args: [] });
  check('POST /commands/continueSandboxMode（BUG-01 修复后可回放）', cmdBug01.status === 200
    && cmdBug01.body?.data?.tracked === true
    && cmdBug01.body?.data?.untracked === false,
    JSON.stringify(cmdBug01.body).slice(0, 200));

  // 只读查询与下沉的 BUG-04 函数
  const cmdQuery = await call('POST', '/games/' + id + '/commands/ownedCityCount', { args: ['ccp'] });
  check('POST /commands/ownedCityCount（只读查询）', cmdQuery.status === 200
    && cmdQuery.body?.data?.tracked === false
    && cmdQuery.body?.data?.untracked === false
    && typeof cmdQuery.body?.data?.result === 'number',
    JSON.stringify(cmdQuery.body).slice(0, 200));

  const badCmd = await call('POST', '/games/' + id + '/commands/notExistAction', { args: [] });
  check('非法命令名 → 400 PARAM_INVALID', badCmd.status === 400 && badCmd.body?.code === 40001,
    'status=' + badCmd.status + ' code=' + badCmd.body?.code);

  const lifecycleCmd = await call('POST', '/games/' + id + '/commands/step', { args: [1] });
  check('生命周期方法走命令网关 → 400', lifecycleCmd.status === 400 && lifecycleCmd.body?.code === 40001,
    'status=' + lifecycleCmd.status + ' code=' + lifecycleCmd.body?.code);

  const unitPreview = await call('GET', '/games/' + id + '/orders/preview/' + planUnit.id);
  check('GET /orders/preview/{unitId}', unitPreview.status === 200 && typeof unitPreview.body?.data === 'object');

  // ── Step 4.4：命名存档槽 CRUD ──
  const slotName = '测试前夜';
  const savedSlot = await call('POST', '/games/' + id + '/saves', { slotName });
  check('POST /saves 写命名存档', savedSlot.status === 200
    && savedSlot.body?.data?.slotName === slotName
    && savedSlot.body?.data?.bytes > 100000,
    JSON.stringify(savedSlot.body).slice(0, 200));

  const savesList = await call('GET', '/games/' + id + '/saves');
  check('GET /saves 列存档清单', savesList.status === 200
    && Array.isArray(savesList.body?.data)
    && savesList.body.data.some((item) => item.slotName === slotName),
    JSON.stringify(savesList.body).slice(0, 200));

  const loadedSlot = await call('POST', '/games/' + id + '/saves/' + encodeURIComponent(slotName) + '/load');
  check('POST /saves/{slot}/load 载入存档', loadedSlot.status === 200
    && loadedSlot.body?.data?.sessionId === id
    && loadedSlot.body?.data?.summary?.date === savedSlot.body?.data?.gameDate,
    JSON.stringify(loadedSlot.body).slice(0, 200));

  const deletedSlot = await call('DELETE', '/games/' + id + '/saves/' + encodeURIComponent(slotName));
  check('DELETE /saves/{slot} 删除存档', deletedSlot.status === 200
    && deletedSlot.body?.data?.deleted === true,
    JSON.stringify(deletedSlot.body).slice(0, 200));

  const savesAfterDel = await call('GET', '/games/' + id + '/saves');
  check('删除后存档清单为空', Array.isArray(savesAfterDel.body?.data) && savesAfterDel.body.data.length === 0,
    'len=' + savesAfterDel.body?.data?.length);

  await call('DELETE', '/games/' + importedId);

  const removed = await call('DELETE', '/games/' + id);
  check('DELETE 释放会话', removed.status === 200, JSON.stringify(removed.body).slice(0, 200));

  const gone = await call('GET', '/games/' + id);
  check('释放后 → 404', gone.status === 404, 'status=' + gone.status);

  console.log(results.join('\n'));
  console.log('\n断言 ' + (results.length) + ' 项，失败 ' + failed + ' 项。');
  process.exit(failed === 0 ? 0 : 1);
}

main().catch((e) => { console.error('异常：' + e.message); process.exit(1); });
