"""The game's own places in film light: shapes from tools/film/dump.js + pack.py; bare colours, directions and gloss are laid on them from the film camera, so what the game's own shaders make (roads, earth, paint, houses) is there, and Cycles lights it."""
import json, math, os, tempfile, numpy as np, bpy; from stage import *; import stage
from mathutils import Matrix, Vector
def box(on):
    """-> the part of a picture (0 to 1, from its top left) that holds the car"""
    H, W = on.shape; y, x = np.nonzero(on)
    if len(x) < 50: return 0., 0., 1., 1.
    a = np.array([x.min() - 12, y.min() - 12, x.max() + 13, y.max() + 13]); a = np.clip(a, 0, [W, H, W, H]); return a[0] / W, a[1] / H, a[2] / W, a[3] / H
def spread(im, on):
    """the car's colours run a little over its edge, so no black comes in from beside it"""
    if on.shape != im.shape[:2]: return im
    on = on.copy()
    for _ in range(8):
        for ax, d in ((0, 1), (0, -1), (1, 1), (1, -1)): o = np.roll(on, d, ax) & ~on; im[o] = np.roll(im, d, ax)[o]; on |= o
    return im
class Place:
    def __init__(s, folder, name, cam=None, haze=(.0009, '#b9c7d6'), sky=None, coat=1., skip=None, act=None):
        import re; J = json.load(open(f'{folder}/{name}.json')); D = np.load(f'{folder}/{name}.npz'); s.J, s.f, s.name = J, folder, name; s.cams = {c['id']: c for c in J['cams']}; s.haze = haze; s.groups = []; s.car = []; s.objs = []; s.moving = []; cam = cam or J['cams'][0]['id']; s.imgs = [bpy.data.images.load(f'{folder}/{name}_{cam}_{n}.webp') for n in ('colour', 'way', 'gloss')]; s.imgs[1].colorspace_settings.name = s.imgs[2].colorspace_settings.name = 'Non-Color'; s.nc, s.nax = [], []; held = [bpy.data.images.load(f'{folder}/{name}_{cam}_held{n}.webp') for n in ('colour', 'way', 'gloss')] if os.path.exists(f'{folder}/{name}_{cam}_heldcolour.webp') else s.imgs; held[1].colorspace_settings.name = held[2].colorspace_settings.name = 'Non-Color'; s.group, s.group2 = s.seen_group(), s.seen_group(True, held); s.way = [c for c in J['cams'] if c.get('t') is not None]; s.round = [c for c in J['cams'] if re.match(r'c\d+$', c['id'])]; own = os.path.exists(f'{folder}/{name}_{cam}_carcolour.webp'); im_ = [bpy.data.images.load(f'{folder}/{name}_{cam}_car{n}.webp') for n in ('colour', 'way', 'gloss')] if own else s.imgs; im_[1].colorspace_settings.name = im_[2].colorspace_settings.name = 'Non-Color'; s.carg = (s.seen_group(False, im_), s.seen_group(True, im_)); s.from_(s.cams[cam]); s.pair = None
        if s.way: s.group = s.way_group()
        if s.round: s.sheet()
        M = {}; mesh_ = {}
        low = {}
        for L in J['list']:      # the game shows far trees as flat pictures: here they get the simplest real shape of their kind
            n = L['name'] or ''
            if n.startswith('tree-') and n.endswith('-low'): low.setdefault(n.split('-')[1], {})[n.split('-')[2]] = L
        for L in list(J['list']):
            n = (L['name'] or '').split('-')
            if n[0] == 'tree' and n[-1] in ('card', 'far') and n[1] in low: J['list'] += [dict(q, k=L['k'], ids=None, name='tree-' + n[1] + '-away') for q in low[n[1]].values()]
        for L in J['list']:
            if skip and re.search(skip, L['name'] or '') or re.search(r'^tree-(?!rock).*-(far|card)$', L['name'] or ''): continue
            k, of = L['k'], L['of']; E = s.shape(of); ms = np.array(L['mm'])[E['m']]; ids = L.get('ids'); mov = act is not None and ids is not None and (any(i in act.J['moves'] for i in ids) or 'traffic' in (L['name'] or '')); key = of if not mov else of + '#' + k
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
                if L['car'] and s.round: s.lay(me, P, T, D['M' + k][0].astype(float))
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
    # ---------- a camera that travels: the world is painted from the two pictures nearest to where the camera is now, each where it could see
    def dist(s, c, n, colour='Non-Color'): i = bpy.data.images.load(f"{s.f}/{s.name}_{c['id']}_{n}"); i.colorspace_settings.name = colour; return i
    def way_group(s):
        for c in s.way: c['im'] = [s.dist(c, 'colour.webp', 'sRGB'), s.dist(c, 'way.webp'), s.dist(c, 'gloss.webp'), s.dist(c, 'deep.png')]
        g = bpy.data.node_groups.new('way', 'ShaderNodeTree'); N, L = g.nodes, g.links; [g.interface.new_socket(n, in_out='OUTPUT', socket_type=t) for n, t in (('Colour', 'NodeSocketColor'), ('Normal', 'NodeSocketVector'), ('Rough', 'NodeSocketFloat'), ('Metal', 'NodeSocketFloat'))]; out = N.new('NodeGroupOutput'); geo = N.new('ShaderNodeNewGeometry'); s.two = []; W = []
        def put(x, i, v): L.new(v, x.inputs[i]) if hasattr(v, 'links') else setattr(x.inputs[i], 'default_value', v)
        def vm(op, a, b=(0, 0, 0)): x = N.new('ShaderNodeVectorMath'); x.operation = op; put(x, 0, a); put(x, 1, b); return x
        def sc(a, k): x = N.new('ShaderNodeVectorMath'); x.operation = 'SCALE'; put(x, 0, a); put(x, 'Scale', k); return x.outputs[0]
        def ma(op, a, b=0.): x = N.new('ShaderNodeMath'); x.operation = op; put(x, 0, a); put(x, 1, b); return x.outputs[0]
        for q in (0, 1):
            d = vm('SUBTRACT', geo.outputs['Position']); ax = [vm('DOT_PRODUCT', d.outputs[0]) for _ in range(3)]; z = ma('MAXIMUM', ax[2].outputs['Value'], .01); u = ma('ADD', ma('DIVIDE', ax[0].outputs['Value'], z), .5); v = ma('ADD', ma('DIVIDE', ax[1].outputs['Value'], z), .5); c = N.new('ShaderNodeCombineXYZ'); L.new(u, c.inputs[0]); L.new(v, c.inputs[1]); T = []
            for k in range(4): t = N.new('ShaderNodeTexImage'); t.extension = 'EXTEND'; t.interpolation = 'Closest' if k == 3 else 'Linear'; L.new(c.outputs[0], t.inputs[0]); T.append(t)
            far = vm('LENGTH', d.outputs[0]).outputs['Value']; seen = ma('SUBTRACT', ma('POWER', 2., ma('MULTIPLY', T[3].outputs[0], 12. * 65535 / 65280)), 1.); tol = ma('ADD', ma('ADD', .15, ma('MULTIPLY', far, .012)), ma('MULTIPLY', ma('MULTIPLY', far, far), .0011)); vis = ma('LESS_THAN', ma('SUBTRACT', far, seen), tol)
            edge = ma('SUBTRACT', .5, ma('MAXIMUM', ma('ABSOLUTE', ma('SUBTRACT', u, .5)), ma('ABSOLUTE', ma('SUBTRACT', v, .5)))); inside = ma('MULTIPLY', ma('MINIMUM', ma('MAXIMUM', ma('MULTIPLY', edge, 40.), 0.), 1.), ma('GREATER_THAN', ax[2].outputs['Value'], .02)); share = N.new('ShaderNodeValue'); share.outputs[0].default_value = .5
            w = ma('ADD', ma('MULTIPLY', ma('MULTIPLY', inside, ma('ADD', vis, .0015)), ma('ADD', share.outputs[0], .004)), 1e-7); W.append((w, T)); s.two.append((d, ax, T, share.outputs[0]))
        tot = ma('ADD', W[0][0], W[1][0]); w0 = ma('DIVIDE', W[0][0], tot); w1 = ma('DIVIDE', W[1][0], tot); mix = lambda k: vm('ADD', sc(W[0][1][k].outputs[0], w0), sc(W[1][1][k].outputs[0], w1)).outputs[0]
        L.new(mix(0), out.inputs['Colour']); se = N.new('ShaderNodeSeparateXYZ'); L.new(vm('SUBTRACT', sc(mix(1), 2.), (1, 1, 1)).outputs[0], se.inputs[0]); cn = N.new('ShaderNodeCombineXYZ'); L.new(se.outputs[0], cn.inputs[0]); L.new(ma('MULTIPLY', se.outputs[2], -1.), cn.inputs[1]); L.new(se.outputs[1], cn.inputs[2]); nn = vm('NORMALIZE', cn.outputs[0]); ok = ma('GREATER_THAN', vm('DOT_PRODUCT', nn.outputs[0], geo.outputs['Normal']).outputs['Value'], .45)
        mx = N.new('ShaderNodeMix'); mx.data_type = 'VECTOR'; L.new(ok, mx.inputs['Factor']); L.new(geo.outputs['Normal'], mx.inputs[4]); L.new(nn.outputs[0], mx.inputs[5]); L.new(mx.outputs[1], out.inputs['Normal']); sg = N.new('ShaderNodeSeparateXYZ'); L.new(mix(2), sg.inputs[0]); L.new(sg.outputs[0], out.inputs['Rough']); L.new(sg.outputs[1], out.inputs['Metal']); return g
    def at(s, t):
        """which two pictures the world is painted from now"""
        if not s.way: return
        W = s.way; i = max(0, min(len(W) - 2, sum(c['t'] <= t for c in W) - 1)); u = float(np.clip((t - W[i]['t']) / max(1e-6, W[i + 1]['t'] - W[i]['t']), 0, 1))
        for k, c in enumerate((W[i], W[i + 1])):
            d, ax, T, share = s.two[k]; share.default_value = u if k else 1 - u
            if s.pair != i:
                for q, im in zip(T, c['im']): q.image = im
                A, w, h = s.axes(c); d.inputs[1].default_value = c['p']; ax[0].inputs[1].default_value = A[:, 0] / w; ax[1].inputs[1].default_value = A[:, 1] / h; ax[2].inputs[1].default_value = -A[:, 2]
        s.pair = i
    def axes(s, c): m = np.array(c['m']).reshape(4, 4).T; A = np.array([[1, 0, 0], [0, 0, -1], [0, 1, 0.]]) @ m[:3, :3]; h = 2 * math.tan(math.radians(c['fov'] / 2)); return A, h * c['w'] / c['h'], h
    # ---------- the car: every small piece of it is painted from the picture that saw it best
    def sheet(s):
        from PIL import Image; R = s.round; n = len(R); w, h = 1280, 720; k = 4; H = -(-n // k); g = bpy.data.node_groups.new('cars', 'ShaderNodeTree'); N, L = g.nodes, g.links; [g.interface.new_socket(a, in_out='OUTPUT', socket_type=t) for a, t in (('Colour', 'NodeSocketColor'), ('Normal', 'NodeSocketVector'), ('Rough', 'NodeSocketFloat'), ('Metal', 'NodeSocketFloat'))]; out = N.new('NodeGroupOutput'); uv = N.new('ShaderNodeAttribute'); uv.attribute_name = 'sheet'; T = []
        for i, c in enumerate(R): c['deep'] = 2. ** (np.asarray(Image.open(f"{s.f}/{s.name}_{c['id']}_cardeep.png")).astype(np.float64) / 256 / 255 * 12) - 1; c['tile'] = (i % k, H - 1 - i // k, k, H); c['box'] = box(c['deep'] > 0)
        for a in ('colour', 'gloss'):
            o = Image.new('RGB', (w * k, h * H))
            for i, c in enumerate(R): im = np.asarray(Image.open(f"{s.f}/{s.name}_{c['id']}_car{a}.webp").convert('RGB')).copy(); x0, y0, x1, y1 = c['box']; H_, W_ = im.shape[:2]; o.paste(Image.fromarray(spread(im, c['deep'] > 0)).crop((round(x0 * W_), round(y0 * H_), round(x1 * W_), round(y1 * H_))).resize((w, h), Image.LANCZOS), (i % k * w, i // k * h))
            f = os.path.join(tempfile.gettempdir(), f'sheet_{os.getpid()}_{s.name}_{a}.png'); o.save(f, compress_level=1); im = bpy.data.images.load(f); im.colorspace_settings.name = 'sRGB' if a == 'colour' else 'Non-Color'; t = N.new('ShaderNodeTexImage'); t.image = im; L.new(uv.outputs['Vector'], t.inputs[0]); T.append(t)
        geo = N.new('ShaderNodeNewGeometry'); L.new(T[0].outputs[0], out.inputs['Colour']); L.new(geo.outputs['Normal'], out.inputs['Normal']); sg = N.new('ShaderNodeSeparateColor'); L.new(T[1].outputs[0], sg.inputs[0]); L.new(sg.outputs[0], out.inputs['Rough']); L.new(sg.outputs[1], out.inputs['Metal']); s.cars = g
    def lay(s, me, P, T, M):
        """-> where each corner lies on the sheet"""
        X = P @ M[:3, :3].T + M[:3, 3]; T = np.asarray(T); n = np.cross(X[T[:, 1]] - X[T[:, 0]], X[T[:, 2]] - X[T[:, 0]]); n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-12; mid = X[T].mean(1); Q = np.concatenate([X[T], mid[:, None]], 1); best = np.full(len(T), -9.); UV = np.zeros((len(T), 3, 2))
        for c in s.round:
            A, w, h = s.axes(c); d = Q - np.array(c['p']); z = np.maximum(-(d @ A[:, 2]), 1e-3); u, v = d @ A[:, 0] / w / z + .5, d @ A[:, 1] / h / z + .5; ins = (np.minimum(np.minimum(u, 1 - u), np.minimum(v, 1 - v)) > .002) & (-(d @ A[:, 2]) > .03); H_, W_ = c['deep'].shape; far = np.linalg.norm(d, axis=2); see = c['deep'][np.clip(((1 - v) * H_).astype(int), 0, H_ - 1), np.clip((u * W_).astype(int), 0, W_ - 1)]
            ok = ins & (far - see < .02 + .006 * far); face = np.abs((d[:, 3] / far[:, 3:4] * n).sum(1)); sc = ok.sum(1) * 1. + 1.2 * face + .4 * ins.all(1) - 4 * (~ins).any(1) - .02 * far[:, 3]; w_ = sc > best; best[w_] = sc[w_]; i, j, k, H = c['tile']; x0, y0, x1, y1 = c['box']; UV[w_] = np.stack([(np.clip((u[w_, :3] - x0) / (x1 - x0), .001, .999) + i) / k, (np.clip((v[w_, :3] - 1 + y1) / (y1 - y0), .001, .999) + j) / H], -1)
        a = me.attributes.new('sheet', 'FLOAT_VECTOR', 'CORNER'); a.data.foreach_set('vector', np.concatenate([UV, np.zeros((len(T), 3, 1))], -1).astype(np.float32).ravel())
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
        g = N.new('ShaderNodeGroup'); g.node_tree = s.cars if car and s.round else s.carg[1 if mov else 0] if car else s.group2 if mov else s.group; L.new(g.outputs['Colour'], p.inputs['Base Color']); L.new(g.outputs['Normal'], p.inputs['Normal']); L.new(g.outputs['Rough'], p.inputs['Roughness']); L.new(g.outputs['Metal'], p.inputs['Metallic']); p.inputs['Specular IOR Level'].default_value = .4
        if car and (q.get('coat') or (q.get('metal') or 0) > .1 and (q.get('rough') or 1) < .5): p.inputs['Coat Weight'].default_value = coat; p.inputs['Coat Roughness'].default_value = .035
        L.new(s.far(N, L, p.outputs[0], m), out); return m
def sky(az, el, power=.12, dust=1.6, sun_power=1., size=.545, turb=None):
    """a clear sky and its sun (degrees: az from x towards y)"""
    w = bpy.data.worlds.new('sky'); stage.sc.world = w; w.use_nodes = True; N, L = w.node_tree.nodes, w.node_tree.links; t = N.new('ShaderNodeTexSky'); kinds = [e.identifier for e in t.bl_rna.properties['sky_type'].enum_items]; t.sky_type = 'MULTIPLE_SCATTERING' if 'MULTIPLE_SCATTERING' in kinds else 'NISHITA'; t.sun_elevation = math.radians(el); t.sun_rotation = math.radians(90 - az); t.sun_size = math.radians(size); t.sun_intensity = sun_power
    for k, v in (('aerosol_density', dust), ('dust_density', dust), ('altitude', 1400.)): hasattr(t, k) and setattr(t, k, v)
    L.new(t.outputs[0], N['Background'].inputs[0]); N['Background'].inputs[1].default_value = power; return t
