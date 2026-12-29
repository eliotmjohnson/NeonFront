"""Audio that stops in the middle of a match must come back by itself: stopped, frozen, closed, a poisoned mixer, a changed device; and be left alone otherwise."""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); import _paths  # noqa: E401,E402  (tests/_paths.py: the tests find each other in every folder)
import asyncio, os, sys
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from clips import page_html  # noqa: E402
from _harness import PAGE, PORT, serve, ready, CHROME_ARGS, few  # noqa: E402
from playwright.async_api import async_playwright  # noqa: E402
HOOK = r"""
{ const loop = ts => { frame(ts); requestAnimationFrame(loop); }; requestAnimationFrame(loop);
  let peak = 0, seen = null, an = null; const buf = new Float32Array(2048);
  /* a steady stream of shots, and an ear of our own on whatever mixer is in use */
  setInterval(() => { const c = audio.ctx; if (!c || !audio.smp.rifle) return; if (seen !== c) { seen = c; an = c.createAnalyser(); audio.vol.connect(an); } play2D('hit', 1); gunSound(player, 'rifle', player.pos, true); an.getFloatTimeDomainData(buf); if (c.state === 'running') for (const v of buf) if (Number.isFinite(v)) peak = Math.max(peak, Math.abs(v)); }, 60);
  window.__start = () => { document.getElementById('spectate').click(); game.phase = 'countdown'; game.phaseT = COUNT_LEN - 0.2; intro.end(); };
  window.__loud = () => { const p = peak; peak = 0; return p; };
  window.__s = () => ({ state: audio.ctx.state, fixes: health.fixes, ready: !!audio.smp.rifle && health.ran });
  window.__break = k => { const c = audio.ctx;
    if (k === 'off') { health.off = true; c.suspend(); }
    if (k === 'stopped') c.suspend();
    if (k === 'frozen') { c.resume = () => Promise.reject(new Error('no device')); c.suspend(); }
    if (k === 'closed') c.close();
    if (k === 'poisoned') { const b = c.createBuffer(1, 4800, 48000); b.getChannelData(0).fill(NaN); const s = c.createBufferSource(); s.buffer = b; s.connect(audio.lp); s.start(); }
    /* far more work than the audio thread can do: it says "running" but falls behind */
    if (k === 'overloaded') { const o = c.createOscillator(); o.start(); for (let i = 0; i < 9000; i++) { const p = c.createPanner(); p.panningModel = 'HRTF'; o.connect(p).connect(audio.lp); } }
    if (k === 'device') navigator.mediaDevices.dispatchEvent(new Event('devicechange')); }; }
"""
bad = []
def check(ok, what): print(('PASS ' if ok else 'FAIL ') + what); ok or bad.append(what)
async def main():
    open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), PAGE), 'w').write(page_html(HOOK)); srv = serve()
    async with async_playwright() as p:
        b = await p.chromium.launch(channel='chrome', headless=True, args=CHROME_ARGS + ['--autoplay-policy=no-user-gesture-required'])
        async def one(kind, rebuilt):
            pg = await b.new_page(viewport={'width': 480, 'height': 270}); pg.on('pageerror', lambda e: check(False, f'{kind}: page error {e}'))
            await pg.goto(f'http://localhost:{PORT}/{PAGE}'); await ready(pg); await pg.evaluate('window.__start()'); await pg.wait_for_function('window.__s().ready', timeout=30000)
            await pg.evaluate('window.__loud()'); await pg.wait_for_timeout(1500); before = await pg.evaluate('window.__loud()'); await pg.evaluate('k => window.__break(k)', kind)
            await pg.wait_for_timeout(4000); await pg.evaluate('window.__loud()'); await pg.wait_for_timeout(1500); after, s = await pg.evaluate('window.__loud()'), await pg.evaluate('window.__s()')
            text = f"{kind}: peak {before:.2f} before, {after:.2f} 4 s after; {s['state']}, rebuilt {s['fixes']}x"
            if kind == 'off': check(before > .1 and after == 0, 'without the watchdog it stays silent (' + text + ')')
            else: check(before > .1 and after > .1 and s['fixes'] == rebuilt, text)
            await pg.close()
        r = await few(*[one(*a) for a in (('none', 0), ('off', 0), ('stopped', 0), ('frozen', 1), ('closed', 1), ('poisoned', 1), ('device', 1), ('overloaded', 1))], return_exceptions=True)
        for e in r: isinstance(e, BaseException) and check(False, f'{type(e).__name__}: {str(e)[:200]}')
        await b.close()
    srv.terminate(); print('AUDIO RECOVERY TEST: ' + ('ALL PASS' if not bad else f'{len(bad)} FAILED')); return bool(bad)
sys.exit(asyncio.run(main()))
