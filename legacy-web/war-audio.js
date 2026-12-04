(function () {
  'use strict';

  const STORAGE_KEY = 'zhantu_audio_prefs_v2';
  let ctx = null;
  let masterGain = null;
  let voiceGain = null;
  let noiseBuffer = null;
  let effectsDuck = null;
  const sampleKeys = new Set(["airBombing","airIntercept","airOrderConfirm","alert","artilleryBarrage","battleCannon","bugleCharge","bugleRoc","click","engineerFort","explosion","heavyArmor","hover","industryForge","intelMorse","intro_act1_sfx","intro_act2_sfx","intro_act3_sfx","legacy_artillery","legacy_bugle","legacy_click","legacy_nuke","modalClose","modalOpen","navalFleet","navalOrderConfirm","orderAttack","orderDefend","orderMove","policyStamp","radioMic","railSupply","rifleVolley","rocketSalvo","saveLoad","searchKey","selectChange","selectCity","selectUnit","setting","splash","tab","tankMove","timeTick","toggleOff","toggleOn","victory","zoom"]);
  const sampleBytes = new Map();
  const sampleBuffers = new Map();
  const aliases = { bugle: 'bugleCharge', orderAir: 'airBombing', orderNaval: 'navalFleet' };

  function fetchSample(key) {
    if (!sampleKeys.has(key)) return Promise.resolve(null);
    if (!sampleBytes.has(key)) {
      const url = '../assets/audio/sfx/' + key + '.wav';
      sampleBytes.set(key, fetch(url).then(response => response.ok ? response.arrayBuffer() : null).catch(() => null));
    }
    return sampleBytes.get(key);
  }

  function effectBuffer(key) {
    key = aliases[key] || key;
    if (!sampleKeys.has(key)) return Promise.resolve(null);
    if (!sampleBuffers.has(key)) {
      sampleBuffers.set(key, fetchSample(key).then(bytes => {
        const ac = bytes && ensureContext();
        return ac ? ac.decodeAudioData(bytes.slice(0)) : null;
      }).catch(() => null));
    }
    return sampleBuffers.get(key);
  }

  function duckEffects(level) {
    if (!ctx || !effectsDuck) return;
    effectsDuck.gain.setTargetAtTime(level, ctx.currentTime, 0.035);
  }
  let muted = false;
  let voiceMuted = false;
  let volume = 0.72;
  let voiceVolume = 0.88;
  let voiceManifest = null;
  let activeAudioEl = null;
  let lastVoiceAt = 0;
  const lastPlayedAt = Object.create(null);

  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
    if (typeof saved.muted === 'boolean') muted = saved.muted;
    if (typeof saved.voiceMuted === 'boolean') voiceMuted = saved.voiceMuted;
    if (typeof saved.volume === 'number' && saved.volume >= 0 && saved.volume <= 1) volume = saved.volume;
    if (typeof saved.voiceVolume === 'number' && saved.voiceVolume >= 0 && saved.voiceVolume <= 1) voiceVolume = saved.voiceVolume;
  } catch {}

  function savePrefs() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ muted, voiceMuted, volume, voiceVolume }));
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
      effectsDuck = ctx.createGain();
      masterGain.connect(effectsDuck);
      effectsDuck.connect(ctx.destination);

      voiceGain = ctx.createGain();
      voiceGain.gain.value = voiceMuted || muted ? 0 : voiceVolume;
      voiceGain.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    if (!noiseBuffer && ctx) {
      const len = ctx.sampleRate * 2;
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
    g.gain.linearRampToValueAtTime(gainVal, t + Math.min(0.012, duration * 0.2));
    g.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    osc.connect(g);
    g.connect(masterGain);
    osc.start(t);
    osc.stop(t + duration + 0.025);
  }

  function noise(duration, filterType, freqStart, freqEnd, gainVal, delay = 0, q = 1.4) {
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
    filter.Q.value = q;
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gainVal, t + Math.min(0.018, duration * 0.25));
    g.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    src.connect(filter);
    filter.connect(g);
    g.connect(masterGain);
    src.start(t);
    src.stop(t + duration + 0.03);
  }

  const EFFECTS = {
    // ── 清脆动听界面交互音效 ──
    hover() {
      tone(1480, 1180, 0.028, 'sine', 0.032);
    },
    click() {
      tone(1046, 660, 0.045, 'sine', 0.1);
      tone(2092, 1560, 0.03, 'triangle', 0.045);
      noise(0.018, 'highpass', 2600, 1800, 0.035);
    },
    setting() {
      tone(1320, 1760, 0.042, 'sine', 0.095, 0);
      tone(1760, 1320, 0.045, 'triangle', 0.06, 0.038);
    },
    toggleOn() {
      tone(784, 784, 0.045, 'sine', 0.1, 0);
      tone(1174.6, 1174.6, 0.07, 'sine', 0.11, 0.045);
    },
    toggleOff() {
      tone(987.7, 987.7, 0.045, 'sine', 0.09, 0);
      tone(659.2, 659.2, 0.07, 'sine', 0.09, 0.045);
    },
    selectChange() {
      tone(1100, 1480, 0.045, 'triangle', 0.09);
      noise(0.02, 'highpass', 3000, 2200, 0.04);
    },
    modalOpen() {
      tone(523.25, 659.25, 0.06, 'sine', 0.09, 0);
      tone(783.99, 1046.5, 0.08, 'sine', 0.085, 0.045);
    },
    modalClose() {
      tone(880, 587.3, 0.06, 'sine', 0.085, 0);
      tone(587.3, 440, 0.06, 'triangle', 0.07, 0.035);
    },
    zoom() {
      tone(1560, 1120, 0.035, 'sine', 0.08);
      noise(0.022, 'bandpass', 2400, 1200, 0.05);
    },
    searchKey() {
      noise(0.018, 'highpass', 2800, 2000, 0.055);
      tone(1420, 980, 0.02, 'triangle', 0.045);
    },
    tab() {
      noise(0.045, 'bandpass', 1800, 950, 0.09);
      tone(660, 990, 0.055, 'sine', 0.09);
    },
    saveLoad() {
      tone(587.33, 587.33, 0.06, 'sine', 0.1, 0);
      tone(880, 880, 0.06, 'sine', 0.1, 0.055);
      tone(1174.66, 1174.66, 0.11, 'sine', 0.11, 0.11);
    },
    selectUnit() {
      tone(988, 988, 0.04, 'sine', 0.09, 0);
      tone(1318, 1318, 0.055, 'sine', 0.09, 0.048);
      noise(0.035, 'lowpass', 480, 180, 0.11);
    },
    selectCity() {
      tone(340, 190, 0.065, 'triangle', 0.14);
      tone(880, 660, 0.045, 'sine', 0.06, 0.015);
    },
    timeTick() {
      tone(1480, 1220, 0.026, 'sine', 0.065);
      noise(0.018, 'highpass', 2800, 2000, 0.038);
    },

    // ── 全兵种与全任务专属战争音效 ──
    bugleCharge() {
      // 经典解放军冲锋号：G4 -> C5 -> E5 -> G5 -> E5 -> G5 + 步枪齐射
      const seq = [
        [392.0, 0.0, 0.12],
        [523.25, 0.12, 0.12],
        [659.25, 0.24, 0.13],
        [783.99, 0.37, 0.18],
        [659.25, 0.56, 0.1],
        [783.99, 0.67, 0.36],
      ];
      for (const [f, d, dur] of seq) {
        tone(f, f * 1.008, dur, 'sawtooth', 0.095, d);
        tone(f * 0.5, f * 0.5, dur, 'triangle', 0.065, d);
      }
      // 远方齐射爆响
      noise(0.05, 'bandpass', 2100, 850, 0.14, 0.42);
      noise(0.05, 'bandpass', 1900, 800, 0.12, 0.55);
      noise(0.06, 'bandpass', 2200, 750, 0.13, 0.72);
    },
    orderAttack() {
      noise(0.045, 'bandpass', 2300, 950, 0.14);
      tone(523.25, 523.25, 0.1, 'sawtooth', 0.095, 0.05);
      tone(783.99, 783.99, 0.2, 'sawtooth', 0.11, 0.15);
    },
    orderMove() {
      noise(0.055, 'lowpass', 380, 140, 0.15, 0);
      tone(135, 82, 0.07, 'sine', 0.13, 0);
      noise(0.055, 'lowpass', 380, 140, 0.14, 0.13);
      tone(130, 78, 0.07, 'sine', 0.12, 0.13);
      noise(0.055, 'lowpass', 380, 140, 0.12, 0.26);
    },
    orderDefend() {
      noise(0.09, 'bandpass', 980, 420, 0.15);
      tone(210, 100, 0.11, 'square', 0.09, 0.04);
      tone(330, 310, 0.08, 'triangle', 0.11, 0.12);
    },
    tankMove() {
      // 坦克柴油机轰鸣 + 履带节律咔哒 + 主炮低鸣
      tone(68, 86, 0.52, 'sawtooth', 0.11, 0);
      tone(44, 52, 0.55, 'triangle', 0.16, 0);
      for (let i = 0; i < 6; i++) {
        noise(0.04, 'bandpass', 1400, 700, 0.09, 0.06 + i * 0.08, 2.2);
      }
      tone(125, 42, 0.28, 'sine', 0.22, 0.36);
      noise(0.24, 'lowpass', 620, 120, 0.2, 0.36);
    },
    heavyArmor() {
      // 重兵甲/机械化兵团出动：厚重车队轰鸣 + 整齐重靴 + 重机枪拉栓
      tone(58, 72, 0.48, 'sawtooth', 0.09, 0);
      tone(92, 62, 0.14, 'sine', 0.18, 0.04);
      tone(92, 62, 0.14, 'sine', 0.18, 0.2);
      noise(0.05, 'bandpass', 2400, 1100, 0.14, 0.28);
      noise(0.05, 'bandpass', 2100, 950, 0.13, 0.36);
    },
    artilleryBarrage() {
      // 喀秋莎/重炮群齐射：多发火箭弹尖啸 + 连环重炮爆炸
      for (let i = 0; i < 4; i++) {
        const d = i * 0.11;
        noise(0.18, 'bandpass', 650, 2600, 0.13, d, 2.5);
        tone(118, 36, 0.32, 'sine', 0.22, d + 0.12);
        noise(0.3, 'lowpass', 860, 110, 0.22, d + 0.12);
      }
    },
    airBombing() {
      // 轰炸机编队呼啸 + 航弹尖啸坠落 + 连续地毯爆炸
      noise(0.42, 'bandpass', 260, 1550, 0.16, 0);
      tone(210, 340, 0.32, 'sawtooth', 0.045, 0.04);
      tone(980, 220, 0.26, 'sine', 0.08, 0.24);
      tone(98, 28, 0.42, 'sine', 0.26, 0.45);
      noise(0.45, 'lowpass', 950, 95, 0.26, 0.45);
      tone(90, 26, 0.45, 'sine', 0.24, 0.64);
      noise(0.48, 'lowpass', 900, 90, 0.24, 0.64);
    },
    airIntercept() {
      // 战机俯冲 + 机炮点射
      noise(0.36, 'bandpass', 380, 1850, 0.16, 0);
      for (let i = 0; i < 5; i++) {
        noise(0.032, 'bandpass', 1850, 820, 0.13, 0.15 + i * 0.055);
      }
    },
    airOrder: null, // 由 init 映射兼容旧键
    orderAir() {
      EFFECTS.airBombing();
    },
    navalFleet() {
      // 战舰蒸汽汽笛 + 舰炮齐射
      tone(130.8, 126, 0.55, 'sawtooth', 0.11, 0);
      tone(196, 190, 0.52, 'triangle', 0.075, 0.03);
      tone(105, 34, 0.36, 'sine', 0.22, 0.32);
      noise(0.32, 'lowpass', 720, 120, 0.2, 0.32);
    },
    orderNaval() {
      EFFECTS.navalFleet();
    },
    engineerFort() {
      noise(0.08, 'bandpass', 1350, 620, 0.14, 0);
      tone(520, 340, 0.06, 'triangle', 0.12, 0.02);
      noise(0.09, 'bandpass', 1100, 480, 0.14, 0.14);
      tone(280, 190, 0.08, 'square', 0.08, 0.18);
    },
    railSupply() {
      // 蒸汽火车汽笛 + 铁轨况且声
      tone(349.23, 342, 0.32, 'sawtooth', 0.08, 0);
      tone(440, 432, 0.32, 'triangle', 0.07, 0.02);
      noise(0.05, 'bandpass', 850, 320, 0.12, 0.28);
      noise(0.05, 'bandpass', 850, 320, 0.1, 0.42);
    },
    intelMorse() {
      // 经典摩斯电码 · — · · —
      const dots = [
        [0, 0.045],
        [0.08, 0.12],
        [0.24, 0.045],
        [0.32, 0.045],
        [0.4, 0.12],
      ];
      for (const [d, dur] of dots) {
        tone(1120, 1120, dur, 'sine', 0.09, d);
      }
    },
    industryForge() {
      tone(1380, 920, 0.09, 'triangle', 0.12, 0);
      noise(0.04, 'highpass', 2200, 1400, 0.08, 0);
      tone(1480, 980, 0.1, 'triangle', 0.11, 0.14);
    },
    policyStamp() {
      tone(160, 62, 0.14, 'sine', 0.24, 0);
      noise(0.08, 'lowpass', 580, 180, 0.2, 0.01);
      tone(523.25, 392, 0.07, 'triangle', 0.1, 0.04);
    },
    battleCannon() {
      tone(110, 34, 0.38, 'sine', 0.26, 0);
      noise(0.36, 'lowpass', 740, 105, 0.24, 0);
      noise(0.03, 'bandpass', 1650, 900, 0.12, 0.16);
      noise(0.03, 'bandpass', 1750, 900, 0.11, 0.23);
    },
    explosion() {
      tone(92, 26, 0.52, 'sawtooth', 0.23, 0);
      noise(0.56, 'lowpass', 960, 88, 0.3, 0);
    },
    victory() {
      const notes = [392, 523.25, 659.25, 783.99, 1046.5];
      const times = [0, 0.12, 0.24, 0.38, 0.55];
      const durs = [0.11, 0.11, 0.13, 0.16, 0.62];
      notes.forEach((f, idx) => {
        tone(f, f * 1.004, durs[idx], 'sawtooth', 0.095, times[idx]);
        tone(f * 0.5, f * 0.5, durs[idx], 'triangle', 0.075, times[idx]);
      });
    },
    alert() {
      tone(880, 640, 0.16, 'sawtooth', 0.11, 0);
      tone(880, 640, 0.16, 'sawtooth', 0.11, 0.2);
    },
    splash() {
      tone(82.4, 52, 0.75, 'sine', 0.28, 0);
      noise(0.25, 'lowpass', 420, 120, 0.18, 0);
      tone(196, 196, 0.9, 'sawtooth', 0.08, 0.12);
      tone(293.66, 293.66, 0.9, 'triangle', 0.08, 0.14);
      tone(392, 392, 0.95, 'sawtooth', 0.07, 0.16);
    },
  };
  delete EFFECTS.airOrder;

  function play(kind) {
    kind = aliases[kind] || kind;
    if (muted) return;
    const fn = EFFECTS[kind] || EFFECTS.click;
    const now = Date.now();
    const minGap = kind === 'hover' ? 110 : kind === 'searchKey' ? 75 : /^(battleCannon|rifleVolley|artilleryBarrage|rocketSalvo)$/.test(kind) ? 650 : 90;
    if (lastPlayedAt[kind] && now - lastPlayedAt[kind] < minGap) return;
    lastPlayedAt[kind] = now;
    const ac = ensureContext();
    if (!ac) return;
    effectBuffer(kind).then(sample => {
      if (muted || (Date.now() - now > 500 && kind !== 'radioMic')) return;
      if (!sample) {
        if (kind === 'radioMic') noise(0.045, 'bandpass', 1800, 900, 0.08);
        else fn();
        return;
      }
      const source = ac.createBufferSource();
      source.buffer = sample;
      source.connect(masterGain);
      source.start();
    }).catch(() => {});
  }

  async function loadManifest() {
    if (voiceManifest) return voiceManifest;
    try {
      const res = await fetch('../assets/audio/voice/manifest.json');
      if (res.ok) voiceManifest = await res.json();
    } catch {}
    voiceManifest = voiceManifest || {};
    return voiceManifest;
  }

  // 军用电台滤波播放统帅/司令真实语音
  async function playVoice(voiceKey, overrideMeta = {}) {
    if (muted || voiceMuted) return;
    const now = Date.now();
    if (now - lastVoiceAt < 700) return;
    lastVoiceAt = now;

    const manifest = await loadManifest();
    const item = manifest[voiceKey];
    if (!item || !item.file) return;

    const meta = {
      speaker: overrideMeta.speaker || item.speaker,
      role: overrideMeta.role || item.role,
      text: overrideMeta.text || item.text,
      portrait: overrideMeta.portrait || '',
      side: overrideMeta.side || '',
    };

    if (typeof window !== 'undefined' && window.WarFX?.showRadioComms) {
      window.WarFX.showRadioComms(meta);
    }

    try {
      if (activeAudioEl) {
        activeAudioEl.pause();
        activeAudioEl.currentTime = 0;
      }
      // 播放短促电台开麦声
      play('radioMic');
      const audio = new Audio(item.file);
      audio.volume = voiceVolume;
      activeAudioEl = audio;

      // 优先尝试接入电台带通滤波器（300Hz-3300Hz），如浏览器或环境限制则直接播放原音
      const ac = ensureContext();
      if (ac && voiceGain) {
        try {
          const src = ac.createMediaElementSource(audio);
          const hp = ac.createBiquadFilter();
          hp.type = 'highpass';
          hp.frequency.value = 260;
          const lp = ac.createBiquadFilter();
          lp.type = 'lowpass';
          lp.frequency.value = 3400;
          src.connect(hp);
          hp.connect(lp);
          lp.connect(voiceGain);
        } catch {}
      }
      audio.addEventListener('playing', () => {
        if (activeAudioEl === audio) duckEffects(0.36);
      }, {once:true});
      const release = () => { if (activeAudioEl === audio) duckEffects(1); };
      audio.addEventListener('ended', release, {once:true});
      audio.addEventListener('pause', release, {once:true});
      audio.play().catch(release);
    } catch {}
  }

  function classifyElement(el) {
    if (!el || !el.closest) return null;
    const btn = el.closest(
      'button, [role="button"], select, input[type="checkbox"], input[type="radio"], input[type="range"], summary, .zi-leader-card, .zi-tab, .zi-action-btn, .unit-row, .city-row, .tab-btn, .nav-btn, .speed-btn, .cmd-btn, .link-button'
    );
    if (!btn) return null;

    if (btn.tagName === 'INPUT' && (btn.type === 'checkbox' || btn.type === 'radio')) {
      return btn.checked ? 'toggleOn' : 'toggleOff';
    }
    if (btn.tagName === 'SELECT') return 'selectChange';

    const id = (btn.id || '').toLowerCase();
    const cls = (btn.className || '').toString().toLowerCase();
    const txt = (btn.textContent || '').trim();

    if (id.includes('war-audio-toggle') || id.includes('war-voice-toggle')) return null;
    if (id.includes('close') || cls.includes('close') || txt === '×') return 'modalClose';
    if (id.includes('zoom') || id === 'map-reset') return 'zoom';
    if (id.includes('setting') || id.includes('brief-settings') || /设置|自动暂停|偏好|规则|难度/.test(txt)) return 'setting';
    if (cls.includes('zi-leader-card')) return 'selectUnit';
    if (cls.includes('zi-tab') || cls.includes('tab') || id.startsWith('tab-')) return 'tab';
    if (id.includes('launch') || /总攻|发起进攻|出征|开战|突击|强攻/.test(txt)) return 'orderAttack';
    if (/坦克|装甲|战车/.test(txt)) return 'selectUnit';
    if (/重兵|重装|机械化/.test(txt)) return 'selectUnit';
    if (/炮|轰击|喀秋莎/.test(txt)) return 'orderAttack';
    if (/行军|调动|转移|推进|集结/.test(txt)) return 'orderMove';
    if (/防御|固守|死守|筑垒|工事|驻守/.test(txt)) return 'engineerFort';
    if (/空军|轰炸|空袭|制空|空投/.test(txt)) return 'airOrderConfirm';
    if (/海军|舰队|护航|登陆|渡海|破交/.test(txt)) return 'navalOrderConfirm';
    if (/补给|铁路|粮|后勤/.test(txt)) return 'railSupply';
    if (/情报|破译|密电|侦察/.test(txt)) return 'intelMorse';
    if (/生产|科研|编制|工厂|换装/.test(txt)) return 'industryForge';
    if (/国策|决议|动员|法案|法令|批准/.test(txt)) return 'policyStamp';
    if (/存档|读档|导出|导入|保存/.test(txt)) return 'saveLoad';
    if (/暂停|倍速|推进|天|日|step|speed/.test(txt) || cls.includes('speed')) return 'timeTick';
    if (cls.includes('unit')) return 'selectUnit';
    if (cls.includes('city')) return 'selectCity';
    if (/查看|详情|情报|记录|教程|引导/.test(txt)) return 'modalOpen';
    return 'click';
  }

  function syncButtons() {
    const gbtn = document.getElementById('global-audio-toggle');
    if (gbtn) {
      gbtn.textContent = muted ? '🔇 静音' : '🔊 音效';
      gbtn.setAttribute('aria-pressed', String(!muted));
    }
  }

  function mountAudioButtons() {
    const gbtn = document.getElementById('global-audio-toggle');
    if (gbtn && !gbtn.dataset.warAudioBound) {
      gbtn.dataset.warAudioBound = '1';
      gbtn.addEventListener('click', (e) => {
        e.stopImmediatePropagation();
        api.setMuted(!muted);
        if (!muted) play('toggleOn');
      });
    }
    syncButtons();
  }

  function bindGlobalEvents() {
    if (typeof document === 'undefined') return;
    const unlockOnce = () => {
      ensureContext();
      loadManifest();
      document.removeEventListener('pointerdown', unlockOnce, true);
      document.removeEventListener('keydown', unlockOnce, true);
    };
    document.addEventListener('pointerdown', unlockOnce, true);
    document.addEventListener('keydown', unlockOnce, true);

    let lastPointerBtn = null;
    let lastPointerAt = 0;
    document.addEventListener(
      'pointerdown',
      (e) => {
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        const btn = e.target?.closest?.(
          'button, [role="button"], summary, .zi-leader-card, .zi-tab, .zi-action-btn, .unit-row, .city-row, .tab-btn, .nav-btn, .speed-btn, .cmd-btn, .link-button'
        );
        if (!btn) return;
        const kind = classifyElement(btn);
        if (kind) {
          lastPointerBtn = btn;
          lastPointerAt = performance.now();
          play(kind);
        }
      },
      true
    );

    document.addEventListener(
      'click',
      (e) => {
        const btn = e.target?.closest?.(
          'button, [role="button"], select, input[type="checkbox"], input[type="radio"], input[type="range"], summary, .zi-leader-card, .zi-tab, .zi-action-btn, .unit-row, .city-row, .tab-btn, .nav-btn, .speed-btn, .cmd-btn, .link-button'
        );
        if (e.detail > 0 && btn && btn === lastPointerBtn && performance.now() - lastPointerAt < 260) {
          lastPointerBtn = null;
          return;
        }
        const kind = classifyElement(e.target);
        if (kind) play(kind);
      },
      true
    );

    document.addEventListener(
      'change',
      (e) => {
        const t = e.target;
        if (!t) return;
        if (t.tagName === 'SELECT') play('selectChange');
        else if (t.tagName === 'INPUT' && (t.type === 'checkbox' || t.type === 'radio')) {
          play(t.checked ? 'toggleOn' : 'toggleOff');
        } else if (t.tagName === 'INPUT' && t.type === 'range') {
          play('setting');
        }
      },
      true
    );

    document.addEventListener(
      'input',
      (e) => {
        const t = e.target;
        if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA') && t.type !== 'range') {
          play('searchKey');
        }
      },
      true
    );

    let lastHoverTarget = null;
    document.addEventListener(
      'mouseover',
      (e) => {
        const btn = e.target && e.target.closest && e.target.closest('button, select, .zi-leader-card, .zi-tab, .zi-action-btn, .link-button');
        if (!btn || btn === lastHoverTarget) return;
        lastHoverTarget = btn;
        play('hover');
      },
      true
    );

    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', mountAudioButtons);
    } else {
      mountAudioButtons();
    }
  }

  const api = {
    play,
    playVoice,
    effectBuffer,
    unlock: ensureContext,
    isMuted: () => muted,
    setMuted(val) {
      muted = Boolean(val);
      if (masterGain && ctx) {
        masterGain.gain.setValueAtTime(muted ? 0 : volume, ctx.currentTime);
      }
      if (voiceGain && ctx) {
        voiceGain.gain.setValueAtTime(muted || voiceMuted ? 0 : voiceVolume, ctx.currentTime);
      }
      savePrefs();
      syncButtons();
      if (typeof window !== 'undefined' && typeof CustomEvent === 'function') {
        window.dispatchEvent(new CustomEvent('zhantu-audio-change', { detail: { muted, voiceMuted, volume } }));
      }
    },
    isVoiceMuted: () => voiceMuted,
    setVoiceMuted(val) {
      voiceMuted = Boolean(val);
      if (voiceGain && ctx) {
        voiceGain.gain.setValueAtTime(muted || voiceMuted ? 0 : voiceVolume, ctx.currentTime);
      }
      if (voiceMuted && activeAudioEl) {
        try { activeAudioEl.pause(); } catch {}
      }
      savePrefs();
      syncButtons();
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
    for (const key of ['click','hover','orderAttack','radioMic','intro_act1_sfx','intro_act2_sfx','intro_act3_sfx']) fetchSample(key);
    bindGlobalEvents();
  }
})();
