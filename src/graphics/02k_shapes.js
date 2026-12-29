// =====================================================================  rounder shapes: tanks, roofs, team signs, city towers
// (loads before 02_render.js and 02m_models.js, which use these.) Solid shapes are decided by shapeBlocks() in 01_core.js.

// ---- roofs and fittings above 5 m, out of reach: looks only
function dockRoofs(K, M) {
  const m = modelMat(), S = m.steel, D = m.dark, W = MAT.tower, caps = [], domes = [], rings = [], feet = [], cowls = [], dishes = [], dishArms = [], seen = new Set();
  // Barrel roofs along runs of inner wall, with steel bands.
  const inner = (x, y) => x > 0 && y > 0 && x < M.w - 1 && y < M.h - 1 && M.at(x, y) === '#';
  const lay = (x, y, len, alongX, r) => {
    const a = M.toWorld(x, y), mid = (len - 1) * CELL / 2, px = a.x + (alongX ? mid : 0), pz = a.z + (alongX ? 0 : mid), L = len * CELL - 0.5 - 2 * r, turn = alongX ? 0 : Math.PI / 2;
    caps.push([px, 5, pz, r, L, turn]); for (let k = 0; k <= Math.max(1, Math.round(L / 1.6)); k++) { const t = -L / 2 + L * k / Math.max(1, Math.round(L / 1.6)); rings.push([px + (alongX ? t : 0), 5, pz + (alongX ? 0 : t), r + 0.012, r + 0.012, 1, alongX ? Math.PI / 2 : 0]); }
  };
  for (let y = 0; y < M.h; y++) for (let x = 0; x < M.w; x++) if (inner(x, y) && !seen.has(y * M.w + x)) {
    let w = 1, h = 1; while (inner(x + w, y)) w++; while (inner(x, y + h)) h++;
    if (w > 1 || h > 1) { const X = w >= h; for (let i = 0; i < (X ? w : h); i++) seen.add(X ? y * M.w + x + i : (y + i) * M.w + x); lay(x, y, X ? w : h, X, 1.15); }
    else { const p = M.toWorld(x, y); const q = cellRnd(x, y, 9);   // one block on its own: a low dome, two vents, or an upright tank with a mast
      if (q < 0.25) domes.push([p.x, 5, p.z, 1.1, 0.6, 1.1]); else if (q < 0.65) cowls.push([p.x - 0.45, 5, p.z, 0.75, 1, 0.75], [p.x + 0.6, 5, p.z + 0.3, 0.55, 0.75, 0.55]);
      else { caps.push([p.x - 0.4, 5.55, p.z, 0.42, 1.1, cellRnd(x, y, 8) < 0.5 ? 0 : Math.PI / 2]); feet.push([p.x - 0.4, 5.1, p.z, 1, 0.2, 1]); dishArms.push([p.x + 0.7, 6.4, p.z - 0.4, 0.7, 2.8, 0.7]); } }
  }
  // A big pipe on top of the outer walls, in lengths with gaps.
  const pipe = (x, y, X) => { const p = M.toWorld(x, y), L = 3 * CELL - 1.3; caps.push([p.x + (X ? CELL : 0), 5.42, p.z + (X ? 0 : CELL), 0.4, L, X ? 0 : Math.PI / 2]);
    for (const t of [-L / 2, -L / 6, L / 6, L / 2]) { const q = [p.x + (X ? CELL + t : 0), p.z + (X ? 0 : CELL + t)]; rings.push([q[0], 5.42, q[1], 0.45, 0.45, 1.6, X ? Math.PI / 2 : 0]); feet.push([q[0], 5.05, q[1], X ? 0.12 : 0.7, 0.3, X ? 0.7 : 0.12]); } };
  for (let k = 2; k + 3 < M.h; k += 4) for (const x of [0, M.w - 1]) pipe(x, k, false);
  for (let k = 2; k + 3 < M.w; k += 4) for (const y of [0, M.h - 1]) pipe(k, y, true);
  // Towers: a sloped crown, then a radar dome or a tank with a dish.
  for (let y = 0; y < M.h; y++) for (let x = 0; x < M.w; x++) if (M.at(x, y) === 'H' && M.at(x - 1, y) !== 'H' && M.at(x, y - 1) !== 'H') {
    let w = 1, h = 1; while (M.at(x + w, y) === 'H') w++; while (M.at(x, y + h) === 'H') h++;
    const a = M.toWorld(x, y), cx = a.x + (w - 1) * CELL / 2, cz = a.z + (h - 1) * CELL / 2, hx = w * CELL / 2 - 0.12, hz = h * CELL / 2 - 0.12, R = 1.4, up = 10.7, pts = [];
    for (const [sx, sz, f] of [[1, 1, 0], [-1, 1, 1], [-1, -1, 0], [1, -1, 1]]) for (let i = 0; i <= 4; i++) { const t = (f ? 4 - i : i) / 4 * Math.PI / 2; pts.push([sx * (hx - R + R * Math.cos(t)), sz * (hz - R + R * Math.sin(t))]); }
    const at = (p, k) => [p[0] * k, p[1] * k], sm = 0.66; K.at([cx, 0, cz], [1, 0, 0], [0, 0, 1], 3, 5);
    for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length], P = at(p, sm), Q = at(q, sm), l = Math.hypot(q[0] - p[0], q[1] - p[1]), nx = (q[1] - p[1]) / l, nz = -(q[0] - p[0]) / l, s = nx * p[0] + nz * p[1] > 0 ? 1 : -1;
      if (l < 0.01) continue; const d = Math.abs(nx * p[0] + nz * p[1]) * (1 - sm), z = up - 9.12, k = Math.hypot(d, z), N = [s * nx * z / k, d / k, s * nz * z / k];
      K.put(W, [[p[0], 9.12, p[1]], [q[0], 9.12, q[1]], [Q[0], up, Q[1]], [P[0], up, P[1]]], N); K.put(D, [[p[0], 9, p[1]], [q[0], 9, q[1]], [q[0], 9.12, q[1]], [p[0], 9.12, p[1]]], [s * nx, 0, s * nz]); }
    K.put(W, pts.map(p => [at(p, sm)[0], up, at(p, sm)[1]]), [0, 1, 0], [0]);
    if (cellRnd(x, y, 11) < 0.35) { domes.push([cx, up + 0.3, cz, 1.15, 1.15, 1.15]); feet.push([cx, up + 0.15, cz, 1.5, 0.3, 1.5]); }
    else { caps.push([cx - 0.5, up + 0.75, cz, 0.62, 1.7, Math.PI / 2]); for (const t of [-0.7, 0.7]) { rings.push([cx - 0.5, up + 0.75, cz + t, 0.64, 0.64, 1, 0]); feet.push([cx - 0.5, up + 0.12, cz + t, 0.8, 0.3, 0.14]); } dishes.push([cx + 1.05, up + 1.5, cz + 0.3, 1, 1, 1, cellRnd(x, y, 12) * 6.28]); dishArms.push([cx + 1.05, up + 0.75, cz + 0.3, 1, 1.5, 1]); }
  }
  const put = (g, mat, l, shadow = false) => { if (!l.length) return; const q = instanced(g, mat, l); q.castShadow = shadow; q.userData.model = 'base'; q.userData.roof = true; };
  const kinds = new Map(); for (const [x, y, z, r, L, turn] of caps) { const k = r + ',' + L.toFixed(2); if (!kinds.has(k)) kinds.set(k, { r, L, at: [] }); kinds.get(k).at.push([x, y, z, 1, 1, 1, turn]); }
  for (const { r, L, at } of kinds.values()) { const g = new THREE.CapsuleGeometry(r, Math.max(0.01, L), 5, r > 0.6 ? 22 : 14); g.rotateZ(Math.PI / 2); const u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * (r > 0.6 ? 2 : 1), u.getY(i) * L / 9); put(g, W, at, r > 0.6); }
  put(new THREE.TorusGeometry(1, 0.045, 6, 28), S, rings); put(unitBox, D, feet);
  put(new THREE.SphereGeometry(1, 26, 14, 0, Math.PI * 2, 0, Math.PI * 0.62), roofWhite(), domes, true);
  put(new THREE.LatheGeometry([[0.62, 0], [0.62, 0.5], [0.95, 0.5], [0.98, 0.58], [0.7, 0.92], [0.25, 1.05], [0, 1.06]].map(q => new THREE.Vector2(...q)), 24), S, cowls, true);
  put(dishGeo(), roofWhite(), dishes);
  put(new THREE.CylinderGeometry(0.06, 0.09, 1, 10), S, dishArms);
}
// The outline of a block as straight pieces: start, right, outward normal, length. Works for a plain box too.
function blockSegs(b) {
  const P = blockPoly(b), mid = k => P.reduce((s, p) => s + p[k], 0) / P.length, cx = b.poly ? mid(0) : (b.minx + b.maxx) / 2, cz = b.poly ? mid(1) : (b.minz + b.maxz) / 2;   // the middle of what's left of it: a wedge can lie wholly to one side of its old box
  return P.flatMap((p, i) => { const q = P[(i + 1) % P.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (l < 1e-6) return []; const r = [(q[0] - p[0]) / l, 0, (q[1] - p[1]) / l], n = [-r[2], 0, r[0]], out = n[0] * (p[0] - cx) + n[2] * (p[1] - cz) > 0; return [out ? { o: [p[0], 0, p[1]], r, n, l, at: i } : { o: [q[0], 0, q[1]], r: r.map(v => -v), n: n.map(v => -v), l, at: i }]; });
}

// ---- space station: plates sloping in from the top edge of every wall and tower, then equipment on the flat part between them
function hullRoof(K, M, kind, y0, rise, inset) {
  const W = kind === 'H' ? MAT.tower : MAT.wall, D = modelMat().dark, up = y0 + rise;
  const cross = (a, b, c) => { const u = b.map((v, i) => v - a[i]), w = c.map((v, i) => v - a[i]), n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(...n) * (n[1] < 0 ? -1 : 1); return n.map(v => v / l); };
  for (const b of BLOCKS) if (b.kind === kind) {
    const S = blockSegs(b), N = S.length, same = (x, y) => M.at(b.cx + x, b.cy + y) === kind, top = [], from = [], to = [];
    for (const s of S) s.open = !(Math.abs(s.n[0]) + Math.abs(s.n[2]) > 1.001 ? false : same(Math.round(s.n[0]), Math.round(s.n[2])));
    const P = blockPoly(b).filter((p, i, a) => { const q = a[(i + 1) % a.length]; return Math.hypot(q[0] - p[0], q[1] - p[1]) > 1e-6; });
    const meet = (s, t, a, c) => { const d = s.n[0] * t.n[2] - s.n[2] * t.n[0], e = s.n[0] * s.o[0] + s.n[2] * s.o[2] - a, f = t.n[0] * t.o[0] + t.n[2] * t.o[2] - c; return [(e * t.n[2] - f * s.n[2]) / d, (s.n[0] * f - t.n[0] * e) / d]; };
    P.forEach((p, i) => { const s = S[(i + N - 1) % N], t = S[i];   // the corner between two sides
      if (!s.open && !t.open && !same(Math.round(s.n[0] + t.n[0]), Math.round(s.n[2] + t.n[2]))) {   // an inner corner: the neighbours' plates meet in a valley
        const a = meet(s, t, 0, inset), q = meet(s, t, inset, inset), c = meet(s, t, inset, 0), L = [p[0], y0, p[1]]; top.push(a, q, c); K.at([b.minx, 0, b.minz], [1, 0, 0], [0, 0, 1], 3, 5);
        for (const [u, v] of [[a, q], [q, c]]) { const T = [L, [u[0], up, u[1]], [v[0], up, v[1]]]; K.put(W, T.map(k => [k[0] - b.minx, k[1], k[2] - b.minz]), cross(...T)); }
        from[i] = c; to[(i + N - 1) % N] = a;
      } else { const q = meet(s, t, s.open ? inset : 0, t.open ? inset : 0); top.push(q); from[i] = to[(i + N - 1) % N] = q; } });
    S.forEach((s, i) => { if (!s.open) return; const p = P[i], q = P[(i + 1) % N], T = [[p[0], y0, p[1]], [q[0], y0, q[1]], [to[i][0], up, to[i][1]], [from[i][0], up, from[i][1]]];
      K.at([b.minx, 0, b.minz], [1, 0, 0], [0, 0, 1], 3, 5).put(W, T.map(k => [k[0] - b.minx, k[1], k[2] - b.minz]), cross(...T)); });
    K.at([b.minx, 0, b.minz], [1, 0, 0], [0, 0, 1], 3, 3).put(D, top.map(q => [q[0] - b.minx, up, q[1] - b.minz]), [0, 1, 0], [0]);
  }
}
function spaceRoofs(K, M) {
  hullRoof(K, M, '#', 5, 0.55, 0.62); hullRoof(K, M, 'H', 9, 1.1, 0.85);
  const m = modelMat(), S = m.steel, D = m.dark, caps = [], bands = [], fins = [], feet = [], masts = [], dishes = [], balls = [], at = (l, ...q) => l.push(q);
  for (let y = 0; y < M.h; y++) for (let x = 0; x < M.w; x++) {
    const c = M.at(x, y), p = M.toWorld(x, y), q = cellRnd(x, y, 9);
    if (c === '#') {
      const X = M.at(x - 1, y) === '#' && M.at(x + 1, y) === '#', Z = M.at(x, y - 1) === '#' && M.at(x, y + 1) === '#', t = Z && !X ? Math.PI / 2 : 0, u = 5.55, turn = (a, b) => [p.x + (t ? b : a), p.z + (t ? a : b)];
      if (q < 0.3) { at(caps, p.x, u + 0.36, p.z, 1, 1, 1, t); for (const k of [-0.6, 0.6]) { const [a, b] = turn(k, 0); at(feet, a, u + 0.05, b, t ? 0.8 : 0.12, 0.3, t ? 0.12 : 0.8); at(bands, a, u + 0.36, b, 1, 1, 1, t); } }
      else if (q < 0.55) for (let k = -4; k <= 4; k++) { const [a, b] = turn(k * 0.2, 0); at(fins, a, u + 0.2, b, t ? 1.2 : 0.035, 0.4, t ? 0.035 : 1.2); }
      else if (q < 0.65) { at(feet, p.x, u + 0.1, p.z, 0.7, 0.2, 0.7); at(masts, p.x, u + 0.6, p.z, 1, 1.2, 1); at(dishes, p.x, u + 1.15, p.z, 0.8, 0.8, 0.8, q * 97); }
      else if (q < 0.75) { at(feet, p.x, u + 0.15, p.z, 0.45, 0.3, 0.45); at(masts, p.x, u + 1.5, p.z, 0.6, 3, 0.6); }
      else if (q < 0.85) { at(balls, p.x, u + 0.1, p.z, 0.62, 0.62, 0.62); }
    } else if (c === 'H' && M.at(x - 1, y) !== 'H' && M.at(x, y - 1) !== 'H') {
      let w = 1, h = 1; while (M.at(x + w, y) === 'H') w++; while (M.at(x, y + h) === 'H') h++;
      const cx = p.x + (w - 1) * 1.5, cz = p.z + (h - 1) * 1.5; if (Math.hypot(cx, cz) < 3) continue;   // the elevator cable runs up from the middle one
      at(masts, cx + 0.3, 11.6, cz + 0.2, 1, 3, 1); at(balls, cx - 0.2, 10.2, cz - 0.1, 0.55, 0.55, 0.55); if (w + h > 2) at(dishes, cx, 11.4, cz + 0.8, 1.2, 1.2, 1.2, q * 97);
    }
  }
  const put = (g, mat, l, shadow = false) => { if (!l.length) return; const q = instanced(g, mat, l); q.castShadow = shadow; q.userData.model = 'base'; q.userData.roof = true; };
  { const g = new THREE.CapsuleGeometry(0.34, 1.2, 1, 8).toNonIndexed(); g.rotateZ(Math.PI / 2); g.computeVertexNormals(); put(g, MAT.tower, caps); }
  put(new THREE.TorusGeometry(0.35, 0.03, 5, 8).rotateY(Math.PI / 2), S, bands); put(unitBox, D, fins); put(unitBox, D, feet); put(new THREE.CylinderGeometry(0.04, 0.07, 1, 8), S, masts);
  put(new THREE.IcosahedronGeometry(1, 1), roofWhite(), balls); put(dishGeo(), roofWhite(), dishes);
}
function dishGeo() { const g = new THREE.LatheGeometry([[0, 0], [0.45, 0.06], [0.8, 0.22], [1.02, 0.45], [1.0, 0.47], [0.78, 0.26], [0.44, 0.1], [0, 0.04]].map(q => new THREE.Vector2(...q)), 26); g.rotateX(1.05); return g; }

// ---- office materials (Spire is a tower of the year 3000: no wood, no blinds): brushed dark metal, composite tops, thin light lines, data screens behind frosted glass
function officeMat() {
  return officeMat.m ||= (() => {
    const std = (o, off = 0.2) => giLit(new THREE.MeshStandardMaterial(o), { off }), r = seeded(41);
    const screen = canvasTex(1024, (g, s) => {   // one wall cell, 3 x 5 m: faint floating displays in a dark room, softened by the glass
      const l = g.createLinearGradient(0, 0, 0, s); l.addColorStop(0, '#2b2752'); l.addColorStop(0.45, '#17152f'); l.addColorStop(1, '#0b0a16'); g.fillStyle = l; g.fillRect(0, 0, s, s); g.filter = 'blur(2.5px)';
      const C = ['120,215,255', '170,140,255', '235,130,220'], pane = (x, y, w, h, c, kind) => {
        g.fillStyle = `rgba(${c},.10)`; g.fillRect(x, y, w, h); g.strokeStyle = `rgba(${c},.55)`; g.lineWidth = 3; g.strokeRect(x, y, w, h); g.fillStyle = `rgba(${c},.7)`; g.fillRect(x + 14, y + 14, w * 0.4, 7);
        if (kind === 0) { g.beginPath(); for (let k = 0; k <= 24; k++) g.lineTo(x + 16 + (w - 32) * k / 24, y + h * (0.72 - 0.3 * Math.sin(k * 0.5) * r() - k * 0.008)); g.lineWidth = 4; g.stroke(); }
        else if (kind === 1) for (let k = 0; k < 11; k++) { const b = (0.15 + 0.6 * r()) * h * 0.75; g.fillStyle = `rgba(${c},.45)`; g.fillRect(x + 16 + (w - 32) * k / 11, y + h - 14 - b, (w - 32) / 16, b); }
        else if (kind === 2) { for (const q of [0.34, 0.25, 0.15]) { const t = r() * 6; g.beginPath(); g.arc(x + w / 2, y + h * 0.56, Math.min(w, h) * q, t, t + 4.4); g.stroke(); } }
        else for (let k = 0; k < h / 26 - 2; k++) { g.fillStyle = `rgba(${c},${0.2 + r() * 0.35})`; g.fillRect(x + 16, y + 40 + k * 24, (w - 32) * (0.25 + 0.7 * r()), 7); } };
      pane(60, 250, 250, 190, C[0], 0); pane(60, 465, 250, 260, C[1], 3); pane(385, 210, 255, 300, C[1], 2); pane(385, 540, 255, 160, C[0], 1); pane(715, 280, 250, 230, C[0], 3); pane(715, 535, 250, 190, C[2], 0);
      g.filter = 'none';
    });
    const brushed = canvasTex(512, (g, s) => { g.fillStyle = '#8f8f98'; g.fillRect(0, 0, s, s); for (let k = 0; k < 2200; k++) { g.fillStyle = `rgba(${r() < 0.5 ? '40,40,52' : '225,225,240'},${0.03 + r() * 0.09})`; g.fillRect(r() * s, r() * s - 100, 1, 80 + r() * 380); } });
    return { slat: std({ map: brushed, color: 0x6c6f8e, metalness: 0.55, roughness: 0.42 }), panel: std({ color: 0x5a6080, metalness: 0.45, roughness: 0.4, normalMap: MODEL_MAPS.s_steel_n, normalScale: new THREE.Vector2(0.22, 0.22) }), stone: std({ color: 0x35354a, metalness: 0.35, roughness: 0.3, normalMap: MODEL_MAPS.s_steel_n, normalScale: new THREE.Vector2(0.12, 0.12) }), trim: std({ color: 0x8d8494, metalness: 0.95, roughness: 0.32 }),
      back: std({ color: 0x13131b, metalness: 0, roughness: 0.9 }), frost: std({ color: 0x0c0c14, metalness: 0, roughness: 0.28, emissive: 0xffffff, emissiveMap: screen, emissiveIntensity: 1.15 }), line: neonMat(NEON.violet, 1.5) };
  })();
}
// Upright slats with dark gaps between them.
function slatRow(K, mat, a, b, v0, v1, n0, n1, pitch = 0.165, lit = false) {
  const c = Math.max(1, Math.round((b - a) / pitch)), p = (b - a) / c, w = p * 0.37, e = 0.01; for (let k = 0; k < c; k++) { const m = a + (k + 0.5) * p, l = m - w, r = m + w;
    K.put(mat, [[l + e, v0, n1], [r - e, v0, n1], [r - e, v1, n1], [l + e, v1, n1]], [0, 0, 1]); for (const [x, y, s] of [[l, l + e, -1], [r, r - e, 1]]) K.put(mat, [[x, v0, n1 - e], [y, v0, n1], [y, v1, n1], [x, v1, n1 - e]], [s * Math.SQRT1_2, 0, Math.SQRT1_2]).put(mat, [[x, v0, n0], [x, v0, n1 - e], [x, v1, n1 - e], [x, v1, n0]], [s, 0, 0]);
    if (lit && c > 8 && k % 6 === 3) K.flat(officeMat().line, a + (k + 1) * p - 0.012, a + (k + 1) * p + 0.012, v0 + 0.25, v1 - 0.25, n0 + 0.012); }   // a light in a few of the gaps
  return K;
}
// A wall in the tower, 5 m: slats, frosted screens, doors or large smooth panels between a stone skirting and the light channel.
function officeWall(K, X, x, y, L, R, A, B, narrow) {
  const O = officeMat(), m = modelMat(), W = O.panel, D = m.dark, i = MODEL.in, q = cellRnd(x, y);
  K.flat(O.back, A - 0.03, B + 0.03, 0, 5, -i).box(O.stone, A, B, 0, 0.16, -i, 0.03, 0.004).box(O.trim, A, B, 4.18, 4.22, -i, 0.03, 0.003).flat(D, A, B, 4.22, 4.58, 0).box(O.trim, A, B, 4.58, 4.62, -i, 0.03, 0.003).box(W, A, B, 4.62, 5, -i, 0.012, 0.004);
  const slats = (a, b, v0 = 0.16, v1 = 4.18) => slatRow(K, O.slat, a, b, v0, v1, -i, 0.014, 0.165, true);
  if (narrow || q < 0.36) return slats(A, B);
  const a = A + 0.02, b = B - 0.02, mid = (a + b) / 2;
  if (q < 0.62) {   // frosted office front in slim frames
    K.flat(O.frost, a, b, 0.2, 4.14, -i + 0.012).frame(D, a, b, 0.17, 4.17, 0.06, -i, 0.012).box(D, a, b, 2.5, 2.56, -i, 0.012, 0.004); for (const u of [a + (b - a) / 3, a + (b - a) * 2 / 3]) K.box(D, u - 0.02, u + 0.02, 0.23, 4.11, -i, 0.008, 0.004);
    for (const u of [a + 0.03, b - 0.03]) for (let v = 0.4; v < 4.1; v += 0.6) X.bolt(O.trim, u, v, 0.012, 0.01, 0.005);
  } else if (q < 0.76 && b - a > 2.2) {   // a door in a slatted wall
    slats(a, mid - 0.6); slats(mid + 0.6, b); slats(mid - 0.6, mid + 0.6, 2.5); K.frame(O.trim, mid - 0.6, mid + 0.6, 0.16, 2.5, 0.05, -i, 0.02).box(W, mid - 0.54, mid + 0.54, 0.2, 2.44, -i, -0.006, 0.01).pipe(O.trim, 'v', 0.85, 1.55, mid + 0.42, 0.022, 0.014, 8);
    for (const v of [0.5, 1.3, 2.1]) X.pipe(O.trim, 'v', v, v + 0.12, mid - 0.53, 0.002, 0.012, 8);
  } else {   // large panels with a metal line
    for (const [u0, u1] of [[a, mid - 0.006], [mid + 0.006, b]]) K.box(W, u0, u1, 0.17, 2.58, -i, 0.004, 0.006).box(W, u0, u1, 2.63, 4.17, -i, 0.004, 0.006); K.box(O.trim, a, b, 2.59, 2.62, -i, 0.012, 0.003);
    for (const [u0, u1] of [[a, mid], [mid, b]]) for (const u of [u0 + 0.09, u1 - 0.09]) for (const v of [0.27, 1.38, 2.48, 2.73, 4.07]) X.bolt(O.trim, u, v, 0.004, 0.016, 0.01);
  }
}
// Cover drawn from its own outline: round pods and curved desks (office), eight-sided pods and bevelled cases (space).
function podParts(K, X, b, style) {
  const m = modelMat(), S = m.steel, D = m.dark, i = MODEL.in, h = b.maxy, up = (mat, P, v) => K.at([b.minx, 0, b.minz], [1, 0, 0], [0, 0, 1], 3, 3).put(mat, P.map(q => [q[0] - b.minx, v, q[1] - b.minz]), [0, 1, 0], [0]);
  if (style === 'office') {
    const O = officeMat(), lip = b.kind === 'm' ? 1.76 : 0.96, dark = lip - 0.09;
    for (const { o, r, n, l } of blockSegs(b)) { const j = 0.007; K.at(o, r, n, 3, 5).box(D, 0, l, 0, 0.11, -i * 2, -0.03, 0).flat(O.back, -0.02, l + 0.02, 0.1, h, -i); slatRow(K, O.slat, 0, l, 0.1, dark, -i, 0, 0.15); if (b.kind === 'm') K.box(D, -j, l + j, 0.88, 0.99, -i, 0.004, 0).flat(O.line, -j, l + j, 0.92, 0.95, 0.014); K.put(D, [[0, 0.1, -0.03], [l, 0.1, -0.03], [l, 0.1, 0], [0, 0.1, 0]], [0, -1, 0]).box(O.trim, -j, l + j, dark - 0.02, dark, -i, 0.006, 0).box(O.stone, -j, l + j, lip, h, -i - 0.02, 0.03, 0); }
    return up(O.stone, blockPoly(b), h);
  }
  const W = MAT.plat, T = MAT.tower;
  if (!b.sloped) {   // eight-sided pod: two rows of plates, a clamp ring, a latch on every other side
    blockSegs(b).forEach(({ o, r, n, l }, k) => { for (const q of [K, X]) q.at(o, r, n, 3, 2.5); K.flat(D, 0, l, 0, h, -i).box(D, 0, l, 0, 0.13, -i, 0.02, 0.004).box(W, 0.015, l - 0.015, 0.15, 0.86, -i, 0).box(S, 0, l, 0.89, 0.97, -i, 0.03, 0.004).box(W, 0.015, l - 0.015, 1, 1.62, -i, 0).box(D, 0, l, 1.65, 1.72, -i, 0.02, 0.004).box(T, 0, l, 1.74, h, -i, 0.01, 0.004);
      if (k % 2) K.box(D, l / 2 - 0.13, l / 2 + 0.13, 1.1, 1.5, -i, 0.012, 0.01).pipe(S, 'v', 1.16, 1.44, l / 2, 0.022, 0.014, 8); else K.box(T, l / 2 - 0.2, l / 2 + 0.2, 0.3, 0.72, -i, 0.014, 0.012);
      for (const u of [0.08, l - 0.08]) for (const v of [0.23, 0.78, 1.08, 1.54]) X.bolt(S, u, v, 0); });
    return up(T, blockPoly(b), h);
  }
  const e = SLOPE, v1 = h - e, Q = Math.SQRT1_2;
  for (const { o, r, n, l } of blockSegs(b)) {
    K.at(o, r, n, 3, 2.5).flat(D, 0, l, 0, v1, -i).box(D, 0, l, 0, 0.1, -i, 0.02, 0.004).box(S, 0, l, v1 - 0.045, v1, -i, 0.004, 0).put(D, [[0, v1, 0], [l, v1, 0], [l - e, h, -e], [e, h, -e]], [0, Q, Q]);
    const c = Math.max(1, Math.round(l / 0.85)), w = (l - 0.1) / c; for (let k = 0; k < c; k++) { const a = 0.05 + k * w + 0.012, z = 0.05 + (k + 1) * w - 0.012, f = 0.014, up2 = t => [v1 + e * t + f, -e * t + f]; K.box(W, a, z, 0.12, v1 - 0.06, -i, 0); const [y0, z0] = up2(0.1), [y1, z1] = up2(0.9), s0 = e * 0.1, s1 = e * 0.9; K.put(T, [[Math.max(a, s0 + 0.02), y0, z0], [Math.min(z, l - s0 - 0.02), y0, z0], [Math.min(z, l - s1 - 0.02), y1, z1], [Math.max(a, s1 + 0.02), y1, z1]], [0, Q, Q]); }
    if (l > 2) for (const u of [l * 0.27, l * 0.73]) K.box(D, u - 0.14, u + 0.14, 0.32, 0.5, -i, 0.006, 0.006).pipe(S, 'u', u - 0.1, u + 0.1, 0.41, 0.014, 0.012, 8);
  }
  up(T, [[b.minx + e, b.minz + e], [b.maxx - e, b.minz + e], [b.maxx - e, b.maxz - e], [b.minx + e, b.maxz - e]], h);
}
function roofWhite() { return roofWhite.m ||= giLit(new THREE.MeshStandardMaterial({ color: 0x6a7088, metalness: 0.15, roughness: 0.55, normalMap: MODEL_MAPS.s_steel_n, roughnessMap: null }), { off: 0.1 }); }

// ---- the solid round tank (replaces some tall crates): 2.4 m across, 1.9 m high, flat on top
function tankParts() {
  const m = modelMat(), L = (pts, seg = 32) => new THREE.LatheGeometry(pts.map(q => new THREE.Vector2(...q)), seg), H = 0.95, out = [];
  const body = L([[1.13, -H + 0.1], [1.165, -H + 0.16], [1.165, H - 0.34]]), u = body.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * 3, 0.17 + 0.6 * u.getY(i)); out.push([MAT.cover, body]);
  const band = L([[1.17, H - 0.33], [1.185, H - 0.32], [1.185, H - 0.09], [1.17, H - 0.08]]), b = band.attributes.uv; for (let i = 0; i < b.count; i++) b.setXY(i, b.getX(i) * 3, 0.845 + 0.15 * b.getY(i)); out.push([MAT.cover, band]);
  out.push([m.steel, L([[1.165, H - 0.08], [1.2, H - 0.065], [1.2, H - 0.01], [1.18, H], [1.1, H], [1.09, H - 0.03]])], [m.dark, L([[1.09, H - 0.03], [0.5, H - 0.02], [0.48, H], [0, H]])], [m.dark, L([[1.2, -H], [1.2, -H + 0.09], [1.13, -H + 0.1]])]);
  for (const y of [-0.42, 0.12]) out.push([m.steel, L([[1.165, y - 0.045], [1.195, y - 0.03], [1.195, y + 0.03], [1.165, y + 0.045]])]);
  return out;
}

// ---- team signs: a cut-corner steel panel on posts, with raised letters lit from behind
function signTex(text, sub, color, kind) {   // kind: 'face' the letters' shape; 'panel' the metal behind them with their light on it
  const c = document.createElement('canvas'); c.width = 1536; c.height = 384; const g = c.getContext('2d'), F = '"Helvetica Neue", Arial, sans-serif', syn = text === 'SYNDICATE';
  const letters = () => {
    g.textBaseline = 'middle'; g.textAlign = 'left'; g.letterSpacing = '20px'; g.font = `600 136px ${F}`; const w = g.measureText(text).width - 20, mark = text.startsWith('SKY') ? 0 : 190, x = (1536 - w - mark) / 2;
    g.fillText(text, x + mark, 176); g.letterSpacing = '13px'; g.font = `500 34px ${F}`; if (sub) g.fillText(sub, x + mark + 6, 282);
    if (mark) { g.save(); g.translate(x + 62, 192); g.beginPath();   // the team's mark: Vanguard a double chevron, Syndicate a split hexagon
      if (syn) for (const s of [1, -1]) { g.moveTo(s * 7, -88); g.lineTo(s * 76, -46); g.lineTo(s * 76, 46); g.lineTo(s * 7, 88); g.lineTo(s * 7, 52); g.lineTo(s * 44, 28); g.lineTo(s * 44, -28); g.lineTo(s * 7, -52); g.closePath(); }
      else for (const y of [-58, 22]) { g.moveTo(-78, y + 50); g.lineTo(0, y - 24); g.lineTo(78, y + 50); g.lineTo(78, y + 12 + 50 - 48 + 36); g.lineTo(0, y + 18); g.lineTo(-78, y + 50); g.closePath(); }
      g.fill(); g.restore(); }
  };
  if (kind === 'face') { g.fillStyle = '#fff'; letters(); }
  else { g.fillStyle = '#000'; g.fillRect(0, 0, 1536, 384); g.fillStyle = color; g.shadowColor = color; for (const [b, a] of [[70, 0.55], [26, 0.8], [9, 0.9]]) { g.shadowBlur = b; g.globalAlpha = a; letters(); } }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
const SIGN_TEX = {};
function teamSign(name, sub, css, w, h, posts) {   // faces +z; the middle of its panel at the origin
  const m = modelMat(), G = new THREE.Group(), T = SIGN_TEX[name + sub] ||= { face: signTex(name, sub, css, 'face'), panel: signTex(name, sub, css, 'panel') }, c = h * 0.2, s = new THREE.Shape();
  const add = (g, mat, x = 0, y = 0, z = 0) => { const q = new THREE.Mesh(g, mat); q.position.set(x, y, z); G.add(q); return q; };
  [[-w / 2 + c, -h / 2], [w / 2, -h / 2], [w / 2, h / 2 - c], [w / 2 - c, h / 2], [-w / 2, h / 2], [-w / 2, -h / 2 + c]].forEach(([x, y], i) => i ? s.lineTo(x, y) : s.moveTo(x, y));
  add(new THREE.ExtrudeGeometry(s, { depth: 0.14, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 1 }), m.dark, 0, 0, -0.17);
  const th = w / 4, halo = add(new THREE.PlaneGeometry(w, th), new THREE.MeshBasicMaterial({ map: T.panel, color: new THREE.Color(0.75, 0.75, 0.75), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }), 0, 0, 0.012); halo.renderOrder = 1;
  const side = new THREE.MeshStandardMaterial({ color: 0x15161d, metalness: 0.6, roughness: 0.5, map: T.face, alphaTest: 0.5 }), face = layer(new THREE.MeshBasicMaterial({ map: T.face, alphaTest: 0.5, color: new THREE.Color(css).lerp(new THREE.Color(1, 1, 1), 0.55).multiplyScalar(1.15) }), 4);
  const d = Math.max(0.05, h * 0.028); for (let i = 1; i <= 5; i++) add(new THREE.PlaneGeometry(w, th), i < 5 ? side : face, 0, 0, 0.03 + d * i / 5);
  for (const y of [-h / 2 + 0.05, h / 2 - 0.05]) add(new THREE.BoxGeometry(w - 2 * c, 0.05, 0.07), m.steel, 0, y, 0.02);
  if (posts) for (const x of [-w * 0.32, w * 0.32]) { for (const dx of [-0.16, 0.16]) add(new THREE.CylinderGeometry(0.05, 0.05, h + posts, 10), m.steel, x + dx, -posts / 2, -0.3); for (let y = -h / 2 - posts + 0.25; y < h / 2; y += 0.55) { const q = add(new THREE.CylinderGeometry(0.025, 0.025, 0.63, 6), m.steel, x, y + 0.27, -0.3); q.rotation.z = Math.round(y / 0.55) % 2 ? 0.54 : -0.54; } add(new THREE.BoxGeometry(0.7, 0.06, 0.4), m.dark, x, -h / 2 - posts + 0.03, -0.3); }
  return G;
}

// ---- city towers: eight silhouettes, each a stack of tapering prisms (x, z within +-0.5, y from the ground 0 to the top 1)
const CITY_KINDS = (() => {
  const ngon = (n, turn = 0, sq = 1) => Array.from({ length: n }, (_, i) => { const a = (i + turn) / n * Math.PI * 2; return [Math.cos(a) * 0.5, Math.sin(a) * 0.5 * sq]; });
  const box = [[0.5, 0.5], [-0.5, 0.5], [-0.5, -0.5], [0.5, -0.5]], cut = [[0.5, 0.3], [0.3, 0.5], [-0.3, 0.5], [-0.5, 0.3], [-0.5, -0.3], [-0.3, -0.5], [0.3, -0.5], [0.5, -0.3]], slab = Array.from({ length: 18 }, (_, i) => { const a = (i < 9 ? i / 8 : 1 + (i - 9) / 8) * Math.PI - Math.PI / 2; return [Math.cos(a) * 0.22 + (i < 9 ? 0.28 : -0.28), Math.sin(a) * 0.3]; });
  // [outline, tiers: [y0, y1, size at the bottom, size at the top], heights that carry a glowing ring]
  const defs = [
    [cut, [[0, 0.88, 1, 1], [0.88, 0.95, 0.76, 0.76], [0.95, 1, 0.5, 0.42]], [[0.88, 1], [0.95, 0.76]]],
    [ngon(20), [[0, 0.93, 1, 1], [0.93, 0.965, 1, 0.55], [0.965, 1.06, 0.06, 0.02]], [[0.93, 1]]],
    [ngon(6, 0.5), [[0, 0.8, 1, 0.82], [0.8, 1, 0.82, 0.38], [1, 1.09, 0.05, 0.01]], [[0.8, 0.82]]],
    [slab, [[0, 1, 1, 1], [1, 1.02, 0.7, 0.7]], [[0.985, 1]]],
    [box, [[0, 0.8, 1, 1], [0.8, 0.9, 0.8, 0.8], [0.9, 0.97, 0.58, 0.58], [0.97, 1.07, 0.08, 0.03]], [[0.8, 1], [0.9, 0.8]]],
    [ngon(8, 0.5), [[0, 0.9, 0.86, 1.05], [0.9, 0.94, 1.05, 0.7], [0.94, 1, 0.4, 0.4]], [[0.9, 1.05]]],
    [cut, [[0, 0.7, 1, 0.9], [0.7, 0.96, 0.7, 0.5], [0.96, 1, 0.5, 0.1]], [[0.7, 0.9]]],
    [ngon(3, 0.25).flatMap(([x, z]) => [[x * 0.86 - z * 0.36, z * 0.86 + x * 0.36], [x * 0.86 + z * 0.36, z * 0.86 - x * 0.36]].reverse()), [[0, 0.95, 1.1, 1], [0.95, 1, 1, 0.75]], [[0.95, 1]]],
  ];
  return defs.map(([o, tiers, glow]) => {
    const mk = (list, grow = 1) => { const p = []; for (const [y0, y1, a, b] of list) { for (let i = 0; i < o.length; i++) { const P = o[i], Q = o[(i + 1) % o.length], f = [[P[0] * a, y0, P[1] * a], [Q[0] * a, y0, Q[1] * a], [Q[0] * b, y1, Q[1] * b], [P[0] * b, y1, P[1] * b]].map(q => [q[0] * grow, q[1], q[2] * grow]), c = [0, y1, 0]; for (const t of [[0, 2, 1], [0, 3, 2]]) for (const k of t) p.push(...f[k]); p.push(...f[3], ...c, ...f[2]); } }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.computeVertexNormals(); return g; };
    // The neon ring stands a little proud of the wall and roof, with an open middle: a lid level with the roof made the two flicker.
    const ring = [], mid = []; for (const [y, s] of glow) for (let i = 0; i < o.length; i++) {
      const P = o[i], Q = o[(i + 1) % o.length], at = (p, k, h) => [p[0] * s * k, h, p[1] * s * k], quad = (a, b, c, d) => { ring.push(...a, ...c, ...b, ...a, ...d, ...c); mid.push(...Array(6).fill(y - 0.0008)); }, lo = y - 0.0028, hi = y + 0.0012;
      quad(at(P, 1.02, lo), at(Q, 1.02, lo), at(Q, 1.02, hi), at(P, 1.02, hi)); quad(at(P, 1.02, hi), at(Q, 1.02, hi), at(Q, 0.95, hi), at(P, 0.95, hi));
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(ring, 3)); g.setAttribute('mid', new THREE.Float32BufferAttribute(mid, 1)); g.computeVertexNormals();
    return { body: mk(tiers), glow: g };
  });
})();
