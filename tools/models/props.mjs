// props.mjs PH_DIR: scanned props (CC0, Poly Haven), simplified -> out/props.json/.bin
import { NodeIO } from '@gltf-transform/core'; import fs from 'fs'; import { Bin, weld, pack } from './lib.mjs';
const PH = process.argv[2], io = new NodeIO(), bin = new Bin(), out = {};
async function read(name, want) {
  const g = JSON.parse(fs.readFileSync(`${PH}/${name}/${name}.gltf`)), res = {}; for (const b of g.buffers) res[b.uri] = new Uint8Array(fs.readFileSync(`${PH}/${name}/${b.uri}`)); g.images = []; g.textures = []; g.samplers = []; g.materials = []; for (const m of g.meshes) for (const p of m.primitives) delete p.material;
  const d = await io.readJSON({ json: g, resources: res }), L = []; for (const n of d.getRoot().listNodes()) { if (!n.getMesh() || !want.test(n.getName())) continue; const t = n.getTranslation(), r = n.getRotation(); if (Math.abs(r[3]) < 0.999) console.log('  turned', n.getName());
    for (const p of n.getMesh().listPrimitives()) { const A = k => p.getAttribute(k).getArray(), P = A('POSITION'), N = A('NORMAL'), U = A('TEXCOORD_0'), I = p.getIndices().getArray(), o = { p: [], n: [], u: [] }; for (const i of I) { for (let c = 0; c < 3; c++) { o.p.push(P[i * 3 + c] + t[c]); o.n.push(N[i * 3 + c]); } o.u.push(U[i * 2], U[i * 2 + 1]); } L.push(o); } }
  return L;
}
function add(id, L, tris, size) {   // centred on its footprint, standing on y 0, stretched to `size`
  const lo = [9, 9, 9], hi = [-9, -9, -9]; for (const o of L) for (let i = 0; i < o.p.length; i++) { lo[i % 3] = Math.min(lo[i % 3], o.p[i]); hi[i % 3] = Math.max(hi[i % 3], o.p[i]); }
  const s = size.map((v, c) => v / (hi[c] - lo[c])); for (const o of L) for (let i = 0; i < o.p.length; i++) { const c = i % 3; o.p[i] = (o.p[i] - (c === 1 ? lo[c] : (lo[c] + hi[c]) / 2)) * s[c]; }
  out[id] = pack(bin, weld(L), tris); console.log(id, 'was', hi.map((v, c) => +(v - lo[c]).toFixed(3)), 'scale', s.map(v => +v.toFixed(3)), out[id].t, 'triangles', out[id].v, 'points');
}
add('case', await read('old_military_crate', /(lid|loop|latch|crate)_a$/), 2300, [1.262, 0.524, 0.815]);
add('barrier', await read('concrete_road_barrier_02', /./), 1300, [1.268, 1.05, 0.72]);
add('power', await read('power_box_01', /./), 1500, [0.5, 0.72, 0.092]);
fs.writeFileSync('out/props.json', JSON.stringify(out)); bin.save('out/props.bin'); console.log(bin.off, 'bytes');
