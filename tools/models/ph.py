# ph.py OUT RES model...  : fetch Poly Haven (CC0) glTF models
import json,os,sys,urllib.request
from concurrent.futures import ThreadPoolExecutor
out,res,names=sys.argv[1],sys.argv[2],sys.argv[3:]
def get(u): return urllib.request.urlopen(urllib.request.Request(u,headers={'User-Agent':'asset-browser'}),timeout=60).read()
def one(n):
    d=json.loads(get('https://api.polyhaven.com/files/'+n)); g=d['gltf'][res]['gltf']; base=os.path.realpath(os.path.join(out,n)); tot=0
    for rel,u in [(n+'.gltf',g['url'])]+[(k,v['url']) for k,v in g['include'].items()]:
        p=os.path.realpath(os.path.join(base,rel)); assert p.startswith(base+os.sep) and u.startswith('https://dl.polyhaven.org/')
        os.makedirs(os.path.dirname(p),exist_ok=True); b=get(u); open(p,'wb').write(b); tot+=len(b)
    return n,tot
with ThreadPoolExecutor(4) as ex:
    for n,t in ex.map(one,names): print(n,round(t/1e6,1),'MB')
