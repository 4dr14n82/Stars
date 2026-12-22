// Stars — the boards of every mode in WebGL. begin() draws one living picture of every piece (stars, black hole, dwarfs,
// planets) into a sheet of tiles; the modes keep drawing their board through core.js, which takes the pieces from that
// sheet. end() passes the finished board through WebGL: shock waves and black holes bend it, bright things glow.
(() => {
  'use strict';

  const Stars = window.Stars;
  const { $, S, L, ctx, boardCanvas, progress, rings, PLANET_PALETTES } = Stars;
  const G = Stars.gl;
  const canvas = $('board-gl');
  const COLS = 4;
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
  // burnt-out dwarf: dark rock with craters; after the first hit glowing cracks open
  const DWARF_FS = `
    precision highp float; varying vec2 vUv; uniform float uTime, uGlow, uCrack; ${G.NOISE}
    float rock(vec3 q) { float v = fbm(q * 1.8 + 40.0); float c = noise(q * 3.0 + 70.0); return v * 0.9 - smoothstep(0.62, 0.82, c) * 0.35; }
    void main() {
      float r = length(vUv);
      float halo = exp(-max(r - 0.97, 0.0) * 6.0) * mix(0.28, 0.7, uCrack) * mix(0.4, 1.0, uGlow) * smoothstep(1.8, 1.1, r);
      vec4 col = vec4(vec3(1.0, 0.3, 0.16) * halo, halo * 0.5);
      if (r < 1.03) {
        vec3 n = vec3(vUv, sqrt(max(1.0 - r * r, 0.0)));
        float c = cos(uTime * 0.12), s = sin(uTime * 0.12);
        vec3 q = vec3(c * n.x + s * n.z, n.y, c * n.z - s * n.x);
        float h = rock(q);
        vec3 bump = vec3(rock(q + vec3(0.04, 0.0, 0.0)) - h, rock(q + vec3(0.0, 0.04, 0.0)) - h, 0.0) * 5.0;
        float lit = max(dot(normalize(n - bump), normalize(vec3(-0.5, 0.6, 0.62))), 0.0);
        vec3 body = mix(vec3(0.13, 0.14, 0.2), vec3(0.5, 0.52, 0.64), h) * (0.22 + 1.15 * lit);
        body += vec3(1.0, 0.42, 0.3) * pow(1.0 - n.z, 3.0) * 0.55;
        float seam = abs(fbm(q * 1.7 + 11.0) - 0.47);
        float fire = 0.75 + 0.25 * sin(uTime * 3.0 + q.x * 5.0);
        body += (vec3(1.0, 0.32, 0.06) * smoothstep(0.075, 0.0, seam) + vec3(1.0, 0.85, 0.5) * smoothstep(0.022, 0.0, seam)) * uCrack * fire * 1.25;
        col = mix(col, vec4(body, 1.0), smoothstep(1.03, 0.97, r));
      }
      gl_FragColor = col;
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
        if (s > 0.0) q -= v / max(d, 1.0) * s * 0.16 * smoothstep(0.42 * s, 0.62 * s, d) * smoothstep(1.25 * s, 0.62 * s, d);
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

  // tiles: 0-6 stars by class, then the black hole, the dwarf (whole, cracked) and three planets
  const HOLE = 7;
  const DWARF = 8;
  const PLANET = 10;
  const COUNT = 13;
  const sheet = document.createElement('canvas'); // a 2D copy of the tiles: cheap to draw from many times
  const sheetCtx = sheet.getContext('2d');
  const used = new Set(); // tiles asked for since the last begin(); the others are not redrawn
  const holes = [];
  let P;
  let scene, bright, blur;
  let tilePx = 0;
  let filled = false;
  let live = false; // between begin() and end() of a working layer

  const layer = G.layer(canvas, 'gl-board', (gl) => {
    P = {
      star: G.program(gl, TILE_VS, G.STAR_FS), hole: G.program(gl, TILE_VS, HOLE_FS), dwarf: G.program(gl, TILE_VS, DWARF_FS), planet: G.program(gl, TILE_VS, PLANET_FS),
      bright: G.program(gl, FULL_VS, BRIGHT_FS), blur: G.program(gl, FULL_VS, BLUR_FS), final: G.program(gl, FULL_VS, FINAL_FS),
    };
    G.quad(gl);
    scene = G.texture(gl);
    bright = G.target(gl);
    blur = G.target(gl);
    filled = false;
  });

  function drawTile(gl, i, t) {
    const glow = progress.blur ? 1 : 0;
    const start = ({ p, u }, reach) => {
      gl.useProgram(p);
      gl.uniform1f(u.uTime, t);
      gl.uniform1f(u.uReach, reach);
      if (u.uGlow) gl.uniform1f(u.uGlow, glow);
      return u;
    };
    if (i < HOLE) {
      const look = G.looks[i];
      const u = start(P.star, REACH / (look.size > 1 ? 1.1 : 1));
      G.setLook(gl, u, look);
      gl.uniform1f(u.uGlow, glow ? 0.2 : 0.08);
      gl.uniform1f(u.uSharp, 1);
      gl.uniform1f(u.uDim, 1);
      gl.uniform1f(u.uCalm, 0.82);
    } else if (i === HOLE) {
      start(P.hole, REACH);
    } else if (i < PLANET) {
      gl.uniform1f(start(P.dwarf, REACH).uCrack, i - DWARF);
    } else {
      const u = start(P.planet, REACH);
      const pal = PLANET_PALETTES[i - PLANET];
      gl.uniform1f(u.uLook, i - PLANET);
      for (const [name, hex] of [['uLight', pal.light], ['uMid', pal.mid], ['uDark', pal.dark], ['uDetail', pal.detail], ['uRim', pal.rim]]) if (u[name]) gl.uniform3fv(u[name], G.rgb(hex));
    }
    gl.viewport((i % COLS) * tilePx, canvas.height - (Math.floor(i / COLS) + 1) * tilePx, tilePx, tilePx);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  // Before the board is drawn. A tile's first use shows the picture made when the board was laid out.
  function begin(still) {
    holes.length = 0;
    live = layer.guard((gl) => {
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
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      const t = still ? 2 : (S.time / 1000) % 1000;
      for (let i = 0; i < COUNT; i++) {
        if (filled && !used.has(i)) continue;
        drawTile(gl, i, t);
        const x = (i % COLS) * px;
        const y = Math.floor(i / COLS) * px;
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
  function piece(c, i, cx, cy, size) {
    if (!layer.on || !filled) return false;
    if (c === ctx) used.add(i);
    const s = size * SPAN;
    c.drawImage(sheet, (i % COLS) * tilePx, Math.floor(i / COLS) * tilePx, tilePx, tilePx, cx - s / 2, cy - s / 2, s, s);
    return true;
  }
  function hole(c, cx, cy, size) {
    if (!piece(c, HOLE, cx, cy, size)) return false;
    if (c === ctx && holes.length < MAX_HOLES * 3) holes.push(cx, cy, size);
    return true;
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
      // the 2D board lies underneath: leave only its background
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, boardCanvas.width, boardCanvas.height);
    });
  }

  Stars.board3d = {
    begin, end, layer, hole,
    star: (c, type, cx, cy, size) => piece(c, type, cx, cy, size),
    dwarf: (c, cx, cy, size, hp) => piece(c, DWARF + (hp < L.DWARF_HP ? 1 : 0), cx, cy, size),
    planet: (c, cx, cy, size, look) => piece(c, PLANET + (look || 0), cx, cy, size),
  };
  // the pictures exist before the first game: the windows of the menu show the same stars as the boards
  if (begin(true)) Stars.drawMenuIcons();
  live = false;
})();
