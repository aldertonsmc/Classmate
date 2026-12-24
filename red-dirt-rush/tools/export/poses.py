"""Extra rider poses without touching the kit: overrides rider.pose_spec, then runs export.py's rider path.
    python3 poses.py mx heelclicker | <kind> crash | <kind> stand      (writes to $RDR_OUT or ../../models)"""
import sys, os
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, '/home/user/bike/kit')
import numpy as np, rider
V, nrm = rider.V, rider.nrm
_orig = rider.pose_spec
def pose_spec(pose, vehicle):
    if pose == 'heelclicker':
        d = _orig('jump', vehicle); P = d['pelvis']
        d.update(pelvis=P + V(.0, 0, .13), neck=d['neck'] + V(-.05, 0, .17), knee=V(.15, 1, .7), toe=38, pitch=-2, headdir=V(.6, 0, .8), bow=.05,
                 feet={1: (P + V(.86, .075, .40), -62), -1: (P + V(.86, -.075, .40), -62)})
        return d
    if pose == 'crash':
        d = _orig('attack', vehicle); P = d['pelvis'] + V(.02, .03, .16); L = d['neck'] - d['pelvis']
        d.update(pelvis=P, neck=P + V(.10, .05, np.linalg.norm(L) * .985), yawc=24, yawp=-10, bow=-.03, pitch=18, rollh=16, yawh=-18, headdir=V(.2, .1, 1.),
                 grip_hands=(), elbow=V(-.4, .6, -.7), knee=V(1, .7, .2), toe=24,
                 hands={1: (P + V(.50, .50, .62), nrm(V(.5, .6, .6))), -1: (P + V(-.42, -.52, .50), nrm(V(-.5, -.7, .5)))},
                 feet={1: (P + V(.52, .30, -.56), -38), -1: (P + V(-.50, -.28, -.52), 62)})
        return d
    return _orig(pose, vehicle)
rider.pose_spec = pose_spec; rider.POSES = tuple(rider.POSES) + ('heelclicker', 'crash')
kind, pose = sys.argv[1], sys.argv[2]
sys.argv = ['export.py', 'rider', kind, pose]
exec(compile(open(os.path.join(HERE, 'export.py')).read(), os.path.join(HERE, 'export.py'), 'exec'), {'__name__': '__main__', '__file__': os.path.join(HERE, 'export.py')})
