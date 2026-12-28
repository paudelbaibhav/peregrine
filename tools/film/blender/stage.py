"""What the film shots drawn in Blender share: the renderer set as a film camera, materials from photo textures, leaves, grass, stones, a picture of the game's world far behind.
Axes: metres, x towards the camera side, y to the left, z up."""
import math, os; import numpy as np, bpy; from mathutils import Matrix, Vector
ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', '..')); sc = None
def lin(h): return tuple(((int(h[i:i + 2], 16) / 255) ** 2.2) for i in (1, 3, 5)) + (1,)
def card():
    """GPU=0 or 1 (the environment): draw on that graphics card, with OptiX where it is there and CUDA where it isn't"""
    k = os.environ.get('GPU')
    if k is None: return
    P = bpy.context.preferences.addons['cycles'].preferences if 'cycles' in bpy.context.preferences.addons else (bpy.ops.preferences.addon_enable(module='cycles'), bpy.context.preferences.addons['cycles'].preferences)[1]
    for kind in os.environ.get('GPU_KIND', 'OPTIX,CUDA').split(','):
        try: P.compute_device_type = kind; P.refresh_devices(); D = [d for d in P.devices if d.type == kind]
        except Exception as e: print(kind, 'not here:', e); continue
        if not D: print(kind, 'finds no card'); continue
        for i, d in enumerate(P.devices): d.use = False
        D[int(k) % len(D)].use = True; sc.cycles.device = 'GPU'; print('draws on', kind, D[int(k) % len(D)].name, flush=True); return
    raise SystemExit('no graphics card to draw on')
def begin(w, h, spp, exposure=0., look='AgX - Medium High Contrast'):
    global sc; bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; R = sc.render; R.engine = 'CYCLES'; C = sc.cycles; C.device = 'CPU'; card(); C.samples = spp; C.use_adaptive_sampling = True; C.adaptive_threshold = .02; C.use_denoising = True; C.denoiser = 'OPENIMAGEDENOISE'; C.denoising_use_gpu = 'GPU' in os.environ
    C.max_bounces = 8; C.diffuse_bounces = 4; C.glossy_bounces = 3; C.transmission_bounces = 4; C.transparent_max_bounces = 12; C.caustics_reflective = C.caustics_refractive = False; C.sample_clamp_indirect = 1.6; C.use_light_tree = True; C.debug_use_hair_bvh = False; C.debug_use_compact_bvh = True; R.use_persistent_data = True; R.resolution_x, R.resolution_y, R.resolution_percentage = w, h, 100
    R.image_settings.file_format = 'PNG'; R.image_settings.color_depth = '16'; sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = look; sc.view_settings.exposure = exposure; R.film_transparent = False; R.fps = 24; return sc
def nodes(name):
    m = bpy.data.materials.new(name); m.use_nodes = True; T = m.node_tree; return m, T.nodes, T.links, T.nodes['Principled BSDF']
IM = {}
def img(path, data=False):
    k = (path, data)
    if k not in IM: i = bpy.data.images.load(path if os.path.isabs(path) else f'{ROOT}/{path}', check_existing=False); i.colorspace_settings.name = 'Non-Color' if data else 'sRGB'; IM[k] = i
    return IM[k]
def photo(name, albedo, normal, size, rough=.85, tint=None, bump=1., coords='Object', sheen=0):
    """a photo laid flat (object x, y), size metres a tile, broken up with a second turned copy so that it doesn't repeat"""
    m, N, L, b = nodes(name); co = N.new('ShaderNodeTexCoord'); parts = []
    for turn, s in ((0, 1.), (1.1, .73)):
        mp = N.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (s / size,) * 3; mp.inputs['Rotation'].default_value = (0, 0, turn); L.new(co.outputs[coords], mp.inputs['Vector']); a, n = N.new('ShaderNodeTexImage'), N.new('ShaderNodeTexImage'); a.image, n.image = img(albedo), img(normal, True); L.new(mp.outputs[0], a.inputs[0]); L.new(mp.outputs[0], n.inputs[0]); parts.append((a, n))
    no = N.new('ShaderNodeTexNoise'); no.inputs['Scale'].default_value = 1.3; no.inputs['Detail'].default_value = 5; L.new(co.outputs[coords], no.inputs['Vector']); ra = N.new('ShaderNodeValToRGB'); ra.color_ramp.elements[0].position, ra.color_ramp.elements[1].position = .45, .55; L.new(no.outputs['Fac'], ra.inputs[0]); out = []
    for k in (0, 1): x = N.new('ShaderNodeMix'); x.data_type = 'RGBA'; L.new(ra.outputs[0], x.inputs['Factor']); L.new(parts[0][k].outputs[0], x.inputs[6]); L.new(parts[1][k].outputs[0], x.inputs[7]); out.append(x.outputs[2])
    col = out[0]
    if tint: t = N.new('ShaderNodeMix'); t.data_type = 'RGBA'; t.blend_type = 'MULTIPLY'; t.inputs['Factor'].default_value = 1; L.new(col, t.inputs[6]); t.inputs[7].default_value = tint; col = t.outputs[2]
    nm = N.new('ShaderNodeNormalMap'); nm.inputs['Strength'].default_value = bump; L.new(out[1], nm.inputs['Color']); L.new(col, b.inputs['Base Color']); L.new(nm.outputs[0], b.inputs['Normal']); b.inputs['Roughness'].default_value = rough; b.inputs['Specular IOR Level'].default_value = .3; return m
def mesh(name, V, F, m, smooth=True, uv=None, attrs=None):
    me = bpy.data.meshes.new(name); V = np.asarray(V, np.float32); F = np.asarray(F, np.int32); k = F.shape[1]; me.vertices.add(len(V)); me.vertices.foreach_set('co', V.ravel()); me.loops.add(F.size); me.loops.foreach_set('vertex_index', F.ravel()); me.polygons.add(len(F)); me.polygons.foreach_set('loop_start', np.arange(0, F.size, k, dtype=np.int32)); me.update(calc_edges=True)
    if uv is not None: u = me.uv_layers.new(name='UV'); u.data.foreach_set('uv', np.asarray(uv, np.float32)[F.ravel()].ravel())
    for n, a in (attrs or {}).items(): q = me.attributes.new(n, 'FLOAT', 'POINT'); q.data.foreach_set('value', np.asarray(a, np.float32))
    if m: me.materials.append(m)
    if smooth: me.shade_smooth()
    o = bpy.data.objects.new(name, me); sc.collection.objects.link(o); return o
def rows(o, a): o.data.vertices.foreach_set('co', np.asarray(a, np.float32).ravel()); o.data.update()
def turn(ax, ay, az):
    cx, sx, cy, sy, cz, sz = np.cos(ax), np.sin(ax), np.cos(ay), np.sin(ay), np.cos(az), np.sin(az); return np.stack([np.stack([cz * cy, cz * sy * sx - sz * cx, cz * sy * cx + sz * sx], -1), np.stack([sz * cy, sz * sy * sx + cz * cx, sz * sy * cx - cz * sx], -1), np.stack([-sy, cy * sx, cy * cx], -1)], -2)
def scatter(name, V, F, places, turns, scales, m, uv=None, smooth=True, attrs=None):
    """many copies of one small shape, in one mesh"""
    V, F, n = np.asarray(V, float), np.asarray(F), len(places); P = np.einsum('nij,vj->nvi', turns, V) * np.asarray(scales).reshape(n, 1, -1) + np.asarray(places)[:, None]; G = (F[None] + (np.arange(n) * len(V))[:, None, None]).reshape(-1, F.shape[1]); A = {'own': np.repeat(np.random.default_rng(3).random(n), len(V))}; return mesh(name, P.reshape(-1, 3), G, m, smooth, None if uv is None else np.tile(uv, (n, 1)), A)
def leafy(name, a, b, back=.5, rough=.45):
    m, N, L, p = nodes(name); at = N.new('ShaderNodeAttribute'); at.attribute_name = 'own'; r = N.new('ShaderNodeMix'); r.data_type = 'RGBA'; r.inputs[6].default_value, r.inputs[7].default_value = lin(a), lin(b); L.new(at.outputs['Fac'], r.inputs['Factor']); L.new(r.outputs[2], p.inputs['Base Color']); p.inputs['Roughness'].default_value = rough
    t = N.new('ShaderNodeBsdfTranslucent'); L.new(r.outputs[2], t.inputs['Color']); x = N.new('ShaderNodeMixShader'); x.inputs[0].default_value = back; L.new(p.outputs[0], x.inputs[1]); L.new(t.outputs[0], x.inputs[2]); L.new(x.outputs[0], N['Material Output'].inputs['Surface']); return m
def plate(name, path, cam, at, fov, dist, gain=1., aspect=16 / 9):
    """a picture of the game's world, hung far behind as its camera saw it"""
    m, N, L, b = nodes(name); i = N.new('ShaderNodeTexImage'); i.image = img(path); i.extension = 'EXTEND'; e = N.new('ShaderNodeEmission'); e.inputs['Strength'].default_value = gain; g = N.new('ShaderNodeGamma'); g.inputs['Gamma'].default_value = 1.25; L.new(i.outputs[0], g.inputs[0]); L.new(g.outputs[0], e.inputs['Color']); L.new(e.outputs[0], N['Material Output'].inputs['Surface'])
    d = (Vector(at) - Vector(cam)).normalized(); r = d.cross(Vector((0, 0, 1))).normalized(); u = r.cross(d); h = math.tan(math.radians(fov / 2)) * dist; w = h * aspect; c = Vector(cam) + d * dist; o = mesh(name, [c - r * w - u * h, c + r * w - u * h, c + r * w + u * h, c - r * w + u * h], [[0, 1, 2, 3]], m, False, [[0, 0], [1, 0], [1, 1], [0, 1]]); o.visible_shadow = False; o.visible_diffuse = False; return o
def camera(mm, fstop, sensor=36.):
    c = bpy.data.cameras.new('cam'); o = bpy.data.objects.new('cam', c); sc.collection.objects.link(o); sc.camera = o; c.lens = mm; c.sensor_width = sensor; c.dof.use_dof = True; c.dof.aperture_fstop = fstop; c.dof.aperture_blades = 0; c.dof.aperture_ratio = 1.25; c.clip_start = .02; c.clip_end = 400; return o
def aim(o, p, at, focus, roll=0):
    p, at = Vector(p), Vector(at); q = (at - p).to_track_quat('-Z', 'Y'); o.matrix_world = Matrix.Translation(p) @ q.to_matrix().to_4x4() @ Matrix.Rotation(math.radians(roll), 4, 'Z'); o.data.dof.focus_distance = max(.05, (Vector(focus) - p).dot((at - p).normalized()))
def sun(az, el, power, col, size=.6):
    l = bpy.data.lights.new('sun', 'SUN'); l.energy = power; l.color = lin(col)[:3]; l.angle = math.radians(size); o = bpy.data.objects.new('sun', l); sc.collection.objects.link(o); a, e = math.radians(az), math.radians(el); d = Vector((math.cos(a) * math.cos(e), math.sin(a) * math.cos(e), math.sin(e))); o.matrix_world = d.to_track_quat('Z', 'Y').to_matrix().to_4x4(); return d
def world(top, low, power, sunward=None, warm='#ffd9a8'):
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; N, L = w.node_tree.nodes, w.node_tree.links; co = N.new('ShaderNodeTexCoord'); s = N.new('ShaderNodeSeparateXYZ'); L.new(co.outputs['Generated'], s.inputs[0]); r = N.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].position, r.color_ramp.elements[1].position = -.0, .6; r.color_ramp.elements[0].color, r.color_ramp.elements[1].color = lin(low), lin(top); L.new(s.outputs[2], r.inputs[0]); col = r.outputs[0]
    if sunward is not None:
        d = N.new('ShaderNodeVectorMath'); d.operation = 'DOT_PRODUCT'; d.inputs[1].default_value = sunward; L.new(co.outputs['Generated'], d.inputs[0]); q = N.new('ShaderNodeMapRange'); q.inputs[1].default_value = .3; q.inputs[4].default_value = .8; q.interpolation_type = 'SMOOTHSTEP'; L.new(d.outputs['Value'], q.inputs[0]); x = N.new('ShaderNodeMix'); x.data_type = 'RGBA'; L.new(q.outputs[0], x.inputs['Factor']); L.new(col, x.inputs[6]); x.inputs[7].default_value = lin(warm); col = x.outputs[2]
    L.new(col, N['Background'].inputs[0]); N['Background'].inputs[1].default_value = power
