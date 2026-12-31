/* The server on AWS. API Gateway has already checked the sign-in (a Cognito token) before anything arrives at /api.
   /api/db   what the app reads and writes, allowed or refused by database.rules.json
   /api/load the owner copies the data from Firebase into here, once
   the rest  the pages themselves, put next to this file by aws/build.py */
import { existsSync, readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { gunzipSync, gzipSync } from 'node:zlib';
import { build, write, mayRead, at, parts, clean, bad } from './rules.mjs';
import { fresh, commit } from './store.mjs';

const OWNER = (process.env.OWNER_EMAIL || '').trim().toLowerCase();
const rules = build(JSON.parse(readFileSync(new URL('./database.rules.json', import.meta.url), 'utf8').replaceAll('put-your-email-here', () => OWNER)).rules);
const no = (status, code, m) => Object.assign(new Error(m), { status, code });
/* The same text for the same data, whatever the order it was written in. */
export const plain = (v) => (v !== null && typeof v === 'object' ? '{' + Object.keys(v).sort().map((k) => JSON.stringify(k) + ':' + plain(v[k])).join(',') + '}' : JSON.stringify(v));
const inside = (a, b) => b === '' || a === b || a.startsWith(b + '/');

/* What changed since the version the page has. fresh paths, and everything when the changes are no longer in memory, are sent whole. */
function sync(s, auth, { since = 0, paths = [], fresh: news = [] }) {
  const out = { v: s.v, full: {}, deny: [], ch: [] }, now = Date.now(), all = since < s.from || since > s.v, sent = new Set();
  for (const p of paths) {
    if (!mayRead(rules, s.root, auth, now, p)) { out.deny.push(p); continue; }
    if (all || news.includes(p)) { out.full[p] = at(s.root, parts(p)); continue; }
    for (const [v, list] of s.recent) if (v > since) for (const [c, x] of list) {
      const i = inside(c, p) ? [c, x] : inside(p, c) ? [p, at(x, parts(p.slice(c.length)))] : null, id = i && v + ' ' + i[0];
      if (i && !sent.has(id)) { sent.add(id); out.ch.push([v, ...i]); }
    }
  }
  out.ch.sort((a, b) => a[0] - b[0]); out.ch = out.ch.map(([, p, x]) => [p, x]);
  return out;
}
const texts = (l, n) => Array.isArray(l) && l.length <= n && l.every((p) => typeof p === 'string' && p.length < 2000);
async function data(auth, q) {
  if (!texts(q.paths || [], 60) || !texts(q.fresh || [], 60)) throw bad('That request is not right.');
  let s;
  if (q.w) {
    const { id, ops, when } = q.w, by = auth.token.email;
    if (!Array.isArray(ops) || !ops.length || ops.length > 5000 || !ops.every((o) => Array.isArray(o) && typeof o[0] === 'string') || !/^[\w-]{8,60}$/.test(id || '')) throw bad('That request is not right.');
    s = await commit(by + ' ' + id, by, (root) => {
      const now = Date.now();
      /* when: only if the value is still what the page saw, for the next number. */
      if (when) { if (!mayRead(rules, root, auth, now, when[0])) throw no(403, 'PERMISSION_DENIED', 'Permission denied'); const v = at(root, parts(when[0])); if (plain(v) !== plain(clean(when[1], now))) throw Object.assign(no(409, 'CHANGED', 'It has just changed'), { value: v }); }
      const r = write(rules, root, auth, now, ops); if (!r) throw no(403, 'PERMISSION_DENIED', 'Permission denied');
      return r.list;
    });
  } else s = await fresh();
  return sync(s, auth, q);
}
const count = (sec) => Object.fromEntries(Object.entries(sec || {}).map(([k, v]) => [k, v !== null && typeof v === 'object' ? Object.keys(v).length : 1]));
async function load(auth, q) {
  if (!OWNER || !auth.token.email_verified || auth.token.email.toLowerCase() !== OWNER) throw no(403, 'PERMISSION_DENIED', 'Only the owner can copy the data.');
  if (!/^reservations(Test)?$/.test(q.section || '')) throw bad('Choose which data to copy.');
  if (!q.data) { const s = await fresh(); return { counts: count(at(s.root, [q.section])) }; }
  let sec = clean(q.data, Date.now()); if (!sec || typeof sec !== 'object') throw bad('There is no data in that part of the file.');
  if (!sec.members || !Object.values(sec.members).some((m) => m && m.role === 'owner')) throw bad('This does not look like the data of the app: no owner is in it.');
  const s = await commit(null, auth.token.email, (root) => {
    const old = at(root, [q.section]);
    /* Signing in once already makes the owner a member. Anything more than that is only replaced when asked to. */
    if (old && Object.keys(old).some((k) => k !== 'members') && !q.replace) throw no(409, 'FULL', 'There is already data here.');
    return [[q.section, sec]];
  });
  const now = at(s.root, [q.section]); return { counts: count(now), sum: createHash('sha256').update(plain(now)).digest('hex') };
}
const reply = (status, o) => {
  const t = JSON.stringify(o), h = { 'content-type': 'application/json', 'cache-control': 'no-store' };
  return t.length < 1500 ? { statusCode: status, headers: h, body: t } : { statusCode: status, headers: { ...h, 'content-encoding': 'gzip' }, isBase64Encoded: true, body: gzipSync(t).toString('base64') };
};
/* ---------- the pages ---------- */
const SITE = new URL('./site/', import.meta.url), list = existsSync(new URL('files.json', SITE)) ? JSON.parse(readFileSync(new URL('files.json', SITE), 'utf8')) : { files: {} };
const SAFE = { 'strict-transport-security': 'max-age=31536000', 'x-content-type-options': 'nosniff', 'x-frame-options': 'DENY', 'referrer-policy': 'same-origin' };
const setup = (t) => t.replace(/firebase: \{[\s\S]*?\n  \},/, () => `firebase: { projectId: 'aws', aws: ${JSON.stringify({ region: process.env.AWS_REGION, client: process.env.CLIENT_ID })} },`);
function page(e) {
  let p = e.rawPath; const go = (to) => ({ statusCode: 302, headers: { ...SAFE, location: to, 'cache-control': 'no-store' }, body: '' });
  if (p === '/' && !list.real) return go('/test/');
  if (p === '/test') return go('/test/');
  if (p.endsWith('/')) p += 'index.html';
  const f = Object.hasOwn(list.files, p.slice(1)) ? list.files[p.slice(1)] : null; if (!f) return { statusCode: 404, headers: { ...SAFE, 'content-type': 'text/plain' }, body: 'Not found' };
  const own = p.endsWith('/setup.js'), tag = own ? '' : `"${f.tag}"`, h = { ...SAFE, 'content-type': f.type, 'cache-control': !own && /(^|&)v=/.test(e.rawQueryString || '') ? 'public, max-age=31536000, immutable' : 'no-cache', ...(tag ? { etag: tag } : {}) };
  if (tag && String((e.headers || {})['if-none-match'] || '').replace('W/', '') === tag) return { statusCode: 304, headers: h, body: '' };
  let d = readFileSync(new URL(f.at, SITE)); if (own) d = gzipSync(setup(gunzipSync(d).toString('utf8')));
  return { statusCode: 200, headers: f.gz ? { ...h, 'content-encoding': 'gzip' } : h, isBase64Encoded: true, body: d.toString('base64') };
}
export async function handler(e) {
  try {
    if (!e.rawPath.startsWith('/api/')) return page(e);
    const c = e.requestContext.authorizer?.jwt?.claims; if (!c || !c.email || (c.token_use && c.token_use !== 'id')) throw no(401, 'SIGN_IN', 'Sign in again.');
    const auth = { uid: c.sub, token: { email: String(c.email), email_verified: String(c.email_verified) === 'true' } };
    let b = Buffer.from(e.body || '', e.isBase64Encoded ? 'base64' : 'utf8'); if (b[0] === 0x1f && b[1] === 0x8b) b = gunzipSync(b, { maxOutputLength: 2e8 });
    let q; try { q = JSON.parse(b.toString('utf8')); } catch { throw bad('That request is not right.'); }
    if (!q || typeof q !== 'object') throw bad('That request is not right.');
    if (/\/api\/db$/.test(e.rawPath)) return reply(200, await data(auth, q));
    if (/\/api\/load$/.test(e.rawPath)) return reply(200, await load(auth, q));
    throw no(404, 'NOT_FOUND', 'Not found');
  } catch (x) {
    if (!x.status) console.error(x);
    return reply(x.status || 500, { code: x.code || (x.status ? 'BAD' : 'SERVER'), message: x.status ? x.message : 'Something went wrong on the server. Try again.', ...('value' in x ? { value: x.value } : {}) });
  }
}
