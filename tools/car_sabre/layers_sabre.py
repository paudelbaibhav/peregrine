"""Sabre WRS v1 inner layers: cabin, engine bay, chassis (suspension, drivetrain, exhaust, fuel), trunk and
crash structure. Each piece is its own object in its own collection, so the game can hide a layer (or
use it later for crash and damage models) without touching the outside.

Layout follows the real car type: a turbo flat-four mounted ahead of the front axle with the gearbox and
front differential behind it, a top-mount intercooler fed by the hood scoop, a driveshaft in the tunnel
to a rear differential, MacPherson struts in front, double wishbones at the back, a fuel tank under the
rear seat, and a transverse rear muffler feeding four tips. Sizes are my estimates for this class of car
unless the plan gives them.
"""

import math

import bpy  # noqa: I001
import numpy as np
from mathutils import Vector

H = None   # the builder module (box, lathe, principled, ...), set by build_sabre.py


def mats_extra():
    P = H.principled
    return {
        "carpet": P("Sabre_Carpet", "#151515", 0.95),
        "alu": P("Sabre_Aluminium", "#a3a6ab", 0.35, metal=1.0),
        "cast": P("Sabre_CastMetal", "#5d6064", 0.55, metal=1.0),
        "steel": P("Sabre_DarkSteel", "#2b2d30", 0.5, metal=0.8),
        "crinkle": P("Sabre_CrinkleBlack", "#1a1a1b", 0.62),
        "spring": P("Sabre_Spring", "#b8862b", 0.35, metal=0.3, coat=0.5),
        "exhaust": P("Sabre_Exhaust", "#6e6156", 0.45, metal=1.0),
        "radiator": P("Sabre_Radiator", "#26282a", 0.5, metal=0.7),
        "fluid": P("Sabre_FluidTank", "#d8d3c2", 0.4),
        "battery": P("Sabre_Battery", "#151516", 0.5),
        "leather": P("Sabre_Leather", "#1d1d1f", 0.55),
        "suede": P("Sabre_Suede", "#2a2a2c", 0.95),
        "red_stitch": P("Sabre_RedAccent", "#7c1020", 0.6),
        "rubber": P("Sabre_Rubber", "#111111", 0.85),
        "structure": P("Sabre_StructureSteel", "#5a1018", 0.5),     # body-in-white, painted with the car
        "foam": P("Sabre_CrashFoam", "#3a3f46", 0.9),
    }


def cyl(name, p0, p1, r, mat, coll, segs=20):
    p0, p1 = Vector(p0), Vector(p1)
    d = p1 - p0
    bpy.ops.mesh.primitive_cylinder_add(vertices=segs, radius=r, depth=d.length, location=(p0 + p1) / 2)
    ob = bpy.context.active_object
    ob.name = name
    ob.rotation_euler = d.to_track_quat("Z", "Y").to_euler()
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=False)
    ob.data.materials.append(mat)
    bpy.ops.object.shade_smooth()
    for c in ob.users_collection:
        c.objects.unlink(ob)
    H.link(ob, coll)
    return ob


def spring(name, p0, p1, r, wire, turns, mat, coll):
    p0, p1 = Vector(p0), Vector(p1)
    ax = p1 - p0
    q = ax.to_track_quat("Z", "Y")
    n = int(turns * 16)
    pts = []
    for i in range(n + 1):
        t = i / n
        a = 2 * math.pi * turns * t
        pts.append(p0 + q @ Vector((r * math.cos(a), r * math.sin(a), ax.length * t)))
    cu = bpy.data.curves.new(name, "CURVE")
    cu.dimensions = "3D"
    cu.bevel_depth = wire
    cu.bevel_resolution = 2
    sp = cu.splines.new("POLY")
    sp.points.add(len(pts) - 1)
    for i, p in enumerate(pts):
        sp.points[i].co = (p.x, p.y, p.z, 1)
    ob = bpy.data.objects.new(name, cu)
    H.link(ob, coll)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.select_all(action="DESELECT")
    ob.select_set(True)
    bpy.ops.object.convert(target="MESH")
    ob = bpy.context.active_object
    ob.data.materials.clear()
    ob.data.materials.append(mat)
    return ob


def bar(name, p0, p1, half_w, half_h, mat, coll, bevel=0.004):
    """A rectangular bar (control arm, rail) between two points."""
    p0, p1 = Vector(p0), Vector(p1)
    d = p1 - p0
    ob = H.box(name, (p0 + p1) / 2, (d.length / 2, half_w, half_h), mat, coll, bevel=bevel)
    ob.rotation_euler = d.to_track_quat("X", "Z").to_euler()
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.select_all(action="DESELECT")
    ob.select_set(True)
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=False)
    return ob


def tube(name, pts, r, mat, coll, res=8):
    """A smooth pipe or hose through the given points (a curve with a round bevel, made into a mesh)."""
    cu = bpy.data.curves.new(name, "CURVE")
    cu.dimensions = "3D"
    cu.bevel_depth = r
    cu.bevel_resolution = 3
    cu.use_fill_caps = True
    sp = cu.splines.new("BEZIER")
    sp.bezier_points.add(len(pts) - 1)
    for i, p in enumerate(pts):
        bp = sp.bezier_points[i]
        bp.co = p
        bp.handle_left_type = bp.handle_right_type = "AUTO"
    cu.resolution_u = res
    ob = bpy.data.objects.new(name, cu)
    H.link(ob, coll)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.select_all(action="DESELECT")
    ob.select_set(True)
    bpy.ops.object.convert(target="MESH")
    ob = bpy.context.active_object
    ob.data.materials.clear()
    ob.data.materials.append(mat)
    return ob


def profile(name, pts_xz, y0, y1, mat, coll, bevel=0.0, segs=2):
    """A side profile (x, z points, closed) pushed across from y0 to y1, with rounded edges."""
    n = len(pts_xz)
    verts = [(x, y0, z) for x, z in pts_xz] + [(x, y1, z) for x, z in pts_xz]
    faces = [tuple(range(n))[::-1], tuple(range(n, 2 * n))]
    for i in range(n):
        j = (i + 1) % n
        faces.append((i, j, n + j, n + i))
    ob = H.mesh_object(name, verts, faces, mat, coll)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.select_all(action="DESELECT")
    ob.select_set(True)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.mesh.normals_make_consistent(inside=False)
    bpy.ops.object.mode_set(mode="OBJECT")
    if bevel:
        m = ob.modifiers.new("bevel", "BEVEL")
        m.width = bevel
        m.segments = segs
        m.limit_method = "ANGLE"
        H.apply_all(ob)
    for p in ob.data.polygons:
        p.use_smooth = True
    return ob


def ribs(prefix, c, half, n, axis, mat, coll, gap=0.4):
    """n thin plates side by side inside a box (radiator and intercooler fins, cam cover ribs)."""
    out = []
    for k in range(n):
        t = (k + 0.5) / n * 2 - 1
        cc = list(c)
        hh = list(half)
        cc[axis] = c[axis] + t * half[axis]
        hh[axis] = half[axis] / n * (1 - gap)
        out.append(H.box(f"{prefix}_{k}", tuple(cc), tuple(hh), mat, coll))
    return out


def beam_arc(name, x_mid, half, sweep, z, mat, coll, sign=1, n=8):
    """A bumper beam that follows the bumper's curve: straight bars along an arc, ends swept back."""
    o = []
    pts = []
    for i in range(n + 1):
        t = -1 + 2 * i / n
        pts.append((x_mid - sign * sweep * t * t, t * half, z))
    for i in range(n):
        o.append(bar(f"{name}_{i}", pts[i], pts[i + 1], 0.022, 0.055, mat, coll, bevel=0.006))
    return o


def flat_four(M, coll, xc=1.63, zc=0.44):
    """A turbo flat-four: crankcase, two banks of two opposed cylinders, heads, ribbed cam covers, coil packs,
    oil pan, timing cover with crank and cam pulleys and a belt."""
    B = H.box
    o = []
    o.append(cyl("Sabre_Engine_Crankcase", (xc - 0.22, 0, zc - 0.02), (xc + 0.22, 0, zc - 0.02), 0.15, M["cast"], coll, segs=28))
    o.append(B("Sabre_Engine_OilPan", (xc, 0, zc - 0.17), (0.18, 0.14, 0.04), M["cast"], coll, bevel=0.02))
    for s in (1, -1):
        sf = "L" if s > 0 else "R"
        for k, dx in enumerate((-0.10, 0.10)):
            x = xc + dx + (0.02 if s > 0 else -0.02)      # banks are offset like a real boxer
            o.append(cyl(f"Sabre_Engine_Cyl_{sf}{k}", (x, s * 0.12, zc), (x, s * 0.33, zc), 0.072, M["cast"], coll, segs=24))
        o.append(B(f"Sabre_Engine_Head_{sf}", (xc, s * 0.37, zc), (0.20, 0.04, 0.12), M["alu"], coll, bevel=0.012))
        o.append(B(f"Sabre_Engine_CamCover_{sf}", (xc, s * 0.42, zc + 0.005), (0.19, 0.02, 0.10), M["crinkle"], coll, bevel=0.012))
        o += ribs(f"Sabre_Engine_CoverRib_{sf}", (xc, s * 0.442, zc + 0.005), (0.15, 0.004, 0.08), 6, 0, M["crinkle"], coll, gap=0.6)
        o.append(B(f"Sabre_Engine_CoverPlate_{sf}", (xc, s * 0.447, zc + 0.065), (0.06, 0.002, 0.015), M["badge"], coll))
        for k, dx in enumerate((-0.10, 0.10)):
            o.append(B(f"Sabre_Engine_Coil_{sf}{k}", (xc + dx, s * 0.40, zc + 0.13), (0.02, 0.03, 0.03), M["plastic"], coll, bevel=0.006))
        o.append(cyl(f"Sabre_Engine_CamPulley_{sf}", (xc + 0.25, s * 0.30, zc + 0.05), (xc + 0.275, s * 0.30, zc + 0.05), 0.065, M["steel"], coll, segs=24))
    o.append(profile("Sabre_Engine_TimingCover", [(xc + 0.22, zc - 0.13), (xc + 0.26, zc - 0.13), (xc + 0.26, zc + 0.14), (xc + 0.22, zc + 0.16)],
                     -0.36, 0.36, M["cast"], coll, bevel=0.01))
    o.append(cyl("Sabre_Engine_CrankPulley", (xc + 0.26, 0, zc - 0.08), (xc + 0.29, 0, zc - 0.08), 0.085, M["steel"], coll, segs=28))
    # accessory belt round crank, alternator and compressor
    o.append(tube("Sabre_Engine_Belt", [(xc + 0.285, 0.0, zc - 0.165), (xc + 0.285, 0.30, zc + 0.16), (xc + 0.285, -0.27, zc - 0.10),
                                         (xc + 0.285, 0.0, zc - 0.165)], 0.008, M["rubber"], coll))
    return o


def seat_shaped(y, M, coll, tag):
    """A sport bucket from side profiles: cushion with a raised front, backrest leaning back, tall side
    bolsters, an integrated headrest with a slot, and rails."""
    o = []
    w = 0.25
    cush = [(-0.46, 0.34), (0.02, 0.34), (0.05, 0.38), (0.04, 0.46), (-0.05, 0.47), (-0.40, 0.43), (-0.46, 0.41)]
    o.append(profile(f"Sabre_Seat{tag}_Cushion", cush, y - w * 0.62, y + w * 0.62, M["leather"], coll, bevel=0.02, segs=3))
    for s in (1, -1):
        bol = [(-0.44, 0.38), (0.02, 0.38), (0.03, 0.47), (-0.06, 0.53), (-0.40, 0.50)]
        o.append(profile(f"Sabre_Seat{tag}_CushionBolster{s}", bol, y + s * w * 0.62, y + s * w, M["leather"], coll, bevel=0.018, segs=3))
    back = [(-0.47, 0.42), (-0.40, 0.44), (-0.46, 0.80), (-0.52, 1.05), (-0.60, 1.05), (-0.57, 0.80), (-0.55, 0.43)]
    o.append(profile(f"Sabre_Seat{tag}_Back", back, y - w * 0.62, y + w * 0.62, M["leather"], coll, bevel=0.02, segs=3))
    o.append(profile(f"Sabre_Seat{tag}_BackInsert", [(-0.405, 0.48), (-0.39, 0.48), (-0.445, 0.92), (-0.46, 0.92)],
                     y - w * 0.40, y + w * 0.40, M["suede"], coll))
    o.append(profile(f"Sabre_Seat{tag}_Stripe", [(-0.392, 0.50), (-0.386, 0.50), (-0.44, 0.90), (-0.447, 0.90)],
                     y - 0.018, y + 0.018, M["red_stitch"], coll))
    for s in (1, -1):
        bol = [(-0.50, 0.44), (-0.36, 0.48), (-0.40, 0.86), (-0.50, 0.92), (-0.58, 0.88), (-0.58, 0.46)]
        o.append(profile(f"Sabre_Seat{tag}_BackBolster{s}", bol, y + s * w * 0.62, y + s * w, M["leather"], coll, bevel=0.02, segs=3))
    head = [(-0.52, 1.03), (-0.49, 1.20), (-0.54, 1.25), (-0.62, 1.24), (-0.62, 1.03)]
    o.append(profile(f"Sabre_Seat{tag}_Head", head, y - w * 0.55, y + w * 0.55, M["leather"], coll, bevel=0.025, segs=3))
    o.append(H.box(f"Sabre_Seat{tag}_HeadSlot", (-0.555, y, 1.10), (0.075, 0.05, 0.03), M["trim"], coll, bevel=0.01))
    for s in (1, -1):
        o.append(H.box(f"Sabre_Seat{tag}_Rail{s}", (-0.20, y + s * 0.15, 0.30), (0.30, 0.015, 0.02), M["steel"], coll))
    return o


def seat_front(y, M, coll, tag):
    """A sport bucket seat: cushion and backrest with raised side bolsters, an integrated headrest, rails."""
    obs = []
    B = H.box
    obs.append(B(f"Sabre_Seat{tag}_Cushion", (-0.22, y, 0.395), (0.24, 0.17, 0.055), M["leather"], coll, bevel=0.035))
    obs.append(B(f"Sabre_Seat{tag}_CushionInsert", (-0.22, y, 0.452), (0.2, 0.11, 0.006), M["suede"], coll))
    for s in (1, -1):
        obs.append(B(f"Sabre_Seat{tag}_CushionBolster{s}", (-0.22, y + s * 0.19, 0.43), (0.24, 0.045, 0.075), M["leather"], coll, bevel=0.035))
    rot = (0, math.radians(-13), 0)
    obs.append(B(f"Sabre_Seat{tag}_Back", (-0.50, y, 0.75), (0.055, 0.17, 0.30), M["leather"], coll, bevel=0.035, rot=rot))
    obs.append(B(f"Sabre_Seat{tag}_BackInsert", (-0.445, y, 0.74), (0.006, 0.11, 0.24), M["suede"], coll, rot=rot))
    obs.append(B(f"Sabre_Seat{tag}_Stripe", (-0.442, y, 0.74), (0.006, 0.018, 0.25), M["red_stitch"], coll, rot=rot))
    for s in (1, -1):
        obs.append(B(f"Sabre_Seat{tag}_BackBolster{s}", (-0.49, y + s * 0.19, 0.72), (0.075, 0.045, 0.27), M["leather"], coll, bevel=0.035, rot=rot))
    obs.append(B(f"Sabre_Seat{tag}_Head", (-0.585, y, 1.13), (0.055, 0.13, 0.10), M["leather"], coll, bevel=0.04, rot=rot))
    for s in (1, -1):
        obs.append(B(f"Sabre_Seat{tag}_Rail{s}", (-0.15, y + s * 0.15, 0.30), (0.30, 0.015, 0.02), M["steel"], coll))
    return obs


def cabin(L, M, coll):
    B = H.box
    o = []
    o.append(B("Sabre_CabinFloor", (-0.45, 0, 0.27), (1.32, 0.80, 0.012), M["carpet"], coll))
    o.append(B("Sabre_Tunnel", (-0.25, 0, 0.335), (1.12, 0.12, 0.07), M["carpet"], coll, bevel=0.04))
    o.append(B("Sabre_Firewall", (0.80, 0, 0.55), (0.012, 0.74, 0.27), M["carpet"], coll))
    # dashboard: main body, knee panel, cluster hood, glovebox line, vents, our wide screen
    dash = [(0.70, 0.56), (0.70, 0.93), (0.58, 0.955), (0.42, 0.95), (0.34, 0.90), (0.335, 0.80), (0.38, 0.74),
            (0.42, 0.66), (0.44, 0.56)]
    o.append(profile("Sabre_Dash", dash, -0.74, 0.74, M["leather"], coll, bevel=0.025, segs=3))
    o.append(profile("Sabre_DashTop", [(0.66, 0.94), (0.42, 0.952), (0.40, 0.958), (0.66, 0.948)], -0.72, 0.72, M["suede"], coll))
    o.append(B("Sabre_DashTrim", (0.343, 0, 0.80), (0.004, 0.70, 0.008), M["red_stitch"], coll))
    o.append(B("Sabre_ClusterHood", (0.42, 0.37, 0.965), (0.07, 0.17, 0.035), M["leather"], coll, bevel=0.025))
    o.append(B("Sabre_Cluster", (0.375, 0.37, 0.93), (0.006, 0.15, 0.045), M["screen"], coll, rot=(0, -0.25, 0)))
    o.append(B("Sabre_Screen", (0.33, -0.02, 0.985), (0.008, 0.16, 0.06), M["screen"], coll, bevel=0.004, rot=(0, -0.3, 0)))
    for yv in (0.62, 0.12, -0.16, -0.62):
        o.append(B(f"Sabre_Vent_{yv:+.2f}", (0.338, yv, 0.865), (0.004, 0.055, 0.022), M["trim"], coll))
    o.append(B("Sabre_Glovebox", (0.335, -0.40, 0.74), (0.004, 0.20, 0.06), M["leather"], coll, bevel=0.004))
    # steering: column, wheel rim, three spokes, hub
    o.append(cyl("Sabre_SteeringColumn", (0.62, 0.37, 0.70), (0.30, 0.37, 0.80), 0.035, M["leather"], coll))
    bpy.ops.mesh.primitive_torus_add(major_radius=0.18, minor_radius=0.018, location=(0.24, 0.37, 0.82),
                                     rotation=(0, math.radians(-72), 0), major_segments=48, minor_segments=10)
    sw = bpy.context.active_object
    sw.name = "Sabre_SteeringWheel"
    sw.data.materials.append(M["leather"])
    for c in sw.users_collection:
        c.objects.unlink(sw)
    H.link(sw, coll)
    o.append(sw)
    o.append(B("Sabre_SteeringHub", (0.25, 0.37, 0.82), (0.025, 0.07, 0.06), M["trim"], coll, bevel=0.02, rot=(0, math.radians(18), 0)))
    for a in (0, 180, 270):
        ar = math.radians(a)
        p1 = Vector((0.24, 0.37 + 0.17 * math.cos(ar), 0.82 + 0.17 * math.sin(ar) * 0.95))
        o.append(bar(f"Sabre_SteeringSpoke_{a}", (0.25, 0.37, 0.82), p1, 0.012, 0.008, M["leather"], coll, bevel=0.003))
    o.append(B("Sabre_SteeringMark", (0.226, 0.37, 0.995), (0.004, 0.012, 0.008), M["red_stitch"], coll))
    # pedals: clutch, brake, throttle (manual)
    for k, yv in enumerate((0.47, 0.36, 0.25)):
        o.append(B(f"Sabre_Pedal_{k}", (0.64, yv, 0.38 if k < 2 else 0.34), (0.01, 0.035 if k < 2 else 0.025, 0.04 if k < 2 else 0.07),
                   M["alu"], coll, bevel=0.004, rot=(0, math.radians(-25), 0)))
    # console: gear lever, handbrake, armrest
    o.append(B("Sabre_ConsoleFront", (0.24, 0, 0.58), (0.12, 0.11, 0.16), M["leather"], coll, bevel=0.03))
    o.append(B("Sabre_Console", (-0.12, 0, 0.47), (0.26, 0.11, 0.07), M["leather"], coll, bevel=0.03))
    o.append(B("Sabre_Armrest", (-0.30, 0, 0.58), (0.14, 0.10, 0.04), M["leather"], coll, bevel=0.03))
    o.append(cyl("Sabre_GearLever", (0.08, 0, 0.53), (0.06, 0, 0.66), 0.008, M["alu"], coll))
    o.append(H.ellipsoid("Sabre_GearKnob", (0.06, 0, 0.675), (0.028, 0.028, 0.026), M["leather"], coll=coll))
    o.append(B("Sabre_GearBoot", (0.08, 0, 0.545), (0.05, 0.05, 0.02), M["leather"], coll, bevel=0.015))
    o.append(B("Sabre_Handbrake", (-0.06, 0.06, 0.56), (0.11, 0.015, 0.018), M["leather"], coll, bevel=0.01, rot=(0, math.radians(-12), 0)))
    # seats
    for s in (1, -1):
        o += seat_shaped(s * 0.37, M, coll, "L" if s > 0 else "R")
    o.append(B("Sabre_RearCushion", (-1.17, 0, 0.42), (0.25, 0.64, 0.075), M["leather"], coll, bevel=0.04))
    o.append(B("Sabre_RearBack", (-1.47, 0, 0.75), (0.075, 0.64, 0.29), M["leather"], coll, bevel=0.045, rot=(0, math.radians(-21), 0)))
    for yv in (0.42, 0.0, -0.42):
        o.append(B(f"Sabre_RearHead_{yv:+.2f}", (-1.60, yv, 1.07), (0.04, 0.11, 0.065), M["leather"], coll, bevel=0.03, rot=(0, math.radians(-18), 0)))
    o.append(B("Sabre_ParcelShelf", (-1.80, 0, 1.06), (0.20, 0.62, 0.01), M["carpet"], coll))
    # door trim: armrests, pulls, speakers (on the door's inner skin, about 3 cm in)
    for s in (1, -1):
        for nm, xc in (("F", 0.18), ("R", -0.75)):
            yd = s * (float(L.w(xc)) - 0.115)
            o.append(B(f"Sabre_DoorArmrest_{nm}{'L' if s > 0 else 'R'}", (xc, yd, 0.62), (0.22, 0.035, 0.022), M["leather"], coll, bevel=0.012))
            o.append(B(f"Sabre_DoorPull_{nm}{'L' if s > 0 else 'R'}", (xc + 0.12, yd, 0.75), (0.05, 0.02, 0.012), M["alu"], coll, bevel=0.006))
            o.append(cyl(f"Sabre_DoorSpeaker_{nm}{'L' if s > 0 else 'R'}", (xc + 0.05, yd + s * 0.02, 0.42), (xc + 0.05, yd - s * 0.01, 0.42), 0.075, M["trim"], coll))
    # mirror and visors
    o.append(B("Sabre_RearViewMirror", (0.13, 0, 1.31), (0.018, 0.11, 0.03), M["trim"], coll, bevel=0.012))
    for s in (1, -1):
        o.append(B(f"Sabre_Visor_{'L' if s > 0 else 'R'}", (-0.02, s * 0.34, 1.385), (0.08, 0.16, 0.008), M["suede"], coll, bevel=0.006, rot=(0, math.radians(-8), 0)))
    return o


def engine_bay(L, M, coll):
    B = H.box
    o = []
    # body structure in the bay: cowl, strut towers, aprons, rails, radiator support
    o.append(B("Sabre_Cowl", (0.84, 0, 0.82), (0.04, 0.70, 0.035), M["structure"], coll))
    for s in (1, -1):
        sf = "L" if s > 0 else "R"
        o.append(cyl(f"Sabre_StrutTower_{sf}", (1.30, s * 0.57, 0.55), (1.30, s * 0.57, 0.80), 0.095, M["structure"], coll))
        o.append(B(f"Sabre_Apron_{sf}", (1.68, s * 0.635, 0.56), (0.40, 0.012, 0.20), M["structure"], coll))
        o.append(B(f"Sabre_FrameRail_{sf}", (1.45, s * 0.43, 0.30), (0.66, 0.05, 0.07), M["structure"], coll, bevel=0.01))
        o.append(cyl(f"Sabre_CrashBox_F{sf}", (XF - 0.30, s * 0.43, 0.33), (XF - 0.14, s * 0.43, 0.34), 0.055, M["alu"], coll, segs=8))
    o += beam_arc("Sabre_CrashBeam_Front", XF - 0.12, 0.60, 0.07, 0.35, M["steel"], coll, sign=1)
    o.append(B("Sabre_BumperFoam_Front", (XF - 0.085, 0, 0.35), (0.015, 0.50, 0.05), M["foam"], coll, bevel=0.01))
    o.append(B("Sabre_RadiatorSupport", (2.05, 0, 0.66), (0.02, 0.62, 0.025), M["structure"], coll))
    o.append(B("Sabre_Radiator", (2.03, 0, 0.45), (0.025, 0.55, 0.18), M["radiator"], coll))
    o += ribs("Sabre_RadiatorFin", (2.058, 0, 0.45), (0.004, 0.52, 0.16), 14, 2, M["steel"], coll, gap=0.55)
    o.append(B("Sabre_Condenser", (2.07, 0, 0.45), (0.008, 0.53, 0.17), M["radiator"], coll))
    for s in (1, -1):
        o.append(cyl(f"Sabre_Fan_{'L' if s > 0 else 'R'}", (1.99, s * 0.25, 0.45), (1.97, s * 0.25, 0.45), 0.165, M["plastic"], coll, segs=28))
    o.append(B("Sabre_FanShroud", (1.985, 0, 0.45), (0.012, 0.53, 0.18), M["plastic"], coll))
    # the engine: a turbo flat-four ahead of the front axle (crankcase, two banks, heads, cam covers)
    o += flat_four(M, coll)
    o.append(cyl("Sabre_Engine_Alternator", (1.80, 0.27, 0.66), (1.90, 0.27, 0.66), 0.062, M["alu"], coll))
    o.append(cyl("Sabre_Engine_ACCompressor", (1.78, -0.27, 0.30), (1.90, -0.27, 0.30), 0.06, M["alu"], coll))
    o.append(B("Sabre_Engine_Intake", (1.62, 0, 0.60), (0.14, 0.24, 0.045), M["cast"], coll, bevel=0.015))
    for k, yv in enumerate((-0.18, -0.06, 0.06, 0.18)):
        o.append(cyl(f"Sabre_Engine_Runner_{k}", (1.62, yv, 0.60), (1.62, yv * 1.9, 0.52), 0.022, M["cast"], coll))
    o.append(cyl("Sabre_Engine_ThrottleBody", (1.62, 0, 0.64), (1.50, 0, 0.66), 0.035, M["alu"], coll))
    # top-mount intercooler fed by the hood scoop, with its duct
    o.append(B("Sabre_Intercooler", (1.36, 0, 0.70), (0.15, 0.25, 0.04), M["alu"], coll, bevel=0.006))
    o += ribs("Sabre_IntercoolerFin", (1.36, 0, 0.744), (0.13, 0.23, 0.004), 16, 1, M["radiator"], coll, gap=0.5)
    for s_ in (1, -1):
        o.append(B(f"Sabre_IntercoolerTank_{'L' if s_ > 0 else 'R'}", (1.36, s_ * 0.27, 0.70), (0.15, 0.025, 0.05), M["cast"], coll, bevel=0.012))
    o.append(B("Sabre_ScoopDuct", (1.53, 0, 0.78), (0.06, 0.27, 0.03), M["rubber"], coll, bevel=0.01))
    o.append(tube("Sabre_ChargePipe", [(1.36, -0.27, 0.69), (1.46, -0.20, 0.68), (1.52, -0.05, 0.66), (1.50, 0, 0.66)], 0.03, M["rubber"], coll))
    o.append(tube("Sabre_RadiatorHoseTop", [(2.00, 0.40, 0.58), (1.90, 0.35, 0.60), (1.86, 0.20, 0.56)], 0.02, M["rubber"], coll))
    o.append(tube("Sabre_RadiatorHoseLow", [(2.00, -0.40, 0.32), (1.90, -0.30, 0.30), (1.86, -0.15, 0.34)], 0.02, M["rubber"], coll))
    o.append(tube("Sabre_AirIntakePipe", [(1.86, 0.46, 0.62), (1.72, 0.30, 0.66), (1.40, 0.15, 0.62), (1.30, 0.08, 0.45), (1.24, 0.09, 0.40)], 0.035, M["rubber"], coll))
    # turbo below and behind the engine, downpipe
    o.append(cyl("Sabre_Turbo_Turbine", (1.24, -0.12, 0.34), (1.24, 0.02, 0.34), 0.06, M["exhaust"], coll, segs=24))
    bpy.ops.mesh.primitive_torus_add(major_radius=0.07, minor_radius=0.03, location=(1.24, -0.05, 0.34), rotation=(math.pi / 2, 0, 0))
    vol = bpy.context.active_object
    vol.name = "Sabre_Turbo_Volute"
    vol.data.materials.append(M["exhaust"])
    for c_ in vol.users_collection:
        c_.objects.unlink(vol)
    H.link(vol, coll)
    o.append(vol)
    o.append(cyl("Sabre_Turbo_Compressor", (1.24, 0.02, 0.34), (1.24, 0.09, 0.34), 0.065, M["alu"], coll, segs=24))
    o.append(tube("Sabre_Turbo_Pipe", [(1.24, 0.09, 0.34), (1.24, 0.20, 0.45), (1.30, 0.26, 0.60), (1.36, 0.26, 0.69)], 0.028, M["alu"], coll))
    for s in (1, -1):
        for k, dx in enumerate((-0.10, 0.10)):
            o.append(tube(f"Sabre_Header_{'L' if s > 0 else 'R'}{k}", [(1.63 + dx, s * 0.38, 0.38), (1.63 + dx, s * 0.36, 0.26),
                                                                       (1.45, s * 0.15, 0.24), (1.30, s * 0.03, 0.30)], 0.022, M["exhaust"], coll))
    # gearbox with the front differential, behind the engine
    o.append(cyl("Sabre_Bellhousing", (1.42, 0, 0.42), (1.26, 0, 0.40), 0.20, M["alu"], coll, segs=28))
    o.append(B("Sabre_Gearbox", (0.98, 0, 0.38), (0.28, 0.14, 0.12), M["alu"], coll, bevel=0.03))
    o.append(B("Sabre_FrontDiff", (1.336, 0, 0.30), (0.09, 0.16, 0.08), M["alu"], coll, bevel=0.02))
    # bay accessories
    o.append(B("Sabre_Battery", (1.02, 0.47, 0.67), (0.12, 0.085, 0.09), M["battery"], coll, bevel=0.008))
    o.append(B("Sabre_AirBox", (1.86, 0.46, 0.68), (0.12, 0.10, 0.07), M["plastic"], coll, bevel=0.02))
    o.append(B("Sabre_CoolantTank", (1.92, -0.46, 0.68), (0.07, 0.06, 0.07), M["fluid"], coll, bevel=0.02))
    o.append(B("Sabre_WasherTank", (1.80, -0.50, 0.62), (0.08, 0.06, 0.09), M["fluid"], coll, bevel=0.02))
    o.append(cyl("Sabre_BrakeBooster", (0.88, 0.40, 0.64), (1.02, 0.40, 0.64), 0.11, M["steel"], coll, segs=28))
    o.append(cyl("Sabre_MasterCylinder", (1.02, 0.40, 0.64), (1.16, 0.40, 0.64), 0.03, M["alu"], coll))
    o.append(B("Sabre_BrakeFluid", (1.10, 0.40, 0.69), (0.03, 0.04, 0.025), M["fluid"], coll))
    o.append(B("Sabre_FuseBox", (1.20, -0.47, 0.68), (0.09, 0.06, 0.06), M["plastic"], coll, bevel=0.01))
    return o


def chassis(L, M, coll):
    """Suspension, drivetrain, exhaust and fuel tank."""
    B = H.box
    c = L.c
    o = []
    R = c["tyre_d"] / 2
    xf, xr = c["WB"] / 2, -c["WB"] / 2
    # front: subframe, lower arms, struts, half shafts, steering rack, anti-roll bar
    o.append(B("Sabre_SubframeFront", (1.38, 0, 0.20), (0.12, 0.48, 0.035), M["steel"], coll, bevel=0.01))
    o.append(cyl("Sabre_SteeringRack", (1.18, -0.42, 0.26), (1.18, 0.42, 0.26), 0.03, M["alu"], coll))
    o.append(cyl("Sabre_AntiRollBarFront", (1.55, -0.58, 0.22), (1.55, 0.58, 0.22), 0.012, M["steel"], coll))
    for s in (1, -1):
        sf = "L" if s > 0 else "R"
        hub_y = s * (c["track_f"] / 2 - 0.08)
        o.append(bar(f"Sabre_FrontArmA_{sf}", (1.45, s * 0.42, 0.20), (xf, hub_y, 0.20), 0.025, 0.012, M["steel"], coll))
        o.append(bar(f"Sabre_FrontArmB_{sf}", (1.15, s * 0.42, 0.20), (xf, hub_y, 0.20), 0.025, 0.012, M["steel"], coll))
        o.append(B(f"Sabre_Knuckle_F{sf}", (xf, hub_y, R), (0.05, 0.03, 0.12), M["cast"], coll, bevel=0.01))
        o.append(cyl(f"Sabre_TieRod_{sf}", (1.18, s * 0.42, 0.26), (xf - 0.12, hub_y, 0.27), 0.012, M["steel"], coll))
        o.append(cyl(f"Sabre_StrutDamper_F{sf}", (1.30, s * 0.57, 0.80), (xf, hub_y + s * 0.0, R + 0.08), 0.028, M["steel"], coll))
        top = Vector((1.30, s * 0.57, 0.78))
        low = Vector((xf, hub_y, R + 0.08)).lerp(top, 0.25)
        o.append(spring(f"Sabre_Spring_F{sf}", low, top, 0.065, 0.011, 5, M["spring"], coll))
        o.append(cyl(f"Sabre_HalfShaft_F{sf}", (xf, s * 0.16, R), (xf, hub_y, R), 0.022, M["steel"], coll))
    # driveshaft in the tunnel, rear differential, rear half shafts
    o.append(cyl("Sabre_Driveshaft", (0.70, 0, 0.31), (xr + 0.14, 0, 0.30), 0.038, M["steel"], coll))
    o.append(B("Sabre_RearDiff", (xr, 0, 0.30), (0.13, 0.14, 0.11), M["cast"], coll, bevel=0.03))
    o.append(cyl("Sabre_RearDiffCover", (xr - 0.13, 0, 0.30), (xr - 0.16, 0, 0.30), 0.10, M["cast"], coll))
    o.append(B("Sabre_SubframeRear", (xr + 0.02, 0, 0.21), (0.16, 0.55, 0.035), M["steel"], coll, bevel=0.01))
    o.append(cyl("Sabre_AntiRollBarRear", (xr - 0.18, -0.55, 0.24), (xr - 0.18, 0.55, 0.24), 0.01, M["steel"], coll))
    for s in (1, -1):
        sf = "L" if s > 0 else "R"
        hub_y = s * (c["track_r"] / 2 - 0.08)
        o.append(cyl(f"Sabre_HalfShaft_R{sf}", (xr, s * 0.14, R), (xr, hub_y, R), 0.022, M["steel"], coll))
        o.append(B(f"Sabre_Knuckle_R{sf}", (xr, hub_y, R), (0.06, 0.03, 0.11), M["cast"], coll, bevel=0.01))
        o.append(bar(f"Sabre_RearLowerArm_{sf}", (xr + 0.02, s * 0.30, 0.20), (xr, hub_y, 0.21), 0.03, 0.012, M["steel"], coll))
        o.append(bar(f"Sabre_RearUpperArm_{sf}", (xr + 0.05, s * 0.42, 0.50), (xr, hub_y, 0.47), 0.02, 0.01, M["steel"], coll))
        o.append(bar(f"Sabre_RearToeLink_{sf}", (xr - 0.12, s * 0.32, 0.24), (xr - 0.06, hub_y, 0.24), 0.01, 0.008, M["steel"], coll))
        top = Vector((xr + 0.12, s * 0.58, 0.72))
        low = Vector((xr + 0.06, s * 0.66, 0.24))
        o.append(cyl(f"Sabre_Damper_R{sf}", low, top, 0.026, M["steel"], coll))
        o.append(spring(f"Sabre_Spring_R{sf}", low.lerp(top, 0.2), top, 0.06, 0.010, 5, M["spring"], coll))
    # fuel tank under the rear seat, filler neck to the right rear wheel well
    o.append(B("Sabre_FuelTank", (-1.02, 0, 0.205), (0.23, 0.46, 0.055), M["steel"], coll, bevel=0.025))
    o.append(cyl("Sabre_FillerNeck", (-1.15, -0.40, 0.24), (-1.70, -0.78, 0.80), 0.022, M["rubber"], coll))
    # exhaust: downpipe, mid pipe beside the tunnel, resonator, transverse muffler, pipes to four tips
    o.append(tube("Sabre_ExhaustFront", [(1.24, -0.12, 0.30), (1.10, -0.16, 0.22), (0.80, -0.19, 0.20), (0.40, -0.19, 0.20), (-0.10, -0.19, 0.20)],
                  0.032, M["exhaust"], coll))
    o.append(cyl("Sabre_Resonator", (-0.10, -0.19, 0.20), (-0.55, -0.19, 0.20), 0.06, M["exhaust"], coll, segs=24))
    o.append(tube("Sabre_ExhaustRear", [(-0.55, -0.19, 0.20), (-0.90, -0.21, 0.21), (-1.20, -0.25, 0.23), (-1.60, -0.27, 0.24), (-1.98, -0.27, 0.25)],
                  0.032, M["exhaust"], coll))
    o.append(B("Sabre_Muffler", (-2.06, 0, 0.265), (0.075, 0.56, 0.06), M["exhaust"], coll, bevel=0.03))
    o.append(cyl("Sabre_MufflerFeed", (-1.95, -0.27, 0.25), (-1.99, -0.27, 0.25), 0.032, M["exhaust"], coll))
    xt = XT
    for s in (1, -1):
        for dy in (0.42, 0.53):
            o.append(tube(f"Sabre_TipPipe_{'L' if s > 0 else 'R'}{int(dy * 100)}", [(-2.12, s * 0.475, 0.27), (-2.15, s * dy, 0.29), (xt + 0.20, s * dy, 0.30)], 0.024, M["exhaust"], coll))
            o.append(B(f"Sabre_ExhaustHanger_{'L' if s > 0 else 'R'}{int(dy * 100)}", (-2.15, s * dy, 0.34), (0.008, 0.008, 0.035), M["rubber"], coll))
    return o


def trunk(L, M, coll, xt):
    B = H.box
    o = []
    o.append(B("Sabre_TrunkFloor", (-1.98, 0, 0.42), (0.30, 0.62, 0.01), M["carpet"], coll))
    o.append(B("Sabre_SpareWell", (-1.96, 0, 0.375), (0.24, 0.31, 0.045), M["structure"], coll, bevel=0.02))
    sp = H.lathe("Sabre_SpareTyre", [(0.16, -0.06), (0.27, -0.06), (0.29, -0.03), (0.29, 0.03), (0.27, 0.06), (0.16, 0.06)],
                 M["tyre"], segs=40, coll=coll)
    sp.rotation_euler = (math.pi / 2, 0, 0)
    sp.location = (-1.96, 0, 0.395)
    o.append(sp)
    sr = H.lathe("Sabre_SpareRim", [(0.0, 0.03), (0.16, 0.03), (0.16, -0.05)], M["steel"], segs=40, coll=coll)
    sr.rotation_euler = (math.pi / 2, 0, 0)
    sr.location = (-1.96, 0, 0.395)
    o.append(sr)
    for s in (1, -1):
        o.append(B(f"Sabre_TrunkSide_{'L' if s > 0 else 'R'}", (-2.0, s * 0.66, 0.62), (0.28, 0.012, 0.20), M["carpet"], coll))
    o.append(B("Sabre_TrunkBackWall", (-2.28, 0, 0.62), (0.012, 0.62, 0.20), M["carpet"], coll))
    o.append(B("Sabre_TrunkBulkhead", (-1.70, 0, 0.72), (0.012, 0.64, 0.30), M["carpet"], coll))
    for s in (1, -1):
        o.append(bar(f"Sabre_TrunkHinge_{'L' if s > 0 else 'R'}", (-1.98, s * 0.55, 1.03), (-2.10, s * 0.55, 0.90), 0.01, 0.006, M["steel"], coll))
    # rear crash beam behind the bumper cover, crash boxes, rear rails
    o += beam_arc("Sabre_CrashBeam_Rear", xt + 0.075, 0.66, -0.07, 0.53, M["alu"], coll, sign=1)
    o.append(B("Sabre_BumperFoam_Rear", (xt + 0.045, 0, 0.53), (0.012, 0.58, 0.045), M["foam"], coll, bevel=0.008))
    # trunk details: tie-down loops, a tool tray in the spare well, the lid's latch and striker, a lamp
    for k, (xx, yy) in enumerate(((-1.78, 0.55), (-1.78, -0.55), (-2.20, 0.55), (-2.20, -0.55))):
        bpy.ops.mesh.primitive_torus_add(major_radius=0.02, minor_radius=0.004, location=(xx, yy, 0.43), rotation=(0, math.pi / 2, 0))
        lp = bpy.context.active_object
        lp.name = f"Sabre_TieDown_{k}"
        lp.data.materials.append(M["steel"])
        for c_ in lp.users_collection:
            c_.objects.unlink(lp)
        H.link(lp, coll)
        o.append(lp)
    o.append(B("Sabre_ToolTray", (-1.96, 0.0, 0.405), (0.08, 0.20, 0.02), M["plastic"], coll, bevel=0.006))
    o.append(B("Sabre_TrunkStriker", (xt + 0.10, 0, 0.88), (0.012, 0.03, 0.012), M["steel"], coll))
    o.append(B("Sabre_TrunkLamp", (-2.0, 0.60, 0.98), (0.03, 0.01, 0.012), M["fluid"], coll))
    # lid inner frame: two ribs across, one along the middle
    for k, xx in enumerate((-2.06, -2.20)):
        o.append(B(f"Sabre_LidRib_{k}", (xx, 0, 1.03 - 0.01 * k), (0.02, 0.52, 0.012), M["structure"], coll))
    o.append(B("Sabre_LidRibMid", (-2.13, 0, 1.025), (0.11, 0.02, 0.012), M["structure"], coll))
    for s in (1, -1):
        sf = "L" if s > 0 else "R"
        o.append(B(f"Sabre_CrashBox_R{sf}", (xt + 0.15, s * 0.47, 0.53), (0.06, 0.045, 0.045), M["alu"], coll, bevel=0.006))
        o.append(B(f"Sabre_RearRail_{sf}", (-1.85, s * 0.47, 0.45), (0.33, 0.04, 0.05), M["structure"], coll, bevel=0.008))
    return o


def structure(L, M, coll):
    B = H.box
    o = []
    for s in (1, -1):
        sf = "L" if s > 0 else "R"
        o.append(B(f"Sabre_Rocker_{sf}", (-0.20, s * 0.71, 0.215), (0.95, 0.05, 0.055), M["structure"], coll, bevel=0.01))
        o.append(B(f"Sabre_DoorBeam_F{sf}", (0.25, s * (float(L.w(0.25)) - 0.07), 0.50), (0.42, 0.015, 0.025), M["steel"], coll))
        o.append(B(f"Sabre_DoorBeam_R{sf}", (-0.72, s * (float(L.w(-0.72)) - 0.07), 0.50), (0.34, 0.015, 0.025), M["steel"], coll))
    for k, xv in enumerate((0.55, -0.30, -0.85)):
        o.append(B(f"Sabre_FloorCrossMember_{k}", (xv, 0, 0.25), (0.035, 0.74, 0.03), M["structure"], coll))
    return o


XF = 2.27
XT = -2.4


def build_layers(L, panels, mats, colls):
    global XF, XT
    fb = panels.get("Bumper_Front")
    if fb is not None:
        XF = max((fb.matrix_world @ v.co).x for v in fb.data.vertices)
    M = dict(mats)
    M.update(mats_extra())
    xt = None
    rb = panels.get("Bumper_Rear")
    if rb is not None:
        xt = min((rb.matrix_world @ v.co).x for v in rb.data.vertices)
    xt = xt if xt is not None else L.c["x_tail"] - 0.07
    XT = xt
    out = []
    out += cabin(L, M, colls["Cabin"])
    out += engine_bay(L, M, colls["EngineBay"])
    out += chassis(L, M, colls["Chassis"])
    out += trunk(L, M, colls["Trunk"], xt)
    out += structure(L, M, colls["Structure"])
    return out
