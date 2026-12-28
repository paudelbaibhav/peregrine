"""Draws a shot of the story's films on Kaggle's graphics cards from GitHub Actions (tools/film/kaggle.json): signs in and pushes as drive.py does, into a private notebook of its own ("peregrine-films").
A queued or running notebook is never stopped from here: when the time is up it goes on at Kaggle and mode "fetch" brings the result later. What it is doing is written to tools/kaggle/state.json on the branch at every change."""
import json, os, pathlib, subprocess, sys, time; sys.path.insert(0, str(pathlib.Path(__file__).parent)); import drive
LANE = os.environ.get('LANE', 'a'); SLUG = 'peregrine-films' + ('' if LANE == 'a' else '-' + LANE); STATE = f'tools/kaggle/state_{LANE}.json'; BR = os.environ.get('GITHUB_REF_NAME', ''); job = json.loads((drive.ROOT / 'tools/film/kaggle.json').read_text()).get(LANE); out = pathlib.Path('kaggle_out').resolve(); out.mkdir(exist_ok=True)
def tell(files, note):      # -> the branch
    if not BR: return
    for f, d in files: (drive.ROOT / d).parent.mkdir(parents=True, exist_ok=True); (drive.ROOT / d).write_bytes(pathlib.Path(f).read_bytes())
    g = lambda *a: subprocess.run(['git', '-C', str(drive.ROOT), *a], capture_output=True).returncode; g('add', '-f', *[d for _, d in files]); g('commit', '-qm', f'Kaggle: {note} [skip ci]')
    for _ in range(12):
        if g('pull', '--rebase', '-q', 'origin', BR) == 0 and g('push', '-q', 'origin', f'HEAD:{BR}') == 0: return
        g('rebase', '--abort'); time.sleep(6)
def state(s, **k): f = out / 'state.json'; f.write_text(json.dumps({'id': job['id'], 'state': s, 'at': time.strftime('%H:%M:%S UTC', time.gmtime()), **k})); print('state:', s, k, flush=True); tell([(f, STATE)], s.lower())
was = json.loads((drive.ROOT / STATE).read_text()) if (drive.ROOT / STATE).exists() else {}
if not job or was.get('id') == job['id'] and was.get('state') not in ('REFUSED',): print('nothing new for this lane'); sys.exit(0)
os.environ['GITHUB_SHA'] = subprocess.check_output(['git', '-C', str(drive.ROOT), 'rev-parse', 'HEAD'], text=True).strip()      # (what the branch holds now, not when this was asked for)
api, user, kind = drive.sign_in(); ref = f'{user}/{SLUG}'
if job.get('mode') != 'fetch':
    mine = [k.ref.split('/')[-1] for k in (api.kernels_list(mine=True, page_size=100) or [])]; print(len(mine), 'notebooks there; ours', 'is' if SLUG in mine else 'is not', 'among them')
    if SLUG in mine and not job.get('again'): state('STOPPED', why='a notebook with this name is there already'); sys.exit(1)
    drive.KERNEL_SLUG = drive.KERNEL_TITLE = SLUG; t = drive.ROOT / 'tools/kaggle/kernel_template.py'; keep = t.read_text(); t.write_text((drive.ROOT / 'tools/kaggle/film_kernel.py').read_text()); drive.build_kernel(user, {**job, 'notebook_slug': SLUG, 'notebook_title': SLUG}, out / 'src'); t.write_text(keep)
    r = api.kernels_push(str(out / 'src'), acc='NvidiaTeslaT4')
    if r is None or r.error: state('REFUSED', why=str(getattr(r, 'error', 'no answer'))[:300].replace(user, '***')); sys.exit(1)
last = None; end = time.time() + 330 * 60; time.sleep(8)
while time.time() < end:
    try: s, m = drive.status_of(api, ref)
    except Exception as e: s, m = last, None; print(type(e).__name__)
    if s != last: state(s); last = s
    if s in ('COMPLETE', 'ERROR', 'CANCEL_ACKNOWLEDGED'): break
    time.sleep(20)
else: state(f'STILL {last}'); sys.exit(0)
drive.download(api, ref, out / 'k'); L = out / 'k/kaggle_kernel.log'; L.exists() and L.write_text(L.read_text().replace(user, '***')[-60000:]); F = [(f, f'tools/film/out/{job["id"]}/{f.name}') for f in [*(out / 'k').glob('out/*'), L] if f.exists()]; print([f[1] for f in F]); tell(F, 'the result')
