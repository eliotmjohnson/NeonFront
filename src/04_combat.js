
// =====================================================================  combatants (shared by the player and the bots)
const ENTITIES = [];
let SOLO = false;   // everyone for themselves (set by game.reset). Friend or foe: compare `clan`, never `team`
const CLANS = 13;    // as many as the roster is long
let gameTime = 0;

class Combatant {
  constructor(team, name) {
    this.team = team; this.name = name;
    this.pos = V3(); this.vel = V3(); this.yaw = 0; this.pitch = 0;
    this.radius = 0.36; this.height = 1.85; this.eye = 1.65;
    this.onGround = true; this.blocked = false;
    this.maxHealth = 100; this.health = 100; this.dead = false; this.deathTime = -100;
    this.lastDamage = -100; this.lastFire = -100; this.lastShotDir = V3(0, 0, -1);
    this.weapons = []; this.ammo = []; this.cur = 0;
    this.nextFire = 0; this.reloading = false; this.reloadStart = 0; this.reloadEnd = 0; this.switchReady = 0;
    this.grenades = 2; this.nextThrow = 0; this.nextMelee = 0;
    this.rosterIndex = -1;
    this.pace = this.quick = 1; this.healAfter = 4; this.near = null;   // Singularity changes these: speed, reload time (x), seconds until healing starts, what a Sentient senses
    this.spin = 0; this.chargeT = -1; this.side = 0;   // side: which of two guns fires next (0 right, 1 left)
  }
  // Whose side it is on: the team, or its own in a free-for-all (SOLO). `team` only sets armour and colours there.
  get clan() { return SOLO ? this.rosterIndex : this.team; }
  get weapon() { return this.weapons[this.cur]; }
  get mag() { return this.ammo[this.cur]; }
  give(list) { this.weapons = list; this.ammo = list.map(w => ({ mag: w.mag, reserve: w.reserve })); this.cur = 0; this.spin = 0; this.chargeT = -1; this.side = 0; }
  eyePos(out = V3()) { return out.set(this.pos.x, this.pos.y + this.eye, this.pos.z); }
  aimDir(out = V3()) { return dirFrom(this.yaw, this.pitch, out); }
  muzzlePos(out = V3()) { return this.eyePos(out).addScaledVector(this.aimDir(tmpV2), 0.6); }
  spreadDeg() { return this.weapon.hip; }
  tracerColor() { return TEAM_COLOR[this.team]; }
  reloadProgress() { return this.reloading ? clamp((gameTime - this.reloadStart) / Math.max(this.reloadEnd - this.reloadStart, 0.01), 0, 1) : 0; }

  // Which part of the body a shot (from o along d) goes through, for the snipers. Taken where it passes closest to the
  // middle of the body, not where it enters, so from the side an arm doesn't shield the whole torso. Arms are the outer
  // edges seen from the front; legs are below the hips.
  zoneAt(o, d) {
    const l = d.x * d.x + d.z * d.z || 1e-9, t = ((this.pos.x - o.x) * d.x + (this.pos.z - o.z) * d.z) / l, x = o.x + d.x * t - this.pos.x, z = o.z + d.z * t - this.pos.z;
    if (this.stance === 'prone' || this.prone) return -x * Math.sin(this.yaw) - z * Math.cos(this.yaw) > 0.05 ? 'chest' : 'torso';
    const h = (o.y + d.y * t - this.pos.y) / this.height;
    return h < 0.44 ? 'leg' : Math.abs(x * Math.cos(this.yaw) - z * Math.sin(this.yaw)) > 0.255 ? 'arm' : h > 0.64 ? 'chest' : 'torso';
  }
  // Hitboxes: a head sphere and a body box.
  rayHit(o, d, maxT) {
    // A prone bot lies along its facing, so its head is in front of its feet, not above them.
    const hf = this.stance === 'prone' ? 0.68 : 0, fx = -Math.sin(this.yaw) * hf, fz = -Math.cos(this.yaw) * hf;
    const headY = this.pos.y + this.height - 0.17, hc = tmpV3.set(this.pos.x + fx, this.stance === 'prone' ? this.pos.y + 0.34 : headY, this.pos.z + fz);
    const oc = V3().subVectors(o, hc), b = oc.dot(d), c = oc.lengthSq() - 0.19 * 0.19, disc = b * b - c;
    let best = null;
    if (disc >= 0) { const t = -b - Math.sqrt(disc); if (t > 0 && t < maxT) best = { t, head: true }; }
    const r = this.radius, mn = [this.pos.x - r, this.pos.y, this.pos.z - r], mx = [this.pos.x + r, headY - 0.12, this.pos.z + r];
    const oa = [o.x, o.y, o.z], da = [d.x, d.y, d.z];
    let t0 = 0, t1 = best ? best.t : maxT, ok = true;
    for (let i = 0; i < 3; i++) {
      if (Math.abs(da[i]) < 1e-9) { if (oa[i] < mn[i] || oa[i] > mx[i]) { ok = false; break; } continue; }
      let ta = (mn[i] - oa[i]) / da[i], tb = (mx[i] - oa[i]) / da[i]; if (ta > tb) [ta, tb] = [tb, ta];
      t0 = Math.max(t0, ta); t1 = Math.min(t1, tb); if (t0 > t1) { ok = false; break; }
    }
    if (ok && t0 > 0 && (!best || t0 < best.t)) best = { t: t0, head: false };
    return best;
  }

  update(dt) {
    if (this.dead) return;
    if (this.health < this.maxHealth && gameTime - this.lastDamage > this.healAfter) this.health = Math.min(this.maxHealth, this.health + 45 * dt);
    if (this.reloading && gameTime >= this.reloadEnd) {
      const a = this.mag, take = Math.min(this.weapon.mag - a.mag, a.reserve);
      a.mag += take; if (!this.weapon.heat) a.reserve -= take; this.reloading = false;
    }
    this.tickHeat(); if (this.punchAt) this.tickPunch();
    if (this.pos.y < -20) this.die(null, false, 'THE VOID');
  }

  startReload() {
    if (this.dead || this.reloading) return;
    const a = this.mag; if (a.mag >= this.weapon.mag || a.reserve <= 0 || (this.weapon.heat && a.mag > 0)) return;   // the Ember has no reload, it only locks
    this.reloading = true; this.reloadStart = gameTime; this.reloadEnd = gameTime + this.weapon.reload * this.quick;
    if (this.weapon.heat) { this.startVent(); return; }
    this.isPlayer ? play2D('reload') : playAt('reload', this.pos, 1, rand(0.96, 1.04), 30, { threat: this.clan !== viewClan() });
  }
  switchTo(i) {
    if (this.dead || i === this.cur || !this.weapons[i]) return;
    this.reloading = false; this.cur = i; this.switchReady = gameTime + (this.weapon.swap || 0.35); this.spin = 0; this.chargeT = -1; this.shotWant = 0;
    this.isPlayer ? play2D('swap') : null;
    this.onSwitch?.(true);
  }

  // Guns that run on heat: `mag` counts down as the heat goes up, in fractions while it cools. There's no reload (Eliot): it cools by itself as soon as you
  // stop firing. At 0 it's overheated and locks: `over` is when it may fire again, whatever you do meanwhile (put away, it cools off by itself).
  tickHeat() {
    const T = gameTime, dt = clamp(T - (this.heatT ?? T), 0, 0.1); this.heatT = T;
    for (let i = 0; i < this.weapons.length; i++) {
      const w = this.weapons[i], a = this.ammo[i]; if (!w.heat) continue;
      if (a.over) { if (T >= a.over && !(i === this.cur && this.reloading)) { a.over = 0; a.mag = w.mag; } continue; }
      if (a.mag > 0 && T > (a.coolAt || 0)) a.mag = Math.min(w.mag, a.mag + dt * w.mag / (w.coolT * this.quick));
    }
  }
  startVent() {   // it has locked itself (reloadStart is set)
    const w = this.weapon, a = this.mag; if (!a.over) a.over = gameTime + w.empty * this.quick;
    this.reloadEnd = Math.max(a.over, gameTime + 0.35);
    this.isPlayer ? play2D('overheat') : playAt('overheat', this.muzzlePos(), 1, rand(0.96, 1.04), 40, { threat: this.clan !== viewClan() });
  }
  heatA() { const w = this.weapon, a = this.mag; return !w || !w.heat ? 0 : a.over ? clamp((a.over - gameTime) / (w.empty * this.quick), 0, 1) : clamp(1 - a.mag / w.mag, 0, 1); }
  venting() { return this.reloading && !!this.weapon.heat; }
  // Working the bolt between shots: no scope, no shooting.
  // Seconds since the last shot anyone could hear or see on the minimap. A punch is no gunshot: nobody is warned of fists (Eliot).
  shotAgo() { return this.weapon.fists ? 99 : gameTime - (this.lastFire ?? -9); }
  bolting() { return this.weapon.mode === 'bolt' && this.mag.mag > 0 && gameTime > this.lastFire + 0.22 && gameTime < this.nextFire - 0.12; }
  // Spinning barrels: up to speed while wanted, winding down after. Heard by everyone near.
  tickSpin(want, dt) {
    const w = this.weapon; if (w.mode !== 'spin') { this.spin = 0; return; }
    if (want && !this.dead && !this.reloading && gameTime >= this.switchReady) this.spin = Math.min(1, this.spin + dt / w.spinUp); else this.spin = Math.max(0, this.spin - dt / 0.9);
    if (this.spin > 0.08 && gameTime >= (this.nextWhir || 0)) { this.nextWhir = gameTime + 0.16; const r = lerp(0.55, 1.35, this.spin), v = this.spin; sustain(this, 'whir', this.isPlayer ? null : this.muzzlePos(), v, r); }
  }
  // Holding a charge: the hum starts once it's clearly more than a tap. charged(): ready to let go.
  startCharge() { if (this.chargeT < 0) { this.chargeT = gameTime; this.humAt = gameTime + 0.18; } }
  charging() { return this.chargeT >= 0 && gameTime - this.chargeT > 0.18; }
  chargeA() { return this.chargeT < 0 ? 0 : clamp((gameTime - this.chargeT) / (this.weapon.charge || 1), 0, 1); }
  tickCharge() {
    if (this.chargeT < 0) return; if (this.reloading || this.weapon.mode !== 'charge') { this.chargeT = -1; return; }
    if (gameTime >= this.humAt) { this.humAt = gameTime + 0.12; const r = lerp(0.7, 1.7, this.chargeA()), v = 0.55 + 0.45 * this.chargeA(); sustain(this, 'hum', this.isPlayer ? null : this.muzzlePos(), v, r); }
  }

  tryFire(charged = false) {
    const R = { fired: false, hit: false, kill: false, head: false, dmg: 0, charged: false };
    if (this.dead || gameTime < this.nextFire || gameTime < this.switchReady || this.reloading) return R;
    const w = this.weapon, a = this.mag; if (w.fists) return this.punch(R);
    if (a.mag <= 0 || a.over) {
      this.nextFire = gameTime + 0.25;
      if (a.reserve > 0) this.startReload(); else if (this.isPlayer) play2D('empty');
      return R;
    }
    if (w.mode === 'spin' && this.spin < 1) return R;
    charged = charged && a.mag >= w.chargeCost; R.charged = charged;
    // Steady fire rate whatever the frame rate: during a burst the next shot is timed from when this one was DUE,
    // not from the frame it happened to land on (otherwise 60 fps turns 85 ms into 100 ms, and it drifts with fps).
    const due = this.nextFire, inBurst = due > 0 && gameTime - due < Math.min(w.interval, 0.05);
    a.mag -= charged ? w.chargeCost : 1; this.nextFire = (inBurst ? due : gameTime) + (w.heat ? lerp(w.interval, w.hot, this.heatA() ** 0.75) : w.interval) * (charged ? 1.8 : 1);
    if (w.heat) { a.coolAt = gameTime + w.cool; if (a.mag < 0.5) { a.mag = 0; a.over = gameTime + w.empty * this.quick; } } if (w.dual) this.side ^= 1;
    this.lastFire = gameTime; R.fired = true; this.shieldUntil = 0;
    { const at = inBurst ? due : gameTime; this.shotGap = inBurst ? at - this.shotDue : 0; this.shotDue = at; }   // the exact time since the shot before it
    this.shotLate = inBurst ? gameTime - due : 0;   // how far past its exact time this shot landed (frame granularity)
    const o = this.eyePos(), aim = this.aimDir(), muzzle = this.muzzlePos(), spread = THREE.MathUtils.degToRad(Math.max(0, this.spreadDeg()));
    // Watching this bot through its own eyes: its beam starts a little ahead, or a thick one right at the camera whites out the screen.
    const ownView = game.spectate && specVMOn() && specTarget() === this, zoomed = ownView && w.scope === 'full' && this.adsA > 0.5;
    const col = this.tracerColor(), dmg = new Map(), heads = new Set();
    for (let p = 0; p < w.pellets; p++) {
      const d = randomCone(aim, spread), from = muzzle.clone(); if (ownView) from.addScaledVector(d, zoomed ? 9 : 1.6); const so = o.clone(); let gone = 0, keep = 1;   // gone: metres travelled before this leg
      for (let leg = 0; ; leg++) {
        const left = w.range - gone, tw = rayWorld(so, d, left);
        let tBest = tw === Infinity ? left : tw, victim = null, head = false;
        for (const e of ENTITIES) {
          if (e === this || e.dead) continue;
          const h = e.rayHit(so, d, tBest);
          if (h) { tBest = h.t; victim = e; head = h.head; }
        }
        const end = V3().copy(so).addScaledVector(d, tBest);
        tracer(from, end, w.tracer || col, w.width * (this.isPlayer ? 1 : 1.4) * (charged ? 4 : 1), charged ? 0.18 : undefined, leg || !(this.isPlayer || ownView) ? null : { who: this.isPlayer ? this : SV, gun: this.weapon.id, side: this.side, ahead: !ownView ? 0 : zoomed ? 9 : 1.6 });
        if (victim && victim.clan !== this.clan) {
          const far = gone + tBest, fall = far > w.fall0 ? lerp(1, w.minScale, clamp((far - w.fall0) / (w.fall1 - w.fall0), 0, 1)) : 1;
          const part = head ? w.head : w.zones ? w.zones[victim.zoneAt(so, d)] : 1;
          dmg.set(victim, (dmg.get(victim) || 0) + (charged ? w.chargeDmg : w.dmg) * keep * fall * part);
          if (head) heads.add(victim); if (leg) R.bank = true;
          glowAt(end, TEAM_COLOR[victim.team], 0.3, 0.09, 5); burst(end, TEAM_COLOR[victim.team], 8, 5, 0.28);
        } else if (tw !== Infinity || victim) {
          const n = tw !== Infinity ? hitNormal(so, d, tBest) : d.clone().negate(), hot = HOT.clone().lerp(w.bounces ? w.tracer || col : col, w.bounces || charged ? 0.7 : 0.25);
          glowAt(end, hot, charged ? 0.6 : 0.17, 0.06, 4); burst(end, hot, charged ? 16 : 6, 4.5, 0.24, n); if (!victim) addMark(end, n, holeSize(w, charged)); if (p < 3) puff(end.clone().addScaledVector(n, 0.05), 0.08, charged ? 0.7 : 0.4, 0.4, 0.2, n, 0.34, end);
        }
        if (!this.isPlayer && !ownView && this.clan !== viewClan() && victim !== player && p < 3) whizBy(from, end, d);
        if (!victim && tw !== Infinity) impactSound(end, leg < (w.bounces || 0));
        if (victim || tw === Infinity || leg >= (w.bounces || 0)) break;
        const n = hitNormal(so, d, tBest); d.addScaledVector(n, -2 * d.dot(n)).normalize();
        so.copy(end).addScaledVector(n, 0.02); from.copy(so); gone += tBest; keep *= w.keep;
      }
    }
    for (const [v, amount] of dmg) {
      v.damage(amount, this, heads.has(v), aim); R.dmg += amount;
      R.hit = true; R.head ||= heads.has(v); R.kill ||= v.dead;
    }
    // Shots can only land on frames, so at 60 fps an 85 ms gun alternates 83/100 ms gaps, which you hear as an
    // uneven rhythm. The sound is scheduled at the shot's exact time plus a fixed 25 ms, so the cadence is even (`gunSound`).
    const snd = charged ? 'judgebig' : w.sound;
    gunSound(this, snd, muzzle, this.isPlayer || ownView, this.shotLate, this.shotGap);
    if (!this.isPlayer) { if (!zoomed) flash(muzzle, TEAM_COLOR[this.team], ownView ? 4 : 10, 0.04, 6); }
    this.onFired?.(R);
    return R;
  }

  // It makes a sound anyone near can hear, bots too (punches, a charge clamping on, evolving).
  noise(sec) { this.noisyTill = gameTime + sec; }
  // Fists: left and right in turn, a short lunge at someone close in front, and the hit lands a moment into the punch.
  punch(R) {
    const w = this.weapon, T = gameTime, o = this.eyePos(), d = this.aimDir(); this.nextFire = T + w.interval; this.punchAt = this.lastFire = T; this.punchHit = false; this.side ^= 1; this.shieldUntil = 0; R.fired = true; this.lungeTo = 0;
    if (this.isPlayer) camKick(this, 0, -0.22, this.side ? -0.42 : 0.42); this.noise(0.6); this.isPlayer ? play2D('fist', 1, rand(0.94, 1.06)) : playAt('fist', o, 1, rand(0.94, 1.06), 30, { threat: this.clan !== viewClan() });
    const v = this.punchable(o, d, w.lunge, 0.85); if (v && this.onGround) {
      const x = v.pos.x - this.pos.x, z = v.pos.z - this.pos.z, l = Math.hypot(x, z), go = Math.min(l - 1.05, 2.4);
      if (go > 0.15 && [0.5, 1].every(k => MAP.walkable(...MAP.cellOf(V3(this.pos.x + x / l * go * k, 0, this.pos.z + z / l * go * k))))) { this.lungeX = x / l * 11; this.lungeZ = z / l * 11; this.lungeTo = T + go / 11; this.lungeOn = v; }
    }
    return R;
  }
  // Straight at them, and it stops an arm's length away: nobody ends up inside anybody.
  lunging(hv) {
    const v = this.lungeOn, l = Math.hypot(v.pos.x - this.pos.x, v.pos.z - this.pos.z); if (gameTime < this.lungeTo && l > 1.05) { hv.x = this.lungeX; hv.z = this.lungeZ; return; }
    this.lungeTo = 0; const s = Math.hypot(hv.x, hv.z); if (s > 1.5) { hv.x *= 1.5 / s; hv.z *= 1.5 / s; }
  }
  // The nearest foe within `far` metres and about where it's looking, nothing in between.
  punchable(o, d, far, dot) {
    let best = null, bd = far; for (const e of ENTITIES) {
      if (e === this || e.dead || e.inactive || e.clan === this.clan) continue; const y = clamp(o.y - 0.25, e.pos.y + 0.15, e.pos.y + e.height - 0.1), to = tmpV.set(e.pos.x - o.x, y - o.y, e.pos.z - o.z), l = to.length();
      if (l < bd && (l < 0.7 || to.divideScalar(l).dot(d) > dot) && lineClear(o, tmpV2.set(e.pos.x, y, e.pos.z))) { best = e; bd = l; }
    }
    return best;
  }
  tickPunch() {
    const w = this.weapon, t = gameTime - this.punchAt; if (!w.fists || t > w.to) { this.punchAt = 0; return; } if (t < w.from || this.punchHit) return;
    const o = this.eyePos(), d = this.aimDir(), v = this.punchable(o, d, w.reach, 0.6); if (!v) return; this.punchHit = true; const y = clamp(o.y - 0.25, v.pos.y + 0.3, v.pos.y + v.height - 0.15), at = V3(v.pos.x, y, v.pos.z).lerp(V3(o.x, y, o.z), 0.28);
    v.damage(w.dmg, this, false, d, 'FISTS'); punchBurst(at, d, v.dead); const R = { fired: true, hit: true, kill: v.dead, head: false, dmg: w.dmg }; this.isPlayer ? this.onPunch(R) : this.noteHit?.(R, false);
  }

  tryMelee() {
    this.shieldUntil = 0;
    const R = { fired: false, hit: false, kill: false };
    if (this.weapon?.fists) return this.tryFire();
    if (this.dead || gameTime < this.nextMelee) return R;
    this.nextMelee = gameTime + 0.9; this.nextFire = Math.max(this.nextFire, gameTime + 0.45); this.reloading = false; R.fired = true;
    const o = this.eyePos(), d = this.aimDir();
    this.isPlayer ? play2D('melee') : playAt('melee', o, 1, rand(0.94, 1.06), 40, { threat: this.clan !== viewClan() });
    let best = null, bt = 2.0;
    for (const e of ENTITIES) {
      if (e === this || e.dead || e.clan === this.clan) continue;
      const to = tmpV.set(e.pos.x - o.x, e.pos.y + 1.1 - o.y, e.pos.z - o.z), dist = to.length();
      if (dist < bt && to.normalize().dot(d) > 0.55) { best = e; bt = dist; }
    }
    if (best && lineClear(o, tmpV2.set(best.pos.x, best.pos.y + 1.1, best.pos.z))) {
      best.damage(135, this, false, d, 'MELEE'); R.hit = true; R.kill = best.dead;
      glowAt(tmpV2, TEAM_COLOR[best.team], 0.6, 0.12, 5); burst(tmpV2, TEAM_COLOR[best.team], 14, 5, 0.4);
    }
    return R;
  }

  throwGrenade(start, vel, cooked = 0) {
    this.shieldUntil = 0;
    if (this.dead || this.grenades <= 0 || gameTime < this.nextThrow) return false;
    const g = new Grenade(this, start, vel); g.age = cooked; GRENADES.push(g);
    this.grenades--; this.nextThrow = gameTime + 0.8; this.nextFire = Math.max(this.nextFire, gameTime + 0.45); this.reloading = false;
    playAt('throw', start, 1, rand(0.95, 1.05), 30);
    return true;
  }

  damage(amount, source, head, dir, weaponName = '') {
    if (this.dead || amount <= 0) return;
    if (gameTime < (this.shieldUntil || 0)) { this.onShieldHit?.(); return; }
    const dealt = Math.min(amount, this.health);
    if (this === player) padRumble(0.18, clamp(0.3 + amount / 80, 0, 1), 0.5);
    this.health = Math.max(0, this.health - amount);
    // Remember who hurt us and how much, for assist credit.
    if (source && source !== this && source.clan !== this.clan && dealt > 0) {
      if (!this.dmgBy) this.dmgBy = new Map();
      const r = this.dmgBy.get(source) || { d: 0, t: 0 }; r.d += dealt; r.t = gameTime; this.dmgBy.set(source, r);
    }
    this.lastDamage = gameTime; this.lastShotDir.copy(dir);
    this.onDamaged?.(amount, source, dir);
    if (this.health <= 0) this.die(source, head, weaponName || (source && source.weapon ? source.weapon.name : ''));
  }

  die(killer, head, weaponName) {
    if (this.dead) return;
    this.dead = true; this.health = 0; this.deathTime = gameTime; this.reloading = false; this.vel.set(0, 0, 0);
    game.notifyKilled(killer, this, head, weaponName);
    this.onDeath?.(killer);
  }
}

// =====================================================================  explosives
const GRENADES = [], STRIKES = [], GREN_FUSE = 2.2, GREN_RADIUS = 7.5;
const grenadeGeo = new THREE.SphereGeometry(0.075, 16, 12), bandGeo = new THREE.CylinderGeometry(0.08, 0.08, 0.025, 16);
function radialDamage(center, radius, maxDmg, inst, team, weaponName, hurtSelf = true, selfMult = 0.5) {
  for (const v of [...ENTITIES]) {
    if (v.dead) continue;
    const self = v === inst;
    if (self && !hurtSelf) continue;
    if (!self && v.team === team) continue;
    const body = tmpV2.set(v.pos.x, v.pos.y + Math.min(1, v.height * 0.55), v.pos.z), dist = body.distanceTo(center);
    if (dist > radius) continue;
    // Blasts wrap around low cover: the victim is hit if any of feet, body or head is exposed to the blast,
    // checked from just above where it went off.
    const from = V3(center.x, center.y + 0.6, center.z);
    const exposed = [0.25, v.height * 0.55, v.height - 0.15].some(h => lineClear(from, V3(v.pos.x, v.pos.y + h, v.pos.z)));
    if (!exposed) continue;
    // Full damage out to half the radius, then a gentle falloff to the edge.
    const a = dist / radius;
    let dmg = maxDmg * (a < 0.5 ? 1 : 1 - ((a - 0.5) / 0.5) ** 1.6);
    if (self) dmg *= selfMult;
    v.damage(dmg, inst, false, V3().subVectors(body, center).normalize(), weaponName);
  }
}

// The charge in the knuckles going off: a white-blue flash, sparks forward, a thin ring of dust.
function punchBurst(at, d, kill) {
  const c = FISTS.tracer; glowAt(at, c, kill ? 0.24 : 0.17, 0.12, 2.2); glowAt(at, rgb(1, 1, 1), 0.07, 0.06, 2.5); burst(at, c, kill ? 22 : 13, kill ? 6 : 4.5, 0.3, d); flash(at, c, kill ? 2.2 : 1.4, 0.1, 5);   // small: it goes off half a metre from your eyes
  playAt('fisthit', at, 1, rand(0.95, 1.05), 40, { threat: true });
}

let _frag = null; const fragGeo = () => _frag ??= fragParts(new GunBuilder(), GUN_MAT).merged();
class Grenade {
  constructor(thrower, start, vel) {
    this.thrower = thrower; this.team = thrower.team; this.pos = start.clone(); this.vel = vel.clone();
    this.age = 0; this.fuse = GREN_FUSE; this.nextBeep = 0; this.lastBeep = -1; this.done = false;
    this.mesh = new THREE.Group();
    { const m = new THREE.Mesh(fragGeo(), WORLD_GUN_MAT); m.scale.setScalar(1.7); m.castShadow = true; this.mesh.add(m); }
    this.band = new THREE.Mesh(bandGeo, new THREE.MeshBasicMaterial({ color: TEAM_COLOR[this.team].clone().multiplyScalar(3) }));
    this.mesh.add(this.band);
    this.mesh.position.copy(this.pos); scene.add(this.mesh);
  }
  get timeLeft() { return this.fuse - this.age; }
  update(dt) {
    this.age += dt;
    this.vel.y -= 12.25 * dt;
    const next = V3().copy(this.pos).addScaledVector(this.vel, dt), r = 0.075;
    for (const b of blocksNear(next.x, next.z)) {
      if (next.x + r < b.minx || next.x - r > b.maxx || next.z + r < b.minz || next.z - r > b.maxz || next.y - r > b.maxy || next.y + r < b.miny) continue;
      const pen = [[next.x + r - b.minx, 'x', -1], [b.maxx - (next.x - r), 'x', 1], [next.z + r - b.minz, 'z', -1], [b.maxz - (next.z - r), 'z', 1], [b.maxy - (next.y - r), 'y', 1]];
      if (b.cut) {   // cut-off corners and slopes: bounce off the plane it came through
        let far = -1e9, by = null; for (const q of b.cut) { const f = q[0] * next.x + q[1] * next.y + q[2] * next.z - q[3] - r; if (f > far) { far = f; by = q; } }
        if (far > 0) continue;
        if (-far < Math.min(...pen.map(q => q[0]))) { const n = V3(by[0], by[1], by[2]), v = this.vel.dot(n); next.addScaledVector(n, -far); if (v < 0) this.vel.addScaledVector(n, -v).multiplyScalar(0.7).addScaledVector(n, -0.35 * v); continue; }
      }
      if (MAP.T && '#WH'.includes(b.kind)) { const ok = pen.filter(([, axis, sign]) => axis === 'y' || !'#WH'.includes(MAP.at(b.cx + (axis === 'x' ? sign : 0), b.cy + (axis === 'z' ? sign : 0)))); if (ok.length) pen.splice(0, 5, ...ok); }   // never out through the seam to the next wall
      pen.sort((p, q) => p[0] - q[0]);
      const [d, axis, sign] = pen[0];
      next[axis] += d * sign; this.vel[axis] *= -0.35; for (const o of ['x', 'y', 'z']) if (o !== axis) this.vel[o] *= 0.7;
    }
    if (MAP.T) this.terrain(next, r);
    else if (next.y > MAP.ceiling - r && this.vel.y > 0) { next.y = MAP.ceiling - r; this.vel.y *= -0.35; }   // bounce off an indoor ceiling
    if (!MAP.T && next.y < r && next.y > -1 && MAP.floorUnder(next.x, next.z) && this.vel.y < 0) { next.y = r; this.vel.y *= -0.35; this.vel.x *= 0.65; this.vel.z *= 0.65; }
    this.pos.copy(next); this.mesh.position.copy(next); this.mesh.rotation.x += this.vel.length() * dt * 2;
    if (this.age >= this.nextBeep) {
      this.nextBeep = this.age + lerp(0.5, 0.08, clamp(this.age / this.fuse, 0, 1)); this.lastBeep = this.age;
      playAt('beep', this.pos, this.team !== viewTeam() || this.thrower === viewEnt() ? 1 : 0.4, 1, 40, { threat: this.team !== viewTeam() });
    }
    const on = this.age - this.lastBeep < 0.05;
    this.band.material.color.copy(TEAM_COLOR[this.team]).multiplyScalar(on ? 12 : 2);
    if (this.age >= this.fuse || this.pos.y < -30) this.explode();
  }
  // Floors at different heights, ledges, ramps and roofs. From under one roof to a lower one there's a wall in between, as for bullets (rayTerrain).
  terrain(next, r) {
    const p = this.pos, over = MAP.roofAt(p.x, p.z), F = (x, z) => (MAP.floorUnder(x, z) ? MAP.floorAt(x, z) : -1e9), hit = (x, z) => F(x, z) > p.y + 0.02 || (MAP.roofAt(x, z) < p.y + r && (MAP.roofAt(x, z) + ROOF_T > p.y || (over < 1e3 && p.y < over)));
    for (const a of ['x', 'z']) { const x = a === 'x' ? next.x + Math.sign(this.vel.x) * r : p.x, z = a === 'z' ? next.z + Math.sign(this.vel.z) * r : p.z; if (hit(x, z) && !hit(p.x, p.z)) { next[a] = p[a]; this.vel[a] *= -0.35; this.vel.y *= 0.7; this.vel[a === 'x' ? 'z' : 'x'] *= 0.7; } }
    const roof = MAP.roofAt(next.x, next.z); if (next.y > roof - r && p.y < roof && this.vel.y > 0) { next.y = roof - r; this.vel.y *= -0.35; }
    if (p.y > roof + ROOF_T && next.y < roof + ROOF_T + r) { next.y = roof + ROOF_T + r; this.vel.y *= -0.35; this.vel.x *= 0.65; this.vel.z *= 0.65; }
    const f = F(next.x, next.z); if (next.y >= f + r || p.y < f - 0.5) return;
    const i = Math.floor(MAP.gy(next.z)) * MAP.w + Math.floor(MAP.gx(next.x)), n = V3(-MAP.T.sx[i], 1, -MAP.T.sz[i]).normalize(), v = this.vel.dot(n);
    next.y = f + r; if (v < 0) this.vel.addScaledVector(n, -v).multiplyScalar(0.65).addScaledVector(n, -0.35 * v);
  }
  explode() {
    this.done = true; scene.remove(this.mesh);
    if (this.pos.y < -10) return;
    radialDamage(V3().copy(this.pos).setY(this.pos.y + 0.1), GREN_RADIUS, 220, this.thrower, this.team, 'FRAG', true, this.inHand ? 3 : 0.5);
    explosionFx(this.pos.clone().setY(this.pos.y + 0.3), new THREE.Color(1, 0.45, 0.1), 1.4);
    boomSound('explode', this.pos, 1, rand(0.94, 1.06));
    { const cd = camera.position.distanceTo(this.pos); if (cd < 18) addTrauma(viewEnt() === player ? player : (viewEnt().specRig || player), 0.75 * (1 - cd / 18)); }
  }
}

const markerGeo = new THREE.CylinderGeometry(0.18, 0.18, 1, 16, 1, true);
class OrbitalStrike {
  constructor(caller, target) {
    this.caller = caller; this.team = caller.team; this.target = target.clone(); this.age = 0; this.fired = 0; this.next = caller.team === player.team ? 1.8 : 2.8; this.done = false;
    this.hostile = caller.team !== player.team; this.leadTime = this.next;
    this.marker = new THREE.Mesh(markerGeo, new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 1, 0.2), transparent: true, blending: BRIGHTMAP.on ? THREE.NormalBlending : THREE.AdditiveBlending, depthWrite: false }));
    this.marker.scale.set(1, 240, 1); this.marker.position.set(target.x, target.y + 120, target.z); scene.add(this.marker);
    // Wide-area barrage: 18 lances over a 15 m radius, each with a 5.5 m blast.
    this.radius = 15; this.lances = 20; this.blast = 7; this.gap = 0.15;
    this.dangerRadius = this.radius + this.blast;
    this.ring = new THREE.Mesh(new THREE.RingGeometry(this.radius - 0.35, this.radius, 96), new THREE.MeshBasicMaterial({ color: BRIGHTMAP.on ? (this.hostile ? new THREE.Color(1.1, 0.02, 0.05) : new THREE.Color(1.2, 0.35, 0.02)) : this.hostile ? new THREE.Color(4, 0.25, 0.3) : new THREE.Color(3, 0.8, 0.15), transparent: true, opacity: 0.9, blending: BRIGHTMAP.on ? THREE.NormalBlending : THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    this.ring.rotation.x = -Math.PI / 2; this.ring.position.set(target.x, target.y + 0.06, target.z); scene.add(this.ring);
    playAt('orbital', target, 1, 1, 200, { threat: this.hostile });
  }
  update(dt) {
    this.age += dt;
    const pulse = 0.5 + 0.5 * Math.sin(this.age * 25);
    this.marker.material.color.setRGB(1, 0.25, 0.05).multiplyScalar(BRIGHTMAP.on ? 1.2 : 2 + 5 * pulse);
    this.ring.material.opacity = (BRIGHTMAP.on ? 0.7 : 0.45) + (BRIGHTMAP.on ? 0.3 : 0.45) * pulse; this.ring.scale.setScalar(this.age < 0.4 ? this.age / 0.4 : 1);
    if (this.fired < this.lances && this.age >= this.next) { this.lance(); this.next = this.age + this.gap; }
    if (this.fired >= this.lances) { this.marker.visible = false; this.ring.visible = false; if (this.age > 1.8 + this.lances * this.gap + 0.6) { this.done = true; this.remove(); } }
  }
  remove() { scene.remove(this.marker, this.ring); this.ring.geometry.dispose(); }   // the ring's shape is its own; the material stays, or its shader would be built again at the next strike
  lance() {
    // Spread evenly over the disc (sunflower pattern + jitter) so nowhere inside the ring is safe.
    const k = this.fired + 0.5, a = k * 2.39996 + rand(-0.3, 0.3), d = this.radius * Math.sqrt(k / this.lances) * rand(0.85, 1);
    const p = V3(this.target.x + Math.cos(a) * d, 0, this.target.z + Math.sin(a) * d); const top = p.y = MAP_DEF.pierce && MAP.roofAt(p.x, p.z) < 40 ? MAP.roofAt(p.x, p.z) - 0.1 : 40;   // pierce: a map that is mostly roofed lets it through, as indoors on Spire
    const t = rayWorld(p, V3(0, -1, 0), 80);
    const ground = t === Infinity ? atFloor(p.x, 0, p.z) : p.clone().setY(top - t);
    const col = new THREE.Color(1, 0.55, 0.25);
    tracer(V3(ground.x, ground.y + 300, ground.z), ground, col, 0.7, 0.3);
    explosionFx(V3(ground.x, ground.y + 0.4, ground.z), col, 1.15);
    boomSound('lance', ground, 1, rand(0.88, 1.08));
    radialDamage(V3(ground.x, ground.y + 0.3, ground.z), this.blast, 320, this.caller, this.team, 'ORBITAL STRIKE', false);
    const cd = camera.position.distanceTo(ground); if (cd < 34) addTrauma(viewEnt() === player ? player : (viewEnt().specRig || player), 0.7 * (1 - cd / 34));
    this.fired++;
  }
}
function updateExplosives(dt) {
  for (const g of GRENADES) g.update(dt);
  for (const s of STRIKES) s.update(dt);
  for (let i = GRENADES.length - 1; i >= 0; i--) if (GRENADES[i].done) GRENADES.splice(i, 1);
  for (let i = STRIKES.length - 1; i >= 0; i--) if (STRIKES[i].done) STRIKES.splice(i, 1);
}
function clearExplosives() {
  for (const g of GRENADES) scene.remove(g.mesh);
  for (const s of STRIKES) s.remove();
  GRENADES.length = 0; STRIKES.length = 0; clearMarks(); clearBlasts();
}
