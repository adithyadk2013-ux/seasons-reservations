/* Asks the real Firebase emulator and our own rules engine the same questions and compares the answers.
   Run inside: firebase emulators:exec --only database --project demo-two "node aws/test/rules-compare.mjs" */
import fs from 'node:fs';
import { build, write, mayRead } from '../server/rules.mjs';
const OWNER = 'boss@example.com', raw = fs.readFileSync(new URL('../../database.rules.json', import.meta.url), 'utf8').replaceAll('put-your-email-here', OWNER);
const rules = build(JSON.parse(raw).rules), H = `http://${process.env.FIREBASE_DATABASE_EMULATOR_HOST || '127.0.0.1:9010'}`, NS = 'ns=cmp-default-rtdb', own = { Authorization: 'Bearer owner' };
let seed = +process.argv[2] || 7; const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648), pick = (l) => l[Math.floor(rnd() * l.length)], N = +process.argv[3] || 2500;
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const token = (email, ok) => `${b64({ alg: 'none', typ: 'JWT' })}.${b64({ iss: 'https://securetoken.google.com/demo-two', aud: 'demo-two', sub: email, user_id: email, iat: 1, auth_time: 1, exp: 9999999999, email, email_verified: ok, firebase: { sign_in_provider: 'password', identities: {} } })}.`;
const k = (e) => e.toLowerCase().replaceAll('.', ',');
const who = { owner: OWNER, host: 'host@x.y.com', full: 'full@x.com', editor: 'ed@x.com', accounts: 'acc@x.com', viewer: 'vi@x.com', operation: 'op@x.com', none: 'no@x.com' };
const T = 1700000000000, stamp = (e) => ({ created: T, createdBy: k(e), updated: T, updatedBy: k(e) });
const members = Object.fromEntries(Object.entries(who).filter(([r]) => r !== 'none').map(([r, e]) => [k(e), { role: r, name: r }]));
const sec = { members, settings: { name: 'S' }, counter: 1005, bookings: { b1: { guest: 'G', rev: 2, ...stamp(who.editor), rooms: { 0: { type: 'DBL' } } } }, hotels: { h1: { name: 'Inn' } }, suppliers: { s1: { name: 'Van' } }, lists: { fileHandlers: { l1: { name: 'A' } } }, tours: { T1: 'G' }, payments: { p1: { payTo: 'I', no: 'PV-0001', rev: 1, ...stamp(who.accounts), lines: { 0: { d: 'x', a: '1' } } }, p2: { payTo: 'J', no: 'PV-0002', rev: 1, ...stamp(who.accounts) } }, payCancels: { p2: { by: k(who.host), at: T, why: 'x' } }, payCounters: { 123456: 4 }, ourBanks: { o1: { bank: 'HNB', accNo: '123456', code: '7083' } }, paySent: { p1: { by: k(who.host), at: T, file: 'f', batch: 'b', date: '2026-01-01' } }, expenseCodes: { HB: 'Hotel' }, payFile: { from: '12345678' }, payCounter: 7 };
const start = { reservations: sec, reservationsTest: structuredClone(sec) };
const SV = { '.sv': 'timestamp' };
const vals = (e) => [null, 'x', '', 5, 0, -1, true, 'a'.repeat(120), 'a'.repeat(501), 'a'.repeat(4001), { name: 'N' }, { name: 'N', phone: '1', email: 'e' }, { name: '' }, { name: 5 }, { a: { b: 1 } }, SV, ['q', 'r'],
  ...['owner', 'host', 'editor', 'viewer', 'accounts', 'full', 'operation', 'boss'].map((r) => ({ role: r, name: 'P' })), 'host', 'editor', { role: 'editor' }, { role: 'editor', name: 'P', x: 1 },
  { guest: 'G', rev: 1, created: SV, createdBy: k(e), updated: SV, updatedBy: k(e) }, { guest: 'G', rev: 3, created: T, createdBy: k(who.editor), updated: SV, updatedBy: k(e), rooms: [{ type: 'A' }] }, { guest: 'G', rev: 3, created: 5, createdBy: k(e), updated: SV, updatedBy: k(e) },
  { payTo: 'I', no: 'PV-0003', rev: 1, created: SV, createdBy: k(e), updated: SV, updatedBy: k(e), kind: 'other', lines: [{ d: 'x', a: '1' }] }, { payTo: 'I', no: 'PV-0003', rev: 1, created: SV, createdBy: k(e), updated: SV, updatedBy: k(e), lines: [{ d: 'x'.repeat(301), a: '1' }] },
  { by: k(e), at: SV, why: 'because' }, { by: k(e), at: SV }, { by: 'other', at: SV, why: 'x' }, { by: k(e), at: SV, file: 'F', batch: 'B', date: '2026-12-30' }, { by: k(e), at: SV, file: 'F', batch: 'B', date: 'soon' },
  { bank: 'HNB', accNo: '9999999', code: '7083' }, { bank: 'HNB', accNo: '9999999', code: '7083', co: 'dmc', logo: 'data:image/png;base64,AAAA' }, { bank: 'HNB', accNo: 'x', code: '7083', zz: 1 }, { from: '1234567' }, 1006, 1004, 5e9, 1e10, 8];
const paths = ['lists/opLogSheets/o1', 'lists/opExpenseSheets/o1', 'lists/vehicleOwners/o1', 'lists/vehicleTypes/o1', 'lists/guides/o1', 'lists/restaurants/o1', 'lists/activities/o1', 'lists/nominalCodes/o1', 'guideFiles/o1', 'members/new@x,com', `members/${k(who.editor)}`, `members/${k(who.host)}`, `members/${k(OWNER)}`, `members/${k(who.editor)}/role`, `members/${k(who.editor)}/name`, 'members', 'settings', 'settings/name', 'settings/hostDel', 'counter', 'bookings', 'bookings/b1', 'bookings/b1/guest', 'bookings/b1/rev', 'bookings/b9', 'hotels/h1', 'hotels/h1/phone', 'hotels/h1/name', 'hotels/h9', 'hotels/h1/sales', 'hotels/h1/accName', 'hotelDetails/h1', 'hotelBank/h1', 'suppliers/s1', 'suppliers/s9', 'suppliers/s1/bank', 'lists/fileHandlers/l1', 'lists/x1/l1', 'lists/newList/l9', 'lists/fileHandlers/l1/name', 'tours/T1', 'tours/T9', 'payments/p1', 'payments/p9', 'payments/p1/no', 'payments', 'payCancels/p1', 'payCancels/p2', 'payCancels/p9', 'paySent/p1', 'paySent/p2', 'paySent/p9', 'payCounters/123456', 'payCounters/777777', 'payCounter', 'payFile', 'ourBanks/o1', 'ourBanks/o9', 'ourBanks/o1/logo', 'expenseCodes/HB', 'expenseCodes/ZZ', 'nowhere', 'nowhere/x', ''];
const ask = async (m, p, tok, body) => { const r = await fetch(`${H}/${p}.json?${NS}&auth=${tok}`, { method: m, body: body && JSON.stringify(body) }); const t = await r.text(); return { ok: r.ok, status: r.status, t }; };
await fetch(`${H}/.settings/rules.json?${NS}`, { method: 'PUT', headers: own, body: raw }).then(async (r) => { if (!r.ok) throw new Error(await r.text()); });
const reset = () => fetch(`${H}/.json?${NS}`, { method: 'PUT', headers: own, body: JSON.stringify(start) }); await reset();
let wrong = 0, yes = 0, n = 0;
const flip = (what, a, b, more) => { n++; if (b) yes++; if (a !== b) { wrong++; if (wrong <= 12) console.log('DIFFERENT', what, 'ours', a, 'firebase', b, more); } };
for (const [r, e] of [...Object.entries(who), ['unverified', who.owner]]) for (const s of ['reservations', 'reservationsTest', 'other']) for (const p of paths) {
  const ok = r !== 'unverified', full = [s, p].filter(Boolean).join('/'), a = await ask('GET', full, token(e, ok));
  flip(`read ${r} ${full}`, mayRead(rules, start, { uid: e, token: { email: e, email_verified: ok } }, Date.now(), full), a.ok);
}
for (let i = 0; i < N; i++) {
  const r = pick(Object.keys(who)), e = who[r], ok = rnd() > 0.03, s = pick(['reservations', 'reservationsTest', 'reservationsTest', 'other']), auth = { uid: e, token: { email: e, email_verified: ok } };
  const m = rnd() < 0.7 ? 1 : 2, ops = {}; for (let j = 0; j < m; j++) { const p = [s, pick(paths)].filter(Boolean).join('/'); ops[p] = pick(vals(e)); }
  if (rnd() < 0.2) { for (const x of Object.keys(ops)) delete ops[x]; const b = `${s}/bookings/b1/`; Object.assign(ops, { [b + 'hotel']: pick(['H', 5, null]), [b + 'rev']: pick([3, 3, 3, 4]), [b + 'updated']: SV, [b + 'updatedBy']: k(e), ...(rnd() < 0.5 ? { [`${s}/hotels/h1`]: { name: 'New' } } : {}) }); }
  let mine; try { mine = !!write(rules, start, auth, Date.now(), Object.entries(ops)); } catch (x) { if (x.status !== 400) throw x; mine = false; }
  const a = await ask('PATCH', '', token(e, ok), ops); if (a.ok) await reset(); else if (a.status !== 401 && a.status !== 400) { console.log(a.status, a.t); process.exit(1); }
  flip(`write ${r}${ok ? '' : ' unverified'}`, mine, a.ok, JSON.stringify(ops).slice(0, 400));
}
console.log(`${n} questions, ${yes} allowed by Firebase, ${wrong} different answers`); process.exit(wrong ? 1 : 0);
