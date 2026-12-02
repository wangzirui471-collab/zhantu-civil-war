#!/usr/bin/env node
'use strict';

// 从 Wikipedia REST API 批量检索并下载历史人物公有领域真实肖像到 portraits/
const fs = require('node:fs');
const path = require('node:path');

const OUT_DIR = path.resolve(__dirname, '..', 'portraits');

const TARGETS = [
  // 国外领袖（三巨头 + 戴高乐 + 东条英机）
  { name: '温斯顿·丘吉尔', file: 'winston-churchill.jpg', wiki: 'Winston_Churchill' },
  { name: '约瑟夫·斯大林', file: 'joseph-stalin.jpg', wiki: 'Joseph_Stalin' },
  { name: '富兰克林·罗斯福', file: 'franklin-roosevelt.jpg', wiki: 'Franklin_D._Roosevelt' },
  { name: '夏尔·戴高乐', file: 'charles-de-gaulle.jpg', wiki: 'Charles_de_Gaulle' },
  { name: '东条英机', file: 'hideki-tojo.jpg', wiki: 'Hideki_Tojo' },
  // 国外名将与司令
  { name: '艾森豪威尔', file: 'dwight-eisenhower.jpg', wiki: 'Dwight_D._Eisenhower' },
  { name: '麦克阿瑟', file: 'douglas-macarthur.jpg', wiki: 'Douglas_MacArthur' },
  { name: '乔治·巴顿', file: 'george-patton.jpg', wiki: 'George_S._Patton' },
  { name: '格奥尔基·朱可夫', file: 'georgy-zhukov.jpg', wiki: 'Georgy_Zhukov' },
  { name: '蒙哥马利', file: 'bernard-montgomery.jpg', wiki: 'Bernard_Montgomery' },
  // 国内十大元帅补齐（贺龙、陈毅、徐向前、叶剑英）
  { name: '贺龙', file: 'he-long.jpg', wiki: 'He_Long' },
  { name: '陈毅', file: 'chen-yi.jpg', wiki: 'Chen_Yi' },
  { name: '徐向前', file: 'xu-xiangqian.jpg', wiki: 'Xu_Xiangqian' },
  { name: '叶剑英', file: 'ye-jianying.jpg', wiki: 'Ye_Jianying' },
];

const UA = 'ZhantuHistoricalStrategy/1.0 (https://github.com/wangzirui471-collab/zhantu-civil-war)';

async function fetchSummary(title) {
  const url = `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title)}`;
  const res = await fetch(url, { headers: { 'User-Agent': UA } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

async function download(url, dest) {
  const res = await fetch(url, { headers: { 'User-Agent': UA } });
  if (!res.ok) throw new Error(`下载失败 HTTP ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length < 4000) throw new Error(`图片过小 (${buf.length} bytes)`);
  fs.writeFileSync(dest, buf);
  return buf.length;
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const results = [];
  for (const item of TARGETS) {
    const dest = path.join(OUT_DIR, item.file);
    try {
      const info = await fetchSummary(item.wiki);
      const imgUrl = info.thumbnail?.source || info.originalimage?.source;
      if (!imgUrl) throw new Error('未找到缩略图字段');
      // 如果是缩略图，尽量请求 640px 宽的清晰版本
      const hiUrl = imgUrl.replace(/\/\d+px-/, '/640px-');
      let bytes;
      try {
        bytes = await download(hiUrl, dest);
      } catch {
        bytes = await download(imgUrl, dest);
      }
      console.log(`✓ ${item.name} -> ${item.file} (${Math.round(bytes / 1024)} KB)`);
      results.push({ ...item, ok: true, source: info.content_urls?.desktop?.page || '' });
    } catch (err) {
      console.log(`✗ ${item.name} (${item.wiki}): ${err.message}`);
      results.push({ ...item, ok: false, error: err.message });
    }
  }
  const okCount = results.filter((r) => r.ok).length;
  console.log(`\n完成：成功 ${okCount}/${TARGETS.length}`);
}

main();
