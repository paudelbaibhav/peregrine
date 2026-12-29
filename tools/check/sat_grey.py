import sys; job=sys.argv[1]; sys.argv=['x']; from elev_grey import *
def st(I,z0,z1):
    p=I[int((ZT-z1)*KP):int((ZT-z0)*KP)].reshape(-1,3)[:,::-1].astype(float); p=p[p.sum(1)>60]; mx,mn=p.max(1),p.min(1); c=(mx-mn)/np.maximum(mx,1); r,g,b=p.T
    sky=(b>=r)&(mx>150)&(c<.45)&(b>g*1.0)&(p.std(1)>0); leaf=(g>r*1.05)&(g>b*1.12); w=~leaf; return p[w],c[w]
for nm,a,b,v,z in (('center',28400,29290,10,(3,5.5)),('east',31130,31640,10,(3,5.5)),('26.3-26.7',26330,26700,18,(3,6)),('27.1-28.3',27150,28310,18,(3,6))):
    A,G=strips(a,b,v,job); ok=G.sum((0,2))>0; A,G=A[:,ok],G[:,ok]; print(nm,'covered',ok.mean().round(2)); 
    for n,I in (('photo',A),('game',G)): p,c=st(I,*z); print(nm,n,len(p),'strength p50 p75 p90',np.percentile(c,[50,75,90]).round(2),'light p25 50 75',np.percentile(p.mean(1),[25,50,75]).round())
