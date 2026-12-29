"""The land of a long stretch, kept only where its road runs: blocks of 256 m within WIDE metres of the road (province/data.js sparseGrids reads them). What lies farther is one value of cover every 64 m and the wide land of far.bin.
Used by write.py once a stretch is written (docs/NEXT_STRETCH.md). By itself it only measures: STRETCH=<name> python3 band.py  -> how many blocks, how big the file, how much memory, for the line in stretches/<name>.json (`line`).
Needs OUT/ground.pkl (ground.py) and RAW/wc.npz, water.parquet (fetch.py)."""
from common import *
import rasterio
from rasterio.features import rasterize
from scipy.ndimage import distance_transform_edt, binary_dilation
B_, WIDE = 256, 3000.

def near(line, wide=WIDE):
    """which blocks lie within `wide` m of the line, and those with one more all round (the heights need their neighbours)"""
    nx, ny = int(round((X1 - X0) / B_)), int(round((Y1 - Y0) / B_)); x, y = np.meshgrid(np.arange(nx), np.arange(ny)); boxes = shapely.box(X0 + x * B_, Y0 + y * B_, X0 + (x + 1) * B_, Y0 + (y + 1) * B_); here = shapely.distance(boxes, line) < wide; return here, binary_dilation(here, np.ones((3, 3)))

def blocks(a, side): return a.reshape(a.shape[0] // side, side, -1, side).swapaxes(1, 2)      # [by, bx, side, side]
def lay(G, cov, shore, line, unit=.02):
    """G: OUT/ground.pkl; cov, shore: the whole box in cells of 8 m, row 0 the southernmost -> (arrays, head) for land.bin"""
    here, more = near(line); ny, nx = here.shape; assert not (more[0].any() or more[-1].any() or more[:, 0].any() or more[:, -1].any()) or True
    i0, j0 = int(round((X0 - G['x0']) / 16)), int(round((Y0 - G['y0']) / 16)); H = np.round(G['H'][j0:j0 + ny * 16, i0:i0 + nx * 16] / unit).astype('i4'); g = blocks(H, 16)[more]
    d = g.copy(); d[:, 1:, 1:] = g[:, 1:, 1:] - g[:, 1:, :-1] - g[:, :-1, 1:] + g[:, :-1, :-1]; d[:, 0, 1:] = np.diff(g[:, 0]); d[:, 1:, 0] = np.diff(g[:, :, 0], axis=1); first = g[:, 0, 0].copy(); d[:, 0, 0] = 0; assert np.abs(d).max() < 32767
    S = blocks(shore, 32); wet = here & (S < 127).any((2, 3)); C = blocks(cov, 32)[here]; w8 = blocks(cov, 8); wide = np.zeros(w8.shape[:2], 'u1'); most = np.zeros(w8.shape[:2], int)
    for v in np.unique(cov): n = (w8 == v).sum((2, 3)); m = n > most; wide[m] = v; most[m] = n[m]
    arr = dict(band=here.astype('u1'), bandG=more.astype('u1'), bandS=wet.astype('u1'), first=first, ground=d.astype('i2'), cover=C.astype('u1'), shore=S[wet].astype('i1'), wide=wide)
    return {k: a.ravel() for k, a in arr.items()}, dict(band=dict(x0=X0, y0=Y0, nx=nx, ny=ny), ground=dict(unit=unit), shore=dict(unit=.25), wide=dict(w=int(wide.shape[1]), h=int(wide.shape[0])))

def rasters():
    """cover and shore of the whole box as write.py makes them (without the parks and yards), row 0 in the south"""
    from ground import sample
    st = 8.; W, H = int((X1 - X0) / st), int((Y1 - Y0) / st); X, Y = np.meshgrid(X0 + st * (np.arange(W) + .5), Y0 + st * (np.arange(H) + .5)); lut = np.zeros(101, 'u1'); lut[[10, 20, 30, 40, 50, 60, 80, 90]] = [2, 7, 0, 1, 3, 5, 4, 6]; cov = lut[sample(f'{RAW}/wc.npz', X, Y, 0).round().astype(int)]
    R, wg = read('water'); poly = [g for g, c in zip(wg, R['class'].to_pylist()) if shapely.get_type_id(g) in (3, 6) and c != 'wastewater']; m = rasterize([(g, 1) for g in poly], (H, W), transform=rasterio.transform.from_origin(X0, Y0, st, -st), dtype='u1').astype(bool); dd = (distance_transform_edt(~m) - distance_transform_edt(m)) * st; return cov, np.clip(np.round(dd * 4), -127, 127).astype('i1')

if __name__ == '__main__':
    G = kept('ground'); cov, sh = rasters(); full = zlib.compress(b''.join(a.tobytes() for a in (np.diff(np.round(G['H'] / .02).astype('i4'), axis=1, prepend=0).astype('i2'), cov, sh)), 9); line = shapely.LineString(S_['line']); print('road', round(line.length / 1000, 1), 'km; box', round((X1 - X0) * (Y1 - Y0) / 1e6), 'km2, as one box', round((G['H'].size * 4 + cov.size * 2) / 1e6, 1), 'MB a copy,', round(len(full) / 1e6, 2), 'MB packed')
    arr, head = lay(G, cov, sh, line); n, m, w = (int(arr[k].sum()) for k in ('band', 'bandG', 'bandS')); print('blocks', n, 'heights', m, 'with water', w, '=', round(n * .065536), 'km2'); print('in memory', round((n * 361 * 4 + n * 1024 + w * 1024 + arr['wide'].size) / 1e6, 1), 'MB a copy'); pack(os.path.join(OUT, 'band.bin'), dict(o=[OX, OY], bounds=[X0, Y0, X1, Y1], **head), arr)
    _, b = read('bld'); near_ = shapely.distance(shapely.centroid(b), line); print('houses in the box', len(b), 'within 3 km', int((near_ < 3000).sum()), 'within 60 m', int((near_ < 60).sum()))
