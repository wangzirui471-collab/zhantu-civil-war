#!/usr/bin/env node
'use strict';

// 批量检索并下载全部国共纵队/兵团司令及二战、朝战名将真实历史照片到 portraits/
const fs = require('node:fs');
const path = require('node:path');

const OUT_DIR = path.resolve(__dirname, '..', 'portraits');
const UA = 'ZhantuHistoricalStrategy/1.1 (https://github.com/wangzirui471-collab/zhantu-civil-war)';

const TARGETS = [
  // —— 解放军各野战军纵队/兵团司令（38位内战缺失部分中的20位）——
  { name: '刘震', file: 'liu-zhen.jpg', en: 'Liu_Zhen_(general)', zh: '刘震_(开国上将)' },
  { name: '韩先楚', file: 'han-xianchu.jpg', en: 'Han_Xianchu', zh: '韩先楚' },
  { name: '万毅', file: 'wan-yi.jpg', en: 'Wan_Yi', zh: '万毅' },
  { name: '黄永胜', file: 'huang-yongsheng.jpg', en: 'Huang_Yongsheng', zh: '黄永胜' },
  { name: '邓华', file: 'deng-hua.jpg', en: 'Deng_Hua', zh: '邓华' },
  { name: '段苏权', file: 'duan-suquan.jpg', en: 'Duan_Suquan', zh: '段苏权' },
  { name: '詹才芳', file: 'zhan-caifang.jpg', en: 'Zhan_Caifang', zh: '詹才芳' },
  { name: '梁兴初', file: 'liang-xingchu.jpg', en: 'Liang_Xingchu', zh: '梁兴初' },
  { name: '贺晋年', file: 'he-jinnian.jpg', en: 'He_Jinnian', zh: '贺晋年' },
  { name: '匡裕民', file: 'kuang-yumin.jpg', en: 'Kuang_Yumin', zh: '匡裕民' },
  { name: '杨勇', file: 'yang-yong.jpg', en: 'Yang_Yong_(general)', zh: '杨勇_(上将)' },
  { name: '陈赓', file: 'chen-geng.jpg', en: 'Chen_Geng', zh: '陈赓' },
  { name: '王近山', file: 'wang-jinshan.jpg', en: 'Wang_Jinshan', zh: '王近山' },
  { name: '叶飞', file: 'ye-fei.jpg', en: 'Ye_Fei', zh: '叶飞' },
  { name: '许世友', file: 'xu-shiyou.jpg', en: 'Xu_Shiyou', zh: '许世友' },
  { name: '王建安', file: 'wang-jianan.jpg', en: 'Wang_Jianan_(general)', zh: '王建安' },
  { name: '张宗逊', file: 'zhang-zongxun.jpg', en: 'Zhang_Zongxun', zh: '张宗逊' },
  { name: '王震', file: 'wang-zhen.jpg', en: 'Wang_Zhen_(general)', zh: '王震_(1908年)' },
  { name: '许光达', file: 'xu-guangda.jpg', en: 'Xu_Guangda', zh: '许光达' },
  { name: '杨得志', file: 'yang-dezhi.jpg', en: 'Yang_Dezhi', zh: '杨得志' },

  // —— 国军及地方实力派将领（18位内战缺失部分）——
  { name: '侯镜如', file: 'hou-jingru.jpg', en: 'Hou_Jingru', zh: '侯镜如' },
  { name: '黄百韬', file: 'huang-baitao.jpg', en: 'Huang_Baitao', zh: '黄百韬' },
  { name: '黄维', file: 'huang-wei.jpg', en: 'Huang_Wei_(general)', zh: '黄维' },
  { name: '董其武', file: 'dong-qiwu.jpg', en: 'Dong_Qiwu', zh: '董其武' },
  { name: '阎锡山', file: 'yan-xishan.jpg', en: 'Yan_Xishan', zh: '阎锡山' },
  { name: '李宗仁', file: 'li-zongren.jpg', en: 'Li_Zongren', zh: '李宗仁' },
  { name: '余汉谋', file: 'yu-hanmou.jpg', en: 'Yu_Hanmou', zh: '余汉谋' },
  { name: '邓锡侯', file: 'deng-xihou.jpg', en: 'Deng_Xihou', zh: '邓锡侯' },
  { name: '杨森', file: 'yang-sen.jpg', en: 'Yang_Sen', zh: '杨森' },
  { name: '卢汉', file: 'lu-han.jpg', en: 'Lu_Han_(general)', zh: '卢汉' },
  { name: '余程万', file: 'yu-chengwan.jpg', en: 'Yu_Chengwan', zh: '余程万' },
  { name: '裴昌会', file: 'pei-changhui.jpg', en: 'Pei_Changhui', zh: '裴昌会' },
  { name: '马步芳', file: 'ma-bufang.jpg', en: 'Ma_Bufang', zh: '马步芳' },
  { name: '马继援', file: 'ma-jiyuan.jpg', en: 'Ma_Jiyuan', zh: '马继援' },
  { name: '马鸿逵', file: 'ma-hongkui.jpg', en: 'Ma_Hongkui', zh: '马鸿逵' },
  { name: '马敦静', file: 'ma-dunjing.jpg', en: 'Ma_Dunjing_(1910–1972)', zh: '马敦静_(1910年)' },
  { name: '陶峙岳', file: 'tao-zhiyue.jpg', en: 'Tao_Zhiyue', zh: '陶峙岳' },
  { name: '阿沛·阿旺晋美', file: 'ngapoi-ngawang-jigme.jpg', en: 'Ngapoi_Ngawang_Jigme', zh: '阿沛·阿旺晋美' },

  // —— 抗美援朝 & 二战补充名将 ——
  { name: '陈诚', file: 'chen-cheng.jpg', en: 'Chen_Cheng', zh: '陈诚' },
  { name: '洪学智', file: 'hong-xuezhi.jpg', en: 'Hong_Xuezhi', zh: '洪学智' },
  { name: '秦基伟', file: 'qin-jiwei.jpg', en: 'Qin_Jiwei', zh: '秦基伟' },
  { name: '吴信泉', file: 'wu-xinquan.jpg', en: '', zh: '吴信泉' },
  { name: '吴瑞林', file: 'wu-ruilin.jpg', en: '', zh: '吴瑞林' },
  { name: '温玉成', file: 'wen-yucheng.jpg', en: 'Wen_Yucheng', zh: '温玉成' },
  { name: '金日成', file: 'kim-il-sung.jpg', en: 'Kim_Il_Sung', zh: '金日成' },
  { name: '马歇尔', file: 'george-marshall.jpg', en: 'George_Marshall', zh: '乔治·马歇尔' },
  { name: '李奇微', file: 'matthew-ridgway.jpg', en: 'Matthew_Ridgway', zh: '马修·李奇微' },
  { name: '范佛里特', file: 'james-van-fleet.jpg', en: 'James_Van_Fleet', zh: '詹姆斯·范佛里特' },
  { name: '白善烨', file: 'paik-sun-yup.jpg', en: 'Paik_Sun-yup', zh: '白善烨' },
  { name: '科涅夫', file: 'ivan-konev.jpg', en: 'Ivan_Konev', zh: '伊万·科涅夫' },
  { name: '华西列夫斯基', file: 'aleksandr-vasilevsky.jpg', en: 'Aleksandr_Vasilevsky', zh: '亚历山大·华西列夫斯基' },
  { name: '戈沃罗夫', file: 'leonid-govorov.jpg', en: 'Leonid_Govorov', zh: '列昂尼德·戈沃罗夫' },
  { name: '阔日杜布', file: 'ivan-kozhedub.jpg', en: 'Ivan_Kozhedub', zh: '伊万·阔日杜布' },
  { name: '斯利姆', file: 'william-slim.jpg', en: 'William_Slim,_1st_Viscount_Slim', zh: '威廉·斯利姆' },
  { name: '奥金莱克', file: 'claude-auchinleck.jpg', en: 'Claude_Auchinleck', zh: '克劳德·奥金莱克' },
  { name: '勒克莱尔', file: 'philippe-leclerc.jpg', en: 'Philippe_Leclerc_de_Hauteclocque', zh: '菲利普·勒克莱尔' },
  { name: '朱安', file: 'alphonse-juin.jpg', en: 'Alphonse_Juin', zh: '阿尔方斯·朱安' },
  { name: '山下奉文', file: 'tomoyuki-yamashita.jpg', en: 'Tomoyuki_Yamashita', zh: '山下奉文' },
  { name: '栗林忠道', file: 'tadamichi-kuribayashi.jpg', en: 'Tadamichi_Kuribayashi', zh: '栗林忠道' },
  { name: '梅津美治郎', file: 'yoshijiro-umezu.jpg', en: 'Yoshijirō_Umezu', zh: '梅津美治郎' },
  { name: '冈村宁次', file: 'yasuji-okamura.jpg', en: 'Yasuji_Okamura', zh: '冈村宁次' },
  { name: '阿道夫·希特勒', file: 'adolf-hitler.jpg', en: 'Adolf_Hitler', zh: '阿道夫·希特勒' },
  { name: '古德里安', file: 'heinz-guderian.jpg', en: 'Heinz_Guderian', zh: '海因茨·古德里安' },
  { name: '曼施坦因', file: 'erich-von-manstein.jpg', en: 'Erich_von_Manstein', zh: '埃里希·冯·曼施坦因' },
  { name: '隆美尔', file: 'erwin-rommel.jpg', en: 'Erwin_Rommel', zh: '埃尔温·隆美尔' },
  { name: '伦德施泰特', file: 'gerd-von-rundstedt.jpg', en: 'Gerd_von_Rundstedt', zh: '格尔德·冯·伦德施泰特' },
  { name: '博克', file: 'fedor-von-bock.jpg', en: 'Fedor_von_Bock', zh: '费多尔·冯·博克' },
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function isValidImageBuffer(buf) {
  if (!buf || buf.length < 4000) return false;
  // JPEG (FF D8 FF), PNG (89 50 4E 47), WebP (RIFF)
  const isJpg = buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  const isPng = buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
  const isWebp = buf.slice(0, 4).toString('ascii') === 'RIFF';
  return isJpg || isPng || isWebp;
}

async function fetchSummary(lang, title) {
  if (!title) return null;
  const url = `https://${lang}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title)}`;
  const res = await fetch(url, { headers: { 'User-Agent': UA } });
  if (!res.ok) return null;
  return res.json();
}

async function downloadImage(url, dest) {
  const res = await fetch(url, { headers: { 'User-Agent': UA } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  if (!isValidImageBuffer(buf)) throw new Error(`无效图片(${buf.length}B)`);
  fs.writeFileSync(dest, buf);
  return buf.length;
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const ok = [];
  const missing = [];
  for (const item of TARGETS) {
    const dest = path.join(OUT_DIR, item.file);
    if (fs.existsSync(dest)) {
      const existing = fs.readFileSync(dest);
      if (isValidImageBuffer(existing)) {
        ok.push({ ...item, skipped: true, bytes: existing.length });
        continue;
      }
    }
    let downloaded = false;
    for (const [lang, title] of [['en', item.en], ['zh', item.zh]]) {
      if (!title) continue;
      try {
        await sleep(950);
        const info = await fetchSummary(lang, title);
        const imgUrl = info && (info.thumbnail?.source || info.originalimage?.source);
        if (!imgUrl) continue;
        const hiUrl = imgUrl.replace(/\/\d+px-/, '/480px-');
        await sleep(600);
        let bytes = 0;
        try {
          bytes = await downloadImage(hiUrl, dest);
        } catch {
          await sleep(600);
          bytes = await downloadImage(imgUrl, dest);
        }
        console.log(`✓ ${item.name} [${lang}] -> ${item.file} (${Math.round(bytes / 1024)} KB)`);
        ok.push({ ...item, bytes });
        downloaded = true;
        break;
      } catch (e) {
        // 继续尝试下一来源
      }
    }
    if (!downloaded) {
      console.log(`✗ ${item.name} -> 未获取到公开照片`);
      missing.push(item);
    }
  }
  console.log(`\n全部处理完成：已有/成功 ${ok.length}/${TARGETS.length}，仍缺 ${missing.length}`);
  if (missing.length) {
    console.log('缺照片名单：', missing.map((m) => `${m.name}(${m.file})`).join('、'));
  }
}

main();
