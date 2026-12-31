"""Flicker from where you really stand: walking-height views all over a map, the camera moved a tenth of a pixel per picture; a pixel that jumps back and forth flickers. Rain, dust and all movement stand still.
    .venv/bin/python tests/maps/edgeflicker.py undercity [--spots 60]     -> the worst views in tests/out/edge_<map>.jpg (as seen | flicker in white) and what is there"""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); import _paths  # noqa: E401,E402  (tests/_paths.py: the tests find each other in every folder)
import argparse, asyncio, base64, io, os, sys
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from clips import page_html, ROOT
from _harness import PAGE, PORT, OUT, serve, ready, CHROME_ARGS
from PIL import Image
from playwright.async_api import async_playwright
HOOK = r'''
window.__edge = (n, part, parts) => {
  settings.quality = 'high'; applyQuality(); perf.scale = 1; game.setup(); game.state = 'x'; game.phase = 'live'; intro.hide(); vmPass.enabled = false; for (const e of ENTITIES) if (e.model) e.model.group.visible = false; if (typeof DUST !== 'undefined' && DUST.mesh) DUST.mesh.visible = false; for (const k in GRADES) GRADES[k].grain = 0; finalPass.grade = null;
  for (const k of ['menu', 'hud', 'spec', 'loading']) { const el = $(k); if (el) el.style.display = 'none'; } const cells = []; for (let y = 0; y < MAP.h; y++) for (let x = 0; x < MAP.w; x++) if (MAP.walkable(x, y)) cells.push([x, y]);
  const rnd = seeded(21), gl = renderer.getContext(), W = renderer.domElement.width, H = renderer.domElement.height, out = []; let all = 0;
  for (let k = 0; k < n; k++) { const [x, y] = cells[Math.floor(rnd() * cells.length)], p = gridToWorld(x + 0.5, y + 0.5); p.y = MAP.floorAt(p.x, p.z) + 1.65; let yaw = 0, bt = 0; for (let i = 0; i < 8; i++) { const w = rnd() * 6.283, t = Math.min(40, rayWorld(p, dirFrom(w, 0), 40)); if (t > bt) { bt = t; yaw = w; } } if (k % parts !== part) continue;
    camera.fov = 60; camera.updateProjectionMatrix(); const F = []; for (let f = 0; f < 7; f++) { camera.position.copy(p); camera.rotation.set(-0.03 + f * 0.00009, yaw + f * 0.00013, 0); camera.updateMatrixWorld(true); updateSpace(0); composer.render(); const a = new Uint8Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, a); F.push(a); }
    const L = (a, i) => a[i] * 0.3 + a[i + 1] * 0.59 + a[i + 2] * 0.11, hot = []; for (let i = 0; i < F[0].length; i += 4) { let turns = 0, big = 0, was = 0; for (let f = 1; f < 7; f++) { const d = L(F[f], i) - L(F[f - 1], i); if (Math.abs(d) > 14) { if (was && Math.sign(d) !== was) turns++; was = Math.sign(d); big = Math.max(big, Math.abs(d)); } } if (turns >= 2) hot.push(i / 4); }
    all += hot.length; const cnt = new Map(), rc = new THREE.Raycaster(); for (const h of hot.slice(0, 4000)) { const c = (Math.floor(h % W / 24)) + ',' + Math.floor(h / W / 24); cnt.set(c, (cnt.get(c) || 0) + 1); }
    const worst = [...cnt].sort((a, b) => b[1] - a[1]).slice(0, 2).map(([c, q]) => { const [cx, cy] = c.split(',').map(Number); rc.setFromCamera({ x: (cx * 24 + 12) / W * 2 - 1, y: (cy * 24 + 12) / H * 2 - 1 }, camera); const t = rayWorld(rc.ray.origin, rc.ray.direction, 80), e = rc.ray.origin.clone().addScaledVector(rc.ray.direction, Math.min(t, 80)); return q + 'px at ' + e.toArray().map(v => v.toFixed(1)).join('/') + ' (' + t.toFixed(0) + ' m)'; });
    out.push({ n: hot.length, worst, at: p.toArray().map(v => +v.toFixed(1)), yaw: +yaw.toFixed(2), hot: hot.slice(0, 6000), pic: null }); if (hot.length > 25) { composer.render(); out.at(-1).pic = renderer.domElement.toDataURL('image/jpeg', 0.85); } }
  out.sort((a, b) => b.n - a.n); return { all, W, H, list: out.slice(0, 5).map((o, i) => o) }; };
'''
async def main():
    ap = argparse.ArgumentParser(); ap.add_argument('map', nargs='?', default='undercity'); ap.add_argument('--spots', type=int, default=60); ap.add_argument('--tag', default=''); a = ap.parse_args(); open(f'{ROOT}/tests/{PAGE}', 'w').write(page_html(HOOK)); srv = serve(); N = 3
    async with async_playwright() as p:
        b = await p.chromium.launch(channel='chrome', headless=True, args=CHROME_ARGS)
        async def one(i):
            pg = await b.new_page(viewport={'width': 1200, 'height': 750}, device_scale_factor=1.5); pg.on('pageerror', lambda e: print('ERROR', e)); await pg.goto(f'http://localhost:{PORT}/{PAGE}#map={a.map}'); await ready(pg); r = await pg.evaluate(f'__edge({a.spots}, {i}, {N})'); await pg.close(); return r
        R = await asyncio.gather(*(one(i) for i in range(N))); await b.close()
    L = sorted((o for r in R for o in r['list']), key=lambda o: -o['n']); W, H = R[0]['W'], R[0]['H']; print(a.map, 'flickering pixels per view:', round(sum(r['all'] for r in R) / a.spots, 1)); rows = [o for o in L if o['pic']][:4]
    S = Image.new('RGB', (2 * 900, 563 * max(1, len(rows))))
    for k, o in enumerate(rows):
        im = Image.open(io.BytesIO(base64.b64decode(o['pic'].split(',')[1]))).convert('RGB'); m = im.point(lambda v: v // 3); px = m.load()
        for h in o['hot']:
            x, y = h % W, H - 1 - h // W
            for dx in (-1, 0, 1):
                for dy in (-1, 0, 1):
                    if 0 <= x + dx < W and 0 <= y + dy < H: px[x + dx, y + dy] = (255, 255, 255)
        S.paste(im.resize((900, 563)), (0, k * 563)); S.paste(m.resize((900, 563)), (900, k * 563)); 
    S.save(f'{OUT}/edge_{a.map}{a.tag}.jpg', quality=88)
    for o in L[:8]: print('  ', o['n'], o['at'], o['yaw'], o['worst'])
    srv.terminate()
asyncio.run(main())
