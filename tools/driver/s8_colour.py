import numpy as np,sys,pickle
from rig import *
from scipy import ndimage as nd
from PIL import Image,ImageDraw,ImageFont
Z=np.load('/tmp/bake.npz',allow_pickle=True); pos,pst,nh,nl,tg,part,m2=[Z[k] for k in('pos','pst','nh','nl','tg','part','m2')]; ORD=list(Z['ORD']); N=part.shape[0]
rng=np.random.default_rng(4); HC=pickle.load(open('geo.pkl','rb'))['hc']
srgb=lambda h: ((np.array([int(h[i:i+2],16) for i in (1,3,5)])/255.)**2.2)
col=np.zeros((N,N,3),np.float32); hgt=np.zeros((N,N),np.float32); rough=np.full((N,N),.8,np.float32); metal=np.zeros((N,N),np.float32); ao=np.ones((N,N),np.float32)
G3=[nd.gaussian_filter(rng.standard_normal((64,64,64)),1,mode='wrap') for _ in range(3)]; G3=[g/g.std() for g in G3]
def noise(p,scale,k=0):
    q=(np.asarray(p,float)/scale).T%64; return nd.map_coordinates(G3[k],q,order=1,mode='grid-wrap')
S=lambda x,a,b: (lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
def line(d,w): return np.exp(-(d/w)**2)
def stitch(d,along,off,m):
    """thread at distance off from a seam: short raised dashes"""
    ph=(along/.0034)%1; return line(np.abs(d)-off,.00055)*S(np.abs(ph-.5),.44,.34)
M=lambda *n: np.isin(part,[ORD.index(x) for x in n])
def text(t,size=220,bold=True):
    f=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-BoldOblique.ttf' if __import__('os').path.exists('/usr/share/fonts/truetype/dejavu/DejaVuSans-BoldOblique.ttf') else '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',size); im=Image.new('L',(size*len(t),size*2)); d=ImageDraw.Draw(im); d.text((size//3,size//3),t,fill=255,font=f); im=im.crop(im.getbbox()); return np.asarray(im)/255.
def stamp(t,u,v): # u,v 0..1 across the word, v up
    h,w=t.shape; return nd.map_coordinates(t,[(1-v)*h,u*w],order=1,cval=0)
MAIN,BLACK,RED,WHITE,GREY=srgb('#312f2e'),srgb('#191817'),srgb('#a5151d'),srgb('#d4d5d3'),srgb('#8d9196')
# ================= suit
m=M('Suit'); p=pos[m].astype(float); x,y,z=p.T; n=len(p); c=np.tile(MAIN,(n,1)); h=np.zeros(n); r=np.full(n,.86)
def limb_f(a,b,c_,ref):
    """along (m from the joint a), and signed distance round the limb from the line facing ref"""
    A,B_,C_=(rest.h(a),rest.h(b),rest.h(c_)); L1=np.linalg.norm(B_-A); u1,u2=nrm(B_-A),nrm(C_-B_); t1=(p-A)@u1; t2=(p-B_)@u2; near2=S(t1,L1-.05,L1+.05); s=t1*(1-near2)+(L1+t2)*near2
    foot=(A+np.outer(t1,u1))*(1-near2)[:,None]+(B_+np.outer(t2,u2))*near2[:,None]; q=p-foot; u=u1*(1-near2)[:,None]+u2*near2[:,None]; u/=np.linalg.norm(u,axis=1)[:,None]
    rf=ref-u*(u@ref)[:,None]; rf/=np.linalg.norm(rf,axis=1)[:,None]; bt=np.cross(u,rf); ph=np.arctan2((q*bt).sum(1),(q*rf).sum(1)); return s,ph,np.linalg.norm(q,axis=1)
side=np.where(y>0,1,-1); ay=np.abs(y)
isarm=np.zeros(n,bool); s_=np.zeros(n);ph=np.zeros(n);rr=np.zeros(n)
for sd,sg in (('L',1),('R',-1)):
    k=(y*sg>0); a,b,q=limb_f('upperarm01.'+sd,'lowerarm01.'+sd,'wrist.'+sd,np.array([-.25,sg*.55,.85])); s_[k]=a[k]; ph[k]=b[k]*sg; rr[k]=q[k]
armhole=ay-(.196+.045*S(z,1.30,1.44)-.02*S(z,1.44,1.50)); isarm=(armhole>0)&(z>.95+.0*x)
ls=np.zeros(n);lp=np.zeros(n);lr=np.zeros(n)
for sd,sg in (('L',1),('R',-1)):
    k=(y*sg>0); a,b,q=limb_f('upperleg01.'+sd,'lowerleg01.'+sd,'foot.'+sd,np.array([0,sg*1.,0])); ls[k]=a[k];lp[k]=b[k]*sg;lr[k]=q[k]
waist=z-(1.005+.03*x); isleg=(~isarm)&(waist<0)
collar=z-(1.462+.10*x); iscol=(collar>0)&(ay<.14)
tor=(~isarm)&(~isleg)&(~iscol)
def put(mask,colr,a=1.): c[:]=c*(1-(mask*a)[:,None])+colr*(mask*a)[:,None]
AA=.0006
band=lambda d,w: S(w-np.abs(d),-AA,AA)
# yoke: light shoulders and upper arm
yoke_edge=np.where(isarm,.118-s_-.018*np.cos(ph),z-(1.352-.045*S(ay,.0,.2)+.02*(x<.03)))
on=((tor|isarm)&~iscol); put(on*S(yoke_edge,-AA,AA),WHITE); put(on*band(yoke_edge+.0045,.0045),RED)
h+=on*(.0004*S(yoke_edge,0,.001)); 
al=np.where(isarm,ph*rr,y+x); st=np.zeros(n); st+=on*(stitch(yoke_edge,al,.0025,1)+stitch(yoke_edge+.0045,al,.007,1)*(yoke_edge<0)); gv=np.zeros(n); gv+=on*line(yoke_edge,.0007)
# sleeves: red band down the outside with white piping
d=ph*rr; fore=isarm*S(-yoke_edge,.008,.010); put(fore*band(d,.017),RED); put(fore*band(np.abs(d)-.0195,.0022),WHITE); 
for o in (.017,.022): gv+=fore*line(np.abs(d)-o,.0006); st+=fore*stitch(np.abs(d)-o,s_,.0016 if o>.02 else .0,1)
under=isarm*(np.abs(ph)>2.15); d2=(np.pi-np.abs(ph))*rr; put(isarm*S(np.abs(ph)*rr-2.2*rr,-AA,AA),BLACK); gv+=isarm*line((np.abs(ph)-2.2)*rr,.0008); st+=isarm*stitch((np.abs(ph)-2.2)*rr,s_,.0024,1)
gv+=isarm*line(d2,.0008)
rib=lambda t,per: .5+.5*np.cos(2*np.pi*t/per)
E1=np.linalg.norm(rest.h('lowerarm01.L')-rest.h('upperarm01.L')); el=isarm*(np.abs(ph)>2.2)*S(.075-np.abs(s_-E1),0,.004); h+=el*.0011*rib(s_,.0085)
# armhole
nearhole=(~iscol)&(z>1.02); gv+=nearhole*line(armhole,.0009); st+=nearhole*stitch(armhole,z,.0028,1); h+=nearhole*.0005*S(armhole,-.003,0)*S(.008-armhole,0,.002)
# torso: side panels, zip under a flap, waist belt
xs=.045+.02*S(z,1.1,1.35); sidep=tor&(waist>.05); dsd=np.abs(x-xs)-.040; put(sidep*(ay>.09)*S(-dsd,-AA,AA)*S(1.33-z,0,.002),BLACK); gv+=sidep*(ay>.09)*line(dsd,.0008); st+=sidep*(ay>.09)*stitch(dsd,z,.0026,1); h+=sidep*(ay>.09)*(dsd<0)*.0006*rib(z,.0075)
front=(~isarm)&(x>.03)&(ay<.09)&(z>.90)
gv+=front*line(y-.016,.0009)*(waist>-.08); st+=front*(stitch(y-.016,z,.0032,1)+stitch(y+.016,z,.0,1))*(waist>-.08); h+=front*.0009*S(y+.018,0,.002)*S(.016-y,0,.0006)*(waist>-.08)
wb=np.abs(waist-.022)-.021; wm=(~isarm)*S(-wb,-AA,AA); put(wm,BLACK); h+=wm*.0014; gv+=(~isarm)*line(wb-.0004,.0009); st+=(~isarm)*(stitch(wb,y+x,.0034,1)*(wb<0)); tab=wm*(x>.05)*S(.055-np.abs(y-.045),0,.001); put(tab*S(-wb,.004,.005),RED); h+=tab*.0010
# collar
put(iscol*1.,BLACK); put(iscol*band(collar-.004,.0035),RED); gv+=iscol*line(collar,.0009); st+=iscol*(stitch(collar-.010,y+x,.0,1)); tabc=iscol*(x>.03)*S(.032-np.abs(y-.02),0,.001)*S(collar,.012,.013); h+=tabc*.0009; put(tabc,GREY*.35)
# legs: stripe on the outside, stretch panel over the knee, pocket on the thigh
dl=lp*lr; lg=isleg&(waist<-.004); put(lg*band(dl,.021),RED); put(lg*band(np.abs(dl)-.0238,.0024),WHITE)
for o in (.021,.0262): gv+=lg*line(np.abs(dl)-o,.0007); st+=lg*stitch(np.abs(dl)-o,ls,.0018 if o>.025 else 0.,1)
dI=(np.pi-np.abs(lp))*lr; gv+=lg*line(dI,.0009); st+=lg*(stitch(dI,ls,.0024,1)); gv+=lg*(ay<.05)*line(y,.0009)
KN=np.linalg.norm(rest.h('lowerleg01.L')-rest.h('upperleg01.L')); fr=lp*np.sign(1.); kn=lg*(np.abs(np.abs(lp)-np.pi/2)<.85)*(x>rest.h('lowerleg01.L')[0]-.01); kd=np.abs(ls-KN+.035)-.055; put(kn*S(-kd,-AA,AA),BLACK); h+=kn*(kd<0)*.0012*rib(ls,.010); gv+=kn*line(kd,.0009); st+=kn*stitch(kd,dl,.0028,1)
pk_=lg*(x>.0); pd=np.maximum(np.abs(ls-.205)-.060,np.abs(np.abs(lp)-1.02)*lr-.045); gv+=pk_*line(pd,.0008); st+=pk_*stitch(pd,ls+dl,.0026,1)*(pd<0); h+=pk_*(pd<0)*.0006
# words
T1=text('SABRE'); T2=text('PEREGRINE'); a=stamp(T2,(.125-y)/.25,(z-1.272)/.036)*((tor|isarm)&(x<0)); put(a,WHITE if False else srgb('#23262c'))
a=np.zeros(n); 
# cloth
fold=np.zeros(n)
f1,f2,f3=noise(p,.0011),noise(p,.004,1),noise(p,.045,2)
c*=(1+.05*np.clip(f1,-2.5,2.5)+.015*f2+.028*f3)[:,None]; h+=f1*.00006+f2*.00004
c=c*(1-.55*np.clip(gv,0,1)[:,None]); lum=c.mean(1); thread=np.where((lum>.25)[:,None],GREY*.8,GREY*.9); a=np.clip(st,0,1)*.75; c=c*(1-a[:,None])+thread*a[:,None]
h+=-.0007*np.clip(gv,0,1)+.00028*np.clip(st,0,1); col[m]=c; hgt[m]=h; rough[m]=np.clip(r+.08+.03*f2-.10*np.clip(st,0,1),.5,1); ao[m]=1-.45*np.clip(gv,0,1)
# ================= gloves
import pickle as _p; parts=_p.load(open('parts.pkl','rb')); 
for s in 'RL':
    m=M('Glove'+s); p=pos[m].astype(float); n=len(p); F0=hand_rest(s); o=rest.h('finger3-1.'+s); q=(p-o)@F0; F,rw,Nn=q.T; wr=rest.h('wrist.'+s); ax=nrm(wr-rest.h('lowerarm01.'+s)); a_=(p-wr)@ax
    # palm or back: from the chart picture
    P=parts['Glove'+s]; im=Image.new('L',(N*2,N*2),0); dr=ImageDraw.Draw(im)
    for f,cn,u in zip(P['f'],P['chart'],P['uv']): dr.polygon([(a*N*2,(1-b)*N*2) for a,b in u],fill=255 if cn[1]=='p' else 120)
    lab=np.asarray(im.resize((N,N),0)); palm=(lab>200)[m].astype(float)*S(a_,.0285,.0295); mk=lab>0
    db=np.zeros((N,N)); 
    for v in (255,120): db=np.maximum(db,nd.distance_transform_edt(lab==v))
    db=db[m]*.00048
    cuff=a_<-.010; hand=~cuff
    c=np.tile(BLACK*1.15,(n,1)); h=np.zeros(n); r=np.full(n,.74); gv=np.zeros(n); st=np.zeros(n)
    def put(mask,cc,a=1.): c[:]=c*(1-(mask*a)[:,None])+cc*(mask*a)[:,None]
    put(palm*1.,srgb('#454341')); r+=palm*.14
    # back of the hand: red panel with ridges, white fingertips band
    bk=1-palm; pan=np.maximum(np.abs(F+.040)-.028,np.abs(rw-.002)-.030); put(bk*S(-pan,-AA,AA),RED); gv+=bk*line(pan,.0007); st+=bk*stitch(pan,F+rw,.0022,1); ribs=bk*S(-pan,.003,.004); h+=ribs*.0013*rib(F+.25*np.abs(rw),.0105)
    # joints: creases across the fingers, pads on the first bones
    for f in (1,2,3,4,5):
        for k in (2,3):
            b=f'finger{f}-{k}.{s}'; hd=rest.h(b); u=nrm(rest.t(b)-rest.h(f'finger{f}-{k-1}.{s}')); q2=p-hd; al=q2@u; rad=np.linalg.norm(q2-np.outer(al,u),axis=1); w=rad<.0145
            for dd,am in ((-.0042,.6),(0,1.),(.0040,.65)): h-=w*am*.00055*line(al-dd+.0009*noise(p,.006),.0009)*(1.2-.5*palm)
        if f>1:
            b1,b2=rest.h(f'finger{f}-1.{s}'),rest.h(f'finger{f}-2.{s}'); mid=(b1+b2)/2; u=nrm(b2-b1); q2=p-mid; al=q2@u; ro=(q2-np.outer(al,u))@F0[:,1]; e=(al/.0135)**2+(ro/.0062)**2; w=bk*(np.linalg.norm(q2,axis=1)<.026); pd=w*S(1.05-e,0,.25); h+=pd*.0016; put(w*S(1-e,-.05,.08),srgb('#2a2928')); r-=pd*.25
        tp=rest.t(f'finger{f}-3.{s}'); 
    # outside seams along the fingers
    sm=line(db-.0006,.0011)*hand*S(a_,.034,.042); h+=sm*.0011; put(sm,srgb('#8a8782'),.5); st+=S(a_,.034,.042)*stitch(db,F+rw,.0032,1)*.8; pe=S(.002-np.abs(a_-.029),0,.0006)*(lab>200)[m]; h+=pe*.0006; put(pe,srgb('#8a8782'),.45)
    # strap at the wrist
    sb=np.abs(a_-.004)-.0125; put(S(-sb,-AA,AA),BLACK*.8); h+=S(-sb,-.0004,.0004)*.0013; st+=stitch(sb,rw*1.0+Nn,.0022,1)*(sb<0); gv+=line(sb-.0003,.0007); tb=S(-sb,.0,.0008)*bk*S(.017-np.abs(rw+.004),0,.0008); put(tb,RED); h+=tb*.0010
    # gauntlet: rib knit, bound edge
    cf=cuff*S(-.012-a_,0,.002); h+=cf*.0004*rib(a_,.0035); en=a_-a_.min(); bd=cuff*S(.0065-en,-AA,AA); put(bd,RED); h+=bd*.0009; st+=cuff*stitch(en-.0065,rw+Nn,.0016,1)
    g1,g2,g3=noise(p,.0009),noise(p,.0024,1),noise(p,.018,2); h+=(.00009*g1+.00010*g2)*(1-.0*palm); c*=(1+.07*np.clip(g1,-2,2)+.05*g2+.06*g3)[:,None]; wear=palm*S(g3,.4,2.); c*=(1-.22*wear)[:,None]
    c*=(1-.55*np.clip(gv,0,1))[:,None]; a=np.clip(st,0,1)*.8; c=c*(1-a[:,None])+GREY*a[:,None]; h+=-.0006*np.clip(gv,0,1)+.0003*np.clip(st,0,1)
    col[m]=c; hgt[m]=h; rough[m]=np.clip(r+.09+.04*g2,.35,1); ao[m]=1-.4*np.clip(gv,0,1)
# ================= boots, neck
for s,sg in (('R',-1),('L',1)):
    m=M('Boot'+s); p=pos[m].astype(float); x,y,z=p.T; n=len(p); c=np.tile(BLACK*1.2,(n,1)); h=np.zeros(n); r=np.full(n,.78); y0=np.interp(x,[-.05,.2],[.195,.215])*sg
    def put(mask,cc,a=1.): c[:]=c*(1-(mask*a)[:,None])+cc*(mask*a)[:,None]
    sole=S(.0135-z,-AA,AA); put(sole,srgb('#c9c8c4')*.8); h-=line(z-.0135,.0009)*.001; r-=sole*.12; h+=sole*.0006*rib(z,.004)
    tc=S(x,.135,.137)*(1-sole); put(tc,srgb('#3a3d43')); gvv=line(x-.136,.0008)*(1-sole); hl=S(-.012-x,0,.002)*(1-sole)*S(.075-z,0,.002); put(hl,RED); sb=np.abs(z-(.098-.55*(x-.05)))-.013; stp=(x>-.02)*S(-sb,-AA,AA)*(z>.05); put(stp,RED); h+=stp*.0014; gvv+=line(sb,.0008)*(x>-.02)*(z>.05); g1,g2=noise(p,.0012),noise(p,.02,2); c*=(1+.08*np.clip(g1,-2,2)+.06*g2-.5*np.clip(gvv,0,1))[:,None]; h+=g1*.00008-.0006*np.clip(gvv,0,1); col[m]=c;hgt[m]=h;rough[m]=r
m=M('Neck'); p=pos[m].astype(float); an=np.arctan2(p[:,1],p[:,0]-.01)*.06; col[m]=BLACK*(1+.12*noise(p,.0015))[:,None]; hgt[m]=.0004*rib(an,.0045); rough[m]=.92
# ================= helmet (x forward, z up, its own middle)
m=M('H_Shell'); p=pos[m].astype(float); x,y,z=p.T; n=len(p); c=np.tile(WHITE*1.02,(n,1)); ay=np.abs(y)
def put(mask,cc,a=1.): c[:]=c*(1-(mask*a)[:,None])+cc*(mask*a)[:,None]
low=z-(-.052-.35*np.clip(x,-.2,.02)+.10*np.clip(x-.02,0,.2)); put(S(-low,-AA,AA),srgb('#25282e')); put(band(low-.006,.0042),RED)
sw=z-(.030+.62*np.clip(-x-.02,0,.09)+.10*x); w_=.010+.055*np.clip(-x,0,.14); put((x<.02)*band(sw-.012,w_)*S(ay,.03,.032),RED); put((x<.02)*band(np.abs(sw-.012)-w_-.0035,.0016)*S(ay,.03,.032),srgb('#25282e'))
top=(z>.04); put(top*band(ay-.026,.0105),srgb('#25282e')); put(top*band(ay-.0405,.0018),RED)
a=stamp(T1,(np.where(y>0,-(x+.055)/1+0,(x+.115))+0)/.062*np.where(y>0,1,1)+np.where(y>0,.5,0),(z+.090)/.0165)*(ay>.07); put(a,WHITE)
col[m]=c*(1+.01*noise(p,.02))[:,None]; rough[m]=.16+.02*noise(p,.01); hgt[m]=-.0004*line(low-.0,.0006)*0
m=M('H_Visor'); p=pos[m].astype(float); c=np.tile(srgb('#3b3733'),(len(p),1)); ss=S(p[:,2]-.058,-AA,AA); c=c*(1-ss[:,None])+srgb('#25282e')*ss[:,None]; col[m]=c; metal[m]=.9*(1-ss); rough[m]=.07+.10*ss
m=M('H_Lining','H_NeckRoll'); col[m]=BLACK*.7; rough[m]=.95; m=M('H_VentTop','H_VentBack'); col[m]=srgb('#25282e'); rough[m]=.35
m=M('H_Pivot1','H_Pivot-1'); col[m]=srgb('#9a9ca0'); metal[m]=.9; rough[m]=.35
# ================= webbing and metal
m=M('X_Belt'); p=pos[m].astype(float); s_,t=p[:,0]-3,p[:,1]; c=np.tile(srgb('#9c1219'),(len(p),1)); d=np.minimum(t,.05-t); h=.00028*rib(t,.0036)+.00012*rib(s_+t*.8,.0030); c*=(.86+.14*rib(t,.0036))[:,None]; e=S(.0042-d,0,.0006); c*=(1-.35*e)[:,None]; h-=line(d-.0045,.0006)*.0004; dm=np.abs(((s_/.0052)%1)-.5); stp=line(d-.0068,.0006)*(dm<.33); c=c*(1-.7*stp[:,None])+WHITE*.7*stp[:,None]; c*=(1+.05*noise(p,.0015))[:,None]; col[m]=c;hgt[m]=h;rough[m]=.62
m=M('X_Metal'); p=pos[m].astype(float); col[m]=srgb('#8b8d92')*(1+.05*noise(p*[1,.08,1],.0012))[:,None]; metal[m]=1; rough[m]=.36+.05*noise(p,.004)
# ---------------- folds: valleys darker, tops a little worn
fine=np.zeros((N,N),np.float32)
for nme in ('Suit','GloveR','GloveL'):
    m=M(nme); w=nd.gaussian_filter(m.astype(np.float32),14); lowp=np.stack([nd.gaussian_filter(np.where(m,pst[...,k],0),14)/np.maximum(w,1e-3) for k in range(3)],-1); ln=np.stack([nd.gaussian_filter(np.where(m,nh[...,k],0),14) for k in range(3)],-1); ln/=np.maximum(np.linalg.norm(ln,axis=-1,keepdims=True),1e-6); d=((pst-lowp)*ln).sum(-1); d=np.where(m,d,0); edge=nd.gaussian_filter(m.astype(np.float32),6)>.97
    f=np.clip(d/.0022,-1.6,1.2)*edge; ao*=np.where(m,np.clip(1+.30*np.minimum(f,0),.45,1),1); col*=np.where(m,1+.10*f,1)[...,None]
# ---------------- normals
ok=(part>=0)&(m2>=0); nn=nl/np.maximum(np.linalg.norm(nl,axis=-1,keepdims=True),1e-9); T=tg-nn*(tg*nn).sum(-1,keepdims=True); T/=np.maximum(np.linalg.norm(T,axis=-1,keepdims=True),1e-9)
Pv=np.zeros_like(pst); Pv[1:-1]=(pst[:-2]-pst[2:])/2; Pu=np.zeros_like(pst); Pu[:,1:-1]=(pst[:,2:]-pst[:,:-2])/2; inn=nd.binary_erosion(ok,iterations=2)&(nd.maximum_filter(part,3)==nd.minimum_filter(part,3))
Bt=np.cross(nn,T); sgn=np.sign((Bt*Pv).sum(-1)); sgn=np.where(sgn==0,1,sgn)
lab,_=nd.label(ok); med=nd.mean(np.where(inn,sgn,0),lab,np.arange(lab.max()+1)); sgn=np.where(med[lab]>=0,1.,-1.); Bt*=sgn[...,None]
q=nh/np.maximum(np.linalg.norm(nh,axis=-1,keepdims=True),1e-9); tn=np.stack([(q*T).sum(-1),(q*Bt).sum(-1),(q*nn).sum(-1)],-1)
tn[...,:2]*=np.where(M('Suit'),.58,.8)[...,None]; tn[...,2]=np.sqrt(np.maximum(1-(tn[...,:2]**2).sum(-1),.04)); su=np.linalg.norm(Pu,axis=-1); sv=np.linalg.norm(Pv,axis=-1); good=inn&(su<.01)&(sv<.01)&(su>1e-5)&(sv>1e-5); 
for a in (su,sv): 
    mean=nd.mean(np.where(good,a,0),lab,np.arange(lab.max()+1))/np.maximum(nd.mean(good.astype(float),lab,np.arange(lab.max()+1)),1e-6); a[:]=np.where(good,a,mean[lab])
H=np.where(ok,hgt,0); i=nd.distance_transform_edt(~ok,return_indices=True)[1]; H=H[i[0],i[1]]; hu=np.zeros((N,N));hv=np.zeros((N,N)); hu[:,1:-1]=(H[:,2:]-H[:,:-2])/2; hv[1:-1]=(H[:-2]-H[2:])/2
g=np.clip(np.stack([hu/np.maximum(su,1e-5),hv/np.maximum(sv,1e-5)],-1),-1.2,1.2); tn[...,0]-=g[...,0]; tn[...,1]-=g[...,1]; tn[...,2]=np.maximum(tn[...,2],.15); tn/=np.linalg.norm(tn,axis=-1,keepdims=True); tn[~ok]=(0,0,1); tn=np.nan_to_num(tn,nan=0); tn[np.abs(tn).sum(-1)<.1]=(0,0,1)
fill=lambda a: a[i[0],i[1]]
img=lambda a: Image.fromarray((np.clip(a,0,1)*255+.5).astype(np.uint8))
img(fill(np.clip(col,0,1)**(1/2.2))).save('driver_col.png'); img(fill(tn)*.5+.5).save('driver_nor.png'); img(np.stack([fill(np.clip(ao,0,1)),fill(rough),fill(metal)],-1)).save('driver_orm.png')
print('normal z',np.percentile(tn[ok][:,2],[1,10,50]).round(2),'colour',col[ok].mean(0).round(3))

# for the game (texarray.js packs them): colour + shine, and the relief's x and y + metal + shade
al=.25+.75*fill(rough); A=np.dstack([fill(np.clip(col,0,1)**(1/2.2)),al]); R_=np.dstack([fill(tn)[...,:2]*.5+.5,fill(metal),fill(np.clip(ao,0,1))])
Image.fromarray((np.clip(A,0,1)*255+.5).astype(np.uint8),'RGBA').save('driver_albedo.webp',quality=90,alpha_quality=92,method=6,exact=True)
Image.fromarray((np.clip(R_,0,1)*255+.5).astype(np.uint8),'RGBA').save('driver_normal.webp',quality=94,alpha_quality=85,method=6,exact=True)
import os; print('pictures MB',os.path.getsize('driver_albedo.webp')/1e6,os.path.getsize('driver_normal.webp')/1e6)
