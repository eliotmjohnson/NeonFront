// =====================================================================  Dreadnought: inside the warship over Zenith
// Layout: 00m_dreadnought.js. Armour plates with cut corners between heavy ribs, bulkhead doors, pipes, screens; red light at the bridge end (north), cyan at
// engineering (south), violet in the hangar between them. Everything here is looks only and keeps to the solid shapes; above 5 m, out of reach, things may stand free.
PALETTE.dreadnought = { wall: 0x59627f, tower: 0x465069, plat: 0x687292, cover: 0x5c647c };
GLOSS.dreadnought = 0.45;
GRADES.dreadnought = { exposure: 1.220, contrast: 1.13, sat: 1.14, shadow: [0.80, 0.90, 1.18], light: [1.07, 1.0, 0.95], vig: 0.2, grain: 0.012, shafts: 0.003 };
LOOKS.dreadnought = { env: 'space', at: [0, 3.5, 9], envK: 1.4, hemi: [0x7f8bc4, 0x1c1733, 0.62], sun: [0xfff1df, 4.2], rim: 0, bloom: 0.5, fog: 0.0012, deck: [1, 0.42], metal: 1, lamp: 0, bounce: [0xfff1df, 0], fill: [0.05, 0.05, 0.11], planet: true, planetC: [0.5, 0.75, 1.5], void: [0.12, 0.16, 0.34] };

const DN = {
  zone: y => (y < 12.5 ? 0 : y > 24.5 ? 2 : 1),   // 0 the bridge end, 1 the hangar, 2 engineering
  glow: () => [NEON.red, NEON.violet, NEON.cyan],
  ship: DN_SHIP,
  spin: [],
};
// ---- materials: scanned steel by position in the world, so the plates themselves (all modelled) make the pattern
function dnMat() {
  return dnMat.m ||= (() => {
    const steel = (color, metalness, roughness, o = {}) => giLit(worn(new THREE.MeshStandardMaterial({ color, metalness, roughness, ...o }), { paint: 'wall', turn: '', scan: 'steel' }), { world: true });
    const deck = layer(giLit(worn(new THREE.MeshStandardMaterial({ ...paintSurface(1024, 211, P => {   // the floor: steel plates, two of them with raised tread, a slot for cables
      P.panel(0, 0, 1, 0.5, { stuff: 'metal', color: 'rgb(70,73,90)', dirt: 26, lift: 165 }); P.panel(0, 0.5, 0.5, 0.5, { stuff: 'metal', color: 'rgb(66,69,86)', dirt: 26, lift: 160 }); P.panel(0.5, 0.5, 0.5, 0.5, { stuff: 'metal', color: 'rgb(60,63,79)', dirt: 26, lift: 160 });
      const tread = (x0, y0, w, h) => { const n = Math.round(w / 0.026), m = Math.round(h / 0.026); for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const px = (x0 + (i + 0.5) * w / n) * P.size, py = (y0 + (j + 0.5) * h / m) * P.size, a = (i + j) % 2 ? 0.78 : -0.78; for (const [g, f] of [[P.H, 'rgb(215,215,215)'], [P.C, 'rgba(170,174,195,.16)'], [P.R, 'rgb(104,104,104)']]) { g.save(); g.translate(px, py); g.rotate(a); g.fillStyle = f; g.beginPath(); g.ellipse(0, 0, 8.5 * P.u, 2.7 * P.u, 0, 0, 7); g.fill(); g.restore(); } } };
      tread(0.53, 0.53, 0.44, 0.44); P.recess(0.05, 0.03, 0.9, 0.012, 0.6); P.recess(0.05, 0.458, 0.9, 0.012, 0.6); P.scratches(110); P.dents(8);
    }, { bump: 1.7, stuff: 'comp' }), metalness: 0.8, roughness: 0.72 }), { paint: 'deck', turn: 'any', scan: 'floor' }), { world: true, floor: true }), -4);   // behind everything that lies on it, like the other maps' floors
    const screens = canvasTex(1024, (g, s) => {   // four data screens, each 512 x 256 (two rows used twice as wide): ship, chart, reactor, readings
      const r = seeded(77), H = s / 4; g.fillStyle = '#05060d'; g.fillRect(0, 0, s, s); g.lineJoin = 'round';
      const cell = (k, c, fn) => { const y = k * H; g.save(); g.beginPath(); g.rect(0, y, s, H); g.clip(); const q = g.createLinearGradient(0, y, 0, y + H); q.addColorStop(0, `rgba(${c},.16)`); q.addColorStop(1, `rgba(${c},.05)`); g.fillStyle = q; g.fillRect(0, y, s, H); g.strokeStyle = `rgba(${c},.13)`; g.lineWidth = 1; for (let x = 0; x <= s; x += 32) { g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + H); g.stroke(); } for (let v = 0; v <= H; v += 32) { g.beginPath(); g.moveTo(0, y + v); g.lineTo(s, y + v); g.stroke(); }
        g.strokeStyle = `rgb(${c})`; g.fillStyle = `rgb(${c})`; g.lineWidth = 3; fn(y); g.strokeStyle = `rgba(${c},.8)`; g.lineWidth = 6; g.strokeRect(5, y + 5, s - 10, H - 10); g.restore(); };
      const rows = (x, y, w, n, c) => { for (let i = 0; i < n; i++) { g.fillStyle = `rgba(${c},${0.35 + r() * 0.6})`; g.fillRect(x, y + i * 17, w * (0.3 + 0.7 * r()), 7); } };
      cell(0, '255,96,120', y => { g.beginPath(); for (const [a, b] of [[250, 128], [330, 92], [560, 84], [700, 100], [760, 128], [700, 156], [560, 172], [330, 164], [250, 128]]) g.lineTo(a, y + b); g.stroke(); g.strokeRect(400, y + 104, 110, 48); g.beginPath(); g.moveTo(300, y + 128); g.lineTo(740, y + 128); g.stroke(); rows(40, y + 40, 160, 11, '255,96,120'); rows(820, y + 40, 160, 11, '255,150,165'); g.font = '700 22px "Chakra Petch", sans-serif'; g.fillText('DN-01  HULL STATUS', 400, y + 44); });
      cell(1, '190,140,255', y => { for (const q of [34, 62, 92]) { g.beginPath(); g.ellipse(512, y + 128, q * 2.4, q, 0, 0, 7); g.stroke(); } g.beginPath(); g.arc(512, y + 128, 16, 0, 7); g.fill(); for (let i = 0; i < 26; i++) { g.beginPath(); g.arc(250 + r() * 520, y + 30 + r() * 196, 2 + r() * 4, 0, 7); g.fill(); } rows(40, y + 40, 150, 11, '190,140,255'); rows(830, y + 40, 150, 11, '110,220,255'); });
      cell(2, '90,225,255', y => { for (let i = 0; i < 6; i++) { const x = 60 + i * 155, v = 0.35 + 0.6 * r(); g.lineWidth = 10; g.strokeStyle = 'rgba(90,225,255,.25)'; g.beginPath(); g.arc(x + 60, y + 120, 52, 2.4, 7.0); g.stroke(); g.strokeStyle = i === 3 ? 'rgb(255,120,90)' : 'rgb(90,225,255)'; g.beginPath(); g.arc(x + 60, y + 120, 52, 2.4, 2.4 + 4.6 * v); g.stroke(); g.font = '700 26px "Chakra Petch", sans-serif'; g.textAlign = 'center'; g.fillText(String(Math.round(v * 100)), x + 60, y + 130); rows(x + 20, y + 196, 80, 2, '90,225,255'); } });
      cell(3, '130,160,255', y => { for (let k = 0; k < 3; k++) { g.beginPath(); for (let i = 0; i <= 90; i++) g.lineTo(40 + i * 7, y + 66 + k * 62 - Math.sin(i * (0.2 + k * 0.13) + k) * 14 * r() - (i % 23 === 7 ? 26 : 0)); g.stroke(); } for (let i = 0; i < 9; i++) { const h = 40 + r() * 150; g.fillStyle = i === 5 ? 'rgb(255,110,140)' : 'rgba(130,160,255,.75)'; g.fillRect(730 + i * 28, y + 226 - h, 17, h); } });
    });
    const marks = canvasTex(1024, (g, s) => {   // lettering painted on walls and floor, eight lines
      g.clearRect(0, 0, s, s); g.fillStyle = '#fff'; g.textBaseline = 'middle'; g.font = '700 96px "Helvetica Neue", Arial, sans-serif'; g.letterSpacing = '10px';
      ['HANGAR 04', 'BRIDGE', 'REACTOR', 'ARMOURY', 'DECK 7', 'CREW', 'DN-01', '04'].forEach((t, i) => g.fillText(t, 14, 64 + i * 128));
      g.globalCompositeOperation = 'destination-out'; const r = seeded(5); for (let i = 0; i < 2600; i++) { g.globalAlpha = 0.25 + r() * 0.6; const q = r() * r() * 5; g.fillRect(r() * s, r() * s, 1 + q, 1 + q * r()); }
    });
    const room = canvasTex(512, (g, s) => {   // a lit control room behind glass, seen from below: ceiling lamps, racks, people at their desks
      const q = g.createLinearGradient(0, 0, 0, s); q.addColorStop(0, '#8a6038'); q.addColorStop(0.45, '#c08a52'); q.addColorStop(1, '#4a2f26'); g.fillStyle = q; g.fillRect(0, 0, s, s); const r = seeded(31); g.fillStyle = '#ffe9c4'; for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(30 + i * 128, 26); g.lineTo(104 + i * 128, 26); g.lineTo(92 + i * 128, 66); g.lineTo(44 + i * 128, 66); g.fill(); }
      for (let i = 0; i < 9; i++) { const x = i * 58 + r() * 16, h = 150 + r() * 130; g.fillStyle = `rgba(38,24,26,${0.45 + r() * 0.35})`; g.fillRect(x, s - 90 - h, 44, h + 90); for (let k = 0; k < 9; k++) if (r() < 0.6) { g.fillStyle = ['#7fe6ff', '#ff6a86', '#ffd28a'][r() * 3 | 0]; g.fillRect(x + 6 + r() * 26, s - 84 - h + k * 18, 7, 4); } }
      g.fillStyle = '#120c12'; g.fillRect(0, s - 96, s, 96); for (const x of [120, 338, 410]) { g.beginPath(); g.arc(x, s - 178, 23, 0, 7); g.fill(); g.beginPath(); g.roundRect(x - 40, s - 152, 80, 90, 22); g.fill(); } g.fillStyle = '#69d9f2'; for (const x of [36, 210, 462]) g.fillRect(x, s - 128, 54, 34);
    });
    const hazard = canvasTex(256, (g, s) => { g.fillStyle = '#a8801f'; g.fillRect(0, 0, s, s); g.fillStyle = '#17161a'; for (let x = -s; x < s * 2; x += s / 2) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x + s / 4, 0); g.lineTo(x + s / 4 - s, s); g.lineTo(x - s, s); g.fill(); } const r = seeded(9); for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(110,108,112,${0.3 + r() * 0.5})`; g.fillRect(r() * s, r() * s, 1 + r() * 7, 1 + r() * 4); } });
    const grate = canvasTex(256, (g, s) => { g.fillStyle = '#0a0a10'; g.fillRect(0, 0, s, s); for (let i = 0; i < 16; i++) { const l = g.createLinearGradient(0, i * 16, 0, i * 16 + 6); l.addColorStop(0, '#b9bccb'); l.addColorStop(1, '#53566a'); g.fillStyle = l; g.fillRect(0, i * 16, s, 5); } g.fillStyle = '#8d90a4'; for (let i = 0; i < 4; i++) g.fillRect(i * 64, 0, 7, s); });
    const lit = (o, off = 0.2) => giLit(new THREE.MeshStandardMaterial(o), { off });
    return { skin: steel(0xffffff, 0.5, 0.55, { vertexColors: true }), light: layer(new THREE.MeshBasicMaterial({ vertexColors: true }), 7), A: steel(0x5d6482, 0.5, 0.56), B: steel(0x40465f, 0.5, 0.62), C: steel(0x7c83a2, 0.55, 0.5), rib: layer(steel(0x2c3044, 0.6, 0.55), 3.1), red: steel(0x7d1c33, 0.35, 0.55), teal: steel(0x125a6b, 0.35, 0.55), hull: steel(0x8a90aa, 0.6, 0.42), deck,
      haz: lit({ map: hazard, metalness: 0.3, roughness: 0.6 }), grate: lit({ map: grate, metalness: 0.7, roughness: 0.5, normalMap: MODEL_MAPS.s_steel_n, normalScale: new THREE.Vector2(0.3, 0.3) }),
      canopy: layer(lit({ color: 0x140f24, metalness: 0.9, roughness: 0.08, envMapIntensity: 1.6 }), 3), back: layer(lit({ color: 0x0d0e16, metalness: 0.2, roughness: 0.9, envMapIntensity: 0.3 }), -3),
      mark: lit({ map: marks, color: 0xb9bdd2, transparent: true, depthWrite: false, metalness: 0.1, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), paint: lit({ color: 0xa8801f, metalness: 0.1, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
      room: new THREE.MeshBasicMaterial({ map: room, color: new THREE.Color(1.1, 1.1, 1.1) }), screen: new THREE.MeshBasicMaterial({ map: screens, color: new THREE.Color(1.35, 1.35, 1.35) }), glow: DN.glow().map(c => neonMat(c, 3.4)), soft: DN.glow().map(c => neonMat(c, 1.2)), lamp: neonMat(new THREE.Color(0.86, 0.88, 1), 4.2), amber: neonMat(NEON.orange, 3) };
  })();
}

// All paints share one material and all lights another, with their colours in the mesh: about a third fewer draw calls.
function dnMerge(K) {
  const M = dnMat(), m = modelMat(), to = new Map(); for (const k of ['A', 'B', 'C', 'rib', 'red', 'teal', 'hull']) to.set(M[k], [M.skin, M[k].color]); for (const q of [...M.glow, ...M.soft, M.lamp]) to.set(q, [M.light, q.color]); for (const q of [m.dark, m.gap]) to.set(q, [M.back, null]);
  const old = K.b, was = K.geometries; K.geometries = function () {
    const out = new Map(); for (const [mat, sets] of old) { const [goal, c] = to.get(mat) || [mat, null]; if (!out.has(goal)) out.set(goal, new Map()); const G = out.get(goal);
      for (const [key, d] of sets) { let e = G.get(key); if (!e) G.set(key, e = { p: [], n: [], u: [], i: [], c: [] }); const base = e.p.length / 3; for (const k of ['p', 'n', 'u']) for (const v of d[k]) e[k].push(v); for (const v of d.i) e.i.push(v + base); if (c) for (let i = 0; i < d.p.length; i += 3) e.c.push(c.r, c.g, c.b); } }
    const colours = []; for (const G of out.values()) for (const e of G.values()) colours.push(e.c); this.b = out; const l = [...was.call(this)]; this.b = old; l.forEach(([, g], i) => { if (colours[i].length) g.setAttribute('color', new THREE.Float32BufferAttribute(colours[i], 3)); }); return l;
  };
}

// ---- building blocks
// A raised armour plate with its corners cut at 45 degrees (cuts: 1 bottom left, 2 bottom right, 4 top right, 8 top left) and a worn, bevelled edge.
function dnPlate(K, mat, u0, u1, v0, v1, n0, n1, c = 0.12, cuts = 15, b = 0.016) {
  if (u1 - u0 < 0.05 || v1 - v0 < 0.05) return K; c = Math.min(c, (u1 - u0) * 0.45, (v1 - v0) * 0.45);
  const ring = d => { const [a, e, f, h] = [u0 + d, u1 - d, v0 + d, v1 - d], k = c - d * 0.586, o = []; if (cuts & 1) o.push([a, f + k], [a + k, f]); else o.push([a, f]); if (cuts & 2) o.push([e - k, f], [e, f + k]); else o.push([e, f]); if (cuts & 4) o.push([e, h - k], [e - k, h]); else o.push([e, h]); if (cuts & 8) o.push([a + k, h], [a, h - k]); else o.push([a, h]); return o; };
  const P = ring(0), I = ring(b), S = Math.SQRT1_2; K.put(mat, I.map(([x, y]) => [x, y, n1]), [0, 0, 1]);
  for (let i = 0; i < P.length; i++) { const j = (i + 1) % P.length, [p, q] = [P[i], P[j]], l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (l < 1e-4) continue; const nx = (q[1] - p[1]) / l, ny = -(q[0] - p[0]) / l; K.put(mat, [[...p, n1 - b], [...q, n1 - b], [...I[j], n1], [...I[i], n1]], [nx * S, ny * S, S]); if (n1 - b > n0 + 0.01) K.put(mat, [[...p, n0], [...q, n0], [...q, n1 - b], [...p, n1 - b]], [nx, ny, 0]); }
  return K;
}
// A picture on a face: part [s0, t0, s1, t1] of the texture (t from the bottom).
function dnPic(K, mat, u0, u1, v0, v1, n, [s0, t0, s1, t1]) {
  const was = [K.uw, K.vh, K.vMap]; K.uw = K.vh = 1; K.vMap = null; K.put(mat, [[u0, v0, n], [u1, v0, n], [u1, v1, n], [u0, v1, n]], [0, 0, 1]);
  [K.uw, K.vh, K.vMap] = was; const key = K.whole ? 0 : Math.floor(K.o[0] / MODEL.chunk) * 64 + Math.floor(K.o[2] / MODEL.chunk), U = K.b.get(mat).get(key).u, a = U.length - 8; [s0, t0, s1, t0, s1, t1, s0, t1].forEach((v, i) => { U[a + i] = v; }); return K;
}
const dnScreen = k => [0, 1 - (k + 1) / 4, 1, 1 - k / 4], dnWord = (i, w) => [0, 1 - (i + 0.92) / 8, w, 1 - (i + 0.08) / 8];
// A plain box standing in the world, all faces (skip: any of 't', 'b' left out).
function dnBox(K, mat, x0, x1, y0, y1, z0, z1, skip = '') {
  K.at([x0, 0, z0], [1, 0, 0], [0, 0, 1], 3, 3); const X = x1 - x0, Z = z1 - z0;
  K.put(mat, [[0, y0, Z], [X, y0, Z], [X, y1, Z], [0, y1, Z]], [0, 0, 1]).put(mat, [[0, y0, 0], [X, y0, 0], [X, y1, 0], [0, y1, 0]], [0, 0, -1]).put(mat, [[X, y0, 0], [X, y0, Z], [X, y1, Z], [X, y1, 0]], [1, 0, 0]).put(mat, [[0, y0, 0], [0, y0, Z], [0, y1, Z], [0, y1, 0]], [-1, 0, 0]);
  if (!skip.includes('b')) K.put(mat, [[0, y0, 0], [X, y0, 0], [X, y0, Z], [0, y0, Z]], [0, -1, 0], [0]); if (!skip.includes('t')) K.put(mat, [[0, y1, 0], [X, y1, 0], [X, y1, Z], [0, y1, Z]], [0, 1, 0], [0]);
}
// A line of light along the face, set in a dark channel; it lights the room.
function dnStrip(K, z, u0, u1, v, k = 1) {
  const M = dnMat(), D = modelMat().dark, { o, r, n } = K; K.box(D, u0, u1, v - 0.075, v - 0.03, -0.05, 0.035, 0.008).box(D, u0, u1, v + 0.03, v + 0.075, -0.05, 0.035, 0.008).flat(D, u0, u1, v - 0.03, v + 0.03, -0.02).flat(M.glow[z], u0 + 0.05, u1 - 0.05, v - 0.02, v + 0.02, -0.012);
  const at = u => V3(o[0] + r[0] * u, o[1] + v, o[2] + r[2] * u); emitLight(at(u0), at(u1), V3(...n), DN.glow()[z], 0.14, 26 * k, 13);
}

// ---- walls up to the ceiling of a room (h: how much of them shows above the floor)
function dnWall(K, X, x, y, A, B, h, z) {
  const M = dnMat(), m = modelMat(), S = m.steel, D = m.dark, i = MODEL.in, w = B - A, q0 = cellRnd(x * 1.7 + K.n[0], y * 1.3 + K.n[2] * 3, 5), q = z === 2 && q0 < 0.2 ? 0.42 + q0 * 0.9 : q0, sv = h - 0.42, top = sv - 0.13;
  K.flat(M.back, A - 0.03, B + 0.03, 0, h, -i).box(D, A, B, 0, 0.13, -i, 0.03, 0.008); dnStrip(K, z, A, B, sv); K.box(M.rib, A, B, sv + 0.1, h, -i, 0.03, 0.02);
  if (w < 1.9) { dnPlate(K, M.A, A + 0.03, B - 0.03, 0.17, 1.3, -i, 0.01, 0.1); K.box(M.rib, A, B, 1.33, 1.43, -i, 0.035); return dnPlate(K, M.B, A + 0.03, B - 0.03, 1.46, top, -i, 0.006, 0.1); }
  // Heavy ribs at the joints between cells, bolted to the frame behind.
  for (const [a, b] of [[A, A + 0.15], [B - 0.15, B]]) { K.box(M.rib, a, b, 0.13, sv - 0.09, -i, 0.045, 0.028); for (const v of [0.3, 1.38, 2.4]) if (v < top) X.bolt(S, (a + b) / 2, v, 0.045, 0.02, 0.012); }
  const a = A + 0.17, b = B - 0.17, c = (a + b) / 2, mid = 1.38;
  const rail = () => K.box(M.rib, a, b, mid - 0.07, mid + 0.07, -i, 0.028, 0.02).box(S, a + 0.1, b - 0.1, mid - 0.012, mid + 0.012, 0.028, 0.036, 0.003);
  const bolts = (u0, u1, v0, v1, n) => { for (const u of [u0 + 0.14, u1 - 0.14]) for (const v of [v0 + 0.06, v1 - 0.06]) X.bolt(S, u, v, n, 0.013); };
  const plate = (mat, u0, u1, v0, v1, n = 0.012, k = 0.13, cuts = 15) => { dnPlate(K, mat, u0, u1, v0, v1, -i, n, k, cuts); bolts(u0, u1, v0, v1, n); };
  const lower = () => { plate(M.A, a, b, 0.17, mid - 0.09); dnPlate(K, M.B, a + 0.3, b - 0.3, 0.42, mid - 0.32, 0.012, 0.03, 0.1); };
  if (q < 0.26) { lower(); rail(); plate(M.A, a, c - 0.01, mid + 0.09, top, 0.012, 0.14, 9); plate(M.A, c + 0.01, b, mid + 0.09, top, 0.012, 0.14, 6); }
  else if (q < 0.42) {   // a screen over a keyboard shelf
    lower(); rail(); const v0 = mid + 0.12, v1 = Math.min(top - 0.02, v0 + 0.95); dnPlate(K, M.rib, a, b, v0 - 0.02, v1 + 0.04, -i, -0.005, 0.12); K.flat(D, a + 0.1, b - 0.1, v0 + 0.05, v1 - 0.03, 0); dnPic(K, M.screen, a + 0.14, b - 0.14, v0 + 0.09, v1 - 0.07, 0.004, dnScreen((z === 0 ? [0, 1, 3] : z === 2 ? [2, 3, 1] : [3, 1, 0])[((x * 5 + y * 7) % 3 + 3) % 3]));
    if (top - v1 > 0.3) plate(M.B, a, b, v1 + 0.07, top); const { o, r, n } = K, at = u => V3(o[0] + r[0] * u, o[1] + (v0 + v1) / 2, o[2] + r[2] * u); emitLight(at(a + 0.3), at(b - 0.3), V3(...n), DN.glow()[z].clone().lerp(new THREE.Color(1, 1, 1), 0.25), 0.7, 3, 6);
  } else if (q < 0.6) {   // risers: pipes the height of the wall, clamped in an open bay beside a plate
    const s = q < 0.51, u0 = s ? a : b - 1.15, u1 = s ? a + 1.15 : b, p0 = s ? u1 + 0.02 : a, p1 = s ? b : u0 - 0.02; plate(M.A, p0, p1, 0.17, mid - 0.09); K.box(M.rib, p0, p1, mid - 0.07, mid + 0.07, -i, 0.028, 0.02); plate(M.B, p0, p1, mid + 0.09, top);
    for (const [u, rad, t] of [[0.17, 0.07, M.C], [0.4, 0.07, M.C], [0.6, 0.045, M.red], [0.76, 0.045, S], [0.92, 0.06, M.B], [1.05, 0.025, S]]) K.pipe(t, 'v', 0.13, top + 0.03, u0 + u, -0.03, rad, 10);
    for (let v = 0.5; v < top; v += 0.95) { K.box(M.rib, u0 + 0.04, u1 - 0.04, v, v + 0.07, -i, 0.045, 0.01); for (const u of [0.28, 0.68]) X.bolt(S, u0 + u, v + 0.035, 0.045); }
  } else if (q < 0.74) {   // air: louvres low down, a plate with a grab rail above
    K.flat(m.gap, a, b, 0.17, mid - 0.09, -i + 0.003).louvre(M.C, a + 0.08, b - 0.08, 0.26, mid - 0.18, -i + 0.004, 0.006, 9); K.frame(M.rib, a, b, 0.17, mid - 0.09, 0.08, -i, 0.022); rail(); plate(M.A, a, b, mid + 0.09, top); dnPlate(K, M.B, a + 0.22, b - 0.22, mid + 0.32, top - 0.22, 0.012, 0.03, 0.12);
  } else if (q < 0.88) {   // a pressure hatch: eight-sided door, hinges, a wheel
    const u0 = c - 0.62, u1 = c + 0.62, v1 = Math.min(2.42, top); plate(M.A, a, u0 - 0.03, 0.17, top, 0.012, 0.12, 9); plate(M.A, u1 + 0.03, b, 0.17, top, 0.012, 0.12, 6); if (top - v1 > 0.15) plate(M.B, u0, u1, v1 + 0.03, top);
    dnPlate(K, M.rib, u0, u1, 0.17, v1, -i, 0.02, 0.26); dnPlate(K, M.C, u0 + 0.1, u1 - 0.1, 0.27, v1 - 0.1, 0.0, 0.036, 0.24); dnPlate(K, M.B, u0 + 0.24, u1 - 0.24, 0.42, 1.0, 0.036, 0.045, 0.1);
    const R = 0.17, vc = 1.42; for (let k = 0; k < 12; k++) { const t0 = k / 12 * 6.2832, t1 = (k + 1) / 12 * 6.2832, P = (t, d) => [c + Math.cos(t) * (R + d), vc + Math.sin(t) * (R + d)], t = (t0 + t1) / 2; K.put(S, [[...P(t0, -0.018), 0.045], [...P(t1, -0.018), 0.045], [...P(t1, 0.018), 0.045], [...P(t0, 0.018), 0.045]], [0, 0, 1]).put(S, [[...P(t0, 0.018), 0.036], [...P(t1, 0.018), 0.036], [...P(t1, 0.018), 0.045], [...P(t0, 0.018), 0.045]], [Math.cos(t), Math.sin(t), 0]); }
    K.box(S, c - 0.16, c + 0.16, vc - 0.012, vc + 0.012, 0.036, 0.043, 0).box(S, c - 0.012, c + 0.012, vc - 0.16, vc + 0.16, 0.036, 0.043, 0); for (const v of [0.62, 2.0]) K.pipe(S, 'v', v - 0.09, v + 0.09, u0 + 0.07, 0.02, 0.025, 8); K.flat(M.glow[z], c - 0.2, c + 0.2, v1 - 0.075, v1 - 0.05, 0.021);
  } else { lower(); rail(); plate(M.B, a, b, mid + 0.09, top); POWER_AT.push([K.o[0] + K.r[0] * (c - 0.4) + K.n[0] * -0.001, K.o[1] + mid + 0.55, K.o[2] + K.r[2] * (c - 0.4) + K.n[2] * -0.001, 1, 1, 1, Math.atan2(K.n[0], K.n[2])]); for (const [u, rad] of [[0.5, 0.022], [0.58, 0.03], [0.67, 0.022]]) K.pipe(D, 'v', mid + 0.09, top, c + u, 0.012, rad, 7); K.box(S, c + 0.42, c + 0.76, mid + 0.5, mid + 0.54, 0, 0.042, 0.004); }
}
// ---- the hangar's walls above the rooms' height, v0 to 12 m (also what hangs over doors and the control decks)
function dnHigh(K, X, x, y, A, B, v0, v1, team) {
  const M = dnMat(), m = modelMat(), S = m.steel, D = m.dark, i = MODEL.in, q = cellRnd(x, y, 21), a = A + 0.17, b = B - 0.17, c = (a + b) / 2, clip = (lo, hi) => [Math.max(lo, v0), Math.min(hi, v1)];
  K.flat(M.back, A - 0.02, B + 0.02, v0, v1, -i);
  const band = (lo, hi, fn) => { const [l, u] = clip(lo, hi); if (u - l > 0.12) fn(l, u); };
  band(4.95, 5.35, (l, u) => K.box(M.rib, A, B, l, u, -i, l < 5.1 ? 0.045 : 0.16, 0.04).top(M.rib, A, B, 0, l < 5.1 ? 0.045 : 0.16, u));
  for (const [lo, hi] of [[5.35, 8.7], [9.1, 11.4]]) band(lo, hi, (l, u) => { for (const [s, e] of [[A, A + 0.15], [B - 0.15, B]]) K.box(M.rib, s, e, l, u, -i, 0.12, 0.05); });
  band(5.4, 8.65, (l, u) => {
    if (l < 5.5 && q < 0.34) {   // a control room looking down into the hangar
      dnPlate(K, M.A, a, b, l, 6.0, -i, 0.03, 0.12); dnPlate(K, M.rib, a, b, 6.03, 7.75, -i, 0.035, 0.2); const g = new THREE.Color(1, 0.72, 0.45); K.flat(M.back, a + 0.16, b - 0.16, 6.2, 7.58, 0.052); { const f = cellRnd(x, y, 23) * 0.5; dnPic(K, M.room, a + 0.16, b - 0.16, 6.2, 7.58, 0.063, [f, 0, f + 0.5, 1]); } for (const t of [0.33, 0.66]) K.box(D, lerp(a, b, t) - 0.03, lerp(a, b, t) + 0.03, 6.14, 7.62, 0.05, 0.075, 0.01); K.box(D, a + 0.12, b - 0.12, 6.72, 6.77, 0.05, 0.07, 0.008); K.box(M.C, a - 0.02, b + 0.02, 7.78, 7.92, -i, 0.3, 0.05); dnPlate(K, M.A, a, b, 7.95, u, -i, 0.03, 0.12);
      const { o, r, n } = K; emitLight(V3(o[0] + r[0] * a, o[1] + 6.9, o[2] + r[2] * a), V3(o[0] + r[0] * b, o[1] + 6.9, o[2] + r[2] * b), V3(...n), g, 1.2, 4, 12);
    } else { const s = l + (u - l) * (0.42 + 0.2 * cellRnd(x, y, 22)), l1 = l === v0 ? l + 0.02 : l; dnPlate(K, M.A, a, c - 0.012, l1, s, -i, 0.03, 0.18, 9); dnPlate(K, M.A, c + 0.012, b, l1, s, -i, 0.03, 0.18, 6); dnPlate(K, q > 0.72 ? (team ? M.teal : M.red) : M.B, a, b, s + 0.03, u, -i, 0.025, 0.2); if (u - s > 0.7 && q <= 0.72) dnPlate(K, M.A, a + 0.3, b - 0.3, s + 0.25, u - 0.22, 0.025, 0.06, 0.14); }
  });
  band(8.7, 9.1, (l, u) => { K.box(M.rib, A, B, l, u, -i, 0.1, 0.04); });
  band(9.12, 11.38, (l, u) => { if (q > 0.55) { K.flat(m.gap, a, b, l, u, -i + 0.004); K.louvre(M.C, a + 0.1, b - 0.1, l + 0.1, u - 0.1, -i + 0.006, 0.06, 10).frame(M.rib, a, b, l, u, 0.12, -i, 0.08); } else { dnPlate(K, M.A, a, b, l, u, -i, 0.03, 0.3); dnPlate(K, M.B, a + 0.35, b - 0.35, l + 0.4, u - 0.4, 0.03, 0.07, 0.2); } });
  band(11.4, 12, (l, u) => K.box(M.rib, A, B, l, u, -i, 0.22, 0.05));
  band(4.45, 4.95, () => dnStrip(K, team, A, B, 4.7, 1.3));
  // Over a door: a hazard beam and the lintel's plates.
  if (v0 < 4.3) { K.box(M.rib, A, B, v0, v0 + 0.3, -i, 0.035, 0.02); K.box(M.haz, A, B, v0 + 0.06, v0 + 0.24, 0.02, 0.047, 0); dnPlate(K, M.C, A + 0.06, B - 0.06, v0 + 0.33, 4.6, -i, 0.03, 0.12); }
  if (v0 > 6.5 && v0 < 7.5) K.box(M.rib, A, B, v0, v0 + 0.35, -i, 0.035, 0.02).box(M.haz, A, B, v0 + 0.08, v0 + 0.27, 0.02, 0.047, 0);
}

// ---- the parts of the map, one by one
function dnWalls(K, X) {
  const T = MAP.T, H12 = 12, at = (x, y) => y * MAP.w + x;
  eachSide(MAP, '#', (c, out) => !out && c !== '#' && c !== 'W', (x, y, r, n, o, L, R, out, A, B) => {
    const X1 = x + n[0], Y1 = y + n[2], b = BLOCK_AT.get(at(x, y)), over = T.roof[at(X1, Y1)], vis = Math.min(b.maxy, over < 1e3 ? over : b.maxy), low = MAP.hasFloor(X1, Y1) ? Math.min(b.miny, planeAt(T, at(X1, Y1), X1, Y1, o[0] + r[0] * 1.5, o[2] + r[2] * 1.5)) : b.miny, z = DN.zone(Y1 + 0.5), h = vis - low;
    for (const k of [K, X]) k.at([o[0], low, o[2]], r, n, 3, 3);
    if (vis >= H12 - 0.1) { const t = y < 19 ? 0 : 2; dnWall(K, X, x, y, A, B, 5 - low, t); for (const k of [K, X]) k.at([o[0], 0, o[2]], r, n, 3, 3); dnHigh(K, X, x, y, A, B, 5, 12, t); }
    else dnWall(K, X, x, y, A, B, h, z);
  });
  // Cut corners.
  for (const b of BLOCKS) if (b.kind === '#' && b.corners) eachFacet(b, (o, r, n, l) => { const vis = b.maxy, z = DN.zone(b.cy + 0.5); for (const k of [K, X]) k.at([o[0], b.miny, o[1]], r, n, 3, 3); dnWall(K, X, b.cx, b.cy, 0, l, Math.min(vis, 7) - b.miny, z); });
}
// Where a higher ceiling meets a lower one: the wall in between.
function dnHeaders(K, X) {
  const T = MAP.T, M = dnMat(); DN.casters = [];
  for (let y = 0; y < MAP.h; y++) for (let x = 0; x < MAP.w; x++) { const lo = T.roof[y * MAP.w + x]; if (lo > 1e3 || MAP.at(x, y) === '#') continue;
    for (const [dx, dy] of DIRS4) { const X1 = x + dx, Y1 = y + dy; if (X1 < 0 || Y1 < 0 || X1 >= MAP.w || Y1 >= MAP.h) continue; const hi = T.roof[Y1 * MAP.w + X1]; if (hi > 1e3 || hi <= lo + 0.01 || MAP.at(X1, Y1) === '#') continue;
      const p = MAP.toWorld(x, y), n = [dx, 0, dy], r = [dy, 0, -dx], o = [p.x + (n[0] - r[0]) * 1.5, 0, p.z + (n[2] - r[2]) * 1.5]; for (const k of [K, X]) k.at(o, r, n, 3, 3);
      DN.casters.push([p.x + dx * 1.4, (lo + hi) / 2, p.z + dy * 1.4, dx ? 0.2 : 3, hi - lo, dx ? 3 : 0.2]);
      if (hi > 11) dnHigh(K, X, x, y, 0, CELL, lo, hi, y < 19 ? 0 : 2);
      else { const z = DN.zone(Y1 + 0.5); K.flat(M.back, 0, CELL, lo, hi, -0.05).box(M.rib, 0, CELL, lo, lo + 0.22, -0.05, 0.035, 0.02).box(M.haz, 0, CELL, lo + 0.05, lo + 0.17, 0.02, 0.047, 0); if (hi - lo > 1) { dnPlate(K, M.A, 0.05, CELL - 0.05, lo + 0.25, hi - 0.5, -0.05, 0.015, 0.12); dnStrip(K, z, 0, CELL, hi - 0.38, 0.7); } K.box(M.rib, 0, CELL, hi - 0.24, hi, -0.05, 0.03, 0.02); }
    } }
}
// Ceilings: beams level with the solid underside, everything else set up into the roof between them. In the hangar, trusses hang below.
function dnCeilings(K, X) {
  const T = MAP.T, M = dnMat(), m = modelMat(), S = m.steel, D = m.dark, lamp = new THREE.Color(0.86, 0.88, 1);
  for (let y = 0; y < MAP.h; y++) for (let x = 0; x < MAP.w; x++) {
    const i = y * MAP.w + x, R = T.roof[i], c = MAP.at(x, y); if (R > 1e3 || (c === '#' && !BLOCK_AT.get(i)?.corners)) continue;
    const p = MAP.toWorld(x, y), x0 = p.x - 1.5, z0 = p.z - 1.5, z = DN.zone(y + 0.5), flat = (mat, a, b, e, f, v) => K.at([x0, 0, z0], [1, 0, 0], [0, 0, 1], 3, 3).put(mat, [[a, v, e], [b, v, e], [b, v, f], [a, v, f]], [0, -1, 0], [0]);
    if (R > 11) { flat(M.B, 0, 3, 0, 3, R); continue; }
    const [tx, ty] = dnTwin(x, y), light = c !== '#' && (tx * 2 + ty) % 5 < 2 && !(T.sx[i] || T.sz[i]); flat(light ? M.back : M.B, 0, 3, 0, 3, R + 0.34); const beam = (a, b, e, f, lo, mat = M.rib) => dnBox(K, mat, x0 + a, x0 + b, lo, R + 0.34, z0 + e, z0 + f, 't');
    beam(0, 0.14, 0, 3, R); beam(2.86, 3, 0, 3, R); beam(0.14, 2.86, 0, 0.14, R + 0.004); beam(0.14, 2.86, 2.86, 3, R + 0.004);
    if (light) {   // a lamp between two frames
      beam(0.5, 2.5, 1.02, 1.12, R + 0.05, S); beam(0.5, 2.5, 1.88, 1.98, R + 0.05, S); flat(M.lamp, 0.55, 2.45, 1.2, 1.8, R + 0.12); for (const u of [0.5, 1.45, 2.4]) beam(u, u + 0.1, 1.12, 1.88, R + 0.08, S);
      emitLight(V3(p.x - 0.95, R - 0.04, p.z), V3(p.x + 0.95, R - 0.04, p.z), V3(0, -1, 0), lamp.clone().lerp(DN.glow()[z], z === 1 ? 0.15 : 0.3), 0.6, 56, 12);
    } else {   // pipes, a duct and cables crossing the bay
      for (const [e, w, lo, mat] of [[0.35, 0.5, 0.04, M.C], [1.95, 0.24, 0.1, M.A], [2.45, 0.1, 0.12, M.red]]) beam(0.14, 2.86, e, e + w, R + lo, mat); for (const u of [0.9, 2.1]) beam(u, u + 0.06, 0.3, 0.9, R + 0.025, D);
      K.at([x0, 0, z0], [1, 0, 0], [0, 0, 1], 3, 3); for (const [zz, rad, mat] of [[1.12, 0.07, S], [1.32, 0.07, S], [1.58, 0.1, M.B]]) for (let k = 0; k < 7; k++) { const t0 = Math.PI * k / 7, t1 = Math.PI * (k + 1) / 7, t = (t0 + t1) / 2, P = q => [R + 0.17 - Math.sin(q) * rad, zz + Math.cos(q) * rad]; K.put(mat, [[0.14, ...P(t0)], [2.86, ...P(t0)], [2.86, ...P(t1)], [0.14, ...P(t1)]], [0, -Math.sin(t), Math.cos(t)]); }
    }
  }
}
// The hangar's roof: portal frames across it, purlins, lamp banks, a travelling crane; the mouths' frames; and pillars.
function dnHangar(K, X, big) {
  const M = dnMat(), m = modelMat(), S = m.steel, D = m.dark, Z = 18, V = NEON.violet;
  const row = (l, ...q) => l.push(q), rib = [], dark = [], light = [], pale = [], glow = [];
  for (let k = -3; k <= 3; k++) { const x = k * 12;   // frames: a deep beam with flanges, thicker towards the walls
    row(rib, x, 11.45, 0, 0.7, 0.24, 36), row(rib, x, 11.72, 0, 0.3, 0.5, 36), row(rib, x, 10.98, 0, 0.9, 0.16, 36);
    for (let z = -16.5; z <= 16.6; z += 3) row(dark, x, 11.3, z, 0.8, 0.56, 0.12);
    for (const s of [-1, 1]) { row(rib, x, 10.4, s * 16.9, 0.62, 1.2, 2.2); row(rib, x, 9.4, s * 17.45, 0.62, 1.2, 1.1); row(glow, x, 10.85, s * 9, 0.12, 0.03, 9); }
  }
  for (let z = -15; z <= 15; z += 6) for (let k = -3; k < 3; k++) row(rib, k * 12 + 6, 11.7, z, 11.2, 0.4, 0.3);
  for (let z = -16.5; z <= 16.5; z += 3) row(dark, 0, 11.93, z, 84, 0.1, 0.14);
  // Big round ducts along the roof.
  const ducts = [[-13.2, 0.62], [13.2, 0.62], [-11.7, 0.3], [11.7, 0.3]];
  for (const [z, r] of ducts) { const g = new THREE.CylinderGeometry(r, r, 78, 18, 1, true); g.rotateZ(Math.PI / 2); g.translate(0, 11.1 - r, z); big(g, M.C); for (let x = -36; x <= 36; x += 6) row(dark, x, 11.1 - r, z, 0.16, r * 2.12, r * 2.12); }
  // Lamp banks: flat housings between the frames.
  for (let k = -3; k < 3; k++) for (const z of [-7.5, 0, 7.5]) { const x = k * 12 + 6; row(rib, x, 11.25, z, 4.6, 0.5, 1.5); for (const s of [-1, 1]) { row(light, x + s * 1.1, 10.985, z, 1.9, 0.03, 1.0); for (const t of [-1, 1]) row(pale, x + s * 1.1, 10.97, z + t * 0.56, 2.1, 0.12, 0.09); }
    emitLight(V3(x - 2, 10.93, z), V3(x + 2, 10.93, z), V3(0, -1, 0), new THREE.Color(0.84, 0.82, 1), 1.5, 88, 24); }
  // The crane: two girders on rails along the end walls, a trolley and its hook, over the fighter by the east mouth.
  for (const s of [-1, 1]) { row(rib, 0, 9.0, s * 17.2, 76, 0.42, 0.4); row(pale, 0, 9.24, s * 17.2, 76, 0.07, 0.12); }
  for (const x of [-1.1, 1.1]) { row(pale, x + 18, 9.55, 0, 0.42, 0.6, 34.6); row(dark, x + 18, 9.9, 0, 0.6, 0.1, 34.6); for (let z = -15; z <= 15; z += 3) row(dark, x + 18, 9.55, z, 0.46, 0.62, 0.1); }
  for (const s of [-1, 1]) { row(rib, 18, 9.5, s * 17.1, 3.4, 0.8, 0.9); row(dark, 18, 9.95, s * 17.1, 2.4, 0.2, 0.5); }
  row(rib, 18, 9.75, 3.2, 3.2, 0.9, 2.2); row(pale, 18, 9.1, 3.2, 1.3, 0.5, 1.3); row(glow, 18, 9.32, 4.32, 1.6, 0.06, 0.04); row(dark, 17.7, 8, 3.2, 0.05, 1.9, 0.05); row(dark, 18.3, 8, 3.2, 0.05, 1.9, 0.05); row(pale, 18, 6.95, 3.2, 0.9, 0.5, 0.45); row(dark, 18, 6.5, 3.2, 0.16, 0.6, 0.16);
  // The mouths: a deep lintel and a ceiling over the drop, a thin field that keeps the air in.
  for (const s of [-1, 1]) {
    row(rib, s * 37.6, 12.3, 0, 9.4, 0.6, 38); row(rib, s * 41.6, 11.2, 0, 1.6, 2.0, 37.4); row(pale, s * 40.7, 11.2, 0, 0.2, 1.5, 37); row(rib, s * 34, 11.6, 0, 0.8, 0.8, 36);
    for (let z = -15; z <= 15; z += 6) { row(dark, s * 37.6, 11.8, z, 7, 0.5, 0.35); row(pale, s * 40.55, 11.2, z, 0.16, 1.7, 0.4); }
    row(glow, s * 40.56, 10.42, 0, 0.05, 0.07, 35.4); emitLight(V3(s * 40.4, 10.4, -17), V3(s * 40.4, 10.4, 17), V3(-s, -0.4, 0).normalize(), V, 0.4, 30, 18);
  }
  for (const [l, mat, sh] of [[rib, M.rib, false], [dark, D, false], [pale, M.C, false], [light, M.lamp, false], [glow, M.glow[1], false]]) { const q = instanced(unitBox, mat, l, sh); q.castShadow = false; q.receiveShadow = !!mat.isMeshStandardMaterial; q.userData.model = 'base'; q.userData.roof = true; }
  // Pillars: armour with a collar, light bars up the corners, spreading into the roof.
  const sides = (b, fn) => { for (const s of blockSegs(b)) { const d = [Math.round(s.n[0]), Math.round(s.n[2])]; if (Math.abs(s.n[0]) + Math.abs(s.n[2]) < 1.01 && MAP.at(b.cx + d[0], b.cy + d[1]) === 'H') continue; for (const k of [K, X]) k.at([s.o[0], b.miny, s.o[2]], s.r, s.n, 3, 3); fn(s.l, Math.abs(s.n[0]) + Math.abs(s.n[2]) > 1.01); } };
  for (const b of BLOCKS) if (b.kind === 'H') sides(b, (l, cut) => {
    const i = MODEL.in, t = b.cy < 19 ? 0 : 2; K.flat(M.back, 0, l, 0, 12, -i).box(D, 0, l, 0, 0.2, -i, 0.035, 0.01).box(M.haz, 0, l, 0.22, 0.52, -i, 0.012, 0);
    if (cut) { dnPlate(K, M.B, 0.04, l - 0.04, 0.56, 3.0, -i, 0.012, 0.1); K.box(M.rib, 0, l, 3.03, 3.22, -i, 0.04, 0.02); K.box(D, 0.1, l - 0.1, 3.3, 8.2, -i, 0.01, 0.01).flat(M.glow[1], l / 2 - 0.035, l / 2 + 0.035, 3.45, 8.05, 0.014); const { o, r, n } = K, at = v => V3(o[0] + r[0] * l / 2, v, o[2] + r[2] * l / 2); emitLight(at(3.5), at(8), V3(...n), V, 0.16, 26, 12); K.box(M.rib, 0, l, 8.3, 12, -i, 0.04, 0.02); }
    else { const c = l / 2; for (const [a, e, cu] of [[0.03, c - 0.01, 9], [c + 0.01, l - 0.03, 6]]) { dnPlate(K, M.A, a, e, 0.56, 1.7, -i, 0.02, 0.14, cu); dnPlate(K, M.A, a, e, 1.73, 3.0, -i, 0.02, 0.14, cu); } K.box(M.rib, 0, l, 3.03, 3.22, -i, 0.045, 0.02); dnPlate(K, M.B, 0.06, l - 0.06, 3.26, 5.6, -i, 0.02, 0.2); dnPlate(K, M.A, 0.3, l - 0.3, 3.6, 5.26, 0.02, 0.045, 0.16); if (l > 1.6) dnPic(K, M.mark, l / 2 - 0.62, l / 2 + 0.62, 3.95, 4.95, 0.05, dnWord(7, 0.145)); K.box(M.rib, 0, l, 5.63, 5.85, -i, 0.12, 0.04); K.flat(modelMat().gap, 0.1, l - 0.1, 5.9, 8.2, -0.04).louvre(M.C, 0.12, l - 0.12, 5.95, 8.15, -0.04, 0.02, 12); K.box(M.rib, 0, l, 8.3, 8.6, -i, 0.14, 0.05); dnPlate(K, M.A, 0.05, l - 0.05, 8.65, 11, -i, 0.03, 0.2); for (const v of [0.68, 1.6, 1.85, 2.9]) for (const u of [0.18, l - 0.18]) X.bolt(S, u, v, 0.02); dnStrip(K, t, 0.02, l - 0.02, 4.7 - b.miny); }
  });
}
// Ledges between floors: plates behind posts, a hazard nosing, a line of light under it.
function dnLedges(K, X) {
  const M = dnMat(), m = modelMat(), D = m.dark;
  eachLedge((r, n, o, lo, hi, x, y) => {
    const T = MAP.T, h = hi - lo, i = 0.03, X1 = x + n[0], Y1 = y + n[2], slope = T.sx[y * MAP.w + x] || T.sz[y * MAP.w + x] || T.sx[Y1 * MAP.w + X1] || T.sz[Y1 * MAP.w + X1]; for (const k of [K, X]) k.at(o, r, n, 3, 3);
    if (slope) {   // beside a ramp: plates that follow it
      const lj = Y1 * MAP.w + X1, hi2 = y * MAP.w + x, H = u => planeAt(T, hi2, x, y, o[0] + r[0] * u, o[2] + r[2] * u) - lo, Lw = u => planeAt(T, lj, X1, Y1, o[0] + r[0] * u, o[2] + r[2] * u) - lo, q = (mat, a, b, fa, fb, n0) => K.put(mat, [[a, fa(a), n0], [b, fa(b), n0], [b, Math.max(fa(b), fb(b)), n0], [a, Math.max(fa(a), fb(a)), n0]], [0, 0, 1]);
      q(D, 0, 3, Lw, H, 0.004); q(M.haz, 0, 3, u => Math.max(Lw(u), H(u) - 0.13), H, 0.03); q(M.rib, 0, 3, u => Math.max(Lw(u), H(u) - 0.2), u => H(u) - 0.13, 0.036);
      for (const [a, b] of [[0.03, 1.48], [1.52, 2.97]]) q(M.A, a, b, u => Lw(u) + 0.06, u => H(u) - 0.24, 0.02); return;
    }
    K.box(D, 0, 3, 0, 0.1, 0, 0.03, 0.008).box(M.haz, 0, 3, h - 0.13, h, 0, 0.035, 0); K.box(M.rib, 0, 3, h - 0.2, h - 0.13, 0, 0.045, 0.01).top(M.haz, 0, 3, -0.16, 0.035, h + 0.004);
    for (const u of [0, 1.44, 2.88]) K.box(M.rib, u, u + 0.12, 0.1, h - 0.2, 0, 0.04, 0.02); const z = DN.zone(y + 0.5);
    for (const [a, b] of [[0.14, 1.42], [1.58, 2.86]]) { if (h > 2) { dnPlate(K, M.A, a, b, 0.14, 1.2, 0, 0.02, 0.12); if (cellRnd(x, y, a) < 0.5) K.flat(m.gap, a, b, 1.24, 2.1, 0.006).louvre(M.C, a + 0.05, b - 0.05, 1.28, 2.06, 0.006, 0.03, 6); else dnPlate(K, M.B, a, b, 1.24, 2.1, 0, 0.02, 0.12); } else dnPlate(K, M.A, a, b, 0.14, h - 0.34, 0, 0.02, 0.1); }
    K.flat(M.glow[z], 0.1, 2.9, h - 0.255, h - 0.225, 0.012); const at = u => V3(o[0] + r[0] * u, o[1] + h - 0.24, o[2] + r[2] * u); emitLight(at(0), at(3), V3(...n), DN.glow()[z], 0.08, 24, 7);
  });
}
// Door openings: a frame inside the thickness of the wall, red and white lights over it.
function dnDoors(K) {
  const M = dnMat(), m = modelMat(), D = m.dark, T = MAP.T;
  for (let y = 1; y < MAP.h - 1; y++) for (let x = 1; x < MAP.w - 1; x++) if (MAP.walkable(x, y)) for (const [dx, dy] of DIRS4) {
    if (MAP.at(x + dx, y + dy) !== '#') continue; const a = [x + dy, y + dx], b = [x - dy, y - dx], i = y * MAP.w + x, R = T.roof[i]; if (R > 7.1 || !(T.roof[a[1] * MAP.w + a[0]] > R + 0.1 && T.roof[b[1] * MAP.w + b[0]] > R + 0.1) || T.sx[i] || T.sz[i]) continue;   // the wall beside a passage lower than what's before and behind it
    const p = MAP.toWorld(x, y), n = [-dx, 0, -dy], r = [n[2], 0, -n[0]], h = R - p.y; K.at([p.x + (dx - r[0]) * 1.5, p.y, p.z + (dy - r[2]) * 1.5], r, n, 3, 3);
    for (const u of [0.02, 2.78]) K.box(M.haz, u, u + 0.2, 0.1, h, -0.02, 0.048, 0); for (const u of [0.32, 2.5]) K.box(D, u, u + 0.18, 0, h, -0.02, 0.05, 0.02);
  }
}
// Floor: rails and markings in the hangar, gratings along the corridors. All thinner than a boot.
function dnFloor() {
  const M = dnMat(), steel = [], paint = [], grates = [], m = modelMat(), at = (x, y, h) => MAP.toWorld(x, y, h);
  for (const [cx, cy, d] of DN.ship) {   // launch rails from the cradle to the mouth
    const p = at(cx, cy), x0 = p.x + d * 4.7, x1 = d * 32.9, mid = (x0 + x1) / 2, L = Math.abs(x1 - x0); for (const s of [-1, 1]) { steel.push([mid, 0.015, p.z + s * 0.75, L, 0.05, 0.16], [mid, 0.012, p.z + s * 1.0, L, 0.035, 0.05], [mid, 0.012, p.z + s * 0.5, L, 0.035, 0.05]); paint.push([mid, 0.012, p.z + s * 1.75, L, 0.012, 0.12]); }
    for (let x = 0.5; x < L; x += 1) steel.push([x0 + d * x, 0.008, p.z, 0.14, 0.025, 1.2]); }
  for (const [cx, cy, d] of DN.ship) { const p = at(cx, cy); for (const s of [-1, 1]) { paint.push([p.x - d * 1.2, 0.012, p.z + s * 5.05, 8, 0.012, 0.12]); } paint.push([p.x - d * 5.1, 0.012, p.z, 0.12, 0.012, 10.2]); }
  // Gratings: every other cell of the low corridors and the rooms' walkways.
  for (let y = 0; y < MAP.h; y++) for (let x = 0; x < MAP.w; x++) { const [tx, ty] = dnTwin(x, y), i = y * MAP.w + x; if (!MAP.walkable(x, y) || MAP.T.sx[i] || MAP.T.sz[i]) continue; const p = at(x, y);
    const c = (tx < 3 && ty < 12) || (tx > 14 && tx < 17 && ty < 8) || (ty > 5 && ty < 8 && tx > 14 && tx < 27) || (tx > 9 && tx < 12 && ty === 7), wide = ty > 5 && ty < 8 && tx > 16; if (!c) continue;
    if (wide ? ty === 6 : tx % 2 === (tx < 3 ? 1 : 1)) grates.push([p.x + (0), p.y + 0.006, p.z, wide ? 2.9 : 1.5, 0.014, wide ? 1.5 : 2.9]); }
  for (const [l, mat] of [[steel, m.steel], [paint, M.paint], [grates, M.grate]]) { const q = instanced(unitBox, mat, l, false); q.receiveShadow = true; q.userData.model = 'base'; }
}
// Lettering on the walls: [x, y (cell of the wall), dx, dy (the way it faces), word, width of the word in the picture, metres wide, height above 0]
function dnWords(K) {
  const M = dnMat(); for (const [x, y, dx, dy, i, w, len, v] of [[5, 12, 0, 1, 0, 0.62, 5.2, 2.2], [22, 25, 0, -1, 0, 0.62, 5.2, 2.2], [17, 12, 0, 1, 4, 0.45, 3.4, 2.3], [10, 25, 0, -1, 4, 0.45, 3.4, 2.3]]) {
    const p = MAP.toWorld(x, y), n = [dx, 0, dy], r = [dy, 0, -dx], h = len / w / 8; K.at([p.x + n[0] * 1.5 - r[0] * 1.5, 0, p.z + n[2] * 1.5 - r[2] * 1.5], r, n); dnPic(K, M.mark, 0.3, 0.3 + len, v, v + h, 0.047, dnWord(i, w)); }
}
// ---- the windows at both ends: the bridge looks out over the bow, engineering into the reactor
function dnWindows(K) {
  const M = dnMat(), m = modelMat(), D = m.dark, S = m.steel;
  for (const y of [0, MAP.h - 1]) for (let x = 0; x < MAP.w; x++) if (MAP.at(x, y) === 'W') {
    const p = MAP.toWorld(x, y), s = y ? -1 : 1, n = [0, 0, s], r = [s, 0, 0], top = MAP.T.roof[y * MAP.w + x] - p.y; K.at([p.x - r[0] * 1.5, p.y, p.z + s * 1.5], r, n, 3, 3);
    // Solid at the inner face of the cell: a sill you lean on, slanted frames, then the glass.
    K.flat(M.back, 0, 3, 0, 0.94, -0.045).box(M.rib, 0, 3, 0, 0.16, -0.05, 0.04, 0.02); dnPlate(K, M.A, 0.05, 2.95, 0.18, 0.72, -0.05, 0.03, 0.12); K.box(M.C, 0, 3, 0.8, 0.94, -0.3, 0.045, 0.03).top(M.rib, 0, 3, -1.45, -0.2, 0.93);   // runs on under the pale lip, 1 cm lower: level with it, or ending where it begins, the seam flickered
    K.box(M.rib, 0, 3, top - 0.5, top, -1.5, 0.04, 0.03).put(M.rib, [[0, top - 0.5, 0], [3, top - 0.5, 0], [3, top - 0.5, -1.5], [0, top - 0.5, -1.5]], [0, -1, 0], [0]); dnStrip(K, y ? 2 : 0, 0, 3, top - 0.25);
    for (const u of [0, 3]) K.box(M.rib, Math.max(0, u - 0.105), Math.min(3, u + 0.105), 0.92, top - 0.5, -1.5, -0.02, 0.03);
    K.box(D, 0, 3, 2.9, 2.98, -1.5, -1.38, 0.01);   // no thin rail over the bright ledge, and the frames 1.5 cm proud of the posts in them (0.09): both flickered (Eliot, 2026-12-27)
  }
}

// ---- cover: consoles, tables, pods, cases, the fighters and their cradles
function dnPod(K, X, b) {
  const M = dnMat(), m = modelMat(), S = m.steel, D = m.dark, i = MODEL.in, y0 = b.miny, h = b.maxy - y0, z = DN.zone(b.cy + 0.5), top = (mat, P, v) => K.at([b.minx, y0, b.minz], [1, 0, 0], [0, 0, 1], 3, 3).put(mat, P.map(q => [q[0] - b.minx, v, q[1] - b.minz]), [0, 1, 0], [0]);
  if (b.craft) return;   // drawn whole in dnCraft
  if (b.table) {   // half of the command table: a dark top with a lit rim
    for (const { o, r, n, l } of blockSegs(b)) { K.at([o[0], y0, o[2]], r, n, 3, 3).box(D, 0, l, 0, 0.1, -0.1, -0.03, 0).flat(M.back, 0, l, 0, h, -i); dnPlate(K, M.B, 0.03, l - 0.03, 0.12, 0.7, -i, 0.0, 0.1); K.box(M.rib, 0, l, 0.74, h - 0.004, -i, 0.03, 0.02).flat(M.glow[z], 0.02, l - 0.02, 0.86, 0.885, 0.032); }
    top(M.canopy, blockPoly(b), h); const p = V3((b.minx + b.maxx) / 2, y0 + h + 0.03, (b.minz + b.maxz) / 2); emitLight(p.clone().setX(b.minx), p.clone().setX(b.maxx), null, DN.glow()[z], 0.2, 14, 7); return;
  }
  if (b.con) {   // a console, its screens sloping towards the operator
    const s = b.con, W = b.maxx - b.minx, Dp = b.maxz - b.minz, q = b.cut[0], zAt = v => (q[3] - q[1] * (y0 + v)) / q[2], ze = Math.abs(zAt(h) - (s > 0 ? b.maxz : b.minz)), lo = h - 0.36;
    const sides = [[[s, 0, 0], [0, 0, s], W, Dp], [[-s, 0, 0], [0, 0, -s], W, Dp]], cx = (b.minx + b.maxx) / 2, cz = (b.minz + b.maxz) / 2;
    sides.forEach(([r, n, w, d], k) => { const v1 = k ? h : lo; K.at([cx - r[0] * w / 2 + n[0] * d / 2, y0, cz - r[2] * w / 2 + n[2] * d / 2], r, n, 3, 3).flat(M.back, 0, w, 0, v1, -i).box(D, 0, w, 0, 0.1, -i, -0.02, 0); const g = (w - 0.06) / 3; for (let j = 0; j < 3; j++) { const a = 0.03 + j * g + 0.01, e = a + g - 0.02; if (k && j === 1) K.flat(m.gap, a, e, 0.14, v1 - 0.08, -0.04).louvre(M.C, a, e, 0.16, v1 - 0.1, -0.04, 0, 7); else dnPlate(K, M.A, a, e, 0.13, v1 - 0.07, -i, 0.006, 0.09); } K.box(M.rib, 0, w, v1 - 0.06, v1, -i, 0.02, 0.01);
      if (!k) { const l = Math.hypot(ze, 0.36), N = [0, ze / l, 0.36 / l]; K.put(M.rib, [[0, lo, 0], [w, lo, 0], [w, h, -ze], [0, h, -ze]], N); for (const [a, e, t] of [[0.08, 1.22, 0], [1.3, 1.84, 1], [1.9, 2.47, 2]]) { const pt = (u, f, o2 = 0.006) => [u, lo + 0.36 * f + N[1] * o2, -ze * f + N[2] * o2], key = Math.floor(K.o[0] / MODEL.chunk) * 64 + Math.floor(K.o[2] / MODEL.chunk); K.put(M.screen, [pt(a, 0.12), pt(e, 0.12), pt(e, 0.9), pt(a, 0.9)], N); const U = K.b.get(M.screen).get(key).u, n0 = U.length - 8, kk = z === 0 ? [0, 1, 3][t] : [2, 3, 2][t], c = dnScreen(kk), wide = t ? 0.45 : 1; [c[0], c[1], c[0] + wide, c[1], c[0] + wide, c[3], c[0], c[3]].forEach((v, j) => { U[n0 + j] = v; }); } } });
    for (const sx of [-1, 1]) { const o = [sx > 0 ? b.maxx : b.minx, y0, sx > 0 ? b.maxz : b.minz], r = [0, 0, -sx], P = (sx * s > 0 ? [[0, 0], [Dp, 0], [Dp, h], [ze, h], [0, lo]] : [[0, 0], [Dp, 0], [Dp, lo], [Dp - ze, h], [0, h]]); K.at(o, r, [sx, 0, 0], 3, 3).put(M.B, P.map(([u, v]) => [u, v, 0]), [0, 0, 1]); }
    K.at([b.minx, y0, b.minz], [1, 0, 0], [0, 0, 1], 3, 3); { const a = s > 0 ? 0 : ze, e = s > 0 ? Dp - ze : Dp; K.put(M.rib, [[0, h, a], [W, h, a], [W, h, e], [0, h, e]], [0, 1, 0], [0]); }
    const zf = s > 0 ? b.maxz : b.minz; emitLight(V3(b.minx + 0.2, y0 + h, zf - s * 0.3), V3(b.maxx - 0.2, y0 + h, zf - s * 0.3), V3(0, 0.7, s * 0.7), DN.glow()[z].clone().lerp(new THREE.Color(1, 1, 1), 0.2), 0.4, 6, 6); return;
  }
  if (b.sloped) {   // an armoured case with its top edges cut off
    const e = SLOPE, v1 = h - e, Q = Math.SQRT1_2; for (const { o, r, n, l } of blockSegs(b)) { K.at([o[0], y0, o[2]], r, n, 3, 3).flat(M.back, 0, l, 0, v1, -i).box(D, 0, l, 0, 0.1, -i, 0.02, 0.004).box(M.rib, 0, l, v1 - 0.06, v1, -i, 0.004, 0).put(M.C, [[0, v1, 0], [l, v1, 0], [l - e, h, -e], [e, h, -e]], [0, Q, Q]); const c = l > 2 ? 3 : 2, w = (l - 0.06) / c; for (let k = 0; k < c; k++) dnPlate(K, k === 1 && c === 3 ? M.red : M.A, 0.03 + k * w + 0.01, 0.03 + (k + 1) * w - 0.01, 0.13, v1 - 0.08, -i, 0.006, 0.08); if (l > 2) K.pipe(S, 'u', l / 2 - 0.3, l / 2 + 0.3, 0.5, 0.014, 0.014, 8); }
    top(M.B, [[b.minx + e, b.minz + e], [b.maxx - e, b.minz + e], [b.maxx - e, b.maxz - e], [b.minx + e, b.maxz - e]], h); K.at([b.minx + 0.5, y0, b.minz + 0.5], [1, 0, 0], [0, 0, 1], 3, 3).put(M.glow[z], [[0, h + 0.006, 0.31], [b.maxx - b.minx - 1, h + 0.006, 0.31], [b.maxx - b.minx - 1, h + 0.006, 0.34], [0, h + 0.006, 0.34]], [0, 1, 0]); return;
  }
  // Eight-sided cell: heavy rings top and bottom, armour between, a lit gauge on every other side.
  blockSegs(b).forEach(({ o, r, n, l }, k) => { for (const q of [K, X]) q.at([o[0], y0, o[2]], r, n, 3, 3); K.flat(M.back, 0, l, 0, h, -i).box(D, 0, l, 0, 0.12, -i, 0.02, 0.004).box(M.rib, 0, l, 0.14, 0.34, -i, 0.04, 0.02).box(M.rib, 0, l, h - 0.3, h - 0.08, -i, 0.04, 0.02).box(M.C, 0, l, h - 0.07, h - 0.004, -i, 0.015, 0.004);
    if (k % 2) { dnPlate(K, M.A, 0.03, l - 0.03, 0.37, h - 0.33, -i, 0.01, 0.12); X.bolt(S, 0.14, 0.24, 0.04); X.bolt(S, l - 0.14, 0.24, 0.04); }
    else { dnPlate(K, M.B, 0.03, l - 0.03, 0.37, h - 0.33, -i, -0.01, 0.12); K.box(D, l / 2 - 0.13, l / 2 + 0.13, 0.55, h - 0.5, -0.02, 0.012, 0.01); for (let j = 0; j < 4; j++) K.flat(j < 3 ? M.glow[z] : M.back, l / 2 - 0.07, l / 2 + 0.07, 0.62 + j * 0.19, 0.74 + j * 0.19, 0.014); } });
  top(M.rib, blockPoly(b), h); const cx = (b.minx + b.maxx) / 2, cz = (b.minz + b.maxz) / 2; emitLight(V3(cx - 1.25, y0 + 0.9, cz), V3(cx - 1.25, y0 + 1.1, cz), V3(-1, 0, 0), DN.glow()[z], 0.2, 8, 5); emitLight(V3(cx + 1.25, y0 + 0.9, cz), V3(cx + 1.25, y0 + 1.1, cz), V3(1, 0, 0), DN.glow()[z], 0.2, 8, 5);
}
// Cargo containers (platforms standing on their own): corrugated sides in a frame, doors, corner castings.
function dnContainers(K, X) {
  const M = dnMat(), m = modelMat(), S = m.steel, D = m.dark, i = MODEL.in;
  for (const b of BLOCKS) if (b.kind === 'P' && !b.craft) { const h = b.maxy - b.miny, paint = b.cy < 19 ? M.red : M.teal;
    blockSegs(b).forEach(({ o, r, n, l }) => { for (const q of [K, X]) q.at([o[0], b.miny, o[2]], r, n, 3, 2.5); K.flat(M.back, 0, l, 0, h, -i).box(D, 0, l, 0, 0.12, -i, 0.03, 0.01);
      if (l < 1) { K.box(M.rib, 0, l, 0.12, h, -i, 0.03, 0.02).box(M.haz, 0.08, l - 0.08, 0.5, 2.0, 0.02, 0.036, 0); return; }
      K.box(M.rib, 0, l, 0.14, 0.32, -i, 0.03, 0.015).box(M.rib, 0, l, h - 0.24, h, -i, 0.03, 0.015).box(M.rib, 0, 0.12, 0.32, h - 0.24, -i, 0.03, 0.015).box(M.rib, l - 0.12, l, 0.32, h - 0.24, -i, 0.03, 0.015);
      if (Math.abs(n[0]) > 0.5) { const c = l / 2; for (const [a, e] of [[0.14, c - 0.01], [c + 0.01, l - 0.14]]) { dnPlate(K, paint, a, e, 0.34, h - 0.26, -i, -0.012, 0.08); const t = (a + e) / 2; for (const u of [t - 0.2, t + 0.2]) { K.pipe(S, 'v', 0.34, h - 0.26, u, 0.004, 0.018, 8); for (const v of [0.55, 1.2, 1.9]) K.box(D, u - 0.04, u + 0.04, v, v + 0.06, -0.012, 0.03, 0.005); } } dnPic(K, M.mark, 0.2, 0.61, h - 0.21, h - 0.03, 0.034, dnWord(6, 0.45)); }
      else K.sheet(paint, 0.13, l - 0.13, 0.33, h - 0.25, -i, 0.0, 0.22); });
    K.at([b.minx, 0, b.minz], [1, 0, 0], [0, 0, 1], 3, 3).put(M.rib, blockPoly(b).map(q => [q[0] - b.minx, b.maxy, q[1] - b.minz]), [0, 1, 0], [0]);
    for (let t = 0.35; t < 2.7; t += 0.3) K.put(paint, [[t, b.maxy + 0.02, 0.2], [t + 0.15, b.maxy + 0.02, 0.2], [t + 0.15, b.maxy + 0.02, 2.8], [t, b.maxy + 0.02, 2.8]], [0, 1, 0], [0]); }
}
// The fighter: nose along +x, middle of the cockpit cell at the origin. Its shape is exactly the solid one (see shape above).
function dnCraft() {
  const M = dnMat(), m = modelMat(), S = m.steel, D = m.dark, K = new PartKit(); K.whole = true; const Q = Math.SQRT1_2, i = 0.05, e = 0.6, top = 2.5;
  for (const s of [1, -1]) {   // the two flanks: right runs so that n points away from the ship
    const r = [s, 0, 0], n = [0, 0, s], side = (x0, x1) => K.at([s > 0 ? x0 : x1, 0, s * 1.5], r, n, 3, 3);
    side(-1.5, 1.5).flat(M.back, 0, 3, 0, top - e, -i).box(D, 0, 3, 0, 0.42, -i, -0.01, 0.01); for (const u of [0.25, 1.2, 2.15]) K.box(M.rib, u, u + 0.6, 0.06, 0.5, -i, 0.03, 0.03);   // cradle blocks
    dnPlate(K, M.hull, 0.02, 2.98, 0.5, 1.12, -i, 0.012, 0.1); dnPlate(K, M.hull, 0.02, 1.7, 1.15, top - e, -i, 0.012, 0.16, s > 0 ? 6 : 9); dnPlate(K, M.B, 1.73, 2.98, 1.15, top - e, -i, 0.004, 0.16, s > 0 ? 9 : 6); K.box(M.red, 0.02, 1.68, 1.42, 1.5, 0.012, 0.018, 0); dnPic(K, M.mark, s > 0 ? 0.3 : 0.45, s > 0 ? 1.3 : 1.45, 1.55, 1.83, 0.018, dnWord(6, 0.45));
    // Shoulder: slopes in at 45 degrees; under the canopy it's glass.
    const slope = (x0, x1, mat, f0 = 0, f1 = 1, o = 0.004) => { side(x0, x1); const p = (u, f) => [u, top - e + e * f + o, -e * f + o]; K.put(mat, [p(0, f0), p(x1 - x0, f0), p(x1 - x0, f1), p(0, f1)], [0, Q, Q]); };
    slope(-1.5, 1.5, M.rib, 0, 1, 0); slope(-1.45, -0.5, M.hull, 0.05, 0.98); slope(-0.4, 1.45, M.canopy, 0.12, 1, 0.006); for (const x of [0.2, 0.85]) slope(x, x + 0.05, M.hull, 0.1, 1, 0.012);
    // Rear: intake and engine block; the wing covers the lower half.
    side(-4.5, -1.5).flat(M.back, 0, 3, 1.2, top - e, -i); dnPlate(K, M.hull, 0.02, 2.98, 1.36, top - e, -i, 0.012, 0.14); K.box(D, 0.5, 2.5, 1.55, 1.75, 0.0, 0.02, 0.01); slope(-2.95, -1.55, M.hull, 0.05, 0.98);
    for (const [mat, x0, x1, f0, f1, o] of [[M.rib, -4.5, -1.5, 0, 1, 0], [M.hull, -4.46, -3.05, 0.05, 0.98, 0.004]]) { side(-4.5, -1.5); const U2 = x => (s > 0 ? x + 4.5 : -1.5 - x), p = (x, f) => [U2(x), top - e + e * f + o, -e * f + o], t = f => Math.max(x0, -4.5 + (top - e + e * f - 2.15) / 0.5 + (f1 < 1 ? 0.03 : 0)); K.put(mat, [p(x0, f0), p(x1, f0), p(x1, f1), p(t(f1), f1), p(x0, 0.4)], [0, Q, Q]); }
    // Nose, narrower to the front, dropping by 0.6 m over its length.
    const y1 = x => 1.85 - 0.2 * (x - 1.5) - 0.02, L = 1.75; K.at([s > 0 ? 1.5 : 1.5 + L, 0, s * 1.5], r, n, 3, 3); const U = x => (s > 0 ? x - 1.5 : 1.5 + L - x), quad = (mat, xa, xb, va, vb, o) => K.put(mat, [[U(xa), va, o], [U(xb), va, o], [U(xb), typeof vb === 'function' ? Math.min(1.75, vb(xb)) : vb, o], [U(xa), typeof vb === 'function' ? Math.min(1.75, vb(xa)) : vb, o]], [0, 0, 1]);
    quad(M.back, 1.5, 3.25, 0, y1, -i); quad(D, 1.5, 3.25, 0, 0.42, -0.01); quad(M.hull, 1.52, 3.23, 0.5, 1.0, 0.0); quad(M.hull, 1.52, 3.23, 1.03, y1, 0.0); K.box(M.rib, Math.min(U(1.9), U(2.6)), Math.max(U(1.9), U(2.6)), 0.06, 0.5, -i, 0.03, 0.03);
    // The cut front corner.
    const A = s > 0 ? [3.25, 0, 1.5] : [4.5, 0, -0.25], len = 1.25 / Q, nn = [Q, 0, s * Q], R2 = s > 0 ? [Q, 0, -Q] : [-Q, 0, -Q]; K.at(A, R2, nn, 3, 3); const xa = u => (s > 0 ? 3.25 + u * Q : 4.5 - u * Q), q2 = (mat, a, b, va, vb, o) => K.put(mat, [[a, va, o], [b, va, o], [b, vb ?? y1(xa(b)), o], [a, vb ?? y1(xa(a)), o]], [0, 0, 1]);
    q2(M.back, 0, len, 0, undefined, -i); q2(D, 0, len, 0, 0.42, -0.01); q2(M.hull, 0.02, len - 0.02, 0.5, 0.88, 0); q2(M.hull, 0.02, len - 0.02, 0.91, undefined, 0); K.flat(M.glow[1], len / 2 - 0.35, len / 2 + 0.35, 0.92, 0.955, 0.006);
    // The wing: a cradle below, the wing itself 0.55 m thick, swept at the front, lit tip.
    const Z = 4.5; K.at([s > 0 ? -4.5 : -3, 0, s * Z], r, n, 3, 3).flat(M.back, 0, 1.5, 0, 1.3, -i).box(D, 0, 1.5, 0, 0.6, -i, -0.02, 0.01).box(M.rib, 0.45, 1.05, 0.06, 0.7, -i, 0.03, 0.03); dnPlate(K, M.hull, 0.01, 1.49, 0.72, 1.296, -i, 0.0, 0.04); K.box(D, 0.2, 1.3, 0.93, 1.09, 0, 0.02, 0.01).flat(M.glow[1], 0.28, 1.22, 0.995, 1.025, 0.022);
    { const l = 1.5 / Q, N = [Q, 0, s * Q], RR = s > 0 ? [Q, 0, -Q] : [-Q, 0, -Q]; K.at(s > 0 ? [-3, 0, 4.5] : [-1.5, 0, -3], RR, N, 3, 3).flat(M.back, 0, l, 0, 1.3, -i).box(D, 0, l, 0, 0.6, -i, -0.02, 0.01).box(M.rib, 0.75, 1.35, 0.06, 0.7, -i, 0.03, 0.03); dnPlate(K, M.red, 0.01, l - 0.01, 0.72, 1.296, -i, 0.0, 0.04); }
    K.at([s > 0 ? -1.5 : -1.5, 0, s > 0 ? 3 : -1.5], [0, 0, -1], [1, 0, 0], 3, 3).flat(M.back, 0, 1.5, 0, 1.3, -i).box(D, 0, 1.5, 0, 0.6, -i, -0.02, 0.01); dnPlate(K, M.hull, 0.01, 1.49, 0.72, 1.296, -i, 0, 0.04);
    K.at([-4.5, 0, s > 0 ? 1.5 : -4.5], [0, 0, 1], [-1, 0, 0], 3, 3).flat(M.back, 0, 3, 0, 1.3, -i).box(D, 0, 3, 0, 0.6, -i, -0.02, 0.01); dnPlate(K, M.B, 0.02, 2.98, 0.72, 1.296, -i, 0, 0.06); K.flat(m.gap, 0.4, 2.6, 0.84, 1.18, 0.013).louvre(M.C, 0.42, 2.58, 0.86, 1.16, 0.015, 0.04, 4);
    // Wing top: panels following the sweep, a hatch, a walkway line.
    K.at([-4.5, 0, 0], [1, 0, 0], [0, 0, 1], 3, 3); const P = (l, v, mat) => K.put(mat, l.map(([a, b]) => [a, v, s * b]), [0, 1, 0], [0]); P([[0, 1.5], [3, 1.5], [3, 3], [1.5, 4.5], [0, 4.5]], 1.3, M.rib); P([[0.05, 1.55], [1.7, 1.55], [1.7, 2.7], [0.05, 2.7]], 1.31, M.hull); P([[1.76, 1.55], [2.95, 1.55], [2.95, 2.92], [2.6, 3.27], [1.76, 3.27]], 1.31, M.hull); P([[0.05, 2.76], [1.7, 2.76], [1.7, 4.15], [1.42, 4.43], [0.05, 4.43]], 1.31, M.hull); P([[1.76, 3.33], [2.54, 3.33], [1.76, 4.11]], 1.31, M.red); P([[0.3, 3.0], [1.2, 3.0], [1.2, 3.5], [0.3, 3.5]], 1.318, M.B);
  }
  // Spine, canopy top, engine fairing, nose top.
  K.at([-4.5, 0, -1.5], [1, 0, 0], [0, 0, 1], 3, 3); const flat = (a, b, z0, z1, v, mat) => K.put(mat, [[a, v, z0], [b, v, z0], [b, v, z1], [a, v, z1]], [0, 1, 0], [0]); flat(0.71, 6, 0.6, 2.4, 2.5, M.rib); flat(3.05, 4.0, 0.62, 2.38, 2.508, M.hull); flat(0.78, 2.95, 0.62, 2.38, 2.508, M.hull); flat(4.1, 5.95, 0.6, 2.4, 2.51, M.canopy); for (const x of [4.7, 5.35]) flat(x, x + 0.05, 0.6, 2.4, 2.516, M.hull); flat(3.3, 3.8, 1.0, 2.0, 2.514, M.red);
  K.put(M.rib, [[0, 2.14, 0.24], [0.72, 2.5, 0.6], [0.72, 2.5, 2.4], [0, 2.14, 2.76]], [-0.447, 0.894, 0], [0]);
  { const y1 = x => 1.83 - 0.2 * (x - 6), nt = [0.196, 0.98, 0], q = (l, mat, o = 0) => K.put(mat, l.map(([x, z]) => [x, Math.min(1.75, y1(x)) + o, z]), nt, [0]); q([[6.42, 0], [7.75, 0], [9, 1.25], [9, 1.75], [7.75, 3], [6.42, 3]], M.rib, -0.008); K.put(M.hull, [[6, 1.75, 0], [6.42, 1.75, 0], [6.42, 1.75, 3], [6, 1.75, 3]], [0, 1, 0], [0]); q([[6.46, 0.06], [7.7, 0.06], [8.9, 1.28], [8.9, 1.47], [6.46, 1.47]], M.hull); q([[6.46, 1.53], [8.9, 1.53], [8.9, 1.72], [7.7, 2.94], [6.46, 2.94]], M.hull); }
  // Front of the cockpit above the nose; the tip; the stern with its two engines.
  K.at([1.5, 0, 1.5], [0, 0, -1], [1, 0, 0], 3, 3).put(M.canopy, [[0, 1.74, 0], [3, 1.74, 0], [3, 1.9, 0], [2.4, 2.5, 0], [0.6, 2.5, 0], [0, 1.9, 0]], [0, 0, 1]).box(M.hull, 1.46, 1.54, 1.76, 2.49, 0, 0.02, 0.008); K.at([4.5, 0, 0.25], [0, 0, -1], [1, 0, 0], 3, 3).box(M.rib, 0, 0.5, 0, 1.22, -0.05, 0, 0.01).flat(M.glow[1], 0.12, 0.38, 0.8, 0.86, 0.004);
  K.at([-4.5, 0, -1.5], [0, 0, 1], [-1, 0, 0], 3, 3).put(M.back, [[0, 0, -0.06], [3, 0, -0.06], [3, 1.9, -0.06], [2.75, 2.14, -0.06], [0.25, 2.14, -0.06], [0, 1.9, -0.06]], [0, 0, 1]).box(D, 0, 3, 0, 0.55, -0.06, -0.01, 0.01).box(M.rib, 0, 3, 0.58, 0.72, -0.06, 0.03, 0.02).box(M.rib, 0.2, 2.8, 1.98, 2.12, -0.06, 0.01, 0.02);
  for (const c of [0.78, 2.22]) for (let k = 0; k < 16; k++) { const t0 = k / 16 * 6.2832, t1 = (k + 1) / 16 * 6.2832, t = (t0 + t1) / 2, P = (a, r, o) => [c + Math.cos(a) * r, 1.36 + Math.sin(a) * r, o]; K.put(M.C, [P(t0, 0.58, 0.03), P(t1, 0.58, 0.03), P(t1, 0.5, 0.045), P(t0, 0.5, 0.045)], [Math.cos(t) * 0.18, Math.sin(t) * 0.18, 0.98]).put(M.C, [P(t0, 0.58, -0.06), P(t1, 0.58, -0.06), P(t1, 0.58, 0.03), P(t0, 0.58, 0.03)], [Math.cos(t), Math.sin(t), 0]).put(D, [P(t0, 0.5, 0.045), P(t1, 0.5, 0.045), P(t1, 0.34, -0.05), P(t0, 0.34, -0.05)], [-Math.cos(t) * 0.5, -Math.sin(t) * 0.5, 0.7]); K.put(M.soft[1], [P(t0, 0.34, -0.05), P(t1, 0.34, -0.05), [c, 1.36, -0.05]], [0, 0, 1]); }
  dnMerge(K); const at = DN.ship.map(([x, y, d]) => { const p = MAP.toWorld(x, y); return [p.x, p.y, p.z, 1, 1, 1, d > 0 ? 0 : Math.PI]; }); for (const [mat, g] of K.geometries()) { const q = instanced(g, mat === M.back ? (M.shipBack ||= layer(giLit(new THREE.MeshStandardMaterial({ color: 0x0d0e16, metalness: 0.2, roughness: 0.9, envMapIntensity: 0.3 })), 2)) : mat, at); q.castShadow = false; q.userData.model = 'base'; }
  for (const [x, , z, , , , t] of at) { const s = t ? -1 : 1; emitLight(V3(x - s * 4.6, 1.36, z - 1.2), V3(x - s * 4.6, 1.36, z + 1.2), V3(-s, 0, 0), NEON.violet, 0.7, 5, 8); }
}

// ---- outside: the ship's own hull round the mouths, the bow under the bridge, the reactor behind engineering, Zenith below
function dnReactor() {
  const M = dnMat(), m = modelMat(), G = new THREE.Group(), cz = MAP.h * 1.5 + 13, cx = 15, add = (g, mat, x = cx, y = 4, z = cz) => { const q = new THREE.Mesh(g, mat); q.position.set(x, y, z); G.add(q); return q; };
  const wall = new THREE.MeshStandardMaterial({ color: 0x3a4058, metalness: 0.6, roughness: 0.55, normalMap: MODEL_MAPS.s_steel_n, envMapIntensity: 0.7, side: THREE.DoubleSide });
  add(new THREE.CylinderGeometry(15, 15, 34, 24, 1, true, -Math.PI / 2, Math.PI), wall); add(new THREE.CircleGeometry(15, 24).rotateX(-Math.PI / 2), wall, cx, -13); add(new THREE.CircleGeometry(15, 24).rotateX(Math.PI / 2), wall, cx, 21);
  const core = add(new THREE.CylinderGeometry(2.1, 2.1, 34, 28, 1, true), new THREE.ShaderMaterial({ fog: false, uniforms: { uT: { value: 0 } }, vertexShader: 'varying vec3 vP; varying vec3 vN; varying vec3 vV; void main(){ vP = position; vN = normalize(normalMatrix * normal); vec4 q = modelViewMatrix * vec4(position, 1.0); vV = normalize(-q.xyz); gl_Position = projectionMatrix * q; }',
    fragmentShader: `varying vec3 vP; varying vec3 vN; varying vec3 vV; uniform float uT; ${GLSL_NOISE} void main(){ vec3 q = vec3(normalize(vP.xz) * 2.0, vP.y * 0.45 - uT * 2.4); float n = fbm(q, 5), f = pow(max(dot(vN, vV), 0.0), 1.5); vec3 c = mix(vec3(0.10, 0.35, 1.3), vec3(0.45, 1.9, 2.6), smoothstep(0.35, 0.75, n)); c = mix(c, vec3(2.6, 2.7, 3.2), f * smoothstep(0.45, 0.8, n)); gl_FragColor = vec4(c * (0.5 + 0.9 * f), 1.0); }` })); DN.core = core.material.uniforms.uT;
  for (let k = 0; k < 7; k++) { const y = -10 + k * 4.6; add(new THREE.TorusGeometry(3.3, 0.42, 8, 32).rotateX(Math.PI / 2), M.C, cx, y); add(new THREE.TorusGeometry(3.0, 0.1, 6, 32).rotateX(Math.PI / 2), M.glow[2], cx, y + 0.46); }
  for (let k = 0; k < 6; k++) { const a = k / 6 * 6.283 + 0.3, r = 4.1; add(new THREE.CylinderGeometry(0.3, 0.3, 34, 10), M.rib, cx + Math.cos(a) * r, 4, cz + Math.sin(a) * r); }
  for (let k = 0; k <= 8; k++) { const a = Math.PI * k / 8; const q = add(new THREE.BoxGeometry(0.8, 34, 1.2), M.rib, cx + Math.cos(a) * 14.4, 4, cz + Math.sin(a) * 14.4); q.rotation.y = -a; const s = add(new THREE.BoxGeometry(0.12, 12, 0.12), M.glow[2], cx + Math.cos(a) * 13.6, 6, cz + Math.sin(a) * 13.6); s.visible = k % 2 === 0; }
  add(new THREE.RingGeometry(5, 7.2, 32).rotateX(-Math.PI / 2), M.grate, cx, -1.2); add(new THREE.TorusGeometry(7.2, 0.06, 6, 40).rotateX(Math.PI / 2), m.steel, cx, -0.1);
  // What it throws through the glass.
  for (const y of [2.2, 4.2]) emitLight(V3(cx - 11, y, MAP.h * 1.5 + 3.5), V3(cx + 11, y, MAP.h * 1.5 + 3.5), V3(0, 0, -1), new THREE.Color(0.25, 0.75, 1), 2.4, 16, 30);
  mapAdd(G);
}
function dnOutside() {
  const G = [], dark = [], lamps = [], T = taper, zN = -MAP.h * 1.5;
  // The bow, seen from the bridge.
  G.push(body(HULL_RING, [[zN - 3, 78, 30, -12, -16], [zN - 60, 66, 27, -12, -16], [zN - 150, 40, 18, -12, -17], [zN - 230, 14, 8, -12, -19], [zN - 262, 3, 2, -12, -20]]));
  for (const [a, b, w0, w1, h0, h1] of [[16, 52, 77, 69, 31.4, 28.6], [58, 98, 68, 56, 28.4, 24.4], [106, 142, 55, 43, 23.8, 19.8]]) G.push(body(HULL_RING, [[zN - a, w0, h0, -12, -16], [zN - a - 2, w0 + 1.4, h0 + 0.8, -12, -16], [zN - b + 2, w1 + 1.4, h1 + 0.8, -12, -16.4], [zN - b, w1, h1, -12, -16.4]]));
  for (let k = 0; k < 3; k++) for (const s of [-1, 1]) { const z = zN - 34 - k * 42, q = 1.5 - k * 0.22, x = -12 + s * (15 - k * 3), y = -1.2 - k * 1.5; G.push(body(CUT_RING, [[z + 6 * q, 6 * q, 2.6 * q, x, y + 1], [z + 2 * q, 8 * q, 4 * q, x, y + 1.4], [z - 5 * q, 6 * q, 2.6 * q, x, y + 0.9]])); for (const o of [-1.2, 1.2]) { const g = new THREE.CylinderGeometry(0.42 * q, 0.55 * q, 13 * q, 8); g.rotateX(-Math.PI / 2); g.translate(x + o * q, y + 1.6 * q, z - 10 * q); dark.push(g); } }
  G.push(T(5, 2, 4, 1.5, 120, -12, -0.6, zN - 82)); for (let z = 14; z < 140; z += 9) lamps.push(T(0.3, 0.2, 0.3, 0.2, 2.6, -9, -0.2 - z * 0.018, zN - z), T(0.3, 0.2, 0.3, 0.2, 2.6, -15, -0.2 - z * 0.018, zN - z));
  // The flanks above and below the mouths, and the skin beside them.
  for (const s of [-1, 1]) { const b = (w, h, d, x, y, z) => G.push(T(w, h, w, h, d, x, y, z)); b(7, 26, 150, s * 45.5, 26, 0); b(9, 12, 150, s * 45, 18, 0); for (const e of [-1, 1]) b(6, 26, 56, s * 45, 0, e * 46.6); b(5, 22, 150, s * 40, -21, 0); b(7, 3, 150, s * 42, -11.5, 0); for (let z = -66; z <= 66; z += 12) dark.push(T(1.2, 5, 1.2, 5, 1.6, s * 44.8, -8, z)); lamps.push(T(0.2, 0.3, 0.2, 0.3, 120, s * 45.7, -10, 0)); }
  const R = new THREE.Group(); R.add(new THREE.Mesh(mergeGeo(G), hullMat(0x4c515e, new THREE.Color(1.1, 0.85, 0.55), 0.3)), new THREE.Mesh(mergeGeo(dark), hullMat(0x5a5e66, new THREE.Color(0, 0, 0), 0)), new THREE.Mesh(mergeGeo(lamps), glowMat(ENGINE, 1.5))); mapAdd(R);
}
// The field across each mouth: a faint skin with light running along its edge.
function dnField() {
  const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false, uniforms: { uT: { value: 0 } }, vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying vec2 vU; uniform float uT; void main(){ vec2 p = vU * vec2(36.0, 16.0), e = min(p, vec2(36.0, 16.0) - p); float edge = exp(-e.x * 1.6) + exp(-(16.0 - p.y) * 1.6); vec2 h = abs(fract(vec2(p.x / 1.5, p.y / 1.3 + 0.5 * mod(floor(p.x / 1.5), 2.0))) - 0.5); float hm = max(h.x, h.y), fw = fwidth(hm), line = smoothstep(0.485 - fw * 1.5, 0.5, hm) * clamp(1.2 - fw * 9.0, 0.0, 1.0), wave = pow(0.5 + 0.5 * sin(p.y * 0.7 - uT * 1.3 + sin(p.x * 0.3 + uT * 0.4) * 2.0), 8.0); gl_FragColor = vec4(vec3(0.35, 0.3, 1.0) * (edge * 0.35 + line * wave * 0.10 + 0.012), 1.0); }' }); DN.field = mat.uniforms.uT;
  for (const s of [-1, 1]) { const q = new THREE.Mesh(new THREE.PlaneGeometry(36, 16), mat); q.position.set(s * 40.9, 2.4, 0); q.rotation.y = Math.PI / 2; q.renderOrder = 4; mapAdd(q); }
}
// Holograms over the two command tables: the planet with the ship's course on the bridge, the reactor in engineering.
function dnHolo() {
  DN.spin.length = 0; const p = MAP.toWorld(8, 4), q = MAP.toWorld(19, 33), mat = c => new THREE.LineBasicMaterial({ color: c, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  const ball = new THREE.Group(); ball.add(new THREE.LineSegments(new THREE.WireframeGeometry(new THREE.IcosahedronGeometry(0.44, 2)), mat(new THREE.Color(1, 0.25, 0.4)))); { const g = new THREE.BufferGeometry().setFromPoints(Array.from({ length: 65 }, (_, i) => V3(Math.cos(i / 64 * 6.283) * 0.74, Math.sin(i / 32 * 6.283) * 0.08, Math.sin(i / 64 * 6.283) * 0.74))); ball.add(new THREE.Line(g, mat(new THREE.Color(1.4, 1, 1.2)))); } ball.position.set(p.x + 1.5, p.y + 1.72, p.z);
  const re = new THREE.Group(); for (let k = 0; k < 5; k++) { const g = new THREE.WireframeGeometry(new THREE.TorusGeometry(0.42 - Math.abs(k - 2) * 0.05, 0.05, 4, 18)); g.rotateX(Math.PI / 2); g.translate(0, (k - 2) * 0.22, 0); re.add(new THREE.LineSegments(g, mat(new THREE.Color(0.2, 0.9, 1.2)))); } re.add(new THREE.LineSegments(new THREE.WireframeGeometry(new THREE.CylinderGeometry(0.14, 0.14, 1.1, 8, 4, true)), mat(new THREE.Color(0.8, 1.2, 1.4)))); re.position.set(q.x - 1.5 + 0, q.y + 1.72, q.z);
  for (const g of [ball, re]) { g.children.forEach(c => { c.renderOrder = 3; }); mapAdd(g); DN.spin.push(g); }
}

THEMES.dreadnought = {
  look: 'dreadnought', trim: false, aboard: true,
  // Steel all round: the corridors close and ringing, the hangar long and hollow.
  room: { level: 0.75, slap: 0.9, slapHz: 2600,
    tight: { len: 1.0, low: 0.8, high: 0.42, pre: 0.002, ring: 0.035, seed: 83, early: [[0.004, 1.2], [0.008, 1.1], [0.014, 0.9], [0.023, 0.7], [0.037, 0.5]] },
    wide: { len: 3.4, low: 3.2, high: 0.85, pre: 0.03, ring: 0.016, seed: 89, early: [[0.038, 1], [0.069, 0.9], [0.11, 0.7], [0.17, 0.55], [0.25, 0.4]] } },
  pod: dnPod,
  models(K, X, M) {
    const big = (g, mat) => { const q = new THREE.Mesh(g, mat); q.receiveShadow = true; q.userData.model = 'base'; q.userData.roof = true; mapAdd(q); };
    dnMerge(K); dnWalls(K, X); dnHeaders(K, X); dnCeilings(K, X); dnHangar(K, X, big); dnLedges(K, X); dnDoors(K); dnWindows(K); dnContainers(K, X); dnCraft(); dnWords(K); dnFloor(); deckEdges(K, M, 'space');
    // The roof and the walls between roofs only cast shadows here; what you see of them is drawn above.
    const q = instanced(unitBox, modelMat().solid, [...roofSlabs(), ...DN.casters]); q.receiveShadow = false; q.userData.model = 'solid';
    for (const o of world.mapRoot.children) if (o.material === MAT.deck) o.material = dnMat().deck; queueMicrotask(() => { for (const o of world.mapRoot.children) if (o.material === MAT.glass) o.material = DN.glass ||= Object.assign(MAT.glass.clone(), { envMapIntensity: 0.35, opacity: 0.09 }); });
  },
  signs() {
    const z = MAP.h * 1.5 - 39; for (const [team, s] of [[1, -1], [0, 1]]) { const m = teamSign(TEAM_NAME[team], team ? 'BRIDGE DECK' : 'ENGINEERING', TEAM_CSS[team], 9, 2, 0), x = s * 6, Z = s * (z - 0.55); m.position.set(x, 9.75, Z); m.rotation.y = team ? 0 : Math.PI; mapAdd(m); emitLight(V3(x - 4, 9.75, Z - s * 0.2), V3(x + 4, 9.75, Z - s * 0.2), V3(0, 0, -s), team ? NEON.red : NEON.cyan, 2, SHINE.banner, 14); }
  },
  scenery() { dnOutside(); dnReactor(); dnField(); dnHolo(); const g = zenithVista(); DN.zen = g; g.position.set(-190, -14, 14); g.rotation.set(0, 0.5, -0.5, 'ZYX'); },
  update(dt) { DN.t = (DN.t || 0) + dt; if (DN.core) DN.core.value = DN.t; if (DN.field) DN.field.value = DN.t; for (const g of DN.spin) g.rotation.y += dt * 0.35; },
};
