"""Shared by crew.py: patches the kit skeleton in memory (same patch as poses.py) and adds the helmet-off standing pose `crewN`."""
import sys, inspect
sys.path.insert(0, '/home/user/bike/kit')
import numpy as np, rider
V, nrm = rider.V, rider.nrm
src = inspect.getsource(rider.skeleton)
for a, b in (("pole = s['elbow'] * V(1, k, 1)", "pole = s.get('elbows', {}).get(k, s['elbow'] * V(1, k, 1))"),
             ("(s['knee'] * V(1, k, 1))", "(s.get('knees', {}).get(k, s['knee'] * V(1, k, 1)))"),
             ("curl=.12", "curl=s.get('curl', .12)"),
             ("if s.get('hip_hand') == k:", "if k in s.get('hip_hands', (s.get('hip_hand'),)):"),
             ("body_yaw = s['yawp'] if pose == 'stand' else 0", "body_yaw = s['yawp'] if s.get('standing', pose == 'stand') else 0")):
    assert a in src, a; src = src.replace(a, b)
exec(src, rider.__dict__)
src = inspect.getsource(rider.number_image)      # round 7: two-digit numbers were cramped (glyphs nearly touching): wider pitch, a little smaller
for a, b in (("dh = min(box * .74, wmax / (n * .80 + .1)); u = dh / 7.4; dw = 5.6 * u", "dh = min(box * .74, wmax / (n * 1.0 + .1)); u = dh / 7.4; dw = (5.6 if n == 1 else 6.9) * u"),
             ("[::-1].astype(np.float32)", "[::-1].astype(np.float32); px[:, S:] = px[:, S:][:, ::-1].copy()   # the chest print came out mirrored (11 and 10 read backwards)")):
    assert a in src, a; src = src.replace(a, b)
exec(src, rider.__dict__)
_orig = rider.pose_spec
POSE = 'crew1'          # bump the digit when the spec changes (the kit caches geometry by pose name)
HELMET_AT = dict(pos=(.03, -.335, .80), yaw=-14, roll=-10, pitch=6)       # where the carried helmet sits (rider space, before the age scale)
def pose_spec(pose, vehicle):
    if pose.rstrip('0123456789') != 'crew': return _orig(pose, vehicle)
    d = _orig('attack', 'mx')
    d.update(pelvis=V(.0, 0, .765), neck=V(.012, 0, 1.175), yawp=0, yawc=0, yawh=0, pitch=0, headdir=V(.10, 0, 1), bow=.012, standing=True,
             knee=V(1, .2, 0), toe=12, grip_hands=(), feet={1: (V(.03, .13, .0), 0), -1: (V(-.03, -.12, .0), 0)},
             hip_hands=(1,), curl=.9, hands={-1: (V(.215, -.325, .735), nrm(V(.2, .1, -1)))}, elbows={-1: V(-.8, -1, .1)})
    return d
rider.pose_spec = pose_spec; rider.POSES = tuple(rider.POSES) + (POSE,)
