from rig import *
import rig
body=np.array(sorted(set(B['groups']['body'])))
HB={}
for s in 'LR':
    hb=[I['wrist.'+s]]+[j for j in SUB[I['wrist.'+s]] if j!=I['wrist.'+s]]
    dom=B['W'][body].argmax(1); vs=body[np.isin(dom,hb)]; Wh=B['W'][vs][:,hb].astype(float); Wh/=Wh.sum(1,keepdims=True)
    HB[s]=(np.array(hb),vs,Wh,B['co'][vs],np.array([names[hb[k]] for k in Wh.argmax(1)]))
def R3(a): return Rot.from_rotvec(np.radians(a)).as_matrix()
class Hand:
    """the hand alone, in its own rest frame: columns F (fingers), row (little finger -> index), N (out of the palm), origin = middle knuckle"""
    def __init__(h,s):
        h.s=s; h.hb,h.vs,h.Wh,h.co,h.dn=HB[s]; h.F0=hand_rest(s); h.o=rest.h('finger3-1.'+s); h.L=(h.co-h.o)@h.F0
        h.hd={names[j]:(B['head'][j]-h.o)@h.F0 for j in h.hb}; h.tl={names[j]:(B['tail'][j]-h.o)@h.F0 for j in h.hb}
        sg=1 if s=='R' else -1; h.ax=np.array([0,1.,0])*sg   # curl axis F x N
        h.sg=sg
        # which skin points face the palm, bone by bone
        h.seg={}
        for f in (1,2,3,4,5):
            for k in (1,2,3): 
                n=f'finger{f}-{k}.{s}'; h.seg[n]=np.where(h.dn==n)[0]
        h.palm=np.where(np.char.startswith(h.dn,'metacarpal')|(h.dn=='wrist.'+s))[0]
    def mats(h,a):
        """a: 0-3 fingers x (mcp,pip,dip,fan), then thumb (3 rot, 2 flex) -> matrices per bone in the hand frame"""
        s=h.s; M={names[j]:np.eye(4) for j in h.hb}
        def turn(n,R,piv):
            T=np.eye(4); T[:3,:3]=R; T[:3,3]=piv-R@piv
            for j in SUB[I[n]]: M[names[j]]=T@M[names[j]]
        at=lambda n:M[n][:3,:3]@h.hd[n]+M[n][:3,3]
        for i,f in enumerate((2,3,4,5)):
            m,p,d,fan=a[4*i:4*i+4]; n=[f'finger{f}-{k}.{s}' for k in (1,2,3)]
            u=nrm(h.hd[n[1]]-h.hd[n[0]]); ax=nrm(np.cross(u,[0,0,1.]))    # curl axis square to this finger
            R=axr([0,0,1],fan)@axr(ax,m); turn(n[0],R,at(n[0])); a2=R@ax; turn(n[1],axr(a2,p),at(n[1])); turn(n[2],axr(a2,d),at(n[2]))
        t=a[16:21]; n=[f'finger1-{k}.{s}' for k in (1,2,3)]
        u=nrm(h.hd[n[2]]-h.hd[n[1]]); tn=nrm(np.cross(u,nrm(np.array([.3,.75,.6])*[1,1,1])))   # thumb curl axis
        ax=nrm(np.cross(u,np.cross(np.array([0.2,.0,1.]),u)))  
        ax=nrm(np.cross(u,np.array([.1,-.55,.8])))
        R=R3(np.array(t[:3])*[h.sg,1,h.sg]); turn(n[0],R,at(n[0])); a2=R@ax; turn(n[1],axr(a2,t[3]),at(n[1])); turn(n[2],axr(a2,t[4]),at(n[2]))
        return M
    def skin(h,M):
        A=np.stack([M[names[j]] for j in h.hb]); v=np.c_[h.L,np.ones(len(h.L))]
        return np.einsum('vj,jab,vb->va',h.Wh,A[:,:3],v,optimize=True)
    def grip(h,dist,Fh,anchor_local,P,thumb_goal,base,gap=.0016,wr=.12,wt=60,thumb_w=120,use=(2,3,4,5),natural=None,wthumb=1.0,verbose=False):
        """moves and curls the hand until the glove lies on the object. dist = distance of world points to its surface"""
        nat=np.array((list(base)+[0])*4+[0,0,0,12,20],float) if natural is None else np.array(natural,float)
        def place(x):
            R=Fh@R3(x[:3]); return R,P-Fh@np.asarray(anchor_local)+Fh@x[3:6]
        def cost(x,full=False):
            R,o=place(x); M=h.mats(x[6:]); V=h.skin(M)@R.T+o; d=dist(V)-gap; c=[]
            for f in (2,3,4,5):
                for k in (1,2,3):
                    dd=np.sort(d[h.seg[f'finger{f}-{k}.{h.s}']])[:4].mean(); w=(.7,1.,1.)[k-1]*(1 if f in use else 0); c.append(max(dd,0)*400*w)
            for k,w in ((2,.6),(3,1.)): c.append(max(np.sort(d[h.seg[f'finger1-{k}.{h.s}']])[:4].mean(),0)*400*w*wthumb)
            c.append(max(np.sort(d[h.palm])[:12].mean(),0)*500)
            pen=np.minimum(d,0); c+= [np.sqrt((pen[h.dn==n]**2).sum())*700 for n in h.seg]+[np.sqrt((pen[h.palm]**2).sum())*500]
            tip=M[f'finger1-3.{h.s}']@np.r_[h.tl[f'finger1-3.{h.s}'],1]; c+=list((R@tip[:3]+o-thumb_goal)*thumb_w)
            a=np.array(x[6:]); c+=list((a-nat)*np.array([.035,.035,.045,.16]*4+[.05,.05,.05,.03,.03]))
            for q in range(3): c+=list((a[4*q+4:4*q+7]-a[4*q:4*q+3])*.05)
            c+=list(x[:3]*wr)+list(x[3:6]*wt)
            if full: return R,o,M,d
            return np.array(c)
        x0=np.r_[np.zeros(6),nat]; lo=np.r_[[-25]*3,[-.02]*3,[-8,0,0,-10]*4,[-55,-55,-50,-20,-15]]; hi=np.r_[[25]*3,[.02]*3,[92,108,72,10]*4,[55,55,50,55,75]]
        r=least_squares(cost,np.clip(x0,lo+1e-6,hi-1e-6),bounds=(lo,hi),diff_step=1e-3,max_nfev=60,x_scale=np.r_[[5]*3,[.004]*3,[10]*21])
        R,o,M,d=cost(r.x,True)
        if verbose: print(h.s,'cost',round(r.cost,2),'hand',r.x[:3].round(1),(r.x[3:6]*1000).round(1),'fingers',r.x[6:].round(0).reshape(-1)[:16].reshape(4,4).tolist(),'thumb',r.x[22:].round(0),'deepest mm',(d.min()*1000).round(1),'gaps mm',{n[6:9]:round(float(np.sort(d[v])[:4].mean()*1000),1) for n,v in h.seg.items()})
        return R,o,M,r.x
def apply_hand(p,s,R,o,M,pole,twist=0.55,clav=None):
    """arm to the wrist, then the finger bones exactly as solved"""
    F0=hand_rest(s); k=rest.h('finger3-1.'+s)-rest.h('wrist.'+s); Rh=R@F0.T
    wrist=o-Rh@k
    e=limb(p,'upperarm01.'+s,'lowerarm01.'+s,'wrist.'+s,wrist,pole)
    ax=nrm(p.h('wrist.'+s)-p.h('lowerarm01.'+s)); q=Rot.from_matrix(Rh@p.R('wrist.'+s).T).as_quat(); tw=2*np.arctan2(np.dot(q[:3],ax),q[3]); tw=(tw+np.pi)%(2*np.pi)-np.pi
    p.rot('lowerarm01.'+s,axr(ax,np.degrees(tw)*.25)); p.rot('lowerarm02.'+s,axr(ax,np.degrees(tw)*twist))
    fa=nrm(p.h('wrist.'+s)-p.h('lowerarm01.'+s)); bend=np.degrees(np.arccos(np.clip(np.dot(fa,R[:,0]),-1,1)))
    A=np.eye(4); A[:3,:3]=R; A[:3,3]=o; Bm=np.eye(4); Bm[:3,:3]=F0; Bm[:3,3]=rest.h('finger3-1.'+s); Bi=np.linalg.inv(Bm)
    for j in SUB[I['wrist.'+s]]: p.G[j]=A@M[names[j]]@Bi
    return dict(reach=round(float(e),3),twist=round(float(np.degrees(tw))),wrist_bend=round(float(bend)),elbow=p.h('lowerarm01.'+s).round(3).tolist())
H={'R':Hand('R'),'L':Hand('L')}
def wheel_grip(p,s,angle,steer=0,yaw=18,pitch=8,pole=None,verbose=True):
    P,T,o=rim(angle); sg=1 if s=='R' else -1; row=T*sg; N=-o; F=-WA
    F=axr(row,yaw*sg)@F; N=axr(row,yaw*sg)@N; Fh=np.stack([nrm(F),nrm(row),nrm(N)],1); Fh=Fh@R3([0,0,pitch*sg])
    tg=P+row*.050+WA*(WT+.011)*.8-o*(WT+.011)*.6
    R,oo,M,x=H[s].grip(dtorus,Fh,np.array([-.024,0,WT+.022]),P,tg,(68,80,45),verbose=verbose)
    return apply_hand(p,s,R,oo,M,np.array([-.30,-.55*sg,-.78]) if pole is None else pole),(R,oo,M,x)
def knob_grip(p,s='R',K=None,verbose=True):
    K=np.array(C['knob']['centre']) if K is None else np.asarray(K); r=C['knob']['r']; sg=1 if s=='R' else -1
    F=nrm([.90,.10*sg,-.42]); N=np.array([.30,.35*sg,-.88]); N=nrm(N-F*np.dot(N,F)); row=np.cross(N,F)*(-1 if s=='R' else 1); row=np.cross(F,N)*(1 if s=='R' else -1)
    Fh=np.stack([F,row,N],1); 
    if np.linalg.det(Fh)*np.linalg.det(hand_rest(s))<0: row=-row; Fh=np.stack([F,row,N],1)
    tg=K+row*(r+.009)*.75-F*.012+N*.012
    R,oo,M,x=H[s].grip(lambda q:dknob(q,K,r),Fh,np.array([-.022,0,r+.018]),K,tg,(26,48,30),verbose=verbose)
    return apply_hand(p,s,R,oo,M,np.array([-.45,-.55*sg,-.65])),(R,oo,M,x)
def brake_grip(p,s='R',ang=28,roll=-15,at=.75,yaw=0,base=(52,72,42),verbose=True):
    """over the handbrake from the driver's side: the lever lies slantwise through the hand, thumb at its end"""
    P=HBA+(HBB-HBA)*at; side=nrm(np.cross(HBD,[0,0,1.])); dn=nrm(np.cross(side,HBD)); dn=dn if dn[2]<0 else -dn
    if side[1]>0: side=-side                                # to the passenger's side
    N=nrm(dn*np.cos(np.radians(roll))+side*np.sin(np.radians(roll))); across=nrm(np.cross(N,HBD)); across=across if across@side>0 else -across
    F=np.cos(np.radians(ang))*HBD+np.sin(np.radians(ang))*across; row=np.cross(N,F); Fh=np.stack([F,row,N],1)
    if np.linalg.det(Fh)*np.linalg.det(hand_rest(s))<0: row=-row; Fh=np.stack([F,row,N],1)
    r=C['handbrake']['r']; tg=P+row*.045+N*r*.2-across*(r+.010)
    R,oo,M,x=H[s].grip(dbrake,Fh,np.array([-.022,0,r+.018]),P,tg,base,verbose=verbose)
    return apply_hand(p,s,R,oo,M,np.array([-.45,-.55,-.65])),(R,oo,M,x)
S1=np.diag([1,-1,1,1.]); S1[1,3]=2*0.37; S0=np.diag([1,-1,1,1.])
def mirror(p,src='R',top='clavicle.'):
    """the other arm = this arm seen in a mirror through the middle of the seat"""
    d='L' if src=='R' else 'R'
    for j in SUB[I[top+src]]: p.G[I[names[j][:-1]+d]]=S1@p.G[j]@S0
HOME=10   # degrees above three o'clock
if __name__=='__main__':
    p=Pose(); seat(p); print('eye',((p.h('eye.L')+p.h('eye.R'))/2).round(3),'headtop',p.t('head').round(3),'shoulder',p.h('upperarm01.R').round(3))
    drive=p.copy(); sol={}
    i,sol['wheel']=wheel_grip(drive,'R',HOME); print(i); mirror(drive)
    shift=drive.copy()
    for i in SUB[I['clavicle.R']]: shift.G[i]=p.G[i]
    i,sol['knob']=knob_grip(shift,'R'); print('knob',i)
    pull=drive.copy()
    for i in SUB[I['clavicle.R']]: pull.G[i]=p.G[i]
    i,sol['brake']=brake_grip(pull,'R'); print('brake',i)
    pickle.dump(dict(pull=pull.G,home=HOME,drive=drive.G,shift=shift.G,base=p.G,sol=sol),open('pose.pkl','wb'))
