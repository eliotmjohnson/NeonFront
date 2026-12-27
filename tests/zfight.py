"""Flicker for good (Eliot, 2026-12-27): walks every map and looks from hundreds of places, standing and at the top of a jump. Every surface is drawn in a flat colour of its own, several times, and each time every
surface's depth is moved by about as much as a graphics chip's rounding error (measured on the M1 Pro). Where another surface comes out on top, two of them share a place and nothing decides who wins: that flickers in the game.
Finds what coplanar.py can't: anything between different materials that is too weakly separated for its distance. (Inside one mesh with painted colours it can't see: that's coplanar.py's job.)
Usage: tests/zfight.py [maps] [--n=240] [--shots] [--plant]. --plant: puts such a pair in, must fail."""
import asyncio, base64, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from clips import page_html, ROOT
from _harness import PAGE, PORT, serve, ready, CHROME_ARGS
from _maps import MAPS, few
from playwright.async_api import async_playwright
LIMIT = 150   # pixels of a 1200 x 750 picture (about a phone's Low: the coarsest the game draws), over all pictures of one pair of surfaces: less than one per picture. What's left below it are slats and seams far away
HOOK = r"""
window.__zfight = (n, K, plant) => {
  if (!game.roster.length) game.setup(); game.state = 'play'; intro.hide(); vmPass.enabled = false;
  if (plant) { const c = MAP.toWorld(MAP.w >> 1, MAP.h >> 1); for (const k of ['deck', 'wall']) { const o = new THREE.Mesh(new THREE.BoxGeometry(12, 9, 12), MAT[k].clone()); o.material.polygonOffsetUnits = 0; delete o.material.defines.LAYER; o.position.set(c.x, 8, c.z); world.mapRoot.add(o); } }
  scene.updateMatrixWorld(true); const W = 1200, H = 750, rt = new THREE.WebGLRenderTarget(W, H, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthTexture: new THREE.DepthTexture(W, H) }), px = new Uint8Array(W * H * 4), A = new Uint32Array(W * H), rnd = seeded(5), rc = new THREE.Raycaster();
  const L = [], ids = new Map(), was = []; scene.traverse(o => { if (!o.isMesh && !o.isPoints && !o.isSprite && !o.isLine) return; const m = Array.isArray(o.material) ? o.material[0] : o.material; was.push([o, o.visible]);
    if (!o.isMesh || o.isSkinnedMesh || m.transparent || m.colorWrite === false || m.depthWrite === false || m.depthTest === false || m.side === THREE.BackSide) { o.visible = false; return; }
    let e = ids.get(m); if (!e) { const id = ids.size + 1; ids.set(m, e = { m, id, list: [], u: (m.polygonOffset ? m.polygonOffsetUnits : 0) * K, f: m.polygonOffset ? m.polygonOffsetFactor : 0, s: parseFloat((m.defines?.LAYER || '( 0').slice(2)), M: new THREE.ShaderMaterial({ side: m.side, polygonOffset: true, uniforms: { s: { value: 0 }, c: { value: V3((id & 255) / 255, (id >> 8) / 255, 0) } }, vertexShader: 'uniform float s; void main() { vec4 p = vec4(position, 1.0);\n#ifdef USE_INSTANCING\n p = instanceMatrix * p;\n#endif\n gl_Position = projectionMatrix * (modelViewMatrix * p); gl_Position.z += projectionMatrix[3][2] * s; }', fragmentShader: 'uniform vec3 c; void main() { gl_FragColor = vec4(c, 1.0); }' }) }); L.push(e); }
    e.list.push(o); o.material = e.M; });
  /* the same material on single and on repeated meshes (twinMaterials): whichever wins, it looks the same */
  const twin = (a, b) => a.type === b.type && !a.vertexColors && a.color && b.color && a.color.equals(b.color) && a.map === b.map && a.normalMap === b.normalMap && a.roughness === b.roughness && a.metalness === b.metalness && a.polygonOffsetUnits === b.polygonOffsetUnits;
  const cells = []; for (let y = 0; y < MAP.h; y++) for (let x = 0; x < MAP.w; x++) if (MAP.walkable(x, y)) cells.push([x, y]); const name = e => { const M = MAT, k = Object.keys(M).find(k => M[k] === e.m); return (k || e.m.name || e.m.type.replace('Material', '') + '#' + (e.m.color ? e.m.color.getHexString() : '')) + '[' + e.u + ' ' + e.list[0].geometry.type.replace('Geometry', '') + (e.list[0].isInstancedMesh ? ' inst' : '') + ' x' + e.list.length + ']'; };
  const D = new Map(), bg = scene.background, fog = scene.fog; scene.background = null; scene.fog = null; camera.aspect = W / H; camera.fov = vfov(80); setNear(0.12); camera.updateProjectionMatrix(); camera.up.set(0, 1, 0); let views = 0;
  for (let k = 0; k < n; k++) { const [x, y] = cells[Math.floor((k + rnd()) / n * cells.length)], p = MAP.toWorld(x, y); p.x += rnd() * 2 - 1; p.z += rnd() * 2 - 1; const f = MAP.floorAt(p.x, p.z); p.y = f + [1.65, 1.65, 3.2, 0.9][k & 3]; if (MAP.T && MAP.roofAt(p.x, p.z) < p.y + 0.3) p.y = f + 1.65; if (BLOCKS.some(b => p.x > b.minx - 0.35 && p.x < b.maxx + 0.35 && p.z > b.minz - 0.35 && p.z < b.maxz + 0.35 && b.maxy > p.y - 1.7)) continue; views++;
    const a = rnd() * 6.283; camera.position.copy(p); camera.lookAt(p.x + Math.sin(a) * 5, p.y + rnd() * 2.4 - 1.5, p.z + Math.cos(a) * 5); camera.updateMatrixWorld(true); const bad = new Map();
    for (let t = 0; t < 6; t++) { for (const e of L) { e.M.polygonOffsetUnits = e.u + (rnd() - 0.5) * 3; e.M.polygonOffsetFactor = e.f; e.M.uniforms.s.value = e.s + (rnd() - 0.5) * 3e-5; } renderer.setRenderTarget(rt); renderer.setClearColor(0, 1); renderer.clear(); renderer.render(scene, camera); renderer.readRenderTargetPixels(rt, 0, 0, W, H, px); renderer.setRenderTarget(null);
      for (let i = 0; i < W * H; i++) { const c = px[i * 4] + px[i * 4 + 1] * 256; if (t && A[i] !== c && c && A[i]) { const q = Math.min(c, A[i]) * 65536 + Math.max(c, A[i]); let b = bad.get(q); if (!b) bad.set(q, b = new Set()); b.add(i); } A[i] = c; } }
    /* where two surfaces simply cross, a line one pixel wide moves a little: no flicker. Only patches count */
    for (const [q, s0] of bad) { const s = new Set([...s0].filter(i => [1, -1, W, -W, W + 1, W - 1, 1 - W, -1 - W].filter(d => s0.has(i + d)).length >= 4)); if (s.size < 3) continue; const e1 = L[Math.floor(q / 65536) - 1], e2 = L[q % 65536 - 1]; if (twin(e1.m, e2.m)) continue; let d = D.get(q); if (!d) D.set(q, d = { k: name(e1) + ' = ' + name(e2), n: 0, v: 0, eg: [], big: 0 }); d.n += s.size; d.v++;
      { const i = [...s][s.size >> 1]; rc.setFromCamera(new THREE.Vector2((i % W + 0.5) / W * 2 - 1, (Math.floor(i / W) + 0.5) / H * 2 - 1), camera); rc.near = 0.05; rc.far = 900; const hit = e => { const h = []; for (const o of e.list) { try { o.raycast(rc, h); } catch (_) {} } h.sort((a, b) => a.distance - b.distance); return h[0]; }, h1 = hit(e1), h2 = hit(e2); /* a real gap, further off than 60 m: slats and grooves finer than a pixel, not a shared place */ if (h1 && h2 && h1.distance > 60 && Math.abs(h2.distance - h1.distance) > 0.008) { d.n -= s.size; d.v--; continue; } d.big = Math.max(d.big, s.size); if (h1 && h2) d.eg.push([s.size, +h1.distance.toFixed(1), +((h2.distance - h1.distance) * 1000).toFixed(1), h1.point.toArray().map(v => +v.toFixed(2)), 'from', camera.position.toArray().map(v => +v.toFixed(2))]); } } }
  scene.background = bg; scene.fog = fog; for (const [o, v] of was) o.visible = v; for (const e of L) for (const o of e.list) o.material = e.m;
  return { views, list: [...D.values()].sort((a, b) => b.n - a.n).map(d => ({ ...d, eg: d.eg.sort((a, b) => b[0] - a[0]).slice(0, 2) })) }; };
"""
async def main():
    a = [x for x in sys.argv[1:] if not x.startswith('--')] or MAPS; opt = {k: v for k, _, v in (x[2:].partition('=') for x in sys.argv[1:] if x.startswith('--'))}; open(f'{ROOT}/tests/{PAGE}', 'w').write(page_html(HOOK)); srv = serve(); bad = []
    async with async_playwright() as p:
        b = await p.chromium.launch(channel='chrome', headless=True, args=CHROME_ARGS)
        async def one(m):
            pg = await b.new_page(viewport={'width': 1200, 'height': 750}); pg.on('pageerror', lambda e: bad.append(f'{m}: {e}')); await pg.goto(f'http://localhost:{PORT}/{PAGE}#map={m}'); await ready(pg)
            r = await pg.evaluate(f"__zfight({opt.get('n', 240)}, {opt.get('k', 1)}, {str('plant' in opt).lower()})"); await pg.close(); l = [e for e in r['list'] if e['n'] >= LIMIT]; ok = not l and r['views'] > 50
            print('PASS' if ok else 'FAIL', m, f"{r['views']} views, {len(l)} pairs of surfaces that nothing keeps apart, {sum(e['n'] for e in l)} pixels"); [print(f"    {e['n']} px in {e['v']} views: {e['k']}; e.g. (pixels, metres off, mm apart, where, seen from) {e['eg']}") for e in l[:int(opt.get('top', 14))]]; ok or bad.append(m)
        await few([one(m) for m in a], 4); await b.close()
    srv.terminate(); print('ZFIGHT: ' + ('ALL PASS' if not bad else 'FAILED'), *bad); sys.exit(bool(bad))
if __name__ == '__main__': asyncio.run(main())
