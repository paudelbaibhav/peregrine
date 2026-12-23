# one picture set for the whole driver: colour, normal, and AO/roughness/metal in one
import sys,time,pickle,numpy as np
from mesh import *
from scipy import ndimage as nd
N=int(sys.argv[1]) if len(sys.argv)>1 else 2048
G=pickle.load(open('geo.pkl','rb')); out=G['out']; t0=time.time()
ORD=[n for n in out if n!='Harness']+['X_Belt','X_Metal']; PT=pickle.load(open('parts.pkl','rb'))
for n in ('X_Belt','X_Metal'): p=PT[n]; out[n]=dict(lo=(p['v'],p['f'],p['uv']),hi=(p['v'],p['f'],p['uv'],p['v']))
def raster(V,F,U,attrs,buf,mask,val):
    """writes attributes (per corner arrays) into the sheet"""
    T=[];C=[];a=0
    for x in F:
        for k in range(1,len(x)-1): C.append((a,a+k,a+k+1))
        a+=len(x)
    C=np.array(C); uv=np.concatenate(U)*[N,N]; uv=np.c_[uv[:,0]-.5,N-uv[:,1]-.5]; P=uv[C]
    lo=np.floor(P.min(1)-.8).astype(int).clip(0,N-1); hi=np.ceil(P.max(1)+.8).astype(int).clip(0,N-1)
    d1=P[:,1]-P[:,0]; d2=P[:,2]-P[:,0]; det=d1[:,0]*d2[:,1]-d1[:,1]*d2[:,0]
    for t in np.where(np.abs(det)>1e-9)[0]:
        x0,y0=lo[t]; x1,y1=hi[t]; X,Y=np.meshgrid(np.arange(x0,x1+1),np.arange(y0,y1+1)); qx=X-P[t,0,0]; qy=Y-P[t,0,1]; b=(qx*d2[t,1]-qy*d2[t,0])/det[t]; c=(qy*d1[t,0]-qx*d1[t,1])/det[t]; a_=1-b-c; e=-.35/max(1.,np.sqrt(abs(det[t]))); m=(a_>=e)&(b>=e)&(c>=e)
        if not m.any(): continue
        ys,xs=Y[m],X[m]; w=np.stack([a_[m],b[m],c[m]],1); i=C[t]; buf[ys,xs]=np.einsum('nk,kd->nd',w,attrs[i]); mask[ys,xs]=val
pos=np.zeros((N,N,3),np.float32); pst=np.zeros((N,N,3),np.float32); nh=np.zeros((N,N,3),np.float32); nl=np.zeros((N,N,3),np.float32); tg=np.zeros((N,N,3),np.float32); part=np.full((N,N),-1,np.int16); m2=part.copy()
def tangents(V,F,U,Nn):
    """per corner tangent, the way three.js works it out from the picture places"""
    n=len(V); T=np.zeros((n,3))
    for x,u in zip(F,U):
        for k in range(1,len(x)-1):
            i=(x[0],x[k],x[k+1]); e1=V[i[1]]-V[i[0]]; e2=V[i[2]]-V[i[0]]; a=u[k]-u[0]; b=u[k+1]-u[0]; d=a[0]*b[1]-a[1]*b[0]
            if abs(d)<1e-14: continue
            t=(e1*b[1]-e2*a[1])/d; t/=max(np.linalg.norm(t),1e-12); 
            for j in i: T[j]+=t
    return T
ZERO=[]
for pi,n in enumerate(ORD):
    vh,fh,uh,rh=out[n]['hi']; vl,fl,ul=out[n]['lo'][:3]; ih=np.concatenate(fh); il=np.concatenate(fl)
    Nh=vnormals(vh,fh); Nl=vnormals(vl,fl); q=np.zeros((N,N,9),np.float32); 
    raster(vh,fh,uh,np.c_[rh[ih],vh[ih],Nh[ih]],q,part,pi); m=part==pi; pos[m]=q[m][:,:3]; pst[m]=q[m][:,3:6]; nh[m]=q[m][:,6:]
    # corner tangents must not run across a cut in the sheet: split the points by place first
    key=np.round(np.concatenate(ul)*1e5).astype(np.int64); k3=np.c_[il,key]; _,first,inv=np.unique(k3,axis=0,return_index=True,return_inverse=True); inv=inv.ravel(); f2=[];a=0
    for x in fl: f2.append(inv[a:a+len(x)]); a+=len(x)
    Tl=tangents(vl[il[first]],f2,ul,None); q=np.zeros((N,N,6),np.float32); raster(vl,fl,ul,np.c_[Nl[il],Tl[inv]],q,m2,pi); m=(m2==pi); nl[m]=q[m][:,:3]; tg[m]=q[m][:,3:]
    print(n,round(time.time()-t0,1),flush=True)
np.savez('/tmp/bake.npz',pos=pos,pst=pst,nh=nh,nl=nl,tg=tg,part=part,m2=m2,ORD=ORD); 
