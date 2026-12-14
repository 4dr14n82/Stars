// Stars — rendering, input, animation and game flow.
(() => {
  'use strict';

  const L = window.StarsLogic;
  const SIZE = L.SIZE;
  const LEVEL_COUNT = L.LEVEL_COUNT;
  const SAVE_KEY = 'stars-progress-v1';

  // Stylised spectral classes. Order matters: early levels use only the first 5,
  // so those are the most distinct colours and shapes.
  const CLASSES = [
    { name: 'G', color: '#ffd23f', light: '#fff7c9', dark: '#b77a00', shape: 'star5' },
    { name: 'M', color: '#ff5a4e', light: '#ffc9bf', dark: '#9a150c', shape: 'giant' },
    { name: 'O', color: '#5b8cff', light: '#dbe6ff', dark: '#1c39a8', shape: 'star6' },
    { name: 'K', color: '#ff9a3c', light: '#ffe0bd', dark: '#a84f00', shape: 'sun' },
    { name: 'B', color: '#5fe0ff', light: '#dcfaff', dark: '#087fa3', shape: 'sparkle' },
    { name: 'A', color: '#e6e9ff', light: '#ffffff', dark: '#7e86c2', shape: 'orb' },
    { name: 'F', color: '#ff7ad9', light: '#ffd6f3', dark: '#a3227f', shape: 'star8' },
  ];

  // ---------- DOM ----------
  const $ = (id) => document.getElementById(id);
  const boardCanvas = $('board');
  const ctx = boardCanvas.getContext('2d');
  const sky = $('sky');

  // ---------- state ----------
  const S = {
    screen: 'menu',
    level: 1,
    cfg: null,
    grid: null,
    score: 0,
    displayScore: 0,
    moves: 0,
    busy: false,
    over: false,
    selected: null,
    drag: null,
    hint: null,
    idle: 0,
    timeLeft: 0, // ms of thinking time left on a timed level
    tickSec: 0, // last whole second shown, for the clock and its tick
    campaign: 'stars', // level map in use: 'stars' (main levels) or 'spin' (spin levels)
    infinity: false, // endless waves on one board (infinity mode and endless spin)
    spin: false, // spin rules (spin levels, endless spin): the player turns 2x2 blocks instead of swapping
    twistBlock: null, // {r, c} top-left of the block being turned, for its outline
    comet: false, // comet mode: a bubble-shooter (S.cb = board from logic.js, units = star diameters)
    cb: null,
    cur: null, // star in the launcher: { type, gem } ...
    next: null, // ... and the one after it
    aim: null, // aiming angle while the finger is down (radians, PI/2 = straight up)
    flying: null, // star in flight: { x, y, type }
    sinceDrop: 0, // shots since the ceiling last lowered
    shots: 0,
    par: 0, // shots for 3 stars
    ceilY: 0, // drawn ceiling (rows), follows S.cb.top
    wave: 0,
    base: 0, // score when the current wave started (0 on levels)
    cs: 60, // cell size in CSS px
    dpr: 1,
    time: 0,
  };

  // ---------- persistence ----------
  // A level map's progress: unlocked = highest playable level, stars / best per level,
  // carry: level number -> specials waiting to appear on that level (won on the previous one).
  const freshMap = () => ({ unlocked: 1, stars: {}, best: {}, carry: {} });
  function loadProgress() {
    let p = null;
    try { p = JSON.parse(localStorage.getItem(SAVE_KEY)); } catch (e) { /* ignore */ }
    if (!p || !p.unlocked) p = {};
    // infinity / spin: best score and furthest wave in that endless mode (may come from different runs).
    // Older saves: the main map's fields sit at the top level; `twist` was the endless spin record.
    p = { ...freshMap(), sound: true, infinity: { best: 0, wave: 0 }, ...p };
    if (!p.spin) p.spin = p.twist || { best: 0, wave: 0 };
    delete p.twist;
    if (!p.spinLevels) p.spinLevels = freshMap();
    if (!p.cometLevels) p.cometLevels = freshMap();
    // a won last level of a shorter, older map unlocks the first new level (60 -> 61)
    for (const [m, count] of [[p, LEVEL_COUNT], [p.spinLevels, L.SPIN_LEVEL_COUNT], [p.cometLevels, L.COMET_LEVEL_COUNT]]) {
      if (m.unlocked < count && m.stars[m.unlocked]) m.unlocked++;
    }
    return p;
  }
  const progress = loadProgress();
  function saveProgress() {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(progress)); } catch (e) { /* ignore */ }
  }

  // ---------- sound (WebAudio, generated) ----------
  let audio = null;
  function ac() {
    if (!progress.sound) return null;
    if (!audio) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      audio = new AC();
    }
    if (audio.state === 'suspended') audio.resume();
    return audio;
  }
  function tone(freq, dur, type = 'sine', vol = 0.15, slideTo = null, delay = 0) {
    const a = ac();
    if (!a) return;
    const t0 = a.currentTime + delay;
    const o = a.createOscillator();
    const g = a.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t0);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g).connect(a.destination);
    o.start(t0);
    o.stop(t0 + dur + 0.02);
  }
  function noise(dur, vol = 0.25) {
    const a = ac();
    if (!a) return;
    const buf = a.createBuffer(1, Math.floor(a.sampleRate * dur), a.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 2);
    const src = a.createBufferSource();
    const f = a.createBiquadFilter();
    const g = a.createGain();
    f.type = 'lowpass';
    f.frequency.value = 900;
    g.gain.value = vol;
    src.buffer = buf;
    src.connect(f).connect(g).connect(a.destination);
    src.start();
  }
  const sfx = {
    select: () => tone(880, 0.06, 'sine', 0.06),
    swap: () => tone(520, 0.09, 'triangle', 0.08, 700),
    twist: () => { tone(440, 0.14, 'triangle', 0.07, 660); tone(660, 0.1, 'sine', 0.04, 990, 0.06); },
    bad: () => { tone(180, 0.18, 'square', 0.05, 120); },
    match: (combo) => {
      const base = 523.25 * Math.pow(2, Math.min(combo - 1, 10) * 2 / 12);
      tone(base, 0.22, 'sine', 0.12);
      tone(base * 1.5, 0.22, 'sine', 0.06, null, 0.04);
    },
    create: () => { tone(660, 0.15, 'triangle', 0.08, 1320); },
    pulsar: () => tone(1800, 0.35, 'sawtooth', 0.05, 200),
    neutron: () => { noise(0.45, 0.35); tone(110, 0.4, 'sine', 0.2, 40); },
    hole: () => tone(400, 0.7, 'sine', 0.18, 40),
    shoot: () => { tone(300, 0.12, 'triangle', 0.08, 900); noise(0.08, 0.08); },
    stick: () => tone(700, 0.05, 'sine', 0.05),
    ceiling: () => { tone(90, 0.35, 'square', 0.06, 60); noise(0.3, 0.2); },
    tick: () => tone(1400, 0.035, 'square', 0.025),
    planet: () => { noise(0.25, 0.22); tone(320, 0.22, 'triangle', 0.09, 110); tone(640, 0.12, 'sine', 0.05, 1280, 0.02); },
    crack: () => { noise(0.12, 0.25); tone(140, 0.16, 'square', 0.06, 70); },
    shatter: () => { noise(0.35, 0.35); tone(220, 0.3, 'triangle', 0.1, 55); tone(90, 0.35, 'sine', 0.16, 40, 0.03); },
    win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.3, 'triangle', 0.12, null, i * 0.12)),
    lose: () => [392, 330, 262].forEach((f, i) => tone(f, 0.35, 'triangle', 0.1, null, i * 0.16)),
  };
  function vibrate(ms) {
    if (progress.sound && navigator.vibrate) navigator.vibrate(ms);
  }

  // ---------- tweens ----------
  const tweens = [];
  const ease = {
    linear: (t) => t,
    outQuad: (t) => 1 - (1 - t) * (1 - t),
    inQuad: (t) => t * t,
    inCubic: (t) => t * t * t,
    outBack: (t) => { const c = 1.6; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); },
    fall: (t) => {
      // accelerate, then a tiny bounce on landing
      if (t < 0.82) { const u = t / 0.82; return u * u; }
      const u = (t - 0.82) / 0.18;
      return 1 - Math.sin(u * Math.PI) * 0.06;
    },
  };
  // onUpdate(obj) runs after every step, for motion that is not a straight line (the twist arc).
  function tween(obj, to, dur, easing = ease.outQuad, delay = 0, onUpdate = null) {
    return new Promise((resolve) => {
      tweens.push({ obj, to, dur, t: -delay, easing, from: null, resolve, onUpdate });
    });
  }
  function updateTweens(dt) {
    for (let i = tweens.length - 1; i >= 0; i--) {
      const tw = tweens[i];
      tw.t += dt;
      if (tw.t < 0) continue;
      if (!tw.from) {
        tw.from = {};
        for (const k in tw.to) tw.from[k] = tw.obj[k];
      }
      const p = Math.min(1, tw.t / tw.dur);
      const e = tw.easing(p);
      for (const k in tw.to) tw.obj[k] = tw.from[k] + (tw.to[k] - tw.from[k]) * e;
      if (tw.onUpdate) tw.onUpdate(tw.obj);
      if (p >= 1) {
        tweens.splice(i, 1);
        tw.resolve();
      }
    }
  }
  const wait = (ms) => tween({ v: 0 }, { v: 1 }, ms, ease.linear);

  // ---------- star sprites ----------
  function polyStar(c, points, outer, inner, rot = -Math.PI / 2) {
    c.beginPath();
    for (let i = 0; i < points * 2; i++) {
      const r = i % 2 === 0 ? outer : inner;
      const a = rot + (i * Math.PI) / points;
      const x = Math.cos(a) * r;
      const y = Math.sin(a) * r;
      if (i === 0) c.moveTo(x, y); else c.lineTo(x, y);
    }
    c.closePath();
  }
  function shapePath(c, shape, R) {
    switch (shape) {
      case 'star5': polyStar(c, 5, R, R * 0.47); break;
      case 'star6': polyStar(c, 6, R * 0.98, R * 0.58); break;
      case 'star8': polyStar(c, 8, R * 0.96, R * 0.66, -Math.PI / 2 + Math.PI / 8); break;
      case 'sparkle': polyStar(c, 4, R, R * 0.34); break;
      case 'sun': polyStar(c, 12, R * 0.92, R * 0.74); break;
      case 'giant': c.beginPath(); c.arc(0, 0, R * 0.86, 0, Math.PI * 2); break;
      case 'orb': c.beginPath(); c.arc(0, 0, R * 0.7, 0, Math.PI * 2); break;
      default: c.beginPath(); c.arc(0, 0, R * 0.8, 0, Math.PI * 2);
    }
  }
  function drawStarShape(c, cls, size) {
    const R = size * 0.4;
    c.save();
    c.translate(size / 2, size / 2);

    if (cls.shape === 'orb') {
      // ring behind the orb
      c.save();
      c.rotate(-0.35);
      c.strokeStyle = cls.dark;
      c.lineWidth = size * 0.05;
      c.beginPath();
      c.ellipse(0, 0, R * 1.08, R * 0.36, 0, Math.PI, Math.PI * 2);
      c.stroke();
      c.restore();
    }

    c.shadowColor = cls.color;
    c.shadowBlur = size * 0.16;
    const g = c.createRadialGradient(-R * 0.3, -R * 0.35, R * 0.05, 0, 0, R * 1.05);
    g.addColorStop(0, cls.light);
    g.addColorStop(0.45, cls.color);
    g.addColorStop(1, cls.dark);
    c.fillStyle = g;
    shapePath(c, cls.shape, R);
    c.fill();
    c.shadowBlur = 0;
    c.lineWidth = Math.max(1, size * 0.02);
    c.strokeStyle = 'rgba(255,255,255,0.55)';
    c.stroke();

    if (cls.shape === 'sun') {
      c.fillStyle = 'rgba(255,240,200,0.35)';
      c.beginPath(); c.arc(-R * 0.2, R * 0.15, R * 0.12, 0, Math.PI * 2); c.fill();
      c.beginPath(); c.arc(R * 0.25, -R * 0.05, R * 0.08, 0, Math.PI * 2); c.fill();
    }
    if (cls.shape === 'orb') {
      c.save();
      c.rotate(-0.35);
      c.strokeStyle = cls.light;
      c.lineWidth = size * 0.05;
      c.beginPath();
      c.ellipse(0, 0, R * 1.08, R * 0.36, 0, 0, Math.PI);
      c.stroke();
      c.restore();
    }

    // glossy highlight
    c.fillStyle = 'rgba(255,255,255,0.45)';
    c.beginPath();
    c.ellipse(-R * 0.28, -R * 0.36, R * 0.22, R * 0.12, -0.6, 0, Math.PI * 2);
    c.fill();

    // spectral class letter
    c.fillStyle = cls.dark;
    c.globalAlpha = 0.75;
    c.font = `800 ${Math.round(size * 0.2)}px system-ui, sans-serif`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(cls.name, 0, size * 0.03);
    c.restore();
  }

  let sprites = [];
  function buildSprites() {
    const px = Math.round(S.cs * S.dpr);
    sprites = CLASSES.map((cls) => {
      const cv = document.createElement('canvas');
      cv.width = cv.height = px;
      drawStarShape(cv.getContext('2d'), cls, px);
      return cv;
    });
  }

  // Special overlays are drawn live (animated). (cx, cy) = cell centre, cs = cell size.
  function drawSpecial(c, gem, cx, cy, cs, t, scale) {
    const R = cs * 0.5 * scale;
    if (gem.special === L.HOLE) {
      c.save();
      c.translate(cx, cy);
      // accretion disk
      c.save();
      c.rotate(t * 1.6);
      c.scale(1, 0.42);
      const dg = c.createRadialGradient(0, 0, R * 0.3, 0, 0, R * 0.95);
      dg.addColorStop(0, 'rgba(255,240,200,0.95)');
      dg.addColorStop(0.35, 'rgba(255,170,60,0.85)');
      dg.addColorStop(0.7, 'rgba(200,60,140,0.45)');
      dg.addColorStop(1, 'rgba(120,40,160,0)');
      c.fillStyle = dg;
      c.beginPath(); c.arc(0, 0, R * 0.95, 0, Math.PI * 2); c.fill();
      c.restore();
      // event horizon
      c.shadowColor = '#ffb050';
      c.shadowBlur = cs * 0.25;
      c.fillStyle = '#000';
      c.beginPath(); c.arc(0, 0, R * 0.36, 0, Math.PI * 2); c.fill();
      c.shadowBlur = 0;
      c.strokeStyle = 'rgba(255,220,160,0.9)';
      c.lineWidth = Math.max(1, cs * 0.025);
      c.beginPath(); c.arc(0, 0, R * 0.4, 0, Math.PI * 2); c.stroke();
      c.restore();
      return;
    }
    const cls = CLASSES[gem.type];
    if (gem.special === L.PULSAR) {
      c.save();
      c.translate(cx, cy);
      const base = gem.orient === 'v' ? Math.PI / 2 : 0;
      c.rotate(base + Math.sin(t * 3) * 0.25);
      c.globalCompositeOperation = 'lighter';
      const flick = 0.55 + 0.45 * Math.abs(Math.sin(t * 9));
      for (const dir of [-1, 1]) {
        const lg = c.createLinearGradient(0, 0, dir * R * 1.1, 0);
        lg.addColorStop(0, `rgba(255,255,255,${0.95 * flick})`);
        lg.addColorStop(0.4, hexA(cls.color, 0.7 * flick));
        lg.addColorStop(1, hexA(cls.color, 0));
        c.fillStyle = lg;
        c.beginPath();
        c.moveTo(0, -R * 0.07);
        c.lineTo(dir * R * 1.1, -R * 0.2);
        c.lineTo(dir * R * 1.1, R * 0.2);
        c.lineTo(0, R * 0.07);
        c.closePath();
        c.fill();
      }
      c.restore();
      drawSprite(c, gem.type, cx, cy, cs * 0.82 * scale);
      c.save();
      c.globalCompositeOperation = 'lighter';
      const cg = c.createRadialGradient(cx, cy, 0, cx, cy, R * 0.35);
      cg.addColorStop(0, 'rgba(255,255,255,0.9)');
      cg.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = cg;
      c.beginPath(); c.arc(cx, cy, R * 0.35, 0, Math.PI * 2); c.fill();
      c.restore();
      return;
    }
    if (gem.special === L.NEUTRON) {
      const pulse = 1 + Math.sin(t * 5) * 0.08;
      c.save();
      c.globalCompositeOperation = 'lighter';
      const hg = c.createRadialGradient(cx, cy, R * 0.1, cx, cy, R * 0.95 * pulse);
      hg.addColorStop(0, 'rgba(255,255,255,0.9)');
      hg.addColorStop(0.35, hexA(cls.color, 0.6));
      hg.addColorStop(1, hexA(cls.color, 0));
      c.fillStyle = hg;
      c.beginPath(); c.arc(cx, cy, R * 0.95 * pulse, 0, Math.PI * 2); c.fill();
      c.restore();
      drawSprite(c, gem.type, cx, cy, cs * 0.72 * scale);
      c.save();
      c.strokeStyle = 'rgba(200,240,255,0.85)';
      c.lineWidth = Math.max(1, cs * 0.03);
      c.setLineDash([cs * 0.08, cs * 0.06]);
      c.lineDashOffset = -t * cs * 0.4;
      c.beginPath(); c.arc(cx, cy, R * 0.82, 0, Math.PI * 2); c.stroke();
      c.restore();
    }
  }

  // Black dwarf: a burnt-out, matte stellar remnant. Cracked (glowing seams) after the first hit.
  const DWARF_COLOR = '#8a8fb0';
  function drawDwarf(c, cx, cy, size, hp) {
    const R = size * 0.36;
    c.save();
    c.translate(cx, cy);
    const halo = c.createRadialGradient(0, 0, R * 0.8, 0, 0, R * 1.35);
    halo.addColorStop(0, 'rgba(255,80,60,0.28)');
    halo.addColorStop(1, 'rgba(255,80,60,0)');
    c.fillStyle = halo;
    c.beginPath(); c.arc(0, 0, R * 1.35, 0, Math.PI * 2); c.fill();
    const body = c.createRadialGradient(-R * 0.35, -R * 0.4, R * 0.05, 0, 0, R);
    body.addColorStop(0, '#80869f');
    body.addColorStop(0.45, '#373b52');
    body.addColorStop(1, '#0f1019');
    c.fillStyle = body;
    c.beginPath(); c.arc(0, 0, R, 0, Math.PI * 2); c.fill();
    // craters
    c.fillStyle = 'rgba(0,0,0,0.28)';
    for (const [x, y, rr] of [[0.3, 0.25, 0.2], [-0.35, 0.35, 0.13], [0.15, -0.45, 0.11], [-0.1, 0.05, 0.08]]) {
      c.beginPath(); c.arc(x * R, y * R, rr * R, 0, Math.PI * 2); c.fill();
    }
    c.strokeStyle = 'rgba(255,130,100,0.45)';
    c.lineWidth = Math.max(1, size * 0.025);
    c.beginPath(); c.arc(0, 0, R, 0, Math.PI * 2); c.stroke();
    if (hp < L.DWARF_HP) {
      c.save();
      c.beginPath(); c.arc(0, 0, R * 0.97, 0, Math.PI * 2); c.clip();
      c.strokeStyle = '#ffb36b';
      c.shadowColor = '#ff6a2a';
      c.shadowBlur = size * 0.12;
      c.lineWidth = Math.max(1.2, size * 0.035);
      c.lineJoin = 'round';
      for (const path of [
        [[-0.05, -0.05], [-0.3, -0.35], [-0.42, -0.7], [-0.5, -1]],
        [[-0.05, -0.05], [0.3, -0.12], [0.55, 0.05], [1, 0.02]],
        [[-0.05, -0.05], [0.05, 0.35], [-0.2, 0.6], [-0.15, 1]],
        [[0.3, -0.12], [0.42, -0.45]],
      ]) {
        c.beginPath();
        path.forEach(([x, y], i) => (i ? c.lineTo(x * R, y * R) : c.moveTo(x * R, y * R)));
        c.stroke();
      }
      c.restore();
    }
    c.restore();
  }

  // Planet: a matte sphere lit from the top left (no glow and no class letter, unlike the stars).
  // look: 0 ocean world, 1 rusty desert, 2 banded gas giant.
  const PLANET_PALETTES = [
    { light: '#9fe3ff', mid: '#2f8fc4', dark: '#0d2f5a', detail: '#4fbf7a', rim: '#8fe6ff' },
    { light: '#ffc79a', mid: '#c86a3c', dark: '#4a1a10', detail: '#8a3a22', rim: '#ffb07a' },
    { light: '#f3e2c0', mid: '#c49a6c', dark: '#4e3420', detail: '#8f5f3a', rim: '#ffe0a8' },
  ];
  const obstacleColor = (g) => (g.obstacle === L.PLANET ? PLANET_PALETTES[g.look || 0].mid : DWARF_COLOR);
  function drawPlanet(c, cx, cy, size, look) {
    const pal = PLANET_PALETTES[look || 0];
    const R = size * 0.34;
    c.save();
    c.translate(cx, cy);
    const body = c.createRadialGradient(-R * 0.4, -R * 0.45, R * 0.05, 0, 0, R);
    body.addColorStop(0, pal.light);
    body.addColorStop(0.5, pal.mid);
    body.addColorStop(1, pal.dark);
    c.fillStyle = body;
    c.beginPath(); c.arc(0, 0, R, 0, Math.PI * 2); c.fill();
    c.save();
    c.beginPath(); c.arc(0, 0, R, 0, Math.PI * 2); c.clip();
    c.fillStyle = pal.detail;
    if (look === 2) {
      c.globalAlpha = 0.55;
      for (const [y, h] of [[-0.62, 0.14], [-0.3, 0.2], [0.08, 0.12], [0.36, 0.22], [0.7, 0.12]]) c.fillRect(-R, y * R, R * 2, h * R);
      c.globalAlpha = 0.7;
      c.fillStyle = '#b5552e';
      c.beginPath(); c.ellipse(R * 0.3, R * 0.47, R * 0.2, R * 0.1, 0, 0, Math.PI * 2); c.fill();
    } else if (look === 1) {
      c.globalAlpha = 0.55;
      for (const [x, y, rr] of [[0.35, 0.2, 0.22], [-0.4, 0.4, 0.15], [0.05, -0.45, 0.13], [-0.2, -0.05, 0.1]]) {
        c.beginPath(); c.arc(x * R, y * R, rr * R, 0, Math.PI * 2); c.fill();
      }
      c.globalAlpha = 0.85;
      c.fillStyle = '#fff4ea';
      c.beginPath(); c.ellipse(0, -R * 0.93, R * 0.42, R * 0.16, 0, 0, Math.PI * 2); c.fill();
    } else {
      c.globalAlpha = 0.9;
      for (const blob of [
        [[-0.7, -0.2], [-0.3, -0.55], [0.05, -0.35], [-0.1, 0.05], [-0.5, 0.15]],
        [[0.2, 0.15], [0.65, 0.05], [0.75, 0.45], [0.35, 0.7], [0.1, 0.45]],
      ]) {
        c.beginPath();
        blob.forEach(([x, y], i) => (i ? c.lineTo(x * R, y * R) : c.moveTo(x * R, y * R)));
        c.closePath();
        c.fill();
      }
    }
    c.globalAlpha = 1;
    // night side
    const shade = c.createLinearGradient(-R * 0.6, -R * 0.6, R, R);
    shade.addColorStop(0, 'rgba(0,0,12,0)');
    shade.addColorStop(0.55, 'rgba(0,0,12,0.15)');
    shade.addColorStop(1, 'rgba(0,0,12,0.75)');
    c.fillStyle = shade;
    c.fillRect(-R, -R, R * 2, R * 2);
    c.restore();
    // thin atmosphere on the lit edge
    c.strokeStyle = hexA(pal.rim, 0.7);
    c.lineWidth = Math.max(1, size * 0.03);
    c.beginPath(); c.arc(0, 0, R, Math.PI * 0.75, Math.PI * 1.85); c.stroke();
    c.restore();
  }

  function hexA(hex, a) {
    const n = parseInt(hex.slice(1), 16);
    return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
  }

  function drawSprite(c, type, cx, cy, size) {
    c.drawImage(sprites[type], cx - size / 2, cy - size / 2, size, size);
  }

  // ---------- effects ----------
  const particles = [];
  const rings = [];
  const beams = [];
  const popups = [];

  function spawnParticles(cx, cy, color, n = 7) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = (0.08 + Math.random() * 0.22) * S.cs;
      particles.push({
        x: cx, y: cy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - S.cs * 0.05,
        life: 0, max: 450 + Math.random() * 350, color, size: S.cs * (0.03 + Math.random() * 0.05),
      });
    }
  }
  function popup(text, cx, cy, color = '#fff', size = 0.42) {
    popups.push({ text, x: cx, y: cy, life: 0, max: 900, color, size });
  }
  function updateEffects(dt) {
    const k = dt / 16.67;
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life += dt;
      p.x += p.vx * 0.1 * k;
      p.y += p.vy * 0.1 * k;
      p.vy += S.cs * 0.012 * k;
      if (p.life > p.max) particles.splice(i, 1);
    }
    for (const arr of [rings, beams, popups]) {
      for (let i = arr.length - 1; i >= 0; i--) {
        arr[i].life += dt;
        if (arr[i].life > arr[i].max) arr.splice(i, 1);
      }
    }
  }
  function drawEffects() {
    const cs = S.cs;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const b of beams) {
      const p = b.life / b.max;
      const a = 1 - p;
      const w = cs * (0.25 + 0.5 * Math.sin(p * Math.PI));
      if (b.orient === 'v') {
        const x = (b.c + 0.5) * cs;
        const g = ctx.createLinearGradient(x - w, 0, x + w, 0);
        g.addColorStop(0, hexA(b.color, 0)); g.addColorStop(0.5, `rgba(255,255,255,${a})`); g.addColorStop(1, hexA(b.color, 0));
        ctx.fillStyle = g;
        ctx.fillRect(x - w, 0, w * 2, SIZE * cs);
      } else {
        const y = (b.r + 0.5) * cs;
        const g = ctx.createLinearGradient(0, y - w, 0, y + w);
        g.addColorStop(0, hexA(b.color, 0)); g.addColorStop(0.5, `rgba(255,255,255,${a})`); g.addColorStop(1, hexA(b.color, 0));
        ctx.fillStyle = g;
        ctx.fillRect(0, y - w, SIZE * cs, w * 2);
      }
    }
    for (const r of rings) {
      const p = r.life / r.max;
      ctx.strokeStyle = hexA(r.color, (1 - p) * 0.9);
      ctx.lineWidth = cs * 0.14 * (1 - p) + 1;
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.r0 + (r.r1 - r.r0) * ease.outQuad(p), 0, Math.PI * 2);
      ctx.stroke();
    }
    for (const p of particles) {
      const a = 1 - p.life / p.max;
      ctx.fillStyle = hexA(p.color, a);
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const p of popups) {
      const t = p.life / p.max;
      ctx.globalAlpha = t < 0.7 ? 1 : 1 - (t - 0.7) / 0.3;
      const sc = t < 0.15 ? ease.outBack(t / 0.15) : 1;
      ctx.font = `900 ${Math.round(cs * p.size * sc)}px system-ui, sans-serif`;
      const y = p.y - t * cs * 0.8;
      ctx.lineWidth = cs * 0.08;
      ctx.strokeStyle = 'rgba(5,8,22,0.85)';
      ctx.strokeText(p.text, p.x, y);
      ctx.fillStyle = p.color;
      ctx.fillText(p.text, p.x, y);
    }
    ctx.restore();
  }

  // ---------- board rendering ----------
  function render() {
    if (S.comet) return renderComet();
    const cs = S.cs;
    const W = SIZE * cs;
    ctx.setTransform(S.dpr, 0, 0, S.dpr, 0, 0);
    ctx.clearRect(0, 0, W, W);

    // checker cells
    for (let r = 0; r < SIZE; r++) {
      for (let c = 0; c < SIZE; c++) {
        ctx.fillStyle = (r + c) % 2 ? 'rgba(120,150,255,0.07)' : 'rgba(120,150,255,0.02)';
        ctx.fillRect(c * cs, r * cs, cs, cs);
      }
    }

    // hint glow
    if (S.hint && !S.busy) {
      const a = 0.35 + 0.35 * Math.sin(S.time / 180);
      for (const h of S.hint) {
        ctx.fillStyle = `rgba(255,230,140,${a})`;
        roundRect(h.c * cs + 3, h.r * cs + 3, cs - 6, cs - 6, cs * 0.2);
        ctx.fill();
      }
    }

    // selection
    if (S.selected) {
      const { r, c } = S.selected;
      ctx.strokeStyle = `rgba(255,255,255,${0.7 + 0.3 * Math.sin(S.time / 120)})`;
      ctx.lineWidth = Math.max(2, cs * 0.05);
      roundRect(c * cs + 3, r * cs + 3, cs - 6, cs - 6, cs * 0.2);
      ctx.stroke();
    }

    // spin rules: faint dots on the corners a block turns around
    if (S.spin) {
      ctx.fillStyle = 'rgba(196,162,255,0.35)';
      for (let r = 1; r < SIZE; r++) {
        for (let c = 1; c < SIZE; c++) {
          ctx.beginPath(); ctx.arc(c * cs, r * cs, Math.max(1.5, cs * 0.04), 0, Math.PI * 2); ctx.fill();
        }
      }
    }

    // block being turned (spin rules)
    if (S.twistBlock) {
      const { r, c } = S.twistBlock;
      ctx.save();
      ctx.strokeStyle = 'rgba(190,140,255,0.95)';
      ctx.shadowColor = '#b48cff';
      ctx.shadowBlur = cs * 0.25;
      ctx.lineWidth = Math.max(2, cs * 0.05);
      roundRect(c * cs + 2, r * cs + 2, cs * 2 - 4, cs * 2 - 4, cs * 0.3);
      ctx.stroke();
      ctx.restore();
    }

    if (S.grid) {
      const t = S.time / 1000;
      for (let r = 0; r < SIZE; r++) {
        for (let c = 0; c < SIZE; c++) {
          const g = S.grid[r][c];
          if (g) drawGem(g, t);
        }
      }
    }

    drawEffects();
    if (clockPaused()) drawPause();
  }

  // Timed levels: the clock stands while a window is open or the app is in the background. The board is
  // covered then, so a pause (e.g. the exit question, then "Zostań") gives no extra time to look for moves.
  const clockPaused = () => !!(S.cfg && S.cfg.time && !S.over && S.screen === 'game' && (modalOpen() || document.hidden));
  function drawPause() {
    const cs = S.cs;
    const W = SIZE * cs;
    ctx.fillStyle = '#070a1e';
    ctx.fillRect(0, 0, W, W);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(95,224,255,0.9)';
    ctx.font = `800 ${Math.round(cs * 0.7)}px system-ui, sans-serif`;
    ctx.fillText('Pauza', W / 2, W / 2 - cs * 0.35);
    ctx.fillStyle = 'rgba(180,190,230,0.8)';
    ctx.font = `600 ${Math.round(cs * 0.28)}px system-ui, sans-serif`;
    ctx.fillText('Zegar stoi, plansza jest zasłonięta', W / 2, W / 2 + cs * 0.4);
  }

  function drawGem(g, t) {
    if (g.a <= 0 || g.s <= 0) return;
    const cs = S.cs;
    const cx = (g.x + 0.5) * cs;
    const cy = (g.y + 0.5) * cs;
    if (cy < -cs) return;
    let scale = g.s;
    if (S.selected && S.grid[S.selected.r][S.selected.c] === g) scale *= 1 + 0.06 * Math.sin(S.time / 110);
    ctx.globalAlpha = Math.max(0, Math.min(1, g.a));
    const shakeX = g.shake ? Math.sin(S.time / 22) * g.shake * cs * 0.07 : 0;
    if (g.obstacle === L.PLANET) drawPlanet(ctx, cx + shakeX, cy, cs * scale, g.look);
    else if (g.obstacle) drawDwarf(ctx, cx + shakeX, cy, cs * scale, g.hp);
    else if (g.special) drawSpecial(ctx, g, cx, cy, cs, t + g.id, scale);
    else drawSprite(ctx, g.type, cx, cy, cs * scale);
    ctx.globalAlpha = 1;
  }

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function initGemVisual(g, r, c) {
    g.x = c; g.y = r; g.s = 1; g.a = 1;
    return g;
  }

  // ---------- sky background ----------
  let skyStars = [];
  function buildSky() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const d = Math.min(window.devicePixelRatio || 1, 2);
    sky.width = w * d;
    sky.height = h * d;
    const n = Math.round((w * h) / 2600);
    skyStars = Array.from({ length: n }, () => ({
      x: Math.random() * w, y: Math.random() * h,
      r: Math.random() * 1.3 + 0.2, tw: Math.random() * Math.PI * 2, sp: 0.5 + Math.random() * 2,
    }));
  }
  function drawSky() {
    const c = sky.getContext('2d');
    const d = sky.width / window.innerWidth;
    const w = window.innerWidth;
    const h = window.innerHeight;
    c.setTransform(d, 0, 0, d, 0, 0);
    const bg = c.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#060a1f');
    bg.addColorStop(1, '#0b0620');
    c.fillStyle = bg;
    c.fillRect(0, 0, w, h);
    const neb = [[0.2, 0.25, '80,60,200'], [0.85, 0.7, '200,60,140'], [0.5, 0.95, '40,120,200']];
    for (const [nx, ny, col] of neb) {
      const g = c.createRadialGradient(nx * w, ny * h, 0, nx * w, ny * h, Math.max(w, h) * 0.55);
      g.addColorStop(0, `rgba(${col},0.18)`);
      g.addColorStop(1, `rgba(${col},0)`);
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    }
    const t = S.time / 1000;
    c.fillStyle = '#fff';
    for (const s of skyStars) {
      c.globalAlpha = 0.35 + 0.65 * Math.abs(Math.sin(s.tw + t * s.sp * 0.6));
      c.beginPath(); c.arc(s.x, s.y, s.r, 0, Math.PI * 2); c.fill();
    }
    c.globalAlpha = 1;
  }

  // ---------- layout ----------
  function layout() {
    const vw = window.innerWidth;
    const vh = window.visualViewport ? window.visualViewport.height : window.innerHeight;
    const hud = document.querySelector('.hud');
    const footer = document.querySelector('.game-footer');
    const used = (hud ? hud.offsetHeight : 64) + (footer ? footer.offsetHeight : 40) + 44;
    // comet mode: the field is taller than wide (rows of stars, the danger line and the launcher)
    const rows = S.comet ? L.COMET_HEIGHT : SIZE;
    const cs = Math.max(24, Math.floor(Math.min((vw - 16) / SIZE, (vh - used) / rows, 620 / SIZE)));
    S.dpr = Math.min(window.devicePixelRatio || 1, 3);
    const h = Math.round(cs * rows);
    if (cs !== S.cs || boardCanvas.width !== Math.round(cs * SIZE * S.dpr) || boardCanvas.height !== Math.round(h * S.dpr)) {
      S.cs = cs;
      boardCanvas.style.width = `${cs * SIZE}px`;
      boardCanvas.style.height = `${h}px`;
      boardCanvas.width = Math.round(cs * SIZE * S.dpr);
      boardCanvas.height = Math.round(h * S.dpr);
      buildSprites();
    }
    buildSky();
  }

  // ---------- level maps ----------
  const CAMPAIGNS = {
    stars: { count: LEVEL_COUNT, config: L.levelConfig, spin: false, title: 'Poziomy', data: () => progress },
    spin: { count: L.SPIN_LEVEL_COUNT, config: L.spinLevelConfig, spin: true, title: '⟳ Spin', data: () => progress.spinLevels },
    comet: { count: L.COMET_LEVEL_COUNT, config: L.cometLevelConfig, comet: true, title: '☄ Comet', data: () => progress.cometLevels },
  };
  const camp = () => CAMPAIGNS[S.campaign];
  // Levels 100+ come in chapters of 10 with one theme; the map shows a heading above each.
  const CHAPTER_NAMES = { planets: 'planety', dwarfs: 'czarne karły', score: 'bez przeszkód, wysoki cel', mixed: 'planety i karły' };
  const starsOf = (m) => Object.values(m.stars).reduce((a, n) => a + n, 0);
  function openMap(name) {
    S.campaign = name;
    show('map');
  }

  // ---------- screens ----------
  function show(screen) {
    S.screen = screen;
    for (const el of document.querySelectorAll('.screen')) el.classList.toggle('active', el.id === screen);
    if (screen === 'map') renderMap();
    if (screen === 'menu') syncMenuRecords();
    if (screen === 'game') requestAnimationFrame(layout);
  }

  function renderMap() {
    const box = $('levels');
    box.innerHTML = '';
    const { count, config, title } = camp();
    const data = camp().data();
    $('map-title').textContent = title;
    $('btn-spin-endless').hidden = S.campaign !== 'spin';
    box.classList.toggle('spin', S.campaign === 'spin');
    let total = 0;
    for (let n = 1; n <= count; n++) {
      const stars = data.stars[n] || 0;
      total += stars;
      const chapter = config(n).chapter;
      if (chapter && n % 10 === 0) {
        const h = document.createElement('div');
        h.className = 'chapter';
        h.textContent = `${n}–${Math.min(count, n + 9)} · ${CHAPTER_NAMES[chapter]}`;
        box.appendChild(h);
      }
      const b = document.createElement('button');
      b.className = 'level-btn';
      b.disabled = n > data.unlocked;
      if (n === data.unlocked) b.classList.add('current');
      if (config(n).time) b.classList.add('timed');
      b.innerHTML = `${b.classList.contains('timed') ? `<span class="lv-clock">${CLOCK_SVG}</span>` : ''}${n}<span class="lv-stars">${[1, 2, 3].map((i) => `<span class="${i <= stars ? 'on' : ''}">★</span>`).join('')}</span>`;
      b.addEventListener('click', () => { sfx.select(); openLevel(n); });
      box.appendChild(b);
    }
    $('total-stars').textContent = `★ ${total} / ${count * 3}`;
    const cur = box.querySelector('.current');
    if (cur) cur.scrollIntoView({ block: 'center' });
  }

  function modal(title, body, buttons) {
    $('modal-title').textContent = title;
    $('modal-body').innerHTML = body;
    const bb = $('modal-buttons');
    bb.innerHTML = '';
    for (const btn of buttons) {
      const el = document.createElement('button');
      el.className = `btn ${btn.cls || ''}`;
      el.textContent = btn.label;
      el.disabled = !!btn.disabled;
      el.addEventListener('click', () => { hideModal(); btn.onClick && btn.onClick(); });
      bb.appendChild(el);
    }
    $('modal').classList.remove('hidden');
  }
  function hideModal() { $('modal').classList.add('hidden'); }
  const escapeHtml = (t) => t.replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const modalOpen = () => !$('modal').classList.contains('hidden');

  // How to play: its own window, opened from the menu. A tap outside the card closes it too.
  const howtoOpen = () => !$('howto').classList.contains('hidden');
  function showHowto(open) {
    $('howto').classList.toggle('hidden', !open);
    if (open) $('howto').querySelector('.modal-card').scrollTop = 0;
  }

  // ---------- level flow ----------
  const SPECIAL_NAMES = { pulsar: 'pulsar', neutron: 'gwiazda neutronowa', hole: 'czarna dziura' };
  function describeSpecials(list) {
    const counts = {};
    for (const sp of list) counts[sp.special] = (counts[sp.special] || 0) + 1;
    return Object.keys(SPECIAL_NAMES)
      .filter((k) => counts[k])
      .map((k) => `${SPECIAL_NAMES[k]} ×${counts[k]}`)
      .join(' · ');
  }

  const CLOCK_SVG = '<svg class="clock" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="13.5" r="8"/>' +
    '<path d="M12 9.5v4l2.6 1.8M9.5 2.5h5M12 2.5v3"/></svg>';
  const fmtTime = (ms) => {
    const sec = Math.max(0, Math.ceil(ms / 1000));
    return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
  };

  const OBSTACLE_TEXT = {
    dwarfs: (n) => `Rozbij wszystkie czarne karły: <b>${n}</b>.<br>` +
      '<small>Karzeł pęka od dopasowania tuż obok albo wybuchu gwiazdy neutronowej (2 trafienia). ' +
      'Czarna dziura wsysa sąsiednie karły od razu, a promień pulsara przez nie przechodzi.</small><br>',
    planets: (n) => `Zbij wszystkie planety: <b>${n}</b>.<br>` +
      '<small>Planeta pęka od jednego trafienia: dopasowania tuż obok, promienia pulsara, wybuchu gwiazdy ' +
      'neutronowej albo czarnej dziury obok.</small><br>',
  };
  function openLevel(n) {
    if (camp().comet) return openCometLevel(n);
    const cfg = camp().config(n);
    const carry = camp().data().carry[n];
    modal(`${S.campaign === 'spin' ? 'Spin · poziom' : 'Poziom'} ${n}`,
      (cfg.spin ? '<small>Stuknij punkt, w którym stykają się 4 gwiazdy: blok 2×2 obróci się w prawo.</small><br>' : '') +
      (cfg.time
        ? `Zdobądź <b>${cfg.target}</b> punktów<br>w czasie <b>${fmtTime(cfg.time * 1000)}</b> ${CLOCK_SVG}<br>` +
          '<small>Poziom na czas: ruchy bez limitu. Zegar stoi, gdy gwiazdy spadają i gdy otwarte jest okno.</small><br>'
        : `Zdobądź <b>${cfg.target}</b> punktów<br>w <b>${cfg.moves}</b> ruchach.<br>`) +
      (cfg.planets ? OBSTACLE_TEXT.planets(cfg.planets) : '') +
      (cfg.dwarfs ? OBSTACLE_TEXT.dwarfs(cfg.dwarfs) : '') +
      (cfg.autoShuffle ? '' : `<small>Bez tasowania: gdy zabraknie ruchów na planszy, przetasowanie kosztuje ` +
        `${cfg.time ? `${cfg.shuffleCost} s` : `${cfg.shuffleCost} ruchy`}, inaczej poziom przegrany.</small><br>`) +
      (carry && carry.length ? `Bonusy z poprzedniego poziomu:<br><b>${describeSpecials(carry)}</b><br>` : '') +
      (cfg.hintCost ? `Szukasz ruchów sam: podpowiedź kosztuje <b>${cfg.hintCost}</b> pkt<br>(dostępna od ${cfg.hintCost} pkt).<br>` : '') +
      `<small>Klasy gwiazd: ${CLASSES.slice(0, cfg.types).map((c) => c.name).join(' · ')}</small>`,
      [
        { label: 'Mapa', cls: 'ghost', onClick: () => show('map') },
        { label: 'Start', cls: 'primary', onClick: () => startLevel(n) },
      ]);
  }

  function startLevel(n) {
    if (camp().comet) return startComet(n);
    S.comet = false;
    S.infinity = false;
    S.spin = camp().spin;
    S.level = n;
    S.cfg = camp().config(n);
    S.moves = S.cfg.moves;
    S.timeLeft = S.cfg.time * 1000;
    // Bonuses won on the previous level land on random cells. They stay saved until this
    // level is won, so a lost attempt gets them again.
    beginBoard(camp().data().carry[n] || []);
  }

  function openInfinity() {
    const rec = progress.infinity;
    modal('∞ Infinity',
      `Jedna plansza i kolejne fale bez końca.<br>Zdobądź cel punktowy fali, a dostaniesz dodatkowe ruchy.<br>` +
      `Od fali 3 dochodzą czarne karły.<br>Gra kończy się, gdy skończą się ruchy.<br>` +
      `<small>Na start: <b>${L.INFINITY_START_MOVES}</b> ruchów. Podpowiedź kosztuje 50 pkt.</small>` +
      (rec.best ? `<br><br>Rekord: <b>${rec.best}</b> pkt · najdalsza fala: <b>${rec.wave}</b>` : ''),
      [
        { label: 'Menu', cls: 'ghost' },
        { label: 'Start', cls: 'primary', onClick: startInfinity },
      ]);
  }

  function startInfinity() {
    S.comet = false;
    S.infinity = true;
    S.spin = false;
    S.level = 0;
    S.wave = 1;
    S.cfg = L.infinityWave(1);
    S.moves = L.INFINITY_START_MOVES;
    S.timeLeft = 0;
    beginBoard([]);
  }

  function openSpinEndless() {
    const rec = progress.spin;
    modal('∞ Spin bez końca',
      `Stuknij punkt, w którym stykają się 4 gwiazdy, a blok 2×2 obróci się w prawo.<br>` +
      `Obrót musi ułożyć linię, inaczej wraca na miejsce.<br><br>` +
      `Fale jak w Infinity: cel punktowy daje dodatkowe ruchy. Od fali 3 dochodzą czarne karły, ` +
      `a blok z karłem się nie obraca.<br>` +
      `<small>Czarna dziura w obracanym bloku pochłania klasę gwiazdy, która zajmie jej miejsce. ` +
      `Na start: <b>${L.SPIN_START_MOVES}</b> ruchów. Podpowiedź kosztuje 50 pkt.</small>` +
      (rec.best ? `<br><br>Rekord: <b>${rec.best}</b> pkt · najdalsza fala: <b>${rec.wave}</b>` : ''),
      [
        { label: 'Wróć', cls: 'ghost' },
        { label: 'Start', cls: 'primary', onClick: startSpinEndless },
      ]);
  }

  function startSpinEndless() {
    S.comet = false;
    S.infinity = true;
    S.spin = true;
    S.level = 0;
    S.wave = 1;
    S.cfg = L.spinWave(1);
    S.moves = L.SPIN_START_MOVES;
    S.timeLeft = 0;
    beginBoard([]);
  }

  // Is there a move on the grid / all of them, for the current rules (spin: blocks of 4 cells).
  const hasMove = (grid) => (S.spin ? L.findPossibleTwist(grid) : L.findPossibleMove(grid));
  const allMoves = (grid) => (S.spin ? L.allPossibleTwists(grid) : L.allPossibleMoves(grid));

  function beginBoard(carry) {
    S.score = 0;
    S.base = 0;
    S.displayScore = 0;
    S.busy = false;
    S.over = false;
    S.selected = null;
    S.twistBlock = null;
    S.hint = null;
    S.idle = 0;
    particles.length = rings.length = beams.length = popups.length = 0;
    S.grid = L.createBoard(S.cfg.types, Math.random, hasMove);
    if (S.cfg.dwarfs || S.cfg.planets) L.placeObstacles(S.grid, S.cfg, Math.random, hasMove);
    const carried = carry.length ? L.placeSpecials(S.grid, carry, S.cfg.types, Math.random) : [];
    show('game');
    updateHUD();
    // intro: stars drop in column by column
    S.busy = true;
    const anims = [];
    for (let r = 0; r < SIZE; r++) {
      for (let c = 0; c < SIZE; c++) {
        const g = initGemVisual(S.grid[r][c], r, c);
        g.y = r - SIZE - 1;
        anims.push(tween(g, { y: r }, 520, ease.fall, c * 35 + (SIZE - r) * 18));
      }
    }
    Promise.all(anims).then(async () => {
      if (carried.length) {
        const cs = S.cs;
        popup('Bonusy z poprzedniego poziomu!', SIZE * cs / 2, SIZE * cs / 2, '#ffd23f', 0.3);
        sfx.create();
        for (const { r, c } of carried) {
          const g = S.grid[r][c];
          const x = (c + 0.5) * cs;
          const y = (r + 0.5) * cs;
          rings.push({ x, y, r0: cs * 0.1, r1: cs * 0.9, life: 0, max: 500, color: '#ffffff' });
          spawnParticles(x, y, '#ffffff', 12);
          g.s = 0.3;
          tween(g, { s: 1 }, 380, ease.outBack);
        }
        await wait(400);
      }
      S.busy = false;
    });
  }

  function updateHUD() {
    document.querySelector('.hud').classList.toggle('comet', S.comet);
    $('btn-hint').hidden = S.comet;
    if (S.comet) return updateCometHUD();
    const waveScore = S.score - S.base;
    $('hud-level-label').textContent = S.infinity ? 'Fala' : 'Poziom';
    $('hud-level').textContent = S.infinity ? S.wave : S.level;
    $('hud-score').textContent = Math.max(0, waveScore);
    $('hud-target').textContent = S.cfg.target;
    $('hud-total').hidden = !S.infinity;
    $('hud-total').textContent = `Wynik: ${S.score}`;
    if (S.cfg.time) updateClock();
    else {
      const box = $('hud-moves').parentElement;
      $('hud-moves').textContent = S.moves;
      $('hud-moves-label').textContent = 'ruchów';
      box.classList.remove('timer');
      box.classList.toggle('low', S.moves <= 3);
    }
    $('hud-progress').style.width = `${Math.max(0, Math.min(100, (waveScore / S.cfg.target) * 100))}%`;
    for (const [kind, id, count] of [['dwarfs', 'dwarfs', L.countDwarfs], ['planets', 'planets', L.countPlanets]]) {
      const goal = $(`hud-goal-${id}`);
      goal.hidden = !S.cfg[kind];
      if (!S.cfg[kind]) continue;
      const left = S.grid ? count(S.grid) : S.cfg[kind];
      $(`hud-${id}`).textContent = left;
      goal.classList.toggle('done', left === 0);
    }
    const hintBtn = $('btn-hint');
    hintBtn.textContent = S.cfg.hintCost ? `Podpowiedź −${S.cfg.hintCost}` : 'Podpowiedź';
    hintBtn.disabled = waveScore < S.cfg.hintCost;
  }

  function updateClock() {
    const box = $('hud-moves').parentElement;
    $('hud-moves').textContent = fmtTime(S.timeLeft);
    $('hud-moves-label').textContent = 'czasu';
    box.classList.add('timer');
    box.classList.toggle('low', S.timeLeft <= 10000);
  }

  // Timed levels: the clock runs only while the player can move (no animation, no window,
  // app in the foreground), so it is thinking time only.
  function runClock(dt) {
    if (!S.cfg.time || S.over || S.busy || modalOpen() || document.hidden || S.timeLeft <= 0) return;
    S.timeLeft = Math.max(0, S.timeLeft - dt);
    const sec = Math.ceil(S.timeLeft / 1000);
    if (sec !== S.tickSec) {
      S.tickSec = sec;
      updateClock();
      if (sec <= 10 && sec > 0) sfx.tick();
    }
    if (S.timeLeft <= 0) timeUp();
  }
  async function timeUp() {
    S.busy = true;
    S.selected = null;
    S.drag = null;
    S.hint = null;
    await endTurn();
    S.busy = false;
  }

  function starsFor() {
    const left = S.cfg.time ? S.timeLeft / (S.cfg.time * 1000) : S.moves / S.cfg.moves;
    return left >= 0.35 ? 3 : left >= 0.15 ? 2 : 1;
  }

  async function endTurn() {
    if (S.infinity) return endTurnInfinity();
    if (S.score >= S.cfg.target && L.countObstacles(S.grid) === 0) {
      S.over = true;
      await wait(350);
      const stars = starsFor();
      const data = camp().data();
      const count = camp().count;
      data.stars[S.level] = Math.max(data.stars[S.level] || 0, stars);
      data.best[S.level] = Math.max(data.best[S.level] || 0, S.score);
      if (S.level >= data.unlocked) data.unlocked = Math.min(count, S.level + 1);
      const last = S.level >= count;
      // specials still on the board travel to the next level (latest win of this level counts)
      const leftover = last ? [] : L.collectSpecials(S.grid);
      delete data.carry[S.level];
      if (leftover.length) data.carry[S.level + 1] = leftover;
      else delete data.carry[S.level + 1];
      saveProgress();
      sfx.win();
      vibrate([30, 60, 30]);
      syncMenuRecords();
      modal(last ? (S.campaign === 'spin' ? 'Spin ukończony!' : 'Galaktyka ukończona!') : 'Poziom ukończony!',
        `<div class="modal-stars">${[1, 2, 3].map((i) => `<span class="${i <= stars ? 'on' : ''}">★</span>`).join('')}</div>` +
        (progress.name ? `Brawo, <b>${escapeHtml(progress.name)}</b>!<br>` : '') +
        `Wynik: <b>${S.score}</b><br>` +
        (S.cfg.time ? `Pozostały czas: <b>${fmtTime(S.timeLeft)}</b>` : `Pozostałe ruchy: <b>${S.moves}</b>`) +
        (leftover.length ? `<br><br>Na następny poziom przechodzą:<br><b>${describeSpecials(leftover)}</b>` : ''),
        [
          { label: 'Mapa', cls: 'ghost', onClick: () => show('map') },
          { label: 'Jeszcze raz', cls: 'ghost', onClick: () => startLevel(S.level) },
          ...(last ? [] : [{ label: 'Dalej', cls: 'primary', onClick: () => openLevel(S.level + 1) }]),
        ]);
      return;
    }
    if (S.cfg.time ? S.timeLeft <= 0 : S.moves <= 0) {
      await loseLevel(S.cfg.time ? 'Koniec czasu' : 'Koniec ruchów');
      return;
    }
    if (!hasMove(S.grid)) await noMoves();
  }

  async function loseLevel(title) {
    S.over = true;
    await wait(350);
    sfx.lose();
    const dwarfsLeft = L.countDwarfs(S.grid);
    const planetsLeft = L.countPlanets(S.grid);
    const missing = [];
    if (S.score < S.cfg.target) missing.push(`Zabrakło <b>${S.cfg.target - S.score}</b> punktów.`);
    if (planetsLeft) missing.push(`Zostały planety: <b>${planetsLeft}</b>.`);
    if (dwarfsLeft) missing.push(`Zostały czarne karły: <b>${dwarfsLeft}</b>.`);
    modal(title,
      `${missing.join('<br>')}<br>Wynik: <b>${S.score}</b> / ${S.cfg.target}`,
      [
        { label: 'Mapa', cls: 'ghost', onClick: () => show('map') },
        { label: 'Spróbuj ponownie', cls: 'primary', onClick: () => startLevel(S.level) },
      ]);
  }

  // No move left on the board. Up to level 20 the game shuffles for free; from 21 the player
  // shuffles for moves (seconds on timed levels) or gives up. The clock stands while the window is open.
  async function noMoves() {
    if (S.cfg.autoShuffle) return reshuffle('Brak ruchów — tasuję!');
    const timed = !!S.cfg.time;
    const cost = S.cfg.shuffleCost;
    const canShuffle = (timed ? S.timeLeft / 1000 : S.moves) >= S.cfg.shuffleMin;
    const costText = timed ? `−${cost} s` : `−${cost} ruchy`;
    sfx.bad();
    vibrate(40);
    const choice = await new Promise((resolve) => modal('Brak ruchów',
      'Na planszy nie ma już żadnego ruchu.<br>' +
      (canShuffle
        ? `Przetasowanie kosztuje <b>${timed ? `${cost} s` : `${cost} ruchy`}</b>.`
        : `Za mało ${timed ? 'czasu' : 'ruchów'} na przetasowanie<br>(potrzeba co najmniej ${timed ? `${S.cfg.shuffleMin} s` : `${S.cfg.shuffleMin} ruchów`}).`) +
      '<br><small>Czarna dziura na planszy zawsze daje ruch, więc warto ją zachować na później.</small>',
      [
        { label: 'Poddaj się', cls: 'ghost', onClick: () => resolve('give-up') },
        { label: `Przetasuj (${costText})`, cls: 'primary', disabled: !canShuffle, onClick: () => resolve('shuffle') },
      ]));
    if (choice !== 'shuffle') {
      await loseLevel('Brak ruchów');
      return;
    }
    if (timed) {
      S.timeLeft -= cost * 1000;
      S.tickSec = 0;
    } else S.moves -= cost;
    updateHUD();
    await reshuffle(`Tasuję! ${costText}`);
  }

  // ---------- infinity mode ----------
  async function endTurnInfinity() {
    if (S.score - S.base >= S.cfg.target && L.countObstacles(S.grid) === 0) await nextWave();
    if (S.moves <= 0) {
      S.over = true;
      await wait(350);
      const newRecord = recordInfinity();
      if (newRecord) sfx.win(); else sfx.lose();
      const rec = S.spin ? progress.spin : progress.infinity;
      modal(newRecord ? 'Nowy rekord!' : 'Koniec ruchów',
        (newRecord && progress.name ? `Brawo, <b>${escapeHtml(progress.name)}</b>!<br>` : '') +
        `Wynik: <b>${S.score}</b><br>Fala: <b>${S.wave}</b><br><br>` +
        `<small>Rekord: <b>${rec.best}</b> pkt · najdalsza fala: <b>${rec.wave}</b></small>`,
        [
          { label: S.spin ? 'Spin' : 'Menu', cls: 'ghost', onClick: leaveEndless },
          { label: 'Jeszcze raz', cls: 'primary', onClick: S.spin ? startSpinEndless : startInfinity },
        ]);
      return;
    }
    if (!hasMove(S.grid)) await reshuffle();
  }

  async function nextWave() {
    const cs = S.cs;
    const bonus = S.cfg.bonusMoves;
    S.wave++;
    S.cfg = S.spin ? L.spinWave(S.wave) : L.infinityWave(S.wave);
    S.base = S.score;
    S.moves += bonus;
    updateHUD();
    sfx.win();
    vibrate([30, 60, 30]);
    popup(`Fala ${S.wave}!`, SIZE * cs / 2, SIZE * cs * 0.42, '#ffd23f', 0.7);
    popup(`+${bonus} ruchów`, SIZE * cs / 2, SIZE * cs * 0.58, '#5fe0ff', 0.45);
    await wait(700);
    if (!S.cfg.dwarfs) return;
    // new dwarfs replace stars on the live board (a shuffle may follow if no move is left)
    const before = new Set(S.grid.flat());
    L.placeDwarfs(S.grid, S.cfg.dwarfs, Math.random, hasMove);
    sfx.create();
    const anims = [];
    for (let r = 0; r < SIZE; r++) {
      for (let c = 0; c < SIZE; c++) {
        const g = S.grid[r][c];
        if (before.has(g)) {
          if (g.x !== c || g.y !== r) anims.push(tween(g, { x: c, y: r }, 450, ease.outQuad));
          continue;
        }
        initGemVisual(g, r, c);
        g.s = 0;
        const x = (c + 0.5) * cs;
        const y = (r + 0.5) * cs;
        rings.push({ x, y, r0: cs * 0.9, r1: cs * 0.1, life: 0, max: 450, color: '#ff8a5a' });
        spawnParticles(x, y, DWARF_COLOR, 10);
        anims.push(tween(g, { s: 1 }, 380, ease.outBack));
      }
    }
    await Promise.all(anims);
    updateHUD();
  }

  // Saves the run's score and wave if they beat the record. Returns true for a new best score.
  function recordInfinity() {
    const rec = S.spin ? progress.spin : progress.infinity;
    const newRecord = S.score > rec.best;
    rec.best = Math.max(rec.best, S.score);
    rec.wave = Math.max(rec.wave, S.wave);
    saveProgress();
    syncMenuRecords();
    return newRecord;
  }
  // Endless spin starts from the spin map, so it ends there too; infinity ends in the menu.
  function leaveEndless() {
    if (S.spin) openMap('spin');
    else show('menu');
  }
  // Second line of the menu's mode buttons and of the endless spin button on the spin map.
  function syncMenuRecords() {
    const play = $('play-progress');
    const mainStars = starsOf(progress);
    play.hidden = !mainStars;
    play.textContent = `Poziom ${progress.unlocked} · ★ ${mainStars} / ${LEVEL_COUNT * 3}`;
    const recText = (rec) => `Rekord ${rec.best} pkt · fala ${rec.wave}`;
    const inf = $('infinity-record');
    inf.hidden = !progress.infinity.best;
    inf.textContent = recText(progress.infinity);
    const spinStars = starsOf(progress.spinLevels);
    const spin = $('spin-record');
    spin.hidden = !spinStars && !progress.spin.best;
    spin.textContent = [spinStars ? `★ ${spinStars} / ${L.SPIN_LEVEL_COUNT * 3}` : '', progress.spin.best ? `rekord ${progress.spin.best} pkt` : '']
      .filter(Boolean).join(' · ');
    const cometStars = starsOf(progress.cometLevels);
    const comet = $('comet-record');
    comet.hidden = !cometStars;
    comet.textContent = `★ ${cometStars} / ${L.COMET_LEVEL_COUNT * 3}`;
    const endless = $('spin-endless-record');
    endless.hidden = !progress.spin.best;
    endless.textContent = recText(progress.spin);
  }

  async function reshuffle(text = 'Brak ruchów — tasuję!') {
    popup(text, SIZE * S.cs / 2, SIZE * S.cs / 2, '#5fe0ff', 0.4);
    await wait(500);
    if (!L.shuffle(S.grid, Math.random, hasMove)) {
      const left = { dwarfs: L.countDwarfs(S.grid), planets: L.countPlanets(S.grid) };
      S.grid = L.createBoard(S.cfg.types, Math.random, hasMove);
      if (left.dwarfs || left.planets) L.placeObstacles(S.grid, left, Math.random, hasMove);
      for (let r = 0; r < SIZE; r++) for (let c = 0; c < SIZE; c++) initGemVisual(S.grid[r][c], r, c);
    }
    const anims = [];
    for (let r = 0; r < SIZE; r++) {
      for (let c = 0; c < SIZE; c++) anims.push(tween(S.grid[r][c], { x: c, y: r }, 450, ease.outQuad));
    }
    await Promise.all(anims);
  }

  // ---------- core turn ----------
  async function trySwap(a, b) {
    S.selected = null;
    S.hint = null;
    S.idle = 0;
    const grid = S.grid;
    const ga = grid[a.r][a.c];
    const gb = grid[b.r][b.c];
    if (ga.obstacle || gb.obstacle) {
      refuseObstacle(ga.obstacle ? ga : gb);
      return;
    }
    S.busy = true;
    sfx.swap();
    L.swap(grid, a, b);
    await Promise.all([tween(ga, { x: b.c, y: b.r }, 170), tween(gb, { x: a.c, y: a.r }, 170)]);

    let holeClear = null;
    if (ga.special === L.HOLE || gb.special === L.HOLE) {
      holeClear = L.holeActivation(grid, a, b);
    } else if (!L.computeMatches(grid, [a, b])) {
      sfx.bad();
      vibrate(25);
      L.swap(grid, a, b);
      await Promise.all([tween(ga, { x: a.c, y: a.r }, 170), tween(gb, { x: b.c, y: b.r }, 170)]);
      S.busy = false;
      return;
    }

    S.moves--;
    updateHUD();
    await resolve(holeClear, [a, b]);
    await endTurn();
    S.busy = false;
  }

  // Spin rules: turns the 2x2 block with top-left (r, c) clockwise. Without a match it turns back.
  async function tryTwist(r, c) {
    S.selected = null;
    S.hint = null;
    S.idle = 0;
    const grid = S.grid;
    const cells = L.twistCells(r, c);
    const dwarf = cells.map((p) => grid[p.r][p.c]).find((g) => g.obstacle);
    if (dwarf) {
      refuseObstacle(dwarf);
      return;
    }
    S.busy = true;
    S.twistBlock = { r, c };
    sfx.twist();
    L.twist(grid, r, c, 1);
    await turnBlock(r, c, 1);

    const holeClear = L.twistHole(grid, r, c);
    if (!holeClear && !L.computeMatches(grid, cells)) {
      sfx.bad();
      vibrate(25);
      L.twist(grid, r, c, -1);
      await turnBlock(r, c, -1);
      S.twistBlock = null;
      S.busy = false;
      return;
    }
    S.twistBlock = null;
    S.moves--;
    updateHUD();
    await resolve(holeClear, cells);
    await endTurn();
    S.busy = false;
  }

  // Moves the four stars of a block along a quarter circle around its centre. The grid already
  // holds the turned block; dir 1 = clockwise, -1 = back.
  function turnBlock(r, c, dir) {
    const cy = r + 0.5;
    const cx = c + 0.5;
    const gems = L.twistCells(r, c).map((p) => {
      const g = S.grid[p.r][p.c];
      return { g, a1: Math.atan2(p.r - cy, p.c - cx) };
    });
    const R = Math.SQRT1_2;
    return tween({ p: 0 }, { p: 1 }, 230, ease.outQuad, 0, ({ p }) => {
      for (const { g, a1 } of gems) {
        const a = a1 - dir * (Math.PI / 2) * (1 - p);
        g.x = cx + Math.cos(a) * R;
        g.y = cy + Math.sin(a) * R;
      }
    }).then(() => {
      L.twistCells(r, c).forEach((p) => { S.grid[p.r][p.c].x = p.c; S.grid[p.r][p.c].y = p.r; });
    });
  }

  // Obstacles (black dwarfs, planets) cannot be moved: a short shake says so.
  function refuseObstacle(g) {
    sfx.bad();
    vibrate(25);
    g.shake = 1;
    tween(g, { shake: 0 }, 280, ease.outQuad);
  }

  async function resolve(holeClear, swapCells) {
    const cs = S.cs;
    let combo = 0;
    let first = true;
    for (;;) {
      let exp;
      let creates = [];
      let runs = [];
      if (first && holeClear) {
        exp = holeClear;
      } else {
        const m = L.computeMatches(S.grid, first ? swapCells : null);
        if (!m) break;
        creates = m.creates;
        runs = m.runs;
        exp = L.clearMatches(S.grid, m);
      }
      first = false;
      combo++;

      const pts = L.scoreFor(exp.cells.size, runs, combo);
      S.score += pts;
      updateHUD();

      // centre of the cleared area for the score popup
      let sx = 0;
      let sy = 0;
      for (const k of exp.cells) { const [r, c] = L.rc(k); sx += c; sy += r; }
      sx = (sx / exp.cells.size + 0.5) * cs;
      sy = (sy / exp.cells.size + 0.5) * cs;
      popup(`+${pts}`, sx, sy, combo > 1 ? '#ffd23f' : '#ffffff', 0.42 + Math.min(combo, 5) * 0.04);
      if (combo >= 2) popup(`Kombo ×${combo}!`, SIZE * cs / 2, cs * 0.9, '#5fe0ff', 0.5);

      // special effects
      let holeFx = null;
      for (const fx of exp.effects) {
        const fx0 = (fx.c + 0.5) * cs;
        const fy0 = (fx.r + 0.5) * cs;
        if (fx.kind === 'pulsar') {
          const g = S.grid[fx.r][fx.c];
          beams.push({ orient: fx.orient, r: fx.r, c: fx.c, life: 0, max: 450, color: CLASSES[g.type].color });
          sfx.pulsar();
          vibrate(20);
        } else if (fx.kind === 'neutron') {
          rings.push({ x: fx0, y: fy0, r0: cs * 0.2, r1: cs * 1.9, life: 0, max: 500, color: '#bfefff' });
          rings.push({ x: fx0, y: fy0, r0: cs * 0.1, r1: cs * 1.3, life: 0, max: 380, color: '#ffffff' });
          sfx.neutron();
          vibrate(45);
        } else if (fx.kind === 'hole' || fx.kind === 'nova') {
          holeFx = holeFx || fx;
          rings.push({ x: fx0, y: fy0, r0: cs * 3, r1: cs * 0.2, life: 0, max: 600, color: '#ffb050' });
          sfx.hole();
          vibrate([20, 40, 60]);
        }
      }
      if (exp.effects.length) await wait(140);

      // animate clearing
      const anims = [];
      let dwarfBroken = false;
      let planetBroken = false;
      for (const k of exp.cells) {
        const [r, c] = L.rc(k);
        const g = S.grid[r][c];
        if (!g) continue;
        const color = g.obstacle ? obstacleColor(g) : g.type >= 0 ? CLASSES[g.type].color : '#ffb050';
        if (g.obstacle === L.DWARF) dwarfBroken = true;
        if (g.obstacle === L.PLANET) planetBroken = true;
        if (holeFx && (g.type === holeFx.type || g.obstacle || holeFx.kind === 'nova') && !(r === holeFx.r && c === holeFx.c)) {
          anims.push(tween(g, { x: holeFx.c, y: holeFx.r, s: 0.15 }, 420, ease.inCubic).then(() => { g.a = 0; }));
        } else {
          spawnParticles((c + 0.5) * cs, (r + 0.5) * cs, color, g.special ? 14 : 7);
          anims.push(tween(g, { s: 1.25 }, 70).then(() => tween(g, { s: 0, a: 0 }, 160, ease.inQuad)));
        }
      }
      sfx.match(combo);
      if (dwarfBroken) {
        sfx.shatter();
        vibrate(40);
      }
      if (planetBroken) {
        sfx.planet();
        if (!dwarfBroken) vibrate(30);
      }
      await Promise.all(anims);

      const { created, damaged } = L.applyClear(S.grid, exp.cells, creates, exp.damage);
      if (damaged.length) {
        sfx.crack();
        for (const { gem, r, c } of damaged) {
          const x = (c + 0.5) * cs;
          const y = (r + 0.5) * cs;
          spawnParticles(x, y, DWARF_COLOR, 8);
          spawnParticles(x, y, '#ffb36b', 5);
          rings.push({ x, y, r0: cs * 0.2, r1: cs * 0.7, life: 0, max: 300, color: '#ff8a5a' });
          gem.shake = 1;
          tween(gem, { shake: 0 }, 320, ease.outQuad);
        }
      }
      if (dwarfBroken || planetBroken || damaged.length) updateHUD();
      if (created.length) {
        sfx.create();
        for (const { gem, r, c } of created) {
          initGemVisual(gem, r, c);
          gem.s = 0;
          tween(gem, { s: 1 }, 260, ease.outBack);
          spawnParticles((c + 0.5) * cs, (r + 0.5) * cs, '#ffffff', 12);
        }
        await wait(200);
      }

      const moves = L.gravity(S.grid, S.cfg.types, Math.random);
      const falls = moves.map((m) => {
        if (m.isNew) initGemVisual(m.gem, m.fromR, m.c);
        const dist = m.toR - m.fromR;
        return tween(m.gem, { y: m.toR }, 140 + 75 * Math.sqrt(dist), ease.fall);
      });
      await Promise.all(falls);
    }
  }

  // ---------- comet mode (bubble-shooter) ----------
  // Board units are star diameters; a star's gem.x / gem.y is its centre in those units.
  const COMET_AIM_MIN = 0.17; // radians from the horizontal: the launcher never shoots flatter
  const NEXT_POS = { x: 1.25, y: L.COMET_LAUNCH.y + 0.15 }; // the star after the loaded one

  function openCometLevel(n) {
    const cfg = L.cometLevelConfig(n);
    const par = L.cometPar(L.createCometBoard(cfg));
    modal(`Comet · poziom ${n}`,
      'Wyczyść planszę z gwiazd.<br>' +
      '<small>Przyłóż palec, wyceluj i puść: gwiazda leci, odbija się od ścian i przykleja do innych. ' +
      '3 gwiazdy tej samej klasy znikają, a te, które nie wiszą już u sufitu, spadają za podwójne punkty. ' +
      'Stuknij wyrzutnię, żeby zamienić gwiazdę na następną.</small><br>' +
      `Sufit opada co <b>${cfg.dropEvery}</b> strzałów. Gwiazdy nie mogą przekroczyć czerwonej linii.<br>` +
      (cfg.dwarfs ? `<small>Czarne karły (${cfg.dwarfs}) nie znikają od dopasowania: spadają, gdy odetniesz je od sufitu.</small><br>` : '') +
      `★★★ za wyczyszczenie w <b>${par}</b> strzałach.<br>` +
      `<small>Klasy gwiazd: ${CLASSES.slice(0, cfg.types).map((c) => c.name).join(' · ')}</small>`,
      [
        { label: 'Mapa', cls: 'ghost', onClick: () => show('map') },
        { label: 'Start', cls: 'primary', onClick: () => startComet(n) },
      ]);
  }

  const cometPick = () => {
    const t = L.cometTypesLeft(S.cb);
    return t[Math.floor(Math.random() * t.length)];
  };

  function startComet(n) {
    S.comet = true;
    S.infinity = false;
    S.spin = false;
    S.level = n;
    S.cfg = L.cometLevelConfig(n);
    S.cb = L.createCometBoard(S.cfg);
    S.par = L.cometPar(S.cb);
    S.cometTotal = L.cometCells(S.cb).filter((x) => x.gem.type >= 0).length;
    S.score = 0;
    S.base = 0;
    S.shots = 0;
    S.sinceDrop = 0;
    S.ceilY = 0;
    S.aim = null;
    S.flying = null;
    S.over = false;
    S.selected = null;
    S.hint = null;
    S.grid = null;
    particles.length = rings.length = beams.length = popups.length = 0;
    S.cur = cometPick();
    S.next = cometPick();
    show('game');
    updateHUD();
    S.busy = true;
    const anims = L.cometCells(S.cb).map(({ r, c, gem }) => {
      const p = L.cometCenter(S.cb, r, c);
      gem.x = p.x; gem.y = p.y - L.COMET_HEIGHT; gem.s = 1; gem.a = 1;
      return tween(gem, { y: p.y }, 520, ease.fall, c * 30 + (12 - r) * 20);
    });
    Promise.all(anims).then(() => { S.busy = false; });
  }

  function updateCometHUD() {
    $('hud-level-label').textContent = 'Poziom';
    $('hud-level').textContent = S.level;
    $('hud-score').textContent = S.score;
    for (const id of ['planets', 'dwarfs']) $(`hud-goal-${id}`).hidden = true;
    const total = S.cometTotal || 1;
    const left = L.cometCells(S.cb).filter((x) => x.gem.type >= 0).length;
    $('hud-progress').style.width = `${Math.round(((total - left) / total) * 100)}%`;
    $('hud-total').hidden = false;
    $('hud-total').textContent = `Strzały: ${S.shots} · ★★★ do ${S.par}`;
    const box = $('hud-moves').parentElement;
    const until = S.cfg.dropEvery - S.sinceDrop;
    box.classList.remove('timer');
    box.classList.toggle('low', until <= 2);
    $('hud-moves').textContent = until;
    $('hud-moves-label').textContent = 'do sufitu';
  }

  // board-unit coordinates of a pointer event
  function cometPoint(e) {
    const rect = boardCanvas.getBoundingClientRect();
    return { x: (e.clientX - rect.left) / S.cs, y: (e.clientY - rect.top) / S.cs };
  }
  function aimAt(p) {
    const a = Math.atan2(L.COMET_LAUNCH.y - p.y, p.x - L.COMET_LAUNCH.x);
    // below the launcher: the nearer side
    const ang = a < 0 ? (a < -Math.PI / 2 ? Math.PI : 0) : a;
    return Math.min(Math.PI - COMET_AIM_MIN, Math.max(COMET_AIM_MIN, ang));
  }
  const near = (p, q, d) => (p.x - q.x) ** 2 + (p.y - q.y) ** 2 < d * d;
  function cometDown(e) {
    const p = cometPoint(e);
    // a tap on the launcher or on the next star swaps the two
    if (near(p, L.COMET_LAUNCH, 0.7) || near(p, NEXT_POS, 0.7)) {
      [S.cur, S.next] = [S.next, S.cur];
      sfx.select();
      return;
    }
    S.aim = aimAt(p);
    boardCanvas.setPointerCapture(e.pointerId);
  }
  function cometMove(e) {
    if (S.aim === null || S.busy) return;
    S.aim = aimAt(cometPoint(e));
  }
  function cometUp() {
    if (S.aim === null) return;
    const angle = S.aim;
    S.aim = null;
    if (!S.busy && !S.over) cometShoot(angle);
  }

  async function cometShoot(angle) {
    S.busy = true;
    const cs = S.cs;
    const trace = L.cometTrace(S.cb, angle);
    if (!trace.cell) { S.busy = false; return; }
    sfx.shoot();
    S.flying = { x: L.COMET_LAUNCH.x, y: L.COMET_LAUNCH.y, type: S.cur };
    for (let i = 1; i < trace.points.length; i++) {
      const p = trace.points[i];
      const d = Math.hypot(p.x - S.flying.x, p.y - S.flying.y);
      await tween(S.flying, { x: p.x, y: p.y }, Math.max(16, d * 55), ease.linear);
      if (i < trace.points.length - 1) tone(500, 0.04, 'sine', 0.03);
    }
    const gem = L.makeGem(S.cur);
    const at = L.cometCenter(S.cb, trace.cell.r, trace.cell.c);
    gem.x = at.x; gem.y = at.y; gem.s = 1; gem.a = 1;
    S.flying = null;
    S.shots++;
    const { popped, fallen } = L.cometPlace(S.cb, trace.cell.r, trace.cell.c, gem);
    sfx.stick();
    const pts = L.cometScore(popped.length, fallen.length);
    S.score += pts;
    const anims = [];
    if (popped.length) {
      sfx.match(1);
      vibrate(20);
      for (const { gem: g } of popped) {
        spawnParticles(g.x * cs, g.y * cs, CLASSES[g.type].color, 8);
        anims.push(tween(g, { s: 1.3 }, 70).then(() => tween(g, { s: 0, a: 0 }, 160, ease.inQuad)));
      }
      S.popping = popped.map((x) => x.gem);
    }
    if (fallen.length) {
      S.falling = fallen.map((x) => x.gem);
      for (const { gem: g } of fallen) {
        anims.push(tween(g, { y: g.y + L.COMET_HEIGHT, a: 0.2 }, 700 + Math.random() * 200, ease.inQuad, 120));
      }
      if (fallen.length >= 3) sfx.create();
    }
    if (pts) {
      const all = [...popped, ...fallen];
      const mx = all.reduce((a, x) => a + x.gem.x, 0) / all.length;
      const my = all.reduce((a, x) => a + x.gem.y, 0) / all.length;
      popup(`+${pts}`, mx * cs, my * cs, fallen.length ? '#ffd23f' : '#ffffff', 0.45);
      if (fallen.length >= 4) popup(`Spadło ${fallen.length}!`, SIZE * cs / 2, cs * 1.5, '#5fe0ff', 0.5);
    }
    updateHUD();
    await Promise.all(anims);
    S.popping = S.falling = null;

    if (!L.cometTypesLeft(S.cb).length) return cometWin();
    S.sinceDrop++;
    if (S.sinceDrop >= S.cfg.dropEvery) {
      S.sinceDrop = 0;
      S.cb.top++;
      sfx.ceiling();
      vibrate(40);
      const moves = L.cometCells(S.cb).map(({ gem: g }) => tween(g, { y: g.y + L.COMET_ROW_H }, 380, ease.fall));
      moves.push(tween(S, { ceilY: S.cb.top }, 380, ease.fall));
      await Promise.all(moves);
    }
    updateHUD();
    if (L.cometLowest(S.cb) >= L.COMET_DEATH) return cometLose();
    const left = L.cometTypesLeft(S.cb);
    S.cur = left.includes(S.next) ? S.next : cometPick();
    S.next = cometPick();
    S.busy = false;
  }

  async function cometWin() {
    S.over = true;
    await wait(300);
    const stars = S.shots <= S.par ? 3 : S.shots <= Math.ceil(S.par * 1.4) ? 2 : 1;
    const data = progress.cometLevels;
    const count = L.COMET_LEVEL_COUNT;
    data.stars[S.level] = Math.max(data.stars[S.level] || 0, stars);
    data.best[S.level] = Math.max(data.best[S.level] || 0, S.score);
    if (S.level >= data.unlocked) data.unlocked = Math.min(count, S.level + 1);
    saveProgress();
    syncMenuRecords();
    const last = S.level >= count;
    sfx.win();
    vibrate([30, 60, 30]);
    modal(last ? 'Comet ukończony!' : 'Plansza czysta!',
      `<div class="modal-stars">${[1, 2, 3].map((i) => `<span class="${i <= stars ? 'on' : ''}">★</span>`).join('')}</div>` +
      (progress.name ? `Brawo, <b>${escapeHtml(progress.name)}</b>!<br>` : '') +
      `Wynik: <b>${S.score}</b><br>Strzały: <b>${S.shots}</b> (★★★ do ${S.par})`,
      [
        { label: 'Mapa', cls: 'ghost', onClick: () => show('map') },
        { label: 'Jeszcze raz', cls: 'ghost', onClick: () => startComet(S.level) },
        ...(last ? [] : [{ label: 'Dalej', cls: 'primary', onClick: () => openCometLevel(S.level + 1) }]),
      ]);
  }

  async function cometLose() {
    S.over = true;
    await wait(300);
    sfx.lose();
    modal('Gwiazdy na dole',
      'Gwiazdy przekroczyły czerwoną linię.<br>' +
      `Wynik: <b>${S.score}</b> · strzały: <b>${S.shots}</b>`,
      [
        { label: 'Mapa', cls: 'ghost', onClick: () => show('map') },
        { label: 'Spróbuj ponownie', cls: 'primary', onClick: () => startComet(S.level) },
      ]);
  }

  function drawCometStar(g, cs) {
    if (g.a <= 0 || g.s <= 0) return;
    ctx.globalAlpha = Math.max(0, Math.min(1, g.a));
    if (g.obstacle) drawDwarf(ctx, g.x * cs, g.y * cs, cs * g.s, g.hp);
    else drawSprite(ctx, g.type, g.x * cs, g.y * cs, cs * g.s);
    ctx.globalAlpha = 1;
  }

  function renderComet() {
    const cs = S.cs;
    const W = SIZE * cs;
    const H = L.COMET_HEIGHT * cs;
    ctx.setTransform(S.dpr, 0, 0, S.dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    // lowered ceiling
    const ch = S.ceilY * L.COMET_ROW_H * cs;
    if (ch > 0) {
      const g = ctx.createLinearGradient(0, 0, 0, ch);
      g.addColorStop(0, '#1a1440');
      g.addColorStop(1, '#3a2a7a');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, ch);
      ctx.strokeStyle = 'rgba(196,162,255,0.8)';
      ctx.lineWidth = Math.max(2, cs * 0.06);
      ctx.beginPath(); ctx.moveTo(0, ch); ctx.lineTo(W, ch); ctx.stroke();
    }
    // danger line
    const dy = (L.COMET_DEATH * L.COMET_ROW_H + 0.15) * cs;
    const low = L.cometLowest(S.cb) >= L.COMET_DEATH - 1;
    ctx.save();
    ctx.strokeStyle = `rgba(255,90,78,${low ? 0.55 + 0.4 * Math.sin(S.time / 120) : 0.45})`;
    ctx.lineWidth = Math.max(1.5, cs * 0.04);
    ctx.setLineDash([cs * 0.2, cs * 0.14]);
    ctx.beginPath(); ctx.moveTo(0, dy); ctx.lineTo(W, dy); ctx.stroke();
    ctx.restore();
    // aim guide: up to the second bounce
    if (S.aim !== null && !S.busy) {
      const tr = L.cometTrace(S.cb, S.aim);
      const pts = tr.points.slice(0, 3);
      ctx.save();
      ctx.strokeStyle = 'rgba(255,255,255,0.55)';
      ctx.lineWidth = Math.max(1.5, cs * 0.05);
      ctx.setLineDash([cs * 0.08, cs * 0.16]);
      ctx.lineDashOffset = -S.time / 30;
      ctx.lineCap = 'round';
      ctx.beginPath();
      pts.forEach((p, i) => (i ? ctx.lineTo(p.x * cs, p.y * cs) : ctx.moveTo(p.x * cs, p.y * cs)));
      ctx.stroke();
      ctx.restore();
    }
    for (const { gem } of L.cometCells(S.cb)) drawCometStar(gem, cs);
    for (const g of S.popping || []) drawCometStar(g, cs);
    for (const g of S.falling || []) drawCometStar(g, cs);
    // launcher: a ring around the loaded star, an arrow towards the aim
    const lx = L.COMET_LAUNCH.x * cs;
    const ly = L.COMET_LAUNCH.y * cs;
    const ang = S.aim !== null ? S.aim : Math.PI / 2;
    ctx.save();
    ctx.translate(lx, ly);
    ctx.rotate(-ang);
    ctx.fillStyle = 'rgba(95,224,255,0.35)';
    ctx.beginPath(); ctx.moveTo(cs * 0.95, 0); ctx.lineTo(cs * 0.55, -cs * 0.2); ctx.lineTo(cs * 0.55, cs * 0.2); ctx.closePath(); ctx.fill();
    ctx.restore();
    ctx.strokeStyle = 'rgba(95,224,255,0.6)';
    ctx.lineWidth = Math.max(1.5, cs * 0.05);
    ctx.beginPath(); ctx.arc(lx, ly, cs * 0.6, 0, Math.PI * 2); ctx.stroke();
    if (S.cur !== null && !S.flying) drawSprite(ctx, S.cur, lx, ly, cs);
    if (S.next !== null) {
      ctx.globalAlpha = 0.85;
      drawSprite(ctx, S.next, NEXT_POS.x * cs, NEXT_POS.y * cs, cs * 0.65);
      ctx.globalAlpha = 1;
      ctx.fillStyle = 'rgba(180,190,230,0.75)';
      ctx.font = `600 ${Math.round(cs * 0.22)}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText('następna', NEXT_POS.x * cs, (NEXT_POS.y + 0.55) * cs);
    }
    if (S.flying) drawSprite(ctx, S.flying.type, S.flying.x * cs, S.flying.y * cs, cs);
    drawEffects();
  }

  // ---------- input ----------
  function cellFromEvent(e) {
    const rect = boardCanvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const c = Math.floor(x / S.cs);
    const r = Math.floor(y / S.cs);
    if (!L.inside(r, c)) return null;
    return { r, c, x, y };
  }
  const adjacent = (a, b) => Math.abs(a.r - b.r) + Math.abs(a.c - b.c) === 1;

  boardCanvas.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    ac(); // unlock audio on first touch
    if (S.busy || S.over || modalOpen()) return;
    if (S.comet) return cometDown(e);
    const cell = cellFromEvent(e);
    if (!cell) return;
    S.idle = 0;
    S.hint = null;
    if (S.spin) {
      // the corner nearest to the touch: the block of four cells around it turns
      const cr = Math.min(SIZE - 1, Math.max(1, Math.round(cell.y / S.cs)));
      const cc = Math.min(SIZE - 1, Math.max(1, Math.round(cell.x / S.cs)));
      tryTwist(cr - 1, cc - 1);
      return;
    }
    if (S.selected && adjacent(S.selected, cell)) {
      trySwap(S.selected, cell);
      return;
    }
    if (S.grid[cell.r][cell.c].obstacle) {
      S.selected = null;
      refuseObstacle(S.grid[cell.r][cell.c]);
      return;
    }
    const wasSelected = S.selected && S.selected.r === cell.r && S.selected.c === cell.c;
    S.selected = { r: cell.r, c: cell.c };
    S.drag = { r: cell.r, c: cell.c, x: cell.x, y: cell.y, wasSelected };
    boardCanvas.setPointerCapture(e.pointerId);
    if (!wasSelected) sfx.select();
  });

  boardCanvas.addEventListener('pointermove', (e) => {
    if (S.comet) return cometMove(e);
    if (!S.drag || S.busy) return;
    const rect = boardCanvas.getBoundingClientRect();
    const dx = e.clientX - rect.left - S.drag.x;
    const dy = e.clientY - rect.top - S.drag.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < S.cs * 0.35) return;
    const from = { r: S.drag.r, c: S.drag.c };
    const to = Math.abs(dx) > Math.abs(dy)
      ? { r: from.r, c: from.c + Math.sign(dx) }
      : { r: from.r + Math.sign(dy), c: from.c };
    S.drag = null;
    if (L.inside(to.r, to.c)) trySwap(from, to);
  });

  const endDrag = () => {
    if (S.comet) return cometUp();
    if (S.drag && S.drag.wasSelected) S.selected = null; // tap again = deselect
    S.drag = null;
  };
  boardCanvas.addEventListener('pointerup', endDrag);
  boardCanvas.addEventListener('pointercancel', () => { S.drag = null; S.aim = null; });

  // ---------- player name (stored on the device only) ----------
  const NAME_MAX = 16;
  function syncName() {
    const btn = $('btn-name');
    btn.hidden = progress.name === undefined;
    btn.textContent = progress.name ? `Cześć, ${progress.name}! ✎` : 'Podaj swoje imię ✎';
  }
  function askName(then) {
    modal(progress.name ? 'Zmień imię' : 'Jak masz na imię?',
      `<input id="name-input" class="name-input" type="text" maxlength="${NAME_MAX}" autocomplete="nickname"
        enterkeyhint="done" placeholder="Twoje imię" value="${escapeHtml(progress.name || '')}">`,
      [
        { label: progress.name === undefined ? 'Pomiń' : 'Anuluj', cls: 'ghost', onClick: () => {
          if (progress.name === undefined) { progress.name = ''; saveProgress(); syncName(); }
          if (then) then();
        } },
        { label: 'OK', cls: 'primary', onClick: () => {
          // strip control characters and squeeze spaces
          const v = $('name-input').value.replace(/[\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim().slice(0, NAME_MAX);
          progress.name = v;
          saveProgress();
          syncName();
          if (then) then();
        } },
      ]);
    const input = $('name-input');
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') $('modal-buttons').lastChild.click(); });
    input.focus();
    input.select();
  }
  $('btn-name').addEventListener('click', () => { sfx.select(); askName(); });
  syncName();

  // ---------- buttons ----------
  $('btn-play').addEventListener('click', () => {
    ac(); sfx.select();
    if (progress.name === undefined) askName(() => openMap('stars'));
    else openMap('stars');
  });
  $('btn-map-back').addEventListener('click', () => show('menu'));
  $('btn-infinity').addEventListener('click', () => {
    ac(); sfx.select();
    if (progress.name === undefined) askName(openInfinity);
    else openInfinity();
  });
  $('btn-spin').addEventListener('click', () => {
    ac(); sfx.select();
    if (progress.name === undefined) askName(() => openMap('spin'));
    else openMap('spin');
  });
  $('btn-comet').addEventListener('click', () => {
    ac(); sfx.select();
    if (progress.name === undefined) askName(() => openMap('comet'));
    else openMap('comet');
  });
  $('btn-spin-endless').addEventListener('click', () => { sfx.select(); openSpinEndless(); });
  syncMenuRecords();
  $('btn-howto').addEventListener('click', () => { sfx.select(); showHowto(true); });
  $('btn-howto-close').addEventListener('click', () => showHowto(false));
  $('howto').addEventListener('click', (e) => { if (e.target.id === 'howto') showHowto(false); });
  $('btn-game-back').addEventListener('click', () => {
    if (S.busy && !S.over) return;
    if (S.infinity) {
      if (S.over) return leaveEndless();
      modal('Zakończyć grę?', 'Wynik tej gry trafi do rekordu.', [
        { label: 'Zostań', cls: 'ghost' },
        { label: 'Zakończ', cls: 'primary', onClick: () => { S.over = true; recordInfinity(); leaveEndless(); } },
      ]);
      return;
    }
    modal('Wyjść z poziomu?', 'Postęp na tym poziomie zostanie utracony.', [
      { label: 'Zostań', cls: 'ghost' },
      { label: 'Wyjdź', cls: 'primary', onClick: () => show('map') },
    ]);
  });
  $('btn-hint').addEventListener('click', () => {
    if (S.busy || S.over || !S.grid) return;
    S.selected = null;
    if (S.hint) return; // the pair already shown is not charged again
    const cost = S.cfg.hintCost;
    if (S.score - S.base < cost) return; // the button is disabled then; guard anyway
    const all = allMoves(S.grid);
    S.hint = all[Math.floor(Math.random() * all.length)] || null;
    if (!S.hint || !cost) return;
    S.score -= cost;
    updateHUD();
    scorePenalty(cost);
  });
  // "−50" floating up from the HUD score
  function scorePenalty(cost) {
    const el = document.createElement('span');
    el.className = 'score-penalty';
    el.textContent = `−${cost}`;
    $('hud-score').parentElement.appendChild(el);
    el.addEventListener('animationend', () => el.remove());
    tone(330, 0.16, 'triangle', 0.07, 220);
  }
  // sound on / off: the same setting from the game footer and from the menu
  function syncSoundBtn() {
    for (const id of ['btn-sound', 'btn-menu-sound']) $(id).textContent = `Dźwięk: ${progress.sound ? 'wł.' : 'wył.'}`;
  }
  for (const id of ['btn-sound', 'btn-menu-sound']) {
    $(id).addEventListener('click', () => {
      progress.sound = !progress.sound;
      saveProgress();
      syncSoundBtn();
      if (progress.sound) sfx.select();
    });
  }
  syncSoundBtn();

  // Android back button / browser back: map instead of leaving the app
  history.replaceState({ s: 'root' }, '');
  history.pushState({ s: 'app' }, '');
  window.addEventListener('popstate', () => {
    history.pushState({ s: 'app' }, '');
    if (howtoOpen()) return showHowto(false);
    if (modalOpen()) return;
    if (S.screen === 'game') $('btn-game-back').click();
    else if (S.screen === 'map') show('menu');
  });

  // ---------- menu icons ----------
  function drawMenuIcons() {
    const saved = { cs: S.cs, dpr: S.dpr };
    for (const cv of document.querySelectorAll('canvas.icon')) {
      const c2 = cv.getContext('2d');
      c2.clearRect(0, 0, cv.width, cv.height);
      S.cs = cv.width; S.dpr = 1;
      buildSprites();
      const kind = cv.dataset.icon;
      if (kind === 'planet') {
        drawPlanet(c2, cv.width / 2, cv.width / 2, cv.width * 1.15, +(cv.dataset.look || 0));
        continue;
      }
      if (kind === 'dwarf') {
        drawDwarf(c2, cv.width / 2, cv.width / 2, cv.width * 1.15, cv.dataset.hp ? +cv.dataset.hp : L.DWARF_HP);
        continue;
      }
      const gem = { id: 0, type: kind === 'pulsar' ? 4 : kind === 'neutron' ? 2 : -1,
        special: kind === 'pulsar' ? L.PULSAR : kind === 'neutron' ? L.NEUTRON : L.HOLE, orient: 'h' };
      drawSpecial(c2, gem, cv.width / 2, cv.width / 2, cv.width, 0.6, 0.95);
    }
    const box = $('classes');
    box.innerHTML = '';
    S.cs = 72; S.dpr = 1;
    buildSprites();
    // menu: one star of every class, bobbing out of step
    const gems = $('menu-gems');
    gems.innerHTML = '';
    CLASSES.forEach((cls, i) => {
      const cv = document.createElement('canvas');
      cv.width = cv.height = 72;
      cv.getContext('2d').drawImage(sprites[i], 0, 0);
      cv.style.animationDelay = `${-i * 0.4}s`;
      gems.appendChild(cv);
    });
    CLASSES.forEach((cls, i) => {
      const fig = document.createElement('figure');
      const cv = document.createElement('canvas');
      cv.width = cv.height = 72;
      cv.getContext('2d').drawImage(sprites[i], 0, 0);
      fig.appendChild(cv);
      const cap = document.createElement('figcaption');
      cap.textContent = `klasa ${cls.name}`;
      fig.appendChild(cap);
      box.appendChild(fig);
    });
    S.cs = saved.cs; S.dpr = saved.dpr;
    buildSprites();
  }

  // ---------- main loop ----------
  let last = performance.now();
  function frame(now) {
    const dt = Math.min(50, now - last);
    last = now;
    S.time += dt;
    updateTweens(dt);
    updateEffects(dt);
    drawSky();
    if (S.screen === 'game') {
      runClock(dt);
      if (S.cfg.autoHint && !S.busy && !S.over && !modalOpen() && !S.hint) {
        S.idle += dt;
        if (S.idle > 7000) {
          const all = allMoves(S.grid);
          S.hint = all[Math.floor(Math.random() * all.length)] || null;
        }
      }
      render();
    }
    requestAnimationFrame(frame);
  }

  // debug hook for automated tests (harmless in production)
  window.__starsDebug = () => ({ hint: S.hint, score: S.score, moves: S.moves, level: S.level, busy: S.busy, over: S.over,
    timeLeft: S.timeLeft, infinity: S.infinity, spin: S.spin, campaign: S.campaign,
    comet: S.comet, cb: S.cb, cur: S.cur, next: S.next, shots: S.shots, par: S.par, sinceDrop: S.sinceDrop, wave: S.wave, base: S.base, grid: S.grid, L });

  // the frame loop stops in the background: draw the pause cover now, before the app switcher takes its snapshot
  document.addEventListener('visibilitychange', () => { if (document.hidden && S.screen === 'game' && !S.comet) render(); });

  window.addEventListener('resize', layout);
  if (window.visualViewport) window.visualViewport.addEventListener('resize', layout);
  layout();
  drawMenuIcons();
  requestAnimationFrame(frame);

  if ('serviceWorker' in navigator && location.protocol === 'https:' && !window.Capacitor) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
})();
