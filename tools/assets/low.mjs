import { NodeIO, Document } from '@gltf-transform/core'; import { ALL_EXTENSIONS } from '@gltf-transform/extensions'; import { MeshoptSimplifier as M } from 'meshoptimizer'; import fs from 'fs';
await M.ready; const io = new NodeIO().registerExtensions(ALL_EXTENSIONS), S = process.argv[2];
const src = await io.read(S + '/dl/soldier/sci-fi-soldier-rigged.glb'), pr = src.getRoot().listMeshes()[0].listPrimitives()[0], g = n => pr.getAttribute(n);
const P = g('POSITION'), N = g('NORMAL'), U = g('TEXCOORD_0'), J = g('JOINTS_0'), W = g('WEIGHTS_0'), idx = pr.getIndices().getArray(), n = P.getCount();
const key = new Map(), re = new Uint32Array(n), keep = []; for (let i = 0; i < n; i++) { const p = P.getElement(i, []), u = U.getElement(i, []), k = p.map(v => Math.round(v * 2e4)).join() + '|' + u.map(v => Math.round(v * 8192)).join(); let j = key.get(k); if (j === undefined) { j = keep.length; key.set(k, j); keep.push({ i, nn: [0, 0, 0] }); } re[i] = j; const q = N.getElement(i, []); for (let c = 0; c < 3; c++) keep[j].nn[c] += q[c]; }
const ix = Uint32Array.from(idx, i => re[i]), V = keep.length, ps = new Float32Array(V * 3), at = new Float32Array(V * 5); keep.forEach((k, j) => { ps.set(P.getElement(k.i, []), j * 3); const l = Math.hypot(...k.nn) || 1; k.nn = k.nn.map(v => v / l); at.set([...k.nn, ...U.getElement(k.i, [])], j * 5); });
console.log('welded', n, '->', V, 'version flags', M.supported);
const joints = src.getRoot().listSkins()[0].listJoints().map(j => j.getName()), order = JSON.parse(fs.readFileSync('out/clips.json')).bones, jm = joints.map((nm, i) => { let k = order.indexOf(nm); return k < 0 ? order.indexOf('Head') : k; });
const ib = src.getRoot().listSkins()[0].getInverseBindMatrices(), inv = order.map(nm => ib.getElement(joints.indexOf(nm), []));
// ---- the soldier has no finger bones: roll the flat fingers into a grip, in the mesh itself
const M4 = await import('three'), T = M4, meta = JSON.parse(fs.readFileSync('out/clips.json'));
const src3 = i => new T.Vector3(ps[i * 3], ps[i * 3 + 1], ps[i * 3 + 2]);
for (const side of ['Left', 'Right']) {
  const hb = order.indexOf(side + 'Hand'), o = new T.Vector3(...meta.bindPos[side + 'Hand']), el = new T.Vector3(...meta.bindPos[side + 'ForeArm']), d = o.clone().sub(el).normalize();
  const mine = []; for (let i = 0; i < V; i++) { const k = keep[i].i, j = J.getElement(k, []), w = W.getElement(k, []); let s = 0; j.forEach((x, c) => { if (jm[x] === hb) s += w[c]; }); if (s > .55) mine.push(i); }
  const far = mine.map(i => [src3(i).sub(o).dot(d), i]).sort((a, b) => b[0] - a[0]).slice(0, mine.length / 5 | 0), c = new T.Vector3(); far.forEach(([, i]) => c.add(src3(i))); c.multiplyScalar(1 / far.length); d.copy(c).sub(o).normalize();   // towards the fingertips
  const p = new T.Vector3(0, 0, 1); p.addScaledVector(d, -p.dot(d)).normalize(); const l = new T.Vector3().crossVectors(d, p).normalize(); if (l.y < 0) l.negate();   // palm, and the thumb's side
  const ext = [d, p, l].map(a => { const v = mine.map(i => src3(i).sub(o).dot(a)); return [Math.min(...v), Math.max(...v)].map(x => +(x * 100).toFixed(1)); }); console.log(side, 'hand cm: along', ext[0], 'palm', ext[1], 'thumb side', ext[2], mine.length);
  const L1 = ext[0][1] / 100, s0 = L1 * .5, A = 2.35, R = (L1 - s0) / A, mid = (ext[1][0] + ext[1][1]) / 200;
  const bend = (v, n) => { const q = v.clone().sub(o), a = q.dot(d), t = q.dot(p) - mid * .3, b = q.dot(l); const th = b > .045 && a < L1 * .85; if (a <= s0 || th) return; const idx = side === 'Right' && b > .016 ? .45 : 1, g = Math.min(A, (a - s0) / R) * idx, sn = Math.sin(g), cs = Math.cos(g), over = Math.max(0, a - s0 - A * R);
    const na = s0 + (R - t) * sn + over * cs, np = R - (R - t) * cs + over * sn + mid * .3; v.copy(o).addScaledVector(d, na).addScaledVector(p, np).addScaledVector(l, b); const nd = n.dot(d), npn = n.dot(p), nl = n.dot(l); n.set(0, 0, 0).addScaledVector(d, nd * cs - npn * sn).addScaledVector(p, nd * sn + npn * cs).addScaledVector(l, nl); };
  for (const i of mine) { const v = src3(i), n = new T.Vector3(...keep[i].nn); bend(v, n); ps.set(v.toArray(), i * 3); keep[i].nn = n.toArray(); at.set(keep[i].nn, i * 5); }
  meta['hand' + side[0]] = { d: d.toArray(), p: p.toArray() };
}
fs.writeFileSync('out/clips.json', JSON.stringify(meta));
// ---- clean low meshes: weld by place only (the texture's scraps don't matter, it is baked afresh), then simplify
const pk = new Map(), pr2 = new Uint32Array(V), pv = []; for (let i = 0; i < V; i++) { const k = Math.round(ps[i * 3] * 2e4) + ',' + Math.round(ps[i * 3 + 1] * 2e4) + ',' + Math.round(ps[i * 3 + 2] * 2e4); let j = pk.get(k); if (j === undefined) { j = pv.length; pk.set(k, j); pv.push({ i, n: [0, 0, 0] }); } pr2[i] = j; for (let c = 0; c < 3; c++) pv[j].n[c] += keep[i].nn[c]; }
const PN = pv.length, PP = new Float32Array(PN * 3), pat = new Float32Array(PN * 3); pv.forEach((q, j) => { for (let c = 0; c < 3; c++) PP[j * 3 + c] = ps[q.i * 3 + c]; const l = Math.hypot(...q.n) || 1; q.n = q.n.map(v => v / l); pat.set(q.n, j * 3); });
const ix2 = Uint32Array.from(ix, i => pr2[i]);
const wOf = i => { const j = J.getElement(keep[i].i, []), w = W.getElement(keep[i].i, []), s = w.reduce((a, b) => a + b, 0) || 1; let q = w.map(x => Math.round(x / s * 255)); q[q.indexOf(Math.max(...q))] += 255 - q.reduce((a, b) => a + b, 0); return [j.map(x => jm[x]), q]; };
fs.mkdirSync('mid', { recursive: true }); const wr = (n, a) => fs.writeFileSync('mid/' + n, Buffer.from(a.buffer, a.byteOffset, a.byteLength));
{ const nn = new Float32Array(V * 3), uu = new Float32Array(V * 2); keep.forEach((k, i) => { nn.set(k.nn, i * 3); uu.set(U.getElement(k.i, []), i * 2); }); wr('hi_p', ps); wr('hi_n', nn); wr('hi_u', uu); wr('hi_i', ix); }
const low = (name, idx, tris, err, flags = ['Prune'], pp2 = PP) => {
  const [r, e] = M.simplifyWithAttributes(idx, pp2, 3, pat, 3, [.25, .25, .25], null, tris * 3, err, flags); const mp = new Map(), od = [], ii = Uint32Array.from(r, v => { if (!mp.has(v)) { mp.set(v, od.length); od.push(v); } return mp.get(v); });
  const P3 = new Float32Array(od.length * 3), N3 = new Float32Array(od.length * 3), j8 = new Uint8Array(od.length * 4), w8 = new Uint8Array(od.length * 4); od.forEach((v, i) => { P3.set(pp2.subarray(v * 3, v * 3 + 3), i * 3); N3.set(pv[v].n, i * 3); const [j, w] = wOf(pv[v].i); j8.set(j, i * 4); w8.set(w, i * 4); });
  wr(name + '_p', P3); wr(name + '_n', N3); wr(name + '_j', j8); wr(name + '_w', w8); wr(name + '_i', ii); console.log(name, 'tris', idx.length / 3, '->', r.length / 3, 'verts', od.length, 'error', e.toFixed(4)); };
low('near', ix2, 14000, 0.02); low('far', ix2, 2600, 0.2);
const frames = {}; for (const side of ['Left', 'Right']) {
  const fb = order.indexOf(side + 'ForeArm'), o = new T.Vector3(...meta.bindPos[side + 'Hand']), z = new T.Vector3(...meta.bindPos[side + 'ForeArm']).sub(o).normalize(), y = new T.Vector3(0, 0, -1); y.addScaledVector(z, -y.dot(z)).normalize(); const x = new T.Vector3().crossVectors(y, z); frames[side] = new T.Matrix4().makeBasis(x, y, z).setPosition(o).invert().toArray();
  const hb = order.indexOf(side + 'Hand'), H = meta['hand' + side[0]], hz = new T.Vector3(...H.d), hy = new T.Vector3(...H.p); hy.addScaledVector(hz, -hy.dot(hz)).normalize(); frames[side + 'Hand'] = new T.Matrix4().makeBasis(new T.Vector3().crossVectors(hy, hz), hy, hz).setPosition(o).invert().toArray();
  const ub = order.indexOf(side + 'Arm'), ax = i => (PP[i * 3] - o.x) * z.x + (PP[i * 3 + 1] - o.y) * z.y + (PP[i * 3 + 2] - o.z) * z.z, wt = i => { const [j, w] = wOf(pv[i].i); let s = 0; j.forEach((q, c) => { if (q === fb || q === hb || q === ub) s += w[c]; }); return s; };
  // cut straight across: the glove runs 2.5 cm into the forearm's cuff
  for (const [nm, lo2, hi2, n] of [['arm', -.008, .33, 4500], ['hand', -1, .025, 5000]]) {
    const Q = PP.slice(), tri = [], done = new Set(), ins = v => { const q = ax(v); return q > lo2 && q < hi2; }, arm = v => wt(v) > 127;   // triangles across the cut are squashed onto it, so the edge is a clean ring
    for (let q = 0; q < ix2.length; q += 3) { const t = [ix2[q], ix2[q + 1], ix2[q + 2]]; if (!t.every(arm) || !t.some(ins)) continue; tri.push(...t); for (const v of t) if (!ins(v) && !done.has(v)) { done.add(v); const d = ax(v), e = (d <= lo2 ? lo2 : hi2) - d; Q[v * 3] += z.x * e; Q[v * 3 + 1] += z.y * e; Q[v * 3 + 2] += z.z * e; } }
    low(nm + side[0], Uint32Array.from(tri), n, 0.02, ['Prune', 'LockBorder'], Q);
  }
}
fs.writeFileSync('mid/meta.json', JSON.stringify({ frames, inv: inv.map(m => m.map((v, i) => i % 4 < 3 ? v * .01 : v)) }));
