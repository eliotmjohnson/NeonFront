
// =====================================================================  android bots
const BOT_MAT = {
  armor: new THREE.MeshStandardMaterial({ color: 0x1c2029, metalness: 0.8, roughness: 0.35, envMapIntensity: 0.5 }),
  plate: new THREE.MeshStandardMaterial({ color: 0x434957, metalness: 0.7, roughness: 0.3 }),
  joint: new THREE.MeshStandardMaterial({ color: 0x0c0d11, metalness: 0.6, roughness: 0.5 }),
  neon: [neonMat(TEAM_COLOR[0], 3.5), neonMat(TEAM_COLOR[1], 3.5)],
  dead: new THREE.MeshBasicMaterial({ color: 0x15161a }),
};
const botCyl = new THREE.CylinderGeometry(0.5, 0.5, 1, 14);
const DEBRIS = [];

function buildBotModel(team) {
  const g = new THREE.Group(), root = new THREE.Group(); root.position.y = 0.96; g.add(root);
  const parts = [];
  // (forward, right, up) in centimetres, matching the Unreal model; pitch/yaw in degrees.
  const part = (parent, geo, mat, [f, r, u], [sf, sr, su], pitch = 0, yaw = 0, along = false) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(r / 100, u / 100, -f / 100);
    if (along) { m.scale.set(sr / 100, sf / 100, su / 100); m.rotation.x = Math.PI / 2; }
    else { m.scale.set(sr / 100, su / 100, sf / 100); m.rotation.set(THREE.MathUtils.degToRad(pitch), THREE.MathUtils.degToRad(-yaw), 0, 'YXZ'); }
    m.castShadow = true; parent.add(m); parts.push(m); return m;
  };
  const N = BOT_MAT.neon[team];
  const hipL = new THREE.Group(), hipR = new THREE.Group();
  hipL.position.set(-0.13, -0.12, 0); hipR.position.set(0.13, -0.12, 0); root.add(hipL, hipR);
  for (const hip of [hipL, hipR]) { part(hip, unitBox, BOT_MAT.armor, [0, 0, -40], [15, 14, 78]); part(hip, unitBox, BOT_MAT.joint, [5, 0, -81], [24, 14, 6]); }
  part(root, unitBox, BOT_MAT.joint, [0, 0, -6], [26, 36, 14]);
  part(root, unitBox, BOT_MAT.armor, [0, 0, 26], [30, 44, 48]);
  part(root, unitBox, BOT_MAT.plate, [14, 0, 32], [6, 36, 30]);
  part(root, unitBox, N, [17.5, 0, 38], [1.5, 22, 3]);
  part(root, unitBox, BOT_MAT.joint, [-21, 0, 30], [14, 34, 40]);
  part(root, botCyl, N, [-26, -10, 8], [8, 8, 8]);
  part(root, botCyl, N, [-26, 10, 8], [8, 8, 8]);
  part(root, unitBox, BOT_MAT.plate, [0, -27, 48], [18, 14, 10]);
  part(root, unitBox, BOT_MAT.plate, [0, 27, 48], [18, 14, 10]);
  part(root, botCyl, BOT_MAT.joint, [0, 0, 55], [10, 10, 10]);
  part(root, unitBox, BOT_MAT.armor, [2, 0, 71], [24, 22, 22]);
  part(root, unitBox, N, [14.5, 0, 73], [2, 18, 6]);
  part(root, botCyl, BOT_MAT.joint, [-6, 8, 89], [14, 1.5, 1.5]);
  const shL = new THREE.Group(), shR = new THREE.Group();
  shL.position.set(-0.27, 0.42, -0.02); shR.position.set(0.27, 0.42, -0.02); root.add(shL, shR);
  part(shL, unitBox, BOT_MAT.armor, [14, 6, -10], [34, 11, 11], -20, 20);
  part(shR, unitBox, BOT_MAT.armor, [14, -4, -10], [34, 11, 11], -20, -12);
  // The carbine lives in its own group so it can be raised to the eye when aiming down sights.
  const gun = new THREE.Group(); root.add(gun);
  part(gun, unitBox, BOT_MAT.joint, [34, 8, 26], [46, 7, 10]);
  part(gun, botCyl, BOT_MAT.joint, [62, 8, 28], [14, 3, 3], 0, 0, true);
  part(gun, unitBox, N, [34, 11.8, 27], [30, 0.6, 1.4]);
  part(gun, unitBox, N, [24, 8, 32.5], [4, 2.4, 2.4]);     // optic
  scene.add(g);
  return { group: g, root, hipL, hipR, shL, shR, gun, parts, muzzle: V3(0.08, 0.28, -0.70), muzzleBase: V3(0.08, 0.28, -0.70) };
}

// Difficulty: reaction time window (s), base aim error (deg), chance to go for the head.
// Movement skills scale too: bunny hopping, sliding, double jumps (thruster boost), how wide they flank,
// how often they think, when they take cover, grenade use, hearing and pace.
const DIFFICULTY = {
  recruit: { ads: { raise: 0.45, range: 18, bias: 0.5 }, perch: 0.08, react: [0.55, 0.8], err: 3.2, head: 0.1, think: 0.28, bhop: 0, slide: 0, dbl: 0, flank: 0.35, cover: 40, coverReload: false, nade: 0.15, hear: 0.7, pace: 0.92, hp: { anchor: false, early: false, nade: false, wait: false, respond: false }, turn: 5.5, track: 6, lead: 0, tact: 0, pos: 0 },
  regular: { ads: { raise: 0.3, range: 14, bias: 0.8 }, perch: 0.3, react: [0.28, 0.42], err: 1.7, head: 0.22, think: 0.15, bhop: 0.25, slide: 0.35, dbl: 0.25, flank: 0.75, cover: 55, coverReload: true, nade: 0.35, hear: 1, pace: 1, hp: { anchor: true, early: true, nade: true, wait: false, respond: true }, turn: 8, track: 9, lead: 0.05, tact: 2, pos: 0.5 },
  veteran: { ads: { raise: 0.2, range: 11, bias: 0.95 }, perch: 0.6, react: [0.16, 0.26], err: 1.05, head: 0.32, think: 0.09, bhop: 0.7, slide: 0.8, dbl: 0.6, flank: 1.15, cover: 70, coverReload: true, nade: 0.5, hear: 1.4, pace: 1.06, hp: { anchor: true, early: true, nade: true, wait: true, respond: true }, turn: 10.5, track: 13, lead: 0.1, tact: 4, pos: 1 },
  // Master: near-human-pro reflexes and aim, constant movement tech, flanks wide, hears everything nearby.
  master: { ads: { raise: 0.12, range: 9, bias: 1 }, perch: 0.5, react: [0.09, 0.14], err: 0.55, head: 0.45, think: 0.06, bhop: 0.9, slide: 0.95, dbl: 0.8, flank: 1.35, cover: 78, coverReload: true, nade: 0.65, hear: 1.8, pace: 1.1, hp: { anchor: true, early: true, nade: true, wait: true, respond: true }, turn: 14, track: 24, lead: 0.12, tact: 5, pos: 1 },
};
const SOLID = '#HPmLW';
// Skill fields added in the AI review: turn (max turn speed, rad/s), track (how fast the aim point follows a moving
// target: lower = lags behind strafes), lead (how far ahead of a moving target it aims, s), tact (how hard paths
// avoid known enemy sightlines), pos (chance to pick a fighting position with cover instead of strafing in the open).
const AI_V2 = [true, true];   // per team; the A/B test switches one side back to the old brain
const AI_SEARCH = [true, true];   // per team: hold-or-push decisions after losing sight, measured callouts (A/B switch)
// How likely each level is to hold the angle (wait for a re-peek) rather than chase, before the situation adjusts it.
const HOLD_BIAS = { recruit: 0.1, regular: 0.3, veteran: 0.45, master: 0.5 };

// ---------------------------------------------------------------- team knowledge
// What each team knows about enemy positions: last place a teammate saw (or heard / got shot by) each enemy.
// Bots plan with this instead of the enemies' true positions.
const TEAM_INTEL = [new Map(), new Map()];
function noteEnemy(team, e, p = e.pos) { TEAM_INTEL[team].set(e, { p: p.clone(), t: gameTime }); }
// An unseen attacker's position as a person would judge it from a hit: correct direction, distance off by up to ~30%.
function roughGuess(from, actual) {
  const dx = actual.x - from.x, dz = actual.z - from.z, d = Math.hypot(dx, dz) || 1, k = rand(0.7, 1.3), side = rand(-0.12, 0.12) * d;
  return V3(from.x + dx * k - dz / d * side, actual.y, from.z + dz * k + dx / d * side);
}
// Minimap parity: what the player's radar shows is what each team's bots get. Unsuppressed fire pings the shooter
// for the other team; an active recon drone sweeps every enemy every 1.5 s. Called once per frame.
const _pingT = [-9, -9];
function teamPings() {
  // Only a fresh shot pings, at the shooter's position then (a shot fired right before dying must not ping
  // the shooter's respawn spot 3 s later).
  for (const e of ENTITIES) if (e.lastFire > (e.pingNoted ?? -9)) { e.pingNoted = e.lastFire; if (!e.dead && gameTime - e.lastFire < 0.25) noteEnemy(1 - e.team, e); }
  for (const team of [0, 1]) if (game.reconActive(team) && gameTime - _pingT[team] >= 1.5) {
    _pingT[team] = gameTime; for (const e of ENTITIES) if (!e.dead && e.team !== team) noteEnemy(team, e);
  }
}
function knownEnemies(team, maxAge = 4) {
  const out = []; for (const [e, k] of TEAM_INTEL[team]) if (!e.dead && gameTime - k.t < maxAge) out.push(k); return out;
}
// Danger grid: cells a known enemy can see (cheap cell-by-cell line of sight through tall cells), refreshed twice
// a second per team. Paths cost more through danger so bots route around open sightlines (Killzone-style
// tactical path-finding), and they avoid picking fighting spots exposed to a second enemy.
const DANGER = [null, null], _dangerT = [-9, -9];
const T_safe = bot => gameTime >= bot.fleeUntil;   // fleeing a grenade: shortest way out, no detours
function cellBlocksSight(x, y) { const h = HEIGHTS[MAP.at(x, y)]; return h !== undefined && h >= 1.8; }
function gridLOS(x0, y0, x1, y1) {
  let dx = Math.abs(x1 - x0), dy = Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1, err = dx - dy, x = x0, y = y0;
  while (x !== x1 || y !== y1) {
    const e2 = err * 2; if (e2 > -dy) { err -= dy; x += sx; } if (e2 < dx) { err += dx; y += sy; }
    if ((x !== x1 || y !== y1) && cellBlocksSight(x, y)) return false;
  }
  return true;
}
function dangerGrid(team) {
  if (DANGER[team] && gameTime - _dangerT[team] < 0.5 && DANGER[team].length === MAP.w * MAP.h) return DANGER[team];
  const W = MAP.w, g = DANGER[team] && DANGER[team].length === W * MAP.h ? DANGER[team].fill(0) : new Float32Array(W * MAP.h);
  for (const k of knownEnemies(team, 5)) {
    const [ex, ey] = MAP.cellOf(k.p), R = 16;
    for (let y = Math.max(0, ey - R); y <= Math.min(MAP.h - 1, ey + R); y++) for (let x = Math.max(0, ex - R); x <= Math.min(W - 1, ex + R); x++) {
      if (!MAP.walkable(x, y)) continue;
      const d = Math.hypot(x - ex, y - ey); if (d > R) continue;
      if (gridLOS(ex, ey, x, y)) g[y * W + x] += 1 - d / (R + 4);
    }
  }
  DANGER[team] = g; _dangerT[team] = gameTime; return g;
}

const BOT_STATS = { hop: 0, slide: 0, dbl: 0, perch: 0, perchFail: 0 };
// High ground: the tops of the 2.5 m platforms, each with a ground cell beside it to jump up from.
const PERCHES = [];
// Cells within two cells (~6 m) of the open void: no trick movement there.
let VOID_NEAR = new Uint8Array(1);
function rebuildBotMapData() {
  PERCHES.length = 0;
  for (let y = 0; y < MAP.h; y++) for (let x = 0; x < MAP.w; x++) {
    if (MAP.at(x, y) !== 'P') continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      if (!MAP.walkable(x + dx, y + dy) || MAP.at(x + dx, y + dy) === 'j') continue;
      PERCHES.push({ top: MAP.toWorld(x, y, 2.5), from: MAP.toWorld(x + dx, y + dy, 0) });
    }
  }
  VOID_NEAR = new Uint8Array(MAP.w * MAP.h);
  for (let y = 0; y < MAP.h; y++) for (let x = 0; x < MAP.w; x++) if (MAP.at(x, y) === '~') for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const X = x + dx, Y = y + dy; if (X >= 0 && Y >= 0 && X < MAP.w && Y < MAP.h) VOID_NEAR[Y * MAP.w + X] = 1; }
}
rebuildBotMapData();
function nearVoid(wx, wz) { const x = Math.floor(MAP.gx(wx)), y = Math.floor(MAP.gy(wz)); return x < 0 || y < 0 || x >= MAP.w || y >= MAP.h || VOID_NEAR[y * MAP.w + x] === 1; }

class Bot extends Combatant {
  constructor(team, name) {
    super(team, name);
    this.grenades = 1;
    this.model = null;
  }
  spawn(pos, yaw) {
    // Varied: each bot keeps the level it rolled at the start of the match (see game.reset).
    const lvl = settings.difficulty === 'varied' ? this.variedLevel || 'regular' : settings.difficulty;
    const D = lvl === 'trained' ? trainedSkill() : DIFFICULTY[lvl] || DIFFICULTY.regular;
    Object.assign(this, { dead: false, health: 100, lastDamage: -100, reloading: false, grenades: 1, nextFire: 0, nextMelee: 0, nextThrow: 0, switchReady: 0 });
    this.give([WEAPONS.carbine]);
    this.pos.copy(pos); this.vel.set(0, 0, 0); this.yaw = yaw; this.pitch = 0; this.onGround = true;
    Object.assign(this, { state: 'roam', target: null, lastAttacker: null, acquired: 0, lastKnown: V3(), lastKnownT: -100, aim: V3(), aimHead: false,
      path: [], pathIdx: 0, pathGoal: V3(1e9, 0, 0), nextThink: gameTime + rand(0, 0.25), nextRepath: 0, strafe: 1, nextStrafe: 0, still: false, burst: 0, nextBurst: 0,
      stuck: 0, walk: 0, stepPos: true, nextGrenade: gameTime + rand(4, 10), fleeUntil: -1, fleeFrom: V3(), focus: null, flashT: -1,
      cover: null, coverUntil: 0, nextCoverTry: 0, flank: rand(-1, 1), lostSight: -100,
      reaction: rand(...D.react), aimErr: D.err * rand(0.85, 1.2), headChance: D.head, wish: V3(), wishSpeed: 0,
      skill: D, lvl, v2: AI_V2[this.team], smartSearch: AI_SEARCH[this.team], search: null, ownContactT: -100, lastSeen: null, respondTo: null, aimP: null, blockedT: 0, nextPos: 0, fightPos: null, adsA: 0, adsWant: false, nextAdsThink: 0, perch: null, nextPerchTry: gameTime + rand(3, 8), slideUntil: -1, nextSlide: 0, nextHop: 0, boostUsed: false, height: 1.85, stance: 'stand', proneUntil: 0, tSprint: false, pC: 0, pP: 0 });
    this.nnS = null;   // Trained (neural): fresh memory each life
    if (!this.model) this.model = buildBotModel(this.team);
    this.model.group.visible = true;
    this.syncModel(0);
  }
  aimDir(out = V3()) {
    if (this.target && (this.state === 'engage' || this.state === 'cover')) return out.subVectors(this.aim, this.eyePos(tmpV)).normalize();
    return dirFrom(this.yaw, this.pitch, out);
  }
  muzzlePos(out = V3()) { this.model.group.updateMatrixWorld(true); return this.model.root.localToWorld(out.copy(this.model.muzzle)); }
  spreadDeg() {
    const engaged = gameTime - this.acquired - this.reaction;
    let e = this.aimErr * lerp(2, 1, clamp(engaged / 1.2, 0, 1));
    if (this.target) e += Math.hypot(this.target.vel.x, this.target.vel.z) / 6 * (this.v2 ? 0.45 : 0.9);
    e += Math.hypot(this.vel.x, this.vel.z) / 5 * 0.5;
    // Aimed in: much tighter. Hip fire at range: a bit looser.
    const d = this.target ? Math.hypot(this.target.pos.x - this.pos.x, this.target.pos.z - this.pos.z) : 0;
    e *= lerp(d > this.skill.ads.range ? 1.2 : 1, 0.42, this.adsA);
    return e;
  }
  onFired() { this.flashT = gameTime; }
  onShieldHit() { glowAt(this.eyePos(V3()).setY(this.pos.y + 1.1), TEAM_COLOR[this.team], 1.3, 0.12, 3); }
  onDamaged(amount, source) {
    if (!source || source === this || source.team === this.team) return;   // own frag / teammate: not enemy information
    this.lastAttacker = source;
    // Seen: exact. Unseen: like a damage indicator, the right direction but only a rough distance/offset.
    const est = this.canSee(source) ? source.pos.clone() : roughGuess(this.pos, source.pos);
    this.lastKnown.copy(est); this.lastKnownT = gameTime; this.shareIntel(est); noteEnemy(this.team, source, est);
    if (!this.target) this.nextThink = gameTime + 0.05;
  }
  shareIntel(p) { const i = game.intel[this.team]; i.p.copy(p); i.t = gameTime; }
  onDeath(killer) {
    if (killer && killer.team !== this.team && killer !== this) { const est = this.canSee(killer) ? killer.pos.clone() : roughGuess(this.pos, killer.pos); this.shareIntel(est); noteEnemy(this.team, killer, est); }
    const dir = this.lastShotDir.clone();
    this.model.group.updateMatrixWorld(true);
    for (const m of this.model.parts) {
      const d = new THREE.Mesh(m.geometry, m.material.isMeshBasicMaterial ? BOT_MAT.dead : m.material);
      m.matrixWorld.decompose(d.position, d.quaternion, d.scale);
      d.castShadow = true; scene.add(d);
      DEBRIS.push({ m: d, v: dir.clone().multiplyScalar(3.8).add(V3(rand(-1.8, 1.8), rand(1.5, 4), rand(-1.8, 1.8))), w: V3(rand(-8, 8), rand(-8, 8), rand(-8, 8)), t: 0 });
    }
    this.model.group.visible = false;
    const c = V3(this.pos.x, this.pos.y + 1, this.pos.z);
    explosionFx(c, TEAM_COLOR[this.team], 0.8);
    playAt('explode', c, 1, rand(0.9, 1.1), 110);
  }

  // ---------------------------------------------------------------- perception
  canSee(o) {
    const eye = this.eyePos(V3());
    return lineClear(eye, V3(o.pos.x, o.pos.y + o.eye - 0.1, o.pos.z)) || lineClear(eye, V3(o.pos.x, o.pos.y + Math.min(1.0, o.height - 0.15), o.pos.z));
  }
  findTarget() {
    const cosHalf = Math.cos(THREE.MathUtils.degToRad(80)), fwd = dirFrom(this.yaw, 0);
    let best = null, bestScore = 1e9;
    for (const o of ENTITIES) {
      if (o === this || o.dead || o.team === this.team) continue;
      const to = V3().subVectors(o.pos, this.pos), dist = to.length();
      if (dist > 80) continue;
      to.y = 0; to.normalize();
      const inFov = fwd.dot(to) > cosHalf, attacker = o === this.lastAttacker && gameTime - this.lastDamage < 3;
      // Outside the field of view you only notice someone you can hear (footsteps, gunfire) or who is shooting you.
      const sp = Math.hypot(o.vel.x, o.vel.z), firing = gameTime - (o.lastFire ?? -9) < 0.5;
      const heard = (dist < 14 && sp > 2.5) || (dist < 9 && sp > 1.2) || (firing && dist < 30);
      if (!inFov && !(attacker || heard || o === this.target)) continue;
      if (!this.canSee(o)) continue;
      let score = dist - (o === this.target ? 12 : 0) - (attacker ? 10 : 0) - (o.health < 50 ? 4 : 0);
      // Threat first: someone looking (and shooting) at you matters more than someone who hasn't seen you.
      if (this.v2) {
        const look = o.aimDir ? o.aimDir(V3()) : dirFrom(o.yaw, o.pitch || 0), back = V3(this.pos.x - o.pos.x, 0, this.pos.z - o.pos.z).normalize();
        const facing = look.x * back.x + look.z * back.z;
        if (facing > 0.92) score -= gameTime - (o.lastFire ?? -9) < 0.6 ? 9 : 5;
      }
      if (score < bestScore) { bestScore = score; best = o; }
    }
    return best;
  }
  listen() {
    for (const o of ENTITIES) {
      if (o.team === this.team || o.dead) continue;
      const d = o.pos.distanceTo(this.pos);
      const H = this.skill ? this.skill.hear : 1, loud = gameTime - o.lastFire < 1 && d < 50 * H, steps = d < 15 * H && Math.hypot(o.vel.x, o.vel.z) > 2.5 && o.onGround;
      if (loud || steps) { this.lastKnown.copy(o.pos); this.lastKnownT = gameTime - 1; noteEnemy(this.team, o); return true; }
    }
    return false;
  }
  findDanger() {
    for (const g of GRENADES) if ((g.team !== this.team || g.thrower === this) && g.timeLeft < 1.9 && g.pos.distanceTo(this.pos) < GREN_RADIUS + 0.8) return g.pos;
    for (const s of STRIKES) if (s.team !== this.team && Math.hypot(s.target.x - this.pos.x, s.target.z - this.pos.z) < s.dangerRadius + 2) return s.target;
    return null;
  }
  // ---------------------------------------------------------------- squad spacing
  // Bots spread out like a real squad: each takes its own lane when pushing, picks goals away from teammates,
  // doesn't share cover spots, and steers apart when it gets too close to a teammate.
  mates() { return ENTITIES.filter(e => !e.dead && e.team === this.team && e !== this); }
  // Stable lane per bot: -1 (left), 0 (centre), +1 (right), ... based on its place in the squad.
  lane() {
    const squad = ENTITIES.filter(e => !e.isPlayer && e.team === this.team).sort((a, b) => a.rosterIndex - b.rosterIndex);
    const i = squad.indexOf(this), L = [0, -1, 1, -2, 2];
    return L[i % L.length] ?? 0;
  }
  crowdAt(p, r) { let n = 0; for (const m of this.mates()) { if (Math.hypot(m.pos.x - p.x, m.pos.z - p.z) < r) n++; if (!m.isPlayer && m.pathGoal && Math.hypot(m.pathGoal.x - p.x, m.pathGoal.z - p.z) < r) n += 0.6; } return n; }
  // A nearby cell, next to something solid, that the threat can't see from where it stands.
  findCover(threat) {
    const [cx, cy] = MAP.cellOf(this.pos), eye = V3(threat.x, threat.y + 1.6, threat.z);
    let best = null, bestScore = 1e9;
    for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
      const x = cx + dx, y = cy + dy;
      if (!MAP.walkable(x, y)) continue;
      if (![[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => SOLID.includes(MAP.at(x + a, y + b)))) continue;
      const p = MAP.toWorld(x, y);
      const dEnemy = Math.hypot(p.x - threat.x, p.z - threat.z);
      if (dEnemy < 5) continue;
      if (lineClear(eye, V3(p.x, 1.5, p.z)) || lineClear(eye, V3(p.x, 0.9, p.z))) continue;
      // Don't pile into a teammate's cover spot.
      let taken = false; for (const m of this.mates()) if ((m.cover && Math.hypot(m.cover.x - p.x, m.cover.z - p.z) < 3.5) || Math.hypot(m.pos.x - p.x, m.pos.z - p.z) < 2.5) taken = true;
      if (taken) continue;
      const score = Math.hypot(p.x - this.pos.x, p.z - this.pos.z) + Math.max(0, 12 - dEnemy) * 0.6;
      if (score < bestScore) { bestScore = score; best = p; }
    }
    return best;
  }
  // Lost sight of the enemy we were fighting: hold the angle and wait for them to peek again, or push after them?
  // Holding is likelier when we're hurt, when they were winning the duel against us, and at higher skill;
  // pushing is likelier when they're weak (finish them), when a teammate is with us, or when they were running away.
  decideSearch(T) {
    const L = this.lastSeen; if (!L || T - L.t > 1.5) return;
    let p = HOLD_BIAS[this.lvl] ?? 0.3;
    if (this.health < 60) p += 0.3;
    if (L.shooting) p += 0.15;
    if (L.hp < 50) p -= 0.4;
    const away = L.vel.lengthSq() > 4 && (L.vel.x * (L.p.x - this.pos.x) + L.vel.z * (L.p.z - this.pos.z)) > 0;
    if (away) p -= 0.25;
    if (this.mates().some(m => Math.hypot(m.pos.x - this.pos.x, m.pos.z - this.pos.z) < 12)) p -= 0.15;
    if (this.lvl === 'trained') {   // Trained (neural): how often you move forward vs hold or back off in a spot like this
      const q = nnPushChance(this); if (q !== null) p = 1 - q;
    }
    // Hardpoint: the hill is the job. Hill players hold their angle from the hill instead of chasing; the anchor only
    // chases someone heading toward the hill (to stop them getting on it), otherwise it holds the approach.
    const h = isHP() ? activeHill() : null;
    if (h) {
      const anchor = this.obj && this.obj.anchor, pred = this.predictedSpot(T), dH = Math.hypot(pred.x - h.center.x, pred.z - h.center.z);
      if (!anchor || dH > Math.max(h.w, h.d) / 2 + 14) p = 1; else p -= 0.2;
    }
    if (Math.random() < clamp(p, 0.05, h ? 1 : 0.85)) this.search = { mode: 'hold', at: L.p.clone(), until: T + rand(1.5, 3.5) * (0.8 + (HOLD_BIAS[this.lvl] ?? 0.3)) };
    else { this.search = { mode: 'push', at: this.predictedSpot(T) }; this.lastKnown.copy(this.search.at); }
  }
  // Where they probably are now: last seen position carried along their last direction (a few metres at most),
  // snapped to open floor. Smarter bots read the movement; Recruits just go to where they last saw you.
  predictedSpot(T) {
    const L = this.lastSeen; if (!L) return this.lastKnown.clone();
    const k = this.lvl === 'recruit' ? 0 : Math.min(1.2, T - L.t + 0.6);
    const g = L.p.clone().addScaledVector(L.vel, k); const off = g.clone().sub(L.p); if (off.length() > 6) g.copy(L.p).add(off.setLength(6));
    const [x, y] = nearestWalkable(...MAP.cellOf(g)); return MAP.toWorld(x, y, L.p.y);
  }
  // Killzone-style position picking for a fight: a nearby spot you can shoot the target from, near your preferred
  // range, next to something solid (ideally low cover facing them), not exposed to other known enemies, not crowded.
  findFightPos(nt) {
    const [cx, cy] = MAP.cellOf(this.pos), te = V3(nt.pos.x, nt.pos.y + 1.4, nt.pos.z), want = this.skill.ads.range * 1.4, W = MAP.w;
    const danger = dangerGrid(this.team), [tx, ty] = MAP.cellOf(nt.pos);
    let best = null, bs = -1e9;
    for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
      const x = cx + dx, y = cy + dy; if (!MAP.walkable(x, y)) continue;
      const p = MAP.toWorld(x, y); if (nearVoid(p.x, p.z)) continue;
      const dE = Math.hypot(p.x - nt.pos.x, p.z - nt.pos.z); if (dE < 6) continue;
      let s = -Math.abs(dE - want) * 0.5 - Math.hypot(p.x - this.pos.x, p.z - this.pos.z) * 0.7 - this.crowdAt(p, 3) * 10 - danger[y * W + x] * 5;
      const sx = Math.sign(tx - x), sy = Math.sign(ty - y);
      if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => SOLID.includes(MAP.at(x + a, y + b)))) s += 7;
      if (MAP.at(x + sx, y) === 'c' || MAP.at(x, y + sy) === 'c') s += 6;   // low cover between us: shoot over it
      if (s <= bs) continue;
      if (!lineClear(V3(p.x, 1.5, p.z), te)) continue;                    // must be able to shoot from there
      bs = s; best = p;
    }
    return best;
  }
  walkLine(a, b) {
    const dx = b.x - a.x, dz = b.z - a.z, len = Math.hypot(dx, dz), n = Math.ceil(len / 0.4);
    if (!len) return true;
    const px = -dz / len * 0.4, pz = dx / len * 0.4;
    for (let i = 0; i <= n; i++) {
      const x = a.x + dx * i / n, z = a.z + dz * i / n;
      for (const s of [0, 1, -1]) if (!MAP.walkable(Math.floor(MAP.gx(x + px * s)), Math.floor(MAP.gy(z + pz * s)))) return false;
    }
    return true;
  }
  pathTo(goal) {
    this.pathGoal.copy(goal); this.path = []; this.pathIdx = 0;
    const [sx, sy] = nearestWalkable(...MAP.cellOf(this.pos)), [gx, gy] = nearestWalkable(...MAP.cellOf(goal));
    // Tactical paths (by skill): route around cells known enemies can see, unless running for cover.
    const tac = this.v2 && this.skill.tact > 0 && this.state !== 'cover' && T_safe(this);
    // On the objective, time matters more than safety: only a light detour.
    const cells = findPath(sx, sy, gx, gy, tac ? dangerGrid(this.team) : null, tac ? this.skill.tact * (this.state === 'obj' ? 0.3 : 1) : 0) || (tac ? findPath(sx, sy, gx, gy) : null);
    if (!cells) return;
    const pts = cells.slice(1).map(([x, y]) => MAP.toWorld(x, y, this.pos.y));
    // String-pull: skip waypoints we can walk straight past.
    let anchor = this.pos.clone(), i = 0;
    while (i < pts.length) {
      let j = pts.length - 1;
      while (j > i && !this.walkLine(anchor, pts[j])) j--;
      this.path.push(pts[j]); anchor = pts[j]; i = j + 1;
    }
  }
  roamGoal() {
    // Sample a handful of candidate spots (contested middle or the enemy's half, biased to this bot's lane)
    // and take the one with the fewest teammates at it or heading to it.
    const enemyHalf = this.team === 0 ? [1, 12] : [MAP.h - 13, MAP.h - 2], lane = this.lane();
    let best = null, bestScore = -1e9;
    for (let k = 0; k < 14; k++) {
      let x, y;
      if (Math.random() < 0.55) { x = randInt(4, MAP.w - 5); y = randInt(6, MAP.h - 7); } else { x = randInt(1, MAP.w - 2); y = randInt(...enemyHalf); }
      if (!MAP.walkable(x, y)) continue;
      const p = MAP.toWorld(x, y);
      const laneX = (this.team === 0 ? 1 : -1) * lane * MAP_DEF.laneX;           // lanes run across the map from each side's point of view
      let score = rand(0, 8) - Math.abs(p.x - laneX) * 0.25 - this.crowdAt(p, 12) * 14;
      if (this.lvl === 'trained') score += trainedHeat(p) * 10;   // Trained: the parts of the map you play
      if (score > bestScore) { bestScore = score; best = p; }
    }
    if (best) return best;
    const [x, y] = randomWalkable(); return MAP.toWorld(x, y);
  }
  // Call in an earned orbital strike on the biggest group of enemies this team knows about.
  callOrbital() {
    // Only enemies this team actually knows about (seen, heard, shot by or pinged on the minimap in the last 4 s).
    const foes = knownEnemies(this.team, 4).map(k => ({ pos: k.p, isPlayer: false }));
    if (!foes.length) return false;
    let best = null, bestN = 0;
    for (const f of foes) { let n = 0; for (const g of foes) if (Math.hypot(g.pos.x - f.pos.x, g.pos.z - f.pos.z) < 13) n++; if (n > bestN) { bestN = n; best = f; } }
    // Not on top of our own squad.
    if (this.mates().some(m => Math.hypot(m.pos.x - best.pos.x, m.pos.z - best.pos.z) < 18)) return false;
    STRIKES.push(new OrbitalStrike(this, V3(best.pos.x, 0, best.pos.z)));
    if (this.team !== player.team) game.say('⚠ ENEMY ORBITAL STRIKE INBOUND', '#ff3b4e'); else game.say('FRIENDLY ORBITAL STRIKE · ' + this.name, '#22d3ff');
    return true;
  }
  think() {
    const T = gameTime;
    if (this.pendingOrbital && T >= (this.nextOrbitalTry || 0)) { this.nextOrbitalTry = T + 2; if (this.callOrbital()) this.pendingOrbital = false; }
    const danger = this.findDanger();
    if (danger) { this.fleeFrom.copy(danger); this.fleeUntil = T + 1.2; }
    const nt = this.findTarget();
    if (nt !== this.target) {
      if (nt && this.target === null && T - this.lostSight < 1.5) this.acquired = T - this.reaction * 0.6; // reacquiring someone we just saw is faster
      else this.acquired = T;
      this.target = nt; this.burst = 0; this.nextBurst = this.acquired + this.reaction; this.aimHead = Math.random() < this.headChance;
    }
    if (nt) {
      this.lastKnown.copy(nt.pos); this.lastKnownT = T; this.shareIntel(nt.pos); noteEnemy(this.team, nt);
      // What it looked like the moment we last saw them: where they were heading, how hurt, whether they were shooting at us.
      const shooting = T - (nt.lastFire ?? -9) < 1 && this.lastAttacker === nt && T - this.lastDamage < 2;
      this.lastSeen = { e: nt, p: nt.pos.clone(), vel: V3(nt.vel.x, 0, nt.vel.z), hp: nt.health, shooting, t: T };
      this.ownContactT = T; this.search = null; this.respondTo = null;
    }
    else if (this.state === 'engage') { this.lostSight = T; if (this.smartSearch && this.lastSeen) this.decideSearch(T); }
    // Hardpoint: the hill (or the anchor spot beside it) is where this bot wants to be; null in Team Deathmatch.
    const obj = hpObjective(this);
    this.obj = obj;

    // Break off to cover when hurt or reloading under fire, come back out when ready.
    const threat = nt ? nt.pos : this.lastKnown;
    const hurt = this.health < this.skill.cover && T - this.lastDamage < 3;
    if (this.state !== 'cover' && (hurt || (this.reloading && nt && this.skill.coverReload)) && T >= this.nextCoverTry) {
      this.nextCoverTry = T + 2.5;
      const c = this.findCover(threat);
      if (c) { this.cover = c; this.pathTo(c); this.state = 'cover'; this.coverUntil = T + 5; return; }
    }
    if (this.state === 'cover') {
      const ready = this.health > 85 && !this.reloading;
      if (!ready && T < this.coverUntil) return;
      this.cover = null; this.state = nt ? 'engage' : 'hunt'; this.nextRepath = 0;
    }

    // High ground: once up, hold it and fight from there; leave when hurt (cover above takes over) or bored.
    if (this.perch && obj && !obj.anchor) { this.perch = null; this.nextRepath = 0; }   // hill players don't camp rooftops
    if (this.perch) {
      if (hurt || (this.perch.phase === 'hold' && T > this.perch.until)) { this.perch = null; this.nextRepath = 0; this.nextPerchTry = T + rand(8, 14); }
      else { this.state = nt ? 'engage' : 'perch'; return; }
    }
    if (nt) {
      this.state = 'engage';
      // On the objective: fight from where you are (or keep heading to the hill) instead of chasing across the map.
      if (obj) {
        if (Math.hypot(obj.goal.x - this.pos.x, obj.goal.z - this.pos.z) > 3 && (T >= this.nextRepath || this.pathGoal.distanceTo(obj.goal) > 2)) { this.pathTo(obj.goal); this.nextRepath = T + 1.2; }
        return;
      }
      const nd = Math.hypot(nt.pos.x - this.pos.x, nt.pos.z - this.pos.z);
      if (nd > 26 && T >= this.nextRepath) { this.pathTo(nt.pos); this.nextRepath = T + 1; this.fightPos = null; }
      else if (this.v2 && nd > 9 && T >= this.nextPos) {
        this.nextPos = T + rand(2.5, 4);
        this.fightPos = Math.random() < this.skill.pos ? this.findFightPos(nt) : null;
        if (this.fightPos && this.fightPos.distanceTo(this.pos) > 1.2) this.pathTo(this.fightPos);
      }
      return;
    }
    this.fightPos = null;
    if (obj) {
      // Hardpoint, nobody in sight: go to (or hold) the objective. A fresh nearby sighting still gets checked
      // out by anchors, but hill players stay on the hill.
      // Threat near the objective: your own recent contact, or (smart search) any enemy the team has spotted close by.
      let threat = T - this.lastKnownT < 3 && Math.hypot(this.lastKnown.x - this.pos.x, this.lastKnown.z - this.pos.z) < 12 ? this.lastKnown : null;
      if (this.smartSearch && !threat && this.search && this.search.mode === 'hold' && T < this.search.until && this.search.at.distanceTo(this.pos) < 30) threat = this.search.at;   // hold the angle from the hill
      if (this.smartSearch && !threat) { let bd = 14; for (const k of knownEnemies(this.team, 3)) { const d = Math.hypot(k.p.x - this.pos.x, k.p.z - this.pos.z); if (d < bd) { bd = d; threat = k.p; } } }
      const near = !!threat;
      if (obj.anchor && near && threat !== this.lastKnown) { this.lastKnown.copy(threat); this.lastKnownT = T - 1; }   // anchors go check it
      if (!(obj.anchor && near)) {
        this.state = 'obj'; this.objLook = near ? V3(threat.x, 1.5, threat.z) : obj.look;
        if (this.grenades > 0 && near && T >= this.nextGrenade && this.nadeOK(this.skill.nade * 0.5)) { this.throwAt(threat); this.nextGrenade = T + rand(8, 14); }
        // Clear a held or contested hill with a frag before pushing in: aim at an enemy known to be on it, else its middle.
        else if (this.v2 && this.skill.hp.nade && this.grenades > 0 && T >= this.nextGrenade && obj.hill === activeHill() && HP.counts[1 - this.team] > 0 && !inHill(this, obj.hill)) {
          const dh = Math.hypot(obj.hill.center.x - this.pos.x, obj.hill.center.z - this.pos.z);
          if (dh > 8 && dh < 26 && this.nadeOK(this.skill.nade * 1.2)) {
            const k = knownEnemies(this.team, 3).find(q => q.p.x > obj.hill.min.x && q.p.x < obj.hill.max.x && q.p.z > obj.hill.min.z && q.p.z < obj.hill.max.z);
            this.throwAt(k ? k.p : V3(obj.hill.center.x, 0, obj.hill.center.z)); this.nextGrenade = T + rand(8, 14);
          } else this.nextGrenade = T + 1.5;
        }
        const d = Math.hypot(obj.goal.x - this.pos.x, obj.goal.z - this.pos.z);
        if (d > 1.2 && (this.pathIdx >= this.path.length || this.pathGoal.distanceTo(obj.goal) > 1.5 || T >= this.nextRepath)) { this.pathTo(obj.goal); this.nextRepath = T + 2; }
        return;
      }
    }
    if (T >= this.nextPerchTry) {
      this.nextPerchTry = T + rand(4, 8);
      if (Math.random() < this.skill.perch && this.choosePerch()) return;
    }
    if (T - this.lastKnownT > 1.5) this.listen();
    const intel = game.intel[this.team];
    if (!this.smartSearch) { if (intel.t > this.lastKnownT && T - intel.t < 8) { this.lastKnown.copy(intel.p); this.lastKnownT = intel.t; } }
    else if (intel.t > this.lastKnownT && T - intel.t < 8 && T - this.ownContactT >= 8 && !this.search) {
      // A teammate's callout: only worth answering if you have nothing of your own going on, it's reasonably close,
      // and fewer than two teammates are already on it. Otherwise keep doing your own thing.
      const d = Math.hypot(intel.p.x - this.pos.x, intel.p.z - this.pos.z);
      const answering = this.mates().filter(m => m.respondTo && m.respondTo.distanceTo(intel.p) < 10).length;
      const hillOK = !isHP() || !activeHill() || (this.skill.hp.respond && Math.hypot(intel.p.x - activeHill().center.x, intel.p.z - activeHill().center.z) < Math.max(activeHill().w, activeHill().d) / 2 + 16);
      if (d < 40 && answering < 2 && hillOK) { this.lastKnown.copy(intel.p); this.lastKnownT = intel.t; this.respondTo = intel.p.clone(); }
    }
    // Holding an angle: stay put, aim where they vanished, and wait for the re-peek. Footsteps somewhere else end it.
    if (this.search && this.search.mode === 'hold') {
      if (T < this.search.until && this.lastKnown.distanceTo(this.search.at) < 6 && !this.reloading) {
        this.state = 'hold'; this.path = []; this.pathIdx = 0; this.holdAim = V3(this.search.at.x, this.search.at.y + 1.45, this.search.at.z);
        if (T - this.lastKnownT > 1.5) this.listen();
        return;
      }
      // Waited long enough (or heard them move): go after them where they were heading.
      this.search = { mode: 'push', at: this.predictedSpot(T) }; this.lastKnown.copy(this.search.at); this.lastKnownT = Math.max(this.lastKnownT, T - 3); this.nextRepath = 0;
    }

    if (T - this.lastKnownT < 8) {
      this.state = 'hunt';
      const hd = Math.hypot(this.lastKnown.x - this.pos.x, this.lastKnown.z - this.pos.z);
      if (this.grenades > 0 && T >= this.nextGrenade && hd > 7 && hd < 23 && T - this.lastKnownT < 3 && this.nadeOK(this.skill.nade)) { this.throwAt(this.lastKnown); this.nextGrenade = T + rand(8, 14); }
      if (T >= this.nextRepath || this.pathGoal.distanceTo(this.lastKnown) > 9) {
        // Each bot approaches from its own lane (left / centre / right) instead of everyone funnelling to the
        // same spot. If two teammates are already converging there, this one watches a flank instead.
        const goal = this.lastKnown.clone(), lane = this.lane() + this.flank * 0.4;
        const dir = V3(goal.x - this.pos.x, 0, goal.z - this.pos.z).normalize();
        const off = (hd > 10 ? 9 : 4) * this.skill.flank * (this.respondTo && this.smartSearch ? 1.5 : 1);   // callout responders come in wider, from an angle
        goal.x += -dir.z * lane * off; goal.z += dir.x * lane * off;
        if (this.crowdAt(goal, 7) >= 2) { const f = 10 * this.skill.flank; goal.x += -dir.z * (lane >= 0 ? 1 : -1) * f - dir.x * 6; goal.z += dir.x * (lane >= 0 ? 1 : -1) * f - dir.z * 6; }
        const [gx, gy] = nearestWalkable(...MAP.cellOf(goal)); MAP.toWorld(gx, gy, 0, goal);
        this.pathTo(goal); this.nextRepath = T + 1.5;
      }
      return;
    }
    this.state = 'roam'; this.respondTo = null; this.search = null;
    if (this.pathIdx >= this.path.length) this.pathTo(this.roamGoal());
  }
  // The net's current picks, for a Trained bot whose model is in control (null otherwise).
  nnNow() { const o = this.lvl === 'trained' && this.nnS && this.nnS.out; return o && !o.ood ? o : null; }
  // Throw a grenade now? Trained (neural): when you would. Everyone else: the tier's chance (same draw as always).
  nadeOK(chance) { const nn = this.nnNow(); if (!nn) return Math.random() < chance; if (!nnWants(this, 'nade')) return false; nnUse(this, 'nade'); return true; }
  // Advanced movement, by difficulty: slide into fights and out of trouble, bunny hop while strafing or
  // closing distance, and fire the thruster mid-air for a double jump.
  movementTricks(T, dt, enemy) {
    if (this.stance !== 'stand') return;   // crouched / prone (Trained only): no hops or slides
    const S = this.skill, sp = Math.hypot(this.vel.x, this.vel.z), nn = this.nnNow();
    if (!nn && !S.bhop && !S.slide && !S.dbl) return;
    if (this.adsA > 0.3) return;   // aiming down sights: feet planted
    // Never trick-jump or slide toward a drop into the void.
    const v = V3(this.vel.x, 0, this.vel.z); if (v.lengthSq() > 0.01) v.setLength(4);
    const safe = !nearVoid(this.pos.x, this.pos.z) && MAP.floorUnder(this.pos.x + v.x * 1.5, this.pos.z + v.z * 1.5) && MAP.floorUnder(this.pos.x + v.x * 0.5, this.pos.z + v.z * 0.5);
    const engaged = enemy && this.state === 'engage';
    // Double jump: at the top of a jump, kick the thruster.
    if (!this.onGround && !this.boostUsed && safe && this.vel.y < 0.8 && this.vel.y > -3 && T >= (this.dblCheck || 0)) {
      this.dblCheck = T + 0.25;
      if (Math.random() < S.dbl * (engaged ? 1 : 0.4)) {
        this.boostUsed = true; BOT_STATS.dbl++; this.vel.y = 6.4;
        const w = this.wish.lengthSq() > 0.01 ? this.wish : dirFrom(this.yaw, 0);
        this.vel.x += w.x * 1.5; this.vel.z += w.z * 1.5;
        playAt('boost', this.pos, 0.55, 1.05, 30); burst(V3(this.pos.x, this.pos.y + 0.6, this.pos.z), TEAM_COLOR[this.team], 10, 3, 0.35);
      }
    }
    if (!this.onGround || T < this.slideUntil) return;
    // Slide: when running hard (hunting, fleeing) or as a juke mid-fight.
    if (!safe) return;
    if (nn) {   // Trained (neural): slide and jump when you would
      if (nnWants(this, 'slide') && sp > 4.5) {
        nnUse(this, 'slide'); const d = V3(this.vel.x, 0, this.vel.z).setLength(10.5);
        this.vel.x = d.x; this.vel.z = d.z; this.slideUntil = T + 0.8; BOT_STATS.slide++; playAt('boost', this.pos, 0.35, 0.7, 25);
      } else if (nnWants(this, 'jump')) {
        nnUse(this, 'jump'); this.vel.y = 5.4; this.onGround = false; BOT_STATS.hop++;
        if (sp > 0.1) { const k = Math.min(1.1, 7.6 / sp); this.vel.x *= k; this.vel.z *= k; }
      }
      return;
    }
    if (T >= this.nextSlide && sp > 4.5 && this.wishSpeed >= 4) {
      this.nextSlide = T + rand(1.2, 2.4);
      if (Math.random() < S.slide * (engaged ? 0.55 : 0.4)) {
        const d = V3(this.vel.x, 0, this.vel.z).setLength(10.5);
        this.vel.x = d.x; this.vel.z = d.z; this.slideUntil = T + 0.8; BOT_STATS.slide++;
        playAt('boost', this.pos, 0.35, 0.7, 25);
        return;
      }
    }
    // Bunny hop: chained jumps that carry (and slightly build) speed, mostly while strafing in a fight.
    if (T >= this.nextHop && sp > 3 && this.wishSpeed > 0) {
      this.nextHop = T + (engaged ? rand(0.35, 0.8) : rand(0.6, 1.4));
      if (Math.random() < S.bhop * (engaged ? 0.8 : 0.35)) {
        this.vel.y = 5.4; this.onGround = false; BOT_STATS.hop++;
        const k = Math.min(1.1, 7.6 / Math.max(sp, 0.1)); this.vel.x *= k; this.vel.z *= k;
      }
    }
  }
  onLanded() { this.boostUsed = false; }
  // Aim down sights at range: raise the gun (takes longer on lower difficulty), slow to a walk, tighter fire.
  // Up close, or while sliding, airborne, reloading, fleeing or running for cover, stay on the hip.
  // Trained only: crouch, go prone and sprint the way you do in the same situation (the neural net's picks).
  trainedBody(T, nn) {
    if (!nn || nn.ood) { this.tSprint = false; if (this.stance !== 'stand' && !(this.stance === 'prone' && T < this.proneUntil)) this.stance = 'stand'; return; }
    if (!this.onGround || T < this.slideUntil || (this.perch && this.perch.phase !== 'hold')) { this.stance = 'stand'; return; }
    const st = ['stand', 'crouch', 'prone'][nn.pick.stance];
    if (st !== this.stance && !(this.stance === 'prone' && T < this.proneUntil)) { this.stance = st; if (st === 'prone') this.proneUntil = T + 1.0; }
    this.tSprint = this.stance === 'stand' && nn.pick.sprint === 1;
  }
  botShot() { const R = this.tryFire(); if (R.fired) { this.statShots = (this.statShots || 0) + 1; if (R.hit) { this.statHits = (this.statHits || 0) + 1; if (R.head) this.statHeads = (this.statHeads || 0) + 1; } } return R.fired; }
  updateAds(T, dt, enemy) {
    const A = this.skill.ads;
    const d = enemy ? Math.hypot(enemy.pos.x - this.pos.x, enemy.pos.z - this.pos.z) : 0;
    const blocked = !enemy || this.reloading || !this.onGround || T < this.slideUntil || T < this.fleeUntil || this.state === 'cover' || (this.perch && this.perch.phase !== 'hold');
    const perched = this.perch && this.perch.phase === 'hold', nn = this.lvl === 'trained' && this.nnS ? this.nnS.out : null;
    if (blocked) this.adsWant = false;
    // Trained (neural): follow the net's own pick, 10 times a second. Its odds are "aiming in the next 0.1 s, given what
    // I'm doing now", so they must be followed step by step like this, not treated as "how often to aim".
    else if (nn && !nn.ood && !perched) this.adsWant = nn.pick.ads === 1;
    else if (T >= this.nextAdsThink) {
      this.nextAdsThink = T + rand(0.5, 1.0);
      if (d < A.range * 0.7) this.adsWant = false;
      else if (d > A.range || perched) this.adsWant = Math.random() < A.bias;
    }
    this.adsA = approach(this.adsA, this.adsWant ? 1 : 0, dt / (this.adsWant ? A.raise : 0.18));
  }
  // Pick a platform top that overlooks where the enemy was last seen, isn't taken by a teammate and is close.
  choosePerch() {
    const look = gameTime - this.lastKnownT < 15 ? this.lastKnown : V3(0, 0, 0);
    let best = null, bestScore = -1e9;
    for (const P of PERCHES) {
      const d = Math.hypot(P.from.x - this.pos.x, P.from.z - this.pos.z); if (d > 40) continue;
      if (this.mates().some(m => Math.hypot(m.pos.x - P.top.x, m.pos.z - P.top.z) < 5 || (m.perch && m.perch.top.distanceTo(P.top) < 5))) continue;
      const view = lineClear(V3(P.top.x, 4.1, P.top.z), V3(look.x, 1.4, look.z)) ? 25 : 0;
      const s = -d * 0.8 + view - Math.abs(Math.hypot(P.top.x - look.x, P.top.z - look.z) - 25) * 0.4 + rand(0, 6);
      if (s > bestScore) { bestScore = s; best = P; }
    }
    if (!best) return false;
    this.perch = { top: best.top.clone(), from: best.from.clone(), phase: 'go', tries: 0, t0: gameTime };
    this.pathTo(this.perch.from); this.state = 'perch';
    return true;
  }
  // Getting up there: run at the edge, jump, fire the thruster at the top of the jump and pull onto it.
  perchMove(T, dt, enemy, preAim) {
    const P = this.perch;
    if (P.phase === 'go') {
      const moving = this.followPath(5.4);
      this.focus = enemy ? this.aim : preAim;
      if (Math.hypot(P.from.x - this.pos.x, P.from.z - this.pos.z) < 1.1 || (!moving && this.pathIdx >= this.path.length)) { P.phase = 'climb'; P.t0 = T; P.jumped = false; }
      return true;
    }
    if (P.phase === 'climb') {
      const dir = V3(P.top.x - this.pos.x, 0, P.top.z - this.pos.z), d = dir.length(); dir.normalize();
      this.focus = V3(P.top.x, P.top.y + 1.5, P.top.z).addScaledVector(dir, 6);
      if (!P.jumped) {
        this.wish.copy(dir); this.wishSpeed = 5.2;
        if (this.onGround && d < 2.9) { this.vel.y = 5.4; this.onGround = false; P.jumped = true; this.boostUsed = false; }
      } else {
        this.vel.x = dir.x * 4.2; this.vel.z = dir.z * 4.2;                       // pull toward the top while airborne
        if (!this.boostUsed && this.vel.y < 1.3) { this.boostUsed = true; this.vel.y = 6.6; playAt('boost', this.pos, 0.55, 1.05, 30); burst(V3(this.pos.x, this.pos.y + 0.6, this.pos.z), TEAM_COLOR[this.team], 10, 3, 0.35); }
        if (this.onGround && this.pos.y > 2.2) { P.phase = 'hold'; P.until = T + rand(7, 15) * (0.7 + this.skill.perch); this.vel.x = this.vel.z = 0; BOT_STATS.perch++; return true; }
      }
      if (T - P.t0 > 2.4) { if (++P.tries >= 2) { this.perch = null; BOT_STATS.perchFail++; this.nextPerchTry = T + rand(10, 16); } else { P.phase = 'go'; this.pathTo(P.from); } }
      return true;
    }
    // Hold: stand watch, turning toward threats; fall back to ground logic if knocked off.
    if (this.pos.y < 1.5) { this.perch = null; return false; }
    this.focus = enemy ? this.aim : preAim.distanceTo(this.pos) < 45 ? preAim : V3(0, 1.5, 0);
    if (enemy && T >= this.nextStrafe) { this.still = true; this.nextStrafe = T + 1; }
    return true;
  }
  throwAt(target) {
    const start = this.eyePos().addScaledVector(dirFrom(this.yaw, 0), 0.4);
    const d = Math.hypot(target.x - start.x, target.z - start.z), T = clamp(d / 11, 0.6, 1.6);
    const vel = V3((target.x - start.x) / T, (target.y + 0.1 - start.y) / T + 0.5 * 12.25 * T, (target.z - start.z) / T);
    this.throwGrenade(start, vel);
  }

  // ---------------------------------------------------------------- acting
  followPath(speed, lookAhead = true) {
    if (this.pathIdx >= this.path.length) return false;
    let wp = this.path[this.pathIdx], to = V3(wp.x - this.pos.x, 0, wp.z - this.pos.z);
    const last = this.pathIdx === this.path.length - 1;
    if (to.length() < (last ? 0.5 : 0.9)) { this.pathIdx++; if (this.pathIdx >= this.path.length) return false; wp = this.path[this.pathIdx]; to.set(wp.x - this.pos.x, 0, wp.z - this.pos.z); }
    this.wish.copy(to.normalize()); this.wishSpeed = speed;
    if (lookAhead) this.focus = V3(wp.x, this.pos.y + 1.5, wp.z);
    return true;
  }
  update(dt) {
    super.update(dt);
    if (this.dead) return;
    const T = gameTime;
    this.wish.set(0, 0, 0); this.wishSpeed = 0; this.focus = null;
    if (game.over) {   // match over: stand still (no sliding feet)
      this.vel.x = this.vel.z = 0; this.adsWant = false; this.slideUntil = -1;
      this.syncModel(dt); return;
    }
    if (T >= this.nextThink) { this.think(); this.nextThink = T + this.skill.think; }
    if (this.target && this.target.dead) { this.target = null; this.state = 'hunt'; }
    const nn = this.lvl === 'trained' ? nnThink(this) : null;   // Trained (neural), 10 times a second; null without a model
    const enemy = this.target;
    let moving = false;

    if (enemy) {
      const ay = enemy.pos.y + (this.aimHead ? enemy.eye - 0.02 : enemy.eye * 0.68);
      if (this.v2) {
        // Human-like tracking: the aim point chases the target with a lag (skill.track) and leads it a little
        // (skill.lead). Strafes and direction changes beat lower skills; masters stay glued on.
        const want = V3(enemy.pos.x, ay, enemy.pos.z).addScaledVector(enemy.vel, this.skill.lead);
        if (!this.aimP || this.aimTarget !== enemy) { this.aimP = want.clone(); this.aimTarget = enemy; }
        else this.aimP.lerp(want, 1 - Math.exp(-this.skill.track * dt));
        this.aim.copy(this.aimP);
      } else this.aim.set(enemy.pos.x, ay, enemy.pos.z).addScaledVector(enemy.vel, 0.1);
    }
    const preAim = V3(this.lastKnown.x, this.lastKnown.y + 1.5, this.lastKnown.z);

    if (T < this.fleeUntil) {
      if (this.perch && this.perch.phase !== 'hold') this.perch = null;
      const away = V3(this.pos.x - this.fleeFrom.x, 0, this.pos.z - this.fleeFrom.z);
      if (away.lengthSq() < 0.01) dirFrom(this.yaw + Math.PI, 0, away); away.y = 0; away.normalize();
      const probe = c => MAP.walkable(...MAP.cellOf(V3(this.pos.x + c.x * 2, 0, this.pos.z + c.z * 2)));
      if (!probe(away)) { away.set(-away.z, 0, away.x); if (!probe(away)) away.negate(); }
      this.wish.copy(away); this.wishSpeed = 6.4; moving = true;
      this.focus = enemy ? this.aim : null;
    } else if (this.perch && this.state !== 'cover' && this.perchMove(T, dt, enemy, preAim)) {
      moving = this.perch && this.perch.phase !== 'hold';
    } else if (this.state === 'cover') {
      moving = this.followPath(6, false);
      this.focus = enemy ? this.aim : preAim;
    } else if (enemy && this.state === 'engage') {
      this.focus = this.aim;
      const dist = Math.hypot(enemy.pos.x - this.pos.x, enemy.pos.z - this.pos.z);
      if (dist > 26 && this.pathIdx < this.path.length) moving = this.followPath(4.2, false);
      else if (this.fightPos && this.pathIdx < this.path.length) moving = this.followPath(4.4, false);   // moving to a better spot, still shooting
      else if (nn && !nn.ood && !nn.unsure) {
        // Trained (neural): move the way you do in this situation (direction relative to where we face). If that runs
        // into a wall, take the nearest open direction instead; standing still is a choice too.
        let c = nn.pick.move, w = nnMoveDir(this, c);
        const open = v => MAP.walkable(...MAP.cellOf(V3().copy(this.pos).addScaledVector(v, 1.8)));
        if (w && (!open(w) || this.blocked)) { w = null; for (const k of [1, -1, 2, -2, 3, -3, 4]) { const c2 = ((c - 1 + k + 8) % 8) + 1, v = nnMoveDir(this, c2); if (open(v)) { w = v; break; } } }
        this.still = !w;
        if (w) { this.wish.copy(w); this.wishSpeed = lerp(4, 2.1, this.adsA); moving = true; }
      } else {
        const to = V3(enemy.pos.x - this.pos.x, 0, enemy.pos.z - this.pos.z).normalize(), right = V3(-to.z, 0, to.x);
        if (T >= this.nextStrafe) {
          this.still = Math.random() < 0.38; this.strafe = Math.random() < 0.5 ? 1 : -1; this.nextStrafe = T + rand(0.45, 1.2);
          // Strafe away from a teammate who's right beside us rather than into them.
          for (const m of this.mates()) { const dx = m.pos.x - this.pos.x, dz = m.pos.z - this.pos.z; if (dx * dx + dz * dz < 25) { this.strafe = (dx * right.x + dz * right.z) > 0 ? -1 : 1; this.still = false; break; } }
        }
        const w = this.still ? V3() : right.clone().multiplyScalar(this.strafe);
        if (dist < 6) w.addScaledVector(to, -0.8); else if (dist > 20) w.addScaledVector(to, 0.6);
        // Holding a fighting spot: strafe around it rather than drifting into the open.
        if (this.fightPos) { const bx = this.fightPos.x - this.pos.x, bz = this.fightPos.z - this.pos.z, bd = Math.hypot(bx, bz); if (bd > 1.6) { w.x += bx / bd * 0.9; w.z += bz / bd * 0.9; } }
        if (w.lengthSq() > 0.001) {
          const ahead = V3().copy(this.pos).addScaledVector(w.clone().normalize(), 1.8);
          if (!MAP.walkable(...MAP.cellOf(ahead)) || this.blocked) { this.strafe *= -1; w.copy(right).multiplyScalar(this.strafe); this.nextStrafe = T + 0.5; }
          this.wish.copy(w.normalize()); this.wishSpeed = lerp(4, 2.1, this.adsA); moving = true;
        }
      }
    } else {
      // Answering a teammate's callout (didn't see them yourself): a careful walk with the gun up, not a sprint.
      moving = this.followPath(this.state === 'hunt' ? (this.respondTo && this.smartSearch ? 4.4 : 5.4) : this.state === 'obj' ? 5.8 : 4.8);
      // Check corners toward where the enemy was last seen.
      if (this.state === 'hunt' && preAim.distanceTo(this.pos) < 30) this.focus = preAim;
      if (this.state === 'hold' && this.holdAim) this.focus = this.holdAim;
      // Holding the hill: watch the way the enemy comes from; on the way there, look ahead once close.
      if (this.state === 'obj' && this.objLook && (!moving || (this.obj && Math.hypot(this.obj.goal.x - this.pos.x, this.obj.goal.z - this.pos.z) < 6))) this.focus = this.objLook;
      // Pre-aim: when a teammate has recently spotted an enemy nearby, look where they were instead of down the path.
      if (this.v2 && !this.focus && T >= (this.nextPreAim || 0)) {
        this.nextPreAim = T + 0.3; this.preAimP = null; let bd = this.smartSearch ? 40 : 32;   // everyone nearby watches a callout, even if not going
        for (const k of knownEnemies(this.team, 3)) { const d = Math.hypot(k.p.x - this.pos.x, k.p.z - this.pos.z); if (d < bd) { bd = d; this.preAimP = V3(k.p.x, 1.5, k.p.z); } }
      }
      if (this.v2 && !this.focus && this.preAimP) this.focus = this.preAimP;
    }

    // Separation: gently push apart from teammates closer than ~3.5 m (strongest when nearly touching).
    if (T >= (this.nextSep || 0)) {
      this.nextSep = T + 0.1; this.sep = this.sep || V3(); this.sep.set(0, 0, 0);
      for (const m of this.mates()) {
        const dx = this.pos.x - m.pos.x, dz = this.pos.z - m.pos.z, d = Math.hypot(dx, dz);
        if (d < 3.5 && d > 0.01) { const k = (3.5 - d) / 3.5; this.sep.x += dx / d * k; this.sep.z += dz / d * k; }
      }
    }
    if (this.sep && this.sep.lengthSq() > 0.0001 && T >= this.fleeUntil) {
      const w = this.wish.clone().multiplyScalar(this.wishSpeed > 0 ? 1 : 0).addScaledVector(this.sep, 1.4);
      const probe = V3().copy(this.pos).addScaledVector(this.sep.clone().normalize(), 1.2);
      if (w.lengthSq() > 0.0001 && MAP.walkable(...MAP.cellOf(probe))) { this.wish.copy(w.normalize()); this.wishSpeed = Math.max(this.wishSpeed, 3); }
    }

    this.updateAds(T, dt, enemy);
    if (this.lvl === 'trained') this.trainedBody(T, nn);
    this.movementTricks(T, dt, enemy);

    // Locomotion (same physics as the player). Sliding keeps its momentum and bleeds speed instead.
    const sliding = T < this.slideUntil;
    let ws = this.wishSpeed * this.skill.pace;
    if (this.lvl === 'trained' && !sliding) {   // Trained: your speeds per stance, and sprint between fights when you would
      if (this.stance === 'prone') ws = Math.min(ws, 1.25); else if (this.stance === 'crouch') ws = Math.min(ws, 2.6);
      else if (ws > 4.6 && !enemy) ws = this.tSprint ? 8.2 : Math.min(ws, 5.2);
    }
    const hv = V3(this.vel.x, 0, this.vel.z), target = this.wish.clone().multiplyScalar(ws), dv = target.sub(hv), len = dv.length();
    if (sliding && this.onGround) { const s = Math.max(0, hv.length() - 5.5 * dt); hv.setLength(s); if (s < 3) this.slideUntil = -1; }
    else if (this.onGround && len > 0) hv.addScaledVector(dv, Math.min(1, 45 * dt / len));
    const st = sliding ? 'crouch' : this.stance;
    this.height = sliding ? 1.2 : st === 'prone' ? 0.62 : st === 'crouch' ? 1.4 : 1.85; this.eye = sliding ? 1.05 : st === 'prone' ? 0.42 : st === 'crouch' ? 1.25 : 1.65;   // crouch matches the squat pose
    this.vel.x = hv.x; this.vel.z = hv.z; this.blocked = false;
    moveBody(this, dt);
    if (moving && this.onGround && Math.hypot(this.vel.x, this.vel.z) < 0.4) this.stuck += dt; else this.stuck = 0;
    if (this.stuck > 0.7) { this.stuck = 0; this.stance = 'stand'; this.vel.y = 5.4; this.onGround = false; this.strafe *= -1; this.nextRepath = 0; if (this.state === 'roam') this.pathTo(this.roamGoal()); }

    // Turn toward the focus point.
    if (this.focus) {
      const want = yawTo(this.pos, this.focus), diff = wrapAngle(want - this.yaw);
      const tr = this.v2 ? this.skill.turn : 10;
      this.yaw += clamp(diff, -tr * dt, tr * dt);
      const flat = Math.hypot(this.focus.x - this.pos.x, this.focus.z - this.pos.z);
      this.pitch = damp(this.pitch, Math.atan2(this.focus.y - (this.pos.y + this.eye), flat), 12, dt);
    }

    // Combat: shoot whenever a target is in view, also while moving to cover.
    if (enemy && !enemy.dead && T - this.acquired >= this.reaction) {
      const want = yawTo(this.pos, this.aim);
      if (Math.abs(wrapAngle(want - this.yaw)) < 0.3) {
        const d = enemy.pos.distanceTo(this.pos);
        if (d < 1.7) this.tryMelee();
        else {
          if (this.mag.mag === 0 && !this.reloading) this.startReload();
          // Trained (neural): the net pulls the trigger, so bursts and pauses are yours. Only once your reaction
          // time has passed and the gun is on target (as for every bot). If it holds a clean shot for 1.5 s, the
          // standard trigger takes over for a second so a bot never just stares at an enemy.
          const netFire = nn && !nn.ood && T >= (this.nnFireOff || 0);
          // At an enemy in view only if the net says so right now (a remembered "throw" was meant for where they were).
          if (nn && !nn.ood && nn.pick.nade === 1 && this.grenades > 0 && T >= this.nextGrenade && d > 7 && d < 26) { nnUse(this, 'nade'); this.throwAt(enemy.pos); this.nextGrenade = T + rand(8, 14); }
          if (!netFire && this.burst <= 0 && T >= this.nextBurst) {
            this.burst = d < 15 ? randInt(5, 9) : randInt(3, 5);
            const tb = this.lvl === 'trained' ? trainedBurst(d) : null;   // Trained: your burst length at this range, or hold until they drop
            if (tb) this.burst = tb[1] ? 999 : tb[0];
          }
          // Don't shoot through a teammate: hold fire and sidestep to clear the line.
          let clear = true;
          if (this.v2) for (const m of this.mates()) {
            const o = this.eyePos(tmpV), ax = this.aim.x - o.x, az = this.aim.z - o.z, L = Math.hypot(ax, az) || 1;
            const mx = m.pos.x - o.x, mz = m.pos.z - o.z, along = (mx * ax + mz * az) / L;
            if (along > 0.5 && along < L - 0.5 && Math.abs(mx * az - mz * ax) / L < 0.65) { clear = false; break; }
          }
          if (!clear) { this.blockedT += dt; if (this.blockedT > 0.35) { this.strafe = -this.strafe; this.still = false; this.nextStrafe = T + 0.6; this.blockedT = 0; } }
          else if (netFire) {
            if (nn.pick.fire === 1) { this.botShot(); this.nnIdle = 0; }
            else if ((this.nnIdle = (this.nnIdle || 0) + dt) > 1.5) { this.nnIdle = 0; this.nnFireOff = T + 1; this.burst = 0; this.nextBurst = 0; }
          }
          else if (this.burst > 0 && this.botShot() && --this.burst <= 0) this.nextBurst = T + ((this.lvl === 'trained' ? trainedPause(d) : null) ?? (d < 15 ? rand(0.15, 0.35) : rand(0.3, 0.6)));
        }
      }
    }
    if (!enemy) this.nnIdle = 0;
    // Reload during lulls instead of mid-fight.
    if (!enemy && !this.reloading && this.mag.mag < this.weapon.mag * (this.skill.reloadAt ?? 0.5)) this.startReload();
    this.syncModel(dt);
  }
  syncModel(dt) {
    const m = this.model; if (!m) return;
    m.group.position.copy(this.pos); m.group.rotation.y = this.yaw;
    const sp = Math.hypot(this.vel.x, this.vel.z);
    this.walk += dt * sp * 2.2;
    const stride = clamp(sp / 4, 0, 1), swing = Math.sin(this.walk) * 0.56 * stride;
    // Crouch / prone pose (only Trained bots ever leave 'stand').
    this.pC = approach(this.pC || 0, this.stance === 'crouch' ? 1 : 0, dt * 6); this.pP = approach(this.pP || 0, this.stance === 'prone' ? 1 : 0, dt * 3.5);
    const pC = this.pC, pP = this.pP;
    m.hipL.rotation.x = lerp(lerp(swing, 0.3 + swing * 0.3, pC), swing * 0.4, pP); m.hipR.rotation.x = lerp(lerp(-swing, -0.25 - swing * 0.3, pC), -swing * 0.4, pP);
    m.hipL.scale.y = m.hipR.scale.y = lerp(1, 0.58, pC * (1 - pP));
    // Raise the carbine to the eye as ADS comes in; the muzzle point moves with it.
    const a = this.adsA || 0, ae = a * a * (3 - 2 * a);
    // Prone: the body lies forward (root pitched -1.4) and the gun and arms are turned back level, at the shoulders.
    m.gun.position.set(lerp(-0.05 * ae, 0, pP), lerp(0.33 * ae, 0.443, pP), lerp(0.07 * ae, -0.077, pP)); m.gun.rotation.x = 1.4 * pP + 0.3 * pC * (1 - pP);   // level the gun against the crouch lean / prone pitch
    m.shL.rotation.x = m.shR.rotation.x = 0.55 * ae + 1.4 * pP + 0.3 * pC * (1 - pP);
    m.muzzle.copy(m.muzzleBase).applyEuler(m.gun.rotation).add(m.gun.position);
    const sl = gameTime < this.slideUntil;
    m.root.position.y = lerp(lerp((sl ? 0.55 : 0.96) + (sl ? 0 : Math.abs(Math.sin(this.walk)) * 0.025 * stride), 0.6, pC), 0.2, pP);
    // Third-person carbine reload: dip the gun, cant it and bring it back up.
    const rl = this.reloading ? Math.sin(this.reloadProgress() * Math.PI) : 0;
    m.root.rotation.x = lerp(clamp(this.pitch, -0.5, 0.5) * 0.4 - 0.18 * rl - 0.3 * pC, -1.4, pP);
    m.root.rotation.z = 0.22 * rl * Math.sin(this.reloadProgress() * Math.PI * 2 + 0.6);
    const pos = Math.sin(this.walk) >= 0;
    // Footsteps: enemies are loud and carry (heavier, louder when sprinting) so you can hear them coming;
    // teammates are almost silent so they don't mask enemy steps.
    if (pos !== this.stepPos && sp > 1.5 && this.onGround) {
      if (this.team === player.team) playAt('step', this.pos, 0.06, rand(0.9, 1.0), 12);
      else playAt('step', this.pos, 1.5 + clamp(sp / 8, 0, 1) * 0.9, rand(0.7, 0.82), 36);
    }
    this.stepPos = pos;
    if (gameTime - this.flashT < 0.04) glowAt(this.muzzlePos(), TEAM_COLOR[this.team], 0.45, 0.05, 5);
  }
  remove() { if (this.model) { scene.remove(this.model.group); this.model = null; } }
}

function updateDebris(dt) {
  for (let i = DEBRIS.length - 1; i >= 0; i--) {
    const d = DEBRIS[i]; d.t += dt;
    if (d.t > 6) { scene.remove(d.m); DEBRIS.splice(i, 1); continue; }
    d.v.y -= 12.25 * dt; d.m.position.addScaledVector(d.v, dt);
    d.m.rotation.x += d.w.x * dt; d.m.rotation.y += d.w.y * dt; d.m.rotation.z += d.w.z * dt;
    if (d.m.position.y < 0.05 && d.m.position.y > -0.6 && MAP.floorUnder(d.m.position.x, d.m.position.z) && d.v.y < 0) {
      d.m.position.y = 0.05; d.v.y *= -0.3; d.v.x *= 0.6; d.v.z *= 0.6; d.w.multiplyScalar(0.6);
    }
    if (d.t > 5) d.m.scale.multiplyScalar(0.9);
  }
}
function clearDebris() { for (const d of DEBRIS) scene.remove(d.m); DEBRIS.length = 0; }
