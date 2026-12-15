// DeployLab application shell: routing, views, search, theme, progress. Static, client-side only.
import { MODULES, LESSONS, lessonById, lessonIndex, finalQuestions, totalQuestions } from './content/index.js';
import { COMMANDS, CATEGORIES } from './content/commands.js';
import { DIAGRAMS, diagramById, renderDiagram } from './diagrams.js';
import { LABS, labById } from './sim/labs.js';
import { LabTerminal } from './terminal.js';
import { validateDockerfile, simulateBuild, GOOD_DOCKERFILE, BAD_DOCKERFILE, MULTISTAGE, CHALLENGE, FLASK_FILES } from './dockerfile.js';
import { validateCompose, COMPOSE_STARTER, COMPOSE_SOLUTION, COMPOSE_TASKS, composeUpOutput } from './compose.js';
import * as store from './store.js';
import { featuredHtml } from './featured.js';
export const VERSION = 'v0.9 Preview';

const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const view = $('#view');
const SANDBOX = [{ id: 'sandbox', title: 'Free practice: your laptop', env: 'std', goals: [] }, { id: 'sandbox-vps', title: 'Free practice: the practice server', env: 'std', start: 'vps', goals: [] }];
const GUIDED = LABS.filter(l => !l.id.startsWith('t-')), TROUBLE = LABS.filter(l => l.id.startsWith('t-'));
let term = null, cleanup = [];
const st = () => store.get();
const labDone = id => !!store.labState(id).done;

// ---------- theme & layout ----------
function applyTheme() { const t = st().theme; const dark = t === 'dark' || (t === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches); document.documentElement.dataset.theme = dark ? 'dark' : 'light'; const b = $('#theme'); if (b) { b.textContent = dark ? '☀️' : '🌙'; b.setAttribute('aria-label', dark ? 'Switch to light theme' : 'Switch to dark theme'); b.title = b.getAttribute('aria-label'); } }
$('#theme').onclick = () => { const dark = document.documentElement.dataset.theme === 'dark'; store.update(s => { s.theme = dark ? 'light' : 'dark'; }); applyTheme(); };
matchMedia('(prefers-color-scheme: dark)').addEventListener && matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme);
function setNav(open) { document.body.classList.toggle('nav-open', open); $('#menu').setAttribute('aria-expanded', String(open)); }
$('#menu').onclick = () => { if (matchMedia('(max-width: 900px)').matches) setNav(!document.body.classList.contains('nav-open')); else { const c = document.body.classList.toggle('side-collapsed'); store.update(s => { s.sidebar = !c; }); $('#menu').setAttribute('aria-expanded', String(!c)); } };
$('#scrim').onclick = () => setNav(false);
document.addEventListener('keydown', e => { if (e.key === 'Escape') { setNav(false); closeSearch(); } if (e.key === '/' && !/input|textarea|select/i.test(document.activeElement.tagName)) { e.preventDefault(); $('#q').focus(); } });
if (!st().sidebar) document.body.classList.add('side-collapsed');

// ---------- progress helpers ----------
const lessonsDone = () => LESSONS.filter(l => st().done[l.id]).length;
const labsDone = () => LABS.filter(l => labDone(l.id)).length;
const modPct = m => Math.round(m.lessons.filter(l => st().done[l.id]).length / m.lessons.length * 100);
const overallPct = () => Math.round(((lessonsDone() + labsDone()) / (LESSONS.length + LABS.length)) * 100);
function nextLesson() { return LESSONS.find(l => !st().done[l.id]) || null; }

function renderNav() {
  const cur = location.hash;
  const link = (h, t, ic) => `<a href="${h}" class="${cur === h ? 'cur' : ''}"><span class="ic" aria-hidden="true">${ic}</span>${t}</a>`;
  $('#nav').innerHTML = `${link('#/', 'Dashboard', '🏠')}${link('#/roadmap', 'Course roadmap', '🗺️')}<div class="grp">Lessons</div>` +
    MODULES.map(m => `<details ${cur.startsWith('#/lesson/' + m.id + '.') ? 'open' : ''}><summary><span>${m.icon} ${m.id}. ${esc(m.title)}</span><small>${modPct(m)}%</small></summary>${m.lessons.map(l => `<a class="les ${cur === '#/lesson/' + l.id ? 'cur' : ''}" href="#/lesson/${l.id}"><span class="chk ${st().done[l.id] ? 'on' : ''}" aria-hidden="true">${st().done[l.id] ? '✔' : '○'}</span>${l.id} ${esc(l.title)}</a>`).join('')}</details>`).join('') +
    `<div class="grp">Practice</div>${link('#/labs', 'Practice laboratories', '⌨️')}${link('#/dockerfile', 'Dockerfile editor', '📦')}${link('#/compose', 'Compose exercise', '🧩')}${link('#/diagrams', 'Interactive diagrams', '🔀')}<div class="grp">Reference</div>${link('#/commands', 'Command reference', '📖')}${link('#/notes', 'My notes & progress', '📝')}${link('#/assessment', 'Final assessment', '🏁')}${link('#/safety', 'Safety & limitations', '🛡️')}`;
  $('#overall').style.width = overallPct() + '%'; $('#overall-t').textContent = overallPct() + '% complete';
}
store.subscribe(() => renderNav());

// ---------- code blocks ----------
const LANG = { bash: ['Linux shell', 'lin'], powershell: ['Windows PowerShell', 'win'], dockerfile: ['Dockerfile', 'doc'], yaml: ['Compose YAML', 'doc'], python: ['Python', 'doc'], nginx: ['Nginx config', 'doc'], caddy: ['Caddyfile', 'doc'], text: ['Text', 'doc'] };
function enhance(root) {
  $$('pre[data-lang]', root).forEach(pre => { if (pre.parentElement.classList.contains('code')) return; const l = LANG[pre.dataset.lang] || [pre.dataset.lang, 'doc']; const w = document.createElement('div'); w.className = 'code'; pre.replaceWith(w); const hd = document.createElement('div'); hd.className = 'code-h'; hd.innerHTML = `<span class="tag ${l[1]}">${l[0]}</span><button type="button" class="btn sm" aria-label="Copy code">Copy</button>`; w.append(hd, pre); hd.querySelector('button').onclick = e => { navigator.clipboard && navigator.clipboard.writeText(pre.textContent).then(() => { e.target.textContent = 'Copied'; setTimeout(() => e.target.textContent = 'Copy', 1500); }); }; });
  $$('table', root).forEach(t => { if (t.parentElement.classList.contains('tbl')) return; const w = document.createElement('div'); w.className = 'tbl'; t.replaceWith(w); w.appendChild(t); });
}

// ---------- quiz widget ----------
function quizWidget(box, qs, { onDone, saved } = {}) {
  let answered = 0, correct = 0; box.innerHTML = '';
  qs.forEach((q, qi) => {
    const c = document.createElement('div'); c.className = 'q'; c.innerHTML = `<p class="qt"><strong>${qi + 1}.</strong> ${esc(q.q)}</p><div class="opts" role="group" aria-label="Question ${qi + 1}">${q.o.map((o, oi) => `<button type="button" class="opt" data-o="${oi}">${esc(o)}</button>`).join('')}</div><p class="why" hidden></p>`;
    c.querySelectorAll('.opt').forEach(b => b.onclick = () => { if (c.dataset.done) return; c.dataset.done = '1'; const oi = +b.dataset.o; answered++; const ok = oi === q.a; if (ok) correct++; b.classList.add(ok ? 'right' : 'wrong'); if (!ok) c.querySelector(`.opt[data-o="${q.a}"]`).classList.add('right'); c.querySelectorAll('.opt').forEach(x => x.disabled = true); const w = c.querySelector('.why'); w.hidden = false; w.innerHTML = `<strong>${ok ? 'Correct.' : 'Not quite.'}</strong> ${esc(q.why)}`; if (answered === qs.length) { const r = document.createElement('p'); r.className = 'callout ' + (correct === qs.length ? 'tip' : 'note'); r.innerHTML = `<strong>Score: ${correct}/${qs.length}.</strong> <button type="button" class="btn sm" data-retry>Try again</button>`; box.appendChild(r); r.querySelector('[data-retry]').onclick = () => quizWidget(box, qs, { onDone, saved }); onDone && onDone(correct, qs.length); } });
    box.appendChild(c);
  });
  if (saved) { const p = document.createElement('p'); p.className = 'muted small'; p.textContent = `Last result saved: ${saved.score}/${saved.total}.`; box.appendChild(p); }
}

// ---------- views ----------
const views = {};
views.dashboard = () => {
  const nl = nextLesson(), pct = overallPct();
  const stat = (n, t) => `<div class="stat"><b>${n}</b><span>${t}</span></div>`;
  const qd = Object.keys(st().quiz).length;
  view.innerHTML = `<p class="preview-note" role="note"><strong>${VERSION}.</strong> This is an early preview that is still going through final testing and improvements. Some things may change, and you may notice rough edges.</p><h1>Learn to deploy real applications</h1><p class="lead">DeployLab takes you from zero to deploying, updating and recovering a small web app on a Linux server, using SSH, Docker and Compose, with an interactive <em>simulated</em> terminal so nothing can break.</p>
  <div class="hero-act">${nl ? `<a class="btn primary" href="#/lesson/${nl.id}">${lessonsDone() ? 'Continue' : 'Start'}: ${nl.id} ${esc(nl.title)}</a>` : '<a class="btn primary" href="#/assessment">Take the final assessment</a>'}<a class="btn" href="#/labs">Open the practice terminal</a></div>
  <div class="stats">${stat(pct + '%', 'overall progress')}${stat(lessonsDone() + '/' + LESSONS.length, 'lessons done')}${stat(labsDone() + '/' + LABS.length, 'labs completed')}${stat(qd, 'knowledge checks taken')}</div>
  <h2>Modules</h2><div class="cards">${MODULES.map(m => `<a class="card" href="#/lesson/${m.lessons[0].id}"><div class="ic">${m.icon}</div><h3>${m.id}. ${esc(m.title)}</h3><p>${esc(m.blurb)}</p><div class="bar"><i style="width:${modPct(m)}%"></i></div><small>${m.lessons.filter(l => st().done[l.id]).length}/${m.lessons.length} lessons · ${modPct(m)}%</small></a>`).join('')}</div>
  <h2>Quick tools</h2><div class="cards sm"><a class="card" href="#/dockerfile"><h3>📦 Dockerfile editor</h3><p>Validate and simulate a build.</p></a><a class="card" href="#/compose"><h3>🧩 Compose exercise</h3><p>Fix a config against 9 requirements.</p></a><a class="card" href="#/diagrams"><h3>🔀 Diagrams</h3><p>11 step-by-step visualisations.</p></a><a class="card" href="#/commands"><h3>📖 Commands</h3><p>${COMMANDS.length} searchable entries.</p></a></div>
  ${featuredHtml()}
  <p class="muted small">Progress and notes are stored only in this browser (localStorage). ${store.persistent ? '' : '<strong>Storage is unavailable in this browser mode, so progress will not be kept.</strong>'}</p>`;
};
views.roadmap = () => {
  view.innerHTML = `<h1>Course roadmap</h1><p class="lead">Twelve modules, ${LESSONS.length} lessons, ${LABS.length} labs. Follow the order the first time; revisit anything later.</p><ol class="road">${MODULES.map(m => `<li><div class="rd ${modPct(m) === 100 ? 'done' : ''}"><span class="dot">${m.id}</span><div><h3>${m.icon} ${esc(m.title)} <small>${modPct(m)}%</small></h3><p>${esc(m.blurb)}</p><ul>${m.lessons.map(l => `<li><a href="#/lesson/${l.id}">${st().done[l.id] ? '✔' : '○'} ${l.id} ${esc(l.title)}</a> <span class="lvl ${l.level.toLowerCase()}">${l.level}</span> <small>${l.time} min</small></li>`).join('')}</ul></div></div></li>`).join('')}</ol>`;
};
views.lesson = id => {
  const l = lessonById(id); if (!l) return views.notfound();
  const i = lessonIndex(id), prev = LESSONS[i - 1], next = LESSONS[i + 1], done = !!st().done[id], mod = MODULES.find(m => m.id === l.module);
  const labs = (l.labs || (l.lab ? [l.lab] : [])).map(labById).filter(Boolean);
  view.innerHTML = `<p class="crumb"><a href="#/roadmap">Roadmap</a> › Module ${mod.id}: ${esc(mod.title)}</p><h1>${l.id} ${esc(l.title)}</h1><p class="meta"><span class="lvl ${l.level.toLowerCase()}">${l.level}</span> · ${l.time} min · <button class="btn sm ${done ? '' : 'primary'}" id="markdone" aria-pressed="${done}">${done ? '✔ Completed (click to undo)' : 'Mark as complete'}</button></p>
  <div class="callout note"><strong>Learning objectives</strong><ul>${l.objectives.map(o => `<li>${esc(o)}</li>`).join('')}</ul></div>
  ${l.sections.map(s => `<section class="sec"><h2>${esc(s.h)}</h2>${s.html}${s.adv ? `<details class="adv"><summary>Advanced notes</summary>${s.adv}</details>` : ''}</section>`).join('')}
  ${l.diagram ? `<section class="sec"><h2>Interactive diagram</h2><div class="card-flat" id="dg"></div><p><a href="#/diagrams/${l.diagram}">Open full-size diagram ›</a></p></section>` : ''}
  ${labs.length ? `<section class="sec"><h2>Practice</h2><div class="cards sm">${labs.map(b => `<a class="card" href="#/lab/${b.id}"><h3>⌨️ ${esc(b.title)}</h3><p>${esc(b.blurb || b.scenario || '')}</p><small>${labDone(b.id) ? '✔ completed' : b.goals.length + ' goals'}</small></a>`).join('')}</div></section>` : ''}
  ${l.terms && l.terms.length ? `<section class="sec"><h2>Key terms</h2><dl class="terms">${l.terms.map(t => `<dt>${esc(t[0])}</dt><dd>${esc(t[1])}</dd>`).join('')}</dl></section>` : ''}
  ${l.mistakes && l.mistakes.length ? `<section class="sec"><h2>Common mistakes</h2><ul class="mist">${l.mistakes.map(m => `<li>${esc(m)}</li>`).join('')}</ul></section>` : ''}
  <section class="sec"><h2>Knowledge check</h2><div id="quiz"></div></section>
  <section class="sec"><h2>Summary</h2><ul>${l.summary.map(s => `<li>${esc(s)}</li>`).join('')}</ul></section>
  <section class="sec"><h2>Official documentation</h2><ul class="refs">${l.refs.map(r => `<li><a href="${r[1]}" target="_blank" rel="noopener noreferrer">${esc(r[0])} ↗</a></li>`).join('')}</ul></section>
  <section class="sec"><h2>My notes</h2><label class="sr" for="note">Notes for this lesson</label><textarea id="note" class="note-area" rows="5" placeholder="Write anything you want to remember. Saved automatically in this browser only.">${esc(st().notes[id] || '')}</textarea><p class="muted small" id="note-s"></p></section>
  <nav class="pager" aria-label="Lesson navigation">${prev ? `<a class="btn" href="#/lesson/${prev.id}">‹ ${prev.id} ${esc(prev.title)}</a>` : '<span></span>'}${next ? `<a class="btn primary" href="#/lesson/${next.id}">${next.id} ${esc(next.title)} ›</a>` : '<a class="btn primary" href="#/assessment">Final assessment ›</a>'}</nav>`;
  enhance(view); $('#markdone').onclick = () => { store.setDone(id, !st().done[id]); views.lesson(id); };
  if (l.diagram) renderDiagram($('#dg'), diagramById(l.diagram));
  quizWidget($('#quiz'), l.quiz, { saved: st().quiz[id], onDone: (score, total) => { store.update(s => { s.quiz[id] = { score, total, when: Date.now() }; }); } });
  let t; $('#note').oninput = e => { clearTimeout(t); t = setTimeout(() => { store.update(s => { if (e.target.value.trim()) s.notes[id] = e.target.value; else delete s.notes[id]; }); $('#note-s').textContent = 'Saved locally.'; }, 400); };
};
views.labs = () => {
  const card = b => `<a class="card" href="#/lab/${b.id}"><h3>${labDone(b.id) ? '✔ ' : ''}${esc(b.title)}</h3><p>${esc(b.blurb || b.scenario || '')}</p><small>${b.goals.length ? b.goals.length + ' goals' : 'sandbox'}${b.module ? ' · module ' + b.module : ''}</small></a>`;
  view.innerHTML = `<h1>Practice laboratories</h1><div class="callout warn"><strong>Simulated environment.</strong> Every command here is interpreted by JavaScript in your browser, against a pretend laptop and a pretend server (203.0.113.10, an address reserved for documentation). Nothing touches your real computer, and you cannot reach real servers from it.</div>
  <h2>Guided labs</h2><div class="cards">${GUIDED.map(card).join('')}</div><h2>Troubleshooting scenarios</h2><p>Something is broken. Reproduce it, diagnose it, fix it.</p><div class="cards">${TROUBLE.map(card).join('')}</div><h2>Free practice</h2><div class="cards sm">${SANDBOX.map(card).join('')}</div>`;
};
views.lab = id => {
  const lab = [...LABS, ...SANDBOX].find(l => l.id === id); if (!lab) return views.notfound();
  view.innerHTML = `<p class="crumb"><a href="#/labs">Labs</a> › ${esc(lab.title)}</p><h1>${esc(lab.title)}</h1>${lab.scenario ? `<p class="lead">${esc(lab.scenario)}</p>` : lab.blurb ? `<p class="lead">${esc(lab.blurb)}</p>` : ''}<div id="labroot"></div>`;
  term = new LabTerminal($('#labroot'), lab, {}); setTimeout(() => $('#term-input') && $('#term-input').focus({ preventScroll: true }), 50);
};
views.dockerfile = () => {
  const cache = new Set(); let files = { ...FLASK_FILES }, ig = '.git\n.env\n__pycache__\n*.db\n';
  view.innerHTML = `<h1>Dockerfile editor</h1><p class="lead">Edit, validate and run a <em>simulated</em> build (no real Docker involved). Try the templates, then pass all 8 challenge checks.</p>
  <div class="tools"><span>Templates:</span><button class="btn sm" data-t="good">Good Flask</button><button class="btn sm" data-t="bad">Bad example</button><button class="btn sm" data-t="multi">Multi-stage</button></div>
  <div class="two"><div><label for="df">Dockerfile</label><textarea id="df" class="code-area" rows="20" spellcheck="false"></textarea><label for="di">.dockerignore</label><textarea id="di" class="code-area" rows="4" spellcheck="false">${esc(ig)}</textarea>
  <div class="tools"><button class="btn primary" id="build">▶ Simulate build</button><button class="btn sm" id="editapp">Edit app.py</button><button class="btn sm" id="editreq">Edit requirements.txt</button><button class="btn sm" id="clrcache">Clear cache</button></div></div>
  <div><h3>Challenge <span id="chp" class="muted"></span></h3><ul class="goals" id="chal"></ul><h3>Validation</h3><div id="val" aria-live="polite"></div><h3>Build output</h3><pre class="out" id="bout">Press "Simulate build". Run it twice, then edit a file and run again to see the cache.</pre></div></div>`;
  const df = $('#df'); df.value = BAD_DOCKERFILE;
  const T = { good: GOOD_DOCKERFILE, bad: BAD_DOCKERFILE, multi: MULTISTAGE };
  $$('[data-t]').forEach(b => b.onclick = () => { df.value = T[b.dataset.t]; check(); });
  function check() {
    const v = validateDockerfile(df.value, { dockerignore: $('#di').value }); const li = (arr, c, ic) => arr.map(x => `<li class="${c}"><span aria-hidden="true">${ic}</span> <b>Line ${x.line}:</b> ${esc(x.msg)}</li>`).join('');
    $('#val').innerHTML = (v.errors.length + v.warnings.length + v.tips.length) ? `<ul class="msgs">${li(v.errors, 'err', '✖')}${li(v.warnings, 'warn', '⚠')}${li(v.tips, 'tip', 'ℹ')}</ul>` : '<p class="callout tip">No issues found.</p>';
    const res = CHALLENGE.map(([n, f]) => { try { return [n, !!f(v, df.value)]; } catch { return [n, false]; } }); const ok = res.filter(r => r[1]).length;
    $('#chal').innerHTML = res.map(r => `<li class="${r[1] ? 'ok' : ''}"><span class="tick" aria-hidden="true">${r[1] ? '✔' : '○'}</span><span>${esc(r[0])}</span></li>`).join(''); $('#chp').textContent = `${ok}/${res.length}`;
    if (ok === res.length) store.update(s => { s.tools.dockerfile = true; }); return v;
  }
  let tm; df.oninput = $('#di').oninput = () => { clearTimeout(tm); tm = setTimeout(check, 250); };
  $('#build').onclick = () => { const r = simulateBuild(df.value, { files, dockerignore: $('#di').value }, cache, 'demo:latest'); $('#bout').textContent = r.lines.join('\n') + (r.ok ? '\n\n(simulated: sizes and timings are illustrative)' : ''); };
  $('#editapp').onclick = () => { files = { ...files, 'app.py': files['app.py'] + '# edit ' + Math.random().toString(36).slice(2, 6) + '\n' }; $('#bout').textContent = 'app.py changed (simulated). Build again and compare which layers are CACHED.'; };
  $('#editreq').onclick = () => { files = { ...files, 'requirements.txt': files['requirements.txt'] + 'requests==2.32.3\n' }; $('#bout').textContent = 'requirements.txt changed (simulated). Build again: everything from COPY requirements.txt rebuilds.'; };
  $('#clrcache').onclick = () => { cache.clear(); $('#bout').textContent = 'Build cache cleared.'; };
  check();
};
views.compose = () => {
  view.innerHTML = `<h1>Compose configuration exercise</h1><p class="lead">The starter file is insecure and incomplete. Edit it until all 9 requirements are satisfied and validation shows no errors. YAML uses spaces, not tabs.</p>
  <div class="tools"><button class="btn sm" id="starter">Reset to starter</button><button class="btn sm" id="showsol">Show solution (try first!)</button></div>
  <div class="two"><div><label for="cy">compose.yaml</label><textarea id="cy" class="code-area" rows="26" spellcheck="false"></textarea><div class="tools"><button class="btn primary" id="up">▶ Simulate “docker compose up”</button></div></div>
  <div><h3>Requirements <span id="cp" class="muted"></span></h3><ul class="goals" id="ctasks"></ul><h3>Validation</h3><div id="cval" aria-live="polite"></div><h3>Output</h3><pre class="out" id="cout">Nothing run yet.</pre></div></div>`;
  const ta = $('#cy'); ta.value = COMPOSE_STARTER;
  function check() {
    const v = validateCompose(ta.value); const li = (a, c, i) => a.map(x => `<li class="${c}"><span aria-hidden="true">${i}</span> ${esc(x)}</li>`).join('');
    $('#cval').innerHTML = (v.errors.length + v.warnings.length + v.tips.length) ? `<ul class="msgs">${li(v.errors, 'err', '✖')}${li(v.warnings, 'warn', '⚠')}${li(v.tips, 'tip', 'ℹ')}</ul>` : '<p class="callout tip">Valid, with no warnings.</p>';
    const res = COMPOSE_TASKS.map(([n, f]) => { let ok = false; try { ok = !!(v.doc && v.doc.services && f(v.doc)); } catch { ok = false; } return [n, ok]; }); const n = res.filter(r => r[1]).length;
    $('#ctasks').innerHTML = res.map(r => `<li class="${r[1] ? 'ok' : ''}"><span class="tick" aria-hidden="true">${r[1] ? '✔' : '○'}</span><span>${esc(r[0])}</span></li>`).join(''); $('#cp').textContent = `${n}/${res.length}`;
    if (n === res.length && !v.errors.length) store.update(s => { s.tools.compose = true; }); return v;
  }
  let tm; ta.oninput = () => { clearTimeout(tm); tm = setTimeout(check, 250); };
  $('#starter').onclick = () => { ta.value = COMPOSE_STARTER; check(); }; $('#showsol').onclick = () => { if (confirm('Show the solution? Trying first teaches more.')) { ta.value = COMPOSE_SOLUTION; check(); } };
  $('#up').onclick = () => { const v = check(); $('#cout').textContent = v.errors.length ? 'docker compose config: validation failed\n' + v.errors.join('\n') : composeUpOutput(v.doc).join('\n') + '\n\n(simulated)'; };
  check();
};
views.diagrams = id => {
  if (id) { const d = diagramById(id); if (!d) return views.notfound(); view.innerHTML = `<p class="crumb"><a href="#/diagrams">Diagrams</a> › ${esc(d.title)}</p><h1>${esc(d.title)}</h1><p class="lead">${esc(d.intro)}</p><div class="card-flat" id="dg"></div>${d.lesson ? `<p>Related lesson: <a href="#/lesson/${d.lesson}">${d.lesson} ${esc(lessonById(d.lesson).title)}</a></p>` : ''}`; renderDiagram($('#dg'), d); return; }
  view.innerHTML = `<h1>Interactive diagrams</h1><p class="lead">Step through how things actually work. Each one has scenarios, including what goes wrong.</p><div class="cards">${DIAGRAMS.map(d => `<a class="card" href="#/diagrams/${d.id}"><h3>🔀 ${esc(d.title)}</h3><p>${esc(d.intro)}</p><small>${d.scenarios.length} scenario(s)</small></a>`).join('')}</div>`;
};
views.commands = () => {
  let cat = 'all', q = '';
  view.innerHTML = `<h1>Command reference</h1><p class="lead">${COMMANDS.length} commands. Linux, SSH, Docker and Windows PowerShell are kept separate: never mix them. ⚠ marks commands that can destroy data.</p><label class="sr" for="cq">Filter commands</label><input id="cq" class="search" type="search" placeholder="Filter, e.g. volume, chmod, scp"><div class="chips" id="cc">${CATEGORIES.map(c => `<button class="chip ${c[0] === 'all' ? 'on' : ''}" data-c="${c[0]}">${c[1]}</button>`).join('')}</div><p id="cn" class="muted small"></p><div id="cl"></div>`;
  const draw = () => { const ql = q.toLowerCase(); const list = COMMANDS.filter(c => (cat === 'all' || c.p === cat) && (!ql || (c.cmd + ' ' + c.desc + ' ' + c.cat + ' ' + c.ex).toLowerCase().includes(ql))); $('#cn').textContent = list.length + ' result(s)'; $('#cl').innerHTML = list.length ? list.map(c => `<article class="cmd"><div class="cmd-h"><code class="name">${esc(c.cmd)}</code><span class="tag ${c.p === 'powershell' ? 'win' : c.p === 'docker' ? 'doc' : 'lin'}">${c.p === 'powershell' ? 'Windows PowerShell' : c.p === 'docker' ? 'Docker' : c.p === 'ssh' ? 'SSH' : 'Linux shell'}</span>${c.d ? '<span class="danger-t" title="Can destroy data">⚠ destructive</span>' : ''}</div><p>${esc(c.desc)}</p><pre data-lang="${c.p === 'powershell' ? 'powershell' : c.cat === 'Dockerfile' ? 'dockerfile' : 'bash'}">${esc(c.ex)}</pre></article>`).join('') : '<p>No match. Try a shorter word.</p>'; enhance($('#cl')); };
  $('#cq').oninput = e => { q = e.target.value; draw(); }; $('#cc').onclick = e => { const b = e.target.closest('[data-c]'); if (!b) return; cat = b.dataset.c; $$('#cc .chip').forEach(x => x.classList.toggle('on', x === b)); draw(); }; draw();
};
views.notes = () => {
  const ns = Object.entries(st().notes);
  view.innerHTML = `<h1>My notes & progress</h1><p class="lead">Stored only in this browser. Back it up with Export; restore with Import.</p>
  <div class="tools"><button class="btn" id="expn">Download notes (.md)</button><button class="btn" id="expp">Export progress (.json)</button><label class="btn" for="imp">Import progress</label><input id="imp" type="file" accept="application/json" class="sr"><button class="btn danger" id="rst">Reset all progress…</button></div><p id="msg" class="small" aria-live="polite"></p>
  <h2>Notes (${ns.length})</h2>${ns.length ? ns.map(([id, t]) => { const l = lessonById(id); return `<article class="card-flat"><h3><a href="#/lesson/${id}">${id} ${l ? esc(l.title) : ''}</a></h3><pre class="plain">${esc(t)}</pre></article>`; }).join('') : '<p>No notes yet. Open any lesson and write in “My notes”.</p>'}`;
  const dl = (name, text, type) => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); };
  $('#expn').onclick = () => dl('deploylab-notes.md', '# DeployLab notes\n\n' + ns.map(([id, t]) => `## ${id} ${(lessonById(id) || {}).title || ''}\n\n${t}\n`).join('\n'), 'text/markdown');
  $('#expp').onclick = () => dl('deploylab-progress.json', store.exportJSON(), 'application/json');
  $('#imp').onchange = async e => { try { store.importJSON(await e.target.files[0].text()); $('#msg').textContent = 'Progress imported.'; views.notes(); } catch (x) { $('#msg').textContent = 'Import failed: ' + x.message; } };
  $('#rst').onclick = () => { if (confirm('Delete ALL progress, notes and lab results from this browser? This cannot be undone.')) { store.reset(); applyTheme(); route(); } };
};
views.assessment = () => {
  const qs = finalQuestions(24), fin = st().final, lab = store.labState('final');
  view.innerHTML = `<h1>Final assessment</h1><p class="lead">Part 1: a ${qs.length}-question written check across all modules (pass: 80%). Part 2: the practical project in the simulator.</p>
  <div class="cards sm"><div class="card-flat"><h3>${fin && fin.passed ? '✔ ' : ''}Part 1: written check</h3><p>${fin ? `Best result: ${fin.score}/${fin.total} (${fin.passed ? 'passed' : 'not yet passed'}).` : 'Not attempted yet.'}</p></div><a class="card" href="#/lab/final"><h3>${lab.done ? '✔ ' : ''}Part 2: practical project</h3><p>Deploy, update, back up and recover. ${lab.done ? 'Completed.' : 'Not completed yet.'}</p></a></div>
  <h2>Written check</h2><form id="af">${qs.map((q, i) => `<fieldset class="q"><legend><strong>${i + 1}.</strong> ${esc(q.q)} <small class="muted">(lesson ${q.from})</small></legend>${q.o.map((o, oi) => `<label class="radio"><input type="radio" name="q${i}" value="${oi}"> ${esc(o)}</label>`).join('')}<p class="why" hidden></p></fieldset>`).join('')}<button class="btn primary" type="submit">Submit answers</button></form><div id="res"></div>`;
  $('#af').onsubmit = e => {
    e.preventDefault(); let score = 0; const weak = {};
    qs.forEach((q, i) => { const v = (new FormData(e.target)).get('q' + i); const ok = v !== null && +v === q.a; if (ok) score++; else { const m = q.from.split('.')[0]; weak[m] = (weak[m] || 0) + 1; } const f = $$('fieldset.q')[i], w = $('.why', f); w.hidden = false; w.innerHTML = `<strong>${ok ? 'Correct.' : 'Answer: ' + esc(q.o[q.a]) + '.'}</strong> ${esc(q.why)}`; f.classList.toggle('right', ok); f.classList.toggle('wrong', !ok); });
    const passed = score / qs.length >= 0.8; store.update(s => { if (!s.final || score >= s.final.score) s.final = { score, total: qs.length, passed, when: Date.now() }; });
    const wk = Object.keys(weak).map(m => `<a href="#/lesson/${m}.1">Module ${m} (${esc((MODULES.find(x => x.id == m) || {}).title || '')})</a>`);
    $('#res').innerHTML = `<div class="callout ${passed ? 'tip' : 'warn'}"><strong>${score}/${qs.length} (${Math.round(score / qs.length * 100)}%): ${passed ? 'passed' : 'not passed yet'}.</strong> ${wk.length ? 'Review: ' + wk.join(', ') + '.' : 'No weak areas.'} ${passed ? 'Now complete Part 2.' : 'Reread the explanations above and try again.'}</div>`; $('#res').scrollIntoView({ block: 'nearest' });
  };
};
views.safety = () => {
  view.innerHTML = `<h1>Safety, authorisation and known limitations</h1>
  <h2>Safety rules you practise here</h2><ul><li><strong>Authorisation first.</strong> Only access servers you own or have written permission to administer. Never attempt to access third-party systems.</li><li><strong>Private keys and passwords are never shared</strong>: not in chat, repositories, tickets, or with AI tools.</li><li>Verify host fingerprints; do not type "yes" blindly.</li><li>Use a deploy user instead of root; understand a command before running it.</li><li>Back up before updates; read the prompt of any <code>prune</code>, <code>rm -r</code>, <code>down -v</code>.</li><li>On shared servers, do not disrupt other applications.</li><li>Practise destructive commands only in the simulator.</li></ul>
  <h2>Simulation vs reality</h2><p>The terminal is a <strong>simulation written in JavaScript</strong>. Commands are parsed and interpreted by the page itself against pretend state. Learner input is never passed to PowerShell, CMD, Bash, or any real process. Outputs are modelled on real tools, but are <em>not</em> byte-exact. IP <code>203.0.113.10</code> and the domain <code>example.com</code> are reserved for documentation.</p>
  <h2>Known limitations</h2><ul><li>Interactive programs (vim, top refresh, shells inside containers, sftp sessions) are not simulated; <code>nano</code> opens a simple editor dialog.</li><li>Password prompts are skipped on purpose. Passphrases entered are ignored.</li><li>Timings, sizes and some messages (build size, certbot output) are illustrative.</li><li>Only a subset of flags is implemented per command; unsupported ones print a clear message.</li><li>Docker, Compose, nginx, certbot and ufw behaviour is simplified (e.g. no real networking or TLS).</li><li>Reference links point to official sites; documentation changes over time, so check the current version.</li><li>No accounts: progress lives in this browser and is lost if you clear site data (use Export).</li></ul>
  <h2>Offline</h2><p id="off">Checking offline support…</p><h2>About</h2><p>DeployLab is a static site (HTML, CSS, JavaScript modules). It makes no network requests except when you click external documentation links. No cookies, accounts, analytics or paid services.</p>`;
  offlineStatus().then(t => { const el = $('#off'); if (el) el.textContent = t; });
};
views.notfound = () => { view.innerHTML = '<h1>Page not found</h1><p><a href="#/">Back to the dashboard</a></p>'; };
async function offlineStatus() { try { if (!('serviceWorker' in navigator)) return 'This browser does not support offline caching.'; const r = await navigator.serviceWorker.getRegistration(); if (!r) return 'Offline copy not active yet (it activates after the first load over http(s); reload once).'; const keys = await caches.keys(); const c = keys.find(k => k.startsWith('deploylab')); if (!c) return 'Service worker registered; cache is still filling. Reload once.'; const n = (await (await caches.open(c)).keys()).length; return `Offline copy ready: ${n} files cached. After this you can use DeployLab without a connection.`; } catch (e) { return 'Offline status unavailable: ' + e.message; } }

// ---------- search ----------
const strip = h => h.replace(/<[^>]+>/g, ' ').replace(/&[a-z#0-9]+;/g, ' ').replace(/\s+/g, ' ');
let IDX = null;
function index() { if (IDX) return IDX; IDX = [...LESSONS.map(l => ({ t: `${l.id} ${l.title}`, k: 'Lesson', h: '#/lesson/' + l.id, b: strip(l.sections.map(s => s.h + ' ' + s.html + (s.adv || '')).join(' ') + ' ' + l.objectives.join(' ') + ' ' + (l.terms || []).map(x => x.join(' ')).join(' ')) })), ...COMMANDS.map(c => ({ t: c.cmd, k: 'Command', h: '#/commands', b: c.desc + ' ' + c.ex, q: c.cmd })), ...[...LABS, ...SANDBOX].map(l => ({ t: l.title, k: 'Lab', h: '#/lab/' + l.id, b: (l.blurb || '') + ' ' + (l.scenario || '') })), ...DIAGRAMS.map(d => ({ t: d.title, k: 'Diagram', h: '#/diagrams/' + d.id, b: d.intro }))]; return IDX; }
function search(q) { const ws = q.toLowerCase().split(/\s+/).filter(Boolean); if (!ws.length) return []; return index().map(e => { const t = e.t.toLowerCase(), b = (e.b || '').toLowerCase(); let sc = 0; for (const w of ws) { if (t.includes(w)) sc += 5; else if (b.includes(w)) sc += 1; else return null; } return { e, sc }; }).filter(Boolean).sort((a, b) => b.sc - a.sc).slice(0, 12).map(x => x.e).concat(Object.entries(st().notes).filter(([id, n]) => ws.every(w => n.toLowerCase().includes(w))).map(([id]) => ({ t: 'Note on ' + id, k: 'Note', h: '#/lesson/' + id }))); }
function closeSearch() { const r = $('#results'); r.hidden = true; r.innerHTML = ''; }
$('#q').addEventListener('input', e => { const v = e.target.value.trim(); const r = $('#results'); if (!v) return closeSearch(); const res = search(v); r.hidden = false; r.innerHTML = res.length ? res.map(x => `<a href="${x.h}" role="option"><span class="k">${x.k}</span> ${esc(x.t)}</a>`).join('') : '<p class="small muted">No results.</p>'; });
$('#results').addEventListener('click', () => { closeSearch(); $('#q').value = ''; });
document.addEventListener('click', e => { if (!e.target.closest('#search')) closeSearch(); });

// ---------- router ----------
function route() {
  const h = location.hash || '#/'; const p = h.replace(/^#\/?/, '').split('/'); cleanup.forEach(f => f()); cleanup = []; term = null; setNav(false);
  try {
    if (!p[0]) views.dashboard(); else if (p[0] === 'lesson') views.lesson(p[1]); else if (p[0] === 'lab' && p[1]) views.lab(p[1]); else if (p[0] === 'diagrams') views.diagrams(p[1]); else if (views[p[0]]) views[p[0]](); else views.notfound();
  } catch (e) { view.innerHTML = `<h1>Something went wrong</h1><p>${esc(e.message)}</p><p><a href="#/">Back to the dashboard</a></p>`; console.error(e); }
  enhance(view); renderNav(); window.scrollTo(0, 0); const t = $('h1', view); if (t) { t.tabIndex = -1; t.focus({ preventScroll: true }); } const x = st(); store.update(s => { s.last = h; }); document.title = (t ? t.textContent + ' · ' : '') + 'DeployLab';
}
window.addEventListener('hashchange', route);
applyTheme(); route();
if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) navigator.serviceWorker.register('./sw.js').catch(() => { /* offline support is optional */ });
