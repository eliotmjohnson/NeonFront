// =====================================================================  game modes: Team Deathmatch and Hardpoint
// Hardpoint follows current Call of Duty rules:
//  - the first hill activates 20 s into the match, every hill lasts 60 s, then the next one in a fixed rotation
//  - 10 s before a rotation the next hill is revealed (locked) so both teams can set up on it
//  - 1 team point per second while only your team is inside; both teams inside = contested, nobody scores
//  - first to 250, or the higher score when the 10-minute clock runs out
const MODES = {
  tdm: { name: 'TEAM DEATHMATCH', limit: 75, length: 600, blurb: 'First to 75 kills' },
  hp: { name: 'HARDPOINT', limit: 250, length: 600, blurb: 'Hold the rotating hill · first to 250' },
};
const modeId = () => (MODES[settings.mode] ? settings.mode : 'tdm');
const isHP = () => game.mode === 'hp';
const HP_FIRST = 20, HP_LIFE = 60, HP_REVEAL = 10, HP_PTS = 10;   // HP_PTS: personal score per second on the hill

const HP = { hills: [], idx: -1, nextIdx: -1, left: 0, counts: [0, 0], acc: [0, 0], owner: -1, contested: false, lastSay: -100, root: new THREE.Group() };
scene.add(HP.root);

// Soft vertical fade for the hill's light walls (bright at the floor, gone by the top).
const HP_FADE = (() => {
  const c = document.createElement('canvas'); c.width = 4; c.height = 64; const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 64, 0, 0); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,255,255,.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 4, 64); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
})();

// A hill whose floor isn't level: the same look, laid over it cell by cell, with the light walls following the ground round its edge.
function hillShape([x1, y1, x2, y2], grp, wallMat, floorMat, edgeMat, H) {
  const F = [], E = [], U = [], L = [], quad = (A, a, b, c, d) => A.push(...a, ...b, ...c, ...a, ...c, ...d), ins = 0.25;
  for (let y = y1; y <= y2; y++) for (let x = x1; x <= x2; x++) {
    if (!MAP.hasFloor(x, y)) continue; const i = y * MAP.w + x, X = (x - MAP.w / 2) * CELL, Z = (y - MAP.h / 2) * CELL, at = (a, b, h) => { const px = X + a, pz = Z + b; return [px, planeAt(MAP.T, i, x, y, px, pz) + h, pz]; };
    const a0 = x === x1 ? ins : 0, a1 = x === x2 ? CELL - ins : CELL, b0 = y === y1 ? ins : 0, b1 = y === y2 ? CELL - ins : CELL; quad(F, at(a0, b0, 0.06), at(a0, b1, 0.06), at(a1, b1, 0.06), at(a1, b0, 0.06));
    for (const [on, p, q, nx, nz] of [[x === x1, [a0, b0], [a0, b1], 1, 0], [x === x2, [a1, b0], [a1, b1], -1, 0], [y === y1, [a0, b0], [a1, b0], 0, 1], [y === y2, [a0, b1], [a1, b1], 0, -1]]) if (on) {
      quad(E, at(...p, 0.06), at(...q, 0.06), at(...q, 0.06 + H), at(...p, 0.06 + H)); U.push(0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1); quad(L, at(...p, 0.1), at(...q, 0.1), at(q[0] + nx * 0.2, q[1] + nz * 0.2, 0.1), at(p[0] + nx * 0.2, p[1] + nz * 0.2, 0.1)); }
  }
  for (const [A, m, o] of [[F, floorMat, 2], [E, wallMat, 3], [L, edgeMat, 2]]) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(A, 3)); if (A === E) g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); m.side = THREE.DoubleSide; const q = new THREE.Mesh(g, m); q.renderOrder = o; grp.add(q); }
}
function buildHills() {
  for (const ch of [...HP.root.children]) { HP.root.remove(ch); ch.traverse(o => { o.geometry?.dispose?.(); }); }
  HP.hills = (MAP_DEF.hills || []).map((h, i) => {
    const [x1, y1, x2, y2] = h.r, a = MAP.toWorld(x1, y1), b = MAP.toWorld(x2, y2);
    const min = V3(a.x - CELL / 2, 0, a.z - CELL / 2), max = V3(b.x + CELL / 2, 0, b.z + CELL / 2);
    const cells = [];
    for (let y = y1; y <= y2; y++) for (let x = x1; x <= x2; x++) if (MAP.walkable(x, y)) cells.push(MAP.toWorld(x, y));
    const center = min.clone().add(max).multiplyScalar(0.5); center.y = cells.length ? cells.reduce((q, c) => Math.min(q, c.y), 1e9) : 0; const w = max.x - min.x, d = max.z - min.z;
    // Visual: faint floor, glowing edge strips and fading light walls, all one colour that the state sets.
    const grp = new THREE.Group(); grp.visible = false;
    const wallMat = new THREE.MeshBasicMaterial({ map: HP_FADE, transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
    const floorMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.1, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
    const edgeMat = new THREE.MeshBasicMaterial({ fog: false, transparent: true, opacity: 0.85 });
    const H = MAP.ceiling < 10 ? 2.4 : 3.2;
    // Drawn 0.25 m inside the hill's edge: hill edges sit on cell boundaries, exactly where wall and cover faces
    // are, and coplanar surfaces z-fight (that was the flicker). Polygon offset keeps the floor off the deck too.
    const terrain = MAP.T && !cells.every(c => c.y === center.y); if (MAP.T) grp.position.y = terrain ? 0 : center.y;
    const ins = 0.25, iw = w - ins * 2, id = d - ins * 2;
    for (const m of [wallMat, floorMat, edgeMat]) { m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -2; }
    if (terrain) hillShape(h.r, grp, wallMat, floorMat, edgeMat, H); else {
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(iw, id), floorMat); floor.rotation.x = -Math.PI / 2; floor.position.set(center.x, 0.06, center.z); floor.renderOrder = 2; grp.add(floor);
    for (const [px, pz, len, rot] of [[center.x, min.z + ins, iw, 0], [center.x, max.z - ins, iw, 0], [min.x + ins, center.z, id, Math.PI / 2], [max.x - ins, center.z, id, Math.PI / 2]]) {
      const wall = new THREE.Mesh(new THREE.PlaneGeometry(len, H), wallMat); wall.position.set(px, H / 2 + 0.06, pz); wall.rotation.y = rot; wall.renderOrder = 3; grp.add(wall);
      const edge = new THREE.Mesh(new THREE.BoxGeometry(len + 0.2, 0.05, 0.2), edgeMat); edge.position.set(px, 0.08, pz); edge.rotation.y = rot; grp.add(edge);
    } }
    HP.root.add(grp);
    return { name: h.name, num: i + 1, min, max, center, cells, w, d, grp, wallMat, floorMat, edgeMat };
  });
}
buildHills();

function inHill(e, h) { return !!h && e.pos.x >= h.min.x && e.pos.x <= h.max.x && e.pos.z >= h.min.z && e.pos.z <= h.max.z && e.pos.y < MAP.floorAt(e.pos.x, e.pos.z) + 6 && e.pos.y > MAP.floorAt(e.pos.x, e.pos.z) - 1; }
const activeHill = () => (HP.idx >= 0 ? HP.hills[HP.idx] : null);
const nextHill = () => (HP.nextIdx >= 0 ? HP.hills[HP.nextIdx] : null);
function resetHP() { HP.idx = -1; HP.nextIdx = -1; HP.left = 0; HP.acc = [0, 0]; HP.counts = [0, 0]; HP.owner = -1; HP.contested = false; HP.lastSay = -100; HP.prevKey = ''; for (const h of HP.hills) h.grp.visible = false; }

// Called every frame while the match is live.
function hpTick(dt) {
  const n = HP.hills.length; if (!n) return;
  const t = gameTime - game.start;
  let idx, left, nextIdx;
  if (t < HP_FIRST) { idx = -1; nextIdx = 0; left = HP_FIRST - t; }
  else { const k = Math.floor((t - HP_FIRST) / HP_LIFE); idx = k % n; left = HP_LIFE - ((t - HP_FIRST) % HP_LIFE); nextIdx = left <= HP_REVEAL ? (k + 1) % n : -1; }
  if (idx !== HP.idx) {
    HP.idx = idx; HP.owner = -1; HP.contested = false; HP.acc = [0, 0];
    if (idx >= 0) { game.say(idx === 0 && t < HP_FIRST + 1 ? 'HARDPOINT ONLINE' : 'HARDPOINT MOVED', '#f4f6ff'); play2D('beep', 1.3, 1.2); }
  }
  if (nextIdx >= 0 && HP.nextIdx < 0 && idx >= 0) game.say('HARDPOINT MOVING SOON', '#f4f6ff');
  HP.nextIdx = nextIdx; HP.left = left;
  const h = activeHill();
  HP.counts = [0, 0];
  for (const r of game.roster) { r.onHill = !!h && !r.ent.dead && inHill(r.ent, h); if (r.onHill) HP.counts[r.team]++; }
  const [a, b] = HP.counts, contested = a > 0 && b > 0, owner = contested ? -1 : a > 0 ? 0 : b > 0 ? 1 : -1;
  // Call-outs when control changes (from your team's point of view), throttled.
  if (h && (owner !== HP.owner || contested !== HP.contested) && gameTime - HP.lastSay > 2.5) {
    if (contested) game.say('HARDPOINT CONTESTED', '#ff9a3d');
    else if (owner === viewTeam()) game.say('HARDPOINT SECURED', '#22d3ff');
    else if (owner >= 0) game.say(HP.owner === viewTeam() || HP.contested ? 'HARDPOINT LOST' : 'ENEMY HAS THE HARDPOINT', '#ff3b4e');
    if (contested || owner >= 0) HP.lastSay = gameTime;
  }
  HP.owner = owner; HP.contested = contested;
  // Scoring: a point a second for whoever holds it alone.
  if (owner >= 0 && !game.over) {
    HP.acc[owner] += dt;
    while (HP.acc[owner] >= 1) {
      HP.acc[owner] -= 1; game.scores[owner]++;
      for (const r of game.roster) if (r.onHill && r.team === owner) { r.s += HP_PTS; r.ht = (r.ht || 0) + 1; if (r.player) game.hpTick = gameTime; }
      if (game.scores[owner] >= game.limit) { game.finish(false, owner); break; }
    }
  }
}

// Colours and looks of the hills each frame (also while dead or paused).
function hpVisuals(T) {
  const on = isHP() && game.state !== 'menu' && game.phase !== 'intro';
  const h = on ? activeHill() : null, nx = on ? (nextHill() || (HP.idx < 0 && game.live ? HP.hills[0] : null)) : null;
  for (const hill of HP.hills) {
    const vis = hill === h || hill === nx; hill.grp.visible = vis; if (!vis) continue;
    let col, wall, floor;
    if (hill === h) {
      col = HP.contested ? '#ff8a2a' : HP.owner === viewTeam() ? '#22d3ff' : HP.owner >= 0 ? '#ff3b4e' : '#f4f6ff';   // nobody on it: white (contested is orange)
      wall = 0.36 + 0.06 * Math.sin(T * 1.6); floor = 0.1;
    } else { col = '#8a96bd'; wall = 0.1 + 0.05 * (0.5 + 0.5 * Math.sin(T * 2)); floor = 0.03; }   // next / locked hill: dim, pulsing slate
    hill.wallMat.color.set(col); hill.floorMat.color.set(col); hill.edgeMat.color.set(col);
    hill.wallMat.opacity = wall; hill.floorMat.opacity = floor;
  }
}

// ---------------------------------------------------------------- bots: playing the objective
// Roles come from each bot's plan (06b_brain.js): most take and hold the hill; anchors hold just outside it, on the
// side the enemy comes from, to catch them before they reach it. Near the end of a hill, bots that aren't on it rotate to
// the next one; the ones on it stay until the last few seconds ("scrap time").
const _hpV = V3();
function hpRole(bot) {
  return bot.hpAnchor ? 'anchor' : 'hill';
}
// Where the enemy seems to be, from what this team knows (not their true positions); null if nothing recent.
function enemyCentroid(team) {
  const foes = knownEnemies(team, 8);
  if (!foes.length) return null;
  return foes.reduce((a, k) => a.add(k.p), V3()).multiplyScalar(1 / foes.length);
}
// A spot outside the hill with a clear view of p (an enemy on it), some cover beside it, 10-24 m away, not far from
// the bot and not on a teammate.
function clearingSpot(bot, hill, p) {
  const [px, py] = MAP.cellOf(p), [bx, by] = MAP.cellOf(bot.pos), R = Math.ceil(24 / CELL);
  let best = null, bs = -1e9;
  for (let y = Math.max(1, py - R); y < Math.min(MAP.h - 1, py + R); y++) for (let x = Math.max(1, px - R); x < Math.min(MAP.w - 1, px + R); x++) {
    if (!MAP.walkable(x, y) || VOID_NEAR[y * MAP.w + x]) continue;
    const c = MAP.toWorld(x, y), d = Math.hypot(c.x - p.x, c.z - p.z);
    if (d < 10 || d > 24 || (c.x >= hill.min.x - 1 && c.x <= hill.max.x + 1 && c.z >= hill.min.z - 1 && c.z <= hill.max.z + 1)) continue;
    if (!gridLOS(x, y, px, py) || (Math.hypot(c.x - bot.pos.x, c.z - bot.pos.z) > 6 && !gridLOS(bx, by, x, y))) continue;   // somewhere I can see from here, not a trip round the block
    const cover = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => SOLID.includes(MAP.at(x + a, y + b)) || MAP.at(x + a, y + b) === 'c');
    const s = (cover ? 4 : 0) - Math.abs(d - 16) * 0.25 - Math.hypot(c.x - bot.pos.x, c.z - bot.pos.z) * 0.2 - bot.crowdAt(c, 4) * 6 + Math.random();
    if (s > bs) { bs = s; best = c; }
  }
  return best;
}
function hpObjective(bot) {
  if (!isHP() || !game.live || game.over || !HP.hills.length) return null;
  const T = gameTime, cur = activeHill();
  let hill = cur || HP.hills[0];
  const onCur = cur && inHill(bot, cur);
  const nx = nextHill();
  if (nx && cur && bot.ab.sense > 0.3) {   // weaker players don't rotate early; they move when the hill does
    const lead = game.scores[bot.team] - game.scores[1 - bot.team];
    const enemyHolds = HP.owner === 1 - bot.team;
    if (bot.rotating === nx || !onCur || HP.left < (bot.P.leaveAt ?? (lead > 20 ? 2 : 4)) || (enemyHolds && HP.left < 8)) { hill = nx; bot.rotating = nx; }   // rotate early
  }
  if (hill !== nx) bot.rotating = null;
  // Don't trickle into a held hill one at a time: outside an enemy-held hill with no teammate nearby, wait a few
  // seconds for someone to push with (unless the hill is about to rotate anyway).
  if (bot.ab.sense > 0.55 && hill === cur && !onCur && HP.owner === 1 - bot.team && HP.left > 15) {
    const edge = Math.max(hill.w, hill.d) / 2, dH = Math.hypot(bot.pos.x - hill.center.x, bot.pos.z - hill.center.z);
    const near = bot.mates().filter(m => Math.hypot(m.pos.x - hill.center.x, m.pos.z - hill.center.z) < edge + 16).length;
    if (dH < edge + 14 && dH > edge + 3 && near === 0) {
      if (!bot.waitT) bot.waitT = T;
      if (T - bot.waitT < 3.5) return { goal: bot.pos.clone(), hill, look: atFloor(hill.center.x, 1.5, hill.center.z), anchor: false, wait: true };
    } else if (near > 0) bot.waitT = 0;
  } else bot.waitT = 0;
  // Enemies known to be on the hill: good players don't run in blind; they take a spot outside with a view of them
  // and pick them off first, then move in once it's clear (or time's running out).
  if (bot.ab.sense > 0.5 && hill === cur && !onCur && HP.left > 8) {
    const onHill = bot.myKnown(3).filter(k => k.p.x >= hill.min.x - 1 && k.p.x <= hill.max.x + 1 && k.p.z >= hill.min.z - 1 && k.p.z <= hill.max.z + 1);
    if (onHill.length) {
      const k = onHill[0];
      if (!bot.clearSpot || T > bot.clearSpot.until || (bot.clearSpot.p.distanceTo(k.p) > 6 && !lineClear(atFloor(bot.clearSpot.s.x, 1.6, bot.clearSpot.s.z), atFloor(k.p.x, 1.5, k.p.z)))) {
        // Keep a spot that still has a view of them.
        const old = bot.clearSpot && bot.clearSpot.s, keep = old && old.distanceTo(k.p) > 8 && old.distanceTo(k.p) < 26 && lineClear(atFloor(old.x, 1.6, old.z), atFloor(k.p.x, 1.5, k.p.z));
        let spot = keep ? old : clearingSpot(bot, hill, k.p);
        if (spot && bot.onward(spot) < -0.2 && spot.distanceTo(bot.pos) > 4) spot = null;   // it's behind me: not worth turning round for
        if (spot && !bot.clearSpot) botAct('hill', 'clear-from-outside');
        bot.clearSpot = spot ? { s: spot, p: k.p.clone(), until: T + 4 } : null;
      }
      if (bot.clearSpot) return { goal: bot.clearSpot.s, hill, look: atFloor(k.p.x, 1.5, k.p.z), anchor: false, clearing: true };
    }
  }
  const role = hpRole(bot), ec = enemyCentroid(bot.team) || (bot.team === 0 ? V3(0, 0, -60) : V3(0, 0, 60));
  const toEnemy = _hpV.set(ec.x - hill.center.x, 0, ec.z - hill.center.z); if (toEnemy.lengthSq() < 1) toEnemy.set(0, 0, bot.team === 0 ? -1 : 1); toEnemy.normalize();
  const look = atFloor(hill.center.x + toEnemy.x * 30, 1.5, hill.center.z + toEnemy.z * 30);
  if (role === 'anchor' && hill === cur) {
    // Just outside the hill, between it and the enemy, offset to this anchor's side.
    const out = Math.max(hill.w, hill.d) / 2 + 7, side = (bot.rosterIndex % 2 ? 1 : -1) * 5;
    const g = V3(hill.center.x + toEnemy.x * out - toEnemy.z * side, 0, hill.center.z + toEnemy.z * out + toEnemy.x * side);
    const [gx, gy] = nearestWalkable(...MAP.cellOf(g)); MAP.toWorld(gx, gy, 0, g);
    // Settle there: the enemy's direction shifts all the time, the guard spot shouldn't.
    const G = bot.guard; if (G && G.hill === hill && T < G.until && G.g.distanceTo(g) < 16) return { goal: G.g, hill, look, anchor: true };
    bot.guard = { g: g.clone(), hill, until: T + 9 };
    return { goal: g, hill, look, anchor: true };
  }
  // A cell inside the hill that's not already taken by a teammate; reshuffled every so often so holders don't stand still.
  if (bot.hpHill !== hill || !bot.hpCell || T > bot.hpCellUntil) {
    let best = null, bs = -1e9;
    for (const c of hill.cells) {
      let s = rand(0, 4) - bot.crowdAt(c, 4) * 10;
      s -= Math.hypot(c.x - bot.pos.x, c.z - bot.pos.z) * 0.08;
      // Prefer spots next to something solid (cover inside the hill).
      const [cx, cy] = MAP.cellOf(c); if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => SOLID.includes(MAP.at(cx + a, cy + b)))) s += 3;
      if (s > bs) { bs = s; best = c; }
    }
    bot.hpHill = hill; bot.hpCell = best ? best.clone() : hill.center.clone(); bot.hpCellUntil = T + rand(5, 10);
  }
  return { goal: bot.hpCell, hill, look, anchor: false };
}
// Objective score for a spawn spot: near enough to get back into the fight, never on or right beside the hill.
function hpSpawnScore(p) {
  if (!isHP()) return 0;
  const h = activeHill() || nextHill() || HP.hills[0]; if (!h) return 0;
  const d = Math.hypot(p.x - h.center.x, p.z - h.center.z), edge = Math.max(h.w, h.d) / 2;
  if (d < edge + 6) return -60;
  return d < 48 ? 10 - Math.abs(d - (edge + 22)) * 0.35 : -(d - 48) * 0.5;
}
