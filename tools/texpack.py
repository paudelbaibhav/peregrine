# Shared helpers for packing his Poly Haven 4K sets into the game's 2048 texture sets (whole-map plan, step 5: the
# city's recipe for every surface). Packing, as the houses, the ground and the road all use it:
#   <name>_albedo.webp  RGB colour (sRGB), A roughness
#   <name>_normal.webp  RG normal (OpenGL), B height, A ambient occlusion
# Height comes from the set's own displacement map where it has one, else it is integrated from its normal map
# (Frankot-Chellappa, by FFT: the sets tile, so the FFT's wrap-around is exact). AO comes from the height.
# Sources can be loose files (.jpg, .png, .exr) or members of a Poly Haven zip (texture zips and .blend zips).
# EXR (the .blend zips' normal and roughness maps) is read with Blender as a Python module (pip install bpy==5.3.1).
import os, io, zipfile, tempfile
import numpy as np
from PIL import Image

def to_lin(a): return np.where(a <= 0.04045, a / 12.92, ((a + 0.055) / 1.055) ** 2.4)
def to_srgb(a): a = np.clip(a, 0, 1); return np.where(a <= 0.0031308, a * 12.92, 1.055 * a ** (1 / 2.4) - 0.055)

def _resize(a, S):
    if a.shape[0] == S: return a
    if a.ndim == 2: return np.asarray(Image.fromarray(a.astype(np.float32), 'F').resize((S, S), Image.LANCZOS), np.float32)
    return np.dstack([_resize(a[..., c], S) for c in range(a.shape[2])])

def _exr(data):
    import bpy
    with tempfile.NamedTemporaryFile(suffix='.exr', delete=False) as f: f.write(data); path = f.name
    im = bpy.data.images.load(path); w, h = im.size
    a = np.empty(w * h * 4, np.float32); im.pixels.foreach_get(a); bpy.data.images.remove(im); os.unlink(path)
    return a.reshape(h, w, 4)[::-1, :, :3].copy()          # Blender's rows run bottom-up

def read(data, name):
    """bytes of one map -> float32 array, 0..1 (RGB for colour and normal, a single channel for the rest)"""
    if name.endswith('.exr'): return _exr(data)
    im = Image.open(io.BytesIO(data))
    if im.mode in ('I;16', 'I;16B', 'I'): return np.asarray(im, np.float32) / 65535.0
    return np.asarray(im.convert('RGB'), np.float32) / 255

class Source:
    """One Poly Haven set: a zip (texture zip or .blend zip) or a folder of loose maps, named <set>_<kind>_4k.<ext>."""
    def __init__(self, set_name, where):
        self.set, self.where = set_name, where
        self.zip = zipfile.ZipFile(where) if where.endswith('.zip') else None
    def names(self):
        return self.zip.namelist() if self.zip else os.listdir(self.where)
    def find(self, kind):
        for n in self.names():
            b = os.path.basename(n)
            if b.startswith(f'{self.set}_{kind}_') and b.rsplit('.', 1)[-1] in ('jpg', 'png', 'exr'): return n
        return None
    def map(self, kind, S):
        n = self.find(kind)
        if not n: return None
        data = self.zip.read(n) if self.zip else open(os.path.join(self.where, n), 'rb').read()
        return _resize(read(data, n), S)

def height_from_normal(nrm):
    """Frankot-Chellappa: the height whose slopes best match the normal map (OpenGL: green = up the texture)."""
    n = nrm * 2 - 1
    nz = np.clip(n[..., 2], 0.2, 1)
    p = -n[..., 0] / nz; q = n[..., 1] / nz
    h, w = p.shape
    WX, WY = np.meshgrid(np.fft.fftfreq(w) * 2 * np.pi, np.fft.fftfreq(h) * 2 * np.pi)
    d = WX ** 2 + WY ** 2; d[0, 0] = 1
    H = (-1j * WX * np.fft.fft2(p) - 1j * WY * np.fft.fft2(q)) / d; H[0, 0] = 0
    z = np.real(np.fft.ifft2(H))
    lo, hi = np.percentile(z, 0.5), np.percentile(z, 99.5)
    return np.clip((z - lo) / max(hi - lo, 1e-6), 0, 1).astype(np.float32)

def normalise(h):
    lo, hi = np.percentile(h, 0.5), np.percentile(h, 99.5)
    return np.clip((h - lo) / max(hi - lo, 1e-6), 0, 1).astype(np.float32)

def ao_from(h):
    """Cavities darker, worked out at 1024 (the same reach in metres as the 1024 sets had), scaled back up."""
    s = _resize(h, 1024); b = s.copy()
    for _ in range(6): b = (np.roll(b, 1, 0) + np.roll(b, -1, 0) + np.roll(b, 1, 1) + np.roll(b, -1, 1) + b) / 5
    return _resize(np.clip(1 - np.clip(b - s, 0, 1) * 3.5, 0.3, 1), h.shape[0])

def save(out_dir, name, col_lin, rough, nrm, h, ao=None, quality=(90, 92)):
    ao = ao_from(h) if ao is None else ao
    albedo = np.dstack([to_srgb(col_lin), np.clip(rough, 0, 1)])
    normal = np.dstack([nrm[..., 0], nrm[..., 1], h, ao])
    for arr, nm, q in ((albedo, 'albedo', quality[0]), (normal, 'normal', quality[1])):
        Image.fromarray((np.clip(arr, 0, 1) * 255 + 0.5).astype(np.uint8), 'RGBA').save(os.path.join(out_dir, f'{name}_{nm}.webp'), quality=q, method=6)
    print(f'{name}: mean colour (linear) {col_lin.reshape(-1, 3).mean(0).round(3)}, roughness {np.mean(rough):.2f}', flush=True)

def mean_linear(path):
    """mean linear colour of an already packed albedo (to keep a re-packed set's look the same)"""
    a = np.asarray(Image.open(path).convert('RGB'), np.float32) / 255
    return to_lin(a).reshape(-1, 3).mean(0)
