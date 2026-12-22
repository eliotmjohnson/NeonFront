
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
  const body = new THREE.Mesh(...BOT_GUN); body.position.set(0.08, 0.26, -0.34); body.castShadow = true; gun.add(body); parts.push(body);
  part(gun, unitBox, N, [34, 11.8, 27], [30, 0.6, 1.4]);
  part(gun, unitBox, N, [24, 8, 34.8], [8.4, 2.6, 1.8]);     // optic glass
  scene.add(g);
  return { group: g, root, hipL, hipR, shL, shR, gun, parts, muzzle: V3(0.08, 0.28, -0.70), muzzleBase: V3(0.08, 0.28, -0.70) };
}


// Every bot carries the VX-9 rifle you do (enemy sound and colours) with your spread and recoil: it misses because
// of where its crosshair is (06m_aim.js), never because of a hidden accuracy roll.
const BOT_RIFLE = { ...WEAPONS.rifle, reserve: 1e9, tracer: null, sound: 'botshot' };
const SOLID = '#HPmLW';
// Counts of every move a bot made and the situation that triggered it (tests/botstats.py reads these).
const BOT_STATS = { hop: 0, slide: 0, dbl: 0, perch: 0, perchFail: 0, acts: {} };
function botAct(kind, why) { const k = kind + ':' + why; BOT_STATS.acts[k] = (BOT_STATS.acts[k] || 0) + 1; if (typeof BOT_STATS[kind] === 'number') BOT_STATS[kind]++; }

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


// High ground: the tops of the 2.5 m platforms, each with a ground cell beside it to jump up from.
const PERCHES = [];
// Cells within two cells (~6 m; MAP_DEF.voidR overrides) of the open void: no trick movement there.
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
  VOID_NEAR = new Uint8Array(MAP.w * MAP.h); const vr = MAP_DEF.voidR ?? 2;
  for (let y = 0; y < MAP.h; y++) for (let x = 0; x < MAP.w; x++) if (MAP.at(x, y) === '~') for (let dy = -vr; dy <= vr; dy++) for (let dx = -vr; dx <= vr; dx++) { const X = x + dx, Y = y + dy; if (X >= 0 && Y >= 0 && X < MAP.w && Y < MAP.h) VOID_NEAR[Y * MAP.w + X] = 1; }
  computeMapSense();
}

function nearVoid(wx, wz) { const x = Math.floor(MAP.gx(wx)), y = Math.floor(MAP.gy(wz)); return x < 0 || y < 0 || x >= MAP.w || y >= MAP.h || VOID_NEAR[y * MAP.w + x] === 1; }
// Map sense, worked out once per map (06b_brain.js): corners and doorways where people appear (ANGLES, for crosshair
// placement), and power positions with long sightlines and cover (POWER, for campers and anchors).
const ANGLES = [], POWER = [];
// VIEW: from each floor cell, how much floor (weighted by distance) can be seen in each of 24 directions. Empty space or a
// wall counts for nothing, so bots can tell a direction someone could come from.
const VIEW_DIRS = 24; let VIEW = new Float32Array(1);
// OFFMAP: the same directions, 1 where the view runs out over the edge into empty space with little floor on the way.
let OFFMAP = new Uint8Array(1);
rebuildBotMapData();

class Bot extends Combatant {
  constructor(team, name) {
    super(team, name);
    this.grenades = 2;
    this.model = null;
    this.P = null;   // this match's player: rank, playstyle, quirks, mood (06a_persona.js)
  }
  get ab() { return this.P.ab; }
  get style() { return this.P.S; }
  spawn(pos, yaw) {
    if (!this.P) assignPersona(this);
    Object.assign(this, { dead: false, health: 100, lastDamage: -100, reloading: false, grenades: 2, nextFire: 0, nextMelee: 0, nextThrow: 0, switchReady: 0 });
    this.give([BOT_RIFLE]);
    this.pos.copy(pos); this.vel.set(0, 0, 0); this.yaw = yaw; this.pitch = 0; this.onGround = true;
    Object.assign(this, { corner: null, cornerFight: null, lookCommit: null, lookPend: null, look: null, lookKT: -9, lookTry: 0, fixLook: null, viewCache: null, knownE: null, escape: null, guard: null, clearSpot: null, rotating: null, huntRaw: null, wasMoving: false, cornerDone: new Map(), nextCorner: 0, windup: null, watchThreat: null, sprayUntil: 0, trauma: 0, state: 'roam', target: null, eng: null, lastAttacker: null, acquired: 0, lastKnown: V3(), lastKnownT: -100, aim: V3(),
      path: [], pathIdx: 0, pathGoal: V3(1e9, 0, 0), nextThink: gameTime + rand(0, 0.2), lastThinkT: gameTime, nextRepath: 0, strafe: 1, nextStrafe: 0, still: false,
      stuck: 0, walk: 0, stepPos: true, nextGrenade: gameTime + rand(2, 5), fleeUntil: -1, fleeFrom: V3(), focus: null, flashT: -1, bloom: 0,
      cover: null, coverUntil: 0, nextCoverTry: 0, lostSight: -100, wish: V3(), wantSprint: false, sprinting: false, moveSpeed: 0,
      search: null, ownContactT: -100, lastSeen: null, respondTo: null, blockedT: 0, fightPos: null, nextPos: 0, adsA: 0, adsWant: false,
      perch: null, gap: null, slideUntil: -1, nextSlide: 0, nextJump: 0, boostUsed: false, height: 1.85, eye: 1.65, stance: 'stand', stanceUntil: 0, proneUntil: 0,
      pC: 0, pP: 0, notice: new Map(), heard: null, hitFrom: null, plan: null, lifeStart: gameTime, nadeDone: new Set(), firing: false, burstLeft: 0, nextBurst: 0,
      look: null, nextLook: 0, hopping: false, trick: null, hpAnchor: false });
    this.makePlan('spawn');
    if (!this.model) this.model = buildBotModel(this.team);
    this.model.group.visible = true;
    this.syncModel(0);
  }
  // Where the gun points: where it looks, plus your flinch (the same jolt your camera gets when you're shot, see
  // 05c_camera.js, at full strength), so a bot being hit sprays off just like you do.
  aimDir(out = V3()) {
    const tr = this.trauma || 0;
    if (tr <= 0) return dirFrom(this.yaw, this.pitch, out);
    const sh = tr * tr, f = gameTime * 22, q = this.P ? this.P.q.phase : 0;
    return dirFrom(this.yaw + D2R(2.6) * sh * smoothNoise(f, 7.9 + q), this.pitch + D2R(3.2) * sh * smoothNoise(f, 1.3 + q), out);
  }
  muzzlePos(out = V3()) { this.model.group.updateMatrixWorld(true); return this.model.root.localToWorld(out.copy(this.model.muzzle)); }
  // Your gun's spread: hip vs sights, moving, in the air, crouched, prone, and bloom from firing.
  spreadDeg() {
    const w = this.weapon, a = this.adsA; let s = lerp(w.hip, w.ads, a);
    s *= 1 + clamp(Math.hypot(this.vel.x, this.vel.z) / 8.2, 0, 1.5) * 0.8 * (1 - a);
    if (!this.onGround) s *= 1.8; if (this.stance === 'crouch') s *= 0.8; if (this.stance === 'prone') s *= 0.55;
    return s + (this.bloom || 0) * (1 - a * 0.75);
  }
  // Your rifle's kick.
  onFired() {
    this.flashT = gameTime;
    const w = this.weapon, k = lerp(1, 0.6, this.adsA);
    this.pitch = clamp(this.pitch + THREE.MathUtils.degToRad(w.kickP * k * rand(0.8, 1.2)), -1.5, 1.5);
    this.yaw += THREE.MathUtils.degToRad(rand(-1, 1) * w.kickY * k); this.bloom = Math.min((this.bloom || 0) + 0.35, 3);
  }
  onShieldHit() { glowAt(this.eyePos(V3()).setY(this.pos.y + 1.1), TEAM_COLOR[this.team], 1.3, 0.12, 3); }
  onDamaged(amount, source) {
    this.trauma = Math.min(1, (this.trauma || 0) + amount / 60);   // flinch, as yours
    if (!source || source === this || source.team === this.team) return;   // own frag / teammate: not enemy information
    this.lastAttacker = source; this.dmgLog = (this.dmgLog || []).filter(d => gameTime - d.t < 1.5); this.dmgLog.push({ t: gameTime, a: amount });
    // Seen: exact. Unseen: like a damage indicator, the right direction but only a rough distance/offset.
    const est = this.canSee(source) ? source.pos.clone() : roughGuess(this.pos, source.pos);
    this.lastKnown.copy(est); this.lastKnownT = gameTime; this.shareIntel(est); noteEnemy(this.team, source, est); this.know(source, est);
    this.hitFrom = { p: est, t: gameTime };   // turn toward it, as you would toward the damage indicator
    if (!this.target) this.nextThink = gameTime + 0.05;
  }
  shareIntel(p) { const i = game.intel[this.team]; i.p.copy(p); i.t = gameTime; }
  onKill(victim) { if (!this.P) return; this.P.kills++; moodShift(this, 0.22); this.lastKillT = gameTime; this.lastKillAt = victim.pos.clone(); }
  onDeath(killer) {
    if (this.P) { this.P.deaths++; moodShift(this, -0.2); }
    if (killer && killer.team !== this.team && killer !== this) {
      const est = this.canSee(killer) ? killer.pos.clone() : roughGuess(this.pos, killer.pos); this.shareIntel(est); noteEnemy(this.team, killer, est);
      if (this.P) this.P.revenge = { e: killer, p: est, t: gameTime };
      if (killer.onKill) killer.onKill(this);
    }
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

  // ---------------------------------------------------------------- senses (the rest: 06p_perceive.js)
  canSee(o) {
    if (this.pos.y < -1.5 || o.pos.y < -1.5) return false;   // below the floor nothing blocks sight: nobody fallen counts as seen
    const eye = this.eyePos(V3());
    return lineClear(eye, V3(o.pos.x, o.pos.y + o.eye - 0.1, o.pos.z)) || lineClear(eye, V3(o.pos.x, o.pos.y + Math.min(1.0, o.height - 0.15), o.pos.z));
  }
  // Live grenades and orbital strikes nearby. Seeing one (the grenade indicator) and reacting takes a moment, and
  // weaker or busy players sometimes miss it altogether; good ones are out of there fast.
  findDanger() {
    const A = this.ab, T = gameTime, seen = this.dangerSeen || (this.dangerSeen = new WeakMap());
    const noticed = (thing, busy) => {
      let s = seen.get(thing);
      if (!s) { s = { at: T + lerp(0.9, 0.15, A.sense) * (busy ? 1.4 : 1), ok: chance(lerp(0.45, 1, A.sense) * (busy ? 0.85 : 1)) }; seen.set(thing, s); }
      return s.ok && T >= s.at;
    };
    const busy = !!this.target;
    for (const g of GRENADES) if ((g.team !== this.team || g.thrower === this) && g.timeLeft < 1.9 && g.pos.distanceTo(this.pos) < GREN_RADIUS + 0.8 && (g.thrower === this || noticed(g, busy))) return g.pos;
    for (const s of STRIKES) if (s.team !== this.team && Math.hypot(s.target.x - this.pos.x, s.target.z - this.pos.z) < s.dangerRadius + 2 && noticed(s, busy)) return s.target;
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
  // Where they probably are now: last seen position carried along their last direction (a few metres at most),
  // snapped to open floor. Smarter bots read the movement; Recruits just go to where they last saw you.
  predictedSpot(T) {
    const L = this.lastSeen; if (!L) return this.lastKnown.clone();
    const k = this.ab.sense < 0.25 ? 0 : Math.min(1.2, T - L.t + 0.6) * this.ab.sense;   // weaker players go to where they last saw you
    const g = L.p.clone().addScaledVector(L.vel, k); const off = g.clone().sub(L.p); if (off.length() > 6) g.copy(L.p).add(off.setLength(6));
    const [x, y] = nearestWalkable(...MAP.cellOf(g)); return MAP.toWorld(x, y, L.p.y);
  }
  // Killzone-style position picking for a fight: a nearby spot you can shoot the target from, near your preferred
  // range, next to something solid (ideally low cover facing them), not exposed to other known enemies, not crowded.
  findFightPos(nt) {
    const [cx, cy] = MAP.cellOf(this.pos), te = V3(nt.pos.x, nt.pos.y + 1.4, nt.pos.z), want = lerp(14, 22, this.style.hold) * lerp(0.8, 1.1, this.P.rank), W = MAP.w;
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
    if (this.gap && this.gap.jumped) return;   // mid-jump over the void: land first
    this.gap = null;
    const oldPath = this.path.slice(this.pathIdx), oldEnd = oldPath[oldPath.length - 1];
    this.pathGoal.copy(goal); this.path = []; this.pathIdx = 0;
    const [sx, sy] = nearestWalkable(...MAP.cellOf(this.pos)), [gx, gy] = nearestWalkable(...MAP.cellOf(goal));
    // Tactical paths (game sense): route around cells known enemies can see, unless running for cover. Weak players
    // walk straight through open sightlines (one of the classic mistakes).
    const tact = this.ab.sense < 0.2 ? 0 : this.ab.sense * 5, tac = tact > 0 && this.state !== 'cover' && T_safe(this);
    // On the objective, time matters more than safety: only a light detour.
    // Jumping the void: good movers treat it as a shortcut, weak ones take the walkway when there is one.
    const jk = lerp(4, 0.8, this.ab.tech);
    const cells = findPath(sx, sy, gx, gy, tac ? dangerGrid(this.team) : null, tac ? tact * (this.state === 'obj' ? 0.3 : 1) : 0, jk) || (tac ? findPath(sx, sy, gx, gy, null, 0, jk) : null);
    if (!cells) return;
    const pts = cells.slice(1).map(([x, y], i) => {
      const p = MAP.toWorld(x, y, this.pos.y), [px, py] = cells[i], n = Math.max(Math.abs(x - px), Math.abs(y - py)) - 1;
      const mid = n === 1 ? MAP.at((x + px) / 2, (y + py) / 2) : '~';
      if (n > 0) p.gap = { from: MAP.toWorld(px, py), n, box: mid === '~' ? null : mid };   // a jump over n cells of void lands here
      return p;
    });
    // String-pull: skip waypoints we can walk straight past.
    let anchor = this.pos.clone(), i = 0;
    while (i < pts.length) {
      let j = pts.length - 1;
      while (j > i && (pts[j].gap || !this.walkLine(anchor, pts[j]))) j--;
      this.path.push(pts[j]); anchor = pts[j]; i = j + 1;
    }
    // Already on the way there: don't turn round halfway for a route that's only a little better.
    if (oldEnd && this.path.length && this.state !== 'cover' && oldEnd.distanceTo(this.path[this.path.length - 1]) < 4 && this.onward(oldPath[0]) > 0.5 && this.onward(this.path[0]) < 0.2 && !oldPath.some(p => p.gap)) {
      const L = P => { let s = 0, a = this.pos; for (const p of P) { s += a.distanceTo(p); a = p; } return s; };
      if (L(oldPath) < L(this.path) + 25 && this.walkLine(this.pos, oldPath[0])) { this.path = oldPath; this.pathIdx = 0; }
    }
  }
  // Call in an earned orbital strike on the biggest group of enemies this team knows about.
  callOrbital() {
    // Only enemies this team actually knows about (seen, heard, shot by or pinged on the minimap in the last 4 s).
    const foes = this.myKnown(4).map(k => ({ pos: k.p, isPlayer: false }));
    if (!foes.length) return false;
    let best = null, bestN = 0;
    for (const f of foes) { let n = 0; for (const g of foes) if (Math.hypot(g.pos.x - f.pos.x, g.pos.z - f.pos.z) < 13) n++; if (n > bestN) { bestN = n; best = f; } }
    // Not on top of our own squad.
    if (this.mates().some(m => Math.hypot(m.pos.x - best.pos.x, m.pos.z - best.pos.z) < 18)) return false;
    STRIKES.push(new OrbitalStrike(this, V3(best.pos.x, 0, best.pos.z)));
    if (this.team !== viewTeam()) game.say('⚠ ENEMY ORBITAL STRIKE INBOUND', '#ff3b4e'); else game.say('FRIENDLY ORBITAL STRIKE INBOUND · ' + this.name, '#22d3ff');   // friendly: just a heads-up, no danger warning
    return true;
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
  // Jumping a gap over the void: line up a little behind the edge, sprint at it, jump at the edge and steer to the
  // landing, using the thruster if the jump alone won't reach. How late the jump comes and how quickly a short
  // jump is noticed depend on movement skill: jump too late and not catch it in time, and they fall, as people do.
  gapMove(T) {
    if (this.gap.box) return this.boxMove(T);
    const G = this.gap, dir = V3(G.to.x - G.from.x, 0, G.to.z - G.from.z).normalize();
    const along = (this.pos.x - G.from.x) * dir.x + (this.pos.z - G.from.z) * dir.z, side = -(this.pos.x - G.from.x) * dir.z + (this.pos.z - G.from.z) * dir.x;
    const right = V3(-dir.z, 0, dir.x), edge = CELL / 2, landing = edge + G.n * CELL, tech = clamp(this.ab.tech, 0, 1);
    this.stanceWant = 'stand'; this.focus = V3(G.to.x + dir.x * 6, 1.5, G.to.z + dir.z * 6); this.lookWhy = 'gap';
    if (!G.jumped) {
      if (T - G.t0 > 4 || along < -CELL * 2 || along > edge + 0.3 && this.onGround || Math.abs(side) > CELL * 1.6) { this.gap = null; this.nextRepath = 0; this.path = []; this.pathIdx = 0; return false; }
      if (G.takeoff === undefined) { G.takeoff = edge - 0.35 + gauss() * lerp(0.5, 0.12, tech); G.wake = Math.max(0.05, lerp(0.42, 0.1, tech) + gauss() * lerp(0.16, 0.03, tech)); }
      const facing = Math.abs(wrapAngle(yawTo(this.pos, this.focus) - this.yaw)) < 0.5;
      if (!G.run && (along > -0.6 || Math.abs(side) > 0.6 || !facing)) {   // step back into the run-up and face the gap
        const p = V3(G.from.x - dir.x * 1.6, 0, G.from.z - dir.z * 1.6), to = p.sub(this.pos).setY(0), d = to.length();
        if (d > 0.3) { this.wish.copy(to.normalize()); this.moveSpeed = Math.min(5.2, 1 + d * 4); }
        if (d > 0.5 || !facing) return true;
      }
      G.run = true; this.wish.copy(dir).addScaledVector(right, clamp(-side, -0.3, 0.3)).normalize(); this.wantSprint = true; this.moveSpeed = 8.2;
      if (along >= G.takeoff && this.onGround) {
        this.vel.y = 5.4; this.onGround = false; this.boostUsed = false; G.jumped = true; G.off = T; botAct('hop', 'gap');
      } else if (!this.onGround) { G.jumped = true; G.off = T; this.boostUsed = false; G.late = true; }   // ran off the edge before jumping
      return true;
    }
    if (this.onGround) { if (T - G.off > 0.05) { this.gap = null; if (this.pathIdx < this.path.length) this.pathIdx++; } this.wish.copy(dir); this.moveSpeed = 5.2; return true; }
    // In the air: keep going until over the landing, then settle; correct sideways drift.
    const over = along > landing + 0.5; this.wish.copy(dir).multiplyScalar(over ? -1 : 1).addScaledVector(right, clamp(-side, -0.4, 0.4)); if (this.wish.lengthSq() > 1) this.wish.normalize(); this.moveSpeed = 8.2;
    if (!this.boostUsed && T - G.off > G.wake) {
      const v = this.vel.x * dir.x + this.vel.z * dir.z, vy = this.vel.y, y = this.pos.y, disc = vy * vy + 2 * 12.25 * y;
      const reach = disc < 0 ? -1 : along + v * (vy + Math.sqrt(disc)) / 12.25;
      if (reach < landing + 0.3 && vy < 1.2) {
        this.boostUsed = true; this.vel.y = 6.4; this.vel.x = this.vel.x * 0.8 + dir.x * 3.2; this.vel.z = this.vel.z * 0.8 + dir.z * 3.2; botAct('dbl', 'gap');
        playAt('boost', this.pos, 0.55, 1.05, 30); burst(V3(this.pos.x, this.pos.y + 0.6, this.pos.z), TEAM_COLOR[this.team], 10, 3, 0.35);
      }
    }
    return true;
  }
  // Over a box in the way instead of round it: run at it and jump; a tall one needs the thruster at the top of the jump.
  // Slower hands fire the thruster later and scrape the edge, or don't make it and have to go again.
  boxMove(T) {
    const G = this.gap, dir = V3(G.to.x - G.from.x, 0, G.to.z - G.from.z).normalize(), right = V3(-dir.z, 0, dir.x), tall = G.box === 'm';
    const along = (this.pos.x - G.from.x) * dir.x + (this.pos.z - G.from.z) * dir.z, side = (this.pos.x - G.from.x) * right.x + (this.pos.z - G.from.z) * right.z;
    const done = ok => { this.gap = null; if (ok) { if (this.pathIdx < this.path.length) this.pathIdx++; } else { this.path = []; this.pathIdx = 0; this.nextRepath = 0; } return ok; };
    if (T - G.t0 > 3) return done(false);
    if (G.wake === undefined) G.wake = Math.max(0, lerp(0.22, 0.02, clamp(this.ab.tech, 0, 1)) + gauss() * 0.04);
    this.stanceWant = 'stand'; this.focus = V3(G.to.x + dir.x * 6, 1.5, G.to.z + dir.z * 6); this.lookWhy = 'box';
    this.wish.copy(dir).addScaledVector(right, clamp(-side, -0.4, 0.4)).normalize(); this.moveSpeed = 6.5; this.wantSprint = !G.jumped;
    if (!G.jumped) {
      const face = CELL - (tall ? 1.2 : 0.83 + 0.45 * Math.abs(dir.x)), lead = (tall ? 1.3 : 0.9) + Math.hypot(this.vel.x, this.vel.z) * 0.12;
      if (Math.abs(side) > 0.9) { this.wish.copy(right).multiplyScalar(-Math.sign(side)); this.moveSpeed = 4; }   // line up with it first
      else if (this.onGround && along > face - lead) { this.vel.y = 5.4; this.onGround = false; this.boostUsed = false; G.jumped = true; botAct('hop', tall ? 'tall-box' : 'box'); }
      return true;
    }
    if (tall && !this.onGround && !this.boostUsed && this.vel.y < 1.6 - G.wake * 12.25 && along < CELL + 0.4) {
      this.boostUsed = true; this.vel.y = 6.4; botAct('dbl', 'tall-box'); playAt('boost', this.pos, 0.55, 1.05, 30); burst(V3(this.pos.x, this.pos.y + 0.6, this.pos.z), TEAM_COLOR[this.team], 10, 3, 0.35);
    }
    if (this.onGround && this.pos.y < 0.3) { if (along > CELL + 0.6) return done(true); if (T - G.t0 > 0.6) return done(false); }
    return true;
  }
  // Is there floor under a step of (vx, vz) from here? Used to stay off edges unless jumping on purpose.
  floorStep(vx, vz) {
    const s = Math.hypot(vx, vz); if (s < 0.05) return true;
    const k = (s * 0.1 + 0.35) / s; return MAP.floorUnder(this.pos.x + vx * k, this.pos.z + vz * k);
  }
  // Getting up there: run at the edge, jump, fire the thruster at the top of the jump and pull onto it.
  perchMove(T, dt, enemy, preAim) {
    const P = this.perch;
    if (P.phase === 'go') {
      const moving = this.followPath('sprint');
      this.focus = enemy ? this.aim : preAim;
      if (Math.hypot(P.from.x - this.pos.x, P.from.z - this.pos.z) < 1.1 || (!moving && this.pathIdx >= this.path.length)) { P.phase = 'climb'; P.t0 = T; P.jumped = false; }
      return true;
    }
    if (P.phase === 'climb') {
      const dir = V3(P.top.x - this.pos.x, 0, P.top.z - this.pos.z), d = dir.length(); dir.normalize();
      this.focus = V3(P.top.x, P.top.y + 1.5, P.top.z).addScaledVector(dir, 6);
      if (!P.jumped) {
        this.wish.copy(dir); this.moveSpeed = 5.2;
        if (this.onGround && d < 2.9) { this.vel.y = 5.4; this.onGround = false; P.jumped = true; this.boostUsed = false; }
      } else {
        this.vel.x = dir.x * 4.2; this.vel.z = dir.z * 4.2;                       // pull toward the top while airborne
        if (!this.boostUsed && this.vel.y < 1.3) { this.boostUsed = true; this.vel.y = 6.6; playAt('boost', this.pos, 0.55, 1.05, 30); burst(V3(this.pos.x, this.pos.y + 0.6, this.pos.z), TEAM_COLOR[this.team], 10, 3, 0.35); }
        if (this.onGround && this.pos.y > 2.2) { P.phase = 'hold'; P.until = T + rand(7, 15) * (0.6 + this.style.camp); botAct('dbl', 'perch'); this.vel.x = this.vel.z = 0; BOT_STATS.perch++; return true; }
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
  // The flattest throw that reaches the spot without hitting a wall on the way (then higher lobs); null if there's none.
  throwArc(start, target) {
    const d = Math.hypot(target.x - start.x, target.z - start.z), a = V3(), b = V3();
    for (const k of [1, 1.25, 1.55]) {
      const T = clamp(d / 11 * k, 0.6, 2), vel = V3((target.x - start.x) / T, (target.y + 0.1 - start.y) / T + 0.5 * 12.25 * T, (target.z - start.z) / T);
      const at = (t, o) => o.set(start.x + vel.x * t, start.y + vel.y * t - 0.5 * 12.25 * t * t, start.z + vel.z * t);
      let ok = true; for (let i = 0; i < 7 && ok; i++) ok = lineClear(at(T * 0.92 * i / 7, a), at(T * 0.92 * (i + 1) / 7, b));
      if (ok) return vel;
    }
    return null;
  }
  throwAt(target) {
    const start = this.eyePos().addScaledVector(dirFrom(this.yaw, 0), 0.4);
    const vel = this.throwArc(start, target); if (!vel) return false;
    this.throwGrenade(start, vel); return true;
  }
  botShot() { const R = this.tryFire(); if (R.fired) { this.statShots = (this.statShots || 0) + 1; if (R.hit) { if (this.eng) this.eng.dealt += this.weapon.dmg * (R.head ? this.weapon.head : 1); this.statHits = (this.statHits || 0) + 1; if (R.head) this.statHeads = (this.statHeads || 0) + 1; this.noteHit(R); } } return R.fired; }
  // Last hit, for the hitmarker when you spectate this bot (white hit, gold headshot, red kill).
  noteHit(R, head = R.head) { this.hitT = gameTime; this.hitKill = !!R.kill; this.hitHead = !!head; }

  // ---------------------------------------------------------------- acting (decisions: 06b_brain.js)
  followPath(speed, lookAhead = true) {
    if (this.pathIdx >= this.path.length) return false;
    // Head for the furthest waypoint with a clear walk to it. Never go back to touch one that was run past or left
    // behind in a fight.
    if (gameTime >= (this.nextSkip || 0)) {
      this.nextSkip = gameTime + 0.12;
      while (this.pathIdx < this.path.length - 1 && !this.path[this.pathIdx].gap && !this.path[this.pathIdx + 1].gap && this.walkLine(this.pos, this.path[this.pathIdx + 1])) this.pathIdx++;
    }
    let wp = this.path[this.pathIdx], to = V3(wp.x - this.pos.x, 0, wp.z - this.pos.z);
    const last = this.pathIdx === this.path.length - 1;
    if (to.length() < (last ? 0.5 : 0.9)) { this.pathIdx++; if (this.pathIdx >= this.path.length) return false; wp = this.path[this.pathIdx]; to.set(wp.x - this.pos.x, 0, wp.z - this.pos.z); }
    if (wp.gap) { if (this.state === 'engage') return false;   // not in the middle of a gunfight
      this.gap = { from: wp.gap.from, to: wp.clone(), n: wp.gap.n, box: wp.gap.box, t0: gameTime, run: false, jumped: false }; return this.gapMove(gameTime); }
    // speed: a cap (5.2 walk); Infinity or 'sprint' sprints when the body allows it (see locomotion).
    this.wish.copy(to.normalize()); if (speed === 'sprint') { this.wantSprint = true; this.moveSpeed = 8.2; } else this.moveSpeed = speed;
    if (lookAhead) this.focus = V3(wp.x, this.pos.y + 1.5, wp.z);
    return true;
  }
  update(dt) {
    super.update(dt);
    if (this.dead) return;
    const T = gameTime;
    this.wish.set(0, 0, 0); this.wantSprint = false; this.moveSpeed = 0;
    if (game.over) {   // match over: stand still (no sliding feet)
      this.vel.x = this.vel.z = 0; this.adsWant = false; this.slideUntil = -1; this.target = null;
      this.syncModel(dt); return;
    }
    if (T >= this.nextThink) { this.think(); this.nextThink = T + this.ab.think; }
    if (this.target && this.target.dead) this.targetGone(T, true);
    const moving = this.drive(T, dt);
    this.separate(T);
    this.updateAds(T, dt);
    this.updateStance(T);
    this.moveTricks(T, dt);
    this.locomotion(T, dt, moving);
    this.aimUpdate(T, dt);
    this.trigger(T, dt);
    // Reload during lulls (when: 06b_brain.js decides; an empty mag always).
    if (!this.reloading && this.mag.mag < this.weapon.mag && (this.mag.mag === 0 || (!this.target && this.wantReload))) this.startReload();
    this.syncModel(dt);
  }
  // Your speeds and acceleration: sprint 8.2 (forward only, not aiming, not right after firing), walk 5.2, aiming 3.2,
  // crouched 2.6, prone 1.25; a slide keeps its push and bleeds speed.
  locomotion(T, dt, moving) {
    const sliding = T < this.slideUntil, hv = V3(this.vel.x, 0, this.vel.z), look = dirFrom(this.yaw, 0);
    const fwd = this.wish.x * look.x + this.wish.z * look.z;
    this.sprinting = this.wantSprint && this.stance === 'stand' && !this.adsWant && this.adsA < 0.2 && this.onGround && !sliding && fwd > 0.35 && T - this.lastFire > 0.3 && !this.reloading;
    const speed = this.sprinting ? 8.2 : this.stance === 'prone' ? 1.25 : this.stance === 'crouch' ? 2.6 : lerp(5.2, 3.2, this.adsA);
    const ws = Math.min(speed, this.moveSpeed || speed);
    if (sliding && this.onGround) { const s = Math.max(0, hv.length() - 4.2 * dt); hv.setLength(s); if (s < 3) this.slideUntil = -1; }
    else if (this.onGround) { const dv = this.wish.clone().multiplyScalar(ws).sub(hv), len = dv.length(); if (len > 0) hv.addScaledVector(dv, Math.min(1, 55 * dt / len)); }
    else if (this.wish.lengthSq() > 0.01 && (this.gap || this.floorStep(hv.x + this.wish.x * 2, hv.z + this.wish.z * 2))) { const before = hv.length(); hv.addScaledVector(this.wish, 14 * dt); const cap = Math.max(before, ws); if (hv.length() > cap) hv.setLength(cap); }
    const st = sliding ? 'crouch' : this.stance;
    this.height = sliding ? 1.2 : st === 'prone' ? 0.62 : st === 'crouch' ? 1.4 : 1.85; this.eye = sliding ? 1.05 : st === 'prone' ? 0.42 : st === 'crouch' ? 1.25 : 1.65;   // crouch matches the squat pose
    // Nobody strafes off a ledge they can see: without a planned jump, drop the part of the step that has no floor.
    let edge = false;
    if (this.onGround && !this.gap && this.pos.y < 1 && MAP.floorUnder(this.pos.x, this.pos.z) && !this.floorStep(hv.x, hv.z)) {
      edge = true;
      if (this.floorStep(hv.x, 0)) hv.z = 0; else if (this.floorStep(0, hv.z)) hv.x = 0; else hv.set(0, 0, 0);
      this.slideUntil = Math.min(this.slideUntil, T);
    }
    this.vel.x = hv.x; this.vel.z = hv.z; this.blocked = false;
    moveBody(this, dt); if (edge) this.blocked = true;
    // Walking into something: hop and find another way, as a person would.
    if (moving && this.onGround && !sliding && Math.hypot(this.vel.x, this.vel.z) < 0.4) this.stuck += dt; else this.stuck = 0;
    if (this.stuck > 0.7) {
      this.stuck = 0; this.stance = 'stand'; this.vel.y = 5.4; this.onGround = false; this.strafe *= -1; this.nextRepath = 0; botAct('hop', 'stuck');
      if (this.state === 'roam' || this.state === 'plan') this.makePlan('stuck');
    }
  }
  syncModel(dt) {
    const m = this.model; if (!m) return;
    m.group.position.copy(this.pos); m.group.rotation.y = this.yaw;
    const sp = Math.hypot(this.vel.x, this.vel.z);
    this.walk += dt * sp * 2.2;
    const stride = clamp(sp / 4, 0, 1), swing = Math.sin(this.walk) * 0.56 * stride;
    // Crouch / prone pose.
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
