# phtex.py OUT RES name... : fetch Poly Haven (CC0) scanned surfaces: colour, normal (GL), roughness/AO/metal, height
import json,os,sys,urllib.request
from concurrent.futures import ThreadPoolExecutor
out,res,names=sys.argv[1],sys.argv[2],sys.argv[3:]
def get(u): return urllib.request.urlopen(urllib.request.Request(u,headers={'User-Agent':'asset-browser'}),timeout=60).read()
def one(n):
    try:
        d=json.loads(get('https://api.polyhaven.com/files/'+n)); got=[]
        for k in ('Diffuse','nor_gl','Rough','arm','Displacement','AO'):
            if k in d and res in d[k] and 'jpg' in d[k][res]:
                u=d[k][res]['jpg']['url']; assert u.startswith('https://dl.polyhaven.org/')
                open(os.path.join(out,f'{n}__{k}.jpg'),'wb').write(get(u)); got.append(k)
        return n,got
    except Exception as e: return n,repr(e)[:120]
with ThreadPoolExecutor(5) as ex:
    for r in ex.map(one,names): print(*r)
