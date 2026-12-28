# The story's films drawn on Kaggle's graphics cards with Blender's Cycles (tools/film/blender/film.py): JOB = { id, films: { film: '0:51' or '2,5.5' }, opt: 'w h samples', hours }. Pushed by tools/kaggle/films.py into a private notebook of its own; runs as one cell.
import json, os, subprocess, sys, time, pathlib, re
JOB = json.loads(__JOB__); REPO, SHA = __REPO__, __SHA__
OUT = pathlib.Path('/kaggle/working/out'); OUT.mkdir(parents=True, exist_ok=True); T = pathlib.Path('/kaggle/temp'); T.mkdir(parents=True, exist_ok=True); G = T / 'game'; ENV = T / 'env/bin/python'
res = {'ok': False, 'id': JOB['id'], 'sha': SHA, 'stage': 'start', 'at': {}}; t0 = time.time()
def save(): res['seconds'] = round(time.time() - t0, 1); (OUT / 'result.json').write_text(json.dumps(res, indent=2))
def stage(n): res['stage'] = n; res['at'][n] = round(time.time() - t0, 1); print(f'[{time.time() - t0:.0f} s]', n, flush=True); save()
def run(c, **k): return subprocess.run(c, shell=True, check=True, executable='/bin/bash', **k)
try:
    res['gpu'] = subprocess.run(['nvidia-smi', '--query-gpu=name,driver_version', '--format=csv,noheader'], capture_output=True, text=True).stdout.strip().split('\n'); stage('fetch')
    run(f"git init -q {G} && cd {G} && git remote add origin https://github.com/{REPO}.git && git sparse-checkout set tools/film/blender tools/film/made tools/film/scenes terrain story/faces voice && (git fetch -q --depth=1 --filter=blob:none origin {JOB.get('branch', SHA)} || git fetch -q --depth=1 --filter=blob:none origin {SHA}) && git checkout -q FETCH_HEAD && git fetch -q --depth=1 origin claude/gnm-model && git show FETCH_HEAD:gnm_body.npz > {T}/gnm_body.npz")
    res['sha'] = subprocess.run(['git', '-C', str(G), 'rev-parse', 'HEAD'], capture_output=True, text=True).stdout.strip()      # (what the branch held when the card came, not when the run went in line)
    stage('install'); run('apt-get update -qq; apt-get install -y -qq libxi6 libxxf86vm1 libxfixes3 libxrender1 libxkbcommon0 libsm6 libgl1 libegl1 >/dev/null 2>&1; pip install -q uv'); run(f"uv venv -q --python 3.13 {T}/env && uv pip install -q --python {ENV} bpy==5.3.1 numpy scipy numba pillow")
    env = {**os.environ, 'GNM': f'{T}/gnm_body.npz', 'DEADLINE': str(t0 + JOB.get('hours', 8) * 3600)}; B = G / 'tools/film/blender'; w, h, spp = JOB['opt'].split(); cards = max(1, len(res['gpu'])); D = T / 'pictures'; stage('pictures')
    def draw(k):      # one card: its share of the shots, film after film
        c = ' ; '.join(f"{ENV} film.py {f} {D}/{f} {w} {h} {spp} {at} || echo FAILED {f} ; touch {T}/left_{f}_{k}" for f, at in JOB['films'].items() if f not in away); return subprocess.Popen(c, shell=True, cwd=B, env={**env, 'GPU': str(k), 'SHARE': f'{k}/{cards}', 'CLAIM': str(T / 'taken')}, stdout=open(OUT / f'card{k}.log', 'a'), stderr=subprocess.STDOUT)
    times = lambda: {f'{k}:{i}': float(m[1]) for k in range(cards) if (OUT / f'card{k}.log').exists() for i, m in enumerate(re.findall(r'^([\d.]+) ([\d.]+) s$', (OUT / f'card{k}.log').read_text(), re.M))}
    res['parts'] = {}; away = set()
    def whole(p):      # (a picture cut off when a card fell over is thrown away)
        with open(p, 'rb') as h: h.seek(0, 2); n = h.tell(); h.seek(max(0, n - 12)); ok = h.read()[4:8] == b'IEND'
        if not ok: p.unlink()
        return ok
    def put_away(f):      # every unbroken row of pictures becomes one piece: <film>_<first picture>.mkv
        L = sorted(int(p.stem) for p in list((D / f).glob('[0-9]*.png')) if whole(p)); R = []
        for n in L: (R[-1].append(n) if R and R[-1][-1] == n - 1 and len(R[-1]) < 240 else R.append([n]))
        for r in R:
            if len(r) < 2: run(f"cp {D}/{f}/{r[0]:05d}.png {OUT}/{f}_{r[0]:05d}.png"); continue
            run(f"ffmpeg -v error -y -framerate 24 -start_number {r[0]} -i {D}/{f}/%05d.png -frames:v {len(r)} -c:v libx264 -crf {JOB.get('crf', 10)} -preset medium -pix_fmt yuv420p10le {OUT}/{f}_{r[0]:05d}.mkv"); res['parts'][f'{f}_{r[0]:05d}'] = len(r); [(D / f / f'{n:05d}.png').unlink() for n in r]
        for p in (D / f).glob('t*.png'): run(f"cp {p} {OUT}/{f}_{p.name}")
        away.add(f); save()
    def try_away(f):      # (what goes wrong with one film stops nothing)
        try: put_away(f)
        except Exception as e: res.setdefault('not put away', {})[f] = str(e)[:300]; save()
    for turn in (1, 2):      # (a second turn draws what a card stumbled over; pictures that are there stay)
        P = [draw(k) for k in range(cards if turn == 1 else 1)]      # (the second time alone, with all the memory)
        while any(p.poll() is None for p in P):
            for _ in range(15):      # (when the memory runs out the whole run would be lost: then the larger of the two gives way, and its shot is drawn later, alone)
                time.sleep(2); M = {}
                for q in pathlib.Path('/proc').glob('[0-9]*'):
                    try: c = (q / 'cmdline').read_bytes(); M[int(q.name)] = int(re.search(r'VmRSS:\s+(\d+)', (q / 'status').read_text())[1]) / 1e6 if b'film.py' in c and b'python' in c.split(b'\0')[0] else 0
                    except Exception: pass
                res['most memory'] = round(max(res.get('most memory', 0), sum(M.values())), 1); free = int(re.search(r'MemAvailable:\s+(\d+)', open('/proc/meminfo').read())[1]) / 1e6
                if M and (free < 1.8 or sum(M.values()) > 27) and max(M.values()) > 3: big = max(M, key=M.get); print('memory: gives way', big, round(M[big], 1), 'GB', flush=True); os.kill(big, 9); res['gave way'] = res.get('gave way', 0) + 1; time.sleep(4)
            v = list(times().values()); res['drawn'] = len(v); res['seconds_a_picture'] = round(sum(v) / max(1, len(v)), 2); save()
            for f in JOB['films']:
                if f not in away and all((T / f'left_{f}_{k}').exists() for k in range(cards)) and not any(f'FAILED {f}' in (OUT / f'card{k}.log').read_text().split('\n') for k in range(cards)): try_away(f)
        if turn == 2 or time.time() > float(env['DEADLINE']) or not any('FAILED' in (OUT / f'card{k}.log').read_text() for k in range(cards)): break
        run(f"mv {T}/taken {T}/taken1; rm -f {T}/left_*"); [whole(p) for p in D.glob('*/*.png')]; res['again'] = True
    res['failed'] = [l for k in range(cards) for l in (OUT / f'card{k}.log').read_text().split('\n') if ('FAILED' in l or 'Error' in l) and 'WARNING' not in l and 'wrapt' not in l and 'sitecustomize' not in l][:20]
    stage('films'); [try_away(f) for f in JOB['films'] if f not in away]
    t = list(times().values()); res['seconds_a_picture'] = round(sum(t) / max(1, len(t)), 2); res['ok'] = not res['failed']; stage('done')
except Exception as e: res['error'] = f'{type(e).__name__}: {e}'[:2500]
save(); print(json.dumps(res, indent=2))
