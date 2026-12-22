// Stars — windows in WebGL: a dimmed screen, the card and its buttons as glass, the won stars as spheres. The page still
// draws the texts and takes the taps. core.js calls Stars.modal3d.frame() on every frame.
(() => {
  'use strict';

  const Stars = window.Stars;
  const { $, S } = Stars;
  const G = Stars.gl;
  const { make, tintOf, isGold, feel } = Stars.glass;
  const canvas = $('modal-gl');
  const CARD = G.rgb('#6f86e8');
  let g;
  let parts = new Map(); // button -> { el, press, hot }
  let openAt = 0;
  let shown = null;

  const layer = G.layer(canvas, 'gl-modal', (gl) => { G.quad(gl); g = make(gl); });

  function draw(gl, box, still) {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const dpr = G.quality.dpr();
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    gl.viewport(0, 0, canvas.width, canvas.height);
    const dim = still ? 1 : Math.min(1, (S.time - openAt) / 180);
    gl.clearColor(0.005 * dim, 0.01 * dim, 0.035 * dim, 0.62 * dim);
    gl.clear(gl.COLOR_BUFFER_BIT);
    if (!box) return;
    const t = still ? 1.1 : S.time / 1000;
    g.begin(w, h, t);
    const at = (el) => { const b = el.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2, w: b.width, h: b.height }; };
    g.pane({ ...at(box.querySelector('.modal-card')), tint: CARD, corner: 22, body: 0.9, fill: 1, hot: 0.12 });
    for (const el of box.querySelectorAll('#modal-buttons .btn')) {
      if (!parts.has(el)) parts.set(el, { el, press: 0, hot: 0 });
      g.pane({ ...at(el), tint: tintOf(el), gold: isGold(el), hot: feel(parts.get(el)), alpha: el.disabled ? 0.55 : 1 });
    }
    box.querySelectorAll('.modal-stars > span').forEach((el, i) => {
      const b = at(el);
      const inn = still ? 1 : Math.min(1, Math.max(0, (S.time - openAt - 250 - i * 170) / 420));
      const size = 15 * Stars.ease.outBack(inn);
      if (size <= 0) return;
      if (el.classList.contains('on')) g.star({ at: [b.x, b.y, 0], look: G.looks[0], size, sharp: 1, calm: 0.95, glow: 0.5, reach: 2.2 });
      else g.dwarf({ at: [b.x, b.y, 0], size: 13, dim: 0.8 });
    });
  }

  function frame(still) {
    const box = [$('modal'), $('howto')].find((el) => !el.classList.contains('hidden')) || null;
    // a window that replaces another one: the screen stays dimmed
    if (box && !shown) { openAt = S.time; parts = new Map(); }
    shown = box;
    canvas.hidden = !box || !layer.on;
    if (!box) return;
    canvas.hidden = !layer.guard((gl) => draw(gl, box, still));
  }
  layer.guard((gl) => draw(gl, null, true)); // ready before the first window opens
  Stars.modal3d = { frame, layer };
})();
