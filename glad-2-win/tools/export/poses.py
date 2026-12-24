"""Extra rider poses without touching the kit: patches rider.skeleton in memory (per-limb poles, fists, off-bike standing), overrides
rider.pose_spec, then runs export.py's rider path.
    python3 poses.py <kind> <pose>      kind: mx | bmx | scooter | stand (off the bike, for the podium)      (writes to $RDR_OUT or ../../models)
    python3 poses.py list               every (kind, pose) this file adds or revises
Extra spec keys: knees / elbows {k: pole} (k = 1 left, -1 right), curl (free-hand finger curl, 1 = fist), standing (feet yaw with the body),
hip_hands (tuple of k), grip_at {k: (x, y, z)} (hold something other than the bars)."""
import sys, os, inspect
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, '/home/user/bike/kit')
import numpy as np, rider
V, nrm = rider.V, rider.nrm
src = inspect.getsource(rider.skeleton)
for a, b in (("pole = s['elbow'] * V(1, k, 1)", "pole = s.get('elbows', {}).get(k, s['elbow'] * V(1, k, 1))"),
             ("(s['knee'] * V(1, k, 1))", "(s.get('knees', {}).get(k, s['knee'] * V(1, k, 1)))"),
             ("curl=.12", "curl=s.get('curl', .12)"),
             ("if s.get('hip_hand') == k:", "if k in s.get('hip_hands', (s.get('hip_hand'),)):"),
             ("body_yaw = s['yawp'] if pose == 'stand' else 0", "body_yaw = s['yawp'] if s.get('standing', pose == 'stand') else 0"),
             ("grip = V(g['grip'][0], g['grip'][1] * (1 if pose == 'stand' else k), g['grip'][2])", "grip = V(*s['grip_at'][k]) if k in s.get('grip_at', {}) else V(g['grip'][0], g['grip'][1] * (1 if pose == 'stand' else k), g['grip'][2])")):
    assert a in src, a; src = src.replace(a, b)
exec(src, rider.__dict__)
_orig = rider.pose_spec
UP = lambda k, o=.25: nrm(V(0, k * o, 1))
def pose_spec(pose, vehicle):
    pose = pose.rstrip('0123456789')            # a trailing digit is only a cache version
    o = lambda p: _orig(p, vehicle)
    if pose == 'heelclicker':   # round 3: body up off the seat, legs straight up and forward OUTSIDE the arms, heels together above the bars
        d = o('jump')      # round 5: legs locked straight, up and forward over the bars, heels together: a clear V against the sky
        d.update(pelvis=V(-.14, 0, 1.12), neck=V(.05, 0, 1.45), knee=V(.1, 1, .6), toe=34, pitch=-2, headdir=V(.5, 0, .85), bow=.03, elbow=V(-.2, 1, -.25),
                 feet={1: (V(.76, .07, 1.60), -62), -1: (V(.76, -.07, 1.60), -62)})
        return d
    if pose == 'crash':
        d = o('attack'); P = d['pelvis'] + V(.02, .03, .16); L = d['neck'] - d['pelvis']
        d.update(pelvis=P, neck=P + V(.10, .05, np.linalg.norm(L) * .985), yawc=24, yawp=-10, bow=-.03, pitch=18, rollh=16, yawh=-18, headdir=V(.2, .1, 1.),
                 grip_hands=(), elbow=V(-.4, .6, -.7), knee=V(1, .7, .2), toe=24,
                 hands={1: (P + V(.50, .50, .62), nrm(V(.5, .6, .6))), -1: (P + V(-.42, -.52, .50), nrm(V(-.5, -.7, .5)))},
                 feet={1: (P + V(.52, .30, -.56), -38), -1: (P + V(-.50, -.28, -.52), 62)})
        return d
    if vehicle == 'mx':
        if pose == 'whip':        # the game rolls bike + rider towards the camera: the body counter-leans, head stays level, inside knee out
            d = o('whip'); d.update(pelvis=V(-.25, .13, 1.03), neck=V(.10, .23, 1.20), yawc=-18, yawp=8, rollh=-32, yawh=-16, pitch=-4, knees={1: V(1, 1.3, .2), -1: V(1, -.35, .4)}); return d
        if pose == 'superman':    # flat and fully stretched: arms and legs locked out, toes pointed
            d = o('superman'); d.update(pelvis=V(-.50, 0, 1.275), neck=V(-.105, 0, 1.19), headdir=V(.9, 0, .45), bow=-.01, feet={1: (V(-1.20, .16, 1.37), 100), -1: (V(-1.20, -.14, 1.31), 96)}); return d
        if pose == 'nohander':    # arms wide and high, chest open
            d = o('nohander'); d.update(pelvis=V(-.27, 0, 1.02), neck=V(-.15, 0, 1.405), hands={1: (V(-.20, .64, 1.66), nrm(V(0, 1, .7))), -1: (V(-.16, -.64, 1.70), nrm(V(.05, -1, .75)))}, elbows={1: V(-.3, .5, -1), -1: V(-.3, -.5, -1)}); return d
        if pose == 'cancan':      # left leg lifted over the seat and kicked out on the camera side
            # round 5: standing tall on the right peg, body well clear of the seat, left leg over the seat and kicked straight out forward on the camera side, below the right arm
            d = o('jump'); d.update(pelvis=V(-.28, -.08, 1.12), neck=V(.06, -.04, 1.36), yawp=-20, yawc=-6, pitch=-2, feet={1: (V(.62, -.54, .68), -42)}, knees={1: V(.5, -.6, .6), -1: V(1, -.4, .2)}, toe=20); return d
        if pose == 'nacnac':      # right leg swung back off the peg and out behind, rider looks back at it
            d = o('jump'); d.update(pelvis=V(-.27, .03, 1.09), neck=V(.06, .03, 1.33), yawp=-16, yawc=-10, yawh=-34, pitch=4, feet={-1: (V(-.93, -.36, .98), 64)}, knees={-1: V(-.2, -.6, -1), 1: V(1, .5, .3)}); return d
        if pose == 'barhop':      # both legs threaded forward over the bars between the arms
            d = o('seated'); d.update(pelvis=V(-.10, 0, .975), neck=V(.0, 0, 1.365), pitch=0, headdir=V(.45, 0, .9), bow=.03, knee=V(0, .25, 1), toe=4,
                                      feet={1: (V(.53, .10, 1.24), -42), -1: (V(.53, -.10, 1.24), -42)}, elbow=V(-.2, 1, -.2)); return d
        if pose == 'cliffhanger': # standing tall with the toes hooked under the bars, arms straight up
            d = o('attack'); d.update(pelvis=V(.03, 0, 1.66), neck=V(-.04, 0, 2.06), headdir=V(.15, 0, 1), pitch=-6, bow=-.01, grip_hands=(), toe=10, knee=V(1, .3, .1), curl=.5,
                                      feet={1: (V(.33, .17, .93), -38), -1: (V(.33, -.17, .93), -38)}, elbow=V(-.4, 1, -.2),
                                      hands={1: (V(-.10, .26, 2.56), UP(1)), -1: (V(-.06, -.26, 2.57), UP(-1))}); return d
        if pose == 'cheer':       # standing on the pegs, left hand on the bars, right fist punched in the air
            d = o('attack'); d.update(pelvis=V(-.20, 0, 1.12), neck=V(-.07, -.02, 1.52), headdir=V(.3, 0, .95), pitch=-8, bow=.01, grip_hands=(1,), curl=1., yawc=-12,
                                      hands={-1: (V(-.02, -.30, 2.02), UP(-1, .2))}, elbows={-1: V(.3, -1, -.3), 1: V(-.25, 1, .75)}); return d
    if vehicle == 'bmx':
        if pose == 'tailwhip':    # round 5: tucked high above the frame, feet pulled up and back under the body so the bike has clear air to spin in
            d = o('tailwhip'); d.update(pelvis=V(-.30, 0, 1.08), neck=V(.0, 0, 1.34), pitch=-8, headdir=V(.75, 0, .7), knee=V(1, .7, .25), toe=24,
                                        feet={1: (V(-.34, .14, .80), 30), -1: (V(-.46, -.14, .76), 38)}); return d
        if pose == 'tabletop':    # the game rolls the bike flat: body stays upright over it, knees folded to the high side
            d = o('jump'); d.update(pelvis=V(-.33, .12, .84), neck=V(.03, .22, 1.10), yawc=-16, yawp=8, rollh=-30, yawh=-14, knees={1: V(1, 1.4, .2), -1: V(1, -.2, .5)}); return d
        if pose == 'nofoot':      # both feet kicked off the pedals, out and back
            d = o('jump'); d.update(pelvis=V(-.36, 0, .90), neck=V(-.02, 0, 1.20), feet={1: (V(-.62, .50, .58), 38), -1: (V(-.62, -.50, .58), 38)}, knees={1: V(.2, 1, -.4), -1: V(.2, -1, -.4)}, toe=20); return d
        if pose == 'barspin':     # hands off and open above the bars while the game spins the `front` node
            d = o('jump'); d.update(pelvis=V(-.36, 0, .84), neck=V(-.07, 0, 1.19), grip_hands=(), curl=.2, elbow=V(-.3, 1, -.5), headdir=V(.6, 0, .8),
                                    hands={1: (V(.20, .30, 1.20), nrm(V(.6, .3, -.5))), -1: (V(.20, -.30, 1.20), nrm(V(.6, -.3, -.5)))}); return d
        if pose == 'tuck':        # knees up and bike pulled in tight, chest over the bars
            d = o('jump'); d.update(pelvis=V(-.42, 0, .74), neck=V(-.02, 0, 1.01), pitch=-10, headdir=V(.85, 0, .55), bow=.06, knee=V(1, .9, .3), elbow=V(-.2, 1, .2)); return d
        if pose == 'cheer':
            d = o('attack'); d.update(pelvis=V(-.24, 0, .98), neck=V(-.10, -.02, 1.38), headdir=V(.3, 0, .95), pitch=-8, bow=.01, grip_hands=(1,), curl=1., yawc=-12,
                                      hands={-1: (V(-.05, -.30, 1.88), UP(-1, .2))}, elbows={-1: V(.3, -1, -.3), 1: V(-.25, 1, .75)}); return d
    if vehicle == 'scooter':
        if pose == 'nofoot':      # both feet off the deck, legs split wide
            d = o('jump'); d.update(pelvis=V(-.26, 0, .74), neck=V(-.03, 0, 1.11), feet={1: (V(.02, .50, .40), 10), -1: (V(-.50, -.46, .48), 40)}, knees={1: V(.6, 1, .3), -1: V(.2, -1, -.3)}, toe=20); return d
        if pose == 'barspin':
            d = o('jump'); d.update(pelvis=V(-.31, 0, .64), neck=V(-.10, 0, 1.02), grip_hands=(), curl=.2, elbow=V(-.3, 1, -.5), headdir=V(.6, 0, .8),
                                    hands={1: (V(.18, .28, 1.08), nrm(V(.6, .3, -.5))), -1: (V(.18, -.28, 1.08), nrm(V(.6, -.3, -.5)))}); return d
        if pose == 'kickless':    # round 5: scissor kick, near leg straight out in front, far leg kicked up behind, just above the spinning deck
            d = o('jump'); d.update(pelvis=V(-.24, 0, .84), neck=V(-.02, 0, 1.16), pitch=-8, headdir=V(.75, 0, .7), bow=.04, toe=22,
                                    feet={-1: (V(.27, -.13, .42), -48), 1: (V(-.56, .13, .52), 62)}, knees={-1: V(1, -.5, .4), 1: V(.4, .6, -.7)}); return d
        if pose == 'tailwhip':    # round 5: riding stance lifted a quarter of a metre off the deck (not half a metre), knees bent, back foot kicked up
            d = o('tailwhip'); d.update(pelvis=V(-.27, 0, .80), neck=V(-.03, 0, 1.14), knee=V(1, .7, .3), feet={1: (V(-.02, .12, .33), -12), -1: (V(-.36, -.13, .40), 42)}, knees={-1: V(1, -.7, -.1)}); return d
        if pose == 'cheer':
            d = o('attack'); d.update(pelvis=V(-.24, 0, .78), neck=V(-.10, -.02, 1.18), headdir=V(.3, 0, .95), pitch=-8, bow=.01, grip_hands=(1,), curl=1., yawc=-12,
                                      hands={-1: (V(-.05, -.30, 1.68), UP(-1, .2))}, elbows={-1: V(.3, -1, -.3), 1: V(-.25, 1, .75)}); return d
    if vehicle == 'stand' or pose in ('podium_idle', 'podium_cheer'):     # off the bike, centred on the origin, facing the camera side a little
        d = _orig('attack', 'mx')
        d.update(pelvis=V(-.01, 0, .765), neck=V(.005, 0, 1.175), yawp=-28, yawc=-34, yawh=-52, pitch=-4, headdir=V(.12, 0, 1), bow=.012, standing=True,
                 knee=V(1, .2, 0), toe=12, grip_hands=(), feet={1: (V(.03, .13, .0), 0), -1: (V(-.03, -.12, .0), 0)})
        if pose == 'podium_idle': d.update(hip_hands=(1, -1))
        else: d.update(hip_hands=(1,), curl=1., neck=V(.0, -.015, 1.178), hands={-1: (V(.02, -.30, 1.70), UP(-1, .2))}, elbows={-1: V(.3, -1, -.3)})
        return d
    return o(pose)
rider.pose_spec = pose_spec
# (kind, pose) -> cache version. Bump the number when a spec changes (the kit caches geometry by pose name).
ADDED = {('mx', 'heelclicker'): '6', ('bmx', 'tailwhip'): '5', ('mx', 'crash'): '', ('bmx', 'crash'): '', ('scooter', 'crash'): '',
         ('mx', 'whip'): '3', ('mx', 'superman'): '3', ('mx', 'nohander'): '3', ('mx', 'cancan'): '7', ('mx', 'nacnac'): '3', ('mx', 'barhop'): '3', ('mx', 'cliffhanger'): '3', ('mx', 'cheer'): '3',
         ('bmx', 'tabletop'): '3', ('bmx', 'nofoot'): '3', ('bmx', 'barspin'): '3', ('bmx', 'tuck'): '3', ('bmx', 'cheer'): '3',
         ('scooter', 'nofoot'): '3', ('scooter', 'barspin'): '3', ('scooter', 'kickless'): '5', ('scooter', 'tailwhip'): '5', ('scooter', 'cheer'): '3',
         ('stand', 'idle'): '3', ('stand', 'cheer'): '3'}
if sys.argv[1] == 'list': print(' '.join(f'{k}:{p}' for k, p in ADDED)); sys.exit()
kind, pose = sys.argv[1], sys.argv[2]
ver = ADDED.get((kind, pose)); internal = pose if not ver else ('podium_' + pose if kind == 'stand' else pose) + ver
rider.POSES = tuple(rider.POSES) + (internal,)
os.environ['RDR_KIND'] = kind; os.environ['RDR_POSE'] = pose
sys.argv = ['export.py', 'rider', 'mx' if kind == 'stand' else kind, internal]
exec(compile(open(os.path.join(HERE, 'export.py')).read(), os.path.join(HERE, 'export.py'), 'exec'), {'__name__': '__main__', '__file__': os.path.join(HERE, 'export.py')})
