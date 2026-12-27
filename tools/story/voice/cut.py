"""Cuts a take into its lines. python3 tools/story/voice/cut.py <folder with t1.flac ...> <folder for the lines> [t1 t2 ...]
Every line was asked for with a long pause after it. The quiet stretches are found, and the best way to share them out to the lines is worked out: long pauses between lines, short ones inside, each line about as long as its letters say."""
import json, os, subprocess, sys; import numpy as np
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
def share(S, W):      # S: stretches, W: how long each line should be -> for each line [first, last stretch]
    N, K = len(S), len(W); rate = sum(b - a for a, b in S) / sum(W); INF = 1e18; C = np.full((K + 1, N + 1), INF); B = np.zeros((K + 1, N + 1), int); C[0, 0] = 0
    for k in range(1, K + 1):
        for j in range(k, N + 1):
            for i in range(max(k - 1, j - 9), j):
                if C[k - 1, i] >= INF: continue
                d = (S[j - 1][1] - S[i][0]) / SR; want = W[k - 1] * rate / SR + .1; c = 2.2 * abs(np.log(max(.12, d) / want)) ** 1.5; inside = [(S[m + 1][0] - S[m][1]) / SR for m in range(i, j - 1)]; c += sum(max(0, g - .55) * 3 for g in inside)
                if i: g = (S[i][0] - S[i - 1][1]) / SR; c += max(0, .85 - g) * 4
                if C[k - 1, i] + c < C[k, j]: C[k, j] = C[k - 1, i] + c; B[k, j] = i
    R = []; j = N
    for k in range(K, 0, -1): i = B[k, j]; R.append((i, j - 1)); j = i
    return R[::-1], C[K, N]
if __name__ == '__main__':
    takes = json.loads(subprocess.run(['node', '-e', "import('" + os.path.join(here, 'cast.mjs') + "').then((m)=>console.log(JSON.stringify(Object.fromEntries(Object.keys(m.TAKES).map((n)=>[n,m.takeOf(n)])))))", 'x'], capture_output=True, text=True).stdout); report = {}
    for t in sys.argv[3:]:
        name, _, lim = t.partition(':'); x = load(f'{SRC}/{name}.flac'); L = takes[name]['turns']
        if lim: a, b = lim.split('-'); x = x[: int(float(b or 1e9) * SR)]; L = L[: int(a)] if a else L
        S = talk(x); R, c = share(S, [len(q['text'].replace('…', '')) + 3 for q in L]); print(name, len(S), 'stretches,', len(L), 'lines, cost', round(c, 1))
        for q, (i, j) in zip(L, R):
            a, b = max(0, S[i][0] - int(.05 * SR)), min(len(x), S[j][1] + int(.12 * SR)); y = x[a:b].copy(); f = int(.02 * SR); y[:f] *= np.linspace(0, 1, f); y[-f:] *= np.linspace(1, 0, f); (y * 32767).astype(np.int16).tofile(f'{OUT}/{q["id"]}.s16'); report[q['id']] = [name, round(a / SR, 2), round(b / SR, 2), round((b - a) / SR / max(1, len(q['text'])), 3), q['who']]
    json.dump(report, open(f'{OUT}/cut-{"-".join(x.split(":")[0] for x in sys.argv[3:])}.json', 'w'), indent=0)
    for k, v in report.items(): print(k, *v)
