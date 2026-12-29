"""pair.py out cols id/s...   photo beside game with metre ticks of the lap; ticks at 7 m left and right of the lane... """
import sys,json,math,glob,os
from PIL import Image,ImageDraw,ImageFont
L=json.load(open('/mnt/project-files/new-world/check/index/lap.json')); n=len(L); F=ImageFont.load_default(17)
S={'W0By':(.77,.607,.850),'rQN9':(.77,.572,.872),'tAhX':(.77,.598,.866)}
P={p['id']:p for p in json.load(open('/mnt/project-files/new-world/check/index/photos.json'))}
def ticks(d,p,w,h,yaw0,pitch0,cxk=.5,cyk=.5):
    s=p['s'];b=L[s%n];fo=.77*w
    for k in range(10,121,10):
        a=L[(s+k)%n]
        for off,c in ((5,'yellow'),(-5,'cyan')):
            x=a[0]-math.sin(a[2])*off-b[0]; y=a[1]+math.cos(a[2])*off-b[1]
            u=x*math.cos(yaw0)+y*math.sin(yaw0); v=x*math.sin(yaw0)-y*math.cos(yaw0)
            if u<3: continue
            z=-1.45; f=u*math.cos(pitch0)+z*math.sin(pitch0); up=-u*math.sin(pitch0)+z*math.cos(pitch0)
            X=w*cxk+fo*v/f; Y=h*cyk-fo*up/f
            if 0<X<w and 0<Y<h:
                r=5 if k%20 else 9
                d.line((X,Y,X,Y-r),fill=c,width=2)
                if k in(20,40,60,100): d.text((X-12,Y-r-18),str((s+k)%n)[-3:],fill=c,font=F)
def pair(k,w=900,tick=True):
    p=P[k]; h=w*3//4; W=Image.new('RGB',(2*w,h)); f,cx,cy=S[p['seq'][:4]]; s=p['s']; b=L[s%n]; a=L[(s+12)%n]; hd=math.atan2(a[1]-b[1],a[0]-b[0]); yaw=hd+math.atan((cx-.5)/f); pit=math.atan((cy-.5)*.75/f)
    for i,q in enumerate((f'/home/user/ph/x/road-photos/{k}.jpg',f'/home/user/g/{s}_{k}.jpg')):
        im=Image.open(q).convert('RGB').resize((w,h),Image.LANCZOS) if os.path.exists(q) else Image.new('RGB',(w,h)); d=ImageDraw.Draw(im)
        if tick: ticks(d,p,w,h,yaw,pit)
        d.rectangle((0,0,150,22),fill='black'); d.text((3,1),f'{s} {k[-5:]}',fill='yellow',font=F); W.paste(im,(i*w,0))
    return W
def crop(W,top=.22):   # the empty sky cut off
    w,h=W.size; return W.crop((0,int(h*top),w,h))
if __name__=='__main__':
    out,ks=sys.argv[1],sys.argv[2:]; R=[crop(pair(k,1000)) for k in ks]; H=sum(r.size[1] for r in R); W=Image.new('RGB',(R[0].size[0],H)); y=0
    for r in R: W.paste(r,(0,y)); y+=r.size[1]
    W.save(out,quality=85)
