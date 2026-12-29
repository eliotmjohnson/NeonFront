"""Record short GIFs of bots in Spectate doing specific things (for eyeballing whether they look human).

    .venv/bin/python tests/bots/clips.py                 records a standard set into clips/ (git-ignored)
    .venv/bin/python tests/bots/clips.py --out DIR

The game is stepped frame by frame (30 fps, rendered on the GPU); the last 1.5 s are kept, so each clip shows the
lead-up and 2 s after the moment. Each clip is captioned with the bot, its playstyle, rank and what it just did.
"""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); import _paths  # noqa: E401,E402  (tests/_paths.py: the tests find each other in every folder)
import argparse, asyncio, glob, io, os, re, sys, json
from collections import deque
from PIL import Image, ImageDraw, ImageFont
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from _harness import PAGE, PORT, serve, ready, CHROME_ARGS  # noqa: E402

HOOK = r'''
(() => {
  let ts = 0; const ev = [];
  const logic = dt => { gameTime += dt; game.updatePhase(dt); if (game.phase !== 'intro') for (const e of ENTITIES) if (!e.inactive && (!e.dead || e === player) && (game.live || e === player)) e.update(dt); updateExplosives(dt); game.update(dt); updateDebris(dt); updateFx(dt); };
  const oUp = Bot.prototype.update, oEng = Bot.prototype.newEngagement, oPlan = Bot.prototype.makePlan;
  Bot.prototype.update = function (dt) {
    if (this !== specTarget()) return oUp.call(this, dt);
    const before = { ...BOT_STATS.acts }; oUp.call(this, dt);
    for (const [k, v] of Object.entries(BOT_STATS.acts)) if (v > (before[k] || 0)) ev.push(k);
  };
  Bot.prototype.newEngagement = function (e, T) { oEng.call(this, e, T); if (this === specTarget()) ev.push('engage:' + Math.round(Math.abs(wrapAngle(this.anglesTo(e.pos)[0] - this.yaw)) * 57.3) + 'deg ' + Math.round(e.pos.distanceTo(this.pos)) + 'm'); };
  Bot.prototype.makePlan = function (why) { oPlan.call(this, why); if (this === specTarget() && this.plan) ev.push('plan:' + this.plan.text); };
  window.__rec = {
    start(level) { settings.difficulty = level; $('spectate').click(); $('spec').style.display = 'none';   /* the caption carries the same */ for (let i = 0; i < (INTRO_LEN + COUNT_LEN + 4) * 30; i++) logic(1 / 30); return game.phase; },
    // Watch the bot that best fits: a playstyle list, highest movement tech (or lowest rank with low=true).
    pick(styles, third, low) {
      const bots = specBots(); let best = -1, bs = -1e9;
      bots.forEach((b, i) => { if (!b.P || (styles.length && !styles.includes(b.P.style))) return; const s = low ? -b.P.rank : b.P.ab.tech + Math.random() * 0.05; if (s > bs) { bs = s; best = i; } });
      if (best < 0) best = 0; SPEC.idx = best; SPEC.init = false; if (SPEC.third !== third) specToggleView();
      const b = specTarget(); return b.name + ' ' + b.P.S.label + ' rank ' + Math.round(b.P.rank * 100);
    },
    ff(secs) { ev.length = 0; for (let i = 0; i < secs * 30; i++) logic(1 / 30); },
    step() { ts += 1000 / 30; frame(ts); const out = ev.splice(0); const b = specTarget();
      return { ev: out, cap: b ? `${b.name} · ${b.P.S.label} · rank ${Math.round(b.P.rank * 100)}` : '', plan: b && b.plan ? b.plan.text : '', state: b ? b.state : '', dead: b ? b.dead : true, t: gameTime }; },
  };
})();
'''


def page_html(hook=HOOK):
    src = open(f'{ROOT}/src/shell.html').read()
    js = '\n'.join(open(f).read() for f in sorted(glob.glob(f'{ROOT}/src/*/0*.js'), key=os.path.basename))
    lines = js.split('\n'); imports = [l for l in lines if l.startswith('import ')]; body = '\n'.join(l for l in lines if not l.startswith('import '))
    if os.environ.get('NF_NODRAW') == '2': hook = 'composer.render = () => {};\n' + hook   # 2: no pictures at all, for tests that play hundreds of frames but only look at menus and numbers
    body = body.replace('/*TEST_HOOK*/', hook).replace('requestAnimationFrame(frame);\n', '')
    # NF_NODRAW=1 (no light bake, no warm-up) is done in _harness.py, for every test
    html = src.replace('<!--SCRIPT-->', '<script type="importmap">{"imports":{"three":"/node_modules/three/build/three.module.js","three/addons/":"/node_modules/three/examples/jsm/"}}</script><script type="module">\n' + '\n'.join(imports) + '\n{\n' + body + '\nwindow.__ready = 1;\n}\n</script>')
    return re.sub(r'<link[^>]*fonts\.googleapis[^>]*>', '', html)


try: FONT = ImageFont.truetype('/System/Library/Fonts/Supplemental/Arial Bold.ttf', 18)
except Exception: FONT = ImageFont.load_default()


def save_gif(frames, caps, path):
    imgs = []
    for i, (png, cap) in enumerate(zip(frames, caps)):
        if i % 2: continue   # 15 fps
        im = Image.open(io.BytesIO(png)).convert('RGB'); d = ImageDraw.Draw(im)
        d.rectangle([0, im.height - 30, im.width, im.height], fill=(0, 0, 0)); d.text((10, im.height - 26), cap, fill=(255, 230, 90), font=FONT)
        imgs.append(im.quantize(colors=128, method=Image.Quantize.FASTOCTREE))
    imgs[0].save(path, save_all=True, append_images=imgs[1:], duration=66, loop=0, optimize=True)
    # A contact sheet (every 4th kept frame) for a quick look without playing it.
    sheet_frames = imgs[::4][:12]; w, h = sheet_frames[0].width // 2, sheet_frames[0].height // 2
    sheet = Image.new('RGB', (w * 4, h * ((len(sheet_frames) + 3) // 4)))
    for k, f in enumerate(sheet_frames): sheet.paste(f.convert('RGB').resize((w, h)), ((k % 4) * w, (k // 4) * h))
    sheet.save(path.replace('.gif', '_sheet.jpg'), quality=80)


# Each job: map/mode, who to watch, first or third person, which events make a clip, how many, max game seconds.
JOBS = [
    dict(name='aim-high', hash='#mode=tdm', styles=[], third=False, low=False, want=['engage'], n=2, secs=150, level='master'),
    dict(name='aim-low', hash='#mode=tdm', styles=[], third=False, low=True, want=['engage'], n=2, secs=150, level='recruit'),
    dict(name='moves', hash='#mode=tdm', styles=['slayer', 'flanker'], third=True, low=False, want=['slide:', 'hop:jump-shot', 'hop:dodge', 'dbl:air-dodge', 'crouch:strafe-spam', 'hop:bhop'], n=4, secs=240, level='veteran'),
    dict(name='patient', hash='#map=spire&mode=tdm', styles=['anchor', 'lurker'], third=True, low=False, want=['peek:', 'prone:', 'nade:', 'crouch:low-cover'], n=3, secs=240, level='veteran'),
    dict(name='cancel', hash='#map=zenith&mode=tdm', styles=['slayer', 'flanker'], third=True, low=False, want=['hop:slide-cancel'], n=2, secs=60, level='master'),
    dict(name='support', hash='#map=zenith&mode=hp', styles=['support'], third=False, low=False, want=['plan:', 'crouch:', 'nade:'], n=3, secs=60, level='regular'),
    dict(name='corner', hash='#map=zenith&mode=tdm', styles=['anchor', 'objective', 'support', 'lurker'], third=False, low=False, want=['peek:corner-contact', 'peek:corner-sightline'], n=3, secs=60, level='master'),
    dict(name='gaps', hash='#map=zenith&mode=hp', styles=['objective', 'flanker', 'slayer'], third=True, low=False, want=['hop:gap'], n=3, secs=150, level='veteran'),
    dict(name='hill', hash='#map=spire&mode=hp', styles=['objective', 'support'], third=True, low=False, want=['nade:hill-clear', 'plan:rotate', 'engage', 'slide:'], n=2, secs=200, level='regular'),
]


async def record(br, job, out, log):
    pg = await br.new_page(viewport={'width': 800, 'height': 450}); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    await pg.goto(f'http://localhost:{PORT}/{PAGE}{job["hash"]}'); await ready(pg)
    await pg.evaluate(f"window.__rec.start('{job['level']}')")
    who = await pg.evaluate(f"window.__rec.pick({json.dumps(job['styles'])}, {str(job['third']).lower()}, {str(job['low']).lower()})")
    log.append(f"{job['name']}: watching {who}")
    buf, caps = deque(maxlen=45), deque(maxlen=45); saved = 0; pending = None; frames = 0
    while saved < job['n'] and frames < job['secs'] * 30:
        r = await pg.evaluate('window.__rec.step()'); frames += 1
        png = await pg.screenshot(type='jpeg', quality=75)
        hit = next((e for e in r['ev'] if any(e.startswith(w) for w in job['want'])), None)
        if hit and not pending and not r['dead']: pending = {'label': hit, 'left': 60, 'frames': list(buf), 'caps': list(caps), 't': r['t'], 'more': []}
        cap = f"{r['cap']}  ·  {pending['label'] if pending else r['state']}  ·  plan: {r['plan']}"
        if pending:
            pending['frames'].append(png); pending['caps'].append(cap); pending['more'] += r['ev']; pending['left'] -= 1
            if pending['left'] <= 0:
                saved += 1; fn = f"{out}/{job['name']}-{saved}-{re.sub(r'[^a-z0-9]+', '-', pending['label'].lower()).strip('-')}.gif"
                save_gif(pending['frames'], pending['caps'], fn)
                log.append(f"  saved {os.path.basename(fn)} at t={pending['t']:.0f}s; then: {', '.join(e for e in pending['more'] if not e.startswith('plan'))[:150]}")
                pending = None
        buf.append(png); caps.append(cap)
    if errs: log.append('  PAGEERROR ' + '; '.join(errs[:3]))
    await pg.close()


async def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--out', default=os.path.join(ROOT, 'tests', 'out', 'clips')); ap.add_argument('--only'); a = ap.parse_args()
    os.makedirs(a.out, exist_ok=True)
    open(f'{ROOT}/tests/{PAGE}', 'w').write(page_html()); srv = serve()
    jobs = [j for j in JOBS if not a.only or j['name'] == a.only]
    async with async_playwright() as p:
        br = await p.chromium.launch(channel='chrome', headless=True, args=CHROME_ARGS)
        logs = [[] for _ in jobs]
        await asyncio.gather(*(record(br, j, a.out, l) for j, l in zip(jobs, logs)))
        await br.close()
    srv.terminate()
    for l in logs: print('\n'.join(l))

if __name__ == "__main__": asyncio.run(main())
