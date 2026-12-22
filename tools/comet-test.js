// Checks of the endless Comet rules, the timed-level bonus and the refill that keeps moves on the board.
// Usage: node tools/comet-test.js   (exit code 0 = all pass)
const L = require('../www/logic.js');

let passed = 0, failed = 0;
function check(name, ok) {
  if (ok) passed++;
  else { failed++; console.log('FAIL', name); }
}
const empty = () => {
  const b = L.createCometBoard({ rows: 0, types: 4 }, L.mulberry32(1));
  return b;
};
const put = (b, list) => { for (const [r, c, type] of list) b.rows[r][c] = type === 'dwarf' ? L.makeDwarf() : L.makeGem(type); return b; };
const types = (cells) => cells.map((x) => x.gem.type).sort().join();

// a new row at the top: the old stars keep their place on the screen, one row lower
{
  const rng = L.mulberry32(3);
  const b = L.createCometBoard(L.cometEndlessConfig(0), rng);
  for (let n = 1; n <= 5; n++) {
    const before = L.cometCells(b).map(({ r, c, gem }) => ({ gem, ...L.cometCenter(b, r, c) }));
    L.cometAddRow(b, L.cometEndlessConfig(n), rng);
    const after = new Map(L.cometCells(b).map(({ r, c, gem }) => [gem, L.cometCenter(b, r, c)]));
    check(`row ${n}: columns kept, one row down`, before.every(({ gem, x, y }) => {
      const p = after.get(gem);
      return p && Math.abs(p.x - x) < 1e-9 && Math.abs(p.y - y - L.COMET_ROW_H) < 1e-9;
    }));
    check(`row ${n}: storage matches row lengths`, b.rows.length === L.COMET_ROWS && b.rows.every((row, r) => row.length === L.cometRowLen(r, b.odd)));
    check(`row ${n}: neighbours are one star apart`, L.cometCells(b).every(({ r, c }) => L.cometNeighbours(r, c, b.odd).every(([rr, cc]) => {
      const p = L.cometCenter(b, r, c), q = L.cometCenter(b, rr, cc);
      return Math.abs(Math.hypot(p.x - q.x, p.y - q.y) - 1) < 1e-9;
    })));
  }
}
// pulsar: its row goes, a dwarf stays, what hung below falls
{
  const b = put(empty(), [[0, 0, 1], [0, 3, 2], [1, 0, 3], [1, 3, 'dwarf'], [2, 0, 1]]);
  const { popped, fallen, row } = L.cometFire(b, 2, 1, L.PULSAR);
  check('pulsar clears the row of the star it hits', row === 1 && types(popped) === '3');
  check('pulsar: star below falls', types(fallen) === '1');
  check('pulsar passes a dwarf', b.rows[1][3] && b.rows[1][3].obstacle === L.DWARF);
}
// black hole: the class it touches, on the whole board
{
  const b = put(empty(), [[0, 0, 1], [0, 1, 1], [0, 4, 2], [0, 7, 2], [0, 6, 1]]);
  const { popped, type } = L.cometFire(b, 1, 4, L.HOLE);
  check('hole takes the class it touches', type === 2 && types(popped) === '2,2');
  const far = L.cometFire(b, 0, 3, L.HOLE);
  check('hole without a neighbour takes the most common class', far.type === 1 && L.cometCells(b).length === 0);
}
check('bonus thresholds', [L.COMET_PULSAR_AT - 1, L.COMET_PULSAR_AT, L.COMET_HOLE_AT].map(L.cometBonus).join() === [null, L.PULSAR, L.HOLE].join());
{
  let ok = true;
  for (let n = 1; n < 200; n++) {
    const a = L.cometEndlessConfig(n - 1), b = L.cometEndlessConfig(n);
    if (b.types < a.types || b.types > 7 || b.dropEvery > a.dropEvery || b.dropEvery < 3 || b.dwarfChance > 0.12) ok = false;
  }
  check('endless game only gets harder, within limits', ok);
}
// timed levels
check('no seconds for a plain match', L.timeBonus(1, [], 0) === 0);
check('1 s for a combo or a bonus, 2 s for both', L.timeBonus(2, [], 0) === 1 && L.timeBonus(1, [{}], 0) === 1 && L.timeBonus(2, [{}], 0) === 2);
check('at most TIME_BONUS_MAX per move', L.timeBonus(5, [{}], L.TIME_BONUS_MAX - 1) === 1 && L.timeBonus(9, [{}], L.TIME_BONUS_MAX) === 0);
// refill: a settled board keeps enough moves
for (const [rules, all, find] of [['swap', L.allPossibleMoves, L.findPossibleMove], ['spin', L.allPossibleTwists, L.findPossibleTwist]]) {
  const rng = L.mulberry32(9);
  const keep = { min: 6, count: (g) => all(g).length };
  let settled = 0, dead = 0;
  for (let i = 0; i < 300; i++) {
    const g = L.createBoard(7, rng, find);
    L.placeObstacles(g, { dwarfs: 3, planets: 8 }, rng, find);
    for (let c = 2; c < 5; c++) if (!L.isObstacle(g[4][c])) g[4][c] = null;
    L.gravity(g, 7, rng, keep);
    if (g.some((row) => row.some((x) => !x))) { dead = 1e9; break; }
    if (L.findRuns(g).length) continue;
    settled++;
    if (!find(g)) dead++;
  }
  check(`refill leaves a move, ${rules} (${settled} boards, ${dead} dead)`, settled > 100 && dead <= settled * 0.02);
}
console.log(`${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
