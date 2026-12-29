"""marks.py job out: every crossing and every opening of the strip that the photos show, seen from above in the photo (left) and in the game (right)"""
import sys; sys.path.insert(0,'/home/user/peregrine/tools/check')
from cmp import *; from lists import STRIPES,GAPS
import multiprocessing as mp
job=sys.argv[1]; out=sys.argv[2]; K=9; SQ=[k for k,p in P.items() if p['s'] is not None and p['seq'][:4] in ('W0By','tAhX','rQN9')]; al=json.load(open('sel.json'))
def top(k,game,s0,ln,v0,v1):
    f,cx,cy=S[P[k]['seq'][:4]]; sc=P[k]['s']
    if game: im=cv2.imread(f"/home/user/pc/{job}/high-s{sc}.webp"); B=axes(cx,cy,FG,0); fo,cam=FG,1.45
    else: im=cv2.imread(f'/home/user/ph/x/road-photos/{k}.jpg'); B=axes(cx,cy,FP,math.radians(-7.5)); fo,cam=FP,.87
    H,W=im.shape[:2]; u,w=np.meshgrid(np.arange(s0+ln-sc,s0-sc,-1/K),np.arange(v0,v1,1/K),indexing='ij'); R=np.stack([w,np.full_like(w,-cam),np.maximum(u,.1)],-1)@B.T; return cv2.remap(im,(R[...,0]/R[...,2]*fo*W+W/2).astype(np.float32),(R[...,1]/R[...,2]*fo*W+H/2).astype(np.float32),cv2.INTER_AREA)
def tile(q):
    s,ln=q; s0=s-ln/2; o=[]
    for game,ks in ((0,SQ),(1,al)):
        c=[k for k in ks if 7<=s0-P[k]['s']<=45]; k=min(c,key=lambda k:abs(s0-P[k]['s']-9)) if c else None; o.append(top(k,game,s0,ln,-10,9) if k else np.zeros((int(ln*K),19*K,3),np.uint8)); o.append(np.full((o[-1].shape[0],3,3),255,np.uint8))
    im=Image.fromarray(np.concatenate(o[:3],1)[...,::-1]); ImageDraw.Draw(im).text((2,2),str(s),fill='yellow',font=F); return im
def sheet(Q,nm,cols):
    with mp.Pool(4) as p: T=p.map(tile,Q)
    w=max(t.size[0] for t in T); h=max(t.size[1] for t in T); I=Image.new('RGB',(cols*(w+6),-(-len(T)//cols)*(h+6)),'red'); [I.paste(t,(i%cols*(w+6),i//cols*(h+6))) for i,t in enumerate(T)]; I=I.resize((2000,int(I.size[1]*2000/I.size[0])),Image.LANCZOS); I.save(nm,quality=86); print(nm,len(T),I.size)
if __name__=='__main__':
    sheet([(s,12) for s in STRIPES[:42]],out+'s0.jpg',7); sheet([(s,12) for s in STRIPES[42:]],out+'s1.jpg',7); sheet([((a+b)//2,40) for a,b,_ in GAPS],out+'g.jpg',9)
