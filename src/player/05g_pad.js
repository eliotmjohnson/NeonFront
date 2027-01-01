// =====================================================================  gamepad (Switch Pro, Xbox, PlayStation)
// Reads the browser Gamepad API's "standard" layout, where buttons are named by POSITION:
//   0 bottom (Switch B) · 1 right (Switch A) · 2 left (Switch Y) · 3 top (Switch X)
//   4 L · 5 R · 6 ZL · 7 ZR · 8 minus · 9 plus · 10 left stick click · 11 right stick click · 12-15 d-pad · 16 home
// Buttons become the same virtual keys the keyboard uses, so every mechanic (cook, prone hold, slide, boost) works
// unchanged. Sticks are analog: movement goes through padMove(), looking is applied here as a turn rate.
const PAD = {
  active: false, idx: -1, id: '', last: [], lx: 0, ly: 0, rx: 0, ry: 0,
  usingPad: false, sprint: false, boostT: 0, adsT: -9, lookX: 0, lookY: 0,
};
// L (4) is left unbound for now. R throws the frag (hold to cook); melee is the right-stick click.
const PAD_KEYS = { 0: 'Space', 1: 'KeyC', 2: 'KeyR', 3: 'Swap', 5: 'KeyG', 8: 'Tab', 11: 'KeyV', 12: 'KeyF' };
const DEAD_L = 0.14, DEAD_R = 0.12;
function deadzone(x, y, dz) {   // radial dead zone, rescaled so motion starts smoothly at the edge
  const m = Math.hypot(x, y); if (m < dz) return [0, 0];
  const k = Math.min(1, (m - dz) / (1 - dz)) / m; return [x * k, y * k];
}
addEventListener('gamepadconnected', e => {
  if (isPro2(e.gamepad)) { PRO2.rest = PRO2.last = null; pro2Say('Ready to play.'); }
  const name = isPro2(e.gamepad) ? 'Switch 2 Pro Controller' : /pro controller|057e/i.test(e.gamepad.id) ? 'Switch Pro Controller' : 'Controller';
  hud.toast(`${name} connected`);
});
addEventListener('gamepaddisconnected', e => { if (e.gamepad.index === PAD.idx) { PAD.active = false; PAD.idx = -1; padRelease(); hud.toast('Controller disconnected'); } });
function padRelease() {
  for (const k of Object.values(PAD_KEYS)) input.down.delete(k);
  input.down.delete('PadSprint'); input.down.delete('PadSteady'); PAD.sprint = false;
  if (PAD.firing) { input.fire = false; PAD.firing = false; }
  if (PAD.aiming) { input.ads = false; PAD.aiming = false; }
}
function readPad() {
  const pads = navigator.getGamepads?.() || [];
  let gp = PAD.idx >= 0 ? pads[PAD.idx] : null;
  if (!gp) { gp = [...pads].find(p => p && p.connected); PAD.last = []; }
  if (!gp) { PAD.active = false; return null; }
  PAD.idx = gp.index; PAD.id = gp.id; PAD.active = true;
  return isPro2(gp) ? pro2Pad(gp) : gp;
}
const padBtn = (gp, i) => { const b = gp.buttons[i]; return !!b && (b.pressed || b.value > 0.4); };
// Rumble on controllers and browsers that support it (Chrome does for Switch Pro / Xbox / DualSense).
function padRumble(dur, strong, weak = strong) {
  if (!PAD.usingPad || !settings.rumble) return;
  const gp = (navigator.getGamepads?.() || [])[PAD.idx];
  try { gp?.vibrationActuator?.playEffect?.('dual-rumble', { duration: dur * 1000, strongMagnitude: clamp(strong, 0, 1), weakMagnitude: clamp(weak, 0, 1) }); } catch (e) { /* unsupported */ }
}

// Called once per frame before the game updates.
function pollPad(dt) {
  refreshHints();
  const gp = readPad(); if (!gp) return;
  const now = gp.buttons.map((b, i) => padBtn(gp, i)), was = PAD.last, edge = i => now[i] && !was[i], up = i => !now[i] && was[i];
  PAD.last = now;
  if (now.some(Boolean)) { PAD.usingPad = true; if (game.state === 'menu') kickMusic(); }
  [PAD.lx, PAD.ly] = deadzone(gp.axes[0] || 0, gp.axes[1] || 0, DEAD_L);
  [PAD.rx, PAD.ry] = deadzone(gp.axes[2] || 0, gp.axes[3] || 0, DEAD_R);
  if (Math.hypot(PAD.lx, PAD.ly, PAD.rx, PAD.ry) > 0.3) PAD.usingPad = true;

  // ---- menus: move a highlight with the d-pad or left stick, A selects, B backs out
  if (game.state === 'menu' || game.state === 'paused' || game.state === 'settings' || game.state === 'loadout') { menuNav(gp, now, edge, dt); return; }
  if (game.state !== 'play') { clearNavFocus(); return; }
  // Match over: the buttons at the bottom are a menu like any other. The first moment doesn't count, or a last crouch (the same button) would pick one.
  if (game.over && PAD.usingPad) {
    if (gameTime - game.boardT < 0.6) { NAV.dir = padDir(gp, now); NAV.holdT = -1; }
    else { menuNav(gp, now, i => i !== 9 && edge(i), dt); if (game.state !== 'play' || !game.over) { padRelease(); return; } }
  } else clearNavFocus();
  if (game.over && edge(3)) { padRelease(); toMenu(); return; }
  if (player.dead && !game.over && !game.spectate && edge(14)) { padRelease(); openLoadout(); return; }
  if (edge(9)) { document.exitPointerLock?.(); padRelease(); pause(); return; }
  if (game.spectate) {   // spectating: bumpers / d-pad switch bot, top face button swaps view, − holds the scoreboard
    const dp = i => !game.over && edge(i); if (edge(5) || dp(15)) specCycle(1); if (edge(4) || dp(14)) specCycle(-1); if (edge(3)) specToggleView();
    if (now[8]) input.down.add('Tab'); else input.down.delete('Tab');
    return;
  }

  // ---- buttons → the keyboard's virtual keys
  for (const [i, code] of Object.entries(PAD_KEYS)) {
    if (edge(+i)) { input.pressed.add(code); input.down.add(code); }
    else if (up(+i) && !Object.entries(PAD_KEYS).some(([j, c]) => c === code && now[+j])) input.down.delete(code);
  }
  if (edge(13)) input.pressed.add('Swap');   // d-pad down also swaps (Y is easy to miss while aiming)
  // Triggers: ZR fires, ZL aims.
  if (now[7] !== !!PAD.firing) { PAD.firing = now[7]; input.fire = now[7]; if (now[7]) input.pressed.add('Fire'); }
  if (now[6] !== !!PAD.aiming) { PAD.aiming = now[6]; input.ads = now[6]; if (now[6]) PAD.adsT = gameTime; }
  // Sprint: click the left stick; it stays on until you stop pushing forward (like CoD).
  if (edge(10)) PAD.sprint = true;
  if (PAD.ly > -0.35) PAD.sprint = false;
  if (PAD.sprint) input.down.add('PadSprint'); else if (!TOUCH.on) input.down.delete('PadSprint');   // (touch keeps its own: a controller lying idle must not stop it)
  if (now[10]) input.down.add('PadSteady'); else if (!TOUCH.on) input.down.delete('PadSteady');   // held while scoped: hold your breath

  // ---- look: response curve + ramp-up at full tilt, then aim assist
  const m = Math.hypot(PAD.rx, PAD.ry);
  const curve = m > 0 ? Math.pow(m, 1.8) / m : 0;
  PAD.boostT = m > 0.92 ? Math.min(0.5, PAD.boostT + dt) : 0;
  const ads = player.ads || 0;
  const rate = 3.1 * settings.padSens * lerp(1, 0.5 * (settings.padAdsSens ?? 1), ads) * (1 + 0.6 * smooth01(PAD.boostT / 0.5));
  let lx = PAD.rx * curve * rate, ly = PAD.ry * curve * rate;
  const aa = settings.aimAssist && !player.dead ? aimAssistFor(player) : null;
  if (aa) {
    const slow = lerp(1, ads > 0.5 ? 0.45 : 0.62, aa.strength);   // friction: turning slows over a target
    lx *= slow; ly *= slow;
  }
  PAD.lookX = lx; PAD.lookY = ly * (settings.invert ? -1 : 1);
  PAD.assist = aa;
}
// ---------------------------------------------------------------- menu navigation
const NAV = { el: null, dir: null, holdT: 0, screen: '' };
function navItems() {
  const root = game.state === 'menu' ? $('menu') : game.state === 'loadout' ? $('loadout') : game.state === 'play' ? $('endbar') : $('pause');
  return [...root.querySelectorAll('button, input, select')].filter(el => {
    if (el.disabled || el.closest('.hidden') || el.classList.contains('jump')) return false;
    const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden';
  });
}
const navBox = el => (el.closest('label') || el);
function setNavFocus(el) {
  if (NAV.el) navBox(NAV.el).classList.remove('padfocus');
  NAV.el = el;
  if (el) { navBox(el).classList.add('padfocus'); el.focus?.({ preventScroll: true }); navBox(el).scrollIntoView?.({ block: 'nearest' });
    const L = el.closest('.pset') && navItems().filter(e => e.closest('.pset')), box = L && el.closest('.right');   // first and last setting: show the page's very top or end too
    if (box && el === L[0]) box.scrollTop = 0; else if (box && el === L[L.length - 1]) box.scrollTop = box.scrollHeight; }
  else if (document.activeElement?.closest?.('.scr')) document.activeElement.blur();
}
const inMenus = () => ['menu', 'paused', 'settings', 'loadout'].includes(game.state);
// Where the highlight starts on a screen that just opened.
function navStart() {
  const items = navItems(), screen = game.state + ($('ctrls').style.display === 'none' ? '' : ':ctrls');
  if (NAV.screen === screen && NAV.el && items.includes(NAV.el)) return false;
  const was = NAV.screen; NAV.screen = screen;
  const start = game.state === 'play' ? (was === 'loadout' ? $('eload') : $('again')) : game.state === 'menu' ? (was === 'settings' ? (!MENU.from ? $('msettings') : MENU.from.isConnected ? MENU.from : $('play')) : was === 'loadout' ? $('mload') : $('play')) : game.state === 'loadout' ? document.querySelector('.guncard.on') : screen.endsWith(':ctrls') || was.endsWith(':ctrls') ? $('pctrl') : game.state === 'settings' ? null : was === 'loadout' ? $('pload') : $('resume');
  setNavFocus(items.includes(start) ? start : items.find(e => !e.closest('#rail')) || items[0] || null); return true;
}
// Back, the same everywhere: close the list, then the controls page, then the screen.
function navBack() {
  if (openDropdown()) closeDropdowns();
  else if (game.state === 'loadout') closeLoadout();
  else if ((game.state === 'settings' || game.state === 'paused') && $('ctrls').style.display !== 'none') showControls(false);
  else if (game.state === 'settings') closeMenuSettings();
  else if (game.state === 'paused') enterPlay();
  else if (game.state === 'menu' && MENU.page !== 'play') menuPage('play', true);
  else return false;
  return true;
}
// Jump to the next or previous group of settings.
function navGroup(d) {
  if (!NAV.el || $('ctrls').style.display !== 'none') return;
  const items = navItems().filter(e => e.closest('.pset')), firsts = items.filter((e, i) => { const h = e => GROUPS.filter(g => g.compareDocumentPosition(e) & 4).length; return !i || h(e) !== h(items[i - 1]); });
  if (!firsts.length) return; let at = -1; firsts.forEach((e, i) => { if (e === NAV.el || e.compareDocumentPosition(NAV.el) & 4) at = i; });
  const own = firsts[at] === NAV.el, j = clamp(d > 0 ? at + 1 : own ? at - 1 : at, 0, firsts.length - 1); setNavFocus(firsts[j]); uiBlip('move');
}
// Keyboard: arrows move and change values, Enter picks, Esc or Backspace goes back, Page Up / Down jumps groups. Tab works too.
addEventListener('keydown', e => {
  if (!inMenus() || e.metaKey || e.ctrlKey || e.altKey) return;
  const k = e.code, dir = { ArrowUp: 'u', ArrowDown: 'd', ArrowLeft: 'l', ArrowRight: 'r' }[k], D = openDropdown();
  if (k === 'Escape' || k === 'Backspace') { if (game.state === 'paused' && k === 'Escape' && document.fullscreenElement) return; if (navBack()) { e.preventDefault(); uiBlip('back'); } return; }
  if (D) {
    if (dir === 'u' || dir === 'd') { e.preventDefault(); D.hi = clamp(D.hi + (dir === 'd' ? 1 : -1), 0, D.sel.options.length - 1); syncDropdowns(); uiBlip('move'); }
    else if (k === 'Enter' || k === 'Space') { e.preventDefault(); pickDropdown(D, D.hi); uiBlip('select'); }
    return;
  }
  if (k === 'PageDown' || k === 'PageUp') { e.preventDefault(); navGroup(k === 'PageDown' ? 1 : -1); return; }
  if (k === 'Tab') { requestAnimationFrame(() => { const el = document.activeElement; if (inMenus() && navItems().includes(el)) { NAV.screen = game.state + ($('ctrls').style.display === 'none' ? '' : ':ctrls'); setNavFocus(el); } }); return; }
  if (!dir) return;
  e.preventDefault(); if (navStart()) { uiBlip('move'); return; }
  const prev = NAV.el;
  if ((dir === 'l' || dir === 'r') && navAdjust(NAV.el, dir === 'r' ? 1 : -1)) uiBlip('tick', navFrac(prev));
  else { navMove(dir === 'l' ? -1 : dir === 'r' ? 1 : 0, dir === 'u' ? -1 : dir === 'd' ? 1 : 0); uiBlip(NAV.el !== prev ? 'move' : 'bump'); }
});
function clearNavFocus() { if (NAV.el) setNavFocus(null); NAV.screen = ''; }
const navRow = el => (el.id === 'lback' ? el.closest('.bar') : navBox(el));   // the loadout's Done counts as wide as its bar: down from any gun gets there
function navMove(dx, dy) {
  const items = navItems(); if (!items.length) return;
  if (!NAV.el || !items.includes(NAV.el)) return setNavFocus(items[0]);
  const hint = game.state === 'menu' && menuHint(NAV.el, dx, dy); if (hint) return setNavFocus(hint);
  // Settings list: up/down steps through it in order (left/right is for changing values there).
  if (dy) {
    const inSet = el => !!el.closest('.pset'), i = items.indexOf(NAV.el);
    const j = i + dy, nxt = items[j], first = items.findIndex(inSet);
    // Round the ends: up from the first setting to the buttons at the bottom, down from those to the first setting.
    if (first >= 0 && (dy < 0 ? i === first : !inSet(NAV.el))) { const to = dy < 0 ? items.find(e => !inSet(e)) : items[first]; if (to) setNavFocus(to); return; }
    if (nxt && (inSet(NAV.el) || inSet(nxt))) return setNavFocus(nxt);
  }
  const a = navRow(NAV.el).getBoundingClientRect(), ax = a.left + a.width / 2, ay = a.top + a.height / 2;
  let best = null, bs = Infinity, far = null, fs = Infinity;   // far: where you come out when there's nothing further this way (menus always go round)
  for (const el of items) {
    if (el === NAV.el || navBox(el) === navBox(NAV.el)) continue;
    const b = navRow(el).getBoundingClientRect(), bx = b.left + b.width / 2, by = b.top + b.height / 2;
    // Across: how far the leading edges are apart, so a column of left-aligned items lines up.
    const along = (bx - ax) * dx + (by - ay) * dy, across = dx ? Math.abs(b.top - a.top) : Math.abs(b.left - a.left);
    // Prefer things lined up with the current item (overlapping on the cross axis), then the closest.
    const overlap = dx ? Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) : Math.min(a.right, b.right) - Math.max(a.left, b.left);
    if (along < -4 && (dy || overlap > 0)) { const s = along + across * 0.6 + (overlap > 0 ? 0 : 2000); if (s < fs) { fs = s; far = el; } }
    if (along <= 4 || (overlap <= 0 && (dx > 0 ? b.left < ax : dx < 0 ? b.right > ax : dy > 0 ? b.top < ay : b.bottom > ay))) continue;   // beside it and a few pixels further isn't further
    const score = along + across * 0.6 + (overlap > 0 ? 0 : 2000);
    if (score < bs) { bs = score; best = el; }
  }
  const to = best && (bs < 2000 || fs >= 2000) ? best : far || best;   // going round in line beats jumping to something out of line
  if (to) setNavFocus(to);
}
function navAdjust(el, dir) {   // left/right on a slider or dropdown changes its value
  if (el.classList?.contains('ddbtn')) { const sel = el.closest('.dd').previousElementSibling; el = sel; }
  if (el.type === 'range') {
    const min = +el.min, max = +el.max, step = +el.step || 1, big = Math.max(step, Math.round((max - min) / 20 / step) * step);
    el.value = clamp(+el.value + dir * big, min, max); el.dispatchEvent(new Event('input', { bubbles: true })); return true;
  }
  if (el.tagName === 'SELECT') {
    el.selectedIndex = clamp(el.selectedIndex + dir, 0, el.options.length - 1); el.dispatchEvent(new Event('change', { bubbles: true })); return true;
  }
  return false;
}
function navActivate(el) {
  if (el.type === 'checkbox') { el.checked = !el.checked; el.dispatchEvent(new Event('change', { bubbles: true })); }
  else if (el.tagName === 'SELECT') navAdjust(el, el.selectedIndex === el.options.length - 1 ? -(el.options.length - 1) : 1);
  else if (el.classList.contains('ddbtn')) toggleDropdown(DROPDOWNS.find(D => D.btn === el));
  else if (el.type !== 'range') el.click();
}
// Little synthesized UI blips for controller menu navigation.
//   move: short high tick · tick: softer, pitch follows the slider · select: rising two-note chirp · back: falling chirp
function uiBlip(kind, pitch = 0.5) {
  const ctx = audio.ctx; if (!ctx || !audio.master) return;
  if (ctx.state === 'suspended') ctx.resume?.().catch(() => {});
  const t = ctx.currentTime + 0.005, out = ctx.createGain(), lp = ctx.createBiquadFilter();
  lp.type = 'lowpass'; lp.frequency.value = 5200; lp.connect(out); out.connect(audio.ui);
  const note = (f0, f1, at, len, vol, type = 'triangle') => {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t + at); o.frequency.exponentialRampToValueAtTime(f1, t + at + len);
    g.gain.setValueAtTime(0.0001, t + at); g.gain.exponentialRampToValueAtTime(vol, t + at + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + at + len);
    o.connect(g); g.connect(lp); o.start(t + at); o.stop(t + at + len + 0.02);
  };
  if (kind === 'move') { note(1650, 1500, 0, 0.045, 0.09); note(3300, 3000, 0, 0.025, 0.018, 'sine'); }
  else if (kind === 'tick') { const f = 900 + pitch * 900; note(f, f * 0.96, 0, 0.035, 0.07); }
  else if (kind === 'select') { note(1100, 1150, 0, 0.06, 0.1); note(1650, 1750, 0.055, 0.09, 0.1); note(3300, 3500, 0.055, 0.06, 0.02, 'sine'); }
  else if (kind === 'back') { note(1500, 1400, 0, 0.06, 0.09); note(1000, 900, 0.05, 0.09, 0.08); }
  else if (kind === 'bump') note(420, 380, 0, 0.05, 0.06);   // already at the end of a slider / list
  setTimeout(() => { try { out.disconnect(); } catch (e) {} }, 400);
}
const navSel = el => (el?.classList?.contains('ddbtn') ? el.closest('.dd').previousElementSibling : el);
const navVal = e => { const el = navSel(e); return el ? (el.type === 'range' ? +el.value : el.tagName === 'SELECT' ? el.selectedIndex : null) : null; };
const navFrac = e => { const el = navSel(e); return el?.type === 'range' ? (+el.value - +el.min) / (+el.max - +el.min) : el?.tagName === 'SELECT' ? el.selectedIndex / Math.max(1, el.options.length - 1) : 0.5; };
const padDir = (gp, now) => { const sx = gp.axes[0] || 0, sy = gp.axes[1] || 0; return now[12] || sy < -0.6 ? 'u' : now[13] || sy > 0.6 ? 'd' : now[14] || sx < -0.6 ? 'l' : now[15] || sx > 0.6 ? 'r' : null; };
function menuNav(gp, now, edge, dt) {
  if (game.loading) { NAV.dir = padDir(gp, now); return; }   // a map is being built
  // Only while the controller is in use: a plugged-in one put its highlight back in every picture, and the menu's rail took no notice of the mouse (Eliot, 2026-12-29).
  if (!PAD.usingPad) { NAV.dir = padDir(gp, now); return; }
  if (edge(8) && inMenus() && document.fullscreenEnabled) { uiBlip('select'); toggleFullscreen(); }   // − (Select): full screen on and off, from any menu (Eliot, 2027-01-01)
  const fresh = navStart();   // back from the mouse: the first press only shows where you are (a big button works at once)
  // Direction from the d-pad or left stick, with key-repeat when held.
  const dir = padDir(gp, now);
  let fire = false;
  if (dir !== NAV.dir) { NAV.dir = dir; NAV.holdT = 0; fire = !!dir; }
  else if (dir) { NAV.holdT += dt; if (NAV.holdT > 0.38) { NAV.holdT -= 0.1; fire = true; } }
  if (fresh) fire = false;
  // An open dropdown takes the controls: up/down through its options, A picks, B closes it.
  const D = openDropdown();
  if (D) {
    if (fire && (dir === 'u' || dir === 'd')) { const n = D.sel.options.length, j = clamp(D.hi + (dir === 'd' ? 1 : -1), 0, n - 1); uiBlip(j !== D.hi ? 'move' : 'bump'); D.hi = j; syncDropdowns(); }
    if (edge(1)) { uiBlip('select'); pickDropdown(D, D.hi); }
    else if (edge(0)) { uiBlip('back'); closeDropdowns(); }
    return;
  }
  if (fire && NAV.el) {
    const prev = NAV.el, v0 = navVal(prev);
    if ((dir === 'l' || dir === 'r') && navAdjust(NAV.el, dir === 'r' ? 1 : -1)) uiBlip(navVal(prev) !== v0 ? 'tick' : 'bump', navFrac(prev));
    else { navMove(dir === 'l' ? -1 : dir === 'r' ? 1 : 0, dir === 'u' ? -1 : dir === 'd' ? 1 : 0); uiBlip(NAV.el !== prev ? 'move' : 'bump'); }
  }
  if (edge(1) && NAV.el && (!fresh || NAV.el.classList.contains('go'))) { uiBlip('select'); navActivate(NAV.el); }   // A
  if (edge(0) && navBack()) uiBlip('back');   // B
  for (const [b, d] of [[4, -1], [5, 1]]) if (edge(b)) { if (game.state === 'menu') { menuStep(d); uiBlip('move'); } else navGroup(d); }   // bumpers: pages of the menu, groups of settings
  if (edge(9)) { uiBlip('select'); if (game.state === 'menu') { MENU.from = NAV.el; openMenuSettings(); } else if (game.state === 'settings') closeMenuSettings(); else if (game.state === 'paused') enterPlay(); }   // +: settings, never straight into a match, and back to where you were, not to the rail (Eliot, 2026-12-29)
}
addEventListener('mousemove', e => { if (NAV.el && Math.abs(e.movementX || 0) + Math.abs(e.movementY || 0) > 2) setNavFocus(null); });
const smooth01 = x => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };

// The nearest visible enemy close to the crosshair (in angle, widened up close), or null.
function aimAssistFor(p) {
  const eye = p.eyePos(V3()), best = { strength: 0 };
  for (const e of ENTITIES) {
    if (e === p || e.dead || e.clan === p.clan) continue;
    const t = V3(e.pos.x, e.pos.y + e.height * 0.68, e.pos.z), d = t.clone().sub(eye), dist = d.length();
    if (dist > 60 || dist < 0.5) continue;
    const yaw = Math.atan2(-d.x, -d.z), pitch = Math.atan2(d.y, Math.hypot(d.x, d.z));
    const ey = wrapAngle(yaw - p.yaw), ep = pitch - p.pitch;
    const err = Math.hypot(ey, ep), win = Math.max(0.05, Math.atan2(1.1, dist));   // ~1.1 m wide bubble around them
    if (err > win * 1.6) continue;
    if (!lineClear(eye, t)) continue;
    const s = 1 - smooth01((err - win * 0.4) / (win * 1.2));
    if (s > best.strength) Object.assign(best, { strength: s, ey, ep, ent: e, dist });
  }
  return best.strength > 0 ? best : null;
}

// Applied from the player's look step. Rotational assist only works while you are moving or turning (never a
// free aimbot when you hold still), plus a short pull when you start aiming down sights near someone.
function applyPadLook(p, dt) {
  if (!PAD.active) return;
  const z = zoomSlow(p);
  p.yaw -= PAD.lookX * dt * z;
  p.pitch = clamp(p.pitch - PAD.lookY * dt * z, -1.5, 1.5);
  p.sway.x = clamp(p.sway.x + PAD.lookX * dt * 0.45, -3, 3); p.sway.y = clamp(p.sway.y + PAD.lookY * dt * 0.45, -3, 3);
  const aa = PAD.assist; if (!aa || !PAD.usingPad) return;
  assistPull(p, aa, Math.hypot(PAD.lx, PAD.ly) > 0.2 || Math.hypot(PAD.rx, PAD.ry) > 0.15, PAD.adsT, dt);
}
function assistPull(p, aa, moving, adsT, dt) {   // shared with touch
  const snap = gameTime - adsT < 0.22 && p.ads > 0.05 ? 9 : 0;
  const k = (moving ? (p.ads > 0.5 ? 3.2 : 1.8) : 0) * aa.strength + snap * aa.strength;
  if (k <= 0) return;
  const f = Math.min(1, k * dt);
  p.yaw += aa.ey * f; p.pitch = clamp(p.pitch + aa.ep * f * 0.6, -1.5, 1.5);
}

// Movement from the left stick when it is in use, otherwise WASD. Returns [forward, strafe].
function padMove(D) {
  if (TOUCH.on && (TOUCH.lx || TOUCH.ly)) return [-TOUCH.ly, TOUCH.lx];
  if (PAD.active && Math.hypot(PAD.lx, PAD.ly) > 0) return [-PAD.ly, PAD.lx];
  return [(D.has('KeyW') ? 1 : 0) - (D.has('KeyS') ? 1 : 0), (D.has('KeyD') ? 1 : 0) - (D.has('KeyA') ? 1 : 0)];
}
// Mouse or keyboard use hands control back to them (no aim assist on mouse).
addEventListener('mousemove', e => { if (Math.abs(e.movementX || 0) + Math.abs(e.movementY || 0) > 2) PAD.usingPad = PAD.byKeys = false; });
addEventListener('keydown', () => { PAD.usingPad = false; PAD.byKeys = true; });

// ---------------------------------------------------------------- button names for on-screen hints
// The standard layout names buttons by position, so the label depends on the controller family.
function padFamily() { return /057e|pro controller|joy-con|nintendo/i.test(PAD.id) ? 'switch' : /054c|dualsense|dualshock|wireless controller|playstation/i.test(PAD.id) ? 'ps' : 'xbox'; }
const PAD_NAMES = {
  switch: ['B', 'A', 'Y', 'X', 'L', 'R', 'ZL', 'ZR', '−', '+', 'L-stick click', 'R-stick click'],
  xbox:   ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'View', 'Menu', 'L-stick click', 'R-stick click'],
  ps:     ['✕', '○', '□', '△', 'L1', 'R1', 'L2', 'R2', 'Share', 'Options', 'L3', 'R3'],
};
const btn = i => PAD_NAMES[padFamily()][i];
// What to show for an action on the device you're using right now.
function KEY(action) {
  const pad = PAD.usingPad && PAD.active;
  const kb = { streak: 'F', skip: 'SPACE / CLICK', again: 'Enter', pause: 'P', resume: 'P or Enter', grab: 'Click', frag: 'G', reload: 'R', loadout: 'L', menu: 'M', steady: 'Shift' };
  const gp = { streak: 'D-PAD ↑', skip: btn(0), again: btn(1), pause: btn(9), resume: `${btn(9)} or ${btn(0)}`, frag: btn(5), reload: btn(2), menu: btn(3) };
  return (pad ? gp : kb)[action] ?? kb[action];
}
let hintMode = null;
function refreshHints(force) {
  const pad = PAD.usingPad && PAD.active, touch = TOUCH.on && !pad, mode = pad ? 'pad:' + padFamily() : touch ? 'touch' : 'kb';
  if (mode === hintMode && !force) return;
  hintMode = mode;
  document.body.classList.toggle('padmode', pad);
  $('kbrows').style.display = pad || touch ? 'none' : 'contents';
  $('padrows').style.display = pad || touch ? 'contents' : 'none';
  $('padrows').innerHTML = pad ? padPicture() : touch ? touchHelp() : '';
  // Settings: only the ones for the device in use (mouse sensitivity vs controller look speed, aim assist, rumble).
  for (const k of ['sens', 'adsSens']) document.querySelector(`[data-setting="${k}"]`)?.closest('label')?.classList.toggle('hidden', pad || touch);
  for (const k of ['touchSens', 'touchAdsSens', 'touchAutoAds', 'touchAimFire', 'touchSize', 'touchSeen']) document.querySelector(`[data-setting="${k}"]`)?.closest('label')?.classList.toggle('hidden', !touch);
  document.querySelector('[data-setting="battery"]').closest('label').classList.toggle('hidden', !PHONE); document.querySelector('[data-setting="fpsCap"]').closest('label').classList.toggle('hidden', PHONE);   // phones have their own limits (phoneFps)
  document.querySelector('[data-setting="aimAssist"]').closest('label').classList.toggle('hidden', !pad && !touch);
  for (const k of ['padSens', 'padAdsSens', 'rumble']) document.querySelector(`[data-setting="${k}"]`)?.closest('label')?.classList.toggle('hidden', !pad);
  const g = i => (pad ? padGlyph(i) : ''), move = pad ? padGlyph('up') : '<span class="kc">↑</span> <span class="kc">↓</span>';
  for (const el of document.querySelectorAll('.scr:not(#endbar) .hintline')) el.innerHTML = pad ? `${move} move &nbsp; ${g(1)} select &nbsp; ${g(0)} back` : `${move} move &nbsp; <span class="kc">Enter</span> select &nbsp; <span class="kc">Esc</span> back`;
  $('soundhint').textContent = touch || PHONE ? 'Tap to turn on sound' : 'Click or press a key to turn on sound';
  $('cskip').innerHTML = `${KEYH('skip')} TO SKIP`;
  $('fsnote').innerHTML = pad ? `${KEYH('pause')} pauses · ${KEYH('resume')} resumes` : PHONE ? (INSTALLED ? '' : `To play without the browser bars, ${/Android/.test(navigator.userAgent) ? 'open the browser menu and choose Add to Home screen' : 'tap Share, then Add to Home Screen'}.`)
    : touch ? '' : `${KEYH('pause')} pauses · in a match, Esc only frees the mouse or leaves fullscreen`;
}

// The controller layout as a labelled drawing (Switch Pro shape; button names follow the connected controller).
function padPicture() {
  const b = btn, e = hud.esc, ink = '#2a3338', edge = '#76848a', cy = '#62c3d3';
  const T = (x, y, k, v, anchor) => `<text x="${x}" y="${y}" text-anchor="${anchor}"><tspan class="k">${e(k)}</tspan>  ${e(v)}</text>`;
  const L = (x1, y1, x2, y2) => `<path d="M${x1} ${y1} L${x2} ${y2}" stroke="${cy}" stroke-opacity=".55" stroke-width="1.2" fill="none"/><circle cx="${x2}" cy="${y2}" r="2.6" fill="${cy}"/>`;
  const left = [   // [label y, point x, point y, key, text]
    [44, 290, 58, b(6), 'Aim down sights'], [78, 292, 79, b(4), 'Unassigned'], [112, 350, 112, b(8), 'Scoreboard (hold)'],
    [150, 282, 148, 'Left stick', 'Move · click to sprint, or steady a scope'], [210, 326, 208, 'D-pad', '↑ killstreak · ↓ switch weapon'],
  ];
  const right = [
    [44, 470, 58, b(7), 'Fire'], [78, 468, 79, b(5), 'Frag grenade (hold to cook)'], [112, 410, 112, b(9), 'Pause'],
    [134, 469, 121, b(3), 'Switch weapon'], [158, 490, 146, b(1), 'Crouch · slide · hold to prone'], [182, 434, 153, b(2), 'Reload'],
    [206, 468, 175, b(0), 'Jump · again mid-air to boost'], [238, 436, 210, 'Right stick', 'Look · click to melee'],
  ];
  const face = [[460, 124, b(3)], [480, 146, b(1)], [440, 146, b(2)], [460, 168, b(0)]]
    .map(([x, y, k]) => `<circle cx="${x}" cy="${y}" r="9.5" fill="#151b1f" stroke="${edge}"/><text x="${x}" y="${y + 4}" text-anchor="middle" style="font-size:10px">${e(k)}</text>`).join('');
  const stick = (x, y) => `<circle cx="${x}" cy="${y}" r="21" fill="#151b1f" stroke="${edge}"/><circle cx="${x}" cy="${y}" r="13" fill="#263035" stroke="${edge}"/>`;
  return `<div id="padpic"><svg viewBox="-110 30 950 262" xmlns="http://www.w3.org/2000/svg">
  <rect x="262" y="48" width="64" height="20" rx="9" fill="${ink}" stroke="${edge}"/><rect x="434" y="48" width="64" height="20" rx="9" fill="${ink}" stroke="${edge}"/>
  <rect x="268" y="68" width="56" height="16" rx="6" fill="#37434a" stroke="${edge}"/><rect x="436" y="68" width="56" height="16" rx="6" fill="#37434a" stroke="${edge}"/>
  <path d="M258 92 Q262 74 300 74 L460 74 Q498 74 502 92 L538 236 Q546 282 505 282 Q482 282 471 256 L455 226 L305 226 L289 256 Q278 282 255 282 Q214 282 222 236 Z" fill="${ink}" stroke="${edge}" stroke-width="1.5"/>
  ${stick(300, 146)}${stick(420, 206)}
  <path d="M332 196 h12 v12 h12 v12 h-12 v12 h-12 v-12 h-12 v-12 h12 z" transform="translate(-12,-12)" fill="#151b1f" stroke="${edge}"/>
  ${face}
  <rect x="344" y="109" width="12" height="4" rx="2" fill="${edge}"/><path d="M404 111 h12 M410 105 v12" stroke="${edge}" stroke-width="3"/>
  ${left.map(([y, px, py]) => L(232, y - 4, px, py)).join('')}${right.map(([y, px, py]) => L(528, y - 4, px, py)).join('')}
  ${left.map(([y, , , k, v]) => T(226, y, k, v, 'end')).join('')}${right.map(([y, , , k, v]) => T(534, y, k, v, 'start')).join('')}
  </svg><p style="margin:6px 0 0;color:var(--muted);font-size:13px;text-align:center">Menus: d-pad or left stick to move · ${e(b(1))} select · left/right changes a setting · ${e(b(0))} back · ${e(b(8))} full screen</p></div>`;
}

// ---------------------------------------------------------------- button glyphs for in-game prompts
// Small drawings of the button to press (controller) or a keycap (keyboard), instead of spelled-out names.
function padGlyph(i) {
  const sv = (w, body) => `<svg class="glyph" viewBox="0 0 ${w} 28" fill="none" stroke="currentColor" stroke-width="2">${body}</svg>`;
  const tx = (x, t, size = 13) => `<text x="${x}" y="${14 + size * 0.36}" text-anchor="middle" fill="currentColor" stroke="none" style="font:700 ${size}px system-ui,sans-serif">${hud.esc(t)}</text>`;
  if (typeof i === 'string') {   // d-pad direction: the cross with that arm lit
    const arm = { up: 'M11 2h6v9h-6z', down: 'M11 17h6v9h-6z', left: 'M2 11h9v6H2z', right: 'M17 11h9v6h-9z' }[i];
    return sv(28, `<path d="M11 2h6v9h9v6h-9v9h-6v-9H2v-6h9z" stroke-width="1.6" fill="currentColor" fill-opacity=".22"/><path d="${arm}" fill="currentColor" stroke="none"/>`);
  }
  const n = btn(i);
  if (i <= 3) return sv(28, `<circle cx="14" cy="14" r="12"/>${tx(14, n, n.length > 1 ? 11 : 14)}`);
  if (i <= 5) { const w = Math.max(34, n.length * 9 + 18); return sv(w, `<rect x="1" y="7" width="${w - 2}" height="15" rx="7"/>${tx(w / 2, n, 11)}`); }
  if (i <= 7) { const w = Math.max(36, n.length * 9 + 18); return sv(w, `<path d="M1 25V12Q1 3 12 3h${w - 24}q11 0 11 9v13z"/>${tx(w / 2, n, 11)}`); }
  if (i <= 9) return sv(28, `<circle cx="14" cy="14" r="11"/>${i === 8 ? '<path d="M8 14h12"/>' : '<path d="M8 14h12M14 8v12"/>'}`);
  return sv(28, `<circle cx="14" cy="14" r="12"/>${tx(14, i === 10 ? 'L' : 'R', 12)}`);
}
// HTML for an action's button on the device in use.
function KEYH(action) {
  if (TOUCH.on && !(PAD.usingPad && PAD.active)) return { streak: 'THE STAR', skip: 'TAP', use: 'the lit button', steady: 'KEEP LEFT THUMB STILL TO', pause: 'The pause button' }[action] || '';
  if (PAD.usingPad && PAD.active) {
    const g = { streak: padGlyph('up'), skip: padGlyph(0), again: padGlyph(1), pause: padGlyph(9), resume: padGlyph(0), frag: padGlyph(5), reload: padGlyph(2), use: padGlyph(2), loadout: padGlyph('left'), menu: padGlyph(3), steady: padGlyph(10) }[action];
    if (g) return g;
  }
  const kb = { streak: ['F'], skip: ['Space'], again: ['Enter'], pause: ['P'], resume: ['P'], frag: ['G'], reload: ['R'], use: ['E'], loadout: ['L'], menu: ['M'], steady: ['Shift'] }[action] || [KEY(action)];
  return kb.map(k => `<span class="kc">${hud.esc(k)}</span>`).join(' ');
}
