// Stars — reusable WebGL parts of the interface: panes of dark glass, texts copied from the page, star spheres and the
// progress bar. Used by menu3d.js (menu, level map, game screen) and modal3d.js (windows), each with its own context.
(() => {
  'use strict';

  const Stars = window.Stars;
  const { progress } = Stars;
  const G = Stars.gl;
  const EYE = 560; // distance of the eye in CSS px; smaller = stronger perspective
  const GLOW = 26; // room around a pane for its light

  // Page coordinates in CSS px (y down); z towards the eye. uEyeAt = the point the perspective converges on.
  const PROJECT = `
    uniform vec2 uView, uEyeAt; uniform float uEye;
    vec4 project(vec3 p) {
      float w = 1.0 - p.z / uEye;
      vec2 q = uEyeAt + (p.xy - uEyeAt) / w;
      return vec4((q / uView * 2.0 - 1.0) * vec2(1.0, -1.0) * w, 0.0, w);
    }`;
  const BALL_VS = `
    attribute vec2 aPos; uniform vec3 uAt; uniform float uSize, uReach; varying vec2 vUv; ${PROJECT}
    void main() { vUv = aPos * uReach; gl_Position = project(uAt + vec3(vUv.x, -vUv.y, 0.0) * uSize); }`;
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
  // A thin pane: a sharp edge that catches the light of the passing stars, and behind it, moved by the turn (uShift),
  // the fainter edge of its back side. uInk 0 = the page draws the text on top.
  const PANE_FS = `
    precision highp float; varying vec2 vUv; varying vec3 vAt;
    uniform sampler2D uText; uniform vec4 uRect; uniform vec2 uBox, uHalf, uShift; uniform float uCorner, uGold, uHot, uSoft, uAlpha, uInk, uBody, uFill, uInner; uniform vec3 uTint; uniform mat3 uTurnF; ${LIGHTS}
    float pane(vec2 p) { vec2 q = abs(p) - uHalf + uCorner; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - uCorner; }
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
      vec3 glass = vec3(0.03, 0.042, 0.12) + uTint * mix(0.13, 0.36, uGold) * uFill * (1.0 - y) * (1.0 - 0.35 * y) + uTint * 0.16 * uHot;
      glass += uTint * exp(d / 7.0) * 0.1;
      if (uInk > 0.5) glass += lights(vAt, normalize(uTurnF * vec3(0.0, 0.0, 1.0)), 2600.0, 0.5) * 0.16;
      col = mix(col, vec4(glass, 1.0), face * uBody);
      float inner = smoothstep(1.0, 0.2, abs(d + 6.0)); // the second, fainter frame
      if (uGold > 0.5) { // polished metal instead of glass
        float in6 = smoothstep(-5.2, -6.8, d);
        vec3 metal = mix(vec3(0.97, 0.74, 0.32), vec3(0.62, 0.37, 0.06), smoothstep(0.0, 1.0, y));
        metal = mix(metal * 0.8, metal, in6);
        metal += vec3(1.0, 0.9, 0.62) * smoothstep(0.5, 0.05, y) * in6 * 0.2; // the light from above
        metal += vec3(1.0, 0.75, 0.35) * exp(-(y - 0.93) * (y - 0.93) * 100.0) * in6 * 0.35; // and its reflection below
        float bow = length((p - vec2(-uHalf.x + uCorner * 1.05, -uHalf.y * 0.42)) / vec2(uCorner * 0.75, uHalf.y * 0.26));
        metal += vec3(1.0, 0.97, 0.88) * smoothstep(1.0, 0.0, bow) * 0.4;
        metal += lights(vAt, normalize(uTurnF * vec3(p.x / uHalf.x * 0.25, p.y / uHalf.y * 0.7, 1.0)), 2600.0, 1.2) * 0.18;
        metal *= 1.0 + 0.2 * uHot;
        col = mix(col, vec4(metal, 1.0), face);
        col.rgb += vec3(1.0, 0.88, 0.55) * inner * face * 0.55;
      } else if (uInner > 0.5) {
        col += vec4(uTint * (0.5 - 0.22 * y) + 0.05, 0.35) * inner * face * (1.0 - 0.3 * col.a);
        float gleam = p.x * 0.75 + p.y + uHalf.x * 0.35; // a broad soft reflection across the pane
        col.rgb += uTint * 0.07 * smoothstep(-6.8, -8.0, d) * smoothstep(-34.0, -20.0, gleam) * smoothstep(26.0, 24.0, gleam);
      }
      if (abs(d) < 3.0) {
        vec2 e = vec2(pane(p + vec2(0.5, 0.0)) - pane(p - vec2(0.5, 0.0)), pane(p + vec2(0.0, 0.5)) - pane(p - vec2(0.0, 0.5)));
        vec3 n = normalize(uTurnF * normalize(vec3(e * 1.6, 1.0)));
        float line = smoothstep(1.15, 0.25, abs(d + 0.7));
        vec3 rim = uTint * (0.42 + 0.35 * uGold + 0.4 * uHot) * (1.15 - 0.55 * y) + vec3(0.3) * max(-e.y, 0.0) + lights(vAt, n, 6500.0, 2.5) * 0.9;
        col += vec4(min(rim, vec3(1.0)) * line, line * 0.6) * (1.0 - 0.3 * col.a);
      }
      if (uInk > 0.5) {
        vec4 ink = texture2D(uText, uRect.xy + (p / uHalf * 0.5 + 0.5) * uRect.zw) * face;
        col = ink + col * (1.0 - ink.a);
      }
      gl_FragColor = clamp(col, 0.0, 1.0) * uAlpha;
    }`;
  const LABEL_FS = `
    precision highp float; varying vec2 vUv; uniform sampler2D uText; uniform vec4 uRect; uniform float uAlpha;
    void main() { gl_FragColor = texture2D(uText, uRect.xy + (vUv * 0.5 + 0.5) * uRect.zw) * uAlpha; }`;
  // a tube of flowing plasma; uValue 0..1 = how full it is
  const BAR_FS = `
    precision highp float; varying vec2 vUv; uniform vec2 uBox, uHalf; uniform float uValue, uTime, uSoft; ${G.NOISE}
    float tube(vec2 p, vec2 h) { return length(vec2(max(abs(p.x) - h.x + h.y, 0.0), p.y)) - h.y; }
    void main() {
      vec2 p = vUv * uBox;
      float d = tube(p, uHalf);
      vec4 col = vec4(0.0, 0.0, 0.02, 0.5) * smoothstep(0.6, -0.6, d);
      float full = max(uHalf.x * uValue, uHalf.y);
      vec2 q = vec2(p.x + uHalf.x - full, p.y);
      float f = tube(q, vec2(full, uHalf.y - 1.0));
      if (uValue > 0.004) {
        float x = (p.x + uHalf.x) / (2.0 * uHalf.x);
        vec3 c = mix(vec3(0.37, 0.88, 1.0), vec3(1.0, 0.82, 0.25), smoothstep(0.0, 0.55, x));
        c = mix(c, vec3(1.0, 0.6, 0.24), smoothstep(0.55, 1.0, x));
        float flow = fbm(vec3(p.x * 0.06 - uTime * 0.9, p.y * 0.16, uTime * 0.5));
        vec3 body = c * (0.55 + 0.85 * flow) * (1.0 - 0.35 * abs(p.y) / uHalf.y) + vec3(0.25) * smoothstep(-1.0, -4.0, p.y) * smoothstep(-5.0, -3.0, p.y);
        body += vec3(0.5) * exp(-abs(p.x + uHalf.x - full * 2.0 + 3.0) / 4.0); // the bright front
        col = mix(col, vec4(body, 1.0), smoothstep(0.6, -0.6, f));
        float halo = exp(-max(f, 0.0) / 4.0) * 0.28 * uSoft * smoothstep(12.0, 4.0, f) * step(0.0, f);
        col += vec4(c * halo, halo * 0.3) * (1.0 - col.a);
      }
      gl_FragColor = clamp(col, 0.0, 1.0);
    }`;

  // Living icons of the modes; vUv -1..1, y down. uKind: 0 infinity ribbon, 1 galaxy, 2 comet, 3 two bright stars.
  const ICON_FS = `
    precision highp float; varying vec2 vUv; uniform float uKind, uTime, uSoft, uAlpha, uAA; ${G.NOISE}
    vec4 over(vec4 a, vec4 b) { return a + b * (1.0 - a.a); }
    vec2 loop(float t) { float s = sin(t); return vec2(cos(t), s * cos(t) * 1.12) / (1.0 + s * s) * 0.8; }
    // One half of the loop (from t0, half a turn): the vector from its nearest point. A coarse search, then a few exact
    // steps along the curve, so the surface is smooth.
    vec2 strand(vec2 p, float t0) {
      float best = 9.0; float at = t0;
      for (int i = 0; i <= 12; i++) {
        float t = t0 + float(i) * 0.2618; vec2 v = p - loop(t); float d = dot(v, v);
        if (d < best) { best = d; at = t; }
      }
      for (int i = 0; i < 4; i++) {
        vec2 v = p - loop(at); vec2 along = (loop(at + 0.02) - loop(at - 0.02)) / 0.04;
        at = clamp(at + clamp(dot(v, along) / dot(along, along), -0.13, 0.13), t0 - 0.5, t0 + 3.64); // past the ends: both halves meet there without a seam
      }
      return p - loop(at);
    }
    vec4 tube(vec2 v, float shade, float spark) {
      const float W = 0.15;
      float d = length(v); float k = min(d / W, 1.0);
      vec3 n = normalize(vec3(v / max(d, 0.001) * k, sqrt(max(1.0 - k * k, 0.02))));
      float lit = max(dot(n, normalize(vec3(-0.35, -0.75, 0.6))), 0.0);
      vec3 c = mix(vec3(0.05, 0.36, 0.76), vec3(0.27, 0.87, 1.0), 0.2 + 0.8 * lit) * (0.5 + 0.65 * lit) + vec3(0.75, 0.95, 1.0) * pow(lit, 9.0) * 0.7;
      return vec4(c * shade + vec3(0.7, 0.93, 1.0) * spark, 1.0) * smoothstep(W + uAA, W - uAA, d);
    }
    vec4 ribbon(vec2 p) {
      vec2 a = strand(p, 0.0); vec2 b = strand(p, 3.14159);
      float t = uTime * 1.3; float q = 1.0 + sin(t) * sin(t); // a spark runs along the loop
      vec2 s = vec2(cos(t), sin(t) * cos(t) * 1.12) / q * 0.8;
      float spark = exp(-dot(p - s, p - s) * 18.0) * 0.7;
      float under = mix(1.0, 0.4 + 0.6 * smoothstep(0.15, 0.32, length(a)), smoothstep(0.29, 0.2, abs(p.x))); // the shadow of the upper strand
      vec4 col;
      if (abs(p.x) < 0.3) col = over(tube(a, 1.0, spark), tube(b, under, spark)); // the crossing
      else col = tube(dot(a, a) < dot(b, b) ? a : b, 1.0, spark);
      float d = min(length(a), length(b));
      float halo = exp(-max(d - 0.15, 0.0) * 9.0) * 0.3 * uSoft * smoothstep(1.0, 0.8, max(abs(p.x), abs(p.y)));
      return over(col, vec4(vec3(0.1, 0.65, 1.0) * halo, halo * 0.4));
    }
    vec4 galaxy(vec2 p) {
      p *= 0.84; float ca = 0.86, sa = 0.51;
      p = vec2(ca * p.x - sa * p.y, sa * p.x + ca * p.y); p.y *= 1.75;
      float r = length(p); float a = atan(p.y, p.x);
      float turn = a + log(r + 0.06) * 2.3 + uTime * 0.7;
      float dust = fbm(vec3(cos(turn) * r * 4.0, sin(turn) * r * 4.0, 3.0));
      float arm = pow(wave(turn * 2.0), 2.2);
      float fall = smoothstep(1.0, 0.25, r);
      float v = arm * fall * (0.45 + 1.1 * dust) + fall * fall * 0.16;
      vec3 c = mix(vec3(0.42, 0.25, 0.95), vec3(0.82, 0.62, 1.0), clamp(v * 1.1, 0.0, 1.0));
      vec2 cell = vec2(cos(turn - a) * p.x - sin(turn - a) * p.y, sin(turn - a) * p.x + cos(turn - a) * p.y) * 9.0;
      float dots = smoothstep(0.80, 0.90, noise(vec3(cell, 8.0))) * fall * (0.4 + 0.6 * arm);
      float core = exp(-r * r * 26.0);
      vec3 sum = c * v * 1.25 + vec3(0.95, 0.9, 1.0) * (dots + core * 1.1) + vec3(0.8, 0.4, 1.0) * exp(-r * 5.0) * 0.55;
      return vec4(sum, clamp(max(v, core) + dots * 0.7, 0.0, 1.0) * 0.85);
    }
    vec4 comet(vec2 p) {
      p *= 0.88; vec2 head = vec2(-0.42, 0.42); vec2 dir = vec2(0.7071, -0.7071);
      vec2 q = p - head; float along = dot(q, dir); float side = dot(q, vec2(0.7071, 0.7071));
      float len = clamp(along / 1.35, 0.0, 1.0);
      float n = fbm(vec3(along * 3.0 - uTime * 3.4, side * 5.0, uTime * 0.8));
      float w = mix(0.37, 0.05, pow(len, 0.8)) + (n - 0.47) * 0.34 * (0.3 + len);
      float fire = smoothstep(w, w * 0.25, abs(side)) * smoothstep(-0.3, 0.05, along) * smoothstep(1.0, 0.55, len + (n - 0.5) * 0.7);
      float heat = fire * (1.15 - len * 0.8) * (0.55 + n);
      vec3 c = mix(vec3(0.85, 0.12, 0.02), vec3(1.0, 0.55, 0.08), smoothstep(0.1, 0.55, heat));
      c = mix(c, vec3(1.0, 0.93, 0.6), smoothstep(0.55, 1.0, heat));
      vec4 col = vec4(c, 1.0) * clamp(fire * 1.1, 0.0, 1.0);
      const float R = 0.27;
      float r = length(q) / R;
      float halo = exp(-max(r - 1.0, 0.0) * 3.2) * 0.5 * uSoft * smoothstep(3.0, 1.6, r);
      col = over(col, vec4(vec3(1.0, 0.42, 0.08) * halo, halo * 0.4));
      if (r < 1.1) {
        vec3 nn = vec3(q / R, sqrt(max(1.0 - r * r, 0.0)));
        float rock = fbm(nn * 2.4 + vec3(uTime * 0.5, 9.0, uTime * 0.3));
        vec3 b = mix(vec3(0.42, 0.12, 0.03), vec3(1.0, 0.56, 0.14), smoothstep(0.32, 0.62, rock));
        b *= 0.5 + 0.8 * max(dot(nn, normalize(vec3(-0.4, -0.2, 0.8))), 0.0);
        b += vec3(1.0, 0.7, 0.25) * pow(max(1.0 - nn.z, 0.0), 2.2) * 0.9;
        col = mix(col, vec4(b, 1.0), smoothstep(1.0 + uAA * 3.0, 1.0 - uAA * 3.0, r));
      }
      return col;
    }
    vec4 gem(vec2 p, float size, float beat) {
      p /= size; vec2 a = abs(p);
      float f = sqrt(a.x) + sqrt(a.y); // four-pointed star with hollow sides
      float edge = 1.0 - f;
      float facet = (p.x * p.y > 0.0 ? 0.0 : 1.0); float half_ = step(a.x, a.y);
      float tone = 0.5 + 0.28 * facet + 0.16 * abs(half_ - facet) - 0.18 * step(0.0, p.y);
      vec3 c = mix(vec3(0.85, 0.16, 0.62), vec3(1.0, 0.72, 0.95), tone);
      float r = length(p);
      c += vec3(1.0, 0.9, 1.0) * exp(-r * r * 22.0) * (0.55 + 0.3 * beat);
      float in_ = smoothstep(-0.02, 0.05, edge);
      float halo = (exp(-r * 3.4) * 0.6 + exp(-a.y * 26.0) * exp(-a.x * 2.4) * 0.35 + exp(-a.x * 26.0) * exp(-a.y * 2.4) * 0.35) * (0.45 + 0.55 * beat) * uSoft * smoothstep(1.6, 0.9, r);
      return over(vec4(c, 1.0) * in_, vec4(vec3(1.0, 0.36, 0.8) * halo, halo * 0.4));
    }
    void main() {
      vec4 col;
      if (uKind < 0.5) col = ribbon(vUv);
      else if (uKind < 1.5) col = galaxy(vUv);
      else if (uKind < 2.5) col = comet(vUv);
      else col = over(gem(vUv - vec2(-0.2, 0.2), 0.74, 0.5 + 0.5 * sin(uTime * 2.2)), gem(vUv - vec2(0.52, -0.5), 0.4, 0.5 + 0.5 * sin(uTime * 2.9 + 2.0)));
      gl_FragColor = clamp(col, 0.0, 1.0) * uAlpha * smoothstep(1.0, 0.93, max(abs(vUv.x), abs(vUv.y)));
    }`;

  // columns of the matrix that turns around y, then x (page coordinates, y down)
  function turnOf(ry, rx) {
    const [cy, sy, cx, sx] = [Math.cos(ry), Math.sin(ry), Math.cos(rx), Math.sin(rx)];
    return [cy, sx * sy, -cx * sy, 0, cx, sx, sy, -sx * cy, cx * cy];
  }
  const FLAT = turnOf(0, 0);

  // ---------- texts of the page, copied to a canvas ----------
  function drawSvg(c, svg, x, y, w) {
    const k = w / svg.viewBox.baseVal.width;
    c.save();
    c.translate(x, y);
    c.scale(k, k);
    const css = getComputedStyle(svg);
    c.strokeStyle = css.stroke === 'none' ? css.color : css.stroke;
    c.lineWidth = parseFloat(css.strokeWidth) || 2;
    c.lineCap = c.lineJoin = 'round';
    for (const n of svg.children) {
      const path = n.tagName === 'circle' ? new Path2D() : new Path2D(n.getAttribute('d') || '');
      if (n.tagName === 'circle') path.arc(+n.getAttribute('cx'), +n.getAttribute('cy'), +n.getAttribute('r'), 0, Math.PI * 2);
      c.stroke(path);
    }
    c.restore();
  }
  // Every text of el the way the page would draw it, word by word (so wrapped lines work), moved by dx, dy.
  function drawTexts(c, el, dx, dy, scale, shade) {
    for (const badge of el.querySelectorAll('.lv-clock')) {
      const r = badge.getBoundingClientRect();
      const css = getComputedStyle(badge);
      c.globalAlpha = 1;
      c.fillStyle = css.backgroundColor;
      c.strokeStyle = css.borderColor;
      c.lineWidth = 1;
      c.beginPath(); c.arc(r.left + dx + r.width / 2, r.top + dy + r.height / 2, r.width / 2 - 0.5, 0, Math.PI * 2); c.fill(); c.stroke();
    }
    for (const svg of el.querySelectorAll('svg')) {
      const r = svg.getBoundingClientRect();
      c.globalAlpha = 1;
      if (r.width) drawSvg(c, svg, r.left + dx, r.top + dy, r.width);
    }
    const gold = el.classList.contains('primary');
    const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    const range = document.createRange();
    while (walk.nextNode()) {
      const node = walk.currentNode;
      const css = getComputedStyle(node.parentElement);
      if (css.visibility === 'hidden') continue;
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
        if (gold) {
          c.shadowColor = 'rgba(70, 30, 0, .85)';
          c.shadowBlur = 3 * scale;
          c.shadowOffsetY = scale;
        } else if (shade) {
          c.strokeStyle = 'rgba(3, 5, 20, .8)';
          c.lineWidth = 3;
          c.lineJoin = 'round';
          c.strokeText(m[0], r.left + dx, y + dy);
        } else if (progress.blur && css.textShadow !== 'none') { c.shadowColor = css.color; c.shadowBlur = 10 * scale; }
        c.fillText(m[0], r.left + dx, y + dy);
        c.shadowBlur = c.shadowOffsetY = 0;
      }
    }
  }

  // ---------- one set per context ----------
  function make(gl) {
    const P = {
      pane: G.program(gl, BOX_VS, PANE_FS), label: G.program(gl, BOX_VS, LABEL_FS), bar: G.program(gl, BOX_VS, BAR_FS), icon: G.program(gl, BOX_VS, ICON_FS),
      star: G.program(gl, BALL_VS, G.STAR_FS), dwarf: G.program(gl, BALL_VS, G.DWARF_FS),
    };
    const tex = G.texture(gl);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    const view = { w: 1, h: 1, t: 0, spots: [], colors: [] };
    const g = { P, view };
    g.use = ({ p, u }, x, y) => {
      gl.useProgram(p);
      gl.uniform2f(u.uView, view.w, view.h);
      gl.uniform2f(u.uEyeAt, x, y);
      gl.uniform1f(u.uEye, EYE);
      if (u.uStar) { gl.uniform3fv(u.uStar, view.spots); gl.uniform3fv(u.uGlowCol, view.colors); }
      if (u.uTime) gl.uniform1f(u.uTime, view.t % 1000);
      return u;
    };
    // The lights of this frame: the given stars, or seven that travel slowly around the screen.
    g.begin = (w, h, t, stars) => {
      Object.assign(view, { w, h, t });
      const list = stars || G.looks.map((look, i) => {
        const a = t * 0.22 + (i / G.looks.length) * Math.PI * 2;
        return { look, at: [w / 2 + Math.cos(a) * Math.min(w * 0.55, 420), h * 0.45 + Math.sin(a) * h * 0.42, 60] };
      });
      view.spots = list.flatMap((s) => s.at);
      view.colors = list.flatMap((s) => s.look.color);
    };
    // Packs the texts of the items into one texture (rows of boxes) and gives each its place: item.rect.
    // item: { el, w, h, pad, shade }
    g.read = (items, dpr) => {
      const max = Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE), 4096);
      const W = Math.max(720, ...items.map((it) => it.w + it.pad * 2 + 2));
      let x = 0; let y = 0; let row = 0;
      for (const it of items) {
        const w = Math.ceil(it.w + it.pad * 2) + 2;
        const h = Math.ceil(it.h + it.pad * 2) + 2;
        if (x + w > W) { x = 0; y += row; row = 0; }
        it.slot = [x + 1, y + 1];
        x += w;
        row = Math.max(row, h);
      }
      const H = Math.max(1, y + row);
      const k = Math.min(dpr, max / W, max / H);
      const cv = document.createElement('canvas');
      cv.width = Math.round(W * k);
      cv.height = Math.round(H * k);
      const c = cv.getContext('2d');
      c.scale(k, k);
      for (const it of items) {
        const b = it.el.getBoundingClientRect();
        drawTexts(c, it.el, it.slot[0] + it.pad - (b.left + (b.width - it.w) / 2), it.slot[1] + it.pad - (b.top + (b.height - it.h) / 2), k, it.shade);
        it.rect = [it.slot[0] / W, it.slot[1] / H, (it.w + it.pad * 2) / W, (it.h + it.pad * 2) / H];
      }
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, cv);
    };
    // o: { x, y (centre), w, h, tint, corner, gold, hot, z, ry, rx, alpha, rect, body, fill }
    g.pane = (o) => {
      const { ry = 0, rx = 0 } = o;
      const u = g.use(P.pane, o.x, o.y);
      const turn = ry || rx ? turnOf(ry, rx) : FLAT;
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.uniform3f(u.uAt, o.x, o.y, o.z || 0);
      gl.uniform2f(u.uBox, o.w / 2 + GLOW, o.h / 2 + GLOW);
      gl.uniform2f(u.uHalf, o.w / 2, o.h / 2);
      gl.uniformMatrix3fv(u.uTurn, false, turn);
      gl.uniformMatrix3fv(u.uTurnF, false, turn);
      gl.uniform1f(u.uDepth, 0);
      gl.uniform2f(u.uShift, -Math.sin(ry) * 26, 3 + Math.sin(rx) * 14);
      gl.uniform1f(u.uCorner, Math.min(o.corner || 14, o.h / 2));
      gl.uniform1f(u.uGold, o.gold || 0);
      gl.uniform1f(u.uHot, o.hot || 0);
      gl.uniform1f(u.uSoft, progress.blur ? 1 : 0.25);
      gl.uniform1f(u.uAlpha, o.alpha === undefined ? 1 : o.alpha);
      gl.uniform1f(u.uInk, o.rect ? 1 : 0);
      gl.uniform1f(u.uInner, o.inner ? 1 : 0);
      gl.uniform1f(u.uBody, o.body || 0.8);
      gl.uniform1f(u.uFill, o.fill === undefined ? 1 : o.fill);
      gl.uniform4fv(u.uRect, o.rect || [0, 0, 1, 1]);
      gl.uniform3fv(u.uTint, o.tint);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    };
    // An icon that floats above its pane (o as for the pane); dy = its place from the pane's centre, size = half its side.
    g.icon = (o, kind, dy, size) => {
      const u = g.use(P.icon, o.x, o.y);
      const turn = turnOf(o.ry || 0, o.rx || 0);
      gl.uniform3f(u.uAt, o.x + turn[3] * dy, o.y + turn[4] * dy, (o.z || 0) + turn[5] * dy);
      gl.uniform2f(u.uBox, size, size);
      gl.uniformMatrix3fv(u.uTurn, false, turn);
      gl.uniform1f(u.uDepth, 16);
      gl.uniform1f(u.uKind, kind);
      gl.uniform1f(u.uAA, 1.2 / size);
      gl.uniform1f(u.uSoft, progress.blur ? 1 : 0.3);
      gl.uniform1f(u.uAlpha, o.alpha);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    };
    g.label = (o) => {
      const u = g.use(P.label, o.x, o.y);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.uniform4fv(u.uRect, o.rect);
      gl.uniform1f(u.uAlpha, o.alpha);
      gl.uniform3f(u.uAt, o.x, o.y, 0);
      gl.uniform2f(u.uBox, o.w / 2, o.h / 2);
      gl.uniformMatrix3fv(u.uTurn, false, FLAT);
      gl.uniform1f(u.uDepth, 0);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    };
    // o: { at: [x, y, z], eye: [x, y], look, size, rays, sharp, calm, glow, dim, reach }
    g.star = (o) => {
      const u = g.use(P.star, o.eye ? o.eye[0] : o.at[0], o.eye ? o.eye[1] : o.at[1]);
      G.setLook(gl, u, o.look);
      if (o.rays !== undefined) gl.uniform1f(u.uRays, o.rays);
      gl.uniform3fv(u.uAt, o.at);
      gl.uniform1f(u.uSize, o.size);
      gl.uniform1f(u.uReach, o.reach || 2.4);
      gl.uniform1f(u.uSharp, o.sharp || 0);
      gl.uniform1f(u.uCalm, o.calm || 0.92);
      gl.uniform1f(u.uGlow, progress.blur ? o.glow || 0.42 : 0.2);
      gl.uniform1f(u.uDim, o.dim === undefined ? 1 : o.dim);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    };
    g.dwarf = (o) => {
      const u = g.use(P.dwarf, o.at[0], o.at[1]);
      gl.uniform3fv(u.uAt, o.at);
      gl.uniform1f(u.uSize, o.size);
      gl.uniform1f(u.uReach, 1.8);
      gl.uniform1f(u.uGlow, 0);
      gl.uniform1f(u.uCrack, 0);
      gl.uniform1f(u.uDim, o.dim);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    };
    g.bar = (o) => {
      const u = g.use(P.bar, o.x, o.y);
      gl.uniform3f(u.uAt, o.x, o.y, 0);
      gl.uniform2f(u.uBox, o.w / 2 + 12, o.h / 2 + 12);
      gl.uniform2f(u.uHalf, o.w / 2, o.h / 2);
      gl.uniformMatrix3fv(u.uTurn, false, FLAT);
      gl.uniform1f(u.uDepth, 0);
      gl.uniform1f(u.uValue, o.value);
      gl.uniform1f(u.uSoft, progress.blur ? 1 : 0.3);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    };
    return g;
  }

  const TINTS = { 'btn-daily': '#8dffb0', 'btn-play': '#ffc648', 'btn-infinity': '#38c8f0', 'btn-spin': '#9a6cff', 'btn-spin-endless': '#9a6cff', 'btn-comet': '#ff8a2c', 'btn-comet-endless': '#ff8a2c', 'btn-binary': '#ff5cc8', 'btn-nova': '#ffc648' };
  const isGold = (el) => (el.classList.contains('primary') || el.classList.contains('ready') ? 1 : 0);
  const tintOf = (el) => G.rgb(isGold(el) ? '#ffc648' : TINTS[el.id] || '#7f93e6');
  // Follows the finger, the mouse and the keyboard focus; the page still handles the taps.
  function feel(it) {
    const on = !it.el.disabled;
    it.press += ((on && it.el.matches(':active') ? 1 : 0) - it.press) * 0.35;
    it.hot += ((on && it.el.matches(':hover, :focus-visible') ? 1 : 0) - it.hot) * 0.2;
    return Math.max(it.hot * 0.6, it.press);
  }

  Stars.glass = { make, turnOf, tintOf, isGold, feel, EYE, BOX_VS, LIGHTS };
})();
