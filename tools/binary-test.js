// Binary-mode logic tests: plain Node script, no test framework.
// Usage: node tools/binary-test.js   (exit code 0 = all pass, 1 = failures)
const L = require('../www/logic.js');

const { BINARY_W, BINARY_H } = L;
let passed = 0;
const failed = [];
function check(name, cond, detail) {
  if (cond) {
    passed++;
    console.log(`PASS  ${name}`);
  } else {
    failed.push(name);
    console.log(`FAIL  ${name}${detail ? ' — ' + detail : ''}`);
  }
}
// Plain gems: the binary logic only reads .type.
const gem = (type) => ({ type });
const inBounds = ({ r, c }) => r >= 0 && r < BINARY_H && c >= 0 && c < BINARY_W;

// 1. binaryCreateBoard: 6x12 board of nulls.
(function testCreateBoard() {
  const b = L.binaryCreateBoard();
  check('createBoard: BINARY_H rows', b.length === BINARY_H, `got ${b.length}`);
  check('createBoard: BINARY_W columns per row', b.every((row) => row.length === BINARY_W));
  check('createBoard: every cell null', b.every((row) => row.every((g) => g === null)));
})();

// 2. binarySpawn: pair in bounds, two different types, child below pivot (dir 2), adjacent.
(function testSpawn() {
  const b = L.binaryCreateBoard();
  const p = L.binarySpawn(b, L.mulberry32(7), 5);
  check('spawn: type in [0, nTypes)', p.type >= 0 && p.type < 5, `got ${p.type}`);
  check('spawn: type2 in [0, nTypes)', p.type2 >= 0 && p.type2 < 5, `got ${p.type2}`);
  check('spawn: the pair holds two different types', p.type !== p.type2, `got ${p.type}/${p.type2}`);
  check('spawn: pivot at row 0, column 2', p.r === 0 && p.c === 2, `got r=${p.r} c=${p.c}`);
  check('spawn: dir 2 (child below)', p.dir === 2, `got ${p.dir}`);
  const cells = L.binaryCells(p);
  check('spawn: cells are pivot then child', cells[0].r === 0 && cells[0].c === 2 && cells[1].r === 1 && cells[1].c === 2);
  check('spawn: both cells in bounds', cells.every(inBounds));
  check('spawn: cells adjacent', Math.abs(cells[1].r - cells[0].r) + Math.abs(cells[1].c - cells[0].c) === 1);
  check('spawn: does not touch the board', b.every((row) => row.every((g) => g === null)));
})();

// 3. binaryMove: left/right/down at open positions; wall and occupied cell keep the piece.
(function testMove() {
  const b = L.binaryCreateBoard();
  const p = { type: 1, r: 5, c: 3, dir: 2 };
  const left = L.binaryMove(b, p, 0, -1);
  check('move: left at open position', left !== p && left.r === 5 && left.c === 2 && left.dir === 2);
  const right = L.binaryMove(b, p, 0, 1);
  check('move: right at open position', right.r === 5 && right.c === 4);
  const down = L.binaryMove(b, p, 1, 0);
  check('move: down at open position', down.r === 6 && down.c === 3);
  check('move: input piece not mutated', p.r === 5 && p.c === 3 && p.dir === 2);
  const wall = { type: 1, r: 5, c: 0, dir: 2 };
  check('move: into the left wall keeps the piece', L.binaryMove(b, wall, 0, -1) === wall);
  const wallR = { type: 1, r: 5, c: BINARY_W - 1, dir: 2 };
  check('move: into the right wall keeps the piece', L.binaryMove(b, wallR, 0, 1) === wallR);
  const floor = { type: 1, r: BINARY_H - 2, c: 3, dir: 2 }; // child on the bottom row
  check('move: below the floor keeps the piece', L.binaryMove(b, floor, 1, 0) === floor);
  const b2 = L.binaryCreateBoard();
  b2[6][2] = gem(0); // the child would land here when moving left from c=3
  check('move: into an occupied cell keeps the piece', L.binaryMove(b2, p, 0, -1) === p);
})();

// 4. binaryRotate: dir cycles both ways; near a wall it kicks or stays, never colliding.
(function testRotate() {
  const b = L.binaryCreateBoard();
  let p = { type: 0, r: 5, c: 3, dir: 0 };
  for (const want of [1, 2, 3, 0]) {
    p = L.binaryRotate(b, p, true);
    check(`rotate: cw dir -> ${want}`, p.dir === want, `got ${p.dir}`);
  }
  for (const want of [3, 2, 1, 0]) {
    p = L.binaryRotate(b, p, false);
    check(`rotate: ccw dir -> ${want}`, p.dir === want, `got ${p.dir}`);
  }
  // Pivot at the left wall, child to the right; cw rotation would put the child below the pivot,
  // where a gem blocks it. The kick right must find room.
  const b2 = L.binaryCreateBoard();
  b2[6][0] = gem(9);
  const pw = { type: 0, r: 5, c: 0, dir: 1 }; // cells (5,0), (5,1)
  const kicked = L.binaryRotate(b2, pw, true);
  check('rotate: wall kick shifts the pivot right', kicked.dir === 2 && kicked.r === 5 && kicked.c === 1,
    `got dir=${kicked.dir} r=${kicked.r} c=${kicked.c}`);
  check('rotate: kicked piece does not collide', !L.binaryCollides(b2, kicked));
  // Every variant blocked (plain, left, right, up): the piece stays unchanged.
  const b3 = L.binaryCreateBoard();
  b3[6][0] = gem(9); // plain rotation blocked
  b3[5][1] = gem(9); // kick right blocked
  b3[4][0] = gem(9); // kick up blocked (kick left is out of bounds)
  const pw2 = { type: 0, r: 5, c: 0, dir: 1 };
  const stayed = L.binaryRotate(b3, pw2, true);
  check('rotate: stays when every kick is blocked', stayed === pw2);
  // Randomized sanity: rotating never yields a colliding piece on a filled board.
  const rng = L.mulberry32(5);
  let safe = true;
  for (let i = 0; i < 200; i++) {
    const cand = { type: 0, r: Math.floor(rng() * BINARY_H), c: Math.floor(rng() * BINARY_W), dir: Math.floor(rng() * 4) };
    if (L.binaryCollides(b3, cand)) continue;
    for (const cw of [true, false]) {
      const out = L.binaryRotate(b3, cand, cw);
      if (L.binaryCollides(b3, out)) safe = false;
    }
  }
  check('rotate: never returns a colliding piece', safe);
  // Right after the spawn (top row) a pair turns through all four directions, both ways.
  for (const cw of [true, false]) {
    let p = { type: 0, type2: 1, r: 0, c: 2, dir: 2 };
    const dirs = [];
    for (let i = 0; i < 4; i++) { p = L.binaryRotate(L.binaryCreateBoard(), p, cw); dirs.push(p.dir); }
    check(`rotate: full turn in the top row (${cw ? 'cw' : 'ccw'})`, dirs.join() === (cw ? '3,0,1,2' : '1,0,3,2'), dirs.join());
  }
})();

// 5. Groups, clear and gravity.
(function testGroupsClearGravity() {
  const b = L.binaryCreateBoard();
  for (let c = 0; c < 4; c++) b[BINARY_H - 1][c] = gem(3); // horizontal run of 4 on the bottom row
  b[BINARY_H - 1][5] = gem(3); // a lone star of the same type, far away: never a group
  const groups = L.binaryFindGroups(b);
  check('findGroups: exactly one group', groups.length === 1, `got ${groups.length}`);
  check('findGroups: type 3 with 4 cells', groups[0] && groups[0].type === 3 && groups[0].cells.length === 4);
  const bRun3 = L.binaryCreateBoard();
  bRun3[10][0] = gem(4); bRun3[10][1] = gem(4); bRun3[10][2] = gem(4);
  check('findGroups: a run of 3 is not a group', L.binaryFindGroups(bRun3).length === 0);
  const n = L.binaryClear(b, groups);
  check('clear: returns 4', n === 4, `got ${n}`);
  check('clear: group cells are null', b[BINARY_H - 1][0] === null && b[BINARY_H - 1][3] === null);
  check('clear: the lone star untouched', b[BINARY_H - 1][5] && b[BINARY_H - 1][5].type === 3);
  // Nothing floats above the cleared run: gravity has no moves.
  check('gravity: settled board produces no moves', L.binaryGravity(b).length === 0);
  // A gem with empty space below it falls to the bottom row.
  const b2 = L.binaryCreateBoard();
  b2[5][2] = gem(2);
  const moves = L.binaryGravity(b2);
  check('gravity: floating gem falls', moves.length === 1 && moves[0].fromR === 5 && moves[0].toR === BINARY_H - 1 && moves[0].c === 2,
    JSON.stringify(moves.map((m) => [m.fromR, m.toR, m.c])));
  check('gravity: gem actually moved on the board', !b2[5][2] && b2[BINARY_H - 1][2] && b2[BINARY_H - 1][2].type === 2);
  // Order is kept: stacked gems fall without swapping.
  const b3 = L.binaryCreateBoard();
  b3[11][0] = gem(0);
  b3[9][0] = gem(1);
  b3[8][0] = gem(2);
  const mv3 = L.binaryGravity(b3);
  check('gravity: order kept', mv3.length === 2 && b3[10][0].type === 1 && b3[9][0].type === 2 && b3[11][0].type === 0);
})();

// 6. Chain: clearing the bottom run lets three stars fall and complete a second run of 4.
(function testChain() {
  const b = L.binaryCreateBoard();
  for (let c = 0; c < 4; c++) b[11][c] = gem(1); // group A: bottom row, columns 0-3
  b[10][1] = gem(2); b[10][2] = gem(2); b[10][3] = gem(2); // run of 3 (not a group yet), falls one row
  b[11][4] = gem(2); // completes the run of 4 after the fall
  check('chain: pre-board holds exactly one group', L.binaryFindGroups(b).length === 1);
  const res = L.binaryResolve(b);
  check('chain: chain === 2', res.chain === 2, `got ${res.chain}`);
  check('chain: cleared === 8', res.cleared === 8, `got ${res.cleared}`);
  check('chain: two steps of 4', res.steps.length === 2 && res.steps[0].cleared === 4 && res.steps[1].cleared === 4);
  check('chain: step groups carry the right type', res.steps[0].groups[0].type === 1 && res.steps[1].groups[0].type === 2);
  check('chain: board empty afterwards', b.every((row) => row.every((g) => g === null)));
  check('attack: cleared * chain', L.binaryAttack(res.chain, res.cleared) === 16, `got ${L.binaryAttack(res.chain, res.cleared)}`);
})();

// 7. binaryResolve with no 4-group: chain 0, board untouched.
(function testNoMatch() {
  const b = L.binaryCreateBoard();
  b[11][0] = gem(0); b[11][1] = gem(0); b[11][2] = gem(0); // only 3 in a row
  const res = L.binaryResolve(b);
  check('resolve: no match -> chain 0', res.chain === 0, `got ${res.chain}`);
  check('resolve: no match -> cleared 0', res.cleared === 0);
  check('resolve: no match -> no steps', res.steps.length === 0);
  check('resolve: board untouched', b[11][0] && b[11][1] && b[11][2]);
})();

// 7b. A pair locked across a ledge: the half over the gap falls, and may complete a group there.
(function testFloatingHalf() {
  const b = L.binaryCreateBoard();
  b[11][2] = gem(0); b[10][2] = gem(1); b[9][2] = gem(0);
  const flat = { type: 2, type2: 3, r: 0, c: 2, dir: 1 };
  L.binaryLock(b, L.binaryDrop(b, flat));
  check('floating half: hangs right after the lock', !!b[8][3] && !b[9][3]);
  const res = L.binaryResolve(b);
  check('floating half: falls to the floor without any match', res.chain === 0 && !b[8][3] && b[11][3] && b[11][3].type === 3);
  check('floating half: the supported half stays', b[8][2] && b[8][2].type === 2);
  const b2 = L.binaryCreateBoard();
  b2[11][2] = gem(0); b2[10][2] = gem(1);
  b2[11][4] = gem(3); b2[11][5] = gem(3); b2[10][5] = gem(3);
  L.binaryLock(b2, L.binaryDrop(b2, flat));
  const res2 = L.binaryResolve(b2);
  check('floating half: completes a group where it lands', res2.chain === 1 && res2.cleared === 4, `chain=${res2.chain} cleared=${res2.cleared}`);
})();

// 8. binaryGameOver: a full board blocks the spawn; an empty board does not.
(function testGameOver() {
  const full = L.binaryCreateBoard();
  for (let r = 0; r < BINARY_H; r++) for (let c = 0; c < BINARY_W; c++) full[r][c] = gem(0);
  const spawnPiece = { type: 0, r: 0, c: 2, dir: 2 };
  check('game over: full board', L.binaryGameOver(full, spawnPiece) === true);
  const empty = L.binaryCreateBoard();
  check('game over: empty board', L.binaryGameOver(empty, L.binarySpawn(empty, L.mulberry32(1), 4)) === false);
  const blocked = L.binaryCreateBoard();
  blocked[1][2] = gem(0); // the child cell of the spawn
  check('game over: occupied spawn cell', L.binaryGameOver(blocked, spawnPiece) === true);
  // Rows 2-11 full: the spawn cells (0,2) and (1,2) are clear, so the piece still fits.
  const almost = L.binaryCreateBoard();
  for (let r = 2; r < BINARY_H; r++) for (let c = 0; c < BINARY_W; c++) almost[r][c] = gem(0);
  check('game over: spawn cells clear', L.binaryGameOver(almost, spawnPiece) === false);
})();

// 9. Determinism: the same mulberry32 seed gives the same spawn pair.
(function testDeterminism() {
  const b = L.binaryCreateBoard();
  const t1 = L.binarySpawn(b, L.mulberry32(123), 5).type;
  const t2 = L.binarySpawn(b, L.mulberry32(123), 5).type;
  check('spawn: same seed -> same type', t1 === t2, `${t1} vs ${t2}`);
  // Two rngs with the same seed replay the same sequence.
  const rngA = L.mulberry32(99);
  const seqA = Array.from({ length: 5 }, () => L.binarySpawn(b, rngA, 7));
  const rngB = L.mulberry32(99);
  const seqB = Array.from({ length: 5 }, () => L.binarySpawn(b, rngB, 7));
  check('spawn: seeded sequence repeats', seqA.every((p, i) => p.type === seqB[i].type && p.type2 === seqB[i].type2));
  // binaryPair: always two different classes, in range, seeded.
  const rng = L.mulberry32(42);
  let pairOk = true;
  for (let i = 0; i < 500; i++) {
    const { type, type2 } = L.binaryPair(rng, 4);
    if (type === type2 || type < 0 || type >= 4 || type2 < 0 || type2 >= 4) pairOk = false;
  }
  check('pair: 500 draws always two different types in range', pairOk);
  const counts = {};
  for (let i = 0; i < 12000; i++) {
    const { type, type2 } = L.binaryPair(rng, 4);
    const k = `${type}${type2}`;
    counts[k] = (counts[k] || 0) + 1;
  }
  const n = Object.values(counts);
  check('pair: all 12 ordered pairs equally likely (±15%)', n.length === 12 && n.every((x) => x > 850 && x < 1150), JSON.stringify(counts));
  const pa = L.binaryPair(L.mulberry32(8), 4);
  const pb = L.binaryPair(L.mulberry32(8), 4);
  check('pair: seeded -> identical', pa.type === pb.type && pa.type2 === pb.type2);
})();

// Extras: drop and lock.
(function testDropLock() {
  const b = L.binaryCreateBoard();
  const p = { type: 2, type2: 3, r: 0, c: 3, dir: 2 };
  const dropped = L.binaryDrop(b, p);
  check('drop: lands on the bottom row', dropped.r === BINARY_H - 2 && dropped.c === 3 && dropped.dir === 2,
    `got r=${dropped.r} c=${dropped.c}`);
  check('drop: input piece not mutated', p.r === 0);
  L.binaryLock(b, dropped);
  check('lock: pivot keeps its type, child keeps type2',
    b[BINARY_H - 2][3] && b[BINARY_H - 1][3] &&
    b[BINARY_H - 2][3].type === 2 && b[BINARY_H - 1][3].type === 3,
    `got ${b[BINARY_H - 2][3] && b[BINARY_H - 2][3].type}/${b[BINARY_H - 1][3] && b[BINARY_H - 1][3].type}`);
  check('lock: gems carry ids and no special', typeof b[BINARY_H - 1][3].id === 'number' && b[BINARY_H - 1][3].special === null);
  // Drop stops on a gem: pivot ends one row above it (child rests on top).
  const b2 = L.binaryCreateBoard();
  b2[BINARY_H - 1][3] = gem(9);
  const stopped = L.binaryDrop(b2, { type: 2, type2: 3, r: 0, c: 3, dir: 2 });
  check('drop: stops on an occupied cell', stopped.r === BINARY_H - 3, `got r=${stopped.r}`);
})();

// Duel: black dwarfs, attacks and the computer player.
(function testDuel() {
  const dwarf = () => ({ type: L.DWARF_TYPE, obstacle: L.DWARF });
  const b = L.binaryCreateBoard();
  for (let c = 0; c < 6; c++) b[11][c] = dwarf();
  check('dwarfs: never form a group', L.binaryFindGroups(b).length === 0);
  const b2 = L.binaryCreateBoard();
  for (let c = 0; c < 4; c++) b2[11][c] = gem(1);
  b2[11][4] = dwarf(); b2[10][0] = dwarf(); b2[11][5] = dwarf();
  const res = L.binaryResolve(b2);
  check('dwarfs: go with the stars beside them', res.cleared === 4 && !b2[11][4] && !b2[11][0]);
  check('dwarfs: the one further away stays', !!b2[11][5]);
  check('garbage: single group of 4 sends nothing', L.binaryGarbage(1, 4) === 0 && L.binaryGarbage(0, 0) === 0);
  check('garbage: longer chains hit harder', L.binaryGarbage(2, 8) === 4 && L.binaryGarbage(3, 12) === 9 && L.binaryGarbage(1, 8) === 2);
  const off = (p, n) => Object.values(L.duelOffset(p, n)).join();
  check('attack: cancels waiting dwarfs first', off(5, 3) === '2,0' && off(3, 5) === '0,2' && off(0, 4) === '0,4');
  const b3 = L.binaryCreateBoard();
  b3[11][0] = gem(0);
  const moves = L.binaryAddDwarfs(b3, 8, L.mulberry32(3));
  check('drop: 8 dwarfs land, none floats', moves.length === 8 && L.binaryGravity(b3).length === 0);
  check('drop: start above the board', moves.every((m) => m.fromR < 0 && b3[m.toR][m.c] === m.gem));
  const full = L.binaryCreateBoard();
  for (const row of full) for (let c = 0; c < 6; c++) row[c] = gem(c % 2);
  check('drop: a full board takes none', L.binaryAddDwarfs(full, 6, L.mulberry32(1)).length === 0);
  const t = L.binaryNovaTargets(b2);
  check('nova: no stars -> no targets', t === null);
  const spots = L.binaryPlacements(L.binaryCreateBoard(), { type: 0, type2: 1 });
  check('placements: all 22 on an empty board', spots.length === 22, `got ${spots.length}`);
  const wall = L.binaryCreateBoard();
  for (let r = 0; r < 12; r++) wall[r][3] = gem(r % 2);
  check('placements: no way through a full column', L.binaryPlacements(wall, { type: 0, type2: 1 }).every((p) => L.binaryCells(p).every((x) => x.c < 3)));
  const win = L.binaryCreateBoard();
  for (let r = 9; r < 12; r++) win[r][5] = gem(2);
  const hard = { ...L.DUEL_LEVELS.hard, noise: 0, ahead: false };
  const before = JSON.stringify(win);
  const p = L.duelChoose(win, { type: 2, type2: 0 }, { type: 0, type2: 1 }, hard, L.mulberry32(1));
  check('computer: a legal move, board untouched', p && !L.binaryCollides(win, p) && JSON.stringify(win) === before);
  // Two whole duels: they end, and no star ever floats or is lost from the count.
  const { duel } = require('./duel-sim.js');
  const r1 = duel(L.DUEL_LEVELS.hard, L.DUEL_LEVELS.easy, 7);
  check('duel: ends with one winner', !r1.draw && r1.win);
  check('duel: same seed, same duel', JSON.stringify(duel(L.DUEL_LEVELS.hard, L.DUEL_LEVELS.easy, 7)) === JSON.stringify(r1));
  // The step size (frame rate) does not matter.
  const run = (dt) => {
    const rng = L.mulberry32(5); const ps = [];
    const o = L.duelOpponent({ level: L.DUEL_LEVELS.normal, rng: L.mulberry32(9), onAttack() {}, onLose() {},
      pair: (i) => { while (ps.length <= i) ps.push(L.binaryPair(rng, 4)); return ps[i]; } });
    for (let ms = 0; ms < 60000; ms += dt) o.step(dt);
    return [o.locks, o.energy, o.board.map((row) => row.map((g) => (g ? g.type : '.')).join('')).join('/')].join(' ');
  };
  check('computer: independent of the frame rate', run(10) === run(50));
})();

console.log(`\n${passed} passed, ${failed.length} failed`);
if (failed.length) {
  console.log('Failed: ' + failed.join(', '));
  process.exit(1);
}