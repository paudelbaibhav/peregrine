"""The best take of each line, made into the grandfather on his old cassettes: a little lower and slower, a small shake in the voice, and the tape round it.
python tools/story/voice/finish.py [takes folder] [out folder]. Runs after say.py on GitHub's computer; only what it writes is kept (story/voice/<id>.mp3, and lengths.json: s of each, for the words under it)."""
import json, os, sys
import numpy as np, soundfile as sf
SR = 24000; OLDER = 0.925     # he speaks this much lower and slower than the machine's man of forty
rng = np.random.default_rng(7)

def resample(x, at): return np.interp(at, np.arange(len(x)), x)      # (at: where in the old sound each new note is read)
def band(x, sr, lo, hi, soft=0.25):      # the tape's narrow ears: nothing under lo, little over hi
    F = np.fft.rfft(x); f = np.fft.rfftfreq(len(x), 1 / sr); f[0] = 1e-3
    return np.fft.irfft(F / np.sqrt(1 + (lo / f) ** 4) / np.sqrt(1 + (f / hi) ** 6), len(x))
def trim(x, sr):      # without the silence before and behind it, and no hole of more than 0.75 s in it
    h = int(sr * 0.02); e = np.array([np.sqrt(np.mean(x[i:i + h] ** 2)) for i in range(0, len(x) - h, h)]); loud = e > max(e.max() * 0.03, 1e-4)
    if not loud.any(): return x[:0]
    a, b = np.argmax(loud), len(loud) - np.argmax(loud[::-1]); keep = []; quiet = 0
    for i in range(max(0, a - 3), min(len(loud), b + 6)):
        quiet = 0 if loud[i] else quiet + 1
        if quiet * 0.02 < 0.75: keep.append(x[i * h:(i + 1) * h])
    return np.concatenate(keep)
def rate(x, sr, text): return len(text) / max(0.1, len(x) / sr)      # letters a second: a take that stumbles, repeats itself or stops early is far from the others

def age(x, sr, OLDER=OLDER):
    n = int(len(x) / OLDER * SR / sr); t = np.arange(n) / SR
    shake = 0.00075 * np.sin(2 * np.pi * 4.7 * t + 1.1 * np.sin(2 * np.pi * 0.31 * t))      # s: his voice trembles a little
    wow = 0.0011 * np.sin(2 * np.pi * 0.55 * t + 0.4) + 0.00006 * np.sin(2 * np.pi * 8.3 * t)      # s: and the cassette does not run quite evenly
    y = resample(x, np.clip((t * OLDER + shake + wow) * sr, 0, len(x) - 1)); y *= 1 + 0.10 * np.sin(2 * np.pi * 5.1 * t + 0.8 * np.sin(2 * np.pi * 0.4 * t))
    breath = band(rng.normal(size=n), SR, 1500, 5200); env = np.convolve(np.abs(y), np.ones(480) / 480, 'same'); return y + breath * env * 0.10
def tape(y):
    lead, tail = int(0.35 * SR), int(0.45 * SR); y = np.concatenate([np.zeros(lead), y, np.zeros(tail)]); y = band(y, SR, 170, 5200)
    y /= np.sqrt(np.mean(y[np.abs(y) > 0.02 * np.abs(y).max()] ** 2)) + 1e-9; y = np.tanh(y * 0.34) / 0.95      # (the tape is a little too full, as they always were)
    hiss = band(rng.normal(size=len(y)), SR, 400, 6500); y += hiss / hiss.std() * 0.0042
    for at, a in ((0.03, 0.16), (len(y) / SR - 0.10, 0.12)):      # the key goes down, the key comes up
        i = int(at * SR); k = np.arange(int(0.035 * SR)); y[i:i + len(k)] += a * np.exp(-k / (0.006 * SR)) * band(rng.normal(size=len(k)), SR, 300, 3500)
    f = int(0.02 * SR); y[:f] *= np.linspace(0, 1, f); y[-f:] *= np.linspace(1, 0, f); return np.clip(y / max(1, np.abs(y).max() / 0.95), -0.98, 0.98)

def phone(x, sr, speed):      # somebody on the telephone: higher or lower, and only what a telephone lets through
    n = int(len(x) / speed * SR / sr); y = resample(x, np.clip(np.arange(n) / SR * speed * sr, 0, len(x) - 1)); y = np.concatenate([np.zeros(int(0.12 * SR)), y, np.zeros(int(0.2 * SR))]); y = band(y, SR, 330, 3300)
    y /= np.sqrt(np.mean(y[np.abs(y) > 0.02 * np.abs(y).max()] ** 2)) + 1e-9; y = np.tanh(y * 0.32) / 0.95; hiss = band(rng.normal(size=len(y)), SR, 500, 3000); y += hiss / hiss.std() * 0.0025; f = int(0.03 * SR); y[:f] *= np.linspace(0, 1, f); y[-f:] *= np.linspace(1, 0, f); return np.clip(y / max(1, np.abs(y).max() / 0.95), -0.98, 0.98)

if __name__ == '__main__':
    src, out = (sys.argv[1:] + ['takes', 'story/voice'][len(sys.argv) - 1:])[:2]; os.makedirs(out, exist_ok=True)
    say = json.load(open('tools/story/voice/lines.json', encoding='utf8'))['say']; T = {}
    for name, line in say.items():
        text = line if isinstance(line, str) else line['text']; T[name] = []
        for k in range(20):
            p = f'{src}/{name}_{k}.wav'
            if not os.path.exists(p): continue
            x, sr = sf.read(p); x = x.mean(axis=1) if x.ndim > 1 else x; cut = trim(x, sr)
            if len(cut) > sr * 0.5: T[name].append((k, cut, sr, rate(cut, sr, text), float(np.abs(x).max())))
    every = [q[3] for L in T.values() for q in L]; usual = float(np.median(every)) if every else 12; book = {}; at = f'{out}/lengths.json'
    if os.path.exists(at): book = json.load(open(at))
    for name, L in T.items():
        if not L: print(name, 'has no take'); continue
        k, x, sr, r, top = min(L, key=lambda q: abs(np.log(q[3] / usual))); y = tape(age(x, sr)) if isinstance(say[name], str) else phone(x, sr, say[name]['speed']); sf.write(f'{out}/{name}.mp3', y.astype(np.float32), SR, format='MP3', subtype='MPEG_LAYER_III'); book[name] = round(len(y) / SR, 2)
        print(f'{name}: take {k} of {len(L)}, {book[name]} s, {r:.1f} letters a second (takes: ' + ', '.join(f'{q[3]:.1f}' for q in L) + f'), loudest {top:.2f}')
    json.dump(dict(sorted(book.items())), open(at, 'w'), indent=1); print('usual', round(usual, 1), 'letters a second')
