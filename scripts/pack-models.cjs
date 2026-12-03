'use strict';
// 把 D:\play\国共\model-review 里的写实 .glb 打包成可直接被 legacy-web/index.html 引用的 models-3d.js
const fs = require('node:fs');
const path = require('node:path');

const SRC = process.env.MODEL_REVIEW_DIR || path.resolve(__dirname, '../../model-review');
const OUT = path.resolve(__dirname, '../legacy-web/models-3d.js');

const ASSETS = [
  'tank', 'light_tank', 'heavy_tank', 'amphibious_tank', 'armored_scout',
  'artillery', 'rocket', 'self_propelled_artillery', 'self_propelled_at', 'self_propelled_aa',
  'aircraft', 'warship', 'armored_train', 'mechanized', 'motorized',
];

const parts = [];
let total = 0;
for (const name of ASSETS) {
  const file = path.join(SRC, name + '.glb');
  const buf = fs.readFileSync(file);
  total += buf.length;
  parts.push('  ' + JSON.stringify(name) + ': ' + JSON.stringify(buf.toString('base64')));
  console.log(name.padEnd(26), String(Math.round(buf.length / 1024)).padStart(5) + ' KB');
}

const header = `/* 战图·统一战区 · 外部 3D 模型库
 * 本文件由 scripts/pack-models.cjs 从 model-review/*.glb 自动生成，请勿手改。
 * 直接内嵌 GLB 二进制（base64），双击 index.html 离线运行也能加载，无需服务器。
 * 来源模型：model-review（Blender 5.3.0 导出的写实高细节军械模型，已剔除展示底座）。
 * 资产：${ASSETS.join(' / ')}
 * 合计 ${Math.round(total / 1024)} KB
 */
globalThis.CivilWarModels3D = {
${parts.join(',\n')}
};
`;

fs.writeFileSync(OUT, header, 'utf8');
console.log('\n写入', OUT, Math.round(fs.statSync(OUT).size / 1024), 'KB');
