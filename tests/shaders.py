"""Does every shader build, on every map and quality, computer and phone, with a gun, soldiers and effects in view? A shader that doesn't build just leaves its things invisible
(2026-12-26: every soldier, on Low only). Usage: tests/shaders.py [maps] [--phone] [--plant: must fail]"""
import asyncio, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _maps import MAPS
from clips import page_html, ROOT
from _harness import PAGE, PORT, serve, ready, CHROME_ARGS
from playwright.async_api import async_playwright
HOOK = """window.__q = q => { if (!game.roster.length) game.setup(); game.state = 'play'; game.phase = 'live'; intro.hide(); settings.quality = q; applyQuality(); vmPass.enabled = true;
  const p = player.pos; camera.position.set(p.x, p.y + 1.6, p.z); game.roster.forEach((r, i) => { if (r.ent.model && !r.player) { r.ent.model.group.visible = true; r.ent.model.group.position.set(p.x + (i % 4) - 1.5, p.y, p.z - 4 - i * 0.3); } });
  tracer(V3(p.x, p.y + 1, p.z), V3(p.x, p.y + 1, p.z - 5), TEAM_COLOR[0]); explosionFx(V3(p.x, p.y + 0.5, p.z - 6), new THREE.Color(1, 0.6, 0.2)); composer.render(); composer.render();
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
                await pg.goto(f'http://localhost:{PORT}/{PAGE}#map={m}&mode=hp'); await ready(pg); n = 0
                for q in (['low', 'medium'] if ph else ['low', 'medium', 'high', 'ultra']): n += await pg.evaluate(f"__q('{q}')")
                ok = not errs and not n; bad += not ok; print('PASS' if ok else 'FAIL', m, 'phone' if ph else 'computer', errs[:2] if errs else '', flush=True); await c.close()
        await b.close()
    srv.terminate(); print('SHADERS:', 'ALL PASS' if not bad else f'{bad} FAILED')
asyncio.run(main())
