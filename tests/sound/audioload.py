"""The mixer must not get heavier as a match goes on (it did: sound broke off mid-match on 2026-12-23). A bot match through the game's own mixer, offline:
every part a finished sound used must be unplugged again. Prints the work per second of sound; judges by parts left plugged in, which doesn't depend on load.
    .venv/bin/python tests/sound/audioload.py [map] [seconds]"""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); import _paths  # noqa: E401,E402  (tests/_paths.py: the tests find each other in every folder)
import asyncio, os, sys
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from clips import page_html  # noqa: E402
from _harness import PAGE, PORT, serve, ready, CHROME_ARGS  # noqa: E402
from playwright.async_api import async_playwright  # noqa: E402
MAPID, SECS = (sys.argv + ['spire'])[1] if len(sys.argv) > 1 else 'spire', int(sys.argv[2]) if len(sys.argv) > 2 else 40
HOOK = r'''
{ window.__run = async (map, secs) => {
  switchMap(map); settings.difficulty = 'veteran'; document.getElementById('spectate').click(); audio.ctx?.close?.(); audio.ctx = null;
  const logic = dt => { gameTime += dt; game.updatePhase(dt); if (game.phase !== 'intro') for (const e of ENTITIES) if (!e.inactive && (!e.dead || e === player) && (game.live || e === player)) e.update(dt); updateExplosives(dt); game.update(dt); };
  for (let i = 0; i < (INTRO_LEN + COUNT_LEN + 7) * 60; i++) logic(1 / 60);
  const SR = 48000, ctx = new OfflineAudioContext(2, SR * secs, SR); buildMixer(ctx, ctx.destination);
  await Promise.all(Object.entries(SFX_DATA).map(([k, l]) => loadSample(ctx, k, l)));
  const open = new Set(), step = 1 / 30, q = 128 / SR, rows = []; let made = 0, left = 0, work = 0, sec = 0, err = '';
  for (const k of ['createPanner', 'createGain', 'createBiquadFilter', 'createBufferSource']) { const f = ctx[k].bind(ctx); ctx[k] = () => { const n = f(), d = n.disconnect.bind(n); made++; open.add(n); n.disconnect = (...a) => { if (!a.length) open.delete(n); return d(...a); }; return n; }; }
  let last = -1; for (let i = 1; i < secs / step; i++) { const t = Math.ceil(i * step / q) * q; if (t === last || t >= secs) continue; last = t;
    ctx.suspend(t).then(() => { const n = performance.now(); if (left) work += n - left; try { if (t < secs - 8) { logic(step / 2); logic(step / 2); } spectateCamera(step); updateAudio(step, 0); } catch (e) { err ||= String(e.stack); }
      if (t >= sec + 5) { sec += 5; rows.push(Math.round(work / 5)); work = 0; } left = performance.now(); ctx.resume(); }); }
  await ctx.startRendering(); await new Promise(r => setTimeout(r, 600)); return { rows, made, open: open.size, err }; }; }
'''
async def main():
    open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), PAGE), 'w').write(page_html(HOOK)); srv = serve(); r = None
    async with async_playwright() as p:
        b = await p.chromium.launch(channel='chrome', headless=True, args=CHROME_ARGS + ['--autoplay-policy=no-user-gesture-required'])
        for _ in range(3):   # Chrome's offline audio now and then freezes on a page's first render: start over
            pg = await b.new_page(viewport={'width': 480, 'height': 270}); await pg.goto(f'http://localhost:{PORT}/{PAGE}'); await ready(pg)
            try: r = await asyncio.wait_for(pg.evaluate('([m, s]) => window.__run(m, s)', [MAPID, SECS]), 60); break
            except asyncio.TimeoutError: await pg.close()
        await b.close()
    srv.terminate()
    if not r: print('FAIL the render never finished'); return True
    ok = not r['err'] and r['made'] > 500 and r['open'] < r['made'] * 0.02
    print(f"{MAPID}: ms of work per second of sound, every 5 s: {r['rows']} {r['err'][:300]}")
    print(f"{'PASS' if ok else 'FAIL'} finished sounds are unplugged: {r['open']} of {r['made']} parts left after the last sound"); return not ok
sys.exit(asyncio.run(main()))
