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
VEH_TRIS = {'mx': 30000, 'bmx': 24000, 'scooter': 14000}
LOD = bool(os.environ.get('RDR_LOD')); SUF = '_lod' if LOD else ''      # RDR_LOD=1: rival level of detail (about 6k vehicle / 4k rider, at most 6 materials)
if LOD: VEH_TRIS = {'mx': 6500, 'bmx': 6000, 'scooter': 4500}
LODV = {'main_metal': 'main', 'accent_metal': 'accent', 'metal_dark': 'dark', 'rubber': 'dark', 'plate': 'metal'}
LODR = {'glove': 'main', 'black': 'dark', 'white': 'helmet', 'boot': 'helmet', 'lens': 'accent'}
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
def export(path, post=None):
    for m in bpy.data.materials:
        if 'final' in m: m.name = m['final']
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', export_yup=True, export_apply=False, export_animations=False, export_extras=False,
                              export_vertex_color='NONE', export_image_format='AUTO', export_cameras=False, export_lights=False)
    j = patch_glb(path, post or (lambda j: None)); print('WROTE', path, os.path.getsize(path) // 1024, 'KB', 'nodes', [n['name'] for n in j['nodes']])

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
    g = mat('graphic', (1, 1, 1, 1), .32); nt = g.node_tree; t = nt.nodes.new('ShaderNodeTexImage'); t.image = gim
    nt.links.new(t.outputs['Color'], next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED').inputs['Base Color']); M['graphic'] = g
    MAP = dict(main='main', accent='accent', white='plate', graphic='graphic', dark='dark', blackplastic='dark', rubber='rubber', grip='dark', seat='dark', alloy='metal', cast='metal',
               steel='metal', darkmetal='metal_dark', chrome='metal', pipe='metal', anod='accent_metal', anod_main='main_metal', rim='rim', gold='metal', spring='accent', paint='main',
               griptape='rubber', lens='dark', pu='accent')
    RATIO = dict(graphic=.14, steel=.07, alloy=.08, seat=.05, rubber=.22, rim=.3, grip=.05, pipe=.1, white=.12, spring=.12)
    if LOD: MAP = {k: LODV.get(v_, v_) for k, v_ in MAP.items()}
    src = [o for o in bpy.data.objects if o.type == 'MESH']
    def group(o):
        n = o.name[len(kind) + 1:]
        for gname in ('wheel_f', 'wheel_r', 'front', 'crank', 'root'):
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
    if any(g_ == 'crank' for o, g_, m_ in info):
        src_c = bpy.data.objects.get(f'{kind}_crank'); print('CRANK SRC', src_c and tuple(src_c.matrix_world.translation))
        par['crank'] = empty('crank', chassis, Matrix.Translation((-.10, 0, .29)))
    for o, gname, mk in info:
        mw = o.matrix_world.copy(); me = decimated(o, min(1, want[o.name] * k / max(1, tris(o.data))))
        me.transform(par[gname].matrix_world.inverted() @ mw)
        if MAP[mk] != 'graphic':
            while me.uv_layers: me.uv_layers.remove(me.uv_layers[0])
        for a in [a for a in me.attributes if a.name in ('grime',)]: me.attributes.remove(a)
        me.materials.clear(); me.materials.append(M[MAP[mk]])
        me.polygons.foreach_set('use_smooth', np.ones(len(me.polygons), bool))
        try: me.set_sharp_from_angle(angle=math.radians(60 if 'smooth' in o.name else 38))
        except Exception as e: print('sharp', e)
        n = bpy.data.objects.new('tmp', me); S.collection.objects.link(n); n.parent = par[gname]; made.setdefault((gname, MAP[mk] == 'graphic'), []).append(n)
    for o in src: bpy.data.objects.remove(o)
    for o in [o for o in bpy.data.objects if o.type == 'EMPTY' and o not in par.values()]: bpy.data.objects.remove(o)
    names = dict(root='chassis', front='front', wheel_f='wheel_f', wheel_r='wheel_r', crank='crank'); total = 0
    for (gname, isg), objs in made.items():
        j = join(objs, names[gname] + ('_graphic' if isg else '_mesh')); j.data.validate(); total += tris(j.data)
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
        # split by colour class BEFORE decimating, so the graphic borders stay clean lines instead of being chewed up
        P = np.zeros(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', P); P = P.reshape(-1, 3); mw = o.matrix_world.copy()
        for ci in np.unique(cls):
            sel = cls == ci; used = np.unique(F[sel]); rem = np.full(len(P), -1); rem[used] = np.arange(len(used))
            m2 = bpy.data.meshes.new('piece'); m2.from_pydata(P[used].tolist(), [], rem[F[sel]].tolist()); m2.update()
            m2.polygons.foreach_set('use_smooth', np.ones(len(m2.polygons), bool)); m2.materials.append(M[LODR.get(order[ci], order[ci]) if LOD else order[ci]])
            o2 = bpy.data.objects.new('src', m2); S.collection.objects.link(o2); o2.matrix_world = mw; bpy.context.view_layer.update()
            tgt = max(10, target * sel.sum() / nf * .1) if LOD else max(24, target * sel.sum() / nf)
            m3 = decimated(o2, min(1, tgt / max(1, tris(m2)))); bpy.data.objects.remove(o2)
            n = bpy.data.objects.new('p', m3); S.collection.objects.link(n); n.matrix_world = mw; made.append(n)
    for o in list(root.children): bpy.data.objects.remove(o)
    bpy.data.objects.remove(root); bpy.context.view_layer.update()
    # number patch last so it is its own primitive; uv-less parts joined first
    nums = [o for o in made if o.name.startswith('n')]
    body = join([o for o in made if o.name.startswith('p')], 'rider'); body.data.validate(); total = tris(body.data)
    for o in nums: o.name = 'rider_number'; o.parent = body; o.matrix_parent_inverse = body.matrix_world.inverted(); total += tris(o.data)
    # drop unused material slots
    used = set(p.material_index for p in body.data.polygons)
    print('TRIS', kind, pose, total)
    def post(j):
        for m in j.get('materials', []):
            if m['name'] == 'number': m['alphaMode'] = 'MASK'; m['alphaCutoff'] = .5
        j['asset']['extras'] = dict(kind=kind, pose=pose, triangles=total)
    export(os.path.join(OUT, f'rider_{kind}_{pose}{SUF}.glb'), post)

if sys.argv[1] == 'vehicle': vehicle(sys.argv[2])
else: rider_pose(sys.argv[2], sys.argv[3])
