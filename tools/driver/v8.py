from glbmat import *
which=sys.argv[1]; D=pickle.load(open('geo.pkl','rb')); G=D['out']; scene(); mt=drv_mat(); hob=[]
for n,g in G.items():
    v,f,u=g['lo'][:3]; o=part(n,v,f,u,mt)
    if n.startswith(('H_','Harness')): auto_smooth(o,38)
    if n[:2]=='H_': hob.append(o)
for n in ('Sabre_SteeringMark','Sabre_Screen'):
    if n in bpy.data.objects: bpy.data.objects[n].hide_render=True
E_=D['eye']; R=(1000,1000)
if which=='0': render('/tmp/k0.jpg',(.80,-.42,1.42),(-.16,.36,.92),36,R,48)
if which=='1': render('/tmp/k1.jpg',(.62,1.25,1.2),(-.16,.37,.88),38,R,40)
if which=='2':
    for o in hob: o.hide_render=True
    render('/tmp/k2.jpg',tuple(E_+[.03,0,.0]),(.5,.36,.80),72,R,40)
if which=='3':
    for o in hob: o.hide_render=True
    render('/tmp/k3.jpg',(-.06,.20,1.02),(.18,.17,.83),42,R,40)
