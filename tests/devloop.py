# The automatic training loop and the production build.
# Dev (ml/serve.py with its own temp data folder): a scripted player plays matches through the helper -> each match is
# uploaded and saved on disk with the habits -> training starts by itself after the threshold -> the game picks the new
# model up; a model that arrives mid-match waits for the next match; a match recorded while the helper is unreachable is
# sent once it's back.
# Production (build.py): no training controls, the Trained option is still in the menu, the built-in model and habits
# are used, and nothing is recorded or saved.
import asyncio, glob, json, os, re, shutil, socket, subprocess, sys, tempfile, time, urllib.request
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
from _harness import PAGE, PORT, serve, ready
sys.path.insert(0, ROOT)
import build
PY = f'{ROOT}/ml/.venv/bin/python'
LOCAL3 = '<script type="importmap">{"imports":{"three":"/node_modules/three/build/three.module.js","three/addons/":"/node_modules/three/examples/jsm/"}}</script>'
hook = r'''window.__eval = s => eval(s);
window.__play = (rounds) => {   // one scripted match (crouch close, ADS + prone far, sprint when nobody's in view), then save it
  settings.learn = true; $('play').click();
  for (let i = 0; i < Math.ceil((INTRO_LEN + COUNT_LEN + 1) * 30); i++) { gameTime += 1/30; game.updatePhase(1/30); }
  const foe = ENTITIES.find(e => e.team !== player.team && !e.inactive);
  const open = []; for (let y = 2; y < MAP.h - 2; y++) for (let x = 2; x < MAP.w - 2; x++) if (MAP.walkable(x, y)) open.push(MAP.toWorld(x, y));
  const step = () => { player.onGround = true; gameTime += 0.1; recordTick(0.1); };
  for (let r = 0; r < rounds; r++) {
    const d = [8, 12, 20, 30][r % 4]; let a, b;
    for (let k = 0; k < 4000; k++) { a = open[randInt(0, open.length - 1)]; const g = Math.random() * 6.28; b = V3(a.x + Math.cos(g) * d, 0, a.z + Math.sin(g) * d); if (MAP.walkable(...MAP.cellOf(b)) && lineClear(V3(a.x, 1.6, a.z), V3(b.x, 1.5, b.z))) break; }
    player.pos.set(a.x, 0, a.z); foe.pos.set(b.x, 0, b.z); foe.dead = false; NREC.lastT = -9;
    player.yaw = yawTo(player.pos, foe.pos); player.setStance(d < 15 ? 'crouch' : d > 25 ? 'prone' : 'stand'); player.ads = d < 15 ? 0 : 1; player.sprint = false; player.vel.set(0, 0, 0);
    for (let i = 0; i < 15; i++) step();
    const back = foe.pos.clone(); foe.pos.set(5000, 0, 5000); player.setStance('stand'); player.ads = 0; player.sprint = true; player.vel.copy(dirFrom(player.yaw, 0)).multiplyScalar(8);
    for (let i = 0; i < 10; i++) step();
    foe.pos.copy(back); player.sprint = false;
  }
  game.finish(false, 0); game.state = 'menu'; return NN.recMatches;
};
'''


def free_port():
    s = socket.socket(); s.bind(('127.0.0.1', 0)); p = s.getsockname()[1]; s.close(); return p


def get(port, path):
    return json.loads(urllib.request.urlopen(f'http://127.0.0.1:{port}{path}', timeout=10).read())


async def main():
    tmp = tempfile.mkdtemp(prefix='nf-devloop-')
    page = f'{ROOT}/tests/{PAGE}'
    html = build.build(hook=hook)
    html = re.sub(r'<script type="importmap">.*?</script>', LOCAL3, html, count=1)
    html = re.sub(r'<link[^>]*fonts\.googleapis[^>]*>', '', html).replace('\n}\n</script>', '\nwindow.__ready = 1;\n}\n</script>', 1)
    open(page, 'w').write(html)
    hp = free_port()
    helper = subprocess.Popen([PY, '-u', f'{ROOT}/ml/serve.py', '--port', str(hp), '--data', f'{tmp}/data', '--model', f'{tmp}/model.json',
                               '--train-after', '0.5', '--train-args', '--epochs 8', '--page', page, '--static', f'{ROOT}/tests'],
                              stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
    for _ in range(100):
        try: get(hp, '/api/status'); break
        except Exception: time.sleep(0.1)
    srv = serve()   # for the production page
    logs = []
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch(channel='chrome', headless=True, args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
            ctx = await b.new_context(viewport={'width': 1280, 'height': 720}); pg = await ctx.new_page()
            pg.on('pageerror', lambda e: logs.append(f'PAGEERROR: {e}'))
            await pg.goto(f'http://127.0.0.1:{hp}/'); await ready(pg)
            # 1) Two matches through the helper: uploaded, saved with habits, and training starts by itself.
            await pg.evaluate('window.__play(24)'); await pg.wait_for_timeout(500)
            await pg.evaluate('window.__play(24)'); await pg.wait_for_timeout(500)
            st = get(hp, '/api/status')
            files = glob.glob(f'{tmp}/data/matches/*.json')
            print(f"{'PASS' if len(files) == 2 and os.path.exists(f'{tmp}/data/habits.json') else 'FAIL'} uploads: {len(files)} match files on disk, habits saved {os.path.exists(f'{tmp}/data/habits.json')}, helper sees {st['matches']} matches ({st['minutes']:.1f} min)")
            t0 = time.time()
            while time.time() - t0 < 180 and not (get(hp, '/api/status')['model']): await asyncio.sleep(0.5)
            while time.time() - t0 < 180 and get(hp, '/api/status')['training']: await asyncio.sleep(0.5)   # the 2nd match may start a 2nd run
            st = get(hp, '/api/status')
            print(f"{'PASS' if st['model'] else 'FAIL'} auto-training: model after {time.time() - t0:.0f}s, last run: {st['last']}")
            # 2) The game picks it up (in the menu: straight away).
            await pg.evaluate("window.__eval('nnServerCheck()')"); await pg.wait_for_timeout(800)
            have = await pg.evaluate("window.__eval('NN.model && NN.model.j.meta.trained')")
            panel = await pg.evaluate("window.__eval(\"[...$('trainedinfo').children].map(d => d.textContent).join(' / ')\")")
            print(f"{'PASS' if have == st['model']['trained'] else 'FAIL'} game loaded the helper's model ({have}) | panel: {panel[:260]}")
            # 3) A newer model arriving mid-match waits for the next match.
            j = json.load(open(f'{tmp}/model.json')); j['meta']['trained'] = '2099-01-01T00:00:00'; json.dump(j, open(f'{tmp}/model.json', 'w'))
            await pg.evaluate("window.__eval(\"game.state = 'play'; game.over = false; nnServerCheck()\")"); await pg.wait_for_timeout(800)
            mid = await pg.evaluate("window.__eval('[NN.model.j.meta.trained, !!SRV.pending]')")
            await pg.evaluate("window.__eval(\"game.state = 'menu'; nnMatchStart()\")"); await pg.wait_for_timeout(500)
            after = await pg.evaluate("window.__eval('NN.model.j.meta.trained')")
            print(f"{'PASS' if mid[0] == have and mid[1] and after == '2099-01-01T00:00:00' else 'FAIL'} mid-match: kept {mid[0]} (new one waiting {mid[1]}), next match uses {after}")
            # 4) Helper unreachable during a match: kept in the browser, sent when it's back.
            await pg.evaluate("window.__eval(\"window.__realFetch = window.fetch; window.fetch = (u, o) => String(u).includes('/api/match') ? Promise.reject(new Error('offline')) : window.__realFetch(u, o)\")")
            await pg.evaluate('window.__play(12)'); await pg.wait_for_timeout(500)
            n_off = len(glob.glob(f'{tmp}/data/matches/*.json'))
            await pg.evaluate("window.__eval('window.fetch = window.__realFetch; nnServerCheck()')"); await pg.wait_for_timeout(2000)
            n_back = len(glob.glob(f'{tmp}/data/matches/*.json'))
            print(f"{'PASS' if n_off == 2 and n_back == 3 else 'FAIL'} offline match: {n_off} files while unreachable, {n_back} after it came back")
            await pg.close()

            # 5) Production build with that model and habits built in.
            nf = {'dev': False, 'model': json.load(open(f'{tmp}/model.json')), 'habits': json.load(open(f'{tmp}/data/habits.json'))}
            prod = build.build(nf, hook=hook)
            prod = re.sub(r'<script type="importmap">.*?</script>', LOCAL3, prod, count=1)
            prod = re.sub(r'<link[^>]*fonts\.googleapis[^>]*>', '', prod).replace('\n}\n</script>', '\nwindow.__ready = 1;\n}\n</script>', 1)
            open(page, 'w').write(prod)
            pg = await ctx.new_page(); pg.on('pageerror', lambda e: logs.append(f'PAGEERROR: {e}'))
            await pg.goto(f'http://localhost:{PORT}/{PAGE}'); await ready(pg)
            r = await pg.evaluate("""window.__eval(`(() => {
              const hidden = [...document.querySelectorAll('.devonly')].map(el => el.classList.contains('hidden'));
              const opt = [...document.querySelectorAll('select[data-setting=difficulty] option')].map(o => o.textContent);
              localStorage.removeItem(TR_KEY);
              const recs0 = NN.recMatches; settings.difficulty = 'trained';
              $('play').click(); for (let i = 0; i < 30 * 40; i++) { gameTime += 1/30; game.updatePhase(1/30); if (game.phase !== 'intro') for (const e of ENTITIES) if (!e.inactive && !e.dead) e.update(1/30); game.update(1/30); recordTick(1/30); }
              const b = ENTITIES.find(e => !e.isPlayer && !e.inactive);
              game.finish(false, 0);
              return { DEV, hidden, trainedOption: opt.find(t => t.startsWith('Trained')), model: NN.model && NN.model.j.meta.trained, habitsBuiltIn: TR.st.alive > 0, botLvl: b.lvl, netRan: !!(b.nnS && b.nnS.out),
                recorded: !!NREC.match || NN.recMatches !== recs0, savedHabits: localStorage.getItem(TR_KEY) !== null };
            })()`)""")
            ok = (not r['DEV']) and all(r['hidden']) and r['trainedOption'] and r['model'] == nf['model']['meta']['trained'] and r['habitsBuiltIn'] and r['botLvl'] == 'trained' and r['netRan'] and not r['recorded'] and not r['savedHabits']
            print(f"{'PASS' if ok else 'FAIL'} production build: {json.dumps(r)}")
            await b.close()
    finally:
        helper.terminate(); srv.terminate()
        out = helper.stdout.read() if helper.stdout else ''
        shutil.rmtree(tmp, ignore_errors=True)
    print('helper log: ' + ' | '.join(l for l in out.splitlines() if l.strip())[:600])
    print('\n'.join(logs) or 'PASS no page errors')

asyncio.run(main())
