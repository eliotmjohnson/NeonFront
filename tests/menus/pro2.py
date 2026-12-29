"""Switch 2 Pro Controller by cable: a pretend one that stays silent until it is woken over USB, then shows up the way Chrome shows the real one
(21 buttons in their own order, 6 axes, up is plus, sticks that don't rest at 0). `--real`: the one plugged into this Mac, in a visible Chrome window (pick it from Chrome's list yourself within SECS=12 seconds; a script can't)."""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); import _paths  # noqa: E401,E402  (tests/_paths.py: the tests find each other in every folder)
import asyncio, os, sys
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from clips import page_html  # noqa: E402
from _harness import PAGE, PORT, serve, ready, CHROME_ARGS  # noqa: E402
from playwright.async_api import async_playwright  # noqa: E402
FAKE = r'''
(() => { const L = {}, sent = window.__sent = [], U = window.__usb = { granted: false, fail: null, asked: 0, claimed: [], open: 0 };
  const dev = window.__dev = { vendorId: 0x057e, productId: 0x2069, opened: false, configuration: null,
    async open() { if (U.fail === 'open') throw new DOMException('Access denied.', 'SecurityError'); this.opened = true; U.open++; }, async close() { if (this.opened) U.open--; this.opened = false; },
    async selectConfiguration() { this.configuration = { interfaces: [{ interfaceNumber: 0, alternates: [{ interfaceClass: 3, endpoints: [{ type: 'interrupt', direction: 'out', endpointNumber: 1 }] }] },
      { interfaceNumber: 1, alternates: [{ interfaceClass: 255, endpoints: [{ type: 'bulk', direction: 'out', endpointNumber: 2 }, { type: 'bulk', direction: 'in', endpointNumber: 2 }] }] }] }; },
    async claimInterface(n) { U.claimed.push(n); }, async releaseInterface() {},
    async transferOut(ep, d) { if (U.fail === 'stall') return { status: 'stall' }; sent.push([ep, ...new Uint8Array(d.buffer || d)]); return { status: 'ok' }; },
    transferIn() { return U.fail === 'mute' ? new Promise(() => {}) : Promise.resolve({ status: 'ok' }); }, async clearHalt() {} };
  const usb = { addEventListener(t, f) { (L[t] ||= []).push(f); }, async getDevices() { return U.granted ? [dev] : []; },
    async requestDevice(o) { U.asked++; U.filters = o.filters; if (U.fail === 'none') throw new DOMException('No device selected.', 'NotFoundError'); U.granted = true; return dev; } };
  window.__plug = () => L.connect?.forEach(f => f({ device: dev })); Object.defineProperty(navigator, 'usb', { value: usb, configurable: true }); })();
'''
HOOK = r'''
{ const out = [], must = (ok, t) => out.push((ok ? 'PASS ' : 'FAIL ') + t), wait = ms => new Promise(r => setTimeout(r, ms)), REST = [0.105, -0.04, 0, 0.075, 0, 0.03];
  const id = 'Pro Controller (Vendor: 057e Product: 2069)', RAW = { id, index: 0, connected: true, mapping: '', buttons: Array.from({ length: 21 }, () => ({ pressed: false, value: 0 })), axes: [...REST] };
  const until = async f => { for (let i = 0; i < 100 && !f(); i++) await wait(50); return !!f(); }, note = () => $('pro2note').textContent, near = (a, b) => Math.abs(a - b) < 0.06;
  window.__pro2 = async () => {
    must(!__usb.asked && !__sent.length, 'nothing is asked or sent by itself the first time');
    __usb.fail = 'none'; $('pro2go').click(); await wait(100); must(/no controller/i.test(note()), 'closing the list without picking: ' + note());
    __usb.fail = 'open'; $('pro2go').click(); await wait(100); must(/unplug/i.test(note()) && !__sent.length, 'when another program holds it: ' + note());
    __usb.fail = 'stall'; $('pro2go').click(); await wait(200); must(/unplug/i.test(note()) && !__usb.open, 'when it refuses: says so, and lets go of it');
    __usb.fail = null; $('pro2go').click(); must(await until(() => /press any button/i.test(note())), 'woken: ' + note());
    must(__usb.filters.every(f => f.vendorId === 0x057e && f.productId === 0x2069), 'only offers this controller'); must(__usb.claimed.every(n => n === 1) && __sent.every(s => s[0] === 2), 'talks to its own channel only');
    must(!__sent.some(s => s[1] === 0x15 || (s[1] === 0x03 && [7, 8, 9].includes(s[4])) || (s[1] === 0x02 && s[4] !== 1) || s[1] === 0x0d), 'never touches Bluetooth pairing, memory or firmware');
    must(__sent.every(s => s.length - 9 === s[6]), 'every message is as long as it says'); must(__sent.some(s => s[1] === 3 && s[4] === 0x0a && s[9] === 9) && __sent.some(s => s[1] === 3 && s[4] === 0x0d), 'asks for the Pro layout and starts it'); must(!__usb.open, 'lets go of it afterwards');
    const n = __sent.length; __plug(); must(await until(() => __sent.length === 2 * n && !__usb.open), 'plugged in again: wakes by itself'); __usb.fail = 'mute'; __plug(); must(await until(() => __sent.length === 3 * n && !__usb.open), 'works without any answers');
    /* the layout */
    navigator.getGamepads = () => [RAW]; let gp; for (let i = 0; i < 12; i++) gp = readPad(); must(gp.axes.every(v => Math.abs(v) < 0.01), 'sticks at rest read 0');
    const names = ['B', 'A', 'Y', 'X', 'R', 'ZR', '+', 'R-stick', 'down', 'right', 'left', 'up', 'L', 'ZL', '-', 'L-stick', 'home', null, null, null, null], std = [0, 1, 2, 3, 5, 7, 9, 11, 13, 15, 14, 12, 4, 6, 8, 10, 16];
    const bad = []; RAW.buttons.forEach((b, i) => { b.pressed = true; b.value = 1; gp = readPad(); const on = gp.buttons.map((x, j) => x.pressed ? j : -1).filter(j => j >= 0); if (on.join() !== (std[i] ?? '') + '') bad.push(names[i] + '->' + on); b.pressed = false; b.value = 0; }); must(!bad.length, 'every button in its place ' + bad);
    const push = (i, v) => { RAW.axes = [...REST]; RAW.axes[i] += v; return readPad().axes; }; let a = push(0, 0.8); must(near(a[0], 1) && near(a[1], 0), 'left stick right'); a = push(1, 0.8); must(near(a[1], -1), 'left stick up'); a = push(3, -0.8); must(near(a[2], -1) && near(a[3], 0), 'right stick left'); a = push(5, -0.8); must(near(a[3], 1), 'right stick down'); a = push(2, 0.8); must(a.every(v => near(v, 0)), 'the unused axes do nothing'); RAW.axes = [...REST];
    must(padFamily() === 'switch', 'Switch button names');
    /* through the real loop: walk, turn, shoot */
    let ts = performance.now(); const run = k => { for (let i = 0; i < k; i++) frame(ts += 16.7); }; $('play').click(); intro.end(); game.phase = 'live'; run(3); const p0 = player.pos.clone(), y0 = player.yaw; RAW.axes[1] = REST[1] + 0.8; run(30); must(PAD.usingPad && player.pos.distanceTo(p0) > 0.5, 'left stick walks'); RAW.axes = [...REST];
    RAW.axes[3] += 0.8; run(20); must(player.yaw < y0 - 0.1, 'right stick turns right'); RAW.axes = [...REST]; RAW.buttons[5] = { pressed: true, value: 1 }; run(2); must(input.fire, 'ZR fires'); RAW.buttons[5] = { pressed: false, value: 0 }; run(2); must(!input.fire, 'and stops');
    /* a browser that already sorts it, and the first Switch Pro, are left alone */
    const S = { ...RAW, mapping: 'standard' }; navigator.getGamepads = () => [S]; must(readPad() === S, 'already in the standard order: untouched'); return out; };
  window.__reload = async () => { must(await until(() => __sent.length > 5 && !__usb.open), 'next visit: wakes by itself, no questions'); must(!__usb.asked, 'no list'); $('msettings').click(); await wait(300); return out; };
}
'''
REAL = r'''window.__state = () => { const g = [...navigator.getGamepads()].find(Boolean); return { note: $('pro2note').textContent, pad: g && { id: g.id, mapping: g.mapping, b: g.buttons.length, axes: [...g.axes].map(v => +v.toFixed(3)) } }; };'''
async def real(p):
    b = await p.chromium.launch(channel='chrome', headless=False); pg = await b.new_page()
    await pg.goto(f'http://localhost:{PORT}/{PAGE}'); await ready(pg); await pg.click('#msettings'); await pg.click('#pro2go')
    for _ in range(int(os.environ.get('SECS', 12))): await pg.wait_for_timeout(1000); r = await pg.evaluate('__state()')
    print(r); await b.close()
async def main():
    is_real = '--real' in sys.argv; open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), PAGE), 'w').write(page_html(REAL if is_real else HOOK)); srv = serve(); r = []
    try:
        async with async_playwright() as p:
            if is_real: await real(p); return 0
            b = await p.chromium.launch(channel='chrome', headless=True, args=CHROME_ARGS); url = f'http://localhost:{PORT}/{PAGE}'
            for go, extra in (('__pro2', ''), ('__reload', '__usb.granted = true;')):
                pg = await b.new_page(viewport={'width': 1280, 'height': 720}); pg.on('pageerror', lambda e: r.append(f'FAIL page error {e}')); await pg.add_init_script(FAKE + extra)
                await pg.goto(url); await ready(pg); r += await pg.evaluate(f'window.{go}()')
            await pg.evaluate("document.getElementById('pro2go').scrollIntoView({block:'center'})"); await pg.wait_for_timeout(200); await pg.screenshot(path='pro2.png')
            for what, js in (('no USB in this browser', "Object.defineProperty(navigator,'usb',{value:undefined})"),):
                pg = await b.new_page(); await pg.add_init_script(js); await pg.goto(url); await ready(pg); ok = await pg.evaluate("!document.getElementById('pro2go') && ![...document.querySelectorAll('.pset h3')].some(h => h.textContent === 'Controller')"); r.append(('PASS ' if ok else 'FAIL ') + what + ': not offered')
            await b.close()
    finally: srv.terminate()
    bad = sum(x.startswith('FAIL') for x in r); print('\n'.join(r)); print('PRO2 TEST:', f'{bad} FAILED' if bad else 'ALL PASS'); return bad
sys.exit(1 if asyncio.run(main()) else 0)
