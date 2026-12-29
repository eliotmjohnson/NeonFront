"""Breach's drone as you see it, picture by picture at 60 a second: does it start, stop and turn smoothly? Pushes it from end to end, stops, contests, reverses.
Usage: tests/matches/dronemove.py [maps] [--plant]   (--plant takes the easing away and must fail)"""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); import _paths  # noqa: E401,E402  (tests/_paths.py: the tests find each other in every folder)
import asyncio, os, sys
from clips import page_html
from _harness import PAGE, PORT, serve, ready, CHROME_ARGS
from _maps import MAPS
from playwright.async_api import async_playwright
HOOK = r'''
window.__d = () => { settings.mode='breach'; $('play').click(); intro.end(); game.phase='live'; game.start=gameTime; const DT=1/60, R=game.roster.filter(r=>!r.inactive), D=BR.model.drone.g, out={v:0,a:0,w:0,wa:0,far:0,turn:0,tilt:0};
 for(const r of R){r.ent.dead=false;r.ent.pos.set(0,-1,900);} BR.gates.forEach(g=>g.cut=true); let T=gameTime, p=null, v0=null, y0=null, w0=null; const s=V3(), at=(t,n)=>R.filter(r=>r.team===t).slice(0,n).forEach(r=>r.ent.pos.set(BR.pos.x+1,BR.pos.y-DRONE_Y,BR.pos.z)), off=()=>R.forEach(r=>r.ent.pos.set(0,-1,900));
 const step=(a,b,sec,k)=>{ for(let i=0;i<sec*60;i++){ off(); at(0,a); at(1,b); T+=DT; gameTime=T; breachTick(DT); breachVisuals(T); const q=D.position, y=D.rotation.y; if(p){ const v=s.subVectors(q,p).multiplyScalar(60).clone(), sp=v.length(); out.v=Math.max(out.v,sp); if(v0)out.a=Math.max(out.a,Math.abs(sp-v0)*60); v0=sp; const w=wrapAngle(y-y0)*60*57.3; out.w=Math.max(out.w,Math.abs(w)); if(w0!==null)out.wa=Math.max(out.wa,Math.abs(w-w0)*60); w0=w; if(k)out.turn+=Math.abs(w)/60; out.far=Math.max(out.far,Math.hypot(q.x-BR.pos.x,q.z-BR.pos.z)); } p=q.clone(); y0=y; } };
 step(0,0,3); step(0,3,20); step(0,0,3); step(0,1,3); step(3,0,8); out.turn=0; step(3,1,5,true); step(3,0,60); step(0,0,2); step(0,3,60);
 return out; };
'''
async def main():
    names = [a for a in sys.argv[1:] if a in MAPS] or MAPS; html = page_html(HOOK); bad = 0
    if '--plant' in sys.argv: a = 'follow: 8, turn: 2.5, rate: 1.9, gain: 6'; assert a in html; html = html.replace(a, 'follow: 500, turn: 50, rate: 99, gain: 9999')
    open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), PAGE), 'w').write(html); srv = serve()
    async with async_playwright() as p:
        b = await p.chromium.launch(channel='chrome', args=CHROME_ARGS)
        for m in names:
            pg = await b.new_page(); await pg.goto(f'http://localhost:{PORT}/{PAGE}#map={m}'); await ready(pg); r = await pg.evaluate(f'__d()'); await pg.close()
            for ok, what in [(r['a'] < 8, f"starts and stops gently ({r['a']:.1f} m/s per second)"), (r['w'] < 130, f"never whips round ({r['w']:.0f} degrees a second)"), (r['wa'] < 500, f"turns begin and end softly ({r['wa']:.0f})"), (r['turn'] < 25, f"keeps its heading while contested ({r['turn']:.0f} degrees)"), (r['far'] < 0.6, f"stays where the rules have it ({r['far']:.2f} m)")]: bad += not ok; print('PASS' if ok else 'FAIL', m, what, flush=True)
        await b.close()
    srv.terminate(); print('DRONEMOVE: ' + ('ALL PASS' if not bad else f'{bad} FAILED'))
asyncio.run(main())
