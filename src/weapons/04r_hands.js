// =====================================================================  your hands: the android's own gauntlets, fitted to each gun
// Hands are drawn once (gauntlet, 04g_guns.js) and placed by which way palm and fingers point and which spot in the palm touches
// the gun. The left one is turned by the reload keys (05r_reload.js); its resting turn is LH_PALM / LH_FING.
const LH_PALM = V3(0.1, 1, 0.15), LH_FING = V3(0.72, 0.05, -0.7);
const handBasis = (palm, fing) => { const y = palm.clone().normalize().negate(), z = fing.clone().addScaledVector(y, -fing.dot(y)).normalize().negate(); return new THREE.Matrix4().makeBasis(V3().crossVectors(y, z), y, z); };
function handTurn(palm, fing) { const e = new THREE.Euler().setFromRotationMatrix(handBasis(palm, fing).multiply(handBasis(LH_PALM, LH_FING).invert())); return [e.x, e.y, e.z].map(THREE.MathUtils.radToDeg); }
// Your gauntlets carry your team's paint: each piece keeps how it is built, Syndicate's red ones are made when first needed.
const HAND_PARTS = []; let handTeam = 0;
// Your hands change shape (bendHand): on the gun each has the grip made for that gun (GRIPS, 04f_grips.js, worked out by tools/poses/grips.py: every finger
// closed until it touches), and while reloading the left one opens, closes round the magazine, hooks the handle or picks up a shell (Eliot, 2026-12-27).
const HAND_OPEN = [0.16, 0.28, 0.2, 0.2, 0.34, 0.24, 0.27, 0.42, 0.28, 0.36, 0.5, 0.3, 0.8, -0.75, 0, 0.18, 0.1], HAND_HOOK = [0.45, 1.2, 0.75, 0.5, 1.25, 0.8, 0.7, 1.3, 0.85, 0.85, 1.35, 0.9, 0.55, -0.9, 0.1, 0.25, 0.15];
const flatPose = g => [...g.f.flat(), ...g.t], handMesh = (make, hold) => { const p = { make, hold: hold?.hold, bones: hold, geo: {}, pose: hold?.pose }; p.m = new THREE.Mesh(handGeo(p, handTeam), ARMOR_FP); HAND_PARTS.push(p); return p.m; };
function handGeo(p, team) {
  if (p.geo[team]) return p.geo[team]; const g = p.geo[team] = p.make(armorTints(team)); if (!p.bones) return g;
  // Each finger's corners as seen from its own bone, so any pose can be put together from them.
  const inv = [null], n = new THREE.Matrix3(), v = V3(), P = g.attributes.position, N = g.attributes.normal, K = g.attributes.tag; for (let i = 0; i < 5; i++) for (const M of fingerBones(p.bones.base, p.bones.side, i, p.bones.pose)) inv.push(M.invert());
  const u = g.userData = { tag: Uint8Array.from(K.array), p: P.array.slice(), n: N.array.slice(), pose: p.bones.pose }; g.deleteAttribute('tag');
  for (let i = 0; i < u.tag.length; i++) { const M = inv[u.tag[i]]; if (!M) continue; v.fromBufferAttribute(P, i).multiplyScalar(100).applyMatrix4(M).multiplyScalar(0.01).toArray(u.p, i * 3); v.fromBufferAttribute(N, i).applyMatrix3(n.setFromMatrix4(M)).toArray(u.n, i * 3); }
  return g;
}
function bendHand(p, pose) {
  p.pose = pose; const g = p.m.geometry, u = g.userData; if (u.pose === pose || u.pose.every((v, i) => Math.abs(v - pose[i]) < 1e-3)) return; u.pose = pose;
  const E = [null], P = g.attributes.position, N = g.attributes.normal, a = P.array, b = N.array, q = u.p, m = u.n; for (let i = 0; i < 5; i++) for (const M of fingerBones(p.bones.base, p.bones.side, i, pose)) E.push(M.elements);
  for (let i = 0, k = 0; i < u.tag.length; i++, k += 3) { const e = E[u.tag[i]]; if (!e) continue; for (let c = 0; c < 3; c++) { a[k + c] = e[c] * q[k] + e[4 + c] * q[k + 1] + e[8 + c] * q[k + 2] + e[12 + c] * 0.01; b[k + c] = e[c] * m[k] + e[4 + c] * m[k + 1] + e[8 + c] * m[k + 2]; } }
  P.needsUpdate = N.needsUpdate = true;
}
const poseHand = (hold, pose) => { for (const p of HAND_PARTS) if (p.hold === hold) bendHand(p, pose); };
function paintHands(team) { if (team === handTeam) return; handTeam = team; for (const p of HAND_PARTS) { p.m.geometry = handGeo(p, team); if (p.bones) bendHand(p, p.pose); } }
{
  const side = { l: -1, r: 1 };
  // contact: the spot in the palm (metres from the wrist: right, up, back) that touches the gun at `at`.
  const fit = (hand, s, palm, fing, contact, at, curl, o) => {
    const base = handBasis(palm, fing), pose = handPose(curl, o), m = handMesh(C => { const b = new GunBuilder(); b.frame = base.clone(); return b.merged(gauntlet(b, ARMOR_FP, C, side[s], pose)); }, { hold: o.hold, base, side: side[s], pose });
    m.position.copy(at).sub(contact.clone().applyMatrix4(handBasis(palm, fing))); hand.add(m); hand.userData.wrist = m.position.clone(); return m;
  };
  // Forearm from the wrist (at 0) back towards the elbow (+z).
  const forearm = s => { const m = handMesh(C => { const b = new GunBuilder(); b.frame = new THREE.Matrix4().makeBasis(V3(1, 0, 0), V3(0, 0, 1), V3(0, -1, 0)).setPosition(0, 0, 28.5); foreArmor(b, ARMOR_FP, C, side[s]); b.tint = C.dark; b.tube(ARMOR_FP, [0, 0, -31], [[0, 3], [2, 3.3], [30, 4.8], [48, 5.4]], 'u', 18); return b.merged(); }); m.rotation.z = side[s] * 0.8; const g = new THREE.Group(); g.add(m); return g; };   // rolled so the painted plate and its light face you
  fit(VM.lh, 'l', LH_PALM, LH_FING, V3(0, -0.02, -0.075), V3(0, 0, 0), [0.75, 1.0, 0.7], { thumb: 0.35, hold: 'l' });
  fit(VM.rh, 'r', V3(-1, 0, 0), V3(-0.05, 0.02, -1), V3(0, -0.018, -0.07), V3(0.014, 0.005, 0), [0.95, 1.35, 0.9], { trigger: 0.78, thumb: 0.6, hold: 'r' });
  // With a gun in each hand the left one is the right one's mirror image.
  VM.lg = new THREE.Group(); VM.root.add(VM.lg); VM.lg.visible = false; fit(VM.lg, 'l', V3(1, 0, 0), V3(0.05, 0.02, -1), V3(0, -0.018, -0.07), V3(-0.014, 0.005, 0), [0.95, 1.35, 0.9], { trigger: 0.78, thumb: 0.6, hold: 'r' });
  VM.larm.add(forearm('l')); VM.rarm.add(forearm('r'));
  // A pair for the breaching charge (05v_charge.js), made when first needed: wrist at 0, the hand turns inside `o`, the forearm points where it's told.
  VM.chargeHand = (s, hold = 'c' + s) => { const o = new THREE.Group(), hand = new THREE.Group(), palm = V3(0, 0, 1), fing = V3(s === 'l' ? 1 : -1, 0, 0); fit(hand, s, palm, fing, V3(), V3(), [0.6, 0.6, 0.5], { thumb: 0.4, hold }); const arm = forearm(s); o.add(hand, arm); return { o, hand, arm, inv: new THREE.Quaternion().setFromRotationMatrix(handBasis(palm, fing)).invert() }; };
  // The frag, held upright in the left hand, with its forearm.
  const h = fit(VM.gren, 'l', V3(1, 0, 0.25), V3(0.25, 0.12, -1), V3(0, -0.018, -0.082), V3(-0.024, -0.006, 0.004), [0.8, 1.1, 0.8], { thumb: 0.5, hold: 'g' }), fa = forearm('l'); fa.position.copy(h.position); fa.lookAt(V3(-0.1, -0.3, 0.25)); VM.gren.add(fa); VM.fragArm = fa; fa.userData.q = fa.quaternion.clone(); VM.fragBase = handBasis(V3(1, 0, 0.25), V3(0.25, 0.12, -1)).invert(); VM.fragHold = HAND_PARTS.find(p => p.hold === 'g').pose;
}
// Pistols: the left hand wraps the right; racking a slide or pulling a handle turns it over.
function HAND_FIT(g, id, D) {
  const pistol = WEAPONS[id].slot === 'pistol'; g.rh = D.rh || (pistol ? [0.004, -0.099, 0.045] : null);
  if (pistol && g.slide) g.handle = [-0.012, g.slide.position.y + 0.02, g.slide.position.z + 0.05];
  g.handleRot = pistol ? handTurn(V3(0.55, -1, 0), V3(0.8, 0.35, -0.6)) : handTurn(V3(1, -0.35, 0.1), V3(0.15, 0.25, -1));
}
showGun('rifle');
