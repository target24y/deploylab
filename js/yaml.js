// Minimal YAML subset parser (block mappings, block sequences, scalars, flow [a, b] / {a: b}).
// Enough for typical Compose files. Throws {line, message} on problems.
const err = (line, message) => { const e = new Error(message); e.line = line; return e; };
function stripComment(s) { let q = null; for (let i = 0; i < s.length; i++) { const c = s[i]; if (q) { if (c === q) q = null; } else if (c === '"' || c === "'") q = c; else if (c === '#' && (i === 0 || /\s/.test(s[i - 1]))) return s.slice(0, i); } return s; }
function splitKey(t) { let q = null; for (let i = 0; i < t.length; i++) { const c = t[i]; if (q) { if (c === q) q = null; continue; } if (c === '"' || c === "'") { q = c; continue; } if (c === ':' && (i === t.length - 1 || t[i + 1] === ' ')) return [t.slice(0, i).trim().replace(/^["']|["']$/g, ''), t.slice(i + 1).trim()]; } return null; }
function splitFlow(s) { const out = []; let d = 0, q = null, cur = ''; for (const c of s) { if (q) { cur += c; if (c === q) q = null; continue; } if (c === '"' || c === "'") { q = c; cur += c; continue; } if (c === '[' || c === '{') d++; if (c === ']' || c === '}') d--; if (c === ',' && d === 0) { out.push(cur); cur = ''; } else cur += c; } if (cur.trim()) out.push(cur); return out; }
function scalar(s, line) {
  s = s.trim(); if (s === '' || s === '~' || s === 'null') return null; if (s === 'true') return true; if (s === 'false') return false;
  if (/^-?\d+(\.\d+)?$/.test(s)) return Number(s);
  if (s[0] === '"') { if (!s.endsWith('"') || s.length < 2) throw err(line, 'unterminated double-quoted string'); return s.slice(1, -1).replace(/\\"/g, '"').replace(/\\n/g, '\n'); }
  if (s[0] === "'") { if (!s.endsWith("'") || s.length < 2) throw err(line, 'unterminated single-quoted string'); return s.slice(1, -1).replace(/''/g, "'"); }
  if (s[0] === '[') { if (!s.endsWith(']')) throw err(line, 'unterminated flow sequence ['); return splitFlow(s.slice(1, -1)).map(x => scalar(x, line)); }
  if (s[0] === '{') { if (!s.endsWith('}')) throw err(line, 'unterminated flow mapping {'); const o = {}; splitFlow(s.slice(1, -1)).forEach(p => { const kv = splitKey(p.trim()); if (!kv) throw err(line, 'bad flow mapping entry'); o[kv[0]] = scalar(kv[1], line); }); return o; }
  return s;
}
export function parseYaml(text) {
  const L = [];
  text.split('\n').forEach((raw, i) => {
    raw = raw.replace(/\r$/, ''); if (/^\s*\t/.test(raw) || /^ *\t/.test(raw)) throw err(i + 1, 'tabs are not allowed for indentation; use spaces');
    const t = stripComment(raw).replace(/\s+$/, ''); if (!t.trim() || t.trim() === '---') return; L.push({ indent: t.length - t.trimStart().length, text: t.trim(), n: i + 1 });
  });
  if (!L.length) return null;
  const isList = l => l.text === '-' || l.text.startsWith('- ');
  function node(i, indent) {
    if (isList(L[i])) {
      const arr = [];
      while (i < L.length && L[i].indent === indent && isList(L[i])) {
        const rest = L[i].text.slice(1).trim(); let v;
        if (rest === '') { i++; if (i < L.length && L[i].indent > indent) [v, i] = node(i, L[i].indent); else v = null; }
        else if (splitKey(rest) && !/^["'\[{]/.test(rest) || (/^["'][^"']*["']\s*:/.test(rest) && splitKey(rest))) { const off = L[i].text.indexOf(rest); L[i] = { ...L[i], indent: indent + off, text: rest }; [v, i] = node(i, indent + off); }
        else { v = scalar(rest, L[i].n); i++; }
        arr.push(v);
      }
      if (i < L.length && L[i].indent > indent) throw err(L[i].n, 'unexpected indentation');
      return [arr, i];
    }
    const obj = {};
    while (i < L.length && L[i].indent === indent && !isList(L[i])) {
      const kv = splitKey(L[i].text); if (!kv) throw err(L[i].n, `expected "key: value" but found "${L[i].text}"`);
      const [k, rest] = kv; if (k in obj) throw err(L[i].n, `duplicate key "${k}"`); const ln = L[i].n; i++;
      if (rest === '' ) {
        if (i < L.length && L[i].indent > indent) [obj[k], i] = node(i, L[i].indent);
        else if (i < L.length && L[i].indent === indent && isList(L[i])) [obj[k], i] = node(i, indent);
        else obj[k] = null;
      } else if (rest === '|' || rest === '>') { let s = ''; while (i < L.length && L[i].indent > indent) { s += L[i].text + '\n'; i++; } obj[k] = s; }
      else obj[k] = scalar(rest, ln);
    }
    if (i < L.length && L[i].indent > indent) throw err(L[i].n, 'unexpected indentation (is this line indented by mistake?)');
    return [obj, i];
  }
  const [v, i] = node(0, L[0].indent); if (i < L.length) throw err(L[i].n, 'unexpected content: check indentation'); return v;
}
