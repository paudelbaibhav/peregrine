"""Draws the shots of again.json on this computer's own graphics card, one after another, and makes the pieces that "Story finish" reads. Windows or Linux.
python pc.py test                 one picture, to see that it works and how long it takes
python pc.py                      everything in again.json; stop it with Ctrl+C whenever you like, it goes on where it was
python pc.py pieces pc-one        what is drawn so far, as pieces in tools/film/out/pc-one
Environment: GNM (gnm_body.npz; else it is looked for beside the pictures), PICTURES (where they go; else a folder "pictures" beside the repository), GPU (0)"""
import glob, json, os, subprocess, sys, time; from pathlib import Path
HERE = Path(__file__).resolve().parent; ROOT = HERE.parents[1]; PIC = Path(os.environ.get('PICTURES', ROOT.parent / 'pictures')); PIC.mkdir(parents=True, exist_ok=True); E = dict(os.environ, PYTHONUTF8='1', GPU=os.environ.get('GPU', '0'), GNM=os.environ.get('GNM', str(ROOT.parent / 'gnm_body.npz')))
def whole(p):      # (a picture that was cut off when the drawing stopped is drawn again)
    with open(p, 'rb') as f: f.seek(0, 2); n = f.tell(); f.seek(max(0, n - 12)); return n > 1000 and f.read()[4:8] == b'IEND'
def sweep(d):
    for p in d.glob('*.png'):
        if not whole(p): p.unlink()
def draw(film, when, out): return subprocess.run([sys.executable, '-u', str(HERE / 'blender' / 'film.py'), film, str(out), '1920', '1080', '40', when], cwd=HERE / 'blender', env=E).returncode
def main():
    a = sys.argv[1:]
    if not os.path.exists(E['GNM']): sys.exit('the body file is not there: ' + E['GNM'])
    if a[:1] == ['test']: r = draw('f_gift', '8', PIC / 'test'); print('look at', PIC / 'test' / 't8.png' if r == 0 else 'the error above'); return
    if a[:1] == ['pieces']:
        out = HERE / 'out' / a[1]; out.mkdir(parents=True, exist_ok=True)
        for d in sorted(p for p in PIC.iterdir() if p.is_dir() and p.name.startswith('f_')):
            sweep(d); L = sorted(int(p.stem) for p in d.glob('[0-9]*.png')); R = []
            for n in L: (R[-1].append(n) if R and R[-1][-1] == n - 1 and len(R[-1]) < 240 else R.append([n]))
            for old in out.glob(d.name + '_[0-9]*.mkv'): old.unlink()
            for r in R:
                if len(r) < 2: print('one picture alone, left out:', d.name, r[0]); continue
                subprocess.run(['ffmpeg', '-v', 'error', '-y', '-framerate', '24', '-start_number', str(r[0]), '-i', str(d / '%05d.png'), '-frames:v', str(len(r)), '-c:v', 'libx264', '-crf', '10', '-preset', 'medium', '-pix_fmt', 'yuv420p10le', str(out / f'{d.name}_{r[0]:05d}.mkv')], check=True); print(d.name, f'{r[0] / 24:.2f} to {(r[-1] + 1) / 24:.2f} s', len(r), 'pictures')
        return
    J = [(f, w) for f, W in json.load(open(HERE / 'again.json')).items() for w in W]; bad = []
    for turn in (1, 2):      # (what went wrong once is tried once more at the end)
        for f, w in (J if turn == 1 else bad[:]):
            x, y = map(float, w.split(':')); (PIC / f).mkdir(exist_ok=True); sweep(PIC / f); miss = [n for n in range(round(x * 24), round(y * 24)) if not (PIC / f / f'{n:05d}.png').exists()]
            if not miss: print(f, w, 'is there', flush=True); continue
            print(f'\n=== {f} {w}: {len(miss)} pictures to draw', time.strftime('%H:%M'), flush=True); r = draw(f, w, PIC / f); left = sum(not (PIC / f / f'{n:05d}.png').exists() for n in miss)
            if left and turn == 1: bad.append((f, w))
            print(f'=== {f} {w}:', 'done' if not left else f'{left} pictures missing (error {r})', flush=True)
    print('\nall there' if not bad else 'see above for what is missing')
if __name__ == '__main__':
    try: main()
    except KeyboardInterrupt: print('\nstopped; start it again and it goes on from here')
