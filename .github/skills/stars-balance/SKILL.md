---
name: stars-balance
description: Tune Stars level difficulty (levelConfig, scoring, moves, time, obstacles, Spin, Comet, Infinity) and measure it with the npm run balance simulation.
---

# Level balance

Use this workflow for any change that affects how hard a level is: scoring, score target, moves or time, obstacles (black dwarfs,
planets), chapters, shuffling or hints. Read `AGENTS.md` and the "Balans" section of `FINDINGS.md` first: it holds the current
curves and the rules that already failed.

## Phase 1: Find the source

| Change | Where |
| --- | --- |
| Main levels 1–99: target, moves, time, star classes | `levelConfig` in `www/logic.js` |
| Dwarfs and planets per level | `obstaclesFor`, `CHAPTERS`, `PLANET_*` constants in `www/logic.js` |
| Points for matches and combos | `scoreFor` in `www/logic.js` |
| Spin levels | `spinLevelConfig` and the `SPIN_LEVELS` table in `www/logic.js` |
| Infinity and endless Spin waves | `infinityWave`, `spinWave` in `www/logic.js` |
| Comet levels | `cometLevelConfig` in `www/logic.js` (simulated by `cometRun` in `tools/balance.js`) |
| Binary duel against the computer | `duelOpponent` in `www/logic.js`, measured with `node tools/duel-sim.js` |

The mode files (`www/board.js`, `www/comet.js`) only read the configuration. Change difficulty rules in `www/logic.js`, so the
simulation plays the same code as the game.

## Phase 2: Measure before and after

1. Run the simulation on the affected range before changing anything and keep the numbers as a baseline:

   ```sh
   npm run balance -- 31 60        # main levels 31-60
   npm run balance -- spin 21 30   # Spin levels
   npm run balance -- comet        # Comet levels
   npm run balance -- infinity     # Infinity waves
   ```

2. Make the change. On obstacle levels judge the aiming (greedy) player; the random player almost never passes them, so its rate says nothing.
3. Run the same simulation after the change. Check neighbouring levels too: the curve should fall smoothly, without jumps at
   boundaries (31, 61, chapter starts).
4. Timed levels count as `cfg.moves = time / SECONDS_PER_MOVE` in the simulation, so changing `SECONDS_PER_MOVE` or
   `perBudgetMove` also changes the target.

## Phase 3: Record and report

1. Report the simulation results before and after (random / aiming player) for the changed levels.
2. Add what the simulation taught to `FINDINGS.md` (in Polish): numbers, rules that did not work, and why the current setting was chosen.
3. Add the player-visible change to `CHANGELOG.md` (in Polish) and bump `VERSION` in `www/sw.js`.
4. Do not change the save format while tuning. If the number of levels changes, check the migration in `loadProgress` in `www/core.js`.

## Completion checklist

- [ ] Difficulty logic lives in `www/logic.js`, not in the mode files.
- [ ] `npm run balance` ran before and after, on the right range and mode.
- [ ] The results are in the reply and in `FINDINGS.md`.
- [ ] `CHANGELOG.md` and `VERSION` in `www/sw.js` are updated.
