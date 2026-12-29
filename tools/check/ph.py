"""ph.py out s0 s1 step cols w: photos alone, level, with rulers"""
import sys; from cmp import *
out,a,b,st,cols,w=sys.argv[1],*map(int,sys.argv[2:7]); top=float(sys.argv[7]) if len(sys.argv)>7 else .42; right=len(sys.argv)>8
ks=[k for k,p in P.items() if p['s'] is not None and a<=p['s']<b and p['seq'][:4] in S and not p['seq'].startswith(('XN95','pDVf','7la4','oRSk','p6DL'))]; ks.sort(key=lambda k:P[k]['s']); o=[]; last=-99
for k in ks:
    if P[k]['s']-last>=st: o.append(k); last=P[k]['s']
R=[]
for k in o:
    p=P[k]; h=w*3//4; im=level(k,w); rule(im,p,.87); d=ImageDraw.Draw(im); t=int(h*top); d.rectangle((0,t,135,t+20),fill='black'); d.text((3,t),f"{p['s']} {k[-5:]}",fill='yellow',font=F); R.append(im.crop((int(w*.08),t,w,int(h*.98))))
W,H=R[0].size; I=Image.new('RGB',(cols*W,((len(R)+cols-1)//cols)*H))
for i,r in enumerate(R): I.paste(r,(i%cols*W,i//cols*H))
I.save(out,quality=85); print(len(R),I.size)
