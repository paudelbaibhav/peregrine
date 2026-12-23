# A trained listener for sounds nobody can hear here: YAMNet, a small public sound classifier (521 kinds of sound, among them "Smash, crash", "Breaking", "Glass", "Scrape", "Drum machine",
# "Water"). It says what a wav sounds like to it. It found that the old crash was "drum machine, xylophone" and the old scraping "waterfall", which no measurement had said (SOUND_NOTES.md 3b).
# It points at problems; a person's ears decide. The model is not in the repository and never ships.
#   pip install ai-edge-litert numpy scipy
#   curl -O https://storage.googleapis.com/mediapipe-models/audio_classifier/yamnet/float32/1/yamnet.tflite
#   YAMNET=yamnet.tflite python3 tools/sound/ear.py a.wav b.wav ...
import os, sys, zipfile
import numpy as np, scipy.signal as ss, scipy.io.wavfile as wf
from ai_edge_litert.interpreter import Interpreter

MODEL = os.environ.get('YAMNET', 'yamnet.tflite')
NAMES = zipfile.ZipFile(MODEL).read('yamnet_label_list.txt').decode().split('\n')
net = Interpreter(MODEL); net.allocate_tensors(); I = net.get_input_details()[0]; O = net.get_output_details()[0]; N = int(np.prod(I['shape']))


def score(x, sr):
    """one row of 521 scores for every quarter of a second"""
    x = x.astype(np.float32) / 32768; x = x.mean(1) if x.ndim > 1 else x; x = ss.resample_poly(x, 16000, sr).astype(np.float32); x = np.pad(x, (0, max(0, N - len(x)))); rows = []
    for s in range(0, len(x) - N + 1, N // 4):
        net.set_tensor(I['index'], x[s:s + N].reshape(I['shape'])); net.invoke(); rows.append(net.get_tensor(O['index'])[0].copy())
    return np.array(rows)


for f in sys.argv[1:]:
    sr, x = wf.read(f); m = score(x, sr).max(0); print(os.path.basename(f).ljust(36), ', '.join(f'{NAMES[i].strip()} {m[i]:.2f}' for i in np.argsort(-m)[:8]))
