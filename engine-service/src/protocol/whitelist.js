'use strict';

// 战图 · 命令白名单
//
// 引擎导出 84 个方法，按「能否撤销/回放」分三类：
//
//   COMMANDS   玩法动作，且在 timeline.js 的动作白名单内 → 可执行、可撤销、可回放
//   QUERIES    只读查询，或幂等的初始化方法 → 不改变战局，随时可调
//   UNTRACKED  会改变战局并消耗资源，但【不在】 timeline 动作白名单内
//
// UNTRACKED 是原代码的既有缺陷：这些操作执行后，
// 存档里的 timeline.commands 不会记录它们，因此「时间线分支」回放会丢失其后果。
// 为保持行为等价，这里不修改引擎，只把它们单独归类，让上层能显式提示风险。

const { Engine, Timeline } = require('../core');

// 幂等/派生：可以随时调用，不改变战局实质。
const IDEMPOTENT_READS = new Set([
  'prepare',            // 补齐派生字段，读档后调用
  'ensureCivilHoi',     // 惰性初始化 HOI 扩展字段，用作取值
  'updateBattlefieldWeather', // 由日期与地形派生天气
]);

// 只读查询与预览：绝不写状态。
const READONLY_QUERIES = new Set([
  'previewOrder', 'previewOrders', 'previewPlan', 'forecast', 'snapshot', 'stats',
  'activeUnits', 'supplyReading', 'unitArtilleryRangeKm', 'haversineKm',
  'ownedCityCount', 'evaluateDefectTier', 'validateSave',
]);

// 会话生命周期：由 host 直接驱动，不经外部 RPC。
// 注意 metadata 不是引擎方法（它是 api 上的静态属性），此处不纳入。
const LIFECYCLE = new Set(['createGame', 'step']);

// 已知会改状态但未纳入撤销/回放的方法：
// 原 BUG-01 的 9 个方法已全部纳入 timeline.js；保留此集合与 UNTRACKED 兜底检测，
// 一旦后续引擎新增修改状态方法却忘了更新 timeline.js，上层仍会显式标出 untracked: true。
const KNOWN_UNTRACKED = new Set([]);

// timeline.js 的 actions 集合没有导出，用同源规则探测：
// timeline.run() 要求 actions.has(name) && typeof engine[name] === 'function'，
// 且只有 result.ok 为真才写入 commands，因此「能重放」等价于在 actions 内。
function isTimelineAction(name) {
  const probeEngine = {
    snapshot: (s) => s,
    step: () => {},
    [name]: () => ({ ok: true }),
  };
  const state = { date: '2000-01-01' };
  try {
    const result = Timeline.apply({ origin: state, commands: [] }, probeEngine, null, state, name, []);
    return Boolean(result && result.ok);
  } catch {
    return false;
  }
}

const engineMethods = Object.keys(Engine).filter((k) => typeof Engine[k] === 'function' && k !== 'metadata');

const actionMethods = engineMethods.filter(
  (name) => !LIFECYCLE.has(name) && !READONLY_QUERIES.has(name) && !IDEMPOTENT_READS.has(name)
    && !KNOWN_UNTRACKED.has(name) && isTimelineAction(name),
);

const untrackedMethods = engineMethods.filter(
  (name) => !LIFECYCLE.has(name) && !READONLY_QUERIES.has(name) && !IDEMPOTENT_READS.has(name)
    && !actionMethods.includes(name),
);

const queryMethods = engineMethods.filter(
  (name) => READONLY_QUERIES.has(name) || IDEMPOTENT_READS.has(name),
);

const COMMANDS = new Set(actionMethods);
const QUERIES = new Set(queryMethods);
const UNTRACKED = new Set(untrackedMethods);

/** 外部可通过 /commands/{name} 触发的方法：动作 + 未跟踪 + 查询 */
const COMMANDABLE = new Set([...COMMANDS, ...UNTRACKED, ...QUERIES]);

module.exports = {
  COMMANDS,
  QUERIES,
  UNTRACKED,
  COMMANDABLE,
  LIFECYCLE,
  actionMethods,
  queryMethods,
  untrackedMethods,
  engineMethods,
  isTimelineAction,
};
