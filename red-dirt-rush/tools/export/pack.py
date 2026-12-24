"""Make models/<name>.glb.json ({"b64": "..."}) copies for hosts that cannot serve .glb.   python3 pack.py"""
import os, base64, json, glob
M = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'models'))
for p in sorted(glob.glob(os.path.join(M, '*.glb'))):
    with open(p, 'rb') as f: b = f.read()
    if os.path.exists(p + '.json') and os.path.getmtime(p + '.json') >= os.path.getmtime(p): continue
    with open(p + '.json.tmp', 'w') as f: json.dump({'b64': base64.b64encode(b).decode()}, f)
    os.replace(p + '.json.tmp', p + '.json')
    print(os.path.basename(p) + '.json', os.path.getsize(p + '.json') // 1024, 'KB')
