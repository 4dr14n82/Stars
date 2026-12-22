// Checks of the match-3 boards at the start of a level: a move always exists, also with bonuses from the previous level.
// Usage: node tools/board-test.js   (exit code 0 = all pass)
const L = require('../www/logic.js');

let passed = 0, failed = 0;
function check(name, ok) {
  if (ok) passed++;
  else { failed++; console.log('FAIL', name); }
}

const rng = L.mulberry32(7);
const pick = (n) => Math.floor(rng() * n);
for (const [mode, config, count, hasMove] of [
  ['main', L.levelConfig, L.LEVEL_COUNT, L.findPossibleMove],
  ['spin', L.spinLevelConfig, L.SPIN_LEVEL_COUNT, L.findPossibleTwist],
]) {
  for (let from = 1; from <= count; from += 20) {
    const bad = { stuck: 0, ready: 0, obstacles: 0, bonuses: 0 };
    for (let i = 0; i < 2000; i++) {
      const cfg = config(Math.min(count, from + (i % 20)));
      const grid = L.createBoard(cfg.types, rng, hasMove);
      L.placeObstacles(grid, cfg, rng, hasMove);
      const carry = Array.from({ length: 1 + pick(3) }, () => ({ special: pick(2) ? L.PULSAR : L.NEUTRON, type: pick(cfg.types), orient: 'h' }));
      const placed = L.placeSpecials(grid, carry, cfg.types, rng, hasMove);
      if (!hasMove(grid)) bad.stuck++;
      if (L.findRuns(grid).length) bad.ready++;
      if (L.countDwarfs(grid) !== cfg.dwarfs || L.countPlanets(grid) !== cfg.planets) bad.obstacles++;
      if (placed.length !== carry.length) bad.bonuses++;
    }
    const at = `${mode} from ${from}`;
    check(`${at}: ${bad.stuck} starts without a move`, !bad.stuck);
    check(`${at}: ${bad.ready} starts with a ready match`, !bad.ready);
    check(`${at}: ${bad.obstacles} starts with missing obstacles`, !bad.obstacles);
    check(`${at}: ${bad.bonuses} starts with missing bonuses`, !bad.bonuses);
  }
}

console.log(`${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
