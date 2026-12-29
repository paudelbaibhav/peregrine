"""Has listening models write down each cut clip, without telling them what was asked for. Uses say.py's own key step and its free plan check (everything above its first call). Saves after every clip."""
import base64, glob, json, os, sys, time
from concurrent.futures import ThreadPoolExecutor
here = os.path.dirname(os.path.abspath(__file__)); src = open(os.path.join(here, "..", "voice", "say.py"), encoding="utf8").read().split('ASK = json.load')[0]; sys.argv = ["say.py", "heard"]; exec(src)
if not free_plan(): print("STOP: Google did not say free plan"); sys.exit(0)
find = lambda r, kind: [c for s in r.get("steps", []) if s.get("type") == "model_output" for c in s.get("content", []) if c.get("type") == kind]
Q = "Listen to this short Nepali recording. 1) Write in Devanagari exactly what is said, word by word, every small word, repeated word, echo word and broken-off word included. Do not correct or complete anything. 2) List every sound that is not a word (breath, sigh, click, noise) with its time in seconds. Write 'none' if there is none."
def t(n, b):
    c, r = call("interactions", {"model": "gemini-3.5-transcribe", "input": [{"type": "audio", "data": b, "mime_type": "audio/flac"}], "generation_config": {"transcription_config": {"language_codes": ["ne-NP"], "mode": {"type": "verbatim", "timestamp_granularities": ["word"]}}}}, 45)
    return n, "transcribe", [[a.get("text"), a.get("start_offset"), a.get("end_offset")] for q in find(r, "text") for a in q.get("annotations", []) if a.get("type") == "word_info"] if c == 200 else [c, str(r)[:300]]
def g(n, b):
    c, r = call("models/gemini-3.8-flash:generateContent", {"contents": [{"role": "user", "parts": [{"inlineData": {"mimeType": "audio/flac", "data": b}}, {"text": Q}]}]}, 100)
    return n, "flash", "".join(p.get("text", "") for p in r["candidates"][0].get("content", {}).get("parts", [])) if c == 200 else [c, str(r)[:300]]
out = {}; os.makedirs("heard", exist_ok=True); old = os.path.join(here, "takes", "heard.json")      # the free plan lets the transcriber answer 3 times a minute
if os.path.exists(old): out = json.load(open(old, encoding="utf8"))
for f in sorted(glob.glob(os.path.join(here, "clips", "*.flac"))):
    n, b = os.path.basename(f)[:-5], base64.b64encode(open(f, "rb").read()).decode()
    for go in range(2):
        time.sleep(21); n, k, v = t(n, b); out.setdefault(n, {})[k] = v
        if not (v and isinstance(v[0], int)): break
    print(n, k, json.dumps(v, ensure_ascii=False), flush=True); json.dump(out, open("heard/heard.json", "w", encoding="utf8"), ensure_ascii=False, indent=1)
