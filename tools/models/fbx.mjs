import fs from 'fs';
globalThis.window ??= globalThis; globalThis.document ??= { createElementNS: () => ({ addEventListener() {}, removeEventListener() {}, set src(v) {} }) };
const T = await import('three'); const { FBXLoader } = await import('three/examples/jsm/loaders/FBXLoader.js');
export { T };
export const GUNS = { m4: ['M4A1', 'M4A1'], ak: ['AK-47', 'AK47'], suomi: ['Suomi_KP', 'Suomi_KP'], grease: ['GreaseGun', 'Grease_Gun'], shotgun: ['Shotgun', 'Shotgun'], sniper: ['Sniper', 'Sniper'], makarov: ['Pistol_MK', 'Makarov'], luger: ['Luger', 'Luger'], frag: ['FragGrenade', 'FragGrenade'] };
export function load(S, id) {
  const [d, f] = GUNS[id], buf = fs.readFileSync(`${S}/dl/guns2/pack/${d}/${id === 'frag' ? 'FragGrenadeModel' : f}.fbx`); const w = console.warn; console.warn = () => {};
  const g = new FBXLoader().parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), ''); console.warn = w; g.updateMatrixWorld(true); const out = [];
  g.traverse(o => { if (o.isMesh) { const q = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone(); q.applyMatrix4(o.matrixWorld); if (o.matrixWorld.determinant() < 0) throw 'mirrored ' + o.name; q.computeBoundingBox(); out.push({ name: o.name, g: q }); } }); return out;
}
