// Compose file validation + exercise checks. Pure logic; nothing is executed.
import { parseYaml } from './yaml.js';
export const RESTART = ['no', 'always', 'on-failure', 'unless-stopped'];
const arr = v => Array.isArray(v) ? v : v == null ? [] : [v];
export const envOf = s => { const e = s.environment; if (!e) return {}; if (Array.isArray(e)) return Object.fromEntries(e.map(x => { const i = String(x).indexOf('='); return i < 0 ? [x, null] : [x.slice(0, i), String(x).slice(i + 1)]; })); return e; };
export function parseCompose(text) { try { return { doc: parseYaml(text) }; } catch (e) { return { error: { line: e.line, msg: e.message } }; } }
export function validateCompose(text) {
  const out = { errors: [], warnings: [], tips: [], doc: null }; const E = m => out.errors.push(m), Wn = m => out.warnings.push(m), T = m => out.tips.push(m);
  const p = parseCompose(text); if (p.error) { E(`YAML syntax error${p.error.line ? ' (line ' + p.error.line + ')' : ''}: ${p.error.msg}`); return out; }
  const d = p.doc; out.doc = d; if (!d || typeof d !== 'object' || Array.isArray(d)) { E('The file must be a mapping with a top-level "services:" key.'); return out; }
  if ('version' in d) Wn('The top-level "version:" key is obsolete in the Compose Specification. Docker Compose v2 ignores it (and prints a warning). Remove it.');
  const top = ['name', 'services', 'networks', 'volumes', 'secrets', 'configs', 'include', 'version', 'models']; Object.keys(d).forEach(k => { if (!top.includes(k) && !k.startsWith('x-')) E(`Unknown top-level key "${k}". Valid keys: services, networks, volumes, secrets, configs, name.`); });
  const svcs = d.services; if (!svcs || typeof svcs !== 'object' || !Object.keys(svcs).length) { E('No services defined. Add a "services:" mapping with at least one service.'); return out; }
  const names = Object.keys(svcs), declV = Object.keys(d.volumes || {}), declN = Object.keys(d.networks || {});
  const known = ['image', 'build', 'command', 'entrypoint', 'ports', 'expose', 'environment', 'env_file', 'volumes', 'networks', 'depends_on', 'restart', 'healthcheck', 'deploy', 'mem_limit', 'cpus', 'container_name', 'user', 'working_dir', 'labels', 'secrets', 'configs', 'logging', 'init', 'stop_grace_period', 'read_only', 'cap_drop', 'cap_add', 'security_opt', 'tmpfs', 'extra_hosts', 'hostname', 'platform', 'pull_policy', 'profiles', 'mem_reservation', 'pids_limit', 'tty', 'stdin_open', 'dns', 'privileged', 'network_mode', 'sysctls', 'ulimits', 'stop_signal', 'extends'];
  for (const [n, s] of Object.entries(svcs)) {
    if (!s || typeof s !== 'object') { E(`Service "${n}" must be a mapping (image:, ports:, ...).`); continue; }
    if (!s.image && !s.build) E(`Service "${n}" needs "image:" or "build:".`);
    Object.keys(s).forEach(k => { if (!known.includes(k) && !k.startsWith('x-')) E(`Service "${n}": unknown option "${k}". Check spelling in the Compose file reference.`); });
    if (typeof s.image === 'string') { const tag = s.image.split('/').pop().split(':')[1]; if (!tag && !s.image.includes('@')) Wn(`Service "${n}": image "${s.image}" has no tag (means :latest). Pin a version.`); else if (tag === 'latest') Wn(`Service "${n}": image uses :latest. Pin a version.`); }
    arr(s.ports).forEach(pt => { const str = typeof pt === 'object' ? `${pt.published}:${pt.target}` : String(pt); if (typeof pt === 'object') return; if (!/^(\[?[\d.:a-f]+\]?:)?(\d+(-\d+)?:)?\d+(-\d+)?(\/(tcp|udp))?$/i.test(str)) E(`Service "${n}": port mapping "${str}" is not valid. Use "HOST:CONTAINER", e.g. "127.0.0.1:8000:8000".`); else if (/^\d+:\d+/.test(str)) Wn(`Service "${n}": "${str}" publishes on ALL interfaces (0.0.0.0). If a reverse proxy on the same host is the only client, bind to loopback: "127.0.0.1:${str}".`); if (/^(\d+:)?(5432|3306|6379|27017)(\/|$)/.test(str.replace(/^[\d.]+:/, ''))) Wn(`Service "${n}": publishing a database port (${str}) exposes it. Keep databases on the internal network only.`); });
    if (s.restart !== undefined && !RESTART.includes(String(s.restart).replace(/:\d+$/, ''))) E(`Service "${n}": restart "${s.restart}" is invalid. Use one of: ${RESTART.join(', ')}.`);
    if (s.restart === undefined) T(`Service "${n}" has no restart policy. After a reboot or crash it stays down. Consider restart: unless-stopped.`);
    const dep = s.depends_on; if (dep) { (Array.isArray(dep) ? dep : Object.keys(dep)).forEach(x => { if (!names.includes(x)) E(`Service "${n}": depends_on "${x}" is not a defined service.`); }); if (!Array.isArray(dep)) Object.entries(dep).forEach(([k, v]) => { const c = v && v.condition; if (c && !['service_started', 'service_healthy', 'service_completed_successfully'].includes(c)) E(`Service "${n}": depends_on.${k}.condition "${c}" is invalid.`); if (c === 'service_healthy' && !(svcs[k] && svcs[k].healthcheck)) E(`Service "${n}" waits for "${k}" to be healthy, but "${k}" has no healthcheck.`); }); else T(`Service "${n}": the short depends_on form only waits for the container to START, not to be READY. Use the long form with condition: service_healthy.`); }
    arr(s.volumes).forEach(v => { const str = typeof v === 'object' ? `${v.source}:${v.target}` : String(v); const src = str.split(':')[0]; if (typeof v === 'string' && str.includes(':') && !/^[./~$]/.test(src) && !declV.includes(src)) E(`Service "${n}": volume "${src}" is used but not declared under top-level "volumes:".`); });
    arr(s.networks).concat(!Array.isArray(s.networks) && s.networks ? Object.keys(s.networks) : []).forEach(x => { if (typeof x === 'string' && x !== 'default' && !declN.includes(x)) E(`Service "${n}": network "${x}" is not declared under top-level "networks:".`); });
    const env = envOf(s); Object.entries(env).forEach(([k, v]) => { if (/(PASSWORD|SECRET|TOKEN|API_KEY)/i.test(k) && v != null && !/^\$\{/.test(String(v))) Wn(`Service "${n}": ${k} is hard-coded in the file. Use \${${k}} with a .env file (not committed) or env_file / secrets.`); });
    if (s.healthcheck) { const h = s.healthcheck; if (!h.test && !h.disable) E(`Service "${n}": healthcheck needs "test:".`); if (h.test && !Array.isArray(h.test) && typeof h.test !== 'string') E(`Service "${n}": healthcheck.test must be a string or a list like ["CMD", "curl", "-f", "..."].`); if (Array.isArray(h.test) && !['CMD', 'CMD-SHELL', 'NONE'].includes(h.test[0])) E(`Service "${n}": healthcheck.test list must start with CMD, CMD-SHELL or NONE.`); }
    if (s.mem_limit === undefined && !(s.deploy && s.deploy.resources && s.deploy.resources.limits)) T(`Service "${n}" has no memory/CPU limit. On a shared VPS one runaway container can starve the others.`);
    if (s.container_name) T(`Service "${n}": container_name prevents scaling and can collide on shared servers. Usually omit it.`);
  }
  if (d.volumes && typeof d.volumes === 'object') declV.forEach(v => { const used = Object.values(svcs).some(s => s && arr(s.volumes).some(x => String(typeof x === 'object' ? x.source : x).split(':')[0] === v)); if (!used) T(`Volume "${v}" is declared but unused.`); });
  return out;
}
const cond = s => { const dd = s.depends_on; return dd && !Array.isArray(dd) ? Object.values(dd).some(v => v && v.condition === 'service_healthy') : false; };
// Exercise: web + Postgres stack
export const COMPOSE_TASKS = [
  ['Service "web" is built from the current directory (build: .)', d => { const b = d.services.web && d.services.web.build; return b === '.' || (b && b.context === '.'); }],
  ['web publishes 8000 on loopback only: "127.0.0.1:8000:8000"', d => arr(d.services.web && d.services.web.ports).some(p => String(p).startsWith('127.0.0.1:8000:8000'))],
  ['Service "db" uses a pinned postgres image (e.g. postgres:16)', d => { const i = d.services.db && d.services.db.image; return typeof i === 'string' && /^postgres:(?!latest)\S+/.test(i); }],
  ['db stores data in a NAMED volume mounted at /var/lib/postgresql/data and it is declared top-level', d => { const s = d.services.db; return !!s && arr(s.volumes).some(v => /^[a-z][\w-]*:\/var\/lib\/postgresql\/data/.test(String(v)) && d.volumes && String(v).split(':')[0] in d.volumes); }],
  ['db has a healthcheck using pg_isready', d => { const h = d.services.db && d.services.db.healthcheck; return !!h && JSON.stringify(h.test || '').includes('pg_isready'); }],
  ['web waits for db with condition: service_healthy', d => !!d.services.web && cond(d.services.web)],
  ['Both services use restart: unless-stopped', d => ['web', 'db'].every(n => d.services[n] && d.services[n].restart === 'unless-stopped')],
  ['No password is hard-coded (use ${VAR} or env_file)', d => { const s = d.services.db; if (!s) return false; const e = envOf(s); const pw = e.POSTGRES_PASSWORD; return (pw == null && !!s.env_file) || (pw != null && /^\$\{/.test(String(pw))) || (!!s.env_file && pw == null); }],
  ['web has a memory limit (mem_limit or deploy.resources.limits.memory)', d => { const s = d.services.web; return !!s && (s.mem_limit !== undefined || !!(s.deploy && s.deploy.resources && s.deploy.resources.limits && s.deploy.resources.limits.memory)); }],
];
export const COMPOSE_STARTER = `services:
  web:
    build: .
    ports:
      - "8000:8000"
    environment:
      SECRET_KEY: change-me
  db:
    image: postgres
    environment:
      POSTGRES_PASSWORD: example
`;
export const COMPOSE_SOLUTION = `name: flask-demo

services:
  web:
    build: .
    ports:
      - "127.0.0.1:8000:8000"
    env_file: .env
    restart: unless-stopped
    mem_limit: 256m
    depends_on:
      db:
        condition: service_healthy
    volumes:
      - appdata:/data

  db:
    image: postgres:16
    environment:
      POSTGRES_PASSWORD: \${POSTGRES_PASSWORD}
    volumes:
      - pgdata:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U postgres"]
      interval: 5s
      timeout: 3s
      retries: 10
    restart: unless-stopped

volumes:
  appdata:
  pgdata:
`;
export function composeUpOutput(doc, project = 'flask-demo') {
  const L = ['[+] Running (simulated)']; const svcs = Object.keys(doc.services);
  L.push(` ✔ Network ${project}_default   Created`); Object.keys(doc.volumes || {}).forEach(v => L.push(` ✔ Volume "${project}_${v}"   Created`));
  const order = [], seen = new Set(); const visit = n => { if (seen.has(n)) return; seen.add(n); const dp = doc.services[n].depends_on; (Array.isArray(dp) ? dp : Object.keys(dp || {})).forEach(visit); order.push(n); }; svcs.forEach(visit);
  order.forEach(n => { const s = doc.services[n]; L.push(` ✔ Container ${project}-${n}-1   Started${s.healthcheck ? ' → Healthy' : ''}`); });
  return L;
}
