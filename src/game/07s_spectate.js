// =====================================================================  spectate (bot testing) mode
// Watch any bot play, through its own eyes or from behind it. You leave the match and a spare bot ("ACE") takes
// your slot, so it stays 6v6. Switch bots with ← → / Q E / left & right click, or the controller's bumpers / d-pad;
// T (or the top face button) swaps first and third person. The panel shows who you're watching, their skill
// level, K/D, and what their brain is doing right now.
const SPEC = { idx: 0, third: false, yaw: 0, pitch: 0, pos: V3(), init: false, last: null, bodyOn: false };
function specBots() {   // ACE (your slot) first, then the rest of Vanguard, then Syndicate
  return [...game.roster.filter(r => r.spare && !r.inactive), ...game.roster.filter(r => !r.player && !r.spare && !r.inactive)].map(r => r.ent);
}
function specTarget() {
  const b = specBots(); if (!b.length) return null;
  SPEC.idx = ((SPEC.idx % b.length) + b.length) % b.length; return b[SPEC.idx];
}
function specCycle(d) { SPEC.idx += d; SPEC.init = false; uiBlip?.('move'); }
function specToggleView() { SPEC.third = !SPEC.third; SPEC.init = false; uiBlip?.('select'); }

// The watched bot's gun in first person: the player's own viewmodel, puppeted from the bot each frame: weapon,
// aiming down sights, recoil and muzzle flash on its shots, sprint pose, turn sway, grenade throws, and the full
// reload animation (with sounds) when it reloads.
const SV = { sway: { x: 0, y: 0 }, vel: V3(), sprintA: 0, kick: 0, bloom: 0, swap: 0, melee: 0, throwA: 0, holdA: 0, proneA: 0, bob: 0, bobPos: false,
  ads: 0, prone: false, crouch: false, sprint: false, slide: false, onGround: true, gn: null, flashT: -1, cur: -1, weapon: null, ra: null,
  reloading: false, reloadStart: 0, reloadEnd: 0, mag: { mag: 0, reserve: 999 }, dead: false, nextFire: 0, bot: null, spin: 0, side: 0, lastFire: -9, quick: 1,
  chargeA() { return this.bot ? this.bot.chargeA() : 0; } };
SV.muzzlePos = out => Player.prototype.muzzlePos.call(SV, out);
function specVMOn() { const b = specTarget(); return !!b && !b.dead && !SPEC.third; }
function driveSpecVM(b, dt) {
  if (SV.bot !== b) { SV.bot = b; SV.lastFire = b.lastFire; SV.cur = -1; SV.wsrc = null; SV.ra = null; SV.reloading = false; SV.lastGren = b.grenades; SV.lastYaw = b.yaw; GSP.who = null; SV.useV = 0; SV.useA = SV.useG = b.using ? 1 : 0; SV.useOn = false; CH.shown = null; }
  SV.using = b.using; SV.quick = b.quick;
  // The gun it's really carrying, flashing in the bot's team colour.
  paintHands(b.team);
  if (SV.wsrc !== b.weapon) { const soft = !!SV.wsrc; SV.cur = 0; SV.wsrc = b.weapon; SV.weapon = Object.assign({}, b.weapon, { tracer: b.weapon.tracer || TEAM_COLOR[b.team] }); Player.prototype.onSwitch.call(SV, soft); }
  SV.adsMax = approach(SV.adsMax ?? 1, SV.swapId ? 0 : 1, dt / 0.15); SV.ads = Math.min(b.adsA || 0, SV.adsMax); SV.yaw = b.yaw; SV.vel.copy(b.vel); SV.onGround = b.onGround; SV.slide = gameTime < (b.slideUntil ?? -1); SV.crouch = b.stance === 'crouch'; SV.prone = b.stance === 'prone';
  // Bots' normal run is about player sprint speed, so only show the sprint pose when they're really flying and not fighting.
  SV.sprint = Math.hypot(b.vel.x, b.vel.z) > 6.8 && !b.target && SV.ads < 0.1 && !b.reloading;
  const dy = wrapAngle(b.yaw - SV.lastYaw); SV.lastYaw = b.yaw; SV.sway.x = clamp(SV.sway.x + dy * 5, -3, 3);
  if (b.lastFire !== SV.lastFire && b.lastFire > 0) { SV.lastFire = b.lastFire; SV.side = b.side; SV.kick = Math.min(SV.kick + b.weapon.punch, 2.4); if (!b.weapon.fists) SV.flashT = gameTime; } SV.hitT = b.hitT;
  if (b.grenades < SV.lastGren) SV.throwA = 1; SV.lastGren = b.grenades;
  SV.spin = b.spin; SV.nextFire = b.nextFire; if (!SV.ra) SV.mag = { mag: b.mag.mag, reserve: 999 };
  if (b.weapon.heat) SV.mag = b.mag;
  if (b.reloading && !SV.ra) { SV.mag = { mag: b.mag.mag, reserve: 999 }; SV.reloading = false; if (b.weapon.heat) SV.mag = b.mag; startPlayerReload(SV); }
  if (SV.ra) tickPlayerReload(SV, gameTime);
  if (SV.reloading && !SV.weapon.shells && gameTime >= SV.reloadEnd) SV.reloading = false;
  if (!b.reloading && SV.ra && SV.ra.kind === 'scatter' && SV.reloading) { SV.ra.n = SV.ra.loaded; }   // bot stopped loading early
  Player.prototype.updateViewModel.call(SV, dt);
}
// The watched bot as the HUD sees it (health, ammo, reload bar, crosshair).
const SPV = { b: null, boostUsed: false, gn: null, dmgInd: [],
  get health() { return this.b.health; }, get maxHealth() { return this.b.maxHealth; }, get weapon() { return this.b.weapon; }, get mag() { return this.b.mag; },
  get grenades() { return this.b.grenades; }, get spin() { return this.b.spin; }, heatA() { return this.b.heatA(); }, charging() { return this.b.charging(); }, chargeA() { return this.b.chargeA(); }, get reloading() { return this.b.reloading; }, reloadProgress() { return this.b.reloadProgress(); },
  get dead() { return this.b.dead; }, get pos() { return this.b.pos; }, get yaw() { return this.b.yaw; }, get ads() { return this.b.adsA || 0; },
  get sprint() { return SV.sprint; }, get cur() { return this.b.cur; }, spreadDeg() { return this.b.spreadDeg(); }, get hitT() { return this.b.hitT ?? -100; }, get hitKill() { return !!this.b.hitKill; }, get hitHead() { return !!this.b.hitHead; }, get team() { return this.b.team; }, get rosterIndex() { return this.b.rosterIndex; }, get clan() { return this.b.clan; } };
function specView() { const b = specTarget(); if (!b) return null; SPV.b = b; return SPV; }

// The team whose side the screen shows: yours, or the watched bot's in Spectate. Objective text, colours, scores,
// the minimap and the kill feed are all drawn from this team's point of view (friendly is cyan, enemy red).
function viewTeam() { return game.spectate ? (specTarget()?.team ?? 0) : player.team ?? 0; }
const viewClan = () => (SOLO ? viewEnt().clan : viewTeam());   // friend or foe on the screen
// Whoever the camera is: you, or the watched bot. Explosions shake this one's camera.
function viewEnt() { return game.spectate ? specTarget() || player : player; }
// The watched bot gets the same camera motion as you: walk bob, strafe lean, landing dip, sprint nods, slide tilt,
// and the shake from being shot or near an explosion (cameraRig in 05c_camera.js, fed from the bot's movement).
function specRig(b, dt) {
  let r = b.specRig;
  if (!r) r = b.specRig = { vel: b.vel, bob: 0, yaw: 0, cam: null, onGround: true, airVy: 0, vBefore: 0, roll: 0 };
  const T = gameTime, sp = Math.hypot(b.vel.x, b.vel.z), sliding = T < b.slideUntil;
  r.slide = sliding; r.prone = b.stance === 'prone' && !sliding; r.crouch = (b.stance === 'crouch' || sliding) && !r.prone;
  r.sprint = !!b.sprinting; r.ads = b.adsA || 0; r.yaw = b.yaw;
  if (b.onGround && !r.onGround) camLand(r, -r.airVy);   // just landed
  if (!b.onGround) r.airVy = Math.min(r.airVy, b.vel.y); else r.airVy = 0;
  r.onGround = b.onGround;
  if (b.onGround && !sliding) r.bob += dt * (r.prone ? (sp / 1.25) * 4.2 : r.crouch ? (sp / 2.6) * 6.5 : (sp / 5.2) * 9);
  camAccel(r, r.vBefore, dt); r.vBefore = sp;
  const c = camState(r); c.trauma = Math.max(c.trauma, Math.min(1, b.trauma || 0));   // shot: same flinch as its gun
  r.roll = damp(r.roll, sliding ? -0.06 : 0, 8, dt);
  const R = cameraRig(r, dt); R.roll += r.roll; return R;
}
function spectateCamera(dt) {
  const b = specTarget(); if (!b) return;
  if (SPEC.last !== b) { SPEC.last = b; SPEC.init = false; }
  // First person: hide the watched bot's own body (the camera is inside its head).
  for (const e of specBots()) if (e.model) e.model.group.visible = !e.dead && (e !== b || SPEC.third);
  const eye = V3(b.pos.x, b.pos.y + (b.eye || 1.6) - viewLift(b), b.pos.z);
  if (!SPEC.init) { SPEC.yaw = b.yaw; SPEC.pitch = b.pitch || 0; SPEC.pos.copy(eye); SPEC.init = true; }
  // Light smoothing so bot head snaps read as quick turns instead of jitter.
  SPEC.yaw += wrapAngle(b.yaw - SPEC.yaw) * Math.min(1, dt * 20);
  SPEC.pitch = lerp(SPEC.pitch, b.pitch || 0, Math.min(1, dt * 20));
  if (!b.dead) SPEC.pos.lerp(eye, Math.min(1, dt * 30));
  const dir = dirFrom(SPEC.yaw, SPEC.pitch);
  if (SPEC.third) {
    const back = V3(dir.x, 0, dir.z).normalize(), want = SPEC.pos.clone().addScaledVector(back, -3.4).add(V3(0.5 * back.z, 0.9, -0.5 * back.x));
    // Pull the camera in if a wall is between it and the bot.
    const cam = want.clone();
    for (let k = 1; k >= 0.2 && !lineClear(SPEC.pos, cam); k -= 0.2) cam.lerpVectors(SPEC.pos, want, k - 0.2);
    camera.position.copy(cam); camera.lookAt(SPEC.pos.clone().addScaledVector(dir, 10));
  } else {
    camera.position.copy(SPEC.pos); camera.lookAt(SPEC.pos.clone().add(dir));
  }
  if (!b.dead) {
    const R = specRig(b, dt), k = SPEC.third ? 0.4 : 1;   // third person: the shake, softer, no head bob
    if (!SPEC.third) { const rx = Math.cos(SPEC.yaw), rz = -Math.sin(SPEC.yaw); camera.position.x += rx * R.x; camera.position.y += R.y; camera.position.z += rz * R.x; }
    camera.rotateY(R.yaw * k); camera.rotateX(R.pitch * k); camera.rotateZ(R.roll * k);
  }
  // Same lens as playing: zooms in when the bot aims down sights (first person), wider sprinting.
  const fov = settings.fov || 100, hf = SPEC.third ? fov : lerp(fov + 8 * SV.sprintA, fov * (b.weapon.adsFov || 70) / 90, b.adsA || 0);
  camera.fov = vfov(hf); camera.updateProjectionMatrix();
  if (!b.dead && !SPEC.third) driveSpecVM(b, dt);
}

const SPEC_STATE = { plan: 'Following the plan', engage: 'Fighting', hunt: 'Hunting a lost contact', hold: 'Holding an angle', cover: 'Taking cover', roam: 'Roaming', obj: 'Playing the objective', perch: 'Taking high ground' };
function specHud() {
  const on = game.spectate && (game.state === 'play' || game.state === 'paused');
  if (document.body.classList.contains('spectating') !== on) document.body.classList.toggle('spectating', on);
  if (!on || game.state !== 'play') { hud.show('spec', false); return; }
  hud.show('spec', game.phase !== 'intro');
  const b = specTarget(); if (!b) return;
  const r = game.roster.find(q => q.ent === b), lvl = b.P ? `${b.P.S.label.toUpperCase()} · ${b.weapon.short} · RANK ${Math.round(b.P.rank * 100)}` : '';
  const team = SOLO ? '' : r.team === 0 ? ' · VANGUARD' : ' · SYNDICATE', col = r.team === 0 ? 'var(--cyan)' : 'var(--red)';
  let doing = b.dead ? 'Eliminated · respawning' : SPEC_STATE[b.state] || b.state;
  if (!b.dead && b.state === 'obj' && b.obj) doing = rules().doing(b, b.obj);
  if (!b.dead && b.state === 'hunt' && b.respondTo) doing = 'Checking a teammate\'s callout';
  if (!b.dead && b.errand && b.state === 'plan') doing = 'Fetching power';
  if (!b.dead && b.perch && b.state !== 'engage') doing = 'Taking high ground';
  if (!b.dead && b.reloading) doing += ' · reloading';
  if (!b.dead && b.plan && b.plan.text && b.state !== 'engage') doing += ` · plan: ${b.plan.text}`;
  const html = `<span style="color:${col}">${hud.esc(r.name)}</span> <small>${lvl}${team} · ${SPEC.idx + 1}/${specBots().length}</small>`;
  if (hud._specName !== html) { $('specname').innerHTML = html; hud._specName = html; }
  hud.set('specinfo', `K ${r.k}  ·  D ${r.d}${rules().cols.map(([n, f]) => `  ·  ${n.toLowerCase()} ${f(r)}`).join('')}  ·  ${doing}`);
  const pad = PAD.usingPad && PAD.active, touch = TOUCH.on && !pad;
  const hint = pad ? `${padGlyph(4)} ${padGlyph(5)} switch bot · ${padGlyph(3)} ${SPEC.third ? 'first' : 'third'} person · ${padGlyph(9)} pause`
    : touch ? 'Tap the right or left half to switch bot'
    : `<span class="kc">←</span> <span class="kc">→</span> or click to switch bot · <span class="kc">T</span> ${SPEC.third ? 'first' : 'third'} person · <span class="kc">P</span> pause`;
  if (hud._specHint !== hint) { $('spechint').innerHTML = hint; hud._specHint = hint; }
}

addEventListener('keydown', e => {
  if (!game.spectate || game.state !== 'play') return;
  if (e.code === 'ArrowRight' || e.code === 'KeyE') specCycle(1);
  else if (e.code === 'ArrowLeft' || e.code === 'KeyQ') specCycle(-1);
  else if (e.code === 'KeyT') specToggleView();
});
renderer.domElement.addEventListener('mousedown', e => {
  if (!game.spectate || game.state !== 'play') return;
  if (e.button === 0) specCycle(1); else if (e.button === 2) specCycle(-1);
});
renderer.domElement.addEventListener('contextmenu', e => { if (game.spectate) e.preventDefault(); });
$('spectate').addEventListener('click', () => {
  const w = spectatePick(); game.spectate = true; game.roam = false; SPEC.idx = 0; SPEC.init = false; if (w.map !== MAP_ID) switchMap(w.map);
  if (!game.roster.length) game.setup(); else game.reset();
  enterPlay();
});
// Roam: the map picked on that page to yourself, no bots, no clock (Eliot, 2026-12-30).
$('roam').addEventListener('click', () => {
  const w = spectatePick(); game.spectate = false; game.roam = true; if (w.map !== MAP_ID) switchMap(w.map);
  if (!game.roster.length) game.setup(); else game.reset();
  enterPlay();
});
