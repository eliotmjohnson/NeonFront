// =====================================================================  Undercity: how it looks (layout: 00m_undercity.js)
// Buildings are the solid blocks up to 9 m, drawn 20-45 m high: shop fronts at street level, two floors of real windows, painted floors above.
// Everything that glows is a "card": one picture atlas, one draw call. The wet ground mirrors the cards (ucMirror), the rain takes its colour from the baked light.
LOOKS.undercity = { env: 'city', at: [-15, 3, 1.5], envK: 1.15, hemi: [0x6a5cff, 0x1a1428, 0.9], sun: [0xc2c8ff, 2.8], rim: 0, soldier: 0.35, bloom: 0.55, fog: 0.0062, deck: [1, 0.42], metal: 1, lamp: 0, bounce: [0, 0], skyK: 3.4, fill: [0.195, 0.18, 0.235] };
PALETTE.undercity = { wall: 0x747a98, tower: 0x5c637f, plat: 0x727b9c, cover: 0x666e8c };
GLOSS.undercity = 0;
GRADES.undercity = { exposure: 1.514, contrast: 1.13, sat: 1.14, shadow: [0.80, 0.90, 1.18], light: [1.07, 1.0, 0.95], vig: 0.2, grain: 0.014, shafts: 0 };
const UC_PINK = new THREE.Color(1, 0.1, 0.42), UC_CYAN = NEON.cyan, UC_VIOLET = NEON.violet, UC_WARM = new THREE.Color(1, 0.62, 0.36), UC_T = { value: 0 };
const ucRnd = (x, y, k = 0) => cellRnd(x + 0.5, y + 0.5, k + 20);

// ---- pictures: signs in an invented script and invented names, shop windows, vending machines, lit flats
const UC_AT = {};   // name: [[u, v, width, height] ...] in the atlas
const UC_SCRIPT = ['04004043 2226', '00064643 .22', '20024024 0646', '0343 2006 .44', '00400313 1646 .43', '402006 2646', '0040 2023 03264326', '06004024 .46', '01214106 .26', 'o22 0646 2446', '00034340 2346', '4004 0444 2446', '0040 1016 3036 .23', '02204246 0206', '0046 4024 .06', '00064640 .23', '0343 0006 .41 .45', '20260646 .02 .42', '400003430616', '0020204246 0406', 'o24 0040 2022', '064200 .44', '0040064603', '10130316 4046'];
function ucAtlas() {
  const S = 2048, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'), rnd = seeded(303), P = ['#ff2f86', '#22d3ff', '#9a5bff', '#ff5fb8', '#5af0ff', '#c89bff'], slot = (k, x, y, w, h, fn) => { (UC_AT[k] ||= []).push([x / S, 1 - (y + h) / S, w / S, h / S]); g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x, y); fn(w, h); g.restore(); };
  g.fillStyle = '#000'; g.fillRect(0, 0, S, S); g.lineCap = g.lineJoin = 'round';
  // The city's own script (Eliot: no English here, it's eerier). One letter per code: strokes on a grid 4 wide and 6 high, '.' a dot, 'o' a ring. The same letters come back in every word, so it reads as a language.
  const glyph = (x, y, s, id, w = s) => { const X = v => x + w * (0.1 + 0.2 * v), Y = v => y + s * (0.08 + 0.14 * v), lw = g.lineWidth; g.beginPath();
    for (const p of UC_SCRIPT[id % UC_SCRIPT.length].split(' ')) if (p[0] === '.') { g.moveTo(X(+p[1]) - lw * 0.1, Y(+p[2])); g.lineTo(X(+p[1]) + lw * 0.1, Y(+p[2])); } else if (p[0] === 'o') { g.moveTo(X(+p[1]) + s * 0.12, Y(+p[2])); g.arc(X(+p[1]), Y(+p[2]), s * 0.12, 0, 7); } else for (let k = 0; k < p.length; k += 2) g[k ? 'lineTo' : 'moveTo'](X(+p[k]), Y(+p[k + 1]));
    g.stroke(); };
  const glow = (col, w, fn) => { g.strokeStyle = g.fillStyle = col; g.shadowColor = col; for (const [b, a] of [[w * 3.4, 0.5], [w * 1.4, 0.8]]) { g.shadowBlur = b; g.globalAlpha = a; g.lineWidth = w; fn(); } g.shadowBlur = 0; g.globalAlpha = 1; g.strokeStyle = g.fillStyle = '#fff'; g.globalAlpha = 0.75; g.lineWidth = w * 0.38; fn(); g.globalAlpha = 1; };
  const box = (w, h, col, a = 0.16) => { g.fillStyle = '#07060d'; g.fillRect(0, 0, w, h); const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, col); q.addColorStop(1, '#0a0716'); g.globalAlpha = a; g.fillStyle = q; g.fillRect(0, 0, w, h); g.globalAlpha = 1; };
  const word = (t, x, y, px, col, solid) => {   // t: any letters, each stands for one of the script's
    px = Math.min(px, 370 / t.length / 0.74); const w = px * 0.62, step = px * 0.74, x0 = x - ((t.length - 1) * step + w) / 2, draw = () => [...t].forEach((c, k) => { if (c !== ' ') glyph(x0 + k * step, y - px / 2, px, c.charCodeAt(0) * 5, w); });
    if (solid) { g.strokeStyle = col; g.lineWidth = px * 0.13; draw(); } else glow(col, px * 0.13, draw); };
  const W = ['NOMI NOODLE', 'KORA MARKET', 'ZUNO REPAIR', 'VEKTRA', 'HALO PAWN', 'OTOMA BAR', 'LOWLINE 7', 'SYNTH TEA', 'MIRU CLINIC', 'DEEP 88', 'RAIN HOTEL', 'KUMO DATA'];
  W.forEach((t, i) => slot('fascia', (i % 4) * 512, Math.floor(i / 4) * 128, 512, 128, (w, h) => { const col = P[i % 6], solid = i % 3 === 1; box(w, h, col, solid ? 0.95 : 0.2);
    if (solid) { g.strokeStyle = '#12081c'; g.lineWidth = 9; glyph(26, 30, 66, i); word(t, 300, 68, 50, '#12081c', true); } else { glow(col, 9, () => glyph(26, 30, 66, i)); word(t, 300, 68, 48, col); g.strokeStyle = col; g.globalAlpha = 0.8; g.lineWidth = 4; g.strokeRect(9, 9, w - 18, h - 18); g.globalAlpha = 1; } }));
  for (let i = 0; i < 16; i++) slot('blade', i * 128, 384, 128, 512, (w, h) => { const col = P[(i * 5 + 1) % 6], solid = i % 4 === 2; box(w, h, col, solid ? 0.9 : 0.14); const n = 4 + i % 2, s = Math.min(76, 430 / n - 8), y0 = (h - n * (s + 12)) / 2;
    if (solid) { g.strokeStyle = '#fff'; g.lineWidth = 9; for (let k = 0; k < n; k++) glyph((w - s) / 2, y0 + k * (s + 12), s, i * 7 + k); } else { for (let k = 0; k < n; k++) glow(k ? col : P[(i + 3) % 6], 9, () => glyph((w - s) / 2, y0 + k * (s + 12), s, i * 7 + k)); }
    g.strokeStyle = solid ? '#fff' : P[(i + 2) % 6]; g.lineWidth = 5; g.globalAlpha = 0.85; g.strokeRect(8, 8, w - 16, h - 16); g.globalAlpha = 1; });
  for (let i = 0; i < 7; i++) slot('icon', i * 256, 896, 256, 256, (w, h) => { const col = P[i % 6]; box(w, h, col, 0.2); const C = [
    () => { g.beginPath(); g.arc(128, 142, 62, 0, Math.PI); g.closePath(); g.moveTo(92, 112); g.quadraticCurveTo(80, 90, 96, 68); g.moveTo(128, 112); g.quadraticCurveTo(116, 90, 132, 60); g.moveTo(164, 112); g.quadraticCurveTo(152, 90, 168, 68); g.stroke(); },
    () => { g.beginPath(); g.ellipse(118, 128, 62, 34, 0, 0, 7); g.moveTo(180, 128); g.lineTo(216, 96); g.lineTo(216, 160); g.closePath(); g.moveTo(86, 120); g.arc(82, 120, 4, 0, 7); g.stroke(); },
    () => { g.beginPath(); g.moveTo(80, 72); g.lineTo(176, 72); g.lineTo(128, 136); g.closePath(); g.moveTo(128, 136); g.lineTo(128, 190); g.moveTo(96, 192); g.lineTo(160, 192); g.stroke(); },
    () => { g.beginPath(); for (let k = 0; k <= 6; k++) { const a = k / 6 * 6.283; g.lineTo(128 + Math.cos(a) * 70, 128 + Math.sin(a) * 70); } g.moveTo(158, 128); g.arc(128, 128, 30, 0, 7); g.stroke(); },
    () => { g.beginPath(); g.moveTo(150, 50); g.lineTo(92, 140); g.lineTo(130, 140); g.lineTo(108, 206); g.lineTo(170, 112); g.lineTo(130, 112); g.closePath(); g.stroke(); },
    () => { g.beginPath(); g.arc(128, 128, 66, 0, 7); g.moveTo(128, 62); g.bezierCurveTo(190, 110, 66, 150, 128, 194); g.stroke(); },
    () => { g.beginPath(); g.moveTo(62, 176); g.lineTo(62, 92); g.lineTo(98, 128); g.lineTo(128, 74); g.lineTo(158, 128); g.lineTo(194, 92); g.lineTo(194, 176); g.closePath(); g.stroke(); }];
    glow(col, 10, C[i]); });
  const person = (x, y, s) => { g.beginPath(); g.ellipse(x, y, 0.13 * s, 0.165 * s, 0, 0, 7); g.fill(); g.beginPath(); g.moveTo(x - 0.06 * s, y + 0.1 * s); g.lineTo(x - 0.07 * s, y + 0.23 * s); g.bezierCurveTo(x - 0.24 * s, y + 0.33 * s, x - 0.33 * s, y + 0.34 * s, x - 0.35 * s, y + 0.72 * s); g.lineTo(x - 0.33 * s, y + 3 * s); g.lineTo(x + 0.33 * s, y + 3 * s); g.lineTo(x + 0.35 * s, y + 0.72 * s); g.bezierCurveTo(x + 0.33 * s, y + 0.34 * s, x + 0.24 * s, y + 0.33 * s, x + 0.07 * s, y + 0.23 * s); g.lineTo(x + 0.06 * s, y + 0.1 * s); g.fill(); };
  slot('white', 7 * 256, 896, 256, 256, (w, h) => { g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); });
  // Shop windows, seen through wet glass: shelves of goods in front of a lit back wall.
  for (let i = 0; i < 4; i++) slot('shop', i * 512, 1152, 512, 512, (w, h) => { const col = ['255,95,170', '70,205,255', '255,170,110', '165,110,255'][i], q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, `rgba(${col},.95)`); q.addColorStop(0.5, `rgba(${col},.5)`); q.addColorStop(1, `rgba(${col},.16)`); g.fillStyle = '#0d0a16'; g.fillRect(0, 0, w, h); g.fillStyle = q; g.fillRect(0, 0, w, h); g.filter = 'blur(0.7px)';
    const tones = [['190,70,110', '230,215,225', '70,120,150', '120,60,140'], ['60,130,160', '215,230,235', '90,80,150', '160,80,120'], ['200,130,90', '235,225,205', '150,70,80', '90,110,120'], ['130,90,190', '225,215,240', '60,120,150', '190,80,130']][i];
    for (let y = 0; y < 6; y++) { const Y = 80 + y * 80; let x = 8; const q = g.createLinearGradient(0, Y - 70, 0, Y); q.addColorStop(0, `rgba(${col},.75)`); q.addColorStop(0.35, 'rgba(255,240,250,.12)'); q.addColorStop(1, 'rgba(6,4,12,.55)'); g.fillStyle = q; g.fillRect(0, Y - 70, w, 70);   // a lamp under each shelf, shadow behind the goods
      while (x < w - 16) { const n = 2 + Math.floor(rnd() * 6), bw = 9 + rnd() * 15, bh = 22 + rnd() * 34, kind = rnd(), tone = tones[Math.floor(rnd() * 4)].split(','), dim = 0.35 + rnd() * 0.5; if (rnd() < 0.12) { x += 26; continue; }
        for (let k = 0; k < n && x < w - bw; k++) { const b = g.createLinearGradient(x, 0, x + bw, 0), c = v => `rgb(${tone.map(t => Math.round(t * v * dim)).join()})`; b.addColorStop(0, c(0.45)); b.addColorStop(0.3, c(1.25)); b.addColorStop(1, c(0.3)); g.fillStyle = b; if (kind < 0.4) { g.fillRect(x, Y - bh * 0.7, bw, bh * 0.7); g.fillRect(x + bw * 0.32, Y - bh, bw * 0.36, bh * 0.32); } else if (kind < 0.8) g.fillRect(x, Y - bh, bw, bh); else { g.beginPath(); g.ellipse(x + bw / 2, Y - bw * 0.55, bw / 2, bw * 0.55, 0, 0, 7); g.fill(); } g.fillStyle = 'rgba(8,5,14,.4)'; g.fillRect(x, Y - bh * 0.42, bw, 3); g.fillStyle = 'rgba(255,255,255,.3)'; g.fillRect(x + bw * 0.24, Y - bh * 0.62, 1.6, bh * 0.4); x += bw + 1.5; } x += 5 + rnd() * 12; }
      g.fillStyle = 'rgba(12,8,20,.95)'; g.fillRect(0, Y, w, 6); g.fillStyle = `rgba(${col},.9)`; g.fillRect(0, Y + 6, w, 2.5); }
    if (i % 2) { g.fillStyle = 'rgba(8,5,14,.9)'; const X = 150 + rnd() * 200; person(X, 250, 150); }   // the keeper
    const f = g.createLinearGradient(0, 0, w, h); f.addColorStop(0.3, 'rgba(200,215,255,0)'); f.addColorStop(0.42, 'rgba(200,215,255,.10)'); f.addColorStop(0.5, 'rgba(200,215,255,.02)'); f.addColorStop(0.62, 'rgba(200,215,255,.08)'); f.addColorStop(0.66, 'rgba(200,215,255,0)'); g.fillStyle = f; g.fillRect(0, 0, w, h); g.filter = 'none'; });   // the street in the glass
  for (let i = 0; i < 6; i++) slot('vend', i * 192, 1664, 192, 384, (w, h) => { const col = P[i]; g.fillStyle = '#0b0912'; g.fillRect(0, 0, w, h); g.globalAlpha = 0.9; g.fillStyle = col; g.fillRect(8, 8, w - 16, 46); g.globalAlpha = 0.22; g.fillRect(8, 62, w - 16, 226); g.globalAlpha = 1; g.strokeStyle = '#0b0912'; g.lineWidth = 6; for (let k = 0; k < 3; k++) glyph(34 + k * 44, 13, 36, i * 3 + k + 60);
    for (let y = 0; y < 4; y++) for (let x = 0; x < 6; x++) { g.fillStyle = [col, '#ffe9f4', '#8fe9ff', '#ffb08a', '#b9a0ff'][Math.floor(rnd() * 5)]; g.globalAlpha = 0.9; g.fillRect(18 + x * 27, 74 + y * 54, 17, 34); g.globalAlpha = 1; g.fillStyle = 'rgba(255,255,255,.85)'; g.fillRect(16 + x * 27, 112 + y * 54, 21, 4); }
    g.fillStyle = '#1b1828'; g.fillRect(12, 298, w - 24, 74); g.fillStyle = col; g.fillRect(24, 308, 60, 8); g.fillStyle = '#05040a'; g.fillRect(24, 330, w - 48, 34); });
  // Lit flats: blinds, curtains, plants, someone at home.
  for (let i = 0; i < 14; i++) slot('win', 1152 + (i % 7) * 128, 1664 + Math.floor(i / 7) * 192, 128, 192, (w, h) => { const col = ['255,178,120', '255,120,190', '120,214,255', '255,205,160', '176,130,255', '255,160,110', '130,190,255'][i % 7], q = g.createRadialGradient(64, 50, 6, 64, 80, 150); q.addColorStop(0, `rgba(${col},1)`); q.addColorStop(1, `rgba(${col},.2)`); g.fillStyle = '#0b0812'; g.fillRect(0, 0, w, h); g.fillStyle = q; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(12,8,20,.8)';
    if (i % 5 === 0) for (let y = 0; y < (i > 6 ? 192 : 110); y += 9) g.fillRect(0, y, w, 5); else if (i % 5 === 1) { g.fillRect(0, 0, 30, h); g.fillRect(100, 0, 28, h); } else if (i % 5 === 2) { person(80, 104, 96); } else if (i % 5 === 3) { for (let k = 0; k < 9; k++) { g.beginPath(); g.ellipse(24 + k * 4, 150 - k * 7, 5, 22, k * 0.5 - 2, 0, 7); g.fill(); } g.fillRect(24, 160, 34, 32); } else { g.fillRect(0, 126, 80, 66); g.fillRect(88, 60, 26, 10); }
    g.fillStyle = 'rgba(8,6,14,.95)'; g.fillRect(61, 0, 5, h); });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

// ---- materials
const UC_WET = `   // how deep the water stands here (0 damp, 1 a puddle), from the same stains the ground is worn by
  float ucPuddle(vec2 xz) { return smoothstep(0.485, 0.56, texture2D(tWear, xz * 0.031).r * 0.80 + texture2D(tWear, xz * 0.12 + 0.37).g * 0.18); }`;
const UC_RIPPLE = `
  vec2 ucRipple(vec2 p, float t) { vec2 o = vec2(0.0); for (int i = 0; i < 3; i++) { vec2 q = p * (1.7 + float(i) * 0.6) + float(i) * 3.7, c = floor(q), f = fract(q) - 0.5; float k = t * 1.1 + fract(sin(dot(c, vec2(12.9, 78.2)) + float(i)) * 43758.5); vec3 h = fract(sin(vec3(dot(c, vec2(127.1, 311.7)), dot(c, vec2(269.5, 183.3)), dot(c, vec2(419.2, 371.9))) + floor(k)) * 43758.5); f -= (h.xy - 0.5) * 0.5; float r = length(f), a = fract(k), w = (r - a * 0.42) * 26.0; o += f / max(r, 0.02) * sin(clamp(w, -3.14, 3.14)) * (1.0 - a) * smoothstep(0.45, 0.3, r); } return o; }`;
function ucMat() {
  if (ucMat.m) return ucMat.m;
  const std = (o, w = null) => { const m = new THREE.MeshStandardMaterial(o); return w ? giLit(worn(m, w), { world: true }) : giLit(m, { off: 0.2 }); }, m = modelMat();
  const con = paintSurface(1024, 211, P => {   // cast concrete: big plates, tie holes, stains running down from the joints
    P.panel(0, 0, 0.5, 0.5, { bolts: false, dirt: 60, lift: 160 }); P.panel(0.5, 0, 0.5, 0.5, { bolts: false, dirt: 60, lift: 156 }); P.panel(0, 0.5, 1, 0.5, { bolts: false, dirt: 90, lift: 158 });
    for (const x of [0.12, 0.38, 0.62, 0.88]) for (const y of [0.12, 0.4, 0.62, 0.9]) P.recess(x - 0.006, y - 0.006, 0.012, 0.012, 0.6); for (let i = 0; i < 9; i++) P.streak(P.rnd() * 0.9, P.rnd() < 0.5 ? 0.01 : 0.5, 0.03 + P.rnd() * 0.1, 0.35, 95); P.dents(6);
  }, { stuff: 'comp', bump: 1.7 });
  const tile = paintSurface(512, 223, P => { for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) P.panel(x / 8, y / 8, 1 / 8, 1 / 8, { bolts: false, stuff: 'rubber', color: ['rgb(96,104,128)', 'rgb(88,96,122)', 'rgb(104,110,134)'][(x * 3 + y * 5) % 3], dirt: 22, lift: 170 }); }, { stuff: 'rubber', bump: 1.6 });
  const tin = paintSurface(512, 227, P => { P.panel(0, 0, 1, 1, { bolts: false, dirt: 60, lift: 160, tone: 0 }); P.scratches(50); P.dents(12); for (let i = 0; i < 5; i++) P.streak(P.rnd() * 0.9, 0.02, 0.08, 0.5, 80); }, { chip: 1, patchy: 0.2 });
  const street = paintSurface(1024, 233, P => {   // worn pavers with a steel drain across
    let y = 0; for (const h of [0.25, 0.25, 0.06, 0.22, 0.22]) { if (h < 0.1) { for (let x = 0; x < 24; x++) { P.panel(x / 24, y, 1 / 24, h, { bolts: false, stuff: 'metal', tone: -0.12, lift: 120, dirt: 0 }); } } else { const n = h > 0.23 ? 3 : 4, o = y > 0.4 ? 0.12 : 0; for (let x = 0; x < n; x++) P.panel(x / n, y, 1 / n, h, { bolts: false, color: 'rgb(66,69,82)', dirt: 26, lift: 150 }); } y += h; } P.scratches(24); P.dents(7);
  }, { stuff: 'comp', bump: 1.5 });
  const cloth = canvasTex(256, (g, s) => { g.fillStyle = '#8d8a9a'; g.fillRect(0, 0, s, s); g.fillStyle = '#3a3448'; for (let x = 0; x < s; x += 64) g.fillRect(x, 0, 32, s); const r = seeded(9); for (let k = 0; k < 900; k++) { g.fillStyle = `rgba(${r() < 0.5 ? '0,0,0' : '255,255,255'},.05)`; g.fillRect(r() * s, r() * s, 2 + r() * 30, 1.5); } });
  const up = ucUpper(), out = { ...m, con: [0xe2e2ec, 0xd6cede, 0xc8d6de, 0xe6dad8].map((c, i) => layer(std({ ...con, metalness: 1, roughness: 0.8, color: c }, { paint: 'wall', turn: 'mirror', scan: 'floor' }), i * 3 - 9)),   // where two of these walls lie level, the order (layer) decides, or they flicker
    tile: [0xdfe9ee, 0xeed6e2, 0xdcd6f0].map(c => layer(std({ ...tile, metalness: 1, roughness: 0.42, color: c }, { paint: 'wall', scan: 'floor' }), 3)),
    tin: [0x9c9cc4, 0x6fa6b8, 0xb87a9c, 0x7c7690].map(c => layer(std({ ...tin, metalness: 1, roughness: 0.75, color: c }, { paint: 'plat', turn: 'mirror' }), 2)),
    upper: [0xc0c2d2, 0xb6aec4, 0xa8bac6, 0xc6bac0].map(c => std({ map: up.map, emissiveMap: up.lit, emissive: 0xffffff, emissiveIntensity: 0.9, metalness: 0, roughness: 0.75, color: c }, { paint: 'wall', scan: 'floor' })),
    glass: std({ color: 0x141826, metalness: 0.55, roughness: 0.1, envMapIntensity: 1.3 }), cloth: [0xff6fae, 0x62d6ff, 0xa98aff].map(c => std({ map: cloth, color: c, metalness: 0, roughness: 0.8, side: THREE.DoubleSide })), leaf: std({ color: 0x27452f, metalness: 0, roughness: 0.7, side: THREE.DoubleSide }), soil: std({ color: 0x17130f, metalness: 0, roughness: 1 }), ceil: layer(std({ color: 0x767890, metalness: 0.2, roughness: 0.7 }), -12) };
  out.street = giLit(worn(new THREE.MeshStandardMaterial({ ...street, metalness: 1, roughness: 0.95 }), { paint: 'deck', turn: 'any', scan: 'floor' }), { world: true, floor: true }); ucFloor(out.street); layer(out.street, -15);
  out.atlas = ucAtlas(); return ucMat.m = out;
}
// Floors of flats above the ninth metre: painted, 4 bays x 4 floors (12 x 10.8 m), and which of their windows are lit.
function ucUpper() {
  const S = 1024, mk = () => { const c = document.createElement('canvas'); c.width = c.height = S; return c.getContext('2d'); }, C = mk(), E = mk(), r = seeded(77), b = S / 4; C.fillStyle = '#8f8f9c'; C.fillRect(0, 0, S, S); E.fillStyle = '#000'; E.fillRect(0, 0, S, S);
  for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { const X = x * b, Y = y * b; C.fillStyle = `rgba(${r() < 0.5 ? '0,0,0' : '255,255,255'},${r() * 0.1})`; C.fillRect(X, Y, b, b); C.fillStyle = '#4c4a5a'; C.fillRect(X, Y, b, 12); C.fillStyle = '#2b2a36'; C.fillRect(X, Y + 12, b, 7); C.fillStyle = '#5c5a6a'; C.fillRect(X, Y, 9, b);
    for (const w of r() < 0.5 ? [[28, 88], [140, 88]] : [[46, 164]]) { const wx = X + w[0], wy = Y + 58, wh = 132; C.fillStyle = '#34323f'; C.fillRect(wx - 7, wy - 7, w[1] + 14, wh + 14); C.fillStyle = '#0d0e16'; C.fillRect(wx, wy, w[1], wh); C.fillStyle = '#b4b2c0'; C.fillRect(wx - 11, wy + wh + 7, w[1] + 22, 7);
      if (r() < 0.42) { const col = ['255,176,120', '255,110,180', '110,206,255', '255,208,165', '170,120,255'][Math.floor(r() * 5)], q = E.createLinearGradient(0, wy, 0, wy + wh), k = 0.35 + r() * 0.65; q.addColorStop(0, `rgba(${col},${k})`); q.addColorStop(1, `rgba(${col},${k * 0.3})`); E.fillStyle = q; E.fillRect(wx, wy, w[1], wh); E.fillStyle = 'rgba(0,0,0,.75)'; if (r() < 0.4) for (let v = 0; v < wh * r(); v += 8) E.fillRect(wx, wy + v, w[1], 5); else E.fillRect(wx + (r() < 0.5 ? 0 : w[1] * 0.68), wy, w[1] * 0.32, wh); }
      C.fillStyle = E.fillStyle = '#23212c'; C.fillRect(wx + w[1] / 2 - 3, wy, 6, wh); E.fillStyle = '#000'; E.fillRect(wx + w[1] / 2 - 3, wy, 6, wh); const s = C.createLinearGradient(0, wy + wh, 0, Y + b + 60); s.addColorStop(0, 'rgba(20,16,26,.55)'); s.addColorStop(1, 'rgba(20,16,26,0)'); C.fillStyle = s; C.fillRect(wx + r() * 20, wy + wh + 14, 10 + r() * 24, 90); }
    if (r() < 0.4) { const wx = X + 108; C.fillStyle = '#77768a'; C.fillRect(wx, Y + 206, 48, 32); C.fillStyle = '#23222c'; C.beginPath(); C.arc(wx + 18, Y + 222, 12, 0, 7); C.fill(); } }
  const t = (g, s) => { const q = new THREE.CanvasTexture(g.canvas); q.wrapS = q.wrapT = THREE.RepeatWrapping; q.anisotropy = 8; q.colorSpace = THREE.SRGBColorSpace; return q; }; return { map: t(C), lit: t(E) };
}
// Whoever walks through the canal leaves rings: one per step, a bigger one for a landing, none while standing. The nearest 8 are drawn; not on phones. Looks only: bots don't notice them.
const UC_WAKE = { n: { value: 0 }, at: { value: Array.from({ length: 8 }, () => new THREE.Vector4()) }, list: [], who: new Map(), LIFE: 1.6 };
const UC_WAKES = PHONE ? 'vec2 ucWake(vec2 p) { return vec2(0.0); }' : `uniform int uWkN; uniform vec4 uWk[8];
  vec2 ucWake(vec2 p) { vec2 o = vec2(0.0); for (int i = 0; i < 8; i++) { if (i >= uWkN) break; vec4 k = uWk[i]; vec2 f = p - k.xy; float r = length(f), w = (r - 0.12 - k.z * 0.9) * 15.0; if (abs(w) < 6.28) o += f / max(r, 0.02) * sin(w) * (0.5 + 0.5 * cos(w * 0.5)) * k.w; } return o; }`;
function ucWalk(dt) {
  if (PHONE) return; const W = UC_WAKE, L = W.list, ring = (x, z, k) => { if (L.length > 47) L.shift(); L.push({ x, z, k, a: 0 }); };
  for (const r of L) r.a += dt; while (L.length && L[0].a > W.LIFE) L.shift();
  for (const e of ENTITIES) {
    const h = e.dead || e.inactive ? 0 : MAP.floorAt(e.pos.x, e.pos.z); if (h > -1) { W.who.delete(e); continue; }
    const s = W.who.get(e), x = e.pos.x, z = e.pos.z; if (e.pos.y > h + 0.12) { if (s) s.air = true; else W.who.set(e, { x, z, side: 1, air: true }); continue; }
    if (!s) { W.who.set(e, { x, z, side: 1, air: false }); continue; }
    if (s.air) { s.air = false; s.x = x; s.z = z; ring(x, z, 2); continue; }
    const dx = x - s.x, dz = z - s.z, d = Math.hypot(dx, dz); if (d < 0.95) continue; s.x = x; s.z = z; if (d > 3) continue;   // put somewhere else, not walked
    s.side = -s.side; ring(x - dz / d * 0.13 * s.side, z + dx / d * 0.13 * s.side, e.crouch || e.prone ? 0.55 : 1);
  }
  const c = camera.position, near = L.map(r => [Math.hypot(r.x - c.x, r.z - c.z), r]).filter(q => q[0] < 24).sort((p, q) => p[0] - q[0]).slice(0, 8); W.n.value = near.length;
  near.forEach(([, r], i) => W.at.value[i].set(r.x, r.z, r.a, 0.085 * r.k * (1 - r.a / W.LIFE) ** 1.5));
}
// The ground: wet and full of puddles under the open sky, dry under a roof; tiles in the stations and the shops.
function ucFloor(mat) {
  const was = mat.onBeforeCompile; mat.onBeforeCompile = (sh, r) => { was.call(mat, sh, r); sh.uniforms.uUcT = UC_T; if (!PHONE) { sh.uniforms.uWkN = UC_WAKE.n; sh.uniforms.uWk = UC_WAKE.at; }
    sh.fragmentShader = sh.fragmentShader.replace('void main() {', `uniform float uUcT; float ucWet = 0.0; vec2 ucTilt = vec2(0.0); float ucCrest = 0.0; ${UC_WET} ${UC_RIPPLE} ${UC_WAKES}\nvoid main() {`)
      // Rings and waves (ucTilt) catch the light by themselves, brighter on one flank and darker on the other: they used to show only by bending that picture.
      // Canal and puddles see the map's one captured picture only blurred: enough for the waves to catch the light, without signs and windows that stand elsewhere. The signs around you are mirrored by ucMirror. The damp stone keeps its old shine: Eliot likes that floor as it was.
      .replace('radiance += getIBLRadiance(geometryViewDir, geometryNormal, material.roughness) * gK;', 'radiance += getIBLRadiance(geometryViewDir, geometryNormal, max(material.roughness, ucWet * 0.34)) * gK * mix(1.0, 0.5, ucWet) * (1.0 + clamp(dot(ucTilt, normalize(vSP.xz - cameraPosition.xz + 1e-4)) * 45.0, -0.25, 4.0)) + ucCrest * vec3(0.9, 2.4, 3.2);').replace('#include <lights_physical_fragment>', `
      if (aN.y > 0.6) {
        vec4 uF = uFlrOn > 0.5 ? texelFetch(tFlr, ivec2(clamp((vSP.xz * uOccS + 0.5) * vec2(textureSize(tFlr, 0)), vec2(0.0), vec2(textureSize(tFlr, 0)) - 1.0)), 0) : vec4(0.0, 0.0, 0.0, 1e4); vec3 flatN = normalize((viewMatrix * vec4(normalize(vSN), 0.0)).xyz);
        if (uF.w > 1e3) {
          bool water = uF.x < -1.0 && vSP.y < -0.5;   /* the rim's own edge looks up the canal's cell beside it: only wet if it lies that low */
          float deep = water ? 1.0 : ucPuddle(vSP.xz) * smoothstep(0.93, 0.99, normalize(vSN).y), near = 1.0 - smoothstep(9.0, 20.0, length(vViewPosition));
          diffuseColor.rgb *= mix(0.62, 0.34, deep); metalnessFactor *= 1.0 - deep * 0.8; roughnessFactor = mix(clamp(roughnessFactor * 0.62, 0.24, 0.6), 0.05, deep); normal = normalize(mix(normal, flatN, 0.35 + 0.63 * deep));
          if (water) { diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.010, 0.026, 0.034), 0.72); vec2 w = vec2(sin(vSP.z * 5.0 + uUcT * 1.3) + sin(vSP.x * 3.1 - uUcT) + sin((vSP.x + vSP.z) * 7.3 + uUcT * 1.9) * 0.6, cos(vSP.x * 4.3 + uUcT) + cos((vSP.x - vSP.z) * 6.1 - uUcT * 1.6) * 0.6) * 0.022; ucTilt += w * 0.35; vec2 k = ucWake(vSP.xz); ucTilt += k; ucCrest = max(dot(k, normalize(vSP.xz - cameraPosition.xz + 1e-4)), 0.0); w += k; normal = normalize(normal + (viewMatrix * vec4(w.x, 0.0, w.y, 0.0)).xyz); }
          if (near > 0.0 && deep > 0.05) { vec2 w = ucRipple(vSP.xz, uUcT) * 0.05 * deep * near; ucTilt += w; normal = normalize(normal + (viewMatrix * vec4(w.x, 0.0, w.y, 0.0)).xyz); }
          ucWet = deep;
          vec3 dN = fwidth(normal); roughnessFactor = sqrt(roughnessFactor * roughnessFactor + min(dot(dN, dN) * 0.5, 0.12));   /* ripples finer than a pixel blur the shine instead of sparkling */
        } else if (uF.x > 2.0 || uF.w < 3.6) {   // station: pale square tiles; shops: small dark ones in two tones
          bool st = uF.x > 2.0; float sz = st ? 0.6 : 0.3; vec2 q = vSP.xz / sz, f = abs(fract(q) - 0.5), fw = fwidth(q); float c = mod(floor(q.x) + floor(q.y), 2.0), line = smoothstep(0.5 - 0.03, 0.5 - 0.012, max(f.x, f.y)) * (1.0 - smoothstep(0.1, 0.35, max(fw.x, fw.y)));
          float tone = st ? 0.92 + 0.1 * c : mix(0.35, 0.95, c), sp = fract(sin(dot(floor(q), vec2(12.9, 78.2))) * 43758.5); vec3 base = st ? vec3(0.085, 0.09, 0.118) : vec3(0.15, 0.135, 0.19); diffuseColor.rgb = mix(base * tone * (0.88 + 0.24 * sp), vec3(0.02), line * 0.8) * (0.72 + 0.4 * wA) * shade; metalnessFactor = 0.0; roughnessFactor = mix(0.24 + 0.2 * wB, 0.8, line); normal = normalize(mix(normal, flatN, 0.75));
        }
      }
      #include <lights_physical_fragment>`); };
  const k = mat.customProgramCacheKey(); mat.customProgramCacheKey = () => k + '|uc';
}

// ---- glowing cards and their mirror images on the wet ground
const ucList = { cards: [], tubes: [], mirror: [], wins: [], glass: [], posters: [], ac: [], lamps: [], puffs: [], lant: [] };
// A picture `w` x `h` standing at c, facing n (r = its right). k: brightness; tint: its colour; light: how strongly it lights the street (0 = not); flick: 1 = a tube about to go.
function ucCard(set, i, c, r, n, w, h, { k = 1.4, tint = null, light = 0, mirror = true, flick = 0, color = null, reach = 12 } = {}) {
  const S = UC_AT[set], u = S[((i % S.length) + S.length) % S.length], q = { c, r, n, w, h, u, k, tint: tint || [1, 1, 1], flick }; ucList.cards.push(q); if (mirror) ucList.mirror.push(q);
  if (light) { const v = V3(...c), t = h > w ? V3(0, h / 2, 0) : V3(...r).multiplyScalar(w / 2); emitLight(v.clone().sub(t), v.clone().add(t), V3(...n), color || UC_PINK, Math.min(w, h), light, reach); }
}
// A glowing tube from a to b (level or upright), `d` thick.
function ucTube(a, b, color, { k = 3, d = 0.035, light = 12, n = null, mirror = true, reach = 9 } = {}) {
  ucList.tubes.push({ a, b, color, k, d }); if (light) emitLight(V3(...a), V3(...b), n && V3(...n), color, 0.12, light, reach);
  if (mirror && n) { const L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), up = Math.abs(b[1] - a[1]) > 0.5 * L, c = a.map((v, i) => (v + b[i]) / 2); ucList.mirror.push({ c, r: [n[2], 0, -n[0]], n, w: up ? 0.09 : L, h: up ? L : 0.09, u: UC_AT.white[0], k: k * 0.7, tint: color.toArray(), flick: 0 }); }
}
function ucQuads(list, mat, normal = true) {
  const g = new THREE.PlaneGeometry(1, 1), m = new THREE.InstancedMesh(g, mat, Math.max(1, list.length)), M = new THREE.Matrix4(), uv = new Float32Array(Math.max(1, list.length) * 4), col = new Float32Array(Math.max(1, list.length) * 4);
  list.forEach((q, i) => { M.makeBasis(V3(...q.r).multiplyScalar(q.w), V3(...(q.up || [0, 1, 0])).multiplyScalar(q.h), V3(...q.n)).setPosition(...q.c); m.setMatrixAt(i, M); uv.set(q.u, i * 4); col.set([...q.tint.map(v => v * q.k), q.flick || 0], i * 4); });
  g.setAttribute('aUV', new THREE.InstancedBufferAttribute(uv, 4)); g.setAttribute('aCol', new THREE.InstancedBufferAttribute(col, 4)); m.count = list.length; m.userData.model = 'base'; m.castShadow = false; mapAdd(m); return m;
}
const UC_FLICK = 'float f = aCol.a < 0.5 ? 1.0 : 0.35 + 0.65 * step(0.25, fract(sin(floor(uT * 13.0 + aCol.a * 7.0) * 12.9898) * 43758.5)) * step(0.12, fract(uT * 0.23 + aCol.a)); vCol = aCol.rgb * f;';
function ucCardMat() {
  // In front of what it hangs on, behind the tubes. Its last pixel fades to dark: something this bright ending hard against a dark edge crawls as you move.
  return ucCardMat.m ||= new THREE.ShaderMaterial({ fog: true, polygonOffset: true, polygonOffsetFactor: 0, polygonOffsetUnits: -6, defines: { LAYER: '( 0.0001200 )' }, uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { tA: { value: null }, uT: UC_T }]),   // LAYER: as in `layer`
    vertexShader: `attribute vec4 aUV, aCol; uniform float uT; varying vec2 vU, vE; varying vec3 vCol;\n#include <fog_pars_vertex>\nvoid main() { vE = uv; vU = aUV.xy + uv * aUV.zw; ${UC_FLICK} vec4 mvPosition = viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mvPosition; gl_Position.z += projectionMatrix[3][2] * LAYER;\n#include <fog_vertex>\n}`,
    fragmentShader: 'uniform sampler2D tA; varying vec2 vU, vE; varying vec3 vCol;\n#include <fog_pars_fragment>\nvoid main() { vec3 c = texture2D(tA, vU).rgb; vec2 e = min(vE, 1.0 - vE) / max(fwidth(vE), vec2(1e-5)); c = c * vCol * (0.55 + 1.1 * max(c.r, max(c.g, c.b))) * mix(0.12, 1.0, smoothstep(0.0, 1.8, min(e.x, e.y))); gl_FragColor = vec4(c, 1.0);\n#include <fog_fragment>\n}' });
}
// Mirror images: each card's corners are mirrored below the ground and drawn where the line from the eye to them meets the ground, so everything standing
// on the ground covers them as it should. Each pixel then looks its card up again: sharp in puddles, long and soft on damp stone, not through buildings.
function ucMirrorMat(planeY) {
  giMats();
  return new THREE.ShaderMaterial({ side: THREE.DoubleSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,   // both sides: a mirror image is turned inside out, and as a back side it was never drawn (until 2026-12-27)
    uniforms: { tA: { value: ucMat().atlas }, uT: UC_T, uWkN: UC_WAKE.n, uWk: UC_WAKE.at, uP: { value: planeY }, tWear: { value: WEAR }, tFlr: GI.u.tFlr, tMap: GI.b.tMap, uDim: { value: new THREE.Vector2(MAP.w, MAP.h) } }, defines: PHONE ? { STEPS: 5, TAPS: 3 } : { STEPS: 9, TAPS: 5 },
    vertexShader: `attribute vec4 aUV, aCol; uniform float uT, uP; varying vec3 vQ, vCol; flat varying vec3 vC, vR, vN; flat varying vec4 vUV; flat varying vec2 vS;
      void main() { ${UC_FLICK} mat4 M = modelMatrix * instanceMatrix; vC = M[3].xyz; vS = vec2(length(M[0].xyz), length(M[1].xyz)); vR = M[0].xyz / vS.x; vN = M[2].xyz; vUV = aUV;
        vec2 grow = vec2(vS.x * 0.5 + 0.35, vS.y * 0.5 + clamp((vC.y - uP) * 0.3, 0.35, 1.4)); vec3 W = vC + vR * position.x * 2.0 * grow.x; W.y += position.y * 2.0 * grow.y; W.y = max(uP * 2.0 - W.y, -1e3); W.y = min(W.y, uP - 0.02);
        vec3 E = cameraPosition; float t = (E.y - uP) / (E.y - W.y); vQ = E + (W - E) * t; vQ.y = uP;
        gl_Position = E.y < uP + 0.05 || distance(E.xz, vC.xz) > 48.0 || dot(E - vC, vN) < -3.0 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * viewMatrix * vec4(vQ, 1.0); }`,
    fragmentShader: `precision highp float; uniform sampler2D tA, tWear, tFlr, tMap; uniform vec2 uDim; uniform float uP, uT; varying vec3 vQ, vCol; flat varying vec3 vC, vR, vN; flat varying vec4 vUV; flat varying vec2 vS; ${UC_WET} ${UC_RIPPLE} ${UC_WAKES}
      void main() {
        ivec2 c = ivec2(floor(vQ.xz / 3.0 + uDim * 0.5)); if (c.x < 0 || c.y < 0 || c.x >= int(uDim.x) || c.y >= int(uDim.y)) discard; vec4 f = texelFetch(tFlr, c, 0); if (abs(f.x + 0.06 * step(f.x, -1.0) - uP) > 0.09 || abs(f.y) + abs(f.z) > 0.01) discard;
        vec3 E = cameraPosition, d = normalize(vQ - E); bool water = uP < -1.0; float deep = water ? 1.0 : ucPuddle(vQ.xz), dry = f.w < 1e3 ? 0.35 : 1.0; if (f.w < 1e3) deep = 0.0; if (deep < 0.01) discard;   /* only water mirrors; the damp stone stays as it was */
        /* the same waves and rings as on the water itself (ucFloor), so the rain breaks the pictures up */ vec2 rp = ucRipple(vQ.xz, uT) * 0.05 * (1.0 - smoothstep(9.0, 20.0, distance(vQ, E))); if (water) rp += vec2(sin(vQ.z * 5.0 + uT * 1.3) + sin(vQ.x * 3.1 - uT) + sin((vQ.x + vQ.z) * 7.3 + uT * 1.9) * 0.6, cos(vQ.x * 4.3 + uT) + cos((vQ.x - vQ.z) * 6.1 - uT * 1.6) * 0.6) * 0.011 + ucWake(vQ.xz);
        vec3 R = reflect(d, normalize(vec3(rp.x, 1.0, rp.y))); R.y = max(R.y, 0.02);
        float dn = dot(R, vN); if (dn > -0.02) discard; float t = dot(vC - vQ, vN) / dn; if (t < 0.0) discard; vec3 H = vQ + R * t - vC; vec2 q = vec2(dot(H, vR) / vS.x, H.y / vS.y);
        float far = t * length(R.xz); vec3 s = vec3(0.0); float w = 0.0, spread = 0.5 + 0.16 * t / vS.y;
        vec2 e = max(abs(q) - 0.5, 0.0) * vS;   // outside the card itself: only the soft part
        vec2 px = fwidth(q) * vUV.zw * vec2(textureSize(tA, 0)); float fine = clamp(log2(max(max(px.x, px.y), 1.0)), 0.0, 6.0);   // slats finer than a pixel blur instead of making stripes
        vec2 u = clamp(q + 0.5, 0.03, 0.97); vec3 sharp = max(e.x, e.y) > 0.0 ? vec3(0.0) : textureLod(tA, vUV.xy + u * vUV.zw, max(1.0 + clamp(log2(max(far, 1.0) * 0.25), 0.0, 3.0), fine)).rgb;
        for (int i = 0; i < TAPS; i++) { float k = (float(i) + 0.5) / float(TAPS); vec2 v = vec2(clamp(q.x + 0.5, 0.1, 0.9), k); s += textureLod(tA, vUV.xy + v * vUV.zw, 5.0).rgb; }
        s /= float(TAPS); vec2 soft = vec2(0.06, clamp((vC.y - uP) * 0.15, 0.04, 0.7)); s *= exp(-dot(e / soft, e / soft)) * 2.6; float edge = smoothstep(0.0, 0.12, 0.62 - abs(q.x) * step(0.5, abs(q.x))); s *= edge;
        vec3 col = (sharp + s * 0.06) * deep;
        float open = 1.0; vec2 to = R.xz * t; for (int i = 0; i < STEPS; i++) { vec2 g = vQ.xz + to * (float(i) + 0.5) / float(STEPS) * 0.93; ivec2 a = ivec2(floor(g / 3.0 + uDim * 0.5)); if (a.x < 0 || a.y < 0 || a.x >= int(uDim.x) || a.y >= int(uDim.y)) continue; vec4 m = texelFetch(tMap, a, 0); float hy = vQ.y + R.y * t * (float(i) + 0.5) / float(STEPS); if (m.a > 0.5 && m.a < 5.5 && hy < m.b && all(lessThan(abs(g - (vec2(a) + 0.5 - uDim * 0.5) * 3.0), m.rg - 0.12))) { open = 0.0; break; } }
        float fr = 0.16 + 0.84 * pow(1.0 - clamp(-d.y, 0.0, 1.0), 3.0); gl_FragColor = vec4(col * vCol * fr * open * dry * smoothstep(30.0, 14.0, far) * mix(1.0, 0.85, deep), 1.0);
      }` });
}

// ---- buildings
// Which building each solid cell (or shop floor) belongs to, and that building's look: height, colour, accent.
function ucTown(M) {
  const D = MAP_DEF, W = M.w, H = M.h, id = new Int16Array(W * H).fill(-1), list = [], solid = (x, y) => x >= 0 && y >= 0 && x < W && y < H && ((M.at(x, y) === '#' && !BLOCK_AT.get(y * W + x)?.train) || (D.roof[y][x] === '1' && M.walkable(x, y))), rim = (x, y) => !x || !y || x === W - 1 || y === H - 1;
  const make = (x, y) => { const q = ucRnd(x, y), north = y < H / 2; list.push({ top: 9 + 2.7 * (4 + Math.floor(ucRnd(x, y, 1) * 9)), con: Math.floor(q * 4), accent: ucRnd(x, y, 2) < 0.2 ? UC_VIOLET : (ucRnd(x, y, 3) < 0.72) === north ? UC_PINK : UC_CYAN, wide: ucRnd(x, y, 4) < 0.45, seed: q * 100 }); return list.length - 1; };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (!rim(x, y) && solid(x, y) && id[y * W + x] < 0) { const k = make(x, y), st = [[x, y]]; id[y * W + x] = k; while (st.length) { const [a, b] = st.pop(); for (const [dx, dy] of DIRS4) { const X = a + dx, Y = b + dy; if (!rim(X, Y) && solid(X, Y) && id[Y * W + X] < 0) { id[Y * W + X] = k; st.push([X, Y]); } } } }
  const seg = {}; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (rim(x, y)) { const ix = clamp(x, 1, W - 2), iy = clamp(y, 1, H - 2), k = id[iy * W + ix]; if (k >= 0) { id[y * W + x] = k; continue; } const s = !y ? 'n' + ((x + 2) / 5 | 0) : y === H - 1 ? 's' + ((x + 2) / 5 | 0) : !x ? 'w' + ((y + 1) / 5 | 0) : 'e' + ((y + 1) / 5 | 0); id[y * W + x] = seg[s] ??= make(x * 3 + 1, y * 3 + 2); }
  return { solid, of: (x, y) => list[id[y * W + x]] };
}
// One side of a building cell. u runs along it from A to B; heights are above street level (0), whatever stands in front starts at `lo`.
function ucFront(K, X, s) {
  const m = ucMat(), { r, n } = K, { x, y, A, B, L, R, lo, b, from } = s, i = MODEL.in, C = m.con[b.con], q = ucRnd(x * 2 + n[0], y * 2 + n[2]), q2 = ucRnd(x * 2 + n[0], y * 2 + n[2], 5), w = B - A, mid = (A + B) / 2, at = (u, v, d) => [K.o[0] + r[0] * u + n[0] * d, v, K.o[2] + r[2] * u + n[2] * d], neon = b.accent;
  const top = s.cap || 9, end = (a, c, v0, v1) => K.box(C, a, c, v0, v1, -i, 0.045, 0.02);
  // --- above the shops: cornice, two floors, then the painted floors to the top
  if (top > 5) {
    K.flat(C, A - s.eA, B + s.eB, Math.max(3.4, from), 9, -i).box(C, A, B, 3.5, 3.72, -i, 0.04, 0.02).box(m.dark, A, B, 6.28, 6.42, -i, 0.025, 0.012).box(C, A, B, 8.84, 9, -i, 0.12, 0.02);
    if (L) end(A, A + 0.22, 3.72, 8.84); if (R) end(B - 0.22, B, 3.72, 8.84);
    if (w > 1.6) for (const f of [3.72, 6.42]) { const wins = b.wide || w < 2.4 ? [[mid, 1.7]] : [[mid - 0.68, 0.9], [mid + 0.68, 0.9]]; wins.forEach(([u, ww], k) => { const h = 1.45, v = f + 0.62 + h / 2, z = ucRnd(x * 5 + n[0] + k, y * 5 + n[2] + f, 6); ucList.wins.push({ at: at(u, v, 0), n, w: ww, h }); const c = at(u, v, -0.035);
        if (z < 0.42) ucCard('win', Math.floor(z * 331), c, r, n, ww - 0.1, h - 0.1, { k: 0.45 + 0.75 * ucRnd(x + k, y, 7), mirror: z < 0.3 }); else ucList.glass.push({ c, r, n, w: ww - 0.1, h: h - 0.1, u: [0, 0, 1, 1], k: 1, tint: [1, 1, 1] });
        if (f > 5 && !ucFree(c, n)) return; if (z > 0.72 && f > 5) ucList.ac.push([...at(u + 0.1, f + 0.32, 0.24), 1, 1, 1, Math.atan2(n[0], n[2])]); else if (z > 0.5 && z < 0.62 && f > 5) ucBalcony(K, m, u - ww / 2 - 0.15, u + ww / 2 + 0.15, f + 0.02); }); }
    const U = m.upper[b.con], t = b.top; K.uw = 12; K.vh = 10.8; K.flat(U, A, B, 9, t, -0.01).box(m.dark, A, B, t - 0.5, t, -0.05, 0.14, 0.02); K.uw = K.vh = 3;
    if (q2 < 0.16 && w > 2.4) K.pipe(m.steel, 'v', 5.2, Math.min(t - 1, 24), A + 0.42, 0.1, 0.07, 8).pipe(m.dark, 'v', 5.2, Math.min(t - 1, 24), A + 0.64, 0.08, 0.05, 7);
    if (q2 > 0.5 && w > 2) ucTube(at(A + 0.02, 8.7, 0.06), at(B - 0.02, 8.7, 0.06), neon, { n, k: 2.6, light: 16, reach: 11 });
  }
  if (from > 3) { if (from < 4 && w > 2 && !s.canopy) ucCard('fascia', x * 5 + y * 7 + 3, at(mid, 4.02, 0.035), r, n, 2.6, 0.56, { k: 1.5, light: 6, color: neon }); return; }   // over a shop's doorway
  // --- street level
  if (s.base < lo - 0.01 && !s.canal) return void K.flat(C, A - s.eA, B + s.eB, s.base, 3.5, -i).box(m.tile[b.con % 3], A, B, s.base, 3.5, -i, 0.012, 0.004);   // beside a ramp: down to its low end (from its middle, you saw under the wall)
  const v0 = Math.max(lo, 0), H = 3.5; K.flat(C, A - s.eA, B + s.eB, s.base, H, -i).box(m.dark, A, B, v0, v0 + 0.28, -i, 0.035, 0.015);
  if (s.canal) return ucQuay(K, X, m, A, B, at, q);
  if (L) end(A, A + 0.2, v0 + 0.28, H); if (R) end(B - 0.2, B, v0 + 0.28, H);
  if (w < 1.7) { K.box(m.tile[b.con % 3], A + (L ? 0.2 : 0), B - (R ? 0.2 : 0), v0 + 0.28, 2.5, -i, 0.012, 0.004).box(m.steel, A, B, 2.5, 2.58, -i, 0.03, 0.01); return; }
  const a = A + (L ? 0.24 : 0.04), c = B - (R ? 0.24 : 0.04), W = c - a, v1 = 2.62, T = m.tile[b.con % 3], tin = m.tin[Math.floor(q * 40) % 4], z = v0 + 0.28;
  if (v0 > 1) { K.box(T, a, c, z, H, -i, 0.012, 0.004); return; }   // beside the platform
  if (q < 0.3) {   // roller shutter
    K.flat(m.gap, a, c, z, v1, -i + 0.004).louvre(tin, a + 0.07, c - 0.07, z, v1, -0.035, 0.0, 22).box(m.dark, a, a + 0.07, z, v1, -i, 0.03, 0.01).box(m.dark, c - 0.07, c, z, v1, -i, 0.03, 0.01).box(tin, a, c, v1, 2.86, -i, 0.04, 0.03).box(m.steel, (a + c) / 2 - 0.2, (a + c) / 2 + 0.2, z + 0.06, z + 0.11, -0.03, 0.02, 0.004);
    if (q < 0.12) ucList.posters.push({ c: at(a + W * 0.3, 1.55, 0.012), r, n, w: 0.95, h: 0.95, u: UC_AT.icon[Math.floor(q * 800) % 7], k: 0.5, tint: [1, 1, 1] });
  } else if (q < 0.56) {   // a lit shop window over a tiled sill
    K.box(T, a, c, z, 0.86, -i, 0.014, 0.004).box(m.steel, a, c, 0.86, 0.92, -i, 0.045, 0.01).frame(m.dark, a, c, 0.92, v1, 0.06, -i, 0.03); for (const k of W > 2 ? [1 / 3, 2 / 3] : [0.5]) K.box(m.dark, a + W * k - 0.02, a + W * k + 0.02, 0.98, v1 - 0.06, -i, 0.02, 0.006);
    const S = UC_AT.shop, u = S[Math.floor(q * 211) % 4], cut = Math.min(1, (v1 - 1.04) / (W - 0.12)); ucList.cards.push({ c: at((a + c) / 2, (0.98 + v1 - 0.06) / 2, -0.036), r, n, w: W - 0.12, h: v1 - 1.04, u: [u[0], u[1] + u[3] * (1 - cut) * 0.5, u[2], u[3] * cut], k: 0.95, tint: [1, 1, 1], flick: 0 }); ucList.mirror.push(ucList.cards.at(-1));
    const col = [UC_PINK, UC_CYAN, UC_WARM, UC_VIOLET][Math.floor(q * 211) % 4]; emitLight(V3(...at(a + 0.2, 1.8, 0.03)), V3(...at(c - 0.2, 1.8, 0.03)), V3(...n), col.clone().lerp(new THREE.Color(1, 1, 1), 0.2), 1, 7, 13);
  } else if (q < 0.7) {   // a flat's front door in tiles, a lamp over it
    K.box(T, a, (a + c) / 2 - 0.55, z, v1, -i, 0.012, 0.004).box(T, (a + c) / 2 + 0.55, c, z, v1, -i, 0.012, 0.004).box(T, (a + c) / 2 - 0.55, (a + c) / 2 + 0.55, 2.3, v1, -i, 0.012, 0.004); const d = (a + c) / 2; K.frame(m.steel, d - 0.55, d + 0.55, z - 0.1, 2.3, 0.06, -i, 0.03).box(tin, d - 0.49, d + 0.49, z - 0.04, 2.24, -i, -0.012, 0.01).box(m.dark, d - 0.3, d + 0.3, 1.45, 2.0, -0.012, 0.0, 0.008).pipe(m.steel, 'v', 1.0, 1.35, d + 0.38, 0.02, 0.014, 8).box(m.dark, d + 0.7, d + 0.9, 1.3, 1.6, 0.012, 0.035, 0.008);
    ucTube(at(d - 0.4, 2.42, 0.035), at(d + 0.4, 2.42, 0.035), UC_WARM, { n, k: 3, light: 16, d: 0.05, reach: 7 }); ucList.tubes.push({ a: at(d + 0.75, 1.52, 0.037), b: at(d + 0.85, 1.52, 0.037), color: neon, k: 2, d: 0.02 });
  } else if (q < 0.84) {   // vending machines set into the wall
    const c0 = Math.floor(q * 733), k = W > 2.2 ? 2 : 1, ww = 1.02; K.box(T, a, c, z, v1, -i, -0.012, 0.004); for (let j = 0; j < k; j++) { const u = (a + c) / 2 + (j - (k - 1) / 2) * 1.1; K.box(m.dark, u - ww / 2, u + ww / 2, v0 + 0.06, 2.2, -i, 0.036, 0.02); ucCard('vend', c0 + j, at(u, 1.14, 0.04), r, n, ww - 0.1, 1.98, { k: 1.05, light: 2.6, color: [UC_PINK, UC_CYAN, UC_VIOLET][(c0 + j) % 3], reach: 8 }); }
  } else {   // machinery: meters, risers, an extractor
    K.box(T, a, c, z, 1.3, -i, 0.012, 0.004).box(m.steel, a, c, 1.3, 1.35, -i, 0.03, 0.006); const d = a + W * 0.55; K.flat(m.gap, d, c, 1.5, 2.5, -i + 0.003).frame(m.dark, d, c, 1.5, 2.5, 0.06, -i, 0.02).louvre(tin, d + 0.06, c - 0.06, 1.56, 2.44, -i + 0.004, 0.004, 9);
    for (const [u, rad, t] of [[0.16, 0.045, m.steel], [0.32, 0.035, m.dark], [0.46, 0.045, m.steel]]) K.pipe(t, 'v', z, H, a + u, -0.002, rad, 9); for (const v of [0.8, 1.9, 2.9]) K.box(m.dark, a + 0.07, a + 0.55, v, v + 0.05, -i, 0.044, 0.004);
    if (W > 2) for (const v of [1.55, 2.05]) K.box(m.dark, a + 0.72, a + 1.12, v, v + 0.38, -i, 0.03, 0.015).box(m.steel, a + 0.78, a + 1.06, v + 0.12, v + 0.3, 0.03, 0.036, 0.004);
    ucList.puffs.push([...at(d + 0.4, 1.9, 0.35), 1.1]);
  }
  // the band over the shops: a sign box, or a bare beam with a conduit
  if (!s.canopy) {
    if (q2 < 0.62 && W > 2) { K.box(m.dark, a + 0.05, c - 0.05, 2.86, 3.46, -i, 0.034, 0.02); ucCard('fascia', (x * 5 + y * 7 + Math.floor(q2 * 9)) % 12, at((a + c) / 2, 3.16, 0.038), r, n, Math.min(2.4, W - 0.2), 0.54, { k: 1.55, light: 15, color: [UC_PINK, UC_CYAN, UC_VIOLET][(x * 5 + y * 7 + Math.floor(q2 * 9)) % 12 % 3], flick: q2 < 0.05 ? 1 + q2 * 40 : 0 }); }
    else { K.box(m.dark, a, c, 2.9, 3.0, -i, 0.03, 0.01).pipe(m.steel, 'u', a, c, 3.2, 0.0, 0.03, 8); if (q2 > 0.85) ucTube(at(a, 3.4, 0.03), at(c, 3.4, 0.03), neon, { n, light: 14 }); }
  }
  // a sign standing out from the wall, out of reach
  if (q2 > 0.3 && q2 < 0.62 && w > 2.2 && ucFree(at(A + 0.27, 5, 0), n)) ucBlade(K, m, at, A + 0.13 + ucRnd(x, y, 9) * 0.3, Math.floor(q2 * 977), 5.05 + ucRnd(x, y, 8) * 1.2);
  else if (q2 > 0.93) { const v = 11 + ucRnd(x, y, 8) * 6; ucCard(q > 0.5 ? 'shop' : 'icon', Math.floor(q * 71), at(mid, v, 0.16), r, n, 2.8, 2.8, { k: 1.2, light: 1.2, reach: 14 }); K.box(m.dark, mid - 1.5, mid + 1.5, v - 1.5, v + 1.5, 0, 0.13, 0.03); }
}
// Where the two team signs hang: [team, column, row, the way it faces]. Nothing may stand out from the wall in front of one.
const ucSignAt = () => [[0, 4.5, MAP.h - 1, -1], [1, MAP.w - 5.5, 0, 1]];
function ucFree(p, n) { return !ucSignAt().some(([, x, y, d]) => { const s = MAP.toWorld(x, y); return n[2] === d && Math.abs(p[2] - s.z) < 3 && Math.abs(p[0] - s.x) < 3.7; }); }
function ucBalcony(K, m, a, b, v) { K.box(m.dark, a, b, v, v + 0.1, 0, 0.7, 0.01).top(m.dark, a, b, 0, 0.7, v + 0.1).top(m.dark, a, b, 0, 0.7, v, -1); for (let u = a + 0.03; u <= b; u += 0.16) K.box(m.steel, u - 0.008, u + 0.008, v + 0.1, v + 0.95, 0.66, 0.68, 0); K.box(m.steel, a, b, v + 0.95, v + 1.0, 0.64, 0.7, 0.008); for (const u of [a, b - 0.03]) K.box(m.steel, u, u + 0.03, v + 0.1, v + 1, 0, 0.68, 0); }
function ucBlade(K, m, at, u, i, v) {   // an upright sign on two brackets, lit on both sides
  const { r, n } = K, h = 3, w = 0.75, d = 0.22 + w / 2, nn = [-r[0], 0, -r[2]], big = K; K.box(m.dark, u - 0.06, u + 0.06, v, v + h, 0.2, 0.24 + w, 0.02); for (const k of [0.4, h - 0.4]) K.box(m.steel, u - 0.03, u + 0.03, v + k, v + k + 0.06, 0, 0.22, 0);
  const col = [UC_CYAN, UC_VIOLET, UC_PINK][i % 3]; ucCard('blade', i, at(u + 0.066, v + h / 2, d), [-n[0], 0, -n[2]], [r[0], 0, r[2]], w - 0.06, h - 0.06, { k: 1.6, light: 14, color: col, reach: 15 }); ucCard('blade', i, at(u - 0.066, v + h / 2, d), [n[0], 0, n[2]], nn, w - 0.06, h - 0.06, { k: 1.6, light: 14, color: col, reach: 15 });
}
function ucQuay(K, X, m, A, B, at, q) {   // walls along the canal: bare concrete, buttresses, pipes, a line of light low over the water
  const c = m.con[3]; K.box(c, A + 0.05, A + 0.3, 0.28, 3.4, -MODEL.in, 0.04, 0.03).box(c, B - 0.3, B - 0.05, 0.28, 3.4, -MODEL.in, 0.04, 0.03).box(m.dark, A, B, 2.5, 2.62, -MODEL.in, 0.02, 0.012);
  if (q < 0.5) K.pipe(m.steel, 'u', A, B, 2.05, -0.008, 0.05, 9).pipe(m.dark, 'u', A, B, 1.88, -0.008, 0.035, 8); else if (B - A > 2) { K.flat(m.gap, A + 0.8, B - 0.8, 0.7, 1.9, -0.044).frame(m.dark, A + 0.8, B - 0.8, 0.7, 1.9, 0.07, -0.05, 0.03); for (let u = A + 0.98; u < B - 0.85; u += 0.16) K.pipe(m.steel, 'v', 0.76, 1.84, u, 0, 0.018, 7); }
  ucTube(at(A + 0.3, 0.42, 0.03), at(B - 0.3, 0.42, 0.03), UC_CYAN, { n: K.n, k: 2.2, light: 12, d: 0.03 });
}
// Inside a shop: tiles, shelves and lit displays on the walls between floor and ceiling.
function ucInside(K, X, s) {
  const m = ucMat(), { r, n } = K, { x, y, A, B, b } = s, i = MODEL.in, q = ucRnd(x * 2 + n[0], y * 2 + n[2], 11), W = B - A, at = (u, v, d) => [K.o[0] + r[0] * u + n[0] * d, v, K.o[2] + r[2] * u + n[2] * d], T = m.tile[(b.con + 1) % 3], mid = (A + B) / 2;
  K.flat(T, A - s.eA, B + s.eB, 0, 3.5, -i).box(m.dark, A, B, 0, 0.2, -i, 0.03, 0.01).box(m.dark, A, B, 3.3, 3.5, -i, 0.03, 0.01); if (W < 2) return void K.box(T, A, B, 0.2, 3.3, -i, -0.012, 0);
  if (q < 0.5) { K.frame(m.dark, A + 0.1, B - 0.1, 0.5, 2.9, 0.07, -i, 0.035); const u = UC_AT.shop[Math.floor(q * 90) % 4], h = 2.26, w = W - 0.34, k = h / w; ucList.cards.push({ c: at(mid, 1.7, -0.03), r, n, w, h, u: [u[0], u[1] + u[3] * (1 - k) / 2, u[2], u[3] * k], k: 0.8, tint: [1, 1, 1], flick: 0 }); for (const f of [0.95, 1.4, 1.85, 2.3]) K.box(m.dark, A + 0.17, B - 0.17, f, f + 0.03, -0.03, 0.03, 0); emitLight(V3(...at(A + 0.3, 1.8, 0.05)), V3(...at(B - 0.3, 1.8, 0.05)), V3(...n), [UC_PINK, UC_CYAN, UC_WARM, UC_VIOLET][Math.floor(q * 90) % 4], 1, 2, 9); }
  else { K.box(T, A + 0.01, B - 0.01, 0.22, 2.2, -i, -0.012, 0.004).box(m.steel, A, B, 2.2, 2.26, -i, 0.03, 0.006); if (q < 0.75) { K.box(m.dark, mid - 1.1, mid + 1.1, 2.4, 3.0, -i, 0.03, 0.015); ucCard('fascia', x * 5 + y * 7 + Math.floor(q * 9), at(mid, 2.7, 0.034), r, n, 2.1, 0.5, { k: 1.3, light: 5, color: b.accent, mirror: false }); } else for (const v of [2.55, 2.75, 2.9]) K.pipe(v > 2.6 ? m.steel : m.dark, 'u', A, B, v, -0.01, 0.03, 8); }
}

// ---- ledges: the canal's stone banks, the platforms' tiled fronts
function ucLedges(K, X) {
  const m = ucMat(), i = MODEL.in;
  eachLedge((r, n, o, lo, hi, x, y) => {
    const T = MAP.T, H = (X, Y, u) => planeAt(T, Y * MAP.w + X, X, Y, o[0] + r[0] * u, o[2] + r[2] * u), hA = H(x, y, 0), hB = H(x, y, CELL), lA = H(x + n[0], y + n[2], 0), lB = H(x + n[0], y + n[2], CELL);
    if (Math.abs(hA - hB) > 0.01 || Math.abs(lA - lB) > 0.01) {   // beside a ramp: the wall and its edge follow the slope
      K.at([o[0], 0, o[2]], r, n, 3, 3); const m2 = lo < -0.5 ? m.con[3] : m.tile[2], band = (mat, d0, d1, z) => K.put(mat, [[0, Math.max(lA, hA - d1), z], [CELL, Math.max(lB, hB - d1), z], [CELL, Math.max(lB, hB - d0), z], [0, Math.max(lA, hA - d0), z]], [0, 0, 1]);
      band(m2, 0, 9, 0.004); band(m.steel, 0, 0.12, 0.012); return;
    }
    K.at([o[0], 0, o[2]], r, n, 3, 3); X.at([o[0], 0, o[2]], r, n, 3, 3); const at = (u, v, d) => [o[0] + r[0] * u + n[0] * d, v, o[2] + r[2] * u + n[2] * d], quay = lo < -0.5;
    K.flat(quay ? m.con[3] : m.tile[2], 0, CELL, lo, hi, 0.004);
    if (quay) { K.box(m.con[3], 0, CELL, hi - 0.2, hi, 0, 0.04, 0.02).box(m.dark, 0, CELL, lo, lo + 0.14, 0, 0.03, 0.01); for (const u of [0.02, 1.52]) K.box(m.con[3], u, u + 0.22, lo, hi - 0.2, 0, 0.03, 0.02); }
    else { K.box(m.dark, 0, CELL, lo, lo + 0.2, 0, 0.035, 0.012).box(m.steel, 0, CELL, hi - 0.12, hi, 0, 0.045, 0.012); if (hi - lo > 2) K.box(m.dark, 0, CELL, hi - 0.62, hi - 0.5, 0, 0.03, 0.01).box(m.steel, 1.47, 1.53, lo + 0.2, hi - 0.62, 0, 0.03, 0.01); }
    if (hi - lo > 0.7) { K.top(m.steel, 0, CELL, -0.62, -0.32, hi + 0.008).top(m.con[0], 0, CELL, -0.14, 0, hi + 0.008); if (!PHONE) for (let u = 0.075; u < CELL; u += 0.15) for (const d of [-0.545, -0.395]) X.box(m.steel, u - 0.03, u + 0.03, hi + 0.008, hi + 0.014, d - 0.03, d + 0.03, 0.004).top(m.steel, u - 0.03, u + 0.03, d - 0.03, d + 0.03, hi + 0.014); }
    if (hi - lo > 0.7) ucTube(at(0.1, hi - 0.26, 0.03), at(CELL - 0.1, hi - 0.26, 0.03), quay ? UC_CYAN : UC_VIOLET, { n, k: 2.4, light: 11, d: 0.03 });
  });
  // Ramps: ribs across the walking surface (level with it) and a light line up both edges where there's a drop beside them.
  const T = MAP.T; for (let y = 0; y < MAP.h; y++) for (let x = 0; x < MAP.w; x++) { const j = y * MAP.w + x; if (!T.sx[j] && !T.sz[j]) continue; const c = MAP.toWorld(x, y), alongX = !!T.sx[j], f = (a, b) => planeAt(T, j, x, y, a, b) + 0.012, N = [-T.sx[j], 1, -T.sz[j]], l = Math.hypot(...N), nn = N.map(v => v / l);
    K.at([0, 0, 0], [1, 0, 0], [0, 0, 1], 3, 3); for (let k = -4; k <= 4; k++) { const e = k * 0.33, P = [[-1.38, e - 0.025], [1.38, e - 0.025], [1.38, e + 0.025], [-1.38, e + 0.025]].map(([a, b]) => alongX ? [c.x + b, c.z + a] : [c.x + a, c.z + b]); K.put(m.steel, P.map(([a, b]) => [a, f(a, b), b]), nn); }
    for (const s of [-1, 1]) { const nb = alongX ? (y + s) * MAP.w + x : y * MAP.w + x + s; if (T.sx[nb] === T.sx[j] && T.sz[nb] === T.sz[j]) continue; const a = alongX ? [c.x - 1.5, c.z + s * 1.46] : [c.x + s * 1.46, c.z - 1.5], b = alongX ? [c.x + 1.5, c.z + s * 1.46] : [c.x + s * 1.46, c.z + 1.5]; ucList.tubes.push({ a: [a[0], f(...a) + 0.004, a[1]], b: [b[0], f(...b) + 0.004, b[1]], color: T.b[j] < 0 ? UC_CYAN : UC_VIOLET, k: 1.8, d: 0.03 }); } }
}
// ---- the station: a parked train, the canopy, the platform's edge
function ucStation(K, X, M) {
  const m = ucMat(), D = MAP_DEF, i = MODEL.in;
  for (const b of BLOCKS) if (b.train) {   // eight 3 m sections; doors in every other one
    const east = b.cx < 5, n = [east ? 1 : -1, 0, 0], r = [0, 0, -n[0]], p = MAP.toWorld(b.cx, b.cy), o = [p.x + (n[0] - r[0]) * 1.5, 0, p.z + (n[2] - r[2]) * 1.5], F = p.y, at = (u, v, d) => [o[0] + r[0] * u + n[0] * d, F + v, o[2] + r[2] * u + n[2] * d], k = b.cy % 8, door = k % 2 === 1, end = k === 6 || k === 5, B = m.tin[0];
    K.at([o[0], F, o[2]], r, n, 3, 3).flat(m.dark, 0, CELL, 0, 3.9, -i).box(m.gap, 0, CELL, 0, 0.1, -i, 0.0, 0).box(m.steel, 0, CELL, 0.1, 0.16, -i, 0.035, 0.01).box(m.dark, 0, CELL, 3.1, 3.5, -i, 0.02, 0.02).box(B, 0, CELL, 3.5, 3.86, -i, -0.01, 0.02);
    const pane = (a, c, v0, v1, w, d = -0.02) => { K.frame(m.dark, a, c, v0, v1, 0.05, -i, 0.02); const u = UC_AT.win[w % 14], q = { c: at((a + c) / 2, (v0 + v1) / 2, d), r, n, w: c - a - 0.1, h: v1 - v0 - 0.1, u, k: 0.95, tint: [0.8, 0.95, 1.15], flick: 0 }; ucList.cards.push(q); };
    if (door) { K.box(B, 0, 0.62, 0.16, 3.1, -i, 0.02, 0.02).box(B, 2.38, 3, 0.16, 3.1, -i, 0.02, 0.02).box(B, 0.62, 2.38, 2.55, 3.1, -i, 0.02, 0.02); for (const [a, c] of [[0.64, 1.49], [1.51, 2.36]]) { K.box(m.steel, a, c, 0.18, 2.53, -i, -0.014, 0.02); pane(a + 0.14, c - 0.14, 1.05, 2.3, b.cy * 3 + Math.round(a), -0.006); K.pipe(m.steel, 'v', 0.7, 0.98, a < 1 ? c - 0.09 : a + 0.09, 0.0, 0.012, 7); } ucTube(at(0.66, 2.62, 0.024), at(2.34, 2.62, 0.024), UC_CYAN, { n, k: 2.6, light: 20, d: 0.03 }); }
    else { K.box(B, 0.01, 2.99, 0.16, 1.1, -i, 0.02, 0.02).box(B, 0.01, 2.99, 2.4, 3.1, -i, 0.02, 0.02); for (const [a, c] of [[0.03, 1.47], [1.53, 2.97]]) pane(a, c, 1.12, 2.38, b.cy * 5 + Math.round(a)); K.box(m.tin[2], 0.01, 2.99, 0.62, 0.78, 0.02, 0.026, 0.002); if (k === 0 || k === 4) { K.box(m.dark, 0.7, 2.3, 2.62, 3.0, 0.02, 0.034, 0.01); ucCard('fascia', 6, at(1.5, 2.81, 0.038), r, n, 1.5, 0.34, { k: 1.4, mirror: false }); } }
    if (k === 1 || k === 5) K.box(m.gap, -0.06, 0.06, 0.1, 3.86, -i, 0.03, 0);
    emitLight(V3(...at(0.1, 1.75, 0.04)), V3(...at(2.9, 1.75, 0.04)), V3(...n), new THREE.Color(0.7, 0.85, 1), 1, 1.6, 10);
  }
  // canopy: ribs and strip lamps under it, a fascia with the line's name round it
  const T = MAP.T, R = T.roof, at3 = (x, y) => D.roof[y]?.[x] === '3', C = ROOF_H[3] - 0 && 6.4;
  for (let y = 0; y < M.h; y++) for (let x = 0; x < M.w; x++) if (at3(x, y)) {
    const p = MAP.toWorld(x, y); K.at([p.x - 1.5, 0, p.z - 1.5], [1, 0, 0], [0, 0, 1], 3, 3).top(m.ceil, 0, CELL, 0, CELL, C, -1).top(m.con[2], 0, CELL, 0, CELL, C + ROOF_T);
    ucBeam(K, m.dark, p.x, C - 0.02, p.z - 1.5, 3, 0.05, 0.16); if (x % 2 === 1 && M.walkable(x, y)) { ucList.lamps.push([p.x + 0.4, C - 0.03, p.z, 0.22, 0.05, 2.5]); emitLight(V3(p.x + 0.4, C - 0.08, p.z - 1.2), V3(p.x + 0.4, C - 0.08, p.z + 1.2), V3(0, -1, 0), new THREE.Color(0.72, 0.86, 1), 0.3, 26, 11); }
    for (const [dx, dy] of DIRS4) if (x + dx >= 0 && y + dy >= 0 && x + dx < M.w && y + dy < M.h && !at3(x + dx, y + dy)) { const r = [dy, 0, -dx], n = [dx, 0, dy], o = [p.x + (n[0] - r[0]) * 1.5, 0, p.z + (n[2] - r[2]) * 1.5], P = (u, v, d) => [o[0] + r[0] * u + n[0] * d, v, o[2] + r[2] * u + n[2] * d];
      K.at(o, r, n, 3, 3).flat(m.tin[0], 0, CELL, C, C + ROOF_T, 0.0).box(m.dark, 0, CELL, C, C + 0.1, 0, 0.04, 0.02).box(m.steel, 0, CELL, C + 0.5, C + 0.6, 0, 0.034, 0.02); ucTube(P(0, C + 0.14, 0.04), P(CELL, C + 0.14, 0.04), UC_CYAN, { n, k: 2.6, light: 16, reach: 12 });
      if (dx && (y % 4 === 0 || (M.h - 1 - y) % 4 === 0)) { K.box(m.dark, 0.1, 2.9, C + 0.02, C + 0.62, 0, 0.05, 0.02); ucCard('fascia', 6, P(1.5, C + 0.32, 0.055), r, n, 2.6, 0.54, { k: 1.6, light: 6, color: UC_CYAN }); } }
  }
}
function ucBeam(K, mat, x, y, z, sx, sy, sz) { const o = [x - sx / 2, 0, z + sz / 2]; for (const [r, n, w, d] of [[[1, 0, 0], [0, 0, 1], sx, sz], [[-1, 0, 0], [0, 0, -1], sx, sz], [[0, 0, -1], [1, 0, 0], sz, sx], [[0, 0, 1], [-1, 0, 0], sz, sx]]) K.at([x - r[0] * w / 2 + n[0] * d / 2, 0, z - r[2] * w / 2 + n[2] * d / 2], r, n, 3, 3).flat(mat, 0, w, y - sy / 2, y + sy / 2, 0); K.at([x - sx / 2, 0, z - sz / 2], [1, 0, 0], [0, 0, 1], 3, 3).top(mat, 0, sx, 0, sz, y - sy / 2, -1).top(mat, 0, sx, 0, sz, y + sy / 2); }
// ---- shop ceilings and cloth canopies
function ucRoofs(K, X, M, town) {
  const m = ucMat(), D = MAP_DEF, is = (x, y, k) => D.roof[y]?.[x] === k;
  for (let y = 0; y < M.h; y++) for (let x = 0; x < M.w; x++) { const p = MAP.toWorld(x, y), k = D.roof[y][x];
    if (k === '1' && M.walkable(x, y)) { const b = town.of(x, y), warm = [UC_WARM, new THREE.Color(0.75, 0.85, 1), UC_PINK.clone().lerp(new THREE.Color(1, 1, 1), 0.35)][Math.floor(b.seed) % 3];
      K.at([p.x - 1.5, 0, p.z - 1.5], [1, 0, 0], [0, 0, 1], 3, 3).top(m.ceil, 0, CELL, 0, CELL, 3.5, -1); for (const s of [-1.5, 0]) { ucBeam(K, m.dark, p.x + s, 3.47, p.z, 0.05, 0.06, 3); ucBeam(K, m.dark, p.x, 3.475, p.z + s, 3, 0.05, 0.05); }
      if ((x + y) % 2 === 0) { ucList.lamps.push([p.x, 3.47, p.z, 1.5, 0.05, 0.16, warm]); emitLight(V3(p.x - 0.7, 3.4, p.z), V3(p.x + 0.7, 3.4, p.z), V3(0, -1, 0), warm, 0.3, 62, 11); } }
    if (k === '2') { const stall = M.at(x, y) === 'm', wall = DIRS4.find(([a, b]) => town.solid(x + a, y + b)), c = m.cloth[stall ? (x + y) % 3 : (x * 2 + y) % 6 < 3 ? 0 : 1], lo = 3.87, hi = 4.4, cx = p.x, cz = p.z, hue = stall ? [UC_PINK, UC_CYAN, UC_VIOLET][(x + y) % 3] : UC_WARM;
      K.at([cx, 0, cz], [1, 0, 0], [0, 0, 1], 3, 3); const e = 1.49, cr = [[-e, -e], [e, -e], [e, e], [-e, e]];
      if (stall) for (let j = 0; j < 4; j++) { const [a, b] = cr[j], [q, d] = cr[(j + 1) % 4], N = [(a + q) / 2 * 0.35 / e, 0.94, (b + d) / 2 * 0.35 / e]; K.put(c, [[a, lo + 0.16, b], [q, lo + 0.16, d], [q * 0.3, hi, d * 0.3], [a * 0.3, hi, b * 0.3]], N); }
      else { const [dx, dy] = wall || [1, 0], side = [dy, -dx], P = (u, v) => [dx * u + side[0] * v, dy * u + side[1] * v], A = P(e, -1.5), B = P(e, 1.5), C = P(-e, 1.5), E = P(-e, -1.5); K.put(c, [[A[0], hi, A[1]], [B[0], hi, B[1]], [C[0], lo + 0.12, C[1]], [E[0], lo + 0.12, E[1]]], [-dx * 0.14, 0.99, -dy * 0.14]); }
      K.top(m.ceil, -e, e, -e, e, lo, -1);
      for (const [dx, dy] of DIRS4) { if (town.solid(x + dx, y + dy) || is(x + dx, y + dy, '2')) continue; const r = [dy, 0, -dx], n = [dx, 0, dy], o = [cx + (n[0] - r[0]) * 1.5, 0, cz + (n[2] - r[2]) * 1.5], P = (u, v, d) => [o[0] + r[0] * u + n[0] * d, v, o[2] + r[2] * u + n[2] * d];
        K.at(o, r, n, 3, 3); for (let u = 0; u < 5; u++) K.put(c, [[u * 0.6, lo + 0.17, 0], [u * 0.6 + 0.6, lo + 0.17, 0], [u * 0.6 + 0.6, lo - 0.06, 0], [u * 0.6 + 0.3, lo - 0.16, 0], [u * 0.6, lo - 0.06, 0]], [0, 0, 1]); K.box(m.steel, 0, CELL, lo + 0.13, lo + 0.18, -0.03, 0.01, 0);
        ucTube(P(0.05, lo + 0.22, -0.01), P(2.95, lo + 0.22, -0.01), hue, { n, k: 2.4, light: 9, d: 0.03 }); }
      for (const [a, b] of [[-0.75, -0.6], [0.75, 0.6]]) ucList.lamps.push([cx + a, lo - 0.05, cz + b, 0.13, 0.1, 0.13, UC_WARM]); emitLight(V3(cx - 0.8, lo - 0.1, cz), V3(cx + 0.8, lo - 0.1, cz), V3(0, -1, 0), UC_WARM, 0.25, stall ? 44 : 40, 10);
      if (stall) for (const [a, b] of cr) K.at([cx + a * 0.6, 0, cz + b * 0.6], [1, 0, 0], [0, 0, 1], 3, 3).pipe(m.steel, 'v', 1.9, lo + 0.1, 0, 0, 0.022, 7).at([cx + a * 0.6, 0, cz + b * 0.6], [-1, 0, 0], [0, 0, -1], 3, 3).pipe(m.steel, 'v', 1.9, lo + 0.1, 0, 0, 0.022, 7); }
  }
}
// ---- cover: market stalls, advertising columns, vending blocks, shop counters, planters, the kiosk in the middle of the market
function ucPod(K, X, b) {
  const m = ucMat(), i = MODEL.in, F = b.miny, H = b.maxy, h = H - F, segs = blockSegs(b), pick = Math.floor(ucRnd(b.cx, b.cy, 12) * 97), y = v => F + v, up = (mat, v, P = blockPoly(b)) => K.at([b.minx, 0, b.minz], [1, 0, 0], [0, 0, 1], 3, 3).put(mat, P.map(q => [q[0] - b.minx, y(v), q[1] - b.minz]), [0, 1, 0], [0]);
  segs.forEach(({ o, r, n, l }, k) => {
    const at = (u, v, d) => [o[0] + r[0] * u + n[0] * d, y(v), o[2] + r[2] * u + n[2] * d], big = l > 1.1; K.at([o[0], F, o[2]], r, n, 3, 3);
    if (b.look === 'stall') { K.flat(m.dark, 0, l, 0, h, -i).box(m.dark, 0, l, 0, 0.14, -i, 0.0, 0.004).box(m.tin[pick % 4], 0.015, l - 0.015, 0.16, 0.82, -i, 0.012, 0.012).box(m.steel, 0, l, 0.86, 0.94, -i, 0.04, 0.012);
      if (big) { const u = UC_AT.shop[(pick + k) % 4], w = l - 0.08, f = 0.74 / w; K.frame(m.steel, 0, l, 0.95, 1.72, 0.03, -i, 0.012); const q = { c: at(l / 2, 1.335, -0.034), r, n, w, h: 0.74, u: [u[0], u[1] + u[3] * 0.18 * (1 + k % 3), u[2], u[3] * f], k: 1.15, tint: [1, 1, 1], flick: 0 }; ucList.cards.push(q); ucList.mirror.push(q); emitLight(V3(...at(0.2, 1.35, 0.04)), V3(...at(l - 0.2, 1.35, 0.04)), V3(...n), [UC_PINK, UC_CYAN, UC_WARM, UC_VIOLET][(pick + k) % 4], 0.7, 4, 8); } else K.box(m.tin[(pick + 1) % 4], 0.02, l - 0.02, 0.96, 1.7, -i, 0.006, 0.01); }
    else if (b.look === 'column') { K.flat(m.dark, -0.01, l + 0.01, 0, h, -i);  const N = segs.length, S = UC_AT.shop[pick % 4], j = k % 8; const q = { c: at(l / 2, 1.02, -0.02), r, n, w: l * (1 - 0.02 / 1.2) + 0.001, h: 1.26, u: [S[0] + S[2] * (7 - j) / 8, S[1], S[2] / 8, S[3]], k: 0.85, tint: [1, 1, 1], flick: 0 }; ucList.cards.push(q); if (k % 4 === 0) { ucList.mirror.push({ ...q, w: 1.6, u: S }); emitLight(V3(...at(0, 1, 0.05)), V3(...at(l, 1, 0.05)), V3(...n), [UC_PINK, UC_CYAN, UC_WARM, UC_VIOLET][pick % 4], 0.8, 9, 8); } }
    else if (b.look === 'machines') { K.flat(m.dark, 0, l, 0, h, -i).box(m.dark, 0, l, 0, 0.1, -i, 0.01, 0.004); const c = 2, w = l / c, j0 = pick + k * 3; for (let j = 0; j < c; j++) { K.box(m.tin[(j0 + j) % 4], j * w + 0.01, j * w + w - 0.01, 0.12, 1.78, -i, -0.008, 0.02); if ((k + j) % 2 === 0 || k % 2 === 0) { const q = { c: at(j * w + w / 2, 0.98, 0.0), r, n, w: w - 0.18, h: 1.5, u: UC_AT.vend[(j0 + j) % 6], k: 0.95, tint: [1, 1, 1], flick: 0 }; K.frame(m.steel, j * w + 0.06, j * w + w - 0.06, 0.2, 1.76, 0.03, -0.01, 0.02); ucList.cards.push(q); ucList.mirror.push(q); emitLight(V3(...at(j * w + 0.2, 1, 0.05)), V3(...at(j * w + w - 0.2, 1, 0.05)), V3(...n), [UC_PINK, UC_CYAN, UC_VIOLET][(j0 + j) % 3], 0.8, 3, 8); } else K.louvre(m.tin[3], j * w + 0.2, j * w + w - 0.2, 0.4, 1.4, -0.008, 0.012, 8); } }
    else if (b.look === 'counter') { K.flat(m.dark, -0.01, l + 0.01, 0, h, -i).box(m.gap, 0, l, 0, 0.1, -i, -0.03, 0).box(m.tile[pick % 3], -0.004, l + 0.004, 0.1, h - 0.1, -i, 0, 0); ucList.tubes.push({ a: at(0, h - 0.13, 0.012), b: at(l, h - 0.13, 0.012), color: [UC_PINK, UC_CYAN, UC_VIOLET][pick % 3], k: 2.2, d: 0.024 }); if (big) emitLight(V3(...at(0, h - 0.14, 0.03)), V3(...at(l, h - 0.14, 0.03)), V3(...n), [UC_PINK, UC_CYAN, UC_VIOLET][pick % 3], 0.1, 14, 6); }
    else { K.flat(m.con[pick % 4], -0.01, l + 0.01, 0, h, -i).box(m.con[pick % 4], -0.004, l + 0.004, 0.08, h - 0.16, -i, 0, 0).box(m.dark, 0, l, 0, 0.08, -i, -0.03, 0); ucList.tubes.push({ a: at(0, h - 0.17, 0.004), b: at(l, h - 0.17, 0.004), color: b.cy < MAP.h / 2 ? UC_PINK : UC_CYAN, k: 1.8, d: 0.022 }); if (big) emitLight(V3(...at(0, h - 0.18, 0.03)), V3(...at(l, h - 0.18, 0.03)), V3(...n), b.cy < MAP.h / 2 ? UC_PINK : UC_CYAN, 0.1, 13, 6); }
  });
  const cx = (b.minx + b.maxx) / 2, cz = (b.minz + b.maxz) / 2, shrink = f => blockPoly(b).map(q => [cx + (q[0] - cx) * f, cz + (q[1] - cz) * f]);
  // The rim is one piece all round with one top, never a strip per side: strips overlapped each other in the round corners and lay level with the top, which flickered (Eliot, 2026-12-26).
  const slab = (mat, v0, v1, out) => { const P = blockPoly(b).filter((p, i, a) => { const q = a[(i + 1) % a.length]; return Math.hypot(q[0] - p[0], q[1] - p[1]) > 1e-4; }), n = P.length, N = P.map((p, i) => { const q = P[(i + 1) % n], x = q[1] - p[1], z = p[0] - q[0], L = Math.hypot(x, z), s = x * (p[0] - cx) + z * (p[1] - cz) < 0 ? -1 : 1; return [x / L * s, z / L * s]; });
    const O = P.map((p, i) => { const e = N[(i + n - 1) % n], f = N[i], x = e[0] + f[0], z = e[1] + f[1], k = 2 * out / (x * x + z * z); return [p[0] + x * k, p[1] + z * k]; }); K.at([b.minx, 0, b.minz], [1, 0, 0], [0, 0, 1], 3, 3);
    const e = 0.012, In = O.map((p, i) => { const g = N[(i + n - 1) % n], f = N[i], x = g[0] + f[0], z = g[1] + f[1], k = 2 * e / (x * x + z * z); return [p[0] - x * k, p[1] - z * k]; }), at = (p, v) => [p[0] - b.minx, y(v), p[1] - b.minz];
    for (let i = 0; i < n; i++) { const j = (i + 1) % n, m = N[i], q = Math.SQRT1_2; K.put(mat, [at(O[i], v0), at(O[j], v0), at(O[j], v1 - e), at(O[i], v1 - e)], [m[0], 0, m[1]]); K.put(mat, [at(O[i], v1 - e), at(O[j], v1 - e), at(In[j], v1), at(In[i], v1)], [m[0] * q, q, m[1] * q]); }
    K.put(mat, In.map(p => at(p, v1)), [0, 1, 0], [0]); K.put(mat, O.map(p => at(p, v0)), [0, -1, 0], [0]); };
  if (b.look === 'planter') { slab(m.con[pick % 4], h - 0.14, h, 0.035); up(m.soil, h + 0.012, shrink(0.86)); }   // (planted in ucPlants, above the solid part)
  else if (b.look === 'counter') { slab(m.steel, h - 0.08, h - 0.015, 0.03); slab(m.con[3], h - 0.015, h, 0.018); }
  else if (b.look === 'column') { slab(m.con[3], 0, 0.3, 0.03); slab(m.steel, 0.32, 0.38, 0.02); slab(m.steel, 1.66, 1.72, 0.02); slab(m.con[3], 1.74, h, 0.03); up(m.tin[pick % 4], h + 0.012, shrink(0.93)); up(m.con[3], h + 0.024, shrink(0.7)); }
  else if (b.look === 'stall') { slab(m.dark, 1.72, h, 0.03); up(m.tin[pick % 4], h + 0.012, shrink(0.93)); } else if (b.look === 'machines') slab(m.tin[3], 1.8, h, 0.03); else up(m.tin[pick % 4], h);
}
function ucKiosk(K, X, M) {   // the market's kiosk: screens all round, and the projector of the fish on its roof
  const m = ucMat(), i = MODEL.in;
  const face = (o, r, n, l, k) => { const at = (u, v, d) => [o[0] + r[0] * u + n[0] * d, v, o[2] + r[2] * u + n[2] * d]; K.at([o[0], 0, o[2]], r, n, 3, 3).flat(m.dark, 0, l, 0, 2.5, -i).box(m.con[3], 0, l, 0, 0.2, -i, 0.035, 0.01).box(m.tile[2], 0, l, 0.2, 0.78, -i, 0.012, 0.004).box(m.steel, 0, l, 0.8, 0.88, -i, 0.045, 0.015).box(m.dark, 0, l, 2.1, 2.5, -i, 0.035, 0.03);
    if (l > 1) { const S = UC_AT.shop[k % 4], q = { c: at(l / 2, 1.49, -0.02), r, n, w: l - 0.06, h: 1.16, u: [S[0], S[1] + S[3] * 0.2, S[2], S[3] * 1.16 / Math.max(l, 1.2)], k: 1.1, tint: [1, 1, 1], flick: 0 }; K.frame(m.dark, 0, l, 0.88, 2.1, 0.03, -i, 0.02); ucList.cards.push(q); ucList.mirror.push(q); emitLight(V3(...at(0.1, 1.5, 0.04)), V3(...at(l - 0.1, 1.5, 0.04)), V3(...n), [UC_PINK, UC_CYAN, UC_WARM, UC_VIOLET][k % 4], 1, 4, 11); }
    ucTube(at(0, 2.3, 0.05), at(l, 2.3, 0.05), k % 2 ? UC_PINK : UC_CYAN, { n, k: 3, light: 18, d: 0.05 }); };
  let k = 0; eachSide(M, 'P', c => c !== 'P', (x, y, r, n, o, L, R, out, A, B) => { if (B - A > 0.1) face([o[0] + r[0] * A, 0, o[2] + r[2] * A], r, n, B - A, k++); });
  for (const b of BLOCKS) if (b.kind === 'P') { eachFacet(b, (o, r, n, l) => face([o[0], 0, o[1]], r, n, l, k++)); K.at([b.minx, 0, b.minz], [1, 0, 0], [0, 0, 1], 3, 3).put(m.tin[0], blockPoly(b).map(q => [(q[0] - (b.minx + b.maxx) / 2) * 0.96 + (b.maxx - b.minx) / 2, 2.512, (q[1] - (b.minz + b.maxz) / 2) * 0.96 + (b.maxz - b.minz) / 2]), [0, 1, 0], [0]); }
}

function ucModels(K, X, M) { const was = MODEL.chunk; MODEL.chunk = 48; try { ucBuild(K, X, M); } finally { MODEL.chunk = was; } }
function ucBuild(K, X, M) {
  for (const k in ucList) ucList[k].length = 0; if (!Object.keys(UC_AT).length) ucMat(); const m = ucMat(), D = MAP_DEF, town = ucTown(M), T = MAP.T;
  for (const o of world.mapRoot.children) if (o.material === MAT.deck) o.material = m.street;
  for (let y = 0; y < M.h; y++) for (let x = 0; x < M.w; x++) { if (!town.solid(x, y)) continue; const b = town.of(x, y), p = MAP.toWorld(x, y), B0 = BLOCK_AT.get(y * M.w + x), shop = M.walkable(x, y);
    const cut = (sx, sz) => (shop ? 0 : B0?.corners?.find(c => c.sx === sx && c.sz === sz)?.R || 0);
    for (const [dx, dy] of DIRS4) { const X1 = x + dx, Y1 = y + dy; if (X1 < 0 || Y1 < 0 || X1 >= M.w || Y1 >= M.h) continue; const r = [dy, 0, -dx], n = [dx, 0, dy], o = [p.x + (n[0] - r[0]) * 1.5, 0, p.z + (n[2] - r[2]) * 1.5], near = town.solid(X1, Y1), in1 = s => (town.solid(X1 + r[0] * s, Y1 + r[2] * s) || !M.walkable(X1 + r[0] * s, Y1 + r[2] * s) && M.at(X1 + r[0] * s, Y1 + r[2] * s) === '#' ? MODEL.in : 0);
      if (near) { if (!shop && M.walkable(X1, Y1)) { K.at(o, r, n, 3, 3); const w1 = s => (M.walkable(X1 + r[0] * s, Y1 + r[2] * s) ? 0 : MODEL.in); ucInside(K, X, { x, y, A: 0, B: CELL, b, eA: w1(-1), eB: w1(1) }); } continue; }
      const train = BLOCK_AT.get(Y1 * M.w + X1)?.train, same = s => town.solid(x + r[0] * s, y + r[2] * s) && !town.solid(X1 + r[0] * s, Y1 + r[2] * s), lo = T.b[Y1 * M.w + X1]; K.at(o, r, n, 3, 3); X.at(o, r, n, 3, 3);
      ucFront(K, X, { x, y, b, eA: in1(-1), eB: in1(1), L: !same(-1), R: !same(1), A: cut(n[0] - r[0], n[2] - r[2]), B: CELL - cut(n[0] + r[0], n[2] + r[2]), lo, base: lo - Math.abs(T.sx[Y1 * M.w + X1] + T.sz[Y1 * M.w + X1]) * CELL / 2, from: train ? 7 : shop ? 3.5 : lo, canal: lo < -0.2 || (T.b[Y1 * M.w + X1] < 0), canopy: D.roof[Y1][X1] === '2' }); }
    if (!shop && B0) eachFacet(B0, (o, r, n, l) => { const C = m.con[b.con], lo = -1.25, i = MODEL.in; K.at([o[0], 0, o[1]], r, n, 3, 3).flat(C, 0, l, lo, 9, -i).box(m.dark, 0, l, 0, 0.28, -i, 0.035, 0).box(m.tile[b.con % 3], 0, l, 0.28, 2.5, -i, 0.008, 0).box(m.steel, 0, l, 2.5, 2.58, -i, 0.03, 0).box(C, 0, l, 3.5, 3.72, -i, 0.04, 0).box(m.dark, 0, l, 6.28, 6.42, -i, 0.04, 0).box(C, 0, l, 8.84, 9, -i, 0.12, 0); K.uw = 12; K.vh = 10.8; K.flat(m.upper[b.con], 0, l, 9, b.top, -0.01).box(m.dark, 0, l, b.top - 0.5, b.top, -0.05, 0.14, 0);
      const at = (u, v, d) => [o[0] + r[0] * u + n[0] * d, v, o[1] + r[2] * u + n[2] * d]; if (l > 0.8) ucTube(at(l / 2, 3.9, 0.02), at(l / 2, 6.2, 0.02), b.accent, { n, k: 2.6, light: 12 }); else ucTube(at(0, 3.42, 0.03), at(l, 3.42, 0.03), b.accent, { n, k: 2.6, light: 14, mirror: false }); });
    K.at([p.x - 1.5, 0, p.z - 1.5], [1, 0, 0], [0, 0, 1], 3, 3).top(m.dark, 0, CELL, 0, CELL, b.top); }
  ucLedges(K, X); ucStation(K, X, M); ucRoofs(K, X, M, town); ucKiosk(K, X, M); ucList.town = town;
}
// Everything collected while the walls were built, one draw call per kind.
function ucFinish() {
  const m = ucMat(), done = (g, mat, l, shadow = false) => { if (!l.length) return; const q = instanced(g, mat, l, false); q.receiveShadow = true; q.castShadow = shadow; q.userData.model = 'base'; return q; }, cm = ucCardMat(); cm.uniforms.tA.value = m.atlas;
  ucQuads(ucList.cards, cm);
  for (const y of [0.012, -1.19]) { const q = ucQuads(ucList.mirror, ucMirrorMat(y)); q.frustumCulled = false; q.renderOrder = 1; q.userData.ucMirror = true; }
  { const q = ucQuads(ucList.posters, ucMat().poster ||= (() => { const p = giLit(new THREE.MeshStandardMaterial({ map: m.atlas, roughness: 0.7, metalness: 0 }), { off: 0.2 }), was = p.onBeforeCompile; p.onBeforeCompile = (sh, r) => { was.call(p, sh, r); sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aUV;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv = aUV.xy + uv * aUV.zw;'); }; p.customProgramCacheKey = () => 'ucposter'; return p; })()); q.receiveShadow = true; }
  { const q = ucQuads(ucList.glass, m.glass); q.receiveShadow = false; }
  // window frames: four bars, a sill and a middle post, scaled to each window
  const K = new PartKit(); K.whole = true; K.at([-0.5, -0.5, 0], [1, 0, 0], [0, 0, 1], 1, 1); for (const [a, b, c, d] of [[-0.05, 1.05, -0.05, 0.02], [-0.05, 1.05, 0.98, 1.05], [-0.05, 0.03, 0.02, 0.98], [0.97, 1.05, 0.02, 0.98]]) K.box(m.dark, a, b, c, d, -0.05, 0.02, 0); K.box(m.dark, 0.48, 0.52, 0.02, 0.98, -0.05, 0, 0); K.box(m.dark, -0.09, 1.09, -0.1, -0.05, -0.05, 0.045, 0);
  for (const [mat, g] of K.geometries()) done(g, mat, ucList.wins.map(q => [...q.at, q.w, q.h, 1, Math.atan2(q.n[0], q.n[2])]));
  // air conditioners
  if (ucList.ac.length) { const A = new PartKit(); A.whole = true; for (const [r, n, w, d] of [[[1, 0, 0], [0, 0, 1], 0.86, 0.36], [[-1, 0, 0], [0, 0, -1], 0.86, 0.36], [[0, 0, -1], [1, 0, 0], 0.36, 0.86], [[0, 0, 1], [-1, 0, 0], 0.36, 0.86]]) { A.at([-r[0] * w / 2 + n[0] * d / 2, -0.3, -r[2] * w / 2 + n[2] * d / 2], r, n, 3, 3).box(m.tin[3], 0, w, 0, 0.6, -0.02, 0, 0.012); if (n[2] > 0) { A.louvre(m.dark, 0.08, 0.56, 0.08, 0.52, 0.002, 0.014, 7).flat(m.gap, 0.62, 0.8, 0.1, 0.5, 0.003); } } A.at([-0.43, 0.3, -0.18], [1, 0, 0], [0, 0, 1], 3, 3).top(m.tin[3], 0, 0.86, 0, 0.36, 0).top(m.dark, 0, 0.86, 0, 0.36, -0.6, -1); for (const [mat, g] of A.geometries()) done(g, mat, ucList.ac); }
  // tubes and lamps
  const tubes = ucList.tubes, q = new THREE.InstancedMesh(unitBox, ucMat().neon ||= neonMat(new THREE.Color(1, 1, 1), 1), tubes.length + ucList.lamps.length), M4 = new THREE.Matrix4(), z = V3(0, 0, 1), Q = new THREE.Quaternion(), col = new THREE.Color();
  tubes.forEach((t, i) => { const a = V3(...t.a), b = V3(...t.b), d = b.clone().sub(a), L = d.length(); Q.setFromUnitVectors(z, d.normalize()); q.setMatrixAt(i, M4.compose(a.lerp(b, 0.5), Q, V3(t.d, t.d, L))); q.setColorAt(i, col.copy(t.color).multiplyScalar(t.k)); });
  ucList.lamps.forEach((l, j) => { const i = tubes.length + j; q.setMatrixAt(i, M4.makeScale(l[3], l[4], l[5]).setPosition(l[0], l[1], l[2])); q.setColorAt(i, col.copy(l[6] || new THREE.Color(0.8, 0.9, 1)).lerp(new THREE.Color(1, 1, 1), 0.35).multiplyScalar(3.4)); }); q.userData.model = 'base'; mapAdd(q);
  if (ucList.lant.length) { const g = ucFinish.lant ||= new THREE.LatheGeometry([[0, -0.17], [0.07, -0.17], [0.12, -0.11], [0.15, 0], [0.12, 0.11], [0.07, 0.17], [0, 0.17]].map(v => new THREE.Vector2(...v)), 10), w = new THREE.InstancedMesh(g, ucFinish.lm ||= (() => { const l = new THREE.MeshBasicMaterial(); l.onBeforeCompile = sh => { sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vY;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvY = position.y;'); sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vY;').replace('#include <opaque_fragment>', 'float rb = 0.75 + 0.25 * cos(vY * 150.0); outgoingLight *= rb * (0.35 + 0.9 * exp(-vY * vY * 90.0)) * step(abs(vY), 0.155);\n#include <opaque_fragment>'); }; return l; })(), ucList.lant.length); ucList.lant.forEach((l, i) => { w.setMatrixAt(i, M4.makeTranslation(...l.p)); w.setColorAt(i, col.copy(l.c).multiplyScalar(1.9)); }); w.userData.model = 'base'; mapAdd(w); }
}

// ---- above the streets: cables with lanterns, planting, steam, the projected fish, rain
function ucHang(M, town) {
  const m = ucMat(), cab = [], P = V3(), Q = V3(), O = new THREE.Object3D(), rope = (a, b, sag, lamps) => { const N = 8, at = t => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t]; for (let i = 0; i < N; i++) cab.push([at(i / N), at((i + 1) / N)]);
    if (lamps) for (let i = 1; i <= lamps; i++) { const q = at(i / (lamps + 1)), c = i % 2 ? UC_WARM : UC_PINK; ucList.lant.push({ p: [q[0], q[1] - 0.24, q[2]], c }); ucList.mirror.push({ c: [q[0], q[1] - 0.24, q[2]], r: [1, 0, 0], n: [0, 0, 1], w: 0.24, h: 0.3, u: UC_AT.white[0], k: 1.2, tint: c.toArray() }); if (i % 2) emitLight(V3(q[0] - 0.15, q[1] - 0.24, q[2]), V3(q[0] + 0.15, q[1] - 0.24, q[2]), null, c, 0.24, 9, 9); } };
  const open = (x, y) => x > 0 && y > 0 && x < M.w - 1 && y < M.h - 1 && !town.solid(x, y);
  for (let y = 1; y < M.h - 1; y++) for (let x = 1; x < M.w - 1; x++) for (const [dx, dy] of [[1, 0], [0, 1]]) { if (!open(x, y) || open(x - dx, y - dy)) continue; let n = 1; while (open(x + dx * n, y + dy * n)) n++; if (n > 7) continue; const z = ucRnd(x * 3 + dx, y * 3, 14); if (z > 0.5) continue;
    const a = MAP.toWorld(x, y), b = MAP.toWorld(x + dx * (n - 1), y + dy * (n - 1)), h = 5.4 + z * 7, j = (ucRnd(x, y, 15) - 0.5) * 2; const A = [a.x - dx * 1.5 + dy * j, h, a.z - dy * 1.5 + dx * j], B = [b.x + dx * 1.5 + dy * j, h + z, b.z + dy * 1.5 + dx * j]; rope(A, B, 0.12 * n, z < 0.16 ? n + 1 : 0); if (z > 0.3) rope([A[0] + dy * 0.2, h + 0.5, A[2] + dx * 0.2], [B[0] - dy * 0.5, h + 0.9, B[2] - dx * 0.5], 0.17 * n, 0); }
  // over the market: strings from the kiosk's mast to the houses round it
  const c = MAP.toWorld(15, 15); c.x += 1.5; c.z += 1.5; for (const [dx, dz] of [[1, 0.35], [-1, -0.35], [0.4, 1], [-0.4, -1], [0.9, -0.8], [-0.9, 0.8]]) { let t = 2; while (t < 24) { const g = [Math.floor((c.x + dx * t) / CELL + M.w / 2), Math.floor((c.z + dz * t) / CELL + M.h / 2)]; if (town.solid(...g)) break; t += 0.25; } rope([c.x, 7.1, c.z], [c.x + dx * t, 6.6, c.z + dz * t], 0.9, Math.round(t / 1.9)); }
  const q = new THREE.InstancedMesh(unitBox, m.dark, cab.length + 1), z = V3(0, 0, 1), M4 = new THREE.Matrix4(), R = new THREE.Quaternion(); cab.forEach(([a, b], i) => { P.set(...a); Q.set(...b).sub(P); const L = Q.length(); R.setFromUnitVectors(z, Q.normalize()); q.setMatrixAt(i, M4.compose(P.addScaledVector(Q, L / 2), R, V3(0.03, 0.03, L + 0.02))); }); q.setMatrixAt(cab.length, M4.makeScale(0.12, 4.7, 0.12).setPosition(c.x, 4.85, c.z)); q.userData.model = 'base'; mapAdd(q);
}
function ucPlants() {   // broad leaves over the planters (looks only, thin enough to read as leaves, not as cover)
  const m = ucMat(), g = new THREE.BufferGeometry(), p = [], n = [], ix = [], r = seeded(31); for (let i = 0; i < 170; i++) { const a = r() * 6.283, l = 0.08 + r() * 0.2, h = 0.10 + r() * 0.24, w = 0.006 + r() * 0.008, ca = Math.cos(a), sa = Math.sin(a), bx = (r() - 0.5) * 1.7, bz = (r() - 0.5) * 0.85, b0 = p.length / 3;
    for (let t = 0; t <= 4; t++) { const k = t / 4, W = w * (0.6 + 1.6 * k) * (1 - k * k * 0.98), y = h * Math.sin(k * 2.1), o = l * k * k * 1.3; for (const s of [-1, 1]) { p.push(bx + ca * o - sa * W * s, y, bz + sa * o + ca * W * s); n.push(ca * -0.5 - sa * s * 0.4, 0.75, sa * -0.5 + ca * s * 0.4); } if (t) { const q = b0 + t * 2; ix.push(q - 2, q - 1, q, q - 1, q + 1, q); } } }
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(p.length / 3 * 2), 2)); g.setIndex(ix);
  const l = BLOCKS.filter(b => b.look === 'planter').map(b => [(b.minx + b.maxx) / 2, b.maxy, (b.minz + b.maxz) / 2, 1, 1, 1, b.cx % 2 * Math.PI]); if (l.length) { const q = instanced(g, m.leaf, l, false); q.receiveShadow = true; q.userData.model = 'base'; }
}
function ucSteam(M) {
  const l = ucList.puffs.slice(); for (let y = 1; y < M.h - 1; y++) for (let x = 1; x < M.w - 1; x++) if (M.at(x, y) === '.' && MAP_DEF.roof[y][x] === '.' && MAP_DEF.floor[y][x] === '.' && ucRnd(x, y, 16) < 0.035) { const p = MAP.toWorld(x, y); l.push([p.x + 1, 0.1, p.z + 0.8, 1]); }
  for (const b of BLOCKS) if (b.look === 'stall') l.push([(b.minx + b.maxx) / 2 + 0.6, 2.1, (b.minz + b.maxz) / 2, 0.7]);
  const N = 5, g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('aP', new THREE.InstancedBufferAttribute(new Float32Array(l.flatMap(q => Array.from({ length: N }, () => q).flat())), 4)); g.setAttribute('aK', new THREE.InstancedBufferAttribute(new Float32Array(l.flatMap((_, i) => Array.from({ length: N }, (_, k) => k / N + i * 0.137))), 1)); g.instanceCount = l.length * N;
  const mat = ucSteam.m ||= new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uT: UC_T, tWear: { value: WEAR }, ...GI.u }, vertexShader: `attribute vec4 aP; attribute float aK; uniform float uT; varying vec2 vU; varying float vA, vS; varying vec3 vL; ${GI_GLSL}
      void main() { float a = fract(uT * 0.16 + aK); vec3 p = aP.xyz + vec3(sin(aK * 40.0 + a * 2.0) * 0.25 + a * 0.3, a * 2.1 * aP.w, cos(aK * 31.0) * 0.25); vec4 r, g, b; giAt(p, r, g, b); vL = vec3(r.x, g.x, b.x); vU = position.xy + 0.5; vS = aK; vec4 mv = viewMatrix * vec4(p, 1.0); vA = smoothstep(0.0, 0.2, a) * pow(1.0 - a, 1.5) * smoothstep(0.7, 2.5, -mv.z); mv.xy += position.xy * (0.5 + 1.7 * a) * aP.w; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: 'uniform sampler2D tWear; uniform float uT; varying vec2 vU; varying float vA, vS; varying vec3 vL; void main() { float d = smoothstep(0.5, 0.05, length(vU - 0.5)), n = texture2D(tWear, vU * 0.13 + vec2(vS, vS * 1.7 - uT * 0.01)).r; gl_FragColor = vec4(min(vL * 0.6 + 0.02, vec3(0.9)), d * vA * smoothstep(0.25, 0.75, n) * 0.3); }' });
  const q = new THREE.Mesh(g, mat); q.frustumCulled = false; q.renderOrder = 3; q.userData.model = 'base'; mapAdd(q);
}
// Rain: one draw call. Drops live in a box that travels with the camera; each asks the map whether there's open sky over it and how high the ground is.
// The last third are splashes, small rings that open and fade on the ground.
const UC_DROPS = { ultra: 2400, high: 1900, medium: 1300, low: 800 };   // it should be felt, not watched (Eliot): few, faint, and none right in front of your eyes
function ucRain() {
  const n = PHONE ? 600 : UC_DROPS[settings.quality] || 1300, r = seeded(5), a = new Float32Array(4200 * 4), g = new THREE.InstancedBufferGeometry(); for (let i = 0; i < a.length; i += 4) { a[i] = r(); a[i + 1] = r(); a[i + 2] = r(); a[i + 3] = (i / 4) % 3 === 2 ? 1 + r() : r() * 0.99; }
  g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('aS', new THREE.InstancedBufferAttribute(a, 4)); g.instanceCount = n;
  const mat = ucRain.m ||= new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uT: UC_T, uDim: { value: new THREE.Vector2() }, ...GI.u },
    vertexShader: `attribute vec4 aS; uniform float uT; uniform vec2 uDim; uniform highp sampler2D tFlr; varying float vA, vK; varying vec2 vU; varying vec3 vL; ${GI_GLSL}
      vec4 cell(vec2 p) { ivec2 c = ivec2(floor(p / 3.0 + uDim * 0.5)); return c.x < 0 || c.y < 0 || c.x >= int(uDim.x) || c.y >= int(uDim.y) ? vec4(0.0, 0.0, 0.0, 1e4) : texelFetch(tFlr, c, 0); }
      void main() {
        vU = position.xy; vK = step(1.0, aS.w); vA = 0.0; gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vL = vec3(0.0); vec3 E = cameraPosition, p;
        if (vK < 0.5) {
          vec3 B = vec3(22.0, 13.0, 22.0); float s = 11.0 + aS.w * 3.0; p = aS.xyz * B; p.y -= uT * s; p.x += uT * 0.7; p = mod(p - E + B * 0.5, B) + E - B * 0.5; vec4 f = cell(p.xz);
          if ((f.w < 1e3 && p.y < f.w + 0.6) || p.y < f.x) return;
          vec4 mv = viewMatrix * vec4(p, 1.0); float d = -mv.z; if (d < 0.6) return; vec3 ax = normalize(mat3(viewMatrix) * vec3(-0.06, 1.0, 0.0)), sd = normalize(cross(ax, normalize(mv.xyz))); float px = 1.7 * d / (projectionMatrix[1][1] * 900.0), w = max(0.0035, px);
          mv.xyz += ax * vU.y * (0.34 + 0.2 * aS.w) + sd * vU.x * w; gl_Position = projectionMatrix * mv; vA = 0.19 * min(1.0, 0.006 / w) * smoothstep(1.4, 4.0, d) * smoothstep(11.0, 7.0, d);
        } else {
          float k = uT * 2.6 + aS.w * 9.0, i = floor(k), a = fract(k); vec2 h = fract(aS.xz + i * vec2(0.618, 0.755)) * 18.0; h = mod(h - E.xz + 9.0, 18.0) + E.xz - 9.0; vec4 f = cell(h); if (f.w < 1e3 || abs(f.y) + abs(f.z) > 0.01) return;
          p = vec3(h.x, f.x + 0.02, h.y); vec4 mv = viewMatrix * vec4(p, 1.0); if (-mv.z < 0.5) return; float R = 0.012 + 0.03 * a; mv.xy += vec2(vU.x * 2.0 * R, vU.y * 0.05 * sin(a * 3.1416)); gl_Position = projectionMatrix * mv; vA = 0.2 * (1.0 - a) * smoothstep(8.0, 3.0, -mv.z);
        }
        vec4 r, g, b; giAt(p, r, g, b); vL = min(vec3(r.x, g.x, b.x) * 1.3 + vec3(0.10, 0.11, 0.17), vec3(1.4));
      }`,
    fragmentShader: 'varying float vA, vK; varying vec2 vU; varying vec3 vL; void main() { float a = vA; if (vK > 0.5) { float x = abs(vU.x) * 2.0; a *= smoothstep(1.0, 0.3, x) * (1.0 - vU.y) * (0.45 + 0.55 * smoothstep(0.2, 0.8, x)); } else a *= smoothstep(0.0, 0.5, vU.y) * smoothstep(1.0, 0.8, vU.y); gl_FragColor = vec4(vL, a); }' });
  mat.uniforms.uDim.value.set(MAP.w, MAP.h); const q = new THREE.Mesh(g, mat); q.frustumCulled = false; q.renderOrder = 4; q.userData.model = 'base'; mapAdd(q); ucRain.mesh = q; ucRain.q = settings.quality;
}
function ucFish() {   // a fish of light turning over the kiosk
  const u = UC_AT.icon[1], g = new THREE.PlaneGeometry(4.4, 4.4, 24, 1), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, u[0] + uv.getX(i) * u[2], u[1] + uv.getY(i) * u[3]);
  const mat = ucFish.m ||= new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { tA: { value: ucMat().atlas }, uT: UC_T }, vertexShader: 'uniform float uT; varying vec2 vU, vP; void main() { vU = uv; vP = position.xy; vec3 p = position; p.z += sin(p.x * 1.5 - uT * 2.4) * 0.22 * (p.x + 2.2) * 0.4; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }',
    fragmentShader: 'uniform sampler2D tA; uniform float uT; varying vec2 vU, vP; void main() { vec3 c = max(texture2D(tA, vU).rgb - 0.24, 0.0); float s = 0.6 + 0.4 * sin(vP.y * 70.0 - uT * 5.0), e = smoothstep(2.1, 1.7, max(abs(vP.x), abs(vP.y))); gl_FragColor = vec4(mix(c, c.ggg * vec3(0.3, 1.0, 1.1), 0.5) * s * e * 1.5, 1.0); }' });
  const q = new THREE.Mesh(g, mat), c = MAP.toWorld(15, 15); q.position.set(c.x + 1.5, 9, c.z + 1.5); q.renderOrder = 5; q.userData.model = 'base'; mapAdd(q); ucFish.mesh = q; emitLight(V3(c.x + 0.5, 8, c.z + 1.5), V3(c.x + 2.5, 8, c.z + 1.5), null, UC_CYAN, 1.4, 3, 14);
}
// Skydock 9 hangs at `at`, turned by `turn`; half as long and wide as s and t. Towers below it stop short of its pods (Eliot, 2027-01-01: some went right through the hull).
const UC_DOCK = { x: 20, y: 128, z: -14, turn: 0.42, s: 62, t: 46 };
function ucUnderDock(x, z, w) { const D = UC_DOCK, c = Math.cos(D.turn), n = Math.sin(D.turn), dx = x - D.x, dz = z - D.z, m = w * 0.71 + 8; return Math.abs(dx * c - dz * n) < D.s + m && Math.abs(dx * n + dz * c) < D.t + m; }
// ---- the city around and above: towers behind the houses, the underside of Skydock 9, the glow of the clouds between them
function ucScenery() {
  const dome = new THREE.Mesh(ucScenery.g ||= new THREE.SphereGeometry(420, 32, 16), ucScenery.m ||= new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { tWear: { value: WEAR }, uT: UC_T }, vertexShader: 'varying vec3 vD; void main() { vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform sampler2D tWear; uniform float uT; varying vec3 vD; void main() { vec3 d = normalize(vD); vec2 q = d.xz / (abs(d.y) + 0.35); float n = texture2D(tWear, q * 0.10 + uT * 0.0006).r * 0.65 + texture2D(tWear, q * 0.23 - uT * 0.0009).g * 0.35, h = max(d.y, 0.0); vec3 c = mix(vec3(0.15, 0.045, 0.21), vec3(0.030, 0.018, 0.075), smoothstep(0.0, 0.85, h)); c += vec3(0.16, 0.05, 0.20) * smoothstep(0.42, 0.75, n) * (0.35 + 0.65 * h); gl_FragColor = vec4(c, 1.0); }' })); dome.renderOrder = -10; dome.userData.model = 'base'; mapAdd(dome);
  const up = ucMat().upper, r = seeded(61), K = new PartKit(), n = PHONE ? 12 : 26; for (let i = 0; i < n; i++) { const a = i / n * 6.283 + r() * 0.15, R = 74 + r() * 46, w = 12 + Math.floor(r() * 3) * 6, tall = 55 + r() * 85, x = Math.cos(a) * R, z = Math.sin(a) * R, t = ucUnderDock(x, z, w) ? Math.min(tall, UC_DOCK.y - 26) : tall; for (const [rr, nn] of [[[1, 0, 0], [0, 0, 1]], [[-1, 0, 0], [0, 0, -1]], [[0, 0, -1], [1, 0, 0]], [[0, 0, 1], [-1, 0, 0]]]) { if (nn[0] * x + nn[2] * z > R * 0.3) continue; K.at([x - rr[0] * w / 2 + nn[0] * w / 2, 0, z - rr[2] * w / 2 + nn[2] * w / 2], rr, nn, 12, 10.8).flat(up[i % 4], 0, w, 0, t, 0); }
    if (i % 3 === 0) { const nx = -Math.cos(a), nz = -Math.sin(a), ax = Math.abs(nx) > Math.abs(nz), N = ax ? [Math.sign(nx), 0, 0] : [0, 0, Math.sign(nz)], v = 34 + r() * 26; ucList.cards.push({ c: [x + N[0] * (w / 2 + 0.3), v, z + N[2] * (w / 2 + 0.3)], r: [N[2], 0, -N[0]], n: N, w: w * 0.5, h: w * 2, u: UC_AT.blade[i % 16], k: 1.5, tint: [1, 1, 1] }); } }
  for (const [mat, g] of K.geometries()) { const q = new THREE.Mesh(g, mat); q.userData.model = 'base'; mapAdd(q); }
  // Skydock 9 from below: ribs, a keel with lamps, landing-gear bays, engine pods at the corners
  { const g = new PartKit(), m = modelMat(), P = new THREE.Group(), Y = UC_DOCK.y, S = UC_DOCK.s, T = UC_DOCK.t; g.whole = true; g.at([-S, 0, -T], [1, 0, 0], [0, 0, 1], 12, 12).top(m.steel, 0, 2 * S, 0, 2 * T, 0, -1); const beam = (x, z, w, d, h, mat = m.dark) => ucBeam(g, mat, x, -h / 2, z, w, h, d);
    for (let x = -S + 6; x < S; x += 12.4) beam(x, 0, 1.1, 2 * T, 2.2); for (const z of [-34, -17, 17, 34]) beam(0, z, 2 * S, 1.6, 3.2); beam(0, 0, 2 * S - 8, 9, 5.5); beam(0, 0, 2 * S - 30, 4.5, 8); for (const x of [-40, -8, 24]) for (const z of [-25.5, 25.5]) { beam(x, z, 15, 9, 1.4, m.steel); beam(x, z, 11, 5.5, 2.4); } for (const [x, z] of [[-S, -T], [S, -T], [-S, T], [S, T]]) { beam(x, z, 13, 13, 9); beam(x, z, 8, 8, 13); } for (const z of [-T, T]) beam(0, z, 2 * S, 2.4, 5); for (const x of [-S, S]) beam(x, 0, 2.4, 2 * T, 5);
    for (const [mat, q] of g.geometries()) { const e = new THREE.Mesh(q, mat); e.userData.model = 'base'; P.add(e); } const l = [], bar = (x, y, z, w, d, c, k) => l.push([x, y, z, w, 0.4, d, c.clone().multiplyScalar(k)]); for (const z of [-T, T]) bar(0, -5.2, z, 2 * S - 14, 0.7, UC_PINK, 2.6); for (const x of [-S, S]) bar(x, -5.2, 0, 0.7, 2 * T - 14, UC_CYAN, 2.6); for (let x = -42; x <= 42; x += 14) bar(x, -8.2, 0, 6, 0.8, UC_CYAN, 2); for (const [x, z] of [[-S, -T], [S, -T], [-S, T], [S, T]]) bar(x, -13.2, z, 5, 5, UC_VIOLET, 1.6); for (const x of [-40, -8, 24]) for (const z of [-25.5, 25.5]) bar(x, -2.6, z, 9, 0.5, UC_WARM, 1.6);
    const q = new THREE.InstancedMesh(unitBox, ucMat().neon ||= neonMat(new THREE.Color(1, 1, 1), 1), l.length), M4 = new THREE.Matrix4(); l.forEach((v, i) => { q.setMatrixAt(i, M4.makeScale(v[3], v[4], v[5]).setPosition(v[0], v[1], v[2])); q.setColorAt(i, v[6]); }); q.userData.model = 'base'; P.add(q); P.position.set(UC_DOCK.x, Y, UC_DOCK.z); P.rotation.y = UC_DOCK.turn; mapAdd(P); }
  ucHang(MAP, ucList.town); ucPlants(); ucFinish(); ucSteam(MAP); ucRain(); ucFish();
}
function ucSigns() {
  for (const [team, x, y, d] of ucSignAt()) { const p = MAP.toWorld(x, y), z = p.z + d * 1.72, s = teamSign(TEAM_NAME[team], team ? 'NORTH DISTRICT' : 'SOUTH DISTRICT', TEAM_CSS[team], 4.8, 1.2, 0); s.position.set(p.x, 6.4, z); s.rotation.y = d > 0 ? 0 : Math.PI; mapAdd(s); emitLight(V3(p.x - 2.2, 6.4, z + d * 0.2), V3(p.x + 2.2, 6.4, z + d * 0.2), V3(0, 0, d), team ? NEON.red : NEON.cyan, 1.4, SHINE.banner, 16); }
}
THEMES.undercity = {
  look: 'undercity', plain: true, sun: V3(0.24, 0.93, 0.28).normalize(), sky: false, models: ucModels, pod(K, X, b) { const was = MODEL.chunk; MODEL.chunk = 48; try { ucPod(K, X, b); } finally { MODEL.chunk = was; } }, signs: ucSigns, scenery: ucScenery,
  update(dt) { UC_T.value = (UC_T.value + dt) % 3600; ucWalk(dt); if (ucFish.mesh) ucFish.mesh.rotation.y += dt * 0.35; if (ucRain.mesh && ucRain.q !== settings.quality && !PHONE) { ucRain.q = settings.quality; ucRain.mesh.geometry.instanceCount = UC_DROPS[settings.quality] || 1300; } },
  // Hard walls close on both sides: quick, hard slaps in the street, then a short roll up between the houses; shops are small and tight.
  room: { level: 0.75, slap: 1.1, slapHz: 3600,
    tight: { len: 0.34, low: 0.3, high: 0.26, pre: 0.002, seed: 71, early: [[0.004, 1.2], [0.008, 1.1], [0.013, 0.8], [0.02, 0.5]] },
    wide: { len: 1.5, low: 1.3, high: 0.42, pre: 0.016, seed: 83, early: [[0.021, 1.5], [0.039, 1.3], [0.064, 1], [0.098, 0.7], [0.15, 0.45]] } },
};
