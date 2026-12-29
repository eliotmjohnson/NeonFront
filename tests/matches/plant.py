"""Planting and defusing from your own eyes, picture by picture (Eliot, 2026-12-28: smooth when you let go of the button). The button is pressed, let go and pressed again at every
stage; nothing may jump: charge, hands, fingers, bezel, gun. And the charge is never in two places or in none. --shots: film strips tests/out/plant_*.jpg. --plant: with a fault built in, must fail."""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); import _paths  # noqa: E401,E402  (tests/_paths.py: the tests find each other in every folder)
import asyncio, base64, io, os, sys
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from clips import page_html
from _harness import OUT, PAGE, PORT, serve, ready, CHROME_ARGS
from playwright.async_api import async_playwright
HOOK = r'''
{ const DT = 1 / 60, scr = (o, cam) => { cam.updateMatrixWorld(true); o.updateWorldMatrix(true, false); const v = o.getWorldPosition(new THREE.Vector3()).project(cam); return [v.x / 2 * cam.aspect, v.y / 2]; };
  window.__run = (plan, o = {}) => { game.state = 'play'; if (game.phase === 'intro') intro.end(); game.phase = 'live'; game.over = false; DEMO.over = 0; game.start = gameTime; for (const r of game.roster) if (!r.player) { r.ent.update = () => {}; r.ent.pos.set(200, 0, 200); }
    const s = DEMO.sites[0], put = !!o.bomb; DEMO.att = put ? 1 - player.team : player.team; s.dead = false; s.user = null; s.prog = 0; input.down.clear(); player.dead = false; player.health = 1e6;
    const m = s.model.mounts[0], at = s.model.grp.localToWorld(new THREE.Vector3(m[0], 0, m[2] + (o.side || 1) * 0.55 - (o.side < 0 ? 2 * m[2] : 0))); player.pos.set(at.x, s.at.y, at.z); player.vel.set(0, 0, 0); player.yaw = o.side < 0 ? Math.PI : 0; player.pitch = -0.5;
    s.bomb = put ? { t: gameTime - 5, by: game.roster[7].ent, beep: 1e9, at: m } : null; const step = () => { gameTime += DT; player.update(DT); demoTick(DT); demoVisuals(gameTime); input.pressed.clear(); if (s.bomb) s.bomb.beep = 1e9; };
    for (let i = 0; i < 40; i++) step(); const film = [], worst = {}, when = {}, note = (k, v, i) => { if (v > (worst[k] || 0)) { worst[k] = +v.toFixed(3); when[k] = +(i * DT).toFixed(2); } }; let last = null, n = 0, both = 0, none = 0;
    const look = () => { const R = CH.rig, inH = !!R && R.g.visible && R.dev.g.visible, onM = s.model.charge.g.visible && new THREE.Vector3(0, 0, 1).applyQuaternion(s.model.charge.g.getWorldQuaternion(new THREE.Quaternion())).dot(camera.position.clone().sub(s.model.charge.g.getWorldPosition(new THREE.Vector3()))) > 0.05 /* not on the far side */, hands = !!R && R.g.visible, D = inH ? R.dev.g : onM ? s.model.charge.g : null, cam = inH ? vmCamera : camera;
      if (inH && onM) both++; if (s.bomb && !D) none++;
      const q = D && D.getWorldQuaternion(new THREE.Quaternion()); if (q && !inH) q.premultiply(camera.quaternion.clone().invert());
      return { inH, onM, dev: D && scr(D, cam), q, l: hands && scr(R.l.o, vmCamera), r: hands && scr(R.r.o, vmCamera), lq: hands && R.l.hand.getWorldQuaternion(new THREE.Quaternion()), rq: hands && R.r.hand.getWorldQuaternion(new THREE.Quaternion()), pose: hands && CH.shown.v.slice(), gun: VM.root.visible && VM.root.position.y }; };
    const low = p => !p || p[1] < -0.5;
    for (const [secs, key, turn] of plan) { if (key) input.down.add('KeyE'); else input.down.delete('KeyE'); if (window.__fault && !key) { player.useA = 0; player.useV = 0; }
      for (let i = 0; i < Math.round(secs * 60); i++, n++) { if (turn) player.yaw += turn * DT; step(); const c = look();
        if (last) { const mv = (k, a, b) => { if (a && b) note(k, Math.hypot(a[0] - b[0], a[1] - b[1]) * 100, n); else if (!!a !== !!b && !low(a || b)) note(k + 'Pops', 100, n); }, tn = (k, a, b) => a && b && note(k, a.angleTo(b) * 57.3, n);
          mv('dev', last.dev, c.dev); mv('l', last.l, c.l); mv('r', last.r, c.r); tn('devTurn', last.q, c.q); tn('lTurn', last.lq, c.lq); tn('rTurn', last.rq, c.rq);
          if (last.pose && c.pose) { c.pose.slice(13).forEach((v, i) => note('finger', Math.abs(v - last.pose[13 + i]) * 57.3, n)); [3, 4, 6].forEach(i => note('shutters', Math.abs(c.pose[i] - last.pose[i]), n)); }
          if (last.dev && c.dev && last.v) { const v = [c.dev[0] - last.dev[0], c.dev[1] - last.dev[1]]; note('jolt', Math.hypot(v[0] - last.v[0], v[1] - last.v[1]) * 100, n); c.v = v; } else if (last.dev && c.dev) c.v = [c.dev[0] - last.dev[0], c.dev[1] - last.dev[1]]; }
        if (window.__log && i % 2 === 0) console.log(n, c.inH, c.onM, c.dev, (player.useA || 0).toFixed(3), CH.seen); last = c; if (o.film && n >= o.film[0] && (n - o.film[0]) % o.film[1] === 0 && film.length < 16) { vmScene.visible = vmPass.enabled = true; composer.render(); film.push(renderer.domElement.toDataURL('image/jpeg', 0.85)); } } }
    return { worst, when, both, none, end: { bomb: !!s.bomb, a: player.useA, hands: !!CH.rig && CH.rig.g.visible, onM: s.model.charge.g.visible }, film }; };
}
'''
# [seconds, button down?, turning]
RUNS = {
  'plant to the end': ([[5.3, 1], [1, 0]], {}, 1), 'let go early': ([[0.15, 1], [1, 0]], {}, 0), 'let go while the claws bite': ([[0.8, 1], [1, 0]], {}, 0), 'let go while turning': ([[3, 1], [1, 0]], {}, 0),
  'let go and pressed again at once': ([[3, 1], [0.05, 0], [2, 1], [1, 0]], {}, 0), 'pressed again on the way down': ([[3, 1], [0.12, 0], [2, 1], [1, 0]], {}, 0), 'tapped fast': ([[0.1, 1], [0.08, 0]] * 6 + [[1, 0]], {}, 0),
  'planted while looking round': ([[4.9, 1], [1.2, 0, 1.2]], {}, 0), 'planted, then turned': ([[5.1, 1], [1, 0, 1.2]], {}, 1),
  'defuse to the end': ([[5.3, 1], [1, 0]], {'bomb': 1}, 0), 'defuse, let go early': ([[0.15, 1], [1, 0]], {'bomb': 1}, 1), 'defuse, let go halfway': ([[2.5, 1], [1, 0]], {'bomb': 1}, 1),
  'defuse, pressed again on the way back': ([[2.5, 1], [0.12, 0], [2, 1], [1, 0]], {'bomb': 1}, 1), 'defuse from the far side': ([[2.5, 1], [1, 0]], {'bomb': 1, 'side': -1}, 1),
}
LIMIT = {'dev': 9, 'l': 9, 'r': 11.5, 'devTurn': 6, 'lTurn': 12, 'rTurn': 12, 'finger': 12, 'shutters': 0.12, 'jolt': 3}
async def main():
    open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), PAGE), 'w').write(page_html(HOOK)); srv = serve(); out = []
    async with async_playwright() as p:
        b = await p.chromium.launch(channel='chrome', headless=True, args=CHROME_ARGS); pg = await b.new_page(viewport={'width': 960, 'height': 540}); pg.on('pageerror', lambda e: out.append(f'FAIL page error {e}'))
        await pg.goto(f'http://localhost:{PORT}/{PAGE}#map=skydock&mode=demo'); await ready(pg); await pg.evaluate("document.getElementById('play').click()")
        if '--plant' in sys.argv: await pg.evaluate("window.__fault = true")
        if '--shots' in sys.argv:
            from PIL import Image
            for name, plan, o in (('letgo', [[3, 1], [0.8, 0]], {'film': [178, 2]}), ('again', [[3, 1], [0.12, 0], [1, 1]], {'film': [178, 2]}), ('planted', [[5.3, 1], [0.6, 0]], {'film': [296, 2]}), ('defuse', [[2, 1], [0.5, 0]], {'bomb': 1, 'film': [0, 2]}), ('defuseback', [[2, 1], [0.8, 0]], {'bomb': 1, 'film': [118, 2]})):
                fr = [Image.open(io.BytesIO(base64.b64decode(x.split(',')[1]))).resize((480, 270)) for x in (await pg.evaluate('([a, b]) => __run(a, b)', [plan, o]))['film']]
                s = Image.new('RGB', (1920, 270 * ((len(fr) + 3) // 4))); [s.paste(f, (480 * (i % 4), 270 * (i // 4))) for i, f in enumerate(fr)]; s.save(f'{OUT}/plant_{name}.jpg', quality=85)
        if '--log' in sys.argv: pg.on('console', lambda c: print(c.text[:200])); await pg.evaluate("window.__log = true")
        for name, (plan, o, bomb) in RUNS.items():
            if '--log' in sys.argv and name != sys.argv[-1]: continue
            r = await pg.evaluate('([a, b]) => __run(a, b)', [plan, o]); w = r['worst']; bad = [f'{k} {v} at {r["when"][k]} s' for k, v in w.items() if v > LIMIT.get(k, 0)]
            if name != 'defuse from the far side' and r['none']: bad.append(f'nowhere for {r["none"]} pictures')
            if r['both']: bad.append(f'in two places for {r["both"]} pictures')
            if r['end'] != {'bomb': bool(bomb), 'a': 0, 'hands': False, 'onM': bool(bomb)}: bad.append(f'ends as {r["end"]}')
            out.append(f"{'FAIL' if bad else 'PASS'} {name}: {bad or w}")
        await b.close()
    srv.terminate(); print('\n'.join(out)); f = any(x.startswith('FAIL') for x in out); print('PLANT: ' + ('FAILED' if f else 'ALL PASS')); return f
sys.exit(asyncio.run(main()))
