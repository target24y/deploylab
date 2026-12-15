// Simulated Docker Engine + Compose. All state lives in machine.docker (plain JS objects).
import { reg, cmds, flags, hex, hash, D, F, execLine, runArgv, mkctx } from './core.js';
import { simulateBuild, imageFacts, validateDockerfile } from '../dockerfile.js';
import { parseCompose, validateCompose, envOf } from '../compose.js';

export const REGISTRY = {
  nginx: { kind: 'nginx', tags: ['latest', 'alpine', '1.27', 'stable'], mb: { latest: 192, alpine: 52 } }, python: { kind: 'base', tags: ['latest', '3.12', '3.12-slim', '3.12-alpine'], mb: { latest: 1020, '3.12': 1020, '3.12-slim': 125, '3.12-alpine': 55 } },
  postgres: { kind: 'postgres', tags: ['latest', '16', '16-alpine', '17'], mb: { latest: 450, 16: 430, '16-alpine': 275 } }, redis: { kind: 'redis', tags: ['latest', '7', '7-alpine'], mb: { latest: 117, '7-alpine': 41 } },
  'hello-world': { kind: 'hello', tags: ['latest'], mb: { latest: 0.02 } }, alpine: { kind: 'base', tags: ['latest', '3.20'], mb: { latest: 8, '3.20': 8 } }, ubuntu: { kind: 'base', tags: ['latest', '24.04'], mb: { latest: 78, '24.04': 78 } }, caddy: { kind: 'caddy', tags: ['latest', '2', '2-alpine'], mb: { latest: 50 } },
};
const NAMES = ['eager_turing', 'happy_curie', 'brave_hopper', 'calm_ritchie', 'quirky_lovelace', 'sleepy_knuth'];
export const normRef = r => { r = r.replace(/^docker\.io\//, '').replace(/^library\//, ''); return r.includes(':') || r.includes('@') ? r : r + ':latest'; };
const splitRef = r => { const i = r.lastIndexOf(':'); return [r.slice(0, i), r.slice(i + 1)]; };
const ago = (d, t) => { const a = d.clock - t; return a <= 0 ? 'Less than a second ago' : a === 1 ? 'About a minute ago' : `${a} minutes ago`; };
const up = (d, t) => { const a = d.clock - t; return a <= 0 ? 'Up Less than a second' : a === 1 ? 'Up About a minute' : `Up ${a} minutes`; };
const dk = m => { if (m.docker.clock === undefined) { m.docker.clock = 0; } return m.docker; };
const table = (rows) => { const w = rows[0].map((_, i) => Math.max(...rows.map(r => String(r[i]).length))); return rows.map(r => r.map((x, i) => String(x).padEnd(w[i])).join('   ').trimEnd()); };
const findCt = (d, n) => d.containers.find(c => c.name === n || c.id.startsWith(n) || '/' + c.name === n);
const findImg = (d, ref) => { const r = normRef(ref); return d.images.find(i => i.ref === r || i.id.startsWith(ref)); };
const tick = m => { const d = dk(m); d.clock++; d.containers.forEach(c => { if (c.status === 'restarting') { c.restarts++; if (c.logs.length < 40) c.logs.push(...(c.crashLog || [])); } }); };

function ensureImage(c, m, ref, quiet) {
  const d = dk(m), r = normRef(ref); let im = d.images.find(i => i.ref === r); if (im) return im;
  const [name, tag] = splitRef(r); const reg_ = REGISTRY[name];
  if (!reg_ || !reg_.tags.includes(tag)) {
    if (!quiet) { c.out(`Unable to find image '${r}' locally`); c.err(`docker: Error response from daemon: pull access denied for ${name}, repository does not exist or may require 'docker login': denied: requested access to the resource is denied`); }
    else c.err(`Error response from daemon: pull access denied for ${name}, repository does not exist or may require 'docker login'`);
    return null;
  }
  if (!quiet) { c.out(`Unable to find image '${r}' locally`); }
  c.out(`${tag}: Pulling from library/${name}`); c.out(`${hex(r + 'l', 12)}: Pull complete`); c.out(`Digest: sha256:${hex(r, 64)}`); c.out(`Status: Downloaded newer image for ${r}`);
  im = { ref: r, id: hex(r, 12), kind: reg_.kind, mb: reg_.mb[tag] ?? 100, created: d.clock, user: 'root', layers: [], facts: { user: 'root', port: reg_.kind === 'nginx' ? 80 : reg_.kind === 'postgres' ? 5432 : reg_.kind === 'redis' ? 6379 : reg_.kind === 'caddy' ? 80 : 0 } };
  d.images.push(im); return im;
}
function parsePort(s) {
  const m = /^(?:([\d.]+):)?(\d+):(\d+)(?:\/(tcp|udp))?$/.exec(String(s)); if (!m) return null; return { ip: m[1] || '0.0.0.0', host: +m[2], cont: +m[3], proto: m[4] || 'tcp' };
}
const fmtPorts = ct => ct.status === 'running' ? ct.ports.map(p => `${p.ip}:${p.host}->${p.cont}/${p.proto || 'tcp'}`).join(', ') : '';
function volHolder(m, ct, path) {
  const mt = ct.mounts.find(x => x.dst === path); const d = dk(m);
  if (!mt) return { get n() { return ct.writable.hits; }, set n(v) { ct.writable.hits = v; }, ok: true, where: 'container layer' };
  if (mt.type === 'volume') { const v = d.volumes[mt.src]; return { get n() { return v.data.hits || 0; }, set n(x) { v.data.hits = x; }, ok: true, where: 'volume ' + mt.src }; }
  const node = m.get(mt.src); const writable = node && (node.o === '10001' || (node.m & 0o002) || ct.facts.user === 'root');
  return { get n() { const f = node && node.c['app.db']; return f ? +f.s.replace(/\D/g, '') || 0 : 0; }, set n(x) { node.c['app.db'] = F('SQLite-sim hits=' + x, '10001', '10001', 0o644); }, ok: !!writable, where: 'bind mount ' + mt.src };
}
// ---- app behaviour ----
export function appResponse(m, ct, path) {
  if (ct.status !== 'running') return { refused: true };
  if (ct.kind === 'nginx') { ct.logs.push(`172.17.0.1 - - [15/Dec/2026:10:42:07 +0000] "GET ${path} HTTP/1.1" 200 615 "-" "curl/8.5.0" "-"`); return { status: 200, body: '<!DOCTYPE html>\n<html>\n<head><title>Welcome to nginx!</title></head>\n<body>\n<h1>Welcome to nginx!</h1>\n<p>If you see this page, nginx is successfully installed and working.</p>\n</body>\n</html>' }; }
  if (ct.kind === 'caddy') return { status: 200, body: '<!DOCTYPE html><title>Caddy works!</title><h1>Caddy works!</h1>' };
  if (ct.kind === 'app') {
    if (ct.facts.bind === 'loopback') return { reset: true };
    if (path === '/health') return { status: 200, body: '{"status":"ok"}', json: true };
    if (path === '/' || path === '') {
      const h = volHolder(m, ct, '/data');
      if (!h.ok) { ct.logs.push('sqlite3.OperationalError: unable to open database file'); return { status: 500, body: '<!doctype html>\n<title>500 Internal Server Error</title>\n<h1>Internal Server Error</h1>' }; }
      h.n = h.n + 1; return { status: 200, body: `{"app":"flask-demo","version":"${ct.version || '1.0'}","visits":${h.n}}`, json: true };
    }
    return { status: 404, body: '<!doctype html>\n<title>404 Not Found</title>\n<h1>Not Found</h1>' };
  }
  return { reset: true };
}
function startContainer(c, m, ct) {
  const d = dk(m);
  for (const p of ct.ports) { const o = m.portOwner(p.host); if (o && !(o === 'container ' + ct.name)) { c.err(`docker: Error response from daemon: ${o.startsWith('container') ? `driver failed programming external connectivity on endpoint ${ct.name} (${hex(ct.name, 64)}): Bind for 0.0.0.0:${p.host} failed: port is already allocated` : `failed to set up container networking: driver failed programming external connectivity on endpoint ${ct.name} (${hex(ct.name, 64)}): failed to bind host port for 0.0.0.0:${p.host}:172.17.0.2:${p.cont}/tcp: address already in use`}`); ct.status = 'created'; return false; } }
  ct.t0 = d.clock; ct.restarts = ct.restarts || 0; ct.crashLog = null; ct.logs.push(...[]);
  const crash = (lines, why) => { ct.exit = 1; ct.crashLog = lines; ct.logs.push(...lines); ct.status = ct.restart && ct.restart !== 'no' ? 'restarting' : 'exited'; ct.why = why; return true; };
  if (ct.kind === 'postgres' && !ct.env.POSTGRES_PASSWORD) return crash(['Error: Database is uninitialized and superuser password is not specified.', '       You must specify POSTGRES_PASSWORD to a non-empty value for the superuser. For example,', '       "-e POSTGRES_PASSWORD=password" on "docker run".'], 'env');
  if (ct.kind === 'app') {
    const f = ct.img.facts || {}; const deps = ct.img.deps || [];
    if (/gunicorn/.test((ct.img.facts.cmd || '') + (ct.img.facts.entrypoint || '')) && !deps.includes('gunicorn')) return crash(['exec /usr/local/bin/gunicorn: no such file or directory'.replace('exec /usr/local/bin/gunicorn', 'exec: "gunicorn": executable file not found in $PATH')], 'deps');
    if (!deps.includes('flask')) return crash(['Traceback (most recent call last):', '  File "/app/app.py", line 3, in <module>', '    from flask import Flask, jsonify', "ModuleNotFoundError: No module named 'flask'"], 'deps');
    const miss = (ct.img.needs || []).filter(k => !ct.env[k] && ct.img.facts.env[k] === undefined);
    if (miss.length) return crash(['Traceback (most recent call last):', '  File "/app/app.py", line 7, in <module>', `    app.config["${miss[0]}"] = os.environ["${miss[0]}"]`, `KeyError: '${miss[0]}'`], 'env');
    ct.logs.push('[2026-12-15 10:41:58 +0000] [1] [INFO] Starting gunicorn 22.0.0', `[2026-12-15 10:41:58 +0000] [1] [INFO] Listening at: http://${f.bind === 'loopback' ? '127.0.0.1' : '0.0.0.0'}:${f.port || 8000} (1)`, '[2026-12-15 10:41:58 +0000] [7] [INFO] Booting worker with pid: 7');
  }
  if (ct.kind === 'nginx') ct.logs.push('/docker-entrypoint.sh: Configuration complete; ready for start up', '2026/12/15 10:41:58 [notice] 1#1: start worker processes');
  if (ct.kind === 'postgres') ct.logs.push('PostgreSQL init process complete; ready for start up.', '2026-12-15 10:41:59.221 UTC [1] LOG:  database system is ready to accept connections');
  if (ct.kind === 'redis') ct.logs.push('* Ready to accept connections tcp');
  ct.status = 'running'; ct.exit = 0; ct.restarts = 0; if (ct.hasHealth) ct.health = 'healthy';
  return true;
}
function specFromRun(c, m, a) {
  const spec = { ports: [], mounts: [], env: {}, restart: 'no', detach: false, rm: false, name: null, net: 'bridge', cmd: [] };
  let i = 0; const need = () => a[++i];
  for (; i < a.length; i++) {
    let t = a[i]; if (!t.startsWith('-') || t === '-') break; let val = null; if (t.startsWith('--') && t.includes('=')) { val = t.slice(t.indexOf('=') + 1); t = t.slice(0, t.indexOf('=')); }
    const v = () => val !== null ? val : need();
    if (t === '-d' || t === '--detach') spec.detach = true; else if (t === '--rm') spec.rm = true; else if (['-it', '-i', '-t', '-ti', '--init'].includes(t)) spec.it = true;
    else if (t === '--name') spec.name = v(); else if (t === '-p' || t === '--publish') { const s = v(); const p = parsePort(s); if (!p) { c.err(`docker: invalid published port specification: ${s}`); return null; } spec.ports.push(p); }
    else if (t === '-e' || t === '--env') { const s = v(); const j = s.indexOf('='); if (j < 0) spec.env[s] = m.env[s] || ''; else spec.env[s.slice(0, j)] = s.slice(j + 1); }
    else if (t === '--env-file') { const f = m.get(m.resolve(v())); if (!f) { c.err('docker: open ' + a[i] + ': no such file or directory'); return null; } f.s.split('\n').forEach(l => { const j = l.indexOf('='); if (l.trim() && !l.startsWith('#') && j > 0) spec.env[l.slice(0, j)] = l.slice(j + 1); }); }
    else if (t === '-v' || t === '--volume') { const s = v().split(':'); if (s.length < 2) { c.err(`docker: invalid volume specification: '${s[0]}'`); return null; } const src = s[0]; const bind = /^[./~]/.test(src); spec.mounts.push({ type: bind ? 'bind' : 'volume', src: bind ? m.resolve(src) : src, dst: s[1], ro: s[2] === 'ro' }); }
    else if (t === '--restart') spec.restart = v(); else if (t === '--network' || t === '--net') spec.net = v(); else if (t === '-m' || t === '--memory') spec.mem = v(); else if (t === '--cpus') spec.cpus = v(); else if (t === '-u' || t === '--user') spec.user = v(); else if (t === '-w' || t === '--workdir') v();
    else { c.err(`unknown flag: ${t}\nSee 'docker run --help'. (This simulator supports -d --rm -it --name -p -v -e --env-file --restart --network -m --cpus -u)`); return null; }
  }
  spec.ref = a[i]; spec.cmd = a.slice(i + 1); return spec;
}
function createCt(c, m, spec, img) {
  const d = dk(m); let name = spec.name; if (name && d.containers.some(x => x.name === name)) { const o = d.containers.find(x => x.name === name); c.err(`docker: Error response from daemon: Conflict. The container name "/${name}" is already in use by container "${hex(o.name + 'full', 64)}". You have to remove (or rename) that container to be able to reuse that name.`); return null; }
  if (!name) name = NAMES[(d.seq - 1) % NAMES.length]; d.seq++;
  for (const mt of spec.mounts) { if (mt.type === 'volume' && !d.volumes[mt.src]) d.volumes[mt.src] = { name: mt.src, data: {}, created: d.clock }; if (mt.type === 'bind' && !m.get(mt.src)) m.mkdirp(mt.src, 'root', 'root'); }
  if (spec.net !== 'bridge' && spec.net !== 'host' && !d.networks.some(n => n.name === spec.net)) { c.err(`docker: Error response from daemon: network ${spec.net} not found`); return null; }
  const ct = { id: hex(name + d.seq + img.id, 12), name, image: img.ref, img, kind: img.kind, facts: img.facts || {}, cmd: spec.cmd.length ? spec.cmd.join(' ') : (img.facts.cmd ? img.facts.cmd.replace(/[\[\]"]/g, '').replace(/,\s*/g, ' ') : img.kind === 'nginx' ? 'nginx -g daemon off;' : img.kind), status: 'created', ports: spec.ports, mounts: spec.mounts, env: { ...(img.facts.env || {}), ...spec.env }, restart: spec.restart, t0: d.clock, logs: [], restarts: 0, net: spec.net, writable: { hits: 0 }, version: img.version, hasHealth: !!(img.facts && img.facts.health) || !!spec.health, health: 'none', cpu: 0.2, memPct: 1.1, mem: spec.mem, cpus: spec.cpus, project: spec.project, service: spec.service };
  if (spec.cpuHog) { ct.cpu = spec.cpuHog; }
  d.containers.push(ct); return ct;
}
function oneShot(c, m, img, spec) { // docker run --rm image cmd
  const a = spec.cmd; const out = c.out; const d = dk(m);
  if (img.kind === 'hello') { ['', 'Hello from Docker!', 'This message shows that your installation appears to be working correctly.', '', 'To generate this message, Docker took the following steps:', ' 1. The Docker client contacted the Docker daemon.', ' 2. The Docker daemon pulled the "hello-world" image from the Docker Hub.', ' 3. The Docker daemon created a new container from that image which runs the executable that produces the output you are currently reading.', ' 4. The Docker daemon streamed that output to the Docker client, which sent it to your terminal.', ''].forEach(out); return 0; }
  if (!a.length) { if (img.kind === 'base') { c.note('Interactive shells (-it ... sh) are not simulated. Give a command instead, e.g.: docker run --rm alpine ls /'); return 0; } return null; }
  const [cmd, ...r] = a;
  if (cmd === 'echo') { out(r.join(' ')); return 0; } if (cmd === 'whoami') { out(spec.user || 'root'); return 0; } if (cmd === 'cat' && r[0] === '/etc/os-release') { out(img.ref.startsWith('alpine') ? 'NAME="Alpine Linux"\nID=alpine\nVERSION_ID=3.20.3' : 'PRETTY_NAME="Ubuntu 24.04 LTS"\nNAME="Ubuntu"\nVERSION_ID="24.04"'); return 0; }
  if (cmd === 'ls') { out('bin  dev  etc  home  lib  proc  root  tmp  usr  var'); return 0; }
  if (cmd === 'tar') { // volume backup / restore helper
    const arc = r.find(x => /\.(tgz|tar\.gz|tar)$/.test(x)); const src = r.includes('-C') ? r[r.indexOf('-C') + 1] : '/data'; const create = /c/.test(r[0] || '') && /^-?[a-z]*c/.test(r[0]); const mt = x => spec.mounts.find(y => x === y.dst || x.startsWith(y.dst + '/'));
    if (!arc) { c.err('tar: no archive given'); return 1; } const am = mt(arc); if (!am) { c.err(`tar: ${arc}: Cannot open: No such file or directory`); return 1; }
    const hostFile = m.resolve(am.src + arc.slice(am.dst.length)); const vm = mt(src);
    if (!vm || vm.type !== 'volume') { c.err('tar: this simulator only archives a named volume mounted at the -C path'); return 1; }
    if (create) { const err = m.write(hostFile, `SIMULATED-TAR-ARCHIVE of volume ${vm.src}: ${JSON.stringify(d.volumes[vm.src].data)}`, { meta: { vol: { ...d.volumes[vm.src].data } } }); if (err) { c.err(`tar: ${arc}: Cannot open: ${err}`); return 1; } return 0; }
    const f = m.get(hostFile); if (!f || !f.meta) { c.err(`tar: ${arc}: Cannot open: No such file or directory`); return 1; } d.volumes[vm.src].data = { ...f.meta.vol }; return 0;
  }
  c.err(`docker: Error response from daemon: failed to create task for container: OCI runtime create failed: exec: "${cmd}": executable file not found in $PATH: unknown`); return 127;
}
function dockerAccess(c) {
  const u = c.m.users[c.m.user]; if (c.m.user === 'root' || (u && u.groups.includes('docker'))) return true;
  c.err('permission denied while trying to connect to the Docker daemon socket at unix:///var/run/docker.sock: Get "http://%2Fvar%2Frun%2Fdocker.sock/v1.47/containers/json": dial unix /var/run/docker.sock: connect: permission denied');
  c.note('Fix: ask the server owner to add your user to the "docker" group (sudo usermod -aG docker YOU), then log in again. Note that the docker group is effectively root access.'); return false;
}
export function buildImage(c, m, dir, tag, quiet = false) {
  const d = dk(m); const dn = m.get(m.resolve(dir + '/Dockerfile')); const dabs = m.resolve(dir);
  if (!dn) { c.err(`ERROR: failed to solve: failed to read dockerfile: open Dockerfile: no such file or directory`); return null; }
  const files = {}; const walk = (n, p) => { Object.keys(n.c).forEach(k => { const x = n.c[k]; if (x.t === 'f') files[p + k] = x.s; else walk(x, p + k + '/'); }); }; walk(m.get(dabs), '');
  const di = files['.dockerignore'];
  const r = simulateBuild(dn.s, { files, dockerignore: di === undefined ? '' : di }, d.cache, tag);
  r.lines.forEach(l => c.out(l)); if (!r.ok) return null;
  r.warnings.slice(0, 3).forEach(w => c.note(`warning (line ${w.line}): ${w.msg}`));
  const kept = Object.fromEntries(Object.entries(files).filter(([p]) => !r.lines.join('').includes('x') || true)); // all non-ignored files are in the image when COPY . .
  const needs = []; const rx = /os\.environ\[['"](\w+)['"]\]/g; let mm; const py = files['app.py'] || ''; while ((mm = rx.exec(py))) needs.push(mm[1]);
  const deps = (files['requirements.txt'] || '').split('\n').map(s => s.trim().toLowerCase().split(/[=<>~\[ ]/)[0]).filter(Boolean);
  const ver = /VERSION\s*=\s*["']([\d.]+)["']/.exec(py);
  const norm = normRef(tag); const old = d.images.find(i => i.ref === norm); const im = { ref: norm, id: hex(norm + JSON.stringify(Object.entries(files).map(([k, v]) => k + hex(v, 6))), 12), kind: 'app', mb: r.size, created: d.clock, facts: r.facts, layers: r.layers, needs, deps, version: ver ? ver[1] : '1.0', files: Object.fromEntries(Object.entries(files).filter(([p]) => !p.startsWith('.git') && p !== '.dockerignore')), copiedAll: /COPY \. /.test(dn.s) };
  if (old) d.images.splice(d.images.indexOf(old), 1); d.images.push(im); if (!quiet) c.out(`Successfully built ${im.id}\nSuccessfully tagged ${norm}`); return im;
}
function jget(o, path) { return path.split('.').reduce((a, k) => a == null ? a : a[k], o); }
function inspectObj(ct) { return { Id: hex(ct.name + 'full', 64), Name: '/' + ct.name, State: { Status: ct.status, Running: ct.status === 'running', ExitCode: ct.exit || 0, RestartCount: ct.restarts || 0, Health: ct.hasHealth ? { Status: ct.health } : undefined }, Config: { Image: ct.image, Env: Object.entries(ct.env).map(([k, v]) => `${k}=${v}`), User: ct.facts.user === 'root' ? '' : ct.facts.user }, HostConfig: { RestartPolicy: { Name: ct.restart }, PortBindings: Object.fromEntries(ct.ports.map(p => [`${p.cont}/tcp`, [{ HostIp: p.ip, HostPort: String(p.host) }]])), Memory: ct.mem || 0 }, Mounts: ct.mounts.map(x => ({ Type: x.type, Name: x.type === 'volume' ? x.src : undefined, Source: x.type === 'volume' ? `/var/lib/docker/volumes/${x.src}/_data` : x.src, Destination: x.dst })), NetworkSettings: { IPAddress: '172.17.0.' + (2 + (hash(ct.name) % 200)), Networks: { [ct.net]: {} } } }; }

reg('docker', c => {
  const a = c.argv, m = c.m; const sub = a[0]; const d = dk(m);
  if (!sub || sub === '--help') { c.out('Usage:  docker [OPTIONS] COMMAND\n\nCommon Commands:\n  run  ps  images  pull  build  exec  logs  stop  start  rm  rmi  inspect  stats\n  volume  network  system  compose\n'); c.note('Simulated Docker. See the Command Reference for what each command does.'); return 0; }
  if (sub === '--version' || sub === '-v') { c.out('Docker version 27.3.1, build ce12230 (simulated)'); return 0; }
  if (sub === 'version') { c.out('Client:\n Version:           27.3.1 (simulated)\n\nServer: Docker Engine - Community\n Engine:\n  Version:          27.3.1 (simulated)'); return 0; }
  if (!dockerAccess(c)) return 1;
  if (!m.pkgs.has('docker') && !m.services.docker) { c.err('Cannot connect to the Docker daemon. Is the docker daemon running?'); return 1; }
  if (m.services.docker && !m.services.docker.active) { c.err('Cannot connect to the Docker daemon at unix:///var/run/docker.sock. Is the docker daemon running?'); c.note('Try: sudo systemctl start docker'); return 1; }
  if (sub !== 'compose') tick(m);
  const rest = a.slice(1);
  switch (sub) {
    case 'compose': return compose(c, rest);
    case 'ps': case 'container': {
      let args = rest; if (sub === 'container') { if (rest[0] !== 'ls' && rest[0] !== 'ps') return docker2(c, rest.slice(1), rest[0]); args = rest.slice(1); }
      const { f } = flags(args); const all = f.has('a') || f.has('--all'); const list = d.containers.filter(x => all || x.status === 'running' || x.status === 'restarting');
      if (f.has('q')) { list.forEach(x => c.out(x.id)); return 0; }
      const st = x => x.status === 'running' ? `${up(d, x.t0)}${x.hasHealth ? (d.clock - x.t0 < 1 ? ' (health: starting)' : ` (${x.health})`) : ''}` : x.status === 'restarting' ? `Restarting (${x.exit}) ${Math.max(1, d.clock - x.t0)} seconds ago` : x.status === 'created' ? 'Created' : `Exited (${x.exit}) ${ago(d, x.t0).replace(' ago', '')} ago`;
      c.out(table([['CONTAINER ID', 'IMAGE', 'COMMAND', 'CREATED', 'STATUS', 'PORTS', 'NAMES'], ...list.map(x => [x.id, x.image.replace(':latest', ''), '"' + x.cmd.slice(0, 18) + (x.cmd.length > 18 ? '…' : '') + '"', ago(d, x.t0), st(x), fmtPorts(x), x.name])]).join('\n')); return 0;
    }
    case 'images': case 'image': { if (sub === 'image' && rest[0] === 'prune') return pruneImages(c, rest); const args = sub === 'image' ? rest.slice(1) : rest; c.out(table([['REPOSITORY', 'TAG', 'IMAGE ID', 'CREATED', 'SIZE'], ...d.images.map(i => { const [n, t] = splitRef(i.ref); return [n, t, i.id, ago(d, i.created), i.mb < 1 ? '0.02MB' : i.mb >= 1000 ? (i.mb / 1000).toFixed(2) + 'GB' : Math.round(i.mb) + 'MB']; })]).join('\n')); return 0; }
    case 'pull': { if (!rest[0]) { c.err('"docker pull" requires 1 argument'); return 1; } const r = normRef(rest[0]); if (d.images.some(i => i.ref === r)) { c.out(`${r.split(':')[1]}: Pulling from library/${r.split(':')[0]}`); c.out(`Digest: sha256:${hex(r, 64)}`); c.out(`Status: Image is up to date for ${r}`); return 0; } return ensureImage(c, m, rest[0], true) ? 0 : 1; }
    case 'run': { if (!rest.length) { c.err('docker: "docker run" requires at least 1 argument'); return 1; } const spec = specFromRun(c, m, rest); if (!spec) return 125; if (!spec.ref) { c.err('docker: "docker run" requires at least 1 argument'); return 125; }
      const had = d.images.some(i => i.ref === normRef(spec.ref)); const img = ensureImage(c, m, spec.ref, false); if (!img) return 125;
      if (spec.rm && !spec.detach || (spec.cmd.length && ['base', 'hello'].includes(img.kind))) { for (const mt of spec.mounts) if (mt.type === 'volume' && !d.volumes[mt.src]) d.volumes[mt.src] = { name: mt.src, data: {}, created: d.clock }; const r = oneShot(c, m, img, spec); if (r !== null) return r; }
      if (img.kind === 'hello' || (img.kind === 'base' && !spec.cmd.length)) { const r = oneShot(c, m, img, spec); return r || 0; }
      const ct = createCt(c, m, spec, img); if (!ct) return 125; const ok = startContainer(c, m, ct); if (!ok) { return 125; }
      if (!spec.detach) { c.out(ct.logs.join('\n')); c.note('Simulation: a foreground container would hold your terminal until Ctrl+C. It was started in the background; use -d next time.'); } else c.out(hex(ct.name + 'full', 64)); return 0; }
    default: return docker2(c, rest, sub);
  }
});
function pruneImages(c, rest) { c.ask('WARNING! This will remove all dangling images.\nAre you sure you want to continue? [y/N] ', {}, ans => { if (/^y/i.test(ans)) { const m = c.m, d = dk(m); const used = new Set(d.containers.map(x => x.img.id)); if (rest.includes('-a')) d.images = d.images.filter(i => used.has(i.id)); if (m.bloat) { m.disk.used -= m.bloat.gb; c.s.lines.push({ k: 'o', s: `Total reclaimed space: ${m.bloat.gb}GB` }); m.bloat = null; } else c.s.lines.push({ k: 'o', s: 'Total reclaimed space: 0B' }); } }); }
function docker2(c, rest, sub) {
  const m = c.m, d = dk(m);
  if (sub === 'container') { sub = rest[0]; rest = rest.slice(1); }
  const names = () => rest.filter(x => !x.startsWith('-'));
  const needCt = (n) => { const ct = findCt(d, n); if (!ct) c.err(`Error response from daemon: No such container: ${n}`); return ct; };
  switch (sub) {
    case 'stop': case 'kill': { let code = 0; for (const n of names()) { const ct = needCt(n); if (!ct) { code = 1; continue; } ct.status = 'exited'; ct.exit = 137 === 0 ? 0 : 143; ct.t0 = d.clock; c.out(n); } if (!names().length) { c.err('"docker stop" requires at least 1 argument.'); return 1; } return code; }
    case 'start': { let code = 0; for (const n of names()) { const ct = needCt(n); if (!ct) { code = 1; continue; } if (!startContainer(c, m, ct)) code = 1; else c.out(n); } return code; }
    case 'restart': { let code = 0; for (const n of names()) { const ct = needCt(n); if (!ct) { code = 1; continue; } ct.status = 'exited'; if (!startContainer(c, m, ct)) code = 1; else c.out(n); } return code; }
    case 'rm': { const { f } = flags(rest); let code = 0; for (const n of rest.filter(x => !x.startsWith('-'))) { const ct = needCt(n); if (!ct) { code = 1; continue; } if ((ct.status === 'running' || ct.status === 'restarting') && !f.has('f')) { c.err(`Error response from daemon: cannot remove container "/${ct.name}": container is running: stop the container before removing or force remove`); code = 1; continue; } d.containers.splice(d.containers.indexOf(ct), 1); c.out(n); } return code; }
    case 'rmi': { let code = 0; for (const n of names()) { const im = findImg(d, n); if (!im) { c.err(`Error response from daemon: No such image: ${n}`); code = 1; continue; } const u = d.containers.find(x => x.img === im); if (u) { c.err(`Error response from daemon: conflict: unable to delete ${im.id} (must be forced) - image is being used by ${u.status === 'running' ? 'running' : 'stopped'} container ${u.id}`); code = 1; continue; } d.images.splice(d.images.indexOf(im), 1); c.out(`Untagged: ${im.ref}`); c.out(`Deleted: sha256:${hex(im.id, 64)}`); } return code; }
    case 'logs': { const { f } = flags(rest, 'n'); const ni = rest.indexOf('--tail'); const tail = ni >= 0 ? +rest[ni + 1] : null; const n = names().filter(x => x !== String(tail))[0]; const ct = needCt(n); if (!ct) return 1; let L = ct.logs; if (tail) L = L.slice(-tail); if (!L.length) return 0; c.out(L.join('\n')); if (f.has('f') || f.has('--follow')) c.note('(simulation prints the current log and returns; real -f keeps streaming until Ctrl+C)'); return 0; }
    case 'exec': {
      const a = rest.filter(x => !['-it', '-i', '-t', '-d'].includes(x)); const n = a[0]; const ct = needCt(n); if (!ct) return 1; if (ct.status !== 'running') { c.err(`Error response from daemon: container ${ct.id} is not running`); return 1; } const [cmd, ...r] = a.slice(1);
      if (!cmd) { c.err('"docker exec" requires at least 2 arguments.'); return 1; } if (['sh', 'bash'].includes(cmd) && !r.length) { c.note('Interactive shells are not simulated. Run single commands: docker exec NAME ls /app'); return 0; }
      const u = ct.facts.user === 'root' ? 'root' : ct.facts.user; const fl = ct.img.files || {}; const wd = ct.facts.workdir || '/';
      if (cmd === 'whoami') c.out(u); else if (cmd === 'id') c.out(u === 'root' ? 'uid=0(root) gid=0(root) groups=0(root)' : `uid=10001(${u}) gid=10001(${u}) groups=10001(${u})`); else if (cmd === 'hostname') c.out(ct.id);
      else if (cmd === 'env' || cmd === 'printenv') Object.entries({ PATH: '/usr/local/bin:/usr/bin:/bin', HOSTNAME: ct.id, ...ct.env }).forEach(([k, v]) => c.out(`${k}=${v}`));
      else if (cmd === 'pwd') c.out(wd); else if (cmd === 'echo') c.out(r.join(' '));
      else if (cmd === 'ls') { const p = (r[0] || wd).replace(/\/$/, ''); if (ct.kind === 'nginx' && p.includes('html')) c.out('50x.html  index.html'); else if (ct.kind === 'app' && (p === wd || p === '/app')) c.out(Object.keys(fl).filter(x => !x.includes('/')).sort().join('  ')); else if (p === '/data' || ct.mounts.some(x => x.dst === p)) c.out(volHolder(m, ct, p).n ? 'app.db' : ''); else c.out('bin  dev  etc  home  lib  proc  root  tmp  usr  var'); }
      else if (cmd === 'cat') { const p = r[0] || ''; const rel = p.replace(/^\/app\//, ''); if (fl[rel] !== undefined && p.startsWith('/app/')) c.out(fl[rel]); else { c.err(`cat: ${p}: No such file or directory`); return 1; } }
      else { c.err(`OCI runtime exec failed: exec failed: unable to start container process: exec: "${cmd}": executable file not found in $PATH: unknown`); return 126; } return 0; }
    case 'inspect': { const { f } = flags(rest); const fi = rest.findIndex(x => x === '-f' || x === '--format'); const n = rest.filter((x, i) => !x.startsWith('-') && i !== fi + 1)[0]; const ct = findCt(d, n); if (!ct) { c.err(`Error: No such object: ${n}`); return 1; } const o = inspectObj(ct); if (fi >= 0) { const mm = /\{\{\s*\.([\w.]+)\s*\}\}/.exec(rest[fi + 1]); const v = mm ? jget(o, mm[1]) : undefined; c.out(typeof v === 'object' ? JSON.stringify(v) : String(v ?? '<no value>')); } else c.out(JSON.stringify([o], null, 2)); return 0; }
    case 'build': { const { f } = flags(rest, 't'); const ti = rest.findIndex(x => x === '-t' || x === '--tag'); const tag = ti >= 0 ? rest[ti + 1] : null; const dir = rest.filter((x, i) => !x.startsWith('-') && i !== ti + 1).pop(); if (!dir) { c.err('docker: \'docker buildx build\' requires 1 argument'); return 1; } const im = buildImage(c, m, dir, tag || 'untagged:latest'); return im ? 0 : 1; }
    case 'tag': { const im = findImg(d, rest[0]); if (!im) { c.err(`Error response from daemon: No such image: ${rest[0]}`); return 1; } const n = normRef(rest[1]); d.images.push({ ...im, ref: n }); return 0; }
    case 'history': { const im = findImg(d, rest[0]); if (!im) { c.err(`Error response from daemon: No such image: ${rest[0]}`); return 1; } c.out(table([['IMAGE', 'CREATED BY', 'SIZE'], ...[...(im.layers || [])].reverse().map(l => [l.real ? hex(l.raw, 12) : '<missing>', l.raw.slice(0, 60), l.mb ? Math.round(l.mb) + 'MB' : '0B'])]).join('\n')); c.note('Anyone who has the image can read this history, including values set with ENV or ARG. Never put secrets in a Dockerfile.'); return 0; }
    case 'volume': {
      const [v, ...r] = rest; const nm = r.filter(x => !x.startsWith('-'));
      if (v === 'create') { const n = nm[0] || hex('anon' + d.clock, 64); if (d.volumes[n]) { c.out(n); return 0; } d.volumes[n] = { name: n, data: {}, created: d.clock }; c.out(n); return 0; }
      if (v === 'ls') { c.out(table([['DRIVER', 'VOLUME NAME'], ...Object.keys(d.volumes).map(n => ['local', n])]).join('\n')); return 0; }
      if (v === 'inspect') { const x = d.volumes[nm[0]]; if (!x) { c.err(`Error response from daemon: get ${nm[0]}: no such volume`); return 1; } c.out(JSON.stringify([{ CreatedAt: '2026-12-15T10:41:00Z', Driver: 'local', Mountpoint: `/var/lib/docker/volumes/${x.name}/_data`, Name: x.name, Scope: 'local' }], null, 2)); return 0; }
      if (v === 'rm') { let code = 0; for (const n of nm) { if (!d.volumes[n]) { c.err(`Error response from daemon: get ${n}: no such volume`); code = 1; continue; } const u = d.containers.find(x => x.mounts.some(y => y.src === n)); if (u) { c.err(`Error response from daemon: remove ${n}: volume is in use - [${hex(u.name + 'full', 64)}]`); code = 1; continue; } delete d.volumes[n]; c.out(n); } return code; }
      if (v === 'prune') { c.ask('WARNING! This will remove anonymous local volumes not used by at least one container.\nAre you sure you want to continue? [y/N] ', {}, ans => { if (/^y/i.test(ans)) { const used = new Set(d.containers.flatMap(x => x.mounts.map(y => y.src))); const gone = Object.keys(d.volumes).filter(k => !used.has(k) && /^[0-9a-f]{64}$/.test(k)); gone.forEach(k => delete d.volumes[k]); c.s.lines.push({ k: 'o', s: 'Deleted Volumes:\n' + gone.join('\n') + '\n\nTotal reclaimed space: 0B' }); c.s.lines.push({ k: 'n', s: 'Only ANONYMOUS volumes are pruned by default; your named volumes were kept (add -a to remove unused named ones: that deletes data!).' }); } }); return 0; }
      c.err('Usage: docker volume COMMAND (create | ls | inspect | rm | prune)'); return 1; }
    case 'network': {
      const [v, ...r] = rest; const nm = r.filter(x => !x.startsWith('-'));
      if (v === 'create') { if (d.networks.some(n => n.name === nm[0])) { c.err(`Error response from daemon: network with name ${nm[0]} already exists`); return 1; } d.networks.push({ name: nm[0] }); c.out(hex(nm[0], 64)); return 0; }
      if (v === 'ls') { c.out(table([['NETWORK ID', 'NAME', 'DRIVER', 'SCOPE'], ...d.networks.map(n => [hex(n.name, 12), n.name, ['host', 'none'].includes(n.name) ? n.name : 'bridge' === n.name ? 'bridge' : 'bridge', 'local'])]).join('\n')); return 0; }
      if (v === 'inspect') { const n = d.networks.find(x => x.name === nm[0]); if (!n) { c.err(`Error response from daemon: network ${nm[0]} not found`); return 1; } c.out(JSON.stringify([{ Name: n.name, Driver: 'bridge', Containers: Object.fromEntries(d.containers.filter(x => x.net === n.name && x.status === 'running').map(x => [hex(x.name + 'full', 64), { Name: x.name }])) }], null, 2)); return 0; }
      if (v === 'rm') { const i = d.networks.findIndex(x => x.name === nm[0]); if (i < 0) { c.err(`Error response from daemon: network ${nm[0]} not found`); return 1; } if (d.containers.some(x => x.net === nm[0])) { c.err(`Error response from daemon: error while removing network: network ${nm[0]} has active endpoints`); return 1; } d.networks.splice(i, 1); c.out(nm[0]); return 0; }
      c.err('Usage: docker network COMMAND (create | ls | inspect | rm)'); return 1; }
    case 'stats': { c.out(table([['CONTAINER ID', 'NAME', 'CPU %', 'MEM USAGE / LIMIT', 'MEM %'], ...d.containers.filter(x => x.status === 'running').map(x => [x.id, x.name, x.cpu.toFixed(2) + '%', `${Math.round(x.memPct * 19.6)}MiB / ${x.mem || '1.916GiB'}`, x.memPct.toFixed(2) + '%'])]).join('\n')); c.note('(snapshot; real "docker stats" updates live unless --no-stream)'); return 0; }
    case 'update': { const ci = rest.findIndex(x => x.startsWith('--cpus')), mi = rest.findIndex(x => x.startsWith('--memory') || x === '-m'); const n = rest[rest.length - 1]; const ct = needCt(n); if (!ct) return 1; const val = (i, k) => rest[i].includes('=') ? rest[i].split('=')[1] : rest[i + 1]; if (ci >= 0) { ct.cpus = val(ci); ct.cpu = Math.min(ct.cpu, parseFloat(ct.cpus) * 100); } if (mi >= 0) ct.mem = val(mi); c.out(n); return 0; }
    case 'system': { const [v, ...r] = rest; if (v === 'df') { const used = d.images.reduce((a, i) => a + i.mb, 0); const b = m.bloat; c.out(table([['TYPE', 'TOTAL', 'ACTIVE', 'SIZE', 'RECLAIMABLE'], ['Images', d.images.length + (b ? 14 : 0), new Set(d.containers.map(x => x.img.id)).size, b ? (b.gb + used / 1000).toFixed(1) + 'GB' : (used / 1000).toFixed(2) + 'GB', b ? b.gb + 'GB (' + Math.round(b.gb / (b.gb + used / 1000) * 100) + '%)' : '0B (0%)'], ['Containers', d.containers.length, d.containers.filter(x => x.status === 'running').length, '12MB', '0B'], ['Local Volumes', Object.keys(d.volumes).length, Object.keys(d.volumes).length, '40MB', '0B (0%)'], ['Build Cache', 18, 0, b ? '2.1GB' : '0B', b ? '2.1GB' : '0B']]).join('\n')); return 0; }
      if (v === 'prune') { const all = r.includes('-a'); c.ask(`WARNING! This will remove:\n  - all stopped containers\n  - all networks not used by at least one container\n  - all ${all ? 'images without at least one container associated to them' : 'dangling images'}\n  - unused build cache\n\nAre you sure you want to continue? [y/N] `, {}, ans => { if (/^y/i.test(ans)) { d.containers = d.containers.filter(x => x.status === 'running' || x.status === 'restarting'); const used = new Set(d.containers.map(x => x.img.id)); if (all) d.images = d.images.filter(i => used.has(i.id)); let rec = '0B'; if (m.bloat && all) { m.disk.used = +(m.disk.used - m.bloat.gb).toFixed(1); rec = m.bloat.gb + 'GB'; m.bloat = null; } else if (m.bloat) c.s.lines.push({ k: 'n', s: 'Most space is held by tagged-but-unused images. Without -a they are not "dangling", so they are kept.' }); c.s.lines.push({ k: 'o', s: `Total reclaimed space: ${rec}` }); c.s.lines.push({ k: 'n', s: 'Named volumes are NOT removed by docker system prune unless you add --volumes.' }); } }); return 0; }
      c.err('Usage: docker system (df | prune)'); return 1; }
    case 'login': c.err('docker login is not simulated: never type registry passwords into a practice tool. On a real server use a token or "docker login --password-stdin".'); return 1;
    default: c.err(`docker: '${sub}' is not a docker command.\nSee 'docker --help'`); return 1;
  }
}
// ---- Compose ----
function interpolate(text, vars, c) { return text.replace(/\$\{(\w+)(?::?-([^}]*))?\}/g, (_, k, def) => { if (vars[k] !== undefined && vars[k] !== '') return vars[k]; if (def !== undefined) return def; c.err(`WARN[0000] The "${k}" variable is not set. Defaulting to a blank string.`); return ''; }); }
function readEnvFile(m, abs) { const n = m.get(abs); if (!n) return null; const o = {}; n.s.split('\n').forEach(l => { const j = l.indexOf('='); if (l.trim() && !l.trim().startsWith('#') && j > 0) o[l.slice(0, j).trim()] = l.slice(j + 1).trim().replace(/^["']|["']$/g, ''); }); return o; }
function composeLoad(c) {
  const m = c.m; let cf = null, fi = null; for (const n of ['compose.yaml', 'compose.yml', 'docker-compose.yaml', 'docker-compose.yml']) if (m.get(m.resolve(n))) { cf = m.get(m.resolve(n)); fi = n; break; }
  if (!cf) { c.err('no configuration file provided: not found'); return null; }
  const dotenv = readEnvFile(m, m.resolve('.env')) || {}; const raw = interpolate(cf.s, { ...dotenv, ...m.env }, c);
  const v = validateCompose(raw); if (v.errors.length) { v.errors.forEach(e => c.err(`validating ${m.resolve(fi)}: ${e}`)); return null; }
  v.warnings.filter(w => /version/.test(w)).forEach(w => c.err('WARN[0000] ' + m.resolve(fi) + ': the attribute `version` is obsolete, it will be ignored, please remove it to avoid potential confusion'));
  const doc = v.doc; const project = String(doc.name || m.cwd.split('/').pop()).toLowerCase().replace(/[^a-z0-9_-]/g, ''); return { doc, project, dir: m.cwd, file: fi };
}
function compose(c, rest) {
  const m = c.m, d = dk(m); const sub = rest[0]; const args = rest.slice(1);
  if (!sub) { c.err('Usage:  docker compose [OPTIONS] COMMAND\nCommands: up down ps logs restart stop start pull build config'); return 1; }
  if (!['up', 'down', 'ps', 'logs', 'restart', 'stop', 'start', 'pull', 'build', 'config', 'rm'].includes(sub)) { c.err(`docker: unknown command: docker compose ${sub}`); return 1; }
  tick(m); const L = composeLoad(c); if (!L) return 1; const { doc, project, dir } = L; const svcs = Object.keys(doc.services);
  const cts = () => d.containers.filter(x => x.project === project);
  const only = args.filter(x => !x.startsWith('-') && !/^\d+$/.test(x));
  if (sub === 'config') { c.out(JSON.stringify(doc, null, 2).replace(/"([^"]+)":/g, '$1:')); return 0; }
  if (sub === 'ps') { const all = args.includes('-a'); c.out(table([['NAME', 'IMAGE', 'SERVICE', 'CREATED', 'STATUS', 'PORTS'], ...cts().filter(x => all || x.status === 'running' || x.status === 'restarting').map(x => [x.name, x.image.replace(':latest', ''), x.service, ago(d, x.t0), x.status === 'running' ? up(d, x.t0) + (x.hasHealth ? ' (healthy)' : '') : x.status === 'restarting' ? `Restarting (${x.exit}) ${Math.max(1, d.clock - x.t0)} seconds ago` : `Exited (${x.exit})`, fmtPorts(x)])]).join('\n')); return 0; }
  if (sub === 'logs') { const t = args.indexOf('--tail'); const n = t >= 0 ? +args[t + 1] : null; const targets = cts().filter(x => !only.filter(o => o !== String(n)).length || only.includes(x.service)); if (!targets.length) { c.err('no container found'); return 1; } targets.forEach(x => (n ? x.logs.slice(-n) : x.logs).forEach(l => c.out(`${x.name}  | ${l}`))); return 0; }
  if (sub === 'stop') { cts().forEach(x => { if (!only.length || only.includes(x.service)) { x.status = 'exited'; x.exit = 143; c.out(` ✔ Container ${x.name}   Stopped`); } }); return 0; }
  if (sub === 'start') { cts().forEach(x => { if (!only.length || only.includes(x.service)) { startContainer(c, m, x); c.out(` ✔ Container ${x.name}   Started`); } }); return 0; }
  if (sub === 'restart') { cts().forEach(x => { if (!only.length || only.includes(x.service)) { x.status = 'exited'; startContainer(c, m, x); c.out(` ✔ Container ${x.name}   Started`); } }); return 0; }
  if (sub === 'pull') { svcs.forEach(n => { const s = doc.services[n]; if (s.image) { const im = ensureImage(c, m, s.image, true); } }); return 0; }
  if (sub === 'down') {
    const vflag = args.includes('-v') || args.includes('--volumes'); const l = ['[+] Running (simulated)'];
    [...cts()].reverse().forEach(x => { d.containers.splice(d.containers.indexOf(x), 1); l.push(` ✔ Container ${x.name}   Removed`); });
    if (vflag) Object.keys(doc.volumes || {}).forEach(v => { const k = `${project}_${v}`; if (d.volumes[k]) { delete d.volumes[k]; d.volDeleted = true; l.push(` ✔ Volume ${k}   Removed`); } });
    const ni = d.networks.findIndex(n => n.name === `${project}_default`); if (ni >= 0) { d.networks.splice(ni, 1); l.push(` ✔ Network ${project}_default   Removed`); }
    c.out(l.join('\n')); if (!vflag && Object.keys(doc.volumes || {}).length) c.note('Named volumes were kept. Add -v only if you really want to DELETE the data.'); return 0;
  }
  if (sub === 'build') { for (const n of svcs) { const s = doc.services[n]; if (s.build) { const ctx = typeof s.build === 'string' ? s.build : s.build.context || '.'; if (!buildImage(c, m, ctx, `${project}-${n}`, true)) return 1; } } return 0; }
  // up
  const buildFlag = args.includes('--build'); const out = ['[+] Running (simulated)'];
  const netName = `${project}_default`; if (!d.networks.some(n => n.name === netName)) { d.networks.push({ name: netName }); out.push(` ✔ Network ${netName}   Created`); }
  for (const v of Object.keys(doc.volumes || {})) { const k = `${project}_${v}`; if (!d.volumes[k]) { d.volumes[k] = { name: k, data: {}, created: d.clock }; out.push(` ✔ Volume "${k}"   Created`); } }
  const order = [], seen = new Set(); const visit = n => { if (seen.has(n)) return; seen.add(n); const dp = doc.services[n].depends_on; (Array.isArray(dp) ? dp : Object.keys(dp || {})).forEach(visit); order.push(n); }; (only.length ? only : svcs).forEach(visit);
  let ok = true;
  for (const n of order) {
    const s = doc.services[n]; let img;
    if (s.build) { const ctx = typeof s.build === 'string' ? s.build : s.build.context || '.'; const tag = `${project}-${n}`; const exists = d.images.find(i => i.ref === normRef(tag)); if (!exists || buildFlag) { const buf = []; const sub = { ...c, out: t => buf.push(t) }; img = buildImage(sub, m, ctx, tag, true); if (!img) { buf.forEach(l => c.out(l)); c.err(`failed to solve: service "${n}" failed to build`); return 1; } out.push(` ✔ Service ${n}   Built`); } else img = exists; }
    else { img = ensureImage({ ...c, out: () => { } }, m, s.image, true); if (!img) { c.err(` ✘ Image ${s.image}   Error: pull access denied for ${s.image.split(':')[0]}`); return 1; } }
    const cname = `${project}-${n}-1`; let ct = d.containers.find(x => x.name === cname);
    const env = { ...(img.facts && img.facts.env || {}) }; arr(s.env_file).forEach(f => { const e = readEnvFile(m, m.resolve(dir + '/' + f)); if (e === null) { c.err(`env file ${m.resolve(dir + '/' + f)} not found: stat ${m.resolve(dir + '/' + f)}: no such file or directory`); ok = false; } else Object.assign(env, e); }); if (!ok) return 1; Object.entries(envOf(s)).forEach(([k, v]) => { if (v != null) env[k] = String(v); else if (m.env[k] !== undefined) env[k] = m.env[k]; });
    const spec = { ports: arr(s.ports).map(p => parsePort(String(p))).filter(Boolean), mounts: arr(s.volumes).map(v => { const p = String(v).split(':'); const bind = /^[./~]/.test(p[0]); return { type: bind ? 'bind' : 'volume', src: bind ? m.resolve(p[0].startsWith('.') ? dir + '/' + p[0] : p[0]) : `${project}_${p[0]}`, dst: p[1], ro: p[2] === 'ro' }; }), env, restart: s.restart || 'no', net: netName, name: cname, cmd: [], mem: s.mem_limit || (s.deploy && s.deploy.resources && s.deploy.resources.limits && s.deploy.resources.limits.memory), project, service: n, health: !!s.healthcheck };
    if (ct && ct.img.id !== img.id) { d.containers.splice(d.containers.indexOf(ct), 1); ct = null; out.push(` ✔ Container ${cname}   Recreated`); }
    if (ct && ct.status === 'running') { out.push(` ✔ Container ${cname}   Running`); continue; }
    if (ct) { ct.env = env; ct.ports = spec.ports; if (!startContainer(c, m, ct)) ok = false; out.push(` ✔ Container ${cname}   Started`); continue; }
    ct = createCt(c, m, spec, img); if (!ct) return 1; if (s.healthcheck) ct.hasHealth = true; const started = startContainer(c, m, ct);
    if (!started) { out.push(` ✘ Container ${cname}   Error`); ok = false; continue; }
    if (ct.status === 'restarting' || ct.status === 'exited') { out.push(` ✘ Container ${cname}   Error: exited (${ct.exit})`); if (order.some(o => { const dp = doc.services[o].depends_on; return dp && !Array.isArray(dp) && dp[n] && dp[n].condition === 'service_healthy'; })) { c.out(out.join('\n')); c.err(`dependency failed to start: container ${cname} is unhealthy`); return 1; } continue; }
    out.push(` ✔ Container ${cname}   ${s.healthcheck ? 'Healthy' : 'Started'}`);
  }
  c.out(out.join('\n')); if (!ok) return 1; return 0;
}
const arr = v => Array.isArray(v) ? v : v == null ? [] : [v];
