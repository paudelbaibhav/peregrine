"""th.py job s0 s1: how high the trees and shrubs of the strip reach, from the pictures: the plane along the strip's middle, seen 10 to 34 m ahead, so nothing close to the lens. photo and game alike, metres over the road"""
import sys; job,a,b=sys.argv[1],int(sys.argv[2]),int(sys.argv[3]); sys.argv=['x']; import elev; from elev import *
from ruler import half
def paint2(im,f,cx,cy,roll,sc,latc,cam,s,z,off):      # leaf or not at (s,z) on the plane off metres left of the lap line
    H,W=im.shape[:2]; B=axes(cx,cy,f,roll); q=L[sc%n]; p=L[(sc+12)%n]; hd=math.atan2(p[1]-q[1],p[0]-q[0]); bx,by=q[0]-math.sin(q[2])*latc,q[1]+math.cos(q[2])*latc
    X=np.array([spot(int(t),off) for t in s]); u=(X[:,0]-bx)*math.cos(hd)+(X[:,1]-by)*math.sin(hd); w=(X[:,0]-bx)*math.sin(hd)-(X[:,1]-by)*math.cos(hd); S_,Z=np.meshgrid(np.arange(len(s)),z-cam); R=np.stack([w[S_],Z,u[S_]],-1)@B.T; return cv2.remap(im,(R[...,0]/R[...,2]*f*W+W/2).astype(np.float32),(R[...,1]/R[...,2]*f*W+H/2).astype(np.float32),cv2.INTER_AREA)
z=np.arange(8,.2,-.1); res={'photo':[],'game':[]}
al=[k for k in json.load(open('sel.json')) if a<=P[k]['s']<b]
for k in al:
    sc=P[k]['s']; f,cx,cy=S[P[k]['seq'][:4]]; g,wd=half(sc); s=np.arange(sc+12,sc+34)
    for nm,fn,fo,ro,cam,la in (('photo',f'/home/user/ph/x/road-photos/{k}.jpg',FP,GR,.87,-2.6),('game',f'/home/user/pc/{job}/high-s{sc}.webp',FG,0,1.45,-2.6)):
        if not os.path.exists(fn): continue
        o=paint2(cv2.imread(fn),fo,cx,cy,ro,sc,la,cam,s,z,wd/2+1.6).astype(float); B_,G_,R_=o[...,0],o[...,1],o[...,2]; leaf=(G_>R_*1.04)&(G_>B_*1.06)&(o.sum(-1)>30)
        top=[z[np.flatnonzero(c)[0]] if c.sum()>3 else 0 for c in (leaf&(np.cumsum(leaf[::-1],0)[::-1]>2)).T]; res[nm]+=top
for nm,v in res.items(): print(nm,len(v),'reach p25 50 75 90',np.percentile(v,[25,50,75,90]).round(1) if v else '')
