// Duel check (Binary against the computer): lets two computer players of given levels fight with the
// same code the game uses. Prints how often the first one wins, how long duels last and how hard they hit.
// Usage: node tools/duel-sim.js [games per pairing, default 60]
const L = require('../www/logic.js');

const GAMES = Number(process.argv[2]) || 60;
const STEP = 50; // ms of game time per step
const LIMIT = 15 * 60000; // a duel longer than this counts as a draw

function duel(levelA, levelB, seed) {
  const pairRng = L.mulberry32(seed);
  const pairs = [];
  const pair = (i) => {
    while (pairs.length <= i) pairs.push(L.binaryPair(pairRng, 4));
    return pairs[i];
  };
  let a;
  let b;
  let sent = 0;
  let novas = 0;
  const side = (level, s, other) => L.duelOpponent({
    level, rng: L.mulberry32(s), pair,
    onAttack: (n) => { sent += n; other().pending += n; }, onLose: () => {}, onNova: () => { novas++; },
  });
  a = side(levelA, seed * 2 + 1, () => b);
  b = side(levelB, seed * 2 + 2, () => a);
  let t = 0;
  while (!a.dead && !b.dead && t < LIMIT) { a.step(STEP); b.step(STEP); t += STEP; }
  return { win: b.dead && !a.dead, draw: a.dead === b.dead, t, sent, novas, locks: a.locks + b.locks };
}

if (require.main === module) {
  const names = Object.keys(L.DUEL_LEVELS);
  for (const x of names) {
    for (const y of names.slice(names.indexOf(x))) {
      const res = Array.from({ length: GAMES }, (_, i) => duel(L.DUEL_LEVELS[y], L.DUEL_LEVELS[x], i + 1));
      const avg = (f) => res.reduce((s, r) => s + f(r), 0) / GAMES;
      const times = res.map((r) => r.t / 1000).sort((p, q) => p - q);
      console.log(`${y} vs ${x}: ${y} wins ${Math.round(avg((r) => +r.win) * 100)}%, draws ${Math.round(avg((r) => +r.draw) * 100)}%, ` +
        `length median ${Math.round(times[GAMES >> 1])} s (${Math.round(times[Math.floor(GAMES * 0.1)])}-${Math.round(times[Math.floor(GAMES * 0.9)])}), ` +
        `dwarfs ${avg((r) => r.sent).toFixed(0)}, supernowas ${avg((r) => r.novas).toFixed(1)}, pairs ${avg((r) => r.locks).toFixed(0)}`);
    }
  }
}
module.exports = { duel };
