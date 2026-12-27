"""The finished films: the stretches in their order, the colours, the sound, one file each, less than 24 MB. python3 tools/film/cut.py <folder of stretches> <folder of mix.py> <story/films> [names]"""
import glob, json, os, subprocess, sys
SRC, MIX, OUT = sys.argv[1:4]; os.makedirs(OUT, exist_ok=True)
GRADE = "eq=contrast=1.06:saturation=1.10:gamma=1.16,curves=r='0/0 0.25/0.245 0.5/0.515 0.75/0.775 1/1':g='0/0 0.25/0.248 0.5/0.505 0.75/0.765 1/1':b='0/0.012 0.25/0.255 0.5/0.495 0.75/0.74 1/0.97',vignette=PI/9,unsharp=5:5:0.35:5:5:0,noise=c0s=3:c0f=t"
SOFT = "scale=1920:1080:flags=lanczos,eq=contrast=1.02:saturation=1.02:gamma=1.08,vignette=PI/9,noise=c0s=3:c0f=t"      # (the corridor has its colours already)
for w in sorted(glob.glob(f'{MIX}/*.wav')):
    n = os.path.basename(w)[:-4]; parts = sorted(glob.glob(f'{SRC}/{n}_[0-9][0-9][0-9][0-9].mp4')); J = json.load(open(f'{MIX}/{n}.json'))
    if (len(sys.argv) > 4 and n not in sys.argv[4:]) or not parts: continue
    lst = f'/tmp/{n}.txt'; open(lst, 'w').write(''.join(f"file '{os.path.abspath(p)}'\n" for p in parts)); rate = int(min(5200, 23.2 * 8000 / J['length'] - 170)); base = ['ffmpeg', '-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', lst]
    f = (SOFT if n == 'f_hospital' else GRADE) + f",fade=t=in:st=0:d=0.35,fade=t=out:st={J['length'] - .7}:d=0.65,format=yuv420p"; enc = ['-vf', f, '-c:v', 'libx264', '-profile:v', 'high', '-preset', 'slow', '-b:v', f'{rate}k', '-maxrate', f'{rate * 2}k', '-bufsize', f'{rate * 3}k', '-g', '48', '-passlogfile', f'/tmp/{n}']
    subprocess.run(base + enc + ['-pass', '1', '-an', '-f', 'null', '/dev/null'], check=True); subprocess.run(base[:-2] + ['-i', lst, '-i', w] + enc + ['-pass', '2', '-map', '0:v', '-map', '1:a', '-c:a', 'aac', '-b:a', '160k', '-shortest', '-movflags', '+faststart', f'{OUT}/{n}.mp4'], check=True)
    json.dump(J, open(f'{OUT}/{n}.json', 'w'), ensure_ascii=False, separators=(',', ':')); print(n, len(parts), 'stretches', round(os.path.getsize(f'{OUT}/{n}.mp4') / 1e6, 1), 'MB', subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f'{OUT}/{n}.mp4'], capture_output=True, text=True).stdout.strip(), 's of', J['length'])
