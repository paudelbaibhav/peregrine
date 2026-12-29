"""elev.py out s0 s1 v [job]: the left house row flat from the front, photo above game, true lap metres. v: how far the fronts stand from the lap line"""
import sys; from cmp import *
KP=8; ZT=15
SQ={k:p for k,p in P.items() if p['s'] is not None and p['seq'][:4] in ('W0By','tAhX','rQN9')}
def lateral(p): a=L[p['s']%n]; return -(p['x']-a[0])*math.sin(a[2])+(p['y']-a[1])*math.cos(a[2])
KS=sorted(SQ,key=lambda k:SQ[k]['s']); LT=np.array([lateral(SQ[k]) for k in KS]); SS=np.array([SQ[k]['s'] for k in KS]); LTM=np.full(len(SS),-2.6)
def paint(I,D,im,f,cx,cy,roll,sc,latc,cam,v,s0,want):
    H,W=im.shape[:2]; B=axes(cx,cy,f,roll); b=L[sc%n]; a=L[(sc+12)%n]; hd=math.atan2(a[1]-b[1],a[0]-b[0]); bx,by=b[0]-math.sin(b[2])*latc,b[1]+math.cos(b[2])*latc
    c=np.arange(I.shape[1]); s=s0+c/KP; m=(s>sc+8)&(s<sc+(75 if v>0 else 150)); c=c[m]; s=s[m]
    if not len(c): return
    q=np.array([spot(int(t),v) for t in s]); X=q[:,0]-bx; Y=q[:,1]-by; u=X*math.cos(hd)+Y*math.sin(hd); w=X*math.sin(hd)-Y*math.cos(hd); z=ZT-np.arange(I.shape[0])/KP-cam
    R=np.stack([np.broadcast_to(w,(len(z),len(w))),np.broadcast_to(z[:,None],(len(z),len(w))),np.broadcast_to(u,(len(z),len(w)))],-1)@B.T.T.T if 0 else np.stack([np.broadcast_to(w,(len(z),len(w))),np.broadcast_to(z[:,None],(len(z),len(w))),np.broadcast_to(u,(len(z),len(w)))],-1)@B.T
    px=(R[...,0]/R[...,2]*f*W+W/2).astype(np.float32); py=(R[...,1]/R[...,2]*f*W+H/2).astype(np.float32); o=cv2.remap(im,px,py,cv2.INTER_LINEAR,borderValue=(0,0,0)); az=np.degrees(np.arctan2(-w,u)); cost=np.abs(az-want); ok=(px[len(z)//2]>4)&(cost<D[c]); I[:,c[ok]]=o[:,ok]; D[c[ok]]=cost[ok]
def strips(s0,s1,v,job):
    want=27 if v>0 else -21
    A=np.zeros((ZT*KP+8,(s1-s0)*KP,3),np.uint8); G=A.copy(); da=np.full(A.shape[1],99.); dg=da.copy()
    for i,k in enumerate(KS):
        if not s0-150<SS[i]<s1: continue
        f,cx,cy=S[SQ[k]['seq'][:4]]; im=cv2.imread(f'/home/user/ph/x/road-photos/{k}.jpg'); paint(A,da,im,FP,cx,cy,GR,SS[i],LTM[i],.87,v,s0,want)
        g=f"/home/user/pc/{job}/high-s{SS[i]}.webp"
        if os.path.exists(g): im=cv2.imread(g); paint(G,dg,im,FG,cx,cy,0,SS[i],-2.6 if job>'020' else 0,1.45,v,s0,want)
    return A,G
if __name__=='__main__':
    out,a,b,v=sys.argv[1],int(sys.argv[2]),int(sys.argv[3]),float(sys.argv[4]); job=sys.argv[5] if len(sys.argv)>5 else '021-check'; R=[]
    for s in range(a,b,240):
        A,G=strips(s,s+240,v,job); im=Image.fromarray(np.concatenate([A,G])[...,::-1]); d=ImageDraw.Draw(im)
        for m in range(0,240,10): d.line((m*KP,0,m*KP,im.size[1]),fill=(255,255,0) if m%50==0 else (110,110,0)); d.text((m*KP+2,1),str(s+m),fill='yellow',font=F)
        R.append(im)
    W,H=R[0].size; I=Image.new('RGB',(W,(H+6)*len(R)),'white'); [I.paste(r,(0,i*(H+6))) for i,r in enumerate(R)]; I.save(out,quality=84); print(I.size)
