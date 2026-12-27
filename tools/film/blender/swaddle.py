import sys, time, math, numpy as np; sys.path.insert(0,__import__('os').path.dirname(__import__('os').path.abspath(__file__))); from fabric import *
def body(q, a, grow=0):
    r = np.interp(q, [0,.04,.10,.2,.45,.62,.72,.78,.86,.94,.985,1],[.030,.050,.060,.068,.080,.086,.074,.060,.066,.058,.030,.004]); from numpy import cos,sin; return np.stack([(q-.5)*.50, (r*1.10+grow)*cos(a), (r*.90+grow)*sin(a)],-1)
def tube(q0,q1,nq,na,grow,turns=1.,lead=0.):
    q=np.linspace(q0,q1,nq); a=np.linspace(0,2*np.pi*turns,na); Q,A=np.meshgrid(q,a,indexing='ij'); g=grow+.006*(A/(2*np.pi)); P=body(np.clip(Q+lead*(A/(2*np.pi)-.5),0,1),A+1.2,g); i=np.arange(nq*na).reshape(nq,na); return P.reshape(-1,3), np.c_[i[:-1,:-1].ravel(),i[1:,:-1].ravel(),i[1:,1:].ravel(),i[:-1,1:].ravel()], Q.ravel(), A.ravel()
B,BF,_,_=tube(0,1,160,160,0); BN=normals(B,BF); 
if (BN*(B*[0,1,1])).sum()<0: BN=-BN
t0=time.time(); V,F,Q,A=tube(.015,.80,190,470,.006,2.15,.10); print(len(V)); c=Cloth(V,F,loose=1.035,bend=.30,press=.5,thick=.0032); print('made',time.time()-t0)
# drawn tight round the ankles, the belly and the shoulders: threads of the turns shortened there
rng=np.random.default_rng(2); F0=c.P@rng.normal(0,1,(3,3))
for n in range(140):
    k=min(1,n/60); 
    # wind: every point a little towards its place on the body, so the turns hold; noise starts the folds
    T=body(np.clip(Q,0,1),A+1.2,.004+.0045*(A/(2*np.pi))); c.P+=(T-c.P)*.02
    if n<40: c.P+=0.0003*np.stack([np.sin(F0[:,k_]*31+k_*7) for k_ in range(3)],1)
    c.step(1/120,(B,BN),gap=.003,rub=.2,pull=3,its=10,n=n)
print(time.time()-t0,'s'); np.savez('/tmp/wrap.npz',V=c.P,F=F,Q=Q,A=A,B=B,BF=BF)
