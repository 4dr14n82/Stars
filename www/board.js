// Stars — main match-3 mode: campaign levels, Spin (2×2 twists) and Infinity waves.
// Depends on core.js (window.Stars) for state, sprites, effects, modals and the frame loop.
(() => {
  'use strict';

  const Stars = window.Stars;
  const {
    L, tr, SIZE, CLASSES,
    $, boardCanvas, ctx, S, progress, saveProgress,
    sfx, tone, vibrate,
    ease, tween, wait,
    glow, drawSprite, drawSpecial, drawDwarf, drawPlanet, DWARF_COLOR, obstacleColor,
    particles, rings, beams, popups, spawnParticles, popup, drawEffects,
    modal, intro, plural, modalOpen, escapeHtml, show, openMap, camp, syncMenuRecords, confirmExit,
  } = Stars;

  // ---------- board rendering ----------
  function render() {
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
      glow(ctx, '#b48cff', cs * 0.25);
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
    if (S.replay) drawReplayMark();
    if (clockPaused()) drawPause();
  }

  // Timed levels: the clock stands while a window is open or the app is in the background. The board is
  // covered then, so a pause (e.g. the exit question, then "Stay") gives no extra time to look for moves.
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
    ctx.fillText(tr('Pauza', 'Paused'), W / 2, W / 2 - cs * 0.35);
    ctx.fillStyle = 'rgba(180,190,230,0.8)';
    ctx.font = `600 ${Math.round(cs * 0.28)}px system-ui, sans-serif`;
    ctx.fillText(tr('Zegar stoi, plansza jest zasłonięta', 'The clock is stopped, the board is covered'), W / 2, W / 2 + cs * 0.4);
  }

  function drawReplayMark() {
    const cs = S.cs;
    const W = SIZE * cs;
    ctx.globalAlpha = 1;
    ctx.strokeStyle = `rgba(255,210,63,${0.6 + 0.3 * Math.sin(S.time / 250)})`;
    ctx.lineWidth = cs * 0.1;
    ctx.strokeRect(0, 0, W, W);
    if (S.replay.pace < 1) return; // the words only while it rewinds: they cover the bottom row
    ctx.fillStyle = 'rgba(7,10,30,0.82)';
    roundRect(W / 2 - cs * 2.1, W - cs * 1.12, cs * 4.2, cs * 0.96, cs * 0.25);
    ctx.fill();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffd23f';
    ctx.font = `800 ${Math.round(cs * 0.38)}px system-ui, sans-serif`;
    ctx.fillText(tr('Powtórka', 'Replay'), W / 2, W - cs * 0.8);
    ctx.fillStyle = 'rgba(200,208,240,0.9)';
    ctx.font = `600 ${Math.round(cs * 0.24)}px system-ui, sans-serif`;
    ctx.fillText(tr('Stuknij, żeby pominąć', 'Tap to skip'), W / 2, W - cs * 0.4);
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

  // ---------- level flow ----------
  const SPECIAL_NAMES = { pulsar: 'pulsar', neutron: tr('gwiazda neutronowa', 'neutron star'), hole: tr('czarna dziura', 'black hole') };
  function describeSpecials(list) {
    const counts = {};
    for (const sp of list) counts[sp.special] = (counts[sp.special] || 0) + 1;
    return Object.keys(SPECIAL_NAMES)
      .filter((k) => counts[k])
      .map((k) => `${SPECIAL_NAMES[k]} ×${counts[k]}`)
      .join(' · ');
  }

  const fmtTime = (ms) => {
    const sec = Math.max(0, Math.ceil(ms / 1000));
    return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
  };

  const OBSTACLE_RULES = {
    dwarfs: tr('<b>Czarny karzeł</b>: 2 trafienia dopasowaniem tuż obok.', '<b>Black dwarf</b>: 2 hits by matches right next to it.'),
    planets: tr('<b>Planeta</b>: 1 trafienie dopasowaniem tuż obok.', '<b>Planet</b>: 1 hit by a match right next to it.'),
  };
  const OBSTACLE_MORE = {
    dwarfs: tr('Karła trafia też wybuch gwiazdy neutronowej. Czarna dziura wsysa go od razu, promień pulsara przez niego przechodzi.',
      'A neutron star blast hits a dwarf too. A black hole swallows it at once, a pulsar beam passes through it.'),
    planets: tr('Planetę zbija też promień pulsara, wybuch gwiazdy neutronowej i czarna dziura.',
      'A pulsar beam, a neutron star blast and a black hole break a planet too.'),
  };
  const SPIN_RULE = tr('Stuknij punkt między 4 gwiazdami: blok 2×2 obróci się w prawo.',
    'Tap the point between 4 stars: the 2×2 block turns clockwise.');
  function openLevel(n) {
    const cfg = camp().config(n);
    const carry = camp().data().carry[n];
    const goals = [
      { n: cfg.target, label: tr('punktów', 'points') },
      cfg.time ? { n: fmtTime(cfg.time * 1000), label: tr('czasu', 'time') } : { n: cfg.moves, label: plural(cfg.moves, 'ruch', 'ruchy', 'ruchów', 'move', 'moves') },
    ];
    if (cfg.planets) goals.push({ n: cfg.planets, icon: 'planet', label: plural(cfg.planets, 'planeta', 'planety', 'planet', 'planet', 'planets') });
    if (cfg.dwarfs) goals.push({ n: cfg.dwarfs, icon: 'dwarf', label: plural(cfg.dwarfs, 'karzeł', 'karły', 'karłów', 'dwarf', 'dwarfs') });
    const rules = [];
    if (cfg.spin) rules.push(SPIN_RULE);
    if (cfg.time) rules.push(tr('Ruchy bez limitu. Kaskady i bonusy dodają sekundy.', 'Unlimited moves. Cascades and bonuses add seconds.'));
    for (const kind of ['planets', 'dwarfs']) if (cfg[kind]) rules.push(OBSTACLE_RULES[kind]);
    const more = [];
    for (const kind of ['planets', 'dwarfs']) if (cfg[kind]) more.push(OBSTACLE_MORE[kind]);
    if (cfg.time) more.push(tr('Zegar stoi, gdy gwiazdy spadają i gdy otwarte jest okno.', 'The clock stops while stars fall and while a window is open.'));
    if (!cfg.autoShuffle) {
      const cost = cfg.time ? `${cfg.shuffleCost} s` : tr(`${cfg.shuffleCost} ruchy`, `${cfg.shuffleCost} moves`);
      more.push(tr(`Gdy zabraknie ruchów na planszy, przetasowanie kosztuje ${cost}.`, `When the board has no moves left, a shuffle costs ${cost}.`));
    }
    if (cfg.hintCost) more.push(tr(`Podpowiedź kosztuje ${cfg.hintCost} pkt.`, `A hint costs ${cfg.hintCost} points.`));
    intro(`${S.campaign === 'spin' ? tr('Spin · poziom', 'Spin · level') : tr('Poziom', 'Level')} ${n}`,
      { goals, note: carry && carry.length ? `${tr('Masz z poprzedniego poziomu', 'You have from the previous level')}:<br><b>${describeSpecials(carry)}</b>` : '', rules, more },
      [
        { label: tr('Mapa', 'Map'), cls: 'ghost', onClick: () => show('map') },
        { label: 'Start', cls: 'primary', onClick: () => startLevel(n) },
      ]);
  }

  function startLevel(n) {
    Stars.setMode('board');
    S.comet = false;
    S.binary = false;
    S.infinity = false;
    S.daily = 0;
    S.spin = camp().spin;
    S.level = n;
    S.cfg = camp().config(n);
    S.moves = S.cfg.moves;
    S.timeLeft = S.cfg.time * 1000;
    // Bonuses won on the previous level land on random cells. They stay saved until this
    // level is won, so a lost attempt gets them again.
    beginBoard(camp().data().carry[n] || []);
  }

  const WAVE_RULES = [
    tr('Zdobądź cel fali, a dostaniesz dodatkowe ruchy.', 'Reach the target of the wave to get extra moves.'),
    tr('Każda kolejna fala jest trudniejsza.', 'Every wave is harder than the last.'),
    tr('Koniec gry, gdy skończą się ruchy.', 'The game ends when you run out of moves.'),
  ];
  const WAVE_DWARFS = tr('Od fali 3 dochodzą czarne karły: trzeba je rozbić, żeby zaliczyć falę.', 'Black dwarfs join from wave 3: break them to clear the wave.');
  const WAVE_HINT = tr('Podpowiedź kosztuje 50 pkt.', 'A hint costs 50 points.');
  const waveRecord = (rec) => (rec.best ? tr(`Rekord: <b>${rec.best}</b> pkt · fala <b>${rec.wave}</b>`, `Record: <b>${rec.best}</b> pts · wave <b>${rec.wave}</b>`) : '');
  function openInfinity() {
    const rec = progress.infinity;
    intro('∞ Infinity', {
      goals: [{ n: L.INFINITY_START_MOVES, label: tr('ruchów na start', 'starting moves') }, { n: L.infinityWave(1).target, label: tr('punktów w fali 1', 'points in wave 1') }],
      rules: WAVE_RULES,
      more: [WAVE_DWARFS, WAVE_HINT],
      record: waveRecord(rec),
    }, [
      { label: 'Menu', cls: 'ghost' },
      { label: 'Start', cls: 'primary', onClick: () => startInfinity() },
    ]);
  }

  // Daily challenge: Infinity with every draw taken from the date, and a result of its own.
  function openDaily() {
    const day = L.dailyDay(new Date());
    const { best, wave, top } = progress.daily;
    const today = progress.daily.day === day && best;
    intro(tr('Wyzwanie dnia', 'Daily challenge'), {
      goals: [{ n: L.INFINITY_START_MOVES, label: tr('ruchów na start', 'starting moves') }, { n: L.infinityWave(1).target, label: tr('punktów w fali 1', 'points in wave 1') }],
      note: `<b>${Stars.today()}</b>: ${tr('dziś wszyscy mają tę samą planszę.', 'everyone has the same board today.')}`,
      rules: [
        tr('Zasady jak w Infinity: zaliczona fala dodaje ruchy.', 'The rules of Infinity: each wave you clear adds moves.'),
        tr('Możesz grać wiele razy, liczy się najlepszy wynik dnia.', 'Play as many times as you like: your best score of the day counts.'),
        tr('Jutro będzie nowa plansza.', 'There will be a new board tomorrow.'),
      ],
      more: [tr('Te same ruchy zawsze dają te same nowe gwiazdy.', 'The same moves always bring the same new stars.'), WAVE_DWARFS, WAVE_HINT],
      record: [today ? tr(`Dziś: <b>${best}</b> pkt · fala <b>${wave}</b>`, `Today: <b>${best}</b> pts · wave <b>${wave}</b>`) : '', top ? tr(`Najlepszy dzień: <b>${top}</b> pkt`, `Best day: <b>${top}</b> pts`) : ''].filter(Boolean).join('<br>'),
    }, [
      { label: 'Menu', cls: 'ghost' },
      { label: 'Start', cls: 'primary', onClick: startDaily },
    ]);
    const label = document.createElement('label');
    label.className = 'intro-switch';
    label.innerHTML = `<input type="checkbox" id="replay-on"${progress.replay === false ? '' : ' checked'}> ${tr('Powtórki świetnych kombo', 'Replays of great combos')}`;
    label.firstChild.addEventListener('change', (e) => { progress.replay = e.target.checked; saveProgress(); });
    document.querySelector('#modal-body .intro').append(label);
  }
  const startDaily = () => startInfinity(L.dailyDay(new Date()));

  function startInfinity(day = 0) {
    S.daily = day;
    Stars.setMode('board');
    S.comet = false;
    S.binary = false;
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
    intro(tr('∞ Spin bez końca', '∞ Endless Spin'), {
      goals: [{ n: L.SPIN_START_MOVES, label: tr('ruchów na start', 'starting moves') }, { n: L.spinWave(1).target, label: tr('punktów w fali 1', 'points in wave 1') }],
      rules: [SPIN_RULE, WAVE_RULES[0], WAVE_RULES[2]],
      more: [
        tr('Obrót musi ułożyć linię, inaczej wraca na miejsce.', 'The turn must make a line, otherwise it goes back.'),
        tr('Od fali 3 dochodzą czarne karły. Blok z karłem się nie obraca.', 'Black dwarfs join from wave 3. A block with a dwarf does not turn.'),
        tr('Czarna dziura pochłania klasę gwiazdy, która zajmie jej miejsce.', 'A black hole swallows the class of the star that takes its place.'),
        WAVE_HINT,
      ],
      record: waveRecord(rec),
    }, [
      { label: tr('Wróć', 'Back'), cls: 'ghost' },
      { label: 'Start', cls: 'primary', onClick: startSpinEndless },
    ]);
  }

  function startSpinEndless() {
    S.daily = 0;
    Stars.setMode('board');
    S.comet = false;
    S.binary = false;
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
    S.rng = S.daily ? L.mulberry32(S.daily) : Math.random;
    S.runBest = S.infinity ? endlessRecord().best : 0;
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
    S.grid = L.createBoard(S.cfg.types, S.rng, hasMove);
    if (S.cfg.dwarfs || S.cfg.planets) L.placeObstacles(S.grid, S.cfg, S.rng, hasMove);
    const carried = carry.length ? L.placeSpecials(S.grid, carry, S.cfg.types, S.rng, hasMove) : [];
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
        popup(tr('Bonusy z poprzedniego poziomu!', 'Bonuses from the last level!'), SIZE * cs / 2, SIZE * cs / 2, '#ffd23f', 0.3);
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
    document.querySelector('.hud').classList.remove('comet');
    $('btn-hint').hidden = false;
    const waveScore = S.score - S.base;
    $('hud-level-label').textContent = S.infinity ? tr('Fala', 'Wave') : tr('Poziom', 'Level');
    $('hud-level').textContent = S.infinity ? S.wave : S.level;
    $('hud-score').textContent = Math.max(0, waveScore);
    $('hud-target').textContent = S.cfg.target;
    $('hud-total').hidden = !S.infinity;
    $('hud-total').textContent = tr(`Wynik: ${S.score}`, `Score: ${S.score}`);
    if (S.cfg.time) updateClock();
    else {
      const box = $('hud-moves').parentElement;
      $('hud-moves').textContent = S.moves;
      $('hud-moves-label').textContent = tr('ruchów', 'moves');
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
    hintBtn.textContent = tr('Podpowiedź', 'Hint') + (S.cfg.hintCost ? ` −${S.cfg.hintCost}` : '');
    hintBtn.disabled = waveScore < S.cfg.hintCost;
  }

  function updateClock() {
    const box = $('hud-moves').parentElement;
    $('hud-moves').textContent = fmtTime(S.timeLeft);
    $('hud-moves-label').textContent = tr('czasu', 'time');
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
      modal(last ? (S.campaign === 'spin' ? tr('Spin ukończony!', 'Spin completed!') : tr('Galaktyka ukończona!', 'Galaxy completed!')) : tr('Poziom ukończony!', 'Level completed!'),
        `<div class="modal-stars">${[1, 2, 3].map((i) => `<span class="${i <= stars ? 'on' : ''}">★</span>`).join('')}</div>` +
        (progress.name ? `${tr('Brawo', 'Well done')}, <b>${escapeHtml(progress.name)}</b>!<br>` : '') +
        `${tr('Wynik', 'Score')}: <b>${S.score}</b><br>` +
        (S.cfg.time ? tr(`Pozostały czas: <b>${fmtTime(S.timeLeft)}</b>`, `Time left: <b>${fmtTime(S.timeLeft)}</b>`) : tr(`Pozostałe ruchy: <b>${S.moves}</b>`, `Moves left: <b>${S.moves}</b>`)) +
        (leftover.length ? `<br><br>${tr('Na następny poziom przechodzą', 'Moving on to the next level')}:<br><b>${describeSpecials(leftover)}</b>` : ''),
        [
          { label: tr('Mapa', 'Map'), cls: 'ghost', onClick: () => show('map') },
          { label: tr('Jeszcze raz', 'Play again'), cls: 'ghost', onClick: () => startLevel(S.level) },
          ...(last ? [] : [{ label: tr('Dalej', 'Next'), cls: 'primary', onClick: () => openLevel(S.level + 1) }]),
        ]);
      return;
    }
    if (S.cfg.time ? S.timeLeft <= 0 : S.moves <= 0) {
      await loseLevel(S.cfg.time ? tr('Koniec czasu', 'Time is up') : tr('Koniec ruchów', 'Out of moves'));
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
    if (S.score < S.cfg.target) missing.push(tr(`Zabrakło <b>${S.cfg.target - S.score}</b> punktów.`, `You were <b>${S.cfg.target - S.score}</b> points short.`));
    if (planetsLeft) missing.push(tr(`Zostały planety: <b>${planetsLeft}</b>.`, `Planets left: <b>${planetsLeft}</b>.`));
    if (dwarfsLeft) missing.push(tr(`Zostały czarne karły: <b>${dwarfsLeft}</b>.`, `Black dwarfs left: <b>${dwarfsLeft}</b>.`));
    modal(title,
      `${missing.join('<br>')}<br>${tr('Wynik', 'Score')}: <b>${S.score}</b> / ${S.cfg.target}`,
      [
        { label: tr('Mapa', 'Map'), cls: 'ghost', onClick: () => show('map') },
        { label: tr('Spróbuj ponownie', 'Try again'), cls: 'primary', onClick: () => startLevel(S.level) },
      ]);
  }

  // No move left on the board. Up to level 20 the game shuffles for free; from 21 the player
  // shuffles for moves (seconds on timed levels) or gives up. The clock stands while the window is open.
  async function noMoves() {
    if (S.cfg.autoShuffle) return reshuffle(tr('Brak ruchów — tasuję!', 'No moves left — shuffling!'));
    const timed = !!S.cfg.time;
    const cost = S.cfg.shuffleCost;
    const canShuffle = (timed ? S.timeLeft / 1000 : S.moves) >= S.cfg.shuffleMin;
    const amount = (n) => (timed ? `${n} s` : `${n} ${plural(n, 'ruch', 'ruchy', 'ruchów', 'move', 'moves')}`);
    const costText = `−${amount(cost)}`;
    sfx.bad();
    vibrate(40);
    const choice = await new Promise((resolve) => modal(tr('Brak ruchów', 'No moves left'),
      tr('Na planszy nie ma już żadnego ruchu.<br>', 'The board has no possible move left.<br>') +
      (canShuffle
        ? `${tr('Przetasowanie kosztuje', 'A shuffle costs')} <b>${amount(cost)}</b>.`
        : `${timed ? tr('Za mało czasu na przetasowanie', 'Not enough time for a shuffle') : tr('Za mało ruchów na przetasowanie', 'Not enough moves for a shuffle')}<br>` +
          `(${tr('potrzeba co najmniej', 'you need at least')} ${timed ? `${S.cfg.shuffleMin} s` : `${S.cfg.shuffleMin} ${tr('ruchów', 'moves')}`}).`) +
      `<br><small>${tr('Czarna dziura na planszy zawsze daje ruch, więc warto ją zachować na później.', 'A black hole on the board always gives a move, so it is worth keeping one for later.')}</small>`,
      [
        { label: tr('Poddaj się', 'Give up'), cls: 'ghost', onClick: () => resolve('give-up') },
        { label: `${tr('Przetasuj', 'Shuffle')} (${costText})`, cls: 'primary', disabled: !canShuffle, onClick: () => resolve('shuffle') },
      ]));
    if (choice !== 'shuffle') {
      await loseLevel(tr('Brak ruchów', 'No moves left'));
      return;
    }
    if (timed) {
      S.timeLeft -= cost * 1000;
      S.tickSec = 0;
    } else S.moves -= cost;
    updateHUD();
    await reshuffle(`${tr('Tasuję!', 'Shuffling!')} ${costText}`);
  }

  // ---------- infinity mode ----------
  async function endTurnInfinity() {
    if (S.score - S.base >= S.cfg.target && L.countObstacles(S.grid) === 0) await nextWave();
    if (S.moves <= 0) {
      S.over = true;
      const newRecord = recordInfinity();
      await wait(350);
      if (newRecord) sfx.win(); else sfx.lose();
      const rec = endlessRecord();
      modal(newRecord ? (S.daily ? tr('Najlepszy wynik dnia!', 'Best score of the day!') : tr('Nowy rekord!', 'New record!')) : tr('Koniec ruchów', 'Out of moves'),
        (newRecord && progress.name ? `${tr('Brawo', 'Well done')}, <b>${escapeHtml(progress.name)}</b>!<br>` : '') +
        `${tr('Wynik', 'Score')}: <b>${S.score}</b><br>${tr('Fala', 'Wave')}: <b>${S.wave}</b><br><br>` +
        `<small>${S.daily ? tr('Dziś', 'Today') : tr('Rekord', 'Record')}: <b>${rec.best}</b> ${tr('pkt · najdalsza fala', 'pts · furthest wave')}: <b>${rec.wave}</b></small>`,
        [
          { label: S.spin ? 'Spin' : 'Menu', cls: 'ghost', onClick: leaveEndless },
          { label: tr('Jeszcze raz', 'Play again'), cls: 'primary', onClick: () => (S.spin ? startSpinEndless() : S.daily ? startDaily() : startInfinity()) },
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
    popup(tr(`Fala ${S.wave}!`, `Wave ${S.wave}!`), SIZE * cs / 2, SIZE * cs * 0.42, '#ffd23f', 0.7);
    popup(tr(`+${bonus} ruchów`, `+${bonus} moves`), SIZE * cs / 2, SIZE * cs * 0.58, '#5fe0ff', 0.45);
    await wait(700);
    if (!S.cfg.dwarfs) return;
    // new dwarfs replace stars on the live board (a shuffle may follow if no move is left)
    const before = new Set(S.grid.flat());
    L.placeDwarfs(S.grid, S.cfg.dwarfs, S.rng, hasMove);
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

  // Saves the run's score and wave if they beat the record. Returns true when the run beats the record it started with.
  const endlessRecord = () => {
    if (S.daily) return progress.daily.day === S.daily ? progress.daily : { best: 0, wave: 0 };
    return S.spin ? progress.spin : progress.infinity;
  };
  function recordInfinity() {
    const rec = endlessRecord();
    const newRecord = S.score > S.runBest;
    if (S.daily) progress.daily = L.dailyResult(progress.daily, S.daily, S.score, S.wave);
    else {
      rec.best = Math.max(rec.best, S.score);
      rec.wave = Math.max(rec.wave, S.wave);
    }
    saveProgress();
    syncMenuRecords();
    return newRecord;
  }
  // Endless spin starts from the spin map, so it ends there too; infinity ends in the menu.
  function leaveEndless() {
    if (S.spin) openMap('spin');
    else show('menu');
  }
  async function reshuffle(text = tr('Brak ruchów — tasuję!', 'No moves left — shuffling!')) {
    popup(text, SIZE * S.cs / 2, SIZE * S.cs / 2, '#5fe0ff', 0.4);
    await wait(500);
    const old = S.grid;
    S.grid = L.unstick(old, S.cfg.types, S.rng, hasMove);
    if (S.grid !== old) {
      for (let r = 0; r < SIZE; r++) for (let c = 0; c < SIZE; c++) initGemVisual(S.grid[r][c], r, c);
    }
    const anims = [];
    for (let r = 0; r < SIZE; r++) {
      for (let c = 0; c < SIZE; c++) anims.push(tween(S.grid[r][c], { x: c, y: r }, 450, ease.outQuad));
    }
    await Promise.all(anims);
  }

  // ---------- replay of a great combo (daily challenge) ----------
  // While a move is played, film keeps the board before it and after every step, the draws of its new stars and
  // the sounds. The replay
  // runs back through those boards and plays the move again on a copy: no points, no draws from the day, the same grid after it.
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
  const REWIND_MS = 220; // for one step of the combo
  const REPLAY_PACE = 0.5;
  let film = null;
  const copyGrid = (grid) => grid.map((row, r) => row.map((g, c) => ({ ...g, x: c, y: r, s: 1, a: 1, shake: 0 }))); // at rest
  function startFilm() {
    film = S.tape = null;
    if (!S.daily || progress.replay === false || calm.matches) return;
    const { rng } = S;
    const draws = [];
    S.tape = [];
    film = { rng, draws, sounds: S.tape, boards: [copyGrid(S.grid)], times: [S.time] };
    S.rng = () => { const v = rng(); draws.push(v); return v; };
  }
  // Takes the film out of the camera; the day's draws go on as before.
  function endFilm() {
    const done = film;
    film = S.tape = null;
    if (done) S.rng = done.rng;
    return done;
  }
  // The sounds of step i from the last to the first, each one backwards, squeezed into the time of its rewind.
  function soundsBack({ sounds, times }, i) {
    const k = REWIND_MS / (times[i + 1] - times[i]);
    for (const { at, dur, play } of sounds) {
      if (at < times[i] || at >= times[i + 1]) continue;
      const len = Math.max(0.07, dur * k);
      play(len, Math.max(0, (times[i + 1] - at) * k / 1000 - len));
    }
  }
  async function showAgain(shot, a, b) {
    const { rng, draws, boards } = shot;
    const { grid } = S;
    const show = S.replay = { pace: 1, ready: false, skip: false };
    await wait(400); // a tap meant for the board does not skip
    show.ready = true;
    for (let i = boards.length - 2; i >= 0 && !show.skip; i--) {
      const seen = new Map(S.grid.flat().map((g) => [g.id, g]));
      S.grid = copyGrid(boards[i]);
      soundsBack(shot, i);
      await Promise.all(S.grid.flat().map((g) => {
        const from = seen.get(g.id);
        const { x, y } = g;
        Object.assign(g, from ? { x: from.x, y: from.y } : { s: 0 });
        return tween(g, { x, y, s: 1 }, REWIND_MS);
      }));
    }
    if (!show.skip) {
      await wait(300);
      show.pace = REPLAY_PACE;
      let i = 0;
      S.rng = () => draws[i++];
      const pair = [S.grid[a.r][a.c], S.grid[b.r][b.c]];
      sfx.swap();
      L.swap(S.grid, a, b);
      await slide(pair, b, a);
      await resolve(pair.some((g) => g.special === L.HOLE) ? L.holeActivation(S.grid, a, b) : null, [a, b]);
    }
    if (show.skip) Stars.clearEffects();
    S.grid = grid;
    S.rng = rng;
    S.replay = null;
  }

  // ---------- core turn ----------
  // Two stars move to the cells p and q.
  const slide = ([g, h], p, q) => Promise.all([tween(g, { x: p.c, y: p.r }, 170), tween(h, { x: q.c, y: q.r }, 170)]);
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
    startFilm();
    sfx.swap();
    L.swap(grid, a, b);
    await slide([ga, gb], b, a);

    let holeClear = null;
    if (ga.special === L.HOLE || gb.special === L.HOLE) {
      holeClear = L.holeActivation(grid, a, b);
    } else if (!L.computeMatches(grid, [a, b])) {
      sfx.bad();
      vibrate(25);
      endFilm();
      L.swap(grid, a, b);
      await slide([ga, gb], a, b);
      S.busy = false;
      return;
    }

    S.moves--;
    updateHUD();
    const combo = await resolve(holeClear, [a, b]);
    const shot = endFilm();
    if (shot && combo >= L.REPLAY_COMBO) await showAgain(shot, a, b);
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

  // Returns the length of the combo. In a replay nothing counts: no points, seconds or changes above the board.
  async function resolve(holeClear, swapCells) {
    const cs = S.cs;
    const live = !S.replay;
    let combo = 0;
    let won = 0; // seconds this move has won on a timed level
    for (;;) {
      const step = L.turnStep(S.grid, combo + 1, swapCells, holeClear);
      if (!step || (S.replay && S.replay.skip)) return combo;
      const { exp, creates, points: pts } = step;
      combo++;
      if (live) S.score += pts;
      const sec = live && S.cfg.time ? L.timeBonus(combo, exp.effects, won) : 0;
      if (sec) {
        won += sec;
        S.timeLeft += sec * 1000;
        popup(`+${sec} s`, SIZE * cs - cs, cs * 0.9, '#8dffb0', 0.5);
      }
      if (live) updateHUD();

      // centre of the cleared area for the score popup
      let sx = 0;
      let sy = 0;
      for (const k of exp.cells) { const [r, c] = L.rc(k); sx += c; sy += r; }
      sx = (sx / exp.cells.size + 0.5) * cs;
      sy = (sy / exp.cells.size + 0.5) * cs;
      popup(`+${pts}`, sx, sy, combo > 1 ? '#ffd23f' : '#ffffff', 0.42 + Math.min(combo, 5) * 0.04);
      if (combo >= 2) popup(tr(`Kombo ×${combo}!`, `Combo ×${combo}!`), SIZE * cs / 2, cs * 0.9, '#5fe0ff', 0.5);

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
      if (live && (dwarfBroken || planetBroken || damaged.length)) updateHUD();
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

      const keep = S.cfg.keepMoves ? { min: S.cfg.keepMoves, count: (grid) => allMoves(grid).length } : null;
      const moves = L.gravity(S.grid, S.cfg.types, S.rng, keep);
      const falls = moves.map((m) => {
        if (m.isNew) initGemVisual(m.gem, m.fromR, m.c);
        const dist = m.toR - m.fromR;
        return tween(m.gem, { y: m.toR }, 140 + 75 * Math.sqrt(dist), ease.fall);
      });
      await Promise.all(falls);
      if (film) { film.boards.push(copyGrid(S.grid)); film.times.push(S.time); }
    }
  }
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

  // ---------- input (registered as the board mode) ----------
  function down(e) {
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
  }

  function move(e) {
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
  }

  function up() {
    if (S.drag && S.drag.wasSelected) S.selected = null; // tap again = deselect
    S.drag = null;
  }

  function cancel() { S.drag = null; }

  // Per-frame grid work: the timed-level clock and the idle auto-hint.
  function gridFrame(dt) {
    runClock(dt);
    if (S.cfg && S.cfg.autoHint && !S.busy && !S.over && !modalOpen() && !S.hint) {
      S.idle += dt;
      if (S.idle > 7000) {
        const all = allMoves(S.grid);
        S.hint = all[Math.floor(Math.random() * all.length)] || null;
      }
    }
  }

  // Back button: endless modes save their record first, campaign levels ask.
  function back() {
    if (S.infinity) {
      modal(tr('Zakończyć grę?', 'End this game?'), S.daily ? tr('Wynik tej gry liczy się do wyzwania dnia.', 'The score of this game counts for the daily challenge.') : tr('Wynik tej gry trafi do rekordu.', 'The score of this game will count for the record.'), [
        { label: tr('Zostań', 'Stay'), cls: 'ghost' },
        { label: tr('Zakończ', 'End game'), cls: 'primary', onClick: () => { S.over = true; recordInfinity(); leaveEndless(); } },
      ]);
      return;
    }
    confirmExit();
  }

  // ---------- mode registration ----------
  Stars.modes.board = {
    render,
    hud: updateHUD,
    down, move, up, cancel,
    frame: gridFrame,
    back,
    keep() { if (S.infinity && !S.over) recordInfinity(); },
    rests: () => !!S.grid && !S.busy && !S.drag,
    rows: () => SIZE,
    openLevel,
    startLevel,
    openInfinity,
    startInfinity,
    openDaily,
    startDaily,
    openSpinEndless,
    startSpinEndless,
  };
})();
