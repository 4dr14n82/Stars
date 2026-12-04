// Balance check: simulates two players on every level.
// - random: any valid move (the floor; a beginner does better).
// - greedy: tries every move one step ahead and picks the one that hits the most black dwarfs,
//   then the most points (roughly a player who aims, but does not plan two moves ahead).
// Prints average points per move for 5/6/7 star classes and the pass rate of every level.
// Timed levels count as cfg.moves = time / SECONDS_PER_MOVE (levelConfig does the conversion).
// Usage: npm run balance            (all levels)
//        npm run balance -- 31 60   (only levels 31-60)
//        npm run balance -- infinity (waves reached in infinity mode)
const L = require('../www/logic.js');

function playMove(grid, nTypes, rng, mv) {
  const [a, b] = mv;
  L.swap(grid, a, b);
  let score = 0, combo = 0, first = true, holeClear = null;
  if (grid[a.r][a.c].special === L.HOLE || grid[b.r][b.c].special === L.HOLE) holeClear = L.holeActivation(grid, a, b);
  for (;;) {
    let exp, creates = [], runs = [];
    if (first && holeClear) exp = holeClear;
    else {
      const m = L.computeMatches(grid, first ? [a, b] : null);
      if (!m) break;
      creates = m.creates; runs = m.runs;
      exp = L.clearMatches(grid, m);
    }
    if (first && !holeClear && !runs.length) throw new Error('invalid move');
    first = false; combo++;
    score += L.scoreFor(exp.cells.size, runs, combo);
    L.applyClear(grid, exp.cells, creates, exp.damage);
    L.gravity(grid, nTypes, rng);
    for (const row of grid) for (const g of row) if (!g) throw new Error('hole in grid');
  }
  if (!L.findPossibleMove(grid)) { if (!L.shuffle(grid, rng)) throw new Error('shuffle failed'); }
  return score;
}

const clone = (grid) => grid.map((row) => row.map((g) => ({ ...g })));
const dwarfHp = (grid) => { let n = 0; for (const row of grid) for (const g of row) if (g.obstacle) n += g.hp; return n; };
const pickRandom = (grid, nTypes, rng) => { const all = L.allPossibleMoves(grid); return all[Math.floor(rng() * all.length)]; };
function pickGreedy(grid, nTypes, rng) {
  const hp = dwarfHp(grid);
  let best = null, bestValue = -1;
  for (const mv of L.allPossibleMoves(grid)) {
    const g2 = clone(grid);
    const pts = playMove(g2, nTypes, L.mulberry32(5), mv); // fixed refill: the player cannot see new stars
    const value = (hp - dwarfHp(g2)) * 10000 + pts + rng();
    if (value > bestValue) { bestValue = value; best = mv; }
  }
  return best;
}

function passRate(cfg, pick, games, rng) {
  let pass = 0;
  for (let g = 0; g < games; g++) {
    const grid = L.createBoard(cfg.types, rng);
    if (cfg.dwarfs) L.placeDwarfs(grid, cfg.dwarfs, rng);
    let s = 0;
    for (let i = 0; i < cfg.moves && (s < cfg.target || L.countDwarfs(grid)); i++) s += playMove(grid, cfg.types, rng, pick(grid, cfg.types, rng));
    if (s >= cfg.target && !L.countDwarfs(grid)) pass++;
  }
  return Math.round((pass / games) * 100);
}

// Infinity mode: waves reached before the moves run out (dwarfs are added to the live board each wave).
function infinityRun(pick, rng) {
  let w = 1, cfg = L.infinityWave(1), moves = L.INFINITY_START_MOVES, waveScore = 0, total = 0;
  const grid = L.createBoard(cfg.types, rng);
  while (moves > 0) {
    const pts = playMove(grid, cfg.types, rng, pick(grid, cfg.types, rng));
    moves--; waveScore += pts; total += pts;
    if (waveScore >= cfg.target && !L.countDwarfs(grid)) {
      moves += cfg.bonusMoves;
      cfg = L.infinityWave(++w);
      waveScore = 0;
      if (cfg.dwarfs) L.placeDwarfs(grid, cfg.dwarfs, rng);
    }
    if (w > 200) break;
  }
  return { wave: w, total };
}
function infinityReport(name, pick, games, rng) {
  const runs = Array.from({ length: games }, () => infinityRun(pick, rng));
  const waves = runs.map((r) => r.wave).sort((a, b) => a - b);
  const avg = (runs.reduce((a, r) => a + r.total, 0) / games).toFixed(0);
  console.log(`infinity ${name}: wave median=${waves[games >> 1]} p10=${waves[Math.floor(games * 0.1)]} ` +
    `p90=${waves[Math.floor(games * 0.9)]} max=${waves[games - 1]} avg score=${avg}`);
}

const rng = L.mulberry32(42);
if (process.argv[2] === 'infinity') {
  infinityReport('random', pickRandom, 300, rng);
  infinityReport('greedy', pickGreedy, 100, rng);
  process.exit(0);
}
const from = +process.argv[2] || 1;
const to = +process.argv[3] || L.LEVEL_COUNT;
if (from === 1) {
  for (const nTypes of [5, 6, 7]) {
    let total = 0, moves = 0;
    for (let g = 0; g < 300; g++) {
      const grid = L.createBoard(nTypes, rng);
      for (let i = 0; i < 25; i++) { total += playMove(grid, nTypes, rng, pickRandom(grid, nTypes, rng)); moves++; }
    }
    console.log(nTypes, 'types: avg/move', (total / moves).toFixed(1));
  }
}
for (let n = from; n <= to; n++) {
  const cfg = L.levelConfig(n);
  const random = passRate(cfg, pickRandom, 200, rng);
  const greedy = passRate(cfg, pickGreedy, 100, rng);
  console.log(`L${n} types=${cfg.types} moves=${cfg.moves} target=${cfg.target}` +
    (cfg.dwarfs ? ` dwarfs=${cfg.dwarfs}` : '') + ` random=${random}% greedy=${greedy}%`);
}
if (from === 1 && to === L.LEVEL_COUNT) {
  infinityReport('random', pickRandom, 300, rng);
  infinityReport('greedy', pickGreedy, 100, rng);
}
