"""A scene acted without the game (dump.mjs with ACT=1) written down the way perform.js does it: python3 indoors.py <dump.json> <folder> <film>"""
import sys, json, gzip, numpy as np
S3 = np.array([[1, 0, 0], [0, 0, -1], [0, 1, 0.]]); D = json.load(open(sys.argv[1])); F = D['F']; P, B, off, out = {}, [], 0, []
for i, f in enumerate(F):
    for k, q in f['people'].items():
        p = P.setdefault((k, q['who']), dict(key=k, who=q['who'], size=1, on=[], root=[], bones=[], inCar=False)); c, s = np.cos(q['yaw']), np.sin(q['yaw']); R = np.eye(4); R[:3, :3] = S3.T @ np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]]) * q.get('k', 1.); R[:3, 3] = S3.T @ [q['x'], q['y'], q['z']]; p['on'].append(i); p['root'].append(R.T.ravel()); p['bones'].append(np.array(q['b'], float))
for p in P.values():
    for n in ('root', 'bones'): a = np.concatenate(p[n]).astype(np.float32); p[n] = off; off += len(a); B.append(a)
cams = [dict(p=f['cam']['p'], at=f['cam']['at'], fov=f['cam']['fov'], roll=f['cam'].get('roll', 0), focus=f['cam'].get('focus') if isinstance(f['cam'].get('focus'), list) else None, shot=f['shot'], inside=True) for f in F]
J = {'origin': [0, 0, 0], 'from': F[0]['t'], 'n': len(F), 'base': 0, 'cams': cams, 'people': list(P.values()), 'moves': {}, 'said': D['said'], 'starts': D['starts'], 'length': D['length']}
with gzip.open(f'{sys.argv[2]}/{sys.argv[3]}.act.json.gz', 'wt') as f: json.dump(J, f)
with gzip.open(f'{sys.argv[2]}/{sys.argv[3]}.act.bin.gz', 'wb') as f: f.write(np.concatenate(B).tobytes())
print(len(F), 'pictures', [p['key'] for p in P.values()])
