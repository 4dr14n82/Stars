// Stars — Binary duel: the computer's side. Keeps the opponent (L.duelOpponent in logic.js), the dwarfs
// on their way to either side and draws the panel right of the player's field. binary.js runs the player.
// Depends on core.js (window.Stars); loaded before binary.js.
(() => {
  'use strict';

  const Stars = window.Stars;
  const { L, tr, SIZE, CLASSES, ctx, S, sfx, tone, noise, vibrate, drawSprite, drawDwarf, hexA } = Stars;

  const NAMES = { easy: tr('Łatwy', 'Easy'), normal: tr('Średni', 'Medium'), hard: tr('Trudny', 'Hard') };
  // panel layout in cells of the main board: the small board sits under the next pair
  const PANEL = L.BINARY_W;
  const K = 0.3; // size of a small cell
  const MX = PANEL + (SIZE - PANEL - K * L.BINARY_W) / 2;
  const MY = 5.75;
  const SHOT_MS = 480;

  const duel = {
    NAMES,
    on: false,
    name: '',
    foe: null,
    pending: 0, // dwarfs waiting to fall on the player
    shots: [],
    hit: -1e9, // when the last attack reached the computer
  };

  duel.start = (name, onWin) => {
    const pairs = [];
    // both sides get the same pairs in the same order
    duel.pair = (i) => {
      while (pairs.length <= i) pairs.push(L.binaryPair(Math.random, 4));
      return pairs[i];
    };
    duel.on = true;
    duel.name = name;
    duel.pending = 0;
    duel.shots = [];
    duel.hit = -1e9;
    duel.foe = L.duelOpponent({
      level: L.DUEL_LEVELS[name],
      rng: Math.random,
      pair: duel.pair,
      onAttack: (n) => {
        duel.pending += n;
        shoot(n, false);
        sfx.crack();
      },
      onNova: () => { tone(150, 0.5, 'sawtooth', 0.06, 40); noise(0.4, 0.12); },
      onLose: onWin,
    });
  };
  duel.stop = () => { duel.on = false; duel.foe = null; duel.shots = []; };
  duel.frame = (dt) => { if (duel.on) duel.foe.step(dt); };

  // The player's clears: cancel what is coming first, the rest goes to the computer.
  duel.attack = (n) => {
    if (!duel.on || S.over) return;
    const res = L.duelOffset(duel.pending, Math.floor(n * L.duelHeat(S.plocks)));
    duel.pending = res.pending;
    if (!res.send) return;
    duel.foe.pending += res.send;
    duel.hit = S.time + SHOT_MS;
    shoot(res.send, true);
    sfx.shoot();
    vibrate(25);
  };
  // Dwarfs that land on the player now.
  duel.take = () => {
    const n = duel.on ? Math.min(L.DUEL_DROP, duel.pending) : 0;
    duel.pending -= n;
    return n;
  };

  function shoot(n, toFoe) {
    const me = { x: L.BINARY_W / 2, y: L.BINARY_H * 0.45 };
    const foe = { x: MX + K * L.BINARY_W / 2, y: MY + K * L.BINARY_H / 2 };
    duel.shots.push({ n, a: toFoe ? foe : me, from: toFoe ? me : foe, t0: S.time, color: toFoe ? '#5fe0ff' : '#ff6b5e' });
  }

  function text(str, x, y, size, color) {
    ctx.fillStyle = color;
    ctx.font = `800 ${Math.round(S.cs * size)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(str, x * S.cs, y * S.cs);
  }
  // "dwarf ×n": how many wait above a side
  function drawWaiting(n, y, size, color) {
    const beat = n >= 6 ? 1 + 0.08 * Math.sin(S.time / 110) : 1;
    drawDwarf(ctx, (PANEL + 0.6) * S.cs, y * S.cs, S.cs * size * beat, L.DWARF_HP);
    text(`×${n}`, PANEL + 1.3, y, size * 0.5 * beat, color);
  }

  function smallGem(g, x, y, scale) {
    if (scale <= 0) return;
    const cs = S.cs;
    const px = (MX + (x + 0.5) * K) * cs;
    const py = (MY + (y + 0.5) * K) * cs;
    if (g.obstacle) drawDwarf(ctx, px, py, cs * K * 1.15 * scale, L.DWARF_HP);
    else drawSprite(ctx, g.type, px, py, cs * K * scale);
  }

  // The pair slides over the stacks first and falls then.
  function drawFoePair(ph, p) {
    const turn = p > 0.2 ? ph.to.dir : ph.from.dir;
    const slide = Math.min(1, p / 0.45);
    const drop = Math.max(0, (p - 0.45) / 0.55) ** 2;
    const at = { ...ph.to, dir: turn, r: turn === 0 ? 1 : 0, c: ph.from.c + (ph.to.c - ph.from.c) * slide };
    at.r += (ph.to.r - at.r) * drop;
    const [a, b] = L.binaryCells(at);
    smallGem({ type: at.type }, a.c, a.r, 1);
    smallGem({ type: at.type2 }, b.c, b.r, 1);
  }

  duel.draw = () => {
    if (!duel.on) return;
    const cs = S.cs;
    const o = duel.foe;
    const ph = o.phase;
    const p = Math.min(1, Math.max(0, 1 - ph.left / ph.dur));
    const bw = K * L.BINARY_W;
    const bh = K * L.BINARY_H;

    if (duel.pending) drawWaiting(duel.pending, 4.3, 0.8, '#ff8d82');

    text(NAMES[duel.name].toUpperCase(), PANEL + 1, 5.4, 0.25, 'rgba(180,190,230,0.85)');
    const hit = Math.max(0, 1 - Math.abs(S.time - duel.hit) / 260);
    ctx.fillStyle = '#070a1e';
    ctx.fillRect(MX * cs, MY * cs, bw * cs, bh * cs);
    ctx.strokeStyle = hit ? hexA('#5fe0ff', 0.4 + 0.6 * hit) : 'rgba(140,170,255,0.35)';
    ctx.lineWidth = 1 + 2 * hit;
    ctx.strokeRect(MX * cs, MY * cs, bw * cs, bh * cs);

    ctx.save();
    ctx.beginPath();
    ctx.rect(MX * cs, MY * cs, bw * cs, bh * cs);
    ctx.clip();
    const going = ph.gems;
    for (let r = 0; r < L.BINARY_H; r++) {
      for (let c = 0; c < L.BINARY_W; c++) {
        const g = o.board[r][c];
        if (g) smallGem(g, c, r, going && going.has(g) ? (p < 0.35 ? 1 + p * 0.7 : 1.25 * (1 - (p - 0.35) / 0.65)) : 1);
      }
    }
    if (ph.kind === 'fall' && !o.dead) drawFoePair(ph, p);
    if (ph.kind === 'nova') {
      ctx.fillStyle = hexA(CLASSES[ph.type].color, 0.45 * Math.sin(p * Math.PI));
      ctx.fillRect(MX * cs, MY * cs, bw * cs, bh * cs);
    }
    if (o.dead) {
      ctx.fillStyle = 'rgba(2,3,12,0.65)';
      ctx.fillRect(MX * cs, MY * cs, bw * cs, bh * cs);
    }
    ctx.restore();

    // the computer's energy and the dwarfs waiting for it
    const by = (MY + bh + 0.12) * cs;
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillRect(MX * cs, by, bw * cs, cs * 0.12);
    ctx.fillStyle = '#ffb52e';
    ctx.fillRect(MX * cs, by, bw * cs * (o.energy / L.BINARY_ENERGY), cs * 0.12);
    if (o.pending) drawWaiting(o.pending, MY + bh + 0.75, 0.6, '#8fe6ff');
  };

  // Attacks in flight: a bright dot with the number of dwarfs, drawn over everything.
  duel.drawShots = () => {
    if (!duel.on) return;
    const cs = S.cs;
    duel.shots = duel.shots.filter((s) => S.time - s.t0 < SHOT_MS);
    for (const s of duel.shots) {
      const t = (S.time - s.t0) / SHOT_MS;
      const at = (u) => [(s.from.x + (s.a.x - s.from.x) * u) * cs, (s.from.y + (s.a.y - s.from.y) * u - Math.sin(u * Math.PI) * 1.4) * cs];
      for (let i = 5; i >= 0; i--) {
        const [x, y] = at(Math.max(0, t - i * 0.05));
        ctx.fillStyle = hexA(s.color, 0.9 - i * 0.15);
        ctx.beginPath(); ctx.arc(x, y, cs * (0.34 - i * 0.04), 0, Math.PI * 2); ctx.fill();
      }
      const [x, y] = at(t);
      text(String(s.n), x / cs, y / cs, 0.36, '#071026');
    }
  };

  Stars.duel = duel;
})();
