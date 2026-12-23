# step 1: MakeHuman body + skeleton -> numpy (rest pose, car axes)
import bpy, numpy as np, sys, json
bpy.ops.wm.read_factory_settings(use_empty=True)
import addon_utils; addon_utils.enable("bl_ext.user_default.mpfb",default_set=True,persistent=True)
from bl_ext.user_default.mpfb.services.humanservice import HumanService
from bl_ext.user_default.mpfb.services.targetservice import TargetService
m=TargetService.get_default_macro_info_dict(); m.update(gender=1.0,age=0.58,muscle=0.62,weight=0.5,proportions=0.7,height=0.52)
b=HumanService.create_human(macro_detail_dict=m); rig=HumanService.add_builtin_rig(b,"default")
bpy.context.view_layer.update()
ks=b.data.shape_keys
co=np.empty(3*len(b.data.vertices)); b.data.vertices.foreach_get('co',co); co=co.reshape(-1,3)
if ks:
    base=np.empty(co.size); ks.key_blocks[0].data.foreach_get('co',base); base=base.reshape(-1,3); out=base.copy()
    for k in ks.key_blocks[1:]:
        a=np.empty(co.size); k.data.foreach_get('co',a); out+=(a.reshape(-1,3)-base)*k.value
    co=out
Mw=np.array(b.matrix_world); co=co@Mw[:3,:3].T+Mw[:3,3]
R=np.array([[0,-1,0],[1,0,0],[0,0,1.]])
co=co@R.T
names=[x.name for x in rig.data.bones]; idx={n:i for i,n in enumerate(names)}
RW=np.array(rig.matrix_world)
def w(p): return R@((RW@np.array([*p,1]))[:3])
head=np.array([w(x.head_local) for x in rig.data.bones]); tail=np.array([w(x.tail_local) for x in rig.data.bones])
par=np.array([idx[x.parent.name] if x.parent else -1 for x in rig.data.bones])
W=np.zeros((len(co),len(names)),np.float32); groups={}
gi={g.index:g.name for g in b.vertex_groups}
for v in b.data.vertices:
    for g in v.groups:
        n=gi[g.group]
        if n in idx: W[v.index,idx[n]]=g.weight
        else: groups.setdefault(n,[]).append(v.index)
W/=np.maximum(W.sum(1,keepdims=True),1e-9)
faces=[list(p.vertices) for p in b.data.polygons]
uv=b.data.uv_layers.active.data; fuv=[[uv[l].uv[:] for l in p.loop_indices] for p in b.data.polygons]
bd=np.array(groups['body']); print('height',co[bd][:,2].ptp() if hasattr(co,'ptp') else np.ptp(co[bd][:,2]))
print({k:len(v) for k,v in groups.items() if not k.startswith('joint')})
import pickle; pickle.dump(dict(co=co,names=names,head=head,tail=tail,par=par,W=W,faces=faces,fuv=fuv,groups=groups),open('body.pkl','wb'))
for n in ['upperarm01.L','lowerarm01.L','wrist.L','finger3-1.L','upperleg01.L','lowerleg01.L','foot.L','spine05','neck01','head','eye.L']: print(n,head[idx[n]].round(3),tail[idx[n]].round(3),names[par[idx[n]]])
