"""Part F: tunes the take that was picked (OmniVoice, line 1, "B": person 1, ashamed clip, talking words, spoken whole) and invents a cast of eight.
Needs acted_voices.py and home_voices.py beside it, and the clips and files of part E. Nothing new to fetch.
    python cast_voices.py clips [minutes]  VoxCPM2 invents the eight people and lets them act, and records B's person with audible breaths
    python cast_voices.py pick             the listener keeps the two best clips of everyone
    python cast_voices.py omni [minutes]   OmniVoice: line 1 in eleven settings, one change each, and one everyday line for each person
    python cast_voices.py vox [minutes]    VoxCPM2: the same clips
    python cast_voices.py check            words, speed, melody, pitch, breath in the stops, and the best ones in send-f
DEVICE=cuda and USE_HUB_KERNELS=NO for clips, omni and vox. Everybody is invented, nobody real is copied."""
import csv, json, os, re, sys
os.environ.setdefault('USE_HUB_KERNELS', 'NO')
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import home_voices as H, acted_voices as A
T, M = H.T, H.M; CAST = os.path.join(HERE, 'cast.json')
# name: who they are, middle pitch we expect in Hz, how the clip is acted, the clip's words, the line they say afterwards
PEOPLE = {
 'sagar': ('A Nepali young man of twenty-two, bright light voice', (105, 210), 'excited, laughing a little, telling a friend', 'ओई सुन न, हिजोको खेल हेरिस्? क्या गजब थियो यार, म त उफ्रिएँ!', 'चिया खाने हो? ल आइज, आज चाहिँ म तिर्छु, पक्का।'),
 'bikram': (None, (90, 190), 'relaxed, everyday, talking at home', 'आज बजारमा मान्छे कति धेरै! एउटा तरकारी किन्न आधा घण्टा लाग्यो।', 'ल, म निस्किएँ है। ढोका राम्रोसँग थुन, म राति ढिलो आउँछु।'),
 'hari': ('A Nepali old man of seventy-five, slow, deep, dry cracked voice', (75, 175), 'warm, slow, remembering', 'हाम्रो पालामा त बाटो नै थिएन बाबु, दुई दिन हिँडेर बजार पुग्थ्यौँ।', 'बिस्तारै हिँड बाबु, हतार के को? बाटो त कतै भाग्दैन नि।'),
 'asmita': ('A Nepali young woman of twenty-four, clear quick voice', (175, 310), 'surprised and amused, talking fast', 'हैन, साँच्चै भनेको? मलाई त पत्यारै लागेन, फेरि एकचोटि भन त!', 'ए, मेरो फोन देख्यौ? भर्खरै त यहीँ राखेको थिएँ, कहाँ गयो होला?'),
 'sarita': ('A Nepali mother of forty, soft warm voice', (155, 260), 'a little tired, but kind', 'आज बिहानदेखि काम सकिएकै छैन, अलि थाकेँ। तर ठीकै छ, तिमीहरू खुसी भए पुग्यो।', 'खाना खायौ? हात धोएर आऊ, तातो हुँदै खाऊ, अनि पढ्न बस।'),
 'maili': ('A Nepali grandmother of seventy, thin shaky old voice', (140, 270), 'slow, friendly, sighing a little', 'घुँडा दुख्छ नानी, के गर्नु, उमेर भयो। तर बिहान मन्दिर नगई त मन मान्दैन।', 'यता बस न नानी, घाम तापौँ। कति दिन भयो तिमी नआएको!'),
 'aayush': ('A Nepali boy of ten, high child voice', (200, 400), 'proud and happy, showing something to his grandfather', 'हजुरबुबा, हेर्नुस् त, मैले चङ्गा आफैँ बनाएको! माथि माथि उड्छ।', 'आमा, भोलि स्कुल छुट्टी हो नि, है? म मामाघर जान्छु!'),
 'pari': ('A Nepali girl of seven, small high child voice', (230, 430), 'cheerful, telling a little story', 'मेरो बिरालोले आज दूध सबै खाइदियो, अनि मेरै काखमा सुत्यो।', 'दाइ, मलाई पनि देखाऊ न! म बिगार्दिनँ, पक्का।')}
B = ('bikram', 1, 'ashamed'); ONE = A.line(1, 'talk'); SIGH = ONE.replace('। ', '। [sigh] ', 1)
BREATH = ('ashamed, close to tears, breathing heavily and audibly between the sentences', A.ACT['bikram']['ashamed'][1])      # B's own words and person, more breath
def first(p=1): return os.path.join(T, f'vox_first_bikram_{p}.wav')
def clips(minutes):
    make, sr = A.voxcpm()
    def jobs(k):      # every third try without the Nepali lesson
        for w, (who, _, how, words, _) in PEOPLE.items():
            yield f'cast_{w}_{k}.wav', lambda who=who, how=how, words=words: (make(words, 2000 + k, how if who is None else f'{who}, {how}', k % 3 != 2, first() if who is None else None), sr)
        yield f'cast_breath_{k}.wav', lambda: (make(BREATH[1], 2000 + k, BREATH[0], k % 3 != 2, first()), sr)
    A.rounds(jobs, minutes, 9)
def pitch(x, sr):
    import numpy as np, parselmouth
    q = parselmouth.Sound(x.astype(np.float64), sr).to_pitch_ac(pitch_floor=70, pitch_ceiling=600).selected_array['frequency']; q = q[q > 0]; return round(float(np.median(q))) if len(q) > 20 else 0
def stops(x, sr):      # how loud the stops inside a line are, against the speech, in dB. Gemini's own three lines: -32 to -38, B: -45, so one hears Gemini breathe
    import numpy as np
    w = int(.02 * sr); n = len(x) // w; e = 20 * np.log10(np.sqrt((x[:n * w].reshape(n, w) ** 2).mean(1)) + 1e-7); top = np.percentile(e, 95); on = e > top - 22; i = np.nonzero(on)[0]; G = []; s = None
    for k in range(i[0], i[-1] + 1):
        if not on[k] and s is None: s = k
        if on[k] and s is not None:
            if k - s >= 9: G.append((k - s, float(np.percentile(e[s:k], 70) - top)))
            s = None
    return round(sum(a * b for a, b in G) / sum(a for a, _ in G), 1) if G else None
def pick():
    import soundfile as sf
    K = A.listener(); C = {}; R = []
    for w in [*PEOPLE, 'breath']:
        L = []; words = BREATH[1] if w == 'breath' else PEOPLE[w][3]; lo, hi = (90, 190) if w == 'breath' else PEOPLE[w][1]
        for k in range(9):
            f = os.path.join(T, f'cast_{w}_{k}.wav')
            if not os.path.exists(f): continue
            x, sr = sf.read(f, dtype='float32'); heard = K.read([f])[0]; o = H.off(words, heard); p = pitch(x, sr); g = stops(x, sr)
            try: sp, si, me = H.measure(x, sr, words)
            except Exception: sp = si = me = None
            R.append([os.path.basename(f), round(o, 3), p, sp, si, me, g, heard]); d = len(x) / sr
            if 2 <= d <= 14: L.append((o + (0 if lo <= p <= hi else .5) + .02 * max(0, 2 - (me or 0)) - (.004 * (max(g, -45) + 45) if w == 'breath' and g is not None else 0), o, os.path.basename(f)))
        L.sort(); good = [q for q in L if q[0] <= .2] or L[:1]; C[w] = [dict(file=q[2], text=words) for q in good[:2]]
        if not L or L[0][0] > .2: print('WEAK CLIP for', w, L[:1])
    json.dump(C, open(CAST, 'w', encoding='utf8'), ensure_ascii=False, indent=1)
    with open(os.path.join(HERE, 'cast.csv'), 'w', newline='', encoding='utf8') as g: csv.writer(g).writerows([['file', 'off', 'pitch', 'speed', 'silence', 'melody', 'stops', 'heard']] + R)
    for w in C: print(w, [q['file'] for q in C[w]])
def cast(): return {w: [(os.path.join(T, q['file']), q['text']) for q in L] for w, L in json.load(open(CAST, encoding='utf8')).items()}
def shorter(clip):      # the first sentence or two of a clip: cut in the stop that lies nearest to where the words end
    import numpy as np, soundfile as sf
    x, sr = sf.read(clip[0], dtype='float32'); t = clip[1]; cut = t.index('।') + 1; share = len(t[:cut]) / len(t); w = int(.02 * sr); n = len(x) // w; e = np.sqrt((x[:n * w].reshape(n, w) ** 2).mean(1)); low = e < e.max() * .06; best = None; s = None
    for k in range(n):
        if low[k] and s is None: s = k
        if (not low[k]) and s is not None:
            if k - s >= 8 and s > n * .15 and k < n * .9: c = (s + k) / 2 / n; best = min([q for q in (best, (abs(c - share), int((s + k) / 2) * w)) if q])
            s = None
    if best is None: raise ValueError('no stop to cut the clip at')
    f = os.path.join(T, 'cast_short.wav'); sf.write(f, x[:best[1]], sr, subtype='PCM_16'); return f, t[:cut]
def longer(a, b):      # two clips of the same person in a row
    import numpy as np, soundfile as sf
    x, sr = sf.read(a[0], dtype='float32'); y, s2 = sf.read(b[0], dtype='float32'); assert sr == s2; f = os.path.join(T, 'cast_long.wav'); sf.write(f, A.join([x, y], sr), sr, subtype='PCM_16'); return f, a[1] + ' ' + b[1]
def natural(text, rate=5.8):      # how long the line lasts at an everyday speed: syllables a second, and time to stop where the writing stops
    t = re.sub(r'\[.*?\]', '', text).strip(); return round(H.syl(t) / rate + .22 * t.count(',') + .5 * len(re.findall(r'[।?!…](?=\s)', t)) + .25, 2)
def omni(minutes):
    import torch; from omnivoice import OmniVoice
    cuda = A.CARD == 'cuda'; torch.set_num_threads(H.N); v = OmniVoice.from_pretrained(os.path.join(M, 'omni'), device_map='cuda:0' if cuda else 'cpu', dtype=torch.float16 if cuda else torch.float32); sr = v.sampling_rate; kept = {}; C = cast()
    b = A.chosen(*B); worn = A.chosen('bikram', 1, 'worn'); breath = C['breath'][0]
    def say(text, seed, clip, **more):
        if clip not in kept: kept[clip] = v.create_voice_clone_prompt(ref_audio=clip[0], ref_text=clip[1])
        torch.manual_seed(seed); return v.generate(text=text, language='npi', voice_clone_prompt=kept[clip], **{'num_step': 32, 'guidance_scale': 2., **more})[0], sr
    raw = dict(denoise=False, postprocess_output=False)      # leaves breath and room in, instead of cleaning them out
    WAYS = {'base': lambda s: say(ONE, s, b), 'steps': lambda s: say(ONE, s, b, num_step=64), 'loose': lambda s: say(ONE, s, b, guidance_scale=1.5), 'tight': lambda s: say(ONE, s, b, guidance_scale=3.), 'slow': lambda s: say(ONE, s, b, speed=.9), 'natural': lambda s: say(ONE, s, b, duration=natural(ONE)),
            'short': lambda s: say(ONE, s, shorter(b)), 'long': lambda s: say(ONE, s, longer(b, worn)), 'raw': lambda s: say(ONE, s, b, **raw), 'sigh': lambda s: say(SIGH, s, b, **raw), 'breath': lambda s: say(ONE, s, breath, duration=natural(ONE), **raw)}
    def jobs(k):      # seeds go on from B's own (1006)
        for way, f in WAYS.items(): yield f'f_omni_line1_{way}_{k}.wav', lambda f=f: f(1006 + k)
        for w, (*_, line) in PEOPLE.items():
            c = C[w][k // 3 % len(C[w])]; way, more = (('natural', dict(duration=natural(line))), ('base', {}), ('raw', dict(duration=natural(line), **raw)))[k % 3]
            yield f'f_omni_{w}_{way}_{k}.wav', lambda c=c, line=line, more=more: say(line, 3000 + k, c, **more)
        if k < 6: yield f'puff_{k}.wav', lambda: say('[sigh]', 4000 + k, (b, breath)[k % 2], duration=1.2, **raw)      # a breath alone, to lay into a stop by hand
    A.rounds(jobs, minutes, 30)
def vox(minutes):
    make, sr = A.voxcpm(); C = cast(); b = A.chosen(*B)
    def jobs(k):
        yield f'f_vox_line1_base_{k}.wav', lambda: (make(ONE, 1006 + k, clip=b[0], said=b[1]), sr)
        yield f'f_vox_line1_breath_{k}.wav', lambda: (make(ONE, 1006 + k, clip=C['breath'][0][0], said=C['breath'][0][1]), sr)
        for w, (*_, line) in PEOPLE.items(): c = C[w][k % len(C[w])]; yield f'f_vox_{w}_base_{k}.wav', lambda c=c, line=line: (make(line, 3000 + k, clip=c[0], said=c[1]), sr)
    A.rounds(jobs, minutes, 20)
def check():
    import subprocess, numpy as np, soundfile as sf
    K = A.listener(); R = []; out = os.path.join(HERE, 'send-f'); os.makedirs(out, exist_ok=True); [os.remove(os.path.join(out, f)) for f in os.listdir(out)]
    def mp3(f):
        x, sr = sf.read(os.path.join(T, f), dtype='float32'); y = H.even(x, sr); subprocess.run([os.environ.get('FFMPEG', 'ffmpeg'), '-v', 'error', '-y', '-f', 'f32le', '-ar', str(sr), '-ac', '1', '-i', '-', '-ar', '24000' if sr <= 24000 else '44100', '-b:a', '128k', os.path.join(out, f[:-4] + '.mp3')], input=y.astype(np.float32).tobytes(), check=True)
    for f in sorted(os.listdir(T)):
        m = re.fullmatch(r'f_(omni|vox)_([a-z]+1?)_([a-z]+)_(\d+)\.wav', f)
        if not m: continue
        tool, w, way, k = m.groups(); want = ONE if w == 'line1' else PEOPLE[w][4]; p = os.path.join(T, f); x, sr = sf.read(p, dtype='float32'); r = dict(who=w, tool=tool, way=way, take=k, file=f, heard=K.read([p])[0], speech=round(len(x) / sr, 2), pitch=pitch(x, sr)); r['off'] = round(H.off(want, r['heard']), 3)
        try: r['speed'], r['silence'], r['melody'] = H.measure(x, sr, want); r['stops'] = stops(x, sr)
        except Exception as e: print('not measured', f, e); continue
        me = 2. if r['melody'] is None else r['melody']; r['score'] = round(r['off'] + .02 * max(0, abs(r['speed'] - 5.8) - .8) + .03 * max(0, 2 - me) + .03 * max(0, me - 5) + .2 * max(0, r['silence'] - .35), 4); R.append(r)
    R.sort(key=lambda r: (r['who'] != 'line1', r['who'], r['tool'], r['way'], r['score'])); F = ['who', 'tool', 'way', 'take', 'score', 'off', 'speed', 'silence', 'melody', 'pitch', 'stops', 'speech', 'heard', 'file']
    with open(os.path.join(HERE, 'report-f.csv'), 'w', newline='', encoding='utf8') as g: w = csv.DictWriter(g, F); w.writeheader(); w.writerows(R)
    seen = {}
    for r in R:
        key = (r['who'], r['tool'], r['way'] if r['who'] == 'line1' else ''); seen.setdefault(key, []).append(r)
    for (w, tool, way), L in seen.items():
        for r in sorted(L, key=lambda r: r['score'])[:2 if w == 'line1' else 5 if tool == 'omni' else 3]: mp3(r['file']); print(r['file'], 'off', r['off'], 'speed', r['speed'], 'melody', r['melody'], 'pitch', r['pitch'], 'stops', r['stops'])
    for f in {q['file'] for L in json.load(open(CAST, encoding='utf8')).values() for q in L} | {f for f in os.listdir(T) if f.startswith('puff_')}:
        try: mp3(f)
        except Exception as e: print('left out', f, e)
    print(len(R), 'takes in report-f.csv. In send-f:', len(os.listdir(out)), 'files,', sum(os.path.getsize(os.path.join(out, f)) for f in os.listdir(out)) // 1024, 'KB')
if __name__ == '__main__':
    if hasattr(sys.stdout, 'reconfigure'): sys.stdout.reconfigure(encoding='utf8', errors='replace')
    a = sys.argv[1:]; os.makedirs(T, exist_ok=True); num = lambda d: float(a[1]) if a[1:] else d
    if a[:1] == ['clips']: clips(num(4))
    elif a == ['pick']: pick()
    elif a[:1] == ['omni']: omni(num(4.5))
    elif a[:1] == ['vox']: vox(num(2.5))
    elif a == ['check']: check()
    else: sys.exit(__doc__)
