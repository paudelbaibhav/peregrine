"""Makes the test copy of the film code for the one shot test. The film code itself is only read.
       python one_shot_copy.py <folder of the repo> <folder for the copy>
What the copy can do more:  CLEAN=0 (the environment) draws a picture without the noise cleaning.
What it changes in "The secret": Bikram's close picture starts at 4.7 s instead of 8.6 s, so that B's line fits. Draw 4.7:11.9 only.
B's sound starts at 5.0 s: the lips shut at 7.31, 9.11 and 10.16 s, while his face is towards us. From about 11 s he turns away."""
import os, shutil, sys
src, out = os.path.join(sys.argv[1], 'tools', 'film'), os.path.join(sys.argv[2], 'film')
if os.path.exists(out): sys.exit(f'{out} is there already: delete it first')
if os.path.abspath(out).startswith(os.path.abspath(sys.argv[1]) + os.sep): sys.exit('the copy must not lie inside the films')
os.makedirs(out); shutil.copytree(os.path.join(src, 'blender'), os.path.join(out, 'blender'), ignore=shutil.ignore_patterns('__pycache__'))
[shutil.copy(os.path.join(src, f), out) for f in os.listdir(src) if f.endswith('.json')]
def change(f, old, new):
    p = os.path.join(out, 'blender', *f.split('/')); s = open(p, encoding='utf8').read()
    if s.count(old) != 1: sys.exit(f'{f}: "{old}" stands there {s.count(old)} times, not once. The film code has changed: look first')
    open(p, 'w', encoding='utf8', newline='\n').write(s.replace(old, new))
change('film.py', "R.resolution_x, R.resolution_y, sc.cycles.samples, R.filepath = keep; return", "R.resolution_x, R.resolution_y, sc.cycles.samples, R.filepath = keep; sc.cycles.use_denoising = os.environ.get('CLEAN') != '0'; return")      # (only after the lamp has been measured: that needs clean pictures)
change('films/f_secret.py', "t0=8.6, cam=F('bikram', 8.6, 13.9,", "t0=4.7, cam=F('bikram', 4.7, 13.9,")
print('copy ready:', out)
