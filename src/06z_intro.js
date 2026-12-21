// =====================================================================  match intro: squad cutscene, countdown, corner pens
// Each team starts in its own pen in opposite corners: Vanguard south-west, Syndicate north-east.
// Positions are in grid units (a cell spans [x, x+1)); Syndicate is the 180° mirror of Vanguard.
const INTRO_LEN = 6.6, COUNT_LEN = 5;
// Squad slots (order: YOU/lead, then squadmates) come from the active map, read fresh so map switches apply.
const startGX = () => MAP_DEF.start.gx, startGY = () => MAP_DEF.start.gy;
const gridToWorld = (gx, gy, out = V3()) => out.set((gx - MAP.w / 2) * CELL, 0, (gy - MAP.h / 2) * CELL);
function startSlot(team, i) {
  // Front row first (you lead), then the back row for squads larger than the front row.
  const S = MAP_DEF.start, k = i - S.gx.length;
  const p = k < 0 ? gridToWorld(S.gx[i], S.gy) : gridToWorld(...S.back[k % S.back.length]);
  if (team === 1) { p.set(-p.x, 0, -p.z); const [sx, sy] = S.enemyShift || MAP_DEF.enemyShift || [0, 0]; p.x += sx * CELL; p.z += sy * CELL; }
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
  for (const b of barriers) scene.remove(b);
  BARRIER_H = Math.min(4.6, MAP.ceiling - 0.3);
  barriers = [0, 1].map(team => {
  const grp = new THREE.Group(), tex = barrierTex();
  const mat = new THREE.MeshBasicMaterial({ map: tex, color: TEAM_COLOR[team].clone().multiplyScalar(0.85), transparent: true, opacity: 0.3,
    side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
  const edgeMat = neonMat(TEAM_COLOR[team], 2);
  // Front wall along gy=25 from gx 5..11, side wall along gx=5 from gy 25..27 (mirrored for Syndicate).
  const walls = MAP_DEF.pen.map(([a1, b1, a2, b2]) => [gridToWorld(a1, b1), gridToWorld(a2, b2)]);
  for (const [a, b] of walls) {
    if (team === 1) { const [sx, sy] = MAP_DEF.enemyShift || [0, 0]; a.set(-a.x + sx * CELL, 0, -a.z + sy * CELL); b.set(-b.x + sx * CELL, 0, -b.z + sy * CELL); }
    const len = a.distanceTo(b), mid = a.clone().add(b).multiplyScalar(0.5), ang = Math.atan2(b.x - a.x, b.z - a.z) - Math.PI / 2;
    const wallTex = tex.clone(); wallTex.repeat.set(len / 2, BARRIER_H / 2); wallTex.needsUpdate = true;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(len, BARRIER_H), mat.clone()); m.material.map = wallTex;
    m.position.set(mid.x, BARRIER_H / 2, mid.z); m.rotation.y = ang; grp.add(m);
    for (const y of [BARRIER_H]) {
      const e = new THREE.Mesh(unitBox, edgeMat); e.scale.set(len, 0.08, 0.08); e.position.set(mid.x, y, mid.z); e.rotation.y = ang; grp.add(e);
    }
  }
  grp.userData = { team, mats: grp.children.filter(c => c.material.map).map(c => c.material) };
  scene.add(grp);
  return grp;
  });
}
rebuildBarriers();
function setBarriers(h01, t) {
  for (const b of barriers) {
    b.visible = h01 > 0.001;
    b.scale.y = Math.max(h01, 0.001);
    for (const m of b.userData.mats) { m.map.offset.y = -t * 0.25; m.opacity = 0.26 + 0.06 * Math.sin(t * 9); }
  }
}

// Your own body, only seen in the cutscene, plus a key light for the hero shots (always in the scene so shaders never recompile).
let selfModel = null;
const keyLight = new THREE.PointLight(0xbfe9ff, 0, 9, 1.6); scene.add(keyLight);

const intro = {
  tags: [],
  begin() {
    if (!selfModel) selfModel = buildBotModel(0);
    const s = startSlot(0, 0);
    selfModel.group.position.copy(s.pos); selfModel.group.rotation.y = s.yaw; selfModel.group.visible = !game.spectate;   // spectating: ACE stands in your spot
    $('cyou').innerHTML = game.spectate ? '<span>SPECTATE · BOT TESTING</span><b>WATCHING</b>' : '<span>VANGUARD · OPERATOR</span><b>YOU</b>';
    setBarriers(1, 0);
    $('cine').classList.remove('hidden'); $('cine').classList.remove('off');
    const squad = game.roster.filter(r => r.team === 0 && !r.inactive);
    $('ctags').innerHTML = squad.map(r => `<div class="ctag"><b>${hud.esc(r.name)}</b><span>${r.player ? 'OPERATOR' : 'VANGUARD'}</span></div>`).join('');
    this.tags = [...$('ctags').children];
    $('cteam').innerHTML = `<b>${TEAM_NAME[0]}</b><span>${squad.map(r => hud.esc(r.name)).join(' · ')}</span>`;
    play2D('orbital', 0.35, 0.7);
  },
  // Camera shots. Each returns [position, lookAt].
  shot(t) {
    const s = startSlot(0, 0), me = s.pos, fwd = dirFrom(s.yaw, 0);
    const GX = startGX(), midGX = GX.reduce((a, b) => a + b, 0) / GX.length, center = gridToWorld(midGX, startGY()).setY(1.4);
    if (t < 2.2) {            // 1: high crane down over the arena onto the corner
      const a = t / 2.2, e = a * a * (3 - 2 * a);
      if (MAP.ceiling < 50) {   // indoors: glide down the hall under the ceiling toward the squad
        const C = MAP.ceiling;
        const [[ax, ay], [bx, by]] = MAP_DEF.crane, A = gridToWorld(ax, ay), B = gridToWorld(bx, by);
        return [V3(lerp(A.x, B.x, e), lerp(C - 0.5, C - 1.4, e), lerp(A.z, B.z, e)), center.clone().setY(lerp(1.6, 1.3, e))];
      }
      return [V3(lerp(14, -6, e), lerp(30, 15, e), lerp(-14, 10, e)), center.clone().setY(lerp(4, 2, e))];
    }
    if (t < 4.6) {            // 2: low tracking dolly along the line, outside the barrier
      const a = (t - 2.2) / 2.4;
      const x = lerp(center.x + 4, center.x - 8, a);
      return [V3(x, Math.min(lerp(3.0, 2.3, a), MAP.ceiling - 0.6), center.z - 6.2), V3(x - 1.5 + a * 3, 1.15, center.z)];
    }
    const a = clamp((t - 4.6) / 2.0, 0, 1), e = 1 - (1 - a) ** 3;   // 3: push in on you
    const side = V3(fwd.z, 0, -fwd.x);
    const p = me.clone().addScaledVector(fwd, lerp(4.8, 1.7, e)).addScaledVector(side, lerp(1.6, 0.25, e)); p.y = lerp(1.2, 1.7, e);
    return [p, me.clone().setY(lerp(1.5, 1.66, e))];
  },
  update(t) {
    const [p, look] = this.shot(t);
    camera.position.copy(p); camera.up.set(0, 1, 0); camera.lookAt(look);
    keyLight.intensity = t < 4.6 ? 0 : 2.6; keyLight.position.copy(p).lerp(look, 0.3).add(V3(0, 1.6, 0));
    const f = vfov(t < 2.2 ? 80 : t < 4.6 ? 62 : lerp(60, 48, clamp((t - 4.6) / 2, 0, 1)));
    if (Math.abs(camera.fov - f) > 0.01) { camera.fov = f; camera.updateProjectionMatrix(); }
    if (t >= 2.2 && this.lastT < 2.2) play2D('pad', 0.35, 0.8);
    if (t >= 4.6 && this.lastT < 4.6) play2D('boost', 0.4, 0.6);
    this.lastT = t;
    // Idle: breathing bob and a little look-around for everyone on screen.
    const bodies = [selfModel, ...game.roster.filter(r => !r.player).map(r => r.ent.model)];
    bodies.forEach((m, i) => { if (m) { m.root.position.y = 0.96 + Math.sin(t * 2.1 + i * 1.7) * 0.012; m.root.rotation.x = Math.sin(t * 0.9 + i) * 0.04; } });
    setBarriers(1, t);
    // Titles.
    $('ctitle').style.opacity = t < 2.2 ? clamp(Math.min(t - 0.3, 2.1 - t) / 0.35, 0, 1) : 0;
    $('cteam').style.opacity = t >= 2.2 && t < 4.6 ? clamp(Math.min(t - 2.4, 4.5 - t) / 0.3, 0, 1) : 0;
    $('cyou').style.opacity = t >= 4.6 ? clamp(Math.min(t - 4.9, 6.2 - t) / 0.3, 0, 1) : 0;
    // Name tags over heads in the dolly shot.
    const squad = game.roster.filter(r => r.team === 0 && !r.inactive);
    this.tags.forEach((el, i) => {
      const pos = (squad[i].player ? selfModel.group.position : squad[i].ent.pos).clone().setY(2.35).project(camera);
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
  hide() { this.end(); $('cine').classList.add('hidden'); $('fade').style.opacity = 0; $('count').textContent = ''; setBarriers(0, 0); },
};
