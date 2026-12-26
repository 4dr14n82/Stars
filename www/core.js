// Stars — shared core: state, persistence, audio, tweens, sprites, effects, screens,
// the frame loop and the mode registry (mode files: board.js, comet.js, binary.js with duel.js).
(() => {
  'use strict';

  const L = window.StarsLogic;
  const { lang, tr } = window.StarsLang;
  const SIZE = L.SIZE;
  const LEVEL_COUNT = L.LEVEL_COUNT;
  const SAVE_KEY = 'stars-progress-v1';
  const CLOCK_SVG = '<svg class="clock" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="13.5" r="8"/>' +
    '<path d="M12 9.5v4l2.6 1.8M9.5 2.5h5M12 2.5v3"/></svg>';
  // Stylised spectral classes. Order matters: early levels use only the first 5,
  // so those are the most distinct colours and shapes.
  const CLASSES = [
    { name: 'G', color: '#ffe03a', light: '#fffbd0', dark: '#c79a00', shape: 'star5' },
    { name: 'M', color: '#ff3b4a', light: '#ffb0b0', dark: '#8c0820', shape: 'giant' },
    { name: 'O', color: '#5b8cff', light: '#dbe6ff', dark: '#1c39a8', shape: 'star6' },
    { name: 'K', color: '#ff7d1a', light: '#ffb878', dark: '#b04000', shape: 'sun' },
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
    daily: 0, // the day of a daily challenge (20261225), 0 in every other game
    rng: Math.random, // draws of the match-3 board; from the day in a daily challenge
    tape: null, // sounds of the move being filmed for a replay: { at, play(dur, delay) }, see startFilm in board.js
    replay: null, // while a great combo is shown again: { pace, ready, skip }, see showAgain in board.js
    spin: false, // spin rules (spin levels, endless spin): the player turns 2x2 blocks instead of swapping
    twistBlock: null, // {r, c} top-left of the block being turned, for its outline
    comet: false, // comet mode: a bubble-shooter (S.cb = board from logic.js, units = star diameters)
    cb: null,
    binary: false, // binary mode: falling pairs on a 6x12 field (S.pb = board, S.piece = active pair)
    pb: null,
    piece: null, // falling pair: { type, r, c, dir }
    pnext: 0, // class of the next pair's pivot (preview)
    pnext2: 0, // class of the next pair's child (preview)
    patk: 0, // energy meter; full = the supernowa can be fired
    pfire: false, // the player asked for the supernowa; it goes off as soon as the board is still
    plocks: 0, // pairs locked this run (drives the fall speed)
    pacc: 0, // ms accumulator for the fall step
    cometEndless: false, // comet without levels: new rows come in at the top, S.rowsAdded of them so far
    rowsAdded: 0,
    cur: null, // star in the launcher: its class, or a bonus (L.PULSAR, L.HOLE) in the endless game ...
    next: null, // ... and the one after it
    aim: null, // aiming angle while the finger is down (radians, PI/2 = straight up)
    flying: null, // star in flight: { x, y, type }
    sinceDrop: 0, // shots since the ceiling last lowered
    shots: 0,
    par: 0, // shots for 3 stars
    ceilY: 0, // drawn ceiling (rows), follows S.cb.top
    wave: 0,
    runBest: 0, // the endless record before this run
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
    try { p = JSON.parse(localStorage.getItem(SAVE_KEY)); } catch { /* ignore */ }
    if (!p || !p.unlocked) p = {};
    // infinity / spin: best score and furthest wave in that endless mode (may come from different runs).
    // Older saves: the main map's fields sit at the top level; `twist` was the endless spin record.
    p = { ...freshMap(), sound: true, blur: true, infinity: { best: 0, wave: 0 }, ...p };
    if (!p.spin) p.spin = p.twist || { best: 0, wave: 0 };
    delete p.twist;
    if (!p.spinLevels) p.spinLevels = freshMap();
    if (!p.cometLevels) p.cometLevels = freshMap();
    if (!p.daily) p.daily = { day: 0, best: 0, wave: 0, top: 0 }; // daily challenge, see dailyResult in logic.js
    if (!p.cometEndless) p.cometEndless = { best: 0, row: 0 }; // best score and most rows survived
    if (!p.binary) p.binary = p.puyo || { best: 0 }; // endless Binary record; older saves used another key
    delete p.puyo;
    if (!p.duel) p.duel = { won: {}, lost: {} }; // Binary against the computer: results per level
    // a won last level of a shorter, older map unlocks the first new level (60 -> 61)
    for (const [m, count] of [[p, LEVEL_COUNT], [p.spinLevels, L.SPIN_LEVEL_COUNT], [p.cometLevels, L.COMET_LEVEL_COUNT]]) {
      if (m.unlocked < count && m.stars[m.unlocked]) m.unlocked++;
    }
    return p;
  }
  const progress = loadProgress();
  function saveProgress() {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(progress)); } catch { /* ignore */ }
  }

  // ---------- sound (WebAudio, generated) ----------
  let audio = null;
  function ac() {
    if (!progress.sound || (S.replay && S.replay.skip)) return null;
    if (!audio) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      audio = new AC();
    }
    if (audio.state === 'suspended') audio.resume();
    return audio;
  }
  // back: the sound played from its end, for the rewind before a replay
  function tone(freq, dur, type = 'sine', vol = 0.15, slideTo = null, delay = 0, back = false) {
    if (S.tape) S.tape.push({ at: S.time + delay * 1000, dur, play: (d, wait) => tone(freq, d, type, vol, slideTo, wait, true) });
    const a = ac();
    if (!a) return;
    const t0 = a.currentTime + delay;
    const o = a.createOscillator();
    const g = a.createGain();
    o.type = type;
    o.frequency.setValueAtTime(back && slideTo ? slideTo : freq, t0);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(back ? freq : slideTo, t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + (back ? dur - 0.012 : 0.012));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g).connect(a.destination);
    o.start(t0);
    o.stop(t0 + dur + 0.02);
  }
  function noise(dur, vol = 0.25, delay = 0, back = false) {
    if (S.tape) S.tape.push({ at: S.time + delay * 1000, dur, play: (d, wait) => noise(d, vol, wait, true) });
    const a = ac();
    if (!a) return;
    const buf = a.createBuffer(1, Math.floor(a.sampleRate * dur), a.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(back ? i / d.length : 1 - i / d.length, 2);
    const src = a.createBufferSource();
    const f = a.createBiquadFilter();
    const g = a.createGain();
    f.type = 'lowpass';
    f.frequency.value = 900;
    g.gain.value = vol;
    src.buffer = buf;
    src.connect(f).connect(g).connect(a.destination);
    src.start(a.currentTime + delay);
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
    if (progress.sound && !S.replay && navigator.vibrate) navigator.vibrate(ms);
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

  // Soft glow around whatever is drawn next; does nothing when the player turned the blur off.
  function glow(c, color, blur) {
    if (!progress.blur) return;
    c.shadowColor = color;
    c.shadowBlur = blur;
  }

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

    glow(c, cls.color, size * 0.16);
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
    if (Stars.board3d && Stars.board3d.special(c, gem, cx, cy, cs * scale, t)) return;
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
      glow(c, '#ffb050', cs * 0.25);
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
      // without the blur: an even disc with a sharp edge, so the star still stands out
      c.fillStyle = progress.blur ? hg : hexA(cls.color, 0.35);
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
    if (Stars.board3d && Stars.board3d.dwarf(c, cx, cy, size, hp)) return;
    const R = size * 0.36;
    c.save();
    c.translate(cx, cy);
    if (progress.blur) {
      const halo = c.createRadialGradient(0, 0, R * 0.8, 0, 0, R * 1.35);
      halo.addColorStop(0, 'rgba(255,80,60,0.28)');
      halo.addColorStop(1, 'rgba(255,80,60,0)');
      c.fillStyle = halo;
      c.beginPath(); c.arc(0, 0, R * 1.35, 0, Math.PI * 2); c.fill();
    }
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
      glow(c, '#ff6a2a', size * 0.12);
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
    if (Stars.board3d && Stars.board3d.planet(c, cx, cy, size, look)) return;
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
    if (Stars.board3d && Stars.board3d.star(c, type, cx, cy, size)) return;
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
    if (Stars.board3d && Stars.board3d.live) return; // WebGL draws them over the finished board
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
  }
  // Combo texts lie on their own layer above the whole game screen, so the edge of the board does not cut them
  // and the score bar does not cover them. The layer is hidden while there is nothing to show.
  const popupCanvas = $('popups');
  function drawPopups() {
    popupCanvas.hidden = !popups.length;
    if (!popups.length) return;
    const cs = S.cs;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const c = popupCanvas.getContext('2d');
    const w = Math.round(vw * S.dpr);
    const h = Math.round(vh * S.dpr);
    if (popupCanvas.width !== w || popupCanvas.height !== h) { popupCanvas.width = w; popupCanvas.height = h; }
    c.setTransform(S.dpr, 0, 0, S.dpr, 0, 0);
    c.clearRect(0, 0, vw, vh);
    const at = boardCanvas.getBoundingClientRect();
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.lineJoin = 'round';
    for (const p of popups) {
      const t = p.life / p.max;
      const sc = t < 0.15 ? ease.outBack(t / 0.15) : 1;
      if (sc <= 0) continue;
      c.globalAlpha = t < 0.7 ? 1 : 1 - (t - 0.7) / 0.3;
      c.font = `900 ${Math.round(cs * p.size * sc)}px system-ui, sans-serif`;
      const half = Math.min(vw / 2, c.measureText(p.text).width / 2 + cs * 0.1); // the whole text stays on the screen
      const x = Math.max(half, Math.min(vw - half, at.left + boardCanvas.clientLeft + p.x));
      const y = Math.max(cs * p.size, at.top + boardCanvas.clientTop + p.y - t * cs * 0.8);
      c.lineWidth = cs * 0.08;
      c.strokeStyle = 'rgba(5,8,22,0.85)';
      c.strokeText(p.text, x, y);
      c.fillStyle = p.color;
      c.fillText(p.text, x, y);
    }
  }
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
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)'); // the system setting: nothing moves in the menu
  // Menu: the stars of all classes on a tilted ring around the logo. The far half is smaller, dimmer and behind the letters.
  function moveOrbit() {
    const gems = $('menu-gems').children;
    const rx = Math.min(window.innerWidth * 0.41, 210);
    const ry = rx * 0.34;
    const turn = calm.matches ? 0.4 : S.time / 2600;
    for (let i = 0; i < gems.length; i++) {
      const a = turn + (i / gems.length) * Math.PI * 2;
      const depth = Math.sin(a); // -1 far, 1 near
      const x = Math.cos(a) * rx;
      const y = depth * ry - Math.cos(a) * ry * 0.35;
      const st = gems[i].style;
      st.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) scale(${(0.78 + depth * 0.32).toFixed(3)})`;
      st.opacity = (0.72 + depth * 0.28).toFixed(2);
      st.zIndex = depth > 0 ? 20 : 1;
    }
  }
  // Menu: the sky flies towards the player. Every star keeps its direction and comes closer until it leaves the screen.
  function drawFlight(c, w, h) {
    c.fillStyle = '#fff';
    skyStars.forEach((s, i) => {
      const z = 1 - ((s.tw / (Math.PI * 2) + S.time / 26000) % 1) * 0.92; // 1 far, 0.08 near
      const x = w / 2 + (s.x - w / 2) * 0.55 / z;
      const y = h * 0.4 + (s.y - h * 0.4) * 0.55 / z;
      if (x < -5 || x > w + 5 || y < -5 || y > h + 5) return;
      c.globalAlpha = Math.min(1, (1 - z) * 2.2) * (i % 3 ? 0.65 : 1);
      c.beginPath(); c.arc(x, y, Math.min(2.6, s.r * 0.5 / z + 0.2), 0, Math.PI * 2); c.fill();
    });
    c.globalAlpha = 1;
  }
  // Battery: the sky, the menu, the map and the glass around the board move slowly, so 30 pictures a second are enough
  // while nobody touches them. A touch, scrolling and a new screen bring the full rate back for a moment.
  const SKY_REST = 30; // ms, a little under two frames of a 60 Hz screen
  let skyAt = -1e9; // time of the last picture
  let livelyTo = 0;
  let skyScreen = '';
  let boardAt = -1e9; // the same for a still board
  let boardTo = 0;
  const wakeSky = (ms) => { livelyTo = Math.max(livelyTo, S.time + ms); };
  for (const type of ['pointerdown', 'pointermove', 'pointerup', 'wheel', 'scroll', 'keydown']) {
    document.addEventListener(type, (e) => { if (e.target === boardCanvas) boardTo = S.time + 700; else wakeSky(700); }, { capture: true, passive: true });
  }
  function skyRests() {
    if (Stars.starting || S.screen !== skyScreen) { skyScreen = S.screen; wakeSky(1400); } // the buttons fly in
    const covered = modalOpen() || howtoOpen();
    if ((covered || S.time >= livelyTo) && S.time - skyAt < SKY_REST) return true;
    skyAt = S.time;
    return false;
  }
  // A still board (rests() of its mode: the player is thinking) is drawn at the same rate. Anything that moves on it is a
  // tween or an effect. Modes without rests() are drawn in every frame.
  function boardRests() {
    const m = Stars.mode();
    const quiet = m && m.rests && m.rests() && S.time >= boardTo && !tweens.length && !particles.length && !rings.length && !beams.length && !popups.length;
    if (quiet && S.time - boardAt < SKY_REST) return true;
    boardAt = S.time;
    return false;
  }
  function drawSky() {
    if (skyRests()) return; // the canvas keeps the last picture
    if (Stars.menu3d && Stars.menu3d.frame(calm.matches)) return; // WebGL drew the sky and the menu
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
    if (S.screen === 'menu') {
      moveOrbit();
      if (!calm.matches) { drawFlight(c, w, h); return; }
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
    // the active mode decides the field height (comet's field is taller than wide)
    const m = Stars.mode();
    const rows = m && m.rows ? m.rows() : SIZE;
    const cs = Math.max(24, Math.floor(Math.min((vw - 16) / SIZE, (vh - used) / rows, 620 / SIZE)));
    S.dpr = Stars.gl ? Stars.gl.quality.board() : Math.min(window.devicePixelRatio || 1, 3);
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
    skyAt = boardAt = -1e9; // a resized canvas is empty: draw it in the next frame
  }
  // ---------- level maps ----------
  const CAMPAIGNS = {
    stars: { count: LEVEL_COUNT, config: L.levelConfig, spin: false, mode: 'board', title: tr('Poziomy', 'Levels'), data: () => progress },
    spin: { count: L.SPIN_LEVEL_COUNT, config: L.spinLevelConfig, spin: true, mode: 'board', title: '⟳ Spin', data: () => progress.spinLevels },
    comet: { count: L.COMET_LEVEL_COUNT, config: L.cometLevelConfig, comet: true, mode: 'comet', title: '☄ Comet', data: () => progress.cometLevels },
  };
  const camp = () => CAMPAIGNS[S.campaign];
  // Levels 100+ come in chapters of 10 with one theme; the map shows a heading above each.
  const CHAPTER_NAMES = {
    planets: tr('planety', 'planets'), dwarfs: tr('czarne karły', 'black dwarfs'),
    score: tr('bez przeszkód, wysoki cel', 'no obstacles, high target'), mixed: tr('planety i karły', 'planets and dwarfs'),
  };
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
    $('btn-comet-endless').hidden = S.campaign !== 'comet';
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
  // The window before a game, the same layout in every mode: the goal in big numbers, a few short rules,
  // the rest folded under "Details", the record.
  // goals: [{ n, label, icon }] (icon: 'dwarf' or 'planet'); rules, more: lists of HTML lines.
  function intro(title, { goals = [], note = '', rules = [], more = [], record = '' }, buttons) {
    const list = (lines) => `<ul>${lines.map((t) => `<li>${t}</li>`).join('')}</ul>`;
    modal(title, '<div class="intro">' +
      (goals.length ? `<div class="intro-goals">${goals.map((g) => '<div class="intro-goal">' +
        `<b>${g.icon ? `<canvas width="72" height="72" data-kind="${g.icon}"></canvas>` : ''}${g.n}</b><span>${g.label}</span></div>`).join('')}</div>` : '') +
      (note ? `<p class="intro-note">${note}</p>` : '') +
      (rules.length ? list(rules) : '') +
      (more.length ? `<details><summary>${tr('Szczegóły', 'Details')}</summary>${list(more)}</details>` : '') +
      (record ? `<p class="intro-record">${record}</p>` : '') + '</div>', buttons);
    for (const cv of $('modal-body').querySelectorAll('canvas')) {
      const c = cv.getContext('2d');
      if (cv.dataset.kind === 'planet') drawPlanet(c, 36, 36, 80, 1);
      else drawDwarf(c, 36, 36, 80, L.DWARF_HP);
    }
    $('modal-body').scrollTop = 0;
  }
  // The word after a number: three Polish forms, then two English ones.
  // plural(3, 'ruch', 'ruchy', 'ruchów', 'move', 'moves') -> 'ruchy' or 'moves'
  function plural(n, one, few, many, enOne, enMany) {
    if (lang === 'en') return n === 1 ? enOne : enMany;
    if (n === 1) return one;
    const d = n % 10;
    return d >= 2 && d <= 4 && (n % 100 < 12 || n % 100 > 14) ? few : many;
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
  const today = () => new Date().toLocaleDateString(tr('pl-PL', 'en-GB'), { day: 'numeric', month: 'long' });
  // Second line of the menu's mode buttons and of the endless spin button on the spin map.
  function syncMenuRecords() {
    const nb = (s) => s.replace(/ /g, '\u00a0'); // a narrow tile breaks the line only between the parts
    const play = $('play-progress');
    const mainStars = starsOf(progress);
    play.hidden = !mainStars;
    play.textContent = tr(`Poziom ${progress.unlocked} · ★ ${mainStars} / ${LEVEL_COUNT * 3}`, `Level ${progress.unlocked} · ★ ${mainStars} / ${LEVEL_COUNT * 3}`);
    const recText = (rec) => `${nb(tr(`Rekord ${rec.best} pkt`, `Record ${rec.best} pts`))} · ${nb(tr(`fala ${rec.wave}`, `wave ${rec.wave}`))}`;
    const inf = $('infinity-record');
    inf.hidden = !progress.infinity.best;
    inf.textContent = recText(progress.infinity);
    const { daily } = progress;
    $('daily-record').textContent = [today(), daily.best && daily.day === L.dailyDay(new Date()) ? tr(`${daily.best} pkt`, `${daily.best} pts`) : ''].filter(Boolean).map(nb).join(' · ');
    const spinStars = starsOf(progress.spinLevels);
    const spin = $('spin-record');
    spin.hidden = !spinStars && !progress.spin.best;
    spin.textContent = [spinStars ? `★ ${spinStars} / ${L.SPIN_LEVEL_COUNT * 3}` : '', progress.spin.best ? tr(`rekord ${progress.spin.best} pkt`, `record ${progress.spin.best} pts`) : '']
      .filter(Boolean).map(nb).join(' · ');
    const cometStars = starsOf(progress.cometLevels);
    const comet = $('comet-record');
    const cometBest = progress.cometEndless.best;
    comet.hidden = !cometStars && !cometBest;
    comet.textContent = [cometStars ? `★ ${cometStars} / ${L.COMET_LEVEL_COUNT * 3}` : '', cometBest ? tr(`rekord ${cometBest} pkt`, `record ${cometBest} pts`) : '']
      .filter(Boolean).map(nb).join(' · ');
    $('comet-endless-record').hidden = !cometBest;
    $('comet-endless-record').textContent = tr(`Rekord ${cometBest} pkt · rzędy ${progress.cometEndless.row}`, `Record ${cometBest} pts · rows ${progress.cometEndless.row}`);
    const binary = $('binary-record');
    const duels = Object.values(progress.duel.won).reduce((a, n) => a + n, 0);
    binary.hidden = !progress.binary.best && !duels;
    binary.textContent = [progress.binary.best ? tr(`Rekord ${progress.binary.best} pkt`, `Record ${progress.binary.best} pts`) : '', duels ? tr(`wygrane pojedynki: ${duels}`, `duels won: ${duels}`) : '']
      .filter(Boolean).map(nb).join(' · ');
    const endless = $('spin-endless-record');
    endless.hidden = !progress.spin.best;
    endless.textContent = recText(progress.spin);
  }
  // ---------- player name (stored on the device only) ----------
  function syncName() {
    const btn = $('btn-name');
    btn.hidden = progress.name === undefined;
    btn.textContent = progress.name ? tr(`Cześć, ${progress.name}! ✎`, `Hi, ${progress.name}! ✎`) : tr('Podaj swoje imię ✎', 'Enter your name ✎');
  }
  function askName(then) {
    modal(progress.name ? tr('Zmień imię', 'Change your name') : tr('Jak masz na imię?', 'What is your name?'),
      `<input id="name-input" class="name-input" type="text" maxlength="${L.NAME_MAX}" autocomplete="nickname"
        enterkeyhint="done" placeholder="${tr('Twoje imię', 'Your name')}" value="${escapeHtml(progress.name || '')}">`,
      [
        { label: progress.name === undefined ? tr('Pomiń', 'Skip') : tr('Anuluj', 'Cancel'), cls: 'ghost', onClick: () => {
          if (progress.name === undefined) { progress.name = ''; saveProgress(); syncName(); }
          if (then) then();
        } },
        { label: 'OK', cls: 'primary', onClick: () => {
          progress.name = L.cleanName($('name-input').value);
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
  // ---------- moving the save (a code made and read by logic.js) ----------
  const allStars = (p) => [p, p.spinLevels, p.cometLevels].reduce((sum, m) => sum + Object.values(m.stars).reduce((a, n) => a + n, 0), 0);
  function openSave() {
    modal(tr('Zapis gry', 'Saved game'), tr('Kod przenosi cały postęp na inny telefon albo do innej wersji gry. Skopiuj go tutaj i wczytaj tam.',
      'The code moves all your progress to another phone or another version of the game. Copy it here and load it there.'), [
      { label: tr('Skopiuj kod', 'Copy code'), cls: 'primary', onClick: copySave },
      { label: tr('Wczytaj kod', 'Load code'), cls: 'ghost', onClick: () => askSave() },
      { label: tr('Zamknij', 'Close'), cls: 'ghost' },
    ]);
  }
  async function copySave() {
    const code = L.packSave(progress);
    let copied = true;
    try { await navigator.clipboard.writeText(code); } catch { copied = false; }
    modal(copied ? tr('Kod skopiowany', 'Code copied') : tr('Skopiuj ten kod', 'Copy this code'),
      (copied
        ? tr('Wklej go w wiadomości do siebie albo od razu w drugiej grze.', 'Paste it in a message to yourself or straight into the other game.')
        : tr('Przytrzymaj tekst i wybierz „Kopiuj”.', 'Hold the text and choose “Copy”.')) +
      `<textarea id="save-code" class="name-input save-code" readonly>${code}</textarea>`, [{ label: 'OK', cls: 'primary' }]);
    if (!copied) $('save-code').select();
  }
  function askSave(note = tr('Wklej kod z drugiej gry.', 'Paste the code from the other game.')) {
    modal(tr('Wczytaj kod', 'Load code'), `${note}<textarea id="save-code" class="name-input save-code" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="STARS1…"></textarea>`, [
      { label: tr('Anuluj', 'Cancel'), cls: 'ghost' },
      { label: tr('Dalej', 'Next'), cls: 'primary', onClick: () => {
        const save = L.unpackSave($('save-code').value);
        if (!save) { 
          askSave(tr('<b>Ten kod jest niepełny albo uszkodzony.</b> Skopiuj go jeszcze raz w całości.',
            '<b>This code is incomplete or damaged.</b> Copy the whole code again.'));
          return; }
        const line = (p) => tr(`poziom <b>${p.unlocked}</b>, gwiazdki <b>${allStars(p)}</b>`, `level <b>${p.unlocked}</b>, stars <b>${allStars(p)}</b>`);
        modal(tr('Zastąpić zapis?', 'Replace the saved game?'), `${tr('Teraz', 'Now')}: ${line(progress)}<br>${tr('Z kodu', 'From the code')}: ${line(save)}<br><br>` +
          tr('Obecny postęp i rekordy na tym urządzeniu znikną.', 'The current progress and records on this device will be lost.'), [
          { label: tr('Anuluj', 'Cancel'), cls: 'ghost' },
          { label: tr('Zastąp', 'Replace'), cls: 'primary', onClick: () => {
            const { sound, blur, webgl, replay, lang: own } = progress; // settings of this device stay
            for (const k of Object.keys(progress)) delete progress[k];
            Object.assign(progress, save, { sound, blur, webgl, replay, lang: own });
            saveProgress();
            location.reload();
          } },
        ]);
      } },
    ]);
  }
  $('btn-save').addEventListener('click', () => { sfx.select(); showHowto(false); openSave(); });
  // ---------- buttons ----------
  $('btn-play').addEventListener('click', () => {
    ac(); sfx.select();
    if (progress.name === undefined) askName(() => openMap('stars'));
    else openMap('stars');
  });
  $('btn-map-back').addEventListener('click', () => show('menu'));
  $('btn-infinity').addEventListener('click', () => {
    ac(); sfx.select();
    if (progress.name === undefined) askName(Stars.modes.board.openInfinity);
    else Stars.modes.board.openInfinity();
  });
  $('btn-daily').addEventListener('click', () => {
    ac(); sfx.select();
    if (progress.name === undefined) askName(Stars.modes.board.openDaily);
    else Stars.modes.board.openDaily();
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
  $('btn-binary').addEventListener('click', () => {
    ac(); sfx.select();
    if (progress.name === undefined) askName(Stars.modes.binary.openBinary);
    else Stars.modes.binary.openBinary();
  });
  $('btn-spin-endless').addEventListener('click', () => { sfx.select(); Stars.modes.board.openSpinEndless(); });
  $('btn-comet-endless').addEventListener('click', () => { sfx.select(); Stars.modes.comet.openEndless(); });
  syncMenuRecords();
  $('btn-howto').addEventListener('click', () => { sfx.select(); showHowto(true); });
  $('btn-howto-close').addEventListener('click', () => showHowto(false));
  $('howto').addEventListener('click', (e) => { if (e.target.id === 'howto') showHowto(false); });
  const onOff = (on) => (on ? tr('wł.', 'on') : tr('wył.', 'off'));
  // sound on / off: the same setting from the game footer and from the menu
  function syncSoundBtn() {
    for (const id of ['btn-sound', 'btn-menu-sound']) $(id).textContent = `${tr('Dźwięk', 'Sound')}: ${onOff(progress.sound)}`;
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
  // blur on / off: glows around stars and buttons (canvas: glow(), page: body.no-blur in style.css)
  function syncBlur() {
    document.body.classList.toggle('no-blur', !progress.blur);
    $('btn-blur').textContent = `${tr('Rozmycie', 'Glow')}: ${onOff(progress.blur)}`;
  }
  $('btn-blur').addEventListener('click', () => {
    progress.blur = !progress.blur;
    saveProgress();
    syncBlur();
    sfx.select();
    drawMenuIcons(); // the star sprites have the glow baked in: draw them again
  });
  syncBlur();
  // the other language; the page opens again, because every text is chosen once, at the start
  $('btn-lang').textContent = tr('EN', 'PL');
  $('btn-lang').setAttribute('aria-label', tr('English', 'Polski'));
  $('btn-lang').addEventListener('click', () => {
    progress.lang = tr('en', 'pl');
    saveProgress();
    location.reload();
  });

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
      if (S.cs !== cv.width || S.dpr !== 1) { S.cs = cv.width; S.dpr = 1; buildSprites(); }
      const kind = cv.dataset.icon;
      if (kind === 'star') { drawSprite(c2, +cv.dataset.type, cv.width / 2, cv.width / 2, cv.width); continue; }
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
    S.cs = 72; S.dpr = 2;
    buildSprites();
    // menu: one star of every class, circling the logo (moveOrbit)
    const gems = $('menu-gems');
    gems.innerHTML = '';
    CLASSES.forEach((cls, i) => {
      const cv = document.createElement('canvas');
      cv.width = cv.height = 144;
      cv.getContext('2d').drawImage(sprites[i], 0, 0, 144, 144);
      gems.appendChild(cv);
    });
    CLASSES.forEach((cls, i) => {
      const fig = document.createElement('figure');
      const cv = document.createElement('canvas');
      cv.width = cv.height = 72;
      drawSprite(cv.getContext('2d'), i, 36, 36, 72);
      fig.appendChild(cv);
      const cap = document.createElement('figcaption');
      cap.textContent = tr(`klasa ${cls.name}`, `class ${cls.name}`);
      fig.appendChild(cap);
      box.appendChild(fig);
    });
    S.cs = saved.cs; S.dpr = saved.dpr;
    buildSprites();
  }
  // ---------- main loop ----------
  let drawn = 0;
  let fontReady = !document.fonts;
  let last = performance.now();
  function frame(now) {
    requestAnimationFrame(frame); // first, so an error in one frame does not stop the game
    const dt = Math.min(50, now - last);
    last = now;
    S.time += dt;
    if (Stars.gl) Stars.gl.quality.tick(now);
    const pace = !S.replay ? 1 : S.replay.skip ? 40 : S.replay.pace;
    updateTweens(dt * pace);
    updateEffects(dt * pace);
    drawSky();
    if (Stars.modal3d) Stars.modal3d.frame(calm.matches);
    // from the second frame on: the slow first one (shaders) is over and the logo has its font
    if (Stars.starting && fontReady && ++drawn > 1) { Stars.starting = false; document.documentElement.classList.remove('starting'); }
    if (S.screen === 'game') {
      const m = Stars.mode();
      if (m && m.frame) m.frame(dt);
      if (!boardRests()) render();
    }
  }

  // debug hook for automated tests (harmless in production)
  window.__starsDebug = () => ({ hint: S.hint, score: S.score, moves: S.moves, level: S.level, busy: S.busy, over: S.over,
    timeLeft: S.timeLeft, infinity: S.infinity, daily: S.daily, spin: S.spin, campaign: S.campaign,
    comet: S.comet, cb: S.cb, cur: S.cur, next: S.next, shots: S.shots, par: S.par, sinceDrop: S.sinceDrop, cometEndless: S.cometEndless, rowsAdded: S.rowsAdded, wave: S.wave, base: S.base, grid: S.grid,
    binary: S.binary, pb: S.pb || null, piece: S.piece, pnext: S.pnext, pnext2: S.pnext2, patk: S.patk, plocks: S.plocks, active: Stars.active, modes: Object.keys(Stars.modes), L });

  // the frame loop stops in the background: draw the pause cover now, before the app switcher takes its snapshot, and
  // save the record of an endless game, because the system may close the app
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && S.screen === 'menu') syncMenuRecords(); // it may be another day
    if (!document.hidden || S.screen !== 'game') return;
    const m = Stars.mode();
    if (m && m.keep) m.keep();
    render();
  });

  // ---------- mode registry ----------
  // Each mode file (board.js, comet.js, binary.js) registers itself in Stars.modes:
  // { render, hud, down, move, up, cancel, frame, back, keep, rests, rows, openLevel, startLevel, ... }.
  // Core dispatches rendering, input, HUD and per-frame work to Stars.mode() —
  // the mode set by the last start* call (Stars.setMode).

  function clearEffects() {
    particles.length = rings.length = beams.length = popups.length = 0;
  }

  function render() {
    const m = Stars.mode();
    if (!m || !m.render) return;
    if (Stars.board3d) Stars.board3d.begin(calm.matches);
    m.render();
    if (Stars.board3d) Stars.board3d.end(calm.matches);
    drawPopups();
  }

  function updateHUD() {
    const m = Stars.mode();
    if (m && m.hud) m.hud();
  }

  // Map buttons call this; the campaign's mode (board / comet) fills in the details.
  function openLevel(n) {
    const c = camp();
    const m = Stars.modes[c.mode] || Stars.modes.board;
    if (m.openLevel) m.openLevel(n);
  }

  // Campaign-exit confirmation, shared by every mode without its own back flow.
  function confirmExit() {
    modal(tr('Wyjść z poziomu?', 'Leave the level?'), tr('Postęp na tym poziomie zostanie utracony.', 'Your progress on this level will be lost.'), [
      { label: tr('Zostań', 'Stay'), cls: 'ghost' },
      { label: tr('Wyjdź', 'Leave'), cls: 'primary', onClick: () => show('map') },
    ]);
  }

  function skipReplay() { if (S.replay.ready) S.replay.skip = true; }

  // ---------- board input (dispatched to the active mode) ----------
  boardCanvas.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    ac(); // unlock audio on first touch
    if (S.replay) { skipReplay(); return; }
    if (S.busy || S.over || modalOpen()) return;
    const m = Stars.mode();
    if (m && m.down) m.down(e);
  });
  boardCanvas.addEventListener('pointermove', (e) => {
    const m = Stars.mode();
    if (m && m.move) m.move(e);
  });
  boardCanvas.addEventListener('pointerup', (e) => {
    const m = Stars.mode();
    if (m && m.up) m.up(e);
  });
  boardCanvas.addEventListener('pointercancel', () => {
    const m = Stars.mode();
    if (m && m.cancel) m.cancel();
  });
  $('btn-game-back').addEventListener('click', () => {
    if (S.replay) skipReplay();
    if (S.busy) return; // also between the last move and the result window
    const m = Stars.mode();
    if (m && m.back) m.back();
    else confirmExit();
  });

  // ---------- shared namespace for the mode files ----------
  const Stars = window.Stars = {
    L, lang, tr, onOff, SIZE, LEVEL_COUNT, SAVE_KEY, CLASSES, CHAPTER_NAMES, CLOCK_SVG,
    $, boardCanvas, ctx, sky,
    S,
    progress, saveProgress,
    ac, tone, noise, sfx, vibrate,
    ease, tween, updateTweens, wait,
    glow, drawStarShape, buildSprites, drawSprite, drawSpecial, drawDwarf, drawPlanet, hexA,
    DWARF_COLOR, PLANET_PALETTES, obstacleColor,
    particles, rings, beams, popups, spawnParticles, popup, updateEffects, drawEffects, clearEffects,
    modal, intro, plural, hideModal, modalOpen, escapeHtml, howtoOpen, showHowto,
    show, renderMap, openMap, camp, CAMPAIGNS, starsOf, syncMenuRecords, today,
    layout, render, drawMenuIcons, updateHUD, openLevel, confirmExit,
    modes: {},
    active: 'board',
    setMode(name) { Stars.active = name; $('btn-nova').hidden = name !== 'binary'; },
    mode() { return Stars.modes[Stars.active] || null; },
  };

  // ---------- boot ----------
  Stars.starting = true; // the page is hidden (class "starting" in index.html) until frame() has drawn it
  if (document.fonts) {
    const ready = () => { fontReady = true; };
    document.fonts.load("40px 'Titan One'").then(ready, ready);
    setTimeout(ready, 1000);
  }
  window.addEventListener('resize', layout);
  if (window.visualViewport) window.visualViewport.addEventListener('resize', layout);
  layout();
  drawMenuIcons();
  requestAnimationFrame(frame);

  if ('serviceWorker' in navigator && location.protocol === 'https:' && !window.Capacitor) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
})();
