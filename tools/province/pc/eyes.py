"""The strong PC looks at the new world for me: pictures and speed from a real graphics card, in Edge, without a window.

    C:\\Baibhav\\env\\Scripts\\python.exe eyes.py --root C:\\Baibhav

It works by itself: fetches the newest state of the branch, does what jobs.json there asks for (a job it has done before is not done again), sends the results to the branch
claude/sudurpashchim-pc-results with the PC's own key, and looks for new jobs every minute. Everything it writes is in <root>\\road; nothing is installed and no setting changes: delete that
folder and it is gone. To stop it: make the file <root>\\road\\stop. It can be started again at any time and goes on where it was. It stops by itself after `--idle` hours without a new job."""
import argparse, base64, glob, json, os, shutil, socket, struct, subprocess, sys, time, traceback, urllib.request

A = argparse.ArgumentParser(); A.add_argument('--root', default=r'C:\Baibhav'); A.add_argument('--idle', type=float, default=10); A.add_argument('--once', action='store_true'); A.add_argument('--local', help='a folder with the game already in it (for a try without git)'); A.add_argument('--browser')
a = A.parse_args(); HOME = os.path.join(a.root, 'road'); GAME = a.local or os.path.join(HOME, 'game'); OUT = os.path.join(HOME, 'results'); os.makedirs(HOME, exist_ok=True)
REPO, BRANCH, BACK = 'git@github.com:paudelbaibhav/peregrine.git', 'claude/sudurpashchim-road-1-anaplo', 'claude/sudurpashchim-pc-results'; PORT, CDP = 8127, 9347; HIDE = {'creationflags': 0x08000000} if os.name == 'nt' else {}
def say(*w):
    line = time.strftime('%H:%M:%S ') + ' '.join(str(x) for x in w); print(line, flush=True); open(os.path.join(HOME, 'log.txt'), 'a', encoding='utf-8').write(line + '\n')
stopped = lambda: os.path.exists(os.path.join(HOME, 'stop'))

def find(*names):
    for n in names:
        for p in glob.glob(n, recursive=True):
            if os.path.isfile(p): return p
GIT = find(os.path.join(a.root, 'git', 'cmd', 'git.exe'), os.path.join(a.root, '*', 'cmd', 'git.exe'), os.path.join(a.root, '*', '*', 'cmd', 'git.exe')) or shutil.which('git')
KEY = next((p for p in sorted(glob.glob(os.path.join(a.root, 'key', '*'))) if os.path.isfile(p) and not p.endswith('.pub') and b'PRIVATE KEY' in open(p, 'rb').read(200)), None)
def git(*w, cwd=None, ok=False):
    env = dict(os.environ, GIT_TERMINAL_PROMPT='0'); hosts = os.path.join(HOME, 'known_hosts').replace('\\', '/')
    if KEY: env['GIT_SSH_COMMAND'] = f'ssh -i "{KEY.replace(chr(92), "/")}" -o IdentitiesOnly=yes -o StrictHostKeyChecking=accept-new -o UserKnownHostsFile="{hosts}"'
    r = subprocess.run([GIT, '-c', 'core.longpaths=true', '-c', 'user.name=Strong PC', '-c', 'user.email=pc@localhost', *w], cwd=cwd, env=env, capture_output=True, text=True, encoding='utf-8', errors='replace', **HIDE)
    if r.returncode and not ok: raise RuntimeError('git ' + ' '.join(w[:3]) + ': ' + r.stderr[-400:])
    return r.stdout.strip()

def newest():
    if a.local: return 'local'
    if not os.path.isdir(os.path.join(GAME, '.git')):
        say('fetching the game (without the film pictures)'); git('clone', '--filter=blob:none', '--no-checkout', '--depth', '1', '--single-branch', '-b', BRANCH, REPO, GAME); git('sparse-checkout', 'set', '--no-cone', '/*', '!/tools/film/', '!/4k/', '!/mauntaains/', '!/kaggle/', cwd=GAME); git('checkout', BRANCH, cwd=GAME)
    else: git('fetch', '--depth', '1', 'origin', BRANCH, cwd=GAME); git('reset', '--hard', 'FETCH_HEAD', cwd=GAME)
    return git('rev-parse', '--short', 'HEAD', cwd=GAME)
def send(job):
    if a.local: return
    if not os.path.isdir(os.path.join(OUT, '.git')):
        shutil.rmtree(OUT, ignore_errors=True); os.makedirs(OUT); git('init', '-b', BACK, cwd=OUT); git('remote', 'add', 'origin', REPO, cwd=OUT)
        if git('ls-remote', '--heads', 'origin', BACK, cwd=OUT): git('fetch', '--depth', '1', 'origin', BACK, cwd=OUT); git('reset', '--hard', 'FETCH_HEAD', cwd=OUT)
    shutil.copytree(os.path.join(HOME, 'done', job), os.path.join(OUT, job), dirs_exist_ok=True); shutil.copy(os.path.join(HOME, 'log.txt'), os.path.join(OUT, 'log.txt')); git('add', '-A', cwd=OUT)
    if git('status', '--porcelain', cwd=OUT): git('commit', '-m', f'Results of job {job}', cwd=OUT)
    for k in range(4):
        try: git('push', 'origin', f'HEAD:refs/heads/{BACK}', cwd=OUT); return
        except RuntimeError as e: say('push', e); time.sleep(5 * 2 ** k); git('fetch', '--depth', '20', 'origin', BACK, cwd=OUT, ok=True); git('rebase', 'FETCH_HEAD', cwd=OUT, ok=True)

class Page:      # Edge over its own line (the DevTools protocol): just enough of a WebSocket, nothing to install
    def __init__(s, url):
        host, path = url[5:].split('/', 1); h, p = host.split(':'); s.k = socket.create_connection((h, int(p)), timeout=30); s.k.sendall(f'GET /{path} HTTP/1.1\r\nHost: {host}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: {base64.b64encode(os.urandom(16)).decode()}\r\nSec-WebSocket-Version: 13\r\n\r\n'.encode()); s.b = b''
        while b'\r\n\r\n' not in s.b: s.b += s.k.recv(4096)
        s.b = s.b.split(b'\r\n\r\n', 1)[1]; s.n = 0; s.words = []
    def need(s, n):
        while len(s.b) < n:
            d = s.k.recv(1 << 20)
            if not d: raise ConnectionError('Edge has gone')
            s.b += d
        r, s.b = s.b[:n], s.b[n:]; return r
    def read(s):
        out = b''
        while True:
            h = s.need(2); n = h[1] & 127; n = struct.unpack('!H', s.need(2))[0] if n == 126 else struct.unpack('!Q', s.need(8))[0] if n == 127 else n; d = s.need(n)
            if h[0] & 15 in (0, 1, 2): out += d
            if h[0] & 128 and h[0] & 15 in (0, 1, 2): return json.loads(out)
    def ask(s, method, limit=600, **params):
        s.n += 1; d = json.dumps({'id': s.n, 'method': method, 'params': params}).encode(); m = os.urandom(4); n = len(d); s.k.sendall(bytes([0x81]) + (bytes([0x80 | n]) if n < 126 else b'\xfe' + struct.pack('!H', n) if n < 65536 else b'\xff' + struct.pack('!Q', n)) + m + bytes(c ^ m[i & 3] for i, c in enumerate(d))); end = time.time() + limit; s.k.settimeout(limit)
        while time.time() < end:
            r = s.read()
            if r.get('id') == s.n:
                if 'error' in r: raise RuntimeError(f"{method}: {r['error'].get('message')}")
                return r['result']
            if r.get('method') == 'Runtime.consoleAPICalled': s.note(r['params']['type'] + ' ' + ' '.join(str(x.get('value', x.get('description', ''))) for x in r['params']['args']))
            if r.get('method') == 'Runtime.exceptionThrown': s.note('EXCEPTION ' + json.dumps(r['params']['exceptionDetails'].get('exception', {}).get('description', ''))[:900])
        raise TimeoutError(method)
    def note(s, t):
        if t[:200] not in [w[:200] for w in s.words[-60:]] and len(s.words) < 400: s.words.append(t[:900])
    def js(s, code, limit=600):
        r = s.ask('Runtime.evaluate', limit, expression=code, awaitPromise=True, returnByValue=True)
        if 'exceptionDetails' in r: raise RuntimeError(json.dumps(r['exceptionDetails'])[:500])
        return r['result'].get('value')
    def until(s, code, limit=300):
        end = time.time() + limit
        while time.time() < end:
            if s.js(code): return True
            time.sleep(0.1)
        raise TimeoutError(code)

def edge(size):
    exe = a.browser or find(r'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe', r'C:\Program Files\Microsoft\Edge\Application\msedge.exe'); more = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] if a.browser else ['--use-angle=d3d11']
    p = subprocess.Popen([exe, '--headless=new', f'--remote-debugging-port={CDP}', f'--user-data-dir={os.path.join(HOME, "edge")}', f'--window-size={size[0]},{size[1]}', '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--disable-sync', '--disable-background-networking', '--disable-frame-rate-limit', '--disable-gpu-vsync', '--ignore-gpu-blocklist', '--force-high-performance-gpu', '--autoplay-policy=no-user-gesture-required', '--enable-precise-memory-info', *more, 'about:blank'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, **HIDE)
    for _ in range(100):
        try:
            t = [x for x in json.load(urllib.request.urlopen(f'http://127.0.0.1:{CDP}/json', timeout=3)) if x['type'] == 'page']
            if t: g = Page(t[0]['webSocketDebuggerUrl']); g.ask('Runtime.enable'); g.ask('Page.enable'); g.ask('Emulation.setDeviceMetricsOverride', width=size[0], height=size[1], deviceScaleFactor=1, mobile=False); return p, g
        except (OSError, ValueError): pass
        time.sleep(0.2)
    raise RuntimeError('Edge did not open')

CAM = """((s,h,f,ah,th)=>{const P=window.__trackPoints,n=P.length,q=P[((s|0)%n+n)%n],z=P[((s+ah|0)%n+n)%n];return [q.x,q.y,h,z.x,z.y,th,f]})"""
SET = """((a)=>{const g=window.__ground,z=window.__view.cam,[x,y,h,tx,ty,th,f]=a;z.carS=null;z.cam={pos:[x,g(x,y)+h,-y],target:[tx,g(tx,ty)+th,-ty],fov:f||60};window.__view.again();return true})"""
INFO = "JSON.stringify((()=>{const r=window.__renderer,i=r.info,g=r.getContext(),d=g.getExtension('WEBGL_debug_renderer_info');return {chip:g.getParameter(d?d.UNMASKED_RENDERER_WEBGL:g.RENDERER),geometries:i.memory.geometries,textures:i.memory.textures,heap:performance.memory&&Math.round(performance.memory.usedJSHeapSize/1e6),land:window.__land&&window.__land.stats}})())"
def picture(g, path, q=82): open(path, 'wb').write(base64.b64decode(g.ask('Page.captureScreenshot', format='webp', quality=q)['data']))

def work(job, commit):
    d = os.path.join(HOME, 'done', job['id']); os.makedirs(d, exist_ok=True); size = job.get('size', [1600, 900]); rep = {'job': job['id'], 'commit': commit, 'runs': []}; web = subprocess.Popen([sys.executable, 'serve.py', str(PORT)], cwd=GAME, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, **HIDE)
    try:
        for run in job['runs']:
            if stopped(): break
            name = run['name']; say('run', job['id'], name); R = {'name': name, 'views': []}; rep['runs'].append(R); p = None
            try:
                p, g = edge(run.get('size', size)); shot = run.get('kind', 'views') == 'views'; t = time.time()
                if run.get('before'): g.ask('Page.addScriptToEvaluateOnNewDocument', source=run['before'])
                g.ask('Page.navigate', url=f"http://localhost:{PORT}/?world=sudurpashchim&adapt=off&{run.get('query', '')}" + (f"&view={run.get('view', '01_lap')}" if shot else ''))
                if shot:
                    g.until('window.__shotReady===true', 400); R['open'] = round(time.time() - t, 1); R['info'] = json.loads(g.js(INFO))
                    for v in run['views']:
                        if stopped(): break
                        t = time.time(); cam = v.get('cam') or g.js(CAM + '(' + ','.join(str(x) for x in (v['s'], v.get('h', 1.45), v.get('fov', 62), v.get('ahead', 40), v.get('look', 1.6))) + ')')
                        try: g.js(SET + '(' + json.dumps(cam) + ')'); g.until('window.__shotReady===true', 240); picture(g, os.path.join(d, f"{name}-{v['name']}.webp")); R['views'].append([v['name'], round(time.time() - t, 2)])
                        except (TimeoutError, RuntimeError) as e: R['views'].append([v['name'], str(e)[:300]])
                    R['after'] = json.loads(g.js(INFO))
                else:
                    g.until("!!window.__renderer&&!document.getElementById('loading')", 400); R['open'] = round(time.time() - t, 1); R['info'] = json.loads(g.js(INFO)); time.sleep(run.get('rest', 2))
                    for st in run.get('steps', []):
                        if 'js' in st: R['views'].append(g.js(st['js'], st.get('limit', 1200)))
                        if 'until' in st: g.until(st['until'], st.get('limit', 1200))
                        if 'wait' in st: time.sleep(st['wait'])
                        if 'shot' in st: picture(g, os.path.join(d, f"{name}-{st['shot']}.webp"))
                    R['after'] = json.loads(g.js(INFO))
                R['words'] = g.words[-80:]
            except Exception as e: R['error'] = traceback.format_exc()[-900:]; say('error', e)
            finally:
                if p: p.kill(); p.wait()
                json.dump(rep, open(os.path.join(d, 'report.json'), 'w', encoding='utf-8'), indent=1)
    finally: web.kill(); web.wait()
    open(os.path.join(d, 'finished'), 'w').write(commit); say('finished', job['id'])

last = time.time(); say('eyes open', sys.version.split()[0], 'git', bool(GIT), 'key', bool(KEY))
while not stopped() and time.time() - last < a.idle * 3600:
    try:
        commit = newest(); jobs = json.load(open(os.path.join(GAME, 'tools', 'province', 'pc', 'jobs.json'), encoding='utf-8'))
        for job in jobs['jobs']:
            if stopped() or os.path.exists(os.path.join(HOME, 'done', job['id'], 'finished')): continue
            work(job, commit); send(job['id']); last = time.time()
        if jobs.get('stop'): break
    except Exception as e: say('trouble', traceback.format_exc()[-700:])
    if a.once: break
    for _ in range(60):
        if stopped(): break
        time.sleep(1)
say('eyes closed')
