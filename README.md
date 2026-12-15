# DeployLab

Interactive lessons and a **simulated** terminal for learning Linux, SSH, Docker and Docker Compose, from zero to a basic, independent deployment of a small web app.

- 12 modules, 39 lessons (83 knowledge-check questions), 25 labs (12 guided + 13 troubleshooting scenarios), 2 free-practice sandboxes
- 11 interactive diagrams, a Dockerfile editor (validation + simulated build with cache), a Compose exercise, 85-entry command reference, notes, global search, 24-question final assessment
- Pure static site: HTML, CSS and ES modules. No build step, no backend, no accounts, no analytics, no paid services, no API keys.
- Progress and notes are saved in the browser (`localStorage`) and can be exported and imported.

DeployLab is independent software. It has no dependency on, and no files from, any other project.

## Run locally

Requires Node.js 18+ only to serve files (any static server works).

```powershell
cd C:\Users\USER\Desktop\DeployLab
node server.mjs
```

Open <http://localhost:5800/>. The server binds to `127.0.0.1` only and serves only this folder (it refuses `tests/`, `.git/`, dotfolders and path traversal). Use another port with `node server.mjs 5900`. Stop it with Ctrl+C.

Opening `index.html` directly from disk (`file://`) does not work, because browsers block ES modules there. Use the server.

## Tests

```powershell
node tests/run-tests.mjs
```

147 assertions over the simulator (shell, files, permissions, SSH, ufw, Docker, Compose, every lab's goal checks, validators). See **Verification status** for what has and has not been checked.

## Simulation, not execution

The terminal is a simulation in `js/sim/`. Everything typed is tokenised and interpreted by JavaScript against an in-memory pretend laptop and pretend server (`203.0.113.10`, an address reserved for documentation, and `example.com`). Learner input is **never** passed to PowerShell, CMD, Bash, or any real process, and the page cannot open network connections to servers on behalf of the learner (the CSP allows connections to the site's own origin only). The UI labels the terminal **SIMULATED** at all times. Outputs are modelled on the real tools but are not byte-exact; sizes, timings and some messages are illustrative.

## Publish on GitHub Pages (instructions only: nothing has been published)

All asset paths are relative and routing uses the URL hash, so the site works under a repository path such as `https://<user>.github.io/<repo>/` with no configuration.

1. Create a new **public** repository (Pages on free accounts requires public repos) and copy this folder's contents into it. Do not copy anything else.
2. Confirm that `.nojekyll` is present, and `tests/` and `tools/` may be included or removed (not needed at runtime).
3. Push to the `main` branch.
4. In the repository: **Settings → Pages → Build and deployment → Source: Deploy from a branch → Branch: `main`, folder `/ (root)` → Save**.
5. After a minute the site is at `https://<user>.github.io/<repo>/`. Open it and check the lesson pages and a lab.
6. After changing any file, run `node tools/gen-sw.mjs` before committing. It regenerates `sw.js` (the offline file list and cache version) so returning visitors receive the update.

Before publishing, re-run the checks in **Pre-publish checklist** below.

The same files work on any static host (Netlify, Cloudflare Pages, an nginx folder) and can later be linked from another site with an ordinary link, because the site is self-contained and stores nothing on a server.

## Pre-publish checklist

- `node tests/run-tests.mjs` shows 0 failures.
- Search the folder for secrets and personal data (keys, tokens, e-mail addresses, local paths). The simulated "private key" text in `js/sim` is a labelled placeholder, not a real key.
- Confirm the only external URLs are official documentation links (they open in a new tab; the site loads nothing from them).

## Verification status

Verified in this environment (local Node + the built-in browser pane, 2026):

| Area | Result |
|---|---|
| Simulator tests (`node tests/run-tests.mjs`) | 147 passed, 0 failed |
| All 87 routes (dashboard, 39 lessons, 25 labs + 2 sandboxes, 11 diagrams, tools) render without errors | Pass |
| No horizontal scrolling at **320, 375, 430 px**, light and dark themes, on every route type | Pass (scripted check) |
| Navigation drawer open/close, global search, command filter | Pass (scripted through the real UI) |
| Lesson quiz, mark-complete, notes saved to `localStorage` | Pass |
| Terminal in browser: run commands, prompts, history, Tab completion, nano editor overlay + save, hint, solution, reset, goal tracking; `powershell` and `rm -rf /` stay inside the simulation | Pass |
| Dockerfile editor: validation, 8/8 challenge with good file, simulated build and cache hits | Pass |
| Compose exercise: 1/9 at start, 9/9 with the solution, simulated `up` | Pass |
| Final assessment scores and weak-module hints | Pass (submitted programmatically) |
| Secrets / personal data / other-project scan of the whole folder | Clean |

**Not verified**

- **Offline / service worker.** `sw.js` is generated and its 32-file list was fetched successfully, but the preview browser used for testing refused to register any service worker (even one pointing at a plain script), so offline use has **not** been confirmed. Check it in a normal browser: open the site, reload once, then DevTools → Application → Service Workers, or go offline and reload.
- Real phones and other browsers (only the built-in Chromium-based pane was used; narrow widths were emulated, not run on devices).
- Keyboard-only and screen-reader use were designed for (labels, focus handling, live regions) but not audited with assistive technology.
- Learning outcomes with real students.

## Known limitations

- Interactive programs (vim, live `top`, shells inside containers, sftp sessions) are not simulated; `nano`/`vi` open a simple editor dialog.
- Passwords and passphrases are not checked; do not type real ones.
- Only a subset of flags is implemented per command; unsupported ones give a clear message. Docker, Compose, nginx, certbot, ufw and DNS behaviour is simplified.
- 13 troubleshooting labs cover the most common failures; some other troubleshooting topics are taught in the lesson text only.
- Image sizes, build times and some tool messages are illustrative. Command behaviour changes between versions; check the official documentation links on each lesson.
- Progress lives in this browser only. Clearing site data erases it: use **My notes & progress → Export**.

## Layout

```
index.html  css/styles.css  manifest.webmanifest  icon.svg  sw.js  .nojekyll
js/app.js          router and views          js/store.js     local persistence
js/terminal.js     terminal UI               js/diagrams.js  11 diagrams
js/dockerfile.js   Dockerfile validator/build  js/compose.js + js/yaml.js
js/sim/            the simulator (core, docker, net, world, labs)
js/content/        modules m01-m12, commands, official reference links
server.mjs  tools/gen-sw.mjs  tests/run-tests.mjs
```
