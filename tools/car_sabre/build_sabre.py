"""Sabre WRS v1: Peregrine's AWD sports sedan, built in Blender from a plan file (sabre_wrs_v1.json).

Inspired by the current Subaru WRX (VB) proportions and real sizes, with our own design: twin-blade
headlights, a trapezoid lower intake and a slim upper slot (no hexagon grille), a full-width rear light
bar with angular corner lamps (no C-shaped lamps), a low split hood scoop, round clad arches, our own
colour, and a blank badge plate where a maker badge would go.

Method (open-blend-eye's car pipeline, car.py step 52, carried into real geometry for the game):
1. one smooth shell lofted through cross sections from the designer's lines in the plan;
2. Catmull-Clark smoothing with a creased shoulder line;
3. every opening and panel is cut out of that shell along a signed-distance field (a level-set cut,
   so the edges are clean curves, not stair steps): wheel arches, glass, lamps, intake, and the
   panel seams (4 mm gaps) for four doors, hood, trunk lid and both bumpers;
4. each cut-out piece becomes its own object with a folded-in edge (flange) so gaps read dark;
5. parts: wheels (tyre, 6 twin-spoke rim, disc, caliper), arch and sill cladding, scoop, mirrors,
   handles, wipers, fin, exhausts, diffuser, lip, badge blanks, a rough cabin;
6. plain glTF-friendly materials (clear-coat paint, tinted glass, lenses, rubber), then GLB export
   with the same node names the game uses for car_v3 (Car, Car_Body, Wheel_XX_Steer/_Spin).

    python build_sabre.py sabre_wrs_v1.json --blend sabre_wrs_v1.blend --glb sabre_wrs_v1.glb
"""

import json
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bpy  # noqa: I001
import bmesh
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

K = 16
SHOULDER = 9


# ------------------------------------------------------------------ small helpers

def srgb(h):
    h = h.lstrip("#")
    c = [int(h[i:i + 2], 16) / 255.0 for i in (0, 2, 4)]
    return tuple(((v + 0.055) / 1.055) ** 2.4 if v > 0.04045 else v / 12.92 for v in c) + (1.0,)


def curve(pts):
    a = np.array(sorted(pts), dtype=float)
    return lambda x: np.interp(x, a[:, 0], a[:, 1])


def smin(*ds, k=0.01):
    d = np.stack([np.asarray(v, float) for v in ds])
    m = d.min(axis=0)
    return m - k * np.log(np.exp(-(d - m) / k).sum(axis=0))


def smax(*ds, k=0.01):
    return -smin(*[-np.asarray(v, float) for v in ds], k=k)


def head_lohi(ay):
    """Headlamp band (bottom, top heights) across the lamp: low and slim inside, rising and widening outward."""
    t = np.clip((ay - 0.45) / 0.42, 0, 1)
    return 0.612 + 0.058 * t ** 1.3, 0.674 + 0.082 * t


def link(ob, coll=None):
    (coll or bpy.context.scene.collection).objects.link(ob)
    return ob


class Lines:
    """The designer's lines of the car as functions of x (car.py's Lines)."""

    def __init__(self, c):
        self.c = c
        self.top = curve(c["profile_top"])
        self.sh = curve(c["shoulder"])
        self.bot = curve(c["bottom"])
        self.w = curve(c["half_width"])
        self.rhw = curve(c["roof_half_width"])
        cab = c["cabin"]
        xs = [cab["rear_end"], cab["rear_full"], cab["front_full"], cab["front_start"]]
        self.cab = lambda x: np.interp(x, xs, [0.0, 1.0, 1.0, 0.0])
        self.x_nose = c["x_nose"]
        self.x_tail = c["x_tail"]

    def belt(self, x):
        return self.sh(x) + 0.015

    def zr(self, x):
        return np.maximum(self.top(x), self.sh(x) + 0.06)


def section(L, x):
    zb, zs, zt, w = float(L.bot(x)), float(L.sh(x)), float(L.top(x)), float(L.w(x))
    c = float(L.cab(x))
    c = c * c * (3 - 2 * c)
    rhw = float(L.rhw(x))
    bi = L.c.get("belt_inset", 0.86)
    h = zs - zb
    lower = [(0.0, zb), (0.50 * w, zb), (0.82 * w, zb + 0.004), (0.945 * w, zb + 0.050), (0.975 * w, zb + 0.16 * h),
             (0.993 * w, zb + 0.32 * h), (w, zb + 0.50 * h), (0.999 * w, zb + 0.66 * h), (0.992 * w, zb + 0.82 * h),
             (0.955 * w, zs)]
    ys = 0.955 * w
    hood = [(f * w, zt + (zs - zt) * (f * w / ys) ** 2) for f in (0.80, 0.63, 0.46, 0.30, 0.15, 0.0)]
    zr = max(zt, zs + 0.06)
    gb = (bi * w, zs + 0.015)
    rim = (rhw, zr - 0.035)
    mid = (0.5 * (gb[0] + rim[0]) + 0.025, 0.5 * (gb[1] + rim[1]))
    cabin = [gb, mid, rim, (0.62 * rhw, zr - 0.010), (0.30 * rhw, zr - 0.002), (0.0, zr)]
    upper = [((1 - c) * a[0] + c * b[0], (1 - c) * a[1] + c * b[1]) for a, b in zip(hood, cabin)]
    return lower + upper


def stations(L, n=104):
    t = np.linspace(0, 1, n)
    t = 0.5 - 0.5 * np.cos(np.pi * t)
    t = 0.55 * t + 0.45 * np.linspace(0, 1, n)
    return L.x_tail + (L.x_nose - L.x_tail) * t


def shell_object(L, levels):
    rings = []
    for x in stations(L):
        half = section(L, x)
        rings.append([(x, y, z) for y, z in half] + [(x, -y, z) for y, z in half[-2:0:-1]])
    R = len(rings[0])

    def cap(ring, sign):
        cz = np.mean([p[2] for p in ring])
        return [[(p[0] + sign * dx, p[1] * s, cz + (p[2] - cz) * s) for p in ring]
                for s, dx in ((0.94, 0.010), (0.82, 0.018), (0.60, 0.024), (0.30, 0.027))]

    allrings = cap(rings[0], -1)[::-1] + rings + cap(rings[-1], +1)
    bm = bmesh.new()
    vs = [[bm.verts.new(p) for p in r] for r in allrings]
    for a, b in zip(vs[:-1], vs[1:]):
        for i in range(R):
            j = (i + 1) % R
            bm.faces.new((a[i], a[j], b[j], b[i]))
    bm.faces.new(vs[0][::-1])
    bm.faces.new(vs[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    cl = bm.edges.layers.float.get("crease_edge") or bm.edges.layers.float.new("crease_edge")
    for k in (SHOULDER, R - SHOULDER):
        for a, b in zip(vs[2:-3], vs[3:-2]):
            e = bm.edges.get((a[k], b[k]))
            if e:
                e[cl] = 0.7
    me = bpy.data.meshes.new("Sabre_Shell")
    bm.to_mesh(me)
    bm.free()
    ob = link(bpy.data.objects.new("Sabre_Shell", me))
    m = ob.modifiers.new("smooth", "SUBSURF")
    m.levels = m.render_levels = levels
    m.use_creases = True
    apply_all(ob)
    sculpt(ob, L)
    return ob


def sculpt(ob, L):
    """The body's character, read off the real car's photos and redrawn our way: bulging front fenders and a
    wide rear haunch over the wheels, a crisp lower door crease that rises toward the back with a hollow under
    it, and two low ridges along the hood. Small displacements of the smooth shell (metres)."""
    c = L.c
    me = ob.data
    n = len(me.vertices)
    P = np.empty(n * 3)
    me.vertices.foreach_get("co", P)
    P = P.reshape(n, 3)
    me.calc_normals_split() if hasattr(me, "calc_normals_split") else None
    N = np.empty(n * 3)
    me.vertices.foreach_get("normal", N)
    N = N.reshape(n, 3)
    x, y, z = P[:, 0], P[:, 1], P[:, 2]
    ay = np.abs(y)
    sgn = np.sign(y)
    side = np.clip((np.abs(N[:, 1]) - 0.35) / 0.4, 0, 1)
    top = np.clip((N[:, 2] - 0.55) / 0.3, 0, 1)
    zs = L.sh(x)
    S = c.get("sculpt", {})
    dy = np.zeros(n)
    dz = np.zeros(n)
    # fender bulges: strongest at mid wheel height, fading up to the shoulder and down to the sill
    for ax, amp, rx in ((c["WB"] / 2, S.get("front_flare", 0.022), 0.62), (-c["WB"] / 2, S.get("rear_flare", 0.03), 0.70)):
        gx = np.exp(-((x - ax) / rx) ** 2)
        gz = np.exp(-((z - 0.60) / 0.24) ** 2) * (z < zs)
        dy += amp * gx * gz
    # lower door crease: a line rising toward the back; below it the surface steps in and slowly returns
    x0, x1 = S.get("crease_x", [1.05, -1.05])
    z0, z1 = S.get("crease_z", [0.40, 0.53])
    t = np.clip((x - x0) / (x1 - x0), 0, 1)
    zc = z0 + (z1 - z0) * t
    d = zc - z                                   # > 0 below the crease
    step = np.clip(d / 0.005, 0, 1) * np.exp(-np.clip(d, 0, None) / 0.14)
    lip = np.exp(-np.clip(-d, 0, None) / 0.05) * (d < 0)          # a soft rise just above, so the edge catches light
    span = np.clip((x0 + 0.1 - x) / 0.25, 0, 1) * np.clip((x - (x1 - 0.1)) / 0.25, 0, 1)
    dy += (-S.get("crease_depth", 0.022) * step + S.get("crease_lip", 0.006) * lip) * span * (z > 0.26)
    # hood ridges either side of the scoop
    h = c["hood"]
    hx = np.clip((x - (h["rear"] - 0.05)) / 0.25, 0, 1) * np.clip(((h["front"] - 0.05) - x) / 0.25, 0, 1)
    dz += S.get("hood_ridge", 0.012) * np.exp(-((ay - 0.47) / 0.10) ** 2) * hx * top
    P[:, 1] += sgn * dy * side
    P[:, 2] += dz
    me.vertices.foreach_set("co", P.ravel())
    me.update()


def apply_all(ob):
    bpy.context.view_layer.objects.active = ob
    for o in bpy.context.selected_objects:
        o.select_set(False)
    ob.select_set(True)
    for m in list(ob.modifiers):
        bpy.ops.object.modifier_apply(modifier=m.name)


def transfer_normals(ob, src):
    """Shade a cut piece exactly like the uncut smooth shell (no faceting from the cuts)."""
    m = ob.modifiers.new("normals", "DATA_TRANSFER")
    m.object = src
    m.use_loop_data = True
    m.data_types_loops = {"CUSTOM_NORMAL"}
    m.loop_mapping = "POLYINTERP_NEAREST"
    apply_all(ob)


# ------------------------------------------------------------------ level-set cutting

TOL = 2e-5


def vert_values(bm, fn):
    P = np.array([v.co[:] for v in bm.verts]) if len(bm.verts) else np.zeros((0, 3))
    return dict(zip(bm.verts, fn(P)))


def levelset_cut(bm, fn, level=0.0):
    """Split the mesh along the surface fn = level: crossing edges get a vertex on the level set,
    then each face with two such vertices is split between them."""
    fv = vert_values(bm, fn)
    sg = {v: (0 if abs(f - level) < TOL else (1 if f > level else -1)) for v, f in fv.items()}
    cross = [e for e in bm.edges if sg[e.verts[0]] * sg[e.verts[1]] == -1]
    if cross:
        # the field is not linear along an edge (soft min/max of several terms), so find the crossing
        # point by bisection, all edges at once; a linear guess left the cut off the level set
        A = np.array([e.verts[0].co[:] for e in cross])
        Bp = np.array([e.verts[1].co[:] for e in cross])
        sa = np.array([sg[e.verts[0]] for e in cross], dtype=float)
        lo, hi = np.zeros(len(cross)), np.ones(len(cross))
        for _ in range(28):
            mid = 0.5 * (lo + hi)
            fm = fn(A + (Bp - A) * mid[:, None]) - level
            same = np.sign(fm) == sa
            lo = np.where(same, mid, lo)
            hi = np.where(same, hi, mid)
        ts = 0.5 * (lo + hi)
        for e, t in zip(cross, ts):
            a = e.verts[0]
            _, nv = bmesh.utils.edge_split(e, a, float(t))
            sg[nv] = 0
            fv[nv] = level
    cand = set(f for v, s in sg.items() if s == 0 and v.is_valid for f in v.link_faces)
    for face in cand:
        if not face.is_valid:
            continue
        loop_vs = [l.vert for l in face.loops]
        signs = [sg.get(v, 0) for v in loop_vs]
        if not (1 in signs and -1 in signs):
            continue
        zs = [v for v, s in zip(loop_vs, signs) if s == 0]
        if len(zs) == 2:
            try:
                bmesh.utils.face_split(face, zs[0], zs[1])
            except ValueError:
                pass
        elif len(zs) >= 4:
            try:
                res = bmesh.utils.face_split(face, zs[0], zs[1])
                for f2 in res:
                    if f2 and f2.is_valid and zs[2] in f2.verts and zs[3] in f2.verts:
                        bmesh.utils.face_split(f2, zs[2], zs[3])
                        break
            except (ValueError, TypeError):
                pass
    return fv


def face_max_min(bm, fn):
    fv = vert_values(bm, fn)
    out = {}
    for f in bm.faces:
        vals = [fv[v] for v in f.verts]
        out[f] = (max(vals), min(vals))
    return out


def take_region(bm, part, fn, pid, allowed=(0,)):
    """Faces with fn <= 0 everywhere (inside) and a part id in `allowed` get part id pid."""
    levelset_cut(bm, fn, 0.0)
    mm = face_max_min(bm, fn)
    n = 0
    for f, (hi, lo) in mm.items():
        if hi <= TOL * 5 and f[part] in allowed:
            f[part] = pid
            n += 1
    return n


def seam_region(bm, part, fn, pid, gap=0.0045, allowed=(0,)):
    """A panel: cut both edges of a gap round the region, drop the strip, label the inside."""
    levelset_cut(bm, fn, -gap / 2)
    levelset_cut(bm, fn, +gap / 2)
    mm = face_max_min(bm, fn)
    dead = []
    n = 0
    for f, (hi, lo) in mm.items():
        if f[part] not in allowed:
            continue
        if lo >= -gap / 2 - TOL * 5 and hi <= gap / 2 + TOL * 5:
            dead.append(f)
        elif hi <= -gap / 2 + TOL * 5:
            f[part] = pid
            n += 1
    bmesh.ops.delete(bm, geom=dead, context="FACES")
    return n


def delete_region(bm, part, fn, allowed=(0,)):
    levelset_cut(bm, fn, 0.0)
    mm = face_max_min(bm, fn)
    dead = [f for f, (hi, lo) in mm.items() if hi <= TOL * 5 and f[part] in allowed]
    bmesh.ops.delete(bm, geom=dead, context="FACES")
    return len(dead)


def paint_region(bm, fn, mat_index, part=None, allowed=None, cut=True):
    if cut:
        levelset_cut(bm, fn, 0.0)
    mm = face_max_min(bm, fn)
    for f, (hi, lo) in mm.items():
        if hi <= TOL * 5 and (allowed is None or f[part] in allowed):
            f.material_index = mat_index


# ------------------------------------------------------------------ the fields (negative inside)

class Fields:
    def __init__(self, L):
        self.L = L
        self.c = L.c

    def xyz(self, P):
        return P[:, 0], P[:, 1], P[:, 2]

    def arch(self, P, axle_x, track):
        x, y, z = self.xyz(P)
        R = self.c["arch_r"]
        zc = self.c["tyre_d"] / 2
        d = np.hypot(x - axle_x, z - zc)
        return smax(d - R, (track / 2 - 0.19) - np.abs(y), k=0.004)

    def arches(self, P):
        c = self.c
        return np.minimum(self.arch(P, c["WB"] / 2, c["track_f"]), self.arch(P, -c["WB"] / 2, c["track_r"]))

    def glass(self, P):
        """Positive inside built like car.py's glass field, returned negative inside."""
        L, c = self.L, self.c
        x, y, z = self.xyz(P)
        ay = np.abs(y)
        win = c["windows"]
        belt = L.belt(x)
        zr = L.zr(x)
        rhw = L.rhw(x)

        def line_d(p0, p1, toward):
            p0, p1 = np.array(p0), np.array(p1)
            d = p1 - p0
            nrm = np.array([-d[1], d[0]]) / np.linalg.norm(d)
            if np.dot(np.array(toward) - p0, nrm) < 0:
                nrm = -nrm
            return (x - p0[0]) * nrm[0] + (z - p0[1]) * nrm[1]

        zr_at = lambda xx: float(L.zr(xx))
        a0 = (win["a_base"], float(L.belt(win["a_base"])) + win["belt_margin"])
        a1 = (win["a_top"], zr_at(win["a_top"]) - 0.035 - win["roof_margin"])
        c0 = (win["c_base"], float(L.belt(win["c_base"])) + win["belt_margin"])
        c1 = (win["c_top"], zr_at(win["c_top"]) - 0.035 - win["roof_margin"])
        mid = (0.5 * (win["a_top"] + win["c_top"]), 0.5 * (a0[1] + a1[1]))
        side = smin(z - (belt + win["belt_margin"]), (zr - 0.035 - win["roof_margin"]) - z,
                    line_d(a0, a1, mid), line_d(c0, c1, mid), ay - (rhw + 0.03), k=0.014)
        b0, b1 = c["b_pillar"]
        side = smin(side, smax(b0 - x, x - b1, k=0.004), k=0.006)
        if "c_divider" in c:
            d0, d1 = c["c_divider"]
            side = smin(side, smax(d0 - x, x - d1, k=0.004), k=0.006)
        ws = c["windscreen"]
        wsd = smin(ws["base"] - x, x - ws["top"], (rhw - ws["side_margin"]) - ay, z - (belt + 0.04), k=0.03)
        bl = c["backlight"]
        bld = smin(bl["top"] - x, x - bl["base"], (rhw - bl["side_margin"]) - ay, z - (belt + 0.04), k=0.03)
        return -np.maximum(np.maximum(side, wsd), bld)

    def dlo_surround(self, P):
        """A 3 cm black band round the side glass, above the belt (window frames), plus the B pillar."""
        x, y, z = self.xyz(P)
        g = self.glass(P)
        belt = self.L.belt(x)
        side = np.abs(y) - self.L.rhw(x) * 0.95
        band = smax(g - 0.032, -g - 0.001, (belt + 0.004) - z, -side - 0.0, k=0.003)
        b0, b1 = self.c["b_pillar"]
        bp = smax(b0 - 0.01 - x, x - b1 - 0.01, (belt + 0.004) - z, -side, (z - (self.L.zr(x) - 0.05)), k=0.003)
        if "c_divider" in self.c:
            d0, d1 = self.c["c_divider"]
            bp = np.minimum(bp, smax(d0 - 0.01 - x, x - d1 - 0.01, (belt + 0.004) - z, -side, (z - (self.L.zr(x) - 0.05)), k=0.003))
        belt_strip = smax((belt - 0.012) - z, z - (belt + 0.03), self.c["windows"]["c_base"] - x - 0.05,
                          x - (self.c["windows"]["a_base"] + 0.02), -side, k=0.003)
        return np.minimum(np.minimum(band, bp), belt_strip)

    def door(self, P, front):
        c, L = self.c, self.L
        x, y, z = self.xyz(P)
        ay = np.abs(y)
        dr = c["doors"]
        top = L.belt(x) - 0.012
        if front:
            xf = dr["front"] + 0.05 * (z - 0.55)
            f = smax(x - xf, dr["mid"] - x, dr["sill"] - z, z - top, 0.55 * L.w(x) - ay, k=0.008)
        else:
            xr = dr["rear"] - 0.03 * (z - 0.55)
            d = np.hypot(x + c["WB"] / 2, z - c["tyre_d"] / 2)
            f = smax(x - dr["mid"], xr - x, (c["arch_r"] + 0.085) - d, dr["sill"] - z, z - top,
                     0.55 * L.w(x) - ay, k=0.008)
        return f

    def hood(self, P):
        L, c = self.L, self.c
        x, y, z = self.xyz(P)
        h = c["hood"]
        return smax(x - h["front"], h["rear"] - x, np.abs(y) - 0.80 * L.w(x), (L.sh(x) - 0.02) - z, k=0.01)

    def trunk(self, P):
        L, c = self.L, self.c
        x, y, z = self.xyz(P)
        t = c["trunk"]
        return smax(x - t["front"], t["low"] - z, np.abs(y) - 0.78 * L.w(x), k=0.01)

    def bumper_f(self, P):
        c = self.c
        x, y, z = self.xyz(P)
        b = c["bumper_f"]
        low = smax(b["x"] - x, z - b["z"], k=0.02)
        nose = c["hood"]["front"] - x
        return smin(low, nose, k=0.012)

    def bumper_r(self, P):
        c = self.c
        x, y, z = self.xyz(P)
        b = c["bumper_r"]
        return smax(x - b["x"], z - b["z"], k=0.02)

    # lamps and openings (our own design): an upright face, a tapered shield grille with bars, twin-blade
    # headlamps riding its top corners, a black lower bumper with angled corner intakes and a low slot
    def headlamp(self, P):
        x, y, z = self.xyz(P)
        ay = np.abs(y)
        lo, hi = head_lohi(ay)
        tip = (ay - 0.45) - 0.6 * (z - lo)       # angled inner end, sloping out at the top
        return smax(lo - z, z - hi, -tip, 2.02 - x, k=0.006)

    def intake(self, P):
        """The grille: a shield, wider at the top, chamfered corners."""
        x, y, z = self.xyz(P)
        ay = np.abs(y)
        zl, zh = 0.385, 0.665
        half = 0.355 + 0.115 * (z - zl) / (zh - zl)
        cham = (ay + (z - zh)) - (half - 0.05)
        return smax(zl - z, z - zh, ay - half, cham, 2.12 - x, k=0.012)

    def lower_slot(self, P):
        x, y, z = self.xyz(P)
        return smax(0.205 - z, z - 0.305, np.abs(y) - 0.40, 2.10 - x, k=0.015)

    def corner_intake(self, P):
        x, y, z = self.xyz(P)
        ay = np.abs(y)
        inner = 0.50 + 0.30 * (z - 0.21)
        outer = 0.79 - 0.20 * (z - 0.21)
        return smax(0.21 - z, z - 0.355, inner - ay, ay - outer, 1.95 - x, k=0.012)

    def front_black(self, P):
        x, y, z = self.xyz(P)
        ay = np.abs(y)
        top = 0.37 + 0.09 * np.clip((ay - 0.50) / 0.35, 0, 1)
        return smax(z - top, 1.74 - x, k=0.01)

    def lip_f(self, P):
        x, y, z = self.xyz(P)
        return smax(z - 0.215, 1.80 - x, k=0.02)

    def taillamp(self, P):
        x, y, z = self.xyz(P)
        ay = np.abs(y)
        bar = smax(0.925 - z, z - 0.950, ay - 0.62, x + 2.33, k=0.004)
        corner_h = smax(0.905 - z, z - 1.002, 0.46 - ay, x + 2.20, k=0.008)
        corner_v = smax(0.80 - z, z - 1.002, 0.66 - ay, x + 2.27, k=0.008)
        corner = np.minimum(corner_h, corner_v)
        return np.minimum(bar, corner)

    def tail_band(self, P):
        """Gloss black band across the tail that holds the light bar."""
        x, y, z = self.xyz(P)
        return smax(0.895 - z, z - 0.975, np.abs(y) - 0.56, x + 2.25, k=0.006)

    def diffuser(self, P):
        """The black lower rear bumper, rising toward the corners and wrapping to the rear arches."""
        x, y, z = self.xyz(P)
        ay = np.abs(y)
        top = 0.45 + 0.09 * np.clip((ay - 0.50) / 0.38, 0, 1)
        return smax(z - top, x + 1.90, k=0.01)

    def plate_r(self, P):
        x, y, z = self.xyz(P)
        return smax(0.495 - z, z - 0.625, np.abs(y) - 0.26, x + 2.30, k=0.01)

    def sill(self, P):
        c, L = self.c, self.L
        x, y, z = self.xyz(P)
        return smax(z - (c["doors"]["sill"] - 0.004), x - 0.97, -0.97 - x, 0.6 * L.w(x) - np.abs(y), k=0.01)


# ------------------------------------------------------------------ materials

def principled(name, col, rough, metal=0.0, coat=0.0, alpha=1.0, emit=None, emit_strength=0.0, transmission=0.0, one_sided=False):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    b = nt.nodes.new("ShaderNodeBsdfPrincipled")
    o = nt.nodes.new("ShaderNodeOutputMaterial")
    nt.links.new(b.outputs[0], o.inputs[0])
    b.inputs["Base Color"].default_value = srgb(col) if isinstance(col, str) else col
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    b.inputs["Coat Weight"].default_value = coat
    b.inputs["Coat Roughness"].default_value = 0.03
    b.inputs["Alpha"].default_value = alpha
    if emit:
        b.inputs["Emission Color"].default_value = srgb(emit)
        b.inputs["Emission Strength"].default_value = emit_strength
    if alpha < 1:
        m.surface_render_method = "BLENDED"
        m.use_backface_culling = False
    m.use_backface_culling = one_sided     # exported as glTF doubleSided = not one_sided
    m.diffuse_color = srgb(col) if isinstance(col, str) else col
    return m


def materials(spec):
    return {
        "paint": principled("Sabre_Paint", spec["paint"], 0.32, metal=0.25, coat=1.0),
        "jamb": principled("Sabre_Jamb", "#2a070c", 0.55),
        "trim": principled("Sabre_GlossBlack", "#0b0b0c", 0.18, coat=0.6),
        "plastic": principled("Sabre_BlackPlastic", "#141416", 0.78),
        "glass": principled("Sabre_Glass", "#0e1215", 0.02, alpha=0.38),
        "lens": principled("Sabre_LensClear", "#cfd6dc", 0.03, alpha=0.22),
        "lens_red": principled("Sabre_LensRed", "#6a0408", 0.05, alpha=0.75),
        "housing": principled("Sabre_LampHousing", "#6a6d72", 0.12, metal=1.0),
        "led": principled("Sabre_LED", "#f4f6ff", 0.2, emit="#eef3ff", emit_strength=8.0),
        "amber": principled("Sabre_Amber", "#b8620c", 0.2, emit="#ff8a10", emit_strength=0.0),
        "red_led": principled("Sabre_RedLED", "#7a0306", 0.2, emit="#ff1010", emit_strength=1.5),
        "chrome": principled("Sabre_Chrome", "#d9d9db", 0.07, metal=1.0),
        "dark_chrome": principled("Sabre_DarkChrome", "#46484c", 0.15, metal=1.0),
        "tyre": principled("Sabre_Tyre", "#141414", 0.86),
        "rim": principled("Sabre_Rim", spec["rim"], 0.3, metal=1.0, coat=0.4),
        "disc": principled("Sabre_Disc", "#6d6d6d", 0.42, metal=1.0),
        "caliper": principled("Sabre_Caliper", spec["caliper"], 0.3, metal=0.6, coat=0.6),
        "liner": principled("Sabre_Liner", "#0d0d0d", 0.9),
        "interior": principled("Sabre_Interior", "#1b1b1c", 0.75, one_sided=True),
        "inner_panel": principled("Sabre_InnerPanel", "#2a070c", 0.55, one_sided=True),
        "seat": principled("Sabre_Seat", "#232325", 0.85),
        "seat_accent": principled("Sabre_SeatAccent", "#6e1a22", 0.8),
        "badge": principled("Sabre_BadgeBlank", "#a9acb1", 0.35, metal=1.0),
        "mesh": principled("Sabre_GrilleMesh", "#0a0a0b", 0.5),
        "mirror": principled("Sabre_MirrorGlass", "#e6e6e6", 0.02, metal=1.0),
        "screen": principled("Sabre_Screen", "#05070a", 0.08, emit="#203040", emit_strength=0.3),
        "plate": principled("Sabre_Plate", "#d8d8d4", 0.5),
    }


MAT_ORDER = ["paint", "jamb", "trim", "plastic", "glass", "lens", "lens_red", "housing", "led", "amber",
             "red_led", "chrome", "dark_chrome", "liner", "interior", "badge", "mesh", "plate", "inner_panel"]
MI = {k: i for i, k in enumerate(MAT_ORDER)}


# ------------------------------------------------------------------ mesh utilities

def bm_from_faces(src_bm, faces):
    """A new bmesh holding copies of the given faces (with material indices)."""
    bm = bmesh.new()
    vmap = {}
    for f in faces:
        for v in f.verts:
            if v not in vmap:
                vmap[v] = bm.verts.new(v.co)
    for f in faces:
        try:
            nf = bm.faces.new([vmap[v] for v in f.verts])
            nf.material_index = f.material_index
            nf.smooth = True
        except ValueError:
            pass
    return bm


def bm_to_object(bm, name, mats, coll=None, smooth=True):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    for k in MAT_ORDER:
        me.materials.append(mats[k])
    for p in me.polygons:
        p.use_smooth = smooth
    ob = link(bpy.data.objects.new(name, me), coll)
    return ob


def flange_mesh(bm, depth, mat_index, src_bvh=None):
    """The panel's open edge folded inward by `depth` (against the surface normal), as its own mesh,
    so the panel keeps the smooth shell's normals and the gap reads dark."""
    bm.normal_update()
    out = bmesh.new()
    vm = {}

    def pair(v):
        if v not in vm:
            n = v.normal
            if src_bvh is not None:      # the smooth shell's normal; a cut edge's own normal can point anywhere
                hit = src_bvh.find_nearest(v.co)
                if hit[1] is not None:
                    n = hit[1]
            vm[v] = (out.verts.new(v.co), out.verts.new(v.co - n * depth))
        return vm[v]
    for e in bm.edges:
        if not e.is_boundary:
            continue
        lp = e.link_loops[0]
        a_, b_ = lp.vert, lp.link_loop_next.vert
        pa, pb = pair(a_), pair(b_)
        try:
            f = out.faces.new((pb[0], pa[0], pa[1], pb[1]))
            f.material_index = mat_index
        except ValueError:
            pass
    return out


SRC_BVH = None     # the uncut smooth shell; its normals are the true surface normals


def surface_normal(v):
    if SRC_BVH is not None:
        hit = SRC_BVH.find_nearest(v.co)
        if hit[1] is not None:
            return hit[1].copy()
    return v.normal.copy()


def offset_along_normals(bm, dist):
    """Push a piece in or out along the smooth shell's normal (a cut piece's own edge normals can point anywhere)."""
    bm.normal_update()
    moves = [(v, surface_normal(v) if SRC_BVH is not None and abs(dist) < 0.06 else v.normal.copy()) for v in bm.verts]
    for v, n in moves:
        v.co += n * dist


def ray_surface(bvh, origin, direction, maxd=3.0):
    hit = bvh.ray_cast(Vector(origin), Vector(direction).normalized(), maxd)
    return hit[0], hit[1]


def obj_bvh(obs):
    bm = bmesh.new()
    for ob in obs:
        me = ob.data
        tmp = bmesh.new()
        tmp.from_mesh(me)
        tmp.transform(ob.matrix_world)
        m2 = bpy.data.meshes.new("tmp")
        tmp.to_mesh(m2)
        bm.from_mesh(m2)
        bpy.data.meshes.remove(m2)
        tmp.free()
    bvh = BVHTree.FromBMesh(bm)
    bm.free()
    return bvh


def mesh_object(name, verts, faces, mat, coll=None, smooth=False):
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in verts], [], faces)
    me.update()
    me.materials.append(mat)
    for p in me.polygons:
        p.use_smooth = smooth
    return link(bpy.data.objects.new(name, me), coll)


def lathe(name, profile, mat, segs=64, coll=None, smooth=True):
    """Spin an (r, y) profile round the local y axis."""
    verts, faces = [], []
    n = len(profile)
    for i in range(segs):
        a = 2 * math.pi * i / segs
        for r, y in profile:
            verts.append((r * math.cos(a), y, r * math.sin(a)))
    for i in range(segs):
        j = (i + 1) % segs
        for k in range(n - 1):
            faces.append((i * n + k, i * n + k + 1, j * n + k + 1, j * n + k))
    return mesh_object(name, verts, faces, mat, coll, smooth)


def box(name, c, half, mat, coll=None, bevel=0.0, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=2, location=c, rotation=rot)
    ob = bpy.context.active_object
    ob.name = name
    ob.scale = half
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    ob.data.materials.append(mat)
    if bevel:
        m = ob.modifiers.new("bevel", "BEVEL")
        m.width = bevel
        m.segments = 2
        m.limit_method = "ANGLE"
        apply_all(ob)
    for c_ in ob.users_collection:
        c_.objects.unlink(ob)
    link(ob, coll)
    return ob


def ellipsoid(name, loc, size, mat, segs=24, coll=None):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segs, ring_count=segs // 2, radius=1.0, location=loc)
    ob = bpy.context.active_object
    ob.name = name
    ob.scale = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    bpy.ops.object.shade_smooth()
    ob.data.materials.append(mat)
    for c_ in ob.users_collection:
        c_.objects.unlink(ob)
    link(ob, coll)
    return ob


def empty(name, parent=None, loc=(0, 0, 0), coll=None):
    e = bpy.data.objects.new(name, None)
    e.empty_display_size = 0.3
    link(e, coll)
    e.location = loc
    if parent:
        e.parent = parent
    return e


# ------------------------------------------------------------------ the body

PARTS = {0: "Body_Shell", 1: "Glass", 2: "Door_Front", 3: "Door_Rear", 4: "Hood", 5: "Trunk_Lid",
         6: "Bumper_Front", 7: "Bumper_Rear", 8: "Headlamp_Lens", 9: "Taillamp_Lens"}


def build_body(L, mats, coll):
    spec = L.c
    F = Fields(L)
    shell = shell_object(L, spec.get("subdiv", 2))
    src = shell.copy()
    src.data = shell.data.copy()
    src.name = "Sabre_NormalSource"
    bm = bmesh.new()
    bm.from_mesh(shell.data)
    part = bm.faces.layers.int.new("part")
    for f in bm.faces:
        f.material_index = MI["paint"]
    # 1 wheel arches: open holes (the liners are added as their own tubs)
    delete_region(bm, part, F.arches)
    # 2 glass
    take_region(bm, part, F.glass, 1)
    # 3 panels with real gaps
    seam_region(bm, part, F.hood, 4)
    seam_region(bm, part, F.trunk, 5)
    seam_region(bm, part, F.bumper_f, 6)
    seam_region(bm, part, F.bumper_r, 7)
    seam_region(bm, part, lambda P: F.door(P, True), 2)
    seam_region(bm, part, lambda P: F.door(P, False), 3)
    # 4 lamps and openings
    take_region(bm, part, F.headlamp, 8, allowed=(0, 6, 4))
    take_region(bm, part, F.taillamp, 9, allowed=(0, 5, 7))
    delete_region(bm, part, F.intake, allowed=(6,))
    delete_region(bm, part, F.lower_slot, allowed=(6,))
    # 5 black areas
    paint_region(bm, F.dlo_surround, MI["trim"], part, (0, 2, 3))
    paint_region(bm, F.front_black, MI["plastic"], part, (6, 0))
    delete_region(bm, part, F.corner_intake, allowed=(6,))
    paint_region(bm, F.lip_f, MI["plastic"], part, (6,))
    paint_region(bm, F.diffuser, MI["plastic"], part, (7, 0))
    paint_region(bm, F.tail_band, MI["trim"], part, (0, 5))
    paint_region(bm, F.sill, MI["plastic"], part, (0, 2, 3))
    paint_region(bm, F.plate_r, MI["trim"], part, (7,))

    # split into objects
    c_div = spec.get("c_divider")
    groups = {}
    for f in bm.faces:
        groups.setdefault(f[part], []).append(f)
    objs = {}
    for pid, faces in groups.items():
        sub = bm_from_faces(bm, faces)
        # islands (left/right doors, separate glass panes)
        islands = []
        seen = set()
        for f in sub.faces:
            if f in seen:
                continue
            stack, isl = [f], []
            seen.add(f)
            while stack:
                g = stack.pop()
                isl.append(g)
                for e in g.edges:
                    for h in e.link_faces:
                        if h not in seen:
                            seen.add(h)
                            stack.append(h)
            islands.append(isl)
        if pid in (0,):
            islands = [list(sub.faces)]
        for isl in islands:
            if len(isl) < 8:
                continue
            cen = sum((f.calc_center_median() for f in isl), Vector()) / len(isl)
            name = PARTS[pid]
            if pid == 1 and c_div is not None and abs(cen.y) > 0.3 and cen.x < sum(c_div) / 2:
                name = "Glass_Quarter" + ("_L" if cen.y > 0 else "_R")
                while name in objs:
                    name += "_2"
                objs[name] = bm_from_faces(sub, isl)
                continue
            if pid in (2, 3, 8, 9) or (pid == 1 and abs(cen.y) > 0.3):
                name += "_L" if cen.y > 0 else "_R"
            if pid == 1:
                name = ("Glass_Windscreen" if cen.x > 0.3 and abs(cen.y) < 0.3 else
                        "Glass_Back" if cen.x < -0.8 and abs(cen.y) < 0.3 else
                        ("Glass_Front" if cen.x > -0.25 else "Glass_Rear") + ("_L" if cen.y > 0 else "_R"))
            if pid == 9:
                name = "Taillamp_" + ("Lid" if abs(cen.y) < 0.45 or cen.x < -2.3 and abs(cen.y) < 0.6 else "Corner") + ("" if abs(cen.y) < 0.2 else ("_L" if cen.y > 0 else "_R"))
            pbm = bm_from_faces(sub, isl)
            while name in objs:
                name += "_2"
            objs[name] = pbm
        sub.free()
    bm.free()
    bpy.data.objects.remove(shell, do_unlink=True)
    link(src)

    sbm = bmesh.new()
    sbm.from_mesh(src.data)
    src_bvh = BVHTree.FromBMesh(sbm)
    sbm.free()
    global SRC_BVH
    SRC_BVH = src_bvh
    out = {}
    for name, pbm in objs.items():
        flange = None
        if name.startswith(("Door", "Hood", "Trunk", "Bumper")):
            flange = flange_mesh(pbm, 0.018, MI["jamb"], src_bvh)
        elif name == "Body_Shell":
            flange = flange_mesh(pbm, 0.03, MI["jamb"], src_bvh)
        elif name.startswith("Glass"):
            for f in pbm.faces:
                f.material_index = MI["glass"]
            offset_along_normals(pbm, -0.006)
        elif name.startswith("Headlamp"):
            for f in pbm.faces:
                f.material_index = MI["lens"]
            offset_along_normals(pbm, -0.002)
        elif name.startswith("Taillamp"):
            for f in pbm.faces:
                f.material_index = MI["lens_red"]
            offset_along_normals(pbm, -0.002)
        ob = bm_to_object(pbm, "Sabre_" + name, mats, coll)
        transfer_normals(ob, src)
        pbm.free()
        out[name] = ob
        if flange is not None:
            fo = bm_to_object(flange, "Sabre_" + name + "_Edge", mats, coll, smooth=False)
            flange.free()
            out[name + "_Edge"] = fo
    out["_src"] = src
    return out, F


def lamp_internals(objs, mats, coll, F):
    """Behind each lens: a housing copy pushed in, with our own LED graphics cut into it."""
    made = []
    for name, ob in list(objs.items()):
        if not name.startswith(("Headlamp", "Taillamp")):
            continue
        bm = bmesh.new()
        bm.from_mesh(ob.data)
        head = name.startswith("Headlamp")
        offset_along_normals(bm, -0.035 if head else -0.02)
        part = bm.faces.layers.int.new("part")
        for f in bm.faces:
            f.material_index = MI["housing"] if head else MI["lens_red"]
        if head:
            def blade(P, k):
                x, y, z = P[:, 0], P[:, 1], P[:, 2]
                ay = np.abs(y)
                lo, hi = head_lohi(ay)
                h = hi - lo
                a, b = (0.62, 0.74) if k == 0 else (0.22, 0.30)
                return smax(lo + a * h - z, z - (lo + b * h), 0.52 - ay, ay - 0.84, k=0.003)
            paint_region(bm, lambda P: blade(P, 0), MI["led"])
            paint_region(bm, lambda P: blade(P, 1), MI["led"])
            paint_region(bm, lambda P: smax(0.80 - np.abs(P[:, 1]), k=0.01), MI["amber"])
        else:
            def tail_led(P):
                x, y, z = P[:, 0], P[:, 1], P[:, 2]
                ay = np.abs(y)
                bar = smax(0.932 - z, z - 0.943, ay - 0.60, k=0.002)
                hook = smax(0.975 - z, z - 0.988, 0.48 - ay, k=0.002)
                vert = smax(0.82 - z, z - 0.988, 0.69 - ay, ay - 0.71, k=0.002)
                return np.minimum(np.minimum(bar, hook), vert)
            paint_region(bm, tail_led, MI["red_led"])
        h = bm_to_object(bm, ob.name.replace("Lamp", "Lamp").replace("_Lens", "") + "_Inner", mats, coll)
        h.name = ob.name + "_Inner"
        bm.free()
        made.append(h)
    return made


def arch_tubs(L, mats, coll):
    """Wheel-well liners: a part cylinder from the inner wall out to the body, and the inner wall."""
    c = L.c
    R = c["arch_r"]
    zc = c["tyre_d"] / 2
    obs = []
    for tag, ax, tr in (("F", c["WB"] / 2, c["track_f"]), ("R", -c["WB"] / 2, c["track_r"])):
        for s in (1, -1):
            yin = tr / 2 - 0.19
            yout = 0.94
            verts, faces = [], []
            n = 48
            th0 = math.asin(max(-1, min(1, (float(L.bot(ax)) - zc) / R)))
            angs = [math.pi - th0 - (math.pi - 2 * th0) * i / (n - 1) for i in range(n)]   # over the top
            for a in angs:
                x = ax + R * math.cos(a)
                z = zc + R * math.sin(a)
                verts.append((x, s * yin, z))
                verts.append((x, s * yout, z))
            for i in range(n - 1):
                faces.append((2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2))
            # inner wall: fan to the centre at floor level
            ci = len(verts)
            verts.append((ax, s * yin, zc + R * math.sin(th0)))
            for i in range(n - 1):
                faces.append((ci, 2 * i, 2 * i + 2))
            ob = mesh_object(f"Sabre_ArchLiner_{tag}{'L' if s > 0 else 'R'}", verts, faces, mats["liner"], coll)
            obs.append(ob)
    return obs


def arch_cladding(L, bvh, mats, coll):
    """Black textured arch flares: a band round each wheel opening standing 12 mm off the body."""
    c = L.c
    R = c["arch_r"]
    zc = c["tyre_d"] / 2
    obs = []
    for tag, ax in (("F", c["WB"] / 2), ("R", -c["WB"] / 2)):
        for s in (1, -1):
            verts, faces = [], []
            n = 56
            a0, a1 = math.radians(-8), math.radians(188)
            for i in range(n):
                a = a1 + (a0 - a1) * i / (n - 1)
                top = math.sin(a)
                wband = 0.085 + 0.02 * max(0.0, top)
                ring = []
                for r, lift, inset in ((R - 0.004, 0.008, 0.0), (R + 0.012, 0.027, 0.0), (R + wband, 0.02, 0.0),
                                       (R + wband + 0.014, 0.0, 0.0)):
                    x = ax + r * math.cos(a)
                    z = zc + r * math.sin(a)
                    hit, nrm = ray_surface(bvh, (x, s * 1.4, z), (0, -s, 0))
                    if hit is None:
                        y = s * float(L.w(x))
                    else:
                        y = hit.y
                    ring.append((x, y + s * lift, z))
                # a lip folding back into the well
                x = ax + (R - 0.004) * math.cos(a)
                z = zc + (R - 0.004) * math.sin(a)
                ring.insert(0, (x, ring[0][1] - s * 0.03, z))
                verts += ring
            m = 5
            for i in range(n - 1):
                for k in range(m - 1):
                    a_, b_ = i * m + k, (i + 1) * m + k
                    faces.append((a_, a_ + 1, b_ + 1, b_) if s > 0 else (a_, b_, b_ + 1, a_ + 1))
            ob = mesh_object(f"Sabre_ArchFlare_{tag}{'L' if s > 0 else 'R'}", verts, faces, mats["plastic"], coll, smooth=True)
            obs.append(ob)
    return obs


def sill_cladding(L, bvh, mats, coll):
    c = L.c
    obs = []
    xs = np.linspace(-c["WB"] / 2 + c["arch_r"] + 0.07, c["WB"] / 2 - c["arch_r"] - 0.07, 40)
    for s in (1, -1):
        verts, faces = [], []
        for x in xs:
            ring = []
            for z, lift in ((float(L.bot(x)) + 0.02, -0.02), (float(L.bot(x)) + 0.05, 0.012), (c["doors"]["sill"] - 0.02, 0.016),
                            (c["doors"]["sill"] - 0.004, 0.006), (c["doors"]["sill"] + 0.002, -0.004)):
                hit, _ = ray_surface(bvh, (x, s * 1.4, z), (0, -s, 0))
                y = hit.y if hit is not None else s * float(L.w(x))
                ring.append((x, y + s * lift, z))
            verts += ring
        m = 5
        for i in range(len(xs) - 1):
            for k in range(m - 1):
                a_, b_ = i * m + k, (i + 1) * m + k
                faces.append((a_, b_, b_ + 1, a_ + 1) if s > 0 else (a_, a_ + 1, b_ + 1, b_))
        obs.append(mesh_object(f"Sabre_SillCladding_{'L' if s > 0 else 'R'}", verts, faces, mats["plastic"], coll, smooth=True))
    return obs


def hood_scoop(L, bvh, mats, coll):
    """Our scoop: low and wide, two openings split by a centre rib, fading back into the hood."""
    x0, x1 = 1.60, 1.05          # front opening, back end
    hw = 0.29
    nu, nv = 24, 22
    verts, faces = [], []
    grid = []
    for j in range(nv):
        v = j / (nv - 1)
        x = x0 + (x1 - x0) * v
        row = []
        for i in range(nu):
            u = -1 + 2 * i / (nu - 1)
            taper = 1 - 0.18 * v
            y = u * hw * taper
            hit, _ = ray_surface(bvh, (x, y, 2.0), (0, 0, -1))
            zs = hit.z if hit is not None else 0.85
            hgt = 0.058 * (1 - v) ** 0.9 * (1 - abs(u) ** 6)
            row.append(len(verts))
            verts.append((x, y, zs + hgt + 0.002))
        grid.append(row)
    for j in range(nv - 1):
        for i in range(nu - 1):
            faces.append((grid[j][i], grid[j][i + 1], grid[j + 1][i + 1], grid[j + 1][i]))
    top = mesh_object("Sabre_HoodScoop", verts, faces, mats["paint"], coll, smooth=True)
    # the dark openings, either side of the rib
    for s in (1, -1):
        yv = []
        for (y0, y1) in ((0.022 * s, 0.27 * s),):
            ys = sorted((y0, y1))
            hit0, _ = ray_surface(bvh, (x0 - 0.002, ys[0], 2.0), (0, 0, -1))
            hit1, _ = ray_surface(bvh, (x0 - 0.002, ys[1], 2.0), (0, 0, -1))
            za, zb_ = hit0.z, hit1.z
            q = [(x0 + 0.003, ys[0], za + 0.006), (x0 + 0.003, ys[1], zb_ + 0.006),
                 (x0 + 0.003, ys[1], zb_ + 0.052), (x0 + 0.003, ys[0], za + 0.052)]
            mesh_object(f"Sabre_ScoopMesh_{'L' if s > 0 else 'R'}", q, [(0, 1, 2, 3)], mats["mesh"], coll)
    return top


def mirrors_handles(L, bvh, mats, coll):
    c = L.c
    obs = []
    xa = c["windows"]["a_base"]
    for s in (1, -1):
        sfx = "L" if s > 0 else "R"
        zb = float(L.belt(xa - 0.08))
        hit, _ = ray_surface(bvh, (xa - 0.10, s * 1.4, zb - 0.05), (0, -s, 0))
        y0 = hit.y if hit is not None else s * 0.86
        hous = ellipsoid(f"Sabre_Mirror_{sfx}", (xa - 0.14, y0 + s * 0.105, zb + 0.07), (0.075, 0.10, 0.055), mats["paint"], coll=coll)
        # flatten the back into a wedge
        for v in hous.data.vertices:   # local space: squash the front half into a wedge nose
            if v.co.x > 0:
                v.co.x *= 0.45
        cap = ellipsoid(f"Sabre_MirrorCap_{sfx}", (xa - 0.125, y0 + s * 0.105, zb + 0.07), (0.062, 0.098, 0.053), mats["trim"], coll=coll)
        for v in cap.data.vertices:    # local space: the black cap is the top half only
            if v.co.z < 0.01:
                v.co.z = 0.01 + (v.co.z - 0.01) * 0.15
            if v.co.x > 0:
                v.co.x *= 0.45
        gl = box(f"Sabre_MirrorGlass_{sfx}", (xa - 0.193, y0 + s * 0.105, zb + 0.068), (0.003, 0.082, 0.04), mats["mirror"], coll)
        stalk = box(f"Sabre_MirrorArm_{sfx}", (xa - 0.11, y0 + s * 0.025, zb + 0.035), (0.075, 0.04, 0.035), mats["trim"], coll, bevel=0.006)
        obs += [hous, cap, gl, stalk]
        for xd in (c["doors"]["front"] - 0.45, c["doors"]["mid"] - 0.30):
            zh = float(L.belt(xd)) - 0.085
            hit, nrm = ray_surface(bvh, (xd, s * 1.4, zh), (0, -s, 0))
            yh = hit.y if hit is not None else s * 0.88
            hd = box(f"Sabre_Handle_{sfx}_{'F' if xd > 0 else 'R'}", (xd, yh + s * 0.008, zh), (0.085, 0.012, 0.0125), mats["paint"], coll, bevel=0.008)
            pocket = box(f"Sabre_HandlePocket_{sfx}_{'F' if xd > 0 else 'R'}", (xd, yh + s * 0.001, zh), (0.092, 0.004, 0.02), mats["trim"], coll, bevel=0.004)
            obs += [hd, pocket]
    return obs


def small_parts(L, bvh, mats, coll):
    c = L.c
    obs = []
    # shark fin antenna
    xf = -1.20
    zt = float(L.top(xf))
    fin = ellipsoid("Sabre_Fin", (xf, 0, zt + 0.012), (0.09, 0.024, 0.04), mats["trim"], coll=coll)
    for v in fin.data.vertices:        # local space: flat base, raked back
        if v.co.z < 0:
            v.co.z *= 0.2
        v.co.z += max(0.0, -v.co.x) * 0.3 * max(0.0, v.co.z) / 0.04
    obs.append(fin)
    # wipers at the windscreen base
    xw = c["windscreen"]["base"] + 0.03
    for i, (y0, ln) in enumerate(((0.52, 0.62), (-0.04, 0.55))):
        pts = []
        for t in np.linspace(0, 1, 8):
            y = y0 - ln * t
            x = xw - 0.02 + 0.06 * t
            hit, _ = ray_surface(bvh, (x, y, 2.0), (0, 0, -1))
            pts.append((x, y, (hit.z if hit is not None else 0.95) + 0.012))
        verts, faces = [], []
        for k, p in enumerate(pts):
            verts += [(p[0], p[1], p[2] - 0.006), (p[0] - 0.008, p[1], p[2] + 0.004)]
        for k in range(len(pts) - 1):
            faces.append((2 * k, 2 * k + 1, 2 * k + 3, 2 * k + 2))
        ob = mesh_object(f"Sabre_Wiper_{i}", verts, faces, mats["plastic"], coll)
        sol = ob.modifiers.new("t", "SOLIDIFY")
        sol.thickness = 0.012
        apply_all(ob)
        obs.append(ob)
    # quad exhaust tips in the diffuser
    def xs_at(y, z, front):
        o = (4.0, y, z) if front else (-4.0, y, z)
        hit, _ = ray_surface(bvh, o, (-1, 0, 0) if front else (1, 0, 0), 8.0)
        return hit.x if hit is not None else (c['x_nose'] + 0.07 if front else c['x_tail'] - 0.07)
    xt = xs_at(0.0, 0.45, False)
    for s in (1, -1):
        for dy in (0.42, 0.53):
            tip = lathe(f"Sabre_Exhaust_{'L' if s > 0 else 'R'}{int(dy * 100)}",
                        [(0.040, -0.16), (0.045, -0.16), (0.045, 0.0), (0.041, 0.004), (0.035, -0.03)], mats["chrome"], segs=32, coll=coll)
            tip.rotation_euler = (0, 0, math.pi / 2)
            tip.location = (xt + 0.045, s * dy, 0.30)
            obs.append(tip)
    # diffuser fins
    for k, yy in enumerate((-0.30, -0.10, 0.10, 0.30)):
        obs.append(box(f"Sabre_DiffuserFin_{k}", (xt + 0.11, yy, 0.27), (0.12, 0.006, 0.035), mats["plastic"], coll))
    # front lip (splitter)
    xn = xs_at(0.0, 0.34, True)
    lip = box("Sabre_FrontLip", (xn - 0.07, 0, 0.165), (0.07, 0.72, 0.010), mats["plastic"], coll, bevel=0.008)
    obs.append(lip)
    # grille: four thick horizontal bars in the shield, a dark mesh behind them
    xg = xs_at(0.0, 0.70, True)
    for k, z in enumerate(np.linspace(0.425, 0.625, 4)):
        half = 0.355 + 0.115 * (z - 0.385) / 0.28 - 0.035
        obs.append(box(f"Sabre_GrilleBar_{k}", (xg - 0.03, 0, z), (0.015, half, 0.012), mats["trim"], coll, bevel=0.005))
    obs.append(box("Sabre_GrilleMesh", (xg - 0.07, 0, 0.525), (0.004, 0.47, 0.15), mats["mesh"], coll))
    obs.append(box("Sabre_LowerSlotMesh", (xn - 0.06, 0, 0.255), (0.004, 0.42, 0.06), mats["mesh"], coll))
    obs.append(box("Sabre_LowerSlotBar", (xn - 0.025, 0, 0.255), (0.012, 0.38, 0.008), mats["trim"], coll, bevel=0.004))
    for sgn in (1, -1):
        xc = xs_at(sgn * 0.66, 0.40, True)   # just above the opening; through it the ray finds nothing near
        obs.append(box(f"Sabre_CornerMesh_{'L' if sgn > 0 else 'R'}", (xc - 0.07, sgn * 0.645, 0.285), (0.004, 0.10, 0.075), mats["mesh"], coll))
    # badge blanks (our own logo comes later): front in the upper slot, back on the lid
    for nm, loc, rot in (("Front", (xg - 0.008, 0, 0.525), (0, math.pi / 2, 0)), ("Rear", (xs_at(0, 1.0, False) - 0.004, 0, 1.0), (0, -math.pi / 2, 0))):
        bpy.ops.mesh.primitive_cylinder_add(vertices=40, radius=1.0, depth=1.0, location=loc, rotation=rot)
        b = bpy.context.active_object
        b.name = f"Sabre_BadgeBlank_{nm}"
        b.scale = (0.022, 0.06, 0.006) if nm == "Front" else (0.024, 0.065, 0.006)
        bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
        b.data.materials.append(mats["badge"])
        bpy.ops.object.shade_smooth()
        for c_ in b.users_collection:
            c_.objects.unlink(b)
        link(b, coll)
        obs.append(b)
    # rear reflectors: upright slits in the black corners
    for sgn in (1, -1):
        xr = xs_at(sgn * 0.74, 0.47, False)
        obs.append(box(f"Sabre_Reflector_{'L' if sgn > 0 else 'R'}", (xr - 0.003, sgn * 0.74, 0.47), (0.006, 0.012, 0.045), mats["lens_red"], coll, bevel=0.003))
    # plate (blank, rear)
    obs.append(box("Sabre_Plate_Rear", (xs_at(0, 0.56, False) - 0.004, 0, 0.56), (0.004, 0.24, 0.055), mats["plate"], coll))
    return obs


def wheel(spec, tag, front, mats, coll):
    R = spec["tyre_d"] / 2
    tw = spec["tyre_w"]
    rr = spec["rim_d"] / 2
    h = tw / 2
    prof = [(rr + 0.008, -h * 0.86), (rr + 0.035, -h * 0.97), (R - 0.050, -h * 1.0), (R - 0.016, -h * 0.94),
            (R - 0.002, -h * 0.80), (R, -h * 0.55), (R, 0.0), (R, h * 0.55), (R - 0.002, h * 0.80),
            (R - 0.016, h * 0.94), (R - 0.050, h * 1.0), (rr + 0.035, h * 0.97), (rr + 0.008, h * 0.86)]
    parts = [lathe(f"Sabre_Tyre_{tag}", prof, mats["tyre"], segs=56, coll=coll)]
    parts.append(lathe(f"Sabre_Barrel_{tag}", [(rr - 0.03, -h * 0.80), (rr + 0.004, -h * 0.84), (rr + 0.004, -h * 0.60),
                                                 (rr - 0.012, -h * 0.40), (rr - 0.012, h * 0.55), (rr + 0.006, h * 0.78),
                                                 (rr + 0.012, h * 0.88), (rr - 0.006, h * 0.90), (rr - 0.020, h * 0.80)],
                       mats["rim"], segs=56, coll=coll))
    n = 6     # six twin spokes, our own design
    for i in range(n):
        base = 2 * math.pi * i / n
        for off in (-0.085, 0.085):
            a = base + off
            ca, sa = math.cos(a), math.sin(a)
            px, pz = -sa, ca
            r0, r1 = 0.07, rr - 0.014
            w0, w1 = 0.016, 0.012
            y0o, y1o = h * 0.25, h * 0.82
            y0i, y1i = y0o - 0.05, y1o - 0.035
            v = []
            for (r_, w_, yo, yi) in ((r0, w0, y0o, y0i), (r1, w1, y1o, y1i)):
                cx, cz = r_ * ca, r_ * sa
                v += [(cx - px * w_, yi, cz - pz * w_), (cx + px * w_, yi, cz + pz * w_),
                      (cx + px * w_, yo, cz + pz * w_), (cx - px * w_, yo, cz - pz * w_)]
            faces = [(0, 1, 2, 3), (4, 7, 6, 5), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)]
            ob = mesh_object(f"Sabre_Spoke_{tag}_{i}{'a' if off < 0 else 'b'}", v, faces, mats["rim"], coll)
            bev = ob.modifiers.new("bevel", "BEVEL")
            bev.width = 0.003
            bev.segments = 2
            parts.append(ob)
    parts.append(lathe(f"Sabre_Hub_{tag}", [(0.0, h * 0.30), (0.034, h * 0.30), (0.038, h * 0.27), (0.08, h * 0.22),
                                              (0.084, h * 0.05), (0.06, -h * 0.2)], mats["rim"], segs=36, coll=coll))
    parts.append(lathe(f"Sabre_Cap_{tag}", [(0.0, h * 0.315), (0.030, h * 0.312), (0.031, h * 0.29)], mats["badge"], segs=36, coll=coll))
    for i in range(5):
        a = 2 * math.pi * (i + 0.5) / 5
        bpy.ops.mesh.primitive_cylinder_add(vertices=6, radius=0.009, depth=0.02,
                                            location=(0.055 * math.cos(a), h * 0.28, 0.055 * math.sin(a)),
                                            rotation=(math.pi / 2, 0, 0))
        nut = bpy.context.active_object
        nut.name = f"Sabre_Nut_{tag}_{i}"
        nut.data.materials.append(mats["chrome"])
        for c_ in nut.users_collection:
            c_.objects.unlink(nut)
        link(nut, coll)
        parts.append(nut)
    rd = 0.1575 if front else 0.145
    parts.append(lathe(f"Sabre_Disc_{tag}", [(0.06, -h * 0.05), (rd, -h * 0.05), (rd, -h * 0.30), (0.06, -h * 0.30), (0.06, -h * 0.05)],
                       mats["disc"], segs=48, coll=coll, smooth=False))
    cal = lathe(f"Sabre_Caliper_{tag}", [(rd - 0.045, -h * 0.42), (rd + 0.022, -h * 0.42), (rd + 0.025, h * 0.08),
                                           (rd - 0.045, h * 0.08), (rd - 0.045, -h * 0.42)], mats["caliper"], segs=12, coll=coll, smooth=False)
    for v in cal.data.vertices:
        a = math.atan2(v.co.z, v.co.x)
        r_ = math.hypot(v.co.x, v.co.z)
        a2 = math.radians(100) + (a + math.pi) / (2 * math.pi) * math.radians(65)
        v.co.x, v.co.z = r_ * math.cos(a2), r_ * math.sin(a2)
        if not front:
            v.co.x = -v.co.x
    return parts, cal


def join(objs, name):
    for o in objs:
        if o.modifiers:
            apply_all(o)
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    ob = bpy.context.active_object
    ob.name = name
    return ob


def rough_cabin(L, shell_obs, mats, coll):
    """Rough cabin for v1 so the glass shows a car, not an empty shell: an inner skin, seats, dash."""
    obs = []
    c = L.c
    # inner skin: the shell and doors around the cabin copied 25 mm in, facing inward
    for name, ob in shell_obs.items():
        if name.endswith("_Edge") or not (name == "Body_Shell" or name.startswith(("Door", "Trunk", "Hood"))):
            continue
        bm = bmesh.new()
        bm.from_mesh(ob.data)
        bm.normal_update()
        keep = []
        for f in bm.faces:
            cen = f.calc_center_median()
            if f.material_index == MI["jamb"]:
                continue
            if name == "Body_Shell" and not (-2.05 < cen.x < 0.98 and cen.z > 0.20):
                continue
            keep.append(f)
        sub = bm_from_faces(bm, keep)
        offset_along_normals(sub, -0.03)
        bmesh.ops.reverse_faces(sub, faces=sub.faces)
        for f in sub.faces:
            f.material_index = MI["inner_panel"] if name.startswith(("Hood", "Trunk")) else MI["interior"]
        obs.append(bm_to_object(sub, f"Sabre_InnerSkin_{name}", mats, coll))
        sub.free()
        bm.free()
    return obs


def build(plan):
    spec = plan["car"]
    L = Lines(spec)
    mats = materials(spec)
    col_ext = bpy.data.collections.new("Sabre_Exterior")
    col_cab = bpy.data.collections.new("Sabre_Cabin")
    col_whl = bpy.data.collections.new("Sabre_Wheels")
    for cc in (col_ext, col_cab, col_whl):
        bpy.context.scene.collection.children.link(cc)

    panels, F = build_body(L, mats, col_ext)
    src = panels.pop("_src")
    inner = lamp_internals(panels, mats, col_ext, F)
    bvh = obj_bvh([o for n, o in panels.items() if not n.startswith(("Glass", "Head", "Tail"))])
    parts = list(panels.values()) + inner
    parts += arch_tubs(L, mats, col_ext)
    parts += arch_cladding(L, bvh, mats, col_ext)
    parts += sill_cladding(L, bvh, mats, col_ext)
    parts.append(hood_scoop(L, bvh, mats, col_ext))
    parts += [o for o in col_ext.objects if o.name.startswith("Sabre_ScoopMesh")]
    parts += mirrors_handles(L, bvh, mats, col_ext)
    parts += small_parts(L, bvh, mats, col_ext)
    cabin = rough_cabin(L, panels, mats, col_cab)
    import layers_sabre as LK
    LK.H = sys.modules[__name__]
    layer_colls = {}
    for nm in ("Cabin", "EngineBay", "Chassis", "Trunk", "Structure"):
        cc = col_cab if nm == "Cabin" else bpy.data.collections.new("Sabre_" + nm)
        if nm != "Cabin":
            bpy.context.scene.collection.children.link(cc)
        layer_colls[nm] = cc
    cabin += LK.build_layers(L, panels, mats, layer_colls)

    root = empty("Car", coll=col_ext)
    body = empty("Car_Body", root, coll=col_ext)
    for ob in set(parts + cabin):
        if ob.parent is None and ob.type == "MESH":
            ob.parent = body
    # scoop and its mesh ride on the hood; inner lamp parts ride with their lens
    hood = panels.get("Hood")
    for ob in col_ext.objects:
        if ob.name.startswith(("Sabre_HoodScoop", "Sabre_ScoopMesh")) and hood:
            ob.parent = hood

    R = spec["tyre_d"] / 2
    for tag, ax, tr, front in (("FL", spec["WB"] / 2, spec["track_f"], True), ("FR", spec["WB"] / 2, spec["track_f"], True),
                               ("RL", -spec["WB"] / 2, spec["track_r"], False), ("RR", -spec["WB"] / 2, spec["track_r"], False)):
        side = 1 if tag.endswith("L") else -1
        hub = empty(f"Wheel_{tag}", root, (ax, side * tr / 2, R), coll=col_whl)
        steer = empty(f"Wheel_{tag}_Steer", hub, coll=col_whl)
        spin = empty(f"Wheel_{tag}_Spin", steer, coll=col_whl)
        wparts, cal = wheel(spec, tag, front, mats, col_whl)
        spinning = join(wparts, f"Sabre_Wheel_{tag}")
        for ob in (spinning, cal):
            if side < 0:
                ob.scale = (1, -1, 1)
                bpy.context.view_layer.objects.active = ob
                bpy.ops.object.select_all(action="DESELECT")
                ob.select_set(True)
                bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
                bpy.ops.object.mode_set(mode="EDIT")
                bpy.ops.mesh.select_all(action="SELECT")
                bpy.ops.mesh.flip_normals()
                bpy.ops.object.mode_set(mode="OBJECT")
        spinning.parent = spin
        cal.parent = steer
    bpy.data.objects.remove(src, do_unlink=True)
    return root, L


def count_tris():
    dg = bpy.context.evaluated_depsgraph_get()
    tris = {}
    for ob in bpy.data.objects:
        if ob.type == "MESH":
            me = ob.evaluated_get(dg).to_mesh()
            tris[ob.name] = sum(len(p.vertices) - 2 for p in me.polygons)
            ob.evaluated_get(dg).to_mesh_clear()
    return tris


def main():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else sys.argv[1:]
    plan = json.load(open(argv[0]))
    blend = argv[argv.index("--blend") + 1] if "--blend" in argv else None
    glb = argv[argv.index("--glb") + 1] if "--glb" in argv else None
    bpy.ops.wm.read_factory_settings(use_empty=True)
    build(plan)
    tris = count_tris()
    print("TRIS", sum(tris.values()), "objects", len(tris))
    for k, v in sorted(tris.items(), key=lambda kv: -kv[1])[:12]:
        print("  ", k, v)
    if blend:
        bpy.ops.wm.save_as_mainfile(filepath=blend)
        print("saved", blend)
    if glb:
        # game file: the outside, the wheels and the cabin seen through the glass
        keep = {"Sabre_Exterior", "Sabre_Wheels", "Sabre_Cabin"}
        for ob in bpy.data.objects:
            ob.select_set(ob.users_collection[0].name in keep)
        bpy.ops.export_scene.gltf(filepath=glb, export_format="GLB", use_selection=True, export_apply=True, export_yup=True)
        print("saved", glb)
    full = argv[argv.index("--glb-full") + 1] if "--glb-full" in argv else None
    if full:
        for ob in bpy.data.objects:
            ob.select_set(True)
        bpy.ops.export_scene.gltf(filepath=full, export_format="GLB", use_selection=True, export_apply=True, export_yup=True)
        print("saved", full)

if __name__ == "__main__":
    main()
