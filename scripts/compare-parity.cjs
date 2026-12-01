'use strict';

// 战图 · 等价性比对
// 用法：node scripts/compare-parity.cjs <基准目录> [对照目录]
// 逐项比对两次运行产出的语义指纹，输出差异明细。退出码非 0 表示不等价。

const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const baseDir = path.resolve(ROOT, process.argv[2] || 'docs/parity/baseline');
const cmpDir = path.resolve(ROOT, process.argv[3] || 'docs/parity/after-step1');

function load(dir) {
  const index = JSON.parse(fs.readFileSync(path.join(dir, 'index.json'), 'utf8'));
  const runs = new Map();
  for (const run of index.runs) {
    const file = path.join(dir, path.basename(run.file));
    const payload = JSON.parse(fs.readFileSync(file, 'utf8'));
    const key = `${run.run.scenarioId}/${run.run.side}/${run.run.difficulty}`;
    runs.set(key, payload);
  }
  return { index, runs };
}

const a = load(baseDir);
const b = load(cmpDir);

let differences = 0;
let checked = 0;

function diff(label, x, y) {
  checked++;
  if (JSON.stringify(x) === JSON.stringify(y)) return;
  differences++;
  console.log('  ✗ ' + label);
  if (typeof x !== 'object' || typeof y !== 'object') {
    console.log('      base=' + JSON.stringify(x));
    console.log('      cmp =' + JSON.stringify(y));
    return;
  }
  const keys = new Set([...Object.keys(x || {}), ...Object.keys(y || {})]);
  for (const k of keys) {
    const xv = JSON.stringify(x?.[k]);
    const yv = JSON.stringify(y?.[k]);
    if (xv !== yv) {
      console.log('      [' + k + ']');
      console.log('        base=' + String(xv).slice(0, 200));
      console.log('        cmp =' + String(yv).slice(0, 200));
    }
  }
}

console.log('基准：' + path.relative(ROOT, baseDir));
console.log('对照：' + path.relative(ROOT, cmpDir));
console.log('');

diff('数据规模', {
  cities: a.index.cities, links: a.index.links, unitDefs: a.index.unitDefs, scenarios: a.index.scenarios,
  engineApiCount: a.index.engineApiCount, metadataKeys: a.index.metadataKeys,
}, {
  cities: b.index.cities, links: b.index.links, unitDefs: b.index.unitDefs, scenarios: b.index.scenarios,
  engineApiCount: b.index.engineApiCount, metadataKeys: b.index.metadataKeys,
});

for (const [key, runA] of a.runs) {
  const runB = b.runs.get(key);
  if (!runB) { differences++; console.log('  ✗ 缺少对照运行：' + key); continue; }
  const fa = runA.fingerprint;
  const fb = runB.fingerprint;
  console.log('[' + key + ']');

  diff(key + ' · 运行参数', runA.run, runB.run);
  diff(key + ' · 命令数', runA.orders, runB.orders);
  diff(key + ' · 日期', fa.date, fb.date);
  diff(key + ' · 胜负', fa.winner, fb.winner);
  diff(key + ' · 停战', fa.ceasefire, fb.ceasefire);
  diff(key + ' · 城镇归属', fa.cityOwners, fb.cityOwners);
  diff(key + ' · 控制数', fa.ownedCount, fb.ownedCount);
  diff(key + ' · 部队', fa.units, fb.units);
  diff(key + ' · 经济', fa.economy, fb.economy);
  diff(key + ' · 战绩', fa.tally, fb.tally);
  diff(key + ' · 作战计划', fa.plans, fb.plans);
  diff(key + ' · 战况尾部', fa.logTail, fb.logTail);
  console.log('');
}

console.log('比对项 ' + checked + '，差异 ' + differences + '。');
if (differences === 0) {
  console.log('✓ 等价性通过：语义指纹完全一致。');
  process.exit(0);
}
console.log('✗ 等价性未通过。');
process.exit(1);
