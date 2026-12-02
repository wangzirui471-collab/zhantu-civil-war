(() => {
  'use strict';

  const linkKey = (a, b) => (a < b ? `${a}|${b}` : `${b}|${a}`);

  function buildKoreanWarCivilData(Korea, World) {
    if (!Korea) return null;
    const regions = {
      north: '北朝鲜战区',
      central: '三八线战区',
      south: '洛东江战区',
    };
    const cities = Korea.cities.map((c) => ({
      id: c.id,
      name: c.name,
      lon: c.lon,
      lat: c.lat,
      region: c.lat >= 39.0 ? 'north' : c.lat >= 37.2 ? 'central' : 'south',
      terrain: c.terrain || 'plain',
      value: c.value || 5,
      port: c.terrain === 'port',
    }));

    const links = [];
    const routeTypes = {};
    for (const [a, b, kind] of (Korea.routes || [])) {
      links.push([a, b]);
      routeTypes[linkKey(a, b)] = kind === 'sea' ? 'maritime' : kind === 'rail' ? 'rail' : 'land';
    }

    const northSet = new Set(['dandong', 'sinyiju', 'unsan', 'chongchon', 'chosin', 'hungnam', 'pyongyang', 'wonsan', 'shangganling', 'cheorwon', 'kaesong',
      ...cities.filter((c) => c.lat >= 38.04).map((c) => c.id)]);
    const pusanSet = new Set(['taegu', 'pusan', 'pohang', 'masan']);
    const unPushSet = new Set(['seoul', 'incheon', 'suwon', 'chuncheon', 'taejon', 'taegu', 'pusan', 'kaesong', 'pyongyang', 'wonsan', 'hungnam', 'hamhung', 'sariwon', 'haeju', 'nampo',
      ...cities.filter((c) => c.lat < 39.2).map((c) => c.id)]);

    const scenarios = (Korea.scenarios || []).map((sc) => {
      const overrides = {};
      for (const c of cities) {
        if (sc.id === 'kw-1950-06') overrides[c.id] = northSet.has(c.id) ? 'ccp' : 'roc';
        else if (sc.id === 'kw-1950-09') overrides[c.id] = (pusanSet.has(c.id) || c.id === 'incheon') ? 'roc' : 'ccp';
        else if (sc.id === 'kw-1950-10' || sc.id === 'kw-1950-11') overrides[c.id] = unPushSet.has(c.id) ? 'roc' : 'ccp';
        else overrides[c.id] = northSet.has(c.id) ? 'ccp' : 'roc';
      }
      overrides.dandong = 'ccp';
      overrides.pusan = 'roc';
      return {
        id: sc.id,
        title: String(sc.title || '').replace(/^🇪🇺\s*/, '⚔️ ').replace(/^🇨🇳\s*/, '🏮 '),
        date: sc.date,
        focus: sc.focus || 'seoul',
        area: 'central',
        summary: sc.summary,
        overrides,
      };
    });

    const cleanLabel = (txt) => String(txt || '')
      .replace(/\s*\((?:PVA|KPA|US\s*\/\s*UN|ROK|UK\s*\/\s*TR\s*\/\s*CA\s*\/\s*AU|USA|USSR|UK|FRA|JPN|GER)\)/gi, '')
      .replace(/DLM轻机械化师/g, '轻机械化师')
      .replace(/\(DAK\s*·\s*沙漠之狐\)/g, '（沙漠之狐）')
      .trim();

    const citySet = new Set(cities.map((c) => c.id));
    const units = [];
    const leaders = [];
    const groups = [];
    for (const f of Object.values(Korea.factions || {})) {
      if (f.id === 'ussr') continue;
      const side = f.side === 'dprk_coalition' ? 'ccp' : 'roc';
      groups.push({ id: `kw-${f.id}`, name: cleanLabel(f.name), side, region: side === 'ccp' ? 'north' : 'south', summary: f.summary });
      for (const corp of (f.corps || [])) {
        const lid = `kw-ldr-${corp.id}`;
        const corpName = cleanLabel(corp.name);
        leaders.push({
          id: lid,
          name: corp.commander,
          side,
          role: corp.role || '军长',
          title: corp.role || '军长',
          bio: `${corp.commander}，统率${corpName}，在半岛战局中担负${corp.role || '主力作战'}任务。`,
        });
        const spawn = citySet.has(corp.city) ? corp.city : (side === 'ccp' ? 'sinyiju' : 'pusan');
        units.push({
          id: corp.id,
          name: corpName,
          side,
          city: spawn,
          strength: corp.strength || 35000,
          equipment: f.id === 'usa' ? 88 : f.id === 'pva' ? 74 : 78,
          from: '1950-06-01',
          until: '1953-12-31',
          group: `kw-${f.id}`,
          leader: lid,
          area: side === 'ccp' ? 'north' : 'south',
          nationModel: f.id === 'pva' ? 'soldier_china_kw' : f.id === 'kpa' ? 'soldier_ussr' : f.id === 'commonwealth' ? 'soldier_uk' : 'soldier_usa',
          tankModel: side === 'ccp' ? 't34' : 'm26',
          support: {
            infantry: 3,
            artillery: f.id === 'usa' || f.id === 'pva' ? 3 : 2,
            armor: f.id === 'usa' || f.id === 'kpa' ? 3 : f.id === 'commonwealth' ? 2 : 1,
            engineer: 1,
            recon: 1,
          },
        });
      }
    }

    const land = World?.koreaLandPolys || [
      [
        [122.0, 41.8], [131.5, 41.8], [130.7, 42.3], [130.35, 41.75], [129.68, 41.15],
        [128.95, 40.38], [127.65, 39.84], [127.46, 39.15], [128.42, 38.48], [129.38, 37.12],
        [129.55, 36.02], [129.12, 35.12], [128.18, 34.86], [126.55, 34.42], [126.18, 34.78],
        [126.62, 36.18], [126.18, 36.68], [126.64, 37.45], [125.72, 37.88], [124.85, 38.28],
        [125.44, 39.04], [124.65, 39.84], [123.62, 39.82], [122.0, 39.25],
      ],
      [[126.16, 33.30], [126.52, 33.54], [126.94, 33.46], [126.82, 33.24], [126.35, 33.20]],
      [[129.20, 34.12], [129.42, 34.62], [129.48, 34.58], [129.30, 34.08]],
    ];

    const koreaEvents = [
      { id: 'kw-ev-1', date: '1950-06-25', title: '朝鲜战争全面爆发', detail: '朝鲜人民军第105装甲旅越过三八线南下，半岛全线进入大战状态。', city: null, side: null },
      { id: 'kw-ev-2', date: '1950-09-15', title: '仁川两栖登陆', detail: '联合国军在仁川港实施“铬铁行动”突袭，南北补给交通线面临严峻考验。', city: null, side: null },
      { id: 'kw-ev-3', date: '1950-10-19', title: '中国人民志愿军跨过鸭绿江', detail: '彭德怀统率志愿军秘密入朝，拉响保家卫国、抗美援朝的号角。', city: null, side: null },
      { id: 'kw-ev-4', date: '1950-11-01', title: '云山战斗打响', detail: '志愿军第39军在云山重创美骑兵第1师，打破敌军“感恩节前结束战争”企图。', city: null, side: null },
      { id: 'kw-ev-5', date: '1950-11-27', title: '长津湖东线大合围', detail: '志愿军第9兵团冒零下三十度极寒合围下碣隅里与新兴里，全歼“北极熊团”。', city: null, side: null },
      { id: 'kw-ev-6', date: '1951-01-04', title: '第三次战役克复汉城', detail: '中朝联军突破临津江防线全线南进，一度光复汉城与水原一线。', city: null, side: null },
      { id: 'kw-ev-7', date: '1951-04-22', title: '五次战役与铁原阻击', detail: '志愿军依托铁原与金化山地阵地节节阻击，稳定三八线附近战局。', city: null, side: null },
      { id: 'kw-ev-8', date: '1952-10-14', title: '上甘岭坑道坚守战', detail: '第15军依托反斜面坑道阵地顶住联合国军“摊牌行动”万炮轰击 43 昼夜。', city: null, side: null },
      { id: 'kw-ev-9', date: '1953-07-13', title: '金城反击战与停战签字', detail: '志愿军发起最后一次大兵团反击夺占金城南翼，7 月 27 日各方签署《朝鲜停战协定》。', city: null, side: null },
    ];

    return {
      theaterMode: 'korea',
      theaterTitle: '抗美援朝 · 朝鲜战争（1950–1953）',
      warDeadline: '1953-07-27',
      defaultView: { lon: 127.1, lat: 37.8, zoom: 78 },
      regions,
      sideMeta: {
        ccp: { name: '中国人民志愿军 / 中朝联军', short: '中朝联军', flag: '★' },
        roc: { name: '美军 / 联合国军', short: '联合国军', flag: '★' },
      },
      cities,
      links,
      routeTypes,
      battleLayers: [],
      historyCheckpoints: [],
      leaders,
      units,
      scenarios,
      events: koreaEvents,
      anchors: [],
      sources: [],
      groups,
      capitals: { ccp: ['pyongyang', 'sinyiju', 'dandong', 'kaesong'], roc: ['seoul', 'pusan', 'taegu', 'incheon'] },
      land,
      notes: ['抗美援朝统一高精战区模式（与国共内战同源引擎与同级地图精细度）'],
    };
  }

  function buildWW2CivilData(WW2, World) {
    if (!WW2) return null;
    if (typeof globalThis.applyWorldCitiesExt === 'function') globalThis.applyWorldCitiesExt(WW2);
    const regions = {
      europe: '西欧与地中海',
      east: '苏德东线战场',
      china: '中国抗日战场',
      pacific: '太平洋与东南亚',
      africa: '非洲与北非沙漠',
      america: '北美与大西洋',
    };
    const cities = WW2.cities.map((c) => ({
      id: c.id,
      name: c.name,
      lon: c.lon,
      lat: c.lat,
      region: c.theater || 'europe',
      terrain: c.terrain || 'plain',
      value: Math.max(2, Math.round((c.vp || 10) / 4)),
      port: Boolean(c.port),
    }));

    const links = [];
    const routeTypes = {};
    for (const [a, b, kind] of (WW2.routes || [])) {
      links.push([a, b]);
      routeTypes[linkKey(a, b)] = kind === 'sea' ? 'maritime' : kind === 'rail' ? 'rail' : 'land';
    }

    const nationToSide = (nation) => (WW2.factions[nation]?.bloc === 'axis' ? 'roc' : 'ccp');
    const tankByNation = {
      germany: 'tiger', ussr: 't34', usa: 'sherman', uk: 'churchill',
      france: 'charb1', japan: 'chiha', china: 'sherman', italy: 'm13_40',
    };
    const soldierByNation = {
      usa: 'soldier_usa', ussr: 'soldier_ussr', uk: 'soldier_uk',
      france: 'soldier_france', japan: 'soldier_japan', germany: 'soldier_germany',
      china: 'soldier_china_ww2', italy: 'soldier_ita_africa',
    };

    const focusByScenario = {
      'ww2-1939-poland': 'warsaw',
      'ww2-1940': 'paris',
      'ww2-1940-britain': 'london',
      'ww2-1941-barbarossa': 'moscow',
      'ww2-1942-stalingrad': 'stalingrad',
      'ww2-1944-dday': 'london',
      'ww2-1937-shanghai': 'shanghai',
      'ww2-1938-china': 'wuhan',
      'ww2-1940-hundred': 'beiping',
      'ww2-1944-china': 'chongqing',
      'ww2-1941-pacific': 'pearl_harbor',
      'ww2-1942-pacific': 'midway',
      'ww2-1944-leyte': 'manila',
      'ww2-1945-okinawa': 'okinawa',
      'ww2-1941-malaya': 'my_kuala_lumpur',
      'ww2-1942-guadalcanal': 'guadalcanal',
      'ww2-1944-saipan': 'pac_saipan',
      'ww2-1944-burma': 'mm_meiktila',
      'ww2-1940-compass': 'af_bardia',
      'ww2-1941-tobruk': 'tobruk',
      'ww2-1942-gazala': 'af_gazala',
      'ww2-1942-africa': 'el_alamein',
      'ww2-1943-tunisia': 'af_kasserine',
      'ww2-1943-sicily': 'eu_syracuse',
    };
    const scenarioDefaults = {
      'ww2-1939-poland': { allied: 'france', axis: 'germany' },
      'ww2-1940': { allied: 'france', axis: 'germany' },
      'ww2-1940-britain': { allied: 'uk', axis: 'germany' },
      'ww2-1941-barbarossa': { allied: 'ussr', axis: 'germany' },
      'ww2-1942-stalingrad': { allied: 'ussr', axis: 'germany' },
      'ww2-1944-dday': { allied: 'usa', axis: 'germany' },
      'ww2-1937-shanghai': { allied: 'china', axis: 'japan' },
      'ww2-1938-china': { allied: 'china', axis: 'japan' },
      'ww2-1940-hundred': { allied: 'china', axis: 'japan' },
      'ww2-1944-china': { allied: 'china', axis: 'japan' },
      'ww2-1941-pacific': { allied: 'usa', axis: 'japan' },
      'ww2-1942-pacific': { allied: 'usa', axis: 'japan' },
      'ww2-1944-leyte': { allied: 'usa', axis: 'japan' },
      'ww2-1945-okinawa': { allied: 'usa', axis: 'japan' },
      'ww2-1941-malaya': { allied: 'uk', axis: 'japan' },
      'ww2-1942-guadalcanal': { allied: 'usa', axis: 'japan' },
      'ww2-1944-saipan': { allied: 'usa', axis: 'japan' },
      'ww2-1944-burma': { allied: 'uk', axis: 'japan' },
      'ww2-1940-compass': { allied: 'uk', axis: 'italy' },
      'ww2-1941-tobruk': { allied: 'uk', axis: 'germany' },
      'ww2-1942-gazala': { allied: 'uk', axis: 'germany' },
      'ww2-1942-africa': { allied: 'uk', axis: 'germany' },
      'ww2-1943-tunisia': { allied: 'uk', axis: 'italy' },
      'ww2-1943-sicily': { allied: 'uk', axis: 'germany' },
    };
    const scenarios = (WW2.scenarios || []).map((sc) => {
      const overrides = {};
      for (const c of WW2.cities) {
        const ownerNation = sc.owners?.[c.id] || c.owner || 'usa';
        overrides[c.id] = nationToSide(ownerNation);
      }
      const mappedFocusId = focusByScenario[sc.id];
      const focusCity = (mappedFocusId && WW2.cities.find((c) => c.id === mappedFocusId))
        || WW2.cities.find((c) => c.theater === sc.focus)
        || WW2.cities[0];
      const def = scenarioDefaults[sc.id] || {};
      return {
        id: sc.id,
        title: String(sc.title || '').replace(/^🇪🇺\s*/, '⚔️ ').replace(/^🇨🇳\s*/, '🏮 '),
        date: sc.date,
        focus: focusCity?.id || 'berlin',
        area: sc.focus === 'global' ? 'europe' : (sc.focus || 'europe'),
        summary: sc.summary,
        overrides,
        ww2Theater: sc.focus || 'europe',
        defaultNation: sc.defaultNation || def.allied || null,
        defaultEnemyNation: sc.defaultEnemyNation || def.axis || null,
      };
    });

    const cleanLabel = (txt) => String(txt || '')
      .replace(/\s*\((?:PVA|KPA|US\s*\/\s*UN|ROK|UK\s*\/\s*TR\s*\/\s*CA\s*\/\s*AU|USA|USSR|UK|FRA|JPN|GER|ITA)\)/gi, '')
      .replace(/DLM轻机械化师/g, '轻机械化师')
      .replace(/\(DAK\s*·\s*沙漠之狐\)/g, '（沙漠之狐）')
      .trim();
    const groupRegionMap = {
      usa: 'america',
      ussr: 'east',
      uk: 'europe',
      france: 'europe',
      japan: 'pacific',
      germany: 'europe',
      china: 'china',
      italy: 'africa',
    };

    const units = [];
    const leaders = [];
    const groups = [];
    const cityMap = new Map(WW2.cities.map((c) => [c.id, c]));
    for (const f of Object.values(WW2.factions || {})) {
      const side = nationToSide(f.id);
      groups.push({
        id: `ww2-${f.id}`,
        name: cleanLabel(f.name),
        side,
        region: groupRegionMap[f.id] || 'europe',
        summary: f.doctrine || cleanLabel(f.name),
      });
      for (const c of (f.corps || [])) {
        const lid = `ww2-ldr-${c.id}`;
        const corpName = cleanLabel(c.name);
        leaders.push({
          id: lid,
          name: c.commander,
          side,
          role: c.role || '集团军司令',
          title: '集团军司令',
          bio: `${c.commander}，统率${f.short}·${corpName}，担负${c.role || '主力作战'}任务。`,
        });
        const cityObj = cityMap.get(c.city);
        units.push({
          id: c.id,
          name: `${f.short}·${corpName}`,
          side,
          city: c.city,
          strength: Math.min(180000, Math.round((c.strength || 120000) * 0.45)),
          equipment: f.id === 'germany' || f.id === 'usa' ? 92 : f.id === 'ussr' || f.id === 'uk' ? 85 : 74,
          from: '1937-01-01',
          until: '1946-12-31',
          group: `ww2-${f.id}`,
          leader: lid,
          area: c.theater || cityObj?.theater || 'europe',
          nationModel: c.nationModel || soldierByNation[f.id] || 'soldier_usa',
          tankModel: c.tankModel || tankByNation[f.id] || 'sherman',
          aircraftModel: c.aircraftModel || '',
          ...(c.category ? { category: c.category } : {}),
          support: {
            infantry: 3,
            artillery: Math.min(4, Math.max(1, Math.round((c.artillery || 200) / 150))),
            armor: Math.min(4, Math.max(1, Math.round((c.tanks || 150) / 260))),
            engineer: 1,
            recon: 1,
          },
        });
      }
    }

    const ww2Events = [
      { id: 'ww2-ev-01', date: '1937-08-13', title: '淞沪会战全面打响', detail: '中国军队依托大上海及苏州河阵地抗击日军海陆空立体攻势，粉碎其三个月亡华企图。', city: null, side: null },
      { id: 'ww2-ev-02', date: '1937-09-25', title: '平型关伏击首捷', detail: '八路军第115师在平型关乔沟歼灭日军精锐辎重纵队，极大鼓舞全国抗日士气。', city: null, side: null },
      { id: 'ww2-ev-03', date: '1938-04-07', title: '台儿庄大捷告捷', detail: '中国第5战区各部协同合围突入台儿庄的日军，取得正面战场抗战初期重大胜利。', city: null, side: null },
      { id: 'ww2-ev-04', date: '1938-06-11', title: '武汉会战与万家岭大捷', detail: '百万中国军民节节阻敌耗尽日军进攻锐气，抗日战争进入战略相持阶段。', city: null, side: null },
      { id: 'ww2-ev-05', date: '1939-09-01', title: '欧战爆发：德军越过波兰边境', detail: '德军实施白色方案突袭华沙，英法随后依据盟约正式对德宣战。', city: null, side: null },
      { id: 'ww2-ev-06', date: '1940-05-10', title: '西线阿登闪击与敦刻尔克', detail: '德军装甲师穿过阿登森林突破色当防线，英法调动“发电机行动”海运保存核心有生力量。', city: null, side: null },
      { id: 'ww2-ev-07', date: '1940-08-13', title: '不列颠空战“鹰日”', detail: '英国皇家空军喷火战斗机依托本土雷达预警网迎击大批来袭轰炸机群。', city: null, side: null },
      { id: 'ww2-ev-08', date: '1940-08-20', title: '华北百团大战展开', detail: '八路军出动逾百个团对正太线等日占铁路发动大规模破袭作战。', city: null, side: null },
      { id: 'ww2-ev-09', date: '1940-12-09', title: '北非“罗盘行动”沙漠反击', detail: '英联邦西部沙漠部队在西迪巴拉尼突袭意大利第10集团军防线并向昔兰尼加推进。', city: null, side: null },
      { id: 'ww2-ev-10', date: '1941-03-24', title: '隆美尔非洲军团进逼托布鲁克', detail: '德意装甲纵队夺占昔兰尼加沿岸城镇，托布鲁克英澳守军进入漫长围城固守。', city: null, side: null },
      { id: 'ww2-ev-11', date: '1941-06-22', title: '苏德东线全面开战', detail: '德军三大集团军群发动“巴巴罗萨行动”，苏军全线转入保卫莫斯科、列宁格勒与基辅的卫国战争。', city: null, side: null },
      { id: 'ww2-ev-12', date: '1941-12-07', title: '太平洋战争与马来半岛登陆', detail: '日军偷袭珍珠港同时强攻哥打巴鲁与菲律宾，美国与英联邦全面投入太平洋战争。', city: null, side: null },
      { id: 'ww2-ev-13', date: '1942-05-26', title: '加查拉迂回与比尔哈基姆血战', detail: '隆美尔装甲纵队自南翼沙漠迂回加查拉防线，自由法国第1旅死守比尔哈基姆为撤退争取宝贵时间。', city: null, side: null },
      { id: 'ww2-ev-14', date: '1942-06-04', title: '中途岛海空大捷', detail: '美太平洋舰队侦破电报加密并俯冲轰炸击沉日军四艘大型航母，扭转太平洋海空均势。', city: null, side: null },
      { id: 'ww2-ev-15', date: '1942-08-07', title: '瓜达尔卡纳尔岛登陆战', detail: '美陆战第1师抢滩瓜岛与图拉吉夺占亨德森机场，所罗门海空绞肉机战打响。', city: null, side: null },
      { id: 'ww2-ev-16', date: '1942-10-23', title: '阿拉曼战役与北非火炬登陆', detail: '蒙哥马利第8集团军千炮齐轰击溃非洲军团阵线，美英不久后实施北非登陆东西夹击。', city: null, side: null },
      { id: 'ww2-ev-17', date: '1942-11-19', title: '斯大林格勒“天王星”双钳合围', detail: '苏军自顿河、伏尔加河南北翼突破合围德第6集团军，彻底扭转东线战略主动权。', city: null, side: null },
      { id: 'ww2-ev-18', date: '1943-02-14', title: '凯塞林山口与突尼斯决战', detail: '德意军团与盟军在突尼斯山区马雷斯防线激烈交锋，非洲战线迎向大合围尾声。', city: null, side: null },
      { id: 'ww2-ev-19', date: '1943-07-05', title: '库尔斯克钢铁坦克会战', detail: '苏德双方在库尔斯克突出部投入数千辆坦克决战，红军反攻势不可挡直指第聂伯河。', city: null, side: null },
      { id: 'ww2-ev-20', date: '1943-07-10', title: '“哈士奇行动”强攻西西里', detail: '盟军在锡拉库扎与杰拉抢滩登陆，迫使地中海防线迅速动摇。', city: null, side: null },
      { id: 'ww2-ev-21', date: '1944-03-08', title: '英帕尔保卫战与中国远征军反攻', detail: '英第14集团军坚守英帕尔、中国驻印新一军横扫缅北，日军印缅攻势彻底崩溃。', city: null, side: null },
      { id: 'ww2-ev-22', date: '1944-06-06', title: '诺曼底“霸王行动”与马里亚纳决战', detail: '盟军开辟欧洲第二战场；十日后美军在塞班岛外海击溃日本机动舰队航空兵。', city: null, side: null },
      { id: 'ww2-ev-23', date: '1944-10-20', title: '莱特湾大规模海战', detail: '美军重返菲律宾并摧毁日本联合舰队主力水上力量。', city: null, side: null },
      { id: 'ww2-ev-24', date: '1945-02-19', title: '硫磺岛与冲绳两栖强攻', detail: '美军陆战队逐个夺取东京外围最后两道火山与岛链要塞。', city: null, side: null },
      { id: 'ww2-ev-25', date: '1945-05-02', title: '柏林战役落幕：德国宣布投降', detail: '苏军白俄罗斯与乌克兰方面军合围柏林，欧洲战场战火平息。', city: null, side: null },
      { id: 'ww2-ev-26', date: '1945-08-09', title: '远东八月风暴与抗战最终胜利', detail: '中国军民全线战略反攻、苏联百万红军挥师东北，9 月 2 日正式举行受降仪式。', city: null, side: null },
    ];

    const land = (World?.continents || []).map((c) => c.points);
    return {
      theaterMode: 'ww2',
      theaterTitle: '第二次世界大战（1937–1945）',
      warDeadline: '1945-09-02',
      defaultView: { lon: 14, lat: 48, zoom: 22 },
      regions,
      sideMeta: {
        ccp: { name: '反法西斯同盟国（美/苏/英/法/中）', short: '同盟国', flag: '★' },
        roc: { name: '法西斯轴心国（德国/意大利/日本）', short: '轴心国', flag: '✠' },
      },
      cities,
      links,
      routeTypes,
      battleLayers: [],
      historyCheckpoints: [],
      leaders,
      units,
      scenarios,
      events: ww2Events,
      anchors: [],
      sources: [],
      groups,
      capitals: { ccp: ['moscow', 'washington', 'london', 'chongqing', 'paris'], roc: ['berlin', 'tokyo', 'rome'] },
      land,
      notes: ['二战全球统一高精战区模式（与国共内战同源引擎与同级地图精细度）'],
    };
  }

  // ── 🌍 无缝全球大沙盘（中国 + 朝鲜 + 日本 + 苏联 + 欧洲 + 北非 + 太平洋 + 美国，支持从0到100无尽征战！）──
  function buildGrandWorldData(WW2, Korea, World) {
    const base = buildWW2CivilData(WW2, World);
    if (!base) return null;
    const existing = new Set(base.cities.map((c) => c.id));
    // 融入朝鲜半岛核心重镇并打通中-朝-日-太平洋海陆航线
    const extraKorea = [
      { id: 'pyongyang', name: '平壤', lon: 125.76, lat: 39.03, region: 'china', terrain: 'urban', value: 6, port: false },
      { id: 'pusan', name: '釜山港', lon: 129.07, lat: 35.18, region: 'pacific', terrain: 'port', value: 6, port: true },
      { id: 'incheon', name: '仁川港', lon: 126.70, lat: 37.45, region: 'pacific', terrain: 'port', value: 5, port: true },
    ];
    for (const c of extraKorea) {
      if (!existing.has(c.id)) { base.cities.push(c); existing.add(c.id); }
    }
    const extraLinks = [
      ['shenyang', 'pyongyang', 'rail'],
      ['pyongyang', 'seoul', 'rail'],
      ['seoul', 'incheon', 'rail'],
      ['seoul', 'pusan', 'rail'],
      ['pusan', 'hiroshima', 'maritime'],
      ['shanghai', 'okinawa', 'maritime'],
      ['shenyang', 'vladivostok', 'rail'],
    ];
    for (const [a, b, kind] of extraLinks) {
      if (existing.has(a) && existing.has(b)) {
        base.links.push([a, b]);
        base.routeTypes[linkKey(a, b)] = kind;
      }
    }

    // 1) 为继承自二战的 30 支主力部队放宽至 1935–1947 年，让 1936 全球大沙盒开局不再是空图
    for (const u of base.units) {
      u.from = '1935-01-01';
      u.until = '1947-12-31';
    }

    // 2) 为继承自二战的既有剧本补齐新加入的朝鲜三城归属，避免归属脱管
    for (const sc of base.scenarios) {
      const ov = sc.overrides || (sc.overrides = {});
      const refSide = ov.seoul || ov.tokyo || 'roc';
      if (!ov.pyongyang) ov.pyongyang = refSide;
      if (!ov.pusan) ov.pusan = refSide;
      if (!ov.incheon) ov.incheon = refSide;
    }

    // 3) 补齐 1948–1956 年跨国东征与冷战东亚主角（林彪、粟裕、彭德怀、朱可夫 vs 麦克阿瑟、李奇微、尼米兹等）
    const pickCity = (candidates, fallback) => candidates.find((cid) => existing.has(cid)) || fallback;
    const defaultCcpCity = pickCity(['shanghai', 'shenyang', 'beiping', 'nanjing'], base.cities[0]?.id);
    const defaultRocCity = pickCity(['tokyo', 'osaka', 'seoul', 'washington'], base.cities[0]?.id);

    const extraGroups = [
      { id: 'grand-pla-east', name: '解放军东征与战略总预备队', side: 'ccp', region: 'china', summary: '林彪、粟裕、彭德怀统领的四野、三野与志愿军渡海及远东联合集群。' },
      { id: 'grand-ussr-fe', name: '苏联远东协同集团军', side: 'ccp', region: 'east', summary: '朱可夫统领驻远东及海参崴协同机动装甲集群。' },
      { id: 'grand-pac-allies', name: '太平洋及驻日防卫联军', side: 'roc', region: 'pacific', summary: '麦克阿瑟、李奇微与尼米兹统领的美日及太平洋海空联合防御兵团。' },
    ];
    for (const g of extraGroups) {
      if (!base.groups.some((item) => item.id === g.id)) base.groups.push(g);
    }

    const postWarSeeds = [
      { id: 'gr49-linbiao', leaderId: 'gr49-ldr-linbiao', commander: '林彪', role: '东征联合集群总司令', name: '第四野战军渡海先遣集群', side: 'ccp', cities: ['shanghai', 'shenyang'], fallback: defaultCcpCity, strength: 135000, equipment: 86, group: 'grand-pla-east', area: 'china', nationModel: 'soldier_china_kw', tankModel: 't34', art: 3, armor: 3 },
      { id: 'gr49-suyu', leaderId: 'gr49-ldr-suyu', commander: '粟裕', role: '华东渡海兵团司令员', name: '第三野战军两栖渡海突击群', side: 'ccp', cities: ['nanjing', 'shanghai'], fallback: defaultCcpCity, strength: 118000, equipment: 84, group: 'grand-pla-east', area: 'china', nationModel: 'soldier_china_kw', tankModel: 't34', art: 3, armor: 2 },
      { id: 'gr49-pengdehuai', leaderId: 'gr49-ldr-peng', commander: '彭德怀', role: '东北及朝鲜方面军统帅', name: '志愿军及东北边防主力', side: 'ccp', cities: ['shenyang', 'pyongyang'], fallback: defaultCcpCity, strength: 126000, equipment: 85, group: 'grand-pla-east', area: 'china', nationModel: 'soldier_china_kw', tankModel: 't34', art: 3, armor: 2 },
      { id: 'gr49-denghua', leaderId: 'gr49-ldr-deng', commander: '邓华', role: '半岛南线兵团司令', name: '第13兵团前线突击集群', side: 'ccp', cities: ['pyongyang', 'shenyang'], fallback: defaultCcpCity, strength: 96000, equipment: 82, group: 'grand-pla-east', area: 'china', nationModel: 'soldier_china_kw', tankModel: 't34', art: 3, armor: 2 },
      { id: 'gr49-songshilun', leaderId: 'gr49-ldr-song', commander: '宋时轮', role: '东线穿插兵团司令', name: '第9兵团东海精锐纵队', side: 'ccp', cities: ['wuhan', 'shanghai'], fallback: defaultCcpCity, strength: 94000, equipment: 81, group: 'grand-pla-east', area: 'china', nationModel: 'soldier_china_kw', tankModel: 't34', art: 3, armor: 2 },
      { id: 'gr49-zhukov', leaderId: 'gr49-ldr-zhukov', commander: '朱可夫', role: '远东装甲集群总司令', name: '苏军远东近卫装甲方面军', side: 'ccp', cities: ['vladivostok', 'moscow'], fallback: defaultCcpCity, strength: 142000, equipment: 92, group: 'grand-ussr-fe', area: 'east', nationModel: 'soldier_ussr', tankModel: 't34', art: 4, armor: 4 },
      { id: 'gr49-macarthur', leaderId: 'gr49-ldr-mac', commander: '麦克阿瑟', role: '太平洋盟军总司令', name: '远东司令部核心陆空兵团', side: 'roc', cities: ['tokyo', 'osaka'], fallback: defaultRocCity, strength: 112000, equipment: 94, group: 'grand-pac-allies', area: 'pacific', nationModel: 'soldier_usa', tankModel: 'sherman', art: 4, armor: 3 },
      { id: 'gr49-ridgway', leaderId: 'gr49-ldr-ridgway', commander: '李奇微', role: '第8集团军群司令', name: '美国第8集团军机动主力', side: 'roc', cities: ['pusan', 'seoul', 'incheon'], fallback: defaultRocCity, strength: 98000, equipment: 92, group: 'grand-pac-allies', area: 'pacific', nationModel: 'soldier_usa', tankModel: 'sherman', art: 3, armor: 3 },
      { id: 'gr49-nimitz', leaderId: 'gr49-ldr-nimitz', commander: '尼米兹', role: '太平洋舰队陆战统帅', name: '太平洋两栖特混远征军', side: 'roc', cities: ['okinawa', 'pearl_harbor'], fallback: defaultRocCity, strength: 88000, equipment: 93, group: 'grand-pac-allies', area: 'pacific', nationModel: 'soldier_usa', tankModel: 'sherman', art: 3, armor: 3 },
      { id: 'gr49-eisenhower', leaderId: 'gr49-ldr-ike', commander: '艾森豪威尔', role: '跨洋防卫总协调官', name: '美国本土战略预备重装军团', side: 'roc', cities: ['san_francisco', 'washington'], fallback: defaultRocCity, strength: 120000, equipment: 95, group: 'grand-pac-allies', area: 'america', nationModel: 'soldier_usa', tankModel: 'sherman', art: 4, armor: 4 },
      { id: 'gr49-montgomery', leaderId: 'gr49-ldr-monty', commander: '蒙哥马利', role: '英联邦太平洋联军司令', name: '英联邦太平洋混成师团', side: 'roc', cities: ['hiroshima', 'osaka', 'london'], fallback: defaultRocCity, strength: 76000, equipment: 88, group: 'grand-pac-allies', area: 'pacific', nationModel: 'soldier_uk', tankModel: 'churchill', art: 3, armor: 2 },
      { id: 'gr49-vanfleet', leaderId: 'gr49-ldr-vanfleet', commander: '范弗里特', role: '日本本土防卫群指挥官', name: '太平洋机械化重炮群', side: 'roc', cities: ['osaka', 'iwo_jima', 'tokyo'], fallback: defaultRocCity, strength: 84000, equipment: 90, group: 'grand-pac-allies', area: 'pacific', nationModel: 'soldier_usa', tankModel: 'sherman', art: 4, armor: 3 },
    ];
    for (const ps of postWarSeeds) {
      base.leaders.push({
        id: ps.leaderId,
        name: ps.commander,
        side: ps.side,
        role: ps.role,
        title: ps.role,
        bio: `${ps.commander}，统率${ps.name}，活跃于 1948–1956 跨国决战舞台。`,
      });
      base.units.push({
        id: ps.id,
        name: ps.name,
        side: ps.side,
        city: pickCity(ps.cities, ps.fallback),
        strength: ps.strength,
        equipment: ps.equipment,
        from: '1948-01-01',
        until: '1956-12-31',
        group: ps.group,
        leader: ps.leaderId,
        area: ps.area,
        nationModel: ps.nationModel,
        tankModel: ps.tankModel,
        support: { infantry: 3, artillery: ps.art, armor: ps.armor, engineer: 1, recon: 1 },
      });
    }

    const allCcp = Object.fromEntries(base.cities.map((c) => [c.id, 'ccp']));
    const linbiaoOverrides = { ...allCcp };
    for (const id of ['tokyo', 'hiroshima', 'osaka', 'okinawa', 'iwo_jima', 'guam', 'midway', 'pearl_harbor', 'san_francisco', 'washington', 'new_york', 'pusan', 'seoul', 'incheon']) {
      if (existing.has(id)) linbiaoOverrides[id] = 'roc';
    }
    const unthinkableOverrides = Object.fromEntries(base.cities.map((c) => {
      const isEastBloc = ['moscow', 'leningrad', 'stalingrad', 'kiev', 'minsk', 'warsaw', 'berlin', 'vladivostok', 'shenyang', 'yanan', 'pyongyang'].includes(c.id);
      return [c.id, isEastBloc ? 'ccp' : 'roc'];
    }));

    const sc1939 = base.scenarios.find((s) => s.id === 'ww2-1939-poland')?.overrides || base.scenarios[0]?.overrides || allCcp;
    const prewar1936Overrides = {
      ...sc1939,
      beiping: 'ccp', shanghai: 'ccp', nanjing: 'ccp', wuhan: 'ccp', guangzhou: 'ccp', taiyuan: 'ccp', xuzhou: 'ccp', jinan: 'ccp',
    };

    const grandScenarios = [
      {
        id: 'grand-1936',
        title: '🌍 1936 战前世界格局（从 0 玩到 100 · 自由发展）',
        date: '1936-01-01',
        focus: 'nanjing',
        area: 'china',
        ww2Theater: 'china',
        defaultNation: 'china',
        defaultEnemyNation: 'japan',
        defaultSides: { ccp: '和平与反侵略各国阵线', roc: '法西斯与扩军列强集团' },
        defaultShort: { ccp: '和平阵线', roc: '轴心集团' },
        summary: '1936 年战前大沙盒开局！五大洲风云欲来，中国尚保全京沪宁汉版图；可自由择一强国或大后方扩军建厂、研发海空武器，自由把握宣战时机！',
        overrides: prewar1936Overrides,
      },
      {
        id: 'grand-1949-linbiao',
        title: '⚔️ 1949 林彪统一中国后 · 渡海东征日本',
        date: '1949-10-01',
        focus: 'shanghai',
        area: 'china',
        ww2Theater: 'pacific',
        defaultNation: 'china_pla',
        defaultEnemyNation: 'jpn',
        defaultSides: { ccp: '中国人民解放军（东征集群）', roc: '太平洋防卫联军' },
        defaultShort: { ccp: '解放军', roc: '联军' },
        summary: '解放军统一中国大陆后不再结束！林彪四野主力与华东渡海舰队直指冲绳、九州与东京，向太平洋展开跨国大决战！',
        overrides: linbiaoOverrides,
      },
      {
        id: 'grand-1945-unthinkable',
        title: '🔥 1945 不可思议行动（美苏冷战全面热战）',
        date: '1945-07-01',
        focus: 'berlin',
        area: 'europe',
        ww2Theater: 'europe',
        defaultNation: 'ussr',
        defaultEnemyNation: 'usa',
        defaultSides: { ccp: '苏联红军及东欧集团军', roc: '美英西欧联军' },
        defaultShort: { ccp: '苏军', roc: '美英联军' },
        summary: '二战刚落幕，美英联军与苏联红军在柏林易北河与远东爆发第三次世界大战！朱可夫装甲洪流正面硬刚巴顿与艾森豪威尔！',
        overrides: unthinkableOverrides,
      },
      {
        id: 'grand-1950-asia',
        title: '🌏 1950 东亚全局博弈（中/朝/苏/美/日同图决战）',
        date: '1950-06-25',
        focus: 'seoul',
        area: 'pacific',
        ww2Theater: 'pacific',
        defaultNation: 'china_pla',
        defaultEnemyNation: 'usa',
        defaultSides: { ccp: '中朝联合指挥部', roc: '太平洋美日韩联军' },
        defaultShort: { ccp: '中朝联军', roc: '美日联军' },
        summary: '中国大陆、朝鲜半岛、日本列岛与美军太平洋基地同图实时推演，既可抗美援朝，也可顺势跨海进攻日本或北上西进！',
        overrides: linbiaoOverrides,
      },
    ];

    base.theaterMode = 'ww2';
    base.warDeadline = null; // 全球沙盒按玩家节奏长期推演，不设自动停战期限。
    base.theaterTitle = '🌍 全球无缝大沙盒（从 0 到 100 · 无限自由征战）';
    base.scenarios = [...grandScenarios, ...base.scenarios];
    return base;
  }

  const api = { buildKoreanWarCivilData, buildWW2CivilData, buildGrandWorldData };
  globalThis.UnifiedTheaters = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
