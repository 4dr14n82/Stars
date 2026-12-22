#!/usr/bin/env python3
"""Checks in a real browser that the game survives trouble: a bad frame, a server error, a closed app, a slow screen.

Usage: python3 tools/browser-test.py [--www DIR]   (Playwright with Chromium, about 10 s; exit code 0 = all pass)
"""
import argparse
import http.server
import json
import pathlib
import sys
import threading

from playwright.sync_api import sync_playwright

ap = argparse.ArgumentParser()
ap.add_argument('--www', default=str(pathlib.Path(__file__).resolve().parent.parent / 'www'))
WWW = ap.parse_args().www
SAVE = json.dumps({'unlocked': 99, 'stars': {}, 'name': '', 'sound': False, 'webgl': False})
broken = threading.Event()  # the server answers 503 while this is set
failed = 0


class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **k):
        super().__init__(*a, directory=WWW, **k)

    def do_GET(self):
        if broken.is_set():
            self.send_response(503)
            self.end_headers()
            self.wfile.write(b'server error')
        else:
            super().do_GET()

    def log_message(self, *_):
        pass


def check(name, ok, got):
    global failed
    failed += not ok
    print(f"{'ok  ' if ok else 'FAIL'} {name}" + ('' if ok else f': {got}'))


HELPERS = """
window.sleep = (ms) => new Promise((r) => setTimeout(r, ms));
window.ready = async () => { for (let i = 0; i < 400 && Stars.S.busy; i++) await sleep(10); };
window.background = (on) => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => on }); document.dispatchEvent(new Event('visibilitychange')); };
"""
# the last move of an endless game, then "back" at once
BACK = """async () => {
  const { S, L } = Stars;
  Stars.modes.board.startInfinity(); await sleep(50); await ready();
  S.moves = 1; S.cfg.target = 1e9; S.cfg.dwarfs = 0;
  const [a, b] = L.findPossibleMove(S.grid);
  Stars.boardCanvas.setPointerCapture = () => {};
  const box = Stars.boardCanvas.getBoundingClientRect();
  const touch = (type, q) => Stars.boardCanvas.dispatchEvent(new PointerEvent(type, { clientX: box.left + (q.c + 0.5) * S.cs, clientY: box.top + (q.r + 0.5) * S.cs }));
  touch('pointerdown', a); touch('pointerup', a); touch('pointerdown', b);
  for (let i = 0; i < 1000 && !S.over; i++) await sleep(5);
  document.getElementById('btn-game-back').click();
  const at = S.screen;
  await sleep(700);
  return [at, S.screen, Stars.modalOpen()];
}"""
# the app goes to the background in the middle of a run: the record is saved, and the end still says "new record"
KEEP = """async (mode) => {
  const { S, progress } = Stars;
  const saved = () => JSON.parse(localStorage.getItem(Stars.SAVE_KEY));
  const read = { infinity: (p) => p.infinity.best, comet: (p) => p.cometEndless.best, binary: (p) => p.binary.best }[mode];
  Stars.hideModal();
  ({ infinity: () => Stars.modes.board.startInfinity(), comet: () => Stars.modes.comet.startEndless(), binary: () => Stars.modes.binary.startBinary() })[mode]();
  await sleep(50); await ready();
  S.score = 777;
  background(true); const kept = read(saved()); background(false);
  return [kept, S.runBest, S.over];
}"""
BAD_FRAME = """async () => {
  const m = Stars.mode(); const draw = m.render; let n = 0;
  m.render = () => { if (!n++) throw new Error('one bad frame'); draw(); };
  await sleep(200);
  const t = Stars.S.time; await sleep(400);
  m.render = draw;
  return Stars.S.time - t;
}"""
# frames of the given lengths (ms) for each resolution step -> the resolution in the end
QUALITY = """(ms) => {
  const q = Stars.gl.quality; const steps = [2.5, 2, 1.5]; let t = performance.now() + 1e6;
  q.tick(t);
  for (let i = 0; i < 1200; i++) q.tick(t += ms[steps.indexOf(q.dpr())]);
  return [q.dpr(), Stars.S.dpr];
}"""

server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), Handler)
threading.Thread(target=server.serve_forever, daemon=True).start()
URL = f'http://localhost:{server.server_port}/'

with sync_playwright() as p:
    browser = p.chromium.launch()

    def game(scale=1):
        ctx = browser.new_context(viewport={'width': 412, 'height': 900}, device_scale_factor=scale)
        page = ctx.new_page()
        page.add_init_script(f"localStorage.getItem('stars-progress-v1') || localStorage.setItem('stars-progress-v1', {json.dumps(SAVE)});" + HELPERS)
        page.goto(URL)
        page.wait_for_function('() => window.Stars && !Stars.starting')
        return ctx, page

    ctx, page = game()
    got = page.evaluate(BACK)
    check('back right after the last move waits for the result window', got == ['game', 'game', True], got)
    for mode in ('infinity', 'comet', 'binary'):
        got = page.evaluate(KEEP, mode)
        check(f'{mode}: the record is saved in the background', got[0] == 777 and got[1] < 777 and not got[2], got)
    got = page.evaluate(BAD_FRAME)
    check('one bad frame does not stop the game', got > 150, got)
    ctx.close()

    for name, ms, want in [('a fast phone keeps the full resolution', [16, 16, 16], [2.5, 3]),
                           ('a slow phone draws fewer pixels', [50, 33, 20], [1.5, 1.5]),
                           ('a screen with 30 frames a second keeps the full resolution', [33.4, 33.4, 33.4], [2.5, 3])]:
        ctx, page = game(3)
        got = page.evaluate(QUALITY, ms)
        check(name, got == want, got)
        ctx.close()

    ctx, page = game()
    page.evaluate("navigator.serviceWorker.register('sw.js').then(() => navigator.serviceWorker.ready)")
    page.wait_for_function('() => navigator.serviceWorker.controller')
    page.reload()
    for state in ('server error', 'offline'):
        broken.set() if state == 'server error' else ctx.set_offline(True)
        page.goto(URL)
        got = page.evaluate("() => !!window.Stars && !!document.getElementById('btn-play')")
        check(f'{state}: the saved game opens', got, page.inner_text('body')[:40])
    ctx.close()
    browser.close()

print('all passed' if not failed else f'{failed} failed')
sys.exit(1 if failed else 0)
