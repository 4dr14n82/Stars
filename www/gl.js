// Stars — shared WebGL part (no library): the player's switch, shader helpers and the star shader used by the menu
// (menu3d.js) and the boards (board3d.js). Optional: without WebGL everything is drawn in 2D by core.js.
(() => {
  'use strict';

  const Stars = window.Stars;
  const { $, CLASSES, progress } = Stars;

  const NOISE = `
    float hash(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
    float noise(vec3 x) {
      vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
                 mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
    }
    float fbm(vec3 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++) { s += a * noise(p); p = p * 2.1 + 3.7; a *= 0.5; } return s; }`;

  // vUv: the star's disc has radius 1; everything fades out before uReach. Output is premultiplied.
  const STAR_FS = `
    precision highp float;
    varying vec2 vUv; uniform float uTime, uRays, uGlow, uSeed, uDim, uReach, uSharp, uCalm; uniform vec3 uColor, uLight, uDark;
    ${NOISE}
    void main() {
      float r = length(vUv);
      float edge = max(r - 0.97, 0.0);
      float ang = atan(vUv.x, vUv.y) + sin(uTime * 0.4 + uSeed) * 0.12;
      float ray = uRays > 0.5 ? pow(0.5 + 0.5 * cos(ang * uRays), 7.0) : 0.0;
      float halo = exp(-edge * 5.5) * uGlow + ray * exp(-edge * mix(3.4, 2.2, uSharp)) * mix(0.7, 0.85, uSharp);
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

  const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  // the number of rays tells the classes apart without colour
  const LOOKS = { star5: { rays: 5 }, giant: { rays: 0, size: 1.2 }, star6: { rays: 6 }, sun: { rays: 14 }, sparkle: { rays: 4 }, orb: { rays: 3 }, star8: { rays: 8 } };
  const looks = CLASSES.map((cls, i) => ({ color: rgb(cls.color), light: rgb(cls.light), dark: rgb(cls.dark), size: 1, seed: i * 7.3, ...LOOKS[cls.shape] }));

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
    return { p, u };
  }
  function context(canvas) {
    const gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false });
    if (!gl) throw new Error('no WebGL');
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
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
  function layer(canvas, cls, init) {
    const me = { gl: null, failed: false, on: false };
    const set = (on) => { if (me.on !== on) { me.on = on; document.body.classList.toggle(cls, on); } return on; };
    me.guard = (draw) => {
      if (progress.webgl === false || me.failed) return set(false);
      try {
        if (!me.gl) { me.gl = context(canvas); init(me.gl); }
        if (me.gl.isContextLost()) return set(false);
        draw(me.gl);
        return set(true);
      } catch (e) {
        console.warn(`${cls}:`, e.message);
        me.failed = true;
        sync();
        return set(false);
      }
    };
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
    Stars.saveProgress();
    Stars.sfx.select();
    sync();
  });
  sync();

  Stars.gl = { NOISE, STAR_FS, looks, rgb, program, quad, texture, target, setLook, layer, layers };
})();
