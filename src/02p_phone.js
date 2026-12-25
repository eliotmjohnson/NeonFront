// =====================================================================  phones: the same picture for less work
// A phone that works too hard gets hot and halves its speed within a minute (measured on Eliot's, 2026-12-23), so on phones and tablets
// nothing is drawn or prepared that can't be seen. Only the twins below also run on a desktop.
function twinMaterials() {   // after a map is built, on every device
  // A material used by both single and instanced meshes makes three.js set it up again at every switch, all frame long.
  // The instanced ones get a twin: the same material (every value is read from the original, live), filed separately.
  const single = new Set(), twins = new Map();
  scene.traverse(o => { if (o.isMesh && !o.isInstancedMesh) for (const m of [].concat(o.material)) single.add(m); });
  world.mapRoot.traverse(o => {
    if (!o.isInstancedMesh || Array.isArray(o.material) || !single.has(o.material) || o.material === MAT.glass) return;   // (Dreadnought changes its glass afterwards, and looks for the original)
    const m = o.material; let t = twins.get(m);
    if (!t) { t = Object.create(m, { id: { value: m.id + 0.5 }, version: { get: () => m.version, set: v => { m.version = v; } } }); twins.set(m, t); }
    o.material = t;
  });
}
function tunePhone() {   // after a map is built
  // Detailed props that come in many copies: only the ones in view are drawn (see cullProps).
  world.props = []; world.mapRoot.updateMatrixWorld(true);
  world.mapRoot.traverse(o => {
    if (!o.isInstancedMesh || o.castShadow || o.instanceColor || !o.frustumCulled || o.count < 4 || !o.material.isMeshStandardMaterial) return;
    const g = o.geometry, tris = (g.index ? g.index.count : g.attributes.position.count) / 3; if (tris < 100 || tris * o.count < 3000) return;
    if (!g.boundingSphere) g.computeBoundingSphere(); o.computeBoundingSphere();   // the whole group's, while every copy is still in it
    const all = o.instanceMatrix.array.slice(), n = o.count, balls = [], m = new THREE.Matrix4();
    for (let i = 0; i < n; i++) balls.push(g.boundingSphere.clone().applyMatrix4(m.fromArray(all, i * 16).premultiply(o.matrixWorld)));
    world.props.push({ o, all, n, balls, seen: new Uint8Array(n).fill(1) });
  });
}
// Before the picture is drawn. all: put every copy back (for pictures taken from somewhere else).
function cullProps(all = false) {
  if (!world.props) return;
  const F = world.propView ||= { f: new THREE.Frustum(), m: new THREE.Matrix4() };
  if (!all) { camera.updateMatrixWorld(); F.f.setFromProjectionMatrix(F.m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)); }
  for (const p of world.props) {
    let changed = false; for (let i = 0; i < p.n; i++) { const v = all || F.f.intersectsSphere(p.balls[i]) ? 1 : 0; if (v !== p.seen[i]) { p.seen[i] = v; changed = true; } }
    if (!changed) continue;
    const a = p.o.instanceMatrix.array; let k = 0; for (let i = 0; i < p.n; i++) if (p.seen[i]) { for (let j = 0; j < 16; j++) a[k * 16 + j] = p.all[i * 16 + j]; k++; }
    p.o.count = k; p.o.instanceMatrix.needsUpdate = true;
  }
}
// Shadows are redrawn every other picture: only moving soldiers change them, and 30 times a second is plenty for that.
function phoneShadows() { world.shadowTurn = !world.shadowTurn; renderer.shadowMap.autoUpdate = false; if (world.shadowTurn) renderer.shadowMap.needsUpdate = true; }
