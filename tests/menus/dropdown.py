import os, sys; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); import _paths  # noqa: E401,E402  (tests/_paths.py: the tests find each other in every folder)
import asyncio, re, subprocess, time, glob
from playwright.async_api import async_playwright
import os
ROOT=os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))   # project folder
from _harness import PAGE, PORT, serve, ready, CHROME_ARGS
src=open(f'{ROOT}/src/shell.html').read()
js='\n'.join(open(f).read() for f in sorted(glob.glob(f'{ROOT}/src/*/0*.js'), key=os.path.basename))
hook='''window.__pad = () => {
  const B = Array.from({length:18}, () => ({pressed:false, value:0})), AX = [0,0,0,0];
  const GP = { id:'Pro Controller 057e', index:0, connected:true, mapping:'standard', buttons:B, axes:AX };
  navigator.getGamepads = () => [GP]; PAD.usingPad = true;
  const tap = (i) => { B[i] = {pressed:true, value:1}; pollPad(1/60); B[i] = {pressed:false, value:0}; pollPad(1/60); };
  const nm = () => NAV.el ? (NAV.el.id || NAV.el.dataset.map || NAV.el.dataset.setting || NAV.el.className) : null;
  const log = []; pollPad(1/60);
  setNavFocus($('msettings')); tap(1); log.push('in ' + game.state + ' at ' + nm());
  for (let i = 0; i < 10 && !(NAV.el.classList.contains('ddbtn') && NAV.el.closest('label')?.textContent.includes('difficulty')); i++) tap(13);
  log.push('on ' + nm() + ' / ' + (NAV.el.closest('label')?.textContent || '').slice(0, 20));
  tap(1); log.push('open: ' + !!openDropdown());
  tap(13); tap(13); tap(13); tap(13);
  window.__shot = true;
  return log;
};
window.__pick = () => { const B = navigator.getGamepads()[0].buttons; B[1] = {pressed:true,value:1}; pollPad(1/60); B[1]={pressed:false,value:0}; pollPad(1/60);
  game.setup(); const lv = game.roster.filter(r => !r.player).map(r => r.name + ':' + r.ent.P.rank.toFixed(2));
  return 'difficulty=' + settings.difficulty + ' open=' + !!openDropdown() + ' | ' + lv.join(' '); };'''
lines=js.split('\n'); imports=[l for l in lines if l.startswith('import ')]; body='\n'.join(l for l in lines if not l.startswith('import '))
body=body.replace('/*TEST_HOOK*/', hook).replace('requestAnimationFrame(frame);\n', '')
html=src.replace('<!--SCRIPT-->','<script type="importmap">{"imports":{"three":"/node_modules/three/build/three.module.js","three/addons/":"/node_modules/three/examples/jsm/"}}</script><script type="module">\n'+'\n'.join(imports)+'\n{\n'+body+'\nwindow.__ready = 1;\n}\n</script>')
html=re.sub(r'<link[^>]*fonts\.googleapis[^>]*>','',html)
open(f'{ROOT}/tests/{PAGE}','w').write(html)
srv=serve()
VIEWS={"over":{}}
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(channel='chrome',headless=True,args=CHROME_ARGS)
        pg=await b.new_page(viewport={'width':1280,'height':720}); logs=[]
        pg.on('pageerror',lambda e: logs.append(f'PAGEERROR: {e}'))
        await pg.goto(f'http://localhost:{PORT}/{PAGE}'); await ready(pg)
        for name,cfg in VIEWS.items():
            import json
            print('\n'.join(await pg.evaluate('window.__pad()'))); await pg.wait_for_timeout(200); await pg.screenshot(path='m_dd.png'); print(await pg.evaluate('window.__pick()')); await pg.wait_for_timeout(200); await pg.screenshot(path='m_set.png')
            await pg.screenshot(path='padmenu.png')
            await pg.wait_for_timeout(300)
        print('\n'.join(logs) or 'no page errors')
        await b.close()
asyncio.run(main()); srv.terminate()
