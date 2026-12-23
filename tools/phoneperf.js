// Dev only (tools/dev.py --lan puts this in the page; it is never in index.html): frame rate on a real phone.
// Shows fps, and "Measure" in a match tries the picture without each expensive part in turn. Results are sent to the dev server, which prints them.
if (PHONE) {
  const S = { n: 0, js: 0, raf: 0 }, box = document.createElement('div'), now = () => performance.now(), wait = ms => new Promise(ok => setTimeout(ok, ms));
  const f0 = frame, r0 = composer.render.bind(composer); let skip = false, noSh = false;
  frame = ts => { const a = now(); f0(ts); S.js += now() - a; };
  composer.render = (...a) => { S.n++; if (noSh) renderer.shadowMap.autoUpdate = renderer.shadowMap.needsUpdate = false; if (!skip) r0(...a); };
  // Milliseconds a frame spends in each part, shown for the first and last case.
  const P = {}, part = (k, f) => function (...a) { const t = now(); try { return f.apply(this, a); } finally { P[k] = (P[k] || 0) + now() - t; } };
  Bot.prototype.update = part('bots', Bot.prototype.update); Player.prototype.update = part('player', Player.prototype.update); hud.update = part('hud', hud.update); updateAudio = part('audio', updateAudio); composer.render = part('picture', composer.render);
  { const tick = () => { S.raf++; requestAnimationFrame(tick); }; tick(); }
  const take = async (ms, parts) => { const a = { ...S }, p = { ...P }, t = now(); await wait(ms); const d = now() - t, n = S.n - a.n; return { fps: +(n / d * 1000).toFixed(1), screen: +((S.raf - a.raf) / d * 1000).toFixed(1), js: +((S.js - a.js) / Math.max(1, n)).toFixed(1), ...(parts && { parts: Object.fromEntries(Object.keys(P).map(k => [k, +((P[k] - (p[k] || 0)) / Math.max(1, n)).toFixed(1)])) }) }; };
  const send = o => fetch('/perf', { method: 'POST', body: JSON.stringify(o) }).catch(() => {});
  const text = document.createElement('span'), btn = document.createElement('button'); btn.type = 'button'; btn.textContent = 'Measure';
  box.style.cssText = 'position:fixed;left:50%;top:92px;transform:translateX(-50%);z-index:50;font:12px/1.3 system-ui;color:#fff;background:#000b;padding:4px 8px;border-radius:6px;display:flex;gap:10px;align-items:center;pointer-events:none';
  btn.style.cssText = 'pointer-events:auto;font:inherit;padding:7px 12px;border-radius:6px;border:1px solid #fff8;background:#222;color:#fff'; box.append(text, btn); document.body.append(box);
  let busy = false;
  const base = () => ({ quality: settings.quality, saver: settings.saver, scale: +perf.scale.toFixed(2), px: `${renderer.domElement.width}x${renderer.domElement.height}`, map: MAP_ID, state: game.state, installed: INSTALLED, insets: Object.values(TOUCH.insets).join('/') });
  btn.addEventListener('click', async () => {
    if (busy) return; if (game.state !== 'play' || game.phase === 'intro') { text.textContent = 'Start a match first'; return; }
    busy = true; btn.style.display = 'none'; const sc = perf.scale, ao = aoPass.enabled, bl = bloom.enabled, saver = settings.saver, out = {}, set = s => { perf.scale = s; resize(); };
    const cases = { asPlayed: () => {}, fullSize: () => set(1), noCornerShade: () => { aoPass.enabled = false; }, noBloom: () => { bloom.enabled = false; }, noShadows: () => { noSh = true; }, noSoldiers: () => { for (const e of ENTITIES) if (!e.isPlayer && e.model) e.model.group.visible = false; }, halfSize: () => set(0.5), nothingDrawn: () => { skip = true; }, asPlayedAgain: () => set(sc) };
    const head = base(); settings.saver = false; await wait(2500);   // Battery saver would cap every case at 30; the wait lets the processor speed up
    for (const k in cases) {
      perf.cooldownUntil = Infinity; text.textContent = `Measuring ${Object.keys(out).length + 1} of ${Object.keys(cases).length}`; cases[k](); await wait(500); out[k] = await take(1800, k.startsWith('asPlayed'));
      skip = noSh = false; aoPass.enabled = ao; bloom.enabled = bl; for (const e of ENTITIES) if (!e.isPlayer && e.model) e.model.group.visible = !e.dead; if (k !== 'asPlayed' && perf.scale !== 1) set(1);
    }
    settings.saver = saver; set(sc); perf.cooldownUntil = 0; await send({ measured: out, ...head, screenSize: `${innerWidth}x${innerHeight}@${devicePixelRatio}`, ua: navigator.userAgent }); text.textContent = 'Done, sent to the Mac'; await wait(2500); btn.style.display = ''; busy = false;
  });
  (async () => { let i = 0; for (;;) { const r = await take(1000); if (!busy) { text.textContent = `${r.fps} fps · ${r.js} ms code · ${Math.round(perf.scale * 100)}% size${settings.saver ? ' · Battery saver on (30 max)' : ''}`; if (++i % 5 === 0) send({ ...r, ...base() }); } } })();
}
