"""The film finish of drawn pictures: light that spreads round bright places, a little softness and colour at the edge of the lens, grain, and the words at the bottom left out (the game shows them).
python3 finish.py <folder of pictures> <sound.wav> <out.mp4> [w h] [crf]"""
import sys, os, glob, subprocess, numpy as np; from PIL import Image; from scipy.ndimage import gaussian_filter, map_coordinates, zoom
S, A, O = sys.argv[1:4]; W, H = map(int, sys.argv[4:6]) if len(sys.argv) > 5 else (1920, 1080); CRF = sys.argv[6] if len(sys.argv) > 6 else '16'; F = sorted(glob.glob(S + '/[0-9][0-9][0-9][0-9][0-9].png')); rng = np.random.default_rng(1)
x, y = np.meshgrid(np.linspace(-1, 1, W), np.linspace(-H / W, H / W, H)); r2 = x * x + y * y; vig = 1 - .30 * np.clip(r2 / 1.32, 0, 1) ** 1.4; g = np.stack([gaussian_filter(rng.normal(0, 1, (H, W)), .75) for _ in range(6)]); g /= g.std()
def look(p, flow=None):
    im = Image.open(p).convert('RGB'); im = im if im.size == (W, H) else im.resize((W, H), Image.LANCZOS); a = smear(np.asarray(im, np.float32) / 255, flow); l = a ** 2.2; hot = np.clip(l - .42, 0, None); s = 4; h = hot[::s, ::s]; b = sum(k * np.stack([gaussian_filter(h[..., c], q / s * W / 1920) for c in range(3)], -1) for q, k in ((10, .28), (40, .20), (140, .16))); b = np.asarray([zoom(b[..., c], (H / b.shape[0], W / b.shape[1]), order=1) for c in range(3)]).transpose(1, 2, 0) * [1.08, .98, .88]; l = l + b
    q = .0011; j, i = np.mgrid[0:H, 0:W].astype(np.float32); cx, cy = W / 2, H / 2; e = 1 + q * r2; l = np.stack([map_coordinates(l[..., 0], [cy + (j - cy) * e, cx + (i - cx) * e], order=1, mode='nearest'), l[..., 1], map_coordinates(l[..., 2], [cy + (j - cy) / e, cx + (i - cx) / e], order=1, mode='nearest')], -1)
    a = np.clip(l * vig[..., None], 0, 1) ** (1 / 2.2); n = g[rng.integers(6)][::rng.choice([1, -1]), ::rng.choice([1, -1])]; m = a.mean(-1); return np.clip(a + (n * .009 * (1 - m) ** .6 * (.35 + np.sqrt(np.clip(m, 0, 1))))[..., None], 0, 1)
def moved(p, q):      # a film camera's shutter is open for half the time between two pictures: what moves is a little smeared along its way
    from skimage.registration import optical_flow_ilk; L = [np.asarray(Image.open(f).convert('L').resize((W // 4, H // 4), Image.LANCZOS), np.float32) / 255 for f in (p, q)]
    if np.abs(L[0] - L[1]).mean() > .06: return None      # a cut
    f = np.stack([gaussian_filter(c, 2) for c in optical_flow_ilk(L[0], L[1], radius=9)]); return np.stack([zoom(c, 4, order=1)[:H, :W] * 4 for c in f])
def smear(a, f):
    if f is None or np.abs(f).max() < 1.2: return a
    j, i = np.mgrid[0:H, 0:W].astype(np.float32); return np.mean([np.stack([map_coordinates(a[..., c], [j + f[0] * k, i + f[1] * k], order=1, mode='nearest') for c in range(3)], -1) for k in np.linspace(-.25, .25, 7)], 0)
def one(a): f = moved(a[0], a[1]); f = f if f is not None else moved(a[2], a[0]); return (look(a[0], f) * 255 + rng.uniform(0, 1, (H, W, 1))).clip(0, 255).astype(np.uint8).tobytes()
if __name__ == '__main__':
    k, n = map(int, os.environ.get('SHARE', '0/1').split('/')); A_ = list(zip(F, F[1:] + [F[-1]], F[:1] + F[:-1])); A_ = A_[len(A_) * k // n:len(A_) * (k + 1) // n]; rng = np.random.default_rng(1 + k)
    if n > 1:      # a share of the film, without its sound: join.py puts them together
        p = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', '24', '-i', '-', '-c:v', 'libx264', '-preset', 'medium', '-crf', '9', '-pix_fmt', 'yuv420p10le', O], stdin=subprocess.PIPE)
    else: p = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', '24', '-i', '-', '-i', A, '-c:v', 'libx264', '-preset', 'slow', '-crf', CRF, '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '192k', '-shortest', '-movflags', '+faststart', O], stdin=subprocess.PIPE)
    from multiprocessing import Pool
    with Pool(4) as pool:
        for b in pool.imap(one, A_): p.stdin.write(b)
    p.stdin.close(); p.wait(); print(len(A_), 'pictures')
