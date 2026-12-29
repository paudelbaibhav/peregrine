"""Everything a province is made of, from public buckets, without a key: Overture Maps (roads, houses, water, land), Copernicus 30 m heights, ESA WorldCover. Reads the bounds of common.py, writes RAW.
python3 -m pip install pyarrow shapely numpy scipy rasterio networkx pillow pyproj mapbox_earcut; then python3 fetch.py [name ...]. The houses' own heights (heights.py) come after corridors.py, since they need the line of the road."""
import os, sys, time, urllib.request, numpy as np
from common import *
import pyarrow.dataset as ds, pyarrow.fs as fs, pyarrow.compute as pc

RELEASE = '2026-12-16.0'      # (only the last two releases stay up: take the newest when this one is gone, and run every step again, because the houses' numbers change)
WHAT = dict(seg=('transportation', 'segment'), con=('transportation', 'connector'), bld=('buildings', 'building'), land_cover=('base', 'land_cover'), land_use=('base', 'land_use'), land=('base', 'land'), water=('base', 'water'), infra=('base', 'infrastructure'), place=('places', 'place'), div=('divisions', 'division_area'))
if __name__ == '__main__':
    lon, lat = T.transform(np.array([X0, X1, X0, X1]) + OX, np.array([Y0, Y0, Y1, Y1]) + OY, direction='INVERSE'); x0, x1, y0, y1 = lon.min() - .002, lon.max() + .002, lat.min() - .002, lat.max() + .002; print('from', round(x0, 4), round(y0, 4), 'to', round(x1, 4), round(y1, 4)); os.makedirs(RAW, exist_ok=True)
    want = sys.argv[1:] or [*WHAT, 'heights', 'cover']; s3 = fs.S3FileSystem(anonymous=True, region='us-west-2'); b = lambda k: pc.field('bbox', k)
    for name in want:
        t = time.time()
        if name in WHAT:
            theme, kind = WHAT[name]; r = ds.dataset(f'overturemaps-us-west-2/release/{RELEASE}/theme={theme}/type={kind}/', filesystem=s3, format='parquet').to_table(filter=(b('xmin') < x1) & (b('xmax') > x0) & (b('ymin') < y1) & (b('ymax') > y0)); pq.write_table(r, f'{RAW}/{name}.parquet'); print(name, r.num_rows, round(time.time() - t), 's', flush=True)
        elif name == 'heights':
            import rasterio; from rasterio.merge import merge; F = []
            for la in range(int(np.floor(y0 - .02)), int(np.floor(y1 + .02)) + 1):
                for lo in range(int(np.floor(x0 - .02)), int(np.floor(x1 + .02)) + 1):
                    n, f = f'Copernicus_DSM_COG_10_N{la:02d}_00_E{lo:03d}_00_DEM', f'{RAW}/N{la:02d}E{lo:03d}.tif'
                    if not os.path.exists(f): urllib.request.urlretrieve(f'https://copernicus-dem-30m.s3.amazonaws.com/{n}/{n}.tif', f)
                    F.append(rasterio.open(f))
            a, t2 = merge(F) if len(F) > 1 else (F[0].read(), F[0].transform); m = dict(F[0].meta, height=a.shape[1], width=a.shape[2], transform=t2); rasterio.open(f'{RAW}/dem.tif', 'w', **m).write(a); print('heights', len(F), 'tiles', round(time.time() - t), 's', flush=True)
        elif name == 'cover':
            import rasterio; from rasterio.merge import merge; F = []
            for la in range(int(y0 // 3) * 3, int(y1 // 3) * 3 + 1, 3):
                for lo in range(int(x0 // 3) * 3, int(x1 // 3) * 3 + 1, 3): F.append(rasterio.open(f'/vsicurl/https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/ESA_WorldCover_10m_2021_v200_N{la:02d}E{lo:03d}_Map.tif'))
            a, t2 = merge(F, bounds=(x0 - .01, y0 - .01, x1 + .01, y1 + .01)); np.savez_compressed(f'{RAW}/wc.npz', a=a[0], t=np.array(t2)[:6]); print('cover', a.shape, round(time.time() - t), 's', flush=True)
