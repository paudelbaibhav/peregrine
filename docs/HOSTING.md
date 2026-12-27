# Putting the game online

Dec 26, 2026. The host is **Cloudflare Pages**, free plan. It watches one branch of this repository, `claude/online-hosting-0g3l9t`: a push to that branch, and to no other, changes what people see at the link, a few minutes later.
Nothing is online until the account's owner has made the project there (last section).

| | |
|---|---|
| What goes online | `node tools/host/pack.mjs` puts it into `dist/` (not in git): 1,507 files, 885 MB. No tests, tools, notes or raw pictures; the cars' files without the notes that say which real car a number comes from |
| Try it here first | `node tools/host/pack.mjs`, then `node tools/host/standin.mjs`, then http://localhost:8123 |
| The host's settings | `tools/host/_headers`; a missing file gives `404.html` (without that page the host would send the game's page for any missing file, and the game would take it for the file) |
| Checks | `node test/pack.mjs` (in `test/all.mjs`). On GitHub, `.github/workflows/online-copy.yml`: the packed game in the real Chrome over https, on all five levels |
| Limits | 20,000 files, 25 MB a file (the films of the story, `story/films/*.mp4`, have to stay below it), 500 builds a month, 20 minutes a build. What people download is free and not counted |

**Storing.** Every file is kept by the browser and asked about at the next start; unchanged, it is not sent again. So an update never mixes old and new files, and there is no version number to raise by hand.
**A new version online:** join the finished branch into `claude/online-hosting-0g3l9t` and push. Ask the owner first. **Back to an older one:** in Cloudflare, the project, Deployments, the older one, Rollback.
**A new folder or kind of file in the game:** add it to `FOLDERS` or `KINDS` in `pack.mjs`; the online copy's check says so if it was forgotten.

## The project's settings

| Setting | Value |
|---|---|
| Production branch | `claude/online-hosting-0g3l9t` |
| Framework preset | None |
| Build command | `node tools/host/pack.mjs` |
| Build output directory | `dist` |
| Later, in Settings, Build, Branch control: Preview branch | None (or every work branch would be put online too) |

Why not the other ways: dragging a folder in takes 1,000 files at most, and sending it from a laptop means installing a tool and 885 MB of upload. Cloudflare recommends its Workers for new sites; Pages is as free, has the same limits, lets the branch be picked before
the first build, and its address carries only the game's name, not the account's. Moving later is one small settings file.
