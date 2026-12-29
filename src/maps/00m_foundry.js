// =====================================================================  Foundry: the white factory where the soldiers are built
// The one map that is not the same after a half turn: raw metal comes in at the north-east, finished soldiers leave in the south, and every room is another step.
// The Cradle (the round hall round the ring machine, 1.25 m down, 15 m high, a gallery at +2.5 m on its west side only) lies west of the middle; Mind Vault, Paint Shop,
// Showroom and the open Test Yard lie around it. Nothing here kills by falling. Looks: 02u_foundry.js.
//   floor a: the Cradle, 1: vault, stage and yard deck, 2: gallery · roof 5: the Cradle, none: the yard
// The Cradle's middle (world) and its circles: the hall's wall, the ring machine outside and inside (m).
const FD_R = { hall: 23, out: 10.5, core: 5.2, x: 16, y: 19 }, FD_AT = () => [(FD_R.x - MAP.w / 2 + 0.5) * CELL, (FD_R.y - MAP.h / 2 + 0.5) * CELL];
const fdHall = (x, y) => MAP_DEF.floor[y]?.[x] === 'a';
// The pieces behind the circles: in the hall's outer cells (not in front of a way out) and in the four corners of the core.
function fdFill() {
  const out = [], [ox, oz] = FD_AT(), solid = (x, y) => '#H'.includes(MAP.at(x, y));
  for (let y = 0; y < MAP.h; y++) for (let x = 0; x < MAP.w; x++) { if (!fdHall(x, y) || solid(x, y)) continue;
    const p = MAP.toWorld(x, y), dx = p.x - ox, dz = p.z - oz, far = Math.hypot(dx, dz), core = far > 3.5 && far < 5; if (!core && far < 15) continue;
    if (core && [[Math.sign(dx), 0], [0, Math.sign(dz)]].some(([a, c]) => !solid(x + a, y + c))) continue;   // right behind a gate: filled, it left 30 cm to squeeze through, and bots got caught there
    const n = [dx / far, dz / far], R = core ? FD_R.core : FD_R.hall, sx = Math.sign(Math.round(n[0] * 1.6)), sz = Math.sign(Math.round(n[1] * 1.6));
    if (far + 1.5 * (Math.abs(n[0]) + Math.abs(n[1])) < R + 0.12) continue;
    if ([[sx, 0], [0, sz]].some(([a, c]) => (a || c) && !solid(x + a, y + c) && Math.hypot(x + a - FD_R.x, y + c - FD_R.y) > Math.hypot(x - FD_R.x, y - FD_R.y) && !fdHall(x + a, y + c))) continue;
    const b = { minx: p.x - 1.5, maxx: p.x + 1.5, minz: p.z - 1.5, maxz: p.z + 1.5, miny: p.y, maxy: core ? p.y + HEIGHTS.H : 15, kind: 'R', cx: x, cy: y, core, ring: core, round: !core, cut: [[-n[0], 0, -n[1], -(n[0] * ox + n[1] * oz) - R]] };
    b.poly = astClip(b); if (b.poly.length < 3) continue; const X = b.poly.map(q => q[0]), Z = b.poly.map(q => q[1]); [b.minx, b.maxx, b.minz, b.maxz] = [Math.min(...X), Math.max(...X), Math.min(...Z), Math.max(...Z)]; out.push(b); }
  return out;
}
MAP_FILES.foundry = {
  name: 'Foundry', title: 'FOUNDRY · WHERE SOLDIERS ARE MADE',
  blurb: 'The spotless white factory where soldiers are built: a great round hall, and a different step of the work in every room around it.',
  theme: 'foundry', ceiling: Infinity, indoor: false, laneX: 26, lopsided: true, roofH: { 1: 5.5, 2: 5.5, 3: 7, 5: 15 },
  start: { gx: [5, 3.7, 6.3, 7.5], gy: 38.6, back: [[4.3, 39.7], [5.7, 39.7]] }, pen: [[1, 37, 9, 37], [9, 37, 9, 41]],
  // Syndicate's pen, in its own place (other maps turn Vanguard's round).
  enemy: { crane: [[37, 8.2, 5], [33.6, 6.2, 3.4]], start: { gx: [32.6, 33.9, 31.3, 30.1], gy: 2.6, back: [[33.3, 1.5], [31.9, 1.5]] }, pen: [[29, 5, 39, 5], [29, 1, 29, 5]] },
  crane: [[12.5, 30.6, 5.8], [8.6, 35.2, 3.6]], orbit: [84, 46],
  // The menu's walk (Eliot): off the gallery into the Cradle, round the ring, out through the Test Yard, Dispatch, the Showroom, Loading and the Paint Shop.
  tour: [[9.3, 18.6], [10.3, 19.6], [12, 21.4], [12.8, 23], [14.8, 23.6], [17.5, 24.2], [20.4, 24.7], [21.8, 23.5], [21.3, 21.6], [20.7, 19], [21.2, 16.4], [23, 15], [25.4, 15.2], [27.6, 17.2], [30.6, 19.6], [33.4, 20], [34.6, 22.5], [34.7, 26], [34.5, 29], [34.5, 31.2], [33.4, 34.1], [30, 34.6], [27.4, 34.4],
    [25, 33.8], [22, 33.5], [20, 35.2], [18.6, 37.4], [15, 37.6], [10.5, 37.7], [8.4, 35.6], [8.8, 32.4], [7.8, 29.9], [5, 29.5], [3.6, 28], [3.9, 25.6], [4.8, 23], [4.6, 20], [4.8, 17.4], [6.6, 16.5], [8.6, 16.9]],
  breach: { core: [29, 5], home: [7, 34], from: [16, 19], gates: 3 }, demo: [[18, 14], [34, 22], [17, 19]], dom: [{ name: 'A', r: [10, 33, 13, 36] }, { name: 'B', r: [15, 17, 17, 21] }, { name: 'C', r: [24, 3, 27, 6] }],
  hills: [{ name: 'The Cradle', r: [13, 16, 19, 22] }, { name: 'Test Yard', r: [34, 17, 38, 22] }, { name: 'Paint Shop', r: [1, 15, 4, 21] }, { name: 'Showroom', r: [21, 33, 25, 37] }, { name: 'Mind Vault', r: [5, 3, 10, 7] }],
  // The Cradle is truly round: its wall and the ring machine are cut along circles, and what the grid leaves open behind the circle is filled up (kind 'R', solid like any wall).
  shape(b, { x, y, p, next, alone, open, cutCorners }) {
    if (this.done !== BLOCKS[0]) { this.done = BLOCKS[0]; BLOCKS.push(...fdFill()); }
    if (b.kind === 'R') return true;
    const k = b.kind, [ox, oz] = FD_AT(), dx = p.x - ox, dz = p.z - oz, far = Math.hypot(dx, dz), n = [dx / far, dz / far], along = n[0] * ox + n[1] * oz, half = 1.5 * (Math.abs(n[0]) + Math.abs(n[1]));
    if (k === 'H' && far < 12) { b.ring = true; b.maxy = b.miny + HEIGHTS.H; b.cut = [-0.17, -0.085, 0, 0.085, 0.17].map(t => { const c = Math.cos(t), s = Math.sin(t), u = [n[0] * c - n[1] * s, n[0] * s + n[1] * c]; return [u[0], 0, u[1], u[0] * ox + u[1] * oz + FD_R.out]; }); b.cut.push([-n[0], 0, -n[1], -along - FD_R.core]); b.poly = astClip(b); b.slim = clamp(Math.min(...b.cut.map(q => (q[3] - q[0] * p.x - q[2] * p.z) / (Math.abs(q[0]) + Math.abs(q[2])))), 0.15, 1.5); return true; }
    if (k === '#' && fdHall(x, y) && far - half < FD_R.hall) { b.cut = [[-n[0], 0, -n[1], -along - FD_R.hall]]; b.poly = astClip(b); b.round = true; b.slim = clamp((b.cut[0][3] + n[0] * p.x + n[1] * p.z) / (Math.abs(n[0]) + Math.abs(n[1])), 0.15, 1.5); return true; }
    if (k === 'H') { cutCorners(b, [1.5, 8], () => true); return true; }
    if (k === 'm') { cutCorners(b, alone && (x * 7 + y * 3) % 5 < 3 ? [1.2, 8] : [0.5, 6], (sx, sz) => !next(sx, 0) && !next(0, sz)); b.pod = true; return true; }
    if (k === 'c') { cutCorners(b, [0.6, 6], (sx, sz) => !next(sx, 0) && !next(0, sz)); b.pod = true; return true; }
    if (k === 'P') { cutCorners(b, [1, 7], (sx, sz) => !next(sx, 0) && !next(0, sz)); return true; }
    if (k !== '#') return false;
    const fl = (a, c) => (a < 0 || c < 0 || a >= MAP.w || c >= MAP.h ? '' : this.floor[c][a]), same = (a, c) => open(a, c) && fl(a, c) === fl(x, y), free = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([a, c]) => open(x + a, y + c)).length;
    cutCorners(b, free >= 3 ? [1.4, 8] : [0.8, 6], (sx, sz) => same(x + sx, y) && same(x, y + sz) && same(x + sx, y + sz)); return true;
  },
  rows: [
    '########################################',
    '#......#.m...#.#.c.....#.......b.b.b...#',
    '#...#..#...............#.c....b.b.b....#',
    '#...#.....#.c......m.......PP..........#',
    '#.........#....#...........PP..........#',
    '#.c....#.....#.#.......#..c............#',
    '#...#........#.#.cc..m.#.H.....H.m..m..#',
    '#...#.....#................c.m....c...c#',
    '#......#...............#...............#',
    '#.....m#.c...#.#.....c.###..#####...####',
    '###..############..######....H#........#',
    '#....c..#########..######.....#c.....m.#',
    '#.......######.c...######..m...........#',
    '#....m..####c....PP..####........PP...c#',
    '#.m.....###...H.....P.........#........#',
    '#.......##..................c.c........#',
    '#...........m.HHH.H....##.....c....c...#',
    '#..c......c..HHHH.HH.m..#.m...#.m......#',
    '#.......#....HH.........#....c#.....c..#',
    '#...c.c.#c...HH...HH..H.#..............#',
    '#.c.....#....HH...HH.c..#c.............#',
    '#.........c..HH.HHHH....#.....#.c.m..c.#',
    '#.............H.HHH....##...m.c........#',
    '#.......##..........P.........c........#',
    '#..m....###..m.c..............#...c....#',
    '#.....m.###......PP..####..c..#.PP.....#',
    '#.c.....###..#.....######H.............#',
    '#.......###..####..######.....#.....m..#',
    '###..######..####..#######..###c.......#',
    '#..............#..............#...c....#',
    '#.........m....#.....c...c....#........#',
    '#c....PP.....c.#...m........m.####..####',
    '#.....PP......................#........#',
    '#..m.....c...........c........#.c....m.#',
    '#............m.#.c..........c..........#',
    '#...c...c......#.......P..........PP...#',
    '#..........PP..#..m...........#...PP..c#',
    '#........................c....#.m......#',
    '#...........................m.#........#',
    '#.a.a.a....m...#....c.....c......c...m.#',
    '#a.a.a.........#..............#........#',
    '########################################',
  ],
  floor: [
    '........................................',
    '.11111111111111.........................',
    '.11111111111111<........................',
    '.11111111111111<........................',
    '.11111111111111.........................',
    '.11111111111111.........................',
    '.11111111111111.........................',
    '.11111111111111<........................',
    '.11111111111111<........................',
    '.11111111111111.........................',
    '...^^...................................',
    '.............aaaavva....................',
    '...........aaaaaaaaaaa..................',
    '..........aaaaaaaaaaaaaa................',
    '.........2aaaaaaaaaaaaa<................',
    '........222aaaaaaaaaaaa<............vv..',
    '.....>>2222aaaaaaaaaaaaaa...........vv..',
    '.....>>2222aaaaaaaaaaaaaa...........111.',
    '.......2222aaaaaaaaaaaaaa...........111.',
    '.......2222aaaaaaaaaaaaaa...........111.',
    '.......2222aaaaaaaaaaaaaa...........111.',
    '.....>>2222aaaaaaaaaaaaaa...........111.',
    '.....>>2222aaaaaaaaaaaaaa...........111.',
    '........222aaaaaaaaaaaa<.............^^.',
    '.........2aaaaaaaaaaaaa<.............^^.',
    '..........aaaaaaaaaaaaaa................',
    '..........a^^aaaaaaaaa..................',
    '.............aaaa^^a....................',
    '........................................',
    '........................................',
    '........................................',
    '........................................',
    '......................vvv...............',
    '.....................11111..............',
    '....................>11111<.............',
    '....................>11111<.............',
    '....................>11111<.............',
    '.....................11111..............',
    '......................^^^...............',
    '........................................',
    '........................................',
    '........................................',
  ],
  // '5' only over the hall and the walls that reach into it: solid cells behind them with the hall's 15 m stood out of the round roof (Eliot, 2026-12-26).
  roof: [
    '1111111111111112222222233333333333333333',
    '1111111111111112222222233333333333333333',
    '1111111111111112222222233333333333333333',
    '1111111111111112222222233333333333333333',
    '1111111111111112222222233333333333333333',
    '1111111111111112222222233333333333333333',
    '1111111111111112222222233333333333333333',
    '1111111111111112222222233333333333333333',
    '1111111111111112222222233333333333333333',
    '1111111111111111222222232222222333333333',
    '3333333331111555522522222222222.........',
    '333333333.155555522555222222222.........',
    '3333333333555555555555522222222.........',
    '3333333335555555555555552222222.........',
    '3333333355555555555555522222222.........',
    '3333333355555555555555522222222.........',
    '3333333335555555555555555222222.........',
    '3333333335555555555555555222222.........',
    '3333333355555555555555555222222.........',
    '3333333355555555555555555222222.........',
    '3333333355555555555555555222222.........',
    '3333333335555555555555555222222.........',
    '3333333335555555555555555222222.........',
    '3333333355555555555555522222222.........',
    '3333333355555555555555522222222.........',
    '3333333335555555555555552222222.........',
    '3333333333522555555555522222222.........',
    '333333333.2225555225553.2222222.........',
    '3333333333322555522533333333333.........',
    '3333333333333333333333333333333.........',
    '3333333333333333333333333333333.........',
    '3333333333333333333333333333332222222222',
    '3333333333333333333333333333332222222222',
    '3333333333333333333333333333332222222222',
    '3333333333333333333333333333332222222222',
    '3333333333333333333333333333332222222222',
    '3333333333333333333333333333332222222222',
    '3333333333333333333333333333332222222222',
    '3333333333333333333333333333332222222222',
    '3333333333333333333333333333332222222222',
    '3333333333333333333333333333332222222222',
    '3333333333333333333333333333332222222222',
  ],
};
