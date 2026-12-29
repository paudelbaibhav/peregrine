"""The land's height, without the roofs and tree tops that the 30 m radar heights see (Copernicus GLO-30). On the plain only open ground is
believed, and the noise in it is smoothed out; in the hills the shape is kept and the trees' height taken off. Writes OUT/ground.pkl: a grid of 16 m."""
from common import *
import rasterio
from rasterio.windows import from_bounds
from scipy.ndimage import gaussian_filter, map_coordinates, minimum_filter

STEP, PAD = 16., 1024.
def sample(path, X, Y, order=1):
    lon, lat = T.transform(X + OX, Y + OY, direction='INVERSE')
    if path.endswith('.npz'):
        z = np.load(path); a, t = z['a'], rasterio.Affine(*z['t'])
    else:
        with rasterio.open(path) as r:
            w = from_bounds(lon.min() - .01, max(lat.min() - .01, r.bounds.bottom), lon.max() + .01, lat.max() + .01, r.transform).round_offsets().round_lengths(); a, t = r.read(1, window=w), r.window_transform(w)
    c, l = ~t * (lon, lat); return map_coordinates(a.astype('f4'), [l - .5, c - .5], order=order, mode='nearest')

if __name__ == '__main__':
    x, y = np.arange(X0 - PAD, X1 + PAD + 1, STEP), np.arange(Y0 - PAD, Y1 + PAD + 1, STEP); X, Y = np.meshgrid(x, y)
    raw = sample(f'{RAW}/N28E080.tif', X, Y, 1); cov = sample(f'{RAW}/wc.npz', X, Y, 0).round().astype(int)
    built = gaussian_filter((cov == 50).astype(float), 2); tree = gaussian_filter((cov == 10).astype(float), 1.5); water = (cov == 80) | (cov == 90)
    w = np.clip(1 - 2.2 * tree - 1.8 * built, 0, 1) * np.where(water, .1, 1)
    low = minimum_filter(raw, 5); w = w * np.where(raw - low > 5, .02, 1) + 1e-9
    # open ground speaks for what lies near it; where there is none near (a wide wood), that from further off does
    plain, left = np.zeros_like(raw), np.ones_like(raw)
    for s in (100., 200., 400., 800., 1600., 3200.):
        few = gaussian_filter(w, s / STEP); k = np.clip((few - .06) / .16, 0, 1) if s < 3000 else 1; k = gaussian_filter(k, s / STEP / 2) if s < 3000 else k; plain += left * k * gaussian_filter(raw * w, s / STEP) / few; left = left * (1 - k)
    hill = gaussian_filter(raw, 14 / STEP) - 9 * gaussian_filter(tree, 2)      # (sal trees: about 9 m of what the radar sees)
    rough = gaussian_filter(np.hypot(*np.gradient(gaussian_filter(raw, 120 / STEP), STEP)), 260 / STEP); h = np.clip((rough - .05) / .07, 0, 1); h = h * h * (3 - 2 * h)
    H = plain * (1 - h) + hill * h
    keep('ground', dict(x0=x[0], y0=y[0], step=STEP, H=H.astype('f4'), raw=raw.astype('f4'), hill=h.astype('f4')))
    print(H.shape, 'plain', H[h < .01].min(), H[h < .01].max(), 'all', H.max(), 'share of hills', h.mean(), 'steepest on the plain', np.hypot(*np.gradient(H, STEP))[h < .01].max())
