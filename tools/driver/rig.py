import numpy as np, pickle, json
from scipy.optimize import least_squares
from scipy.spatial.transform import Rotation as Rot
C=json.load(open('/tmp/driver/work/cabin.json'))
B=pickle.load(open('/tmp/driver/work/body.pkl','rb'))
names=B['names']; I={n:i for i,n in enumerate(names)}; par=B['par']
kids=[[] for _ in names]
for i,p in enumerate(par):
    if p>=0: kids[p].append(i)
def sub(i):
    o=[i]
    for k in kids[i]: o+=sub(k)
    return o
SUB=[sub(i) for i in range(len(names))]
nrm=lambda v:np.asarray(v,float)/np.linalg.norm(v)
def axr(ax,deg): return Rot.from_rotvec(nrm(ax)*np.radians(deg)).as_matrix()
def frame(u,n):
    u=nrm(u); n=nrm(np.asarray(n)-u*np.dot(n,u)); return np.stack([u,n,np.cross(u,n)],1)
def slerp(R,t): return Rot.from_rotvec(Rot.from_matrix(R).as_rotvec()*t).as_matrix()
class Pose:
    def __init__(s,G=None):
        s.G=np.tile(np.eye(4),(len(names),1,1)) if G is None else G.copy()
    def copy(s): return Pose(s.G)
    def h(s,n): i=I[n]; return s.G[i,:3,:3]@B['head'][i]+s.G[i,:3,3]
    def t(s,n): i=I[n]; return s.G[i,:3,:3]@B['tail'][i]+s.G[i,:3,3]
    def R(s,n): return s.G[I[n],:3,:3]
    def rot(s,n,R,pivot=None,only=None):
        p=s.h(n) if pivot is None else np.asarray(pivot); T=np.eye(4); T[:3,:3]=R; T[:3,3]=p-R@p
        ii=SUB[I[n]]; s.G[ii]=T@s.G[ii]
    def move(s,d):
        s.G[:,:3,3]+=np.asarray(d)
    def skin(s,v,W):
        vh=np.c_[v,np.ones(len(v))]; out=np.zeros((len(v),3))
        used=np.where(W.max(0)>0)[0]
        for j in used:
            k=W[:,j]>0; out[k]+=W[k,j,None]*(vh[k]@s.G[j,:3].T)
        return out
rest=Pose()
def limb(p,a,b,c,target,pole,nrest_flip=1):
    """put joint c at target: a,b,c = names of the bones whose heads are shoulder, elbow, wrist"""
    S=p.h(a); L1=np.linalg.norm(rest.h(b)-rest.h(a)); L2=np.linalg.norm(rest.h(c)-rest.h(b))
    d=np.asarray(target)-S; D=min(np.linalg.norm(d),(L1+L2)*0.999); u=nrm(d)
    ca=(L1*L1+D*D-L2*L2)/(2*L1*D); x=L1*ca; y=L1*np.sqrt(max(0,1-ca*ca))
    q=nrm(np.asarray(pole)-u*np.dot(pole,u)); E=S+u*x+q*y; Wt=S+u*D
    u0=rest.h(b)-rest.h(a); l0=rest.h(c)-rest.h(b); n0=np.cross(u0,l0); n1=np.cross(E-S,Wt-E)
    Ru=frame(E-S,n1)@frame(u0,n0).T; Rl=frame(Wt-E,n1)@frame(l0,n0).T
    p.rot(a,Ru@p.R(a).T); p.rot(b,Rl@p.R(b).T)
    return np.linalg.norm(np.asarray(target)-S)/(L1+L2)
WC=np.array(C['wheel']['centre']); WA=nrm(C['wheel']['axis']); WR=C['wheel']['R']; WT=C['wheel']['tube']
def smin_(a,b,k): h=np.clip(.5+.5*(b-a)/k,0,1); return b*(1-h)+a*h-k*h*(1-h)
def smax_(a,b,k): return -smin_(-a,-b,k)
W_R=nrm(np.cross(np.array([0,0,1.]),WA)); W_R=W_R if W_R[1]<0 else -W_R; W_U=nrm(np.cross(WA,W_R)); W_U=W_U if W_U[2]>0 else -W_U
def dtorus(p):
    """distance to the Sabre's steering wheel (tools/car_sabre2/inside.py wheel_F: oval rim with thumb swells, flat at the bottom, two spokes)"""
    q=np.atleast_2d(p)-WC; x,y,z=q@W_R,q@W_U,q@WA; a=np.abs(x); th=np.degrees(np.arctan2(y,a)); d=smax_(np.hypot(x,y)-WR,-y-C['wheel']['flat'],.055); g=np.exp(-((th-22)/13)**2); w=C['wheel']['tube_across']+.0016*g; h=WT+.0020*g
    k=np.sqrt((d/w)**2+(z/h)**2+1e-9); f=np.hypot(d,z)*(1-1/k)
    arm=smax_(np.maximum(np.abs(y+.004-.02*(a-.06)*1.5)-(.030-.10*np.maximum(a-.07,0)),.04-a),smax_(np.abs(z+.012+.05*(a-.06))-.0085,a-.172,.01),.009)
    return smin_(f,arm,.010)
HB0=np.array(C['handbrake']['pivot']); HB1=np.array(C['handbrake']['tip']); HBD=nrm(HB1-HB0); HBA,HBB=HB0+np.array([.055,0,.020]),HB1-np.array([.012,0,.003])
def dbrake(p):
    q=np.atleast_2d(p)-HBA; e=HBB-HBA; t=np.clip(q@e/(e@e),0,1); return np.linalg.norm(q-np.outer(t,e),axis=1)-C['handbrake']['r']
def hand_rest(s):
    F=nrm(rest.h('finger3-1.'+s)-rest.h('wrist.'+s)); row=rest.h('finger2-1.'+s)-rest.h('finger5-1.'+s)
    row=nrm(row-F*np.dot(row,F)); N=np.cross(row,F) if s=='R' else np.cross(F,row); return np.stack([F,row,N],1)
def set_arm(p,s,Fh,anchor_local,anchor_world,pole,twist=0.55):
    """hand frame Fh (cols F,row,N); the point anchor_local (hand frame, from finger3-1 head) goes to anchor_world"""
    Rh=Fh@hand_rest(s).T; k=rest.h('finger3-1.'+s)-rest.h('wrist.'+s)
    wrist=np.asarray(anchor_world)-Fh@np.asarray(anchor_local)-Rh@k
    e=limb(p,'upperarm01.'+s,'lowerarm01.'+s,'wrist.'+s,wrist,pole)
    # forearm twist
    ax=nrm(p.h('wrist.'+s)-p.h('lowerarm01.'+s)); Rrel=Rh@p.R('wrist.'+s).T; rv=Rot.from_matrix(Rrel).as_quat(); tw=2*np.arctan2(np.dot(rv[:3],ax),rv[3]); tw=(tw+np.pi)%(2*np.pi)-np.pi
    p.rot('lowerarm01.'+s,axr(ax,np.degrees(tw)*0.25)); p.rot('lowerarm02.'+s,axr(ax,np.degrees(tw)*twist))
    p.rot('wrist.'+s,Rh@p.R('wrist.'+s).T)
    return e,np.degrees(tw)
FR={1:.0112,2:.0098,3:.0100,4:.0094,5:.0082}; GL=.0016
def fingers(p,s,dist,Fh,thumb_goal,thumb_dir=None,base=(45,55,35),wt=1.0,fan=(0,0,0,0),tips=True):
    F,row,N=Fh.T; ax=nrm(np.cross(F,N)); out={}
    for f in (2,3,4,5):
        def cost(a,ret=False):
            q=p.copy(); n=f'finger{f}-'
            q.rot(n+'1.'+s,axr(ax,a[0])@axr(N,a[3])); a2=q.R(n+'1.'+s)@p.R(n+'1.'+s).T@ax; q.rot(n+'2.'+s,axr(a2,a[1])); q.rot(n+'3.'+s,axr(a2,a[2]))
            if ret: return q
            P=[(q.h(n+'1.'+s)+q.h(n+'2.'+s))/2,(q.h(n+'2.'+s)+q.h(n+'3.'+s))/2,(q.h(n+'3.'+s)*.5+q.t(n+'3.'+s)*.5),q.t(n+'3.'+s)]
            r=FR[f]+GL; d=dist(np.array(P))-r*np.array([1.05,1,1,.85]); d=np.where(d<0,d*3,d)
            return np.r_[d*np.array([.6,1,1,.8])*1000,(np.array(a[:3])-base)*.045,(a[3]-fan[f-2])*.3]
        best=min((least_squares(cost,[*x,0],bounds=([-10,0,0,-12],[95,112,75,12])) for x in (base,(70,80,40),(30,90,50))),key=lambda r:r.cost); out[f]=best.x.round(0); p.G=cost(best.x,True).G
    def tc(a,ret=False):
        q=p.copy(); R1=Rot.from_rotvec(np.radians(a[:3])).as_matrix(); q.rot('finger1-1.'+s,Fh@R1@Fh.T)
        d1=nrm(q.t('finger1-3.'+s)-q.h('finger1-2.'+s)); ax1=nrm(np.cross(nrm(q.h('finger1-2.'+s)-q.h('finger1-1.'+s)),d1)+1e-6)
        q.rot('finger1-2.'+s,axr(ax1,a[3])); q.rot('finger1-3.'+s,axr(ax1,a[4]))
        if ret: return q
        P=np.array([(q.h('finger1-2.'+s)+q.h('finger1-3.'+s))/2,(q.h('finger1-3.'+s)+q.t('finger1-3.'+s))/2,q.t('finger1-3.'+s)]); r=FR[1]+GL
        d=dist(P)-r*np.array([1.1,1,.85]); d=np.where(d<0,d*3,d)
        return np.r_[d*np.array([.5,1,1])*1000,(q.t('finger1-3.'+s)-thumb_goal)*350,np.array(a)*[.04,.04,.06,.03,.03]]
    r=least_squares(tc,[0,0,0,10,10],bounds=([-60,-60,-40,-25,-20],[60,60,40,60,70])); out[1]=r.x.round(0); p.G=tc(r.x,True).G
    return out
def rim(angle_deg,steer=0):
    """point on the rim: 0 = 3 o'clock (driver's right), 90 = top. returns point, tangent (counter-clockwise from the driver), outward radial"""
    up=nrm(np.array([0,0,1])-WA*WA[2]); right=nrm(np.cross(up,WA)); 
    if right[1]>0: right=-right
    t=np.radians(angle_deg); o=np.cos(t)*right+np.sin(t)*up; T=-np.sin(t)*right+np.cos(t)*up
    return WC+o*WR,T,o
def wheel_hand(p,s,angle,pole=None,yaw=14,pitch=8):
    P,T,o=rim(angle); row=T if s=='R' else -T
    N=-o; F=-WA
    # small natural angles: fingers point a little inward, hand rotated about the rim
    F=axr(row,(yaw if s=='R' else -yaw))@F; N=axr(row,(yaw if s=='R' else -yaw))@N
    F=axr(N,(-pitch if s=='R' else pitch))@F; row=axr(N,(-pitch if s=='R' else pitch))@row
    Fh=np.stack([nrm(F),nrm(row),nrm(N)],1)
    loc=np.array([-.004,.0,WT+GL+.0145])     # from the middle knuckle, the rim's centre lies under the palm side
    out=set_arm(p,s,Fh,loc,P,pole if pole is not None else np.array([-.25,(-1 if s=='R' else 1)*.62,-.75]))
    tg=P+row*.050+WA*(WT+.010)*.75-o*(WT+.010)*.66
    fl=fingers(p,s,dtorus,Fh,tg)
    return out,fl
def dknob(p,K=np.array(C['knob']['centre']),r=C['knob']['r']): return np.linalg.norm(np.atleast_2d(p)-K,axis=1)-r
def knob_hand(p,s='R',K=None,pole=None):
    K=np.array(C['knob']['centre']) if K is None else np.asarray(K); r=C['knob']['r']
    F=nrm([.86,.12,-.50]); N=nrm(np.array([.10,.30,-.95])); N=nrm(N-F*np.dot(N,F)); row=np.cross(F,N); 
    if s!='R': row=-row
    Fh=np.stack([F,row,N],1)
    out=set_arm(p,s,Fh,np.array([.004,0.004,r+GL+.0135]),K,pole if pole is not None else np.array([-.45,-.55,-.65]))
    fl=fingers(p,s,lambda q:dknob(q,K),Fh,K+row*(r+.006)*.8+F*.010+N*.012,base=(28,42,25))
    return out,fl
def seat(p):
    """sit: hips, back, neck, legs"""
    H=np.array(C['hip']); hip0=(rest.h('upperleg01.L')+rest.h('upperleg01.R'))/2
    p.move(H-hip0); Y=np.array([0,1.,0]); back=-C['torso_back_deg']
    p.rot('root',axr(Y,back),pivot=H)
    for n,a in (('spine05',-3),('spine04',3),('spine03',6),('spine02',6),('spine01',4)): p.rot(n,axr(Y,a))
    for n,a in (('neck01',2),('neck02',2),('neck03',1),('head',-2)): p.rot(n,axr(Y,a))
    for s,y in (('L',1),('R',-1)):
        c='clavicle.'+s; p.rot(c,axr([0,0,1],-9*y)@axr([1,0,0],-3*y))
    for s,(px,py,pz),heelz in (('L',C['pedals']['footrest'],.0),('R',C['pedals']['throttle'],.0)):
        ball=np.array([px-.012,py,pz+.012]) if s=='R' else np.array([px-.015,py,pz+.0])
        # foot: heel on the floor, ball on the pedal
        f0=rest.h('toe2-1.'+s)-rest.h('foot.'+s); L=np.linalg.norm(f0); sole=.030
        ang=52 if s=='R' else 50
        fd=np.array([np.cos(np.radians(ang)),0,np.sin(np.radians(ang))])
        up=np.array([-fd[2],0,fd[0]])
        # ball centre sits (sole+foot half height) from the pedal face, along the sole normal
        bc=ball+up*(sole+.022)
        # rest foot frame (floor flat): foot.. toe2-1
        Rf=axr(Y,-ang); out=nrm([0,1,0]); Rz=axr([0,0,1],(6 if s=='L' else -10)); Rf=Rf@Rz
        ank=bc-Rf@f0
        e=limb(p,'upperleg01.'+s,'lowerleg01.'+s,'foot.'+s,ank,np.array([.35,(.22 if s=='L' else -.30),1.0]))
        p.rot('foot.'+s,Rf@p.R('foot.'+s).T)
        print('leg',s,'reach',round(e,3),'ankle',ank.round(3),'knee',p.h('lowerleg01.'+s).round(3))
