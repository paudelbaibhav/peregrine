# the finished driver: one skeleton, one picture set, three meshes
from glbmat import *
import json
bpy.ops.wm.read_factory_settings(use_empty=True)
D=pickle.load(open('geo.pkl','rb')); G=D['out']; P=pickle.load(open('pose.pkl','rb')); pose=Pose(P['drive']); mt=bpy.data.materials.new('Driver'); mt.use_backface_culling=False
KEEP=['root','spine04','spine02','spine01','neck02','head']+[f'{n}.{s}' for s in 'LR' for n in ('clavicle','upperarm01','upperarm02','lowerarm01','lowerarm02','wrist','upperleg01','upperleg02','lowerleg01','lowerleg02','foot')]+[f'finger{f}-{k}.{s}' for s in 'LR' for f in range(1,6) for k in (1,2,3)]
ks=set(KEEP); ren=lambda n:n.replace('.','_').replace('-','')
def up(i):
    while names[i] not in ks: i=par[i]
    return names[i]
to={i:up(i) for i in range(len(names))}
arm=bpy.data.armatures.new('DriverRig'); ao=bpy.data.objects.new('Driver',arm); bpy.context.scene.collection.objects.link(ao); bpy.context.view_layer.objects.active=ao; ao.select_set(True); bpy.ops.object.mode_set(mode='EDIT')
eb={}
for n in KEEP:
    b=arm.edit_bones.new(ren(n)); b.head=pose.h(n); 
    ch=[k for k in KEEP if par[I[k]]>=0 and to[par[I[k]]]==n]; b.tail=pose.t(n)
    if (b.tail-b.head).length<.01: b.tail=b.head+Vector((0,0,.02))
    eb[n]=b
    p=I[n]; 
    if par[p]>=0: b.parent=eb[to[par[p]]]
bpy.ops.object.mode_set(mode='OBJECT')
def build(name,plist,which='lo',dec=None):
    V=[];F=[];U=[];Wt=[];sharp=[];o=0
    for n in plist:
        g=G[n].get(which) or G[n]['lo']; v,f,u,w=g[:4]; r=(dec or {}).get(n)
        used=np.unique(np.concatenate([np.asarray(x) for x in f])); mp=-np.ones(len(v),int); mp[used]=np.arange(len(used)); v=v[used]; w=w[used]; f=[[int(mp[a]) for a in x] for x in f]
        if r:
            ob=part('d',v,f,u,mt); 
            for j in np.where(w.max(0)>0)[0]:
                q=ob.vertex_groups.new(name=str(j)); 
                for i in np.where(w[:,j]>1e-3)[0]: q.add([int(i)],float(w[i,j]),'REPLACE')
            m=ob.modifiers.new('d','DECIMATE'); m.ratio=r; m.delimit=set(); m.use_collapse_triangulate=True; e=ob.evaluated_get(bpy.context.evaluated_depsgraph_get()); q=e.to_mesh(); v=np.array([x.co[:] for x in q.vertices]); f=[list(x.vertices) for x in q.polygons]; uu=np.array([x.uv[:] for x in q.uv_layers[0].data]); u=[uu[x.loop_start:x.loop_start+x.loop_total] for x in q.polygons]; w2=np.zeros((len(v),w.shape[1]),np.float32); gi={x.index:int(x.name) for x in ob.vertex_groups}
            for x in q.vertices:
                for y in x.groups: w2[x.index,gi[y.group]]=y.weight
            w=w2; bpy.data.objects.remove(ob)
        V.append(v);F+=[[a+o for a in x] for x in f];U+=[np.asarray(x) for x in u];Wt.append(w);sharp+=[n.startswith(('H_','Harness'))]*len(f);o+=len(v)
    V=np.concatenate(V);Wt=np.concatenate(Wt); ob=part(name,V,F,U,mt)
    # only the bones we keep, four a point
    K=np.zeros((len(V),len(KEEP))); 
    for j in range(len(names)): 
        if Wt[:,j].any(): K[:,KEEP.index(to[j])]+=Wt[:,j]
    cut=np.sort(K,1)[:,-4][:,None]; K=np.where(K>=cut,K,0); K/=K.sum(1,keepdims=True)
    for j,n in enumerate(KEEP):
        q=ob.vertex_groups.new(name=ren(n))
        for i in np.where(K[:,j]>.004)[0]: q.add([int(i)],float(K[i,j]),'REPLACE')
    me=ob.data; me.set_sharp_from_angle(angle=math.radians(38)); 
    es={}
    sm=np.zeros(len(me.edges),bool); me.edges.foreach_get('use_edge_sharp',sm)
    soft=set()
    for x,s in zip(F,sharp):
        if not s:
            for i in range(len(x)): soft.add((min(x[i],x[(i+1)%len(x)]),max(x[i],x[(i+1)%len(x)])))
    for e in me.edges:
        if e.use_edge_sharp and tuple(sorted(e.vertices)) in soft: e.use_edge_sharp=False
    ob.parent=ao; m=ob.modifiers.new('a','ARMATURE'); m.object=ao
    print(name,len(V),'points',sum(len(x)-2 for x in F),'triangles'); return ob
H_=[n for n in G if n.startswith('H_')]
near=['Suit','GloveR','GloveL','BootR','BootL','Neck','Harness']
build('Driver_Body',near); build('Driver_Helmet',H_,dec={'H_Lining':.5})
build('Driver_Far',near+[h for h in H_ if h not in('H_Lining',)],'far',dec={'GloveR':.15,'GloveL':.15,'Harness':.22,'H_Shell':.11,'H_Visor':.10,'H_NeckRoll':.3,'H_Pivot1':.1,'H_Pivot-1':.1,'H_VentTop':.2,'H_VentBack':.2,'Neck':.4})
for i in bpy.data.images:
    i.filepath_raw=i.filepath
bpy.ops.object.select_all(action='SELECT')
bpy.ops.export_scene.gltf(filepath='driver.glb',export_format='GLB',use_selection=True,export_yup=True,export_skins=True,export_animations=False,export_tangents=False,export_def_bones=False,export_all_influences=False)
mt.node_tree.nodes.clear() if 0 else None
bpy.ops.wm.save_as_mainfile(filepath='driver.blend')
# hand shapes and places, in the game's axes (x forward, y up, z right)
sol=P['sol']; Q=np.array([[1,0,0],[0,0,1],[0,-1,0.]]); Q4=np.eye(4); Q4[:3,:3]=Q; g=lambda M:(Q4@M@Q4.T)
sh=Pose(P['shift']); rel=lambda A,b:np.linalg.inv(A.G[I[b]])
out=dict(bones=[ren(k) for k in KEEP],wheel=C['wheel'],knob=C['knob'],handbrake=C['handbrake'],pedals=C['pedals'],home=P['home'],eye=(Q@D['eye']).round(4).tolist())
# every shape: how each bone of the hand is turned against its driving-pose place, seen from the wrist
def shape(A,s='R'):
    base=np.linalg.inv(pose.G[I['wrist.'+s]]); w=np.linalg.inv(A.G[I['wrist.'+s]]); o={}
    for f in range(1,6):
        for k in (1,2,3):
            n=f'finger{f}-{k}.{s}'; o[ren(n)]=g(pose.G[I['wrist.'+s]]@(w@A.G[I[n]])@np.linalg.inv(pose.G[I[n]])@pose.G[I['wrist.'+s]]@np.linalg.inv(pose.G[I['wrist.'+s]])).round(5).T.ravel().tolist()
    return o
out['knob_shape_R']=shape(sh); out['knob_wrist_R']=g(sh.G[I['wrist.R']]@np.linalg.inv(pose.G[I['wrist.R']])).round(5).T.ravel().tolist()
pu=Pose(P['pull']); out['brake_shape_R']=shape(pu); out['brake_wrist_R']=g(pu.G[I['wrist.R']]@np.linalg.inv(pose.G[I['wrist.R']])).round(5).T.ravel().tolist()
json.dump(out,open('driver.json','w'),separators=(',',':'))
import os; print(os.path.getsize('driver.glb')/1e6,'MB')
