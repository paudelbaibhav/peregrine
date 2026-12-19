"""Open the built car_v3 .blend, give every material a plain glTF-friendly version, apply modifiers, export GLB.
Run: python export_car2.py <in.blend> <out.glb>
"""
import sys, bpy
src, out = sys.argv[1], sys.argv[2]
bpy.ops.wm.open_mainfile(filepath=src)

def srgb(h):
    h = h.lstrip('#'); c = [int(h[i:i+2], 16) / 255 for i in (0, 2, 4)]
    return tuple(((x + 0.055) / 1.055) ** 2.4 if x > 0.04045 else x / 12.92 for x in c) + (1.0,)

# name -> (hex colour, roughness, metallic, coat, alpha, emission)
LOOK = {
    "OBE_Car_Body": ("#0c2c66", 0.26, 0.0, 1.0, 1, None), "OBE_Car_Paint": ("#0c2c66", 0.26, 0.0, 1.0, 1, None),
    "OBE_Car_Jamb": ("#0a1f48", 0.5, 0.0, 0, 1, None), "OBE_Car_Glass": ("#0b0e12", 0.03, 0.0, 0, 0.45, None),
    "OBE_Car_Tyre": ("#141414", 0.85, 0.0, 0, 1, None), "OBE_Car_Rim": ("#a4a8ae", 0.22, 1.0, 0, 1, None),
    "OBE_Car_Disc": ("#6d6d6d", 0.45, 1.0, 0, 1, None), "OBE_Car_Caliper": ("#c8a018", 0.3, 0.0, 0.8, 1, None),
    "OBE_Car_Chrome": ("#d9d9db", 0.06, 1.0, 0, 1, None), "OBE_Car_MirrorGlass": ("#e6e6e6", 0.02, 1.0, 0, 1, None),
    "OBE_Car_Trim": ("#101012", 0.3, 0.0, 0, 1, None), "OBE_Car_Liner": ("#0b0b0b", 0.8, 0.0, 0, 1, None),
    "OBE_Car_Handle": ("#d9d9db", 0.1, 1.0, 0, 1, None), "OBE_Car_Marker": ("#f3f1ec", 0.6, 0.0, 0, 1, None),
    "OBE_Car_LensRed_tail": ("#8a0a0a", 0.05, 0.0, 0, 1, "#ff1a1a"), "OBE_Car_Lens_head": ("#dfe6ee", 0.05, 0.0, 0, 1, "#fff6e0"),
    "OBE_Car_Leather": ("#7a3e1d", 0.5, 0.0, 0, 1, None), "OBE_Car_Alcantara": ("#1a1a1a", 0.9, 0.0, 0, 1, None),
    "OBE_Car_Dash": ("#151515", 0.6, 0.0, 0, 1, None), "OBE_Car_Interior": ("#1c1c1c", 0.7, 0.0, 0, 1, None),
}
for m in bpy.data.materials:
    if m.name not in LOOK:
        continue
    col, rough, metal, coat, alpha, emit = LOOK[m.name]
    m.use_nodes = True
    nt = m.node_tree; nt.nodes.clear()
    bs = nt.nodes.new("ShaderNodeBsdfPrincipled"); o = nt.nodes.new("ShaderNodeOutputMaterial")
    nt.links.new(bs.outputs[0], o.inputs[0])
    bs.inputs["Base Color"].default_value = srgb(col)
    bs.inputs["Roughness"].default_value = rough
    bs.inputs["Metallic"].default_value = metal
    bs.inputs["Coat Weight"].default_value = coat
    bs.inputs["Coat Roughness"].default_value = 0.03
    bs.inputs["Alpha"].default_value = alpha
    if emit:
        bs.inputs["Emission Color"].default_value = srgb(emit); bs.inputs["Emission Strength"].default_value = 0.0
    if alpha < 1:
        m.surface_render_method = "BLENDED"

DECIMATE = {"Car_Shell": 0.18, "Car_Glass": 0.3, "Car_Bonnet": 0.35, "Car_Boot": 0.35, "Car_Door_L": 0.5, "Car_Door_R": 0.5, "Car_Lens_tail": 0.5}
for name, ratio in DECIMATE.items():
    ob = bpy.data.objects.get(name)
    if ob:
        d = ob.modifiers.new("game_lod", "DECIMATE"); d.ratio = ratio; d.use_collapse_triangulate = True
tris = 0
dg = bpy.context.evaluated_depsgraph_get()
for ob in bpy.data.objects:
    if ob.type == "MESH":
        me = ob.evaluated_get(dg).to_mesh(); tris += sum(len(p.vertices) - 2 for p in me.polygons); ob.evaluated_get(dg).to_mesh_clear()
print("TRIS", tris)
bpy.ops.export_scene.gltf(filepath=out, export_format="GLB", export_apply=True, export_yup=True)
print("OK")
