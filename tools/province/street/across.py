"""How wide the road is and how far off the houses stand, measured from a row of photos taken while driving: the photos are matched with each other (pycolmap), which gives where each was
taken and a cloud of points; their own places on the map give the scale. Only numbers come out, no photo is kept.
  python3 across.py photos index.json from to [lens] [roll]
photos: a folder of <id>.jpg; index.json: [{ id, seq, x, y, s, t }] of one drive, metres; from, to: metres along the lap, 400 to 600 m at a time (20 to 40 photos).
lens: how many times the picture's width the focal length is, roll: degrees the camera leans to the left. Driving straight on says nothing about the lens: fit it first on things that stand upright (poles, house corners):
the lens and the lean for which all of them point to one place. For the photos of July 27 that is .86 and 6.75.
Dhangadhi to Attariya, Dec 29: from the lamps in the middle strip to the posts at the kerb 14.6 16.9 14.8 16.3 15.9 15.6 m, to the fronts of the houses 25 to 30 m."""
import glob, json, math, os, shutil, sys, tempfile, numpy as np, pycolmap

def rebuild(photos, O, lens):
    D = tempfile.mkdtemp(); os.makedirs(D + '/im'); os.makedirs(D + '/out'); F = {os.path.basename(p)[:-4]: p for p in glob.glob(photos + '/**/*.jpg', recursive=True)}; db = D + '/db.db'
    for i, o in enumerate(O): os.symlink(os.path.abspath(F[o['id']]), f"{D}/im/{i:04d}_{o['id']}.jpg")
    from PIL import Image; W, H = Image.open(F[O[0]['id']]).size
    eo = pycolmap.FeatureExtractionOptions(); eo.sift.peak_threshold = .002; eo.sift.max_num_features = 12000; ro = pycolmap.ImageReaderOptions(); ro.camera_model = 'SIMPLE_PINHOLE'; ro.camera_params = f'{W * lens},{W / 2},{H / 2}'
    pycolmap.extract_features(db, D + '/im', camera_mode=pycolmap.CameraMode.SINGLE, reader_options=ro, extraction_options=eo); po = pycolmap.SequentialPairingOptions(); po.overlap = 6; po.quadratic_overlap = False; pycolmap.match_sequential(db, pairing_options=po)
    op = pycolmap.IncrementalPipelineOptions(); op.multiple_models = False; op.ba_refine_focal_length = op.ba_refine_extra_params = op.ba_refine_principal_point = False; op.mapper.init_max_forward_motion = 1.; op.mapper.init_min_tri_angle = 4.; op.mapper.abs_pose_min_num_inliers = 15; op.mapper.init_min_num_inliers = 60; op.min_model_size = 5
    R = pycolmap.incremental_mapping(db, D + '/im', D + '/out', options=op); shutil.rmtree(D); return max(R.values(), key=lambda r: r.num_reg_images()) if R else None

if __name__ == '__main__':
    photos, index, a, b = sys.argv[1], sys.argv[2], float(sys.argv[3]), float(sys.argv[4]); lens, roll = float(sys.argv[5]) if len(sys.argv) > 5 else .86, math.radians(float(sys.argv[6]) if len(sys.argv) > 6 else 6.75)
    O = sorted((o for o in json.load(open(index)) if o.get('s') is not None and a <= o['s'] <= b), key=lambda o: o['t']); at = {o['id']: (o['x'], o['y']) for o in O}; r = rebuild(photos, O, lens); I = sorted((i for i in r.images.values() if i.has_pose), key=lambda i: i.name); print(len(I), 'of', len(O), 'photos fit together')
    C = np.array([i.projection_center() for i in I]); G = np.array([at[i.name[5:-4]] for i in I]); d = np.linalg.svd(C - C.mean(0))[2][0]; d *= np.sign(d @ (C[-1] - C[0])); k = np.median([np.hypot(*(G[j] - G[i])) / abs((C[j] - C[i]) @ d) for i in range(len(C)) for j in range(i + 4, len(C)) if abs((C[j] - C[i]) @ d) > 1e-6]); P = []
    for im in I:
        R = im.cam_from_world().rotation.matrix(); c = im.projection_center(); f = R @ d
        if f[2] < .8: continue
        g = np.array([math.sin(roll), math.cos(roll), 0]); g -= f * (g @ f); g /= np.linalg.norm(g); left = np.cross(g, f); left *= -np.sign(left[0])
        for q in im.points2D:
            if not q.has_point3D(): continue
            p = r.points3D[q.point3D_id]; v = R @ (p.xyz - c) * k
            if p.track.length() >= 3 and p.error < 3 and 4 < v @ f < 130: P.append((q.point3D_id, v @ left, -(v @ g)))
    P = np.array(P); Q = np.array([np.median(P[P[:, 0] == i][:, 1:], 0) for i in np.unique(P[:, 0])]); v, z = Q.T; say = lambda n, m: print(n, np.quantile(v[m], [.25, .5, .75]).round(1) if m.sum() > 8 else 'too few', int(m.sum()), 'points')
    print('metres to the left of the car (less than 0: to the right)'); say('the kerb on the left   ', (z < -.3) & (v > 5) & (v < 16)); say('lamps in the strip     ', (z > 1.5) & (v < 0) & (v > -9)); say('fronts of the houses   ', (z > 2.5) & (v > 14) & (v < 45))
