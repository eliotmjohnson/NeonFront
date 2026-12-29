"""What an orbital costs the processor, second by second: a phone-sized page (slowed down 4x) and bots playing. Usage: tests/picture/orbitalcost.py [maps]"""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); import _paths  # noqa: E401,E402  (tests/_paths.py: the tests find each other in every folder)
import asyncio, os, sys
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from clips import page_html  # noqa: E402
from _harness import PAGE, PORT, serve, ready, CHROME_ARGS  # noqa: E402
from playwright.async_api import async_playwright  # noqa: E402
HOOK = r'''
{ const raf = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = f => f === frame ? 0 : raf(f);
window.__orb = async () => { let ts = performance.now(); document.getElementById('play').click(); intro.end(); game.phase = 'live'; const spent = {}, wrap = (o, k, n) => { const f = o[k]; o[k] = function (...a) { const c = performance.now(); try { return f.apply(this, a); } finally { spent[n] = (spent[n] || 0) + performance.now() - c; } }; };
  wrap(composer, 'render', 'draw'); wrap(hud, 'update', 'hud'); wrap(Bot.prototype, 'update', 'bots'); for (const k of ['pathTo', 'findCover', 'findDanger', 'escapeDir']) if (Bot.prototype[k]) wrap(Bot.prototype, k, k); const ff = findPath; let paths = 0; findPath = (...a) => { paths++; return ff(...a); };
  const out = [], run = async (n, name) => { let sum = 0, top = 0; const s0 = { ...spent }, p0 = paths, pr = renderer.info.programs.length; for (let i = 0; i < n; i++) { player.health = player.maxHealth = 1e7; ts += 1000 / 30; const c = performance.now(); frame(ts); const d = performance.now() - c; sum += d; top = Math.max(top, d); if (i % 5 === 4) await new Promise(r => setTimeout(r)); } out.push(name.padEnd(26) + ` ${(sum / n).toFixed(1)} ms a picture, worst ${top.toFixed(0)}; ` + Object.keys(spent).map(k => k + ' ' + ((spent[k] - (s0[k] || 0)) / n).toFixed(1)).join(', ') + `; paths ${paths - p0}, new shaders ${renderer.info.programs.length - pr}`); };
  await run(150, 'warm up'); await run(90, 'normal play');
  for (let k = 1; k <= 3; k++) { const foe = ENTITIES.find(e => e.team !== player.team && !e.dead); let c = V3(), m = ENTITIES.filter(e => !e.dead && !e.inactive); for (const e of m) c.addScaledVector(e.pos, 1 / m.length); STRIKES.push(new OrbitalStrike(foe, atFloor(c.x, 0, c.z))); await run(10, `orbital ${k}: first 0.3 s`); await run(65, `orbital ${k}: before it hits`); await run(100, `orbital ${k}: explosions`); await run(90, 'normal play'); }
  return out; }; }
'''
async def main():
    maps = sys.argv[1:] or ['skydock', 'undercity']; open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), PAGE), 'w').write(page_html(HOOK)); srv = serve()
    async with async_playwright() as p:
        b = await p.chromium.launch(channel='chrome', headless=True, args=CHROME_ARGS)
        async def one(m):
            cx = await b.new_context(viewport={'width': 951, 'height': 669}, device_scale_factor=3, is_mobile=True, has_touch=True); pg = await cx.new_page(); pg.set_default_timeout(150000); pg.on('pageerror', lambda e: print('PAGE ERROR', e)); await pg.goto(f'http://localhost:{PORT}/{PAGE}#map={m}&mode=hp'); await ready(pg)
            cdp = await cx.new_cdp_session(pg); await cdp.send('Emulation.setCPUThrottlingRate', {'rate': 4}); r = await pg.evaluate('window.__orb()'); print(m + '\n  ' + '\n  '.join(r))
        for m in maps: await one(m)
        await b.close()
    srv.terminate()
asyncio.run(main())
