// =====================================================================  real models: shapes and textures out of 00_models.js
const bytes64 = s => { if (Uint8Array.fromBase64) return Uint8Array.fromBase64(s); const b = atob(s), a = new Uint8Array(b.length); for (let i = 0; i < a.length; i++) a[i] = b.charCodeAt(i); return a; };
const MODEL_RAW = Object.fromEntries(Object.entries(MODEL_BIN).map(([k, s]) => [k, bytes64(s).buffer]));
// Textures are decoded side by side while the page starts, and only sent to the graphics card when something shows them.
const MODEL_MAPS = Object.fromEntries(await Promise.all(Object.entries(MODEL_TEX).map(async ([k, s]) => {
  const im = await createImageBitmap(new Blob([bytes64(s)], { type: 'image/webp' }), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
  const t = new THREE.Texture(im); t.flipY = false; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (/_c$/.test(k)) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return [k, t];
})));
// A shape from the packed file. r: { v, t, pos, nor, uv, index }, each [offset, length] or { at, n }.
function assetGeo(file, r) {
  const buf = MODEL_RAW[file], v = (C, a) => Array.isArray(a) ? new C(buf, a[0], a[1]) : new C(buf, a.at, a.n), g = new THREE.BufferGeometry(), p = v(Int16Array, r.pos), P = new Float32Array(p.length);
  for (let i = 0; i < p.length; i++) P[i] = p[i] / 32767 * 2;
  g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(v(Int8Array, r.nor), 3, true));
  g.setAttribute('uv', new THREE.BufferAttribute(v(Float32Array, r.uv), 2));
  g.setIndex(new THREE.BufferAttribute(v(Uint16Array, r.index), 1)); return g;
}
