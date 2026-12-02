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
  let rafId = 0;
  let particles = [];
  let shells = [];
  let rings = [];
  let planes = [];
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
    const count = 26;
    for (let i = 0; i < count; i++) {
      embers.push({
        x: Math.random() * window.innerWidth,
        y: Math.random() * window.innerHeight,
        vx: (Math.random() - 0.3) * 0.45,
        vy: -0.25 - Math.random() * 0.55,
        r: 0.8 + Math.random() * 1.7,
        alpha: 0.14 + Math.random() * 0.32,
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
    if (!rafId && enabled) {
      rafId = requestAnimationFrame(tick);
    }
    return true;
  }

  function spawnExplosion(x, y, intensity = 1) {
    if (!enabled || !ensureLayer()) return;
    const count = Math.round(22 * intensity);
    rings.push({
      x,
      y,
      r: 4,
      maxR: 42 + 26 * intensity,
      alpha: 0.9,
      color: '#ffb454',
    });
    rings.push({
      x,
      y,
      r: 2,
      maxR: 26 + 16 * intensity,
      alpha: 0.85,
      color: '#ff5238',
    });
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = (1.2 + Math.random() * 4.2) * Math.sqrt(intensity);
      const isSmoke = i % 3 === 0;
      particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - (isSmoke ? 0.5 : 0),
        r: isSmoke ? 6 + Math.random() * 7 : 1.5 + Math.random() * 2.5,
        life: 1,
        decay: isSmoke ? 0.018 + Math.random() * 0.012 : 0.032 + Math.random() * 0.02,
        color: isSmoke ? 'rgba(90,82,76,0.55)' : Math.random() > 0.4 ? '#ffcc66' : '#ff5b36',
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
      arc: Math.min(120, Math.hypot(x2 - x1, y2 - y1) * 0.28 + 24),
      color,
    });
  }

  function spawnAirStrike(x1, y1, x2, y2) {
    if (!enabled || !ensureLayer()) return;
    const dx = x2 - x1;
    const dy = y2 - y1;
    const ang = Math.atan2(dy, dx);
    planes.push({
      x1: x1 - Math.cos(ang) * 90,
      y1: y1 - Math.sin(ang) * 90,
      x2: x2 + Math.cos(ang) * 110,
      y2: y2 + Math.sin(ang) * 110,
      tx: x2,
      ty: y2,
      ang,
      t: 0,
      bombed: false,
    });
    rings.push({
      x: x2,
      y: y2,
      r: 34,
      maxR: 8,
      alpha: 0.78,
      color: '#ff4d4f',
      shrink: true,
    });
  }

  function spawnOrderPulse(x, y, color = '#e4bc69') {
    if (!enabled || !ensureLayer()) return;
    rings.push({ x, y, r: 6, maxR: 38, alpha: 0.9, color });
    rings.push({ x, y, r: 2, maxR: 22, alpha: 0.75, color: '#ffffff' });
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

    // 1. 战场边缘微弱余烬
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

    // 2. 冲击波圆环
    for (let i = rings.length - 1; i >= 0; i--) {
      const rg = rings[i];
      if (rg.shrink) {
        rg.r -= 0.9;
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

    // 3. 曳光炮弹抛物线
    for (let i = shells.length - 1; i >= 0; i--) {
      const s = shells[i];
      s.t += s.speed;
      if (s.t >= 1) {
        spawnExplosion(s.x2, s.y2, 0.9);
        shells.splice(i, 1);
        continue;
      }
      const x = s.x1 + (s.x2 - s.x1) * s.t;
      const y = s.y1 + (s.y2 - s.y1) * s.t - Math.sin(s.t * Math.PI) * s.arc;
      const prevT = Math.max(0, s.t - 0.08);
      const px = s.x1 + (s.x2 - s.x1) * prevT;
      const py = s.y1 + (s.y2 - s.y1) * prevT - Math.sin(prevT * Math.PI) * s.arc;

      ctx.globalAlpha = 0.95;
      ctx.strokeStyle = s.color;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(x, y);
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(x, y, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // 4. 战机编队掠过
    for (let i = planes.length - 1; i >= 0; i--) {
      const p = planes[i];
      p.t += 0.024;
      if (p.t >= 0.52 && !p.bombed) {
        p.bombed = true;
        spawnExplosion(p.tx, p.ty, 1.35);
        shakeScreen(1.2);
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
      ctx.globalAlpha = 0.88;
      ctx.fillStyle = '#e5eef5';
      ctx.beginPath();
      ctx.moveTo(14, 0);
      ctx.lineTo(-8, -4);
      ctx.lineTo(-4, 0);
      ctx.lineTo(-8, 4);
      ctx.closePath();
      ctx.fill();
      // 机翼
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

    // 5. 爆炸火星与硝烟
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
        if (/发起进攻|总攻|突击|出征/.test(txt)) {
          spawnOrderPulse(cx, cy, '#ff6b4a');
          const mapEl = document.querySelector('#map-canvas, canvas');
          if (mapEl) {
            const mr = mapEl.getBoundingClientRect();
            spawnArtillery(cx, cy, mr.left + mr.width * (0.42 + Math.random() * 0.25), mr.top + mr.height * (0.35 + Math.random() * 0.25));
          }
        } else if (/空军|空袭|轰炸/.test(txt)) {
          const mapEl = document.querySelector('#map-canvas, canvas');
          if (mapEl) {
            const mr = mapEl.getBoundingClientRect();
            spawnAirStrike(mr.left + 80, mr.top + mr.height * 0.7, mr.left + mr.width * 0.58, mr.top + mr.height * 0.42);
          }
        } else if (/行军|防御|固守|国策|决议/.test(txt)) {
          spawnOrderPulse(cx, cy, '#e4bc69');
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
    spawnExplosion,
    spawnArtillery,
    spawnAirStrike,
    spawnOrderPulse,
    shakeScreen,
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
