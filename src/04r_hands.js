// =====================================================================  your hands: the android's own gauntlets, fitted to each gun
// Hands are drawn once (gauntlet, 04g_guns.js) and placed by which way palm and fingers point and which spot in the palm touches
// the gun. The left one is turned by the reload keys (05r_reload.js); its resting turn is LH_PALM / LH_FING.
const LH_PALM = V3(0.1, 1, 0.15), LH_FING = V3(0.72, 0.05, -0.7);
const handBasis = (palm, fing) => { const y = palm.clone().normalize().negate(), z = fing.clone().addScaledVector(y, -fing.dot(y)).normalize().negate(); return new THREE.Matrix4().makeBasis(V3().crossVectors(y, z), y, z); };
function handTurn(palm, fing) { const e = new THREE.Euler().setFromRotationMatrix(handBasis(palm, fing).multiply(handBasis(LH_PALM, LH_FING).invert())); return [e.x, e.y, e.z].map(THREE.MathUtils.radToDeg); }
// Your gauntlets carry your team's paint: each piece keeps how it is built, Syndicate's red ones are made when first needed.
const HAND_PARTS = []; let handTeam = 0;
const handMesh = make => { const m = new THREE.Mesh(make(armorTints(0)), ARMOR_FP); HAND_PARTS.push({ m, make, geo: [m.geometry] }); return m; };
function paintHands(team) { if (team === handTeam) return; handTeam = team; for (const p of HAND_PARTS) p.m.geometry = p.geo[team] ||= p.make(armorTints(team)); }
{
  const side = { l: -1, r: 1 };
  // contact: the spot in the palm (metres from the wrist: right, up, back) that touches the gun at `at`.
  const fit = (hand, s, palm, fing, contact, at, curl, o) => {
    const m = handMesh(C => { const b = new GunBuilder(); b.frame = handBasis(palm, fing); gauntlet(b, ARMOR_FP, C, side[s], curl, o); return b.merged(); });
    m.position.copy(at).sub(contact.clone().applyMatrix4(handBasis(palm, fing))); hand.add(m); hand.userData.wrist = m.position.clone(); return m;
  };
  // Forearm from the wrist (at 0) back towards the elbow (+z).
  const forearm = s => { const m = handMesh(C => { const b = new GunBuilder(); b.frame = new THREE.Matrix4().makeBasis(V3(1, 0, 0), V3(0, 0, 1), V3(0, -1, 0)).setPosition(0, 0, 28.5); foreArmor(b, ARMOR_FP, C, side[s]); b.tint = C.dark; b.tube(ARMOR_FP, [0, 0, -31], [[0, 3], [2, 3.3], [30, 4.8], [48, 5.4]], 'u', 18); return b.merged(); }); m.rotation.z = side[s] * 0.8; const g = new THREE.Group(); g.add(m); return g; };   // rolled so the painted plate and its light face you
  fit(VM.lh, 'l', LH_PALM, LH_FING, V3(0, -0.02, -0.075), V3(0, 0, 0), [0.75, 1.0, 0.7], { thumb: 0.35 });
  fit(VM.rh, 'r', V3(-1, 0, 0), V3(-0.05, 0.02, -1), V3(0, -0.018, -0.07), V3(0.014, 0.005, 0), [0.95, 1.35, 0.9], { trigger: 0.78, thumb: 0.6 });
  // With a gun in each hand the left one is the right one's mirror image.
  VM.lg = new THREE.Group(); VM.root.add(VM.lg); VM.lg.visible = false; fit(VM.lg, 'l', V3(1, 0, 0), V3(0.05, 0.02, -1), V3(0, -0.018, -0.07), V3(-0.014, 0.005, 0), [0.95, 1.35, 0.9], { trigger: 0.78, thumb: 0.6 });
  VM.larm.add(forearm('l')); VM.rarm.add(forearm('r'));
  // The frag, held upright in the left hand, with its forearm.
  const h = fit(VM.gren, 'l', V3(1, 0, 0.25), V3(0.25, 0.12, -1), V3(0, -0.018, -0.082), V3(-0.024, -0.006, 0.004), [0.8, 1.1, 0.8], { thumb: 0.5 }), fa = forearm('l'); fa.position.copy(h.position); fa.lookAt(V3(-0.1, -0.3, 0.25)); VM.gren.add(fa);
}
// Pistols: the left hand wraps the right; racking a slide or pulling a handle turns it over.
function HAND_FIT(g, id, D) {
  const pistol = WEAPONS[id].slot === 'pistol'; g.rh = D.rh || (pistol ? [0.004, -0.099, 0.045] : null);
  if (pistol) { g.rest = [-0.02, -0.1, 0.05, ...handTurn(V3(1, 0.25, 0.25), V3(0.3, 0.1, -1))]; if (g.slide) g.handle = [-0.012, g.slide.position.y + 0.02, g.slide.position.z + 0.05]; }
  g.handleRot = pistol ? handTurn(V3(0.55, -1, 0), V3(0.8, 0.35, -0.6)) : handTurn(V3(1, -0.35, 0.1), V3(0.15, 0.25, -1));
}
showGun('rifle');
