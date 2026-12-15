// Interactive step-by-step diagrams (SVG). Each diagram has one or more scenarios; each scenario is a list of steps.
const N = (id, label, sub, x, y, kind = '') => ({ id, label, sub, x, y, kind });
const S = (t, on = [], arrows = [], extra = {}) => ({ t, on, arrows, ...extra });
export const DIAGRAMS = [
  { id: 'ssh', title: 'SSH client ↔ server', lesson: '2.2', intro: 'What happens between typing "ssh deploy@203.0.113.10" and getting a prompt.',
    nodes: [N('c', 'Your laptop', 'ssh client', 60, 120, 'client'), N('s', 'VPS', 'sshd on port 22', 550, 120, 'server'), N('k', 'known_hosts', 'host keys you trust', 60, 250, 'store'), N('a', 'authorized_keys', 'accepted public keys', 550, 250, 'store')],
    scenarios: [{ name: 'First connection', steps: [
      S('1. TCP connection: the client opens a connection to port 22 on the server.', ['c', 's'], [['c', 's', 'TCP :22']]),
      S('2. The server sends its HOST KEY. This proves which server you reached.', ['s', 'c'], [['s', 'c', 'host key']]),
      S('3. The client looks in known_hosts. Not found, so YOU must compare the fingerprint with one from the provider and answer yes. Then it is saved.', ['c', 'k'], [['c', 'k', 'save fingerprint']]),
      S('4. Both sides agree on session keys. From now on everything is encrypted.', ['c', 's'], [['c', 's', 'encrypted channel'], ['s', 'c', '']]),
      S('5. Authentication: the server looks up your public key in authorized_keys and asks you to prove you hold the private key.', ['s', 'a'], [['s', 'a', 'is key listed?']]),
      S('6. A shell opens. Commands you type travel encrypted. "exit" closes the connection.', ['c', 's'], [['c', 's', 'commands'], ['s', 'c', 'output']]),
    ] }, { name: 'Host key changed', steps: [
      S('1. You connect to the same address as before.', ['c', 's'], [['c', 's', 'TCP :22']]),
      S('2. The server presents a key that does NOT match known_hosts.', ['s', 'k'], [['s', 'k', 'different key!']], { bad: ['s', 'k'] }),
      S('3. ssh stops: "REMOTE HOST IDENTIFICATION HAS CHANGED". Cause: rebuilt server or a man-in-the-middle. Investigate; do not simply delete the line.', ['c'], [], { bad: ['c'] }),
    ] }] },
  { id: 'keys', title: 'Public and private key authentication', lesson: '2.1', intro: 'Why the private key never leaves your computer, and why it must never be shared.',
    nodes: [N('p', 'Private key', 'id_ed25519 (secret, mode 600)', 60, 120, 'secret'), N('u', 'Public key', 'id_ed25519.pub (shareable)', 60, 250, 'client'), N('s', 'Server', 'sshd', 550, 120, 'server'), N('a', 'authorized_keys', 'holds your public key', 550, 250, 'store')],
    scenarios: [{ name: 'Normal login', steps: [
      S('1. ssh-keygen creates a PAIR on your laptop. They are mathematically linked.', ['p', 'u']),
      S('2. You copy ONLY the public key to the server (ssh-copy-id).', ['u', 'a'], [['u', 'a', 'copy .pub']]),
      S('3. Later you connect and say "I want to log in with this public key".', ['s', 'a'], [['p', 's', 'which key?']]),
      S('4. The server finds it in authorized_keys and asks you to prove ownership.', ['s', 'a'], [['s', 'p', 'challenge']]),
      S('5. Your client signs the challenge with the PRIVATE key. The key itself is never sent.', ['p'], [['p', 's', 'signature']]),
      S('6. The server verifies the signature with the public key. Match: access granted.', ['s', 'a'], [], { ok: ['s'] }),
    ] }, { name: 'Leaked private key', steps: [
      S('1. The private key is committed to a public repository or sent in a chat.', ['p'], [], { bad: ['p'] }),
      S('2. Anyone who copies it can sign challenges exactly like you. The server cannot tell the difference.', ['s'], [['p', 's', 'attacker signs']], { bad: ['s'] }),
      S('3. Response: remove that public key from every authorized_keys, create a new pair, review server logs. Deleting the commit is not enough.', ['a', 'u'], [], { ok: ['a'] }),
    ] }] },
  { id: 'layers', title: 'Image layers and the build cache', lesson: '4.3', intro: 'Docker rebuilds from the first changed layer downwards. Choose a scenario and step through.',
    nodes: [N('l1', 'FROM python:3.12-slim', 'base layers', 230, 20, 'layer'), N('l2', 'WORKDIR /app', 'metadata', 230, 80, 'layer'), N('l3', 'COPY requirements.txt .', 'layer', 230, 140, 'layer'), N('l4', 'RUN pip install ...', 'layer (slow)', 230, 200, 'layer'), N('l5', 'COPY . .', 'layer (your code)', 230, 260, 'layer'), N('l6', 'CMD gunicorn ...', 'metadata', 230, 320, 'layer')],
    h: 390,
    scenarios: [{ name: 'First build', steps: [S('Everything is new: all layers are built (pip install is the slow one).', [], [], { bad: ['l1', 'l2', 'l3', 'l4', 'l5', 'l6'] })] },
      { name: 'Edit app.py', steps: [S('Nothing before COPY . . changed, so those layers come from the cache.', [], [], { ok: ['l1', 'l2', 'l3', 'l4'] }), S('Only COPY . . and what follows is rebuilt. The slow pip install is skipped: a rebuild takes seconds.', [], [], { ok: ['l1', 'l2', 'l3', 'l4'], bad: ['l5', 'l6'] })] },
      { name: 'Edit requirements.txt', steps: [S('requirements.txt changed, so COPY requirements.txt is a new layer...', [], [], { ok: ['l1', 'l2'], bad: ['l3'] }), S('...and everything after it must rebuild, including the slow pip install.', [], [], { ok: ['l1', 'l2'], bad: ['l3', 'l4', 'l5', 'l6'] })] },
      { name: 'Bad order: COPY . . first', steps: [S('If COPY . . comes BEFORE pip install, any code edit changes that layer...', [], [], { ok: ['l1', 'l2'], bad: ['l5'] }), S('...and pip install reruns on every tiny edit. That is why dependencies are copied first.', [], [], { ok: ['l1', 'l2'], bad: ['l3', 'l4', 'l5', 'l6'] })] }] },
  { id: 'container', title: 'Container creation and lifecycle', lesson: '4.1', intro: 'From docker run to a running process, and what removal destroys.',
    nodes: [N('r', 'Registry', 'Docker Hub', 60, 40, 'store'), N('i', 'Image', 'read-only layers', 60, 200, 'layer'), N('e', 'Docker Engine', 'dockerd', 300, 120, 'server'), N('c', 'Container', 'image + writable layer', 550, 200, 'client'), N('p', 'Process', 'PID 1 of the container', 550, 40, 'server')],
    scenarios: [{ name: 'docker run', steps: [
      S('1. docker run -d --name web nginx:alpine: the CLI asks the Engine.', ['e'], []),
      S('2. If the image is not local, the Engine pulls its layers from the registry.', ['r', 'i'], [['r', 'i', 'pull layers']]),
      S('3. The Engine creates a container: image layers + a thin WRITABLE layer, network and settings.', ['e', 'c', 'i'], [['i', 'c', 'create'], ['e', 'c', '']]),
      S('4. It starts the main process (CMD/ENTRYPOINT) inside isolated namespaces.', ['c', 'p'], [['c', 'p', 'start']]),
      S('5. docker stop sends SIGTERM, then SIGKILL after 10s. The container is "exited" but still exists.', ['c'], [], { bad: ['p'] }),
      S('6. docker rm deletes the container AND its writable layer. The image stays; volumes stay.', ['i'], [], { bad: ['c'], ok: ['i'] }),
    ] }] },
  { id: 'network', title: 'Docker networking', lesson: '8.1', intro: 'How a request reaches your app, and why the database is not reachable from outside.',
    nodes: [N('b', 'Browser', 'internet', 40, 130, 'client'), N('h', 'Host (VPS)', 'published :8000', 260, 130, 'server'), N('w', 'web container', 'listens 0.0.0.0:8000', 500, 40, 'client'), N('d', 'db container', 'postgres :5432 (unpublished)', 500, 220, 'store')],
    scenarios: [{ name: 'Request path', steps: [
      S('1. The browser requests http://server:8000. Port 8000 on the host is published (-p 8000:8000).', ['b', 'h'], [['b', 'h', ':8000']]),
      S('2. Docker forwards (NAT) the connection into the web container.', ['h', 'w'], [['h', 'w', 'NAT → 8000']]),
      S('3. web talks to the database by SERVICE NAME (db:5432) on the private network. No published port needed.', ['w', 'd'], [['w', 'd', 'db:5432']]),
      S('4. From outside, port 5432 is closed: the db was never published. Only web is exposed.', ['b', 'd'], [['b', 'd', 'blocked']], { bad: ['d'] }),
    ] }, { name: 'Loopback binding', steps: [
      S('Publish as 127.0.0.1:8000:8000 and only the host itself (for example a reverse proxy) can connect.', ['h', 'w'], [['h', 'w', 'local only']], { ok: ['h'] }),
      S('A remote browser cannot reach it directly. The proxy on ports 80/443 is the only public door.', ['b', 'h'], [['b', 'h', 'blocked']], { bad: ['h'] }),
    ] }] },
  { id: 'ports', title: 'Port forwarding (-p)', lesson: '3.2', intro: 'Try different mappings and see what happens. Format: [ip:]HOST_PORT:CONTAINER_PORT.', custom: 'ports',
    nodes: [N('b', 'Client', 'curl / browser', 40, 120, 'client'), N('h', 'Host', '', 270, 120, 'server'), N('c', 'Container', '', 520, 120, 'client')],
    scenarios: [{ name: 'Mapping', steps: [S('Edit the fields below.', ['b', 'h', 'c'], [['b', 'h', ''], ['h', 'c', '']])] }] },
  { id: 'volumes', title: 'Persistent volumes', lesson: '7.1', intro: 'The same update with and without a volume.',
    nodes: [N('c1', 'Container v1', 'writable layer', 60, 60, 'client'), N('c2', 'Container v2', 'recreated after update', 60, 230, 'client'), N('v', 'Named volume', 'appdata (/var/lib/docker/volumes)', 520, 140, 'store')],
    scenarios: [{ name: 'Without volume', steps: [
      S('1. The app writes app.db into the container layer.', ['c1'], [], {}),
      S('2. You update: the container is removed and a new one is created from the new image.', ['c1', 'c2'], [], { bad: ['c1'] }),
      S('3. The new container starts with an EMPTY layer. The data is gone.', ['c2'], [], { bad: ['c2'] }),
    ] }, { name: 'With volume', steps: [
      S('1. The volume is mounted at /data. The app writes app.db THERE.', ['c1', 'v'], [['c1', 'v', '/data']]),
      S('2. The container is removed. The volume is a separate object and is untouched.', ['v'], [], { bad: ['c1'], ok: ['v'] }),
      S('3. The new container mounts the same volume and finds all the data.', ['c2', 'v'], [['c2', 'v', '/data']], { ok: ['c2', 'v'] }),
      S('Warning: "docker compose down -v" deletes the volume. Back up first.', ['v'], [], { bad: ['v'] }),
    ] }] },
  { id: 'proxy', title: 'Reverse proxy routing', lesson: '8.3', intro: 'One public door, many private apps, selected by hostname.',
    nodes: [N('b', 'Browser', 'asks app.example.com', 30, 130, 'client'), N('p', 'Reverse proxy', 'Nginx/Caddy :80 :443', 270, 130, 'server'), N('a', 'App 1', '127.0.0.1:8000', 530, 40, 'client'), N('z', 'App 2', '127.0.0.1:8001', 530, 220, 'client')],
    scenarios: [{ name: 'app.example.com', steps: [
      S('1. The browser sends HTTPS to the server IP, with the host name app.example.com.', ['b', 'p'], [['b', 'p', 'HTTPS :443']]),
      S('2. The proxy ends TLS and looks at the Host name to choose a backend.', ['p'], []),
      S('3. It forwards plain HTTP to 127.0.0.1:8000 (proxy_pass / reverse_proxy).', ['p', 'a'], [['p', 'a', 'HTTP :8000']]),
      S('4. The answer returns the same way. The browser never sees port 8000.', ['a', 'p', 'b'], [['a', 'p', 'response'], ['p', 'b', 'response']]),
    ] }, { name: '502 Bad Gateway', steps: [
      S('The proxy tries to reach the upstream...', ['b', 'p'], [['b', 'p', 'HTTPS']]),
      S('...but the app is down or proxy_pass uses the wrong port. The proxy answers 502.', ['p', 'a'], [['p', 'a', 'no answer']], { bad: ['a'] }),
      S('Fix: check docker ps (port), docker logs (crash), and the proxy upstream setting; nginx -t then reload.', ['a'], [], { ok: ['p'] }),
    ] }] },
  { id: 'dns', title: 'DNS resolution', lesson: '8.2', intro: 'How a name becomes an address, and what caching changes.',
    nodes: [N('b', 'Browser', 'wants app.example.com', 30, 130, 'client'), N('r', 'Resolver', 'ISP / 1.1.1.1 (cache)', 250, 130, 'server'), N('root', 'Root servers', '', 500, 20, 'store'), N('t', 'TLD (.com)', '', 500, 130, 'store'), N('au', 'Authoritative', 'your DNS host: A record', 500, 240, 'store')],
    scenarios: [{ name: 'Cold lookup', steps: [
      S('1. The browser asks the resolver for app.example.com.', ['b', 'r'], [['b', 'r', 'A?']]),
      S('2. The resolver asks a root server who handles ".com".', ['r', 'root'], [['r', 'root', '.com?']]),
      S('3. Then the .com servers: who is authoritative for example.com?', ['r', 't'], [['r', 't', 'example.com?']]),
      S('4. Finally the authoritative server answers: A 203.0.113.10 (with a TTL).', ['r', 'au'], [['r', 'au', 'A?'], ['au', 'r', '203.0.113.10']]),
      S('5. The resolver caches the answer for TTL seconds and replies to the browser.', ['r', 'b'], [['r', 'b', '203.0.113.10']], { ok: ['b'] }),
    ] }, { name: 'Cached / stale', steps: [
      S('A second lookup is answered straight from the resolver cache: fast.', ['b', 'r'], [['b', 'r', 'A?'], ['r', 'b', 'cached']], { ok: ['r'] }),
      S('If you change the A record, resolvers keep the OLD answer until its TTL expires. That is why DNS changes seem slow.', ['r', 'au'], [], { bad: ['r'] }),
    ] }] },
  { id: 'https', title: 'HTTPS / TLS handshake', lesson: '8.4', intro: 'How the browser decides to trust a server, and what an expired certificate breaks.',
    nodes: [N('b', 'Browser', 'client', 60, 120, 'client'), N('s', 'Server / proxy', 'owns app.example.com', 540, 120, 'server'), N('ca', 'Trusted CAs', "e.g. Let's Encrypt", 300, 250, 'store')],
    scenarios: [{ name: 'Valid certificate', steps: [
      S('1. TCP connect to port 443, then the client says hello and which TLS versions it supports.', ['b', 's'], [['b', 's', 'ClientHello']]),
      S('2. The server sends its CERTIFICATE (domain name, public key, expiry, CA signature).', ['s', 'b'], [['s', 'b', 'certificate']]),
      S('3. The browser checks: signed by a trusted CA? name matches? not expired?', ['b', 'ca'], [['b', 'ca', 'verify chain']], { ok: ['ca'] }),
      S('4. Both sides derive shared session keys (TLS 1.3 key exchange).', ['b', 's'], [['b', 's', 'key exchange'], ['s', 'b', '']]),
      S('5. HTTP now flows encrypted. Padlock shown.', ['b', 's'], [['b', 's', 'GET /'], ['s', 'b', '200 OK']], { ok: ['b', 's'] }),
    ] }, { name: 'Expired certificate', steps: [
      S('The server presents a certificate whose validity date has passed.', ['s', 'b'], [['s', 'b', 'certificate (expired)']], { bad: ['s'] }),
      S('The browser/curl refuses: "certificate has expired". Users see a warning.', ['b'], [], { bad: ['b'] }),
      S("Cause: renewal failed (port 80 closed, DNS wrong, timer not running). Fix the cause, then renew.", ['ca'], [], { ok: ['ca'] }),
    ] }] },
  { id: 'deploy', title: 'Deployment workflow', lesson: '9.3', intro: 'From your laptop to a public HTTPS URL.',
    nodes: [N('l', 'Laptop', 'code + tests', 20, 130, 'client'), N('g', 'Git host', 'repository', 190, 40, 'store'), N('v', 'VPS', 'ssh + docker compose', 400, 130, 'server'), N('x', 'Proxy', '80/443 + TLS', 590, 40, 'server'), N('u', 'Users', 'https://app.example.com', 590, 230, 'client')],
    scenarios: [{ name: 'First deploy', steps: [
      S('1. Develop and test locally (docker compose up, curl /health).', ['l']),
      S('2. git push to the repository. Secrets are NOT in it.', ['l', 'g'], [['l', 'g', 'git push']]),
      S('3. ssh to the VPS as the deploy user (key login).', ['l', 'v'], [['l', 'v', 'ssh']]),
      S('4. git clone / pull the code; create .env on the server.', ['g', 'v'], [['g', 'v', 'git clone']]),
      S('5. docker compose up -d --build starts the containers on 127.0.0.1:8000.', ['v']),
      S('6. DNS A record points the domain to the VPS; the proxy gets a certificate.', ['x', 'v'], [['x', 'v', 'proxy_pass :8000']]),
      S('7. Users reach the app over HTTPS. You verify /health from outside.', ['u', 'x'], [['u', 'x', 'HTTPS'], ['x', 'u', '200 OK']], { ok: ['u'] }),
    ] }, { name: 'Update', steps: [
      S('1. Back up the data. 2. git push from the laptop.', ['l', 'g'], [['l', 'g', 'push']]),
      S('3. On the VPS: git pull && docker compose up -d --build. Volumes keep the data.', ['g', 'v'], [['g', 'v', 'pull']], { ok: ['v'] }),
      S('4. Verify /health and logs; roll back (previous commit/tag) if needed.', ['u', 'x'], [['u', 'x', 'check']], { ok: ['u'] }),
    ] }] },
];
export const diagramById = id => DIAGRAMS.find(d => d.id === id);
const NS = 'http://www.w3.org/2000/svg';
const W = 150, Hh = 56;
function pt(a, b) { // edge point on a rect toward b
  const ax = a.x + W / 2, ay = a.y + Hh / 2, bx = b.x + W / 2, by = b.y + Hh / 2, dx = bx - ax, dy = by - ay; const sx = dx === 0 ? Infinity : (W / 2) / Math.abs(dx), sy = dy === 0 ? Infinity : (Hh / 2) / Math.abs(dy); const t = Math.min(sx, sy); return [ax + dx * t, ay + dy * t]; }
export function renderDiagram(root, d, opts = {}) {
  root.innerHTML = ''; let sc = 0, step = 0; const H = d.h || 330;
  const bar = document.createElement('div'); bar.className = 'dg-scen'; root.appendChild(bar);
  const svg = document.createElementNS(NS, 'svg'); svg.setAttribute('viewBox', `0 0 760 ${H}`); svg.setAttribute('class', 'dg-svg'); svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', d.title); root.appendChild(svg);
  const cap = document.createElement('p'); cap.className = 'dg-cap'; cap.setAttribute('aria-live', 'polite'); root.appendChild(cap);
  const ctl = document.createElement('div'); ctl.className = 'dg-ctl'; root.appendChild(ctl);
  const prev = btn('◀ Back', () => go(step - 1)), next = btn('Next ▶', () => go(step + 1)), reset = btn('↺ Restart', () => go(0)); const dots = document.createElement('span'); dots.className = 'dg-dots'; ctl.append(prev, dots, next, reset);
  function btn(t, f) { const b = document.createElement('button'); b.type = 'button'; b.className = 'btn sm'; b.textContent = t; b.onclick = f; return b; }
  const byId = Object.fromEntries(d.nodes.map(n => [n.id, n]));
  function draw() {
    const steps = d.scenarios[sc].steps, s = steps[step]; svg.innerHTML = '';
    const defs = document.createElementNS(NS, 'defs'); defs.innerHTML = '<marker id="ah" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="currentColor"/></marker>'; svg.appendChild(defs);
    (s.arrows || []).forEach(([f, t, lab]) => { const a = byId[f], b = byId[t]; if (!a || !b) return; const [x1, y1] = pt(a, b), [x2, y2] = pt(b, a); const g = document.createElementNS(NS, 'g'); g.setAttribute('class', 'dg-arrow' + ((s.bad || []).includes(t) ? ' bad' : '')); g.innerHTML = `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" marker-end="url(#ah)"/>` + (lab ? `<text x="${(x1 + x2) / 2}" y="${(y1 + y2) / 2 - 7}" text-anchor="middle">${lab}</text>` : ''); svg.appendChild(g); });
    d.nodes.forEach(n => { const g = document.createElementNS(NS, 'g'); let cl = 'dg-node ' + n.kind; if ((s.on || []).includes(n.id)) cl += ' on'; if ((s.ok || []).includes(n.id)) cl += ' ok'; if ((s.bad || []).includes(n.id)) cl += ' bad'; g.setAttribute('class', cl); const sub = d.custom === 'ports' && opts.sub && opts.sub[n.id] ? opts.sub[n.id] : n.sub; g.innerHTML = `<rect x="${n.x}" y="${n.y}" width="${W}" height="${Hh}" rx="8"/><text x="${n.x + W / 2}" y="${n.y + 23}" text-anchor="middle" class="t1">${n.label}</text><text x="${n.x + W / 2}" y="${n.y + 42}" text-anchor="middle" class="t2">${sub.length > 26 ? sub.slice(0, 25) + '…' : sub}</text>`; svg.appendChild(g); });
    cap.textContent = s.t; prev.disabled = step === 0; next.disabled = step === steps.length - 1;
    dots.innerHTML = ''; steps.forEach((_, i) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'dot' + (i === step ? ' cur' : ''); b.setAttribute('aria-label', 'Step ' + (i + 1)); b.onclick = () => go(i); dots.appendChild(b); });
  }
  function go(i) { const n = d.scenarios[sc].steps.length; step = Math.max(0, Math.min(n - 1, i)); draw(); }
  if (d.scenarios.length > 1) d.scenarios.forEach((s, i) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'chip' + (i === 0 ? ' on' : ''); b.textContent = s.name; b.onclick = () => { sc = i; step = 0; [...bar.children].forEach((c, j) => c.classList.toggle('on', j === i)); draw(); }; bar.appendChild(b); });
  draw();
  if (d.custom === 'ports') portsWidget(root, (sub, cap2) => { opts.sub = sub; d.scenarios[0].steps[0].t = cap2; draw(); });
  return { go };
}
export function portMapping(spec, listenIn) {
  const m = /^(?:([\d.]+):)?(\d+):(\d+)$/.exec(spec.trim()); if (!m) return { ok: false, msg: 'Invalid. Use HOST:CONTAINER, e.g. 8080:80 or 127.0.0.1:8080:80.' };
  const ip = m[1] || '0.0.0.0', h = +m[2], c = +m[3]; if (h < 1 || h > 65535 || c < 1 || c > 65535) return { ok: false, msg: 'Ports must be between 1 and 65535.' };
  const loop = ip === '127.0.0.1'; const bindOk = listenIn === 'all';
  let msg = `Requests to ${ip === '0.0.0.0' ? 'ANY address of the host' : ip} port ${h} are forwarded to container port ${c}. ` + (loop ? 'Only programs on the host itself can connect (good for a reverse proxy). ' : 'Anyone who can reach the host can connect: make sure the firewall allows only what you intend. ') + (h < 1024 ? 'Host ports below 1024 are privileged ports, but Docker (root) can bind them. ' : '') + (bindOk ? '' : 'BUT the app inside listens only on 127.0.0.1 of the container, so connections arrive and get "Empty reply": bind the app to 0.0.0.0.');
  return { ok: true, msg, sub: { h: `${ip}:${h}`, c: `port ${c}${bindOk ? '' : ' (app on 127.0.0.1!)'}` } };
}
function portsWidget(root, update) {
  const f = document.createElement('div'); f.className = 'dg-form'; f.innerHTML = `<label>-p <input id="pm" value="8080:80" aria-label="port mapping" size="20"></label> <label>App inside listens on <select id="pl"><option value="all">0.0.0.0 (correct)</option><option value="loop">127.0.0.1 (mistake)</option></select></label> <button class="btn sm" type="button" id="pgo">Apply</button><p class="dg-res" id="pres"></p>`; root.appendChild(f);
  const go = () => { const r = portMapping(f.querySelector('#pm').value, f.querySelector('#pl').value); const el = f.querySelector('#pres'); el.textContent = r.msg; el.className = 'dg-res ' + (r.ok ? '' : 'err'); if (r.ok) update(r.sub, r.msg); };
  f.querySelector('#pgo').onclick = go; f.querySelector('#pm').addEventListener('keydown', e => { if (e.key === 'Enter') go(); }); go();
}
