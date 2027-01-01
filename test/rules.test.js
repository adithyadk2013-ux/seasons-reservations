/* Checks who may read and change what in the reservations app.
   Run with:  npx firebase-tools emulators:exec --only database --project demo-res "node --test test/rules.test.js"
   (Needs Java. Without the emulator these checks are skipped.) */
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), path = require('path');
const HOST = process.env.FIREBASE_DATABASE_EMULATOR_HOST;
const DB = 'rules-' + process.pid, OWNER = 'boss@example.com', NOW = { '.sv': 'timestamp' };
const key = (mail) => mail.replaceAll('.', ',');
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const token = (email, ok = true) => b64({ alg: 'none', typ: 'JWT' }) + '.' + b64({ sub: email || 'anon', user_id: email || 'anon', aud: 'demo-res', iss: 'https://securetoken.google.com/demo-res', iat: 1, exp: 9999999999, ...(email ? { email, email_verified: ok } : {}), firebase: { sign_in_provider: 'x', identities: {} } }) + '.';
const call = async (as, method, at, body) => {
  const r = await fetch(`http://${HOST}/${at}.json?ns=${DB}${as && as !== 'owner' ? '&auth=' + as : ''}`, { method, headers: as === 'owner' ? { Authorization: 'Bearer owner' } : {}, body: body === undefined ? undefined : JSON.stringify(body) });
  return r.status;
};
const yes = async (...a) => assert.equal(await call(...a), 200, a.slice(1, 3).join(' '));
const no = async (...a) => assert.ok([400, 401, 403].includes(await call(...a)), 'should be refused: ' + a.slice(1, 3).join(' '));
const who = { owner: token(OWNER), host: token('host@x.com'), editor: token('ed.it@x.com'), viewer: token('view@x.com'), stranger: token('nobody@x.com'), guest: token('') };
const booking = (mail, more) => ({ guest: 'Ann', rev: 1, created: NOW, createdBy: key(mail), updated: NOW, updatedBy: key(mail), ...more });

for (const R of ['reservations/', 'reservationsTest/']) test(R + ' access', { skip: !HOST && 'no emulator' }, async (t) => {
  const M = R + 'members/';
  const rules = fs.readFileSync(path.join(__dirname, '../database.rules.json'), 'utf8').replaceAll('put-your-email-here', OWNER);
  assert.equal(await call('owner', 'PUT', '.settings/rules', JSON.parse(rules)), 200);

  await t.test('only the owner can start it', async () => {
    await no(who.stranger, 'PUT', M + key('nobody@x.com'), { role: 'owner', name: 'N' });
    await no(token(OWNER, false), 'PUT', M + key(OWNER), { role: 'owner', name: 'N' });
    await yes(who.owner, 'PUT', M + key(OWNER), { role: 'owner', name: 'Boss' });
    await yes(who.owner, 'PUT', M + key('host@x.com'), { role: 'host', name: 'H' });
  });
  await t.test('hosts add editors and viewers, not hosts', async () => {
    await yes(who.host, 'PUT', M + key('ed.it@x.com'), { role: 'editor', name: 'E' });
    await yes(who.host, 'PUT', M + key('view@x.com'), { role: 'viewer', name: 'V' });
    await no(who.host, 'PUT', M + key('new@x.com'), { role: 'host', name: 'X' });
    await no(who.host, 'PUT', M + key('host@x.com'), { role: 'owner', name: 'H' });
    await no(who.host, 'DELETE', M + key(OWNER));
    await no(who.owner, 'DELETE', M + key(OWNER));
    await no(who.owner, 'PUT', M + key('ed.it@x.com'), { role: 'owner', name: 'E' });
    await no(who.editor, 'PUT', M + key('ed.it@x.com'), { role: 'host', name: 'E' });
    await no(who.viewer, 'PUT', M + key('view@x.com'), { role: 'editor', name: 'V' });
  });
  await t.test('members see everything, others nothing', async () => {
    for (const at of ['bookings', 'settings', 'members', 'counter', 'hotels']) {
      for (const w of ['owner', 'host', 'editor', 'viewer']) await yes(who[w], 'GET', R + at);
      for (const w of ['stranger', 'guest']) await no(who[w], 'GET', R + at);
      await no(token('view@x.com', false), 'GET', R + at);
      await no(null, 'GET', R + at);
    }
    await no(who.owner, 'GET', 'reservations');
    await yes(who.stranger, 'GET', M + key('nobody@x.com'));
    await no(who.stranger, 'GET', M + key('view@x.com'));
  });
  await t.test('editors write bookings, viewers do not', async () => {
    const B = R + 'bookings/b1';
    await no(who.viewer, 'PUT', B, booking('view@x.com'));
    await no(who.stranger, 'PUT', B, booking('nobody@x.com'));
    await no(who.guest, 'PUT', B, booking('x'));
    await no(who.editor, 'PUT', B, booking('host@x.com'));
    await yes(who.editor, 'PUT', B, booking('ed.it@x.com', { created: 5, rooms: [{ type: 'DBL', n: '1' }], nights: 2, showPay: true, reason: 'Guest asked' }));
    const next = (o) => booking('host@x.com', { created: 5, createdBy: key('ed.it@x.com'), ...o });
    await no(who.host, 'PUT', B, next({ rev: 1 }));
    await no(who.host, 'PUT', B, next({ rev: 3 }));
    await no(who.host, 'PUT', B, next({ rev: 2, created: 6 }));
    await yes(who.host, 'PUT', B, next({ rev: 2 }));
    await no(who.viewer, 'DELETE', B);
    await no(who.editor, 'DELETE', B);
    /* In the testing copy a reservation is cancelled instead; only the owner deletes. */
    if (R === 'reservationsTest/') { await no(who.host, 'DELETE', B); await yes(who.owner, 'DELETE', B); } else await yes(who.host, 'DELETE', B);
  });
  await t.test('settings and voucher numbers', async () => {
    await no(who.editor, 'PUT', R + 'settings', { name: 'Co' });
    await yes(who.host, 'PUT', R + 'settings', { name: 'Co' });
    await no(who.viewer, 'PUT', R + 'counter', 1001);
    await yes(who.editor, 'PUT', R + 'counter', 1001);
    await no(who.editor, 'PUT', R + 'counter', 1000);
  });
  await t.test('hotels: editors add and change, hosts delete', async () => {
    const H = R + 'hotels/h1';
    await no(who.viewer, 'PUT', H, { name: 'Sea' });
    await no(who.stranger, 'PUT', H, { name: 'Sea' });
    await no(who.editor, 'PUT', H, { name: '' });
    await no(who.editor, 'PUT', H, { name: 'Sea', extra: 1 });
    await yes(who.editor, 'PUT', H, { name: 'Sea', phone: '1', email: '' });
    await yes(who.editor, 'PUT', H, { name: 'Sea View', address: 'Galle', sales: [{ name: 'A', phone: '1', email: '' }, { name: 'B' }], accounts: [{ name: 'C', email: 'c@x.com' }] });
    await no(who.editor, 'PUT', H, { name: 'Sea View', sales: [{ phone: '1' }] });
    await no(who.editor, 'PUT', H, { name: 'Sea View', accounts: [{ phone: '1' }] });
    await no(who.editor, 'PUT', H, { name: 'Sea View', sales: { x: { name: 'A' } } });
    await no(who.editor, 'PUT', H, { name: 'Sea View', sales: [{ name: 'A', extra: 1 }] });
    await no(who.stranger, 'GET', R + 'hotelDetails');
    await yes(who.viewer, 'GET', R + 'hotelDetails');
    await no(who.owner, 'PUT', R + 'hotelDetails', 1);
    await no(who.editor, 'DELETE', H);
    await yes(who.host, 'DELETE', H);
  });
  await t.test('saved lists: editors add and change, hosts delete', async () => {
    const L = R + 'lists/fileHandlers/a';
    await no(who.viewer, 'PUT', L, { name: 'N' });
    await no(who.stranger, 'GET', R + 'lists');
    await no(who.editor, 'PUT', L, { phone: '1' });
    await no(who.editor, 'PUT', L, { name: 'N', phone: 1 });
    await no(who.editor, 'PUT', R + 'lists/bad-name/a', { name: 'N' });
    await yes(who.editor, 'PUT', L, { name: 'N', phone: '070' });
    await yes(who.viewer, 'GET', R + 'lists');
    await no(who.editor, 'DELETE', L);
    await yes(who.host, 'DELETE', L);
  });
  await t.test('a removed person loses access', async () => {
    await yes(who.host, 'DELETE', M + key('ed.it@x.com'));
    await no(who.editor, 'GET', R + 'bookings');
  });
  await t.test('accounts people and payment vouchers', async () => {
    const acc = token('acc@x.com'), full = token('full@x.com'), res = token('res@x.com'), view = token('v2@x.com'), P = R + 'payments/';
    for (const [m, role] of [['acc@x.com', 'accounts'], ['full@x.com', 'full'], ['res@x.com', 'editor'], ['v2@x.com', 'viewer']]) await yes(who.host, 'PUT', M + key(m), { role, name: 'N' });
    await no(who.host, 'PUT', M + key('bad@x.com'), { role: 'boss', name: 'N' });
    await no(acc, 'PUT', M + key('acc@x.com'), { role: 'full', name: 'N' });
    const pay = (mail, more) => ({ payTo: 'Hotel', no: 'PV-1', rev: 1, created: NOW, createdBy: key(mail), updated: NOW, updatedBy: key(mail), lines: [{ d: 'Room', a: '10' }], ...more });
    await yes(acc, 'PUT', P + 'a1', pay('acc@x.com')); await yes(full, 'PUT', P + 'a2', pay('full@x.com')); await yes(who.host, 'PUT', P + 'a3', pay('host@x.com'));
    await no(res, 'PUT', P + 'a4', pay('res@x.com')); await no(view, 'PUT', P + 'a4', pay('v2@x.com')); await no(acc, 'PUT', P + 'a1', pay('acc@x.com'));
    /* Once saved, nobody changes it, not even the owner. */
    for (const w of [[acc, 'acc@x.com'], [full, 'full@x.com'], [who.host, 'host@x.com'], [who.owner, 'boss@example.com']]) { await no(w[0], 'PUT', P + 'a1', pay(w[1], { rev: 2, createdBy: key('acc@x.com') })); await no(w[0], 'PATCH', P + 'a1', { payTo: 'Other', rev: 2, updated: NOW, updatedBy: key(w[1]) }); await no(w[0], 'PUT', P + 'a1/payTo', 'Other'); }
    for (const w of [acc, full, view, who.host, who.owner]) await yes(w, 'GET', R + 'payments');
    for (const w of [res, who.stranger]) await no(w, 'GET', R + 'payments');
    await no(acc, 'DELETE', P + 'a1'); await no(full, 'DELETE', P + 'a1'); await no(who.host, 'DELETE', P + 'a1');
    /* Bank files: a voucher goes into one file only, and never when cancelled. */
    const B = R + 'paySent/', put = (mail) => ({ by: key(mail), at: NOW, file: 'HNB.xls', batch: 'b1', date: '2026-12-28' });
    await no(res, 'PUT', B + 'a2', put('res@x.com')); await no(view, 'PUT', B + 'a2', put('v2@x.com')); await no(acc, 'PUT', B + 'nothing', put('acc@x.com')); await no(acc, 'PUT', B + 'a2', put('full@x.com'));
    await yes(acc, 'PUT', B + 'a2', put('acc@x.com')); await no(full, 'PUT', B + 'a2', put('full@x.com')); await no(acc, 'PATCH', R + 'paySent', { a2: put('acc@x.com'), a3: put('acc@x.com') });
    await no(acc, 'DELETE', B + 'a2'); await yes(who.host, 'DELETE', B + 'a2'); await yes(view, 'GET', R + 'paySent'); await no(res, 'GET', R + 'paySent');
    await no(acc, 'PUT', R + 'payFile', { from: '0123456789' }); await yes(who.host, 'PUT', R + 'payFile', { from: '0123456789' }); await no(who.host, 'PUT', R + 'payFile', { from: '01 23' }); await no(res, 'GET', R + 'payFile'); await yes(acc, 'GET', R + 'payFile');
    /* The company's own accounts: seen by people who make payments, changed by hosts and the owner. */
    const O = R + 'ourBanks', own = { bank: 'HNB', accNo: '0123456789', code: '7083' };
    await no(acc, 'PUT', O + '/x1', own); await no(full, 'PUT', O + '/x1', own); await yes(who.host, 'PUT', O + '/x1', own); await yes(who.host, 'PUT', O + '/x1', { ...own, logo: 'data:image/png;base64,AAAA' }); await no(who.host, 'PUT', O + '/x1', { ...own, logo: 'https://x.com/a.png' }); await no(who.host, 'PUT', O + '/x1', { ...own, logo: 'data:image/png;base64,' + 'A'.repeat(150000) }); await no(acc, 'PUT', O + '/x1/logo', 'data:image/png;base64,AAAA'); await no(who.host, 'PUT', O + '/x2', { ...own, accNo: '01 2' }); await no(who.host, 'PUT', O + '/x2', { ...own, code: '7' }); await no(who.host, 'PUT', O + '/x2', { ...own, more: 'x' });
    await yes(acc, 'GET', O); await no(res, 'GET', O); await no(acc, 'DELETE', O + '/x1'); await yes(who.host, 'DELETE', O + '/x1');
    /* Each account of ours counts its own vouchers, and only upwards. An account can belong to one of the companies. */
    const N = R + 'payCounters/'; await yes(acc, 'PUT', N + '0123456789', 1); await yes(full, 'PUT', N + '0123456789', 2); await no(acc, 'PUT', N + '0123456789', 2); await no(acc, 'PUT', N + '0123456789', 1); await yes(acc, 'PUT', N + '555000', 1); await no(res, 'PUT', N + '555000', 2); await no(view, 'PUT', N + '555000', 2); await no(acc, 'PUT', N + 'abc', 1); await no(who.host, 'DELETE', N + '555000'); await yes(acc, 'GET', R + 'payCounters'); await no(res, 'GET', R + 'payCounters');
    await yes(who.host, 'PUT', O + '/x2', { ...own, co: 'lb' }); await no(who.host, 'PUT', O + '/x2', { ...own, co: 'zz' }); await yes(who.host, 'DELETE', O + '/x2');
    /* Expense codes: added by people who make payments, never changed, deleted by hosts and the owner. */
    const X = R + 'expenseCodes/'; await yes(acc, 'PUT', X + 'HB', 'Hotel Booking'); await yes(full, 'PUT', X + 'A-1', 'Air'); await no(acc, 'PUT', X + 'HB', 'Changed'); await no(who.host, 'PUT', X + 'HB', 'Changed');
    for (const [w, k, v] of [[res, 'RR', 'x'], [view, 'RR', 'x'], [who.stranger, 'RR', 'x'], [acc, 'low', 'x'], [acc, 'ABCDEFGHIJK', 'x'], [acc, 'RR', ''], [acc, 'RR', 5], [acc, 'RR', 'x'.repeat(201)]]) await no(w, 'PUT', X + k, v);
    await yes(acc, 'GET', R + 'expenseCodes'); await yes(view, 'GET', R + 'expenseCodes'); await no(res, 'GET', R + 'expenseCodes'); await no(acc, 'DELETE', X + 'HB'); await yes(who.host, 'DELETE', X + 'HB');
    /* Cancelled once, for good; only the owner deletes. */
    const C = R + 'payCancels/', off = (mail, more) => ({ by: key(mail), at: NOW, why: 'wrong hotel', ...more });
    for (const [w, m] of [[res, 'res@x.com'], [view, 'v2@x.com']]) await no(w, 'PUT', C + 'a1', off(m));
    await no(acc, 'PUT', C + 'nothing', off('acc@x.com')); await no(acc, 'PUT', C + 'a1', off('full@x.com')); await no(acc, 'PUT', C + 'a1', off('acc@x.com', { why: 'x'.repeat(501) }));
    await yes(acc, 'PUT', C + 'a1', off('acc@x.com')); await yes(full, 'PUT', C + 'a2', off('full@x.com')); await no(acc, 'PUT', B + 'a2', put('acc@x.com')); await yes(who.host, 'PUT', C + 'a3', off('host@x.com'));
    await no(full, 'PUT', C + 'a1', off('full@x.com')); for (const w of [acc, full, who.host]) await no(w, 'DELETE', C + 'a1');
    await yes(view, 'GET', R + 'payCancels'); await no(res, 'GET', R + 'payCancels');
    await yes(who.owner, 'PATCH', R.replace(/\/$/, ''), { 'payments/a1': null, 'payCancels/a1': null });
    await yes(acc, 'GET', R + 'bookings'); await no(acc, 'PUT', R + 'bookings/zz1', booking('acc@x.com')); await yes(full, 'PUT', R + 'bookings/zz1', booking('full@x.com'));
    await yes(acc, 'PUT', R + 'payCounter', 5); await no(res, 'PUT', R + 'payCounter', 6); await no(acc, 'PUT', R + 'counter', 999999);
  });
  await t.test('hotel bank details: accounts people add and edit, not delete', async () => {
    const acc = token('acc@x.com'), H = R + 'hotels/bank1', h = { name: 'Bank Inn', accName: 'Bank Inn Ltd', accNo: '0012', bank: 'BOC', branch: 'Kandy' };
    await yes(acc, 'GET', R + 'hotelBank'); await no(who.stranger, 'GET', R + 'hotelBank'); await no(who.owner, 'PUT', R + 'hotelBank', 1);
    for (const w of [acc, token('full@x.com'), token('res@x.com'), who.host]) await yes(w, 'PUT', H, { ...h, accName2: 'B', accNo2: '99', bank2: 'HNB', branch2: 'Galle' });
    await no(token('v2@x.com'), 'PUT', H, h); await no(acc, 'PUT', H, { ...h, accNo: 12 }); await no(acc, 'PUT', H, { ...h, accNo2: 12 }); await no(acc, 'PUT', H, { ...h, bank: 'x'.repeat(501) });
    await no(acc, 'DELETE', H); await yes(who.host, 'DELETE', H);
  });
  await t.test('suppliers: only people who make payments', async () => {
    const acc = token('acc@x.com'), full = token('full@x.com'), H = R + 'suppliers/sup1', h = { name: 'Lanka Vans', accName: 'Lanka Vans Ltd', accNo: '0099', bank: 'HNB', branch: 'Galle' };
    for (const w of [acc, full, who.host, who.owner]) { await yes(w, 'PUT', H, h); await yes(w, 'GET', R + 'suppliers'); }
    for (const w of [token('res@x.com'), token('v2@x.com'), who.stranger]) { await no(w, 'PUT', H, h); await no(w, 'GET', R + 'suppliers'); }
    await no(acc, 'PUT', H, { accNo: '1' }); await no(acc, 'PUT', H, { ...h, accNo: 12 }); await no(acc, 'PUT', H, { ...h, bank: 'x'.repeat(201) });
    await no(acc, 'DELETE', H); await no(full, 'DELETE', H); await yes(who.host, 'DELETE', H);
  });
  await t.test('tour names: one at a time; only the owner sees and deletes', async () => {
    const T = R + 'tours/', acc = token('acc@x.com');
    await yes(who.owner, 'PUT', T + 'zt1', 'Ann'); await yes(acc, 'PUT', T + 'zt2', 'Bob'); await yes(acc, 'GET', T + 'zt1');
    for (const w of [who.host, acc, token('full@x.com'), token('res@x.com')]) { await no(w, 'GET', R + 'tours'); await no(w, 'DELETE', T + 'zt1'); }
    await yes(who.owner, 'GET', R + 'tours');
    await no(who.stranger, 'GET', T + 'zt1'); await no(token('v2@x.com'), 'PUT', T + 'zt1', 'X'); await no(who.owner, 'PUT', T + 'zt1', { a: 1 }); await yes(who.owner, 'PATCH', R + 'tours', { zt1: null, zt9: 'Ann B' }); await yes(who.owner, 'DELETE', T + 'zt9');
  });
});

test('guide pictures: for the people of the operation vouchers only', { skip: !HOST }, async () => {
  for (const R of ['reservations/', 'reservationsTest/']) {
    const G = R + 'guideFiles/', jpg = 'data:image/jpeg;base64,AAAA', pdf = 'data:application/pdf;base64,AAAA', full = token('full@x.com'), viewer = token('view@x.com');
    await yes(who.owner, 'PATCH', R + 'members', { 'full@x,com': { role: 'full', name: 'F' }, 'view@x,com': { role: 'viewer', name: 'V' }, 'acc@x,com': { role: 'accounts', name: 'A' }, 'res@x,com': { role: 'editor', name: 'R' } });
    await yes(full, 'PUT', G + 'g1', { photo: jpg, licence: pdf }); await yes(viewer, 'GET', G + 'g1'); await yes(who.host, 'PUT', G + 'g1/licence', jpg); await no(viewer, 'PUT', G + 'g1/photo', jpg);
    for (const w of [token('acc@x.com'), token('res@x.com'), who.stranger]) { await no(w, 'GET', G + 'g1'); await no(w, 'PUT', G + 'g1/photo', jpg); await no(w, 'DELETE', G + 'g1'); }
    for (const [k, v] of [['photo', pdf], ['licence', 'data:text/html;base64,AAAA'], ['x', jpg], ['photo', jpg + 'A'.repeat(400000)]]) await no(full, 'PUT', G + 'g1/' + k, v);
    await yes(full, 'DELETE', G + 'g1');
  }
});

test('the rules are short enough to paste, and allow nothing beside the two apps', { skip: !HOST }, async () => {
  const short = JSON.stringify(JSON.parse(fs.readFileSync(path.join(__dirname, '../database.rules.json'), 'utf8'))); assert.ok(short.length < 19500, 'some phones cut a paste off at 20,000 characters');
  const me = key(OWNER); for (const s of ['other', 'reservationsX', 'xreservations']) await no(token(OWNER), 'PUT', s + '/members/' + me, { role: 'owner', name: 'B' });
});
