// =====================================================================  game mode: Breach
// A hacking drone hovers in the middle of the map; each team pushes it to the other's AI core. Rules as Eliot set them (2026-12-28):
//  - it moves towards the enemy's core while your team is within 6 m of it and no enemy is: faster with more of you. Both teams there: it stops. Alone for 10 s: it drifts back to the middle
//  - shield gates guard each core (`breach` in each map: three, two on small maps). At a gate it cuts for 15 s, a cut gate stays open. Hacking the core for 15 s wins at once
//  - after 8 minutes: more gates, then the furthest push; while it's being pushed or fought over the match plays on. Dead level: back to the middle, the first team at any uncut gate (or the core) wins
const BR_T = { speed: [0.9, 1.2, 1.5], near: 6, cut: 15, hack: 15, idle: 10, drift: 0.6, length: 480, last: 3, extra: 120, late: 5 }, BR_PTS = 150, DRONE_Y = 2, BR_HUM = { rosterIndex: 'drone' };
const BR = { root: new THREE.Group(), ways: [null, null], gates: [], core: [null, null], u: 0, v: 0, on: [0, 0], far: [0, 0], alone: 0, prog: 0, pos: V3(), zone: null, plan: [null, null], extra: 0, won: -1 };
scene.add(BR.root);

// ---------------------------------------------------------------- the way: from the middle to each core. u runs from -1 (Vanguard's core) over 0 (the middle) to 1 (Syndicate's);
// both halves take exactly the same time, however long they are.
const _brA = V3();
// Room for the drone here? A body of 80 cm between 1.35 and 2.7 m above the floor: low cover doesn't stop it, a drop does (Eliot, 2026-12-29: never over a gap), by the whole width of the drone.
const _deck = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [0.7, 0.7], [-0.7, 0.7], [0.7, -0.7], [-0.7, -0.7]], overDeck = (x, z, r = 0.6) => _deck.every(([a, b]) => MAP.floorUnder(x + a * r, z + b * r));
function droneRoom(x, z, r) {
  if (!overDeck(x, z, Math.min(r + 0.1, 0.9))) return false;
  const f = floorOrNear(x, z); if (MAP.roofAt(x, z) < f + 2.85) return false;
  for (const b of BLOCKS) if (!b.site && b.maxy > f + 1.35 && b.miny < f + 2.7 && x > b.minx - r && x < b.maxx + r && z > b.minz - r && z < b.maxz + r) return false;
  return true;
}
function floorOrNear(x, z) {   // over a drop: the height of the deck round it
  if (MAP.floorUnder(x, z)) return MAP.floorAt(x, z);
  for (let r = 1.5; r < 14; r += 1.5) { let s = 0, n = 0; for (let k = 0; k < 8; k++) { const a = x + Math.cos(k * 0.785) * r, b = z + Math.sin(k * 0.785) * r; if (MAP.floorUnder(a, b)) { s += MAP.floorAt(a, b); n++; } } if (n) return s / n; }
  return 0;
}
function droneLeg(from, to) {
  const G = 1.5, W = Math.round(MAP.w * CELL / G) + 1, H = Math.round(MAP.h * CELL / G) + 1, X = i => (i % W) * G - MAP.w * CELL / 2, Z = i => Math.floor(i / W) * G - MAP.h * CELL / 2, id = p => Math.round((p.z + MAP.h * CELL / 2) / G) * W + Math.round((p.x + MAP.w * CELL / 2) / G);
  const seen = new Map(), cost = i => { let c = seen.get(i); if (c === undefined) { const x = X(i), z = Z(i); c = !droneRoom(x, z, 0.75) ? Infinity : (droneRoom(x, z, 1.9) ? 1 : droneRoom(x, z, 1.3) ? 1.5 : 2.6) * (MAP.at(...MAP.cellOf(_brA.set(x, 0, z))) === '.' ? 1 : 1.15); seen.set(i, c); } return c; };
  const a = id(from), b = id(to), g = new Map([[a, 0]]), prev = new Map(), heap = [[0, a]], done = new Set();
  const push = e => { let i = heap.push(e) - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } }, pop = () => { const t = heap[0], l = heap.pop(); if (heap.length) { heap[0] = l; let i = 0; for (;;) { let k = 2 * i + 1; if (k >= heap.length) break; if (k + 1 < heap.length && heap[k + 1][0] < heap[k][0]) k++; if (heap[i][0] <= heap[k][0]) break; [heap[i], heap[k]] = [heap[k], heap[i]]; i = k; } } return t; };
  while (heap.length) { const [, i] = pop(); if (i === b) break; if (done.has(i)) continue; done.add(i);
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) { if (!dx && !dz) continue; const x = i % W + dx, z = Math.floor(i / W) + dz; if (x < 0 || z < 0 || x >= W || z >= H) continue; const j = z * W + x, c = j === b ? 1 : cost(j); if (c === Infinity) continue; const n = g.get(i) + Math.hypot(dx, dz) * c; if (n < (g.get(j) ?? Infinity)) { g.set(j, n); prev.set(j, i); push([n + Math.hypot(X(j) - X(b), Z(j) - Z(b)) / G, j]); } } }
  if (!prev.has(b)) return null;
  const raw = [to.clone()]; for (let i = prev.get(b); i !== undefined && i !== a; i = prev.get(i)) raw.unshift(V3(X(i), 0, Z(i))); raw.unshift(from.clone()); return raw;
}
function droneWay(stops) {
  const raw = []; for (let i = 1; i < stops.length; i++) { const l = droneLeg(stops[i - 1], stops[i]); if (!l) return null; raw.push(...(i > 1 ? l.slice(1) : l)); }
  // As straight as there is room for, then round corners.
  const free = (p, q, r = 1.25) => { const n = Math.ceil(p.distanceTo(q) / 0.4); for (let k = 0; k <= n; k++) if (!droneRoom(lerp(p.x, q.x, k / n), lerp(p.z, q.z, k / n), r)) return false; return true; }, flat = p => p.setY(0); raw.forEach(flat);
  const L = [raw[0]]; for (let i = 0; i < raw.length - 1;) { let k = raw.length - 1; while (k > i + 1 && !free(raw[i], raw[k])) k--; L.push(raw[k]); i = k; }
  let P = []; for (let i = 0; i < L.length - 1; i++) { const n = Math.max(1, Math.round(L[i].distanceTo(L[i + 1]) / 0.5)); for (let k = 0; k < n; k++) P.push(L[i].clone().lerp(L[i + 1], k / n)); } P.push(L[L.length - 1].clone());
  for (let r = 0; r < 60; r++) P = P.map((p, i) => { if (!i || i === P.length - 1) return p; const q = P[i - 1].clone().add(P[i + 1]).multiplyScalar(0.5).lerp(p, 0.3); return droneRoom(q.x, q.z, droneRoom(p.x, p.z, 1.2) ? 1.2 : 0.75) ? q : p; });
  // Height: over the floor below, easing up and down before steps and ramps.
  const f = P.map(p => floorOrNear(p.x, p.z)), f2 = []; P.forEach((p, i) => { let s = 0, w = 0, top = -1e9; for (let k = -5; k <= 5; k++) { const h = f[clamp(i + k, 0, f.length - 1)], q = 6 - Math.abs(k); s += h * q; w += q; if (Math.abs(k) < 2) top = Math.max(top, h); } p.y = s / w; f2[i] = Math.max(0, top - 0.35 - s / w); });
  // At a ledge it has to be up in time: the lift it needs there starts two and a half metres before, and is spread out softly (never less than it needs).
  { const n = P.length, R = 5, wide = P.map((p, i) => { let m = 0; for (let k = -R; k <= R; k++) m = Math.max(m, f2[clamp(i + k, 0, n - 1)]); return m; }); P.forEach((p, i) => { let s = 0, w = 0; for (let k = -R; k <= R; k++) { const q = R + 1 - Math.abs(k); s += wide[clamp(i + k, 0, n - 1)] * q; w += q; } p.y += s / w + DRONE_Y; }); }
  const len = [0]; for (let i = 1; i < P.length; i++) len.push(len[i - 1] + P[i].distanceTo(P[i - 1])); return { P, len, L: len[len.length - 1] };
}
function wayAt(W, m, out) { const { P, len } = W; let a = 0, b = P.length - 1; while (b - a > 1) { const c = (a + b) >> 1; if (len[c] <= m) a = c; else b = c; } return out.copy(P[a]).lerp(P[b], clamp((m - len[a]) / (len[b] - len[a] || 1), 0, 1)); }
const brAt = (u, out = V3()) => { const W = BR.ways[u >= 0 ? 1 : 0]; return wayAt(W, Math.abs(u) * W.L, out); };
function brDir(u, out = V3()) { const a = brAt(clamp(u - 0.012, -1, 1), _brA.clone()); return brAt(clamp(u + 0.012, -1, 1), out).sub(a).setY(0).normalize(); }   // the way it lies, towards Syndicate

// How well a gate would stand here: turned up to 40 degrees to be square to the walls, reaching from wall to wall (or 3.2 m into the open), clear of everything by the width of its posts.
const GATE = { half: 0.22, open: 3.2, most: 5.2 }, _gfO = V3(), _gfD = V3();
function gateFit(u) {
  const at = brAt(u, V3()), way = brDir(u, V3()), f0 = floorOrNear(at.x, at.z); let best = { s: -1e9, d: way.clone(), span: [1.2, 1.2] };
  for (let k = -4; k <= 4; k++) {
    const a = k * 0.1745, d = V3(way.x * Math.cos(a) + way.z * Math.sin(a), 0, way.z * Math.cos(a) - way.x * Math.sin(a)), span = []; let s = -Math.abs(a) * 1.6;
    for (const q of [-1, 1]) {
      const sx = -d.z * q, sz = d.x * q; let low = 99, high = 0, near = 99, far = 0; _gfD.set(sx, 0, sz);
      for (const o of [-GATE.half, 0, GATE.half]) for (const h of [0.12, 0.5, 0.95, 1.6, 2.35]) { const r = Math.min(12, rayWorld(_gfO.set(at.x + d.x * o, f0 + h, at.z + d.z * o), _gfD, 12)); low = Math.min(low, r); if (h > 1) { near = Math.min(near, r); far = Math.max(far, r); } }
      let n = 0; const ok = m => [-GATE.half, 0, GATE.half].every(o => { const x = at.x + sx * m + d.x * o, z = at.z + sz * m + d.z * o; return MAP.floorUnder(x, z) && Math.abs(MAP.floorAt(x, z) - f0) < 0.3; }); while (n < 12 && ok(n + 0.2)) n += 0.2;
      const end = Math.min(low, n), wall = low <= n + 0.05 && near - low < 0.25 && end < GATE.most; if (wall) s += 3 - (far - near) * 4; else if (end < 1.6) s -= 1.5;   // a wall as high as the gate, met squarely
      span.push(Math.max(0.5, wall ? end : Math.min(end, GATE.open)) - 0.05); if (end < 0.9) s -= 6;
    }
    const w = span[0] + span[1]; s -= Math.max(0, 3 - w) * 3 + Math.max(0, w - 7.5) * 0.5; if (!MAP.floorUnder(at.x, at.z)) s -= 8;
    const R = [-span[0] + 0.1, 0, span[1] - 0.1].map(r => MAP.roofAt(at.x - d.z * r, at.z + d.x * r)); if (Math.max(...R) - Math.min(...R) > 0.1) s -= 1.5; if (Math.min(...R) < f0 + 2.75) s -= 3; if (s > best.s) best = { s, d, span };
  }
  return best;
}

// Skydock's way goes round one side of the pit, and that side favours one team (66% of 107 matches). The other side is its exact mirror image, so it's drawn by lot every match (`sides`).
function buildBreach(side = 0) {
  dropBreach(); const D = MAP_DEF.breach; BR.side = side; BR.gates = []; BR.ways = [null, null]; BR.spots = {}; if (!D) return; MODES.breach.limit = D.gates + 1;
  const s = MAP.toWorld(...D.core), v = D.home ? MAP.toWorld(...D.home) : MAP.toWorld(MAP.w - 1 - D.core[0], MAP.h - 1 - D.core[1]), m = D.from ? MAP.toWorld(...D.from) : V3(); if (side) m.multiplyScalar(-1); BR.core = [v, s];
  BR.at = m; BR.need = true;   // the way itself is only worked out when this mode is played: `readyBreach`
}
// One way from core to core (by way of `from`, and its mirror image where `mirror` says so), cut exactly in half: the drone starts there.
function readyBreach() {
  if (!BR.need) return; BR.need = false; const D = MAP_DEF.breach, W = droneWay([BR.core[0], ...(D.mirror ? [V3(-BR.at.x, 0, -BR.at.z)] : []), BR.at, BR.core[1]]); if (!W) return;
  const mid = W.L / 2, k = W.len.findIndex(l => l >= mid), m = wayAt(W, mid, V3()), half = P => { const len = [0]; for (let i = 1; i < P.length; i++) len.push(len[i - 1] + P[i].distanceTo(P[i - 1])); return { P, len, L: len[len.length - 1] }; };
  BR.ways = [half([m, ...W.P.slice(0, k).reverse()]), half([m.clone(), ...W.P.slice(k)])]; BR.at = atFloor(m.x, 0, m.z);
  BR.L = (BR.ways[0].L + BR.ways[1].L) / 2;
  // Evenly spaced, then moved up to 5 m (7 where there is no floor) to the nearest real passage (Eliot, 2026-12-29: they stood wherever the spacing put them); the two teams' never more than 3 m apart in that, so it stays fair.
  for (let i = 1; i <= D.gates; i++) {
    const F = [-1, 1].map(k => Array.from({ length: 29 }, (_, j) => { const m = (j - 14) / 2, u = k * (i / (D.gates + 1) + m / BR.L), f = gateFit(u); return { m, u, f, s: f.s - Math.abs(m) * 0.4 - Math.max(0, Math.abs(m) - 5) }; })); let best = null, bs = -1e9;
    for (const a of F[0]) for (const b of F[1]) { const g = Math.abs(a.m - b.m), s = a.s + b.s + Math.min(a.s, b.s) - g * 0.4; if (g <= 3 && s > bs) { bs = s; best = [a, b]; } }
    best.forEach(({ u, f }, t) => BR.gates.push({ t, i, u, d: f.d, span: f.span, cut: false, prog: 0 }));   // t: whose gate · d: which way it faces · span: how far it reaches to either side
  } BR.gates.sort((a, b) => a.t - b.t || a.i - b.i);
}
// ---------------------------------------------------------------- the match
const coreStop = () => 1 - 2.6 / BR.L, gateStop = g => Math.abs(g.u) - 1.3 / BR.L, brDirOf = t => (t ? -1 : 1);
const nextGate = t => BR.gates.find(g => g.t === 1 - t && !g.cut) || null;            // the next one this team has to cut
const stopOf = t => { const g = nextGate(t); return g ? gateStop(g) : coreStop(); };   // how far it can push right now, 0..1 towards the enemy
const cutBy = t => BR.gates.filter(g => g.t === 1 - t && g.cut).length;
const atStop = t => BR.u * brDirOf(t) >= stopOf(t) - 0.0005;
const jobAt = t => nextGate(t) || BR.hack[t];   // what it's working on there: { prog }
const brReach = () => BR_T.near;
const byDrone = (e, r = brReach()) => Math.hypot(e.pos.x - BR.pos.x, e.pos.z - BR.pos.z) < r && Math.abs(e.pos.y - (BR.pos.y - DRONE_Y)) < 3;
const pushing = () => (BR.on[0] && BR.on[1] ? 2 : BR.on[0] ? 0 : BR.on[1] ? 1 : -1);  // team, 2 = contested, -1 = nobody

function resetBreach() {
  const on = game.mode === 'breach' && !!MAP_DEF.breach; if (on && MAP_DEF.breach.sides) { const s = window.__breachSide ?? dice(2); if (s !== BR.side) buildBreach(s); } if (on) readyBreach();
  Object.assign(BR, { u: 0, on: [0, 0], who: -1, far: [0, 0], alone: 0, hack: [{ prog: 0 }, { prog: 0 }], extra: 0, back: false, won: -1, busyT: -100, sayT: {}, plan: [null, null], moved: 0, cutT: -100 }); for (const g of BR.gates) { g.cut = false; g.prog = 0; } for (const r of game.roster) r.pt = r.cu = 0;
  wakeUp(); if (on) { coresOnMap(); placeDrone(); if (!BR.model) breachLooks(); } BR.root.visible = false;
}
// The cores are solid, only in this mode (Demolition's reset takes them off the map again).
function coresOnMap() {
  MAP.rows = MAP_DEF.rows.slice(); NEAR_BLOCKS.clear();
  BR.core.forEach((c, t) => { const [x, y] = MAP.cellOf(c); MAP.rows[y] = MAP.rows[y].slice(0, x) + 'c' + MAP.rows[y].slice(x + 1); BLOCKS.push({ minx: c.x - CORE.r, maxx: c.x + CORE.r, minz: c.z - CORE.r, maxz: c.z + CORE.r, miny: c.y, maxy: c.y + CORE.h, kind: 'c', cx: x, cy: y, site: BR, parts: coreSolid(c) }); });
}
function placeDrone() {
  brAt(BR.u, BR.pos); const r = 4.5, z = BR.zone ||= { name: 'the drone', num: 1, min: V3(), max: V3(), center: V3(), cells: [], w: r * 2, d: r * 2 }, y = BR.pos.y - DRONE_Y;
  z.min.set(BR.pos.x - r, 0, BR.pos.z - r); z.max.set(BR.pos.x + r, 0, BR.pos.z + r); z.center.set(BR.pos.x, y, BR.pos.z);
}
const brSay = (key, gap, ours, theirs, t) => { if (gameTime - (BR.sayT[key] ?? -100) < gap) return; BR.sayT[key] = gameTime; const mine = t === viewTeam(); game.say(mine ? ours : theirs, mine ? DOM_COL.ours : DOM_COL.foe, !mine); };

function breachTick(dt) {
  if (game.over || !BR.ways[0]) return;
  if (BR.back) { const s = Math.sign(BR.u), n = Math.abs(BR.u) - 9 * dt / BR.L; BR.u = Math.max(0, n) * s; BR.on = [0, 0]; if (n <= 0) BR.back = false; placeDrone(); return; }
  BR.on = [0, 0]; for (const r of game.roster) { r.onDrone = !r.inactive && !r.ent.dead && byDrone(r.ent); if (r.onDrone) BR.on[r.team]++; }
  if (!game.over) sustain(BR_HUM, 'drone', BR.pos, BR.who === 0 || BR.who === 1 ? 1 : 0.6, BR.who === 0 || BR.who === 1 ? 1.12 : 0.9);
  const t = pushing(); if (t >= 0) { BR.busyT = gameTime; BR.alone = 0; } else BR.alone += dt;
  if (t !== BR.who) { if (t === 2 && gameTime - (BR.sayT.both ?? -100) > 5) { BR.sayT.both = gameTime; game.say('DRONE CONTESTED', DOM_COL.both); } BR.who = t; }
  const was = BR.u;
  if (t === 0 || t === 1) {
    const dir = brDirOf(t), stop = stopOf(t), at = BR.u * dir;
    for (const r of game.roster) if (r.onDrone && r.team === t) { r.pt = (r.pt || 0) + dt; r.s += 12 * dt; }
    if (at < stop - 0.0005) { BR.u = Math.min(stop, at + BR_T.speed[Math.min(3, BR.on[t]) - 1] * dt / BR.L) * dir; brSay('push' + t, 14, 'PUSHING THE DRONE', 'ENEMY IS PUSHING THE DRONE', t); }
    else if (BR.extra) { game.scores[t]++; return game.finish(false, t); }   // next gate wins: being there is enough
    else {
      const g = nextGate(t), J = jobAt(t); J.prog += dt / (g ? BR_T.cut : BR_T.hack); sustain(BR_HUM, 'cutter', BR.pos, 1, (g ? 0.95 : 1.15) + 0.15 * J.prog);
      if (g) brSay('cut' + t + g.i, 30, `CUTTING GATE ${g.i}`, `ENEMY IS CUTTING GATE ${g.i}`, t); else brSay('hack' + t, 12, 'HACKING THEIR CORE', 'OUR CORE IS UNDER ATTACK', t);
      if (J.prog >= 1) {
        J.prog = 1; for (const r of game.roster) if (r.onDrone && r.team === t) { r.s += BR_PTS; r.cu = (r.cu || 0) + 1; if (r.player) game.setMedal(g ? 'GATE CUT' : 'CORE HACKED'); }
        if (g) { g.cut = true; BR.cutT = BR.sayT['push' + t] = gameTime; boomSound('gatecut', BR.pos.clone()); game.scores[t]++; BR.far[t] = Math.max(BR.far[t], stop + 0.03); game.say(t === viewTeam() ? 'GATE CUT' : 'WE LOST A GATE', t === viewTeam() ? DOM_COL.ours : DOM_COL.foe, t !== viewTeam()); for (const P of BR.plan) if (P) P.lost = 0; }
        else { game.scores[t]++; BR.won = t; BR.wonT = gameTime; return game.finish(false, t); }
      }
    }
  } else if (t < 0 && BR.alone > BR_T.idle && BR.u) { const s = Math.sign(BR.u); BR.u = Math.max(0, Math.abs(BR.u) - BR_T.drift * dt / BR.L) * s; }
  // A cut that isn't finished is kept only while the drone is there.
  for (const a of [0, 1]) { const J = jobAt(a); if (J.prog > 0 && J.prog < 1 && BR.u * brDirOf(a) < stopOf(a) - 0.6 / BR.L) J.prog = 0; const f = BR.u * brDirOf(a); if (f > 0) BR.far[a] = Math.max(BR.far[a], f + (atStop(a) ? J.prog * 0.02 : 0)); }
  BR.moved = (BR.u - was) * BR.L / Math.max(dt, 1e-4); placeDrone();
}
// Time is up: it plays on while anyone is at the drone. Then more gates, then the furthest push; dead level: once more from the middle.
function breachTimeUp() {
  if (BR.back) return true;
  if (BR.extra) { game.finish(true); return true; }
  if (gameTime - BR.busyT < BR_T.last) return true;
  const a = cutBy(0), b = cutBy(1), d = a - b || (Math.abs(BR.far[0] - BR.far[1]) < 0.004 ? 0 : BR.far[0] - BR.far[1]);
  if (d) { game.finish(false, d > 0 ? 0 : 1); return true; }
  BR.extra = gameTime; BR.back = true; for (const g of BR.gates) if (!g.cut) g.prog = 0; BR.hack.forEach(h => (h.prog = 0)); game.length += BR_T.extra - game.timeLeft(); game.say('NEXT GATE WINS', '#ffffff'); return true;
}

// ---------------------------------------------------------------- where people come back
const brU = new WeakMap();   // spawn spot -> { u: the nearest place on the way, off: how far from it }
function wayNear(p) { let k = brU.get(p); if (k && k.map === BR.ways[0]) return k; k = { map: BR.ways[0], u: 0, off: 1e9 }; for (let u = -1; u <= 1.001; u += 0.02) { const q = brAt(clamp(u, -1, 1), _brA), d = Math.hypot(q.x - p.x, q.z - p.z); if (d < k.off) { k.off = d; k.u = u; } } brU.set(p, k); return k; }
function breachSpawn(r, p) {   // attackers behind the last gate they cut, defenders on their core's side of the drone, off the way it comes, never within 20 m of it
  if (!BR.ways[0]) return 0; const dir = brDirOf(r.team), n = wayNear(p), a = n.u * dir, d = BR.u * dir, far = Math.hypot(p.x - BR.pos.x, p.z - BR.pos.z); let s = far < 20 ? -600 : far < 25 ? -(25 - far) * 4 : -Math.max(0, far - 50) * 1.5;
  if (d >= 0) { const g = BR.gates.filter(q => q.t === 1 - r.team && q.cut).reduce((m, q) => Math.max(m, Math.abs(q.u)), 0), lim = Math.min(g, Math.max(0, d)) - 0.03; if (a > lim) s -= 250 + (a - lim) * 500; }
  else { if (a > d - 0.03) s -= 200 + (a - d) * 400; s += Math.min(n.off, 15) * 0.8; }
  return s;
}

// ---------------------------------------------------------------- bots (Eliot: judged during the match)
// Two or three ride with the drone, the others clear the way ahead. When that fails: together again before the next try, one round the side; all in when time is short.
// The other side sets up at the next gate, and someone always goes to the drone before it's through. They know what you see: where the drone is, who pushes it, how far it is.
const brZone = (u, name) => { const c = brAt(clamp(u, -1, 1), V3()); c.y -= DRONE_Y; const r = 3.5; return { name, num: 0, min: V3(c.x - r, 0, c.z - r), max: V3(c.x + r, 0, c.z + r), center: c, w: r * 2, d: r * 2, cells: [], u }; };
const gateZone = g => g.zone ||= brZone(g.u, `gate ${g.i}`);
const stationAt = u => { const k = Math.round(u * BR.L / 7); return (BR.spots['s' + k] ||= { zone: brZone(k * 7 / BR.L, 'the way ahead') }); };
const spotsAt = (S, foe) => S['w' + foe] ||= watchSpots(BR.core[foe], S.zone.center, S.zone, 3, 18);   // where the other team comes from
function sideSpots(S, t) {   // beside the way, further on, with a view of it
  if (S['f' + t]) return S['f' + t]; const L = [], c = S.zone.center, [cx, cy] = MAP.cellOf(c), R = 7;
  for (let y = cy - R; y <= cy + R; y++) for (let x = cx - R; x <= cx + R; x++) { if (!MAP.walkable(x, y) || VOID_NEAR[y * MAP.w + x]) continue; const p = MAP.toWorld(x, y), d = Math.hypot(p.x - c.x, p.z - c.z); if (d < 8 || d > 20 || !gridLOS(x, y, cx, cy)) continue; const n = wayNear(p); if (n.off < 7) continue; L.push({ p, look: atFloor(c.x, 1.5, c.z), s: Math.min(n.off, 12) * 0.4 + (n.u - S.zone.u) * brDirOf(t) * 12 }); }
  L.sort((a, b) => b.s - a.s); const out = []; for (const q of L) if (out.length < 4 && out.every(o => o.p.distanceTo(q.p) > 4)) out.push(q); return S['f' + t] = out;
}
function breachPlan(t) {
  const T = gameTime, P = BR.plan[t] ||= { next: 0, lost: 0, lostT: 0, regroup: 0, of: new Map(), tries: 0, alarm: 0 }; if (T < P.next) return P; P.next = T + 0.7;
  const L = crew(t), old = P.of, dir = brDirOf(t), d = BR.u * dir, who = BR.who, foeOn = who === 1 - t || who === 2, you = game.roster.find(r => r.player && r.team === t && !r.inactive && !r.ent.dead);
  const D = b => Math.hypot(b.pos.x - BR.pos.x, b.pos.z - BR.pos.z), wit = L.length ? L.reduce((a, b) => a + b.ab.sense, 0) / L.length : 0.5, J = P.of = new Map(), left = new Set(L);
  const give = (n, role, score) => { for (const b of [...left].sort((a, c) => score(c) - score(a)).slice(0, Math.max(0, n))) { left.delete(b); J.set(b, { role }); } }, ride = b => -D(b) + (old.get(b)?.role === 'ride' ? 9 : 0) + b.style.obj * 6 - (b.weapons[0].cat === 'sniper' ? 12 : 0);
  if (T - P.lostT > 8) P.lost = 0;
  const work = jobAt(1 - t), theirs = -d >= stopOf(1 - t) - 0.0005, hot = foeOn && theirs, last = hot && !nextGate(1 - t), late = game.timeLeft() < 60 || !!BR.extra;
  P.alarm = foeOn ? P.alarm || T : 0; const helper = you && byDrone(you.ent) ? 1 : 0;
  if (P.lost >= 3 && !P.regroup && !hot && !late && T - (P.regT ?? -100) > 25 && chance(0.3 + wit * 0.7)) { P.regroup = P.regT = T; P.tries++; P.lost = 0; } else if (P.lost >= 3 && !P.regroup) P.lost = 0;   // beginners keep trickling in
  if (P.regroup) { const near = L.filter(b => { const g = b.obj?.role === 'regroup' && b.obj.goal; return g && Math.hypot(b.pos.x - g.x, b.pos.z - g.z) < 7; }).length; if (T - P.regroup > 6 || near >= 3 || hot || late) P.regroup = 0; }
  P.mode = P.regroup ? 'regroup' : last || (late && !foeOn) ? 'all in' : foeOn ? (d < 0 ? 'defend' : 'fight for it') : d >= -0.02 ? 'attack' : 'take it back';
  if (P.regroup) give(9, 'regroup', ride);
  else if (last) give(9, 'ride', ride);
  else if (foeOn) {
    // Someone has to be there before the gate is through; more of them the less time there is. Weak teams notice late.
    const awake = T - P.alarm > lerp(4, 0.5, wit), n = !awake ? 1 : hot ? (work.prog > 0.45 ? 4 : 3) : d < 0 ? 2 : 3; give(late ? 9 : n - helper, 'ride', ride); give(1, 'side', b => b.style.flank * 10 - D(b) * 0.1); give(9, 'gate', () => 0);
  } else { give(late ? 9 : T - game.start < 14 || d < -0.02 ? 4 - helper : (P.tries || atStop(t) ? 4 : 3) - helper, 'ride', ride); if (P.tries || wit > 0.6) give(1, 'side', b => b.style.flank * 10 + (old.get(b)?.role === 'side' ? 5 : 0)); give(9, 'ahead', () => 0); }
  return P;
}
function rideSpot(bot, T) {   // a place by the drone, a little ahead of it, not in a teammate's lap; kept until the drone has moved on
  const R = brReach() - 1.2, S = bot.rideAt; if (S && T < S.until && Math.hypot(S.p.x - BR.pos.x, S.p.z - BR.pos.z) < R) return S.p;
  const moving = BR.who === bot.team && !atStop(bot.team), q = moving ? brAt(clamp(BR.u + brDirOf(bot.team) * 2.5 / BR.L, -1, 1), V3()) : BR.pos, [cx, cy] = MAP.cellOf(q), foe = BR.core[1 - bot.team]; let best = null, bs = -1e9;
  for (let y = cy - 3; y <= cy + 3; y++) for (let x = cx - 3; x <= cx + 3; x++) {
    if (!MAP.walkable(x, y)) continue; const p = MAP.toWorld(x, y), d = Math.hypot(p.x - q.x, p.z - q.z); if (d > R - 0.4 || Math.hypot(p.x - BR.pos.x, p.z - BR.pos.z) > R) continue;
    const cover = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => SOLID.includes(MAP.at(x + a, y + b)) || MAP.at(x + a, y + b) === 'c'), s = rand(0, 3) + (cover ? 3 : 0) - bot.crowdAt(p, 3) * 8 - Math.hypot(p.x - bot.pos.x, p.z - bot.pos.z) * 0.25 + (p.distanceTo(foe) - q.distanceTo(foe)) * 0.3 - (VOID_NEAR[y * MAP.w + x] ? 1 : 0);
    if (s > bs) { bs = s; best = p; }
  }
  if (!best) best = MAP.toWorld(...nearestWalkable(cx, cy)); bot.rideAt = { p: best, until: T + rand(4, 8) }; return best;
}
function breachObjective(bot) {
  if (!game.live || game.over || !BR.ways[0]) return null; const T = gameTime, t = bot.team, P = breachPlan(t), role = P.of.get(bot)?.role || 'ride', dir = brDirOf(t), foe = 1 - t, z = BR.zone; bot.hpAnchor = role === 'gate' || role === 'ahead' || role === 'side';
  const ahead = brAt(clamp(BR.u + dir * 16 / BR.L, -1, 1), V3()), look = atFloor(ahead.x, 1.5, ahead.z), near = byDrone(bot);
  if (role === 'regroup') { const c = brAt(clamp(BR.u - dir * 17 / BR.L, -1, 1), V3()); if (bot.regAt?.t !== P.regroup) { const [x, y] = MAP.cellOf(c), L = []; for (let b = y - 2; b <= y + 2; b++) for (let a = x - 2; a <= x + 2; a++) if (MAP.walkable(a, b) && !VOID_NEAR[b * MAP.w + a]) L.push(MAP.toWorld(a, b)); bot.regAt = { t: P.regroup, p: L.length ? L[Math.floor(rand(0, L.length))] : MAP.toWorld(...nearestWalkable(x, y)) }; } return { goal: bot.regAt.p, hill: z, look: z.center.clone().setY(z.center.y + 1.5), anchor: false, role }; }
  if (role === 'gate') { const g = nextGate(foe), K = g ? (BR.spots['g' + g.t + g.i] ||= { zone: gateZone(g) }) : stationAt(-dir * 0.94), w = takeSpot(bot, spotsAt(K, foe), K.zone, T); if (w) return Object.assign(w, { role }); }
  if (role === 'ahead') { const K = stationAt(clamp(BR.u + dir * 9 / BR.L, -0.97, 0.97)), w = takeSpot(bot, spotsAt(K, foe), K.zone, T, 6, 11); if (w) return Object.assign(w, { role }); }
  if (role === 'side') { const K = stationAt(clamp(BR.u + dir * (BR.who === foe ? 0 : 10) / BR.L, -0.97, 0.97)), w = takeSpot(bot, sideSpots(K, t), K.zone, T, 10, 16); if (w) return Object.assign(w, { role }); }
  const foeOn = BR.who === foe || BR.who === 2, J = jobAt(foe), hurry = foeOn && (J.prog > 0.55 || game.timeLeft() < 25);
  if (!near && foeOn && !hurry) {   // not in there alone, and look first
    const d = Math.hypot(bot.pos.x - z.center.x, bot.pos.z - z.center.z);
    if (bot.ab.sense > 0.55 && d < 20 && d > 9 && !bot.mates().some(m => Math.hypot(m.pos.x - z.center.x, m.pos.z - z.center.z) < 20)) { bot.waitT ||= T; if (T - bot.waitT < 3.5) return { goal: bot.pos.clone(), hill: z, look: z.center.clone().setY(z.center.y + 1.5), anchor: false, wait: true, role }; } else bot.waitT = 0;
    if (bot.ab.sense > 0.5) { const c = clearFirst(bot, z, T); if (c) return Object.assign(c, { role }); }
  }
  return { goal: rideSpot(bot, T), hill: z, look, anchor: false, role: 'ride' };
}

// ---------------------------------------------------------------- on screen
const brCol = v => (BR.who === 2 ? DOM_COL.both : BR.who === v ? DOM_COL.ours : BR.who === 1 - v ? DOM_COL.foe : DOM_COL.none), brShape = v => (BR.who === v ? 'circle' : BR.who === 1 - v ? 'triangle' : 'square');
const brWork = v => { for (const t of [v, 1 - v]) if (atStop(t) && (jobAt(t).prog > 0 || BR.who === t)) return { t, g: nextGate(t), prog: jobAt(t).prog }; return null; };
function brStat(v) {
  const w = brWork(v), secs = w ? Math.ceil((1 - w.prog) * (w.g ? BR_T.cut : BR_T.hack)) : 0;
  if (BR.back) return 'Next gate wins'; if (BR.who === 2) return 'Contested';
  if (w) return w.t === v ? w.g ? `Cutting gate ${w.g.i}: ${secs}` : `Hacking their core: ${secs}` : w.g ? `Losing gate ${w.g.i}: ${secs}` : `Losing our core: ${secs}`;
  return BR.who === v ? 'Pushing' : BR.who === 1 - v ? 'Stop the drone' : BR.alone > BR_T.idle && Math.abs(BR.u) > 0.01 ? 'Drifting back' : 'Get to the drone';
}
addMode('breach', {
  hold: true, stay: true, hasBox: true, icon: '<path d="M2.500 12h5M16.500 12h5M4.500 7v10M19.500 7v10"/><path d="M12 7.500l4 2.250v4.500l-4 2.250-4-2.250v-4.500z"/>',
  name: 'BREACH', title: 'Breach', limit: 4, length: BR_T.length, goal: 'Push the drone to the enemy core.',
  how: ['Stay near the drone to push it. More of you push it faster.', 'It cuts through the enemy\'s gates one by one. A cut gate stays open.', 'Hack their core to win at once, or be ahead after 8 minutes.'],
  cols: [['Pushed', r => clockText(r.pt || 0)]], target: () => 'hack their core',
  build: () => buildBreach(), reset: resetBreach, tick: breachTick, visuals: T => breachVisuals(T), objective: breachObjective, timeUp: breachTimeUp, spawnScore: breachSpawn,
  respawn: r => (BR.gates.some(g => g.t === r.team && !g.cut) ? 3 : BR_T.late),
  kill({ K, killer, victim, T }) {
    const P = BR.plan[victim.team], a = byDrone(victim, 16); if (P && a) { P.lost++; P.lostT = T; }
    if (!byDrone(victim, 10) && !byDrone(killer, 10)) return; K.s += 50; if (K.player) game.objKill = { t: T, label: BR.u * brDirOf(K.team) >= 0 ? 'DRONE ESCORT' : 'DRONE DEFENSE' };
  },
  focus(bot) { return BR.ways[0] ? { now: BR.zone, next: null, first: BR.zone, foe: BR.who === 1 - bot.team, ours: BR.who === bot.team, left: 99, key: 'drone', name: 'the drone', pull: 2.4 } : null; },
  lean: (bot, kind) => ({ push: 0, roam: 0, revenge: 0.3, perch: 0.3, power: 0.6, support: 0.6, flank: 0.2 })[kind] ?? 1,
  doing: (b, o) => o.role === 'regroup' ? 'Waiting for the others to go together' : o.wait ? 'Waiting for a teammate' : o.clearing ? 'Clearing the drone from outside' : o.role === 'gate' ? `Guarding ${o.hill.name}` : o.role === 'ahead' ? 'Clearing the way for the drone' : o.role === 'side' ? 'Going round the side' : byDrone(b) ? (BR.who === 2 ? 'Fighting for the drone' : 'Pushing the drone') : 'Heading for the drone',
  outro: () => (BR.won < 0 ? 0 : 1.6 + 0.32 * game.roster.filter(r => !r.inactive && r.team === 1 - BR.won && !r.ent.dead).length),   // first you see their androids go dark (`shutDown`)
  why: () => game.draw ? 'Level on gates, and nobody reached the next one' : BR.won >= 0 ? `${TEAM_NAME[BR.won]} hacked the core` : BR.extra ? `${TEAM_NAME[game.winner]} reached the next gate first` : game.scores[0] === game.scores[1] ? `Level on gates, but ${TEAM_NAME[game.winner]} pushed the drone further` : '',
  // The way from core to core with the gates on it, the small arrows under it: how far each side has pushed (level on gates, that decides); your side always on the left.
  stripKey: p => [Math.round(BR.u * 200), BR.who, BR.back, BR.gates.map(g => +g.cut).join(''), brStat(viewTeam()), Math.round((brWork(viewTeam())?.prog || 0) * 60), viewTeam(), ...BR.far.map(f => Math.round(f * 100))].join(),
  strip(g, w, p) {
    const v = viewTeam(), dir = brDirOf(v), X = u => w / 2 + u * dir * 88, y = 22, col = brCol(v), W = brWork(v); g.lineCap = 'butt';
    g.fillStyle = 'rgba(6,8,20,.55)'; g.fillRect(w / 2 - 108, 4, 216, 36);
    g.lineWidth = 3; g.strokeStyle = '#ffffff30'; g.beginPath(); g.moveTo(X(-1), y); g.lineTo(X(1), y); g.stroke();
    if (Math.abs(BR.u) > 0.004) { g.strokeStyle = BR.u * dir > 0 ? DOM_COL.ours : DOM_COL.foe; g.beginPath(); g.moveTo(X(0), y); g.lineTo(X(BR.u), y); g.stroke(); }
    g.fillStyle = '#ffffff80'; g.fillRect(X(0) - 1, y - 4, 2, 8);
    for (const t of [0, 1]) if (BR.far[t] > 0.02) { const x = X(Math.min(1, BR.far[t]) * brDirOf(t)); g.fillStyle = t === v ? DOM_COL.ours : DOM_COL.foe; g.beginPath(); g.moveTo(x, y + 10); g.lineTo(x - 4, y + 17); g.lineTo(x + 4, y + 17); g.closePath(); g.fill(); }
    for (const q of BR.gates) { const c = q.t === v ? DOM_COL.ours : DOM_COL.foe; g.fillStyle = c; if (q.cut) { g.globalAlpha = 0.4; g.fillRect(X(q.u) - 1.5, y - 9, 3, 5); g.fillRect(X(q.u) - 1.5, y + 4, 3, 5); g.globalAlpha = 1; } else g.fillRect(X(q.u) - 1.5, y - 9, 3, 18); }
    for (const t of [0, 1]) { const x = X(t ? 1 : -1); g.fillStyle = '#0b0f22'; g.strokeStyle = t === v ? DOM_COL.ours : DOM_COL.foe; g.lineWidth = 2; g.beginPath(); for (let k = 0; k < 6; k++) g[k ? 'lineTo' : 'moveTo'](x + Math.cos(k * Math.PI / 3) * 9, y + Math.sin(k * Math.PI / 3) * 9); g.closePath(); g.fill(); g.stroke(); g.fillStyle = g.strokeStyle; g.beginPath(); g.arc(x, y, 3, 0, 7); g.fill(); }
    g.save(); g.translate(X(BR.u), y); hud.sign(g, brShape(v), 9, col, '', false, W ? W.prog : 0, W && W.t === v ? DOM_COL.ours : DOM_COL.foe); g.restore();
    g.fillStyle = 'rgba(6,8,20,.6)'; g.fillRect(w / 2 - 80, 44, 160, 22); if (W) { g.fillStyle = '#ffffff2b'; g.fillRect(w / 2 - 80, 63, 160, 3); g.fillStyle = BR.who === 2 ? DOM_COL.both : W.t === v ? DOM_COL.ours : DOM_COL.foe; g.fillRect(w / 2 - 80, 63, 160 * W.prog, 3); }
    g.fillStyle = col; g.font = '700 13px "Chakra Petch",sans-serif'; g.textAlign = 'center'; g.fillText(brStat(v), w / 2, 59);
  },
  markers(p) {
    if (!BR.ways[0]) return []; const v = viewTeam(), W = brWork(v), out = [];
    if (p.dead || !byDrone(p)) out.push({ at: V3(BR.pos.x, BR.pos.y - DRONE_Y, BR.pos.z), h: 3.1, shape: brShape(v), text: '', col: brCol(v), fill: W ? W.prog : 0, fillCol: W && W.t === v ? DOM_COL.ours : DOM_COL.foe, word: BR.who === 2 ? 'CONTESTED' : BR.who === 1 - v ? 'STOP' : 'PUSH' });
    return out;
  },
  minimap(g, my) {
    if (!BR.ways[0]) return; g.lineWidth = 0.7; g.strokeStyle = 'rgba(200,210,235,.5)'; g.beginPath(); for (let u = -1; u <= 1.001; u += 0.025) { const q = brAt(clamp(u, -1, 1), _brA); g[u === -1 ? 'moveTo' : 'lineTo'](q.x, q.z); } g.stroke();
    for (const q of BR.gates) { const p = brAt(q.u, _brA).clone(), d = q.d; g.globalAlpha = q.cut ? 0.3 : 1; g.strokeStyle = q.t === my ? DOM_COL.ours : DOM_COL.foe; g.lineWidth = 1; g.beginPath(); g.moveTo(p.x + d.z * q.span[0], p.z - d.x * q.span[0]); g.lineTo(p.x - d.z * q.span[1], p.z + d.x * q.span[1]); g.stroke(); } g.globalAlpha = 1;
    const sign = (at, shape, r, col) => { g.save(); const m = g.getTransform(); g.translate(at.x, at.z); g.rotate(-Math.atan2(m.b, m.a)); g.scale(0.42, 0.42); hud.sign(g, shape, r, col, '', false, 0, col); g.restore(); };
    BR.core.forEach((c, t) => sign(c, 'hex', 8, t === my ? DOM_COL.ours : DOM_COL.foe)); sign(BR.pos, brShape(my), 9, brCol(my));
  },
});
MODES.breach.build();
