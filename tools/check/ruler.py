"""ruler.py out ids...: photos with two rulers laid on the ground: right (cyan) along the middle strip's centre, left (yellow) 1 m behind the kerb; numbers are lap metres"""
import sys,json,math,bisect
sys.path.insert(0,'/home/user/chk')
from pair import *
G=json.load(open('/home/user/chk/game.json')); import numpy as np
RX=[np.array([R['x'],R['y'],R['g'],R['w']]) for R in G['R'][:2]]
def half(s):
    x,y,_=L[s%n]; b=(1e9,)
    for R in RX:
        d=np.hypot(R[0]-x,R[1]-y); k=d.argmin()
        if d[k]<b[0]: b=(d[k],R[2][k],R[3][k])
    return b[1],b[2]
def cam(p):
    f,cx,cy=S[p['seq'][:4]]; s=p['s']; b=L[s%n]; a=L[(s+12)%n]; return b,math.atan2(a[1]-b[1],a[0]-b[0])+math.atan((cx-.5)/f),math.atan((cy-.5)*.75/f)
def proj(p,x,y,z,w,h):
    b,yaw,pit=cam(p); x-=b[0]; y-=b[1]; u=x*math.cos(yaw)+y*math.sin(yaw); v=x*math.sin(yaw)-y*math.cos(yaw); z-=1.45
    f=u*math.cos(pit)+z*math.sin(pit); up=-u*math.sin(pit)+z*math.cos(pit)
    return None if f<1 else (w/2+.77*w*v/f,h/2-.77*w*up/f)
def spot(s,off):
    a=L[s%n]; return a[0]-math.sin(a[2])*off,a[1]+math.cos(a[2])*off
def draw(k,w=1000,cut=.40,far=100):
    p=P[k]; h=w*3//4; im=Image.open(f'/home/user/ph/x/road-photos/{k}.jpg').convert('RGB').resize((w,h),Image.LANCZOS); d=ImageDraw.Draw(im); g,wd=half(p['s'])
    for m in range(5,far+1,5):
        for off,c,side in ((-g,(0,255,255),1),(wd/2+1,(255,255,0),0)):
            q=proj(p,*spot(p['s']+m,off),0,w,h)
            if not q or not(0<=q[0]<w): continue
            s=(p['s']+m)%n; big=s%10==0 or m%10==0 and False
            s10=round(s/10)*10
    s0=p['s']
    for s in range((s0//10+1)*10,s0+far,10):
        for off,c in ((-g,(0,255,255)),(wd/2+1,(255,255,0))):
            q=proj(p,*spot(s,off),0,w,h); t=proj(p,*spot(s,off),3 if s-s0<45 else 6,w,h)
            if not q or not t or not(0<=q[0]<w): continue
            d.line((q[0],min(q[1],h),t[0],t[1]),fill=c,width=1); 
            if s-s0<60 or s%50==0: d.text((t[0]-14,t[1]-18),str(s%1000).zfill(3),fill=c,font=F)
    d.rectangle((0,int(h*cut),170,int(h*cut)+22),fill='black'); d.text((3,int(h*cut)+1),f"{s0} {k[-5:]}",fill='yellow',font=F)
    return im.crop((0,int(h*cut),w,h))
if __name__=='__main__':
    R=[draw(k) for k in sys.argv[2:]]; w,h=R[0].size; W=Image.new('RGB',(2*w,(len(R)+1)//2*h))
    for i,r in enumerate(R): W.paste(r,(i%2*w,i//2*h))
    W.save(sys.argv[1],quality=85)
