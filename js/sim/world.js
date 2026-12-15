// Builds the practice "world": a learner laptop + a practice VPS (203.0.113.10, a documentation-only address, RFC 5737).
import { Machine, Session, D, F, hex, reg, cmds, submit } from './core.js';
import './docker.js';
import { fingerprint } from './net.js';
import { buildImage } from './docker.js';
import { GOOD_DOCKERFILE } from '../dockerfile.js';

const APP_PY = v => `import os
import sqlite3

from flask import Flask, jsonify

VERSION = "${v}.0"
app = Flask(__name__)
app.config["SECRET_KEY"] = os.environ["SECRET_KEY"]  # fail fast if it is missing
DB_PATH = os.path.join(os.environ.get("DATA_DIR", "/data"), "app.db")


def count_visit():
    con = sqlite3.connect(DB_PATH)
    con.execute("CREATE TABLE IF NOT EXISTS hits (id INTEGER PRIMARY KEY AUTOINCREMENT)")
    con.execute("INSERT INTO hits DEFAULT VALUES")
    con.commit()
    n = con.execute("SELECT COUNT(*) FROM hits").fetchone()[0]
    con.close()
    return n


@app.route("/")
def index():
    return jsonify(app="flask-demo", version=VERSION, visits=count_visit())


@app.route("/health")
def health():
    return jsonify(status="ok")
`;
export const COMPOSE_APP = `name: flask-demo

services:
  web:
    build: .
    ports:
      - "127.0.0.1:8000:8000"
    env_file: .env
    restart: unless-stopped
    mem_limit: 256m
    volumes:
      - appdata:/data

volumes:
  appdata:
`;
export const repoFiles = v => ({
  'app.py': APP_PY(v), 'requirements.txt': 'flask==3.0.3\ngunicorn==22.0.0\n', 'Dockerfile': GOOD_DOCKERFILE, 'compose.yaml': COMPOSE_APP,
  '.env.example': 'SECRET_KEY=change-me-in-real-life\n', '.dockerignore': '.git\n.env\n__pycache__\n*.db\nvenv\n', 'README.md': '# flask-demo\nA tiny Flask app used in DeployLab. Visit counter stored in SQLite under /data.\n',
});
const G = (u) => ({ uid: 1000, g: u, home: '/home/' + u });

function baseFs(m, users) {
  m.mkdirp('/home'); ['bin', 'etc/ssh', 'tmp', 'usr/bin', 'usr/local/bin', 'opt', 'srv', 'var/log', 'var/lib', 'root', 'proc', 'dev'].forEach(p => m.mkdirp('/' + p));
  m.fs.c.tmp.m = 0o1777; m.fs.c.root.m = 0o700;
  m.put('/etc/os-release', 'PRETTY_NAME="Ubuntu 24.04 LTS"\nNAME="Ubuntu"\nVERSION_ID="24.04"\nVERSION="24.04 LTS (Noble Numbat)"\nID=ubuntu\n'); m.put('/etc/hostname', m.hostname + '\n');
  m.put('/etc/passwd', Object.entries(users).map(([n, u]) => `${n}:x:${u.uid}:${u.uid}::${u.home}:/bin/bash`).join('\n') + '\n');
  m.put('/etc/shadow', 'root:*:19000:0:99999:7:::\n', 'root', 'shadow', 0o640);
  m.put('/etc/ssh/sshd_config', '# Simulated, shortened sshd_config\nPort 22\nPermitRootLogin prohibit-password\nPasswordAuthentication yes\nPubkeyAuthentication yes\n');
  m.put('/var/log/syslog', 'Dec 15 08:01:12 host systemd[1]: Started ssh.service.\n'); m.put('/var/log/auth.log', 'Dec 15 08:01:12 host sshd[812]: Server listening on 0.0.0.0 port 22.\n', 'root', 'adm', 0o640);
}
function homeOf(m, u) { const g = m.users[u].g; m.mkdirp(m.users[u].home, u, g, 0o750); m.put(m.users[u].home + '/.bashrc', '# ~/.bashrc\nalias ll="ls -alF"\n', u, g); }

export function makeWorld() {
  const w = { hosts: {}, dns: { 'app.example.com': '203.0.113.10' }, repoUrl: 'https://git.example.com/demo/flask-demo.git', repoFiles, upstream: { version: 1, pinned: 1 } };
  // laptop
  const lu = { root: { uid: 0, g: 'root', home: '/root', groups: ['root'] }, student: { uid: 1000, g: 'student', home: '/home/student', groups: ['student', 'sudo', 'docker'] } };
  const L = new Machine({ name: 'local', hostname: 'laptop', ip: '192.168.1.20', user: 'student', cwd: '/home/student', users: lu, services: { docker: { desc: 'Docker Application Container Engine', active: true, enabled: true, pid: 700 } }, pkgs: new Set(['curl', 'git', 'docker']) });
  baseFs(L, lu); homeOf(L, 'student'); L.hostFp = fingerprint('laptop');
  const h = '/home/student', S = (p, s, mode = 0o644) => L.put(h + '/' + p, s, 'student', 'student', mode);
  S('projects/demo/README.md', '# Demo project\nThis folder is for practising Linux navigation.\nTry: ls, cd src, cat main.py\n'); S('projects/demo/notes.txt', 'remember: always read a command before you run it\n'); S('projects/demo/src/main.py', 'print("hello from main")\n'); S('projects/demo/src/utils.py', 'def add(a, b):\n    return a + b\n'); S('projects/demo/.hidden-config', 'debug=false\n');
  S('Documents/todo.txt', '1. learn ssh\n2. learn docker\n'); L.mkdirp(h + '/Downloads', 'student', 'student');
  S('deploy.sh', '#!/bin/bash\necho "Deploying the app..."\necho "Deploy finished"\n', 0o644); S('secrets/app.env', 'SECRET_KEY=practice-value-not-a-real-secret\n', 0o644);
  Object.entries(repoFiles(1)).forEach(([p, s]) => S('flask-demo/' + p, s));
  L.world = w; w.local = L;
  // vps
  const vu = { root: { uid: 0, g: 'root', home: '/root', groups: ['root'] }, deploy: { uid: 1001, g: 'deploy', home: '/home/deploy', groups: ['deploy', 'sudo', 'docker'] } };
  const V = new Machine({ name: 'vps', hostname: 'deploy-vps', ip: '203.0.113.10', user: 'deploy', cwd: '/home/deploy', users: vu, hostFp: fingerprint('deploy-vps-ed25519'),
    services: { ssh: { desc: 'OpenBSD Secure Shell server', active: true, enabled: true, port: 22, pid: 812 }, docker: { desc: 'Docker Application Container Engine', active: true, enabled: true, pid: 701 } }, pkgs: new Set(['curl', 'git', 'ufw', 'docker']),
    procs: [{ user: 'root', pid: 1, cpu: 0.0, mem: 0.5, cmd: '/sbin/init' }, { user: 'root', pid: 812, cpu: 0.0, mem: 0.3, cmd: 'sshd: /usr/sbin/sshd -D' }, { user: 'root', pid: 701, cpu: 0.4, mem: 2.1, cmd: '/usr/bin/dockerd' }, { user: 'root', pid: 640, cpu: 0.0, mem: 0.2, cmd: '/usr/sbin/cron -f' }] });
  baseFs(V, vu); homeOf(V, 'deploy'); V.world = w; w.vps = V; w.hosts[V.ip] = V;
  V.onService = () => refreshProxy(V);
  return w;
}
export function refreshProxy(V) {
  if (!V.proxy) return; const old = V.proxy.sites;
  if (V.proxy.type === 'nginx') { const f = V.get('/etc/nginx/sites-enabled/app'); if (f) { const sn = /server_name\s+([^;\s]+)/.exec(f.s), pp = /proxy_pass\s+http:\/\/[\w.]+:(\d+)/.exec(f.s); if (sn && pp) { const cert = old[sn[1]] ? old[sn[1]].cert : null; V.proxy.sites = { [sn[1]]: { upstream: +pp[1], cert } }; } } }
  else { const f = V.get('/etc/caddy/Caddyfile'); if (f) { const d = /^(\S+)\s*\{/m.exec(f.s), pp = /reverse_proxy\s+[\w.]*:(\d+)/.exec(f.s); if (d && pp) V.proxy.sites = { [d[1]]: { upstream: +pp[1], cert: 'valid' } }; } }
}
export function addNginx(V, upstream = 8000, cert = 'valid') {
  V.pkgs.add('nginx'); V.pkgs.add('certbot'); V.services.nginx = { desc: 'A high performance web server and a reverse proxy server', active: true, enabled: true, port: 80, pid: 900 }; V.services.nginx443 = undefined; delete V.services.nginx443;
  V.proxy = { type: 'nginx', sites: { 'app.example.com': { upstream, cert } } }; V.mkdirp('/etc/nginx/sites-enabled');
  V.put('/etc/nginx/sites-enabled/app', `server {\n    listen 80;\n    listen 443 ssl;\n    server_name app.example.com;\n    ssl_certificate /etc/letsencrypt/live/app.example.com/fullchain.pem;\n    ssl_certificate_key /etc/letsencrypt/live/app.example.com/privkey.pem;\n\n    location / {\n        proxy_pass http://127.0.0.1:${upstream};\n        proxy_set_header Host $host;\n        proxy_set_header X-Forwarded-Proto $scheme;\n    }\n}\n`);
  V.sshd; V.services.nginx.port = 80;
}
function installKey(w, name = 'id_ed25519', authorize = true) {
  const L = w.local, h = '/home/student/.ssh'; L.mkdirp(h, 'student', 'student', 0o700);
  const blob = 'AAAAC3NzaC1lZDI1NTE5AAAAI' + hex(name + 'practice', 40).replace(/[0-9]/g, d => 'QwErTyUiOp'[+d]);
  L.put(`${h}/${name}`, `-----BEGIN OPENSSH PRIVATE KEY-----\nSIMULATED-PRIVATE-KEY-MATERIAL-FOR-PRACTICE-ONLY\n-----END OPENSSH PRIVATE KEY-----\n`, 'student', 'student', 0o600); L.put(`${h}/${name}.pub`, `ssh-ed25519 ${blob} student@laptop\n`, 'student', 'student', 0o644);
  if (authorize) { const V = w.vps; V.mkdirp('/home/deploy/.ssh', 'deploy', 'deploy', 0o700); const cur = V.get('/home/deploy/.ssh/authorized_keys'); V.put('/home/deploy/.ssh/authorized_keys', (cur ? cur.s : '') + `ssh-ed25519 ${blob} student@laptop\n`, 'deploy', 'deploy', 0o600); }
  return blob;
}
const quiet = m => ({ m, s: null, out() { }, err() { }, note() { }, ask() { } });
function prebuild(m, dir, tag) { const c = quiet(m); return buildImage(c, m, dir, tag, true); }

// scenario/lab environment tweaks
export const ENVS = {
  std: w => { w.vps.sshd.passwordAuth = true; },
  keys: w => { installKey(w); w.vps.sshd.passwordAuth = false; },
  'ssh-refused': w => { installKey(w); w.vps.sshd.port = 2222; w.vps.sshd.passwordAuth = false; w.vps.services.ssh.port = 2222; },
  'wrong-key': w => { installKey(w, 'id_ed25519', false); installKey(w, 'deploy_key', true); w.vps.sshd.passwordAuth = false; },
  'key-perms': w => { installKey(w); w.vps.sshd.passwordAuth = false; w.local.get('/home/student/.ssh/id_ed25519').m = 0o644; },
  'port-in-use': w => { const V = w.vps; V.pkgs.add('nginx'); V.services.nginx = { desc: 'A high performance web server and a reverse proxy server', active: true, enabled: true, port: 80, pid: 900 }; w.start = 'vps'; },
  'build-fail': w => { const p = '/home/student/flask-demo/Dockerfile'; const n = w.local.get(p); n.s = n.s.replace('COPY requirements.txt .', 'COPY reqirements.txt .'); },
  'missing-dep': w => { w.local.get('/home/student/flask-demo/requirements.txt').s = 'flask==3.0.3\n'; },
  'restart-loop': w => { const L = w.local; const im = prebuild(L, '/home/student/flask-demo', 'flask-demo:1.0'); const c = quiet(L); const d = L.docker; const ct = { id: hex('web1', 12), name: 'web', image: im.ref, img: im, kind: 'app', facts: im.facts, cmd: 'gunicorn --bind 0.0.0.0:8000 app:app', status: 'created', ports: [{ ip: '0.0.0.0', host: 8000, cont: 8000, proto: 'tcp' }], mounts: [], env: {}, restart: 'always', t0: 0, logs: [], restarts: 0, net: 'bridge', writable: { hits: 0 }, version: im.version, hasHealth: true, health: 'none', cpu: 0.2, memPct: 1 }; d.containers.push(ct); ct.status = 'restarting'; ct.exit = 1; ct.restarts = 3; ct.crashLog = ['Traceback (most recent call last):', '  File "/app/app.py", line 7, in <module>', '    app.config["SECRET_KEY"] = os.environ["SECRET_KEY"]', "KeyError: 'SECRET_KEY'"]; ct.logs.push(...ct.crashLog, ...ct.crashLog); },
  'persist-perms': w => { const L = w.local; prebuild(L, '/home/student/flask-demo', 'flask-demo:1.0'); L.mkdirp('/home/student/flask-demo/data', 'root', 'root', 0o755); },
  dns: w => { w.dns['app.example.com'] = '203.0.113.99'; w.vps.pkgs.add('nginx'); addNginx(w.vps, 8000); const V = w.vps; V.docker.images.push(); },
  'bad-gateway': w => { const V = w.vps; addNginx(V, 8000); w.start = 'vps'; Object.entries(repoFiles(1)).forEach(([p, s]) => V.put('/home/deploy/flask-demo/' + p, s, 'deploy', 'deploy')); const c = quiet(V); const im = prebuild(V, '/home/deploy/flask-demo', 'flask-demo:1.0'); const ct = { id: hex('web2', 12), name: 'web', image: im.ref, img: im, kind: 'app', facts: im.facts, cmd: 'gunicorn --bind 0.0.0.0:8000 app:app', status: 'running', ports: [{ ip: '127.0.0.1', host: 8001, cont: 8000, proto: 'tcp' }], mounts: [], env: { SECRET_KEY: 'practice' }, restart: 'unless-stopped', t0: 0, logs: ['[INFO] Listening at: http://0.0.0.0:8000 (1)'], restarts: 0, net: 'bridge', writable: { hits: 0 }, version: im.version, hasHealth: true, health: 'healthy', cpu: 0.2, memPct: 1 }; V.docker.containers.push(ct); V.user = 'deploy'; },
  cert: w => { const V = w.vps; addNginx(V, 8000, 'expired'); V.ufw.active = true; V.ufw.rules = ['22/tcp', '443/tcp']; w.start = 'vps'; Object.entries(repoFiles(1)).forEach(([p, s]) => V.put('/home/deploy/flask-demo/' + p, s, 'deploy', 'deploy')); const im = prebuild(V, '/home/deploy/flask-demo', 'flask-demo:1.0'); V.docker.containers.push({ id: hex('web3', 12), name: 'web', image: im.ref, img: im, kind: 'app', facts: im.facts, cmd: 'gunicorn', status: 'running', ports: [{ ip: '127.0.0.1', host: 8000, cont: 8000, proto: 'tcp' }], mounts: [], env: { SECRET_KEY: 'practice' }, restart: 'unless-stopped', t0: 0, logs: [], restarts: 0, net: 'bridge', writable: { hits: 0 }, version: im.version, hasHealth: true, health: 'healthy', cpu: 0.2, memPct: 1 }); },
  disk: w => { const V = w.vps; V.disk.used = 24.6; V.bloat = { gb: 14 }; w.start = 'vps'; V.du['/var/lib/docker'] = '17G'; V.du['/home/deploy'] = '210M'; V.du['/var/log'] = '95M'; },
  cpu: w => { const V = w.vps; w.start = 'vps'; const im = { ref: 'python:3.12-slim', id: hex('python:3.12-slim', 12), kind: 'base', mb: 125, created: 0, facts: { user: 'root' }, layers: [] }; V.docker.images.push(im); const mk = (n, cpu, mem, cmd) => ({ id: hex(n, 12), name: n, image: im.ref, img: im, kind: 'base', facts: im.facts, cmd, status: 'running', ports: [], mounts: [], env: {}, restart: 'always', t0: 0, logs: [], restarts: 0, net: 'bridge', writable: { hits: 0 }, hasHealth: false, health: 'none', cpu, memPct: mem }); V.docker.containers.push(mk('web', 1.2, 4.3, 'gunicorn app:app'), mk('worker', 97.8, 38.2, 'python crunch.py'), mk('cache', 0.4, 2.0, 'redis-server')); V.mem.used = 1450; },
  lab: w => { installKey(w); w.vps.sshd.passwordAuth = false; const L = w.local; L.put('/home/student/.ssh/config', '', 'student', 'student', 0o600); L.get('/home/student/.ssh/config').s = ''; },
  deploy: w => { installKey(w); w.vps.sshd.passwordAuth = false; const L = w.local; L.put('/home/student/.ssh/config', 'Host vps\n    HostName 203.0.113.10\n    User deploy\n    IdentityFile ~/.ssh/id_ed25519\n', 'student', 'student', 0o600); L.put('/home/student/.ssh/known_hosts', `203.0.113.10 ssh-ed25519 ${w.vps.hostFp}\n`, 'student', 'student', 0o644); addNginx(w.vps, 8000, 'valid'); w.vps.pkgs.add('certbot'); },
  final: w => { w.upstream.version = 2; addNginx(w.vps, 8000, 'valid'); w.vps.ufw.active = false; w.vps.sshd.passwordAuth = true; },
  volumes: w => { prebuild(w.local, '/home/student/flask-demo', 'flask-demo:1.0'); },
  compose: w => { },
};
export function createSession(envId = 'std', start) {
  const w = makeWorld(); (ENVS[envId] || ENVS.std)(w);
  if (start) w.start = start;
  const s = new Session(w); s.envId = envId;
  if (w.start === 'vps') { s.stack = [w.local, w.vps]; w.vps.user = 'deploy'; w.vps.cwd = '/home/deploy'; }
  return s;
}
// helper commands that stand in for web dashboards (clearly labelled)
reg('dns-panel', c => {
  const a = c.argv; if (a[0] !== 'set' || !a[2] || !a[3]) { c.err('Simulation helper (NOT a real Linux command): dns-panel set A <name> <ip>'); return 1; }
  c.s.world.dns[a[2]] = a[3]; c.out(`Record saved: ${a[2]}  A  ${a[3]}  TTL 300`); c.note('dns-panel is NOT a real command. It stands in for the DNS page of your domain registrar or provider. Real changes can take minutes to hours to spread.'); return 0;
});
reg('nginx', c => {
  const m = c.m; if (!m.pkgs.has('nginx')) { c.err("Command 'nginx' not found, but can be installed with:\nsudo apt install nginx"); return 127; }
  if (c.argv[0] !== '-t') { c.err('Simulation supports only: sudo nginx -t'); return 1; } if (m.user !== 'root') { c.err('nginx: [alert] could not open error log file: open() "/var/log/nginx/error.log" failed (13: Permission denied)\nnginx: configuration file /etc/nginx/nginx.conf test failed'); return 1; }
  const f = m.get('/etc/nginx/sites-enabled/app'); if (f) { const o = (f.s.match(/\{/g) || []).length, cl = (f.s.match(/\}/g) || []).length; if (o !== cl) { c.err(`nginx: [emerg] unexpected end of file, expecting "}" in /etc/nginx/sites-enabled/app:${f.s.split('\n').length}\nnginx: configuration file /etc/nginx/nginx.conf test failed`); return 1; } const bad = f.s.split('\n').findIndex(l => /^\s*[a-z_]+\s+[^;{}]+$/.test(l) && !/[;{}]\s*$/.test(l)); if (bad >= 0) { c.err(`nginx: [emerg] directive "${f.s.split('\n')[bad].trim().split(' ')[0]}" is not terminated by ";" in /etc/nginx/sites-enabled/app:${bad + 1}\nnginx: configuration file /etc/nginx/nginx.conf test failed`); return 1; } }
  c.err('nginx: the configuration file /etc/nginx/nginx.conf syntax is ok\nnginx: configuration file /etc/nginx/nginx.conf test is successful'); return 0;
});
export { submit };
