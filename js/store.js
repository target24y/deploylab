// Local-only persistence (localStorage). Falls back to memory if storage is unavailable. No network, no accounts.
const KEY = 'deploylab.v1';
const blank = () => ({ v: 1, done: {}, quiz: {}, labs: {}, notes: {}, theme: 'auto', sidebar: true, final: null, tools: {}, adv: false, last: null });
let mem = null, state = blank(); const subs = new Set();
function ls() { try { const t = '__dl'; window.localStorage.setItem(t, '1'); window.localStorage.removeItem(t); return window.localStorage; } catch { return null; } }
const store = ls();
export const persistent = !!store;
try { const raw = store && store.getItem(KEY); if (raw) { const p = JSON.parse(raw); if (p && p.v === 1) state = { ...blank(), ...p }; } } catch { /* corrupted data: start fresh */ }
function save() { try { store && store.setItem(KEY, JSON.stringify(state)); } catch { /* quota */ } subs.forEach(f => f(state)); }
export const get = () => state;
export const subscribe = f => { subs.add(f); return () => subs.delete(f); };
export const update = fn => { fn(state); save(); };
export function setDone(id, v = true) { update(s => { if (v) s.done[id] = Date.now(); else delete s.done[id]; }); }
export function labState(id) { return state.labs[id] || { goals: [], done: false, usedSolution: false }; }
export function saveLab(id, fn) { update(s => { const l = s.labs[id] || (s.labs[id] = { goals: [], done: false, usedSolution: false }); fn(l); }); }
export function exportJSON() { return JSON.stringify(state, null, 2); }
export function importJSON(text) { const p = JSON.parse(text); if (!p || p.v !== 1 || typeof p !== 'object') throw new Error('Not a DeployLab progress file.'); state = { ...blank(), ...p }; save(); }
export function reset() { state = blank(); save(); }
