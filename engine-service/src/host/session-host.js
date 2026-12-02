'use strict';

// 战图 · 会话宿主
//
// 唯一真正持有战局状态的地方。每个会话 = {data, state, timeline}，
// state 体积 314–446 KB，因此必须常驻内存，不能每次请求来回搬运。
//
// 会话空闲超时后先落快照再逐出，保证内存不无限增长。

const crypto = require('node:crypto');
const {
  COMMANDABLE, COMMANDS, UNTRACKED, QUERIES, LIFECYCLE,
} = require('../protocol/whitelist');

class SessionError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'SessionError';
    this.code = code;
  }
}

class SessionHost {
  constructor({ Engine, Timeline, dataForEra, snapshotStore, idleEvictMs = 30 * 60 * 1000 }) {
    this.Engine = Engine;
    this.Timeline = Timeline;
    this.dataForEra = dataForEra;
    this.snapshotStore = snapshotStore;
    this.idleEvictMs = idleEvictMs;
    this.sessions = new Map();
    this.timer = null;
  }

  start() {
    if (this.timer) return;
    const tick = Math.max(60_000, Math.floor(this.idleEvictMs / 4));
    this.timer = setInterval(() => { this.evictIdle().catch(() => {}); }, tick);
    if (this.timer.unref) this.timer.unref();
  }

  stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  get(id) {
    const session = this.sessions.get(id);
    if (!session) throw new SessionError('SESSION_NOT_FOUND', '会话不存在或已过期：' + id);
    session.touchedAt = Date.now();
    return session;
  }

  create(options = {}) {
    const era = options.era || 'civil';
    const data = this.dataForEra(era);
    const state = this.Engine.createGame(data, {
      scenarioId: options.scenarioId,
      date: options.date,
      side: options.side,
      difficulty: options.difficulty,
      historyMode: options.historyMode,
      goal: options.goal,
      scope: options.scope,
      area: options.area,
      prepDays: options.prepDays,
      sandboxEndless: options.sandboxEndless,
    });
    const timeline = this.Timeline.create(state, this.Engine);
    const id = crypto.randomUUID();
    const session = {
      id, era, data, state, timeline,
      createdAt: Date.now(),
      touchedAt: Date.now(),
    };
    this.sessions.set(id, session);
    return session;
  }

  step(id, days = 1) {
    const session = this.get(id);
    const before = session.state.log.length;
    this.Engine.step(session.data, session.state, days);
    session.touchedAt = Date.now();
    return {
      date: session.state.date,
      winner: session.state.winner || null,
      ceasefire: Boolean(session.state.ceasefire),
      newLogs: session.state.log.slice(before),
      logLength: session.state.log.length,
    };
  }

  // 玩法动作统一入口：经 Timeline.apply 记录，保证可撤销/回放。
  command(id, name, args = []) {
    const session = this.get(id);
    if (LIFECYCLE.has(name)) throw new SessionError('PARAM_INVALID', '生命周期方法请使用专用接口：' + name);
    if (!COMMANDABLE.has(name)) {
      throw new SessionError('PARAM_INVALID', '不支持的指令：' + name);
    }
    const { Engine, Timeline } = this;
    const { data, state, timeline } = session;
    const positional = Array.isArray(args) ? args : [args];

    // 只读与未跟踪方法直接转发，不进时间线。
    if (!COMMANDS.has(name)) {
      const fn = Engine[name];
      let result;
      try {
        // 只读方法多数不接收 (data, state) 前缀，按引擎实际签名探测。
        result = this.invokeQuery(name, data, state, positional);
      } catch (error) {
        throw new SessionError('ENGINE_REJECTED', error?.message || String(error));
      }
      session.touchedAt = Date.now();
      return { ok: true, tracked: false, untracked: UNTRACKED.has(name), result };
    }

    let result;
    try {
      result = Timeline.apply(timeline, Engine, data, state, name, positional);
    } catch (error) {
      throw new SessionError('ENGINE_REJECTED', error?.message || String(error));
    }
    session.touchedAt = Date.now();
    if (result && result.ok === false) {
      throw new SessionError('ENGINE_REJECTED', result.error || '指令被拒绝。');
    }
    return { ok: true, tracked: true, untracked: false, result };
  }

  // 只读方法签名不统一：有的 (state)，有的 (data, state)，有的 (data, state, ...args)。
  // 逐个探测而不是猜，避免把 data 当 state 传进去。
  invokeQuery(name, data, state, args) {
    const fn = this.Engine[name];
    if (name === 'validateSave') return fn(data, args[0], this.Timeline);
    const attempts = [
      () => fn(data, state, ...args),
      () => fn(state, ...args),
      () => fn(...args),
    ];
    let lastError;
    for (const attempt of attempts) {
      try {
        return attempt();
      } catch (error) {
        lastError = error;
      }
    }
    throw lastError;
  }

  preview(id, unitId) {
    const { data, state } = this.get(id);
    if (!state.units.some((u) => u.id === unitId)) {
      throw new SessionError('NOT_FOUND', '找不到该部队：' + unitId);
    }
    return this.Engine.previewOrders(data, state, unitId);
  }

  orderPreview(id, unitId, type, target) {
    const { data, state } = this.get(id);
    return this.Engine.previewOrder(data, state, unitId, type, target);
  }

  order(id, { unitId, type, target }) {
    const session = this.get(id);
    const { data, state, timeline } = session;
    const result = this.Timeline.apply(timeline, this.Engine, data, state, 'order', [unitId, type, target]);
    session.touchedAt = Date.now();
    if (result && result.ok === false) throw new SessionError('ENGINE_REJECTED', result.error || '命令被拒绝。');
    return result;
  }

  ensurePlanExists(session, planId) {
    const exists = (session.state.plans || []).some((p) => p.id === planId);
    if (!exists) throw new SessionError('NOT_FOUND', '找不到该作战计划：' + planId);
  }

  applyPlanCommand(id, name, args, planId = null) {
    const session = this.get(id);
    if (planId !== null) this.ensurePlanExists(session, planId);
    const result = this.Timeline.apply(session.timeline, this.Engine, session.data, session.state, name, args);
    session.touchedAt = Date.now();
    if (result && result.ok === false) throw new SessionError('ENGINE_REJECTED', result.error || '计划操作被拒绝。');
    return result;
  }

  createPlan(id, config = {}) {
    return this.applyPlanCommand(id, 'createPlan', [config]);
  }

  updatePlan(id, planId, patch = {}) {
    return this.applyPlanCommand(id, 'updatePlan', [planId, patch], planId);
  }

  previewPlan(id, planId) {
    const session = this.get(id);
    this.ensurePlanExists(session, planId);
    return this.Engine.previewPlan(session.data, session.state, planId);
  }

  executePlan(id, planId) {
    return this.applyPlanCommand(id, 'executePlan', [planId], planId);
  }

  pausePlan(id, planId) {
    return this.applyPlanCommand(id, 'pausePlan', [planId], planId);
  }

  delegatePlan(id, planId, delegated = true) {
    return this.applyPlanCommand(id, 'delegatePlan', [planId, Boolean(delegated)], planId);
  }

  removePlan(id, planId) {
    return this.applyPlanCommand(id, 'removePlan', [planId], planId);
  }

  serialize(id) {
    const session = this.get(id);
    return this.Timeline.serialize(session.state, session.timeline);
  }

  export(id) {
    return this.serialize(id);
  }

  validateSessionId(id) {
    if (typeof id !== 'string' || !/^[A-Za-z0-9_-]{1,64}$/.test(id) || id === 'import' || id === 'load') {
      throw new SessionError('PARAM_INVALID', '会话编号格式无效或使用了系统保留字：' + id);
    }
  }

  import(era, raw, targetId = null, options = {}) {
    if (targetId !== null && targetId !== undefined) {
      this.validateSessionId(targetId);
      if (!options.allowOverwrite && this.sessions.has(targetId)) {
        throw new SessionError('PARAM_INVALID', '目标会话编号已存在，不允许直接覆盖活跃战局：' + targetId);
      }
    }
    const resolvedEra = era || 'civil';
    const data = this.dataForEra(resolvedEra);
    let parsed;
    try {
      parsed = this.Timeline.parse(raw);
      if (typeof this.Engine.validateSave === 'function') {
        parsed = this.Engine.validateSave(data, parsed);
      } else {
        this.Engine.prepare(data, parsed.state);
        this.Engine.prepare(data, parsed.timeline.origin);
      }
    } catch (error) {
      throw new SessionError('PARAM_INVALID', error?.message || '存档格式不正确。');
    }
    const id = targetId || crypto.randomUUID();
    this.sessions.set(id, {
      id, era: resolvedEra, data,
      state: parsed.state, timeline: parsed.timeline,
      createdAt: Date.now(), touchedAt: Date.now(),
    });
    return id;
  }

  async saveSlot(id, slotName = '') {
    if (!this.snapshotStore) throw new SessionError('INTERNAL', '未配置快照存储目录。');
    const session = this.get(id);
    const raw = this.serialize(id);
    const meta = this.metaOf(session);
    const { file, bytes } = await this.snapshotStore.writeSlot(id, raw, { ...meta, slotName });
    return {
      file,
      bytes,
      era: session.era,
      date: meta.date,
      player: meta.side,
      ownedCities: meta.cities,
      unitCount: meta.units,
    };
  }

  async loadSnapshot(era, relativeFile, targetId = null) {
    if (!this.snapshotStore) throw new SessionError('INTERNAL', '未配置快照存储目录。');
    let raw;
    try {
      raw = await this.snapshotStore.read(relativeFile);
    } catch (error) {
      if (error && error.code === 'ENOENT') {
        throw new SessionError('NOT_FOUND', '存档快照文件不存在：' + relativeFile);
      }
      throw new SessionError('PARAM_INVALID', error?.message || '读取快照失败。');
    }
    const id = this.import(era, raw, targetId, { allowOverwrite: true });
    return this.get(id);
  }

  async deleteSnapshot(relativeFile) {
    if (!this.snapshotStore) throw new SessionError('INTERNAL', '未配置快照存储目录。');
    try {
      return await this.snapshotStore.remove(relativeFile);
    } catch (error) {
      throw new SessionError('PARAM_INVALID', error?.message || '删除快照失败。');
    }
  }

  destroy(id) {
    return this.sessions.delete(id);
  }

  list() {
    return [...this.sessions.values()].map((s) => ({
      id: s.id, era: s.era, date: s.state.date,
      player: s.state.player, scenarioId: s.state.scenarioId,
      createdAt: s.createdAt, touchedAt: s.touchedAt,
    }));
  }

  async snapshot(id) {
    const session = this.get(id);
    const raw = this.serialize(id);
    if (this.snapshotStore) await this.snapshotStore.write(id, raw, this.metaOf(session));
    return raw;
  }

  metaOf(session) {
    const { state, data } = session;
    let owned = 0;
    for (const city of data.cities) if (state.owners[city.id] === state.player) owned++;
    return {
      date: state.date,
      side: state.player,
      scenarioId: state.scenarioId || '',
      cities: owned,
      units: state.units.filter((u) => u.side === state.player && !u.parent && u.strength > 0).length,
    };
  }

  async evictIdle() {
    const now = Date.now();
    const expired = [...this.sessions.values()].filter((s) => now - s.touchedAt > this.idleEvictMs);
    let evicted = 0;
    for (const session of expired) {
      try {
        if (this.snapshotStore) await this.snapshot(session.id);
      } catch { /* 快照失败也要逐出，避免内存泄漏 */ }
      this.sessions.delete(session.id);
      evicted++;
    }
    return evicted;
  }

  stats() {
    let bytes = 0;
    for (const session of this.sessions.values()) {
      bytes += session.data.cities.length * 8 + session.state.units.length * 512;
    }
    return { sessions: this.sessions.size, approxBytes: bytes, idleEvictMs: this.idleEvictMs };
  }
}

module.exports = { SessionHost, SessionError };
