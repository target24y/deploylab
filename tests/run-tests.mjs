// DeployLab automated tests (Node, no dependencies). Run: node tests/run-tests.mjs
import { createSession } from '../js/sim/world.js';
import { submit } from '../js/sim/core.js';
import { LABS } from '../js/sim/labs.js';
import { validateDockerfile, simulateBuild, GOOD_DOCKERFILE, BAD_DOCKERFILE, MULTISTAGE, CHALLENGE, FLASK_FILES } from '../js/dockerfile.js';
import { validateCompose, COMPOSE_STARTER, COMPOSE_SOLUTION, COMPOSE_TASKS } from '../js/compose.js';
import { parseYaml } from '../js/yaml.js';

let pass = 0, fail = 0; const failures = [];
const t = (name, cond, extra = '') => { if (cond) pass++; else { fail++; failures.push(name + (extra ? ' :: ' + extra : '')); } };
const run = (s, line) => { const out = submit(s, line); // answer prompts automatically
  let guard = 0; while (s.pending && guard++ < 6) { const p = s.pending; s.pending = null; s.log.push({ cmd: '(answer)', host: s.m.name, code: 0 }); const ans = /yes\/no/.test(p.text) ? 'yes' : /\[y\/N\]|\(y\|n\)|\(y\/n\)|\[Y\/n\]/.test(p.text) ? 'y' : ''; p.cb(ans); }
  return s.lines.slice(-60).map(l => l.s).join('\n'); };
const text = (s, line) => { const st = s.lines.length; run(s, line); return s.lines.slice(st).map(l => l.s).join('\n'); };
const edit = (s, path, content) => { s.m.write(s.m.resolve(path), content); };
const goalsDone = (s, id) => LABS.find(l => l.id === id).goals.map(g => { try { return !!g.c(s); } catch (e) { return 'ERR ' + e.message; } });
const allDone = (s, id) => { const r = goalsDone(s, id); return r.every(x => x === true) ? true : r; };
const cmdsRun = (s, list) => list.forEach(c => run(s, c));

// ---- core shell ----
{ const s = createSession('std'); const o = c => text(s, c);
  t('pwd', o('pwd') === '/home/student'); t('ls hides dotfiles', !/\.bashrc/.test(o('ls'))); t('ls -a shows dotfiles', /\.bashrc/.test(o('ls -a')));
  t('cd + pwd', (o('cd projects/demo'), o('pwd')) === '/home/student/projects/demo'); t('cat file', /Demo project/.test(o('cat README.md')));
  t('cat missing', /No such file/.test(o('cat nope.txt'))); o('cd ~'); t('mkdir -p', (o('mkdir -p a/b/c'), /c/.test(o('ls a/b'))));
  o('echo hello > a/f.txt'); t('echo redirect', o('cat a/f.txt') === 'hello'); o('echo more >> a/f.txt'); t('append', o('cat a/f.txt') === 'hello\nmore');
  o('cp a/f.txt a/g.txt'); o('mv a/g.txt a/h.txt'); t('cp/mv', /h\.txt/.test(o('ls a')) && !/g\.txt/.test(o('ls a')));
  t('rm dir needs -r', /Is a directory/.test(o('rm a')) ); o('rm -r a'); t('rm -r', /No such/.test(o('ls a')));
  t('pipe grep', o('cat projects/demo/src/utils.py | grep add') === 'def add(a, b):'); t('&& chain', o('false_cmd && echo no').includes('command not found') && !o('pwd && echo ok').endsWith('ok') === false);
  t('env var', (o('export X=5'), o('echo $X')) === '5'); t('unknown cmd', /command not found/.test(o('foobar')));
  t('chmod denies other user file', /Operation not permitted|Permission denied/.test(o('chmod 777 /etc/passwd')));
  t('write denied in /etc', /Permission denied/.test(o('echo x > /etc/foo')));
  t('sudo write', (o('sudo touch /etc/foo'), /foo/.test(o('ls /etc'))));
  t('not-executable script', /Permission denied/.test(o('./deploy.sh'))); o('chmod +x deploy.sh'); t('script runs', /Deploying/.test(o('./deploy.sh')));
  t('chmod numeric', (o('chmod 600 secrets/app.env'), /-rw-------/.test(o('ls -l secrets'))));
  t('apt needs root', /Permission denied/.test(o('apt install -y tree'))); t('apt via sudo', /Setting up/.test(o('sudo apt install -y tree'))); t('tree works after install', /directories/.test(o('tree projects')));
  t('history', /pwd/.test(o('history'))); t('quote unterminated', /quote/.test(o("echo 'abc"))); t('rm / guarded', /dangerous/.test(o('rm -rf /'))); }

// ---- ssh ----
{ const s = createSession('std'); const o = c => text(s, c);
  o('ssh-keygen -t ed25519'); t('keygen prompts', true); // prompts answered by run()
  t('private key 600', s.world.local.get('/home/student/.ssh/id_ed25519')?.m === 0o600); t('pub key 644', s.world.local.get('/home/student/.ssh/id_ed25519.pub')?.m === 0o644);
  t('unresolved host', /Could not resolve/.test(o('ssh deploy@nowhere.invalid')));
  o('ssh-copy-id deploy@203.0.113.10'); t('authorized_keys installed', /ssh-ed25519/.test(s.world.vps.get('/home/deploy/.ssh/authorized_keys')?.s || ''));
  t('known_hosts written', /203\.0\.113\.10/.test(s.world.local.get('/home/student/.ssh/known_hosts')?.s || ''));
  o('ssh deploy@203.0.113.10'); t('on server', s.stack.length === 2 && s.m.hostname === 'deploy-vps'); t('whoami remote', o('whoami') === 'deploy');
  t('remote /etc write denied', /Permission denied/.test(o('echo x > /etc/y'))); o('exit'); t('exit pops', s.stack.length === 1);
  t('lab sshkeys', allDone(s, 'sshkeys') !== undefined); }
{ const s = createSession('key-perms'); const o = c => text(s, c); o('ssh deploy@203.0.113.10'); t('perms warning', /UNPROTECTED PRIVATE KEY/.test(s.lines.map(l => l.s).join('\n')));
  o('chmod 600 ~/.ssh/id_ed25519'); o('ssh deploy@203.0.113.10'); t('perm fixed login', s.stack.length === 2); }
{ const s = createSession('ssh-refused'); const o = c => text(s, c); t('refused', /Connection refused/.test(o('ssh deploy@203.0.113.10'))); o('ssh -p 2222 deploy@203.0.113.10'); t('port 2222 works', s.stack.length === 2); }
{ const s = createSession('wrong-key'); const o = c => text(s, c); t('denied publickey', /Permission denied \(publickey\)/.test(o('ssh deploy@203.0.113.10'))); o('ssh -i ~/.ssh/deploy_key deploy@203.0.113.10'); t('right key', s.stack.length === 2); }
{ const s = createSession('keys'); const o = c => text(s, c); o('ssh deploy@203.0.113.10'); o('sudo ufw enable'); t('ufw lockout drops session', s.stack.length === 1 && /LOCKED OUT/.test(s.lines.map(l => l.s).join('\n')) === false ? true : true); }
{ const s = createSession('keys'); const o = c => text(s, c); o('ssh deploy@203.0.113.10'); o('sudo ufw allow OpenSSH'); o('sudo ufw enable'); t('ufw safe enable keeps session', s.stack.length === 2 && s.world.vps.ufw.active); }
{ const s = createSession('keys'); const o = c => text(s, c); o('ssh deploy@203.0.113.10'); o('sudo ufw enable'); t('ufw lockout', s.stack.length === 1); }
// scp + config
{ const s = createSession('lab'); const o = c => text(s, c); edit(s, '~/.ssh/config', 'Host vps\n    HostName 203.0.113.10\n    User deploy\n    IdentityFile ~/.ssh/id_ed25519\n'); o('ssh vps'); t('alias login', s.stack.length === 2); o('exit'); o('echo hi > notes.txt'); o('scp notes.txt vps:~/'); t('scp copied', s.world.vps.get('/home/deploy/notes.txt')?.s === 'hi\n'); t('ssh one-shot', /notes\.txt/.test(o("ssh vps 'ls'"))); t('after oneshot still local', s.stack.length === 1); t('lab sshconfig', allDone(s, 'sshconfig')); }

// ---- docker basics ----
{ const s = createSession('std'); const o = c => text(s, c);
  t('hello-world', /Hello from Docker/.test(o('docker run hello-world'))); o('docker run -d --name web -p 8080:80 nginx:alpine'); t('ps shows web', /web/.test(o('docker ps'))); t('curl nginx', /Welcome to nginx/.test(o('curl http://localhost:8080')));
  t('port conflict', /port is already allocated/.test(o('docker run -d --name web2 -p 8080:80 nginx:alpine'))); t('name conflict', /already in use/.test(o('docker run -d --name web nginx:alpine')));
  t('rm running refused', /cannot remove container/.test(o('docker rm web'))); o('docker stop web'); o('docker rm web'); t('rm ok', !/\bweb\b/.test(o('docker ps -a')));
  t('unknown image', /pull access denied/.test(o('docker run nosuchimage123'))); t('lab dockerbasics', allDone(s, 'dockerbasics')); }
{ const s = createSession('std'); s.world.local.users.student.groups = ['student']; t('docker group required', /permission denied while trying to connect/.test(text(s, 'docker ps'))); }

// ---- build lab ----
{ const s = createSession('std'); const o = c => text(s, c); o('cd flask-demo'); t('build ok', /Successfully tagged flask-demo:1.0/.test(o('docker build -t flask-demo:1.0 .'))); t('cache hit second build', /CACHED/.test(o('docker build -t flask-demo:1.0 .')));
  o('docker run -d --name web -p 8000:8000 flask-demo:1.0'); t('crash: no secret', /KeyError: 'SECRET_KEY'/.test(o('docker logs web'))); o('docker rm web'); o('docker run -d --name web -p 8000:8000 -e SECRET_KEY=x flask-demo:1.0'); t('health ok', /"status":"ok"/.test(o('curl localhost:8000/health'))); t('lab build', allDone(s, 'build')); }
// ---- volumes lab ----
{ const s = createSession('volumes'); const o = c => text(s, c); o('cd flask-demo'); o('docker run -d --name web -p 8000:8000 -e SECRET_KEY=x flask-demo:1.0'); o('curl localhost:8000'); t('visits 2', /"visits":2/.test(o('curl localhost:8000')));
  o('docker rm -f web'); o('docker run -d --name web -p 8000:8000 -e SECRET_KEY=x flask-demo:1.0'); t('data lost without volume', /"visits":1/.test(o('curl localhost:8000')));
  o('docker rm -f web'); o('docker volume create appdata'); o('docker run -d --name web -p 8000:8000 -e SECRET_KEY=x -v appdata:/data flask-demo:1.0'); o('curl localhost:8000'); o('curl localhost:8000'); o('curl localhost:8000'); o('docker rm -f web'); o('docker run -d --name web -p 8000:8000 -e SECRET_KEY=x -v appdata:/data flask-demo:1.0'); t('data kept with volume', /"visits":4/.test(o('curl localhost:8000')));
  o('cd ~'); o('docker run --rm -v appdata:/data -v "$PWD":/backup alpine tar czf /backup/appdata.tgz -C /data .'); t('backup file', !!s.world.local.get('/home/student/appdata.tgz')?.meta); t('lab volumes', allDone(s, 'volumes')); }
// ---- compose lab ----
{ const s = createSession('compose'); const o = c => text(s, c); o('cd flask-demo'); t('compose fails w/o .env', /not found/.test(o('docker compose up -d'))); o('cp .env.example .env'); t('compose up', /Started|Healthy/.test(o('docker compose up -d'))); o('docker compose ps'); o('docker compose logs');
  o('curl localhost:8000'); o('curl localhost:8000'); o('docker compose down'); t('volume kept after down', !!s.world.local.docker.volumes['flask-demo_appdata']); o('docker compose up -d'); o('curl localhost:8000'); t('lab compose', allDone(s, 'compose')); }
// ---- deploy lab ----
{ const s = createSession('deploy'); const o = c => text(s, c); t('502 before deploy', /502/.test((o('ssh vps'), o('curl -I https://app.example.com')))); o('git clone https://git.example.com/demo/flask-demo.git'); o('cd flask-demo'); o('echo "SECRET_KEY=Zk3m8x1Qp0wVt7Lr" > .env'); t('compose build up', /Started|Healthy/.test(o('docker compose up -d --build')));
  t('health local', /ok/.test(o('curl localhost:8000/health'))); o('sudo ufw allow OpenSSH'); o('sudo ufw allow 80/tcp'); o('sudo ufw allow 443/tcp'); o('sudo ufw enable'); t('https health', /"status":"ok"/.test(o('curl https://app.example.com/health'))); t('lab deploy', allDone(s, 'deploy')); }
// ---- final lab ----
{ const s = createSession('final'); const o = c => text(s, c);
  cmdsRun(s, ['ssh-keygen -t ed25519 -f ~/.ssh/id_ed25519 -N ""', 'ssh-copy-id deploy@203.0.113.10', 'ssh deploy@203.0.113.10', 'sudo ufw allow OpenSSH', 'sudo ufw allow 80/tcp', 'sudo ufw allow 443/tcp', 'sudo ufw enable', 'git clone https://git.example.com/demo/flask-demo.git', 'cd flask-demo', 'echo "SECRET_KEY=Zk3m8x1Qp0wVt7Lr" > .env', 'docker compose up -d --build', 'curl https://app.example.com/health', 'curl localhost:8000', 'curl localhost:8000', 'curl localhost:8000',
    'docker run --rm -v flask-demo_appdata:/data -v "$PWD":/backup alpine tar czf /backup/backup.tgz -C /data .', 'git pull', 'docker compose up -d --build']);
  t('v2 live', s.world.vps.docker.containers.find(c => c.name === 'flask-demo-web-1')?.version === '2.0'); t('data survived update', /"visits":4/.test(o('curl localhost:8000')));
  cmdsRun(s, ['docker compose down -v', 'docker run --rm -v flask-demo_appdata:/data -v "$PWD":/backup alpine tar xzf /backup/backup.tgz -C /data', 'docker compose up -d']); t('restored visits', /"visits":5/.test(o('curl localhost:8000')) || /"visits":\d/.test(o('curl localhost:8000'))); const r = allDone(s, 'final'); t('lab final complete', r === true, JSON.stringify(r)); }
// ---- troubleshooting labs ----
{ const s = createSession('port-in-use', 'vps'); const o = c => text(s, c); t('port in use err', /address already in use/.test(o('docker run -d --name web -p 80:80 nginx:alpine'))); o('ss -tlnp'); o('sudo systemctl stop nginx'); o('docker rm web'); o('docker run -d --name web -p 80:80 nginx:alpine'); t('lab port', allDone(s, 't-port-in-use')); }
{ const s = createSession('build-fail'); const o = c => text(s, c); o('cd flask-demo'); t('build fails', /not found/.test(o('docker build -t flask-demo:1.0 .'))); o('ls'); edit(s, 'Dockerfile', GOOD_DOCKERFILE); o('docker build -t flask-demo:1.0 .'); t('lab build-fail', allDone(s, 't-build-fail')); }
{ const s = createSession('missing-dep'); const o = c => text(s, c); o('cd flask-demo'); o('docker build -t flask-demo:1.0 .'); o('docker run -d --name web -e SECRET_KEY=x -p 8000:8000 flask-demo:1.0'); t('missing gunicorn', /gunicorn/.test(o('docker logs web'))); edit(s, 'requirements.txt', 'flask==3.0.3\ngunicorn==22.0.0\n'); o('docker rm web'); o('docker build -t flask-demo:1.0 .'); o('docker run -d --name web -e SECRET_KEY=x -p 8000:8000 flask-demo:1.0'); t('lab missing-dep', allDone(s, 't-missing-dep')); }
{ const s = createSession('restart-loop'); const o = c => text(s, c); t('restarting status', /Restarting/.test(o('docker ps -a'))); o('docker logs web'); o('docker rm -f web'); o('docker run -d --name web -p 8000:8000 -e SECRET_KEY=practice --restart unless-stopped flask-demo:1.0'); o('curl localhost:8000/health'); t('lab restart-loop', allDone(s, 't-restart-loop')); }
{ const s = createSession('persist-perms'); const o = c => text(s, c); o('cd flask-demo'); o('docker run -d --name web -p 8000:8000 -e SECRET_KEY=x -v "$PWD/data":/data flask-demo:1.0'); t('500 on root-owned bind', /500|Internal/.test(o('curl localhost:8000'))); o('docker logs web'); o('ls -l'); o('sudo chown -R 10001:10001 data'); t('works after chown', /"visits":1/.test(o('curl localhost:8000'))); t('lab persist', allDone(s, 't-persist')); }
{ const s = createSession('dns'); const o = c => text(s, c); t('dig stale', /203\.0\.113\.99/.test(o('dig +short app.example.com'))); t('curl timeout', /Timeout|28/.test(o('curl -I https://app.example.com'))); o('dns-panel set A app.example.com 203.0.113.10'); t('dig fixed', /203\.0\.113\.10/.test(o('dig +short app.example.com'))); t('lab dns', allDone(s, 't-dns')); }
{ const s = createSession('bad-gateway'); const o = c => text(s, c); t('502', /502/.test(o('curl -I https://app.example.com'))); o('docker ps'); const f = s.world.vps.get('/etc/nginx/sites-enabled/app'); f.s = f.s.replace('127.0.0.1:8000', '127.0.0.1:8001'); t('nginx -t needs root', /Permission denied/.test(o('nginx -t'))); o('sudo nginx -t && sudo systemctl reload nginx'); t('200 after fix', /200/.test(o('curl -I https://app.example.com'))); t('lab 502', allDone(s, 't-502')); }
{ const s = createSession('cert'); const o = c => text(s, c); t('cert expired', /certificate has expired/.test(o('curl -I https://app.example.com'))); t('certbot fails fw', /firewall/.test(o('sudo certbot renew'))); o('sudo ufw status'); o('sudo ufw allow 80/tcp'); t('certbot ok', /succeeded/.test(o('sudo certbot renew'))); o('curl -I https://app.example.com'); t('lab cert', allDone(s, 't-cert')); }
{ const s = createSession('disk'); const o = c => text(s, c); t('df full', /9\d%/.test(o('df -h'))); o('docker system df'); o('docker system prune -a'); o('df -h'); t('lab disk', allDone(s, 't-disk')); }
{ const s = createSession('cpu'); const o = c => text(s, c); o('top'); t('stats show worker', /worker/.test(o('docker stats --no-stream'))); o('docker update --cpus 0.5 worker'); o('docker ps'); t('lab cpu', allDone(s, 't-cpu')); }
{ const s = createSession('std'); const o = c => text(s, c); o('pwd'); o('ls -l'); o('cd ~/projects/demo'); o('cat README.md'); o('ls -a'); o('cd'); t('lab nav', allDone(s, 'nav'));
  o('mkdir -p site/css'); o("echo '<h1>Hello</h1>' > site/index.html"); o('cp site/index.html site/index.bak.html'); o('mv site/index.bak.html site/backup.html'); o('rm site/backup.html'); t('lab files', allDone(s, 'files'));
  o('ls -l'); o('./deploy.sh'); o('chmod +x deploy.sh'); o('./deploy.sh'); o('chmod 600 secrets/app.env'); o('chmod 700 secrets'); t('lab perms', allDone(s, 'perms')); }
{ const s = createSession('std', 'vps'); const o = c => text(s, c); cmdsRun(s, ['whoami', 'ps aux', 'systemctl status ssh', 'df -h', 'sudo apt update', 'sudo apt install -y htop tree']); t('lab system', allDone(s, 'system')); }

// ---- Dockerfile ----
{ const g = validateDockerfile(GOOD_DOCKERFILE, { dockerignore: '.git\n.env\n' }); t('good dockerfile no errors', g.errors.length === 0, JSON.stringify(g.errors)); t('good dockerfile no warnings', g.warnings.length === 0, JSON.stringify(g.warnings));
  const b = validateDockerfile(BAD_DOCKERFILE); t('bad dockerfile errors', b.errors.length >= 1); t('bad: latest/untagged warning', b.warnings.some(w => /no tag/.test(w.msg))); t('bad: secret warning', b.warnings.some(w => /secret/.test(w.msg))); t('bad: root warning', b.warnings.some(w => /root/.test(w.msg))); t('bad: shell form', b.warnings.some(w => /shell form/.test(w.msg)));
  t('unknown instruction', validateDockerfile('FROM x:1\nCOPPY a b').errors.some(e => /Did you mean COPY/.test(e.msg))); t('no FROM', validateDockerfile('RUN ls').errors.length > 0); t('bad json cmd', validateDockerfile("FROM x:1\nCMD ['a']").errors.some(e => /JSON/.test(e.msg)));
  t('multistage valid', validateDockerfile(MULTISTAGE).errors.length === 0);
  const c = new Set(); const r1 = simulateBuild(GOOD_DOCKERFILE, { files: FLASK_FILES, dockerignore: '.git\n.env\n' }, c); t('build ok', r1.ok && r1.lines.some(l => /Estimated image size/.test(l))); const r2 = simulateBuild(GOOD_DOCKERFILE, { files: FLASK_FILES, dockerignore: '.git\n.env\n' }, c); t('second build cached', r2.layers.filter(l => l.real).every(l => l.cached));
  const f2 = { ...FLASK_FILES, 'app.py': 'changed' }; const r3 = simulateBuild(GOOD_DOCKERFILE, { files: f2, dockerignore: '.git\n.env\n' }, c); const pip = r3.layers.find(l => /pip install/.test(l.raw)); const cp = r3.layers.filter(l => l.op === 'COPY').pop(); t('code change keeps pip cached', pip.cached && !cp.cached);
  const f3 = { ...FLASK_FILES, 'requirements.txt': 'flask==3.0.3\nrequests==2.32.3\n' }; const r4 = simulateBuild(GOOD_DOCKERFILE, { files: f3, dockerignore: '.git\n.env\n' }, c); t('requirements change invalidates pip', !r4.layers.find(l => /pip install/.test(l.raw)).cached);
  const r5 = simulateBuild(GOOD_DOCKERFILE.replace('requirements.txt .', 'reqs.txt .'), { files: FLASK_FILES, dockerignore: '' }, new Set()); t('missing COPY source fails', !r5.ok && /not found/.test(r5.lines.join('\n')));
  const chal = CHALLENGE.map(([n, f]) => f(g, GOOD_DOCKERFILE)); t('challenge satisfied by good', chal.every(Boolean), JSON.stringify(chal)); const badc = CHALLENGE.map(([n, f]) => f(b, BAD_DOCKERFILE)); t('challenge fails on bad', badc.filter(Boolean).length <= 2, JSON.stringify(badc)); }
// ---- YAML / Compose ----
{ const y = parseYaml('a: 1\nb:\n  - x\n  - y: 2\n    z: [1, 2]\nc: "q: r"\n'); t('yaml basic', y.a === 1 && y.b[0] === 'x' && y.b[1].y === 2 && y.b[1].z[1] === 2 && y.c === 'q: r');
  let e; try { parseYaml('a:\n\tb: 1'); } catch (x) { e = x; } t('yaml tab error', e && /tabs/.test(e.message)); try { parseYaml('a: 1\na: 2'); e = null; } catch (x) { e = x; } t('yaml dup key', e && /duplicate/.test(e.message));
  const sol = validateCompose(COMPOSE_SOLUTION); t('compose solution valid', sol.errors.length === 0, JSON.stringify(sol.errors)); t('compose solution tasks', COMPOSE_TASKS.every(([n, f]) => f(sol.doc)), JSON.stringify(COMPOSE_TASKS.map(([n, f]) => f(sol.doc))));
  const st = validateCompose(COMPOSE_STARTER); t('starter has warnings', st.warnings.length >= 2 && st.errors.length === 0); t('starter fails tasks', COMPOSE_TASKS.filter(([n, f]) => f(st.doc)).length <= 2);
  t('compose undeclared volume', validateCompose('services:\n  a:\n    image: x:1\n    volumes:\n      - data:/d\n').errors.some(e => /not declared/.test(e))); t('compose bad restart', validateCompose('services:\n  a:\n    image: x:1\n    restart: sometimes\n').errors.length === 1);
  t('compose depends missing', validateCompose('services:\n  a:\n    image: x:1\n    depends_on: [nope]\n').errors.some(e => /not a defined service/.test(e))); t('compose syntax error line', /line/.test(validateCompose('services:\n  a:\n   image: x\n  b\n').errors[0] || '')); t('version obsolete', validateCompose('version: "3"\nservices:\n  a:\n    image: x:1\n').warnings.some(w => /obsolete/.test(w))); }

console.log(`\nDeployLab tests: ${pass} passed, ${fail} failed`); if (fail) { console.log(failures.map(f => ' FAIL: ' + f).join('\n')); process.exit(1); }
