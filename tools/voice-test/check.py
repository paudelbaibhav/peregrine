"""Says whether each name holds a key and whether Google accepts it. Lists models only: costs nothing."""
import json, os, re, urllib.request, urllib.error

def clean(s):
    for n in ("GEMINI_1", "GEMINI_API_KEY"):
        v = os.environ.get(n, "").strip()
        if v: s = s.replace(v, "***")
    return re.sub(r"\d{6,}", "#", s)[:500]

for n in ("GEMINI_1", "GEMINI_API_KEY"):
    key = os.environ.get(n, "")
    print(n, "is", "set" if key.strip() else "empty")
    if not key.strip(): continue
    if key != key.strip(): print("  (has a space or line break around it)")
    req = urllib.request.Request("https://generativelanguage.googleapis.com/v1beta/models?pageSize=1000",
                                 headers={"x-goog-api-key": key.strip()})
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            m = [x["name"] for x in json.load(r)["models"]]
        print("  Google accepts it;", len(m), "models; speech and transcription:",
              [x for x in m if "tts" in x or "transcribe" in x])
    except urllib.error.HTTPError as e:
        print("  Google answers", e.code, clean(e.read().decode("utf8", "replace")))
