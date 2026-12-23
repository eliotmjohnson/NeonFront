// Trims the soldier, moves the UAL clips onto its skeleton, writes out/soldier.glb (2 detail levels) and out/clips.json/.bin
import { NodeIO } from '@gltf-transform/core'; import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { weld, simplify, dedup, prune, unpartition } from '@gltf-transform/functions'; import { MeshoptSimplifier } from 'meshoptimizer';
import * as T from 'three'; import fs from 'fs';
const S = process.argv[2]; fs.mkdirSync('out/tex', { recursive: true }); await MeshoptSimplifier.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const load = p => io.read(p);
// ---- skeleton helper: world matrices for a pose
function skel(doc) {
  const nodes = [], par = new Map(); const walk = (n, p) => { nodes.push(n); par.set(n, p); n.listChildren().forEach(c => walk(c, n)); };
  doc.getRoot().listScenes()[0].listChildren().forEach(n => walk(n, null));
  const by = new Map(nodes.map(n => [n.getName(), n]));
  const world = pose => { const W = new Map(); for (const n of nodes) { const o = pose?.get(n) || {}, m = new T.Matrix4().compose(new T.Vector3(...(o.translation || n.getTranslation())), new T.Quaternion(...(o.rotation || n.getRotation())), new T.Vector3(...(o.scale || n.getScale()))); if (par.get(n)) m.premultiply(W.get(par.get(n))); W.set(n, m); } return W; };
  return { nodes, par, by, world };
}
const pos = m => new T.Vector3().setFromMatrixPosition(m), rot = m => { const p = new T.Vector3(), q = new T.Quaternion(), s = new T.Vector3(); m.decompose(p, q, s); return q; };
const sd = await load(S + '/dl/soldier/sci-fi-soldier-rigged.glb'), ud = await load(S + '/dl/ual/ual.glb'), A = skel(ud), B = skel(sd);
// bind poses from the skins (inverse bind matrices), not from whatever the nodes hold
const bind = (doc, K) => { const sk = doc.getRoot().listSkins()[0], ib = sk.getInverseBindMatrices(), W = new Map(); sk.listJoints().forEach((j, i) => W.set(j, new T.Matrix4().fromArray(ib.getElement(i, [])).invert())); return W; };
const WA = bind(ud, A), WB = bind(sd, B);
const MAP = [['Hips', 'pelvis', 'Spine02', 'spine_01'], ['Spine02', 'spine_01', 'Spine01', 'spine_02'], ['Spine01', 'spine_02', 'Spine', 'spine_03'], ['Spine', 'spine_03', 'neck', 'neck_01'], ['neck', 'neck_01', 'Head', 'Head'], ['Head', 'Head'],
  ...['Left', 'Right'].flatMap(s => { const k = s[0].toLowerCase(); return [[s + 'Shoulder', 'clavicle_' + k, s + 'Arm', 'upperarm_' + k], [s + 'Arm', 'upperarm_' + k, s + 'ForeArm', 'lowerarm_' + k], [s + 'ForeArm', 'lowerarm_' + k, s + 'Hand', 'hand_' + k], [s + 'Hand', 'hand_' + k], [s + 'UpLeg', 'thigh_' + k, s + 'Leg', 'calf_' + k], [s + 'Leg', 'calf_' + k, s + 'Foot', 'foot_' + k], [s + 'Foot', 'foot_' + k, s + 'ToeBase', 'ball_' + k], [s + 'ToeBase', 'ball_' + k]]; })];
for (const m of MAP) for (const [K, W, n] of [[B, WB, m[0]], [A, WA, m[1]]]) if (!W.get(K.by.get(n))) throw 'no bone ' + n;
const pa = n => pos(WA.get(A.by.get(n))), pb = n => pos(WB.get(B.by.get(n)));
console.log('source hips', pa('pelvis').toArray().map(v => +v.toFixed(3)), 'head', pa('Head').y.toFixed(3), 'foot L', pa('foot_l').toArray().map(v => +v.toFixed(3)), '| target hips', pb('Hips').toArray().map(v => +v.toFixed(3)), 'head', pb('Head').y.toFixed(3), 'foot L', pb('LeftFoot').toArray().map(v => +v.toFixed(3)));
const fix = new Map(); for (const [t, s, tc, sc] of MAP) { const q = new T.Quaternion(); if (tc && !/Hips|Spine|neck/.test(t)) q.setFromUnitVectors(pb(tc).sub(pb(t)).normalize(), pa(sc).sub(pa(s)).normalize()); fix.set(t, q); }
for (const s of ['Left', 'Right']) { fix.set(s + 'Hand', fix.get(s + 'ForeArm').clone()); fix.set(s + 'ToeBase', fix.get(s + 'Foot').clone()); }
const joints = sd.getRoot().listSkins()[0].listJoints().filter(j => MAP.some(m => m[0] === j.getName()));
const kH = (pb('Hips').y - pb('LeftFoot').y) / (pa('pelvis').y - pa('foot_l').y);
const CL = { idle: 'Idle_Loop', aim: 'Pistol_Idle_Loop', walk: 'Walk_Loop', jog: 'Jog_Fwd_Loop', sprint: 'Sprint_Loop', cidle: 'Crouch_Idle_Loop', cwalk: 'Crouch_Fwd_Loop', jumpA: 'Jump_Start', jump: 'Jump_Loop', land: 'Jump_Land', death: 'Death01', hit: 'Hit_Chest', hitHead: 'Hit_Head', deathM: 'Death01' };
const FPS = 30, out = [], meta = { bones: joints.map(j => j.getName()), parent: joints.map(j => joints.indexOf(B.par.get(j))), rest: joints.map(j => { const p = WB.get(B.par.get(j)); const m = p ? p.clone().invert().multiply(WB.get(j)) : WB.get(j); return pos(m).multiplyScalar(p ? .01 : 1).toArray(); }), fps: FPS, clips: {} };
const srcBind = new Map([...WA].map(([n, m]) => [n, rot(m)])), tgtBind = new Map([...WB].map(([n, m]) => [n.getName(), rot(m)]));
for (const [name, cn] of Object.entries(CL)) {
  const an = ud.getRoot().listAnimations().find(a => a.getName() === cn), tracks = an.listChannels().map(c => { const s = c.getSampler(); return { n: c.getTargetNode(), p: c.getTargetPath(), t: s.getInput().getArray(), o: s.getOutput(), step: s.getInterpolation() === 'STEP' }; });
  const dur = Math.max(...tracks.map(k => k.t[k.t.length - 1])), N = Math.round(dur * FPS) + 1, at = out.length;
  for (let f = 0; f < N; f++) {
    const t = Math.min(dur, f / FPS), pose = new Map();
    for (const k of tracks) { let i = 0; while (i < k.t.length - 2 && k.t[i + 1] <= t) i++; const a = k.o.getElement(i, []), b = k.t.length > 1 ? k.o.getElement(i + 1, []) : a, u = k.t.length > 1 ? Math.max(0, Math.min(1, (t - k.t[i]) / (k.t[i + 1] - k.t[i]))) : 0; const v = k.p === 'rotation' ? new T.Quaternion(...a).slerp(new T.Quaternion(...b), u).toArray() : a.map((x, j) => x + (b[j] - x) * u); if (!pose.has(k.n)) pose.set(k.n, {}); pose.get(k.n)[k.p] = v; }
    const W = A.world(pose), RW = new Map(), mir = name.endsWith('M'), sw = n => mir ? n.replace(/_(l|r)$/, (_, k) => k === 'l' ? '_r' : '_l') : n;
    for (const [tn, sn] of MAP) { const n = A.by.get(sw(sn)), dq = rot(W.get(n)).multiply(srcBind.get(n).clone().invert()); if (mir) dq.set(dq.x, -dq.y, -dq.z, dq.w); RW.set(tn, dq.multiply(fix.get(tn)).multiply(tgtBind.get(tn))); }
    const h = pos(W.get(A.by.get('pelvis'))).sub(pos(W.get(A.by.get('root')))), hb = pa('pelvis'); out.push((h.x - hb.x) * kH * (mir ? -1 : 1), (h.y - hb.y) * kH, (h.z - hb.z) * kH);
    for (const j of joints) { const p = B.par.get(j), q = RW.get(j.getName()).clone(); if (p && RW.has(p.getName())) q.premultiply(RW.get(p.getName()).clone().invert()); out.push(q.x, q.y, q.z, q.w); }
  }
  meta.clips[name] = { at, n: N, dur };
  { const st = 3 + joints.length * 4, info = []; for (const f of [0, N >> 1, N - 1]) { const o = at + f * st, wq = [], wp = []; joints.forEach((j, i) => { const pi = meta.parent[i], q = new T.Quaternion(...out.slice(o + 3 + i * 4, o + 7 + i * 4)), r = new T.Vector3(...meta.rest[i]); if (pi < 0) { wq[i] = q; wp[i] = r.add(new T.Vector3(...out.slice(o, o + 3))); } else { wq[i] = wq[pi].clone().multiply(q); wp[i] = r.applyQuaternion(wq[pi]).add(wp[pi]); } }); const ix = n => meta.bones.indexOf(n), hb2 = tgtBind.get('Head').clone().invert(), hc = new T.Vector3(0, .1, .015).applyQuaternion(wq[ix('Head')].clone().multiply(hb2)).add(wp[ix('Head')]); info.push('head ' + hc.toArray().map(v => v.toFixed(2)) + ' hip ' + wp[0].y.toFixed(2) + ' feet ' + wp[ix('LeftFoot')].y.toFixed(2) + '/' + wp[ix('RightFoot')].y.toFixed(2)); } console.log(name.padEnd(8), info.join('  |  ')); }
}
// bind frames of arms, hands and head, for the arm maths in the game (finger direction, palm, elbow side)
meta.bind = Object.fromEntries(joints.map(j => [j.getName(), rot(WB.get(j)).toArray().map(v => +v.toFixed(5))]));
meta.bindPos = Object.fromEntries(joints.map(j => [j.getName(), pos(WB.get(j)).toArray().map(v => +v.toFixed(5))]));
fs.writeFileSync('out/clips.json', JSON.stringify(meta)); const max = Math.max(...out.map(Math.abs)); console.log('max value', max.toFixed(3)); fs.writeFileSync('out/clips.bin', Buffer.from(Int16Array.from(out, v => Math.round(Math.max(-1, Math.min(1, v / 2)) * 32767)).buffer));
console.log('clips', Object.entries(meta.clips).map(([k, c]) => k + ':' + c.n).join(' '), out.length * 2, 'bytes');
