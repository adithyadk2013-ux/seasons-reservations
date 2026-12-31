/* Stands in for vendor/firebase.min.js on AWS. It offers the same functions, so the app itself is the same file in both places.
   Sign-in goes to Amazon Cognito; the data goes to /api/db on the same address (aws/server). */
window.FB = (function () {
  const cfg = () => window.SETUP.firebase.aws, KEY = 'opsSignIn', err = (code, m) => Object.assign(new Error(m || code), { code });
  const store = { get() { try { return JSON.parse(localStorage.getItem(KEY)) || null; } catch { return null; } }, set(v) { try { if (v) localStorage.setItem(KEY, JSON.stringify(v)); else localStorage.removeItem(KEY); } catch { /* private window */ } } };
  const wait = (ms) => new Promise((y) => { setTimeout(y, ms); });

  /* ---------- sign-in ---------- */
  const CODES = { NotAuthorizedException: 'auth/invalid-credential', UserNotFoundException: 'auth/invalid-credential', UsernameExistsException: 'auth/email-already-in-use', InvalidPasswordException: 'auth/weak-password', LimitExceededException: 'auth/too-many-requests', TooManyRequestsException: 'auth/too-many-requests', TooManyFailedAttemptsException: 'auth/too-many-requests' };
  async function cognito(what, body) {
    let r, o; try { r = await fetch(cfg().signIn || `https://cognito-idp.${cfg().region}.amazonaws.com/`, { method: 'POST', headers: { 'content-type': 'application/x-amz-json-1.1', 'x-amz-target': 'AWSCognitoIdentityProviderService.' + what }, body: JSON.stringify({ ClientId: cfg().client, ...body }) }); o = await r.json().catch(() => ({})); } catch { throw err('auth/network-request-failed'); }
    if (r.ok) return o;
    const t = String(o.__type || '').split('#').pop(); if (t === 'NotAuthorizedException' && /attempts/i.test(o.message || '')) throw err('auth/too-many-requests');
    throw Object.assign(err(CODES[t] || (r.status >= 500 ? 'auth/network-request-failed' : 'auth/' + (t || r.status)), o.message), { type: t });
  }
  const claims = (t) => JSON.parse(decodeURIComponent(atob(t.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')).split('').map((c) => '%' + c.charCodeAt(0).toString(16).padStart(2, '0')).join('')));
  const auth = { currentUser: null }, hears = []; let ready = false, tok = null, hold = null, renewing = null, mailed = '';
  const tell = () => { ready = true; hears.forEach((f) => f(auth.currentUser)); };
  const names = 'opsName:', nameOf = (m) => { try { return localStorage.getItem(names + m) || ''; } catch { return ''; } };
  function person(email, ok, uid) { return { uid: uid || email, email, emailVerified: ok, displayName: nameOf(email) || null, getIdToken: (force) => token(force) }; }
  function got({ AuthenticationResult: r }, refresh) {
    const c = claims(r.IdToken); tok = { id: r.IdToken, until: c.exp * 1000, refresh: r.RefreshToken || refresh }; hold = null;
    store.set({ refresh: tok.refresh, email: c.email, uid: c.sub }); return c;
  }
  const pass = (mail, pw) => cognito('InitiateAuth', { AuthFlow: 'USER_PASSWORD_AUTH', AuthParameters: { USERNAME: mail, PASSWORD: pw } });
  function gone() { tok = null; hold = null; store.set(null); auth.currentUser = null; closeAll(); tell(); }
  /* A sign-in lasts an hour and is renewed by itself. When that is refused, the person has to sign in again. */
  function token(force) {
    if (tok && tok.id && !force && tok.until - Date.now() > 3e5) return Promise.resolve(tok.id);
    if (!tok || !tok.refresh) return Promise.reject(err('auth/user-token-expired'));
    if (!renewing) renewing = cognito('InitiateAuth', { AuthFlow: 'REFRESH_TOKEN_AUTH', AuthParameters: { REFRESH_TOKEN: tok.refresh } }).then((r) => { got(r, tok.refresh); return tok.id; }).catch((e) => { if (tok && tok.id && tok.until > Date.now() + 1e4 && e.code === 'auth/network-request-failed') return tok.id; if (e.type === 'NotAuthorizedException' || e.type === 'UserNotFoundException') gone(); throw e; }).finally(() => { renewing = null; });
    return renewing;
  }
  function getAuth() {
    const s = store.get(); if (s && s.refresh) { tok = { refresh: s.refresh, until: 0 }; auth.currentUser = person(s.email, true, s.uid); }
    setTimeout(tell); return auth;
  }
  function onAuthStateChanged(a, f) { hears.push(f); if (ready) setTimeout(() => f(auth.currentUser)); return () => { hears.splice(hears.indexOf(f), 1); }; }
  async function signInWithEmailAndPassword(a, mail, pw) {
    mail = mail.trim().toLowerCase(); let u;
    try { const c = got(await pass(mail, pw)); u = person(c.email, true, c.sub); } catch (e) {
      if (e.type === 'PasswordResetRequiredException') return sendPasswordResetEmail(a, mail);
      if (e.type !== 'UserNotConfirmedException') throw e; hold = { mail, pw }; u = person(mail, false);
    }
    auth.currentUser = u; tell(); return { user: u };
  }
  async function createUserWithEmailAndPassword(a, mail, pw) {
    mail = mail.trim().toLowerCase(); await cognito('SignUp', { Username: mail, Password: pw, UserAttributes: [{ Name: 'email', Value: mail }] });
    hold = { mail, pw }; mailed = mail; const u = auth.currentUser = person(mail, false); tell(); return { user: u };
  }
  async function updateProfile(u, { displayName }) { u.displayName = displayName; try { localStorage.setItem(names + u.email, displayName || ''); } catch { /* private window */ } }
  /* Creating the account already sends the email. It holds a code, which is typed in by reload(). */
  async function sendEmailVerification(u) { if (mailed === u.email) { mailed = ''; return; } await cognito('ResendConfirmationCode', { Username: u.email }); }
  async function reload(u) {
    if (u.emailVerified || !hold) return;
    const { mail, pw } = hold, enter = async () => { const c = got(await pass(mail, pw)); u.emailVerified = true; u.uid = c.sub; };
    try { await enter(); return; } catch (e) { if (e.type !== 'UserNotConfirmedException') throw e; }
    await ask(mail, { title: 'Confirm your email', text: 'Type the code that was sent to ', go: 'Confirm' }, async (code) => { await cognito('ConfirmSignUp', { Username: mail, ConfirmationCode: code }); await enter(); });
  }
  async function signOut() { const r = tok && tok.refresh; gone(); if (r) await cognito('RevokeToken', { Token: r }).catch(() => {}); }
  async function sendPasswordResetEmail(a, mail) {
    mail = mail.trim().toLowerCase();
    try { await cognito('ForgotPassword', { Username: mail }); } catch (e) { if (e.type !== 'InvalidParameterException' && e.type !== 'UserNotFoundException') throw e; }
    await ask(mail, { title: 'Choose a new password', text: 'If that email has an account, a code was sent to ', go: 'Save and sign in', pw: true }, async (code, pw) => { await cognito('ConfirmForgotPassword', { Username: mail, ConfirmationCode: code, Password: pw }); await signInWithEmailAndPassword(auth, mail, pw); });
  }
  /* Cognito sends codes, not links, so there is a small window to type them in. */
  const WRONG = { CodeMismatchException: 'That code is not right.', ExpiredCodeException: 'That code is not right, or it is too old. Press Cancel and ask for a new one.', 'auth/weak-password': 'Choose a longer password.', 'auth/too-many-requests': 'Too many tries. Wait a few minutes.', 'auth/network-request-failed': 'No internet connection.' };
  function ask(mail, w, work) {
    return new Promise((yes) => {
      const d = document.createElement('dialog'); d.id = 'pwd'; d.style.cssText = 'border:0;border-radius:14px;padding:20px;max-width:400px;width:calc(100% - 32px);box-sizing:border-box;box-shadow:0 12px 40px #0004;background:var(--card);color:var(--tx)';
      d.innerHTML = `<form><h2 style="margin-top:0">${w.title}</h2><div>${w.text}<b></b>. Check spam too.</div><label for="pw_c">Code from the email</label><input id="pw_c" inputmode="numeric" autocomplete="one-time-code" required maxlength="20">${w.pw ? '<label for="pw_n">New password (8 or more)</label><input id="pw_n" type="password" autocomplete="new-password" minlength="8" maxlength="99" required>' : ''}<div class="row"><button class="p">${w.go}</button><button type="button">Cancel</button></div><div class="m err" role="alert"></div></form>`;
      d.querySelector('b').textContent = mail; const [go, x] = d.querySelectorAll('button'), m = d.querySelector('[role=alert]');
      const end = () => { d.remove(); yes(); }; x.onclick = end; d.oncancel = end;
      d.querySelector('form').onsubmit = async (e) => {
        e.preventDefault(); go.disabled = true; m.textContent = '';
        try { await work(d.querySelector('#pw_c').value.trim(), w.pw && d.querySelector('#pw_n').value); end(); } catch (y) { m.textContent = WRONG[y.type] || WRONG[y.code] || 'Could not do that. Try again.'; go.disabled = false; }
      };
      document.body.append(d); d.showModal(); d.querySelector('#pw_c').focus();
    });
  }

  /* ---------- data: tree holds what this page listens to, as it was at version v ---------- */
  const NOW = { '.sv': 'timestamp' }, serverTimestamp = () => ({ ...NOW }), parts = (p) => String(p).split('/').filter(Boolean), isObj = (v) => v !== null && typeof v === 'object';
  const inside = (a, b) => b === '' || a === b || a.startsWith(b + '/'), dig = (t, p) => { let v = t; for (const k of parts(p)) { if (!isObj(v) || !Object.hasOwn(v, k)) return null; v = v[k]; } return v === undefined ? null : v; };
  function put(o, s, v) { if (!s.length) return v; const n = isObj(o) ? { ...o } : {}, x = put(Object.hasOwn(n, s[0]) ? n[s[0]] : null, s.slice(1), v); if (x === null || x === undefined) delete n[s[0]]; else n[s[0]] = x; return Object.keys(n).length ? n : null; }
  /* Numbered things come back as a list when most of the numbers are there, as Firebase does. */
  function out(v) {
    if (!isObj(v)) return v; const k = Object.keys(v), top = k.every((x) => /^(0|[1-9]\d{0,8})$/.test(x)) ? Math.max(...k.map(Number)) : -1;
    if (top >= 0 && top < 2 * k.length) { const l = []; for (let i = 0; i <= top; i++) l.push(Object.hasOwn(v, i) ? out(v[i]) : null); return l; }
    /* In the order of the names, as Firebase does. */
    return Object.fromEntries(k.sort((x, y) => (x < y ? -1 : 1)).map((x) => [x, out(v[x])]));
  }
  const snapOf = (path, v) => ({ key: parts(path).pop() || null, exists: () => v !== null, val: () => out(v) });
  const ref = (d, path = '') => ({ path: parts(path).join('/'), get key() { return parts(this.path).pop() || null; } });
  const ABC = '-0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ_abcdefghijklmnopqrstuvwxyz'; let lastT = 0, lastR = [];
  function pushId() {
    let t = Date.now(), s = ''; if (t === lastT) { let i = 11; while (i >= 0 && lastR[i] === 63) lastR[i--] = 0; lastR[i]++; } else lastR = Array.from(crypto.getRandomValues(new Uint8Array(12)), (x) => x & 63);
    lastT = t; for (let i = 0; i < 8; i++) { s = ABC[t % 64] + s; t = Math.floor(t / 64); } return s + lastR.map((x) => ABC[x]).join('');
  }
  const push = (r) => ref(null, r.path + '/' + pushId());

  let tree = null, v = 0, subs = [], known = new Set(), line = Promise.resolve(), timer = 0, linked = null, round = 0; const nets = new Set();
  const link = (on) => { if (linked !== on) { linked = on; nets.forEach((f) => f(snapOf('connected', on))); } };
  function closeAll() { round++; subs = []; known = new Set(); tree = null; v = 0; clearTimeout(timer); }
  async function call(body, tries = 1) {
    let again = false;
    for (let i = 0; ; i++) {
      let r, o; const t = await token(again).catch((e) => { throw e.code === 'auth/network-request-failed' ? err('NET', 'No internet connection. Try again.') : err('PERMISSION_DENIED', 'PERMISSION_DENIED: Permission denied'); });
      try { r = await fetch('/api/db', { method: 'POST', headers: { 'content-type': 'application/json', 'x-auth': t }, body: JSON.stringify(body) }); o = await r.json(); } catch { r = null; }
      if (r && r.ok) { link(true); return o; }
      if (r && r.status === 401 && !again) { again = true; continue; }
      if (r && (r.status === 403 || r.status === 401)) { link(true); throw err('PERMISSION_DENIED', 'PERMISSION_DENIED: Permission denied'); }
      if (r && o && r.status < 500 && r.status !== 429) { link(true); throw Object.assign(err(o.code || 'BAD', o.message), 'value' in o ? { value: o.value } : {}); }
      /* The same request is sent again with the same id, so nothing can be saved twice. */
      if (i + 1 >= tries) { if (!r) link(false); throw err('NET', !r ? 'No internet connection. Try again.' : (o && o.message) || 'The server is busy. Try again.'); }
      await wait(700 * (i + 1));
    }
  }
  const tops = () => { const l = [...new Set(subs.map((s) => s.path))]; return l.filter((p) => !l.some((q) => q !== p && inside(p, q) && !denied.has(q))); };
  const denied = new Set();
  /* One request at a time, so what comes back always fits what is here. */
  function sync(w, tries) {
    const run = line.then(async () => {
      const mine = round, paths = tops(), news = paths.filter((p) => !known.has(p)); if (!w && !paths.length) return;
      const o = await call({ since: v, paths, fresh: news, ...(w ? { w } : {}) }, tries); if (mine !== round) return;
      const hit = []; o.ch.forEach(([p, x]) => { tree = put(tree, parts(p), x); hit.push(p); });
      Object.entries(o.full).forEach(([p, x]) => { if (!known.has(p) || JSON.stringify(dig(tree, p)) !== JSON.stringify(x)) hit.push(p); tree = put(tree, parts(p), x); known.add(p); });
      v = o.v; const off = [];
      o.deny.forEach((p) => { known.delete(p); tree = put(tree, parts(p), null); const own = subs.filter((s) => s.path === p); subs = subs.filter((s) => s.path !== p); if (subs.some((s) => inside(s.path, p))) { denied.add(p); setTimeout(() => denied.delete(p), 6e4); } off.push(...own); });
      subs.slice().forEach((s) => { if (paths.some((p) => inside(s.path, p) && known.has(p)) && (!s.told || hit.some((p) => inside(p, s.path) || inside(s.path, p)))) { s.told = true; if (subs.includes(s)) s.yes(snapOf(s.path, dig(tree, s.path))); } });
      off.forEach((s) => { if (s.no) s.no(err('PERMISSION_DENIED', 'permission_denied')); });
    });
    line = run.catch(() => {}); return run;
  }
  /* Looks for changes every few seconds, and less often while the page is not on the screen. */
  function next(ms) { clearTimeout(timer); timer = setTimeout(() => { const t = Date.now(); sync().catch(() => {}).finally(() => next(!subs.length ? 1000 : document.hidden ? 30000 : Math.max(cfg().every || 3000, (Date.now() - t) * 2))); }, ms); }
  let soon = 0; const now = () => { if (!soon) soon = setTimeout(() => { soon = 0; next(0); }, 5); };
  document.addEventListener('visibilitychange', () => { if (!document.hidden && subs.length) now(); }); addEventListener('online', () => { if (subs.length) now(); }); addEventListener('offline', () => link(false));
  function onValue(r, yes, no) {
    if (r.path === '.info/connected' || r.path === 'info/connected') { nets.add(yes); setTimeout(() => yes(snapOf('connected', linked !== false))); return () => nets.delete(yes); }
    const s = { path: r.path, yes, no, told: false }; subs.push(s); now();
    return () => { subs = subs.filter((x) => x !== s); if (!subs.some((x) => x.path === s.path)) known.delete(s.path); };
  }
  const rid = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (x) => x.toString(16).padStart(2, '0')).join('');
  const save = (ops, when) => sync({ id: rid(), ops, ...(when ? { when } : {}) }, 5);
  const set = (r, x) => save([[r.path, x === undefined ? null : x]]);
  const update = (r, o) => save(Object.entries(o).map(([k, x]) => [parts(r.path + '/' + k).join('/'), x === undefined ? null : x]));
  const remove = (r) => save([[r.path, null]]);
  async function get(r) { const o = await call({ since: 0, paths: [r.path], fresh: [r.path] }, 2); if (o.deny.length) throw err('PERMISSION_DENIED', 'Permission denied'); return snapOf(r.path, o.full[r.path]); }
  async function runTransaction(r, f) {
    let x = null;
    for (let i = 0; i < 25; i++) {
      const n = f(out(x)); if (n === undefined) return { committed: false, snapshot: snapOf(r.path, x) };
      try { await save([[r.path, n]], [r.path, x]); return { committed: true, snapshot: snapOf(r.path, n) }; } catch (e) { if (e.code !== 'CHANGED') throw e; x = e.value; }
    }
    throw err('BUSY', 'Too many people are saving at once. Try again.');
  }
  const same = (x) => x;
  return { byCode: true, initializeApp: same, getAuth, getDatabase: () => ({}), connectAuthEmulator() {}, connectDatabaseEmulator() {}, onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword, updateProfile, sendEmailVerification, sendPasswordResetEmail, reload, signOut, ref, push, onValue, get, set, update, remove, runTransaction, serverTimestamp };
})();
