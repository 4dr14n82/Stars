// Stars — the sky of every screen and the whole menu in WebGL: thick letters, star spheres circling them and buttons
// of dark glass whose edges catch the light of those stars. The HTML menu stays in place, invisible: it gives the layout, the texts,
// the taps, the keyboard and the screen reader. core.js calls Stars.menu3d.frame() on every frame.
(() => {
  'use strict';

  const Stars = window.Stars;
  const { $, S, progress } = Stars;
  const G = Stars.gl;
  const canvas = $('gl');
  const menu = $('menu');
  const logo = document.querySelector('.orbit .logo');
  const EYE = 560; // distance of the eye in CSS px; smaller = stronger perspective
  const SLICES = 14; // layers that make the letters thick
  const PAD = 12; // room around the logo in its texture
  const GLOW = 26; // room around a button for its light and its thickness
  const TINTS = { 'btn-play': '#ffc648', 'btn-infinity': '#38c8f0', 'btn-spin': '#9a6cff', 'btn-comet': '#ff8a2c', 'btn-binary': '#ff5cc8' };
  const PLAIN = '#7f93e6';
  const CORNER = 14; // as in style.css

  // Page coordinates in CSS px (y down); z towards the eye. uEyeAt = the point the perspective converges on.
  const PROJECT = `
    uniform vec2 uView, uEyeAt; uniform float uEye;
    vec4 project(vec3 p) {
      float w = 1.0 - p.z / uEye;
      vec2 q = uEyeAt + (p.xy - uEyeAt) / w;
      return vec4((q / uView * 2.0 - 1.0) * vec2(1.0, -1.0) * w, 0.0, w);
    }`;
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
  const STAR_VS = `
    attribute vec2 aPos; uniform vec3 uAt; uniform float uSize, uReach; varying vec2 vUv; ${PROJECT}
    void main() { vUv = aPos * uReach; gl_Position = project(uAt + vec3(vUv.x, -vUv.y, 0.0) * uSize); }`;
  // a turned rectangle: the logo's slices and the buttons
  const BOX_VS = `
    attribute vec2 aPos; uniform vec3 uAt; uniform vec2 uBox; uniform mat3 uTurn; uniform float uDepth; varying vec2 vUv; varying vec3 vAt; ${PROJECT}
    void main() { vUv = aPos; vAt = uAt + uTurn * vec3(aPos.x * uBox.x, aPos.y * uBox.y, uDepth); gl_Position = project(vAt); }`;
  const LIGHTS = `
    uniform vec3 uStar[7], uGlowCol[7];
    vec3 lights(vec3 at, vec3 n, float reach, float shine) {
      vec3 sum = vec3(0.0);
      for (int i = 0; i < 7; i++) {
        vec3 l = uStar[i] - at; float d2 = dot(l, l); l = normalize(l);
        float spec = pow(max(dot(reflect(-l, n), vec3(0.0, 0.0, 1.0)), 0.0), 18.0) * shine;
        sum += uGlowCol[i] * (max(dot(l, n), 0.0) + spec) * reach / (d2 + reach * 0.3);
      }
      return sum;
    }`;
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
  // A thin pane of dark glass: a sharp edge that catches the light of the passing stars, and behind it, moved by the
  // turn (uShift), the fainter edge of its back side.
  const BTN_FS = `
    precision highp float; varying vec2 vUv; varying vec3 vAt;
    uniform sampler2D uText; uniform vec4 uRect; uniform vec2 uBox, uHalf, uShift; uniform float uGold, uHot, uSoft, uAlpha; uniform vec3 uTint; uniform mat3 uTurnF; ${LIGHTS}
    float pane(vec2 p) { vec2 q = abs(p) - uHalf + ${CORNER}.0; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - ${CORNER}.0; }
    void main() {
      vec2 p = vUv * uBox;
      float d = pane(p);
      float back = pane(p - uShift);
      float y = p.y / uHalf.y * 0.5 + 0.5;
      float halo = exp(-max(d, 0.0) / 6.0) * (0.07 + 0.09 * uGold + 0.3 * uHot) * uSoft * smoothstep(${GLOW}.0, 8.0, d);
      vec4 col = vec4(uTint * halo, halo * 0.3);
      float rear = smoothstep(1.1, 0.2, abs(back + 0.5)) * 0.3 + smoothstep(0.6, -0.6, back) * 0.12;
      col += vec4(uTint * rear * 0.8, rear * 0.5) * (1.0 - col.a);
      float face = smoothstep(0.6, -0.6, d);
      vec3 flat_n = normalize(uTurnF * vec3(0.0, 0.0, 1.0));
      vec2 e = vec2(pane(p + vec2(0.5, 0.0)) - pane(p - vec2(0.5, 0.0)), pane(p + vec2(0.0, 0.5)) - pane(p - vec2(0.0, 0.5)));
      vec3 edge_n = normalize(uTurnF * normalize(vec3(e * 1.6, 1.0)));
      vec3 glass = vec3(0.03, 0.042, 0.12) + uTint * mix(0.13, 0.36, uGold) * (1.0 - y) * (1.0 - 0.35 * y) + uTint * 0.16 * uHot;
      glass += uTint * exp(d / 7.0) * 0.1 + lights(vAt, flat_n, 2600.0, 0.5) * 0.16;
      col = mix(col, vec4(glass, 1.0), face * 0.8);
      float line = smoothstep(1.15, 0.25, abs(d + 0.7));
      vec3 rim = uTint * (0.42 + 0.35 * uGold + 0.4 * uHot) * (1.15 - 0.55 * y) + vec3(0.3) * max(-e.y, 0.0) + lights(vAt, edge_n, 6500.0, 2.5) * 0.9;
      col += vec4(min(rim, vec3(1.0)) * line, line * 0.6) * (1.0 - 0.3 * col.a);
      vec4 ink = texture2D(uText, uRect.xy + (p / uHalf * 0.5 + 0.5) * uRect.zw) * face;
      col = ink + col * (1.0 - ink.a);
      gl_FragColor = clamp(col, 0.0, 1.0) * uAlpha;
    }`;
  const LABEL_FS = `
    precision highp float; varying vec2 vUv; uniform sampler2D uText; uniform vec4 uRect; uniform float uAlpha;
    void main() { gl_FragColor = texture2D(uText, uRect.xy + (vUv * 0.5 + 0.5) * uRect.zw) * uAlpha; }`;

  let P; // programs
  let quad, dots, dotCount, cloud, logoTex, textTex;
  let size = '';
  let dpr = 1;
  let dirty = true; // texts or layout changed: read the HTML menu again
  let items = []; // buttons and labels: { el, x, y, w, h, rect, tint, gold, press, hot }
  let logoAt = null;
  let fly = 1;
  let openAt = 0; // when the menu was opened: the buttons fly in
  let seen = false;

  const layer = G.layer(canvas, 'gl-sky', (gl) => {
    P = {
      cloud: G.program(gl, FLAT_VS, CLOUD_FS), copy: G.program(gl, FLAT_VS, COPY_FS), dots: G.program(gl, DOTS_VS, DOTS_FS),
      star: G.program(gl, STAR_VS, G.STAR_FS), logo: G.program(gl, BOX_VS, LOGO_FS), btn: G.program(gl, BOX_VS, BTN_FS), label: G.program(gl, BOX_VS, LABEL_FS),
    };
    P.dots.at = gl.getAttribLocation(P.dots.p, 'aStar');
    quad = G.quad(gl);
    dots = gl.createBuffer();
    cloud = G.target(gl);
    logoTex = G.texture(gl);
    textTex = G.texture(gl);
    size = '';
    dirty = true;
  });

  function fit(gl) {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const d = Math.min(window.devicePixelRatio || 1, 2.5);
    const key = [w, h, d].join();
    if (key === size) return;
    size = key;
    dpr = d;
    dirty = true;
    canvas.width = Math.round(w * d);
    canvas.height = Math.round(h * d);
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

  // Draws every text of el the way the page would, word by word, at its place in the menu.
  function drawTexts(c, el, dx, dy) {
    const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    const range = document.createRange();
    while (walk.nextNode()) {
      const node = walk.currentNode;
      const css = getComputedStyle(node.parentElement);
      let alpha = 1;
      for (let e = node.parentElement; e && e !== el; e = e.parentElement) alpha *= +getComputedStyle(e).opacity;
      c.globalAlpha = alpha;
      c.font = `${css.fontWeight} ${css.fontSize} ${css.fontFamily}`;
      c.fillStyle = css.color;
      for (const m of node.data.matchAll(/\S+/g)) {
        range.setStart(node, m.index);
        range.setEnd(node, m.index + m[0].length);
        const r = range.getBoundingClientRect();
        if (!r.width) continue;
        const t = c.measureText(m[0]);
        const up = t.fontBoundingBoxAscent;
        const y = r.top + (r.height - up - t.fontBoundingBoxDescent) / 2 + up;
        if (progress.blur && css.textShadow !== 'none') { c.shadowColor = css.color; c.shadowBlur = 10 * dpr; }
        c.fillText(m[0], r.left + dx, y + dy);
        c.shadowBlur = 0;
      }
    }
  }
  function readMenu(gl) {
    dirty = false;
    const top = menu.scrollTop;
    const max = gl.getParameter(gl.MAX_TEXTURE_SIZE);
    const W = window.innerWidth;
    const H = Math.max(menu.scrollHeight, window.innerHeight);
    const k = Math.min(dpr, max / H, max / W);
    const cv = document.createElement('canvas');
    cv.width = Math.round(W * k);
    cv.height = Math.round(H * k);
    const c = cv.getContext('2d');
    c.scale(k, k);
    const old = new Map(items.map((it) => [it.el, it]));
    items = [];
    for (const el of menu.querySelectorAll('.btn, .tagline')) {
      const w = el.offsetWidth;
      const h = el.offsetHeight;
      if (!w) continue;
      // the place without the :active scale of the page
      const b = el.getBoundingClientRect();
      const x = b.left + b.width / 2;
      const y = b.top + b.height / 2 + top;
      drawTexts(c, el, 0, top);
      const { press = 0, hot = 0 } = old.get(el) || {};
      items.push({ el, x, y, w, h, press, hot, label: !el.classList.contains('btn'), gold: el.id === 'btn-play' ? 1 : 0,
        tint: G.rgb(TINTS[el.id] || PLAIN), rect: [(x - w / 2) / W, (y - h / 2) / H, w / W, h / H] });
    }
    upload(gl, textTex, cv);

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

  // columns of the matrix that turns around y, then x (page coordinates, y down)
  function turnOf(ry, rx) {
    const [cy, sy, cx, sx] = [Math.cos(ry), Math.sin(ry), Math.cos(rx), Math.sin(rx)];
    return [cy, sx * sy, -cx * sy, 0, cx, sx, sy, -sx * cy, cx * cy];
  }

  function drawSky(gl, t, still) {
    fly += ((S.screen === 'menu' && !still ? 1 : 0) - fly) * 0.06;
    gl.disable(gl.BLEND);
    cloud.bind();
    gl.useProgram(P.cloud.p);
    gl.uniform1f(P.cloud.u.uTime, t);
    gl.uniform1f(P.cloud.u.uTall, window.innerHeight / window.innerWidth);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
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

  function drawMenu(gl, t, still) {
    if (dirty) readMenu(gl);
    const W = window.innerWidth;
    const top = menu.scrollTop;
    const at = [logoAt.x, logoAt.y - top];
    const R = Math.min(W * 0.385, 215);
    const stars = G.looks.map((look, i) => {
      const a = t / 2.8 + (i / G.looks.length) * Math.PI * 2;
      const x = Math.cos(a) * R;
      const z = Math.sin(a) * R; // near half below the letters, far half above
      return { look, at: [at[0] + x, at[1] + z * 0.2 - x * 0.1, z] };
    }).sort((a, b) => a.at[2] - b.at[2]);
    const spots = stars.flatMap((s) => s.at);
    const colors = stars.flatMap((s) => s.look.color);
    const use = ({ p, u }, eyeAt) => {
      gl.useProgram(p);
      gl.uniform2f(u.uView, W, window.innerHeight);
      gl.uniform2fv(u.uEyeAt, eyeAt);
      gl.uniform1f(u.uEye, EYE);
      if (u.uStar) { gl.uniform3fv(u.uStar, spots); gl.uniform3fv(u.uGlowCol, colors); }
      return u;
    };
    const drawStars = (list) => {
      const u = use(P.star, at);
      gl.uniform1f(u.uTime, t % 1000);
      gl.uniform1f(u.uReach, 2.4);
      gl.uniform1f(u.uSharp, 0);
      gl.uniform1f(u.uCalm, 0.92);
      gl.uniform1f(u.uGlow, progress.blur ? 0.42 : 0.2); // the menu's blur switch turns the soft glow down
      for (const s of list) {
        G.setLook(gl, u, s.look);
        gl.uniform3fv(u.uAt, s.at);
        gl.uniform1f(u.uSize, Math.min(17, W * 0.042) * s.look.size);
        gl.uniform1f(u.uDim, 0.8 + 0.2 * s.at[2] / R);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }
    };

    gl.bindTexture(gl.TEXTURE_2D, textTex);
    items.forEach((it, i) => {
      const y = it.y - top;
      const inn = still ? 1 : Math.min(1, Math.max(0, (S.time - openAt - 60 - i * 55) / 480));
      const e = Stars.ease.outBack(inn);
      const u = use(it.label ? P.label : P.btn, [it.x, y]);
      gl.uniform4fv(u.uRect, it.rect);
      gl.uniform1f(u.uAlpha, Math.min(1, inn * 2) * (it.el.disabled ? 0.6 : 1));
      if (it.label) {
        gl.uniform3f(u.uAt, it.x, y, 0);
        gl.uniform2f(u.uBox, it.w / 2, it.h / 2);
        gl.uniformMatrix3fv(u.uTurn, false, turnOf(0, 0));
        gl.uniform1f(u.uDepth, 0);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        return;
      }
      it.press += ((it.el.matches(':active') && !it.el.disabled ? 1 : 0) - it.press) * 0.35;
      it.hot += ((it.el.matches(':hover, :focus-visible') && !it.el.disabled ? 1 : 0) - it.hot) * 0.2;
      const sway = still ? 0 : 1;
      const k = Math.min(1, 150 / it.w); // wide buttons turn less, so their ends stay readable
      const ry = (Math.sin(t * 0.8 + i * 0.7) * 0.13 * k) * sway + (1 - e) * 0.9;
      const rx = (Math.cos(t * 0.63 + i * 0.9) * 0.07 - 0.03) * sway;
      const turn = turnOf(ry, rx);
      gl.uniform3f(u.uAt, it.x, y + it.press, (1 - e) * -260 - it.press * 22);
      gl.uniform2f(u.uBox, it.w / 2 + GLOW, it.h / 2 + GLOW);
      gl.uniform2f(u.uHalf, it.w / 2, it.h / 2);
      gl.uniformMatrix3fv(u.uTurn, false, turn);
      gl.uniformMatrix3fv(u.uTurnF, false, turn);
      gl.uniform1f(u.uDepth, 0);
      gl.uniform2f(u.uShift, -Math.sin(ry) * 26, 3 + Math.sin(rx) * 14);
      gl.uniform1f(u.uGold, it.gold);
      gl.uniform1f(u.uHot, Math.max(it.hot * 0.6, it.press));
      gl.uniform1f(u.uSoft, progress.blur ? 1 : 0.25);
      gl.uniform3fv(u.uTint, it.tint);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    });

    drawStars(stars.filter((s) => s.at[2] <= 0));
    const turn = turnOf(Math.sin(t * 0.7) * 0.42, 0.06 - Math.cos(t * 0.53) * 0.13);
    const u = use(P.logo, at);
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

  // Returns true when it has drawn the sky (and the menu, when it is open).
  function frame(still) {
    return layer.guard((gl) => {
      fit(gl);
      const t = still ? 1.1 : S.time / 1000;
      const open = S.screen === 'menu';
      if (open && !seen) { openAt = S.time; dirty = true; }
      seen = open;
      drawSky(gl, t, still);
      if (open) drawMenu(gl, t, still);
    });
  }
  new MutationObserver(() => { dirty = true; }).observe(menu, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['hidden', 'disabled'] });
  if (document.fonts) {
    document.fonts.ready.then(() => { dirty = true; });
    document.fonts.addEventListener('loadingdone', () => { dirty = true; });
  }
  Stars.menu3d = { frame, layer };
})();
