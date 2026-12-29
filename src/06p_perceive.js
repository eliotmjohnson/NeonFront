
// =====================================================================  bot perception: noticing like a person
// Nobody sees everyone in front of them instantly. Each enemy in a bot's view fills a "noticing" meter, fast near
// the crosshair and slowly at the edge of the screen, faster when the enemy is close, fully visible, moving or
// shooting, slower while the bot is busy (fighting someone else, reloading, sprinting). At 1 the bot has noticed
// them. Out of sight the meter drains slowly (it remembers someone is there, so a re-peek is spotted fast).
// Outside the screen it only notices what it hears (footsteps, gunfire) or what shoots it. All legal information:
// line of sight (canSee), sound in range, damage, and the team's callouts and minimap.
const SCREEN_HALF = THREE.MathUtils.degToRad(52);   // about what's on your screen at the default field of view

Object.assign(Bot.prototype, {
  // How much of o is visible: 0 none, 1 head or body, 2 both.
  exposure(o) {
    if (fallen(this) || fallen(o)) return 0;
    const eye = this.eyePos(V3());
    return (lineClear(eye, V3(o.pos.x, o.pos.y + o.eye - 0.1, o.pos.z)) ? 1 : 0) + (lineClear(eye, V3(o.pos.x, o.pos.y + Math.min(1.0, o.height - 0.15), o.pos.z)) ? 1 : 0);
  },
  // Called every brain tick with the time since the last one.
  perceive(dt) {
    const T = gameTime, A = this.ab, fwd = dirFrom(this.yaw, 0), notice = this.notice;
    const sprinting = this.sprinting, busy = (this.target ? lerp(0.75, 0.4, A.mistakes) : 1) * (this.reloading ? 0.8 : 1) * (sprinting ? 0.7 : 1);
    for (const o of ENTITIES) {
      if (o === this || o.dead || o.inactive || o.team === this.team) { notice.delete(o); continue; }
      let m = notice.get(o) || 0;
      const dx = o.pos.x - this.pos.x, dz = o.pos.z - this.pos.z, dist = Math.hypot(dx, dz);
      const ang = dist > 0.01 ? Math.acos(clamp((fwd.x * dx + fwd.z * dz) / dist, -1, 1)) : 0;
      const shooting = T - (o.lastFire ?? -9) < 0.4;
      const vis = dist < 95 && ang < SCREEN_HALF ? this.exposure(o) : 0;
      if (!vis) { notice.set(o, Math.max(0, m - dt * (m >= 0.6 ? 0.3 : 1.4))); continue; }
      if (m < 1) {
        const angF = lerp(1, 0.15, Math.pow(ang / SCREEN_HALF, 0.75)), distF = clamp(14 / Math.max(dist, 1), 0.12, 1);
        const sp = Math.hypot(o.vel.x, o.vel.z), motion = sp > 2 ? 1.5 : sp > 0.5 ? 1.15 : 1;
        m = Math.min(1, m + 9 * A.notice * angF * distF * (vis === 2 ? 1 : 0.55) * motion * (shooting ? 3 : 1) * busy * dt);
      }
      notice.set(o, m);
    }
    this.hearing();
  },
  // Sounds: an enemy you can hear gives a direction to look and a place to remember (not a target).
  // What this player knows about enemies: what it saw, heard or got shot by itself, plus what it caught on the
  // minimap / team callouts when it last glanced at them. Good players glance often (every ~0.7 s), weaker ones
  // every few seconds and less in a fight, so a ping that comes and goes between glances is simply missed.
  know(e, p) { (this.aware || (this.aware = new Map())).set(e, { p: p.clone(), t: gameTime }); },
  myKnown(maxAge = 4) {
    const out = [], T = gameTime; if (!this.aware) return out;
    for (const [e, k] of this.aware) if (!e.dead && T - k.t < maxAge) out.push({ e, p: k.p, t: k.t });
    return out;
  },
  glanceMap(T) {
    const A = this.ab;
    if (T < (this.nextGlance || 0)) return;
    this.nextGlance = T + lerp(4.5, 0.7, A.sense) * rand(0.8, 1.25) * (this.target ? 1.8 : 1);
    const since = this.lastGlance ?? -9; this.lastGlance = T;
    for (const [e, k] of this.near ? [...TEAM_INTEL[this.team], ...this.near] : TEAM_INTEL[this.team]) {
      if (e.dead || T - k.t > 2) continue;                 // what's on the map right now (pings last ~2 s)
      const mine = this.aware && this.aware.get(e), fresh = !mine || k.t > mine.t + 0.3;
      if (!fresh) continue;
      this.know(e, k.p); this.aware.get(e).t = k.t;
      // A new threat close by: good players turn to watch where it would come from, even mid-plan; others often
      // carry on with what they were doing.
      const d = Math.hypot(k.p.x - this.pos.x, k.p.z - this.pos.z);
      if (!this.target && d < lerp(18, 32, A.sense) && k.t > since - 0.5 && (!this.watchThreat || T > this.watchThreat.until) && chance(lerp(0.25, 0.95, A.sense))) {
        this.watchThreat = { e, p: k.p.clone(), until: T + rand(1.5, 3) }; botAct('minimap', 'watch-threat');
      }
    }
  },
  hearing() {
    const T = gameTime, H = this.ab.hear;
    for (const o of ENTITIES) {
      if (o.team === this.team || o.dead || o.inactive) continue;
      const d = o.pos.distanceTo(this.pos);
      const loud = (T - o.lastFire < 0.6 && d < 50 * H) || (d < 16 * H && (o.charging() || o.spin > 0.3 || o.venting())), steps = d < 15 * H && Math.hypot(o.vel.x, o.vel.z) > 2.5 && o.onGround;
      if (!loud && !steps) continue;
      if ((this.notice.get(o) || 0) >= 1 && this.canSee(o)) continue;   // already watching them
      if (T - this.lastKnownT > 0.8 || this.lastKnown.distanceTo(o.pos) > 4) { this.lastKnown.copy(o.pos); this.lastKnownT = T - 0.5; noteEnemy(this.team, o); } this.know(o, o.pos);
      // Two sounds at once: stay with the first a moment unless the other is much closer (no swinging between them).
      // Turning toward a sound: attentive players nearly always do, others now and then (once per sound source).
      if (!this.target && (!this.heard || T - this.heard.t > 3 || (this.heard.e !== o && (T - this.heard.t > 1.6 || d < this.heard.p.distanceTo(this.pos) * 0.5)))) {
        this.heard = { e: o, t: T, p: o.pos.clone(), look: (steps || d < lerp(18, 28, this.ab.sense)) && Math.random() < lerp(0.35, 1, this.ab.sense) };   // distant gunfire: noted, not worth turning for
      }
    }
  },
  // The enemy to fight: someone noticed and visible right now. Threat first: a person aiming (and shooting) at you
  // matters more than one who hasn't seen you; your current target stays your target unless someone is much worse.
  findTarget() {
    let best = null, bestScore = 1e9;
    for (const [o, m] of this.notice) {
      if (m < 1 || o.dead || !this.canSee(o)) continue;
      const dist = Math.hypot(o.pos.x - this.pos.x, o.pos.z - this.pos.z), attacker = o === this.lastAttacker && gameTime - this.lastDamage < 3;
      let score = dist - (o === this.target ? 14 : 0) - (attacker ? 10 : 0) - (o.health < 50 ? 4 : 0);
      const look = o.aimDir ? o.aimDir(V3()) : dirFrom(o.yaw, o.pitch || 0), back = V3(this.pos.x - o.pos.x, 0, this.pos.z - o.pos.z).normalize();
      if (look.x * back.x + look.z * back.z > 0.92) score -= gameTime - (o.lastFire ?? -9) < 0.6 ? 9 : 5;
      if (score < bestScore) { bestScore = score; best = o; }
    }
    return best;
  },
});
