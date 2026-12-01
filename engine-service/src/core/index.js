'use strict';

// 战图 · 引擎核心装载器
//
// 这些文件是原项目根目录下的同名脚本，逐行迁入、逻辑未改。
// 它们原先依赖 <script> 的加载顺序向 globalThis 挂载单例，
// 这里用显式 require 顺序复现同一语义，并按名称收进命名空间，
// 让上层不必再读 globalThis。

require('./engine');
require('./timeline');
require('./save-store');
require('../data/civil');
require('../data/ww2');
require('../data/korea');
// world-cities-ext 会读取 globalThis.WW2Data，必须排在 ww2 之后。
require('../data/world-cities-ext');
require('../data/world');
require('../data/adapters');
require('../data/portraits');

const g = globalThis;

const core = {
  Engine: g.CivilWarEngine,
  Timeline: g.CivilWarTimeline,
  SaveStore: g.CivilWarSaveStore,
  Data: g.CivilWarData,
  WW2Data: g.WW2Data,
  KoreanWarData: g.KoreanWarData,
  World: g.CivilWarWorld,
  UnifiedTheaters: g.UnifiedTheaters,
  Portraits: g.CivilWarPortraits,
  applyWorldCitiesExt: g.applyWorldCitiesExt,
};

for (const [name, value] of Object.entries(core)) {
  if (!value) throw new Error('引擎核心装载失败：缺少 ' + name);
}

// 四个时代共用一套引擎，区别只在喂给它的数据集。
const eraCache = new Map();

function dataForEra(era) {
  const key = era || 'civil';
  if (eraCache.has(key)) return eraCache.get(key);
  let data;
  switch (key) {
    case 'civil':
      data = core.Data;
      break;
    case 'ww2':
      data = core.UnifiedTheaters.buildWW2CivilData(core.WW2Data, core.World);
      break;
    case 'korea':
      data = core.UnifiedTheaters.buildKoreanWarCivilData(core.KoreanWarData, core.World);
      break;
    case 'grand':
      data = core.UnifiedTheaters.buildGrandWorldData(core.WW2Data, core.KoreanWarData, core.World);
      break;
    default:
      throw new Error('未知时代：' + era);
  }
  eraCache.set(key, data);
  return data;
}

const ERAS = ['civil', 'ww2', 'korea', 'grand'];

module.exports = { ...core, dataForEra, ERAS };
