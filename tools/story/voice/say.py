"""Speaks the takes of ask.json with Google's speech model, and has a listening model write them down again as a check. Only inside the GitHub job (the key is the repo secret GEMINI_1), only when Google itself says that
the key is on the free plan. Never prints the key. One take is one request: the free plan allows only a few a day, so a take is long and is cut into its lines afterwards (cut.py)."""
import base64, json, os, re, sys, time, urllib.request, urllib.error
KEY = os.environ["GEMINI_1"].strip(); API = "https://generativelanguage.googleapis.com/v1beta/"; OUT = sys.argv[1]; os.makedirs(OUT, exist_ok=True)
clean = lambda s: re.sub(r"\d{6,}", "#", s.replace(KEY, "***"))
def call(path, body=None, timeout=600):
    req = urllib.request.Request(API + path, data=None if body is None else json.dumps(body).encode(), headers={"x-goog-api-key": KEY, "Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r: return r.status, json.load(r)
    except urllib.error.HTTPError as e: return e.code, clean(e.read().decode("utf8", "replace"))
    except Exception as e: return 0, clean(repr(e))
def free_plan():      # a text far too long is always refused, costs nothing, and the refusal names the plan
    big = {"contents": [{"role": "user", "parts": [{"text": "8315604297" * 200000}]}]}; yes = False
    for m in ("gemini-3.8-flash", "gemini-3.1-pro-preview"):
        code, r = call(f"models/{m}:generateContent", big, 170); t = r if isinstance(r, str) else "answered"; print("PLAN", m, code, re.findall(r'"(?:quotaId|quotaValue)": "([^"]*)"', t)); yes |= bool(re.search(r"free.?tier", t, re.I))
        if re.search(r"paid.?tier", t, re.I) and not re.search(r"free.?tier", t, re.I): return False
    return yes
ASK = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "ask.json"), encoding="utf8"))
find = lambda r, kind: [c for s in r.get("steps", []) if s.get("type") == "model_output" for c in s.get("content", []) if c.get("type") == kind]
def speak(v, model):
    content = [{"type": "text", "text": t["text"] + " <long pause>", "annotations": [{"type": "speech_metadata", "speaker": t["who"], "style": t["style"]}]} for t in v["turns"]]
    return call("interactions", {"model": model, "input": [{"type": "user_input", "content": content}], "response_format": {"type": "audio"}, "generation_config": {"speech_config": {"speakers": [{"speaker": k, "voice": n} for k, n in v["voices"].items()]}}})
def listen(b64):      # with the time of every word: cut.py goes by it
    return call("interactions", {"model": "gemini-3.5-transcribe", "input": [{"type": "audio", "data": b64, "mime_type": "audio/wav"}], "generation_config": {"transcription_config": {"language_codes": ["ne-NP"], "mode": {"type": "verbatim", "timestamp_granularities": ["word"]}}}})
heard_at = 0
def hear(name, b64, seconds):      # (the free plan hears about five minutes of sound a minute)
    global heard_at
    for go in range(4):
        time.sleep(max(0, heard_at - time.time())); code, h = listen(b64); heard_at = time.time() + max(20, seconds / 4.5)
        if code == 200: json.dump([[a.get("text"), a.get("start_offset"), a.get("end_offset")] for c in find(h, "text") for a in c.get("annotations", []) if a.get("type") == "word_info"], open(f"{OUT}/{name}.json", "w", encoding="utf8"), ensure_ascii=False); print("HEARD", name, (h.get("output_text") or "")[:300]); return
        print("HEARD", name, code, " ".join(str(h).split())[:300]); heard_at = time.time() + 62
code, m = call("models?pageSize=200"); print("MODELS", [x["name"][7:] for x in m.get("models", []) if "tts" in x["name"]] if isinstance(m, dict) else m[:200])
here = os.path.dirname(os.path.abspath(__file__))
for name in ASK.get("hear", []):
    f = f"{here}/takes/{name}.wav"; b = open(f, "rb").read(); hear(name, base64.b64encode(b).decode(), len(b) / 48000)
if not ASK["now"] and not ASK.get("hear"): print("nothing asked"); sys.exit(0)
if not free_plan(): print("STOP: Google did not say free plan; nothing spoken"); sys.exit(0)
last = 0
for name in ASK["now"]:
    for go in range(6):
        if not ASK["models"]: break
        time.sleep(max(0, 25 - (time.time() - last))); last = time.time(); code, r = speak(ASK["takes"][name], ASK["models"][0])
        if code == 200: print("BY", ASK["models"][0]); break
        print("SPEAK", name, ASK["models"][0], code, " ".join(str(r).split())[:900])
        if code == 429 or code == 404 or code == 400: ASK["models"].pop(0)      # each model has its own share of the day
        elif code not in (0, 500, 503): break
    if not ASK["models"]: print("the day's share is used up"); break
    if code != 200: continue
    a = find(r, "audio")
    if not a: print("SPEAK", name, "no sound came", clean(json.dumps(r))[:600]); continue
    for i, p in enumerate(a): open(f"{OUT}/{name}{'' if len(a) == 1 else f'-{i + 1}'}.wav", "wb").write(base64.b64decode(p["data"]))
    print("SPEAK", name, "ok", len(a), "part(s)", a[-1].get("mime_type"), json.dumps(r.get("usage")))
    b = base64.b64decode(a[-1]["data"]); hear(name, a[-1]["data"], len(b) / 48000)
