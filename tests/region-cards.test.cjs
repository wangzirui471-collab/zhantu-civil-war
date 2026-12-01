const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

require(path.join(__dirname, '..', 'legacy-web', 'region-cards.js'));
const RC = globalThis.CivilWarRegionCards;

const intersects = (a, b) => a.left < b.left + b.width && b.left < a.left + a.width
  && a.top < b.top + b.height && b.top < a.top + a.height;

test('兵力缩写：一万以上用万，以下用 k', () => {
  assert.equal(RC.formatStrength(49000), '4.9万');
  assert.equal(RC.formatStrength(10000), '1.0万');
  assert.equal(RC.formatStrength(9999), '10k');
  assert.equal(RC.formatStrength(2600), '3k');
});

test('卡片文案带地名与势力', () => {
  assert.equal(RC.cardText('north', 'ccp', 81000), '华北 共 8.1万');
  assert.equal(RC.cardText('unknown-area', 'roc', 3000), '战区 国 3k');
});

test('窄屏用 9px 字，宽屏用 10px 字', () => {
  assert.equal(RC.metrics(390).fontPx, 9);
  assert.equal(RC.metrics(1440).fontPx, 10);
  assert.equal(RC.metrics(390).minWidth, 40);
  assert.equal(RC.metrics(1440).minWidth, 52);
});

test('右边界附近的卡片不会伸到画布外', () => {
  const width = 414;
  const result = RC.layout({
    clusters: [{ area: 'central', side: 'roc', x: width - 4, y: 200, total: 2000 }],
    width, height: 896,
  });
  assert.equal(result.cards.length, 1);
  const card = result.cards[0];
  assert.ok(card.left + card.width <= width + RC.MARGIN, '卡片右边缘越界：' + (card.left + card.width));
});

test('下边界附近的卡片不会伸到画布外', () => {
  const height = 700;
  const result = RC.layout({
    clusters: [{ area: 'north', side: 'ccp', x: 300, y: height - 2, total: 2000 }],
    width: 1280, height,
  });
  assert.equal(result.cards.length, 1);
  const card = result.cards[0];
  assert.ok(card.top + card.height <= height + RC.MARGIN);
});

test('窄卡不会被压在宽卡上面', () => {
  // 取两张宽度差很大的牌，让它们在同一行上部分重叠；旧规则只比新卡宽度，会放行。
  const result = RC.layout({
    clusters: [
      { area: 'north', side: 'roc', x: 400, y: 300, total: 88000 },
      { area: 'central', side: 'ccp', x: 372, y: 300, total: 2000 },
    ],
    width: 1280, height: 720,
  });
  for (let a = 0; a < result.cards.length; a++) {
    for (let b = a + 1; b < result.cards.length; b++) {
      assert.equal(intersects(result.cards[a], result.cards[b]), false,
        '卡片重叠：' + result.cards[a].text + ' / ' + result.cards[b].text);
    }
  }
});

test('已有兵牌不会被压住', () => {
  const taken = [{ left: 300, top: 300, width: 60, height: 20 }];
  const result = RC.layout({
    clusters: [{ area: 'north', side: 'roc', x: 300, y: 300, total: 20000 }],
    width: 1280, height: 720, taken,
  });
  for (const card of result.cards) {
    assert.equal(intersects(card, taken[0]), false);
  }
  // 挤不下就应该丢弃，而不是硬画上去。
  assert.ok(result.dropped.length + result.cards.length === 1);
});

test('画布外的集群会被丢弃，并且兵力守恒', () => {
  const result = RC.layout({
    clusters: [
      { area: 'north', side: 'ccp', x: -500, y: 300, total: 12000 },
      { area: 'south', side: 'roc', x: 640, y: 360, total: 3000 },
    ],
    width: 1280, height: 720,
  });
  assert.equal(result.cards.length, 1);
  assert.equal(result.dropped.length, 1);
  const total = result.cards.reduce((sum, card) => sum + card.total, 0)
    + result.dropped.reduce((sum, cluster) => sum + cluster.total, 0);
  assert.equal(total, 15000);
});

test('同一输入重复布局结果完全一致', () => {
  const clusters = Array.from({ length: 12 }, (_, i) => ({
    area: ['north', 'east', 'central'][i % 3], side: i % 2 ? 'ccp' : 'roc',
    x: 200 + i * 37, y: 120 + (i % 4) * 41, total: 1000 * (i + 1),
  }));
  const first = RC.layout({ clusters, width: 1440, height: 900 });
  const second = RC.layout({ clusters, width: 1440, height: 900 });
  assert.deepEqual(first.cards, second.cards);
});

test('坐标非法的集群不会让整批布局崩掉', () => {
  const result = RC.layout({
    clusters: [
      { area: 'north', side: 'ccp', x: NaN, y: 100, total: 1000 },
      { area: 'east', side: 'roc', x: 300, y: undefined, total: 1000 },
      { area: 'south', side: 'ccp', x: 400, y: 400, total: 1000 },
    ],
    width: 1280, height: 720,
  });
  assert.equal(result.cards.length, 1);
  assert.equal(result.cards[0].text, '华南 共 1k');
});
