// Checks of the daily challenge: a day is one game for everyone, days differ, and only real moves are replayed.
// Usage: node tools/daily-test.js   (exit code 0 = all pass)
const assert = require('assert');
const L = require('../www/logic.js');

let failed = 0;
function check(name, run) {
  try { run(); } catch (e) { failed++; console.log('FAIL', name, '-', e.message.split('\n')[0]); }
}
const show = (grid) => grid.flat().map((g) => [g.type, g.special, g.orient, g.hp || 0].join()).join(' ');
// moves of a careless player, found by replaying the game so far
function play(seed, turns, luck) {
  const log = [];
  for (let s = L.replayInfinity(seed, log); !s.over && log.length < turns; s = L.replayInfinity(seed, log)) {
    const all = L.allPossibleMoves(s.grid);
    log.push(all[Math.floor(luck() * all.length)]);
  }
  return log;
}
const days = Array.from({ length: 366 }, (_, i) => L.dailyDay(new Date(2027, 0, 1 + i, 12)));

check('the day is the local date', () => {
  assert.strictEqual(L.dailyDay(new Date(2026, 11, 25, 0, 0, 0)), 20261225);
  assert.strictEqual(L.dailyDay(new Date(2026, 11, 25, 23, 59, 59)), 20261225);
  assert.strictEqual(L.dailyDay(new Date(2027, 0, 1)), 20270101);
});
check('every day has its own board, with moves on it', () => {
  const boards = days.map((d) => L.replayInfinity(d, []).grid);
  assert.strictEqual(new Set(boards.map(show)).size, days.length);
  for (const b of boards) assert.ok(!L.findRuns(b).length && L.findPossibleMove(b));
});
check('the same moves give the same game', () => {
  for (const d of days.slice(0, 40)) {
    const log = play(d, 200, L.mulberry32(d + 1));
    const [a, b] = [L.replayInfinity(d, log), L.replayInfinity(d, log)];
    assert.ok(a.over && a.moves === 0);
    assert.deepStrictEqual([show(a.grid), a.score, a.wave], [show(b.grid), b.score, b.wave]);
    assert.throws(() => L.replayInfinity(d, [...log, log[0]]), /after the end/);
  }
});
check('false moves are refused', () => {
  const at = (r, c) => ({ r, c });
  for (const m of [[at(0, 0), at(0, 2)], [at(0, 0), at(1, 1)], [at(0, 0), at(-1, 0)], 'hint']) assert.throws(() => L.replayInfinity(days[0], [m]));
  const { grid } = L.replayInfinity(days[0], []);
  const good = new Set(L.allPossibleMoves(grid).map((m) => JSON.stringify(m.slice(0, 2))));
  const bad = []; for (let r = 0; r < 8; r++) for (let c = 0; c < 7; c++) bad.push([at(r, c), at(r, c + 1)]);
  assert.throws(() => L.replayInfinity(days[0], [bad.find((m) => !good.has(JSON.stringify(m)) && !good.has(JSON.stringify([m[1], m[0]])))]), /no match/);
});
check('the best result of the day and of all days', () => {
  let r = L.dailyResult({ day: 0, best: 0, wave: 0, top: 0 }, 20261225, 900, 2);
  r = L.dailyResult(r, 20261225, 700, 3);
  assert.deepStrictEqual(r, { day: 20261225, best: 900, wave: 3, top: 900 });
  assert.deepStrictEqual(L.dailyResult(r, 20261226, 100, 1), { day: 20261226, best: 100, wave: 1, top: 900 });
});

console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
