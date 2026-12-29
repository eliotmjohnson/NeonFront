// =====================================================================  Asteroid: a mine cut into a rock near Zenith
// A stepped open pit with a drill rig in the middle; round it winding tunnels, halls and caverns in the rock; two landing pads out in the open.
// (Format: MAPS in 01_core.js. Looks: 02u_asteroid.js.) The same after half a turn; the two halves are dressed differently.
// What each part of the mine is, for its shapes and looks. Cells [x1, y1, x2, y2] in the northern half; the southern half is the same after half a turn, under its other name.
const AST_ZONES = [['cavern', 1, 1, 10, 9, 'refinery'], ['vault', 11, 1, 18, 7, 'pumps'], ['deck', 13, 8, 22, 9, 'deck'], ['pad', 19, 2, 32, 9, 'pad'], ['depot', 27, 14, 34, 18, 'sorting'], ['sorting', 1, 15, 8, 18, 'depot'], ['pit', 9, 13, 24, 18, 'pit'], ['rim', 8, 10, 23, 12, 'rim']];
function astZone(x, y) { const s = y > 18; if (s) { x = 35 - x; y = 37 - y; } const z = AST_ZONES.find(q => x >= q[1] && x <= q[3] && y >= q[2] && y <= q[4]); return z ? z[s ? 5 : 0] : 'tunnel'; }
// A number 0..1 for a place, the same for the place opposite it (after half a turn).
function astRnd(a, b, k = 0, W = 35, H = 37) { if (b * 100 + a > (H - b) * 100 + W - a) { a = W - a; b = H - b; } const s = Math.sin(a * 127.1 + b * 311.7 + k * 74.7) * 43758.5453; return s - Math.floor(s); }
const AST_CARTS = ['15,17', '30,15', '5,19'];   // low cover that is an ore cart (and the ones opposite)
// What a piece of cover is: tank (round; crystals in the cavern), bench (bevelled; crystal rock in the cavern), boulder, cart, crate.
function astCover(x, y) { const s = y > 18, X = s ? 35 - x : x, Y = s ? 37 - y : y, k = MAP.at(x, y), z = astZone(X, Y); if (AST_CARTS.includes(X + ',' + Y)) return 'cart'; if (z === 'cavern') return k === 'm' ? 'tank' : 'bench'; if (z === 'pit' || z === 'tunnel' || (z === 'rim' && k === 'm')) return 'boulder'; return 'crate'; }
const astRig = (x, y) => x > 16 && x < 19 && y > 17 && y < 20;   // the drill rig; any other H is a stack of rock
// Where two walls touch only at a corner, the worn rock showed a gap like a doorway that nobody could pass (Eliot, 2026-12-24): solid rock fills the corner, 0.9 m to each side.
const AST_PLUG = 0.9;
function astPlugs() {
  const out = [], W = MAP.w, H = MAP.h, S = Math.SQRT1_2, L = AST_PLUG, rock = (x, y) => MAP.at(x, y) === '#' || (MAP.at(x, y) === 'H' && !astRig(x, y));
  for (let y = 1; y < H; y++) for (let x = 1; x < W; x++) for (const [a, b, c, d] of [[[x - 1, y - 1], [x, y], [x, y - 1], [x - 1, y]], [[x, y - 1], [x - 1, y], [x - 1, y - 1], [x, y]]]) {
    if (!rock(...a) || !rock(...b) || rock(...c) || rock(...d) || !MAP.hasFloor(...c) || !MAP.hasFloor(...d)) continue;
    const X = (x - W / 2) * CELL, Z = (y - H / 2) * CELL, top = q => BLOCK_AT.get(q[1] * W + q[0]).maxy, low = q => MAP.toWorld(...q).y;
    out.push({ minx: X - L, maxx: X + L, minz: Z - L, maxz: Z + L, miny: Math.min(low(c), low(d)), maxy: Math.min(top(a), top(b)), kind: 'R', cx: a[0], cy: a[1], at: [X, Z], cut: [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([i, j]) => [i * S, 0, j * S, (i * X + j * Z + L) * S]), poly: [[X + L, Z], [X, Z + L], [X - L, Z], [X, Z - L]] });
  }
  return out;
}
// A block's outline after its upright cuts.
function astClip(b) {
  let P = [[b.maxx, b.maxz], [b.minx, b.maxz], [b.minx, b.minz], [b.maxx, b.minz]];
  for (const q of b.cut) if (!q[1]) { const f = v => q[0] * v[0] + q[2] * v[1] - q[3], out = []; P.forEach((u, i) => { const v = P[(i + 1) % P.length], a = f(u), c = f(v); if (a <= 1e-9) out.push(u); if ((a < -1e-9 && c > 1e-9) || (a > 1e-9 && c < -1e-9)) { const t = a / (a - c); out.push([u[0] + (v[0] - u[0]) * t, u[1] + (v[1] - u[1]) * t]); } }); P = out; }
  return P.filter((p, i) => { const q = P[(i + 1) % P.length]; return Math.hypot(p[0] - q[0], p[1] - q[1]) > 1e-4; });
}
MAP_FILES.asteroid = {
  name: 'Asteroid', title: 'ASTEROID · MINING OUTPOST NEAR ZENITH', theme: 'asteroid',
  blurb: 'A mine cut into an asteroid: an open pit in the middle, winding tunnels and halls in the rock, landing pads under the stars.',
  ceiling: Infinity, indoor: false, space: true, laneX: 28, voidR: 1, pierce: true, shadow: 82, orbit: [66, 40],
  start: { gx: [5.6, 4.2, 7, 8.3], gy: 34.5, back: [[4.9, 35.4], [7.7, 35.4]] }, pen: [[3, 33, 9, 33], [9, 33, 9, 36]],
  banners: { y: 6, w: 8, h: 2, xs: [-30, 30] },
  roofH: { 1: 4.2, 2: 5.2 },
  breach: { core: [27, 5], from: [19.5, 18.5], gates: 3 }, demo: [[16, 13], [29, 21], [20, 19]], dom: [{ name: 'A', r: [9, 28, 12, 31] }, { name: 'B', r: [16, 17, 19, 20] }, { name: 'C', r: [23, 6, 26, 9] }],
  hills: [{ name: 'Drill Pit', r: [14, 16, 21, 21] }, { name: 'Crystal Cavern', r: [1, 2, 8, 8] }, { name: 'Rail Depot', r: [27, 15, 32, 21] }, { name: 'Refinery', r: [27, 29, 34, 35] }, { name: 'Ore Sorting', r: [3, 16, 8, 22] }],
  // Walls of rock: every stretch of wall leans in or out a little (never past its cell), corners are broken off, boulders have eight rough sides.
  shape(b, { x, y, p, cutCorners }) {
    if (this.done !== BLOCKS[0]) { this.done = BLOCKS[0]; this.plugs = astPlugs(); BLOCKS.push(...this.plugs); }
    if (b.kind === 'R') return true;
    const k = b.kind, W = MAP.w, H = MAP.h, fl = (a, c) => (a < 0 || c < 0 || a >= W || c >= H ? '' : this.floor[c][a]), solid = (a, c) => '#HP'.includes(MAP.at(a, c)), side = y * W + x < (H - 1 - y) * W + W - 1 - x ? 1 : -1, R = i => astRnd(x, y, i);
    if (k === 'm' || k === 'c') {
      const c = astCover(x, y), S = Math.SQRT1_2; b.cover = c; if (c === 'crate') return true; b.pod = true;
      if (c === 'tank') b.cut = Array.from({ length: 16 }, (_, i) => { const a = (i + 0.5) / 16 * Math.PI * 2, nx = Math.cos(a), nz = Math.sin(a); return [nx, 0, nz, nx * p.x + nz * p.z + 1.2 * Math.cos(Math.PI / 16)]; }), b.tank = true;
      else if (c === 'bench') { b.sloped = true; b.cut = [[1, 0, b.maxx], [-1, 0, -b.minx], [0, 1, b.maxz], [0, -1, -b.minz]].map(([nx, nz, d]) => [nx * S, S, nz * S, (d + b.maxy - 0.32) * S]); }
      else if (c === 'boulder') {
        const hx = (b.maxx - b.minx) / 2, hz = (b.maxz - b.minz) / 2; b.cut = [];
        for (let i = 0; i < 8; i++) { const a = (i + 0.5 + (R(i) - 0.5) * 0.5) * Math.PI / 4, nx = Math.cos(a), nz = Math.sin(a), d = (Math.abs(nx) * hx + Math.abs(nz) * hz) * (k === 'm' ? 0.8 + 0.09 * R(i + 9) : 0.79 + 0.12 * R(i + 9)); b.cut.push([nx * side, 0, nz * side, (nx * p.x + nz * p.z) * side + d]); }
        for (let i = 0; i < 4; i++) { const a = (i + R(i + 20)) * Math.PI / 2, nx = Math.cos(a) * 0.5 * side, nz = Math.sin(a) * 0.5 * side, ny = 0.866; b.cut.push([nx, ny, nz, nx * p.x + nz * p.z + ny * b.maxy + (Math.abs(nx) * hx + Math.abs(nz) * hz) * (0.3 + 0.35 * R(i + 30))]); }
        b.poly = astClip(b);
      }
      return true;
    }
    if (k === 'P') return cutCorners(b, [0.9, 1], (sx, sz) => !solid(x + sx, y) && !solid(x, y + sz)), true;
    if (k !== '#' && k !== 'H') return false;
    if (k === 'H' && astRig(x, y)) return cutCorners(b, [0.9, 1], (sx, sz) => !solid(x + sx, y) && !solid(x, y + sz)), true;
    const own = fl(x, y), same = (a, c) => !solid(a, c) && MAP.at(a, c) !== '~' && fl(a, c) === own, amp = ['depot', 'sorting', 'refinery', 'pumps'];
    cutCorners(b, [0.85 + 0.75 * R(3), 2], (sx, sz) => same(x + sx, y) && same(x, y + sz) && same(x + sx, y + sz));
    // How far the wall stands back at a grid corner (gx, gy), seen from the side it faces; nothing where the floor changes or walls meet.
    const back = (gx, gy, dx, dy) => { const at = dx ? [[gx - (dx > 0), gy - 1], [gx - (dx > 0), gy]] : [[gx - 1, gy - (dy > 0)], [gx, gy - (dy > 0)]];
      if (at.some(([a, c]) => MAP.at(a + dx, c + dy) === 'm')) return 0;   // tall cover in front: a wall standing back would leave a gap that looks like a way through
      for (const [a, c] of at) if (!same(a + dx, c + dy) || (solid(a, c) && fl(a, c) !== own)) return 0;
      return astRnd(gx, gy, Math.abs(dx) + 5 + ((gy * 2 === H ? gx * 2 > W : gy * 2 > H) ? 1 : -1) * (dx + dy) * 2, W, H) * (at.some(([a, c]) => amp.includes(astZone(a + dx, c + dy)) || amp.includes(astZone(35 - a - dx, 37 - c - dy))) ? 0.4 : 0.75); };
    const cut = [];
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      if (solid(x + dx, y + dy) || !MAP.hasFloor(x + dx, y + dy)) continue;
      const A = [x + (dx > 0), y + (dy > 0)], B = [A[0] + Math.abs(dy), A[1] + Math.abs(dx)], a = back(...A, dx, dy), c = back(...B, dx, dy); if (a + c < 0.02) continue;
      const m = (a + c) / 2 * (0.15 + 0.7 * R(dx ? 11 : 12)), Q = (g, o, t = 0) => [(g[0] - W / 2) * CELL - dx * o + Math.abs(dy) * t, (g[1] - H / 2) * CELL - dy * o + Math.abs(dx) * t], pts = [Q(A, a), Q(A, m, 1.5), Q(B, c)];
      for (let i = 0; i < 2; i++) { const [u, v] = [pts[i], pts[i + 1]], l = Math.hypot(v[0] - u[0], v[1] - u[1]); let nx = (v[1] - u[1]) / l, nz = -(v[0] - u[0]) / l; if (nx * dx + nz * dy < 0) { nx = -nx; nz = -nz; } cut.push([nx, 0, nz, nx * u[0] + nz * u[1]]); }
    }
    if (cut.length) b.cut = [...cut, ...(b.cut || [])]; if (b.cut) b.poly = astClip(b);
    return true;
  },
  rows: [
    '####################~~~~~~~~~~~~~~~~',
    '###....#####...#####~~~~~~~~~~~~~~~~',
    '##..c....##..........##.......b..~~~',
    '##.......##.m.........m....b.....~~~',
    '##..m.........c..###.c..PP...b.b.~~~',
    '#.....#..........###....PP.....c.~~~',
    '#..c.###..m####..####..........L.~~~',
    '#....##....####..#####......c....~~~',
    '#.m.....c..###...........##.m....~~~',
    '##.....##..##............##......~~~',
    '#####..##...m..........####..##..#~~',
    '#####..#........c.......#....##..###',
    '##.....#.......###........H.###..###',
    '##..###..m...............#..##.....#',
    '##..##......H.....c......##........#',
    '#........##...........H..#....c....#',
    '#..c.....##.....c...m....##........#',
    '#....##........c.........##..m.....#',
    '#....###.........HH...m..##...c....#',
    '#....c...##..m...HH.........###....#',
    '#.....m..##.........c........##....#',
    '#........##....m...c.....##.....c..#',
    '#....c....#..H...........##........#',
    '#........##......c.....H......##..##',
    '#.....##..#...............m..###..##',
    '###..###.H........###.......#.....##',
    '###..##....#.......c........#..#####',
    '~~#..##..####..........m...##..#####',
    '~~~......##............##..##.....##',
    '~~~....m.##...........###..c.....m.#',
    '~~~....c......#####..####....##....#',
    '~~~.L..........####..####m..###.c..#',
    '~~~.c.....PP....###..........#.....#',
    '~~~.a.a...PP..c.###..c.........m..##',
    '~~~.....a....m.........m.##.......##',
    '~~~..a.......##..........##....c..##',
    '~~~~~~~~~~~~~~~~#####...#####....###',
    '~~~~~~~~~~~~~~~~####################'
  ],
  floor: [
    '....................................',
    '....................................',
    '....................................',
    '....................................',
    '....................................',
    '....................................',
    '...............vv...................',
    '...............vv...................',
    '..............2222222<<.............',
    '.............22222222<<.............',
    '.............^^.....................',
    '.............^^.....................',
    '...............aaa..................',
    '............aaaaaaaa^^aa............',
    '...........aaaaaaaaaaaaa.........vv.',
    '..........aaaab^^bbbbbaa.........vv.',
    '..........aaabbbbbbbbbbaaa.......22.',
    '.vv........<a<bbbbbbbbbaaa.......22.',
    '.vv........<a<bbbbbbbbbaaa.......22.',
    '.22.......aaabbbbbbbbb>a>........^^.',
    '.22.......aaabbbbbbbbb>a>........^^.',
    '.22.......aaabbbbbbbbbbaaa..........',
    '.^^.........aabbbbbvvbaaaa..........',
    '.^^.........aaaaaaaaaaaaa...........',
    '............aavvaaaaaaaa............',
    '..................aaa...............',
    '.....................vv.............',
    '.....................vv.............',
    '.............>>22222222.............',
    '.............>>2222222..............',
    '...................^^...............',
    '...................^^...............',
    '....................................',
    '....................................',
    '....................................',
    '....................................',
    '....................................',
    '....................................'
  ],
  roof: [
    '33333333333333333333................',
    '33333333333322233333................',
    '33333333333222222111.33.............',
    '33333333333222222111................',
    '33333333333222222333................',
    '33333333333222333333................',
    '333333333333333333333...............',
    '3333333333333333333333..............',
    '33333333333333...........33.........',
    '3333333333333............33.........',
    '333331133..............33331133113..',
    '33333113................311113311333',
    '33111113.......333.......11133311333',
    '331133311................31133111113',
    '333333333................33333333333',
    '33333333333..............31333333333',
    '33333333333..............33333333333',
    '333333333................33333333333',
    '333333333................33333333333',
    '33333333333................333333333',
    '33333333333................333333333',
    '33333333333..............33333333333',
    '33333333313..............33333333333',
    '33333333333................333333333',
    '31111133113................113331133',
    '33311333111.......333.......31111133',
    '333113311113................31133333',
    '..31133113333..............331133333',
    '.........33............3333333333333',
    '.........33...........33333333333333',
    '..............3333333333333333333333',
    '...............333333333333333333333',
    '................33333322233333333333',
    '................33322222233333333333',
    '................11122222233333333333',
    '.............33.11122222233333333333',
    '................33333222333333333333',
    '................33333333333333333333'
  ],
};
