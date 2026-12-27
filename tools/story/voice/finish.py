"""Makes the game's voices of the cut lines: python3 tools/story/voice/finish.py <folder of cut.py> <story/voice> [folder for the dry ones, for the films]
All equally loud; whoever is on the telephone, on the race radio or on a loudspeaker sounds like it. Writes <scene>_<n>.mp3 (mono) and lengths.json."""
import json, os, subprocess, sys; import numpy as np; from scipy.signal import butter, sosfilt, sosfiltfilt, resample_poly
SRC, OUT, DRY = sys.argv[1], sys.argv[2], sys.argv[3] if len(sys.argv) > 3 else None; SR = 24000; here = os.path.dirname(os.path.abspath(__file__)); os.makedirs(OUT, exist_ok=True); (DRY and os.makedirs(DRY, exist_ok=True))
S = json.loads(subprocess.run(['node', '-e', "import('" + here + "/../../../story/script.js').then((m)=>console.log(JSON.stringify([m.SCRIPT,m.CROWD])))"], capture_output=True, text=True).stdout)
band = lambda x, a, b, n=4: sosfilt(butter(n, [a, b], 'band', fs=SR, output='sos'), x)
def loud(x, to=-19.):      # by its loudest half second of speech, peaks held back softly
    w = SR // 20; e = np.sqrt(np.convolve(x * x, np.ones(w) / w, 'same')); v = e[e > e.max() * .15]; g = 10 ** (to / 20) / max(1e-5, np.sqrt((v * v).mean())); y = x * g; return np.tanh(y / .9) * .9
def squash(x, k=.5):      # evens out loud and soft
    w = int(.03 * SR); e = np.sqrt(np.convolve(x * x, np.hanning(w) / np.hanning(w).sum(), 'same')) + 1e-4; r = np.sqrt((x * x).mean()) + 1e-4; return x * np.minimum(6, (r / np.maximum(e, r * .25)) ** k)
rng = np.random.default_rng(7)
def phone(x): x = squash(band(x, 340, 3300)); return np.tanh(x * 3 / (np.abs(x).max() + 1e-6)) * .5
def radio(x):
    n = int(.09 * SR); x = np.concatenate([np.zeros(n), x, np.zeros(n)]); x = squash(band(x, 480, 2900), .7); x = np.tanh(x * 5 / (np.abs(x).max() + 1e-6)) * .5; h = band(rng.normal(0, 1, len(x)), 700, 4200, 2) * .022; k = int(.012 * SR); h[:k] *= 6; h[-k:] *= 5; return x + h
def speaker(x, dry=.8):
    x = squash(band(x, 330, 3800), .5); x = np.tanh(x * 3 / (np.abs(x).max() + 1e-6)) * .5; y = np.zeros(len(x) + int(.55 * SR)); y[:len(x)] = x * dry
    for d, g in ((.11, .34), (.19, .22), (.31, .15), (.47, .08)): i = int(d * SR); y[i:i + len(x)] += sosfilt(butter(1, 2400, 'low', fs=SR, output='sos'), x) * g
    return y
small = lambda x: np.tanh(band(x, 420, 4200) * 4 / (np.abs(x).max() + 1e-6)) * .5
def way(k, who, how):
    if who == 'speaker': return speaker
    if who == 'radio': return small
    if 'race radio' in how or 'crackling' in how or (who == 'hari' and k in ('ride_kaji', 'f_bridge')) or (k in ('race_first', 'race_two') and who == 'tara' and 'radio' in how): return radio
    if (k.startswith('call_') and who != 'kriti') or 'phone' in how or (k in ('ride_kaji', 'ride_home') and who == 'maya'): return phone
    return None
def save(f, x): subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', *(['-c:a', 'pcm_s16le'] if f.endswith('.wav') else ['-ar', '44100', '-c:a', 'libmp3lame', '-b:a', '64k']), f], input=x.astype(np.float32).tobytes(), check=True)
L, none = {}, []
lines = [(f'{k}_{i + 1}', k, q) for k, v in S[0].items() for i, q in enumerate(v)] + [(f'crowd_{i + 1}', 'crowd', [q[0], q[1], '', q[2]]) for i, q in enumerate(S[1])]
for id, k, q in lines:
    f = f'{SRC}/{id}.s16'
    if not os.path.exists(f): none.append(id); continue
    x = np.fromfile(f, np.int16).astype(np.float64) / 32768; x = sosfiltfilt(butter(2, 70, 'high', fs=SR, output='sos'), x); how = q[3] if len(q) > 3 and q[3] else ''; x = loud(x, -21. if 'very quiet' in how else -19.); w = way(k, q[0], how); y = loud(w(x), -20.) if w else x
    if DRY: save(f'{DRY}/{id}.wav', y)
    if k == 'crowd' or k.startswith('f_'): continue      # (they are in the films' own sound)
    save(f'{OUT}/{id}.mp3', y); L[id] = round(len(y) / SR, 2)
json.dump(L, open(f'{OUT}/lengths.json', 'w'), separators=(',', ':')); print(len(L), 'lines for the game;', len(lines) - len(none), 'of', len(lines), 'recorded; none:', *none)
