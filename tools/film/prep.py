"""plan and pieces for .github/workflows/story-prep.yml: python3 prep.py plan | python3 prep.py jobs <n>     (what is asked for stands in prep.json)
prep.json: { act: [films], dump: { film: 'all' or [shots] }, wear: [name or name:sit], look: { film: [seconds] }, size: '960 540 24' }"""
import json, os, sys; H = os.path.dirname(os.path.abspath(__file__)); J = json.load(open(H + '/prep.json')); cut = lambda L, n: [L[i:i + n] for i in range(0, len(L), n)]
def shots(f): import re; s = open(f'{H}/blender/films/{f}.py').read(); return [f'{i:02d}' for i in range(len(re.findall(r't0=', s)))]
if sys.argv[1] == 'plan':
    act = J.get('act', []); P = [dict(film=f, shots=','.join(c)) for f, w in J.get('dump', {}).items() for c in cut(shots(f) if w == 'all' else w, J.get('at once', 3))]; P += [dict(film=f, shots='-') for f in act if f not in J.get('dump', {})]; W = [' '.join(c) for c in cut(J.get('wear', []), 3)]; L = [dict(film=f, at=','.join(map(str, c))) for f, w in J.get('look', {}).items() for c in cut(w, J.get('each', 2))]
    for k, v in (('places', P), ('wear', W), ('look', L), ('faces', [' '.join(c) for c in cut(J.get('faces', []), 2)])): print(f'{k}={json.dumps(v)}')
    print('fsize=' + J.get('fsize', '640 48')); print('size=' + J.get('size', '960 540 24'))
