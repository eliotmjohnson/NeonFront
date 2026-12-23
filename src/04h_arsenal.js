
// =====================================================================  the arsenal: ten more guns in the VX-9's style
// Same kit as 04g_guns.js (bevelled worn metal, lighter plates, moulded grips, turned barrels with bores, recessed neon),
// centimetres as (forward, right, up). Each gun has its own outline and one accent colour. The aim line is always
// r = u = 0, and nothing in front of the sights may stick up above u -1.5. Built the first time a gun is shown.
//   rest: where the left hand holds it · grab: where it takes the magazine · handle: where it racks · rh: right hand
//   adsZ / hip: how far away it's held (aiming / from the hip) · spin, slide, bolt, lid, glow: moving or glowing parts
const GUN_BUILD = {
  // Heavy, long-stroke battle rifle: tall receiver, gas tube over the barrel, curved magazine, big brake.
  kodiak(K, M, ac) {
    const b = K.G(), { both, flat, soft } = K;
    b.box(M.metal, [-1, 0, -8.6], [28, 5, 4.8], { bevel: 0.35 }).box(M.plate, [-1, 0, -4.6], [27, 4.6, 3.6], { bevel: 1.1, wear: 1.35 });
    for (let f = -12; f < 1; f += 2.2) b.box(M.metal, [f, 0, -2.75], [0.7, 3.4, 0.35], { bevel: 0.12 });   // ribs across the cover
    b.box(M.metal, [12.6, 0, -6.2], [2, 5.3, 7], { bevel: 0.7, wear: 1.4 }).box(M.metal, [6, 0, -11.4], [7.4, 4.3, 2.2], { pitch: 10, bevel: 0.4 });
    b.box(M.poly, [21, 0, -7.4], [15, 5.6, 4.4], { bevel: 1.2, wear: 1.35 }).box(M.plate, [21, 0, -4.1], [14, 4, 2.4], { bevel: 0.9, wear: 1.35 }).box(M.metal, [29, 0, -6], [1.4, 5.4, 6.2], { bevel: 0.8 });
    for (const s of both) {
      for (let i = 0; i < 5; i++) b.box(M.dark, [15.8 + i * 2.6, s * 2.05, -4], [1.4, 0.1, 1.2], flat);
      b.box(M.dark, [21, s * 2.82, -7.6], [12, 0.1, 1.1], flat).box(ac, [21, s * 2.87, -7.6], [11.4, 0.1, 0.42], flat);
      b.box(M.dark, [-3, s * 2.52, -7.4], [9, 0.1, 0.9], flat).box(ac, [-3, s * 2.57, -7.4], [8.4, 0.1, 0.34], flat);
      for (const [f, u] of [[-13, -9.4], [4, -8.6], [11, -9.6]]) K.screw(b, f, s * 2.55, u);
      for (const f of [40.2, 42.4, 44.6]) b.box(M.dark, [f, s * 1.88, -6], [1.2, 0.25, 1.3], flat);
    }
    b.box(M.dark, [4, 2.52, -7], [6, 0.1, 1.9], flat).box(M.metal, [4, 2.58, -7.3], [5.4, 0.16, 1], { bevel: 0.05 }).box(M.dark, [-9.5, -2.52, -5.8], [9, 0.12, 0.9], flat);
    b.tube(M.metal, [28, 0, -3.6], [[0, 1.05], [7.5, 1.05], [7.8, 0.8], [7.8, 0]], 'f', 14).box(M.metal, [35, 0, -4.6], [2.2, 2.2, 3.8], { bevel: 0.4 });
    b.tube(M.metal, [29.6, 0, -6], [[0, 1.7], [1, 1.7], [1.2, 1.05], [9.2, 1.05]]).tube(M.metal, [38.4, 0, -6], [[0, 1.05], [0, 1.6], [0.4, 1.95], [7.6, 1.95], [8, 1.6], [8, 0.95], [5, 0.95]]).tube(M.dark, [43.6, 0, -6], [[0, 0.97], [0.02, 0]]);
    b.box(M.metal, [-17, 0, -4.4], [7, 2.2, 1.6], { bevel: 0.4 }).box(M.metal, [-16.6, 0, -10.6], [6, 2, 1.5], { pitch: 10, bevel: 0.4 }).box(M.poly, [-15.2, 0, -6], [6.4, 3.4, 2.6], soft).box(M.dark, [-20.4, 0, -7.6], [1.2, 3.8, 9], { bevel: 0.3, wear: 1 });
    K.rail(b, -9, 9, -2.55); K.grip(b, 3); reflexSight(b, K, M, 1, 2.5, 5);
    const mag = K.G();
    for (const [i, a] of [[0, 6], [1, 13], [2, 21], [3, 29]]) mag.box(i % 2 ? M.metal : M.poly, [i * i * 0.36, 0, 3.6 - i * 2.9], [5.2, 2.9 + (i % 2) * 0.1, 3.3], { pitch: a, bevel: 0.4, wear: 1.4 });
    for (const s of both) mag.box(M.dark, [0.6, s * 1.5, 0.4], [1.5, 0.12, 4.6], { ...flat, pitch: 12 }).box(ac, [0.6, s * 1.55, 0.4], [0.7, 0.12, 3.8], { ...flat, pitch: 12 });
    return { b, mag, magAt: [6.4, 0, -15], charge: boltHandle(K, M, ac), chargeAt: [-6, -2.7, -5.8], muzzle: [47, -6], rest: [-0.012, -0.092, -0.21, 20, 0, -15], grab: [-0.01, -0.185, -0.064] };
  },
  // Tiny, boxy and quick: stubby vented shroud, long straight stick magazine, wire stock.
  wasp(K, M, ac) {
    const b = K.G(), { both, flat } = K;
    b.box(M.metal, [0, 0, -7.6], [21, 4.2, 4.6], { bevel: 0.45 }).box(M.plate, [-0.5, 0, -4], [21, 4.4, 3], { bevel: 0.9, wear: 1.35 }).box(M.metal, [-11, 0, -5.4], [1.4, 4.6, 5.6], { bevel: 0.6 });
    b.box(M.metal, [5.4, 0, -10.8], [5.4, 3.8, 3.4], { bevel: 0.5 }).box(M.poly, [14.4, 0, -6.4], [9, 4.8, 5.6], { bevel: 1.3, wear: 1.35 }).box(M.poly, [16, 0, -10.6], [3, 2.6, 4.4], { pitch: 24, bevel: 0.7, wear: 1.3 });
    b.tube(M.metal, [18.4, 0, -5.6], [[0, 2], [0.6, 2.25], [7.4, 2.25], [7.8, 2], [7.8, 1.25], [5.4, 1.25]], 'f', 20).tube(M.dark, [24, 0, -5.6], [[0, 1.27], [0.02, 0]]).tube(M.metal, [22, 0, -5.6], [[0, 0.95], [5.2, 0.95], [5.4, 0.8], [5.4, 0.55], [4, 0.55]]);
    for (const s of both) {
      for (let i = 0; i < 3; i++) b.box(M.dark, [20.2 + i * 2, s * 2.18, -5.6], [1.1, 0.2, 1.1], flat).box(M.dark, [20.2 + i * 2, s * 1.55, -3.95], [1.1, 0.7, 0.2], flat);
      b.box(M.dark, [3, s * 2.12, -6.6], [15, 0.1, 1], flat).box(ac, [3, s * 2.17, -6.6], [14.4, 0.1, 0.42], flat);
      b.box(M.dark, [14.4, s * 2.43, -6.2], [6.6, 0.1, 0.9], flat);
      for (const [f, u] of [[-8.6, -8.6], [1, -8.8], [9.2, -8.4]]) K.screw(b, f, s * 2.15, u);
      b.box(M.metal, [-16, s * 1.7, -4.8], [10, 0.7, 0.7], { bevel: 0.2 });   // wire stock
    }
    b.box(M.metal, [-20.6, 0, -7.4], [0.9, 4, 6.4], { bevel: 0.35 }).box(M.dark, [2.6, 2.12, -5.2], [4.4, 0.1, 1.3], flat).box(M.dark, [-4, -2.22, -4.2], [7.4, 0.1, 0.8], flat);
    K.rail(b, -8.4, 9, -2.4, 2); K.grip(b, 2.8); holoSight(b, K, M, 0.5, 4.4);
    const mag = K.G().box(M.metal, [0, 0, -1.5], [2.9, 2.2, 15], { bevel: 0.4 }).box(M.poly, [0, 0, -9.2], [3.5, 2.8, 1.3], { bevel: 0.35 });
    for (const s of both) { mag.box(M.dark, [0, s * 1.08, -3.4], [1, 0.1, 9], flat); for (let i = 0; i < 5; i++) mag.box(ac, [0, s * 1.13, -0.4 - i * 1.7], [0.6, 0.1, 0.9], flat); }
    return { b, mag, magAt: [5.4, 0, -13.4], tilt: 2, charge: boltHandle(K, M, ac), chargeAt: [-2, -2.4, -4.2], muzzle: [28, -5.6], rest: [-0.012, -0.108, -0.145, 24, 0, -15], grab: [-0.01, -0.185, -0.054], adsZ: -0.25 };
  },
  // Rounder and longer than the Wasp: slim tube receiver, fluted round handguard, thin curved magazine, solid stock.
  hornet(K, M, ac) {
    const b = K.G(), { both, flat, soft } = K;
    b.tube(M.metal, [-13, 0, -5.2], [[0, 0], [0, 2.1], [0.5, 2.4], [25, 2.4], [25.4, 2.1], [25.4, 0]], 'f', 22).box(M.plate, [-1, 0, -8.4], [24, 4.2, 3.8], { bevel: 0.8, wear: 1.4 });
    b.box(M.metal, [6.2, 0, -10.9], [4.6, 3.4, 2.8], { pitch: 8, bevel: 0.4 }).tube(M.poly, [12.6, 0, -6.4], [[0, 2.4], [0.8, 3], [12, 2.7], [12.8, 2.1], [12.8, 0]], 'f', 20);
    for (let i = 0; i < 4; i++) b.tube(M.metal, [14.6 + i * 2.7, 0, -6.4], [[0, 2.7], [0, 3.05 - i * 0.05], [0.7, 3.05 - i * 0.05], [0.7, 2.6]], 'f', 20);
    b.tube(M.metal, [25, 0, -5.6], [[0, 1.4], [1, 1.4], [1.2, 0.95], [6.6, 0.95]]).tube(ac, [27.6, 0, -5.6], [[0, 1.05], [0.8, 1.05]]).tube(M.metal, [31, 0, -5.6], [[0, 0.95], [0, 1.35], [0.3, 1.5], [3.4, 1.5], [3.7, 1.3], [3.7, 0.75], [2, 0.75]]).tube(M.dark, [33.2, 0, -5.6], [[0, 0.77], [0.02, 0]]);
    b.box(M.metal, [28.6, 0, -4], [1.6, 1, 2.2], { bevel: 0.25 });
    for (const s of both) {
      b.box(M.dark, [-1, s * 2.12, -8.2], [17, 0.1, 1], flat).box(ac, [-1, s * 2.17, -8.2], [16.4, 0.1, 0.4], flat);
      for (const [f, u] of [[-11.4, -8], [9.4, -8.6]]) K.screw(b, f, s * 2.12, u);
      for (let i = 0; i < 3; i++) b.box(M.dark, [16.2 + i * 2.7, s * 2.86, -6.4], [1.5, 0.3, 1], flat);
    }
    b.box(M.dark, [2, 2.36, -5], [5.6, 0.2, 1.5], flat).box(M.dark, [-6, -2.36, -4.4], [8, 0.2, 0.7], flat).box(M.metal, [-3, -2.2, -9], [1.6, 0.35, 0.5], { pitch: 25, bevel: 0.12 });
    b.box(M.poly, [-16.6, 0, -6.4], [8.6, 3.2, 3.2], soft).box(M.poly, [-18.4, 0, -9.6], [5, 2.8, 4], soft).box(M.dark, [-21.4, 0, -8], [0.9, 3.4, 7.6], { bevel: 0.3, wear: 1 });
    K.rail(b, -9, 8, -2.6, 2); K.grip(b, 2.8); reflexSight(b, K, M, -0.5, 2.3, 4);
    const mag = K.G();
    for (const [i, a] of [[0, 4], [1, 9], [2, 15], [3, 22]]) mag.box(i % 2 ? M.poly : M.metal, [i * i * 0.3, 0, 4 - i * 3], [3.3, 2.1 + (i % 2) * 0.12, 3.4], { pitch: a, bevel: 0.35, wear: 1.4 });
    for (const s of both) mag.box(ac, [0.2, s * 1.14, 0.6], [0.5, 0.1, 5], { ...flat, pitch: 8 });
    return { b, mag, magAt: [6.6, 0, -14.6], tilt: 6, charge: boltHandle(K, M, ac), chargeAt: [-3, -2.6, -4.4], muzzle: [35, -5.6], rest: [-0.012, -0.093, -0.185, 20, 0, -15], grab: [-0.01, -0.182, -0.066] };
  },
  // Ricochet shotgun: one fat resonator barrel wrapped in glowing coils over a tube magazine, worked by a pump.
  rebound(K, M, ac) {
    const b = K.G(), { both, flat, soft } = K, glow = ac.clone();
    b.box(M.metal, [-1, 0, -8.6], [29, 5.6, 5], { bevel: 0.5 }).box(M.plate, [-3, 0, -4.8], [24, 5.4, 3.4], { bevel: 1.1, wear: 1.35 }).box(M.metal, [10.8, 0, -5.4], [4.6, 6.4, 6], { bevel: 1.2, wear: 1.4 });
    b.tube(M.metal, [13, 0, -5.2], [[0, 2.3], [21.5, 2.3], [21.8, 2.7], [25, 3], [25.4, 2.7], [25.4, 2], [17, 2]], 'f', 24).tube(M.dark, [31, 0, -5.2], [[0, 2.02], [0.02, 0]], 'f', 24);
    for (let i = 0; i < 5; i++) b.tube(M.metal, [15 + i * 3.7, 0, -5.2], [[0, 2.3], [0, 3], [0.6, 3.2], [0.6, 2.6], [1.5, 2.6], [1.5, 3.2], [2.1, 3], [2.1, 2.3]], 'f', 22).tube(glow, [15.6 + i * 3.7, 0, -5.2], [[0, 2.82], [0.9, 2.82]], 'f', 22);
    b.tube(glow, [37.2, 0, -5.2], [[0, 2.99], [0.6, 3.02]], 'f', 24).tube(M.metal, [13, 0, -10.2], [[0, 1.45], [19, 1.45], [19.4, 1.65], [20.6, 1.65], [21, 1.3], [21, 0]]).box(M.metal, [32.6, 0, -8.4], [1.4, 3, 3.6], { bevel: 0.5 });
    for (const s of both) {
      b.box(M.dark, [-1, s * 2.82, -8.4], [14, 0.1, 1.7], flat);
      for (let i = 0; i < 6; i++) b.box(ac, [-6.4 + i * 2.2, s * 2.87, -8.4], [1.2, 0.1, 0.9], { ...flat, pitch: 30 });   // chevrons
      for (const [f, u] of [[-13, -7.6], [9, -10.2], [-13, -10.2]]) K.screw(b, f, s * 2.85, u);
    }
    b.box(M.dark, [6, -2.8, -6.2], [6.4, 0.2, 1.8], flat).box(ac, [6, -2.87, -6.2], [5.2, 0.12, 0.8], flat);
    b.box(M.poly, [-14, 0, -6.8], [7, 4.4, 4], soft).box(M.poly, [-14.6, 0, -10.2], [5.6, 3, 2.8], soft).box(M.dark, [-17.8, 0, -7.8], [0.9, 4, 7.2], { bevel: 0.3, wear: 1 });
    K.rail(b, -10, 7, -2.8); ironSight(b, K, M, ac, -7, 11, -2.6); K.grip(b, 3);
    const F = K.G().box(M.poly, [0, 0, 0], [10, 5.8, 4.2], { bevel: 1.2, wear: 1.35 }).box(M.metal, [4.8, 0, 0.2], [0.8, 6.1, 4.3], { bevel: 0.9 }).box(M.metal, [-4.8, 0, 0.2], [0.8, 6.1, 4.3], { bevel: 0.9 });
    for (let i = -2; i <= 2; i++) F.box(M.poly, [i * 1.5, 0, -0.3], [0.7, 6.4, 3.4], { bevel: 0.25, wear: 1.3 });
    return { b, fore: F, foreAt: [22, 0, -10.6], muzzle: [39, -5.2], rest: [-0.012, -0.128, -0.215, 15, 0, -10], glow, pulse: true };
  },
  // Belt-fed: long flat receiver with a feed cover, ribbed heat shield, folded bipod, big ammo box.
  bastion(K, M, ac) {
    const b = K.G(), { both, flat, soft } = K;
    b.box(M.metal, [0, 0, -8.8], [32, 6, 5.4], { bevel: 0.45 }).box(M.metal, [-11.5, 0, -4.6], [9, 5.4, 3.6], { bevel: 0.8, wear: 1.4 }).box(M.metal, [14.6, 0, -6.4], [3.4, 6.6, 7.4], { bevel: 0.9, wear: 1.4 });
    b.box(M.poly, [23, 0, -8], [14, 6, 4.6], { bevel: 1.2, wear: 1.35 }).box(M.plate, [25, 0, -4.3], [18, 4.6, 2.8], { bevel: 1, wear: 1.35 });
    for (let i = 0; i < 7; i++) b.box(M.dark, [17.6 + i * 2.4, 0, -2.86], [1.3, 2.6, 0.12], flat);
    b.tube(M.metal, [30, 0, -6], [[0, 2], [1.4, 2], [1.8, 1.25], [14, 1.25]]).tube(M.metal, [43.4, 0, -6], [[0, 1.25], [0, 1.7], [4.6, 2.3], [5, 2.1], [5, 1.1], [2.4, 1.1]]).tube(M.dark, [46, 0, -6], [[0, 1.12], [0.02, 0]]);
    for (let i = 0; i < 4; i++) b.tube(M.metal, [33 + i * 2, 0, -6], [[0, 1.2], [0, 1.65], [0.8, 1.65], [0.8, 1.2]]);
    for (const s of both) {
      b.box(M.metal, [31, s * 1.8, -9.4], [18, 0.9, 0.9], { bevel: 0.25 }).box(M.metal, [22.4, s * 1.8, -9.9], [1.6, 1.5, 1.2], { bevel: 0.3 });   // bipod legs, folded forward
      b.box(M.dark, [2, s * 3.02, -9.4], [20, 0.1, 1.2], flat).box(ac, [2, s * 3.07, -9.4], [19.4, 0.1, 0.45], flat).box(M.dark, [25, s * 2.32, -4.2], [14, 0.1, 0.9], flat);
      for (const [f, u] of [[-14, -10], [-14, -7.4], [12, -7.2], [-4, -7.4]]) K.screw(b, f, s * 3.05, u);
    }
    b.tube(M.metal, [40, 0, -9.4], [[0, 0], [0, 1], [1.2, 1], [1.2, 0]], 'f', 10);
    b.box(M.dark, [2, 3.02, -7], [7, 0.12, 1.6], flat).box(M.metal, [2, -3.2, -6.4], [7.6, 1, 0.8], { bevel: 0.25 });
    for (let i = 0; i < 6; i++) b.tube(M.brass, [-1 + i * 1.35, -3.7 - i % 2 * 0.1, -7], [[0, 0], [0, 0.5], [1.05, 0.5], [1.05, 0]], 'f', 8);   // the belt going in
    b.box(M.poly, [-18.6, 0, -6.6], [8, 4.6, 4.4], soft).box(M.poly, [-19.4, 0, -10.6], [6.4, 3.4, 4.2], soft).box(M.dark, [-23, 0, -8.2], [1, 4.8, 9], { bevel: 0.3, wear: 1 });
    K.grip(b, 3.2); holoSight(b, K, M, -10.6, 5);
    const lid = K.G().box(M.plate, [7.6, 0, 1.4], [16, 5.6, 2.8], { bevel: 1, wear: 1.35 });
    for (let i = 0; i < 5; i++) lid.box(M.metal, [2.4 + i * 2.6, 0, 2.85], [0.9, 4, 0.3], { bevel: 0.1 });
    lid.box(ac, [14.2, 0, 2.85], [0.5, 3, 0.1], flat);
    const mag = K.G().box(M.metal, [0, -0.6, 0], [10.4, 7.4, 9.4], { bevel: 0.8, wear: 1.5 }).box(M.plate, [0, -0.6, 4.4], [11, 7.8, 1.2], { bevel: 0.4 }).box(M.metal, [0, -0.6, -4], [10.8, 7.7, 0.9], { bevel: 0.3 });
    mag.box(M.dark, [0, -4.32, -0.2], [7.6, 0.1, 5.4], flat); for (let i = 0; i < 4; i++) mag.box(ac, [-2.7 + i * 1.8, -4.38, -0.2], [0.9, 0.1, 4.4 - i * 0.6], flat);
    mag.box(M.dark, [5.22, -0.6, 0], [0.1, 5, 5], flat).box(M.metal, [0, 3.2, 1.4], [3, 0.5, 2.4], { bevel: 0.2 });
    return { b, mag, magAt: [4.4, 0, -16.2], tilt: 0, lid, lidAt: [-6.4, 0, -6], charge: boltHandle(K, M, ac), chargeAt: [-8, -3.2, -7.6], muzzle: [49, -6], rest: [-0.012, -0.105, -0.225, 18, 0, -12], grab: [-0.045, -0.19, -0.044], hip: [0.012, -0.012, -0.02], adsZ: -0.29 };
  },
  // Rotary gun: six spinning barrels in a cage, motor housing, side drum.
  cyclone(K, M, ac) {
    const b = K.G(), { both, flat, soft } = K, U = -7.4, glow = ac.clone();
    b.box(M.metal, [-3, 0, -8], [22, 6.4, 6.6], { bevel: 0.7 }).box(M.plate, [-3, 0, -4.4], [20, 5.6, 2.8], { bevel: 1, wear: 1.35 });
    b.tube(M.metal, [7.6, 0, U], [[0, 3.6], [0.6, 4.2], [7, 4.2], [7.6, 3.8], [7.6, 0]], 'f', 28).tube(M.plate, [9, 0, U], [[0, 4.2], [0, 4.45], [1.8, 4.45], [1.8, 4.2]], 'f', 28).tube(glow, [12, 0, U], [[0, 4.25], [0.9, 4.25]], 'f', 28);
    b.box(M.poly, [19, 0, -12.4], [15, 3.6, 2], { bevel: 0.7, wear: 1.3 }).box(M.metal, [26, 0, -11.4], [1.6, 2.4, 2.6], { bevel: 0.4 }).box(M.metal, [12.6, 0, -12.2], [2, 4.4, 2.6], { bevel: 0.5 });   // carry bar the left hand holds
    b.tube(M.metal, [25.2, 0, U], [[0, 3.5], [0, 4], [1.8, 4], [1.8, 3.5]], 'f', 28);
    for (const s of both) {
      b.box(M.dark, [-3, s * 3.22, -8.6], [15, 0.1, 1.2], flat).box(ac, [-3, s * 3.27, -8.6], [14.4, 0.1, 0.45], flat);
      for (const [f, u] of [[-12.4, -6.4], [-12.4, -10], [6, -10]]) K.screw(b, f, s * 3.25, u);
      for (let i = 0; i < 4; i++) b.box(M.dark, [-9 + i * 1.9, s * 3.22, -6.2], [1, 0.1, 1.4], { ...flat, pitch: 20 });
    }
    b.tube(M.metal, [-17, 0, -7], [[0, 0], [0, 2.4], [0.8, 2.9], [3.6, 2.9], [3.6, 0]], 'f', 18).box(M.poly, [-17.6, 0, -9.6], [6, 3.6, 5], soft).box(M.dark, [-20.8, 0, -8.4], [0.9, 4.4, 8], { bevel: 0.3, wear: 1 });
    K.rail(b, -11, 5, -2.75); K.grip(b, 3.2); holoSight(b, K, M, -4, 5.2);
    const spin = K.G();
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2, r = Math.cos(a) * 2.35, u = Math.sin(a) * 2.35; spin.tube(M.metal, [0, r, u], [[0, 0.85], [24, 0.85], [24, 0.55], [21, 0.55]], 'f', 12).tube(M.dark, [23, r, u], [[0, 0.57], [0.02, 0]], 'f', 10); }
    spin.tube(M.metal, [0, 0, 0], [[0, 0], [0, 0.9], [23, 0.9], [23.4, 0.6], [23.4, 0]], 'f', 12);
    for (const f of [4.5, 13, 21]) spin.tube(M.plate, [f, 0, 0], [[0, 0], [0, 3.05], [0.3, 3.3], [1.2, 3.3], [1.5, 3.05], [1.5, 0]], 'f', 24);
    const mag = K.G().tube(M.metal, [-4.4, 0, 0], [[0, 0], [0, 4.2], [0.6, 4.8], [8.2, 4.8], [8.8, 4.2], [8.8, 0]], 'f', 26).tube(M.plate, [-2.6, 0, 0], [[0, 4.8], [0, 5], [1.2, 5], [1.2, 4.8]], 'f', 26).tube(M.plate, [1.4, 0, 0], [[0, 4.8], [0, 5], [1.2, 5], [1.2, 4.8]], 'f', 26).tube(ac, [-0.9, 0, 0], [[0, 4.83], [1.7, 4.83]], 'f', 26);
    mag.box(M.metal, [0, 0, 4.6], [6, 3.4, 2], { bevel: 0.5 });
    return { b, mag, magAt: [2.6, 0, -16.4], tilt: 0, spin, spinAt: [14.6, 0, U], muzzle: [39.5, -7.4], rest: [-0.012, -0.152, -0.19, 12, 0, -10], grab: [-0.03, -0.2, -0.03], glow, hip: [0.012, -0.004, -0.02], adsZ: -0.29 };
  },
  // Bolt-action: very long fluted barrel with a boxy brake, big scope, thumbhole stock, bolt handle on the right.
  longbow(K, M, ac) {
    const b = K.G(), { both, flat, soft } = K;
    b.box(M.metal, [2, 0, -6.8], [26, 4.2, 4], { bevel: 0.8, wear: 1.5 }).box(M.poly, [4, 0, -9.8], [34, 4.6, 3.4], { bevel: 1, wear: 1.35 }).box(M.poly, [23, 0, -8], [14, 4.8, 4], { bevel: 1.3, wear: 1.35 });
    b.box(M.poly, [-14, 0, -6.6], [12, 3.8, 3], soft).box(M.poly, [-17, 0, -10.8], [9, 3.2, 4], { ...soft, pitch: 10 }).box(M.metal, [-13.4, 0, -4.7], [9, 3.2, 1], { bevel: 0.4, wear: 1.35 }).box(M.dark, [-22, 0, -8.6], [1.1, 4, 9], { bevel: 0.3, wear: 1 });
    b.tube(M.metal, [15, 0, -5.6], [[0, 1.9], [6, 1.9], [7, 1.35], [40, 1.15]], 'f', 18);
    for (let i = 0; i < 6; i++) { const a = (i + 0.5) / 6 * Math.PI * 2; b.box(M.dark, [36, Math.cos(a) * 1.22, -5.6 + Math.sin(a) * 1.22], [22, 0.34, 0.34], flat); }   // flutes
    b.box(M.metal, [58, 0, -5.6], [7.4, 4, 2.8], { bevel: 0.6 }).tube(M.metal, [61, 0, -5.6], [[0, 1], [1.2, 1], [1.2, 0.7], [0, 0.7]]).tube(M.dark, [61.8, 0, -5.6], [[0, 0.72], [0.02, 0]]);
    for (const s of both) {
      for (const f of [56, 58, 60]) b.box(M.dark, [f, s * 2, -5.6], [1, 0.12, 1.7], flat);
      b.box(M.dark, [12, s * 2.32, -9.4], [18, 0.1, 1], flat).box(ac, [12, s * 2.37, -9.4], [17.4, 0.1, 0.4], flat);
      for (const [f, u] of [[-8, -9.8], [23, -7.2], [0, -9.8]]) K.screw(b, f, s * 2.33, u);
      for (let i = 0; i < 4; i++) b.box(M.dark, [18.4 + i * 2.4, s * 2.42, -7.4], [1.3, 0.1, 1.2], { ...flat, pitch: 25 });
    }
    b.box(M.dark, [4, 2.1, -6], [8, 0.12, 1.6], flat); K.rail(b, -7, 13, -4.6);
    // The scope: fat front bell, turrets, and rings that clamp it to the rail.
    b.tube(M.metal, [-9, 0, -0.4], [[0, 1.7], [0, 2.1], [4.6, 2.1], [6, 1.5], [15, 1.5], [18.6, 2.5], [25, 2.5], [25, 2.15], [23, 2.15]], 'f', 24).tube(M.dark, [-8.6, 0, -0.4], [[0.02, 0], [0, 1.72]], 'f', 20).tube(M.dark, [14.6, 0, -0.4], [[0, 2.17], [0.02, 0]], 'f', 20).tube(ac, [14.9, 0, -0.4], [[0, 2.2], [0, 1.9], [0.02, 1.9]], 'f', 24);
    b.tube(M.metal, [2, 0, 0.9], [[0, 1.1], [1.6, 1.1], [1.8, 0.9], [1.8, 0]], 'u', 14).tube(M.metal, [2, 0, 0.9], [[0, 1.12], [0.2, 1.2], [0.4, 1.12]], 'u', 14).box(M.metal, [2, 1.9, -0.4], [2, 1.6, 2], { bevel: 0.5 });
    for (const f of [-2.4, 6.6]) b.tube(M.metal, [f, 0, -0.4], [[0, 1.5], [0, 1.85], [1.6, 1.85], [1.6, 1.5]], 'f', 18).box(M.metal, [f + 0.8, 0, -3.2], [1.6, 2.4, 2.8], { bevel: 0.3 });
    K.grip(b, 2.9);
    const bolt = K.G().tube(M.metal, [-4, 0, 0], [[0, 0], [0, 0.95], [8, 0.95], [8, 0]], 'f', 12).box(M.metal, [-3, 2.2, -0.6], [0.9, 3.4, 0.9], { bevel: 0.25 }).tube(M.poly, [-3, 4, -1.9], [[0, 0], [0.1, 0.8], [0.9, 1.15], [1.7, 0.8], [1.9, 0]], 'u', 12);
    const mag = K.G().box(M.metal, [0, 0, 0], [7, 2.8, 5.6], { bevel: 0.45, wear: 1.5 }).box(M.poly, [0, 0, -3], [7.5, 3.2, 1.1], { bevel: 0.35 });
    for (const s of both) mag.box(M.dark, [0, s * 1.42, -0.4], [4.4, 0.1, 2.6], flat).box(ac, [0, s * 1.47, -0.4], [3.6, 0.1, 0.5], flat);
    return { b, mag, magAt: [6, 0, -13], tilt: 0, bolt, boltAt: [-3, 0.6, -5.9], muzzle: [63, -5.6], rest: [-0.012, -0.104, -0.215, 18, 0, -15], grab: [-0.01, -0.165, -0.06], hip: [0.006, -0.006, -0.01] };
  },
  // Marksman rifle: slim, long skeleton handguard, straight-line stock, wide low-power scope you look through.
  lancer(K, M, ac) {
    const b = K.G(), { both, flat, soft } = K;
    b.box(M.metal, [0, 0, -8.6], [26, 4.4, 4.4], { bevel: 0.4 }).box(M.plate, [1, 0, -5.2], [27, 4.5, 3], { bevel: 0.9, wear: 1.35 }).box(M.metal, [6, 0, -11], [6.6, 3.9, 2], { bevel: 0.35 });
    b.box(M.plate, [26, 0, -4.4], [24, 3.4, 1.5], { bevel: 0.5, wear: 1.4 }).box(M.poly, [26, 0, -8.4], [24, 3.8, 1.8], { bevel: 0.6, wear: 1.35 }).box(M.metal, [14.8, 0, -6.4], [1.6, 4.8, 6], { bevel: 0.7 }).box(M.metal, [37.6, 0, -6.4], [1.2, 4.2, 5.4], { bevel: 0.7 });
    for (let i = 0; i < 5; i++) for (const s of both) b.box(M.metal, [18.4 + i * 4.2, s * 1.6, -6.4], [1, 0.5, 3.6], { pitch: 28, bevel: 0.15 });   // open struts, the barrel shows through
    b.tube(M.metal, [14, 0, -6.4], [[0, 1.05], [32, 1.05]]).tube(ac, [20, 0, -6.4], [[0, 1.1], [15, 1.1]], 'f', 12).tube(M.metal, [45, 0, -6.4], [[0, 1.05], [0, 1.4], [0.3, 1.6], [6, 1.6], [6.4, 1.3], [6.4, 0.75], [4, 0.75]]).tube(M.dark, [49.2, 0, -6.4], [[0, 0.77], [0.02, 0]]);
    for (const s of both) {
      b.box(M.dark, [0, s * 2.22, -7], [18, 0.1, 0.9], flat).box(ac, [0, s * 2.27, -7], [17.4, 0.1, 0.38], flat).box(M.dark, [47.6, s * 1.5, -6.4], [2.6, 0.3, 0.6], flat);
      for (const [f, u] of [[-11.4, -9.6], [-2.4, -9.8], [11.4, -9.4]]) K.screw(b, f, s * 2.25, u);
    }
    b.box(M.dark, [5, 2.22, -8.8], [5.4, 0.1, 1.6], flat).box(M.metal, [5, 2.28, -9.1], [5, 0.16, 0.8], { bevel: 0.05 }).box(M.dark, [-9, -2.28, -5], [8.4, 0.12, 0.8], flat);
    b.box(M.poly, [-15.4, 0, -6.2], [8, 3.4, 3.2], soft).box(M.metal, [-17, 0, -10], [6.6, 1.6, 1.4], { pitch: 24, bevel: 0.35 }).box(M.dark, [-20, 0, -8.2], [0.9, 3.6, 8.4], { bevel: 0.3, wear: 1 });
    K.rail(b, -10, 13, -3.5); K.grip(b, 2.9);
    // The scope: a short wide tube, open right through, with a fine cross and a red dot.
    b.tube(M.metal, [-6, 0, 0], [[0, 2.85], [0, 3.3], [0.5, 3.5], [2, 3.5], [2.5, 3.25], [7, 3.25], [7.5, 3.5], [8.6, 3.5], [9, 3.3], [9, 2.85]], 'f', 32).tube(M.dark, [-6, 0, 0], [[9, 2.86], [0, 2.86]], 'f', 32);
    b.tube(ac, [2.7, 0, 0], [[0, 2.88], [0, 2.78], [0.1, 2.78]], 'f', 32).box(M.metal, [-1.5, 0, -3.5], [5, 2.6, 1], { bevel: 0.3 }).tube(M.metal, [-1.5, 3.4, 0], [[-0.8, 0], [-0.8, 0.9], [0.8, 0.9], [0.8, 0]], 'u', 12);
    for (const s of both) b.box(M.dark, [1.5, s * 1.65, 0], [0.04, 2.3, 0.05], flat).box(M.dark, [1.5, 0, s * 1.65], [0.04, 0.05, 2.3], flat);
    b.box(K.dot, [1.5, 0, 0], [0.05, 0.11, 0.11], flat);
    const mag = K.G().box(M.poly, [0, 0, 0], [6, 2.7, 8], { bevel: 0.45, wear: 1.35 }).box(M.metal, [0, 0, -3.9], [6.5, 3.1, 1], { bevel: 0.35 }).box(M.metal, [0, 0, 3.6], [6.3, 3, 0.9]);
    for (const s of both) mag.box(M.dark, [0, s * 1.35, -0.2], [3.8, 0.1, 4.8], flat).box(ac, [-0.9, s * 1.4, -0.2], [0.6, 0.1, 4.2], { ...flat, pitch: 14 }).box(ac, [0.9, s * 1.4, -0.2], [0.6, 0.1, 4.2], { ...flat, pitch: 14 });
    return { b, mag, magAt: [6, 0, -14.4], tilt: 6, charge: boltHandle(K, M, ac), chargeAt: [-7, -2.6, -5], muzzle: [51, -6.4], rest: [-0.012, -0.092, -0.215, 20, 0, -15], grab: [-0.01, -0.18, -0.06], adsZ: -0.17 };
  },
  // Compact pistol: squared slide that runs back with each shot, light under the barrel.
  sidearm(K, M, ac) {
    const b = K.G(), { both, flat } = K;
    b.box(M.metal, [3, 0, -6.4], [17, 2.9, 2.4], { bevel: 0.4 }).box(M.metal, [-0.2, 0, -10.2], [5.4, 1.1, 0.35], { bevel: 0.12 }).box(M.metal, [2.6, 0, -8.9], [0.4, 1.1, 2.8], { bevel: 0.12 }).box(M.metal, [-0.4, 0, -8.6], [0.45, 0.6, 1.9], { pitch: 12, bevel: 0.15 });
    b.box(M.poly, [-4, 0, -11], [4.6, 3, 8.6], { pitch: -12, bevel: 0.9, wear: 1.3 }).box(M.metal, [-5.4, 0, -7], [3.4, 2.6, 1.2], { bevel: 0.35 });
    b.box(M.poly, [8, 0, -8.6], [5.4, 2.6, 2.2], { bevel: 0.6, wear: 1.3 }).tube(M.metal, [10.4, 0, -8.6], [[0, 0.9], [0.9, 1.05], [0.9, 0.8], [0.3, 0]], 'f', 14);
    b.tube(M.metal, [9, 0, -3.7], [[0, 0.95], [4, 0.95], [4, 0.6], [2, 0.6]], 'f', 16).tube(M.dark, [11.4, 0, -3.7], [[0, 0.62], [0.02, 0]], 'f', 12);
    for (const s of both) { b.box(M.dark, [2.4, s * 1.46, -6.3], [10, 0.1, 0.8], flat).box(ac, [2.4, s * 1.51, -6.3], [9.4, 0.1, 0.36], flat); for (let i = 0; i < 4; i++) b.box(M.dark, [-3.4 - i * 0.1, s * 1.52, -9 - i * 1.4], [2.6, 0.08, 0.5], { ...flat, pitch: -12 }); }
    const sl = K.G().box(M.plate, [0, 0, 0], [18, 3.1, 3.2], { bevel: 0.6, wear: 1.5 }).box(M.dark, [8.98, 0, 0.1], [0.12, 1.95, 1.95], flat);
    for (const s of both) for (let i = 0; i < 5; i++) sl.box(M.dark, [-7.4 + i * 0.9, s * 1.52, 0], [0.4, 0.12, 2.2], { ...flat, pitch: 14 });
    sl.box(M.dark, [2.4, 1.2, 0.9], [4, 0.9, 1], flat);
    sl.box(M.metal, [-7.6, 0.95, 2.6], [1.2, 0.85, 2.2], { bevel: 0.15 }).box(M.metal, [-7.6, -0.95, 2.6], [1.2, 0.85, 2.2], { bevel: 0.15 }).box(M.metal, [-7.6, 0, 1.9], [1.2, 2.5, 0.8], { bevel: 0.15 }).box(M.metal, [7.8, 0, 2.55], [0.9, 0.5, 2], { bevel: 0.1 }).box(ac, [7.3, 0, 3.4], [0.08, 0.3, 0.3], flat);
    for (const s of both) sl.box(ac, [-8.24, s * 0.95, 3.2], [0.06, 0.3, 0.3], flat);
    const mag = K.G().box(M.metal, [0, 0, 0], [3.2, 2, 8], { bevel: 0.35 }).box(M.poly, [0, 0, -4.2], [4.2, 2.8, 1], { bevel: 0.35 }).box(ac, [0, -1.05, -0.6], [0.6, 0.1, 5.2], flat);
    return { b, mag, magAt: [-4, 0, -11.6], tilt: -12, slide: sl, slideAt: [2, 0, -3.6], muzzle: [13.4, -3.7], rest: [-0.03, -0.112, 0.022, 0, -10, -62], grab: [-0.012, -0.17, 0.05], handle: [-0.03, -0.012, 0.03], rh: [0.004, -0.099, 0.04], adsZ: -0.36, hip: [0, 0.012, -0.06] };
  },
  // Hand cannon: slab-sided split barrel with charging coils between the rails and a fat energy cell in front of the grip.
  judge(K, M, ac) {
    const b = K.G(), { both, flat } = K, glow = ac.clone();
    b.box(M.metal, [-1, 0, -5], [14, 4, 5.4], { bevel: 0.7, wear: 1.6 }).box(M.plate, [12, 0, -2.6], [20, 3.4, 1.8], { bevel: 0.6, wear: 1.4 }).box(M.metal, [12, 0, -7.4], [19, 3, 1.8], { bevel: 0.6 }).box(M.metal, [22, 0, -4.8], [2.6, 4.2, 6.2], { bevel: 0.8, wear: 1.6 }).box(M.metal, [6.6, 0, -5], [1.6, 4.2, 6], { bevel: 0.6 });
    b.tube(M.metal, [6, 0, -4.9], [[0, 1.1], [17.6, 1.1], [17.6, 1.5], [18.6, 1.5], [18.6, 0.95], [15, 0.95]], 'f', 18).tube(M.dark, [22, 0, -4.9], [[0, 0.97], [0.02, 0]], 'f', 14);
    for (let i = 0; i < 5; i++) b.tube(glow, [8.6 + i * 2.5, 0, -4.9], [[0, 1.1], [0, 1.6], [1.1, 1.6], [1.1, 1.1]], 'f', 18);   // charging coils
    b.box(M.poly, [-4.6, 0, -11.4], [4.8, 3.2, 8.6], { pitch: -16, bevel: 1, wear: 1.3 }).box(M.metal, [-6.6, 0, -7.4], [4, 2.8, 1.6], { bevel: 0.4 }).box(M.metal, [-8.4, 0, -4.2], [2, 1.2, 2.6], { pitch: -28, bevel: 0.3 });
    b.box(M.metal, [-0.4, 0, -11], [5, 1.1, 0.35], { bevel: 0.12 }).box(M.metal, [2, 0, -9.6], [0.4, 1.1, 3], { bevel: 0.12 }).box(M.metal, [-0.6, 0, -9.2], [0.45, 0.6, 1.9], { pitch: 12, bevel: 0.15 });
    for (const s of both) {
      b.box(M.dark, [-1, s * 2.02, -4.6], [9, 0.1, 1], flat).box(ac, [-1, s * 2.07, -4.6], [8.4, 0.1, 0.42], flat); for (const [f, u] of [[-6.4, -6.2], [4, -6.6]]) K.screw(b, f, s * 2.05, u);
      for (let i = 0; i < 4; i++) b.box(M.dark, [13 + i * 2.2, s * 1.72, -2.6], [1.2, 0.1, 0.7], flat);
      b.box(M.metal, [-6.6, s * 1, -1], [1.3, 0.9, 2], { bevel: 0.15 }).box(ac, [-7.27, s * 1, -0.4], [0.06, 0.32, 0.32], flat);
    }
    b.box(M.metal, [-6.6, 0, -1.9], [1.3, 2.8, 0.8], { bevel: 0.15 }).box(M.metal, [20.6, 0, -1], [1.6, 0.6, 2], { bevel: 0.15 }).box(ac, [19.76, 0, -0.25], [0.06, 0.36, 0.36], flat);
    const mag = K.G().tube(M.metal, [-2.6, 0, 0], [[0, 0], [0, 1.5], [0.5, 1.9], [5.6, 1.9], [6.1, 1.5], [6.1, 0]], 'f', 20).tube(glow, [-1.6, 0, 0], [[0, 1.93], [3.2, 1.93]], 'f', 20);
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; mag.box(M.metal, [0, Math.cos(a) * 1.95, Math.sin(a) * 1.95], [4.6, 0.6, 0.6], { bevel: 0.15 }); }
    return { b, mag, magAt: [10, 0, -10.2], tilt: 0, muzzle: [25, -4.9], rest: [-0.03, -0.112, 0.022, 0, -10, -62], grab: [-0.012, -0.13, -0.1], rh: [0.004, -0.103, 0.045], adsZ: -0.38, hip: [0, 0.008, -0.05], glow };
  },
};
// Sights, all on the aim line. Holo: an open box with a red dot; reflex: the same idea in a round housing; iron: posts.
function holoSight(b, K, M, f, w) {
  b.box(M.metal, [f, 0, -2.15], [7.4, w - 1.4, 1.1], { bevel: 0.3 }).box(M.metal, [f, 0, 2.08], [5.6, w, 0.55], { bevel: 0.25 });
  for (const s of K.both) b.box(M.metal, [f, s * (w / 2 - 0.24), -0.1], [5.2, 0.5, 4.4], { bevel: 0.2 });
  b.box(M.poly, [f - 0.4, -w / 2 - 0.35, -1], [1.7, 0.8, 1.5], { bevel: 0.35, wear: 1.3 }).box(K.dot, [f + 2, 0, 0], [0.18, 0.18, 0.18], K.flat);
}
function reflexSight(b, K, M, f, r, len) {
  b.tube(M.metal, [f - len / 2, 0, 0], [[0, r - 0.4], [0, r - 0.1], [0.3, r + 0.1], [len - 0.3, r + 0.1], [len, r - 0.1], [len, r - 0.4]], 'f', 28).tube(M.dark, [f - len / 2, 0, 0], [[len, r - 0.39], [0, r - 0.39]], 'f', 28);
  b.box(M.metal, [f, 0, -r - 0.2], [len * 0.8, 2.6, 1], { bevel: 0.3 }).tube(M.metal, [f, 0, r - 0.1], [[0, 0.8], [0.7, 0.8], [0.8, 0.6], [0.8, 0]], 'u', 12).box(K.dot, [f + len / 2 - 0.4, 0, 0], [0.18, 0.18, 0.18], K.flat);
}
function ironSight(b, K, M, ac, rear, front, base) {
  for (const s of K.both) b.box(M.metal, [rear, s * 1.25, -0.9], [1.2, 0.8, 2.2], { bevel: 0.18 }).box(ac, [rear - 0.62, s * 1.25, -0.2], [0.06, 0.3, 0.3], K.flat);
  b.box(M.metal, [rear, 0, base + 0.3], [2, 3.3, 0.8], { bevel: 0.2 }).box(M.metal, [front, 0, base / 2 - 0.15], [1.1, 0.6, -base - 0.1], { bevel: 0.15 }).box(ac, [front - 0.57, 0, -0.35], [0.06, 0.36, 0.36], K.flat);
}
function boltHandle(K, M, ac) { return K.G().box(M.metal, [0, 0, 0], [2.4, 0.8, 1], { bevel: 0.2 }).box(M.metal, [-0.4, -1, 0], [1.3, 1.6, 1.1], { bevel: 0.3 }).box(ac, [-0.4, -1.82, 0], [0.7, 0.1, 0.4], K.flat); }

const REST_L = [-0.012, -0.083, -0.2, 20, 0, -15], GRAB_L = [-0.01, -0.17, -0.05], HANDLE_L = [-0.05, -0.05, 0.07], REST_R = [0.004, -0.122, 0.045];
// The first-person model of a gun, built the first time it's needed. The VX-9 and ARC-12 come from 04g_guns.js.
function gunVM(id) {
  let g = VM.guns[id];
  if (g && g.ready) return g;
  const at = ([f, r, u]) => V3(r / 100, u / 100, -f / 100), part = (b, p) => { const o = b.into(new THREE.Group()); if (p) o.position.copy(at(p)); return o; };
  if (!g && REAL[id]) g = VM.guns[id] = realGun(id);
  if (!g) {
    const D = GUN_BUILD[id](VM.kit, GUN_MAT, VM.kit.neon(WEAPONS[id].tracer));
    g = VM.guns[id] = { group: part(D.b), muzzle: V3(0, D.muzzle[1] / 100, -D.muzzle[0] / 100), rest: D.rest, grab: D.grab, rh: D.rh, adsZ: D.adsZ, hip: D.hip, glow: D.glow, pulse: D.pulse };
    for (const k of ['mag', 'charge', 'fore', 'lid', 'spin', 'slide', 'bolt']) if (D[k]) { g[k] = part(D[k], D[k + 'At']); g.group.add(g[k]); }
    if (g.mag) g.mag.rotation.x = D2R0(D.tilt || 0);
    g.handle = D.handle || (D.chargeAt ? [D.chargeAt[1] / 100 - 0.024, D.chargeAt[2] / 100, -D.chargeAt[0] / 100] : null);
    }
  if (g.glow) g.glowBase = g.glow.color.clone();
  g.rest = g.rest || REST_L; g.grab = g.grab || GRAB_L; g.rh = g.rh || REST_R; g.handle = g.handle || HANDLE_L;
  if (g.mag) { g.magRest = { p: g.mag.position.clone(), r: g.mag.rotation.x }; g.drop = g.mag.clone(); g.drop.visible = false; VM.root.add(g.drop); }
  for (const k of ['charge', 'fore', 'slide', 'bolt']) if (g[k]) g[k + 'Z'] = g[k].position.z;
  g.group.visible = false; VM.root.add(g.group); g.ready = true;
  return g;
}
function D2R0(d) { return THREE.MathUtils.degToRad(d); }
// Put a gun in the first-person hands.
function showGun(id) {
  const g = gunVM(id); if (VM.gun === g) return g;
  for (const k in VM.guns) { const o = VM.guns[k]; if (o.ready) { o.group.visible = o === g; if (o.drop) o.drop.visible = false; } }
  VM.gun = g; VM.shellTip.color.copy(WEAPONS[id].tracer).multiplyScalar(GUN_GLOW); return g;
}

// =====================================================================  the guns in other people's hands
// Simplified versions, one shape per gun shared by everyone who carries it, in the soldier's space (r = 8 cm right).
// len: muzzle; box magazine, stock and sight differ so you can tell from the outline what you're up against.
const WORLD_GUNS = {}, TEAM_GLOW = [V3(0.03, 0.95, 1.45), V3(2.1, 0.03, 0.07)];   // (armour lights)
function worldGun(id) {
  if (WORLD_GUNS[id]) return WORLD_GUNS[id];
  if (REAL[id]) return (WORLD_GUNS[id] = realWorldGun(id));
  const b = new GunBuilder(), m = GUN_MAT.metal, r = 8, B = { bevel: 0.9 }, box = (f, u, sf, sr, su, o = B) => b.box(m, [f, r, u], [sf, sr, su], o), pipe = (f, u, prof, seg = 10) => b.tube(m, [f, r, u], prof, 'f', seg);
  const brake = (l, R = 2.1) => [[0, 1.5], [l - 6, 1.5], [l - 6, R], [l, R], [l, 1], [l - 2, 0]], grip = () => box(19, 18, 4.5, 4, 9, { pitch: -14, ...B });
  let muzzle = 70, strip = [34, 0.3], sight = [24, 34.8];
  if (id === 'rifle') {   // unchanged
    b.box(m, [27, r, 24.4], [28, 6, 6], B).box(m, [27, r, 29], [30, 6.4, 5], B).box(m, [48, r, 27], [17, 7, 7.5], { bevel: 1.6 }).box(m, [30, r, 17.5], [6, 4, 11], { pitch: 12, ...B });
    b.box(m, [10, r, 25], [9, 5, 8], B).box(m, [19, r, 18], [4.5, 4, 9], { pitch: -14, ...B }).box(m, [24, r, 34.5], [8, 5, 4.5], B);
    b.tube(m, [56, r, 28], [[0, 1.5], [7, 1.5], [7, 2.1], [13, 2.1], [13, 1], [11, 0]], 'f', 10);
  } else if (id === 'kodiak') { box(26, 24.6, 29, 6.6, 7); box(26, 29.4, 28, 6, 4.4); box(48, 26, 18, 7.4, 6.4, { bevel: 1.6 }); pipe(48, 30.6, [[0, 1.4], [16, 1.4], [16, 0]]); for (const [i, a] of [[0, 8], [1, 18], [2, 30]]) box(33 + i * i * 0.8, 19 - i * 4.4, 6.6, 4.2, 5, { pitch: a, ...B }); box(8, 28, 9, 4, 3); box(4, 24, 3, 5, 11); grip(); box(24, 34.5, 7, 5.4, 5); pipe(57, 27.4, brake(20, 2.8)); muzzle = 77; }
  else if (id === 'wasp') { box(28, 25, 22, 5.8, 6.4); box(28, 29, 21, 5.6, 3.6); box(42, 26.6, 10, 6.4, 7, { bevel: 1.6 }); box(44, 20.6, 4, 4, 6, { pitch: 24, ...B }); box(33, 14.5, 4.4, 3.4, 18); box(9, 28, 14, 1.6, 1.6); box(2.6, 25, 1.8, 5, 8); grip(); box(26, 33.6, 6, 5, 4); pipe(46, 27.6, [[0, 3], [8, 3], [8, 1.4], [6, 0]]); muzzle = 54; strip = [30, 0.18]; sight = [26, 34]; }
  else if (id === 'hornet') { pipe(14, 28, [[0, 0], [0, 3.2], [27, 3.2], [27, 0]], 12); box(26, 23.6, 25, 5.4, 5); pipe(41, 26.6, [[0, 3.4], [1, 4], [13, 3.6], [13, 0]], 12); for (const [i, a] of [[0, 6], [1, 14], [2, 22]]) box(33 + i * i * 0.6, 18.4 - i * 4.4, 4.8, 3.4, 5, { pitch: a, ...B }); box(8, 25.6, 11, 4.4, 5); box(3, 23.6, 2, 4.8, 10); grip(); box(24, 34, 6, 5, 4.4); pipe(53, 27.6, brake(11)); muzzle = 64; strip = [30, 0.24]; }
  else if (id === 'scatter' || id === 'rebound') {
    box(26, 24.6, 30, 7.4, 7); box(25, 29, 30, 7, 4.4); box(9, 25, 10, 5.6, 7); grip(); box(48, 22.4, 12, 7.6, 6, { bevel: 1.6 }); pipe(40, 22.4, [[0, 1.9], [26, 1.9], [26, 0]]);
    if (id === 'scatter') { for (const s of [-1, 1]) b.tube(m, [40, r + s * 1.9, 28.6], [[0, 1.8], [30, 1.8], [30, 1.1], [27, 0]], 'f', 10); muzzle = 70; sight = [66, 31.4]; }
    else { pipe(40, 28.4, [[0, 2.6], [25, 2.6], [29, 3.6], [29, 2.2], [24, 0]], 14); for (let i = 0; i < 4; i++) pipe(43 + i * 5, 28.4, [[0, 2.6], [0, 3.7], [2.6, 3.7], [2.6, 2.6]], 14); muzzle = 69; sight = [20, 33]; }
  } else if (id === 'bastion') { box(27, 24.4, 34, 7.6, 7.4); box(27, 30, 30, 7, 4.6); box(50, 26, 18, 7.6, 8, { bevel: 1.6 }); box(31, 15.6, 13, 9.4, 11.6); for (const s of [-1, 1]) b.box(m, [60, r + s * 2.4, 23], [20, 1.3, 1.3], { bevel: 0.3 }); box(5, 25, 12, 5.6, 8); box(-1, 24, 2, 6, 12); grip(); box(20, 35.4, 8, 5.4, 5); pipe(58, 28, [[0, 2], [16, 2], [22, 3.2], [22, 1.4], [19, 0]]); muzzle = 80; strip = [32, 0.34]; }
  else if (id === 'cyclone') { box(23, 25, 24, 8.4, 9.4); pipe(34, 26, [[0, 4.8], [9, 5.4], [9, 0]], 16); for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283; b.tube(m, [42, r + Math.cos(a) * 3, 26 + Math.sin(a) * 3], [[0, 1.15], [27, 1.15], [27, 0]], 'f', 6); } for (const f of [50, 64]) pipe(f, 26, [[0, 0], [0, 4.4], [2, 4.4], [2, 0]], 14); box(48, 20, 16, 4.6, 2.8); pipe(24, 15.4, [[0, 0], [0, 6], [11, 6], [11, 0]], 16); box(8, 24, 8, 5, 8); grip(); box(22, 32.6, 7, 5.4, 4.6); muzzle = 70; strip = [22, 0.2]; sight = [22, 34.4]; }
  else if (id === 'longbow') { box(28, 26.4, 28, 5.8, 5.4); box(30, 22.6, 38, 6, 4.6); box(49, 24.8, 16, 6.6, 6, { bevel: 1.6 }); box(6, 25, 16, 5, 6.4); box(-3, 23, 2.4, 5, 12); box(32, 18.4, 8.4, 4, 7); grip(); pipe(15, 33.4, [[0, 0], [0, 2.8], [6, 2.8], [8, 2.1], [18, 2.1], [23, 3.4], [31, 3.4], [31, 0]], 12); for (const f of [22, 32]) box(f, 30.6, 2, 3, 4); pipe(54, 27.6, [[0, 1.9], [38, 1.5], [38, 0]]); box(94, 27.6, 9, 5, 3.6); muzzle = 99; strip = [36, 0.4]; sight = [46.2, 33.4]; }
  else if (id === 'lancer') { box(26, 24.4, 27, 5.8, 6); box(27, 28.4, 28, 5.8, 4); box(52, 28.4, 25, 4.6, 2.2); box(52, 23.6, 25, 5, 2.6); for (let i = 0; i < 4; i++) box(43 + i * 6, 26, 1.6, 4.6, 5, { pitch: 28, bevel: 0.3 }); box(32, 18, 7.6, 4, 9.4); box(9, 26, 10, 4.6, 5); box(2.6, 23.6, 2, 5, 11); grip(); pipe(17, 34.2, [[0, 0], [0, 4], [11, 4], [11, 0]], 14); pipe(40, 26.4, [[0, 1.4], [32, 1.4], [32, 2.2], [40, 2.2], [40, 1], [37, 0]]); muzzle = 80; strip = [36, 0.36]; sight = [28.4, 34.2]; }
  else if (id === 'sidearm') { box(29, 28.6, 20, 4.6, 4.6); box(28, 25, 18, 4.2, 3.4); box(20.4, 18.6, 5.6, 4.4, 11.4, { pitch: -12, ...B }); box(34, 22, 6.6, 3.8, 3.4); box(24, 23, 7, 1.6, 0.8, { bevel: 0.2 }); pipe(38, 28.4, [[0, 1.3], [4, 1.3], [4, 0]]); muzzle = 42; strip = [29, 0.12]; sight = [21, 31.4]; }
  else { box(24, 26.6, 17, 6, 7.6); box(39, 30, 23, 5, 2.8); box(39, 23.4, 22, 4.6, 2.8); box(50, 26.6, 3.6, 6, 9); pipe(30, 26.6, [[0, 1.9], [23, 1.9], [23, 1], [20, 0]]); for (let i = 0; i < 4; i++) pipe(35 + i * 3.6, 26.6, [[0, 1.9], [0, 2.7], [1.8, 2.7], [1.8, 1.9]]); box(20, 18.4, 6, 4.6, 11.4, { pitch: -16, ...B }); pipe(32, 19.6, [[0, 0], [0, 2.9], [9, 2.9], [9, 0]], 12); muzzle = 54; strip = [24, 0.1]; sight = [18, 32]; }
  const geo = b.geometries()[0]; geo[0].translate(-0.08, -0.348, 0.235);   // aim line at 0, grip where the real guns have it
  return (WORLD_GUNS[id] = { geo, muzzle: V3(0, -0.07, 0.235 - muzzle / 100), strip, sight, pistol: WEAPONS[id].slot === 'pistol' });
}
