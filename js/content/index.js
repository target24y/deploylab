import m1 from './m01.js'; import m2 from './m02.js'; import m3 from './m03.js'; import m4 from './m04.js'; import m5 from './m05.js'; import m6 from './m06.js';
import m7 from './m07.js'; import m8 from './m08.js'; import m9 from './m09.js'; import m10 from './m10.js'; import m11 from './m11.js'; import m12 from './m12.js';
export const MODULES = [m1, m2, m3, m4, m5, m6, m7, m8, m9, m10, m11, m12];
// Spread correct answers evenly over positions (deterministic, so results are stable between visits).
// Authoring put most correct answers in position B; without this, "always pick B" would beat the quizzes.
let qn = 0;
MODULES.forEach(m => m.lessons.forEach(l => { l.quiz = (l.quiz || []).map(q => {
  const n = q.o.length, target = (qn++ * 3 + 1) % n, right = q.o[q.a], rest = q.o.filter((_, i) => i !== q.a);
  const o = [...rest.slice(0, target), right, ...rest.slice(target)]; return { ...q, o, a: target };
}); }));
export const LESSONS = MODULES.flatMap(m => m.lessons.map(l => ({ ...l, module: m.id, moduleTitle: m.title })));
export const lessonById = id => LESSONS.find(l => l.id === id);
export const lessonIndex = id => LESSONS.findIndex(l => l.id === id);
// Final assessment: round-robin across modules for broad coverage (deterministic selection, shuffled order by seed)
export function finalQuestions(n = 24) {
  const by = MODULES.map(m => m.lessons.flatMap(l => (l.quiz || []).map((q, i) => ({ ...q, from: l.id, key: l.id + ':' + i }))));
  const out = []; let r = 0; while (out.length < n && by.some(b => b.length > r)) { by.forEach(b => { if (b[r] && out.length < n) out.push(b[r]); }); r++; }
  return out;
}
export const totalQuestions = () => LESSONS.reduce((a, l) => a + (l.quiz || []).length, 0);
