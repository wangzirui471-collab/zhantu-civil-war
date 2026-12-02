(function () {
  'use strict';

  const STORAGE_KEY = 'zhantu_audio_prefs_v1';
  let ctx = null;
  let masterGain = null;
  let noiseBuffer = null;
  let muted = false;
  let volume = 0.65;
  const lastPlayedAt = Object.create(null);

  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
    if (typeof saved.muted === 'boolean') muted = saved.muted;
    if (typeof saved.volume === 'number' && saved.volume >= 0 && saved.volume <= 1) volume = saved.volume;
  } catch {}

  function savePrefs() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ muted, volume }));
    } catch {}
  }

  function ensureContext() {
    if (typeof window === 'undefined') return null;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    if (!ctx) {
      ctx = new AC();
      masterGain = ctx.createGain();
      masterGain.gain.value = muted ? 0 : volume;
      masterGain.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    if (!noiseBuffer && ctx) {
      const len = ctx.sampleRate * 1.5;
      noiseBuffer = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = Math.random() * 2 - 1;
      }
    }
    return ctx;
  }

  function tone(freq, endFreq, duration, type, gainVal, delay = 0) {
    const ac = ensureContext();
    if (!ac || !masterGain || muted) return;
    const t = ac.currentTime + delay;
    const osc = ac.createOscillator();
    const g = ac.createGain();
    osc.type = type || 'triangle';
    osc.frequency.setValueAtTime(Math.max(25, freq), t);
    if (endFreq && endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(25, endFreq), t + duration);
    }
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gainVal, t + Math.min(0.015, duration * 0.2));
    g.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    osc.connect(g);
    g.connect(masterGain);
    osc.start(t);
    osc.stop(t + duration + 0.02);
  }

  function noise(duration, filterType, freqStart, freqEnd, gainVal, delay = 0) {
    const ac = ensureContext();
    if (!ac || !masterGain || !noiseBuffer || muted) return;
    const t = ac.currentTime + delay;
    const src = ac.createBufferSource();
    src.buffer = noiseBuffer;
    const filter = ac.createBiquadFilter();
    filter.type = filterType || 'bandpass';
    filter.frequency.setValueAtTime(Math.max(40, freqStart), t);
    if (freqEnd && freqEnd !== freqStart) {
      filter.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), t + duration);
    }
    filter.Q.value = 1.4;
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gainVal, t + Math.min(0.02, duration * 0.25));
    g.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    src.connect(filter);
    filter.connect(g);
    g.connect(masterGain);
    src.start(t);
    src.stop(t + duration + 0.03);
  }

  const EFFECTS = {
    hover() {
      tone(920, 680, 0.035, 'sine', 0.045);
    },
    click() {
      tone(520, 260, 0.055, 'triangle', 0.14);
      noise(0.025, 'highpass', 1800, 1200, 0.05);
    },
    tab() {
      noise(0.06, 'bandpass', 1400, 650, 0.12);
      tone(380, 560, 0.065, 'triangle', 0.1);
    },
    selectUnit() {
      tone(780, 780, 0.045, 'sine', 0.1);
      tone(1040, 1040, 0.055, 'sine', 0.09, 0.055);
      noise(0.04, 'lowpass', 420, 180, 0.12);
    },
    selectCity() {
      tone(290, 160, 0.07, 'triangle', 0.16);
      tone(580, 440, 0.045, 'sine', 0.06, 0.015);
    },
    orderAttack() {
      // 枪栓上膛 + 冲锋短号
      noise(0.045, 'bandpass', 2200, 900, 0.15);
      tone(440, 440, 0.11, 'sawtooth', 0.11, 0.05);
      tone(659.25, 659.25, 0.18, 'sawtooth', 0.13, 0.16);
    },
    orderMove() {
      // 沉稳行军踏步两拍
      noise(0.06, 'lowpass', 360, 140, 0.16, 0);
      tone(130, 80, 0.07, 'sine', 0.14, 0);
      noise(0.06, 'lowpass', 360, 140, 0.14, 0.14);
      tone(125, 75, 0.07, 'sine', 0.12, 0.14);
    },
    orderDefend() {
      // 铁锹筑垒 + 重金属落锁
      noise(0.09, 'bandpass', 950, 400, 0.16);
      tone(190, 95, 0.12, 'square', 0.1, 0.04);
      tone(310, 290, 0.08, 'triangle', 0.11, 0.12);
    },
    orderAir() {
      // 战机呼啸掠过
      noise(0.45, 'bandpass', 280, 1650, 0.18, 0);
      noise(0.35, 'bandpass', 1650, 320, 0.14, 0.22);
      tone(220, 390, 0.3, 'sawtooth', 0.05, 0.05);
    },
    orderNaval() {
      // 战舰低沉蒸汽汽笛
      tone(146.8, 142, 0.48, 'sawtooth', 0.12, 0);
      tone(220, 214, 0.46, 'triangle', 0.08, 0.02);
    },
    policyStamp() {
      // 指挥部木质公章重盖
      tone(160, 62, 0.14, 'sine', 0.24, 0);
      noise(0.08, 'lowpass', 580, 180, 0.2, 0.01);
      tone(420, 210, 0.06, 'triangle', 0.1, 0.03);
    },
    timeTick() {
      tone(1180, 980, 0.028, 'sine', 0.065);
      noise(0.02, 'highpass', 2400, 1800, 0.04);
    },
    battleCannon() {
      // 重炮轰鸣 + 远方机枪点射
      tone(110, 36, 0.36, 'sine', 0.26, 0);
      noise(0.34, 'lowpass', 720, 110, 0.24, 0);
      noise(0.03, 'bandpass', 1600, 900, 0.11, 0.18);
      noise(0.03, 'bandpass', 1700, 900, 0.1, 0.24);
    },
    explosion() {
      tone(95, 28, 0.5, 'sawtooth', 0.22, 0);
      noise(0.55, 'lowpass', 950, 90, 0.3, 0);
    },
    victory() {
      // 凯旋号角三连音 + 长音
      const notes = [392, 523.25, 659.25, 783.99];
      const times = [0, 0.13, 0.26, 0.4];
      const durs = [0.12, 0.12, 0.13, 0.55];
      notes.forEach((f, idx) => {
        tone(f, f * 1.005, durs[idx], 'sawtooth', 0.11, times[idx]);
        tone(f * 0.5, f * 0.5, durs[idx], 'triangle', 0.08, times[idx]);
      });
    },
    alert() {
      tone(880, 660, 0.14, 'sawtooth', 0.11, 0);
      tone(880, 660, 0.14, 'sawtooth', 0.11, 0.18);
    },
    saveLoad() {
      tone(480, 640, 0.07, 'triangle', 0.12, 0);
      tone(640, 860, 0.09, 'sine', 0.11, 0.07);
    },
    splash() {
      // 开场定音鼓 + 雄浑铜管和弦
      tone(82.4, 52, 0.75, 'sine', 0.28, 0);
      noise(0.25, 'lowpass', 420, 120, 0.18, 0);
      tone(196, 196, 0.9, 'sawtooth', 0.08, 0.12);
      tone(293.66, 293.66, 0.9, 'triangle', 0.08, 0.14);
      tone(392, 392, 0.95, 'sawtooth', 0.07, 0.16);
    },
  };

  function play(kind) {
    if (muted) return;
    const fn = EFFECTS[kind] || EFFECTS.click;
    const now = Date.now();
    const minGap = kind === 'hover' ? 75 : 42;
    if (lastPlayedAt[kind] && now - lastPlayedAt[kind] < minGap) return;
    lastPlayedAt[kind] = now;
    try {
      fn();
    } catch {}
  }

  function classifyElement(el) {
    if (!el || !el.closest) return null;
    const btn = el.closest('button, [role="button"], .zi-leader-card, .zi-tab, .zi-action-btn, .unit-row, .city-row, .tab-btn, .nav-btn, .speed-btn, .cmd-btn');
    if (!btn) return null;
    const id = (btn.id || '').toLowerCase();
    const cls = (btn.className || '').toString().toLowerCase();
    const txt = (btn.textContent || '').trim();

    if (id.includes('mute') || id.includes('audio')) return null;
    if (cls.includes('zi-leader-card')) return 'selectUnit';
    if (cls.includes('zi-tab') || cls.includes('tab')) return 'tab';
    if (id.includes('launch') || /出征|开战|发起进攻|总攻|进攻|突击/.test(txt)) return 'orderAttack';
    if (/行军|调动|转移|推进|集结/.test(txt)) return 'orderMove';
    if (/防御|固守|死守|筑垒|工事|驻守/.test(txt)) return 'orderDefend';
    if (/空军|轰炸|空袭|制空|空投/.test(txt)) return 'orderAir';
    if (/海军|舰队|护航|登陆|渡海|破交/.test(txt)) return 'orderNaval';
    if (/国策|决议|动员|法案|编制|生产|科研|法令|批准/.test(txt)) return 'policyStamp';
    if (/存档|读档|导出|导入|保存/.test(txt)) return 'saveLoad';
    if (/暂停|倍速|推进|天|日|step|speed/.test(txt) || cls.includes('speed')) return 'timeTick';
    if (cls.includes('unit')) return 'selectUnit';
    if (cls.includes('city')) return 'selectCity';
    return 'click';
  }

  function syncMuteButton() {
    const btn = document.getElementById('war-audio-toggle');
    if (!btn) return;
    btn.textContent = muted ? '🔇 音效关' : '🔊 音效开';
    btn.classList.toggle('is-muted', muted);
  }

  function mountAudioButton() {
    if (document.getElementById('war-audio-toggle')) return;
    const host =
      document.querySelector('.topbar-actions, .top-actions, .header-actions, header .actions, .topbar') ||
      document.body;
    if (!host) return;
    const btn = document.createElement('button');
    btn.id = 'war-audio-toggle';
    btn.type = 'button';
    btn.className = 'war-audio-btn';
    btn.title = '切换战争音效';
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      api.setMuted(!muted);
      if (!muted) play('click');
    });
    host.appendChild(btn);
    syncMuteButton();
  }

  function bindGlobalEvents() {
    if (typeof document === 'undefined') return;
    const unlockOnce = () => {
      ensureContext();
      document.removeEventListener('pointerdown', unlockOnce, true);
      document.removeEventListener('keydown', unlockOnce, true);
    };
    document.addEventListener('pointerdown', unlockOnce, true);
    document.addEventListener('keydown', unlockOnce, true);

    document.addEventListener(
      'click',
      (e) => {
        const kind = classifyElement(e.target);
        if (kind) play(kind);
      },
      true
    );

    let lastHoverTarget = null;
    document.addEventListener(
      'mouseover',
      (e) => {
        const btn = e.target && e.target.closest && e.target.closest('button, .zi-leader-card, .zi-tab, .zi-action-btn');
        if (!btn || btn === lastHoverTarget) return;
        lastHoverTarget = btn;
        play('hover');
      },
      true
    );

    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', mountAudioButton);
    } else {
      mountAudioButton();
    }
  }

  const api = {
    play,
    unlock: ensureContext,
    isMuted: () => muted,
    setMuted(val) {
      muted = Boolean(val);
      if (masterGain && ctx) {
        masterGain.gain.setValueAtTime(muted ? 0 : volume, ctx.currentTime);
      }
      savePrefs();
      syncMuteButton();
    },
    getVolume: () => volume,
    setVolume(val) {
      volume = Math.max(0, Math.min(1, Number(val) || 0));
      if (masterGain && ctx && !muted) {
        masterGain.gain.setValueAtTime(volume, ctx.currentTime);
      }
      savePrefs();
    },
    effects: Object.keys(EFFECTS),
  };

  if (typeof window !== 'undefined') {
    window.WarAudio = api;
    bindGlobalEvents();
  }
})();
