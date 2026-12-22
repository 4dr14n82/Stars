#!/usr/bin/env python3
"""Reads or replaces the game save (localStorage `stars-progress-v1`) in the debug APK on a phone over adb.

The debug APK exposes WebView DevTools; this script forwards its socket and runs JavaScript in the page.
After a write the page reloads, because the game keeps progress in memory and would overwrite the change.

  python3 tools/phone-save.py backup FILE    save the current save to FILE
  python3 tools/phone-save.py unlock         unlock every level (main, Spin, Comet); stars and records stay
  python3 tools/phone-save.py restore FILE   put FILE back as the save
"""
import asyncio, json, os, subprocess, sys, time, urllib.request
import websockets

ADB = os.environ.get('ADB', os.path.expanduser('~/Android/Sdk/platform-tools/adb'))
SERIAL = os.environ.get('ANDROID_SERIAL', 'QV72018Z3F')
PKG = 'app.stars.game'
PORT = 9333
KEY = 'stars-progress-v1'


def adb(*args, check=True):
    return subprocess.run([ADB, '-s', SERIAL, *args], capture_output=True, text=True, check=check).stdout.strip()


def page_ws():
    adb('shell', 'monkey', '-p', PKG, '-c', 'android.intent.category.LAUNCHER', '1')
    pid = ''
    for _ in range(20):
        # pidof exits with 1 while the process does not exist yet (e.g. the first start after an install)
        pid = adb('shell', 'pidof', PKG, check=False)
        if pid:
            break
        time.sleep(0.5)
    if not pid:
        sys.exit('the app did not start')
    adb('forward', f'tcp:{PORT}', f'localabstract:webview_devtools_remote_{pid}')
    # the WebView opens its DevTools socket and page a moment after start, longer after an install
    for _ in range(30):
        try:
            pages = json.load(urllib.request.urlopen(f'http://localhost:{PORT}/json', timeout=2))
            # before the game loads the page is about:blank, which has no localStorage
            page = next((p for p in pages if p.get('type') == 'page' and p.get('url', '').startswith('http')), None)
            if page:
                return page['webSocketDebuggerUrl']
        except OSError:
            pass
        time.sleep(0.5)
    sys.exit('the game page did not open in WebView DevTools')


async def evaluate(url, js):
    async with websockets.connect(url, max_size=None) as ws:
        await ws.send(json.dumps({'id': 1, 'method': 'Runtime.evaluate', 'params': {'expression': js, 'returnByValue': True}}))
        while True:
            msg = json.loads(await ws.recv())
            if msg.get('id') == 1:
                res = msg['result']
                if 'exceptionDetails' in res:
                    sys.exit(f'error in the page: {res["exceptionDetails"]}')
                return res['result'].get('value')


UNLOCK = """(() => {
  const L = window.StarsLogic;
  const p = JSON.parse(localStorage.getItem('%s') || '{}');
  const map = (m) => ({ stars: {}, best: {}, carry: {}, ...(m || {}) });
  p.unlocked = L.LEVEL_COUNT;
  p.stars = p.stars || {}; p.best = p.best || {}; p.carry = p.carry || {};
  if (p.sound === undefined) p.sound = true;
  p.spinLevels = { ...map(p.spinLevels), unlocked: L.SPIN_LEVEL_COUNT };
  p.cometLevels = { ...map(p.cometLevels), unlocked: L.COMET_LEVEL_COUNT };
  localStorage.setItem('%s', JSON.stringify(p));
  setTimeout(() => location.reload(), 100);
  return JSON.stringify({ main: p.unlocked, spin: p.spinLevels.unlocked, comet: p.cometLevels.unlocked });
})()""" % (KEY, KEY)


def main():
    if len(sys.argv) < 2 or sys.argv[1] not in ('backup', 'unlock', 'restore'):
        sys.exit(__doc__)
    cmd = sys.argv[1]
    url = page_ws()
    try:
        if cmd == 'backup':
            save = asyncio.run(evaluate(url, f"localStorage.getItem('{KEY}')"))
            if not save:
                sys.exit('no save on the phone')
            with open(sys.argv[2], 'w') as f:
                f.write(save)
            print(f'saved to {sys.argv[2]}')
        elif cmd == 'unlock':
            print(asyncio.run(evaluate(url, UNLOCK)))
        else:
            with open(sys.argv[2]) as f:
                save = json.load(f)  # must parse
            js = f"localStorage.setItem('{KEY}', {json.dumps(json.dumps(save))}); setTimeout(() => location.reload(), 100); 'ok'"
            print(asyncio.run(evaluate(url, js)))
    finally:
        adb('forward', '--remove', f'tcp:{PORT}')


if __name__ == '__main__':
    main()
