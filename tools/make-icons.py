#!/usr/bin/env python3
"""Draws the app icon with the game's own star shader (www/gl.js) and writes every size of it: the web icons in
www/icons/, the Android launcher icons and the Android start pictures (splash.png). Needs Playwright and ImageMagick.

  python3 tools/make-icons.py            write all files
  python3 tools/make-icons.py FILE.png   only a preview
"""
import base64, subprocess, sys, tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
RES = ROOT / 'android/app/src/main/res'
SIZE = 1024
NIGHT = '#060a1f'  # background colour of the app

DRAW = r"""([size, radius, what]) => {
  const G = Stars.gl;
  const cv = document.createElement('canvas'); cv.width = cv.height = size;
  const gl = cv.getContext('webgl', { alpha: true, premultipliedAlpha: true, preserveDrawingBuffer: true, antialias: false });
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  G.quad(gl);
  // the noise texture of gl.js is private, so the same kind of picture is made here
  const n = 256; let seed = 1234567;
  const v = new Uint8Array(n * n).map(() => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed >> 16; });
  const d = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = (y * n + x) * 4;
    d[i] = v[y * n + x]; d[i + 1] = v[((y + 239) % n) * n + ((x + 37) % n)]; d[i + 3] = 255;
  }
  gl.activeTexture(gl.TEXTURE7); G.texture(gl);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, n, n, 0, gl.RGBA, gl.UNSIGNED_BYTE, d);
  gl.viewport(0, 0, size, size);
  if (what !== 'star') {
    const sky = G.program(gl, 'attribute vec2 aPos; varying vec2 vUv; void main() { vUv = aPos; gl_Position = vec4(aPos, 0.0, 1.0); }', `
      precision highp float; varying vec2 vUv; ${G.NOISE}
      void main() {
        vec2 p = vUv;
        float a = fbm(vec3(p * 1.5 + 9.0, 1.0)), b = fbm(vec3(p * 1.9 + a * 1.8 + 31.0, 5.0));
        float c = smoothstep(0.3, 0.75, b);
        vec3 col = mix(vec3(0.05, 0.03, 0.15), vec3(0.024, 0.045, 0.15), p.y * 0.5 + 0.5);
        col += vec3(0.36, 0.26, 0.9) * 0.62 * c * smoothstep(1.5, 0.0, distance(p, vec2(-0.6, 0.6)));
        col += vec3(0.85, 0.22, 0.58) * 0.6 * smoothstep(0.3, 0.75, a) * smoothstep(1.4, 0.0, distance(p, vec2(0.75, -0.6)));
        vec2 g = p * 7.0, cell = floor(g);
        vec2 at = cell + 0.2 + 0.6 * vec2(noise(vec3(cell * 7.3 + 3.5, 2.0)), noise(vec3(cell * 5.1 + 8.5, 9.0)));
        float s = noise(vec3(cell * 3.7 + 20.5, 4.0));
        col += vec3(0.85, 0.9, 1.0) * smoothstep(0.02 + 0.05 * s, 0.0, distance(g, at)) * step(0.45, s);
        gl_FragColor = vec4(col, 1.0);
      }`);
    gl.useProgram(sky.p); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
  if (what !== 'sky') {
    const REACH = 2.6;
    // on a small icon the rays must be longer and pointed, or the star looks like a moon
    const swap = (src, a, b) => { if (!src.includes(a)) throw new Error('STAR_FS changed: ' + a); return src.replace(a, b); };
    let fs = swap(G.STAR_FS, 'cos(ang * uRays), 7.0)', 'cos(ang * uRays), 2.6 + edge * 13.0)');
    fs = swap(fs, 'ray * exp(-edge * mix(3.4, 2.2, uSharp)) * mix(0.7, 0.85, uSharp)', 'ray * exp(-edge * 1.0) * 1.5');
    fs = swap(fs, 'body *= 0.42 + 0.75 * pow(max(n.z, 0.0), 0.55);', 'body *= 0.8 + 0.35 * pow(max(n.z, 0.0), 0.55); body = mix(body, uLight, 0.75 * pow(1.0 - n.z, 4.0));'); // no dark ring
    fs = swap(fs, 'gl_FragColor = col * uDim;', 'col = min(col, 1.0); col.a = max(col.a, max(col.r, max(col.g, col.b))); gl_FragColor = col;'); // a PNG cannot hold light without alpha
    const star = G.program(gl, 'attribute vec2 aPos; varying vec2 vUv; uniform float uReach, uSize; void main() { vUv = aPos * uReach; gl_Position = vec4(aPos * uReach * uSize, 0.0, 1.0); }', fs);
    const u = star.u;
    gl.useProgram(star.p);
    G.setLook(gl, u, { ...G.looks[0], seed: 0 });
    gl.uniform1f(u.uReach, REACH); gl.uniform1f(u.uSize, radius);
    gl.uniform1f(u.uTime, 0); gl.uniform1f(u.uGlow, 0.75); gl.uniform1f(u.uDim, 1); gl.uniform1f(u.uSharp, 1); gl.uniform1f(u.uCalm, 1.12);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
  return cv.toDataURL('image/png').split(',')[1];
}"""


def magick(*args):
    return subprocess.run(['magick', *map(str, args)], check=True, capture_output=True, text=True).stdout


def main():
    tmp = Path(tempfile.mkdtemp(prefix='stars-icons-'))

    def shaped(src, name, corner):
        """Cuts the picture to rounded corners (corner = share of the size; 0.5 gives a circle)."""
        r = round(SIZE * corner)
        magick(src, '(', '-size', f'{SIZE}x{SIZE}', 'xc:black', '-fill', 'white', '-draw', f'roundrectangle 0,0 {SIZE - 1},{SIZE - 1} {r},{r}', ')',
               '-alpha', 'off', '-compose', 'CopyOpacity', '-composite', tmp / name)
        return tmp / name

    with sync_playwright() as p:
        browser = p.chromium.launch()
        page = browser.new_page()
        page.goto((ROOT / 'www/index.html').as_uri())

        def draw(name, radius, what='all'):
            (tmp / name).write_bytes(base64.b64decode(page.evaluate(DRAW, [SIZE, radius, what])))
            return tmp / name
        # Android cuts the outer third of an adaptive icon, "maskable" the outer fifth
        full, safe, sky, star = draw('full.png', 0.42), draw('safe.png', 0.36), draw('sky.png', 0, 'sky'), draw('star.png', 0.28, 'star')
        browser.close()
    tile, disc = shaped(full, 'tile.png', 0.22), shaped(full, 'disc.png', 0.5)

    if len(sys.argv) > 1:
        cut = round(SIZE / 1.5)
        magick(sky, star, '-composite', '-gravity', 'center', '-crop', f'{cut}x{cut}+0+0', '+repage', '-resize', f'{SIZE}x{SIZE}', tmp / 'adaptive.png')
        round_, soft = shaped(tmp / 'adaptive.png', 'round.png', 0.5), shaped(tmp / 'adaptive.png', 'soft.png', 0.3)
        parts = []
        for img, w in [(tile, 400), (safe, 400), (round_, 400), (round_, 144), (soft, 72), (tile, 48)]:
            parts += ['(', img, '-resize', f'{w}x{w}', '-bordercolor', 'none', '-border', '10', ')']
        magick('-background', '#808080', '-gravity', 'center', *parts, '+append', '+repage', '-flatten', sys.argv[1])
        return

    def save(img, path, w, opaque=False):
        magick(img, *(['-alpha', 'off'] if opaque else []), '-resize', f'{w}x{w}', '-strip', path)

    icons = ROOT / 'www/icons'
    save(tile, icons / 'icon-192.png', 192)
    save(tile, icons / 'icon-512.png', 512)
    save(safe, icons / 'maskable-512.png', 512, True)
    save(full, icons / 'apple-touch-icon.png', 180, True)
    for folder, k in [('ldpi', 0.75), ('mdpi', 1), ('hdpi', 1.5), ('xhdpi', 2), ('xxhdpi', 3), ('xxxhdpi', 4)]:
        out = RES / f'mipmap-{folder}'
        save(sky, out / 'ic_launcher_background.png', round(108 * k), True)
        save(star, out / 'ic_launcher_foreground.png', round(108 * k))
        save(tile, out / 'ic_launcher.png', round(48 * k))
        save(disc, out / 'ic_launcher_round.png', round(48 * k))
    for path in RES.glob('drawable*/splash.png'):
        w, h = map(int, magick('identify', '-format', '%w %h', path).split())
        magick('-size', f'{w}x{h}', f'xc:{NIGHT}', '(', star, '-resize', f'{min(w, h) // 2}x', ')', '-gravity', 'center', '-composite', '-strip', path)


main()
