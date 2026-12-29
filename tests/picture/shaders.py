"""Does every shader build, on every map and quality, computer and phone, with a gun, soldiers and effects in view? A shader that doesn't build just leaves its things invisible
(2026-12-26: every soldier, on Low only). Usage: tests/picture/shaders.py [maps] [--phone] [--demo: with the machines, a wreck and the charge] [--breach: drone, gate, core] [--sing: shards, a Sentient] [--gun: fists] [--plant: must fail]"""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); import _paths  # noqa: E401,E402  (tests/_paths.py: the tests find each other in every folder)
import asyncio, os, sys
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from _maps import MAPS
from clips import page_html, ROOT
from _harness import PAGE, PORT, serve, ready, CHROME_ARGS
from playwright.async_api import async_playwright
HOOK = """window.__q = q => { if (!game.roster.length) game.setup(); game.state = 'play'; game.phase = 'live'; intro.hide(); settings.quality = q; applyQuality(); vmPass.enabled = true;
  const p = player.pos; camera.position.set(p.x, p.y + 1.6, p.z); game.roster.forEach((r, i) => { if (r.ent.model && !r.player) { r.ent.model.group.visible = true; r.ent.model.group.position.set(p.x + (i % 4) - 1.5, p.y, p.z - 4 - i * 0.3); } });
  tracer(V3(p.x, p.y + 1, p.z), V3(p.x, p.y + 1, p.z - 5), TEAM_COLOR[0]); explosionFx(V3(p.x, p.y + 0.5, p.z - 6), new THREE.Color(1, 0.6, 0.2)); if (modeOn('demo')) { const [a, b] = DEMO.sites; a.model.grp.position.set(p.x - 1.5, p.y, p.z - 3); b.model.grp.position.set(p.x + 1.5, p.y, p.z - 3); b.dead = true; b.blown = gameTime; siteState(b); a.bomb = { by: player, t: 0 }; demoVisuals(gameTime); a.model.charge.g.visible = true; chargeRig().g.visible = true; if (!a.model.grp.visible) throw new Error('machines not visible'); } if (modeOn('breach')) { breachVisuals(gameTime); const L = BR.model, at = V3(p.x, p.y + 1.6, p.z - 3); L.drone.g.position.copy(at); L.drone.set(gameTime, '#22d3ff', 1, 1, { at: V3(p.x, p.y + 1.6, p.z - 4), side: V3(1, 0, 0), r: 0.3 }); L.cores[0].g.position.set(p.x + 2, p.y, p.z - 4); L.gates[0].grp.traverse(o => { o.frustumCulled = false; }); L.line.frustumCulled = false; if (!BR.root.visible) throw new Error('nothing of Breach visible'); }
  if (modeOn('sing')) { setPower(game.roster[1], 1100, true); SI.S.length = 0; for (let i = 0; i < 6; i++) SI.S.push({ p: V3(p.x + i * 0.3 - 1, p.y, p.z - 3), v: 30, t: gameTime - 1, P: { left: 6 }, from: V3(p.x, p.y + 1, p.z - 3), a: i }); singVisuals(gameTime); if (!SHARD.body.count) throw new Error('no shards'); }
  if (modeOn('gun')) { for (const r of game.roster) { r.gg = 14; ggArm(r); } if (!player.weapon.fists) throw new Error('no fists'); player.update(0.016); punchBurst(V3(p.x, p.y + 1.4, p.z - 2), V3(0, 0, -1), false); game.roster.forEach((r, i) => { if (r.ent.model && !r.player) { r.ent.animate?.(0.016); r.ent.model.group.visible = true; r.ent.model.group.position.set(p.x + (i % 4) - 1.5, p.y, p.z - 4 - i * 0.3); } }); }
  composer.render(); composer.render();
  return (renderer.info.programs || []).filter(q => q.diagnostics && !q.diagnostics.runnable).length; };"""


async def main():
    maps = [m for m in sys.argv[1:] if not m.startswith('--')] or MAPS; kinds = [True] if '--phone' in sys.argv else [False, True]; bad = 0
    open(f'{ROOT}/tests/{PAGE}', 'w').write(page_html(HOOK).replace('uGIt > 1.5', 'uNo > 1.5' if '--plant' in sys.argv else 'uGIt > 1.5')); srv = serve()
    async with async_playwright() as p:
        b = await p.chromium.launch(channel='chrome', headless=True, args=CHROME_ARGS)
        for m in maps:
            for ph in kinds:
                c = await b.new_context(viewport={'width': 320, 'height': 200}, **({'is_mobile': True, 'has_touch': True} if ph else {})); pg = await c.new_page(); errs = []; pg.set_default_timeout(120000)
                pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda e: errs.append(e.text[:300]) if e.type == 'error' and 'load resource' not in e.text else None)
                await pg.goto(f'http://localhost:{PORT}/{PAGE}#map={m}&mode={next((k for k in ('demo', 'breach', 'sing', 'gun') if '--' + k in sys.argv), 'hp')}'); await ready(pg); n = 0
                for q in (['low', 'medium'] if ph else ['low', 'medium', 'high', 'ultra']): n += await pg.evaluate(f"__q('{q}')")
                ok = not errs and not n; bad += not ok; print('PASS' if ok else 'FAIL', m, 'phone' if ph else 'computer', errs[:2] if errs else '', flush=True); await c.close()
        await b.close()
    srv.terminate(); print('SHADERS:', 'ALL PASS' if not bad else f'{bad} FAILED')
asyncio.run(main())
