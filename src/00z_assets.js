// =====================================================================  real models: shapes and textures out of 00_models.js
const bytes64 = s => { if (Uint8Array.fromBase64) return Uint8Array.fromBase64(s); const b = atob(s), a = new Uint8Array(b.length); for (let i = 0; i < a.length; i++) a[i] = b.charCodeAt(i); return a; };
const MODEL_RAW = Object.fromEntries(Object.entries(MODEL_BIN).map(([k, s]) => [k, bytes64(s).buffer]));
// Textures are decoded side by side while the page starts, and only sent to the graphics card when something shows them.
const MODEL_MAPS = Object.fromEntries(await Promise.all(Object.entries(MODEL_TEX).map(async ([k, s]) => {
  const gun = k.startsWith('g_'), im = await createImageBitmap(new Blob([bytes64(s)], { type: 'image/webp' }), { imageOrientation: gun ? 'flipY' : 'none', colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
  const t = new THREE.Texture(im); t.flipY = false; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (/_c$|_cyan$|_red$/.test(k)) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return [k, t];
})));
// A shape from the packed file. r: { v, t, pos, nor, uv, index, joint?, weight? }, each [offset, length] or { at, n }.
function assetGeo(file, r) {
  const buf = MODEL_RAW[file], v = (C, a) => Array.isArray(a) ? new C(buf, a[0], a[1]) : new C(buf, a.at, a.n), g = new THREE.BufferGeometry(), p = v(Int16Array, r.pos), P = new Float32Array(p.length);
  for (let i = 0; i < p.length; i++) P[i] = p[i] / 32767 * 2;
  g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(v(Int8Array, r.nor), 3, true));
  g.setAttribute('uv', file === 'guns' || file === 'props' ? new THREE.BufferAttribute(v(Float32Array, r.uv), 2) : new THREE.BufferAttribute(v(Uint16Array, r.uv), 2, true));
  if (r.joint) { g.setAttribute('skinIndex', new THREE.BufferAttribute(v(Uint8Array, r.joint), 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(v(Uint8Array, r.weight), 4, true)); }
  g.setIndex(new THREE.BufferAttribute(v(Uint16Array, r.index), 1)); return g;
}
// Lights that are painted on: where the texture's red channel is set, the surface glows in `glow`.
function glowMask(mat, glow) {
  mat.onBeforeCompile = sh => { sh.uniforms.uGlow = { value: glow }; sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uGlow;').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += uGlow * smoothstep(0.1, 0.9, texture2D(roughnessMap, vRoughnessMapUv).r);'); };
  mat.customProgramCacheKey = () => 'glowMask'; return mat;
}
const REAL_MAT = {};
function realMat(id, fp) {   // a gun's finish; fp: in your own hands
  const k = id + (fp ? '1' : '0'), T = MODEL_MAPS; return REAL_MAT[k] ??= giLit(new THREE.MeshStandardMaterial({ map: T[`g_${id}_c`], normalMap: T[`g_${id}_n`], roughnessMap: T[`g_${id}_o`], metalnessMap: T[`g_${id}_o`], metalness: 0.6, roughness: 1, envMapIntensity: 1.1, color: new THREE.Color().setScalar(fp ? 1.25 : 1.8) }), fp ? { gun: true, off: 0 } : { off: 0.1 });
}
