// =====================================================================  Switch 2 Pro Controller, by cable (Chrome and Edge on a computer)
// Neither macOS nor the browser knows this controller: it stays silent until it is woken over USB (WebUSB, channel 1; the HID channel stays with the
// system). Then Chrome lists it as a plain gamepad with its own button order, which pro2Pad turns into the standard one the rest of the game reads.
// It forgets being woken when unplugged. The person picks it from Chrome's list once; after that it wakes by itself (page load, plugging in).
const PRO2 = { usb: PHONE ? null : navigator.usb, busy: false, rest: null, last: null, steady: 0 };
const PRO2_ID = { vendorId: 0x057e, productId: 0x2069 };
// Same messages as SDL sends. Other projects also send 0x15 (Bluetooth pairing): left out on purpose, it could upset the pairing with someone's Switch.
const PRO2_WAKE = [
  [0x07, 0x91, 0, 0x01, 0, 0, 0, 0],
  [0x0c, 0x91, 0, 0x02, 0, 4, 0, 0, 0x27, 0, 0, 0],   // which parts it reports (buttons, sticks ...)
  [0x11, 0x91, 0, 0x01, 0, 0, 0, 0],
  [0x0c, 0x91, 0, 0x04, 0, 4, 0, 0, 0x27, 0, 0, 0],   // switch those on
  [0x03, 0x91, 0, 0x0a, 0, 4, 0, 0, 0x09, 0, 0, 0],   // the Pro Controller's own report
  [0x03, 0x91, 0, 0x0d, 0, 8, 0, 0, 1, 0, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff],   // start (no console address)
  [0x09, 0x91, 0, 0x07, 0, 8, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0],   // first player light on
];
const pro2Is = d => d.vendorId === PRO2_ID.vendorId && d.productId === PRO2_ID.productId;
const pro2Say = t => { const el = $('pro2note'); if (el) el.textContent = t; };
const isPro2 = gp => /0?57e/i.test(gp.id) && /2069/.test(gp.id) && gp.mapping !== 'standard';

async function pro2Wake(d) {
  if (PRO2.busy) return; PRO2.busy = true; pro2Say('Waking the controller…');
  try {
    if (!d.opened) await d.open();
    if (!d.configuration) await d.selectConfiguration(1);
    const ends = d.configuration.interfaces.find(i => i.interfaceNumber === 1)?.alternates[0].endpoints || [], end = dir => ends.find(e => e.type === 'bulk' && e.direction === dir)?.endpointNumber;
    const to = end('out'), from = end('in'); if (!to) throw new Error('no USB channel to wake it');
    await d.claimInterface(1);
    for (const m of PRO2_WAKE) {
      const r = await d.transferOut(to, new Uint8Array(m));
      if (r.status !== 'ok') { await d.clearHalt('out', to).catch(() => {}); throw new Error(`message ${m[0]}/${m[3]}: ${r.status}`); }
      if (from) await Promise.race([d.transferIn(from, 64).catch(() => {}), new Promise(r => setTimeout(r, 150))]);   // its answer; carry on without one
    }
    pro2Say('Connected. Press any button on it.');
  } catch (e) { console.info('NEON FRONT controller', e.name, e.message); pro2Say('Couldn’t wake it. Close other tabs or apps that use it, unplug it, plug it back in and try again.'); }
  finally { await d.close().catch(() => {}); PRO2.busy = false; }
}
async function pro2Connect() {
  if (PRO2.busy) return;
  try { await pro2Wake((await PRO2.usb.getDevices()).find(pro2Is) || await PRO2.usb.requestDevice({ filters: [PRO2_ID] })); }
  catch (e) { pro2Say(e.name === 'NotFoundError' ? 'No controller picked. Is it plugged in by cable?' : 'Chrome wouldn’t open its list. Click Connect with the mouse.'); }
}
if (PRO2.usb) {
  $('pro2go').addEventListener('click', pro2Connect);
  PRO2.usb.addEventListener('connect', e => { if (pro2Is(e.device)) pro2Wake(e.device); });
  PRO2.usb.getDevices().then(L => { const d = L.find(pro2Is); if (d) pro2Wake(d); }).catch(() => {});
} else { $('pro2go').closest('label').remove(); $('pro2head').remove(); }   // not possible here (Safari, Firefox, phones): don't offer it

// Its buttons in the standard order (05g_pad.js): B A Y X · L R ZL ZR · − + · stick clicks · up down left right · home. GL, GR, C and capture aren't used.
const PRO2_BTN = [0, 1, 2, 3, 12, 4, 13, 5, 14, 6, 15, 7, 11, 8, 10, 9, 16], PRO2_AX = [0, 1, 3, 5], PRO2_FULL = 0.76;
const PRO2_OFF = { pressed: false, value: 0 };
function pro2Pad(gp) {
  const raw = PRO2_AX.map(i => gp.axes[i] || 0);
  // The sticks rest a little off 0 and stop before 1. Take the resting place once, when all four hold still near the middle.
  if (!PRO2.rest) {
    PRO2.steady = PRO2.last && raw.some(v => v) && raw.every((v, i) => Math.abs(v) < 0.2 && Math.abs(v - PRO2.last[i]) < 0.02) ? PRO2.steady + 1 : 0;
    PRO2.last = raw; if (PRO2.steady >= 8) PRO2.rest = raw;
  }
  const axes = raw.map((v, i) => clamp((v - (PRO2.rest?.[i] || 0)) / PRO2_FULL, -1, 1) * (i % 2 ? -1 : 1));   // up is plus on this one, minus in the standard
  return { id: gp.id, index: gp.index, connected: true, axes, buttons: PRO2_BTN.map(i => gp.buttons[i] || PRO2_OFF) };
}
