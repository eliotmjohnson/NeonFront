// Nobody may be thrown about by the walls: runs, slides, jumps and crouches bodies into every nook of every map with the game's own moveBody, and fails if one
// moves further in a step than it could, ends up inside something, or leaves the floor while running on it with solid wall between it and the void.
//   node tests/maps/nooks.mjs [map ...]        --src FILE  another 01_core.js (to see an old build fail)     Needs no browser; in the suite.
import { spawn } from 'child_process'; import fs from 'fs'; import path from 'path'; import { createRequire } from 'module'; import { fileURLToPath } from 'url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), THREE = await import(createRequire(import.meta.url).resolve('three').replace(/three\.cjs$/, 'three.module.js'));
// Without a name: every map, each in a process of its own, 4 at a time (JOBS=2: 2).
if (!process.argv.slice(2).some((a, i, l) => a !== '--src' && l[i - 1] !== '--src')) {
  const ids = (await new Promise(ok => { let t = ''; const c = spawn('python3', [`${ROOT}/tests/_maps.py`]); c.stdout.on('data', d => t += d); c.on('close', () => ok(t.trim().split(/\s+/))); })), res = {}; let i = 0, fail = 0;
  await Promise.all(Array.from({ length: +(process.env.JOBS || 4) }, async () => { while (i < ids.length) { const id = ids[i++]; await new Promise(ok => { let t = ''; const c = spawn(process.execPath, [fileURLToPath(import.meta.url), id, ...process.argv.slice(2)]); c.stdout.on('data', d => t += d); c.stderr.on('data', d => t += d); c.on('close', k => { if (k) fail++; res[id] = t.replace(/NOOKS:.*\n/, ''); ok(); }); }); } }));
  for (const id of ids) process.stdout.write(res[id]); console.log('NOOKS:', fail || !ids.length ? 'FAILED' : 'ALL PASS'); process.exit(fail || !ids.length ? 1 : 0);
}
const args = process.argv.slice(2), si = args.indexOf('--src'), core = si >= 0 ? args.splice(si, 2)[1] : `${ROOT}/src/game/01_core.js`;
const any = () => new Proxy(function () {}, { get: (t, k) => k === Symbol.toPrimitive ? () => 0 : k === Symbol.iterator ? function* () {} : any(), apply: any, construct: any, set: () => true });
const js = [...fs.readdirSync(`${ROOT}/src/maps`).filter(f => /^00m/.test(f)).sort().map(f => `${ROOT}/src/maps/${f}`), core].map(f => fs.readFileSync(f, 'utf8')).join('\n').replace(/^import .*$/gm, '');
const G = new Function('THREE', 'document', 'window', 'localStorage', 'location', 'navigator', 'matchMedia', 'screen', 'innerWidth', 'innerHeight', 'addEventListener',
  js + '\n;return { MAPS, MAP, blocksNear, moveBody, setMapData, cutClear, STEP };')(THREE, any(), any(), { getItem: () => null, setItem() {} }, { hash: '', search: '' }, { userAgent: '', maxTouchPoints: 0 }, () => ({ matches: false }), {}, 1440, 900, () => {});
const { MAP, STEP } = G; let bad = 0, seed;
const R = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const depth = e => { let d = 0; for (const b of G.blocksNear(e.pos.x, e.pos.z)) { const r = e.radius, p = e.pos; if (b.maxy <= p.y + STEP || b.miny >= p.y + e.height) continue; const o = Math.min(p.x + r - b.minx, b.maxx - p.x + r, p.z + r - b.minz, b.maxz - p.z + r); if (o > 0 && !(b.cut && G.cutClear(b, p.x, p.z, r - 0.002))) d = Math.max(d, o); } return d; };
const KINDS = [['run', 5.2, 1.85], ['sprint', 8.2, 1.85], ['slide', 11, 1.2], ['jump', 8.2, 1.85], ['crouch', 2.6, 1.4], ['slow frame', 8.2, 1.85]];
for (const id of args.length ? args : Object.keys(G.MAPS)) {
  G.setMapData(id); seed = 7; let steps = 0; const far = [], inside = [], out = [], under = [];
  for (let y = 0; y < MAP.h; y++) for (let x = 0; x < MAP.w; x++) {
    if (!MAP.walkable(x, y)) continue;
    for (let t = 0; t < 60; t++) {
      const [kind, sp, height] = KINDS[t % 6], dt = kind === 'slow frame' ? 1 / 20 : 1 / 60, e = { pos: MAP.toWorld(x, y), vel: new THREE.Vector3(), radius: 0.36, height, onGround: true, off: false }, a = R() * 6.2832; let b = a;
      for (let i = 0; i < 0.9 / dt; i++) {
        if (i % 12 === 0) b = a + (R() - 0.5) * 1.6; e.vel.x = Math.cos(b) * sp; e.vel.z = Math.sin(b) * sp; if (kind === 'jump' && e.onGround && i % 20 === 5) { e.vel.y = 5.4; e.onGround = false; }
        const o = e.pos.clone(), was = depth(e), floor = MAP.floorUnder(o.x, o.z); G.moveBody(e, dt); steps++; if (!floor || !MAP.floorUnder(e.pos.x, e.pos.z)) e.off = true; else if (e.onGround) e.off = false;   // off: ran over an edge, falling
        const d = Math.hypot(e.pos.x - o.x, e.pos.z - o.z), line = `${kind} ${d.toFixed(2)} m  ${o.toArray().map(v => v.toFixed(2)).join('/')} -> ${e.pos.toArray().map(v => v.toFixed(2)).join('/')}`;
        if (d > sp * dt * 2 + 0.05) { far.push([d, line]); if (floor && !MAP.floorUnder(e.pos.x, e.pos.z)) out.push(line); }
        const now = depth(e); if (now > 0.02 && was <= 0.02 && e.pos.y === o.y) inside.push([now, `${now.toFixed(2)} m inside: ` + line]);
        if (!e.off && e.pos.y < MAP.floorAt(e.pos.x, e.pos.z) - 0.6) { under.push(line); break; }
        if (e.pos.y < -8) break;
      }
    }
  }
  const ok = !far.length && !inside.length && !under.length; if (!ok) bad++;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${id}: ${steps} steps, thrown ${far.length} times (off the map ${out.length}), pressed into something ${inside.length}, under the floor ${under.length}`);
  for (const l of [far, inside]) for (const [, s] of l.sort((p, q) => q[0] - p[0]).slice(0, 3)) console.log('    ' + s); for (const s of out.slice(0, 3)) console.log('    OFF THE MAP ' + s); for (const s of under.slice(0, 3)) console.log('    UNDER THE FLOOR ' + s);
}
console.log('NOOKS:', bad ? 'FAILED' : 'ALL PASS'); process.exit(bad ? 1 : 0);
