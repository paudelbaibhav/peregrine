"""Cuts a take into its lines. python3 tools/story/voice/cut.py <folder with t1.flac ...> <folder for the lines> [t1 t2 ...]
Every line was asked for with a long pause after it. What the listener wrote down, with the time of every word (tN.json, say.py), is laid over the lines that were asked for; each cut goes into the longest quiet place near where one line ends and the next begins."""
import json, os, re, subprocess, sys; import numpy as np
SRC, OUT = sys.argv[1], sys.argv[2]; os.makedirs(OUT, exist_ok=True); SR = 24000; here = os.path.dirname(os.path.abspath(__file__))
def load(f): return np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', f, '-ac', '1', '-ar', str(SR), '-f', 's16le', '-'], capture_output=True).stdout, np.int16).astype(np.float32) / 32768
def talk(x):      # stretches of voice: [start, end] in samples
    n = SR // 100; e = np.sqrt(np.convolve(x * x, np.ones(n * 2) / (n * 2), 'same')[::n]); th = max(.0035, np.percentile(e, 95) * .035); on = e > th; L = []; i = 0
    while i < len(on):
        if on[i]:
            j = i
            while j < len(on) and on[j]: j += 1
            if j - i >= 3: L.append([i * n, j * n]); 
            i = j
        else: i += 1
    M = []
    for a, b in L:
        if M and a - M[-1][1] < .16 * SR: M[-1][1] = b
        else: M.append([a, b])
    return M
def share(S, words, L, end):      # S: stretches of voice, words: what the listener wrote down with its times, L: the lines -> [from, to] in samples for each line
    keep = lambda t: re.sub(r'[^\u0904-\u0939\u0958-\u0961\u093e-\u094c0-9A-Za-z]', '', t)
    A = [(c, k) for k, q in enumerate(L) for c in keep(q['text'])]; B = [(c, a, b) for w, a, b in words for c in keep(w)]; a = np.array([ord(c) for c, _ in A]); b = np.array([ord(c) for c, _, _ in B])
    H = np.zeros((len(a) + 1, len(b) + 1), np.float32)      # the best way to lay the two texts over each other
    H[:, 0] = -np.arange(len(a) + 1) * .6; H[0] = -np.arange(len(b) + 1) * .6; r = np.arange(len(b) + 1) * .6
    for i in range(1, len(a) + 1):
        d = np.maximum(H[i - 1, :-1] + np.where(b == a[i - 1], 1, -.7), H[i - 1, 1:] - .6); m = np.maximum.accumulate(np.concatenate([[H[i, 0]], d + r[1:]])); H[i] = m - r
    i, j = len(a), len(b); T = [[] for _ in L]
    while i and j:
        s = 1 if a[i - 1] == b[j - 1] else -.7
        if abs(H[i, j] - H[i - 1, j - 1] - s) < 1e-3: i -= 1; j -= 1; (s > 0 and T[A[i][1]].append(B[j][1:]))
        elif abs(H[i, j] - H[i - 1, j] + .6) < 1e-3: i -= 1
        else: j -= 1
    R = []; hit = [len(t) / max(1, len(keep(q['text']))) for t, q in zip(T, L)]
    span = [(sorted(x for x, _ in t)[len(t) // 12], sorted(y for _, y in t)[-1 - len(t) // 12]) if t else None for t in T]
    gaps = [(S[k][1] / SR, S[k + 1][0] / SR) for k in range(len(S) - 1)]; cut = [0.]
    for k in range(len(L) - 1):
        if not span[k] or not span[k + 1]: cut.append(None); continue
        lo, hi = span[k][1], span[k + 1][0]; best = max(gaps, key=lambda g: min(1.6, g[1] - g[0]) - 1.1 * max(0, lo - .15 - g[1]) - 1.1 * max(0, g[0] - hi - .15) - .5 * max(0, lo - .1 - (g[0] + g[1]) / 2) - .5 * max(0, (g[0] + g[1]) / 2 - hi - .1)); cut.append(sum(best) / 2)
    cut.append(end); last = max(k for k, q in enumerate(span) if q); cut[last + 1] = end if last + 1 < len(L) else cut[last + 1]
    for k in range(len(L)):
        if cut[k] is None or cut[k + 1] is None: R.append(None); continue
        I = [s for s in S if s[0] / SR >= cut[k] - .01 and s[1] / SR <= cut[k + 1] + .01]; R.append((I[0][0], I[-1][1]) if I else None)
    return R, hit
def short(y, most=.75):      # a silence inside a line is never longer than this
    T = talk(y); P = [y[:T[0][0]]] if T else [y]
    for k, (a, b) in enumerate(T): P.append(y[a:b]); g = y[b:T[k + 1][0] if k + 1 < len(T) else len(y)]; n = int(most * SR); P.append(g if len(g) <= n or k + 1 == len(T) else np.concatenate([g[:n // 2], g[-n // 2:]]))
    return np.concatenate(P)
if __name__ == '__main__':
    takes = json.loads(subprocess.run(['node', '-e', "import('" + os.path.join(here, 'cast.mjs') + "').then((m)=>console.log(JSON.stringify(Object.fromEntries(Object.keys(m.TAKES).map((n)=>[n,m.takeOf(n)])))))", 'x'], capture_output=True, text=True).stdout); report = {}
    for t in sys.argv[3:]:
        name, _, lim = t.partition(':'); x = load(f'{SRC}/{name}.flac'); L = takes[name]['turns']
        if lim: a, b = lim.split('-'); x = x[: int(float(b or 1e9) * SR)]; L = L[: int(a)] if a else L
        S = talk(x); num = lambda v: float(str(v).rstrip('s') or 0); W = [(w, num(a), num(b)) for w, a, b in json.load(open(f'{SRC}/{name}.json', encoding='utf8')) if num(a) < len(x) / SR]; R, hit = share(S, W, L, len(x) / SR + 1); print(name, len(S), 'stretches,', len(L), 'lines')
        for q, r, h in zip(L, R, hit):
            if r is None or h < .35: print('NOT FOUND', q['id'], q['text'], round(h, 2)); continue
            a, b = max(0, r[0] - int(.05 * SR)), min(len(x), r[1] + int(.12 * SR)); y = x[a:b].copy(); y = short(y); b = a + len(y); f = int(.02 * SR); y[:f] *= np.linspace(0, 1, f); y[-f:] *= np.linspace(1, 0, f); (y * 32767).astype(np.int16).tofile(f'{OUT}/{q["id"]}.s16'); report[q['id']] = [name, round(a / SR, 2), round(b / SR, 2), round((b - a) / SR / max(1, len(q['text'])), 3), round(h, 2), q['who']]
    json.dump(report, open(f'{OUT}/cut-{"-".join(x.split(":")[0] for x in sys.argv[3:])}.json', 'w'), indent=0)
    for k, v in report.items(): print(k, *v)
