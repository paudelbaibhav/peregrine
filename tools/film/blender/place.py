"""The game's own places in film light: shapes from tools/film/dump.js + pack.py; bare colours, directions and gloss are laid on them from the film camera, so what the game's own shaders make (roads, earth, paint, houses) is there, and Cycles lights it."""
import json, math, os, numpy as np, bpy; from stage import *; import stage
from mathutils import Matrix, Vector
class Place:
    def __init__(s, folder, name, cam=None, haze=(.0009, '#b9c7d6'), sky=None, coat=1., skip=None, act=None):
        import re; J = json.load(open(f'{folder}/{name}.json')); D = np.load(f'{folder}/{name}.npz'); s.J, s.f, s.name = J, folder, name; s.cams = {c['id']: c for c in J['cams']}; s.haze = haze; s.groups = []; s.car = []; s.objs = []; s.moving = []; cam = cam or J['cams'][0]['id']; s.imgs = [bpy.data.images.load(f'{folder}/{name}_{cam}_{n}.webp') for n in ('colour', 'way', 'gloss')]; s.imgs[1].colorspace_settings.name = s.imgs[2].colorspace_settings.name = 'Non-Color'; s.nc, s.nax = [], []; held = [bpy.data.images.load(f'{folder}/{name}_{cam}_held{n}.webp') for n in ('colour', 'way', 'gloss')] if os.path.exists(f'{folder}/{name}_{cam}_heldcolour.webp') else s.imgs; held[1].colorspace_settings.name = held[2].colorspace_settings.name = 'Non-Color'; s.group, s.group2 = s.seen_group(), s.seen_group(True, held); own = os.path.exists(f'{folder}/{name}_{cam}_carcolour.webp'); im_ = [bpy.data.images.load(f'{folder}/{name}_{cam}_car{n}.webp') for n in ('colour', 'way', 'gloss')] if own else s.imgs; im_[1].colorspace_settings.name = im_[2].colorspace_settings.name = 'Non-Color'; s.carg = (s.seen_group(False, im_), s.seen_group(True, im_)); s.from_(s.cams[cam]); M = {}; mesh_ = {}
        low = {}
        for L in J['list']:      # the game shows far trees as flat pictures: here they get the simplest real shape of their kind
            n = L['name'] or ''
            if n.startswith('tree-') and n.endswith('-low'): low.setdefault(n.split('-')[1], {})[n.split('-')[2]] = L
        for L in list(J['list']):
            n = (L['name'] or '').split('-')
            if n[0] == 'tree' and n[-1] in ('card', 'far') and n[1] in low: J['list'] += [dict(q, k=L['k'], ids=None, name='tree-' + n[1] + '-away') for q in low[n[1]].values()]
        for L in J['list']:
            if skip and re.search(skip, L['name'] or '') or re.search(r'^tree-(?!rock).*-(far|card)$', L['name'] or ''): continue
            k, of = L['k'], L['of']; E = s.shape(of); ms = np.array(L['mm'])[E['m']]; ids = L.get('ids'); mov = act is not None and ids is not None and any(i in act.J['moves'] for i in ids); key = of if not mov else of + '#' + k
            if key not in mesh_:
                P, T = E['P'], E['T'].astype(np.int32); me = bpy.data.meshes.new(L['name'] or 'thing'); me.vertices.add(len(P)); me.vertices.foreach_set('co', P.ravel()); me.loops.add(T.size); me.loops.foreach_set('vertex_index', T.ravel()); me.polygons.add(len(T)); me.polygons.foreach_set('loop_start', np.arange(0, T.size, 3, dtype=np.int32)); u, inv = np.unique(ms, return_inverse=True)
                for i in u:
                    q = J['mats'][i]; kk = (i, L['car'], mov); 
                    if kk not in M: M[kk] = s.material(q, L['car'], coat, mov)
                    me.materials.append(M[kk])
                me.polygons.foreach_set('material_index', inv.astype(np.int32)); 
                if 'u' in E: uv = me.uv_layers.new(name='UV'); uv.data.foreach_set('uv', E['u'][T.ravel()].ravel())
                me.update(calc_edges=True); me.shade_smooth()
                if 'n' in E: n = E['n'].astype(np.float32) / 127; n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-9; me.normals_split_custom_set_from_vertices(n)
                mesh_[key] = me
                if mov: A = D['M' + k][0].astype(float); q0 = P @ A[:3, :3].T + A[:3, 3]; at = me.attributes.new('seat', 'FLOAT_VECTOR', 'POINT'); at.data.foreach_set('vector', q0.astype(np.float32).ravel())
            for ii, A in enumerate(D['M' + k]):
                me_ = mesh_[key]
                if mov and ii: me_ = me_.copy(); A2 = A.astype(float); P_ = E['P']; me_.attributes['seat'].data.foreach_set('vector', (P_ @ A2[:3, :3].T + A2[:3, 3]).astype(np.float32).ravel())
                o = bpy.data.objects.new(L['name'] or 'thing', me_); o.matrix_world = Matrix(A.tolist()); stage.sc.collection.objects.link(o); s.objs.append(o); (re.match(r'tree-.*-shadow$', L['name'] or '')) and setattr(o, 'visible_camera', False); mov and s.moving.append((o, ids[ii])); L['car'] and s.car.append((o, o.matrix_world.copy()))
        print(name, len(s.objs), 'things', flush=True)
    KEEP = {}
    def shape(s, h):
        if h not in Place.KEEP: q = np.load(f'{s.f}/m/{h}.npz'); Place.KEEP[h] = {k: q[k] for k in q.files}
        return Place.KEEP[h]
    def seen_group(s, moving=False, imgs=None):
        """where a point of the world lies in the camera's picture, and what the picture says there"""
        g = bpy.data.node_groups.new('seen', 'ShaderNodeTree'); N, L = g.nodes, g.links; [g.interface.new_socket(n, in_out='OUTPUT', socket_type=t) for n, t in (('Colour', 'NodeSocketColor'), ('Normal', 'NodeSocketVector'), ('Rough', 'NodeSocketFloat'), ('Metal', 'NodeSocketFloat'), ('In', 'NodeSocketFloat'))]; out = N.new('NodeGroupOutput'); geo = N.new('ShaderNodeNewGeometry')
        def vm(op, a, b): x = N.new('ShaderNodeVectorMath'); x.operation = op; [L.new(v, x.inputs[i]) if hasattr(v, 'links') else setattr(x.inputs[i], 'default_value', v) for i, v in enumerate((a, b))]; return x
        def ma(op, a, b): x = N.new('ShaderNodeMath'); x.operation = op; [L.new(v, x.inputs[i]) if hasattr(v, 'links') else setattr(x.inputs[i], 'default_value', v) for i, v in enumerate((a, b))]; return x.outputs[0]
        sa = N.new('ShaderNodeAttribute'); sa.attribute_name = 'seat'; d = vm('SUBTRACT', sa.outputs['Vector'] if moving else geo.outputs['Position'], (0, 0, 0)); s.nc.append(d); ax = []
        for i in range(3): x = vm('DOT_PRODUCT', d.outputs[0], (0, 0, 0)); ax.append(x)
        s.nax.append(ax); z = ma('MAXIMUM', ax[2].outputs['Value'], .01); u = ma('ADD', ma('DIVIDE', ax[0].outputs['Value'], z), .5); v = ma('ADD', ma('DIVIDE', ax[1].outputs['Value'], z), .5); c = N.new('ShaderNodeCombineXYZ'); L.new(u, c.inputs[0]); L.new(v, c.inputs[1]); T = []
        for im in imgs or s.imgs: t = N.new('ShaderNodeTexImage'); t.image = im; t.extension = 'EXTEND'; L.new(c.outputs[0], t.inputs[0]); T.append(t)
        s.n_t = T; L.new(T[0].outputs[0], out.inputs['Colour']); se = N.new('ShaderNodeSeparateXYZ'); q = vm('SUBTRACT', vm('SCALE', T[1].outputs[0], (0, 0, 0)).outputs[0], (1, 1, 1)); q.inputs[0].links[0].from_node.inputs['Scale'].default_value = 2.; L.new(q.outputs[0], se.inputs[0]); cn = N.new('ShaderNodeCombineXYZ'); L.new(se.outputs[0], cn.inputs[0]); L.new(ma('MULTIPLY', se.outputs[2], -1.), cn.inputs[1]); L.new(se.outputs[1], cn.inputs[2]); nn = vm('NORMALIZE', cn.outputs[0], (0, 0, 0)); mx = N.new('ShaderNodeMix'); mx.data_type = 'VECTOR'
        agree = 0. if moving else ma('GREATER_THAN', vm('DOT_PRODUCT', nn.outputs[0], geo.outputs['Normal']).outputs['Value'], .45); inside = ma('MULTIPLY', ma('LESS_THAN', ma('ABSOLUTE', ma('SUBTRACT', u, .5), 0), .5), ma('LESS_THAN', ma('ABSOLUTE', ma('SUBTRACT', v, .5), 0), .5)); L.new(ma('MULTIPLY', agree, inside), mx.inputs['Factor']); L.new(geo.outputs['Normal'], mx.inputs[4]); L.new(nn.outputs[0], mx.inputs[5]); L.new(mx.outputs[1], out.inputs['Normal']); sg = N.new('ShaderNodeSeparateColor'); L.new(T[2].outputs[0], sg.inputs[0]); L.new(sg.outputs[0], out.inputs['Rough']); L.new(sg.outputs[1], out.inputs['Metal']); L.new(inside, out.inputs['In']); return g
    def from_(s, c):
        """the camera that the pictures were seen from (its row in the json)"""
        m = np.array(c['m']).reshape(4, 4).T; S = np.array([[1, 0, 0], [0, 0, -1], [0, 1, 0.]]); A = S @ m[:3, :3]; h = 2 * math.tan(math.radians(c['fov'] / 2)); w = h * c['w'] / c['h']; s.now = c
        for d, ax in zip(s.nc, s.nax): d.inputs[1].default_value = c['p']; ax[0].inputs[1].default_value = A[:, 0] / w; ax[1].inputs[1].default_value = A[:, 1] / h; ax[2].inputs[1].default_value = -A[:, 2]
    def camera(s, o, c, fov_only=False):
        """sets the Blender camera to stand where that one stood"""
        m = np.array(c['m']).reshape(4, 4).T; S = np.array([[1, 0, 0], [0, 0, -1], [0, 1, 0.]]); A = np.eye(4); A[:3, :3] = S @ m[:3, :3]; A[:3, 3] = c['p']; o.matrix_world = Matrix(A.tolist()); o.data.sensor_fit = 'HORIZONTAL'; h = math.tan(math.radians(c['fov'] / 2)); o.data.lens = o.data.sensor_width / 2 / (h * c['w'] / c['h'])
    def far(s, N, L, shader, m):      # the air between
        if not s.haze: return shader
        cd = N.new('ShaderNodeCameraData'); x = N.new('ShaderNodeMath'); x.operation = 'MULTIPLY'; x.inputs[1].default_value = -s.haze[0]; L.new(cd.outputs['View Distance'], x.inputs[0]); e = N.new('ShaderNodeMath'); e.operation = 'EXPONENT'; L.new(x.outputs[0], e.inputs[0]); lp = N.new('ShaderNodeLightPath'); f = N.new('ShaderNodeMath'); f.operation = 'SUBTRACT'; f.inputs[0].default_value = 1; L.new(e.outputs[0], f.inputs[1]); f2 = N.new('ShaderNodeMath'); f2.operation = 'MULTIPLY'; L.new(f.outputs[0], f2.inputs[0]); L.new(lp.outputs['Is Camera Ray'], f2.inputs[1]); em = N.new('ShaderNodeEmission'); em.inputs[0].default_value = lin(s.haze[1]); em.inputs[1].default_value = s.haze[2] if len(s.haze) > 2 else .8; mx = N.new('ShaderNodeMixShader'); L.new(f2.outputs[0], mx.inputs[0]); L.new(shader, mx.inputs[1]); L.new(em.outputs[0], mx.inputs[2]); return mx.outputs[0]
    def material(s, q, car, coat, mov=False):
        m, N, L, p = nodes(q['name'] or 'seen'); out = N['Material Output'].inputs['Surface']; glass = q['opacity'] < .95 or (q.get('trans') or 0) > 0
        if glass:
            T = N.new('ShaderNodeBsdfTransparent'); op_ = q['opacity'] * (.45 if car else 1.); c = q['color'] or (1, 1, 1); T.inputs[0].default_value = tuple(max(.0, (1 - op_) + op_ * v * .5) for v in c) + (1,); G = N.new('ShaderNodeBsdfGlossy'); G.inputs['Roughness'].default_value = .015; f = N.new('ShaderNodeFresnel'); f.inputs[0].default_value = 1.5; x = N.new('ShaderNodeMixShader'); L.new(f.outputs[0], x.inputs[0]); L.new(T.outputs[0], x.inputs[1]); L.new(G.outputs[0], x.inputs[2]); L.new(x.outputs[0], out); return m
        if q['map'] and not car and q['test']:
            t = N.new('ShaderNodeTexImage'); t.image = img(os.path.abspath(f"{s.f}/{q['map'][0]}")); uv = N.new('ShaderNodeTexCoord'); mp = N.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (1, -1 if not q['map'][1] else 1, 1); mp.inputs['Location'].default_value = (0, 1 if not q['map'][1] else 0, 0); L.new(uv.outputs['UV'], mp.inputs[0]); L.new(mp.outputs[0], t.inputs[0]); col = t.outputs[0]
            c = q['color']; 
            if c: x = N.new('ShaderNodeMix'); x.data_type = 'RGBA'; x.blend_type = 'MULTIPLY'; x.inputs['Factor'].default_value = 1; L.new(col, x.inputs[6]); x.inputs[7].default_value = tuple(min(1., v) for v in c) + (1,); col = x.outputs[2]
            L.new(col, p.inputs['Base Color']); p.inputs['Roughness'].default_value = .6; p.inputs['Specular IOR Level'].default_value = .25; tr = N.new('ShaderNodeBsdfTranslucent'); L.new(col, tr.inputs[0]); x = N.new('ShaderNodeMixShader'); x.inputs[0].default_value = .42; L.new(p.outputs[0], x.inputs[1]); L.new(tr.outputs[0], x.inputs[2]); a = N.new('ShaderNodeMath'); a.operation = 'GREATER_THAN'; a.inputs[1].default_value = q['test']; L.new(t.outputs[1], a.inputs[0]); tp = N.new('ShaderNodeBsdfTransparent'); y = N.new('ShaderNodeMixShader'); L.new(a.outputs[0], y.inputs[0]); L.new(tp.outputs[0], y.inputs[1]); L.new(s.far(N, L, x.outputs[0], m), y.inputs[2]); L.new(y.outputs[0], out); return m
        g = N.new('ShaderNodeGroup'); g.node_tree = s.carg[1 if mov else 0] if car else s.group2 if mov else s.group; L.new(g.outputs['Colour'], p.inputs['Base Color']); L.new(g.outputs['Normal'], p.inputs['Normal']); L.new(g.outputs['Rough'], p.inputs['Roughness']); L.new(g.outputs['Metal'], p.inputs['Metallic']); p.inputs['Specular IOR Level'].default_value = .4
        if car and (q.get('coat') or (q.get('metal') or 0) > .1 and (q.get('rough') or 1) < .5): p.inputs['Coat Weight'].default_value = coat; p.inputs['Coat Roughness'].default_value = .035
        L.new(s.far(N, L, p.outputs[0], m), out); return m
def sky(az, el, power=.12, dust=1.6, sun_power=1., size=.545, turb=None):
    """a clear sky and its sun (degrees: az from x towards y)"""
    w = bpy.data.worlds.new('sky'); stage.sc.world = w; w.use_nodes = True; N, L = w.node_tree.nodes, w.node_tree.links; t = N.new('ShaderNodeTexSky'); kinds = [e.identifier for e in t.bl_rna.properties['sky_type'].enum_items]; t.sky_type = 'MULTIPLE_SCATTERING' if 'MULTIPLE_SCATTERING' in kinds else 'NISHITA'; t.sun_elevation = math.radians(el); t.sun_rotation = math.radians(90 - az); t.sun_size = math.radians(size); t.sun_intensity = sun_power
    for k, v in (('aerosol_density', dust), ('dust_density', dust), ('altitude', 1400.)): hasattr(t, k) and setattr(t, k, v)
    L.new(t.outputs[0], N['Background'].inputs[0]); N['Background'].inputs[1].default_value = power; return t
