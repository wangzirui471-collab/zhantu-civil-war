(() => {
  'use strict';

  const params = new URLSearchParams(location.search);
  const skip = !params.has('forceIntro') && (navigator.webdriver === true || params.has('skipIntro'));

  // 全部使用真实历史正能量肖像，覆盖三巨头、十大元帅、国军名将与二战列强司令
  const ROSTER = [
    // ── 核心七大统帅 ──
    {
      id: 'mao', group: 'core', nationKey: 'ccp', name: '毛泽东', nation: '中国共产党 · 人民解放军',
      theater: '国共内战主战场（1946–1950）', portrait: '../portraits/mao-zedong.jpg',
      quote: '“兵民是胜利之本。集中优势兵力，各个歼灭敌人！”',
      summary: '依托广大解放区群众基础与灵活机动战略，从战略防御转入辽沈、淮海、平津三大决战，解放全中国。',
      stats: [99, 86, 96, 82, 99],
      spirits: ['★ 人民战争与运动战（行军与穿插优势）', '★ 军民团结（补给恢复与兵员动员加成）', '★ 十大军事原则（多方向合围协同强化）'],
      launch: () => window.ZhantuEntry?.startCivil('ccp', 'war1946', '毛泽东'),
    },
    {
      id: 'chiang', group: 'core', nationKey: 'roc', name: '蒋介石', nation: '中国国民政府 · 国军',
      theater: '国共内战主战场（1946–1950）', portrait: '../portraits/chiang-kai-shek.jpg',
      quote: '“精诚团结，固守要点，以优势海空火力掌握全局！”',
      summary: '坐拥全国主要大中城市、铁路枢纽、海空优势与美械精锐主力，统筹五大战略区稳固防线。',
      stats: [82, 90, 76, 88, 72],
      spirits: ['✦ 重点城市与铁路网控制优势', '✦ 空军轰炸与海运投送支援', '✦ 美械整编师重火力加成'],
      launch: () => window.ZhantuEntry?.startCivil('roc', 'war1946', '蒋介石'),
    },
    {
      id: 'churchill', group: 'core', nationKey: 'uk', name: '温斯顿·丘吉尔', nation: '大英帝国 · 不列颠联邦',
      theater: '二战全球战役（欧洲/北非/印缅）', portrait: '../portraits/winston-churchill.jpg',
      quote: '“我们将战斗在海滩，战斗在登陆场，永不投降！”',
      summary: '凭借皇家海军全球制海权、喷火战机防空网与北非第八集团军，守卫英伦并组织盟军反攻欧陆。',
      stats: [92, 86, 82, 89, 96],
      spirits: ['⚓ 皇家海军双洋制海权（海上补给 +35%）', '✈ 雷达网与本土防空截击加成', '🛡 永不屈服（本土防御韧性提升）'],
      launch: () => window.ZhantuEntry?.startWW2('uk', 'ww2-1940-britain', '温斯顿·丘吉尔'),
    },
    {
      id: 'stalin', group: 'core', nationKey: 'ussr', name: '约瑟夫·斯大林', nation: '苏维埃社会主义共和国联盟',
      theater: '二战全球战役（苏德东线/远东）', portrait: '../portraits/joseph-stalin.jpg',
      quote: '“我们的事业是正义的，敌人必将被粉碎，胜利属于我们！”',
      summary: '依托乌拉尔大后方军工产能、主力坦克钢铁洪流与喀秋莎火箭炮群，在东线顶住闪电战并反攻柏林。',
      stats: [94, 96, 84, 95, 92],
      spirits: ['☭ 卫国战争总动员（人力与恢复 +35%）', '🏭 乌拉尔后方工业大转移', '🔥 大纵深战役与重炮齐射体系'],
      launch: () => window.ZhantuEntry?.startWW2('ussr', 'ww2-1941-barbarossa', '约瑟夫·斯大林'),
    },
    {
      id: 'roosevelt', group: 'core', nationKey: 'usa', name: '富兰克林·罗斯福', nation: '美利坚合众国',
      theater: '二战全球战役（太平洋/西欧）', portrait: '../portraits/franklin-roosevelt.jpg',
      quote: '“我们唯一恐惧的，就是恐惧本身。民主兵工厂将倾力出击！”',
      summary: '坐拥全球最强工业产能与双洋航母特混舰队，通过租借法案支援盟国，以跳岛战术与登陆决胜两大洋。',
      stats: [96, 95, 90, 99, 91],
      spirits: ['★ 民主兵工厂（军工产出 +45%）', '⚓ 太平洋快速航母特混舰队', '📦 租借法案全球后勤总库'],
      launch: () => window.ZhantuEntry?.startWW2('usa', 'ww2-1941-pacific', '富兰克林·罗斯福'),
    },
    {
      id: 'degaulle', group: 'core', nationKey: 'fra', name: '夏尔·戴高乐', nation: '法兰西共和国 · 自由法国',
      theater: '二战全球战役（西欧/北非）', portrait: '../portraits/charles-de-gaulle.jpg',
      quote: '“法国输掉了一场战役，但没有输掉整场战争！”',
      summary: '高举洛林十字旗重整自由法国装甲兵团与海外殖民地部队，联合盟军光复巴黎、重建法兰西荣耀。',
      stats: [86, 80, 84, 76, 94],
      spirits: ['⚜ 自由法国抵抗火种（士气与抵抗加成）', '🛡 马奇诺与本土纵深防御', '⚔ 装甲纵队快速反击'],
      launch: () => window.ZhantuEntry?.startWW2('fra', 'ww2-1940', '夏尔·戴高乐'),
    },
    {
      id: 'tojo', group: 'core', nationKey: 'jpn', name: '东条英机', nation: '大日本帝国',
      theater: '二战全球战役（太平洋/东亚）', portrait: '../portraits/hideki-tojo.jpg',
      quote: '“把握战机，以联合舰队与精锐陆军迅速掌控西太平洋！”',
      summary: '指挥联合舰队航空母舰群与零式战机争夺西太平洋制海制空权，面对多线漫长补给线的严峻考验。',
      stats: [78, 84, 86, 72, 82],
      spirits: ['⚓ 联合舰队早期机动突袭优势', '✈ 零式长程制空与航空突击', '⚔ 孤岛要塞顽强固守'],
      launch: () => window.ZhantuEntry?.startWW2('jpn', 'ww2-1941-pacific', '东条英机'),
    },

    // ── 中国人民解放军 · 元帅与名将 ──
    {
      id: 'zhude', group: 'pla', nationKey: 'ccp', name: '朱德', nation: '人民解放军总司令 · 元帅',
      theater: '全国解放战争全战区', portrait: '../portraits/zhu-de.jpg',
      quote: '“全军统一意志，大兵团协同推进，夺取全国胜利！”',
      summary: '中国人民解放军总司令，统揽全军战略部署、后勤整训与军工建设。',
      stats: [98, 86, 84, 92, 98],
      spirits: ['★ 红军与解放军之父（全军组织度恢复提升）', '★ 大兵团统筹协调'],
      launch: () => window.ZhantuEntry?.startCivil('ccp', 'war1946', '朱德'),
    },
    {
      id: 'pengdehuai', group: 'pla', nationKey: 'ccp', name: '彭德怀', nation: '西北野战军 / 志愿军 · 元帅',
      theater: '西北战场 · 抗美援朝', portrait: '../portraits/peng-dehuai.jpg',
      quote: '“谁敢横刀立马，唯我彭大将军！”',
      summary: '以两万余兵力在陕北拖住十倍敌军，抗美援朝出任志愿军司令员兼政委，打退联合军攻势。',
      stats: [95, 92, 94, 80, 99],
      spirits: ['★ 刚毅果敢（逆境反击与山地战强化）', '★ 运动歼敌大师'],
      launch: () => window.ZhantuEntry?.startCivil('ccp', 'northwest', '彭德怀'),
    },
    {
      id: 'linbiao', group: 'pla', nationKey: 'ccp', name: '林彪', nation: '东北野战军 / 四野 · 元帅',
      theater: '辽沈战役 · 平津战役', portrait: '../portraits/lin-biao.jpg',
      quote: '“一点两面、三三制、四快一慢，打锦州关门打狗！”',
      summary: '率东北野战军横扫白山黑水，百万大军入关并一路南下至海南岛。',
      stats: [97, 94, 95, 86, 90],
      spirits: ['★ 辽沈大决战统帅（重炮攻坚与包抄加成）', '★ 大兵团长途奔袭'],
      launch: () => window.ZhantuEntry?.startCivil('ccp', 'liaoshen', '林彪'),
    },
    {
      id: 'liubocheng', group: 'pla', nationKey: 'ccp', name: '刘伯承', nation: '中原野战军 / 二野 · 元帅',
      theater: '挺进大别山 · 淮海战役', portrait: '../portraits/liu-bocheng.jpg',
      quote: '“狭路相逢勇者胜！”',
      summary: '当代军神，千里跃进大别山揭开战略反攻序幕，与三野协同打赢淮海决战。',
      stats: [98, 88, 94, 82, 94],
      spirits: ['★ 战术穿插与夜战专家', '★ 千里跃进（补给不足下仍保持高组织度）'],
      launch: () => window.ZhantuEntry?.startCivil('ccp', 'huaihai', '刘伯承'),
    },
    {
      id: 'helong', group: 'pla', nationKey: 'ccp', name: '贺龙', nation: '西北军区 · 元帅',
      theater: '晋绥与西南战区', portrait: '../portraits/he-long.jpg',
      quote: '“两把菜刀闹革命，打通大西南！”',
      summary: '晋绥与西北军区主要领导人，后率十八兵团入川解放大西南。',
      stats: [90, 86, 88, 88, 96],
      spirits: ['★ 军民后勤保障强化', '★ 坚韧山地攻坚'],
      launch: () => window.ZhantuEntry?.startCivil('ccp', 'war1946', '贺龙'),
    },
    {
      id: 'chenyi', group: 'pla', nationKey: 'ccp', name: '陈毅', nation: '华东野战军 / 三野 · 元帅',
      theater: '淮海战役 · 渡江战役', portrait: '../portraits/chen-yi.jpg',
      quote: '“百万雄师过大江，解放南京！”',
      summary: '与粟裕搭档统率华东野战军，转战鲁南、孟良崮、淮海与上海，军政兼优。',
      stats: [94, 92, 90, 90, 96],
      spirits: ['★ 华东主战场统帅', '★ 民工支前与渡江协同加成'],
      launch: () => window.ZhantuEntry?.startCivil('ccp', 'huaihai', '陈毅'),
    },
    {
      id: 'luoronghuan', group: 'pla', nationKey: 'ccp', name: '罗荣桓', nation: '东北野战军政委 · 元帅',
      theater: '辽沈战役 · 平津战役', portrait: '../portraits/luo-ronghuan.jpg',
      quote: '“政治工作是我军的生命线！”',
      summary: '东北野战军与四野政治委员，保障百万大军团结与战斗力持续提升。',
      stats: [95, 80, 82, 92, 99],
      spirits: ['★ 军政双全（政治点增长与士气恢复 +25%）'],
      launch: () => window.ZhantuEntry?.startCivil('ccp', 'liaoshen', '罗荣桓'),
    },
    {
      id: 'xuxiangqian', group: 'pla', nationKey: 'ccp', name: '徐向前', nation: '华北第一兵团 · 元帅',
      theater: '晋中与太原战役', portrait: '../portraits/xu-xiangqian.jpg',
      quote: '“以少胜多，强攻太原坚城！”',
      summary: '以地方部队起家连克运城、临汾、晋中与太原，擅长攻坚战与山地围点打援。',
      stats: [95, 90, 88, 82, 94],
      spirits: ['★ 攻坚破垒专家（对堡垒城防伤害 +20%）'],
      launch: () => window.ZhantuEntry?.startCivil('ccp', 'war1946', '徐向前'),
    },
    {
      id: 'nierongzhen', group: 'pla', nationKey: 'ccp', name: '聂荣臻', nation: '华北军区 · 元帅',
      theater: '华北战区 · 平津战役', portrait: '../portraits/nie-rongzhen.jpg',
      quote: '“稳固华北根据地，配合东北主力合围平津！”',
      summary: '长期主持晋察冀与华北军区军政与后勤，也是新中国国防科技重要奠基人。',
      stats: [93, 84, 82, 96, 92],
      spirits: ['★ 华北兵工与科研加速'],
      launch: () => window.ZhantuEntry?.startCivil('ccp', 'pingjin', '聂荣臻'),
    },
    {
      id: 'yejianying', group: 'pla', nationKey: 'ccp', name: '叶剑英', nation: '中央军委总参谋长 · 元帅',
      theater: '北平和平解放 · 解放华南', portrait: '../portraits/ye-jianying.jpg',
      quote: '“吕端大事不糊涂，运筹帷幄决胜千里。”',
      summary: '长期担任军委总参谋长，参与北平和平接管并挥师解放两广与海南。',
      stats: [96, 82, 86, 90, 94],
      spirits: ['★ 参谋统筹（作战计划准备速度 +25%）'],
      launch: () => window.ZhantuEntry?.startCivil('ccp', 'pingjin', '叶剑英'),
    },
    {
      id: 'suyu', group: 'pla', nationKey: 'ccp', name: '粟裕', nation: '华东野战军代司令 · 大将',
      theater: '苏中 · 孟良崮 · 淮海战役', portrait: '../portraits/su-yu.jpg',
      quote: '“敢打大仗、恶仗、歼灭战！”',
      summary: '七战七捷、孟良崮全歼整74师、豫东大捷与淮海决战的核心战役指挥官。',
      stats: [98, 94, 98, 80, 94],
      spirits: ['★ 大歼灭战之神（包围歼敌效率极高）'],
      launch: () => window.ZhantuEntry?.startCivil('ccp', 'huaihai', '粟裕'),
    },
    {
      id: 'xiaojinguang', group: 'pla', nationKey: 'ccp', name: '萧劲光', nation: '东野第1兵团 / 海军司令 · 大将',
      theater: '长春围困 · 人民海军建设', portrait: '../portraits/xiao-jinguang.jpg',
      quote: '“建设一支强大的人民海军！”',
      summary: '主持长春围困并促成守军起义，新中国首任海军司令员。',
      stats: [90, 84, 82, 88, 92],
      spirits: ['★ 围城劝降与跨海登陆专家'],
      launch: () => window.ZhantuEntry?.startCivil('ccp', 'changchun', '萧劲光'),
    },

    // ── 国军名将与各战区司令 ──
    {
      id: 'baichongxi', group: 'roc', nationKey: 'roc', name: '白崇禧', nation: '国军华中剿总司令 · 一级上将',
      theater: '华中战场 · 四平', portrait: '../portraits/bai-chongxi-1947.jpg',
      quote: '“以机动主力把握战机，稳固华中防线。”',
      summary: '素有“小诸葛”之称，统率桂系精锐与华中主力，精通大兵团机动与防御反击。',
      stats: [92, 86, 90, 82, 82],
      spirits: ['✦ 华中机动指挥（部队反应与行军加成）'],
      launch: () => window.ZhantuEntry?.startCivil('roc', 'war1946', '白崇禧'),
    },
    {
      id: 'weiliuhuang', group: 'roc', nationKey: 'roc', name: '卫立煌', nation: '东北剿总司令 · 上将',
      theater: '辽沈战役', portrait: '../portraits/wei-lihuang.jpg',
      quote: '“集中重兵固守沈阳锦州要点！”',
      summary: '曾率中国远征军反攻滇西，1948 年出任东北剿总司令。',
      stats: [86, 88, 76, 84, 78],
      spirits: ['✦ 重装要点防御加成'],
      launch: () => window.ZhantuEntry?.startCivil('roc', 'liaoshen', '卫立煌'),
    },
    {
      id: 'duyuming', group: 'roc', nationKey: 'roc', name: '杜聿明', nation: '徐州剿总副总司令 · 中将',
      theater: '东北 · 淮海战役', portrait: '../portraits/du-yuming.jpg',
      quote: '“统筹机械化兵团突击！”',
      summary: '中国机械化装甲兵先驱，曾指挥昆仑关大捷与远征军，转战东北与淮海。',
      stats: [88, 90, 86, 82, 78],
      spirits: ['✦ 装甲与机械化集群指挥'],
      launch: () => window.ZhantuEntry?.startCivil('roc', 'huaihai', '杜聿明'),
    },
    {
      id: 'fuzuoyi', group: 'roc', nationKey: 'roc', name: '傅作义', nation: '华北剿总司令 · 上将',
      theater: '平津战役', portrait: '../portraits/fu-zuoyi.jpg',
      quote: '“顺应大势，护佑古都北平免遭战火。”',
      summary: '抗日名将（五原大捷），1948 年统率华北重兵，最终促成北平和平解放。',
      stats: [90, 84, 86, 84, 84],
      spirits: ['✦ 华北骑兵与要点守备'],
      launch: () => window.ZhantuEntry?.startCivil('roc', 'pingjin', '傅作义'),
    },
    {
      id: 'sunliren', group: 'roc', nationKey: 'roc', name: '孙立人', nation: '新一军军长 · 上将',
      theater: '四平 · 东北战场', portrait: '../portraits/sun-li-jen.jpg',
      quote: '“以全美械精锐练就劲旅！”',
      summary: '印缅远征军名将（仁安羌大捷），统率全美械新一军转战东北。',
      stats: [90, 92, 88, 86, 86],
      spirits: ['✦ 美械步炮协同精锐'],
      launch: () => window.ZhantuEntry?.startCivil('roc', 'siping', '孙立人'),
    },
    {
      id: 'xueyue', group: 'roc', nationKey: 'roc', name: '薛岳', nation: '湘鄂粤战区司令 · 一级上将',
      theater: '华南与海南防卫', portrait: '../portraits/xue-yue.jpg',
      quote: '“天炉战法，重创来犯之敌！”',
      summary: '抗战期间三次长沙会战重创日军，后负责华南与海南防务。',
      stats: [92, 86, 84, 80, 86],
      spirits: ['✦ 纵深防线天炉战法'],
      launch: () => window.ZhantuEntry?.startCivil('roc', 'war1946', '薛岳'),
    },

    // ── 二战列强名将与司令 ──
    {
      id: 'eisenhower', group: 'ww2', nationKey: 'usa', name: '艾森豪威尔', nation: '盟军欧洲战区最高司令（美国）',
      theater: '西欧登陆 · 霸王行动', portrait: '../portraits/dwight-eisenhower.jpg',
      quote: '“伟大的十字军东征已经开始，我们绝不接受任何低于全胜的结果！”',
      summary: '盟军远征军最高司令，统筹美英法加多国大兵团完成北非登陆与诺曼底登陆。',
      stats: [98, 92, 88, 96, 94],
      spirits: ['★ 跨海多国联合登陆统筹大师'],
      launch: () => window.ZhantuEntry?.startWW2('usa', 'ww2-1944-dday', '艾森豪威尔'),
    },
    {
      id: 'macarthur', group: 'ww2', nationKey: 'usa', name: '麦克阿瑟', nation: '西南太平洋盟军总司令（美国）',
      theater: '太平洋跳岛 · 仁川登陆', portrait: '../portraits/douglas-macarthur.jpg',
      quote: '“我将回来！”',
      summary: '西南太平洋战区总司令，主导“蛙跳战术”反攻菲律宾与日本本土。',
      stats: [90, 90, 92, 92, 88],
      spirits: ['★ 太平洋蛙跳两栖突袭'],
      launch: () => window.ZhantuEntry?.startWW2('usa', 'ww2-1941-pacific', '麦克阿瑟'),
    },
    {
      id: 'patton', group: 'ww2', nationKey: 'usa', name: '乔治·巴顿', nation: '美第3集团军司令（美国）',
      theater: '西西里 · 西欧装甲穿插', portrait: '../portraits/george-patton.jpg',
      quote: '“进攻，再进攻，永远不要停止前进的履带！”',
      summary: '以闪电般高速装甲穿插横扫西欧战场，解放法国并突入德国腹地。',
      stats: [88, 94, 99, 86, 95],
      spirits: ['★ 装甲矛头（坦克突破与行军速度 +25%）'],
      launch: () => window.ZhantuEntry?.startWW2('usa', 'ww2-1944-dday', '乔治·巴顿'),
    },
    {
      id: 'nimitz', group: 'ww2', nationKey: 'usa', name: '尼米兹', nation: '美太平洋舰队总司令 · 海军五星上将',
      theater: '中途岛 · 太平洋海战', portrait: '../portraits/chester-nimitz.jpg',
      quote: '“中途岛的胜利属于每一艘坚守岗位的战舰。”',
      summary: '指挥美国太平洋舰队赢下中途岛、瓜岛与莱特湾海战，掌握整个太平洋制海权。',
      stats: [96, 94, 92, 94, 94],
      spirits: ['⚓ 航母特混舰队海空决战大师'],
      launch: () => window.ZhantuEntry?.startWW2('usa', 'ww2-1941-pacific', '尼米兹'),
    },
    {
      id: 'zhukov', group: 'ww2', nationKey: 'ussr', name: '格奥尔基·朱可夫', nation: '苏联红军副最高统帅 · 元帅',
      theater: '莫斯科 · 斯大林格勒 · 柏林', portrait: '../portraits/georgy-zhukov.jpg',
      quote: '“没有莫斯科的退路，每一寸土地都是防线！”',
      summary: '苏联头号名将，依次扭转列宁格勒、莫斯科、斯大林格勒与库尔斯克战局，最终受降柏林。',
      stats: [98, 98, 94, 92, 96],
      spirits: ['☭ 红军钢铁反攻矛头（重装突破与炮火加成）'],
      launch: () => window.ZhantuEntry?.startWW2('ussr', 'ww2-1941-barbarossa', '格奥尔基·朱可夫'),
    },
    {
      id: 'rokossovsky', group: 'ww2', nationKey: 'ussr', name: '罗科索夫斯基', nation: '白俄罗斯第1/第2方面军 · 元帅',
      theater: '巴格拉季昂行动', portrait: '../portraits/konstantin-rokossovsky.jpg',
      quote: '“用双钳闪击粉碎中央集团军群！”',
      summary: '主持斯大林格勒天王星围歼与巴格拉季昂大反攻，苏联双元帅勋章得主。',
      stats: [96, 94, 96, 88, 94],
      spirits: ['☭ 大纵深双钳合围专家'],
      launch: () => window.ZhantuEntry?.startWW2('ussr', 'ww2-1941-barbarossa', '罗科索夫斯基'),
    },
    {
      id: 'montgomery', group: 'ww2', nationKey: 'uk', name: '蒙哥马利', nation: '英第8集团军 / 第21集团军群 · 元帅',
      theater: '阿拉曼 · 诺曼底', portrait: '../portraits/bernard-montgomery.jpg',
      quote: '“充足准备，稳扎稳打，一举摧垮非洲军团！”',
      summary: '在阿拉曼大败隆美尔非洲军团，随后指挥盟军第21集团军群实施诺曼底登陆。',
      stats: [92, 92, 82, 92, 90],
      spirits: ['🛡 稳健协同炮火与后勤专家'],
      launch: () => window.ZhantuEntry?.startWW2('uk', 'ww2-1942-africa', '蒙哥马利'),
    },
    {
      id: 'yamamoto', group: 'ww2', nationKey: 'jpn', name: '山本五十六', nation: '日本联合舰队司令长官',
      theater: '珍珠港 · 太平洋海战', portrait: '../portraits/isoroku-yamamoto.jpg',
      quote: '“以舰载航空兵集中突袭制海！”',
      summary: '主导联合舰队航母航空兵集中使用，对太平洋海战格局产生深远影响。',
      stats: [90, 92, 92, 80, 86],
      spirits: ['⚓ 航空母舰远程突袭编队'],
      launch: () => window.ZhantuEntry?.startWW2('jpn', 'ww2-1941-pacific', '山本五十六'),
    },
  ];

  const TABS = [
    { id: 'core', label: '核心统帅（7人）' },
    { id: 'pla', label: '解放军元帅与纵队司令' },
    { id: 'roc', label: '国军战区与兵团司令' },
    { id: 'ww2', label: '二战与朝战中外名将' },
  ];

  function resolvePortraitUrl(name, fallbackFile) {
    const map = window.CivilWarPortraits || {};
    const hit = map[name];
    const file = (hit && hit.file) || (fallbackFile ? (fallbackFile.includes('/') ? fallbackFile : `portraits/${fallbackFile}`) : '');
    if (!file) return '../portraits/zhu-de.jpg';
    return file.startsWith('..') ? file : `../${file}`;
  }

  function hashStats(name, base = 80) {
    let h = 0;
    for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) | 0;
    const pick = (off) => Math.min(96, Math.max(72, base + (((Math.abs(h >> off)) % 17) - 5)));
    return [pick(0), pick(3), pick(6), pick(9), pick(12)];
  }

  const CIVIL_LEADER_QUOTES = {
    毛泽东: '“打得赢就打，打不赢就走，以运动战歼灭敌人有生力量！”',
    李天佑: '“第1纵队顶上去！硬仗恶仗由我们东野头等主力来扛！”',
    刘震: '“第2纵队勇猛穿插，直扑锦州外围与辽西决战战场！”',
    韩先楚: '“哪里有战机就往哪里猛插，旋风扫敌不给敌人喘息之机！”',
    吴克华: '“第4纵队誓死钉在塔山阵地，决不放一兵一卒越过防线！”',
    万毅: '“第5纵队严密合围辽西通道，断绝敌主力南逃去路！”',
    黄永胜: '“第6纵队全线勇猛追击，从黑山直打到大江以南！”',
    邓华: '“第7纵队破城南侧要隘，再率重兵挥师跨海解放海南！”',
    段苏权: '“第8纵队卡死锦州交通咽喉，配合兄弟部队瓮中捉鳖！”',
    詹才芳: '“第9纵队撕开城防缺口，直插营口截断敌军海上退路！”',
    梁兴初: '“第10纵队死守黑山大虎山，牢牢堵住廖耀湘东进西退！”',
    贺晋年: '“第11纵队牵制锦西东援兵团，全力掩护主攻方向侧翼！”',
    匡裕民: '“炮兵纵队全炮齐射，用钢铁火力把坚城城防轰开缺口！”',
    杨勇: '“中野1纵攻坚夺隘，挥师南进直入黔滇川大西南腹地！”',
    陈赓: '“陈谢兵团机动破袭豫西，穿插淮海并远征两广与云南！”',
    王近山: '“第6纵队专挑硬仗和尖刀任务打，狭路相逢勇猛冲杀！”',
    叶飞: '“华野1纵痛击碾庄圩，大军挺进福建解放福州与厦门！”',
    许世友: '“攻破济南坚城再守胶东，山东兵团敢啃最硬的骨头！”',
    王建安: '“第8纵队紧咬敌尾不放松，横扫江浙并进击舟山群岛！”',
    张宗逊: '“西野1纵驰骋陕甘宁黄土高原，青化砭沙家店再克兰州！”',
    王震: '“大军翻越祁连克西宁，千里挺进天山将红旗插到新疆！”',
    许光达: '“第2兵团强攻沈家岭、狗娃山，一举砸开兰州城门！”',
    杨得志: '“第19兵团新保安围歼守敌，西进宁夏扫清西北残敌！”',
    钟伟: '“只要发现敌踪就坚决咬住不放，打乱仗也能打出大胜仗！”',
    马仁兴: '“保安第1旅迎难血战四平街，用生命打开东北决战通道！”',
    蒋介石: '“全国海陆空军协力戡乱，确保主要都会与铁路动脉畅通！”',
    范汉杰: '“严守锦州南北核心工事，固待东西两路主力火速会师！”',
    侯镜如: '“第17兵团自葫芦岛抢滩强攻塔山，务求打通援锦走廊！”',
    廖耀湘: '“第9兵团全美械主力西出新立屯，力图解围并夺占辽西！”',
    郑洞国: '“立足长春筑垒顽强固守，维系东北战局最后支撑点！”',
    曾泽生: '“滇军第60军认清抗战与和平大义，在长春毅然举义！”',
    李鸿: '“新7军孤悬长春难以为继，顺应官兵心愿放下武器！”',
    周福成: '“第8兵团奉命扼守沈阳外围据点，稳定北宁线后方枢纽！”',
    黄百韬: '“第7兵团在碾庄连村构筑环形工事，竭力顶住四面合围！”',
    黄维: '“第12兵团轻装兼程急援徐州，集中主力力破双堆集阻截！”',
    董其武: '“顺应民心大势保全绥远生灵，通电举义和平改编部队！”',
    阎锡山: '“依托太原盆地千座碉堡群与兵工厂，与晋绥军决战到底！”',
    王耀武: '“竭力统合济南城廓内外防务，统筹整编师阻击东线合围！”',
    吴化文: '“济南战局已定大义所归，率整编96军阵前举义向光明！”',
    李宗仁: '“重振桂系与华中军政体系，力图收拢江淮防线稳住局面！”',
    余汉谋: '“依托粤省山川海港构筑珠江口与广州外围多道防线！”',
    刘文辉: '“川康大局已明，联合川西将领彭县联名通电起义迎解放！”',
    邓锡侯: '“体察百姓厌战渴望和平，统率川军第95军系携手起义！”',
    杨森: '“第20军驻守川东重庆江防要冲，力图掩护西南撤退通道。”',
    卢汉: '“昆明通电举义响应全国解放，保境安民护佑春城安宁！”',
    余程万: '“第26军依托滇南山岭险要收拢部队，严密戒备边陲通道。”',
    胡宗南: '“关中乃大西北门户，集结重兵扼守潼关、西安与宝鸡一线！”',
    裴昌会: '“第7兵团撤出关中南入川北，终认清大势率部通电起义！”',
    马步芳: '“集结青马精锐骑步兵团，凭黄河天险与兰州南山据点死战！”',
    马继援: '“第82军驻守兰州沈家岭制高点，依托山梁阵地竭力阻击！”',
    马鸿逵: '“依托宁夏银川与黄河渡口工事，严防西路大军长驱直入！”',
    马敦静: '“第11军扼守中宁与金积堡要隘，统辖宁马兵团固守待变！”',
    陶峙岳: '“率驻疆七万余官兵和平起义，保全新疆千里边防安靖！”',
    阿沛·阿旺晋美: '“着眼民族团结与长久安宁，促成西藏全境走向和平解放！”',
    陈明仁: '“曾苦守四平血战到底，终在长沙携手程潜率第1兵团举义！”',
    刘翰东: '“率辽北省保安团队协防四平初战铁路要冲，听候大军调遣。”',
  };

  const CIVIL_LEADER_BIO_EXTRAS = {
    万毅: '东北野战军第5纵队（第42军）首任司令员，指挥所部参与四保临江、辽西围歼与平津战役。',
    黄永胜: '东北野战军第6纵队（第43军）司令员，率部参加辽西会战、平津战役并渡江南下直抵海南。',
    邓华: '东北野战军第7纵队（第44军）司令员，指挥第7纵队攻占锦州南关，后统率渡海兵团解放海南岛。',
    段苏权: '东北野战军第8纵队（第45军）司令员，率部执行锦州外围封锁、辽西会战并参与天津攻坚。',
    詹才芳: '东北野战军第9纵队（第46军）司令员，指挥第9纵队突破锦州东关并解放重镇营口。',
    许世友: '华东野战军山东兵团司令员，抗日时期多次粉碎敌寇扫荡，1948年指挥攻克重防坚城济南。',
    王建安: '华东野战军第8纵队（第7兵团）司令员，先后参与鲁南、孟良崮、济南、淮海及浙江舟山战役。',
    周福成: '国民革命军第8兵团兼第53军司令官，1948年负责统率东北系及部分守军担负沈阳卫戍重任。',
    余程万: '国民革命军第26军军长，曾因常德会战闻名中外，后率部驻防滇南大理、蒙自一带参与滇南战役。',
    刘翰东: '国民政府辽北省政府主席，1946年3月率保安团队驻守战略枢纽四平，参与四平初次交战防御。',
  };

  function buildFullRoster() {
    const list = [...ROSTER];
    const seen = new Set(ROSTER.map((r) => `${r.group}:${r.name}`));
    const seenNonCoreName = new Set(ROSTER.filter((r) => r.group !== 'core').map((r) => r.name));

    // 1. 导入国共内战全量 71 位司令、兵团司令与纵队长官
    const civilLeaders = window.CivilWarData?.leaders || [];
    for (const l of civilLeaders) {
      const name = (l.name || l[1] || '').trim();
      if (!name || seenNonCoreName.has(name)) continue;
      const side = l.side || l[2] || 'ccp';
      const group = side === 'ccp' ? 'pla' : 'roc';
      if (seen.has(`${group}:${name}`)) continue;
      seen.add(`${group}:${name}`);
      seenNonCoreName.add(name);
      const role = l.title || l.role || l[3] || (side === 'ccp' ? '人民解放军指挥员' : '国民革命军将领');
      const rawDesc = l.summary || l.bio || l[4] || `${role}，率领所属部队投身各条关键战线参与战略决战。`;
      const desc = CIVIL_LEADER_BIO_EXTRAS[name] || (rawDesc.length >= 22 ? rawDesc : `${rawDesc} 率部驰援关键战区承担攻坚守备任务。`);
      const scen = l.scenario || l[5] || 'war1946';
      const portrait = resolvePortraitUrl(name, l.portrait || l[6]);
      const quote = CIVIL_LEADER_QUOTES[name] || `“${name}统率${role}驰赴前线，誓以铁军纪律完成战区使命！”`;
      list.push({
        id: `ldr-${l.id || l[0] || name}`,
        group,
        nationKey: side === 'ccp' ? 'ccp' : 'roc',
        name,
        nation: `${side === 'ccp' ? '人民解放军' : '中国国民政府'} · ${role}`,
        theater: '国共内战全战区（纵队/兵团指挥）',
        portrait,
        quote,
        summary: desc,
        stats: hashStats(name, side === 'ccp' ? 84 : 80),
        spirits: [
          `${side === 'ccp' ? '★' : '✦'} ${role}`,
          '⚔ 统率所属纵队/兵团投入前线决战',
        ],
        launch: () => window.ZhantuEntry?.startCivil(side === 'ccp' ? 'ccp' : 'roc', scen, name),
      });
    }

    // 2. 补充抗美援朝与二战中外名将
    const extraForeign = [
      { name: '洪学智', nationKey: 'kw-pva', nation: '中国人民志愿军副司令员', theater: '抗美援朝全战区', quote: '“打不断、炸不烂的钢铁运输线！”', summary: '统筹志愿军后勤保障与兵团作战，建立起纵横北朝鲜的钢铁防空运输网粉碎敌军“绞杀战”。', side: 'kw-pva', scen: 'kw-1950-11' },
      { name: '秦基伟', nationKey: 'kw-pva', nation: '志愿军第15军军长', theater: '上甘岭战役', quote: '“人在阵地在，誓死守住上甘岭！”', summary: '指挥志愿军第15军在上甘岭寸土不让坚守43昼夜，顶住密集炮火打出志愿军顽强威名。', side: 'kw-pva', scen: 'kw-1952-10' },
      { name: '金日成', nationKey: 'kw-kpa', nation: '朝鲜人民军最高司令官', theater: '抗美援朝全战区', quote: '“保卫祖国每一寸山河！”', summary: '统帅朝鲜人民军主力在朝鲜半岛南北战线协同中国人民志愿军抗击联合国军攻势。', side: 'kw-kpa', scen: 'kw-1950-06' },
      { name: '李奇微', nationKey: 'kw-un', nation: '联合国军总司令 · 美军上将', theater: '抗美援朝中后期', quote: '“以机动防线与优势炮火协同推进。”', summary: '接替麦克阿瑟出任第8集团军与联合国军司令，在三八线一带组织多轮火力拉锯与反扑。', side: 'kw-un', scen: 'kw-1950-11' },
      { name: '范佛里特', nationKey: 'kw-un', nation: '美第8集团军司令', theater: '抗美援朝阵地战', quote: '“以高密度火力倾泻考验山地防线。”', summary: '在朝鲜战争中期起接掌第8集团军前线指挥，主导了上甘岭等多场高强度山头炮战攻防。', side: 'kw-un', scen: 'kw-1952-10' },
      { name: '白善烨', nationKey: 'kw-un', nation: '韩第1师师长 · 军团司令', theater: '洛东江 · 平壤方向', quote: '“守住防线核心高地。”', summary: '长期统率韩第1师与前线军团参与洛东江防御、北进穿插与中线山地拉锯防御作战。', side: 'kw-un', scen: 'kw-1950-09' },
      { name: '马歇尔', nationKey: 'usa', nation: '美国陆军参谋长 · 五星上将', theater: '二战全球战略总筹划', quote: '“胜利来自严谨的后勤与全球兵力投送。”', summary: '二战期间担任美国陆军参谋长，统筹盟军全球兵器产能、军官团选拔与欧亚两洋多线作战规划。', side: 'usa', scen: 'ww2-1944-dday' },
      { name: '哈尔西', nationKey: 'usa', nation: '南太平洋舰队 / 第3舰队司令 · 海军五星上将', theater: '瓜达尔卡纳尔 · 所罗门海战', quote: '“猛打、快打、打到底！”', summary: '在瓜达尔卡纳尔战役最危急时刻接掌南太平洋司令部，率航母与战列舰特混编队扭转所罗门战局。', side: 'usa', scen: 'ww2-1942-guadalcanal' },
      { name: '斯普鲁恩斯', nationKey: 'usa', nation: '第5舰队司令 · 海军上将', theater: '中途岛 · 马里亚纳塞班岛', quote: '“以精密航空索敌与战术纪律夺取制海权。”', summary: '指挥美军特混舰队在中途岛击沉四艘日军主力航母，后统率第5舰队赢下吉尔伯特与塞班岛马里亚纳海战。', side: 'usa', scen: 'ww2-1944-saipan' },
      { name: '科涅夫', nationKey: 'ussr', nation: '乌克兰第1方面军司令 · 苏联元帅', theater: '库尔斯克 · 柏林战役', quote: '“以强攻与炮兵集群碾碎防线！”', summary: '苏联名将，与朱可夫并肩先后赢得库尔斯克、维斯瓦-奥得河战役并从南翼合围解放布拉格与柏林。', side: 'ussr', scen: 'ww2_1941' },
      { name: '华西列夫斯基', nationKey: 'ussr', nation: '苏军总参谋长 · 远东总司令', theater: '斯大林格勒 · 远东八月风暴', quote: '“精密的战略合围决胜全局。”', summary: '策划斯大林格勒天王星反攻，1945年8月统率苏联远东军区百万大军发起八月风暴横扫关东军。', side: 'ussr', scen: 'ww2-1945-manchuria' },
      { name: '戈沃罗夫', nationKey: 'ussr', nation: '列宁格勒方面军司令 · 苏联元帅', theater: '列宁格勒保卫战', quote: '“以钢铁炮火打破九百天围困！”', summary: '炮兵科班出身的苏联元帅，擅长反炮兵与破防作战，统率列宁格勒方面军彻底解除九百天围困。', side: 'ussr', scen: 'ww2_1941' },
      { name: '阔日杜布', nationKey: 'ussr', nation: '苏联空军王牌 · 驻朝第64航空军司令', theater: '东线空战 · 米格走廊', quote: '“制空权属于敢于迎头冲锋的雄鹰！”', summary: '二战同盟国头号空战击坠王牌，后来又率第64歼击航空兵军在朝鲜上空驾驶喷气战机激战制空。', side: 'ussr', scen: 'ww2_1941' },
      { name: '亚历山大', nationKey: 'uk', nation: '地中海战区盟军最高司令 · 英国元帅', theater: '阿拉曼 · 突尼斯 · 西西里登陆', quote: '“联合英美诸军扫清北非与地中海航道！”', summary: '先后统率中东与地中海盟军总司令部，协调蒙哥马利与巴顿实现突尼斯合围并挥师西西里登陆意大利。', side: 'uk', scen: 'ww2-1943-sicily' },
      { name: '斯利姆', nationKey: 'uk', nation: '英第14集团军司令 · 陆军元帅', theater: '印缅战区 · 英帕尔反攻', quote: '“在丛林与季风中反败为胜！”', summary: '二战英联邦最杰出的地面战将领之一，指挥第14集团军赢下英帕尔战役并反攻收复缅甸全境。', side: 'uk', scen: 'ww2-1944-burma' },
      { name: '奥金莱克', nationKey: 'uk', nation: '英中东战区总司令', theater: '北非阿拉曼防线', quote: '“先稳住防线，再伺机反击。”', summary: '在北非最危急的第一次阿拉曼战役中果断稳住防线，阻挡住轴心国军队向苏伊士运河推进。', side: 'uk', scen: 'ww2-1942-africa' },
      { name: '勒克莱尔', nationKey: 'fra', nation: '自由法国第2装甲师师长 · 法国元帅', theater: '北非突尼斯 · 光复巴黎', quote: '“第2装甲师誓师光复巴黎！”', summary: '响应戴高乐号召率自由法国装甲部队从非洲乍得远征北非、率先杀回巴黎并直抵贝希特斯加登。', side: 'fra', scen: 'ww2-1943-tunisia' },
      { name: '朱安', nationKey: 'fra', nation: '自由法国远征军司令 · 法国元帅', theater: '突尼斯 · 西西里与意大利战役', quote: '“山地步兵将打开通向罗马的大门。”', summary: '二战自由法国驻意大利远征军司令，擅长高原山地穿插战术，指挥北非军团率先突破古斯塔夫防线。', side: 'fra', scen: 'ww2-1943-sicily' },
      { name: '古德里安', nationKey: 'ger', nation: '德装甲兵总监 · 一级上将', theater: '波兰 · 法国 · 东线闪电战', quote: '“坦克引擎就是装甲兵的武器！”', summary: '大纵深机械化集群核心理论家与前线指挥官，擅长集结装甲主力实施高机动深远突击穿插。', side: 'ger', scen: 'ww2_1940' },
      { name: '曼施坦因', nationKey: 'ger', nation: '德南方集团军群司令 · 元帅', theater: '阿登 · 克里米亚 · 哈尔科夫', quote: '“以机动反击寻找敌军防线破绽。”', summary: '曾参与策划西欧突击方案并主导哈尔科夫反击战，是二战时期以机动战役见长的德军集团军群司令。', side: 'ger', scen: 'ww2_1941' },
      { name: '隆美尔', nationKey: 'ger', nation: '德非洲军团司令 · 元帅', theater: '北非加查拉 · 托布鲁克', quote: '“沙漠战场上速度即是生命！”', summary: '以统帅德军非洲军团在北非沙漠驰骋而出名，擅长利用有限装甲力量迂回加查拉防线夺占托布鲁克。', side: 'ger', scen: 'ww2-1942-gazala' },
      { name: '凯塞林', nationKey: 'ger', nation: '德南方战区总司令 · 空军元帅', theater: '地中海 · 西西里与意大利防线', quote: '“依托山地河谷层层迟滞登陆盟军！”', summary: '曾参与不列颠空战与地中海海空协同指挥，1943年在西西里岛与意大利半岛组织山地逐次防御抗击盟军。', side: 'ger', scen: 'ww2-1943-sicily' },
      { name: '梅塞', nationKey: 'ita', nation: '意大利第1集团军司令 · 元帅', theater: '北非突尼斯 · 马雷斯防线', quote: '“依托马雷斯要塞坚守北非最后防线！”', summary: '意大利陆军公认最富实战素养的野战统帅，曾率军出战地中海并在突尼斯马雷斯防线组织顽强抗击。', side: 'ita', scen: 'ww2-1943-tunisia' },
      { name: '伦德施泰特', nationKey: 'ger', nation: '德西线总司令 · 元帅', theater: '波兰 · 法国 · 阿登', summary: '资深德军统帅，先后出任南方与西线最高司令，在西线战役与诺曼底防御中负责统辖重兵集团。', quote: '“稳控全局战线枢纽。”', side: 'ger', scen: 'ww2_1940' },
      { name: '博克', nationKey: 'ger', nation: '德中央集团军群司令 · 元帅', theater: '西欧 · 莫斯科战役', quote: '“集中装甲双翼合围。”', summary: '二战初期担任中央集团军群司令，率部从西线转向东线执行多场大兵团两翼向心合围战役。', side: 'ger', scen: 'ww2_1941' },
      { name: '南云忠一', nationKey: 'jpn', nation: '第一航空舰队司令长官 · 海军中将', theater: '珍珠港 · 印度洋 · 马里亚纳', quote: '“六艘航母集中突袭开战枢纽！”', summary: '率第一航空舰队（赤城、加贺、飞龙、苍龙、翔鹤、瑞鹤）奔袭珍珠港并横扫南洋印度洋，指挥多场太平洋航母交锋。', side: 'jpn', scen: 'ww2-1941-pacific' },
      { name: '山下奉文', nationKey: 'jpn', nation: '日本第14/第25方面军司令', theater: '马来亚 · 新加坡战役', quote: '“以快速机动穿透丛林防线。”', summary: '二战太平洋战争初期指挥日第25军沿马来半岛长途强袭新加坡，后期负责吕宋岛防务作战。', side: 'jpn', scen: 'ww2-1941-malaya' },
      { name: '栗林忠道', nationKey: 'jpn', nation: '马里亚纳与硫磺岛守备司令', theater: '塞班岛 · 硫磺岛防御', quote: '“依托坑道工事节节抗击。”', summary: '在太平洋岛屿防御战中改筑纵深地下坑道防御体系，在塞班岛外围与硫磺岛与优势美军展开激烈争夺。', side: 'jpn', scen: 'ww2-1944-saipan' },
    ];
    for (const ex of extraForeign) {
      if (seenNonCoreName.has(ex.name)) continue;
      seenNonCoreName.add(ex.name);
      const isPlaKw = ex.side === 'kw-pva';
      const group = isPlaKw ? 'pla' : 'ww2';
      list.push({
        id: `ext-${ex.name}`,
        group,
        nationKey: ex.nationKey || ex.side,
        name: ex.name,
        nation: ex.nation,
        theater: ex.theater,
        portrait: resolvePortraitUrl(ex.name),
        quote: ex.quote,
        summary: ex.summary,
        stats: hashStats(ex.name, 85),
        spirits: [`✦ ${ex.nation}`, `★ 活跃战区：${ex.theater}`],
        launch: () => {
          if (ex.side.startsWith('kw-')) {
            const kSide = (ex.side === 'kw-pva' || ex.side === 'kw-kpa') ? 'ccp' : 'roc';
            window.ZhantuEntry?.startKorea(kSide, ex.scen, ex.name);
          } else {
            const ww2ScenMap = {
              ww2_1940: 'ww2-1940',
              ww2_1941: ex.side === 'ussr' ? 'ww2-1941-barbarossa' : ex.side === 'ger' ? 'ww2-1941-barbarossa' : 'ww2-1941-pacific',
              ww2_1942: 'ww2-1942-africa',
              ww2_1944: 'ww2-1944-dday',
            };
            window.ZhantuEntry?.startWW2(ex.side, ww2ScenMap[ex.scen] || ex.scen, ex.name);
          }
        },
      });
    }
    return list;
  }

  function playIntroFanfare() {
    if (window.WarAudio) {
      window.WarAudio.play('splash');
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      const ctx = new AC();
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      const now = ctx.currentTime + 0.05;

      // 战鼓三连重击
      [0, 0.44, 0.92].forEach((offset, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(idx === 2 ? 108 : 88, now + offset);
        osc.frequency.exponentialRampToValueAtTime(32, now + offset + 0.38);
        gain.gain.setValueAtTime(0.45, now + offset);
        gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.42);
        osc.connect(gain).connect(ctx.destination);
        osc.start(now + offset);
        osc.stop(now + offset + 0.45);
      });

      // 冲锋军号铜管三音主旋律 + 宏大底音和弦
      [146.83, 220.0, 293.66, 369.99, 440.0].forEach((freq) => {
        const osc = ctx.createOscillator();
        const filter = ctx.createBiquadFilter();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(freq, now + 0.96);
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(420, now + 0.96);
        filter.frequency.linearRampToValueAtTime(1850, now + 1.75);
        filter.frequency.linearRampToValueAtTime(920, now + 3.15);
        gain.gain.setValueAtTime(0.001, now + 0.96);
        gain.gain.linearRampToValueAtTime(0.055, now + 1.38);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 3.25);
        osc.connect(filter).connect(gain).connect(ctx.destination);
        osc.start(now + 0.96);
        osc.stop(now + 3.3);
      });
    } catch {}
  }

  function startHoloBackdrop(canvas) {
    const ctx = canvas.getContext('2d');
    let raf = 0;
    let alive = true;
    let angle = 0;
    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener('resize', resize);

    const tick = () => {
      if (!alive) return;
      angle += 0.0035;
      const w = canvas.width, h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      // 1. 精密战略坐标暗网格
      ctx.strokeStyle = 'rgba(148, 178, 152, 0.06)';
      ctx.lineWidth = 1;
      const step = 64;
      for (let x = 0; x < w; x += step) {
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
      }
      for (let y = 0; y < h; y += step) {
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
      }

      // 2. 右下/中央全息旋转战略地球经纬圈 + 雷达扫描光束
      const cx = w * 0.56, cy = h * 0.54;
      const R = Math.min(w, h) * 0.42;

      ctx.strokeStyle = 'rgba(216, 178, 102, 0.14)';
      ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = 'rgba(130, 186, 156, 0.10)';
      for (const f of [0.38, 0.68]) {
        ctx.beginPath(); ctx.arc(cx, cy, R * f, 0, Math.PI * 2); ctx.stroke();
      }

      // 经线椭圆
      for (let i = 0; i < 6; i++) {
        const rx = Math.abs(Math.cos(angle + (i * Math.PI) / 6)) * R;
        ctx.beginPath();
        ctx.ellipse(cx, cy, Math.max(4, rx), R, 0, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(212, 174, 98, 0.08)';
        ctx.stroke();
      }

      // 雷达扫描扇形
      const sweep = angle * 2.2;
      const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, R);
      grad.addColorStop(0, 'rgba(224, 182, 92, 0.02)');
      grad.addColorStop(1, 'rgba(224, 182, 92, 0.14)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, R, sweep, sweep + 0.45);
      ctx.closePath();
      ctx.fill();

      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
    };
  }

  function startSparkAnimation(canvas) {
    const ctx = canvas.getContext('2d');
    let raf = 0;
    let alive = true;
    const sparks = [];
    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener('resize', resize);

    for (let i = 0; i < 64; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 1.0 + Math.random() * 4.0;
      sparks.push({
        x: canvas.width * 0.5, y: canvas.height * 0.44,
        vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd - 0.8,
        life: Math.random(), size: 1.4 + Math.random() * 2.4, warm: Math.random() > 0.3,
      });
    }

    const tick = () => {
      if (!alive) return;
      ctx.fillStyle = 'rgba(0, 0, 0, 0.24)';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      for (const p of sparks) {
        p.x += p.vx; p.y += p.vy; p.vy += 0.032; p.life += 0.012;
        if (p.life > 1) {
          const ang = Math.random() * Math.PI * 2, spd = 1.0 + Math.random() * 3.6;
          p.x = canvas.width * 0.5 + (Math.random() - 0.5) * 24;
          p.y = canvas.height * 0.44 + (Math.random() - 0.5) * 24;
          p.vx = Math.cos(ang) * spd; p.vy = Math.sin(ang) * spd - 0.6; p.life = 0;
        }
        const a = Math.max(0, 1 - p.life);
        ctx.fillStyle = p.warm ? `rgba(255, 206, 112, ${a})` : `rgba(226, 78, 48, ${a})`;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill();
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => { alive = false; cancelAnimationFrame(raf); window.removeEventListener('resize', resize); };
  }

  function buildDom(totalCount) {
    const root = document.createElement('div');
    root.id = 'zhantu-intro-root';
    root.innerHTML = `
      <section class="zi-splash" id="zi-splash">
        <canvas id="zi-sparks-canvas"></canvas>
        <div class="zi-splash-center">
          <div class="zi-logo-wrap">
            <img class="zi-logo-img" id="zi-splash-logo" src="../assets/zhantu-logo.png" alt="战图徽标">
          </div>
          <h1 class="zi-splash-title">战 图</h1>
          <p class="zi-splash-sub">风 云 激 荡 · 统 一 战 区</p>
        </div>
        <div class="zi-skip-tip" id="zi-skip-tip">点击画面或按任意键跳过片头</div>
      </section>

      <section class="zi-loading" id="zi-loading">
        <div class="zi-loading-box">
          <img class="zi-loading-logo" id="zi-loading-logo" src="../assets/zhantu-logo.png" alt="战图徽标">
          <p class="zi-loading-quote" id="zi-loading-quote">“兵者，国之大事，死生之地，存亡之道，不可不察也。”</p>
          <div class="zi-progress-track"><div class="zi-progress-fill" id="zi-progress-fill"></div></div>
          <div class="zi-loading-status" id="zi-loading-status">正在校核全球 711 座战略城镇与历史将领档案…</div>
        </div>
      </section>

      <section class="zi-lobby" id="zi-lobby">
        <canvas id="zi-holo-canvas"></canvas>
        <header class="zi-lobby-top">
          <div class="zi-lobby-brand">
            <img id="zi-lobby-logo" src="../assets/zhantu-logo.png" alt="战图徽标">
            <div>
              <h2>战图 · 统一战区指挥部</h2>
              <small>全息历史战略推演系统 · 国共内战 · 二战全球 · 抗美援朝</small>
            </div>
          </div>
          <div class="zi-lobby-top-actions">
            <button type="button" class="zi-btn" id="zi-btn-fullscreen">⛶ 全屏切换</button>
            <button type="button" class="zi-btn" id="zi-btn-quit">✕ 退出游戏</button>
          </div>
        </header>

        <div class="zi-lobby-main">
          <aside class="zi-nav">
            <div class="zi-nav-title">战略指挥入口</div>
            <button type="button" class="is-primary" id="zi-nav-leaders">⚔️ 统帅与名将点将台</button>
            <button type="button" id="zi-nav-tutorial">⚑ 新手教程（锦州教学）</button>
            <button type="button" id="zi-nav-continue">▶ 进入当前战局</button>
            <div class="zi-telemetry">
              <div>战略节点：<strong>711 座实景城镇</strong></div>
              <div>历史档案：<strong>${totalCount} 位历史名将</strong></div>
              <div>立体兵模：<strong>立体写实军团兵模</strong></div>
              <div>跨区推演：<strong>内战 / 二战 / 朝战</strong></div>
            </div>
            <div class="zi-nav-tip">
              点选右侧任意历史统帅、兵团司令或纵队长官即可查看档案并出征。<br>
              点击右上<strong>全屏切换</strong>按钮可随时开启全屏视角。
            </div>
          </aside>

          <main class="zi-roster-wrap">
            <div class="zi-roster-head">
              <div class="zi-tabs" id="zi-tabs"></div>
              <div class="zi-roster-tools">
                <input type="search" id="zi-roster-search" class="zi-search" placeholder="搜索将领姓名 / 纵队番号…" autocomplete="off">
                <span class="zi-roster-count" id="zi-roster-count"></span>
              </div>
            </div>
            <div class="zi-leader-grid" id="zi-leader-grid"></div>
          </main>

          <aside class="zi-detail" id="zi-detail"></aside>
        </div>

        <footer class="zi-lobby-foot">
          <span>战图桌面战略终端 · 历史档案库与全息沙盘</span>
          <span>已收录全量统帅、兵团司令、纵队长官及中外名将历史肖像</span>
        </footer>
      </section>
    `;
    document.body.appendChild(root);
    return root;
  }

  function initIntro(opts = {}) {
    if (document.getElementById('zhantu-intro-root')) return;
    const ALL_ROSTER = buildFullRoster();
    const root = buildDom(ALL_ROSTER.length);
    if (opts.skipSplash) root.hidden = true;
    const closeLegacyDialog = () => {
      const dlg = document.querySelector('dialog[open]');
      if (dlg && !root.hidden) { try { dlg.close(); } catch {} }
    };
    if (!opts.skipSplash) closeLegacyDialog();

    const splash = root.querySelector('#zi-splash');
    const loading = root.querySelector('#zi-loading');
    const lobby = root.querySelector('#zi-lobby');
    const tabsEl = root.querySelector('#zi-tabs');
    const searchEl = root.querySelector('#zi-roster-search');
    const countEl = root.querySelector('#zi-roster-count');
    const grid = root.querySelector('#zi-leader-grid');
    const detail = root.querySelector('#zi-detail');
    const fill = root.querySelector('#zi-progress-fill');
    const statusText = root.querySelector('#zi-loading-status');
    const quoteText = root.querySelector('#zi-loading-quote');

    let activeGroup = 'core';
    let queryText = '';
    let selected = ALL_ROSTER[0];
    let guardTimer = setInterval(closeLegacyDialog, 120);

    const FLAG_BY_NATION = {
      ussr: { src: '../assets/flags/ussr.svg', label: '苏维埃社会主义共和国联盟' },
      uk: { src: '../assets/flags/uk.svg', label: '大英帝国与英联邦' },
      usa: { src: '../assets/flags/usa.svg', label: '美利坚合众国' },
      fra: { src: '../assets/flags/france.svg', label: '法兰西共和国' },
      jpn: { src: '../assets/flags/japan.svg', label: '大日本帝国' },
      ger: { src: '../assets/flags/germany.svg', label: '德国' },
      ita: { src: '../assets/flags/italy.svg', label: '意大利王国' },
      'kw-un': { src: '../assets/flags/un.svg', label: '联合国军' },
      roc: { src: '../assets/flags/roc.svg', label: '中国国民政府' },
      ccp: { src: '../assets/flags/ccp.svg', label: '中国人民解放军' },
      'kw-pva': { src: '../assets/flags/ccp.svg', label: '中国人民志愿军' },
      'kw-kpa': { src: '../assets/flags/ccp.svg', label: '朝鲜人民军（中朝联合部队）' },
    };

    const resolveLeaderFlag = (l) => {
      if (l.nationKey && FLAG_BY_NATION[l.nationKey]) {
        return FLAG_BY_NATION[l.nationKey];
      }
      const txt = `${l.id || ''} ${l.name || ''} ${l.nation || ''}`;
      if (/梅塞|意大利/.test(txt)) {
        return FLAG_BY_NATION.ita;
      }
      if (/古德里安|曼施坦因|隆美尔|伦德施泰特|博克|凯塞林|德国|德军/.test(txt)) {
        return FLAG_BY_NATION.ger;
      }
      if (/stalin|zhukov|rokossovsky|苏联|苏维埃|科涅夫|华西列夫斯基|戈沃罗夫|阔日杜布/.test(txt)) {
        return FLAG_BY_NATION.ussr;
      }
      if (/churchill|montgomery|大英|英国|斯利姆|奥金莱克|亚历山大/.test(txt)) {
        return FLAG_BY_NATION.uk;
      }
      if (/degaulle|法兰西|自由法国|法国|勒克莱尔|朱安/.test(txt)) {
        return FLAG_BY_NATION.fra;
      }
      if (/tojo|yamamoto|日本|山下奉文|栗林忠道|南云忠一/.test(txt)) {
        return FLAG_BY_NATION.jpn;
      }
      if (/联合国军|白善烨/.test(txt)) {
        return FLAG_BY_NATION['kw-un'];
      }
      if (/roosevelt|eisenhower|macarthur|patton|nimitz|美利坚|美国|马歇尔|李奇微|范佛里特|哈尔西|斯普鲁恩斯/.test(txt)) {
        return FLAG_BY_NATION.usa;
      }
      if (l.group === 'roc' || /chiang|国民政府|国军|蒋介石/.test(txt)) {
        return FLAG_BY_NATION.roc;
      }
      if (l.group === 'pla' || /mao|zhude|毛泽东|解放军|志愿军|朝鲜人民军/.test(txt)) {
        return FLAG_BY_NATION.ccp;
      }
      return null;
    };

    const VOICE_BY_NATION = {
      ussr: 'ww2_ussr',
      uk: 'ww2_uk',
      usa: 'ww2_usa',
      fra: 'ww2_fra',
      ger: 'ww2_ger',
      ita: 'ww2_ita',
      jpn: 'ww2_jpn',
      'kw-un': 'korea_un',
      'kw-pva': 'korea_pva',
      'kw-kpa': 'korea_kpa',
      roc: 'roc_launch',
    };

    const resolveVoiceKey = (l) => {
      const id = l.id || '';
      if (l.nationKey === 'ccp') {
        return (id === 'mao' || id === 'ldr-mao' || id === 'zhude') ? 'ccp_launch' : 'pla_bugle_charge';
      }
      if (l.nationKey && VOICE_BY_NATION[l.nationKey]) {
        return VOICE_BY_NATION[l.nationKey];
      }
      const txt = `${id} ${l.name || ''} ${l.nation || ''}`;
      if (/梅塞|意大利/.test(txt)) return 'ww2_ita';
      if (/古德里安|曼施坦因|隆美尔|伦德施泰特|博克|凯塞林|德国|德军/.test(txt)) return 'ww2_ger';
      if (/stalin|zhukov|rokossovsky|苏联|苏维埃|科涅夫|华西列夫斯基|戈沃罗夫|阔日杜布/.test(txt)) return 'ww2_ussr';
      if (/churchill|montgomery|大英|英国|斯利姆|奥金莱克|亚历山大/.test(txt)) return 'ww2_uk';
      if (/degaulle|法兰西|自由法国|法国|勒克莱尔|朱安/.test(txt)) return 'ww2_fra';
      if (/tojo|yamamoto|日本|山下奉文|栗林忠道|南云忠一/.test(txt)) return 'ww2_jpn';
      if (/联合国军|李奇微|范佛里特|白善烨/.test(txt)) return 'korea_un';
      if (/金日成|朝鲜人民军/.test(txt)) return 'korea_kpa';
      if (/志愿军|秦基伟|洪学智/.test(txt) && id !== 'pengdehuai') return 'korea_pva';
      if (/roosevelt|eisenhower|macarthur|patton|nimitz|美利坚|美国|马歇尔|哈尔西|斯普鲁恩斯/.test(txt)) return 'ww2_usa';
      if (id === 'mao' || id === 'ldr-mao' || id === 'zhude') return 'ccp_launch';
      if (id === 'chiang' || id === 'ldr-chiang' || l.group === 'roc') return 'roc_launch';
      if (l.group === 'pla') return 'pla_bugle_charge';
      return 'ccp_launch';
    };

    const statLabels = ['战略统筹', '火力投送', '机动穿插', '工业动员', '全军士气'];
    const renderDetail = () => {
      const stats = selected.stats || [88, 86, 85, 84, 88];
      const flag = resolveLeaderFlag(selected);
      const flagHtml = flag ? `<img class="zi-detail-flag" src="${flag.src}" alt="${flag.label}" title="${flag.label}">` : '';
      detail.innerHTML = `
        <div class="zi-detail-portrait">
          <img src="${selected.portrait}" alt="${selected.name}">
          <div class="zi-detail-title">
            <div style="display:flex;align-items:center;gap:8px;">
              <h3>${selected.name}</h3>
              ${flagHtml}
            </div>
            <span class="zi-detail-nation">${selected.nation}</span>
            <div style="margin-top:6px;font-size:11.5px;color:#9eb5a6;">${selected.theater}</div>
          </div>
        </div>
        <blockquote class="zi-detail-quote">${selected.quote}</blockquote>
        <p style="margin:0;font-size:12.5px;line-height:1.65;color:#ced6c8;">${selected.summary}</p>
        <div class="zi-stats-bars">
          ${statLabels.map((lbl, i) => `
            <div class="zi-stat-row">
              <span>${lbl}</span>
              <div class="zi-stat-track"><div class="zi-stat-fill" style="width:${stats[i]}%"></div></div>
              <strong style="text-align:right;color:#ecd397;">${stats[i]}</strong>
            </div>
          `).join('')}
        </div>
        <div class="zi-detail-spirits">
          ${selected.spirits.map((s) => `<div>${s}</div>`).join('')}
        </div>
        <div class="zi-detail-actions">
          <button type="button" class="zi-btn zi-btn-gold" id="zi-launch-selected">⚔️ 以 ${selected.name} 统帅出征</button>
        </div>
      `;
      detail.querySelector('#zi-launch-selected').onclick = () => {
        clearInterval(guardTimer);
        stopHolo?.();
        root.hidden = true;
        if (window.WarAudio) {
          window.WarAudio.play('bugleCharge');
          const vKey = resolveVoiceKey(selected);
          window.WarAudio.playVoice(vKey, {
            speaker: selected.name,
            role: selected.nation,
            text: (selected.quote || '').replace(/^[“"]|[”"]$/g, ''),
            portrait: selected.portrait,
          });
        }
        window.WarFX?.showStamp('统帅出征', 'red');
        selected.launch();
      };
    };

    const renderTabsAndGrid = () => {
      const counts = {
        core: ALL_ROSTER.filter((x) => x.group === 'core').length,
        pla: ALL_ROSTER.filter((x) => x.group === 'pla').length,
        roc: ALL_ROSTER.filter((x) => x.group === 'roc').length,
        ww2: ALL_ROSTER.filter((x) => x.group === 'ww2').length,
      };
      tabsEl.innerHTML = TABS.map((t) => {
        const label = t.id === 'core' ? t.label : `${t.label}（${counts[t.id] || 0}）`;
        return `<button type="button" class="zi-tab ${t.id === activeGroup ? 'is-active' : ''}" data-group="${t.id}">${label}</button>`;
      }).join('');
      tabsEl.querySelectorAll('.zi-tab').forEach((btn) => {
        btn.onclick = () => {
          activeGroup = btn.dataset.group;
          const items = ALL_ROSTER.filter((x) => x.group === activeGroup);
          if (items.length && !items.some((x) => x.id === selected.id)) selected = items[0];
          renderTabsAndGrid();
          renderDetail();
        };
      });

      const q = queryText.trim().toLowerCase();
      const list = q
        ? ALL_ROSTER.filter((x) => `${x.name} ${x.nation} ${x.theater}`.toLowerCase().includes(q))
        : ALL_ROSTER.filter((x) => x.group === activeGroup);
      countEl.textContent = q
        ? `搜索命中 ${list.length} 位将领`
        : `本类共 ${list.length} 位真实历史人物`;
      grid.innerHTML = list.map((l) => {
        const flag = resolveLeaderFlag(l);
        const flagTag = flag ? `<img class="zi-card-flag" src="${flag.src}" alt="${flag.label}" title="${flag.label}">` : '';
        return `
        <button type="button" class="zi-leader-card ${l.id === selected.id ? 'is-selected' : ''}" data-leader="${l.id}">
          <div class="zi-photo-box">${flagTag}<img src="${l.portrait}" alt="${l.name}" loading="lazy"></div>
          <div class="zi-leader-card-meta">
            <strong>${l.name}</strong>
            <small>${l.nation}</small>
          </div>
        </button>`;
      }).join('');
      grid.querySelectorAll('.zi-leader-card').forEach((card) => {
        card.onclick = () => {
          selected = ALL_ROSTER.find((x) => x.id === card.dataset.leader) || ALL_ROSTER[0];
          renderTabsAndGrid();
          renderDetail();
        };
      });
    };

    searchEl.addEventListener('input', () => {
      queryText = searchEl.value || '';
      renderTabsAndGrid();
    });

    renderTabsAndGrid();
    renderDetail();

    root.querySelector('#zi-nav-tutorial').onclick = () => {
      clearInterval(guardTimer);
      stopHolo?.();
      root.hidden = true;
      window.ZhantuEntry?.startTutorial();
    };
    root.querySelector('#zi-nav-continue').onclick = () => {
      clearInterval(guardTimer);
      stopHolo?.();
      root.hidden = true;
      window.ZhantuEntry?.continueLast();
    };
    root.querySelector('#zi-btn-fullscreen').onclick = () => {
      if (window.chrome?.webview) window.chrome.webview.postMessage('toggle-fullscreen');
      else if (!document.fullscreenElement) document.documentElement.requestFullscreen?.();
      else document.exitFullscreen?.();
    };
    root.querySelector('#zi-btn-quit').onclick = () => {
      if (window.chrome?.webview) window.chrome.webview.postMessage('quit');
      else root.hidden = true;
    };

    let stopHolo = null;
    const stopSparks = opts.skipSplash ? (() => {}) : startSparkAnimation(root.querySelector('#zi-sparks-canvas'));
    if (!opts.skipSplash) playIntroFanfare();

    let enteredLoading = Boolean(opts.skipSplash);
    const openLobbyNow = () => {
      enteredLoading = true;
      clearInterval(guardTimer);
      guardTimer = setInterval(closeLegacyDialog, 120);
      stopSparks?.();
      splash.style.display = 'none';
      loading.classList.remove('is-active');
      lobby.classList.add('is-active');
      root.hidden = false;
      const dlg = document.querySelector('dialog[open]');
      if (dlg) { try { dlg.close(); } catch {} }
      renderTabsAndGrid();
      renderDetail();
      if (!stopHolo) stopHolo = startHoloBackdrop(root.querySelector('#zi-holo-canvas'));
    };

    window.ZhantuIntro = {
      openLobby: openLobbyNow,
      closeLobby() {
        clearInterval(guardTimer);
        stopHolo?.();
        stopHolo = null;
        root.hidden = true;
      },
    };

    const goLoading = () => {
      if (enteredLoading) return;
      enteredLoading = true;
      splash.classList.add('is-leaving');
      loading.classList.add('is-active');
      setTimeout(() => { stopSparks(); splash.style.display = 'none'; }, 750);

      const stages = [
        [30, '正在载入历史剧本与战区铁路路网…', '“知彼知己，百战不殆。”'],
        [68, '正在校准全部历史元帅、名将与立体写实兵模…', '“兵贵神速，攻其不备，出其不意。”'],
        [100, '全息战略沙盘就绪，正在进入统帅大厅…', '“运筹帷幄之中，决胜千里之外。”'],
      ];
      stages.forEach(([pct, msg, q], idx) => {
        setTimeout(() => {
          fill.style.width = pct + '%';
          statusText.textContent = msg;
          quoteText.textContent = q;
        }, idx * 380);
      });
      setTimeout(() => {
        if (!root.hidden) {
          loading.classList.remove('is-active');
          lobby.classList.add('is-active');
          stopHolo = startHoloBackdrop(root.querySelector('#zi-holo-canvas'));
        }
      }, 1350);
    };

    if (!opts.skipSplash) {
      splash.addEventListener('click', goLoading);
      window.addEventListener('keydown', (e) => {
        if (!enteredLoading && !e.metaKey && !e.ctrlKey && !e.altKey) goLoading();
      }, { once: true });
      setTimeout(goLoading, 2600);
    } else {
      clearInterval(guardTimer);
      splash.style.display = 'none';
      loading.classList.remove('is-active');
    }
  }

  function registerLazySkipIntro() {
    window.ZhantuIntro = {
      openLobby() {
        initIntro({ skipSplash: true });
        window.ZhantuIntro?.openLobby?.();
      },
      closeLobby() {},
    };
  }

  if (skip) {
    registerLazySkipIntro();
  } else if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => initIntro());
  } else {
    initIntro();
  }
})();
