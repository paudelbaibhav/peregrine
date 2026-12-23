import bpy,numpy as np
from rig import *
from scipy.spatial import cKDTree
def levels(v,f,uv,W,lv,crease=False):
    """the same mesh, lv times finer, with weights and picture places carried along"""
    if lv==0: return np.asarray(v,float),[list(x) for x in f],[np.asarray(u) for u in uv],(None if W is None else W.copy())
    me=bpy.data.meshes.new('l'); me.from_pydata([tuple(map(float,x)) for x in v],[],[list(map(int,x)) for x in f]); o=bpy.data.objects.new('l',me); bpy.context.scene.collection.objects.link(o)
    ul=me.uv_layers.new(name='UV'); ul.data.foreach_set('uv',np.concatenate(uv).ravel())
    if W is not None:
        for j in np.where(W.max(0)>0)[0]:
            g=o.vertex_groups.new(name=str(j))
            for i in np.where(W[:,j]>0)[0]: g.add([int(i)],float(W[i,j]),'REPLACE')
    m=o.modifiers.new('s','SUBSURF'); m.levels=lv; m.boundary_smooth='PRESERVE_CORNERS'; m.uv_smooth='NONE'
    dg=bpy.context.evaluated_depsgraph_get(); e=o.evaluated_get(dg); q=e.to_mesh(); V=np.empty(3*len(q.vertices)); q.vertices.foreach_get('co',V); V=V.reshape(-1,3); F=[list(p.vertices) for p in q.polygons]
    U=np.empty(2*len(q.loops)); q.uv_layers[0].data.foreach_get('uv',U); U=U.reshape(-1,2); UV=[]; a=0
    for x in F: UV.append(U[a:a+len(x)]); a+=len(x)
    W2=None
    if W is not None:
        W2=np.zeros((len(V),W.shape[1]),np.float32); gi={g.index:int(g.name) for g in o.vertex_groups}
        for x in q.vertices:
            for g in x.groups: W2[x.index,gi[g.group]]=g.weight
        W2/=np.maximum(W2.sum(1,keepdims=True),1e-9)
    bpy.data.objects.remove(o); return V,F,UV,W2
def tris(f): return np.array([[x[0],x[k],x[k+1]] for x in f for k in range(1,len(x)-1)])
def vnormals(V,F):
    T=tris(F); n=np.cross(V[T[:,1]]-V[T[:,0]],V[T[:,2]]-V[T[:,0]]); N=np.zeros_like(V)
    for k in range(3): np.add.at(N,T[:,k],n)
    return N/np.maximum(np.linalg.norm(N,axis=1,keepdims=True),1e-15)
def smooth(V,F,it,lam=.5,fix=None):
    import scipy.sparse as sp
    e=np.array([(x[i],x[(i+1)%len(x)]) for x in F for i in range(len(x))]); e=np.r_[e,e[:,::-1]]; A=sp.coo_matrix((np.ones(len(e)),(e[:,0],e[:,1])),shape=(len(V),)*2).tocsr(); A.data[:]=1; D=np.asarray(A.sum(1)).ravel()
    w=np.ones(len(V)) if fix is None else 1-fix
    for _ in range(it): V=V+lam*w[:,None]*(A@V/D[:,None]-V)
    return V
