import sys; sys.argv=['x']; import elev_grey as E; from elev_grey import *; import re
E.KP=13; E.ZT=16; KP=13
def lst(f):
    t=open(f).read(); l=[x for x in t.split('\n') if x.startswith('C=')][0]; d={}; exec(l,d); return d['C']+d['H']
Q=sorted(lst('plots_new.py')+lst('plots_third.py')); T=[]
for s,v in Q:
    A,G=strips(s-18,s+18,v,'028-check')
    if (G.sum((0,2))>0).mean()<.7: continue
    im=Image.fromarray(np.concatenate([A,G])[...,::-1]); d=ImageDraw.Draw(im); d.rectangle((0,0,62,18),fill='black'); d.text((2,1),str(s),fill='yellow',font=F); T.append(im); print(s,end=' ')
w,h=T[0].size; c=7; I=Image.new('RGB',(c*(w+4),-(-len(T)//c)*(h+4)),'white'); [I.paste(t,(j%c*(w+4),j//c*(h+4))) for j,t in enumerate(T)]; I=I.resize((2000,int(I.size[1]*2000/I.size[0])),Image.LANCZOS); I.save('/tmp/grey.jpg',quality=87); print(len(T),I.size)
