"""The films' sound: the game's own world and engines (film.mjs, sound), the spoken lines, a crowd made of the background voices, and small noises made here. python3 tools/film/mix.py <folder of the .f32> <folder of the dry lines> <out> [names]
Writes <name>.wav (48 kHz stereo) and <name>.json: the words with their seconds, for the game (story/film.js)."""
import json, os, subprocess, sys; import numpy as np; from scipy.signal import butter, sosfilt, fftconvolve, resample_poly
SND, DRY, OUT = sys.argv[1:4]; NAMES = sys.argv[4:]; SR = 48000; os.makedirs(OUT, exist_ok=True); here = os.path.dirname(os.path.abspath(__file__)); rng = np.random.default_rng(5)
SCRIPT = json.loads(subprocess.run(['node', '-e', "import('" + here + "/../../story/script.js').then((m)=>console.log(JSON.stringify(m.SCRIPT)))"], capture_output=True, text=True).stdout)
def load(f): return np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', f, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True).stdout, np.float32).astype(np.float64)
filt = lambda x, a, b=None, n=2, kind='band': sosfilt(butter(n, [a, b] if b else a, kind, fs=SR, output='sos'), x)
db = lambda d: 10 ** (d / 20)
def room(sec, bright=5000, seed=1, early=.02): r = np.random.default_rng(seed); n = int(sec * SR); t = np.arange(n) / SR; h = r.normal(0, 1, (n, 2)) * np.exp(-6.9 * t / sec)[:, None]; h = np.stack([filt(h[:, c], bright, kind='low') for c in (0, 1)], 1); h[:int(early * SR)] *= .15; return h / np.sqrt((h ** 2).sum(0))
OPEN, STREET, HALL, CABIN = room(.5, 3500, 1), room(.9, 4200, 2, .03), room(1.9, 3800, 3, .02), room(.12, 5000, 4, .002)
def put(M, x, at, pan=0, gain=0, wet=None, k=.12):      # mono x into the stereo M at `at` s
    i = int(at * SR); y = x * db(gain); a = (pan + 1) * np.pi / 4; s = np.stack([y * np.cos(a), y * np.sin(a)], 1) * 1.414
    if wet is not None: w = np.stack([fftconvolve(y, wet[:, c]) for c in (0, 1)], 1) * k; w[:len(s)] += s; s = w
    if i < 0: s = s[-i:]; i = 0
    e = min(len(M), i + len(s)); (M.__setitem__(slice(i, e), M[i:e] + s[:e - i]) if e > i else None)
def env(L, keys):      # [[t, dB], ...] -> gain at each sample
    t = np.arange(L) / SR; k = np.array(keys, float); return db(np.interp(t, k[:, 0], k[:, 1]))[:, None]
def shift(x, f): return resample_poly(x, 100, int(100 * f))
CR = [load(f'{DRY}/crowd_{i}.wav') for i in range(1, 7)]; talk, shout = [CR[0], CR[1], CR[5]], [CR[2], CR[3], CR[4]]
def crowd(L, many, wild, seed=1, wet=OPEN):      # people all round: every voice cut, turned a little higher or lower, and laid over the others
    r = np.random.default_rng(seed); M = np.zeros((L, 2)); T = L / SR
    for i in range(int(many * T)):
        src = shout if r.random() < wild else talk; x = src[r.integers(len(src))]; a = r.integers(0, max(1, len(x) - SR)); y = x[a:a + int(SR * r.uniform(.6, 2.2))].copy(); f = int(.05 * SR); y[:f] *= np.linspace(0, 1, f); y[-f:] *= np.linspace(1, 0, f); y = shift(y, r.uniform(.82, 1.22)); y = filt(y, 180, r.uniform(1800, 4500)); put(M, y, r.uniform(-1, T), r.uniform(-.9, .9), r.uniform(-16, -5), wet, .5)
    return M
def claps(L, rate, seed=2): r = np.random.default_rng(seed); M = np.zeros((L, 2)); T = L / SR; n = int(.03 * SR); [put(M, filt(r.normal(0, 1, n) * np.exp(-np.arange(n) / SR * 160), r.uniform(700, 1100), r.uniform(2200, 3400)), r.uniform(0, T), r.uniform(-.9, .9), r.uniform(-24, -10), OPEN, .4) for _ in range(int(rate * T))]; return M
def step(seed=0, hard=1): r = np.random.default_rng(seed); n = int(.09 * SR); t = np.arange(n) / SR; return filt(r.normal(0, 1, n), 120, 900 + 1400 * hard) * np.exp(-t * 60) * .6 + np.sin(2 * np.pi * 85 * t) * np.exp(-t * 45) * .25
def steps(M, a, b, every, gain, pan=0, wet=OPEN, hard=1): [put(M, step(i, hard), t, pan, gain + (i % 2) * -1.5, wet, .3) for i, t in enumerate(np.arange(a, b, every))]
def thud(f=70, d=.18, noise=.5): n = int(d * 3 * SR); t = np.arange(n) / SR; return (np.sin(2 * np.pi * f * t * (1 + .6 * np.exp(-t * 40))) * np.exp(-t / d * 3) + filt(rng.normal(0, 1, n), 200, 2500) * np.exp(-t * 45) * noise) * .6
def click(f=2400): n = int(.05 * SR); t = np.arange(n) / SR; return (np.sin(2 * np.pi * f * t) * .3 + rng.normal(0, .5, n)) * np.exp(-t * 260)
def cloth(d): n = int(d * SR); t = np.linspace(0, 1, n); return filt(rng.normal(0, 1, n), 700, 6500) * np.sin(np.pi * t) ** 1.5 * (.6 + .4 * np.sin(t * 60)) * .25
def hum(L, f=100, g=-46): t = np.arange(L) / SR; x = sum(np.sin(2 * np.pi * f * k * t) / k ** 1.4 for k in (1, 2, 3, 4)); return np.stack([x, x], 1) * db(g)
def tick(L, a, b, g): M = np.zeros((L, 2)); [put(M, filt(click(1900 if i % 2 else 2300), 900, 5000), t, .4, g, HALL, .8) for i, t in enumerate(np.arange(a, b, 1))]; return M
def breath(L, g): x = filt(rng.normal(0, 1, L), 150, 700); return np.stack([x, np.roll(x, 900)], 1) * db(g)
def kettle(d): n = int(d * SR); t = np.arange(n) / SR; return sum(np.sin(2 * np.pi * (500 + 180 * k + 60 * np.sin(t * (9 + k * 3))) * t) for k in range(5)) * filt(rng.normal(0, 1, n), 4, kind='low') * .6 + filt(rng.normal(0, 1, n), 900, 5000) * .04
WET = {'f_start': (OPEN, .10), 'f_call': (OPEN, .10), 'f_bridge': (OPEN, .10), 'f_hospital_drive': (CABIN, .30), 'f_hospital': (HALL, .28), 'f_secret': (OPEN, .10), 'f_gift': (OPEN, .12), 'f_arrive': (STREET, .20), 'f_end': (OPEN, .10)}
WHEN = {'f_start': [1.2, 4.8, '', 'The Ghumti Cup, last stage', 'घुम्ती कप, अन्तिम चरण'], 'f_gift': [.7, 3.7, '', 'Eighteen years after that day', 'त्यो दिनको अठार वर्षपछि']}      # words that nobody says
def film(name):
    J = json.load(open(f'{SND}/{name}.json')); L = int(J['length'] * SR); f = f'{SND}/{name}.f32'; W = np.fromfile(f, np.float32).reshape(-1, 2).astype(np.float64)[:L] if os.path.exists(f) else np.zeros((L, 2)); W = np.concatenate([W, np.zeros((L - len(W), 2))]); X = np.zeros((L, 2)); said = J['said']; wet, k = WET[name]
    lines = sorted((t, i) for i, t in said.items()); V = np.zeros((L, 2)); duck = np.zeros(L); cues = []
    for t, i in lines:
        s, n = i.rsplit('_', 1); who, ne, en = SCRIPT[s][int(n) - 1][:3]; x = load(f'{DRY}/{i}.wav'); far = {'speaker': -3}.get(who, 0); put(V, x, t, 0, 2.5 + far, wet, k); a, b = int((t - .12) * SR), int((t + len(x) / SR + .15) * SR); duck[max(0, a):b] = 1; cues.append([round(max(0, t - .08), 2), round(t + max(len(x) / SR + .45, .9 + .045 * len(en)), 2), who, en, ne])
    if name in WHEN: cues.insert(0, WHEN[name])
    for c, d in zip(cues, cues[1:]): c[1] = min(c[1], d[0] - .04)
    s = np.exp(-np.arange(int(.25 * SR)) / (.07 * SR)); duck = fftconvolve(duck, s / s.sum())[:L]; bed = {'f_start': [[0, 0], [6.2, 0], [7.2, -9], [41, -9], [47, -3], [49, 2], [56, 0]], 'f_call': [[0, 0], [99, 0]], 'f_bridge': [[0, 0], [99, 0]], 'f_hospital_drive': [[0, -2], [5.4, -5], [26, -5], [27, -1], [30, -4], [31.4, -30]], 'f_end': [[0, 0], [13, -3], [15, -6], [44, -6], [46, 0], [54, -6], [56, -40]]}.get(name, [[0, 0], [99, 0]]); X += W * env(L, bed)
    c = lambda many, wild, keys, seed=1, wet=OPEN: X.__iadd__(crowd(L, many, wild, seed, wet) * env(L, keys))
    if name == 'f_start': c(5, .12, [[0, -8], [56, -8]]); c(9, .9, [[0, -60], [1.6, -14], [2.6, -4], [6, -26], [7, -60], [47, -60], [49.4, -8], [50.4, 0], [54, -8], [55.5, -26]], 2); X += claps(L, 40) * env(L, [[0, -60], [2, -8], [5, -16], [7, -60], [49, -60], [50.5, -5], [55.5, -14]]); steps(X, 13.6, 16.6, .42, -14); put(X, thud(90, .12, .8), 46.1, .2, -6, OPEN, .2); put(X, cloth(.35), 49.7, .1, -6)
    if name == 'f_call': c(4, .3, [[0, -10], [8, -6], [18, -10]]); c(9, .95, [[0, -60], [7.6, -14], [8.9, 0], [10.6, -6], [13, -16], [17.6, -26]], 2); X += claps(L, 26) * env(L, [[0, -60], [9.4, -60], [10.2, -9], [13, -18], [14.4, -40]])
    if name == 'f_bridge': c(5, .3, [[0, -12], [6, -6], [9, -3], [10, -22], [17, -22], [21, -12], [33, -14], [38, -18]]); c(9, .95, [[0, -60], [3.5, -12], [6.5, -2], [8.8, 0], [10.2, -24], [20, -60]], 2)
    if name == 'f_hospital_drive': c(5, .5, [[0, -10], [5, -8], [5.4, -60], [32, -60]])
    if name == 'f_hospital':
        X += breath(L, -44) + hum(L) + tick(L, 0, 51, -26) * env(L, [[0, -8], [8.3, -4], [9, 2], [51, 2]]); steps(X, .2, 9.6, .52, -13, 0, HALL, .9); put(X, click(1500), 8.26, .3, -7, HALL, .6); rad = np.stack([filt(rng.normal(0, 1, L), 700, 3200)] * 2, 1) * db(-46) * env(L, [[0, 0], [8.24, 0], [8.27, -90], [99, -90]]); X += rad; c(1.2, 0, [[0, -26], [8, -28], [16, -34], [21, -60]], 3, HALL); put(X, thud(60, .22, .3), 14.9, 0, -14, HALL, .5); put(X, click(900), 25.18, 0, -6, HALL, .8); put(X, thud(55, .3, .5), 26.95, 0, -4, HALL, .9); steps(X, 27.4, 30.2, .50, -14, 0, HALL, .6); steps(X, 28.1, 29.6, .42, -10, 0, HALL, .9); put(X, cloth(.5), 35.8, .1, -16, HALL, .3); put(X, cloth(.7), 39.6, 0, -14, HALL, .3); put(X, thud(55, .3, .4), 32.4, 0, -16, HALL, .9)
    if name == 'f_secret': steps(X, 20.2, 22.0, .5, -20); cut = [[0, -60], [22.0, -60], [22.4, -10], [28.4, -10], [31, -26], [33.8, -30], [44, -28], [47.5, -12], [53, -16]]; X *= db(5); c(5, .1, [[t, g + 5] for t, g in cut], 1, STREET); [put(X, click(700) * .8 + 0, t, .2, -16, STREET, .4) for t in (23.2, 24.6, 26.9, 49.1)]; put(X, filt(kettle(2.4), 500, 5000), 22.8, .3, -24, STREET, .3); steps(X, 47.3, 52.6, .5, -16, 0, STREET); put(X, cloth(.4), 28.2, .1, -22)
    if name == 'f_gift': [put(X, click(3100) * .8, t, -.2, -13, OPEN, .4) for t in (1.3, 2.1, 2.4, 5.6, 6.1)]; steps(X, 12.0, 17.6, .55, -14); put(X, cloth(1.7), 19.1, -.2, 5, OPEN, .3); c(5, .9, [[0, -60], [19.6, -60], [20.8, -7], [24, -14], [27, -30], [32, -60], [56, -60], [57, -14], [60, -20]]); X += claps(L, 24) * env(L, [[0, -60], [20.6, -60], [21.4, -10], [24.5, -22], [26, -60], [56, -60], [57, -12], [60, -20]]); steps(X, 28.4, 30.8, .36, -13); put(X, click(4200), 51.7, 0, -14); put(X, cloth(.6), 56.3, 0, -10)
    if name == 'f_arrive': c(4, .15, [[0, -12], [21, -12]], 1, STREET); c(6, .9, [[0, -60], [2.8, -10], [4.5, -4], [7.4, -14], [9, -40], [17, -40], [18, -14], [20.6, -20]], 2, STREET); put(X, thud(85, .14, .8), 7.9, -.1, -2, STREET, .3); steps(X, 8.1, 10.4, .5, -16, 0, STREET)
    if name == 'f_end': c(5, .4, [[0, -12], [3, -4], [14, -14], [20, -24], [30, -28], [44, -24], [56, -30]]); c(10, .95, [[0, -40], [3.6, -10], [4.9, 1], [8, -3], [13, -10], [18, -24], [31, -24], [32, -12], [35, -26], [56, -60]], 2); X += claps(L, 45) * env(L, [[0, -60], [4.4, -20], [5.4, -5], [12, -10], [18, -26], [30.8, -40], [32.5, -10], [35, -22], [37, -60]]); put(X, thud(85, .14, .8), 14.5, .1, -5, OPEN, .3); steps(X, 14.7, 20, .30, -18); steps(X, 22.1, 24.9, .52, -13); steps(X, 23.5, 26.2, .6, -16); put(X, cloth(.6), 31.1, 0, -10); put(X, thud(85, .14, .8), 44.8, .1, -8, OPEN, .3)
    X *= (1 - .52 * duck)[:, None]; M = X + V; fade = np.ones(L); q = int(.25 * SR); fade[:q] = np.linspace(0, 1, q); q = int(.5 * SR); fade[-q:] = np.linspace(1, 0, q); M *= fade[:, None]; pk = np.abs(M).max(); M = np.tanh(M / .95) * .95; subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', '-c:a', 'pcm_s24le', f'{OUT}/{name}.wav'], input=M.astype(np.float32).tobytes(), check=True)
    json.dump({'length': J['length'], 'cues': cues}, open(f'{OUT}/{name}.json', 'w'), ensure_ascii=False, separators=(',', ':')); r = lambda x: round(20 * np.log10(np.sqrt((x ** 2).mean()) + 1e-9), 1); on = duck > .5; print(name, J['length'], 's; voices', r(V[on]) if on.any() else '', 'dB, the rest under them', r(X[on]) if on.any() else '', ', between them', r(X[~on]), ', peak', round(pk, 2))
for n in NAMES or list(WET): film(n)
