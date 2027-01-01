// =====================================================================  main menu: pages, rail, rotation, lobby, vote
// One page at a time, chosen on the rail at the left (icons; it opens and shows the names while the mouse or the highlight is in it).
//   Play: the next match, what follows, your android on that map, the lobby.   Maps & modes: what the rotation draws from.   Spectate: its own pick, to watch or to walk through alone (Roam); leaves the rotation alone.
const luck = () => dice(4294967295) / 4294967295;   // Math.random is kept for matches: the tests that compare whole matches fix it
const aside = fn => { const r = Math.random; Math.random = luck; try { return fn(); } finally { Math.random = r; } };
const shuffled = L => { L = [...L]; for (let i = L.length - 1; i > 0; i--) { const j = dice(i + 1); [L[i], L[j]] = [L[j], L[i]]; } return L; };
const mapName = id => MAPS[id].short || MAPS[id].name;

// ---------------------------------------------------------------- the rotation (Eliot, 2026-12-28): drawn for you, no map twice until all chosen ones were played, no mode twice running
const CLASSICS = ['tdm', 'hp', 'dom'];   // the modes that are on to begin with
const rotaMaps = () => { const off = Array.isArray(settings.mapsOff) ? settings.mapsOff : [], L = Object.keys(MAPS).filter(id => !off.includes(id)); return L.length ? L : Object.keys(MAPS); };
const rotaModes = () => { const on = Array.isArray(settings.modesOn) ? settings.modesOn : CLASSICS, L = Object.keys(MODES).filter(id => on.includes(id)); return L.length ? L : ['tdm']; };
const ROTA = { done: new Set(), modes: [], then: [], lobby: null };   // maps played since the last time round, modes in the order played, what you vote on after the next match, who plays it
const sameMatch = (a, b) => a.map === b.map && a.mode === b.mode;
// Up to n different matches that may follow this one.
function rotaAfter(m, n = 3) {
  let maps = rotaMaps().filter(id => id !== m.map && !ROTA.done.has(id)), modes = rotaModes().filter(id => id !== m.mode);
  if (!maps.length) maps = rotaMaps().filter(id => id !== m.map); if (!maps.length) maps = rotaMaps(); if (!modes.length) modes = rotaModes();
  maps = shuffled(maps); modes = shuffled(modes).sort((a, b) => ROTA.modes.lastIndexOf(a) - ROTA.modes.lastIndexOf(b));   // the ones not played for longest first
  const all = []; for (let k = 0; k < modes.length; k++) for (let i = 0; i < maps.length; i++) all.push({ map: maps[i], mode: modes[(i + k) % modes.length] });
  return all.slice(0, n);
}
function rotaPlayed(m) { ROTA.done.add(m.map); if (rotaMaps().every(id => ROTA.done.has(id))) { ROTA.done.clear(); ROTA.done.add(m.map); } ROTA.modes = [...ROTA.modes.filter(id => id !== m.mode), m.mode]; }
const nextUp = () => ({ map: settings.map, mode: MODES[settings.mode] ? settings.mode : 'tdm' });
// Makes this the next match: a lobby is drawn, and what may follow it. Its map is only built when you go in (goMap).
function setNext(m) { settings.mode = m.mode; settings.map = m.map; saveSettings(); ROTA.then = rotaAfter(m); rollLobby(); syncMenu(); saveLink(); mapPicture(m.map); }
// The rotation changed: keep the next match if it is still in it, else draw another.
function rotaChanged() {
  saveSettings(); const m = nextUp(), maps = rotaMaps(), modes = rotaModes();
  if (maps.includes(m.map) && modes.includes(m.mode)) { ROTA.then = rotaAfter(m); syncMenu(); return; }
  setNext({ map: maps.includes(m.map) ? m.map : maps[dice(maps.length)], mode: modes.includes(m.mode) ? m.mode : modes[dice(modes.length)] });
}
function toggleRota(kind, id, only) {
  const all = Object.keys(kind === 'map' ? MAPS : MODES), on = kind === 'map' ? rotaMaps() : rotaModes(); let L = only ? [id] : on.includes(id) ? on.filter(q => q !== id) : [...on, id];
  if (!L.length) { menuNote(`At least one ${kind} stays on. Switch another one on first.`); return; } menuNote('');
  if (kind === 'map') settings.mapsOff = all.filter(q => !L.includes(q)); else settings.modesOn = all.filter(q => L.includes(q));
  rotaChanged();
}

function allMaps() { if (rotaMaps().length === Object.keys(MAPS).length) return; menuNote(''); settings.mapsOff = []; rotaChanged(); }   // every map back in (Eliot, 2027-01-01)

// ---------------------------------------------------------------- the lobby of the next match, known before it starts
// Stand-ins for the roster (the bots themselves are built when you deploy); game.reset takes their players over (`takeLobby`).
function rollLobby() {
  aside(() => {
    const solo = MODES[settings.mode]?.solo, side = solo ? 0 : dice(2), place = solo ? 0 : dice(6), R = [{ name: 'YOU', team: side, player: true }];
    const add = (names, team, home) => names.forEach((name, i) => R.push({ name, team, home: home ?? i, ent: {} }));
    add(['ACE'], 0, 0); R[1].ace = true; ALLY_NAMES.forEach((name, i) => R.push({ name, team: 0, home: i + 1, ent: {} })); add(ENEMY_NAMES, 1);
    setupLobby(R, settings.difficulty); ROTA.lobby = { side, place, level: settings.difficulty, R: R.filter(r => r.player || !(r.team === side && r.home === place)) };
  });
}
// The lobby you saw is the lobby you get, once: Play again draws a new one. Tests that fix the team draw their own.
function takeLobby() { const L = ROTA.lobby; ROTA.lobby = null; return L && !game.own && !window.__teamDraw && L.level === settings.difficulty ? L : null; }

// ---------------------------------------------------------------- icons: 24 x 24, drawn as lines
const ICON = {
  play: '<path d="M7 4.500v15l12.500-7.500z"/>', lobby: '<circle cx="9" cy="8" r="3.500"/><path d="M2.500 19.500c.4-4 3-6 6.500-6s6.100 2 6.500 6M15.500 4.900a3.500 3.500 0 0 1 0 6.200M18 14.200c2 .9 3.200 2.700 3.500 5.300"/>',
  load: '<path d="M2 8.500h20v3h-7l-1.200 2H11l-1.500 5H6l1.500-5H5L2 15zM15 8.500V6.500h3v2"/>', maps: '<path d="M3 6.500l6-2.500 6 2.500 6-2.500v13.500l-6 2.500-6-2.500-6 2.500zM9 4v13.500M15 6.500V20"/>',
  watch: '<path d="M2 12c2.500-4.500 6-6.700 10-6.700S19.500 7.500 22 12c-2.500 4.500-6 6.700-10 6.700S4.500 16.500 2 12z"/><circle cx="12" cy="12" r="3"/>',
  set: '<circle cx="12" cy="12" r="3.200"/><path d="M12 2.500v3.300M12 18.200v3.300M2.500 12h3.300M18.200 12h3.300M5.300 5.300l2.300 2.300M16.400 16.400l2.300 2.300M18.700 5.300l-2.300 2.300M7.600 16.400l-2.300 2.300"/>', full: '<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/>',
};
const icon = d => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
for (const t of document.querySelectorAll('#rail .tab')) t.insertAdjacentHTML('afterbegin', icon(ICON[t.dataset.icon]));

// ---------------------------------------------------------------- pages and rail
const MENU = { page: 'play', look: null, note: 0, rail: 0 };
const spectatePick = () => ({ map: MAPS[settings.specMap] ? settings.specMap : settings.map, mode: MODES[settings.specMode] ? settings.specMode : nextUp().mode, level: LEVELS[settings.specLevel] ? settings.specLevel : settings.difficulty });
function menuPage(id, focus) {
  MENU.page = id; $('menu').dataset.page = id; for (const p of document.querySelectorAll('#menu .page')) p.classList.toggle('hidden', !p.dataset.pages.split(' ').includes(id));
  for (const t of document.querySelectorAll('#rail .tab')) { const on = t.dataset.page === id; t.classList.toggle('on', on); if (t.dataset.page) t.setAttribute('aria-current', on ? 'page' : 'false'); }
  menuNote(''); railMark(); syncMenu(); if (focus) { const L = navItems().filter(e => !e.closest('#rail')); setNavFocus(id === 'play' ? $('play') : L[0] || null); }
}
const railTabs = () => [...document.querySelectorAll('#rail .tab')].filter(t => t.offsetParent !== null);
function railMark() { const t = document.querySelector('#rail .tab.on'), m = document.querySelector('#rail .rmark'); if (t?.offsetParent) m.style.transform = `translate(${t.offsetLeft}px,${t.offsetTop}px)`; }
// Bumpers: the page before or after this one.
function menuStep(d) { const L = railTabs().filter(t => t.dataset.page), i = L.findIndex(t => t.dataset.page === MENU.page); menuPage(L[(i + d + L.length) % L.length].dataset.page, true); }
for (const t of document.querySelectorAll('#rail .tab[data-page]')) t.addEventListener('click', () => menuPage(t.dataset.page, !!NAV.el));
const railOn = () => document.querySelector('#rail .tab.on');
$('tload').addEventListener('click', () => openLoadout());
{ // The rail opens after a very short stay, so brushing past with the mouse doesn't set it off; it folds up at once. Everything that moves is transform or opacity (CSS transitions, so they turn round halfway without a jump).
  // Open or not is decided by where the mouse is, not by enter / leave events: the gaps between the names, and the empty strip above and below the icons, made it close and open by itself (Eliot, 2026-12-29).
  const rail = $('rail'), set = on => { if (MENU.want === on) return; MENU.want = on; clearTimeout(MENU.rail); MENU.rail = setTimeout(() => rail.classList.toggle('open', on), on ? 90 : 140); };
  const over = e => { const L = railTabs(); if (!L.length) return false; const a = L[0].getBoundingClientRect(), b = L[L.length - 1].getBoundingClientRect(), open = rail.classList.contains('open'), m = open ? 26 : 2; return e.clientX >= 0 && e.clientX <= a.right + (open ? 180 : 0) && e.clientY >= a.top - m && e.clientY <= b.bottom + m; };
  $('menu').addEventListener('pointermove', e => { if (e.pointerType !== 'mouse' || NAV.el) return; const on = over(e), t = e.target.closest?.('#rail .tab'); if (!on || (t && t !== MENU.picked)) MENU.picked = null; set(on && !MENU.picked); });
  // A tab picked with the mouse folds the rail up; it opens again once the mouse has left it or points at another tab (Eliot, 2026-12-29).
  rail.addEventListener('click', e => { const t = e.target.closest('.tab'); if (t && e.detail) { MENU.picked = t; t.blur(); set(false); } });
  document.documentElement.addEventListener('pointerleave', () => { if (!NAV.el) set(false); });
  // The lit row's wide half lies on the part that slides out: put again whenever the rail changes its height (full screen on or off moved the icons, and the two halves came apart; Eliot, 2027-01-01).
  let lit = null; const light = () => { const h = rail.querySelector('.rwide b'); if (lit?.offsetParent) { h.style.transform = `translateY(${lit.offsetTop + 4}px)`; h.style.height = `${lit.offsetHeight - 8}px`; } };
  new ResizeObserver(() => { light(); railMark(); }).observe(rail);
  rail.addEventListener('focusin', e => { const t = e.target.closest('.tab'); if (t) { lit = t; light(); } if (NAV.el || e.target.matches(':focus-visible')) set(true); }); rail.addEventListener('focusout', e => { if (!rail.contains(e.relatedTarget)) set(false); });
  rail.style.setProperty('--n', railTabs().length); document.querySelectorAll('#rail .tab').forEach((t, i) => t.style.setProperty('--i', i));
}
let noteT = 0; function menuNote(t) { $('mnote').textContent = t; clearTimeout(noteT); if (t) noteT = setTimeout(() => { $('mnote').textContent = ''; }, 4500); }
addEventListener('resize', () => { if (MENU.page === 'lobby' && !$('tlobby').offsetParent) menuPage('play'); railMark(); });

// ---------------------------------------------------------------- what is on the pages
// A map's floor plan, drawn from its grid, lying on its side (the maps are taller than wide).
function drawPlan(cv, id) {
  const rows = MAPS[id].rows, k = 6, W = rows[0].length, H = rows.length, g = cv.getContext('2d'); cv.width = H * k; cv.height = W * k;
  const R = (MAPS[id].round || 0) / CELL, rim = (x, y) => R && Math.hypot(x + 0.5 - W / 2, y + 0.5 - H / 2) > R - 0.3; if (R) { g.save(); g.beginPath(); g.arc(H * k / 2, W * k / 2, R * k, 0, 7); g.clip(); }   // a round map: nothing outside its edge, a line of glass along it, like the minimap
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const c = rows[y][x]; if (c === '~') continue; g.fillStyle = '#W'.includes(c) && !rim(x, y) ? '#d9d6ce' : 'HP'.includes(c) ? '#9aa3a6' : 'mc'.includes(c) ? '#6d777b' : '#333d42'; g.fillRect(y * k, x * k, k, k); }
  if (R) { g.restore(); g.strokeStyle = '#d9d6ce'; g.lineWidth = 3; g.beginPath(); g.arc(H * k / 2, W * k / 2, R * k - 1.5, 0, 7); g.stroke(); }
}
const setHtml = (el, html) => { if (el._html !== html) { el._html = html; el.innerHTML = html; } };
function buildMenu() {
  const maps = (attr, only) => Object.keys(MAPS).map(id => `<div class="mtile"><button class="mapbtn" type="button" ${attr}="${id}"><canvas></canvas><b>${mapName(id)}</b><span></span></button>${only ? `<button class="only" type="button" data-only="${id}" aria-label="Only ${mapName(id)}">Only this</button>` : ''}</div>`).join('');
  const modes = (attr, only) => Object.values(MODES).map(M => `<div class="mrow"><button class="modebtn" type="button" ${attr}="${M.id}">${icon(M.icon)}<b>${M.title}</b><span></span></button>${only ? `<button class="only" type="button" data-only="${M.id}" aria-label="Only ${M.title}">Only this</button>` : ''}</div>`).join('');
  $('mmaps').innerHTML = maps('data-map', true); $('mmodes').innerHTML = modes('data-mode', true); $('wmaps').innerHTML = maps('data-wmap'); $('wmodes').innerHTML = modes('data-wmode');
  for (const b of document.querySelectorAll('#menu .mapbtn')) drawPlan(b.firstElementChild, b.dataset.map || b.dataset.wmap);
  for (const [box, kind] of [['mmaps', 'map'], ['mmodes', 'mode']]) $(box).addEventListener('click', e => { const o = e.target.closest('.only'), b = e.target.closest('.mapbtn,.modebtn'); if (o) toggleRota(kind, o.dataset.only, true); else if (b) toggleRota(kind, b.dataset[kind]); });
  $('mall').addEventListener('click', allMaps);
  $('wmaps').addEventListener('click', e => { const b = e.target.closest('.mapbtn'); if (b) { settings.specMap = b.dataset.wmap; saveSettings(); syncMenu(); } });
  $('wmodes').addEventListener('click', e => { const b = e.target.closest('.modebtn'); if (b) { settings.specMode = b.dataset.wmode; saveSettings(); syncMenu(); } });
  for (const id of ['mmodes', 'wmodes']) for (const ev of ['pointerover', 'focusin', 'click']) $(id).addEventListener(ev, e => { const b = e.target.closest('.mrow')?.firstElementChild; if (b) lookMode(b.dataset.mode || b.dataset.wmode); });
  $('mthen').addEventListener('click', e => { const b = e.target.closest('[data-then]'); if (b) { const back = !!NAV.el, i = +b.dataset.then; setNext(ROTA.then[i]); if (back) setNavFocus(document.querySelector(`[data-then="${i}"]`) || $('play')); } });
  const lv = (box, attr, note, pick) => { $(box).innerHTML = Object.entries(LEVELS).map(([k, [n]]) => `<button class="lvl" type="button" ${attr}="${k}">${n}</button>`).join('') + `<p class="note" id="${note}"></p>`; $(box).addEventListener('click', e => { const b = e.target.closest('.lvl'); if (b) { pick(b.getAttribute(attr)); saveSettings(); syncSettingsUI(); } }); };
  lv('lvls', 'data-level', 'lvlnote', k => { settings.difficulty = k; }); lv('wlvls', 'data-wlevel', 'wlvlnote', k => { settings.specLevel = k; });
}
function lookMode(id) { MENU.look = id; const M = MODES[id], html = `${icon(M.icon)}<h3>${M.title}</h3>${M.how.map(t => `<p>${t}</p>`).join('')}`; for (const b of document.querySelectorAll('#menu .explain')) setHtml(b, html); }
function pressOnly(sel, on, words) { for (const b of document.querySelectorAll(sel)) { const id = b.dataset.map || b.dataset.mode || b.dataset.wmap || b.dataset.wmode, y = on(id); b.classList.toggle('on', y); b.setAttribute('aria-pressed', y); b.lastElementChild.textContent = words[y ? 0 : 1]; } }
// Brings every page up to date with the settings, the next match and its lobby.
function syncMenu() {
  if (!$('menu').dataset.page) return;   // not built yet
  if (ROTA.lobby && ROTA.lobby.level !== settings.difficulty) rollLobby();
  const n = nextUp(), M = MODES[n.mode], w = spectatePick(), maps = rotaMaps(), modes = rotaModes();
  $('mplace').textContent = MAPS[n.map].name; setHtml($('mmode'), `${icon(M.icon)}<b>${M.title}</b>`); $('mblurb').textContent = M.goal;
  setHtml($('mthen'), ROTA.then.some(t => !sameMatch(t, n)) ? `<h3>${ROTA.then.length > 1 ? 'After that, vote for one of these' : 'After that'}</h3>` + ROTA.then.map((t, i) => `<button class="then" type="button" data-then="${i}" title="Play this one next">${icon(MODES[t.mode].icon)}<b>${mapName(t.map)}</b><span>${MODES[t.mode].title}</span></button>`).join('') : '<h3>After that</h3><p class="note">The same again. Switch on more maps or modes to mix it up.</p>');
  pressOnly('#mmaps .mapbtn', id => maps.includes(id), ['On', 'Off']); pressOnly('#mmodes .modebtn', id => modes.includes(id), ['On', 'Off']); pressOnly('#wmaps .mapbtn', id => id === w.map, ['Chosen', '']); pressOnly('#wmodes .modebtn', id => id === w.mode, ['Chosen', '']);
  $('mall').classList.toggle('done', maps.length === Object.keys(MAPS).length); $('mall').textContent = maps.length === Object.keys(MAPS).length ? 'All on' : 'Select all';
  lookMode(MENU.look && MODES[MENU.look] ? MENU.look : MENU.page === 'watch' ? w.mode : n.mode); syncLevels(); syncLobby();
}
function syncLevels() {
  for (const [sel, at, now, note] of [['#lvls .lvl', 'level', settings.difficulty, 'lvlnote'], ['#wlvls .lvl', 'wlevel', spectatePick().level, 'wlvlnote']]) { for (const b of document.querySelectorAll(sel)) { const on = b.dataset[at] === now; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); } if ($(note)) $(note).textContent = LEVELS[now][1]; }
}
function syncLobby() {
  const L = ROTA.lobby; if (!L) return; const row = r => `<li${r.player ? ' class="me"' : ''}><b>${hud.esc(r.name)}</b><span>${r.player ? '' : Math.round(r.ent.P.rank * 100)}</span></li>`;
  const list = (T, col) => `<section style="--team:${col}"><h3>${T[0].team ? 'Syndicate' : 'Vanguard'}<small>${T[0].player ? 'Your team' : 'Against you'}</small></h3><ul>${T.map(row).join('')}</ul></section>`, by = (a, b) => !!b.player - !!a.player || (b.ent?.P?.rank ?? 0) - (a.ent?.P?.rank ?? 0);
  const mine = L.R.filter(r => r.team === L.side).sort(by), rest = L.R.filter(r => r.team !== L.side).sort(by);
  setHtml($('mlobby'), `<div class="lhead"><h2>Lobby</h2><small>Rank 0 to 100</small></div>` + (MODES[settings.mode]?.solo ? `<section style="--team:var(--paper)"><h3>Everyone for themselves</h3><ul>${[...mine, ...rest].sort(by).map(row).join('')}</ul></section>` : list(mine, 'var(--cyan)') + list(rest, 'var(--red)')));
}

// ---------------------------------------------------------------- your android, in the staging area (00m_bay.js)
// The soldier of the game itself, in the team you are drawn into, with your gun, lit by the map. The camera frames it for the free space between the page's columns (#mstage).
const STAGE = { lamp: 1, m: null, map: '', at: V3(), yaw: 0, cam: V3(), dir: V3(), t: 0, off: false }, STAGE_D = 4.6, STAGE_SLOW = 0.4;   // how fast it breathes and shifts its weight: at full speed it fidgeted (Eliot, 2026-12-29)
// Where: `stage: [x, y, degrees]` in the map's own data (grid cell, which way the camera looks), or the open spot with the longest view behind it.
function stageSpot() {
  STAGE.map = MAP_ID; const S = MAP_DEF.stage, dirOf = deg => V3(Math.sin(deg * Math.PI / 180), 0, -Math.cos(deg * Math.PI / 180)); let best = -1e9;
  if (S) { STAGE.at.copy(gridToWorld(S[0], S[1])); STAGE.dir.copy(dirOf(S[2])); }
  else for (let y = 1; y < MAP.h - 1; y++) for (let x = 1; x < MAP.w - 1; x++) {
    let ok = true; const p = MAP.toWorld(x, y); for (let j = -1; j <= 1 && ok; j++) for (let i = -1; i <= 1; i++) if (!MAP.walkable(x + i, y + j) || Math.abs(MAP.toWorld(x + i, y + j).y - p.y) > 0.05) { ok = false; break; } if (!ok) continue;
    for (let a = 0; a < 360; a += 45) {
      const d = dirOf(a), c = p.clone().addScaledVector(d, -STAGE_D - 0.6); if (!lineClear(V3(p.x, p.y + 1, p.z), V3(c.x, p.y + 1.3, c.z)) || Math.abs(MAP.floorAt(c.x, c.z) - p.y) > 0.3) continue;
      const from = V3(p.x, p.y + 1.6, p.z), side = dirOf(a + 90); let far = 0; for (const s of [-0.35, 0, 0.35]) { const h = rayWorld(from, d.clone().addScaledVector(side, s).normalize(), 60); far += Math.min(45, h); }
      if (far > best) { best = far; STAGE.at.copy(p); STAGE.dir.copy(d); }
    }
  }
}
const _stV = V3();
function stageShow(on) { if (STAGE.m) STAGE.m.group.visible = on; }
function stageReady() {   // built once per team
  const team = ROTA.lobby?.side ?? 0; if (STAGE.m && STAGE.m.team !== team) { STAGE.m.team = team; STAGE.m.mesh.geometry.dispose(); STAGE.m.mesh.geometry = ownGeo(androidGeo(team, false)); }
  if (!STAGE.m) { STAGE.m = aside(() => buildBotModel(team)); STAGE.m.mesh.geometry = ownGeo(androidGeo(team, false)); ownValues(STAGE.m.mesh, () => setLamp(ARMOR_MAT, LAMP_K * STAGE.lamp)); } setModelGun(STAGE.m, loadoutGuns()[0].id); if (STAGE.map !== MAP_ID) { stageSpot(); setBarriers(0, 0); }
}
function stageTick(dt) {
  stageReady(); const S = STAGE, m = S.m, w = innerWidth, h = innerHeight, still = matchMedia('(prefers-reduced-motion:reduce)').matches; S.t += dt; m.group.visible = game.state !== 'loadout';   // there the gun has the stage
 
  const face = Math.atan2(S.dir.x, S.dir.z), turn = 0.42 + (still ? 0 : 0.03 * Math.sin(S.t * 0.13)); m.group.position.copy(S.at); m.group.position.y = MAP.floorAt(S.at.x, S.at.z); m.group.rotation.y = face + turn;
  aside(() => poseSoldier(m, { pitch: still ? 0 : 0.03 * Math.sin(S.t * 0.19), act: still ? gestureRest(m.dual) : gestureTick(dt, m.dual) }, still ? 0 : dt * STAGE_SLOW)); gestureHands(m); S.lamp = m.act?.lamp ?? 1;
  // Slow drift of the camera, a few centimetres, so the picture lives without drawing attention.
  const b = $('mstage').getBoundingClientRect(), box = b.height > 80 && b.width > 60 ? b : { left: 0, top: 0, width: w, height: h }, tall = Math.min(box.height, box.width * 1.5), side = still ? 0 : 0.16 * Math.sin(S.t * 0.17);
  camera.position.copy(m.group.position).addScaledVector(S.dir, -STAGE_D); camera.position.x += -S.dir.z * side; camera.position.z += S.dir.x * side; camera.position.y += 1.32; _stV.copy(m.group.position); _stV.y += 0.98; camera.lookAt(_stV);
  keyLight.intensity = MAP_ID === 'bay' ? 24 : 11; keyLight.position.copy(m.group.position).addScaledVector(S.dir, -2.3); keyLight.position.x += S.dir.z * 1.5; keyLight.position.z -= S.dir.x * 1.5; keyLight.position.y += 2.2;   // the lamp of the intro's hero shots, over your shoulder: the maps are dark
  camera.fov = clamp(THREE.MathUtils.radToDeg(2 * Math.atan(2.16 * h / tall / 2 / STAGE_D)), 18, 75); camera.aspect = w / h; camera.setViewOffset(w, h, Math.round(w / 2 - box.left - box.width / 2), Math.round(h / 2 - box.top - box.height / 2), w, h); STAGE.off = true;
}
function stageLeave() { stageShow(false); if (STAGE.off) { STAGE.off = false; setLamp(ARMOR_MAT, LAMP_K); keyLight.intensity = 0; camera.clearViewOffset(); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); } }

// ---------------------------------------------------------------- the vote after a match: three matches, and the bots vote too (Eliot: "make it feel natural")
// Each bot has lasting tastes of its own (by name), leans to maps that suit its gun and modes that suit its playstyle, and is tired of what was just played. Votes come one by one at uneven moments;
// from the first second to the last (Eliot, 2026-12-29); some never vote, a few follow the crowd or change their mind.
const VOTE_T = 12;
function tasteOf(...w) { let h = 2166136261; for (const c of w.join()) h = Math.imul(h ^ c.charCodeAt(0), 16777619); h = Math.imul(h ^ h >>> 15, 2246822507); h ^= h >>> 13; return (h >>> 0) / 4294967296; }
const OPENNESS = {};   // 0: tight, 1: long views. From how far the floor runs on in straight lines.
function mapOpenness(id) {
  if (OPENNESS[id] !== undefined) return OPENNESS[id]; const run = q => { const R = MAPS[q].rows, len = L => { let s = 0, n = 0; for (const r of L) for (const p of r.split(/[^.0-9a-z^v<>]+/i)) if (p) { s += p.length * p.length; n += p.length; } return n ? s / n : 0; }; return len(R.map(r => r.replace(/[#WHPmcR]/g, '|'))) + len([...R[0]].map((_, x) => R.map(r => r[x] ?? '|').join('').replace(/[#WHPmcR]/g, '|'))); };
  const all = Object.keys(MAPS).map(q => [q, run(q)]), lo = Math.min(...all.map(a => a[1])), hi = Math.max(...all.map(a => a[1])); for (const [q, v] of all) OPENNESS[q] = (v - lo) / (hi - lo || 1); return OPENNESS[id];
}
const GUN_VIEW = { sniper: 1, lmg: 0.75, ar: 0.55, smg: 0.25, shotgun: 0.1 };
function voteLiking(r, o) {
  const P = r.ent.P, S = P.S, M = MODES[o.mode], cat = String(WEAPONS[P.gun]?.cat || 'ar'), view = GUN_VIEW[cat] ?? 0.5, played = ROTA.modes.length - 1 - ROTA.modes.lastIndexOf(o.mode);
  return tasteOf(r.name, o.map) + 0.8 * tasteOf(r.name, o.mode, 'mode') - 0.6 * Math.abs(view - mapOpenness(o.map)) + 0.7 * (M.hold ? S.obj : S.aggro) - (ROTA.modes.includes(o.mode) ? 0.4 / (1 + played) : 0);
}
function startVote() {
  const m = { map: MAP_ID, mode: game.mode }, V = { t: 0, opts: [], mine: -1, by: new Map(), plan: [], done: null };
  if (game.spectate) { V.opts = [m]; return V; }   // Spectate keeps showing what you picked
  const kept = ROTA.then.filter(t => rotaMaps().includes(t.map) && rotaModes().includes(t.mode) && !sameMatch(t, m)), fits = kept.length > 1 && sameMatch(nextUp(), m) && kept.every(t => (t.map !== m.map || rotaMaps().length < 2) && (t.mode !== m.mode || rotaModes().length < 2)) && kept.every(t => !ROTA.done.has(t.map));
  rotaPlayed(m); V.opts = fits ? kept : rotaAfter(m); if (V.opts.length < 2) return V;
  let last = 0; const voters = shuffled(game.roster.filter(r => !r.player && !r.inactive && r.ent.P));
  for (const r of voters) {
    if (luck() < 0.06 + 0.12 * tasteOf(r.name, 'lazy')) continue;
    const t = 0.9 + (VOTE_T - 1.6) * luck() ** (1.7 - 1.1 * tasteOf(r.name, 'slow'));   // over the whole countdown: some are quick, some take their time
    V.plan.push({ t, r, crowd: luck() < 0.15 + 0.2 * tasteOf(r.name, 'crowd') });
    for (let at = t, odds = 0.2 + 0.25 * tasteOf(r.name, 'fickle'); luck() < odds; odds *= 0.35) { at += 1.2 + luck() * (VOTE_T - at); if (at > VOTE_T - 0.25) break; V.plan.push({ t: at, r, again: true }); }   // a few think again, up to the last moment
  }
  V.plan.sort((a, b) => a.t - b.t); for (const p of V.plan) { p.t = Math.max(p.t, last + 0.09 + 0.2 * luck()); last = p.t; } return V;
}
const voteCount = V => V.opts.map((_, i) => [...V.by.values()].filter(k => k === i).length + (V.mine === i ? 1 : 0));
function voteTick(V, t) {
  while (V.plan.length && V.plan[0].t <= t) {
    const p = V.plan.shift(), n = voteCount(V), top = Math.max(1, ...n), was = V.by.get(p.r); let best = -1e9, at = 0;
    V.opts.forEach((o, i) => { const s = voteLiking(p.r, o) + (p.crowd ? 1.6 * n[i] / top : 0) + 0.7 * luck() - (p.again && i === was ? 1.2 : 0); if (s > best) { best = s; at = i; } }); V.by.set(p.r, at);
  }
}
function castVote(i) { const V = game.vote; if (!game.over || game.finale() || game.moving || !V || V.opts.length < 2 || !V.opts[i]) return; V.mine = i; uiBlip('select'); syncVote(true); }
function voteResult(V) { const n = voteCount(V), top = Math.max(...n), L = V.opts.filter((_, i) => n[i] === top); return V.done ||= L[dice(L.length)]; }
function syncVote(force) {   // the cards above the buttons at the end of a match
  const V = game.vote, on = !!V && V.opts.length > 1; $('vote').classList.toggle('hidden', !on); if (!on) return;
  if (V !== syncVote.V) { syncVote.V = V; $('vote').innerHTML = V.opts.map((o, i) => `<button class="vopt" type="button" data-vote="${i}"><canvas></canvas><b>${mapName(o.map)}</b><span>${icon(MODES[o.mode].icon)}${MODES[o.mode].title}</span><i></i><u></u></button>`).join(''); document.querySelectorAll('.vopt').forEach((b, i) => drawPlan(b.firstElementChild, V.opts[i].map)); }
  const n = voteCount(V), top = Math.max(...n); document.querySelectorAll('.vopt').forEach((b, i) => { b.classList.toggle('on', V.mine === i); b.classList.toggle('lead', n[i] === top && top > 0); b.setAttribute('aria-pressed', V.mine === i); setHtml(b.children[3], '<s></s>'.repeat(n[i])); const w = `${n[i]} ${n[i] === 1 ? 'vote' : 'votes'}${V.mine === i ? ', yours too' : ''}`; if (b.children[4].textContent !== w) b.children[4].textContent = w; });
}
$('vote').addEventListener('click', e => { const b = e.target.closest('[data-vote]'); if (b) { castVote(+b.dataset.vote); if (e.detail) b.blur(); } });   // a click must not keep the focus, or Enter votes again instead of playing again
addEventListener('keydown', e => { const i = ['Digit1', 'Digit2', 'Digit3'].indexOf(e.code); if (i >= 0 && game.state === 'play' && game.over) castVote(i); });

// Where the highlight goes on the Play page when nothing lies in line: the column on the left and Deploy below it are one round.
// On every page: left from whatever stands furthest left goes to the rail (it went round to the right-hand side; Eliot, 2026-12-29).
function menuHint(el, dx, dy) {
  if (el.closest('#rail')) return null;
  const at = b => b.getBoundingClientRect(), a = at(el), L = dx < 0 ? navItems().filter(b => b !== el && !b.closest('#rail') && at(b).right < a.left + 2) : [];
  if (dx < 0 && !L.some(b => at(b).top < a.bottom && at(b).bottom > a.top)) {
    if (!['play', 'mload'].includes(el.id) || !L.length) return railOn();
    const mid = b => Math.abs(at(b).top + at(b).bottom - a.top - a.bottom); return L.sort((p, q) => mid(p) - mid(q))[0];   // below the android: the column beside it comes first
  }
  if (MENU.page !== 'play' || !el.closest('#pplay')) return null;
  const col = [...document.querySelectorAll('#pplay button')].filter(b => b.id !== 'play' && b.id !== 'mload' && b.offsetParent), bottom = $('play').offsetParent ? $('play') : null, R = b => b.getBoundingClientRect(), foot = el.id === 'play' || el.id === 'mload';
  if (!col.length || !bottom) return null;
  if (foot) return dy > 0 ? col[0] : null;
  if (!col.includes(el)) return null;
  if (dy > 0 && !col.some(b => R(b).top > R(el).bottom - 2)) return bottom;
  if (dy < 0 && !col.some(b => R(b).bottom < R(el).top + 2)) return bottom;
  if (dx > 0 && !col.some(b => R(b).left > R(el).right - 2 && R(b).top < R(el).bottom && R(b).bottom > R(el).top)) return $('mload').offsetParent ? $('mload') : bottom;
  return null;
}
