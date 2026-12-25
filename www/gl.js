// Stars — shared WebGL part (no library): the player's switch, shader helpers and the star shader used by the menu
// (menu3d.js) and the boards (board3d.js). Optional: without WebGL everything is drawn in 2D by core.js.
(() => {
  'use strict';

  const Stars = window.Stars;
  const { $, CLASSES, progress } = Stars;

  // Smooth 3D noise read from a small texture: one lookup instead of eight hashes per pixel. Its green channel is the red
  // one moved by (37, 239), so one linear lookup gives two layers of z at once.
  // pow() of a negative number is undefined: an iPhone returns NaN and paints it at full brightness. cos() there may be a
  // hair below -1, so wave() is clamped, and squares go through sq().
  const NOISE = `
    float sq(float x) { return x * x; }
    float wave(float a) { return max(0.5 + 0.5 * cos(a), 0.0); }
    uniform sampler2D uNoise;
    float noise(vec3 x) {
      vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
      vec2 rg = texture2D(uNoise, (i.xy + vec2(37.0, 239.0) * i.z + f.xy + 0.5) / 256.0).rg;
      return mix(rg.x, rg.y, f.z);
    }
    float fbm(vec3 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++) { s += a * noise(p); p = p * 2.1 + 3.7; a *= 0.5; } return s; }`;

  // vUv: the star's disc has radius 1; everything fades out before uReach. Output is premultiplied.
  const STAR_FS = `
    precision highp float;
    varying vec2 vUv; uniform float uTime, uRays, uGlow, uSeed, uDim, uReach, uSharp, uCalm; uniform vec3 uColor, uLight, uDark;
    ${NOISE}
    // Streams of gas: each ray leans, stretches and thins on its own and changes slowly. It never leaves its sector, so
    // the number of rays stays readable.
    float flare(float ang, float edge) {
      float at = ang * uRays / 6.2831853 + (noise(vec3(vUv * 1.4 + 20.0, uTime * 0.35 + uSeed)) - 0.5) * min(edge, 0.6) * min(uRays * 0.13, 1.0);
      float k = mod(floor(at + 0.5), uRays) * 7.37 + uSeed;
      float lean = noise(vec3(k, 3.5, uTime * 0.22)) - 0.5, len = noise(vec3(k, 11.5, uTime * 0.4)), thin = noise(vec3(k, 23.5, uTime * 0.3));
      float d = clamp(fract(at + 0.5) - 0.5 - lean * 0.5, -0.5, 0.5);
      float flow = 0.65 + 0.7 * noise(vec3(k + d * 3.0, edge * 5.0 - uTime * 0.9, 31.5));
      return pow(wave(d * 6.2831853), mix(4.0, 12.0, thin)) * exp(-edge * mix(3.4, 2.2, uSharp) * mix(1.9, 0.45, len)) * mix(0.7, 0.85, uSharp) * flow;
    }
    void main() {
      float r = length(vUv);
      float edge = max(r - 0.97, 0.0);
      float ang = atan(vUv.x, vUv.y) + sin(uTime * 0.4 + uSeed) * 0.12;
      float ray = uRays > 0.5 ? flare(ang, edge) : 0.0;
      float halo = exp(-edge * 5.5) * uGlow + ray;
      halo *= smoothstep(uReach, uReach * 0.62, r) * (0.9 + 0.2 * noise(vec3(vUv * 3.0, uTime + uSeed)));
      halo = min(halo, 1.0);
      vec4 col = vec4(mix(uColor, uLight, exp(-edge * 9.0)) * halo, halo * mix(0.55, 0.8, uSharp));
      if (r < 1.03) {
        vec3 n = vec3(vUv, sqrt(max(1.0 - r * r, 0.0)));
        float c = cos(uTime * 0.35 + uSeed), s = sin(uTime * 0.35 + uSeed);
        // the offsets keep the pattern away from the noise's axes, where it would be mirrored
        vec3 q = vec3(c * n.x + s * n.z, n.y, c * n.z - s * n.x) * 2.6 + vec3(41.3, 17.9, 63.1) + uSeed * vec3(1.0, 1.7, 0.6);
        float boil = fbm(q + 1.6 * fbm(q * 1.4 + uTime * 0.22));
        vec3 body = mix(uDark, uColor, smoothstep(0.22, 0.5, boil));
        body = mix(body, uLight, smoothstep(0.5, 0.78, boil));
        body *= 0.42 + 0.75 * pow(max(n.z, 0.0), 0.55); // darker limb
        body += uLight * 0.35 * pow(max(dot(n, normalize(vec3(-0.45, 0.55, 0.75))), 0.0), 9.0);
        col = mix(col, vec4(body * uCalm, 1.0), smoothstep(1.03, 0.97, r)); // uCalm: how bright the disc is
      }
      gl_FragColor = col * uDim;
    }`;

  // burnt-out dwarf: dark rock with craters; after the first hit glowing cracks open
  const DWARF_FS = `
    precision highp float; varying vec2 vUv; uniform float uTime, uGlow, uCrack, uDim; ${NOISE}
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
        body += vec3(1.0, 0.42, 0.3) * pow(max(1.0 - n.z, 0.0), 3.0) * 0.55;
        float seam = abs(fbm(q * 1.7 + 11.0) - 0.47);
        float fire = 0.75 + 0.25 * sin(uTime * 3.0 + q.x * 5.0);
        body += (vec3(1.0, 0.32, 0.06) * smoothstep(0.075, 0.0, seam) + vec3(1.0, 0.85, 0.5) * smoothstep(0.022, 0.0, seam)) * uCrack * fire * 1.25;
        col = mix(col, vec4(body, 1.0), smoothstep(1.03, 0.97, r));
      }
      gl_FragColor = col * uDim;
    }`;

  const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  // the number of rays tells the classes apart without colour
  const LOOKS = { star5: { rays: 5 }, giant: { rays: 0, size: 1.2 }, star6: { rays: 6 }, sun: { rays: 14 }, sparkle: { rays: 4 }, orb: { rays: 3 }, star8: { rays: 8 } };
  const looks = CLASSES.map((cls, i) => ({ color: rgb(cls.color), light: rgb(cls.light), dark: rgb(cls.dark), size: 1, seed: i * 7.3, ...LOOKS[cls.shape] }));

  const NOISE_UNIT = 7; // kept for the noise in every context
  const noiseData = (() => {
    const n = 256;
    let seed = 1234567;
    const v = new Uint8Array(n * n).map(() => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed >> 16; });
    const d = new Uint8Array(n * n * 4);
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        d[(y * n + x) * 4] = v[y * n + x];
        d[(y * n + x) * 4 + 1] = v[((y + 239) % n) * n + ((x + 37) % n)];
        d[(y * n + x) * 4 + 3] = 255;
      }
    }
    return d;
  })();
  function noiseTexture(gl) {
    gl.activeTexture(gl.TEXTURE0 + NOISE_UNIT);
    texture(gl);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 256, 256, 0, gl.RGBA, gl.UNSIGNED_BYTE, noiseData);
    gl.activeTexture(gl.TEXTURE0);
  }

  // Resolution, in px per CSS px. When the device cannot keep up for over a second it drops a step. If the lowest step is
  // no faster than the first one was, the pixels are not the reason (a phone that saves power shows 30 frames a second
  // whatever we draw): the full resolution comes back and stays. Otherwise it never goes up again, so it does not swing.
  const STEPS = [2.5, 2, 1.5];
  const BOARD_STEPS = [3, 2, 1.5];
  let step = 0;
  let slow = 0;
  let last = 0;
  let mean = 16; // of the frame time
  let first = 0; // the mean at the first drop
  let settled = false;
  const pick = (steps) => Math.min(window.devicePixelRatio || 1, steps[step]);
  function setStep(n) { step = n; slow = 0; Stars.layout(); }
  const quality = {
    dpr: () => pick(STEPS),
    board: () => pick(BOARD_STEPS),
    tick(now) { // once a frame, real time
      const dt = now - last;
      last = now;
      if (settled) return;
      if (dt > 250) { slow = 0; return; } // back from the background
      mean += (dt - mean) * 0.05;
      slow = dt > 24 ? slow + dt : Math.max(0, slow - dt * 1.5);
      if (slow <= 1200) return;
      if (step === 0) first = mean;
      if (step < STEPS.length - 1) { setStep(step + 1); return; }
      settled = true;
      if (mean > first * 0.9) setStep(0);
    },
  };

  // Every program draws the same quad (-1..1, attribute aPos at 0); u holds the uniform locations by name.
  function program(gl, vs, fs) {
    const p = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const sh = gl.createShader(type);
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(sh) || 'shader');
      gl.attachShader(p, sh);
    }
    gl.bindAttribLocation(p, 0, 'aPos');
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(p) || 'link');
    const u = {};
    for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) {
      const name = gl.getActiveUniform(p, i).name.replace('[0]', '');
      u[name] = gl.getUniformLocation(p, name);
    }
    if (u.uNoise) { gl.useProgram(p); gl.uniform1i(u.uNoise, NOISE_UNIT); }
    return { p, u };
  }
  function context(canvas, opaque) {
    const gl = canvas.getContext('webgl', { alpha: !opaque, depth: false, premultipliedAlpha: true, antialias: false });
    if (!gl) throw new Error('no WebGL');
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    noiseTexture(gl);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    return gl;
  }
  function quad(gl) {
    const b = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    return b;
  }
  function texture(gl) {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    for (const [n, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, n, v);
    return t;
  }
  // An off-screen picture to draw into (sky and bloom in low resolution).
  function target(gl) {
    const t = { tex: texture(gl), fb: gl.createFramebuffer(), w: 0, h: 0 };
    t.resize = (w, h) => {
      if (t.w === w && t.h === h) return;
      t.w = w; t.h = h;
      gl.bindTexture(gl.TEXTURE_2D, t.tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, t.fb);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t.tex, 0);
    };
    t.bind = () => { gl.bindFramebuffer(gl.FRAMEBUFFER, t.fb); gl.viewport(0, 0, t.w, t.h); };
    return t;
  }
  function setLook(gl, u, look) {
    gl.uniform1f(u.uSeed, look.seed);
    gl.uniform1f(u.uRays, look.rays);
    gl.uniform3fv(u.uColor, look.color);
    gl.uniform3fv(u.uLight, look.light);
    gl.uniform3fv(u.uDark, look.dark);
  }

  // A layer is one canvas with its own context. guard() runs its drawing; on an error or a lost context the layer
  // reports false and core.js draws in 2D instead.
  const layers = [];
  function layer(canvas, cls, init, opaque = false) {
    const me = { gl: null, failed: false, on: false };
    const set = (on) => { if (me.on !== on) { me.on = on; document.body.classList.toggle(cls, on); } return on; };
    me.guard = (draw) => {
      if (progress.webgl === false || me.failed) return set(false);
      try {
        if (!me.gl) { me.gl = context(canvas, opaque); init(me.gl); }
        if (me.gl.isContextLost()) return set(false);
        set(true); // first: the drawing reads the page, and the class hides what WebGL replaces (the 2D icons)
        draw(me.gl);
        return true;
      } catch (e) {
        console.warn(`${cls}:`, e.message);
        me.failed = true;
        sync();
        return set(false);
      }
    };
    me.off = () => set(false);
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); set(false); });
    canvas.addEventListener('webglcontextrestored', () => { me.gl = null; });
    layers.push(me);
    return me;
  }

  // One switch in the menu for everything drawn with WebGL.
  const btn = $('btn-webgl');
  function sync() {
    const failed = layers.length > 0 && layers.every((l) => l.failed);
    btn.textContent = `WebGL: ${progress.webgl !== false && !failed ? 'wł.' : 'wył.'}`;
    btn.disabled = failed;
  }
  btn.addEventListener('click', () => {
    progress.webgl = progress.webgl === false;
    if (!progress.webgl) for (const l of layers) l.off();
    Stars.saveProgress();
    Stars.sfx.select();
    sync();
    Stars.drawMenuIcons(); // the icons in the windows follow the switch
  });
  sync();

  Stars.gl = { NOISE, STAR_FS, DWARF_FS, looks, rgb, program, quad, texture, target, setLook, layer, layers, quality };
})();
