"""The movement recorder (tools/dev.py --record): plays a bit of a real match through the real dev server and checks that the file
says where the player really was, that other sites can't write, that a lost connection loses nothing and that the live build has no recorder.
    .venv/bin/python tests/menus/record.py        (needs the internet: the dev page loads three.js like the game does)
"""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); import _paths  # noqa: E401,E402  (tests/_paths.py: the tests find each other in every folder)
import asyncio, glob, http.server, json, os, sys, tempfile, threading, urllib.error, urllib.request
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path[:0] = [os.path.join(ROOT, 'tools'), os.path.join(ROOT, 'tests')]
import build, dev  # noqa: E402
from _harness import CHROME_ARGS, NO_GRAB  # noqa: E402
from playwright.async_api import async_playwright  # noqa: E402

SPY = '''
window.__truth = []; { const u = game.update; game.update = function (dt) { u.call(this, dt); if (this.live && !this.over && !player.dead) window.__truth.push([gameTime, player.pos.x, player.pos.z, player.slide ? 1 : 0, player.onGround ? 1 : 0]); }; }
window.__go = () => { game.phase = 'countdown'; intro.end(); game.phaseT = COUNT_LEN - 0.2; for (const e of ENTITIES) if (!e.isPlayer) e.nextThink = 1e9; };
window.__state = () => ({ live: game.live, dead: player.dead, state: game.state }); window.__menu = toMenu; window.__ready = 1;'''
bad = []
def ok(c, what): print(('ok    ' if c else 'FAIL  ') + what); c or bad.append(what)


async def main():
    dev.RECORD = True; dev.OUT = tempfile.mkdtemp(); page = dev.game_page
    dev.game_page = lambda: page().replace('window.__none', '').replace("\n}\n</script>", SPY + "\n}\n</script>")
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), dev.Handler); port = srv.server_port; url = f'http://localhost:{port}'
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    ok('RECORDER' not in build.build() and 'recordRow' not in build.build(), 'the normal build has no recorder in it')
    for org in ('https://example.com', None):
        try: urllib.request.urlopen(urllib.request.Request(url + '/record?id=20260101-000000-x-tdm', b'x', {'Origin': org} if org else {})); ok(False, f'refuses to save for {org}')
        except urllib.error.HTTPError as e: ok(e.code == 404, f'refuses to save for {org}')
    ok(not os.listdir(dev.OUT), 'nothing was written by those')
    async with async_playwright() as p:
        br = await p.chromium.launch(channel='chrome', headless=True, args=CHROME_ARGS); pg = await br.new_page(viewport={'width': 900, 'height': 560}); errs = []; await pg.add_init_script(NO_GRAB)
        pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(url + '/#map=skydock&mode=tdm'); await pg.wait_for_function('window.__ready === 1', timeout=60000); await pg.wait_for_timeout(1500)
        await pg.evaluate("document.getElementById('play').click()"); await pg.wait_for_timeout(300); await pg.evaluate('window.__go()')
        await pg.wait_for_function('window.__state().live', timeout=20000)
        K = pg.keyboard
        await K.down('w'); await K.down('Shift'); await pg.wait_for_timeout(900); await K.press('c'); await pg.wait_for_timeout(300); await K.press('Space'); await pg.wait_for_timeout(1200); await K.up('Shift'); await K.up('w')
        await pg.route('**/record*', lambda r: r.abort())   # the server goes away for a while
        for k in 'adadad': await K.down(k); await pg.wait_for_timeout(350); await K.up(k)
        await pg.wait_for_timeout(8500); lost = await pg.evaluate("[...document.querySelectorAll('div')].some(d => d.textContent.startsWith('● NOT SAVING'))")
        ok(lost, 'it says so when it cannot save'); await pg.unroute('**/record*')
        await pg.evaluate('window.__menu()'); await pg.wait_for_timeout(4500); truth = await pg.evaluate('window.__truth'); await br.close()
    srv.shutdown(); files = glob.glob(dev.OUT + '/*.jsonl'); ok(len(files) == 1, f'one file for the match ({[os.path.basename(f) for f in files]})')
    L = [json.loads(x) for x in open(files[0])]; rows = [r for l in L for r in l.get('r', [])]
    ok('h' in L[0] and 'end' in L[-1] and len(L[0]['lobby']) == 12, 'starts with the lobby, ends with the result')
    at = {round(t[0], 3): t for t in truth}; off = max(max(abs(r[1] - at[r[0]][1]), abs(r[3] - at[r[0]][2])) if r[0] in at else 99 for r in rows)
    span = rows[-1][0] - rows[0][0]; hz = len(rows) / span
    ok(off < 0.011, f'positions match the real ones (furthest off {off:.3f} m, {len(rows)} rows)'); ok(28 < hz < 31 and max(b[0] - a[0] for a, b in zip(rows, rows[1:])) < 0.12, f'{hz:.1f} rows a second, no gaps after the lost connection')
    ok(any(r[9] == 3 for r in rows) == any(t[3] for t in truth) == True, 'the slide is in it'); ok(any(not r[10] & 1 for r in rows), 'the jump is in it')
    s = [r[15] for r in rows if r[15]]; ok(sum(1 for a, b in zip(s, s[1:]) if a * b < 0) == 5, 'all five strafe changes are in it')
    print(f'{os.path.getsize(files[0]) / span * 600 / 1e6:.1f} MB for a 10 minute match'); ok(not errs, f'no page errors {errs[:3]}')
    print('record: ALL PASS' if not bad else f'record: {len(bad)} FAIL')

asyncio.run(main())
