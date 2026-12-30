import numpy as np, os
from PIL import Image, ImageFilter
from concurrent.futures import ThreadPoolExecutor
O='out/tex/'; rs=lambda a,s:np.dstack([np.asarray(Image.fromarray(a[...,c]).resize((s,s),Image.BOX if a.shape[0]>s else Image.BICUBIC)) for c in range(a.shape[2])])
def blur(a,r): return np.asarray(Image.fromarray((np.clip(a,0,1)*255).astype('uint8')).filter(ImageFilter.GaussianBlur(r))).astype('f4')/255
def do(a):
    tag,size=a; z=np.load('mid/bake_%s.npz'%tag); hd=rs(z['h'][...,None],size)[...,0]>.5; b,mr,n=rs(z['c'],size),rs(z['m'],size),rs(z['n'],size); s=b.shape[0]
    mx,mn=b.max(2),b.min(2); sat=(mx-mn)/np.maximum(mx,1e-3); teal=np.clip((sat-.38)*6,0,1)*np.clip((b[...,2]-b[...,0]-.08)*10,0,1)*np.clip((mx-.22)*8,0,1); lum=b@np.array([.3,.59,.11],'f4')
    visor=teal*hd; teal=teal*(1-visor); k=s/1024; core=np.clip((blur(teal,3.2*k)-.62)*4,0,1); vedge=visor*np.clip((.8-blur(visor,5*k))*3,0,1)
    rng=np.random.default_rng(3); no=np.zeros((s,s),'f4')
    for k,w in ((8,.3),(32,.3),(128,.25),(512,.15)): no+=w*np.asarray(Image.fromarray(rng.random((k,k)).astype('f4')).resize((s,s),Image.BICUBIC))
    arm=np.clip((lum-.4)*4,0,1)*(1-teal)*(1-visor); curv=np.clip((lum-blur(lum,4*s/1024))*4,0,1); cav=np.clip((blur(lum,5*s/1024)-lum)*4,0,1)*arm
    scr=np.clip((no-.56)*9,0,1)*np.clip((blur(rng.random((s,s)),1.2)-.52)*14,0,1)   # worn patches
    for team,pl,acc,cloth in (('cyan',(.30,.345,.43),(.04,.55,.75),(.075,.082,.1)),('red',(.37,.30,.32),(.8,.07,.16),(.095,.08,.084))):
        q=np.array(pl,'f4')*(lum/.85).clip(0,1.1)[...,None]*(.8+.4*no)[...,None]*(1-.5*cav)[...,None]+(curv*.13+scr*.10)[...,None]
        c=np.array(cloth,'f4')*(.45+3.2*lum)[...,None]*(1-arm[...,None])+q*arm[...,None]; c=c*(1-teal[...,None])+np.array(acc,'f4')*(.12+.5*lum)[...,None]*teal[...,None]; c=c*(1-visor[...,None])+np.array((.012,.014,.02),'f4')*visor[...,None]
        Image.fromarray((np.clip(c,0,1)*255).astype('uint8')).save(O+f's_{tag}_{team}.webp',quality=84)
        if tag=='arm': break
    ro=(1-arm)*.78+arm*(.36+.3*no-.12*curv-.08*scr+.2*cav); ro=ro*(1-teal)+.32*teal; ro=ro*(1-visor)+.07*visor; me=arm*(.42+.35*scr)*(1-teal)+visor*.0; glow=np.maximum(core,vedge*.55)
    Image.fromarray((np.clip(np.dstack([glow,ro,me]),0,1)*255).astype('uint8')).save(O+f's_{tag}_orm.webp',quality=86)
    if tag!='far': n/=np.linalg.norm(n,axis=2,keepdims=True); Image.fromarray(((n*.5+.5)*255).round().astype('uint8')).save(O+f's_{tag}_normal.webp',quality=90)
    return tag,round(float(teal.mean()),3),round(float(arm.mean()),2)
with ThreadPoolExecutor(3) as ex: print(*ex.map(do,(('near',1024),('far',512),('arm',1024))))
for f in ('s_cyan','s_red','s_orm','s_normal'):
    if os.path.exists(O+f+'.webp'): os.remove(O+f+'.webp')
print({f:os.path.getsize(O+f)//1024 for f in sorted(os.listdir(O)) if f.startswith('s_')})
o=Image.new('RGB',(1500,500))
for i,k in enumerate(('near_cyan','near_orm','near_normal')): o.paste(Image.open(O+f's_{k}.webp').convert('RGB').resize((500,500)),(500*i,0))
o.save('../tex_a.jpg')
