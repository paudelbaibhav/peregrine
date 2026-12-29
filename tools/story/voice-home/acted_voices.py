"""Part E: invented people act first, then bigger voices speak our lines the way those clips were acted. Needs home_voices.py beside it.
    python acted_voices.py get             fetch OmniVoice (its weights: no paid use) and check it
    python acted_voices.py clips [minutes] VoxCPM2 lets invented people act each mood, in other words than our lines
    python acted_voices.py pick            the listener throws out clips with wrong words and keeps one for each person and mood
    python acted_voices.py omni [minutes]  OmniVoice speaks the lines from those clips, as often as the time allows
    python acted_voices.py vox [minutes]   VoxCPM2 does the same
    python acted_voices.py swar [takes]    Swar does the same, on the processor
    python acted_voices.py check           words, speed, melody, and the best ones as small mp3 files in send-e
clips, omni and vox use the graphics card with DEVICE=cuda. No real person's voice is used anywhere."""
import csv, json, os, subprocess, sys, time
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import home_voices as H
T, M = H.T, H.M; CARD = os.environ.get('DEVICE', 'cpu'); CLIPS = os.path.join(HERE, 'clips.json')
H.FILES['e'] = [('omni', 'k2-fsa/OmniVoice', {'model.safetensors': 2450344112, 'audio_tokenizer/model.safetensors': 805665628, 'tokenizer.json': 11423986, 'config.json': 2238, 'tokenizer_config.json': 533, 'chat_template.jinja': 4168,
                 'audio_tokenizer/config.json': 2531, 'audio_tokenizer/preprocessor_config.json': 206, 'audio_tokenizer/LICENSE': 9171, 'README.md': 9424})]
# What each invented person acts: how, and in which words. Never our own lines, so that a tool can't just repeat the clip.
ACT = {'bikram': {'ashamed': ('ashamed, quiet, slow, close to tears', 'के भन्ने होला यार… मैले नै बिगारेँ। घरमा कसरी मुख देखाउने, थाहै छैन।'),
                  'bitter': ('bitter and hurt, remembering it, quiet', 'उनीहरू त हाँसेर बसिरहेका थिए नि। मैले चाहिँ केही बोल्नै सकिनँ।'),
                  'snap': ('tired and annoyed, snapping at someone on the phone', 'के गर्छौ तिमी, हँ? कहाँबाट ल्याउँछौ त्यति पैसा, भन त?'),
                  'worn': ('worn out, giving up, sighing', 'अब पुग्यो, भयो। कति सम्झाउनु? म त थाकिसकेँ, छोडिदेऊ अब।')},
       'phulmaya': {'calling': ('low and serious, taking a neighbour aside', 'ए नानी, यता आऊ त एकछिन। एउटा कुरा भन्छु, राम्रोसँग सुन है।'),
                    'worried': ('worried and tender, quiet', 'बिचरा, त्यसले कति मनमा लिन्छ, थाहा छ? बोल्दा अलि बिचार गर्नुपर्छ नि।')}}
PARTS = {1: ('ashamed', 'bitter'), 2: ('snap', 'worn'), 3: ('calling', 'worried')}      # the mood of each half of a line
HALF3 = ('ए सुन त, त्यो नानीको अगाडि चाहिँ यो कुरा नगर्नू है कसैले।', 'फेरि, मेरै कारणले हो भन्ठान्छे नि।')      # line 3 has no stop in it, so its halves stand here
SIGH = {1: '[sigh] घर, घरै धितो राखेर हालेको पैसा थियो त्यो। अनि टिमवाला चाहिँ त्यहीँ बसेर हेरिराको थियो।', 2: 'तिर्छौ? केले तिर्छौ? [sigh] भो, भैगो, अब मलाई फोन सोन नगर।'}
OWN = {'bikram': 'male, middle-aged, low pitch', 'phulmaya': 'female, middle-aged, low pitch'}      # what OmniVoice understands when it invents a person by itself
OTHER = {'en': ('en', 'My house. I put my own house up for that money. And the guy from the team, he was just sitting there, watching.'),
         'hi': ('hi', 'घर, अपना घर गिरवी रखकर लगाया था वो पैसा। और वो टीम वाला, वहीं बैठा देख रहा था।')}
PEOPLE = (0, 1)
def clipname(who, p, mood, k): return f'clip_{who}_{p}_{mood}_{k}.wav'
def line(n, way): return H.LINES[n][1 if way == 'tidy' else 2].replace(' | ', ' ')
def halves(n): return HALF3 if n == 3 else [x.strip() for x in H.LINES[n][2].split('|')]

def voxcpm():
    import torch; from voxcpm import VoxCPM; from voxcpm.model.voxcpm2 import LoRAConfig
    torch.set_num_threads(H.N); L = os.path.join(M, 'voxne', 'adapters', 'run1_ivr_step3500'); q = json.load(open(os.path.join(L, 'lora_config.json'), encoding='utf8'))['lora_config']
    v = VoxCPM(voxcpm_model_path=os.path.join(M, 'vox'), zipenhancer_model_path=None, enable_denoiser=False, optimize=False, device=CARD, lora_config=LoRAConfig(**q), lora_weights_path=L)
    def make(text, seed, words='', taught=True, clip=None, said=None):      # said: the clip's own words, then the voice goes on in the same breath
        torch.manual_seed(seed); v.set_lora_enabled(taught); more = dict(prompt_wav_path=clip, prompt_text=said) if said else {}
        return v.generate(text=(f'({words})' if words else '') + text, reference_wav_path=clip, cfg_value=2., inference_timesteps=10, **more)
    return make, v.tts_model.sample_rate
def save(name, x, sr):
    import numpy as np, soundfile as sf
    x = np.asarray(x, np.float32).reshape(-1)
    if not len(x) or not np.isfinite(x).all() or abs(x).max() < 1e-3: raise ValueError('silent or broken sound')
    sf.write(os.path.join(T, name), np.clip(x, -1, 1), sr, subtype='PCM_16'); return len(x) / sr
def rounds(jobs, minutes, most=40):      # every job once, then every job again, until the time is up
    end = time.time() + 60 * minutes; s = w = n = bad = 0
    for k in range(most):
        for name, make in jobs(k):
            if time.time() > end: break
            t = time.time()
            try: d = save(name, *make()); w += time.time() - t; s += d; n += 1; print(name, round(d, 2), 's in', round(time.time() - t, 2), 's', flush=True)
            except Exception as e:
                bad += 1; print('FAILED', name, type(e).__name__, str(e)[:300], flush=True)
                if bad >= 6 and not n: sys.exit('STOP: nothing works, see the messages above')
        else: continue
        break
    print(f'{n} files, {bad} failed, {s:.0f} s of speech in {w:.0f} s: {s / max(w, .01):.2f} s of speech for each second of work, {k} full rounds')
def clips(minutes):
    make, sr = voxcpm()
    for who in ACT:
        for p in PEOPLE:
            if not os.path.exists(os.path.join(T, f'vox_first_{who}_{p}.wav')): save(f'vox_first_{who}_{p}.wav', make(H.FIRST, 7 + p, H.WHO[who] + ', talking calmly'), sr)
    def jobs(k):      # every second try without the Nepali lesson: fewer right words, but it may act more freely
        for who in ACT:
            for mood, (how, words) in ACT[who].items():
                for p in PEOPLE: yield clipname(who, p, mood, k), lambda who=who, p=p, how=how, words=words: (make(words, 1000 + k, how, k % 2 == 0, os.path.join(T, f'vox_first_{who}_{p}.wav')), sr)
    rounds(jobs, minutes, 6)
def listener(): return H.load(os.path.join(M, 'kriti', 'app', 'pipeline', 'kriti_onnx.py')).KritiONNX(os.path.join(M, 'kriti', 'kriti_onnx'), providers=['CPUExecutionProvider'])
def pick():
    import soundfile as sf
    K = listener(); C = {}; R = []
    for who in ACT:
        for p in PEOPLE:
            c = C.setdefault(who, {})[str(p)] = {}
            for mood, (how, words) in ACT[who].items():
                L = []
                for k in range(6):
                    f = os.path.join(T, clipname(who, p, mood, k))
                    if not os.path.exists(f): continue
                    x, sr = sf.read(f, dtype='float32'); heard = K.read([f])[0]; o = H.off(words, heard)
                    try: sp, si, me = H.measure(x, sr, words)
                    except Exception: sp = si = me = None
                    R.append([os.path.basename(f), round(o, 3), sp, si, me, heard]); L.append((o, me or 0, f, len(x) / sr))
                L = [q for q in L if q[0] <= .15 and 2 <= q[3] <= 14]
                if L: b = min(q[0] for q in L); q = max((q for q in L if q[0] <= b + .04), key=lambda q: min(q[1], 4.5)); c[mood] = dict(file=os.path.basename(q[2]), text=words)
            if not c: c['first'] = dict(file=f'vox_first_{who}_{p}.wav', text=H.FIRST); print('NO GOOD CLIP for', who, p, 'its first clip is used')
            for mood in ACT[who]: c.setdefault(mood, next(iter(c.values())))
    json.dump(C, open(CLIPS, 'w', encoding='utf8'), ensure_ascii=False, indent=1)
    with open(os.path.join(HERE, 'clips.csv'), 'w', newline='', encoding='utf8') as g: csv.writer(g).writerows([['file', 'off', 'speed', 'silence', 'melody', 'heard']] + R)
    for who in C:
        for p in C[who]: print(who, p, {m: q['file'] for m, q in C[who][p].items()})
def chosen(who, p, mood): q = json.load(open(CLIPS, encoding='utf8'))[who][str(p)][mood]; return os.path.join(T, q['file']), q['text']
def join(P, sr, gap=.4):      # halves spoken apart, each cut to its sound, with a short stop between
    import numpy as np
    out = []
    for x in P:
        x = np.asarray(x, np.float32).reshape(-1); i = np.nonzero(abs(x) > abs(x).max() * .02)[0]; x = x[max(0, i[0] - int(.03 * sr)): i[-1] + int(.08 * sr)].copy(); f = min(int(.02 * sr), len(x) // 2); x[:f] *= np.linspace(0, 1, f); x[-f:] *= np.linspace(1, 0, f)
        out += [np.zeros(int(gap * sr), np.float32), x / max(1e-4, np.sqrt((x * x).mean())) * .08]
    return np.concatenate(out[1:])
def omni(minutes):
    import torch; from omnivoice import OmniVoice
    torch.set_num_threads(H.N); t = time.time(); v = OmniVoice.from_pretrained(os.path.join(M, 'omni'), device_map='cuda:0' if CARD == 'cuda' else 'cpu', dtype=torch.float16 if CARD == 'cuda' else torch.float32); sr = v.sampling_rate; print('ready after', round(time.time() - t, 1), 's'); kept = {}
    def say(text, seed, clip=None, lang='npi', own=None):
        if clip and clip not in kept: kept[clip] = v.create_voice_clone_prompt(ref_audio=clip[0], ref_text=clip[1])
        torch.manual_seed(seed); return v.generate(text=text, language=lang, voice_clone_prompt=kept.get(clip), instruct=own, num_step=32, guidance_scale=2.)[0]
    def jobs(k):
        for n, (who, *_) in H.LINES.items():
            a, b = PARTS[n]; s = 1000 * n + k
            for p in PEOPLE:
                c, d = chosen(who, p, a), chosen(who, p, b)
                for way in ('talk', 'tidy'): yield f'omni_{n}_{way}_p{p}_whole_{k}.wav', lambda n=n, way=way, c=c, s=s: (say(line(n, way), s, c), sr)
                yield f'omni_{n}_talk_p{p}_halves_{k}.wav', lambda n=n, c=c, d=d, s=s: (join([say(x, s, y) for x, y in zip(halves(n), (c, d))], sr), sr)
                if n in SIGH: yield f'omni_{n}_talk_p{p}_sigh_{k}.wav', lambda n=n, c=c, s=s: (say(SIGH[n], s, c), sr)
            yield f'omni_{n}_talk_own_whole_{k}.wav', lambda n=n, who=who, s=s: (say(line(n, 'talk'), s, own=OWN[who]), sr)
        if k < 3:
            for g, (lang, words) in OTHER.items(): yield f'omni_1_{g}_p0_whole_{k}.wav', lambda lang=lang, words=words: (say(words, 1000 + k, chosen('bikram', 0, 'ashamed'), lang), sr)
    rounds(jobs, minutes)
def vox(minutes):
    make, sr = voxcpm()
    def jobs(k):
        for n, (who, *_) in H.LINES.items():
            a, b = PARTS[n]; s = 1000 * n + k
            for p in PEOPLE:
                c, d = chosen(who, p, a), chosen(who, p, b)
                yield f'vox_{n}_talk_p{p}_whole_{k}.wav', lambda n=n, c=c, s=s: (make(line(n, 'talk'), s, clip=c[0], said=c[1]), sr)
                yield f'vox_{n}_talk_p{p}_halves_{k}.wav', lambda n=n, c=c, d=d, s=s: (join([make(x, s, clip=y[0], said=y[1]) for x, y in zip(halves(n), (c, d))], sr), sr)
        if k < 2:
            for g, (lang, words) in OTHER.items(): yield f'vox_1_{g}_p0_whole_{k}.wav', lambda words=words: (make(words, 1000 + k, ACT['bikram']['ashamed'][0], False, chosen('bikram', 0, 'ashamed')[0]), sr)
    rounds(jobs, minutes)
def swar(takes):
    import re, unicodedata, torch, f5_tts.infer.utils_infer as U; from f5_tts.api import F5TTS
    torch.set_num_threads(H.N); U.chunk_text = lambda text, max_chars=135: [text]; P = H.load(os.path.join(M, 'swar', 'app', 'frontend', 'pron.py'))
    v = F5TTS(model='F5TTS_Base', ckpt_file=os.path.join(M, 'swar', 'podvoices_ema.pt'), vocab_file=os.path.join(M, 'swar', 'vocab.txt'), vocoder_local_path=os.path.join(M, 'vocos'), device='cpu'); v.ema_model.float()
    tidy = lambda t: re.sub(r'\s+', ' ', unicodedata.normalize('NFC', t)).strip(); model = lambda t: P.nepal_accent(P.hold_final_schwa(P.apply_fixes(tidy(t))))
    def say(text, seed, clip): w, sr, _ = v.infer(ref_file=clip[0], ref_text=tidy(clip[1]), gen_text=model(text), nfe_step=16, cfg_strength=2., speed=1., seed=seed, show_info=lambda *a: None); return w, sr
    def jobs(k):
        for n, (who, *_) in H.LINES.items():
            for p in PEOPLE: way = ('talk', 'tidy')[(k + p) % 2]; yield f'swar_{n}_{way}_p{p}_whole_{k}.wav', lambda n=n, way=way, who=who, p=p: say(line(n, way), 1000 * n + k, chosen(who, p, PARTS[n][0]))
    rounds(jobs, 45, takes)
def check():      # words first, then how close speed, silence and melody are to people talking
    import re, numpy as np, soundfile as sf
    K = listener(); R = []; out = os.path.join(HERE, 'send-e'); os.makedirs(out, exist_ok=True); [os.remove(os.path.join(out, f)) for f in os.listdir(out)]
    def mp3(f, to):
        x, sr = sf.read(f, dtype='float32'); y = H.even(x, sr); subprocess.run([os.environ.get('FFMPEG', 'ffmpeg'), '-v', 'error', '-y', '-f', 'f32le', '-ar', str(sr), '-ac', '1', '-i', '-', '-ar', '24000' if sr <= 24000 else '44100', '-b:a', '96k', to], input=y.astype(np.float32).tobytes(), check=True)
    for f in sorted(os.listdir(T)):
        m = re.fullmatch(r'(omni|vox|swar)_(\d)_(talk|tidy|en|hi)_(p\d|own)_(whole|halves|sigh)_(\d+)\.wav', f)
        if not m: continue
        tool, n, way, voice, how, k = m.groups(); n = int(n)
        if way in OTHER: mp3(os.path.join(T, f), os.path.join(out, f[:-4] + '.mp3')); continue
        x, sr = sf.read(os.path.join(T, f), dtype='float32'); want = line(n, way); r = dict(line=n, tool=tool, way=way, voice=voice, how=how, take=k, file=f, heard=K.read([os.path.join(T, f)])[0], speech=round(len(x) / sr, 2)); r['off'] = round(H.off(want, r['heard']), 3)
        try: r['speed'], r['silence'], r['melody'] = H.measure(x, sr, want)
        except Exception: continue
        me = 2. if r['melody'] is None else r['melody']; r['score'] = round(r['off'] + .02 * max(0, abs(r['speed'] - 6.2) - 1) + .03 * max(0, 2 - me) + .03 * max(0, me - 4.5) + .2 * max(0, r['silence'] - .35), 4); R.append(r)
    R.sort(key=lambda r: (r['line'], r['score'])); F = ['line', 'tool', 'way', 'voice', 'how', 'take', 'score', 'off', 'speed', 'silence', 'melody', 'speech', 'heard', 'file']
    with open(os.path.join(HERE, 'report-e.csv'), 'w', newline='', encoding='utf8') as g: w = csv.DictWriter(g, F); w.writeheader(); w.writerows(R)
    for n in H.LINES:
        for tool, most in (('omni', 8), ('vox', 5), ('swar', 3)):
            seen = {}; [seen.setdefault((r['voice'], r['how'], r['way']), []).append(r) for r in R if r['line'] == n and r['tool'] == tool]
            first = sorted((v[0] for v in seen.values()), key=lambda r: r['score']); then = sorted((r for v in seen.values() for r in v[1:3]), key=lambda r: r['score'])      # the best take of every way, then second and third ones
            for r in (first + then)[:most]: mp3(os.path.join(T, r['file']), os.path.join(out, r['file'][:-4] + '.mp3')); print(n, tool, r['file'], 'off', r['off'], 'speed', r['speed'], 'silence', r['silence'], 'melody', r['melody'])
    C = json.load(open(CLIPS, encoding='utf8')); [mp3(os.path.join(T, f), os.path.join(out, f[:-4] + '.mp3')) for f in {q['file'] for w in C.values() for p in w.values() for q in p.values()}]
    print(len(R), 'Nepali takes in report-e.csv. In send-e:', len(os.listdir(out)), 'files,', sum(os.path.getsize(os.path.join(out, f)) for f in os.listdir(out)) // 1024, 'KB')
if __name__ == '__main__':
    if hasattr(sys.stdout, 'reconfigure'): sys.stdout.reconfigure(encoding='utf8', errors='replace')
    a = sys.argv[1:]; os.makedirs(T, exist_ok=True); num = lambda d: float(a[1]) if a[1:] else d
    if a[:1] == ['get']: H.get('e')
    elif a[:1] == ['clips']: clips(num(2.7))
    elif a == ['pick']: pick()
    elif a[:1] == ['omni']: omni(num(4.5))
    elif a[:1] == ['vox']: vox(num(3.5))
    elif a[:1] == ['swar']: swar(int(num(2)))
    elif a == ['check']: check()
    else: sys.exit(__doc__)
