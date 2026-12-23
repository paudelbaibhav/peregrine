"""The Sabre's materials and its own pictures (all drawn here, nothing downloaded).

Plain hard parts (chrome, satin, black gloss, ...) are `kit` pieces: they share one material whose tiny picture holds one spot
a finish, so they cost one draw and one shader together."""
import io
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter

FONT = '/usr/share/fonts/truetype/liberation/LiberationSans-%s.ttf'
font = lambda s, st='Bold': ImageFont.truetype(FONT % st, s)


def png(im):
    b = io.BytesIO(); im.save(b, 'PNG', optimize=True); return b.getvalue(), 'image/png'
def jpg(im, q=90):
    b = io.BytesIO(); im.convert('RGB').save(b, 'JPEG', quality=q, subsampling=0); return b.getvalue(), 'image/jpeg'


def bump(h, k=1.0, wrap=(True, True)):
    """A normal picture from heights in pixels."""
    d = lambda ax_: (np.roll(h, -1, ax_) - np.roll(h, 1, ax_)) / 2
    x, y = d(1) * k, d(0) * k
    if not wrap[0]: y[0] = y[-1] = 0
    n = np.stack([-x, y, np.ones_like(h)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True); return Image.fromarray(np.uint8(np.round((n * .5 + .5) * 255)))


def noise(n, cells, seed, m=None):
    """Smooth noise that repeats without a seam."""
    m = m or n; r = np.random.default_rng(seed); g = r.random((cells, max(1, cells * m // n))); y = np.arange(n) * g.shape[0] / n; x = np.arange(m) * g.shape[1] / m
    i, j = y.astype(int), x.astype(int); f, e = y - i, x - j; f, e = f * f * (3 - 2 * f), e * e * (3 - 2 * e); G = lambda a, b: g[np.ix_(a % g.shape[0], b % g.shape[1])]
    return (G(i, j) * (1 - f)[:, None] + G(i + 1, j) * f[:, None]) * (1 - e) + (G(i, j + 1) * (1 - f)[:, None] + G(i + 1, j + 1) * f[:, None]) * e


def cells(n, k, seed):
    """Leather-like cells: distance to the nearest edge between scattered points (repeats)."""
    r = np.random.default_rng(seed); p = (np.stack(np.meshgrid(np.arange(k), np.arange(k)), -1).reshape(-1, 2) + r.random((k * k, 2)) * .9) / k; y, x = np.mgrid[0:n, 0:n] / n; a = np.full((n, n), 9.0); b = a.copy()
    for q in p:
        dx = np.abs(x - q[0]); dy = np.abs(y - q[1]); d = np.hypot(np.minimum(dx, 1 - dx), np.minimum(dy, 1 - dy)); lo = d < a; b = np.where(lo, a, np.minimum(b, d)); a = np.where(lo, d, a)
    return np.clip((b - a) * k, 0, 1)


def tyre_pictures(name='SABRE', size='245/40 R18 97W'):
    W, Hh = 2048, 512; h = np.zeros((Hh, W)); y = (np.arange(Hh) + .5) / Hh; x = np.arange(W)
    im = Image.new('L', (W, Hh), 0); d = ImageDraw.Draw(im)
    def text(cx, cy, s, size, flip=False, wide=1.0):
        f = font(size); w, t = int(d.textlength(s, f)) + 8, size + 10; q = Image.new('L', (w, t), 0); ImageDraw.Draw(q).text((4, 0), s, 255, f); q = q.resize((int(w * wide), t)); q = q.transpose(Image.ROTATE_180) if flip else q; im.paste(q, (int(cx * W - q.width / 2), int(cy * Hh - t / 2)), q)
    # both sidewalls: their letters read from outside (the outside one is the lower half of the picture's end)
    for k, flip in ((.112, False), (.888, True)):
        for c in (.13, .63): text(c, k, name, 40, flip, 1.5)
        for c in (.38, .88): text(c, k, 'SPORT GRIP', 30, flip, 1.35)
        for c in (.255, .755): text(c, k, size, 17, flip, 1.2)
        for c in (.505, .005 + 1e-9): text(max(c, .03), k, 'TUBELESS RADIAL', 12, flip, 1.2)
    L = np.asarray(im.filter(ImageFilter.GaussianBlur(.8)), float) / 255; h += L * 1.6
    for c in (.045, .052, .168, .176, .824, .832, .948, .955): h += np.exp(-((y - c) / .0018) ** 2)[:, None] * .9
    rib = ((y > .180) & (y < .205)) | ((y > .795) & (y < .820)); h += rib[:, None] * (np.sin(x / W * 2 * np.pi * 300) > .2) * .7
    # tread: slanted cuts between the grooves (the big grooves are real shape)
    shoulder = ((y > .222) & (y < .330)) | ((y > .670) & (y < .778)); blocks = ((y > .352) & (y < .468)) | ((y > .532) & (y < .648))
    sl = lambda n, sk, wd: (np.abs(((x[None] / W * n + (np.abs(y[:, None] - .5)) * sk) % 1) - .5) < wd)
    h -= shoulder[:, None] * sl(72, 3.0, .055) * 5; h -= blocks[:, None] * sl(72, 9.0, .035) * 3.2; h -= (shoulder[:, None] & sl(144, 3.0, .02)) * 1.6
    h2 = (np.roll(h, 1, 1) + 2 * h + np.roll(h, -1, 1)) / 4; h2 = (np.roll(h2, 1, 0) + 2 * h2 + np.roll(h2, -1, 0)) / 4; n = bump(h2, .9, (False, True))
    g = 30 + 5 * (noise(Hh, 24, 3, W) - .5) + L * 7; worn = ((y > .225) & (y < .775))[:, None]; g = g + worn * 9 - (h < -1) * 14; c = np.stack([g * 1.0, g * .985, g * .96], -1)
    return n, Image.fromarray(np.uint8(np.clip(c, 0, 255))).resize((1024, 256), Image.LANCZOS)


def grain(n=256, k=26, seed=1, depth=2.2): return bump(np.minimum(cells(n, k, seed), .35) / .35 * depth + noise(n, 8, seed + 5) * 1.5, .9)
def weave(n=256, k=32):
    y, x = np.mgrid[0:n, 0:n] / n * k * 2 * np.pi; over = np.sin(x / 2) * np.sin(y / 2) > 0; h = np.where(over, np.abs(np.sin(x)), np.abs(np.sin(y))) * 1.6 + noise(n, 64, 8) * .8; return bump(h, .9)
def fuzz(n=256): return bump(noise(n, 128, 2) * 2.2 + noise(n, 40, 4) * 1.4, .8)
def ribs(n=64):
    y, x = np.mgrid[0:n, 0:n] / n; return bump(np.abs((x * 6) % 1 - .5) * 9, 1.0)


def plate(name='SABRE', small='W R S'):
    im = Image.new('RGB', (512, 256), '#f1f0ea'); d = ImageDraw.Draw(im); d.rounded_rectangle((8, 8, 503, 247), 18, outline='#7c1020', width=6); s = name; f = font(int(min(112, 112 * 400 / d.textlength(s, font(112))))); d.text(((512 - d.textlength(s, f)) / 2, 74), s, '#1b1b1d', f); f = font(28); s = small; d.text(((512 - d.textlength(s, f)) / 2, 26), s, '#7c1020', f)
    for x in (40, 472): d.ellipse((x - 8, 26, x + 8, 42), fill='#55554f')
    return im


KIT = {}


def materials(b, name='SABRE', small='W R S', size='245/40 R18 97W'):
    im = b.images; n, c = tyre_pictures(name, size); im['tyre_n'] = png(n); im['tyre'] = jpg(c); im['grain'] = png(grain()); im['pebble'] = png(grain(256, 40, 7, 1.6)); im['ribs'] = png(ribs()); im['plate'] = jpg(plate(name, small).resize((256, 128), Image.LANCZOS))
    M = b.material
    def kit(name, col, rough, metal=0.0): KIT[name] = (col, rough, metal); M(name, col=col, rough=rough, metal=metal, kit=True)
    M('Sabre_Paint', col='#740b17', rough=.24, metal=.60, coat=1.0, coat_rough=.02)
    M('Sabre_BlackPlastic', col='#17181a', rough=.62, normal='pebble', tile=.05, bump=.5)
    M('Sabre_GlossBlack', col='#08080a', rough=.05)
    kit('Sabre_Jamb', '#2a070c', .6); kit('Sabre_Void', '#050506', .9); kit('Sabre_GrilleBlack', '#111214', .34, .1); kit('Sabre_Satin', '#8e9196', .28, 1.0); kit('Sabre_Chrome', '#d8d9dc', .08, 1.0)
    kit('Sabre_LampBlack', '#0b0b0d', .30); kit('Sabre_LampChrome', '#c4c8cf', .14, 1.0); kit('Sabre_LampRibs', '#d9dde4', .22, .6); kit('Sabre_RimInner', '#2a2b2e', .45, .7); kit('Sabre_Caliper', '#8d9094', .38, .75); kit('Sabre_Liner', '#0d0d0e', .92); kit('Sabre_MarkWhite', '#d6d8db', .5); kit('Sabre_MarkRed', '#d01a1e', .5); kit('Sabre_MarkBlue', '#2f7fd0', .5)
    M('Sabre_Glass', col='#0c1012', rough=.02, alpha=.30); M('Sabre_LensClear', col='#e8edf2', rough=.03, alpha=.14); M('Sabre_LensRed', col='#c4090f', rough=.04, alpha=.50)
    for nm, col, em, p in (('HeadBeam', '#eef3ff', '#e8f0ff', 2.2), ('FogBeam', '#9aa3ad', '#eef2ff', .02), ('DRL', '#ffffff', '#eef4ff', 7.0), ('Indicator_L', '#d9690c', '#ff7a08', .15), ('Indicator_R', '#d9690c', '#ff7a08', .15), ('TailLight', '#b00a0a', '#ff1408', 2.2), ('BrakeLight', '#c2141a', '#ff1206', .10), ('ReverseLight', '#e9ecef', '#f4f7ff', .05), ('HazardLight', '#d01a1e', '#ff2410', .4), ('DomeLight', '#d9d6cc', '#ffedcf', .02)): M('Sabre_' + nm, col=col, rough=.25, emit=em, power=p)
    M('Sabre_Reflector', col='#a30a0c', rough=.12)
    M('Sabre_Rim', col='#6d7178', rough=.22, metal=.95)
    M('Sabre_Tyre', col='#ffffff', map='tyre', normal='tyre_n', rough=.84, bump=1.0); M('Sabre_Disc', col='#8a8b8e', rough=.36, metal=1.0)
    for s in 'LRC': M('Sabre_Mirror_' + s, col='#aeb4ba', rough=.03, metal=1.0)
    M('Sabre_Plate', col='#ffffff', map='plate', rough=.4)


# ---------------------------------------------------------------- the cabin's pictures
def dial(kind, n=512):
    """A meter face, laid out as the real ones: 0 at nine o'clock, the end at five, white marks lit from inside, and a small
    second scale low on the left (heat on the revs, fuel on the speed)."""
    k = 2; N = n * k; im = Image.new('RGB', (N, N), '#070708'); d = ImageDraw.Draw(im); c = N / 2; R = N / 2
    top, step, sub, red = (8, 1, 5, 6.1) if kind == 'rpm' else (280, 20, 2, None)
    ang = lambda v: np.radians(180 - 240 * v / top); pt = lambda a, r, o=(0, 0): (c + (np.cos(a) * r + o[0]) * R, c - (np.sin(a) * r + o[1]) * R)
    ring = lambda r, col, w, o=(0, 0): d.ellipse((*pt(np.pi, 0, (o[0] - r, o[1] + r)), *pt(0, 0, (o[0] + r, o[1] - r))), outline=col, width=int(w * k))
    ring(.985, '#26262b', 3); ring(.60, '#101014', 3); f = font(40)
    if red: d.arc((c - R * .955, c - R * .955, c + R * .955, c + R * .955), -np.degrees(ang(red)), -np.degrees(ang(top)), fill='#d3141a', width=int(15 * k))
    for i in range(int(top / step) * sub + 1):
        v = i * step / sub; big = i % sub == 0; a = ang(v); hot = red and v >= red; d.line([pt(a, .955), pt(a, .840 if big else .895)], fill='#ff3a34' if hot else '#f4f5f7', width=int((6 if big else 2.4) * k))
        if big:
            s = str(int(round(v))); f = font(int((60 if kind == 'rpm' else 32) * k)); w = d.textlength(s, f); x, y = pt(a, .70 if kind == 'rpm' else .715); d.text((x - w / 2, y - f.size * .58), s, '#ff5a52' if hot else '#ffffff', f)
    if kind == 'speed':                       # miles inside, small and grey
        for m_ in range(0, 175, 5):
            a = ang(m_ * 1.609344)
            if m_ * 1.609344 > 280: break
            d.line([pt(a, .575), pt(a, .545 if m_ % 20 else .52)], fill='#8d9098', width=int(1.6 * k))
            if m_ % 40 == 0: s = str(m_); f = font(19 * k, 'Regular'); x, y = pt(a, .455); d.text((x - d.textlength(s, f) / 2, y - f.size * .58), s, '#a4a7ae', f)
    s, y = ('x1000 r/min', .30) if kind == 'rpm' else ('km/h', .30); f = font(23 * k, 'Regular'); d.text((c - d.textlength(s, f) / 2, c - R * y - f.size * .5), s, '#b9bcc3', f)
    # the small scale: from C (or E) low on the right to H (or F) up on the left
    o = (-.40, -.50); lo, hi = ('C', 'H') if kind == 'rpm' else ('E', 'F'); at = lambda t: np.radians(300 - 150 * t)
    d.arc((*pt(0, 0, (o[0] - .27, o[1] + .27)), *pt(0, 0, (o[0] + .27, o[1] - .27))), 360 - 300, 360 - 150, fill='#e9eaec', width=int(3 * k))
    for i in range(5): t = i / 4; d.line([pt(at(t), .285, o), pt(at(t), .215 if i % 2 == 0 else .245, o)], fill='#ff3a34' if (i == 0 and kind == 'speed') or (i == 4 and kind == 'rpm') else '#f4f5f7', width=int((5 if i % 4 == 0 else 3) * k))
    for s, t in ((lo, -.10), (hi, 1.10)): f = font(28 * k); x, y = pt(at(t), .30 if s in 'CE' else .33, o); d.text((x - d.textlength(s, f) / 2, y - f.size * .58), s, '#ffffff', f)
    return im.resize((n, n), Image.LANCZOS)


def gear_cap(n=128):
    im = Image.new('RGB', (n * 4, n * 4), '#0c0c0d'); d = ImageDraw.Draw(im); N = n * 4; xs = [.26, .42, .58, .74]; t, b = .34, .66; q = lambda x, y: (x * N, y * N); w = 11
    for x in xs[:3]: d.line([q(x, t), q(x, b)], fill='#e9eaec', width=w)
    d.line([q(xs[0], .5), q(xs[3], .5)], fill='#e9eaec', width=w); d.line([q(xs[3], .5), q(xs[3], b)], fill='#e9eaec', width=w); f = font(74)
    for s, x, y in (('1', 0, .20), ('3', 1, .20), ('5', 2, .20), ('2', 0, .80), ('4', 1, .80), ('6', 2, .80), ('R', 3, .80)): d.text((xs[x] * N - d.textlength(s, f) / 2, y * N - 46), s, '#ffffff', f)
    return im.resize((n, n), Image.LANCZOS)


def cabin_materials(b):
    im = b.images; M = b.material
    im['dial_rpm'] = jpg(dial('rpm'), 92); im['dial_speed'] = jpg(dial('speed'), 92); im['gearcap'] = jpg(gear_cap(), 92); im['fuzz'] = png(fuzz())
    M('Sabre_Leather', col='#2b2b2e', rough=.52, normal='grain', tile=.045, bump=.45); M('Sabre_CabinPlastic', col='#232327', rough=.66, normal='pebble', tile=.04, bump=.35)
    M('Sabre_Suede', col='#3d3e44', rough=.96, normal='fuzz', tile=.05, bump=.8); M('Sabre_Headliner', col='#77787c', rough=.97, normal='fuzz', tile=.05, bump=.7); M('Sabre_Carpet', col='#242427', rough=1.0, normal='fuzz', tile=.03, bump=1.4)
    im['carbon'] = png(weave(128, 8)); M('Sabre_Carbon', col='#17181b', rough=.34, normal='carbon', tile=.020, bump=.9); M('Sabre_SuedeDark', col='#26272b', rough=.96, normal='fuzz', tile=.05, bump=.8); M('Sabre_Stitch', col='#c01a26', rough=.7)
    for k in ('Rpm', 'Speed'): M('Sabre_Dial' + k, col='#060607', rough=.35, emit='#ffffff', emap='dial_' + k.lower(), power=.55)
    M('Sabre_GearCap', col='#1a1a1c', rough=.3, emit='#ffffff', emap='gearcap', power=.35); M('Sabre_Needle', col='#ff2a18', rough=.4, emit='#ff2410', power=1.6)
    M('Sabre_ScreenMeters', col='#050608', rough=.12, emit='#ffffff', power=1.0); M('Sabre_ScreenCentre', col='#050608', rough=.10, emit='#ffffff', power=1.0)
