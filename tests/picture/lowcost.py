"""Where the time goes on a phone's Low setting: processor per part (slowed 4x), draw calls, and what each thing costs the graphics chip when it's left out.
Usage: tests/picture/lowcost.py [maps] [--quality low]. Compare numbers with each other, not with a real phone. Run it alone."""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); import _paths  # noqa: E401,E402  (tests/_paths.py: the tests find each other in every folder)
import asyncio, os, sys
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from clips import page_html  # noqa: E402
from _harness import PAGE, PORT, serve, ready, CHROME_ARGS  # noqa: E402
from playwright.async_api import async_playwright  # noqa: E402
HOOK = r'''
{ const raf = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = f => f === frame ? 0 : raf(f); let ts = performance.now(); const gl = renderer.getContext(), px = new Uint8Array(4), nap = () => new Promise(r => setTimeout(r));
const play = async (n, each) => { for (let i = 0; i < n; i++) { player.health = player.maxHealth = 1e7; player.yaw += 0.02; ts += 1000 / 60; frame(ts); each?.(); if (i % 6 === 5) await nap(); } };
window.__start = async q => { settings.quality = q; settings.battery = false; perf.ceiling = perf.scale = 1; applyQuality(); trackPerf = () => {}; document.getElementById('play').click(); intro.end(); game.phase = 'live'; await play(200); return [renderer.domElement.width, renderer.domElement.height]; };
window.__cpu = async () => { const spent = {}, un = []; const wrap = (o, k, n) => { const f = o[k]; o[k] = function (...a) { const c = performance.now(); try { return f.apply(this, a); } finally { spent[n] = (spent[n] || 0) + performance.now() - c; } }; un.push(() => { o[k] = f; }); };
  wrap(composer, 'render', 'draw'); wrap(hud, 'update', 'hud'); wrap(Bot.prototype, 'update', 'bots'); wrap(player, 'update', 'you'); const ua = updateAudio; updateAudio = (...a) => { const c = performance.now(); ua(...a); spent.sound = (spent.sound || 0) + performance.now() - c; }; const uf = updateFx; updateFx = (...a) => { const c = performance.now(); uf(...a); spent.effects = (spent.effects || 0) + performance.now() - c; }; const cp = cullProps; cullProps = (...a) => { const c = performance.now(); cp(...a); spent.cull = (spent.cull || 0) + performance.now() - c; };
  const f0 = renderer.info.autoReset; renderer.info.autoReset = false; let calls = 0, tris = 0, all = 0; const t = []; for (let i = 0; i < 240; i++) { renderer.info.reset(); player.health = 1e7; player.yaw += 0.02; ts += 1000 / 60; const c = performance.now(); frame(ts); const d = performance.now() - c; all += d; t.push(d); calls += renderer.info.render.calls; tris += renderer.info.render.triangles; if (i % 6 === 5) await nap(); }
  renderer.info.autoReset = f0; un.forEach(f => f()); updateAudio = ua; updateFx = uf; cullProps = cp; t.sort((a, b) => a - b); return { all: all / 240, p95: t[228], calls: calls / 240, tris: tris / 240, spent: Object.fromEntries(Object.entries(spent).map(([k, v]) => [k, +(v / 240).toFixed(2)])) }; };
window.__gpu = async () => { const views = []; await play(4 * 40, () => {}); for (let i = 0; i < 4; i++) views.push([player.yaw + i * 1.57, 0]); const out = {};
  const cost = () => { let sum = 0; for (const v of views) { camera.rotation.set(0, v[0], 0); camera.updateMatrixWorld(); cullProps(); const t = []; for (let i = 0; i < 7; i++) { const a = performance.now(); for (let k = 0; k < 3; k++) composer.render(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); t.push((performance.now() - a) / 3); } t.sort((a, b) => a - b); sum += t[2]; } return sum / views.length; };
  const hide = f => { const L = []; for (const S of [scene]) S.traverse(o => { if ((o.isMesh || o.isSprite || o.isPoints) && o.visible && f(o)) { L.push(o); o.visible = false; } }); return () => L.forEach(o => { o.visible = true; }); };
  const V = { base: () => () => {}, 'no 4x smoothing': () => { for (const r of [composer.renderTarget1, composer.renderTarget2]) { r.samples = 0; r.dispose(); } return () => { for (const r of [composer.renderTarget1, composer.renderTarget2]) { r.samples = 4; r.dispose(); } }; }, 'flat materials': () => { scene.overrideMaterial = new THREE.MeshBasicMaterial(); return () => { scene.overrideMaterial = null; }; }, 'no point lights': () => { const L = FLASHES.map(f => f.light); L.push(keyLight); L.forEach(l => { l.visible = false; }); return () => L.forEach(l => { l.visible = true; }); }, 'no soldiers': () => hide(o => o.isSkinnedMesh), 'no gun': () => { vmPass.enabled = false; return () => { vmPass.enabled = true; }; }, 'no map': () => hide(o => { for (; o; o = o.parent) if (o === world.mapRoot) return true; }), 'half the pixels': () => { perf.scale = 0.707; resize(); return () => { perf.scale = 1; resize(); }; }, 'no sharpening': () => { finalPass.uniforms.uSharp.value = 0; return () => { finalPass.uniforms.uSharp.value = POST.sharpen; }; } };
  for (const k in V) { const back = V[k](); cost(); out[k] = +cost().toFixed(2); back(); await nap(); } out['base again'] = +cost().toFixed(2); return out; };
}
'''
async def main():
    a = [x for x in sys.argv[1:] if not x.startswith('--') and x not in ('low', 'medium')] or ['skydock', 'undercity']; q = sys.argv[sys.argv.index('--quality') + 1] if '--quality' in sys.argv else 'low'; open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), PAGE), 'w').write(page_html(HOOK)); srv = serve()
    async with async_playwright() as p:
        b = await p.chromium.launch(channel='chrome', headless=True, args=CHROME_ARGS)
        for m in a:
            cx = await b.new_context(viewport={'width': 951, 'height': 669}, device_scale_factor=3, is_mobile=True, has_touch=True); pg = await cx.new_page(); pg.set_default_timeout(120000); pg.on('pageerror', lambda e: print('PAGE ERROR', e)); await pg.goto(f'http://localhost:{PORT}/{PAGE}#map={m}&mode=hp'); await ready(pg); size = await pg.evaluate(f"__start('{q}')")
            cdp = await cx.new_cdp_session(pg); await cdp.send('Emulation.setCPUThrottlingRate', {'rate': 4}); c = await pg.evaluate('__cpu()'); await cdp.send('Emulation.setCPUThrottlingRate', {'rate': 1}); g = await pg.evaluate('__gpu()'); await cx.close()
            print(f"{m} {q} {size}: processor {c['all']:.1f} ms a picture (95%: {c['p95']:.1f}), {c['calls']:.0f} draw calls, {c['tris'] / 1000:.0f}k triangles; {c['spent']}\n   graphics chip: " + ', '.join(f'{k} {v}' for k, v in g.items()), flush=True)
        await b.close()
    srv.terminate()
if __name__ == '__main__': asyncio.run(main())
