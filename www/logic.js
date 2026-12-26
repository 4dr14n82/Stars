// Stars — pure board logic (no rendering). Works in the browser and in Node.
(function (root) {
  'use strict';

  const SIZE = 8;
  const PULSAR = 'pulsar'; // 4 in a line: beam clears its row or column
  const NEUTRON = 'neutron'; // L / T shape: 3x3 blast
  const HOLE = 'hole'; // 5 in a line: swallows every star of one class
  const DWARF = 'dwarf'; // obstacle: never matches, 2 hits, a pulsar beam passes it
  const DWARF_TYPE = -3;
  const DWARF_HP = 2;
  const PLANET = 'planet'; // obstacle: never matches, 1 hit, a pulsar beam breaks it
  const PLANET_TYPE = -4;
  const PLANET_LOOKS = 3; // drawing variants
  const LEVEL_COUNT = 199;
  const SPIN_LEVEL_COUNT = 99;
  const SECONDS_PER_MOVE = 3; // assumed thinking time per move on timed levels

  let nextId = 1;

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function makeGem(type, special, orient) {
    return { id: nextId++, type, special: special || null, orient: orient || null };
  }
  function makeHole() {
    return makeGem(-1, HOLE);
  }
  function makeDwarf() {
    const g = makeGem(DWARF_TYPE);
    g.obstacle = DWARF;
    g.hp = DWARF_HP;
    return g;
  }
  function makePlanet(rng) {
    const g = makeGem(PLANET_TYPE);
    g.obstacle = PLANET;
    g.hp = 1;
    g.look = Math.floor((rng || Math.random)() * PLANET_LOOKS);
    return g;
  }
  const isObstacle = (g) => !!(g && g.obstacle);

  const key = (r, c) => r * SIZE + c;
  const rc = (k) => [Math.floor(k / SIZE), k % SIZE];
  const inside = (r, c) => r >= 0 && r < SIZE && c >= 0 && c < SIZE;

  // -4 = planet, -3 = black dwarf, -2 = empty / out of board, -1 = black hole (none of them match by class)
  function typeAt(grid, r, c) {
    const row = grid[r];
    const g = row && row[c];
    return g ? g.type : -2;
  }

  // hasMove: findPossibleMove for swaps, findPossibleTwist in twist mode.
  function createBoard(nTypes, rng, hasMove) {
    hasMove = hasMove || findPossibleMove;
    for (;;) {
      const grid = [];
      for (let r = 0; r < SIZE; r++) {
        grid.push([]);
        for (let c = 0; c < SIZE; c++) {
          let t;
          do {
            t = Math.floor(rng() * nTypes);
          } while (
            (c >= 2 && grid[r][c - 1].type === t && grid[r][c - 2].type === t) ||
            (r >= 2 && grid[r - 1][c].type === t && grid[r - 2][c].type === t)
          );
          grid[r].push(makeGem(t));
        }
      }
      if (hasMove(grid)) return grid;
    }
  }

  function findRuns(grid) {
    const runs = [];
    for (let r = 0; r < SIZE; r++) {
      let c = 0;
      while (c < SIZE) {
        const t = typeAt(grid, r, c);
        let e = c + 1;
        while (e < SIZE && typeAt(grid, r, e) === t) e++;
        if (t >= 0 && e - c >= 3) {
          const cells = [];
          for (let i = c; i < e; i++) cells.push([r, i]);
          runs.push({ dir: 'h', type: t, cells });
        }
        c = e;
      }
    }
    for (let c = 0; c < SIZE; c++) {
      let r = 0;
      while (r < SIZE) {
        const t = typeAt(grid, r, c);
        let e = r + 1;
        while (e < SIZE && typeAt(grid, e, c) === t) e++;
        if (t >= 0 && e - r >= 3) {
          const cells = [];
          for (let i = r; i < e; i++) cells.push([i, c]);
          runs.push({ dir: 'v', type: t, cells });
        }
        r = e;
      }
    }
    return runs;
  }

  // preferred: cells the player just swapped — specials are born there.
  function computeMatches(grid, preferred) {
    const runs = findRuns(grid);
    if (!runs.length) return null;

    const matched = new Set();
    const hRun = new Map();
    const vRun = new Map();
    runs.forEach((run, i) => {
      for (const [r, c] of run.cells) {
        const k = key(r, c);
        matched.add(k);
        (run.dir === 'h' ? hRun : vRun).set(k, i);
      }
    });

    const creates = [];
    const usedRuns = new Set();
    const taken = new Set();

    // L / T shapes -> neutron star (black hole if one arm is 5+)
    for (const [k, hi] of hRun) {
      if (!vRun.has(k)) continue;
      const vi = vRun.get(k);
      if (usedRuns.has(hi) || usedRuns.has(vi)) continue;
      usedRuns.add(hi);
      usedRuns.add(vi);
      taken.add(k);
      const [r, c] = rc(k);
      const longest = Math.max(runs[hi].cells.length, runs[vi].cells.length);
      creates.push({ r, c, type: runs[hi].type, special: longest >= 5 ? HOLE : NEUTRON });
    }

    const prefKeys = (preferred || []).map((p) => key(p.r, p.c));
    runs.forEach((run, i) => {
      const len = run.cells.length;
      if (usedRuns.has(i) || len < 4) return;
      const keys = run.cells.map(([r, c]) => key(r, c));
      let k = keys.find((x) => prefKeys.includes(x) && !taken.has(x));
      if (k === undefined) k = keys[Math.floor((len - 1) / 2)];
      if (taken.has(k)) k = keys.find((x) => !taken.has(x));
      if (k === undefined) return;
      taken.add(k);
      const [r, c] = rc(k);
      creates.push({
        r, c, type: run.type,
        special: len >= 5 ? HOLE : PULSAR,
        orient: len >= 5 ? null : run.dir,
      });
    });

    return { runs, matched, creates };
  }

  function mostCommonType(grid, exclude) {
    const counts = new Map();
    for (let r = 0; r < SIZE; r++) {
      for (let c = 0; c < SIZE; c++) {
        const t = typeAt(grid, r, c);
        if (t < 0 || (exclude && exclude.has(key(r, c)))) continue;
        counts.set(t, (counts.get(t) || 0) + 1);
      }
    }
    let best = -1;
    let bestN = 0;
    for (const [t, n] of counts) {
      if (n > bestN) {
        best = t;
        bestN = n;
      }
    }
    return best;
  }

  // Chain reactions: pulsars clear a line, neutron stars 3x3,
  // a black hole caught in a blast swallows the most common class.
  // Obstacles (black dwarfs, planets): a match next to one (cells in `matched`) is one hit, each neutron
  // blast is one hit, an active black hole swallows the obstacles next to it whole. A pulsar beam passes
  // black dwarfs and hits planets.
  // Returns cells to clear (destroyed obstacles included) and damage: key -> hits on surviving obstacles.
  function expandClears(grid, initial, skip, matched) {
    const cells = new Set(initial);
    const queue = [...cells];
    const done = new Set(skip || []);
    const effects = [];
    const damage = new Map();
    const add = (k) => {
      if (!cells.has(k)) {
        cells.add(k);
        queue.push(k);
      }
    };
    const obstacleAt = (k) => {
      const [r, c] = rc(k);
      return isObstacle(grid[r][c]) ? grid[r][c] : null;
    };
    const hit = (k) => {
      const d = obstacleAt(k);
      if (!d) return add(k);
      if (cells.has(k)) return;
      const hits = (damage.get(k) || 0) + 1;
      if (hits >= d.hp) {
        damage.delete(k);
        add(k);
      } else damage.set(k, hits);
    };
    const swallowNeighbours = (r, c) => {
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          if (!inside(r + dr, c + dc)) continue;
          const k = key(r + dr, c + dc);
          if (obstacleAt(k)) {
            damage.delete(k);
            add(k);
          }
        }
      }
    };
    const nextToMatch = new Set();
    for (const k of matched || []) {
      const [r, c] = rc(k);
      for (const [dr, dc] of [[0, 1], [1, 0], [0, -1], [-1, 0]]) {
        if (inside(r + dr, c + dc) && obstacleAt(key(r + dr, c + dc))) nextToMatch.add(key(r + dr, c + dc));
      }
    }
    for (const k of nextToMatch) hit(k);
    while (queue.length) {
      const k = queue.shift();
      if (done.has(k)) continue;
      done.add(k);
      const [r, c] = rc(k);
      const g = grid[r][c];
      if (!g) continue;
      if (g.special === PULSAR) {
        effects.push({ kind: 'pulsar', r, c, orient: g.orient });
        for (let i = 0; i < SIZE; i++) {
          const k2 = g.orient === 'v' ? key(i, c) : key(r, i);
          const o = obstacleAt(k2);
          if (!o) add(k2);
          else if (o.obstacle === PLANET) hit(k2);
        }
      } else if (g.special === NEUTRON) {
        effects.push({ kind: 'neutron', r, c });
        for (let dr = -1; dr <= 1; dr++) {
          for (let dc = -1; dc <= 1; dc++) {
            if (inside(r + dr, c + dc)) hit(key(r + dr, c + dc));
          }
        }
      } else if (g.special === HOLE) {
        const t = mostCommonType(grid, cells);
        effects.push({ kind: 'hole', r, c, type: t });
        swallowNeighbours(r, c);
        if (t >= 0) {
          for (let rr = 0; rr < SIZE; rr++) {
            for (let cc = 0; cc < SIZE; cc++) {
              if (typeAt(grid, rr, cc) === t) add(key(rr, cc));
            }
          }
        }
      }
    }
    return { cells, effects, damage };
  }

  // Clears a match found by computeMatches, with bonus chain reactions and hits on dwarfs next to it.
  function clearMatches(grid, m) {
    return expandClears(grid, m.matched, null, m.matched);
  }

  // Black hole swapped with a star: swallows every star of that class. Hole + hole: whole board.
  function holeActivation(grid, a, b) {
    const ga = grid[a.r][a.c];
    const gb = grid[b.r][b.c];
    const initial = new Set();
    const skip = [];
    const effects = [];
    if (ga.special === HOLE && gb.special === HOLE) {
      for (let r = 0; r < SIZE; r++) for (let c = 0; c < SIZE; c++) initial.add(key(r, c));
      skip.push(key(a.r, a.c), key(b.r, b.c));
      effects.push({ kind: 'nova', r: a.r, c: a.c });
    } else {
      const hole = ga.special === HOLE ? a : b;
      const other = hole === a ? b : a;
      const t = grid[other.r][other.c].type;
      initial.add(key(hole.r, hole.c));
      skip.push(key(hole.r, hole.c));
      for (let r = 0; r < SIZE; r++) {
        for (let c = 0; c < SIZE; c++) {
          if (typeAt(grid, r, c) === t) initial.add(key(r, c));
        }
      }
      effects.push({ kind: 'hole', r: hole.r, c: hole.c, type: t });
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          const r = hole.r + dr;
          const c = hole.c + dc;
          if (inside(r, c) && isObstacle(grid[r][c])) initial.add(key(r, c));
        }
      }
    }
    const exp = expandClears(grid, initial, skip);
    exp.effects.unshift(...effects);
    return exp;
  }

  function applyClear(grid, cells, creates, damage) {
    const removed = [];
    const damaged = [];
    for (const [k, hits] of damage || []) {
      const [r, c] = rc(k);
      const g = grid[r][c];
      if (!g || cells.has(k)) continue;
      g.hp -= hits;
      damaged.push({ gem: g, r, c });
    }
    for (const k of cells) {
      const [r, c] = rc(k);
      if (grid[r][c]) removed.push({ gem: grid[r][c], r, c });
      grid[r][c] = null;
    }
    const created = [];
    for (const cr of creates || []) {
      const g = cr.special === HOLE ? makeHole() : makeGem(cr.type, cr.special, cr.orient);
      grid[cr.r][cr.c] = g;
      created.push({ gem: g, r: cr.r, c: cr.c });
    }
    return { removed, created, damaged };
  }

  // keep (optional): { min, count(grid) }. When the board settles with fewer than `min` possible moves, the new stars
  // are drawn again, up to REFILL_TRIES times; the draw with the most moves stays. A board that still has matches is
  // left alone: the cascade goes on. One guaranteed move is not enough (FINDINGS.md): on a nearly dead board the
  // player passes less often than after a paid shuffle.
  const REFILL_TRIES = 40;
  function gravity(grid, nTypes, rng, keep) {
    const moves = [];
    for (let c = 0; c < SIZE; c++) {
      let write = SIZE - 1;
      for (let r = SIZE - 1; r >= 0; r--) {
        const g = grid[r][c];
        if (!g) continue;
        if (r !== write) {
          grid[write][c] = g;
          grid[r][c] = null;
          moves.push({ gem: g, fromR: r, toR: write, c, isNew: false });
        }
        write--;
      }
      const empty = write + 1;
      for (let r = write; r >= 0; r--) {
        const g = makeGem(Math.floor(rng() * nTypes));
        grid[r][c] = g;
        moves.push({ gem: g, fromR: r - empty, toR: r, c, isNew: true });
      }
    }
    const fresh = keep ? moves.filter((m) => m.isNew).map((m) => m.gem) : [];
    if (fresh.length && !findRuns(grid).length) {
      let n = keep.count(grid);
      let best = fresh.map((g) => g.type);
      for (let i = 0; i < REFILL_TRIES && n < keep.min; i++) {
        for (const g of fresh) g.type = Math.floor(rng() * nTypes);
        if (findRuns(grid).length) continue;
        const n2 = keep.count(grid);
        if (n2 > n) { n = n2; best = fresh.map((g) => g.type); }
      }
      fresh.forEach((g, i) => { g.type = best[i]; });
    }
    return moves;
  }

  function createsMatchAt(grid, r, c) {
    const t = typeAt(grid, r, c);
    if (t < 0) return false;
    let n = 1;
    for (let i = c - 1; typeAt(grid, r, i) === t; i--) n++;
    for (let i = c + 1; typeAt(grid, r, i) === t; i++) n++;
    if (n >= 3) return true;
    n = 1;
    for (let i = r - 1; typeAt(grid, i, c) === t; i--) n++;
    for (let i = r + 1; typeAt(grid, i, c) === t; i++) n++;
    return n >= 3;
  }

  function swap(grid, a, b) {
    const t = grid[a.r][a.c];
    grid[a.r][a.c] = grid[b.r][b.c];
    grid[b.r][b.c] = t;
  }

  function allPossibleMoves(grid) {
    const moves = [];
    for (let r = 0; r < SIZE; r++) {
      for (let c = 0; c < SIZE; c++) {
        for (const [dr, dc] of [[0, 1], [1, 0]]) {
          const r2 = r + dr;
          const c2 = c + dc;
          if (!inside(r2, c2)) continue;
          const a = { r, c };
          const b = { r: r2, c: c2 };
          if (isObstacle(grid[r][c]) || isObstacle(grid[r2][c2])) continue;
          if (grid[r][c].special === HOLE || grid[r2][c2].special === HOLE) {
            moves.push([a, b]);
            continue;
          }
          swap(grid, a, b);
          const ok = createsMatchAt(grid, r, c) || createsMatchAt(grid, r2, c2);
          swap(grid, a, b);
          if (ok) moves.push([a, b]);
        }
      }
    }
    return moves;
  }

  function findPossibleMove(grid) {
    const all = allPossibleMoves(grid);
    return all.length ? all[0] : null;
  }

  // ---------- twist mode: a 2x2 block (top-left r, c) turns clockwise ----------
  // Cells of the block in clockwise order: top-left, top-right, bottom-right, bottom-left.
  function twistCells(r, c) {
    return [{ r, c }, { r, c: c + 1 }, { r: r + 1, c: c + 1 }, { r: r + 1, c }];
  }
  // A block with a black dwarf in it does not turn.
  function canTwist(grid, r, c) {
    if (!inside(r, c) || !inside(r + 1, c + 1)) return false;
    return twistCells(r, c).every((p) => grid[p.r][p.c] && !isObstacle(grid[p.r][p.c]));
  }
  // dir 1 = clockwise (each star moves to the next cell), -1 = back.
  function twist(grid, r, c, dir) {
    const cells = twistCells(r, c);
    const gems = cells.map((p) => grid[p.r][p.c]);
    const shift = dir === -1 ? 1 : 3;
    cells.forEach((p, i) => { grid[p.r][p.c] = gems[(i + shift) % 4]; });
  }
  // After a twist: a black hole in the block swallows the class of the star that took its old cell
  // (another black hole there: the whole board). Returns the clear, or null without a black hole.
  function twistHole(grid, r, c) {
    const cells = twistCells(r, c);
    for (let i = 0; i < 4; i++) {
      const p = cells[i];
      if (grid[p.r][p.c].special === HOLE) return holeActivation(grid, p, cells[(i + 3) % 4]);
    }
    return null;
  }
  // Every block whose twist makes a match (or holds a black hole), as its 4 cells in clockwise order.
  function allPossibleTwists(grid) {
    const out = [];
    for (let r = 0; r < SIZE - 1; r++) {
      for (let c = 0; c < SIZE - 1; c++) {
        if (!canTwist(grid, r, c)) continue;
        const cells = twistCells(r, c);
        if (cells.some((p) => grid[p.r][p.c].special === HOLE)) {
          out.push(cells);
          continue;
        }
        twist(grid, r, c, 1);
        const ok = cells.some((p) => createsMatchAt(grid, p.r, p.c));
        twist(grid, r, c, -1);
        if (ok) out.push(cells);
      }
    }
    return out;
  }
  function findPossibleTwist(grid) {
    const all = allPossibleTwists(grid);
    return all.length ? all[0] : null;
  }

  // Obstacles stay where they are; only the stars move.
  function shuffle(grid, rng, hasMove) {
    hasMove = hasMove || findPossibleMove;
    const cells = [];
    for (let r = 0; r < SIZE; r++) for (let c = 0; c < SIZE; c++) if (!isObstacle(grid[r][c])) cells.push([r, c]);
    const gems = cells.map(([r, c]) => grid[r][c]);
    for (let attempt = 0; attempt < 300; attempt++) {
      for (let i = gems.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [gems[i], gems[j]] = [gems[j], gems[i]];
      }
      cells.forEach(([r, c], i) => { grid[r][c] = gems[i]; });
      if (!findRuns(grid).length && hasMove(grid)) return true;
    }
    return false;
  }

  // Puts obstacles on random cells, never two side by side, then makes sure a move exists.
  // counts: { dwarfs, planets }. Returns how many were placed.
  function placeObstacles(grid, counts, rng, hasMove) {
    hasMove = hasMove || findPossibleMove;
    const todo = [];
    for (let i = 0; i < (counts.dwarfs || 0); i++) todo.push(makeDwarf);
    for (let i = 0; i < (counts.planets || 0); i++) todo.push(() => makePlanet(rng));
    const cells = [];
    for (let r = 0; r < SIZE; r++) for (let c = 0; c < SIZE; c++) if (!isObstacle(grid[r][c]) && !grid[r][c].special) cells.push({ r, c });
    for (let i = cells.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [cells[i], cells[j]] = [cells[j], cells[i]];
    }
    let placed = 0;
    for (const { r, c } of cells) {
      if (placed >= todo.length) break;
      const near = [[0, 1], [1, 0], [0, -1], [-1, 0]].some(([dr, dc]) => inside(r + dr, c + dc) && isObstacle(grid[r + dr][c + dc]));
      if (near) continue;
      grid[r][c] = todo[placed]();
      placed++;
    }
    if (!hasMove(grid)) shuffle(grid, rng, hasMove);
    return placed;
  }

  function placeDwarfs(grid, n, rng, hasMove) {
    return placeObstacles(grid, { dwarfs: n }, rng, hasMove);
  }

  // kind: DWARF, PLANET, or none for every obstacle.
  function countObstacles(grid, kind) {
    let n = 0;
    for (const row of grid) for (const g of row) if (isObstacle(g) && (!kind || g.obstacle === kind)) n++;
    return n;
  }
  const countDwarfs = (grid) => countObstacles(grid, DWARF);
  const countPlanets = (grid) => countObstacles(grid, PLANET);

  // Specials left on the board when a level is won travel to the next level.
  function collectSpecials(grid) {
    const out = [];
    for (const row of grid) {
      for (const g of row) {
        if (g && g.special) out.push({ special: g.special, type: g.type, orient: g.orient });
      }
    }
    return out;
  }

  // Puts carried specials on random cells of a fresh board. A special keeps its star class
  // when that does not create a ready-made match (and the class exists on this level);
  // otherwise it takes the class of the cell it lands on. hasMove: as in createBoard. Returns the cells holding specials.
  function placeSpecials(grid, specials, nTypes, rng, hasMove) {
    hasMove = hasMove || findPossibleMove;
    const free = [];
    for (let r = 0; r < SIZE; r++) for (let c = 0; c < SIZE; c++) if (!isObstacle(grid[r][c])) free.push({ r, c });
    for (let i = free.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [free[i], free[j]] = [free[j], free[i]];
    }
    for (const sp of specials) {
      if (!free.length) break;
      const hole = sp.special === HOLE;
      let type = hole ? -1 : sp.type >= 0 && sp.type < nTypes ? sp.type : Math.floor(rng() * nTypes);
      let idx = -1;
      for (let i = 0; i < free.length && idx < 0; i++) {
        const { r, c } = free[i];
        if (hole) { idx = i; break; }
        const old = grid[r][c];
        grid[r][c] = { type };
        if (!createsMatchAt(grid, r, c)) idx = i;
        grid[r][c] = old;
      }
      if (idx < 0) {
        idx = 0;
        type = grid[free[0].r][free[0].c].type;
      }
      const { r, c } = free.splice(idx, 1)[0];
      grid[r][c] = hole ? makeHole() : makeGem(type, sp.special, sp.orient);
    }
    if (!hasMove(grid)) shuffle(grid, rng, hasMove);
    const cells = [];
    for (let r = 0; r < SIZE; r++) for (let c = 0; c < SIZE; c++) if (grid[r][c].special) cells.push({ r, c });
    return cells;
  }

  function scoreFor(clearedCount, runs, combo) {
    let pts = clearedCount * 10;
    for (const run of runs || []) {
      if (run.cells.length >= 4) pts += (run.cells.length - 3) * 30;
    }
    return pts * combo;
  }

  // Timed levels: seconds won by one step of a cascade. A combo step (x2 and further) and a step that sets off
  // a bonus (pulsar, neutron star, black hole) give 1 s each; one move wins at most TIME_BONUS_MAX seconds.
  const TIME_BONUS_MAX = 3;
  // The clock starts this much lower, which keeps timed levels as hard as their neighbours. Chapters with only a high
  // target are played for bonuses, so they win more time back and start lower still.
  const TIME_BONUS_CUT = 5;
  const TIME_BONUS_CUT_SCORE = 15;
  function timeBonus(combo, effects, won) {
    return Math.min(TIME_BONUS_MAX - won, (combo >= 2 ? 1 : 0) + (effects.length ? 1 : 0));
  }

  // Level design: more star classes = fewer cascades = harder.
  // Targets calibrated with tools/balance.js (a random-move player clears early levels easily,
  // later levels need the player to aim for pulsars, neutron stars and black holes).
  // From level 31 black dwarfs join the board (2, rising to 6): the level needs the points
  // and every dwarf broken, so these levels get extra moves and a lower points target.
  // From level 61 planets (4, rising to 8) take over, from 71 with black dwarfs again (1 to 3).
  // Levels 100-199: chapters of 10 levels, one theme each. A chapter starts easier than the end of the
  // previous one and gets harder level by level (k = 0-9); later chapters are a little harder overall (c = 0-9).
  // planets: only planets, many of them; dwarfs: only black dwarfs; score: no obstacles, a high target;
  // mixed: planets and black dwarfs. Calibrated with tools/balance.js.
  const CHAPTER_THEMES = ['planets', 'dwarfs', 'score', 'mixed', 'planets', 'dwarfs', 'score', 'mixed', 'planets', 'mixed'];
  const CHAPTERS = {
    // difficulty: at the start of the first chapter of the theme; step: added per level within a chapter
    planets: { obstacles: (k) => ({ dwarfs: 0, planets: 6 + Math.floor(k / 3) }), difficulty: 0.95, step: 0.02 },
    dwarfs: { obstacles: (k) => ({ dwarfs: 3 + Math.floor(k / 4), planets: 0 }), difficulty: 0.8, step: 0.02 },
    score: { obstacles: () => ({ dwarfs: 0, planets: 0 }), difficulty: 1.4, step: 0.04 },
    mixed: { obstacles: (k) => ({ dwarfs: 2 + Math.floor(k / 5), planets: 4 + Math.floor(k / 4) }), difficulty: 1.0, step: 0.02 },
  };
  const CHAPTER_RISE = 0.025; // difficulty added per chapter
  function chapterOf(n) {
    if (n < 100) return null;
    const c = Math.floor((n - 100) / 10);
    return { c, k: (n - 100) % 10, theme: CHAPTER_THEMES[c] };
  }
  function obstaclesFor(n) {
    if (n <= 30) return { dwarfs: 0, planets: 0 };
    if (n <= 60) return { dwarfs: Math.min(6, 2 + Math.floor((n - 31) / 6)), planets: 0 };
    const ch = chapterOf(n);
    if (ch) return CHAPTERS[ch.theme].obstacles(ch.k);
    return {
      dwarfs: n <= 70 ? 0 : Math.min(3, 1 + Math.floor((n - 71) / 10)),
      planets: Math.min(8, 4 + Math.floor((n - 61) / 8)),
    };
  }
  // Planet levels: moves = base + half a move per planet + 1 per dwarf; the target rises a little every level.
  const PLANET_MOVES_BASE = 16;
  const PLANET_DIFFICULTY = 0.8;
  const PLANET_DIFFICULTY_STEP = 0.008;
  function levelConfig(n) {
    const types = n <= 3 ? 5 : n <= 8 ? 6 : 7;
    const { dwarfs, planets } = obstaclesFor(n);
    let moves = Math.max(16, 26 - Math.floor((n - 1) / 2));
    const perMove = types === 5 ? 153 : types === 6 ? 86 : 63; // avg random-move score
    let difficulty = Math.min(1.1, 0.45 + (n - 1) * 0.03);
    const ch = chapterOf(n);
    if (ch) {
      // the same move budget as levels 31-99: half a move per planet, one per dwarf
      moves = 16 + Math.ceil(planets / 2) + dwarfs;
      const th = CHAPTERS[ch.theme];
      difficulty = th.difficulty + ch.k * th.step + ch.c * CHAPTER_RISE;
    } else if (planets) {
      moves = PLANET_MOVES_BASE + Math.ceil(planets / 2) + dwarfs;
      difficulty = PLANET_DIFFICULTY + (n - 61) * PLANET_DIFFICULTY_STEP;
    } else if (dwarfs) {
      moves = 16 + dwarfs; // 18-22
      difficulty = 0.8; // calibrated with tools/balance.js
    }
    // From level 16 every even level is timed: unlimited moves, 4 s per move of the budget (60-90 s).
    // The clock stops during animations, so `time` is thinking time only. The target assumes
    // one move per SECONDS_PER_MOVE; for timed levels `moves` is that equivalent (used by the simulation).
    // Obstacle levels get 3 s per move: extra moves would make the fixed number of obstacles too easy.
    const timed = n >= 16 && n % 2 === 0;
    const perBudgetMove = dwarfs || planets ? 3 : 4;
    const time = timed ? Math.min(90, Math.max(60, Math.round((moves * perBudgetMove) / 5) * 5)) : 0;
    if (timed) moves = Math.floor(time / SECONDS_PER_MOVE);
    const target = Math.round((perMove * moves * difficulty) / 50) * 50;
    // From level 10 the player finds moves alone: no idle hint, and the hint button costs points.
    const autoHint = n <= 9;
    const hintCost = autoHint ? 0 : 50;
    // Up to level 20 a board with no moves is shuffled for free. From 21 the player chooses:
    // shuffle for shuffleCost (moves, or seconds on timed levels; only with at least shuffleMin left) or give up.
    const autoShuffle = n <= 20;
    const shuffleCost = time ? 10 : 2;
    const shuffleMin = time ? 15 : 3;
    // Levels 91-99 have the most obstacles and used to run out of moves in 35-45% of games: there the falling stars
    // leave at least this many possible moves (see gravity). Six keeps the pass rate where it was.
    const keepMoves = n >= 91 && n <= 99 ? 6 : 0;
    return { level: n, chapter: ch ? ch.theme : null, keepMoves, types, moves, time: time && time - (ch && ch.theme === 'score' ? TIME_BONUS_CUT_SCORE : TIME_BONUS_CUT), target, dwarfs, planets, autoHint, hintCost, autoShuffle, shuffleCost, shuffleMin };
  }

  // Spin levels (1-99): the player turns 2x2 blocks instead of swapping. Levels 1-30 follow the
  // main-mode rules (timed even levels from 16, paid shuffle from 21), targets scaled by
  // SPIN_TARGET (tools/balance.js spin). Levels 31-99 are calibrated separately: in twist mode
  // blocks with obstacles cannot turn at all, so inherited main-mode configs run ~5-15pp harder
  // (greedy pass rate). The table below was tuned with a sharded simulation harness to a smooth
  // descent: S31 ~81% -> S99 ~38%, no level below 30% for an aiming player, no reset at 61.
  // [from, to, dwarfs, planets, moves, difficulty] — null = keep the main-mode value.
  const SPIN_LEVELS = [
    [31, 31, 2, null, 27, null], // S31: odd level, no timed clamp — small edge buffer over S30
    [32, 36, 2, null, 26, null], // dwarf ramp: fewer dwarfs early, generous budget
    [37, 40, 3, null, 26, null],
    [41, 44, 3, null, 24, null],
    [45, 50, 4, null, 26, null], // 4 dwarfs are heavy in twist mode: budget goes back up
    [51, 60, 4, null, 25, null],
    [61, 70, null, 7, null, 0.93], // planets are HP 1 and easy here: flat 7, target carries the ramp
    // 71-80: main-mode config measured on target (58 -> 54%); they only get keepMoves and its extra moves below
    [81, 90, null, null, 24, 0.95], // main-mode cliff at 81 smoothed with extra moves
    [91, 95, null, null, 26, 0.9],
    [96, 98, null, null, 26, 0.85],
    [99, 99, null, null, 26, 0.81], // final level lands ~38%, centered in the 33-43% band
  ];
  const SPIN_TARGET = 1;
  // Levels 31-99 keep at least 6 possible turns on the board (keepMoves, on the main map only from 91): without it 35-70%
  // of games ran out of moves. That alone costs levels with a move limit 2-10 points of pass rate (the paid shuffle gave
  // a better board), so they get extra moves: more where black dwarfs weigh more than planets.
  const spinExtraMoves = (n) => (n <= 60 || n >= 91 ? 4 : 2);
  function spinLevelConfig(n) {
    const cfg = levelConfig(n);
    cfg.spin = true;
    const seg = SPIN_LEVELS.find(([from, to]) => n >= from && n <= to);
    if (seg) {
      const [, , dwarfs, planets, moves, difficulty] = seg;
      if (dwarfs !== null) cfg.dwarfs = dwarfs;
      if (planets !== null) cfg.planets = planets;
      const obstacles = cfg.dwarfs || cfg.planets;
      if (moves !== null) {
        if (cfg.time) {
          // timed level: same conversion as levelConfig (3 s per move with obstacles, 4 without)
          const time = Math.min(90, Math.max(60, Math.round((moves * (obstacles ? 3 : 4)) / 5) * 5));
          cfg.moves = Math.floor(time / SECONDS_PER_MOVE);
          cfg.time = time - TIME_BONUS_CUT;
        } else cfg.moves = moves;
      }
      if (difficulty !== null) {
        const perMove = cfg.types === 5 ? 153 : cfg.types === 6 ? 86 : 63; // avg random-move score
        cfg.target = Math.round((perMove * cfg.moves * difficulty) / 50) * 50;
      }
    }
    cfg.target = Math.round((cfg.target * SPIN_TARGET) / 50) * 50;
    if (n >= 31) cfg.keepMoves = 6;
    if (cfg.keepMoves && !cfg.time) cfg.moves += spinExtraMoves(n); // after the target, which stays
    return cfg;
  }

  // Infinity mode: one board, endless waves. A wave needs `target` points scored during it and every
  // black dwarf broken; clearing it adds `bonusMoves` to the moves left. The run ends when moves run out.
  const INFINITY_START_MOVES = 20;
  function infinityWave(w) {
    const types = w <= 2 ? 6 : 7;
    const dwarfs = w < 3 ? 0 : Math.min(6, 1 + Math.floor((w - 3) / 2));
    const target = Math.min(1500, 500 + (w - 1) * 100);
    const bonusMoves = 10 + dwarfs;
    return { wave: w, types, target, dwarfs, bonusMoves, autoHint: false, hintCost: 50 };
  }

  // One step of a turn: what the matches clear (on the first step a black hole may do it instead), the bonuses they
  // leave behind and the points. combo: 1 for the first step. Returns null when the board is still.
  function turnStep(grid, combo, swapCells, holeClear) {
    if (combo === 1 && holeClear) return { exp: holeClear, creates: [], points: scoreFor(holeClear.cells.size, [], 1) };
    const m = computeMatches(grid, combo === 1 ? swapCells : null);
    if (!m) return null;
    const exp = clearMatches(grid, m);
    return { exp, creates: m.creates, points: scoreFor(exp.cells.size, m.runs, combo) };
  }

  // A board without a move: shuffled, or drawn again with the same obstacles when no order of its stars gives a move.
  // Returns the grid to play on.
  function unstick(grid, nTypes, rng, hasMove) {
    if (shuffle(grid, rng, hasMove)) return grid;
    const left = { dwarfs: countDwarfs(grid), planets: countPlanets(grid) };
    const fresh = createBoard(nTypes, rng, hasMove);
    if (left.dwarfs || left.planets) placeObstacles(fresh, left, rng, hasMove);
    return fresh;
  }

  // Daily challenge: Infinity on a board drawn from the date, the same for everyone. The day is a number like 20261225,
  // in the player's own time, and it is also the seed of every draw in the game. The same moves always give the same result.
  const dailyDay = (date) => date.getFullYear() * 10000 + (date.getMonth() + 1) * 100 + date.getDate();
  // The saved result { day, best, wave, top } after a game: best and wave of one day, top = the best score of any day.
  function dailyResult(old, day, score, wave) {
    const today = old.day === day ? old : { best: 0, wave: 0 };
    return { day, best: Math.max(today.best, score), wave: Math.max(today.wave, wave), top: Math.max(old.top, score) };
  }

  // A combo this long is shown again in slow motion (board.js): once in 2 to 4 daily games.
  const REPLAY_COMBO = 5;

  // Plays a whole Infinity game from its seed. moves: pairs of cells [a, b] to swap, or 'hint' for a paid hint.
  // The game in board.js draws in the same order; tools/browser-test.py compares the two.
  function replayInfinity(seed, moves) {
    const rng = mulberry32(seed);
    const s = { wave: 1, moves: INFINITY_START_MOVES, score: 0, base: 0, over: false };
    let cfg = infinityWave(1);
    s.grid = createBoard(cfg.types, rng);
    for (const move of moves) {
      if (s.over) throw new Error('a move after the end');
      if (move === 'hint') {
        if (s.score - s.base < cfg.hintCost) throw new Error('no points for a hint');
        s.score -= cfg.hintCost;
        continue;
      }
      const [a, b] = move;
      if (!inside(a.r, a.c) || !inside(b.r, b.c) || Math.abs(a.r - b.r) + Math.abs(a.c - b.c) !== 1) throw new Error('not neighbours');
      const pair = [s.grid[a.r][a.c], s.grid[b.r][b.c]];
      if (pair.some(isObstacle)) throw new Error('an obstacle does not move');
      swap(s.grid, a, b);
      const hole = pair.some((g) => g.special === HOLE) ? holeActivation(s.grid, a, b) : null;
      if (!hole && !computeMatches(s.grid, [a, b])) throw new Error('no match');
      s.moves--;
      for (let combo = 1, step; (step = turnStep(s.grid, combo, [a, b], hole)); combo++) {
        s.score += step.points;
        applyClear(s.grid, step.exp.cells, step.creates, step.exp.damage);
        gravity(s.grid, cfg.types, rng);
      }
      if (s.score - s.base >= cfg.target && !countObstacles(s.grid)) {
        s.moves += cfg.bonusMoves;
        s.base = s.score;
        cfg = infinityWave(++s.wave);
        if (cfg.dwarfs) placeDwarfs(s.grid, cfg.dwarfs, rng);
      }
      if (s.moves <= 0) s.over = true;
      else if (!findPossibleMove(s.grid)) s.grid = unstick(s.grid, cfg.types, rng);
    }
    return s;
  }

  // Endless spin: the same endless waves on one board, but the player turns 2x2 blocks instead of swapping.
  // tools/balance.js: a random twist scores about as much as a random swap (~65 vs ~63 points with
  // 7 classes), so the waves keep the infinity targets.
  const SPIN_START_MOVES = 20;
  function spinWave(w) {
    return infinityWave(w);
  }

  // ---------- comet mode: a bubble-shooter on a hex grid ----------
  // Rows alternate 8 and 7 cells; odd rows sit half a cell to the right. Units: 1 = star diameter.
  // The ceiling sits `top` rows down (it lowers every cfg.dropEvery shots); row r is drawn at screen row top + r.
  // A star at screen row COMET_DEATH or lower loses the level. The launcher sits below that line.
  const COMET_COLS = 8;
  const COMET_ROWS = 14; // storage; only screen rows < COMET_DEATH are safe
  const COMET_DEATH = 11;
  const COMET_ROW_H = Math.sqrt(3) / 2;
  const COMET_LAUNCH = { x: COMET_COLS / 2, y: COMET_DEATH * COMET_ROW_H + 1.1 };
  const COMET_HEIGHT = COMET_LAUNCH.y + 0.9; // field height in star diameters
  const COMET_LEVEL_COUNT = 99;
  const COMET_HIT = 0.8; // a flying star sticks when it comes this close to a star (slightly forgiving)
  const COMET_PAR = 0.5; // shots per starting star for 3 stars (tools/balance.js comet)

  // b.odd: 1 when row 0 is a short row. It flips every time a row is added at the top (endless game), so the
  // stars already on the board keep their columns. Levels never add rows: odd is 0 there.
  const cometRowLen = (r, odd = 0) => ((r + odd) % 2 ? COMET_COLS - 1 : COMET_COLS);
  const cometInside = (r, c, odd) => r >= 0 && r < COMET_ROWS && c >= 0 && c < cometRowLen(r, odd);
  function cometCenter(b, r, c) {
    return { x: c + 0.5 + ((r + b.odd) % 2) * 0.5, y: (b.top + r) * COMET_ROW_H + 0.5 };
  }
  function cometNeighbours(r, c, odd = 0) {
    const d = (r + odd) % 2 ? [0, 1] : [-1, 0]; // columns of the touching cells in the rows above and below
    const out = [[r, c - 1], [r, c + 1]];
    for (const dr of [-1, 1]) for (const dc of d) out.push([r + dr, c + dc]);
    return out.filter(([rr, cc]) => cometInside(rr, cc, odd));
  }

  // Levels 31-99: six classes, eight rows, a ceiling drop every 5-6 shots, black dwarfs as the main knob.
  // Calibrated with the "aimer with error" simulation (tools/balance.js). The single-level dips (notches)
  // rescue hard board seeds, which make some levels far harder than their neighbours (see FINDINGS.md).
  const COMET_LATE = [
    [31, 42, 6, 2],
    [43, 46, 5, 1], [47, 50, 5, 2], [51, 54, 5, 3], [55, 55, 5, 4],
    [56, 56, 5, 2], // notch
    [57, 58, 5, 4],
    [59, 62, 6, 3],
    [63, 63, 6, 2], // notch
    [64, 65, 6, 3],
    [66, 68, 6, 4],
    [69, 69, 6, 0], // notch
    [70, 72, 6, 4],
    [73, 75, 6, 2], // notch
    [76, 82, 6, 5],
    [83, 83, 6, 3], // notch
    [84, 86, 6, 5],
    [87, 87, 6, 6],
    [88, 88, 6, 4], // notch
    [89, 89, 6, 6],
    [90, 90, 6, 3], // notch
    [91, 91, 6, 6],
    [92, 95, 6, 3], // notch stretch
    [96, 98, 6, 5],
    [99, 99, 5, 7],
  ];

  // Levels: more classes, more rows, a faster ceiling; black dwarfs (never match, fall only when cut off) from 16.
  function cometLevelConfig(n) {
    if (n >= 31) {
      const seg = COMET_LATE.find(([from, to]) => n >= from && n <= to);
      return { level: n, comet: true, types: 6, rows: 8, dropEvery: seg[2], dwarfs: seg[3], seed: n * 7919 + 13 };
    }
    const types = n <= 4 ? 4 : n <= 14 ? 5 : 6;
    const rows = Math.min(8, 4 + Math.floor((n - 1) / 5));
    const dropEvery = Math.max(6, 10 - Math.floor((n - 1) / 6));
    const dwarfs = n < 16 ? 0 : Math.min(5, 1 + Math.floor((n - 16) / 4));
    return { level: n, comet: true, types, rows, dropEvery, dwarfs, seed: n * 7919 + 13 };
  }

  // The same level always has the same layout (seeded). Stars come in small clumps of one class.
  function createCometBoard(cfg, rng) {
    rng = rng || mulberry32(cfg.seed);
    const rows = [];
    for (let r = 0; r < COMET_ROWS; r++) rows.push(new Array(cometRowLen(r)).fill(null));
    const b = { rows, top: 0, odd: 0 };
    for (let r = 0; r < cfg.rows; r++) {
      for (let c = 0; c < cometRowLen(r); c++) {
        const near = cometNeighbours(r, c).map(([rr, cc]) => rows[rr][cc]).filter((g) => g && g.type >= 0);
        const t = near.length && rng() < 0.45 ? near[Math.floor(rng() * near.length)].type : Math.floor(rng() * cfg.types);
        rows[r][c] = makeGem(t);
      }
    }
    // dwarfs in the lower half of the layout, so cutting them loose is possible
    const spots = [];
    for (let r = Math.floor(cfg.rows / 2); r < cfg.rows; r++) for (let c = 0; c < cometRowLen(r); c++) spots.push([r, c]);
    for (let i = 0; i < (cfg.dwarfs || 0) && spots.length; i++) {
      const [r, c] = spots.splice(Math.floor(rng() * spots.length), 1)[0];
      rows[r][c] = makeDwarf();
    }
    return b;
  }

  function cometCells(b) {
    const out = [];
    b.rows.forEach((row, r) => row.forEach((g, c) => { if (g) out.push({ r, c, gem: g }); }));
    return out;
  }
  // Star classes still on the board: the launcher only loads these.
  function cometTypesLeft(b) {
    const set = new Set();
    for (const { gem } of cometCells(b)) if (gem.type >= 0) set.add(gem.type);
    return [...set].sort((a, c) => a - c);
  }
  // Lowest screen row in use (-1 when empty).
  function cometLowest(b) {
    let low = -1;
    for (const { r } of cometCells(b)) low = Math.max(low, b.top + r);
    return low;
  }

  // Flight of a star shot at `angle` (radians, 0 = right, PI/2 = straight up) from the launcher.
  // Bounces off the side walls. Returns the turning points and the cell where the star sticks.
  function cometTrace(b, angle) {
    let x = COMET_LAUNCH.x;
    let y = COMET_LAUNCH.y;
    let dx = Math.cos(angle);
    const dy = -Math.sin(angle);
    const points = [{ x, y }];
    const step = 0.05;
    const ceil = b.top * COMET_ROW_H + 0.5;
    for (let i = 0; i < 4000; i++) {
      x += dx * step;
      y += dy * step;
      if (x < 0.5) { x = 1 - x; dx = -dx; points.push({ x: 0.5, y }); }
      if (x > COMET_COLS - 0.5) { x = 2 * (COMET_COLS - 0.5) - x; dx = -dx; points.push({ x: COMET_COLS - 0.5, y }); }
      let hit = y <= ceil;
      if (!hit) {
        const rr = Math.round((y - 0.5) / COMET_ROW_H) - b.top;
        for (let r = rr - 1; r <= rr + 1 && !hit; r++) {
          if (r < 0 || r >= COMET_ROWS) continue;
          for (let c = 0; c < cometRowLen(r, b.odd) && !hit; c++) {
            if (!b.rows[r][c]) continue;
            const p = cometCenter(b, r, c);
            if ((p.x - x) ** 2 + (p.y - y) ** 2 < COMET_HIT * COMET_HIT) hit = true;
          }
        }
      }
      if (hit) {
        const cell = cometSnap(b, x, y);
        if (cell) points.push(cometCenter(b, cell.r, cell.c));
        return { points, cell };
      }
    }
    return { points, cell: null };
  }
  // Nearest empty cell to (x, y) that touches the ceiling or another star.
  function cometSnap(b, x, y) {
    let best = null;
    let bestD = Infinity;
    for (let r = 0; r < COMET_ROWS; r++) {
      for (let c = 0; c < cometRowLen(r, b.odd); c++) {
        if (b.rows[r][c]) continue;
        if (r > 0 && !cometNeighbours(r, c, b.odd).some(([rr, cc]) => b.rows[rr][cc])) continue;
        const p = cometCenter(b, r, c);
        const d = (p.x - x) ** 2 + (p.y - y) ** 2;
        if (d < bestD) { bestD = d; best = { r, c }; }
      }
    }
    return best;
  }

  // Puts `gem` on (r, c). 3+ connected stars of its class pop; then every star no longer hanging from the
  // ceiling falls (black dwarfs too). Mutates the board. Returns the popped and the fallen cells.
  function cometPlace(b, r, c, gem) {
    b.rows[r][c] = gem;
    const popped = [];
    if (gem.type >= 0) {
      const seen = new Set([key(r, c)]);
      const queue = [[r, c]];
      const group = [];
      while (queue.length) {
        const [qr, qc] = queue.pop();
        group.push([qr, qc]);
        for (const [nr, nc] of cometNeighbours(qr, qc, b.odd)) {
          const g = b.rows[nr][nc];
          if (g && g.type === gem.type && !seen.has(key(nr, nc))) { seen.add(key(nr, nc)); queue.push([nr, nc]); }
        }
      }
      if (group.length >= 3) {
        for (const [gr, gc] of group) {
          popped.push({ r: gr, c: gc, gem: b.rows[gr][gc] });
          b.rows[gr][gc] = null;
        }
      }
    }
    return { popped, fallen: cometFall(b) };
  }
  // Takes every star that no longer hangs from the ceiling off the board (black dwarfs too) and returns those cells.
  function cometFall(b) {
    const held = new Set();
    const queue = [];
    b.rows[0].forEach((g, cc) => { if (g) { held.add(key(0, cc)); queue.push([0, cc]); } });
    while (queue.length) {
      const [qr, qc] = queue.pop();
      for (const [nr, nc] of cometNeighbours(qr, qc, b.odd)) {
        if (b.rows[nr][nc] && !held.has(key(nr, nc))) { held.add(key(nr, nc)); queue.push([nr, nc]); }
      }
    }
    const fallen = [];
    for (const cell of cometCells(b)) {
      if (held.has(key(cell.r, cell.c))) continue;
      fallen.push(cell);
      b.rows[cell.r][cell.c] = null;
    }
    // no star class left: the remaining black dwarfs fall as well
    if (!cometTypesLeft(b).length) {
      for (const cell of cometCells(b)) { fallen.push(cell); b.rows[cell.r][cell.c] = null; }
    }
    return fallen;
  }
  // 10 points per popped star; fallen stars double with every 4 of them.
  function cometScore(popped, fallen) {
    return popped * 10 + fallen * 20 * (1 + Math.floor(fallen / 4));
  }
  // Stars: 3 at most par shots (COMET_PAR per starting star), 2 at most 1.4 x par.
  function cometPar(b) {
    return Math.ceil(cometCells(b).filter((x) => x.gem.type >= 0).length * COMET_PAR);
  }

  // Endless comet: a row of stars is pushed in from the top every `dropEvery` shots, until the stars reach the red
  // line. n = rows added so far. The classes, the pace and the black dwarfs grow with n (tools/balance.js comet endless).
  const COMET_START_ROWS = 5;
  function cometEndlessConfig(n) {
    return {
      endless: true, rows: COMET_START_ROWS,
      types: n < 4 ? 4 : n < 12 ? 5 : 6,
      dropEvery: Math.max(3, 6 - Math.floor(n / 8)),
      dwarfChance: n < 10 ? 0 : Math.min(0.12, 0.04 + (n - 10) * 0.002), // for every cell of a new row
    };
  }
  // Pushes a new row in at the top. Everything else moves one row down, in the same column.
  function cometAddRow(b, cfg, rng) {
    b.rows.pop(); // storage below the red line, always empty while the game is on
    b.odd = 1 - b.odd;
    b.rows.unshift(new Array(cometRowLen(0, b.odd)).fill(null));
    const row = b.rows[0];
    for (let c = 0; c < row.length; c++) {
      if (rng() < cfg.dwarfChance) { row[c] = makeDwarf(); continue; }
      const near = [...(c ? [row[c - 1]] : []), ...cometNeighbours(0, c, b.odd).filter(([rr]) => rr === 1).map(([rr, cc]) => b.rows[rr][cc])]
        .filter((g) => g && g.type >= 0);
      row[c] = makeGem(near.length && rng() < 0.35 ? near[Math.floor(rng() * near.length)].type : Math.floor(rng() * cfg.types));
    }
    return row;
  }
  // A big clear loads a bonus into the launcher as the next star: enough stars gone in one shot give a pulsar,
  // a lot of them a black hole.
  const COMET_PULSAR_AT = 8;
  const COMET_HOLE_AT = 14;
  const COMET_EMPTY_POINTS = 200; // for clearing the whole board; COMET_EMPTY_ROWS new rows follow at once
  const COMET_EMPTY_ROWS = 3;
  function cometBonus(gone) {
    return gone >= COMET_HOLE_AT ? HOLE : gone >= COMET_PULSAR_AT ? PULSAR : null;
  }
  // A bonus star reaches (r, c). Pulsar: its beam clears the row of the star it hit, not its own: a shot from below stops
  // in the empty row under the stars. Black dwarfs let the beam through. Black hole: swallows every
  // star of the class it touches (the most common of them; of the whole board when it touches none).
  function cometFire(b, r, c, special) {
    const count = (cells) => {
      const n = {};
      for (const { gem } of cells) if (gem.type >= 0) n[gem.type] = (n[gem.type] || 0) + 1;
      return n;
    };
    let hit;
    let type = null;
    let row = r;
    if (special === PULSAR) {
      for (const [rr, cc] of cometNeighbours(r, c, b.odd)) if (b.rows[rr][cc] && b.rows[rr][cc].type >= 0) row = Math.min(row, rr);
      hit = (x) => x.r === row;
    } else {
      const all = count(cometCells(b));
      const near = count(cometNeighbours(r, c, b.odd).filter(([rr, cc]) => b.rows[rr][cc]).map(([rr, cc]) => ({ gem: b.rows[rr][cc] })));
      const pick = Object.keys(near).length ? near : all;
      type = Object.keys(pick).map(Number).sort((x, y) => pick[y] - pick[x] || all[y] - all[x])[0];
      hit = ({ gem }) => gem.type === type;
    }
    const popped = cometCells(b).filter((x) => x.gem.type >= 0 && hit(x));
    for (const x of popped) b.rows[x.r][x.c] = null;
    return { popped, fallen: cometFall(b), type, row };
  }

  // ---------- binary mode: pairs of stars fall on a 6x12 board ----------
  // rows[r][c], bottom row is r = BINARY_H - 1; gravity pulls toward higher r.
  // A piece is { type, r, c, dir }: (r, c) is the pivot cell, dir points at the attached child star.
  // dir indexes BINARY_DIRS = up, right, down, left. A pair spawns with the child below the pivot (dir 2).
  const BINARY_W = 6;
  const BINARY_H = 12;
  const BINARY_DIRS = [[-1, 0], [0, 1], [1, 0], [0, -1]];

  // Row the pivot of a new piece appears in.
  function binarySpawnRow() {
    return 0;
  }

  function binaryCreateBoard() {
    const board = [];
    for (let r = 0; r < BINARY_H; r++) board.push(new Array(BINARY_W).fill(null));
    return board;
  }

  // A pair of two different classes: the pivot's type and the child's type.
  function binaryPair(rng, nTypes) {
    const type = Math.floor(rng() * nTypes);
    let type2 = Math.floor(rng() * (nTypes - 1)); // drawn from the other classes, all equally likely
    if (type2 >= type) type2++;
    return { type, type2 };
  }

  // New pair of random classes in [0, nTypes), pivot at (0, 2), child below it.
  function binarySpawn(board, rng, nTypes) {
    const { type, type2 } = binaryPair(rng, nTypes);
    return { type, type2, r: binarySpawnRow(), c: 2, dir: 2 };
  }

  // The two cells the piece occupies: pivot first, then the child.
  function binaryCells(piece) {
    const [dr, dc] = BINARY_DIRS[piece.dir];
    return [{ r: piece.r, c: piece.c }, { r: piece.r + dr, c: piece.c + dc }];
  }

  // True if either cell is out of bounds (any r < 0 counts) or the cell is occupied.
  function binaryCollides(board, piece) {
    return binaryCells(piece).some(
      ({ r, c }) => r < 0 || r >= BINARY_H || c < 0 || c >= BINARY_W || !!board[r][c]
    );
  }

  // New piece shifted by (dr, dc), or the input piece when the shift would collide. Pure.
  function binaryMove(board, piece, dr, dc) {
    const moved = { ...piece, r: piece.r + dr, c: piece.c + dc };
    return binaryCollides(board, moved) ? piece : moved;
  }

  // New piece with dir rotated +1 (cw) or -1. On collision, simple wall kicks:
  // up to 1 cell left, then right, then up, then down (down lets a pair in the top row
  // turn its child above the pivot); the first non-colliding variant wins, otherwise the input piece is returned unchanged. Pure.
  function binaryRotate(board, piece, cw) {
    const dir = (piece.dir + (cw ? 1 : 3)) % 4;
    for (const [dr, dc] of [[0, 0], [0, -1], [0, 1], [-1, 0], [1, 0]]) {
      const cand = { ...piece, dir, r: piece.r + dr, c: piece.c + dc };
      if (!binaryCollides(board, cand)) return cand;
    }
    return piece;
  }

  // The piece moved down as far as it goes. Pure.
  function binaryDrop(board, piece) {
    let cur = piece;
    for (;;) {
      const next = binaryMove(board, cur, 1, 0);
      if (next === cur) return cur;
      cur = next;
    }
  }

  // Writes the pair into the board (assumes no collision): the pivot keeps its type,
  // the child keeps type2. Mutates the board.
  function binaryLock(board, piece) {
    const [pivot, child] = binaryCells(piece);
    board[pivot.r][pivot.c] = makeGem(piece.type);
    board[child.r][child.c] = makeGem(piece.type2);
    return board;
  }

  // Every orthogonally-connected cluster of same-type gems with size >= 4 (black dwarfs never group).
  // Each cell belongs to at most one group.
  function binaryFindGroups(board) {
    const seen = [];
    for (let r = 0; r < BINARY_H; r++) seen.push(new Array(BINARY_W).fill(false));
    const groups = [];
    for (let r = 0; r < BINARY_H; r++) {
      for (let c = 0; c < BINARY_W; c++) {
        const g = board[r][c];
        if (!g || g.obstacle || seen[r][c]) continue;
        const cells = [];
        const queue = [[r, c]];
        seen[r][c] = true;
        while (queue.length) {
          const [qr, qc] = queue.pop();
          cells.push({ r: qr, c: qc });
          for (const [dr, dc] of BINARY_DIRS) {
            const nr = qr + dr;
            const nc = qc + dc;
            if (nr < 0 || nr >= BINARY_H || nc < 0 || nc >= BINARY_W) continue;
            const ng = board[nr][nc];
            if (ng && !seen[nr][nc] && ng.type === g.type) {
              seen[nr][nc] = true;
              queue.push([nr, nc]);
            }
          }
        }
        if (cells.length >= 4) groups.push({ type: g.type, cells });
      }
    }
    return groups;
  }

  // Sets every cell of every group to null. Mutates the board. Returns the number of cleared cells.
  function binaryClear(board, groups) {
    let n = 0;
    for (const group of groups) {
      for (const { r, c } of group.cells) {
        if (board[r][c]) {
          board[r][c] = null;
          n++;
        }
      }
    }
    return n;
  }

  // Drops gems onto gaps, keeping their order in each column. Mutates the board.
  // Returns the moves of the gems that actually moved: { fromR, toR, c, gem }.
  function binaryGravity(board) {
    const moves = [];
    for (let c = 0; c < BINARY_W; c++) {
      let write = BINARY_H - 1;
      for (let r = BINARY_H - 1; r >= 0; r--) {
        const g = board[r][c];
        if (!g) continue;
        if (r !== write) {
          board[write][c] = g;
          board[r][c] = null;
          moves.push({ fromR: r, toR: write, c, gem: g });
        }
        write--;
      }
    }
    return moves;
  }

  // Black dwarfs right next to the given cells: they go when the stars beside them are cleared.
  function binaryDwarfsNear(board, cells) {
    const out = [];
    const seen = new Set();
    for (const { r, c } of cells) {
      for (const [dr, dc] of BINARY_DIRS) {
        const row = board[r + dr];
        const g = row && row[c + dc];
        if (!g || !g.obstacle || seen.has(g)) continue;
        seen.add(g);
        out.push({ r: r + dr, c: c + dc, gem: g });
      }
    }
    return out;
  }

  // Full cascade: drop unsupported gems (half of a pair locked over a gap), then clear every group, drop the board, repeat until nothing matches.
  // Mutates the board. Returns { chain, cleared, steps } (chain 0 when nothing matched).
  function binaryResolve(board) {
    let chain = 0;
    let cleared = 0;
    const steps = [];
    binaryGravity(board);
    for (;;) {
      const groups = binaryFindGroups(board);
      if (!groups.length) break;
      chain++;
      const dwarfs = binaryDwarfsNear(board, groups.flatMap((g) => g.cells));
      const n = binaryClear(board, groups);
      cleared += n;
      for (const { r, c } of dwarfs) board[r][c] = null;
      binaryGravity(board);
      steps.push({ cleared: n, groups });
    }
    return { chain, cleared, steps };
  }

  // Attack power built by a resolution (simple: cells cleared times the chain count).
  function binaryAttack(chain, cleared) {
    return cleared * chain;
  }

  // What a supernowa destroys: every gem of the most frequent class and the dwarfs beside them.
  // Null on a board without stars.
  function binaryNovaTargets(board) {
    const byType = new Map();
    for (let r = 0; r < BINARY_H; r++) {
      for (let c = 0; c < BINARY_W; c++) {
        const g = board[r][c];
        if (!g || g.obstacle) continue;
        if (!byType.has(g.type)) byType.set(g.type, []);
        byType.get(g.type).push({ r, c, gem: g });
      }
    }
    let best = null;
    for (const [type, cells] of byType) {
      if (!best || cells.length > best.cells.length || (cells.length === best.cells.length && type < best.type)) best = { type, cells };
    }
    return best && { ...best, dwarfs: binaryDwarfsNear(board, best.cells) };
  }

  // ---------- binary duel: clears send black dwarfs to the other board ----------
  const BINARY_ENERGY = 60; // energy needed to fire the supernowa
  const DUEL_DROP = 12; // most dwarfs that land after one pair
  // Dwarfs sent by one resolution: a plain group of 4 sends nothing, chains grow fast.
  function binaryGarbage(chain, cleared) {
    if (!chain) return 0;
    const extra = Math.floor((cleared - 4 * chain) / 2);
    return (chain > 1 ? chain * chain : 0) + Math.max(0, extra);
  }
  // Dwarfs sent by a supernowa that destroyed n stars.
  function binaryNovaGarbage(n) {
    return Math.floor(n / 2);
  }
  // Long duels heat up: attacks grow by half every 40 pairs the sender has placed.
  function duelHeat(locks) {
    return 1 + Math.floor(locks / 40) * 0.5;
  }
  // An attack first cancels the dwarfs waiting for the attacker; the rest goes to the other side.
  function duelOffset(pending, n) {
    const cut = Math.min(pending, n);
    return { pending: pending - cut, send: n - cut };
  }

  // Drops n dwarfs from above: whole rows first, the remainder into random columns. Dwarfs that do
  // not fit are lost. Mutates the board; returns the moves { fromR (above the board), toR, c, gem }.
  function binaryAddDwarfs(board, n, rng) {
    const moves = [];
    const high = new Array(BINARY_W).fill(0);
    for (let left = n; left > 0; left -= BINARY_W) {
      const cols = [...Array(BINARY_W).keys()];
      for (let i = cols.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [cols[i], cols[j]] = [cols[j], cols[i]];
      }
      for (const c of cols.slice(0, left)) {
        let r = BINARY_H - 1;
        while (r >= 0 && board[r][c]) r--;
        if (r < 0) continue;
        const gem = makeDwarf();
        board[r][c] = gem;
        moves.push({ fromR: -1 - high[c]++, toR: r, c, gem });
      }
    }
    return moves;
  }

  // Where the pair can really get from the spawn: turn first, then slide sideways, then drop.
  function binaryPlacements(board, pair) {
    const out = [];
    const spawn = { type: pair.type, type2: pair.type2, r: 0, c: 2, dir: 2 };
    if (binaryCollides(board, spawn)) return out;
    const turned = [spawn, binaryRotate(board, spawn, true), binaryRotate(board, spawn, false)];
    turned.push(binaryRotate(board, turned[1], true));
    const seen = new Set();
    for (const start of turned) {
      for (const dc of [-1, 1]) {
        for (let p = start; ;) {
          const key = p.dir * 10 + p.c;
          if (!seen.has(key)) { seen.add(key); out.push(binaryDrop(board, p)); }
          const next = binaryMove(board, p, 0, dc);
          if (next === p) break;
          p = next;
        }
      }
    }
    return out;
  }

  // How good a settled board looks to the computer: room at the top, few dwarfs, same classes touching.
  function duelShape(board) {
    let v = 0;
    for (let c = 0; c < BINARY_W; c++) {
      let top = BINARY_H;
      for (let r = BINARY_H - 1; r >= 0; r--) {
        const g = board[r][c];
        if (!g) continue;
        top = r;
        if (g.obstacle) { v -= 1.5; continue; }
        const right = c + 1 < BINARY_W && board[r][c + 1];
        const down = r + 1 < BINARY_H && board[r + 1][c];
        if (right && right.type === g.type) v += 3;
        if (down && down.type === g.type) v += 3;
      }
      const h = BINARY_H - top;
      v -= h * h * (c === 2 ? 0.3 : 0.16);
      if (c === 2 && h >= BINARY_H - 2) v -= 1000; // the spawn cells are blocked: lost
    }
    return v;
  }

  // Levels of the computer: pace = ms per pair, noise = how far it misjudges a move,
  // ahead = plans with the next pair too, nova = column height at which it fires the supernowa.
  const DUEL_LEVELS = {
    easy: { pace: 4200, noise: 16, ahead: false, nova: 10 },
    normal: { pace: 3000, noise: 5, ahead: false, nova: 8 },
    hard: { pace: 2100, noise: 1, ahead: true, nova: 7 },
  };

  // The computer's move: a dropped piece, or null when the pair does not fit.
  function duelChoose(board, pair, next, level, rng) {
    const tryPiece = (b, piece) => {
      const copy = b.map((row) => row.slice());
      binaryLock(copy, piece);
      const { chain, cleared } = binaryResolve(copy);
      return { copy, gain: binaryGarbage(chain, cleared) * 5 + cleared * 0.5 };
    };
    let moves = binaryPlacements(board, pair).map((piece) => {
      const { copy, gain } = tryPiece(board, piece);
      return { piece, copy, gain, value: gain + duelShape(copy) + (rng() - 0.5) * 2 * level.noise };
    });
    if (!moves.length) return null;
    moves.sort((a, b) => b.value - a.value);
    if (level.ahead) {
      moves = moves.slice(0, 6); // the most promising ones, to stay quick on a phone
      for (const m of moves) {
        let best = -2000;
        for (const p of binaryPlacements(m.copy, next)) {
          const t = tryPiece(m.copy, p);
          best = Math.max(best, t.gain + duelShape(t.copy));
        }
        m.value = m.gain + best;
      }
      moves.sort((a, b) => b.value - a.value);
    }
    return moves[0].piece;
  }

  // The computer player. No timers and no drawing: call step(dt) with the passed milliseconds.
  // opts: { level (from DUEL_LEVELS), rng, pair(i) -> i-th pair, onAttack(n), onLose(), onNova() }.
  // Readable state: board, energy, pending, locks and phase, what it is doing now:
  // { kind: 'fall' | 'clear' | 'nova' | 'rest', dur, left, ... }.
  function duelOpponent(opts) {
    const { level, rng } = opts;
    const o = { board: binaryCreateBoard(), energy: 0, pending: 0, locks: 0, dead: false, phase: { kind: 'rest', dur: 1, left: 0 } };
    const phase = (kind, dur, more) => ({ kind, dur, left: dur, ...more });
    const attack = (n) => {
      const res = duelOffset(o.pending, Math.floor(n * duelHeat(o.locks)));
      o.pending = res.pending;
      if (res.send) opts.onAttack(res.send);
    };
    function* cascade() {
      let chain = 0;
      let cleared = 0;
      binaryGravity(o.board);
      for (;;) {
        const groups = binaryFindGroups(o.board);
        if (!groups.length) break;
        chain++;
        const cells = groups.flatMap((g) => g.cells);
        const dwarfs = binaryDwarfsNear(o.board, cells);
        yield phase('clear', 380, { gems: new Set([...cells, ...dwarfs].map(({ r, c }) => o.board[r][c])), chain });
        cleared += binaryClear(o.board, groups);
        for (const { r, c } of dwarfs) o.board[r][c] = null;
        binaryGravity(o.board);
      }
      if (chain) {
        o.energy = Math.min(BINARY_ENERGY, o.energy + binaryAttack(chain, cleared));
        attack(binaryGarbage(chain, cleared));
      }
      return chain;
    }
    const highest = () => {
      const r = o.board.findIndex((row) => row.some(Boolean));
      return r < 0 ? 0 : BINARY_H - r;
    };
    function* play() {
      for (let i = 0; ; i++) {
        const pair = opts.pair(i);
        const spawn = { ...pair, r: 0, c: 2, dir: 2 };
        const to = duelChoose(o.board, pair, opts.pair(i + 1), level, rng);
        if (!to) { o.dead = true; opts.onLose(); return; }
        yield phase('fall', level.pace, { from: spawn, to });
        binaryLock(o.board, to);
        o.locks++;
        let acted = yield* cascade();
        const t = o.energy >= BINARY_ENERGY && (highest() >= level.nova || o.pending >= 6) ? binaryNovaTargets(o.board) : null;
        if (t) {
          acted++;
          o.energy = 0;
          if (opts.onNova) opts.onNova();
          yield phase('nova', 900, { gems: new Set([...t.cells, ...t.dwarfs].map((x) => x.gem)), type: t.type });
          for (const { r, c } of [...t.cells, ...t.dwarfs]) o.board[r][c] = null;
          attack(binaryNovaGarbage(t.cells.length));
          yield* cascade();
        }
        if (!acted && o.pending) {
          const n = Math.min(DUEL_DROP, o.pending);
          o.pending -= n;
          binaryAddDwarfs(o.board, n, rng);
          yield phase('rest', 300);
        }
      }
    }
    const run = play();
    o.step = (dt) => {
      o.phase.left -= dt;
      while (!o.dead && o.phase.left <= 0) {
        const over = o.phase.left;
        const { value, done } = run.next();
        if (done) break;
        o.phase = value;
        o.phase.left += over;
      }
    };
    return o;
  }

  // True when a spawning piece would collide (the caller spawns, then checks this).
  function binaryGameOver(board, piece) {
    return binaryCollides(board, piece);
  }

  // ---------- the save as text ----------
  // Moves the progress to another device or app. A code can come from anyone, so reading it builds a clean save
  // field by field; settings of the device (sound, blur, WebGL) stay out. The dots show a code cut in half.
  const NAME_MAX = 16;
  const cleanName = (v) => String(v).replace(/[\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim().slice(0, NAME_MAX);
  function cleanSave(raw) {
    const obj = (v) => (v && typeof v === 'object' ? v : {});
    const num = (v, max = 1e9) => (Number.isFinite(v) ? Math.min(max, Math.max(0, Math.floor(v))) : 0);
    const fields = (v, names) => Object.fromEntries(names.map((k) => [k, num(obj(v)[k])]));
    const map = (v, count) => {
      const m = obj(v);
      const out = { unlocked: Math.max(1, num(m.unlocked, count)), stars: {}, best: {}, carry: {} };
      for (let n = 1; n <= count; n++) {
        if (num(obj(m.stars)[n])) out.stars[n] = num(m.stars[n], 3);
        if (num(obj(m.best)[n])) out.best[n] = num(m.best[n]);
        const list = obj(m.carry)[n];
        const kept = (Array.isArray(list) ? list : []).slice(0, SIZE * SIZE)
          .filter((g) => g && [PULSAR, NEUTRON, HOLE].includes(g.special))
          .map((g) => ({ special: g.special, type: g.special === HOLE ? -1 : num(g.type, 6), orient: ['h', 'v'].includes(g.orient) ? g.orient : null }));
        if (kept.length) out.carry[n] = kept;
      }
      return out;
    };
    const p = obj(raw);
    const duels = Object.keys(DUEL_LEVELS);
    const out = {
      ...map(p, LEVEL_COUNT), spinLevels: map(p.spinLevels, SPIN_LEVEL_COUNT), cometLevels: map(p.cometLevels, COMET_LEVEL_COUNT),
      infinity: fields(p.infinity, ['best', 'wave']), spin: fields(p.spin, ['best', 'wave']),
      daily: fields(p.daily, ['day', 'best', 'wave', 'top']),
      cometEndless: fields(p.cometEndless, ['best', 'row']), binary: fields(p.binary, ['best']),
      duel: { won: fields(obj(p.duel).won, duels), lost: fields(obj(p.duel).lost, duels) },
    };
    if (typeof p.name === 'string') out.name = cleanName(p.name);
    return out;
  }
  function packSave(save) {
    const bytes = new TextEncoder().encode(JSON.stringify(cleanSave(save)));
    return `STARS1.${btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join(''))}.`;
  }
  // The save from a code (also with other text around it or broken into lines), or null when it is not whole.
  function unpackSave(text) {
    const m = /STARS1\.([A-Za-z0-9+/=]+)\./.exec(String(text).replace(/\s+/g, ''));
    if (!m) return null;
    try {
      const raw = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(m[1]), (ch) => ch.charCodeAt(0))));
      return raw && raw.unlocked >= 1 ? cleanSave(raw) : null;
    } catch { return null; }
  }

  const api = {
    NAME_MAX, cleanName, packSave, unpackSave,
    SIZE, LEVEL_COUNT, SPIN_LEVEL_COUNT, SECONDS_PER_MOVE, PULSAR, NEUTRON, HOLE, DWARF, DWARF_TYPE, DWARF_HP,
    PLANET, PLANET_TYPE, PLANET_LOOKS,
    mulberry32, makeGem, makeDwarf, makePlanet, isObstacle, key, rc, inside,
    createBoard, findRuns, computeMatches, expandClears, clearMatches, holeActivation,
    applyClear, gravity, allPossibleMoves, findPossibleMove, shuffle, swap,
    collectSpecials, placeSpecials, placeObstacles, placeDwarfs, countObstacles, countDwarfs, countPlanets,
    scoreFor, timeBonus, TIME_BONUS_MAX, levelConfig, spinLevelConfig,
    INFINITY_START_MOVES, infinityWave, turnStep, unstick, dailyDay, dailyResult, REPLAY_COMBO, replayInfinity,
    twistCells, canTwist, twist, twistHole, allPossibleTwists, findPossibleTwist, SPIN_START_MOVES, spinWave,
    COMET_COLS, COMET_ROWS, COMET_DEATH, COMET_ROW_H, COMET_LAUNCH, COMET_HEIGHT, COMET_LEVEL_COUNT,
    cometRowLen, cometCenter, cometNeighbours, cometLevelConfig, createCometBoard, cometCells, cometTypesLeft,
    cometLowest, cometTrace, cometSnap, cometPlace, cometScore, cometPar,
    COMET_START_ROWS, COMET_PULSAR_AT, COMET_HOLE_AT, COMET_EMPTY_POINTS, COMET_EMPTY_ROWS, cometEndlessConfig, cometAddRow, cometBonus, cometFire,
    BINARY_W, BINARY_H, BINARY_DIRS,
    binaryCreateBoard, binarySpawn, binarySpawnRow, binaryPair, binaryCells, binaryCollides, binaryMove, binaryRotate, binaryDrop, binaryLock,
    binaryFindGroups, binaryClear, binaryGravity, binaryResolve, binaryAttack, binaryGameOver,
    binaryDwarfsNear, binaryNovaTargets, BINARY_ENERGY, DUEL_DROP, DUEL_LEVELS, binaryGarbage, binaryNovaGarbage, duelHeat,
    duelOffset, binaryAddDwarfs, binaryPlacements, duelChoose, duelOpponent,
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.StarsLogic = api;
})(typeof window !== 'undefined' ? window : globalThis);
