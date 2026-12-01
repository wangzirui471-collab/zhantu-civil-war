(() => {
  'use strict';

  // 自动化测试默认跳过片头，传 ?forceIntro=1 可强制展示完整片头与领袖大厅
  const params = new URLSearchParams(location.search);
  const skip = !params.has('forceIntro') && (navigator.webdriver === true || params.has('skipIntro'));
  if (skip) return;

  const LEADERS = [
    {
      id: 'mao',
      name: '毛泽东',
      nation: '中国共产党 · 人民解放军',
      theater: '国共内战主战场（1946–1950）',
      portrait: '../portraits/mao-zedong.jpg',
      quote: '“兵民是胜利之本。集中优势兵力，各个歼灭敌人！”',
      summary: '依托广大解放区群众基础与灵活机动战略，从战略防御转入辽沈、淮海、平津三大决战，解放全中国。',
      spirits: ['★ 人民战争与运动战（行军与穿插优势）', '★ 军民团结（补给恢复与兵员动员加成）', '★ 十大军事原则（多方向合围协同强化）'],
      launch: () => window.ZhantuEntry?.startCivil('ccp', 'war1946'),
    },
    {
      id: 'chiang',
      name: '蒋介石',
      nation: '中国国民政府 · 国军',
      theater: '国共内战主战场（1946–1950）',
      portrait: '../portraits/chiang-kai-shek.jpg',
      quote: '“精诚团结，固守要点，以优势海空火力掌握全局！”',
      summary: '坐拥全国主要大中城市、铁路枢纽、海空优势与美械精锐主力，统筹五大战略区稳固防线并反击。',
      spirits: ['✦ 重点城市与铁路网控制优势', '✦ 空军轰炸与海运投送支援', '✦ 美械整编师重火力加成'],
      launch: () => window.ZhantuEntry?.startCivil('roc', 'war1946'),
    },
    {
      id: 'churchill',
      name: '温斯顿·丘吉尔',
      nation: '大英帝国 · 不列颠联邦',
      theater: '二战全球战役（欧洲/北非/印缅）',
      portrait: '../assets/leaders/churchill.png',
      quote: '“我们将战斗在海滩，战斗在登陆场，永不投降！”',
      summary: '凭借皇家海军全球制海权、喷火战机防空网与北非第八集团军，守卫英伦并组织盟军反攻欧陆。',
      spirits: ['⚓ 皇家海军双洋制海权（海上补给 +35%）', '✈ 雷达网与本土防空截击加成', '🛡 永不屈服（本土防御韧性提升）'],
      launch: () => window.ZhantuEntry?.startWW2('uk', 'ww2_1940'),
    },
    {
      id: 'stalin',
      name: '约瑟夫·斯大林',
      nation: '苏维埃社会主义共和国联盟',
      theater: '二战全球战役（苏德东线/远东）',
      portrait: '../assets/leaders/stalin.png',
      quote: '“我们的事业是正义的，敌人必将被粉碎，胜利属于我们！”',
      summary: '依托乌拉尔大后方军工产能、T-34 钢铁洪流与喀秋莎火箭炮群，在东线顶住闪电战并反攻柏林。',
      spirits: ['☭ 卫国战争总动员（人力与恢复 +35%）', '🏭 乌拉尔后方工业大转移', '🔥 大纵深战役与重炮齐射体系'],
      launch: () => window.ZhantuEntry?.startWW2('ussr', 'ww2_1941'),
    },
    {
      id: 'roosevelt',
      name: '富兰克林·罗斯福',
      nation: '美利坚合众国',
      theater: '二战全球战役（太平洋/西欧）',
      portrait: '../assets/leaders/roosevelt.png',
      quote: '“我们唯一恐惧的，就是恐惧本身。民主兵工厂将倾力出击！”',
      summary: '坐拥全球最强工业产能与双洋航母特混舰队，通过租借法案支援盟国，以跳岛战术与登陆决胜两大洋。',
      spirits: ['★ 民主兵工厂（军工产出 +45%）', '⚓ 太平洋快速航母特混舰队', '📦 租借法案全球后勤总库'],
      launch: () => window.ZhantuEntry?.startWW2('usa', 'ww2_1941'),
    },
    {
      id: 'degaulle',
      name: '夏尔·戴高乐',
      nation: '法兰西共和国 · 自由法国',
      theater: '二战全球战役（西欧/北非）',
      portrait: '../assets/leaders/degaulle.png',
      quote: '“法国输掉了一场战役，但没有输掉整场战争！”',
      summary: '高举洛林十字旗重整自由法国装甲兵团与海外殖民地部队，联合盟军光复巴黎、重建法兰西荣耀。',
      spirits: ['⚜ 自由法国抵抗火种（士气与抵抗加成）', '🛡 马奇诺与本土纵深防御', '⚔ 装甲纵队快速反击'],
      launch: () => window.ZhantuEntry?.startWW2('fra', 'ww2_1940'),
    },
    {
      id: 'tojo',
      name: '东条英机',
      nation: '大日本帝国',
      theater: '二战全球战役（太平洋/东亚）',
      portrait: '../assets/leaders/tojo.png',
      quote: '“把握战机，以联合舰队与精锐陆军迅速掌控西太平洋！”',
      summary: '指挥联合舰队航空母舰群与零式战机争夺西太平洋制海制空权，面对多线漫长补给线的严峻考验。',
      spirits: ['⚓ 联合舰队早期机动突袭优势', '✈ 零式长程制空与神风战术', '⚔ 孤岛要塞顽强固守'],
      launch: () => window.ZhantuEntry?.startWW2('jpn', 'ww2_1941'),
    },
  ];

  // ── 合成史诗开场音效（战鼓重击 + 兵刃相交铿锵声 + 雄浑铜管和弦）──
  function playIntroFanfare() {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      const ctx = new AC();
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      const now = ctx.currentTime + 0.05;

      // 1. 低沉战鼓三连重击
      [0, 0.45, 0.95].forEach((offset, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(idx === 2 ? 105 : 88, now + offset);
        osc.frequency.exponentialRampToValueAtTime(34, now + offset + 0.38);
        gain.gain.setValueAtTime(0.45, now + offset);
        gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.42);
        osc.connect(gain).connect(ctx.destination);
        osc.start(now + offset);
        osc.stop(now + offset + 0.45);
      });

      // 2. 干戈相接金属铿锵声（第 0.95 秒主撞击）
      const clashAt = now + 0.95;
      [1420, 2180, 3260, 4410].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = i % 2 === 0 ? 'triangle' : 'sawtooth';
        osc.frequency.setValueAtTime(freq, clashAt);
        osc.frequency.exponentialRampToValueAtTime(freq * 0.78, clashAt + 0.7);
        gain.gain.setValueAtTime(0.10 / (i + 1), clashAt);
        gain.gain.exponentialRampToValueAtTime(0.0008, clashAt + 0.75);
        osc.connect(gain).connect(ctx.destination);
        osc.start(clashAt);
        osc.stop(clashAt + 0.78);
      });

      // 3. 史诗铜管号角和弦（D 小调转大调）
      [146.83, 220.0, 293.66, 369.99, 440.0].forEach((freq) => {
        const osc = ctx.createOscillator();
        const filter = ctx.createBiquadFilter();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(freq, now + 1.05);
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(420, now + 1.05);
        filter.frequency.linearRampToValueAtTime(1750, now + 1.8);
        filter.frequency.linearRampToValueAtTime(900, now + 3.1);
        gain.gain.setValueAtTime(0.001, now + 1.05);
        gain.gain.linearRampToValueAtTime(0.055, now + 1.45);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 3.25);
        osc.connect(filter).connect(gain).connect(ctx.destination);
        osc.start(now + 1.05);
        osc.stop(now + 3.3);
      });
    } catch {
      // 浏览器策略禁止时静默降级
    }
  }

  function buildDom() {
    const root = document.createElement('div');
    root.id = 'zhantu-intro-root';
    root.innerHTML = `
      <section class="zi-splash" id="zi-splash">
        <canvas id="zi-sparks-canvas"></canvas>
        <div class="zi-splash-center">
          <div class="zi-logo-wrap">
            <img class="zi-logo-img" src="../assets/zhantu-logo.png" alt="战图徽标">
          </div>
          <h1 class="zi-splash-title">战 图</h1>
          <p class="zi-splash-sub">干 戈 相 接 · 统 一 战 区</p>
        </div>
        <div class="zi-skip-tip" id="zi-skip-tip">点击画面或按任意键跳过片头</div>
      </section>

      <section class="zi-loading" id="zi-loading">
        <div class="zi-loading-box">
          <img class="zi-loading-logo" src="../assets/zhantu-logo.png" alt="战图徽标">
          <p class="zi-loading-quote" id="zi-loading-quote">“兵者，国之大事，死生之地，存亡之道，不可不察也。”</p>
          <div class="zi-progress-track"><div class="zi-progress-fill" id="zi-progress-fill"></div></div>
          <div class="zi-loading-status" id="zi-loading-status">正在校核全球 711 座战略城镇与三维兵模数据…</div>
        </div>
      </section>

      <section class="zi-lobby" id="zi-lobby">
        <header class="zi-lobby-top">
          <div class="zi-lobby-brand">
            <img src="../assets/zhantu-logo.png" alt="战图徽标">
            <div>
              <h2>战图 · 统一战区</h2>
              <small>大型历史战略兵棋 · 国共内战 · 二战全球 · 抗美援朝</small>
            </div>
          </div>
          <div class="zi-lobby-top-actions">
            <button type="button" class="zi-btn" id="zi-btn-fullscreen">⛶ 全屏切换 (F11)</button>
            <button type="button" class="zi-btn" id="zi-btn-quit">✕ 退出游戏</button>
          </div>
        </header>

        <div class="zi-lobby-main">
          <aside class="zi-nav">
            <div class="zi-nav-title">统帅部行动入口</div>
            <button type="button" class="is-primary" id="zi-nav-leaders">⚔️ 选择统帅出征</button>
            <button type="button" id="zi-nav-tutorial">⚑ 新手教程（锦州教学）</button>
            <button type="button" id="zi-nav-continue">▶ 进入当前战局</button>
            <div class="zi-nav-tip">
              提示：选择右侧任意历史统帅后点击「以此统帅出征」，即可立即开战。<br>
              游戏中按 <strong>F11</strong> 可随时切换全屏或窗口模式。
            </div>
          </aside>

          <main class="zi-roster-wrap">
            <div class="zi-roster-head">
              <h3>历史统帅与领袖选择</h3>
              <span>已收录 7 位核心历史统帅（油画风格）</span>
            </div>
            <div class="zi-leader-grid" id="zi-leader-grid"></div>
          </main>

          <aside class="zi-detail" id="zi-detail"></aside>
        </div>

        <footer class="zi-lobby-foot">
          <span>战图桌面客户端 · 虚拟沙盘引擎</span>
          <span>支持国共内战、第二次世界大战全球战区与抗美援朝全景推演</span>
        </footer>
      </section>
    `;
    document.body.appendChild(root);
    return root;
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

    for (let i = 0; i < 68; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 1.2 + Math.random() * 4.4;
      sparks.push({
        x: canvas.width * 0.5 + (Math.random() - 0.5) * 40,
        y: canvas.height * 0.44 + (Math.random() - 0.5) * 40,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 0.8,
        life: Math.random(),
        size: 1.5 + Math.random() * 2.6,
        warm: Math.random() > 0.3,
      });
    }

    const tick = () => {
      if (!alive) return;
      ctx.fillStyle = 'rgba(0, 0, 0, 0.24)';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      for (const p of sparks) {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.035;
        p.life += 0.012;
        if (p.life > 1) {
          const ang = Math.random() * Math.PI * 2;
          const spd = 1.0 + Math.random() * 3.8;
          p.x = canvas.width * 0.5 + (Math.random() - 0.5) * 24;
          p.y = canvas.height * 0.44 + (Math.random() - 0.5) * 24;
          p.vx = Math.cos(ang) * spd;
          p.vy = Math.sin(ang) * spd - 0.7;
          p.life = 0;
        }
        const alpha = Math.max(0, 1 - p.life);
        ctx.fillStyle = p.warm ? `rgba(255, 206, 112, ${alpha})` : `rgba(226, 86, 52, ${alpha})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);

    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
    };
  }

  function initIntro() {
    // 防止旧开局弹窗进入浏览器 Top Layer 盖住片头与领袖选择大厅
    const closeLegacyDialog = () => {
      const dlg = document.querySelector('dialog[open]');
      if (dlg && !root.hidden) {
        try { dlg.close(); } catch {}
      }
    };
    const root = buildDom();
    closeLegacyDialog();
    const guardTimer = setInterval(closeLegacyDialog, 120);
    const splash = root.querySelector('#zi-splash');
    const loading = root.querySelector('#zi-loading');
    const lobby = root.querySelector('#zi-lobby');
    const grid = root.querySelector('#zi-leader-grid');
    const detail = root.querySelector('#zi-detail');
    const fill = root.querySelector('#zi-progress-fill');
    const statusText = root.querySelector('#zi-loading-status');
    const quoteText = root.querySelector('#zi-loading-quote');

    let selected = LEADERS[0];
    const renderDetail = () => {
      detail.innerHTML = `
        <div class="zi-detail-portrait">
          <img src="${selected.portrait}" alt="${selected.name}">
          <div class="zi-detail-title">
            <h3>${selected.name}</h3>
            <span class="zi-detail-nation">${selected.nation}</span>
            <div style="margin-top:6px;font-size:12px;color:#a8b5a6;">${selected.theater}</div>
          </div>
        </div>
        <blockquote class="zi-detail-quote">${selected.quote}</blockquote>
        <p style="margin:0;font-size:13px;line-height:1.65;color:#ced6c8;">${selected.summary}</p>
        <div class="zi-detail-spirits">
          ${selected.spirits.map((s) => `<div>${s}</div>`).join('')}
        </div>
        <div class="zi-detail-actions">
          <button type="button" class="zi-btn zi-btn-gold" id="zi-launch-selected">⚔️ 以 ${selected.name} 统帅出征</button>
        </div>
      `;
      detail.querySelector('#zi-launch-selected').onclick = () => {
        clearInterval(guardTimer);
        root.hidden = true;
        selected.launch();
      };
    };

    const renderGrid = () => {
      grid.innerHTML = LEADERS.map((l) => `
        <button type="button" class="zi-leader-card ${l.id === selected.id ? 'is-selected' : ''}" data-leader="${l.id}">
          <img src="${l.portrait}" alt="${l.name}">
          <div class="zi-leader-card-meta">
            <strong>${l.name}</strong>
            <small>${l.nation}</small>
          </div>
        </button>
      `).join('');
      grid.querySelectorAll('.zi-leader-card').forEach((card) => {
        card.onclick = () => {
          selected = LEADERS.find((x) => x.id === card.dataset.leader) || LEADERS[0];
          renderGrid();
          renderDetail();
        };
      });
    };

    renderGrid();
    renderDetail();

    root.querySelector('#zi-nav-tutorial').onclick = () => {
      clearInterval(guardTimer);
      root.hidden = true;
      window.ZhantuEntry?.startTutorial();
    };
    root.querySelector('#zi-nav-continue').onclick = () => {
      clearInterval(guardTimer);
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

    const stopSparks = startSparkAnimation(root.querySelector('#zi-sparks-canvas'));
    playIntroFanfare();

    let enteredLoading = false;
    const goLoading = () => {
      if (enteredLoading) return;
      enteredLoading = true;
      splash.classList.add('is-leaving');
      loading.classList.add('is-active');
      setTimeout(() => { stopSparks(); splash.style.display = 'none'; }, 800);

      const stages = [
        [28, '正在载入历史剧本与战区铁路路网…', '“知彼知己，百战不殆。”'],
        [64, '正在编译写实三维兵模与地形着色器…', '“兵贵神速，攻其不备，出其不意。”'],
        [100, '统帅部沙盘准备就绪，正在进入大厅…', '“运筹帷幄之中，决胜千里之外。”'],
      ];
      stages.forEach(([pct, msg, q], idx) => {
        setTimeout(() => {
          fill.style.width = pct + '%';
          statusText.textContent = msg;
          quoteText.textContent = q;
        }, idx * 420);
      });
      setTimeout(() => {
        loading.classList.remove('is-active');
        lobby.classList.add('is-active');
      }, 1500);
    };

    splash.addEventListener('click', goLoading);
    window.addEventListener('keydown', (e) => {
      if (!enteredLoading && !e.metaKey && !e.ctrlKey && !e.altKey) goLoading();
    }, { once: true });
    setTimeout(goLoading, 2900);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initIntro);
  } else {
    initIntro();
  }
})();
