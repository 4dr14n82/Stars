// Stars — pure board logic (no rendering). Works in the browser and in Node.
(function (root) {
  'use strict';

  const SIZE = 8;
  const PULSAR = 'pulsar'; // 4 in a line: beam clears its row or column
  const NEUTRON = 'neutron'; // L / T shape: 3x3 blast
  const HOLE = 'hole'; // 5 in a line: swallows every star of one class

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

  const key = (r, c) => r * SIZE + c;
  const rc = (k) => [Math.floor(k / SIZE), k % SIZE];
  const inside = (r, c) => r >= 0 && r < SIZE && c >= 0 && c < SIZE;

  // -2 = empty / out of board, -1 = black hole (never matches by class)
  function typeAt(grid, r, c) {
    const row = grid[r];
    const g = row && row[c];
    return g ? g.type : -2;
  }

  function createBoard(nTypes, rng) {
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
      if (findPossibleMove(grid)) return grid;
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
  function expandClears(grid, initial, skip) {
    const cells = new Set(initial);
    const queue = [...cells];
    const done = new Set(skip || []);
    const effects = [];
    const add = (k) => {
      if (!cells.has(k)) {
        cells.add(k);
        queue.push(k);
      }
    };
    while (queue.length) {
      const k = queue.shift();
      if (done.has(k)) continue;
      done.add(k);
      const [r, c] = rc(k);
      const g = grid[r][c];
      if (!g) continue;
      if (g.special === PULSAR) {
        effects.push({ kind: 'pulsar', r, c, orient: g.orient });
        for (let i = 0; i < SIZE; i++) add(g.orient === 'v' ? key(i, c) : key(r, i));
      } else if (g.special === NEUTRON) {
        effects.push({ kind: 'neutron', r, c });
        for (let dr = -1; dr <= 1; dr++) {
          for (let dc = -1; dc <= 1; dc++) {
            if (inside(r + dr, c + dc)) add(key(r + dr, c + dc));
          }
        }
      } else if (g.special === HOLE) {
        const t = mostCommonType(grid, cells);
        effects.push({ kind: 'hole', r, c, type: t });
        if (t >= 0) {
          for (let rr = 0; rr < SIZE; rr++) {
            for (let cc = 0; cc < SIZE; cc++) {
              if (typeAt(grid, rr, cc) === t) add(key(rr, cc));
            }
          }
        }
      }
    }
    return { cells, effects };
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
    }
    const exp = expandClears(grid, initial, skip);
    exp.effects.unshift(...effects);
    return exp;
  }

  function applyClear(grid, cells, creates) {
    const removed = [];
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
    return { removed, created };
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

  function shuffle(grid, rng) {
    const gems = grid.flat();
    for (let attempt = 0; attempt < 300; attempt++) {
      for (let i = gems.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [gems[i], gems[j]] = [gems[j], gems[i]];
      }
      for (let i = 0; i < gems.length; i++) grid[Math.floor(i / SIZE)][i % SIZE] = gems[i];
      if (!findRuns(grid).length && findPossibleMove(grid)) return true;
    }
    return false;
  }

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
    for (let r = 0; r < SIZE; r++) for (let c = 0; c < SIZE; c++) free.push({ r, c });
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
  // Targets calibrated with sim.js (a random-move player clears early levels easily,
  // later levels need the player to aim for pulsars, neutron stars and black holes).
  function levelConfig(n) {
    const types = n <= 3 ? 5 : n <= 8 ? 6 : 7;
    const moves = Math.max(16, 26 - Math.floor((n - 1) / 2));
    const perMove = types === 5 ? 153 : types === 6 ? 86 : 63; // avg random-move score
    const difficulty = Math.min(1.1, 0.45 + (n - 1) * 0.03);
    const target = Math.round((perMove * moves * difficulty) / 50) * 50;
    // From level 10 the player finds moves alone: no idle hint, and the hint button costs points.
    const autoHint = n <= 9;
    const hintCost = autoHint ? 0 : 50;
    return { level: n, types, moves, target, autoHint, hintCost };
  }

  const api = {
    SIZE, PULSAR, NEUTRON, HOLE,
    mulberry32, makeGem, key, rc, inside,
    createBoard, findRuns, computeMatches, expandClears, holeActivation,
    applyClear, gravity, allPossibleMoves, findPossibleMove, shuffle, swap,
    collectSpecials, placeSpecials, scoreFor, levelConfig,
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.StarsLogic = api;
})(typeof window !== 'undefined' ? window : globalThis);
