"""Openings that look like a way through but are too narrow for a body (Eliot, 2026-12-24, Asteroid). On a 10 cm grid: where a thin line of sight fits between solid things but a soldier
doesn't, and the narrow bit joins two places you can stand. Usage: tests/maps/slits.py [maps] [--save] (pictures: tests/out/slit_*.jpg)."""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); import _paths  # noqa: E401,E402  (tests/_paths.py: the tests find each other in every folder)
import asyncio, base64, os, sys
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from clips import page_html, ROOT
from _harness import PAGE, PORT, serve, ready, CHROME_ARGS, OUT
from _maps import MAPS
from playwright.async_api import async_playwright
HOOK = r"""
window.__slits = () => { if (!game.roster.length) game.setup(); const G = 0.1, R = 0.36, W = Math.round(MAP.w * CELL / G), H = Math.round(MAP.h * CELL / G), X0 = -MAP.w * CELL / 2, Z0 = -MAP.h * CELL / 2, F = new Uint8Array(W * H), B = new Uint8Array(W * H);
  const hits = (x, z, r, f) => { for (const b of blocksNear(x, z)) { if (b.maxy < f + 1.3 || b.miny > f + 1.8 || x + r <= b.minx || x - r >= b.maxx || z + r <= b.minz || z - r >= b.maxz) continue; if (b.cut && cutClear(b, x, z, r)) continue; return true; } return false; };
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const x = X0 + (i + 0.5) * G, z = Z0 + (j + 0.5) * G; if (!MAP.floorUnder(x, z)) continue; const f = MAP.floorAt(x, z); if (hits(x, z, 0.02, f)) continue; F[j * W + i] = 1; if (!hits(x, z, R, f)) B[j * W + i] = 1; }
  /* cov: spots some body standing next to it covers */
  const cov = new Uint8Array(W * H), k = Math.ceil(R / G) + 1, O = []; for (let a = -k; a <= k; a++) for (let b = -k; b <= k; b++) if (Math.hypot(a, b) * G <= R + 0.07) O.push([a, b]);
  for (let j = k; j < H - k; j++) for (let i = k; i < W - k; i++) if (B[j * W + i]) for (const [a, b] of O) cov[(j + b) * W + i + a] = 1;
  const seen = new Uint8Array(W * H), out = [];
  for (let s = 0; s < W * H; s++) { if (!F[s] || cov[s] || seen[s]) continue; const Q = [s], C = []; seen[s] = 1; while (Q.length) { const c = Q.pop(); C.push(c); for (const d of [1, -1, W, -W]) { const n = c + d; if (n >= 0 && n < W * H && F[n] && !cov[n] && !seen[n]) { seen[n] = 1; Q.push(n); } } }
    if (C.length < 3) continue; const inC = new Set(C), edge = new Set(); for (const c of C) for (const d of [1, -1, W, -W, W + 1, W - 1, -W + 1, -W - 1]) { const n = c + d; if (F[n] && cov[n] && !inC.has(n)) edge.add(n); }
    /* the open places it touches: separate stretches of edge */
    const parts = []; const left = new Set(edge); while (left.size) { const a = left.values().next().value, q = [a], p = []; left.delete(a); while (q.length) { const c = q.pop(); p.push(c); for (let u = -2; u <= 2; u++) for (let v = -2; v <= 2; v++) { const n = c + u * W + v; if (left.has(n)) { left.delete(n); q.push(n); } } } parts.push(p); }
    if (parts.length < 2) continue; const mid = p => { let x = 0, z = 0; for (const c of p) { x += c % W; z += Math.floor(c / W); } return [X0 + (x / p.length + 0.5) * G, Z0 + (z / p.length + 0.5) * G]; }, a = mid(parts[0]), b = mid(parts[1]), m = mid(C);
    /* width: narrowest free line across, at the middle */
    let w = 9; for (const c of C) { const x = X0 + (c % W + 0.5) * G, z = Z0 + (Math.floor(c / W) + 0.5) * G, f = MAP.floorAt(x, z); for (let t = 0; t < 12; t++) { const u = t * Math.PI / 12, go = s => { let d = 0; while (d < 1 && !hits(x + Math.cos(u) * s * d, z + Math.sin(u) * s * d, 0.005, f)) d += 0.03; return d; }; w = Math.min(w, go(1) + go(-1)); } }
    out.push({ at: m.map(v => +v.toFixed(2)), cell: MAP.cellOf(V3(m[0], 0, m[1])).join(), width: +w.toFixed(2), len: +Math.hypot(a[0] - b[0], a[1] - b[1]).toFixed(2), a, b }); }
  window.__L = out.filter(o => o.width > 0.1).sort((p, q) => q.width - p.width); return window.__L; };
window.__shot = i => { const o = __L[i]; if (!o) return null; game.state = 'play'; game.phase = 'live'; intro.hide(); vmPass.enabled = false; ENTITIES.forEach(e => { if (e.model) e.model.group.visible = false; }); const l = Math.hypot(o.a[0] - o.b[0], o.a[1] - o.b[1]) || 1, d = [(o.a[0] - o.b[0]) / l, (o.a[1] - o.b[1]) / l], f = MAP.floorAt(o.a[0], o.a[1]) || 0;
  camera.position.set(o.at[0] + d[0] * 3, f + 1.65, o.at[1] + d[1] * 3); camera.lookAt(o.at[0], f + 1.3, o.at[1]); camera.fov = 60; camera.updateProjectionMatrix(); camera.updateMatrixWorld(true); composer.render(); return renderer.domElement.toDataURL('image/jpeg', 0.85); };
"""
async def main():
    a = [x for x in sys.argv[1:] if not x.startswith('--')] or MAPS; open(f'{ROOT}/tests/{PAGE}', 'w').write(page_html(HOOK)); srv = serve(); bad = 0; sem = asyncio.Semaphore(4); os.makedirs(OUT, exist_ok=True)
    async with async_playwright() as p:
        b = await p.chromium.launch(channel='chrome', headless=True, args=CHROME_ARGS)
        async def one(m):
            nonlocal bad
            async with sem:
                pg = await b.new_page(viewport={'width': 640, 'height': 420}); pg.on('pageerror', lambda e: print('ERR', m, e)); await pg.goto(f'http://localhost:{PORT}/{PAGE}#map={m}'); await ready(pg); L = await pg.evaluate('__slits()'); bad += len(L)
                print('PASS' if not L else 'FAIL', f'{m}: {len(L)} openings too narrow to walk through', [(o['cell'], o['at'], o['width']) for o in L][:40])
                if '--save' in sys.argv:
                    for i in range(min(12, len(L))): open(f'{OUT}/slit_{m}_{i:02d}.jpg', 'wb').write(base64.b64decode((await pg.evaluate(f'__shot({i})')).split(',')[1]))
                await pg.close()
        await asyncio.gather(*(one(m) for m in a)); await b.close()
    print('SLITS TEST:', 'ALL PASS' if not bad else f'{bad} FOUND'); srv.terminate()
asyncio.run(main())
