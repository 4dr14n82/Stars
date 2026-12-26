#!/usr/bin/env python3
"""End-of-game windows in a real browser: every mode is played to a win, a loss or a record.

A finished game must always open its window. An exception in the async turn leaves S.over = true with no
window, and the logic tests in Node do not see it (see FINDINGS.md, 2026-12-22: it only happened when the
player had a name). So each case runs on a save with a name (in Polish) and on one without (in English), the last move is a real
mouse / keyboard action, and any page error fails the case.

Usage: python3 tools/end-screens-test.py [FILTER] [--save FILE] [--shots DIR] [--jobs N] [--www DIR]
  FILTER      only the cases whose name contains this text
  --save FILE run on this save (e.g. a phone backup from backups/) instead of the two built-in ones
  --shots DIR a screenshot of every window
  --jobs N    browsers running at the same time (default: half of the processor cores, at most 8)
  --www DIR   test another copy of the game, e.g. one broken on purpose to check the test itself
Needs Playwright for Python with Chromium. Exit code 0 = all pass.
"""
import argparse
import functools
import http.server
import json
import os
import pathlib
import queue
import re
import sys
import threading

from playwright.sync_api import Error, sync_playwright

WWW = pathlib.Path(__file__).resolve().parent.parent / 'www'
NAME = 'Ada <3 & Bo'  # also checks that the name is escaped
# An older save on purpose: no endless Comet record, no Binary, no duel. loadProgress must fill them in.
NAMED = {
    'unlocked': 120, 'stars': {'1': 3}, 'best': {'1': 900}, 'carry': {}, 'sound': False, 'blur': False, 'name': NAME,
    'infinity': {'best': 500, 'wave': 1}, 'spin': {'best': 500, 'wave': 1},
}
NAMELESS = {'unlocked': 120, 'stars': {}, 'best': {}, 'carry': {}, 'sound': False, 'blur': True, 'name': ''}

HELPERS = r'''
window.T = {
  S: Stars.S, L: Stars.L,
  // canvas cell -> page coordinates
  at(x, y) { const b = document.getElementById('board').getBoundingClientRect(); return [b.left + x * Stars.S.cs, b.top + y * Stars.S.cs]; },
  // no obstacles left, so only the points decide
  clearObstacles() {
    const { S, L } = T;
    for (const row of S.grid) row.forEach((g, c) => { if (g.obstacle) row[c] = Object.assign(L.makeGem(Math.floor(Math.random() * S.cfg.types)), { x: g.x, y: g.y, s: 1, a: 1, shake: 0 }); });
  },
  // classes that never touch their own kind: the field is full but nothing clears
  fillBinary(col, from) { const { S, L } = T; for (let r = from; r < L.BINARY_H; r++) S.pb[r][col] = Object.assign(L.makeGem(r % 2 ? 0 : 1), { x: col, y: r, s: 1, a: 1 }); },
};
'''


class Game:
    def __init__(self, page):
        self.page = page
        self.english = page.evaluate('() => Stars.lang') == 'en'

    def say(self, text):
        return ENGLISH[text] if self.english else text

    def js(self, code):
        return self.page.evaluate(f'() => {{ const {{ S, L }} = T; {code} }}')

    def idle(self):
        self.page.wait_for_function('() => !T.S.busy', timeout=8000)

    def board(self, campaign, call):
        self.js(f"S.campaign = '{campaign}'; {call}")
        self.page.wait_for_timeout(150)
        self.idle()

    def move(self, before=''):
        """A valid match-3 swap (drag) or a Spin turn (tap), done with the mouse."""
        a, b, spin = self.js('''
          const m = S.spin ? L.findPossibleTwist(S.grid) : L.findPossibleMove(S.grid);
          return S.spin ? [T.at(m[2].c, m[2].r), null, true] : [T.at(m[0].c + .5, m[0].r + .5), T.at(m[1].c + .5, m[1].r + .5), false];''')
        if before:
            self.js(before)
        self.page.mouse.move(*a)
        self.page.mouse.down()
        if not spin:
            self.page.mouse.move(*b, steps=4)
        self.page.mouse.up()

    def shoot(self):
        """A Comet shot straight up."""
        self.page.mouse.click(*self.js('return T.at(L.COMET_LAUNCH.x, 4);'))

    def key(self, code):
        self.page.evaluate("(code) => window.dispatchEvent(new KeyboardEvent('keydown', { code }))", code)


# ---------- cases: each leaves the game one step before its end and makes that step ----------
def level(campaign, n, score, moves=5):
    def run(g):
        g.board(campaign, f'Stars.modes.board.startLevel({n});')
        g.js(f'T.clearObstacles(); S.score = {score}; if (!S.cfg.time) S.moves = {moves};')
        g.move()
    return run


def time_up(campaign, n):
    def run(g):
        g.board(campaign, f'Stars.modes.board.startLevel({n});')
        g.js('S.timeLeft = 60;')
    return run


# what the English game calls them
ENGLISH = {
    'Poziom ukończony!': 'Level completed!', 'Galaktyka ukończona!': 'Galaxy completed!', 'Koniec ruchów': 'Out of moves', 'Koniec czasu': 'Time is up',
    'Brak ruchów': 'No moves left', 'Poddaj się': 'Give up', 'Spin ukończony!': 'Spin completed!', 'Nowy rekord!': 'New record!',
    'Najlepszy wynik dnia!': 'Best score of the day!', 'Plansza czysta!': 'Board cleared!', 'Gwiazdy na dole': 'Stars at the bottom',
    'Zakończyć grę?': 'End this game?', 'Koniec gry': 'Game over', 'Wygrana!': 'You win!', 'Przegrana': 'You lose',
}
POLISH = re.compile(r'[ąćęłńóśźż]|\b(wynik|rekord|fala|poziom|mapa|strza|planety|dalej)', re.I)


def stuck(n, button):
    def run(g):
        g.board('stars', f'Stars.modes.board.startLevel({n});')
        # the move is real; only the check after it is told that the board is dead
        g.move(before='''const find = L.findPossibleMove;
                         L.findPossibleMove = () => { L.findPossibleMove = find; return null; };''')
        g.page.wait_for_function("(title) => document.getElementById('modal-title').textContent === title && Stars.modalOpen()", arg=g.say('Brak ruchów'), timeout=8000)
        if button:
            g.page.click(f'#modal-buttons button:has-text("{g.say(button)}")')
            g.page.wait_for_timeout(200)
    return run


def waves(call, score):
    def run(g):
        g.board('spin' if 'Spin' in call else 'stars', f'Stars.modes.board.{call}();')
        # base far above the score: a lucky cascade (500 points, 1 move in 200) must not win the wave and extend the game
        g.js(f'S.score = {score}; S.base = {score} + 99999; S.moves = 1;')
        g.move()
    return run


def comet_win(g):
    g.board('comet', 'Stars.modes.comet.startLevel(3);')
    g.js('''for (const row of S.cb.rows) row.fill(null);
            for (const c of [3, 4]) { const p = L.cometCenter(S.cb, 0, c); S.cb.rows[0][c] = Object.assign(L.makeGem(1), { x: p.x, y: p.y, s: 1, a: 1 }); }
            S.cur = 1;''')
    g.shoot()


def comet_lose(g):
    g.board('comet', 'Stars.modes.comet.startLevel(3);')
    g.js('''S.sinceDrop = S.cfg.dropEvery - 1;
            for (let r = 0; r < L.COMET_DEATH; r++) S.cb.rows[r].forEach((_, c) => { const p = L.cometCenter(S.cb, r, c);
              S.cb.rows[r][c] = Object.assign(L.makeGem((r + c) % 2 ? 0 : 1), { x: p.x, y: p.y, s: 1, a: 1 }); });
            S.cur = 3;''')
    g.shoot()


def comet_endless(score):
    def run(g):
        g.board('comet', 'Stars.modes.comet.startEndless();')
        # full down to the last safe row and a new row due: it pushes the stars over the red line
        g.js(f'''S.score = {score}; S.sinceDrop = S.cfg.dropEvery - 1;
                 for (let r = 0; r < L.COMET_DEATH - 1; r++) S.cb.rows[r].forEach((_, c) => {{ const p = L.cometCenter(S.cb, r, c);
                   S.cb.rows[r][c] = Object.assign(L.makeGem((r + c) % 2 ? 0 : 1), {{ x: p.x, y: p.y, s: 1, a: 1 }}); }});
                 S.cur = 3;''')
        g.shoot()
    return run


def comet_bonus(kind):
    """The endless game goes on after a bonus shot; then the back button ends it."""
    def run(g):
        g.board('comet', 'Stars.modes.comet.startEndless();')
        g.js(f"S.cur = L.{kind}; T.n = L.cometCells(S.cb).length;")
        g.shoot()
        g.page.wait_for_function('() => T.S.shots === 1 && !T.S.busy')
        if not g.js('return L.cometCells(S.cb).length < T.n;'):
            raise AssertionError(f'{kind} cleared nothing')
        g.page.click('#btn-game-back')
    return run


def binary_over(score):
    def run(g):
        g.js('Stars.modes.binary.startBinary();')
        g.js(f'S.score = {score}; T.fillBinary(2, 2);')
        g.key('Space')
    return run


def duel(win):
    def run(g):
        # a full board: the computer has no room for its first pair
        full = 'for (const row of Stars.duel.foe.board) row.forEach((_, c) => { row[c] = L.makeDwarf(); });'
        g.js("Stars.modes.binary.startDuel('easy');" + (full if win else 'T.fillBinary(2, 2);'))
        if not win:
            g.key('Space')
    return run


# name: (expected title, player's name in the text, action)
CASES = {
    'level win': ('Poziom ukończony!', True, level('stars', 5, 99999)),
    'level win, timed': ('Poziom ukończony!', True, level('stars', 16, 99999)),
    'level win, obstacles': ('Poziom ukończony!', True, level('stars', 91, 99999)),
    'level win, last': ('Galaktyka ukończona!', True, level('stars', 199, 99999)),
    'level loss, moves': ('Koniec ruchów', False, level('stars', 5, -99999, moves=1)),
    'level loss, time': ('Koniec czasu', False, time_up('stars', 16)),
    'no moves': ('Brak ruchów', False, stuck(21, None)),
    'no moves, give up': ('Brak ruchów', False, stuck(21, 'Poddaj się')),
    'spin win': ('Poziom ukończony!', True, level('spin', 5, 99999)),
    'spin win, last': ('Spin ukończony!', True, level('spin', 99, 99999)),
    'spin win, moves kept': ('Poziom ukończony!', True, level('spin', 91, 99999)),
    'spin loss, time': ('Koniec czasu', False, time_up('spin', 16)),
    'infinity record': ('Nowy rekord!', True, waves('startInfinity', 999999)),
    'infinity end': ('Koniec ruchów', False, waves('startInfinity', -99999)),
    'daily best': ('Najlepszy wynik dnia!', True, waves('startDaily', 999999)),
    'daily end': ('Koniec ruchów', False, waves('startDaily', -99999)),
    'endless spin record': ('Nowy rekord!', True, waves('startSpinEndless', 999999)),
    'comet win': ('Plansza czysta!', True, comet_win),
    'comet loss': ('Gwiazdy na dole', False, comet_lose),
    'comet endless record': ('Nowy rekord!', True, comet_endless(999999)),
    'comet endless end': ('Gwiazdy na dole', False, comet_endless(-99999)),
    'comet endless, pulsar and back': ('Zakończyć grę?', False, comet_bonus('PULSAR')),
    'comet endless, black hole and back': ('Zakończyć grę?', False, comet_bonus('HOLE')),
    'binary record': ('Koniec gry', True, binary_over(999999)),
    'duel win': ('Wygrana!', True, duel(True)),
    'duel loss': ('Przegrana', False, duel(False)),
}


def run_case(browser, url, save, name, shots):
    title, named, action = CASES[name]
    ctx = browser.new_context(viewport={'width': 390, 'height': 844}, has_touch=True, service_workers='block', locale='pl-PL' if save.get('name') else 'en-US')
    page = ctx.new_page()
    page.set_default_timeout(8000)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('requestfailed', lambda r: errors.append(f'not loaded: {r.url} ({r.failure})'))
    page.add_init_script(f"if (!localStorage.getItem('stars-progress-v1')) localStorage.setItem('stars-progress-v1', {json.dumps(json.dumps(save))});")
    try:
        page.goto(url)
        page.evaluate(HELPERS)
        game = Game(page)
        title = game.say(title)
        action(game)
        page.wait_for_function('() => Stars.modalOpen()', timeout=10000)
        got = page.inner_text('#modal-title')
        body = page.inner_text('#modal-body')
        if shots:
            page.screenshot(path=str(shots / f"{name.replace(', ', '-').replace(' ', '-')}{'' if save.get('name') else '-noname'}.png"))
        problems = [] if got == title else [f'title {got!r}, expected {title!r}']
        if game.english and (left := POLISH.search(page.inner_text('body'))):
            problems.append(f'Polish text in the English game: {left[0]!r} in {body!r}')
        if named and save.get('name') and save['name'] not in body:
            problems.append(f"no player name in the text: {body!r}")
        # the last (main) button must lead on: another window, or a game that can be played
        page.click('#modal-buttons button:not([disabled]) >> nth=-1')
        page.wait_for_function("() => Stars.modalOpen() || T.S.screen !== 'game' || (!T.S.busy && !T.S.over)")
        return problems + errors
    except Error as e:
        state = page.evaluate('() => window.T ? JSON.stringify({ busy: T.S.busy, over: T.S.over, screen: T.S.screen }) : "not loaded"')
        return [f"{str(e).splitlines()[0]} (state {state})"] + errors
    finally:
        ctx.close()


def worker(todo, done, url, shots):
    """One browser that takes cases from the queue (the sync Playwright API belongs to a single thread)."""
    with sync_playwright() as p:
        browser = p.chromium.launch()
        while True:
            try:
                i, save_name, save, name = todo.get_nowait()
            except queue.Empty:
                break
            try:
                done[i] = run_case(browser, url, save, name, shots)
            except Exception as e:  # a crashed case is a failed case, the rest still runs
                done[i] = [repr(e)]
        browser.close()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('filter', nargs='?', default='')
    ap.add_argument('--save', type=pathlib.Path)
    ap.add_argument('--shots', type=pathlib.Path)
    ap.add_argument('--jobs', type=int, default=max(1, min(8, (os.cpu_count() or 2) // 2)))
    ap.add_argument('--www', type=pathlib.Path, default=WWW)
    args = ap.parse_args()
    saves = [('save file', json.loads(args.save.read_text()))] if args.save else [('named', NAMED), ('nameless', NAMELESS)]
    if args.shots:
        args.shots.mkdir(parents=True, exist_ok=True)

    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *_):
            pass

    server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=str(args.www)))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    cases = [(save_name, save, name) for save_name, save in saves for name in CASES if args.filter in name]
    todo = queue.Queue()
    for i, case in enumerate(cases):
        todo.put((i, *case))
    done = [['not run']] * len(cases)
    url = f'http://127.0.0.1:{server.server_port}/'
    threads = [threading.Thread(target=worker, args=(todo, done, url, args.shots)) for _ in range(min(args.jobs, len(cases)))]
    for t in threads:
        t.start()
    for t in threads:
        t.join()
    for (save_name, _, name), problems in zip(cases, done):
        print(f"{'FAIL' if problems else 'ok  '} {save_name}: {name}" + ''.join(f'\n     {x}' for x in problems))
    failed = sum(bool(x) for x in done)
    print(f'{len(cases) - failed}/{len(cases)} passed')
    sys.exit(1 if failed or not cases else 0)


if __name__ == '__main__':
    main()
