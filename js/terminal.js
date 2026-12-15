// Browser UI for the simulated terminal. Learner input is only ever interpreted by js/sim/*: never by a real shell.
import { createSession } from './sim/world.js';
import { submit, cmds } from './sim/core.js';
import * as store from './store.js';

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export class LabTerminal {
  constructor(root, lab, opts = {}) {
    this.root = root; this.lab = lab; this.opts = opts; this.hints = {}; this.hist = []; this.hi = 0;
    root.innerHTML = `<div class="lab-grid">
      <section class="term-wrap" aria-label="Simulated terminal">
        <div class="term-head"><span class="badge sim" title="Commands are simulated by JavaScript in this page">SIMULATED</span><strong class="term-title"></strong><span class="term-where"></span><span class="spacer"></span><button type="button" class="btn sm" data-a="reset" title="Start this practice environment again">↺ Reset</button></div>
        <div class="term-out" tabindex="0" role="log" aria-label="Terminal output"></div>
        <form class="term-in" autocomplete="off"><label class="prompt" for="term-input"></label><input id="term-input" type="text" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" aria-label="Command input"></form>
        <div class="term-edit" hidden><div class="te-head"><strong class="te-file"></strong><span class="muted"> simulated editor</span></div><textarea class="te-area" spellcheck="false" aria-label="File editor"></textarea><div class="te-btns"><button type="button" class="btn primary sm" data-a="save">Save</button><button type="button" class="btn sm" data-a="cancel">Cancel</button></div></div>
        <p class="term-note">Everything here is simulated. Nothing runs on your computer or on any real server. Never type real passwords or keys. Keys: ↑/↓ history, Tab complete, Ctrl+L clear.</p>
      </section>
      <aside class="lab-side" aria-label="Lab goals"></aside></div>`;
    this.out = root.querySelector('.term-out'); this.form = root.querySelector('.term-in'); this.input = this.form.querySelector('input'); this.label = this.form.querySelector('.prompt'); this.side = root.querySelector('.lab-side'); this.edit = root.querySelector('.term-edit'); this.where = root.querySelector('.term-where');
    root.querySelector('.term-title').textContent = lab.title;
    this.form.addEventListener('submit', e => { e.preventDefault(); this.run(); });
    this.input.addEventListener('keydown', e => this.key(e));
    this.out.addEventListener('click', () => { if (!getSelection().toString()) this.input.focus(); });
    root.addEventListener('click', e => { const a = e.target.closest('[data-a]'); if (!a) return; const k = a.dataset.a; if (k === 'reset') this.reset(); else if (k === 'hint') this.hint(); else if (k === 'sol') this.solution(); else if (k === 'save') this.saveEdit(); else if (k === 'cancel') this.closeEdit(); else if (k === 'copy') { navigator.clipboard && navigator.clipboard.writeText(a.dataset.text || ''); a.textContent = 'Copied'; } });
    this.reset(true);
  }
  reset(first) {
    this.s = createSession(this.lab.env, this.lab.start); this.n = 0; this.done = new Set(); this.hints = {}; this.out.innerHTML = ''; this.closeEdit(true);
    this.add('n', 'SIMULATED TERMINAL: commands are interpreted by this web page, not by a real shell. Type "help" for the list of commands.');
    if (this.lab.scenario) this.add('o', 'Scenario: ' + this.lab.scenario);
    if (this.s.stack.length > 1) this.add('o', `You are already logged in to the practice server (${this.s.m.hostname}). Type "exit" to return to your laptop.`);
    this.renderSide(); this.updatePrompt(); if (!first) this.input.focus();
  }
  add(k, s) { String(s).split('\n').forEach(line => { const d = document.createElement('div'); d.className = 'ln ' + k; d.textContent = line === '' ? ' ' : line; this.out.appendChild(d); }); while (this.out.childNodes.length > 700) this.out.removeChild(this.out.firstChild); this.out.scrollTop = this.out.scrollHeight; }
  updatePrompt() { const p = this.s.pending; this.label.textContent = p ? this.pp : this.s.prompt + ' '; this.input.type = p && p.mask ? 'password' : 'text'; this.where.textContent = this.s.m.name === 'vps' ? '● practice server 203.0.113.10' : '● your practice laptop'; this.where.className = 'term-where ' + (this.s.m.name === 'vps' ? 'srv' : 'loc'); }
  flush() {
    const L = this.s.lines; while (this.n < L.length) { const l = L[this.n++]; this.add(l.k, l.s); }
    const p = this.s.pending; if (p && !p.shown) { p.shown = true; const parts = p.text.split('\n'); this.pp = parts.pop(); parts.forEach(x => this.add('o', x)); }
    if (this.s.edit) this.openEdit(); this.updatePrompt();
  }
  run() {
    const val = this.input.value; this.input.value = ''; const s = this.s;
    try {
      if (s.pending) { const p = s.pending; s.pending = null; this.add('i', this.pp + (p.mask ? '' : val)); p.cb(val); }
      else { this.add('i', s.prompt + ' ' + val); const v = val.trim(); if (!v) { this.updatePrompt(); return; } this.hist.push(v); this.hi = this.hist.length; if (v === 'clear') { this.out.innerHTML = ''; s.log.push({ cmd: v, host: s.m.name, code: 0 }); } else submit(s, v); }
    } catch (e) { this.add('e', 'Internal simulator error: ' + e.message + ' (please report this)'); s.pending = null; }
    this.flush(); this.evaluate();
  }
  key(e) {
    if (e.key === 'ArrowUp') { if (this.hi > 0) this.input.value = this.hist[--this.hi]; e.preventDefault(); }
    else if (e.key === 'ArrowDown') { this.input.value = this.hi < this.hist.length - 1 ? this.hist[++this.hi] : (this.hi = this.hist.length, ''); e.preventDefault(); }
    else if (e.key === 'l' && e.ctrlKey) { this.out.innerHTML = ''; e.preventDefault(); }
    else if (e.key === 'c' && e.ctrlKey && !getSelection().toString()) { this.add('i', this.label.textContent + this.input.value + '^C'); this.input.value = ''; this.s.pending = null; this.updatePrompt(); e.preventDefault(); }
    else if (e.key === 'd' && e.ctrlKey && !this.input.value) { this.input.value = 'exit'; this.run(); e.preventDefault(); }
    else if (e.key === 'Tab' && !this.s.pending) { e.preventDefault(); this.complete(); }
  }
  complete() {
    const v = this.input.value, m = this.s.m, parts = v.split(' '), last = parts[parts.length - 1]; let cands;
    if (parts.length === 1) cands = Object.keys(cmds).filter(c => c.startsWith(last));
    else { const i = last.lastIndexOf('/'), dir = i >= 0 ? last.slice(0, i + 1) : '', base = last.slice(i + 1); const d = m.get(m.resolve(dir || '.')); cands = d && d.t === 'd' ? Object.keys(d.c).filter(n => n.startsWith(base) && (base.startsWith('.') || !n.startsWith('.'))).map(n => dir + n + (d.c[n.slice(0)].t === 'd' ? '/' : '')) : []; }
    if (!cands.length) return; if (cands.length === 1) { parts[parts.length - 1] = cands[0]; this.input.value = parts.join(' ') + (cands[0].endsWith('/') ? '' : ' '); return; }
    let pre = cands[0]; for (const c of cands) while (!c.startsWith(pre)) pre = pre.slice(0, -1); if (pre.length > last.length) { parts[parts.length - 1] = pre; this.input.value = parts.join(' '); } else this.add('o', cands.slice(0, 40).join('  '));
  }
  openEdit() { const e = this.s.edit; this.edit.hidden = false; this.edit.querySelector('.te-file').textContent = e.path; const ta = this.edit.querySelector('textarea'); ta.value = e.content; ta.focus(); this.form.hidden = true; }
  closeEdit(silent) { this.s.edit = null; this.edit.hidden = true; this.form.hidden = false; if (!silent) this.input.focus(); }
  saveEdit() {
    const e = this.s.edit; if (!e) return; const m = e.machine, prev = m.user; m.user = e.user; const err = m.write(e.path, this.edit.querySelector('textarea').value); m.user = prev;
    this.closeEdit(); if (err) this.add('e', `Error writing ${e.path}: ${err}`); else this.add('n', `Wrote ${e.path}`); this.evaluate();
  }
  // ---- goals ----
  evaluate() {
    const goals = this.lab.goals || []; let changed = false;
    goals.forEach((g, i) => { if (this.done.has(i)) return; let ok = false; try { ok = !!g.c(this.s); } catch { ok = false; } if (ok) { this.done.add(i); changed = true; } });
    if (changed) { const all = this.done.size === goals.length; if (this.lab.id !== 'sandbox' && !this.lab.id.startsWith('sandbox')) store.saveLab(this.lab.id, l => { l.goals = [...new Set([...(l.goals || []), ...this.done])]; if (all) { l.done = true; l.when = Date.now(); } }); this.renderSide(); if (all && this.opts.onComplete) this.opts.onComplete(); }
  }
  renderSide() {
    const g = this.lab.goals || []; const ls = store.labState(this.lab.id); const pct = g.length ? Math.round(this.done.size / g.length * 100) : 0;
    const items = g.map((x, i) => `<li class="${this.done.has(i) ? 'ok' : ''}"><span class="tick" aria-hidden="true">${this.done.has(i) ? '✔' : '○'}</span><span>${esc(x.t)}${this.done.has(i) ? '<span class="sr"> (done)</span>' : ''}</span></li>`).join('');
    this.side.innerHTML = g.length ? `<h3>Goals <span class="muted">${this.done.size}/${g.length}</span></h3><div class="bar"><i style="width:${pct}%"></i></div>${ls.done ? '<p class="callout tip small">You completed this lab before. You can practise again; your record is kept.</p>' : ''}<ol class="goals">${items}</ol>
      <div class="side-btns"><button type="button" class="btn sm" data-a="hint">💡 Hint</button><button type="button" class="btn sm" data-a="sol">Show solution</button></div><div class="hintbox" aria-live="polite"></div>
      ${this.done.size === g.length ? '<p class="callout tip"><strong>Lab complete.</strong> Your progress is saved in this browser.</p>' : ''}` : `<h3>Free practice</h3><p>No goals here: explore freely. Try the commands from the lessons, break things, and press <strong>Reset</strong> to start over.</p>`;
    if (this.hintHtml) this.side.querySelector('.hintbox') && (this.side.querySelector('.hintbox').innerHTML = this.hintHtml);
  }
  firstOpen() { return (this.lab.goals || []).findIndex((_, i) => !this.done.has(i)); }
  hint() {
    const i = this.firstOpen(); const box = this.side.querySelector('.hintbox'); if (!box) return; if (i < 0) { box.textContent = 'All goals are done.'; return; }
    const g = this.lab.goals[i], lv = this.hints[i] || 0; if (lv < g.h.length) { this.hints[i] = lv + 1; this.hintHtml = `<p><strong>Hint ${lv + 1}/${g.h.length}</strong> for “${esc(g.t)}”:<br>${esc(g.h[lv])}</p>`; } else this.hintHtml = '<p>No more hints for this goal. Try “Show solution” if you are stuck: you still learn by reading it, then typing it yourself.</p>';
    box.innerHTML = this.hintHtml;
  }
  solution() {
    const i = this.firstOpen(); const box = this.side.querySelector('.hintbox'); if (!box || i < 0) return; const g = this.lab.goals[i];
    store.saveLab(this.lab.id, l => { l.usedSolution = true; }); this.hintHtml = `<p><strong>Solution</strong> for “${esc(g.t)}”. Type it yourself and read what it prints:</p><pre class="sol">${esc(g.sol)}</pre>`; box.innerHTML = this.hintHtml;
  }
}
