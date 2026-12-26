// Stars — comet mode (bubble-shooter): aim, shoot, clear the ceiling of stars.
// Depends on core.js (window.Stars); the board lives in S.cb and draws on the main canvas.
(() => {
  'use strict';

  const Stars = window.Stars;
  const {
    L, tr, SIZE, CLASSES, $, boardCanvas, ctx, S, progress, saveProgress,
    sfx, tone, vibrate,
    ease, tween, wait,
    drawSprite, drawSpecial, drawDwarf,
    particles, rings, beams, popups, spawnParticles, popup, drawEffects,
    modal, intro, plural, show, openMap, escapeHtml, syncMenuRecords, updateHUD, confirmExit,
  } = Stars;

  // ---------- comet mode (bubble-shooter) ----------
  // Board units are star diameters; a star's gem.x / gem.y is its centre in those units.
  const COMET_AIM_MIN = 0.17; // radians from the horizontal: the launcher never shoots flatter
  const NEXT_POS = { x: 1.25, y: L.COMET_LAUNCH.y + 0.15 }; // the star after the loaded one

  function openCometLevel(n) {
    const cfg = L.cometLevelConfig(n);
    const par = L.cometPar(L.createCometBoard(cfg));
    const goals = [
      { n: par, label: `${plural(par, 'strzał', 'strzały', 'strzałów', 'shot', 'shots')} ${tr('na', 'for')} ★★★` },
      { n: cfg.dropEvery, label: `${plural(cfg.dropEvery, 'strzał', 'strzały', 'strzałów', 'shot', 'shots')} ${tr('do ruchu sufitu', 'per ceiling drop')}` },
    ];
    if (cfg.dwarfs) goals.push({ n: cfg.dwarfs, icon: 'dwarf', label: plural(cfg.dwarfs, 'karzeł', 'karły', 'karłów', 'dwarf', 'dwarfs') });
    intro(`${tr('Comet · poziom', 'Comet · level')} ${n}`, {
      goals,
      rules: [
        tr('Wyczyść planszę: wyceluj palcem i puść.', 'Clear the board: aim with your finger and let go.'),
        tr('3 gwiazdy tej samej klasy znikają.', '3 stars of the same class vanish.'),
        tr('Gwiazdy nie mogą przekroczyć czerwonej linii.', 'The stars must not cross the red line.'),
        ...(cfg.dwarfs ? [tr('<b>Czarny karzeł</b> spada dopiero, gdy odetniesz go od sufitu.', '<b>A black dwarf</b> falls only when you cut it off from the ceiling.')] : []),
      ],
      more: [
        tr(`Sufit opada co ${cfg.dropEvery} strzałów.`, `The ceiling drops every ${cfg.dropEvery} shots.`),
        tr('Gwiazdy odcięte od sufitu spadają za podwójne punkty.', 'Stars cut off from the ceiling fall for double points.'),
        tr('Strzał może odbić się od ściany.', 'A shot can bounce off a wall.'),
        tr('Stuknij wyrzutnię, żeby zamienić gwiazdę na następną.', 'Tap the launcher to switch to the next star.'),
        tr('Żeby odwołać strzał, wróć palcem na wyrzutnię.', 'To call off a shot, slide your finger back to the launcher.'),
      ],
    }, [
      { label: tr('Mapa', 'Map'), cls: 'ghost', onClick: () => show('map') },
      { label: 'Start', cls: 'primary', onClick: () => startComet(n) },
    ]);
  }

  const cometPick = () => {
    const t = L.cometTypesLeft(S.cb);
    return t[Math.floor(Math.random() * t.length)];
  };

  function openCometEndless() {
    const rec = progress.cometEndless;
    intro(tr('∞ Comet bez końca', '∞ Endless Comet'), {
      goals: [{ n: `${L.COMET_PULSAR_AT}+`, label: tr('gwiazd naraz: pulsar', 'stars at once: pulsar') }, { n: `${L.COMET_HOLE_AT}+`, label: tr('gwiazd naraz: czarna dziura', 'stars at once: black hole') }],
      rules: [
        tr('Co kilka strzałów z góry wjeżdża nowy rząd, coraz częściej.', 'A new row comes in from the top every few shots, more and more often.'),
        tr('Za duże strącenie dostajesz bonus do wyrzutni.', 'Clearing many stars at once loads a bonus into the launcher.'),
        tr('Koniec gry, gdy gwiazdy przekroczą czerwoną linię.', 'The game ends when the stars cross the red line.'),
      ],
      more: [
        tr('<b>Pulsar</b> czyści rząd trafionej gwiazdy.', '<b>A pulsar</b> clears the row of the star it hits.'),
        tr('<b>Czarna dziura</b> pochłania całą klasę gwiazdy, której dotknie.', '<b>A black hole</b> swallows the whole class of the star it touches.'),
        tr(`Wyczyszczona plansza to ${L.COMET_EMPTY_POINTS} pkt.`, `An empty board is worth ${L.COMET_EMPTY_POINTS} points.`),
        tr('Od 10. rzędu dochodzą czarne karły.', 'Black dwarfs join from row 10.'),
      ],
      record: rec.best ? tr(`Rekord: <b>${rec.best}</b> pkt · rzędy: <b>${rec.row}</b>`, `Record: <b>${rec.best}</b> pts · rows: <b>${rec.row}</b>`) : '',
    }, [
      { label: tr('Wróć', 'Back'), cls: 'ghost' },
      { label: 'Start', cls: 'primary', onClick: startCometEndless },
    ]);
  }

  function startComet(n) {
    S.level = n;
    S.cometEndless = false;
    S.cfg = L.cometLevelConfig(n);
    begin(L.createCometBoard(S.cfg));
  }

  function startCometEndless() {
    S.level = 0;
    S.cometEndless = true;
    S.cfg = L.cometEndlessConfig(0);
    begin(L.createCometBoard(S.cfg, Math.random));
  }

  function begin(board) {
    Stars.setMode('comet');
    S.comet = true;
    S.binary = false;
    S.infinity = false;
    S.spin = false;
    S.cb = board;
    S.rowsAdded = 0;
    S.runBest = progress.cometEndless.best;
    S.par = L.cometPar(S.cb);
    S.cometTotal = L.cometCells(S.cb).filter((x) => x.gem.type >= 0).length;
    S.score = 0;
    S.base = 0;
    S.shots = 0;
    S.sinceDrop = 0;
    S.ceilY = 0;
    cancel();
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
    document.querySelector('.hud').classList.add('comet');
    $('btn-hint').hidden = true;
    $('hud-level-label').textContent = S.cometEndless ? tr('Rząd', 'Row') : tr('Poziom', 'Level');
    $('hud-level').textContent = S.cometEndless ? S.rowsAdded : S.level;
    $('hud-score').textContent = S.score;
    for (const id of ['planets', 'dwarfs']) $(`hud-goal-${id}`).hidden = true;
    const until = S.cfg.dropEvery - S.sinceDrop;
    $('hud-total').hidden = false;
    if (S.cometEndless) {
      $('hud-progress').style.width = `${Math.round((S.sinceDrop / S.cfg.dropEvery) * 100)}%`;
      $('hud-total').textContent = progress.cometEndless.best ? tr(`Rekord: ${progress.cometEndless.best}`, `Record: ${progress.cometEndless.best}`) : tr(`Strzały: ${S.shots}`, `Shots: ${S.shots}`);
    } else {
      const total = S.cometTotal || 1;
      const left = L.cometCells(S.cb).filter((x) => x.gem.type >= 0).length;
      $('hud-progress').style.width = `${Math.round(((total - left) / total) * 100)}%`;
      $('hud-total').textContent = tr(`Strzały: ${S.shots} · ★★★\u00a0do\u00a0${S.par}`, `Shots: ${S.shots} · ★★★\u00a0up\u00a0to\u00a0${S.par}`);
    }
    const box = $('hud-moves').parentElement;
    box.classList.remove('timer');
    box.classList.toggle('low', until <= (S.cometEndless ? 1 : 2));
    $('hud-moves').textContent = until;
    $('hud-moves-label').textContent = S.cometEndless ? tr('do rzędu', 'to new row') : tr('do sufitu', 'to ceiling');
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
  let finger = null; // the pointer that aims; S.aim is null while it rests on the launcher, and letting go there does not shoot
  function cometDown(e) {
    const p = cometPoint(e);
    // a tap on the launcher or on the next star swaps the two
    if (near(p, L.COMET_LAUNCH, 0.7) || near(p, NEXT_POS, 0.7)) {
      [S.cur, S.next] = [S.next, S.cur];
      sfx.select();
      return;
    }
    finger = e.pointerId;
    S.aim = aimAt(p);
    boardCanvas.setPointerCapture(e.pointerId);
  }
  function cometMove(e) {
    if (e.pointerId !== finger || S.busy) return;
    const p = cometPoint(e);
    S.aim = near(p, L.COMET_LAUNCH, 0.7) ? null : aimAt(p);
  }
  function cometUp(e) {
    if (e.pointerId !== finger) return;
    finger = null;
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
    const at = L.cometCenter(S.cb, trace.cell.r, trace.cell.c);
    const special = isBonus(S.cur) ? S.cur : null;
    S.flying = null;
    S.shots++;
    let res;
    if (special) {
      res = L.cometFire(S.cb, trace.cell.r, trace.cell.c, special);
      bonusFx(special, special === L.PULSAR ? L.cometCenter(S.cb, res.row, 0) : at);
    } else {
      const gem = L.makeGem(S.cur);
      gem.x = at.x; gem.y = at.y; gem.s = 1; gem.a = 1;
      res = L.cometPlace(S.cb, trace.cell.r, trace.cell.c, gem);
      sfx.stick();
    }
    const { popped, fallen } = res;
    const pts = L.cometScore(popped.length, fallen.length);
    S.score += pts;
    const anims = [];
    if (popped.length) {
      sfx.match(1);
      vibrate(20);
      for (const { gem: g } of popped) {
        if (special === L.HOLE) {
          anims.push(tween(g, { x: at.x, y: at.y, s: 0.15 }, 420, ease.inCubic).then(() => { g.a = 0; }));
          continue;
        }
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
      if (fallen.length >= 4) popup(tr(`Spadło ${fallen.length}!`, `${fallen.length} fell!`), SIZE * cs / 2, cs * 1.5, '#5fe0ff', 0.5);
    }
    updateHUD();
    await Promise.all(anims);
    S.popping = S.falling = null;

    if (S.cometEndless) return endlessTurn(special ? null : L.cometBonus(popped.length + fallen.length));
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
    loadNext(null);
    S.busy = false;
  }

  // The next star moves into the launcher (another one when its class is gone); a won bonus waits right behind it.
  function loadNext(bonus) {
    S.cur = isBonus(S.next) || L.cometTypesLeft(S.cb).includes(S.next) ? S.next : cometPick();
    S.next = bonus || cometPick();
  }

  // ---------- endless game ----------
  // The launcher holds a class number, or a bonus: L.PULSAR / L.HOLE.
  const isBonus = (shot) => typeof shot === 'string';

  function bonusFx(special, at) {
    const cs = S.cs;
    const x = at.x * cs;
    const y = at.y * cs;
    if (special === L.PULSAR) {
      beams.push({ orient: 'h', r: at.y - 0.5, c: at.x - 0.5, life: 0, max: 450, color: CLASSES[4].color });
      sfx.pulsar();
      vibrate(20);
    } else {
      rings.push({ x, y, r0: cs * 3, r1: cs * 0.2, life: 0, max: 600, color: '#ffb050' });
      sfx.hole();
      vibrate([20, 40, 60]);
    }
  }

  // After a shot of the endless game: a new row when it is due, the end when the stars reach the red line.
  async function endlessTurn(bonus) {
    const cs = S.cs;
    if (bonus) {
      popup(bonus === L.HOLE ? tr('Czarna dziura!', 'Black hole!') : 'Pulsar!', SIZE * cs / 2, L.COMET_HEIGHT * cs * 0.55, '#ffd23f', 0.6);
      sfx.create();
    }
    if (!L.cometTypesLeft(S.cb).length) {
      S.score += L.COMET_EMPTY_POINTS;
      popup(tr(`Plansza czysta! +${L.COMET_EMPTY_POINTS}`, `Board cleared! +${L.COMET_EMPTY_POINTS}`), SIZE * cs / 2, cs * 3, '#5fe0ff', 0.55);
      sfx.win();
      S.sinceDrop = 0;
      for (let i = 0; i < L.COMET_EMPTY_ROWS; i++) await addRow();
    } else if (++S.sinceDrop >= S.cfg.dropEvery) {
      S.sinceDrop = 0;
      vibrate(40);
      await addRow();
    }
    updateHUD();
    if (L.cometLowest(S.cb) >= L.COMET_DEATH) return endlessOver();
    loadNext(bonus);
    S.busy = false;
  }

  async function addRow() {
    S.cfg = L.cometEndlessConfig(++S.rowsAdded);
    L.cometAddRow(S.cb, S.cfg, Math.random).forEach((g, c) => {
      const p = L.cometCenter(S.cb, 0, c);
      Object.assign(g, { x: p.x, y: p.y - L.COMET_ROW_H, s: 1, a: 1 });
    });
    updateHUD();
    sfx.ceiling();
    await Promise.all(L.cometCells(S.cb).map(({ gem: g }) => tween(g, { y: g.y + L.COMET_ROW_H }, 320, ease.outQuad)));
  }

  // Saves the run's score and rows if they beat the record. Returns true when the run beats the record it started with.
  function recordEndless() {
    const rec = progress.cometEndless;
    const newRecord = S.score > S.runBest;
    rec.best = Math.max(rec.best, S.score);
    rec.row = Math.max(rec.row, S.rowsAdded);
    saveProgress();
    syncMenuRecords();
    return newRecord;
  }

  async function endlessOver() {
    S.over = true;
    const newRecord = recordEndless();
    await wait(300);
    if (newRecord) sfx.win(); else sfx.lose();
    const rec = progress.cometEndless;
    modal(newRecord ? tr('Nowy rekord!', 'New record!') : tr('Gwiazdy na dole', 'Stars at the bottom'),
      (newRecord && progress.name ? `${tr('Brawo', 'Well done')}, <b>${escapeHtml(progress.name)}</b>!<br>` : '') +
      `${tr('Wynik', 'Score')}: <b>${S.score}</b><br>${tr('Rzędy', 'Rows')}: <b>${S.rowsAdded}</b> · ${tr('strzały', 'shots')}: <b>${S.shots}</b><br><br>` +
      `<small>${tr('Rekord', 'Record')}: <b>${rec.best}</b> ${tr('pkt · rzędy', 'pts · rows')}: <b>${rec.row}</b></small>`,
      [
        { label: 'Comet', cls: 'ghost', onClick: () => openMap('comet') },
        { label: tr('Jeszcze raz', 'Play again'), cls: 'primary', onClick: startCometEndless },
      ]);
  }

  // Back button: the endless game saves its record first, levels ask.
  function back() {
    if (!S.cometEndless) return confirmExit();
    modal(tr('Zakończyć grę?', 'End this game?'), tr('Wynik tej gry trafi do rekordu.', 'The score of this game will count for the record.'), [
      { label: tr('Zostań', 'Stay'), cls: 'ghost' },
      { label: tr('Zakończ', 'End game'), cls: 'primary', onClick: () => { S.over = true; recordEndless(); openMap('comet'); } },
    ]);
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
    modal(last ? tr('Comet ukończony!', 'Comet completed!') : tr('Plansza czysta!', 'Board cleared!'),
      `<div class="modal-stars">${[1, 2, 3].map((i) => `<span class="${i <= stars ? 'on' : ''}">★</span>`).join('')}</div>` +
      (progress.name ? `${tr('Brawo', 'Well done')}, <b>${escapeHtml(progress.name)}</b>!<br>` : '') +
      `${tr('Wynik', 'Score')}: <b>${S.score}</b><br>${tr('Strzały', 'Shots')}: <b>${S.shots}</b> (★★★ ${tr('do', 'up to')} ${S.par})`,
      [
        { label: tr('Mapa', 'Map'), cls: 'ghost', onClick: () => show('map') },
        { label: tr('Jeszcze raz', 'Play again'), cls: 'ghost', onClick: () => startComet(S.level) },
        ...(last ? [] : [{ label: tr('Dalej', 'Next'), cls: 'primary', onClick: () => openCometLevel(S.level + 1) }]),
      ]);
  }

  async function cometLose() {
    S.over = true;
    await wait(300);
    sfx.lose();
    modal(tr('Gwiazdy na dole', 'Stars at the bottom'),
      tr('Gwiazdy przekroczyły czerwoną linię.<br>', 'The stars crossed the red line.<br>') +
      `${tr('Wynik', 'Score')}: <b>${S.score}</b> · ${tr('strzały', 'shots')}: <b>${S.shots}</b>`,
      [
        { label: tr('Mapa', 'Map'), cls: 'ghost', onClick: () => show('map') },
        { label: tr('Spróbuj ponownie', 'Try again'), cls: 'primary', onClick: () => startComet(S.level) },
      ]);
  }

  // A star or a bonus outside the board: loaded, next or in flight.
  function drawShot(shot, x, y, size) {
    if (!isBonus(shot)) return drawSprite(ctx, shot, x, y, size);
    const gem = { id: 0, special: shot, type: shot === L.PULSAR ? 4 : -1, orient: 'h' };
    drawSpecial(ctx, gem, x, y, size, S.time / 1000, 1);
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
      const pts = L.cometTrace(S.cb, S.aim).points.slice(0, 3);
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
    if (S.cur !== null && !S.flying) drawShot(S.cur, lx, ly, cs);
    if (S.next !== null) {
      ctx.globalAlpha = 0.85;
      drawShot(S.next, NEXT_POS.x * cs, NEXT_POS.y * cs, cs * 0.65);
      ctx.globalAlpha = 1;
      ctx.fillStyle = 'rgba(180,190,230,0.75)';
      ctx.font = `600 ${Math.round(cs * 0.22)}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText(tr('następna', 'next'), NEXT_POS.x * cs, (NEXT_POS.y + 0.55) * cs);
    }
    if (S.flying) drawShot(S.flying.type, S.flying.x * cs, S.flying.y * cs, cs);
    drawEffects();
  }

  function cancel() { finger = null; S.aim = null; }

  // ---------- mode registration ----------
  Stars.modes.comet = {
    render: renderComet,
    hud: updateCometHUD,
    down: cometDown,
    move: cometMove,
    up: cometUp,
    cancel,
    back,
    keep() { if (S.cometEndless && !S.over) recordEndless(); },
    rests: () => !!S.cb && !S.busy && S.aim === null,
    rows: () => L.COMET_HEIGHT,
    openLevel: openCometLevel,
    startLevel: startComet,
    openEndless: openCometEndless,
    startEndless: startCometEndless,
  };
})();
