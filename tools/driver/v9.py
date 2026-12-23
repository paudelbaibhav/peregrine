import bpy,sys,json,numpy as np,math,re
from mathutils import Matrix,Vector
name,view=sys.argv[1],sys.argv[2]; P=json.load(open('/tmp/driver/js/poses.json'))[name]
import prev; from prev import render,C
bpy.ops.wm.open_mainfile(filepath='/tmp/driver/work/driver.blend')
Q=Matrix(((1,0,0,0),(0,0,-1,0),(0,1,0,0),(0,0,0,1)))   # game -> blender
ao=bpy.data.objects['Driver']; 
for n,g in P['G'].items():
    G=Q@Matrix([g[i::4] for i in range(4)])@Q.inverted(); pb=ao.pose.bones[n]; pb.matrix=G@ao.data.bones[n].matrix_local; bpy.context.view_layer.update()
before=set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath="/tmp/driver/sabre_wrs_v2.glb"); keep=re.compile('Steer|Gear|Pedal|SeatL|Console|Firewall|CabinFloor|Dash|Cluster|Handbrake|Tunnel|Vent')
bpy.context.view_layer.update()
for o in list(bpy.data.objects):
    if o in before: continue
    if o.type=='MESH' and (not keep.search(o.name) or 'Mark' in o.name): bpy.data.objects.remove(o)
bpy.context.view_layer.update(); prev.shift_seat()
wc=Vector(C['wheel']['centre']); W=Matrix.Translation(wc)@Matrix.Rotation(P['wheel'],4,Vector(C['wheel']['axis']))@Matrix.Translation(-wc); k=P['knob']; K=Matrix.Translation(Vector((k[0],-k[2],k[1])))
for o in bpy.data.objects:
    if re.search('SteeringWheel|SteeringSpoke|SteeringHub',o.name): o.matrix_world=W@o.matrix_world
    if re.search('GearKnob|GearLever',o.name): o.matrix_world=K@o.matrix_world
bpy.data.objects['Driver_Far'].hide_render=True
fp=view in('eye','hand'); bpy.data.objects['Driver_Helmet'].hide_render=fp
e=(-.198,.37,1.216); S=(900,900)
if view=='eye': render(f'/tmp/p_{name}_{view}.jpg',(e[0]+.03,e[1],e[2]),(.5,.33,.78),76,S,20)
if view=='side': render(f'/tmp/p_{name}_{view}.jpg',(.55,-.95,1.35),(-.08,.28,.82),42,S,20)
if view=='hand': render(f'/tmp/p_{name}_{view}.jpg',(-.16,.24,1.08),(.06,-.0,.68),40,S,20)
if view=='front': render(f'/tmp/p_{name}_{view}.jpg',(.80,1.05,1.3),(-.12,.37,.86),40,S,20)
