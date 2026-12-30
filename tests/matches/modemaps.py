"""Do the newer modes fit every map? Flags reachable from both starts and on solid floor, the middle one equally far for both teams, signs clear of roofs and walls.
    NF_MAPS="spire" limits it to those maps."""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); import _paths  # noqa: E401,E402  (tests/_paths.py: the tests find each other in every folder)
import asyncio, os, sys
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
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
    const L = DEMO.sites = DEMO.all, M = L[2]; must(L.length === 3, 'demo: A, B and the one in the middle'); if (L.length !== 3) return; const before = JSON.stringify([...Array(MAP.h).keys()].map(y => [...Array(MAP.w).keys()].filter(x => MAP.walkable(x, y)).length));
    const area = () => { const [sx, sy] = nearestWalkable(...MAP.cellOf(startSlot(0, 0).pos)), seen = new Set([sy * MAP.w + sx]), q = [[sx, sy]]; while (q.length) { const [x, y] = q.pop(); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const k = (y + b) * MAP.w + x + a; if (!seen.has(k) && MAP.walkable(x + a, y + b) && MAP.pass(x, y, a, b)) { seen.add(k); q.push([x + a, y + b]); } } } return seen.size; };
    const n0 = area(); must(L.every(s => MAP.walkable(s.x, s.y)), 'demo: they stand on open floor'); sitesOnMap(true); const n1 = area(); must(n1 === n0 - 3, `demo: with them in place every spot is still reachable (${n0} -> ${n1})`);
    const near = s => { const c = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([a, b]) => MAP.walkable(s.x + a, s.y + b)); return c.map(([a, b]) => MAP.toWorld(s.x + a, s.y + b)); }, d = L.map(s => [0, 1].map(t => Math.min(...near(s).map(p => from(t, p))))), say = d.map(q => q.map(Math.round).join('/')).join('  ');
    must(d.slice(0, 2).every(q => q[0] / (q[0] + q[1]) > 0.54 && q[0] / (q[0] + q[1]) < 0.68), 'demo: A and B near the middle, on the defenders\' side of it (attackers/defenders ' + say + ' m)'); must(Math.abs(d[2][0] - d[2][1]) <= 0.15 * Math.max(...d[2]), 'demo: the middle one is equally far'); must(Math.abs(d[0][0] - d[1][0]) <= 0.2 * Math.max(d[0][0], d[1][0]), 'demo: about equally far for the attackers'); must(L[0].at.distanceTo(L[1].at) >= 18, `demo: far enough apart (${L[0].at.distanceTo(L[1].at).toFixed(0)} m)`);
    for (const s of L) { must(near(s).length >= 3, `demo: ${s.name} can be reached from ${near(s).length} sides`); const o = L[1 - s.i] || s, w = (s === M ? ['e0', 'e1'] : ['e0', 'e1', 'o']).map((k, i) => watchSpots(i < 2 ? startSlot(i, 0).pos : o.at, s.at, s.zone, 5, 20).length); must(w.every(n => n >= 1), `demo: ${s.name} has places to watch each way in (${w})`);
      const b = s.block, hit = BLOCKS.some(q => q !== b && q.minx < b.maxx - 0.01 && q.maxx > b.minx + 0.01 && q.minz < b.maxz - 0.01 && q.maxz > b.minz + 0.01 && q.maxy > b.miny + 0.05); must(!hit, `demo: ${s.name} touches nothing else`); let lo = 1e9, hi = -1e9; for (const x of [b.minx, b.maxx]) for (const z of [b.minz, b.maxz]) { const y = MAP.floorAt(x, z); lo = Math.min(lo, y); hi = Math.max(hi, y); } must(hi - lo < 0.02, `demo: ${s.name} stands on level floor`); }
    sitesOnMap(false); must(MAP.rows === MAP_DEF.rows && !BLOCKS.some(b => b.site), 'demo: gone again afterwards');
  },
  breach(must) {
    const D = MAP_DEF.breach; must(!!D, 'breach: has a way'); if (!D) return; readyBreach(); const [a, b] = BR.ways; must(!!a && !!b, 'breach: the drone gets through both ways'); if (!a || !b) return;
    const near = (a, b, k, plus = 0) => Math.abs(a - b) <= k * Math.max(a, b) + plus; must(near(a.L, b.L, 0.13), `breach: both halves are about as long (${a.L.toFixed(0)} / ${b.L.toFixed(0)} m)`); const gap = BR.L / (D.gates + 1); must(gap > 10 && gap < 21, `breach: ${gap.toFixed(0)} m from stop to stop`);
    let hit = 0, low = 9, off = 0, drop = 0; for (let u = -1; u <= 1; u += 0.004) { const p = brAt(u); if (Math.abs(u) < 0.97 && !droneRoom(p.x, p.z, 0.45)) hit++; if (MAP.floorUnder(p.x, p.z)) low = Math.min(low, p.y - MAP.floorAt(p.x, p.z)); if (!overDeck(p.x, p.z, 0.45)) drop++; { BR.pos.copy(p); const [x, y] = MAP.cellOf(p); let n = 0; for (let b = y - 3; b <= y + 3; b++) for (let a = x - 3; a <= x + 3; a++) if (MAP.walkable(a, b) && byDrone({ pos: MAP.toWorld(a, b) })) n++; if (n < 4) off++; } }
    must(!hit, `breach: it never goes through a wall or a roof (${hit})`); must(low > 1.55, `breach: over everyone's head (${low.toFixed(2)} m)`); must(!off, `breach: there is room to stand by it all the way (${off})`); must(!drop, `breach: it never goes over a gap (${drop} of 500 places)`);
    placeDrone(); const mid = [0, 1].map(t => { BR.u = 0; placeDrone(); const [x, y] = MAP.cellOf(BR.pos), L = []; for (let b = y - 3; b <= y + 3; b++) for (let a = x - 3; a <= x + 3; a++) if (MAP.walkable(a, b) && byDrone({ pos: MAP.toWorld(a, b) })) L.push(MAP.toWorld(a, b)); return Math.min(...L.map(p => from(t, p))); });   /* to the nearest place you can push it from */
     must(Math.max(...mid) < 400 && near(...mid, 0.15), `breach: the middle is equally far (${mid.map(Math.round)} m)`); for (let i = 1; i <= D.gates; i++) { const d = [0, 1].map(t => from(t, brAt(BR.gates.find(g => g.t === t && g.i === i).u))); must(near(...d, 0.15, 4), `breach: gate ${i} is equally far for its defenders (${d.map(Math.round)} m)`); }
    /* the gates: posts, beam and sill touch nothing, stand on level floor, and span a passage you can walk through */
    let walls = 0; const info = []; for (const g of BR.gates) { const p = brAt(g.u), f = MAP.floorAt(p.x, p.z), X = r => p.x - g.d.z * r, Z = r => p.z + g.d.x * r; let bad = 0, un = 0; const from = h => V3(p.x, f + h, p.z);
      for (const [k, q] of [[-1, 0], [1, 1]]) for (const o of [-0.15, 0, 0.15]) for (const h of [0.15, 0.6, 1.2, 1.9, 2.4]) { const r = k * (g.span[q] - 0.04), x = X(r) + g.d.x * o, z = Z(r) + g.d.z * o; if (!lineClear(from(h), V3(x, f + h, z))) bad++; if (Math.abs(MAP.floorAt(x, z) - f) > 0.32 || !MAP.floorUnder(x, z)) un++; }
      const w = [0, 1].map(q => rayWorld(from(1.7), V3(-g.d.z * (q ? 1 : -1), 0, g.d.x * (q ? 1 : -1)), 9) < g.span[q] + 0.3).filter(Boolean).length; walls += w; info.push(`${g.t}${g.i}:${(g.span[0] + g.span[1]).toFixed(1)}m/${w}`); must(!bad && !un, `breach: gate ${g.i} of team ${g.t} cuts into nothing and stands level (${bad}, ${un})`); must(g.span[0] + g.span[1] > 2.4 && Math.min(...g.span) > 0.8, `breach: gate ${g.i} of team ${g.t} is wide enough`); }
    for (const t of [0, 1]) { const at = [0, ...BR.gates.filter(g => g.t === t).map(g => Math.abs(g.u) * BR.ways[t].L), BR.ways[t].L], d = at.slice(1).map((x, i) => x - at[i]); must(Math.min(...d) > 5.5, `breach: metres between the stops of team ${t}: ${d.map(x => x.toFixed(0)).join(' ')}`); }
    must(true, `breach: gates, width / ends at a wall: ${info.join('  ')}`);
    const area = () => { const [sx, sy] = nearestWalkable(...MAP.cellOf(startSlot(0, 0).pos)), seen = new Set([sy * MAP.w + sx]), q = [[sx, sy]]; while (q.length) { const [x, y] = q.pop(); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const k = (y + b) * MAP.w + x + a; if (!seen.has(k) && MAP.walkable(x + a, y + b) && MAP.pass(x, y, a, b)) { seen.add(k); q.push([x + a, y + b]); } } } return seen.size; };
    const n0 = area(); must(BR.core.every(c => MAP.walkable(...MAP.cellOf(c))), 'breach: the cores stand on open floor'); coresOnMap(); const n1 = area(); must(n1 === n0 - 2, `breach: with them in place every spot is still reachable (${n0} -> ${n1})`);
    for (const t of [0, 1]) { const c = BR.core[t], B = BLOCKS.filter(b => b.site)[t]; let lo = 1e9, hi = -1e9; for (const x of [B.minx, B.maxx]) for (const z of [B.minz, B.maxz]) { const y = MAP.floorAt(x, z); lo = Math.min(lo, y); hi = Math.max(hi, y); } must(hi - lo < 0.02 && MAP.roofAt(c.x, c.z) > c.y + CORE.h, `breach: core ${t} stands level, under a high enough roof`); must(!BLOCKS.some(q => q !== B && q.minx < B.maxx - 0.01 && q.maxx > B.minx + 0.01 && q.minz < B.maxz - 0.01 && q.maxz > B.minz + 0.01 && q.maxy > B.miny + 0.05), `breach: core ${t} touches nothing else`); must([0, 1, 2, 3, 4, 5].every(i => startSlot(t, i).pos.distanceTo(c) > 2.2), `breach: nobody starts in core ${t}`); }
    sitesOnMap(false);
  },
  gun(must) {
    const old = game.mode; game.mode = 'gun'; resetGun(); const P = GUNG.starts.map(s => s.pos), home = startSlot(0, 0).pos, apart = Math.min(...P.map((p, i) => Math.min(...P.filter((q, j) => j !== i).map(q => p.distanceTo(q)))));
    const pairs = P.flatMap((p, i) => P.slice(i + 1).map(q => [p, q])), seen = pairs.filter(([p, q]) => p.distanceTo(q) < 60 && lineClear(V3(p.x, p.y + 1.5, p.z), V3(q.x, q.y + 1.5, q.z))).length;
    must(P.length === 12 && apart >= 9, `gun: 12 starting places, ${apart.toFixed(0)} m apart at least`); must(P.every(p => MAP.floorUnder(p.x, p.z) && walk(home, p) < 400), 'gun: all on solid floor and connected'); must(seen <= 6, `gun: hardly anyone starts in someone's view (${seen} of 66 pairs)`); game.mode = old; resetGun();
  },
};
window.__map = id => { if (id !== MAP_ID) switchMap(id); const out = []; const put = m => (ok, t) => out.push((ok ? 'PASS ' : 'FAIL ') + id + m + ' ' + t); for (const k in CHECK) CHECK[k](put('')); if (MAP_DEF.breach?.sides) { buildBreach(1); CHECK.breach(put(' (other side)')); buildBreach(0); } return out; };
'''
async def main():
    os.environ.setdefault('NF_NODRAW', '1'); maps = os.environ.get('NF_MAPS', '').split() or list(MAPS); open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), PAGE), 'w').write(page_html(HOOK)); srv = serve(); out = []
    async with async_playwright() as p:
        b = await p.chromium.launch(channel='chrome', headless=True, args=CHROME_ARGS); pg = await b.new_page(viewport={'width': 320, 'height': 200}); pg.on('pageerror', lambda e: out.append(f'FAIL page error {e}')); await pg.goto(f'http://localhost:{PORT}/{PAGE}#map={maps[0]}'); await ready(pg)
        for m in maps: out += await pg.evaluate('id => __map(id)', m)
        await b.close()
    srv.terminate(); print('\n'.join(out)); bad = any(x.startswith('FAIL') for x in out); print('MODEMAPS: ' + ('FAILED' if bad else 'ALL PASS')); return bad
if __name__ == '__main__': sys.exit(asyncio.run(main()))
