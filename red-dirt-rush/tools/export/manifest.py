"""Write models/manifest.json from the exported GLBs.   python3 manifest.py"""
import os, json, struct, glob
M = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'models'))
def gj(p):
    b = open(p, 'rb').read(); n = struct.unpack_from('<I', b, 12)[0]; return json.loads(b[20:20 + n])
POSES = {'mx': ['attack', 'jump', 'seated', 'whip', 'superman', 'nohander'], 'bmx': ['attack', 'jump', 'nohander', 'tailwhip', 'superman'], 'scooter': ['attack', 'jump', 'nohander', 'tailwhip', 'superman']}
CONTRACT = {'mx': dict(wheelbase=1.28, grips=[0.34, 1.02, 0.36], feet=[-0.08, 0.36, 0.20], seat_top=0.86),
            'bmx': dict(wheelbase=0.96, grips=[0.30, 0.96, 0.33], crank_centre=[-0.10, 0.29, 0], crank_length=0.165, seat=[-0.27, 0.62, 0]),
            'scooter': dict(wheelbase=0.68, grips=[0.30, 0.88, 0.28], deck_top=0.10)}
def r4(v): return [round(x, 4) for x in v]
out = {'version': 1, 'units': 'metres', 'axes': 'glTF Y up. X forward, Y up, Z towards the camera side (rider right hand). Origin on the ground midway between the axles.',
       'notes': ['Spin wheels: wheel_f / wheel_r .rotation.z -= distance / radius (negative Z rolls forward).',
                 'Steer: front.rotation is a rake quaternion; multiply a rotation about its LOCAL Y on top (front.rotateY(a), positive = left).',
                 'Suspension round 1: translate wheel_r in chassis space; front wheel travel is along front local Y. fork_lower / swingarm are not split yet.',
                 'Recolour: set .color on materials main, accent, rim (+ main_metal, accent_metal follow main/accent; dark optional). mx panels use material `graphic` (texture): rebuild it with models/graphic.js and art/mx_graphic_mask.png.',
                 'Metals are authored at metalness 0.35 to 0.6 so they do not go black without an environment map; a scene.environment still improves them a lot.',
                 'Rider GLB has node `rider` (materials main, accent, dark, helmet, lens, glove, boot, black, white) and node `rider_number` (material `number`, alpha-tested texture 512x256: left half = chest, right half = back; swap material.map to change the number; give it polygonOffset -2 if it z-fights). Rider sits on its vehicle with no extra transform: add both to the same parent.',
                 'Each .glb also exists as .glb.json {"b64": ...} for hosts that cannot serve .glb (tools/export/pack.py).'],
       'vehicles': {}, 'riders': {}, 'lod': {}, 'scenery': {}}
for kind in POSES:
    p = os.path.join(M, kind + '.glb')
    if not os.path.exists(p): continue
    j = gj(p); ex = j['asset'].get('extras', {}); nodes = {n['name']: n for n in j['nodes']}
    piv = {k: dict(translation=r4(nodes[k].get('translation', [0, 0, 0])), rotation=r4(nodes[k].get('rotation', [0, 0, 0, 1])), parent=next((m['name'] for m in j['nodes'] if nodes[k] is not m and j['nodes'].index(nodes[k]) in m.get('children', [])), None))
           for k in ('chassis', 'front', 'wheel_f', 'wheel_r', 'crank') if k in nodes}
    v = dict(file=kind + '.glb', bytes=os.path.getsize(p), triangles=ex.get('triangles'), nodes=piv, meshes=[n['name'] for n in j['nodes'] if 'mesh' in n], materials=[m['name'] for m in j['materials']],
             axle_front=ex.get('axle_front'), axle_rear=ex.get('axle_rear'), radius_front={'mx': .33, 'bmx': .254, 'scooter': .055}[kind], radius_rear={'mx': .30, 'bmx': .254, 'scooter': .055}[kind],
             contract=CONTRACT[kind], poses=sorted(os.path.basename(f)[len(f'rider_{kind}_'):-4] for f in glob.glob(os.path.join(M, f'rider_{kind}_*.glb')) if not f.endswith('_lod.glb')))
    v['axle_note'] = 'axle_* are [x forward, y up] in chassis space'
    if 'graphic' in v['materials']:
        v['graphic'] = dict(mask=f'art/{kind}_graphic_mask.png', size=[1024, 1300], helper='models/graphic.js',
                            numbers=[dict(where='left panel', x=706.4, y=184.9, h=[118, 118, 80]), dict(where='right panel', x=317.6, y=634.9, h=[118, 118, 80]), dict(where='front plate', x=110, y=1180.6, h=[90, 62, 44])])
    out['vehicles'][kind] = v
    for q in v['poses']:
        rp = os.path.join(M, f'rider_{kind}_{q}.glb'); rj = gj(rp)
        out['riders'][f'{kind}_{q}'] = dict(file=os.path.basename(rp), bytes=os.path.getsize(rp), triangles=rj['asset'].get('extras', {}).get('triangles'), nodes=[n['name'] for n in rj['nodes']], materials=[m['name'] for m in rj['materials']])
out['version'] = 2
out['notes'] += ['Round 2 poses: mx heelclicker; crash (limbs flung, hands off) and stand (beside the bike, one hand on the grip: podium/menus) for mx, bmx, scooter.',
                 'lod: rival level of detail. <kind>_lod.glb has the same nodes as the full vehicle and at most 6 materials (graphic 512x650, main, accent, dark, metal, rim); rider_<kind>_<attack|jump>_lod.glb has materials main, accent, dark, helmet (+ number).',
                 'scenery: env_*.glb, origin on the ground, metres, Y up, X along the track. One material each (white x linear vertex colours with baked occlusion; keep vertexColors on). Gums and spinifex: ONE alpha-tested single-sided material (leaf/blade cards are modelled two-sided with soft outward normals; trunk maps to an opaque patch of the same atlas): safe to merge/instance, give a custom depth material with alphaTest for shadows. size = [x, y, z] bounding box. Child nodes: env_windmill/fan (faces the camera side; spin: rotation.z), env_gate/bar_0..3 (lanes z = 0, -1.5, -3, -4.5; rotation.z 0 = up, -1.4 = dropped forward), env_arch/banner (material `banner`, blank, UV 0..1 for a canvas texture; arch spans z +2 .. -6.5, clear height about 4.2), env_flag/cloth (material `flag`, tintable).']
for f in sorted(glob.glob(os.path.join(M, '*_lod.glb'))):
    j = gj(f); n = os.path.basename(f)[:-4]; out['lod'][n] = dict(file=n + '.glb', bytes=os.path.getsize(f), triangles=j['asset'].get('extras', {}).get('triangles'), nodes=[x['name'] for x in j['nodes']], materials=[m['name'] for m in j['materials']])
for f in sorted(glob.glob(os.path.join(M, 'env_*.glb'))):
    j = gj(f); n = os.path.basename(f)[:-4]; ex = j['asset'].get('extras', {})
    out['scenery'][n] = dict(file=n + '.glb', bytes=os.path.getsize(f), **ex, nodes=[x['name'] for x in j['nodes']], materials=[m['name'] for m in j['materials']], textures=len(j.get('images', [])))
tmp = os.path.join(M, 'manifest.json.tmp'); json.dump(out, open(tmp, 'w'), indent=1); os.replace(tmp, os.path.join(M, 'manifest.json'))
print('manifest', len(out['vehicles']), 'vehicles', len(out['riders']), 'rider poses')
