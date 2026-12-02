'use strict';

// 战图 · 引擎服务
//
// 唯一的 HTTP 门面。监听 127.0.0.1:0（随机端口），启动后向 stdout 打印
// ENGINE_READY {"port":NNNN}，供 Java 侧握手发现端口，避免端口冲突与猜测。
//
// 端点：
//   GET  /health
//   GET  /stats
//   POST /sessions                     建局
//   GET  /sessions                     列会话
//   DEL  /sessions/:id                 释放
//   GET  /sessions/:id/summary         摘要 VO
//   POST /sessions/:id/step            推进
//   GET  /sessions/:id/units           部队分页
//   GET  /sessions/:id/cities          城镇分页
//   GET  /sessions/:id/logs            日志增量
//   POST /sessions/:id/commands/:name  玩法动作 / 查询 / 未跟踪方法
//   GET  /sessions/:id/orders/preview/:unitId
//   POST /sessions/:id/orders/preview  单命令预览
//   POST /sessions/:id/orders          下令
//   GET  /sessions/:id/export          导出存档
//   POST /sessions/:id/snapshot        落快照
//   POST /sessions/import              导入存档
//   GET  /catalog/metadata             目录元数据
//   GET  /catalog/eras                 可用时代

const http = require('node:http');
const { SessionHost, SessionError } = require('./host/session-host');
const { SnapshotStore } = require('./host/snapshot-store');
const core = require('./core');
const projection = require('./view/projection');
const { COMMANDS, UNTRACKED } = require('./protocol/whitelist');

const MAX_BODY = 64 * 1024 * 1024; // 存档导入可能到几十 MB

function send(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

function ok(res, data) {
  send(res, 200, { ok: true, data });
}

function fail(res, status, code, message) {
  send(res, status, { ok: false, code, error: message });
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY) { reject(new SessionError('PARAM_INVALID', '请求体过大。')); req.destroy(); return; }
      chunks.push(chunk);
    });
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8');
      if (!raw) return resolve({});
      try { resolve(JSON.parse(raw)); } catch { reject(new SessionError('PARAM_INVALID', '请求体不是合法 JSON。')); }
    });
    req.on('error', reject);
  });
}

function resolveEra(rawEra) {
  const era = rawEra || 'civil';
  if (!core.ERAS.includes(era)) {
    throw new SessionError('PARAM_INVALID', '未知时代：' + rawEra);
  }
  return era;
}

function isValidIsoDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const ts = Date.parse(value + 'T00:00:00Z');
  return Number.isFinite(ts) && new Date(ts).toISOString().slice(0, 10) === value;
}

function validateCreateOptions(body, data) {
  if (body.scenarioId !== undefined && body.scenarioId !== null && body.scenarioId !== '') {
    const exists = (data.scenarios || []).some((s) => s.id === body.scenarioId);
    if (!exists) throw new SessionError('PARAM_INVALID', '未知剧本：' + body.scenarioId);
  }
  if (body.side !== undefined && body.side !== null && !['ccp', 'roc'].includes(body.side)) {
    throw new SessionError('PARAM_INVALID', '阵营只能是 ccp 或 roc。');
  }
  if (body.difficulty !== undefined && body.difficulty !== null && !['normal', 'hard', 'devil'].includes(body.difficulty)) {
    throw new SessionError('PARAM_INVALID', '难度只能是 normal、hard 或 devil。');
  }
  if (body.historyMode !== undefined && body.historyMode !== null && !['historical', 'dynamic'].includes(body.historyMode)) {
    throw new SessionError('PARAM_INVALID', '历史模式只能是 historical 或 dynamic。');
  }
  if (body.goal !== undefined && body.goal !== null && !['mainland', 'all'].includes(body.goal)) {
    throw new SessionError('PARAM_INVALID', '目标只能是 mainland 或 all。');
  }
  if (body.scope !== undefined && body.scope !== null && !['national', 'theater'].includes(body.scope)) {
    throw new SessionError('PARAM_INVALID', '指挥范围只能是 national 或 theater。');
  }
  if (body.prepDays !== undefined && body.prepDays !== null) {
    if (typeof body.prepDays !== 'number' || !Number.isInteger(body.prepDays) || body.prepDays < 0 || body.prepDays > 730) {
      throw new SessionError('PARAM_INVALID', '筹备天数必须为 0 到 730 之间的整数。');
    }
  }
  if (body.date !== undefined && body.date !== null && !isValidIsoDate(body.date)) {
    throw new SessionError('PARAM_INVALID', '开局日期格式不合法：' + body.date);
  }
}

function query(url) {
  const out = {};
  for (const [key, value] of url.searchParams) out[key] = value;
  return out;
}

function createService(options = {}) {
  const snapshotStore = options.dataDir ? new SnapshotStore({ rootDir: options.dataDir }) : null;
  const host = new SessionHost({
    Engine: core.Engine,
    Timeline: core.Timeline,
    dataForEra: core.dataForEra,
    snapshotStore,
    idleEvictMs: options.idleEvictMs,
  });
  host.start();

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1');
    const parts = url.pathname.split('/').filter(Boolean);
    const method = req.method || 'GET';

    try {
      // GET /health
      if (method === 'GET' && parts[0] === 'health') return ok(res, { healthy: true });

      // GET /stats
      if (method === 'GET' && parts[0] === 'stats') return ok(res, host.stats());

      // 目录
      if (parts[0] === 'catalog') {
        const q = query(url);
        if (parts[1] === 'eras' && method === 'GET') return ok(res, core.ERAS);
        const era = resolveEra(q.era);
        if (parts[1] === 'metadata' && method === 'GET') {
          return ok(res, projection.metadata(core.Engine, core.dataForEra(era)));
        }
        if (parts[1] === 'scenarios' && method === 'GET') {
          return ok(res, projection.scenarioCatalog(core.dataForEra(era)));
        }
        if (parts[1] === 'cities' && method === 'GET') {
          return ok(res, projection.cityCatalog(core.dataForEra(era), {
            region: q.region, terrain: q.terrain, search: q.search,
            page: q.page, size: q.size,
          }));
        }
        if (parts[1] === 'units' && method === 'GET') {
          return ok(res, projection.unitCatalog(core.dataForEra(era), {
            side: q.side, group: q.group, area: q.area, search: q.search,
            page: q.page, size: q.size,
          }));
        }
        if (parts[1] === 'leaders' && method === 'GET') {
          return ok(res, projection.leaderCatalog(core.dataForEra(era), {
            side: q.side, page: q.page, size: q.size,
          }));
        }
        if (parts[1] === 'groups' && method === 'GET') {
          return ok(res, projection.groupCatalog(core.dataForEra(era), {
            side: q.side, region: q.region, page: q.page, size: q.size,
          }));
        }
        if (parts[1] === 'events' && method === 'GET') {
          return ok(res, projection.eventCatalog(core.dataForEra(era), {
            from: q.from, to: q.to, city: q.city, side: q.side,
            page: q.page, size: q.size,
          }));
        }
        if (parts[1] === 'checkpoints' && method === 'GET') {
          return ok(res, projection.checkpointCatalog(core.dataForEra(era), {
            scenarioId: q.scenarioId, page: q.page, size: q.size,
          }));
        }
        return fail(res, 404, 'NOT_FOUND', '未知目录端点。');
      }

      // DELETE /snapshots
      if (parts[0] === 'snapshots' && parts.length === 1 && method === 'DELETE') {
        const q = query(url);
        const file = q.file || (await readBody(req)).file;
        const removed = await host.deleteSnapshot(file);
        return ok(res, { removed });
      }

      if (parts[0] !== 'sessions') return fail(res, 404, 'NOT_FOUND', '未知端点：' + url.pathname);

      // POST /sessions
      if (parts.length === 1 && method === 'POST') {
        const body = await readBody(req);
        const era = resolveEra(body.era);
        validateCreateOptions(body, core.dataForEra(era));
        const session = host.create({ ...body, era });
        return ok(res, { id: session.id, era: session.era, summary: projection.summary(session.state, session.data) });
      }

      // GET /sessions
      if (parts.length === 1 && method === 'GET') return ok(res, host.list());

      // POST /sessions/import
      if (parts.length === 2 && parts[1] === 'import' && method === 'POST') {
        const body = await readBody(req);
        const era = resolveEra(body.era);
        if (typeof body.raw !== 'string') return fail(res, 400, 'PARAM_INVALID', '缺少 raw 存档字符串。');
        const id = host.import(era, body.raw, body.sessionId || null);
        const session = host.get(id);
        return ok(res, { id, era: session.era, summary: projection.summary(session.state, session.data) });
      }

      // POST /sessions/load
      if (parts.length === 2 && parts[1] === 'load' && method === 'POST') {
        const body = await readBody(req);
        const era = resolveEra(body.era);
        if (typeof body.file !== 'string' || !body.file.trim()) {
          return fail(res, 400, 'PARAM_INVALID', '缺少 file 快照路径。');
        }
        const session = await host.loadSnapshot(era, body.file, body.sessionId || null);
        return ok(res, { id: session.id, era: session.era, summary: projection.summary(session.state, session.data) });
      }

      const id = parts[1];
      if (!id) return fail(res, 404, 'NOT_FOUND', '缺少会话 ID。');
      const tail = parts.slice(2);
      const q = query(url);

      if (tail.length === 0) {
        if (method === 'DELETE') return ok(res, { removed: host.destroy(id) });
        if (method === 'GET') {
          const session = host.get(id);
          return ok(res, projection.summary(session.state, session.data));
        }
      }

      if (tail[0] === 'summary' && method === 'GET') {
        const session = host.get(id);
        return ok(res, projection.summary(session.state, session.data));
      }

      if (tail[0] === 'step' && method === 'POST') {
        const body = await readBody(req);
        const days = body.days === undefined ? 1 : body.days;
        if (typeof days !== 'number' || !Number.isInteger(days) || days < 1 || days > 3650) {
          return fail(res, 400, 'PARAM_INVALID', '推进天数必须为 1 到 3650 之间的整数。');
        }
        return ok(res, host.step(id, days));
      }

      if (tail[0] === 'units' && method === 'GET') {
        const session = host.get(id);
        return ok(res, projection.units(session.state, {
          side: q.side, city: q.city, page: q.page, size: q.size,
          includeChildren: q.includeChildren === 'true',
        }));
      }

      if (tail[0] === 'cities' && method === 'GET') {
        const session = host.get(id);
        return ok(res, projection.cities(session.state, session.data, {
          side: q.side, region: q.region, page: q.page, size: q.size,
        }));
      }

      if (tail[0] === 'logs' && method === 'GET') {
        const session = host.get(id);
        return ok(res, projection.logs(session.state, { since: q.since, limit: q.limit }));
      }

      if (tail[0] === 'export' && method === 'GET') {
        const raw = host.export(id);
        const safeId = String(id).replace(/[^A-Za-z0-9_-]/g, '_');
        res.writeHead(200, {
          'Content-Type': 'application/json; charset=utf-8',
          'Content-Disposition': 'attachment; filename="zhantu-' + safeId + '.json"',
        });
        return res.end(raw);
      }

      if (tail[0] === 'snapshot' && method === 'POST') {
        const raw = await host.snapshot(id);
        return ok(res, { bytes: Buffer.byteLength(raw) });
      }

      if (tail[0] === 'save-slot' && method === 'POST') {
        const body = await readBody(req);
        return ok(res, await host.saveSlot(id, body.slotName || ''));
      }

      if (tail[0] === 'plans') {
        if (tail.length === 1 && method === 'GET') {
          const session = host.get(id);
          return ok(res, projection.plans(session.state));
        }
        if (tail.length === 1 && method === 'POST') {
          const body = await readBody(req);
          const result = host.createPlan(id, body);
          return ok(res, projection.planView(result.plan));
        }
        let planId;
        try {
          planId = decodeURIComponent(tail[1] || '');
        } catch {
          return fail(res, 400, 'PARAM_INVALID', '作战计划编号编码无效。');
        }
        if (tail.length === 2 && method === 'GET') {
          const session = host.get(id);
          const found = projection.planById(session.state, planId);
          if (!found) return fail(res, 404, 'NOT_FOUND', '找不到该作战计划：' + planId);
          return ok(res, found);
        }
        if (tail.length === 2 && method === 'PUT') {
          const body = await readBody(req);
          const result = host.updatePlan(id, planId, body);
          return ok(res, projection.planView(result.plan));
        }
        if (tail.length === 2 && method === 'DELETE') {
          return ok(res, host.removePlan(id, planId));
        }
        if (tail.length === 3 && tail[2] === 'preview' && method === 'GET') {
          return ok(res, host.previewPlan(id, planId));
        }
        if (tail.length === 3 && tail[2] === 'execute' && method === 'POST') {
          return ok(res, host.executePlan(id, planId));
        }
        if (tail.length === 3 && tail[2] === 'pause' && method === 'POST') {
          return ok(res, host.pausePlan(id, planId));
        }
        if (tail.length === 3 && tail[2] === 'delegate' && method === 'POST') {
          const body = await readBody(req);
          return ok(res, host.delegatePlan(id, planId, body.delegated ?? true));
        }
      }

      if (tail[0] === 'commands' && tail[1] && method === 'POST') {
        const body = await readBody(req);
        const name = tail[1];
        const result = host.command(id, name, body.args ?? []);
        return ok(res, { ...result, tracked: COMMANDS.has(name), untracked: UNTRACKED.has(name) });
      }

      if (tail[0] === 'orders' && tail[1] === 'preview' && tail[2] && method === 'GET') {
        return ok(res, host.preview(id, tail[2]));
      }

      if (tail[0] === 'orders' && tail[1] === 'preview' && method === 'POST') {
        const body = await readBody(req);
        return ok(res, host.orderPreview(id, body.unitId, body.type, body.target));
      }

      if (tail[0] === 'orders' && tail.length === 1 && method === 'POST') {
        const body = await readBody(req);
        return ok(res, host.order(id, body));
      }

      return fail(res, 404, 'NOT_FOUND', '未知端点：' + url.pathname);
    } catch (error) {
      if (error instanceof SessionError) {
        const status = error.code === 'INTERNAL'
          ? 500
          : (error.code === 'SESSION_NOT_FOUND' || error.code === 'NOT_FOUND') ? 404 : 400;
        return fail(res, status, error.code, error.message);
      }
      return fail(res, 500, 'INTERNAL', error?.message || String(error));
    }
  });

  return { server, host, snapshotStore };
}

function start() {
  const dataDir = process.env.ZHANTU_DATA_DIR || require('node:path').resolve(__dirname, '../../data');
  const idleMinutes = Number(process.env.ZHANTU_IDLE_EVICT_MINUTES) || 30;
  const { server, host } = createService({ dataDir, idleEvictMs: idleMinutes * 60 * 1000 });

  server.listen(0, '127.0.0.1', () => {
    const { port } = server.address();
    // Java 侧读取这一行完成握手；保持单行、固定前缀。
    process.stdout.write('ENGINE_READY ' + JSON.stringify({ port }) + '\n');
  });

  let closing = false;
  const shutdown = () => {
    if (closing) return;
    closing = true;
    host.stop();
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 3000).unref();
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
  process.stdin.on('end', shutdown);

  return { server, host };
}

if (require.main === module) start();

module.exports = { createService, start };
