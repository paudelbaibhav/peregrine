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
    o.append(B("Sabre_Dash", (0.50, 0, 0.84), (0.16, 0.74, 0.09), M["leather"], coll, bevel=0.045))
    o.append(B("Sabre_DashTop", (0.55, 0, 0.92), (0.14, 0.72, 0.022), M["suede"], coll, bevel=0.018))
    o.append(B("Sabre_DashKnee", (0.56, 0, 0.66), (0.12, 0.70, 0.10), M["carpet"], coll, bevel=0.03))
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
        o += seat_front(s * 0.37, M, coll, "L" if s > 0 else "R")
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
        o.append(B(f"Sabre_CrashBox_F{sf}", (XF - 0.19, s * 0.43, 0.33), (0.05, 0.05, 0.055), M["alu"], coll, bevel=0.006))
    o.append(B("Sabre_CrashBeam_Front", (XF - 0.12, 0, 0.35), (0.02, 0.56, 0.055), M["steel"], coll, bevel=0.008))
    o.append(B("Sabre_BumperFoam_Front", (XF - 0.085, 0, 0.35), (0.015, 0.50, 0.05), M["foam"], coll, bevel=0.01))
    o.append(B("Sabre_RadiatorSupport", (2.05, 0, 0.66), (0.02, 0.62, 0.025), M["structure"], coll))
    o.append(B("Sabre_Radiator", (2.03, 0, 0.45), (0.025, 0.55, 0.18), M["radiator"], coll))
    o.append(B("Sabre_Condenser", (2.07, 0, 0.45), (0.008, 0.53, 0.17), M["radiator"], coll))
    for s in (1, -1):
        o.append(cyl(f"Sabre_Fan_{'L' if s > 0 else 'R'}", (1.99, s * 0.25, 0.45), (1.97, s * 0.25, 0.45), 0.165, M["plastic"], coll, segs=28))
    o.append(B("Sabre_FanShroud", (1.985, 0, 0.45), (0.012, 0.53, 0.18), M["plastic"], coll))
    # the engine: a turbo flat-four ahead of the front axle (crankcase, two banks, heads, cam covers)
    o.append(B("Sabre_Engine_Crankcase", (1.63, 0, 0.42), (0.21, 0.19, 0.13), M["cast"], coll, bevel=0.015))
    for s in (1, -1):
        sf = "L" if s > 0 else "R"
        o.append(B(f"Sabre_Engine_Bank_{sf}", (1.63, s * 0.265, 0.44), (0.19, 0.08, 0.115), M["cast"], coll, bevel=0.012))
        o.append(B(f"Sabre_Engine_Head_{sf}", (1.63, s * 0.375, 0.445), (0.18, 0.035, 0.13), M["alu"], coll, bevel=0.01))
        o.append(B(f"Sabre_Engine_CamCover_{sf}", (1.63, s * 0.425, 0.45), (0.17, 0.02, 0.11), M["crinkle"], coll, bevel=0.012))
        o.append(B(f"Sabre_Engine_CoverPlate_{sf}", (1.63, s * 0.447, 0.45), (0.07, 0.003, 0.025), M["badge"], coll))
    o.append(B("Sabre_Engine_TimingCover", (1.86, 0, 0.47), (0.025, 0.30, 0.16), M["cast"], coll, bevel=0.012))
    o.append(cyl("Sabre_Engine_CrankPulley", (1.885, 0, 0.36), (1.91, 0, 0.36), 0.08, M["steel"], coll, segs=28))
    o.append(cyl("Sabre_Engine_Alternator", (1.80, 0.27, 0.66), (1.90, 0.27, 0.66), 0.062, M["alu"], coll))
    o.append(cyl("Sabre_Engine_ACCompressor", (1.78, -0.27, 0.30), (1.90, -0.27, 0.30), 0.06, M["alu"], coll))
    o.append(B("Sabre_Engine_Intake", (1.62, 0, 0.60), (0.14, 0.24, 0.045), M["cast"], coll, bevel=0.015))
    for k, yv in enumerate((-0.18, -0.06, 0.06, 0.18)):
        o.append(cyl(f"Sabre_Engine_Runner_{k}", (1.62, yv, 0.60), (1.62, yv * 1.9, 0.52), 0.022, M["cast"], coll))
    o.append(cyl("Sabre_Engine_ThrottleBody", (1.62, 0, 0.64), (1.50, 0, 0.66), 0.035, M["alu"], coll))
    # top-mount intercooler fed by the hood scoop, with its duct
    o.append(B("Sabre_Intercooler", (1.36, 0, 0.70), (0.15, 0.25, 0.04), M["alu"], coll, bevel=0.006))
    o.append(B("Sabre_IntercoolerCore", (1.36, 0, 0.742), (0.13, 0.23, 0.003), M["radiator"], coll))
    o.append(B("Sabre_ScoopDuct", (1.53, 0, 0.78), (0.06, 0.27, 0.03), M["rubber"], coll, bevel=0.01))
    o.append(cyl("Sabre_ChargePipe", (1.36, 0.22, 0.68), (1.50, 0.12, 0.64), 0.03, M["alu"], coll))
    # turbo below and behind the engine, downpipe
    o.append(cyl("Sabre_Turbo_Turbine", (1.24, -0.12, 0.34), (1.24, 0.02, 0.34), 0.075, M["exhaust"], coll, segs=24))
    o.append(cyl("Sabre_Turbo_Compressor", (1.24, 0.02, 0.34), (1.24, 0.09, 0.34), 0.065, M["alu"], coll, segs=24))
    o.append(cyl("Sabre_Turbo_Pipe", (1.24, 0.09, 0.34), (1.36, 0.22, 0.66), 0.028, M["alu"], coll))
    for s in (1, -1):
        o.append(cyl(f"Sabre_Header_{'L' if s > 0 else 'R'}", (1.63, s * 0.40, 0.33), (1.30, s * 0.05, 0.28), 0.025, M["exhaust"], coll))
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
    path = [(1.24, -0.12, 0.30), (1.05, -0.16, 0.20), (0.40, -0.19, 0.20), (-0.10, -0.19, 0.20)]
    path2 = [(-0.55, -0.19, 0.20), (-1.10, -0.23, 0.22), (-1.60, -0.27, 0.24), (-2.00, -0.27, 0.25)]
    for k, (a, b) in enumerate(zip(path[:-1], path[1:])):
        o.append(cyl(f"Sabre_ExhaustPipe_{k}", a, b, 0.032, M["exhaust"], coll))
    o.append(cyl("Sabre_Resonator", (-0.10, -0.19, 0.20), (-0.55, -0.19, 0.20), 0.06, M["exhaust"], coll, segs=24))
    for k, (a, b) in enumerate(zip(path2[:-1], path2[1:])):
        o.append(cyl(f"Sabre_ExhaustPipe_{k + 3}", a, b, 0.032, M["exhaust"], coll))
    o.append(B("Sabre_Muffler", (-2.06, 0, 0.265), (0.075, 0.56, 0.06), M["exhaust"], coll, bevel=0.03))
    o.append(cyl("Sabre_MufflerFeed", (-1.95, -0.27, 0.25), (-1.99, -0.27, 0.25), 0.032, M["exhaust"], coll))
    xt = XT
    for s in (1, -1):
        for dy in (0.42, 0.53):
            o.append(cyl(f"Sabre_TipPipe_{'L' if s > 0 else 'R'}{int(dy * 100)}", (-2.13, s * 0.475, 0.27), (xt + 0.20, s * dy, 0.30), 0.024, M["exhaust"], coll))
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
    o.append(B("Sabre_CrashBeam_Rear", (xt + 0.075, 0, 0.53), (0.02, 0.66, 0.05), M["alu"], coll, bevel=0.008))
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
