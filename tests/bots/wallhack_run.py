import os, sys; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); import _paths  # noqa: E401,E402  (tests/_paths.py: the tests find each other in every folder)
import asyncio, re, subprocess, time, sys
args=sys.argv[1:]
MODES=('tdm','hp','dom','demo','breach','sing','gun')
MAPH=next(('#map='+m for m in args if m not in MODES and m[0] != '-'),'')
MODE=next((m for m in args if m in MODES),'tdm')
SECS=180
from playwright.async_api import async_playwright
import os
ROOT=os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))   # project folder
from _harness import PAGE, PORT, serve, ready, CHROME_ARGS
src=open(f'{ROOT}/src/shell.html').read()
import glob
js='\n'.join(open(f).read() for f in sorted(glob.glob(f'{ROOT}/src/*/0*.js'), key=os.path.basename))
hook='''window.__wallhack = (mode, secs) => {
  // ---- Independent "was there a reason?" check, run at the moment any bot or team learns an enemy position.
  const T = () => gameTime, R = { notes: 0, bad: [], intel: 0, badIntel: [], targets: 0, badTargets: 0, focusChecks: 0, focusSus: 0, huntChecks: 0, huntSus: 0, reasons: {} };
  const toldAt = new Map(), lastHit = new Map();   // enemy -> time it last damaged anyone on the other team
  const origDamage = Combatant.prototype.damage;
  Combatant.prototype.damage = function (amount, source, ...rest) { if (source && source.clan !== this.clan && amount > 0) lastHit.set(source, T()); return origDamage.call(this, amount, source, ...rest); };
  const eyeOf = e => V3(e.pos.x, e.pos.y + (e.eye || 1.6), e.pos.z);
  const seenBy = (team, e) => ENTITIES.some(t => t.clan === team && !t.dead && t.pos.y > -20 && (lineClear(eyeOf(t), V3(e.pos.x, e.pos.y + (e.eye || 1.6) - 0.1, e.pos.z)) || lineClear(eyeOf(t), V3(e.pos.x, e.pos.y + Math.min(1.0, e.height - 0.15), e.pos.z))));
  /* the test's own look, never the bots' canSee: that one is under test (broken on purpose it went unnoticed, 2026-12-27). Nobody below the floor counts as seen */
  const sees = (b, e) => { if (e.pos.y < -1.5 && fallen(e)) return false; const o = eyeOf(b); return [(e.eye || 1.6) - 0.1, Math.min(1.0, e.height - 0.15)].some(h => lineClear(o, V3(e.pos.x, e.pos.y + h, e.pos.z))); };
  function why(team, e) {
    if (seenBy(team, e)) return 'seen';
    if (!e.weapon.fists && T() - (e.lastFire ?? -9) < 1.0) return 'gunfire (minimap ping / heard)';
    if (T() - (lastHit.get(e) ?? -9) < 1.0) return 'shot a teammate';
    if (game.reconActive(team)) return 'recon drone';
    /* Singularity: everyone sees where a Sentient is, every 1.5 s, never oftener (tests/matches/modes.py checks the beat) */
    if (mode === 'sing' && game.roster[e.rosterIndex].pw >= 1000 && T() - (toldAt.get(e) ?? -9) >= 1.45 && new Error().stack.includes('singTick')) { toldAt.set(e, T()); return 'a Sentient, shown to all'; }
    const sp = Math.hypot(e.vel.x, e.vel.z);
    if (sp > 1.2 && ENTITIES.some(t => t.clan === team && !t.dead && t.pos.distanceTo(e.pos) < 28)) return 'footsteps';
    /* a spinning Cyclone or a charging Judge can be heard (you hear it too, up to 35-40 m) */
    if ((e.charging() || e.spin > 0.3) && ENTITIES.some(t => t.clan === team && !t.dead && t.pos.distanceTo(e.pos) < 23.5)) return 'spin-up / charge hum';
    /* an Ember letting its heat out hisses (you hear that up to 40 m) */
    if (e.venting() && ENTITIES.some(t => t.clan === team && !t.dead && t.pos.distanceTo(e.pos) < 23.5)) return 'venting';
    /* a punch, a charge clamping onto a machine, someone evolving: you hear those too */
    if (e.noisyTill > T() && ENTITIES.some(t => t.clan === team && !t.dead && t.pos.distanceTo(e.pos) < 23.5)) return 'punch / clamp / evolving';
    return null;
  }
  const origNote = noteEnemy;
  noteEnemy = function (team, e, p) { R.notes++; const w = why(team, e); if (w) R.reasons[w] = (R.reasons[w] || 0) + 1; else if (R.bad.length < 8) R.bad.push(`${e.name} noted for team ${team} at t=${T().toFixed(1)} :: ` + new Error().stack.split(String.fromCharCode(10)).slice(2, 5).map(l => l.trim().split(' ')[1]).join(' < ') + ` :: dead=${e.dead} sp=${Math.hypot(e.vel.x, e.vel.z).toFixed(1)} lastFire=${(T() - (e.lastFire ?? -9)).toFixed(2)}s ago`); else R.bad.push(1); return origNote(team, e, p); };
  const origShare = Bot.prototype.shareIntel;
  Bot.prototype.shareIntel = function (p) {
    R.intel++;
    const exact = ENTITIES.find(e => !e.dead && e.clan !== this.clan && e.pos.distanceTo(p) < 0.05);
    const ok = exact ? !!why(this.clan, exact) : ENTITIES.some(e => e.clan !== this.clan && T() - (lastHit.get(e) ?? -9) < 1.0);
    if (!ok) R.badIntel.push(`${this.name} shared at t=${T().toFixed(1)} :: ` + (new Error().stack.split(String.fromCharCode(10)).slice(2, 5).map(l => l.trim().split(' ')[1]).join(' < ')) + ' :: nearest enemy ' + Math.min(...ENTITIES.filter(e => e.clan !== this.clan && !e.dead).map(e => e.pos.distanceTo(p))).toFixed(1) + 'm');
    return origShare.call(this, p);
  };
  const origFind = Bot.prototype.findTarget;
  Bot.prototype.findTarget = function () { const t = origFind.call(this); if (t) { R.targets++; if (!sees(this, t)) R.badTargets++; } return t; };

  settings.mode = mode; if (!game.roster.length) game.setup(); else game.reset(); game.state = 'play';
  const dt = 1 / 60, hist = [];
  R.baseChecks = 0; R.baseSus = 0;
  for (let i = 0; i < secs / dt; i++) {
    if (i % 30 === 0) hist.push(new Map(ENTITIES.map(e => [e, e.pos.clone()])));
    gameTime += dt; game.updatePhase(dt);
    if (game.phase !== 'intro') for (const e of ENTITIES) if ((!e.dead || e === player) && (game.live || e === player)) e.update(dt);
    updateExplosives(dt); game.update(dt); updateDebris(dt); updateFx(dt);
    if (!player.dead) { player.health = 100; player.pos.set(0, -50, 0); player.vel.set(0, 0, 0); }
    input.pressed.clear();
    // Behaviour check (every 6th frame): is any bot aiming at, or hunting toward, an enemy's TRUE position when
    // it can't see them and its team's information about them is stale or wrong?
    if (game.live && i % 6 === 0) for (const b of ENTITIES) {
      if (b.isPlayer || b.dead) continue;
      for (const e of ENTITIES) {
        if (e.clan === b.clan || e.dead || e.pos.y < -20) continue;
        const k = TEAM_INTEL[b.clan].get(e), informed = (k && T() - k.t < 10 && k.p.distanceTo(e.pos) < 6) || (T() - b.lastKnownT < 10 && b.lastKnown.distanceTo(e.pos) < 6) || (T() - game.intel[b.clan].t < 10 && game.intel[b.clan].p.distanceTo(e.pos) < 6);
        if (informed || T() - (e.lastFire ?? -9) < 2) continue;
        if (b.focus) { R.focusChecks++; if (Math.hypot(b.focus.x - e.pos.x, b.focus.z - e.pos.z) < 1.2 && !sees(b, e)) R.focusSus++;
          const old = hist.length > 60 ? hist[hist.length - 61].get(e) : null;
          if (old) { R.aimBaseChecks = (R.aimBaseChecks || 0) + 1; if (Math.hypot(b.focus.x - old.x, b.focus.z - old.z) < 1.2) R.aimBaseSus = (R.aimBaseSus || 0) + 1; } }
        if (b.state === 'hunt' && b.pathGoal && !(isHP() && activeHill() && inHill({ pos: V3(b.pathGoal.x, 0, b.pathGoal.z) }, activeHill()))) { R.huntChecks++; const ep = b.name + '>' + e.name + '@' + b.pathGoal.x.toFixed(0) + ',' + b.pathGoal.z.toFixed(0);   /* one hunt: same bot, enemy and goal */   // walking onto the hill is the objective, not a hunt
          if (Math.hypot(b.pathGoal.x - e.pos.x, b.pathGoal.z - e.pos.z) < 2 && !sees(b, e)) { R.huntSus++; (R.susEp = R.susEp || new Set()).add(ep); }
          const old = hist.length > 60 ? hist[hist.length - 61].get(e) : null;   // where this enemy was 30 s ago
          if (old) { R.baseChecks++; if (Math.hypot(b.pathGoal.x - old.x, b.pathGoal.z - old.z) < 2) { R.baseSus++; (R.baseEp = R.baseEp || new Set()).add(ep); } } }
      }
    }
  }
  Combatant.prototype.damage = origDamage; noteEnemy = origNote; Bot.prototype.shareIntel = origShare; Bot.prototype.findTarget = origFind;
  return { mode, map: MAP_ID, kills: game.roster.reduce((a, r) => a + r.k, 0), notes: R.notes, unjustifiedNotes: R.bad.length, badNoteSamples: R.bad.filter(x => typeof x === 'string'),
    shared: R.intel, unjustifiedShares: R.badIntel.length, badShareSamples: R.badIntel.slice(0, 5), targetAcquisitions: R.targets, targetsWithoutSight: R.badTargets,
    reasons: R.reasons, aimAtHiddenPct: +(R.focusSus / Math.max(1, R.focusChecks) * 100).toFixed(3), huntToHiddenPct: +(R.huntSus / Math.max(1, R.huntChecks) * 100).toFixed(3), aimSus: R.focusSus, huntSus: R.huntSus, huntSusHunts: R.susEp ? R.susEp.size : 0, baseSus: R.baseSus, baseHunts: R.baseEp ? R.baseEp.size : 0, huntChecks: R.huntChecks, chanceBaselinePct: +(R.baseSus / Math.max(1, R.baseChecks) * 100).toFixed(3), aimChancePct: +((R.aimBaseSus || 0) / Math.max(1, R.aimBaseChecks || 0) * 100).toFixed(3) };
};'''
lines=js.split('\n'); imports=[l for l in lines if l.startswith('import ')]; body='\n'.join(l for l in lines if not l.startswith('import '))
body=body.replace('/*TEST_HOOK*/', hook)
body=body.replace('requestAnimationFrame(frame);\n', '')  # no render loop in the logic test
html=src.replace('<!--SCRIPT-->','<script type="importmap">{"imports":{"three":"/node_modules/three/build/three.module.js","three/addons/":"/node_modules/three/examples/jsm/"}}</script><script type="module">\n'+'\n'.join(imports)+'\n{\n'+body+'\nwindow.__ready = 1;\n}\n</script>')
html=re.sub(r'<link[^>]*fonts\.googleapis[^>]*>','',html)
open(f'{ROOT}/tests/{PAGE}','w').write(html)
srv=serve()
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(channel='chrome',headless=True,args=CHROME_ARGS)
        pg=await b.new_page(); logs=[]
        pg.on('console',lambda m: logs.append(f'{m.type}: {m.text}') if m.type in ('error','warning') and 'GL Driver' not in m.text else None)
        pg.on('pageerror',lambda e: logs.append(f'PAGEERROR: {e}'))
        await pg.goto(f'http://localhost:{PORT}/{PAGE}'+MAPH); await ready(pg)
        
        import json
        r=await pg.evaluate("window.__wallhack('%s', %d)" % (MODE, SECS))
        print(json.dumps(r))
        print('\n'.join(logs[:30]))
        await b.close()
asyncio.run(main()); srv.terminate()
