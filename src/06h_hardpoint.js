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

function buildHills() {
  for (const ch of [...HP.root.children]) { HP.root.remove(ch); ch.traverse(o => { o.geometry?.dispose?.(); }); }
  HP.hills = (MAP_DEF.hills || []).map((h, i) => {
    const [x1, y1, x2, y2] = h.r, a = MAP.toWorld(x1, y1), b = MAP.toWorld(x2, y2);
    const min = V3(a.x - CELL / 2, 0, a.z - CELL / 2), max = V3(b.x + CELL / 2, 0, b.z + CELL / 2);
    const cells = [];
    for (let y = y1; y <= y2; y++) for (let x = x1; x <= x2; x++) if (MAP.walkable(x, y)) cells.push(MAP.toWorld(x, y));
    const center = min.clone().add(max).multiplyScalar(0.5), w = max.x - min.x, d = max.z - min.z;
    // Visual: faint floor, glowing edge strips and fading light walls, all one colour that the state sets.
    const grp = new THREE.Group(); grp.visible = false;
    const wallMat = new THREE.MeshBasicMaterial({ map: HP_FADE, transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
    const floorMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.1, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
    const edgeMat = new THREE.MeshBasicMaterial({ fog: false, transparent: true, opacity: 0.85 });
    const H = MAP.ceiling < 10 ? 2.4 : 3.2;
    // Drawn 0.25 m inside the hill's edge: hill edges sit on cell boundaries, exactly where wall and cover faces
    // are, and coplanar surfaces z-fight (that was the flicker). Polygon offset keeps the floor off the deck too.
    const ins = 0.25, iw = w - ins * 2, id = d - ins * 2;
    for (const m of [wallMat, floorMat, edgeMat]) { m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -2; }
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(iw, id), floorMat); floor.rotation.x = -Math.PI / 2; floor.position.set(center.x, 0.06, center.z); floor.renderOrder = 2; grp.add(floor);
    for (const [px, pz, len, rot] of [[center.x, min.z + ins, iw, 0], [center.x, max.z - ins, iw, 0], [min.x + ins, center.z, id, Math.PI / 2], [max.x - ins, center.z, id, Math.PI / 2]]) {
      const wall = new THREE.Mesh(new THREE.PlaneGeometry(len, H), wallMat); wall.position.set(px, H / 2 + 0.06, pz); wall.rotation.y = rot; wall.renderOrder = 3; grp.add(wall);
      const edge = new THREE.Mesh(new THREE.BoxGeometry(len + 0.2, 0.05, 0.2), edgeMat); edge.position.set(px, 0.08, pz); edge.rotation.y = rot; grp.add(edge);
    }
    HP.root.add(grp);
    return { name: h.name, num: i + 1, min, max, center, cells, w, d, grp, wallMat, floorMat, edgeMat };
  });
}
buildHills();

function inHill(e, h) { return !!h && e.pos.x >= h.min.x && e.pos.x <= h.max.x && e.pos.z >= h.min.z && e.pos.z <= h.max.z && e.pos.y < 6; }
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
    if (idx >= 0) { game.say(idx === 0 && t < HP_FIRST + 1 ? 'HARDPOINT ONLINE' : 'HARDPOINT MOVED', '#f4f6ff'); play2D('beep', 0.8, 1.3); }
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
    else if (owner === 0) game.say('HARDPOINT SECURED', '#22d3ff');
    else if (owner === 1) game.say(HP.owner === 0 || HP.contested ? 'HARDPOINT LOST' : 'ENEMY HAS THE HARDPOINT', '#ff3b4e');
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
      col = HP.contested ? '#ff8a2a' : HP.owner === 0 ? '#22d3ff' : HP.owner === 1 ? '#ff3b4e' : '#f4f6ff';   // nobody on it: white (contested is orange)
      wall = 0.36 + 0.06 * Math.sin(T * 1.6); floor = 0.1;
    } else { col = '#8a96bd'; wall = 0.1 + 0.05 * (0.5 + 0.5 * Math.sin(T * 2)); floor = 0.03; }   // next / locked hill: dim, pulsing slate
    hill.wallMat.color.set(col); hill.floorMat.color.set(col); hill.edgeMat.color.set(col);
    hill.wallMat.opacity = wall; hill.floorMat.opacity = floor;
  }
}

// ---------------------------------------------------------------- bots: playing the objective
// Roles per squad slot: most bots take and hold the hill; one "anchor" holds just outside it, on the side the
// enemy comes from, to catch them before they reach it. Near the end of a hill, bots that aren't on it rotate to
// the next one; the ones on it stay until the last few seconds ("scrap time").
const _hpV = V3();
function hpRole(bot) {
  const squad = ENTITIES.filter(e => !e.isPlayer && !e.inactive && e.team === bot.team).sort((a, b) => a.rosterIndex - b.rosterIndex);
  const i = squad.indexOf(bot); return i === 4 && bot.skill.hp.anchor ? 'anchor' : 'hill';   // Recruits all just run for the hill
}
// Where the enemy seems to be, from what this team knows (not their true positions); null if nothing recent.
function enemyCentroid(team) {
  const foes = knownEnemies(team, 8);
  if (!foes.length) return null;
  return foes.reduce((a, k) => a.add(k.p), V3()).multiplyScalar(1 / foes.length);
}
function hpObjective(bot) {
  if (!isHP() || !game.live || game.over || !HP.hills.length) return null;
  const T = gameTime, cur = activeHill();
  let hill = cur || HP.hills[0];
  const onCur = cur && inHill(bot, cur);
  const nx = nextHill();
  if (nx && cur && bot.skill.hp.early) {   // Recruits don't rotate early; they move when the hill does
    const lead = game.scores[bot.team] - game.scores[1 - bot.team];
    const enemyHolds = HP.owner === 1 - bot.team;
    if (!onCur || HP.left < (lead > 20 ? 2 : 4) || (enemyHolds && HP.left < 8)) hill = nx;   // rotate early
  }
  // Trained: leave for the next hill when you usually do (seconds left on the current one).
  if (nx && cur && bot.lvl === 'trained' && bot.skill.rotateAt != null) hill = onCur && HP.left >= bot.skill.rotateAt ? cur : nx;
  // Don't trickle into a held hill one at a time: outside an enemy-held hill with no teammate nearby, wait a few
  // seconds for someone to push with (unless the hill is about to rotate anyway).
  if (bot.v2 && bot.skill.hp.wait && hill === cur && !onCur && HP.owner === 1 - bot.team && HP.left > 15) {
    const edge = Math.max(hill.w, hill.d) / 2, dH = Math.hypot(bot.pos.x - hill.center.x, bot.pos.z - hill.center.z);
    const near = bot.mates().filter(m => Math.hypot(m.pos.x - hill.center.x, m.pos.z - hill.center.z) < edge + 16).length;
    if (dH < edge + 14 && dH > edge + 3 && near === 0) {
      if (!bot.waitT) bot.waitT = T;
      if (T - bot.waitT < 3.5) return { goal: bot.pos.clone(), hill, look: V3(hill.center.x, 1.5, hill.center.z), anchor: false, wait: true };
    } else if (near > 0) bot.waitT = 0;
  } else bot.waitT = 0;
  const role = hpRole(bot), ec = enemyCentroid(bot.team) || (bot.team === 0 ? V3(0, 0, -60) : V3(0, 0, 60));
  const toEnemy = _hpV.set(ec.x - hill.center.x, 0, ec.z - hill.center.z); if (toEnemy.lengthSq() < 1) toEnemy.set(0, 0, bot.team === 0 ? -1 : 1); toEnemy.normalize();
  const look = V3(hill.center.x + toEnemy.x * 30, 1.5, hill.center.z + toEnemy.z * 30);
  if (role === 'anchor' && hill === cur) {
    // Just outside the hill, between it and the enemy, offset to this anchor's side.
    const out = Math.max(hill.w, hill.d) / 2 + 7, side = (bot.rosterIndex % 2 ? 1 : -1) * 5;
    const g = V3(hill.center.x + toEnemy.x * out - toEnemy.z * side, 0, hill.center.z + toEnemy.z * out + toEnemy.x * side);
    const [gx, gy] = nearestWalkable(...MAP.cellOf(g)); MAP.toWorld(gx, gy, 0, g);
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
