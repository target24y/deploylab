// Simulated SSH, SCP, curl, DNS, firewall, services, apt, git. No real network access exists here.
import { reg, cmds, flags, hex, D, F, execLine, hash } from './core.js';
import { appResponse } from './docker.js';

const fp = s => 'SHA256:' + hex(s, 43).replace(/[0-9]/g, (d, i) => 'AbCdEfGhIj'[+d]) ;
export const fingerprint = fp;
function ensureSsh(m) { const h = m.home(), g = (m.users[m.user] || {}).g || m.user; if (!m.get(h + '/.ssh')) { m.mkdirp(h, m.user, g, 0o750); m.mkdirp(h + '/.ssh', m.user, g, 0o700); } return h + '/.ssh'; }
function sshConfig(m) { const n = m.get(m.resolve('~/.ssh/config')); const hosts = {}; if (!n) return hosts; let cur = null; n.s.split('\n').forEach(l => { const t = l.trim(); if (!t || t.startsWith('#')) return; const [k, ...v] = t.split(/\s+/); const val = v.join(' '); if (/^host$/i.test(k)) { cur = { alias: val }; hosts[val] = cur; } else if (cur) cur[k.toLowerCase()] = val; }); return hosts; }
function pubBlob(m, path) { const n = m.get(m.resolve(path + '.pub')); return n ? n.s.trim().split(/\s+/)[1] : null; }

// resolve "user@host" or alias -> destination description or null (error printed)
function dest(c, spec, o = {}) {
  const m = c.m, w = m.world || c.s.world; let user = o.user, host = spec, cfg = null;
  if (spec.includes('@')) { user = spec.slice(0, spec.indexOf('@')); host = spec.slice(spec.indexOf('@') + 1); }
  const hosts = sshConfig(m); if (hosts[host]) { cfg = hosts[host]; host = cfg.hostname || host; user = user || cfg.user; }
  const port = o.port || (cfg && +cfg.port) || 22; const ids = o.ids && o.ids.length ? o.ids : cfg && cfg.identityfile ? [cfg.identityfile] : ['~/.ssh/id_ed25519', '~/.ssh/id_rsa'];
  user = user || m.user; const ip = w.dns[host] || (w.hosts[host] ? host : null);
  return { user, host, port, ids, ip, srv: ip ? w.hosts[ip] : null, explicit: !!(o.ids && o.ids.length) || !!(cfg && cfg.identityfile) };
}
// Performs the connection protocol. cb(result|null) is called once; returns nothing.
function handshake(c, d, cb, opts = {}) {
  const m = c.m, e = t => c.err(t);
  if (!d.srv) { e(`ssh: Could not resolve hostname ${d.host}: Name or service not known`); return cb(null, 255); }
  const srv = d.srv;
  const svc = srv.services.ssh || srv.services.sshd;
  if ((svc && !svc.active) || d.port !== srv.sshd.port) { e(`ssh: connect to host ${d.host} port ${d.port}: Connection refused`); return cb(null, 255); }
  if (srv.ufw.active && !srv.ufw.rules.some(r => r === srv.sshd.port + '/tcp' || r === 'OpenSSH' || r === String(srv.sshd.port))) { e(`ssh: connect to host ${d.host} port ${d.port}: Connection timed out`); return cb(null, 255); }
  const kh = m.resolve('~/.ssh/known_hosts'); const khn = m.get(kh); const lines = khn ? khn.s.split('\n') : []; const mine = lines.find(l => l.split(' ')[0] === d.host);
  const proceed = () => {
    const ok = (how) => { c.s.authLog = c.s.authLog || []; c.s.authLog.push({ how, user: d.user, host: srv.name }); cb({ srv, how }, 0); };
    const u = srv.users[d.user]; let keyOK = false; const rd = p => { const p0 = srv.user; srv.user = 'root'; const n = srv.get(p); srv.user = p0; return n; };
    for (const id of d.ids) {
      const abs = m.resolve(id), n = m.get(abs); if (!n) { if (d.explicit) e(`Warning: Identity file ${id} not accessible: No such file or directory.`); continue; }
      if (n.m & 0o077) { e('@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@\n@         WARNING: UNPROTECTED PRIVATE KEY FILE!          @\n@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@'); e(`Permissions 0${(n.m & 0o777).toString(8)} for '${abs}' are too open.\nIt is required that your private key files are NOT accessible by others.\nThis private key will be ignored.\nLoad key "${abs}": bad permissions`); continue; }
      const blob = pubBlob(m, id); const ak = u && rd(u.home + '/.ssh/authorized_keys'); if (blob && ak && ak.s.includes(blob)) { keyOK = true; break; }
    }
    if (keyOK) return ok('key');
    if (srv.sshd.passwordAuth && u) { c.out(`${d.user}@${d.host}'s password: `); c.note('Simulation: the password step is skipped. Never type a real password into a practice tool. A real server would ask you here.'); return ok('password'); }
    e(`${d.user}@${d.host}: Permission denied (publickey).`); return cb(null, 255);
  };
  if (mine) { const known = mine.split(' ')[2]; if (known !== srv.hostFp) { e('@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@\n@    WARNING: REMOTE HOST IDENTIFICATION HAS CHANGED!     @\n@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@\nIT IS POSSIBLE THAT SOMEONE IS DOING SOMETHING NASTY!\nSomeone could be eavesdropping on you right now (man-in-the-middle attack)!\nIt is also possible that a host key has just been changed.'); e(`The fingerprint for the ED25519 key sent by the remote host is\n${srv.hostFp}.\nAdd correct host key in ${kh} to get rid of this message.\nHost key verification failed.`); c.note('Do not simply delete the old line. First find out WHY the key changed (server rebuilt? or an attacker?). Ask the server owner and compare fingerprints out-of-band.'); return cb(null, 255); } return proceed(); }
  c.out(`The authenticity of host '${d.host} (${d.ip})' can't be established.\nED25519 key fingerprint is ${srv.hostFp}.\nThis key is not known by any other names.`);
  c.ask('Are you sure you want to continue connecting (yes/no/[fingerprint])? ', {}, ans => {
    const a = ans.trim(); if (a === 'yes' || a === srv.hostFp) { ensureSsh(m); const cur = m.get(kh) ? m.get(kh).s : ''; m.write(kh, cur + `${d.host} ssh-ed25519 ${srv.hostFp}\n`); c.s.lines.push({ k: 'e', s: `Warning: Permanently added '${d.host}' (ED25519) to the list of known hosts.` }); proceed(); }
    else if (a === 'no') { c.s.lines.push({ k: 'e', s: 'Host key verification failed.' }); cb(null, 255); }
    else { c.s.lines.push({ k: 'o', s: 'Please type \'yes\', \'no\' or the fingerprint!' }); cb(null, 255); }
  });
}
function parseSsh(c, a) {
  const o = { ids: [] }; const rest = []; for (let i = 0; i < a.length; i++) { const t = a[i]; if (t === '-i') o.ids.push(a[++i]); else if (t === '-p') o.port = +a[++i]; else if (t === '-l') o.user = a[++i]; else if (t === '-o') i++; else if (t.startsWith('-')) { /* ignore flags like -v -q */ } else rest.push(t); }
  return { o, rest };
}
const motd = (srv, d) => `Welcome to Ubuntu 24.04 LTS (GNU/Linux 6.8.0-45-generic x86_64)\n\nLast login: Mon Dec 14 18:22:41 2026 from 198.51.100.7`;
reg('ssh', c => {
  const { o, rest } = parseSsh(c, c.argv); if (!rest.length) { c.err('usage: ssh [-i identity_file] [-p port] [user@]hostname [command]'); return 255; }
  const d = dest(c, rest[0], o); let code = 0; const remote = rest.slice(1).join(' ');
  handshake(c, d, (res, rc) => {
    if (!res) { code = rc; c.s.code = rc; return; }
    const { srv } = res; const s = c.s; srv.user = d.user; srv.cwd = srv.users[d.user].home; srv.syncEnv();
    if (remote) { s.stack.push(srv); try { code = execLine(s, remote, true); } finally { s.stack.pop(); } s.code = code; return; }
    s.lines.push({ k: 'o', s: motd(srv, d) }); s.stack.push(srv); s.code = 0;
  });
  return code;
});
reg('exit logout', c => { const s = c.s; if (s.stack.length > 1) { const srv = s.stack.pop(); c.out('logout'); c.out(`Connection to ${srv.ip} closed.`); return 0; } c.out('logout'); c.note('This is your local practice shell, so there is nothing to close. Use "ssh" first to connect to the practice server.'); return 0; });
reg('ssh-keygen', c => {
  const m = c.m; const a = c.argv; const get = k => { const i = a.indexOf(k); return i >= 0 ? a[i + 1] : null; };
  if (a.includes('-l')) { const f = get('-f'); const n = f && m.get(m.resolve(f)); if (!n) { c.err(`${f}: No such file or directory`); return 1; } c.out(`256 ${fp(n.s)} ${n.s.split(' ')[2] || ''} (ED25519)`); return 0; }
  const type = get('-t') || 'rsa', comment = get('-C') || `${m.user}@${m.hostname}`; const def = `${m.home()}/.ssh/id_${type}`; const supported = ['ed25519', 'rsa', 'ecdsa'];
  if (!supported.includes(type)) { c.err(`unknown key type ${type}`); return 1; }
  const finish = (path, pass) => {
    const abs = m.resolve(path); ensureSsh(m); const seed = abs + m.hostname + (m.docker ? m.docker.clock : 0) + comment; const blob = 'AAAAC3NzaC1lZDI1NTE5AAAAI' + hex(seed, 40).replace(/[0-9]/g, d => 'QwErTyUiOp'[+d]);
    const g = (m.users[m.user] || {}).g || m.user; const dir = m.split(abs)[0]; if (!m.get(dir)) { c.s.lines.push({ k: 'e', s: `Saving key "${path}" failed: No such file or directory` }); return; }
    m.put(abs, `-----BEGIN OPENSSH PRIVATE KEY-----\nSIMULATED-PRIVATE-KEY-MATERIAL-FOR-PRACTICE-ONLY\n${hex(seed, 48)}\n-----END OPENSSH PRIVATE KEY-----\n`, m.user, g, 0o600);
    m.put(abs + '.pub', `ssh-${type} ${blob} ${comment}\n`, m.user, g, 0o644);
    const L = c.s.lines; L.push({ k: 'o', s: `Your identification has been saved in ${abs}\nYour public key has been saved in ${abs}.pub\nThe key fingerprint is:\n${fp(seed)} ${comment}` }); L.push({ k: 'n', s: 'The PRIVATE key (no .pub) never leaves this machine. Only the .pub file is ever shared. Real keys also have a passphrase.' });
  };
  c.out(`Generating public/private ${type} key pair.`);
  const f = get('-f'), N = a.indexOf('-N');
  const askPass = path => { if (N >= 0) return finish(path); c.ask('Enter passphrase (empty for no passphrase): ', { mask: true }, p1 => c.ask('Enter same passphrase again: ', { mask: true }, p2 => { if (p1 !== p2) { c.s.lines.push({ k: 'o', s: 'Passphrases do not match.  Try again.\nSaving the key failed: ' + path + '.' }); return; } finish(path); })); };
  const check = path => { if (m.get(m.resolve(path))) c.ask(`${m.resolve(path)} already exists.\nOverwrite (y/n)? `, {}, ans => { if (/^y/i.test(ans)) askPass(path); else c.s.lines.push({ k: 'o', s: 'Key not overwritten.' }); }); else askPass(path); };
  if (f) check(f); else c.ask(`Enter file in which to save the key (${def}): `, {}, ans => check(ans.trim() || def));
  return 0;
});
reg('ssh-copy-id', c => {
  const { o, rest } = parseSsh(c, c.argv); if (!rest.length) { c.err('Usage: ssh-copy-id [-i identity_file] [user@]hostname'); return 1; }
  const id = o.ids[0] || '~/.ssh/id_ed25519'; const pub = c.m.get(c.m.resolve(id + (id.endsWith('.pub') ? '' : '.pub'))); if (!pub) { c.err(`/usr/bin/ssh-copy-id: ERROR: No identities found (looked for ${id}.pub). Run ssh-keygen first.`); return 1; }
  const d = dest(c, rest[0], { ...o, ids: [] }); let code = 0; c.out(`/usr/bin/ssh-copy-id: INFO: Source of key(s) to be installed: "${id}.pub"`);
  handshake(c, { ...d, ids: [] }, (res, rc) => {
    if (!res) { code = rc; return; }
    const srv = res.srv, u = srv.users[d.user], dir = u.home + '/.ssh'; if (!srv.get(dir)) srv.mkdirp(dir, d.user, u.g, 0o700); const ak = srv.get(dir + '/authorized_keys'); const key = pub.s.trim();
    if (ak && ak.s.includes(key.split(' ')[1])) { c.s.lines.push({ k: 'o', s: 'All keys were skipped because they already exist on the remote system.' }); return; }
    srv.put(dir + '/authorized_keys', (ak ? ak.s : '') + key + '\n', d.user, u.g, 0o600);
    c.s.lines.push({ k: 'o', s: `Number of key(s) added: 1\n\nNow try logging into the machine, with: "ssh '${rest[0]}'"\nand check to make sure that only the key(s) you wanted were added.` });
  }, {}); return code;
});
reg('scp', c => {
  const { f, rest } = flags(c.argv, 'Pi'); const rec = f.has('r'); if (rest.length < 2) { c.err('usage: scp [-r] [-P port] [-i identity_file] source ... target'); return 1; }
  const rx = /^(?:([^@:/]+)@)?([^:/]+):(.*)$/; const [src, dst] = [rest[0], rest[rest.length - 1]]; const rs = rx.exec(src), rd = rx.exec(dst);
  if (!!rs === !!rd) { c.err(rs ? 'scp: this simulator copies between this machine and ONE remote host' : 'scp: one side must be remote, written as user@host:path'); return 1; }
  const spec = rs || rd; const d = dest(c, (spec[1] ? spec[1] + '@' : '') + spec[2], { port: f.P ? +f.P : undefined, ids: f.i ? [f.i] : [] }); let code = 0;
  handshake(c, d, (res, rc) => {
    if (!res) { code = rc; return; } const srv = res.srv, loc = c.m; const L = c.s.lines; const rhome = srv.users[d.user].home;
    const rpath = p => { p = p || '.'; if (p === '' || p === '~') return rhome; if (p.startsWith('~/')) return rhome + p.slice(1); return p.startsWith('/') ? p : rhome + '/' + p; };
    const norm = p => { const a = []; p.split('/').forEach(s => { if (!s || s === '.') return; s === '..' ? a.pop() : a.push(s); }); return '/' + a.join('/'); };
    const up = !!rd; const srcM = up ? loc : srv, dstM = up ? srv : loc; const sp = up ? loc.resolve(src) : norm(rpath(rs[3])); const dpRaw = up ? norm(rpath(rd[3])) : loc.resolve(dst);
    const s0 = srcM.user, d0 = dstM.user; srcM.user = up ? loc.user : d.user; dstM.user = up ? d.user : loc.user;
    try {
      const sr = srcM.find(sp); if (!sr.node) { L.push({ k: 'e', s: `scp: ${up ? src : rs[3]}: No such file or directory` }); code = 1; return; }
      if (sr.node.t === 'd' && !rec) { L.push({ k: 'e', s: `scp: ${up ? src : rs[3]}: not a regular file` }); code = 1; return; }
      if (!srcM.perm(sr.node, 4)) { L.push({ k: 'e', s: `scp: ${up ? src : rs[3]}: Permission denied` }); code = 1; return; }
      const dn = dstM.get(dpRaw); let target = dn && dn.t === 'd' ? dpRaw + '/' + srcM.split(sp)[1] : dpRaw; const [tp] = dstM.split(target); const pn = dstM.get(tp);
      if (!pn || pn.t !== 'd') { L.push({ k: 'e', s: `scp: dest open "${target}": No such file or directory` }); code = 1; return; }
      if (!dstM.perm(pn, 2)) { L.push({ k: 'e', s: `scp: dest open "${target}": Permission denied` }); code = 1; return; }
      const nn = JSON.parse(JSON.stringify(sr.node)); const fix = n => { n.o = dstM.user; n.g = (dstM.users[dstM.user] || {}).g || dstM.user; if (n.t === 'd') Object.values(n.c).forEach(fix); }; fix(nn); pn.c[dstM.split(target)[1]] = nn;
      const cnt = []; const walk = (n, p) => { if (n.t === 'f') cnt.push([p, n.s.length]); else Object.keys(n.c).forEach(k => walk(n.c[k], p + '/' + k)); }; walk(nn, srcM.split(sp)[1]);
      cnt.forEach(([p, n]) => L.push({ k: 'o', s: `${p.split('/').slice(-1)[0].padEnd(28)} 100% ${String(n).padStart(6)}B   1.2MB/s   00:00` }));
    } finally { srcM.user = s0; dstM.user = d0; }
  }); return code;
});
// ---- name resolution / web ----
reg('dig nslookup', c => {
  const { f, rest } = flags(c.argv); const name = rest.find(x => !x.startsWith('+') && !/^(A|AAAA|MX|TXT|CNAME)$/.test(x)); if (!name) { c.err('Usage: dig [+short] name'); return 1; } const w = c.s.world; const ip = w.dns[name];
  if (c.argv.includes('+short')) { if (ip) c.out(ip); return 0; }
  c.out(`;; ->>HEADER<<- opcode: QUERY, status: ${ip ? 'NOERROR' : 'NXDOMAIN'}`); if (ip) { c.out(`\n;; ANSWER SECTION:\n${name}.\t300\tIN\tA\t${ip}`); } else c.out(`\n;; (no answer: this name has no A record)`); c.note('Simulated DNS. Real changes can take minutes to hours to be seen everywhere (TTL caching).'); return 0;
});
function listener(srv, port) { const px = srv.proxy && srv.services[srv.proxy.type]; if (px && px.active && (port === 80 || port === 443)) return { svc: srv.proxy.type }; for (const [n, s] of Object.entries(srv.services)) if (s.active && s.port === port) return { svc: n }; const ct = srv.docker.containers.find(x => x.status === 'running' && x.ports.some(p => p.host === port)); return ct ? { ct, bind: ct.ports.find(p => p.host === port).ip } : null; }
function serve(srv, port, path, o) { // returns {status, body, headers} | {fail:{code,msg}}
  const l = listener(srv, port); if (!l) return { fail: 'refused' };
  if (l.ct) { if (l.bind === '127.0.0.1' && o.external) return { fail: 'refused' }; if (o.https) return { fail: 'ssl' }; const r = appResponse(srv, l.ct, path); if (r.refused) return { fail: 'refused' }; if (r.reset) return { fail: 'empty' }; return { ...r, headers: { 'content-type': r.json ? 'application/json' : 'text/html' } }; }
  if (srv.proxy && l.svc === srv.proxy.type) {
    const site = srv.proxy.sites[o.host]; const tp = srv.proxy.type, nm = tp === 'nginx' ? 'nginx/1.24.0 (Ubuntu)' : 'Caddy';
    if (port === 80) { if (site && site.cert) return { status: 301, body: '', headers: { location: `https://${o.host}${path}` } }; if (!site) return { status: 404, body: '<html><head><title>404 Not Found</title></head><body><center><h1>404 Not Found</h1></center><hr><center>' + nm + '</center></body></html>', headers: {} }; }
    if (port === 443) { if (!o.https) return { fail: 'plain' }; if (!site) return { status: 404, body: '404 Not Found', headers: {} }; if (site.cert === 'expired' && !o.insecure) return { fail: 'expired' }; }
    if (!site) return { status: 404, body: '', headers: {} };
    const r = serve(srv, site.upstream, path, { external: false, host: o.host }); if (r.fail) return { status: 502, body: tp === 'nginx' ? '<html>\n<head><title>502 Bad Gateway</title></head>\n<body>\n<center><h1>502 Bad Gateway</h1></center>\n<hr><center>nginx/1.24.0 (Ubuntu)</center>\n</body>\n</html>' : 'Bad Gateway', headers: { server: tp === 'nginx' ? 'nginx/1.24.0 (Ubuntu)' : 'Caddy' } }; return { ...r, headers: { ...r.headers, server: tp === 'nginx' ? 'nginx/1.24.0 (Ubuntu)' : 'Caddy' } };
  }
  if (l.svc) return { status: 200, body: `(${l.svc} responded)`, headers: {} };
  return { fail: 'refused' };
}
const STAT = { 200: 'OK', 301: 'Moved Permanently', 404: 'Not Found', 500: 'Internal Server Error', 502: 'Bad Gateway' };
reg('curl', c => {
  const { f, rest } = flags(c.argv, 'owX'); const url = rest[0]; if (!url) { c.err('curl: try \'curl --help\' for more information'); return 2; }
  const m = c.m, w = c.s.world; let cur = url, hops = 0;
  for (;;) {
    const mm = /^(?:(https?):\/\/)?(\[[^\]]+\]|[^\/:]+)(?::(\d+))?(\/.*)?$/.exec(cur); if (!mm) { c.err(`curl: (3) URL rejected: Bad hostname`); return 3; }
    const https = mm[1] === 'https', host = mm[2], port = mm[3] ? +mm[3] : https ? 443 : 80, path = mm[4] || '/'; const local = host === 'localhost' || host === '127.0.0.1';
    let target = m; if (!local) { const ip = w.dns[host] || (w.hosts[host] ? host : null); if (!ip) { c.err(`curl: (6) Could not resolve host: ${host}`); return 6; } target = w.hosts[ip]; if (!target) { c.err(`curl: (28) Failed to connect to ${host} port ${port} after 129836 ms: Timeout was reached`); return 28; } }
    if (!local && target.ufw.active && !target.ufw.rules.some(r => r.startsWith(port + '/') || r === String(port) || (port === 80 && r === 'Nginx HTTP') || (port === 443 && r === 'Nginx HTTPS'))) { c.err(`curl: (28) Failed to connect to ${host} port ${port} after 129836 ms: Timeout was reached`); c.note('A timeout (rather than "refused") often means a firewall silently dropped the packets.'); return 28; }
    const r = serve(target, port, path, { external: !local, host, https, insecure: f.has('k') });
    if (r.fail === 'refused') { c.err(`curl: (7) Failed to connect to ${host} port ${port} after 1 ms: Couldn't connect to server`); return 7; }
    if (r.fail === 'empty') { c.err('curl: (52) Empty reply from server'); c.note('The port is published but the app inside answers on 127.0.0.1 only. Bind the app to 0.0.0.0 inside the container.'); return 52; }
    if (r.fail === 'expired') { c.err('curl: (60) SSL certificate problem: certificate has expired\nMore details here: https://curl.se/docs/sslcerts.html'); return 60; }
    if (r.fail === 'ssl' || r.fail === 'plain') { c.err('curl: (35) error:0A00010B:SSL routines::wrong version number'); return 35; }
    if (r.status === 301 && f.has('L') && hops++ < 5) { cur = r.headers.location; continue; }
    if (f.has('f') && r.status >= 400) { c.err(`curl: (22) The requested URL returned error: ${r.status}`); return 22; }
    if (f.has('I') || f.has('--head')) c.out(`HTTP/1.1 ${r.status} ${STAT[r.status] || ''}\n` + Object.entries(r.headers || {}).map(([k, v]) => `${k}: ${v}`).join('\n')); else if (!rest.includes('/dev/null') && !(f.o === '/dev/null')) c.out(r.body);
    if (f.w) c.out(f.w.replace('%{http_code}', r.status));
    return 0;
  }
});
reg('ss', c => {
  const m = c.m; const rows = []; if (m.services.ssh && m.services.ssh.active) rows.push(['0.0.0.0', m.sshd.port, 'sshd']);
  for (const [n, s] of Object.entries(m.services)) if (s.active && s.port && n !== 'ssh') rows.push(['0.0.0.0', s.port, n]);
  for (const [p, n] of Object.entries(m.hostProcs)) rows.push(['0.0.0.0', +p, n]); m.docker.containers.filter(x => x.status === 'running').forEach(x => x.ports.forEach(p => rows.push([p.ip, p.host, 'docker-proxy'])));
  c.out('State   Recv-Q  Send-Q   Local Address:Port   Peer Address:Port  Process'); rows.forEach(r => c.out(`LISTEN  0       4096     ${(r[0] + ':' + r[1]).padEnd(19)}  0.0.0.0:*          users:(("${r[2]}"))`));
});
reg('ufw', c => {
  const m = c.m, a = c.argv; if (m.user !== 'root') { c.err('ERROR: You need to be root to run this script'); return 1; } if (!m.pkgs.has('ufw')) { c.err('ufw: command not found'); return 1; }
  const sub = a[0], u = m.ufw;
  if (sub === 'status') { if (!u.active) { c.out('Status: inactive'); return 0; } c.out('Status: active\n\nTo                         Action      From\n--                         ------      ----'); u.rules.forEach(r => c.out(`${r.padEnd(26)} ALLOW       Anywhere`)); return 0; }
  if (sub === 'allow') { const r = a[1]; if (!r) { c.err('ERROR: Need to specify rule'); return 1; } if (!/^(\d+(\/(tcp|udp))?|OpenSSH|Nginx (HTTP|HTTPS|Full))$/.test(a.slice(1).join(' '))) { c.err(`ERROR: Could not find a profile matching '${r}'`); return 1; } const v = a.slice(1).join(' '); if (!u.rules.includes(v)) u.rules.push(v); c.out(u.active ? 'Rule added' : 'Rules updated'); return 0; }
  if (sub === 'deny' || sub === 'delete') { c.out('Rule updated'); if (sub === 'delete') { const v = a.slice(a[1] === 'allow' ? 2 : 1).join(' '); u.rules = u.rules.filter(r => r !== v); } return 0; }
  if (sub === 'default') { c.out(`Default ${a[1]} policy changed to '${a[1]}'\n(be sure to update your rules accordingly)`); return 0; }
  if (sub === 'enable') { const lockout = c.s.stack.length > 1 && m !== c.s.world.local && !u.rules.some(r => r === '22/tcp' || r === 'OpenSSH' || r === '22'); c.ask('Command may disrupt existing ssh connections. Proceed with operation (y|n)? ', {}, ans => { if (!/^y/i.test(ans)) { c.s.lines.push({ k: 'o', s: 'Aborted' }); return; } u.active = true; c.s.lines.push({ k: 'o', s: 'Firewall is active and enabled on system startup' }); if (lockout) { const s = c.s; s.stack.pop(); s.lines.push({ k: 'e', s: `Connection to ${m.ip} closed by remote host.\nConnection to ${m.ip} closed.` }); s.lines.push({ k: 'n', s: 'LOCKED OUT: the firewall blocked SSH (port 22) because no rule allowed it. On a real VPS you would need the provider\'s web console to fix this. Always run "ufw allow OpenSSH" BEFORE "ufw enable". Use Reset to try again.' }); } }); return 0; }
  if (sub === 'disable') { u.active = false; c.out('Firewall stopped and disabled on system startup'); return 0; }
  c.err('Usage: ufw COMMAND (status | allow | deny | enable | disable)'); return 1;
});
// ---- services & packages ----
reg('systemctl', c => {
  const m = c.m, [sub, unit0] = c.argv.filter(x => !x.startsWith('-')); const unit = (unit0 || '').replace(/\.service$/, ''); const sv = m.services[unit];
  if (!sub) { c.err('Usage: systemctl status|start|stop|restart|enable|disable UNIT'); return 1; }
  if (!sv) { c.err(`${sub === 'status' ? '' : 'Failed to ' + sub + ' ' + unit + '.service: '}Unit ${unit}.service ${sub === 'status' ? 'could not be found.' : 'not found.'}`); return sub === 'status' ? 4 : 5; }
  if (sub === 'status') { c.out(`${sv.active ? '●' : '○'} ${unit}.service - ${sv.desc}\n     Loaded: loaded (/usr/lib/systemd/system/${unit}.service; ${sv.enabled ? 'enabled' : 'disabled'}; preset: enabled)\n     Active: ${sv.active ? 'active (running) since Tue 2026-12-15 08:01:12 UTC; 2h 41min ago' : 'inactive (dead)'}\n   Main PID: ${sv.active ? sv.pid : '-'} (${unit})`); return sv.active ? 0 : 3; }
  if (sub === 'is-active') { c.out(sv.active ? 'active' : 'inactive'); return sv.active ? 0 : 3; }
  if (!['start', 'stop', 'restart', 'reload', 'enable', 'disable'].includes(sub)) { c.err(`Unknown command verb ${sub}.`); return 1; }
  if (m.user !== 'root') { c.err(`Failed to ${sub} ${unit}.service: Interactive authentication required.\nSee system logs and 'systemctl status ${unit}.service' for details.`); c.note('Use sudo for service changes.'); return 1; }
  if (sub === 'start' || sub === 'restart') { if (sv.port) { const o = m.portOwner(sv.port); if (o && !o.startsWith(unit)) { c.err(`Job for ${unit}.service failed because the control process exited with error code.\nSee "systemctl status ${unit}.service" and "journalctl -xeu ${unit}.service" for details.\n(${unit}: bind() to 0.0.0.0:${sv.port} failed (98: Address already in use) ← ${o})`); return 1; } } sv.active = true; } if (sub === 'stop') sv.active = false; if (m.onService && ['start', 'restart', 'reload'].includes(sub)) m.onService(unit, sub); if (sub === 'enable') sv.enabled = true; if (sub === 'disable') sv.enabled = false; return 0;
});
const PKGS = { curl: 1, git: 1, ufw: 1, htop: 1, tree: 1, nginx: 1, certbot: 1, sqlite3: 1, unzip: 1, 'docker.io': 1, vim: 1 };
reg('apt apt-get', c => {
  const m = c.m, a = c.argv.filter(x => !x.startsWith('-')); const sub = a[0], yes = c.argv.includes('-y');
  if (sub === 'list') { c.out('Listing... Done'); if (m.upgradable) { c.out(`openssl/noble-updates 3.0.13-0ubuntu3.5 amd64 [upgradable from: 3.0.13-0ubuntu3.4]`); c.out(`libc6/noble-updates 2.39-0ubuntu8.4 amd64 [upgradable from: 2.39-0ubuntu8.3]`); c.out(`... (${m.upgradable} packages in total)`); } return 0; }
  if (!['update', 'upgrade', 'install', 'remove'].includes(sub)) { c.err(`E: Invalid operation ${sub || ''}`); return 100; }
  if (m.user !== 'root') { c.err(sub === 'update' ? 'Reading package lists... Done\nE: Could not open lock file /var/lib/apt/lists/lock - open (13: Permission denied)\nE: Unable to lock directory /var/lib/apt/lists/' : 'E: Could not open lock file /var/lib/dpkg/lock-frontend - open (13: Permission denied)\nE: Unable to acquire the dpkg frontend lock (/var/lib/dpkg/lock-frontend), are you root?'); c.note('Package changes need root: prefix the command with sudo.'); return 100; }
  if (sub === 'update') { c.out('Hit:1 http://archive.ubuntu.com/ubuntu noble InRelease\nGet:2 http://archive.ubuntu.com/ubuntu noble-updates InRelease [126 kB]\nGet:3 http://security.ubuntu.com/ubuntu noble-security InRelease [126 kB]\nFetched 252 kB in 1s (310 kB/s)\nReading package lists... Done'); c.out(m.upgradable ? `${m.upgradable} packages can be upgraded. Run 'apt list --upgradable' to see them.` : 'All packages are up to date.'); return 0; }
  const doIt = () => { const L = c.s.lines; if (sub === 'upgrade') { L.push({ k: 'o', s: `Reading package lists... Done\n${m.upgradable} upgraded, 0 newly installed, 0 to remove and 0 not upgraded.` }); m.upgradable = 0; return; } const names = a.slice(1); const bad = names.filter(n => !PKGS[n]); if (bad.length) { L.push({ k: 'e', s: `E: Unable to locate package ${bad[0]}` }); return; } if (sub === 'remove') { names.forEach(n => m.pkgs.delete(n)); L.push({ k: 'o', s: `Removing ${names.join(' ')} ...` }); return; } const fresh = names.filter(n => !m.pkgs.has(n)); names.filter(n => m.pkgs.has(n)).forEach(n => L.push({ k: 'o', s: `${n} is already the newest version.` })); if (fresh.length) { L.push({ k: 'o', s: `Reading package lists... Done\nThe following NEW packages will be installed:\n  ${fresh.join(' ')}\n${fresh.map(n => `Setting up ${n} ...`).join('\n')}` }); fresh.forEach(n => { m.pkgs.add(n); if (n === 'nginx') { m.services.nginx = { desc: 'A high performance web server and a reverse proxy server', active: true, enabled: true, port: 80, pid: 900 }; L.push({ k: 'n', s: 'nginx was started automatically and now listens on port 80. If you plan to use Docker or Caddy on port 80, you may have a conflict.' }); } }); } };
  if (yes || sub === 'update') doIt(); else c.ask('Do you want to continue? [Y/n] ', {}, ans => { if (/^(y|)$/i.test(ans.trim())) doIt(); else c.s.lines.push({ k: 'o', s: 'Abort.' }); }); return 0;
});
const origTree = cmds.tree; cmds.tree = (c, a) => c.m.pkgs.has('tree') ? origTree(c, a) : (c.err("Command 'tree' not found, but can be installed with:\nsudo apt install tree"), 127);
reg('htop', c => { if (!c.m.pkgs.has('htop')) { c.err("Command 'htop' not found, but can be installed with:\nsudo apt install htop"); return 127; } return cmds.top(c, []); });
reg('certbot', c => {
  const m = c.m, a = c.argv; if (!m.pkgs.has('certbot')) { c.err("Command 'certbot' not found, but can be installed with:\nsudo apt install certbot"); return 127; } if (m.user !== 'root') { c.err('Error: Root is required to run certbot. Please use sudo.'); return 1; }
  const sites = m.proxy ? Object.entries(m.proxy.sites) : []; const w = c.s.world; if (!sites.length) { c.err('No sites are configured in the proxy.'); return 1; }
  c.out('Saving debug log to /var/log/letsencrypt/letsencrypt.log'); let fail = false;
  for (const [dom, site] of sites) {
    if (m.ufw.active && !m.ufw.rules.some(r => r.startsWith('80') || r === 'Nginx HTTP' || r === 'Nginx Full')) { c.err(`Failed to renew certificate ${dom} with error: Some challenges have failed.\nDetail: ${m.ip}: Fetching http://${dom}/.well-known/acme-challenge/x7Q: Timeout during connect (likely firewall problem)`); c.note('Let\'s Encrypt must reach your server on port 80 to prove you own the domain. The firewall blocks it.'); fail = true; continue; }
    if (w.dns[dom] !== m.ip) { c.err(`Failed to renew certificate ${dom}: unauthorized :: The domain does not point to this server (DNS A record: ${w.dns[dom] || 'none'}).`); fail = true; continue; }
    site.cert = 'valid'; c.out(`Congratulations, all renewals succeeded:\n  /etc/letsencrypt/live/${dom}/fullchain.pem (success)`);
  }
  c.note('Simulated output (messages paraphrase real certbot behaviour).'); return fail ? 1 : 0;
});
reg('git', c => {
  const m = c.m, a = c.argv, w = c.s.world; if (!m.pkgs.has('git')) { c.err("Command 'git' not found, but can be installed with:\nsudo apt install git"); return 127; }
  const sub = a[0];
  if (sub === 'clone') { const url = a[1]; const dir = a[2] || (url || '').split('/').pop().replace(/\.git$/, ''); if (!url) { c.err('fatal: You must specify a repository to clone.'); return 128; } if (url !== w.repoUrl) { c.err(`Cloning into '${dir}'...\nfatal: repository '${url}' not found`); c.note(`Practice repository URL: ${w.repoUrl}`); return 128; } const abs = m.resolve(dir); if (m.get(abs)) { c.err(`fatal: destination path '${dir}' already exists and is not an empty directory.`); return 128; } const g = (m.users[m.user] || {}).g || m.user; const files = w.repoFiles(w.upstream.pinned || 1); m.mkdirp(abs, m.user, g, 0o755); Object.entries(files).forEach(([p, s]) => m.put(abs + '/' + p, s, m.user, g, 0o644)); m.put(abs + '/.git/HEAD', 'ref: refs/heads/main\n', m.user, g, 0o644, { meta: { ver: w.upstream.pinned || 1 } }); c.out(`Cloning into '${dir}'...\nremote: Enumerating objects: 24, done.\nReceiving objects: 100% (24/24), 6.12 KiB | 3.06 MiB/s, done.`); return 0; }
  const head = m.get(m.resolve('.git/HEAD')); if (!head) { c.err('fatal: not a git repository (or any of the parent directories): .git'); return 128; }
  if (sub === 'pull') { const cur = head.meta.ver, up = w.upstream.version; if (cur >= up) { c.out('Already up to date.'); return 0; } const files = w.repoFiles(up); Object.entries(files).forEach(([p, s]) => { const n = m.get(m.resolve(p)); if (!n || n.s !== s) { const ex = n; if (ex) ex.s = s; else m.put(m.resolve(p), s, m.user, (m.users[m.user] || {}).g, 0o644); } }); head.meta.ver = up; c.out(`Updating a1b2c3d..e4f5a6b\nFast-forward\n app.py | 2 +-\n 1 file changed, 1 insertion(+), 1 deletion(-)`); return 0; }
  if (sub === 'status') { c.out('On branch main\nYour branch is up to date with \'origin/main\'.\n\nnothing to commit, working tree clean'); return 0; }
  if (sub === 'log') { c.out(head.meta.ver >= 2 ? 'e4f5a6b (HEAD -> main, origin/main) Bump version to 2.0\na1b2c3d Initial Flask demo' : 'a1b2c3d (HEAD -> main, origin/main) Initial Flask demo'); return 0; }
  c.err(`git: simulated commands are clone, pull, status, log (got "${sub}")`); return 1;
});
