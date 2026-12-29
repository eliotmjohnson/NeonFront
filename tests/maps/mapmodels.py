"""Map models: nothing may stand out of its collision block, triangle and draw counts, switching to ultra and back, and pictures.
    .venv/bin/python tests/maps/mapmodels.py [--tag x]     pictures: tests/out/mm_<map>_<view>_<tag>.png
    .venv/bin/python tests/maps/mapmodels.py --cost        frame cost against plain blocks (needs the GPU to itself)
"""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); import _paths  # noqa: E401,E402  (tests/_paths.py: the tests find each other in every folder)
import argparse, asyncio, os, sys
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from clips import page_html  # noqa: E402
from _harness import few, PAGE, PORT, serve, ready, CHROME_ARGS  # noqa: E402
from playwright.async_api import async_playwright  # noqa: E402
HOOK = r'''
QUALITY.ultra ||= { ...QUALITY.high };
window.__view = (cx, cy, yaw, pitch, h) => {
  if (!game.roster.length) game.setup(); game.state = 'play'; game.phase = 'live'; intro.hide(); gameTime += 0.02;
  for (const q of ['menu', 'hud', 'spec']) { const el = $(q); if (el) el.style.display = 'none'; }
  const p = gridToWorld(cx, cy); camera.position.set(p.x, h, p.z); camera.rotation.set(pitch / 57.3, yaw / 57.3, 0); camera.fov = 70; camera.updateProjectionMatrix(); camera.updateMatrixWorld(true);
  vmPass.enabled = false; composer.render(); return BLOCKS.some(b => p.x > b.minx && p.x < b.maxx && p.z > b.minz && p.z < b.maxz && h < b.maxy) ? 'camera inside a block' : '';
};
window.__q = async v => { settings.quality = v; applyQuality(); composer.render(); await new Promise(r => setTimeout(r, 50)); composer.render(); const m = world.mapRoot.children.filter(o => o.userData.model); return { quality: v, fineShown: m.filter(o => o.userData.model === 'fine' && o.visible).length, tris: Math.round(m.filter(o => o.visible && o.userData.model !== 'solid').reduce((n, o) => n + (o.geometry.index || o.geometry.attributes.position).count / 3 * (o.isInstancedMesh ? o.count : 1), 0)), draws: m.filter(o => o.visible).length }; };
window.__ab = (n) => {   /* frame cost against plain blocks, taking turns in one page so other load on the Mac hits both alike */
  const model = world.mapRoot.children.filter(o => o.userData.model), kinds = { '#': MAT.wall, H: MAT.tower, P: MAT.plat, m: MAT.cover, c: MAT.cover }, plain = [];
  for (const k in kinds) { const l = BLOCKS.filter(b => b.kind === k).map(b => [(b.minx + b.maxx) / 2, b.maxy / 2, (b.minz + b.maxz) / 2, b.maxx - b.minx, b.maxy, b.maxz - b.minz]); if (l.length) plain.push(instanced(unitBox, kinds[k], l)); }
  const gl = renderer.getContext(), px = new Uint8Array(4), out = {}, med = a => a.sort((x, y) => x - y)[a.length >> 1]; perf.scale = 1;
  const was = model.map(o => o.visible), show = on => { model.forEach((o, i) => { o.visible = on && was[i]; }); for (const o of plain) o.visible = !on; };
  resize(); const t = [[], []]; for (let i = 0; i < n; i++) { camera.rotation.y += 0.1; for (const k of i % 2 ? [0, 1] : [1, 0]) { show(!!k); composer.render(); const a = performance.now(); for (let j = 0; j < 2; j++) composer.render(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); t[k].push((performance.now() - a) / 2); } }
  show(true); for (const o of plain) { world.mapRoot.remove(o); o.dispose(); } return { blocksMs: +med(t[0]).toFixed(2), modelsMs: +med(t[1]).toFixed(2) };
};
window.__check = () => {   /* every vertex a player could meet: how far outside the nearest solid block is it? */
  const v = V3(), mt = new THREE.Matrix4(); let worst = 0, at = null, bad = 0, n = 0;
  for (const o of world.mapRoot.children) if (o.userData.model && o.userData.model !== 'solid' && !o.userData.roof) { const p = o.geometry.attributes.position;
    for (let k = 0; k < (o.isInstancedMesh ? o.count : 1); k++) { if (o.isInstancedMesh) o.getMatrixAt(k, mt); else mt.identity();
      for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(mt); if (v.y < 0.001 || (v.y > 5.001 && !BLOCKS.some(b => b.kind === 'H' && Math.abs((b.minx + b.maxx) / 2 - v.x) < 1.6 && Math.abs((b.minz + b.maxz) / 2 - v.z) < 1.6)) || v.y > 8.999 || v.y > MAP.ceiling - 0.001) continue; n++;
        let d = Infinity; for (const b of BLOCKS) { if (Math.abs(b.minx - v.x) > 4 || Math.abs(b.minz - v.z) > 4) continue; const x = Math.max(b.minx - v.x, v.x - b.maxx, 0), y = Math.max(v.y - b.maxy, 0), z = Math.max(b.minz - v.z, v.z - b.maxz, 0); let e = Math.max(x, y, z); if (b.cut) for (const q of b.cut) e = Math.max(e, q[0] * v.x + q[1] * v.y + q[2] * v.z - q[3]); d = Math.min(d, e); if (!d) break; }
        if (d > 0.0501) bad++; if (d > worst) { worst = d; at = [v.x, v.y, v.z].map(q => +q.toFixed(2)); } } } }
  return { vertices: n, worstOutCm: +(worst * 100).toFixed(1), at, over5cm: bad };
};
'''
VIEWS = {   # view: grid x, y, yaw, pitch, height (yaw 0 looks north)
    'skydock': {'crates': (4, 4.3, 160, -8, 1.65), 'wall': (9.5, 24.2, -60, 4, 1.65), 'plat': (10.5, 22.8, 60, -4, 1.65), 'tower': (6.5, 23, 145, 12, 1.65), 'above': (14, 34, 0, -32, 26), 'edge': (14.3, 17.4, 25, -22, 1.65)},
    'spire': {'hall': (3.6, 27.5, 5, 3, 1.65), 'window': (2.6, 14, 75, -4, 1.65), 'ceiling': (10.5, 20.5, 10, 28, 1.65), 'door': (4, 9.5, -75, 0, 1.65)},
    'zenith': {'hull': (3, 26, -20, -3, 1.65), 'core': (16, 20.6, 60, 2, 1.65), 'ribs': (6, 23.5, -60, -8, 0.8), 'habitat': (10, 10.5, 40, 0, 1.65)},
}
async def one(br, m, tag, cost=False):
    pg = await br.new_page(viewport={'width': 1440 if cost else 1200, 'height': 900 if cost else 750}, device_scale_factor=2 if cost else 1); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda c: errs.append(c.text) if c.type in ('error', 'warning') and 'Failed to load' not in c.text and 'GPU stall' not in c.text else None)
    await pg.goto(f'http://localhost:{PORT}/{PAGE}#map={m}'); await ready(pg); await pg.evaluate("window.__view(14, 14, 0, 0, 12)")
    log = [await pg.evaluate(f"window.__q('{q}')") for q in ('high', 'ultra', 'low', 'ultra')]; chk = await pg.evaluate('window.__check()')
    if cost:
        for q in ('high', 'ultra', 'low'): await pg.evaluate(f"window.__q('{q}')"); await pg.evaluate("window.__view(14, 24.3, 0, -4, 1.65)"); print('  cost', m, q, await pg.evaluate('window.__ab(60)'))
        await pg.close(); return True
    for n, v in VIEWS[m].items():
        w = await pg.evaluate(f"window.__view({','.join(map(str, v))})"); await pg.locator('#stage canvas').screenshot(path=f'{os.path.dirname(os.path.dirname(os.path.abspath(__file__)))}/out/mm_{m}_{n}_{tag}.png')
        if w: print('  note', m, n, w)
    ok = not errs and not chk['over5cm'] and [bool(l['fineShown']) for l in log] == [False, True, False, True]
    print('PASS' if ok else 'FAIL', m, chk, *log, *errs[:3], sep='\n   '); await pg.close(); return ok
async def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--tag', default='now'); ap.add_argument('--cost', action='store_true'); a = ap.parse_args(); d = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    open(f'{d}/{PAGE}', 'w').write(page_html(HOOK)); srv = serve()
    async with async_playwright() as pw:
        br = await pw.chromium.launch(channel='chrome', headless=True, args=CHROME_ARGS)
        ok = [await one(br, m, a.tag, True) for m in VIEWS] if a.cost else await few(*[one(br, m, a.tag) for m in VIEWS]); await br.close()
    srv.terminate(); print('mapmodels: all checks passed' if all(ok) else 'mapmodels: FAILURES'); sys.exit(not all(ok))
asyncio.run(main())
