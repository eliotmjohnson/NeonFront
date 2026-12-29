"""An orbital's warning never shares its place with other texts, on phones and computers; and changing a phone's quality leaves nothing to build during the match."""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); import _paths  # noqa: E401,E402  (tests/_paths.py: the tests find each other in every folder)
import asyncio, os, sys
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from clips import page_html  # noqa: E402
from _harness import PAGE, PORT, serve, ready, CHROME_ARGS  # noqa: E402
from playwright.async_api import async_playwright  # noqa: E402
HOOK = r"""{ let ts = performance.now(); const step = n => { for (let i = 0; i < n; i++) { player.health = player.maxHealth = 1e7; ts += 1000 / 30; frame(ts); } }, raf = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = f => f === frame ? 0 : raf(f);
window.__go = () => { document.getElementById('play').click(); intro.end(); game.phase = 'live'; step(20); };
window.__texts = strike => { STRIKES.length = 0; if (strike) STRIKES.push(new OrbitalStrike(ENTITIES.find(e => e.team !== player.team), player.pos.clone().add(V3(4, 0, 0)))); game.recon[player.team] = gameTime + 20; game.say('HARDPOINT CAPTURED', '#22d3ff'); step(3); const box = id => { const e = document.getElementById(id), b = e.getBoundingClientRect(); return e.offsetWidth && (e.textContent.trim() || id === 'hpbox') && !e.classList.contains('hidden') ? [b.left, b.top, b.right, b.bottom] : null; }; const o = {}; for (const id of ['zonewarn', 'announce', 'hpbox', 'recon', 'score']) if (document.getElementById(id)) o[id] = box(id); return o; };
window.__plan = async id => { if (id !== MAP_ID) { switchMap(id); window.__go(); } step(2); const shot = () => { const c = document.createElement('canvas'); c.width = c.height = 400; const g = c.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#345'; g.fillRect(0, 0, 400, 400); g.scale(2, 2); const P = game.pings; hud.minimap(g, gameTime, player); game.pings = P; return g.getImageData(0, 0, 400, 400).data; }; const a = shot(), d0 = CanvasRenderingContext2D.prototype.drawImage; hud.plan = { map: MAP_ID, c: null };
 CanvasRenderingContext2D.prototype.drawImage = function () { const COL = { W: 'rgba(120,190,255,.9)', '#': 'rgba(96,110,140,.95)', H: 'rgba(150,163,190,.95)', P: 'rgba(60,74,100,.9)', m: 'rgba(80,86,98,.85)', c: 'rgba(80,86,98,.7)', L: 'rgba(140,51,255,.9)', j: 'rgba(51,255,115,.85)' }; for (let y = 0; y < MAP.h; y++) for (let x = 0; x < MAP.w; x++) { const c = MAP.at(x, y); if (c === '~') continue; const w = MAP.toWorld(x, y, 0), cut = BLOCK_AT.get(y * MAP.w + x), R = () => this.fillRect(w.x - CELL / 2 - 0.05, w.z - CELL / 2 - 0.05, CELL + 0.1, CELL + 0.1); this.fillStyle = COL[c] || (MAP.T ? levelCol(w.y) : 'rgba(22,28,42,.85)'); R(); if (cut?.cut && !cut.sloped) { this.fillStyle = 'rgb(22,28,42)'; R(); this.fillStyle = COL[c]; this.beginPath(); for (const [X, Z] of cut.poly) this.lineTo(X, Z); this.fill(); } } };
 const b = shot(); CanvasRenderingContext2D.prototype.drawImage = d0; hud.plan = null; let far = 0, ink = 0; for (let i = 0; i < a.length; i += 4) { const d = Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]); if (d > 90) far++; if (b[i] !== 0x33 || b[i + 1] !== 0x44) ink++; } return [far / ink * 100, ink]; };
window.__switch = async () => { STRIKES.length = 0; const q = document.querySelector('[data-setting=quality]'), out = []; for (const v of ['low', 'medium', 'low']) { q.value = v; q.dispatchEvent(new Event('change')); await new Promise(r => setTimeout(r, 400)); const had = new Set(renderer.info.programs.map(p => p.id)); for (let i = 0; i < 60; i++) { player.yaw += 0.11; step(1); } out.push(renderer.info.programs.filter(p => !had.has(p.id)).length); } return out; }; }"""
async def main():
    open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), PAGE), 'w').write(page_html(HOOK)); srv = serve(); out = []
    must = lambda ok, t: out.append(('PASS ' if ok else 'FAIL ') + t)
    async with async_playwright() as p:
        b = await p.chromium.launch(channel='chrome', headless=True, args=CHROME_ARGS)
        for n, w, h, ph in (('phone', 951, 669, 1), ('small phone', 844, 390, 1), ('computer', 1440, 900, 0), ('small window', 1000, 560, 0)):
            cx = await b.new_context(viewport={'width': w, 'height': h}, **(dict(is_mobile=True, has_touch=True) if ph else {})); pg = await cx.new_page(); pg.on('pageerror', lambda e: out.append(f'FAIL page error {e}')); await pg.goto(f'http://localhost:{PORT}/{PAGE}#map=skydock&mode=hp'); await ready(pg); await pg.evaluate('__go()')
            t = await pg.evaluate('__texts(false)'); must(t['announce'] and t['hpbox'], f'{n}: the usual texts are there')
            t = await pg.evaluate('__texts(true)'); z = t.pop('zonewarn'); must(z, f'{n}: the warning shows'); await pg.screenshot(path=f"warntext_{n.replace(' ', '_')}.png")
            hit = [k for k, r in t.items() if r and z and r[0] < z[2] and z[0] < r[2] and r[1] < z[3] and z[1] < r[3]]; must(not hit, f'{n}: nothing in its way {hit}')
            t = await pg.evaluate('__texts(false)'); must(t['announce'] and t['hpbox'] and not t['zonewarn'], f'{n}: and they come back')
            if n == 'phone':
                for m in ('skydock', 'spire', 'zenith', 'asteroid', 'dreadnought', 'tether', 'undercity'): f, ink = await pg.evaluate('m => __plan(m)', m); must(f < 3 and ink > 5000, f'{n}: the minimap on {m} is the one drawn square by square ({f:.1f}% differs)')
                r = await pg.evaluate('__switch()'); must(max(r) == 0, f'{n}: nothing left to build after changing the quality {r}')
            await cx.close()
        await b.close()
    srv.terminate(); print('\n'.join(out)); print('WARN TEXT:', 'FAILED' if any(x.startswith('FAIL') for x in out) else 'ALL PASS')
asyncio.run(main())
