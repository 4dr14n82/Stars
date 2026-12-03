// Balance check: simulates a player making random valid moves.
// Prints average points per move for 5/6/7 star classes and the pass rate of every level.
// Usage: npm run balance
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
      exp = L.expandClears(grid, m.matched);
    }
    if (first && !holeClear && !runs.length) throw new Error('invalid move');
    first = false; combo++;
    score += L.scoreFor(exp.cells.size, runs, combo);
    L.applyClear(grid, exp.cells, creates);
    L.gravity(grid, nTypes, rng);
    for (const row of grid) for (const g of row) if (!g) throw new Error('hole in grid');
  }
  if (!L.findPossibleMove(grid)) { if (!L.shuffle(grid, rng)) throw new Error('shuffle failed'); }
  return score;
}
const rng = L.mulberry32(42);
for (const nTypes of [5, 6, 7]) {
  let total = 0, moves = 0;
  for (let g = 0; g < 300; g++) {
    const grid = L.createBoard(nTypes, rng);
    for (let i = 0; i < 25; i++) {
      const all = L.allPossibleMoves(grid);
      total += playMove(grid, nTypes, rng, all[Math.floor(rng() * all.length)]); moves++;
    }
  }
  console.log(nTypes, 'types: avg/move', (total / moves).toFixed(1));
}
// pass rate per level for random player
for (let n = 1; n <= 30; n++) {
  const cfg = L.levelConfig(n); let pass = 0;
  for (let g = 0; g < 200; g++) {
    const grid = L.createBoard(cfg.types, rng); let s = 0;
    for (let i = 0; i < cfg.moves && s < cfg.target; i++) { const all = L.allPossibleMoves(grid); s += playMove(grid, cfg.types, rng, all[Math.floor(rng()*all.length)]); }
    if (s >= cfg.target) pass++;
  }
  console.log(`L${n} types=${cfg.types} moves=${cfg.moves} target=${cfg.target} randomPass=${(pass/2).toFixed(0)}%`);
}
