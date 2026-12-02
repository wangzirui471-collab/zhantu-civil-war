'use strict';

// 战图 · 只读投影
//
// 前端（CLI）不需要 446 KB 的完整 state。这里把 state 裁剪成
// 「够用但不搬运全部」的视图：摘要、部队分页、城镇分页、日志增量。
// 只读，绝不修改 state。

const SIDE_LABEL = { ccp: '共产党', roc: '国民党' };

function round(value) {
  const n = Number(value);
  return Number.isFinite(n) ? Math.round(n) : 0;
}

function summary(state, data) {
  const counts = { ccp: 0, roc: 0 };
  for (const city of data.cities) {
    const side = state.owners[city.id];
    if (side === 'ccp' || side === 'roc') counts[side]++;
  }
  const units = { ccp: 0, roc: 0 };
  const strength = { ccp: 0, roc: 0 };
  for (const unit of state.units) {
    if (unit.parent || unit.inactive || !(unit.strength > 0)) continue;
    if (unit.side !== 'ccp' && unit.side !== 'roc') continue;
    units[unit.side]++;
    strength[unit.side] += unit.strength;
  }
  const economy = {};
  for (const side of ['ccp', 'roc']) {
    economy[side] = {};
    for (const key of ['food', 'arms', 'manpower', 'treasury', 'industry']) {
      const value = state.economy?.[side]?.[key];
      if (value !== undefined) economy[side][key] = round(value);
    }
  }
  const sideLabels = {
    ccp: data?.sideMeta?.ccp?.short || data?.sideMeta?.ccp?.name || SIDE_LABEL.ccp,
    roc: data?.sideMeta?.roc?.short || data?.sideMeta?.roc?.name || SIDE_LABEL.roc,
  };
  return {
    id: state.id || null,
    date: state.date,
    player: state.player,
    playerLabel: data?.sideMeta?.[state.player]?.name || sideLabels[state.player] || state.player,
    sideLabels,
    scenarioId: state.scenarioId || null,
    scope: state.scope,
    area: state.area || null,
    historyMode: state.historyMode,
    goal: state.goal,
    difficulty: state.difficulty,
    winner: state.winner || null,
    ceasefire: Boolean(state.ceasefire),
    cities: counts,
    units,
    strength,
    economy,
    warSupport: state.warSupport ? { ...state.warSupport } : {},
    plans: (state.plans || []).length,
    logLength: (state.log || []).length,
  };
}

function unitView(unit) {
  return {
    id: unit.id,
    name: unit.name,
    side: unit.side,
    parent: unit.parent || null,
    city: unit.city,
    strength: round(unit.strength),
    maxStrength: round(unit.maxStrength ?? unit.strength),
    org: round(unit.org),
    morale: round(unit.morale),
    food: round(unit.food),
    ammo: round(unit.ammo),
    fuel: round(unit.fuel),
    medical: round(unit.medical),
    veteran: round(unit.veteran),
    leader: unit.leader || null,
    group: unit.group || null,
    delegated: Boolean(unit.delegated),
    inactive: Boolean(unit.inactive),
    order: unit.order ? { type: unit.order.type, target: unit.order.target || null } : null,
    support: unit.support ? { ...unit.support } : undefined,
  };
}

function paginate(list, { page = 0, size = 50 } = {}) {
  const rawPage = Number(page);
  const p = Number.isFinite(rawPage) ? Math.max(0, Math.floor(rawPage)) : 0;
  const rawSize = Number(size);
  const s = (Number.isFinite(rawSize) && rawSize > 0) ? Math.min(500, Math.max(1, Math.floor(rawSize))) : 50;
  const start = p * s;
  return {
    page: p, size: s, total: list.length,
    totalPages: Math.max(1, Math.ceil(list.length / s)),
    items: list.slice(start, start + s),
  };
}

function units(state, { side, city, page, size, includeChildren = false } = {}) {
  let list = state.units;
  if (!includeChildren) list = list.filter((u) => !u.parent);
  if (side) list = list.filter((u) => u.side === side);
  if (city) list = list.filter((u) => u.city === city);
  const sorted = [...list].sort((a, b) => {
    if (a.side !== b.side) return a.side < b.side ? -1 : 1;
    if (a.city !== b.city) return a.city < b.city ? -1 : 1;
    return (b.strength || 0) - (a.strength || 0);
  });
  return paginate(sorted.map(unitView), { page, size });
}

function cities(state, data, { side, region, page, size } = {}) {
  let list = data.cities;
  if (side) list = list.filter((c) => state.owners[c.id] === side);
  if (region) list = list.filter((c) => c.region === region);
  const mapped = list.map((city) => ({
    id: city.id,
    name: city.name,
    region: city.region,
    terrain: city.terrain,
    value: city.value,
    lon: city.lon,
    lat: city.lat,
    owner: state.owners[city.id] || null,
    fort: state.forts?.[city.id] ? Object.keys(state.forts[city.id]) : [],
  }));
  return paginate(mapped, { page, size });
}

function logs(state, { since = 0, limit = 100 } = {}) {
  const all = state.log || [];
  const rawSince = Number(since);
  const from = Number.isFinite(rawSince) ? Math.max(0, Math.floor(rawSince)) : 0;
  const rawLimit = Number(limit);
  const cap = (Number.isFinite(rawLimit) && rawLimit > 0) ? Math.min(1000, Math.max(1, Math.floor(rawLimit))) : 100;
  const slice = all.slice(from, from + cap);
  return {
    since: from,
    next: from + slice.length,
    total: all.length,
    items: slice.map((entry) => ({
      date: entry.date, type: entry.type, text: entry.text,
      city: entry.city || null, unitId: entry.unitId || null,
    })),
  };
}

function metadata(Engine, data) {
  const meta = Engine.metadata || {};
  const plain = {};
  for (const [key, value] of Object.entries(meta)) {
    // 只透出可序列化的静态表，跳过函数型 helper（它们由引擎自己调用）。
    if (typeof value === 'function') continue;
    plain[key] = value;
  }
  return {
    ...plain,
    scenarios: (data.scenarios || []).map((s) => ({
      id: s.id, title: s.title, date: s.date, area: s.area, focus: s.focus,
    })),
    counts: {
      cities: data.cities.length,
      links: (data.links || []).length,
      unitDefs: (data.units || []).length,
      scenarios: (data.scenarios || []).length,
      leaders: (data.leaders || []).length,
      groups: (data.groups || []).length,
      events: (data.events || []).length,
      battleLayers: (data.battleLayers || []).length,
      checkpoints: (data.historyCheckpoints || []).length,
    },
  };
}

// ── 静态目录投影 ──
// 这些数据不随战局变化，可按需分页拉取，避免一次性把 711 城 + 125 部队全传给客户端。

function scenarioCatalog(data) {
  return (data.scenarios || []).map((s) => ({
    id: s.id,
    title: s.title,
    date: s.date,
    area: s.area || null,
    focus: s.focus || null,
    summary: s.summary || '',
    source: s.source || null,
    defaultScope: s.defaultScope || null,
    defaultGoal: s.defaultGoal || null,
    supply: s.supply || null,
    air: s.air || null,
    overrides: s.overrides || null,
    provisionalForces: (s.provisionalForces || []).map((f) => ({
      id: f.id, name: f.name, side: f.side, city: f.city, strength: f.strength,
    })),
  }));
}

function cityCatalog(data, { region, terrain, page, size, search } = {}) {
  let list = data.cities || [];
  if (region) list = list.filter((c) => c.region === region);
  if (terrain) list = list.filter((c) => c.terrain === terrain);
  if (search) {
    const keyword = String(search).toLowerCase();
    list = list.filter((c) => c.name.toLowerCase().includes(keyword) || c.id.includes(keyword));
  }
  const mapped = list.map((city) => ({
    id: city.id,
    name: city.name,
    region: city.region,
    terrain: city.terrain,
    value: city.value,
    lon: city.lon,
    lat: city.lat,
    province: city.province || null,
    river: Boolean(city.river),
    detail: city.detail || null,
    source: city.source || null,
  }));
  return paginate(mapped, { page, size });
}

function unitCatalog(data, { side, group, area, page, size, search } = {}) {
  let list = data.units || [];
  if (side) list = list.filter((u) => u.side === side);
  if (group) list = list.filter((u) => u.group === group);
  if (area) list = list.filter((u) => u.area === area);
  if (search) {
    const keyword = String(search).toLowerCase();
    list = list.filter((u) => u.name.toLowerCase().includes(keyword) || u.id.includes(keyword));
  }
  const mapped = list.map((unit) => ({
    id: unit.id,
    name: unit.name,
    side: unit.side,
    city: unit.city,
    area: unit.area || null,
    strength: unit.strength,
    equipment: unit.equipment,
    leader: unit.leader || null,
    group: unit.group || null,
    from: unit.from || null,
    until: unit.until || null,
    source: unit.source || null,
    predecessors: unit.predecessors || null,
    divisions: unit.divisions || null,
  }));
  return paginate(mapped, { page, size });
}

function leaderCatalog(data, { side, page, size } = {}) {
  let list = data.leaders || [];
  if (side) list = list.filter((l) => l.side === side);
  const mapped = list.map((leader) => ({
    id: leader.id,
    name: leader.name,
    side: leader.side,
    role: leader.role || '',
    bio: leader.bio || '',
    source: leader.source || null,
    photo: leader.photo || null,
  }));
  return paginate(mapped, { page, size });
}

function groupCatalog(data, { side, region, page, size } = {}) {
  let list = data.groups || [];
  if (side) list = list.filter((g) => g.side === side);
  if (region) list = list.filter((g) => g.region === region);
  const mapped = list.map((group) => ({
    id: group.id,
    name: group.name,
    side: group.side,
    region: group.region || null,
    summary: group.summary || '',
    source: group.source || null,
  }));
  return paginate(mapped, { page, size });
}

function eventCatalog(data, { from, to, city, side, page, size } = {}) {
  let list = data.events || [];
  if (from) list = list.filter((e) => e.date >= from);
  if (to) list = list.filter((e) => e.date <= to);
  if (city) list = list.filter((e) => e.city === city);
  if (side) list = list.filter((e) => e.side === side);
  const mapped = list.map((event) => ({
    id: event.id,
    date: event.date,
    title: event.title,
    summary: event.summary || '',
    city: event.city || null,
    side: event.side || null,
    source: event.source || null,
  }));
  return paginate(mapped, { page, size });
}

function checkpointCatalog(data, { scenarioId, page, size } = {}) {
  let list = data.historyCheckpoints || [];
  if (scenarioId) list = list.filter((c) => c.scenarioId === scenarioId);
  const mapped = list.map((point) => ({
    id: point.id,
    scenarioId: point.scenarioId,
    city: point.city || null,
    date: point.date,
    title: point.title || '',
    summary: point.summary || '',
    source: point.source || null,
  }));
  return paginate(mapped, { page, size });
}

function planView(plan) {
  return {
    id: plan.id,
    name: plan.name,
    side: plan.side,
    units: [...(plan.units || [])],
    target: plan.target || null,
    mode: plan.mode || 'advance',
    status: plan.status || 'draft',
    delegated: Boolean(plan.delegated),
    stance: plan.stance || 'spearhead',
    line: [...(plan.line || [])],
    autoLine: Boolean(plan.autoLine),
    front: plan.front || null,
    created: plan.created || null,
    updated: plan.updated || null,
    executed: plan.executed || null,
  };
}

function plans(state) {
  return (state.plans || []).map(planView);
}

function planById(state, planId) {
  const plan = (state.plans || []).find((item) => item.id === planId);
  return plan ? planView(plan) : null;
}

module.exports = {
  summary, units, cities, logs, metadata, unitView, paginate, SIDE_LABEL,
  planView, plans, planById,
  scenarioCatalog, cityCatalog, unitCatalog, leaderCatalog, groupCatalog, eventCatalog, checkpointCatalog,
};
