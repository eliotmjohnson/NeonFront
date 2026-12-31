// =====================================================================  Eden: a neon forest at night, in the glass dome of a tended seed ark
// Mirrored north to south, not turned: the glass is on the west side only (lopsided). Everything stands in one round dome (EDEN.R), closed all round, so nobody can fall.
// West: the long arc along the glass, with a low terrace. Middle: the hollow Great Maple (a round room, four ways in) and its roots. East: tunnels of woven roots. Looks: 02u_eden.js.
//   floor 1: the terrace · roof 1: root tunnels, 2: Root Hall, 5: inside the maple
const EDEN = { R: 53.4, in: 6, out: 9.3, door: 1.5, arch: 4.4, tall: 13 };   // metres: the dome's foot; the maple's trunk inside and outside, half a doorway, how high the doorways and the room are
const edFar = (x, y) => Math.hypot(x - 18, y - 18) * CELL, edRnd = (x, y, k = 0) => cellRnd2(x, y > 18 ? 36 - y : y, k);   // the same for a cell and its mirror image
const cellRnd2 = (x, y, k) => { const s = Math.sin(x * 91.7 + y * 47.3 + k * 63.1) * 24634.6345; return s - Math.floor(s); };
const edGlass = (x, y) => edFar(x, y) > 52.5, edRing = (x, y) => { const f = edFar(x, y); return f > 5.5 && f < 9.8; };
// What a piece of low cover is: log or planter; tall: rock, stump or a parked gardening machine.
const edLow = (x, y) => (edRnd(x, y, 3) < 0.62 ? 'log' : 'planter'), edTall = (x, y) => { const r = edRnd(x, y, 5); return r < 0.5 ? 'rock' : r < 0.8 ? 'stump' : 'tender'; };
const edTrunk = (x, y) => 0.85 + 0.45 * edRnd(x, y, 1);   // a tree's radius
// The maple's four great roots, from the trunk out to the corners of the clearing: points [x, z, half width, height].
const edRoots = () => (edRoots.v ||= [[1, 1], [-1, 1], [1, -1], [-1, -1]].map(([sx, sz], k) => Array.from({ length: 17 }, (_, i) => { const t = i / 16, r = 8.6 + 14 * t, side = Math.sin(t * 5.2 + (sx > 0 ? 0.6 : 0.1)) * 0.55 * Math.min(1, t * 4), S = Math.SQRT1_2; return [sx * (r * S + side * S), sz * (r * S - side * S), lerp(1.15, 0.62, Math.pow(t, 0.7)), lerp(2.7, 1.9, Math.min(1, t * 5)) - 0.85 * clamp((t - 0.42) / 0.12, 0, 1) - 0.12 * clamp((t - 0.6) / 0.4, 0, 1)]; })));
// A solid upright piece with a convex outline: [[x, z], ...].
function edPiece(pts, lo, hi, more = {}) {
  const X = pts.map(p => p[0]), Z = pts.map(p => p[1]), mx = X.reduce((a, b) => a + b) / X.length, mz = Z.reduce((a, b) => a + b) / Z.length;
  const cut = pts.map((p, i) => { const q = pts[(i + 1) % pts.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]); let nx = (q[1] - p[1]) / l, nz = -(q[0] - p[0]) / l; if (nx * (p[0] - mx) + nz * (p[1] - mz) < 0) { nx = -nx; nz = -nz; } return [nx, 0, nz, nx * p[0] + nz * p[1]]; });
  return { minx: Math.min(...X), maxx: Math.max(...X), minz: Math.min(...Z), maxz: Math.max(...Z), miny: lo, maxy: hi, kind: 'R', cx: Math.floor(MAP.gx(mx)), cy: Math.floor(MAP.gy(mz)), cut, poly: pts, ...more };
}
// Everything that is truly round: the edge of the dome in the open cells it passes through, the maple's trunk and its roots.
function edFill() {
  const out = [];
  for (let y = 0; y < MAP.h; y++) for (let x = 0; x < MAP.w; x++) { if ('#'.includes(MAP.at(x, y)) || edGlass(x, y)) continue; const p = MAP.toWorld(x, y), f = Math.hypot(p.x, p.z), n = [p.x / f, p.z / f]; if (f + 1.5 * (Math.abs(n[0]) + Math.abs(n[1])) < EDEN.R + 0.05) continue;
    const b = { minx: p.x - 1.5, maxx: p.x + 1.5, minz: p.z - 1.5, maxz: p.z + 1.5, miny: p.y, maxy: 7, kind: 'W', glass: true, cx: x, cy: y, cut: [[-n[0], 0, -n[1], -EDEN.R]] }; b.poly = astClip(b); if (b.poly.length > 2) out.push(b); }
  // The trunk: four quarters between the doorways, each in slices, and a lintel over every doorway.
  for (let i = 0; i < 20; i++) { const at = (r, k) => [Math.cos(k * Math.PI / 10) * r, Math.sin(k * Math.PI / 10) * r]; out.push(edPiece([at(5.4, i), at(7, i), at(7, i + 1), at(5.4, i + 1)], 5.8, EDEN.tall, { trunk: true, over: true, cx: 18, cy: 21 })); }   // higher up the trunk is slimmer (told to stand in the south doorway, an open cell: the baked light takes a whole cell as solid up to its block's top, and the bark up here would lie in the dark)
  const D = EDEN.door, A = r => Math.asin(D / r), N = 6;
  for (const [sx, sz] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) for (let i = 0; i < N; i++) { const at = (r, k) => { const a = lerp(A(r), Math.PI / 2 - A(r), k / N); return [sx * Math.cos(a) * r, sz * Math.sin(a) * r]; }; out.push(edPiece([at(EDEN.in, i), at(EDEN.out, i), at(EDEN.out, i + 1), at(EDEN.in, i + 1)], 0, 5.8, { trunk: true })); }
  for (const [a, c] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const q = (u, r) => [a * r + c * u, c * r + a * u], i = Math.sqrt(EDEN.in ** 2 - D * D), o = Math.sqrt(EDEN.out ** 2 - D * D); out.push(edPiece([q(-D, i), q(D, i), q(D, o), q(0, EDEN.out), q(-D, o)], EDEN.arch, 5.8, { trunk: true, over: true })); }
  for (const P of edRoots()) for (let i = 0; i < P.length - 1; i++) { const [a, b] = [P[i], P[i + 1]], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = [-(b[1] - a[1]) / l, (b[0] - a[0]) / l], h = (a[3] + b[3]) / 2, quad = k => [[a[0] + n[0] * a[2] * k, a[1] + n[1] * a[2] * k], [b[0] + n[0] * b[2] * k, b[1] + n[1] * b[2] * k], [b[0] - n[0] * b[2] * k, b[1] - n[1] * b[2] * k], [a[0] - n[0] * a[2] * k, a[1] - n[1] * a[2] * k]]; out.push(edPiece(quad(0.98), 0, h * 0.62, { root: true }), edPiece(quad(0.72), h * 0.62, h * 0.95, { root: true })); }
  // A tall rock between the two trees at each end of the terrace: who stepped off there fell into a gap that only a jump gets you out of (a bot stood in it for 7 minutes). As high as cover on the terrace: on a low one they got wedged between the trunks.
  for (const s of [-1, 1]) out.push({ minx: -50.2, maxx: -48.95, minz: Math.min(s * 10.55, s * 12.1), maxz: Math.max(s * 10.55, s * 12.1), miny: 0, maxy: 3.1, kind: 'R', wedge: s, cx: 1, cy: 18 + s * 4 });
  return out;
}
MAP_FILES.eden = {
  name: 'Eden', title: 'EDEN · SEED ARK IN ORBIT',
  round: EDEN.R,   // the minimap's edge
  blurb: 'A forest that glows in the dark under one great dome of glass: along the curve of the glass, through a hollow maple, or down among the roots.',
  theme: 'eden', ceiling: Infinity, indoor: false, laneX: 30, lopsided: true, roofH: { 1: 4.3, 2: 6.2 },
  start: { gx: [18.5, 17.1, 19.9, 21.3], gy: 34.3, back: [[17.8, 35.4], [19.2, 35.4]] }, pen: [[8, 33, 29, 33]],
  enemy: { crane: [[22.5, 4.9, 4.5], [20.8, 4.6, 3.2]], start: { gx: [18.5, 19.9, 16.7, 15.4], gy: 2.7, back: [[19.2, 1.6], [17.8, 1.6]] }, pen: [[8, 4, 29, 4]] },
  crane: [[22.6, 32.2, 4.6], [20.6, 32.4, 3.2]], orbit: [92, 44],
  // The menu's walk: from Vanguard's start along the glass, over the terrace, back in the north, through the maple and out through the root tunnels.
  tour: [[17.7, 33.5], [14.5, 33.7], [11.5, 32.9], [9.5, 30.9], [7.9, 28.7], [6.5, 26.5], [5.3, 24.5], [5.9, 22.5], [5.9, 20.5], [5.7, 18.5], [5.9, 16.5], [5.9, 14.5], [5.3, 12.5], [6.1, 10.5], [7.5, 8.5], [9.5, 6.5], [11.5, 4.7], [14.5, 3.9], [16.5, 5.5], [16.5, 7.9], [17.1, 10.1], [17.5, 12.5], [18.5, 14.5], [18.5, 16.1], [17.5, 17.5], [17.3, 18.5], [17.5, 19.5], [18.5, 20.9], [18.6, 22.3], [20.2, 23.4], [22.6, 23.7], [24.6, 24.4], [26.4, 23.4], [27.2, 22.5], [28.5, 21.6], [28.2, 20.2], [28.9, 19.2], [30.5, 18.5], [33.2, 18.6], [33.8, 19.8], [33.4, 21.2], [32.4, 22.8], [32.1, 24.4], [32.3, 25.8], [31.5, 27.5], [31.6, 28.6], [30.8, 29.7], [29.4, 30.5], [28.4, 31.8], [26.4, 32.5], [24.1, 33.2], [20.9, 33.8]],
  breach: { core: [14, 4], home: [14, 32], from: [18, 18], gates: 3 }, demo: [[4, 13], [31, 13], [13, 18]], dom: [{ name: 'A', r: [6, 26, 8, 30] }, { name: 'B', r: [16, 16, 20, 20] }, { name: 'C', r: [25, 8, 27, 12] }],
  hills: [{ name: 'Great Maple', r: [16, 16, 20, 20] }, { name: 'Glass Terrace', r: [1, 15, 4, 21] }, { name: 'Root Hall', r: [26, 16, 31, 20] }, { name: 'North Glade', r: [11, 10, 16, 13] }, { name: 'South Hollow', r: [25, 24, 29, 27] }],
  shape(b, { x, y, p, next, open, cutCorners }) {
    if (this.done !== BLOCKS[0]) { this.done = BLOCKS[0]; BLOCKS.push(...edFill()); }
    const k = b.kind, f = Math.hypot(p.x, p.z), n = [p.x / f, p.z / f]; if (k === 'R' || (k === 'W' && b.glass)) return true;
    const shrink = (h = 0.05) => { b.minx = p.x - h; b.maxx = p.x + h; b.minz = p.z - h; b.maxz = p.z + h; b.hidden = b.pod = true; return true; };
    if (k === '#' && edGlass(x, y)) { b.kind = 'W'; b.glass = true; b.maxy = 7; if (f - 1.5 * (Math.abs(n[0]) + Math.abs(n[1])) < EDEN.R) { b.cut = [[-n[0], 0, -n[1], -EDEN.R]]; b.poly = astClip(b); } return true; }
    if (k === '#' && edRing(x, y)) { b.maxy = b.miny + 1; const g = clamp(f, EDEN.in + 0.5, EDEN.out - 0.5) / f; p.x *= g; p.z *= g; return shrink(); }   // the slices of the trunk stand here instead
    if ((k === 'm' || k === 'c') && edRoots().some(P => P.some(q => Math.hypot(q[0] - p.x, q[1] - p.z) < 1.2))) { b.maxy = b.miny + 0.4; return shrink(); }
    if (k === 'H') { const r = edTrunk(x, y), N = 14; b.r = r; b.minx = p.x - r; b.maxx = p.x + r; b.minz = p.z - r; b.maxz = p.z + r; b.slim = r * 0.86; b.poly = Array.from({ length: N }, (_, i) => [p.x + r / Math.cos(Math.PI / N) * Math.cos(i / N * 2 * Math.PI), p.z + r / Math.cos(Math.PI / N) * Math.sin(i / N * 2 * Math.PI)]);
      b.cut = Array.from({ length: N }, (_, i) => { const a = (i + 0.5) / N * 2 * Math.PI, c = Math.cos(a), s = Math.sin(a); return [c, 0, s, c * p.x + s * p.z + r]; }); return true; }
    if (k === 'm') { b.pod = b.sloped = true; b.look = edTall(x, y); cutCorners(b, b.look === 'stump' ? [1.2, 8] : b.look === 'rock' ? [0.75, 3] : [0.35, 2], () => true); if (b.look === 'rock') { const S = Math.SQRT1_2, e = 0.42; b.cut.push(...[[1, 0, b.maxx], [-1, 0, -b.minx], [0, 1, b.maxz], [0, -1, -b.minz]].map(([a, c, d]) => [a * S, S, c * S, (d + b.maxy - e) * S])); } else b.sloped = false; return true; }
    if (k === 'c') { b.pod = true; b.look = edLow(x, y); if (b.look === 'planter') { cutCorners(b, [0.4, 8], () => true); return true; }
      const R = 0.825, h = b.maxy - R; b.sloped = true; b.log = [h, R]; b.cut = [1, -1].flatMap(s => [22, 45, 68].map(a => { const c = Math.cos(a / 57.2958), q = Math.sin(a / 57.2958); return [0, q, s * c, q * h + s * c * p.z + R]; })); return true; }
    if (k !== '#') return false;
    cutCorners(b, [1.3, 8], (sx, sz) => open(x + sx, y) && open(x, y + sz) && !edGlass(x + sx, y) && !edGlass(x, y + sz) && open(x + sx, y + sz));
    if (f + 1.5 * (Math.abs(n[0]) + Math.abs(n[1])) > EDEN.R - 0.3) { b.cut = [...(b.cut || []), [n[0], 0, n[1], EDEN.R - 0.3]]; b.poly = astClip(b); }
    return true;
  },
  rows: [
    '#####################################',
    '##############....b....##############',
    '###########...b.b.b.b.....###########',
    '##########......c....c.....##########',
    '########.....#...m.....#.....########',
    '#######...c.##H...#...H##..c..#######',
    '######.....###....#....###.....######',
    '#####..H...###.c.....c.###..##..#####',
    '####.....c..###..H.m..###...###..####',
    '####..c...###........c.##m..###.c####',
    '###......####...m......##...###...###',
    '##..m..c.###......m.......c..##...m##',
    '##.............c.....H............c##',
    '##m...H......c.........c...##.....###',
    '#HH....m.##...m.......m.##...##....##',
    '#......c.##....m.#.#.m..##.c.###..m##',
    '#.c......##.....##.##...##...###...##',
    '#.....m..##....##...##..##......m..##',
    '#........##.......c.....##.m.......##',
    '#.....m..##....##...##..##......m..##',
    '#.c......##.....##.##...##...###...##',
    '#......c.##....m.#.#.m..##.c.###..m##',
    '#HH....m.##...m.......m.##...##....##',
    '##m...H......c.........c...##.....###',
    '##.............c.....H............c##',
    '##..m..c.###......m.......c..##...m##',
    '###......####...m......##...###...###',
    '####..c...###........c.##m..###.c####',
    '####.....c..###..H.m..###...###..####',
    '#####..H...###.c.....c.###..##..#####',
    '######.....###....#....###.....######',
    '#######...c.##H...#...H##..c..#######',
    '########.....#...m.....#.....########',
    '##########......c....c.....##########',
    '###########...a.a.a.a.....###########',
    '##############....a....##############',
    '#####################################',
  ],
  floor: [
    '.....................................',
    '.....................................',
    '.....................................',
    '.....................................',
    '.....................................',
    '.....................................',
    '.....................................',
    '.....................................',
    '.....................................',
    '.....................................',
    '.....................................',
    '.....................................',
    '.....................................',
    '.....................................',
    '...vv................................',
    '11111................................',
    '11111................................',
    '11111................................',
    '11111<...............................',
    '11111................................',
    '11111................................',
    '11111................................',
    '...^^................................',
    '.....................................',
    '.....................................',
    '.....................................',
    '.....................................',
    '.....................................',
    '.....................................',
    '.....................................',
    '.....................................',
    '.....................................',
    '.....................................',
    '.....................................',
    '.....................................',
    '.....................................',
    '.....................................',
  ],
  roof: [
    '.....................................',
    '.....................................',
    '.....................................',
    '.....................................',
    '.....................................',
    '.....................................',
    '........................11111111.....',
    '........................111111111....',
    '........................1111111111...',
    '........................1111111111...',
    '........................11111111..1..',
    '.........................1111111..1..',
    '.........................1..11111111.',
    '.........................11111111111.',
    '........................111111111111.',
    '........................1122222222211',
    '........................1122222222211',
    '........................1122222222211',
    '........................1122222222211',
    '........................1122222222211',
    '........................1122222222211',
    '........................1122222222211',
    '........................111111111111.',
    '.........................11111111111.',
    '.........................1..11111111.',
    '.........................1111111..1..',
    '........................11111111..1..',
    '........................1111111111...',
    '........................1111111111...',
    '........................111111111....',
    '........................11111111.....',
    '.....................................',
    '.....................................',
    '.....................................',
    '.....................................',
    '.....................................',
    '.....................................',
  ],
};
