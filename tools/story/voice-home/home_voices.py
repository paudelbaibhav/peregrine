"""Speaks three Nepali lines with free voices that run at home, on the processor. No key, no account.
    python home_voices.py get a|b|c|d      fetch the files and check them against the checksum their site gives
    python home_voices.py say vits|meena|ngo|swar|vox [how many takes]
    python home_voices.py check            what a listener hears, speed, melody, and the best ones as small mp3 files
Everything stays in the folder this file is in. Set THREADS to use more of the processor (4 if not set), DEVICE=cuda to let vox use the graphics card."""
import csv, hashlib, importlib.util, json, os, re, subprocess, sys, time, unicodedata, urllib.request
HERE = os.path.dirname(os.path.abspath(__file__)); M = os.path.join(HERE, 'models'); T = os.path.join(HERE, 'takes'); N = int(os.environ.get('THREADS', 4))
HF = 'https://huggingface.co/%s/resolve/main/%s'; KEYS = ('OMP_NUM_THREADS', 'MKL_NUM_THREADS')
for k in KEYS: os.environ.setdefault(k, str(N))
SWAR = ['podvoices_ema.pt', 'vocab.txt', 'app/frontend/pron.py', 'app/data/pron_fixes.json'] + [f'presets/{p}/{f}' for p in ('aarav', 'maya') for f in ('voice.json', 'pieces/u00_000.wav', 'pieces/u01_000.wav', 'pieces/u02_000.wav', 'pieces/u03_000.wav', 'pieces/u04_000.wav')]
# folder, repository, files with the size they had on Dec 29, 2026 (0: not noted)
FILES = {'a': [('vits', 'paudelapil/nepali_tts', {'model.safetensors': 159142672, 'config.json': 291018, 'nepali_vits.py': 11933}),
               ('meena', 'santoshdahal/meena-large', {'meena-large.onnx': 354555198, 'meena.py': 7288}),
               ('kriti', 'Aarjan/swar', {'kriti_onnx/kriti_ctc.onnx': 493060284, 'kriti_onnx/kriti_melfb.npy': 82368, 'kriti_onnx/kriti_ne_vocab.json': 2698, 'app/pipeline/kriti_onnx.py': 3395})],
         'b': [('ngo', 'nepalgetonline/ngo-nepali-tts-v1', {'model.safetensors': 1811626544, 'speech_tokenizer/model.safetensors': 682293092, 'config.json': 4589, 'generation_config.json': 245, 'merges.txt': 1671839, 'vocab.json': 2776833, 'tokenizer_config.json': 7344, 'preprocessor_config.json': 127, 'speech_tokenizer/config.json': 2336, 'speech_tokenizer/configuration.json': 76, 'speech_tokenizer/preprocessor_config.json': 234, 'LICENSE': 11358, 'NOTICE': 3216})],
         'c': [('swar', 'Aarjan/swar', {f: {'podvoices_ema.pt': 1348550683, 'vocab.txt': 11283}.get(f, 0) for f in SWAR}), ('vocos', 'charactr/vocos-mel-24khz', {'pytorch_model.bin': 54365991, 'config.yaml': 461})],
         'd': [('vox', 'openbmb/VoxCPM2', {'model.safetensors': 4580080592, 'audiovae.pth': 376951122, 'config.json': 4336, 'tokenizer.json': 3676772, 'tokenizer_config.json': 5059, 'special_tokens_map.json': 1632}),
               ('voxne', 'ampixa/voxcpm2-nepali', {'adapters/run1_ivr_step3500/lora_weights.safetensors': 72397184, 'adapters/run1_ivr_step3500/lora_config.json': 514})]}
GOOGLE = 'https://raw.githubusercontent.com/paudelbaibhav/peregrine/claude/project-thread-v2zikj/tools/story/voice-test/takes/%s.flac'
# where the three lines sit in the two takes that Google spoke, in seconds
CUTS = {'p2': ('tidy', (2.85, 8.7), (14.55, 20.3), (26.35, 32.1)), 'q2': ('talk', (0, 7.8), (16.2, 26.1), (33.1, 39.1))}
# The lines, in two writings. A bar is a stop of about half a second, made by us, the voice never sees it.
LINES = {1: ('bikram', 'घर धितो राखेर हालेको पैसा थियो त्यो। टिमवाला त्यहीँ बसेर हेरिरहेको थियो।', 'घर, घरै धितो राखेर हालेको पैसा थियो त्यो। | अनि टिमवाला चाहिँ त्यहीँ बसेर हेरिराको थियो।'),
         2: ('bikram', 'केले तिर्छौ? | भैगो। अब मलाई फोन नगर।', 'तिर्छौ? केले तिर्छौ? | भो, भैगो, अब मलाई फोन सोन नगर।'),
         3: ('phulmaya', 'त्यो नानीको अगाडि यो कुरा नगर्नू है कसैले। आफ्नै कारणले हो भन्ठान्छे।', 'ए सुन त, त्यो नानीको अगाडि चाहिँ यो कुरा नगर्नू है कसैले, फेरि, मेरै कारणले हो भन्ठान्छे नि।')}
VOICES = {'vits': {'bikram': [('rasa_Male', 'plain'), ('rasa_Male', 'CONV'), ('rasa_Male', 'SAD')] + [('ivr_' + s, 'plain') for s in ('S4259338500382681', 'S4259311700374147', 'S4258147000367444', 'S4259279700316061')],
                   'phulmaya': [('rasa_Female', 'plain'), ('rasa_Female', 'CONV'), ('rasa_Female', 'ANGER')] + [('ivr_' + s, 'plain') for s in ('S4259447300361272', 'S4259408000357437', 'S4259031200302942')]},
          'meena': {'bikram': [], 'phulmaya': [('meena', 'plain')]},
          'ngo': {'bikram': [('nepal_male', 'plain')], 'phulmaya': [('nepal_female', 'plain')]},
          'swar': {'bikram': [('aarav', 'plain')], 'phulmaya': [('maya', 'plain')]},
          'vox': {w: [('person', 'acted'), ('described', 'acted'), ('untaught', 'acted')] for w in ('bikram', 'phulmaya')}}
# For vox: nobody's voice is copied. Each person is invented from these words, and each line gets its own mood.
WHO = {'bikram': 'A Nepali man in his late thirties, low rough voice', 'phulmaya': 'A Nepali woman in her fifties, low firm voice'}
MOOD = {1: 'tired and ashamed, talking slowly and quietly to a friend', 2: 'hurt and worn out, giving up, on the phone', 3: 'quiet, serious and worried, warning a neighbour'}
FIRST = 'हेर न, हिजो राति राम्रोसँग निदाउनै सकिनँ। के गर्ने, के नगर्ने, केही थाहा छैन।'      # what an invented person says first, so that the voice stays the same in every line

def load(path):
    s = importlib.util.spec_from_file_location(os.path.basename(path)[:-3], path); m = importlib.util.module_from_spec(s); s.loader.exec_module(m); return m
def sha(f):
    h = hashlib.sha256()
    with open(f, 'rb') as g:
        for b in iter(lambda: g.read(1 << 22), b''): h.update(b)
    return h.hexdigest()
class Stay(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *a): return None
def told(url):      # what the site itself says about a file: checksum (big files only), and the version of the repository
    try: h = urllib.request.build_opener(Stay).open(urllib.request.Request(url, method='HEAD'), timeout=60).headers
    except urllib.error.HTTPError as e:
        if e.code not in (301, 302, 303, 307, 308): raise
        h = e.headers
    t = (h.get('X-Linked-Etag') or '').strip('"'); return (t if re.fullmatch('[0-9a-f]{64}', t) else ''), h.get('X-Repo-Commit') or ''
def get(which):
    log = []; bad = 0
    for folder, repo, files in FILES[which]:
        for f, size in files.items():
            to = os.path.join(M, folder, *f.split('/')); os.makedirs(os.path.dirname(to), exist_ok=True); url = HF % (repo, f); want, commit = told(url)
            if not (os.path.exists(to) and (not want or sha(to) == want)):
                with urllib.request.urlopen(url, timeout=120) as r, open(to + '.part', 'wb') as g:
                    for b in iter(lambda: r.read(1 << 20), b''): g.write(b)
                os.replace(to + '.part', to)
            n = os.path.getsize(to); s = sha(to); note = ('checksum right' if s == want else 'CHECKSUM WRONG') if want else 'no checksum given'
            if size and size != n: note += ', SIZE CHANGED since Dec 29: %d' % size
            bad += 'WRONG' in note or 'CHANGED' in note; log.append([repo, f, n, s, commit, note]); print(folder, f, n, s[:12], note, flush=True)
    if which == 'a':
        for t in CUTS: to = os.path.join(M, t + '.flac'); urllib.request.urlretrieve(GOOGLE % t, to); print(t, os.path.getsize(to))
    with open(os.path.join(HERE, f'files-{which}.csv'), 'w', newline='', encoding='utf8') as g: csv.writer(g).writerows([['repository', 'file', 'bytes', 'sha256', 'version', 'check']] + log)
    sys.exit('STOP: %d files are not what we expected, see files-%s.csv' % (bad, which) if bad else 0)

def vits():
    import torch, espeakng_loader as e; from phonemizer.backend.espeak.wrapper import EspeakWrapper as W
    torch.set_num_threads(N); W.set_library(e.get_library_path())
    if hasattr(W, 'set_data_path'): W.set_data_path(e.get_data_path())
    else: W.data_path = e.get_data_path()
    v = load(os.path.join(M, 'vits', 'nepali_vits.py')).NepaliVits.from_pretrained(os.path.join(M, 'vits')); print('moods it knows:', v.styles)
    if v.phonemize(v.cfg['sample_texts']) != v.cfg['sample_phonemes']: sys.exit('STOP: the pronunciation helper differs from the one the voice learned with')
    def say(text, voice, mood, seed): return v.synthesize(text, speaker=voice, style=mood, seed=seed), v.sampling_rate
    return say
def meena():
    m = load(os.path.join(M, 'meena', 'meena.py')); v = m.Meena(os.path.join(M, 'meena', 'meena-large.onnx'), threads=N)
    return lambda text, voice, mood, seed: (v.synthesize(text), m.SAMPLE_RATE)
def ngo():
    import torch; from qwen_tts.inference.qwen3_tts_model import Qwen3TTSModel
    torch.set_num_threads(N); v = Qwen3TTSModel.from_pretrained(os.path.join(M, 'ngo'), device_map='cpu', dtype=torch.bfloat16)
    def say(text, voice, mood, seed):
        torch.manual_seed(seed); w, sr = v.generate_custom_voice(text=text, speaker=voice, language='Auto', temperature=.7, top_p=.9, top_k=50, repetition_penalty=1.05, max_new_tokens=512); return w[0], sr
    return say
def swar():
    import torch, f5_tts.infer.utils_infer as U; from f5_tts.api import F5TTS
    torch.set_num_threads(N); U.chunk_text = lambda text, max_chars=135: [text]; P = load(os.path.join(M, 'swar', 'app', 'frontend', 'pron.py'))
    v = F5TTS(model='F5TTS_Base', ckpt_file=os.path.join(M, 'swar', 'podvoices_ema.pt'), vocab_file=os.path.join(M, 'swar', 'vocab.txt'), vocoder_local_path=os.path.join(M, 'vocos'), device='cpu'); v.ema_model.float()
    tidy = lambda t: re.sub(r'\s+', ' ', unicodedata.normalize('NFC', t)).strip(); model = lambda t: P.nepal_accent(P.hold_final_schwa(P.apply_fixes(tidy(t))))
    pr = {p: json.load(open(os.path.join(M, 'swar', 'presets', p, 'voice.json'), encoding='utf8'))['prompts'] for p in ('aarav', 'maya')}
    def say(text, voice, mood, seed):
        q = pr[voice][seed % len(pr[voice])]; clip = os.path.join(M, 'swar', 'presets', voice, 'pieces', q['wav'].split('/')[-1]); g = model(text)
        w, sr, _ = v.infer(ref_file=clip, ref_text=tidy(q['text']), gen_text=g, nfe_step=16, cfg_strength=2., speed=q['speed'] * (.5 if len(g) < 15 else 1), seed=seed, show_info=lambda *a: None); return w, sr
    return say
def vox():      # person: an invented voice, kept from a first clip. described: invented anew for every take. untaught: the same without the Nepali lesson
    import torch, soundfile as sf; from voxcpm import VoxCPM; from voxcpm.model.voxcpm2 import LoRAConfig
    torch.set_num_threads(N); L = os.path.join(M, 'voxne', 'adapters', 'run1_ivr_step3500'); q = json.load(open(os.path.join(L, 'lora_config.json'), encoding='utf8'))['lora_config']
    v = VoxCPM(voxcpm_model_path=os.path.join(M, 'vox'), zipenhancer_model_path=None, enable_denoiser=False, optimize=False, device=os.environ.get('DEVICE', 'cpu'), lora_config=LoRAConfig(**q), lora_weights_path=L); sr = v.tts_model.sample_rate
    def make(text, words, seed, taught=True, clip=None): torch.manual_seed(seed); v.set_lora_enabled(taught); return v.generate(text=f'({words}){text}', reference_wav_path=clip, cfg_value=2., inference_timesteps=10)
    def say(text, voice, mood, seed):
        n, k = max(1, seed // 100), seed % 100; who = LINES[n][0]
        if voice != 'person': return make(text, WHO[who] + ', ' + MOOD[n], seed, voice == 'described'), sr
        clip = os.path.join(T, f'vox_first_{who}_{k}.wav')
        if not os.path.exists(clip): sf.write(clip, make(FIRST, WHO[who] + ', talking calmly', 7 + k), sr, subtype='PCM_16')
        return make(text, MOOD[n], seed, clip=clip), sr
    return say
def speak(tool, takes):
    import numpy as np, soundfile as sf
    os.makedirs(T, exist_ok=True); t = time.time(); say = globals()[tool](); print('ready after', round(time.time() - t, 1), 's'); say('नमस्ते, यो एउटा परीक्षण हो।', *next(v for V in VOICES[tool].values() for v in V), 0)
    all_s = all_t = 0; G = open(os.path.join(T, tool + '.jsonl'), 'w', encoding='utf8')
    for n, (who, *texts) in LINES.items():
        for way, text in zip(('tidy', 'talk'), texts):
            for voice, mood in VOICES[tool][who]:
                for k in range(takes):
                    name = f'{tool}_{n}_{way}_{voice}_{mood}_{k}.wav'
                    try:
                        t = time.time(); P = []
                        for part in ([text.replace('|', '…')] if tool == 'vox' else text.split('|')):
                            x, sr = say(part.strip(), voice, mood, 100 * n + k); P += [np.zeros(int(.35 * sr), np.float32), np.asarray(x, np.float32).reshape(-1)]
                        took = time.time() - t; x = np.concatenate(P[1:])
                        if not np.isfinite(x).all() or abs(x).max() < 1e-3: raise ValueError('silent or broken sound')
                    except Exception as e: print('FAILED', name, type(e).__name__, str(e)[:200], flush=True); continue
                    sf.write(os.path.join(T, name), np.clip(x, -1, 1), sr, subtype='PCM_16'); s = sum(len(p) for p in P[1::2]) / sr; all_s += s; all_t += took
                    G.write(json.dumps(dict(file=name, tool=tool, line=n, way=way, who=who, voice=voice, mood=mood, take=k, speech=round(s, 2), took=round(took, 2)), ensure_ascii=False) + '\n'); G.flush(); print(name, round(s, 2), 's in', round(took, 2), 's', flush=True)
    print(f'{tool}: {all_s:.0f} s of speech in {all_t:.0f} s, that is {all_s / max(all_t, .01):.2f} s of speech for each second of work, {N} threads')

FOLD = [('श', 'स'), ('ष', 'स'), ('ी', 'ि'), ('ई', 'इ'), ('ू', 'ु'), ('ऊ', 'उ'), ('ँ', 'ं'), ('व', 'ब'), ('ण', 'न'), ('ृ', '्रि'), ('\u200d', ''), ('\u200c', ''), ('\u093c', '')]
def fold(t):      # spellings that sound the same in Nepali count as the same
    t = unicodedata.normalize('NFC', t)
    for a, b in FOLD: t = t.replace(a, b)
    return re.sub(r'[^\u0900-\u0963]', '', re.sub(r'्(?=[\s,।?!.|]|$)', '', re.sub(r'[ङञनम]्(?=[क-ह])', 'ं', t)))
def off(a, b):
    a, b = fold(a), fold(b); r = list(range(len(b) + 1))
    for i, x in enumerate(a, 1):
        p, r[0] = r[0], i
        for j, y in enumerate(b, 1): p, r[j] = r[j], min(r[j] + 1, r[j - 1] + 1, p + (x != y))
    return r[-1] / max(1, len(a))
def syl(t):      # counts the vowels that are said, the last short one of a word is mostly silent
    n = 0
    for w in re.findall('[\u0900-\u0963]+', t):
        k = re.findall(r'[\u0904-\u0914]|[\u0915-\u0939]\u093c?(?!\u094d)[\u093e-\u094c]?', w); m = len(k)
        if m > 1 and re.fullmatch('[\u0915-\u0939]', k[-1]) and w.endswith(k[-1]) and w[-2] != '\u094d': m -= 1
        n += max(m, 1) if k else 0
    return n
def measure(x, sr, text):      # syllables a second while speaking, share of silence, how much the melody moves (semitones, in 2-second windows)
    import numpy as np, parselmouth
    s = parselmouth.Sound(x.astype(np.float64), sr).resample(16000); it = s.to_intensity(75, .005); I = it.values[0]; tt = it.xs(); on = I > np.percentile(I, 95) - 20
    a, b = tt[on][0], tt[on][-1]; m = on[(tt >= a) & (tt <= b)]; gaps = []; r = 0
    for q in m:
        if not q: r += 1
        else: gaps += [r * .005] if r * .005 >= .2 else []; r = 0
    d = b - a; p = s.to_pitch_ac(time_step=.01, pitch_floor=70, pitch_ceiling=450); q = p.selected_array['frequency']; tt = p.xs(); w = []
    for c in np.arange(tt[0], max(tt[0] + .01, tt[-1] - 1.4), 1.):
        z = q[(tt >= c) & (tt < c + 2)]; z = z[z > 0]
        if len(z) > 40: z = 12 * np.log2(z / np.median(z)); w.append(z[abs(z) < 9].std())
    return round(syl(text) / max(d - sum(gaps), .1), 2), round(sum(gaps) / d, 3), round(float(np.median(w)), 2) if w else None
def even(x, sr, to=-19.):      # trims the ends and makes every file equally loud
    import numpy as np; from scipy.signal import butter, sosfiltfilt
    x = sosfiltfilt(butter(2, 70, 'high', fs=sr, output='sos'), x.astype(np.float64)); w = sr // 20; e = np.sqrt(np.convolve(x * x, np.ones(w) / w, 'same')); i = np.nonzero(e > e.max() * .03)[0]
    x = x[max(0, i[0] - int(.05 * sr)): i[-1] + int(.12 * sr)]; f = int(.02 * sr); x[:f] *= np.linspace(0, 1, f); x[-f:] *= np.linspace(1, 0, f)
    e = np.sqrt(np.convolve(x * x, np.ones(w) / w, 'same')); v = e[e > e.max() * .15]; return np.tanh(x * 10 ** (to / 20) / max(1e-5, np.sqrt((v * v).mean())) / .9) * .9
def check():
    import numpy as np, soundfile as sf
    K = load(os.path.join(M, 'kriti', 'app', 'pipeline', 'kriti_onnx.py')).KritiONNX(os.path.join(M, 'kriti', 'kriti_onnx'), providers=['CPUExecutionProvider']); os.makedirs(T, exist_ok=True); R = []
    for t, (way, *C) in CUTS.items():      # Google's own lines first: they show how much the listener itself gets wrong
        x, sr = sf.read(os.path.join(M, t + '.flac'), dtype='float32')
        for n, (a, b) in enumerate(C, 1): f = f'google_{n}_{way}.wav'; sf.write(os.path.join(T, f), x[int(a * sr): int(b * sr)], sr); R.append(dict(file=f, tool='google', line=n, way=way, who=LINES[n][0], voice='google', mood='', take=0, speech=None, took=None))
    for tool in VOICES:
        f = os.path.join(T, tool + '.jsonl')
        if os.path.exists(f): R += [json.loads(z) for z in open(f, encoding='utf8')]
    for r in R:
        f = os.path.join(T, r['file']); x, sr = sf.read(f, dtype='float32'); want = LINES[r['line']][1 if r['way'] == 'tidy' else 2]; r['heard'] = K.read([f])[0]; r['off'] = round(off(want, r['heard']), 3); r['speed'], r['silence'], r['melody'] = measure(x, sr, want)
    R.sort(key=lambda r: (r['line'], r['off'])); H = ['line', 'way', 'tool', 'voice', 'mood', 'take', 'off', 'speed', 'silence', 'melody', 'speech', 'took', 'heard', 'file']
    with open(os.path.join(HERE, 'report.csv'), 'w', newline='', encoding='utf8') as g: w = csv.DictWriter(g, H, extrasaction='ignore'); w.writeheader(); w.writerows(R)
    small = os.path.join(HERE, 'send'); os.makedirs(small, exist_ok=True); [os.remove(os.path.join(small, f)) for f in os.listdir(small)]
    for n in LINES:
        L = [r for r in R if r['line'] == n and r['tool'] != 'google']; base = max([r['off'] for r in R if r['line'] == n and r['tool'] == 'google'] + [0]); seen = {}; take = []
        for r in L: seen.setdefault((r['tool'], r['voice'], r['mood']), r)      # the best heard take of every voice
        best = [r for r in seen.values() if r['off'] <= base + .12]
        for tool in VOICES: take += [r for r in best if r['tool'] == tool][:1]      # one of every tool, then the best of the rest
        take += [r for r in best if r not in take]; print(f'\nLine {n}. The listener is off by {base:.0%} on Google, so up to {base + .12:.0%} passes. {len(best)} of {len(seen)} voices pass.')
        for r in take[:8]:
            x, sr = sf.read(os.path.join(T, r['file']), dtype='float32'); y = even(x, sr); to = os.path.join(small, r['file'][:-4] + '.mp3')
            subprocess.run([os.environ.get('FFMPEG', 'ffmpeg'), '-v', 'error', '-y', '-f', 'f32le', '-ar', str(sr), '-ac', '1', '-i', '-', '-ar', '24000', '-b:a', '48k', to], input=y.astype(np.float32).tobytes(), check=True); print(' ', r['file'], 'off', r['off'], 'speed', r['speed'], 'silence', r['silence'], 'melody', r['melody'])
    print('\nreport.csv holds all', len(R), 'files. In "send":', len(os.listdir(small)), 'files,', sum(os.path.getsize(os.path.join(small, f)) for f in os.listdir(small)) // 1024, 'KB')
if __name__ == '__main__':
    if hasattr(sys.stdout, 'reconfigure'): sys.stdout.reconfigure(encoding='utf8', errors='replace')
    a = sys.argv[1:]
    if a[:1] == ['get'] and a[1:2] and a[1] in FILES: get(a[1])
    elif a[:1] == ['say'] and a[1:2] and a[1] in VOICES: speak(a[1], int(a[2]) if a[2:] else 3)
    elif a == ['check']: check()
    else: sys.exit(__doc__)
