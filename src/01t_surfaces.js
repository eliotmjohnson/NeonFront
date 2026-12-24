await BOOT.step('Painting the surfaces', 0.66);
// =====================================================================  surfaces: colour, bumps, shine and wear, all drawn in code
// Each surface is painted in layers with the same layout: colour, height (turned into a normal map, so seams, bevels
// and rivets catch the light), roughness, and a mask that says what it's made of and where it gets worn or dirty.
// Paint chips off to bare metal where it's knocked; dirt gathers in seams and runs down. Fixed seed: the same look every time.
function seeded(s) { return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
// Tiling noise n x n, 0..1, built from the given numbers of cells across.
function tileNoise(n, seed, freqs) {
  const rnd = seeded(seed), out = new Float32Array(n * n); let amp = 0.5, tot = 0;
  for (const f of freqs) {
    const v = Float32Array.from({ length: f * f }, rnd), i0 = new Uint16Array(n), i1 = new Uint16Array(n), w = new Float32Array(n);
    for (let x = 0; x < n; x++) { const a = x / n * f, i = Math.floor(a), q = a - i; i0[x] = i; i1[x] = (i + 1) % f; w[x] = q * q * (3 - 2 * q); }
    for (let y = 0; y < n; y++) { const r0 = i0[y] * f, r1 = i1[y] * f, wy = w[y]; for (let x = 0; x < n; x++) { const a = v[r0 + i0[x]], b = v[r0 + i1[x]], c = v[r1 + i0[x]], d = v[r1 + i1[x]], t = a + (b - a) * w[x]; out[y * n + x] += amp * (t + (c + (d - c) * w[x] - t) * wy); } }
    tot += amp; amp *= 0.62;
  }
  for (let i = 0; i < out.length; i++) out[i] = clamp((out[i] / tot - 0.5) * 1.7 + 0.5, 0, 1);
  return out;
}
const PN = 512, PATCH = tileNoise(PN, 7, [6, 13, 29, 61, 128]), GRIT = (() => { const r = seeded(19); return Float32Array.from({ length: PN * PN }, r); })();
// What a part is made of. Paint takes the map's colour (PALETTE); the others keep their own.
const STUFF = { paint: 0, comp: 85, rubber: 170, metal: 255 };
// `plan(P)` calls P.panel(...) etc.; returns { map, normalMap, roughnessMap, metalnessMap } (the last two share one
// texture: red = how much of the map's paint colour, green = roughness, blue = metal). `chip`: how battered the paint is.
function paintSurface(size, seed, plan, { bump = 2.2, repeat = [1, 1], stuff = 'paint', chip = 1, patchy = 0.24 } = {}) {
  const mk = () => { const c = document.createElement('canvas'); c.width = c.height = size; return c.getContext('2d', { willReadFrequently: true }); };
  const C = mk(), H = mk(), R = mk(), K = mk(), rnd = seeded(seed), u = size / 1024, gray = v => `rgb(${v},${v},${v})`;
  const LOOK = { paint: ['rgb(224,223,220)', 182], comp: ['rgb(84,90,108)', 190], rubber: ['rgb(60,59,57)', 214], metal: ['rgb(158,156,153)', 108] };
  const box = (g, x, y, w, h, f) => { const a = Math.round(x * size), b = Math.round(y * size); g.fillStyle = f; g.fillRect(a, b, Math.round((x + w) * size) - a, Math.round((y + h) * size) - b); };
  box(C, 0, 0, 1, 1, 'rgb(46,44,41)'); box(H, 0, 0, 1, 1, gray(60)); box(R, 0, 0, 1, 1, gray(215)); box(K, 0, 0, 1, 1, `rgb(0,150,${STUFF.comp})`);
  // Add to the wear (red) or dirt (green) mask only.
  const add = (x, y, w, h, f) => { K.globalCompositeOperation = 'lighter'; K.fillStyle = f; K.fillRect(x * size, y * size, w * size, h * size); K.globalCompositeOperation = 'source-over'; };
  const P = {
    rnd, u, size, C, H, R, K,
    // A raised plate with a bevelled edge, its own slight shade, knocked edges, dirt along the bottom and corner bolts.
    panel(x, y, w, h, o = {}) {
      const g = 2.6 * u / size, kind = o.stuff || stuff, [col, ro] = LOOK[kind], tone = o.tone ?? (rnd() - 0.5) * 0.14, lift = o.lift ?? 150 + rnd() * 40, px = 1 / size;
      x += g; y += g; w -= 2 * g; h -= 2 * g;
      for (let i = 0; i < 5; i++) { const k = i * 1.6 * u / size; box(H, x + k, y + k, w - 2 * k, h - 2 * k, gray(60 + (lift - 60) * (i + 1) / 5)); }
      box(C, x, y, w, h, o.color || col); box(C, x, y, w, h, tone > 0 ? `rgba(255,252,244,${tone})` : `rgba(0,0,0,${-tone})`);
      box(R, x, y, w, h, gray(ro + (rnd() - 0.5) * 40)); box(K, x, y, w, h, `rgb(0,0,${STUFF[kind]})`);
      // Edges get knocked: wear fades over ~2 cm. Dirt sits in the seam and along the bottom.
      for (let i = 0; i < 22; i++) { const f = 1 - i / 22, k = i * u * px, t = 1.01 * u * px, a = `rgb(${Math.round(88 * f * f)},${Math.round(44 * f * f * f)},0)`; add(x + k, y + k, w - 2 * k, t, a); add(x + k, y + h - k - t, w - 2 * k, t, a); add(x + k, y + k, t, h - 2 * k, a); add(x + w - k - t, y + k, t, h - 2 * k, a); }
      if (o.dirt !== 0) { const d = Math.min(h, 0.09), gr = K.createLinearGradient(0, (y + h - d) * size, 0, (y + h) * size); gr.addColorStop(0, 'rgb(0,0,0)'); gr.addColorStop(1, `rgb(0,${o.dirt ?? 70},0)`); add(x, y + h - d, w, d, gr); }
      if (o.bolts !== false) for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) P.bolt(x + (a ? w - 0.018 : 0.018), y + (b ? h - 0.018 : 0.018));
    },
    bolt(x, y) {
      for (const [g, f, r] of [[H, gray(110), 5.4], [H, gray(215), 4], [C, 'rgba(26,22,18,.5)', 5.4], [C, 'rgb(128,125,120)', 3.8], [R, gray(120), 4], [K, `rgb(0,50,${STUFF.metal})`, 4]]) { g.fillStyle = f; g.beginPath(); g.arc(x * size, y * size, r * u, 0, 7); g.fill(); }
      H.fillStyle = gray(120); H.fillRect(x * size - 2.2 * u, y * size - 0.6 * u, 4.4 * u, 1.2 * u);
    },
    // Dirt (and a little rust) running down from something.
    streak(x, y, w, len, k = 90) { const n = Math.max(2, Math.round(w * size / (9 * u))); for (let i = 0; i < n; i++) { const xx = x + w * rnd(), l = len * (0.35 + 0.65 * rnd()), ww = (1.5 + rnd() * 5) * u / size, gr = K.createLinearGradient(0, y * size, 0, (y + l) * size), rust = rnd() < 0.4; gr.addColorStop(0, `rgb(0,${Math.round(k * (0.4 + 0.6 * rnd()))},0)`); gr.addColorStop(1, 'rgb(0,0,0)'); add(xx, y, ww, l, gr); if (rust) { const c = C.createLinearGradient(0, y * size, 0, (y + l) * size); c.addColorStop(0, 'rgba(60,44,40,.25)'); c.addColorStop(1, 'rgba(96,56,30,0)'); C.fillStyle = c; C.fillRect(xx * size, y * size, ww * size, l * size); } } },
    recess(x, y, w, h, shade = 0.45) { for (let i = 0; i < 4; i++) { const k = i * 2 * u / size; box(H, x + k, y + k, w - 2 * k, h - 2 * k, gray(140 - i * 32)); } box(C, x, y, w, h, `rgba(12,11,10,${shade})`); box(R, x, y, w, h, gray(205)); add(x, y, w, h, 'rgb(0,60,0)'); },
    vent(x, y, w, h, n) { P.recess(x, y, w, h, 0.72); for (let i = 0; i < n; i++) { const yy = y + h * (i + 0.25) / n, hh = h * 0.42 / n; box(H, x + 0.008, yy, w - 0.016, hh, gray(190)); box(C, x + 0.008, yy, w - 0.016, hh, 'rgb(122,119,114)'); box(R, x + 0.008, yy, w - 0.016, hh, gray(120)); box(K, x + 0.008, yy, w - 0.016, hh, `rgb(0,50,${STUFF.metal})`); } P.streak(x, y + h, w, 0.16); },
    // A soft knock in the sheet, where the paint is also more likely to have come off.
    dent(x, y, r) { const spot = (g, stops) => { const q = g.createRadialGradient(x * size, y * size, 0, x * size, y * size, r * size); for (const [a, c] of stops) q.addColorStop(a, c); g.fillStyle = q; g.fillRect((x - r) * size, (y - r) * size, 2 * r * size, 2 * r * size); }; spot(H, [[0, 'rgba(70,70,70,.35)'], [0.7, 'rgba(90,90,90,.14)'], [1, 'rgba(90,90,90,0)']]); K.globalCompositeOperation = 'lighter'; spot(K, [[0, 'rgb(40,0,0)'], [1, 'rgb(0,0,0)']]); K.globalCompositeOperation = 'source-over'; },
    dents(n) { for (let i = 0; i < n; i++) P.dent(0.06 + rnd() * 0.88, 0.06 + rnd() * 0.88, 0.01 + rnd() * rnd() * 0.045); },
    label(x, y, text, px, color = 'rgba(30,30,30,.62)') { C.fillStyle = color; C.font = `700 ${px * u}px "Chakra Petch", sans-serif`; C.textBaseline = 'top'; C.fillText(text, x * size, y * size); },
    scratches(n) { for (let i = 0; i < n; i++) { const x = rnd() * size, y = rnd() * size, a = rnd() * 7, l = (8 + rnd() * rnd() * 70) * u; for (const [g, f, w] of [[C, 'rgba(225,222,214,.2)', 0.9], [R, gray(96), 1.4], [H, 'rgba(0,0,0,.16)', 1.2]]) { g.strokeStyle = f; g.lineWidth = w * u; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); } } },
  };
  plan(P);
  // Weather it, pixel by pixel: chips, primer round them, dirt, grain.
  const data = g => g.getImageData(0, 0, size, size), ci = data(C), hi = data(H), ri = data(R), ki = data(K), cd = ci.data, hd = hi.data, rd = ri.data, kd = ki.data, ht = new Float32Array(size * size), M = PN - 1, off = seed * 37, big = size > 1024;
  for (let y = 0, i = 0, j = 0; y < size; y++) for (let x = 0; x < size; x++, i += 4, j++) {
    const X = x, Y = y, px = big ? x >> 1 : x, py = big ? y >> 1 : y, pr = ((py + off) & M) * PN, p = big ? (PATCH[pr + ((px + off) & M)] + PATCH[pr + ((px + (x & 1) + off) & M)]) / 2 : PATCH[pr + ((px + off) & M)], q = PATCH[(((big ? X : X * 2) + off * 3) & M) * PN + (((big ? Y : Y * 2) + 91) & M)], n = GRIT[((Y + (X >> 9) * 77) & M) * PN + ((X + (Y >> 9) * 131) & M)];
    const kind = kd[i + 2] < 43 ? 0 : kd[i + 2] < 128 ? 1 : kd[i + 2] < 213 ? 2 : 3;
    let r = cd[i], g = cd[i + 1], b = cd[i + 2], ro = rd[i], me = kind === 3 ? 255 : 0, tint = kind === 0 ? 255 : 0, h = hd[i], grain = (n - 0.5) * 9;
    if (kind === 0) {
      const t = kd[i] / 255 * 0.62 * chip + p * patchy + q * 0.27 - (0.42 + patchy * 0.44);
      if (t > 0) { r = 138 + q * 34; g = r - 2; b = r - 5; ro = 88 + q * 70; me = 255; tint = 0; h -= 16; }   // through to the metal
      else if (t > -0.012) { const w = q > 0.55 ? 1 : 0; r = r * 0.3 + (w ? 40 : 58); g = g * 0.3 + (w ? 21 : 54); b = b * 0.3 + (w ? 11 : 49); ro = 215; tint = 60; h -= w ? -4 : 8; }   // primer round the chip, or rust creeping under the film
      else { ro += (p - 0.5) * 50; h += (q - 0.5) * 1.6; }
    } else if (kind === 1) { grain = (n - 0.5) * 20 + (q - 0.5) * 9; ro += (q - 0.5) * 46; h += (n - 0.5) * 9 + (q - 0.5) * 7; if (n > 0.985 && q < 0.45) { grain -= 44; h -= 26; } }   // pores
    else if (kind === 2) { grain = (n - 0.5) * 7; h += (n - 0.5) * 12; ro += (p - 0.5) * 24; }
    else { grain = (GRIT[(Y & M) * PN + ((X >> 4) & M)] - 0.5) * 12; ro += (q - 0.5) * 78; }   // brushed
    const d = clamp((kd[i + 1] / 255) * (0.8 + p * 0.5) + (p - 0.72) * 0.15, 0, 0.82), k = 1 - d;
    cd[i] = (r + grain) * k + 34 * d; cd[i + 1] = (g + grain) * k + 36 * d; cd[i + 2] = (b + grain) * k + 44 * d;
    rd[i] = tint * (1 - d * 0.6); rd[i + 1] = ro * k + 226 * d; rd[i + 2] = me * (1 - d * 0.9); ht[j] = h;
  }
  C.putImageData(ci, 0, 0); R.putImageData(ri, 0, 0);
  // Height -> normals (wrapping round, so it tiles); the height itself goes in alpha, for Ultra's depth.
  const nd = new Uint8Array(size * size * 4), m = size - 1, k = bump / 255 * u ** -0.5;
  for (let y = 0, i = 0; y < size; y++) { const r0 = y * size, up = ((y - 1) & m) * size, dn = ((y + 1) & m) * size; for (let x = 0; x < size; x++, i += 4) {
    const dx = (ht[r0 + ((x - 1) & m)] - ht[r0 + ((x + 1) & m)]) * k, dy = (ht[dn + x] - ht[up + x]) * k, l = 127.5 / Math.sqrt(dx * dx + dy * dy + 1);
    nd[i] = 127.5 + dx * l; nd[i + 1] = 127.5 + dy * l; nd[i + 2] = 127.5 + l; nd[i + 3] = clamp(ht[r0 + x], 0, 255);
  } }
  const set = (t, srgb) => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); t.anisotropy = big ? 16 : 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
  const N = set(new THREE.DataTexture(nd, size, size)); N.flipY = true; N.magFilter = THREE.LinearFilter; N.minFilter = THREE.LinearMipmapLinearFilter; N.generateMipmaps = true; N.needsUpdate = true;
  const pack = set(new THREE.CanvasTexture(R.canvas)); return { map: set(new THREE.CanvasTexture(C.canvas), true), normalMap: N, roughnessMap: pack, metalnessMap: pack };
}
// The simple painter, still used for the guns' metal and grips (04g_guns.js).
// `plan(P)` calls P.panel(...) etc.; returns { map, normalMap, roughnessMap }.
function makeSurface(size, seed, base, plan, { bump = 2.2, repeat = [1, 1], rough = 150 } = {}) {
  const mk = () => { const c = document.createElement('canvas'); c.width = c.height = size; return c.getContext('2d', { willReadFrequently: true }); };
  const C = mk(), H = mk(), R = mk(), rnd = seeded(seed), u = size / 1024, gray = v => `rgb(${v},${v},${v})`;
  C.fillStyle = base; C.fillRect(0, 0, size, size); H.fillStyle = gray(60); H.fillRect(0, 0, size, size); R.fillStyle = gray(rough); R.fillRect(0, 0, size, size);
  const box = (g, x, y, w, h, f) => { g.fillStyle = f; g.fillRect(x * size, y * size, w * size, h * size); };
  const P = {
    rnd, u, size, C, H, R,
    // A raised plate with a bevelled edge, its own slight shade, worn bright rim and corner bolts.
    panel(x, y, w, h, o = {}) {
      const g = 5 * u / size, tone = o.tone ?? (rnd() - 0.5) * 0.16, lift = o.lift ?? 150 + rnd() * 40;
      x += g; y += g; w -= 2 * g; h -= 2 * g;
      for (let i = 0; i < 5; i++) { const k = i * 1.6 * u / size; box(H, x + k, y + k, w - 2 * k, h - 2 * k, gray(60 + (lift - 60) * (i + 1) / 5)); }
      box(C, x, y, w, h, tone > 0 ? `rgba(190,205,240,${tone})` : `rgba(0,0,0,${-tone * 2})`);
      box(R, x, y, w, h, gray(rough + (rnd() - 0.5) * 36));
      C.strokeStyle = 'rgba(200,214,245,.16)'; C.lineWidth = 2 * u; C.strokeRect(x * size + u, y * size + u, w * size - 2 * u, h * size - 2 * u);
      R.strokeStyle = gray(rough * 0.55); R.lineWidth = 4 * u; R.strokeRect(x * size + u, y * size + u, w * size - 2 * u, h * size - 2 * u);
      if (o.bolts !== false) for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) P.bolt(x + (a ? w - 0.018 : 0.018), y + (b ? h - 0.018 : 0.018));
    },
    bolt(x, y) { for (const [g, f, r] of [[H, gray(110), 7], [H, gray(235), 5], [C, 'rgba(8,10,16,.7)', 7], [C, 'rgba(150,162,190,.5)', 4.5], [R, gray(70), 5]]) { g.fillStyle = f; g.beginPath(); g.arc(x * size, y * size, r * u, 0, 7); g.fill(); } },
    recess(x, y, w, h, shade = 0.45) { for (let i = 0; i < 4; i++) { const k = i * 2 * u / size; box(H, x + k, y + k, w - 2 * k, h - 2 * k, gray(140 - i * 32)); } box(C, x, y, w, h, `rgba(0,0,0,${shade})`); box(R, x, y, w, h, gray(205)); },
    vent(x, y, w, h, n) { P.recess(x, y, w, h, 0.55); for (let i = 0; i < n; i++) { const yy = y + h * (i + 0.25) / n, hh = h * 0.42 / n; box(H, x + 0.008, yy, w - 0.016, hh, gray(190)); box(C, x + 0.008, yy, w - 0.016, hh, 'rgba(120,134,165,.35)'); box(R, x + 0.008, yy, w - 0.016, hh, gray(110)); } },
    label(x, y, text, px, color = 'rgba(210,222,250,.38)') { C.fillStyle = color; C.font = `700 ${px * u}px "Chakra Petch", sans-serif`; C.textBaseline = 'top'; C.fillText(text, x * size, y * size); },
    scratches(n) { for (let i = 0; i < n; i++) { const x = rnd() * size, y = rnd() * size, a = rnd() * 7, l = (8 + rnd() * rnd() * 60) * u; for (const [g, f, w] of [[C, 'rgba(205,216,240,.09)', 1], [R, gray(80), 1.6], [H, 'rgba(0,0,0,.12)', 1.2]]) { g.strokeStyle = f; g.lineWidth = w * u; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); } } },
  };
  plan(P);
  // Fine grain on the colour, then height -> normals (wrapping round, so it tiles).
  const ci = C.getImageData(0, 0, size, size), cd = ci.data; for (let i = 0; i < cd.length; i += 4) { const n = (rnd() - 0.5) * 12; cd[i] += n; cd[i + 1] += n; cd[i + 2] += n; } C.putImageData(ci, 0, 0);
  const hd = H.getImageData(0, 0, size, size).data, N = mk(), ni = N.createImageData(size, size), nd = ni.data, m = size - 1, at = (x, y) => hd[((y & m) * size + (x & m)) * 4], k = bump / 255;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const dx = (at(x - 1, y) - at(x + 1, y)) * k, dy = (at(x, y + 1) - at(x, y - 1)) * k, l = 127.5 / Math.sqrt(dx * dx + dy * dy + 1), i = (y * size + x) * 4;
    nd[i] = 127.5 + dx * l; nd[i + 1] = 127.5 + dy * l; nd[i + 2] = 127.5 + l; nd[i + 3] = 255;
  }
  N.putImageData(ni, 0, 0);
  const tex = (g, srgb) => { const t = new THREE.CanvasTexture(g.canvas); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
  return { map: tex(C, true), normalMap: tex(N), roughnessMap: tex(R) };
}
// Each surface's layout; `n` is the texture size (1024, or 2048 on Ultra).
const RECIPES = {
  // Floor: cast composite slabs, a steel plate and a rubber walkway.
  deck: n => paintSurface(n, 11, P => {
    P.panel(0, 0, 0.5, 0.5, { dirt: 30 }); P.panel(0.5, 0, 0.5, 0.25, { dirt: 30 }); P.panel(0.5, 0.25, 0.5, 0.25, { dirt: 34, tone: -0.07 }); P.panel(0, 0.5, 0.25, 0.5, { dirt: 30 }); P.panel(0.25, 0.5, 0.75, 0.5, { stuff: 'rubber', color: 'rgb(62,67,82)', dirt: 30, lift: 165 });
    // Anti-slip tread, worn pale on top.
    for (let y = 0; y < 10; y++) for (let x = 0; x < 17; x++) { const px = (0.31 + x * 0.039 + (y % 2) * 0.0195) * P.size, py = (0.553 + y * 0.0435) * P.size, a = (x + y) % 2 ? 0.7 : -0.7; for (const [g, f] of [[P.H, 'rgb(222,222,222)'], [P.C, 'rgba(120,116,110,.1)'], [P.R, 'rgb(172,172,172)']]) { g.save(); g.translate(px, py); g.rotate(a); g.fillStyle = f; g.fillRect(-10 * P.u, -3 * P.u, 20 * P.u, 6 * P.u); g.restore(); } }
    P.recess(0.07, 0.243, 0.36, 0.011, 0.5); P.scratches(60); P.dents(5);
  }, { bump: 1.5, stuff: 'comp' }),
  // Walls: painted steel cladding over a composite kick plate.
  wall: n => paintSurface(n, 23, P => {
    P.panel(0, 0, 0.62, 0.36); P.panel(0.62, 0, 0.38, 0.2); P.panel(0.62, 0.2, 0.38, 0.16); P.panel(0, 0.36, 0.3, 0.42); P.panel(0.3, 0.36, 0.7, 0.42); P.panel(0, 0.78, 1, 0.22, { stuff: 'comp', dirt: 90 });
    P.vent(0.68, 0.05, 0.26, 0.1, 5); P.recess(0.36, 0.42, 0.58, 0.3, 0.3); P.panel(0.366, 0.426, 0.568, 0.288, { bolts: false, lift: 125, tone: -0.08 });
    P.recess(0.05, 0.88, 0.9, 0.012, 0.5); for (const x of [0.02, 0.27, 0.32, 0.59, 0.97]) P.streak(x - 0.006, 0.03, 0.014, 0.2, 120); P.streak(0.36, 0.72, 0.58, 0.06, 70); P.scratches(30); P.dents(9);
  }, { bump: 2.2, repeat: [1, 1.6], chip: 0.75, patchy: 0.1 }),
  // Towers: tall narrow plates, some bare metal.
  tower: n => paintSurface(n, 37, P => {
    for (let i = 0; i < 4; i++) { P.panel(i / 4, 0, 0.25, 0.62, i === 2 ? { stuff: 'metal' } : {}); P.panel(i / 4, 0.62, 0.25, 0.38); if (i % 2) P.vent(i / 4 + 0.05, 0.7, 0.15, 0.16, 7); else P.recess(i / 4 + 0.1, 0.06, 0.05, 0.5, 0.6); P.streak(i / 4 + 0.03, 0.02, 0.19, 0.4, 60); } P.scratches(30); P.dents(8);
  }, { bump: 2.2, repeat: [1, 3] }),
  plat: n => paintSurface(n, 41, P => {
    for (let y = 0; y < 2; y++) for (let x = 0; x < 3; x++) P.panel(x / 3, y / 2, 1 / 3, 0.5, x === 1 && y ? { stuff: 'metal' } : {}); P.recess(0.39, 0.12, 0.22, 0.26, 0.5); P.vent(0.06, 0.62, 0.21, 0.24, 6); P.label(0.72, 0.09, 'NF-31', 46); P.scratches(70); P.dents(14);
  }, { bump: 2.2, chip: 1.05 }),
  // Crates: painted, battered, hazard stripe along the top.
  cover: n => paintSurface(n, 53, P => {
    const s = P.size; P.panel(0, 0.16, 0.5, 0.84); P.panel(0.5, 0.16, 0.5, 0.84); P.recess(0.1, 0.4, 0.3, 0.3, 0.45); P.recess(0.6, 0.4, 0.3, 0.3, 0.45);
    for (const x of [0.12, 0.62]) for (let i = 0; i < 4; i++) P.panel(x, 0.415 + i * 0.068, 0.26, 0.058, { bolts: false, lift: 130, dirt: 20 });   // ribs in the recess
    P.streak(0.1, 0.7, 0.3, 0.14); P.streak(0.6, 0.7, 0.3, 0.14); P.label(0.1, 0.83, 'NF CARGO', 50, 'rgba(236,232,222,.72)'); P.label(0.6, 0.83, 'BAY 31', 50, 'rgba(236,232,222,.72)');
    P.panel(0, 0, 1, 0.16, { bolts: false, lift: 170, tone: 0, dirt: 30 });
    const g = P.C, k = P.K; for (const c of [g, k]) { c.save(); c.beginPath(); c.rect(0, 6 * P.u, s, s * 0.148); c.clip(); }
    // Fixed colours: the stripe must not take the map's paint, so it's marked as coated composite.
    g.fillStyle = '#b98a1c'; g.fillRect(0, 0, s, s * 0.16); g.fillStyle = '#1b1a18'; for (let x = -s; x < s * 2; x += s / 6) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x + s / 12, 0); g.lineTo(x + s / 12 - s * 0.16, s * 0.16); g.lineTo(x - s * 0.16, s * 0.16); g.fill(); }
    k.fillStyle = `rgb(0,20,${STUFF.comp})`; k.fillRect(0, 0, s, s * 0.16);
    for (let i = 0; i < 70; i++) { const x = P.rnd() * s, y = (P.rnd() < 0.5 ? P.rnd() * 0.03 : 0.12 + P.rnd() * 0.03) * s, w = (3 + P.rnd() * 22) * P.u, h = (2 + P.rnd() * 7) * P.u; g.fillStyle = 'rgb(140,137,132)'; g.fillRect(x, y, w, h); k.fillStyle = `rgb(0,0,${STUFF.metal})`; k.fillRect(x, y, w, h); }   // chipped to metal
    g.restore(); k.restore(); P.scratches(70); P.dents(16);
  }, { bump: 2.4, chip: 1.15 }),
};
const SURF = Object.fromEntries(Object.entries(RECIPES).map(([k, f]) => [k, f(1024)]));
// The paint colour of each surface on each map (sRGB). Neutral, a little different everywhere.
const PALETTE = {
  skydock: { wall: 0x59627f, tower: 0x465069, plat: 0x687292, cover: 0x5c647c },
  spire: { wall: 0x59627f, tower: 0x465069, plat: 0x687292, cover: 0x5c647c },
  zenith: { wall: 0x59627f, tower: 0x465069, plat: 0x687292, cover: 0x5c647c },
};
const GLOSS = { skydock: 0.75, spire: 0.4, zenith: 0.3 };   // Ultra: how smooth the damp / polished patches of floor get
const PAINT = Object.fromEntries(['deck', 'wall', 'tower', 'plat', 'cover'].map(k => [k, { value: new THREE.Color(1, 1, 1) }]));
// Wear by position in the world, so no two walls look the same.
// r: broad stains, g: finer blotches, b / a: tiny bumps (a normal map's x and y) for looking at things up close.
const WEAR = (() => {
  const n = 512, d = new Uint8Array(n * n * 4), A = tileNoise(n, 97, [4, 8, 16, 32]), B = tileNoise(n, 98, [16, 32, 64, 128]), D = tileNoise(n, 99, [64, 128, 256]), m = n - 1;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const j = y * n + x, i = j * 4; d[i] = 255 * A[j]; d[i + 1] = 255 * B[j]; d[i + 2] = clamp(127.5 + (D[y * n + ((x - 1) & m)] - D[y * n + ((x + 1) & m)]) * 210, 0, 255); d[i + 3] = clamp(127.5 + (D[((y - 1) & m) * n + x] - D[((y + 1) & m) * n + x]) * 210, 0, 255); }
  const t = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
})();
// Corner shading: how much of the light around each bit of floor is blocked by the walls and boxes next to it, worked
// out from the map grid when a map is built (nothing to compute per frame).
const surfU = { tWear: { value: WEAR }, tOcc: { value: null }, uOccS: { value: new THREE.Vector2(1, 1) }, uGloss: { value: 0 } };
function bakeCorners() {
  const pal = { ...PALETTE.skydock, ...PALETTE[MAP_ID] }; surfU.uGloss.value = GLOSS[MAP_ID] ?? 0.4; for (const k in pal) PAINT[k].value.setHex(pal[k]);
  const K = 10, W = MAP.w * K, H = MAP.h * K, d = new Uint8Array(W * H), half = { '#': [1.5, 1.5, 1], W: [1.5, 1.5, 1], H: [1.5, 1.5, 1], P: [1.5, 1.5, 0.9], m: [1.2, 1.2, 0.85], c: [1.275, 0.825, 0.7], L: [0.35, 0.35, 0.7] }, R = 1.7;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const px = (x + 0.5) / K, py = (y + 0.5) / K, cx = Math.floor(px), cy = Math.floor(py); let light = 1;
    for (let j = cy - 1; j <= cy + 1; j++) for (let i = cx - 1; i <= cx + 1; i++) {
      if (i < 0 || j < 0 || i >= MAP.w || j >= MAP.h) continue; const b = half[MAP.at(i, j)]; if (!b) continue;
      const B = BLOCK_AT.get(j * MAP.w + i), dx = Math.max(0, Math.abs(px - i - 0.5) * CELL - b[0]), dy = Math.max(0, Math.abs(py - j - 0.5) * CELL - (B ? (B.maxz - B.minz) / 2 : b[1])); let far = Math.hypot(dx, dy);
      if (B?.cut) { const X = (px - MAP.w / 2) * CELL, Z = (py - MAP.h / 2) * CELL; for (const c of B.cut) if (!c[1]) far = Math.max(far, c[0] * X + c[2] * Z - c[3]); } const q = 1 - far / R;
      if (q > 0) light = Math.min(light, 1 - 0.62 * b[2] * q * q) * (light < 1 ? 1 - 0.18 * q : 1);
    }
    if (MAP.T) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {   // the foot of a ledge
      const i = cx + dx, j = cy + dy; if (i < 0 || j < 0 || i >= MAP.w || j >= MAP.h || !MAP.hasFloor(i, j)) continue; const X = (px - MAP.w / 2) * CELL, Z = (py - MAP.h / 2) * CELL, ex = dx ? (Math.max(cx, i) - MAP.w / 2) * CELL : X, ez = dy ? (Math.max(cy, j) - MAP.h / 2) * CELL : Z;
      const up = planeAt(MAP.T, j * MAP.w + i, i, j, ex, ez) - planeAt(MAP.T, cy * MAP.w + cx, cx, cy, ex, ez), q = 1 - Math.hypot(ex - X, ez - Z) / R; if (up > 0.3 && q > 0) light = Math.min(light, 1 - 0.55 * Math.min(1, up / 1.2) * q * q);
    }
    d[y * W + x] = 255 * light;
  }
  surfU.tOcc.value?.dispose(); const t = new THREE.DataTexture(d, W, H, THREE.RedFormat); t.magFilter = t.minFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true;
  surfU.tOcc.value = t; surfU.uOccS.value.set(1 / (MAP.w * CELL), 1 / (MAP.h * CELL));
}
// Ultra's depth: follows the eye's ray down into the height map (alpha of the normal map) for up to DEPTH metres.
const PARALLAX_PARS = `#include <clipping_planes_pars_fragment>
  #if defined(NF_ULTRA) && defined(USE_NORMALMAP)
    vec2 pUv; vec2 rawUv() { return vNormalMapUv; }
    #define vMapUv pUv
    #define vNormalMapUv pUv
    #define vRoughnessMapUv pUv
    #define vMetalnessMapUv pUv
  #endif`;
const PARALLAX = `#include <clipping_planes_fragment>
  #if defined(NF_ULTRA) && defined(USE_NORMALMAP)
  {
    pUv = rawUv(); vec2 g0 = dFdx(pUv), g1 = dFdy(pUv); vec3 q0 = dFdx(vSP), q1 = dFdy(vSP), pN = normalize(vSN), pV = vSP - cameraPosition;
    float far = length(pV); pV /= max(far, 1e-4); float fade = 1.0 - smoothstep(7.0, 12.0, far);
    if (fade > 0.0) {
      vec3 a = cross(q1, pN), b = cross(pN, q0); float det = dot(q0, a);
      if (abs(det) > 1e-12) {
        vec2 dir = vec2(dot(a * g0.x + b * g1.x, pV), dot(a * g0.y + b * g1.y, pV)) / det / max(-dot(pV, pN), 0.3) * 0.022 * fade;
        float d = 0.0, h = 1.0, ph = 1.0; const float st = 1.0 / 10.0;
        for (int i = 0; i < 10; i++) { h = 1.0 - textureGrad(normalMap, pUv + dir * d, g0, g1).a * 1.18; if (d >= h) break; ph = h - d; d += st; }
        float over = max(d - h, 0.0); d -= st * over / max(over + max(ph, 0.0), 1e-4);
        pUv += dir * clamp(d, 0.0, 1.0);
      }
    }
  }
  #endif`;
// Adds the map's paint colour, wear, dirt, corner shading and close-up bumps to a standard material.
//   paint: which PAINT colour; turn: 'any' (floors: each cell turned and mirrored its own way), 'mirror' (walls), '' (has lettering).
//   scan: a photo-scanned surface laid over it by position in the world (tools: pack/surf.py). size: metres per repeat; look / dent / shine:
//   how strongly its brightness, bumps and roughness show.
const SCAN = { floor: { size: 3.1, look: 1, dent: 0.6, shine: 1 }, steel: { size: 2.3, look: 1.5, dent: 2.2, shine: 2 } };
function worn(mat, { wear = 1, paint = 'deck', turn = '', scan = 'steel' } = {}) {
  const Q = SCAN[scan];
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, surfU, { tFlr: GI.u.tFlr, uFlrOn: GI.u.uGIt }, { uWear: { value: wear }, uPaint: PAINT[paint], tScanD: { value: MODEL_MAPS[`s_${scan}_d`] }, tScanN: { value: MODEL_MAPS[`s_${scan}_n`] } });
    const setUv = ['Map MAP map', 'NormalMap NORMALMAP normalMap', 'RoughnessMap ROUGHNESSMAP roughnessMap', 'MetalnessMap METALNESSMAP metalnessMap'].map(q => { const [v, d, t] = q.split(' '); return `
      #ifdef USE_${d}
        v${v}Uv = (${t}Transform * vec3(sU, 1.0)).xy;
      #endif`; }).join('');
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSP; varying vec3 vSN; varying float vTone;').replace('#include <uv_vertex>', `#include <uv_vertex>
      vec3 sC = modelMatrix[3].xyz;
      #ifdef USE_INSTANCING
        sC += instanceMatrix[3].xyz;
      #endif
      vec3 sH = fract(sin(vec3(dot(sC.xz, vec2(12.71, 31.17)), dot(sC.xz, vec2(26.95, 18.33)), dot(sC.xz, vec2(41.31, 7.77)))) * 4375.85);
      vTone = sH.z; vec2 sU = uv;
      ${turn ? 'if (sH.x > 0.5) sU.x = 1.0 - sU.x;' : ''}
      ${turn === 'any' ? 'if (normal.y > 0.5) { if (sH.y > 0.5) sU = sU.yx; if (sH.z > 0.5) sU.y = 1.0 - sU.y; }' : ''}
      ${setUv}`).replace('#include <project_vertex>', `#include <project_vertex>
      vec4 sP = vec4(transformed, 1.0); vec3 sN = objectNormal;
      #ifdef USE_INSTANCING
        sP = instanceMatrix * sP; sN = mat3(instanceMatrix) * sN;
      #endif
      vSP = (modelMatrix * sP).xyz; vSN = mat3(modelMatrix) * sN;`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vSP; varying vec3 vSN; varying float vTone; uniform sampler2D tWear, tOcc, tScanD, tScanN; uniform vec2 uOccS; uniform sampler2D tFlr; uniform float uFlrOn; uniform float uWear, uGloss; uniform vec3 uPaint;')
      .replace('#include <clipping_planes_pars_fragment>', PARALLAX_PARS)
      .replace('#include <clipping_planes_fragment>', PARALLAX)
      .replace('#include <map_fragment>', `#include <map_fragment>
      vec3 aN = abs(normalize(vSN)); bool flat_ = aN.y > 0.6;
      vec2 wUv = flat_ ? vSP.xz : aN.x > aN.z ? vSP.zy : vSP.xy;
      float wA = texture2D(tWear, wUv * 0.043).r;
      float wB = texture2D(tWear, flat_ ? wUv * 0.21 + 0.37 : wUv * vec2(0.33, 0.045) + 0.37).g;   // on walls it's drawn out into runs of dirt
      vec2 cUv = vec2(wUv.x, -wUv.y) / ${Q.size.toFixed(2)} + (flat_ ? vec2(0.0) : vec2(0.0, dot(floor(vSP.xz / 3.0), vec2(0.37, 0.61))));
      vec3 cD = texture2D(tScanD, cUv).rgb; float cL = pow(cD.r * cD.r * 3.0, ${Q.look.toFixed(2)}), cR = clamp((cD.b * 2.0 - 1.0) * ${Q.shine.toFixed(2)} * 3.0, -0.35, 0.35);
      diffuseColor.rgb = mix(diffuseColor.rgb * min(cL, 2.2), vec3(0.16, 0.085, 0.05) * min(cL, 1.6), cD.g * 0.8);
      float stain = (wA - 0.5) * (flat_ ? 0.05 : 0.14) + (wB - 0.5) * (flat_ ? 0.04 : 0.12), grime = 0.0;
      diffuseColor.rgb *= (1.0 + stain * uWear) * (0.95 + 0.1 * vTone);
      float shade = 1.0, wy = vSP.y; vec2 oUv = vSP.xz * uOccS + 0.5;
      if (uFlrOn > 0.5) { vec2 fp = vSP.xz + normalize(vSN).xz * 0.3, fg = fp * uOccS + 0.5, fs = vec2(textureSize(tFlr, 0)); vec4 ff = texture2D(tFlr, fg); vec2 fv = (fract(fg * fs) - 0.5) * 3.0; wy -= ff.x + ff.y * fv.x + ff.z * fv.y; }   // height above the floor there
      if (wy > -0.3 && oUv.x > 0.0 && oUv.y > 0.0 && oUv.x < 1.0 && oUv.y < 1.0) {
        if (flat_) { if (wy < 0.2) { shade = mix(1.0, texture2D(tOcc, oUv).r, 0.45); grime = (1.0 - shade) * (0.4 + wB); } else grime = 0.3 * wA + 0.1; }
        else { float g = clamp(wy / 1.5, 0.0, 1.0); shade = mix(0.82, 1.0, g * (2.0 - g)); grime = 0.75 * (1.0 - smoothstep(0.0, 0.75, wy + (wB - 0.5) * 0.9)); }
      }
      grime = clamp(grime + smoothstep(0.62, 0.95, wB) * 0.08, 0.0, 0.8) * uWear;`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      #ifdef USE_ROUGHNESSMAP
        diffuseColor.rgb *= mix(vec3(1.0), uPaint, texelRoughness.r);
      #endif
      diffuseColor.rgb = mix(diffuseColor.rgb, flat_ && wy > 0.2 ? vec3(0.12, 0.13, 0.17) : vec3(0.028, 0.030, 0.042), grime) * shade;   // dust on top of things, dirt lower down
      #ifdef NF_ULTRA
        if (flat_) { float wet = smoothstep(0.6, 0.72, wA + (wB - 0.5) * 0.12) * uGloss; diffuseColor.rgb *= 1.0 - 0.35 * wet; roughnessFactor = mix(roughnessFactor, 0.16, wet); }
      #endif
      roughnessFactor *= 1.0 + cR; roughnessFactor = mix(roughnessFactor, 0.85, cD.g);
      roughnessFactor = clamp(mix(roughnessFactor * (1.0 + stain * 0.9 * uWear), 0.92, grime), 0.08, 1.0);`)
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor *= 1.0 - grime;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { vec3 cN = texture2D(tScanN, cUv).rgb; vec2 dB = (cN.rg - 0.5) * 2.0 * ${Q.dent.toFixed(2)};
      #ifdef NF_ULTRA
        dB += (texture2D(tWear, wUv * 6.3 + 0.19).ba - 0.5) * 0.16 * uWear;
      #endif
      normal = normalize(normal + (viewMatrix * vec4(flat_ ? vec3(dB.x, 0.0, dB.y) : aN.x > aN.z ? vec3(0.0, dB.y, dB.x) : vec3(dB, 0.0), 0.0)).xyz); }`);
  };
  mat.customProgramCacheKey = () => 'worn' + turn + scan;
  return mat;
}
// Ultra: twice the texture detail and real depth in seams, vents and recesses. The big textures are drawn the first
// time Ultra is chosen, one surface at a time so the game doesn't freeze, then kept for switching back and forth.
const SURF_BIG = {};
let surfWant = '';
function surfaceQuality() {
  const want = settings.quality === 'ultra' ? 'ultra' : 'std'; if (want === surfWant) return; surfWant = want;
  const use = (k, S) => { const m = MAT[k], on = want === 'ultra'; Object.assign(m, S); if (!!m.defines.NF_ULTRA !== on) { if (on) m.defines.NF_ULTRA = 1; else delete m.defines.NF_ULTRA; m.needsUpdate = true; } };
  if (want === 'std') { for (const k in SURF) use(k, SURF[k]); return; }
  const todo = Object.keys(RECIPES), next = () => { if (surfWant !== 'ultra' || !todo.length) return; const k = todo.shift(); use(k, SURF_BIG[k] ||= RECIPES[k](2048)); setTimeout(next, 30); };
  next();
}
