---
name: stars-mode
description: Add a new Stars game mode or change the rules of an existing one (match-3 levels, Spin, Infinity, Comet, Binary and the duel).
---

# Game modes

Use this workflow for a new mode or a rule change in an existing one. Read `AGENTS.md` and the mode descriptions in `README.md`.
JS files are plain scripts, not ES modules: no `import` or `export`, so the game also runs from `file://`.

## Phase 1: Find the place

| Mode | Mode file | Logic in `www/logic.js` |
| --- | --- | --- |
| Levels, Infinity, Spin (match-3) | `www/board.js` | `levelConfig`, `spinLevelConfig`, `computeMatches`, `clearMatches`, `applyClear` |
| Comet | `www/comet.js` | `comet*` functions |
| Binary, duel against the computer | `www/binary.js`, computer side drawn by `www/duel.js` | `binary*` functions, `duelOpponent` |

The core, `www/core.js`, holds the state `S`, screens, sound, tweens, windows (`modal`) and the save. Each mode registers itself in
`Stars.modes` (`render`, `hud`, `down`, `move`, `up`, `cancel`, `frame`, `back`, ...) and is switched on with `Stars.setMode`.
The falling-pairs mode has one name everywhere: "Binary".

## Phase 2: Make the change

1. Write rules (board, matches, points, computer moves) in `www/logic.js` as pure functions without DOM, and add them to the
   export at the end of the file. The mode file only draws, animates and handles touch.
2. For a new mode file, add a `<script>` to `www/index.html` after `core.js` and before the files that use it, and add the
   file to `FILES` in `www/sw.js`.
3. Handle the back button (`back`) and the end-of-game window. A win or loss must always open a window or return to a menu;
   leaving `S.busy` or `S.over` set without a window freezes the game. UI text is in Polish.
4. Add new save data in `loadProgress` in `www/core.js` with a default for old saves. Changing the shape of existing fields must
   read old saves or change the `stars-progress-v1` key.
5. Hook a new menu button and the mode's record into `syncMenuRecords`. In WebGL the menu tile also needs an icon (`ICON_FS` in
   `www/glass.js`, `ICONS` in `www/menu3d.js`), and a new piece needs a tile in `www/board3d.js` next to its 2D drawing.
6. Describe the rules in the "Jak grać" window (`#howto` in `www/index.html`) and in the mode's start window (`intro()`).

## Phase 3: Check and document

1. Check the logic in Node (`stars-validation` skill); for Binary, add cases to `tools/binary-test.js`.
2. If the mode has levels or score targets, add it to `tools/balance.js` and measure it (`stars-balance` skill).
3. Play it in a browser on a narrow, portrait screen: start, a move, a win, a loss, and back during an animation.
4. Bump `VERSION` in `www/sw.js`. Describe the mode in `README.md`, the change in `CHANGELOG.md`, lessons in `FINDINGS.md`
   and further plans in `ROADMAP.md` (all in Polish).

## Completion checklist

- [ ] Rules live in `www/logic.js` and have a Node check.
- [ ] A new file is in `www/index.html` and in `FILES` in `www/sw.js`; `VERSION` is bumped.
- [ ] An old save still loads.
- [ ] Game end and back were checked in a browser on a narrow screen.
- [ ] README, CHANGELOG, FINDINGS and ROADMAP are updated.
