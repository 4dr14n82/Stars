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
  const SPIN_LEVEL_COUNT = 30;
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

  function gravity(grid, nTypes, rng) {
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
  // otherwise it takes the class of the cell it lands on. Returns the cells holding specials.
  function placeSpecials(grid, specials, nTypes, rng) {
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
    if (!findPossibleMove(grid)) shuffle(grid, rng);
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
    return { level: n, chapter: ch ? ch.theme : null, types, moves, time, target, dwarfs, planets, autoHint, hintCost, autoShuffle, shuffleCost, shuffleMin };
  }

  // Spin levels (1-30): the player turns 2x2 blocks instead of swapping. Same rules as levels 1-30
  // (timed even levels from 16, paid shuffle from 21), targets scaled by SPIN_TARGET (tools/balance.js spin).
  const SPIN_TARGET = 1;
  function spinLevelConfig(n) {
    const cfg = levelConfig(n);
    cfg.spin = true;
    cfg.target = Math.round((cfg.target * SPIN_TARGET) / 50) * 50;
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

  // Endless spin: the same endless waves on one board, but the player turns 2x2 blocks instead of swapping.
  // tools/balance.js: a random twist scores about as much as a random swap (~65 vs ~63 points with
  // 7 classes), so the waves keep the infinity targets.
  const SPIN_START_MOVES = 20;
  function spinWave(w) {
    return infinityWave(w);
  }

  const api = {
    SIZE, LEVEL_COUNT, SPIN_LEVEL_COUNT, SECONDS_PER_MOVE, PULSAR, NEUTRON, HOLE, DWARF, DWARF_TYPE, DWARF_HP,
    PLANET, PLANET_TYPE, PLANET_LOOKS,
    mulberry32, makeGem, makeDwarf, makePlanet, isObstacle, key, rc, inside,
    createBoard, findRuns, computeMatches, expandClears, clearMatches, holeActivation,
    applyClear, gravity, allPossibleMoves, findPossibleMove, shuffle, swap,
    collectSpecials, placeSpecials, placeObstacles, placeDwarfs, countObstacles, countDwarfs, countPlanets,
    scoreFor, levelConfig, spinLevelConfig,
    INFINITY_START_MOVES, infinityWave,
    twistCells, canTwist, twist, twistHole, allPossibleTwists, findPossibleTwist, SPIN_START_MOVES, spinWave,
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.StarsLogic = api;
})(typeof window !== 'undefined' ? window : globalThis);
