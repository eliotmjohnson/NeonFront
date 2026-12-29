"""Colour grades side by side, and whether enemies stay as easy to see.
    .venv/bin/python tests/picture/grades.py            -> tests/out/grades_<map>.jpg (now | subtle | cinematic) and a table
Visibility: 60 places per map, the same view with and without an enemy 8-25 m away; how far the enemy's pixels differ (0-255) in the darkest tenth of places."""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); import _paths  # noqa: E401,E402  (tests/_paths.py: the tests find each other in every folder)
import asyncio, base64, io, json, os, sys
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from clips import page_html, ROOT
from _harness import PAGE, PORT, OUT, serve, ready, CHROME_ARGS
from _maps import MAPS
from PIL import Image, ImageDraw
from playwright.async_api import async_playwright
def opts(m):
    dark = m in ('undercity', 'asteroid', 'dreadnought')
    return {'subtle': dict(contrast=1.06 if dark else 1.10, sat=1.05, shadow=[0.93, 0.95, 1.07], light=[1.03, 1.0, 0.98], ex=1.05),
            'cinematic': dict(contrast=1.13 if dark else 1.24, sat=1.14, shadow=[0.80, 0.90, 1.18], light=[1.07, 1.0, 0.95], ex=1.13, vig=0.2)}
HOOK = r'''
window.__prep = opts => { settings.quality = 'high'; applyQuality(); if (!game.roster.length) game.setup(); game.state = 'x'; game.phase = 'live'; intro.hide(); for (const k of ['menu', 'hud', 'spec']) { const el = $(k); if (el) el.style.display = 'none'; } vmPass.enabled = false; perf.scale = 1;
  const now = { ...(GRADES[MAP_ID] || GRADES.skydock) }; window.__G = { now }; for (const k in opts) { const { ex, ...o } = opts[k]; __G[k] = { ...now, ...o, exposure: now.exposure * ex }; } for (const k in __G) __G[k].grain = 0;
  window.__foes = ENTITIES.filter(e => e.team === 1 && e.model); for (const e of ENTITIES) if (e.model) e.model.group.visible = false; settings.map = MAP_ID; };
window.__grade = k => { GRADES[MAP_ID] = __G[k]; finalPass.grade = null; composer.render(); };
/* a place to stand and one to look at: 8-25 m of clear view with floor under the enemy */
window.__spot = rnd => { for (let i = 0; i < 3000; i++) { const [cx, cy] = [Math.floor(rnd() * MAP.w), Math.floor(rnd() * MAP.h)], [ex, ey] = [Math.floor(rnd() * MAP.w), Math.floor(rnd() * MAP.h)]; if (!MAP.walkable(cx, cy) || !MAP.walkable(ex, ey)) continue;
    const a = gridToWorld(cx + 0.5, cy + 0.5), b = gridToWorld(ex + 0.5, ey + 0.5); a.y = MAP.floorAt(a.x, a.z) + 1.65; b.y = MAP.floorAt(b.x, b.z); const d = Math.hypot(a.x - b.x, a.z - b.z); if (d < 8 || d > 25) continue;
    if (!lineClear(a, V3(b.x, b.y + 1.5, b.z)) || !lineClear(a, V3(b.x, b.y + 0.4, b.z))) continue; return [a, b]; } return null; };
window.__look = ([a, b], off = 0) => { camera.position.copy(a); camera.rotation.set(Math.atan2(b.y + 1 - a.y, Math.hypot(a.x - b.x, a.z - b.z)), yawTo(a, b) + off, 0); camera.fov = 65; camera.updateProjectionMatrix(); camera.updateMatrixWorld(true); };
window.__foe = (i, p, on) => { const m = __foes[i].model; m.group.visible = on; if (p) { m.group.position.copy(p); m.group.rotation.y = i * 1.3; } m.group.updateMatrixWorld(true); };
window.__px = () => { const c = renderer.domElement, g = renderer.getContext(), s = 160, x = c.width / 2 - s | 0, y = c.height / 2 - s | 0, a = new Uint8Array(s * s * 16); g.readPixels(x, y, 2 * s, 2 * s, g.RGBA, g.UNSIGNED_BYTE, a); return a; };
window.__see = n => { const rnd = seeded(12), out = {}; for (const k in __G) out[k] = []; for (let j = 0; j < n; j++) { const s = __spot(rnd); if (!s) break; __look(s); const im = {};
    for (const on of [0, 1]) { __foe(0, s[1], !!on); for (const k in __G) { __grade(k); im[k + on] = __px(); } } __foe(0, null, false);
    /* the enemy's own pixels: where today's picture changes at all */ const A = im.now0, B = im.now1, idx = []; for (let i = 0; i < A.length; i += 4) if (Math.abs(A[i] - B[i]) + Math.abs(A[i + 1] - B[i + 1]) + Math.abs(A[i + 2] - B[i + 2]) > 6) idx.push(i); if (idx.length < 80) continue;
    for (const k in __G) { let t = 0; for (const i of idx) t += (Math.abs(im[k + 0][i] - im[k + 1][i]) + Math.abs(im[k + 0][i + 1] - im[k + 1][i + 1]) + Math.abs(im[k + 0][i + 2] - im[k + 1][i + 2])) / 3; out[k].push(t / idx.length); } }
  const r = {}; for (const k in out) { const a = out[k].sort((x, y) => x - y); r[k] = [a[a.length * 0.1 | 0], a[a.length >> 1]].map(v => +v.toFixed(1)).concat(a.length); } return r; };
window.__scene = v => { const rnd = seeded(v), s = __spot(rnd), y = s[1].clone(); __look(s, 0.12); __foe(0, y, true); const d = dirFrom(camera.rotation.y - 0.35, 0), q = V3(s[0].x + d.x * 7, 0, s[0].z + d.z * 7); q.y = MAP.floorAt(q.x, q.z); const [cx, cy] = [Math.floor(MAP.gx(q.x)), Math.floor(MAP.gy(q.z))]; if (MAP.walkable(cx, cy)) __foe(1, q, true); else __foe(1, null, false); };
window.__shot = k => { __grade(k); return renderer.domElement.toDataURL('image/jpeg', 0.92); };
'''
async def main():
    open(f'{ROOT}/tests/{PAGE}', 'w').write(page_html(HOOK)); srv = serve(); gate = asyncio.Semaphore(4)
    async with async_playwright() as p:
        b = await p.chromium.launch(channel='chrome', headless=True, args=CHROME_ARGS)
        async def one(m):
            async with gate:
                pg = await b.new_page(viewport={'width': 960, 'height': 540}); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
                await pg.goto(f'http://localhost:{PORT}/{PAGE}#map={m}'); await ready(pg); await pg.evaluate(f'__prep({json.dumps(opts(m))})')
                S = None
                for row, v in enumerate((3, 8)):
                    await pg.evaluate(f'__scene({v})')
                    for col, k in enumerate(('now', 'subtle', 'cinematic')):
                        im = Image.open(io.BytesIO(base64.b64decode((await pg.evaluate(f"__shot('{k}')")).split(',')[1]))).convert('RGB').resize((960, 540)); S = S or Image.new('RGB', (2880, 1080)); S.paste(im, (col * 960, row * 540)); ImageDraw.Draw(S).text((col * 960 + 16, row * 540 + 12), f'{m} {k}'.upper(), fill='white', font_size=30)
                await pg.evaluate('__foe(0, null, false); __foe(1, null, false)'); S.save(f'{OUT}/grades_{m}.jpg', quality=90)
                print(f'{m:12} [darkest tenth, middle, places]', await pg.evaluate('__see(60)'), *errs[:3], flush=True); await pg.close()
        await asyncio.gather(*map(one, MAPS)); await b.close()
    srv.terminate()
asyncio.run(main())
