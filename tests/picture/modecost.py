"""High, 1440x900 at 2x: the same views with a mode's things shown and hidden, in turn. Not in the suite; run it on a quiet Mac.
Usage: tests/picture/modecost.py mode=breach|demo|sing|dom skydock ... [q=high]"""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); import _paths  # noqa: E401,E402  (tests/_paths.py: the tests find each other in every folder)
import asyncio, os, sys
T = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); sys.path.insert(0, T); os.chdir(T)
from clips import page_html
from _harness import PAGE, PORT, serve, ready, CHROME_ARGS
from playwright.async_api import async_playwright
HOOK=r'''
window.__c = (q) => { const md=modeId(); if(!game.roster.length)game.setup(); game.state='play'; game.phase='live'; intro.hide(); settings.quality=q; applyQuality(); perf.scale=1; resize(); vmPass.enabled=false;
 const T0=gameTime, S=[]; let show, hide;
 if(md==='breach'){ BR.gates.forEach(g=>{}); breachVisuals(T0); const L=BR.model; S.push([BR.pos,3.5]); for(const c of BR.core)S.push([V3(c.x,c.y+1.3,c.z),4]); show=()=>{BR.root.visible=true;}; hide=()=>{BR.root.visible=false;}; }
 else if(md==='demo'){ demoVisuals(T0); for(const s of DEMO.sites)S.push([V3(s.at.x,s.at.y+0.8,s.at.z),3.5]); show=()=>DEMO.sites.forEach(s=>s.model.grp.visible=true); hide=()=>DEMO.sites.forEach(s=>s.model.grp.visible=false); }
 else if(md==='sing'){ const p=SPAWN_CANDIDATES[SPAWN_CANDIDATES.length>>1].p; S.push([V3(p.x,p.y+0.4,p.z),4]); SI.S.length=0; for(let i=0;i<SG_MAX;i++)SI.S.push({p:V3(p.x+Math.cos(i)*(1+i%5*0.4),p.y,p.z+Math.sin(i)*(1+i%5*0.4)),v:30,t:T0-1,P:{left:9},from:p,a:i}); singVisuals(T0); show=()=>{SI.root.visible=true;}; hide=()=>{SI.root.visible=false;}; }
 else { for(const f of DOM.flags)S.push([V3(f.center.x,f.center.y+1.3,f.center.z),5]); MODES.dom.visuals(T0); const G=DOM.flags.map(f=>f.zone?.grp||f.grp).filter(Boolean); show=()=>G.forEach(g=>g.visible=true); hide=()=>G.forEach(g=>g.visible=false); }
 const gl=renderer.getContext(),px=new Uint8Array(4), draw=n=>{const t=[];for(let i=0;i<n;i++){const a=performance.now();composer.render();gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,px);t.push(performance.now()-a);}t.sort((a,b)=>a-b);return t[t.length>>1];}, out=[];
 for(const [p,d] of S){ let best=null; for(let k=0;k<16;k++){const a=k*Math.PI/8,x=p.x+Math.cos(a)*d,z=p.z+Math.sin(a)*d; if(!MAP.floorUnder(x,z)||!MAP.walkable(...MAP.cellOf(V3(x,0,z))))continue; const e=V3(x,MAP.floorAt(x,z)+1.65,z); if(lineClear(e,p)||!best)best=e; if(best===e&&lineClear(e,p))break;} if(!best)continue;
  camera.position.copy(best); camera.lookAt(p); camera.fov=vfov(90); camera.updateProjectionMatrix(); camera.updateMatrixWorld(true);
  ENTITIES.filter(e=>!e.isPlayer&&e.model).forEach((e,i)=>{const g=e.model.group,dv=V3().subVectors(p,best).setY(0).normalize();g.visible=true;g.position.set(p.x+dv.x*(2+i*0.5)+dv.z*(i%5-2),MAP.floorAt(p.x,p.z),p.z+dv.z*(2+i*0.5)-dv.x*(i%5-2));g.updateMatrixWorld(true);});
  draw(8); const A=[],B=[]; for(let r=0;r<5;r++){hide();B.push(draw(12));show();A.push(draw(12));} const m=l=>l.sort((a,b)=>a-b)[2]; out.push([+m(B).toFixed(1),+m(A).toFixed(1)]); window.__shot=1; }
 return out; };
'''
async def main():
    maps=[a for a in sys.argv[1:] if '=' not in a]; mode=[a[5:] for a in sys.argv[1:] if a.startswith('mode=')][0]; q=([a[2:] for a in sys.argv[1:] if a.startswith('q=')] or ['high'])[0]
    open(os.path.join(T,PAGE),'w').write(page_html(HOOK)); srv=serve()
    async with async_playwright() as p:
        b=await p.chromium.launch(channel='chrome',args=CHROME_ARGS)
        for m in maps:
            c=await b.new_context(viewport={'width':1440,'height':900},device_scale_factor=2); pg=await c.new_page(); await pg.goto(f'http://localhost:{PORT}/{PAGE}#map={m}&mode={mode}'); await ready(pg); r=await pg.evaluate(f"__c('{q}')"); print(mode,m,'hidden -> shown ms',r,flush=True)
            await pg.screenshot(path=f'cost_{mode}_{m}.png'); await c.close()
        await b.close()
    srv.terminate()
asyncio.run(main())
