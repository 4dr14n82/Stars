#!/usr/bin/env python3
"""Makes the pictures for the Google Play page in store/: screenshots of the real game with a headline (1080x1920),
the feature graphic (1024x500) and the icon (512x512). Needs Playwright and ImageMagick.

  python3 tools/make-store.py [en] [name ...]    names: match obstacles map spin comet binary menu feature icon (default: all)

"en" makes the English screenshots in store/en/. The feature graphic and the icon have no text, so both languages share them.
"""
import base64, functools, http.server, importlib.util, json, sys, tempfile, threading
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'store'
spec = importlib.util.spec_from_file_location('icons', ROOT / 'tools/make-icons.py')
sys.dont_write_bytecode = True
icons = importlib.util.module_from_spec(spec)
spec.loader.exec_module(icons)

# an invented player
levels = lambda n: {'unlocked': n, 'stars': {str(i): 3 if i % 3 else 2 - (i % 2) for i in range(1, n)}, 'best': {}, 'carry': {}}
SAVE = {**levels(37), 'name': '', 'sound': False, 'blur': True, 'webgl': True, 'spinLevels': levels(18), 'cometLevels': levels(23),
        'infinity': {'best': 6240, 'wave': 7}, 'spin': {'best': 3180, 'wave': 5}, 'cometEndless': {'best': 1450, 'row': 21},
        'binary': {'best': 8360}, 'duel': {'won': {'easy': 3, 'normal': 1}, 'lost': {}}}

# makes a possible move with two bonuses in it, so the picture shows their blasts
MOVE = """
  const far = (q) => Math.abs(q[0].r - 3.5) + Math.abs(q[0].c - 3.5); // the blast in the middle of the board
  const m = (S.spin ? L.allPossibleTwists(S.grid) : L.allPossibleMoves(S.grid)).sort((p, q) => far(p) - far(q))[0];
  const at = (c, r) => { const b = Stars.boardCanvas.getBoundingClientRect(); return [b.left + c * S.cs, b.top + r * S.cs]; };
  if (S.spin) return [at(m[2].c, m[2].r)];
  const [a, b] = m;
  for (const [q, kind] of [[a, L.PULSAR], [b, L.NEUTRON]]) { const g = S.grid[q.r][q.c]; g.special = kind; g.orient = 'h'; }
  return [at(a.c + .5, a.r + .5), at(b.c + .5, b.r + .5)];"""
SHOTS = {
    # name: (file, headline, start, points to set before the move, wait after it in ms)
    'match': ('1-match', 'Układaj gwiazdy w konstelacje', "S.campaign = 'stars'; Stars.modes.board.startLevel(12);", 880, 420),
    'obstacles': ('2-przeszkody', 'Rozbijaj planety i czarne karły', "S.campaign = 'stars'; Stars.modes.board.startLevel(91);", 640, None),
    'map': ('3-mapa', 'Zdobywaj gwiazdki na mapie', "Stars.openMap('stars');", None, None),
    'spin': ('4-spin', 'Spin: obracaj cztery naraz', "S.campaign = 'spin'; Stars.modes.board.startLevel(18);", 720, 200),
    'comet': ('5-comet', 'Comet: celuj i strącaj', "S.campaign = 'comet'; Stars.modes.comet.startLevel(23);", None, None),
    'binary': ('6-binary', 'Binary: pokonaj komputer', "Stars.modes.binary.startDuel('normal');", None, None),
    'menu': ('7-tryby', 'Pięć trybów w jednej grze', '', None, None),
}
ENGLISH = {
    'match': ('1-match', 'Match stars of the same class'),
    'obstacles': ('2-obstacles', 'Break planets and black dwarfs'),
    'map': ('3-map', 'Earn stars on the map'),
    'spin': ('4-spin', 'Spin: turn four at once'),
    'comet': ('5-comet', 'Comet: aim and shoot'),
    'binary': ('6-binary', 'Binary: beat the computer'),
    'menu': ('7-modes', 'Five modes in one game'),
}
FRAME = """<style>
  @font-face { font-family: Titan; src: url(/fonts/TitanOne-Regular.ttf); }
  body { margin: 0; width: 1080px; height: 1920px; overflow: hidden; text-align: center;
    background: radial-gradient(90%% 45%% at 15%% 8%%, #3a2b8f 0, transparent 100%%), radial-gradient(90%% 45%% at 95%% 100%%, #6a1f5c 0, transparent 100%%), #060a1f; }
  h1 { margin: 0; height: 300px; padding: 0 70px; display: flex; align-items: center; justify-content: center; text-wrap: balance;
    font: 76px/1.12 Titan, sans-serif; color: #fff3c4; text-shadow: 0 5px 0 #a3480f, 0 12px 30px #0009; }
  img { width: 864px; height: 1536px; border-radius: 44px; box-shadow: 0 0 0 5px #7f8cff66, 0 30px 90px #000c; }
</style><h1>%s</h1><img src="data:image/png;base64,%s">"""


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *_):
        pass


def play(page, name):
    js = lambda body: page.evaluate(f'() => {{ const {{ S, L }} = Stars; {body} }}')
    _, _, start, points, wait = SHOTS[name]
    js(start)
    page.wait_for_timeout(1800)
    if name in ('match', 'obstacles', 'spin', 'comet'):
        page.wait_for_function('() => !Stars.S.busy')
    if points:
        js(f'S.score = {points}; Stars.updateHUD();')
    if wait:
        spots = js(MOVE)
        page.mouse.move(*spots[0])
        page.mouse.down()
        if len(spots) > 1:
            page.mouse.move(*spots[1], steps=3)
        page.mouse.up()
        page.wait_for_timeout(wait)
    if name == 'comet':  # aiming: the finger is down
        x, y = js('const b = Stars.boardCanvas.getBoundingClientRect(); return [b.left + b.width * .2, b.top + b.height * .45];')
        page.mouse.move(x + 40, y + 40)
        page.mouse.down()
        page.mouse.move(x, y, steps=4)
        page.wait_for_timeout(500)
    if name == 'binary':
        for _ in range(17):  # pairs placed by the game's own computer player, a careless one
            page.wait_for_function('() => (!Stars.S.busy && Stars.S.piece) || Stars.S.over')
            js('''const to = L.duelChoose(S.pb, S.piece, S.pnext, { noise: 26, ahead: false }, Math.random);
                  if (to) S.piece = to;
                  window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' }));''')
            page.wait_for_timeout(900)
        page.wait_for_timeout(500)


def feature(page):
    page.screenshot(path=OUT / 'feature-1024x500.png')


# the menu without its buttons: the logo and the stars around it
FEATURE = '''.menu-buttons, .tagline, #btn-name { display: none !important; }
  #menu { justify-content: center !important; } #menu > .orbit { margin: auto !important; }
  .logo { font-size: 100px !important; } .menu-gems canvas { width: 60px !important; height: 60px !important; margin: -30px 0 0 -30px !important; }'''


def icon(page):
    # the colours of the icon in the app (tools/make-icons.py was last run with them)
    page.evaluate('''() => { const G = Stars.gl; G.looks[0] = { ...G.looks[0], color: G.rgb('#ffd23f'), light: G.rgb('#fff7c9'), dark: G.rgb('#b77a00') }; }''')
    with tempfile.TemporaryDirectory() as tmp:
        full = Path(tmp) / 'full.png'
        full.write_bytes(base64.b64decode(page.evaluate(icons.DRAW, [icons.SIZE, 0.42, 'all'])))
        icons.magick(full, '-resize', '512x512', '-strip', f'PNG32:{OUT / "icon-512.png"}')


def make(name, url, english):
    with sync_playwright() as p:
        browser = p.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
        size = {'width': 512, 'height': 250} if name == 'feature' else {'width': 432, 'height': 768}
        ctx = browser.new_context(viewport=size, device_scale_factor=2, service_workers='block', locale='en-US' if english else 'pl-PL')
        page = ctx.new_page()
        page.set_default_timeout(15000)
        page.add_init_script(f"localStorage.setItem('stars-progress-v1', {json.dumps(json.dumps(SAVE))});")
        if name == 'feature':
            page.add_init_script(f"document.addEventListener('DOMContentLoaded', () => {{ const s = document.createElement('style'); s.textContent = {json.dumps(FEATURE)}; document.head.append(s); }});")
        page.goto(url)
        page.wait_for_timeout(1500)
        if name in ('feature', 'icon'):
            globals()[name](page)
        else:
            play(page, name)
            file, headline = ENGLISH[name] if english else SHOTS[name][:2]
            shot = base64.b64encode(page.screenshot()).decode()
            frame = browser.new_page(viewport={'width': 1080, 'height': 1920})
            frame.goto(url + 'privacy.html')
            frame.set_content(FRAME % (headline, shot))
            frame.evaluate('() => document.fonts.ready')
            frame.wait_for_timeout(300)
            frame.screenshot(path=OUT / ('en' if english else '') / f'{file}.png')
        browser.close()
    return name


def main():
    OUT.mkdir(exist_ok=True)
    server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=str(ROOT / 'www')))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    english = 'en' in sys.argv[1:]
    if english:
        (OUT / 'en').mkdir(exist_ok=True)
    names = [a for a in sys.argv[1:] if a != 'en'] or ([*SHOTS] if english else [*SHOTS, 'feature', 'icon'])
    with ThreadPoolExecutor(3) as pool:
        for name in pool.map(lambda n: make(n, f'http://127.0.0.1:{server.server_port}/', english), names):
            print('ok', name)


main()
