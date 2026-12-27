import sys,time,numpy as np; sys.path.insert(0,__import__('os').path.dirname(__import__('os').path.abspath(__file__))); from fabric import *; import math
D=np.load('/tmp/dress.npz'); W=np.load('/tmp/wrap.npz')
def R(a,ax): c,s=math.cos(a),math.sin(a); return np.array({'z':[[c,-s,0],[s,c,0],[0,0,1]],'y':[[c,0,s],[0,1,0],[-s,0,c]],'x':[[1,0,0],[0,c,-s],[0,s,c]]}[ax])
H=R(math.pi/2+.15,'z')@R(-.22,'y')@R(-.5,'x'); off=np.array([.265,.01,.765]); T=lambda v:v@H.T+off
parts=[(D['body'][0],D['bf']),(D['jacket'][0],D['jf']),(D['trousers'][0],D['tf']),(T(W['V'][::1]),W['F']),(T(W['B']),W['BF'])]; Q=np.vstack([v for v,_ in parts]); N=np.vstack([normals(np.asarray(v,float),f) for v,f in parts]); n=len(parts[-1][0]); 
b=T(W['B'])-T(np.array([[0,0,0]])*1.); 
ax=T(W['B'].reshape(160,160,3).mean(1)); nb=N[-n:]; o=T(W['B'])-np.repeat(ax,160,0); 
if (nb*o).sum()<0: N[-n:]*=-1
m=len(W['V']); wn=N[-n-m:-n]; wv=T(W['V']); near=np.abs(wv[:,None,:]-ax[None,::16]).sum(2).argmin(1); out=wv-ax[::16][near]
if (wn*out).sum()<0: N[-n-m:-n]*=-1
print('turned',(wn*out).sum())
t0=time.time(); k=150; u=np.linspace(-.42,.42,k); X,Y=np.meshgrid(u,u,indexing='ij'); g=.25; P=np.stack([.285+X*math.cos(g)*.95-Y*math.sin(g)*.95,-.09+X*math.sin(g)*.95+Y*math.cos(g)*.95,1.02-.22*Y+0*X],-1).reshape(-1,3); i=np.arange(k*k).reshape(k,k); F=np.c_[i[:-1,:-1].ravel(),i[1:,:-1].ravel(),i[1:,1:].ravel(),i[:-1,1:].ravel()]
rng=np.random.default_rng(4); P[:,2]+=.012*np.sin(X.ravel()*17+Y.ravel()*9)+.01*np.sin(Y.ravel()*23-X.ravel()*6); c=Cloth(P,F,loose=1.05,bend=.16,press=.5,thick=.0055)
# not over the face
for s in range(230): c.step(1/200,(Q,N),gap=.004,rub=.3,its=9,every=3,n=s,keep=.99 if s<120 else .96)
print(time.time()-t0); np.savez('/tmp/shawl.npz',V=c.P,F=F,cut=np.stack([X.ravel()*0,X.ravel(),Y.ravel()],1))
