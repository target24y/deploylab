// DeployLab simulation core: filesystem, machine model, shell parser, basic Linux commands.
// NOTHING here touches a real shell, file or network: all behaviour is plain JavaScript state.
export const R = 4, W = 2, X = 1;
export const hash = s => { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
export const hex = (s, n = 12) => { let o = '', h = hash(s); while (o.length < n) { h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0; o += h.toString(16).padStart(8, '0'); } return o.slice(0, n); };
export const D = (o = 'root', g = 'root', m = 0o755, c = {}) => ({ t: 'd', o, g, m, c });
export const F = (s = '', o = 'root', g = 'root', m = 0o644, extra = {}) => ({ t: 'f', o, g, m, s, ...extra });
export const cmds = {};
export const reg = (names, fn) => { for (const n of names.split(' ')) cmds[n] = fn; };
export const hsize = n => n < 1024 ? String(n) : n < 1048576 ? (n / 1024).toFixed(n < 10240 ? 1 : 0).replace(/\.0$/, '') + 'K' : (n / 1048576).toFixed(1).replace(/\.0$/, '') + 'M';

export class Machine {
  constructor(o) {
    Object.assign(this, {
      name: 'local', hostname: 'host', ip: '10.0.0.2', user: 'student', cwd: '/', env: {}, fs: D(),
      users: { root: { uid: 0, g: 'root', home: '/root', groups: ['root'] } }, services: {}, pkgs: new Set(), procs: [],
      ufw: { active: false, rules: [] }, disk: { size: 25, used: 6.1 }, mem: { total: 1962, used: 412 }, upgradable: 12,
      sshd: { port: 22, passwordAuth: true }, hostFp: '', hostProcs: {}, du: {}, proxy: null, docker: newDocker(), notes: {},
    }, o);
    this.env = { SHELL: '/bin/bash', LANG: 'C.UTF-8', ...this.env };
    this.syncEnv();
  }
  syncEnv() { const u = this.users[this.user]; this.env.USER = this.user; this.env.HOME = u ? u.home : '/'; this.env.PWD = this.cwd; this.env.HOSTNAME = this.hostname; this.env.PATH = '/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin'; }
  home() { return (this.users[this.user] || {}).home || '/'; }
  resolve(p) {
    if (p === undefined || p === '') p = '.';
    if (p === '~' || p.startsWith('~/')) p = this.home() + p.slice(1);
    if (!p.startsWith('/')) p = this.cwd + '/' + p;
    const parts = []; for (const s of p.split('/')) { if (!s || s === '.') continue; if (s === '..') parts.pop(); else parts.push(s); }
    return '/' + parts.join('/');
  }
  perm(node, bit, user = this.user) {
    if (user === 'root') return true;
    const u = this.users[user], mm = node.m;
    if (node.o === user) return !!((mm >> 6) & bit);
    if (u && u.groups.includes(node.g)) return !!((mm >> 3) & bit);
    return !!(mm & bit);
  }
  // find(abs) -> {node|null, denied?:true}
  find(abs) {
    let n = this.fs;
    for (const s of abs.split('/').filter(Boolean)) {
      if (n.t !== 'd') return { node: null };
      if (!this.perm(n, X)) return { node: null, denied: true };
      n = n.c[s]; if (!n) return { node: null };
    }
    return { node: n };
  }
  get(abs) { return this.find(abs).node; }
  split(abs) { const i = abs.lastIndexOf('/'); return [abs.slice(0, i) || '/', abs.slice(i + 1)]; }
  // create/overwrite file. returns error string or null
  write(abs, s, { append = false, mode = 0o644, meta } = {}) {
    const [pa, name] = this.split(abs); const r = this.find(pa);
    if (r.denied) return 'Permission denied';
    const p = r.node; if (!p) return 'No such file or directory'; if (p.t !== 'd') return 'Not a directory';
    const ex = p.c[name];
    if (ex) { if (ex.t === 'd') return 'Is a directory'; if (!this.perm(ex, W)) return 'Permission denied'; ex.s = append ? ex.s + s : s; if (meta) ex.meta = meta; return null; }
    if (!this.perm(p, W) || !this.perm(p, X)) return 'Permission denied';
    const g = (this.users[this.user] || {}).g || this.user;
    p.c[name] = F(s, this.user, g, mode, meta ? { meta } : {}); return null;
  }
  mkdirp(abs, owner = 'root', group = 'root', mode = 0o755) { let n = this.fs; for (const s of abs.split('/').filter(Boolean)) { if (!n.c[s]) n.c[s] = D(owner, group, mode); n = n.c[s]; } return n; }
  put(abs, s, owner = 'root', group = 'root', mode = 0o644, extra = {}) { const [pa, name] = this.split(abs); const p = this.mkdirp(pa, owner, group); p.c[name] = F(s, owner, group, mode, extra); return p.c[name]; }
  prompt() { const h = this.home(); let c = this.cwd; if (c === h) c = '~'; else if (c.startsWith(h + '/')) c = '~' + c.slice(h.length); return `${this.user}@${this.hostname}:${c}${this.user === 'root' ? '#' : '$'}`; }
  portOwner(port) {
    for (const [n, sv] of Object.entries(this.services)) if (sv.active && sv.port === port) return `${n} (service)`;
    if (this.hostProcs[port]) return this.hostProcs[port];
    for (const c of this.docker.containers) if (c.status === 'running' && c.ports.some(p => p.host === port)) return `container ${c.name}`;
    return null;
  }
}
export function newDocker() { return { images: [], containers: [], volumes: {}, networks: [{ name: 'bridge' }, { name: 'host' }, { name: 'none' }], cache: new Set(), seq: 1 }; }

export class Session {
  constructor(world) { this.world = world; this.stack = [world.local]; this.log = []; this.lines = []; this.pending = null; this.code = 0; this.edit = null; this.depth = 0; this.hist = []; this.visited = new Set(); this.authLog = []; }
  get m() { return this.stack[this.stack.length - 1]; }
  get prompt() { return this.m.prompt(); }
}
export const modeStr = n => (n.t === 'd' ? 'd' : '-') + [6, 3, 0].map(sh => ((n.m >> sh) & 4 ? 'r' : '-') + ((n.m >> sh) & 2 ? 'w' : '-') + ((n.m >> sh) & 1 ? 'x' : '-')).join('');
export const nodeSize = n => n.t === 'd' ? 4096 : n.s.length;
export const treeBytes = n => n.t === 'f' ? n.s.length : Object.values(n.c).reduce((a, c) => a + treeBytes(c), 0);

// ---------- tokenizer ----------
function expandVar(line, i, s) {
  const m = s.m;
  if (line[i + 1] === '(') { const e = line.indexOf(')', i); const inner = line.slice(i + 2, e).trim(); const v = inner === 'pwd' ? m.cwd : inner === 'whoami' ? m.user : inner === 'hostname' ? m.hostname : inner.startsWith('date') ? '2026-12-15' : ''; return { v, i: e + 1 }; }
  if (line[i + 1] === '{') { const e = line.indexOf('}', i); return { v: m.env[line.slice(i + 2, e)] ?? '', i: e + 1 }; }
  if (line[i + 1] === '?') return { v: String(s.code), i: i + 2 };
  const mm = /^[A-Za-z_][A-Za-z0-9_]*/.exec(line.slice(i + 1));
  if (!mm) return { v: '$', i: i + 1 };
  return { v: m.env[mm[0]] ?? '', i: i + 1 + mm[0].length };
}
export function tokenize(line, s) {
  const toks = []; let cur = '', has = false, i = 0, q = null;
  const push = () => { if (has) { toks.push(cur); cur = ''; has = false; } };
  const op = o => { push(); toks.push({ op: o }); };
  while (i < line.length) {
    const c = line[i];
    if (q) { if (c === q) { q = null; i++; continue; } if (q === '"' && c === '$') { const r = expandVar(line, i, s); cur += r.v; i = r.i; continue; } cur += c; i++; continue; }
    if (c === "'" || c === '"') { q = c; has = true; i++; continue; }
    if (c === '\\' && i + 1 < line.length) { cur += line[i + 1]; has = true; i += 2; continue; }
    if (c === '$') { const r = expandVar(line, i, s); cur += r.v; has = true; i = r.i; continue; }
    if (c === ' ' || c === '\t') { push(); i++; continue; }
    if (c === '&' && line[i + 1] === '&') { op('&&'); i += 2; continue; }
    if (c === '|' && line[i + 1] === '|') { op('||'); i += 2; continue; }
    if (c === '|') { op('|'); i++; continue; }
    if (c === ';') { op(';'); i++; continue; }
    if (c === '>') { if (cur === '2' && has) { cur = ''; has = false; op(line[i + 1] === '>' ? '2>>' : '2>'); i += line[i + 1] === '>' ? 2 : 1; continue; } if (line[i + 1] === '>') { op('>>'); i += 2; } else { op('>'); i++; } continue; }
    if (c === '#' && !has) break;
    cur += c; has = true; i++;
  }
  if (q) throw new Error('unexpected EOF while looking for matching quote');
  push(); return toks;
}

// ---------- executor ----------
export function mkctx(s, argv, stdin, cap) {
  const m = s.m;
  const ctx = { s, m, name: argv[0], argv: argv.slice(1), stdin, cap,
    out: t => { if (cap) cap.push(String(t)); else s.lines.push({ k: 'o', s: String(t) }); },
    err: t => s.lines.push({ k: 'e', s: String(t) }),
    note: t => s.lines.push({ k: 'n', s: String(t) }),
    ask: (text, opts, cb) => { s.pending = { text, mask: !!(opts && opts.mask), cb }; },
    edit: (path, content, existed) => { s.edit = { path, content, existed, user: s.m.user, machine: s.m }; },
  };
  return ctx;
}
export function runArgv(s, argv, stdin, cap) {
  const name = argv[0]; const f = cmds[name];
  if (!f) {
    if (name.startsWith('./') || name.startsWith('/') || name.includes('/')) return runScript(s, argv, stdin, cap);
    s.lines.push({ k: 'e', s: `${name}: command not found` + (name === 'docker-compose' ? ' (Compose v2 is a plugin: use "docker compose")' : '') }); return 127;
  }
  const ctx = mkctx(s, argv, stdin, cap);
  const r = f(ctx, ctx.argv);
  return typeof r === 'number' ? r : 0;
}
function runScript(s, argv, stdin, cap) {
  const m = s.m, p = m.resolve(argv[0]), r = m.find(p), n = r.node;
  const e = t => s.lines.push({ k: 'e', s: t });
  if (!n) { e(`bash: ${argv[0]}: No such file or directory`); return 127; }
  if (n.t === 'd') { e(`bash: ${argv[0]}: Is a directory`); return 126; }
  if (!m.perm(n, X)) { e(`bash: ${argv[0]}: Permission denied`); return 126; }
  if (s.depth > 3) return 1;
  s.depth++; let code = 0;
  for (const ln of n.s.split('\n')) { if (!ln.trim() || ln.startsWith('#')) continue; code = execLine(s, ln, true); }
  s.depth--; return code;
}
// execLine: run a command line against the session. returns exit code.
export function execLine(s, line, nested = false) {
  let toks; try { toks = tokenize(line, s); } catch (e) { s.lines.push({ k: 'e', s: 'bash: ' + e.message }); return 2; }
  const segs = []; let cur = { cmds: [[]], sep: null };
  for (const t of toks) {
    if (typeof t === 'string') cur.cmds[cur.cmds.length - 1].push(t);
    else if (t.op === '|') cur.cmds.push([]);
    else if (['&&', '||', ';'].includes(t.op)) { segs.push(cur); cur = { cmds: [[]], sep: t.op }; }
    else cur.cmds[cur.cmds.length - 1].push(t);
  }
  segs.push(cur);
  let code = s.code;
  for (const seg of segs) {
    if (seg.sep === '&&' && code !== 0) continue; if (seg.sep === '||' && code === 0) continue;
    if (s.pending || s.edit) break;
    let stdin = null;
    for (let ci = 0; ci < seg.cmds.length; ci++) {
      const raw = seg.cmds[ci]; const argv = []; let redir = null, errRedir = false;
      for (let i = 0; i < raw.length; i++) {
        const t = raw[i];
        if (typeof t === 'object') { const tgt = raw[++i]; if (t.op === '2>' || t.op === '2>>') errRedir = true; else redir = { file: tgt, append: t.op === '>>' }; } else argv.push(t);
      }
      if (!argv.length) { code = 0; continue; }
      const last = ci === seg.cmds.length - 1;
      const cap = (!last || redir) ? [] : null;
      const mark = s.lines.length;
      // simple VAR=value assignment
      if (/^[A-Za-z_][A-Za-z0-9_]*=/.test(argv[0]) && argv.length === 1) { const i = argv[0].indexOf('='); s.m.env[argv[0].slice(0, i)] = argv[0].slice(i + 1); code = 0; continue; }
      code = runArgv(s, argv, stdin, cap);
      if (errRedir) s.lines.splice(mark).forEach(l => { if (l.k !== 'e') s.lines.push(l); });
      if (redir) {
        const m = s.m, text = cap.join('\n') + (cap.length ? '\n' : '');
        if (redir.file === '/dev/null') { /* discard */ } else {
          const e = m.write(m.resolve(redir.file), text, { append: redir.append });
          if (e) { s.lines.push({ k: 'e', s: `bash: ${redir.file}: ${e}` }); code = 1; }
        }
        stdin = null;
      } else stdin = cap ? cap.join('\n') : null;
    }
  }
  if (!nested) s.code = code;
  return code;
}
// Public entry: runs one line typed by the learner. Returns new lines produced.
export function submit(s, line) {
  const start = s.lines.length;
  const m = s.m;
  s.log.push({ cmd: line, host: m.name, user: m.user, cwd: m.cwd, i: s.log.length });
  s.hist.push(line);
  const code = execLine(s, line);
  s.log[s.log.length - 1].code = code; s.log[s.log.length - 1].user2 = s.m.user; s.visited.add(s.m.name + ':' + s.m.cwd);
  return s.lines.slice(start);
}

// ---------- helpers ----------
export function flags(args, valued = '') {
  const f = new Set(), rest = []; let end = false;
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (end || a === '-' || !a.startsWith('-')) { rest.push(a); continue; }
    if (a === '--') { end = true; continue; }
    if (a.startsWith('--')) { f.add(a); continue; }
    for (const ch of a.slice(1)) { f.add(ch); if (valued.includes(ch)) { f[ch] = args[++i]; break; } }
  }
  return { f, rest };
}
const noent = (c, p) => c.err(`${c.name}: ${p}: No such file or directory`);
function nodeOrErr(c, p, name = c.name) {
  const abs = c.m.resolve(p), r = c.m.find(abs);
  if (r.denied) { c.err(`${name}: ${p}: Permission denied`); return null; }
  if (!r.node) { c.err(`${name}: ${p}: No such file or directory`); return null; }
  return { n: r.node, abs };
}
const sortNames = o => Object.keys(o).sort((a, b) => a.replace(/^\./, '').toLowerCase().localeCompare(b.replace(/^\./, '').toLowerCase()));
export function glob(m, pat) { // single-level glob in cwd/dir
  if (!/[*?]/.test(pat)) return [pat];
  const i = pat.lastIndexOf('/'), dir = i >= 0 ? pat.slice(0, i + 1) : '', base = pat.slice(i + 1);
  const d = m.get(m.resolve(dir || '.')); if (!d || d.t !== 'd') return [pat];
  const re = new RegExp('^' + base.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.') + '$');
  const r = Object.keys(d.c).filter(n => re.test(n) && (base.startsWith('.') || !n.startsWith('.'))).sort().map(n => dir + n);
  return r.length ? r : [pat];
}
const expandGlobs = (m, args) => args.flatMap(a => glob(m, a));

// ---------- basic commands ----------
reg('pwd', c => c.out(c.m.cwd));
reg('cd', c => {
  const t = c.argv[0] === '-' ? (c.m.env.OLDPWD || c.m.cwd) : (c.argv[0] ?? '~'); const abs = c.m.resolve(t); const r = c.m.find(abs);
  if (r.denied) { c.err(`bash: cd: ${t}: Permission denied`); return 1; }
  if (!r.node) { c.err(`bash: cd: ${t}: No such file or directory`); return 1; }
  if (r.node.t !== 'd') { c.err(`bash: cd: ${t}: Not a directory`); return 1; }
  if (!c.m.perm(r.node, X)) { c.err(`bash: cd: ${t}: Permission denied`); return 1; }
  c.m.env.OLDPWD = c.m.cwd; c.m.cwd = abs; c.m.env.PWD = abs;
});
reg('ls', c => {
  const { f, rest } = flags(c.argv); const targets = rest.length ? expandGlobs(c.m, rest) : ['.']; let code = 0; const multi = targets.length > 1;
  targets.forEach((t, idx) => {
    const abs = c.m.resolve(t), r = c.m.find(abs);
    if (r.denied || (r.node && r.node.t === 'd' && !c.m.perm(r.node, R))) { c.err(`ls: cannot open directory '${t}': Permission denied`); code = 2; return; }
    if (!r.node) { c.err(`ls: cannot access '${t}': No such file or directory`); code = 2; return; }
    if (multi && r.node.t === 'd') { if (idx) c.out(''); c.out(t + ':'); }
    let entries = r.node.t === 'd' ? sortNames(r.node.c).filter(n => f.has('a') || !n.startsWith('.')).map(n => [n, r.node.c[n]]) : [[t, r.node]];
    if (f.has('a') && r.node.t === 'd') entries = [['.', r.node], ['..', r.node], ...entries];
    if (f.has('l')) {
      if (r.node.t === 'd') c.out('total ' + entries.length * 4);
      const w = String(Math.max(...entries.map(([, n]) => nodeSize(n)).concat([1]))).length;
      for (const [n, nd] of entries) { const sz = f.has('h') ? hsize(nodeSize(nd)) : String(nodeSize(nd)); c.out(`${modeStr(nd)} ${nd.t === 'd' ? 2 : 1} ${nd.o.padEnd(7)} ${nd.g.padEnd(7)} ${sz.padStart(w)} Dec 15 09:30 ${n}`); }
    } else if (entries.length) c.out(entries.map(([n, nd]) => n + (nd.t === 'd' && f.has('F') ? '/' : '')).join('  '));
  });
  return code;
});
reg('cat', c => {
  if (!c.argv.length) { if (c.stdin != null) c.out(c.stdin); return; }
  let code = 0;
  for (const p of expandGlobs(c.m, c.argv)) {
    const r = nodeOrErr(c, p); if (!r) { code = 1; continue; }
    if (r.n.t === 'd') { c.err(`cat: ${p}: Is a directory`); code = 1; continue; }
    if (!c.m.perm(r.n, R)) { c.err(`cat: ${p}: Permission denied`); code = 1; continue; }
    c.out(r.n.s.replace(/\n$/, ''));
  }
  return code;
});
reg('echo', c => { let a = c.argv; let nl = true; if (a[0] === '-n') { nl = false; a = a.slice(1); } c.out(a.join(' ')); });
reg('printf', c => c.out((c.argv[0] || '').replace(/\\n/g, '\n').replace(/%s/g, c.argv[1] || '')));
reg('mkdir', c => {
  const { f, rest } = flags(c.argv); let code = 0;
  if (!rest.length) { c.err('mkdir: missing operand'); return 1; }
  for (const p of rest) {
    const abs = c.m.resolve(p), [pa, name] = c.m.split(abs);
    if (f.has('p')) { let n = c.m.fs, path = ''; for (const sgm of abs.split('/').filter(Boolean)) { if (!n.c[sgm]) { if (!c.m.perm(n, W)) { c.err(`mkdir: cannot create directory '${p}': Permission denied`); code = 1; break; } const g = (c.m.users[c.m.user] || {}).g || c.m.user; n.c[sgm] = D(c.m.user, g, 0o755); } n = n.c[sgm]; } continue; }
    const r = c.m.find(pa);
    if (!r.node) { c.err(`mkdir: cannot create directory '${p}': No such file or directory`); code = 1; continue; }
    if (r.node.c[name]) { c.err(`mkdir: cannot create directory '${p}': File exists`); code = 1; continue; }
    if (!c.m.perm(r.node, W)) { c.err(`mkdir: cannot create directory '${p}': Permission denied`); code = 1; continue; }
    const g = (c.m.users[c.m.user] || {}).g || c.m.user; r.node.c[name] = D(c.m.user, g, 0o755);
  }
  return code;
});
reg('touch', c => {
  let code = 0; if (!c.argv.length) { c.err('touch: missing file operand'); return 1; }
  for (const p of c.argv) { const abs = c.m.resolve(p); if (c.m.get(abs)) continue; const e = c.m.write(abs, ''); if (e) { c.err(`touch: cannot touch '${p}': ${e}`); code = 1; } }
  return code;
});
function copyNode(n) { return JSON.parse(JSON.stringify(n)); }
function transfer(c, move) {
  const { f, rest } = flags(c.argv); const name = move ? 'mv' : 'cp';
  if (rest.length < 2) { c.err(`${name}: missing destination file operand after '${rest[0] || ''}'`); return 1; }
  const dst = rest[rest.length - 1], srcs = expandGlobs(c.m, rest.slice(0, -1)); let code = 0;
  const dabs = c.m.resolve(dst), dnode = c.m.get(dabs);
  if (srcs.length > 1 && !(dnode && dnode.t === 'd')) { c.err(`${name}: target '${dst}' is not a directory`); return 1; }
  for (const sp of srcs) {
    const r = nodeOrErr(c, sp, name); if (!r) { code = 1; continue; }
    if (r.n.t === 'd' && !move && !f.has('r') && !f.has('R')) { c.err(`cp: -r not specified; omitting directory '${sp}'`); code = 1; continue; }
    if (!c.m.perm(r.n, R)) { c.err(`${name}: cannot open '${sp}' for reading: Permission denied`); code = 1; continue; }
    let target = dabs; if (dnode && dnode.t === 'd') target = dabs + '/' + c.m.split(r.abs)[1]; if (target === r.abs) { c.err(`${name}: '${sp}' and '${dst}' are the same file`); code = 1; continue; }
    const [tp, tn] = c.m.split(target.replace(/\/+/g, '/')); const pr = c.m.find(tp);
    if (!pr.node || pr.node.t !== 'd') { c.err(`${name}: cannot create regular file '${dst}': No such file or directory`); code = 1; continue; }
    if (!c.m.perm(pr.node, W)) { c.err(`${name}: cannot create regular file '${dst}': Permission denied`); code = 1; continue; }
    const nn = copyNode(r.n); if (!move) { nn.o = c.m.user; nn.g = (c.m.users[c.m.user] || {}).g || c.m.user; }
    pr.node.c[tn] = nn;
    if (move) { const [sp2, sn] = c.m.split(r.abs); const spn = c.m.get(sp2); if (spn && spn.c[sn] && r.abs !== target) delete spn.c[sn]; }
  }
  return code;
}
reg('cp', c => transfer(c, false)); reg('mv', c => transfer(c, true));
reg('rm rmdir', c => {
  const { f, rest } = flags(c.argv); let code = 0; if (!rest.length) { c.err('rm: missing operand'); return 1; }
  for (const p of expandGlobs(c.m, rest)) {
    const abs = c.m.resolve(p);
    if (abs === '/' || abs === c.m.home()) { c.err(`rm: it is dangerous to operate recursively on '${p}'  (simulation blocks this)`); code = 1; continue; }
    const r = c.m.find(abs); if (!r.node) { if (!f.has('f')) { c.err(`rm: cannot remove '${p}': No such file or directory`); code = 1; } continue; }
    if (r.node.t === 'd' && !f.has('r') && !f.has('R') && c.name === 'rm') { c.err(`rm: cannot remove '${p}': Is a directory`); code = 1; continue; }
    const [pa, nm] = c.m.split(abs); const pn = c.m.get(pa);
    if (!c.m.perm(pn, W)) { c.err(`rm: cannot remove '${p}': Permission denied`); code = 1; continue; }
    delete pn.c[nm];
  }
  return code;
});
function parseMode(spec, cur, isDir) {
  if (/^[0-7]{3,4}$/.test(spec)) return parseInt(spec, 8);
  let m = cur;
  for (const part of spec.split(',')) {
    const mm = /^([ugoa]*)([+\-=])([rwxX]*)$/.exec(part); if (!mm) return null;
    const who = mm[1] || 'a'; let bits = 0; for (const ch of mm[3]) bits |= ch === 'r' ? 4 : ch === 'w' ? 2 : 1;
    for (const [w, sh] of [['u', 6], ['g', 3], ['o', 0]]) {
      if (!(who.includes('a') || who.includes(w))) continue;
      if (mm[2] === '+') m |= bits << sh; else if (mm[2] === '-') m &= ~(bits << sh); else m = (m & ~(7 << sh)) | (bits << sh);
    }
  }
  return m;
}
reg('chmod', c => {
  const args = c.argv.filter(a => a !== '-R'); const rec = c.argv.includes('-R');
  if (args.length < 2) { c.err('chmod: missing operand'); return 1; }
  const spec = args[0]; let code = 0;
  const apply = (n, abs, p) => { const nm = parseMode(spec, n.m, n.t === 'd'); if (nm === null) { c.err(`chmod: invalid mode: '${spec}'`); return false; } if (c.m.user !== 'root' && n.o !== c.m.user) { c.err(`chmod: changing permissions of '${p}': Operation not permitted`); code = 1; return true; } n.m = nm; return true; };
  const walk = (n, abs, p) => { if (!apply(n, abs, p)) return false; if (rec && n.t === 'd') for (const k of Object.keys(n.c)) walk(n.c[k], abs + '/' + k, p + '/' + k); return true; };
  for (const p of expandGlobs(c.m, args.slice(1))) { const r = nodeOrErr(c, p, 'chmod'); if (!r) { code = 1; continue; } if (!walk(r.n, r.abs, p)) return 1; }
  return code;
});
reg('chown', c => {
  const { rest } = flags(c.argv); const rec = c.argv.includes('-R'); if (rest.length < 2) { c.err('chown: missing operand'); return 1; }
  const [o, g] = rest[0].split(':'); let code = 0;
  if (o && !c.m.users[o] && !/^\d+$/.test(o)) { c.err(`chown: invalid user: '${rest[0]}'`); return 1; }
  const walk = n => { if (o) n.o = o; if (g) n.g = g; if (rec && n.t === 'd') Object.values(n.c).forEach(walk); };
  for (const p of expandGlobs(c.m, rest.slice(1))) { const r = nodeOrErr(c, p, 'chown'); if (!r) { code = 1; continue; } if (c.m.user !== 'root') { c.err(`chown: changing ownership of '${p}': Operation not permitted`); code = 1; continue; } walk(r.n); }
  return code;
});
reg('whoami', c => c.out(c.m.user));
reg('hostname', c => c.out(c.m.hostname));
reg('id', c => {
  const u = c.argv[0] || c.m.user, us = c.m.users[u]; if (!us) { c.err(`id: '${u}': no such user`); return 1; }
  const gid = us.groups.indexOf(us.g); c.out(`uid=${us.uid}(${u}) gid=${us.uid}(${us.g}) groups=${us.groups.map((g, i) => `${1000 + hash(g) % 50}(${g})`).join(',')}`);
});
reg('groups', c => { const u = c.argv[0] || c.m.user; const us = c.m.users[u]; if (!us) { c.err(`groups: '${u}': no such user`); return 1; } c.out((c.argv[0] ? u + ' : ' : '') + us.groups.join(' ')); });
reg('uname', c => c.out(c.argv.includes('-a') ? `Linux ${c.m.hostname} 6.8.0-45-generic #45-Ubuntu SMP PREEMPT_DYNAMIC x86_64 x86_64 x86_64 GNU/Linux` : 'Linux'));
reg('env printenv', c => {
  if (c.name === 'printenv' && c.argv[0]) { const v = c.m.env[c.argv[0]]; if (v === undefined) return 1; c.out(v); return; }
  c.m.syncEnv(); Object.keys(c.m.env).sort().forEach(k => c.out(`${k}=${c.m.env[k]}`));
});
reg('export', c => { for (const a of c.argv) { const i = a.indexOf('='); if (i > 0) c.m.env[a.slice(0, i)] = a.slice(i + 1); } });
reg('unset', c => { c.argv.forEach(a => delete c.m.env[a]); });
reg('which', c => { for (const a of c.argv) { if (cmds[a]) c.out('/usr/bin/' + a); else return 1; } });
reg('date', c => c.out('Tue Dec 15 10:42:07 UTC 2026'));
reg('uptime', c => c.out(' 10:42:07 up 12 days,  3:11,  1 user,  load average: 0.08, 0.04, 0.01'));
reg('sleep clear', () => 0);
reg('history', c => c.s.hist.forEach((h, i) => c.out(String(i + 1).padStart(5) + '  ' + h)));
reg('head tail', c => {
  const { f, rest } = flags(c.argv, 'n'); let n = parseInt(f.n || (c.argv.find(a => /^-\d+$/.test(a)) || '').slice(1) || 10);
  const get = () => { if (rest.length) { const r = nodeOrErr(c, rest[0]); if (!r) return null; if (!c.m.perm(r.n, R)) { c.err(`${c.name}: cannot open '${rest[0]}' for reading: Permission denied`); return null; } return r.n.s; } return c.stdin || ''; };
  const t = get(); if (t === null) return 1; const ls = t.replace(/\n$/, '').split('\n'); c.out((c.name === 'head' ? ls.slice(0, n) : ls.slice(-n)).join('\n'));
});
reg('wc', c => {
  const { f, rest } = flags(c.argv); const t = rest.length ? (nodeOrErr(c, rest[0]) || { n: { s: '' } }).n.s : (c.stdin || '');
  const l = t ? t.replace(/\n$/, '').split('\n').length : 0; c.out(f.has('l') ? String(l) : `${l} ${t.split(/\s+/).filter(Boolean).length} ${t.length}`);
});
reg('sort', c => { const t = (c.stdin || '').replace(/\n$/, '').split('\n').sort(); c.out(c.argv.includes('-r') ? t.reverse().join('\n') : t.join('\n')); });
reg('grep', c => {
  const { f, rest } = flags(c.argv); if (!rest.length) { c.err('Usage: grep [OPTION]... PATTERNS [FILE]...'); return 2; }
  let re; try { re = new RegExp(rest[0], f.has('i') ? 'i' : ''); } catch { re = new RegExp(rest[0].replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), f.has('i') ? 'i' : ''); }
  const files = expandGlobs(c.m, rest.slice(1)); let found = 0;
  const scan = (text, label) => { text.replace(/\n$/, '').split('\n').forEach((ln, i) => { if (re.test(ln) !== f.has('v')) { found++; if (!f.has('c')) c.out((label ? label + ':' : '') + (f.has('n') ? (i + 1) + ':' : '') + ln); } }); };
  const walk = (n, path) => { if (n.t === 'f') { if (c.m.perm(n, R)) scan(n.s, path); } else Object.keys(n.c).sort().forEach(k => walk(n.c[k], path + '/' + k)); };
  if (!files.length) scan(c.stdin || '', '');
  else for (const p of files) { const r = nodeOrErr(c, p, 'grep'); if (!r) continue; if (r.n.t === 'd') { if (f.has('r')) walk(r.n, p); else c.err(`grep: ${p}: Is a directory`); } else if (!c.m.perm(r.n, R)) c.err(`grep: ${p}: Permission denied`); else scan(r.n.s, files.length > 1 ? p : ''); }
  if (f.has('c')) c.out(String(found));
  return found ? 0 : 1;
});
reg('tree', c => {
  const { f, rest } = flags(c.argv); const r = nodeOrErr(c, rest[0] || '.'); if (!r) return 1; c.out(rest[0] || '.'); let d = 0, fl = 0;
  const walk = (n, pre) => { const k = sortNames(n.c).filter(x => f.has('a') || !x.startsWith('.')); k.forEach((name, i) => { const last = i === k.length - 1, ch = n.c[name]; c.out(pre + (last ? '└── ' : '├── ') + name); if (ch.t === 'd') { d++; walk(ch, pre + (last ? '    ' : '│   ')); } else fl++; }); };
  if (r.n.t === 'd') walk(r.n, ''); c.out(`\n${d} directories, ${fl} files`);
});
reg('find', c => {
  const a = c.argv; const start = a[0] && !a[0].startsWith('-') ? a[0] : '.'; const ni = a.indexOf('-name'), ti = a.indexOf('-type');
  const re = ni >= 0 ? new RegExp('^' + a[ni + 1].replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.') + '$') : null; const ty = ti >= 0 ? a[ti + 1] : null;
  const r = nodeOrErr(c, start, 'find'); if (!r) return 1;
  const walk = (n, p) => { const nm = p.split('/').pop(); if ((!re || re.test(nm)) && (!ty || (ty === 'd') === (n.t === 'd'))) c.out(p); if (n.t === 'd') Object.keys(n.c).sort().forEach(k => { if (c.m.perm(n, R)) walk(n.c[k], p.replace(/\/$/, '') + '/' + k); }); };
  walk(r.n, start);
});
reg('df', c => {
  const d = c.m.disk, avail = Math.max(0, d.size - d.used), pct = Math.round(d.used / d.size * 100);
  c.out('Filesystem      Size  Used Avail Use% Mounted on'); c.out(`/dev/vda1       ${(d.size + 'G').padStart(4)}  ${(d.used.toFixed(1) + 'G').padStart(4)} ${(avail.toFixed(1) + 'G').padStart(5)} ${(pct + '%').padStart(4)} /`); c.out('tmpfs           982M     0  982M   0% /dev/shm');
});
reg('du', c => {
  const { f, rest } = flags(c.argv); for (const p of (rest.length ? rest : ['.'])) { const r = nodeOrErr(c, p, 'du'); if (!r) continue; c.out(`${c.m.du[r.abs] || hsize(Math.max(4096, treeBytes(r.n)))}\t${p}`); }
});
reg('free', c => { const t = c.m.mem.total, u = c.m.mem.used; c.out('               total        used        free      shared  buff/cache   available'); c.out(`Mem:       ${String(t * 1024).padStart(10)}  ${String(u * 1024).padStart(10)}  ${String((t - u - 500) * 1024).padStart(10)}      1024  ${String(500 * 1024).padStart(10)}  ${String((t - u) * 1024).padStart(10)}`); c.out('Swap:               0           0           0'); });
function procRows(m) {
  const rows = m.procs.map(p => ({ ...p }));
  for (const ct of m.docker.containers) if (ct.status === 'running') rows.push({ user: 'root', pid: 2000 + (hash(ct.id) % 900), cpu: ct.cpu || 0.3, mem: ct.memPct || 1.2, cmd: ct.cmd || ct.image });
  return rows;
}
reg('ps', c => {
  const aux = c.argv.join('').includes('aux') || c.argv.join('').includes('ef');
  if (!aux) { c.out('    PID TTY          TIME CMD'); c.out('   1801 pts/0    00:00:00 bash'); c.out('   1944 pts/0    00:00:00 ps'); return; }
  c.out('USER         PID %CPU %MEM COMMAND'); procRows(c.m).forEach(p => c.out(`${p.user.padEnd(10)} ${String(p.pid).padStart(5)} ${String(p.cpu.toFixed(1)).padStart(4)} ${String(p.mem.toFixed(1)).padStart(4)} ${p.cmd}`));
});
reg('top', c => {
  c.out('top - 10:42:07 up 12 days,  3:11,  1 user,  load average: ' + (procRows(c.m).some(p => p.cpu > 50) ? '1.92, 1.85, 1.60' : '0.08, 0.04, 0.01')); c.out(`MiB Mem : ${c.m.mem.total}.0 total, ${c.m.mem.total - c.m.mem.used}.0 free, ${c.m.mem.used}.0 used`); c.out('');
  c.out('    PID USER      %CPU  %MEM COMMAND'); procRows(c.m).sort((a, b) => b.cpu - a.cpu).slice(0, 8).forEach(p => c.out(`${String(p.pid).padStart(7)} ${p.user.padEnd(9)} ${p.cpu.toFixed(1).padStart(5)} ${p.mem.toFixed(1).padStart(5)} ${p.cmd}`)); c.note('(simulated snapshot; real top refreshes live, press q to quit)');
});
reg('kill', c => {
  const pid = parseInt(c.argv.filter(a => !a.startsWith('-')).pop()); const i = c.m.procs.findIndex(p => p.pid === pid);
  if (i < 0) { c.err(`bash: kill: (${pid}) - No such process`); return 1; }
  if (c.m.user !== 'root' && c.m.procs[i].user !== c.m.user) { c.err(`bash: kill: (${pid}) - Operation not permitted`); return 1; } c.m.procs.splice(i, 1);
});
reg('sudo', c => {
  const m = c.m; const u = m.users[m.user];
  if (!c.argv.length) { c.err('usage: sudo command'); return 1; }
  if (m.user !== 'root' && !(u && (u.groups.includes('sudo')))) { c.err(`${m.user} is not in the sudoers file.`); c.note('Only users in the "sudo" group may use sudo. Ask the server owner for access; do not work around it.'); return 1; }
  if (['-i', '-s', 'su'].includes(c.argv[0])) { c.err('This simulation does not provide a root shell. Prefix each command with sudo instead; that is also the safer habit.'); return 1; }
  const prev = m.user; m.user = 'root'; m.env.USER = 'root'; let r; try { r = runArgv(c.s, c.argv, c.stdin, c.cap); } finally { m.user = prev; m.env.USER = prev; } return r;
});
reg('adduser useradd', c => {
  const { rest } = flags(c.argv, 'sgGm'); const n = rest[0]; if (c.m.user !== 'root') { c.err(`${c.name}: Only root may add a user or group to the system.`); return 1; }
  if (!n) { c.err('adduser: Specify a username.'); return 1; } if (c.m.users[n]) { c.err(`adduser: The user '${n}' already exists.`); return 1; }
  const uid = 1000 + Object.keys(c.m.users).length; c.m.users[n] = { uid, g: n, home: '/home/' + n, groups: [n] }; c.m.mkdirp('/home/' + n, n, n, 0o750);
  c.m.put('/etc/passwd', c.m.get('/etc/passwd').s + `${n}:x:${uid}:${uid}:,,,:/home/${n}:/bin/bash\n`);
  c.out(`Adding user \`${n}' ...`); c.out(`Creating home directory \`/home/${n}' ...`); c.note('Simulation skips the interactive password prompt. On a real server, prefer key-only login and never reuse a password.');
});
reg('usermod', c => {
  const i = c.argv.findIndex(a => a.includes('G')), g = c.argv[i + 1], u = c.argv[c.argv.length - 1];
  if (c.m.user !== 'root') { c.err('usermod: Permission denied.'); c.err('usermod: cannot lock /etc/passwd; try again later.'); return 1; }
  if (!c.m.users[u]) { c.err(`usermod: user '${u}' does not exist`); return 1; }
  if (i < 0 || !g) { c.err('Usage: usermod -aG GROUP USER'); return 1; }
  if (!c.argv.some(a => /^-\w*a/.test(a))) c.note('Careful: -G without -a REPLACES all supplementary groups. Use -aG to append.');
  if (!c.m.users[u].groups.includes(g)) c.m.users[u].groups.push(g); c.note(`${u} must log out and back in before the new group applies on a real system.`);
});
reg('nano vi vim edit', c => {
  const p = c.argv.find(a => !a.startsWith('-')); if (!p) { c.err(`${c.name}: give a file name, e.g. nano notes.txt`); return 1; }
  const abs = c.m.resolve(p), r = c.m.find(abs);
  if (r.node && r.node.t === 'd') { c.err(`${c.name}: ${p} is a directory`); return 1; }
  if (r.node && !c.m.perm(r.node, R)) { c.err(`${c.name}: ${p}: Permission denied`); return 1; }
  if (!r.node) { const pr = c.m.find(c.m.split(abs)[0]); if (!pr.node) { c.err(`${c.name}: ${p}: No such directory`); return 1; } }
  c.edit(abs, r.node ? r.node.s : '', !!r.node); c.note('(simulated editor: Save to write the file, Cancel to discard)');
});
reg('bash sh', c => { c.err('Nested shells are not part of this simulation. Run commands directly.'); return 1; });
reg('help', c => { c.out('DeployLab simulated shell. Commands include:'); c.out(Object.keys(cmds).filter(k => !['clear'].includes(k)).sort().join('  ')); c.note('Simulated Linux/Docker only. Nothing here runs on your computer. See the Command Reference page for explanations.'); });
