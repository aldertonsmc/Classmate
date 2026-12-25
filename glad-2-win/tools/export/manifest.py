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
           for k in ('chassis', 'front', 'fork_lower', 'wheel_f', 'swingarm', 'wheel_r', 'crank') if k in nodes}
    v = dict(file=kind + '.glb', bytes=os.path.getsize(p), triangles=ex.get('triangles'), nodes=piv, meshes=[n['name'] for n in j['nodes'] if 'mesh' in n], materials=[m['name'] for m in j['materials']],
             axle_front=ex.get('axle_front'), axle_rear=ex.get('axle_rear'), radius_front={'mx': .33, 'bmx': .254, 'scooter': .055}[kind], radius_rear={'mx': .30, 'bmx': .254, 'scooter': .055}[kind],
             contract=CONTRACT[kind], poses=sorted(os.path.basename(f)[len(f'rider_{kind}_'):-4] for f in glob.glob(os.path.join(M, f'rider_{kind}_*.glb')) if not f.endswith('_lod.glb')))
    v['axle_note'] = 'axle_* are [x forward, y up] in chassis space'
    v['draw_calls'] = sum(len(m['primitives']) for m in j['meshes'])
    if 'fork_lower' in nodes:
        v['suspension'] = dict(
            fork='`fork_lower` (sliders, guards, axle lugs, axle, caliper) is a child of `front` with the same orientation, origin on the front axle. `wheel_f` is unchanged: still a child of `front`, same name and pivot, so existing code keeps working. To articulate: travel t (metres, + = compressed) along front-LOCAL +Y, the fork axis: fork_lower.position.y = rest.y + t and wheel_f.position.y = rest.y + t. For a vertical wheel rise d use t = d / cos(rake), rake = 25 degrees (t = d * 1.103). Keep t within -0.02 .. +0.20: the guards hide the slider/tube overlap in that range.',
            swingarm='`swingarm` (arm, axle blocks, chain, chain guide, rear caliper) is a child of `chassis`, origin on the swingarm pivot [-0.128, 0.42]. `wheel_r` is unchanged (child of chassis). For a rear wheel rise d: swingarm.rotation.z = -Math.asin(d / 0.512); the axle is 0.512 behind and 0.12 below the pivot (arm length 0.526), so the exact wheel_r position is pivot + rotZ(angle) * [-0.512, -0.12] (the x shift is under 1 cm for d up to 0.12, so moving wheel_r.position.y by d alone is fine). The shock and linkage stay on the chassis.',
            rake_degrees=25, swingarm_pivot=[-0.128, 0.42], swingarm_axle_offset=[-0.512, -0.12], viewer='tools/export/view.html?m=mx&fork=0.1&swing=0.1')
    if 'graphic' in v['materials']:
        v['graphic'] = dict(mask=f'art/{kind}_graphic_mask.png', size=[1024, 1300], helper='models/graphic.js',
                            numbers=[dict(where='left panel', x=706.4, y=184.9, h=[118, 118, 80]), dict(where='right panel', x=317.6, y=634.9, h=[118, 118, 80]), dict(where='front plate', x=110, y=1180.6, h=[90, 62, 44])])
    out['vehicles'][kind] = v
    for q in v['poses']:
        if q.endswith('_lod'): continue
        rp = os.path.join(M, f'rider_{kind}_{q}.glb'); rj = gj(rp)
        out['riders'][f'{kind}_{q}'] = dict(file=os.path.basename(rp), bytes=os.path.getsize(rp), triangles=rj['asset'].get('extras', {}).get('triangles'), nodes=[n['name'] for n in rj['nodes']], materials=[m['name'] for m in rj['materials']])
TRICKS = {'mx': dict(cancan='round 5 remake: standing tall on the right peg, well clear of the seat, left leg over the seat and kicked straight out forward on the camera side', nacnac='right leg swung back off the peg behind the bike, head turned to it',
                     cliffhanger='standing tall, toes hooked under the bars, arms straight up: needs about 1.6 m of headroom above the seat',
                     heelclicker='round 5 remake: legs locked straight, up and forward over the bars, heels together',
                     whip='body counter-leans (pelvis and chest towards kit +Y, the far side): made for the game rolling bike + rider about +X by about 1.05 rad with 0.6 rad yaw, the rider then stays upright over a laid-over bike',
                     superman='flat and fully stretched, hands on the grips', nohander='arms wide and high', cheer='standing on the pegs, left hand on the bars, right fist in the air (finish line)'),
          'bmx': dict(tabletop='body pose only, counter-leaning like the mx whip: the GAME should roll the bike (and rider) flat, about 1.2 to 1.4 rad about +X, with a little yaw', nofoot='both feet kicked out and back off the pedals',
                      barspin='hands off and open above the bars, body pose only: the GAME spins the `front` node about its local Y (one full turn), then swaps back to jump', tuck='knees up, chest over the bars', tailwhip='round 5 remake: tucked high, feet pulled up and back to about 0.78 m so the frame has clear air to swing in. The GAME should swing the FRAME only: rotate `chassis` about the steering axis (the `front` pivot) and counter-rotate `front` by the same angle so bars and hands stay put',
                      cheer='standing on the pedals, left hand on the bars, right fist in the air'),
          'scooter': dict(nofoot='both feet off the deck, legs split wide', barspin='hands off above the bars, body pose only: the GAME spins the `front` node about its local Y',
                          kickless='round 5 remake: scissor kick, near leg straight out in front, far leg kicked up behind, about 0.3 m above the deck; the GAME spins the deck backwards (rotate `chassis` about the steering axis, counter-rotate `front`)',
                          tailwhip='round 5 remake: riding stance lifted about 0.25 m off the deck, knees bent, back foot kicked up. The GAME should spin the DECK only: rotate `chassis` about the steering axis (the `front` pivot) and counter-rotate `front`, so the bars stay in the hands; do not drop the scooter a further 0.12 m', cheer='standing on the deck, left hand on the bars, right fist in the air')}
out['tricks'] = {k: {p: n for p, n in t.items() if os.path.exists(os.path.join(M, f'rider_{k}_{p}.glb'))} for k, t in TRICKS.items()}
for q in ('idle', 'cheer'):
    rp = os.path.join(M, f'rider_stand_{q}.glb')
    if os.path.exists(rp):
        rj = gj(rp); out['riders'][f'stand_{q}'] = dict(file=os.path.basename(rp), bytes=os.path.getsize(rp), triangles=rj['asset'].get('extras', {}).get('triangles'), nodes=[n['name'] for n in rj['nodes']], materials=[m['name'] for m in rj['materials']],
                                                         note='off the bike, origin between the feet on the ground, body turned about 30 degrees towards the camera side: place at a podium step [x, top, 0]. ' + ('Hands on hips.' if q == 'idle' else 'Left hand on hip, right fist in the air.'))
out['version'] = 3
out['notes'][2] = 'Suspension (round 3): mx has `fork_lower` and `swingarm` nodes, see vehicles.mx.suspension. bmx and scooter are rigid. Older code that only moves wheel_f / wheel_r still works.'
out['notes'][3] = 'Recolour: set .color on materials main, accent, rim. mx panels use material `graphic` (texture): rebuild it with models/graphic.js and art/mx_graphic_mask.png. Round 3: there are no main_metal / accent_metal / dark / rubber / plate / metal_dark materials on the full-detail vehicles any more (see the round 3 note); looking them up simply finds nothing.'
out['notes'][5] = 'Rider GLB has node `rider` (round 3 materials: main (jersey + gloves), accent, dark, helmet, boot) and node `rider_number` (material `number`, alpha-tested texture 512x256: left half = chest, right half = back; swap material.map to change the number; give it polygonOffset -2 if it z-fights). `boot` is WHITE x vertex colours and carries every fixed colour (boots, soles, lens, black trim): never recolour it. Rider sits on its vehicle with no extra transform: add both to the same parent.'
out['notes'] += ['Round 3 vertex colours: every full-detail vehicle and rider mesh has COLOR_0 = soft baked ambient occlusion (x a red-dust gradient low on the vehicles and on the tyres). three.js GLTFLoader turns vertexColors on by itself; keep it on when cloning or replacing materials. Recolourable materials stay recolourable (vertex colour multiplies material.color).',
                 'Round 3 materials / draw calls: vehicles now use main, accent, rim, graphic (mx only) and ONE shared fixed-colour material named `metal` (white x vertex colours = albedo; roughness and metalness come from a 32x16 palette texture through TEXCOORD_0, nearest filtered: do not replace its maps). Draw calls: see vehicles.<kind>.draw_calls (mx 14, was 29; bmx 12, was 28; scooter 9, was 16). Riders: 6 per pose (was 10). Wheel hubs and spoke nipples now follow `rim`.',
                 'Round 3 poses: see `tricks` for what each new pose is and what the GAME must animate itself. rider_stand_idle / rider_stand_cheer (riders.stand_*) are off-bike podium riders; env_podium has extras.steps [{place, x, top}].']
out['notes'] += ['Round 2 poses: mx heelclicker; crash (limbs flung, hands off) and stand (beside the bike, one hand on the grip: podium/menus) for mx, bmx, scooter.',
                 'lod: rival level of detail. <kind>_lod.glb has the same nodes as the full vehicle and at most 6 materials (graphic 512x650, main, accent, dark, metal, rim); rider_<kind>_<attack|jump>_lod.glb has materials main, accent, dark, helmet (+ number).',
                 'scenery: env_*.glb, origin on the ground, metres, Y up, X along the track. One material each (white x linear vertex colours with baked occlusion; keep vertexColors on). Gums and spinifex: ONE alpha-tested single-sided material (leaf/blade cards are modelled two-sided with soft outward normals; trunk maps to an opaque patch of the same atlas): safe to merge/instance, give a custom depth material with alphaTest for shadows. size = [x, y, z] bounding box. Child nodes: env_windmill/fan (faces the camera side; spin: rotation.z), env_gate/bar_0..3 (lanes z = 0, -1.5, -3, -4.5; rotation.z 0 = up, -1.4 = dropped forward), env_arch/banner (material `banner`, blank, UV 0..1 for a canvas texture; arch spans z +2 .. -6.5, clear height about 4.2), env_flag/cloth (material `flag`, tintable).']
out['version'] = 5
out['notes'] += ['Round 4: env_gum_a/b/c and env_spinifex leaf cards are now two shells 1.2 cm apart (spinifex 4 mm) with normals bent mostly up: the copy facing the viewer always wins the depth test, so they light softly from every side under FrontSide OR DoubleSide materials (no black back faces). Rider LODs are welded and decimated as one mesh: about 5k triangles. mx cancan re-posed (leg clear of the arms). Contact sheets: node tools/export/sheet.js <dir>, python3 tools/export/sheet.py.']
out['notes'] += ['Round 5: every rider GLB is re-exported as ONE welded mesh cut exactly along the graphic borders (no more cracks between colours); node and material names are unchanged (main, accent, dark, helmet, boot, number). mx `barhop` is REMOVED from `tricks` (it never read side-on): the GAME should drop the trick; rider_mx_barhop.glb stays on disk so nothing 404s. See `tricks` for the remade cancan, heelclicker, bmx tailwhip, scooter tailwhip and kickless.']
for f in sorted(glob.glob(os.path.join(M, '*_lod.glb'))):
    j = gj(f); n = os.path.basename(f)[:-4]; out['lod'][n] = dict(file=n + '.glb', bytes=os.path.getsize(f), triangles=j['asset'].get('extras', {}).get('triangles'), nodes=[x['name'] for x in j['nodes']], materials=[m['name'] for m in j['materials']])
for f in sorted(glob.glob(os.path.join(M, 'env_*.glb'))):
    j = gj(f); n = os.path.basename(f)[:-4]; ex = j['asset'].get('extras', {})
    out['scenery'][n] = dict(file=n + '.glb', bytes=os.path.getsize(f), **ex, nodes=[x['name'] for x in j['nodes']], materials=[m['name'] for m in j['materials']], textures=len(j.get('images', [])))
tmp = os.path.join(M, 'manifest.json.tmp'); json.dump(out, open(tmp, 'w'), indent=1); os.replace(tmp, os.path.join(M, 'manifest.json'))
print('manifest', len(out['vehicles']), 'vehicles', len(out['riders']), 'rider poses')
