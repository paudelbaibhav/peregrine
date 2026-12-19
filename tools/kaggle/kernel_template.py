# Peregrine on Kaggle's GPU: load the game in a real Chromium that draws with the GPU, and save snapshots
# of the fixed spots in views.js (plus the light eye's passes). Pushed by tools/kaggle/drive.py; runs as one cell.
import json, os, subprocess, sys, time, pathlib, threading, http.server, functools, socketserver
JOB = json.loads(__JOB__)
REPO, SHA = __REPO__, __SHA__
OUT = pathlib.Path('/kaggle/working/out'); OUT.mkdir(parents=True, exist_ok=True)
res = {'ok': False, 'job_id': JOB.get('id'), 'sha': SHA, 'stage': 'start', 'shots': []}
t0 = time.time()
def save():
    res['seconds'] = round(time.time() - t0, 1)
    (OUT / 'result.json').write_text(json.dumps(res, indent=2))
try:
    res['gpu'] = subprocess.run(['nvidia-smi', '--query-gpu=name', '--format=csv,noheader'], capture_output=True, text=True).stdout.strip()
    res['stage'] = 'clone'
    subprocess.run(['git', 'clone', '-q', f'https://github.com/{REPO}.git', '/kaggle/temp/game'], check=True)
    subprocess.run(['git', '-C', '/kaggle/temp/game', 'checkout', '-q', SHA], check=True)
    res['stage'] = 'browser'
    subprocess.run([sys.executable, '-m', 'pip', 'install', '-q', 'playwright'], check=True)
    subprocess.run([sys.executable, '-m', 'playwright', 'install', '--with-deps', 'chromium'], check=True, capture_output=True)
    root = '/kaggle/temp/game'
    Handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=root)
    Handler.extensions_map['.js'] = 'text/javascript'
    srv = socketserver.ThreadingTCPServer(('127.0.0.1', 8765), Handler); srv.daemon_threads = True
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    from playwright.sync_api import sync_playwright
    res['stage'] = 'shots'
    with sync_playwright() as p:
        args = JOB.get('chrome_args', ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=vulkan', '--enable-features=Vulkan',
                                       '--disable-vulkan-surface', '--enable-unsafe-webgpu'])
        b = p.chromium.launch(headless=True, args=args)
        pg = b.new_page(viewport={'width': JOB.get('w', 960), 'height': JOB.get('h', 540)})
        pg.set_content('<canvas id=c></canvas>')
        res['webgl'] = pg.evaluate("""() => { const g = document.getElementById('c').getContext('webgl2'); if (!g) return 'no webgl2';
          const d = g.getExtension('WEBGL_debug_renderer_info'); return g.getParameter(d ? d.UNMASKED_RENDERER_WEBGL : g.RENDERER); }""")
        save()
        for name in JOB.get('views', []):
            for ps in [''] + JOB.get('passes', []):
                q = f'?view={name}' + (f'&pass={ps}' if ps else '') + (('&' + JOB['extra']) if JOB.get('extra') else '')
                t1 = time.time()
                pg.goto(f'http://127.0.0.1:8765/index.html{q}')
                pg.wait_for_function('window.__shotReady === true', timeout=240000, polling=250)
                f = name + ('.' + ps if ps else '') + '.png'
                pg.screenshot(path=str(OUT / f))
                res['shots'].append({'file': f, 'seconds': round(time.time() - t1, 1)})
                save()
        # frame rate on this GPU while driving view 01's spot (live game, no snapshot mode)
        if JOB.get('fps'):
            pg.goto('http://127.0.0.1:8765/index.html')
            pg.wait_for_function("!document.getElementById('loading')", timeout=120000)
            res['fps'] = pg.evaluate("""() => new Promise(r => { let n = 0; const t = performance.now();
              (function f(){ n++; if (performance.now() - t < 5000) requestAnimationFrame(f); else r(n / ((performance.now() - t) / 1000)); })(); })""")
        b.close()
    res['ok'] = True; res['stage'] = 'done'
except Exception as e:
    res['error'] = f'{type(e).__name__}: {e}'[:2000]
save()
print(json.dumps(res, indent=2))
