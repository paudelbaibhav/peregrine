# One shot of the story's films drawn on Kaggle's graphics cards with Blender's Cycles (tools/film/blender/bench.py). Pushed by tools/kaggle/films.py into a private notebook of its own; runs as one cell.
import json, os, subprocess, sys, time, pathlib, re
JOB = json.loads(__JOB__); REPO, SHA = __REPO__, __SHA__
OUT = pathlib.Path('/kaggle/working/out'); OUT.mkdir(parents=True, exist_ok=True); T = pathlib.Path('/kaggle/temp'); T.mkdir(parents=True, exist_ok=True); G = T / 'game'; ENV = T / 'env/bin/python'
res = {'ok': False, 'id': JOB['id'], 'sha': SHA, 'stage': 'start', 'at': {}}; t0 = time.time()
def save(): res['seconds'] = round(time.time() - t0, 1); (OUT / 'result.json').write_text(json.dumps(res, indent=2))
def stage(n): res['stage'] = n; res['at'][n] = round(time.time() - t0, 1); print(f'[{time.time() - t0:.0f} s]', n, flush=True); save()
def run(c, **k): return subprocess.run(c, shell=True, check=True, executable='/bin/bash', **k)
try:
    res['gpu'] = subprocess.run(['nvidia-smi', '--query-gpu=name,driver_version', '--format=csv,noheader'], capture_output=True, text=True).stdout.strip().split('\n'); stage('fetch')
    run(f"git init -q {G} && cd {G} && git remote add origin https://github.com/{REPO}.git && git sparse-checkout set tools/film/blender terrain && git fetch -q --depth=1 --filter=blob:none origin {SHA} && git checkout -q FETCH_HEAD && git fetch -q --depth=1 origin claude/gnm-model && git show FETCH_HEAD:gnm_body.npz > {T}/gnm_body.npz")
    stage('install'); run('apt-get update -qq; apt-get install -y -qq libxi6 libxxf86vm1 libxfixes3 libxrender1 libxkbcommon0 libsm6 libgl1 libegl1 >/dev/null 2>&1; pip install -q uv'); run(f"uv venv -q --python 3.13 {T}/env && uv pip install -q --python {ENV} bpy==5.3.1 numpy scipy numba")
    env = {**os.environ, 'GNM': f'{T}/gnm_body.npz', 'DRESS': f'{T}/dress.npz', 'HELD': f'{T}/held.npz'}; B = G / 'tools/film/blender'
    stage('clothes'); a = subprocess.Popen([str(ENV), 'baby.py', env['HELD']], cwd=B, env=env); b = subprocess.Popen([str(ENV), 'dress.py', env['DRESS']], cwd=B, env=env); assert a.wait() == 0 and b.wait() == 0, 'clothes'
    w, h, spp = JOB['opt'].split(); n = JOB['pictures']
    def draw(k, cards, what, folder): return subprocess.Popen([str(ENV), 'bench.py', str(folder), w, h, spp, what], cwd=B, env={**env, 'GPU': str(k), 'SHARE': f'{k}/{cards}'}, stdout=open(OUT / f'card{k}.log', 'a'), stderr=subprocess.STDOUT)
    stage('first pictures'); p = draw(0, 1, ','.join(map(str, JOB['first'])), T / 'first'); assert p.wait() == 0, 'first pictures: ' + (OUT / 'card0.log').read_text()[-1500:]
    times = lambda: {m[0]: float(m[1]) for k in (0, 1) if (OUT / f'card{k}.log').exists() for m in re.findall(r'^([\d.]+) ([\d.]+) s$', (OUT / f'card{k}.log').read_text(), re.M)}
    res['first'] = times(); res['on'] = re.findall(r'draws on .*', (OUT / 'card0.log').read_text())[:1]; run(f'cp {T}/first/*.png {OUT}/'); save(); print(res['on'], res['first'], flush=True)
    if n:
        cards = max(1, len(res['gpu'])); stage('all pictures'); P = [draw(k, cards, f'0:{n / 24}', T / 'shot') for k in range(cards)]; assert all([p.wait() == 0 for p in P]), 'pictures'
        stage('film'); run(f"ffmpeg -v error -y -framerate 24 -i {T}/shot/%05d.png -c:v libx264 -crf 6 -preset slow -pix_fmt yuv444p10le {OUT}/{JOB['name']}.mkv"); res['drawn'] = len(list((T / 'shot').glob('*.png')))
    t = list(times().values()); res['seconds_a_picture'] = round(sum(t) / max(1, len(t)), 2); res['ok'] = True; stage('done')
except Exception as e: res['error'] = f'{type(e).__name__}: {e}'[:2500]
save(); print(json.dumps(res, indent=2))
