"""Two surfaces in exactly the same place, facing the same way, with different colours or materials: they flicker as you move (Dreadnought's window sills, Eliot, 2026-12-25).
Works on the triangles themselves, so it also finds them inside one merged mesh, which `twinkle.py --overlap` can't. Only places a player could see count.
Usage: tests/maps/coplanar.py [maps] [--plant] [--fine] [--demo: only the machines of Demolition] [--breach: only Breach's drone, gates and cores] (--plant: puts one such pair in first, which must be found)."""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); import _paths  # noqa: E401,E402  (tests/_paths.py: the tests find each other in every folder)
import asyncio, os, sys
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from clips import page_html, ROOT
from _harness import PAGE, PORT, serve, ready, CHROME_ARGS
from _maps import MAPS, few
from playwright.async_api import async_playwright
LIMIT = 0.02   # square metres seen per place
if '--demo' in sys.argv or '--breach' in sys.argv: LIMIT = 0.0008   # small parts, seen from close by
FINE = ['undercity']   # maps where surfaces up to 3.5 mm apart count too, and glowing signs (Eliot saw them flicker, 2026-12-25); elsewhere 0.5 mm. `--fine`: all maps
HOOK = r"""
window.__cop = (plant, fine) => {   const demo = modeId() === 'demo'; if (demo) { if (!game.roster.length) game.setup(); DEMO.sites = DEMO.all; sitesOnMap(true); game.state = 'play'; game.phase = 'live'; const s = DEMO.sites[1]; s.dead = true; s.blown = gameTime; siteState(s); demoVisuals(gameTime); if (!DEMO.sites.every(s => s.model.grp.visible)) throw new Error('machines not visible'); }   /* Demolition: one machine whole, one as a wreck */ const br = modeId() === 'breach'; if (br) { if (!game.roster.length) game.setup(); game.state = 'play'; game.phase = 'live'; breachVisuals(gameTime); if (!BR.model || !BR.root.visible) throw new Error('drone and gates not visible'); }
  const NEAR = fine ? 0.0035 : 0.0005;
  const planes = new Map(), v = V3(), a = V3(), b = V3(), c = V3(), n = V3(), M4 = new THREE.Matrix4(); let tris = 0;
  const ROOT = demo || br ? new THREE.Group() : world.mapRoot;
  if (plant) { const p = MAP.toWorld(...(() => { for (let y = MAP.h >> 1; y < MAP.h; y++) for (let x = 0; x < MAP.w; x++) if (MAP.walkable(x, y)) return [x, y]; })()), q = new THREE.BoxGeometry(1, 1, 1).toNonIndexed(), g = new THREE.BufferGeometry(), P = q.attributes.position.array; g.setAttribute('position', new THREE.Float32BufferAttribute([...P, ...P], 3)); g.setAttribute('color', new THREE.Float32BufferAttribute([...P].map(() => 1).concat([...P].map(() => 0.2)), 3)); const o = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true })); o.position.set(p.x, MAP.floorAt(p.x, p.z) + 1, p.z); ROOT.add(o); }
  if (demo) for (const s of DEMO.sites) ROOT.add(s.model.grp);
  if (br) for (const g of [BR.model.drone.g, ...BR.model.cores.map(c => c.g), ...BR.model.gates.map(q => q.grp)]) ROOT.add(g);
  ROOT.updateMatrixWorld(true);
  ROOT.traverseVisible(o => { if (!o.isMesh || o.isSkinnedMesh || Array.isArray(o.material)) return; const m = o.material; if (m.transparent || m.colorWrite === false || m.depthWrite === false || (m.isShaderMaterial && !fine) || m.side === THREE.BackSide) return;
    const g = o.geometry, P = g.attributes.position, C = m.vertexColors && g.attributes.color, I = g.index, N = I ? I.count : P.count, po = m.polygonOffset ? m.polygonOffsetUnits : 0;
    for (let k = 0; k < (o.isInstancedMesh ? o.count : 1); k++) { if (o.isInstancedMesh) { o.getMatrixAt(k, M4); M4.premultiply(o.matrixWorld); } else M4.copy(o.matrixWorld); const flip = M4.determinant() < 0;
      for (let i = 0; i < N; i += 3) { const [x, y, z] = [0, 1, 2].map(q => I ? I.getX(i + q) : i + q); a.fromBufferAttribute(P, x).applyMatrix4(M4); b.fromBufferAttribute(P, y).applyMatrix4(M4); c.fromBufferAttribute(P, z).applyMatrix4(M4);
        n.subVectors(b, a).cross(v.subVectors(c, a)); const area = n.length() / 2; if (area < (demo || br ? 0.0003 : 0.004) || Math.abs(a.x) > MAP.w * 1.5 + 2 || Math.abs(a.z) > MAP.h * 1.5 + 2) continue; n.divideScalar(area * 2); if (flip) n.negate(); tris++;
        const D0 = n.dot(a), key0 = [n.x, n.y, n.z].map(q => Math.round(q * 100)).join() + '|', bk = Math.floor(D0 / 0.004), key = key0 + bk, col = m.uuid + (C ? [0, 1, 2].map(q => C.array[x * C.itemSize + q].toFixed(3)).join() : ''); const rec = { t: [a.clone(), b.clone(), c.clone()], n: n.clone(), col, m, o, D0, po }; for (const w of [bk, bk + 1]) { const kk = key0 + w; let L = planes.get(kk); if (!L) planes.set(kk, L = []); L.push(rec); } } } });
  /* the shared part of two triangles in one plane: clip one by the other's edges */
  const share = (A, B) => { let poly = A.t; for (let i = 0; i < 3 && poly.length; i++) { const p = B.t[i], e = V3().subVectors(B.t[(i + 1) % 3], p), out = V3().crossVectors(e, V3().subVectors(B.t[(i + 2) % 3], p)), s = V3().crossVectors(out, e).normalize(), d = poly.map(q => V3().subVectors(q, p).dot(s)), r = []; for (let j = 0; j < poly.length; j++) { const k = (j + 1) % poly.length; if (d[j] >= 0) r.push(poly[j]); if ((d[j] > 0 && d[k] < 0) || (d[j] < 0 && d[k] > 0)) r.push(poly[j].clone().lerp(poly[k], d[j] / (d[j] - d[k]))); } poly = r; }
    if (poly.length < 3) return null; const w = V3(); for (let i = 1; i < poly.length - 1; i++) w.add(V3().subVectors(poly[i], poly[0]).cross(V3().subVectors(poly[i + 1], poly[0]))); const mid = V3(); poly.forEach(q => mid.addScaledVector(q, 1 / poly.length)); return [w.length() / 2, mid]; };
  const eyes = []; for (let y = 0; y < MAP.h; y++) for (let x = 0; x < MAP.w; x++) if (MAP.walkable(x, y)) { const p = MAP.toWorld(x, y); p.y = MAP.floorAt(p.x, p.z) + 1.65; eyes.push(p); if (MAP.roofAt(p.x, p.z) > p.y + 2) { const q = p.clone(); q.y += 1.6; eyes.push(q); }   /* and at the top of a jump: lids of tall cover (Undercity's columns, 2026-12-26) */ }
  const seen = (p, n) => { const q = p.clone().addScaledVector(n, 0.02), near = eyes.map(e => [e.distanceTo(q), e]).filter(([d, e]) => d < 14 && V3().subVectors(e, q).dot(n) > 0.05).sort((x, y) => x[0] - y[0]).slice(0, 60); return near.some(([d, e]) => rayWorld(e, V3().subVectors(q, e).normalize(), d) > d - 0.08); };
  const name = q => { const m = q.m, k = Object.keys(MAT).find(k => MAT[k] === m); return (k || m.type.replace('Material', '') + '#' + (m.color ? m.color.getHexString() : '')) + (m.vertexColors ? '(' + q.col.slice(36) + ')' : ''); }, found = new Map();
  for (const L of planes.values()) { if (L.length < 2 || L.every(q => q.col === L[0].col)) continue; const box = L.map(q => new THREE.Box3().setFromPoints(q.t)); for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) { { const A = L[i], B = L[j], gap = A.D0 - B.D0 + 0; if (A.col === B.col || Math.abs(gap) > NEAR) continue; const dp = A.po - B.po; if (Math.abs(gap) < 1e-5 ? Math.abs(dp) > 2.99 /* one layer apart still flickered on Undercity, two on the edges of the Foundry roofs (2026-12-26) */ : (dp !== 0 && Math.sign(-dp) === Math.sign(gap))) continue; box[i].expandByScalar(0.004); if (!box[i].intersectsBox(box[j])) continue; } const s = share(L[i], L[j]); if (!s || s[0] < 0.004 || !seen(s[1], L[i].n)) continue;
      const k = [name(L[i]), name(L[j])].sort().join(' = ') + ' gap ' + (Math.abs(L[i].D0 - L[j].D0) * 1000).toFixed(1) + 'mm layers ' + L[i].po + '/' + L[j].po + ' facing ' + L[i].n.toArray().map(q => q.toFixed(1)).join('/'), e = found.get(k) || { area: 0, n: 0, big: 0 }; e.area += s[0]; e.n++; if (s[0] > e.big) { e.big = s[0]; e.at = (demo ? DEMO.sites.slice().sort((q, r) => q.at.distanceTo(s[1]) - r.at.distanceTo(s[1]))[0].model.grp.worldToLocal(s[1].clone()).multiplyScalar(100) : s[1]).toArray().map(q => +q.toFixed(2)); } found.set(k, e); } }
  return { tris, list: [...found].sort((x, y) => y[1].area - x[1].area) }; };
"""
async def main():
    a = [x for x in sys.argv[1:] if not x.startswith('--')] or MAPS; plant = '--plant' in sys.argv; open(f'{ROOT}/tests/{PAGE}', 'w').write(page_html(HOOK)); srv = serve(); bad = []
    async with async_playwright() as p:
        b = await p.chromium.launch(channel='chrome', headless=True, args=CHROME_ARGS)
        async def one(m):
            pg = await b.new_page(viewport={'width': 960, 'height': 600}); pg.on('pageerror', lambda e: bad.append(f'{m}: {e}')); await pg.goto(f'http://localhost:{PORT}/{PAGE}#map={m}&mode={'demo' if '--demo' in sys.argv else 'breach' if '--breach' in sys.argv else 'tdm'}'); await ready(pg); r = await pg.evaluate(f"__cop({str(plant).lower()}, {str(m in FINE or '--fine' in sys.argv).lower()})"); await pg.close()
            l = [e for e in r['list'] if e[1]['area'] >= LIMIT]; print('PASS' if not l and r['tris'] > 1000 else 'FAIL', m, f"{r['tris']} triangles, {len(l)} kinds of surface in the same place"); [print(f"    {e['area']:.2f} m2 in {e['n']} spots, e.g. {e['at']}: {k}") for k, e in l[:12]]; (l or r['tris'] <= 1000) and bad.append(m)
        await few([one(m) for m in a], 4); await b.close()
    srv.terminate(); print('COPLANAR: ' + ('ALL PASS' if not bad else 'FAILED'), *bad); sys.exit(bool(bad))
asyncio.run(main())
