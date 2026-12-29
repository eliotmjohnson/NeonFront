// =====================================================================  Demolition: the machines and the charge
function buildSite(i, at, turn) { const grp = new THREE.Group(); grp.position.copy(at); const m = new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.15, 1.25), giLit(new THREE.MeshStandardMaterial({ color: 0x667788, roughness: 0.5, metalness: 0.7 }))); m.position.y = 0.575; grp.add(m); grp.visible = false; scene.add(grp); return { grp }; }
function siteState(s) {}
function siteLook(s, T) {}
