"""Takes the picture of every map for its loading screen (Eliot, 2027-01-01: the best part of each map, good angles, good light) -> img/<map>.jpg
  .venv/bin/python tools/maps/pictures.py            all maps (~1 min)
  .venv/bin/python tools/maps/pictures.py eden,spire  some
Run it again after changing how a map looks. CAMS: where the camera stands and what it looks at: grid x, height (m), grid y, each; then the angle of view."""
import sys, os, io, asyncio; ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); T = ROOT + '/tests'; sys.path.insert(0, T); import _paths  # noqa
from clips import page_html
from _harness import PAGE, PORT, serve, ready, CHROME_ARGS
from playwright.async_api import async_playwright
from PIL import Image
CAMS = {
    'skydock': [27.5, 9, 25, 13, 4, 11, 60],            # over the domes to the ringed planet
    'spire': [3.3, 1.5, 18.5, -1, 2.2, 11, 72],         # the sunset through the glass front
    'zenith': [-2, 10, 37, 18, 2, 15, 62],              # the whole station over the planet
    'asteroid': [14.2, 1.2, 21.2, 18.8, 6.5, 16.5, 72], # up the drill rig from the bottom of the pit
    'dreadnought': [18.5, 3, 15, 27, 3.5, 20.5, 72],    # the hangar, a fighter, the planet outside
    'tether': [17.8, 2.4, 26.5, 19.6, 8.5, 18, 78],     # up at the anchor ring
    'undercity': [17.8, 4, 12.3, 13.5, 3.5, 18, 68],    # the night market in the rain
    'foundry': [20, 8, 13.5, 15.5, 2.5, 20, 70],        # the Cradle with an android in its ring
    'eden': [18, 0.4, 24.4, 18, 8, 18.5, 80],                # from the ground at the door on the colour split, up the trunk into the leaves (Eliot chose it)
}
HOOK = r'''window.__pic = (id, c) => { settings.quality = 'ultra'; if (id !== MAP_ID) switchMap(id); applyQuality(); for (const _ of warmUp()); stageLeave(); document.querySelectorAll('body>*').forEach(e => { if (e.tagName !== 'SCRIPT' && !e.contains(renderer.domElement)) e.style.visibility = 'hidden'; });
  const w = (x, y, h) => gridToWorld(x, y).setY(h); camera.position.copy(w(c[0], c[2], c[1])); camera.lookAt(w(c[3], c[5], c[4])); camera.fov = c[6]; camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); vmScene.visible = false; vmPass.enabled = false; setNear(0.2); updateTraffic(6); for (let k = 0; k < 20; k++) { updateFx(0.016); updateSpace(0.1); } for (let k = 0; k < 4; k++) composer.render(); };'''
async def main():
    ids = sys.argv[1].split(',') if len(sys.argv) > 1 else list(CAMS); open(f'{T}/{PAGE}', 'w').write(page_html(HOOK)); srv = serve(); os.makedirs(ROOT + '/img', exist_ok=True)
    async with async_playwright() as p:
        b = await p.chromium.launch(channel='chrome', headless=True, args=CHROME_ARGS)
        async def some(L):
            if not L: return
            pg = await b.new_page(viewport={'width': 1920, 'height': 1080}); pg.on('pageerror', lambda e: print('ERR', e)); await pg.goto(f'http://localhost:{PORT}/{PAGE}#map={L[0]}&mode=tdm'); await ready(pg)
            for m in L:
                await pg.evaluate('([m, c]) => __pic(m, c)', [m, CAMS[m]]); im = Image.open(io.BytesIO(await pg.screenshot())).convert('RGB'); im.save(f'{ROOT}/img/{m}.jpg', quality=82, optimize=True, progressive=True); print(m, os.path.getsize(f'{ROOT}/img/{m}.jpg') // 1024, 'KB')
            await pg.close()
        await asyncio.gather(some(ids[::2]), some(ids[1::2])); await b.close()
    srv.terminate()
asyncio.run(main())
