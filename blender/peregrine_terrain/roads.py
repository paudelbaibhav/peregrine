# Layer 5 (the road): the surfaces no photo texture covers, as Blender procedural materials (built-in nodes only),
# baked to seamless texture sets for the browser with the same bake as the grounds (grounds.bake_ground).
#   asphalt   - dark Nepal highway tarmac: fine stones in the tar, lighter worn stones, tone patches, a few cracks
#   slabs     - grey stone slabs of the narrow alley (C1 in REFERENCES.md), laid in rows, dark joints
#   brickwall - red Newar brick in running bond with pale lime mortar (C1, C4), for the city's walls
# The photo textures he picked (Poly Haven) are packed by tools/road/make_road_textures.py, not here.
#
# Noise-only recipes run in 4D so the torus bake tiles them (as the grounds do). Brick and slab rows can't run on a
# torus, so their cells are worked out from the plain UV square with whole numbers of bricks per tile (seamless too),
# and each cell's own colour comes from a White Noise of its cell number.
import math
import bpy
from . import grounds
from .grounds import G, _group

grounds.TILE_M.update({'asphalt': 4.0, 'slabs': 4.0, 'brickwall': 2.0})
grounds.DEPTH.update({'asphalt': 2.0, 'slabs': 3.0, 'brickwall': 3.0})


def build_asphalt():
    t, g, v, w, out = _group('PG Ground asphalt')
    tone = g.noise(v, w, 0.35, 3, 0.5)                       # big soft patches, a road is never one grey
    mid = g.noise(v, w, 2.2, 5, 0.6)
    agg = g.voronoi(v, w, 55.0, 'F1', 1.0)                    # stones in the tar, about 2 cm
    agg_e = g.voronoi(v, w, 55.0, 'DISTANCE_TO_EDGE', 1.0)
    fine = g.noise(v, w, 160.0, 4, 0.7)
    crack_n = g.noise(v, w, 1.6, 6, 0.65, 0.4)
    base = g.ramp(tone.outputs['Fac'], [(0.3, (0.040, 0.040, 0.042)), (0.55, (0.055, 0.055, 0.056)), (0.75, (0.072, 0.071, 0.070))])
    col = g.mix(g.math('MULTIPLY', mid.outputs['Fac'], 0.35), base.outputs['Color'], (0.030, 0.030, 0.031), 'MULTIPLY')
    # a share of the stones worn pale (each stone picks its shade from its cell)
    stone = g.ramp(agg.outputs['Color'], [(0.0, (0.045, 0.045, 0.046)), (0.55, (0.06, 0.06, 0.06)), (0.8, (0.11, 0.105, 0.10)), (1.0, (0.16, 0.155, 0.15))])
    face = g.math('MULTIPLY', agg_e.outputs['Distance'], 6.0, True)
    col = g.mix(g.math('MULTIPLY', face, 0.75), col, stone.outputs['Color'])
    col = g.mix(g.math('MULTIPLY', fine.outputs['Fac'], 0.25), col, (0.02, 0.02, 0.02), 'MULTIPLY')
    # thin cracks: where a distorted noise crosses 0.5
    band = g.math('ABSOLUTE', g.math('SUBTRACT', crack_n.outputs['Fac'], 0.5))
    crack = g.math('SUBTRACT', 1.0, g.math('MULTIPLY', band, 90.0), True)
    gate = g.ramp(g.noise(v, w, 0.5, 2, 0.5).outputs['Fac'], [(0.58, (0, 0, 0)), (0.66, (1, 1, 1))])
    crack = g.math('MULTIPLY', crack, gate.outputs['Color'])
    col = g.mix(g.math('MULTIPLY', crack, 0.9), col, (0.012, 0.012, 0.012))
    h = g.math('SUBTRACT', g.math('ADD', g.math('MULTIPLY', face, 0.6), g.math('MULTIPLY', fine.outputs['Fac'], 0.3)), g.math('MULTIPLY', crack, 0.6))
    rough = g.math('ADD', 0.80, g.math('SUBTRACT', g.math('MULTIPLY', fine.outputs['Fac'], 0.12), g.math('MULTIPLY', face, 0.08)))
    g.link(col, out.inputs['Color']); g.link(rough, out.inputs['Roughness']); g.link(h, out.inputs['Height'])


def _cells(g, tile, cols, rows, stagger):
    """From the bake plane's UV square: per-cell numbers (wrapped, so the tile is seamless), and distance from the
    cell's edge in metres. cols, rows: whole cells per tile; stagger: shift every other row by half a cell."""
    uv = g.node('ShaderNodeTexCoord'); sep = g.node('ShaderNodeSeparateXYZ'); g.link(uv.outputs['UV'], sep.inputs[0])
    x = g.math('MULTIPLY', sep.outputs['X'], cols); y = g.math('MULTIPLY', sep.outputs['Y'], rows)
    row = g.math('FLOOR', y)
    if stagger == 'random':      # every row shifted by its own random amount (laid stone, not machine-made)
        rv = g.node('ShaderNodeCombineXYZ'); g.link(row, rv.inputs[1]); rv.inputs[2].default_value = 7.0
        rn = g.node('ShaderNodeTexWhiteNoise', noise_dimensions='3D'); g.link(rv.outputs[0], rn.inputs['Vector'])
        shift = rn.outputs['Value']
    else:
        shift = g.math('MULTIPLY', g.math('FLOORED_MODULO', row, 2.0), 0.5 if stagger else 0.0)
    xs = g.math('ADD', x, shift)
    col = g.math('FLOORED_MODULO', g.math('FLOOR', xs), cols)
    fx = g.math('FRACT', xs); fy = g.math('FRACT', y)
    cw, ch = tile / cols, tile / rows
    ex = g.math('MULTIPLY', g.math('MINIMUM', fx, g.math('SUBTRACT', 1.0, fx)), cw)
    ey = g.math('MULTIPLY', g.math('MINIMUM', fy, g.math('SUBTRACT', 1.0, fy)), ch)
    edge = g.math('MINIMUM', ex, ey)
    cv = g.node('ShaderNodeCombineXYZ'); g.link(col, cv.inputs[0]); g.link(row, cv.inputs[1])
    wn = g.node('ShaderNodeTexWhiteNoise', noise_dimensions='3D'); g.link(cv.outputs[0], wn.inputs['Vector'])
    return wn, edge


def _brickish(name, tile, cols, rows, stagger, joint, colours, joint_col, chip, detail_scale):
    """A cell material: each cell its own colour, joints between, chipped edges, surface grain. Uses plain UV,
    so it is baked with the 'uvplain' mapping (see bake)."""
    t, g, v, w, out = _group('PG Ground ' + name)
    wn, edge = _cells(g, tile, cols, rows, stagger)
    grain = g.noise(v, w, detail_scale, 6, 0.6)
    chipn = g.noise(v, w, detail_scale * 0.4, 4, 0.6)
    cellc = g.ramp(wn.outputs['Color'], colours)
    stain = g.noise(v, w, 0.8, 4, 0.55)
    shade = g.math('ADD', 0.62, g.math('MULTIPLY', grain.outputs['Fac'], 0.55))         # grain across each cell
    shade = g.math('MULTIPLY', shade, g.math('ADD', 0.8, g.math('MULTIPLY', stain.outputs['Fac'], 0.35)))  # soft stains
    col = g.mix(1.0, cellc.outputs['Color'], shade, 'MULTIPLY')
    # joint: width grows where the chip noise is high (worn, uneven edges)
    jw = g.math('ADD', joint, g.math('MULTIPLY', chipn.outputs['Fac'], chip))
    inj = g.math('LESS_THAN', edge, jw)
    soft = g.math('SUBTRACT', 1.0, g.math('DIVIDE', g.math('SUBTRACT', edge, jw), joint * 2.0), True)
    col = g.mix(inj, col, joint_col)
    h = g.math('SUBTRACT', g.math('ADD', 0.7, g.math('MULTIPLY', grain.outputs['Fac'], 0.3)), g.math('ADD', g.math('MULTIPLY', inj, 0.6), g.math('MULTIPLY', soft, 0.2)))
    rough = g.math('ADD', 0.78, g.math('MULTIPLY', inj, 0.18))
    g.link(col, out.inputs['Color']); g.link(rough, out.inputs['Roughness']); g.link(h, out.inputs['Height'])


def build_slabs():
    _brickish('slabs', 4.0, 4, 8, 'random', 0.008, [(0.0, (0.13, 0.125, 0.12)), (0.35, (0.17, 0.165, 0.155)), (0.7, (0.115, 0.11, 0.10)), (1.0, (0.20, 0.19, 0.175))],
              (0.030, 0.034, 0.024), 0.016, 30.0)


def build_brickwall():
    _brickish('brickwall', 2.0, 8, 32, True, 0.005, [(0.0, (0.30, 0.075, 0.040)), (0.3, (0.36, 0.10, 0.055)), (0.6, (0.24, 0.065, 0.035)), (0.85, (0.40, 0.14, 0.08)), (1.0, (0.20, 0.06, 0.04))],
              (0.33, 0.30, 0.26), 0.004, 25.0)


BUILDERS = {'asphalt': build_asphalt, 'slabs': build_slabs, 'brickwall': build_brickwall}
PLAIN_UV = {'slabs', 'brickwall'}   # cells from the plain UV square (seamless by whole cell counts)


def build_all():
    for f in BUILDERS.values(): f()
