/* Runs database.rules.json the way the Firebase database does, so AWS and Firebase allow and refuse the same things.
   Only what our rules use is here. aws/test/rules-compare.js compares every answer with the real Firebase emulator. */

const isObj = (v) => v !== null && typeof v === 'object';
export const parts = (p) => String(p).split('/').filter(Boolean);
export const at = (root, segs) => { let v = root; for (const s of segs) { if (!isObj(v) || !Object.hasOwn(v, s)) return null; v = v[s]; } return v; };

/* As the database keeps things: no nulls, no empty objects, lists as objects, and the server's own time. */
export function clean(v, now, depth = 0) {
  if (v === undefined || v === null) return null;
  if (typeof v === 'string' || typeof v === 'boolean') return v;
  if (typeof v === 'number') { if (!Number.isFinite(v)) throw bad('That is not a number.'); return v; }
  if (!isObj(v) || depth > 32) throw bad('That cannot be saved.');
  if (v['.sv'] === 'timestamp') return now;
  const o = {}; let some = false;
  for (const [k, x] of Object.entries(v)) { checkKey(k); const y = clean(x, now, depth + 1); if (y !== null) { o[k] = y; some = true; } }
  return some ? o : null;
}
export const bad = (m) => Object.assign(new Error(m), { status: 400 });
export function checkKey(k) { if (!k || k.length > 700 || k === '__proto__' || /[.#$/[\]\u0000-\u001f\u007f]/.test(k)) throw bad('A name holds a sign that is not allowed.'); }

/* A new tree with v at the place; what is not touched is shared with the old one. */
export function put(root, segs, v) {
  if (!segs.length) return v;
  const [k, ...rest] = segs, o = isObj(root) ? { ...root } : {}, x = put(Object.hasOwn(o, k) ? o[k] : null, rest, v);
  if (x === null) delete o[k]; else o[k] = x;
  return Object.keys(o).length ? o : null;
}

class Snap {
  constructor(v) { this.v = v; }
  val() { return this.v; }
  exists() { return this.v !== null; }
  child(p) { return new Snap(at(this.v, parts(p))); }
  hasChildren(l) { return l ? l.every((k) => this.child(k).exists()) : isObj(this.v); }
  isString() { return typeof this.v === 'string'; }
  isNumber() { return typeof this.v === 'number'; }
  isBoolean() { return typeof this.v === 'boolean'; }
}

/* The language of the rules is nearly JavaScript: matches is not there, and replace changes every place it finds. */
const words = { matches(s, r) { return r.test(str(s)); }, beginsWith(s, t) { return str(s).startsWith(t); } };
const str = (s) => { if (typeof s !== 'string') throw new TypeError('not text'); return s; };
for (const [k, f] of Object.entries(words)) Object.defineProperty(String.prototype, k, { value(x) { return f(String(this), x); }, enumerable: false, configurable: true });
function compile(src, vars) {
  if (typeof src === 'boolean') return () => src;
  const f = new Function('auth', 'now', 'root', 'data', 'newData', ...vars, `"use strict"; return (${src.replace(/\.replace\(/g, '.replaceAll(')});`);
  /* A rule that cannot be worked out refuses, like in Firebase. */
  return (c, d, n) => { try { return f(c.auth, c.now, c.root, d, n, ...vars.map((v) => c.vars[v])) === true; } catch { return false; } };
}
export function build(node, vars = []) {
  const r = { kids: {} };
  for (const [k, v] of Object.entries(node)) {
    if (k === '.read' || k === '.write' || k === '.validate') r[k] = compile(v, vars);
    else if (k[0] === '$') { r.wild = build(v, [...vars, k]); r.name = k; } else if (k[0] !== '.') r.kids[k] = build(v, vars);
  }
  return r;
}
const step = (r, k, vars) => (!r ? [null, vars] : Object.hasOwn(r.kids, k) ? [r.kids[k], vars] : r.wild ? [r.wild, { ...vars, [r.name]: k }] : [null, vars]);

export function mayRead(rules, root, auth, now, path) {
  let r = rules, vars = {}, v = root; const top = new Snap(root);
  for (const k of [null, ...parts(path)]) {
    if (k !== null) { [r, vars] = step(r, k, vars); v = at(v, [k]); }
    if (!r) return false;
    if (r['.read'] && r['.read']({ auth, now, root: top, vars }, new Snap(v))) return true;
  }
  return false;
}
/* ops: [[path, value]], all or nothing. Gives the new tree, or null when any part is refused. */
export function write(rules, root, auth, now, ops) {
  const list = ops.map(([p, v]) => { const s = parts(p); s.forEach(checkKey); return [s, clean(v, now)]; });
  if (list.some(([a], i) => list.some(([b], j) => i !== j && a.length <= b.length && a.every((k, n) => k === b[n])))) throw bad('One change is inside another.');
  let next = root; for (const [s, v] of list) next = put(next, s, v);
  const top = new Snap(root);
  const deep = (r, vars, d, n) => {
    if (!r || n === null) return true;
    if (r['.validate'] && !r['.validate']({ auth, now, root: top, vars }, new Snap(d), new Snap(n))) return false;
    return !isObj(n) || Object.keys(n).every((k) => { const [x, y] = step(r, k, vars); return deep(x, y, at(d, [k]), n[k]); });
  };
  for (const [s, v] of list) {
    let r = rules, vars = {}, d = root, n = next, may = false;
    for (let i = 0; i <= s.length; i++) {
      if (i) { [r, vars] = step(r, s[i - 1], vars); d = at(d, [s[i - 1]]); n = at(n, [s[i - 1]]); }
      if (!r) break;
      const c = { auth, now, root: top, vars };
      if (!may && r['.write'] && r['.write'](c, new Snap(d), new Snap(n))) may = true;
      if (i < s.length && n !== null && r['.validate'] && !r['.validate'](c, new Snap(d), new Snap(n))) return null;
    }
    if (!may || !deep(r, vars, d, v)) return null;
  }
  return { next, list: list.map(([s, v]) => [s.join('/'), v]) };
}
