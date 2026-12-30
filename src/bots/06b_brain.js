
// =====================================================================  bot brain: a plan per life, fights, moves
// On spawn each bot makes a plan from its playstyle, the mode, its mood and what its team knows ("flank right to
// the hill", "hold the catwalk", "go get the guy who just killed me") and sticks to it until something worth
// reacting to happens: an enemy noticed or heard, being shot, low health, the hill moving, a callout nearby, or
// the plan being done. Every move (slide, jump, double jump, crouch, prone, grenade) has a situation that triggers
// it; how often and how well it's pulled off comes from rank and playstyle. Nothing runs on a random timer.
const chance = p => Math.random() < p;

// Direction index (0..23) for a yaw given as -dx, -dz (yaw 0 looks down -z).
function viewDir(mx, mz) { const a = Math.atan2(mx, mz) / (Math.PI * 2) * VIEW_DIRS; return ((Math.round(a) % VIEW_DIRS) + VIEW_DIRS) % VIEW_DIRS; }
function offMapAt(cx, cy, k) { return OFFMAP[(cy * MAP.w + cx) * VIEW_DIRS + (k + VIEW_DIRS) % VIEW_DIRS] === 1; }
function viewAt(cx, cy, k) { const b = (cy * MAP.w + cx) * VIEW_DIRS, n = VIEW_DIRS; return VIEW[b + (k + n) % n] + 0.5 * (VIEW[b + (k + 1) % n] + VIEW[b + (k + n - 1) % n]); }

// Map sense (once per map): corners and doorways where people appear, and power positions.
function computeMapSense() {
  ANGLES.length = 0; POWER.length = 0;
  const W = MAP.w, H = MAP.h, open = (x, y) => MAP.walkable(x, y), block = (x, y) => cellBlocksSight(x, y);
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    if (!open(x, y)) continue;
    // Doorway: blocked on two opposite sides, open along the other axis.
    const door = (block(x - 1, y) && block(x + 1, y) && open(x, y - 1) && open(x, y + 1)) || (block(x, y - 1) && block(x, y + 1) && open(x - 1, y) && open(x + 1, y));
    // Corner: the end of a wall (a blocked diagonal with both cells beside it open), where someone steps out.
    let corner = false;
    for (const [dx, dy] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) if (block(x + dx, y + dy) && open(x + dx, y) && open(x, y + dy)) corner = true;
    if (door || corner) ANGLES.push({ p: MAP.toWorld(x, y, 1.55), x, y });
  }
  // Power positions: many cells in view within ~30 m, cover beside, not by the void.
  const cand = [];
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    if (!open(x, y) || VOID_NEAR[y * W + x]) continue;
    const cover = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => SOLID.includes(MAP.at(x + a, y + b)) || MAP.at(x + a, y + b) === 'c');
    if (!cover) continue;
    let n = 0, sx = 0, sy = 0;
    for (let yy = Math.max(0, y - 10); yy <= Math.min(H - 1, y + 10); yy += 2) for (let xx = Math.max(0, x - 10); xx <= Math.min(W - 1, x + 10); xx += 2) {
      if (!open(xx, yy) || (xx === x && yy === y) || !gridLOS(x, y, xx, yy)) continue;
      const d = Math.hypot(xx - x, yy - y); n += d; sx += (xx - x) * d; sy += (yy - y) * d;
    }
    const lowCover = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => MAP.at(x + a, y + b) === 'c');
    cand.push({ p: MAP.toWorld(x, y), x, y, view: n, low: lowCover, look: MAP.toWorld(x + sx / (n || 1) * 3, y + sy / (n || 1) * 3, 1.5) });
  }
  VIEW = new Float32Array(W * H * VIEW_DIRS);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (!open(x, y)) continue; const base = (y * W + x) * VIEW_DIRS;
    for (let yy = Math.max(0, y - 14); yy <= Math.min(H - 1, y + 14); yy++) for (let xx = Math.max(0, x - 14); xx <= Math.min(W - 1, x + 14); xx++) {
      const d = Math.hypot(xx - x, yy - y); if (d < 2 || d > 14 || !open(xx, yy) || !gridLOS(x, y, xx, yy)) continue;
      VIEW[base + viewDir(-(xx - x), -(yy - y))] += 1;   // each cell counts once: far ground fills more cells of a direction
    }
  }
  EXPOSED = new Float32Array(W * H); let most = 1;
  for (let i = 0; i < W * H; i++) { let n = 0; for (let k = 0; k < VIEW_DIRS; k++) n += VIEW[i * VIEW_DIRS + k]; EXPOSED[i] = n; if (n > most) most = n; }
  for (let i = 0; i < W * H; i++) EXPOSED[i] /= most;
  OFFMAP = new Uint8Array(W * H * VIEW_DIRS);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (open(x, y)) for (let k = 0; k < VIEW_DIRS; k++) {
    const a = k / VIEW_DIRS * Math.PI * 2, dx = -Math.sin(a), dy = -Math.cos(a); let floor = 0, wall = false;
    for (let r = 0.6; r < 20; r += 0.5) { const cx = Math.floor(x + 0.5 + dx * r), cy = Math.floor(y + 0.5 + dy * r); if (cx < 0 || cy < 0 || cx >= W || cy >= H) break; if (cellBlocksSight(cx, cy)) { wall = true; break; } if (MAP.hasFloor(cx, cy)) floor += 0.5; }
    if (!wall && floor * CELL < 12) OFFMAP[(y * W + x) * VIEW_DIRS + k] = 1;
  }
  cand.sort((a, b) => b.view - a.view);
  for (const c of cand) { if (POWER.length >= 24) break; if (POWER.every(p => Math.hypot(p.x - c.x, p.y - c.y) >= 3)) POWER.push(c); }
}

// Guns that only work close up (shotguns, the twin Gemini): covered routes, the pistol for anyone far off, and running in when that's the only way.
function closeOnly(w) { return w.pellets > 1 || !!w.dual || !!w.fists; }

// How much more a Hardpoint player leans to the hill than their playstyle alone says. 1.6 won 62% of 280 matches against 1, but flankers stopped
// flanking (66% of their plans -> 16%); leaving flankers and lurkers at 1 kept them, and won nothing (50%).
// 1.3 won 56% of 560 and flankers still flank on a third of their plans. P.hillPull: only set by tests/brainduel.py.
const HILL_PULL = 1.3;

// How Eliot moves, measured over four recorded matches (tools/bots/moveprofile.py, 2026-12-24; K/D 1.77, level with the best bots). The best bots take it over: not at all
// at rank `from`, fully at `full`. Every move keeps its own trigger and the playstyle still scales it; only how often and when changes. Summary numbers only.
const MOVE_REF = { from: 0.65, full: 0.9, cancel: 0.97, cancelAt: 0.17,   // nearly every slide ends in a jump, 0.17 s in
  thruster: 0.45,                                                       // a second jump on under half of his running jumps
  flip: 0.8,                                                            // quicker strafing (80 changes a minute, bots 45-61)
  strafeJump: 0.4, airDodge: 0.08, startTrick: 0.5, drop: 0.25, crouchSpam: 0.2, holdCrouch: 0.2 };   // times the bots' own chance: hardly any thruster, prone or crouch in a fight

Object.assign(Bot.prototype, {
  // 0..1: how much this player moves like that. P.plainMove: only set by tests/brainduel.py.
  moveLike() { return this.P.plainMove ? 0 : clamp((this.P.rank - MOVE_REF.from) / (MOVE_REF.full - MOVE_REF.from), 0, 1); },
  asRef(k) { return lerp(1, MOVE_REF[k], this.moveLike()); },
  // ---------------------------------------------------------------- the brain tick
  think() {
    const T = gameTime, dt = Math.min(0.5, T - this.lastThinkT);
    this.lastThinkT = T;
    if (this.pendingOrbital && T >= (this.nextOrbitalTry || 0)) { this.nextOrbitalTry = T + 2; if (this.callOrbital()) this.pendingOrbital = false; }
    const danger = this.findDanger(); if (danger) { this.fleeFrom.copy(danger); this.fleeUntil = T + 1.2; }
    this.perceive(dt);
    this.glanceMap(T);
    const nt = this.findTarget();
    if (nt !== this.target) {
      if (this.target) this.targetGone(T, false);
      if (nt) {
        this.target = nt; this.newEngagement(nt, T); this.fightStart(T, nt);
        // Caught mid-reload with enough rounds left to win the fight: good players cancel and shoot. Weaker ones
        // finish the reload (or don't think of it).
        if (this.reloading && this.mag.mag >= Math.ceil(this.weapon.mag * lerp(0.45, 0.2, this.ab.sense)) && chance(lerp(0.05, 0.95, this.ab.sense))) { this.reloading = false; botAct('reload', 'cancel'); }
      }
    }
    this.wantReload = !nt && this.mag.mag < this.weapon.mag * (this.ab.sense > 0.5 ? 0.6 : 0.75) * (this.weapon.mag > 60 ? 0.6 : 1) && (this.ab.sense < 0.4 || !this.myKnown(2).some(k => k.p.distanceTo(this.pos) < 22) || this.state === 'cover');
    if (this.weapon.heat) this.wantReload = false;   // the Ember has no reload: it cools whenever they aren't firing
    if (nt) {
      this.lastKnown.copy(nt.pos); this.lastKnownT = T; this.shareIntel(nt.pos); noteEnemy(this.clan, nt); this.know(nt, nt.pos);
      const shooting = T - (nt.lastFire ?? -9) < 1 && this.lastAttacker === nt && T - this.lastDamage < 2;
      this.lastSeen = { e: nt, p: nt.pos.clone(), vel: V3(nt.vel.x, 0, nt.vel.z), hp: nt.health, shooting, t: T, still: Math.hypot(nt.vel.x, nt.vel.z) < 0.5 };
      this.ownContactT = T; this.search = null; this.respondTo = null;
      this.fightThink(T, nt);
      return;
    }
    if (this.cur === 1 && T - this.lostSight > 0.7 && T - this.lastFire > 0.7) this.swapTo(0, 'back-to-primary') || (!this.ammo[0].mag && this.switchTo(0));
    this.bankThink(T);
    if (this.coverThink(T)) return;
    if (this.perch) {
      const hurt = this.health < 60 && T - this.lastDamage < 3;
      if (hurt || (this.perch.phase === 'hold' && T > this.perch.until)) { this.perch = null; this.makePlan('done'); }
      else { this.state = 'perch'; return; }
    }
    this.nadeCheck(T);
    this.interrupts(T);
    this.runPlan(T);
  },

  // ---------------------------------------------------------------- planning
  makePlan(why) {
    const T = gameTime, S = this.style, A = this.ab, F = rules().focus(this), hp = !!F;
    const opts = [], lean = this.P.planLean, add = (kind, w) => { if (w > 0) opts.push({ kind, w: w * (0.7 + Math.random() * 0.6) * (lean && lean[kind] !== undefined ? lean[kind] : 1) * rules().lean(this, kind) }); };   // planLean, leaveAt: only set by tests/brainduel.py
    if (hp) { add('hill', (0.45 + S.obj * 1.2) * (this.P.hillPull ?? F.pull ?? HILL_PULL)); if (A.sense > 0.25) add('anchor', S.camp * 0.8 + S.hold * 0.2); }
    // The gun shapes the plan: short guns go looking for close fights, long ones for sightlines.
    const G = { smg: { push: 1.2, flank: 1.3, power: 0.3, perch: 0.6 }, shotgun: { push: 1.1, flank: 1.4, power: 0.15, perch: 0.3 }, fists: { push: 1.2, flank: 1.6, power: 0, perch: 0 }, lmg: { push: 0.6, flank: 0.4, power: 1.5, perch: 0.9 }, sniper: { push: 0.35, flank: 0.5, power: 2.1, perch: 1.5 } }[this.weapons[0].cat] || { push: 1, flank: 1, power: 1, perch: 1 };
    add('push', aggroNow(this) * (hp ? 0.55 : 1) * G.push);
    add('flank', S.flank * (hp ? 0.75 : 1) * G.flank);
    if (POWER.length) add('power', S.camp * (hp ? 0.35 : 0.85) * G.power);
    if (PERCHES.length) add('perch', (0.3 + S.camp * 0.5 + S.jump * 0.35) * A.tech * (hp ? 0.6 : 1) * G.perch);   // high ground: good movers, not only campers
    const rv = this.P.revenge;
    if (why === 'spawn' && rv && T - rv.t < 10 && !rv.e.dead) add('revenge', aggroNow(this) * 0.7 + Math.max(0, -this.P.mood) * Math.max(0, S.tilt) * 0.6);
    if (this.style === PLAYSTYLES.support && !SOLO) add('support', 0.9);
    add('roam', 0.15);
    opts.sort((a, b) => b.w - a.w);
    const kind = opts[0].kind, P = { kind, made: T, why, text: '' };
    this.plan = P; this.hpAnchor = false; this.path = []; this.pathIdx = 0; this.search = null; this.respondTo = null;
    const enemySide = this.homeEnd() === 0 ? -1 : 1, laneX = MAP_DEF.laneX;
    if (kind === 'hill') P.text = 'play ' + F.name;
    else if (kind === 'anchor') { this.hpAnchor = true; P.kind = 'hill'; P.text = `guard the way to ${F.name}`; }
    else if (kind === 'push') { P.goal = this.pushGoal(); P.text = 'push up'; }
    else if (kind === 'flank') {
      const side = this.lane() !== 0 ? Math.sign(this.lane()) : chance(0.5) ? 1 : -1, sx = side * laneX * (this.homeEnd() === 0 ? 1 : -1) * 1.5;
      P.via = this.snap(V3(sx, 0, rand(-6, 6))); const h = hp ? (F.now || F.next || F.first) : null;
      P.goal = h ? h.center.clone() : [0, 1, 2, 3].map(() => this.snap(V3(sx * rand(0.3, 0.9), 0, enemySide * rand(12, 32)))).sort((a, b) => this.onward(b) - this.onward(a))[0];
      if (why !== 'spawn' && (this.onward(P.via) < 0 || P.via.z * enemySide < this.pos.z * enemySide - 4)) P.viaDone = true;
      if (h && P.via.distanceTo(this.pos) + P.via.distanceTo(h.center) > 1.7 * h.center.distanceTo(this.pos)) P.viaDone = true;   // the side route would mean running past the hill and back   // already past the side route
      P.toHill = !!h; P.text = `flank ${side * (this.homeEnd() === 0 ? 1 : -1) > 0 ? 'right' : 'left'}${h ? ' to ' + F.name : ''}`;
    } else if (kind === 'power') {
      const spot = this.pickPower(); if (!spot) return this.fallbackPlan(P);
      P.goal = spot.p.clone(); P.look = this.threatLook(spot); P.low = spot.low; P.hold = rand(10, 22) * (0.5 + S.camp); P.text = 'hold a power position';
    } else if (kind === 'perch') { if (!this.choosePerch()) return this.fallbackPlan(P); P.text = 'take high ground'; }
    else if (kind === 'revenge') { P.goal = rv.p.clone(); P.target = rv.e; P.text = 'go after ' + rv.e.name; this.lastKnown.copy(rv.p); this.lastKnownT = rv.t; }
    else if (kind === 'support') { P.mate = this.pickMate(); if (!P.mate) return this.fallbackPlan(P); P.text = 'stick with ' + P.mate.name; }
    else return this.fallbackPlan(P);
  },
  planHill(text) { this.plan = { kind: 'hill', made: gameTime, why: 'hill', text }; this.hpAnchor = false; this.path = []; this.pathIdx = 0; this.perch = null; },
  fallbackPlan(P) { if (rules().stay && rules().focus(this)) return this.planHill('play ' + rules().focus(this).name); P.kind = 'roam'; P.goal = this.roamGoal(); P.text = 'roam'; this.plan = P; },
  // Wandering: a spot in the contested middle or the enemy's half, toward this bot's lane, away from teammates.
  roamGoal() {
    const enemyHalf = this.homeEnd() === 0 ? [1, 12] : [MAP.h - 13, MAP.h - 2], laneX = (this.homeEnd() === 0 ? 1 : -1) * this.lane() * MAP_DEF.laneX;
    let best = null, bestScore = -1e9;
    for (let k = 0; k < 14; k++) {
      const x = chance(0.55) ? randInt(4, MAP.w - 5) : randInt(1, MAP.w - 2), y = chance(0.55) ? randInt(6, MAP.h - 7) : randInt(...enemyHalf);
      if (!MAP.walkable(x, y)) continue;
      const p = MAP.toWorld(x, y), score = rand(0, 8) - Math.abs(p.x - laneX) * 0.25 - this.crowdAt(p, 12) * 14 + this.onward(p) * 7;
      if (score > bestScore) { bestScore = score; best = p; }
    }
    if (best) return best;
    const [x, y] = randomWalkable(); return MAP.toWorld(x, y);
  },
  snap(p) { const [x, y] = nearestWalkable(...MAP.cellOf(p)); return MAP.toWorld(x, y, 0); },
  // How much p lies ahead of the way this player is already going (-1 behind .. 1 ahead), 0 if standing.
  onward(p) {
    const sp = Math.hypot(this.vel.x, this.vel.z), dx = p.x - this.pos.x, dz = p.z - this.pos.z, d = Math.hypot(dx, dz);
    return sp < 2 || d < 1 ? 0 : (this.vel.x * dx + this.vel.z * dz) / (sp * d);
  },
  // Coming out of a chase or round the side route: if the old goal now lies behind, pick one that carries on from here.
  keepGoing(P) {
    if ((P.kind === 'push' || P.kind === 'roam' || (P.kind === 'flank' && !P.toHill)) && P.goal && this.onward(P.goal) < 0) { P.goal = this.pushGoal(); if (P.via) P.viaDone = true; P.arrived = false; }
  },
  pushGoal() {
    const enemySide = this.homeEnd() === 0 ? -1 : 1, laneX = (this.homeEnd() === 0 ? 1 : -1) * this.lane() * MAP_DEF.laneX;
    let best = null, bs = -1e9;
    for (let k = 0; k < 12; k++) {
      const p = this.snap(V3(laneX + (k < 7 ? rand(-12, 12) : rand(-40, 40)), 0, enemySide * rand(-4, 26)));
      const s = -this.crowdAt(p, 10) * 10 - Math.abs(p.x - laneX) * 0.2 + rand(0, 6) + (this.myKnown(6).some(q => q.p.distanceTo(p) < 15) ? 8 * aggroNow(this) : 0) + this.onward(p) * 9 - (p.distanceTo(this.pos) < 9 ? 8 : 0);
      if (s > bs) { bs = s; best = p; }
    }
    return best;
  },
  pickPower() {
    const enemySide = this.homeEnd() === 0 ? -1 : 1, F = rules().focus(this), h = F ? F.now || F.next : null;
    let best = null, bs = -1e9;
    for (const s of POWER) {
      const d = s.p.distanceTo(this.pos); if (d > 60) continue;
      if (this.mates().some(m => (m.plan && m.plan.goal && m.plan.goal.distanceTo(s.p) < 5) || m.pos.distanceTo(s.p) < 4)) continue;
      let sc = s.view * 0.05 - d * 0.3 + enemySide * s.p.z * 0.15 + rand(0, 4);
      if (h) sc -= Math.abs(Math.hypot(s.p.x - h.center.x, s.p.z - h.center.z) - 16) * 0.5;
      if (sc > bs) { bs = sc; best = s; }
    }
    return best;
  },
  // Which way to watch from a held spot: the sightline facing where enemies come from (the hill, recent sightings,
  // the enemy's side of the map), not just the widest view.
  threatLook(spot) {
    const W = MAP.w, H = MAP.h, enemySide = this.homeEnd() === 0 ? -1 : 1, F = rules().focus(this), h = F ? F.now || F.next : null;
    const tx = h ? h.center.x - spot.p.x : 0, tz = h ? h.center.z - spot.p.z : enemySide * 30, tl = Math.hypot(tx, tz) || 1;
    const known = this.myKnown(8);
    let sx = 0, sz = 0;
    for (let yy = Math.max(0, spot.y - 14); yy <= Math.min(H - 1, spot.y + 14); yy += 2) for (let xx = Math.max(0, spot.x - 14); xx <= Math.min(W - 1, spot.x + 14); xx += 2) {
      if ((xx === spot.x && yy === spot.y) || !gridLOS(spot.x, spot.y, xx, yy)) continue;
      const p = MAP.toWorld(xx, yy), dx = p.x - spot.p.x, dz = p.z - spot.p.z, d = Math.hypot(dx, dz); if (d < 4) continue;
      let wgt = d * Math.exp(2.5 * (dx * tx + dz * tz) / (d * tl));
      if (known.some(k => Math.hypot(k.p.x - p.x, k.p.z - p.z) < 6)) wgt *= 3;
      sx += dx / d * wgt; sz += dz / d * wgt;
    }
    const l = Math.hypot(sx, sz); if (!l) return spot.look.clone();
    return V3(spot.p.x + sx / l * 15, spot.p.y + 1.5, spot.p.z + sz / l * 15);
  },
  pickMate() {
    let best = null, bd = 1e9;
    for (const m of this.mates()) { if (m.plan && (m.plan.kind === 'power' || m.plan.kind === 'support')) continue; const d = m.pos.distanceTo(this.pos); if (d < bd) { bd = d; best = m; } }
    return best;
  },
  // Following the plan.
  runPlan(T) {
    let P = this.plan; if (!P) { this.makePlan('none'); P = this.plan; }
    const E = this.errand = rules().errand(this, T); if (E) { this.state = 'plan'; if (this.pathGoal.distanceTo(E.goal) > 0.5 || this.pathIdx >= this.path.length || T >= this.nextRepath) { this.pathTo(E.goal); this.nextRepath = T + 1.5; const end = this.path[this.path.length - 1] || this.pos, far = Math.hypot(end.x - E.goal.x, end.z - E.goal.z); if (!this.gap && far > 0.3 && far < 3) this.path.push(E.goal.clone()); } return; } P = this.plan;   // routes end in the middle of a 3 m cell: the last steps go right onto the thing itself
    // Holding an angle after losing someone: stay on it (peeking in your own style) until they re-peek or it's stale.
    if (this.search && this.search.mode === 'hold') {
      const H = this.search;
      if (T < H.until && this.lastKnown.distanceTo(H.at) < 6 && !this.reloading) { this.state = 'hold'; this.holdAim = V3(H.at.x, H.at.y + 1.45, H.at.z); return; }
      if (P.kind === 'hill' && !this.hpAnchor) { this.search = null; this.respondTo = null; this.nextRepath = 0; return this.playHill(T); }   // objective players go back to the hill, not off after them
      this.search = { mode: 'push', at: this.predictedSpot(T) }; this.lastKnown.copy(this.search.at); this.lastKnownT = Math.max(this.lastKnownT, T - 3); this.nextRepath = 0;
    }
    // Hunting: a lost contact, a callout, a sound, the player who killed you.
    if ((this.search && this.search.mode === 'push') || this.respondTo || P.kind === 'revenge') {
      const goal = this.search ? this.search.at : this.respondTo ? this.respondTo : P.goal;
      if (T - this.lastKnownT < 8 || P.kind === 'revenge') {
        this.state = 'hunt';
        if (!this.huntRaw || this.huntRaw.distanceTo(goal) > 3 || this.pathGoal.distanceTo(this.huntRaw.pgv) > 0.1 || T >= this.nextRepath) { const same = this.huntRaw && this.huntRaw.distanceTo(goal) <= 3 && this.pathGoal.distanceTo(this.huntRaw.pgv) < 0.1; this.pathTo(same ? this.huntRaw.pgv : this.approachGoal(goal)); this.huntRaw = goal.clone(); this.huntRaw.pgv = this.pathGoal.clone(); this.nextRepath = T + 2; }
        if (this.pathIdx >= this.path.length && this.pos.distanceTo(goal) < 6) { this.search = null; this.respondTo = null; if (P.kind === 'revenge') this.makePlan('done'); }
        return;
      }
      this.search = null; this.respondTo = null; if (P.kind === 'revenge') { this.makePlan('done'); P = this.plan; }
      else this.keepGoing(P);
    }
    if (P.kind === 'hill') return this.playHill(T);
    if (P.kind === 'perch') { if (!this.perch) this.makePlan('done'); return; }
    this.state = 'plan';
    if (P.kind === 'support') {
      if (!P.mate || P.mate.dead) return this.makePlan('done');
      const m = P.mate, back = V3(this.pos.x - m.pos.x, 0, this.pos.z - m.pos.z); if (back.lengthSq() > 1) back.normalize().multiplyScalar(5);   // near them, on my own side
      const g = this.snap(m.pos.clone().add(back));
      // Stay loosely with them: when they turn or come my way, let them pass instead of running round behind them.
      const md = m.pos.distanceTo(this.pos), coming = m.vel.x * (this.pos.x - m.pos.x) + m.vel.z * (this.pos.z - m.pos.z) > 2;
      if (md < 10 && coming) { this.path = []; this.pathIdx = 0; }
      else if (md > 8 && T >= this.nextRepath) { this.pathTo(g); this.nextRepath = T + 1.2; }
      if (T - P.made > 40) this.makePlan('done');
      return;
    }
    const target = P.via && !P.viaDone ? P.via : P.goal;
    if (!target) return this.makePlan('none');
    const d = Math.hypot(target.x - this.pos.x, target.z - this.pos.z);
    if (!P.arrived) {
      if (d < (target === P.via ? 6 : 2.2) || (this.pathIdx >= this.path.length && this.pathGoal.distanceTo(target) < 1 && d < 6)) {
        if (target === P.via) { P.viaDone = true; if (!P.toHill) this.keepGoing(P); this.path = []; this.pathIdx = 0; return; }
        P.arrived = true; P.holdUntil = T + (P.hold || (P.kind === 'push' || P.kind === 'flank' || P.kind === 'roam' ? rand(1, 2.2) + this.style.hold * 2 : 0));   // got there: stop and watch a moment before deciding what's next
        if (P.toHill) this.planHill('play the objective');
        return;
      }
      if (this.pathGoal.distanceTo(target) > 1 || this.pathIdx >= this.path.length || T >= this.nextRepath) { this.pathTo(target); this.nextRepath = T + 4; }
    } else if (T >= P.holdUntil) this.makePlan('done');
  },
  // Coming at a spot from your own angle instead of everyone funnelling the same doorway.
  approachGoal(goal) {
    const hd = Math.hypot(goal.x - this.pos.x, goal.z - this.pos.z), lane = this.lane() * 0.6 + (this.P.q.phase % 2 - 1) * 0.4;
    const dir = V3(goal.x - this.pos.x, 0, goal.z - this.pos.z).normalize(), off = (hd > 10 ? 8 : 3) * this.style.flank * this.ab.sense;
    const g = goal.clone(); g.x += -dir.z * lane * off; g.z += dir.x * lane * off;
    return this.snap(g);
  },
  // Get on (or guard) what the mode is about: a hill, a flag ... Where exactly is the mode's own business (`objective` in its rulebook).
  playHill(T) {
    const obj = rules().objective(this); this.obj = obj;
    if (!obj) { if (rules().focus(this) && !game.live) { this.state = 'plan'; return; } if (this.state === 'hold') this.state = 'plan'; return this.makePlan('done'); }   // a new plan forgets the angle they were holding
    this.state = 'obj';
    let threat = T - this.lastKnownT < 3 && Math.hypot(this.lastKnown.x - this.pos.x, this.lastKnown.z - this.pos.z) < 14 ? this.lastKnown : null;
    if (!threat) { let bd = 14; for (const k of this.myKnown(3)) { const d = Math.hypot(k.p.x - this.pos.x, k.p.z - this.pos.z); if (d < bd) { bd = d; threat = k.p; } } }
    this.objLook = threat ? atFloor(threat.x, 1.5, threat.z) : obj.look;
    if (obj.anchor && threat && this.style.aggro > 0.3) { this.respondTo = threat.clone(); return; }   // anchors go check it
    const d = Math.hypot(obj.goal.x - this.pos.x, obj.goal.z - this.pos.z);
    if (d > 1.2 && (this.pathIdx >= this.path.length || this.pathGoal.distanceTo(obj.goal) > 1.5 || T >= this.nextRepath)) { this.pathTo(obj.goal); this.nextRepath = T + 2; }
  },
  // Things that change the plan, as they would for a person.
  interrupts(T) {
    const S = this.style, A = this.ab, aggro = aggroNow(this);
    // Shot by someone unseen: aggressive players go at them, the rest get to cover (coverThink) or hold.
    if (this.hitFrom && T - this.hitFrom.t < 0.3 && !this.search && aggro > 0.55 && this.health > 50) { this.respondTo = this.hitFrom.p.clone(); return; }
    // Heard someone close: investigate (aggressive) or hold the angle they'll come from (patient).
    const h = this.heard;
    if (h && h.look && T - h.t < 0.3 && !h.used && h.p.distanceTo(this.pos) < 24 && this.plan && this.plan.kind !== 'hill') {   // only if they actually noticed the sound
      h.used = true;
      if (chance(aggro)) this.respondTo = h.p.clone();
      else this.search = { mode: 'hold', at: h.p.clone(), until: T + rand(2, 4) * (0.6 + S.hold) };
      return;
    }
    // A teammate's callout (heard after a moment): worth going if nothing of your own is going on, it's close, and
    // fewer than two are already on it. Campers and hill players stay put.
    const intel = game.intel[this.clan];
    if (!this.respondTo && !this.search && T - intel.t > 0.4 && T - intel.t < 6 && intel.t > this.lastKnownT && T - this.ownContactT >= 6 && (this.lastGlance ?? -9) >= intel.t) {   // seen it on the map
      const k = this.plan ? this.plan.kind : 'roam';
      if (k === 'push' || k === 'roam' || k === 'support' || (k === 'flank' && chance(0.5)) || (k === 'hill' && this.hpAnchor)) {
        const d = Math.hypot(intel.p.x - this.pos.x, intel.p.z - this.pos.z), answering = this.mates().filter(m => m.respondTo && m.respondTo.distanceTo(intel.p) < 10).length;
        if (d < 35 && answering < 2 && chance((0.4 + aggro * 0.6) * (d > 14 && this.onward(intel.p) < -0.3 ? 0.3 : 1))) { this.lastKnown.copy(intel.p); this.lastKnownT = intel.t; this.respondTo = intel.p.clone(); }
        else this.lastKnownT = Math.max(this.lastKnownT, intel.t);   // heard it, decided not to go
      }
    }
    // Hardpoint: the hill moved or is about to; objective players drop what they're doing.
    const F = rules().focus(this);
    if (F && this.plan && this.plan.kind !== 'hill' && F.left > 0 && F.left < 6 && S.obj > 0.6 && !this.plan.rotated) { this.plan.rotated = true; this.planHill('rotate to the next hill'); }
  },
  // Hurt with no one in view: get to cover and let health come back. Smart players also back off to reload.
  coverThink(T) {
    const A = this.ab, threat = this.lastKnown;
    const hurt = this.health < lerp(40, 70, A.sense) * (1.3 - aggroNow(this) * 0.75) && T - this.lastDamage < 1.5;   // slayers stay in it far longer than anchors
    if (this.state !== 'cover' && hurt && T >= this.nextCoverTry) {
      this.nextCoverTry = T + 2.5;
      const c = this.findCover(threat);
      if (c) { this.cover = c; this.pathTo(c); this.state = 'cover'; this.coverStart = T; this.coverUntil = T + 5; botAct('cover', 'hurt'); return true; }
    }
    if (this.state === 'cover') {
      if ((!(this.health > 85 && !this.reloading) || T < this.lieInWait) && T < this.coverUntil) return true;
      this.cover = null; this.state = 'plan'; this.nextRepath = 0;
    }
    return false;
  },
  // Grenades at people the team knows are there but can't shoot: dug in behind cover, bunched up, camping a spot.
  // Where the throw really goes: people judge distance and angle by eye, worse from further away and with less practice.
  nadeSpot(p) {
    const s = lerp(2.6, 1.1, clamp(this.P.rank, 0, 1)) * Math.hypot(p.x - this.pos.x, p.z - this.pos.z) / 18;
    const q = V3(p.x + gauss() * s, p.y, p.z + gauss() * s); return MAP.floorUnder(q.x, q.z) ? q : p.clone();
  },
  nadeCheck(T) {
    // A throw already decided: turn to face the spot first and let go once roughly facing it (people don't lob
    // grenades sideways). Takes a moment; give up if it takes too long.
    const W = this.windup;
    if (W) {
      if (T > W.until) { this.windup = null; return; }
      const [y] = this.anglesTo(W.p);
      if (Math.abs(wrapAngle(y - this.yaw)) < 0.3) { if (this.throwAt(W.p)) { botAct('nade', W.why); this.nextGrenade = T + W.cd; } this.windup = null; }
      return;
    }
    if (this.grenades <= 0 || T < this.nextGrenade) return;
    const S = this.style, A = this.ab, F = rules().focus(this);
    for (const [e, k] of TEAM_INTEL[this.clan]) {
      if (e.dead || T - k.t > 4) continue;
      const key = e.name + '@' + Math.floor(k.t / 6);   // one decision per enemy per few seconds, not per sighting
      if (this.nadeDone.has(key)) continue;
      const d = Math.hypot(k.p.x - this.pos.x, k.p.z - this.pos.z); if (d < 9 || d > 30) continue;
      if ((this.notice.get(e) || 0) >= 1 && this.canSee(e)) continue;
      const [cx, cy] = MAP.cellOf(k.p), dug = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => SOLID.includes(MAP.at(cx + a, cy + b)) || MAP.at(cx + a, cy + b) === 'c');
      const bunch = this.myKnown(2.5).filter(q => q.p.distanceTo(k.p) < 7).length >= 2;
      const camper = this.lastSeen && this.lastSeen.e === e && this.lastSeen.still && this.lastSeen.p.distanceTo(k.p) < 3;
      const ducked = this.lastSeen && this.lastSeen.e === e && T - this.lastSeen.t < 4;   // I was just fighting them and they got out of sight
      const why = bunch ? 'bunched-up' : camper ? 'camper' : ducked ? 'flush-out' : dug ? 'behind-cover' : this.state === 'hunt' && this.lastKnown.distanceTo(k.p) < 6 ? 'before-push' : null;
      if (!why) continue;   // no reason yet: decide when there is one
      this.nadeDone.add(key);
      if (this.mates().some(m => m.pos.distanceTo(k.p) < 5)) continue;
      if (chance((0.25 + S.nade * 0.75) * lerp(0.35, 0.75, A.sense) * (bunch ? 1.6 : ducked || camper ? 1.5 : 1) * (F ? 0.6 : 1.4)) && this.throwArc(this.eyePos(V3()), k.p)) { this.windup = { p: this.nadeSpot(k.p), why, until: T + 1.2, cd: rand(5, 9) }; return; }
    }
    // Clearing an enemy-held hill before pushing in.
    const h = F && F.now;
    if (h && this.plan && this.plan.kind === 'hill' && F.foe && !inHill(this, h)) {
      const dh = Math.hypot(h.center.x - this.pos.x, h.center.z - this.pos.z), key = F.key + ':' + Math.floor(T / 15);
      if (dh > 8 && dh < 26 && !this.nadeDone.has(key)) {
        this.nadeDone.add(key);
        if (chance((0.25 + S.nade * 0.75) * lerp(0.25, 0.7, A.sense))) {
          const k = this.myKnown(3).find(q => q.p.x > h.min.x && q.p.x < h.max.x && q.p.z > h.min.z && q.p.z < h.max.z);
          this.windup = { p: (k ? k.p : atFloor(h.center.x, 0, h.center.z)).clone(), why: 'hill-clear', until: T + 1.2, cd: rand(6, 10) };
        }
      }
    }
  },

  // ---------------------------------------------------------------- fights
  // The moment a fight starts: does this player do something flashy when their hand starts moving?
  fightStart(T, e) {
    const A = this.ab, S = this.style, E = this.eng, d = Math.hypot(e.pos.x - this.pos.x, e.pos.z - this.pos.z);
    const look = e.aimDir ? e.aimDir(V3()) : dirFrom(e.yaw, 0), back = V3(this.pos.x - e.pos.x, 0, this.pos.z - e.pos.z).normalize();
    const threat = look.x * back.x + look.z * back.z > 0.9;   // they're looking at me
    const v = V3(this.vel.x, 0, this.vel.z), sp = v.length(), toE = V3(e.pos.x - this.pos.x, 0, e.pos.z - this.pos.z).normalize();
    if (this.sprinting && sp > 6 && d > 5 && d < 24 && v.normalize().dot(toE) > 0.5 && chance(A.tech * S.slide * 0.8)) E.trick = 'slide';
    else if (d < 22 && this.onGround && (threat || T - this.lastDamage < 0.6) && chance(Math.min(0.9, A.tech * A.tech * (0.6 + (S.prone + S.jump) * 0.4)) * this.asRef('startTrick'))) {
      // Good players have a move for the moment someone sees them, and pick it for the situation: over low cover
      // or at someone above, jump (shoot over it); close on open, level ground, drop to prone; otherwise their habit.
      const cover = this.lowCoverToward(e.pos), above = e.pos.y - this.pos.y > 1.2, level = Math.abs(e.pos.y - this.pos.y) < 0.6;
      E.trick = cover || above ? 'jump' : d < 14 && level ? (chance(0.35 + S.prone - S.jump * 0.5) ? 'prone' : 'jump') : chance(0.3 + S.jump * 0.5) ? 'jump' : 'prone';
    }
    E.style = (S.strafe === 'still' || this.weapon.zones) && d > 14 ? 'still' : S.strafe;   // snipers plant their feet
    this.state = 'engage';
  },
  fightThink(T, nt) {
    const A = this.ab, d = Math.hypot(nt.pos.x - this.pos.x, nt.pos.z - this.pos.z);
    if (this.state === 'cover' && T < this.coverUntil) return;
    this.state = 'engage';
    // Wrong gun for this distance? A rushed sniper pulls the pistol, so does a shotgun looking at someone far away; back to the
    // shotgun once they're close.
    const main = this.weapons[0], E0 = this.eng;
    if (E0 && this.cur === 0 && !E0.gunCheck && ((main.cat === 'sniper' && d < (main.mode === 'bolt' ? 9 : 5)) || (closeOnly(main) && d > main.reach * 1.25 && E0.outChecked))) { E0.gunCheck = true; if (chance(lerp(0.2, 0.9, A.sense))) this.swapTo(1, main.cat === 'sniper' ? 'rushed' : 'too-far'); }
    else if (this.cur === 1 && closeOnly(main) && d < (main.dual ? 12 : 8) && this.ammo[0].mag) this.swapTo(0, 'close-enough');
    // Getting out: badly hurt and still taking hits, or reloading with them far enough away. Smarter players do it
    // earlier; reckless ones stay in and trade.
    const taking = T - this.lastDamage < 1.2, low = this.health < lerp(25, 55, A.sense) * (1.25 - aggroNow(this) * 0.9);
    // Losing a fight they didn't start: they saw me first and I've taken clearly more than I've dealt (counted from
    // my own hitmarkers). Careful, smart players back off to cover once; reckless ones fight it out. Whoever saw
    // first, or is winning, commits and holds the trigger until the kill.
    const E = this.eng;
    let bail = false;
    if (E && E.theyFirst && !E.bailChecked && d > 7 && taking && (E.hp0 - this.health) > E.dealt + 30) {
      E.bailChecked = true; bail = chance(A.sense * (1.2 - aggroNow(this)) * 0.8);
      if (bail) botAct('back-off', 'losing');
    }
    const w = this.weapon, short = w.ideal < 10, out = d > w.reach * 1.25, eyed = nt.target === this || taking; let waitFor = false;   // eyed: they're on to me
    if (E && !bail && out && short && !E.outChecked && eyed) { E.outChecked = true; bail = chance(A.sense * (closeOnly(w) ? 1.3 : 0.7)); waitFor = bail; if (bail) botAct('back-off', 'out-ranged'); }   // an SMG or shotgun in someone else's long fight: break it off and come back closer
    if ((bail || (low && taking) || (this.reloading && d > 10 && A.sense > 0.45)) && T >= this.nextCoverTry) {
      this.nextCoverTry = T + 2.5;
      const c = this.findCover(nt.pos);
      if (c) { this.cover = c; this.pathTo(c); this.state = 'cover'; this.coverStart = T; this.coverUntil = T + 4; this.lieInWait = waitFor ? T + rand(1.8, 3.4) : 0;   // out of range: let them come to me, round the corner
        botAct('cover', waitFor ? 'out-ranged' : bail ? 'losing' : this.reloading ? 'reload-in-fight' : 'low-in-fight'); return; }
    }
    // Hardpoint hill players fight from the hill rather than chasing.
    if (this.plan && this.plan.kind === 'hill' && !this.hpAnchor) {
      const obj = rules().objective(this); this.obj = obj;
      if (obj && Math.hypot(obj.goal.x - this.pos.x, obj.goal.z - this.pos.z) > 3 && (T >= this.nextRepath || this.pathGoal.distanceTo(obj.goal) > 2)) { this.pathTo(obj.goal); this.nextRepath = T + 1.2; }
      return;
    }
    // Far: close in (aggressive players) or find a spot to shoot from (good game sense).
    // Smart players don't chase into someone else's advantage: not when outnumbered there, not at someone already
    // aiming at them across open ground.
    const theirs = this.myKnown(3).filter(k => k.p.distanceTo(nt.pos) < 9).length, ours = this.mates().filter(m => !m.dead && m.pos.distanceTo(this.pos) < 14).length + 1;
    const badPush = A.sense > 0.45 && (theirs > ours || nt.target === this);
    if (d > w.reach && (aggroNow(this) > 0.5 || short) && (!badPush || (closeOnly(w) && d < 17)) && T >= this.nextRepath) { this.pathTo(nt.pos); this.nextRepath = T + 1; this.fightPos = null; }
    else if (d > Math.min(9, w.ideal * 0.7) && T >= this.nextPos) {
      this.nextPos = T + rand(2.5, 4);
      this.fightPos = chance(A.sense * 0.9) ? this.findFightPos(nt) : null;
      if (this.fightPos && this.fightPos.distanceTo(this.pos) > 1.2) this.pathTo(this.fightPos); else this.path = [];
    }
  },
  targetGone(T, killed) {
    const was = this.target, wasFiring = this.firing; this.target = null; this.eng = null; this.firing = false; this.burstLeft = 0; this.fightPos = null;
    // Someone firing at a target that ducks out of sight keeps shooting where it was until they notice (dead
    // targets: the kill is obvious sooner).
    this.sprayUntil = wasFiring && was ? T + Math.max(0.08, this.ab.react * (killed || was.dead ? 0.35 : 0.7)) : 0;
    if (!was) return;
    this.lostSight = T;
    if (killed || was.dead) { this.afterKill(T); return; }
    if (this.lastSeen) this.decideSearch(T);
  },
  // After a kill: good players move off the spot (the killcam shows where they are) and reload in cover; weaker
  // ones reload right there.
  afterKill(T) {
    this.state = 'plan';
    // More of them about: stay in the sights and swing to the next one (good players chain kills; weaker ones drop
    // the sights and look around).
    const next = this.myKnown(2.5).filter(k => k.p.distanceTo(this.pos) < 35).sort((a, b) => a.p.distanceTo(this.pos) - b.p.distanceTo(this.pos))[0];
    if (next && chance(lerp(0.15, 0.95, this.ab.sense))) { this.stayAds = T + lerp(0.8, 2.5, this.ab.sense); this.nextLookAt = next.p.clone(); botAct('ads', 'stay-for-next'); }
    if (next || this.myKnown(2).some(k => k.p.distanceTo(this.pos) < 25)) return;
    if (this.mag.mag < this.weapon.mag * 0.7 && chance(this.ab.sense * 0.8 * (1 - aggroNow(this) * 0.7))) {
      const c = this.findCover(this.lastSeen ? this.lastSeen.p : this.lastKnown);
      if (c) { this.cover = c; this.pathTo(c); this.state = 'cover'; this.coverStart = T; this.coverUntil = T + 2.5; if (this.weapon.heat) this.lieInWait = T + 1.6; botAct('cover', 'reload-after-kill'); }
    }
  },
  // Lost sight of the enemy we were fighting: hold the angle for the re-peek, or push after them? Holding is likelier
  // for patient players, when hurt and when they were winning; pushing when they're weak (finish them: careless
  // players chase too far), when a teammate is close or when they were running away.
  decideSearch(T) {
    const L = this.lastSeen, S = this.style, A = this.ab; if (!L || T - L.t > 1.5) return;
    let p = S.hold - (aggroNow(this) - S.aggro);
    if (this.health < 60) p += 0.3;
    if (L.shooting) p += 0.15;
    p += { sniper: 0.3, lmg: 0.2, shotgun: -0.12, smg: -0.08 }[this.weapons[0].cat] || 0;
    if (L.hp < 50) p -= 0.35 + A.mistakes * 0.2;
    const away = L.vel.lengthSq() > 4 && (L.vel.x * (L.p.x - this.pos.x) + L.vel.z * (L.p.z - this.pos.z)) > 0;
    if (away) p -= 0.25;
    if (this.mates().some(m => Math.hypot(m.pos.x - this.pos.x, m.pos.z - this.pos.z) < 12)) p -= 0.15;
    const F = rules().focus(this), h = F && F.now;
    if (h && this.plan && this.plan.kind === 'hill') {
      const pred = this.predictedSpot(T), dH = Math.hypot(pred.x - h.center.x, pred.z - h.center.z);
      if (!this.hpAnchor || dH > Math.max(h.w, h.d) / 2 + 14) p = 1; else p -= 0.2;
    }
    if (chance(clamp(p, 0.05, h ? 1 : 0.9))) this.search = { mode: 'hold', at: L.p.clone(), until: T + rand(1.5, 3.5) * (0.6 + S.hold) };
    else { this.search = { mode: 'push', at: this.predictedSpot(T) }; this.lastKnown.copy(this.search.at); }
  },

  // ---------------------------------------------------------------- moving (every frame)
  drive(T, dt) {
    let moving = false; const e = this.target;
    if (this.corner && (e || T < this.fleeUntil || this.state === 'cover' || this.state === 'hold' || this.gap)) this.cornerEnd(T, e ? 'found' : 'left');
    if (this.gap && (this.gap.jumped || (T >= this.fleeUntil && this.state !== 'engage'))) { if (this.gapMove(T)) return true; } else this.gap = null;
    const preAim = V3(this.lastKnown.x, this.lastKnown.y + 1.5, this.lastKnown.z);
    if (T < this.fleeUntil) {   // a grenade or strike landing: run, whatever else is going on
      if (this.perch && this.perch.phase !== 'hold') this.perch = null;
      const away = this.escapeDir(T); this.lookWhy = 'flee';
      this.wish.copy(away); this.wantSprint = !e; this.moveSpeed = 8.2; this.stanceWant = 'stand';
      this.focus = e ? this.aim : atFloor(this.pos.x + away.x * 8, 1.5, this.pos.z + away.z * 8);
      return true;
    }
    this.stanceWant = 'stand';
    if (this.perch && this.state !== 'cover' && this.perchMove(T, dt, e, preAim)) return this.perch && this.perch.phase !== 'hold';
    if (this.state === 'cover') { moving = this.followPath(e ? 5.2 : 'sprint', !e); if (!moving && !e) { this.stanceWant = 'crouch'; this.stanceWhy = 'in-cover'; } }
    else if (e && this.state === 'engage') moving = this.fightMove(T, dt);
    else if (this.state === 'hold') moving = this.holdMove(T, dt);
    else if (!(this.errand?.run && this.state === 'plan') && this.cornerThink(T)) moving = this.cornerMove(T);
    else moving = this.followPath(this.travelSpeed(T));
    // Standing still on the plan (holding a power spot, the hill, a guard spot): crouch behind low cover, prone on a
    // long angle if that's your thing.
    if (!e && !moving && (this.state === 'plan' || this.state === 'obj')) this.holdPose(T);
    if (!e) this.pickLook(T, moving);
    if (!e && this.bank) { this.focus = this.bank.p; this.lookWhy = 'bank'; this.wantSprint = false; }
    return moving;
  },
  // A Rebound player who knows someone is round the corner (saw or heard them just now: own contacts only) looks for a wall
  // to bounce a couple of shots off.
  bankThink(T) {
    if (!this.weapon.bounces || this.bank || this.reloading || T < this.nextBank || this.mag.mag < 3 || this.gap || T < this.fleeUntil) return;
    this.nextBank = T + 0.5; const A = this.ab; if (A.sense < 0.3) return;
    const eye = this.eyePos(V3()), k = this.myKnown(1.6).map(q => ({ p: V3(q.p.x, q.p.y + 1.1, q.p.z), d: q.p.distanceTo(this.pos) })).filter(q => q.d > 2.5 && q.d < 13).sort((a, b) => a.d - b.d)[0];
    if (!k || lineClear(eye, k.p)) return;
    let best = null, bs = 0.8; const d = V3(), at = V3(), to = V3();
    for (let i = 0; i < 40; i++) {
      dirFrom(this.yaw + (i / 40) * Math.PI * 2, -0.03, d); const t = rayWorld(eye, d, 12); if (t === Infinity || t < 1) continue;
      const n = hitNormal(eye, d, t); if (n.y) continue;
      at.copy(eye).addScaledVector(d, t).addScaledVector(n, 0.03); const r = d.clone().addScaledVector(n, -2 * d.dot(n)); to.subVectors(k.p, at);
      const along = to.dot(r); if (along < 0.5 || t + along > 20) continue;
      const miss = to.addScaledVector(r, -along).setY(0).length(); if (miss < bs && lineClear(at, k.p)) { bs = miss; best = at.clone(); }
    }
    if (!best) return; this.nextBank = T + 4;
    if (chance(A.sense * 0.9)) { this.bank = { p: best, until: T + 1.3, shots: 2 }; botAct('bank', 'round-the-corner'); }
  },
  // Which way to run from a grenade: away from it, along open deck with room to get clear, not at a wall or the edge.
  escapeDir(T) {
    const F = this.fleeFrom, c = this.escape;
    if (c && T < c.until && c.from.distanceTo(F) < 2 && MAP.walkable(...MAP.cellOf(V3(this.pos.x + c.d.x * 1.8, 0, this.pos.z + c.d.z * 1.8)))) return c.d.clone();
    const away = V3(this.pos.x - F.x, 0, this.pos.z - F.z);
    if (away.lengthSq() < 0.01) dirFrom(this.yaw + Math.PI, 0, away); away.y = 0; away.normalize();
    const [cx, cy] = MAP.cellOf(this.pos), d = V3(); let best = away.clone(), bs = -1e9;
    for (let k = 0; k < VIEW_DIRS; k++) {
      dirFrom(k / VIEW_DIRS * Math.PI * 2, 0, d); let room = 0;
      while (room < 8 && MAP.walkable(...MAP.cellOf(V3(this.pos.x + d.x * (room + 1), 0, this.pos.z + d.z * (room + 1))))) room++;
      const s = d.dot(away) * 5 + room * 0.8 - (room < 2 ? 6 : 0) - (MAP.walkable(cx, cy) && offMapAt(cx, cy, k) ? 1.5 : 0);
      if (s > bs) { bs = s; best = d.clone(); }
    }
    this.escape = { d: best, from: F.clone(), until: T + 0.5 }; return best.clone();
  },
  travelSpeed(T) {
    const A = this.ab;
    // Careful near danger: walk with the gun ready when the team knows enemies are close, or (good players) when a
    // likely angle is just ahead. Weak players sprint into everything.
    const near = this.myKnown(3).some(k => k.p.distanceTo(this.pos) < lerp(12, 28, A.sense));
    if (this.errand?.run && this.state === 'plan') return near && A.sense > 0.2 && this.myKnown(3).some(k => k.p.distanceTo(this.pos) < 9) ? 5.2 : 'sprint';
    if (this.state === 'hunt' && A.tech > 0.5 && aggroNow(this) > 0.5 && this.health > 60 && this.pos.distanceTo(this.lastKnown) > 7) return 'sprint';   // good, aggressive movers go in fast and slide
    if (this.state === 'hunt') return A.sense > 0.3 && this.pos.distanceTo(this.lastKnown) < 25 ? 5.2 : 'sprint';
    if (near && A.sense > 0.2) return 5.2;
    if (this.angleAhead && A.sense > 0.5 && !(this.plan && this.plan.kind === 'hill' && rules().focus(this)?.left < 8)) return 5.2;
    return 'sprint';
  },
  // Strafing in a fight, in this player's own style.
  fightMove(T, dt) {
    const e = this.target, A = this.ab, S = this.style, E = this.eng, q = this.P.q;
    const d = Math.hypot(e.pos.x - this.pos.x, e.pos.z - this.pos.z);
    // Going to slide into this fight: keep running until the hands react (stopping first would kill the slide).
    if (E && E.trick === 'slide' && !E.trickDone && T < E.react + 0.05 && this.onGround) {
      const v = V3(this.vel.x, 0, this.vel.z);
      if (v.length() > 6 && MAP.walkable(...MAP.cellOf(v.clone().multiplyScalar(0.25).add(this.pos)))) { this.wish.copy(v.normalize()); this.wantSprint = true; this.moveSpeed = 8.2; return true; }
    }
    // Found them on a peek: fight from the corner. Step back behind it when it's going badly or the mag is empty, and
    // otherwise stay by its edge instead of drifting into the open.
    const cf = this.cornerFight;
    if (cf && (T > cf.until || Math.hypot(cf.out.x - this.pos.x, cf.out.z - this.pos.z) > 3 || d < 7)) this.cornerFight = null;
    else if (cf && this.onGround) {
      const back = this.reloading || this.bolting() || (T - this.lastDamage < 0.8 && this.health < lerp(35, 65, A.sense) && this.health < 100 - (E ? E.dealt : 0));
      const p = back ? cf.in : cf.out, w = V3(p.x - this.pos.x, 0, p.z - this.pos.z);
      if (back && !cf.back) { cf.back = true; botAct('corner', this.bolting() ? 'bolt-behind-cover' : 'step-back'); }
      if (w.length() > (back ? 0.2 : 0.9)) { this.wish.copy(w.normalize()); this.moveSpeed = 5.2; return true; }
      if (back) return false;
    }
    const w0 = this.weapon, short = w0.ideal < 10;
    if ((d > w0.reach || this.fightPos) && this.pathIdx < this.path.length && !this.path[this.pathIdx].gap) {
      // Nobody has noticed the short gun yet: run at them while that lasts. A shotgun that's nearly there runs either way.
      const seen = e.target === this || T - this.lastDamage < 1.2, rush = short && d > w0.reach && (seen ? closeOnly(w0) && d < 17 : d < 26); if (rush && E && !E.rush) { E.rush = true; botAct('rush', seen ? 'only-way-is-closer' : 'unseen'); }
      return this.followPath(rush ? 'sprint' : 5.2, false);
    }
    if (this.plan && this.plan.kind === 'hill' && !this.hpAnchor && this.pathIdx < this.path.length && !this.path[this.pathIdx].gap) return this.followPath(5.2, false);
    const to = V3(e.pos.x - this.pos.x, 0, e.pos.z - this.pos.z).normalize(), right = V3(-to.z, 0, to.x);
    const style = E ? E.style : S.strafe, takingFire = T - this.lastDamage < 0.8;
    if (T >= this.nextStrafe) {
      const flip = style === 'adad' ? lerp(0.5, 0.28, A.tech) : style === 'wide' ? lerp(1.5, 0.9, A.tech) : 1.2;
      this.nextStrafe = T + flip * this.asRef('flip') * q.rhythm * (1 + gauss() * 0.15 * A.tech);   // good players break their rhythm
      this.strafe = style === 'adad' || chance(0.6) ? -this.strafe : this.strafe;
      this.still = style === 'still' && !takingFire && d > 12;
      for (const m of this.mates()) { const dx = m.pos.x - this.pos.x, dz = m.pos.z - this.pos.z; if (dx * dx + dz * dz < 25) { this.strafe = (dx * right.x + dz * right.z) > 0 ? -1 : 1; this.still = false; break; } }
      // On the direction change in a close or mid fight, good players mix it up: a jump into the new strafe
      // (bunny hopping in a gunfight), or a crouch (crouch spam). Weaker players just strafe.
      const seen = e.target === this || (e.isPlayer && T - this.lastDamage < 1);
      if (d < 20 && !this.still && this.onGround && seen && chance(A.tech * A.tech * (0.4 + S.jump) * 0.8 * this.asRef('strafeJump'))) this.hopNext = 'strafe-jump';
      else if (d < 13 && !this.still && this.onGround && chance(A.tech * S.crouch * 0.7 * this.asRef('crouchSpam'))) { this.stanceUntil = T + rand(0.15, 0.25); this.stanceWhyT = 'strafe-spam'; }
    }
    if (T < this.stanceUntil && this.stanceWhyT) { this.stanceWant = 'crouch'; this.stanceWhy = this.stanceWhyT; }
    // Losing a close fight on the ground: good players drop to prone to make the other player's crosshair miss.
    if (!this.dropShot && E && !E.dropChecked && d < 12 && takingFire && this.onGround && this.health < 75) {
      E.dropChecked = true; if (chance(A.tech * A.tech * (0.35 + S.prone) * 0.8 * this.asRef('drop'))) { this.dropShot = T + rand(1.2, 2.2); botAct('prone', 'drop-shot-losing'); }
    }
    if (this.dropShot) { this.stanceWant = 'prone'; this.stanceWhy = 'drop-shot'; return false; }
    const w = this.still ? V3() : right.clone().multiplyScalar(this.strafe);
    const aggro = aggroNow(this);
    if (d < Math.min(5, w0.ideal * 0.5) && !(E && E.knife)) w.addScaledVector(to, -0.7);
    else if (this.health < 45 && takingFire) w.addScaledVector(to, -0.6);                         // losing: back off
    else if (d > lerp(22, 10, aggro) * clamp(w0.ideal / 18, 0.35, 2.2) && (short || !(e.target === this && A.sense > 0.5))) w.addScaledVector(to, 0.4 + aggro * 0.5);   // pushing in (smart players don't walk at someone aiming at them)
    else if (E && E.knife && d < 6) w.addScaledVector(to, 1.2);                                   // going for the knife
    if (w.lengthSq() < 0.001) return false;
    const ahead = V3().copy(this.pos).addScaledVector(w.clone().normalize(), 1.8);
    if (!MAP.walkable(...MAP.cellOf(ahead)) || this.blocked || (nearVoid(ahead.x, ahead.z) && !nearVoid(this.pos.x, this.pos.z))) {
      this.strafe *= -1; w.copy(right).multiplyScalar(this.strafe); this.nextStrafe = T + 0.5;
      if (!MAP.floorUnder(this.pos.x + w.x * 1.2, this.pos.z + w.z * 1.2)) return false;   // an edge that way too: stand and shoot
    }
    this.wish.copy(w.normalize()); this.moveSpeed = 5.2;
    return true;
  },
  // ---------------------------------------------------------------- corners
  // Places someone could be aiming from, as far as this player knows: enemies they saw, heard or caught on the minimap,
  // where they were shot from, a hill the enemy holds, and the well-known long sightlines on the enemy's side.
  suspects(T) {
    const out = [], A = this.ab;
    for (const k of this.myKnown(lerp(3, 9, A.sense))) out.push({ p: k.p, w: 1.1 - (T - k.t) / 14, why: 'contact' });
    if (this.hitFrom && T - this.hitFrom.t < 8) out.push({ p: this.hitFrom.p, w: 1, why: 'shot-from' });
    const F = rules().focus(this), h = F && F.now; if (h && F.foe && !inHill(this, h)) out.push({ p: h.center, w: 0.7, why: 'enemy-hill' });
    const side = this.threatSpots().pop().p, sl = Math.hypot(side.x, side.z) || 1;
    for (const c of POWER) {
      const d = Math.hypot(c.p.x - this.pos.x, c.p.z - this.pos.z);
      if (d > 12 && d < 42 && (c.p.x * side.x + c.p.z * side.z) / sl > 6 && !this.mates().some(m => m.pos.distanceTo(c.p) < 10)) out.push({ p: c.p, w: 0.3, why: 'sightline' });
    }
    return out;
  },
  // About to walk into the view of one of those spots? Then (the better and more careful the player, the likelier) stop
  // short of the corner and peek it. Decided once per corner and spot. Real enemy positions are never looked at.
  cornerThink(T) {
    if (this.corner) return true;
    if (T < this.nextCorner || !this.onGround || this.P.noCorner || this.windup) return false;
    this.nextCorner = T + 0.15;
    const A = this.ab, care = clamp((A.sense - 0.25) / 0.55, 0, 1); if (!care || this.pathIdx >= this.path.length) return false;
    // The next few steps of my own route.
    const pts = [], a = this.pos.clone(); let left = 4.5;
    for (let i = this.pathIdx; i < this.path.length && left > 0; i++) {
      const w = this.path[i]; if (w.gap) break;
      const dx = w.x - a.x, dz = w.z - a.z, l = Math.hypot(dx, dz), n = Math.min(l, left);
      for (let s = 0.5; s <= n; s += 0.5) pts.push(V3(a.x + dx / l * s, this.pos.y, a.z + dz / l * s));
      left -= l; a.set(w.x, this.pos.y, w.z);
    }
    if (pts.length < 3) return false;
    const eye = this.eyePos(V3()), from = V3(), to = V3(); let best = null;
    for (const s of this.suspects(T)) {
      if (best && s.w <= best.s.w) continue;
      if (Math.hypot(s.p.x - this.pos.x, s.p.z - this.pos.z) < 6) continue;
      to.set(s.p.x, (s.p.y || 0) + 1.5, s.p.z); if (lineClear(eye, to)) continue;   // already in the open to it
      const i = pts.findIndex(p => lineClear(from.set(p.x, p.y + 1.6, p.z), to)); if (i < 1) continue;
      const u = pts[i], w0 = pts[Math.max(0, i - 2)], tx = u.x - w0.x, tz = u.z - w0.z, ox = s.p.x - u.x, oz = s.p.z - u.z;
      if ((tx * ox + tz * oz) / ((Math.hypot(tx, tz) || 1) * Math.hypot(ox, oz)) < -0.1) continue;   // behind where I'm heading: not what this corner opens up to
      const [cx, cy] = MAP.cellOf(pts[i]), [sx, sy] = MAP.cellOf(s.p), key = cx + ',' + cy + ':' + (sx >> 1) + ',' + (sy >> 1);
      if (T < (this.cornerDone.get(key) || 0)) continue;
      best = { s, i, key };
    }
    if (!best) return false;
    const { s, i, key } = best, out = pts[i], aggro = aggroNow(this);
    this.cornerDone.set(key, T + 8);
    if (this.mates().some(m => m.pos.distanceTo(out) < 5 && m.pos.distanceTo(s.p) < this.pos.distanceTo(s.p))) return false;   // a teammate is already going through first
    const F = rules().focus(this), rush = F && this.plan && this.plan.kind === 'hill' ? (F.ours ? 0.7 : 0.15) : 1;   // the clock is running: getting on the hill beats being careful, unless the team already holds it
    if (!chance(care * lerp(1.1, 0.45, aggro) * Math.min(1, s.w * 1.4) * rush)) return false;
    const kind = this.style.peek;
    this.corner = { spot: s.p.clone(), why: s.why, key, out, in: pts[Math.max(0, i - 2)], kind, phase: 'walk', t0: T, n: 0, peeks: kind === 'wide' ? 1 : rush === 1 && (kind === 'jiggle' || s.w > 0.85) ? 2 : 1 };
    return true;
  },
  cornerEnd(T, how) {
    const c = this.corner; this.corner = null; if (!c) return;
    for (const k of this.cornerDone.keys()) if (this.cornerDone.get(k) < T) this.cornerDone.delete(k);
    this.nextCorner = T + (how === 'clear' ? 1.2 : 0.3);
    if (c.phase !== 'walk') botAct('corner', how);
    if (how === 'found' && c.phase !== 'walk') this.cornerFight = { in: c.in, out: c.out, until: T + 5 };   // the corner is my cover in this fight
  },
  // Stop just behind the corner, crosshair up, step out far enough to see, step back, and go if it's clear.
  cornerMove(T) {
    const c = this.corner, A = this.ab, flat = p => Math.hypot(p.x - this.pos.x, p.z - this.pos.z);
    const go = p => { this.wish.set(p.x - this.pos.x, 0, p.z - this.pos.z).normalize(); this.moveSpeed = 5.2; return true; };
    if (T - c.t0 > 5 || flat(c.in) > 6) { this.cornerEnd(T, 'left'); return this.followPath(this.travelSpeed(T)); }
    if (c.phase === 'walk') {
      if (flat(c.in) > 0.45 && flat(c.out) > 0.6) { if (this.followPath(5.2, false)) return true; this.cornerEnd(T, 'left'); return false; }
      c.phase = 'set'; c.until = T + 0.7; botAct('peek', 'corner-' + c.why);
    }
    if (c.phase === 'set') {   // behind the corner: gun up at where they'd be, then out
      const off = Math.abs(wrapAngle(yawTo(this.pos, c.spot) - this.yaw));
      if (off > 0.2 && T < c.until) return false;
      c.phase = 'out'; c.tOut = T; c.until = 0;
    }
    if (c.phase === 'out') {
      if (!c.until) {
        if (flat(c.out) > 0.25 && T - c.tOut < 0.7) return go(c.out);
        c.until = T + (c.kind === 'wide' ? rand(0.35, 0.6) : c.kind === 'shoulder' ? rand(0.2, 0.35) : rand(0.12, 0.25));
      }
      const hit = this.lastDamage > c.tOut;
      if (T < c.until && !hit) return false;
      c.n++;
      if (!hit && (c.kind === 'wide' || c.n >= c.peeks)) { this.cornerEnd(T, 'clear'); return this.followPath(this.travelSpeed(T)); }
      if (hit) c.hit = true;
      c.phase = 'back'; c.tBack = T; c.until = 0;
    }
    if (c.phase === 'back') {
      if (!c.until) { if (flat(c.in) > 0.25 && T - c.tBack < 0.7) return go(c.in); c.until = T + (c.hit ? rand(0.6, 1.1) : rand(0.15, 0.4)) * lerp(1.3, 0.9, A.tech); }
      if (T < c.until) return false;
      if (c.hit && c.n >= 2) { this.nextRepath = 0; this.path = []; this.pathIdx = 0; this.cornerEnd(T, 'held'); return false; }   // someone has it covered: find another way (paths avoid known sightlines)
      c.phase = 'out'; c.tOut = T; c.until = 0;
    }
    return false;
  },
  // Holding an angle after losing someone: watch it, and peek it in your style if you can't see it from here.
  holdMove(T, dt) {
    const H = this.search, eye = this.eyePos(V3()), seesSpot = lineClear(eye, this.holdAim);
    this.focus = seesSpot ? this.holdAim : this.viewToward(this.holdAim, gameTime) || this.focus;
    // Low cover between me and the spot: good players jump to look over it (and come back down behind it).
    if (!seesSpot && this.onGround && T >= (this.nextJumpPeek || 0) && this.tallBoxToward(this.holdAim)) {
      this.nextJumpPeek = T + rand(2, 4);
      if (chance(this.ab.tech * (0.35 + this.style.jump * 0.6))) { this.doJump(T, 'jump-peek'); this.boostPeek = true; return false; }
    } else if (!seesSpot && this.onGround && T >= (this.nextJumpPeek || 0) && this.lowCoverToward(this.holdAim)) {
      this.nextJumpPeek = T + rand(1.5, 3);
      if (chance(this.ab.tech * this.ab.tech * (0.4 + this.style.jump))) { this.doJump(T, 'jump-peek'); return false; }
    }
    if (!H.peek) H.peek = { phase: 'in', until: T + rand(0.3, 0.9), side: 0 };
    const pk = H.peek, kind = this.style.peek;
    if (seesSpot && pk.phase === 'in') { this.holdPose(T); return false; }
    if (pk.phase === 'in' && T >= pk.until) {
      const to = V3(this.holdAim.x - this.pos.x, 0, this.holdAim.z - this.pos.z).normalize(), perp = V3(-to.z, 0, to.x);
      pk.side = [1, -1].find(s => { const p = V3(this.pos.x + perp.x * s * 2.2, this.pos.y + this.eye, this.pos.z + perp.z * s * 2.2); return MAP.walkable(...MAP.cellOf(p)) && lineClear(p, this.holdAim); }) || 0;
      if (!pk.side) { this.holdPose(T); return false; }
      pk.phase = 'out'; pk.dir = perp.multiplyScalar(pk.side); pk.until = T + (kind === 'wide' ? rand(0.9, 1.4) : kind === 'shoulder' ? rand(0.25, 0.4) : rand(0.18, 0.3));
      botAct('peek', kind);
    }
    if (pk.phase === 'out') {
      if (T >= pk.until) { pk.phase = 'back'; pk.until = T + (kind === 'wide' ? 0 : rand(0.2, 0.35)); }
      else { this.wish.copy(pk.dir); this.moveSpeed = 5.2; return true; }
    }
    if (pk.phase === 'back') {
      if (T >= pk.until) { pk.phase = 'in'; pk.until = T + (kind === 'jiggle' ? rand(0.15, 0.4) : rand(0.6, 1.5)); return false; }
      this.wish.copy(pk.dir).negate(); this.moveSpeed = 5.2; return true;
    }
    return false;
  },
  holdPose(T) {
    const [cx, cy] = MAP.cellOf(this.pos), S = this.style, A = this.ab;
    const lowCover = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => MAP.at(cx + a, cy + b) === 'c');
    if (!this.holdPick || T - this.holdPick.t > 6) {
      const look = this.focus ? Math.hypot(this.focus.x - this.pos.x, this.focus.z - this.pos.z) : 0;
      this.holdPick = { t: T, pose: look > 32 && lowCover && chance(S.prone * S.camp * (0.3 + A.tech)) ? 'prone' : (lowCover && chance((0.4 + S.crouch * 0.6) * this.asRef('holdCrouch'))) || chance(S.crouch * S.camp * 0.6 * this.asRef('holdCrouch')) ? 'crouch' : 'stand' };
      this.holdPick.why = this.holdPick.pose === 'prone' ? 'long-hold' : lowCover ? 'low-cover' : 'holding';
    }
    this.stanceWant = this.holdPick.pose; this.stanceWhy = this.holdPick.why;
  },
  // Gently keep apart from teammates closer than ~3.5 m.
  separate(T) {
    if (T >= (this.nextSep || 0)) {
      this.nextSep = T + 0.1; this.sep = this.sep || V3(); this.sep.set(0, 0, 0);
      for (const m of this.mates()) { const dx = this.pos.x - m.pos.x, dz = this.pos.z - m.pos.z, d = Math.hypot(dx, dz); if (d < 3.5 && d > 0.01) { const k = (3.5 - d) / 3.5; this.sep.x += dx / d * k; this.sep.z += dz / d * k; } }
    }
    if (!this.gap && this.sep && this.sep.lengthSq() > 0.0001 && T >= this.fleeUntil) {
      const w = this.wish.clone().addScaledVector(this.sep, 1.4), probe = V3().copy(this.pos).addScaledVector(this.sep.clone().normalize(), 1.2);
      if (w.lengthSq() > 0.0001 && MAP.walkable(...MAP.cellOf(probe))) { this.wish.copy(w.normalize()); if (!this.moveSpeed) this.moveSpeed = 3; }
    }
  },
  // Sights: in a fight past hip range once the hand is moving; holding a long angle (patient players); clearing
  // toward a known enemy (good players). Never while sprinting, sliding, in the air or reloading.
  updateAds(T, dt) {
    const e = this.target, A = this.ab, S = this.style, E = this.eng;
    const blocked = this.reloading || this.gap || T < this.slideUntil || T < this.fleeUntil || (this.state === 'cover' && !e) || (this.perch && this.perch.phase !== 'hold') || this.sprinting || this.bolting();
    let want = false;
    if (!blocked) {
      if (e && E && T >= E.react - 0.05) want = Math.hypot(e.pos.x - this.pos.x, e.pos.z - this.pos.z) > this.hipRange();
      else if (!e && this.focus && (this.state === 'hold' || ((this.state === 'plan' || this.state === 'obj') && !this.wish.lengthSq()))) want = Math.hypot(this.focus.x - this.pos.x, this.focus.z - this.pos.z) > 18 && S.camp + S.hold > 0.6;
      else if (!e && this.corner && this.corner.phase !== 'walk') want = this.pos.distanceTo(this.corner.spot) > 12;
      else if (!e && this.state === 'hunt') want = A.sense > 0.5 && this.pos.distanceTo(this.lastKnown) < 16;
      if (!e && T < (this.stayAds || 0)) want = true;
      // Outside a fight, people raise the sights at a spot they can actually see, not at the wall in front of them.
      if (want && !e) {
        if (!this.adsView || T - this.adsView.t > 0.2) { const eye = this.eyePos(V3()), f = this.focus; this.adsView = { t: T, ok: !!f && Math.hypot(f.x - this.pos.x, f.z - this.pos.z) > 6 && rayWorld(eye, this.aimDir(V3()), 6) === Infinity && lineClear(eye, f) }; }
        want = this.adsView.ok;
      }
    }
    if (want) this.wantSprint = false;
    this.adsWant = want;
    this.adsA = approach(this.adsA, want ? 1 : 0, dt / (want ? A.adsTime * this.weapon.adsTime / 0.17 : 0.15));
  },
  // Stance: what the situation asked for (stanceWant), with your limits: prone takes a moment to get up from, and
  // sliding or flying means standing.
  updateStance(T) {
    if (!this.onGround || T < this.slideUntil) { if (this.stance !== 'prone') this.stance = 'stand'; return; }
    let want = this.stanceWant || 'stand';
    if (this.wish.lengthSq() > 0.01 && want === 'prone' && !this.dropShot) want = 'crouch';
    if (this.stance === 'prone' && want !== 'prone' && T < this.proneUntil) return;
    if (want !== this.stance) {
      if (want !== 'stand') botAct(want, this.stanceWhy || 'holding');
      this.stance = want; if (want === 'prone') this.proneUntil = T + 1;
    }
    if (this.dropShot && (!this.target || T > this.dropShot)) this.dropShot = 0;
  },

  // ---------------------------------------------------------------- the moveset, each with its trigger
  moveTricks(T, dt) {
    if (this.gap || (this.corner && this.onGround)) return;   // busy jumping a gap, or rounding a corner carefully
    const A = this.ab, S = this.style, E = this.eng, e = this.target;
    const v = V3(this.vel.x, 0, this.vel.z), sp = v.length();
    const safeAhead = (dist) => { if (sp < 0.1) return !nearVoid(this.pos.x, this.pos.z); const u = v.clone().setLength(1); for (let k = 0.5; k < dist + 1.4; k += 1.4) if (!MAP.floorUnder(this.pos.x + u.x * k, this.pos.z + u.z * k) || nearVoid(this.pos.x + u.x * k, this.pos.z + u.z * k)) return false; return true; };
    // In the air: the thruster (double jump) to dodge when still taking fire at the top of a fight jump.
    if (!this.onGround) {
      // Peeking over a tall box: the thruster at the top of the jump lifts the eyes above it.
      if (this.boostPeek && !this.boostUsed && this.vel.y < 0.6) { this.boostPeek = false; this.airBoost('peek'); }
      // Covering ground: a second jump carries the speed further on a long clear run.
      if (this.boostRun && !this.boostUsed && this.vel.y < 0.6 && !e) {
        this.boostRun = false;
        if (safeAhead(9)) { this.airBoost('travel'); const u = v.clone().normalize(); this.vel.x = this.vel.x * 0.8 + u.x * 3.2; this.vel.z = this.vel.z * 0.8 + u.z * 3.2; }
      }
      // In a fight: taking hits, or (once per jump) at the top of it with the enemy's gun on them.
      const hit = T - this.lastDamage < 0.5, aimedAt = e && e.target === this && !this.airSeen && Math.hypot(e.pos.x - this.pos.x, e.pos.z - this.pos.z) < 22;
      if (this.airDodge && !this.boostUsed && this.vel.y < 0.8 && this.vel.y > -3 && (hit || aimedAt) && safeAhead(4)) {
        if (hit) this.airDodge = false; else this.airSeen = true;
        if (chance(A.tech * (hit ? 1 : 0.8) * this.asRef('airDodge'))) {
          this.boostUsed = true; this.vel.y = 6.4; const r = e ? V3(-(e.pos.z - this.pos.z), 0, e.pos.x - this.pos.x).normalize().multiplyScalar(this.strafe) : dirFrom(this.yaw, 0);
          this.vel.x = this.vel.x * 0.8 + r.x * 3.2; this.vel.z = this.vel.z * 0.8 + r.z * 3.2;
          playAt('boost', this.pos, this.clan === viewClan() ? 0.4 : 1, rand(0.97, 1.05), 34, { threat: this.clan !== viewClan() }); burst(V3(this.pos.x, this.pos.y + 0.6, this.pos.z), TEAM_COLOR[this.team], 10, 3, 0.35); botAct('dbl', 'air-dodge');
        }
      }
      return;
    }
    if (T < this.slideUntil) {
      // Slide cancel: jump out of the slide while it's still fast, which keeps its speed (as your own slide jump does).
      if (this.slideCancel && T >= this.slideCancel) {
        this.slideCancel = 0;
        const fight = e || this.slideWhy === 'entry' || this.slideWhy === 'fight-entry';
        if (sp > 8 && safeAhead(fight ? 7 : 11)) {
          this.slideUntil = -1; this.doJump(T, fight ? 'slide-cancel-fight' : 'slide-cancel'); this.vel.y = 5.4 * 1.05;
          if (fight) this.airDodge = true;
          else { this.slideSeg = null; this.nextSlide = T + 0.95; this.boostRun = chance(A.tech * 0.4); }   // chain another on the same stretch
        }
      }
      return;
    }
    // The fight-start move this player decided on, when their hand starts moving.
    if (E && E.trick && !E.trickDone && T >= E.react - 0.05) {
      E.trickDone = true;
      if (E.trick === 'slide' && sp > 6 && this.stance === 'stand' && safeAhead(6)) return this.doSlide(T, 'fight-entry');
      if (E.trick === 'prone') { this.dropShot = T + rand(1.5, 2.6); botAct('prone', 'drop-shot'); return; }
      if (E.trick === 'jump' && safeAhead(3)) { this.doJump(T, 'jump-shot'); this.airDodge = true; return; }
    }
    if (this.hopNext && e && T >= this.nextJump && safeAhead(3)) {
      const why = this.hopNext; this.hopNext = null;
      const r = V3(-(e.pos.z - this.pos.z), 0, e.pos.x - this.pos.x).normalize().multiplyScalar(this.strafe);
      this.vel.x = r.x * 5.2; this.vel.z = r.z * 5.2; this.doJump(T, why); this.airDodge = true; return;
    }
    this.hopNext = null;
    // Losing a close fight: jump to throw their aim off (and maybe boost if they keep hitting).
    if (e && T >= this.nextJump && this.dmgLog) {
      const recent = this.dmgLog.filter(d => T - d.t < 1).reduce((s, d) => s + d.a, 0), d = Math.hypot(e.pos.x - this.pos.x, e.pos.z - this.pos.z);
      if (recent >= 30 && d < 18 && !this.dodgeChecked) { this.dodgeChecked = T; if (chance(A.tech * S.jump * 0.6) && safeAhead(3)) { this.doJump(T, 'dodge'); this.airDodge = true; return; } }
      if (this.dodgeChecked && T - this.dodgeChecked > 1.2) this.dodgeChecked = 0;
    }
    if (this.stance !== 'stand' || this.adsWant) { this.hopping = false; return; }
    // Diving for cover when shot in the open: slide in if it's ahead.
    if (this.state === 'cover' && this.cover && T - (this.coverStart || -9) < 0.4 && !this.coverSlid && sp > 6) {
      this.coverSlid = true; const c = V3(this.cover.x - this.pos.x, 0, this.cover.z - this.pos.z), cd = c.length();
      if (cd > 4 && cd < 13 && c.normalize().dot(v.clone().normalize()) > 0.85 && chance(A.tech * 0.9) && safeAhead(6)) return this.doSlide(T, 'to-cover');
    }
    if (this.state !== 'cover') this.coverSlid = false;
    if (e || !this.sprinting) { this.hopping = false; return; }
    // Travelling: slides and hops that people use to move faster on long straight runs, and an aggressive slide
    // through a doorway or round a corner where a fight might be.
    const wp = this.path[this.pathIdx], straight = wp ? Math.hypot(wp.x - this.pos.x, wp.z - this.pos.z) : 0, aligned = wp && v.clone().normalize().dot(V3(wp.x - this.pos.x, 0, wp.z - this.pos.z).normalize()) > 0.95;
    const quiet = !this.myKnown(3).some(k => k.p.distanceTo(this.pos) < 25);
    const urgent = this.plan && (this.plan.kind === 'hill' || this.plan.kind === 'push' || this.plan.kind === 'flank' || this.state === 'hunt');
    // Going in on someone they know about but can't see yet: slide toward them (usually cancelled with a jump).
    if (this.state === 'hunt' && A.tech > 0.45 && T >= this.nextSlide && this.entryFor !== this.lastKnownT) {
      const kx = this.lastKnown.x - this.pos.x, kz = this.lastKnown.z - this.pos.z, kd = Math.hypot(kx, kz);
      if (kd > 7 && kd < 20 && (v.x * kx + v.z * kz) / (sp * kd) > 0.7) {
        this.entryFor = this.lastKnownT;
        if (chance(A.tech * (0.3 + S.slide * 0.7)) && safeAhead(6)) return this.doSlide(T, 'entry');
      }
    }
    if (aligned && straight > lerp(10, 8, this.moveLike()) && quiet && urgent && T >= this.nextSlide && this.slideSeg !== wp) {
      this.slideSeg = wp;
      if (chance(lerp(A.tech * S.slide * 0.75, 0.3 + S.slide * 0.4, this.moveLike())) && safeAhead(7)) return this.doSlide(T, 'speed');
    }
    if (this.angleAhead && this.slideAngle !== this.angleAhead && aggroNow(this) > 0.55 && T >= this.nextSlide) {
      const a = this.angleAhead.p, ad = Math.hypot(a.x - this.pos.x, a.z - this.pos.z);
      if (ad > 4 && ad < 8 && v.clone().normalize().dot(V3(a.x - this.pos.x, 0, a.z - this.pos.z).normalize()) > 0.85) {
        this.slideAngle = this.angleAhead;
        if (chance(A.tech * S.slide * 0.5) && safeAhead(6)) return this.doSlide(T, 'angle');
      }
    }
    // Bunny hops down a long open run (movement players).
    const mv = this.moveLike(), run = lerp(11, 7, mv);   // he hops on shorter stretches too
    if (aligned && straight > run && quiet && (S.jump >= 0.3 || mv > 0.5) && A.tech > 0.2) { if (!this.hopping && this.hopSeg !== wp) { this.hopSeg = wp; this.hopping = (S.jump >= 0.6 && A.tech > 0.5 && straight > 12 && chance(A.tech * S.jump * 0.6)) || chance(mv * (0.4 + S.jump * 0.5)); this.hopBoost = straight > lerp(11, 8, mv) && (this.hopping || chance(A.tech * (0.3 + S.jump))); } }
    else this.hopping = false;
    // The same long run, taken as one double jump (once per stretch), then hops or a sprint.
    if (this.hopBoost && this.hopSeg === wp && aligned && straight > lerp(11, 8, mv) && quiet && T >= this.nextJump && safeAhead(11)) { this.hopBoost = false; this.doJump(T, 'bhop'); this.boostRun = chance(lerp(1, MOVE_REF.thruster, mv)); return; }
    if (this.hopping && T >= this.nextJump && safeAhead(4)) this.doJump(T, 'bhop');
  },
  doSlide(T, why) {
    this.slideWhy = why;
    const d = V3(this.vel.x, 0, this.vel.z); if (d.lengthSq() < 0.01) dirFrom(this.yaw, 0, d);
    d.setLength(11.5 * this.pace); this.vel.x = d.x; this.vel.z = d.z; this.slideUntil = T + 0.85; this.nextSlide = T + 1.4; this.hopping = false;
    // The better players cancel it with a jump, into a fight or down a long stretch (never when sliding into cover).
    const m = this.moveLike(), k = lerp(clamp((this.ab.tech - 0.45) * 2.2, 0, 0.9), MOVE_REF.cancel, m);
    this.slideCancel = why !== 'to-cover' && chance(k) ? T + lerp(lerp(0.38, 0.2, this.ab.tech), MOVE_REF.cancelAt, m) + gauss() * 0.03 : 0;
    playAt('slide', this.pos, this.clan === viewClan() ? 0.4 : 1, rand(0.95, 1.05), 28, { threat: this.clan !== viewClan() }); botAct('slide', why); this.lastAct = { what: 'slide:' + why, t: T };
  },
  lowCoverToward(p) {
    const dx = p.x - this.pos.x, dz = p.z - this.pos.z, d = Math.hypot(dx, dz) || 1;
    for (const k of [1.5, 3, 4.5]) { const [cx, cy] = MAP.cellOf(V3(this.pos.x + dx / d * k, 0, this.pos.z + dz / d * k)); if (MAP.at(cx, cy) === 'c') return true; }
    return false;
  },
  tallBoxToward(p) {
    const dx = p.x - this.pos.x, dz = p.z - this.pos.z, d = Math.hypot(dx, dz) || 1;
    for (const k of [1.5, 3]) { const c = MAP.at(...MAP.cellOf(V3(this.pos.x + dx / d * k, 0, this.pos.z + dz / d * k))); if (c === 'm') return true; if (!'.abjc'.includes(c)) return false; }
    return false;
  },
  airBoost(why) {
    this.boostUsed = true; this.vel.y = 6.4; playAt('boost', this.pos, this.clan === viewClan() ? 0.4 : 1, rand(0.97, 1.05), 34, { threat: this.clan !== viewClan() }); burst(V3(this.pos.x, this.pos.y + 0.6, this.pos.z), TEAM_COLOR[this.team], 10, 3, 0.35); botAct('dbl', why);
  },
  doJump(T, why) {
    this.airSeen = false; this.boostPeek = false; this.boostRun = false;
    const sp = Math.hypot(this.vel.x, this.vel.z);
    this.vel.y = 5.4; this.onGround = false; this.nextJump = T + 0.45; this.boostUsed = false;
    if (sp > 0.1 && why === 'bhop') { const k = Math.min(1.08, 8.6 / sp); this.vel.x *= k; this.vel.z *= k; }
    botAct('hop', why); this.lastAct = { what: 'hop:' + why, t: T };
  },

  // ---------------------------------------------------------------- where it looks (crosshair placement)
  // Where to look for someone at p: straight at them if that's in view, otherwise where they'd come into view (the
  // furthest point you can see along the walk toward them: a doorway or corner), never at the wall in between.
  // Cached for a moment per spot.
  // null when there's no such opening in view: then knowing they're there is all it's good for.
  viewToward(p, T) {
    const C = this.viewCache || (this.viewCache = []), eye = this.eyePos(V3()), tgt = V3(p.x, (p.y || 0) + 1.4, p.z);
    let c = C.find(q => q.p.distanceToSquared(tgt) < 9);
    if (c && T - c.t < 0.5) { this.viewLen = c.len; return c.v; }
    let v = null, len = eye.distanceTo(tgt);
    if (lineClear(eye, tgt)) v = tgt;
    else {
      const [sx, sy] = nearestWalkable(...MAP.cellOf(this.pos)), [gx, gy] = nearestWalkable(...MAP.cellOf(tgt)), cells = findPath(sx, sy, gx, gy);
      if (cells) {
        len = cells.length * CELL; const still = this.vel.x * this.vel.x + this.vel.z * this.vel.z < 1, dirY = Math.atan2(tgt.x - this.pos.x, tgt.z - this.pos.z);
        for (let i = 1; i < cells.length; i++) {
          const q = MAP.toWorld(cells[i][0], cells[i][1], this.pos.y - MAP.floorAt(this.pos.x, this.pos.z) + 1.4), d = q.distanceTo(this.pos); if (d > 30) break;
          // A long route that doubles back isn't where they'd show up next; the way round a near corner is.
          if (Math.abs(wrapAngle(Math.atan2(q.x - this.pos.x, q.z - this.pos.z) - dirY)) > (still && len < 24 ? 2.4 : 1.4)) continue;
          if (d > 2.5 && lineClear(eye, q)) v = q;
        }
      }
      // Stay on the opening already being watched while it's still a good one, instead of hopping between two.
      if (v && c && c.v && T - c.seen < 1.5 && c.v.distanceTo(this.pos) > 4 && lineClear(eye, c.v)) v = c.v;
    }
    const seen = c && c.v === v ? c.seen : T;
    if (c) C.splice(C.indexOf(c), 1);
    C.unshift({ t: T, seen, p: tgt, v, len }); if (C.length > 4) C.pop();
    this.viewLen = len; return v;
  },
  // Pre-aim the opening someone at p would come through. False if there's none in view, they're too far off to matter
  // yet, or it would mean running along looking backwards for someone who isn't close.
  watchOpening(why, p, T, urgent = false) {
    const v = this.viewToward(p, T); if (!v) return false;
    if (!urgent) {
      if (this.viewLen > 42) return false;
      const sp = Math.hypot(this.vel.x, this.vel.z), d = Math.hypot(v.x - this.pos.x, v.z - this.pos.z) || 1;
      if (sp > 2 && (d < 4 || (this.viewLen > 15 && this.offRoute(v) > this.lookRange() + 0.25))) return false;
    }
    this.lookWhy = why; this.focus = v; this.lookNear = this.viewLen < 14; return true;   // someone this close breaks off whatever else they were watching
  },
  // Where enemies may be, from what this player can work out: recent contacts, the hill (or the next one), and the far side
  // from the team, which is where the other team spawns. No knowledge of real positions.
  threatSpots() {
    const out = [];
    for (const k of this.myKnown(10)) out.push({ p: k.p, w: 2.2 * (1 - (gameTime - k.t) / 13) });
    const F = rules().focus(this), h = F ? F.now || F.next || F.first : null, nx = F && F.left < 12 ? F.next : null;
    if (h && !inHill(this, h)) out.push({ p: h.center, w: 1.3 });
    if (nx && nx !== h) out.push({ p: nx.center, w: 0.9 });
    const c = this.pos.clone(); let n = 1; for (const m of this.mates()) { c.add(m.pos); n++; } c.multiplyScalar(-1 / n).setY(0);
    if (c.length() < 12) c.set(0, 0, (this.homeEnd() === 0 ? -1 : 1) * 40); else c.setLength(Math.max(c.length(), 38));
    out.push({ p: c, w: 1 });
    return out;
  },
  // The point `dist` metres further along my route (so eyes go into a turn before the feet do).
  routeAhead(dist) {
    const a = this.pos.clone(); let left = dist;
    for (let i = this.pathIdx; i < this.path.length; i++) {
      const w = this.path[i], dx = w.x - a.x, dz = w.z - a.z, l = Math.hypot(dx, dz);
      if (l >= left) return V3(a.x + dx / l * left, this.pos.y, a.z + dz / l * left);
      left -= l; a.set(w.x, this.pos.y, w.z);
    }
    if (a.distanceTo(this.pos) > 1.5) return a;
    const sp = Math.hypot(this.vel.x, this.vel.z) || 1; return V3(this.pos.x + this.vel.x / sp * dist, this.pos.y, this.pos.z + this.vel.z / sp * dist);
  },
  // How far off the way I'm going (a few metres along the route) p lies, in radians.
  offRoute(p) { return Math.abs(wrapAngle(yawTo(this.pos, p) - yawTo(this.pos, this.routeAhead(5)))); },
  // How far off it people look on the move: little at a sprint, more at a walk.
  lookRange() { return this.wantSprint || this.sprinting ? 0.6 : 0.85; },
  // The direction most worth watching from here: one with ground someone could appear on, toward where enemies may be, and
  // (on the move) roughly the way they're going. `smart` false: only looks where there's something to see.
  watchPoint(moving, smart, toward = null) {
    let [cx, cy] = MAP.cellOf(this.pos); [cx, cy] = nearestWalkable(cx, cy);
    const ra = moving ? this.routeAhead(5) : null, md = moving ? V3(ra.x - this.pos.x, 0, ra.z - this.pos.z).normalize() : null, minDot = moving ? Math.cos(this.lookRange()) : -1, want = toward ? V3(toward.x - this.pos.x, 0, toward.z - this.pos.z).normalize() : null;
    const spots = smart ? this.threatSpots().map(s => { const d = V3(s.p.x - this.pos.x, 0, s.p.z - this.pos.z), l = d.length(); return { d: d.normalize(), w: s.w * smart * (l < 4 ? 0 : 1) }; }) : [];
    let top = 1; for (let k = 0; k < VIEW_DIRS; k++) top = Math.max(top, viewAt(cx, cy, k));
    const lastK = gameTime - (this.lookKT ?? -9) < 2.5 ? this.lookK : -1;
    let best = -1, bs = -1e9;
    for (let k = 0; k < VIEW_DIRS; k++) {
      const v = viewAt(cx, cy, k); if (v < top * 0.14) continue; const edge = offMapAt(cx, cy, k);
      const d = dirFrom(k / VIEW_DIRS * Math.PI * 2, 0); let s = 0.35;
      for (const t of spots) s += t.w * Math.exp(3.5 * (d.dot(t.d) - 1));
      s *= Math.sqrt(v / top); if (edge) s *= 0.12;   // only space behind that bit of deck: last choice
      if (md) { if (d.dot(md) < minDot) continue; s *= 0.25 + 0.75 * d.dot(md); }
      if (want) s *= Math.exp(4 * (d.dot(want) - 1));
      for (const m of this.mates()) if (m.lookK === k && m.pos.distanceTo(this.pos) < 9) s *= 0.7;   // teammates split the angles
      // Keep watching the same way unless another is clearly better; standing still, look around now and then.
      if (lastK >= 0) { const o = Math.abs(k - lastK), near = Math.min(o, VIEW_DIRS - o) <= 1; if (near) s *= moving ? 1.7 : 1.25; }
      if (!moving) s *= 1 + rand(-0.12, 0.12);
      if (s > bs) { bs = s; best = k; }
    }
    if (best < 0) return null; this.lookK = best; this.lookKT = gameTime;
    // Aim at a corner that way if there is one, else at the furthest ground in view, at head height.
    const d = dirFrom(best / VIEW_DIRS * Math.PI * 2, 0); let pt = null, ps = -1e9, corner = null;
    for (const a of ANGLES) {
      const dx = a.p.x - this.pos.x, dz = a.p.z - this.pos.z, l = Math.hypot(dx, dz); if (l < (moving ? 9 : 5) || l > 28) continue;   // on the move, nothing I'm about to run past
      const c = (dx * d.x + dz * d.z) / l; if (c < 0.97 || !gridLOS(cx, cy, a.x, a.y)) continue;
      const s = c * 40 - Math.abs(l - 14) * 0.2 + (this.look && this.look.a === a ? 2 : 0); if (s > ps) { ps = s; corner = a; pt = a.p; }
    }
    if (!pt) for (let r = 14; r >= 2 && !pt; r--) { const x = Math.floor(MAP.gx(this.pos.x) + d.x * r), y = Math.floor(MAP.gy(this.pos.z) + d.z * r); if (MAP.walkable(x, y) && gridLOS(cx, cy, x, y)) pt = MAP.toWorld(x, y, 1.5); }
    return pt ? { p: atFloor(pt.x, lerp(1.1, 1.55, this.ab.placement), pt.z), a: corner } : null;
  },
  // Looking at empty space or a wall? Then turn to the nearest direction worth watching instead.
  pickLook(T, moving) {
    if (!moving && this.wasMoving) { this.look = null; this.lookTry = 0; this.nextLook = 0; if (this.lookCommit && this.lookCommit.why.startsWith('path')) this.lookCommit = null; }   // stopped: pick something to watch, don't keep staring where I was running
    this.wasMoving = moving;
    this.settleLook(T, moving);
    // People settle on a view for a moment. Unless something urgent happens, don't swing away and back again.
    const U = ['nade', 'corner', 'gap', 'box', 'shot-from', 'heard', 'next-kill', 'hold'], c = this.lookCommit, f = this.focus; if (!f) return;
    const yw = yawTo(this.pos, f);
    if (c && T < c.until && !this.lookNear && !U.includes(this.lookWhy.split('+')[0]) && Math.abs(wrapAngle(yw - yawTo(this.pos, c.p))) > 0.5 && Math.hypot(c.p.x - this.pos.x, c.p.z - this.pos.z) > 3
      && !(moving && (this.offRoute(c.p) > this.lookRange() + 0.1 || Math.hypot(c.p.x - this.pos.x, c.p.z - this.pos.z) < 5)) && lineClear(this.eyePos(V3()), c.p)) { this.focus = c.p; this.lookWhy = c.why; return; }
    // A new idea about where to look has to last a moment before the head follows; a flicker doesn't move it.
    if (c && !this.lookNear && !U.includes(this.lookWhy.split('+')[0]) && Math.abs(wrapAngle(yw - yawTo(this.pos, c.p))) > 0.5 && (!moving || this.offRoute(c.p) < this.lookRange() + 0.3) && Math.hypot(c.p.x - this.pos.x, c.p.z - this.pos.z) > 3) {
      if (!this.lookPend || Math.abs(wrapAngle(this.lookPend.y - yw)) > 0.4 || T - this.lookPend.last > 0.1) this.lookPend = { y: yw, t: T };
      this.lookPend.last = T;
      if (T - this.lookPend.t < 0.25) { this.focus = c.p; this.lookWhy = c.why; return; }
    }
    if (!c || T >= c.until || Math.abs(wrapAngle(yw - yawTo(this.pos, c.p))) > 0.5) this.lookCommit = { p: f.clone(), why: this.lookWhy, until: T + (moving ? 1.3 : 1.8) * this.P.q.rhythm };
    else { c.p.copy(f); c.why = this.lookWhy; }
  },
  settleLook(T, moving) {
    this.lookNear = false;
    this.chooseLook(T, moving);
    if (!this.focus || ['nade', 'corner', 'gap', 'box', 'shot-from', 'heard', 'known', 'minimap', 'next-kill'].includes(this.lookWhy)) return;
    const [cx, cy] = MAP.cellOf(this.pos); if (!MAP.walkable(cx, cy)) return;
    const fx = this.focus.x - this.pos.x, fz = this.focus.z - this.pos.z; if (Math.hypot(fx, fz) < 0.5) return;
    let top = 1; for (let k = 0; k < VIEW_DIRS; k++) top = Math.max(top, viewAt(cx, cy, k));
    if (viewAt(cx, cy, viewDir(-fx, -fz)) >= top * 0.1 && !offMapAt(cx, cy, viewDir(-fx, -fz))) return;
    if (!this.fixLook || T > this.fixLook.until) { const w = this.watchPoint(moving, true, this.focus); this.fixLook = w && { p: w.p, until: T + 0.6 }; }
    if (this.fixLook) { this.focus = this.fixLook.p; this.lookWhy += '+turned'; }
  },
  chooseLook(T, moving) {
    const A = this.ab;
    if (this.windup && T > this.windup.until) this.windup = null;   // too late (they went for cover, which skips nadeCheck): stop staring at the spot
    if (this.windup) { const w = this.windup.p; this.lookWhy = 'nade'; this.focus = V3(w.x, w.y + 2.5, w.z); return; }   // about to throw: look up where it goes
    if (this.corner) { const c = this.corner; this.lookWhy = 'corner'; this.focus = c.phase === 'walk' ? this.viewToward(c.spot, T) || V3(c.out.x, this.pos.y + 1.5, c.out.z) : V3(c.spot.x, (c.spot.y || 0) + 1.5, c.spot.z); return; }   // crosshair where they'd be as the corner opens up
    if (T < (this.stayAds || 0) && this.nextLookAt) { if (this.watchOpening('next-kill', this.nextLookAt, T, true)) return; }   // swinging to the next one
    if (this.hitFrom && T - this.hitFrom.t < 1.2) { if (this.watchOpening('shot-from', this.hitFrom.p, T, true)) return; }   // the damage indicator
    if (this.heard && this.heard.look && T - this.heard.t < 1.5) { if (this.watchOpening('heard', this.heard.p, T)) return; }
    if (this.watchThreat && T < this.watchThreat.until && !this.watchThreat.e.dead) { if (this.watchOpening('minimap', this.watchThreat.p, T)) return; }
    if (this.state === 'hold' && this.holdAim) { if (this.watchOpening('hold', this.holdAim, T, true)) return; }
    if (this.state === 'obj' && this.objLook && (!moving || (this.obj && Math.hypot(this.obj.goal.x - this.pos.x, this.obj.goal.z - this.pos.z) < 6))) { if (this.watchOpening('objective', this.objLook, T, !moving)) return; }
    if (this.plan && this.plan.arrived && this.plan.look && !moving) { this.lookWhy = 'spot'; this.focus = this.scanFrom(T, this.plan.look); return; }
    if (this.state === 'hunt' && this.lastKnown.distanceTo(this.pos) < 30) { if (this.watchOpening('hunt', this.lastKnown, T)) return; }
    // A teammate just called someone out nearby: watch that way.
    let bd = 35, known = null;
    for (const k of this.myKnown(3)) { const d = Math.hypot(k.p.x - this.pos.x, k.p.z - this.pos.z) - (k.e === this.knownE ? 7 : 0); if (d < bd) { bd = d; known = k; } }
    this.knownE = known && known.e;   // stay with one contact unless another is clearly closer
    if (known && this.watchOpening('known', known.p, T)) return;
    // Otherwise: watch where someone could come from. Good players weigh up contacts, the hill and the enemy's side;
    // weaker ones on the move mostly look ahead. Standing still, everyone keeps watching (and re-checks now and then).
    // On the move the view goes along: once the spot is close or slides off to the side, it's done with (staring at a
    // point while running past it drags the view round into the wall).
    const passed = moving && this.look && (this.offRoute(this.look.p) > this.lookRange() + 0.1 || Math.hypot(this.look.p.x - this.pos.x, this.look.p.z - this.pos.z) < 5);
    if (passed) this.look = null;
    if (T >= this.nextLook || (!this.look && T >= (this.lookTry || 0))) {
      this.lookTry = T + 0.2;
      this.nextLook = T + (moving ? lerp(1.1, 0.5, A.placement) : lerp(2.6, 1.3, A.sense)) * this.P.q.rhythm;
      this.look = this.watchPoint(moving, moving ? lerp(0.35, 1, A.placement) : 1);
      this.angleAhead = this.look && this.look.a && this.look.a.p.distanceTo(this.pos) < 11 ? this.look.a : null;
    }
    if (this.look) { this.lookWhy = 'angle'; this.focus = this.look.p; return; }
    if (moving) { this.lookWhy = 'path'; const q = this.routeAhead(9); this.focus = V3(q.x, (MAP.T ? MAP.floorAt(q.x, q.z) : this.pos.y) + lerp(1.1, 1.5, A.placement), q.z); this.lookTry = Math.max(this.lookTry || 0, T + 0.5); }
  },
  // Holding a spot: sweep the main sightline and the corners near it now and then, not a fixed stare.
  scanFrom(T, base) {
    if (!this.scan || T >= this.scan.until) {
      const [cx, cy] = MAP.cellOf(this.pos), opts = [base];
      for (const a of ANGLES) { const d = a.p.distanceTo(this.pos); if (d > 5 && d < 30 && gridLOS(cx, cy, a.x, a.y)) { const b = V3(base.x - this.pos.x, 0, base.z - this.pos.z).normalize(), o = V3(a.p.x - this.pos.x, 0, a.p.z - this.pos.z).normalize(); if (b.dot(o) > 0.3) opts.push(a.p); } }
      this.scan = { p: chance(0.5) ? base : opts[randInt(0, opts.length - 1)], until: T + rand(1.5, 3.5) };
    }
    return this.scan.p;
  },
});
