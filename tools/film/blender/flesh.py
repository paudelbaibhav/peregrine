"""Skin for the film people: light goes into it, blood under it is uneven, pores and fine lines in it, oil on it. Attributes that may be on the mesh (0..1): 'red' (knuckles, ears, nose, lips), 'dark' (stubble under the skin, round the eyes), 'oil', 'line' (creases)."""
from stage import *
def skin(name, base='#a36d48', scale=1., red='#9a4633', dark='#40302b', wet=1., pores=1.):
    m, N, L, p = nodes(name); co = N.new('ShaderNodeTexCoord'); at = N.new('ShaderNodeAttribute'); at.attribute_name = 'rest'; P = at.outputs['Vector']
    def tex(kind, sc_, detail=3, rough=.5): n = N.new(kind); n.inputs['Scale'].default_value = sc_ / scale; ('Detail' in n.inputs) and setattr(n.inputs['Detail'], 'default_value', detail); L.new(P, n.inputs['Vector']); return n
    def mix(f, a, b, mode='MIX'):
        x = N.new('ShaderNodeMix'); x.data_type = 'RGBA'; x.blend_type = mode
        for s, v in ((x.inputs['Factor'], f), (x.inputs[6], a), (x.inputs[7], b)): L.new(v, s) if hasattr(v, 'links') else setattr(s, 'default_value', v)
        return x.outputs[2]
    def ma(op, a, b=0.):
        x = N.new('ShaderNodeMath'); x.operation = op
        for s, v in ((x.inputs[0], a), (x.inputs[1], b)): L.new(v, s) if hasattr(v, 'links') else setattr(s, 'default_value', v)
        return x.outputs[0]
    def ramp(v, a, b): x = N.new('ShaderNodeMapRange'); x.interpolation_type = 'SMOOTHSTEP'; x.inputs[1].default_value, x.inputs[2].default_value = a, b; L.new(v, x.inputs[0]); return x.outputs[0]
    def own(n): x = N.new('ShaderNodeAttribute'); x.attribute_name = n; return x.outputs['Fac']
    c = lin(base); big, mid, fine = tex('ShaderNodeTexNoise', 26, 4), tex('ShaderNodeTexNoise', 130, 4), tex('ShaderNodeTexNoise', 700, 2); col = mix(ma('MULTIPLY', ramp(big.outputs[0], .35, .75), .16), c, lin(red)); col = mix(ma('MULTIPLY', ramp(mid.outputs[0], .5, .8), .42), col, tuple(v * .60 for v in c[:3]) + (1,)); col = mix(ma('MULTIPLY', own('red'), .36), col, lin(red)); col = mix(ma('MULTIPLY', own('dark'), .55), col, lin(dark)); mo = tex('ShaderNodeTexVoronoi', 62, 0); mo.feature = 'F1'; rnd = N.new('ShaderNodeSeparateColor'); L.new(mo.outputs['Color'], rnd.inputs[0]); col = mix(ma('MULTIPLY', ma('MULTIPLY', ma('SUBTRACT', 1., ramp(mo.outputs['Distance'], .035, .075)), ma('GREATER_THAN', rnd.outputs[0], .80)), .55 * max(0., pores * 1.4 - .4)), col, tuple(v * .30 for v in c[:3]) + (1,)); L.new(col, p.inputs['Base Color'])      # (a few small moles)
    v = N.new('ShaderNodeTexVoronoi'); v.inputs['Scale'].default_value = 1150 / scale; v.feature = 'F1'; L.new(P, v.inputs['Vector']); v2 = N.new('ShaderNodeTexVoronoi'); v2.inputs['Scale'].default_value = 620 / scale; v2.feature = 'DISTANCE_TO_EDGE'; L.new(P, v2.inputs['Vector'])
    h = ma('ADD', ma('MULTIPLY', ramp(v.outputs['Distance'], .05, .38), .42 * pores), ma('ADD', ma('MULTIPLY', ramp(v2.outputs['Distance'], 0, .16), .20 * pores), ma('ADD', ma('MULTIPLY', fine.outputs[0], .55), ma('MULTIPLY', own('line'), -2.2)))); b = N.new('ShaderNodeBump'); b.inputs['Strength'].default_value = .75; b.inputs['Distance'].default_value = .00062 * scale; L.new(h, b.inputs['Height']); L.new(b.outputs[0], p.inputs['Normal'])
    r = ma('SUBTRACT', ma('ADD', ma('ADD', .455, ma('MULTIPLY', mid.outputs[0], .14)), ma('MULTIPLY', ramp(v.outputs['Distance'], .05, .4), -.05)), ma('MULTIPLY', own('oil'), .16 * wet)); L.new(r, p.inputs['Roughness']); p.inputs['Specular IOR Level'].default_value = .42; p.inputs['Subsurface Weight'].default_value = .85; p.inputs['Subsurface Radius'].default_value = (1., .38, .22); p.inputs['Subsurface Scale'].default_value = .0019 * scale; p.inputs['Coat Weight'].default_value = .06 * wet; p.inputs['Coat Roughness'].default_value = .3; p.inputs['Sheen Weight'].default_value = .06; return m
def keep(o, rest, **k):
    """rest: where the points are on the standing figure (so that the pores stay where they are when it moves)"""
    a = o.data.attributes.new('rest', 'FLOAT_VECTOR', 'POINT'); a.data.foreach_set('vector', np.asarray(rest, np.float32).ravel())
    for n in ('red', 'dark', 'oil', 'line'): q = o.data.attributes.new(n, 'FLOAT', 'POINT'); q.data.foreach_set('value', np.asarray(k.get(n, np.zeros(len(rest))), np.float32))
