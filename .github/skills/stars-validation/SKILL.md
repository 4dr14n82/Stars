---
name: stars-validation
description: Verify a Stars change or investigate a bug: pick the Node scripts, simulations and narrow-screen browser checks that fit it.
---

# Validation

Use this workflow to verify a change or investigate a reported bug. Read `AGENTS.md`. The repository has no test framework:
plain Node scripts that load `www/logic.js` check the logic, and only a browser checks drawing and touch.

## Phase 1: Select checks

| Change | Check |
| --- | --- |
| Binary logic in `www/logic.js` | `node tools/binary-test.js` (exit code 0 = all pass) |
| Boards at the start of a level (`createBoard`, `placeObstacles`, `placeSpecials`) | `node tools/board-test.js` |
| Frame loop, `quality` in `gl.js`, `sw.js`, records saved in the background (`keep`) | `python3 tools/browser-test.py` |
| Duel computer player (`duelOpponent`) | `node tools/duel-sim.js` |
| Endless Comet, timed-level seconds, refill (`keepMoves`) | `node tools/comet-test.js` |
| End of a game in any mode (win, loss, record windows) | `python3 tools/end-screens-test.py` (add `--save backups/<file>` for a real save) |
| Scoring, `levelConfig`, moves, obstacles | `npm run balance` on the changed range (`stars-balance` skill) |
| Other board logic in `www/logic.js` | a short Node script in the scratchpad that does `require('<repo>/www/logic.js')` |
| Drawing, HUD, windows, touch (`core.js`, `board.js`, `comet.js`, `binary.js`, `duel.js`, `style.css`) | play in a browser on a narrow, portrait screen |
| WebGL (`gl.js`, `glass.js`, `menu3d.js`, `modal3d.js`, `board3d.js`) | the same with WebGL on, switched off in the menu (`progress.webgl = false`) and missing (`getContext('webgl')` returns null) |
| Save handling (`loadProgress`, `saveProgress`, `cleanSave`) | `node tools/save-test.js`; an old `localStorage` save (`stars-progress-v1`) must still load |
| Any file in `www/` | `VERSION` in `www/sw.js` bumped; a new file is listed in `FILES` |

## Phase 2: Run and diagnose

1. Run the checks from the table. Investigate failures from their output and the changed files; do not report a skipped check as passed.
2. For the browser, run `npm run serve` (http://localhost:8080) with a narrow portrait viewport. Read game state with
   `window.__starsDebug()` (grid, score, moves, `busy`, `over`, `L` = logic).
3. For a bug reported from the game, establish the mode, the level and what the player saw, then reproduce it: in Node if it is
   logic, in the browser through `__starsDebug()` otherwise. A hang usually shows as `busy` or `over` stuck at `true` with no window
   open; an exception in an async turn leaves exactly that state, so check the console.
4. For a bug on the phone, the player's save can be read with the script from the `stars-android` skill.
5. Make sure `#board` and `#game` still have `touch-action: none`; without it dragging on Android does not swap stars.

## Phase 3: Report results

State which checks passed, failed or could not run, and why. Separate what a script verified from what was seen in the browser
and from what was not checked on the phone. Add lessons from the test to `FINDINGS.md` (in Polish).

## Completion checklist

- [ ] Checks match the changed files and behaviour.
- [ ] Player-visible changes were looked at in a browser on a narrow screen.
- [ ] Failures and missing checks are reported accurately.
- [ ] `VERSION` in `www/sw.js` is bumped after a change in `www/`.
