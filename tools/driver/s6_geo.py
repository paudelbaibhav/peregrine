# every part in the driving pose: light mesh (for the game) and fine mesh (for the folds in the picture)
import sys
from mesh import *
from mathutils.bvhtree import BVHTree
from mathutils import Vector
SIM=sys.argv[1]
bpy.ops.wm.read_factory_settings(use_empty=True)
parts=pickle.load(open('parts.pkl','rb')); P=pickle.load(open('pose.pkl','rb')); pose=Pose(P['drive']); out={}
D=pickle.load(open(f'suit_{SIM}.pkl','rb'))
# --- suit
p=parts['Suit']; r1,f1,u1,w1=levels(p['v'],p['f'],p['uv'],p['W'],1); rh,fh,uh,wh=levels(p['v'],p['f'],p['uv'],p['W'],2)
if len(D['S'])==len(rh): S=D['S']
else: # coarse trial: carry the coarse folds onto the fine mesh
    assert len(D['S'])==len(r1); S=levels(D['S'],f1,u1,None,1)[0]; rh,fh,uh,wh=levels(r1,f1,u1,w1,1)
S=smooth(S,fh,2,.35)
lh=np.concatenate(fh); t=cKDTree(np.concatenate(uh)); d,i=t.query(np.concatenate(u1)); print('uv match',d.max()); m=np.zeros(len(r1),int); m[np.concatenate(f1)]=lh[i]
def cutcuff(r,f,u):
    """the sleeve stops inside the glove's gauntlet"""
    a=np.full(len(r),-1.)
    for s,sg in (('R',-1),('L',1)):
        wr=rest.h('wrist.'+s); ax=nrm(wr-rest.h('lowerarm01.'+s)); k=(r[:,1]*sg>.3); a[k]=((r[k]-wr)@ax)
    kp=[i for i,x in enumerate(f) if a[x].mean()<-.034]; return [f[i] for i in kp],[u[i] for i in kp]
f1b,u1b=cutcuff(r1,f1,u1); fhb,uhb=cutcuff(rh,fh,uh)
out['Suit']=dict(lo=(S[m],f1b,u1b,w1,rh[m]),hi=(S,fhb,uhb,rh))
v0,f0,u0,w0=levels(p['v'],p['f'],p['uv'],p['W'],0); d,i=t.query(np.concatenate(u0)); m0=np.zeros(len(v0),int); m0[np.concatenate(f0)]=lh[i]; out['Suit']['far']=(S[m0],f0,u0,w0)
suitT=tris(fh); armw=wh[:,[I[n] for n in names if n.startswith(('upperarm02','lowerarm','upperarm01'))]].sum(1); bodyT=np.array([t_ for t_ in suitT if armw[t_].max()<.25]); bvhT=BVHTree.FromPolygons([Vector(x) for x in S],[tuple(map(int,x)) for x in bodyT]); bvh=BVHTree.FromPolygons([Vector(x) for x in S],[tuple(map(int,x)) for x in suitT])
# --- gloves
for s in 'RL':
    p=parts['Glove'+s]
    def shape(lv):
        r,f,u,w=levels(p['v'],p['f'],p['uv'],p['W'],lv); v=pose.skin(r,w); v=smooth(v,f,1+3*lv,.3); n=vnormals(v,f)
        wr=rest.h('wrist.'+s); ax=nrm(wr-rest.h('lowerarm01.'+s)); a=(r-wr)@ax; hb=np.isin(w.argmax(1),[I['wrist.'+s]]+[j for j in range(len(names)) if names[j].startswith('metacarpal')])
        v=v+n*(np.where(hb,.0021,.0016)*np.clip((a+.09)/.05,.3,1))[:,None]
        # gauntlet: outside the sleeve
        A=pose.h('lowerarm01.'+s); Wp=pose.h('wrist.'+s); X=nrm(Wp-A); k=np.where(a<.004)[0]; R_=np.zeros(len(k)); q=v[k]-Wp; h=q@X; rad=q-np.outer(h,X); rr=np.linalg.norm(rad,axis=1); dr=rad/rr[:,None]
        for j,(hh,dd) in enumerate(zip(h,dr)):
            best=0
            for dh in (-.012,-.006,0,.006,.012):
                hit=bvh.ray_cast(Vector(Wp+X*(hh+dh)+dd*.12),Vector(-dd),.12)
                if hit[0] is not None: best=max(best,.12-hit[3])
            R_[j]=best
        tr=np.maximum(rr,R_+.0042); ramp=np.clip((.004-a[k])/.026,0,1); ramp=ramp*ramp*(3-2*ramp); rn=rr+(tr-rr)*ramp; vv=v.copy(); vv[k]=Wp+np.outer(h,X)+dr*rn[:,None]
        fixm=np.ones(len(v)); fixm[k]=0; ring=np.zeros(len(v)); vv=smooth(vv,f,4+6*lv,.5,fix=fixm); return vv,f,u,w,r
    def rim(g,dep=.012,th=.0022):
        # the gauntlet's edge is folded in, so it shows a thickness
        v,f,u,w,r=g; from collections import Counter
        ec=Counter(tuple(sorted((x[i],x[(i+1)%len(x)]))) for x in f for i in range(len(x))); Wp=pose.h('wrist.'+s); X=nrm(Wp-pose.h('lowerarm01.'+s)); n=vnormals(v,f); v=list(v);w=list(w);r=list(r); f=list(f);u=list(u); mp={}
        def inn(a,step):
            if (a,step) not in mp: q=v[a]-n[a]*th+(X*dep if step else 0); mp[(a,step)]=len(v); v.append(q); w.append(w[a]); r.append(r[a])
            return mp[(a,step)]
        for x,uu in list(zip(f,u)):
            for i in range(len(x)):
                a,b=x[i],x[(i+1)%len(x)]
                if ec.get(tuple(sorted((a,b))))==1:
                    for s0,s1 in (((a,b),(inn(a,0),inn(b,0))),((inn(a,0),inn(b,0)),(inn(a,1),inn(b,1)))): f.append([s0[1],s0[0],s1[0],s1[1]]); u.append(np.array([uu[(i+1)%len(x)],uu[i],uu[i],uu[(i+1)%len(x)]]))
        return np.array(v),f,u,np.array(w),np.array(r)
    out['Glove'+s]=dict(lo=rim(shape(0)),hi=(lambda x:(x[0],x[1],x[2],x[4]))(shape(1)))
# --- boots
for s,sg in (('R',-1),('L',1)):
    p=parts['Boot'+s]
    def shape(lv):
        r,f,u,w=levels(p['v'],p['f'],p['uv'],p['W'],lv); n=vnormals(r,f); r2=r+n*.0028; z=r2[:,2]
        r2[:,2]=np.where(z<.012,-.006,z); band=np.clip(1-(z-.0)/.020,0,1); hn=n*[1,1,0]; r2+=hn*(.0035*(band>.05))[:,None]
        fw=w.copy(); return pose.skin(r2,fw),f,u,fw,r
    out['Boot'+s]=dict(lo=shape(1),hi=(lambda x:(x[0],x[1],x[2],x[4]))(shape(2)),far=shape(0)[:4])
# --- neck
p=parts['Neck']; 
def shape(lv): r,f,u,w=levels(p['v'],p['f'],p['uv'],p['W'],lv); v=pose.skin(r,w); return v+vnormals(v,f)*.0025,f,u,w,r
out['Neck']=dict(lo=shape(0),hi=(lambda x:(x[0],x[1],x[2],x[4]))(shape(1)))
# --- helmet on the head
hv=B['co'][[v for v in B['groups']['body'] if names[B['W'][v].argmax()]=='head' or B['co'][v][2]>1.62]]; print('head box',hv.min(0).round(3),hv.max(0).round(3),'eye',rest.h('eye.L').round(3))
top=hv[:,2].max(); cz=top-.119; cx=(hv[hv[:,2]>cz-.02][:,0].min()+hv[hv[:,2]>cz-.02][:,0].max())/2-.004; hc=np.array([cx,0,cz]); print('helmet middle',hc.round(3),'eye against it',(rest.h('eye.L')-hc).round(3))
wH=np.zeros((1,len(names)),np.float32); wH[0,I['head']]=1; Rh=axr([0,1,0],2.0)
for n,p in parts.items():
    if n.startswith('H_'):
        r=p['v']@Rh.T+hc; w=np.repeat(wH,len(r),0); v=pose.skin(r,w); out[n]=dict(lo=(v,p['f'],p['uv'],w,p['v']),hi=(v,p['f'],p['uv'],p['v']))
eye=(pose.h('eye.L')+pose.h('eye.R'))/2
# --- harness: webbing laid over the suit
fine=(S,suitT); Wf=wh; tree=cKDTree(S)
HN=[]   # list of (v,f,uv,W)
ub=np.concatenate(parts['X_Belt']['uv']); xb=np.concatenate([parts['X_Belt']['v'][x] for x in parts['X_Belt']['f']]); um=np.concatenate(parts['X_Metal']['uv']); xm=np.concatenate([parts['X_Metal']['v'][x] for x in parts['X_Metal']['f']])
fitb,_a,_b,_c=np.linalg.lstsq(np.c_[xb[:,0]-3,xb[:,1],np.ones(len(xb))],ub,rcond=None); fitm=np.linalg.lstsq(np.c_[xm[:,0]-4,xm[:,1],np.ones(len(xm))],um,rcond=None)[0]
beltuv=lambda s,t: np.c_[s,t,np.ones(len(s))]@fitb
armw2=armw; keepT=np.array([t_ for t_ in suitT if armw2[t_].max()<.35]); SS=smooth(S,fh,60,.5); nS=vnormals(SS,fh); SS=SS+nS*.006; bvhS=BVHTree.FromPolygons([Vector(x) for x in SS],[tuple(map(int,x)) for x in keepT]); nS=vnormals(smooth(S,fh,120,.5),fh); trS=cKDTree(SS[np.unique(keepT)]); idS=np.unique(keepT)
def near(p):
    q=np.array(bvhS.find_nearest(Vector(p))[0]); k=idS[trS.query(q,k=14)[1]]; return q,nrm(nS[k].mean(0))
def onto(p,frm,lift): q,n=near(p); return q+n*lift,n,True
RIB=[]
def strap(ctrl,w,centre=None,n=46,lift=.001,free=()):
    from scipy.interpolate import CubicSpline
    ctrl=np.array(ctrl,float); d=np.r_[0,np.cumsum(np.linalg.norm(np.diff(ctrl,axis=0),axis=1))]; cs=CubicSpline(d,ctrl); s=np.linspace(0,d[-1],n); c=cs(s)
    fr=np.interp(s,d,np.array([1. if i in free else 0. for i in range(len(ctrl))])); fr=fr*fr*(3-2*fr)
    for it in range(14):
        for i in range(n):
            q,nn=near(c[i]); c[i]=c[i]*fr[i]+(q+nn*lift)*(1-fr[i])
        if it<13: e0,e1=c[0].copy(),c[-1].copy(); c[1:-1]=.4*c[1:-1]+.3*(c[:-2]+c[2:]); c[0],c[-1]=e0,e1
    nn=np.array([near(x)[1] for x in c]); 
    for _ in range(12): nn[1:-1]=.4*nn[1:-1]+.3*(nn[:-2]+nn[2:])
    T=np.gradient(c,axis=0); T/=np.linalg.norm(T,axis=1)[:,None]; nn-=T*(nn*T).sum(1)[:,None]; nn/=np.linalg.norm(nn,axis=1)[:,None]; sd=np.cross(T,nn)
    R=np.stack([c+sd*w*t-nn*w*.10*abs(2*t)**2*(1-fr[:,None]) for t in (-.5,-.17,.17,.5)],1)
    for i in range(n):
        for k in (0,3):
            q,m_=near(R[i,k]); g=np.dot(R[i,k]-q,m_)
            R[i,k]+=(-m_*(g-lift)*.75)*(1-fr[i])
    for k in range(4):
        for _ in range(6): R[1:-1,k]=.4*R[1:-1,k]+.3*(R[:-2,k]+R[2:,k])
    RIB.append((R,nn,w,fr))
    s=np.r_[0,np.cumsum(np.linalg.norm(np.diff(R.mean(1),axis=0),axis=1))]; th=.0022; top=R+nn[:,None]*th
    ring=np.concatenate([top,R[:,::-1]],1); m=ring.shape[1]; V=ring.reshape(-1,3); F=[];U=[]
    tv=np.r_[.002,.0165,.0335,.048,.048,.0335,.0165,.002]; P_=.28; tri=lambda x: .01+abs(((x/P_)%2)-1)*P_
    for i in range(n-1):
        for k in range(m):
            k2=(k+1)%m; f=[i*m+k,i*m+k2,(i+1)*m+k2,(i+1)*m+k]; a,b=tri(s[i]),tri(s[i+1])
            if int(s[i]/P_)!=int(s[i+1]/P_): b=a+.02
            F.append(f); U.append(beltuv(np.array([a,a,b,b]),np.array([tv[k],tv[k2],tv[k2],tv[k]])))
    c0=np.cross(V[F[0][1]]-V[F[0][0]],V[F[0][2]]-V[F[0][0]])
    if np.dot(c0,nn[0])<0: F=[x[::-1] for x in F]; U=[x[::-1] for x in U]
    W=np.mean([Wf[tree.query(V,k=8)[1][:,j]] for j in range(8)],0); HN.append((V,F,U,W,fr)); return R
H=pose.h('spine05'); Ch=pose.h('spine01'); y0=C['hip'][1]
torso=lambda p: np.array([np.interp(p[2],[.5,.65,.95,1.05],[C['hip'][0]+.01,C['hip'][0]-.03,Ch[0]-.0,Ch[0]+.01]),y0+(p[1]-y0)*.25,min(p[2],1.01)-(.05 if p[2]>1. else 0)])
lapc=lambda p: np.array([C['hip'][0]-.0,y0+(p[1]-y0)*.55,.545])
sh=pose.h('upperarm01.L'); topz=S[:,2].max()
bx,_,_=onto((C['hip'][0]+.16,y0,.66),None,.006); print('buckle',bx.round(3),'shoulder',sh.round(3),'neck',pose.h('neck01').round(3))
nk=pose.h('neck01')
for sg in (1,-1):
    yy=y0+sg*.082
    a=strap([(nk[0]-.175,y0+sg*.082,nk[2]-.100),(nk[0]-.115,y0+sg*.092,nk[2]-.030),(nk[0]-.02,y0+sg*.105,nk[2]-.015),(nk[0]+.09,y0+sg*.098,nk[2]-.09),(nk[0]+.15,y0+sg*.072,nk[2]-.20),(bx[0]+.02,y0+sg*.045,bx[2]+.10),(bx[0]+.004,y0+sg*.022,bx[2]+.020)],.050,torso,free=(0,1))
    strap([(C['hip'][0]-.10,y0+sg*.172,.43),(C['hip'][0]-.035,y0+sg*.183,.565),(C['hip'][0]+.055,y0+sg*.12,.640),(bx[0],y0+sg*.03,bx[2])],.050,lapc,n=30,free=(0,))
    strap([(bx[0]+.006,y0+sg*.010,bx[2]-.022),(bx[0]+.045,y0+sg*.018,bx[2]-.065),(bx[0]+.03,y0+sg*.03,.56),(bx[0]-.02,y0+sg*.035,.50)],.030,lapc,n=18,free=(3,))
def lump(verts,faces,at,X,Y,Z,wfrom):
    v=np.array(verts); V=at+v[:,:1]*X+v[:,1:2]*Y+v[:,2:3]*Z; faces=[list(x) for x in faces]; U=[np.c_[.03+v[x][:,0]*.35,.03+(v[x][:,1]+v[x][:,2])*.35,np.ones(len(x))]@fitm for x in faces]; w=np.repeat(Wf[tree.query(wfrom,k=12)[1]].mean(0,keepdims=True),len(V),0); HN.append((V,[list(x) for x in faces],U,w,None))
# turn buckle: a round lock with a lever ring
nz=nrm([.80,0,.60]); yx=np.array([0,1.,0]); xx=np.cross(yx,nz)
def lathe(prof,n=28):
    v=[(r*np.cos(2*np.pi*k/n),r*np.sin(2*np.pi*k/n),z) for r,z in prof for k in range(n)]; f=[(i*n+k,i*n+(k+1)%n,(i+1)*n+(k+1)%n,(i+1)*n+k) for i in range(len(prof)-1) for k in range(n)]; f.append(tuple(range((len(prof)-1)*n,len(prof)*n))); return v,f
v,f=lathe([(.031,-.006),(.033,-.003),(.033,.005),(.030,.0075),(.026,.0075),(.0245,.006),(.0225,.006),(.021,.012),(.018,.0135),(.004,.0135)]); lump(v,f,bx+nz*.004,xx,yx,nz,bx)
box=lambda a,b,c:([(x*a,y*b,z*c) for x in(-1,1) for y in(-1,1) for z in(-1,1)],[(0,1,3,2),(4,6,7,5),(0,4,5,1),(2,3,7,6),(0,2,6,4),(1,5,7,3)])
v,f=box(.004,.0165,.0022); lump(v,f,bx+nz*.0195,xx,yx,nz,bx)
# adjusters on the chest
for sg in (1,-1):
    R=[h for h in HN if h[4] is not None][0 if sg==1 else 3][0].reshape(-1,8,3); i=30; c=R[i,:4].mean(0); X=nrm(R[i+2,:4].mean(0)-R[i-2,:4].mean(0)); Y=nrm(R[i,3]-R[i,0]); Z=nrm(np.cross(X,Y)); 
    if Z[0]<0: Z=-Z; Y=-Y
    c=c+Z*.0022
    for dx in (-.013,.0,.013):
        v,f=box(.0028,.0305,.0026); lump(v,f,c+X*dx+Z*(.003 if dx else .0045),X,Y,Z,c)
    for dy in (-.029,.029):
        v,f=box(.0155,.0026,.0028); lump(v,f,c+Y*dy+Z*.003,X,Y,Z,c)
# the webbing presses the cloth down
def press(X):
    X=X.copy(); 
    for R,nn,w,fr in RIB:
        c=R.mean(1); t=cKDTree(c); d,i=t.query(X); k=np.where(d<w*.95)[0]; i=i[k]; rel=X[k]-c[i]; sdv=R[i,3]-R[i,0]; sdv/=np.linalg.norm(sdv,axis=1)[:,None]; u=np.abs((rel*sdv).sum(1))/(w/2); h=(rel*nn[i]).sum(1)
        lim=-.0008+.010*np.clip(u-1.02,0,1); m=(u<1.7)&(h>lim)&(h<.04)&(fr[i]<.6); X[k[m]]-=nn[i[m]]*(h[m]-lim[m])[:,None]
    return X
for q in ('lo','hi','far'): t_=out['Suit'][q]; out['Suit'][q]=(press(t_[0]),)+tuple(t_[1:])
V=[];F=[];U=[];Wt=[];o=0
for v,f,u,w,_ in HN: V.append(v);F+=[[a+o for a in x] for x in f];U+=[np.asarray(x) for x in u];Wt.append(w);o+=len(v)
V=np.concatenate(V);Wt=np.concatenate(Wt); out['Harness']=dict(lo=(V,F,U,Wt,V),hi=(V,F,U,V))
def area(V,F): T=tris(F); return len(T)
print({n:(area(o['lo'][0],o['lo'][1]),area(o['hi'][0],o['hi'][1])) for n,o in out.items()},'eye',eye.round(3))
pickle.dump(dict(out=out,eye=eye,hc=hc),open('geo.pkl','wb'))
