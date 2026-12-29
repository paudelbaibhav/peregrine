"""The land beyond the province: the plain to the south, the hills of the north and the snow mountains behind them, from Copernicus' 90 m heights. DEM=<folder of the N28..N30 E079..E082 tiles> python far.py
-> worlds/sudurpashchim/far.bin: a grid every 300 m near and one every 900 m to 165 km, the round earth's drop taken off"""
import os, glob, json, zlib, struct, numpy as np, rasterio
from rasterio.merge import merge
from rasterio.warp import reproject, Resampling
from rasterio.transform import from_origin
import sys; sys.path.insert(0, os.path.dirname(__file__)); from common import OX, OY, GAME, pack
import scipy.ndimage as nd
F = [rasterio.open(p) for p in sorted(glob.glob(os.environ['DEM'] + '/*.tif'))]; M, T = merge(F); M = M[0].astype('f4')
def grid(x0, y0, x1, y1, step, soft):
    w, h = int((x1 - x0) / step) + 1, int((y1 - y0) / step) + 1; k = 3; fine = np.zeros((h * k, w * k), 'f4'); s = step / k; t = from_origin(OX + x0 - step / 2, OY + y1 + step / 2, s, s)
    reproject(M, fine, src_transform=T, src_crs=F[0].crs, dst_transform=t, dst_crs='EPSG:32644', resampling=Resampling.bilinear, dst_nodata=0); v = fine.reshape(h, k, w, k); H = 0.5 * v.mean((1, 3)) + 0.5 * v.max((1, 3)); H = np.where(H < 260, v.min((1, 3)), H)[::-1]; X = x0 + np.arange(w) * step; Y = y0 + np.arange(h) * step; D = np.hypot(X[None], Y[:, None]); H = np.where(H < 1, 160, H)      # (ridges stay sharp: half the middle, half the top; the plain without its trees)
    return np.round(H - 0.87 * D ** 2 / (2 * 6371000)).astype('i2'), dict(x0=x0, y0=y0, step=step, w=w, h=h)
G = [grid(-48000, -48000, 48000, 60000, 300, 0), grid(-126000, -80100, 126000, 165600, 900, 0)]; print([g[0].shape for g in G], G[1][0].max())
A = {}; 
for k, (H, m) in enumerate(G): d = H.astype('i4'); d = np.diff(np.concatenate([np.zeros((d.shape[0], 1), 'i4'), d], 1), axis=1); A[f'g{k}'] = d.astype('i2').ravel()
pack(os.path.join(GAME, 'far.bin'), dict(grids=[g[1] for g in G]), A); print(os.path.getsize(os.path.join(GAME, 'far.bin')))
