"""Red Dirt Rush asset export: kit (Blender Python) -> game-ready GLB.
    python3 export.py vehicle mx|bmx|scooter
    python3 export.py rider mx attack        (pose names: see POSES below)
    python3 export.py all                    (everything, in sequence)
Output: ../../models/*.glb and ../../art/<kind>_graphic_mask.png. Then run pack.py and manifest.py.
"""
import sys, os, math, json, struct, subprocess
HERE = os.path.dirname(os.path.abspath(globals().get('__file__', 'export.py'))); OUT = os.environ.get('RDR_OUT') or os.path.normpath(os.path.join(HERE, '..', '..', 'models')); ART = os.path.normpath(os.path.join(HERE, '..', '..', 'art'))
POSES = {'mx': ['attack', 'jump', 'seated', 'whip', 'superman', 'nohander'], 'bmx': ['attack', 'jump', 'nohander', 'tailwhip', 'superman'],
         'scooter': ['attack', 'jump', 'nohander', 'tailwhip', 'superman']}
VEH_TRIS = {'mx': 33500, 'bmx': 24000, 'scooter': 14000}
LOD = bool(os.environ.get('RDR_LOD')); SUF = '_lod' if LOD else ''      # RDR_LOD=1: rival level of detail (about 6k vehicle / 4k rider, at most 6 materials)
if LOD: VEH_TRIS = {'mx': 6500, 'bmx': 6000, 'scooter': 4500}
LODV = {'main_metal': 'main', 'accent_metal': 'accent', 'metal_dark': 'dark', 'rubber': 'dark', 'plate': 'metal'}
LODR = {'glove': 'main', 'black': 'dark', 'white': 'helmet', 'boot': 'helmet', 'lens': 'accent'}
RFIX = ['boot', 'black', 'white', 'lens']     # full-detail rider: these share material `boot` (albedo in vertex colours)
COL = dict(main='#0b8a94', accent='#ff5a1f', dark='#16181b', rider_dark='#1d2740', rim='#ff5a1f', helmet='#f4f5f7', lens='#ff7a1a')

def patch_glb(path, fn):
    b = open(path, 'rb').read(); jl = struct.unpack_from('<I', b, 12)[0]; j = json.loads(b[20:20 + jl]); rest = b[20 + jl:]
    fn(j); js = json.dumps(j, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4)
    open(path, 'wb').write(struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(js) + len(rest)) + struct.pack('<II', len(js), 0x4E4F534A) + js + rest)
    return j

if len(sys.argv) > 1 and sys.argv[1] == 'all':
    jobs = [['vehicle', k] for k in POSES] + [['rider', k, p] for k in POSES for p in POSES[k]]
    for j in jobs: subprocess.run([sys.executable, __file__] + j, check=False)
    sys.exit()

sys.path.insert(0, '/home/user/bike/kit')
import numpy as np, bpy
from mathutils import Matrix, Vector
bpy.ops.wm.read_factory_settings(use_empty=True)
S = bpy.context.scene

def lin(h):
    f = lambda c: c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4
    h = h.lstrip('#'); return tuple(f(int(h[i:i + 2], 16) / 255) for i in (0, 2, 4)) + (1,)
def mat(name, colour, rough=.5, metal=0.):
    m = bpy.data.materials.new('X' + name); m.use_nodes = True; b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    b.inputs['Base Color'].default_value = colour if not isinstance(colour, str) else lin(colour)
    b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal; m['final'] = name; return m
def decimated(ob, ratio):
    if ratio < .98:
        md = ob.modifiers.new('d', 'DECIMATE'); md.ratio = max(ratio, .0005)
    dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg)); return me
def tris(me): me.calc_loop_triangles(); return len(me.loop_triangles)
def join(objs, name):
    for o in bpy.data.objects: o.select_set(False)
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    if len(objs) > 1:
        with bpy.context.temp_override(active_object=objs[0], selected_editable_objects=objs, selected_objects=objs): bpy.ops.object.join()
    objs[0].name = name; objs[0].data.name = name; return objs[0]
VCOL = dict(export_vertex_color='ACTIVE', export_active_vertex_color_when_no_material=True)
OUTKIND = os.environ.get('RDR_KIND'); OUTPOSE = os.environ.get('RDR_POSE')     # poses.py: file name overrides
DUST = (.33, .075, .022)       # linear red dirt
def bake_colours(targets, occluders, fixed, table, wheel=None, strength=.8, dust=1.):
    """Vertex colours = albedo (white for recolourable materials) x soft ambient occlusion, with a red-dust gradient low down.
    targets/occluders: objects (world space, Z up). fixed: names of materials whose albedo is per vertex (int attribute `cls`, 1-based index into table).
    wheel: (centre, radius) makes the dust radial (tyres dustiest) instead of by height."""
    from mathutils.bvhtree import BVHTree
    V_, F_, n0 = [], [], 0
    for o in occluders:
        mw = o.matrix_world; V_ += [mw @ v.co for v in o.data.vertices]; F_ += [[n0 + i for i in p.vertices] for p in o.data.polygons]; n0 = len(V_)
    bvh = BVHTree.FromPolygons(V_, F_)
    rng = np.random.default_rng(3); D = rng.normal(size=(18, 3)); D /= np.linalg.norm(D, axis=1)[:, None]; D[:, 2] = np.abs(D[:, 2]) * .9 + .1; D /= np.linalg.norm(D, axis=1)[:, None]
    R = .30
    for o in targets:
        me = o.data; mw = o.matrix_world; nm = mw.to_3x3(); nv = len(me.vertices); ao = np.ones(nv); Pw = np.zeros((nv, 3))
        for i, v in enumerate(me.vertices):
            p = mw @ v.co; n = (nm @ v.normal).normalized(); Pw[i] = p
            t = n.orthogonal().normalized(); b = n.cross(t); o0 = p + n * .006; occ = 0.
            for d in D:
                hit = bvh.ray_cast(o0, t * d[0] + b * d[1] + n * d[2], R)
                if hit[0] is not None: occ += 1 - hit[3] / R
            ao[i] = 1 - occ / len(D)
        ao = np.clip(1 - strength * (1 - ao) * 1.25, .28, 1)
        if wheel: r = np.hypot(Pw[:, 0] - wheel[0][0], Pw[:, 2] - wheel[0][2]) / wheel[1]; a = np.clip((r - .45) / .5, 0, 1) ** 1.5 * .36
        else: a = np.clip((.66 - Pw[:, 2]) / .6, 0, 1) ** 1.3 * .42
        a = a * dust * (.72 + .28 * np.sin(Pw[:, 0] * 37.) * np.sin(Pw[:, 2] * 29. + Pw[:, 1] * 41.))
        mats = [m.get('final', m.name) for m in me.materials]; nl = len(me.loops); npy = len(me.polygons)
        vi = np.zeros(nl, np.int32); me.loops.foreach_get('vertex_index', vi); lt = np.zeros(npy, np.int32); me.polygons.foreach_get('loop_total', lt); lp = np.repeat(np.arange(npy), lt)
        pm = np.zeros(npy, np.int32); me.polygons.foreach_get('material_index', pm); lm = pm[lp]; cls = np.zeros(nv, np.int32)
        if 'cls' in me.attributes: me.attributes['cls'].data.foreach_get('value', cls); me.attributes.remove(me.attributes['cls'])
        lcls = cls[vi]
        if 'fcls' in me.attributes:      # round 5: class per FACE, so a vertex shared across a colour border gets each side's albedo on its own corner
            fc = np.zeros(npy, np.int32); me.attributes['fcls'].data.foreach_get('value', fc); me.attributes.remove(me.attributes['fcls']); lcls = fc[lp]
        col = np.ones((nl, 4), np.float32); al = a[vi]; aol = ao[vi]
        for mi, mn in enumerate(mats):
            sel = lm == mi
            if mn not in fixed: c = (1 - al[sel, None]) + al[sel, None] * np.array([.95, .56, .36])[None]
            else: c = np.array(table)[np.maximum(lcls[sel] - 1, 0)] * (1 - al[sel, None]) + al[sel, None] * np.array(DUST)[None]
            col[sel, :3] = c * aol[sel, None]
        for ca in list(me.color_attributes): me.color_attributes.remove(ca)
        ca = me.color_attributes.new('Col', 'FLOAT_COLOR', 'CORNER'); ca.data.foreach_set('color', col.ravel()); me.color_attributes.active_color = ca; me.color_attributes.render_color_index = 0
PAL = dict(dark=('#16181b', .5, 0.), metal=('#b0b2b5', .32, .6), metal_dark=('#2a2c30', .42, .5), rubber=('#0e0e0f', .85, 0.), plate=('#eceae4', .35, 0.), chrome=('#d8d9dc', .2, .7), gold=('#c9a04a', .3, .6), seat=('#101114', .7, 0.))
def palette_material(name):
    """One white material for every fixed-colour part: albedo lives in the vertex colours, roughness (G) / metalness (B) in a tiny palette texture."""
    keys = list(PAL); im = bpy.data.images.new('palette', 32, 16, alpha=False); px = np.ones((16, 32, 4), np.float32)
    for i, k in enumerate(keys): px[(i // 4) * 8:(i // 4) * 8 + 8, (i % 4) * 8:(i % 4) * 8 + 8, :3] = (1., PAL[k][1], PAL[k][2])
    im.pixels.foreach_set(px.ravel()); im.colorspace_settings.name = 'Non-Color'; im.file_format = 'PNG'; im.pack()
    m = mat(name, (1, 1, 1, 1), .5); nt = m.node_tree; b = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    t = nt.nodes.new('ShaderNodeTexImage'); t.image = im; t.interpolation = 'Closest'; sp = nt.nodes.new('ShaderNodeSeparateColor'); uvn = nt.nodes.new('ShaderNodeUVMap'); uvn.uv_map = 'UVMap'; nt.links.new(uvn.outputs['UV'], t.inputs['Vector'])
    nt.links.new(t.outputs['Color'], sp.inputs['Color']); nt.links.new(sp.outputs['Green'], b.inputs['Roughness']); nt.links.new(sp.outputs['Blue'], b.inputs['Metallic'])
    return m, {k: ((i % 4 + .5) / 4, (i // 4 + .5) / 2) for i, k in enumerate(keys)}
def export(path, post=None):
    for m in list(bpy.data.materials):
        if m.users == 0: bpy.data.materials.remove(m)
    for m in bpy.data.materials:
        if 'final' in m: m.name = m['final']
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', export_yup=True, export_apply=False, export_animations=False, export_extras=False,
                              **VCOL, export_image_format='AUTO', export_cameras=False, export_lights=False)
    def fix(j):
        for m in j.get('materials', []):
            t = m.get('pbrMetallicRoughness', {}).get('metallicRoughnessTexture')
            if t:
                t.pop('texCoord', None); j['samplers'].append(dict(magFilter=9728, minFilter=9728)); j['textures'][t['index']]['sampler'] = len(j['samplers']) - 1
        (post or (lambda j: None))(j)
    j = patch_glb(path, fix); print('WROTE', path, os.path.getsize(path) // 1024, 'KB', 'nodes', [n['name'] for n in j['nodes']])

SWING_PIVOT = (-.128, 0, .420)
def split_mx(kind):
    """Suspension split: pieces of `front` that ride with the wheel -> group fork_lower; swingarm, chain, rear caliper -> group swingarm."""
    import bmesh
    rk = math.radians(25); up = np.array([-math.sin(rk), 0, math.cos(rk)]); base = np.array([.62, 0, .33])
    for o in [o for o in bpy.data.objects if o.type == 'MESH']:
        n = o.name[len(kind) + 1:]; g = 'front' if n.startswith('front_') else 'root' if n.startswith('root_') else None
        if not g or 'graphic' in n: continue
        me = o.data; nv = len(me.vertices); P = np.array([o.matrix_world @ v.co for v in me.vertices]); par = np.arange(nv)
        def f(a):
            while par[a] != a: par[a] = par[par[a]]; a = par[a]
            return a
        for e in me.edges:
            a, b = f(e.vertices[0]), f(e.vertices[1])
            if a != b: par[a] = b
        lab = np.array([f(i) for i in range(nv)]); move = np.zeros(nv, bool)
        for c in np.unique(lab):
            s_ = lab == c; Q = P[s_]; lo, hi = Q.min(0), Q.max(0)
            if g == 'front': ok = ((Q - base) @ up).max() < .335
            else:
                ok = lo[0] < -.255 and hi[0] < -.115 and hi[2] < .48 and lo[0] > -.76
                chain = len(Q) <= 60 and .05 < lo[1] and hi[1] < .09 and hi[2] < .5 and lo[2] > .2 and hi[0] < -.02 and '_steel' in n
                ok = ok or chain
            move[s_] = ok
        if not move.any(): continue
        tgt = 'fork_lower' if g == 'front' else 'swingarm'; print('SPLIT', o.name, '->', tgt, int(move.sum()), 'of', nv)
        me2 = me.copy()
        for m_, keep in ((me2, move), (me, ~move)):
            bm = bmesh.new(); bm.from_mesh(m_); bm.verts.ensure_lookup_table(); bmesh.ops.delete(bm, geom=[v for v in bm.verts if not keep[v.index]], context='VERTS'); bm.to_mesh(m_); bm.free()
        o2 = bpy.data.objects.new(f'{kind}_{tgt}_{n[len(g) + 1:]}', me2); S.collection.objects.link(o2); o2.matrix_world = o.matrix_world.copy()
        if not len(me.vertices): bpy.data.objects.remove(o)
    bpy.context.view_layer.update()

def vehicle(kind):
    import vehicles
    C = dict(main=COL['main'], accent=COL['accent'], dark=COL['dark'], rim=COL['rim'], plate_number='8')
    v = vehicles.make_vehicle(kind, C, dirt=0.0); bpy.context.view_layer.update()
    # recolour mask: R = main, G = accent, B = white (R and G also set), black = dark. No number in the mask.
    try:
        if not any('graphic' in o.name for o in bpy.data.objects): raise RuntimeError('no graphic panels on this vehicle, mask skipped')
        from PIL import Image
        mk = vehicles.graphics(kind, dict(main=(1., 0., 0.), accent=(0., 1., 0.), dark=(0., 0., 0.), plate_number=''))
        w, h = mk.size; a = (np.array(mk.pixels[:], np.float32).reshape(h, w, 4)[::-1, :, :3] * 255).clip(0, 255).astype(np.uint8)
        Image.fromarray(a).resize((1024, 1300), Image.LANCZOS).save(os.path.join(ART, f'{kind}_graphic_mask.png'), optimize=True)
    except Exception as e: print('MASK FAILED', repr(e))
    gim = bpy.data.images.get(f'{kind}_graphics')
    if gim: gim.scale(*((512, 650) if LOD else (1024, 1300))); gim.file_format = 'JPEG'
    M = dict(main=mat('main', C['main'], .32), accent=mat('accent', C['accent'], .32), dark=mat('dark', C['dark'], .5), rim=mat('rim', C['rim'], .3, .35),
             metal=mat('metal', '#b0b2b5', .32, .6), metal_dark=mat('metal_dark', '#2a2c30', .42, .5), rubber=mat('rubber', '#0e0e0f', .8), plate=mat('plate', '#eceae4', .35),
             main_metal=mat('main_metal', C['main'], .3, .35), accent_metal=mat('accent_metal', C['accent'], .3, .35))
    FIX = None
    if not LOD:   # round 3: every fixed-colour part shares ONE material (`metal`): albedo in vertex colours, roughness/metalness from a palette texture
        M['main'] = mat('main', C['main'], .32, .08); M['accent'] = mat('accent', C['accent'], .32, .08)
        FIX, PUV = palette_material('metal'); PK = list(PAL); table = [lin(PAL[k][0])[:3] for k in PK]
    g = mat('graphic', (1, 1, 1, 1), .32); nt = g.node_tree; t = nt.nodes.new('ShaderNodeTexImage'); t.image = gim
    nt.links.new(t.outputs['Color'], next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED').inputs['Base Color']); M['graphic'] = g
    MAP = dict(main='main', accent='accent', white='plate', graphic='graphic', dark='dark', blackplastic='dark', rubber='rubber', grip='dark', seat='dark', alloy='metal', cast='metal',
               steel='metal', darkmetal='metal_dark', chrome='metal', pipe='metal', anod='accent_metal', anod_main='main_metal', rim='rim', gold='metal', spring='accent', paint='main',
               griptape='rubber', lens='dark', pu='accent')
    RATIO = dict(graphic=.14, steel=.07, alloy=.08, seat=.05, rubber=.34, rim=.3, grip=.05, pipe=.34, white=.12, spring=.12)
    if LOD: MAP = {k: LODV.get(v_, v_) for k, v_ in MAP.items()}
    else: MAP.update(anod='accent', anod_main='main', chrome='chrome', gold='gold', seat='seat')
    GMAP = dict(wheel_f=dict(anod='rim', anod_main='metal_dark'), wheel_r=dict(anod='rim', anod_main='metal_dark'), swingarm=dict(anod='metal', accent='metal', main='metal'), fork_lower=dict(main='accent', anod_main='accent')) if not LOD else {}
    if kind == 'mx': split_mx(kind)
    src = [o for o in bpy.data.objects if o.type == 'MESH' and len(o.data.polygons)]
    def group(o):
        n = o.name[len(kind) + 1:]
        for gname in ('wheel_f', 'wheel_r', 'fork_lower', 'swingarm', 'front', 'crank', 'root'):
            if n.startswith(gname + '_'): return gname, n[len(gname) + 1:].split('.')[0].replace('_smooth', '')
        raise ValueError(o.name)
    info = [(o,) + group(o) for o in src]
    want = {}
    for o, gname, mk in info:
        r = RATIO.get(mk, .15)
        if gname.startswith('wheel') and mk == 'steel': r = .3      # spokes
        want[o.name] = tris(o.data) * r
    k = VEH_TRIS[kind] / sum(want.values())
    # new hierarchy
    def empty(name, parent, mw):
        e = bpy.data.objects.new(name, None); S.collection.objects.link(e); e.parent = parent; e.matrix_world = mw; bpy.context.view_layer.update(); return e
    def centre(gname):
        P = np.concatenate([np.array([o.matrix_world @ vv.co for vv in o.data.vertices]) for o, g_, m_ in info if g_ == gname and m_ in ('rubber', 'pu', 'rim')] or
                           [np.array([o.matrix_world @ vv.co for vv in o.data.vertices]) for o, g_, m_ in info if g_ == gname])
        c = (P.min(0) + P.max(0)) / 2; return Vector((c[0], 0, c[2])), float((P[:, 2].max() - P[:, 2].min()) / 2)
    chassis = empty('chassis', None, Matrix.Identity(4))
    front = empty('front', chassis, v['front'].matrix_world.copy())
    cf, rf = centre('wheel_f'); cr_, rr = centre('wheel_r')
    wf = empty('wheel_f', front, Matrix.Translation(cf)); wr = empty('wheel_r', chassis, Matrix.Translation(cr_))
    par = dict(root=chassis, front=front, wheel_f=wf, wheel_r=wr); made = {}
    if any(g_ == 'fork_lower' for o, g_, m_ in info):   # same rotation as `front`, origin on the front axle: local +Y is the fork axis
        mw = front.matrix_world.copy(); mw.translation = cf; par['fork_lower'] = empty('fork_lower', front, mw); par['swingarm'] = empty('swingarm', chassis, Matrix.Translation(SWING_PIVOT))
    if any(g_ == 'crank' for o, g_, m_ in info):
        src_c = bpy.data.objects.get(f'{kind}_crank'); print('CRANK SRC', src_c and tuple(src_c.matrix_world.translation))
        par['crank'] = empty('crank', chassis, Matrix.Translation((-.10, 0, .29)))
    for o, gname, mk in info:
        mw = o.matrix_world.copy(); me = decimated(o, min(1, want[o.name] * k / max(1, tris(o.data))))
        me.transform(par[gname].matrix_world.inverted() @ mw)
        if MAP[mk] != 'graphic':
            while me.uv_layers: me.uv_layers.remove(me.uv_layers[0])
        for a in [a for a in me.attributes if a.name in ('grime',)]: me.attributes.remove(a)
        fm = GMAP.get(gname, {}).get(mk, MAP[mk])
        if FIX and fm in PAL:
            a = me.attributes.new('cls', 'INT', 'POINT'); a.data.foreach_set('value', np.full(len(me.vertices), PK.index(fm) + 1, np.int32))
            l = me.uv_layers.new(name='UVMap'); l.data.foreach_set('uv', np.tile(np.array(PUV[fm], np.float32), len(me.loops)))
            me.materials.clear(); me.materials.append(FIX)
        else: me.materials.clear(); me.materials.append(M[fm])
        me.polygons.foreach_set('use_smooth', np.ones(len(me.polygons), bool))
        try: me.set_sharp_from_angle(angle=math.radians(80 if mk in ('pipe', 'chrome') else 60 if 'smooth' in o.name else 46 if mk == 'rubber' else 38))
        except Exception as e: print('sharp', e)
        n = bpy.data.objects.new('tmp', me); S.collection.objects.link(n); n.parent = par[gname]; made.setdefault((gname, MAP[mk] == 'graphic'), []).append(n)
    for o in src: bpy.data.objects.remove(o)
    for o in [o for o in bpy.data.objects if o.type == 'EMPTY' and o not in par.values()]: bpy.data.objects.remove(o)
    names = dict(root='chassis', front='front', wheel_f='wheel_f', wheel_r='wheel_r', crank='crank', fork_lower='fork_lower', swingarm='swingarm'); total = 0; joined = {}
    for (gname, isg), objs in made.items():
        j = join(objs, names[gname] + ('_graphic' if isg else '_mesh')); j.data.validate(); total += tris(j.data); joined[(gname, isg)] = j
    if FIX:
        bpy.context.view_layer.update(); allo = list(joined.values())
        for (gname, isg), j in joined.items():
            w = gname in ('wheel_f', 'wheel_r')
            bake_colours([j], [j] if w else allo, {'metal'}, table, wheel=((cf, rf) if gname == 'wheel_f' else (cr_, rr)) if w else None)
    print('TRIS', kind, total, 'axles', tuple(cf), rf, tuple(cr_), rr)
    def post(j):
        j['asset']['extras'] = dict(kind=kind, triangles=total, axle_front=[round(cf.x, 4), round(cf.z, 4)], axle_rear=[round(cr_.x, 4), round(cr_.z, 4)], radius_front=round(rf, 4), radius_rear=round(rr, 4))
    export(os.path.join(OUT, f'{kind}{SUF}.glb'), post)

RIDER = {  # part prefix -> (base class, layers in shader order, target triangles)
    'jersey': ('main', [('g_dark', 'dark'), ('g_acc', 'accent'), ('g_lite', 'white'), ('g_col', 'black')], 4600), 'trousers': ('dark', [('g_main', 'main'), ('g_acc', 'accent'), ('g_dark', 'black')], 3400),
    'neck': ('black', [], 80), 'glove': ('glove', [('g_dark', 'black'), ('g_lite', 'dark'), ('g_acc', 'accent')], 650),
    'boot': ('boot', [], 500), 'plates': ('main', [], 450), 'straps': ('black', [], 160), 'buckles': ('accent', [], 90), 'sole': ('black', [], 180), 'cuff': ('dark', [], 100),
    'shoe_sole': ('white', [], 150), 'shoe': ('boot', [('g_main', 'main'), ('g_dark', 'dark')], 700), 'sock': ('white', [], 120),
    'shell': ('helmet', [('g_dark', 'dark'), ('g_main', 'main'), ('g_acc', 'accent')], 2600), 'peak': ('helmet', [('g_main', 'main'), ('g_acc', 'accent'), ('g_dark', 'dark')], 800),
    'liner': ('black', [], 250), 'trim': ('black', [], 160), 'face': ('black', [], 100), 'grille': ('black', [], 200), 'frame': ('dark', [], 350), 'strap': ('accent', [], 200),
    'lens': ('lens', [], 200), 'bolts': ('white', [], 80)}

def deci(ob, ratio, group=None):
    md = ob.modifiers.new('d', 'DECIMATE'); md.ratio = min(1, max(ratio, .0005))
    if group: md.vertex_group = group; md.invert_vertex_group = GINV; md.vertex_group_factor = GFAC
    dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg)); ob.modifiers.remove(md); return me
GINV = os.environ.get('RDR_GINV', '1') == '1'; GFAC = float(os.environ.get('RDR_GFAC', '1')); INTER = float(os.environ.get('RDR_INTER', '5')); BFRAC = float(os.environ.get('RDR_BFRAC', '5'))
def chain_simplify(bm, budget):
    """Thin the vertices along colour borders (edges between faces of different material): Douglas-Peucker per chain, removed vertices welded onto the
    nearest kept one along the chain, so the border stays a clean shared polyline."""
    import bmesh
    be = [e for e in bm.edges if len(e.link_faces) == 2 and e.link_faces[0].material_index != e.link_faces[1].material_index]
    adj = {}
    for e in be:
        for x, y in ((e.verts[0], e.verts[1]), (e.verts[1], e.verts[0])): adj.setdefault(x, []).append(y)
    chains = []; seen = set()
    def walk(v0, v1):
        ch = [v0, v1]; seen.add(frozenset((v0.index, v1.index)))
        while len(adj[ch[-1]]) == 2 and ch[-1] is not v0:
            n = adj[ch[-1]][0] if adj[ch[-1]][0] is not ch[-2] else adj[ch[-1]][1]
            if frozenset((ch[-1].index, n.index)) in seen: break
            seen.add(frozenset((ch[-1].index, n.index))); ch.append(n)
        return ch
    for v in [v for v in adj if len(adj[v]) != 2]:
        for n in adj[v]:
            if frozenset((v.index, n.index)) not in seen: chains.append(walk(v, n))
    for v in adj:
        if len(adj[v]) == 2 and frozenset((v.index, adj[v][0].index)) not in seen: chains.append(walk(v, adj[v][0]))
    def dp(P, eps):
        n = len(P); keep = np.zeros(n, bool); keep[0] = keep[-1] = True; st = [(0, n - 1)]
        if np.linalg.norm(P[0] - P[-1]) < 1e-9 and n > 3: m = n // 2; keep[m] = True; st = [(0, m), (m, n - 1)]
        while st:
            i, j = st.pop()
            if j - i < 2: continue
            d = P[j] - P[i]; L = np.linalg.norm(d); Q = P[i + 1:j] - P[i]
            dist = np.linalg.norm(Q - np.outer(Q @ d / (L * L), d), axis=1) if L > 1e-9 else np.linalg.norm(Q, axis=1)
            k = int(dist.argmax())
            if dist[k] > eps or L > (.2 if LOD else .05): k = k if dist[k] > eps else (j - i - 2) // 2; keep[i + 1 + k] = True; st += [(i, i + 1 + k), (i + 1 + k, j)]
        return keep
    PP = [np.array([v.co for v in ch]) for ch in chains]
    for eps in ((.004, .007, .011, .016) if LOD else (.0006, .0009, .0013, .0019, .0027, .0038)):
        K = [dp(P, eps) for P in PP]
        if sum(int(k.sum()) for k in K) <= budget: break
    tm = {}
    for ch, P, k in zip(chains, PP, K):
        idx = np.flatnonzero(k); arc = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))])
        for i in range(1, len(ch) - 1):
            if k[i] or len(adj[ch[i]]) != 2: continue
            j = np.searchsorted(idx, i); a_, b_ = idx[j - 1], idx[j]; t = ch[a_] if arc[i] - arc[a_] <= arc[b_] - arc[i] else ch[b_]
            if ch[i] is not t and ch[i] not in tm: tm[ch[i]] = t
    tm = {k_: v_ for k_, v_ in tm.items() if v_ not in tm}
    if tm: bmesh.ops.weld_verts(bm, targetmap=tm)
    return len(adj), len(adj) - len(tm), eps
def border_verts(me):
    n = len(me.polygons); pm = np.zeros(n, np.int32); me.polygons.foreach_get('material_index', pm); lt = np.zeros(n, np.int32); me.polygons.foreach_get('loop_total', lt)
    vi = np.zeros(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', vi); lm = np.repeat(pm, lt); lo = np.full(len(me.vertices), 99); hi = np.full(len(me.vertices), -1)
    np.minimum.at(lo, vi, lm); np.maximum.at(hi, vi, lm); return np.flatnonzero(hi > lo)
def cut_part(o, me, nf, base, layers, order, tgt, mw, M):
    import bmesh
    names = [(attr, order.index(c)) for attr, c in layers if attr in me.attributes]
    bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.triangulate(bm, faces=bm.faces); lays = [bm.verts.layers.float[a] for a, c in names]
    for l in lays:
        for v in bm.verts:
            if abs(v[l]) < 1e-7: v[l] = 1e-7
        newv = []
        for e in [e for e in bm.edges if e.verts[0][l] * e.verts[1][l] < 0]:
            v0, v1 = e.verts; t = min(.9, max(.1, v0[l] / (v0[l] - v1[l]))); vals = [v0[k] * (1 - t) + v1[k] * t for k in lays]
            ne, nv = bmesh.utils.edge_split(e, v0, t)
            for k, x in zip(lays, vals): nv[k] = x
            nv[l] = 0.; newv.append(nv)
        if newv: bmesh.ops.connect_verts(bm, verts=newv); bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 3])
    m2 = bpy.data.meshes.new('cut'); bm.to_mesh(m2); bm.free(); n2 = len(m2.polygons)
    vi = np.zeros(n2 * 3, np.int32); m2.loops.foreach_get('vertex_index', vi); F = vi.reshape(n2, 3); cls = np.full(n2, order.index(base), np.int32)
    for a, c in names:
        f_ = np.zeros(len(m2.vertices), np.float32); m2.attributes[a].data.foreach_get('value', f_); cls[f_[F].sum(1) < 0] = c
    m2.polygons.foreach_set('material_index', cls); m2.polygons.foreach_set('use_smooth', np.ones(n2, bool))
    for a in [a.name for a in m2.attributes if a.name.startswith('g_') or a.name == 'grime']: m2.attributes.remove(m2.attributes[a])
    for k_ in order: m2.materials.append(M[k_])
    o2 = bpy.data.objects.new('src', m2); S.collection.objects.link(o2); o2.matrix_world = mw
    def protected(ob):
        b = border_verts(ob.data)
        for g in list(ob.vertex_groups): ob.vertex_groups.remove(g)
        if len(b): ob.vertex_groups.new(name='keep').add(b.tolist(), 1., 'REPLACE')
        bpy.context.view_layer.update(); return len(b)
    nb0 = protected(o2); stat = None
    if nb0:
        m_mid = deci(o2, tgt * INTER / max(1, tris(m2)), 'keep'); bm = bmesh.new(); bm.from_mesh(m_mid); stat = chain_simplify(bm, tgt / BFRAC)
        bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 3]); bm.to_mesh(m_mid); bm.free(); old = o2.data; o2.data = m_mid; bpy.data.meshes.remove(old); nb = protected(o2)
    m3 = deci(o2, tgt / max(1, tris(o2.data)), 'keep' if nb0 else None) if tris(o2.data) > tgt else o2.data.copy()
    print('PART', o.name, 'border', nb0, stat, 'tris', tris(m3), 'target', int(tgt))
    bpy.data.objects.remove(o2)
    pm = np.zeros(len(m3.polygons), np.int32); m3.polygons.foreach_get('material_index', pm); m3.materials.clear(); fin = []; fc = np.zeros(len(pm), np.int32); out = np.zeros(len(pm), np.int32)
    for ci in np.unique(pm):
        cn = order[ci]; f_ = LODR.get(cn, cn) if LOD else 'main' if cn == 'glove' else 'boot' if cn in RFIX else cn
        if f_ not in fin: fin.append(f_); m3.materials.append(M[f_])
        sel = pm == ci; out[sel] = fin.index(f_)
        if not LOD and cn in RFIX: fc[sel] = RFIX.index(cn) + 1
    m3.polygons.foreach_set('material_index', out); a_ = m3.attributes.new('fcls', 'INT', 'FACE'); a_.data.foreach_set('value', fc)
    m3.polygons.foreach_set('use_smooth', np.ones(len(m3.polygons), bool)); m3.update()
    n = bpy.data.objects.new('p', m3); S.collection.objects.link(n); n.matrix_world = mw; return n

def rider_pose(kind, pose):
    import rider
    r = rider.make_rider(pose, dict(main=COL['main'], accent=COL['accent'], dark=COL['rider_dark'], helmet=COL['helmet'], lens=COL['lens'], number='8'), vehicle=kind)
    bpy.context.view_layer.update()
    M = dict(main=mat('main', COL['main'], .8), accent=mat('accent', COL['accent'], .8), dark=mat('dark', COL['rider_dark'], .8), helmet=mat('helmet', COL['helmet'], .3),
             lens=mat('lens', COL['lens'], .12, .4), glove=mat('glove', COL['main'], .6), boot=mat('boot', (.83, .84, .86, 1), .45), black=mat('black', (.012, .012, .014, 1), .7),
             white=mat('white', (.83, .84, .86, 1), .6))
    order = list(M); nim = next(i for i in bpy.data.images if i.name.startswith('rider_number')); nim.scale(512, 256)
    nm = mat('number', (1, 1, 1, 1), .8); nt = nm.node_tree; t = nt.nodes.new('ShaderNodeTexImage'); t.image = nim; b = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    nt.links.new(t.outputs['Color'], b.inputs['Base Color']); nt.links.new(t.outputs['Alpha'], b.inputs['Alpha'])
    made = []; root = r['root']
    for o in [o for o in root.children if o.type == 'MESH']:
        part = o.name[len('rider_'):].split('.')[0]; key = part[:-2] if part[-2:] in ('_L', '_R') else part
        if LOD and key in ('grille', 'bolts', 'trim', 'liner'): continue      # round 5: tiny loose-piece parts that cannot be decimated (the grille alone was 3.9k triangles)
        base, layers, target = RIDER[key]; me = o.data; nf = len(me.polygons)
        vi = np.zeros(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', vi); F = vi.reshape(nf, -1)
        cls = np.full(nf, order.index(base), np.int32)
        for attr, c in layers:
            if attr in me.attributes:
                a = np.zeros(len(me.vertices), np.float32); me.attributes[attr].data.foreach_get('value', a); cls[a[F].mean(1) < 0] = order.index(c)
        if key == 'jersey' and 'print' in me.uv_layers:
            uv = np.zeros(len(me.loops) * 2, np.float32); me.uv_layers['print'].data.foreach_get('uv', uv); uv = uv.reshape(nf, -1, 2)
            ok = ((uv > .0) & (uv < 1.)).all((1, 2))
            if ok.any():
                P = np.zeros(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', P); P = P.reshape(-1, 3)
                Nn = np.zeros(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('normal', Nn); Nn = Nn.reshape(-1, 3)
                used = np.unique(F[ok]); rem = np.full(len(P), -1); rem[used] = np.arange(len(used)); f2 = rem[F[ok]]
                m2 = bpy.data.meshes.new('numpatch'); m2.from_pydata((P[used] + Nn[used] * .004).tolist(), [], f2.tolist()); m2.update()
                l = m2.uv_layers.new(name='UVMap'); l.data.foreach_set('uv', uv[ok].ravel()); m2.materials.append(nm)
                m2.polygons.foreach_set('use_smooth', np.ones(len(m2.polygons), bool))
                o2 = bpy.data.objects.new('numpatch', m2); S.collection.objects.link(o2); o2.matrix_world = o.matrix_world.copy(); bpy.context.view_layer.update()
                m3 = decimated(o2, min(1, (120 if LOD else 500) / max(1, tris(m2)))); o3 = bpy.data.objects.new('n', m3); S.collection.objects.link(o3); o3.matrix_world = o.matrix_world.copy(); made.append(o3)
                bpy.data.objects.remove(o2)
            me.uv_layers.remove(me.uv_layers['print'])
        while me.uv_layers: me.uv_layers.remove(me.uv_layers[0])
        # round 5: the part stays ONE welded mesh. Decimate to an intermediate density, cut the mesh exactly along each graphic border (the zero line of
        # the layer fields), then decimate to the target with every border vertex locked: clean lines and no cracks, because both sides share vertices.
        mw = o.matrix_world.copy(); tgt = max(30, target * .16) if LOD else target
        made.append(cut_part(o, me, nf, base, layers, order, tgt, mw, M))
    for o in list(root.children): bpy.data.objects.remove(o)
    bpy.data.objects.remove(root); bpy.context.view_layer.update()
    # number patch last so it is its own primitive; uv-less parts joined first
    nums = [o for o in made if o.name.startswith('n')]
    body = join([o for o in made if o.name.startswith('p')], 'rider'); body.data.validate()
    if LOD and tris(body.data) > 6000:      # round 5: parts are already welded and cut cleanly, this whole-body pass (which wrecked the mesh) is now only a safety net. round 4: weld the colour pieces back together, then decimate the whole body as one mesh to about 3.9k
        import bmesh
        bm = bmesh.new(); bm.from_mesh(body.data); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=.0004); bm.to_mesh(body.data); bm.free()
        for _ in range(3):
            if tris(body.data) <= 4000: break
            me = decimated(body, 3800 / tris(body.data)); me.materials.clear()
            for m_ in body.data.materials: me.materials.append(m_)
            me.polygons.foreach_set('use_smooth', np.ones(len(me.polygons), bool)); old = body.data; body.data = me; bpy.data.meshes.remove(old); me.name = 'rider'
    total = tris(body.data)
    for o in nums: o.name = 'rider_number'; o.parent = body; o.matrix_parent_inverse = body.matrix_world.inverted(); total += tris(o.data)
    bpy.context.view_layer.update()
    bake_colours([body], [body], set() if LOD else {'boot'}, [tuple(M[k_].node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value)[:3] for k_ in RFIX], strength=.7, dust=0.)
    if not LOD: M['boot'].node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (1, 1, 1, 1); M['boot'].node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = .5
    used = set(p.material_index for p in body.data.polygons)
    print('TRIS', kind, pose, total)
    if os.environ.get('RDR_DBG'): pm_ = np.zeros(len(body.data.polygons), np.int32); body.data.polygons.foreach_get('material_index', pm_); print('DBG', [m_.name for m_ in body.data.materials], np.bincount(pm_).tolist(), len(body.data.vertices))
    def post(j):
        for m in j.get('materials', []):
            if m['name'] == 'number': m['alphaMode'] = 'MASK'; m['alphaCutoff'] = .5
        j['asset']['extras'] = dict(kind=OUTKIND or kind, pose=OUTPOSE or pose, triangles=total)
    export(os.path.join(OUT, f'rider_{OUTKIND or kind}_{OUTPOSE or pose}{SUF}.glb'), post)

if sys.argv[1] == 'vehicle': vehicle(sys.argv[2])
else: rider_pose(sys.argv[2], sys.argv[3])
