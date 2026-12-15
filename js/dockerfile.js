// Dockerfile parser, validator and simulated builder. Pure logic: no real Docker is involved.
import { hex } from './sim/core.js';
export const OPS = ['FROM', 'RUN', 'CMD', 'LABEL', 'MAINTAINER', 'EXPOSE', 'ENV', 'ADD', 'COPY', 'ENTRYPOINT', 'VOLUME', 'USER', 'WORKDIR', 'ARG', 'ONBUILD', 'STOPSIGNAL', 'HEALTHCHECK', 'SHELL'];
// Illustrative uncompressed sizes in MB (approximate, for teaching only)
export const BASE_SIZES = { 'python:3.12-slim': 125, 'python:3.12': 1020, 'python:3.12-alpine': 55, 'node:22-slim': 230, 'node:22-alpine': 160, 'alpine:3.20': 8, 'ubuntu:24.04': 78, 'nginx:alpine': 52, 'scratch': 0 };

export function parseDockerfile(text) {
  const lines = text.split('\n'), instrs = [], errors = []; let buf = null, start = 0;
  for (let i = 0; i < lines.length; i++) {
    let l = lines[i].replace(/\r$/, '');
    if (buf === null) { if (!l.trim() || l.trim().startsWith('#')) continue; buf = ''; start = i + 1; }
    else if (l.trim().startsWith('#')) continue;
    if (/\\\s*$/.test(l)) { buf += l.replace(/\\\s*$/, '') + ' '; continue; }
    buf += l; const raw = buf.trim().replace(/\s+/g, ' '); buf = null;
    const sp = raw.indexOf(' '); const op = (sp < 0 ? raw : raw.slice(0, sp)).toUpperCase(); instrs.push({ n: start, op, arg: sp < 0 ? '' : raw.slice(sp + 1).trim(), raw });
  }
  if (buf !== null) { const raw = buf.trim(); const sp = raw.indexOf(' '); instrs.push({ n: start, op: (sp < 0 ? raw : raw.slice(0, sp)).toUpperCase(), arg: sp < 0 ? '' : raw.slice(sp + 1).trim(), raw }); }
  return { instrs, errors };
}
const nearest = op => { let best = null, bd = 99; for (const o of OPS) { let d = Math.abs(o.length - op.length); for (let i = 0; i < Math.min(o.length, op.length); i++) if (o[i] !== op[i]) d++; if (d < bd) { bd = d; best = o; } } return bd <= 2 ? best : null; };
const jsonForm = a => { try { const v = JSON.parse(a); return Array.isArray(v) && v.every(x => typeof x === 'string'); } catch { return false; } };

export function validateDockerfile(text, opts = {}) {
  const { instrs } = parseDockerfile(text); const E = [], Wn = [], T = []; const e = (n, m) => E.push({ line: n, msg: m }), w = (n, m) => Wn.push({ line: n, msg: m }), t = (n, m) => T.push({ line: n, msg: m });
  if (!instrs.length) { e(1, 'The Dockerfile is empty. It must start with FROM (ARG may come before it).'); return { errors: E, warnings: Wn, tips: T, instrs }; }
  let seenFrom = false, stages = 0, user = null, cmds = [], lastInstallLine = 0, firstCopyAll = 0, hasHealth = false, hasExpose = false, depsCopied = false, finalFromIdx = -1;
  instrs.forEach((x, idx) => { if (x.op === 'FROM') finalFromIdx = idx; });
  instrs.forEach((x, idx) => {
    const { n, op, arg } = x; const final = idx > finalFromIdx;
    if (!OPS.includes(op)) { const s = nearest(op); e(n, `Unknown instruction "${x.raw.split(' ')[0]}".` + (s ? ` Did you mean ${s}?` : '')); return; }
    if (!seenFrom && op !== 'FROM' && op !== 'ARG') e(n, `${op} appears before FROM. Every Dockerfile must start with FROM (only ARG may precede it).`);
    if (op === 'FROM') {
      seenFrom = true; stages++; user = null; if (!arg) { e(n, 'FROM needs an image name, e.g. FROM python:3.12-slim.'); return; }
      const img = arg.split(/\s+/)[0]; if (!img.startsWith('$') && img !== 'scratch') { const tag = img.includes('@') ? 'digest' : img.split('/').pop().split(':')[1]; if (!tag) w(n, `FROM ${img} has no tag, so it means :latest. Pin a version (e.g. ${img}:3.12-slim) so builds are repeatable.`); else if (tag === 'latest') w(n, `FROM ${img} uses :latest, which changes over time. Pin a specific version.`); }
      if (/\bas\b/.test(arg) && !/\bAS\b/.test(arg)) t(n, 'Style: write AS in capitals to match FROM (Docker build checks warn about inconsistent casing).');
    }
    if (op === 'WORKDIR') { if (!arg) e(n, 'WORKDIR needs a path.'); else if (!arg.startsWith('/') && !arg.startsWith('$')) w(n, `WORKDIR ${arg} is relative. Use an absolute path such as /app for clarity.`); }
    if (op === 'COPY' || op === 'ADD') {
      const parts = arg.replace(/--\S+/g, '').trim().split(/\s+/).filter(Boolean); if (parts.length < 2) e(n, `${op} needs at least a source and a destination.`);
      if (op === 'ADD' && !/^https?:|\.(tar|tgz|gz|xz|bz2)\b/.test(arg)) w(n, 'Use COPY instead of ADD for local files. ADD has extra behaviours (URLs, auto-extract) that surprise people.');
      if (op === 'ADD' && /https?:/.test(arg)) w(n, 'ADD from a URL is not verifiable or cacheable well. Prefer RUN curl/wget with a checksum, or a multi-stage build.');
      if (/^(\.|\.\/|\*)\s+\S+/.test(parts.join(' ')) && parts[0] === '.' && !arg.includes('--from') && !lastInstallLine) { if (!firstCopyAll) firstCopyAll = n; }
      if (/requirements\.txt|package(-lock)?\.json|pyproject\.toml|poetry\.lock|go\.mod/.test(arg)) depsCopied = true;
    }
    if (op === 'RUN') {
      if (/\b(pip3?|python -m pip)\s+install|npm (ci|install)|yarn install|poetry install|apt(-get)? install/.test(arg)) { if (firstCopyAll && !depsCopied && final) w(n, `Dependencies are installed after "COPY . ." (line ${firstCopyAll}). Any code edit invalidates this layer, so every build re-downloads packages. Copy only requirements.txt first, install, then COPY the rest.`); lastInstallLine = n; }
      if (/apt-get update/.test(arg) && !/apt-get install/.test(arg)) w(n, '"apt-get update" in its own RUN gets cached with stale package lists. Combine it with install in one RUN.');
      if (/apt-get install/.test(arg)) { if (!/--no-install-recommends/.test(arg)) t(n, 'apt-get install: add --no-install-recommends to keep the image smaller.'); if (!/rm -rf \/var\/lib\/apt\/lists/.test(arg)) w(n, 'apt-get install without "rm -rf /var/lib/apt/lists/*" in the same RUN leaves package lists in the layer (bigger image).'); if (!/ -y\b|--yes|-qq/.test(arg)) e(n, 'apt-get install needs -y: the build cannot answer the confirmation prompt and will fail.'); }
      if (/pip3? install/.test(arg) && !/--no-cache-dir/.test(arg)) t(n, 'pip install: --no-cache-dir avoids storing the download cache in the layer.');
      if (/\bsudo\b/.test(arg)) w(n, 'sudo is unnecessary in a Dockerfile (builds run as root unless USER is set) and is usually not installed.');
      if (/chmod\s+(-R\s+)?777/.test(arg)) w(n, 'chmod 777 makes files writable by everyone. Fix ownership with COPY --chown or chown instead.');
      if (/^cd\b/.test(arg)) w(n, 'RUN cd does not persist to later instructions. Use WORKDIR.');
      if (/\|\s*(sh|bash)\b/.test(arg) && /curl|wget/.test(arg)) w(n, 'Piping a download into a shell runs unverified code. Verify a checksum or use an official package.');
    }
    if (op === 'ENV' || op === 'ARG') {
      if (op === 'ENV' && !arg.includes('=') && arg.split(' ').length < 2) e(n, 'ENV needs a key and value: ENV NAME=value.');
      if (op === 'ARG' && !arg) e(n, 'ARG needs a name.');
      if (/(PASSWORD|SECRET|TOKEN|PRIVATE_KEY|API_KEY)\w*\s*=\s*[^$\s"']/i.test(arg) || /(PASSWORD|SECRET|TOKEN|API_KEY)\w*\s*=\s*["'][^$]/i.test(arg)) w(n, `${op} stores a secret in the image history, where anyone with the image can read it. Pass secrets at runtime (env_file / secrets), not at build time.`);
      if (/(PASSWORD|SECRET|TOKEN|API_KEY)/i.test(arg) && op === 'ARG') w(n, 'Build arguments are visible in "docker history". Do not pass secrets with ARG.');
    }
    if (op === 'EXPOSE') { hasExpose = true; if (!arg || !arg.split(/\s+/).every(p => /^\d+(-\d+)?(\/(tcp|udp))?$/.test(p) || p.startsWith('$'))) e(n, `EXPOSE needs port numbers like 8000 or 8000/tcp (got "${arg}").`); else t(n, 'EXPOSE is documentation only. The port is actually published with -p / ports:.'); }
    if (op === 'USER') { if (!arg) e(n, 'USER needs a name or UID.'); user = arg; }
    if (op === 'CMD' || op === 'ENTRYPOINT') {
      if (!arg) e(n, `${op} needs a command.`);
      else if (arg.startsWith('[')) { if (!jsonForm(arg)) e(n, `${op} looks like exec form but is not a valid JSON array. Use double quotes: ["gunicorn", "app:app"].`); }
      else if (final) w(n, `${op} in shell form runs under /bin/sh -c, so the app is not PID 1 and may ignore stop signals. Prefer exec form: ${op} ["cmd", "arg"].`);
      if (final) cmds.push({ n, op, arg });
      if (/flask run|python\s+\S*app\.py|debug=True|--debug/.test(arg)) w(n, 'This starts the Flask development server, which is not meant for production. Use a WSGI server such as gunicorn.');
    }
    if (op === 'HEALTHCHECK') { if (final) hasHealth = true; if (!/^(NONE|(--\S+\s+)*CMD\b)/.test(arg)) e(n, 'HEALTHCHECK must be "HEALTHCHECK NONE" or "HEALTHCHECK [options] CMD command".'); }
    if (op === 'MAINTAINER') w(n, 'MAINTAINER is deprecated. Use LABEL org.opencontainers.image.authors="..." instead.');
    if (op === 'VOLUME') t(n, 'VOLUME in a Dockerfile creates anonymous volumes that are easy to lose. Prefer declaring named volumes in Compose.');
  });
  if (!seenFrom) e(1, 'No FROM instruction found.');
  const cs = cmds.filter(c => c.op === 'CMD'); if (cs.length > 1) w(cs[1].n, `More than one CMD: only the last one (line ${cs[cs.length - 1].n}) takes effect.`);
  if (!cmds.length && stages) w(instrs[instrs.length - 1].n, 'No CMD or ENTRYPOINT in the final stage. The container will fall back to the base image default (often a shell that exits immediately).');
  if (!user || user === 'root' || user === '0') w(instrs[instrs.length - 1].n, 'The final stage runs as root. Add a non-root user (RUN useradd ... then USER app) to limit damage if the app is compromised.');
  if (!hasHealth) t(instrs[instrs.length - 1].n, 'Consider a HEALTHCHECK so Docker/Compose can tell when the app is really ready.');
  if (!hasExpose) t(instrs[instrs.length - 1].n, 'Consider EXPOSE to document the port your app listens on.');
  if (opts.dockerignore !== undefined && !/^\.git\b/m.test(opts.dockerignore)) t(1, '.dockerignore does not exclude .git. The build context (and COPY . .) would include your repository history.');
  return { errors: E, warnings: Wn, tips: T, instrs };
}

// Extract runtime facts about the final image for the Docker simulator
export function imageFacts(text) {
  const { instrs } = parseDockerfile(text); const f = { user: 'root', expose: [], env: {}, cmd: null, entrypoint: null, health: false, bind: 'all', workdir: '/' };
  let i0 = 0; instrs.forEach((x, i) => { if (x.op === 'FROM') i0 = i; });
  for (const x of instrs.slice(i0)) {
    if (x.op === 'USER') f.user = x.arg; if (x.op === 'WORKDIR') f.workdir = x.arg; if (x.op === 'EXPOSE') f.expose.push(...x.arg.split(/\s+/).map(p => parseInt(p)).filter(Boolean));
    if (x.op === 'ENV') x.arg.split(/\s+(?=\w+=)/).forEach(kv => { const j = kv.indexOf('='); if (j > 0) f.env[kv.slice(0, j)] = kv.slice(j + 1).replace(/^"|"$/g, ''); });
    if (x.op === 'CMD') f.cmd = x.arg; if (x.op === 'ENTRYPOINT') f.entrypoint = x.arg; if (x.op === 'HEALTHCHECK' && !/^NONE/.test(x.arg)) f.health = true;
  }
  const run = (f.cmd || '') + (f.entrypoint || ''); const m = /(?:-b|--bind)[ =]?"?,?\s*"?([0-9.]+):(\d+)/.exec(run.replace(/[\[\]",]/g, ' ')) || /([0-9.]+):(\d+)/.exec(run.replace(/[\[\]",]/g, ' '));
  if (m) { f.bind = m[1] === '127.0.0.1' || m[1] === 'localhost' ? 'loopback' : 'all'; f.port = parseInt(m[2]); } else f.port = f.expose[0] || 8000;
  return f;
}

function globRe(p) { return new RegExp('^' + p.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*\*/g, '§').replace(/\*/g, '[^/]*').replace(/§/g, '.*').replace(/\?/g, '.') + '$'); }
export function ignored(path, dockerignore = '') { const rules = dockerignore.split('\n').map(s => s.trim()).filter(s => s && !s.startsWith('#')); let ig = false; for (const r of rules) { const neg = r.startsWith('!'); const pat = (neg ? r.slice(1) : r).replace(/^\.?\//, '').replace(/\/$/, ''); if (globRe(pat).test(path) || path.startsWith(pat + '/')) ig = !neg; } return ig; }

// ctx: {files:{path:content}, dockerignore:''}   cache: Set of layer keys (persisted by caller)
export function simulateBuild(text, ctx, cache, tag = 'app:latest') {
  const v = validateDockerfile(text, { dockerignore: ctx.dockerignore }); const out = [], layers = [];
  if (v.errors.length) { out.push('ERROR: failed to solve: failed to parse Dockerfile'); v.errors.forEach(x => out.push(`  line ${x.line}: ${x.msg}`)); return { ok: false, lines: out, layers, error: 'dockerfile' }; }
  const instrs = v.instrs; const steps = instrs.filter(x => !['ARG'].includes(x.op) || true); const total = instrs.filter(x => x.op !== 'FROM').length;
  const files = Object.fromEntries(Object.entries(ctx.files || {}).filter(([p]) => !ignored(p, ctx.dockerignore || '')));
  const ctxKB = Math.round(Object.values(files).reduce((a, s) => a + s.length, 0) / 102.4) / 10;
  out.push('[+] Building (simulated BuildKit output)'); out.push(` => [internal] load build definition from Dockerfile`); out.push(` => [internal] load .dockerignore${ctx.dockerignore ? '' : ' (none found: the whole directory is sent as context!)'}`); out.push(` => [internal] load build context  (${Object.keys(files).length} files, ${ctxKB} kB transferred)`);
  let key = '', size = 0, n = 0, stage = 0; const stageCount = instrs.filter(x => x.op === 'FROM').length;
  for (const x of instrs) {
    if (x.op === 'FROM') { const img = x.arg.split(/\s+/)[0]; key = hex('from' + img); stage++; size = BASE_SIZES[img] ?? 120; out.push(` => [${stage === stageCount ? 'final' : 'stage ' + stage}] FROM ${img}${BASE_SIZES[img] === undefined ? '' : ''}`); n = 0; continue; }
    n++; const label = `[${stageCount > 1 ? 'stage ' + stage + ' ' : ''}${n}/${total}]`;
    let layerMB = 0, cachedKey;
    if (x.op === 'COPY' || x.op === 'ADD') {
      const parts = x.arg.replace(/--\S+/g, '').trim().split(/\s+/); const srcs = parts.slice(0, -1); let sig = ''; const fromStage = /--from=/.test(x.arg);
      if (!fromStage) for (const s of srcs) {
        const norm = s.replace(/^\.\//, ''); let matched = Object.keys(files).filter(p => norm === '.' || p === norm || p.startsWith(norm.replace(/\/$/, '') + '/') || (/[*?]/.test(norm) && globRe(norm).test(p)));
        if (!matched.length && !/^https?:/.test(s)) { out.push(` => ERROR ${label} ${x.raw}`); out.push(`ERROR: failed to solve: failed to compute cache key: "/${norm}": not found`); out.push(`   Hint: the file is missing from the build context, or .dockerignore excludes it. Check spelling and "ls".`); return { ok: false, lines: out, layers, error: 'copy', line: x.n, missing: norm }; }
        matched.sort().forEach(p => sig += p + ':' + hex(files[p], 8) + ';');
      }
      cachedKey = hex(key + x.raw + sig); layerMB = Math.max(0.1, Object.values(files).reduce((a, s) => a + s.length, 0) / 1e6 * 20) * (srcs.includes('.') ? 1 : 0.3);
    } else if (x.op === 'RUN') {
      cachedKey = hex(key + x.raw); layerMB = /pip3? install|npm (ci|install)|yarn/.test(x.arg) ? (/--no-cache-dir/.test(x.arg) ? 28 : 41) : /apt-get install/.test(x.arg) ? (/rm -rf \/var\/lib\/apt\/lists/.test(x.arg) ? 60 : 95) : /useradd|adduser|mkdir|chown/.test(x.arg) ? 0.1 : 2;
      const rf = ctx.files && (ctx.files['requirements.txt'] || ''); if (/pip3? install/.test(x.arg) && /-r\s+requirements\.txt/.test(x.arg) && rf && /^\s*(nonexistent|no-such)[\w-]*/m.test(rf)) { out.push(` => ERROR ${label} ${x.raw}`); const bad = /^\s*((?:nonexistent|no-such)[\w-]*)/m.exec(rf)[1]; out.push(`ERROR: Could not find a version that satisfies the requirement ${bad}`); out.push(`ERROR: No matching distribution found for ${bad}`); out.push('process "/bin/sh -c pip install -r requirements.txt" did not complete successfully: exit code: 1'); return { ok: false, lines: out, layers, error: 'run', line: x.n }; }
    } else { cachedKey = hex(key + x.raw); layerMB = 0; }
    const hit = cache && cache.has(cachedKey); key = cachedKey; if (cache) cache.add(cachedKey);
    const real = ['RUN', 'COPY', 'ADD'].includes(x.op); size += hit ? layerMB : layerMB;
    out.push(` => ${hit && real ? 'CACHED ' : ''}${label} ${x.raw.length > 78 ? x.raw.slice(0, 75) + '...' : x.raw}${real && !hit ? `   (${layerMB < 1 ? layerMB.toFixed(1) : Math.round(layerMB)} MB layer, ran ${x.op === 'RUN' && /install/.test(x.arg) ? '~9s' : '<1s'})` : ''}`);
    layers.push({ op: x.op, raw: x.raw, cached: !!hit, real, mb: layerMB });
  }
  out.push(` => exporting to image`); out.push(` => => naming to ${tag}`); out.push(`Build finished. Estimated image size: ~${Math.round(size)} MB (illustrative estimate).`);
  return { ok: true, lines: out, layers, size: Math.round(size), facts: imageFacts(text), warnings: v.warnings };
}

// ---- templates & challenge for the editor ----
export const FLASK_FILES = { 'app.py': 'from flask import Flask\napp = Flask(__name__)\n# ... routes ...\n', 'requirements.txt': 'flask==3.0.3\ngunicorn==22.0.0\n', 'templates/index.html': '<h1>Hello</h1>', '.env': 'SECRET_KEY=do-not-commit\n', '.git/HEAD': 'ref: refs/heads/main', '__pycache__/app.pyc': 'x', 'data.db': 'x', 'README.md': '# demo' };
export const GOOD_DOCKERFILE = `# syntax=docker/dockerfile:1
FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \\
    PYTHONUNBUFFERED=1

WORKDIR /app

# 1) dependencies first: this layer is cached until requirements.txt changes
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# 2) application code last: edits here do not re-install packages
COPY . .

# run as an unprivileged user
RUN useradd --create-home --uid 10001 app && chown -R app:app /app
USER app

EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=3s --retries=3 \\
  CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/health')"

CMD ["gunicorn", "--bind", "0.0.0.0:8000", "app:app"]
`;
export const BAD_DOCKERFILE = `FROM python
COPY . .
RUN pip install -r requirements.txt
ENV SECRET_KEY=supersecret123
EXPOSE eight-thousand
CMD python app.py
`;
export const MULTISTAGE = `FROM python:3.12 AS builder
WORKDIR /build
COPY requirements.txt .
RUN pip wheel --no-cache-dir --wheel-dir /wheels -r requirements.txt

FROM python:3.12-slim
WORKDIR /app
COPY --from=builder /wheels /wheels
RUN pip install --no-cache-dir --no-index --find-links=/wheels /wheels/* && rm -rf /wheels
COPY . .
RUN useradd --create-home --uid 10001 app
USER app
EXPOSE 8000
CMD ["gunicorn", "--bind", "0.0.0.0:8000", "app:app"]
`;
export const CHALLENGE = [
  ['Base image is pinned (not :latest / untagged)', (v, t) => /^FROM\s+\S+:(?!latest)\S+/mi.test(t)],
  ['Dependencies are copied and installed BEFORE the app code (layer caching)', (v, t) => { const i = v.instrs; const a = i.findIndex(x => x.op === 'COPY' && /requirements\.txt/.test(x.arg)); const b = i.findIndex(x => x.op === 'RUN' && /pip.*install/.test(x.arg)); const c = i.findIndex(x => x.op === 'COPY' && /^\.\s/.test(x.arg)); return a >= 0 && b > a && (c < 0 || c > b); }],
  ['Runs as a non-root USER', (v, t) => v.instrs.some(x => x.op === 'USER' && x.arg && x.arg !== 'root' && x.arg !== '0')],
  ['No secret baked into ENV/ARG', (v, t) => !v.warnings.some(w => /secret in the image/.test(w.msg))],
  ['CMD uses exec form with gunicorn (not the Flask dev server)', (v, t) => v.instrs.some(x => x.op === 'CMD' && /^\[\s*"gunicorn"/.test(x.arg))],
  ['EXPOSE documents port 8000', (v, t) => v.instrs.some(x => x.op === 'EXPOSE' && /\b8000\b/.test(x.arg))],
  ['HEALTHCHECK is defined', (v, t) => v.instrs.some(x => x.op === 'HEALTHCHECK')],
  ['No validation errors', (v, t) => v.errors.length === 0 && v.instrs.length > 0],
];
