"""GLAD 2 WIN "the crew": four stylised helmet-off characters (ids c1..c4, never names) on the kit rider's body.
    python3 crew.py render c1 [draft] [face]   portrait + full-body hero -> ../../art/crew_c1.webp, crew_c1_full.webp  (draft: small and fast, to /tmp/crew;
                                               face: head only, no body)
    python3 crew.py lineup [draft]             all four with their bikes on red dirt -> ../../art/crew_lineup.webp
    python3 crew.py glb                        ../../models/crew_head_c1..c4.glb (about 3k triangles, vertex colours) + the `crew` section of manifest.json
To restyle a character edit its entry in CREW below and run render + glb again. Nothing else in the file is per character.
Head space: x forward, y left, z up, ORIGIN AT THE NECK BASE (the kit skeleton's neck joint N; the helmet centre is N + 0.172 along the head axis).
"""
import sys, os, math, json
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
ROOT = os.path.normpath(os.path.join(HERE, '..', '..')); TMP = '/tmp/crew'; os.makedirs(TMP, exist_ok=True)
import crew_pose, rider, numpy as np, bpy
from mathutils import Matrix, Vector
from rider import V, nrm, perp, rot, sd_cone, sd_ell, smin, smax, sstep, polygonise, grad, noise3, col

# ---------------------------------------------------------------------------------------------- the character sheet (edit here)
# hair.style: one of HAIR below. freckles: how many (0 = none). ears: 1 normal, >1 more prominent. build: (depth, width) multipliers on the body.
# scale: age scale of rider + bike. head: head size relative to an adult-proportioned kit head, in world units (so younger = relatively bigger).
# mouth: 'smile' (closed, warm) | 'grin' (open, teeth) | 'smirk'. kit: the kit rider/vehicle colour keys.
CREW = {
    'c1': dict(scale=1.00, build=(1.05, 1.07), head=1.20, skin='#eebb97', freckles=34, eye='#5f8296', ears=1.0, mouth='smile', face=1.03,
               hair=dict(style='tousled_fringe', colour='#8a683c', tips='#c09a5c', brow='#6e5130'),
               kit=dict(main='#ff6a14', accent='#f4f5f7', dark='#14203f', helmet='#ff6a14', lens='#ffb020', number='11', rim='#14203f', jersey=dict(dark='#ff6a14', main='#14203f'))),
    'c2': dict(scale=0.86, build=(0.95, 0.93), head=1.13, skin='#f1c4a1', freckles=60, eye='#5d8fa8', ears=1.1, mouth='grin', face=0.97,
               hair=dict(style='short_textured', colour='#d9bb7c', tips='#f1dca6', brow='#a8894f'),
               kit=dict(main='#0a9aa2', accent='#f4f5f7', dark='#0d3a44', helmet='#f4f5f7', lens='#28d0c8', number='8', rim='#f4f5f7', jersey=dict(dark='#0a9aa2', main='#0d3a44'))),
    'c3': dict(scale=0.86, build=(1.0, 1.0), head=1.13, skin='#eec3a0', freckles=0, eye='#6b4a2e', ears=1.0, mouth='grin_small', face=1.0,
               hair=dict(style='short_neat', colour='#5b3d26', tips='#80593a', brow='#3e2918'),
               kit=dict(main='#f2f3f5', accent='#16234d', dark='#16234d', helmet='#f2f3f5', lens='#3b6cff', number='8', rim='#16234d', jersey=dict(dark='#f2f3f5', main='#16234d'))),
    'c4': dict(scale=0.93, build=(1.0, 1.0), head=1.16, skin='#e9bd98', freckles=0, eye='#4a3324', ears=1.0, mouth='smirk', face=1.0,
               hair=dict(style='short_quiff', colour='#1f1a18', tips='#3a302b', brow='#171210'),
               kit=dict(main='#9be11b', accent='#9be11b', dark='#111315', helmet='#111315', lens='#9be11b', number='4', rim='#9be11b')),
}
# hair styles: cap = thickness of the scalp layer, line = (height, slope) of the hairline plane, then clump fields.
HAIR = {
    'tousled_fringe': dict(cap=.011, line=(.030, .50), n=26, L=.074, r=.021, lift=7, curl=30, twist=42, blend=.020, flow='radial',
                           fringe=dict(n=6, L=.057, r=.020, sweep=.50, lift=14, curl=40)),
    'short_textured': dict(cap=.007, line=(.046, .52), n=38, L=.034, r=.0145, lift=22, curl=16, twist=34, blend=.014, flow='radial',
                           fringe=dict(n=6, L=.030, r=.014, sweep=.15, lift=52, curl=10)),
    'short_neat':     dict(cap=.009, line=(.040, .50), n=24, L=.050, r=.019, lift=6, curl=22, twist=14, blend=.020, flow='side',
                           fringe=dict(n=5, L=.046, r=.018, sweep=.9, lift=24, curl=42)),
    'short_quiff':    dict(cap=.009, line=(.040, .50), n=24, L=.046, r=.019, lift=6, curl=18, twist=16, blend=.020, flow='back',
                           fringe=dict(n=5, L=.046, r=.020, sweep=.2, lift=38, curl=30)),
}
HC = V(.012, 0, .132)                    # head centre above the neck base, head space
SK_C, SK_R = V(-.012, 0, .022), (.100, .088, .103)
def lin(h): return np.array(col(h)[:3])

# ---------------------------------------------------------------------------------------------- head, hair
def head_sdf(ch):
    e = ch.get('ears', 1.); fw = ch.get('face', 1.)
    def f(P):
        Q = P - HC
        d = sd_ell(Q, SK_C, SK_R)
        d = smin(d, sd_ell(Q, V(.014, 0, -.047), (.078, .077 * fw, .070)), .045)            # cheeks and chin: round, child-like
        d = smin(d, sd_ell(Q, V(.089, 0, -.031), (.0170, .0175, .0140)), .020)               # button nose
        for k in (1, -1):
            th = math.radians(32 + 22 * (e - 1) / .2); a1 = V(-math.cos(th), k * math.sin(th), 0); a2 = V(k * math.sin(th), math.cos(th), 0)
            Fm = np.stack([a1, a2, V(0, 0, 1)]); c = V(-.012, k * .083, -.013) + a1 * .013 * e
            ear = sd_ell(Q, c, (.021 * e, .0075, .027 * e), Fm)
            ear = smax(ear, -sd_ell(Q, c + a2 * (-k) * .0075 + a1 * .002, (.013 * e, .0055, .018 * e), Fm), .004)      # shallow bowl
            d = smin(d, ear, .009)
        d = smin(d, sd_cone(P, V(-.004, 0, -.05), V(.0, 0, .09), .043, .037), .030)                                     # neck
        return smin(d, sd_ell(P, V(-.008, 0, -.045), (.034, .046, .022)), .02)                                            # hidden shoulder plug
    return f

def hair_sdf(ch, seed):
    st = HAIR[ch['hair']['style']]; rng = np.random.default_rng(seed); R = np.array(SK_R); cones = []
    z0, sl = st['line']
    def clump(p, t, n, L, r, lift, curl):
        lift, curl = math.radians(lift), math.radians(curl); a = p - n * .006
        m = p + (t * math.cos(lift) + n * math.sin(lift)) * L * .55
        tip = m + (t * math.cos(lift - curl) + n * math.sin(lift - curl)) * L * .45
        cones.extend([(a, m, r, r * .86), (m, tip, r * .86, r * .55)])
    crown = SK_C + V(-.03, .012, .10); tries = 0
    while len(cones) < st['n'] * 2 and tries < 4000:
        tries += 1; d = nrm(rng.normal(size=3)); p = SK_C + R * d
        if p[2] < z0 + sl * p[0] + .012 or p[0] > .055: continue
        n = nrm(d / R); t = perp(p - crown, n)
        if st['flow'] == 'side': t = perp(V(.25, 1, -.25), n)
        if st['flow'] == 'back': t = perp(V(-1, .15, -.2), n)
        if np.linalg.norm(t) < .01: t = perp(V(1, 0, 0), n)
        t = nrm(t); a = math.radians(rng.uniform(-1, 1) * st['twist']); t = t * math.cos(a) + np.cross(n, t) * math.sin(a)
        clump(p, t, n, st['L'] * rng.uniform(.75, 1.25), st['r'] * rng.uniform(.85, 1.15), st['lift'] + rng.uniform(-14, 14), st['curl'])
    fr = st.get('fringe')
    if fr:
        for i in range(fr['n']):
            y = (i / (fr['n'] - 1) * 2 - 1) * .066; x = .050 + rng.uniform(-.008, .008); zz = SK_R[2] * math.sqrt(max(.05, 1 - ((x - SK_C[0]) / R[0]) ** 2 - (y / R[1]) ** 2))
            p = SK_C + V(x - SK_C[0], y, zz); n = nrm((p - SK_C) / R / R); t = nrm(perp(V(1, fr['sweep'] + y * 2.0, -.2), n))
            clump(p, t, n, fr['L'] * rng.uniform(.85, 1.15) * (1 - .25 * abs(y) / .066), fr['r'] * rng.uniform(.9, 1.1), fr['lift'] + rng.uniform(-8, 8), fr['curl'])
    def f(P):
        Q = P - HC; sk = sd_ell(Q, SK_C, SK_R)
        d = smax(sk - st['cap'], -(Q[:, 2] - (z0 + sl * Q[:, 0])), .012)
        d = np.maximum(d, -(sk + .004))
        for a, b, ra, rb in cones: d = smin(d, sd_cone(Q, a, b, ra, rb), st.get('blend', .008))
        return d
    return f

def project(f, YZ, lift):
    """drop (y, z) points (relative to the head centre) onto the front of the face along x; return points lifted off the skin."""
    n = len(YZ); lo = np.full(n, .0); hi = np.full(n, .18)
    pts = lambda x: np.stack([x, YZ[:, 0], YZ[:, 1]], 1) + HC
    for _ in range(20):
        mid = (lo + hi) / 2; ins = f(pts(mid)) < 0; lo = np.where(ins, mid, lo); hi = np.where(ins, hi, mid)
    P = pts(hi); return P + grad(f, P) * lift

class Decals:
    def __init__(s, f, k): s.f, s.k, s.P, s.F, s.C = f, k, [], [], []
    def grid(s, fn, nu, nv, colour, lift, closed=False):
        if s.k > 1: nu = max(4, nu // 2 + 1); nv = min(nv, 3)          # game mesh: half the segments
        u = np.linspace(0, 1, nu); v = np.linspace(0, 1, nv); U, Vv = np.meshgrid(u, v, indexing='ij'); YZ = fn(U.ravel(), Vv.ravel())
        P = project(s.f, YZ, lift * s.k); idx = np.arange(nu * nv).reshape(nu, nv)
        q = np.stack([idx[:-1, :-1], idx[1:, :-1], idx[1:, 1:], idx[:-1, 1:]], -1).reshape(-1, 4)
        nx = np.cross(P[q[:, 1]] - P[q[:, 0]], P[q[:, 3]] - P[q[:, 0]])[:, 0].sum()
        if nx < 0: q = q[:, ::-1]
        C = colour(U.ravel(), Vv.ravel(), YZ) if callable(colour) else np.tile(np.asarray(colour, float), (len(P), 1))
        o = sum(len(p) for p in s.P); s.P.append(P); s.F.append(q + o); s.C.append(C)
    def ellipse(s, c, ry, rz, colour, lift, nu=30, nv=4, rot_=0.):
        cr, sr = math.cos(rot_), math.sin(rot_)
        def fn(u, v):
            a = u * 2 * math.pi; r = .03 + .97 * v; y = ry * r * np.cos(a); z = rz * r * np.sin(a)
            return np.stack([c[0] + y * cr - z * sr, c[1] + y * sr + z * cr], 1)
        s.grid(fn, nu, nv, colour, lift)
    def strip(s, centre, half, thick, colour, lift, nu=22, nv=3):
        """centre(t) -> z offset for t in -1..1; thick(t) -> half thickness."""
        def fn(u, v):
            t = u * 2 - 1; return np.stack([half[0] + half[1] * t, centre(t) + (v * 2 - 1) * thick(t)], 1)
        s.grid(fn, nu, nv, colour, lift)
    def result(s): return np.concatenate(s.P), np.concatenate(s.F), np.concatenate(s.C)

def build_head(cid, glb=False):
    """-> dict name -> (P, F, colours per vertex), head space, unscaled."""
    ch = CREW[cid]; seed = int(cid[1:]) * 7 + 3; f = head_sdf(ch); hf = hair_sdf(ch, seed); skin = lin(ch['skin']); k = 3. if glb else 1.
    h = .0046 if glb else .0022
    P, F = polygonise(f, V(-.13, -.14, -.085), V(.14, .14, .28), h)
    def skin_col(P):
        Q = P - HC; c = np.tile(skin, (len(P), 1)); rose = skin * V(1.0, .62, .60)
        for kk in (1, -1):
            w = np.exp(-(((Q[:, 1] - kk * .050) / .024) ** 2 + ((Q[:, 2] + .040) / .018) ** 2)) * (Q[:, 0] > 0) * .42; c = c * (1 - w[:, None]) + rose * w[:, None]
            w = np.exp(-(((Q[:, 1] - kk * .098) / .02) ** 2 + ((Q[:, 2] + .012) / .03) ** 2)) * .30; c = c * (1 - w[:, None]) + rose * w[:, None]
        w = np.exp(-(((Q[:, 0] - .105) / .014) ** 2 + (Q[:, 1] / .016) ** 2 + ((Q[:, 2] + .032) / .014) ** 2)) * .28; c = c * (1 - w[:, None]) + rose * w[:, None]
        return c
    hc, ht = lin(ch['hair']['colour']), lin(ch['hair']['tips'])
    HP, HF = polygonise(hf, V(-.15, -.13, .10), V(.16, .13, .30), .0050 if glb else .0020)
    def hair_col(P):
        Q = P - HC; t = np.clip((sd_ell(Q, SK_C, SK_R) - .006) / .028, 0, 1); nz = noise3(Q * 38., 5) * .5 + .5
        c = hc[None] * (1 - t[:, None]) + ht[None] * t[:, None]; return c * (.84 + .22 * nz[:, None])
    D = Decals(f, k); E = Decals(f, k)                      # matte features, glossy eyes
    ez, ey = -.004, .0365; ry, rz = .0190, .0215; iris = lin(ch['eye']); white = V(.80, .80, .79); dark = V(.030, .020, .016); gaze = V(-.0030, .0022)
    for kk in (1, -1):
        c = V(kk * ey, ez)
        E.ellipse(c, ry, rz, lambda u, v, YZ: white[None] * (.80 + .20 * np.clip((c[1] + rz * .2 - YZ[:, 1]) / rz + .6, 0, 1))[:, None], .0005)
        ci = c + gaze + V(-kk * .0012, 0)
        E.ellipse(ci, .0142, .0152, lambda u, v, YZ: iris[None] * ((.38 + .62 * (1 - v) ** .6) * (1 + .75 * np.clip(-(YZ[:, 1] - ci[1]) / .015, -.3, 1)))[:, None], .0009)
        E.ellipse(ci, .0074, .0080, dark, .0013, nu=20, nv=2)
        E.ellipse(ci + V(.0050, .0056), .0036, .0040, V(1.6, 1.6, 1.6), .0017, nu=14, nv=2)
        E.ellipse(ci + V(-.0048, -.0052), .0017, .0017, V(1.2, 1.2, 1.2), .0017, nu=10, nv=2)
        # upper lid line: a soft dark arc over the top of the eye, thicker towards the outer corner
        def lid(u, v, c=c, kk=kk):
            a = math.radians(8) + u * math.radians(164); r = 1.0 + (v - .25) * (.13 + .10 * np.sin(a) + .06 * (np.cos(a) * kk > 0))
            return np.stack([c[0] + ry * r * np.cos(a), c[1] + rz * r * np.sin(a)], 1)
        D.grid(lid, 26, 3, lin(ch['hair']['brow']) * .45, .0015)
        bz = ez + .0405; arch = .0045
        D.strip(lambda t, kk=kk: bz + arch * (1 - t * t) + .0030 * t * kk * (1 if True else 0), (kk * (ey + .001), .0185), lambda t, kk=kk: .0036 * (1 - .55 * np.clip(t * kk, 0, 1)) * (1 - .3 * t * t),
                lin(ch['hair']['brow']), .0008, nu=16)
    mz = -.066; m = ch['mouth']; lipd = V(.30, .075, .065); inside = V(.16, .028, .028); teeth = V(.93, .92, .88); tongue = V(.72, .20, .20)
    if m in ('smile', 'smirk'):
        w = .029 if m == 'smile' else .024; dip = .0105 if m == 'smile' else .0070; sk_ = .0035 if m == 'smirk' else 0.
        D.strip(lambda t: mz - dip * (1 - t * t) + sk_ * t, (0, w), lambda t: .0010 + .0020 * (1 - t * t), lipd, .0007, nu=26)
        for kk in (1, -1):      # little smile creases at the corners
            D.ellipse(V(kk * (w + .0025), mz + .0012 + sk_ * kk), .0016, .0042, lipd * 1.2, .0007, nu=8, nv=2, rot_=-kk * .5)
    else:
        w, d1, d2 = (.033, .0050, .0290) if m == 'grin' else (.026, .0045, .0190)
        up = lambda t: mz + .004 - d1 * (1 - t * t); lo_ = lambda t: mz + .004 - d2 * (1 - t * t) ** .75
        band = lambda a, b: (lambda t: (up(t) * (1 - (a + b) / 2) + lo_(t) * (a + b) / 2), lambda t: np.abs(up(t) - lo_(t)) * (b - a) / 2)
        for (a, b), cc, lf in (((0, 1), inside, .0006), ((.0, .40), teeth, .0009), ((.74, .97), tongue, .0009)):
            ce, th = band(a, b); tw = w if a == 0 else w * .72
            D.strip(ce if a == 0 else (lambda t, ce=ce, tw=tw: ce(t * tw / w)), (0, tw), th if a == 0 else (lambda t, th=th, tw=tw: th(t * tw / w) * (1 - .0 * t)), cc, lf, nu=30)
        D.strip(lambda t: up(t) + .0004, (0, w + .001), lambda t: .0009 + .0004 * (1 - t * t), lipd, .0011, nu=30)
    rng = np.random.default_rng(seed); nf = 0; fcol = skin * V(.74, .52, .40)
    while nf < ch.get('freckles', 0):
        y = rng.normal(0, .034); z = rng.normal(-.030, .012)
        if abs(y) > .068 or z > -.006 or z < -.056: continue
        if min(((abs(y) - ey) / (ry * 1.25)) ** 2 + ((z - ez) / (rz * 1.2)) ** 2, 9) < 1: continue
        if abs(y) < .012 and z < -.036: continue
        r = rng.uniform(.0011, .0020); D.ellipse(V(y, z), r, r * rng.uniform(.8, 1.1), fcol * rng.uniform(.85, 1.15), .0004, nu=4 if glb else 8, nv=2); nf += 1
    return dict(skin=(P, F, skin_col), hair=(HP, HF, hair_col), face=D.result(), eye=E.result())

# ---------------------------------------------------------------------------------------------- Blender
def new_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True); return bpy.context.scene
def vmat(name, rough=.5, sss=0., coat=0., sheen=0., emit=0.):
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; b = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    a = nt.nodes.new('ShaderNodeVertexColor'); a.layer_name = 'Col'; nt.links.new(a.outputs['Color'], b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = rough
    if sss: b.inputs['Subsurface Weight'].default_value = sss; b.inputs['Subsurface Radius'].default_value = (.9, .35, .2); b.inputs['Subsurface Scale'].default_value = .012
    if coat: b.inputs['Coat Weight'].default_value = coat; b.inputs['Coat Roughness'].default_value = .05
    if sheen: b.inputs['Sheen Weight'].default_value = sheen
    if emit: nt.links.new(a.outputs['Color'], b.inputs['Emission Color']); b.inputs['Emission Strength'].default_value = emit
    return m
def mesh(name, P, F, C, mat, parent=None):
    me = bpy.data.meshes.new(name); me.from_pydata(np.asarray(P).tolist(), [], np.asarray(F).tolist()); me.update()
    me.polygons.foreach_set('use_smooth', np.ones(len(me.polygons), bool))
    set_col(me, C(np.asarray(P)) if callable(C) else C); me.materials.append(mat)
    ob = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(ob); ob.parent = parent; return ob
def set_col(me, C):
    vi = np.zeros(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', vi)
    for ca in list(me.color_attributes): me.color_attributes.remove(ca)
    ca = me.color_attributes.new('Col', 'FLOAT_COLOR', 'CORNER'); c4 = np.ones((len(vi), 4), np.float32); c4[:, :3] = np.asarray(C)[vi]
    ca.data.foreach_set('color', c4.ravel()); me.color_attributes.active_color = ca

def add_head(cid, parent, M, glb=False):
    parts = build_head(cid, glb); e = bpy.data.objects.new('crew_head_' + cid, None); bpy.context.scene.collection.objects.link(e); e.parent = parent; e.matrix_local = M
    mats = dict(skin=vmat('crew_skin', .48, sss=.0 if glb else .30), hair=vmat('crew_hair', .55, sheen=.3), face=vmat('crew_face', .6), eye=vmat('crew_eye', .38, emit=.10))
    return e, {n: mesh(f'crew_{n}', P, F, C, mats[n], e) for n, (P, F, C) in parts.items()}

def character(cid, at=(0, 0, 0), head_yaw=-16, body=True, yaw=0.):
    ch = CREW[cid]; s = ch['scale']; bx, by = ch['build']
    J = rider.skeleton(crew_pose.POSE, 'mx'); N = J['N']
    if body:
        r = rider.make_rider(crew_pose.POSE, {k: ch['kit'][k] for k in ('main', 'accent', 'dark', 'helmet', 'lens', 'number')}, 'mx'); root = r['root']
        for n in ('neck', 'face'): bpy.data.objects.remove(r['parts'].pop(n))
        if ch['kit'].get('jersey'):          # the jersey reads mostly as `dark`: optional per-garment colour overrides
            kk = dict(ch['kit']); kk.update(kk.pop('jersey')); r2 = rider.make_rider(crew_pose.POSE, {k: kk[k] for k in ('main', 'accent', 'dark', 'helmet', 'lens', 'number')}, 'mx')
            for n in ('jersey', 'glove_L', 'glove_R'): r['parts'][n].data.materials[0] = r2['parts'][n].data.materials[0]
            for o in r2['parts'].values(): bpy.data.objects.remove(o)
            bpy.data.objects.remove(r2['root'])
        Mo = Matrix.Translation(J['head']) @ Matrix(J['headR']).to_4x4(); H = crew_pose.HELMET_AT
        Mn = Matrix.Translation(H['pos']) @ Matrix.Rotation(math.radians(H['yaw']), 4, 'Z') @ Matrix.Rotation(math.radians(H['roll']), 4, 'X') @ Matrix.Rotation(math.radians(H['pitch']), 4, 'Y')
        for n in ('shell', 'peak', 'liner', 'trim', 'frame', 'strap', 'lens', 'bolts', 'grille'): r['parts'][n].data.transform(Mn @ Mo.inverted())
    else:
        root = bpy.data.objects.new('crew_' + cid, None); bpy.context.scene.collection.objects.link(root)
    root.location = at; root.rotation_euler = (0, 0, math.radians(yaw)); root.scale = (s * bx, s * by, s); k = ch['head'] / s
    M = Matrix.Translation(N) @ Matrix.Rotation(math.radians(head_yaw), 4, 'Z') @ Matrix.Rotation(math.radians(3), 4, 'Y') @ Matrix.Diagonal((k / bx, k / by, k, 1))
    e, hp = add_head(cid, root, M); bpy.context.view_layer.update()
    return dict(root=root, head=e, head_centre=e.matrix_world @ Vector(HC), top=(e.matrix_world @ Vector(HC + V(0, 0, .135))).z, N=N)

def light(name, loc, target, energy, size, colour=(1, 1, 1)):
    L = bpy.data.lights.new(name, 'AREA'); L.energy = energy; L.size = size; L.color = colour
    o = bpy.data.objects.new(name, L); bpy.context.scene.collection.objects.link(o); o.location = loc
    o.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); return o
def camera(loc, target, lens):
    c = bpy.data.cameras.new('cam'); c.lens = lens; c.sensor_width = 36; o = bpy.data.objects.new('cam', c); bpy.context.scene.collection.objects.link(o)
    o.location = loc; o.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); bpy.context.scene.camera = o; return o
def setup(S, w, h, samples, transparent=True):
    S.render.engine = 'CYCLES'; S.cycles.device = 'CPU'; S.cycles.samples = samples; S.cycles.use_denoising = True; S.render.threads_mode = 'FIXED'; S.render.threads = 2
    S.render.resolution_x, S.render.resolution_y, S.render.resolution_percentage = w, h, 100; S.render.film_transparent = transparent
    S.render.image_settings.file_format = 'PNG'; S.render.image_settings.color_mode = 'RGBA'; S.view_settings.view_transform = 'Standard'
    try: S.view_settings.look = 'Medium High Contrast'
    except Exception: pass
    S.cycles.max_bounces = 4; S.cycles.use_adaptive_sampling = True
    wd = bpy.data.worlds.new('w'); wd.use_nodes = True; S.world = wd
    bg = next(n for n in wd.node_tree.nodes if n.type == 'BACKGROUND'); bg.inputs['Color'].default_value = (.62, .66, .78, 1); bg.inputs['Strength'].default_value = .22
def studio(focus, az=-30.):
    """soft key on the camera side, cool fill, two warm rim lights behind."""
    f = Vector(focus); a = math.radians(az); d = lambda ang, r, z: f + Vector((math.cos(a + math.radians(ang)) * r, math.sin(a + math.radians(ang)) * r, z))
    light('key', d(-32, 2.4, 1.1), f, 128, 2.0, (1, .96, .90)); light('fill', d(55, 2.6, .1), f, 40, 2.6, (.80, .88, 1))
    light('rim1', d(145, 2.4, .9), f, 300, 1.0, (1, .80, .58)); light('rim2', d(-140, 2.4, 1.0), f, 200, 1.0, (.70, .85, 1))
def save(S, name, final):
    from PIL import Image
    p = os.path.join(TMP, name + '.png'); S.render.filepath = p; bpy.ops.render.render(write_still=True)
    if final:
        dst = os.path.join(ROOT, 'art', name + '.webp'); Image.open(p).save(dst + '.tmp', 'WEBP', quality=90, method=6); os.replace(dst + '.tmp', dst); print('WROTE', dst, os.path.getsize(dst) // 1024, 'KB')

def render(cid, draft=False, face=False):
    S = new_scene(); k = .5 if draft else 1; setup(S, int(600 * k), int(720 * k), 20 if draft else 64)
    c = character(cid, body=not face); hc = c['head_centre']; az = math.radians(-30); hs = CREW[cid]['head']
    studio(hc)
    tgt = hc + Vector((0, 0, -.040 * hs)); dist = 1.50 * hs
    camera(tgt + Vector((math.cos(az) * dist, math.sin(az) * dist, .05)), tgt, 105); save(S, 'crew_' + cid, not draft and not face)
    if face: return
    S.cycles.samples = 20 if draft else 48; S.render.resolution_y = int(900 * k)                                   # the same camera for all four, so the age sizes show
    tgt = Vector((0, -.05, .80)); dist = 5.9; az = math.radians(-26)
    for o in [o for o in bpy.data.objects if o.type == 'LIGHT']: bpy.data.objects.remove(o)
    studio(Vector((0, 0, .9 * CREW[cid]['scale'])), -26)
    camera(tgt + Vector((math.cos(az) * dist, math.sin(az) * dist, .25)), tgt, 118); save(S, f'crew_{cid}_full', not draft)

HAZE = (.86, .40, .17, 1)
def lineup(draft=False):
    import vehicles
    S = new_scene(); k = .5 if draft else 1; setup(S, int(1600 * k), int(900 * k), 24 if draft else 72, transparent=False)
    ys = [-1.17, -.42, .36, 1.14]; kinds = ['mx', 'bmx', 'mx', 'mx']
    for cid, y, kind in zip(CREW, ys, kinds):
        ch = CREW[cid]; kit = ch['kit']; character(cid, at=(0, y, 0), head_yaw=-8 if y < 0 else 8, yaw=(-10 if y < 0 else 10) * abs(y))
        v = vehicles.make_vehicle(kind, dict(main=kit['main'], accent=kit['accent'], dark=kit['dark'], rim=kit['rim'], plate_number=kit['number']), dirt=.25)
        v['root'].location = (-1.25 if kind == 'mx' else -1.0, y + .05, 0); v['root'].scale = (ch['scale'],) * 3; v['root'].rotation_euler = (math.radians(-9 if kind != 'scooter' else 0), 0, math.radians(-62))
        v['front'].rotation_euler.z = .35
    # red dirt floor
    bpy.ops.mesh.primitive_plane_add(size=80); g = bpy.context.object; m = bpy.data.materials.new('dirt'); m.use_nodes = True; nt = m.node_tree; b = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    tc = nt.nodes.new('ShaderNodeTexCoord'); mp = nt.nodes.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (.45, .45, .45); nt.links.new(tc.outputs['Object'], mp.inputs['Vector'])
    T = '/home/user/bike/tex/red_laterite_soil_stones_'
    t = nt.nodes.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(T + 'diff_1k.jpg'); nt.links.new(mp.outputs[0], t.inputs['Vector'])
    hs = nt.nodes.new('ShaderNodeHueSaturation'); hs.inputs['Saturation'].default_value = 1.25; hs.inputs['Value'].default_value = 1.15; nt.links.new(t.outputs['Color'], hs.inputs['Color']); nt.links.new(hs.outputs[0], b.inputs['Base Color'])
    tn = nt.nodes.new('ShaderNodeTexImage'); tn.image = bpy.data.images.load(T + 'nor_gl_1k.jpg'); tn.image.colorspace_settings.name = 'Non-Color'; nt.links.new(mp.outputs[0], tn.inputs['Vector'])
    nm = nt.nodes.new('ShaderNodeNormalMap'); nm.inputs['Strength'].default_value = 1.6; nt.links.new(tn.outputs['Color'], nm.inputs['Color']); nt.links.new(nm.outputs[0], b.inputs['Normal']); b.inputs['Roughness'].default_value = .9
    ln = nt.nodes.new('ShaderNodeVectorMath'); ln.operation = 'LENGTH'; nt.links.new(tc.outputs['Object'], ln.inputs[0]); mr = nt.nodes.new('ShaderNodeMapRange'); mr.inputs['From Min'].default_value = 3.5; mr.inputs['From Max'].default_value = 13
    nt.links.new(ln.outputs['Value'], mr.inputs['Value']); em = nt.nodes.new('ShaderNodeEmission'); em.inputs['Color'].default_value = HAZE; mx = nt.nodes.new('ShaderNodeMixShader'); out = next(n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL')
    nt.links.new(mr.outputs[0], mx.inputs[0]); nt.links.new(b.outputs[0], mx.inputs[1]); nt.links.new(em.outputs[0], mx.inputs[2]); nt.links.new(mx.outputs[0], out.inputs['Surface'])       # far floor fades into the dusk haze
    g.data.materials.append(m)
    wd = S.world; nt = wd.node_tree; bg = next(n for n in nt.nodes if n.type == 'BACKGROUND'); bg.inputs['Strength'].default_value = .8     # dusk sky gradient
    tc = nt.nodes.new('ShaderNodeTexCoord'); sx = nt.nodes.new('ShaderNodeSeparateXYZ'); nt.links.new(tc.outputs['Generated'], sx.inputs[0]); cr = nt.nodes.new('ShaderNodeValToRGB')
    mr = nt.nodes.new('ShaderNodeMapRange'); mr.inputs['From Min'].default_value = .50; mr.inputs['From Max'].default_value = .78; nt.links.new(sx.outputs['Z'], mr.inputs['Value']); nt.links.new(mr.outputs[0], cr.inputs['Fac'])
    cr.color_ramp.elements[0].color = HAZE; cr.color_ramp.elements[1].color = (.20, .30, .62, 1); nt.links.new(cr.outputs['Color'], bg.inputs['Color'])
    f = Vector((0, 0, .85)); light('key', (3.2, -2.6, 2.6), f, 330, 3.0, (1, .93, .82)); light('fill', (3.0, 3.0, 1.0), f, 110, 3.5, (.8, .88, 1))
    light('rim1', (-3.2, 2.2, 2.4), f, 500, 1.6, (1, .70, .42)); light('rim2', (-3.0, -2.6, 2.2), f, 300, 1.6, (1, .78, .55))
    sun = bpy.data.lights.new('sun', 'SUN'); sun.energy = 2.6; sun.color = (1, .72, .46); sun.angle = .06; so = bpy.data.objects.new('sun', sun); S.collection.objects.link(so); so.rotation_euler = (math.radians(68), 0, math.radians(118))
    tgt = Vector((-.25, 0, .78)); camera(tgt + Vector((6.6, .5, .75)), tgt, 62); save(S, 'crew_lineup', not draft)

def glb():
    sys.argv = ['export.py']
    out = {}
    for cid in CREW:
        S = new_scene(); e, hp = add_head(cid, None, Matrix.Identity(4), glb=True); bpy.context.view_layer.update(); parts = build_head(cid, True); tot = 0
        for n, target in (('skin', 1150), ('hair', 1150)):
            ob = hp[n]; me0 = ob.data; me0.calc_loop_triangles(); md = ob.modifiers.new('d', 'DECIMATE'); md.ratio = min(1, target / len(me0.loop_triangles))
            me = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get())); ob.modifiers.clear(); ob.data = me
            set_col(me, parts[n][2](np.array([v.co for v in me.vertices]))); me.polygons.foreach_set('use_smooth', np.ones(len(me.polygons), bool))
        objs = list(hp.values())
        for o in objs: o.parent = None
        m1 = hp['skin'].data.materials[0]; m1.name = 'crew_head'; m2 = hp['eye'].data.materials[0]; m2.name = 'crew_eye'
        for n in ('hair', 'face'): hp[n].data.materials.clear(); hp[n].data.materials.append(m1)
        with bpy.context.temp_override(active_object=objs[0], selected_editable_objects=objs, selected_objects=objs): bpy.ops.object.join()
        o = objs[0]; o.name = o.data.name = 'crew_head'; bpy.data.objects.remove(e); o.data.calc_loop_triangles(); tot = len(o.data.loop_triangles)
        for m in list(bpy.data.materials):
            if m.users == 0: bpy.data.materials.remove(m)
        p = os.path.join(TMP, f'crew_head_{cid}.glb')
        bpy.ops.export_scene.gltf(filepath=p, export_format='GLB', export_yup=True, export_apply=False, export_animations=False, export_extras=False, export_vertex_color='ACTIVE',
                                  export_active_vertex_color_when_no_material=True, export_cameras=False, export_lights=False)
        dst = os.path.join(ROOT, 'models', f'crew_head_{cid}.glb'); os.replace(p, dst) if os.path.dirname(p) == os.path.dirname(dst) else (open(dst + '.tmp', 'wb').write(open(p, 'rb').read()), os.replace(dst + '.tmp', dst))
        ch = CREW[cid]; out[cid] = dict(display_name=f'Rider {cid[1:]}', scale=ch['scale'], build=list(ch['build']), head_scale=round(ch['head'] / ch['scale'], 4), head_file=f'crew_head_{cid}.glb', triangles=tot,
                                        bytes=os.path.getsize(dst), kit={k: ch['kit'][k] for k in ('main', 'accent', 'dark', 'helmet', 'rim')}, number=ch['kit']['number'],
                                        hair=ch['hair']['colour'], skin=ch['skin'], portrait=f'art/crew_{cid}.webp', full=f'art/crew_{cid}_full.webp')
        print('WROTE', dst, tot, 'tris', os.path.getsize(dst) // 1024, 'KB')
    mp = os.path.join(ROOT, 'models', 'manifest.json'); man = json.load(open(mp))
    man['crew'] = dict(note="Round 6. Helmet-off heads for the select screen and podium; ids only, names never ship (see BRIEF). Head GLB: glTF Y up, X forward, origin at the NECK BASE "
                            "(= the kit rider's helmet centre minus 0.172 m along the head's up axis; in the stand poses the neck joint is at about x 0.005, y 1.175 before scaling). "
                            "Materials crew_head and crew_eye, both white x COLOR_0 (keep vertexColors on). To mount: hide the helmet, add the head at the neck base with scale = head_scale, "
                            "then scale the whole rider + vehicle by `scale` (build = extra depth/width multipliers used in the renders, optional). "
                            "Renders use the helmet-off pose `crew1` (tools/export/crew_pose.py); restyle in tools/export/crew.py CREW and re-run render + glb.",
                       lineup='art/crew_lineup.webp', neck_to_helmet_centre=.172, characters=out)
    json.dump(man, open(mp + '.tmp', 'w'), indent=1); os.replace(mp + '.tmp', mp); print('manifest crew section written')

if __name__ == '__main__':
    a = sys.argv[1:]; draft = 'draft' in a
    if a[0] == 'render':
        for cid in a[1].split(','): render(cid, draft, 'face' in a)
    elif a[0] == 'lineup': lineup(draft)
    elif a[0] == 'glb': glb()
