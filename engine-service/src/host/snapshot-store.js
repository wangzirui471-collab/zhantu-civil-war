'use strict';

// 战图 · 快照存储
//
// 取代浏览器里的 IndexedDB + localStorage 双写与 4.5 MB 配额降级重试逻辑。
// 服务端直接写文件：一条存档 = 一个 JSON 文件 + 一行清单。
//
// 原子写：先写 .tmp 再 rename，避免进程中断留下半个文件。

const crypto = require('node:crypto');
const fs = require('node:fs/promises');
const path = require('node:path');

class SnapshotStore {
  constructor({ rootDir }) {
    this.rootDir = path.resolve(rootDir);
    this.sessionsDir = path.join(this.rootDir, 'sessions');
    this.indexFile = path.join(this.rootDir, 'index.json');
    this.queue = Promise.resolve();
  }

  async ensure() {
    await fs.mkdir(this.sessionsDir, { recursive: true });
  }

  fileOf(sessionId, stamp) {
    const safe = String(sessionId).replace(/[^\w-]/g, '_');
    const nonce = crypto.randomBytes(3).toString('hex');
    return path.join(this.sessionsDir, `${safe}.${stamp}.${nonce}.json`);
  }

  async write(sessionId, raw, meta = {}) {
    await this.ensure();
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const file = this.fileOf(sessionId, stamp);
    const tmp = file + '.tmp';
    await fs.writeFile(tmp, raw, 'utf8');
    await fs.rename(tmp, file);
    await this.appendIndex({
      sessionId, file: path.relative(this.rootDir, file), bytes: Buffer.byteLength(raw), at: Date.now(), ...meta,
    });
    return file;
  }

  async writeSlot(sessionId, raw, meta = {}) {
    await this.ensure();
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const file = this.fileOf(sessionId, stamp);
    const tmp = file + '.tmp';
    const bytes = Buffer.byteLength(raw);
    await fs.writeFile(tmp, raw, 'utf8');
    await fs.rename(tmp, file);
    // 统一使用正斜杠存相对路径，便于跨平台持久化到数据库。
    const relative = path.relative(this.rootDir, file).split(path.sep).join('/');
    await this.appendIndex({ sessionId, file: relative, bytes, at: Date.now(), ...meta });
    return { file: relative, bytes };
  }

  appendIndex(entry) {
    // 串行化，避免并发写把清单写坏。
    const task = async () => {
      let list = [];
      try { list = JSON.parse(await fs.readFile(this.indexFile, 'utf8')); } catch { list = []; }
      if (!Array.isArray(list)) list = [];
      list.push(entry);
      const tmp = this.indexFile + '.tmp';
      await fs.writeFile(tmp, JSON.stringify(list, null, 1), 'utf8');
      await fs.rename(tmp, this.indexFile);
    };
    this.queue = this.queue.then(task, task);
    return this.queue;
  }

  async list() {
    try {
      const list = JSON.parse(await fs.readFile(this.indexFile, 'utf8'));
      return Array.isArray(list) ? list : [];
    } catch {
      return [];
    }
  }

  resolveSafe(relativeFile) {
    if (typeof relativeFile !== 'string' || !relativeFile.trim()) {
      throw new Error('存档文件路径不能为空。');
    }
    const absolute = path.resolve(this.rootDir, relativeFile);
    // 越界访问保护：清单里若出现 ../ 一律拒绝。
    if (!absolute.startsWith(this.rootDir + path.sep)) throw new Error('存档路径越界。');
    return absolute;
  }

  async read(relativeFile) {
    const absolute = this.resolveSafe(relativeFile);
    return fs.readFile(absolute, 'utf8');
  }

  async remove(relativeFile) {
    const absolute = this.resolveSafe(relativeFile);
    try {
      await fs.unlink(absolute);
      return true;
    } catch (error) {
      if (error && error.code === 'ENOENT') return false;
      throw error;
    }
  }
}

module.exports = { SnapshotStore };
