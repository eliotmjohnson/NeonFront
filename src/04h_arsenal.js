
// =====================================================================  the arsenal: every gun in the VX-9's style
// Same kit as 04g_guns.js (bevelled worn metal, lighter plates, moulded grips, turned barrels with bores, recessed neon),
// centimetres as (forward, right, up). Each gun has its own outline and one accent colour. The aim line is always
// r = u = 0, and nothing in front of the sights may stick up above u -1.5. Built the first time a gun is shown.
//   rest: where the left hand holds it · grab: where it takes the magazine · handle: where it racks · rh: right hand
//   core: glows with the gun's heat · fins: flaps that open to vent (right, left) · gauge: heat bar facing you · dual: one for each hand
//   adsZ / hip: how far away it's held (aiming / from the hip) · adsAt: where a gun without sights is held while aiming · spin, slide, bolt, lid, glow: moving or glowing parts
const GUN_BUILD = {
  // The VX-9: the standard rifle. Light upper over a dark lower, holo sight, energy magazine.
  rifle(K, M, ac) {
    const b = K.G(), { both, flat } = K;
    b.slab(M.metal, [[-14.4, -6], [-13.4, -10.4], [-6, -10.6], [-4, -9.8], [1, -9.8], [2, -11.7], [8.4, -12.3], [9.4, -9.4], [13, -8.4], [13, -6]], 0, 4.5, { bevel: 0.45 }).slab(M.plate, [[-14, -6.6], [-14.4, -4.2], [-12.8, -2.85], [13.4, -2.85], [15, -4], [15, -6.6]], 0, 4.8, { bevel: 0.9, round: 1 });
    b.box(M.metal, [-13.6, 0, -4.9], [1.6, 5.1, 3.4], { bevel: 0.7, wear: 1.4 }).box(M.dark, [-14.5, 0, -4.4], [0.1, 2.6, 1.6], flat);
    b.slab(M.poly, [[14.6, -3.4], [26.8, -3.4], [28.8, -4.8], [28.8, -7], [26, -8.9], [16.2, -9.2], [14.6, -8]], 0, 5.4, { bevel: 1.3, round: 1.2 }).slab(M.metal, [[14.2, -3.2], [15.6, -3.2], [15.6, -8.9], [14.2, -8.4]], 0, 5.8, { bevel: 0.6 });
    K.rail(b, -12.6, 13, -2.75); K.rail(b, 16, 26.6, -3.15, 1.8);
    b.pair(M.plate, [[-11.6, -7], [-3.6, -7], [-2.2, -8.8], [-10.8, -8.8]], 2.3, 0.3, { bevel: 0.12, round: 0.4 }).pair(M.plate, [[16.8, -7.5], [26, -7.5], [27.4, -6.6], [16.8, -6.6]], 2.7, 0.4, { bevel: 0.15, round: 0.3 });
    for (const s of both) {
      for (let i = 0; i < 4; i++) b.slab(M.dark, [[17.2 + i * 2.6, -6.1], [18.3 + i * 2.6, -4.4], [19.7 + i * 2.6, -4.4], [18.6 + i * 2.6, -6.1]], s * 2.68, 0.12, { bevel: 0, round: 0.2 });   // cooling slots
      b.box(M.dark, [4, s * 2.38, -4.6], [16.6, 0.12, 1], flat).box(ac, [4, s * 2.44, -4.6], [16, 0.12, 0.36], flat);
      for (const [f, u] of [[-12, -7.9], [-0.6, -7.6], [11.2, -7.4]]) K.screw(b, f, s * 2.3, u);
      b.box(M.dark, [37.6, s * 1.42, -5], [3, 0.3, 0.7], flat);
    }
    b.box(M.dark, [-10, -2.4, -5], [8.6, 0.15, 0.9], flat).box(M.dark, [5, 2.27, -7.6], [5, 0.1, 1.7], flat).box(M.metal, [5, 2.33, -7.9], [4.6, 0.16, 0.9], { bevel: 0.05 }).box(M.metal, [-2.3, -2.4, -9], [1.6, 0.35, 0.5], { pitch: 25, bevel: 0.12 });   // handle slot, ejection port, selector
    b.tube(M.metal, [28, 0, -5], [[0, 1.5], [1.2, 1.5], [1.4, 0.95], [6.2, 0.95]]).tube(ac, [34, 0, -5], [[0, 1.05], [0.9, 1.05]]);
    b.tube(M.metal, [34.8, 0, -5], [[0, 0], [0, 1.25], [0.25, 1.5], [4.9, 1.5], [5.2, 1.25], [5.2, 0.8], [3, 0.8]]).tube(M.dark, [37.6, 0, -5], [[0, 0.82], [0.02, 0]]); for (const f of [36.6, 38.2]) b.box(M.dark, [f, 0, -3.56], [0.8, 1.5, 0.16], flat);
    b.tube(M.metal, [28, 0, -7.6], [[0, 0.7], [3, 0.7], [3.3, 0.5], [3.3, 0.3], [2.8, 0]]);   // light under the barrel
    b.slab(M.poly, [[-10, -4.4], [-16, -4.2], [-16, -11], [-14, -11.3], [-12.4, -8.6], [-10, -8]], 0, 3.7, { bevel: 0.9, round: 1.2, wear: 1.35 }).box(M.dark, [-16.4, 0, -7.6], [0.7, 3.7, 6.6], { bevel: 0.25, wear: 1 });
    K.grip(b, 2.9); holoSight(b, K, M, 2, 5.1);
    const mag = K.G().slab(M.poly, [[-2.2, 4.8], [2.2, 4.8], [2.4, -4.4], [-2, -4.6]], 0, 2.8, { bevel: 0.45, wear: 1.35 }).box(M.metal, [0, 0, 4.6], [4.8, 3.2, 1]).box(M.metal, [0.2, 0, -4.7], [5, 3.3, 1.1], { bevel: 0.35 });
    for (const s of both) { mag.box(M.dark, [0.2, s * 1.38, -0.4], [1.9, 0.1, 6.6], flat).box(ac, [0.2, s * 1.43, -0.4], [1, 0.1, 5.8], flat); for (const u of [-2.4, -0.4, 1.6]) mag.box(M.metal, [0.2, s * 1.47, u], [2.1, 0.12, 0.4], flat); }
    return { b, mag, magAt: [5, 0, -13.5], tilt: 12, charge: boltHandle(K, M, ac), chargeAt: [-7, -2.6, -5], muzzle: [41, -5], rest: [0, -0.087, -0.2, 20, 0, -25] };
  },
  // The ARC-12: double-barrelled scatter gun, tube magazine, pump, spare shells on its side.
  scatter(K, M, ac) {
    const b = K.G(), { both, flat } = K;
    b.slab(M.metal, [[-16, -6.2], [-16, -9.4], [-12.6, -11.4], [9, -11.4], [14, -9.6], [14, -6.2]], 0, 6, { bevel: 0.6 }).slab(M.plate, [[-16, -6.5], [-15.4, -3.9], [-13.2, -2.8], [13.4, -2.8], [15, -4.4], [15, -6.5]], 0, 5.7, { bevel: 1.1, round: 1.2 });
    b.box(M.metal, [-15.2, 0, -4.9], [1.8, 6, 3.2], { bevel: 0.9, wear: 1.4 }).box(M.dark, [3, 0, -2.78], [21, 2.3, 0.12], flat); for (let f = -13; f < 13; f += 1.5) if (f < -5 || f > -1.4) b.box(M.metal, [f, 0, -2.72], [0.8, 2.1, 0.3], { bevel: 0.1 });
    b.pair(M.plate, [[-11.6, -8.4], [-3, -8.4], [-1.4, -10.4], [-10.6, -10.4]], 3.05, 0.3, { bevel: 0.12, round: 0.5 });
    for (const s of both) {
      b.tube(M.metal, [14, s * 1.7, -4.6], [[0, 1.3], [21, 1.3], [21.2, 1.5], [23.7, 1.5], [24, 1.3], [24, 1], [18, 1]]).tube(M.dark, [32, s * 1.7, -4.6], [[0, 1.02], [0.02, 0]]);
      b.box(M.dark, [6.6, s * 3.02, -8.4], [10.6, 0.1, 1.1], flat).box(ac, [6.6, s * 3.07, -8.4], [10, 0.1, 0.4], flat); for (const [f, u] of [[-13, -7.6], [-0.4, -10], [9.4, -10.2]]) K.screw(b, f, s * 3.05, u); b.box(M.metal, [-3, s * 1.4, -1.8], [1.4, 0.8, 2.6], { bevel: 0.2 });
    }
    b.box(M.metal, [27, 0, -3.4], [22, 1.3, 0.7], { bevel: 0.2 }); for (let f = 18; f < 37; f += 2.2) b.box(M.dark, [f, 0, -3.03], [1.1, 0.7, 0.05], flat); for (const f of [16.6, 30.5]) b.box(M.metal, [f, 0, -4.7], [1.3, 6.4, 3.3], { bevel: 0.8 });
    K.focus = 34;   // the bead
    b.tube(M.metal, [15, 0, -7.8], [[0, 1.5], [18, 1.5], [18.4, 1.7], [19.6, 1.7], [20, 1.4], [20, 0]]).box(ac, [34, 0, -1.8], [0.8, 0.5, 1.4], flat).box(M.metal, [34, 0, -2.9], [1.8, 0.9, 0.7], { bevel: 0.15 });   // tube magazine, front bead
    b.box(M.dark, [6, 0, -11.4], [9, 3, 0.3], flat).box(M.poly, [-6.4, -3.2, -7.9], [9.4, 0.7, 1.6], { bevel: 0.2, wear: 1.3 });   // loading port underneath, spare shells
    for (let i = 0; i < 4; i++) b.tube(M.brass, [-9.8 + i * 2.25, -3.9, -10.4], [[0, 0], [0, 0.95], [1.4, 0.95], [1.5, 0.85]], 'u', 14).tube(M.shell, [-9.8 + i * 2.25, -3.9, -8.9], [[0, 0.82], [3, 0.82], [3.3, 0.55], [3.3, 0]], 'u', 12);
    b.slab(M.poly, [[-10.5, -5], [-16.2, -4.8], [-16.2, -11.6], [-14, -11.8], [-12.4, -9.4], [-10.5, -9]], 0, 4.3, { bevel: 1, round: 1.2, wear: 1.35 }).box(M.dark, [-16.6, 0, -8], [0.7, 4.2, 6.8], { bevel: 0.25, wear: 1 }); K.grip(b, 3, 1.1);
    const F = K.G().slab(M.poly, [[-5.4, 1.8], [5.4, 1.8], [5.6, -0.6], [4, -2.3], [-4, -2.3], [-5.6, -0.6]], 0, 6.6, { bevel: 1.2, round: 1, wear: 1.35 }).box(M.metal, [5.2, 0, 0.2], [0.8, 6.9, 4], { bevel: 0.9 }).box(M.metal, [-5.2, 0, 0.2], [0.8, 6.9, 4], { bevel: 0.9 });
    for (let i = -3; i <= 3; i++) F.box(M.poly, [i * 1.3, 0, -0.1], [0.6, 7.2, 3.4], { bevel: 0.25, wear: 1.3 });
    return { b, fore: F, foreAt: [22, 0, -9.5], muzzle: [39, -4.6], rest: [0, -0.12, -0.215, 15, 0, -20] };
  },
  // Heavy, long-stroke battle rifle: tall receiver, gas tube over the barrel, curved magazine, big brake.
  kodiak(K, M, ac) {
    const b = K.G(), { both, flat, soft } = K;
    b.slab(M.metal, [[-15, -6.2], [-15, -9], [-12, -11], [0, -11], [1.6, -12.6], [9.4, -13.2], [10.6, -10.4], [13, -9.6], [13, -6.2]], 0, 5, { bevel: 0.45, round: 1 }).slab(M.plate, [[-14.6, -6.5], [-14, -3.8], [-11.4, -2.8], [12.4, -2.8], [12.4, -6.5]], 0, 4.6, { bevel: 1.1, round: 1 }).pair(M.plate, [[-11.8, -8.6], [-1, -8.6], [0, -10.2], [-10.6, -10.2]], 2.55, 0.3, { bevel: 0.12, round: 0.4 });
    for (let f = -12; f < 1; f += 2.2) b.box(M.metal, [f, 0, -2.75], [0.7, 3.4, 0.35], { bevel: 0.12 });   // ribs across the cover
    b.box(M.metal, [12.6, 0, -6.2], [2, 5.3, 7], { bevel: 0.7, wear: 1.4 });
    b.slab(M.poly, [[13.5, -5.2], [28.4, -5.2], [28.4, -8], [26, -9.6], [16, -9.9], [13.5, -9]], 0, 5.6, { bevel: 1.3, round: 1 }).box(M.plate, [21, 0, -4.1], [14, 4, 2.4], { bevel: 0.9, wear: 1.35 }).box(M.metal, [29, 0, -6], [1.4, 5.4, 6.2], { bevel: 0.8 });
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
    b.box(M.metal, [-17, 0, -4.4], [7, 2.2, 1.6], { bevel: 0.4 }).box(M.metal, [-16.6, 0, -10.6], [6, 2, 1.5], { pitch: 10, bevel: 0.4 }).slab(M.poly, [[-12, -4.4], [-19.8, -4.2], [-19.8, -12], [-17.8, -12.2], [-15.6, -8.4], [-12, -7.6]], 0, 3.4, { bevel: 0.9, round: 1.2 }).box(M.dark, [-20.4, 0, -7.6], [1.2, 3.8, 9], { bevel: 0.3, wear: 1 });
    K.rail(b, -9, 9, -2.55); K.grip(b, 3, 0.8, 1.3); reflexSight(b, K, M, 1, 2.5, 5);
    const mag = K.G();
    for (const [i, a] of [[0, 6], [1, 13], [2, 21], [3, 29]]) mag.box(i % 2 ? M.metal : M.poly, [i * i * 0.36, 0, 3.6 - i * 2.9], [5.2, 2.9 + (i % 2) * 0.1, 3.3], { pitch: a, bevel: 0.4, wear: 1.4 });
    for (const s of both) mag.box(M.dark, [0.6, s * 1.5, 0.4], [1.5, 0.12, 4.6], { ...flat, pitch: 12 }).box(ac, [0.6, s * 1.55, 0.4], [0.7, 0.12, 3.8], { ...flat, pitch: 12 });
    return { b, mag, magAt: [6.4, 0, -15], charge: boltHandle(K, M, ac), chargeAt: [-6, -2.7, -5.8], muzzle: [47, -6], rest: [0.004, -0.096, -0.21, 20, 0, -15], grab: [-0.01, -0.185, -0.064] };
  },
  // Runs on heat, no magazine: a glowing core inside a stack of cooling plates, a heat drum in the belly fed by copper pipes, flaps that open to vent.
  ember(K, M, ac) {
    const b = K.G(), { both, flat } = K, core = K.G(), hot = K.hot();
    b.slab(M.metal, [[-14, -5.9], [-14, -9.2], [-11.4, -10.8], [2.2, -10.8], [3.4, -9.8], [12.6, -9.4], [12.6, -5.9]], 0, 4.8, { bevel: 0.45, round: 1 }).slab(M.plate, [[-13.6, -6.3], [-14, -4.2], [-12.2, -2.9], [10.4, -2.9], [12.8, -4.6], [12.8, -6.3]], 0, 4.7, { bevel: 0.95, round: 1 }).box(M.metal, [-13.4, 0, -5], [1.5, 5.1, 3.6], { bevel: 0.7, wear: 1.4 });
    // The heat drum lies across the belly, a round window in each end; copper pipes carry the heat back to it.
    b.tube(M.metal, [7.6, -3, -11.2], [[0, 2.4], [0, 3], [0.5, 3.4], [5.5, 3.4], [6, 3], [6, 2.4]], 'r', 26).box(M.metal, [7.6, 0, -9], [7.4, 4.4, 2.2], { bevel: 0.6 });
    for (const s of both) {
      core.tube(hot, [7.6, s * 2.86, -11.2], s > 0 ? [[0, 2.45], [0.02, 0]] : [[0, 2.45], [-0.02, 0]], 'r', 22);
      for (let i = 0; i < 3; i++) b.box(M.metal, [6.2 + i * 1.4, s * 3, -11.2], [0.5, 0.5, 4.7 - Math.abs(i - 1) * 0.7], { bevel: 0.12 });   // bars over the window
      b.tube(M.brass, [9.6, s * 2.5, -8.7], [[0, 0.5], [6.4, 0.5]], 'f', 12).tube(M.brass, [16, s * 2.5, -8.7], [[0, 0.5], [0, 0.75], [1.2, 0.75], [1.2, 0]], 'f', 12);
      b.box(M.dark, [-1.4, s * 2.42, -7.4], [17, 0.12, 1], flat).box(ac, [-1.4, s * 2.47, -7.4], [16.4, 0.12, 0.38], flat);
      for (const [f, u] of [[-12.2, -9], [-0.4, -9.6], [11.2, -6.9]]) K.screw(b, f, s * 2.45, u);
    }
    b.pair(M.plate, [[-10.8, -8.4], [-2.4, -8.4], [-1.2, -9.9], [-9.8, -9.9]], 2.45, 0.28, { bevel: 0.12, round: 0.4 });
    b.box(M.dark, [5, -2.4, -4.8], [8.6, 0.15, 0.9], flat).box(M.metal, [-3, -2.45, -8.7], [1.6, 0.35, 0.5], { pitch: 25, bevel: 0.12 });
    // Barrel: the core shows between square plates that get smaller towards the front, held by a spine above and a handguard below.
    core.tube(hot, [12.4, 0, -5.8], [[0, 1.3], [24.4, 1.15]], 'f', 18);
    for (let i = 0; i < 6; i++) { const w = 5.7 - i * 0.24, h = 5.8 - i * 0.3; const x = w / 2, t = -4.7, l = -5.8 - h / 2; b.slab(M.metal, [[-x, l + 0.8], [-x + 0.8, l], [x - 0.8, l], [x, l + 0.8], [x, t - 0.6], [x - 0.6, t], [1.6, t], [1.4, -5.8], [-1.4, -5.8], [-1.6, t], [-x + 0.6, t], [-x, t - 0.6]], 23.2 + i * 2.1, 0.8, { axis: 'f', bevel: 0.16, round: 0.3, wear: 1.6 }); }   // open at the top: you see the core glow along the barrel
    for (const f of [13.4, 35]) b.box(M.metal, [f, 0, -5.8], [1.3, f > 30 ? 4.8 : 6, f > 30 ? 4.6 : 6.1], { bevel: 0.7, wear: 1.5 }); b.slab(M.metal, [[-3, -8.8], [3, -8.8], [3, -3.6], [2.2, -2.6], [1.6, -2.6], [1.5, -5.8], [-1.5, -5.8], [-1.6, -2.6], [-2.2, -2.6], [-3, -3.6]], 22, 1.3, { axis: 'f', bevel: 0.25, round: 0.4 });
    for (const s of both) b.box(M.metal, [24.4, s * 2, -2.95], [22.6, 0.6, 0.8], { bevel: 0.2 });
    b.slab(M.poly, [[12.4, -8.2], [34, -8.2], [34, -9.2], [31.4, -10.6], [17, -10.9], [14.6, -10.2]], 0, 4.4, { bevel: 0.9, round: 1 }); for (let i = 0; i < 5; i++) b.box(M.poly, [18.6 + i * 2.7, 0, -9.7], [1.2, 4.9, 1.9], { bevel: 0.35, wear: 1.3 });
    b.tube(M.metal, [35.4, 0, -5.8], [[0, 1.3], [0, 1.9], [0.5, 2.2], [5.4, 2.2], [6.2, 1.8], [6.2, 1.05], [3, 1.05]], 'f', 24).tube(M.dark, [39, 0, -5.8], [[0, 1.07], [0.02, 0]], 'f', 14).tube(ac, [36.2, 0, -5.8], [[0, 2.24], [0.7, 2.24]], 'f', 24);
    for (const s of both) for (const f of [38, 39.7]) b.box(M.dark, [f, s * 2.12, -5.8], [0.9, 0.2, 1.7], flat);
    b.box(M.metal, [-18, 0, -5.2], [8.4, 2.4, 1.5], { bevel: 0.4 }).box(M.metal, [-17.4, 0, -10.2], [8, 2, 1.3], { pitch: 12, bevel: 0.4 }).slab(M.poly, [[-19.6, -3.9], [-22, -3.9], [-22, -12.8], [-20, -12.8], [-18.8, -10.6], [-18.8, -5.8]], 0, 3.6, { bevel: 0.7, round: 0.9 }).box(M.dark, [-22.5, 0, -8.4], [0.9, 3.8, 8.6], { bevel: 0.3, wear: 1 });
    b.box(M.dark, [-14.18, 0, -3.95], [0.16, 3.6, 1.05], flat); K.rail(b, -11, 9.6, -2.75); K.grip(b, 2.9, 0.5); reflexSight(b, K, M, -1, 2.4, 3.6);
    // One flap: three slats on a frame, hinged along the top.
    const fin = s => { const F = K.G(); for (const f of [14.8, 20.6]) F.box(M.metal, [f - 17.7, s * 0.2, -2.6], [0.9, 0.6, 5], { bevel: 0.2 }); for (const u of [-0.9, -2.7, -4.5]) F.box(M.plate, [0, s * 0.3, u], [6.8, 0.55, 1.15], { bevel: 0.2, wear: 1.6 }); return F; };
    const gauge = K.G().box(hot, [0, 1.6, 0], [0.12, 3.2, 0.6], flat);
    return { b, core, hot, fins: [fin(1), fin(-1)], finAt: [17.7, 2.75, -3.2], gauge, gaugeAt: [-14.28, -1.6, -3.95], charge: boltHandle(K, M, ac), chargeAt: [8, -2.6, -4.8], muzzle: [41.8, -5.8], rest: [-0.012, -0.1, -0.235, 20, 0, -15] };
  },
  // Tiny, boxy and quick: stubby vented shroud, long straight stick magazine, wire stock.
  wasp(K, M, ac) {
    const b = K.G(), { both, flat } = K;
    b.slab(M.metal, [[-10.6, -5.4], [-10.6, -8.4], [-9, -9.9], [1.8, -9.9], [2.8, -12.4], [8, -12.6], [8.6, -9.6], [10.6, -8.6], [10.6, -5.4]], 0, 4.2, { bevel: 0.45, round: 1 }).slab(M.plate, [[-11, -5.7], [-10.6, -3.4], [-9.2, -2.5], [8.4, -2.5], [10, -3.6], [10, -5.7]], 0, 4.4, { bevel: 0.9, round: 1 }).box(M.metal, [-11, 0, -5.4], [1.4, 4.6, 5.6], { bevel: 0.6 });
    b.slab(M.poly, [[9.9, -3.6], [17.8, -3.6], [19, -5], [19, -7.4], [16.6, -9.3], [9.9, -9.3]], 0, 4.8, { bevel: 1.3, round: 1 }).box(M.poly, [18, 0, -9.4], [1.8, 2.6, 3], { pitch: 24, bevel: 0.6, wear: 1.3 });   // a small stop in front of the hand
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
    return { b, mag, magAt: [5.4, 0, -13.4], tilt: 2, charge: boltHandle(K, M, ac), chargeAt: [-2, -2.4, -4.2], muzzle: [28, -5.6], rest: [-0.004, -0.1, -0.13, 24, 0, -25], grab: [-0.01, -0.185, -0.054], adsZ: -0.25 };
  },
  // Rounder and longer than the Wasp: slim tube receiver, fluted round handguard, thin curved magazine, solid stock.
  hornet(K, M, ac) {
    const b = K.G(), { both, flat, soft } = K;
    b.tube(M.metal, [-13, 0, -5.2], [[0, 0], [0, 2.1], [0.5, 2.4], [25, 2.4], [25.4, 2.1], [25.4, 0]], 'f', 22).slab(M.plate, [[-13, -6.4], [-12.2, -9.6], [-9.4, -10.4], [3.4, -10.4], [4.6, -12.2], [8.8, -12], [9.2, -9.6], [11, -8.6], [11, -6.4]], 0, 4.2, { bevel: 0.8, round: 1 });
    b.tube(M.poly, [12.6, 0, -6.4], [[0, 2.4], [0.8, 3], [12, 2.7], [12.8, 2.1], [12.8, 0]], 'f', 20);
    for (let i = 0; i < 4; i++) b.tube(M.metal, [14.6 + i * 2.7, 0, -6.4], [[0, 2.7], [0, 3.05 - i * 0.05], [0.7, 3.05 - i * 0.05], [0.7, 2.6]], 'f', 20);
    b.tube(M.metal, [25, 0, -5.6], [[0, 1.4], [1, 1.4], [1.2, 0.95], [6.6, 0.95]]).tube(ac, [27.6, 0, -5.6], [[0, 1.05], [0.8, 1.05]]).tube(M.metal, [31, 0, -5.6], [[0, 0.95], [0, 1.35], [0.3, 1.5], [3.4, 1.5], [3.7, 1.3], [3.7, 0.75], [2, 0.75]]).tube(M.dark, [33.2, 0, -5.6], [[0, 0.77], [0.02, 0]]);
    b.box(M.metal, [28.6, 0, -4], [1.6, 1, 2.2], { bevel: 0.25 });
    for (const s of both) {
      b.box(M.dark, [-1, s * 2.12, -8.2], [17, 0.1, 1], flat).box(ac, [-1, s * 2.17, -8.2], [16.4, 0.1, 0.4], flat);
      for (const [f, u] of [[-11.4, -8], [9.4, -8.6]]) K.screw(b, f, s * 2.12, u);
      for (let i = 0; i < 3; i++) b.box(M.dark, [16.2 + i * 2.7, s * 2.86, -6.4], [1.5, 0.3, 1], flat);
    }
    b.box(M.dark, [2, 2.36, -5], [5.6, 0.2, 1.5], flat).box(M.dark, [-6, -2.36, -4.4], [8, 0.2, 0.7], flat).box(M.metal, [-3, -2.2, -9], [1.6, 0.35, 0.5], { pitch: 25, bevel: 0.12 });
    b.slab(M.poly, [[-12.4, -4.8], [-21, -4.6], [-21, -11.6], [-17.4, -11.6], [-15.6, -8.4], [-12.4, -8]], 0, 3.2, { bevel: 0.9, round: 1.3 }).box(M.dark, [-21.4, 0, -8], [0.9, 3.4, 7.6], { bevel: 0.3, wear: 1 });
    K.rail(b, -9, 8, -2.6, 2); K.grip(b, 2.8); reflexSight(b, K, M, -0.5, 2.3, 4);
    const mag = K.G();
    for (const [i, a] of [[0, 4], [1, 9], [2, 15], [3, 22]]) mag.box(i % 2 ? M.poly : M.metal, [i * i * 0.3, 0, 4 - i * 3], [3.3, 2.1 + (i % 2) * 0.12, 3.4], { pitch: a, bevel: 0.35, wear: 1.4 });
    for (const s of both) mag.box(ac, [0.2, s * 1.14, 0.6], [0.5, 0.1, 5], { ...flat, pitch: 8 });
    return { b, mag, magAt: [6.6, 0, -14.6], tilt: 6, charge: boltHandle(K, M, ac), chargeAt: [-3, -2.6, -4.4], muzzle: [35, -5.6], rest: [0.003, -0.093, -0.185, 20, 0, -15], grab: [-0.01, -0.182, -0.066] };
  },
  // One of a pair: short and square, thick vented barrel, a bar in front of the fingers, a long magazine up through the grip. No sights.
  gemini(K, M, ac) {
    const b = K.G(), { both, flat } = K;
    b.slab(M.metal, [[-8.6, -4.9], [-9, -7.2], [-7.6, -8.8], [9.6, -8.8], [12.6, -7.6], [12.6, -4.9]], 0, 3.8, { bevel: 0.45, round: 0.9 }).slab(M.poly, [[4.6, -8.4], [12.2, -8], [14.4, -9], [12.6, -11.2], [6.6, -11.6], [4.6, -10.2]], 0, 3, { bevel: 0.7, round: 0.9, wear: 1.35 });
    b.tube(M.metal, [3, 0, -5], [[0, 0], [0.02, 1.75], [9.4, 1.75]], 'f', 22);   // the barrel runs on under the slide, so it isn't cut loose when the slide locks back
    b.tube(M.metal, [12, 0, -5], [[0, 1.8], [0.4, 2.1], [6.4, 2.1], [6.9, 1.8], [6.9, 1.1], [4.8, 1.1]], 'f', 22).tube(M.dark, [17, 0, -5], [[0, 1.12], [0.02, 0]], 'f', 14).tube(M.metal, [15, 0, -5], [[0, 0.8], [5.2, 0.8], [5.4, 0.65], [5.4, 0.42], [4, 0.42]], 'f', 16).tube(ac, [12.6, 0, -5], [[0, 2.14], [0.6, 2.14]], 'f', 22);
    b.slab(M.metal, [[9.6, -10.6], [8.6, -14.6], [5.8, -17.6], [-4, -17.8], [-4, -16.3], [4.9, -16.2], [7, -13.9], [7.4, -10.6]], 0, 1.7, { bevel: 0.35, round: 1 });   // the bar round the fingers
    b.slab(M.metal, [[-7.4, -8.3], [4.9, -8.3], [3.4, -10.55], [-6.2, -10.55]], 0, 2.9, { bevel: 0.4, round: 0.7 });   // the housing the trigger and its guard hang from (this body is shallower than the others)
    for (const s of both) {
      for (let i = 0; i < 3; i++) b.box(M.dark, [14.2 + i * 1.6, s * 2.04, -5], [0.9, 0.2, 1], flat).box(M.dark, [14.2 + i * 1.6, s * 1.45, -3.48], [0.9, 0.7, 0.2], flat);
      b.box(M.dark, [2, s * 1.92, -6.6], [15.4, 0.1, 0.95], flat).box(ac, [2, s * 1.97, -6.6], [14.8, 0.1, 0.38], flat);
      for (const [f, u] of [[-7.2, -7.8], [10.8, -7.6], [1.8, -8]]) K.screw(b, f, s * 1.95, u);
    }
    b.pair(M.plate, [[-5.4, -7.4], [0.2, -7.4], [0.9, -8.4], [-4.8, -8.4]], 1.92, 0.24, { bevel: 0.1, round: 0.3 });
    b.box(M.dark, [-9.02, 0, -6.4], [0.14, 2.3, 2.3], flat).box(ac, [-9.1, 0, -6.4], [0.1, 0.5, 1.8], flat);   // a light on the back: the side you see
    K.grip(b, 2.9);
    // The slide: a plated roof with a low fin that runs back with every shot.
    const slide = K.G().slab(M.plate, [[-9.4, -1.5], [-9, 0.9], [-7.4, 1.7], [8.4, 1.7], [11.6, 0.2], [11.6, -1.5]], 0, 3.9, { bevel: 0.7, round: 0.8 }).slab(M.metal, [[-5, 1.5], [-3.4, 2.7], [4.6, 2.7], [7.6, 1.5]], 0, 0.9, { bevel: 0.25, round: 0.4 });
    for (const s of both) { for (let i = 0; i < 4; i++) slide.box(M.dark, [-7.4 + i * 1.1, s * 1.93, 0], [0.45, 0.12, 2], { ...flat, pitch: 14 }); slide.box(M.dark, [4, s * 1.93, 0.1], [5, 0.1, 1.2], flat).box(ac, [-9.36, s * 1.15, 0], [0.12, 0.4, 0.9], flat); }
    const mag = K.G().box(M.metal, [0, 0, 0], [3.4, 2.2, 13], { bevel: 0.35 }).box(M.poly, [0, 0, -6.8], [4.4, 3, 1.4], { bevel: 0.35 }); for (const s of both) mag.box(M.dark, [0, s * 1.09, -4.6], [1.2, 0.1, 2.6], flat); mag.box(ac, [-1.72, 0, -4.4], [0.1, 0.5, 3.4], flat);
    return { b, mag, magAt: [-5.4, 0, -14.6], tilt: -15, slide, slideAt: [1.4, 0, -3.5], muzzle: [20.4, -5], rh: [0.004, -0.122, 0.045], dual: true, hip: [-0.12, 0.012, 0.02], adsZ: -0.29 };
  },
  // Ricochet shotgun: one fat resonator barrel wrapped in glowing coils over a tube magazine, worked by a pump.
  rebound(K, M, ac) {
    const b = K.G(), { both, flat, soft } = K, glow = ac.clone();
    b.slab(M.metal, [[-15.4, -6.2], [-15.4, -9.4], [-12, -11.2], [9, -11.2], [13.4, -9.4], [13.4, -6.2]], 0, 5.6, { bevel: 0.5, round: 1 }).slab(M.plate, [[-15, -6.5], [-14.4, -4.2], [-12, -3.1], [8.6, -3.1], [9, -6.5]], 0, 5.4, { bevel: 1.1, round: 1 }).box(M.metal, [10.8, 0, -5.4], [4.6, 6.4, 6], { bevel: 1.2, wear: 1.4 });
    b.tube(M.metal, [13, 0, -5.2], [[0, 2.3], [21.5, 2.3], [21.8, 2.7], [25, 3], [25.4, 2.7], [25.4, 2], [17, 2]], 'f', 24).tube(M.dark, [31, 0, -5.2], [[0, 2.02], [0.02, 0]], 'f', 24);
    for (let i = 0; i < 5; i++) b.tube(M.metal, [15 + i * 3.7, 0, -5.2], [[0, 2.3], [0, 3], [0.6, 3.2], [0.6, 2.6], [1.5, 2.6], [1.5, 3.2], [2.1, 3], [2.1, 2.3]], 'f', 22).tube(glow, [15.6 + i * 3.7, 0, -5.2], [[0, 2.82], [0.9, 2.82]], 'f', 22);
    b.tube(glow, [37.2, 0, -5.2], [[0, 2.99], [0.6, 3.02]], 'f', 24).tube(M.metal, [13, 0, -10.2], [[0, 1.45], [19, 1.45], [19.4, 1.65], [20.6, 1.65], [21, 1.3], [21, 0]]).box(M.metal, [32.6, 0, -8.4], [1.4, 3, 3.6], { bevel: 0.5 });
    for (const s of both) {
      b.box(M.dark, [-1, s * 2.82, -8.4], [14, 0.1, 1.7], flat);
      for (let i = 0; i < 6; i++) b.box(ac, [-6.4 + i * 2.2, s * 2.87, -8.4], [1.2, 0.1, 0.9], { ...flat, pitch: 30 });   // chevrons
      for (const [f, u] of [[-13, -7.6], [9, -10.2], [-13, -10.2]]) K.screw(b, f, s * 2.85, u);
    }
    b.box(M.dark, [6, -2.8, -6.2], [6.4, 0.2, 1.8], flat).box(ac, [6, -2.87, -6.2], [5.2, 0.12, 0.8], flat);
    b.slab(M.poly, [[-10.5, -4.9], [-17.4, -4.6], [-17.4, -11.4], [-14.8, -11.8], [-12.6, -9], [-10.5, -8.6]], 0, 4.1, { bevel: 1, round: 1.3 }).box(M.dark, [-17.8, 0, -7.8], [0.9, 4, 7.2], { bevel: 0.3, wear: 1 });
    K.rail(b, -10, 7, -2.8); ironSight(b, K, M, ac, -7, 11, -2.6); K.grip(b, 3, 0.9);
    const F = K.G().box(M.poly, [0, 0, 0], [10, 5.8, 4.2], { bevel: 1.2, wear: 1.35 }).box(M.metal, [4.8, 0, 0.2], [0.8, 6.1, 4.3], { bevel: 0.9 }).box(M.metal, [-4.8, 0, 0.2], [0.8, 6.1, 4.3], { bevel: 0.9 });
    for (let i = -2; i <= 2; i++) F.box(M.poly, [i * 1.5, 0, -0.3], [0.7, 6.4, 3.4], { bevel: 0.25, wear: 1.3 });
    return { b, fore: F, foreAt: [22, 0, -10.6], muzzle: [39, -5.2], rest: [-0.004, -0.132, -0.215, 15, 0, -20], glow, pulse: true };
  },
  // Belt-fed: long flat receiver with a feed cover, ribbed heat shield, folded bipod, big ammo box.
  bastion(K, M, ac) {
    const b = K.G(), { both, flat, soft } = K;
    b.slab(M.metal, [[-16, -6.1], [-16, -9.6], [-13, -11.5], [11, -11.5], [16, -9.4], [16, -6.1]], 0, 6, { bevel: 0.5, round: 1 }).box(M.metal, [-11.5, 0, -4.6], [9, 5.4, 3.6], { bevel: 0.8, wear: 1.4 }).box(M.metal, [14.6, 0, -6.4], [3.4, 6.6, 7.4], { bevel: 0.9, wear: 1.4 });
    b.slab(M.poly, [[16, -5.6], [30, -5.6], [30, -7.6], [27, -10.3], [17.6, -10.3], [16, -9]], 0, 6, { bevel: 1.3, round: 1 }).slab(M.plate, [[16, -5.7], [16, -2.9], [31.6, -2.9], [34, -4.4], [34, -5.7]], 0, 4.6, { bevel: 0.9, round: 1 });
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
    b.slab(M.poly, [[-14.6, -4.5], [-22.6, -4.4], [-22.6, -12.6], [-18.6, -12.6], [-16.6, -9], [-14.6, -8.6]], 0, 4.5, { bevel: 1, round: 1.3 }).box(M.dark, [-23, 0, -8.2], [1, 4.8, 9], { bevel: 0.3, wear: 1 });
    K.grip(b, 3.2, 1.2, 3.2); holoSight(b, K, M, -10.6, 5);
    const lid = K.G().box(M.plate, [7.6, 0, 1.4], [16, 5.6, 2.8], { bevel: 1, wear: 1.35 });
    for (let i = 0; i < 5; i++) lid.box(M.metal, [2.4 + i * 2.6, 0, 2.85], [0.9, 4, 0.3], { bevel: 0.1 });
    lid.box(ac, [14.2, 0, 2.85], [0.5, 3, 0.1], flat);
    const mag = K.G().box(M.metal, [0, -0.6, 0], [10.4, 7.4, 9.4], { bevel: 0.8, wear: 1.5 }).box(M.plate, [0, -0.6, 4.4], [11, 7.8, 1.2], { bevel: 0.4 }).box(M.metal, [0, -0.6, -4], [10.8, 7.7, 0.9], { bevel: 0.3 });
    mag.box(M.dark, [0, -4.32, -0.2], [7.6, 0.1, 5.4], flat); for (let i = 0; i < 4; i++) mag.box(ac, [-2.7 + i * 1.8, -4.38, -0.2], [0.9, 0.1, 4.4 - i * 0.6], flat);
    mag.box(M.dark, [5.22, -0.6, 0], [0.1, 5, 5], flat).box(M.metal, [0, 3.2, 1.4], [3, 0.5, 2.4], { bevel: 0.2 });
    return { b, mag, magAt: [4.4, 0, -16.2], tilt: 0, lid, lidAt: [-6.4, 0, -6], charge: boltHandle(K, M, ac), chargeAt: [-8, -3.2, -7.6], muzzle: [49, -6], rest: [0, -0.113, -0.225, 18, 0, -22], grab: [-0.06, -0.24, -0.044], hip: [0.012, -0.012, -0.02], adsZ: -0.29 };
  },
  // Rotary gun: six spinning barrels in a cage, motor housing, side drum.
  cyclone(K, M, ac) {
    const b = K.G(), { both, flat, soft } = K, U = -7.4, glow = ac.clone();
    b.slab(M.metal, [[-14, -5], [-14, -9], [-11, -11.3], [5, -11.3], [8, -9.4], [8, -5]], 0, 6.4, { bevel: 0.7, round: 1 }).slab(M.plate, [[-13.4, -5.8], [-12.6, -3.8], [-10.8, -3], [5.4, -3], [7.4, -4.4], [7.4, -5.8]], 0, 5.6, { bevel: 1, round: 1 });
    b.tube(M.metal, [7.6, 0, U], [[0, 3.6], [0.6, 4.2], [7, 4.2], [7.6, 3.8], [7.6, 0]], 'f', 28).tube(M.plate, [9, 0, U], [[0, 4.2], [0, 4.45], [1.8, 4.45], [1.8, 4.2]], 'f', 28).tube(glow, [12, 0, U], [[0, 4.25], [0.9, 4.25]], 'f', 28);
    b.box(M.poly, [19, 0, -12.4], [15, 3.6, 2], { bevel: 0.7, wear: 1.3 }).box(M.metal, [26, 0, -11.4], [1.6, 2.4, 2.6], { bevel: 0.4 }).box(M.metal, [12.6, 0, -12.2], [2, 4.4, 2.6], { bevel: 0.5 });   // carry bar the left hand holds
    b.tube(M.metal, [25.2, 0, U], [[0, 3.5], [0, 4], [1.8, 4], [1.8, 3.5]], 'f', 28);
    for (const s of both) {
      b.box(M.dark, [-3, s * 3.22, -8.6], [15, 0.1, 1.2], flat).box(ac, [-3, s * 3.27, -8.6], [14.4, 0.1, 0.45], flat);
      for (const [f, u] of [[-12.4, -6.4], [-12.4, -10], [6, -10]]) K.screw(b, f, s * 3.25, u);
      for (let i = 0; i < 4; i++) b.box(M.dark, [-9 + i * 1.9, s * 3.22, -6.2], [1, 0.1, 1.4], { ...flat, pitch: 20 });
    }
    b.tube(M.metal, [-17, 0, -7], [[0, 0], [0, 2.4], [0.8, 2.9], [3.6, 2.9], [3.6, 0]], 'f', 18).box(M.poly, [-17.6, 0, -9.6], [6, 3.6, 5], soft).box(M.dark, [-20.8, 0, -8.4], [0.9, 4.4, 8], { bevel: 0.3, wear: 1 });
    K.rail(b, -11, 5, -2.75); K.grip(b, 3.2, 1.0, 4.0);   // no sight: it's fired braced, not aimed (Eliot)
    const spin = K.G();
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2, r = Math.cos(a) * 2.35, u = Math.sin(a) * 2.35; spin.tube(M.metal, [0, r, u], [[0, 0.85], [24, 0.85], [24, 0.55], [21, 0.55]], 'f', 12).tube(M.dark, [23, r, u], [[0, 0.57], [0.02, 0]], 'f', 10); }
    spin.tube(M.metal, [0, 0, 0], [[0, 0], [0, 0.9], [23, 0.9], [23.4, 0.6], [23.4, 0]], 'f', 12);
    for (const f of [4.5, 13, 21]) spin.tube(M.plate, [f, 0, 0], [[0, 0], [0, 3.05], [0.3, 3.3], [1.2, 3.3], [1.5, 3.05], [1.5, 0]], 'f', 24);
    const mag = K.G().tube(M.metal, [-4.4, 0, 0], [[0, 0], [0, 4.2], [0.6, 4.8], [8.2, 4.8], [8.8, 4.2], [8.8, 0]], 'f', 26).tube(M.plate, [-2.6, 0, 0], [[0, 4.8], [0, 5], [1.2, 5], [1.2, 4.8]], 'f', 26).tube(M.plate, [1.4, 0, 0], [[0, 4.8], [0, 5], [1.2, 5], [1.2, 4.8]], 'f', 26).tube(ac, [-0.9, 0, 0], [[0, 4.83], [1.7, 4.83]], 'f', 26);
    mag.box(M.metal, [0, 0, 4.6], [6, 3.4, 2], { bevel: 0.5 });
    return { b, mag, magAt: [2.6, 0, -16.4], tilt: 0, spin, spinAt: [14.6, 0, U], muzzle: [39.5, -7.4], rest: [-0.012, -0.152, -0.19, 12, 0, -10], grab: [-0.045, -0.25, -0.03], glow, hip: [0.012, -0.004, -0.02], adsAt: [0.075, -0.07, -0.27] };
  },
  // Bolt-action: very long fluted barrel with a boxy brake, big scope, thumbhole stock, bolt handle on the right.
  longbow(K, M, ac) {
    const b = K.G(), { both, flat, soft } = K;
    b.box(M.metal, [2, 0, -6.8], [26, 4.2, 4], { bevel: 0.8, wear: 1.5 }).slab(M.poly, [[-13, -8.2], [-12, -10.8], [0, -11.4], [2, -12.4], [9.8, -12.4], [12, -11.2], [26, -10.4], [30, -8.4], [30, -6.2], [16, -6.2], [15, -8.2]], 0, 4.7, { bevel: 1, round: 1.4 });
    b.slab(M.poly, [[-8, -5.2], [-21.6, -5], [-21.6, -12.8], [-18.2, -13.4], [-15, -10.4], [-10.6, -9.2], [-8, -8.4]], 0, 3.8, { bevel: 0.9, round: 1.4 }).box(M.metal, [-13.4, 0, -4.7], [9, 3.2, 1], { bevel: 0.4, wear: 1.35 }).box(M.dark, [-22, 0, -8.6], [1.1, 4, 9], { bevel: 0.3, wear: 1 });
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
    b.tube(M.metal, [-9, 0, -0.4], [[0.5, 1.7], [0, 1.7], [0, 2.1], [4.6, 2.1], [6, 1.5], [15, 1.5], [18.6, 2.5], [25, 2.5], [25, 2.15], [23, 2.15]], 'f', 24).tube(M.dark, [-8.6, 0, -0.4], [[0.02, 0], [0, 1.72]], 'f', 20).tube(M.dark, [14.6, 0, -0.4], [[0, 2.17], [0.02, 0]], 'f', 20).tube(ac, [14.9, 0, -0.4], [[0, 2.2], [0, 1.9], [0.02, 1.9]], 'f', 24);
    b.tube(M.metal, [2, 0, 0.9], [[0, 1.1], [1.6, 1.1], [1.8, 0.9], [1.8, 0]], 'u', 14).tube(M.metal, [2, 0, 0.9], [[0, 1.12], [0.2, 1.2], [0.4, 1.12]], 'u', 14).box(M.metal, [2, 1.9, -0.4], [2, 1.6, 2], { bevel: 0.5 });
    for (const f of [-2.4, 6.6]) b.tube(M.metal, [f, 0, -0.4], [[0, 1.5], [0, 1.85], [1.6, 1.85], [1.6, 1.5]], 'f', 18).box(M.metal, [f + 0.8, 0, -3.2], [1.6, 2.4, 2.8], { bevel: 0.3 });
    K.grip(b, 2.9, 1.1);
    const bolt = K.G().tube(M.metal, [-4, 0, 0], [[0, 0], [0, 0.95], [8, 0.95], [8, 0]], 'f', 12).box(M.metal, [-3, 2.2, -0.6], [0.9, 3.4, 0.9], { bevel: 0.25 }).tube(M.poly, [-3, 4, -1.9], [[0, 0], [0.1, 0.8], [0.9, 1.15], [1.7, 0.8], [1.9, 0]], 'u', 12);
    const mag = K.G().box(M.metal, [0, 0, 0], [7, 2.8, 5.6], { bevel: 0.45, wear: 1.5 }).box(M.poly, [0, 0, -3], [7.5, 3.2, 1.1], { bevel: 0.35 });
    for (const s of both) mag.box(M.dark, [0, s * 1.42, -0.4], [4.4, 0.1, 2.6], flat).box(ac, [0, s * 1.47, -0.4], [3.6, 0.1, 0.5], flat);
    return { b, mag, magAt: [6, 0, -13], tilt: 0, bolt, boltAt: [-3, 0.6, -5.9], muzzle: [63, -5.6], rest: [0, -0.112, -0.215, 18, 0, -25], grab: [-0.01, -0.165, -0.06], hip: [0.006, -0.006, -0.01] };
  },
  // Marksman rifle: slim, long skeleton handguard, straight-line stock, wide low-power scope you look through.
  lancer(K, M, ac) {
    const b = K.G(), { both, flat, soft } = K;
    b.slab(M.metal, [[-13, -6.4], [-13, -9.4], [-11, -10.8], [1, -10.8], [2.4, -12], [9, -12.2], [10, -10], [13, -9], [13, -6.4]], 0, 4.4, { bevel: 0.45, round: 1 }).slab(M.plate, [[-12.6, -6.7], [-12.6, -4.6], [-11, -3.7], [13.4, -3.7], [14.6, -5], [14.6, -6.7]], 0, 4.5, { bevel: 0.9, round: 1 });
    b.box(M.plate, [26, 0, -4.4], [24, 3.4, 1.5], { bevel: 0.5, wear: 1.4 }).box(M.poly, [26, 0, -8.4], [24, 3.8, 1.8], { bevel: 0.6, wear: 1.35 }).box(M.metal, [14.8, 0, -6.4], [1.6, 4.8, 6], { bevel: 0.7 }).box(M.metal, [37.6, 0, -6.4], [1.2, 4.2, 5.4], { bevel: 0.7 });
    for (let i = 0; i < 5; i++) for (const s of both) b.box(M.metal, [18.4 + i * 4.2, s * 1.6, -6.4], [1, 0.5, 3.6], { pitch: 28, bevel: 0.15 });   // open struts, the barrel shows through
    b.tube(M.metal, [14, 0, -6.4], [[0, 1.05], [32, 1.05]]).tube(ac, [20, 0, -6.4], [[0, 1.1], [15, 1.1]], 'f', 12).tube(M.metal, [45, 0, -6.4], [[0, 1.05], [0, 1.4], [0.3, 1.6], [6, 1.6], [6.4, 1.3], [6.4, 0.75], [4, 0.75]]).tube(M.dark, [49.2, 0, -6.4], [[0, 0.77], [0.02, 0]]);
    for (const s of both) {
      b.box(M.dark, [0, s * 2.22, -7], [18, 0.1, 0.9], flat).box(ac, [0, s * 2.27, -7], [17.4, 0.1, 0.38], flat).box(M.dark, [47.6, s * 1.5, -6.4], [2.6, 0.3, 0.6], flat);
      for (const [f, u] of [[-11.4, -9.6], [-2.4, -9.8], [11.4, -9.4]]) K.screw(b, f, s * 2.25, u);
    }
    b.box(M.dark, [5, 2.22, -8.8], [5.4, 0.1, 1.6], flat).box(M.metal, [5, 2.28, -9.1], [5, 0.16, 0.8], { bevel: 0.05 }).box(M.dark, [-9, -2.28, -5], [8.4, 0.12, 0.8], flat);
    b.slab(M.poly, [[-11.6, -4.8], [-19.6, -4.6], [-19.6, -8.8], [-17, -8.6], [-14.6, -7.9], [-11.6, -7.9]], 0, 3.4, { bevel: 0.9, round: 1.2 }).box(M.metal, [-17, 0, -10], [6.6, 1.6, 1.4], { pitch: 24, bevel: 0.35 }).box(M.dark, [-20, 0, -8.2], [0.9, 3.6, 8.4], { bevel: 0.3, wear: 1 });
    K.rail(b, -10, 13, -3.5); K.grip(b, 2.9, 0.5);
    // The scope: a short wide tube, open right through, with a fine cross and a red dot.
    K.focus = 1.5;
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
    b.slab(M.poly, [[-0.9, -7], [-6.4, -7], [-7.9, -14.9], [-3.4, -15.7], [-2.7, -12.8], [-1.9, -10.6]], 0, 3, { bevel: 0.95, round: 1.2 }).box(M.metal, [-5.4, 0, -7], [3.4, 2.6, 1.2], { bevel: 0.35 });
    b.box(M.poly, [8, 0, -8.6], [5.4, 2.6, 2.2], { bevel: 0.6, wear: 1.3 }).tube(M.metal, [10.4, 0, -8.6], [[0, 0.9], [0.9, 1.05], [0.9, 0.8], [0.3, 0]], 'f', 14);
    b.tube(M.metal, [9, 0, -3.7], [[0, 0.95], [4, 0.95], [4, 0.6], [2, 0.6]], 'f', 16).tube(M.dark, [11.4, 0, -3.7], [[0, 0.62], [0.02, 0]], 'f', 12);
    for (const s of both) { b.box(M.dark, [2.4, s * 1.46, -6.3], [10, 0.1, 0.8], flat).box(ac, [2.4, s * 1.51, -6.3], [9.4, 0.1, 0.36], flat); for (let i = 0; i < 4; i++) b.box(M.dark, [-3.4 - i * 0.1, s * 1.52, -9 - i * 1.4], [2.6, 0.08, 0.5], { ...flat, pitch: -12 }); }
    const sl = K.G().slab(M.plate, [[-9, -1.6], [-9, 0.9], [-8.4, 1.6], [7.2, 1.6], [9, 0.5], [9, -1.6]], 0, 3.1, { bevel: 0.6, round: 0.5 }).box(M.dark, [8.98, 0, 0.1], [0.12, 1.95, 1.95], flat);
    for (const s of both) for (let i = 0; i < 5; i++) sl.box(M.dark, [-7.4 + i * 0.9, s * 1.52, 0], [0.4, 0.12, 2.2], { ...flat, pitch: 14 });
    sl.box(M.dark, [2.4, 1.2, 0.9], [4, 0.9, 1], flat);
    sl.box(M.metal, [-7.6, 0.95, 2.6], [1.2, 0.85, 2.2], { bevel: 0.15 }).box(M.metal, [-7.6, -0.95, 2.6], [1.2, 0.85, 2.2], { bevel: 0.15 }).box(M.metal, [-7.6, 0, 1.9], [1.2, 2.5, 0.8], { bevel: 0.15 }).box(M.metal, [7.8, 0, 2.55], [0.9, 0.5, 2], { bevel: 0.1 }).box(ac, [7.3, 0, 3.4], [0.08, 0.3, 0.3], flat);
    for (const s of both) sl.box(ac, [-8.24, s * 0.95, 3.2], [0.06, 0.3, 0.3], flat);
    const mag = K.G().box(M.metal, [0, 0, 0], [2.7, 1.7, 8], { bevel: 0.35 }).box(M.poly, [0, 0, -4.2], [4.2, 2.8, 1], { bevel: 0.35 }).box(ac, [0, -0.9, -0.6], [0.6, 0.1, 5.2], flat);
    return { b, mag, well: 0.085, front: true, trig: [-0.4, -8.6], magAt: [-4.1, 0, -11.6], tilt: -12, slide: sl, slideAt: [2, 0, -3.6], muzzle: [13.4, -3.7], rest: [0.012, -0.1, -0.06, 24, 0, -25], grab: [-0.012, -0.17, 0.05], handle: [-0.03, -0.012, 0.03], rh: [0.004, -0.099, 0.04], adsZ: -0.36, hip: [0, 0.012, -0.06] };
  },
  // Hand cannon: slab-sided split barrel with charging coils between the rails and a fat energy cell in front of the grip.
  judge(K, M, ac) {
    const b = K.G(), { both, flat } = K, glow = ac.clone();
    b.slab(M.metal, [[-8, -4.4], [-6.6, -2.4], [6.2, -2.3], [6.2, -7.7], [-5.4, -7.7], [-8, -6.4]], 0, 4, { bevel: 0.7, round: 1 }).slab(M.plate, [[2, -3.6], [2, -1.75], [19.6, -1.75], [22, -3], [22, -3.6]], 0, 3.4, { bevel: 0.6, round: 0.5 }).box(M.metal, [12, 0, -7.4], [19, 3, 1.8], { bevel: 0.6 }).box(M.metal, [22, 0, -4.8], [2.6, 4.2, 6.2], { bevel: 0.8, wear: 1.6 }).box(M.metal, [6.6, 0, -5], [1.6, 4.2, 6], { bevel: 0.6 });
    b.tube(M.metal, [6, 0, -4.9], [[0, 1.1], [17.6, 1.1], [17.6, 1.5], [18.6, 1.5], [18.6, 0.95], [15, 0.95]], 'f', 18).tube(M.dark, [22, 0, -4.9], [[0, 0.97], [0.02, 0]], 'f', 14);
    for (let i = 0; i < 5; i++) b.tube(glow, [8.6 + i * 2.5, 0, -4.9], [[0, 1.1], [0, 1.6], [1.1, 1.6], [1.1, 1.1]], 'f', 18);   // charging coils
    b.slab(M.poly, [[-1.6, -7.3], [-7, -7.3], [-9.2, -15.2], [-4.4, -16.4], [-3.5, -13], [-2.6, -10.8]], 0, 3.2, { bevel: 1, round: 1.3 }).box(M.metal, [-6.6, 0, -7.4], [4, 2.8, 1.6], { bevel: 0.4 }).box(M.metal, [-8.4, 0, -4.2], [2, 1.2, 2.6], { pitch: -28, bevel: 0.3 });
    b.box(M.metal, [-0.4, 0, -11], [5, 1.1, 0.35], { bevel: 0.12 }).box(M.metal, [2, 0, -9.6], [0.4, 1.1, 3], { bevel: 0.12 }).box(M.metal, [-0.6, 0, -9.2], [0.45, 0.6, 1.9], { pitch: 12, bevel: 0.15 });
    for (const s of both) {
      b.box(M.dark, [-1, s * 2.02, -4.6], [9, 0.1, 1], flat).box(ac, [-1, s * 2.07, -4.6], [8.4, 0.1, 0.42], flat); for (const [f, u] of [[-6.4, -6.2], [4, -6.6]]) K.screw(b, f, s * 2.05, u);
      for (let i = 0; i < 4; i++) b.box(M.dark, [13 + i * 2.2, s * 1.72, -2.6], [1.2, 0.1, 0.7], flat);
      b.box(M.metal, [-6.6, s * 1, -1], [1.3, 0.9, 2], { bevel: 0.15 }).box(ac, [-7.27, s * 1, -0.4], [0.06, 0.32, 0.32], flat);
    }
    b.box(M.metal, [-6.6, 0, -1.9], [1.3, 2.8, 0.8], { bevel: 0.15 }).box(M.metal, [20.6, 0, -1], [1.6, 0.6, 2], { bevel: 0.15 }).box(ac, [19.76, 0, -0.25], [0.06, 0.36, 0.36], flat);
    const mag = K.G().tube(M.metal, [-2.6, 0, 0], [[0, 0], [0, 1.5], [0.5, 1.9], [5.6, 1.9], [6.1, 1.5], [6.1, 0]], 'f', 20).tube(glow, [-1.6, 0, 0], [[0, 1.93], [3.2, 1.93]], 'f', 20);
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; mag.box(M.metal, [0, Math.cos(a) * 1.95, Math.sin(a) * 1.95], [4.6, 0.6, 0.6], { bevel: 0.15 }); }
    return { b, mag, magAt: [6.8, 0, -10.2], tilt: 0, front: true, trig: [-0.6, -9.2], muzzle: [25, -4.9], rest: [-0.004, -0.1, -0.122, 24, 0, -25], grab: [-0.012, -0.13, -0.068], armLow: V3(-0.44, -0.38, -0.06), rh: [0.004, -0.103, 0.045], adsZ: -0.38, hip: [0, 0.008, -0.05], glow };
  },
};
// Sights, all on the aim line. Holo: an open box with a red dot; reflex: the same idea in a round housing; iron: posts.
function holoSight(b, K, M, f, w) {
  K.focus = f + 2;
  b.box(M.metal, [f, 0, -2.15], [7.4, w - 1.4, 1.1], { bevel: 0.3 }).box(M.metal, [f, 0, 2.08], [5.6, w, 0.55], { bevel: 0.25 });
  for (const s of K.both) b.box(M.metal, [f, s * (w / 2 - 0.24), -0.1], [5.2, 0.5, 4.4], { bevel: 0.2 });
  b.box(M.poly, [f - 0.4, -w / 2 - 0.35, -1], [1.7, 0.8, 1.5], { bevel: 0.35, wear: 1.3 }).box(K.dot, [f + 2, 0, 0], [0.18, 0.18, 0.18], K.flat);
}
function reflexSight(b, K, M, f, r, len) {
  K.focus = f + len / 2 - 0.4;
  b.tube(M.metal, [f - len / 2, 0, 0], [[0, r - 0.4], [0, r - 0.1], [0.3, r + 0.1], [len - 0.3, r + 0.1], [len, r - 0.1], [len, r - 0.4]], 'f', 28).tube(M.dark, [f - len / 2, 0, 0], [[len, r - 0.39], [0, r - 0.39]], 'f', 28);
  b.box(M.metal, [f, 0, -r - 0.2], [len * 0.8, 2.6, 1], { bevel: 0.3 }).tube(M.metal, [f, 0, r - 0.1], [[0, 0.8], [0.7, 0.8], [0.8, 0.6], [0.8, 0]], 'u', 12).box(K.dot, [f + len / 2 - 0.4, 0, 0], [0.18, 0.18, 0.18], K.flat);
}
function ironSight(b, K, M, ac, rear, front, base) {
  K.focus = front;
  for (const s of K.both) b.box(M.metal, [rear, s * 1.25, -0.9], [1.2, 0.8, 2.2], { bevel: 0.18 }).box(ac, [rear - 0.62, s * 1.25, -0.2], [0.06, 0.3, 0.3], K.flat);
  b.box(M.metal, [rear, 0, base + 0.3], [2, 3.3, 0.8], { bevel: 0.2 }).box(M.metal, [front, 0, base / 2 - 0.15], [1.1, 0.6, -base - 0.1], { bevel: 0.15 }).box(ac, [front - 0.57, 0, -0.35], [0.06, 0.36, 0.36], K.flat);
}
function boltHandle(K, M, ac) { return K.G().box(M.metal, [0, 0, 0], [2.4, 0.8, 1], { bevel: 0.2 }).box(M.metal, [-0.4, -1, 0], [1.3, 1.6, 1.1], { bevel: 0.3 }).box(ac, [-0.4, -1.82, 0], [0.7, 0.1, 0.4], K.flat); }

const REST_L = [-0.012, -0.083, -0.2, 20, 0, -15], GRAB_L = [-0.01, -0.17, -0.05], HANDLE_L = [-0.05, -0.05, 0.07], REST_R = [0.004, -0.122, 0.045];
// The first-person model of a gun, built the first time it's needed. The VX-9 and ARC-12 come from 04g_guns.js.
function gunVM(id) {
  if (id === 'fists') return fistsVM();   // no gun at all (05w_fists.js)
  let g = VM.guns[id];
  if (g && g.ready) return g;
  const at = ([f, r, u]) => V3(r / 100, u / 100, -f / 100), part = (b, p) => { const o = b.into(new THREE.Group()); if (p) o.position.copy(at(p)); return o; };
  if (!g) {
    VM.kit.focus = null; const D = GUN_BUILD[id](VM.kit, GUN_MAT, VM.kit.neon(WEAPONS[id].tracer));
    g = VM.guns[id] = { group: part(D.b), muzzle: V3(0, D.muzzle[1] / 100, -D.muzzle[0] / 100), rest: D.rest, grab: D.grab, armLow: D.armLow, rh: D.rh, adsZ: D.adsZ, adsAt: D.adsAt, hip: D.hip, glow: D.glow, pulse: D.pulse, well: D.well, front: D.front, trig: D.trig || VM.kit.trig };   // trig: middle of the trigger [forward, up] in cm (set by the shared `grip`)
    for (const k of ['mag', 'charge', 'fore', 'lid', 'spin', 'slide', 'bolt', 'core', 'gauge']) if (D[k]) { g[k] = part(D[k], D[k + 'At']); g.group.add(g[k]); }
    g.focus = D.dual ? null : V3(0, 0, -(VM.kit.focus ?? D.muzzle[0]) / 100);   // what your eye is on while aiming
    if (D.fins) g.fins = D.fins.map((F, i) => { const [f, r, u] = D.finAt, o = part(F, [f, i ? -r : r, u]); g.group.add(o); return o; });
    if (D.hot) { g.hot = D.hot; heatLook(g, 0); }
    if (D.dual) twinGun(g, D);
    if (g.mag) g.mag.rotation.x = D2R0(D.tilt || 0);
    g.group.name = id; HAND_FIT(g, id, D);
    g.handle = D.handle || (D.chargeAt ? [D.chargeAt[1] / 100 - 0.024, D.chargeAt[2] / 100, -D.chargeAt[0] / 100] : null);
    }
  if (g.glow) g.glowBase = g.glow.color.clone();
  g.rest = g.rest || REST_L; g.grab = g.grab || GRAB_L; g.rh = g.rh || REST_R; g.handle = g.handle || HANDLE_L;
  g.rest0 = g.rest; g.rh0 = g.rh; g.grab0 = g.grab; g.handle0 = g.handle; g.grabRot = [-10, 0, -20];
  g.elbow = VM.lElbow.clone(); g.elbow.z = Math.max(g.elbow.z, g.rest[2] + 0.31);   // on short guns the hand is nearer to you and the elbow goes back with it: the same arm on every gun (Eliot, 2026-12-28)
  holdGun(g, id);
  if (g.pair) { g.group.visible = false; VM.root.add(g.group); g.ready = true; return g; }
  if (g.mag) { g.magRest = { p: g.mag.position.clone(), r: g.mag.rotation.x }; g.drop = g.mag.clone(); g.drop.visible = false; VM.root.add(g.drop); }
  for (const k of ['charge', 'fore', 'slide', 'bolt']) if (g[k]) g[k + 'Z'] = g[k].position.z;
  g.group.visible = false; VM.root.add(g.group); g.ready = true;
  return g;
}
// Where the hands go on this gun and their shapes there: r / l on the gun, m round the magazine, h on the handle (or slide), s with a shell.
function holdGun(g, id) {
  const K = GRIPS[id] || {}, by = (v, d) => (d ? v.map((x, i) => x + (d[i] || 0)) : v), plain = h => HAND_PARTS.find(p => p.hold === h).bones.pose, of = (k, d) => (K[k] ? flatPose(K[k]) : d);
  g.rest = by(g.rest0, K.l?.at); if (K.l?.turn) g.rest = [...g.rest.slice(0, 3), ...K.l.turn]; g.rh = by(g.rh0, K.r?.at);
  g.grab = by(g.grab0, K.m?.at); if (K.m?.turn) g.grabRot = K.m.turn; g.handle = by(g.handle0, K.h?.at); if (K.h?.turn) g.handleRot = K.h.turn;
  g.hold = { r: of('r', plain('r')), l: of('l', plain('l')), m: of('m', plain('l')), h: of('h', HAND_HOOK), s: GRIPS.shell ? flatPose(GRIPS.shell) : HAND_HOOK };
}
// Hot metal: dull, then red, orange, nearly white. h: 0 cold .. 1 locked.
const HEAT_STOPS = [[0, 0.045, 0.022, 0.02], [0.25, 0.26, 0.026, 0.012], [0.55, 0.85, 0.1, 0.012], [0.8, 1.15, 0.27, 0.025], [1, 1.5, 0.6, 0.12]];
function heatColor(h, out) { let i = 1; while (i < HEAT_STOPS.length - 1 && h > HEAT_STOPS[i][0]) i++; const a = HEAT_STOPS[i - 1], b = HEAT_STOPS[i], t = clamp((h - a[0]) / (b[0] - a[0]), 0, 1); return out.setRGB(lerp(a[1], b[1], t), lerp(a[2], b[2], t), lerp(a[3], b[3], t)); }
function heatLook(g, h, flick = 0) { heatColor(clamp(h + flick, 0, 1), g.hot.color); if (g.gauge) g.gauge.scale.x = Math.max(0.02, h); }
// Two of the same gun, the left one mirrored. pair: [right, left], each with its own moving parts, muzzle and falling magazine.
function twinGun(g, D) {
  const all = [...g.group.children]; g.muzzles = [];
  g.pair = [0, 1].map(i => {
    const o = new THREE.Group(), copy = new Map(); for (const c of all) { const n = i ? c.clone() : c; copy.set(c, n); o.add(n); }
    const q = { o, mag: copy.get(g.mag), slide: copy.get(g.slide), kick: 0, shotT: -9 }; if (i) o.scale.x = -1; g.group.add(o);
    q.magP = q.mag.position.clone(); q.magR = q.mag.rotation.x; q.slideZ = q.slide.position.z; q.drop = q.mag.clone(); q.drop.visible = false; q.v = V3(); const h = new THREE.Group(); h.add(q.drop); h.scale.x = o.scale.x; VM.root.add(h); return q;
  });
  g.mag = g.slide = null;
}
function D2R0(d) { return THREE.MathUtils.degToRad(d); }
// Put a gun in the first-person hands.
function showGun(id) {
  const g = gunVM(id); if (VM.gun === g) return g;
  for (const k in VM.guns) { const o = VM.guns[k]; if (o.ready) { o.group.visible = o === g; if (o.drop) o.drop.visible = false; if (o.pair) for (const q of o.pair) q.drop.visible = false; } }
  VM.gun = g; poseHand('r', g.hold.r); poseHand('l', g.hold.l); VM.shellTip.color.copy(WEAPONS[id].tracer).multiplyScalar(GUN_GLOW); return g;
}

// =====================================================================  the guns in other people's hands
// The same guns with fewer edges and no small parts (GunBuilder's lod), in one mesh: one shape per gun, shared by everyone who
// carries it. It lies as in your own hands: aim line at 0, muzzle ahead (-z). fore: where the left hand holds it; grip: how much lower and further back than usual its grip is (m).
const WORLD_GUNS = {}, WORLD_GUN_MAT = giLit(used(new THREE.MeshStandardMaterial({ map: GUN_MAT.metal.map, normalMap: GUN_MAT.metal.normalMap, roughnessMap: GUN_MAT.metal.roughnessMap, metalness: 0.55, roughness: 0.9, envMapIntensity: 1, vertexColors: true }), { lamp: 2.6 }), { off: 0.1 });
function worldGun(id) {
  if (WORLD_GUNS[id]) return WORLD_GUNS[id];
  if (id === 'fists') { const g = new THREE.BufferGeometry(); for (const [k, a] of Object.entries(worldGun('rifle').geo[0].attributes)) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(a.itemSize * 3), a.itemSize)); g.setIndex([0, 1, 2]); return (WORLD_GUNS.fists = { fists: true, dual: false, geo: [g, WORLD_GUN_MAT], muzzle: V3(0, 0, -0.3), pistol: true, grip: null, fore: null }); }   // empty hands
  const K = { ...VM.kit, G: () => new GunBuilder(1) }, D = GUN_BUILD[id](K, GUN_MAT, K.neon(WEAPONS[id].tracer, 1)), parts = [D.b.merged()], pistol = WEAPONS[id].slot === 'pistol';
  for (const k of ['mag', 'charge', 'fore', 'lid', 'spin', 'slide', 'bolt']) if (D[k]) { const [f, r, u] = D[k + 'At'], g = D[k].merged(); if (k === 'mag') g.rotateX(D2R0(D.tilt || 0)); parts.push(g.translate(r / 100, u / 100, -f / 100)); }
  if (D.fins) D.fins.forEach((F, i) => { const [f, r, u] = D.finAt; parts.push(F.merged().translate((i ? -r : r) / 100, u / 100, -f / 100)); });
  const geo = new THREE.BufferGeometry(), I = []; let base = 0; for (const g of parts) { for (const i of g.index.array) I.push(i + base); base += g.attributes.position.count; } geo.setIndex(I);
  for (const k in parts[0].attributes) { const w = parts[0].attributes[k].itemSize, all = new Float32Array(base * w); let at = 0; for (const g of parts) { all.set(g.attributes[k].array, at); at += g.attributes[k].array.length; } geo.setAttribute(k, new THREE.BufferAttribute(all, w)); }
  const rest = D.rest || REST_L; return (WORLD_GUNS[id] = { core: D.core?.merged(), dual: !!D.dual, geo: [geo, WORLD_GUN_MAT], muzzle: V3(0, D.muzzle[1] / 100, -D.muzzle[0] / 100), pistol, grip: pistol || D.dual ? null : [(-11.2 - VM.kit.trig[1]) / 100, (-0.9 - VM.kit.trig[0]) / 100], fore: pistol ? null : [0, rest[1] - 0.012, Math.max(rest[2], -0.2)] });
}
