// =====================================================================  match intro: squad cutscene, countdown, corner pens
// Each team starts in its own pen in opposite corners: Vanguard south-west, Syndicate north-east.
// Positions are in grid units (a cell spans [x, x+1)); Syndicate is the 180° mirror of Vanguard, unless the map has `enemy: { start, pen }`.
const INTRO_LEN = 6.6, COUNT_LEN = 5;   // the opening music is written to these and to the camera cuts at 2.2 and 4.6 s (`score` in tools/sound/sfx_design.py)
// Squad slots (order: YOU/lead, then squadmates) come from the active map, read fresh so map switches apply.
const gridToWorld = (gx, gy, out = V3()) => { out.set((gx - MAP.w / 2) * CELL, 0, (gy - MAP.h / 2) * CELL); out.y = MAP.floorAt(out.x, out.z); return out; };   // on the floor there
function startSlot(team, i) {
  // Front row first (you lead), then the back row for squads larger than the front row.
  const own = team === 1 ? MAP_DEF.enemy : null, S = own ? own.start : MAP_DEF.start, k = i - S.gx.length;   // own: a map that isn't the same after a half turn says where Syndicate starts
  const p = k < 0 ? gridToWorld(S.gx[i], S.gy) : gridToWorld(...S.back[k % S.back.length]);
  if (team === 1 && !own) { p.set(-p.x, 0, -p.z); const [sx, sy] = S.enemyShift || MAP_DEF.enemyShift || [0, 0]; p.x += sx * CELL; p.z += sy * CELL; p.y = MAP.floorAt(p.x, p.z); }
  return { pos: p, yaw: team === 0 ? -0.2 : Math.PI - 0.2 };
}

// Hex-grid energy barrier texture.
function barrierTex() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = 'rgba(255,255,255,0.05)'; g.fillRect(0, 0, 128, 128);
  g.strokeStyle = 'rgba(255,255,255,0.85)'; g.lineWidth = 1.6;
  const r = 16, h = r * Math.sqrt(3);
  for (let row = -1; row < 6; row++) for (let col = -1; col < 4; col++) {
    const cx = col * r * 3 + (row % 2 ? r * 1.5 : 0), cy = row * h / 2;
    g.beginPath();
    for (let k = 0; k < 6; k++) { const a = Math.PI / 3 * k; g.lineTo(cx + r * Math.cos(a), cy + r * Math.sin(a)); }
    g.closePath(); g.stroke();
  }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
let BARRIER_H = 4.6, barriers = [];
function rebuildBarriers() {
  for (const b of barriers) { scene.remove(b); for (const c of b.children) if (c.material.map) { c.geometry.dispose(); c.material.map.dispose(); } }
  const s0 = startSlot(0, 0).pos; BARRIER_H = Math.min(4.6, MAP.roofAt(s0.x, s0.z) - s0.y - 0.3);
  barriers = [0, 1].map(team => {
  const grp = new THREE.Group(), tex = barrierTex();
  const mat = new THREE.MeshBasicMaterial({ map: tex, color: TEAM_COLOR[endOf(team)].clone().multiplyScalar(0.85), transparent: true, opacity: 0.3,
    side: THREE.DoubleSide, depthWrite: false, blending: lookNow().solid ? THREE.NormalBlending : THREE.AdditiveBlending, fog: false });
  const edgeMat = neonMat(TEAM_COLOR[endOf(team)], 2);   // whoever starts at this end
  // Skydock: front wall along gy=25 from gx 5..11, side wall along gx=5 from gy 25..27 (mirrored for Syndicate).
  const own = team === 1 ? MAP_DEF.enemy : null, walls = (own ? own.pen : MAP_DEF.pen).map(([a1, b1, a2, b2]) => [gridToWorld(a1, b1), gridToWorld(a2, b2)]);
  for (const [a, b] of walls) {
    if (team === 1 && !own) { const [sx, sy] = MAP_DEF.enemyShift || [0, 0]; a.set(-a.x + sx * CELL, 0, -a.z + sy * CELL); b.set(-b.x + sx * CELL, 0, -b.z + sy * CELL); }
    const len = a.distanceTo(b), mid = a.clone().add(b).multiplyScalar(0.5), ang = Math.atan2(b.x - a.x, b.z - a.z) - Math.PI / 2;
    const wallTex = tex.clone(); wallTex.repeat.set(len / 2, BARRIER_H / 2); wallTex.needsUpdate = true;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(len, BARRIER_H), mat.clone()); m.material.map = wallTex;
    m.position.set(mid.x, BARRIER_H / 2, mid.z); m.rotation.y = ang; grp.add(m);
    for (const y of [BARRIER_H]) {
      const e = new THREE.Mesh(unitBox, edgeMat); e.scale.set(len, 0.08, 0.08); e.position.set(mid.x, y, mid.z); e.rotation.y = ang; grp.add(e);
    }
  }
  grp.position.y = startSlot(team, 0).pos.y;   // a pen stands on level floor
  grp.userData = { team: endOf(team), mats: grp.children.filter(c => c.material.map).map(c => c.material) };
  scene.add(grp);
  return grp;
  });
}
rebuildBarriers();
function setBarriers(h01, t) {
  for (const b of barriers) {
    b.visible = h01 > 0.001 && !SOLO;
    b.scale.y = Math.max(h01, 0.001);
    for (const m of b.userData.mats) { m.map.offset.y = -t * 0.25; m.opacity = 0.26 + 0.06 * Math.sin(t * 9); }
  }
}

// Your own body, only seen in the cutscene, plus a key light for the hero shots (always in the scene so shaders never recompile).
let selfModel = null; const selfModels = [];   // one per team
const keyLight = new THREE.PointLight(0xbfe9ff, 0, 9, 1.6); scene.add(keyLight);

const intro = {
  tags: [],
  start() { return rules().startAt?.(game.roster.find(r => !r.inactive)) || startSlot(player.team, game.place); },
  begin() {
    if (selfModel) selfModel.group.visible = false; const my = player.team; selfModel = selfModels[my] ||= buildBotModel(my);
    const s = this.start();
    selfModel.group.position.copy(s.pos); selfModel.group.rotation.y = s.yaw; selfModel.group.visible = !game.spectate;   // spectating: ACE stands in your spot
    $('cyou').innerHTML = game.spectate ? '<span>SPECTATE · BOT TESTING</span><b>WATCHING</b>' : `<span>${SOLO ? 'FREE FOR ALL' : `${TEAM_NAME[my]} · OPERATOR`}</span><b>YOU</b>`;
    setBarriers(1, 0);
    $('cine').classList.remove('hidden'); $('cine').classList.remove('off');
    $('countsub').style.opacity = $('count').style.opacity = ''; $('count').textContent = '';   // left during the last countdown, its line stayed on all through this intro (Eliot, 2027-01-01)
    const squad = game.roster.filter(r => r.team === player.team && !r.inactive && !SOLO);
    $('ctags').innerHTML = squad.map(r => `<div class="ctag"><b>${hud.esc(r.name)}</b><span>${r.player ? 'OPERATOR' : TEAM_NAME[my]}</span></div>`).join('');
    this.tags = [...$('ctags').children];
    $('cteam').innerHTML = SOLO ? '<b>NO TEAMS</b><span>Everyone for themselves</span>' : `<b>${TEAM_NAME[my]}</b><span>${squad.map(r => hud.esc(r.name)).join(' · ')}</span>`;
  },
  // Everyone for themselves: down over the map (indoors down the hall), once round you, then in on you. The same cuts, the music is written to them.
  soloShot(t) {
    const S = this.start(), me = S.pos, O = this.solo?.S === S ? this.solo : (this.solo = { S, r: 0 }), fwd = dirFrom(S.yaw, 0), side = V3(fwd.z, 0, -fwd.x), eye = V3(me.x, me.y + 1.45, me.z), at = a => fwd.clone().multiplyScalar(Math.cos(a)).addScaledVector(side, Math.sin(a));
    if (!O.r) { O.r = 5; for (let k = 0; k <= 8; k++) O.r = Math.min(O.r, rayWorld(eye, at(lerp(1.5, 0.35, k / 8)), 6) - 0.45); O.r = Math.max(O.r, 1.3); O.f = clamp(rayWorld(eye, at(0.12), 6) - 0.45, 1.75, 4.8); }
    if (t < 2.2) {
      const a = t / 2.2, e = a * a * (3 - 2 * a), c = MAP_DEF.crane;
      if (c) { const C = MAP.ceiling, [[ax, ay, ah = C - 1.9], [bx, by, bh = C - 1.4]] = c, A = gridToWorld(ax, ay), B = gridToWorld(bx, by), to = startSlot(0, 0).pos; return [V3(lerp(A.x, B.x, e), lerp(ah, bh, e), lerp(A.z, B.z, e)), to.setY(to.y + lerp(1.6, 1.3, e))]; }
      return [V3(me.x + fwd.x * lerp(20, 9, e) + side.x * 6, me.y + lerp(32, 13, e), me.z + fwd.z * lerp(20, 9, e) + side.z * 6), V3(me.x, me.y + 1.2, me.z)];
    }
    if (t < 4.6) { const a = (t - 2.2) / 2.4, p = eye.clone().addScaledVector(at(lerp(1.5, 0.35, a)), O.r); p.y = me.y + lerp(0.9, 1.35, a); return [p, V3(me.x, me.y + 1.2, me.z)]; }
    const a = clamp((t - 4.6) / 2.0, 0, 1), e = 1 - (1 - a) ** 3, p = me.clone().addScaledVector(at(lerp(0.12, 0.14, e)), lerp(O.f, 1.7, e)); p.y = me.y + lerp(1.2, 1.7, e); return [p, V3(me.x, me.y + lerp(1.5, 1.66, e), me.z)];
  },
  // Camera shots. Each returns [position, lookAt].
  shot(t) {
    if (SOLO) return this.soloShot(t);
    const my = player.team, own = my === 1 ? MAP_DEF.enemy : null, s = startSlot(my, game.place), me = s.pos, fwd = dirFrom(s.yaw, 0), k = my ? -1 : 1;   // k: Syndicate's end is Vanguard's after a half turn
    const GX = (own ? own.start : MAP_DEF.start).gx, center = GX.reduce((c, _, i) => c.add(startSlot(my, i).pos), V3()).multiplyScalar(1 / GX.length), Y = center.y; center.y += 1.4;
    if (t < 2.2) {            // 1: high crane down over the arena onto the corner
      const a = t / 2.2, e = a * a * (3 - 2 * a);
      const crane = own ? own.crane : MAP_DEF.crane; if (crane) {   // indoors (or a map that says so: grid x, y, metres above 0): glide down the hall under the ceiling toward the squad
        const C = MAP.ceiling;
        const [[ax, ay, ah = C - 1.9], [bx, by, bh = C - 1.4]] = crane, at = (x, y) => { const p = gridToWorld(x, y); return my && !own ? p.multiplyScalar(-1) : p; }, A = at(ax, ay), B = at(bx, by);
        return [V3(lerp(A.x, B.x, e), lerp(ah, bh, e), lerp(A.z, B.z, e)), center.clone().setY(Y + lerp(1.6, 1.3, e))];
      }
      return [V3(k * lerp(14, -6, e), lerp(30, 15, e), k * lerp(-14, 10, e)), center.clone().setY(Y + lerp(4, 2, e))];
    }
    if (t < 4.6) {            // 2: low tracking dolly along the line, outside the barrier
      const a = (t - 2.2) / 2.4;
      const x = center.x + k * lerp(4, -8, a), z = center.z - 6.2 * k;
      return [V3(x, Math.min(Y + lerp(3.0, 2.3, a), MAP.roofAt(x, z) - 0.6), z), V3(x + k * (a * 3 - 1.5), Y + 1.15, center.z)];
    }
    const a = clamp((t - 4.6) / 2.0, 0, 1), e = 1 - (1 - a) ** 3;   // 3: push in on you
    const side = V3(fwd.z, 0, -fwd.x);
    const back = game.place >= GX.length;   // from the back row: start between the rows, or the camera goes through someone
    const p = me.clone().addScaledVector(fwd, lerp(back ? 2.3 : 4.8, 1.7, e)).addScaledVector(side, lerp(back ? 0.7 : 1.6, 0.25, e)); p.y = me.y + lerp(1.2, 1.7, e);
    return [p, me.clone().setY(me.y + lerp(1.5, 1.66, e))];
  },
  update(t) {
    const [p, look] = this.shot(t);
    camera.position.copy(p); camera.up.set(0, 1, 0); camera.lookAt(look);
    keyLight.intensity = t < 4.6 ? 0 : 2.6; keyLight.position.copy(p).lerp(look, 0.3).add(V3(0, 1.6, 0));
    const f = vfov(t < 2.2 ? 80 : t < 4.6 ? 62 : lerp(60, 48, clamp((t - 4.6) / 2, 0, 1)));
    if (Math.abs(camera.fov - f) > 0.01) { camera.fov = f; camera.updateProjectionMatrix(); }
    // Idle: breathing bob and a little look-around for everyone on screen.
    const bodies = [selfModel, ...game.roster.filter(r => !r.player).map(r => r.ent.model)];
    const dt = clamp(t - (this.lastT ?? t), 0, 0.1); this.lastT = t; bodies.forEach((m, i) => { if (m) poseSoldier(m, { pitch: Math.sin(t * 0.9 + i) * 0.05 }, dt); });
    setBarriers(1, t);
    // Titles.
    $('ctitle').style.opacity = t < 2.2 ? clamp(Math.min(t - 0.3, 2.1 - t) / 0.35, 0, 1) : 0;
    $('cteam').style.opacity = t >= 2.2 && t < 4.6 ? clamp(Math.min(t - 2.4, 4.5 - t) / 0.3, 0, 1) : 0;
    $('cyou').style.opacity = t >= 4.6 ? clamp(Math.min(t - 4.9, 6.2 - t) / 0.3, 0, 1) : 0;
    // Name tags over heads in the dolly shot.
    const squad = game.roster.filter(r => r.team === player.team && !r.inactive && !SOLO);
    this.tags.forEach((el, i) => {
      const pos = (squad[i].player ? selfModel.group.position : squad[i].ent.pos).clone().add(V3(0, 2.35, 0)).project(camera);
      const on = t >= 2.4 && t < 4.5 && pos.z < 1 && Math.abs(pos.x) < 1.05;
      el.style.opacity = on ? clamp(Math.min(t - 2.4, 4.5 - t) / 0.25, 0, 1) : 0;
      if (on) el.style.transform = `translate(${(pos.x * 0.5 + 0.5) * innerWidth}px, ${(-pos.y * 0.5 + 0.5) * innerHeight}px) translate(-50%, -100%)`;
    });
    // Fades: in from black, out to black at the end.
    $('fade').style.opacity = t < 0.5 ? 1 - t / 0.5 : t > INTRO_LEN - 0.6 ? clamp((t - (INTRO_LEN - 0.6)) / 0.5, 0, 1) : 0;
  },
  end() {
    keyLight.intensity = 0;
    if (selfModel) selfModel.group.visible = false;
    $('cine').classList.add('off');
    this.tags.forEach(el => (el.style.opacity = 0));
    for (const id of ['ctitle', 'cteam', 'cyou']) $(id).style.opacity = 0;
  },
  hide() { this.end(); stopIntroMusic(); $('cine').classList.add('hidden'); $('fade').style.opacity = 0; $('count').textContent = ''; setBarriers(0, 0); },
};
