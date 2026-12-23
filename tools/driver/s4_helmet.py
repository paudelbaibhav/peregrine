# our own full-face helmet: x forward, z up, origin = middle of the head (between the ears), metres
import bpy,bmesh,math,pickle,sys,numpy as np
from mathutils import Vector,Matrix
bpy.ops.wm.read_factory_settings(use_empty=True); sc=bpy.context.scene
def obj(bm,n): me=bpy.data.meshes.new(n); bm.to_mesh(me); bm.free(); o=bpy.data.objects.new(n,me); sc.collection.objects.link(o); return o
def shell_r(d,off=0.):
    """distance from the middle to the shell in direction d"""
    x,y,z=d
    front=max(x,0); back=max(-x,0); down=max(-z,0); up=max(z,0)
    a=.128+.0*front; ax=.143 if x>0 else .150; ay=.123; az=.142 if z>0 else .158
    p=2.25; r=(abs(x/ax)**p+abs(y/ay)**p+abs(z/az)**p)**(-1/p)
    chin=math.exp(-((math.atan2(z,math.hypot(x,y))+.52)/.30)**2)*max(x,0)**2.2; r*=1+.155*chin       # chin bar pushed forward
    brow=math.exp(-((math.atan2(z,math.hypot(x,y))-.50)/.16)**2)*max(x,0)**3; r*=1+.022*brow             # brow above the port
    tailz=math.exp(-((math.atan2(z,math.hypot(x,y))-.10)/.30)**2)*max(-x,0)**4; r*=1+.045*tailz          # the back runs out to a low spoiler
    jaw=max(0,-z-.25)*abs(y)**1.5; r*=1-.16*jaw
    return r+off
def ball(sub,off,n):
    bm=bmesh.new(); bmesh.ops.create_cube(bm,size=2); bmesh.ops.subdivide_edges(bm,edges=bm.edges[:],cuts=sub,use_grid_fill=True)
    for v in bm.verts:
        # even spacing on the ball
        x,y,z=v.co; X=x*math.sqrt(max(0,1-y*y/2-z*z/2+y*y*z*z/3)); Y=y*math.sqrt(max(0,1-z*z/2-x*x/2+z*z*x*x/3)); Z=z*math.sqrt(max(0,1-x*x/2-y*y/2+x*x*y*y/3)); d=Vector((X,Y,Z)).normalized(); v.co=d*shell_r(d,off)
    for f in bm.faces: f.smooth=True
    return obj(bm,n)
def prism(poly,y0,y1,n,round_=0.0):
    """a shape drawn in the side view (x,z), pushed through from y0 to y1"""
    bm=bmesh.new(); a=[bm.verts.new((x,y0,z)) for x,z in poly]; b=[bm.verts.new((x,y1,z)) for x,z in poly]; N=len(poly)
    bm.faces.new(a); bm.faces.new(b[::-1])
    for i in range(N): bm.faces.new((a[i],b[i],b[(i+1)%N],a[(i+1)%N]))
    bmesh.ops.recalc_face_normals(bm,faces=bm.faces); return obj(bm,n)
def smoothpoly(pts,r=.012,k=6):
    out=[]; n=len(pts)
    for i in range(n):
        p,q,s=(Vector((*pts[i-1],0)),Vector((*pts[i],0)),Vector((*pts[(i+1)%n],0))); u=(p-q); w=(s-q); rr=min(r,u.length*.45,w.length*.45); a=q+u.normalized()*rr; b=q+w.normalized()*rr
        for t in range(k+1): t/=k; c=(1-t)**2*a+2*t*(1-t)*q+t*t*b; out.append((c.x,c.y))
    return out
def boolean(o,c,op,solver='EXACT'):
    m=o.modifiers.new('b','BOOLEAN'); m.operation=op; m.object=c; m.solver=solver; dg=bpy.context.evaluated_depsgraph_get(); me=bpy.data.meshes.new_from_object(o.evaluated_get(dg)); o.modifiers.clear(); o.data=me; return o
def solid_shell(off_out,off_in,sub,n):
    a=ball(sub,off_out,n); b=ball(sub,off_in,n+'in'); boolean(a,b,'DIFFERENCE'); bpy.data.objects.remove(b); return a
def bev(o,w,seg=2,ang=35):
    m=o.modifiers.new('bv','BEVEL'); m.width=w; m.segments=seg; m.limit_method='ANGLE'; m.angle_limit=math.radians(ang); m.harden_normals=False; dg=bpy.context.evaluated_depsgraph_get(); me=bpy.data.meshes.new_from_object(o.evaluated_get(dg)); o.modifiers.clear(); o.data=me; 
    for p in me.polygons: p.use_smooth=True
S=18
port=smoothpoly([(.025,.058),(.30,.060),(.30,-.030),(.075,-.036),(.022,-.004)],.02)
vis=smoothpoly([(-.018,.050),(.045,.080),(.30,.083),(.30,-.040),(.075,-.046),(.020,-.022),(-.018,.012)],.02)
shell=solid_shell(0,-.016,S,'Shell')
cut=prism(port,-.3,.3,'cut'); boolean(shell,cut,'DIFFERENCE')
neck=prism([(-.30,-.118),(-.10,-.118),(.02,-.128),(.115,-.146),(.30,-.150),(.30,-.4),(-.30,-.4)],-.3,.3,'neck'); boolean(shell,neck,'DIFFERENCE')
# chin vents
for sgn in (1,-1):
    v=prism(smoothpoly([(.09,-.074),(.30,-.076),(.30,-.090),(.09,-.088)],.004,3),.012 if sgn>0 else -.056,.056 if sgn>0 else -.012,'v'); boolean(shell,v,'DIFFERENCE'); bpy.data.objects.remove(v)
bev(shell,.0016,2,40)
# rubber edge round the port and the neck
visor=solid_shell(.0060,.0030,S,'Visor'); vc=prism(vis,-.3,.3,'vc'); boolean(visor,vc,'INTERSECT'); bev(visor,.0008,2,40)
inner=solid_shell(-.0165,-.019,10,'Lining')
nk2=prism([(-.30,-.120),(.02,-.130),(.115,-.147),(.30,-.150),(.30,-.4),(-.30,-.4)],-.3,.3,'neck2'); boolean(inner,nk2,'DIFFERENCE')
# dark fill behind the visor (balaclava, eyes in shade)
def tube(path,r,n,seg=8,closed=False):
    bm=bmesh.new(); rings=[]; N=len(path)
    for i,p in enumerate(path):
        a=Vector(path[(i-1)%N] if closed or i>0 else path[0]); b=Vector(path[(i+1)%N] if closed or i<N-1 else path[-1]); t=(b-a).normalized(); u=t.orthogonal().normalized() if i==0 else (rings[-1][1]-t*rings[-1][1].dot(t)).normalized(); w=t.cross(u); rings.append(([bm.verts.new(Vector(p)+(u*math.cos(2*math.pi*k/seg)+w*math.sin(2*math.pi*k/seg))*r) for k in range(seg)],u))
    for i in range(N if closed else N-1):
        A,Bb=rings[i][0],rings[(i+1)%N][0]
        off=0
        if closed and i==N-1: off=min(range(seg),key=lambda o:sum((A[k].co-Bb[(k+o)%seg].co).length for k in range(seg)))
        for k in range(seg): bm.faces.new((A[k],A[(k+1)%seg],Bb[(k+1+off)%seg],Bb[(k+off)%seg]))
    for f in bm.faces: f.smooth=True
    bmesh.ops.recalc_face_normals(bm,faces=bm.faces); return obj(bm,n)
def on_shell(x,z,s,off):
    # the point of the shell at this place of the side view
    lo,hi=0,.2
    for _ in range(40):
        y=(lo+hi)/2; d=Vector((x,y,z)); 
        if d.length<shell_r(d.normalized(),off): lo=y
        else: hi=y
    return (x,s*lo,z)
def port_loop(poly,off,n=120):
    """where the side-view outline meets the shell, both sides, joined over the front"""
    P=[p for p in poly]; pts=[]
    d0=[(x,z) for x,z in P if x<.299]
    return d0
gask=[]
import mathutils
bv=None
# the edge of the port from the mesh itself is hard to walk; the rubber is a thin tube along rays at the outline
top=[];bot=[]
def front_curve(zf,off,a0,a1,n=40):
    out=[]
    for i in range(n+1):
        a=a0+(a1-a0)*i/n; 
        # direction at yaw a whose shell point has height zf
        lo,hi=-1.2,1.2
        for _ in range(40):
            e=(lo+hi)/2; d=Vector((math.cos(a)*math.cos(e),math.sin(a)*math.cos(e),math.sin(e))); 
            if (d*shell_r(d,off)).z<zf(d*shell_r(d,off)): lo=e
            else: hi=e
        out.append(tuple(d*shell_r(d,off)))
    return out
# visor pivots
piv=[]
for s in (1,-1):
    c=Vector(on_shell(.004,.030,s,.0055)); n=Vector((0,s,0)); bm=bmesh.new(); bmesh.ops.create_cone(bm,cap_ends=True,segments=28,radius1=.0135,radius2=.0115,depth=.006); 
    for v in bm.verts: v.co=c+Matrix.Rotation(-s*math.pi/2,3,'X')@v.co+Vector((0,s*.001,0))
    o=obj(bm,'Pivot%d'%s); bev(o,.0012,2,30); piv.append(o)
# neck roll
def ring(z_of,off,r,n):
    pts=[]
    for i in range(72):
        a=2*math.pi*i/72; lo,hi=-1.45,.3
        for _ in range(40):
            e=(lo+hi)/2; d=Vector((math.cos(a)*math.cos(e),math.sin(a)*math.cos(e),math.sin(e))); p=d*shell_r(d,off)
            if p.z<z_of(p.x): lo=e
            else: hi=e
        pts.append(tuple(p))
    return tube(pts,r,n,8,True)
zc=lambda x: float(np.interp(x,[-.30,-.10,.02,.115,.30],[-.118,-.118,-.128,-.146,-.150]))
roll=ring(zc,-.007,.0088,'NeckRoll')
# small top vent and rear spoiler lip
def patch(cx,cz,w,l,h,n,y=0):
    bm=bmesh.new(); bmesh.ops.create_cube(bm,size=1); bmesh.ops.subdivide_edges(bm,edges=bm.edges[:],cuts=5,use_grid_fill=True)
    a0=math.atan2(cz,cx)
    for v in bm.verts:
        u,vv,t=v.co.x*2,v.co.y*2,v.co.z+.5
        taper=(1-.35*max(0,-u)); a=a0+(-u*l/2)/.14; yy=y+vv*w/2*taper; d=Vector((math.cos(a),yy/.14,math.sin(a))).normalized(); prof=(1-u*u*.55)*(1-abs(vv)**4*.35); v.co=d*(shell_r(d,-.002)+t*h*prof)
    for f in bm.faces: f.smooth=True
    o=obj(bm,n); bev(o,.001,2,50); return o
v1=patch(.075,.12,.050,.052,.0085,'VentTop'); v2=patch(-.115,.085,.085,.05,.008,'VentBack')
for n in ('cut','neck','vc','neck2'): bpy.data.objects.remove(bpy.data.objects[n])
for o in sc.objects:
    print(o.name,len(o.data.vertices),sum(len(p.vertices)-2 for p in o.data.polygons),[round(x,3) for x in o.dimensions])
bpy.ops.wm.save_as_mainfile(filepath='/tmp/driver/work/helmet.blend')
