# Cuts and mixes the game's crash sounds out of real recordings, the way a game studio does: a few layers each, in time, pressed together, all of one weight as loud as each other.
# Every recording is CC0 (public domain); each one's page and author are in sound/files/crash/SOURCES.md. The recordings themselves are not in the repository.
#   python3 tools/sound/make_crash.py folder_of_recordings sound/files/crash        needs numpy and scipy; the folder holds one 48 kHz wav for each name used below
import os, sys
import numpy as np, scipy.signal as ss, scipy.io.wavfile as wf

SRC, OUT, SR = sys.argv[1], sys.argv[2], 48000
CACHE = {}


def load(name):
    if name not in CACHE:
        sr, x = wf.read(f'{SRC}/{name}.wav'); x = x.astype(np.float64) / 32768; x = x.mean(1) if x.ndim > 1 else x; CACHE[name] = x if sr == SR else ss.resample_poly(x, SR, sr)
    return CACHE[name]


def cut(name, a, b, gain=1.0, rate=1.0, at=0.0, pan=0.0, hp=0, lp=0, fade=0.12):
    """from second a to b of a recording, loudest tenth of a second = gain, played at `rate`, `at` seconds into the sound"""
    x = load(name)[int(a * SR):int(b * SR)].copy()
    if rate != 1: x = np.interp(np.arange(0, len(x) - 1, rate), np.arange(len(x)), x)
    if hp: x = ss.sosfilt(ss.butter(2, hp, 'hp', fs=SR, output='sos'), x)
    if lp: x = ss.sosfilt(ss.butter(2, lp, 'lp', fs=SR, output='sos'), x)
    n = min(int(fade * SR), len(x) // 2); x[-n:] *= np.cos(np.linspace(0, np.pi / 2, n)) ** 2; k = 48; x[:k] *= np.linspace(0, 1, k)
    e = np.sqrt(np.convolve(x * x, np.ones(2400) / 2400, 'same').max()); return x * gain / (e + 1e-9), at, pan


def mix(layers, long, press=1.6, stereo=True):
    y = np.zeros((int(long * SR), 2))
    for x, at, pan in layers:
        i = int(at * SR); n = min(len(x), len(y) - i); p = (pan + 1) * np.pi / 4; y[i:i + n, 0] += x[:n] * np.cos(p) * 1.414; y[i:i + n, 1] += x[:n] * np.sin(p) * 1.414
    y /= np.sqrt(np.convolve((y ** 2).mean(1), np.ones(2400) / 2400, 'same').max()) + 1e-9      # loudest twentieth of a second: 1
    d = y * press; y = d / (1 + np.abs(d) ** 1.6) ** (1 / 1.6)                                     # pressed: a hit louder than a microphone takes
    y = ss.sosfilt(ss.butter(2, 35, 'hp', fs=SR, output='sos'), y, axis=0); n = int(min(0.35, long * 0.3) * SR); y[-n:] *= (np.cos(np.linspace(0, np.pi / 2, n)) ** 2)[:, None]
    return y if stereo else y.mean(1, keepdims=True)


# EXT, INT: a real car hitting a real car, from beside it and from inside. BUS: a school bus crushed. HOOD: a real hood slammed. FOLEY: film sound of crunching car metal
EXT, INT, DESIGN, GLASSY, FOLEY, HOOD, PANE = '346299', '346300', '237375', '592388', '675475', '329516', '806423'
C = {
    # a hard crash: the bang, the crunch under it, glass and pieces coming down after it (the gains were set with tools/sound/ear.py: a crash, not a gunshot)
    'heavy1': mix([cut(DESIGN, 0.425, 3.6, 1.0), cut(EXT, 3.655, 5.6, 0.45, pan=-0.25), cut('crush_02', 0.33, 1.25, 0.6, at=0.02, pan=0.35), cut('crush_01', 0.39, 1.5, 0.2, at=0.35, pan=-0.3), cut(HOOD, 0.25, 1.1, 0.5, rate=0.62)], 2.9, 0.94),
    'heavy2': mix([cut(EXT, 3.655, 6.4, 0.40, rate=0.94), cut(GLASSY, 0.0, 2.1, 0.36, rate=0.9, pan=0.3, fade=1.4), cut('crush_04', 0.02, 1.2, 0.86, pan=-0.35), cut('glass_02', 0.0, 1.75, 0.53, rate=0.9, at=0.10, pan=0.2), cut(DESIGN, 0.425, 3.6, 0.68, rate=1.12), cut(HOOD, 0.25, 1.1, 0.53, rate=0.7)], 2.8, 1.04),
    'heavy3': mix([cut(DESIGN, 0.425, 3.6, 0.93, rate=0.86, pan=0.2), cut(FOLEY, 3.84, 4.9, 0.32, pan=-0.3), cut(INT, 3.645, 6.3, 0.35), cut('crush_03', 0.10, 1.25, 0.79, at=0.05, pan=0.3), cut(PANE, 0.02, 1.7, 0.49, at=0.10, pan=-0.4), cut(HOOD, 0.25, 1.1, 0.34, rate=0.66)], 3.0, 0.99),
    'heavy4': mix([cut(EXT, 3.655, 6.0, 0.42, rate=1.05, pan=0.2), cut('crush_01', 0.39, 1.5, 0.90, pan=-0.25), cut(DESIGN, 0.425, 3.4, 0.45, rate=1.04, at=0.02, pan=0.3), cut('glass_03', 0.0, 1.85, 0.44, rate=0.85, at=0.12, pan=-0.3), cut(HOOD, 0.25, 1.1, 0.71, rate=0.58)], 2.8, 0.99),
    # a good knock: metal folds, little falls
    'mid1': mix([cut('crush_04', 0.02, 1.2, 1.03, pan=-0.2), cut(HOOD, 0.25, 1.0, 0.28, rate=0.8), cut(EXT, 3.655, 4.6, 0.41, pan=0.2, fade=0.6), cut(DESIGN, 0.425, 1.6, 0.55, pan=0.2, fade=0.6)], 1.3, 0.8),
    'mid2': mix([cut('body_02', 0.08, 0.8, 0.77, pan=0.2), cut(INT, 3.645, 4.7, 0.71, fade=0.7), cut('crush_02', 0.33, 1.2, 0.8, at=0.02, pan=-0.3), cut(DESIGN, 0.425, 1.6, 0.59, rate=0.9, fade=0.6)], 1.3, 0.86),
    'mid3': mix([cut('crush_03', 0.10, 1.2, 0.74, rate=0.94), cut(EXT, 3.655, 4.7, 0.32, rate=1.06, pan=-0.2, fade=0.7), cut(FOLEY, 1.38, 2.2, 0.53, at=0.05, pan=0.35), cut('crush_02', 0.33, 1.2, 0.77, rate=1.1, at=0.06, pan=0.2), cut(HOOD, 0.25, 1.0, 0.45, rate=0.75)], 1.3, 1.2),
    'mid4': mix([cut('body_01', 0.14, 0.9, 0.65), cut('crush_01', 0.39, 1.45, 0.61, at=0.02, pan=0.3), cut(HOOD, 0.25, 1.0, 0.38, rate=0.72, pan=-0.2), cut(DESIGN, 0.425, 1.6, 0.64, rate=1.1, pan=-0.2, fade=0.6)], 1.3, 0.88),
    # a bump: one panel, one thud
    'light1': mix([cut('body_01', 0.14, 0.7, 1.0), cut(HOOD, 0.25, 0.7, 0.5, rate=0.9)], 0.6, 1.2, False),
    'light2': mix([cut('385940', 0.14, 0.75, 1.0), cut('body_01', 0.14, 0.6, 0.6, rate=0.85)], 0.6, 1.2, False),
    'light3': mix([cut(HOOD, 0.13, 0.8, 1.0), cut('plastic_03', 0.0, 0.6, 0.4)], 0.65, 1.2, False),
    'light4': mix([cut('body_01', 0.14, 0.7, 0.8, rate=1.15), cut('385940', 0.14, 0.7, 0.7, rate=0.85)], 0.6, 1.2, False),
    # laid over the crash by what was hit
    'rail1': mix([cut('rail_02', 0.02, 1.4, 1.0)], 1.35, 1.2, False), 'rail2': mix([cut('drop_04', 0.02, 1.2, 1.0, rate=0.8), cut('rail_02', 0.80, 1.4, 0.4, at=0.25)], 1.35, 1.2, False), 'rail3': mix([cut('drop_02', 0.10, 1.2, 1.0, rate=0.78)], 1.3, 1.2, False),
    'wood1': mix([cut('wood_02', 0.02, 0.6, 1.0), cut('wood_03', 0.02, 0.9, 0.7, at=0.03)], 0.95, 1.2, False), 'wood2': mix([cut('wood_03', 0.02, 0.95, 1.0, rate=0.8), cut('wood_04', 0.02, 1.0, 0.7)], 1.1, 1.2, False), 'wood3': mix([cut('wood_02', 0.61, 1.0, 0.9), cut('wood_03', 0.02, 0.9, 0.8, rate=1.15, at=0.02)], 0.9, 1.2, False),
    'stone1': mix([cut('stone_04', 0.02, 0.6, 1.0, rate=0.8), cut('stone_02', 0.0, 0.7, 0.35, at=0.22), cut('stone_01', 0.0, 0.7, 0.2, at=0.45, rate=1.2)], 1.1, 1.2, False), 'stone2': mix([cut('stone_03', 0.0, 0.8, 1.0, rate=0.8), cut('stone_04', 0.02, 0.6, 0.35, at=0.18, rate=1.1), cut('stone_02', 0.0, 0.7, 0.2, at=0.5)], 1.1, 1.2, False),
    # what breaks and what falls
    'glass1': mix([cut('glass_02', 0.0, 1.75, 1.0)], 1.7, 1.0, False), 'glass2': mix([cut('glass_03', 0.0, 1.85, 1.0)], 1.8, 1.0, False), 'crack1': mix([cut(PANE, 0.02, 0.35, 1.0, hp=300)], 0.35, 1.0, False),
    'metal1': mix([cut('drop_02', 0.10, 0.9, 1.0)], 0.8, 1.0, False), 'metal2': mix([cut('drop_04', 0.02, 0.9, 1.0)], 0.85, 1.0, False), 'metal3': mix([cut('body_01', 0.14, 0.8, 0.9, rate=1.2), cut('rail_02', 0.80, 1.3, 0.6)], 0.6, 1.0, False),
    'plastic1': mix([cut('plastic_02', 0.0, 0.7, 1.0)], 0.6, 1.0, False), 'plastic2': mix([cut('plastic_03', 0.0, 0.75, 1.0)], 0.6, 1.0, False), 'plastic3': mix([cut('drop_03', 0.0, 0.52, 1.0)], 0.5, 1.0, False),
}
os.makedirs(OUT, exist_ok=True); total = 0
# every take of a set as loud as the others to the ear (its loudest tenth of a second, without the deep part a laptop can't play), the peak under 0.94
def ear(y): z = ss.sosfilt(ss.butter(2, 300, 'hp', fs=SR, output='sos'), y, axis=0); return np.sqrt(np.convolve((z ** 2).mean(1), np.ones(4800) / 4800, 'same').max())


SET = {}
for name, y in C.items(): SET.setdefault(name.rstrip('0123456789'), []).append(0.94 / np.abs(y).max() * ear(y))
for name, y in C.items():
    y = y * min(SET[name.rstrip('0123456789')]) / ear(y); wf.write(f'{OUT}/{name}.wav', SR, np.round((y if y.shape[1] > 1 else y[:, 0]) * 32767).astype(np.int16)); total += os.path.getsize(f'{OUT}/{name}.wav')
print(len(C), 'sounds,', round(total / 1e6, 1), 'MB')
