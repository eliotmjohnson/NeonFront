"""Do the newer modes fit every map? Flags reachable from both starts and on solid floor, the middle one equally far for both teams, signs clear of roofs and walls.
    NF_MAPS="spire" limits it to those maps."""
import asyncio, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from clips import page_html  # noqa: E402
from _harness import PAGE, PORT, serve, ready, CHROME_ARGS  # noqa: E402
from _maps import MAPS  # noqa: E402
from playwright.async_api import async_playwright  # noqa: E402
HOOK = r'''
const walk = (a, b) => { const p = findPath(...nearestWalkable(...MAP.cellOf(a)), ...nearestWalkable(...MAP.cellOf(b)), null, 0, 1e6); if (!p) return 1e9; let d = 0; for (let i = 1; i < p.length; i++) d += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]) * CELL; return d; };
const from = (t, p) => { let s = 0; for (let i = 0; i < 6; i++) s += walk(startSlot(t, i).pos, p); return s / 6; };
const CHECK = {
  dom(must) {
    const F = DOM.flags; must(F.length === 3 && F.map(f => f.name).join('') === 'ABC', 'dom: three flags'); if (F.length !== 3) return;
    const d = F.map(f => [0, 1].map(t => Math.min(...f.cells.map(c => from(t, c))))),   /* to the nearest part of it: the pole can't stand in the pit */
      say = d.map(q => q.map(Math.round).join('/')).join('  ');
    must(d.every(q => Math.max(...q) < 400), 'dom: all reachable on foot (' + say + ' m)'); must(Math.abs(d[1][0] - d[1][1]) <= 0.1 * Math.max(...d[1]), 'dom: the middle one is equally far'); must(Math.abs(d[0][0] - d[2][1]) <= 0.15 * Math.max(d[0][0], d[2][1]) + 2, 'dom: both home flags are equally close'); must(d[0][0] < d[0][1] * 0.5 && d[2][1] < d[2][0] * 0.5, 'dom: A is Vanguard\'s, C Syndicate\'s');
    for (const f of F) { must(f.cells.length >= 9, `dom: ${f.name} has room (${f.cells.length} cells)`); let ok = true; f.grp.visible = true; for (const c of f.cells) if (!MAP.hasFloor(...MAP.cellOf(c))) ok = false; must(ok, `dom: ${f.name} is on solid floor`);
      const y = MAP.floorAt(f.at.x, f.at.z), ray = V3(0, 1, 0), hit = lineClear(V3(f.at.x, y + 0.3, f.at.z), V3(f.at.x, y + 2.7, f.at.z)), side = [-1, 1].every(k => lineClear(V3(f.at.x, y + 2.35, f.at.z), V3(f.at.x + 0.8, y + 2.35 + k * 0.25, f.at.z))); must(hit && side, `dom: the flag at ${f.name} is clear of roof and walls`); }
    const pairs = [[0, 1], [1, 0], [2, 1], [1, 2]].map(([a, b]) => domWay(F[a], F[b]).length); must(pairs.every(n => n >= 1), `dom: places to watch each way (${pairs})`);
  },
  demo(must) {
    const L = DEMO.sites; must(L.length === 2, 'demo: two machines'); if (L.length !== 2) return; const before = JSON.stringify([...Array(MAP.h).keys()].map(y => [...Array(MAP.w).keys()].filter(x => MAP.walkable(x, y)).length));
    const area = () => { const [sx, sy] = nearestWalkable(...MAP.cellOf(startSlot(0, 0).pos)), seen = new Set([sy * MAP.w + sx]), q = [[sx, sy]]; while (q.length) { const [x, y] = q.pop(); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const k = (y + b) * MAP.w + x + a; if (!seen.has(k) && MAP.walkable(x + a, y + b) && MAP.pass(x, y, a, b)) { seen.add(k); q.push([x + a, y + b]); } } } return seen.size; };
    const n0 = area(); must(L.every(s => MAP.walkable(s.x, s.y)), 'demo: they stand on open floor'); sitesOnMap(true); const n1 = area(); must(n1 === n0 - 2, `demo: with them in place every spot is still reachable (${n0} -> ${n1})`);
    const near = s => { const c = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([a, b]) => MAP.walkable(s.x + a, s.y + b)); return c.map(([a, b]) => MAP.toWorld(s.x + a, s.y + b)); }, d = L.map(s => [0, 1].map(t => Math.min(...near(s).map(p => from(t, p))))), say = d.map(q => q.map(Math.round).join('/')).join('  ');
    must(d.every(q => q[1] < q[0] * 0.55), 'demo: both on the defenders\' half (attackers/defenders ' + say + ' m)'); must(Math.abs(d[0][0] - d[1][0]) <= 0.2 * Math.max(d[0][0], d[1][0]), 'demo: about equally far for the attackers'); must(L[0].at.distanceTo(L[1].at) >= 18, `demo: far enough apart (${L[0].at.distanceTo(L[1].at).toFixed(0)} m)`);
    for (const s of L) { must(near(s).length >= 3, `demo: ${s.name} can be reached from ${near(s).length} sides`); const o = L[1 - s.i], w = ['e0', 'e1', 'o'].map((k, i) => watchSpots(i < 2 ? startSlot(i, 0).pos : o.at, s.at, s.zone, 5, 20).length); must(w.every(n => n >= 1), `demo: ${s.name} has places to watch each way in (${w})`);
      const b = s.block, hit = BLOCKS.some(q => q !== b && q.minx < b.maxx - 0.01 && q.maxx > b.minx + 0.01 && q.minz < b.maxz - 0.01 && q.maxz > b.minz + 0.01 && q.maxy > b.miny + 0.05); must(!hit, `demo: ${s.name} touches nothing else`); let lo = 1e9, hi = -1e9; for (const x of [b.minx, b.maxx]) for (const z of [b.minz, b.maxz]) { const y = MAP.floorAt(x, z); lo = Math.min(lo, y); hi = Math.max(hi, y); } must(hi - lo < 0.02, `demo: ${s.name} stands on level floor`); }
    sitesOnMap(false); must(MAP.rows === MAP_DEF.rows && !BLOCKS.some(b => b.site), 'demo: gone again afterwards');
  },
};
window.__map = id => { if (id !== MAP_ID) switchMap(id); const out = []; for (const k in CHECK) CHECK[k]((ok, t) => out.push((ok ? 'PASS ' : 'FAIL ') + id + ' ' + t)); return out; };
'''
async def main():
    os.environ.setdefault('NF_NODRAW', '1'); maps = os.environ.get('NF_MAPS', '').split() or list(MAPS); open(os.path.join(os.path.dirname(os.path.abspath(__file__)), PAGE), 'w').write(page_html(HOOK)); srv = serve(); out = []
    async with async_playwright() as p:
        b = await p.chromium.launch(channel='chrome', headless=True, args=CHROME_ARGS); pg = await b.new_page(viewport={'width': 320, 'height': 200}); pg.on('pageerror', lambda e: out.append(f'FAIL page error {e}')); await pg.goto(f'http://localhost:{PORT}/{PAGE}#map={maps[0]}'); await ready(pg)
        for m in maps: out += await pg.evaluate('id => __map(id)', m)
        await b.close()
    srv.terminate(); print('\n'.join(out)); bad = any(x.startswith('FAIL') for x in out); print('MODEMAPS: ' + ('FAILED' if bad else 'ALL PASS')); return bad
if __name__ == '__main__': sys.exit(asyncio.run(main()))
