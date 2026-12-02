(function () {
  'use strict';

  const STORAGE_KEY = 'zhantu_fx_enabled_v1';
  let enabled = true;
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === '0') enabled = false;
  } catch {}

  let canvas = null;
  let ctx = null;
  let bannerHost = null;
  let radioHost = null;
  let stampHost = null;
  let rafId = 0;
  let particles = [];
  let shells = [];
  let rings = [];
  let planes = [];
  let waves = [];
  let searchlights = [];
  let embers = [];

  function resize() {
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(window.innerWidth * dpr);
    canvas.height = Math.floor(window.innerHeight * dpr);
    if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function initEmbers() {
    embers = [];
    for (let i = 0; i < 32; i++) {
      embers.push({
        x: Math.random() * window.innerWidth,
        y: Math.random() * window.innerHeight,
        vx: (Math.random() - 0.3) * 0.48,
        vy: -0.25 - Math.random() * 0.6,
        r: 0.9 + Math.random() * 1.8,
        alpha: 0.14 + Math.random() * 0.34,
        hue: Math.random() > 0.35 ? '#ffb347' : '#ff6b4a',
      });
    }
  }

  function ensureLayer() {
    if (typeof document === 'undefined' || !document.body) return false;
    if (!canvas) {
      canvas = document.createElement('canvas');
      canvas.id = 'war-fx-canvas';
      canvas.style.cssText =
        'position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:8800;';
      document.body.appendChild(canvas);
      ctx = canvas.getContext('2d');
      resize();
      initEmbers();
      window.addEventListener('resize', resize);
    }
    if (!bannerHost) {
      bannerHost = document.createElement('div');
      bannerHost.id = 'war-fx-banner-host';
      document.body.appendChild(bannerHost);
    }
    if (!radioHost) {
      radioHost = document.createElement('div');
      radioHost.id = 'war-fx-radio-host';
      document.body.appendChild(radioHost);
    }
    if (!stampHost) {
      stampHost = document.createElement('div');
      stampHost.id = 'war-fx-stamp-host';
      document.body.appendChild(stampHost);
    }
    if (!rafId && enabled) {
      rafId = requestAnimationFrame(tick);
    }
    return true;
  }

  function spawnClickSpark(x, y, color = '#ffd97d') {
    if (!enabled || !ensureLayer()) return;
    for (let i = 0; i < 8; i++) {
      const ang = (Math.PI * 2 * i) / 8 + Math.random() * 0.4;
      const spd = 1.2 + Math.random() * 2.2;
      particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        r: 1.4 + Math.random() * 1.2,
        life: 1,
        decay: 0.06,
        color,
        smoke: false,
      });
    }
  }

  function spawnExplosion(x, y, intensity = 1) {
    if (!enabled || !ensureLayer()) return;
    const count = Math.round(24 * intensity);
    rings.push({ x, y, r: 4, maxR: 46 + 28 * intensity, alpha: 0.92, color: '#ffb454' });
    rings.push({ x, y, r: 2, maxR: 28 + 18 * intensity, alpha: 0.88, color: '#ff5238' });
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = (1.3 + Math.random() * 4.5) * Math.sqrt(intensity);
      const isSmoke = i % 3 === 0;
      particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - (isSmoke ? 0.5 : 0),
        r: isSmoke ? 6 + Math.random() * 8 : 1.5 + Math.random() * 2.8,
        life: 1,
        decay: isSmoke ? 0.018 + Math.random() * 0.012 : 0.03 + Math.random() * 0.02,
        color: isSmoke ? 'rgba(92,84,78,0.58)' : Math.random() > 0.35 ? '#ffd166' : '#ff5238',
        smoke: isSmoke,
      });
    }
  }

  function spawnArtillery(x1, y1, x2, y2, color = '#ffd166') {
    if (!enabled || !ensureLayer()) return;
    shells.push({
      x1,
      y1,
      x2,
      y2,
      t: 0,
      speed: 0.045,
      arc: Math.min(125, Math.hypot(x2 - x1, y2 - y1) * 0.28 + 26),
      color,
      heavy: false,
    });
  }

  // 喀秋莎/重炮群齐射：多发火箭弹齐发 + 地毯爆炸 + 震屏
  function spawnKatyushaBarrage(x1, y1, x2, y2) {
    if (!enabled || !ensureLayer()) return;
    for (let i = 0; i < 7; i++) {
      setTimeout(() => {
        shells.push({
          x1: x1 + (Math.random() - 0.5) * 26,
          y1: y1 + (Math.random() - 0.5) * 22,
          x2: x2 + (Math.random() - 0.5) * 76,
          y2: y2 + (Math.random() - 0.5) * 60,
          t: 0,
          speed: 0.052 + Math.random() * 0.015,
          arc: Math.min(140, Math.hypot(x2 - x1, y2 - y1) * 0.32 + 30),
          color: i % 2 === 0 ? '#ff7b3b' : '#ffe07d',
          heavy: true,
        });
      }, i * 75);
    }
    setTimeout(() => shakeScreen(1.6), 360);
  }

  // 步兵/骑兵冲锋流光波浪 + 密集枪口闪烁
  function spawnChargeWave(x1, y1, x2, y2, color = '#ff5b42') {
    if (!enabled || !ensureLayer()) return;
    waves.push({ x1, y1, x2, y2, t: 0, color, kind: 'charge' });
    spawnOrderPulse(x2, y2, color);
    for (let i = 0; i < 6; i++) {
      setTimeout(() => {
        spawnClickSpark(
          x1 + (x2 - x1) * (0.25 + i * 0.12) + (Math.random() - 0.5) * 20,
          y1 + (y2 - y1) * (0.25 + i * 0.12) + (Math.random() - 0.5) * 18,
          '#ffdf85'
        );
      }, i * 65);
    }
  }

  // 坦克装甲突击：蓝金穿甲流光 + 履带尘埃 + 撞击火花
  function spawnTankAssault(x1, y1, x2, y2) {
    if (!enabled || !ensureLayer()) return;
    waves.push({ x1, y1, x2, y2, t: 0, color: '#68b5ff', kind: 'tank' });
    for (let i = 0; i < 14; i++) {
      const k = i / 14;
      setTimeout(() => {
        const px = x1 + (x2 - x1) * k + (Math.random() - 0.5) * 14;
        const py = y1 + (y2 - y1) * k + (Math.random() - 0.5) * 14;
        particles.push({
          x: px,
          y: py,
          vx: (Math.random() - 0.5) * 0.8,
          vy: -0.4 - Math.random() * 0.8,
          r: 7 + Math.random() * 6,
          life: 1,
          decay: 0.022,
          color: 'rgba(130,118,98,0.45)',
          smoke: true,
        });
      }, i * 35);
    }
    setTimeout(() => {
      spawnExplosion(x2, y2, 1.15);
      shakeScreen(1.1);
    }, 340);
  }

  // 空军三机 V 字轰炸编队 + 防空探照灯
  function spawnBomberSquadron(x1, y1, x2, y2) {
    if (!enabled || !ensureLayer()) return;
    const dx = x2 - x1;
    const dy = y2 - y1;
    const ang = Math.atan2(dy, dx);
    const perpX = -Math.sin(ang);
    const perpY = Math.cos(ang);
    const offsets = [
      [0, 0],
      [-28, 26],
      [-28, -26],
    ];
    offsets.forEach(([back, side], idx) => {
      const sx = x1 + Math.cos(ang) * back + perpX * side;
      const sy = y1 + Math.sin(ang) * back + perpY * side;
      const ex = x2 + Math.cos(ang) * back + perpX * side;
      const ey = y2 + Math.sin(ang) * back + perpY * side;
      planes.push({
        x1: sx - Math.cos(ang) * 95,
        y1: sy - Math.sin(ang) * 95,
        x2: ex + Math.cos(ang) * 130,
        y2: ey + Math.sin(ang) * 130,
        tx: x2 + (Math.random() - 0.5) * 34,
        ty: y2 + (Math.random() - 0.5) * 28,
        ang,
        t: -idx * 0.04,
        bombed: false,
      });
    });
    rings.push({ x: x2, y: y2, r: 44, maxR: 8, alpha: 0.85, color: '#ff4d4f', shrink: true });
    searchlights.push({ x: x2, y: y2, life: 1 });
  }

  function spawnAirStrike(x1, y1, x2, y2) {
    spawnBomberSquadron(x1, y1, x2, y2);
  }

  function spawnNavalSalvo(x, y) {
    if (!enabled || !ensureLayer()) return;
    rings.push({ x, y, r: 6, maxR: 62, alpha: 0.85, color: '#58b8ff' });
    rings.push({ x, y, r: 2, maxR: 38, alpha: 0.78, color: '#b8e4ff' });
    spawnExplosion(x + 14, y - 10, 1.0);
  }

  function spawnOrderPulse(x, y, color = '#e4bc69') {
    if (!enabled || !ensureLayer()) return;
    rings.push({ x, y, r: 6, maxR: 42, alpha: 0.92, color });
    rings.push({ x, y, r: 2, maxR: 24, alpha: 0.78, color: '#ffffff' });
  }

  function shakeScreen(power = 1) {
    if (!enabled || typeof document === 'undefined') return;
    const root = document.getElementById('app') || document.body;
    if (!root) return;
    root.classList.remove('war-fx-shake', 'war-fx-shake-heavy');
    void root.offsetWidth;
    root.classList.add(power >= 1.5 ? 'war-fx-shake-heavy' : 'war-fx-shake');
    setTimeout(() => {
      root.classList.remove('war-fx-shake', 'war-fx-shake-heavy');
    }, 360);
  }

  function showStamp(text, tone = 'red') {
    if (!enabled || !ensureLayer() || !stampHost) return;
    const el = document.createElement('div');
    el.className = `war-fx-stamp war-fx-stamp-${tone}`;
    el.textContent = text;
    stampHost.appendChild(el);
    while (stampHost.children.length > 2) stampHost.firstChild.remove();
    setTimeout(() => {
      el.classList.add('is-fading');
      setTimeout(() => el.remove(), 350);
    }, 1150);
  }

  function showRadioComms({ speaker, role, text, portrait, side }) {
    if (!ensureLayer() || !radioHost) return;
    const el = document.createElement('div');
    el.className = `war-fx-radio ${side ? 'is-' + side : ''}`;
    const imgHtml = portrait
      ? `<img class="war-fx-radio-img" src="${portrait}" alt="${speaker || ''}">`
      : '<div class="war-fx-radio-badge">电台</div>';
    el.innerHTML = `
      ${imgHtml}
      <div class="war-fx-radio-body">
        <div class="war-fx-radio-head">
          <strong class="war-fx-radio-name"></strong>
          <span class="war-fx-radio-role"></span>
          <span class="war-fx-radio-bars" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span>
        </div>
        <div class="war-fx-radio-text"></div>
      </div>
    `;
    el.querySelector('.war-fx-radio-name').textContent = speaker || '前线指挥部';
    el.querySelector('.war-fx-radio-role').textContent = role || '加密频道';
    el.querySelector('.war-fx-radio-text').textContent = text || '';
    radioHost.innerHTML = '';
    radioHost.appendChild(el);
    setTimeout(() => {
      el.classList.add('is-leaving');
      setTimeout(() => el.remove(), 340);
    }, 3800);
  }

  function showBanner(title, subtitle = '', tone = 'command') {
    if (!enabled || !ensureLayer()) return;
    const el = document.createElement('div');
    el.className = `war-fx-banner war-fx-banner-${tone}`;
    el.innerHTML = `
      <div class="war-fx-banner-shine"></div>
      <div class="war-fx-banner-badge">${tone === 'victory' ? '★ 捷报' : tone === 'warning' ? '▲ 急报' : '◆ 军令'}</div>
      <div class="war-fx-banner-body">
        <div class="war-fx-banner-title"></div>
        ${subtitle ? '<div class="war-fx-banner-sub"></div>' : ''}
      </div>
    `;
    el.querySelector('.war-fx-banner-title').textContent = title;
    if (subtitle) el.querySelector('.war-fx-banner-sub').textContent = subtitle;
    bannerHost.appendChild(el);
    while (bannerHost.children.length > 3) {
      bannerHost.firstChild.remove();
    }
    setTimeout(() => {
      el.classList.add('is-leaving');
      setTimeout(() => el.remove(), 380);
    }, 3400);
  }

  function tick() {
    rafId = 0;
    if (!enabled || !ctx || !canvas) return;
    const w = window.innerWidth;
    const h = window.innerHeight;
    ctx.clearRect(0, 0, w, h);

    for (const e of embers) {
      e.x += e.vx;
      e.y += e.vy;
      if (e.y < -10) {
        e.y = h + 8;
        e.x = Math.random() * w;
      }
      if (e.x > w + 10) e.x = -8;
      ctx.globalAlpha = e.alpha;
      ctx.fillStyle = e.hue;
      ctx.beginPath();
      ctx.arc(e.x, e.y, e.r, 0, Math.PI * 2);
      ctx.fill();
    }

    for (let i = searchlights.length - 1; i >= 0; i--) {
      const sl = searchlights[i];
      sl.life -= 0.015;
      if (sl.life <= 0) {
        searchlights.splice(i, 1);
        continue;
      }
      const sweep = Math.sin(sl.life * 9) * 75;
      ctx.save();
      ctx.globalAlpha = sl.life * 0.22;
      ctx.fillStyle = '#e7f5ff';
      ctx.beginPath();
      ctx.moveTo(sl.x - 160, h);
      ctx.lineTo(sl.x + sweep - 28, sl.y - 80);
      ctx.lineTo(sl.x + sweep + 28, sl.y - 80);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    for (let i = waves.length - 1; i >= 0; i--) {
      const wv = waves[i];
      wv.t += 0.045;
      if (wv.t >= 1) {
        waves.splice(i, 1);
        continue;
      }
      const x = wv.x1 + (wv.x2 - wv.x1) * wv.t;
      const y = wv.y1 + (wv.y2 - wv.y1) * wv.t;
      const ang = Math.atan2(wv.y2 - wv.y1, wv.x2 - wv.x1);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(ang);
      ctx.globalAlpha = Math.sin(wv.t * Math.PI) * 0.9;
      ctx.strokeStyle = wv.color;
      ctx.lineWidth = wv.kind === 'tank' ? 4 : 3;
      ctx.beginPath();
      ctx.moveTo(-14, -12);
      ctx.lineTo(8, 0);
      ctx.lineTo(-14, 12);
      ctx.stroke();
      ctx.restore();
    }

    for (let i = rings.length - 1; i >= 0; i--) {
      const rg = rings[i];
      if (rg.shrink) {
        rg.r -= 0.95;
        rg.alpha -= 0.025;
        if (rg.r <= rg.maxR || rg.alpha <= 0) {
          rings.splice(i, 1);
          continue;
        }
      } else {
        rg.r += (rg.maxR - rg.r) * 0.16 + 0.6;
        rg.alpha -= 0.032;
        if (rg.alpha <= 0) {
          rings.splice(i, 1);
          continue;
        }
      }
      ctx.globalAlpha = Math.max(0, rg.alpha);
      ctx.strokeStyle = rg.color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(rg.x, rg.y, Math.max(1, rg.r), 0, Math.PI * 2);
      ctx.stroke();
    }

    for (let i = shells.length - 1; i >= 0; i--) {
      const s = shells[i];
      s.t += s.speed;
      if (s.t >= 1) {
        spawnExplosion(s.x2, s.y2, s.heavy ? 1.15 : 0.9);
        shells.splice(i, 1);
        continue;
      }
      const x = s.x1 + (s.x2 - s.x1) * s.t;
      const y = s.y1 + (s.y2 - s.y1) * s.t - Math.sin(s.t * Math.PI) * s.arc;
      const prevT = Math.max(0, s.t - 0.09);
      const px = s.x1 + (s.x2 - s.x1) * prevT;
      const py = s.y1 + (s.y2 - s.y1) * prevT - Math.sin(prevT * Math.PI) * s.arc;

      ctx.globalAlpha = 0.95;
      ctx.strokeStyle = s.color;
      ctx.lineWidth = s.heavy ? 3 : 2.2;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(x, y);
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(x, y, s.heavy ? 2.8 : 2.1, 0, Math.PI * 2);
      ctx.fill();
    }

    for (let i = planes.length - 1; i >= 0; i--) {
      const p = planes[i];
      p.t += 0.024;
      if (p.t < 0) continue;
      if (p.t >= 0.52 && !p.bombed) {
        p.bombed = true;
        spawnExplosion(p.tx, p.ty, 1.35);
        shakeScreen(1.25);
      }
      if (p.t >= 1) {
        planes.splice(i, 1);
        continue;
      }
      const x = p.x1 + (p.x2 - p.x1) * p.t;
      const y = p.y1 + (p.y2 - p.y1) * p.t;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(p.ang);
      ctx.globalAlpha = 0.9;
      ctx.fillStyle = '#e5eef5';
      ctx.beginPath();
      ctx.moveTo(14, 0);
      ctx.lineTo(-8, -4);
      ctx.lineTo(-4, 0);
      ctx.lineTo(-8, 4);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(3, 0);
      ctx.lineTo(-5, -15);
      ctx.lineTo(-9, -15);
      ctx.lineTo(-3, 0);
      ctx.lineTo(-9, 15);
      ctx.lineTo(-5, 15);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    for (let i = particles.length - 1; i >= 0; i--) {
      const pt = particles[i];
      pt.x += pt.vx;
      pt.y += pt.vy;
      pt.vx *= 0.96;
      pt.vy *= 0.96;
      if (!pt.smoke) pt.vy += 0.05;
      pt.life -= pt.decay;
      if (pt.life <= 0) {
        particles.splice(i, 1);
        continue;
      }
      ctx.globalAlpha = Math.max(0, pt.life);
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.r * (pt.smoke ? 1.5 - pt.life * 0.5 : pt.life), 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.globalAlpha = 1;
    rafId = requestAnimationFrame(tick);
  }

  function mountToggle() {
    if (document.getElementById('war-fx-toggle')) return;
    const host =
      document.querySelector('.topbar-actions, .top-actions, .header-actions, header .actions, .topbar') ||
      document.body;
    if (!host) return;
    const btn = document.createElement('button');
    btn.id = 'war-fx-toggle';
    btn.type = 'button';
    btn.className = 'war-audio-btn';
    btn.title = '切换战场特效';
    const sync = () => {
      btn.textContent = enabled ? '✦ 特效开' : '✧ 特效关';
      btn.classList.toggle('is-muted', !enabled);
    };
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      api.setEnabled(!enabled);
      sync();
    });
    host.appendChild(btn);
    sync();
  }

  function bindInteractiveFeedback() {
    if (typeof document === 'undefined') return;
    document.addEventListener(
      'click',
      (e) => {
        if (!enabled) return;
        const btn = e.target && e.target.closest && e.target.closest('button, .zi-action-btn, .cmd-btn');
        if (!btn) return;
        const txt = (btn.textContent || '').trim();
        const rect = btn.getBoundingClientRect();
        const cx = e.clientX || rect.left + rect.width / 2;
        const cy = e.clientY || rect.top + rect.height / 2;
        spawnClickSpark(cx, cy);
        const mapEl = document.querySelector('#map-canvas, canvas');
        const mr = mapEl ? mapEl.getBoundingClientRect() : null;
        if (/总攻|发起进攻|突击|出征/.test(txt)) {
          spawnOrderPulse(cx, cy, '#ff6b4a');
          if (mr) spawnChargeWave(cx, cy, mr.left + mr.width * 0.55, mr.top + mr.height * 0.44);
        } else if (/坦克|装甲|战车/.test(txt)) {
          if (mr) spawnTankAssault(cx, cy, mr.left + mr.width * 0.54, mr.top + mr.height * 0.45);
        } else if (/空军|空袭|轰炸/.test(txt)) {
          if (mr) spawnBomberSquadron(mr.left + 80, mr.top + mr.height * 0.72, mr.left + mr.width * 0.58, mr.top + mr.height * 0.42);
        } else if (/喀秋莎|炮/.test(txt)) {
          if (mr) spawnKatyushaBarrage(cx, cy, mr.left + mr.width * 0.56, mr.top + mr.height * 0.44);
        } else if (/国策|决议/.test(txt)) {
          showStamp('军令签发', 'gold');
        }
      },
      true
    );
  }

  const api = {
    isEnabled: () => enabled,
    setEnabled(val) {
      enabled = Boolean(val);
      try {
        localStorage.setItem(STORAGE_KEY, enabled ? '1' : '0');
      } catch {}
      if (enabled) {
        ensureLayer();
      } else if (ctx && canvas) {
        ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
      }
    },
    spawnClickSpark,
    spawnExplosion,
    spawnArtillery,
    spawnKatyushaBarrage,
    spawnChargeWave,
    spawnTankAssault,
    spawnBomberSquadron,
    spawnAirStrike,
    spawnNavalSalvo,
    spawnOrderPulse,
    shakeScreen,
    showStamp,
    showRadioComms,
    showBanner,
  };

  if (typeof window !== 'undefined') {
    window.WarFX = api;
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', () => {
        ensureLayer();
        mountToggle();
        bindInteractiveFeedback();
      });
    } else {
      ensureLayer();
      mountToggle();
      bindInteractiveFeedback();
    }
  }
})();
