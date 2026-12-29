import numpy as np, json, math, sys
sys.path.insert(0,'/home/user/chk')
from pair import P,L,S,n
from PIL import Image
G=json.load(open('/home/user/chk/game.json')); RX=[np.array([R['x'],R['y'],R['g'],R['w']]) for R in G['R'][:2]]
def half(s):
    x,y,_=L[s%n]; b=(1e9,)
    for R in RX:
        d=np.hypot(R[0]-x,R[1]-y); k=d.argmin()
        if d[k]<b[0]: b=(d[k],R[2][k],R[3][k])
    return b[1],b[2]
U=np.arange(4.5,34,.1); V=np.arange(-14,14,.05)     # metres ahead, metres to the right
def load(k): return np.asarray(Image.open(f'/home/user/ph/x/road-photos/{k}.jpg').convert('RGB')).astype(np.float32)/255
FOC=.87
ROLL={q:math.radians(-7.5) for q in("W0By","tAhX","rQN9")}
def bev(k,cx,cy,im=None,h=.87,V=V,U=U,roll=None):
    """the ground as seen from above; cx, cy: where the road's far end lies in the picture (shares)"""
    im=load(k) if im is None else im; H,W=im.shape[:2]; f=FOC*W; pit=math.atan((cy-.5)*H/f); yaw=math.atan((cx-.5)*W/f*math.cos(pit))
    # axes of the camera in road coordinates (forward u, right v, up z)
    u,v=np.meshgrid(U,V,indexing='ij'); z=-h
    # road frame -> camera: road's forward appears at (cx,cy)
    d=np.array([(cx-.5)*W/f,(cy-.5)*H/f,1.]); d/=np.linalg.norm(d)      # forward in camera (x right, y down, z ahead)
    up=np.array([0,-1.,0]); up=up-d*(up@d); up/=np.linalg.norm(up); r=np.cross(up,d)*1.0; r=np.cross(d,up); r=-r if r[0]<0 else r
    q=ROLL.get(P[k]['seq'][:4],0) if roll is None else roll; r,up=r*math.cos(q)-up*math.sin(q),up*math.cos(q)+r*math.sin(q)
    c=u[...,None]*d+v[...,None]*r+z*up; X=c[...,0]/c[...,2]*f+W/2; Y=c[...,1]/c[...,2]*f+H/2
    xi=np.clip(X,0,W-1.01); yi=np.clip(Y,0,H-1.01); i=xi.astype(int); j=yi.astype(int); a=(xi-i)[...,None]; b=(yi-j)[...,None]
    o=(im[j,i]*(1-a)+im[j,i+1]*a)*(1-b)+(im[j+1,i]*(1-a)+im[j+1,i+1]*a)*b; o[(X<0)|(X>W-1)|(Y<0)|(Y>H-1)]=np.nan
    return o
if __name__=='__main__':
    ks=sys.argv[2:]; W=[]
    for k in ks:
        f,cx,cy=S[P[k]['seq'][:4]]; o=bev(k,cx,cy); W.append(np.nan_to_num(o[::-1])); W.append(np.ones((o.shape[0],8,3)))
    a=np.concatenate(W,1); im=Image.fromarray((np.clip(a,0,1)*255).astype(np.uint8)); im.save(sys.argv[1],quality=88); print(im.size)
