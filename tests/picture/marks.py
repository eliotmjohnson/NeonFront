"""Bullet holes and burns, on every map: they show on the surface you see, never on a soldier or over the void, the pool keeps its size, and nothing is left after a match or a map change.
Plants its own faults: the same pixels must NOT change when the mark is missing."""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); import _paths  # noqa: E401,E402  (tests/_paths.py: the tests find each other in every folder)
import asyncio, os, sys
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from clips import page_html, ROOT
from _harness import PAGE, PORT, serve, ready, CHROME_ARGS
from _maps import MAPS, few
from playwright.async_api import async_playwright
HOOK = r'''
window.__marks = (deep) => { Object.assign(GRADES[MAP_ID] || GRADES.skydock, { exposure: 1.2, contrast: 1, sat: 1, shadow: [1, 1, 1], light: [1, 1, 1] }); finalPass.grade = null;   /* where marks land, whatever a map's colours: a dark, contrasty map hides them from this check */ if (deep) MARKS.u.uDeep.value.set(...deep);
  const R = {}, rnd = seeded(3), gl = renderer.getContext(); settings.quality = 'high'; applyQuality(); game.setup(); game.state = 'x'; game.phase = 'live'; intro.hide(); vmPass.enabled = false; for (const e of ENTITIES) if (e.model) e.model.group.visible = false; if (DUST.mesh) DUST.mesh.visible = false; for (const k in GRADES) GRADES[k].grain = 0; finalPass.grade = null; bloom.enabled = false;
  const mid = () => { const W = 100, a = new Uint8Array(4 * W * W), c = renderer.domElement; tickMarks(); composer.render(); gl.readPixels((c.width - W) >> 1, (c.height - W) >> 1, W, W, gl.RGBA, gl.UNSIGNED_BYTE, a); return a; };
  const diff = (a, b) => { let n = 0; for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 9) n++; return n; }, bright = a => a.reduce((s, v, i) => s + (i % 4 < 3 ? v : 0), 0) / a.length * 4 / 3;
  const look = (from, to) => { camera.position.copy(from); camera.lookAt(to); camera.fov = 40; camera.updateProjectionMatrix(); camera.updateMatrixWorld(true); };
  const foe = ENTITIES.find(e => e.model && !e.isPlayer); let tried = 0, shown = 0, dim = 0, blank = 0, onMan = 0, men = 0;
  for (let i = 0; i < 4000 && tried < 60; i++) {
    const [cx, cy] = [Math.floor(rnd() * MAP.w), Math.floor(rnd() * MAP.h)]; if (!MAP.walkable(cx, cy)) continue; const o = gridToWorld(cx + 0.5, cy + 0.5); o.y = MAP.floorAt(o.x, o.z) + 1.6; const d = dirFrom(rnd() * 6.283, -0.5 * rnd()), t = rayWorld(o, d, 14); if (t === Infinity || t < 2.2) continue;
    const at = o.clone().addScaledVector(d, t), n = hitNormal(o, d, t); if (-n.dot(d) < 0.5) continue; tried++; clearMarks(); look(o, at); const a0 = mid(); if (diff(a0, mid()) > 3) blank++; if (bright(a0) < 6) { dim++; continue; }
    if (BLOCKS.some(b => b.kind === 'W' && at.x > b.minx - 0.05 && at.x < b.maxx + 0.05 && at.z > b.minz - 0.05 && at.z < b.maxz + 0.05)) { R.glass = (R.glass || 0) + 1; tried--; continue; }   /* a window: nothing to mark */
    gameTime += 0.1; addMark(at, n, 0.16, 0, 0); const a1 = mid(); if (diff(a0, a1) > 12) shown++; else (R.miss ||= []).push([+at.x.toFixed(1), +at.y.toFixed(1), +at.z.toFixed(1), Math.round(bright(a0))]);
    if (t > 2.6 && men < 20) { /* a soldier in between: his pixels may not change */ men++; const g = foe.model.group; g.position.copy(o).addScaledVector(d, t * 0.5); g.position.y -= 1.0; g.visible = true; g.updateMatrixWorld(true); const w1 = mid(); clearMarks(); const w0 = mid(); let q = 0; for (let k = 0; k < w0.length; k += 4) { const man = Math.abs(w0[k] - a0[k]) + Math.abs(w0[k + 1] - a0[k + 1]) + Math.abs(w0[k + 2] - a0[k + 2]) > 24; if (man && Math.abs(w1[k] - w0[k]) + Math.abs(w1[k + 1] - w0[k + 1]) + Math.abs(w1[k + 2] - w0[k + 2]) > 9) q++; } if (q > 25) onMan++; (R.q ||= []).push(q); g.visible = false; }
  }
  Object.assign(R, { tried, dim, shown, blank, men, onMan }); clearMarks();
  let hole = null; for (let y = 0; y < MAP.h && !hole; y++) for (let x = 0; x < MAP.w; x++) { const p = gridToWorld(x + 0.5, y + 0.5); if (!MAP.floorUnder(p.x, p.z) && rayWorld(V3(p.x, 0.5, p.z), V3(0, -1, 0), 4) === Infinity) { hole = p; break; } }
  if (hole) { explosionFx(V3(hole.x, 0.5, hole.z), HOT, 1); R.voidBurn = MARKS.seq[1]; } const kids = scene.children.length; look(V3(0, 2, 0), V3(5, 1, 0));
  for (let i = 0; i < 1500; i++) addMark(V3(rnd() * 9, 1, 0), V3(0, 0, 1), 0.06); for (let i = 0; i < 40; i++) explosionFx(V3(3, 0.5, 3), HOT, 1); updateFx(0.016); mid(); R.grew = scene.children.length - kids; R.pool = MARKS.buf.array.length / 12 === MARKS.holes + MARKS.burns;
  toMenu(); updateFx(0.016); R.left = MARKS.seq[0] + MARKS.seq[1] + (BLAST.live ? 1 : 0) + MARKS.buf.array.reduce((a, b) => a + Math.abs(b), 0); addMark(V3(0, 1, 0), V3(0, 1, 0), 0.1); game.reset(); R.reset = MARKS.seq[0]; return R; };
'''
async def main():
    open(f'{ROOT}/tests/{PAGE}', 'w').write(page_html(HOOK)); srv = serve(); bad = []
    async with async_playwright() as p:
        b = await p.chromium.launch(channel='chrome', headless=True, args=CHROME_ARGS)
        async def one(m):
            pg = await b.new_page(viewport={'width': 640, 'height': 400}); errs = []; pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda c: errs.append(c.text[:300]) if c.type == 'error' and 'Failed to load' not in c.text else None)
            await pg.goto(f'http://localhost:{PORT}/{PAGE}#map={m}'); await ready(pg); r = await pg.evaluate('__marks()'); await pg.close()
            seen = r['tried'] - r['dim']; ok = r['tried'] == 60 and seen >= 30 and r['shown'] >= seen * 0.9 and not r['blank'] and not r['onMan'] and not r.get('voidBurn') and not r['grew'] and r['pool'] and not r['left'] and not r['reset'] and not errs
            print('PASS' if ok else 'FAIL', m, r, *errs[:3], flush=True); ok or bad.append(m)
        await few([one(m) for m in MAPS], int(os.environ.get("NF_PAGES") or 4)); await b.close()
    srv.terminate(); print('MARKS:', 'ALL PASS' if not bad else 'FAILED', *bad); sys.exit(bool(bad))
asyncio.run(main())
