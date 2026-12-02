/* 区域集群兵牌的纯布局计算。
 * 从 map.js 的 drawUnits 闭包里抽出来，原因有两个：
 *   1. 布局规则（不重叠、不越界、文字不溢出）是唯一能在无 DOM 环境下大量验证的部分，
 *      留在 canvas 闭包里只能靠人眼看截图，测不了几万次；
 *   2. 窄屏与宽屏两套字号/间距规则极易退化，抽成纯函数后可以用同一份规则跑回归。
 * 本文件不触碰 DOM，浏览器与 Node 都可用。 */
(() => {
  'use strict';

  const REGION_NAMES = {
    northeast: '东北', north: '华北', east: '华东', central: '中原',
    south: '华南', southwest: '西南', northwest: '西北', taiwan: '台湾',
  };
  const CARD_HEIGHT = 19;
  const STACK_STEPS = [0, -22, 22, -44, 44, -66, 66];
  const GAP_X = 2;
  const GAP_Y = 2;
  const MARGIN = 6;

  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

  // 兵力缩写：一万以上用「万」，否则用「k」。集群牌上只有这两个量级。
  function formatStrength(total) {
    const value = Number(total) || 0;
    if (value >= 10000) return (value / 10000).toFixed(1) + '万';
    return Math.round(value / 1000) + 'k';
  }

  function cardText(area, side, total, regionNames = REGION_NAMES, sideShort = { ccp: '共', roc: '国' }) {
    const label = sideShort?.[side] || (side === 'ccp' ? '共' : '国');
    return (regionNames[area] || '战区') + ' ' + label + ' ' + formatStrength(total);
  }

  // 无 canvas 时的兜底字宽：全角字符按 1 个字宽，半角按 0.55。
  function estimateWidth(text, fontPx) {
    let units = 0;
    for (const ch of String(text)) units += ch.charCodeAt(0) > 0x2E80 ? 1 : 0.55;
    return units * fontPx;
  }

  function metrics(width) {
    const narrow = width < 520;
    return {
      narrow,
      fontPx: narrow ? 9 : 10,
      padding: narrow ? 8 : 12,
      minWidth: narrow ? 40 : 52,
      maxWidth: 84,
    };
  }

  /**
   * @param {object} input
   * @param {Array<{area:string, side:string, x:number, y:number, total:number, memberIds?:string[]}>} input.clusters
   * @param {number} input.width  画布逻辑宽度
   * @param {number} input.height 画布逻辑高度
   * @param {(text:string, fontPx:number)=>number} [input.measure] 真实字宽测量，缺省用估算
   * @param {Array<{left:number, top:number, width:number, height:number}>} [input.taken] 已占用区域（逐支兵牌等）
   */
  function layout(input) {
    const { clusters = [], width = 1280, height = 720, measure, taken = [] } = input || {};
    const measureText = typeof measure === 'function' ? measure : estimateWidth;
    const rule = metrics(width);
    const usable = [];
    // 已占用区域先过滤掉明显无效的坐标，否则一个 NaN 会让所有卡片都判为重叠。
    for (const marker of taken) {
      if (!Number.isFinite(marker?.left) || !Number.isFinite(marker?.top)) continue;
      usable.push({ left: marker.left, top: marker.top, width: Number(marker.width) || 0, height: Number(marker.height) || CARD_HEIGHT });
    }
    // 四边都要收在画布内。原来只判左上角，落在右边界附近的牌会伸到屏幕外被切掉半截。
    const inMap = (left, top, cardWidth) => left >= -MARGIN && top >= -MARGIN
      && left + cardWidth <= width + MARGIN && top + CARD_HEIGHT <= height + MARGIN;
    // 用真正的矩形相交判断。原来只拿新卡宽度做比较，一张窄卡可以合法地压在宽卡上。
    const overlaps = (left, top, cardWidth, marker) =>
      left < marker.left + marker.width + GAP_X && marker.left < left + cardWidth + GAP_X
      && top < marker.top + marker.height + GAP_Y && marker.top < top + CARD_HEIGHT + GAP_Y;

    const rows = clusters
      .filter((cluster) => cluster && Number.isFinite(cluster.x) && Number.isFinite(cluster.y))
      .map((cluster) => ({ ...cluster, total: Number(cluster.total) || 0 }))
      .sort((a, b) => b.total - a.total);

    const cards = [];
    const dropped = [];
    for (const cluster of rows) {
      const text = cardText(cluster.area, cluster.side, cluster.total, input.regionNames || REGION_NAMES, input.sideShort);
      const measured = measureText(text, rule.fontPx);
      const cardWidth = clamp((Number.isFinite(measured) ? measured : estimateWidth(text, rule.fontPx)) + rule.padding,
        rule.minWidth, rule.maxWidth);
      // 先按势力定侧（共左国右），靠边放不下就翻到另一侧。
      // 原来只试自己这一侧，贴着右边缘的区域（台湾、华南沿海）整块标签会被直接丢掉。
      const sides = cluster.side === 'ccp' ? ['ccp', 'roc'] : ['roc', 'ccp'];
      let placed = null;
      for (const side of sides) {
        const horizontal = side === 'ccp' ? -cardWidth - 8 : 8;
        for (const dy of STACK_STEPS) {
          const left = cluster.x + horizontal;
          const top = cluster.y + dy;
          if (!inMap(left, top, cardWidth)) continue;
          if ([...usable, ...cards].some((marker) => overlaps(left, top, cardWidth, marker))) continue;
          placed = { left, top };
          break;
        }
        if (placed) break;
      }
      if (!placed) { dropped.push(cluster); continue; }
      cards.push({
        area: cluster.area,
        side: cluster.side,
        unit: cluster.unit,
        text,
        total: cluster.total,
        memberIds: cluster.memberIds || [],
        left: placed.left,
        top: placed.top,
        width: cardWidth,
        height: CARD_HEIGHT,
        fontPx: rule.fontPx,
      });
    }
    return { cards, dropped, rule };
  }

  globalThis.CivilWarRegionCards = {
    REGION_NAMES, CARD_HEIGHT, STACK_STEPS, GAP_X, GAP_Y, MARGIN,
    clamp, formatStrength, cardText, estimateWidth, metrics, layout,
  };
})();
