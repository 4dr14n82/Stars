// Stars — the boards of every mode in WebGL. begin() draws one living picture of every piece (stars, black hole, dwarfs,
// planets) into a sheet of tiles; the modes keep drawing their board through core.js, which takes the pieces from that
// sheet. end() passes the finished board through WebGL: shock waves and black holes bend it, bright things glow.
(() => {
  'use strict';

  const Stars = window.Stars;
  const { $, S, L, ctx, boardCanvas, progress, rings, beams, particles, PLANET_PALETTES } = Stars;
  const G = Stars.gl;
  const canvas = $('board-gl');
  const COLS = 5;
  const SPAN = 1.5; // a tile covers this many cells: light may leave the cell
  const RADIUS = 0.33; // a star's disc, in cells
  const REACH = SPAN / 2 / RADIUS; // half a tile in disc radii
  const MAX_WAVES = 6;
  const MAX_HOLES = 4;

  const TILE_VS = `
    attribute vec2 aPos; uniform float uReach; varying vec2 vUv;
    void main() { vUv = aPos * uReach; gl_Position = vec4(aPos, 0.0, 1.0); }`;
  // black hole: a tilted disc of hot gas, its far side bent up over the shadow, and the thin ring of light around it
  const HOLE_FS = `
    precision highp float; varying vec2 vUv; uniform float uTime, uGlow; ${G.NOISE}
    vec3 heat(float x) { return mix(vec3(0.75, 0.16, 0.5), mix(vec3(1.0, 0.5, 0.12), vec3(1.0, 0.94, 0.78), smoothstep(0.45, 1.0, x)), smoothstep(0.0, 0.5, x)); }
    vec4 gas(vec2 q, float inner, float outer) {
      float d = length(q); float a = atan(q.y, q.x);
      float band = smoothstep(inner, inner + 0.12, d) * smoothstep(outer, inner + 0.25, d);
      float n = fbm(vec3(cos(a - uTime * 1.5 + d * 2.5) * 2.2, sin(a - uTime * 1.5 + d * 2.5) * 2.2, d * 3.5) + 20.0);
      float k = band * (0.35 + 1.1 * n);
      return vec4(heat(k * (1.35 - 0.35 * d)) * k * 1.5, min(k * 1.3, 1.0));
    }
    void main() {
      float ca = cos(-0.32), sa = sin(-0.32);
      vec2 p = mat2(ca, sa, -sa, ca) * vUv / 1.12;
      float r = length(p);
      float side = 1.0 - 0.38 * clamp(p.x, -1.0, 1.0); // the gas coming towards the eye is brighter
      vec4 col = vec4(vec3(1.0, 0.55, 0.2), 0.4) * exp(-max(r - 0.6, 0.0) * 3.2) * 0.5 * uGlow * smoothstep(1.9, 1.0, r);
      vec4 back = gas(p * 1.05, 0.62, 1.12) * side; // light of the far side, bent around the shadow
      col = back + col * (1.0 - back.a);
      col = mix(col, vec4(0.0, 0.0, 0.0, 1.0), smoothstep(0.60, 0.56, r));
      col += vec4(1.0, 0.86, 0.6, 1.0) * exp(-pow((r - 0.61) / 0.035, 2.0)) * 0.95 * side;
      vec2 q = vec2(p.x, p.y / 0.24);
      vec4 disc = gas(q * 0.86, 0.62, 1.42) * side;
      if (p.y < 0.0 || r > 0.6) col = disc + col * (1.0 - disc.a); // the near half passes in front of the shadow
      gl_FragColor = clamp(col, 0.0, 1.0);
    }`;
  // planets: matte, lit from one side, with a thin atmosphere; look 0 ocean world, 1 desert, 2 gas giant with a ring
  const PLANET_FS = `
    precision highp float; varying vec2 vUv; uniform float uTime, uLook; uniform vec3 uLight, uMid, uDark, uDetail, uRim; ${G.NOISE}
    void main() {
      vec2 p = vUv; float r = length(p);
      float air = exp(-max(r - 0.97, 0.0) * 13.0) * 0.5 * max(dot(p / max(r, 0.01), normalize(vec2(-0.5, 0.6))) * 0.6 + 0.4, 0.0);
      vec4 col = vec4(uRim * air, air * 0.6) * smoothstep(1.6, 1.1, r);
      float zs = r < 1.0 ? sqrt(1.0 - r * r) : -9.0;
      if (r < 1.03) {
        vec3 n = vec3(p, max(zs, 0.0));
        float c = cos(uTime * 0.25), s = sin(uTime * 0.25);
        vec3 q = vec3(c * n.x + s * n.z, n.y, c * n.z - s * n.x);
        vec3 body;
        if (uLook < 0.5) {
          float land = fbm(q * 2.0 + 13.0);
          body = mix(uMid, uLight, smoothstep(0.38, 0.47, land) * 0.35);
          body = mix(body, uDetail, smoothstep(0.47, 0.5, land));
          body = mix(body, vec3(0.95), smoothstep(0.52, 0.7, fbm(q * 2.6 + vec3(uTime * 0.05, 50.0, 0.0))) * 0.85);
        } else if (uLook < 1.5) {
          float land = fbm(q * 2.6 + 27.0);
          body = mix(uDetail, mix(uMid, uLight, smoothstep(0.5, 0.75, land)), smoothstep(0.3, 0.52, land));
          body = mix(body, vec3(1.0, 0.96, 0.92), smoothstep(0.8, 0.86, q.y + land * 0.12));
        } else {
          float y = q.y + (fbm(q * vec3(1.5, 5.0, 1.5) + 8.0) - 0.5) * 0.2;
          body = mix(uMid, uLight, 0.5 + 0.5 * sin(y * 13.0));
          body = mix(body, uDetail, smoothstep(0.3, 0.9, sin(y * 7.0 + 1.0)));
        }
        float lit = dot(n, normalize(vec3(-0.5, 0.6, 0.62)));
        body *= 0.12 + 1.15 * smoothstep(-0.2, 0.9, lit);
        body += uRim * pow(1.0 - n.z, 2.5) * max(lit + 0.25, 0.0) * 0.8;
        col = mix(col, vec4(body, 1.0), smoothstep(1.03, 0.97, r));
      }
      if (uLook > 1.5) {
        vec3 rn = normalize(vec3(0.3, 0.88, 0.36));
        float z = -(rn.x * p.x + rn.y * p.y) / rn.z;
        float d = length(vec3(p, z));
        float band = smoothstep(1.22, 1.28, d) * smoothstep(1.62, 1.55, d) * (0.65 + 0.35 * sin(d * 40.0));
        if (z > zs) col = mix(col, vec4(mix(uMid, uLight, 0.7), 1.0), band * 0.85);
      }
      gl_FragColor = col;
    }`;

  // pulsar: two streaming jets along x; uFront = the hot spot drawn over the star
  const JET_FS = `
    precision highp float; varying vec2 vUv; uniform float uTime, uFront; uniform vec3 uColor; ${G.NOISE}
    void main() {
      vec2 p = vUv; float a;
      vec3 c;
      if (uFront > 0.5) { a = exp(-dot(p, p) * 5.5) * 0.8; c = vec3(1.0); }
      else {
        float x = abs(p.x); float w = 0.10 + 0.17 * x;
        float flow = fbm(vec3(x * 2.6 - uTime * 5.0, p.y * 3.0, sign(p.x) * 4.0 + 9.0));
        a = exp(-pow(p.y / w, 2.0)) * smoothstep(2.25, 0.7, x) * (0.45 + 0.95 * flow);
        c = mix(uColor, vec3(1.0), exp(-pow(p.y / (w * 0.45), 2.0)) * smoothstep(2.0, 0.4, x) * 0.85);
      }
      a = clamp(a, 0.0, 1.0); gl_FragColor = vec4(c * a, a);
    }`;
  // neutron star: a beating shell of light with arcs of its magnetic field
  const SHELL_FS = `
    precision highp float; varying vec2 vUv; uniform float uTime, uGlow; uniform vec3 uColor; ${G.NOISE}
    void main() {
      float r = length(vUv); float a = atan(vUv.y, vUv.x);
      float beat = 0.5 + 0.5 * sin(uTime * 5.0);
      float fog = smoothstep(1.45, 0.6, r) * (0.22 + 0.2 * uGlow + 0.12 * beat);
      float arcs = 0.0;
      for (int i = 0; i < 2; i++) {
        float k = float(i); float at = 1.22 + 0.13 * k + 0.05 * sin(a * 3.0 + uTime * (2.0 - 3.4 * k));
        arcs += exp(-pow((r - at) / 0.045, 2.0)) * smoothstep(0.35, 0.6, noise(vec3(cos(a) * 1.6, sin(a) * 1.6, uTime * (1.2 + k) + k * 7.0)));
      }
      float shell = exp(-pow((r - 1.3 - 0.06 * beat) / 0.05, 2.0)) * 0.3;
      float v = clamp(fog + arcs + shell, 0.0, 1.0);
      gl_FragColor = vec4(mix(uColor, vec3(0.88, 0.96, 1.0), clamp(arcs + shell, 0.0, 1.0)) * v, v);
    }`;

  // Effects over the finished board, in CSS px of the board (y down).
  const FX_VS = `
    attribute vec2 aPos; uniform vec2 uSize, uMid, uBox; varying vec2 vUv;
    void main() { vUv = aPos; vec2 p = (uMid + aPos * uBox) / uSize * 2.0 - 1.0; gl_Position = vec4(p.x, -p.y, 0.0, 1.0); }`;
  const BEAM_FS = `
    precision highp float; varying vec2 vUv; uniform float uTime, uLife, uTurned, uCells; uniform vec3 uColor; ${G.NOISE}
    void main() {
      vec2 p = uTurned > 0.5 ? vUv.yx : vUv; // x along the beam
      float bend = (fbm(vec3(p.x * uCells * 0.9 + uTime * 6.0, uTime * 5.0, 3.0)) - 0.47) * 0.5;
      float thin = 1.0 - uLife * 0.6;
      float core = exp(-pow((p.y - bend * 0.35) / (0.12 * thin), 2.0));
      float arc = exp(-pow((p.y - bend * 1.5) / 0.05, 2.0)) * 0.7 + exp(-pow((p.y + bend * 1.3) / 0.045, 2.0)) * 0.5;
      float haze = exp(-pow(p.y / (0.42 * thin), 2.0)) * 0.55;
      float a = (1.0 - uLife) * smoothstep(1.0, 0.8, abs(p.y));
      vec3 c = uColor * (haze + arc) + vec3(1.0) * (core + arc * 0.35);
      gl_FragColor = vec4(min(c * a, vec3(1.0)), clamp((core + haze * 0.6 + arc * 0.6) * a, 0.0, 1.0));
    }`;
  const RING_FS = `
    precision highp float; varying vec2 vUv; uniform float uTime, uLife, uRadius, uReachPx, uCell; uniform vec3 uColor; ${G.NOISE}
    void main() {
      float r = length(vUv) * uReachPx; float a = atan(vUv.y, vUv.x);
      float n = fbm(vec3(cos(a) * 2.5, sin(a) * 2.5, uTime * 2.0));
      float d = r - uRadius - (n - 0.47) * uCell * 0.25;
      float w = uCell * (0.05 + 0.05 * (1.0 - uLife));
      float line = exp(-pow(d / w, 2.0));
      float trail = smoothstep(uCell * 0.9, 0.0, abs(d)) * 0.28 * (0.5 + n);
      float v = (line + trail) * (1.0 - uLife);
      gl_FragColor = vec4(min(mix(uColor, vec3(1.0), line * 0.6) * v, vec3(1.0)), clamp(v * 0.7, 0.0, 1.0));
    }`;
  const SPARK_VS = `
    attribute vec4 aSpark; attribute vec3 aTint; uniform vec2 uSize; uniform float uDpr; varying vec4 vCol;
    void main() { vec2 p = aSpark.xy / uSize * 2.0 - 1.0; vCol = vec4(aTint, aSpark.w); gl_Position = vec4(p.x, -p.y, 0.0, 1.0); gl_PointSize = aSpark.z * 6.0 * uDpr; }`;
  const SPARK_FS = `
    precision mediump float; varying vec4 vCol;
    void main() {
      float r = length(gl_PointCoord - 0.5) * 2.0;
      float core = smoothstep(0.36, 0.2, r); float halo = exp(-r * 4.0) * smoothstep(1.0, 0.7, r) * 0.7;
      gl_FragColor = vec4(min(mix(vCol.rgb, vec3(1.0), core * 0.55) * (core + halo), vec3(1.0)), core + halo * 0.4) * vCol.a;
    }`;

  const FULL_VS = 'attribute vec2 aPos; varying vec2 vUv; void main() { vUv = aPos * 0.5 + 0.5; gl_Position = vec4(aPos, 0.0, 1.0); }';
  // vUv is y up, the uploaded board is y down
  const BRIGHT_FS = `
    precision mediump float; varying vec2 vUv; uniform sampler2D uTex; uniform vec2 uPx;
    vec4 at(vec2 o) { vec4 c = texture2D(uTex, vec2(vUv.x, 1.0 - vUv.y) + o * uPx); return c * smoothstep(0.9, 1.0, min(c.r, min(c.g, c.b)) * 0.6 + max(c.r, max(c.g, c.b)) * 0.4); }
    void main() { gl_FragColor = (at(vec2(-1.0, -1.0)) + at(vec2(1.0, -1.0)) + at(vec2(-1.0, 1.0)) + at(vec2(1.0, 1.0))) * 0.25; }`;
  const BLUR_FS = `
    precision mediump float; varying vec2 vUv; uniform sampler2D uTex; uniform vec2 uStep;
    void main() {
      vec4 c = texture2D(uTex, vUv) * 0.227;
      c += (texture2D(uTex, vUv + uStep * 1.385) + texture2D(uTex, vUv - uStep * 1.385)) * 0.316;
      c += (texture2D(uTex, vUv + uStep * 3.231) + texture2D(uTex, vUv - uStep * 3.231)) * 0.0703;
      gl_FragColor = c;
    }`;
  // uWave: x, y, radius, strength; uHole: x, y, size (CSS px of the board)
  const FINAL_FS = `
    precision highp float; varying vec2 vUv; uniform sampler2D uTex, uBloom; uniform vec2 uSize; uniform float uCell, uBloomAmt;
    uniform vec4 uWave[${MAX_WAVES}]; uniform vec3 uHole[${MAX_HOLES}];
    void main() {
      vec2 p = vec2(vUv.x, 1.0 - vUv.y) * uSize; vec2 q = p; float crest = 0.0;
      for (int i = 0; i < ${MAX_WAVES}; i++) {
        vec2 v = p - uWave[i].xy; float d = length(v); float k = (d - uWave[i].z) / (uCell * 0.42);
        float w = exp(-k * k) * uWave[i].w;
        q -= v / max(d, 1.0) * w * uCell * 0.3; crest += w;
      }
      for (int i = 0; i < ${MAX_HOLES}; i++) {
        vec2 v = p - uHole[i].xy; float d = length(v); float s = uHole[i].z;
        if (s > 0.0) q -= v / max(d, 1.0) * s * 0.1 * smoothstep(0.42 * s, 0.62 * s, d) * smoothstep(1.25 * s, 0.62 * s, d);
      }
      vec2 uv = q / uSize;
      vec4 c = texture2D(uTex, uv);
      if (crest > 0.01) { // the wave splits the light a little
        vec2 o = (q - p) / uSize * 0.12;
        c.r = texture2D(uTex, uv + o).r; c.b = texture2D(uTex, uv - o).b;
        c.rgb *= 1.0 + crest * 0.25;
      }
      vec3 glow = texture2D(uBloom, vec2(uv.x, 1.0 - uv.y)).rgb * uBloomAmt;
      c.rgb += glow * (1.0 - c.rgb * 0.6);
      c.a = clamp(max(c.a, max(c.r, max(c.g, c.b))), 0.0, 1.0);
      gl_FragColor = vec4(min(c.rgb, vec3(c.a)), c.a);
    }`;

  // Tiles by name: s0-s6 stars by class, hole, d0 d1 dwarf (whole, cracked), p0-p2 planets, j0-j6 pulsars, n0-n6 neutron
  // stars. The basic ones always have a place; the bonuses share the rest, the longest unused gives way.
  const BASE = ['s0', 's1', 's2', 's3', 's4', 's5', 's6', 'hole', 'd0', 'd1', 'p0', 'p1', 'p2'];
  const ICONS = ['j4', 'n2']; // shown in "How to play"
  const slots = new Map(); // name -> { i, seen }
  const sheet = document.createElement('canvas'); // a 2D copy of the tiles: cheap to draw from many times
  const sheetCtx = sheet.getContext('2d');
  const used = new Set(); // tiles asked for since the last begin(); the others are not redrawn
  const holes = [];
  let frameNo = 0;
  let drawnAt = 0;
  let now = 0; // seconds, for the shaders
  let sparks;
  let P;
  let quad, scene, bright, blur;
  let tilePx = 0;
  let filled = false;
  let live = false; // between begin() and end() of a working layer

  const layer = G.layer(canvas, 'gl-board', (gl) => {
    P = {
      star: G.program(gl, TILE_VS, G.STAR_FS), hole: G.program(gl, TILE_VS, HOLE_FS), dwarf: G.program(gl, TILE_VS, G.DWARF_FS), jet: G.program(gl, TILE_VS, JET_FS), shell: G.program(gl, TILE_VS, SHELL_FS), planet: G.program(gl, TILE_VS, PLANET_FS),
      bright: G.program(gl, FULL_VS, BRIGHT_FS), blur: G.program(gl, FULL_VS, BLUR_FS), final: G.program(gl, FULL_VS, FINAL_FS),
      beam: G.program(gl, FX_VS, BEAM_FS), ring: G.program(gl, FX_VS, RING_FS), spark: G.program(gl, SPARK_VS, SPARK_FS),
    };
    quad = G.quad(gl);
    P.spark.at = [gl.getAttribLocation(P.spark.p, 'aSpark'), gl.getAttribLocation(P.spark.p, 'aTint')]; // asking the GPU is slow: once
    sparks = gl.createBuffer();
    scene = G.texture(gl);
    bright = G.target(gl);
    blur = G.target(gl);
    filled = false;
  });

  function drawTile(gl, name, alone = false) {
    const { i } = slots.get(name);
    const kind = name[0];
    const n = +name[1];
    const glow = progress.blur ? 1 : 0;
    const start = ({ p, u }, reach) => {
      gl.useProgram(p);
      gl.uniform1f(u.uTime, now);
      gl.uniform1f(u.uReach, reach);
      if (u.uGlow) gl.uniform1f(u.uGlow, glow);
      return u;
    };
    if (alone) { // in the middle of a frame the canvas still holds the last board
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.enable(gl.SCISSOR_TEST);
      gl.scissor((i % COLS) * tilePx, canvas.height - (Math.floor(i / COLS) + 1) * tilePx, tilePx, tilePx);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.disable(gl.SCISSOR_TEST);
    }
    const paint = () => gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    const star = (scale) => {
      const look = G.looks[n];
      const u = start(P.star, REACH / scale / (look.size > 1 ? 1.1 : 1));
      G.setLook(gl, u, look);
      gl.uniform1f(u.uGlow, glow ? 0.2 : 0.08);
      gl.uniform1f(u.uSharp, 1);
      gl.uniform1f(u.uDim, 1);
      gl.uniform1f(u.uCalm, 0.82);
      paint();
    };
    const x = (i % COLS) * tilePx;
    const y = Math.floor(i / COLS) * tilePx;
    gl.viewport(x, canvas.height - y - tilePx, tilePx, tilePx);
    if (kind === 's') star(1);
    else if (kind === 'h') { start(P.hole, REACH); paint(); }
    else if (kind === 'd') {
      const u = start(P.dwarf, REACH);
      gl.uniform1f(u.uCrack, n);
      gl.uniform1f(u.uDim, 1);
      paint();
    } else if (kind === 'p') {
      const u = start(P.planet, REACH);
      const pal = PLANET_PALETTES[n];
      gl.uniform1f(u.uLook, n);
      for (const [name2, hex] of [['uLight', pal.light], ['uMid', pal.mid], ['uDark', pal.dark], ['uDetail', pal.detail], ['uRim', pal.rim]]) if (u[name2]) gl.uniform3fv(u[name2], G.rgb(hex));
      paint();
    } else if (kind === 'j') {
      let u = start(P.jet, REACH);
      gl.uniform1f(u.uFront, 0);
      gl.uniform3fv(u.uColor, G.looks[n].color);
      paint();
      star(0.82);
      u = start(P.jet, REACH);
      gl.uniform1f(u.uFront, 1);
      paint();
    } else {
      gl.uniform3fv(start(P.shell, REACH).uColor, G.looks[n].color);
      paint();
      star(0.74);
    }
    return [x, y];
  }
  function copyTile([x, y]) {
    sheetCtx.clearRect(x, y, tilePx, tilePx);
    sheetCtx.drawImage(canvas, x, y, tilePx, tilePx, x, y, tilePx, tilePx);
  }
  // A place for a tile that has none yet; undefined when every place is needed in this frame.
  function claim(name) {
    let i = slots.size;
    if (i >= COLS * COLS) {
      const old = [...slots].filter(([k, s]) => !BASE.includes(k) && s.seen < frameNo).sort((a, b) => a[1].seen - b[1].seen)[0];
      if (!old) return undefined;
      slots.delete(old[0]);
      used.delete(old[0]);
      i = old[1].i;
    }
    slots.set(name, { i, seen: frameNo });
    return i;
  }

  // Before the board is drawn: new pictures of the pieces shown in the last frame.
  function begin(still) {
    holes.length = 0;
    live = layer.guard((gl) => {
      frameNo++;
      if (canvas.width !== boardCanvas.width || canvas.height !== boardCanvas.height) {
        canvas.width = boardCanvas.width;
        canvas.height = boardCanvas.height;
        canvas.style.width = boardCanvas.style.width;
        canvas.style.height = boardCanvas.style.height;
        filled = false;
      }
      const px = Math.floor(Math.min(canvas.width, canvas.height, S.cs * S.dpr * SPAN * COLS) / COLS);
      if (px !== tilePx || !filled) {
        tilePx = px;
        sheet.width = sheet.height = px * COLS;
        filled = false;
        slots.clear();
        for (const name of [...BASE, ...ICONS]) claim(name);
      }
      if (filled && Math.abs(S.time - drawnAt) < 30) return; // the surfaces move slowly: 30 pictures a second are enough
      drawnAt = S.time;
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      now = still ? 2 : (S.time / 1000) % 1000;
      for (const name of filled ? used : slots.keys()) {
        const [x, y] = drawTile(gl, name);
        if (filled) sheetCtx.clearRect(x, y, px, px);
      }
      // one copy for all tiles: the untouched ones are transparent here and keep their old picture
      sheetCtx.drawImage(canvas, 0, 0, px * COLS, px * COLS, 0, 0, px * COLS, px * COLS);
      filled = true;
      used.clear();
    });
    return live;
  }

  // Draws a piece from the sheet; false = the caller draws it in 2D. Used outside the board as well (icons in windows).
  function piece(c, name, cx, cy, size, turn = 0) {
    if (!layer.on || !filled) return false;
    if (!slots.has(name)) { // a bonus seen for the first time gets its picture at once, but only while the board is being drawn
      if (!live || claim(name) === undefined) return false;
      copyTile(drawTile(layer.gl, name, true));
    }
    const slot = slots.get(name);
    if (c === ctx) { used.add(name); slot.seen = frameNo; }
    const s = size * SPAN;
    const sx = (slot.i % COLS) * tilePx;
    const sy = Math.floor(slot.i / COLS) * tilePx;
    if (turn) {
      c.save();
      c.translate(cx, cy);
      c.rotate(turn);
      c.drawImage(sheet, sx, sy, tilePx, tilePx, -s / 2, -s / 2, s, s);
      c.restore();
    } else c.drawImage(sheet, sx, sy, tilePx, tilePx, cx - s / 2, cy - s / 2, s, s);
    return true;
  }
  // A pulsar, a neutron star or a black hole; t = the piece's own time, so the jets do not swing together.
  function special(c, gem, cx, cy, size, t) {
    if (gem.special === L.PULSAR) return piece(c, `j${gem.type}`, cx, cy, size, (gem.orient === 'v' ? Math.PI / 2 : 0) + Math.sin(t * 3) * 0.2);
    if (gem.special === L.NEUTRON) return piece(c, `n${gem.type}`, cx, cy, size);
    if (!piece(c, 'hole', cx, cy, size)) return false;
    if (c === ctx && holes.length < MAX_HOLES * 3) holes.push(cx, cy, size);
    return true;
  }

  // Beams, rings and sparks, drawn straight over the finished board (core.js skips its 2D ones then).
  function drawFx(gl, w, h) {
    const cs = S.cs;
    const start = ({ p, u }) => { gl.useProgram(p); gl.uniform2f(u.uSize, w, h); gl.uniform1f(u.uTime, now); return u; };
    if (beams.length) {
      const u = start(P.beam);
      for (const b of beams) {
        const tall = b.orient === 'v';
        gl.uniform2f(u.uMid, tall ? (b.c + 0.5) * cs : w / 2, tall ? h / 2 : (b.r + 0.5) * cs);
        gl.uniform2f(u.uBox, tall ? cs * 0.85 : w / 2, tall ? h / 2 : cs * 0.85);
        gl.uniform1f(u.uTurned, tall ? 1 : 0);
        gl.uniform1f(u.uCells, (tall ? h : w) / cs / 2);
        gl.uniform1f(u.uLife, b.life / b.max);
        gl.uniform3fv(u.uColor, G.rgb(b.color));
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }
    }
    if (rings.length) {
      const u = start(P.ring);
      gl.uniform1f(u.uCell, cs);
      for (const r of rings) {
        const k = r.life / r.max;
        const radius = r.r0 + (r.r1 - r.r0) * Stars.ease.outQuad(k);
        const reach = radius + cs;
        gl.uniform2f(u.uMid, r.x, r.y);
        gl.uniform2f(u.uBox, reach, reach);
        gl.uniform1f(u.uReachPx, reach);
        gl.uniform1f(u.uRadius, radius);
        gl.uniform1f(u.uLife, k);
        gl.uniform3fv(u.uColor, G.rgb(r.color));
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }
    }
    if (particles.length) {
      const data = new Float32Array(particles.length * 7);
      particles.forEach((p, i) => data.set([p.x, p.y, p.size, 1 - p.life / p.max, ...G.rgb(p.color)], i * 7));
      const u = start(P.spark);
      gl.uniform1f(u.uDpr, S.dpr);
      const { at } = P.spark;
      gl.bindBuffer(gl.ARRAY_BUFFER, sparks);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
      gl.disableVertexAttribArray(0);
      at.forEach((a, i) => { gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, i ? 3 : 4, gl.FLOAT, false, 28, i * 16); });
      gl.drawArrays(gl.POINTS, 0, particles.length);
      at.forEach((a) => gl.disableVertexAttribArray(a));
      gl.bindBuffer(gl.ARRAY_BUFFER, quad);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    }
  }

  const waves = new Float32Array(MAX_WAVES * 4);
  const wells = new Float32Array(MAX_HOLES * 3);
  function end(still) {
    if (!live) return;
    live = false;
    layer.guard((gl) => {
      const w = canvas.width / S.dpr;
      const h = canvas.height / S.dpr;
      gl.disable(gl.BLEND);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, scene);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, boardCanvas);
      if (progress.blur) {
        bright.resize(Math.ceil(canvas.width / 4), Math.ceil(canvas.height / 4));
        blur.resize(bright.w, bright.h);
        const pass = ({ p, u }, from, to, x, y) => {
          to.bind();
          gl.bindTexture(gl.TEXTURE_2D, from);
          gl.useProgram(p);
          gl.uniform2f(u.uPx || u.uStep, x, y);
          gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        };
        pass(P.bright, scene, bright, 1 / canvas.width, 1 / canvas.height);
        for (const k of [1, 2]) {
          pass(P.blur, bright.tex, blur, k / bright.w, 0);
          pass(P.blur, blur.tex, bright, 0, k / bright.h);
        }
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, canvas.width, canvas.height);
      const { p, u } = P.final;
      gl.useProgram(p);
      gl.uniform1i(u.uTex, 0);
      gl.uniform1i(u.uBloom, 1);
      gl.bindTexture(gl.TEXTURE_2D, scene);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, bright.tex);
      gl.activeTexture(gl.TEXTURE0);
      gl.uniform2f(u.uSize, w, h);
      gl.uniform1f(u.uCell, S.cs);
      gl.uniform1f(u.uBloomAmt, progress.blur ? 0.35 : 0);
      waves.fill(0);
      // the newest rings; small ones (a cracked dwarf) are too weak to bend anything
      if (!still) {
        rings.filter((r) => Math.max(r.r0, r.r1) > S.cs).slice(-MAX_WAVES).forEach((r, i) => {
          const k = r.life / r.max;
          waves.set([r.x, r.y, r.r0 + (r.r1 - r.r0) * Stars.ease.outQuad(k), 1 - k], i * 4);
        });
      }
      gl.uniform4fv(u.uWave, waves);
      wells.fill(0);
      wells.set(holes.slice(0, wells.length));
      gl.uniform3fv(u.uHole, wells);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      gl.enable(gl.BLEND);
      drawFx(gl, w, h);
      // the 2D board lies underneath: leave only its background
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, boardCanvas.width, boardCanvas.height);
    });
  }

  Stars.board3d = {
    begin, end, layer, special,
    get live() { return live; },
    star: (c, type, cx, cy, size) => piece(c, `s${type}`, cx, cy, size),
    dwarf: (c, cx, cy, size, hp) => piece(c, hp < L.DWARF_HP ? 'd1' : 'd0', cx, cy, size),
    planet: (c, cx, cy, size, look) => piece(c, `p${look || 0}`, cx, cy, size),
  };
  // the pictures exist before the first game: the windows of the menu show the same stars as the boards
  if (begin(true)) Stars.drawMenuIcons();
  live = false;
})();
