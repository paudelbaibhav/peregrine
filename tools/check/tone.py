from cmp import *
al=json.load(open('sel.json'))[::4]; A=[]
def lin(c): c=c/255.; return np.where(c<.04045,c/12.92,((c+.055)/1.055)**2.4)
def st(im,ph):
    a=np.asarray(im).astype(float); h,w=a.shape[:2]; l=lin(a)@[.2126,.7152,.0722]; r,g,b=a[...,0],a[...,1],a[...,2]
    road=a[int(h*.80):int(h*.88),int(w*.48):int(w*.62)].reshape(-1,3); rl=np.median(lin(road)@[.2126,.7152,.0722]); s=l[int(h*.05):int(h*.25),int(w*.4):int(w*.7)]
    z=slice(int(h*.35),int(h*.8)); gr=(g>r*1.03)&(g>b*1.08); gr[:,:int(w*.1)]=0; m=gr[z]; q=a[z][m]; ll=l[z][m]
    return None if m.sum()<800 or rl<=0 else (np.median(ll)/rl,np.percentile(ll,20)/rl,np.median(s)/rl,m.mean(),*np.median(q,0),*np.median(road,0))
for k in al:
    a,b=both(k,'019-check',400,top=0,r=False); x,y=st(a,1),st(b,0)
    if x and y: A.append((P[k]['s'],*x,*y))
A=np.array(A); np.set_printoptions(suppress=True,precision=2,linewidth=200); print(len(A)); print('photo green/road, dark green/road, sky/road, green share, green rgb, road rgb',np.median(A[:,1:11],0)); print('game',np.median(A[:,11:],0))
