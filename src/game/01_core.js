import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

// =====================================================================  constants & helpers
const $ = id => document.getElementById(id);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const rand = (a, b) => a + Math.random() * (b - a);
const randInt = (a, b) => Math.floor(rand(a, b + 1));
const approach = (v, t, d) => (v < t ? Math.min(t, v + d) : Math.max(t, v - d));
const damp = (v, t, speed, dt) => lerp(v, t, 1 - Math.exp(-speed * dt));
const wrapAngle = a => { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; };
const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const tmpV = V3(), tmpV2 = V3(), tmpV3 = V3();

// Forward vector for a yaw/pitch where yaw 0 looks down -Z.
function dirFrom(yaw, pitch, out = V3()) {
  const cp = Math.cos(pitch);
  return out.set(-Math.sin(yaw) * cp, Math.sin(pitch), -Math.cos(yaw) * cp);
}
function yawTo(from, to) { return Math.atan2(-(to.x - from.x), -(to.z - from.z)); }
// Random direction inside a cone around dir (radians half-angle).
function randomCone(dir, half, out = V3()) {
  if (half <= 0) return out.copy(dir);
  const u = Math.random(), v = Math.random();
  const cosT = 1 - u * (1 - Math.cos(half)), sinT = Math.sqrt(1 - cosT * cosT), phi = v * Math.PI * 2;
  const w = dir.clone().normalize();
  const a = Math.abs(w.y) < 0.9 ? V3(0, 1, 0) : V3(1, 0, 0);
  const uAxis = V3().crossVectors(a, w).normalize(), vAxis = V3().crossVectors(w, uAxis);
  return out.copy(w).multiplyScalar(cosT).addScaledVector(uAxis, Math.cos(phi) * sinT).addScaledVector(vAxis, Math.sin(phi) * sinT);
}

const TEAM = { V: 0, S: 1 };
const TEAM_NAME = ['VANGUARD', 'SYNDICATE'];
const dice = n => crypto.getRandomValues(new Uint32Array(1))[0] % n;   // for what is drawn once a match: Math.random is fixed in the tests that compare whole matches
const TEAM_COLOR = [new THREE.Color(0.05, 0.78, 1.0), new THREE.Color(1.0, 0.14, 0.18)];
const TEAM_CSS = ['#22d3ff', '#ff3b4e'];

// =====================================================================  settings
// A phone or tablet whose main input is a finger (a laptop with a touch screen isn't one, but its touches still work).
const PHONE = matchMedia('(hover: none) and (pointer: coarse)').matches;
const INSTALLED = navigator.standalone === true || matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches;   // opened from the Home Screen
const settings = { map: 'skydock', mode: 'tdm', infAmmo: true, padSens: 1, padAdsSens: 1, aimAssist: true, rumble: true, sens: 1, adsSens: 1, fov: PHONE ? 90 : 100, touchSens: 1, touchAdsSens: 0.7, touchAutoAds: false, touchAimFire: true, touchSize: 1, touchSeen: 0.55, battery: true, showFps: false, fpsCap: '60', volume: 0.8, music: 1, combat: 1, ambience: 0.5, camMotion: 1, invert: false, quality: PHONE ? 'medium' : 'high', difficulty: 'regular', primary: 'rifle', pistol: 'sidearm' };
try { Object.assign(settings, JSON.parse(localStorage.getItem('neonfront.settings') || '{}')); } catch (e) { /* storage blocked */ }
if (!['recruit', 'regular', 'veteran', 'master', 'varied'].includes(settings.difficulty)) settings.difficulty = 'regular';   // the old Trained tier is gone
// No slider for everything together any more (Eliot, 2026-12-30): what someone had turned down there goes into the ones for each kind.
if (settings.volume !== 0.8) { const v = Math.min(1, settings.volume / 0.8) || 0; settings.music *= v; settings.combat *= v; settings.ambience *= v ** 0.59; settings.volume = 0.8; }
delete settings.learn; delete settings.saver; delete settings.fast60; if (settings.fpsCap !== 'off') settings.fpsCap = '60';
// The chosen map also rides in the page address, so switching maps works even where storage is blocked.
{ const m = /map=(\w+)/.exec(location.hash || ''); if (m) settings.map = m[1]; }
{ const m = /mode=(\w+)/.exec(location.hash || ''); if (m) settings.mode = m[1]; }
const LINKED = /\b(map|mode)=\w/.test(location.hash || '');   // the address names a match
const ROAM = /\broam\b/.test(location.hash || '');   // `#map=eden&roam`: Deploy walks round the map alone (`game.roam`), like the Roam button on the Spectate page
if (!['ultra', 'high', 'medium', 'low'].includes(settings.quality)) settings.quality = 'high';
function saveSettings() { try { localStorage.setItem('neonfront.settings', JSON.stringify(settings)); } catch (e) { /* ignore */ } }
const QUALITY = {
  // mp: most rendered megapixels. A big fullscreen window keeps the same cost as a large window instead of
  // quietly rendering 2-3x the pixels (a 1728x1117 Retina screen at 1.5x would be 4.3 MP).
  // ao: corner shading samples; fine: corner shading at full size (too slow on an M1 Pro); extra: floor reflections and sun shafts; floor: fps below which the resolution drops.
  ultra: { pr: 2, shadows: 4096, bloom: true, ao: 10, extra: true, city: 240, mp: 3.1, floor: 56 },
  high: { pr: 1.5, shadows: 2048, bloom: true, ao: 6, city: 240, mp: 2.75 },
  medium: { pr: 1.25, shadows: 1024, bloom: true, ao: 4, city: 160, mp: 2.4 },
  low: { pr: 1, shadows: 0, bloom: false, ao: 0, city: 90, mp: 1.6 },
};
// Phones stop at Medium (Eliot, 2026-12-23: High and Ultra made his very hot). Their screens are small but dense: more pixels per point, fewer in all.
if (PHONE) { delete QUALITY.ultra; delete QUALITY.high; Object.assign(QUALITY.medium, { pr: 1.75, mp: 1.4 }); Object.assign(QUALITY.low, { pr: 1.6, mp: 1.1 }); if (!QUALITY[settings.quality]) settings.quality = 'medium'; }
// A phone's Low is made for a smooth 60 (Eliot, 2026-12-25) and has nothing to do with a computer's: cheap edge smoothing in the final picture instead of 4x, simpler shine.
const phoneLow = () => PHONE && settings.quality === 'low', phone60 = () => !settings.battery;
// Battery saver: 30 pictures a second in a match instead of 60. Its own setting, whatever the quality (Eliot); on to begin with.

// =====================================================================  weapons
// Two guns per category; you carry one primary and one pistol. Everything a gun does is in its row here:
//   mode   auto · semi (a shot per pull) · bolt (work the bolt after each shot) · spin (barrels spin up first) ·
//          charge (tap, or hold for `charge` s and let go for one huge shot)
//   zones  damage by body part, for the snipers only (others: body, or `head` on the head)
//   move / adsTime / swap: how fast you walk with it, raise the sights, and pull it out
//   bounces: pellets come off walls this many times, keeping `keep` of their damage each time
//   heat   no magazine: `mag` shots from cold fill the heat bar. Hotter is faster (`interval` -> `hot`); it cools `cool` s after the last shot,
//          all the way in `coolT` s. The reload key lets the heat out in `reload` s; at the top it locks for `empty` s
//   dual   one in each hand, firing in turn; no sights, so aiming only pulls them together
//   ideal / reach: the distance a sensible player fights at, and how far they still take the fight (bots use these)
const rgb = (r, g, b) => new THREE.Color(r, g, b);
const WEAPONS = {
  rifle: { cat: 'ar', name: 'VX-9 PULSE RIFLE', short: 'VX-9', dmg: 24, head: 1.5, interval: 0.085, mode: 'auto', mag: 32, reserve: 192, reload: 1.9, empty: 2.35, pellets: 1,
    hip: 2.2, ads: 0.25, range: 150, fall0: 35, fall1: 90, minScale: 0.75, kickP: 0.38, kickY: 0.18, punch: 0.7, adsFov: 62, move: 1, adsTime: 0.17, swap: 0.35, ideal: 18, reach: 30, burst: 45,
    tracer: rgb(0.1, 0.9, 1), width: 0.014, sound: 'rifle', blurb: 'Fast, steady, good at everything.' },
  kodiak: { cat: 'ar', name: 'KODIAK BATTLE RIFLE', short: 'KODIAK', dmg: 34, head: 1.4, interval: 0.155, mode: 'auto', mag: 25, reserve: 150, reload: 2.2, empty: 2.75, pellets: 1,
    hip: 2.8, ads: 0.2, range: 170, fall0: 38, fall1: 85, minScale: 0.76, kickP: 0.95, kickY: 0.36, punch: 1.05, adsFov: 58, move: 0.97, adsTime: 0.22, swap: 0.4, ideal: 21, reach: 36, burst: 40,
    tracer: rgb(1, 0.62, 0.12), width: 0.018, sound: 'kodiak', blurb: 'Slow and heavy. Three hits kill, but it kicks and every miss costs you.' },
  ember: { cat: 'ar', name: 'EMBER HEAT RIFLE', short: 'EMBER', dmg: 22, head: 1.5, interval: 0.1, hot: 0.062, mode: 'auto', heat: true, cool: 0.4, coolT: 2.3, mag: 28, reserve: 999, reload: 2.7, empty: 2.7, pellets: 1,
    hip: 2.4, ads: 0.28, range: 140, fall0: 32, fall1: 80, minScale: 0.74, kickP: 0.36, kickY: 0.2, punch: 0.68, adsFov: 62, move: 1, adsTime: 0.18, swap: 0.35, ideal: 17, reach: 30, burst: 45,
    tracer: rgb(1, 0.17, 0.03), width: 0.016, sound: 'ember', blurb: 'No magazine: it runs on heat. The hotter it gets, the faster it fires, until it locks. No reload: let it cool.' },
  wasp: { cat: 'smg', name: 'WASP-7 SMG', short: 'WASP-7', dmg: 18, head: 1.35, interval: 0.055, mode: 'auto', mag: 34, reserve: 238, reload: 1.6, empty: 2, pellets: 1,
    hip: 1.9, ads: 0.6, range: 90, fall0: 11, fall1: 26, minScale: 0.5, kickP: 0.3, kickY: 0.26, punch: 0.5, adsFov: 72, move: 1.06, adsTime: 0.12, swap: 0.28, ideal: 9, reach: 20, burst: 22,
    tracer: rgb(1, 0.85, 0.1), width: 0.011, sound: 'wasp', blurb: 'Shreds up close, tickles past 15 metres.' },
  hornet: { cat: 'smg', name: 'HORNET SMG', short: 'HORNET', dmg: 26, head: 1.35, interval: 0.095, mode: 'auto', mag: 30, reserve: 210, reload: 1.75, empty: 2.2, pellets: 1,
    hip: 2, ads: 0.4, range: 110, fall0: 18, fall1: 42, minScale: 0.58, kickP: 0.42, kickY: 0.2, punch: 0.65, adsFov: 68, move: 1.04, adsTime: 0.14, swap: 0.3, ideal: 13, reach: 26, burst: 30,
    tracer: rgb(0.55, 1, 0.15), width: 0.013, sound: 'hornet', blurb: 'The steady SMG: hits harder and reaches further.' },
  gemini: { cat: 'smg', name: 'GEMINI TWIN SMG', short: 'GEMINI', dmg: 18, head: 1.3, interval: 0.045, mode: 'auto', dual: true, mag: 48, reserve: 288, reload: 2.6, empty: 2.9, pellets: 1,
    hip: 2.4, ads: 1.2, range: 70, fall0: 12, fall1: 28, minScale: 0.5, kickP: 0.18, kickY: 0.22, punch: 0.45, adsFov: 90, move: 1.08, adsTime: 0.13, swap: 0.36, ideal: 6, reach: 15, open: 26, burst: 20,
    tracer: rgb(0.45, 0.3, 1), width: 0.011, sound: 'gemini', blurb: 'One in each hand, firing in turn. No sights: aiming pulls them together. Get close.' },
  scatter: { cat: 'shotgun', name: 'ARC-12 SCATTER', short: 'ARC-12', dmg: 16, head: 1.25, interval: 0.7, mode: 'semi', mag: 6, reserve: 36, reload: 2.4, pellets: 9, shells: true,
    hip: 3.6, ads: 2.1, range: 50, fall0: 11, fall1: 30, minScale: 0.42, kickP: 2.4, kickY: 0.6, punch: 1.6, adsFov: 74, move: 1.04, adsTime: 0.17, swap: 0.35, ideal: 7, reach: 14, open: 16, aimAt: 0.75, pump: true,
    tracer: rgb(1, 0.42, 0.08), width: 0.011, sound: 'shotgun', blurb: 'Pump-action. One shot up close.' },
  rebound: { cat: 'shotgun', name: 'REBOUND RICOCHET GUN', short: 'REBOUND', dmg: 12, head: 1.2, interval: 0.38, mode: 'semi', mag: 8, reserve: 48, reload: 2.4, pellets: 8, shells: true, bounces: 2, keep: 0.7,
    hip: 3.2, ads: 1.5, range: 60, fall0: 18, fall1: 40, minScale: 0.35, kickP: 1.5, kickY: 0.5, punch: 1.3, adsFov: 74, move: 1.05, adsTime: 0.17, swap: 0.35, ideal: 8, reach: 17, open: 18, aimAt: 0.75, pump: true,
    tracer: rgb(0.85, 0.2, 1), width: 0.014, sound: 'rebound', blurb: 'Glowing pellets bounce off walls twice. Hit people round corners.' },
  bastion: { cat: 'lmg', name: 'BASTION LMG', short: 'BASTION', dmg: 28, head: 1.35, interval: 0.11, mode: 'auto', mag: 80, reserve: 240, reload: 4.2, empty: 4.8, pellets: 1,
    hip: 3.4, ads: 0.24, range: 170, fall0: 45, fall1: 100, minScale: 0.8, kickP: 0.42, kickY: 0.2, punch: 0.75, adsFov: 62, move: 0.93, adsTime: 0.34, swap: 0.6, ideal: 24, reach: 48, burst: 60,
    tracer: rgb(0.2, 0.55, 1), width: 0.018, sound: 'bastion', blurb: '80 rounds of steady fire. Slow to aim, very slow to reload.' },
  cyclone: { cat: 'lmg', name: 'CYCLONE ROTARY GUN', short: 'CYCLONE', dmg: 20, head: 1.25, interval: 0.055, mode: 'spin', spinUp: 0.95, braced: true, mag: 150, reserve: 300, reload: 5, empty: 5, pellets: 1,
    hip: 3, ads: 1.3, range: 130, fall0: 28, fall1: 70, minScale: 0.6, kickP: 0.2, kickY: 0.2, punch: 0.42, adsFov: 80, move: 0.92, adsTime: 0.36, swap: 0.7, ideal: 18, reach: 36, burst: 60,
    tracer: rgb(1, 0.2, 0.32), width: 0.015, sound: 'cyclone', blurb: 'The barrels must spin up first. Then nothing kills faster. No sights: aiming tightens the spread and keeps them spinning.' },
  longbow: { cat: 'sniper', name: 'LONGBOW SNIPER', short: 'LONGBOW', dmg: 140, head: 1.5, zones: { chest: 1, torso: 1, arm: 0.55, leg: 0.55 }, interval: 1.3, mode: 'bolt', mag: 5, reserve: 30, reload: 2.7, empty: 3.3, pellets: 1,
    hip: 6, ads: 0, range: 300, fall0: 45, fall1: 110, minScale: 0.6, kickP: 3.2, kickY: 0.5, punch: 2, adsFov: 20, scope: 'full', move: 0.94, adsTime: 0.36, swap: 0.55, ideal: 38, reach: 95, aimAt: 0.74,
    tracer: rgb(0.75, 0.95, 1), width: 0.03, sound: 'longbow', blurb: 'Bolt-action. Any body or head hit kills; arms and legs do not.' },
  lancer: { cat: 'sniper', name: 'LANCER MARKSMAN RIFLE', short: 'LANCER', dmg: 70, head: 2, zones: { chest: 1.6, torso: 1, arm: 0.75, leg: 0.75 }, interval: 0.3, mode: 'semi', mag: 12, reserve: 72, reload: 2.1, empty: 2.6, pellets: 1,
    hip: 4.2, ads: 0.04, range: 260, fall0: 25, fall1: 80, minScale: 0.65, kickP: 1.9, kickY: 0.4, punch: 1.3, adsFov: 34, scope: 'gun', move: 0.97, adsTime: 0.27, swap: 0.45, ideal: 30, reach: 75, aimAt: 0.84,
    tracer: rgb(0.2, 1, 0.75), width: 0.022, sound: 'lancer', blurb: 'Semi-auto. Upper chest or head kills in one, anywhere else takes two.' },
  sidearm: { cat: 'pistol', name: 'P-20 SIDEARM', short: 'P-20', dmg: 28, head: 1.4, interval: 0.09, botGap: 0.12, mode: 'semi', mag: 15, reserve: 90, reload: 1.4, empty: 1.75, pellets: 1,
    hip: 1.8, ads: 0.4, range: 90, fall0: 14, fall1: 36, minScale: 0.55, kickP: 0.75, kickY: 0.3, punch: 0.8, adsFov: 74, move: 1.06, adsTime: 0.11, swap: 0.2, ideal: 10, reach: 22,
    tracer: rgb(0.4, 0.75, 1), width: 0.012, sound: 'sidearm', blurb: 'As fast as you can click. Out in a blink.' },
  judge: { cat: 'pistol', name: 'JUDGE HAND CANNON', short: 'JUDGE', dmg: 40, head: 1.4, interval: 0.22, botGap: 0.3, mode: 'charge', charge: 0.7, chargeDmg: 120, chargeCost: 2, mag: 6, reserve: 36, reload: 1.8, empty: 2.2, pellets: 1,
    hip: 2, ads: 0.2, range: 120, fall0: 18, fall1: 50, minScale: 0.6, kickP: 2, kickY: 0.4, punch: 1.3, adsFov: 72, move: 1.04, adsTime: 0.15, swap: 0.28, ideal: 12, reach: 28, aimAt: 0.78,
    tracer: rgb(1, 0.1, 0.55), width: 0.02, sound: 'judge', blurb: 'Tap to shoot, or hold to charge one huge shot that kills. They can hear it hum.' },
};
// The last step of Gun Game: charged gauntlets. Not a gun you can pick: loops over WEAPONS don't see it, `WEAPONS.fists` does. reach / lunge: metres; from, to: when a punch lands (s).
const FISTS = { id: 'fists', slot: 'fists', cat: 'fists', fists: true, name: 'FISTS', short: 'FISTS', dmg: 55, head: 1, interval: 0.42, mode: 'fists', auto: true, mag: 1, reserve: 1, reload: 1, empty: 1, pellets: 1, hip: 0, ads: 0, range: 2.4, fall0: 9, fall1: 10, minScale: 1,
  kickP: 0, kickY: 0, punch: 0.4, adsFov: 90, move: 1.19, adsTime: 0.2, swap: 0.35, ideal: 1.2, reach: 2.3, lunge: 4, from: 0.1, to: 0.24, burst: 5, tracer: rgb(0.25, 0.8, 1), trim: rgb(0.45, 0.85, 1), width: 0.01, sound: 'melee', blurb: 'Charged gauntlets. Two punches kill.' };
Object.defineProperty(WEAPONS, 'fists', { value: FISTS, enumerable: false });
for (const id in WEAPONS) { const w = WEAPONS[id]; w.id = id; w.slot = w.cat === 'pistol' ? 'pistol' : 'primary'; w.auto = w.mode === 'auto' || w.mode === 'spin';
  w.trim = w.tracer.clone().lerp(rgb(1, 1, 1), 0.18); }   // trim: its colour in menus
const CATEGORIES = [['ar', 'Assault rifles'], ['smg', 'SMGs'], ['shotgun', 'Shotguns'], ['lmg', 'Machine guns'], ['sniper', 'Snipers'], ['pistol', 'Pistols']];
// What you spawn with: your saved picks (a gun that no longer exists, or in the wrong slot, falls back).
function loadoutGuns() {
  const pick = (id, slot, or) => (WEAPONS[id] && WEAPONS[id].slot === slot ? WEAPONS[id] : WEAPONS[or]);
  return [pick(settings.primary, 'primary', 'rifle'), pick(settings.pistol, 'pistol', 'sidearm')];
}

// =====================================================================  maps
// Legend: . floor  # wall 5m  H tower 9m  P platform 2.5m  m mid cover 1.9m  c low cover 1.05m  W window (floor to ceiling)
// L neon pylon  j jump pad  ~ open void  a Vanguard spawn  b Syndicate spawn
// Every map is the same under a 180° turn, so both teams get the same layout.
// Optional, for maps with height or partly under a roof (same size as `rows`):
//   floor: how high each cell's floor is. '.' 0 · 1-4 up by 1.25 m each · a-d down by 1.25 m each · ^ v < > a ramp that climbs that way (north, south,
//          west, east) from the cell behind its run to the cell past it; at most 1.25 m a cell. Nothing solid may stand on a ramp.
//   roof:  '.' open sky · 1-5 how high the roof's underside is, measured from 0 (not from the floor), see ROOF_H (roofH: { ... } on the map changes them). Walls under a roof reach up to it.
//   theme: which looks (THEMES in 02_render.js), corners: how its blocks are cut (as CORNERS), shape(b, tools): its own block shapes.
// More maps: MAP_FILES, filled by the 00m_*.js files.
const FLOOR_LV = { 1: 1.25, 2: 2.5, 3: 3.75, 4: 5, a: -1.25, b: -2.5, c: -3.75, d: -5 }, RAMPS = { '^': [0, -1], v: [0, 1], '<': [-1, 0], '>': [1, 0] };
const ROOF_H = { 1: 3.5, 2: 5, 3: 7, 4: 9, 5: 12 }, ROOF_T = 0.6;   // ROOF_T: how thick a roof is
const MAPS = {
  skydock: {
    name: 'Skydock 9', title: 'SKYDOCK 9 · YEAR 3000',
    blurb: 'An orbital landing platform floating above the megacity.',
    ceiling: Infinity, indoor: false, laneX: 18,
    // Intro pens: squad slots (grid x), row, and barrier walls [gx1, gy1, gx2, gy2] for Vanguard (Syndicate is mirrored).
    start: { gx: [7.4, 5.9, 8.9, 10.3], gy: 25.9, back: [[6.65, 26.7], [9.6, 26.7]] }, pen: [[5, 25, 11, 25], [5, 25, 5, 27]],
    // Syndicate's pen is the mirror of Vanguard's nudged by this many cells, so the two pens have no line of sight
    // to each other before GO (checked from every point inside your pen).
    enemyShift: [0.5, 0.3],
    banners: { y: 7.6, w: 14, h: 3.5, xs: [-18, 18] },
    // Hardpoint hills, in rotation order: grid cell rects [x1, y1, x2, y2] (inclusive). Pairs mirror each other.
    breach: { core: [20, 4], from: [17, 14], sides: true, gates: 2 }, demo: [[13, 8], [24, 16], [17, 15]], dom: [{ name: 'A', r: [11, 19, 14, 22] }, { name: 'B', r: [16, 14, 19, 16] }, { name: 'C', r: [13, 5, 16, 8] }],
    hills: [{ name: 'West Hangar', r: [2, 11, 6, 16] }, { name: 'North Ring', r: [9, 8, 18, 11] }, { name: 'East Hangar', r: [21, 11, 25, 16] }, { name: 'South Ring', r: [9, 16, 18, 19] }],
    rows: [
      '############################',
      '#..........#....#..........#',
      '#..HH...b..#....#..b...HH..#',
      '#..HH..........L.......HH..#',
      '#.......b...cc...b.........#',
      '#.c..mm.....##.......mm..c.#',
      '#.c..........jj..........c.#',
      '#....PPPP..#.......PPPP....#',
      '#..m.PPPP..#m..m...PPPPj.m.#',
      '#..m....###......###.......#',
      '#m....L..HH...#....HH......#',
      '#........HH...#c...HH...L..#',
      '#..c..##....~~~~....#...c..#',
      '#.....m.....~~~~.....m..##.#',
      '#.##..m.....~~~~.....m.....#',
      '#..c...#....~~~~....##..c..#',
      '#..L...HH...c#...HH........#',
      '#......HH....#...HH..L....m#',
      '#.......###......###....m..#',
      '#.m.jPPPP...m..m#..PPPP.m..#',
      '#....PPPP.......#..PPPP....#',
      '#.c..........jj..........c.#',
      '#.c..mm.......##.....mm..c.#',
      '#.........a...cc...a.......#',
      '#..HH.......L..........HH..#',
      '#..HH...a..#....#..a...HH..#',
      '#..........#....#..........#',
      '############################',
    ],
  },
  spire: {
    name: 'Spire 31', title: 'SPIRE 31 · OVERLOOKING SKYDOCK 9',
    blurb: 'Floor 212 of a megatower: three lanes through glass-walled offices, Skydock 9 hanging in the sky outside.',
    ceiling: 5, indoor: true, laneX: 25,
    start: { gx: [3.9, 2.4, 5.4, 6.6], gy: 28.6, back: [[3.1, 29.6], [6.0, 29.6]] }, pen: [[1, 27, 7, 27], [7, 27, 7, 30]],
    crane: [[18.8, 27.4], [9.2, 26.8]],   // intro: along the open south hall to the squad, clear of lamps and pillars
    // Menu background: a slow loop through all three lanes and both spawn rooms (grid coords).
    tour: [[10.5, 26.8], [12.5, 21.5], [7.5, 19], [7.5, 11], [7.5, 9.5], [4.4, 9.5], [4.4, 3.5], [11, 2.5], [17.4, 3.5], [17.4, 9.5], [17.4, 21.5], [13.5, 21.5], [12.5, 24.5]],   // intro fly-through: down the middle lane, through the spawn-room door
    banners: { y: 3.1, w: 10, h: 2.4, xs: [-14, 14] },
    breach: { core: [11, 3], from: [9, 15], gates: 2 }, demo: [[6, 8], [18, 14], [9, 14]], dom: [{ name: 'A', r: [9, 24, 12, 26] }, { name: 'B', r: [8, 13, 13, 17] }, { name: 'C', r: [9, 4, 12, 6] }],
    hills: [{ name: 'Atrium', r: [7, 13, 14, 17] }, { name: 'West Lane', r: [1, 11, 4, 19] }, { name: 'North Offices', r: [6, 6, 15, 9] }, { name: 'East Lane', r: [17, 11, 20, 19] }, { name: 'South Offices', r: [6, 21, 15, 24] }],
    rows: [
      '######################',
      'W....................W',
      'W..mm.........b......W',
      'W..........b.........W',
      'W...c....c....c......W',
      'W....#.##....##.#....W',
      'W....#..........#....W',
      'W.m..#..c....c..#..m.W',
      'W....#..........#....W',
      'W.........cc.........W',
      'W....#..........#....W',
      'W..m.#..mm..mm..#.m..W',
      'W....#..........#....W',
      'W....#....##....#....W',
      'W.c..#....##....#..c.W',
      'W.........##.........W',
      'W.c..#....##....#..c.W',
      'W....#....##....#....W',
      'W....#..........#....W',
      'W..m.#..mm..mm..#.m..W',
      'W....#..........#....W',
      'W.........cc.........W',
      'W....#..........#....W',
      'W.m..#..c....c..#..m.W',
      'W....#..........#....W',
      'W....#.##....##.#....W',
      'W......c....c....c...W',
      'W.........a..........W',
      'W......a.........mm..W',
      'W....................W',
      '######################',
    ],
  },
  zenith: {
    name: 'Zenith Station', short: 'Zenith', title: 'ZENITH STATION · IN ORBIT ABOVE SKYDOCK 9',
    blurb: 'A broken orbital station: long outer spines, a tight reactor core, and two islands you can only reach by jumping.',
    ceiling: Infinity, indoor: false, space: true, laneX: 28,
    jumps: true,       // bots may cross open void by jumping (JUMP_LINKS)
    voidR: 1,          // much of the station is near an edge, so "near the void" means the next cell only
    // No respawning on the two jump-only islands: cell rects [x1, y1, x2, y2].
    noSpawn: [[7, 24, 11, 28], [22, 9, 26, 13]],
    shadow: 82, orbit: [70, 30],
    start: { gx: [9.4, 7.9, 10.9, 12.3], gy: 35.2, back: [[8.6, 36.3], [11.6, 36.3]] }, pen: [[6, 34, 14, 34], [14, 34, 14, 37]],
    banners: { y: 7.6, w: 14, h: 3.5, xs: [-18, 18] },
    breach: { core: [22, 4], from: [16.5, 17], gates: 3 }, demo: [[8, 11], [30, 17], [14, 18]], dom: [{ name: 'A', r: [14, 31, 17, 33] }, { name: 'B', r: [14, 17, 19, 20] }, { name: 'C', r: [16, 4, 19, 6] }],
    hills: [{ name: 'Reactor Core', r: [13, 15, 20, 22] }, { name: 'West Island', r: [7, 24, 11, 28] }, { name: 'North Habitat', r: [7, 8, 11, 12] }, { name: 'East Island', r: [22, 9, 26, 13] }, { name: 'South Habitat', r: [22, 25, 26, 29] }],
    rows: [
      '~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~',
      '~~~~~~.b.........b..........~~~~~~',
      '~~~~~~.....m..H....H...b.b..~~~~~~',
      '~~~~~~..HH..b...PP..........~~~~~~',
      '~L......HH.....jPP..m...c.......L~',
      '~....c......##......##....##.....~',
      '~.................c..............~',
      '~..c.~#.##.##~~L...~~~~~~~~~~..c.~',
      '~...m~#..#..#~~....~~~~~~~~~~....~',
      '~....~#m...c#~~....~~~.c...~~m...~',
      '~............~~..c.~~~.....~~....~',
      '~.c......#..#~~....~~~..P.c~~.c..~',
      '~....~#..#..#~~.c..~~~..P..~~....~',
      '~m...~#######~~....~~~m....~~....~',
      '~....~~~~~~~####..####~~~~~~~....~',
      '~..c.~~~~~~~#c......m#~~~~~~~...c~',
      '~....~~~~~~~#..#..##.#~~~~~~~....~',
      '~....~~~~~~~#.c......#~~~~~~~...m~',
      '~.......c.......HH...............~',
      '~...............HH.......c.......~',
      '~m...~~~~~~~#......c.#~~~~~~~....~',
      '~....~~~~~~~#.##..#..#~~~~~~~....~',
      '~c...~~~~~~~#m......c#~~~~~~~.c..~',
      '~....~~~~~~~####..####~~~~~~~....~',
      '~....~~....m~~~....~~#######~...m~',
      '~....~~..P..~~~..c.~~#..#..#~....~',
      '~..c.~~c.P..~~~....~~#..#......c.~',
      '~....~~.....~~~.c..~~............~',
      '~...m~~...c.~~~....~~#c...m#~....~',
      '~....~~~~~~~~~~....~~#..#..#~m...~',
      '~.c..~~~~~~~~~~...L~~##.##.#~.c..~',
      '~..............c.................~',
      '~.....##....##......##......c....~',
      '~L.......c...m..PPj.....HH......L~',
      '~~~~~~..........PP...a..HH..~~~~~~',
      '~~~~~~..a.a...H....H..m.....~~~~~~',
      '~~~~~~..........a.........a.~~~~~~',
      '~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~',
    ],
  },
};
Object.assign(MAPS, MAP_FILES);
// The active map can be swapped in place (no page reload), so everything map-dependent is rebuilt by setMapData().
// settings.map: the next match's. MAP_ID: what is built at the moment, in the menu the staging area (PLACES.bay). Test pages start on the map itself (`window.__mapFirst`, tests/_harness.py).
settings.map = MAPS[settings.map] ? settings.map : 'skydock';   // a link or an old setting may name one that doesn't exist
let MAP_ID = window.__mapFirst ? settings.map : 'bay', MAP_DEF = MAPS[MAP_ID] || PLACES[MAP_ID];
const CELL = 3;
const HEIGHTS = { '#': 5, W: 5, H: 9, P: 2.5, m: 1.9, c: 1.05, L: 6.5 };
const MAP = {
  rows: MAP_DEF.rows, w: MAP_DEF.rows[0].length, h: MAP_DEF.rows.length, ceiling: MAP_DEF.ceiling,
  at(x, y) { return x < 0 || y < 0 || x >= this.w || y >= this.h ? '#' : this.rows[y][x]; },
  walkable(x, y) { const c = this.at(x, y); return c === '.' || c === 'a' || c === 'b' || c === 'j'; },
  hasFloor(x, y) { return this.at(x, y) !== '~' && x >= 0 && y >= 0 && x < this.w && y < this.h; },
  // h: metres above the floor there.
  toWorld(x, y, h = 0, out = V3()) { if (this.T && x >= 0 && y >= 0 && x < this.w && y < this.h) h += this.T.b[y * this.w + x] || 0; return out.set((x - this.w / 2 + 0.5) * CELL, h, (y - this.h / 2 + 0.5) * CELL); },
  gx(wx) { return wx / CELL + this.w / 2; },
  gy(wz) { return wz / CELL + this.h / 2; },
  cellOf(p) { return [Math.floor(this.gx(p.x)), Math.floor(this.gy(p.z))]; },
  floorUnder(x, z) { return this.hasFloor(Math.floor(this.gx(x)), Math.floor(this.gy(z))); },
  T: null,   // height and roofs (buildTerrain), or null on a flat map without its own roofs
  // How high the floor is there (0 on flat maps, and over the void); how high the underside of the roof is.
  floorAt(x, z) { const T = this.T; if (!T) return 0; const cx = Math.floor(this.gx(x)), cy = Math.floor(this.gy(z)); return cx < 0 || cy < 0 || cx >= this.w || cy >= this.h ? 0 : planeAt(T, cy * this.w + cx, cx, cy, x, z); },
  roofAt(x, z) { const T = this.T; if (!T) return this.ceiling; const cx = Math.floor(this.gx(x)), cy = Math.floor(this.gy(z)); return cx < 0 || cy < 0 || cx >= this.w || cy >= this.h ? Infinity : T.roof[cy * this.w + cx]; },
  // From a cell to the one beside it: 1 walk, 2 only down (a ledge you can drop off), 0 no.
  pass(x, y, dx, dy) { const T = this.T; return T ? T.pass[(y * this.w + x) * 4 + (dx > 0 ? 0 : dx < 0 ? 1 : dy > 0 ? 2 : 3)] : 1; },
  get low() { return this.T ? this.T.low : 0; }, get high() { return this.T ? this.T.high : 0; },   // lowest and highest floor
};
const planeAt = (T, i, cx, cy, x, z) => T.b[i] + T.sx[i] * (x - (cx - MAP.w / 2 + 0.5) * CELL) + T.sz[i] * (z - (cy - MAP.h / 2 + 0.5) * CELL);
// A spot h metres above the floor at x, z.
const atFloor = (x, h, z) => V3(x, MAP.floorAt(x, z) + h, z);
// Fell off the map? (Below the floor nothing blocks a line of sight, so nobody fallen may count as seen.)
const fallen = e => e.pos.y < MAP.low - 1.5;
function buildTerrain() {
  const D = MAP_DEF, W = MAP.w, H = MAP.h, N = W * H; MAP.T = null; if (!D.floor && !D.roof) return;
  const T = { b: new Float32Array(N), sx: new Float32Array(N), sz: new Float32Array(N), roof: new Float32Array(N).fill(Infinity), pass: new Uint8Array(N * 4), low: 0, high: 0, top: 0 };
  const f = (x, y) => (D.floor && x >= 0 && y >= 0 && x < W && y < H ? D.floor[y][x] : '.'), roofH = { ...ROOF_H, ...D.roofH };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, c = f(x, y), d = RAMPS[c]; if (D.roof && D.roof[y][x] !== '.') T.roof[i] = roofH[D.roof[y][x]];
    if (!d) { T.b[i] = FLOOR_LV[c] || 0; continue; }
    let n = 1, k = 0; while (f(x - d[0] * (k + 1), y - d[1] * (k + 1)) === c) k++; n += k; let a = 0; while (f(x + d[0] * (a + 1), y + d[1] * (a + 1)) === c) a++; n += a;
    const lo = FLOOR_LV[f(x - d[0] * (k + 1), y - d[1] * (k + 1))] || 0, hi = FLOOR_LV[f(x + d[0] * (a + 1), y + d[1] * (a + 1))] || 0, rise = (hi - lo) / n;
    T.b[i] = lo + rise * (k + 0.5); T.sx[i] = rise / CELL * d[0]; T.sz[i] = rise / CELL * d[1];
  }
  MAP.T = T;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { if (!MAP.hasFloor(x, y)) continue; const i = y * W + x; T.low = Math.min(T.low, T.b[i]); T.high = Math.max(T.high, T.b[i]); if (T.roof[i] < 1e3) T.top = Math.max(T.top, T.roof[i] + ROOF_T);
    [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([dx, dy], k) => { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= W || Y >= H || !MAP.hasFloor(X, Y)) return;
      const px = (x - W / 2 + 0.5 + dx / 2) * CELL, pz = (y - H / 2 + 0.5 + dy / 2) * CELL, up = [-1.4, 1.4].map(s => planeAt(T, Y * W + X, X, Y, px + s * Math.abs(dy), pz + s * Math.abs(dx)) - planeAt(T, i, x, y, px + s * Math.abs(dy), pz + s * Math.abs(dx)));
      T.pass[i * 4 + k] = Math.max(...up.map(Math.abs)) <= 0.3 ? 1 : Math.max(...up) <= 0.3 && Math.min(...up) >= -3.9 ? 2 : 0; }); }
  T.top = Math.max(T.top, T.high);
}

// Collision boxes for every solid cell.
const BLOCKS = [];
const SPAWNS = [[], []];
const PADS = [];
// Places where a sprint jump (1-2 cells of void) or a double jump (3 cells) crosses open void: cell index -> [{ to, n }].
// Straight across only, with a cell to run up from and a cell to spare behind the landing.
// Links with `box` go over a box instead ('c' low cover: jump; 'm' tall: double jump), on every map.
const JUMP_LINKS = new Map();
const SLOPE = 0.32;   // how much is cut off the top edges of a sloped case (m)
// Cut blocks: a block's box can have pieces cut off, so a map isn't all squares. b.cut = planes [nx, ny, nz, d]:
// solid only where nx*x + ny*y + nz*z <= d. Movement, bullets, grenades, sight, shadows, the minimap and the models all use them.
// b.corners: rounded or cut corners [{ sx, sz, R, n }] (n flat facets over a quarter circle of radius R). Pieces are only ever taken off,
// so every path through the grid stays open. b.sloped: only cut higher up (for feet it's still the whole box). b.pod: cover drawn from its outline.
// Every map gets this. Its style follows from the kind of map: dock (rounded, industrial), office (smooth round columns), space (angular hull plates).
const mapStyle = (d = MAP_DEF) => d.theme || (d.space ? 'space' : d.indoor ? 'office' : 'dock');
const ROUND = { old: false };   // old: the coarser curves from before, to compare
const CORNERS = {   // [R, n] by kind of block; end: a wall that ends here
  dock: { H: [1.5, 4], P: [1.1, 3], '#': [0.9, 1], end: [1.3, 4] },
  office: { H: [1.4, 5], P: [1.1, 4], '#': [1.2, 5], end: [1.4, 6], m: [1.2, 5], mm: [0.9, 4], c: [0.7, 4] },
  space: { H: [1.1, 1], P: [1, 1], '#': [1, 1], end: [1.4, 2], m: [0.703, 1] },
};
// What the looks put on top of walls and towers (rounded roofs, pipes, domes): heights every 20 cm, filled in from the models (roofTops in 02m_models.js).
// Without it you sank into them (Eliot, 2026-12-26). Only for feet up there; shots and sight still use the plain blocks.
const TOPS = { on: false, low: 1e9, h: null, w: 0, d: 0, N: 15 };
let OVERHEAD = [];   // blocks that hang over open floor (`over`), your head stops at them
const BLOCK_AT = new Map(), NEAR_BLOCKS = new Map();   // per cell: its block; the blocks round it (blocksNear)
const cornerPts = (b, c) => { const cx = (c.sx > 0 ? b.maxx : b.minx) - c.sx * c.R, cz = (c.sz > 0 ? b.maxz : b.minz) - c.sz * c.R; return Array.from({ length: c.n + 1 }, (_, i) => { const a = i / c.n * Math.PI / 2; return [cx + c.sx * c.R * Math.cos(a), cz + c.sz * c.R * Math.sin(a)]; }); };
function shapeBlocks() {
  NEAR_BLOCKS.clear(); BLOCK_AT.clear(); for (const b of BLOCKS) BLOCK_AT.set(b.cy * MAP.w + b.cx, b);
  const style = mapStyle(), Q = MAP_DEF.corners || CORNERS[style] || CORNERS.dock, open = (x, y) => !'#WHP'.includes(MAP.at(x, y));
  // Corners that are round (3 steps or more) are made of 8, so the curve looks smooth. One or two steps are meant to be edges (ship armour, rock): they stay (Eliot, 2026-12-26).
  const cutCorners = (b, [R, n], ok) => {
    if (n > 2 && !ROUND.old) n = Math.max(n, 8);
    b.corners = []; for (const sx of [1, -1]) for (const sz of [1, -1]) if (ok(sx, sz)) b.corners.push({ sx, sz, R, n });
    if (!b.corners.length) { b.corners = null; return; }
    b.cut = b.corners.flatMap(c => { const v = cornerPts(b, c); return v.slice(1).map((q, i) => { const a = (i + 0.5) / c.n * Math.PI / 2, nx = c.sx * Math.cos(a), nz = c.sz * Math.sin(a); return [nx, 0, nz, nx * q[0] + nz * q[1]]; }); });
  };
  for (const b of BLOCKS) {
    const { cx: x, cy: y, kind: k } = b, p = MAP.toWorld(x, y), pick = Math.min(y * MAP.w + x, (MAP.h - 1 - y) * MAP.w + MAP.w - 1 - x) * 3 % 5;   // pick: the same for a cell and the one opposite it
    const next = (dx, dy) => MAP.at(x + dx, y + dy) === k, alone = !next(1, 0) && !next(-1, 0) && !next(0, 1) && !next(0, -1);
    if (MAP_DEF.shape?.(b, { Q, x, y, p, pick, next, alone, open, cutCorners })) continue;   // a map's own shapes; return true when it has decided this block
    if (k === '#' || k === 'H' || k === 'P') cutCorners(b, k === '#' && [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([a, c]) => open(x + a, y + c)).length >= 3 ? Q.end : Q[k], (sx, sz) => open(x + sx, y) && open(x, y + sz));
    else if (style === 'dock' && k === 'm' && alone && (x * 5 + y * 3) % 5 < 3) {   // a round tank
      b.tank = true; b.cut = Array.from({ length: 16 }, (_, i) => { const a = (i + 0.5) / 16 * Math.PI * 2, nx = Math.cos(a), nz = Math.sin(a); return [nx, 0, nz, nx * p.x + nz * p.z + 1.2 * Math.cos(Math.PI / 16)]; });
    } else if (style === 'dock' && k === 'c' && (y * 5 + (MAP.at(x - 1, y) === 'c' ? x - 1 : x) * 3) % 5 < 2) {   // a concrete barrier, narrower towards the top
      const h = b.maxy, base = 0.36, top = 0.16, l = Math.hypot(h, base - top); b.barrier = b.sloped = true; b.minz = p.z - base; b.maxz = p.z + base;
      b.cut = [1, -1].map(s => [0, (base - top) / l, s * h / l, (s * p.z * h + base * h) / l]);
    } else if (style === 'office' && (k === 'm' || k === 'c')) { b.pod = true; cutCorners(b, k === 'm' && !alone ? Q.mm : Q[k], (sx, sz) => !next(sx, 0) && !next(0, sz)); }   // round pods, curved desks
    else if (style === 'space' && k === 'm' && alone && pick < 4) { b.pod = true; cutCorners(b, Q.m, () => true); }   // an eight-sided cargo pod
    else if (style === 'space' && k === 'c' && pick < 3) {   // a case with its top edges cut off at 45 degrees
      const S = Math.SQRT1_2, e = SLOPE; b.pod = b.sloped = true; b.cut = [[1, 0, b.maxx], [-1, 0, -b.minx], [0, 1, b.maxz], [0, -1, -b.minz]].map(([nx, nz, d]) => [nx * S, S, nz * S, (d + b.maxy - e) * S]);
    }
  }
}
// The outline of a block seen from above, going round it once: [[x, z], ...].
function blockPoly(b) {
  if (b.poly) return b.poly;   // a map's own outline (its shape())
  if (b.tank) { const x = (b.minx + b.maxx) / 2, z = (b.minz + b.maxz) / 2; return Array.from({ length: 16 }, (_, i) => [x + 1.2 * Math.cos(i / 8 * Math.PI), z + 1.2 * Math.sin(i / 8 * Math.PI)]); }
  return [[1, 1], [-1, 1], [-1, -1], [1, -1]].flatMap(([sx, sz]) => { const c = b.corners?.find(q => q.sx === sx && q.sz === sz); if (!c) return [[sx > 0 ? b.maxx : b.minx, sz > 0 ? b.maxz : b.minz]]; const v = cornerPts(b, c); return sx * sz > 0 ? v : v.reverse(); });
}
// Is a round body (radius r) at x, z clear of a block because of its cut-off corners?
function cutClear(b, x, z, r) { for (const q of b.cut) if (!q[1] && q[0] * x + q[2] * z - q[3] >= r) return true; return false; }
function setMapData(id) {
  MAP_ID = MAPS[id] || PLACES[id] ? id : 'skydock'; MAP_DEF = MAPS[MAP_ID] || PLACES[MAP_ID];
  MAP.rows = MAP_DEF.rows; MAP.w = MAP.rows[0].length; MAP.h = MAP.rows.length; MAP.ceiling = MAP_DEF.ceiling;
  TOPS.on = false; BLOCKS.length = 0; SPAWNS[0].length = SPAWNS[1].length = 0; PADS.length = 0; buildTerrain();
for (let y = 0; y < MAP.h; y++) for (let x = 0; x < MAP.w; x++) {
  const c = MAP.at(x, y), p = MAP.toWorld(x, y);
  let sx = CELL, sz = CELL;
  if (c === 'm') sx = sz = CELL * 0.8;
  if (c === 'c') { sx = CELL * 0.85; sz = CELL * 0.55; }
  if (c === 'L') sx = sz = 0.75;
  if (HEIGHTS[c]) BLOCKS.push({ minx: p.x - sx / 2, maxx: p.x + sx / 2, minz: p.z - sz / 2, maxz: p.z + sz / 2, miny: p.y, maxy: '#HW'.includes(c) && MAP.T && MAP.T.roof[y * MAP.w + x] < 1e3 ? Math.max(p.y + HEIGHTS[c], MAP.T.roof[y * MAP.w + x]) : p.y + HEIGHTS[c], kind: c, cx: x, cy: y });
  if (c === 'a') SPAWNS[0].push(p.clone());
  if (c === 'b') SPAWNS[1].push(p.clone());
  if (c === 'j') PADS.push(p.clone());
}
  shapeBlocks(); OVERHEAD = BLOCKS.filter(b => b.over);
  JUMP_LINKS.clear(); const level = (x, y, X, Y) => !MAP.T || (MAP.T.b[y * MAP.w + x] === MAP.T.b[Y * MAP.w + X] && !RAMPS[MAP_DEF.floor?.[y][x]] && !RAMPS[MAP_DEF.floor?.[Y][X]]);
  // Over a single box, on every map: low cover ('c') takes a jump, a tall box ('m') the double jump. Not where the far
  // side ends at a ledge.
  for (let y = 0; y < MAP.h; y++) for (let x = 0; x < MAP.w; x++) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const box = MAP.at(x + dx, y + dy); if ((box !== 'c' && box !== 'm') || !MAP.walkable(x, y) || !MAP.walkable(x + dx * 2, y + dy * 2) || MAP.at(x + dx * 3, y + dy * 3) === '~' || !level(x, y, x + dx * 2, y + dy * 2) || !level(x, y, x + dx, y + dy)) continue;
    const i = y * MAP.w + x; if (!JUMP_LINKS.has(i)) JUMP_LINKS.set(i, []);
    JUMP_LINKS.get(i).push({ to: (y + dy * 2) * MAP.w + x + dx * 2, n: 1, box });
  }
  if (MAP_DEF.jumps) for (let y = 0; y < MAP.h; y++) for (let x = 0; x < MAP.w; x++) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    if (!MAP.walkable(x, y) || !MAP.walkable(x - dx, y - dy)) continue;
    let n = 0; while (n < 4 && MAP.at(x + dx * (n + 1), y + dy * (n + 1)) === '~') n++;
    if (!n || n > 3 || !MAP.walkable(x + dx * (n + 1), y + dy * (n + 1)) || !MAP.walkable(x + dx * (n + 2), y + dy * (n + 2)) || !level(x, y, x + dx * (n + 1), y + dy * (n + 1)) || !level(x, y, x + dx * (n + 2), y + dy * (n + 2)) || !level(x, y, x - dx, y - dy)) continue;
    const i = y * MAP.w + x; if (!JUMP_LINKS.has(i)) JUMP_LINKS.set(i, []);
    JUMP_LINKS.get(i).push({ to: (y + dy * (n + 1)) * MAP.w + x + dx * (n + 1), n });
  }
}
setMapData(MAP_ID);

// Ray vs world. Returns distance to the first solid hit (blocks or deck), or Infinity.
// (Written out axis by axis on purpose: it runs hundreds of times a frame, and lists made per block cost phones a third of the bots' time.)
// b.parts: what stops a shot (and a look) in this block instead of its whole shape, as a list of convex pieces, each a list of planes: a cluster of crystals has gaps between its tips. A piece with `in` is only a box round smaller ones.
function rayParts(list, ox, oy, oz, dx, dy, dz, from, best) {
  let hit = Infinity;
  for (const P of list) { let t0 = from, t1 = Math.min(best, hit); for (const q of P) { const c = q[0] * dx + q[1] * dy + q[2] * dz, e = q[3] - q[0] * ox - q[1] * oy - q[2] * oz; if (Math.abs(c) < 1e-9) { if (e < 0) { t0 = Infinity; break; } } else if (c < 0) t0 = Math.max(t0, e / c); else t1 = Math.min(t1, e / c); if (t0 > t1) break; } if (t0 <= t1) hit = P.in ? Math.min(hit, rayParts(P.in, ox, oy, oz, dx, dy, dz, t0, t1)) : t0; }
  return hit;
}
function rayWorld(o, d, maxDist = 300) {
  const ox = o.x, oy = o.y, oz = o.z, dx = d.x, dy = d.y, dz = d.z, px = Math.abs(dx) < 1e-9, py = Math.abs(dy) < 1e-9, pz = Math.abs(dz) < 1e-9;
  let best = maxDist;
  for (let i = 0, n = BLOCKS.length; i < n; i++) {
    const b = BLOCKS[i]; let t0 = 0, t1 = best, u, v;
    if (px) { if (ox < b.minx || ox > b.maxx) continue; }
    else { u = (b.minx - ox) / dx; v = (b.maxx - ox) / dx; if (u > v) { const w = u; u = v; v = w; } if (u > t0) t0 = u; if (v < t1) t1 = v; if (t0 > t1) continue; }
    if (pz) { if (oz < b.minz || oz > b.maxz) continue; }
    else { u = (b.minz - oz) / dz; v = (b.maxz - oz) / dz; if (u > v) { const w = u; u = v; v = w; } if (u > t0) t0 = u; if (v < t1) t1 = v; if (t0 > t1) continue; }
    if (py) { if (oy < b.miny || oy > b.maxy) continue; }
    else { u = (b.miny - oy) / dy; v = (b.maxy - oy) / dy; if (u > v) { const w = u; u = v; v = w; } if (u > t0) t0 = u; if (v < t1) t1 = v; if (t0 > t1) continue; }
    if (b.parts) { const h = rayParts(b.parts, ox, oy, oz, dx, dy, dz, t0, t1); if (h < best) best = h; continue; }
    if (b.cut) for (const q of b.cut) { const c = q[0] * dx + q[1] * dy + q[2] * dz, e = q[3] - q[0] * ox - q[1] * oy - q[2] * oz; if (Math.abs(c) < 1e-9) { if (e < 0) { t0 = Infinity; break; } } else if (c < 0) t0 = Math.max(t0, e / c); else t1 = Math.min(t1, e / c); }
    if (t0 <= t1 && t0 < best) best = t0;
  }
  if (MAP.T) best = rayTerrain(o, d, best);
  // The deck: a plane at y = 0 (and its 4 m thick hull below) except over the void.
  else if (d.y < -1e-6 && o.y > 0) {
    const t = -o.y / d.y;
    if (t < best && MAP.floorUnder(o.x + d.x * t, o.z + d.z * t)) best = t;
  }
  return best < maxDist ? best : Infinity;
}
// A ray against floors at different heights, ledges, ramps and roofs: cell by cell. Returns the first hit nearer than `best`, or best.
function rayTerrain(o, d, best) {
  const T = MAP.T, W = MAP.w, H = MAP.h, dy = d.y, X0 = -W / 2 * CELL, Z0 = -H / 2 * CELL;
  let cx = Math.floor((o.x - X0) / CELL), cy = Math.floor((o.z - Z0) / CELL), ta = 0;
  const sx = d.x > 0 ? 1 : -1, sz = d.z > 0 ? 1 : -1, ex = Math.abs(d.x) < 1e-9 ? Infinity : CELL / Math.abs(d.x), ez = Math.abs(d.z) < 1e-9 ? Infinity : CELL / Math.abs(d.z);
  let tx = ex === Infinity ? Infinity : (X0 + (cx + (sx > 0 ? 1 : 0)) * CELL - o.x) / d.x, tz = ez === Infinity ? Infinity : (Z0 + (cy + (sz > 0 ? 1 : 0)) * CELL - o.z) / d.z, from = Infinity;
  for (let n = 0; n < 400 && ta < best; n++) {
    const ya = o.y + dy * ta; if (dy >= 0 && ya > T.top) break;
    if ((cx < 0 && sx < 0) || (cy < 0 && sz < 0) || (cx >= W && sx > 0) || (cy >= H && sz > 0)) break;
    const tb = Math.min(tx, tz, best), yb = tb === Infinity ? dy * Infinity : o.y + dy * tb;
    if (cx >= 0 && cy >= 0 && cx < W && cy < H && MAP.rows[cy][cx] !== '~') {
      const i = cy * W + cx, R = T.roof[i], flat = !T.sx[i] && !T.sz[i], ga = ya - (flat ? T.b[i] : planeAt(T, i, cx, cy, o.x + d.x * ta, o.z + d.z * ta)), gb = tb === Infinity ? (dy < 0 ? -1 : 1) : yb - (flat ? T.b[i] : planeAt(T, i, cx, cy, o.x + d.x * tb, o.z + d.z * tb));
      if (ga < -1e-6) { if (n) return ta; } else if (gb < 0) return tb === Infinity ? (T.b[i] - o.y) / dy : ta + (tb - ta) * Math.max(ga, 0) / (Math.max(ga, 0) - gb);
      if (R < 1e3) {
        if (n && ya > R && (ya < R + ROOF_T || (from < 1e3 && ya < from))) return ta;   // the roof's edge, or from under a high roof the wall above a lower one
        if (ya <= R && yb > R) return (R - o.y) / dy;
        if (ya >= R + ROOF_T && yb < R + ROOF_T) return (R + ROOF_T - o.y) / dy;
      }
      from = R;
    } else from = Infinity;
    if (tx < tz) { ta = tx; tx += ex; cx += sx; } else { ta = tz; tz += ez; cy += sz; }
    if (ta === Infinity) break;
  }
  return best;
}
// The way a floor, ledge or roof faces where a ray stopped at p.
function terrainNormal(p, d, n) {
  const x = p[0] - d.x * 0.01, z = p[2] - d.z * 0.01, T = MAP.T, cx = Math.floor(MAP.gx(x)), cy = Math.floor(MAP.gy(z)), i = cy * MAP.w + cx;
  if (cx >= 0 && cy >= 0 && cx < MAP.w && cy < MAP.h) {
    if (d.y < 0 && MAP.hasFloor(cx, cy) && Math.abs(p[1] - planeAt(T, i, cx, cy, p[0], p[2])) < 0.03) return n.set(-T.sx[i], 1, -T.sz[i]).normalize();
    if (T.roof[i] < 1e3 && d.y > 0 && Math.abs(p[1] - T.roof[i]) < 0.03) return n.set(0, -1, 0); if (T.roof[i] < 1e3 && d.y < 0 && Math.abs(p[1] - T.roof[i] - ROOF_T) < 0.03) return n.set(0, 1, 0);
  }
  const off = v => Math.abs(v - Math.round(v)), ax = off(MAP.gx(p[0])), az = off(MAP.gy(p[2]));
  return (ax < az && Math.abs(d.x) > 1e-6) || Math.abs(d.z) < 1e-6 ? n.set(-Math.sign(d.x), 0, 0) : n.set(0, 0, -Math.sign(d.z));
}
// The way the surface faces where a ray (o, d) stopped after t metres: for pellets that bounce.
function hitNormal(o, d, t) {
  const p = [o.x + d.x * t, o.y + d.y * t, o.z + d.z * t], D = [d.x, d.y, d.z]; let best = null, bd = 0.02;
  for (const b of BLOCKS) {
    const mn = [b.minx, b.miny, b.minz], mx = [b.maxx, b.maxy, b.maxz];
    if ([0, 1, 2].some(i => p[i] < mn[i] - 0.01 || p[i] > mx[i] + 0.01)) continue;
    if (b.parts) { for (const P of b.parts.flatMap(P => P.in || [P])) { if (P.some(q => q[0] * p[0] + q[1] * p[1] + q[2] * p[2] - q[3] > 0.01)) continue; for (const q of P) { if (q[0] * D[0] + q[1] * D[1] + q[2] * D[2] > -1e-6) continue; const off = Math.abs(q[0] * p[0] + q[1] * p[1] + q[2] * p[2] - q[3]); if (off < bd) { bd = off; best = q; } } } continue; }
    for (let i = 0; i < 3; i++) if (Math.abs(D[i]) > 1e-6) { const off = Math.abs(p[i] - (D[i] > 0 ? mn[i] : mx[i])); if (off < bd) { bd = off; best = [i, -Math.sign(D[i])]; } }
    if (b.cut) for (const q of b.cut) { if (q[0] * D[0] + q[1] * D[1] + q[2] * D[2] > -1e-6) continue; const off = Math.abs(q[0] * p[0] + q[1] * p[1] + q[2] * p[2] - q[3]); if (off < bd) { bd = off; best = q; } }
  }
  const n = V3(); if (best?.length === 4) return n.set(best[0], best[1], best[2]); if (best) n.setComponent(best[0], best[1]); else if (MAP.T) terrainNormal(p, d, n); else n.y = 1;   // no block: the deck
  return n;
}
const _lcD = V3();
function lineClear(a, b) {
  const d = _lcD.subVectors(b, a); const len = d.length(); if (len < 1e-6) return true; d.divideScalar(len);
  return rayWorld(a, d, len) === Infinity;
}

// 8-way A* over walkable cells.
// cost/k (optional): extra cost per cell, e.g. a danger grid of known enemy sightlines.
// Jumps over the void (JUMP_LINKS) are neighbours too, at an extra cost times jumpK (a jump is a risk).
function findPath(sx, sy, gx, gy, cost = null, k = 0, jumpK = 1) {
  if (!MAP.walkable(sx, sy) || !MAP.walkable(gx, gy)) return null;
  const W = MAP.w, N = W * MAP.h, g = new Float32Array(N).fill(1e9), parent = new Int32Array(N).fill(-1), closed = new Uint8Array(N);
  const open = [[sy * W + sx, 0]];
  const hfn = (x, y) => { const dx = Math.abs(x - gx), dy = Math.abs(y - gy); return dx + dy + (1.4142 - 2) * Math.min(dx, dy); };
  g[sy * W + sx] = 0;
  const goal = gy * W + gx;
  while (open.length) {
    let bi = 0; for (let i = 1; i < open.length; i++) if (open[i][1] < open[bi][1]) bi = i;
    const [cur] = open.splice(bi, 1)[0];
    if (closed[cur]) continue;
    if (cur === goal) break;
    closed[cur] = 1;
    const cx = cur % W, cy = (cur / W) | 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const nx = cx + dx, ny = cy + dy;
      if (!MAP.walkable(nx, ny)) continue;
      if (dx && dy && (!MAP.walkable(cx + dx, cy) || !MAP.walkable(cx, cy + dy))) continue;
      let drop = 0; if (MAP.T) { if (dx && dy) { if (MAP.pass(cx, cy, dx, 0) !== 1 || MAP.pass(cx, cy, 0, dy) !== 1 || MAP.pass(cx + dx, cy, 0, dy) !== 1 || MAP.pass(cx, cy + dy, dx, 0) !== 1) continue; } else { const w = MAP.pass(cx, cy, dx, dy); if (!w) continue; if (w === 2) drop = 1.5; } }
      const ni = ny * W + nx; if (closed[ni]) continue;
      const ng = g[cur] + (dx && dy ? 1.4142 : 1) + drop + (cost ? cost[ni] * k : 0);
      if (ng < g[ni]) { g[ni] = ng; parent[ni] = cur; open.push([ni, ng + hfn(nx, ny)]); }
    }
    const links = JUMP_LINKS.get(cur);
    if (links) for (const L of links) {
      if (closed[L.to]) continue;
      const ng = g[cur] + L.n + 1 + (L.box ? (L.box === 'c' ? 0.7 : 1.4) : L.n < 3 ? 3 : 6) * jumpK + (cost ? cost[L.to] * k : 0);
      if (ng < g[L.to]) { g[L.to] = ng; parent[L.to] = cur; open.push([L.to, ng + hfn(L.to % W, (L.to / W) | 0)]); }
    }
  }
  if (goal !== sy * W + sx && parent[goal] < 0) return null;
  const path = [];
  for (let i = goal; i >= 0; i = parent[i]) { path.push([i % W, (i / W) | 0]); if (i === sy * W + sx) break; }
  return path.reverse();
}
function nearestWalkable(x, y) {
  if (MAP.walkable(x, y)) return [x, y];
  for (let r = 1; r < 30; r++) {
    let best = null, bd = 1e9;
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      if (Math.abs(dx) !== r && Math.abs(dy) !== r) continue;
      if (MAP.walkable(x + dx, y + dy) && dx * dx + dy * dy < bd) { bd = dx * dx + dy * dy; best = [x + dx, y + dy]; }
    }
    if (best) return best;
  }
  return [x, y];
}
function randomWalkable() {
  for (let i = 0; i < 300; i++) { const x = randInt(0, MAP.w - 1), y = randInt(0, MAP.h - 1); if (MAP.walkable(x, y)) return [x, y]; }
  return nearestWalkable(MAP.w >> 1, MAP.h >> 1);
}

// Shared character physics: axis-separated box collision against blocks, step-up, deck and void.
const STEP = 0.45;
// The blocks that can touch a body whose middle is in this cell or crosses into the next one, in the order of BLOCKS. Same answers as going through all
// of them, for a fraction of the work.
function blocksNear(x, z) {
  const cx = Math.floor(MAP.gx(x)), cy = Math.floor(MAP.gy(z)), k = cy * 4096 + cx; let l = NEAR_BLOCKS.get(k);
  if (!l) { const x0 = (cx - 1 - MAP.w / 2) * CELL, z0 = (cy - 1 - MAP.h / 2) * CELL, S = 3 * CELL; l = BLOCKS.filter(b => b.maxx > x0 && b.minx < x0 + S && b.maxz > z0 && b.minz < z0 + S); NEAR_BLOCKS.set(k, l); }
  return l;
}
function topAt(x, z) {
  const N = TOPS.N, u = MAP.gx(x) * N - 0.5, v = MAP.gy(z) * N - 0.5, i = Math.floor(u), j = Math.floor(v); if (i < 0 || j < 0 || i + 1 >= TOPS.w || j + 1 >= TOPS.d) return -1e9;
  const f = u - i, g = v - j, k = j * TOPS.w + i, H = TOPS.h, a = H[k] + (H[k + 1] - H[k]) * f, b = H[k + TOPS.w] + (H[k + TOPS.w + 1] - H[k + TOPS.w]) * f; return a + (b - a) * g;
}
function groundHeight(x, z, r, feet) {
  let h = MAP.T ? terrainGround(x, z, r, feet) : feet >= -STEP && MAP.floorUnder(x, z) ? 0 : -1e9;
  for (const b of blocksNear(x, z)) {
    if (x + r <= b.minx || x - r >= b.maxx || z + r <= b.minz || z - r >= b.maxz) continue;
    if (b.maxy <= feet + STEP && b.maxy > h && !(b.cut && cutClear(b, x, z, r))) h = b.maxy;
  }
  if (TOPS.on && h >= TOPS.low) { const t = topAt(x, z); if (t > h && t <= feet + STEP) h = t; }
  return h;
}
// Every cell a square of half-width r touches: fn(i, cx, cy, qx, qz), q: the spot in it nearest to x, z.
function cellsUnder(x, z, r, fn) {
  const x0 = Math.floor(MAP.gx(x - r)), x1 = Math.floor(MAP.gx(x + r)), y0 = Math.floor(MAP.gy(z - r)), y1 = Math.floor(MAP.gy(z + r));
  for (let cy = Math.max(0, y0); cy <= Math.min(MAP.h - 1, y1); cy++) for (let cx = Math.max(0, x0); cx <= Math.min(MAP.w - 1, x1); cx++) {
    const mx = (cx - MAP.w / 2) * CELL, mz = (cy - MAP.h / 2) * CELL; fn(cy * MAP.w + cx, cx, cy, clamp(x, mx, mx + CELL), clamp(z, mz, mz + CELL)); }
}
// The floor under a body on a map with height. A ledge beside you holds you up as a box's edge does; where floors meet smoothly only the middle counts.
function terrainGround(x, z, r, feet) {
  const T = MAP.T, cx = Math.floor(MAP.gx(x)), cy = Math.floor(MAP.gy(z)), on = cx >= 0 && cy >= 0 && cx < MAP.w && cy < MAP.h && MAP.hasFloor(cx, cy), i = cy * MAP.w + cx;
  let h = -1e9; if (on) { const f = planeAt(T, i, cx, cy, x, z); if (feet >= f - STEP) h = f; }
  if (on) cellsUnder(x, z, r, (j, X, Y, qx, qz) => { if (j === i || !MAP.hasFloor(X, Y)) return; const f = planeAt(T, j, X, Y, qx, qz); if (f > h && f <= feet + STEP && f - planeAt(T, i, cx, cy, qx, qz) > 0.05) h = f; });
  return h;
}
// Ledges and roof edges stop a body moving along `axis`, like the side of a box.
function terrainStop(e, axis, step) {
  const T = MAP.T, r = e.radius; let hit = null;
  cellsUnder(e.pos.x, e.pos.z, r - 1e-5, (j, X, Y, qx, qz) => {
    const high = MAP.hasFloor(X, Y) && planeAt(T, j, X, Y, qx, qz) > e.pos.y + STEP, low = T.roof[j] < e.pos.y + e.height - 0.05 && e.pos.y < T.roof[j] + 8; if (!high && !low) return;
    const at = axis === 'x' ? (X - MAP.w / 2 + (step > 0 ? 0 : 1)) * CELL : (Y - MAP.h / 2 + (step > 0 ? 0 : 1)) * CELL, past = step > 0 ? e.pos[axis] + r - at : at - (e.pos[axis] - r);
    if (past > 0 && past <= Math.abs(step) + 0.02 && (hit === null || (step > 0 ? at < hit : at > hit))) hit = at;
  });
  if (hit === null) return; e.pos[axis] = hit - Math.sign(step) * (r + 1e-4); e.vel[axis] = 0; e.blocked = true;
}
// Does a body stand in the side of a higher floor?
function inLedge(e, x = e.pos.x, z = e.pos.z) { let hit = false; cellsUnder(x, z, e.radius - 1e-3, (j, X, Y, qx, qz) => { if (MAP.hasFloor(X, Y) && planeAt(MAP.T, j, X, Y, qx, qz) > e.pos.y + STEP) hit = true; }); return hit; }
const headRoom = (x, z, r, feet) => { let h = Infinity; cellsUnder(x, z, r, i => { h = Math.min(h, MAP.T.roof[i]); });
  for (const b of OVERHEAD) if (b.miny > feet + STEP && b.miny < h && x + r > b.minx && x - r < b.maxx && z + r > b.minz && z - r < b.maxz && !(b.cut && cutClear(b, x, z, r))) h = b.miny;   // jumping in a doorway of Eden's maple put your head into the beam, and that pushed you into the trunk
  return h; };
// Out of a block by the nearest side.
function shortWayOut(e, b) {
  const p = e.pos, r = e.radius + 1e-4; let d = 1e9, nx = 0, nz = 0; const side = (a, x, z) => { if (a < d) { d = a; nx = x; nz = z; } };
  side(p.x + r - b.minx, -1, 0); side(b.maxx - p.x + r, 1, 0); side(p.z + r - b.minz, 0, -1); side(b.maxz - p.z + r, 0, 1);
  if (b.cut) for (const q of b.cut) if (!q[1]) side(q[3] + r - q[0] * p.x - q[2] * p.z, q[0], q[2]);
  p.x += nx * d; p.z += nz * d;
}
function moveBody(e, dt) {
  let slid = false; const x0 = e.pos.x, z0 = e.pos.z, r = e.radius, sunk = !MAP.T && e.pos.y < -STEP && e.pos.y > -4 - e.height && !MAP.floorUnder(e.pos.x, e.pos.z);
  for (const axis of ['x', 'z']) {
    const step = e.vel[axis] * dt, px = e.pos.x, pz = e.pos.z, vx = e.vel.x, vz = e.vel.z; let pushed = false;
    if (!step) continue;
    e.pos[axis] += step;
    if (sunk && MAP.floorUnder(e.pos.x, e.pos.z)) { e.pos[axis] -= step; e.vel[axis] = 0; e.blocked = true; continue; }   // missed the ledge: you hit the side of the hull, not the inside of it
    if (MAP.T) terrainStop(e, axis, step);
    for (const b of blocksNear(e.pos.x, e.pos.z)) {
      if (b.maxy <= e.pos.y + STEP || b.miny >= e.pos.y + e.height) continue;
      if (e.pos.x + r <= b.minx || e.pos.x - r >= b.maxx || e.pos.z + r <= b.minz || e.pos.z - r >= b.maxz) continue;
      if (b.cut) {   // came in over a cut-off corner: slide along it
        let far = -1e9, by = null; for (const q of b.cut) if (!q[1]) { const f = q[0] * e.pos.x + q[2] * e.pos.z - q[3] - r; if (f > far) { far = f; by = q; } }
        if (far >= 0) continue;
        if (by && far > -Math.abs(step) - 1e-3) { slid = pushed = true; const v = e.vel.x * by[0] + e.vel.z * by[2]; e.pos.x -= by[0] * (far - 1e-4); e.pos.z -= by[2] * (far - 1e-4); if (v < 0) { if (v < -0.8 * Math.hypot(e.vel.x, e.vel.z)) e.blocked = true; e.vel.x -= by[0] * v; e.vel.z -= by[2] * v; } continue; }
      }
      // Deeper in than this step can have carried you: the slide along a corner pressed you into it (a nook between a block and a wall). Undo that. Taking its
      // edge in the direction you were going, as below, once threw people right through it, up to 5 m (tests/nooks.mjs).
      if ((axis === 'x' ? (step > 0 ? e.pos.x + r - b.minx : b.maxx - e.pos.x + r) : step > 0 ? e.pos.z + r - b.minz : b.maxz - e.pos.z + r) > Math.abs(step) + 0.02) {
        if (pushed) { e.pos.x = px; e.pos.z = pz; e.vel.x = vx; e.vel.z = vz; e.vel[axis] = 0; e.blocked = true; break; }
        shortWayOut(e, b); e.vel[axis] = 0; e.blocked = true; continue;   // was inside it from the start
      }
      if (axis === 'x') e.pos.x = step > 0 ? b.minx - r - 1e-4 : b.maxx + r + 1e-4;
      else e.pos.z = step > 0 ? b.minz - r - 1e-4 : b.maxz + r + 1e-4;
      e.vel[axis] = 0; e.blocked = true;
    }
    if (pushed && MAP.T && inLedge(e) && !inLedge(e, px, pz)) { e.pos.x = px; e.pos.z = pz; e.vel.x = vx; e.vel.z = vz; e.vel[axis] = 0; e.blocked = true; }   // a corner slide into the side of a ramp or raised floor: you'd end up under it and fall out of the world
  }
  // Sliding along a cut corner can press a body into something next to it (a tank close to a wall): then it stays where it was.
  if (slid) for (const b of blocksNear(e.pos.x, e.pos.z)) { if (b.maxy <= e.pos.y + STEP || b.miny >= e.pos.y + e.height || e.pos.x + r <= b.minx + 1e-3 || e.pos.x - r >= b.maxx - 1e-3 || e.pos.z + r <= b.minz + 1e-3 || e.pos.z - r >= b.maxz - 1e-3 || (b.cut && cutClear(b, e.pos.x, e.pos.z, r - 1e-3))) continue; e.pos.x = x0; e.pos.z = z0; e.vel.x = e.vel.z = 0; e.blocked = true; break; }
  // On maps with height no step takes your middle under a floor it wasn't under already (corners beside ramps; missing a ledge).
  if (MAP.T) { const under = (x, z) => MAP.floorUnder(x, z) && MAP.floorAt(x, z) > e.pos.y + STEP; if (under(e.pos.x, e.pos.z) && !under(x0, z0)) { e.pos.x = x0; e.pos.z = z0; e.vel.x = e.vel.z = 0; e.blocked = true; } }
  if (TOPS.on && e.pos.y > TOPS.low - STEP) { const t = topAt(e.pos.x, e.pos.z); if (t > e.pos.y + STEP && t > topAt(x0, z0)) { e.pos.x = x0; e.pos.z = z0; e.vel.x = e.vel.z = 0; e.blocked = true; } }   // too steep to walk up
  // `lift`: how far the view still is below the body. A ledge puts you up to 45 cm higher at once; the view follows in about 0.2 s (Eliot, 2026-12-27). Looks only.
  const gh = groundHeight(e.pos.x, e.pos.z, r, e.pos.y), y0 = e.pos.y, slope = Math.hypot(e.pos.x - x0, e.pos.z - z0) * 0.5 + 0.02; e.lift = (e.lift || 0) * Math.exp(-dt * 8);
  const lifted = y => { if (Math.abs(e.pos.y - y) > slope) e.lift = clamp(e.lift + e.pos.y - y, -STEP, STEP); };   // small drops too; a ramp's own slope is no jump
  if (e.onGround && e.pos.y - gh > (MAP.T ? 0.001 : 0.06) && e.pos.y - gh < STEP && e.vel.y <= 0) { e.pos.y = gh; lifted(y0); } // stick down small steps
  if ((e.onGround || MAP.T) && gh > e.pos.y && gh - e.pos.y <= STEP) { e.pos.y = gh; lifted(y0); } // step up (on maps with height also in mid-jump, over the edge of a ledge)
  if (e.pos.y > gh + 0.001 || e.vel.y > 0) {
    e.vel.y -= 12.25 * dt;
    e.pos.y += e.vel.y * dt;
    const g2 = groundHeight(e.pos.x, e.pos.z, r, e.pos.y - e.vel.y * dt);
    if (e.vel.y <= 0 && e.pos.y <= g2) { const y1 = e.pos.y; e.pos.y = g2; lifted(y1); const wasAir = !e.onGround; e.vel.y = 0; e.onGround = true; if (wasAir) e.onLanded?.(); }
    else e.onGround = false;
    const roof = MAP.T ? headRoom(e.pos.x, e.pos.z, r, e.pos.y) : MAP.ceiling;
    if (e.pos.y + e.height > roof - 0.05) { e.pos.y = roof - 0.05 - e.height; if (e.vel.y > 0) e.vel.y = 0; }   // indoor ceiling
  } else { e.vel.y = 0; e.onGround = true; }
}
