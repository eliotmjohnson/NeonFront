import { MeshoptSimplifier as M } from 'meshoptimizer'; import fs from 'fs'; await M.ready;
export const V3 = (T, a) => new T.Vector3(...a);
// geometry (non-indexed, three) -> welded, quantised arrays in the shared binary file
export class Bin { constructor() { this.c = []; this.off = 0; } put(a) { const b = Buffer.from(a.buffer, a.byteOffset, a.byteLength), pad = (4 - b.length % 4) % 4, o = [this.off, a.length]; this.c.push(b, Buffer.alloc(pad)); this.off += b.length + pad; return o; } save(f) { fs.writeFileSync(f, Buffer.concat(this.c)); } }
export function weld(list) {   // list of {p,n,u} flat arrays
  const key = new Map(), P = [], N = [], U = [], I = [];
  for (const g of list) for (let i = 0; i < g.p.length / 3; i++) { const p = [g.p[i * 3], g.p[i * 3 + 1], g.p[i * 3 + 2]], n = [g.n[i * 3], g.n[i * 3 + 1], g.n[i * 3 + 2]], u = g.u ? [g.u[i * 2], g.u[i * 2 + 1]] : [0, 0], k = p.map(v => Math.round(v * 2e4)) + '|' + n.map(v => Math.round(v * 60)) + '|' + u.map(v => Math.round(v * 8192)); let j = key.get(k); if (j === undefined) { j = P.length / 3; key.set(k, j); P.push(...p); N.push(...n); U.push(...u); } I.push(j); }
  return { P: Float32Array.from(P), N, U, I: Uint32Array.from(I) };
}
export function pack(bin, w, tris) {
  let I = w.I; if (tris && I.length / 3 > tris) { const at = new Float32Array(w.P.length / 3 * 5); for (let i = 0; i < w.P.length / 3; i++) at.set([w.N[i * 3], w.N[i * 3 + 1], w.N[i * 3 + 2], w.U[i * 2], w.U[i * 2 + 1]], i * 5); I = M.simplifyWithAttributes(I, w.P, 3, at, 5, [.2, .2, .2, .4, .4], null, tris * 3, 0.1, ['Permissive', 'Prune'])[0]; }
  const m = new Map(), o = [], ii = Uint16Array.from(I, v => { if (!m.has(v)) { m.set(v, o.length); o.push(v); } return m.get(v); }); if (o.length > 65535) throw 'too many';
  const p = new Int16Array(o.length * 3), n = new Int8Array(o.length * 3), u = new Float32Array(o.length * 2);
  o.forEach((v, i) => { for (let c = 0; c < 3; c++) { p[i * 3 + c] = Math.round(w.P[v * 3 + c] / 2 * 32767); n[i * 3 + c] = Math.round(w.N[v * 3 + c] * 127); } u[i * 2] = w.U[v * 2]; u[i * 2 + 1] = w.U[v * 2 + 1]; });
  return { v: o.length, t: ii.length / 3, pos: bin.put(p), nor: bin.put(n), uv: bin.put(u), index: bin.put(ii) };
}
