// Stars — the sky of every screen, the menu, the level map and the frame of the game screen in WebGL. The HTML stays in
// place, partly invisible: it gives the layout, the texts, the taps, the keyboard and the screen reader; the parts are
// drawn by glass.js. core.js calls Stars.menu3d.frame() on every frame.
(() => {
  'use strict';

  const Stars = window.Stars;
  const { $, S, progress } = Stars;
  const G = Stars.gl;
  const { make, turnOf, tintOf, isGold, feel, EYE, BOX_VS, LIGHTS } = Stars.glass;
  const canvas = $('gl');
  const logo = document.querySelector('.orbit .logo');
  const SLICES = 14; // layers that make the letters thick
  const PAD = 12; // room around the logo in its texture

  const FLAT_VS = 'attribute vec2 aPos; varying vec2 vUv; void main() { vUv = aPos * 0.5 + 0.5; gl_Position = vec4(aPos, 0.0, 1.0); }';
  // slow clouds, drawn small and stretched over the screen
  const CLOUD_FS = `
    precision highp float; varying vec2 vUv; uniform float uTime, uTall; ${G.NOISE}
    void main() {
      vec2 p = vec2(vUv.x, (1.0 - vUv.y)); vec2 q = vec2(p.x, p.y * uTall);
      vec3 col = mix(vec3(0.024, 0.039, 0.122), vec3(0.043, 0.024, 0.125), p.y);
      float a = fbm(vec3(q * 2.2 + 9.0, uTime * 0.03));
      float b = fbm(vec3(q * 3.1 + a * 1.8 + 31.0, uTime * 0.04 + 5.0));
      float c = smoothstep(0.3, 0.8, b);
      col += vec3(0.31, 0.24, 0.78) * 0.30 * c * smoothstep(0.75, 0.0, distance(p, vec2(0.2, 0.25)));
      col += vec3(0.78, 0.24, 0.55) * 0.30 * smoothstep(0.35, 0.8, a) * smoothstep(0.7, 0.0, distance(p, vec2(0.85, 0.7)));
      col += vec3(0.16, 0.47, 0.78) * 0.24 * c * smoothstep(0.7, 0.0, distance(p, vec2(0.5, 0.98)));
      gl_FragColor = vec4(col, 1.0);
    }`;
  const COPY_FS = `
    precision highp float; varying vec2 vUv; uniform sampler2D uTex;
    void main() { gl_FragColor = vec4(texture2D(uTex, vUv).rgb + (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5) - 0.5) / 200.0, 1.0); }`; // the grain hides banding
  // aStar: x, y (0..1), radius, phase. uFly 0 = twinkling sky, 1 = flying towards the player (menu).
  const DOTS_VS = `
    attribute vec4 aStar; uniform vec2 uView; uniform float uTime, uFly, uDpr; varying float vA;
    void main() {
      float z = 1.0 - fract(aStar.w + uTime / 26.0) * 0.92;
      vec2 mid = vec2(0.5, 0.4);
      vec2 at = mix(aStar.xy, mid + (aStar.xy - mid) * 0.55 / z, uFly);
      float r = mix(aStar.z, min(2.6, aStar.z * 0.5 / z + 0.2), uFly);
      vA = mix(0.35 + 0.65 * abs(sin(aStar.w * 6.283 + uTime * (0.3 + aStar.z * 0.8))), min(1.0, (1.0 - z) * 2.2) * 0.8, uFly);
      gl_Position = vec4((at * 2.0 - 1.0) * vec2(1.0, -1.0), 0.0, 1.0);
      gl_PointSize = (r * 2.0 + 1.0) * uDpr;
    }`;
  const DOTS_FS = 'precision mediump float; varying float vA; void main() { float a = smoothstep(0.5, 0.25, length(gl_PointCoord - 0.5)) * vA; gl_FragColor = vec4(a); }';
  const LOGO_FS = `
    precision highp float; varying vec2 vUv; varying vec3 vAt; uniform sampler2D uText; uniform vec2 uPx; uniform float uFront; uniform mat3 uTurnF; ${LIGHTS}
    float mask(vec2 p) { return texture2D(uText, p).a; }
    void main() {
      vec2 p = vUv * 0.5 + 0.5;
      float a = mask(p);
      if (a < 0.02) discard;
      float y = 1.0 - p.y;
      vec3 base = mix(vec3(1.0, 0.35, 0.31), vec3(1.0, 0.6, 0.24), smoothstep(0.2, 0.36, y));
      base = mix(base, vec3(1.0, 0.89, 0.48), smoothstep(0.36, 0.58, y));
      base = mix(base, vec3(1.0, 0.98, 0.9), smoothstep(0.6, 0.8, y));
      vec3 col;
      if (uFront > 0.5) {
        vec2 g = vec2(0.0); // slope of the bevelled edge, from the mask around this point
        for (int i = 0; i < 8; i++) {
          float t = float(i) * 0.7854; vec2 d = vec2(cos(t), sin(t));
          g -= d * (mask(p + d * uPx * 2.0) + mask(p + d * uPx * 4.0));
        }
        vec3 n = normalize(uTurnF * normalize(vec3(g * 0.42, 1.0)));
        float key = dot(n, normalize(vec3(-0.4, -0.75, 0.55)));
        col = base * (0.52 + 0.62 * max(key, 0.0)) + vec3(1.0, 0.95, 0.8) * pow(max(key, 0.0), 14.0) * 0.35 + lights(vAt, n, 5200.0, 0.8) * 0.55;
      } else {
        col = base * vec3(0.5, 0.26, 0.2) + lights(vAt, vec3(0.0, 0.0, 1.0), 5200.0, 0.0) * 0.12;
      }
      gl_FragColor = vec4(col, 1.0) * a;
    }`;
  let P; // programs
  let g; // glass parts
  let quad, dots, dotCount, cloud, logoTex;
  let size = '';
  let dpr = 1;
  let dirty = true; // texts or layout changed: read the page again
  let items = []; // what the open screen shows: { el, kind, x, y, w, h, rect, tint, press, hot }
  let logoAt = null;
  let fly = 1;
  let openAt = 0; // when the screen was opened: the parts fly in
  let seen = '';
  let cloudAt = 0; // when the clouds were drawn last
  let skip = false;
  let bar = 0; // the shown value of the progress bar

  const layer = G.layer(canvas, 'gl-sky', (gl) => {
    P = { cloud: G.program(gl, FLAT_VS, CLOUD_FS), copy: G.program(gl, FLAT_VS, COPY_FS), dots: G.program(gl, DOTS_VS, DOTS_FS), logo: G.program(gl, BOX_VS, LOGO_FS) };
    g = make(gl);
    P.dots.at = gl.getAttribLocation(P.dots.p, 'aStar');
    quad = G.quad(gl);
    dots = gl.createBuffer();
    cloud = G.target(gl);
    logoTex = G.texture(gl);
    size = '';
    dirty = true;
    cloudAt = -1e9;
  }, true);

  function fit(gl) {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const d = G.quality.dpr();
    const key = [w, h, d].join();
    if (key === size) return;
    size = key;
    dpr = d;
    dirty = true;
    canvas.width = Math.round(w * d);
    canvas.height = Math.round(h * d);
    cloudAt = -1e9;
    cloud.resize(Math.ceil(w / 4), Math.ceil(h / 4));
    dotCount = Math.round((w * h) / 2600);
    const data = new Float32Array(dotCount * 4);
    for (let i = 0; i < data.length; i += 4) data.set([Math.random(), Math.random(), Math.random() * 1.3 + 0.2, Math.random()], i);
    gl.bindBuffer(gl.ARRAY_BUFFER, dots);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, quad);
  }
  function upload(gl, tex, cv) {
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, cv);
  }

  // On the game screen the page keeps drawing its texts (they change all the time) and only the glass is WebGL.
  const PARTS = {
    menu: '.btn, .tagline',
    map: '.btn, h2, .total-stars, .chapter, .level-btn',
    game: '.hud, .hud .btn, .game-footer .btn, .progress, #board',
  };
  const ICONS = ['btn-infinity', 'btn-spin', 'btn-comet', 'btn-binary']; // in the order of the shader's icons
  function kindOf(el) {
    if (el.classList.contains('btn')) return 'btn';
    if (el.classList.contains('level-btn')) return 'level';
    if (el.classList.contains('progress')) return 'bar';
    if (el.id === 'board' || el.classList.contains('hud')) return 'frame';
    return 'text';
  }
  function readScreen(gl) {
    dirty = false;
    const root = $(S.screen);
    const top = root.scrollTop;
    const old = new Map(items.map((it) => [it.el, it]));
    items = [];
    for (const el of root.querySelectorAll(PARTS[S.screen])) {
      const w = el.offsetWidth || (el.id === 'board' ? el.getBoundingClientRect().width : 0);
      const h = el.offsetHeight;
      if (!w || !h) continue;
      const b = el.getBoundingClientRect(); // its centre does not depend on the :active scale of the page
      const kind = kindOf(el);
      const { press = 0, hot = 0 } = old.get(el) || {};
      const sign = S.screen === 'menu' && el.querySelector('.infinity-sign');
      const icon = sign ? { kind: ICONS.indexOf(el.id), dy: sign.getBoundingClientRect().top + sign.offsetHeight / 2 - b.top - b.height / 2, size: sign.offsetHeight * 0.72 } : null;
      items.push({ el, icon, kind, x: b.left + b.width / 2, y: b.top + b.height / 2 + top, w, h, press, hot, tint: tintOf(el), pad: kind === 'level' ? 8 : 0, shade: kind === 'level' });
    }
    items.sort((a, b) => (b.kind === 'frame') - (a.kind === 'frame')); // frames lie under their buttons
    if (S.screen !== 'game') g.read(items, dpr);
    if (S.screen === 'menu') readLogo(gl, top);
  }
  function readLogo(gl, top) {
    const css = getComputedStyle(logo);
    const lw = logo.offsetWidth + PAD * 2;
    const lh = logo.offsetHeight + PAD * 2;
    const lk = dpr * 1.3; // the near side of the turned logo is magnified
    const lc = document.createElement('canvas');
    lc.width = Math.round(lw * lk);
    lc.height = Math.round(lh * lk);
    const l = lc.getContext('2d');
    l.scale(lk, lk);
    l.font = `${css.fontWeight} ${css.fontSize} ${css.fontFamily}`;
    if ('letterSpacing' in l) l.letterSpacing = css.letterSpacing;
    l.textAlign = 'center';
    l.textBaseline = 'middle';
    l.fillStyle = '#fff';
    l.fillText(logo.textContent, lw / 2, lh / 2);
    upload(gl, logoTex, lc);
    const b = logo.getBoundingClientRect();
    logoAt = { x: b.left + b.width / 2, y: b.top + b.height / 2 + top, box: [lw / 2, lh / 2], px: [1 / lw, 1 / lh] };
  }

  function drawSky(gl, t, still) {
    fly += ((S.screen === 'menu' && !still ? 1 : 0) - fly) * 0.06;
    gl.disable(gl.BLEND);
    if (Math.abs(S.time - cloudAt) > 90) { // they drift so slowly that ten pictures a second are enough
      cloudAt = S.time;
      cloud.bind();
      gl.useProgram(P.cloud.p);
      gl.uniform1f(P.cloud.u.uTime, t);
      gl.uniform1f(P.cloud.u.uTall, window.innerHeight / window.innerWidth);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.useProgram(P.copy.p);
    gl.bindTexture(gl.TEXTURE_2D, cloud.tex);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.enable(gl.BLEND);
    const { p, u, at } = P.dots;
    gl.useProgram(p);
    gl.uniform1f(u.uTime, t);
    gl.uniform1f(u.uFly, fly);
    gl.uniform1f(u.uDpr, dpr);
    gl.bindBuffer(gl.ARRAY_BUFFER, dots);
    gl.enableVertexAttribArray(at);
    gl.vertexAttribPointer(at, 4, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.POINTS, 0, dotCount);
    gl.bindBuffer(gl.ARRAY_BUFFER, quad);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  }

  // A button or a text: flies in when the screen opens, sways a little, sinks under the finger.
  function drawPart(it, i, y, t, still) {
    const inn = still ? 1 : Math.min(1, Math.max(0, (S.time - openAt - 60 - Math.min(i, 12) * 55) / 480));
    const alpha = Math.min(1, inn * 2);
    if (it.kind === 'text') { g.label({ x: it.x, y, w: it.w, h: it.h, rect: it.rect, alpha }); return; }
    const e = Stars.ease.outBack(inn);
    const hot = feel(it);
    const sway = still ? 0 : 1;
    const k = Math.min(1, 150 / it.w); // wide buttons turn less, so their ends stay readable
    const at = { x: it.x, y: y + it.press, w: it.w, h: it.h, rect: it.rect, tint: it.tint, gold: isGold(it.el), hot, inner: !!it.icon, corner: it.el.id === 'btn-play' ? 99 : it.icon ? 16 : 14,
      z: (1 - e) * -260 - it.press * 22, alpha: alpha * (it.el.disabled ? 0.6 : 1),
      ry: Math.sin(t * 0.8 + i * 0.7) * 0.13 * k * sway + (1 - e) * 0.9, rx: (Math.cos(t * 0.63 + i * 0.9) * 0.07 - 0.03) * sway };
    g.pane(at);
    if (it.icon) g.icon(at, it.icon.kind, it.icon.dy, it.icon.size * (1 + 0.08 * hot));
  }

  function drawMenu(gl, t, still) {
    const W = window.innerWidth;
    const top = $('menu').scrollTop;
    const at = [logoAt.x, logoAt.y - top];
    const R = Math.min(W * 0.385, 215);
    const stars = G.looks.map((look, i) => {
      const a = t / 2.8 + (i / G.looks.length) * Math.PI * 2;
      const x = Math.cos(a) * R;
      const z = Math.sin(a) * R; // near half below the letters, far half above
      return { look, at: [at[0] + x, at[1] + z * 0.2 - x * 0.1, z] };
    }).sort((a, b) => a.at[2] - b.at[2]);
    g.begin(W, window.innerHeight, t, stars);
    items.forEach((it, i) => drawPart(it, i, it.y - top, t, still));

    const drawStars = (list) => {
      for (const s of list) g.star({ at: s.at, eye: at, look: s.look, size: Math.min(17, W * 0.042) * s.look.size, dim: 0.8 + 0.2 * s.at[2] / R });
    };
    drawStars(stars.filter((s) => s.at[2] <= 0));
    const turn = turnOf(Math.sin(t * 0.7) * 0.42, 0.06 - Math.cos(t * 0.53) * 0.13);
    const u = g.use(P.logo, at[0], at[1]);
    gl.bindTexture(gl.TEXTURE_2D, logoTex);
    gl.uniform3f(u.uAt, at[0], at[1], 0);
    gl.uniform2fv(u.uBox, logoAt.box);
    gl.uniform2fv(u.uPx, logoAt.px);
    gl.uniformMatrix3fv(u.uTurn, false, turn);
    gl.uniformMatrix3fv(u.uTurnF, false, turn);
    for (let i = 0; i <= SLICES; i++) {
      gl.uniform1f(u.uDepth, (i / SLICES - 1) * 18 + 9);
      gl.uniform1f(u.uFront, i === SLICES ? 1 : 0);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    drawStars(stars.filter((s) => s.at[2] > 0));
  }

  // Level map: a won level is a star (1 star red, 2 blue, 3 gold), the next one shines white, a locked one is burnt out.
  const WON = [6, 1, 2, 0]; // index in G.looks by the number of stars
  function drawMap(t, still) {
    const H = window.innerHeight;
    const top = $('map').scrollTop;
    g.begin(window.innerWidth, H, t);
    const shown = items.filter((it) => Math.abs(it.y - top - H / 2) < H / 2 + it.h);
    shown.forEach((it, i) => {
      const y = it.y - top;
      if (it.kind !== 'level') { drawPart(it, i, y, t, still); return; }
      const inn = still ? 1 : Math.min(1, Math.max(0, (S.time - openAt - (y / H) * 260) / 260));
      if (inn <= 0) return;
      const hot = feel(it);
      const now = it.el.classList.contains('current');
      const r = it.w * 0.4 * (0.6 + 0.4 * Stars.ease.outBack(inn)) * (1 + 0.06 * hot - 0.1 * it.press) * (now && !still ? 1.02 + 0.05 * Math.sin(t * 3.5) : 1);
      const at = [it.x, y, 0];
      if (it.el.disabled) g.dwarf({ at, size: r * 0.92, dim: 0.62 * inn });
      else {
        const n = it.el.querySelectorAll('.lv-stars .on').length;
        g.star({ at, look: G.looks[now ? 5 : WON[n]], size: r, rays: now ? 8 : 0, sharp: now ? 1 : 0, reach: now ? 1.9 : 1.6, calm: now ? 0.6 : 0.52 + 0.2 * hot, glow: now ? 0.7 : 0.3, dim: inn });
      }
      g.label({ x: it.x, y, w: it.w + it.pad * 2, h: it.h + it.pad * 2, rect: it.rect, alpha: inn });
    });
  }

  const FRAME = G.rgb('#6f86e8');
  function drawGame(t) {
    g.begin(window.innerWidth, window.innerHeight, t);
    for (const it of items) {
      if (it.kind === 'frame') {
        g.pane({ ...it, tint: FRAME, corner: it.el.id === 'board' ? 18 : 16, body: 0.72, fill: it.el.id === 'board' ? 0 : 0.7 });
      } else if (it.kind === 'bar') {
        const want = (parseFloat($('hud-progress').style.width) || 0) / 100;
        bar += (want - bar) * 0.12;
        g.bar({ ...it, value: bar });
      } else {
        g.pane({ ...it, tint: tintOf(it.el), gold: isGold(it.el), hot: Math.max(feel(it), it.el.classList.contains('ready') ? 0.35 + 0.25 * Math.sin(t * 4) : 0), alpha: it.el.disabled ? 0.6 : 1 });
      }
    }
  }

  // Returns true when it has drawn the sky and the open screen.
  function frame(still) {
    // behind an open window every second picture is enough; the canvas keeps the last one
    skip = !skip && layer.on && S.screen === seen && (Stars.modalOpen() || Stars.howtoOpen());
    if (skip && Stars.progress.webgl !== false) return true;
    return layer.guard((gl) => {
      fit(gl);
      const t = still ? 1.1 : S.time / 1000;
      if (S.screen !== seen || Stars.starting) { openAt = S.time; dirty = true; seen = S.screen; bar = 0; }
      drawSky(gl, t, still);
      if (dirty) readScreen(gl);
      if (S.screen === 'menu') drawMenu(gl, t, still);
      else if (S.screen === 'map') drawMap(t, still);
      else drawGame(t);
    });
  }
  const touch = () => { dirty = true; };
  for (const name of ['menu', 'map']) new MutationObserver(touch).observe($(name), { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['hidden', 'disabled'] });
  new MutationObserver(touch).observe($('game'), { subtree: true, attributes: true, attributeFilter: ['hidden'] });
  if (window.ResizeObserver) {
    const ro = new ResizeObserver(touch);
    for (const el of document.querySelectorAll('.hud, .progress, #board, .game-footer, .game-footer .btn')) ro.observe(el);
  }
  if (document.fonts) {
    document.fonts.ready.then(touch);
    document.fonts.addEventListener('loadingdone', touch);
  }
  Stars.menu3d = { frame, layer };
})();
