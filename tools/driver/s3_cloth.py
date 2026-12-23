# step 3: the suit is dropped on the standing body, the body sits down, the cloth follows
import bpy,sys,struct,pickle,numpy as np,time
from rig import *
LV=int(sys.argv[1]); OUT=sys.argv[2]; QS=int(sys.argv[3]) if len(sys.argv)>3 else 6
P=pickle.load(open('pose.pkl','rb')); drive=P['drive']
# local joint turns, so any moment between standing and sitting can be made
def locals_(G):
    L=[]
    for i,p in enumerate(par): L.append((np.linalg.inv(G[p]) if p>=0 else np.eye(4))@G[i])
    return L
Ld=locals_(drive)
def between(t):
    G=np.zeros_like(drive)
    for i,p in enumerate(par):
        A=Ld[i]; R=slerp(A[:3,:3],t); h=B['head'][i]; d=A[:3,:3]@h+A[:3,3]; T=np.eye(4); T[:3,:3]=R; T[:3,3]=h+(d-h)*t-R@h; G[i]=(G[p] if p>=0 else np.eye(4))@T
    return G
assert np.abs(between(1.)-drive).max()<1e-6
N1,N2=44,22
ts=[0,0]+[ (1-np.cos(np.pi*k/N1))/2 for k in range(1,N1+1)]+[1]*N2
Gs=[between(t) for t in ts]
def sub_mesh(group,drop=None):
    keep=sorted(set(B['groups'][group])-(drop or set())); mp={v:i for i,v in enumerate(keep)}
    return np.array(keep),[[mp[v] for v in x] for x in B['faces'] if all(v in mp for v in x)]
dom=B['W'].argmax(1); foot=set(I[n] for n in names if n.startswith(('foot','toe')))
tg=np.array(B['groups']['helper-tights']); 
drop=set(v for v in tg if B['co'][v][2]<0.105)
sk,sf=sub_mesh('helper-tights',drop)
bpy.ops.wm.read_factory_settings(use_empty=True); sc=bpy.context.scene
def mk(name,v,f):
    me=bpy.data.meshes.new(name); me.from_pydata([tuple(x) for x in v],[],f); me.update(); o=bpy.data.objects.new(name,me); sc.collection.objects.link(o); return o
# ease: push the cloth off the body a little before it is cut
def subdivide(v,f,W,levels):
    o=mk('tmp',v,f); 
    for j in np.where(W.max(0)>0)[0]:
        g=o.vertex_groups.new(name=str(j)); 
        for i in np.where(W[:,j]>0)[0]: g.add([int(i)],float(W[i,j]),'REPLACE')
    m=o.modifiers.new('s','SUBSURF'); m.levels=levels; m.boundary_smooth='PRESERVE_CORNERS'; dg=bpy.context.evaluated_depsgraph_get(); e=o.evaluated_get(dg); me=e.to_mesh()
    V=np.array([x.co[:] for x in me.vertices]); F=[list(p.vertices) for p in me.polygons]; W2=np.zeros((len(V),W.shape[1]),np.float32); gi={g.index:int(g.name) for g in o.vertex_groups}
    for x in me.vertices:
        for g in x.groups: W2[x.index,gi[g.group]]=g.weight
    N=np.array([x.normal[:] for x in me.vertices]); W2/=np.maximum(W2.sum(1,keepdims=True),1e-9); bpy.data.objects.remove(o); return V,F,W2,N
V,F,W2,Nn=subdivide(B['co'][sk],sf,B['W'][sk],LV)
arm=[I[n] for n in names if n.startswith(('upperarm','lowerarm'))]; leg=[I[n] for n in names if n.startswith(('upperleg','lowerleg'))]
wa,wl=W2[:,arm].sum(1),W2[:,leg].sum(1); 
low=np.clip((V[:,2]-1.44)/.05,0,1)
ease=.006+.0065*wa+.0075*wl+.006*(1-wa-wl); ease*=(1-low)
V=V+Nn*ease[:,None]
# edges of the cloth: collar, cuffs, ankles
from collections import Counter
ec=Counter(tuple(sorted((f[i],f[(i+1)%len(f)]))) for f in F for i in range(len(f))); bnd=set(v for e,c in ec.items() if c==1 for v in e); bv=np.array(sorted(bnd))
print('cloth verts',len(V),'faces',len(F),'edge verts',len(bv))
def pc2(path,frames):
    with open(path,'wb') as fh:
        fh.write(struct.pack('<12siiffi',b'POINTCACHE2\0',1,len(frames[0]),1.0,1.0,len(frames)))
        for a in frames: fh.write(np.asarray(a,'<f4').tobytes())
bk,bf=sub_mesh('body',set(v for v in B['groups']['body'] if dom[v] in set(I[n] for n in names if n.startswith(('head','jaw','eye','oris','levator','tongue','special','temporalis','orbic','oculi','risor')))))
body=mk('body',B['co'][bk],bf); cl=mk('suit',V,F)
pc2('/tmp/body%s.pc2'%OUT,[Pose(G).skin(B['co'][bk],B['W'][bk]) for G in Gs]); pc2('/tmp/suit%s.pc2'%OUT,[Pose(G).skin(V,W2) for G in Gs])
for o,n in ((body,'body'),(cl,'suit')):
    m=o.modifiers.new('mc','MESH_CACHE'); m.cache_format='PC2'; m.filepath='/tmp/%s%s.pc2'%(n,OUT); m.frame_start=1; m.forward_axis='POS_Y'; m.up_axis='POS_Z'
cm=body.modifiers.new('col','COLLISION'); body.collision.thickness_outer=.003; body.collision.thickness_inner=.02; body.collision.cloth_friction=8; body.collision.damping=.6
# seat, as two slabs the cloth is pressed by
from scipy.spatial import cKDTree
g=cl.vertex_groups.new(name='pin'); tr=cKDTree(V[bv])
d,_=tr.query(V); 
for i in range(len(V)):
    w=1.0 if d[i]<1e-6 else max(0.,1-d[i]/.012)*.6
    if w>0: g.add([i],w,'REPLACE')
c=cl.modifiers.new('cloth','CLOTH'); s=c.settings; s.quality=QS; s.mass=.35; s.air_damping=2; s.tension_stiffness=25; s.compression_stiffness=25; s.shear_stiffness=8; s.bending_stiffness=(.9 if LV==1 else 2.2); s.tension_damping=8; s.compression_damping=8; s.shear_damping=8; s.bending_damping=.6
s.vertex_group_mass='pin'; s.pin_stiffness=1; s.shrink_min=-.075; s.shrink_max=-.075
cs=c.collision_settings; cs.collision_quality=3; cs.distance_min=.003; cs.use_self_collision=True; cs.self_distance_min=.003; cs.self_friction=5; cs.impulse_clamp=0
sc.frame_start=1; sc.frame_end=len(ts); c.point_cache.frame_start=1; c.point_cache.frame_end=len(ts)
t0=time.time()
for f in range(1,len(ts)+1):
    sc.frame_set(f)
    if f%10==0: print(f,round(time.time()-t0,1),flush=True)
dg=bpy.context.evaluated_depsgraph_get(); me=cl.evaluated_get(dg).to_mesh(); S=np.array([x.co[:] for x in me.vertices])
pickle.dump(dict(S=S,rest=V,F=F,W=W2,lbs=Pose(drive).skin(V,W2),bnd=bv,sk=sk),open(f'suit_{OUT}.pkl','wb')); print('moved mm',np.percentile(np.linalg.norm(S-Pose(drive).skin(V,W2),axis=1)*1000,[50,90,99,100]).round(1))
