"""One person as in their picture in the game (story/faces): turned and looking the same way. python3 portrait.py name size spp out [bare] [yaw=..]"""
import sys,time,os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from figure import *; import people, stage as S
n=sys.argv[1]; w,spp=int(sys.argv[2]),int(sys.argv[3]); bare='bare' in sys.argv; begin(w,w,spp,.35); p=Person(n,people.P[n])
YAW=dict(bikram=8,hari=9,kriti=4,nirmala=0,phulmaya=-18,riya=2,kaji=0); FEEL=dict(kriti=dict(smile=[(0,.95)],squint=[(0,.55)]),hari=dict(smile=[(0,.45)]),phulmaya=dict(frown=[(0,.5)],down=[(0,.3)]),riya=dict(sad=[(0,.7)]),nirmala=dict(),kaji=dict(frown=[(0,.35)]), utsav=dict(smile=[(0,.3)]), sushil=dict(frown=[(0,.4)]), maya=dict(smile=[(0,.35)]), boy=dict(smile=[(0,.6)]), girl=dict(smile=[(0,.7)]), teaboy=dict(smile=[(0,.3)]), granny=dict(smile=[(0,.25)]))
y=YAW.get(n,10 if '-side' not in sys.argv else 0); y=float([a for a in sys.argv if a.startswith('yaw=')][0][4:]) if any(a.startswith('yaw=') for a in sys.argv) else y
cam=camera(135,16.); e0=p.L.ez; c,s_=math.cos(math.radians(y)),math.sin(math.radians(y)); A=dict(at=(0,0,0,y),lean=[(0,0)],look=[(0,(1.5,0,e0*p.k-.02))],share=0.,feel=FEEL.get(n,{})); p.act(A); p.blinks=[]; g=Figure(p,0.,'stand',bare=bare); g.at(1.); e=g.head; at=e-np.array([0,0,.02])*p.k; r=1.55*p.k
aim(cam,at+[r,0,.01],at,e+[.03,0,0]); world('#a4b4c6','#7a6c5e',.6)
def area(loc,to,size,pw,col): l=bpy.data.lights.new('a','AREA'); l.size=size; l.energy=pw; l.color=lin(col)[:3]; o=bpy.data.objects.new('a',l); S.sc.collection.objects.link(o); o.matrix_world=Matrix.Translation(Vector(loc))@(Vector(to)-Vector(loc)).to_track_quat('-Z','Y').to_matrix().to_4x4()
area(e+[1.5,.95,.85],e,1.1,62,'#fff0de'); area(e+[1.6,-1.2,-.05],e,1.5,30,'#e8efff'); area(e+[-.8,-1.0,.6],e,.6,20,'#fff4e6'); area(e+[-.7,.9,1.0],e,.6,14,'#fff2e0')
m=nodes('bg')[0]; m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value=lin('#6d8ba3'); mesh('bg',[[-3,-4,-1],[-3,4,-1],[-3,4,4],[-3,-4,4]],[[0,1,2,3]],m)
S.sc.render.filepath=f'{sys.argv[4]}/{n}.png'; t=time.time(); bpy.ops.render.render(write_still=True); print(n,'drawn',round(time.time()-t))
