"""plots.py job pre: one place every so many metres on the left, 36 m of the row from the front, photo above game: a fair sample that doesn't follow the builder's own list"""
import sys; job,pre=sys.argv[1:3]; sys.argv=['x']; import elev; from elev import *
elev.KP=13; elev.ZT=16; KP=13; ZT=16
C=[(s,10) for s in range(28411,29430,84)]+[(s,10) for s in range(31021,31690,84)]; H=[(s,18) for a,b in ((16035,18500),(21280,22960),(23060,26950),(27200,28320)) for s in range(a,b,200)]+[(s,18) for a,b in ((16135,18500),(23160,26950)) for s in range(a,b,400)]
def tile(q):
    s,v=q; A,G=strips(s-18,s+18,v,job); im=Image.fromarray(np.concatenate([A,G])[...,::-1]); d=ImageDraw.Draw(im); d.line((18*KP,0,18*KP,im.size[1]),fill='yellow'); d.rectangle((0,0,62,18),fill='black'); d.text((2,1),str(s),fill='yellow',font=F); return im
import multiprocessing as mp
if __name__=='__main__':
    for nm,Q in (('c',C),('h',H)):
        with mp.Pool(4) as p: T=p.map(tile,Q)
        w,h=T[0].size; 
        for i in range(0,len(T),20):
            I=Image.new('RGB',(5*(w+4),4*(h+4)),'white'); [I.paste(t,(j%5*(w+4),j//5*(h+4))) for j,t in enumerate(T[i:i+20])]; I=I.resize((int(I.size[0]*.84),int(I.size[1]*.84)),Image.LANCZOS); I.save(f'/tmp/{pre}{nm}{i//20}.jpg',quality=86); print(nm,i//20,[q[0] for q in Q[i:i+20]],I.size)
