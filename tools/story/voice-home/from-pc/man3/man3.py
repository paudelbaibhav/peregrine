"""The third voice, picked Dec 29: the same invented man in other lines, moods and languages. man3.py clips | pick | omni | check"""
import json, os, subprocess, sys
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import home_voices as H, acted_voices as A, cast_voices as C
T = H.T; BASE = (os.path.join(T, 'natural_whole_78_11.wav'), A.line(1, 'talk')); PICK = os.path.join(HERE, 'man3.json')
# mood: how it is acted, the clip's words, the line he says afterwards
MOOD = {'happy': ('very happy, laughing, lively', 'ओहो, साँच्चै? यो त गजबको खबर भयो! भोलि नै मिठाई बाँड्नुपर्छ।', 'हेर न, हाम्रो टिमले जित्यो! आज त म सबैलाई खाजा खुवाउँछु।'),
        'angry': ('angry, loud, losing patience', 'कति पटक भनेँ मैले, हँ? मेरो कुरा कसैले सुन्दैनौ!', 'मेरो चाबी कसले लग्यो? अहिले नै फिर्ता देऊ, मलाई रिस नउठाऊ।'),
        'sad': ('sad, slow, close to tears', 'बुबा हुनुहुन्थ्यो भने आज कति खुसी हुनुहुन्थ्यो होला। म त्यही सोचिरहन्छु।', 'उनी गएपछि यो घर नै सुनसान भयो। कसैसँग बोल्न मन लाग्दैन।'),
        'quiet': ('almost whispering, careful, secretive', 'चुप लाग, बिस्तारै बोल। बाहिर कोही छ जस्तो छ।', 'सुन, यता आऊ। यो कुरा अरू कसैलाई नभन्नू है।')}
SAME = {'everyday': ('npi', 'ल, म निस्किएँ है। ढोका राम्रोसँग थुन, म राति ढिलो आउँछु।'), 'phone': ('npi', A.line(2, 'talk')),
        'english': ('en', "Hey, you made it. Come in, sit down, the tea's still hot."), 'hindi': ('hi', 'अरे, आ गए तुम? आओ, बैठो, चाय अभी गरम है।')}
def clips():
    make, sr = A.voxcpm()
    def jobs(k):
        for m, (how, words, _) in MOOD.items(): yield f'man3c_{m}_{k}.wav', lambda how=how, words=words: (make(words, 5000 + k, how, k % 2 == 0, BASE[0]), sr)
    A.rounds(jobs, 1.8, 6)
def pick():
    import soundfile as sf
    K = A.listener(); P = {}
    for m, (_, words, _) in MOOD.items():
        L = []
        for k in range(6):
            f = os.path.join(T, f'man3c_{m}_{k}.wav')
            if not os.path.exists(f): continue
            x, sr = sf.read(f, dtype='float32'); h = K.read([f])[0]; o = H.off(words, h); p = C.pitch(x, sr); L.append((o + (0 if 100 <= p <= 300 else .5), os.path.basename(f), p, h))
        L.sort(); P[m] = [q[1] for q in L if q[0] <= .2][:2] or [L[0][1]]
        for q in L: print(m, *q)
    json.dump(P, open(PICK, 'w'))
def omni():
    import torch; from omnivoice import OmniVoice
    torch.set_num_threads(H.N); v = OmniVoice.from_pretrained(os.path.join(H.M, 'omni'), device_map='cuda:0' if A.CARD == 'cuda' else 'cpu', dtype=torch.float16 if A.CARD == 'cuda' else torch.float32); sr = v.sampling_rate; kept = {}; P = json.load(open(PICK))
    def say(text, seed, clip, lang, speed):
        if clip not in kept: kept[clip] = v.create_voice_clone_prompt(ref_audio=clip[0], ref_text=clip[1])
        torch.manual_seed(seed); return v.generate(text=text, language=lang, voice_clone_prompt=kept[clip], speed=speed, num_step=32, guidance_scale=2.)[0], sr
    def jobs(k):
        s = (1., .92)[k % 2]
        for m, (_, words, line) in MOOD.items(): yield f'man3_{m}_{k}.wav', lambda c=(os.path.join(T, P[m][k // 2 % len(P[m])]), words), line=line: say(line, 6000 + k, c, 'npi', s)
        for m, (lang, line) in SAME.items(): yield f'man3_{m}_{k}.wav', lambda lang=lang, line=line: say(line, 6000 + k, BASE, lang, s)
    A.rounds(jobs, 2.2, 8)
def check():
    import soundfile as sf
    K = A.listener(); out = os.path.join(HERE, 'man3'); os.makedirs(out, exist_ok=True); R = []
    want = {**{m: q[2] for m, q in MOOD.items()}, **{m: q[1] for m, q in SAME.items()}}
    for m, w in want.items():
        for k in range(8):
            f = os.path.join(T, f'man3_{m}_{k}.wav')
            if not os.path.exists(f): continue
            x, sr = sf.read(f, dtype='float32'); h = K.read([f])[0] if m != 'english' else ''; q = H.measure(x, sr, w) if m != 'english' else (0, 0, 0)
            R.append((m, k, round(H.off(w, h), 3) if h else '', *q, C.pitch(x, sr), round(len(x) / sr, 2), h)); print(*R[-1], sep=' | ')
            subprocess.run([r'C:\Baibhav\tools\ffmpeg\bin\ffmpeg.exe', '-v', 'error', '-y', '-i', f, '-b:a', '128k', os.path.join(out, f'{m}_{k}.mp3')], check=True)
if __name__ == '__main__':
    sys.stdout.reconfigure(encoding='utf8', errors='replace'); {'clips': clips, 'pick': pick, 'omni': omni, 'check': check}[sys.argv[1]]()
