# house colors, photo against game, at pairs read off the front strips: (s0,s1,z0,z1 in photo; same in game)
import sys; sys.argv=['x']; from elev import *
import colorsys
Q=[('blue wall',26625,26655,3,7,26630,26650,3,6,18),('red house',28845,28855,5,7,28848,28862,5,7,10),('orange block',23365,23390,6,10,23365,23378,8,11,18),('red front 26345',26345,26360,7,7.6,26330,26335,8,8.6,18),('teal house',27422,27448,4,7,27405,27435,4,7,18),('cyan tower',29212,29220,4,9,29215,29222,9,11,10),('peach block 21350',21350,21375,4,8,21360,21385,4,6.5,18)]
for q in Q:
    n,a,b,c,d,e,f,g,h,v=q; A,_=strips(a-5,b+5,v,'021-check'); _,G=strips(e-5,f+5,v,'021-check'); o=[]
    for I,x0,x1,z0,z1 in ((A,a,b,c,d),(G,e,f,g,h)):
        p=I[int((ZT-z1)*KP):int((ZT-z0)*KP),5*KP:(x1-x0+5)*KP].reshape(-1,3)[:,::-1]; p=p[p.sum(1)>30]; m=np.median(p,0); H,L_,S_=colorsys.rgb_to_hls(*(m/255)); o+= [m.astype(int),round((m.max()-m.min())/m.max(),2)]
    print(n,*o)
