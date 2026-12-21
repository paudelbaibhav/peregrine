# The rock kit for boulder lines, outcrops and forest edges (whole-map plan, step 6), from his Poly Haven models in 4k/
# (CC0 scans). Each is cut down in Blender to a near version (~1,600 triangles) and a far one (~240), its foot set at
# z = 0 and centred, and saved without materials: the game paints every rock with the kit's own rock textures, read
# from the three sides (roadmat.js), so one material draws them all. Writes edges/rocks/<name>.glb and rocks.json.
#   python3 -I tools/edges/make_rock_kit.py
import os, sys, json, zipfile, tempfile, glob
import bpy, bmesh
from mathutils import Vector
here = os.path.dirname(os.path.abspath(__file__)); root = os.path.dirname(os.path.dirname(here))
OUT = os.path.join(root, 'edges', 'rocks'); os.makedirs(OUT, exist_ok=True)
# name: (zip in 4k/, what it is for)
KIT = {
    'boulder_a': ('namaqualand_boulder_02_4k.gltf.zip', 'boulder'), 'boulder_b': ('namaqualand_boulder_03_4k.gltf.zip', 'boulder'),
    'boulder_c': ('namaqualand_boulder_04_4k.gltf.zip', 'boulder'), 'debris': ('bark_debris_01_4k.gltf.zip', 'log'),
    # (rock_08, rock_boulder_cracked, coast_land_rocks_01 and the other small zips came as texture previews, a ball or
    #  a plane with no textures, not rock scans: left out; turned and stretched, the three boulders give the variety)
}
NEAR, FAR = 1600, 240
out = {}
for name, (zname, kind) in KIT.items():
    bpy.ops.wm.read_homefile(use_empty=True)
    tmp = tempfile.mkdtemp(); zipfile.ZipFile(os.path.join(root, '4k', zname)).extractall(tmp)
    gl = glob.glob(os.path.join(tmp, '*.gltf'))[0]
    bpy.ops.import_scene.gltf(filepath=gl)
    objs = [o for o in bpy.context.scene.objects if o.type == 'MESH']
    for o in bpy.context.scene.objects: o.select_set(o in objs)
    bpy.context.view_layer.objects.active = objs[0]
    if len(objs) > 1: bpy.ops.object.join()
    ob = bpy.context.view_layer.objects.active
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    # foot at z = 0 (Blender z up), centred in x and y
    vs = [ob.matrix_world @ v.co for v in ob.data.vertices]
    mn = Vector((min(v.x for v in vs), min(v.y for v in vs), min(v.z for v in vs))); mx = Vector((max(v.x for v in vs), max(v.y for v in vs), max(v.z for v in vs)))
    ob.location -= Vector(((mn.x + mx.x) / 2, (mn.y + mx.y) / 2, mn.z)); bpy.ops.object.transform_apply(location=True)
    tris0 = sum(len(p.vertices) - 2 for p in ob.data.polygons)
    ob.data.materials.clear()
    res = {}
    for lod, want in (('near', NEAR), ('far', FAR)):
        c = ob.copy(); c.data = ob.data.copy(); bpy.context.scene.collection.objects.link(c)
        m = c.modifiers.new('dec', 'DECIMATE'); m.ratio = min(1.0, want / max(tris0, 1))
        for o in bpy.context.scene.objects: o.select_set(o == c)
        bpy.context.view_layer.objects.active = c; bpy.ops.object.modifier_apply(modifier='dec')
        c.name = f'{name}_{lod}'
        res[lod] = sum(len(p.vertices) - 2 for p in c.data.polygons)
    bpy.data.objects.remove(ob)
    for o in bpy.context.scene.objects: o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, f'{name}.glb'), export_format='GLB', export_materials='NONE',
        export_texcoords=True, export_normals=True, use_selection=True, export_yup=True)
    size = mx - mn
    out[name] = {'kind': kind, 'size': [round(size.x, 3), round(size.y, 3), round(size.z, 3)], 'tris': res, 'source': zname.split('_4k')[0]}
    print(name, out[name], flush=True)
json.dump({'note': 'Made by tools/edges/make_rock_kit.py from his Poly Haven models (CC0) in 4k/. Sizes in metres (x, y, height).', 'rocks': out}, open(os.path.join(OUT, 'rocks.json'), 'w'), indent=1)
