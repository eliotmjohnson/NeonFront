"""Places bots can't walk out of: puts a bot in every nook of a map (corners, against ledges, on top of cover) and gives it somewhere to go. Slow bots or bad luck in
matches found one of these per 20 matches; this finds them all in half a minute. Usage: tests/maps/traps.py asteroid tether   (at most 3 maps at a time; without a name:
the new maps). Zenith always shows ~200 beside its void jumps, where bots line up for a jump: harmless in matches. Not in the suite."""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); import _paths  # noqa: E401,E402  (tests/_paths.py: the tests find each other in every folder)
import asyncio,sys,os,json,collections,time
sys.path.insert(0,os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from clips import page_html, ROOT
from _harness import PAGE, PORT, serve, ready, CHROME_ARGS
from playwright.async_api import async_playwright
HOOK="""
window.__init=(part,parts)=>{ settings.difficulty='regular'; if(!game.roster.length) game.setup(); game.state='play'; const dt=1/60; for(let i=0;i<60*30&&!game.live;i++){ gameTime+=dt; game.updatePhase(dt); game.update(dt); } window.__B=ENTITIES.filter(e=>e!==player&&e.model); __B.forEach(e=>e.team=1); player.team=1; player.pos.set(0,-50,0);
 const S=[], H=['m','c','P']; for(let y=0;y<MAP.h;y++) for(let x=0;x<MAP.w;x++){ const c=MAP.at(x,y), w=MAP.walkable(x,y); if(!w&&!H.includes(c)) continue; const p=MAP.toWorld(x,y); for(const [a,b] of [[0,0],[1.1,1.1],[-1.1,1.1],[1.1,-1.1],[-1.1,-1.1],[1.35,0],[-1.35,0],[0,1.35],[0,-1.35]]){ const X=p.x+a,Z=p.z+b; if(!w&&a*b===0&&(a||b)) continue; if(MAP.floorUnder(X,Z)) S.push([X,Z,x,y,c,w]); } }
 window.__S=S.filter((_,i)=>i%parts===part); window.__k=0; window.__bad=[]; return __S.length; };
window.__step=(ms)=>{ const t0=performance.now(), dt=1/60, W=[]; for(let y=0;y<MAP.h;y++) for(let x=0;x<MAP.w;x++) if(MAP.walkable(x,y)) W.push([x,y]);
 while(__k<__S.length&&performance.now()-t0<ms){ const L=[]; for(const e of __B){ const s=__S[__k++]; if(!s) break; if(e.dead) e.spawn?.(MAP.toWorld(...W[0])); e.dead=false; e.health=100; e.target=null; e.pos.set(s[0],groundHeight(s[0],s[1],e.radius,20)+0.01,s[1]); if(MAP.T&&MAP.roofAt(s[0],s[1])<e.pos.y+1.9) e.pos.y=MAP.floorAt(s[0],s[1]); e.vel.set(0,0,0); e.path=[]; e.nextRepath=0; e.stuck=0; const o=e.pos.clone(); for(let i=0;i<20;i++){ e.vel.x=e.vel.z=0; e.vel.y-=12*dt; moveBody(e,dt); } L.push({e,s,o:e.pos.clone(),far:0,h:0}); e.makePlan('spawn'); }
  for(let i=0;i<60*7;i++){ gameTime+=dt; for(const l of L){ if(l.gone) continue; const a=BOT_STATS.acts['hop:stuck']||0; l.e.dead=false; l.e.health=100; l.e.update(dt); if(l.e.dead){ l.gone=true; continue; } if((BOT_STATS.acts['hop:stuck']||0)>a) l.h++; l.far=Math.max(l.far,Math.hypot(l.e.pos.x-l.o.x,l.e.pos.z-l.o.z)); } }
  for(const l of L) if(l.gone) (window.__died=(window.__died||0)+1); else if(l.h>=3||(l.far<1.5&&l.h>0)) __bad.push({c:l.s[2]+','+l.s[3],k:l.s[4],at:[+l.o.x.toFixed(2),+l.o.y.toFixed(2),+l.o.z.toFixed(2)],end:l.e.pos.toArray().map(v=>+v.toFixed(2)),ec:MAP.cellOf(l.e.pos).join(','),hops:l.h,far:+l.far.toFixed(1),st:l.e.state}); }
 return __k>=__S.length; };
"""
async def main():
    maps=sys.argv[1:] or ['asteroid','dreadnought','tether']; open(f'{ROOT}/tests/{PAGE}','w').write(page_html(HOOK)); srv=serve(); PARTS=2; res=collections.defaultdict(list); info={}
    async with async_playwright() as p:
        b=await p.chromium.launch(channel='chrome',headless=True,args=CHROME_ARGS); t0=time.time()
        async def one(m,k):
            pg=await b.new_page(); pg.on('pageerror',lambda e:print('ERR',m,e)); await pg.goto(f'http://localhost:{PORT}/{PAGE}#map={m}&mode=hp'); await ready(pg); n=await pg.evaluate(f'__init({k},{PARTS})')
            while not await pg.evaluate('__step(3000)'):
                if time.time()-t0>int(os.environ.get('NF_SECS',80)): break   # NF_SECS=300 on a slow machine
            info[m,k]=(await pg.evaluate('__k'),n); res[m]+=await pg.evaluate('__bad'); await pg.close()
        await asyncio.gather(*(one(m,k) for m in maps for k in range(PARTS))); await b.close()
    for m in maps:
        print(m,[info[m,k] for k in range(PARTS)],'bad',len(res[m]),collections.Counter(x['ec'] for x in res[m]).most_common(8)); [print('  ',json.dumps(x)) for x in sorted(res[m],key=lambda x:-x['hops'])[:6]]
    print('TRAPS TEST:', 'ALL PASS' if not any(res[m] for m in maps) and all(a>=n for a,n in info.values()) else 'FAILED'); srv.terminate()
asyncio.run(main())
