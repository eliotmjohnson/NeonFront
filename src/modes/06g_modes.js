// =====================================================================  game modes: one rulebook each
// The game never asks "which mode is this?"; it asks the mode's rulebook. A rulebook is an entry in MODES (its own file, 06h_ and on) and needs only
// what differs from MODE_BASE below. All numbers of a mode sit at the top of its file.
//   name, title       shouted / in the menus        limit      points to win, 0 = no limit        length   seconds
//   goal              one line, shown in the intro  how        three lines for the menu and the pause screen: goal, scoring, how to win
//   icon, hold, solo   its sign in the menu (lines, 24 x 24); true: there is something to hold or reach (bots who like that vote for it); true: everyone for themselves
//   build()           once per map: zones and models. Free the old map's            reset()    a new match
//   tick(dt)          every frame while the match is live (scoring, callouts)        visuals(T) every frame, also paused and in the menu: must hide its things when off (`modeOn`)
//   kill(k)           a valid kill: { K, V, killer, victim, T, head, weapon }        timeUp()   the clock ran out; true = it takes care of the end itself
//   focus(bot)        what matters on the map to this bot, or null:  { now, next, first: zones, foe, ours: who holds `now`, left: seconds it lasts, key, name, pull }
//   objective(bot)    where to go for it:  { goal, look, hill: zone, anchor, wait, clearing } or null         doing(bot, obj)  the same in words, for Spectate
//   lean(bot, kind)   weight of a kind of plan (push, flank, roam ...) in this mode, 1 = as usual; stay: true = bots with nothing better to do play the objective, they don't roam
//   strip(g, w, p)    a row of signs under the score, `stripKey(p)` = redraw when this changes      flat zones over a hole are drawn cell by cell
//   use(e)            what this soldier can do right here by holding the use button, or null (anything true); hands(bot, T, dt): true = the bot is busy with that, nothing else this picture
//   down(k)           anyone died, however: { V, victim, killer, valid }             errand(bot, T)  something to fetch before the plan goes on: { goal, text } or null
//   nerve(bot)        added to how aggressive a bot is right now (below 0 = more careful)
//   prompt(p)         the line by the crosshair: { html, frac, col } or null
//   spawnScore(r, p)  added to a spawn spot's score                                  respawn(r) seconds until r is back
//   box(p)            the status box under the score:  { label, stat, col, time, frac, locked }        markers(p)  signs over things on the map (`marker` in 07_game.js)
//   solo modes: rank(e) = the players, best first, as e sees them     pair(p) = the two at the top of the screen: { name, n, of }      startAt(r) = { pos, yaw }
//   fixed             true: the mode hands out the guns, guns(e) = what e holds now. No loadout, grenades or killstreaks
//   outro()           seconds after the end before the scoreboard and the vote cover the picture
//   why()             one line under the result when the score alone doesn't explain it
//   def.cut on a zone: it has a hole in it, draw only where there is floor
//   minimap(g, my)    drawn in world metres                                          cols       extra scoreboard columns:  [[heading, r => text]]
const MODE_BASE = {
  limit: 0, length: 600, hasBox: false, cols: [],
  build() {}, reset() {}, tick() {}, visuals() {}, timeUp: () => false,
  kill(k) { if (!game.over) game.scores[k.killer.team]++; },
  use: () => null, hands: () => false, prompt: () => null, down() {}, errand: () => null, nerve: () => 0, lean: () => 1, stay: false, strip: null, stripKey: () => '', why: () => '', outro: () => 0, solo: false, fixed: false, guns: null, startAt: null,
  focus: () => null, objective: () => null, doing: () => '', spawnScore: () => 0, respawn: () => 3,
  box: () => null, markers: () => [], minimap() {},
  target() { return this.limit ? `first to ${this.limit}` : 'most when the time runs out'; },
};
// Which end of the map a team starts from (0: Vanguard's, 1: Syndicate's). Only Demolition swaps them, between rounds; colours and names never change.
let SWAP = false;
const endOf = team => (SWAP ? 1 - team : team);
const MODES = {};
const addMode = (id, M) => (MODES[id] = Object.assign(Object.create(MODE_BASE), { id }, M));
const modeId = () => (game.spectate && MODES[settings.specMode] ? settings.specMode : MODES[settings.mode] ? settings.mode : 'tdm');   // the one chosen (Spectate has a pick of its own); game.mode is the one being played
const rules = () => MODES[game.mode];
const modeOn = id => game.mode === id && game.phase !== 'intro' && game.state !== 'menu' && game.state !== 'settings' && !(game.state === 'loadout' && LOAD.from === 'menu');   // its things may be seen
const clockText = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

addMode('tdm', {
  name: 'TEAM DEATHMATCH', title: 'Team Deathmatch', limit: 75, goal: 'Take out the other team. First to 75.',
  icon: '<circle cx="12" cy="12" r="6.500"/><path d="M12 2v6M12 16v6M2 12h6M16 12h6"/>',
  how: ['Take out the other team.', 'Every kill is a point for your team.', 'First to 75, or ahead after 10 minutes.'],
});

// ---------------------------------------------------------------- zones: a hill, a flag, anything you stand in
// A hill whose floor isn't level: the same look, laid over it cell by cell, with the line following the ground round its edge.
function hillShape([x1, y1, x2, y2], grp, floorMat, edgeMat) {
  const F = [], L = [], quad = (A, a, b, c, d) => A.push(...a, ...b, ...c, ...a, ...c, ...d), ins = 0.25;
  for (let y = y1; y <= y2; y++) for (let x = x1; x <= x2; x++) {
    if (!MAP.hasFloor(x, y)) continue; const i = y * MAP.w + x, X = (x - MAP.w / 2) * CELL, Z = (y - MAP.h / 2) * CELL, at = (a, b, h) => { const px = X + a, pz = Z + b; return [px, (MAP.T ? planeAt(MAP.T, i, x, y, px, pz) : 0) + h, pz]; };
    const a0 = x === x1 ? ins : 0, a1 = x === x2 ? CELL - ins : CELL, b0 = y === y1 ? ins : 0, b1 = y === y2 ? CELL - ins : CELL; quad(F, at(a0, b0, 0.06), at(a0, b1, 0.06), at(a1, b1, 0.06), at(a1, b0, 0.06));
    for (const [on, p, q, nx, nz] of [[x === x1, [a0, b0], [a0, b1], 1, 0], [x === x2, [a1, b0], [a1, b1], -1, 0], [y === y1, [a0, b0], [a1, b0], 0, 1], [y === y2, [a0, b1], [a1, b1], 0, -1]]) if (on) {
      quad(L, at(...p, 0.1), at(...q, 0.1), at(q[0] + nx * 0.2, q[1] + nz * 0.2, 0.1), at(p[0] + nx * 0.2, p[1] + nz * 0.2, 0.1)); }
  }
  for (const [A, m, o] of [[F, floorMat, 2], [L, edgeMat, 2]]) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(A, 3)); m.side = THREE.DoubleSide; const q = new THREE.Mesh(g, m); q.renderOrder = o; grp.add(q); }
}
// The floor and line of a zone, the same on every map (Eliot, 2026-12-29: white shone far brighter than cyan and red, and differently on each map). The floor is tinted, not lit: added light washed out where the floor
// was bright already. `none` is nobody's: a pale blue-grey as bright as the team colours; on Foundry's white floor its line is darker, or it couldn't be seen.
const ZONE_NONE = '#b4bedc', ZONE_NONE_LINE = '#d5dcf0', ZONE_NONE_WHITE = '#5d678f';
function zonePaint(z, col, line = 0.85, k = 1) {
  const none = !col, on = BRIGHTMAP.on; z.floorMat.color.set(none ? (on ? ZONE_NONE_WHITE : ZONE_NONE) : col).multiplyScalar(on ? 1 : 0.55); z.floorMat.opacity = (on ? 0.3 : 0.2) * k;
  z.edgeMat.color.set(none ? (on ? ZONE_NONE_WHITE : ZONE_NONE_LINE) : col); z.edgeMat.opacity = line;
}
// def: { name, r: [x1, y1, x2, y2] } in grid cells, both ends included.
function makeZone(h, i, root) {
  const [x1, y1, x2, y2] = h.r, a = MAP.toWorld(x1, y1), b = MAP.toWorld(x2, y2);
  const min = V3(a.x - CELL / 2, 0, a.z - CELL / 2), max = V3(b.x + CELL / 2, 0, b.z + CELL / 2);
  const cells = [];
  for (let y = y1; y <= y2; y++) for (let x = x1; x <= x2; x++) if (MAP.walkable(x, y)) cells.push(MAP.toWorld(x, y));
  const center = min.clone().add(max).multiplyScalar(0.5); center.y = cells.length ? cells.reduce((q, c) => Math.min(q, c.y), 1e9) : 0; const w = max.x - min.x, d = max.z - min.z;
  // Visual: faint floor and a glowing line round it, in one colour that the state sets. Nothing stands up: the light walls it had hid enemies (Eliot, 2026-12-26).
  const grp = new THREE.Group(); grp.visible = false;
  const floorMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.2, depthWrite: false, fog: false });
  const edgeMat = new THREE.MeshBasicMaterial({ fog: false, transparent: true, opacity: 0.85 });
  // Drawn 0.25 m inside the hill's edge: hill edges sit on cell boundaries, exactly where wall and cover faces
  // are, and coplanar surfaces z-fight (that was the flicker). Polygon offset keeps the floor off the deck too.
  const terrain = MAP.T && !cells.every(c => c.y === center.y); if (MAP.T) grp.position.y = terrain ? 0 : center.y; let hole = false; for (let y = y1; y <= y2; y++) for (let x = x1; x <= x2; x++) if (!MAP.hasFloor(x, y)) hole = true;
  const ins = 0.25, iw = w - ins * 2, id = d - ins * 2;
  for (const m of [floorMat, edgeMat]) { m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -2; }
  if (terrain || (hole && h.cut)) hillShape(h.r, grp, floorMat, edgeMat); else {
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(iw, id), floorMat); floor.rotation.x = -Math.PI / 2; floor.position.set(center.x, 0.06, center.z); floor.renderOrder = 2; grp.add(floor);
  for (const [px, pz, len, rot] of [[center.x, min.z + ins, iw, 0], [center.x, max.z - ins, iw, 0], [min.x + ins, center.z, id, Math.PI / 2], [max.x - ins, center.z, id, Math.PI / 2]]) {
    const edge = new THREE.Mesh(new THREE.BoxGeometry(len + 0.2, 0.05, 0.2), edgeMat); edge.position.set(px, 0.08, pz); edge.rotation.y = rot; grp.add(edge);
  } }
  root.add(grp);
  return { name: h.name, num: i + 1, min, max, center, cells, w, d, grp, floorMat, edgeMat };
}
function clearZones(root) { for (const ch of [...root.children]) { root.remove(ch); ch.traverse(o => { o.geometry?.dispose?.(); }); } }

// Good places to watch the way someone comes along: near the route from one place to another, `near` to `far` metres before the end, something to stand behind,
// a view up the route. to: { min, max ...} (a zone: nobody stands in it). Up to 4: [{ p, look, s }]
function watchSpots(from, at, zone, near = 8, far = 22) {
  const route = (findPath(...nearestWalkable(...MAP.cellOf(from)), ...nearestWalkable(...MAP.cellOf(at))) || []).map(([x, y]) => MAP.toWorld(x, y)), len = [0]; for (let i = route.length - 1; i > 0; i--) len.push(len[len.length - 1] + Math.hypot(route[i].x - route[i - 1].x, route[i].z - route[i - 1].z));
  const back = m => { for (let k = 0; k < len.length; k++) if (len[k] >= m) return route[route.length - 1 - k]; return route[0] || from; };
  const edge = Math.max(zone.w, zone.d) / 2, q = back(edge + near), r = back(edge + far), [qx, qy] = MAP.cellOf(q), [rx, ry] = MAP.cellOf(r), L = [];
  for (const edgy of [false, true]) if (!L.length) for (let y = qy - 3; y <= qy + 3; y++) for (let x = qx - 3; x <= qx + 3; x++) {   // beside a drop only where there is nothing else
    if (!MAP.walkable(x, y) || (!edgy && VOID_NEAR[y * MAP.w + x])) continue; const p = MAP.toWorld(x, y); if (inHill({ pos: p }, zone)) continue;
    const cover = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => SOLID.includes(MAP.at(x + a, y + b)) || MAP.at(x + a, y + b) === 'c');
    L.push({ p, look: atFloor(r.x, 1.5, r.z), s: (cover ? 4 : 0) + (gridLOS(x, y, rx, ry) ? 5 : 0) - Math.hypot(x - qx, y - qy) });
  }
  L.sort((a, b) => b.s - a.s); const out = []; for (const c of L) if (out.length < 4 && out.every(o => o.p.distanceTo(c.p) > 4)) out.push(c);
  return out;
}
// One of them, kept for a while, away from teammates.
function takeSpot(bot, spots, zone, T, lo = 9, hi = 16) {
  const G = bot.guard; if (G && G.hill === zone && T < G.until) return { goal: G.g, hill: zone, look: G.look, anchor: true }; if (!spots.length) return null;
  const w = spots.map(c => ({ c, s: c.s + rand(0, 5) - bot.crowdAt(c.p, 4) * 12 })).sort((a, b) => b.s - a.s)[0].c;
  bot.guard = { g: w.p, look: w.look, hill: zone, until: T + rand(lo, hi) }; return { goal: w.p, hill: zone, look: w.look, anchor: true };
}
