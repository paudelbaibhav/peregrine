"""Takes the two story runs that can't draw anything out of Kaggle's line: secret-1 and all-b-1, in our own two private notebooks. He said yes to exactly these two; no other notebook or run is asked about or touched.
The log on GitHub is public, so nothing Kaggle answers is printed: only whether a run number was found and whether the stop went through."""
import json, pathlib, sys; sys.path.insert(0, str(pathlib.Path(__file__).parent)); import drive
THESE = {'a': ('peregrine-films', 'secret-1'), 'b': ('peregrine-films-b', 'all-b-1')}
api, user, kind = drive.sign_in()
def numbers(d):      # -> every number that Kaggle calls a session's
    for k, v in (d.items() if isinstance(d, dict) else enumerate(d) if isinstance(d, list) else ()):
        if isinstance(v, (dict, list)): yield from numbers(v)
        elif 'session' in str(k).lower() and str(v).isdigit() and int(v) > 0: yield int(v)
with api.build_kaggle_client() as kaggle:
    http = kaggle._http_client; http._init_session()
    for lane, (slug, job) in THESE.items():
        s = json.loads((drive.ROOT / f'tools/kaggle/state_{lane}.json').read_text()); now, _ = drive.status_of(api, f'{user}/{slug}')
        if s['id'] != job or now not in ('QUEUED', 'RUNNING'): print(job, 'is not in line any more: left alone'); continue
        found = set()
        for path in ('status', 'pull', 'output'):
            try: found |= set(numbers(http._session.get(f'{http._endpoint}/v1/kernels/{path}', params={'userName': user, 'kernelSlug': slug}, headers={**http._session.headers, 'Accept': 'application/json'}, auth=http._session.auth, timeout=40).json()))
            except Exception as e: print(job, path, type(e).__name__)
        if len(found) != 1: print(job, 'run numbers found:', len(found), '- left alone'); continue
        from kagglesdk.kernels.types.kernels_api_service import ApiCancelKernelSessionRequest
        q = ApiCancelKernelSessionRequest(); q.kernel_session_id = found.pop()
        try: r = kaggle.kernels.kernels_api_client.cancel_kernel_session(q); print(job, 'stop asked;', 'refused' if getattr(r, 'error_message', None) else 'accepted')
        except Exception as e: print(job, 'stop refused:', type(e).__name__)
