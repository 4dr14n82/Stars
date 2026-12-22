// Balance check: simulates two players on every level.
// - random: any valid move (the floor; a beginner does better).
// - greedy: tries every move one step ahead and picks the one that hits the most obstacles
//   (black dwarfs, planets), then the most points (roughly a player who aims, but does not plan two moves ahead).
// Prints average points per move for 5/6/7 star classes and the pass rate of every level.
// Timed levels are played on the clock: SECONDS_PER_MOVE per move, cascades and bonuses give seconds back (timeBonus).
// No moves left: free shuffle up to level 20; from 21 the player shuffles for cfg.shuffleCost
// (seconds on timed levels) when allowed, otherwise the level is lost.
// stuck = games that ran out of moves on the board at least once.
// Usage: npm run balance            (all levels)
//        npm run balance -- 31 60   (only levels 31-60)
//        npm run balance -- infinity (waves reached in infinity mode)
//        npm run balance -- spin     (spin levels 1-99 and endless spin: 2x2 blocks turn instead of swaps)
//        npm run balance -- spin 21 30 (only spin levels 21-30)
//        npm run balance -- comet    (comet levels: a bubble-shooter, see cometRun)
//        npm run balance -- comet 31 99 (only comet levels 31-99)
//        npm run balance -- comet endless (the endless game: how long it lasts, how many bonuses)
//        GAMES=400 npm run balance -- 91 99   (more games per level: +-5 points instead of +-10)
//        NO_TIME_BONUS=1 npm run balance -- 16 30   (timed levels without seconds for cascades and bonuses)
const L = require('../www/logic.js');

// Seconds won by cascades and bonuses in the last playMove (timed levels only use them).
let wonTime = 0;
// mv: a swap [a, b], or a twist (the 4 cells of a 2x2 block, top-left first).
function playMove(grid, nTypes, rng, mv, keepMoves) {
  wonTime = 0;
  let holeClear = null;
  if (mv.length === 4) {
    L.twist(grid, mv[0].r, mv[0].c, 1);
    holeClear = L.twistHole(grid, mv[0].r, mv[0].c);
  } else {
    const [a, b] = mv;
    L.swap(grid, a, b);
    if (grid[a.r][a.c].special === L.HOLE || grid[b.r][b.c].special === L.HOLE) holeClear = L.holeActivation(grid, a, b);
  }
  let score = 0, combo = 0, first = true;
  for (;;) {
    let exp, creates = [], runs = [];
    if (first && holeClear) exp = holeClear;
    else {
      const m = L.computeMatches(grid, first ? mv : null);
      if (!m) break;
      creates = m.creates; runs = m.runs;
      exp = L.clearMatches(grid, m);
    }
    if (first && !holeClear && !runs.length) throw new Error('invalid move');
    first = false; combo++;
    score += L.scoreFor(exp.cells.size, runs, combo);
    L.applyClear(grid, exp.cells, creates, exp.damage);
    wonTime += L.timeBonus(combo, exp.effects, wonTime);
    L.gravity(grid, nTypes, rng, keepMoves ? { min: keepMoves, count: (g) => allMoves(g).length } : null);
    for (const row of grid) for (const g of row) if (!g) throw new Error('hole in grid');
  }
  return score;
}
let twistMode = false;
const hasMove = (grid) => (twistMode ? L.findPossibleTwist(grid) : L.findPossibleMove(grid));
const allMoves = (grid) => (twistMode ? L.allPossibleTwists(grid) : L.allPossibleMoves(grid));
function freeShuffle(grid, rng) {
  if (!hasMove(grid) && !L.shuffle(grid, rng, hasMove)) throw new Error('shuffle failed');
}

const clone = (grid) => grid.map((row) => row.map((g) => ({ ...g })));
const obstacleHp = (grid) => { let n = 0; for (const row of grid) for (const g of row) if (g.obstacle) n += g.hp; return n; };
const pickRandom = (grid, nTypes, rng) => { const all = allMoves(grid); return all[Math.floor(rng() * all.length)]; };
function pickGreedy(grid, nTypes, rng) {
  const hp = obstacleHp(grid);
  let best = null, bestValue = -1;
  for (const mv of allMoves(grid)) {
    const g2 = clone(grid);
    const pts = playMove(g2, nTypes, L.mulberry32(5), mv); // fixed refill: the player cannot see new stars
    const value = (hp - obstacleHp(g2)) * 10000 + pts + rng();
    if (value > bestValue) { bestValue = value; best = mv; }
  }
  return best;
}

function passRate(cfg, pick, games, rng) {
  // a timed level is played on the clock: SECONDS_PER_MOVE per move, cascades and bonuses give seconds back
  const perMove = cfg.time ? L.SECONDS_PER_MOVE : 1;
  let pass = 0, stuck = 0;
  for (let g = 0; g < games; g++) {
    const grid = L.createBoard(cfg.types, rng, hasMove);
    if (cfg.dwarfs || cfg.planets) L.placeObstacles(grid, cfg, rng, hasMove);
    let s = 0, left = cfg.time || cfg.moves, wasStuck = false;
    while (left >= perMove && (s < cfg.target || L.countObstacles(grid))) {
      s += playMove(grid, cfg.types, rng, pick(grid, cfg.types, rng), cfg.keepMoves);
      left -= perMove;
      if (cfg.time && !process.env.NO_TIME_BONUS) left += wonTime;
      if (hasMove(grid) || (s >= cfg.target && !L.countObstacles(grid))) continue;
      wasStuck = true;
      if (cfg.autoShuffle) freeShuffle(grid, rng);
      else if (left >= cfg.shuffleMin) { freeShuffle(grid, rng); left -= cfg.shuffleCost; }
      else break;
    }
    if (wasStuck) stuck++;
    if (s >= cfg.target && !L.countObstacles(grid)) pass++;
  }
  return { pass: Math.round((pass / games) * 100), stuck: Math.round((stuck / games) * 100) };
}

// Infinity mode: waves reached before the moves run out (dwarfs are added to the live board each wave).
// Endless spin runs the same way with its own waves.
function infinityRun(pick, rng) {
  const waveCfg = twistMode ? L.spinWave : L.infinityWave;
  let w = 1, cfg = waveCfg(1), moves = twistMode ? L.SPIN_START_MOVES : L.INFINITY_START_MOVES, waveScore = 0, total = 0;
  const grid = L.createBoard(cfg.types, rng, hasMove);
  while (moves > 0) {
    const pts = playMove(grid, cfg.types, rng, pick(grid, cfg.types, rng));
    freeShuffle(grid, rng);
    moves--; waveScore += pts; total += pts;
    if (waveScore >= cfg.target && !L.countObstacles(grid)) {
      moves += cfg.bonusMoves;
      cfg = waveCfg(++w);
      waveScore = 0;
      if (cfg.dwarfs) L.placeDwarfs(grid, cfg.dwarfs, rng, hasMove);
    }
    if (w > 200) break;
  }
  return { wave: w, total };
}
function infinityReport(name, pick, games, rng) {
  const runs = Array.from({ length: games }, () => infinityRun(pick, rng));
  const waves = runs.map((r) => r.wave).sort((a, b) => a - b);
  const avg = (runs.reduce((a, r) => a + r.total, 0) / games).toFixed(0);
  console.log(`${twistMode ? 'spin' : 'infinity'} ${name}: wave median=${waves[games >> 1]} p10=${waves[Math.floor(games * 0.1)]} ` +
    `p90=${waves[Math.floor(games * 0.9)]} max=${waves[games - 1]} avg score=${avg}`);
}

const rng = L.mulberry32(42);
if (process.argv[2] === 'infinity') {
  infinityReport('random', pickRandom, 300, rng);
  infinityReport('greedy', pickGreedy, 100, rng);
  process.exit(0);
}
const GAMES = +process.env.GAMES || 100; // per level for the aiming player, twice as many for the random one
function levelReport(n, cfg) {
  const random = passRate(cfg, pickRandom, GAMES * 2, rng);
  const greedy = passRate(cfg, pickGreedy, GAMES, rng);
  console.log(`${cfg.spin ? 'S' : 'L'}${n} types=${cfg.types} ${cfg.time ? `time=${cfg.time}s` : `moves=${cfg.moves}`} target=${cfg.target}` +
    (cfg.dwarfs ? ` dwarfs=${cfg.dwarfs}` : '') + (cfg.planets ? ` planets=${cfg.planets}` : '') +
    ` random=${random.pass}% greedy=${greedy.pass}% stuck=${random.stuck}%/${greedy.stuck}%`);
}
// Comet mode: the launcher loads a random class still on the board, the next one is shown.
// greedy: tries 61 angles with both loaded stars (the swap) and picks the most popped and fallen stars, then the most
// same-class neighbours for the shot star. It aims perfectly, so it is the ceiling. aimer: the same choice, but the
// shot goes off by a random error (standard deviation `noise` radians, ~2 degrees), closer to a person aiming with
// a finger. A random-angle player almost never clears a level, so it is not reported.
// Returns shots used, or null when the level is lost.
const cometClone = (b) => ({ top: b.top, odd: b.odd, rows: b.rows.map((row) => row.map((g) => g && { ...g })) });
const COMET_ANGLES = Array.from({ length: 61 }, (_, i) => 0.17 + (i / 60) * (Math.PI - 0.34));
function cometValue(b, angle, type) {
  const t = L.cometTrace(b, angle);
  if (!t.cell) return -1;
  if (typeof type === 'string') { // a bonus star
    const res = L.cometFire(cometClone(b), t.cell.r, t.cell.c, type);
    return (res.popped.length + res.fallen.length * 2) * 10;
  }
  const same = L.cometNeighbours(t.cell.r, t.cell.c, b.odd).filter(([r, c]) => b.rows[r][c] && b.rows[r][c].type === type).length;
  const b2 = cometClone(b);
  const res = L.cometPlace(b2, t.cell.r, t.cell.c, { type });
  return (res.popped.length + res.fallen.length * 2) * 10 + same - (b.top + t.cell.r) * 0.01;
}
function gauss(rng) { return Math.sqrt(-2 * Math.log(rng() || 1e-9)) * Math.cos(2 * Math.PI * rng()); }
function cometRun(cfg, noise, rng) {
  const b = L.createCometBoard(cfg);
  const pick = () => { const t = L.cometTypesLeft(b); return t[Math.floor(rng() * t.length)]; };
  let cur = pick(), next = pick(), shots = 0, sinceDrop = 0;
  for (;;) {
    let angle = 0, swap = false, best = -Infinity;
    for (const [type, sw] of [[cur, false], [next, true]]) {
      for (const a of COMET_ANGLES) {
        const v = cometValue(b, a, type) + rng() * 0.001;
        if (v > best) { best = v; angle = a; swap = sw; }
      }
    }
    if (swap) [cur, next] = [next, cur];
    angle = Math.min(Math.PI - 0.17, Math.max(0.17, angle + gauss(rng) * noise));
    const t = L.cometTrace(b, angle);
    shots++;
    if (!t.cell) return null;
    L.cometPlace(b, t.cell.r, t.cell.c, { type: cur });
    if (!L.cometTypesLeft(b).length) return shots;
    if (++sinceDrop >= cfg.dropEvery) { b.top++; sinceDrop = 0; }
    if (L.cometLowest(b) >= L.COMET_DEATH) return null;
    const left = L.cometTypesLeft(b);
    cur = left.includes(next) ? next : pick();
    next = pick();
  }
}
// The endless game with the same player. A bonus star is fired as soon as it is the better of the two loaded stars.
function cometEndlessRun(noise, rng) {
  let rows = 0, cfg = L.cometEndlessConfig(0), shots = 0, sinceDrop = 0, score = 0;
  const got = { pulsar: 0, hole: 0, empty: 0 };
  const b = L.createCometBoard(cfg, rng);
  const pick = () => { const t = L.cometTypesLeft(b); return t[Math.floor(rng() * t.length)]; };
  const addRow = () => { cfg = L.cometEndlessConfig(++rows); L.cometAddRow(b, cfg, rng); };
  let cur = pick(), next = pick();
  while (shots < 2000) {
    let angle = 0, swap = false, best = -Infinity;
    for (const [type, sw] of [[cur, false], [next, true]]) {
      for (const a of COMET_ANGLES) {
        const v = cometValue(b, a, type) + rng() * 0.001;
        if (v > best) { best = v; angle = a; swap = sw; }
      }
    }
    if (swap) [cur, next] = [next, cur];
    const { cell } = L.cometTrace(b, Math.min(Math.PI - 0.17, Math.max(0.17, angle + gauss(rng) * noise)));
    shots++;
    const special = typeof cur === 'string';
    const res = special ? L.cometFire(b, cell.r, cell.c, cur) : L.cometPlace(b, cell.r, cell.c, { type: cur });
    score += L.cometScore(res.popped.length, res.fallen.length);
    const bonus = special ? null : L.cometBonus(res.popped.length + res.fallen.length);
    if (bonus) got[bonus]++;
    if (!L.cometTypesLeft(b).length) { got.empty++; score += L.COMET_EMPTY_POINTS; for (let i = 0; i < L.COMET_EMPTY_ROWS; i++) addRow(); sinceDrop = 0; }
    else if (++sinceDrop >= cfg.dropEvery) { sinceDrop = 0; addRow(); }
    if (L.cometLowest(b) >= L.COMET_DEATH) break;
    const left = L.cometTypesLeft(b);
    cur = typeof next === 'string' || left.includes(next) ? next : pick();
    next = bonus || pick();
  }
  return { shots, rows, score, ...got };
}
if (process.argv[2] === 'comet' && process.argv[3] === 'endless') {
  for (const [name, noise, games] of [['aimer', 0.035, GAMES], ['poor aimer', 0.07, GAMES], ['greedy', 0, Math.ceil(GAMES / 4)]]) {
    const runs = Array.from({ length: games }, () => cometEndlessRun(noise, rng));
    const at = (k, q) => runs.map((x) => x[k]).sort((a, b) => a - b)[Math.floor(games * q)];
    const avg = (k) => (runs.reduce((a, x) => a + x[k], 0) / games).toFixed(1);
    console.log(`comet endless ${name}: shots median=${at('shots', 0.5)} p10=${at('shots', 0.1)} p90=${at('shots', 0.9)} | rows median=${at('rows', 0.5)} ` +
      `| score median=${at('score', 0.5)} p90=${at('score', 0.9)} | per game: pulsars ${avg('pulsar')}, black holes ${avg('hole')}, empty boards ${avg('empty')}`);
  }
  process.exit(0);
}
if (process.argv[2] === 'comet') {
  const cFrom = +process.argv[3] || 1;
  const cTo = +process.argv[4] || L.COMET_LEVEL_COUNT;
  for (let n = cFrom; n <= cTo; n++) {
    const cfg = L.cometLevelConfig(n);
    const par = L.cometPar(L.createCometBoard(cfg));
    const report = (noise, games) => {
      const runs = Array.from({ length: games }, () => cometRun(cfg, noise, rng));
      const won = runs.filter((x) => x !== null).sort((a, b) => a - b);
      const three = won.filter((x) => x <= par).length;
      return `${Math.round((won.length / games) * 100)}% (3★ ${Math.round((three / games) * 100)}%, shots median ${won.length ? won[won.length >> 1] : '-'})`;
    };
    console.log(`C${n} types=${cfg.types} rows=${cfg.rows} drop=${cfg.dropEvery} dwarfs=${cfg.dwarfs} par=${par} ` +
      `aimer=${report(0.035, 60)} greedy=${report(0, 30)}`);
  }
  process.exit(0);
}
if (process.argv[2] === 'spin') {
  twistMode = true;
  const sFrom = +process.argv[3] || 1;
  const sTo = +process.argv[4] || L.SPIN_LEVEL_COUNT;
  if (sFrom === 1) {
    let total = 0, moves = 0;
    for (let g = 0; g < 200; g++) {
      const grid = L.createBoard(7, rng, hasMove);
      for (let i = 0; i < 25; i++) { total += playMove(grid, 7, rng, pickRandom(grid, 7, rng)); freeShuffle(grid, rng); moves++; }
    }
    console.log('spin 7 types: avg/move', (total / moves).toFixed(1));
  }
  for (let n = sFrom; n <= sTo; n++) levelReport(n, L.spinLevelConfig(n));
  if (sFrom === 1 && sTo === L.SPIN_LEVEL_COUNT) {
    infinityReport('random', pickRandom, 300, rng);
    infinityReport('greedy', pickGreedy, 100, rng);
  }
  process.exit(0);
}
const from = +process.argv[2] || 1;
const to = +process.argv[3] || L.LEVEL_COUNT;
if (from === 1) {
  for (const nTypes of [5, 6, 7]) {
    let total = 0, moves = 0;
    for (let g = 0; g < 300; g++) {
      const grid = L.createBoard(nTypes, rng);
      for (let i = 0; i < 25; i++) { total += playMove(grid, nTypes, rng, pickRandom(grid, nTypes, rng)); freeShuffle(grid, rng); moves++; }
    }
    console.log(nTypes, 'types: avg/move', (total / moves).toFixed(1));
  }
}
for (let n = from; n <= to; n++) levelReport(n, L.levelConfig(n));
if (from === 1 && to === L.LEVEL_COUNT) {
  infinityReport('random', pickRandom, 300, rng);
  infinityReport('greedy', pickGreedy, 100, rng);
}
