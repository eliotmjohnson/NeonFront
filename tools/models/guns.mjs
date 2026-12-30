import { load, T } from './fbx.mjs'; import { Bin, weld, pack } from './lib.mjs'; import { NodeIO } from '@gltf-transform/core'; import fs from 'fs';
const S = process.argv[2], bin = new Bin(), out = { guns: {}, world: {}, hands: {} };
// s: size · top: the model's top line, put `drop` cm under the aim line · z0: model z of the grip, put 4.5 cm behind the origin · x0: middle · flip: muzzle points the other way
const D = {
  m4: { s: .9, top: 5.1, drop: 3.6, z0: 8, x0: -.1, skip: /^(Sight|Sight_2|Switch1|Switch2)$/, parts: { mag: /^Magazine/, charge: /^Charging/ }, cut: [5.35, -12] },
  ak: { s: .9, top: 3.8, drop: 3.4, z0: 29, x0: -.25, parts: { mag: /^Magazine/, charge: /^Ejection/ } },
  suomi: { s: .9, top: 4.2, drop: 3.2, z0: 13, x0: -.45, parts: { mag: /^Magazine$/, charge: /^Bolt/ } },
  grease: { s: .95, top: 4.9, drop: 3.2, z0: 16.5, x0: -.1, skip: /^EjectorLid/, parts: { mag: /^Magazine/, charge: /^Bolt/ } },
  shotgun: { s: .82, top: 4.6, drop: 2.6, z0: 44, x0: -.1, parts: { fore: /^Fore/ } },
  sniper: { s: .9, top: 0, drop: 5.6, z0: 32, x0: -.4, level: true, skip: /^(IronSight|FlipFlap)/, parts: { mag: /^Magazine/, bolt: /^Bolt/ } },
  makarov: { s: 1.12, top: 6.1, drop: .5, z0: 0, x0: .5, side: /^Magazine/, parts: { slide: /^Slide/ } },
  luger: { s: 1.1, top: 6.7, drop: .5, z0: 3, x0: -2.8, flip: true, side: /^Clip/, parts: { slide: /^(Slide|Part)/ } },
};
for (const [id, d] of Object.entries(D)) {
  const L = load(S, id), M = new T.Matrix4();
  if (d.level) { const b = L.find(p => p.name === 'Barrel').g.attributes.position, mean = (a, z) => { let y = 0, n = 0; for (let i = 0; i < b.count; i++) if (b.getZ(i) > a && b.getZ(i) < z) { y += b.getY(i); n++; } return y / n; }; const sl = Math.atan2(mean(-52, -45) - mean(-30, -20), 48.5 - 25); console.log(id, 'tilt', (sl * 57.3).toFixed(1)); M.makeRotationX(-sl); for (const p of L) p.g.applyMatrix4(M); d.top = -1e9; const sc = L.find(p => p.name === 'Scope').g; sc.computeBoundingBox(); d.top = sc.boundingBox.max.y; d.drop = -2.4; }
  if (d.flip) for (const p of L) p.g.applyMatrix4(M.makeRotationY(Math.PI));
  const x0 = d.flip ? -d.x0 : d.x0, z0 = d.z0; M.makeTranslation(-x0, -d.top, -z0).premultiply(new T.Matrix4().makeScale(d.s / 100, d.s / 100, d.s / 100)).premultiply(new T.Matrix4().makeTranslation(0, -d.drop / 100, .045));
  const G = {}; for (const p of L) { if (d.skip?.test(p.name)) continue; p.g.applyMatrix4(M); p.g.computeBoundingBox(); const k = d.side?.test(p.name) ? 'loose' : Object.keys(d.parts).find(k => d.parts[k].test(p.name)) || 'body'; (G[k] ??= []).push(p); }
  const A = g => ({ p: [...g.attributes.position.array], n: [...g.attributes.normal.array], u: [...g.attributes.uv.array] }); out.guns[id] = {}; const whole = [];
  for (const [k, ps] of Object.entries(G)) {
    const bb = new T.Box3(); ps.forEach(p => bb.union(p.g.boundingBox)); let at = [0, 0, 0];
    if (k === 'mag') at = [0, bb.max.y, (bb.min.z + bb.max.z) / 2]; else if (k !== 'body') at = [0, k === 'bolt' ? bb.max.y - .008 : (bb.min.y + bb.max.y) / 2, (bb.min.z + bb.max.z) / 2];
    if (k !== 'loose') whole.push(...ps.map(p => A(p.g))); const list = ps.map(p => { const g = p.g.clone(); g.translate(-at[0], -at[1], -at[2]); const a = A(g);
      if (d.cut && k === 'body' && p.name === 'Barrel') { const lim = (d.cut[0] - d.top) * d.s / 100 - d.drop / 100, q = { p: [], n: [], u: [] }; for (let t = 0; t < a.p.length / 9; t++) if (Math.max(a.p[t * 9 + 1], a.p[t * 9 + 4], a.p[t * 9 + 7]) < lim) { q.p.push(...a.p.slice(t * 9, t * 9 + 9)); q.n.push(...a.n.slice(t * 9, t * 9 + 9)); q.u.push(...a.u.slice(t * 6, t * 6 + 6)); } return q; } return a; });
    const r = pack(bin, weld(list)); r.at = at.map(v => +v.toFixed(4)); r.box = [bb.min.toArray(), bb.max.toArray()].map(a => a.map(v => +(v * 100).toFixed(1))); out.guns[id][k] = r;
  }
  out.world[id] = pack(bin, weld(whole), 1600); console.log(id, Object.entries(out.guns[id]).map(([k, r]) => k + ' ' + r.t + 't ' + JSON.stringify(r.box)).join(' | '), 'world', out.world[id].t);
}
{ const L = load(S, 'frag'); const g = L.map(p => { p.g.scale(.0085, .0085, .0085).translate(0, -.043, 0); return { p: [...p.g.attributes.position.array], n: [...p.g.attributes.normal.array], u: [...p.g.attributes.uv.array] }; }); out.guns.frag = { body: pack(bin, weld(g)) }; }
fs.writeFileSync('out/guns.json', JSON.stringify(out)); bin.save('out/guns.bin'); console.log('guns.bin', bin.off);
