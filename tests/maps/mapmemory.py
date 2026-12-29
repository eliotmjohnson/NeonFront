"""Changing maps hands the old map's memory on the graphics chip back: three rounds through all maps, and no map may need more shapes or pictures in round 3 than in round 2. Also: Play again builds nothing. --plant must fail."""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); import _paths  # noqa: E401,E402  (tests/_paths.py: the tests find each other in every folder)
import asyncio, os, sys
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from clips import page_html  # noqa: E402
from _harness import PAGE, PORT, serve, ready, CHROME_ARGS  # noqa: E402
from _maps import MAPS  # noqa: E402
from playwright.async_api import async_playwright  # noqa: E402
HOOK = r'''
const LIVE = new Set(); for (const C of [THREE.BufferGeometry, THREE.Texture]) { const add = C.prototype.addEventListener; C.prototype.addEventListener = function (t, f) { if (t === 'dispose' && !LIVE.has(this)) { LIVE.add(this); add.call(this, 'dispose', () => LIVE.delete(this)); } add.call(this, t, f); }; }
window.__sw = (id, plant) => { const keep = THREE.BufferGeometry.prototype.dispose; if (plant) THREE.BufferGeometry.prototype.dispose = () => {}; settings.mode = '%s'; switchMap(id); THREE.BufferGeometry.prototype.dispose = keep; for (const _ of warmUp()); game.reset(); for (const id in MODES) MODES[id].visuals(gameTime); composer.render(); const m = renderer.info.memory; return [m.geometries, m.textures]; };
window.__mark = () => { window.__old = new Set(LIVE); };
window.__left = () => { const used = new Set(), mats = new Set(); scene.traverse(o => { if (o.geometry) used.add(o.geometry); for (const m of [o.material].flat()) if (m) mats.add(m); }); for (const m of mats) for (const k in m) if (m[k]?.isTexture) used.add(m[k]); const n = {}; for (const x of LIVE) if (!__old.has(x) && !used.has(x)) { const k = x.isTexture ? `picture ${x.constructor.name} ${x.name} ${x.image?.width}x${x.image?.height}` : `shape ${x.type} ${x.attributes.position?.count}`; n[k] = (n[k] || 0) + 1; } return Object.entries(n).sort((a, b) => b[1] - a[1]).slice(0, 25).map(([k, c]) => c + ' x ' + k); };
window.__again = () => { const m = renderer.info.memory, a = [m.geometries, m.textures], root = [...world.mapRoot.children]; game.reset(); composer.render(); return root.length === world.mapRoot.children.length && root.every((o, i) => o === world.mapRoot.children[i]) && m.geometries <= a[0] + 2 && m.textures <= a[1] + 2; };
'''
MODE = next((k for k in ('demo', 'breach', 'sing', 'gun') if k in sys.argv), 'tdm')   # demo: also the machines of Demolition; breach: drone, gates and cores
HOOK = HOOK.replace('%s', MODE)
async def main():
    open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), PAGE), 'w').write(page_html(HOOK)); srv = serve(); err, seen, plant = [], [], 'true' if '--plant' in sys.argv else 'false'
    async with async_playwright() as p:
        b = await p.chromium.launch(channel='chrome', headless=True, args=CHROME_ARGS); pg = await b.new_page(viewport={'width': 640, 'height': 360}); pg.on('pageerror', lambda e: err.append(str(e)))
        await pg.goto(f'http://localhost:{PORT}/{PAGE}#map={MAPS[-1]}&mode={MODE}'); await ready(pg); await pg.evaluate("document.getElementById('play').click()")
        for r in range(3):
            seen.append({m: await pg.evaluate(f"__sw('{m}', {plant})") for m in MAPS})
            if r == 1: await pg.evaluate('__mark()')
        left = await pg.evaluate('__left()'); again = await pg.evaluate('__again()'); await b.close()
    srv.terminate(); bad = bool(err) or not again
    for m in MAPS:
        a, z = seen[1][m], seen[2][m]; ok = z[0] <= a[0] + 2 and z[1] <= a[1]; bad |= not ok; print(f"{'PASS' if ok else 'FAIL'} {m}: shapes {seen[0][m][0]} -> {a[0]} -> {z[0]}, pictures {seen[0][m][1]} -> {a[1]} -> {z[1]}")
    print(f"{'PASS' if again else 'FAIL'} Play again builds nothing"); [print('FAIL page error', e) for e in err]
    if bad: print('left behind in round 3:', *left, sep='\n    ')
    print('MAP MEMORY: ' + ('FAILED' if bad else 'ALL PASS')); return bad
sys.exit(asyncio.run(main()))
