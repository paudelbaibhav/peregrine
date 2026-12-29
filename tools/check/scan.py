"""scan.py s0 s1: the road from above out of the photos: per photo the piece 9 to 9+gap m ahead of it"""
import sys; from bev import *; from PIL import ImageDraw,ImageFont
import multiprocessing as mp
K=10; V=np.arange(-12,9,1/K); F=ImageFont.load_default(13)
ks=sorted([k for k,p in P.items() if p['s'] is not None and p['seq'][:4] in ('W0By','tAhX','rQN9')],key=lambda k:P[k]['s'])
N=[]
for k in ks:
    if N and P[k]['s']-P[N[-1]]['s']<4: continue
    N.append(k)
def one(j):
    i,k=j; s=P[k]['s']; nx=P[N[i+1]]['s'] if i+1<len(N) else s+10; gap=min(nx-s,22); U=np.arange(10,10+gap,1/K); f,cx,cy=S[P[k]['seq'][:4]]; o=np.nan_to_num(bev(k,cx,cy,U=U,V=V)); return s+10,(np.clip(o,0,1)*255).astype(np.uint8)
def strip(a,b):
    I=np.zeros(((b-a)*K,len(V),3),np.uint8)
    J=[(i,k) for i,k in enumerate(N) if a-30<P[k]['s']<b]
    for s,o in map(one,J):
        y=(s-a)*K; lo=max(0,-y); hi=min(len(o),len(I)-y)
        if hi>lo: I[y+lo:y+hi]=o[lo:hi]
    return I
if __name__=='__main__':
    s0,s1,out=int(sys.argv[1]),int(sys.argv[2]),sys.argv[3]; R=[]
    for a in range(s0,s1,150):
        I=strip(a,a+150); im=Image.fromarray(I.transpose(1,0,2)); d=ImageDraw.Draw(im)   # along x: the way driven, up: left
        for m in range(0,150,10): d.line((m*K,0,m*K,6),fill='yellow'); d.text((m*K+2,2),str(a+m) if m%50==0 else str((a+m)%100),fill='yellow',font=F)
        R.append(im)
    w,h=R[0].size; W=Image.new('RGB',(w,(h+4)*len(R)),'white')
    for i,r in enumerate(R): W.paste(r,(0,i*(h+4)))
    W.save(out,quality=85); print(W.size)
