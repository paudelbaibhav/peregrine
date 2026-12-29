"""az.py out s1 s2 ...: photos turned level, with the angle to the way the road goes there written along the top (left -, right +)"""
import sys; from cmp import *
G=ImageFont.load_default(13) if 0 else F
def one(s,w=1000,lo=-48,hi=48,top=.2):
    ks=[k for k,p in P.items() if p['s'] is not None and p['seq'][:4] in ('W0By','tAhX','rQN9')]; k=min(ks,key=lambda k:abs(P[k]['s']-s)); p=P[k]; f,cx,cy=S[p['seq'][:4]]; im=level(k,w); d=ImageDraw.Draw(im); h=w*3//4; B=axes(cx,cy,FG,0); t=int(h*top)
    b=L[p['s']%n]; a=L[(p['s']+12)%n]; q=math.atan2(a[1]-b[1],a[0]-b[0])
    for g in range(-60,60,2):
        r=math.radians(g); c=B@np.array([math.sin(r),0,math.cos(r)])
        if c[2]<.2: continue
        x=c[0]/c[2]*FG*w+w/2; big=g%10==0
        if 0<x<w: d.line((x,t+22,x,t+(60 if big else 34)),fill='red',width=1); 
        if big and 0<x<w: d.text((x-10,t+2),str(g),fill='red',font=F)
    d.text((w-120,h-24),str(p['s'])+' '+k[-5:],fill='yellow',font=F); return im.crop((0,t,w,h))
if __name__=='__main__':
    R=[one(int(s)) for s in sys.argv[2:]]; W,H=R[0].size; I=Image.new('RGB',(2*W,((len(R)+1)//2)*H))
    for i,r in enumerate(R): I.paste(r,(i%2*W,i//2*H))
    I.save(sys.argv[1],quality=85); print(I.size)
