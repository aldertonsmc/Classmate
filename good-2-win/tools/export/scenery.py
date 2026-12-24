"""Good 2 Win scenery: procedural outback props written straight to GLB (numpy + Pillow only, no Blender).
    python3 scenery.py [name ...]      (no names = everything)   -> ../../models/env_*.glb
Axes as the rest of the game: X forward (along the track), Y up, Z towards the camera. Origin on the ground. Metres.
Every prop is ONE material where possible: white base colour x linear vertex colours (COLOR_0), with soft ambient occlusion baked in.
Gums and spinifex use one alpha-tested, double-sided material whose small atlas holds the leaf/blade cards plus an opaque white
patch that the trunk / solid parts map to, so a whole tree is a single draw call.
"""
import os, sys, io, json, struct, math
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.environ.get('RDR_OUT') or os.path.normpath(os.path.join(HERE, '..', '..', 'models'))

# ------------------------------------------------------------------ maths
def nrm(v): v = np.asarray(v, float); return v / (np.linalg.norm(v, axis=-1, keepdims=True) + 1e-12)
def lin(h):
    if isinstance(h, str): h = [int(h.lstrip('#')[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    c = np.asarray(h, float); return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)
def mix(a, b, t): t = np.asarray(t, float)[..., None]; return np.asarray(a) * (1 - t) + np.asarray(b) * t
def sstep(a, b, x): t = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def noise3(P, seed=0, freq=1.):
    P = np.asarray(P, float) * freq + seed * 17.31; i = np.floor(P).astype(np.int64); f = P - i; f = f * f * (3 - 2 * f)
    def h(x, y, z):
        n = (x * 374761393 + y * 668265263 + z * 2147483647 + seed * 144665) & 0xffffffff; n = ((n ^ (n >> 13)) * 1274126177) & 0xffffffff
        return ((n ^ (n >> 16)) & 0xffff) / 32767.5 - 1
    x, y, z = i[..., 0], i[..., 1], i[..., 2]; u, v, w = f[..., 0], f[..., 1], f[..., 2]; l = lambda a, b, t: a + (b - a) * t
    return l(l(l(h(x, y, z), h(x + 1, y, z), u), l(h(x, y + 1, z), h(x + 1, y + 1, z), u), v), l(l(h(x, y, z + 1), h(x + 1, y, z + 1), u), l(h(x, y + 1, z + 1), h(x + 1, y + 1, z + 1), u), v), w)
def fbm(P, seed=0, freq=1., oct=3): return sum(noise3(P, seed + o, freq * 2 ** o) / 2 ** o for o in range(oct)) / 1.6
def rotm(axis, a):
    axis = nrm(axis); x, y, z = axis; c, s = math.cos(a), math.sin(a); C = 1 - c
    return np.array([[c + x * x * C, x * y * C - z * s, x * z * C + y * s], [y * x * C + z * s, c + y * y * C, y * z * C - x * s], [z * x * C - y * s, z * y * C + x * s, c + z * z * C]])
def quat(axis, a): axis = nrm(axis); s = math.sin(a / 2); return [float(axis[0] * s), float(axis[1] * s), float(axis[2] * s), math.cos(a / 2)]

# ------------------------------------------------------------------ mesh
class Mesh:
    def __init__(s): s.P, s.N, s.C, s.U, s.I, s.n = [], [], [], [], [], 0
    def add(s, P, F, C, N=None, U=None, smooth=True, uvpatch=(.5, .5)):
        P = np.asarray(P, float); F = np.asarray(F, np.int64)
        C = np.broadcast_to(np.asarray(C, float), P.shape).copy()
        if U is None: U = np.broadcast_to(np.asarray(uvpatch, float), (len(P), 2))
        if not smooth:
            P = P[F].reshape(-1, 3); C = C[F].reshape(-1, 3); U = np.asarray(U)[F].reshape(-1, 2); F = np.arange(len(P)).reshape(-1, 3); N = None
        if N is None:
            fn = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]); N = np.zeros_like(P)
            for k in range(3): np.add.at(N, F[:, k], fn)
            N = nrm(N)
        s.P.append(P); s.N.append(np.asarray(N, float)); s.C.append(C); s.U.append(np.asarray(U, float)); s.I.append(F + s.n); s.n += len(P); return s
    def xform(s, R=None, t=(0, 0, 0)):
        R = np.eye(3) if R is None else R
        s.P = [p @ R.T + np.asarray(t) for p in s.P]; s.N = [n @ R.T for n in s.N]; return s
    def merge(s, o):
        for p, n, c, u, i in zip(o.P, o.N, o.C, o.U, o.I): s.P.append(p); s.N.append(n); s.C.append(c); s.U.append(u); s.I.append(i - (i.min() if len(i) else 0) + s.n + 0 * 0) if False else s.I.append(i + s.n);
        s.n += o.n; return s
    def arrays(s): return np.concatenate(s.P), nrm(np.concatenate(s.N)), np.clip(np.concatenate(s.C), 0, 1), np.concatenate(s.U), np.concatenate(s.I).reshape(-1, 3)
    def tris(s): return sum(len(i) for i in s.I)
    def ground_ao(s, h=.5, k=.45):
        """darken towards the ground (contact shadow / bounce occlusion)"""
        s.C = [c * (1 - k * (1 - sstep(0, h, p[:, 1])))[:, None] for p, c in zip(s.P, s.C)]; return s

def tube(path, radii, sides=8, colour=None, cap=True, twist=0., squash=None, ustart=0.):
    """swept tube. colour: fn(P, t (n,1) 0..1 along, ang) -> rgb or a constant. Returns P, F, C"""
    path = np.asarray(path, float); n = len(path); radii = np.broadcast_to(np.asarray(radii, float), (n,))
    T = nrm(np.gradient(path, axis=0)); up = np.array([0, 0, 1.]) if abs(T[0][2]) < .9 else np.array([1., 0, 0])
    a = nrm(np.cross(T[0], up)); A = [a]
    for i in range(1, n):
        a = nrm(a - T[i] * np.dot(a, T[i])); A.append(a)
    A = np.array(A); B = np.cross(T, A); ang = np.linspace(0, 2 * np.pi, sides, endpoint=False)
    tw = np.linspace(0, twist, n)[:, None] + ang[None, :]
    P = path[:, None, :] + radii[:, None, None] * (np.cos(tw)[..., None] * A[:, None, :] + np.sin(tw)[..., None] * B[:, None, :])
    t = np.repeat(np.linspace(0, 1, n)[:, None], sides, 1)
    F = []
    for i in range(n - 1):
        for j in range(sides):
            a0 = i * sides + j; a1 = i * sides + (j + 1) % sides; b0 = a0 + sides; b1 = a1 + sides; F += [(a0, a1, b0), (a1, b1, b0)]
    P = P.reshape(-1, 3)
    if cap:
        P = np.vstack([P, path[0], path[-1]]); c0 = n * sides; c1 = c0 + 1
        for j in range(sides): F += [(c0, (j + 1) % sides, j), (c1, (n - 1) * sides + j, (n - 1) * sides + (j + 1) % sides)]
        t = np.concatenate([t.ravel(), [0, 1]])
    else: t = t.ravel()
    C = colour(P, t) if callable(colour) else np.broadcast_to(np.asarray(colour, float), P.shape)
    return P, np.array(F), C
def box(c, h, R=None):
    c = np.asarray(c, float); h = np.asarray(h, float); s = np.array([[x, y, z] for x in (-1, 1) for y in (-1, 1) for z in (-1, 1)], float) * h
    if R is not None: s = s @ R.T
    F = [(0, 1, 3), (0, 3, 2), (4, 6, 7), (4, 7, 5), (0, 4, 5), (0, 5, 1), (2, 3, 7), (2, 7, 6), (0, 2, 6), (0, 6, 4), (1, 5, 7), (1, 7, 3)]
    return s + c, np.array(F)
def bar(a, b, w, d=None, up=(0, 1, 0)):
    """box beam from a to b, cross-section w x d"""
    a = np.asarray(a, float); b = np.asarray(b, float); t = nrm(b - a); u = np.asarray(up, float)
    if abs(np.dot(t, u)) > .95: u = np.array([1., 0, 0])
    s = nrm(np.cross(t, u)); u = np.cross(s, t); R = np.stack([t, u, s], 1)
    return box((a + b) / 2, (np.linalg.norm(b - a) / 2, (d or w) / 2, w / 2), R)
def lathe(profile, sides=16, axis_y=True):
    """profile: [(r, y)] bottom to top. Returns P, F (open ends; r=0 rows collapse fine)"""
    pr = np.asarray(profile, float); n = len(pr); ang = np.linspace(0, 2 * np.pi, sides, endpoint=False)
    P = np.stack([pr[:, None, 0] * np.cos(ang)[None], np.repeat(pr[:, 1:2], sides, 1), pr[:, None, 0] * np.sin(ang)[None]], -1).reshape(-1, 3); F = []
    for i in range(n - 1):
        for j in range(sides):
            a0 = i * sides + j; a1 = i * sides + (j + 1) % sides; F += [(a0, a0 + sides, a1), (a1, a0 + sides, a1 + sides)]
    return P, np.array(F)
def icosphere(sub=2):
    t = (1 + 5 ** .5) / 2; V = [(-1, t, 0), (1, t, 0), (-1, -t, 0), (1, -t, 0), (0, -1, t), (0, 1, t), (0, -1, -t), (0, 1, -t), (t, 0, -1), (t, 0, 1), (-t, 0, -1), (-t, 0, 1)]
    F = [(0, 11, 5), (0, 5, 1), (0, 1, 7), (0, 7, 10), (0, 10, 11), (1, 5, 9), (5, 11, 4), (11, 10, 2), (10, 7, 6), (7, 1, 8), (3, 9, 4), (3, 4, 2), (3, 2, 6), (3, 6, 8), (3, 8, 9), (4, 9, 5), (2, 4, 11), (6, 2, 10), (8, 6, 7), (9, 8, 1)]
    V = [tuple(nrm(v)) for v in V]
    for _ in range(sub):
        cache = {}; F2 = []
        def mid(a, b):
            k = (min(a, b), max(a, b))
            if k not in cache: V.append(tuple(nrm((np.array(V[a]) + np.array(V[b])) / 2))); cache[k] = len(V) - 1
            return cache[k]
        for a, b, c in F: ab, bc, ca = mid(a, b), mid(b, c), mid(c, a); F2 += [(a, ab, ca), (b, bc, ab), (c, ca, bc), (ab, bc, ca)]
        F = F2
    return np.array(V), np.array(F)

# ------------------------------------------------------------------ GLB writer
def png_bytes(im): b = io.BytesIO(); im.save(b, 'PNG', optimize=True); return b.getvalue()
def write_glb(path, nodes, materials, images=(), extras=None):
    """nodes: [dict(name, mesh=Mesh|None, material=index, translation, rotation, parent=index|None)]"""
    bin_ = bytearray(); views = []; acc = []; meshes = []; jn = []; total = 0
    def view(b, target=None):
        while len(bin_) % 4: bin_.append(0)
        views.append(dict(buffer=0, byteOffset=len(bin_), byteLength=len(b), **({'target': target} if target else {}))); bin_.extend(b); return len(views) - 1
    def accessor(a, ctype, typ, target=None, norm=False, mm=False):
        d = dict(bufferView=view(a.tobytes(), target), componentType=ctype, count=len(a), type=typ)
        if norm: d['normalized'] = True
        if mm: d['min'] = a.min(0).tolist(); d['max'] = a.max(0).tolist()
        acc.append(d); return len(acc) - 1
    for nd in nodes:
        j = dict(name=nd['name'])
        if nd.get('translation') is not None: j['translation'] = [float(x) for x in nd['translation']]
        if nd.get('rotation') is not None: j['rotation'] = [float(x) for x in nd['rotation']]
        m = nd.get('mesh')
        if m is not None and m.tris():
            P, N, C, U, I = m.arrays(); total += len(I); mat = materials[nd.get('material', 0)]
            at = dict(POSITION=accessor(P.astype('<f4'), 5126, 'VEC3', 34962, mm=True), NORMAL=accessor(N.astype('<f4'), 5126, 'VEC3', 34962),
                      COLOR_0=accessor(np.round(np.c_[C, np.ones(len(C))] * 65535).astype('<u2'), 5123, 'VEC4', 34962, norm=True))
            if 'pbrMetallicRoughness' in mat and 'baseColorTexture' in mat['pbrMetallicRoughness'] or nd.get('uv'): at['TEXCOORD_0'] = accessor(U.astype('<f4'), 5126, 'VEC2', 34962)
            idx = accessor(I.astype('<u2' if len(P) < 65536 else '<u4').ravel(), 5123 if len(P) < 65536 else 5125, 'SCALAR', 34963)
            meshes.append(dict(name=nd['name'], primitives=[dict(attributes=at, indices=idx, material=nd.get('material', 0))])); j['mesh'] = len(meshes) - 1
        jn.append(j)
    roots = []
    for i, nd in enumerate(nodes):
        if nd.get('parent') is None: roots.append(i)
        else: jn[nd['parent']].setdefault('children', []).append(i)
    g = dict(asset=dict(version='2.0', generator='good2win scenery.py', extras=dict(triangles=total, **(extras or {}))), scene=0, scenes=[dict(nodes=roots)], nodes=jn, meshes=meshes,
             materials=materials, accessors=acc)
    if images:
        g['images'] = [dict(bufferView=view(b), mimeType='image/png') for b in images]; g['textures'] = [dict(source=i, sampler=0) for i in range(len(images))]
        g['samplers'] = [dict(magFilter=9729, minFilter=9987, wrapS=33071, wrapT=33071)]
    g['bufferViews'] = views
    while len(bin_) % 4: bin_.append(0)
    g['buffers'] = [dict(byteLength=len(bin_))]
    js = json.dumps(g, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4)
    tmp = path + '.tmp'
    with open(tmp, 'wb') as f: f.write(struct.pack('<III', 0x46546C67, 2, 28 + len(js) + len(bin_)) + struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(bin_), 0x004E4942) + bytes(bin_))
    os.replace(tmp, path); print('WROTE', os.path.basename(path), os.path.getsize(path) // 1024, 'KB', total, 'tris', [n['name'] for n in nodes])
def vc_mat(name='vc', rough=.9, metal=0., double=False, tex=None, cutoff=.4):
    m = dict(name=name, pbrMetallicRoughness=dict(baseColorFactor=[1, 1, 1, 1], roughnessFactor=rough, metallicFactor=metal))
    if double: m['doubleSided'] = True
    if tex is not None: m['pbrMetallicRoughness']['baseColorTexture'] = dict(index=tex); m['alphaMode'] = 'MASK'; m['alphaCutoff'] = cutoff
    return m

# ------------------------------------------------------------------ textures
def leaf_atlas(seed=3, size=512):
    """2 x 2 drooping eucalyptus sprays (cells 256 x 240) + an opaque white strip along the bottom (v > 0.95) for solid parts."""
    S = 3; W = size * S; rng = np.random.default_rng(seed); im = Image.new('RGBA', (W, W), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    cw, chh = W // 2, int(W * 240 / 512)
    pal = [(96, 118, 62), (118, 138, 72), (138, 152, 84), (82, 104, 58), (156, 164, 96), (108, 126, 78)]
    def leaf(x, y, ang, L, w, col):
        ca, sa = math.cos(ang), math.sin(ang); bend = rng.uniform(-.25, .25) * L; pts = []; N = 7
        for side in (1, -1):
            for i in (range(N + 1) if side == 1 else range(N, -1, -1)):
                t = i / N; ww = w * math.sin(math.pi * t ** .8) * side; cx = t * L; cy = bend * math.sin(math.pi * t) * .5
                pts.append((x + ca * cx - sa * (cy + ww), y + sa * cx + ca * (cy + ww)))
        d.polygon(pts, fill=col + (255,))
        hi = tuple(min(255, int(c * 1.22 + 8)) for c in col) + (255,)
        d.line([(x + ca * t * L - sa * bend * math.sin(math.pi * t) * .5, y + sa * t * L + ca * bend * math.sin(math.pi * t) * .5) for t in np.linspace(.05, .95, 6)], fill=hi, width=max(1, S))
    for cy_ in range(2):
        for cx_ in range(2):
            ox, oy = cx_ * cw, cy_ * chh; m = 10 * S
            # twigs fan out from the top centre and droop
            for tw in range(rng.integers(5, 8)):
                x, y = ox + cw / 2 + rng.uniform(-.12, .12) * cw, oy + m; ang = math.pi / 2 + rng.uniform(-1.05, 1.05); pts = [(x, y)]; steps = rng.integers(7, 11)
                for s_ in range(steps):
                    ang += (math.pi / 2 - ang) * .16 + rng.uniform(-.18, .18); st = chh * .095
                    x += math.cos(ang) * st; y += math.sin(ang) * st
                    if not (ox + m < x < ox + cw - m and y < oy + chh - m * 5): break
                    pts.append((x, y))
                    for _ in range(rng.integers(3, 6)):
                        la = math.pi / 2 + rng.normal(0, .42); L = rng.uniform(.14, .25) * chh; L = min(L, (oy + chh - m - y) / max(.3, math.sin(la)))
                        if L > .05 * chh: leaf(x + rng.uniform(-4, 4) * S, y, la, L, rng.uniform(.012, .02) * chh, pal[rng.integers(len(pal))])
                d.line(pts, fill=(150, 132, 108, 255), width=max(2, int(1.6 * S)))
    d.rectangle([0, int(W * .94), W, W], fill=(255, 255, 255, 255))
    im = im.resize((size, size), Image.LANCZOS); a = np.array(im).astype(np.float32)
    # colour bleed under the transparent texels so mip-maps do not go dark at the edges
    al = a[..., 3:4] / 255; rgb = a[..., :3] * al; bl = np.array(Image.fromarray((rgb).clip(0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(6))).astype(np.float32)
    ba = np.array(Image.fromarray((al[..., 0] * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(6))).astype(np.float32)[..., None] / 255
    fill = np.where(ba > .02, bl / np.maximum(ba, .02), np.array([112, 130, 72], np.float32)); out = np.where(al > .6, a[..., :3], fill * (1 - al) + a[..., :3] * al)
    return Image.fromarray(np.dstack([out.clip(0, 255), a[..., 3]]).astype(np.uint8), 'RGBA')
LEAF_CELLS = [(cx * .5 + .01, cy * (240 / 512) + .004, cx * .5 + .49, (cy + 1) * (240 / 512) - .004) for cy in range(2) for cx in range(2)]; SOLID_UV = (.5, .975)

def grass_atlas(seed=5, size=256):
    """one fan of fine blades, near-white (tinted by vertex colour), + opaque strip at the bottom."""
    S = 3; W = size * S; rng = np.random.default_rng(seed); im = Image.new('RGBA', (W, W), (0, 0, 0, 0)); d = ImageDraw.Draw(im); H = int(W * .93)
    for i in range(150):
        x0 = W / 2 + rng.normal(0, .17) * W; a = rng.normal(0, .26) + (x0 - W / 2) / W * 1.5; L = rng.uniform(.5, .98) * H; w = rng.uniform(1.6, 3.2) * S; g = int(rng.uniform(185, 255))
        cur = rng.normal(0, .25); pts = []
        for t in np.linspace(0, 1, 7): aa = a + cur * t; pts.append((x0 + math.sin(aa) * L * t, H - math.cos(aa) * L * t))
        for (p, q, t) in zip(pts[:-1], pts[1:], np.linspace(0, 1, 6)): d.line([p, q], fill=(g, g, int(g * .96), 255), width=max(1, int(w * (1 - t * .8))))
    d.rectangle([0, H, W, W], fill=(255, 255, 255, 255))
    im = im.resize((size, size), Image.LANCZOS); a = np.array(im); a[..., :3] = np.where(a[..., 3:4] > 150, a[..., :3], 225); return Image.fromarray(a, 'RGBA')
GRASS_UV = (.02, .01, .98, .925); GRASS_SOLID = (.5, .97)

def two_sided(P, F, eps=.012):
    """A card as two coincident shells pushed `eps` apart along the geometric normal: whichever copy faces the viewer is always the nearer one, so the
    card is lit by its authored (bent) normal from both sides whether the game draws it FrontSide or DoubleSide (a DoubleSide back face flips the normal: black)."""
    P = np.asarray(P, float); Fa = np.asarray(F); fn = np.cross(P[Fa[:, 1]] - P[Fa[:, 0]], P[Fa[:, 2]] - P[Fa[:, 0]]); vn = np.zeros_like(P)
    for k in range(3): np.add.at(vn, Fa[:, k], fn)
    vn = nrm(vn); n = len(P); return np.vstack([P + vn * eps, P - vn * eps]), list(F) + [tuple(i + n for i in f[::-1]) for f in F]
# ------------------------------------------------------------------ gum trees
def gum(seed, height=8., lean=.1, spread=1., crown=1.):
    rng = np.random.default_rng(seed); M = Mesh(); tips = []
    bark_a, bark_b, bark_c, bark_d = lin('#efe6d6'), lin('#d9c7b0'), lin('#b79a86'), lin('#8c6f5e')
    def bark(P, t, depth=0):
        n = fbm(P * np.array([1, .35, 1]), seed, 2.2, 3); n2 = noise3(P * np.array([1, .25, 1]), seed + 9, 5.)
        c = mix(bark_a, bark_b, sstep(-.25, .35, n)); c = mix(c, bark_c, sstep(.25, .6, n2) * .7)
        c = mix(c, bark_d, (1 - sstep(0, .9, P[:, 1])) * .75 * (depth == 0))                  # dark, rough butt of the trunk
        return c * (1 - .35 * (1 - sstep(0, .5, P[:, 1])))[:, None]
    def branch(p, d, L, r, depth):
        nseg = [9, 6, 5, 3][min(depth, 3)]; sides = [10, 7, 5, 4][min(depth, 3)]; pts = [p]; dd = nrm(d); wob = rng.normal(0, 1, 3); ph = rng.uniform(0, 6.28)
        for i in range(nseg):
            t = (i + 1) / nseg
            dd = nrm(dd + .22 * np.array([math.sin(ph + t * 4.2), 0, math.cos(ph + t * 3.1)]) * (1.2 if depth == 0 else 1) + rng.normal(0, .06, 3) + np.array([0, .10 if depth < 2 else -.02, 0]))
            pts.append(pts[-1] + dd * L / nseg)
        pts = np.array(pts); rad = r * (1 - .42 * np.linspace(0, 1, len(pts)) ** 1.2)
        if depth == 0: rad[0] *= 1.35; rad[1] *= 1.08
        last = depth >= 3 or r < .035
        if last: rad = r * np.linspace(1, .25, len(pts))
        P, F, C = tube(pts, rad, sides, lambda P, t: bark(P, t, depth), cap=last, twist=rng.uniform(-1, 1)); M.add(P, F, C, uvpatch=SOLID_UV)
        if last: tips.append((pts[-1], dd)); tips.append((pts[len(pts) // 2], dd)); return
        k = 2 if rng.random() < .65 else 3; base = rng.uniform(0, 6.28)
        for j in range(k):
            a = base + j * 6.283 / k + rng.normal(0, .3); tilt = rng.uniform(.38, .8) * spread * (1.15 if depth == 0 else 1)
            side = nrm(np.cross(dd, [math.cos(a), .0, math.sin(a)])); nd = rotm(side, tilt) @ dd; nd[1] = abs(nd[1]) * .8 + .15
            branch(pts[-1] - dd * .02, nrm(nd), L * rng.uniform(.55, .74), rad[-1] * (.82 if j == 0 else rng.uniform(.6, .75)), depth + 1)
        if depth <= 1 and rng.random() < .7:
            i = rng.integers(nseg // 2, nseg); a = rng.uniform(0, 6.28); side = nrm(np.cross(dd, [math.cos(a), 0, math.sin(a)])); nd = rotm(side, rng.uniform(.8, 1.15)) @ dd; nd[1] = abs(nd[1]) + .1
            branch(pts[i], nrm(nd), L * rng.uniform(.4, .55), rad[i] * .5, depth + 2)
    branch(np.zeros(3), nrm([lean, 1, rng.normal(0, .06)]), height * .42, height * .028 + .05, 0)
    tp = np.array([t[0] for t in tips]); cen = tp.mean(0); top = tp[:, 1].max(); lo = tp[:, 1].min()
    # drooping leaf clusters: bent vertical cards hanging around each tip
    g_hi, g_mid, g_lo = lin('#fff6c0') * 1.25, lin('#dfe8b4'), lin('#a3b79c'); cs = min(1.1, height / 9.5) ** .7
    for (tip, dd) in tips:
        for c in range(int(rng.integers(4, 7) * crown)):
            o = tip + (rng.normal(0, .5, 3) * np.array([1, .5, 1]) + np.array([0, .3, 0])) * cs; yaw = rng.uniform(0, 6.28); w = rng.uniform(1.0, 1.55) * cs; h = rng.uniform(1.15, 1.7) * cs
            ax = np.array([math.cos(yaw), 0, math.sin(yaw)]); out = np.array([-ax[2], 0, ax[0]]); tilt = rng.uniform(-.35, .35)
            rows = [(0, 0.), (.5, .18 * tilt), (1., .55 * tilt)]; u0, v0, u1, v1 = LEAF_CELLS[rng.integers(4)]
            if rng.random() < .5: u0, u1 = u1, u0
            P = []; U = []
            for (t, off) in rows:
                for sgn, u in ((-.5, u0), (.5, u1)): P.append(o + ax * w * sgn - np.array([0, h * t, 0]) + out * off * h + out * .12 * (abs(sgn) * 0)); U.append((u, v0 + (v1 - v0) * t))
            P = np.array(P); F = [(0, 2, 1), (1, 2, 3), (2, 4, 3), (3, 4, 5)]
            nn = nrm(nrm(P - cen) * .8 + np.array([0, .75, 0]))
            hgt = sstep(lo - 1.2, top + .3, P[:, 1]); rad_ = sstep(.0, 3.2, np.linalg.norm((P - cen) * np.array([1, .6, 1]), axis=1))
            col = mix(g_lo, g_mid, hgt * .6 + rad_ * .4); col = mix(col, g_hi, sstep(.55, 1, hgt) * .65) * (.85 + .25 * rng.random()) * (.8 + .2 * np.maximum(hgt, rad_))[:, None]
            nn = nrm(nrm(P - cen) * .32 + np.array([0, 1., 0]))          # round 4: mostly up, so every side of the crown takes sky and low sun alike
            M.add(*two_sided(P, F), np.vstack([col, col]), N=np.vstack([nn, nn]), U=np.array(U + U))
    return M

def build_gums():
    atlas = png_bytes(leaf_atlas()); mats = [vc_mat('gum', .85, 0, double=False, tex=0, cutoff=.38)]
    for name, kw in (('env_gum_a', dict(seed=11, height=9.5, lean=.12)), ('env_gum_b', dict(seed=57, height=7.5, lean=-.14, spread=1.05)), ('env_gum_c', dict(seed=38, height=11.5, lean=.05, spread=.85, crown=1.15))):
        m = gum(**kw); P = m.arrays()[0]
        write_glb(os.path.join(OUT, name + '.glb'), [dict(name=name, mesh=m, material=0)], mats, [atlas], extras=dict(size=[round(float(x), 2) for x in (P.max(0) - P.min(0))], kind='gum'))

# ------------------------------------------------------------------ spinifex
def build_spinifex():
    rng = np.random.default_rng(4); M = Mesh(); straw, pale, base, green = lin('#e2c779'), lin('#f6e6a8'), lin('#6d5a34'), lin('#9c9a58')
    # dense core dome so you never see through the hummock
    P, F = lathe([(.50, 0), (.47, .12), (.36, .26), (.20, .36), (.0, .40)], 10); P = P * (1 + .12 * noise3(P, 2, 4.)[:, None]); P[:, 1] = np.maximum(P[:, 1], 0)
    M.add(P, F, mix(base * 1.5, straw * .85, sstep(0, .3, P[:, 1])), uvpatch=GRASS_SOLID)
    u0, v0, u1, v1 = GRASS_UV
    for ring, (n, rad, tilt, h) in enumerate(((5, .05, .12, .78), (8, .2, .42, .70), (11, .36, .78, .60), (12, .46, 1.12, .46))):
        for i in range(n):
            a = i / n * 6.283 + rng.uniform(-.25, .25) + ring; out = np.array([math.cos(a), 0, math.sin(a)]); tan = np.array([-out[2], 0, out[0]]); w = rng.uniform(.5, .68); hh = h * rng.uniform(.85, 1.15); tl = tilt + rng.normal(0, .08)
            o = out * rad; P = []; U = []
            for t, tt in ((0, 0), (.5, tl * .8), (1, tl * 1.25)):
                c = o + (np.array([0, 1, 0]) * math.cos(tt) + out * math.sin(tt)) * hh * t if t < 1 else P[2] * 0 + (o + (np.array([0, 1, 0]) * math.cos(tl * .8) + out * math.sin(tl * .8)) * hh * .5) + (np.array([0, 1, 0]) * math.cos(tt) + out * math.sin(tt)) * hh * .5
                ww = w * (.55 + .45 * t)
                for sgn, u in ((-.5, u0), (.5, u1)): P.append(c + tan * ww * sgn - np.array([0, .03, 0]) * (t == 0)); U.append((u if rng is None else u, v1 + (v0 - v1) * t))
            P = np.array(P); t = np.array([0, 0, .5, .5, 1, 1]); col = mix(mix(base * 1.3, green, .5), straw, sstep(0, .45, t)); col = mix(col, pale, sstep(.5, 1, t)) * rng.uniform(.88, 1.1)
            nn = nrm(out * .5 + np.array([0, 1., 0]) + 0 * P); F = [(0, 1, 2), (1, 3, 2), (2, 3, 4), (3, 5, 4)]; M.add(*two_sided(P, F, .004), np.vstack([col, col]), N=np.vstack([nn, nn]), U=np.array(U + U))
    # stiff single-triangle spikes break the silhouette
    for i in range(110):
        a = rng.uniform(0, 6.283); el = rng.uniform(.15, 1.25); out = np.array([math.cos(a), 0, math.sin(a)]); d = nrm(np.array([0, 1, 0]) * math.cos(el) + out * math.sin(el)); tan = np.array([-out[2], 0, out[0]])
        o = out * rng.uniform(.05, .4) + np.array([0, rng.uniform(.02, .2), 0]); L = rng.uniform(.4, .72); w = rng.uniform(.012, .022)
        M.add(*two_sided([o - tan * w, o + tan * w, o + d * L + np.array([0, -.06 * math.sin(el), 0])], [(0, 1, 2)], .002), np.tile(np.array([straw * .55, straw * .55, pale * 1.05]) * rng.uniform(.85, 1.1), (2, 1)), N=nrm(np.tile(out * .5 + np.array([0, 1., 0]), (6, 1))), uvpatch=GRASS_SOLID)
    P = M.arrays()[0]
    write_glb(os.path.join(OUT, 'env_spinifex.glb'), [dict(name='env_spinifex', mesh=M, material=0)], [vc_mat('spinifex', .95, 0, double=False, tex=0, cutoff=.45)], [png_bytes(grass_atlas())],
              extras=dict(size=[round(float(x), 2) for x in (P.max(0) - P.min(0))], kind='spinifex'))

# ------------------------------------------------------------------ rocks, termite mound
def rock(seed, size=(1.6, 1.1, 1.3), sub=3, planes=22, sink=.18, pos=(0, 0, 0), yaw=0.):
    rng = np.random.default_rng(seed); V, F = icosphere(sub); n = nrm(rng.normal(0, 1, (planes, 3))); d = rng.uniform(.62, 1., planes)
    n = np.vstack([n, [[0, 1, 0], [0, -1, 0]]]); d = np.concatenate([d, [rng.uniform(.6, .8), 1.]])
    k = V @ n.T; r = np.min(np.where(k > .05, d[None] / np.maximum(k, .05), 9.), 1); P = V * np.minimum(r, 1.25)[:, None]
    P = P + .035 * np.stack([noise3(P, seed + i, 3.) for i in range(3)], 1); P = P * np.asarray(size) / 2 @ rotm([0, 1, 0], yaw).T
    P[:, 1] += size[1] / 2 * (1 - 2 * sink); P[:, 1] = np.maximum(P[:, 1], -.05); P += np.asarray(pos, float)
    fn = nrm(np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]])); M = Mesh()
    red, ochre, dust, dark = lin('#a8482a'), lin('#c7693a'), lin('#e3a06c'), lin('#5c2a1c')
    Pf = P[F].reshape(-1, 3); up = np.repeat(fn[:, 1], 3); nz = fbm(Pf, seed, 1.6, 3)
    c = mix(red, ochre, sstep(-.3, .4, nz)); c = mix(c, dust, sstep(.35, .95, up) * .8); c = mix(c, dark, sstep(.1, -.7, up) * .55)
    strata = .5 + .5 * np.sin(Pf[:, 1] * 22 + nz * 3); c = c * (.9 + .1 * strata)[:, None]
    c = c * (.5 + .5 * sstep(-.02, .45, Pf[:, 1] - np.asarray(pos)[1]))[:, None]
    M.add(Pf, np.arange(len(Pf)).reshape(-1, 3), c); return M
def build_rocks():
    m = rock(5, (2.3, 1.5, 1.8), 3, 20); P = m.arrays()[0]
    write_glb(os.path.join(OUT, 'env_rock_a.glb'), [dict(name='env_rock_a', mesh=m)], [vc_mat('rock', .95)], extras=dict(size=[round(float(x), 2) for x in (P.max(0) - P.min(0))]))
    m = rock(9, (1.3, .8, 1.1), 2, 16, pos=(-.35, 0, .1)); m.merge(rock(12, (.8, .55, .7), 2, 14, pos=(.65, 0, .35), yaw=1.)); m.merge(rock(15, (.5, .32, .45), 1, 10, pos=(.25, 0, -.6), yaw=2.)); P = m.arrays()[0]
    write_glb(os.path.join(OUT, 'env_rock_b.glb'), [dict(name='env_rock_b', mesh=m)], [vc_mat('rock', .95)], extras=dict(size=[round(float(x), 2) for x in (P.max(0) - P.min(0))]))
def build_termite():
    rng = np.random.default_rng(7); M = Mesh(); a, b, dk = lin('#c4683a'), lin('#e09a62'), lin('#8a3f24')
    for (x, z, h, r) in ((0, 0, 2.3, .55), (.38, .12, 1.45, .36), (-.3, -.22, 1.15, .32), (.05, .42, .8, .26), (-.42, .25, .55, .22)):
        prof = [(r * (1 - t ** 2.2) ** .6 * (1.12 if t < .08 else 1) + .0, h * t) for t in np.linspace(0, 1, 10)]; P, F = lathe(prof, 12)
        ang = np.arctan2(P[:, 2], P[:, 0]); flute = .16 * np.sin(ang * 5 + P[:, 1] * 1.2 + x * 7) + .2 * fbm(P + [x, 0, z], 3, 2.2, 3)
        P[:, [0, 2]] *= (1 + flute * (1 - sstep(h * .8, h, P[:, 1])))[:, None]; P[:, 0] += x + .08 * np.sin(P[:, 1] * 2.2 + z * 5); P[:, 2] += z
        c = mix(a, b, sstep(-.4, .5, fbm(P, 1, 3.))); c = mix(c, dk, sstep(.02, -.12, flute) * .45); c = c * (.55 + .45 * sstep(0, .7, P[:, 1]))[:, None]
        M.add(P, F, c)
    P = M.arrays()[0]
    write_glb(os.path.join(OUT, 'env_termite.glb'), [dict(name='env_termite', mesh=M)], [vc_mat('termite', 1.)], extras=dict(size=[round(float(x), 2) for x in (P.max(0) - P.min(0))]))

# ------------------------------------------------------------------ windmill
def build_windmill():
    M = Mesh(); steel, gal, rust, shade = lin('#aab0b2'), lin('#c9cfd0'), lin('#8a5a3c'), lin('#5d6468'); H = 8.2; b = 1.25; t = .16
    def tint(P, c): return mix(c, rust, sstep(.1, .9, fbm(P, 4, 1.7)) * .45)
    def addb(a, b_, w, c=steel): P, F = bar(a, b_, w); M.add(P, F, tint(P, c), smooth=False)
    legs = [(sx, sz) for sx in (-1, 1) for sz in (-1, 1)]
    def corner(sx, sz, y): k = b + (t - b) * y / H; return np.array([sx * k, y, sz * k])
    for sx, sz in legs: addb(corner(sx, sz, 0), corner(sx, sz, H), .07)
    lv = [0.15, 1.9, 3.5, 4.9, 6.1, 7.1]
    for i, y in enumerate(lv):
        for (a_, b2) in (((-1, -1), (1, -1)), ((1, -1), (1, 1)), ((1, 1), (-1, 1)), ((-1, 1), (-1, -1))):
            addb(corner(*a_, y), corner(*b2, y), .045)
            if i + 1 < len(lv): addb(corner(*a_, y), corner(*b2, lv[i + 1]), .03) if i % 2 == 0 else addb(corner(*b2, y), corner(*a_, lv[i + 1]), .03)
    P, F = box((0, H - 1.25, 0), (.55, .03, .55)); M.add(P, F, tint(P, lin('#8a7a66')), smooth=False)          # platform
    P, F, C = tube([(0, H - .3, 0), (0, H + .35, 0)], .05, 6, steel); M.add(P, F, C)
    P, F = box((.0, H + .3, 0), (.22, .09, .09)); M.add(P, F, shade, smooth=False)                               # gearbox
    # pump rod, ladder
    P, F, C = tube([(0, .2, 0), (0, H, 0)], .018, 4, shade); M.add(P, F, C)
    # tail vane (points -X; fan faces +X into the wind)
    addb((-.1, H + .3, 0), (-1.5, H + .3, 0), .035)
    P = np.array([(-1.2, H + .3 - .42, 0), (-2.25, H + .3 - .55, 0), (-2.25, H + .3 + .55, 0), (-1.2, H + .3 + .42, 0)]); M.add(np.vstack([P, P]), [(0, 1, 2), (0, 2, 3), (4, 6, 5), (4, 7, 6)], np.vstack([tint(P, gal), tint(P, gal) * .8]), smooth=False)
    # tank on a stand + trough
    tx, tz = -.7, 3.5
    P, F = lathe([(0, 1.1), (1.45, 1.1), (1.45, 3.0), (1.48, 3.02), (1.48, 3.06), (0, 3.22)], 28); P += [tx, 0, tz]
    ang = np.arctan2(P[:, 2] - tz, P[:, 0] - tx); corr = .5 + .5 * np.sin(P[:, 1] * 38); c = mix(gal * .78, gal, corr) * (.7 + .3 * sstep(1.1, 2.4, P[:, 1]))[:, None]
    c = mix(c, rust, (sstep(.2, .8, fbm(P, 8, 1.2)) * .5 * sstep(2.9, 1.4, P[:, 1]))); M.add(P, F, c)
    # corrugation rings need geometry rows to show: add ring bands
    for y in np.linspace(1.25, 2.9, 8):
        P, F = lathe([(1.455, y - .04), (1.475, y), (1.455, y + .04)], 28); P += [tx, 0, tz]; M.add(P, F, tint(P, gal * 1.05))
    for sx in (-1, 1):
        for sz in (-1, 1):
            addb((tx + sx * 1.05, 0, tz + sz * 1.05), (tx + sx * 1.05, 1.1, tz + sz * 1.05), .1, lin('#7a6650'))
        addb((tx + sx * 1.05, .6, tz - 1.05), (tx - sx * 1.05, 1.05, tz - 1.05), .05, lin('#7a6650')); addb((tx + sx * 1.05, 1.0, tz - 1.2), (tx + sx * 1.05, 1.0, tz + 1.2), .1, lin('#7a6650'))
    P, F = box((tx + .1, 1.06, tz), (1.3, .04, 1.3)); M.add(P, F, lin('#6d5a46'), smooth=False)
    P, F, C = tube([(0, .25, 0), (-1.2, .25, -.2), (tx + 1.3, .6, tz + .3), (tx + 1.42, 1.5, tz + .3)], .035, 5, shade); M.add(P, F, C)   # pipe
    P, F = box((1.9, .22, -1.2), (1.1, .22, .3)); c = mix(lin('#8e9496'), rust, sstep(-.2, .6, fbm(P, 2, 1.))[...] * .3); M.add(P, F, c, smooth=False)         # trough
    P, F = box((1.9, .40, -1.2), (1.02, .02, .24)); M.add(P, F, lin('#3f6f86'), smooth=False)
    M.ground_ao(.6, .4)
    # fan: its own node so it can spin (rotation about local X)
    Fm = Mesh(); nb = 18; R0, R1 = .28, 1.55
    for i in range(nb):
        a = i / nb * 6.283; ca, sa = math.cos(a), math.sin(a); rad = np.array([0, ca, sa]); tan = np.array([0, -sa, ca]); pitch = .55; wd = lambda r: .34 * r / R1 + .05
        P = np.array([rad * R0 - tan * wd(R0) / 2 + [-.03, 0, 0], rad * R0 + tan * wd(R0) / 2 + [.03, 0, 0], rad * R1 + tan * wd(R1) / 2 + [math.sin(pitch) * .1, 0, 0], rad * R1 - tan * wd(R1) / 2 - [math.sin(pitch) * .1, 0, 0]])
        c = tint(P + i, gal) * (1. if i % 2 else .93); Fm.add(np.vstack([P, P]), [(0, 1, 2), (0, 2, 3), (4, 6, 5), (4, 7, 6)], np.vstack([c, c * .72]), smooth=False)
    for r in (R0 + .12, R1 - .2):
        ring = [(0.0, math.cos(a) * r, math.sin(a) * r) for a in np.linspace(0, 6.283, nb + 1)]; P, F, C = tube(ring, .014, 3, shade, cap=False); Fm.add(P, F, C)
    P, F, C = tube([(-.08, 0, 0), (.1, 0, 0)], .09, 8, shade); Fm.add(P, F, C)
    RY = rotm([0, 1, 0], -math.pi / 2); M.xform(RY); Fm.xform(RY)        # face the fan towards the camera side (+Z); the tank sits to the left (-X)
    P = np.concatenate(M.P + [p + [0, H + .3, .32] for p in Fm.P])
    write_glb(os.path.join(OUT, 'env_windmill.glb'), [dict(name='env_windmill', mesh=M), dict(name='fan', mesh=Fm, translation=(0, H + .3, .32), parent=0)], [vc_mat('windmill', .6, .25)],
              extras=dict(size=[round(float(x), 2) for x in (P.max(0) - P.min(0))], spin='fan.rotation.z'))

# ------------------------------------------------------------------ start gate, finish arch, tyres, flag
LANES = [0, -1.5, -3.0, -4.5]
def build_gate():
    M = Mesh(); steel, dark, conc, orange, white = lin('#9aa0a4'), lin('#2a2d31'), lin('#9c8f82'), lin('#ff6a28'), lin('#ecebe6'); z0, z1 = LANES[0] + .75, LANES[-1] - .75
    P, F = box((-.05, .025, (z0 + z1) / 2), (.45, .025, (z0 - z1) / 2 + .15)); c = mix(conc, lin('#b5552e'), sstep(-.2, .7, fbm(P, 3, 2.)) * .5); M.add(P, F, c, smooth=False)      # pad
    P, F = box((.0, .08, (z0 + z1) / 2), (.05, .04, (z0 - z1) / 2 + .1)); M.add(P, F, dark, smooth=False)                                                                      # hinge rail
    for z in (z0 + .12, z1 - .12):                                                                                                                                           # end posts
        P, F = box((0, .55, z), (.07, .55, .07)); M.add(P, F, mix(orange, orange * .6, sstep(.4, 0, P[:, 1])), smooth=False)
        P, F = box((0, 1.14, z), (.1, .04, .1)); M.add(P, F, white, smooth=False)
    for i in range(len(LANES) - 1):                                                                                                                                          # lane dividers behind the gate
        z = (LANES[i] + LANES[i + 1]) / 2; P, F = box((-.6, .11, z), (.55, .06, .03)); M.add(P, F, white * .9, smooth=False)
    P, F = box((-1.25, .3, (z0 + z1) / 2), (.04, .3, (z0 - z1) / 2 + .1)); stripes = (np.floor((P[:, 2] - z1) / .5) % 2); M.add(P, F, steel * .8, smooth=False)                        # back board
    for k in range(int((z0 - z1) / .5) + 1):
        za = z1 + k * .5
        if k % 2 == 0: P, F = box((-1.205, .3, min(za + .25, z0)), (.006, .28, .25)); M.add(P, F, orange, smooth=False)
    M.ground_ao(.3, .35)
    nodes = [dict(name='env_gate', mesh=M)]
    for i, z in enumerate(LANES):                                                                                                                                           # drop bars: pivot on the hinge line
        B = Mesh(); h = .52; w = .62; lean = -.16
        pts = [(0, 0, -w), (lean * .5, h * .5, -w), (lean, h, -w + .06), (lean, h, w - .06), (lean * .5, h * .5, w), (0, 0, w)]
        P, F, C = tube(pts, .022, 6, steel * 1.1); B.add(P, F, C)
        for zz in (-.3, 0, .3): P, F, C = tube([(0, 0, zz), (lean, h, zz)], .014, 5, steel); B.add(P, F, C)
        P, F, C = tube([(lean * .5, h * .5, -w), (lean * .5, h * .5, w)], .014, 5, steel); B.add(P, F, C)
        P, F = box((lean - .012, h - .09, 0), (.008, .07, w - .1)); B.add(P, F, orange if i % 2 == 0 else white, smooth=False)
        nodes.append(dict(name=f'bar_{i}', mesh=B, translation=(0, .1, z), parent=0))
    write_glb(os.path.join(OUT, 'env_gate.glb'), nodes, [vc_mat('gate', .55, .2)], extras=dict(size=[1.4, 1.2, round(z0 - z1 + .3, 2)], lanes=LANES, drop='bar_N.rotation.z: 0 = up, -1.4 = dropped forward (flat)'))

def build_arch():
    M = Mesh(); orange, white, dark, steel = lin('#ff6a28'), lin('#f1efe9'), lin('#1c1e22'), lin('#9aa0a4'); zf, zb = LANES[0] + 2.0, LANES[-1] - 2.0; H = 5.2; r = .48
    # inflatable arch: fat tube with rounded shoulders, segmented colour panels with seams
    n = 79; pts = []
    for t in np.linspace(0, 1, n):
        s = t * 2 - 1; z = (zf + zb) / 2 + (zf - zb) / 2 * np.sign(s) * min(1, abs(s) * 1.0) ** .32; y = H * (1 - abs(s) ** 3.2); pts.append((0, y, z))
    def col(P, t):
        seg = np.floor(t * 14).astype(int); c = np.where((seg % 2 == 0)[:, None], orange, white); seam = np.abs((t * 14) % 1 - .5) > .46; c = c * np.where(seam, .72, 1.)[:, None]
        return c * (.72 + .28 * sstep(-.3, .5, nrm(P - np.array([0, 1, 0]) * P[:, 1:2] * 0)[:, 1] * 0 + 1))[:, None]
    pts = np.array(pts); P = []; F = []; C = []; nseg = 13; per = (n - 1) // nseg; base = 0
    for sg in range(nseg):
        p_, f_, c_ = tube(pts[sg * per: sg * per + per + 1], r, 12, (orange if sg % 2 == 0 else white), cap=sg in (0, nseg - 1))
        t_ = np.repeat(np.linspace(0, 1, per + 1), 12); t_ = np.concatenate([t_, [0, 1]]) if sg in (0, nseg - 1) else t_
        c_ = c_ * (1 - .22 * (np.abs(t_ - .5) > .42))[:, None]; P.append(p_); F.append(f_ + base); C.append(c_); base += len(p_)
    P = np.vstack(P); F = np.vstack(F); C = np.vstack(C)
    # fake AO: underside of the top beam and inner faces darker
    cy = np.interp(P[:, 2], sorted([p[2] for p in pts]), [p[1] for p in sorted(pts, key=lambda p: p[2])]); C = C * (.78 + .22 * sstep(-r, r * .6, P[:, 1] - cy + np.abs(P[:, 0]) * .8))[:, None]
    M.add(P, F, C)
    for z in (zf, zb):
        P, F = lathe([(.0, 0), (.72, 0), (.72, .22), (.5, .3), (0, .3)], 12); P += [0, 0, z]; M.add(P, F, dark * 1.6)                   # ballast feet
        for sx in (-1, 1): P, F, C = tube([(0, H * .55, z), (sx * 2.4, 0.02, z + (.9 if z == zf else -.9))], .012, 3, dark * 2); M.add(P, F, C)   # guy ropes
    # chequered strips under the top
    cs = .3; z = zb + 1.6
    M.ground_ao(.5, .3)
    nodes = [dict(name='env_arch', mesh=M)]
    # blank banner hung under the top beam, facing along the track both ways; own node + material `banner` with 0..1 UVs for a canvas texture
    B = Mesh(); bz0, bz1 = zf - 1.5, zb + 1.5; y1 = H - r - .12; y0 = y1 - 1.05
    for sx, flip in ((.02, 1), (-.02, -1)):
        P = np.array([(sx, y0, bz0), (sx, y0, bz1), (sx, y1, bz1), (sx, y1, bz0)]); U = np.array([(1, 1), (0, 1), (0, 0), (1, 0)], float)
        if flip < 0: U[:, 0] = 1 - U[:, 0]
        B.add(P, [(0, 1, 2), (0, 2, 3)] if flip < 0 else [(0, 2, 1), (0, 3, 2)], white, U=U, N=np.tile([flip, 0, 0], (4, 1)))
    nodes.append(dict(name='banner', mesh=B, material=1, parent=0, uv=True))
    # chequered trim above and below the banner, plus hangers
    T = Mesh()
    for yy in (y0 - .16, ):
        k = 0; z = bz1
        while z < bz0 - 1e-6:
            for row in range(2):
                if (k + row) % 2 == 0: P, F = box((0, yy + row * .16 + .08 - .08, z + .08), (.022, .08, .08)); T.add(P, F, dark, smooth=False)
                else: P, F = box((0, yy + row * .16, z + .08), (.02, .08, .08)); T.add(P, F, white, smooth=False)
            z += .16; k += 1
    for z in (bz0, bz1): P, F, C = tube([(0, y0 - .24, z), (0, H - r * .4, z)], .02, 4, steel); T.add(P, F, C)
    nodes[0]['mesh'].merge(T)
    write_glb(os.path.join(OUT, 'env_arch.glb'), nodes, [vc_mat('arch', .55), dict(name='banner', doubleSided=False, pbrMetallicRoughness=dict(baseColorFactor=[1, 1, 1, 1], roughnessFactor=.7, metallicFactor=0))],
              extras=dict(size=[1.5, H + r, round(zf - zb + 1.4, 2)], banner=dict(width=round(bz0 - bz1, 2), height=1.05, note='node `banner`, material `banner`, UV 0..1, blank white: set material.map')))

def tyre(y, yaw=0., R=.31, r=.105, tilt=(0, 0), col=None, seed=0, pos=(0, 0)):
    nu, nv = 16, 8; P = []; C = []; rub = lin('#1b1b1d') if col is None else col
    for i in range(nu):
        a = i / nu * 6.283
        for j in range(nv):
            b = j / nv * 6.283; rr = r * (1 + (.07 if (i % 2 == 0 and math.cos(b) > .3) else 0)); sq = .8      # squarer section + tread blocks
            P.append(((R + rr * math.cos(b)) * math.cos(a), rr * math.sin(b) * sq + 0, (R + rr * math.cos(b)) * math.sin(a)))
            C.append(rub * (1.5 if (i % 2 == 0 and math.cos(b) > .3) else 1.) * (.45 + .55 * sstep(-1, .2, math.sin(b))) * (.55 if math.cos(b) < -.5 else 1))
    F = []
    for i in range(nu):
        for j in range(nv):
            a0 = i * nv + j; a1 = i * nv + (j + 1) % nv; b0 = ((i + 1) % nu) * nv + j; b1 = ((i + 1) % nu) * nv + (j + 1) % nv; F += [(a0, a1, b0), (a1, b1, b0)]
    P = np.array(P) @ (rotm([1, 0, 0], tilt[0]) @ rotm([0, 1, 0], yaw)).T + [pos[0], y, pos[1]]; return P, np.array(F), np.array(C)
def build_tyres():
    M = Mesh(); rng = np.random.default_rng(3); white, orange = lin('#e9e7e1'), lin('#ff6a28'); h = .105 * .8 * 2
    for k, (x, z, n) in enumerate(((0, 0, 4), (.66, .08, 3), (.3, .6, 2))):
        for i in range(n):
            c = white * .75 if (k == 0 and i == n - 1) else (orange * .8 if (k == 1 and i == n - 1) else None)
            P, F, C = tyre(h / 2 + i * h, rng.uniform(0, 6), tilt=(rng.normal(0, .03), 0), col=c, pos=(x + rng.normal(0, .025), z + rng.normal(0, .025))); C = C * (.6 + .4 * sstep(0, .5, P[:, 1]))[:, None] + lin('#a8482a') * (.12 * sstep(.3, 0, P[:, 1]))[:, None]
            M.add(P, F, C)
    P, F, C = tyre(.26, .5, tilt=(1.25, 0), pos=(-.62, .35)); M.add(P, F, C * (.7 + .3 * sstep(0, .4, P[:, 1]))[:, None])     # one leaning against the stack
    P = M.arrays()[0]
    write_glb(os.path.join(OUT, 'env_tyres.glb'), [dict(name='env_tyres', mesh=M)], [vc_mat('tyres', .85)], extras=dict(size=[round(float(x), 2) for x in (P.max(0) - P.min(0))]))
def build_flag():
    M = Mesh(); steel, dark = lin('#c9cdd0'), lin('#26282c'); H = 4.2
    P, F = lathe([(0, 0), (.2, 0), (.2, .05), (.05, .09), (0, .09)], 10); M.add(P, F, dark * 1.5)
    pole = [(0, 0, 0), (0, H * .7, 0), (.06, H * .88, 0), (.32, H * .985, 0), (.62, H, 0)]
    P, F, C = tube(pole, [.022, .018, .014, .011, .008], 6, steel); M.add(P, F, C); M.ground_ao(.4, .3)
    # feather flag cloth: own node `cloth` (material `flag`, white x vertex colour, so it can be tinted or waved), UV 0..1 over the sail
    Cm = Mesh(); nu, nv = 5, 12; P = []; U = []; col = []; orange, white = lin('#ff6a28'), lin('#f3f1ec')
    for j in range(nv + 1):
        t = j / nv; y = .75 + (H - .78) * t; x0 = .02 + .06 * sstep(.84, 1, t) + .26 * sstep(.92, 1., t) ** 1.5
        wd = .78 * (math.sin(min(1, t * 1.25 + .12) * math.pi * .5)) * (1 - sstep(.86, 1, t) * .0); x1 = .03 + wd
        top = H - .0 - 2.2 * (max(0, (x1 - .62)) ** 2)
        for i in range(nu + 1):
            u = i / nu; x = x0 + (x1 - x0) * u; yy = min(y, H - .015 - 1.9 * max(0, .62 - x) ** 2 * 0) if t < 1 else y
            yy = y - sstep(.0, 1, u) * .5 * sstep(.8, 1, t) * 1.0 if t > .8 else y
            P.append((x, yy, .05 * math.sin(u * 3.0 + t * 5) * u)); U.append((u, 1 - t))
            band = (t * 1.0 + u * .25); col.append(orange if band < .55 else (white if band < .68 else orange * .78))
    F = []
    for j in range(nv):
        for i in range(nu):
            a = j * (nu + 1) + i; F += [(a, a + 1, a + nu + 1), (a + 1, a + nu + 2, a + nu + 1)]
    P = np.array(P); col = np.array(col) * (.8 + .2 * np.cos(P[:, 2] * 40))[:, None]
    Cm.add(P, F, col, U=np.array(U))
    write_glb(os.path.join(OUT, 'env_flag.glb'), [dict(name='env_flag', mesh=M), dict(name='cloth', mesh=Cm, material=1, parent=0, uv=True)],
              [vc_mat('flagpole', .5, .3), vc_mat('flag', .8, 0, double=True)], extras=dict(size=[.95, H, .4], note='cloth: material `flag` (white x vertex colours); pole at x=0, sail towards +X'))

def build_podium():
    """Three steps (1 in the middle and tallest, 2 on the camera-left, 3 on the right), numbers as raised block geometry on the camera face (+Z)."""
    M = Mesh(); body, lip, white, dark = lin('#454852'), lin('#ff7a3d'), lin('#f1efe9'), lin('#1a1b1f'); W, D = 1.15, 1.1
    SEG = dict(a=((-1, 2), (1, 2)), b=((1, 2), (1, 0)), c=((1, 0), (1, -2)), d=((-1, -2), (1, -2)), e=((-1, 0), (-1, -2)), f=((-1, 2), (-1, 0)), g=((-1, 0), (1, 0)))
    steps = []
    for place, x, h in ((2, -W, .52), (1, 0., .78), (3, W, .34)):
        P, F = box((x, h / 2 - .02, 0), (W / 2 - .012, h / 2 - .02, D / 2 - .03)); M.add(P, F, body * (.55 + .45 * sstep(0, .5, P[:, 1]))[:, None], smooth=False)
        P, F = box((x, h - .03, 0), (W / 2, .03, D / 2)); M.add(P, F, lip, smooth=False)                         # orange tread lip
        P, F = box((x, h + .001, 0), (W / 2 - .05, .004, D / 2 - .05)); M.add(P, F, dark * 1.6, smooth=False)       # grip mat on top
        P, F = box((x, .035, D / 2 - .028), (W / 2 - .012, .035, .012)); M.add(P, F, dark, smooth=False)            # kick plate
        u = min(.085, (h - .16) / 4.6); cy = (h - .06) / 2 + .01; t = u * .42      # block digit: half-width u, half-height 2u
        segs = {1: 'bc', 2: 'abged', 3: 'abgcd'}[place]; ox = x - (u if place == 1 else 0)
        for k in segs:
            (x0, y0), (x1, y1) = SEG[k]; c = (ox + (x0 + x1) / 2 * u, cy + (y0 + y1) / 2 * u, D / 2 - .03 + .016); hx = abs(x1 - x0) / 2 * u + t; hy = abs(y1 - y0) / 2 * u + t
            P, F = box(c, (hx, hy, .02)); M.add(P, F, white, smooth=False)
        if place == 1:      # flag and foot on the 1 so it never reads as a bare bar
            P, F = box((ox + u * .45, cy + 1.62 * u, D / 2 - .014), (u * .62, t, .02), rotm((0, 0, 1), .62)); M.add(P, F, white, smooth=False)
            P, F = box((ox + u, cy - 2 * u, D / 2 - .014), (u * 1.3, t, .02)); M.add(P, F, white, smooth=False)
        steps.append(dict(place=place, x=round(x, 3), top=round(h + .005, 3)))
    write_glb(os.path.join(OUT, 'env_podium.glb'), [dict(name='env_podium', mesh=M)], [vc_mat('podium', .62, .05)],
              extras=dict(size=[round(3 * W, 2), .79, D], steps=steps, note='stand riders at [step.x, step.top, 0]; numbers face +Z (the camera side); original design'))
BUILD = dict(gum=build_gums, spinifex=build_spinifex, rock=build_rocks, termite=build_termite, windmill=build_windmill, gate=build_gate, arch=build_arch, tyres=build_tyres, flag=build_flag, podium=build_podium)
if __name__ == '__main__':
    for k in (sys.argv[1:] or list(BUILD)): BUILD[k]()
