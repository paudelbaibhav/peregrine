import json,math,numpy as np
G=json.load(open('/home/user/chk/game.json')); L=np.array(json.load(open('/mnt/project-files/new-world/check/index/lap.json')))
def lap(x,y,lo=0,hi=len(L)):
    Q=L[lo:hi]; k=np.hypot(Q[:,0]-x,Q[:,1]-y).argmin(); a=Q[k]; return k+lo,-(x-a[0])*math.sin(a[2])+(y-a[1])*math.cos(a[2])   # s, metres to the left
if __name__=='__main__':
    H,M=G['R'][0],G['R'][1]
    for R in (H,M):
        x,y,g,w=[np.array(R[k]) for k in 'xygw']; bed=2*(g-w/2); 
        print(R['name'],'road width per side pct',np.percentile(w,[0,5,50,95,100]).round(1),'median pct',np.percentile(bed,[0,5,25,50,75,95]).round(1))
        op=bed<1.0; i=R['from']; runs=[]
        while i<R['to']:
            if op[i]:
                j=i
                while j<R['to'] and op[j]: j+=1
                m=(i+j)//2; s,d=lap(x[m],y[m],15950,len(L)); runs.append((int(s),round((j-i)*R['ds']),int(x[m]),int(y[m]))); i=j
            i+=1
        print(len(runs),sorted(runs))
    def road(R,q):
        i=min(len(R['x'])-1,int(round(q/R['ds']))); return R['x'][i],R['y'][i]
    for ri,R in ((0,H),(1,M)):
        o=[]
        for q in G['open'][ri]:
            x,y=road(R,q); s,d=lap(x,y,15950); o.append(int(s))
        print(R['name'],'openings at lap s (southbound side):',sorted(o))
