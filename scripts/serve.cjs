#!/usr/bin/env node
'use strict';

// 战图 · 国共内战 · 静态服务器
// 用法：node scripts/serve.cjs [端口]
// 只读取游戏目录内的文件，不依赖任何第三方包，可在任意装有 Node.js 的电脑上运行。

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');

const root = path.resolve(__dirname, '..');
const port = Number(process.argv[2]) || 8099;
const host = process.env.HOST || '0.0.0.0';

const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.map': 'application/json; charset=utf-8',
};

function isAllowedRelative(rel) {
  if (rel === 'index.html' || rel === 'favicon.ico') return true;
  if (rel.startsWith('legacy-web/') || rel.startsWith('assets/') || rel.startsWith('portraits/')) return true;
  if (rel.startsWith('engine-service/src/') && rel.endsWith('.js')) return true;
  return false;
}

function resolve(urlPath) {
  let decoded;
  try {
    decoded = decodeURIComponent(String(urlPath || '/').split('?')[0]);
  } catch {
    return { error: 400, message: '路径无效' };
  }
  if (decoded.includes('\0')) return { error: 400, message: '路径无效' };
  decoded = decoded.replace(/\\/g, '/');
  if (decoded === '/' || decoded === '') decoded = '/index.html';
  else if (decoded.endsWith('/')) decoded = decoded + 'index.html';

  const target = path.resolve(root, '.' + (decoded.startsWith('/') ? decoded : '/' + decoded));
  if (!target.startsWith(root + path.sep) && target !== root) {
    return { error: 400, message: '路径无效' };
  }
  const rel = path.relative(root, target).split(path.sep).join('/');
  if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) {
    return { error: 400, message: '路径无效' };
  }
  const segs = rel.split('/').filter(Boolean);
  if (segs.some((seg) => seg.startsWith('.'))) {
    return { error: 403, message: '禁止访问该路径' };
  }
  if (!isAllowedRelative(rel)) {
    return { error: 403, message: '禁止访问该路径' };
  }
  return { file: target, rel };
}

function sendFile(response, request, file) {
  try {
    fs.stat(file, (error, stat) => {
      if (!error && stat.isDirectory()) {
        const subIndex = path.join(file, 'index.html');
        const subRel = path.relative(root, subIndex).split(path.sep).join('/');
        if (isAllowedRelative(subRel)) {
          sendFile(response, request, subIndex);
          return;
        }
      }
      if (error || !stat.isFile()) {
        response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        response.end('未找到该文件：' + request.url);
        return;
      }
      const type = types[path.extname(file).toLowerCase()] || 'application/octet-stream';
      const baseHeaders = {
        'Content-Type': type,
        'Accept-Ranges': 'bytes',
        'Cache-Control': type.startsWith('text/html') ? 'no-cache' : 'public, max-age=3600',
        'X-Content-Type-Options': 'nosniff',
      };
      const rangeHeader = request.headers.range;
      if (rangeHeader) {
        const match = /^bytes=(\d*)-(\d*)$/.exec(String(rangeHeader).trim());
        if (!match || stat.size === 0 || (!match[1] && !match[2])) {
          response.writeHead(416, { 'Content-Range': 'bytes */' + stat.size });
          response.end();
          return;
        }
        let start = match[1] ? Number(match[1]) : 0;
        let end = match[2] ? Number(match[2]) : stat.size - 1;
        if (!match[1] && match[2]) {
          start = Math.max(0, stat.size - Number(match[2]));
          end = stat.size - 1;
        }
        if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || start > end || end >= stat.size) {
          response.writeHead(416, { 'Content-Range': 'bytes */' + stat.size });
          response.end();
          return;
        }
        response.writeHead(206, {
          ...baseHeaders,
          'Content-Range': 'bytes ' + start + '-' + end + '/' + stat.size,
          'Content-Length': end - start + 1,
        });
        if (request.method === 'HEAD') {
          response.end();
          return;
        }
        fs.createReadStream(file, { start, end }).on('error', () => response.destroy()).pipe(response);
        return;
      }
      response.writeHead(200, {
        ...baseHeaders,
        'Content-Length': stat.size,
      });
      if (request.method === 'HEAD') {
        response.end();
        return;
      }
      fs.createReadStream(file).on('error', () => response.destroy()).pipe(response);
    });
  } catch {
    if (!response.headersSent) {
      response.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
      response.end('路径无效');
    }
  }
}

const server = http.createServer((request, response) => {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    response.writeHead(405, { Allow: 'GET, HEAD' });
    response.end('Method Not Allowed');
    return;
  }
  const resolved = resolve(request.url || '/');
  if (resolved.error) {
    response.writeHead(resolved.error, { 'Content-Type': 'text/plain; charset=utf-8' });
    response.end(resolved.message);
    return;
  }
  sendFile(response, request, resolved.file);
});

server.listen(port, host, () => {
  const addresses = ['http://localhost:' + port];
  for (const list of Object.values(os.networkInterfaces())) {
    for (const item of list || []) {
      if (item.family === 'IPv4' && !item.internal) addresses.push('http://' + item.address + ':' + port);
    }
  }
  console.log('战图 · 国共内战 已启动');
  console.log('游戏目录：' + root);
  console.log('本机访问：' + addresses[0]);
  for (const address of addresses.slice(1)) console.log('局域网访问：' + address);
  console.log('按 Ctrl+C 停止。');
});

server.on('error', (error) => {
  console.error('启动失败：' + error.message);
  process.exitCode = 1;
});
