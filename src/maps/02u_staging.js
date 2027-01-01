// =====================================================================  looks of the staging area (00m_bay.js): a clean white armoury out of Foundry's own parts (Eliot, 2027-01-01; the first, dark one is gone)
// Its walls, ceiling, floor and lamps are Foundry's (02u_foundry.js, so this file comes after it); in the walls' glass chambers stand the game's guns. Closed all round: no sky, no city, no sun.
LOOKS.bay = { ...LOOKS.foundry, at: [0, 2.6, -3], sun: [0xff9b7d, 0] }; PALETTE.bay = PALETTE.foundry; GLOSS.bay = GLOSS.foundry; GRADES.bay = { ...GRADES.foundry, exposure: 1.02 };
const BAY = { guns: [], next: 0 };
// Where a gun lies on its two holders: its underside is measured slice by slice. One holder under the barrel's half, one under the stock, behind the grip, each at the flattest stretch there, as high up as possible: never the magazine, grip or trigger guard; a short gun without a stock lies on its guard bar (Eliot, 2027-01-01: at fixed places they missed some guns).
function bayRests(id, geo) {
  if ((BAY.rests ||= {})[id]) return BAY.rests[id]; const p = geo.attributes.position, ix = geo.index, b = geo.boundingBox, N = 72, L = b.max.z - b.min.z, zAt = i => b.min.z + (i + 0.5) / N * L, low = new Float32Array(N).fill(1e9), x0 = new Float32Array(N).fill(1e9), x1 = new Float32Array(N).fill(-1e9), n = ix ? ix.count : p.count;
  for (let t = 0; t < n; t += 3) { const v = [0, 1, 2].map(c => { const k = ix ? ix.getX(t + c) : t + c; return [p.getX(k), p.getY(k), p.getZ(k)]; }); for (let c = 0; c < 3; c++) { const A = v[c], B = v[(c + 1) % 3], lo = Math.min(A[2], B[2]), hi = Math.max(A[2], B[2]); if (hi - lo < 1e-6) continue;
    for (let i = Math.max(0, Math.ceil((lo - b.min.z) / L * N - 0.5)); i < N && zAt(i) <= hi; i++) { const k = (zAt(i) - A[2]) / (B[2] - A[2]), x = A[0] + (B[0] - A[0]) * k, y = A[1] + (B[1] - A[1]) * k; if (y < low[i]) low[i] = y; x0[i] = Math.min(x0[i], x); x1[i] = Math.max(x1[i], x); } } }
  const H = b.max.y - b.min.y, best = (from, to) => { let at = from, s = 1e9; for (let i = from; i <= to; i++) { const q = low.slice(i - 2, i + 3), lo = Math.min(...q), hi = Math.max(...q); if (hi > 1e8) continue; const v = (hi - lo) / H * 6 - lo / H + Math.abs(i - (from + to) / 2) / N * 0.5; if (v < s) { s = v; at = i; } } return { z: zAt(at), y: Math.min(low[at - 1], low[at], low[at + 1]), x0: x0[at], x1: x1[at] }; };
  return BAY.rests[id] = [best(Math.round(N * 0.14), Math.round(N * 0.42)), H > L * 0.55 ? best(Math.round(N * 0.48), Math.round(N * 0.66)) : best(Math.round(N * 0.85), Math.round(N * 0.95))];
}
// The soldiers' gun paint, brighter: made for the hands of someone in the light, it was nearly black in a case.
function bayGunMat(was) { if (!BAY.gunMat) { const m = BAY.gunMat = was.clone(); m.onBeforeCompile = was.onBeforeCompile; m.customProgramCacheKey = was.customProgramCacheKey; m.color.setScalar(3); } return BAY.gunMat; }
// One chamber: three guns over each other on pegs, in front of a lit back.
function bayChamber(K, mid, r, n, w, v0, v1, zone) {
  const m = fdMat(), at = fdNiche(K, mid, r, n, w, v0, v1, zone, 0.7), ids = Object.keys(WEAPONS).filter(id => WEAPONS[id].slot !== 'pistol' && !WEAPONS[id].fists), face = Math.atan2(n[0], n[2]);
  // Lit from behind, or the dark guns drown in the shade of their own case.
  const h = w / 2 - 0.16, glow = BAY.glow ||= new THREE.MeshBasicMaterial({ color: new THREE.Color(0.13, 0.3, 0.42) }); fdPut(K, glow, [at(-h, v0 + 0.14, -0.69), at(h, v0 + 0.14, -0.69), at(h, v1 - 0.14, -0.69), at(-h, v1 - 0.14, -0.69)], Array(4).fill(n), [[0, 0], [1, 0], [1, 1], [0, 1]]);
  emitLight(V3(...at(-h, v1 - 0.06, -0.08)), V3(...at(h, v1 - 0.06, -0.08)), null, FD_ICE, 0.2, 16, 3);
  for (let i = 0; i < 3; i++) {
    const id = ids[BAY.next++ % ids.length], G = worldGun(id); if (!G?.geo) continue; G.geo[0].computeBoundingBox(); const b = G.geo[0].boundingBox, k = Math.min(1.55, (w - 0.5) / (b.max.z - b.min.z)), y = v0 + 0.36 + i * 0.66, o = at(0, y, -0.36);
    const q = new THREE.Mesh(G.geo[0], G.geo[1]); q.scale.setScalar(k); q.rotation.y = face + Math.PI / 2; q.position.set(...o); q.translateZ(-(b.min.z + b.max.z) / 2 * k); q.translateY(-(b.min.y + b.max.y) / 2 * k); q.castShadow = true; BAY.guns.push(q);
    K.at([mid[0], 0, mid[2]], r, n, 1, 1); q.updateMatrixWorld(true);
    for (const R of bayRests(id, G.geo[0])) { const P = [R.x0, R.x1].map(x => q.localToWorld(V3(x, R.y, R.z))), off = P.map(v => (v.x - mid[0]) * n[0] + (v.z - mid[2]) * n[2]), u = (P[0].x - mid[0]) * r[0] + (P[0].z - mid[2]) * r[2], top = P[0].y, front = Math.max(...off) + 0.012; K.box(m.steel, u - 0.016, u + 0.016, top - 0.028, top, -0.7, front + 0.014, 0.005).box(m.steel, u - 0.016, u + 0.016, top - 0.028, top + 0.03, front, front + 0.014, 0.004).box(m.ink, u - 0.04, u + 0.04, top - 0.055, top + 0.025, -0.7, -0.68, 0.005); }
  }
}
function bayModels(K, X) {
  for (const k of ['cards', 'lamps', 'shells']) fdList[k].length = 0; fdList.tubes = {}; fdList.inlay = {}; BAY.guns.length = BAY.next = 0; const m = fdMat(), Z = 'showroom';
  for (const b of BLOCKS) if (b.kind === '#') fdWall(K, X, b); else if (b.kind === 'P') fdMachine(K, X, b);
  fdLedges(K); fdCeilings(K);
  for (const o of world.mapRoot.children) if (o.material === MAT.deck) o.material = m.floor;
  const slab = instanced(unitBox, m.under, roofSlabs()); slab.userData.model = 'base'; slab.userData.roof = true;
  for (const b of BLOCKS) if (b.kind === '#') fdLid(K, m.soft, blockPoly(b), b.maxy);
  const zOf = gy => gridToWorld(4, gy).z, door = zOf(3.5), back = zOf(12.5);
  for (let i = 0; i < 4; i++) for (const x of [-3.6, 3.6]) fdLamp(K, x, 6, door + 3 + i * 6, 0.7, 4.2, Z, 0.8, 1);
  // The hangar door, shut: two white leaves that meet in a stepped seam, in a frame with a line of light round it.
  const wall = door + 1.5, D = 3.9, T = 4.7; K.at([0, 0, wall], [1, 0, 0], [0, 0, 1], 1, 1).box(m.ink, -D - 0.1, D + 0.1, 0, T + 0.1, 0, 0.05, 0.01);
  for (const s of [-1, 1]) { K.box(m.plain, s * (D + 0.3) - 0.28, s * (D + 0.3) + 0.28, 0, T + 0.56, 0, 0.42, 0.1); fdTube([s * (D + 0.012), 0.12, wall + 0.24], [s * (D + 0.012), T, wall + 0.24], Z, { two: s > 0, n: [-s, 0, 0], w: 0.05 });
    for (const [v0, v1, cut] of [[0.1, 1.5, 0.5], [1.54, 3.1, -0.5], [3.14, T - 0.06, 0.5]]) { const mid = cut * 0.6 + s * 0.025, out = s * (D - 0.05); K.box(m.plain, Math.min(mid, out), Math.max(mid, out), v0, v1, 0.04, 0.2, 0.05); }
    K.box(m.satin, s * 2.1 - 0.95, s * 2.1 + 0.95, 1.86, 2.78, 0.19, 0.225, 0.03); for (let i = 0; i < 5; i++) K.box(m.ink, s * 2.1 - 0.8, s * 2.1 + 0.8, 1.98 + i * 0.15, 2.03 + i * 0.15, 0.22, 0.23, 0.002); }
  K.box(m.plain, -D - 0.02, D + 0.02, T, T + 0.56, 0, 0.42, 0.1); fdTube([-D, T - 0.012, wall + 0.24], [D, T - 0.012, wall + 0.24], Z, { n: [0, -1, 0], w: 0.05 });
  // On the work benches: a gun laid down, its case open beside the bench. Along the walls: ammunition cases.
  const ids = ['longbow', 'cyclone', 'ember']; let g = 0;
  for (const b of BLOCKS) if (b.kind === 'c') { const G = worldGun(ids[g++ % ids.length]), x = (b.minx + b.maxx) / 2, z = (b.minz + b.maxz) / 2; if (!G?.geo) continue; G.geo[0].computeBoundingBox(); const B = G.geo[0].boundingBox, q = new THREE.Mesh(G.geo[0], G.geo[1]); q.scale.setScalar(1.25); q.rotation.set(0, 1.25, Math.PI / 2, 'YXZ'); q.position.set(x, b.maxy - B.min.x * 1.25 + 0.005, z); q.translateZ(-(B.min.z + B.max.z) / 2 * 1.25); q.castShadow = true; BAY.guns.push(q); }
  const box = (x, y, z, w, h, d, two) => { K.at([x, y, z], [1, 0, 0], [0, 0, 1], 1, 1).box(m.plain, -w / 2, w / 2, 0.03, h * 0.62, -d / 2, d / 2, 0.04).box(m.ink, -w / 2 + 0.02, w / 2 - 0.02, 0, h - 0.02, -d / 2 + 0.02, d / 2 - 0.02, 0.01).box(m.satin, -w / 2, w / 2, h * 0.7, h, -d / 2, d / 2, 0.04); for (const k of [-0.28, 0.28]) K.box(m.steel, w * k - 0.05, w * k + 0.05, h * 0.5, h * 0.8, d / 2 - 0.01, d / 2 + 0.015, 0.006).box(m.steel, -w / 2 - 0.015, -w / 2 + 0.01, h * 0.5, h * 0.8, d * k - 0.05, d * k + 0.05, 0.006); fdTube([x - w / 2, y + h * 0.66, z + d / 2 - 0.012], [x + w / 2, y + h * 0.66, z + d / 2 - 0.012], Z, { two, w: 0.018, lit: false, mirror: false }); fdTube([x + w / 2 - 0.012, y + h * 0.66, z - d / 2], [x + w / 2 - 0.012, y + h * 0.66, z + d / 2], Z, { two, w: 0.018, lit: false, mirror: false }); };
  for (const [x, y, z, w, h, d, two] of [[-6.7, 0, door + 2.5, 1, 0.55, 1.3], [-6.72, 0.55, door + 2.4, 0.9, 0.42, 1], [-5.5, 0, door + 2.1, 0.8, 0.42, 0.7, 1], [6.6, 0, door + 9.4, 1.1, 0.6, 1.4, 1], [6.65, 0.6, door + 9.3, 0.9, 0.42, 1]]) box(x, y, z, w, h, d, two);
  // Lines of light in the floor: two that lead to the door, as in Foundry's halls.
  const lay = (a, b, two) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]); (fdList.inlay[Z + (two ? '2' : '')] ||= { zone: Z, two, l: [] }).l.push([(a[0] + b[0]) / 2, 0.004, (a[1] + b[1]) / 2, L, 0.012, 0.045, -Math.atan2(b[1] - a[1], b[0] - a[0])]); emitLight(V3(a[0], 0, a[1]), V3(b[0], 0, b[1]), null, two ? FD_ZONE[Z].two : FD_ZONE[Z].neon, 0.1, 2, 1, true); };
  for (const s of [-1, 1]) for (const d of [0, 0.3]) lay([s * (3 + d), wall + 0.5], [s * (3 + d), back - 1.5], s > 0);
}
function* bayScenery() {
  // Equal guns in one go.
  for (const geo of new Set(BAY.guns.map(q => q.geometry))) { const L = BAY.guns.filter(q => q.geometry === geo), I = new THREE.InstancedMesh(geo, bayGunMat(L[0].material), L.length); L.forEach((q, i) => { q.updateMatrix(); I.setMatrixAt(i, q.matrix); }); mapAdd(I); }
  fdTubes(fdList.tubes); fdTubes(fdList.inlay, true); fdMirrors(); if (PHONE) { fdGlossMap(); fdLampMap(); }
}
THEMES.bay = { look: 'bay', plain: true, trim: false, sky: false, zone: 'showroom', chamber: bayChamber, niche: s => Math.abs(s.n[2]) < 0.5 || s.mid[1] < 0 && Math.abs(s.mid[0]) > 4.6, models: bayModels, pod: fdPod, signs() {}, scenery: bayScenery, update: THEMES.foundry.update };
