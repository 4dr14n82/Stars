#!/usr/bin/env python3
"""Checks in a real browser that the game survives trouble: a bad frame, a server error, a closed app, a slow screen.

Usage: python3 tools/browser-test.py [--www DIR]   (Playwright with Chromium, about 10 s; exit code 0 = all pass)
"""
import argparse
import http.server
import json
import pathlib
import re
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
  const read = { infinity: (p) => p.infinity.best, daily: (p) => p.daily.best, comet: (p) => p.cometEndless.best, binary: (p) => p.binary.best }[mode];
  Stars.hideModal();
  ({ infinity: () => Stars.modes.board.startInfinity(), daily: () => Stars.modes.board.startDaily(), comet: () => Stars.modes.comet.startEndless(), binary: () => Stars.modes.binary.startBinary() })[mode]();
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
# a daily challenge played in the game (frames come as fast as they can) and the same moves replayed by logic.js
FAST = "let t = 0; window.requestAnimationFrame = (cb) => setTimeout(() => cb(t += 50), 0);"
DAILY = """async () => {
  const { S, L } = Stars;
  const show = (grid) => grid.flat().map((g) => [g.type, g.special, g.orient, g.hp || 0].join()).join(' ');
  Stars.boardCanvas.setPointerCapture = () => {};
  const touch = (type, q) => { const b = Stars.boardCanvas.getBoundingClientRect();
    Stars.boardCanvas.dispatchEvent(new PointerEvent(type, { clientX: b.left + (q.c + 0.5) * S.cs, clientY: b.top + (q.r + 0.5) * S.cs })); };
  Stars.modes.board.startDaily(); S.rng = L.mulberry32(20261225); S.grid = L.createBoard(S.cfg.types, S.rng); // a fixed day
  for (const [r, row] of S.grid.entries()) for (const [c, g] of row.entries()) Object.assign(g, { x: c, y: r, s: 1, a: 1 });
  await sleep(100); await ready();
  const log = [];
  while (!S.over && log.length < 70) {
    if (log.length === 6) { document.getElementById('btn-hint').click(); log.push('hint'); continue; }
    const worth = ([a, b]) => { // points of the first step, obstacles first
      const g = S.grid.map((row) => row.map((x) => ({ ...x })));
      const hole = [g[a.r][a.c], g[b.r][b.c]].some((x) => x.special === L.HOLE); L.swap(g, a, b);
      const { exp, points } = L.turnStep(g, 1, [a, b], hole ? L.holeActivation(g, a, b) : null);
      return points + 1000 * (exp.damage ? [...exp.damage].length : 0); };
    const [a, b] = L.allPossibleMoves(S.grid).map((m) => [worth(m), m]).sort((p, q) => q[0] - p[0])[0][1];
    log.push([a, b]);
    S.selected = null; touch('pointerdown', a); touch('pointerup', a); touch('pointerdown', b); touch('pointerup', b);
    for (let i = 0; i < 3000 && S.busy; i++) await sleep(2);
  }
  const s = L.replayInfinity(20261225, log);
  return { same: show(s.grid) === show(S.grid), game: [S.score, S.wave, S.moves, S.over], replay: [s.score, s.wave, s.moves, s.over], turns: log.length };
}"""
# frames of the given lengths (ms) for each resolution step -> the resolution in the end
QUALITY = """(ms) => {
  const q = Stars.gl.quality; const steps = [2.5, 2, 1.5]; let t = performance.now() + 1e6;
  q.tick(t);
  for (let i = 0; i < 1200; i++) q.tick(t += ms[steps.indexOf(q.dpr())]);
  return [q.dpr(), Stars.S.dpr];
}"""

# every move of a daily challenge is replayed (REPLAY_COMBO = 1): the board, the score and the day's draws stay the same; a tap skips it
REPLAY = """async (skip) => {
  const { S, L } = Stars; const board = Stars.boardCanvas; board.setPointerCapture = () => {};
  const show = (grid) => grid.flat().map((g) => [g.type, g.special, g.orient, g.hp || 0, g.x, g.y, g.s, g.a].join()).join(' ');
  const touch = (type, q) => { const b = board.getBoundingClientRect();
    board.dispatchEvent(new PointerEvent(type, { clientX: b.left + (q.c + 0.5) * S.cs, clientY: b.top + (q.r + 0.5) * S.cs })); };
  const combo = L.REPLAY_COMBO; L.REPLAY_COMBO = 1;
  Stars.hideModal(); Stars.modes.board.startDaily(); await sleep(50); await ready();
  const log = []; let shown = 0, same = true, back = 0;
  const osc = AudioContext.prototype.createOscillator; AudioContext.prototype.createOscillator = function () { if (S.replay && S.replay.pace === 1 && !S.replay.skip) back++; return osc.call(this); };
  const { sound } = Stars.progress; Stars.progress.sound = true; let copied = false, ends = true, took = 0;
  const kind = (grid) => grid.flat().map((g) => [g.type, g.special, g.orient, g.hp || 0].join()).join(' ');
  for (let turn = 0; turn < 3; turn++) {
    const [a, b] = L.findPossibleMove(S.grid); log.push([a, b]);
    S.selected = null; touch('pointerdown', a); touch('pointerup', a); touch('pointerdown', b); touch('pointerup', b);
    for (let i = 0; i < 2000 && !S.replay; i++) await sleep(5);
    const live = S.grid, was = show(live), score = S.score, t = performance.now(); let last = null;
    if (skip) { while (S.replay && !S.replay.ready) await sleep(5); await sleep(60); touch('pointerdown', a); }
    while (S.replay) { if (S.grid !== live) { copied = true; last = S.grid; } await sleep(1); }
    took = Math.max(took, performance.now() - t); shown++;
    for (let i = 0; i < 1000 && S.busy; i++) await sleep(5);
    ends = ends && (skip || kind(last) === kind(live));
    same = same && S.grid === live && show(live) === was && S.score === score;
  }
  L.REPLAY_COMBO = combo; Stars.progress.sound = sound; AudioContext.prototype.createOscillator = osc;
  const r = L.replayInfinity(S.daily, log);
  return { shown, same, copied, ends, sounds: skip || back >= 6, tape: S.tape, draws: kind(r.grid) === kind(S.grid) && r.score === S.score, quick: took < 1500 };
}"""
# Comet: the board stands still between shots and is drawn 30 times a second; a finger back on the launcher does not shoot
COMET = """async () => {
  const { S, L } = Stars; const board = Stars.boardCanvas;
  board.setPointerCapture = () => {};
  Stars.hideModal(); Stars.modes.comet.startLevel(3); await sleep(50); await ready(); await sleep(900);
  const m = Stars.mode(); const draw = m.render; let n = 0; m.render = () => { n++; draw(); };
  const from = S.time; await sleep(600); const rest = n * 1000 / (S.time - from); m.render = draw;
  const touch = (type, p, id = 1) => { const b = board.getBoundingClientRect();
    board.dispatchEvent(new PointerEvent(type, { pointerId: id, clientX: b.left + p.x * S.cs, clientY: b.top + p.y * S.cs })); };
  const up = { x: 4, y: 4 };
  touch('pointerdown', up); touch('pointermove', L.COMET_LAUNCH); const off = S.aim; touch('pointerup', L.COMET_LAUNCH); await ready();
  const calledOff = S.shots;
  touch('pointerdown', up); touch('pointerup', up, 2); const other = S.shots; touch('pointermove', L.COMET_LAUNCH); touch('pointermove', up); touch('pointerup', up);
  await sleep(50); await ready();
  return { slow: rest < 36, off, calledOff, other, shots: S.shots };
}"""
# every window before a game, the menu, the maps and the help; returns the texts the player can read
TEXTS = """async () => {
  const out = []; const { board, comet, binary } = Stars.modes; const read = () => out.push(document.body.innerText);
  for (const d of document.querySelectorAll('#howto details')) d.open = true;
  read(); Stars.showHowto(true); read(); Stars.showHowto(false);
  for (const name of ['stars', 'spin', 'comet']) { Stars.openMap(name); read(); }
  const level = (name, n) => { Stars.S.campaign = name; Stars.modes[Stars.camp().mode].openLevel(n); };
  for (const open of [() => level('stars', 21), () => level('stars', 72), () => level('spin', 81), () => level('comet', 40), board.openInfinity, board.openDaily, board.openSpinEndless, comet.openEndless, binary.openBinary,
    () => [...document.querySelectorAll('#modal-buttons button')][1].click(), () => document.getElementById('btn-name').click(), () => document.getElementById('btn-save').click()]) {
    open(); for (const d of document.querySelectorAll('#modal details')) d.open = true; read();
  }
  out.push(...[...document.querySelectorAll('[title], [aria-label]')].map((e) => `${e.title} ${e.getAttribute('aria-label')}`));
  return out;
}"""
POLISH = re.compile(r'.*([ąćęłńóśźż]|\b(poziom|rekord|fala|punkt|ruch|strza|gwiazd|wynik|karze|plansz|mapa|graj|dalej|pojedynek|klasa|wersja)).*', re.I)

server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), Handler)
threading.Thread(target=server.serve_forever, daemon=True).start()
URL = f'http://localhost:{server.server_port}/'

with sync_playwright() as p:
    browser = p.chromium.launch()

    def game(scale=1, locale='pl-PL'):
        ctx = browser.new_context(viewport={'width': 412, 'height': 900}, device_scale_factor=scale, locale=locale)
        page = ctx.new_page()
        page.add_init_script(f"localStorage.getItem('stars-progress-v1') || localStorage.setItem('stars-progress-v1', {json.dumps(SAVE)});" + HELPERS)
        page.goto(URL)
        page.wait_for_function('() => window.Stars && !Stars.starting')
        return ctx, page

    ctx, page = game()
    got = page.evaluate(BACK)
    check('back right after the last move waits for the result window', got == ['game', 'game', True], got)
    for mode in ('infinity', 'daily', 'comet', 'binary'):
        got = page.evaluate(KEEP, mode)
        check(f'{mode}: the record is saved in the background', got[0] == 777 and got[1] < 777 and not got[2], got)
    got = page.evaluate(BAD_FRAME)
    check('one bad frame does not stop the game', got > 150, got)
    for skip in (False, True):
        got = page.evaluate(REPLAY, skip)
        check(f"daily: a replay {'can be skipped' if skip else 'changes nothing'}", got == {'shown': 3, 'same': True, 'copied': True, 'ends': True, 'sounds': True, 'tape': None, 'draws': True, 'quick': skip}, got)
    got = page.evaluate(COMET)
    check('comet: a still board is drawn 30 times a second, a shot can be called off', got == {'slow': True, 'off': None, 'calledOff': 0, 'other': 0, 'shots': 1}, got)
    ctx.close()

    ctx, page = game(locale='en-US')
    texts = page.evaluate(TEXTS)
    left = sorted({m[0] for text in texts for m in POLISH.finditer(text) if m[0].strip() != 'Polski'} | {x for x in texts if 'undefined' in x})
    check('an English phone: no Polish text in the menu, maps, help and windows', not left and any('How to play' in x for x in texts), left[:5])
    page.reload()
    with page.expect_navigation():
        page.click('#btn-lang')
    page.wait_for_function('() => window.Stars && !Stars.starting')
    page.reload()
    got = page.evaluate("() => [Stars.lang, document.documentElement.lang, document.querySelector('.play-title').textContent, document.querySelectorAll('body [lang]').length]")
    check('the language button switches to Polish and the choice is kept', got == ['pl', 'pl', 'Graj', 0], got)
    ctx.close()

    ctx = browser.new_context(viewport={'width': 412, 'height': 900})
    page = ctx.new_page()
    page.add_init_script(f"localStorage.setItem('stars-progress-v1', {json.dumps(SAVE)});" + HELPERS + FAST)
    page.goto(URL)
    page.wait_for_function('() => window.Stars && !Stars.starting')
    got = page.evaluate(DAILY)
    check('daily: a game with a hint and dwarfs is the same when replayed', got['same'] and got['game'] == got['replay'] and got['game'][1] >= 3, got)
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
