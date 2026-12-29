
// =====================================================================  bot aim: a human hand on a crosshair
// The gun fires exactly where the bot looks (yaw and pitch), with your rifle's spread and recoil. Every miss comes
// from where its crosshair really is, the way people miss:
//   - reaction: noticed -> the hand starts moving, slower when surprised from the side, faster on a pre-aimed angle
//   - flick: one fast move toward the target that over- or undershoots (each player has their own habit), timed by
//     Fitts' law (bigger and further = slower), then...
//   - tracking: the hand keeps correcting toward the target, but sees it late, so a strafe that changes direction
//     pulls the crosshair off for a moment (ADAD works against weaker players, as it does online)
//   - recoil: the kick climbs, and only skilled players pull it down while firing
//   - a little hand wobble that never stops
// Skill (rank) sets all of it; nothing is a hidden accuracy roll.
const minJerk = s => s * s * s * (10 - 15 * s + 6 * s * s);

Object.assign(Bot.prototype, {
  anglesTo(p) {
    const ex = this.pos.x, ey = this.pos.y + this.eye, ez = this.pos.z;
    return [Math.atan2(-(p.x - ex), -(p.z - ez)), Math.atan2(p.y - ey, Math.hypot(p.x - ex, p.z - ez))];
  },
  // A new target: how long until the hand moves, where on the body it will aim, whether it would knife up close.
  newEngagement(e, T) {
    const A = this.ab, [ty] = this.anglesTo(e.pos), off = Math.abs(wrapAngle(ty - this.yaw));
    let react = Math.max(0.1, A.react + gauss() * A.reactSd);
    if (off < 0.12) react *= 0.8;               // they walked into my crosshair
    else if (off > 0.9) react *= 1.25;          // from the side of the screen
    if (this.corner && this.corner.phase !== 'walk' && this.corner.spot.distanceTo(e.pos) < 5) react *= 0.7;   // peeked for exactly this: ready for it
    if (e === this.lastSeen?.e && T - this.lostSight < 1.5) react *= 0.5;   // they re-peeked the angle I was watching
    this.eng = { e, t0: T, react: T + react, mode: 'react', h: clamp((this.weapon.aimAt ? lerp(this.weapon.aimAt, this.ab.head, 0.15) : this.ab.head) + gauss() * 0.05, 0.45, 0.98), pv: V3(e.vel.x, 0, e.vel.z), lastTY: null, lastTP: null,
      knife: Math.random() < lerp(0.45, 0.95, this.P.rank), pre: this.focus ? this.focus.clone() : null, subs: 0, dealt: 0, hp0: this.health, theyFirst: this.lastAttacker === e && T - this.lastDamage < 1.2, surprised: off > 0.9 || T - this.lastDamage < 0.5 };
    this.acquired = T;
  },
  // What the hand chases. The brain sees the target's movement `lag` seconds late (reaction time) and assumes it
  // carries on as it was: steady running or strafing is tracked smoothly (anticipation), but a sudden change (a
  // strafe reversal, a stop, a jump) isn't noticed until `lag` later, and until then the crosshair keeps going the
  // old way. When the change "arrives" the aim point jumps and the hand makes a corrective flick (see aimUpdate).
  // Good players read a regular ADAD rhythm after a couple of swings and turn with the next swing on time; a
  // broken rhythm fools them.
  recordTarget(e, T) {
    const E = this.eng, H = E.hist || (E.hist = []);
    H.push({ t: T, x: e.pos.x, y: e.pos.y, z: e.pos.z, vx: e.vel.x, vy: e.onGround ? 0 : e.vel.y, vz: e.vel.z });
    while (H.length > 2 && H[1].t <= T - this.ab.lag - 0.05) H.shift();
  },
  perceivedPoint(e, dt, T) {
    const E = this.eng, A = this.ab, L = A.lag, H = E.hist;
    let s = H[0]; for (const h of H) { if (h.t <= T - L) s = h; else break; }
    const age = T - s.t;
    // Strafe reversals as this player perceives them (late), for reading the rhythm.
    const lat = s.vx * Math.cos(this.yaw) - s.vz * Math.sin(this.yaw), dir = Math.abs(lat) > 1.5 ? Math.sign(lat) : 0;
    if (dir && E.latDir && dir !== E.latDir) { (E.revs || (E.revs = [])).push(s.t); if (E.revs.length > 4) E.revs.shift(); E.guess = null; }
    if (dir) E.latDir = dir;
    // Speed is judged, not measured: each time the movement visibly changes, the estimate is a bit off (people
    // misjudge speed by 10-25%), and it's kept until the next change.
    const sp = Math.hypot(s.vx, s.vz);
    if (!E.vj || Math.hypot(s.vx - E.vj.x, s.vz - E.vj.z) > Math.max(1, sp * 0.3)) E.vj = { x: s.vx, z: s.vz, k: 1 + A.speedErr * clamp(gauss(), -2, 2) };
    let vx = s.vx * E.vj.k, vz = s.vz * E.vj.k;
    const R = E.revs;
    if (R && R.length >= 3 && A.anticip > 0) {
      const i1 = R[R.length - 1] - R[R.length - 2], i2 = R[R.length - 2] - R[R.length - 3], per = (i1 + i2) / 2;
      if (Math.abs(i1 - i2) < per * 0.3 && per > 0.15 && per < 1.2) {
        const next = R[R.length - 1] + per;   // when the next swing should start (in real time)
        if (E.guess == null || E.guess.at !== next) { E.guess = { at: next, on: Math.random() < A.anticip }; botAct('read', E.guess.on ? 'strafe-rhythm' : 'missed-rhythm'); }
        if (E.guess.on && T > next && next > s.t) {   // pre-empt: assume they've swung back already
          const before = next - s.t, after = T - next;
          return V3(s.x + vx * before - vx * after, s.y + e.eye * E.h, s.z + vz * before - vz * after);
        }
      }
    }
    const y = Math.max(s.y + s.vy * age, e.pos.y - 1);
    return V3(s.x + vx * age, y + e.eye * E.h, s.z + vz * age);
  },
  // When does the hand make a corrective flick? Straight away when a change in the target's movement registers (the
  // aim point jumps: that's already `lag` late), or when the crosshair has been off the body for a reaction time
  // (your own drift is noticed late too). Never more often than every 0.12 s.
  corrNeeded(E, T, tY, tP, w) {
    if (T - (E.corrT ?? -9) < 0.12) return false;
    const off = Math.hypot(wrapAngle(tY - this.yaw), tP - this.pitch) > w * 1.3;
    const jumped = E.lastTY != null && Math.abs(wrapAngle(tY - E.lastTY)) > w * 0.5;
    if (!off) { E.offSince = null; return false; }
    if (jumped) return true;
    if (E.offSince == null) E.offSince = T;
    return T - E.offSince > this.ab.lag;
  },
  aimUpdate(T, dt) {
    const A = this.ab, e = this.target, E = this.eng;
    this.bloom = damp(this.bloom || 0, 0, 4, dt);
    if (this.trauma) this.trauma = Math.max(0, this.trauma - dt * 1.1);
    const fighting = e && E && E.e === e && !e.dead && T >= E.react;
    if (e && E && E.e === e && !e.dead) this.recordTarget(e, T);
    if (fighting) {
      const p = this.perceivedPoint(e, dt, T); this.aim.copy(p); this.focus = p;
      const [tY, tP] = this.anglesTo(p), dist = Math.max(1, Math.hypot(p.x - this.pos.x, p.z - this.pos.z)), w = Math.atan2(0.36, dist);
      if (E.mode === 'react') {   // the flick: plan where it lands (with this player's error) and how long it takes
        const eY = wrapAngle(tY - this.yaw), eP = tP - this.pitch, size = Math.hypot(eY, eP);
        E.eY = eY; E.eP = eP; E.f0 = T; E.mode = 'flick';
        E.lY = eY * (A.flickBias + A.flickErr * gauss()) + gauss() * w * A.flickErr * 2;
        E.lP = eP * (A.flickBias * 0.5 + A.flickErr * gauss()) + gauss() * w * A.flickErr * 1.5;
        E.fd = Math.max(A.flickA + A.flickB * Math.log2(1 + size / (2 * w)), size / A.maxTurn);
      }
      if (E.mode === 'flick') {
        const s = clamp((T - E.f0) / E.fd, 0, 1), m = minJerk(s);
        this.yaw = wrapAngle(tY - E.eY * (1 - m) + E.lY * m); this.pitch = clamp(tP - E.eP * (1 - m) + E.lP * m, -1.4, 1.4);
        if (s >= 1) {
          // Landed off the body: a short pause (the eye checks), then a smaller corrective move, like people make.
          // Better players need fewer; after two it's plain tracking.
          const rY = wrapAngle(tY - this.yaw), rP = tP - this.pitch;
          if (E.subs < 2 && Math.hypot(rY, rP) > w * 0.7) { E.mode = 'dwell'; E.f0 = T + lerp(0.12, 0.06, this.P.rank) * (0.8 + 0.4 * Math.random()); }
          else E.mode = 'track';
        }
      } else if (E.mode === 'dwell') {
        if (T >= E.f0) {
          const eY = wrapAngle(tY - this.yaw), eP = tP - this.pitch, size = Math.hypot(eY, eP), err = A.flickErr * 0.5;
          E.subs++; E.mode = 'flick'; E.eY = eY; E.eP = eP; E.f0 = T;
          E.lY = eY * err * gauss() + gauss() * w * err; E.lP = eP * err * gauss() + gauss() * w * err * 0.7;
          E.fd = Math.max(A.flickA * 0.7 + A.flickB * Math.log2(1 + size / (2 * w)), size / A.maxTurn);
        }
      } else if (E.mode === 'track' && this.corrNeeded(E, T, tY, tP, w)) {
        // The target did something unexpected and it just registered (or my own aim has drifted off long enough to
        // notice): a corrective flick (it can over/undershoot), not a glide back.
        const eY = wrapAngle(tY - this.yaw), eP = tP - this.pitch, size = Math.hypot(eY, eP), err = A.flickErr * 0.6;
        E.corrT = T; E.offSince = null; E.mode = 'flick'; E.subs = Math.max(E.subs, 1); E.eY = eY; E.eP = eP; E.f0 = T;
        E.lY = eY * (A.flickBias + err * gauss()) + gauss() * w * err; E.lP = eP * err * gauss() + gauss() * w * err * 0.7;
        E.fd = Math.max(A.flickA * 0.8 + A.flickB * Math.log2(1 + size / (2 * w)), size / A.maxTurn);
      } else {   // tracking: follow the target's (anticipated) movement and keep correcting the error
        // The hand's own noise: an aim point that wanders a fraction of a degree (more when turning fast), slow
        // enough that the hand can't tell. Angular, so it costs more at range where the body is smaller.
        // Through a scope the same hand movement turns the view less (sensitivity goes down with zoom, as yours does).
        const zoom = this.weapon.scope ? lerp(1, Math.sqrt(this.weapon.adsFov / 62), this.adsA) : 1;
        const om = E.lastTY == null ? 0 : Math.abs(wrapAngle(tY - E.lastTY)) / dt, sd = A.handNoise * zoom * (1 + 0.6 * Math.min(om, 3)), tau = 0.3, kk = Math.sqrt(2 * dt / tau);
        E.nY = (E.nY || 0) * (1 - dt / tau) + sd * kk * gauss(); E.nP = (E.nP || 0) * (1 - dt / tau) + sd * 0.7 * kk * gauss();
        const ff = lerp(0.55, 0.9, this.P.rank);
        const jump = E.lastTY != null && Math.abs(wrapAngle(tY - E.lastTY)) > w * 0.5;   // aim point jumped: don't copy that as a speed
        const fY = E.lastTY == null || jump ? 0 : clamp(wrapAngle(tY - E.lastTY) / dt, -8, 8), fP = E.lastTP == null || jump ? 0 : clamp((tP - E.lastTP) / dt, -4, 4);
        const vY = clamp(fY * ff + A.gain * wrapAngle(tY + E.nY - this.yaw), -A.maxTurn, A.maxTurn), vP = clamp(fP * ff + A.gain * (tP + E.nP - this.pitch), -A.maxTurn, A.maxTurn);
        this.yaw = wrapAngle(this.yaw + vY * dt); this.pitch = clamp(this.pitch + vP * dt, -1.4, 1.4);
      }
      E.lastTY = tY; E.lastTP = tP;
      // Pulling down against the kick while the trigger is held (how well: rank).
      this.recoilDown(T, dt, false);
    } else if (this.sprayUntil > T) {   // still firing at where they were: hold the aim (recoil pull-down as usual)
      this.recoilDown(T, dt, true);
    } else if (this.focus) {   // looking around: smooth turns toward where it wants to look
      // Still reacting to a new enemy: the hand carries on with what it was doing until the brain catches up.
      const f = e && E && E.e === e && T < E.react && E.pre ? E.pre : this.focus;
      // Urgent turns (just shot, heard someone, a target) are quick; casual checks of angles are relaxed.
      const urgent = this.target || (this.hitFrom && T - this.hitFrom.t < 1.2) || (this.heard && T - this.heard.t < 1);
      const [fY, fP] = this.anglesTo(f), turn = A.maxTurn * (this.target ? 1 : urgent ? 0.7 : 0.35);
      this.yaw = wrapAngle(this.yaw + clamp(wrapAngle(fY - this.yaw) * (urgent ? 7 : 4.5), -turn, turn) * dt);
      this.pitch = damp(this.pitch, clamp(fP, -1.2, 1.2), 8, dt);
    }
    // Hand wobble: smooth, never still.
    const q = this.P.q, a = A.tremor * (this.adsA > 0.5 ? 0.6 : 1), t1 = T * q.rhythm, t0 = (T - dt) * q.rhythm;
    const wob = t => Math.sin(t * 7.3 + q.phase) + 0.6 * Math.sin(t * 12.9 + q.phase * 2.1);
    const wobP = t => Math.sin(t * 6.1 + q.phase * 1.7) + 0.6 * Math.sin(t * 11.3 + q.phase * 0.6);
    this.yaw += a * (wob(t1) - wob(t0)); this.pitch += a * 0.7 * (wobP(t1) - wobP(t0));
  },
  // Pulling the muzzle back down after a kick: all the time while spraying, over about a third of a second after a single big shot.
  recoilDown(T, dt, spray) {
    const w = this.weapon, slow = w.interval > 0.2, over = slow ? 0.33 : w.interval; if (!(spray && !slow) && T - this.lastFire > (slow ? over : over * 2)) return;
    this.pitch -= this.ab.recoil * THREE.MathUtils.degToRad(w.kickP * lerp(1, 0.6, this.adsA)) / over * dt;
  },
  // What the hands do with the gun besides shooting: keep the Cyclone spinning when a fight is likely, charge the Judge out
  // of sight, send Rebound pellets round a corner, and put the pistol away again.
  gunHands(T, dt) {
    const w = this.weapon, e = this.target, atCorner = this.corner && this.corner.phase !== 'walk';
    if (w.mode === 'spin') {
      const want = !!e || T < this.sprayUntil || atCorner || (this.adsWant && this.adsA > 0.3);
      if (want && !e && this.spin === 0 && !this.reloading) botAct('spin', atCorner ? 'before-corner' : 'holding-angle');
      this.tickSpin(want, dt);
    }
    if (w.mode === 'charge') {
      if (!e && this.chargeT < 0 && atCorner && !this.reloading && this.mag.mag >= 2 && this.chargeCorner !== this.corner) { this.chargeCorner = this.corner; if (chance(this.ab.sense)) { this.startCharge(); botAct('charge', 'behind-corner'); } }
      if (this.chargeT >= 0 && !e && !atCorner && T - this.chargeT > 2.5) this.chargeT = -1;
      this.tickCharge();
    }
    if (this.bank) {
      const B = this.bank; if (e || T > B.until || this.reloading || !B.shots || this.cur) { this.bank = null; return; }
      const [y, p] = this.anglesTo(B.p); if (Math.hypot(wrapAngle(y - this.yaw), p - this.pitch) < 0.05 && this.botShot()) B.shots--;
    }
  },
  // The trigger finger: knife when they're on top of you, open fire once the crosshair is close enough (lower ranks
  // start spraying earlier), bursts at range for disciplined players, keep firing through small misses.
  trigger(T, dt) {
    const e = this.target, E = this.eng, A = this.ab, w = this.weapon;
    if (!e && w.auto && this.sprayUntil > T && !this.reloading && this.mag.mag > 0) { this.botShot(); return; }   // still firing: hasn't noticed they're gone
    if (!e || !E || E.e !== e || e.dead || T < E.react || E.mode === 'react') { this.burstLeft = 0; this.firing = false; return; }
    const d = e.pos.distanceTo(this.pos);
    if (w.fists) { const [y] = this.anglesTo(e.pos); if (d < lerp(2.5, 3.6, A.discipline) && Math.abs(wrapAngle(y - this.yaw)) < 0.4 && T >= this.nextFire + lerp(0.16, 0.03, this.P.rank)) this.tryFire(); return; }
    if (d < 1.7 && E.knife) { const R = this.tryMelee(); if (R && R.hit) this.noteHit(R, false); return; }
    // The Ember nearly at its limit: disciplined players let go in time, for the pistol up close or a second or so of cooling, unless one more burst wins it.
    // The rest hold on until it locks. Decided by the heat they see and the hits they've landed, once each time it gets that hot.
    if (w.heat && this.mag.mag > w.mag * 0.4) E.hot = undefined;
    if (w.heat && !this.reloading && this.mag.mag > 0 && this.mag.mag <= lerp(2, 5, A.discipline) && 100 - E.dealt > w.dmg * 2 && E.hot === undefined) {
      E.hot = chance(A.discipline * 1.05); if (E.hot) { if (d < 14 && chance(A.sense) && this.swapTo(1, 'too-hot')) return; this.coolTo = w.mag * lerp(0.35, 0.6, A.sense); botAct('cool', 'before-it-locks'); }
    }
    if (w.heat && E.hot && this.coolTo && this.mag.mag > 0) { if (this.mag.mag < this.coolTo) { this.firing = false; return; } this.coolTo = 0; E.hot = undefined; }
    // Dry in the middle of a fight: the pistol is faster than any reload. Weaker players just reload.
    if (this.mag.mag === 0 && this.cur === 0 && d < 20 && !E.dryCheck) { E.dryCheck = true; if (chance(lerp(0.15, 0.95, A.sense)) && this.swapTo(1, 'empty-in-fight')) return; }
    if (this.mag.mag === 0) { if (!this.reloading) this.startReload(); this.firing = false; return; }
    if (this.reloading || T < this.slideUntil - 0.6) { this.firing = false; return; }
    // Crosshair error to the target's chest, in body-widths.
    const eye = this.eyePos(V3()), dir = this.aimDir(V3()), to = V3(e.pos.x - eye.x, e.pos.y + e.eye * 0.75 - eye.y, e.pos.z - eye.z), L = to.length();
    const err = Math.acos(clamp(dir.dot(to.divideScalar(L)), -1, 1)) / Math.atan2(0.4, L);
    // Opening fire: crosshair close enough, and at range the sights up first (weaker players start a bit early).
    // Once spraying, people hold the trigger until the kill and only let go when they've clearly lost the target.
    if (!this.firing && L > this.hipRange() && this.adsWant && this.adsA < lerp(0.55, 0.9, this.P.rank)) { this.burstLeft = 0; return; }
    // One shot at a time (snipers, shotguns, pistols): each one is aimed. Snipers wait for the crosshair to be on the body, and
    // take a rougher shot if it won't settle; shotguns wait until they're close enough to count (weaker players don't).
    const single = !w.auto, sniper = !!w.zones;
    if (sniper) { if (L > 5 && this.adsA < 0.95) { this.firing = false; return; } E.waitT = E.waitT || T; }
    if (w.open && L > w.open * lerp(1.7, 1, A.sense)) { this.firing = false; return; }
    const tol = sniper ? lerp(1.2, 0.7, this.P.rank) * (T - E.waitT > 1.2 ? 1.6 : 1) + (L < 5 ? 1.5 : 0) : w.pellets > 1 ? lerp(1.5, 0.8, this.P.rank) + (L < 3 ? 0.6 : 0)   // a shotgun only works centred
      : single ? Math.min(A.fireTol, 1.8) * (this.firing ? 1.8 : 1) + (L < 6 ? 1 : 0)
      : (this.firing ? Math.max(5, A.fireTol * (2 + A.mistakes)) : A.fireTol) + (L < 6 ? 2 : 0);
    // Don't shoot through a teammate: hold fire and sidestep to clear the line.
    for (const m of this.mates()) {
      const ax = dir.x, az = dir.z, al = Math.hypot(ax, az) || 1, mx = m.pos.x - eye.x, mz = m.pos.z - eye.z, along = (mx * ax + mz * az) / al;
      if (along > 0.5 && along < L - 0.5 && Math.abs(mx * az - mz * ax) / al < 0.65) {
        this.firing = false; this.blockedT += dt; if (this.blockedT > 0.35) { this.strafe = -this.strafe; this.nextStrafe = T + 0.6; this.blockedT = 0; } return;
      }
    }
    // The finger is late: the eye says "on him", the shot goes a moment later, wherever the crosshair has got to by then.
    const spam = single && !sniper && w.pellets === 1;   // a pistol: once on target, just click as fast as you can
    if (single && w.mode !== 'charge' && !(spam && this.firing)) {
      if (E.clickAt) { if (T < E.clickAt) return; if (T - E.clickAt > 0.15) E.clickAt = 0; }
      if (!E.clickAt) { if (err > tol || T < this.nextFire) { this.firing = false; return; } E.clickAt = T + lerp(0.17, 0.085, this.P.rank) * rand(0.75, 1.35) * (w.pellets > 1 ? 0.4 : sniper ? lerp(1, 1.6, this.P.rank) : 1); return; }   // a shotgun blast is timed with the flick, not after it
    }
    if (err > tol && !E.clickAt) { this.firing = false; this.burstLeft = 0; return; }
    if (w.mode === 'charge') {
      // The Judge: an unhurried opening shot at someone who isn't hitting back yet is worth charging; under fire, tap.
      const hurt = T - this.lastDamage < 0.5;
      if (E.chargeUp === undefined) { E.chargeUp = this.chargeT >= 0 || (L > 6 && !hurt && this.mag.mag >= 2 && chance(A.sense * 0.7)); if (E.chargeUp && this.chargeT < 0) { this.startCharge(); botAct('charge', 'opening-shot'); } }
      if (this.chargeT >= 0) { const a = this.chargeA(); if (a < 1 && !(hurt && a < 0.5)) return; this.chargeT = -1; this.botShot(a >= 1); this.nextFire = Math.max(this.nextFire, T + 0.2); return; }
    }
    if (single) {   // one pull per shot, at the speed this player can click and settle
      if (this.botShot()) { E.waitT = E.clickAt = 0; this.nextFire = Math.max(this.nextFire, T + lerp(0.25, 0.13, this.P.rank) * rand(0.85, 1.3) * (sniper ? 1.3 : 1), w.botGap ? T + w.botGap : 0); }   // botGap: bots keep the pistols' old pace
      this.firing = true; return;
    }
    if (L > (w.burst || 45)) {   // very far: bursts for disciplined players, hold the trigger for the rest
      if (this.burstLeft <= 0) {
        if (T < (this.nextBurst || 0)) { this.firing = false; return; }
        this.burstLeft = Math.max(3, Math.round(lerp(16, 4, A.discipline) + gauss()));
      }
      if (this.botShot() && --this.burstLeft <= 0) this.nextBurst = T + lerp(0.12, 0.28, A.discipline) + rand(0, 0.08);
    } else this.botShot();
    this.firing = true;
  },
});
