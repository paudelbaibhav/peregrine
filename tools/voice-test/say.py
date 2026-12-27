"""One phone call between Maya and Kaji, in three quiet versions, then written down again by a listening model as a check.
Speaks only when Google itself says the key is on the free plan. Never prints the key or any project number."""
import base64, json, os, re, sys, time, urllib.request, urllib.error

KEY = os.environ["GEMINI_1"].strip()
API = "https://generativelanguage.googleapis.com/v1beta/"
OUT = sys.argv[1]; os.makedirs(OUT, exist_ok=True)

def clean(s): return re.sub(r"\d{6,}", "#", s.replace(KEY, "***"))

def call(path, body=None, timeout=170):
    req = urllib.request.Request(API + path, data=None if body is None else json.dumps(body).encode(),
                                 headers={"x-goog-api-key": KEY, "Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r: return r.status, json.load(r)
    except urllib.error.HTTPError as e: return e.code, clean(e.read().decode("utf8", "replace"))
    except Exception as e: return 0, clean(repr(e))

def free_plan():
    """Asks for things that can't succeed (a saved text far too short, a picture count of zero), so nothing can be charged;
    the refusal names the plan."""
    models = call("models?pageSize=1000")[1]["models"]
    print("models:", " ".join(m["name"][7:] for m in models))
    yes = False
    cache = [m["name"] for m in models if "createCachedContent" in m.get("supportedGenerationMethods", [])]
    for name in [n for n in cache if "pro" in n][:2] + [n for n in cache if "flash" in n][:1]:
        code, r = call("cachedContents", {"model": name, "ttl": "60s", "contents": [{"role": "user", "parts": [{"text": "hi"}]}]})
        t = r if isinstance(r, str) else json.dumps(r)
        print("PLAN cache", name, code, " ".join(clean(t).split())[:900]); yes |= bool(re.search(r"free.?tier", t, re.I))
    for m in [m["name"] for m in models if "predict" in m.get("supportedGenerationMethods", [])][:2]:
        code, r = call(m + ":predict", {"instances": [{"prompt": "a"}], "parameters": {"sampleCount": 0, "aspectRatio": "0:0"}})
        t = r if isinstance(r, str) else json.dumps(r)
        print("PLAN picture", m, code, " ".join(clean(t).split())[:500]); yes |= bool(re.search(r"free.?tier|billed users|paid plan", t, re.I))
    return yes

VOICE = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "call.json"), encoding="utf8"))

def speak(v):
    content = [{"type": "text", "text": t["text"], "annotations": [dict({"type": "speech_metadata", "speaker": t["who"]},
                **({"style": t["style"]} if t.get("style") else {}))]} for t in v["turns"]]
    return call("interactions", {"model": VOICE["model"], "input": [{"type": "user_input", "content": content}],
        "response_format": {"type": "audio"},
        "generation_config": {"speech_config": {"speakers": [{"speaker": k, "voice": n} for k, n in v["voices"].items()]}}})

def listen(b64):
    return call("interactions", {"model": "gemini-3.5-transcribe", "input": [{"type": "audio", "data": b64, "mime_type": "audio/wav"}],
        "generation_config": {"transcription_config": {"language_codes": ["ne-NP"]}}})

def find(r, kind):
    return [c for s in r.get("steps", []) if s.get("type") == "model_output" for c in s.get("content", []) if c.get("type") == kind]

if not free_plan() and os.environ.get("ALLOW") != "yes":
    print("STOP: Google did not say free plan; nothing spoken"); sys.exit(0)
print("FREE PLAN: go")
last = 0
for name, v in VOICE["versions"].items():
    for go in range(2):
        time.sleep(max(0, 21 - (time.time() - last))); last = time.time()
        code, r = speak(v)
        if code == 200: break
        print("SPEAK", name, code, " ".join(str(r).split())[:900])
        if code not in (0, 500, 503): break
    if code != 200: continue
    a = find(r, "audio")
    if not a: print("SPEAK", name, "no sound came", clean(json.dumps(r))[:600]); continue
    open(f"{OUT}/{name}.wav", "wb").write(base64.b64decode(a[-1]["data"]))
    print("SPEAK", name, "ok", len(a), "part(s)", a[-1].get("mime_type"), json.dumps(r.get("usage")))
    code, h = listen(a[-1]["data"])
    print("HEARD", name, code, h if isinstance(h, str) else h.get("output_text") or " ".join(c.get("text", "") for c in find(h, "text")) or clean(json.dumps(h, ensure_ascii=False))[:600])
