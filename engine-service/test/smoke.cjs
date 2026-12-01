'use strict';

// 战图 · 引擎服务冒烟测试
// 用法：node engine-service/test/smoke.cjs
// 自己拉起服务、解析握手端口、逐个验证端点，最后关闭进程。

const { spawn } = require('node:child_process');
const path = require('node:path');

const ENTRY = path.resolve(__dirname, '../bin/engine-service.js');
const results = [];
let failed = 0;

function check(name, condition, detail) {
  if (condition) {
    results.push('  ✓ ' + name);
  } else {
    results.push('  ✗ ' + name + (detail ? '  → ' + detail : ''));
    failed++;
  }
}

async function json(port, method, pathname, body) {
  const init = { method, headers: {} };
  if (body !== undefined) {
    init.body = JSON.stringify(body);
    init.headers['Content-Type'] = 'application/json';
  }
  const res = await fetch('http://127.0.0.1:' + port + pathname, init);
  const text = await res.text();
  let parsed;
  try { parsed = JSON.parse(text); } catch { parsed = text; }
  return { status: res.status, body: parsed };
}

async function main() {
  const child = spawn(process.execPath, [ENTRY], {
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, ZHANTU_DATA_DIR: path.resolve(__dirname, '../../data-test') },
  });

  let port = null;
  const ready = new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('握手超时（10s）')), 10000);
    let buffer = '';
    child.stdout.on('data', (chunk) => {
      buffer += chunk.toString();
      const match = buffer.match(/ENGINE_READY (\{[^\n]*\})/);
      if (match) {
        clearTimeout(timer);
        port = JSON.parse(match[1]).port;
        resolve();
      }
    });
    child.stderr.on('data', () => {});
    child.on('exit', (code) => {
      clearTimeout(timer);
      reject(new Error('服务提前退出，code=' + code));
    });
  });

  try {
    await ready;
    results.push('  握手成功，端口 ' + port);

    const health = await json(port, 'GET', '/health');
    check('GET /health', health.status === 200 && health.body.data.healthy === true);

    const eras = await json(port, 'GET', '/catalog/eras');
    check('GET /catalog/eras', Array.isArray(eras.body.data) && eras.body.data.length === 4,
      JSON.stringify(eras.body.data));

    const meta = await json(port, 'GET', '/catalog/metadata?era=civil');
    check('GET /catalog/metadata', meta.body.data?.counts?.cities === 711,
      'cities=' + meta.body.data?.counts?.cities);
    check('metadata 含剧本表', Array.isArray(meta.body.data?.scenarios) && meta.body.data.scenarios.length === 30,
      'scenarios=' + meta.body.data?.scenarios?.length);

    const created = await json(port, 'POST', '/sessions', {
      scenarioId: 'war1946', side: 'ccp', difficulty: 'normal', historyMode: 'dynamic', goal: 'mainland',
    });
    const id = created.body.data?.id;
    check('POST /sessions', created.status === 200 && typeof id === 'string', JSON.stringify(created.body).slice(0, 200));
    check('建局摘要日期正确', created.body.data?.summary?.date === '1946-06-26',
      created.body.data?.summary?.date);

    const summary = await json(port, 'GET', '/sessions/' + id);
    check('GET /sessions/:id 摘要', summary.body.data?.cities?.ccp + summary.body.data?.cities?.roc === 711,
      JSON.stringify(summary.body.data?.cities));

    const units = await json(port, 'GET', '/sessions/' + id + '/units?page=0&size=20');
    check('GET units 分页', units.body.data?.items?.length <= 20 && units.body.data?.total > 0,
      'total=' + units.body.data?.total + ' items=' + units.body.data?.items?.length);

    const cities = await json(port, 'GET', '/sessions/' + id + '/cities?page=0&size=15');
    check('GET cities 分页', cities.body.data?.items?.length === 15, 'items=' + cities.body.data?.items?.length);

    const stepped = await json(port, 'POST', '/sessions/' + id + '/step', { days: 10 });
    check('POST step 10 天', stepped.body.data?.date === '1946-07-06', stepped.body.data?.date);
    check('step 返回新增日志', Array.isArray(stepped.body.data?.newLogs));

    const logs = await json(port, 'GET', '/sessions/' + id + '/logs?since=0&limit=5');
    check('GET logs 增量', logs.body.data?.items?.length === 5, 'items=' + logs.body.data?.items?.length);

    // 找一支可指挥部队下令
    const ownUnits = await json(port, 'GET', '/sessions/' + id + '/units?side=ccp&size=5');
    const unit = ownUnits.body.data?.items?.[0];
    check('存在己方可指挥部队', Boolean(unit), JSON.stringify(ownUnits.body.data?.items?.[0]));

    if (unit) {
      const previews = await json(port, 'GET', '/sessions/' + id + '/orders/preview/' + unit.id);
      check('GET 命令预览', previews.body.ok === true, JSON.stringify(previews.body).slice(0, 200));
    }

    // 玩法动作：只读查询
    const reading = await json(port, 'POST', '/sessions/' + id + '/commands/supplyReading', { args: [] });
    check('POST commands/supplyReading（只读）', reading.body.ok === true, JSON.stringify(reading.body).slice(0, 200));
    check('只读查询不记入时间线', reading.body.data?.tracked === false, JSON.stringify(reading.body.data?.tracked));

    // 非法命令
    const bad = await json(port, 'POST', '/sessions/' + id + '/commands/notARealMethod', { args: [] });
    check('非法指令被拒绝', bad.status === 400 && bad.body.ok === false, JSON.stringify(bad.body));

    // 导出与导入
    const exported = await fetch('http://127.0.0.1:' + port + '/sessions/' + id + '/export');
    const raw = await exported.text();
    check('GET export 体积合理', raw.length > 100000, 'bytes=' + raw.length);
    check('export 格式正确', JSON.parse(raw).format === 'civil-war-map');

    const imported = await json(port, 'POST', '/sessions/import', { era: 'civil', raw });
    check('POST sessions/import', imported.body.ok === true && typeof imported.body.data?.id === 'string',
      JSON.stringify(imported.body).slice(0, 200));

    const importedSummary = await json(port, 'GET', '/sessions/' + imported.body.data.id);
    check('导入后摘要与原局一致', importedSummary.body.data?.date === stepped.body.data?.date,
      importedSummary.body.data?.date + ' vs ' + stepped.body.data?.date);

    // 快照
    const snap = await json(port, 'POST', '/sessions/' + id + '/snapshot');
    check('POST snapshot', snap.body.ok === true, JSON.stringify(snap.body).slice(0, 200));

    const stats = await json(port, 'GET', '/stats');
    check('GET /stats 会话数', stats.body.data?.sessions === 2, JSON.stringify(stats.body.data));

    // 会话不存在
    const missing = await json(port, 'GET', '/sessions/does-not-exist');
    check('未知会话返回 404', missing.status === 404 && missing.body.ok === false, JSON.stringify(missing.body));

    // 列表
    const list = await json(port, 'GET', '/sessions');
    check('GET sessions 列表', Array.isArray(list.body.data) && list.body.data.length === 2,
      'count=' + list.body.data?.length);

    // 计划创建 / 预览 / 委任 / 暂停 / 删除
    if (unit) {
      const enemies = await json(port, 'GET', '/sessions/' + id + '/cities?side=roc&size=3');
      const target = enemies.body.data?.items?.[0]?.id;
      const plan = await json(port, 'POST', '/sessions/' + id + '/plans', {
        name: '冒烟作战计划', units: [unit.id], target, mode: 'advance', stance: 'spearhead',
      });
      const planId = plan.body.data?.id;
      check('POST plans 创建计划', plan.status === 200 && Boolean(planId), JSON.stringify(plan.body).slice(0, 200));
      if (planId) {
        const prev = await json(port, 'GET', '/sessions/' + id + '/plans/' + planId + '/preview');
        check('GET plans/:planId/preview', prev.status === 200 && Array.isArray(prev.body.data?.rows));
        const delg = await json(port, 'POST', '/sessions/' + id + '/plans/' + planId + '/delegate', { delegated: true });
        check('POST plans/:planId/delegate', delg.status === 200 && delg.body.ok === true);
        const del = await json(port, 'DELETE', '/sessions/' + id + '/plans/' + planId);
        check('DELETE plans/:planId', del.status === 200 && del.body.ok === true);
      }
    }
  } catch (error) {
    results.push('  ✗ 异常：' + error.message);
    failed++;
  } finally {
    child.kill();
  }

  console.log(results.join('\n'));
  console.log('\n断言 ' + (results.filter((r) => r.includes('✓')).length + failed) + ' 项，失败 ' + failed + ' 项。');
  process.exit(failed === 0 ? 0 : 1);
}

main();
