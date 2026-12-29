// Touch controls, without a browser: runs src/player/05t_touch.js and the real padMove / assistPull with real multi-finger event
// sequences on a phone-sized screen (844x390). Usage: node tests/menus/touch.mjs   (what it can't show: looks, feel, frame rate)
import fs from 'node:fs'; import path from 'node:path'; import vm from 'node:vm'; import { fileURLToPath } from 'node:url';
const SRC = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'src'), read = f => fs.readFileSync(fs.readdirSync(SRC, { withFileTypes: true }).filter(d => d.isDirectory()).map(d => path.join(SRC, d.name, f)).find(p => fs.existsSync(p)) || path.join(SRC, f), 'utf8');
const pad = read('05g_pad.js'), cut = (a, b) => { const i = pad.indexOf(a), j = pad.indexOf(b, i); if (i < 0 || j < 0) throw new Error('moved: ' + a); return pad.slice(i, j); };
const el = () => { const c = new Set(), L = {}; return { L, id: '', innerHTML: '', textContent: '', className: '', style: { setProperty() {} }, append(e) { if (e.id) els[e.id] = e; }, addEventListener: (t, f) => { L[t] = f; }, classList: { toggle: (k, v = !c.has(k)) => (v ? c.add(k) : c.delete(k)), contains: k => c.has(k), add: k => c.add(k), remove: k => c.delete(k) } }; };
const els = {}, $ = id => (els[id] ||= el()), body = el(), W = 844, H = 390;
const ctx = { console, Math, Map, Set, parseFloat, setTimeout, $, innerWidth: W, innerHeight: H, PHONE: true, navigator: {}, getComputedStyle: () => ({ paddingLeft: '47px', paddingRight: '47px', paddingTop: '0px', paddingBottom: '21px' }),
  document: { body, createElement: () => el(), addEventListener() {} }, addEventListener() {}, audio: {}, hud: { toast() {} }, calls: [], fixed: false, rules: () => ({ fixed: ctx.fixed, solo: ctx.fixed }), assist: null, scope: false,
  settings: { touchSens: 1, touchAdsSens: 0.7, touchAutoAds: false, touchAimFire: false, touchSize: 1, touchSeen: 0.5, aimAssist: true, invert: false },
  PAD: { usingPad: false, active: false, lx: 0, ly: 0 }, input: { down: new Set(), pressed: new Set(), fire: false, ads: false }, game: { state: 'play', over: false, phase: 'live', spectate: false, rewards: [] },
  player: { dead: false, ads: 0, yaw: 0, pitch: 0, grenades: 2, mag: { mag: 30 }, weapon: { cat: 'ar', mag: 32 }, sway: { x: 0, y: 0 } }, clamp: (v, a, b) => Math.min(b, Math.max(a, v)), lerp: (a, b, t) => a + (b - a) * t };
vm.createContext(ctx);
vm.runInContext(`let gameTime = 10; const zoomSlow = () => 1, aimAssistFor = () => assist, scopeOn = () => scope, pause = () => { calls.push('pause'); game.state = 'paused'; }, openLoadout = () => calls.push('loadout'), specCycle = d => calls.push('spec' + d), specToggleView = () => calls.push('view');
${cut('function assistPull', '// Movement from the left stick')}\n${cut('function padMove', '// Mouse or keyboard use')}\n${read('05t_touch.js')}
globalThis.T = { TOUCH, tick: touchTick, look: applyTouchLook, move: () => padMove(input.down), wait: s => { gameTime += s; }, release: touchRelease, layout: touchLayout };`, ctx);
const { T, input, player, game, settings } = ctx, layer = els.touch, glass = new Map(); let bad = 0;
const ok = (c, what, got = '') => { console.log((c ? 'PASS ' : 'FAIL ') + what + (c ? '' : '  got ' + JSON.stringify(got))); if (!c) bad++; };
const send = (type, ids) => layer.L[type]({ preventDefault() {}, touches: [...glass.values()], changedTouches: ids });
const down = (id, x, y) => { const t = { identifier: id, clientX: x, clientY: y }; glass.set(id, t); send('touchstart', [t]); T.tick(); };
const move = (id, x, y) => { const t = { identifier: id, clientX: x, clientY: y }; glass.set(id, t); send('touchmove', [t]); T.tick(); };
const up = (id, type = 'touchend') => { const t = glass.get(id); glass.delete(id); send(type, [t]); T.tick(); };
const at = id => { const b = T.TOUCH.btns.find(b => b.id === id); return [b.x, b.y]; };
const frame = () => { T.look(player, 1 / 60); input.pressed.clear(); };
const reset = () => { glass.clear(); T.release(); input.down.clear(); input.pressed.clear(); player.yaw = player.pitch = 0; T.wait(1); };
T.tick();

// ---- layout
const B = T.TOUCH.btns;
ok(B.every(b => b.x - b.r >= 0 && b.x + b.r <= W && b.y - b.r >= 0 && b.y + b.r <= H), 'every button is on the screen');
for (const [w, h] of [[844, 390], [667, 375], [932, 430], [568, 320], [1180, 820]]) for (const size of [0.8, 1, 1.3]) {
  ctx.innerWidth = w; ctx.innerHeight = h; settings.touchSize = size; T.layout(); const Q = T.TOUCH.btns, hit = [];
  for (let i = 0; i < Q.length; i++) for (let j = i + 1; j < Q.length; j++) if (Math.hypot(Q[i].x - Q[j].x, Q[i].y - Q[j].y) < Q[i].r + Q[j].r) hit.push(Q[i].id + '/' + Q[j].id);
  const cross = Q.filter(b => Math.hypot(b.x - w / 2, b.y - h / 2) < b.r + 40).map(b => b.id), off = Q.filter(b => b.x + b.r > w || b.y + b.r > h || b.y - b.r < 0).map(b => b.id);
  ok(!hit.length && !cross.length && !off.length, `${w}x${h} at ${size * 100}%: no buttons overlap, cover the crosshair or run off`, { hit, cross, off });
}
ctx.innerWidth = W; ctx.innerHeight = H; settings.touchSize = 1; T.layout();

// ---- the thing it's for: strafe + aim + fire + turn, all at once
down(1, 150, 280); move(1, 204, 280); ok(T.move()[1] > 0.95 && Math.abs(T.move()[0]) < 0.05, 'left thumb strafes right', T.move());
down(2, ...at('aim')); up(2); ok(input.ads, 'a tap on Aim stays in the sights');
down(3, ...at('fire')); ok(input.fire && input.ads && input.pressed.has('Fire'), 'Fire while aiming'); frame();
let y0 = player.yaw; { const [x, y] = at('fire'); for (let i = 1; i <= 10; i++) { move(3, x - i * 8, y - i * 2); move(1, 204 - i * 10, 280); frame(); } }
ok(player.yaw - y0 > 0.3 && player.pitch > 0.05, 'the firing thumb turns the camera too', [player.yaw, player.pitch]);
ok(T.move()[1] < -0.6 && input.fire && input.ads, 'and the strafe reversed meanwhile, still firing and aiming', { m: T.move(), f: input.fire, a: input.ads });
down(4, ...at('jump')); ok(input.pressed.has('Space') && input.fire && T.move()[1] < -0.6, 'jumping with a third finger drops nothing'); up(4); ok(!input.down.has('Space') && input.fire, 'letting go of Jump keeps firing');
up(3); ok(!input.fire && input.ads && T.move()[1] < -0.6, 'letting go of Fire keeps aiming and strafing'); up(1); ok(!T.move()[0] && !T.move()[1] && input.ads, 'letting go of the stick stops you');
down(2, ...at('aim')); up(2); ok(!input.ads, 'a second tap on Aim leaves the sights'); reset();
down(1, ...at('aim')); T.wait(0.5); ok(input.ads, 'holding Aim aims'); up(1); ok(!input.ads, 'and letting go stops'); reset();

// ---- fingers never stick or swap
down(1, 150, 280); move(1, 150, 230); down(2, ...at('fire')); glass.delete(2); move(1, 150, 229); down(3, 600, 120); ok(!input.fire && T.move()[0] > 0.8, 'a finger whose lift was never reported lets go of Fire'); reset();
down(1, 150, 280); move(1, 200, 280); down(2, 100, 150); move(2, 300, 150); ok(T.move()[1] > 0.8, 'a second finger on the left leaves the stick alone'); up(2); ok(T.move()[1] > 0.8, 'also when it lifts'); reset();
down(1, 150, 280); move(1, 500, 280); const far = player.yaw; frame(); ok(player.yaw === far, 'the stick thumb never turns the camera, even past the middle'); reset();
down(1, 500, 200); move(1, 100, 200); ok(!T.move()[0] && !T.move()[1], 'a look thumb never moves you, even on the left half'); reset();
down(1, ...at('fire')); down(2, ...at('aim')); up(2); up(1, 'touchcancel'); T.release(); ok(!input.fire && !input.ads && !T.TOUCH.fingers.size, 'an interruption lets go of everything'); reset();

// ---- sprint, scope, other buttons
down(1, 150, 280); move(1, 150, 240); ok(!input.down.has('PadSprint'), 'a normal push walks'); move(1, 150, 195); ok(input.down.has('PadSprint'), 'a long push forward sprints'); move(1, 170, 235); ok(input.down.has('PadSprint'), 'and keeps sprinting when the thumb eases off');
down(2, ...at('aim')); ok(!input.down.has('PadSprint'), 'aiming stops the sprint'); up(2); reset();
down(1, 150, 280); move(1, 240, 280); ok(!input.down.has('PadSprint'), 'a long push sideways never sprints'); reset();
ctx.scope = true; down(1, 150, 280); ok(input.down.has('PadSteady'), 'scoped: a still left thumb holds your breath'); move(1, 190, 280); ok(!input.down.has('PadSteady'), 'moving lets it go'); ctx.scope = false; reset();
down(1, ...at('frag')); ok(input.down.has('KeyG'), 'Frag cooks while held'); up(1); ok(!input.down.has('KeyG'), 'and is thrown on release'); reset();
down(1, ...at('crouch')); T.wait(1); ok(input.down.has('KeyC'), 'Crouch can be held for prone'); reset();
down(1, ...at('reload')); ok(input.pressed.has('KeyR'), 'the Reload button reloads'); { const y = player.yaw; move(1, at('reload')[0] - 40, at('reload')[1]); frame(); ok(player.yaw > y, 'and still turns the camera while dragged'); } reset();
player.mag.mag = 5; T.tick(); ok(els['tc-reload'].classList.contains('low'), 'it lights up when low'); player.mag.mag = 30; T.tick(); ok(!els['tc-reload'].classList.contains('low'), 'and goes quiet again');
player.weapon.fists = true; player.mag.mag = 1; T.tick(); ok(!els['tc-reload'].classList.contains('low') && els['tc-reload'].style.visibility === 'hidden', 'on fists there is no Reload button'); player.weapon.fists = false; player.mag.mag = 30; T.tick();
down(1, W / 2, H - 25); ok(input.pressed.has('KeyR'), 'tapping the ammo reloads'); reset(); down(1, ...at('swap')); ok(input.pressed.has('Swap'), 'the arrows swap guns'); reset();
down(1, ...at('streak')); up(1); ok(!input.pressed.has('KeyF'), 'no killstreak button without a killstreak'); reset(); game.rewards = ['orbital'];
{ const [x, y] = at('streak'); down(1, x, y); move(1, x - 60, y); up(1); ok(!input.pressed.has('KeyF'), 'turning the camera across the star never calls a killstreak'); reset(); down(1, x, y); up(1); ok(input.pressed.has('KeyF'), 'a clean tap does'); } reset(); game.rewards = [];
down(1, W / 2, 20); ok(input.down.has('Tab'), 'tapping the score opens the scoreboard'); up(1); down(1, 600, 150); ok(!input.down.has('Tab'), 'any touch closes it'); up(1); reset();
settings.touchAutoAds = true; down(1, ...at('fire')); ok(input.ads && input.fire, '"Fire also aims" brings the sights up'); up(1); ok(!input.ads && !input.fire, 'and lowers them'); settings.touchAutoAds = false; reset();

// ---- Aim also fires (the default)
settings.touchAimFire = true; down(1, 150, 280); move(1, 204, 280); down(2, ...at('aim')); ok(input.ads && !input.fire, 'Aim + fire: the sights come up first'); player.ads = 1; T.tick(); ok(input.fire && input.pressed.has('Fire') && T.move()[1] > 0.9, 'then it fires, still strafing'); frame();
{ const [x, y] = at('aim'), y0 = player.yaw; for (let i = 1; i < 8; i++) { move(2, x - i * 9, y); frame(); } ok(player.yaw > y0 + 0.1 && input.fire, 'dragging the same thumb tracks while firing'); } up(2); ok(!input.fire && !input.ads && T.move()[1] > 0.9, 'letting go stops both, not the strafe'); player.ads = 0; reset();
down(1, ...at('aim')); T.wait(0.5); T.tick(); ok(input.fire, 'fires after a moment even if the sights cannot come up'); down(2, ...at('fire')); up(1); ok(input.fire && !input.ads, 'the Fire button keeps firing when Aim lets go'); up(2); ok(!input.fire, 'and stops on its own'); reset();
player.weapon.cat = 'sniper'; down(1, ...at('aim')); player.ads = 1; T.wait(1); T.tick(); ok(input.ads && !input.fire, 'sniper: holding only aims'); { const t = glass.get(1); glass.delete(1); send('touchend', [t]); T.tick(); } ok(input.fire && input.ads && input.pressed.has('Fire'), 'letting go shoots while still scoped'); frame(); T.tick(); ok(!input.fire && !input.ads, 'then the scope comes down');
down(1, ...at('aim')); player.ads = 1; up(1, 'touchcancel'); ok(!input.fire && !input.ads, 'an interrupted touch never shoots'); player.weapon.cat = 'ar'; player.ads = 0; settings.touchAimFire = false; reset();

settings.touchAimFire = true; down(1, ...at('aim')); player.ads = 1; T.tick(); down(2, ...at('fire')); up(2); ok(input.fire && input.ads, 'a tap on Fire while Aim is held does not stop Aim shooting'); up(1); ok(!input.fire, 'letting go of Aim then does'); reset();
player.reloading = true; player.ra = {}; down(1, ...at('aim')); T.wait(1); T.tick(); ok(input.ads && !input.fire, 'Aim never cuts a reload short'); player.reloading = false; player.ra = null; T.tick(); ok(input.fire, 'and fires once it is done'); up(1); reset();
player.weapon.mode = 'semi'; down(1, ...at('aim')); T.tick(); frame(); T.tick(); ok(input.pressed.has('Fire'), 'single-shot guns keep firing while Aim is held'); up(1); reset(); down(1, ...at('fire')); frame(); T.tick(); ok(!input.pressed.has('Fire'), 'but not from the Fire button'); up(1); delete player.weapon.mode; player.ads = 0; settings.touchAimFire = false; reset();
{ const dir = path.join(SRC, '..', 'pwa'), m = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.webmanifest'), 'utf8')); ok(m.icons.every(i => fs.existsSync(path.join(dir, i.src))) && fs.existsSync(path.join(dir, 'icon-180.png')), 'the Home Screen manifest is valid and its icons exist'); }

// ---- look and aim assist
{ const turn = n => { player.yaw = 0; down(1, 700, 100); for (let i = 1; i <= n; i++) { move(1, 700 - 120 * i / n, 100); frame(); } up(1); return player.yaw; }; const a = turn(4), b = turn(40); ok(Math.abs(a - b) < 1e-9 && a > 0.5, 'the same drag turns the same angle, fast or slow', [a, b]); }
player.ads = 1; player.yaw = 0; down(1, 700, 100); move(1, 600, 100); frame(); ok(player.yaw < 0.45 && player.yaw > 0.3, 'turning is slower in the sights', player.yaw); up(1); T.wait(1);
ctx.assist = { strength: 1, ey: 0.05, ep: 0 }; player.yaw = 0; for (let i = 0; i < 60; i++) frame(); ok(player.yaw === 0, 'aim assist does nothing while you hold still', player.yaw);
down(1, 150, 280); move(1, 200, 280); for (let i = 0; i < 10; i++) frame(); ok(player.yaw > 0.005, 'and helps while you strafe', player.yaw); ctx.assist = null; player.ads = 0; reset();

// ---- screens
game.state = 'play'; down(1, 150, 280); move(1, 150, 200); down(2, ...at('fire')); player.dead = true; T.tick(); ok(!input.fire && !T.move()[0], 'dying lets go of everything'); down(3, W / 2, H - 35); ok(ctx.calls.pop() === 'loadout', 'the loadout button works while you are down'); player.dead = false; reset(); T.tick();
game.phase = 'intro'; T.tick(); down(1, 400, 200); ok(input.pressed.has('Space'), 'a tap skips the intro'); up(1); game.phase = 'live'; reset(); T.tick();
game.spectate = true; T.tick(); down(1, 700, 200); down(2, 100, 200); ok(ctx.calls.join() === 'spec1,spec-1', 'spectating: tap right or left to switch bot', ctx.calls); ctx.calls.length = 0; up(1); up(2);
down(1, W - 90, H - 30); down(2, W / 2, H - 30); ok(ctx.calls.join() === 'view,spec-1', 'Change view is at the bottom right, no longer in the middle', ctx.calls); ctx.calls.length = 0; game.spectate = false; reset(); T.tick();
down(1, ...at('pause')); ok(ctx.calls.pop() === 'pause', 'the pause button pauses');
// ---- beside something to use (plant, defuse) the reload button does that, held
game.state = 'play'; game.over = game.spectate = player.dead = false; game.phase = 'live'; ctx.PAD.usingPad = false; T.TOUCH.on = true; reset(); player.canUse = {}; T.tick(); down(1, ...at('reload')); ok(input.down.has('KeyE') && !input.pressed.has('KeyR'), 'beside a machine the reload button plants', [...input.down]); T.wait(2); T.tick(); ok(input.down.has('KeyE'), 'for as long as it is held'); up(1); ok(!input.down.has('KeyE'), 'letting go stops it');
player.weapon.heat = true; T.tick(); ok(els['tc-reload'].style.visibility === '', 'also with the Ember, which has no reload button'); player.canUse = null; T.tick(); ok(els['tc-reload'].style.visibility === 'hidden', 'away from it the Ember has none again'); player.weapon.heat = false; T.tick();
down(1, ...at('reload')); ok(input.pressed.has('KeyR') && !input.down.has('KeyE'), 'and elsewhere it reloads'); up(1);

console.log(bad ? `${bad} FAILED` : 'touch: all checks passed'); process.exit(bad ? 1 : 0);
