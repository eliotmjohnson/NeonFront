// =====================================================================  touch (phones and tablets)
// Two thumbs, like a phone CoD. Left half: a stick appears wherever the thumb lands (push well past its edge to sprint).
// Right side: drag anywhere to look. Every button there, FIRE included, also turns you while you drag on it, so one thumb
// can fire and track while the other strafes. AIM raises the sights and
// fires once they're up, for as long as it's held (snipers: hold to aim, let go to shoot). With that setting off, a tap stays in the sights and a hold only aims.
// Each finger is followed by its own id, and every event is checked against the fingers really on the glass, so none can
// stick or take over another's job. The game's own keys do the rest (cook, prone, slide, boost work unchanged).
const TOUCH = { on: PHONE, fingers: new Map(), lx: 0, ly: 0, dx: 0, dy: 0, sprint: false, aimLatch: false, adsT: -9, looked: -9, insets: { l: 0, r: 0, t: 0, b: 0 }, btns: [], mode: '', w: 1, h: 1, turnTip: false, shot: 0 };
const STICK_R = 54, STICK_DEAD = 0.13, STICK_SPRINT = 1.3, TOUCH_LOOK = 0.0052, AIM_TAP = 0.24;
// Where the buttons sit: distance from the right (or left) and bottom edges, inside the notch and home-bar margins. r: size.
const TC_ICON = {
  fire: '<circle cx="12" cy="12" r="3.2" fill="currentColor"/><path d="M12 2v5M12 17v5M2 12h5M17 12h5"/>',
  aim: '<circle cx="12" cy="12" r="7.5"/><path d="M12 2v7M12 15v7M2 12h7M15 12h7"/>',
  jump: '<path d="M5 13l7-7 7 7M5 19l7-7 7 7"/>', crouch: '<path d="M5 6l7 7 7-7M5 18h14"/>',
  frag: '<circle cx="11" cy="14" r="6.5"/><path d="M11 7V4h5l3 3"/>', melee: '<path d="M4 20l5-5M8 13l3 3M10.500 14.500L20 5l-1-1-10 8z"/>',
  reload: '<path d="M20 12a8 8 0 1 1-2.500-5.800"/><path d="M20.500 2.500v5h-5"/>', streak: '<path d="M12 3l2.600 6 6.400.500-4.900 4.200 1.500 6.300-5.600-3.400L6.400 20l1.500-6.300L3 9.500 9.400 9z"/>', use: '<rect x="4" y="6.500" width="16" height="11" rx="1.500"/><circle cx="12" cy="12" r="2.800"/><path d="M7 6.500V4M17 6.500V4M7 20v-2.500M17 20v-2.500"/>', swap: '<path d="M4 8h14l-4-4M20 16H6l4 4"/>', pause: '<path d="M8 5v14M16 5v14"/>',
};
const TC_DEF = [
  // Well out of the corner, where the thumb rests; crouch / slide right above Fire, jump up and to the right of it (Eliot, 2026-12-26).
  { id: 'fire', right: 126, bottom: 120, r: 40 }, { id: 'aim', right: 220, bottom: 120, r: 31 },
  { id: 'crouch', right: 72, bottom: 202, r: 26 }, { id: 'jump', right: 40, bottom: 250, r: 26 },
  { id: 'frag', right: 142, bottom: 212, r: 22 }, { id: 'reload', right: 216, bottom: 196, r: 26 },
  { id: 'melee', right: 72, bottom: 58, r: 21 },
  { id: 'streak', right: 108, bottom: 270, r: 24 },
];
const tcLayer = $('touch'), tcStick = $('tcstick'), tcKnob = $('tcknob');
for (const id of ['fire', 'aim', 'jump', 'crouch', 'frag', 'reload', 'melee', 'streak', 'swap', 'pause']) {
  const e = document.createElement('i'); e.className = 'tcb'; e.id = 'tc-' + id; e.innerHTML = `<svg id="tc-${id}-i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${TC_ICON[id]}</svg>`; tcLayer.append(e);
}
const tcPill = document.createElement('i'); tcPill.id = 'tcpill'; tcLayer.append(tcPill);

function touchLayout() {
  const cs = getComputedStyle(tcLayer), px = v => parseFloat(v) || 0, I = TOUCH.insets, w = TOUCH.w = innerWidth, h = TOUCH.h = innerHeight;
  I.l = px(cs.paddingLeft); I.r = px(cs.paddingRight); I.t = px(cs.paddingTop); I.b = px(cs.paddingBottom);
  const low = Math.min(I.b, 12), edge = Math.min(I.r, 34);   // the home bar only needs a sliver
  // As big as you asked for, unless that would reach the ammo in the middle or the pause button at the top.
  const k = Math.min(settings.touchSize, (w / 2 - 114 - edge) / 174, (h - low - 66) / 296);
  TOUCH.btns = TC_DEF.map(b => ({ id: b.id, x: w - edge - b.right * k, y: h - low - b.bottom * k, r: b.r * k }));
  TOUCH.btns.push({ id: 'swap', x: w / 2 + 86, y: h - low - 28, r: 23 }, { id: 'pause', x: w - Math.max(I.r, 8) - 20, y: Math.max(I.t, 6) + 20, r: 19 });
  for (const b of TOUCH.btns) { const s = $('tc-' + b.id).style; s.left = `${b.x - b.r}px`; s.top = `${b.y - b.r}px`; s.width = s.height = `${b.r * 2}px`; }
  tcLayer.style.setProperty('--seen', settings.touchSeen);
  TOUCH.home = { x: I.l + 104 * k, y: h - low - 100 * k };
  if (![...TOUCH.fingers.values()].some(f => f.job === 'move')) placeStick(TOUCH.home.x, TOUCH.home.y, 0, 0);
}
function placeStick(x, y, kx, ky) { tcStick.style.transform = `translate(${x}px,${y}px)`; tcKnob.style.transform = `translate(${kx}px,${ky}px)`; }
const tcShown = id => (id === 'frag' || id === 'swap' ? !rules().fixed : id !== 'streak' || game.rewards.length > 0);
// The button under a finger: the nearest one it's inside of, with a little forgiveness round small ones.
function tcButton(x, y) {
  let best = null, bd = 1;
  for (const b of TOUCH.btns) { if (!tcShown(b.id)) continue; const d = Math.hypot(x - b.x, y - b.y) / (b.r + 7); if (d < bd) { bd = d; best = b.id; } }
  return best;
}
const tcVK = { jump: 'Space', crouch: 'KeyC', frag: 'KeyG', melee: 'KeyV' };
function tcPress(code) { input.pressed.add(code); input.down.add(code); }
function tcAim(on) { if (on && !input.ads) TOUCH.adsT = gameTime; input.ads = on; }
const tcHolding = job => [...TOUCH.fingers.values()].some(f => f.job === job);

const sniping = () => player.weapon.cat === 'sniper';
const aimFiring = () => [...TOUCH.fingers.values()].some(f => f.aimFire && f.fired);
// Aim + fire on one button: the trigger waits for the sights (or a moment at most, e.g. in a slide), so the first shot goes where you look.
function aimFireTick() {
  if (TOUCH.shot && !--TOUCH.shot) { input.fire = tcHolding('fire'); tcAim(tcHolding('aim')); }
  for (const f of TOUCH.fingers.values()) if (f.aimFire && !sniping()) {
    if (!f.fired && !player.ra && !player.reloading && (player.weapon.fists || player.ads > 0.85 || gameTime - f.t > 0.45)) { f.fired = true; input.fire = true; input.pressed.add('Fire'); }   // never cuts a reload short
    else if (f.fired && player.weapon.mode === 'semi') input.pressed.add('Fire');   // a new trigger pull each frame: the gun's own fire rate sets the pace
  }
}
function touchDown(t) {
  const x = t.clientX, y = t.clientY, f = { x, y, x0: x, y0: y, t: gameTime, job: 'none', moved: 0 };
  TOUCH.fingers.set(t.identifier, f);
  if (game.phase === 'intro') { input.pressed.add('Space'); return; }
  if (input.down.has('Tab')) { input.down.delete('Tab'); return; }   // the scoreboard is open: any touch closes it
  const b = tcButton(x, y);
  if (b === 'pause') { touchRelease(); pause(); return; }
  if (y < TOUCH.insets.t + 62 && Math.abs(x - TOUCH.w / 2) < 95) { input.down.add('Tab'); return; }
  const pill = y > TOUCH.h - 78 && (game.spectate ? x > TOUCH.w - TOUCH.insets.r - 190 : Math.abs(x - TOUCH.w / 2) < 110);   // Change view sits at the bottom right, Loadout in the middle
  if (game.spectate) { if (pill) specToggleView(); else specCycle(x > TOUCH.w / 2 ? 1 : -1); return; }
  if (player.dead) { if (pill && !rules().fixed) { touchRelease(); openLoadout(); } return; }
  if (b === 'swap') { input.pressed.add('Swap'); return; }
  if (y > TOUCH.h - 62 && Math.abs(x - TOUCH.w / 2) < 58) { input.pressed.add('KeyR'); return; }   // tapping the ammo reloads too
  if (!b && x < TOUCH.w * 0.45) {
    if (tcHolding('move')) return;   // a second finger on the left does nothing
    f.job = 'move'; f.bx = x; f.by = y; placeStick(x, y, 0, 0); return;
  }
  f.job = b || 'look';
  if (b === 'fire') { input.fire = true; input.pressed.add('Fire'); if (settings.touchAutoAds) tcAim(true); }
  else if (b === 'aim' && settings.touchAimFire) { f.aimFire = true; TOUCH.aimLatch = false; TOUCH.shot = 0; tcAim(true); }
  else if (b === 'aim') { f.was = TOUCH.aimLatch; TOUCH.aimLatch = false; tcAim(!f.was); }
  else if (b === 'reload' && player.canUse) { f.use = true; tcPress('KeyE'); }   // beside something to plant, defuse ...: the same button, held
  else if (b === 'reload') input.pressed.add('KeyR');
  else if (tcVK[b]) tcPress(tcVK[b]);
}
function touchMove(t) {
  const f = TOUCH.fingers.get(t.identifier); if (!f || f.job === 'none') return;
  const x = t.clientX, y = t.clientY, dx = x - f.x, dy = y - f.y; f.x = x; f.y = y; f.moved = Math.max(f.moved, Math.hypot(x - f.x0, y - f.y0));
  if (f.job !== 'move') { TOUCH.dx += dx; TOUCH.dy += dy; if (dx || dy) TOUCH.looked = gameTime; return; }
  let ox = x - f.bx, oy = y - f.by, d = Math.hypot(ox, oy); const far = STICK_R * 1.75;
  if (d > far) { const k = 1 - far / d; f.bx += ox * k; f.by += oy * k; ox = x - f.bx; oy = y - f.by; d = far; }   // the stick follows, so turning round is never a long way back
  const m = Math.min(1, d / STICK_R), k = d > 0 && m > STICK_DEAD ? (m - STICK_DEAD) / (1 - STICK_DEAD) / d : 0;
  TOUCH.lx = ox * k; TOUCH.ly = oy * k;
  if (d > STICK_R * STICK_SPRINT && -oy > Math.abs(ox) * 1.15) TOUCH.sprint = true; else if (TOUCH.ly > -0.35) TOUCH.sprint = false;
  const kk = d > STICK_R ? STICK_R / d : 1; placeStick(f.bx, f.by, ox * kk, oy * kk);
}
function touchUp(id, cancelled) {
  const f = TOUCH.fingers.get(id); if (!f) return; TOUCH.fingers.delete(id);
  if (f.job === 'move') { TOUCH.lx = TOUCH.ly = 0; TOUCH.sprint = false; placeStick(TOUCH.home.x, TOUCH.home.y, 0, 0); }
  else if (f.job === 'fire') { if (!tcHolding('fire')) { input.fire = aimFiring(); if (settings.touchAutoAds && !TOUCH.aimLatch && !tcHolding('aim')) tcAim(false); } }
  else if (f.job === 'aim' && f.aimFire) {
    if (!cancelled && sniping() && player.ads > 0.85 && !player.dead && !player.ra) { input.fire = true; input.pressed.add('Fire'); TOUCH.shot = 2; return; }   // the shot leaves first, then the scope comes down
    if (!tcHolding('fire')) input.fire = false;
    tcAim(!!settings.touchAutoAds && tcHolding('fire'));
  }
  else if (f.job === 'aim') {
    TOUCH.aimLatch = !cancelled && !f.was && gameTime - f.t < AIM_TAP;   // a quick tap stays in; a hold, or a tap while in, comes out
    if (!TOUCH.aimLatch && !(settings.touchAutoAds && tcHolding('fire'))) tcAim(false);
  }
  // A killstreak is precious: only a clean tap calls it, never a finger that was turning the camera.
  else if (f.job === 'streak') { if (!cancelled && f.moved < 14 && gameTime - f.t < 0.6) input.pressed.add('KeyF'); }
  else if (f.use) input.down.delete('KeyE');
  else if (tcVK[f.job] && !tcHolding(f.job)) input.down.delete(tcVK[f.job]);
}
function touchRelease() {
  for (const id of [...TOUCH.fingers.keys()]) touchUp(id, true);
  if (TOUCH.on) input.fire = input.ads = false;
  TOUCH.shot = 0; TOUCH.aimLatch = TOUCH.sprint = false; TOUCH.lx = TOUCH.ly = TOUCH.dx = TOUCH.dy = 0; for (const c of ['PadSprint', 'PadSteady', 'Tab']) input.down.delete(c);
}
{
  const live = () => game.state === 'play' && !game.over;
  const sync = e => { const on = new Set([...e.touches].map(t => t.identifier)); for (const id of [...TOUCH.fingers.keys()]) if (!on.has(id)) touchUp(id, true); };
  const on = (type, fn) => tcLayer.addEventListener(type, e => { e.preventDefault(); if (!live()) { touchRelease(); return; } fn(e); }, { passive: false });
  on('touchstart', e => { useTouch(true); sync(e); if (audio.ctx?.state === 'suspended' || audio.ctx?.state === 'interrupted') audio.ctx.resume?.().catch(() => {}); for (const t of e.changedTouches) touchDown(t); });
  on('touchmove', e => { for (const t of e.changedTouches) touchMove(t); });
  on('touchend', e => { for (const t of e.changedTouches) touchUp(t.identifier); sync(e); });
  on('touchcancel', e => { for (const t of e.changedTouches) touchUp(t.identifier, true); sync(e); });
}
// Whichever you used last decides which controls and hints show: fingers, a mouse, or a controller.
function useTouch(on) { if (on) PAD.usingPad = false; else if (TOUCH.on) touchRelease(); TOUCH.on = on; }
addEventListener('pointerdown', e => { if (e.pointerType === 'touch') useTouch(true); else if (e.pointerType === 'mouse') useTouch(false); }, true);
addEventListener('pointermove', e => { if (e.pointerType === 'mouse' && TOUCH.on && Math.abs(e.movementX) + Math.abs(e.movementY) > 2) useTouch(false); });
addEventListener('blur', () => touchRelease());
for (const t of ['gesturestart', 'dblclick']) document.addEventListener(t, e => e.preventDefault(), { passive: false });   // no pinch or double-tap zoom

// Once per frame, before the controller is read.
function touchTick() {
  if (TOUCH.on && PAD.usingPad && PAD.active) useTouch(false);
  const play = TOUCH.on && game.state === 'play' && !game.over, mode = !play ? '' : game.phase === 'intro' ? 'intro' : game.spectate ? 'spec' : player.dead ? 'dead' : 'live';
  if (document.body.classList.contains('touch') !== TOUCH.on) { document.body.classList.toggle('touch', TOUCH.on); touchLayout(); }
  if (mode !== TOUCH.mode) {
    if (mode !== 'live') touchRelease();
    TOUCH.mode = mode; tcLayer.className = mode ? 'm-' + mode : 'hidden'; tcPill.textContent = mode === 'dead' ? 'Loadout' : 'Change view'; tcPill.style.visibility = mode === 'dead' && rules().fixed ? 'hidden' : '';
    if (mode) touchLayout(); keepAwake(!!mode);
    if (mode && mode !== 'intro' && TOUCH.h > TOUCH.w && !TOUCH.turnTip) { TOUCH.turnTip = true; hud.toast('Turn your phone sideways'); }
  }
  if (!mode) return;
  if (mode === 'live') aimFireTick();
  if (TOUCH.sprint && !input.ads) input.down.add('PadSprint'); else input.down.delete('PadSprint');
  // In a scope, keep the left thumb down but still to hold your breath.
  if (mode === 'live' && scopeOn(player) && tcHolding('move') && !TOUCH.lx && !TOUCH.ly) input.down.add('PadSteady'); else input.down.delete('PadSteady');
  tcLayer.classList.toggle('busy', input.fire || input.ads);
  for (const b of TOUCH.btns) $('tc-' + b.id).classList.toggle('on', b.id === 'aim' ? input.ads : tcHolding(b.id));
  tcStick.classList.toggle('on', tcHolding('move')); tcStick.classList.toggle('run', TOUCH.sprint);
  $('tc-streak').classList.toggle('hidden', !tcShown('streak')); $('tc-swap').classList.toggle('hidden', !tcShown('swap')); $('tc-frag').classList.toggle('none', !player.grenades);
  if (mode === 'live') {
    const use = !!player.canUse, e = $('tc-reload'); e.style.visibility = (player.weapon.heat || player.weapon.fists) && !use ? 'hidden' : '';   // the Ember and the fists have no reload
    if (TOUCH.use !== use) { TOUCH.use = use; e.classList.toggle('use', use); $('tc-reload-i').innerHTML = TC_ICON[use ? 'use' : 'reload']; }
  }
  if (mode === 'live') $('tc-reload').classList.toggle('low', !player.weapon.heat && !player.weapon.fists && !player.reloading && player.mag.mag <= Math.max(1, player.weapon.mag / 4));
}
// Looking: a drag turns you by the same angle for the same distance, always (no speed-up), slower in the sights, plus the controller's aim assist.
function applyTouchLook(p, dt) {
  if (!TOUCH.on) return;
  const aa = settings.aimAssist && !p.dead ? aimAssistFor(p) : null, slow = aa ? lerp(1, p.ads > 0.5 ? 0.5 : 0.68, aa.strength) : 1;
  const k = TOUCH_LOOK * settings.touchSens * lerp(1, settings.touchAdsSens, p.ads) * zoomSlow(p) * slow, dx = TOUCH.dx, dy = TOUCH.dy; TOUCH.dx = TOUCH.dy = 0;
  p.yaw -= dx * k; p.pitch = clamp(p.pitch - dy * k * (settings.invert ? -1 : 1), -1.5, 1.5);
  p.sway.x = clamp(p.sway.x + dx * 0.004, -3, 3); p.sway.y = clamp(p.sway.y + dy * 0.004, -3, 3);
  if (aa) assistPull(p, aa, Math.hypot(TOUCH.lx, TOUCH.ly) > 0.2 || gameTime - TOUCH.looked < 0.12, TOUCH.adsT, dt);
}
// Keep the screen on during a match: thumbs resting on the glass don't always count as using the phone.
let wake = null, wakeWant = false;
async function keepAwake(on) {
  wakeWant = on;
  try { if (on && !wake) { const w = await navigator.wakeLock?.request('screen'); if (w) { if (!wakeWant) w.release(); else { wake = w; w.addEventListener('release', () => { if (wake === w) wake = null; }); } } } else if (!on && wake) { const w = wake; wake = null; await w.release(); } } catch (e) { /* not supported or not allowed */ }
}
addEventListener('resize', () => touchLayout());
// Turning the phone: iOS can report the old size for a moment, above all when opened from the Home Screen, which would leave a strip uncovered. Look again until it settles.
addEventListener('orientationchange', () => { for (const ms of [100, 350, 800]) setTimeout(() => { resize(); touchLayout(); }, ms); });
const TOUCH_HELP = [['Left thumb', 'Move. The stick appears where you touch. Push far forward to sprint'], ['Right thumb', 'Drag anywhere to look, even on the buttons'],
  ['Fire', 'Hold to shoot, and drag the same thumb to track your target'], ['Aim', 'Hold to aim and keep shooting, and drag to track. With a sniper, hold to aim and let go to shoot. Settings can turn the shooting off'],
  ['Jump', 'Tap. Tap again in the air to boost'], ['Crouch', 'Tap to crouch, tap in a sprint to slide, hold to go prone'], ['Reload', 'The round arrow above Aim. It turns yellow when you are running low'], ['Arrows', 'Beside your ammo: switch guns'],
  ['Frag', 'Hold to cook, let go to throw'], ['Star', 'Shows up when a killstreak is ready'], ['Score', 'Tap it for the scoreboard'], ['Sniper scope', 'Keep your left thumb down and still to hold your breath']];
const touchHelp = () => TOUCH_HELP.map(([k, v]) => `<b>${k}</b><span>${v}</span>`).join('');
