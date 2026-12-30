"""The android in the menu: its gestures glide (no hand or head jumps from one picture to the next), nobody holds a gun in the air, and they come well spaced, mixed, with a funny one now and then."""
import sys, os, asyncio
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')); import _paths
from _paths import HERE
from _harness import PAGE, PORT, serve, ready, CHROME_ARGS
from clips import page_html
from playwright.async_api import async_playwright
H = open(HERE + '/_clip.js').read() + r"""window.__gest = () => { const out = [], must = (ok, t) => out.push((ok ? 'PASS ' : 'FAIL ') + t), all = [...Object.keys(GESTURES), ...Object.keys(FUNNY)], q = new THREE.Quaternion();
  for (const gun of ['rifle', 'longbow', 'gemini']) { settings.primary = gun; GEST.id = null; GEST.wait = 1e9; stageTick(1 / 60); const m = STAGE.m, list = m.dual ? G_DUAL : all; let worst = [0, ''], turn = [0, ''], off = [0, ''];
    for (const id of list) { let last = null; GEST.id = id; GEST.t = 0; const L = GESTURES[id] || FUNNY[id], n = Math.ceil((L[L.length - 1][0] + 0.5) * 60); GEST.wait = 1e9;
      for (let i = 0; i < n; i++) { stageTick(1 / 60); if (!GEST.id) GEST.wait = 1e9; const now = [m.P[SKB.LeftHand] || m.arms[0] && m.P[m.arms[0].h], m.P[SKB.RightHand] || m.arms[1] && m.P[m.arms[1].h]].map(v => v.clone()), head = m.W[SKB.Head].clone();
        if (last) { now.forEach((v, k) => { const d = v.distanceTo(last.now[k]); if (d > worst[0]) worst = [d, id]; }); const a = head.angleTo(last.head); if (a > turn[0]) turn = [a, id]; } last = { now, head };
        const A = m.act; if (!A || !A.R) { const d = now[1].distanceTo(m.gun.position); if (d > off[0]) off = [d, id]; } } }
    must(worst[0] < 0.075, `${gun}: hands never jump (most ${(worst[0] * 100).toFixed(1)} cm a picture, ${worst[1]})`); must(turn[0] < 0.11, `${gun}: the head never jerks (most ${(turn[0] * 57.3).toFixed(1)} degrees a picture, ${turn[1]})`); must(off[0] < 0.4, `${gun}: the gun stays in the right hand (${(off[0] * 100).toFixed(0)} cm at most, ${off[1]})`); }
  /* no arm through the chest armour (Eliot, 2026-12-29). The upper arm sits in the shoulder, so a little of it is always inside. */
  for (const gun of Object.keys(WEAPONS).filter(k => WEAPONS[k].slot !== 'pistol' && k !== 'fists' && k !== 'gemini' && k !== 'sidearm' && k !== 'judge')) { settings.primary = gun; stageTick(1 / 60); const R = __clipRun(); let low = [0, ''], up = [0, '']; for (const id in R) for (const k in R[id]) { const d = R[id][k][0], w = `${id}, ${k} at ${R[id][k][1]} s`; if (k.endsWith('upper')) { if (d > up[0]) up = [d, w]; } else if (d > low[0]) low = [d, w]; }
    must(low[0] < 6.5, `${gun}: forearms, hands and gun stay out of the armour (deepest ${low[0]} cm: ${low[1]})`); must(up[0] < 11, `${gun}: upper arms too (deepest ${up[0]} cm: ${up[1]})`); }
  for (const dual of [false, true]) { Object.assign(GEST, { id: null, t: 0, wait: 6, bag: [], fun: [], left: 3 }); const seen = [], gaps = []; let quiet = 0, was = null; for (let i = 0; i < 1800 * 20; i++) { gestureTick(0.05, dual); if (GEST.id && !was) { seen.push(GEST.id); gaps.push(quiet); quiet = 0; } if (!GEST.id) quiet += 0.05; was = GEST.id; }
    const fun = seen.filter(k => FUNNY[k]).length / seen.length, kinds = new Set(seen).size; must(kinds === (dual ? G_DUAL : all).length, `${dual ? 'two guns' : 'one gun'}: every gesture comes up (${kinds} in ${seen.length})`); must(Math.min(...gaps.slice(1)) > 6.9 && Math.max(...gaps) < 15.2, `spaced out: ${Math.min(...gaps.slice(1)).toFixed(0)}-${Math.max(...gaps).toFixed(0)} s of just standing between them`); must(fun > 0.12 && fun < 0.3, `a funny one now and then (${(fun * 100).toFixed(0)}%)`); if (!dual) must(seen.every((k, i) => k !== seen[i - 1]), 'never the same twice in a row'); }
  return out; };"""
async def main():
    with open(f'{HERE}/{PAGE}', 'w') as f: f.write(page_html(H))
    srv = serve(); out = []
    async with async_playwright() as p:
        b = await p.chromium.launch(channel='chrome', headless=True, args=CHROME_ARGS); pg = await b.new_page(viewport={'width': 1000, 'height': 640})
        pg.on('pageerror', lambda e: out.append(f'FAIL page error {e}')); await pg.goto(f'http://localhost:{PORT}/{PAGE}#map=spire&mode=tdm'); await ready(pg); out += await pg.evaluate('__gest()'); await b.close()
    srv.terminate(); print('\n'.join(out)); print('GESTURES:', 'FAILED' if any(o.startswith('FAIL') for o in out) else 'ALL PASS')
asyncio.run(main())
