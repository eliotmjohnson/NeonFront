"""Eden's leaves on a phone: what High (`medium`) and Low draw and keep in memory, and pictures to look at (tests/out/phoneleaves_<view>_<quality>.png).
Usage: tests/maps/phoneleaves.py [--few 0.4: another share of the leaves] [--tag name] [--flat: High as it was, with the flat pictures; numbers and pictures only]. Compare numbers with each other: a computer can't time a phone.
Checks: Low makes no real leaves and keeps its flat pictures; High shows real ones and no flat ones; Low -> High -> Low ends where it began; no grass pops in on High. --plant (leaves on Low) and --plantgrass (blades that grow) must fail."""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); import _paths  # noqa: E401,E402  (tests/_paths.py: the tests find each other in every folder)
import asyncio
from clips import page_html, ROOT  # noqa: E402
from _harness import PAGE, PORT, serve, ready, CHROME_ARGS  # noqa: E402
from playwright.async_api import async_playwright  # noqa: E402
VIEWS = {'lane': (-36, 22, 0, 2), 'crown': (14, 24, 0, 24), 'hedge': (18, 6, 22, 1.5), 'far': (0, 38, 0, 9)}   # stand at x, z; look at the maple's axis (0, height, 0) or, hedge, along x
HOOK = r'''
window.__q = q => { settings.quality = q; perf.ceiling = perf.scale = 1; applyQuality(); vmPass.enabled = false; };
window.__look = (x, z, name, h) => { game.state = 'play'; intro.hide(); document.querySelectorAll('body > *:not(canvas)').forEach(e => { if (!e.contains(renderer.domElement)) e.style.display = 'none'; });
  const y = MAP.floorAt(x, z) + 1.65; camera.position.set(x, y, z); if (name === 'hedge') camera.lookAt(x + 10, y + 0.4, z + 4); else camera.lookAt(0, h, 0); camera.updateMatrixWorld(); themeNow().update(0.001); cullProps(); renderer.info.autoReset = false; renderer.info.reset(); composer.render(); composer.render(); renderer.info.reset(); composer.render(); const r = renderer.info.render; return { calls: r.calls, tris: r.triangles, leaves: __set().drawn }; };
/* Grass held back because it is far off must be invisible: the picture with every blade of every tuft has to be the same, or it pops in as you walk. */
window.__grass = (x, z, h) => { const gl = renderer.getContext(), y = MAP.floorAt(x, z) + 1.65, T = new THREE.WebGLRenderTarget(951, 669, { samples: 4 }); camera.position.set(x, y, z); camera.lookAt(0, h, 0); camera.updateMatrixWorld(); themeNow().update(0); const G = ED.list.plants.filter(p => p.far === 1);
  const shot = () => { const b = new Uint8Array(951 * 669 * 4); renderer.setRenderTarget(T); renderer.render(scene, camera); renderer.readRenderTargetPixels(T, 0, 0, 951, 669, b); renderer.setRenderTarget(null); return b; }, diff = (a, b) => { let n = 0; for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 24) n++; return n; };
  const a = shot(), same = diff(a, shot()); for (const p of G) { p.o.count = Math.ceil(p.n * 0.6); p.o.geometry = p.near.few ? p.near : p.o.geometry; } const full = diff(a, shot()); for (const p of G) p.o.visible = false; const none = diff(a, shot()); for (const p of G) p.o.visible = true; const m = edMat('grass'), grows = 'ED_GROW' in m.defines; m.defines.ED_GROW = ''; m.needsUpdate = true; const grown = diff(a, shot()); if (!grows) delete m.defines.ED_GROW; m.needsUpdate = true; const back = diff(a, shot()); T.dispose(); return { same, full, none, grown, back }; };
window.__set = () => { const L = ED.list.leaves, all = L.flatMap(l => [l, ...(l.parts || [])]).filter(l => l.o), bufs = new Set(all.flatMap(l => Object.values(l.geo[0].attributes)).map(a => (a.data || a).array)); let mb = 0; for (const b of bufs) mb += b.byteLength; return { groups: L.length, made: L.filter(l => l.o).length, flat: L.filter(l => l.card?.visible).length, cards: L.filter(l => l.card).length, drawn: all.filter(l => l.o.visible).reduce((s, l) => s + l.o.geometry.instanceCount, 0), mb: +(mb / 1048576).toFixed(2) }; };
'''


async def main():
    arg = lambda k, d: sys.argv[sys.argv.index(k) + 1] if k in sys.argv else d
    few, tag, html, bad = arg('--few', None), arg('--tag', ''), page_html(HOOK), 0
    if few: assert html.count('{ few: 0.3,') == 1; html = html.replace('{ few: 0.3,', '{ few: %s,' % few)
    flat = '--flat' in sys.argv
    if flat: html = html.replace('settings.quality = q; perf', 'ED.flat = true; settings.quality = q; perf')
    if '--plantgrass' in sys.argv: assert html.count('#ifdef ED_GROW') == 1; html = html.replace('#ifdef ED_GROW', '#if 1')
    if '--plant' in sys.argv: html = html.replace('if (!PHONE) edLeafMake(l); }', 'edLeafMake(l); }')
    open(f'{ROOT}/tests/{PAGE}', 'w').write(html); srv = serve()

    def check(ok, what):
        nonlocal bad; bad += not ok; print('PASS' if ok else 'FAIL', what, flush=True)
    async with async_playwright() as p:
        b = await p.chromium.launch(channel='chrome', headless=True, args=CHROME_ARGS); c = await b.new_context(viewport={'width': 951, 'height': 669}, device_scale_factor=1, is_mobile=True, has_touch=True)
        await c.add_init_script("if (!localStorage.getItem('neonfront.settings')) localStorage.setItem('neonfront.settings', JSON.stringify({ quality: 'low' }))")
        pg = await c.new_page(); pg.set_default_timeout(300000); pg.on('pageerror', lambda e: check(False, f'page error {e}')); await pg.goto(f'http://localhost:{PORT}/{PAGE}#map=eden&mode=tdm'); await ready(pg); first = None
        for q in (('medium',) if flat else ('low', 'medium', 'low')):
            ms = await pg.evaluate("q => { const t = performance.now(); __q(q); return performance.now() - t; }", q); out = {}
            for v, (x, z, a, h) in VIEWS.items():
                out[v] = await pg.evaluate('([x, z, v, h]) => __look(x, z, v, h)', [x, z, v, h])
                if first is None or q == 'medium': await pg.screenshot(path=f'phoneleaves_{v}_{q}{tag}.png')
            s = await pg.evaluate('__set()'); print(f'{q}: switching took {ms:.0f} ms, {s}'); [print(f"   {v}: {o['tris'] / 1000:.0f}k triangles, {o['calls']} draw calls, {o['leaves']} leaves") for v, o in out.items()]
            if flat: continue
            if q == 'medium':
                g = [await pg.evaluate('([x, z, h]) => __grass(x, z, h)', [x, z, 1]) for x, z in ((-36, 22), (0, 38), (30, 0))]; check(all(o['same'] == 0 and o['full'] <= 5 and o['none'] > 300 and o['grown'] > 20 and o['back'] == 0 for o in g), f'High: grass neither pops in nor grows out of the ground as you come closer {g}')   # grown: how much the picture changes if blades did grow (0: they already do)
            if q == 'medium': check(s['made'] == s['groups'] and not s['flat'] and s['drawn'] > 0, 'High draws real leaves, no flat ones')
            else: check(s['flat'] == s['cards'] and s['drawn'] == 0 and (first is not None or s['made'] == 0), 'Low keeps the flat pictures' + ('' if first else ' and makes no real leaves'))
            if q == 'low' and first: check(first == out, 'back on Low it draws exactly what it drew before')
            first = first or out
        await b.close()
    srv.terminate(); print('PHONE LEAVES: ' + ('ALL PASS' if not bad else f'{bad} FAILED')); return bad
sys.exit(asyncio.run(main()))
