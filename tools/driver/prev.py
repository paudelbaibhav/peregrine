import bpy,sys,pickle,numpy as np,math
from mathutils import Vector
from rig import *
KEEP2='^(Cabin_(?!Roof|Visor)|Gear_|Handbrake|Pedal_|Seat_L|Steer_|Stalk|Meter|Screen|Needle)'
def scene(cabin=True):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    if cabin:
        bpy.ops.import_scene.gltf(filepath="/tmp/driver/sabre_wrs_v2.glb")
        keep=__import__('re').compile(KEEP2)
        for o in list(bpy.data.objects):
            if o.type=='MESH' and not keep.search(o.name): bpy.data.objects.remove(o)
        bpy.context.view_layer.update(); shift_seat()
def shift_seat():
    for o in bpy.data.objects:
        if C.get('seat_shift') and 'Seat_L' in o.name: o.location=o.matrix_world.translation*0+o.location; o.matrix_world=__import__('mathutils').Matrix.Translation((C['seat_shift'],0,0))@o.matrix_world
def mesh(name,v,f,color=(.8,.55,.42),rough=.6,smooth=True):
    me=bpy.data.meshes.new(name); me.from_pydata([tuple(map(float,x)) for x in v],[],[list(map(int,x)) for x in f]); me.update()
    o=bpy.data.objects.new(name,me); bpy.context.scene.collection.objects.link(o)
    if smooth: me.shade_smooth()
    m=bpy.data.materials.new(name); m.use_nodes=True; b=m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value=(*color,1); b.inputs['Roughness'].default_value=rough; me.materials.append(m); return o
def render(out,eye,target,fov=50,res=(900,700),samples=24,light=1.0):
    sc=bpy.context.scene; sc.render.engine='CYCLES'; sc.cycles.device='CPU'; sc.cycles.samples=samples; sc.cycles.use_denoising=True; sc.cycles.max_bounces=5
    cd=bpy.data.cameras.new('c'); c=bpy.data.objects.new('c',cd); sc.collection.objects.link(c); c.location=eye; c.rotation_euler=(Vector(target)-Vector(eye)).to_track_quat('-Z','Y').to_euler(); cd.angle=math.radians(fov); cd.clip_start=.01; sc.camera=c
    if not sc.world:
        w=bpy.data.worlds.new('w'); sc.world=w; w.use_nodes=True; w.node_tree.nodes['Background'].inputs[0].default_value=(.75,.85,1,1); w.node_tree.nodes['Background'].inputs[1].default_value=.7*light
        l=bpy.data.lights.new('s','SUN'); l.energy=3*light; l.angle=.05; lo=bpy.data.objects.new('s',l); lo.rotation_euler=(math.radians(35),math.radians(-30),0); sc.collection.objects.link(lo)
    sc.view_settings.view_transform='AgX'; sc.render.resolution_x,sc.render.resolution_y=res; sc.render.filepath=out; sc.render.image_settings.file_format='JPEG'; bpy.ops.render.render(write_still=True)
