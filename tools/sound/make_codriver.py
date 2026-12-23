# Speaks the co-driver's calls (sound/files/codriver/) with an open voice model and cuts them into one file for each call.
# The model is Kokoro-82M, voice af_heart, both Apache-2.0: sound/files/codriver/SOURCES.md says where it is from and why its voice may be used in a public game.
# Own recordings need none of this: put them in a folder with a voice.json of the same form (SOUND_NOTES.md, "The co-driver").
#   python3 tools/sound/make_codriver.py kokoro_fp32.onnx af_heart.bin sound/files/codriver        needs numpy, scipy, onnx and onnxruntime
import json, os, sys
import numpy as np, onnx, onnxruntime as ort, scipy.signal as ss, scipy.io.wavfile as wf

MODEL, VOICE, OUT, SR, HOP = sys.argv[1], sys.argv[2], sys.argv[3], 24000, 600
IDS = dict(zip('$;:,.!?', range(7))) | {'—': 9, '…': 10, ' ': 16, 'A': 24, 'I': 25, 'O': 31, 'ᵊ': 42, 'ɑ': 69, 'ɔ': 76, 'ə': 83, 'ɛ': 86, 'ɡ': 92, 'ɪ': 102, 'ŋ': 112, 'ɹ': 123, 'ɾ': 125, 'ʃ': 131, 'ʧ': 133, 'ʊ': 135, 'ʌ': 138, 'ˈ': 156, 'ˌ': 157, 'T': 36, 'æ': 72} | {c: 43 + i for i, c in enumerate('abcdef')} | {c: 50 + i for i, c in enumerate('hijklmnopqrstuvwxyz')}
SAY = {'left': 'lˈɛft', 'right': 'ɹˈIt', 'hairpin': 'hˈɛɹpˌɪn', 'sharp': 'ʃˈɑɹp', 'medium': 'mˈidiəm', 'easy': 'ˈizi', 'long': 'lˈɔŋ', 'into': 'ˌɪntu', 'tightens': 'tˈItᵊnz', 'over': 'ˌOvəɹ', 'crest': 'kɹˈɛst', 'onto': 'ˌɔntu', 'gravel': 'ɡɹˈævᵊl', 'water': 'wˈɔTəɹ', 'ahead': 'əhˈɛd'}
KINDS, WAYS = ['hairpin', 'sharp', 'medium', 'easy'], ['left', 'right']

# what is said in one breath: [name or None (said, not kept), words]. A call said among others sounds like someone talking; alone it falls flat.
LINES = [
    (1.0, '!', [('hairpin-left', 'hairpin left'), ('hairpin-right', 'hairpin right'), ('sharp-left', 'sharp left'), ('sharp-right', 'sharp right')]),
    (1.0, '!', [('medium-right', 'medium right'), ('medium-left', 'medium left'), ('easy-right', 'easy right'), ('easy-left', 'easy left')]),
    (0.94, '!', [('sharp-right', 'sharp right'), ('medium-left', 'medium left'), ('hairpin-right', 'hairpin right'), ('easy-left', 'easy left')]),
    (0.94, '!', [('easy-right', 'easy right'), ('hairpin-left', 'hairpin left'), ('medium-right', 'medium right'), ('sharp-left', 'sharp left')]),
    (0.98, '!', [('long-medium-left', 'long medium left'), ('long-easy-right', 'long easy right'), ('long-medium-right', 'long medium right'), ('long-easy-left', 'long easy left')]),
    (0.98, '!', [(None, 'sharp left,'), ('tightens', 'tightens'), (None, 'easy left,'), ('over-crest', 'over crest'), (None, 'easy left,'), ('onto-gravel', 'onto gravel')]),
    (0.96, '!', [('water', 'water ahead'), ('gravel', 'gravel ahead'), (None, 'easy left')]),
] + [(1.0, '!', [(None, f'{a} {w},'), (f'into-{k}-{v}', f'into {k} {v}')]) for k in KINDS for w, v in (WAYS, WAYS[::-1]) for a in ['medium' if k != 'medium' else 'sharp']]

m = onnx.load(MODEL); m.graph.output.append(onnx.helper.make_tensor_value_info('/encoder/Clip_output_0', onnx.TensorProto.FLOAT, None))      # (how long each sound lasts: where to cut)
S = ort.InferenceSession(m.SerializeToString(), providers=['CPUExecutionProvider']); STYLE = np.fromfile(VOICE, dtype=np.float32).reshape(-1, 1, 256)


def speak(text, speed):
    ids = [IDS[c] for c in text]; wav, dur = S.run([S.get_outputs()[0].name, '/encoder/Clip_output_0'], {S.get_inputs()[0].name: np.array([[0, *ids, 0]], np.int64), 'style': STYLE[len(ids)], 'speed': np.array([speed], np.float32)})
    assert np.isfinite(wav).all(); return wav.ravel().astype(np.float64), np.concatenate([[0], np.cumsum(dur.ravel())]) * HOP


def quietest(x, a, b):      # the best place to cut between two sounds
    a, b = max(0, int(a)), min(len(x) - 1, int(b)); n = 120
    if b - a < n: return a
    e = np.convolve(x[a:b] ** 2, np.ones(n), 'same'); return a + int(np.argmin(e))


def finish(x):      # an intercom's narrower sound (it stands clear of the engine), an even loudness, no clicks
    x = ss.sosfilt(ss.butter(2, [260, 7000], 'bp', fs=SR, output='sos'), np.pad(x, (240, 1200)))
    b, a = ss.iirpeak(3000, 0.6, fs=SR); x = x + 1.5 * ss.lfilter(b, a, x)
    e = np.sqrt(ss.sosfiltfilt(ss.butter(1, 14, fs=SR, output='sos'), x * x).clip(1e-9)); top = e.max(); x = x / np.maximum(e / top, 0.16) ** 0.45
    on = np.where(np.convolve(np.abs(x), np.ones(120) / 120, 'same') > 0.012 * np.abs(x).max())[0]; x = x[max(0, on[0] - 120):on[-1] + 480]
    x[:96] *= np.linspace(0, 1, 96); x[-480:] *= np.linspace(1, 0, 480) ** 2; loud = np.sqrt(np.mean(x[np.abs(x) > 0.05 * np.abs(x).max()] ** 2)); x = np.tanh(x / loud * 0.30 * 1.25) / 1.25; return x / max(1, np.abs(x).max() / 0.95)


clips, long = {}, {}
for speed, end, parts in LINES:
    text, at = '', []
    for name, words in parts:
        comma = words.endswith(','); ph = ' '.join(SAY[w] for w in words.rstrip(',').split()); at.append((name, len(text), len(text) + len(ph))); text += ph + (', ' if comma else end + ' ')
    wav, t = speak(text.strip(), speed)
    for name, i, j in at:
        if not name: continue
        # tokens are one later than letters (the model starts with a silent one); the cut falls in the quiet around the words
        a, b = t[i + 1], t[j + 1]; back = t[max(0, i - 1)] if i else 0; ahead = t[min(len(t) - 1, j + 3)]
        x = finish(wav[quietest(wav, back, a + 480):quietest(wav, b - 240, ahead)]); take = len(clips.setdefault(name, [])) + 1; f = f'{name}{"" if take == 1 else take}.wav'; clips[name].append(f); long[f] = round(len(x) / SR, 2)
        wf.write(f'{OUT}/{f}', 16000, (ss.resample_poly(x, 2, 3).clip(-1, 1) * 32767).astype(np.int16))
json.dump({'voice': 'Kokoro-82M af_heart', 'gain': 1, 'clips': dict(sorted(clips.items())), 'seconds': dict(sorted(long.items()))}, open(f'{OUT}/voice.json', 'w'), indent=1)
print(len(long), 'files,', round(sum(os.path.getsize(f'{OUT}/{f}') for f in long) / 1024), 'KB'); print(long)
