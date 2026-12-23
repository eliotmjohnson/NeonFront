# Fresh unwrap of the low meshes, and the full model's colour, shine and relief baked onto them.
import numpy as np, xatlas, json, time, sys
from scipy.spatial import cKDTree
from PIL import Image, ImageFilter
t0=time.time(); f=lambda n,d,w: np.fromfile('mid/'+n,d).reshape(-1,w); T='out/tex/'
hp,hn,hu,hi=f('hi_p','f4',3),f('hi_n','f4',3),f('hi_u','f4',2),f('hi_i','u4',3); tex=[np.asarray(Image.open(T+'soldier_%s.jpg'%k).convert('RGB')).astype(np.float32)/255 for k in ('base','mr','normal')]
P,Uv=hp[hi],hu[hi]; e1,e2=P[:,1]-P[:,0],P[:,2]-P[:,0]; d1,d2=Uv[:,1]-Uv[:,0],Uv[:,2]-Uv[:,0]; det=d1[:,0]*d2[:,1]-d2[:,0]*d1[:,1]; det=np.where(abs(det)<1e-12,1e-12,det)
tan=(e1*d2[:,1:2]-e2*d1[:,1:2])/det[:,None]; bit=(e2*d1[:,0:1]-e1*d2[:,0:1])/det[:,None]; un=lambda v: v/np.maximum(np.linalg.norm(v,axis=1,keepdims=True),1e-9); tan,bit=un(tan),un(bit)
area=np.linalg.norm(np.cross(e1,e2),axis=1); rng=np.random.default_rng(1); N=3_200_000; tri=rng.choice(len(hi),N,p=area/area.sum()); a,b=rng.random(N),rng.random(N); fl=a+b>1; a[fl],b[fl]=1-a[fl],1-b[fl]; w=np.stack([1-a-b,a,b],1).astype('f4')
sp=(P[tri]*w[...,None]).sum(1); su=(Uv[tri]*w[...,None]).sum(1); sn=un((hn[hi][tri]*w[...,None]).sum(1)); H,W=tex[0].shape[:2]; px=np.clip((su[:,0]%1*W).astype(int),0,W-1); py=np.clip((su[:,1]%1*H).astype(int),0,H-1)
base,mr=tex[0][py,px],tex[1][py,px]; nm=tex[2][py,px]*2-1; nrm=un(tan[tri]*nm[:,:1]-bit[tri]*nm[:,1:2]*-1*-1+sn*np.maximum(nm[:,2:],.2)); tree=cKDTree(sp); print('samples',round(time.time()-t0,1))
out={}; chunks=[]; off=0
def put(x):
    global off; b=x.tobytes(); b+=b'\0'*(-len(b)%4); chunks.append(b); o={'at':off,'n':int(x.size)}; off+=len(b); return o
def raster(uv,tris,S):   # which triangle and where in it, per texel
    ti=np.full((S,S),-1,int); bc=np.zeros((S,S,3),'f4')
    for k,(A,B,C) in enumerate(uv[tris]*S):
        x0,y0=np.floor(np.minimum(np.minimum(A,B),C)-1).astype(int).clip(0,S-1); x1,y1=np.ceil(np.maximum(np.maximum(A,B),C)+1).astype(int).clip(0,S-1); d=(B[0]-A[0])*(C[1]-A[1])-(C[0]-A[0])*(B[1]-A[1])
        if abs(d)<1e-9: continue
        X,Y=np.meshgrid(np.arange(x0,x1+1)+.5,np.arange(y0,y1+1)+.5); u=((X-A[0])*(C[1]-A[1])-(C[0]-A[0])*(Y-A[1]))/d; v=((B[0]-A[0])*(Y-A[1])-(X-A[0])*(B[1]-A[1]))/d; m=(u>=-.02)&(v>=-.02)&(u+v<=1.02)
        ti[y0:y1+1,x0:x1+1][m]=k; bc[y0:y1+1,x0:x1+1][m]=np.stack([1-u-v,u,v],-1)[m]
    return ti,bc
def grow(img,ok,n):
    for _ in range(n):
        s=np.zeros_like(img); c=np.zeros(ok.shape,'f4')
        for dy,dx in ((0,1),(0,-1),(1,0),(-1,0)): r=np.roll(ok,(dy,dx),(0,1)); s+=np.roll(img,(dy,dx),(0,1))*r[...,None]; c+=r
        n2=(~ok)&(c>0); img[n2]=s[n2]/c[n2][:,None]; ok=ok|n2
    return img
def one(names,S,tag,frames=None):
    at=xatlas.Atlas(); data=[]
    for n in names: p,nn,i=f(n+'_p','f4',3),f(n+'_n','f4',3),f(n+'_i','u4',3); at.add_mesh(p,i,nn); data.append((p,nn,n))
    Hd=np.zeros((S,S),'f4')
    co=xatlas.ChartOptions(); co.max_iterations=2; po=xatlas.PackOptions(); po.resolution=S; po.padding=5; po.bilinear=True; at.generate(co,po); C=np.zeros((S,S,3),'f4'); M=np.zeros((S,S,3),'f4'); Nn=np.zeros((S,S,3),'f4'); Nn[...,2]=1; ok=np.zeros((S,S),bool)
    for k,(p,nn,n) in enumerate(data):
        vm,ii,uv=at[k]; p,nn=p[vm],nn[vm]; ti,bc=raster(uv,ii,S); m=ti>=0; t=ii[ti[m]]; b=bc[m][...,None]; q=(p[t]*b).sum(1); ln=un((nn[t]*b).sum(1)); dist,idx=tree.query(q+ln*.0,k=6,workers=-1)
        dot=(sn[idx]*ln[:,None]).sum(2); wt=np.where(dot>.2,1/(dist+2e-4)**2,1e-6); wt/=wt.sum(1,keepdims=True); C[m]=(base[idx]*wt[...,None]).sum(1); M[m]=(mr[idx]*wt[...,None]).sum(1); wn=un((nrm[idx]*wt[...,None]).sum(1))
        Q,Z=p[ii],uv[ii]; a1,a2=Q[:,1]-Q[:,0],Q[:,2]-Q[:,0]; b1,b2=Z[:,1]-Z[:,0],Z[:,2]-Z[:,0]; dt=b1[:,0]*b2[:,1]-b2[:,0]*b1[:,1]; dt=np.where(abs(dt)<1e-14,1e-14,dt)[:,None]; tu=(a1*b2[:,1:2]-a2*b1[:,1:2])/dt; tv=(a2*b1[:,0:1]-a1*b2[:,0:1])/dt; tu,tv=tu[ti[m]],tv[ti[m]]
        tu=un(tu-ln*(tu*ln).sum(1,keepdims=True)); tv=un(tv-ln*(tv*ln).sum(1,keepdims=True)); Nn[m]=np.stack([(wn*tu).sum(1),(wn*tv).sum(1),np.maximum((wn*ln).sum(1),.15)],1); ok|=m
        far=dist[:,0]
        if not frames: jj,ww=f(n+'_j','u1',4)[vm],f(n+'_w','u1',4)[vm]; hw=(np.where(jj==17,ww,0).sum(1)/255.).astype('f4'); Hd[m]=(hw[t]*b[...,0]).sum(1)
        pp,pn=p.copy(),nn.copy()
        if frames: F=np.array(frames[k]).reshape(4,4).T; pp=pp@F[:3,:3].T+F[:3,3]; pn=pn@F[:3,:3].T
        if n.startswith('hand'): k2=np.clip((.004-pp[:,2])/.012,0,1); pp[:,:2]*=(1-.17*k2)[:,None]   # tucked inside the cuff
        e=dict(v=len(vm),pos=put(np.round(pp/2*32767).astype('<i2')),nor=put(np.round(un(pn)*127).astype('i1')),uv=put(np.round(uv.clip(0,1)*65535).astype('<u2')),index=put(ii.astype('<u2')))
        if not frames: e['joint']=put(f(n+'_j','u1',4)[vm]); e['weight']=put(f(n+'_w','u1',4)[vm])
        out[n]=e; print(tag,n,'charts',at.chart_count,'verts',len(vm),'tris',len(ii),'gap mm',round(float(np.percentile(far,99))*1000,1),'fill',round(float(ok.mean()),2),round(time.time()-t0,1))
    for im in (C,M,Nn): grow(im,ok.copy(),10)
    Nn=Nn/np.linalg.norm(Nn,axis=2,keepdims=True)
    np.savez('mid/bake_'+tag,c=C,m=M,n=Nn,ok=ok,h=Hd)
me=json.load(open('mid/meta.json')); one(['near'],2048,'near'); one(['far'],512,'far'); one(['armL','armR','handL','handR'],2048,'arm',[me['frames'][k] for k in ('Left','Right','LeftHand','RightHand')])
json.dump({'near':out['near'],'far':out['far'],'inv':me['inv'],'arm':{'Left':out['armL'],'Right':out['armR'],'LeftHand':out['handL'],'RightHand':out['handR']}},open('out/soldier.json','w')); open('out/soldier.bin','wb').write(b''.join(chunks)); print('soldier.bin',off,round(time.time()-t0,1))
