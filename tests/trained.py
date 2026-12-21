# End-to-end test of Trained bots (neural brain + habits).
# 1) Recorder: a scripted "you" with known habits plays real situations against a bot, over 3 matches:
#      enemy close (<15 m): crouch, hip fire, advance  ·  mid (15-25 m): stand, aim down sights, strafe right
#      far (>25 m): prone, aim down sights, hold still  ·  no enemy in view: stand and sprint forward.
#    Checks the recorder labels those frames correctly, and that the export file holds them.
# 2) Trainer: ml/train.py (PyTorch) learns from the export and must beat "always guess the commonest action" on a
#    held-out match. The JS inference must give the same probabilities as PyTorch (parity).
# 3) Trained bots with that model: their stance / ADS / movement / sprint picks must follow the habits; other tiers
#    must be untouched; no model -> Trained bots still work (habits + standard brain).
# 4) Full matches (TDM, Hardpoint, Veteran) run with no page errors, record the match, and the model survives a reload.
# Also saves tests/nn_test_model.json, which the wall-hack test loads for its Trained runs.
import asyncio, re, subprocess, time, glob, json, os, sys, shutil
import base64, array
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))   # project folder
from _harness import PAGE, PORT, serve, ready
src = open(f'{ROOT}/src/shell.html').read()
js = '\n'.join(open(f).read() for f in sorted(glob.glob(f'{ROOT}/src/0*.js')))
hook = r'''
// Fixed random numbers (a seeded generator), so every run of this test records, trains and decides the same way.
{ let s = 20261220; Math.random = () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const stepAll = (n, dt = 1/30, each) => { for (let i = 0; i < n; i++) { gameTime += dt; game.updatePhase(dt); if (game.phase !== 'intro') for (const e of ENTITIES) if (!e.inactive && (!e.dead || e === player) && (game.live || e === player)) e.update(dt); updateExplosives(dt); game.update(dt); hpVisuals(gameTime); recordTick(dt); if (each) each(i); input.pressed.clear(); } };
window.__clear = async () => { resetTrained(); await nnDbClear(); return 1; };
window.__rec = () => {
  settings.learn = true;
  $('play').click();
  stepAll(Math.ceil((INTRO_LEN + COUNT_LEN + 1) * 30));
  const foe = ENTITIES.find(e => e.team !== player.team && !e.inactive);
  for (const e of ENTITIES) if (e !== player) { e.update = function () {}; }   // freeze everyone but the script
  const open = []; for (let y = 2; y < MAP.h - 2; y++) for (let x = 2; x < MAP.w - 2; x++) if (MAP.walkable(x, y)) open.push(MAP.toWorld(x, y));
  function pairAt(d) {
    for (let k = 0; k < 4000; k++) {
      const a = open[randInt(0, open.length - 1)], ang = Math.random() * Math.PI * 2, b = V3(a.x + Math.cos(ang) * d, 0, a.z + Math.sin(ang) * d);
      if (!MAP.walkable(...MAP.cellOf(b))) continue;
      if (lineClear(V3(a.x, 1.6, a.z), V3(b.x, 1.5, b.z)) && lineClear(V3(a.x, 0.45, a.z), V3(b.x, 0.5, b.z))) return [a, b];
    }
    return null;
  }
  const aimAt = e => { const d = V3(e.pos.x - player.pos.x, e.pos.y + 1.4 - (player.pos.y + player.eye), e.pos.z - player.pos.z); player.yaw = Math.atan2(-d.x, -d.z); player.pitch = Math.atan2(d.y, Math.hypot(d.x, d.z)); };
  const place = (e, p) => { e.pos.set(p.x, 0, p.z); e.vel.set(0, 0, 0); e.dead = false; e.health = 100; };
  const step = () => { const n = V3().copy(player.pos).addScaledVector(player.vel, 0.1); if (MAP.walkable(...MAP.cellOf(n))) player.pos.copy(n); player.onGround = true; gameTime += 0.1; recordTick(0.1); };
  const want = { close: 0, mid: 0, far: 0, lost: 0 }, got = { close: 0, mid: 0, far: 0, lost: 0 };
  for (let match = 0; match < 4; match++) {
    for (let r = 0; r < 80; r++) {
      const d = [7, 10, 13, 18, 21, 24, 28, 32, 36][r % 9], pr = pairAt(d); if (!pr) continue;
      place(player, pr[0]); place(foe, pr[1]); player.health = 100; NREC.lastT = -9;   // each round starts a new "life"
      const kind = d < 15 ? 'close' : d <= 25 ? 'mid' : 'far';
      // Each round starts from what you were doing before (standing, hip, jogging) and you react after ~0.3 s, so the
      // recordings show the change being caused by what's in view, as real play does.
      player.setStance('stand'); player.sprint = false; player.ads = 0;
      for (let i = 0; i < 20; i++) {
        aimAt(foe);
        if (i < 3) { player.vel.copy(dirFrom(player.yaw, 0)).multiplyScalar(4); step(); continue; }
        if (i === 3) player.setStance(kind === 'close' ? 'crouch' : kind === 'far' ? 'prone' : 'stand');
        player.ads = kind === 'close' ? 0 : 1;
        const f = dirFrom(player.yaw, 0), rt = V3(Math.cos(player.yaw), 0, -Math.sin(player.yaw));
        player.vel.copy(kind === 'close' ? f.multiplyScalar(2.2) : kind === 'mid' ? rt.multiplyScalar(3) : V3());
        step();
      }
      const back = foe.pos.clone(); foe.pos.set(5000, 0, 5000);   // gone from view (dropping it below the map isn't enough: Skydock has open void)
      for (let i = 0; i < 15; i++) {
        if (i === 3) { player.setStance('stand'); player.ads = 0; player.sprint = true; }
        if (i >= 3) player.vel.copy(dirFrom(player.yaw, 0)).multiplyScalar(8);
        step();
      }
      foe.pos.copy(back); player.sprint = false; player.vel.set(0, 0, 0);
    }
    // Check this match's labels against the script before saving it.
    const M = NREC.match;
    for (let k = 0; k < M.obs.length; k++) {
      const o = M.obs[k], a = M.act[k], vis = o[NN_SELF] > 500, dd = o[NN_SELF + 3] / 1000 * 40;
      const kind = !vis ? 'lost' : dd < 14 ? 'close' : dd > 16 && dd < 23 ? 'mid' : dd > 27 ? 'far' : null; if (!kind) continue;
      want[kind]++;
      if (k > 0 && M.ep[k] === 0 && M.act[k - 1][2] !== a[2]) { want[kind]--; continue; }   // a reaction frame
      const ok = kind === 'lost' ? a[0] === 1 && a[1] === 1 && a[2] === 0 : kind === 'close' ? a[0] === 1 && a[2] === 1 && a[3] === 0 : kind === 'mid' ? a[0] === 3 && a[2] === 0 && a[3] === 1 : a[0] === 0 && a[2] === 2 && a[3] === 1;
      if (ok) got[kind]++;
    }
    nnFlush();
  }
  return 'recorder: frames labelled as scripted: ' + Object.keys(want).map(k => `${k} ${got[k]}/${want[k]}`).join(', ') + ` | recorded ${NN.recFrames} frames in ${NN.recMatches} matches`;
};
window.__export = () => nnExportJSON(TR);
window.__load = async (url) => { const j = await (await fetch(url)).json(); nnLoadModel(j); trainedUI(); return 'loaded model: ' + [...$('trainedinfo').children].map(d => d.textContent).find(l => l.startsWith('Neural')); };
window.__parity = (seq) => { const M = NN.model, h = new Float32Array(M.H); return seq.map(o => { const r = nnStep(M, h, Float32Array.from(o)); const out = {}; for (const k in r.probs) out[k] = Array.from(r.probs[k]); return out; }); };
window.__habits = () => { TR.st.react = new Array(20).fill(0.33); TR.st.reloadFrac = new Array(20).fill(0.3); TR.st.alive = 600; TR.st.jumps = 50; TR.st.slides = 30; TR.st.boosts = 10; TR.st.nades = 5; TR.st.bursts = [Array.from({ length: 30 }, () => [12, 1]), Array.from({ length: 30 }, () => [3, 0]), Array.from({ length: 30 }, () => [3, 0])]; TR.st.gaps = [[], new Array(20).fill(0.5), new Array(20).fill(0.5)]; settings.difficulty = 'trained'; trainedProfile = null; return 1; };
window.__decide = () => {
  const out = [];
  $('play').click(); stepAll(Math.ceil((INTRO_LEN + COUNT_LEN + 1) * 30));
  const b = ENTITIES.find(e => !e.isPlayer && !e.inactive), foe = ENTITIES.find(e => e.team !== b.team && !e.inactive && !e.isPlayer);
  out.push(`live bot lvl=${b.lvl}, reloadAt=${b.skill.reloadAt}, uses trained table=${b.skill === trainedSkill()}`);
  for (const e of ENTITIES) if (e !== b) e.pos.set(5000, -60, 5000);   // only the two of them around
  const open = []; for (let y = 2; y < MAP.h - 2; y++) for (let x = 2; x < MAP.w - 2; x++) if (MAP.walkable(x, y)) open.push(MAP.toWorld(x, y));
  function pairAt(d) { for (let k = 0; k < 4000; k++) { const a = open[randInt(0, open.length - 1)], ang = Math.random() * Math.PI * 2, q = V3(a.x + Math.cos(ang) * d, 0, a.z + Math.sin(ang) * d); if (MAP.walkable(...MAP.cellOf(q)) && lineClear(V3(a.x, 1.6, a.z), V3(q.x, 1.5, q.z)) && lineClear(V3(a.x, 0.45, a.z), V3(q.x, 0.5, q.z))) return [a, q]; } }
  const trial = (d) => {
    const c = { stand: 0, crouch: 0, prone: 0 }, mv = new Array(9).fill(0); let ads = 0, spr = 0, push = 0, n = 0, ood = 0;
    for (let t = 0; t < 40; t++) {
      const pr = pairAt(d || 20); b.pos.set(pr[0].x, 0, pr[0].z); b.nnS = null; b.stance = 'stand'; b.adsA = 0; b.tSprint = false; b.vel.set(0, 0, 0); b.health = 100;
      if (d) { foe.pos.set(pr[1].x, 0, pr[1].z); foe.dead = false; b.yaw = yawTo(b.pos, foe.pos); }
      else {   // "no enemy in view" as in the recordings: it just dropped out of sight (where it was, 0.3 s ago)
        foe.pos.set(5000, 0, 5000); b.yaw = yawTo(b.pos, pr[1]); const S = nnState(b); S.seenP.set(pr[1].x, 0, pr[1].z); S.seenT = gameTime - 0.3;
      }
      let o;
      for (let s = 0; s < 10; s++) {   // closed loop: the bot's own choices feed back into what it sees next
        o = nnThink(b); b.nnS.next = 0; if (o.ood) { ood++; continue; }
        b.stance = ['stand', 'crouch', 'prone'][o.pick.stance]; b.adsA = o.pick.ads; b.tSprint = o.pick.sprint === 1 && !d;   // as in the game: no sprinting with an enemy in view
        const w = nnMoveDir(b, o.pick.move); b.vel.copy(w ? w.multiplyScalar(b.tSprint ? 8 : b.stance === 'prone' ? 1.25 : b.stance === 'crouch' ? 2.2 : b.adsA ? 3 : 4) : V3());
        gameTime += 0.1;
      }
      c[b.stance]++; mv[o.pick.move]++; ads += o.probs.ads[1]; spr += o.pick.sprint; push += nnPushChance(b) ?? 0; n++;
    }
    return { stance: c, move: Object.fromEntries(mv.map((v, k) => [MOVE_NAMES[k], v]).filter(([, v]) => v)), ads: +(ads / n).toFixed(2), sprint: +(spr / n).toFixed(2), pushChance: +(push / n).toFixed(2), ood };
  };
  const t8 = trial(8), t20 = trial(20), t32 = trial(32), t0 = trial(0);
  out.push('net picks with an enemy at 8 m: ' + JSON.stringify(t8));
  out.push('net picks with an enemy at 20 m: ' + JSON.stringify(t20));
  out.push('net picks with an enemy at 32 m: ' + JSON.stringify(t32));
  out.push('net picks with no enemy in view: ' + JSON.stringify(t0));
  const fw = t => t.move.forward || 0, ok = t8.stance.crouch > t32.stance.crouch + 8 && t32.stance.prone > t8.stance.prone + 6 && t32.ads > t8.ads + 0.3 && t20.ads > t8.ads && t0.sprint > 0.5 && fw(t8) > fw(t32) + 10 && (t20.move.right || 0) > (t8.move.right || 0);
  out.push(`${ok ? 'PASS' : 'FAIL'} bots follow the recorded habits (crouch close, prone + ADS far, strafe at mid range, sprint with no enemy)`);
  // Live decideSearch just after losing sight (enemy gone from view): push rate follows the net's forward share.
  foe.pos.set(5000, 0, 5000); let pushes = 0; for (let i = 0; i < 100; i++) { b.nnS = null; for (let s = 0; s < 4; s++) { nnThink(b); b.nnS.next = 0; gameTime += 0.1; } b.health = 95; b.search = null; b.lastSeen = { t: gameTime, p: V3(b.pos.x + 10, 0, b.pos.z), vel: V3(), hp: 100, shooting: false }; b.obj = null; b.decideSearch(gameTime); if (b.search.mode === 'push') pushes++; }
  out.push(`live decideSearch push rate ${pushes}/100`); foe.pos.set(b.pos.x + 10, 0, b.pos.z);
  // Hitbox and height follow the stance.
  b.stance = 'prone'; b.pP = 1; b.lvl = 'veteran'; b.update(1/30); b.lvl = 'trained';
  const hy = b.pos.y + 0.34, f = dirFrom(b.yaw, 0), headAt = V3(b.pos.x + f.x * 0.68, hy, b.pos.z + f.z * 0.68);
  const hit = b.rayHit(V3(headAt.x - 5, hy, headAt.z), V3(1, 0, 0), 20), over = b.rayHit(V3(b.pos.x - 5, b.pos.y + 1.4, b.pos.z), V3(1, 0, 0), 20);
  out.push(`prone bot: height ${b.height} eye ${b.eye}, shot at its head -> ${hit ? (hit.head ? 'headshot' : 'body') : 'miss'}, shot 1.4 m up -> ${over ? 'hit' : 'miss'}`);
  b.stance = 'stand'; b.pP = 0;
  // Other tiers untouched: a Veteran never runs the net.
  settings.difficulty = 'veteran'; b.spawn(b.pos.clone(), 0);
  for (let i = 0; i < 30; i++) b.update(1/30);
  out.push(`veteran bot: lvl=${b.lvl}, skill is DIFFICULTY.veteran=${b.skill === DIFFICULTY.veteran}, ran the net=${!!b.nnS}, stance ${b.stance}`);
  return out.join(String.fromCharCode(10));
};
window.__start = () => { $('play').click(); return 1; };
window.__pose = (st) => {
  const b = ENTITIES.find(e => !e.isPlayer && !e.inactive && e.team !== player.team);
  for (const e of ENTITIES) if (e !== b && e.model) e.model.group.visible = false;
  b.stance = st; b.pC = st === 'crouch' ? 1 : 0; b.pP = st === 'prone' ? 1 : 0; b.vel.set(0, 0, 0); b.adsA = 0; b.syncModel(0);
  game.state = 'paused'; intro.hide(); $('menu').classList.add('hidden'); $('hud').classList.add('hidden');
  const side = dirFrom(b.yaw + Math.PI / 2, 0); camera.position.set(b.pos.x + side.x * 3.2, 1.1, b.pos.z + side.z * 3.2); camera.lookAt(b.pos.x, 0.6, b.pos.z); camera.fov = 60; camera.updateProjectionMatrix();
  vmScene.visible = false; composer.render(); return st + ' muzzle y ' + b.muzzlePos().y.toFixed(2);
};
window.__persist = () => 'model kept = ' + !!NN.model + ', recordings ' + NN.recMatches + ' matches | panel: ' + [...$('trainedinfo').children].map(d => d.textContent).join(' / ');
window.__match = (mode, lvl = 'trained', anyOod = false) => {
  if (anyOod && NN.model) NN.model.ood = Infinity;
  for (const e of ENTITIES) e.stanceLog = null;
  settings.difficulty = lvl; settings.mode = mode; trainedProfile = null; settings.learn = true;
  const m0 = TR.matches, r0 = NN.recMatches, net = { ticks: 0, netMove: 0, ood: 0, unsure: 0 };
  $('play').click();
  stepAll(Math.ceil((INTRO_LEN + COUNT_LEN + 200) * 30), 1/30, () => { for (const e of ENTITIES) if (!e.isPlayer && !e.dead && !e.inactive) {
    e.stanceLog ||= {}; e.stanceLog[e.stance] = (e.stanceLog[e.stance] || 0) + 1;
    const o = e.nnS && e.nnS.out; if (o && e.state === 'engage' && e.target) { net.ticks++; if (o.ood) net.ood++; else if (o.unsure) net.unsure++; else net.netMove++; } } });
  if (!game.over) game.finish(false, 0);
  const ss = { stand: 0, crouch: 0, prone: 0 }; for (const e of ENTITIES) if (!e.isPlayer && e.stanceLog) for (const k in e.stanceLog) ss[k] += e.stanceLog[k];
  return `${mode} match on ${lvl}: stance time ${JSON.stringify(ss)}, in fights the net moved the bot ${net.netMove}/${net.ticks} ticks (unsure ${net.unsure}, unfamiliar ${net.ood}), scores ${game.scores}, kills ${game.roster.reduce((a, r) => a + r.k, 0)}, trained bots ${ENTITIES.filter(e => !e.isPlayer && e.lvl === 'trained').length}, matches learned ${m0} -> ${TR.matches}, recorded matches ${r0} -> ${NN.recMatches}`;
};
window.__dropModel = () => { NN.model = null; return 1; };
'''
lines = js.split('\n'); imports = [l for l in lines if l.startswith('import ')]; body = '\n'.join(l for l in lines if not l.startswith('import '))
body = body.replace('/*TEST_HOOK*/', hook).replace('requestAnimationFrame(frame);\n', '')
html = src.replace('<!--SCRIPT-->', '<script type="importmap">{"imports":{"three":"/node_modules/three/build/three.module.js","three/addons/":"/node_modules/three/examples/jsm/"}}</script><script type="module">\n' + '\n'.join(imports) + '\n{\n' + body + '\nwindow.__ready = 1;\n}\n</script>')
html = re.sub(r'<link[^>]*fonts\.googleapis[^>]*>', '', html)
open(f'{ROOT}/tests/{PAGE}','w').write(html)
srv=serve()
PY = f'{ROOT}/ml/.venv/bin/python'
# PyTorch's probabilities for a sequence of observations (runs in the ml venv, which has torch).
PARITY = '''
import sys, json, torch
sys.path.insert(0, %r)
from train import import_model
m = import_model(json.load(open(sys.argv[1]))).eval()
with torch.no_grad(): out, _ = m(torch.tensor(json.loads(sys.stdin.read())).unsqueeze(0))
print(json.dumps({k: torch.softmax(v[0], -1).tolist() for k, v in out.items()}))
''' % f'{ROOT}/ml'
EXP, MODEL = f'{ROOT}/tests/nn_test_export_{os.getpid()}.json', f'{ROOT}/tests/nn_test_model.json'

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(channel='chrome', headless=True, args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
        logs = []
        async def fresh(h=''):
            pg = await b.new_page(viewport={'width': 1280, 'height': 720})
            pg.on('pageerror', lambda e: logs.append(f'PAGEERROR: {e}'))
            await pg.goto(f'http://localhost:{PORT}/{PAGE}' + h); await ready(pg); return pg
        # 1) record
        pg = await fresh(); await pg.evaluate("window.__clear()")
        print(await pg.evaluate("window.__rec()"))
        exp = await pg.evaluate("window.__export()"); open(EXP, 'w').write(exp)
        j = json.loads(exp); print(f"export: {len(j['matches'])} matches, {sum(m['n'] for m in j['matches'])} frames, {len(exp) // 1024} KB, habits included={'st' in j['habits']}")
        await pg.close()
        # 2) train (real trainer, CPU for a repeatable test)
        # Train into a temp file and swap it in whole: wallhack.sh may be reading the model at the same time (suite runs in parallel).
        tmp = f'{ROOT}/tests/nn_test_model.{os.getpid()}.json'
        r = subprocess.run([PY, f'{ROOT}/ml/train.py', EXP, '--data', f'{ROOT}/tests/no-such-dir', '--out', tmp, '--epochs', '40', '--device', 'cpu'], capture_output=True, text=True)
        if os.path.exists(tmp): os.replace(tmp, MODEL)
        print('trainer:', r.stdout.strip().replace('\n', '\n  ')); r.returncode and print(r.stderr[-2000:])
        # parity: JS inference == PyTorch
        mj = json.load(open(MODEL)); m0 = j['matches'][0]; D = j['obsDim']
        raw = array.array('h'); raw.frombytes(base64.b64decode(m0['obs']))
        seq = [[raw[t * D + k] / 1000 for k in range(D)] for t in range(60)]
        torch_probs = json.loads(subprocess.run([PY, '-c', PARITY, MODEL], input=json.dumps(seq), capture_output=True, text=True, check=True).stdout)
        pg = await fresh(); await pg.evaluate("window.__clear()")
        print(await pg.evaluate("window.__load('/nn_test_model.json')"))
        jout = await pg.evaluate("(s) => window.__parity(s)", seq)
        diff = max(abs(jout[t][k][c] - torch_probs[k][t][c]) for t in range(len(seq)) for k in mj['heads'] for c in range(mj['heads'][k]))
        print(f'{"PASS" if diff < 1e-4 else "FAIL"} parity: JS vs PyTorch, largest probability difference over 60 frames x {len(mj["heads"])} heads = {diff:.2e} ({"OK" if diff < 1e-4 else "MISMATCH"})')
        # 3) decisions
        await pg.evaluate("window.__habits()"); print(await pg.evaluate("window.__decide()"))
        await pg.close()
        pg = await fresh(); await pg.evaluate("window.__load('/nn_test_model.json')"); await pg.evaluate("window.__habits()"); await pg.evaluate("window.__start()")
        for st in ['stand', 'crouch', 'prone']:
            print(await pg.evaluate("window.__pose('%s')" % st)); await pg.screenshot(path='pose_%s.png' % st)
        await pg.close()
        # 4) full matches
        pg = await fresh(); await pg.evaluate("window.__clear()"); await pg.evaluate("window.__load('/nn_test_model.json')"); await pg.evaluate("window.__habits()")
        print(await pg.evaluate("window.__match('tdm')")); print('net forced on everywhere:', await pg.evaluate("window.__match('tdm', 'trained', true)")); print(await pg.evaluate("window.__match('tdm', 'veteran')"))
        await pg.evaluate("window.__dropModel()"); print('no model:', await pg.evaluate("window.__match('tdm')"))
        await pg.close()
        pg = await fresh('#mode=hp'); await pg.evaluate("window.__load('/nn_test_model.json')"); await pg.evaluate("window.__habits()")
        print(await pg.evaluate("window.__match('hp', 'trained', true)"))
        await pg.goto(f'http://localhost:{PORT}/{PAGE}'); await ready(pg)
        print('after reload:', await pg.evaluate("window.__persist()"))
        await pg.close()
        print('\n'.join(logs) or 'PASS no page errors')
        await b.close()
asyncio.run(main()); srv.terminate()
if os.path.exists(EXP): os.remove(EXP)
