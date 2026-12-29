"""cmp.py out job ids...: photo (turned level, at the game's lens) above the game's picture, three beside each other, a ruler on both. S in lap metres"""
import sys,math,json,os
sys.path.insert(0,'/home/user/chk')
from pair import P,L,S,n,F
from ruler import RX,half,spot
import numpy as np, cv2
from PIL import Image,ImageDraw
FP,FG,GR=.87,.77,math.radians(-4.5)
def axes(cx,cy,f,roll):
    d=np.array([cx-.5,(cy-.5)*.75,f]); d/=np.linalg.norm(d); up=np.array([0,-1.,0]); up-=d*(up@d); up/=np.linalg.norm(up); r=np.cross(d,up); r=-r if r[0]<0 else r; r,up=r*math.cos(roll)-up*math.sin(roll),up*math.cos(roll)+r*math.sin(roll); return np.stack([r,up,d],1)
def level(k,w):
    f,cx,cy=S[P[k]['seq'][:4]]; im=cv2.imread(f'/home/user/ph/x/road-photos/{k}.jpg'); W,H=im.shape[1],im.shape[0]
    A,B=axes(cx,cy,FP,GR),axes(cx,cy,FG,0); R=B@A.T; Kp=np.array([[FP*W,0,W/2],[0,FP*W,H/2],[0,0,1]]); h=w*3//4; Kg=np.array([[FG*w,0,w/2],[0,FG*w,h/2],[0,0,1]]); return Image.fromarray(cv2.warpPerspective(im,Kg@R@np.linalg.inv(Kp),(w,h),flags=cv2.INTER_AREA)[...,::-1])
def proj(p,x,y,z,w,cam):
    f,cx,cy=S[p['seq'][:4]]; h=w*3//4; s=p['s']; b=L[s%n]; a=L[(s+12)%n]; hd=math.atan2(a[1]-b[1],a[0]-b[0]); X=x-b[0]; Y=y-b[1]; u=X*math.cos(hd)+Y*math.sin(hd); v=X*math.sin(hd)-Y*math.cos(hd); B=axes(cx,cy,FG,0); c=B@np.array([v,z-cam,u]); return None if c[2]<.5 else (c[0]/c[2]*FG*w+w/2,c[1]/c[2]*FG*w+h/2)
def rule(im,p,cam,side=None):
    w=im.size[0]; d=ImageDraw.Draw(im); g,wd=half(p['s']); s0=p['s']
    for s in range((s0//10+1)*10,s0+100,10):
        for off,c in ((-g,(0,255,255)),(wd/2+1,(255,255,0))):
            q,t=proj(p,*spot(s,off),0,w,cam),proj(p,*spot(s,off),2.5 if s-s0<45 else 5,w,cam)
            if not q or not t or not 0<=q[0]<w: continue
            d.line((*q,*t),fill=c,width=1)
            if s-s0<=50 or s%50==0: d.text((t[0]-12,t[1]-17),str(s%1000).zfill(3),fill=c,font=F)
def both(k,job,w=680,top=.30,r=True,run='high'):
    p=P[k]; h=w*3//4; t=int(h*top); a=level(k,w); b=Image.open(f"/home/user/pc/{job}/{run}-s{p['s']}.webp").convert('RGB').resize((w,h),Image.LANCZOS)
    if r: rule(a,p,.87); rule(b,p,1.45)
    d=ImageDraw.Draw(a); d.rectangle((0,t,135,t+20),fill='black'); d.text((3,t),f"{p['s']} {k[-5:]}",fill='yellow',font=F); return a.crop((0,t,w,h)),b.crop((0,t,w,h))
def sheet(out,job,ks,w=680,cols=3,**q):
    R=[both(k,job,w,**q) for k in ks]; hh=R[0][0].size[1]; rows=(len(ks)+cols-1)//cols; W=Image.new('RGB',(cols*w,rows*(2*hh+6)),'white')
    for i,(a,b) in enumerate(R): x,y=i%cols*w,i//cols*(2*hh+6); W.paste(a,(x,y)); W.paste(b,(x,y+hh))
    W.save(out,quality=84); return W.size
if __name__=='__main__':
    out,job,a,b,st=sys.argv[1],sys.argv[2],*map(int,sys.argv[3:6]); sel=sorted(json.load(open('/home/user/chk/sel.json')),key=lambda k:P[k]['s']); last=-999; ids=[]
    for k in sel:
        s=P[k]['s']
        if a<=s<b and s-last>=st: ids.append(k); last=s
    for i in range(0,len(ids),6): print(sheet(f'{out}_{i//6}.jpg',job,ids[i:i+6]))
    print(len(ids))
