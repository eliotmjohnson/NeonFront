"""Do bots look and run like they mean it? Per bot-minute outside fights: views swung away and back within 1.6 s (and by
more than 70 deg), running 4 m one way then 4 m back, and time spent facing a wall; each with its causes.
    .venv/bin/python tests/bots/jitter.py
"""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); import _paths  # noqa: E401,E402  (tests/_paths.py: the tests find each other in every folder)
import asyncio, sys, json, os
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from clips import page_html
from _maps import MAPS, HASHES, few
from _harness import PAGE, PORT, serve, ready, CHROME_ARGS
from playwright.async_api import async_playwright
HOOK=r'''window.__jit=()=>{ settings.difficulty='varied'; document.getElementById('spectate').click(); const S=new Map(), inc=(o,k,n=1)=>o[k]=(o[k]||0)+n; let mins=0,flips=0,revs=0,wall=0,tot=0; const fw={},rw={},ww={},lw={},rs={};
 const oP=Bot.prototype.pathTo; Bot.prototype.pathTo=function(g){ const og=this.pathGoal.clone(), had=this.pathIdx<this.path.length; oP.call(this,g); this.__p={t:gameTime,had,d:og.distanceTo(g)}; }; const oM=Bot.prototype.makePlan; Bot.prototype.makePlan=function(w){ oM.call(this,w); this.__m={t:gameTime,w}; };
 const oH=Bot.prototype.planHill; Bot.prototype.planHill=function(w){ oH.call(this,w); this.__m={t:gameTime,w}; }; const cause=e=>{ const P=e.__p, M=e.__m; if(M&&gameTime-M.t<2) return 'new plan ('+M.w+')'; if(P&&gameTime-P.t<2) return P.d<1.5?(P.had?'same goal, new route':'same goal, had stopped'):P.d<9?'goal moved <9m':'goal moved far'; return 'no new path'; }; const cz={};
 const dt=1/60; for(let i=0;i<220*60&&!game.over;i++){ gameTime+=dt; game.updatePhase(dt); if(game.phase!=='intro') for(const e of ENTITIES) if(!e.inactive&&(!e.dead||e===player)&&(game.live||e===player)) e.update(dt); updateExplosives(dt); game.update(dt); if(!game.live||i%6) continue;
 for(const e of ENTITIES){ if(e.isPlayer||e.inactive||!e.P) continue; if(e.dead||e.target||gameTime<e.fleeUntil){S.delete(e);continue;} mins+=0.1/60; if(e.obj&&(i%60<6))e.__o=e.obj.hill; tot++; inc(lw,e.lookWhy); let s=S.get(e); if(!s){s={h:[],v:[],lf:-9,lr:-9};S.set(e,s);}
  const ds=[-0.12,0,0.12].map(o=>Math.min(rayWorld(V3(e.pos.x,e.pos.y+1.6,e.pos.z),dirFrom(e.yaw+o,0),60),60)), m=Math.max(...ds); if(m<4){wall++; inc(ww,e.lookWhy);}
  s.h.push({mv:Math.hypot(e.vel.x,e.vel.z)>2?Math.abs(wrapAngle(e.yaw-Math.atan2(-e.vel.x,-e.vel.z))):9,t:gameTime,y:e.yaw,w:e.lookWhy,f:e.focus?yawTo(e.pos,e.focus):e.yaw}); while(gameTime-s.h[0].t>1.6)s.h.shift();
  if(gameTime-s.lf>1.6){ /* turned >35 deg away and came back within 15 deg */ const a=s.h[0]; let far=null; for(const q of s.h) if(Math.abs(wrapAngle(q.y-a.y))>0.6) {far=far&&Math.abs(wrapAngle(far.y-a.y))>Math.abs(wrapAngle(q.y-a.y))?far:q;} if(far&&far!==s.h[s.h.length-1]&&Math.abs(wrapAngle(e.yaw-a.y))<0.26)if(s.h.every(q=>q.mv<0.7)){s.lf=gameTime;window.__rt=(window.__rt||0)+1;}else {flips++; if(Math.abs(wrapAngle(far.y-a.y))>1.2)window.__big=(window.__big||0)+1; if(flips%6===2&&(window.__ltr=window.__ltr||[]).length<3) window.__ltr.push(e.name+' '+e.P.style+' '+e.P.rank.toFixed(2)+' '+e.state+String.fromCharCode(10)+s.h.filter((q,i)=>i%2===0).map(q=>q.w+' yaw '+Math.round(q.y*57.3)+' focus '+Math.round(q.f*57.3)+' offmove '+Math.round(q.mv*57.3)).join(String.fromCharCode(10)));s.lf=gameTime;inc(fw,a.w+' > '+far.w+' > '+e.lookWhy);} }
  const sp=Math.hypot(e.vel.x,e.vel.z); const st=e.state+'/'+(e.plan?e.plan.kind:'')+(e.search?'/'+e.search.mode:'')+(e.respondTo?'/respond':'')+(e.corner?'/corner':''); s.v.push({X:e.pos.x,Z:e.pos.z,px:MAP.gx(e.pos.x).toFixed(1),pz:MAP.gy(e.pos.z).toFixed(1),g:MAP.cellOf(e.pathGoal).join(),w:e.path[e.pathIdx]?MAP.cellOf(e.path[e.pathIdx]).join():'-',n:e.path.length-e.pathIdx,o:e.obj&&e.state==='obj'?(e.obj.wait?'wait':e.obj.clearing?'clear':e.obj.anchor?'anchor':'hill')+' '+e.obj.hill.name+' '+Math.round(HP.left)+' own'+HP.owner+' team'+e.team:'',t:gameTime,x:e.vel.x/(sp||1),z:e.vel.z/(sp||1),sp,st}); while(gameTime-s.v[0].t>2.4)s.v.shift(); const o=s.v[0];
  const mm=s.v[s.v.length>>1], ax=mm.X-o.X, az=mm.Z-o.Z, bx=e.pos.x-mm.X, bz=e.pos.z-mm.Z, la=Math.hypot(ax,az), lb=Math.hypot(bx,bz); if(gameTime-o.t>2.2&&la>4&&lb>4&&gameTime-s.lr>3&&(ax*bx+az*bz)/(la*lb)<-0.7){revs++; if(isHP()&&e.state==='obj'&&revs%4===1&&(window.__rtr=window.__rtr||[]).length<5) window.__rtr.push(e.name+' '+e.P.style+' '+e.P.rank.toFixed(2)+String.fromCharCode(10)+s.v.filter((q,i)=>i%2===0).map(q=>q.px+','+q.pz+' goal '+q.g+' wp '+q.w+' n'+q.n+' sp'+q.sp.toFixed(1)+' '+q.o+' '+q.st).join(String.fromCharCode(10)));s.lr=gameTime;inc(rw,o.st+' -> '+st);inc(rs,e.P.style);inc(cz,e.state+'/'+(e.plan?e.plan.kind:'')+(isHP()&&activeHill()&&inHill(e,activeHill())?' ON HILL':'')+(e.state==='obj'&&e.obj?(e.obj.wait?' wait':e.obj.clearing?' clearing':e.obj.anchor?' anchor':'')+(e.__o!==e.obj.hill?' NEWHILL':''):'')+': '+cause(e));} } }
 return {big:window.__big||0,rt:window.__rt||0,rtr:window.__rtr||[],ltr:window.__ltr||[],mins,flips,revs,wall,tot,fw,rw,ww,lw,rs,cz}; };'''
async def main():
    open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), PAGE),'w').write(page_html(HOOK)); srv=serve()
    async with async_playwright() as p:
        b=await p.chromium.launch(channel='chrome',headless=True,args=CHROME_ARGS); sem=asyncio.Semaphore(os.cpu_count() or 8)
        async def one(m,d):
            async with sem:
                pg=await b.new_page(); pg.on('pageerror',lambda e:print('PAGEERROR',e)); await pg.goto(f'http://localhost:{PORT}/{PAGE}#map={m}&mode={d}'); await ready(pg); return d,await pg.evaluate('window.__jit()')
        R=await few(one(m,d) for m in MAPS for d in ('hp','tdm') for _ in range(2)); await b.close()
    srv.terminate()
    for d in ('hp','tdm'):
        q=[r for x,r in R if x==d]; T=sum(r['mins'] for r in q); tot=sum(r['tot'] for r in q)
        def top(k,n=9):
            o={}
            for r in q:
                for a,v in r[k].items(): o[a]=o.get(a,0)+v
            return sorted(o.items(),key=lambda x:-x[1])[:n]
        print(f"== {d}: {T:.0f} bot-min; look back-and-forth {sum(r['flips'] for r in q)/T:.2f}/min not explained by the route ({sum(r['rt'] for r in q)/T:.2f} that are); big swings {sum(r['big'] for r in q)/T:.2f}/min; running reversals {sum(r['revs'] for r in q)/T:.2f}/min; facing wall<4m {100*sum(r['wall'] for r in q)/tot:.1f}%")
        lw=dict(top('lw',99))
        print(' flips',top('fw',12)); print(' reversals',top('rw',12)); print(' causes',top('cz',22)); print(' rev style',top('rs')); print(' wall by why (% of its own time)',[(k,f"{100*v/tot:.1f}% / {100*v/lw[k]:.0f}%") for k,v in top('ww',10)])
asyncio.run(main())
