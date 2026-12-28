"""python3 pack.py <folder> <name> <out.npz-folder>: what dump.js wrote -> small files (shapes as npz, pictures as webp)"""
import sys, json, os, numpy as np; from PIL import Image; import hashlib
D, N, O = sys.argv[1:4]; os.makedirs(O, exist_ok=True); J = json.load(open(f'{D}/{N}.json')); T = {}
for t in J['texs']:
    a = np.fromfile(f"{D}/{N}_{t['k']}.rgba", np.uint8); a = a.reshape(t['h'], t['w'], -1); h = hashlib.md5(a.tobytes()).hexdigest()[:10]; f = f'{O}/t_{h}.webp'; T[t['k']] = (f't_{h}.webp', bool(t['flip']))
    if not os.path.exists(f):
        im = Image.fromarray(a[..., :4] if a.shape[2] >= 4 else a); m = max(im.size)
        if m > 2048: im = im.resize((im.width * 2048 // m, im.height * 2048 // m), Image.LANCZOS)
        im.save(f, quality=88, method=4, exact=True)
for c in J['cams']:
    for n in ('deep', 'cardeep'):      # (how far everything is, to a few centimetres: not to be rounded off)
        f = f"{D}/{N}_{c['id']}_{n}.rgba"
        if os.path.exists(f): a = np.fromfile(f, np.uint8).reshape(c['h'], c['w'], 4)[::-1]; Image.fromarray((a[..., 0].astype(np.uint16) << 8 | a[..., 1])).save(f"{O}/{N}_{c['id']}_{n}.png")
    for n in ('colour', 'way', 'gloss', 'heldcolour', 'heldway', 'heldgloss', 'carcolour', 'carway', 'cargloss'):
        f = f"{D}/{N}_{c['id']}_{n}.rgba"
        if not os.path.exists(f): continue
        a = np.fromfile(f, np.uint8).reshape(c['h'], c['w'], 4)[::-1, :, :3]; Image.fromarray(a).save(f"{O}/{N}_{c['id']}_{n}.webp", quality=dict(colour=90, way=88, gloss=75)[n.replace('car', '').replace('held', '')], method=4)
B = np.fromfile(f'{D}/{N}.bin', np.uint8); out = {}; f4 = lambda o, n, k: B[o:o + n * k * 4].view(np.float32).reshape(n, k); C = lambda v: np.stack([v[..., 0], -v[..., 2], v[..., 1]], -1); org = np.array(J['origin']); meta = []
seen = {}
cp = np.array(J['cams'][0]['p']); FAR = float(sys.argv[4]) if len(sys.argv) > 4 else 320.
for i, L in enumerate(J['list']):
    if (L['name'] or '').split('-')[0] in ('sky', 'envfx', 'ambient', 'fx'): continue
    n = L['n']; P = C(f4(L['pos'], n, 3)); idx = B[L['idx']:L['idx'] + L['ni'] * 4].view(np.uint32).astype(np.int64) if L['idx'] >= 0 else np.arange(n); g0 = L['groups']; tri, mat = [], []
    for g in g0: q = idx[g['start']:g['start'] + g['count']]; q = q[:len(q) // 3 * 3].reshape(-1, 3); tri.append(q); mat.append(np.full(len(q), g['m']))
    tri, mat = np.vstack(tri), np.concatenate(mat); u = f4(L['uv'], n, 2) if L['uv'] >= 0 else None; nr = C(f4(L['nor'], n, 3)) if L['nor'] >= 0 else None; M = f4(L['mt'], L['inst'], 16).reshape(-1, 4, 4).transpose(0, 2, 1).astype(np.float64); S = np.array([[1, 0, 0, 0], [0, 0, -1, 0], [0, 1, 0, 0], [0, 0, 0, 1.]]); M = S @ M @ S.T; M[:, :3, 3] -= org; k = f'{i}'; tri = tri[(ok_ := np.isfinite(P).all(1)[tri].all(1))]; mat = mat[ok_]
    if not len(tri): continue
    used = np.unique(tri)
    if L['name'] not in ('himalaya', 'rim'):
        ctr = P[used].mean(0); rad = np.linalg.norm(P[used] - ctr, axis=1).max(); at_ = M[:, :3, :3] @ ctr + M[:, :3, 3]; sc_ = np.linalg.norm(M[:, :3, 0], axis=1); keep_ = np.linalg.norm(at_ - cp, axis=1) - rad * sc_ < FAR; M = M[keep_]; L['ids'] = [i for i, k_ in zip(L['ids'], keep_) if k_] if L.get('ids') else None
        if not len(M): continue
    mp = np.full(n, -1); mp[used] = np.arange(len(used)); tri = mp[tri]
    h = hashlib.md5(P[used].tobytes() + tri.tobytes() + np.searchsorted(np.unique(mat), mat).tobytes()).hexdigest()[:12]
    if h not in seen:
        seen[h] = h; q = f'{O}/m/{h}.npz'; one = {}; os.makedirs(f'{O}/m', exist_ok=True); one['P'] = P[used].astype(np.float32); one['T'] = tri.astype(np.int32 if len(used) > 65000 else np.uint16); one['m'] = mat.astype(np.int16); (u is not None) and one.__setitem__('u', u[used].astype(np.float32)); (nr is not None) and one.__setitem__('n', (nr[used] * 127).round().astype(np.int8)); one['mats'] = 0
        mats_ = sorted(set(mat.tolist())); one['m'] = np.searchsorted(mats_, mat).astype(np.uint8); del one['mats']; os.path.exists(q) or np.savez_compressed(q, **one)
    L['mm'] = sorted(set(mat.tolist()))
    if False: out['P' + k] = P[used].astype(np.float32); out['T' + k] = tri.astype(np.int32); out['m' + k] = mat.astype(np.int16); (u is not None) and out.__setitem__('u' + k, u[used].astype(np.float32)); (nr is not None) and out.__setitem__('n' + k, (nr[used] * 127).round().astype(np.int8))
    out['M' + k] = M.astype(np.float32); meta.append(dict(name=L['name'], car=L['car'], of=seen[h], k=k, ids=L.get('ids'), mm=L['mm']))
np.savez_compressed(f'{O}/{N}.npz', **out); 
for m in J['mats']:
    for a in ('map', 'alpha', 'nm'): m[a] = T[m[a]] if m[a] else None
json.dump(dict(list=meta, mats=J['mats'], cams=J['cams'], origin=J['origin']), open(f'{O}/{N}.json', 'w')); print(N, len(meta), 'things', round(os.path.getsize(f'{O}/{N}.npz') / 1e6, 1), 'MB')
