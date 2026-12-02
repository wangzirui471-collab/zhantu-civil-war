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
      events: [],
      anchors: [],
      sources: [],
      groups,
      capitals: { ccp: 'pyongyang', roc: 'seoul' },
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
    const tankByNation = { germany: 'tiger', ussr: 't34', usa: 'sherman', uk: 'churchill', france: 'charb1', japan: 'chiha', china: 'sherman' };
    const soldierByNation = { usa: 'soldier_usa', ussr: 'soldier_ussr', uk: 'soldier_uk', france: 'soldier_france', japan: 'soldier_japan', germany: 'soldier_germany', china: 'soldier_china_ww2' };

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
      'ww2-1941-tobruk': 'tobruk',
      'ww2-1942-africa': 'el_alamein',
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
      return {
        id: sc.id,
        title: String(sc.title || '').replace(/^🇪🇺\s*/, '⚔️ ').replace(/^🇨🇳\s*/, '🏮 '),
        date: sc.date,
        focus: focusCity?.id || 'berlin',
        area: sc.focus === 'global' ? 'europe' : (sc.focus || 'europe'),
        summary: sc.summary,
        overrides,
        ww2Theater: sc.focus || 'europe',
      };
    });

    const cleanLabel = (txt) => String(txt || '')
      .replace(/\s*\((?:PVA|KPA|US\s*\/\s*UN|ROK|UK\s*\/\s*TR\s*\/\s*CA\s*\/\s*AU|USA|USSR|UK|FRA|JPN|GER)\)/gi, '')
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
          nationModel: soldierByNation[f.id] || 'soldier_usa',
          tankModel: tankByNation[f.id] || 'sherman',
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

    const land = (World?.continents || []).map((c) => c.points);
    return {
      theaterMode: 'ww2',
      theaterTitle: '第二次世界大战（1937–1945）',
      warDeadline: '1945-09-02',
      defaultView: { lon: 14, lat: 48, zoom: 22 },
      regions,
      sideMeta: {
        ccp: { name: '反法西斯同盟国（美/苏/英/法/中）', short: '同盟国', flag: '★' },
        roc: { name: '法西斯轴心国（德国/日本）', short: '轴心国', flag: '✠' },
      },
      cities,
      links,
      routeTypes,
      battleLayers: [],
      historyCheckpoints: [],
      leaders,
      units,
      scenarios,
      events: [],
      anchors: [],
      sources: [],
      groups,
      capitals: { ccp: 'moscow', roc: 'berlin' },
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

    const grandScenarios = [
      {
        id: 'grand-1936',
        title: '🌍 1936 全球大沙盒（从 0 玩到 100 · 自由发展）',
        date: '1936-01-01',
        focus: 'nanjing',
        area: 'china',
        ww2Theater: 'china',
        defaultNation: 'china',
        summary: '1936 年战前大沙盒开局！可自由选择任意大国从零种田、扩军工、点国策、造航母坦克，想何时向谁宣战完全由你掌控。',
        // 沿用最早剧本的战前归属作为 1936 基线（ww2 城市本身不带 owner 字段）
        overrides: base.scenarios[0]?.overrides || allCcp,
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
