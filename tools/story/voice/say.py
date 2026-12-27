"""Kirti's voice, made by a machine on GitHub's own computer (.github/workflows/kirti-voice.yml), never on the player's. Words: story/kirti.js, given here as lines.json.
Model: nepalgetonline/ngo-nepali-tts-v1 (Apache 2.0), speaker nepal_male. The takes go out as a download of the run; tools/story/voice/finish.py ages the best ones and gives them the sound of an old cassette."""
import json, os, sys, time
import soundfile as sf, torch
from qwen_tts.inference.qwen3_tts_model import Qwen3TTSModel
job = json.load(open('tools/story/voice/lines.json', encoding='utf8')); os.makedirs('takes', exist_ok=True); torch.set_num_threads(os.cpu_count())
t0 = time.time(); model = Qwen3TTSModel.from_pretrained('nepalgetonline/ngo-nepali-tts-v1', device_map='cpu', dtype=torch.float32); print('ready', round(time.time() - t0), 's', flush=True)
known = [str(s) for s in (model.get_supported_speakers() or [])] if hasattr(model, 'get_supported_speakers') else []; print('voices:', known, flush=True)
for name, line in job['say'].items():
    text, who = (line, 'nepal_male') if isinstance(line, str) else (line['text'], line['who'])      # (a line of its own words is Kirti's; the others say hello on the telephone, each with a voice)
    for k in range(job['takes']):
        torch.manual_seed(100 * k + 7); t = time.time()
        try:
            wavs, sr = model.generate_custom_voice(text=text, speaker=who, language='Auto', temperature=0.7, top_p=0.9, top_k=50, repetition_penalty=1.05, max_new_tokens=400)
            sf.write(f'takes/{name}_{k}.wav', wavs[0], sr); print(name, k, round(len(wavs[0]) / sr, 2), 's of sound in', round(time.time() - t), 's', flush=True)
        except Exception as e: print(name, k, 'failed:', repr(e)[:300], flush=True)
    if time.time() - t0 > 60 * job.get('minutes', 100): print('time is up'); break
