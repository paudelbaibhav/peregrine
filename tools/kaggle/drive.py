"""Run a Peregrine job on Kaggle's GPU from GitHub Actions and bring the output back.

    python tools/kaggle/drive.py --job kaggle/job.json --out kaggle_out

Adapted from Open Blend Eye's tools/kaggle/drive.py (same sign-in and push code).
The Kaggle key comes from the KAGGLE_SECRET environment variable (the repo secret KAGGLE_API); never printed.
Modes (job field "mode"):
  auth-check  sign in and make one read-only call. No GPU, no notebook.
  shots       push tools/kaggle/kernel_template.py into his notebook "animation" as a new version
              and run it on a T4: Chromium draws the game with the GPU and saves snapshots of views.js spots.
  fetch       download the latest output of that notebook.
"""

import argparse
import ast
import re
import tempfile
import json
import os
import pathlib
import sys
import time
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parents[2]
# His notebook "animation" (the series channel's, handed to the game on Dec 19). Each push adds a new
# version; Kaggle keeps the older ones. A job can name another with "notebook_slug" / "notebook_title".
KERNEL_SLUG = "animation"
KERNEL_TITLE = "animation"


def gh(kind, msg):
    """GitHub Actions annotation (::notice:: / ::error::); plain text elsewhere."""
    print(f"::{kind}::{msg}" if os.environ.get("GITHUB_ACTIONS") else f"{kind.upper()}: {msg}", flush=True)


def summary(lines):
    path = os.environ.get("GITHUB_STEP_SUMMARY")
    if path:
        with open(path, "a") as f:
            f.write("\n".join(lines) + "\n")


def load_credentials():
    secret = os.environ.pop("KAGGLE_SECRET", "").strip()
    if not secret:
        gh("error", "The repo secret KAGGLE_API is missing or empty. Save the Kaggle API token as an Actions secret named KAGGLE_API.")
        sys.exit(2)
    if secret.startswith("{"):
        try:
            data = json.loads(secret)
        except ValueError:
            gh("error", "The API secret starts like a kaggle.json file but is not valid JSON.")
            sys.exit(2)
        cfg = pathlib.Path.home() / ".kaggle"
        cfg.mkdir(mode=0o700, exist_ok=True)
        f = cfg / "kaggle.json"
        f.write_text(json.dumps(data))
        f.chmod(0o600)
        return "legacy kaggle.json"
    os.environ["KAGGLE_API_TOKEN"] = secret
    return "API token" + (" (KGAT_)" if secret.startswith("KGAT_") else "")


def sign_in():
    kind = load_credentials()
    from kaggle.api.kaggle_api_extended import KaggleApi  # import after the key is in place

    api = KaggleApi()
    try:
        api.authenticate()
    except (Exception, SystemExit) as e:
        gh("error", f"Kaggle refused the KAGGLE_API secret ({type(e).__name__}). Make a new token and save it again as the secret KAGGLE_API.")
        sys.exit(3)
    user = api.get_config_value("username")
    if not user:
        gh("error", "Kaggle accepted the key but returned no username.")
        sys.exit(3)
    if os.environ.get("GITHUB_ACTIONS"):
        print(f"::add-mask::{user}", flush=True)  # keep the Kaggle username out of the public log
    return api, user, kind


def auth_check(api, kind, job, out):
    api.kernels_list(mine=True, page_size=1)  # one read-only call that needs a working key
    gh("notice", f"Kaggle sign-in works with the KAGGLE_API secret ({kind}). No kernel was started and no GPU time was used.")
    (out / "result.json").write_text(json.dumps({"ok": True, "mode": "auth-check", "credential": kind}, indent=2))
    summary(["## Kaggle auth check", "", f"- Sign-in: works ({kind})", "- GPU used: none"])
    return 0


def build_kernel(user, job, folder):
    global KERNEL_SLUG, KERNEL_TITLE
    KERNEL_SLUG = job.get("notebook_slug", KERNEL_SLUG); KERNEL_TITLE = job.get("notebook_title", KERNEL_TITLE)
    repo = os.environ.get("GITHUB_REPOSITORY", "paudelbaibhav/peregrine")
    sha = os.environ.get("GITHUB_SHA") or os.popen("git -C %s rev-parse HEAD" % ROOT).read().strip()
    src = (ROOT / "tools/kaggle/kernel_template.py").read_text()
    src = (src.replace("__JOB__", json.dumps(json.dumps(job)))
              .replace("__REPO__", json.dumps(repo))
              .replace("__SHA__", json.dumps(sha)))
    folder.mkdir(parents=True, exist_ok=True)
    nb = {"cells": [{"cell_type": "code", "execution_count": None, "metadata": {}, "outputs": [], "source": src}],
          "metadata": {"kernelspec": {"display_name": "Python 3", "language": "python", "name": "python3"}},
          "nbformat": 4, "nbformat_minor": 4}
    (folder / "peregrine.ipynb").write_text(json.dumps(nb))
    meta = {
        "id": f"{user}/{KERNEL_SLUG}",
        "title": KERNEL_TITLE,
        "code_file": "peregrine.ipynb",
        "language": "python",
        "kernel_type": "notebook",
        "is_private": "true",
        "enable_gpu": "true",
        "enable_internet": "true",
        "machine_shape": job.get("accelerator", "NvidiaTeslaT4"),
        "dataset_sources": [],
        "competition_sources": [],
        "kernel_sources": [],
        "model_sources": [],
    }
    (folder / "kernel-metadata.json").write_text(json.dumps(meta, indent=2))
    return sha


def status_of(api, ref):
    s = api.kernels_status(ref)
    name = getattr(s.status, "name", str(s.status)).upper()
    return name, getattr(s, "failure_message", None)


def download(api, ref, out):
    files, _ = api.kernels_output(ref, str(out), force=True, quiet=True, page_size=200)
    try:
        (out / "kaggle_kernel.log").write_text(api.kernels_logs(ref) or "")
    except Exception as e:
        print(f"(could not read the kernel log: {type(e).__name__})")
    return files


def finish(out, label):
    res_file = out / "out" / "result.json"
    if not res_file.exists():
        gh("error", f"{label}: the kernel left no result.json; see kaggle_kernel.log.")
        return 1
    res = json.loads(res_file.read_text())
    summary([f"## Kaggle snapshots: {'done' if res.get('ok') else 'failed'}", "",
             f"- GPU: {res.get('gpu')}", f"- WebGL draws with: {res.get('webgl')}",
             f"- Shots: {len(res.get('shots', []))}, whole run {res.get('seconds')} s", f"- Frame rate: {res.get('fps')}"]
            + ([f"- Stopped at: {res.get('stage')}: {res.get('error')}"] if not res.get("ok") else []))
    gh("notice" if res.get("ok") else "error", f"{label}: {res.get('stage')}; GPU {res.get('gpu')}; WebGL {res.get('webgl')}; "
       f"{len(res.get('shots', []))} shots; fps {res.get('fps')}" + ("" if res.get("ok") else f"; error {res.get('error')}"))
    return 0 if res.get("ok") else 1


def render(api, user, job, out, wait_minutes):
    folder = out.parent / "kernel_src"
    sha = build_kernel(user, job, folder)
    ref = f"{user}/{KERNEL_SLUG}"
    resp = api.kernels_push(str(folder), acc=job.get("accelerator", "NvidiaTeslaT4"))
    if resp is None or resp.error:
        gh("error", f"Kaggle refused the kernel push: {getattr(resp, 'error', 'no response')}")
        return 1
    print(f"Pushed kernel version {resp.version_number} for commit {sha[:10]}; waiting for Kaggle.", flush=True)
    deadline = time.time() + wait_minutes * 60
    last = None
    time.sleep(30)
    while True:
        try:
            state, msg = status_of(api, ref)
        except Exception as e:
            state, msg = "UNKNOWN", f"{type(e).__name__}"
        if state != last:
            print(f"[{time.strftime('%H:%M:%S')}] kernel status: {state}" + (f" ({msg})" if msg else ""), flush=True)
            last = state
        if state in ("COMPLETE", "ERROR", "CANCEL_ACKNOWLEDGED"):
            break
        if time.time() > deadline:
            gh("warning", f"Still {state} after {wait_minutes} min. The kernel keeps running on Kaggle; "
                          "commit kaggle/job.json with mode fetch later to bring the output back.")
            return 1
        time.sleep(60)
    files = download(api, ref, out)
    print(f"Downloaded {len(files)} output files.")
    rc = finish(out, "Snapshots")
    if state != "COMPLETE":
        gh("error", f"Kaggle ended the kernel with status {state}" + (f": {msg}" if msg else ""))
        return 1
    return rc


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--job", default=str(ROOT / "kaggle/job.json"))
    ap.add_argument("--out", default="kaggle_out")
    ap.add_argument("--wait-minutes", type=float, default=330)
    a = ap.parse_args()
    job = json.loads(pathlib.Path(a.job).read_text())
    out = pathlib.Path(a.out).resolve()
    out.mkdir(parents=True, exist_ok=True)
    mode = job.get("mode")
    if mode not in ("auth-check", "shots", "fetch"):
        gh("error", f"Unknown mode {mode!r} in {a.job}; use auth-check, shots or fetch.")
        return 2
    api, user, kind = sign_in()
    if mode == "auth-check":
        return auth_check(api, kind, job, out)
    if mode == "fetch":
        ref = f"{user}/{KERNEL_SLUG}"
        state, msg = status_of(api, ref)
        print(f"kernel status: {state}")
        if state != "COMPLETE":
            gh("warning", f"Kernel is {state}" + (f" ({msg})" if msg else "") + "; fetched whatever output exists.")
        download(api, ref, out)
        return finish(out, "Fetch")
    return render(api, user, job, out, min(a.wait_minutes, float(job.get("wait_minutes", a.wait_minutes))))


if __name__ == "__main__":
    sys.exit(main())
