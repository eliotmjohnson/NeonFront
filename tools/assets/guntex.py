import numpy as np, os, glob
from PIL import Image, ImageFilter
from concurrent.futures import ThreadPoolExecutor
import sys; R=sys.argv[1]+'/dl/guns2/pack/'; O='out/tex/'
G={'m4':('M4A1/M4A1','_Normal',2048),'ak':('AK-47/AK47','_Normal_DirectX',2048),'suomi':('Suomi_KP/Suomi_KP','_Normal',2048),'grease':('GreaseGun/Grease_Gun','_Normal_DirectX',1024),'shotgun':('Shotgun/Shotgun','_Normal_DirectX',2048),'sniper':('Sniper/Sniper','_Normal',2048),'makarov':('Pistol_MK/Makarov','_Normal',1024),'luger':('Luger/Luger','_Normal_DirectX',1024),'frag':('FragGrenade/FragGrenade','_Normal_DirectX',512)}
def one(k):
    f,nn,s=G[k]; op=lambda x,m='RGB',z=s:np.asarray(Image.open(R+f+x+'.png').convert(m).resize((z,z),Image.LANCZOS)).astype(np.float32)/255
    b=op('_Base_Color'); mx,mn=b.max(2),b.min(2); lum=b@np.array([.3,.59,.11],np.float32); sat=(mx-mn)/np.maximum(mx,.02)
    wood=np.clip((sat-.22)*5,0,1)*np.clip((mx-.06)*12,0,1)   # wood, olive and red-brown parts -> dark blue-grey polymer, their grain kept faintly
    poly=np.array([.115,.125,.15])*(.55+1.0*lum/max(.05,np.median(lum[wood>.5]) if (wood>.5).any() else .3)).clip(.6,1.7)[...,None]
    c=b*(1-wood[...,None])+poly*wood[...,None]; c=c*np.array([.97,1.,1.07]); c=np.clip(c*1.25+.012,0,1)
    Image.fromarray((c*255).astype('uint8')).save(O+f'g_{k}_c.webp',quality=80)
    n=op(nn); 
    if 'DirectX' in nn: n[...,1]=1-n[...,1]
    Image.fromarray((n*255).astype('uint8')).save(O+f'g_{k}_n.webp',quality=80)
    h=min(s,1024); ro=op('_Roughness','L',h); me=op('_Metallic','L',h); w=np.asarray(Image.fromarray((wood*255).astype('uint8')).resize((h,h))).astype(np.float32)/255
    ro=ro*(1-w)+np.clip(ro,.5,.75)*w; Image.fromarray((np.dstack([np.ones_like(ro),ro,me*(1-w)])*255).astype('uint8')).save(O+f'g_{k}_o.webp',quality=80)
    return k,round(float(wood.mean()),2),[os.path.getsize(O+f'g_{k}_{x}.webp')//1024 for x in 'cno']
with ThreadPoolExecutor(6) as ex: print(*ex.map(one,G),sep='\n')
