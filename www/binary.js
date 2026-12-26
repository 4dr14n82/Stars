// Stars — "Binary" mode: pairs of two different stars fall on a 6x12
// field; connect 4 of a class to clear them. Cascades (chains) build an energy meter; a full
// meter lets the player fire a supernowa that clears the most frequent class. Endless: score and
// record, no level map.
// In a duel (duel.js) the field moves to the left and clears send black dwarfs to the computer.
// Depends on core.js (window.Stars), duel.js and the pure binary* functions in logic.js.
(() => {
  'use strict';

  const Stars = window.Stars;
  const {
    L, tr, SIZE, CLASSES,
    $, boardCanvas, ctx, S, progress, saveProgress,
    sfx, tone, noise, vibrate,
    ease, tween, wait,
    glow, drawSprite, drawDwarf, hexA, DWARF_COLOR,
    rings, spawnParticles, popup, drawEffects, clearEffects,
    modal, intro, modalOpen, escapeHtml, show, syncMenuRecords, updateHUD, duel,
  } = Stars;

  const BINARY_TYPES = 4; // star classes in play (of the six in CLASSES)
  const BINARY_ATK_MAX = L.BINARY_ENERGY; // energy needed to fire the supernowa
  // left edge of the 6-wide field in the 8-wide canvas: centered, or 0 in a duel (the computer sits on the right)
  let OFF = (SIZE - L.BINARY_W) / 2;
  const midX = () => (OFF + L.BINARY_W / 2) * S.cs;
  // Fall step: starts slow, one notch faster per locked pair, down to 250 ms after 100 pairs.
  const fallInterval = () => Math.max(250, 850 - S.plocks * 6);

  // ---------- screen effects ----------
  // Timed against S.time, so they fade by themselves even while the game is busy.
  // Shake and flash are skipped when the system asks for reduced motion.
  const calm = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  const fx = { shake: null, flash: null, trails: [], nova: null, wave: null, nebula: null, novas: 0 };
  // supernowa: centre of the field in cells, length of the collapse and of the silence, wave delay per cell
  const NOVA_C = (L.BINARY_W - 1) / 2;
  const NOVA_R = (L.BINARY_H - 1) / 2;
  const NOVA_PULL = 700;
  const NOVA_HUSH = 170;
  const WAVE_MS = 42;
  const fade = (e) => (e ? Math.max(0, 1 - (S.time - e.t0) / e.dur) : 0); // 1 -> 0 over the effect's life
  function shake(amp, dur) { // amp in cells
    if (!calm.matches && amp >= (fx.shake ? fx.shake.amp * fade(fx.shake) : 0)) fx.shake = { amp, dur, t0: S.time };
  }
  function flash(color, alpha, dur) {
    if (!calm.matches) fx.flash = { color, alpha, dur, t0: S.time };
  }
  function resetFx() {
    fx.shake = fx.flash = fx.nova = fx.wave = fx.nebula = null;
    fx.novas = 0;
    fx.trails.length = 0;
  }

  // Light streaks left behind a hard-dropped pair.
  function drawTrails() {
    const cs = S.cs;
    fx.trails = fx.trails.filter((t) => fade(t) > 0);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const t of fx.trails) {
      const g = ctx.createLinearGradient(0, t.y0 * cs, 0, t.y1 * cs);
      g.addColorStop(0, hexA(t.color, 0));
      g.addColorStop(1, hexA(t.color, 0.6 * fade(t)));
      ctx.fillStyle = g;
      const w = cs * 0.6 * fade(t);
      ctx.fillRect(t.x * cs - w / 2, t.y0 * cs, w, (t.y1 - t.y0) * cs);
    }
    ctx.restore();
  }

  // How far the shock wave pushes a star away from the centre right now (in cells).
  function waveShift(g) {
    if (!fx.wave) return null;
    const dx = g.x - NOVA_C;
    const dy = g.y - NOVA_R;
    const d = Math.hypot(dx, dy) || 1;
    const t = (S.time - fx.wave.t0 - d * WAVE_MS) / 340;
    if (t <= 0 || t >= 1) return null;
    const push = fx.wave.amp * Math.sin(t * Math.PI) * (1 - t * 0.4);
    return { x: (dx / d) * push, y: (dy / d) * push };
  }

  // What the blast leaves behind: a fading cloud in the colour of the destroyed class,
  // or sharp drifting sparks when the player turned the blur off. Positions in cells from the centre.
  function makeNebula(color, power) {
    const spot = (far) => {
      const a = Math.random() * Math.PI * 2;
      const d = Math.sqrt(Math.random()) * far;
      return { x: Math.cos(a) * d * 0.6, y: Math.sin(a) * d };
    };
    return {
      color, power, t0: S.time, dur: 5500,
      clouds: Array.from({ length: 7 }, (_, i) => ({ ...spot(3.5), r: 1.6 + Math.random() * 1.6, warm: i % 3 === 0 })),
      sparks: Array.from({ length: Math.round(55 * power) }, (_, i) => ({ ...spot(6), size: 0.025 + Math.random() * 0.04, warm: i % 3 === 0 })),
    };
  }
  function drawNebula() {
    const n = fx.nebula;
    if (!n) return;
    const left = fade(n);
    if (!left) { fx.nebula = null; return; }
    const cs = S.cs;
    const grow = 1 + (1 - left) * 0.5;
    const at = (p) => [(NOVA_C + OFF + 0.5 + p.x * grow) * cs, (NOVA_R + 0.5 + p.y * grow) * cs];
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    if (progress.blur) {
      for (const p of n.clouds) {
        const [x, y] = at(p);
        const R = p.r * grow * cs;
        const g = ctx.createRadialGradient(x, y, 0, x, y, R);
        g.addColorStop(0, hexA(p.warm ? '#ffb070' : n.color, 0.2 * left));
        g.addColorStop(1, hexA(p.warm ? '#ffb070' : n.color, 0));
        ctx.fillStyle = g;
        ctx.fillRect(x - R, y - R, R * 2, R * 2);
      }
    } else {
      for (const p of n.sparks) {
        const [x, y] = at(p);
        ctx.fillStyle = hexA(p.warm ? '#ffe08a' : n.color, 0.75 * left);
        ctx.beginPath(); ctx.arc(x, y, p.size * cs, 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.restore();
  }

  // Collapse before the blast: a dark veil over the field, the doomed stars above it and a bright core.
  function drawNova() {
    const n = fx.nova;
    if (!n) return;
    const cs = S.cs;
    const inn = Math.min(1, (S.time - n.t0) / NOVA_PULL);
    const out = n.burst ? Math.max(0, 1 - (S.time - n.burst) / 250) : 1;
    ctx.fillStyle = `rgba(2,3,12,${0.72 * inn * out})`;
    ctx.fillRect(-cs, -cs, (SIZE + 2) * cs, (L.BINARY_H + 2) * cs);
    if (n.burst) return;
    for (const g of n.gems) drawBinaryGem(g);
    const R = cs * 0.5 * n.power * inn ** 3 * (1 + 0.08 * Math.sin(S.time / 18));
    if (R < 0.5) return;
    ctx.save();
    glow(ctx, n.color, cs * 0.6);
    ctx.fillStyle = n.color;
    ctx.beginPath(); ctx.arc((NOVA_C + OFF + 0.5) * cs, (NOVA_R + 0.5) * cs, R, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc((NOVA_C + OFF + 0.5) * cs, (NOVA_R + 0.5) * cs, R * 0.7, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  // The field's edges glow stronger as the energy meter nears the supernowa.
  function drawCharge() {
    const p = Math.min(1, S.patk / BINARY_ATK_MAX);
    if (p < 0.5) return;
    const cs = S.cs;
    const a = (p - 0.5) * (0.5 + 0.2 * Math.sin(S.time / 220));
    const H = L.BINARY_H * cs;
    if (!progress.blur) { // sharp lines instead of the soft light
      ctx.fillStyle = `rgba(255,190,90,${Math.min(1, a * 2)})`;
      ctx.fillRect(OFF * cs, 0, 2, H);
      ctx.fillRect((OFF + L.BINARY_W) * cs - 2, 0, 2, H);
      return;
    }
    for (const [x0, x1] of [[OFF, OFF + 1.2], [OFF + L.BINARY_W, OFF + L.BINARY_W - 1.2]]) {
      const g = ctx.createLinearGradient(x0 * cs, 0, x1 * cs, 0);
      g.addColorStop(0, `rgba(255,190,90,${a})`);
      g.addColorStop(1, 'rgba(255,190,90,0)');
      ctx.fillStyle = g;
      ctx.fillRect(Math.min(x0, x1) * cs, 0, 1.2 * cs, H);
    }
  }

  // ---------- rendering ----------
  function render() {
    const cs = S.cs;
    const W = SIZE * cs;
    const H = L.BINARY_H * cs;
    const ox = OFF * cs;
    ctx.setTransform(S.dpr, 0, 0, S.dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const sh = fx.shake ? fx.shake.amp * fade(fx.shake) ** 2 * cs : 0;
    if (sh) ctx.translate(Math.sin(S.time / 17) * sh, Math.cos(S.time / 13) * sh);

    // checker cells
    for (let r = 0; r < L.BINARY_H; r++) {
      for (let c = 0; c < L.BINARY_W; c++) {
        ctx.fillStyle = (r + c) % 2 ? 'rgba(120,150,255,0.07)' : 'rgba(120,150,255,0.02)';
        ctx.fillRect(ox + c * cs, r * cs, cs, cs);
      }
    }

    drawNebula();
    drawCharge();

    // danger line: the spawn zone is rows 0-1, gems reaching row 2 are close to losing
    ctx.strokeStyle = 'rgba(255,120,120,0.3)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.moveTo(ox, 2 * cs);
    ctx.lineTo(ox + L.BINARY_W * cs, 2 * cs);
    ctx.stroke();
    ctx.setLineDash([]);

    // landing preview of the active pair
    if (S.piece && !S.busy && !S.over) {
      const drop = L.binaryDrop(S.pb, S.piece);
      if (drop.r !== S.piece.r) drawPair(drop, 0.22);
    }

    // settled gems
    if (S.pb) {
      for (let r = 0; r < L.BINARY_H; r++) {
        for (let c = 0; c < L.BINARY_W; c++) {
          const g = S.pb[r][c];
          if (g && !(fx.nova && fx.nova.gems.has(g))) drawBinaryGem(g);
        }
      }
    }

    drawNova();
    drawTrails();

    // active pair
    if (S.piece) drawPair(S.piece, fx.nova ? 0.35 : 1);

    // next pair in the right margin column (two different classes)
    if (duel.on) { // the computer's panel hides whatever the field throws over its edge
      ctx.fillStyle = '#0a0f2a';
      ctx.fillRect(L.BINARY_W * cs, -cs, (SIZE - L.BINARY_W + 1) * cs, H + 2 * cs);
      duel.draw();
    }
    const nx = (duel.on ? L.BINARY_W + 1 : SIZE - 0.5) * cs;
    ctx.globalAlpha = 0.85;
    drawSprite(ctx, S.pnext, nx, cs * 1.5, cs * 0.62);
    drawSprite(ctx, S.pnext2, nx, cs * 2.5, cs * 0.62);
    ctx.globalAlpha = 1;
    ctx.fillStyle = 'rgba(180,190,230,0.6)';
    ctx.font = `700 ${Math.round(cs * 0.24)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(tr('NAST.', 'NEXT'), nx, cs * 3.4);

    drawEffects();
    duel.drawShots();

    const fl = fade(fx.flash);
    if (fl) {
      ctx.setTransform(S.dpr, 0, 0, S.dpr, 0, 0);
      ctx.fillStyle = hexA(fx.flash.color, fx.flash.alpha * fl);
      ctx.fillRect(0, 0, W, H);
    }
  }

  function drawPair(piece, alpha) {
    const cs = S.cs;
    const [pivot, child] = L.binaryCells(piece);
    ctx.globalAlpha = alpha;
    if (pivot.r >= 0) drawSprite(ctx, piece.type, (pivot.c + OFF + 0.5) * cs, (pivot.r + 0.5) * cs, cs * 0.92);
    if (child.r >= 0) drawSprite(ctx, piece.type2, (child.c + OFF + 0.5) * cs, (child.r + 0.5) * cs, cs * 0.92);
    ctx.globalAlpha = 1;
  }

  function drawBinaryGem(g) {
    if (g.a <= 0 || g.s <= 0) return;
    const cs = S.cs;
    ctx.globalAlpha = Math.max(0, Math.min(1, g.a));
    const w = waveShift(g) || { x: 0, y: 0 };
    const x = (g.x + w.x + OFF + 0.5) * cs;
    const y = (g.y + w.y + 0.5) * cs;
    if (g.obstacle) drawDwarf(ctx, x, y, cs * g.s, L.DWARF_HP);
    else drawSprite(ctx, g.type, x, y, cs * 0.92 * g.s);
    ctx.globalAlpha = 1;
  }

  // ---------- HUD ----------
  function updateBinaryHUD() {
    document.querySelector('.hud').classList.toggle('comet', duel.on); // hides the "/ ∞" target
    $('btn-hint').hidden = true;
    // leftovers of the previous mode: obstacle counters, the clock style, the red "low" number
    for (const id of ['planets', 'dwarfs']) $(`hud-goal-${id}`).hidden = true;
    $('hud-moves').parentElement.classList.remove('timer', 'low');
    $('hud-level-label').textContent = duel.on ? tr('Wygrane', 'Wins') : tr('Rekord', 'Record');
    $('hud-level').textContent = duel.on ? progress.duel.won[duel.name] || 0 : progress.binary.best;
    $('hud-score').textContent = S.score;
    $('hud-target').textContent = '∞';
    $('hud-progress').style.width = `${Math.min(100, (S.patk / BINARY_ATK_MAX) * 100)}%`;
    $('hud-total').hidden = false;
    const ready = S.patk >= BINARY_ATK_MAX && !S.over;
    $('hud-total').textContent = ready ? tr('Supernowa gotowa!', 'Supernova ready!') : tr(`Energia: ${S.patk} / ${BINARY_ATK_MAX}`, `Energy: ${S.patk} / ${BINARY_ATK_MAX}`);
    $('btn-nova').disabled = !ready;
    $('btn-nova').classList.toggle('ready', ready);
    $('hud-moves').textContent = S.plocks;
    $('hud-moves-label').textContent = tr('par', 'pairs');
  }

  // ---------- game flow ----------
  // The next pair to preview; in a duel both sides draw from one common sequence.
  function drawNext() {
    const pair = duel.on ? duel.pair(S.pidx++) : L.binaryPair(Math.random, BINARY_TYPES);
    S.pnext = pair.type;
    S.pnext2 = pair.type2;
  }

  function spawnPiece() {
    // same shape L.binarySpawn produces: pivot at (0, 2), child below it (dir 2), two classes
    S.piece = { type: S.pnext, type2: S.pnext2, r: 0, c: 2, dir: 2 };
    drawNext();
  }

  function startBinary() {
    duel.stop();
    start();
  }

  function startDuel(name) {
    duel.start(name, () => endDuel(true));
    start();
  }

  function start() {
    OFF = duel.on ? 0 : (SIZE - L.BINARY_W) / 2;
    S.pidx = 0;
    Stars.setMode('binary');
    S.binary = true;
    S.comet = false;
    S.infinity = false;
    S.spin = false;
    S.grid = null;
    S.cb = null;
    S.pb = L.binaryCreateBoard();
    S.score = 0;
    S.runBest = progress.binary.best;
    S.patk = 0;
    S.pfire = false;
    S.plocks = 0;
    S.pacc = 0;
    S.over = false;
    S.busy = false;
    S.selected = null;
    S.hint = null;
    S.pdrag = null;
    clearEffects();
    resetFx();
    drawNext();
    spawnPiece();
    show('game');
    updateHUD();
  }

  function openBinary() {
    const rec = progress.binary;
    intro('✦ Binary', {
      rules: [
        tr('Połącz <b>4 gwiazdy tej samej klasy</b>, a znikną.', 'Connect <b>4 stars of the same class</b> and they vanish.'),
        tr('Pełny pasek energii: odpal <b>supernową</b> przyciskiem pod planszą.', 'Full energy bar: fire a <b>supernova</b> with the button below the board.'),
        tr('Koniec gry, gdy gwiazdy sięgną góry.', 'The game ends when the stars reach the top.'),
        tr('<b>Stuknij</b>: obrót. <b>Przeciągnij</b> w bok: ruch, w dół: szybciej.', '<b>Tap</b>: turn. <b>Drag</b> sideways: move, down: faster.'),
      ],
      more: [
        tr('Szybki ruch w dół od razu kładzie parę.', 'A quick swipe down drops the pair at once.'),
        tr('Opadające gwiazdy tworzą łańcuchy: więcej punktów i energii.', 'Falling stars make chains: more points and energy.'),
        tr('Supernowa czyści najliczniejszą klasę na planszy.', 'A supernova clears the most common class on the board.'),
      ],
      record: rec.best ? tr(`Rekord: <b>${rec.best}</b> pkt`, `Record: <b>${rec.best}</b> pts`) : '',
    }, [
      { label: 'Menu', cls: 'ghost' },
      { label: tr('Pojedynek', 'Duel'), cls: 'ghost', onClick: openDuel },
      { label: tr('Bez końca', 'Endless'), cls: 'primary', onClick: startBinary },
    ]);
  }

  // Duel: rules and the level of the computer. The first level not beaten yet is highlighted.
  function openDuel() {
    const { won, lost } = progress.duel;
    const names = Object.keys(L.DUEL_LEVELS);
    const goal = names.find((n) => !won[n]) || names[names.length - 1];
    intro(tr('✦ Pojedynek', '✦ Duel'), {
      goals: names.map((n) => ({ n: `${won[n] || 0} : ${lost[n] || 0}`, label: duel.NAMES[n] })),
      note: tr('wygrane : przegrane', 'wins : losses'),
      rules: [
        tr('Ty i komputer dostajecie te same pary.', 'You and the computer get the same pairs.'),
        tr('Duże grupy, <b>łańcuchy</b> i <b>supernowa</b> zrzucają mu czarne karły.', 'Big groups, <b>chains</b> and a <b>supernova</b> drop black dwarfs on it.'),
        tr('Przegrywa ten, komu zabraknie miejsca u góry.', 'Whoever runs out of room at the top loses.'),
      ],
      more: [
        tr('Karzeł znika, gdy tuż obok wyczyścisz gwiazdy.', 'A dwarf vanishes when you clear stars right next to it.'),
        tr('Karły lecące na Ciebie widać obok planszy (×liczba). Spadną po parze, która niczego nie wyczyści.',
          'The dwarfs heading for you are shown beside the board (×number). They fall after a pair that clears nothing.'),
        tr('Twój atak najpierw kasuje karły lecące na Ciebie.', 'Your attack first cancels the dwarfs heading for you.'),
      ],
    },
      [
        ...names.map((n) => ({ label: duel.NAMES[n], cls: n === goal ? 'primary' : 'ghost', onClick: () => startDuel(n) })),
        { label: tr('Wróć', 'Back'), cls: 'ghost', onClick: openBinary },
      ]);
  }

  // The duel is decided: count it, let the running animations finish, then show the result.
  async function endDuel(win) {
    const foe = duel.foe;
    const name = duel.name;
    S.over = true;
    const tally = win ? progress.duel.won : progress.duel.lost;
    tally[name] = (tally[name] || 0) + 1;
    saveProgress();
    syncMenuRecords();
    updateHUD();
    if (win) { sfx.win(); vibrate([30, 60, 30]); } else sfx.lose();
    await wait(700);
    while (S.busy) await wait(50);
    if (duel.foe !== foe || S.screen !== 'game' || Stars.active !== 'binary') return; // the player has left
    const names = Object.keys(L.DUEL_LEVELS);
    const harder = win && names[names.indexOf(name) + 1];
    modal(win ? tr('Wygrana!', 'You win!') : tr('Przegrana', 'You lose'),
      (win ? tr(`Komputer (${duel.NAMES[name].toLowerCase()}) nie ma już miejsca na planszy.`, `The computer (${duel.NAMES[name].toLowerCase()}) has no room left on its board.`) : tr('Gwiazdy sięgnęły góry Twojej planszy.', 'The stars reached the top of your board.')) +
      (win && progress.name ? `<br>${tr('Brawo', 'Well done')}, <b>${escapeHtml(progress.name)}</b>!` : '') +
      `<br>${tr('Wynik', 'Score')}: <b>${S.score}</b> ${tr('pkt', 'pts')}<br><br>${duel.NAMES[name]}: <b>${progress.duel.won[name] || 0}</b> ${tr('wygr.', 'won')} · ${progress.duel.lost[name] || 0} ${tr('przegr.', 'lost')}`,
      [
        { label: 'Menu', cls: 'ghost', onClick: () => show('menu') },
        { label: tr('Rewanż', 'Rematch'), cls: harder ? 'ghost' : 'primary', onClick: () => startDuel(name) },
        ...(harder ? [{ label: duel.NAMES[harder], cls: 'primary', onClick: () => startDuel(harder) }] : []),
      ]);
  }

  // Saves the run's score if it beats the record. Returns true when the run beats the record it started with.
  function saveBinaryRecord() {
    const newRecord = S.score > S.runBest;
    progress.binary.best = Math.max(progress.binary.best, S.score);
    saveProgress();
    syncMenuRecords();
    return newRecord;
  }

  async function gameOver() {
    S.over = true;
    updateHUD();
    sfx.lose();
    const newRecord = saveBinaryRecord();
    await wait(400);
    modal(tr('Koniec gry', 'Game over'),
      `${tr('Wynik', 'Score')}: <b>${S.score}</b> ${tr('pkt', 'pts')}<br>` +
      (newRecord ? tr('<b>Nowy rekord!</b>', '<b>New record!</b>') : tr(`Rekord: <b>${progress.binary.best}</b> pkt`, `Record: <b>${progress.binary.best}</b> pts`)) +
      (progress.name ? `<br><br>${tr('Brawo', 'Well done')}, <b>${escapeHtml(progress.name)}</b>!` : ''),
      [
        { label: 'Menu', cls: 'ghost', onClick: () => show('menu') },
        { label: tr('Jeszcze raz', 'Play again'), cls: 'primary', onClick: startBinary },
      ]);
  }

  // Back button: an endless run ends in the menu, recording the score first.
  function back() {
    if (S.over) {
      if (!S.busy) show('menu'); // otherwise the result window is about to open
      return;
    }
    if (duel.on) {
      modal(tr('Przerwać pojedynek?', 'Stop the duel?'), tr('Przerwany pojedynek się nie liczy.', 'A stopped duel does not count.'), [
        { label: tr('Zostań', 'Stay'), cls: 'ghost' },
        { label: tr('Przerwij', 'Stop'), cls: 'primary', onClick: () => { S.over = true; show('menu'); } },
      ]);
      return;
    }
    modal(tr('Zakończyć grę?', 'End this game?'), tr('Wynik tej gry trafi do rekordu.', 'The score of this game will count for the record.'), [
      { label: tr('Zostań', 'Stay'), cls: 'ghost' },
      { label: tr('Zakończ', 'End game'), cls: 'primary', onClick: () => { S.over = true; saveBinaryRecord(); show('menu'); } },
    ]);
  }

  // ---------- cascades ----------
  // Clears groups step by step with animations, exactly what L.binaryResolve does at once:
  // gravity (half of a pair may hang over a gap) -> find groups (4+ connected) -> shrink and
  // clear -> gravity -> repeat. Adds combo points. Effects grow with the chain.
  async function cascade() {
    let chain = 0;
    let clearedTotal = 0;
    await fallAnims(L.binaryGravity(S.pb));
    for (;;) {
      const groups = L.binaryFindGroups(S.pb);
      if (!groups.length) break;
      chain++;
      sfx.match(chain);
      vibrate(20 + chain * 10);
      if (chain >= 2) {
        shake(Math.min(0.2, 0.05 * chain), 300);
        flash('#5fe0ff', Math.min(0.22, 0.06 * chain), 260);
      }
      const anims = [];
      const dwarfs = new Map(); // black dwarfs beside the cleared stars go too
      for (const group of groups) {
        const color = CLASSES[group.type].color;
        let cr = 0;
        let cc = 0;
        for (const { r, c } of group.cells) {
          cr += r;
          cc += c;
          const gem = S.pb[r][c];
          anims.push(tween(gem, { s: 1.25 }, 80).then(() => tween(gem, { s: 0, a: 0 }, 200, ease.inQuad)));
          const x = (c + OFF + 0.5) * S.cs;
          const y = (r + 0.5) * S.cs;
          spawnParticles(x, y, color, Math.min(16, 6 + chain * 2));
          spawnParticles(x, y, '#ffffff', 2);
        }
        for (const d of L.binaryDwarfsNear(S.pb, group.cells)) dwarfs.set(d.gem, d);
        cr /= group.cells.length;
        cc /= group.cells.length;
        const pts = group.cells.length * 10 * chain;
        S.score += pts;
        popup(`+${pts}`, (cc + OFF + 0.5) * S.cs, (cr + 0.5) * S.cs, color, 0.5);
        rings.push({ x: (cc + OFF + 0.5) * S.cs, y: (cr + 0.5) * S.cs, r0: S.cs * 0.3, r1: S.cs * (1.4 + 0.4 * Math.min(chain, 5)), life: 0, max: 420, color });
      }
      if (chain >= 2) {
        popup(tr(`Łańcuch ×${chain}!`, `Chain ×${chain}!`), midX(), L.BINARY_H * S.cs * 0.35, '#5fe0ff', 0.62);
      }
      for (const { r, c, gem } of dwarfs.values()) {
        anims.push(tween(gem, { s: 0, a: 0 }, 240, ease.inQuad));
        spawnParticles((c + OFF + 0.5) * S.cs, (r + 0.5) * S.cs, DWARF_COLOR, 8);
      }
      if (dwarfs.size) sfx.shatter();
      await Promise.all(anims);
      clearedTotal += groups.reduce((a, g) => a + g.cells.length, 0);
      L.binaryClear(S.pb, groups);
      for (const { r, c } of dwarfs.values()) S.pb[r][c] = null;
      await fallAnims(L.binaryGravity(S.pb));
      updateHUD();
    }
    if (chain) {
      duel.attack(L.binaryGarbage(chain, clearedTotal));
      const before = S.patk;
      S.patk = Math.min(BINARY_ATK_MAX, before + L.binaryAttack(chain, clearedTotal)); // a full meter waits for the player
      if (before < BINARY_ATK_MAX && S.patk >= BINARY_ATK_MAX) {
        sfx.create();
        popup(tr('Supernowa gotowa!', 'Supernova ready!'), midX(), L.BINARY_H * S.cs * 0.2, '#ffe08a', 0.5);
      }
      updateHUD();
    }
    return chain;
  }

  // Tweens every gem that gravity dropped, from its old row to its new one. Resolves when all have landed.
  function fallAnims(moves) {
    return Promise.all(moves.map((m) => {
      m.gem.y = m.fromR;
      return tween(m.gem, { y: m.toR }, 130 + (m.toR - m.fromR) * 45, ease.fall);
    }));
  }

  // Fired by the player with a full meter: clear every gem of the most frequent class, then resolve again.
  async function supernova() {
    const targets = L.binaryNovaTargets(S.pb);
    if (!targets) return; // no stars on the board: keep the energy
    S.patk = 0;
    $('btn-nova').disabled = true; // spent right away; the meter itself empties with the blast
    $('btn-nova').classList.remove('ready');
    const { type, cells, dwarfs } = targets;
    const color = CLASSES[type].color;
    const mx = midX();
    const my = L.BINARY_H * S.cs / 2;
    // every supernowa of a run is a bit stronger than the last one, up to the sixth
    const nth = ++fx.novas;
    const power = 1 + 0.12 * Math.min(nth - 1, 5);

    // collapse: the field darkens, the doomed stars are sucked into a growing core, the rumble rises
    fx.nova = { gems: new Set(cells.map((x) => x.gem)), color, power, t0: S.time, burst: 0 };
    for (let i = 0; i < 7; i++) tone(48 + i * 11, 0.17, 'sawtooth', 0.02 + i * 0.014, null, i * 0.1);
    tone(120, 0.7, 'triangle', 0.05, 520);
    vibrate([10, 90, 15, 85, 20, 80, 30, 70, 40, 60, 50, 50, 60]);
    for (let i = 0; i < 3; i++) {
      rings.push({ x: mx, y: my, r0: S.cs * (6 - i * 1.5), r1: S.cs * 0.3, life: 0, max: NOVA_PULL - i * 60, color });
    }
    await Promise.all(cells.map(({ r, c, gem }) => {
      const delay = (9 - Math.hypot(c - NOVA_C, r - NOVA_R)) * 22; // the far ones leave first, all arrive together
      const to = calm.matches ? { s: 0.2 } : { x: NOVA_C, y: NOVA_R, s: 0.3 };
      return tween(gem, to, NOVA_PULL - Math.max(0, delay), ease.inCubic, Math.max(0, delay));
    }));
    await wait(NOVA_HUSH); // a breath of silence makes the blast feel bigger

    // blast: boom with a long echo, flash, shock waves; the wave pushes the surviving stars aside
    for (const { r, c } of cells) S.pb[r][c] = null;
    for (const { r, c } of dwarfs) {
      S.pb[r][c] = null;
      spawnParticles((c + OFF + 0.5) * S.cs, (r + 0.5) * S.cs, DWARF_COLOR, 8);
    }
    duel.attack(L.binaryNovaGarbage(cells.length));
    fx.nova.burst = S.time;
    tone(95, 0.9, 'sine', 0.34, 28);
    tone(190, 0.5, 'sawtooth', 0.12, 40);
    noise(0.7, 0.4);
    noise(1.7, 0.12, 0.22);
    tone(62, 1.5, 'sine', 0.13, 30, 0.3);
    vibrate([Math.round(110 * power), 40, 60, 50, 30, 60, 15]);
    flash('#fff1c4', 0.6, 380 + 110 * power);
    shake(0.3 * power, 600 * power);
    fx.wave = calm.matches ? null : { t0: S.time, amp: 0.42 * power };
    fx.nebula = makeNebula(color, power);
    popup(nth > 1 ? tr(`SUPERNOWA ×${nth}!`, `SUPERNOVA ×${nth}!`) : tr('SUPERNOWA!', 'SUPERNOVA!'), mx, L.BINARY_H * S.cs * 0.4, '#ffe08a', nth > 1 ? 0.68 : 0.8);
    const waves = [['#ffffff', 500], ['#ffe08a', 700], [color, 900], ['#ffffff', 1100], [color, 1300]];
    waves.slice(0, 2 + Math.min(nth, 3)).forEach(([ringColor, max]) => {
      rings.push({ x: mx, y: my, r0: S.cs * 0.4, r1: L.BINARY_H * S.cs * 0.6 * power, life: 0, max, color: ringColor });
    });
    spawnParticles(mx, my, '#ffe08a', Math.round(40 * power));
    spawnParticles(mx, my, color, Math.round(30 * power));
    S.score += cells.length * 20;
    updateHUD();
    // sparks where the stars used to be, as the wave gets there
    await Promise.all(cells.map(async ({ r, c }) => {
      await wait(1 + Math.hypot(c - NOVA_C, r - NOVA_R) * WAVE_MS);
      spawnParticles((c + OFF + 0.5) * S.cs, (r + 0.5) * S.cs, color, Math.round(8 * power));
    }));
    await wait(200); // let the pushed stars swing back before they fall
    fx.nova = null;
    await fallAnims(L.binaryGravity(S.pb));
    updateHUD();
    await wait(120);
    await cascade(); // whatever the supernowa dropped can chain again
  }

  // The button (or Enter). While stars are still clearing or falling the shot waits for them,
  // and goes off before the next pair appears, so a last-moment press still saves the run.
  async function fireNova() {
    if (Stars.active !== 'binary' || S.screen !== 'game' || S.over || modalOpen() || S.patk < BINARY_ATK_MAX) return;
    S.pfire = true;
    if (S.busy) return;
    S.busy = true;
    S.pdrag = null;
    await runNova();
    S.pacc = 0;
    S.busy = false;
    updateHUD();
  }
  async function runNova() {
    while (S.pfire && S.patk >= BINARY_ATK_MAX && !S.over) {
      S.pfire = false;
      await supernova();
    }
    S.pfire = false;
  }
  $('btn-nova').addEventListener('click', (e) => {
    e.currentTarget.blur(); // otherwise space and Enter would press the button again
    fireNova();
  });

  // ---------- locking and the fall clock ----------
  async function lockPiece() {
    S.busy = true;
    S.pdrag = null;
    const piece = S.piece;
    S.piece = null;
    L.binaryLock(S.pb, piece);
    const [pivot, child] = L.binaryCells(piece);
    for (const [{ r, c }, type] of [[pivot, piece.type], [child, piece.type2]]) {
      const gem = S.pb[r][c];
      gem.x = c;
      gem.y = r;
      gem.s = 1;
      gem.a = 1;
      rings.push({
        x: (c + OFF + 0.5) * S.cs, y: (r + 0.5) * S.cs,
        r0: S.cs * 0.7, r1: S.cs * 0.2, life: 0, max: 240, color: CLASSES[type].color,
      });
    }
    sfx.stick();
    S.plocks++;
    await wait(130);
    const novas = fx.novas;
    const chain = await cascade();
    await runNova();
    if (!chain && fx.novas === novas) await dropDwarfs();
    if (!S.over) {
      spawnPiece();
      if (L.binaryGameOver(S.pb, S.piece)) { await (duel.on ? loseDuel() : gameOver()); return; }
    }
    S.pacc = 0;
    S.busy = false;
    updateHUD();
  }

  function loseDuel() {
    S.busy = false;
    return endDuel(false);
  }

  // The computer's attack lands after a pair that cleared nothing.
  async function dropDwarfs() {
    const n = S.over ? 0 : duel.take();
    if (!n) return;
    const moves = L.binaryAddDwarfs(S.pb, n, Math.random);
    for (const { c, gem, fromR } of moves) Object.assign(gem, { x: c, y: fromR, s: 1, a: 1 });
    await fallAnims(moves);
    sfx.crack();
    shake(Math.min(0.2, 0.04 + n * 0.015), 260);
    vibrate(30 + n * 5);
  }

  // One gravity step of the fall clock; locks the pair when it cannot fall further.
  function binaryFrame(dt) {
    // the computer plays on while the player's stars fall, but waits out the player's supernowa
    if (duel.on && !S.over && !fx.nova && !modalOpen() && !document.hidden) duel.frame(dt);
    if (S.busy || S.over || modalOpen() || document.hidden || !S.piece) return;
    S.pacc += dt;
    const interval = fallInterval();
    while (S.pacc >= interval && !S.busy) {
      S.pacc -= interval;
      const next = L.binaryMove(S.pb, S.piece, 1, 0);
      if (next === S.piece) { lockPiece(); break; }
      S.piece = next;
    }
  }

  // ---------- touch controls ----------
  // Tap = rotate clockwise. Drag sideways = move (repeats every 0.6 cell). Drag down = soft drop;
  // a fast downward swipe on release = hard drop. Drag up = rotate counter-clockwise.
  function down(e) {
    S.pdrag = { x: e.clientX, y: e.clientY, ax: e.clientX, ay: e.clientY, t: performance.now() };
    boardCanvas.setPointerCapture(e.pointerId);
  }

  function move(e) {
    const d = S.pdrag;
    if (!d || S.busy || S.over || !S.piece) return;
    const step = S.cs * 0.6;
    const dx = e.clientX - d.ax;
    const dy = e.clientY - d.ay;
    // a fast drag covers several cells in one event: take all of its steps, along the dominant axis
    if (Math.abs(dx) >= step && Math.abs(dx) >= Math.abs(dy)) {
      const s = Math.sign(dx);
      const from = S.piece;
      for (let n = Math.floor(Math.abs(dx) / step); n > 0; n--) {
        S.piece = L.binaryMove(S.pb, S.piece, 0, s);
        d.ax += s * step;
      }
      if (S.piece !== from) sfx.select();
    } else if (Math.abs(dy) >= step && Math.abs(dy) > Math.abs(dx)) {
      if (dy > 0) {
        for (let n = Math.floor(dy / step); n > 0; n--) {
          S.piece = L.binaryMove(S.pb, S.piece, 1, 0);
          d.ay += step;
        }
      } else {
        rotate(false);
        d.ay -= step;
      }
    }
  }

  // Turns the active pair; the click sounds only when it really turned.
  function rotate(cw) {
    const next = L.binaryRotate(S.pb, S.piece, cw);
    if (next !== S.piece) { S.piece = next; sfx.select(); }
  }

  function up(e) {
    const d = S.pdrag;
    S.pdrag = null;
    if (!d || S.busy || S.over || !S.piece) return;
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    const dt = performance.now() - d.t;
    if (Math.hypot(dx, dy) < S.cs * 0.4 && dt < 400) {
      rotate(true);
      return;
    }
    if (dy > S.cs * 1.5 && Math.abs(dx) < Math.abs(dy) && dt < 700) hardDrop();
  }

  function cancel() { S.pdrag = null; }

  function hardDrop() {
    const drop = L.binaryDrop(S.pb, S.piece);
    const fell = drop.r - S.piece.r;
    if (fell > 0) {
      const from = L.binaryCells(S.piece);
      L.binaryCells(drop).forEach(({ r, c }, i) => {
        const color = CLASSES[i ? drop.type2 : drop.type].color;
        fx.trails.push({ x: c + OFF + 0.5, y0: from[i].r + 0.5, y1: r + 0.5, color, t0: S.time, dur: 260 });
        spawnParticles((c + OFF + 0.5) * S.cs, (r + 0.9) * S.cs, color, 4);
      });
      shake(Math.min(0.08, fell * 0.01), 160);
    }
    S.score += fell * 2;
    S.piece = drop;
    sfx.stick();
    updateHUD();
    lockPiece();
  }

  // ---------- keyboard controls ----------
  // Mirrors the touch controls: arrows move the pair / soft drop, space hard drops,
  // up or X rotates clockwise, Z rotates counter-clockwise, Enter fires the supernowa.
  function keydown(e) {
    if (Stars.active !== 'binary' || S.screen !== 'game' || modalOpen() || document.hidden) return;
    const k = e.code;
    if (k === 'Enter') {
      e.preventDefault();
      if (!e.repeat) fireNova();
      return;
    }
    if (S.busy || S.over || !S.piece) return;
    if (k === 'ArrowLeft' || k === 'ArrowRight') {
      e.preventDefault();
      const s = k === 'ArrowLeft' ? -1 : 1;
      const next = L.binaryMove(S.pb, S.piece, 0, s);
      if (next !== S.piece) { S.piece = next; sfx.select(); }
      return;
    }
    if (k === 'ArrowDown') {
      e.preventDefault();
      const next = L.binaryMove(S.pb, S.piece, 1, 0);
      if (next === S.piece) {
        lockPiece(); // already on the floor: the soft drop locks the pair
      } else {
        S.piece = next;
        S.pacc = 0; // give the fall clock a full step before it takes over
      }
      return;
    }
    if (k === 'Space') {
      e.preventDefault();
      if (!e.repeat) hardDrop();
      return;
    }
    if (k === 'ArrowUp' || k === 'KeyX') {
      e.preventDefault();
      if (!e.repeat) rotate(true);
      return;
    }
    if (k === 'KeyZ') {
      e.preventDefault();
      if (!e.repeat) rotate(false);
    }
  }
  window.addEventListener('keydown', keydown);

  // ---------- mode registration ----------
  Stars.modes.binary = {
    render,
    hud: updateBinaryHUD,
    down, move, up, cancel,
    frame: binaryFrame,
    back,
    keep() { if (!duel.on && !S.over) saveBinaryRecord(); },
    rows: () => L.BINARY_H,
    openBinary,
    startBinary,
    openDuel,
    startDuel,
  };
})();