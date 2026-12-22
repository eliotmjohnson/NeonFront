
// =====================================================================  bot brain: a plan per life, fights, moves
// On spawn each bot makes a plan from its playstyle, the mode, its mood and what its team knows ("flank right to
// the hill", "hold the catwalk", "go get the guy who just killed me") and sticks to it until something worth
// reacting to happens: an enemy noticed or heard, being shot, low health, the hill moving, a callout nearby, or
// the plan being done. Every move (slide, jump, double jump, crouch, prone, grenade) has a situation that triggers
// it; how often and how well it's pulled off comes from rank and playstyle. Nothing runs on a random timer.
const chance = p => Math.random() < p;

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
  cand.sort((a, b) => b.view - a.view);
  for (const c of cand) { if (POWER.length >= 24) break; if (POWER.every(p => Math.hypot(p.x - c.x, p.y - c.y) >= 3)) POWER.push(c); }
}

Object.assign(Bot.prototype, {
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
        if (this.reloading && this.mag.mag >= Math.ceil(lerp(14, 6, this.ab.sense)) && chance(lerp(0.05, 0.95, this.ab.sense))) { this.reloading = false; botAct('reload', 'cancel'); }
      }
    }
    this.wantReload = !nt && this.mag.mag < this.weapon.mag * (this.ab.sense > 0.5 ? 0.6 : 0.75) && (this.ab.sense < 0.4 || !this.myKnown(2).some(k => k.p.distanceTo(this.pos) < 22) || this.state === 'cover');
    if (nt) {
      this.lastKnown.copy(nt.pos); this.lastKnownT = T; this.shareIntel(nt.pos); noteEnemy(this.team, nt); this.know(nt, nt.pos);
      const shooting = T - (nt.lastFire ?? -9) < 1 && this.lastAttacker === nt && T - this.lastDamage < 2;
      this.lastSeen = { e: nt, p: nt.pos.clone(), vel: V3(nt.vel.x, 0, nt.vel.z), hp: nt.health, shooting, t: T, still: Math.hypot(nt.vel.x, nt.vel.z) < 0.5 };
      this.ownContactT = T; this.search = null; this.respondTo = null;
      this.fightThink(T, nt);
      return;
    }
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
    const T = gameTime, S = this.style, A = this.ab, hp = isHP() && HP.hills.length > 0;
    const opts = [], add = (kind, w) => { if (w > 0) opts.push({ kind, w: w * (0.7 + Math.random() * 0.6) }); };
    if (hp) { add('hill', 0.45 + S.obj * 1.2); if (A.sense > 0.25) add('anchor', S.camp * 0.8 + S.hold * 0.2); }
    add('push', aggroNow(this) * (hp ? 0.55 : 1));
    add('flank', S.flank * (hp ? 0.75 : 1));
    if (POWER.length) add('power', S.camp * (hp ? 0.35 : 0.85));
    if (PERCHES.length) add('perch', S.camp * 0.3 * A.tech);
    const rv = this.P.revenge;
    if (why === 'spawn' && rv && T - rv.t < 10 && !rv.e.dead) add('revenge', aggroNow(this) * 0.7 + Math.max(0, -this.P.mood) * Math.max(0, S.tilt) * 0.6);
    if (this.style === PLAYSTYLES.support) add('support', 0.9);
    add('roam', 0.15);
    opts.sort((a, b) => b.w - a.w);
    const kind = opts[0].kind, P = { kind, made: T, why, text: '' };
    this.plan = P; this.hpAnchor = false; this.path = []; this.pathIdx = 0; this.search = null; this.respondTo = null;
    const enemySide = this.team === 0 ? -1 : 1, laneX = MAP_DEF.laneX;
    if (kind === 'hill') P.text = 'play the hill';
    else if (kind === 'anchor') { this.hpAnchor = true; P.kind = 'hill'; P.text = 'guard the hill approach'; }
    else if (kind === 'push') { P.goal = this.pushGoal(); P.text = 'push up'; }
    else if (kind === 'flank') {
      const side = this.lane() !== 0 ? Math.sign(this.lane()) : chance(0.5) ? 1 : -1, sx = side * laneX * (this.team === 0 ? 1 : -1) * 1.5;
      P.via = this.snap(V3(sx, 0, rand(-6, 6))); const h = hp ? (activeHill() || nextHill() || HP.hills[0]) : null;
      P.goal = h ? h.center.clone() : this.snap(V3(sx * 0.6, 0, enemySide * rand(18, 32)));
      P.toHill = !!h; P.text = `flank ${side * (this.team === 0 ? 1 : -1) > 0 ? 'right' : 'left'}${h ? ' to the hill' : ''}`;
    } else if (kind === 'power') {
      const spot = this.pickPower(); if (!spot) return this.fallbackPlan(P);
      P.goal = spot.p.clone(); P.look = this.threatLook(spot); P.low = spot.low; P.hold = rand(10, 22) * (0.5 + S.camp); P.text = 'hold a power position';
    } else if (kind === 'perch') { if (!this.choosePerch()) return this.fallbackPlan(P); P.text = 'take high ground'; }
    else if (kind === 'revenge') { P.goal = rv.p.clone(); P.target = rv.e; P.text = 'go after ' + rv.e.name; this.lastKnown.copy(rv.p); this.lastKnownT = rv.t; }
    else if (kind === 'support') { P.mate = this.pickMate(); if (!P.mate) return this.fallbackPlan(P); P.text = 'stick with ' + P.mate.name; }
    else return this.fallbackPlan(P);
  },
  planHill(text) { this.plan = { kind: 'hill', made: gameTime, why: 'hill', text }; this.hpAnchor = false; this.path = []; this.pathIdx = 0; this.perch = null; },
  fallbackPlan(P) { P.kind = 'roam'; P.goal = this.roamGoal(); P.text = 'roam'; this.plan = P; },
  // Wandering: a spot in the contested middle or the enemy's half, toward this bot's lane, away from teammates.
  roamGoal() {
    const enemyHalf = this.team === 0 ? [1, 12] : [MAP.h - 13, MAP.h - 2], laneX = (this.team === 0 ? 1 : -1) * this.lane() * MAP_DEF.laneX;
    let best = null, bestScore = -1e9;
    for (let k = 0; k < 14; k++) {
      const x = chance(0.55) ? randInt(4, MAP.w - 5) : randInt(1, MAP.w - 2), y = chance(0.55) ? randInt(6, MAP.h - 7) : randInt(...enemyHalf);
      if (!MAP.walkable(x, y)) continue;
      const p = MAP.toWorld(x, y), score = rand(0, 8) - Math.abs(p.x - laneX) * 0.25 - this.crowdAt(p, 12) * 14;
      if (score > bestScore) { bestScore = score; best = p; }
    }
    if (best) return best;
    const [x, y] = randomWalkable(); return MAP.toWorld(x, y);
  },
  snap(p) { const [x, y] = nearestWalkable(...MAP.cellOf(p)); return MAP.toWorld(x, y, 0); },
  pushGoal() {
    const enemySide = this.team === 0 ? -1 : 1, laneX = (this.team === 0 ? 1 : -1) * this.lane() * MAP_DEF.laneX;
    let best = null, bs = -1e9;
    for (let k = 0; k < 12; k++) {
      const p = this.snap(V3(laneX + rand(-12, 12), 0, enemySide * rand(-4, 26)));
      const s = -this.crowdAt(p, 10) * 10 - Math.abs(p.x - laneX) * 0.2 + rand(0, 6) + (this.myKnown(6).some(q => q.p.distanceTo(p) < 15) ? 8 * aggroNow(this) : 0);
      if (s > bs) { bs = s; best = p; }
    }
    return best;
  },
  pickPower() {
    const enemySide = this.team === 0 ? -1 : 1, h = isHP() ? activeHill() || nextHill() : null;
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
    const W = MAP.w, H = MAP.h, enemySide = this.team === 0 ? -1 : 1, h = isHP() ? activeHill() || nextHill() : null;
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
    return V3(spot.p.x + sx / l * 15, 1.5, spot.p.z + sz / l * 15);
  },
  pickMate() {
    let best = null, bd = 1e9;
    for (const m of this.mates()) { if (m.plan && (m.plan.kind === 'power' || m.plan.kind === 'support')) continue; const d = m.pos.distanceTo(this.pos); if (d < bd) { bd = d; best = m; } }
    return best;
  },
  // Following the plan.
  runPlan(T) {
    let P = this.plan; if (!P) { this.makePlan('none'); P = this.plan; }
    // Holding an angle after losing someone: stay on it (peeking in your own style) until they re-peek or it's stale.
    if (this.search && this.search.mode === 'hold') {
      const H = this.search;
      if (T < H.until && this.lastKnown.distanceTo(H.at) < 6 && !this.reloading) { this.state = 'hold'; this.holdAim = V3(H.at.x, H.at.y + 1.45, H.at.z); return; }
      this.search = { mode: 'push', at: this.predictedSpot(T) }; this.lastKnown.copy(this.search.at); this.lastKnownT = Math.max(this.lastKnownT, T - 3); this.nextRepath = 0;
    }
    // Hunting: a lost contact, a callout, a sound, the player who killed you.
    if ((this.search && this.search.mode === 'push') || this.respondTo || P.kind === 'revenge') {
      const goal = this.search ? this.search.at : this.respondTo ? this.respondTo : P.goal;
      if (T - this.lastKnownT < 8 || P.kind === 'revenge') {
        this.state = 'hunt';
        if (this.pathGoal.distanceTo(goal) > 3 || T >= this.nextRepath) { this.pathTo(this.approachGoal(goal)); this.nextRepath = T + 2; }
        if (this.pathIdx >= this.path.length && this.pos.distanceTo(goal) < 6) { this.search = null; this.respondTo = null; if (P.kind === 'revenge') this.makePlan('done'); }
        return;
      }
      this.search = null; this.respondTo = null; if (P.kind === 'revenge') { this.makePlan('done'); P = this.plan; }
    }
    if (P.kind === 'hill') return this.playHill(T);
    if (P.kind === 'perch') { if (!this.perch) this.makePlan('done'); return; }
    this.state = 'plan';
    if (P.kind === 'support') {
      if (!P.mate || P.mate.dead) return this.makePlan('done');
      const m = P.mate, back = V3(m.vel.x, 0, m.vel.z); if (back.lengthSq() > 1) back.normalize().multiplyScalar(-6);
      const g = this.snap(m.pos.clone().add(back));
      if (g.distanceTo(this.pos) > 3 && (T >= this.nextRepath || this.pathGoal.distanceTo(g) > 4)) { this.pathTo(g); this.nextRepath = T + 1.5; }
      if (T - P.made > 40) this.makePlan('done');
      return;
    }
    const target = P.via && !P.viaDone ? P.via : P.goal;
    if (!target) return this.makePlan('none');
    const d = Math.hypot(target.x - this.pos.x, target.z - this.pos.z);
    if (!P.arrived) {
      if (d < 2.2 || (this.pathIdx >= this.path.length && this.pathGoal.distanceTo(target) < 1 && d < 6)) {
        if (target === P.via) { P.viaDone = true; this.path = []; this.pathIdx = 0; return; }
        P.arrived = true; P.holdUntil = T + (P.hold || 0);
        if (P.toHill) this.planHill('play the hill');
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
  // Hardpoint: get on (or guard) the hill; reuses the shared hill logic (06h_hardpoint.js).
  playHill(T) {
    const obj = hpObjective(this); this.obj = obj;
    if (!obj) { if (isHP() && !game.live) { this.state = 'plan'; return; } return this.makePlan('done'); }
    this.state = 'obj';
    let threat = T - this.lastKnownT < 3 && Math.hypot(this.lastKnown.x - this.pos.x, this.lastKnown.z - this.pos.z) < 14 ? this.lastKnown : null;
    if (!threat) { let bd = 14; for (const k of this.myKnown(3)) { const d = Math.hypot(k.p.x - this.pos.x, k.p.z - this.pos.z); if (d < bd) { bd = d; threat = k.p; } } }
    this.objLook = threat ? V3(threat.x, 1.5, threat.z) : obj.look;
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
    const intel = game.intel[this.team];
    if (!this.respondTo && !this.search && T - intel.t > 0.4 && T - intel.t < 6 && intel.t > this.lastKnownT && T - this.ownContactT >= 6 && (this.lastGlance ?? -9) >= intel.t) {   // seen it on the map
      const k = this.plan ? this.plan.kind : 'roam';
      if (k === 'push' || k === 'roam' || k === 'support' || (k === 'flank' && chance(0.5)) || (k === 'hill' && this.hpAnchor)) {
        const d = Math.hypot(intel.p.x - this.pos.x, intel.p.z - this.pos.z), answering = this.mates().filter(m => m.respondTo && m.respondTo.distanceTo(intel.p) < 10).length;
        if (d < 35 && answering < 2 && chance(0.4 + aggro * 0.6)) { this.lastKnown.copy(intel.p); this.lastKnownT = intel.t; this.respondTo = intel.p.clone(); }
        else this.lastKnownT = Math.max(this.lastKnownT, intel.t);   // heard it, decided not to go
      }
    }
    // Hardpoint: the hill moved or is about to; objective players drop what they're doing.
    if (isHP() && this.plan && this.plan.kind !== 'hill' && HP.left > 0 && HP.left < 6 && S.obj > 0.6 && !this.plan.rotated) { this.plan.rotated = true; this.planHill('rotate to the next hill'); }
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
      if (!(this.health > 85 && !this.reloading) && T < this.coverUntil) return true;
      this.cover = null; this.state = 'plan'; this.nextRepath = 0;
    }
    return false;
  },
  // Grenades at people the team knows are there but can't shoot: dug in behind cover, bunched up, camping a spot.
  nadeCheck(T) {
    // A throw already decided: turn to face the spot first and let go once roughly facing it (people don't lob
    // grenades sideways). Takes a moment; give up if it takes too long.
    const W = this.windup;
    if (W) {
      if (T > W.until) { this.windup = null; return; }
      const [y] = this.anglesTo(W.p);
      if (Math.abs(wrapAngle(y - this.yaw)) < 0.3) { this.throwAt(W.p); botAct('nade', W.why); this.windup = null; this.nextGrenade = T + W.cd; }
      return;
    }
    if (this.grenades <= 0 || T < this.nextGrenade) return;
    const S = this.style, A = this.ab;
    for (const [e, k] of TEAM_INTEL[this.team]) {
      if (e.dead || T - k.t > 2.5) continue;
      const key = e.name + '@' + Math.floor(k.t / 8);   // one decision per enemy per few seconds, not per sighting
      if (this.nadeDone.has(key)) continue;
      const d = Math.hypot(k.p.x - this.pos.x, k.p.z - this.pos.z); if (d < 8 || d > 26) continue;
      if ((this.notice.get(e) || 0) >= 1 && this.canSee(e)) continue;
      const [cx, cy] = MAP.cellOf(k.p), dug = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => SOLID.includes(MAP.at(cx + a, cy + b)) || MAP.at(cx + a, cy + b) === 'c');
      const bunch = this.myKnown(2.5).filter(q => q.p.distanceTo(k.p) < 7).length >= 2;
      const camper = this.lastSeen && this.lastSeen.e === e && this.lastSeen.still && this.lastSeen.p.distanceTo(k.p) < 3;
      const why = bunch ? 'bunched-up' : camper ? 'camper' : dug ? 'behind-cover' : null;
      this.nadeDone.add(key);
      if (!why) continue;
      if (chance(S.nade * lerp(0.06, 0.22, A.sense) * (bunch ? 2 : camper ? 1.5 : 1))) { this.windup = { p: k.p.clone(), why, until: T + 1.2, cd: rand(8, 14) }; return; }
    }
    // Clearing an enemy-held hill before pushing in.
    const h = isHP() ? activeHill() : null;
    if (h && this.plan && this.plan.kind === 'hill' && HP.owner === 1 - this.team && !inHill(this, h)) {
      const dh = Math.hypot(h.center.x - this.pos.x, h.center.z - this.pos.z), key = 'hill' + HP.idx + ':' + Math.floor(T / 15);
      if (dh > 8 && dh < 26 && !this.nadeDone.has(key)) {
        this.nadeDone.add(key);
        if (chance(S.nade * lerp(0.15, 0.5, A.sense))) {
          const k = this.myKnown(3).find(q => q.p.x > h.min.x && q.p.x < h.max.x && q.p.z > h.min.z && q.p.z < h.max.z);
          this.windup = { p: (k ? k.p : V3(h.center.x, 0, h.center.z)).clone(), why: 'hill-clear', until: T + 1.2, cd: rand(6, 10) };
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
    if (this.sprinting && sp > 6 && d > 5 && d < 20 && v.normalize().dot(toE) > 0.6 && chance(A.tech * S.slide * 0.8)) E.trick = 'slide';
    else if (d < 22 && this.onGround && (threat || T - this.lastDamage < 0.6) && chance(Math.min(0.9, A.tech * A.tech * (0.6 + (S.prone + S.jump) * 0.4)))) {
      // Good players have a move for the moment someone sees them, and pick it for the situation: over low cover
      // or at someone above, jump (shoot over it); close on open, level ground, drop to prone; otherwise their habit.
      const cover = this.lowCoverToward(e.pos), above = e.pos.y - this.pos.y > 1.2, level = Math.abs(e.pos.y - this.pos.y) < 0.6;
      E.trick = cover || above ? 'jump' : d < 14 && level ? (chance(0.35 + S.prone - S.jump * 0.5) ? 'prone' : 'jump') : chance(0.3 + S.jump * 0.5) ? 'jump' : 'prone';
    }
    E.style = S.strafe === 'still' && d > 14 ? 'still' : S.strafe;
    this.state = 'engage';
  },
  fightThink(T, nt) {
    const A = this.ab, d = Math.hypot(nt.pos.x - this.pos.x, nt.pos.z - this.pos.z);
    if (this.state === 'cover' && T < this.coverUntil) return;
    this.state = 'engage';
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
    if ((bail || (low && taking) || (this.reloading && d > 10 && A.sense > 0.45)) && T >= this.nextCoverTry) {
      this.nextCoverTry = T + 2.5;
      const c = this.findCover(nt.pos);
      if (c) { this.cover = c; this.pathTo(c); this.state = 'cover'; this.coverStart = T; this.coverUntil = T + 4; botAct('cover', bail ? 'losing' : this.reloading ? 'reload-in-fight' : 'low-in-fight'); return; }
    }
    // Hardpoint hill players fight from the hill rather than chasing.
    if (this.plan && this.plan.kind === 'hill' && !this.hpAnchor) {
      const obj = hpObjective(this); this.obj = obj;
      if (obj && Math.hypot(obj.goal.x - this.pos.x, obj.goal.z - this.pos.z) > 3 && (T >= this.nextRepath || this.pathGoal.distanceTo(obj.goal) > 2)) { this.pathTo(obj.goal); this.nextRepath = T + 1.2; }
      return;
    }
    // Far: close in (aggressive players) or find a spot to shoot from (good game sense).
    // Smart players don't chase into someone else's advantage: not when outnumbered there, not at someone already
    // aiming at them across open ground.
    const theirs = this.myKnown(3).filter(k => k.p.distanceTo(nt.pos) < 9).length, ours = this.mates().filter(m => !m.dead && m.pos.distanceTo(this.pos) < 14).length + 1;
    const badPush = A.sense > 0.45 && (theirs > ours || nt.target === this);
    if (d > 30 && aggroNow(this) > 0.5 && !badPush && T >= this.nextRepath) { this.pathTo(nt.pos); this.nextRepath = T + 1; this.fightPos = null; }
    else if (d > 9 && T >= this.nextPos) {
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
      if (c) { this.cover = c; this.pathTo(c); this.state = 'cover'; this.coverStart = T; this.coverUntil = T + 2.5; botAct('cover', 'reload-after-kill'); }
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
    if (L.hp < 50) p -= 0.35 + A.mistakes * 0.2;
    const away = L.vel.lengthSq() > 4 && (L.vel.x * (L.p.x - this.pos.x) + L.vel.z * (L.p.z - this.pos.z)) > 0;
    if (away) p -= 0.25;
    if (this.mates().some(m => Math.hypot(m.pos.x - this.pos.x, m.pos.z - this.pos.z) < 12)) p -= 0.15;
    const h = isHP() ? activeHill() : null;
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
    const preAim = V3(this.lastKnown.x, this.lastKnown.y + 1.5, this.lastKnown.z);
    if (T < this.fleeUntil) {   // a grenade or strike landing: run, whatever else is going on
      if (this.perch && this.perch.phase !== 'hold') this.perch = null;
      const away = V3(this.pos.x - this.fleeFrom.x, 0, this.pos.z - this.fleeFrom.z);
      if (away.lengthSq() < 0.01) dirFrom(this.yaw + Math.PI, 0, away); away.y = 0; away.normalize();
      const probe = c => MAP.walkable(...MAP.cellOf(V3(this.pos.x + c.x * 2, 0, this.pos.z + c.z * 2)));
      if (!probe(away)) { away.set(-away.z, 0, away.x); if (!probe(away)) away.negate(); }
      this.wish.copy(away); this.wantSprint = !e; this.moveSpeed = 8.2; this.stanceWant = 'stand';
      this.focus = e ? this.aim : V3(this.pos.x + away.x * 8, 1.5, this.pos.z + away.z * 8);
      return true;
    }
    this.stanceWant = 'stand';
    if (this.perch && this.state !== 'cover' && this.perchMove(T, dt, e, preAim)) return this.perch && this.perch.phase !== 'hold';
    if (this.state === 'cover') { moving = this.followPath(e ? 5.2 : 'sprint', !e); if (!moving && !e) { this.stanceWant = 'crouch'; this.stanceWhy = 'in-cover'; } }
    else if (e && this.state === 'engage') moving = this.fightMove(T, dt);
    else if (this.state === 'hold') moving = this.holdMove(T, dt);
    else moving = this.followPath(this.travelSpeed(T));
    // Standing still on the plan (holding a power spot, the hill, a guard spot): crouch behind low cover, prone on a
    // long angle if that's your thing.
    if (!e && !moving && (this.state === 'plan' || this.state === 'obj')) this.holdPose(T);
    if (!e) this.pickLook(T, moving);
    return moving;
  },
  travelSpeed(T) {
    const A = this.ab;
    // Careful near danger: walk with the gun ready when the team knows enemies are close, or (good players) when a
    // likely angle is just ahead. Weak players sprint into everything.
    const near = this.myKnown(3).some(k => k.p.distanceTo(this.pos) < lerp(12, 28, A.sense));
    if (this.state === 'hunt') return A.sense > 0.3 && this.pos.distanceTo(this.lastKnown) < 25 ? 5.2 : 'sprint';
    if (near && A.sense > 0.2) return 5.2;
    if (this.angleAhead && A.sense > 0.5 && !(isHP() && this.plan && this.plan.kind === 'hill' && HP.left < 8)) return 5.2;
    return 'sprint';
  },
  // Strafing in a fight, in this player's own style.
  fightMove(T, dt) {
    const e = this.target, A = this.ab, S = this.style, E = this.eng, q = this.P.q;
    const d = Math.hypot(e.pos.x - this.pos.x, e.pos.z - this.pos.z);
    if ((d > 30 || this.fightPos) && this.pathIdx < this.path.length) return this.followPath(5.2, false);
    if (this.plan && this.plan.kind === 'hill' && !this.hpAnchor && this.pathIdx < this.path.length) return this.followPath(5.2, false);
    const to = V3(e.pos.x - this.pos.x, 0, e.pos.z - this.pos.z).normalize(), right = V3(-to.z, 0, to.x);
    const style = E ? E.style : S.strafe, takingFire = T - this.lastDamage < 0.8;
    if (T >= this.nextStrafe) {
      const flip = style === 'adad' ? lerp(0.5, 0.28, A.tech) : style === 'wide' ? lerp(1.5, 0.9, A.tech) : 1.2;
      this.nextStrafe = T + flip * q.rhythm * (1 + gauss() * 0.15 * A.tech);   // good players break their rhythm
      this.strafe = style === 'adad' || chance(0.6) ? -this.strafe : this.strafe;
      this.still = style === 'still' && !takingFire && d > 12;
      for (const m of this.mates()) { const dx = m.pos.x - this.pos.x, dz = m.pos.z - this.pos.z; if (dx * dx + dz * dz < 25) { this.strafe = (dx * right.x + dz * right.z) > 0 ? -1 : 1; this.still = false; break; } }
      // On the direction change in a close or mid fight, good players mix it up: a jump into the new strafe
      // (bunny hopping in a gunfight), or a crouch (crouch spam). Weaker players just strafe.
      const seen = e.target === this || (e.isPlayer && T - this.lastDamage < 1);
      if (d < 20 && !this.still && this.onGround && seen && chance(A.tech * A.tech * (0.4 + S.jump) * 0.8)) this.hopNext = 'strafe-jump';
      else if (d < 13 && !this.still && this.onGround && chance(A.tech * S.crouch * 0.7)) { this.stanceUntil = T + rand(0.15, 0.25); this.stanceWhyT = 'strafe-spam'; }
    }
    if (T < this.stanceUntil && this.stanceWhyT) { this.stanceWant = 'crouch'; this.stanceWhy = this.stanceWhyT; }
    // Losing a close fight on the ground: good players drop to prone to make the other player's crosshair miss.
    if (!this.dropShot && E && !E.dropChecked && d < 12 && takingFire && this.onGround && this.health < 75) {
      E.dropChecked = true; if (chance(A.tech * A.tech * (0.35 + S.prone) * 0.8)) { this.dropShot = T + rand(1.2, 2.2); botAct('prone', 'drop-shot-losing'); }
    }
    if (this.dropShot) { this.stanceWant = 'prone'; this.stanceWhy = 'drop-shot'; return false; }
    const w = this.still ? V3() : right.clone().multiplyScalar(this.strafe);
    const aggro = aggroNow(this);
    if (d < 5 && !(E && E.knife)) w.addScaledVector(to, -0.7);
    else if (this.health < 45 && takingFire) w.addScaledVector(to, -0.6);                         // losing: back off
    else if (d > lerp(22, 10, aggro) && !(e.target === this && A.sense > 0.5)) w.addScaledVector(to, 0.4 + aggro * 0.5);   // pushing in (smart players don't walk at someone aiming at them)
    else if (E && E.knife && d < 6) w.addScaledVector(to, 1.2);                                   // going for the knife
    if (w.lengthSq() < 0.001) return false;
    const ahead = V3().copy(this.pos).addScaledVector(w.clone().normalize(), 1.8);
    if (!MAP.walkable(...MAP.cellOf(ahead)) || this.blocked || nearVoid(ahead.x, ahead.z)) { this.strafe *= -1; w.copy(right).multiplyScalar(this.strafe); this.nextStrafe = T + 0.5; }
    this.wish.copy(w.normalize()); this.moveSpeed = 5.2;
    return true;
  },
  // Holding an angle after losing someone: watch it, and peek it in your style if you can't see it from here.
  holdMove(T, dt) {
    const H = this.search, eye = this.eyePos(V3()), seesSpot = lineClear(eye, this.holdAim);
    this.focus = seesSpot ? this.holdAim : this.viewToward(this.holdAim, gameTime);
    // Low cover between me and the spot: good players jump to look over it (and come back down behind it).
    if (!seesSpot && this.onGround && T >= (this.nextJumpPeek || 0) && this.lowCoverToward(this.holdAim)) {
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
      this.holdPick = { t: T, pose: look > 32 && lowCover && chance(S.prone * S.camp * (0.3 + A.tech)) ? 'prone' : (lowCover && chance(0.4 + S.crouch * 0.6)) || chance(S.crouch * S.camp * 0.6) ? 'crouch' : 'stand' };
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
    if (this.sep && this.sep.lengthSq() > 0.0001 && T >= this.fleeUntil) {
      const w = this.wish.clone().addScaledVector(this.sep, 1.4), probe = V3().copy(this.pos).addScaledVector(this.sep.clone().normalize(), 1.2);
      if (w.lengthSq() > 0.0001 && MAP.walkable(...MAP.cellOf(probe))) { this.wish.copy(w.normalize()); if (!this.moveSpeed) this.moveSpeed = 3; }
    }
  },
  // Sights: in a fight past hip range once the hand is moving; holding a long angle (patient players); clearing
  // toward a known enemy (good players). Never while sprinting, sliding, in the air or reloading.
  updateAds(T, dt) {
    const e = this.target, A = this.ab, S = this.style, E = this.eng;
    const blocked = this.reloading || T < this.slideUntil || T < this.fleeUntil || (this.state === 'cover' && !e) || (this.perch && this.perch.phase !== 'hold') || this.sprinting;
    let want = false;
    if (!blocked) {
      if (e && E && T >= E.react - 0.05) want = Math.hypot(e.pos.x - this.pos.x, e.pos.z - this.pos.z) > A.hipRange;
      else if (!e && this.focus && (this.state === 'hold' || ((this.state === 'plan' || this.state === 'obj') && !this.wish.lengthSq()))) want = Math.hypot(this.focus.x - this.pos.x, this.focus.z - this.pos.z) > 18 && S.camp + S.hold > 0.6;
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
    this.adsA = approach(this.adsA, want ? 1 : 0, dt / (want ? A.adsTime : 0.15));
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
    const A = this.ab, S = this.style, E = this.eng, e = this.target;
    const v = V3(this.vel.x, 0, this.vel.z), sp = v.length();
    const safeAhead = (dist) => { if (sp < 0.1) return !nearVoid(this.pos.x, this.pos.z); const u = v.clone().setLength(1); for (const k of [0.5, dist * 0.5, dist]) if (!MAP.floorUnder(this.pos.x + u.x * k, this.pos.z + u.z * k) || nearVoid(this.pos.x + u.x * k, this.pos.z + u.z * k)) return false; return true; };
    // In the air: the thruster (double jump) to dodge when still taking fire at the top of a fight jump.
    if (!this.onGround) {
      if (this.airDodge && !this.boostUsed && this.vel.y < 0.8 && this.vel.y > -3 && T - this.lastDamage < 0.5 && safeAhead(4)) {
        this.airDodge = false;
        if (chance(A.tech * 0.8)) {
          this.boostUsed = true; this.vel.y = 6.4; const r = e ? V3(-(e.pos.z - this.pos.z), 0, e.pos.x - this.pos.x).normalize().multiplyScalar(this.strafe) : dirFrom(this.yaw, 0);
          this.vel.x = this.vel.x * 0.8 + r.x * 3.2; this.vel.z = this.vel.z * 0.8 + r.z * 3.2;
          playAt('boost', this.pos, 0.55, 1.05, 30); burst(V3(this.pos.x, this.pos.y + 0.6, this.pos.z), TEAM_COLOR[this.team], 10, 3, 0.35); botAct('dbl', 'air-dodge');
        }
      }
      return;
    }
    if (T < this.slideUntil) return;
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
    if (aligned && straight > 10 && quiet && urgent && T >= this.nextSlide && this.slideSeg !== wp) {
      this.slideSeg = wp;
      if (chance(A.tech * S.slide * 0.75) && safeAhead(7)) return this.doSlide(T, 'speed');
    }
    if (this.angleAhead && this.slideAngle !== this.angleAhead && aggroNow(this) > 0.55 && T >= this.nextSlide) {
      const a = this.angleAhead.p, ad = Math.hypot(a.x - this.pos.x, a.z - this.pos.z);
      if (ad > 4 && ad < 8 && v.clone().normalize().dot(V3(a.x - this.pos.x, 0, a.z - this.pos.z).normalize()) > 0.85) {
        this.slideAngle = this.angleAhead;
        if (chance(A.tech * S.slide * 0.5) && safeAhead(6)) return this.doSlide(T, 'angle');
      }
    }
    // Bunny hops down a long open run (movement players).
    if (aligned && straight > 12 && quiet && S.jump >= 0.6 && A.tech > 0.5) { if (!this.hopping && this.hopSeg !== wp) { this.hopSeg = wp; this.hopping = chance(A.tech * S.jump * 0.6); } }
    else this.hopping = false;
    if (this.hopping && T >= this.nextJump && safeAhead(4)) this.doJump(T, 'bhop');
  },
  doSlide(T, why) {
    const d = V3(this.vel.x, 0, this.vel.z); if (d.lengthSq() < 0.01) dirFrom(this.yaw, 0, d);
    d.setLength(11.5); this.vel.x = d.x; this.vel.z = d.z; this.slideUntil = T + 0.85; this.nextSlide = T + 1.4; this.hopping = false;
    playAt('boost', this.pos, 0.35, 0.7, 25); botAct('slide', why); this.lastAct = { what: 'slide:' + why, t: T };
  },
  lowCoverToward(p) {
    const dx = p.x - this.pos.x, dz = p.z - this.pos.z, d = Math.hypot(dx, dz) || 1;
    for (const k of [1.5, 3, 4.5]) { const [cx, cy] = MAP.cellOf(V3(this.pos.x + dx / d * k, 0, this.pos.z + dz / d * k)); if (MAP.at(cx, cy) === 'c') return true; }
    return false;
  },
  doJump(T, why) {
    const sp = Math.hypot(this.vel.x, this.vel.z);
    this.vel.y = 5.4; this.onGround = false; this.nextJump = T + 0.45; this.boostUsed = false;
    if (sp > 0.1 && why === 'bhop') { const k = Math.min(1.08, 8.6 / sp); this.vel.x *= k; this.vel.z *= k; }
    botAct('hop', why); this.lastAct = { what: 'hop:' + why, t: T };
  },

  // ---------------------------------------------------------------- where it looks (crosshair placement)
  // Where to look for someone at p: straight at them if that's in view, otherwise where they'd come into view (the
  // furthest point you can see along the walk toward them: a doorway or corner), never at the wall in between.
  // Cached for a moment per spot.
  viewToward(p, T) {
    const c = this.viewCache, eye = this.eyePos(V3()), tgt = V3(p.x, (p.y || 0) + 1.4, p.z);
    if (c && T - c.t < 0.6 && c.p.distanceToSquared(tgt) < 4) return c.v;
    let v = tgt;
    if (!lineClear(eye, tgt)) {
      const [sx, sy] = nearestWalkable(...MAP.cellOf(this.pos)), [gx, gy] = nearestWalkable(...MAP.cellOf(tgt)), cells = findPath(sx, sy, gx, gy);
      if (cells) {
        let best = null; const dirY = Math.atan2(tgt.x - this.pos.x, tgt.z - this.pos.z);
        for (let i = 1; i < cells.length; i++) {
          const q = MAP.toWorld(cells[i][0], cells[i][1], this.pos.y + 1.4); if (q.distanceTo(this.pos) > 30) break;
          if (Math.abs(wrapAngle(Math.atan2(q.x - this.pos.x, q.z - this.pos.z) - dirY)) > 1.4) continue;   // a route that doubles back: not where they'd show up
          if (lineClear(eye, q)) best = q;
        }
        if (best && best.distanceTo(this.pos) > 2.5) v = best;
      }
    }
    this.viewCache = { t: T, p: tgt, v };
    return v;
  },
  pickLook(T, moving) {
    const A = this.ab;
    if (this.windup) { const w = this.windup.p; this.lookWhy = 'nade'; this.focus = V3(w.x, w.y + 2.5, w.z); return; }   // about to throw: look up where it goes
    if (T < (this.stayAds || 0) && this.nextLookAt) { this.lookWhy = 'next-kill'; this.focus = this.viewToward(this.nextLookAt, T); return; }   // swinging to the next one
    if (this.hitFrom && T - this.hitFrom.t < 1.2) { this.lookWhy = 'shot-from'; this.focus = this.viewToward(this.hitFrom.p, T); return; }   // the damage indicator
    if (this.heard && this.heard.look && T - this.heard.t < 1.5) { this.lookWhy = 'heard'; this.focus = this.viewToward(this.heard.p, T); return; }
    if (this.watchThreat && T < this.watchThreat.until && !this.watchThreat.e.dead) { this.lookWhy = 'minimap'; this.focus = this.viewToward(this.watchThreat.p, T); return; }
    if (this.state === 'hold' && this.holdAim) { this.lookWhy = 'hold'; this.focus = this.viewToward(this.holdAim, T); return; }
    if (this.state === 'obj' && this.objLook && (!moving || (this.obj && Math.hypot(this.obj.goal.x - this.pos.x, this.obj.goal.z - this.pos.z) < 6))) { this.lookWhy = 'objective'; this.focus = this.viewToward(this.objLook, T); return; }
    if (this.plan && this.plan.arrived && this.plan.look && !moving) { this.lookWhy = 'spot'; this.focus = this.scanFrom(T, this.plan.look); return; }
    if (this.state === 'hunt' && this.lastKnown.distanceTo(this.pos) < 30) { this.lookWhy = 'hunt'; this.focus = this.viewToward(this.lastKnown, T); return; }
    // A teammate just called someone out nearby: watch that way.
    let bd = 35, known = null;
    for (const k of this.myKnown(3)) { const d = Math.hypot(k.p.x - this.pos.x, k.p.z - this.pos.z); if (d < bd) { bd = d; known = k.p; } }
    if (known) { this.lookWhy = 'known'; this.focus = this.viewToward(known, T); return; }
    // Otherwise: the likeliest angle ahead at head height (good players), or down the path (everyone else).
    if (T >= this.nextLook || !this.look) {
      this.nextLook = T + lerp(1.1, 0.5, A.placement) * this.P.q.rhythm;
      const wp = this.path[this.pathIdx], dir = wp ? V3(wp.x - this.pos.x, 0, wp.z - this.pos.z).normalize() : dirFrom(this.yaw, 0);
      this.angleAhead = null; this.look = null;
      if (chance(A.placement)) {
        const [cx, cy] = MAP.cellOf(this.pos), enemySide = this.team === 0 ? -1 : 1;
        let best = null, bs = -1e9;
        for (const a of ANGLES) {
          const dx = a.p.x - this.pos.x, dz = a.p.z - this.pos.z, d = Math.hypot(dx, dz);
          if (d < 4 || d > 26) continue;
          const ahead = (dx * dir.x + dz * dir.z) / d; if (ahead < (moving ? 0.45 : -0.2)) continue;
          if (!gridLOS(cx, cy, a.x, a.y)) continue;
          const s = -Math.abs(d - 12) * 0.25 + ahead * 3 + enemySide * dz / 20 - (this.mates().some(m => m.focus && Math.hypot(m.focus.x - a.p.x, m.focus.z - a.p.z) < 3) ? 3 : 0) + rand(0, 1.5);
          if (s > bs) { bs = s; best = a; }
        }
        if (best) { this.look = { p: V3(best.p.x, lerp(1.1, 1.55, A.placement), best.p.z), a: best }; if (best.p.distanceTo(this.pos) < 11) this.angleAhead = best; }
      }
    }
    if (this.look) { this.lookWhy = 'angle'; this.focus = this.look.p; return; }
    const wp = this.path[this.pathIdx];
    if (wp) { this.lookWhy = 'path'; const far = V3(wp.x - this.pos.x, 0, wp.z - this.pos.z).normalize().multiplyScalar(8); this.focus = V3(this.pos.x + far.x, lerp(0.3, 1.4, A.placement), this.pos.z + far.z); }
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
