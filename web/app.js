/* The shared version of Reservation-Voucher-System-Offline.html: the same screens, kept in Firebase instead of one browser.
   What each person may do is enforced by database.rules.json; the checks in here only decide which buttons to show. */
(function () {
  const $ = (i) => document.getElementById(i), { esc, fd, today, vno } = V, F = window.FB, cfg = window.SETUP.firebase;
  $('vs').textContent = V.css + PV.css; $('co').src = LOGO;
  if (!cfg) { $('aw').textContent = 'This app is not connected to its database yet. The steps are in README.md.'; return; }
  const fb = F.initializeApp(cfg), auth = F.getAuth(fb), db = F.getDatabase(fb);
  if (cfg.test) { F.connectAuthEmulator(auth, cfg.test.auth, { disableWarnings: true }); F.connectDatabaseEmulator(db, cfg.test.host, cfg.test.port); }
  /* setup.js names the section with the records. The previous app (web/old) has its own, so neither touches the other. */
  const home = window.SETUP.section || 'reservations';
  const at = (p) => F.ref(db, home + '/' + p);

  const ROLES = { owner: 'Owner', host: 'Host', full: 'Do all', editor: 'Reservation', accounts: 'Accounts', operation: 'Operation', viewer: 'View all' };
  const FM = { type: 'f_type', amendNo: 'f_amno', reason: 'f_why', hotel: 'f_hotel', tourNo: 'f_tno', voucherNo: 'f_vno', guest: 'f_guest', nationality: 'f_nat', date: 'f_date', checkin: 'f_cin', nights: 'f_nn', adults: 'f_ad', children: 'f_ch', infants: 'f_inf', remarks: 'f_rem', avbBy: 'f_avb', rateBy: 'f_rate', fileHandler: 'f_fh', reservation: 'f_rs', amend: 'f_am', payTerms: 'f_pt', otherInstr: 'f_oi' };
  const SM = { name: 's_name', addr: 's_addr', tel: 's_tel', email: 's_email', web: 's_web', avb: 's_avb', rate: 's_rate', fh: 's_fh', res: 's_res', pay: 's_pay', dreq: 's_dreq', dinstr: 's_dinstr', foot: 's_foot', opReg: 's_opreg', opOff: 's_opoff', opTel: 's_optel' };
  const NUM = { amendNo: 1, nights: 1, adults: 1, children: 1, infants: 1 }, ROOM = ['cat', 'type', 'n', 'basis', 'cur', 'rate'];
  Object.values(FM).forEach((i) => { if ($(i).tagName !== 'SELECT') $(i).maxLength = i === 'f_guest' ? 200 : 4000; });
  Object.values(SM).forEach((i) => { $(i).maxLength = 3000; });

  /* Nationality is a dropdown. Anything not in the list, such as text from an old booking, is kept under Other. */
  const natList = (a) => a.map((n) => `<option>${esc(n)}</option>`).join('');
  $('f_nat').innerHTML = `<option value="">Choose...</option><optgroup label="Most used">${natList(NATIONALITIES.COMMON)}</optgroup><option value="*">Other (type it)</option><optgroup label="All nationalities">${natList(NATIONALITIES.ALL)}</optgroup>`;
  const showOther = () => $('f_nato').classList.toggle('hide', $('f_nat').value !== '*');
  function setNat(v) {
    v = String(v ?? '').trim();
    const known = [...NATIONALITIES.COMMON, ...NATIONALITIES.ALL].find((n) => n.toLowerCase() === v.toLowerCase());
    $('f_nat').value = v && !known ? '*' : known || ''; $('f_nato').value = known ? '' : v; showOther();
  }
  const getNat = () => ($('f_nat').value === '*' ? $('f_nato').value.trim() : $('f_nat').value);
  $('f_nat').onchange = () => { showOther(); if ($('f_nat').value === '*') $('f_nato').focus(); };

  /* The title follows the voucher type; the amendment number is typed, and the next one is recommended. */
  function title() {
    const t = $('f_type').value;
    $('amrow').classList.toggle('hide', t !== 'Amendment');
    $('whyrow').classList.toggle('hide', !V.hasReason(t)); $('whyl').textContent = `Reason for ${t.toLowerCase()} (${t === 'Cancellation' ? 'required' : 'optional'})`;
    $('ft').textContent = 'RESERVATION VOUCHER - ' + V.type({ type: t, amendNo: $('f_amno').value }) + (editing ? ' (' + vno(editing) + ')' : '');
    showV();
  }
  /* Voucher numbers: tour number - running number, and - A2 for the second amendment.
     The booking keeps its running number for life. Only the owner may type another number. */
  let vnTyped = false, given = null;
  const joinV = (tour, n) => (tour ? tour + ' - ' : '') + n;
  const bareV = (b) => (b.type === 'Amendment' ? vno(b).replace(/ - A\d+$/, '') : vno(b)).trim();
  const suffix = () => ($('f_type').value === 'Amendment' && Number($('f_amno').value) > 0 ? ' - A' + Number($('f_amno').value) : '');
  /* An amendment started with + New belongs to the one booking that has the same tour number and hotel. */
  function relative() {
    const t = same($('f_tno').value), h = same($('f_hotel').value);
    if (editing || $('f_type').value !== 'Amendment' || !t || !h) return null;
    const l = bookings.filter((b) => vno(b) && same(b.tourNo) === t && same(b.hotel) === h);
    return new Set(l.map(bareV)).size === 1 ? l[0] : null;
  }
  function autoV() {
    const tour = $('f_tno').value.trim(), b = editing || given || relative();
    if (!b || !vno(b)) return '';
    if (editing && b.type === $('f_type').value && String(b.tourNo || '').trim() === tour && (Number(b.amendNo) || 0) === (Number($('f_amno').value) || 0)) return vno(b);
    /* A number that was not made this way, such as one the owner typed, keeps its text when the tour number changes. */
    const base = bareV(b), n = /(\d+)$/.exec(base);
    return (n && base === joinV(String(b.tourNo || '').trim(), n[1]) ? joinV(tour, n[1]) : base) + suffix();
  }
  function showV() {
    $('f_vno').readOnly = role !== 'owner'; $('vnl').textContent = role === 'owner' ? 'Voucher no (automatic - only you can change it)' : 'Voucher no (automatic)';
    if (role !== 'owner') vnTyped = false;
    if (!vnTyped) $('f_vno').value = autoV();
    $('f_vno').placeholder = joinV($('f_tno').value.trim() || 'Tour no', 'next number') + suffix();
  }

  /* One more than the highest amendment of this booking: the same voucher number, or the same tour number at the same hotel. */
  function nextAm() {
    const v = same(bareV({ type: $('f_type').value, voucherNo: $('f_vno').value })), t = same($('f_tno').value), h = same($('f_hotel').value);
    return Math.min(999, bookings.filter((b) => (editing && b.id === editing.id) || (v && same(bareV(b)) === v) || (t && h && same(b.tourNo) === t && same(b.hotel) === h)).reduce((m, b) => Math.max(m, Number(b.amendNo) || 0), 0) + 1);
  }
  let amTyped = false;
  function recommend() {
    if (view !== 'fw' || $('f_type').value !== 'Amendment') return;
    const n = nextAm(), kept = editing && editing.type === 'Amendment' && editing.amendNo;
    if (!amTyped) $('f_amno').value = kept || n;
    if (Number($('f_amno').value) === n) $('amhint').textContent = 'Recommended: ' + n + '. You can type another number.';
    else { $('amhint').innerHTML = `Next number: ${n} <button type="button" class="lk" id="amuse">Use ${n}</button>`; $('amuse').onclick = () => { $('f_amno').value = n; amTyped = dirty = true; recommend(); }; }
    title();
  }
  /* An amendment and a cancellation each keep their own reason, so changing the type never puts one under the other's name. */
  let whys = {}, whyOf = '';
  $('f_type').onchange = () => { whys[whyOf] = $('f_why').value; whyOf = $('f_type').value; $('f_why').value = whys[whyOf] || ''; amTyped = false; title(); recommend(); };
  $('f_amno').oninput = () => { amTyped = true; recommend(); };
  $('f_vno').oninput = () => { vnTyped = $('f_vno').value.trim() !== ''; };
  $('f_tno').oninput = showV;
  $('f_vno').onchange = $('f_tno').onchange = $('f_hotel').onchange = () => { showV(); recommend(); };

  /* Tour number to guest name. The database lets nobody list these; a name is given only for a complete tour number.
     Until its rules are published, the bookings on screen are used. */
  const tourKey = (t) => encodeURIComponent(String(t || '').replace(/\s+/g, '').toLowerCase()).replaceAll('.', '%2E');
  async function findTour(t) {
    const k = tourKey(t); if (!k || k.length > 300) return '';
    const saved = await Promise.race([F.get(at('tours/' + k)).then((s) => s.val(), () => ''), new Promise((ok) => { setTimeout(ok, 4000, ''); })]);
    if (saved) return saved;
    const b = (bookings || []).filter((x) => x.guest && tourKey(x.tourNo) === k).sort((a, c) => (c.updated || 0) - (a.updated || 0))[0];
    return b ? b.guest : '';
  }
  const saveTour = (t, guest) => { const k = tourKey(t); if (k && k.length <= 300 && guest) F.set(at('tours/' + k), guest.slice(0, 200)).catch(() => {}); };
  /* Fills the guest box from the tour number, but never replaces a name that someone typed. */
  function tourFill(tour, guest, hint) {
    let mine = '', t;
    $(tour).addEventListener('input', () => { clearTimeout(t); t = setTimeout(async () => {
      const asked = $(tour).value;
      if ($(guest).value && $(guest).value !== mine) return;
      const name = await findTour(asked);
      if ($(tour).value !== asked || ($(guest).value && $(guest).value !== mine)) return;
      $(guest).value = mine = name; $(hint).textContent = name ? 'Filled in from the tour number.' : '';
    }, 300); });
    $(guest).addEventListener('input', () => { mine = ''; $(hint).textContent = ''; });
    return () => { mine = ''; clearTimeout(t); $(hint).textContent = ''; };
  }
  /* The nationality comes from the newest reservation voucher of the same tour number, and never replaces one that someone chose. */
  let natMine = '', natT;
  const tourNat = (t) => { const k = tourKey(t), b = (bookings || []).filter((x) => k && x.nationality && tourKey(x.tourNo) === k).sort((a, c) => (c.updated || 0) - (a.updated || 0))[0]; return b ? b.nationality : ''; };
  const natOwn = () => { natMine = ''; $('nhint').textContent = ''; };
  $('f_tno').addEventListener('input', () => { clearTimeout(natT); natT = setTimeout(() => {
    if (getNat() && getNat() !== natMine) return;
    setNat(tourNat($('f_tno').value)); natMine = getNat(); $('nhint').textContent = natMine ? 'Filled in from the tour number.' : '';
  }, 300); });
  $('f_nat').addEventListener('input', natOwn); $('f_nato').addEventListener('input', natOwn);
  const newGuest = tourFill('f_tno', 'f_guest', 'ghint'), newTour = () => { newGuest(); clearTimeout(natT); natOwn(); clearTimeout(paxT); paxOwn = !!editing; paxMine = false; $('xhint').textContent = ''; clearTimeout(fhT); fhOwn = !!editing; fhMine = false; $('fhint').textContent = ''; };
  /* The people too, with the ages of the children: from the newest reservation voucher of the same tour number, only on a new voucher, and never over numbers that someone typed. */
  let paxOwn = false, paxMine = false, paxT;
  const PAX = { adults: 'f_ad', children: 'f_ch' }, PAX0 = { adults: 2, children: 0 };
  /* Infants are not asked for any more: those of an older voucher come in as children of 0 years. */
  const asKids = (b) => { const c = Number(b.children) || 0, n = Number(b.infants) || 0; return n ? { ...b, children: c + n, childAges: [...Array.from({ length: c }, (_, i) => String(b.childAges || '').split('|')[i] || ''), ...Array(Math.min(n, 30)).fill('0')].join('|') } : b; };
  $('f_tno').addEventListener('input', () => { clearTimeout(paxT); paxT = setTimeout(() => {
    if (paxOwn) return;
    const k = tourKey($('f_tno').value), b = (bookings || []).filter((x) => k && tourKey(x.tourNo) === k && ['adults', 'children', 'infants'].some((f) => Number(x[f]) > 0)).sort((a, c) => (c.updated || 0) - (a.updated || 0))[0];
    if (!b && !paxMine) return;
    const d = b ? asKids(b) : PAX0; Object.keys(PAX).forEach((f) => { $(PAX[f]).value = d[f] ?? ''; }); setAges(d);
    paxMine = !!b; $('xhint').textContent = b ? 'Filled in from the tour number.' : '';
  }, 300); });
  /* The file handler too, from the newest reservation voucher of the same tour number, only on a new voucher and never over one that someone chose.
     Another tour number brings the default from Settings back. */
  let fhOwn = false, fhMine = false, fhT;
  $('f_tno').addEventListener('input', () => { clearTimeout(fhT); fhT = setTimeout(() => {
    if (fhOwn) return;
    const k = tourKey($('f_tno').value), b = (bookings || []).filter((x) => k && x.fileHandler && tourKey(x.tourNo) === k).sort((a, c) => (c.updated || 0) - (a.updated || 0))[0];
    if (!b && !fhMine) return;
    $('f_fh').value = current('fileHandlers', b ? b.fileHandler : settings.fh) || ''; drawPicks();
    fhMine = !!b; $('fhint').textContent = b ? 'Filled in from the tour number.' : '';
  }, 300); });
  ['f_fh', 'f_fh_l'].forEach((i) => $(i).addEventListener('input', () => { fhOwn = true; $('fhint').textContent = ''; }));
  [...Object.values(PAX), 'f_ages'].forEach((i) => $(i).addEventListener('input', () => { paxOwn = true; $('xhint').textContent = ''; }));

  let me = '', role = null, bookings = null, settings = {}, people = {}, hotels = [], hotelsOff = false, moreOn = null, bankOn = null, suppliers = [], supOn = null, supStop = null, staff = {}, staffOn = null, cur = null, editing = null, view = 'aw';
  /* Every voucher as it is in the database. bookings and payments leave out the ones a host has deleted: those are only marked, in gone, until the owner deletes them for good. */
  let allB = null, allP = null, gone = {};
  const sift = () => { bookings = allB && allB.filter((b) => !gone[b.id]); payments = allP && allP.filter((p) => !gone[p.id]); };
  let payments = null, payOff = null, paySent = null, payFile = null, ourBanks = null, payStop = null, tab = 'res', opTab = 'she', payFrom = null; /* tab: res, ops or pay */
  let backTo = 'lw', dirty = false, saving = false, online = true, invite = '', stops = [], stopMe = null;

  const keyOf = (mail) => mail.trim().toLowerCase().replaceAll('.', ','), mailOf = (key) => String(key || '').replaceAll(',', '.');
  const nameOf = (key) => (people[key] && people[key].name) || mailOf(key) || 'someone';
  const seesOps = () => ['owner', 'host', 'full', 'operation', 'accounts', 'viewer'].includes(role), seesReg = () => seesOps() && role !== 'accounts'; /* Not the reservation people. Accounts only look at the vouchers and reports: the registrations show on their Suppliers page. */
  const canEdit = () => ['owner', 'host', 'full', 'editor'].includes(role), canPay = () => ['owner', 'host', 'full', 'accounts'].includes(role), seesPay = () => canPay() || role === 'viewer', canHotel = () => canEdit() || canPay(), canRun = () => ['owner', 'host'].includes(role);
  const say = (id, t, bad) => { $(id).textContent = t; $(id).classList.toggle('err', !!bad); };
  const when = (t) => { const d = new Date(t); return isNaN(d) ? '' : d.toLocaleString([], { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }); };
  const denied = (e) => /permission/i.test((e && e.code) + ' ' + (e && e.message));
  const why = (e) => (denied(e) ? 'You are not allowed to do that. Your role may have changed.' : (e && e.message) || 'Something went wrong. Try again.');
  /* Firebase waits for ever without a connection, so say so instead of hanging. */
  async function send(work) {
    if (!online) throw new Error('No internet connection. Nothing was saved.');
    let t;
    try { return await Promise.race([work(), new Promise((_, no) => { t = setTimeout(() => no(new Error('The connection is very slow. Check the list before trying again: it may still be saved.')), 20000); })]); } finally { clearTimeout(t); }
  }
  const leaveForm = () => { if (dirty && !confirm('Leave without saving your changes?')) return false; dirty = false; return true; };
  /* The Menu button exists on phones only; choosing a page closes it. */
  const openMenu = (on) => { document.querySelector('.top').classList.toggle('open', on); $('menu').setAttribute('aria-expanded', on); $('menu').textContent = on ? 'Close' : 'Menu'; };
  $('menu').onclick = () => openMenu($('menu').textContent === 'Menu');
  /* A payment voucher is an A5 page on its side; everything else prints on A4. */
  const paper = () => { if (view === 'iw') { $('pgs').textContent = OS.page + '@media print{.wrap{padding:0;max-width:none}}'; return; } const a5 = view === 'vw' && !!cur && !!cur.payTo; $('pgs').textContent = a5 ? PV.page + '@media print{.wrap{padding:0;max-width:none}.card{margin:0;border-radius:0}}' : ''; $('vsize').textContent = a5 ? 'for A5, choose A5 as the paper size' : 'A4'; };
  function show(w) { pin(false); if (w !== 'ew') closeSheet(); if (w !== 'iw') { $('ivbox').textContent = ''; iSure = false; } if (w !== 'ow') closeTours(); if (w !== 'qw') closeVo(); if (w !== 'qg') closeGd(); if (w !== 'qs') closeRg(); if (w !== 'uw') closeSup(); if (w !== 'bw') closeFile(); if (w !== 'zw' && w !== 'vw') closeImp(); if (w !== 'yw') closeHx(); if (w !== 'xw') $('xres').textContent = $('x_acc').textContent = ''; if (w !== 'cw') closeOwn(); if (w !== 'gw') $('g_rules').textContent = ''; view = w; document.body.dataset.view = w; paper(); openMenu(false); ['aw', 'pw', 'hw', 'uw', 'kw', 'bw', 'xw', 'zw', 'yw', 'dw', 'cw', 'nw', 'jw', 'qw', 'qg', 'qs', 'ew', 'iw', 'tw', 'rw', 'ow', 'sw', 'fw', 'gw', 'vw', 'lw'].forEach((k) => $(k).classList.toggle('hide', k !== w)); document.body.classList.toggle('rep', w === 'rw'); if (w === 'vw') { fitV(); $('vfit').classList.add('fit'); } bar(); }
  const APP = 'Reservation and Payment system';
  function bar() {
    const name = (role && settings.name) || (role === 'accounts' ? 'Payment vouchers' : APP);
    /* The heading says which part is open. Accounts people always see theirs, and the sign-in page shows the name of the app. */
    const inOps = role === 'operation' || (view === 'rw' ? repOps() : ['lw', 'jw', 'qw', 'qg', 'qs', 'ew', 'iw'].includes(view) && tab === 'ops');
    const pays = !inOps && (role === 'accounts' || (view === 'gw' ? true : view === 'fw' ? false : view === 'vw' && cur ? !!cur.payTo : view === 'rw' ? rep === 'pay' && seesPay() : tab === 'pay'));
    $('ti').textContent = !role ? APP : pays ? 'Payment Voucher System' : inOps ? 'Operation Voucher System' : 'Hotel Reservation System';
    $('co').alt = name;
    document.title = view === 'iw' && shOn ? `${OPS[shDoc] || (shOn.kGui ? OPS.exp : shOn.kTrf ? OPS.log : OPV.she)} ${shOn.tourNo || shOn.name}` : view === 'vw' && cur && cur.payTo ? 'Payment voucher ' + payNoOf(cur).replace(' · ', ' ') : view === 'vw' && cur ? 'Voucher ' + vno(cur) + (V.type(cur) === 'New Booking' ? '' : ' - ' + V.type(cur)) : view === 'rw' ? (repOps() ? `${OPS[$('ro_k').value] || OPV[$('ro_k').value] || 'Operation'} report` : rep === 'pay' && seesPay() ? ('Payments ' + $('p_tno').value.trim()).trim() : 'Hotel report ' + period()) : APP;
    $('menu').classList.toggle('hide', !role); $('brep').classList.toggle('hide', !role); $('bhot').classList.toggle('hide', !canHotel()); $('bsup').classList.toggle('hide', !canPay()); $('bsta').classList.toggle('hide', !canEdit()); $('bset').classList.toggle('hide', !canRun()); $('bnew').classList.toggle('hide', !(tab === 'pay' ? canPay() : tab === 'ops' ? canOps() && staffOn === true : canEdit()));
    $('tabs').classList.toggle('hide', !seesPay());  $('tadd').classList.toggle('hide', !(tab === 'ops' ? seesReg() : tab === 'pay' && canPay())); $('tadd').classList.toggle('tn', tab === 'ops'); $('rkadd').classList.toggle('hide', !(tab === 'res' && canEdit())); Object.values(PICKS).forEach((P) => $(P.btn).classList.toggle('hide', staffOn !== true)); $('t_res').setAttribute('aria-pressed', tab === 'res'); $('t_ops').setAttribute('aria-pressed', tab === 'ops'); $('t_ops').classList.toggle('hide', !seesOps()); $('ops').classList.toggle('hide', tab !== 'ops'); $('lsec').classList.toggle('hide', tab === 'ops'); $('t_pay').setAttribute('aria-pressed', tab === 'pay'); $('q').placeholder = tab === 'pay' ? 'Search payee, guest, tour no, voucher no...' : 'Search guest, hotel, tour no, voucher no...'; $('pc').classList.toggle('hide', !role); drawCircle();
    $('who').classList.toggle('hide', !role);
    if (view === 'ow' && role !== 'owner') show('lw');
    if (role) { $('who').innerHTML = `<span>${esc(nameOf(me))} · ${ROLES[role]}</span><button class="lk" id="so">Sign out</button>`; $('so').onclick = () => { if (leaveForm()) leave(); }; }
  }

  /* ---------- signing in ---------- */
  const AUTH = {
    'auth/invalid-credential': 'Wrong email or password.', 'auth/wrong-password': 'Wrong email or password.', 'auth/user-not-found': 'Wrong email or password.',
    'auth/email-already-in-use': 'This email already has an account. Sign in instead.', 'auth/weak-password': 'Use a password with at least 8 characters.', 'auth/password-does-not-meet-requirements': 'Choose a stronger password.',
    'auth/invalid-email': 'That email address does not look right.', 'auth/too-many-requests': 'Too many tries. Wait a few minutes.', 'auth/network-request-failed': 'No internet connection.',
    'auth/operation-not-allowed': 'Email sign-in is not switched on yet. In Firebase, open Authentication > Sign-in method and enable Email/Password.',
  };
  const authWhy = (e) => AUTH[e.code] || 'Could not do that (' + (e.code || e.message) + ').';
  const gate = (html) => { $('aw').innerHTML = html; show('aw'); };

  function signIn(mode = 'in', mail = '') {
    const [title, press] = { in: ['Sign in', 'Sign in'], up: ['Create your account', 'Create account'], reset: ['Reset your password', 'Send reset email'] }[mode];
    gate(`<h2>${title}</h2>${mode === 'up' ? '<small style="color:var(--mu)">Use the email address your host added.</small>' : ''}<form id="af">
${mode === 'up' ? '<label for="a_nm">Your name</label><input id="a_nm" autocomplete="name" maxlength="80" required>' : ''}
<label for="a_em">Email</label><input id="a_em" type="email" autocomplete="username" required value="${esc(mail)}">
${mode === 'reset' ? '' : `<label for="a_pw">Password</label><input id="a_pw" type="password" autocomplete="${mode === 'up' ? 'new' : 'current'}-password" minlength="${mode === 'up' ? 8 : 1}" required>`}
<div class="row"><button class="p" id="a_go">${press}</button>${mode === 'in' ? '<button type="button" class="lk" data-m="up">Create an account</button><button type="button" class="lk" data-m="reset">Forgot password</button>' : '<button type="button" class="lk" data-m="in">Back to sign in</button>'}</div></form><div class="m" id="amsg" role="alert"></div>`);
    $('aw').querySelectorAll('[data-m]').forEach((b) => { b.onclick = () => signIn(b.dataset.m, $('a_em').value); });
    $('af').onsubmit = async (e) => {
      e.preventDefault();
      const mail = $('a_em').value.trim(), go = $('a_go'), name = mode === 'up' ? $('a_nm').value.trim() : '';
      go.disabled = true; say('amsg', '');
      try {
        if (mode === 'reset') { await F.sendPasswordResetEmail(auth, mail); say('amsg', 'If that email has an account, a reset link is on its way. Check spam too.'); } else if (mode === 'in') await F.signInWithEmailAndPassword(auth, mail, $('a_pw').value);
        else {
          const { user } = await F.createUserWithEmailAndPassword(auth, mail, $('a_pw').value);
          await F.updateProfile(user, { displayName: name }).catch(() => {});
          await F.sendEmailVerification(user).catch(() => { if ($('amsg')) say('amsg', 'The email could not be sent. Press Send again.', true); });
        }
      } catch (x) { if ($('amsg')) say('amsg', authWhy(x), true); }
      go.disabled = false;
    };
  }
  function verify(user) {
    gate(`<h2>Confirm your email</h2>We sent a ${F.byCode ? 'code' : 'link'} to <b>${esc(user.email)}</b>. ${F.byCode ? 'Press Type the code to enter it.' : 'Open it, then come back here.'} If you can't see it, look in spam.
<div class="row"><button class="p" id="a_ok">${F.byCode ? 'Type the code' : 'I\'ve confirmed it'}</button><button class="lk" id="a_again">Send again</button><button class="lk" id="a_out">Use another email</button></div><div class="m" id="amsg" role="alert"></div>`);
    $('a_ok').onclick = async () => {
      try { await F.reload(user); if (!user.emailVerified) { say('amsg', F.byCode ? 'Not confirmed yet. Type the code from the email first.' : 'Not confirmed yet. Open the link in the email first.', true); return; } await user.getIdToken(true); } catch (x) { say('amsg', authWhy(x), true); return; }
      enter(user);
    };
    $('a_again').onclick = () => F.sendEmailVerification(user).then(() => say('amsg', 'Sent.'), (x) => say('amsg', authWhy(x), true));
    $('a_out').onclick = leave;
  }
  function waiting() {
    gate(`<h2>You're not on the list yet</h2>Ask your host to add <b>${esc(auth.currentUser.email)}</b> under People. This page opens by itself once they do.<div class="row"><button class="lk" id="a_out">Sign out</button></div>`);
    $('a_out').onclick = leave;
  }
  /* Also clears everything on screen, so nothing is left behind on a shared computer. */
  function clear() {
    if (supStop) supStop(); supStop = null; suppliers = []; supOn = null; closeSup();
    allB = allP = null; gone = {}; dSure = ''; $('dlist').textContent = '';
    if (payStop) payStop(); payStop = null; payments = payOff = paySent = payFile = ourBanks = payFrom = null; closeFile(); tab = 'res'; opTab = 'she'; clearPay(); azOrder = false; tourForm(false); say('tmsg', ''); savedNames = {}; noms = []; dmcNoms = []; nList = 'nominalCodes'; newCats = []; sheets = []; vOwners = []; regL = {}; regMem = {}; shOn = null; closeSheet(); closeVo(); guides = []; gdOn = null; closeGd(); closeRg(); ['ro_from', 'ro_to', 'ro_q'].forEach((i) => { $(i).value = ''; }); $('rg_l').textContent = $('vo_l').textContent = $('gd_l').textContent = $('gd_note').textContent = ''; $('ivbox').textContent = $('opw').textContent = ''; closeNom(); $('nlist').textContent = ''; pickForm(null);
    stops.forEach((f) => f()); stops = []; bookings = null; backTo = 'lw'; hotels = []; hotelsOff = false; moreOn = bankOn = null; hEdit = null; hNew = false; staff = {}; staffOn = null; sEdit = {}; rulesText = ''; $('p_tno').value = ''; $('p_can').checked = true; $('rres').textContent = $('hw').textContent = $('tw').textContent = $('f_hotel').textContent = $('r_hotel').textContent = ''; blank(); settings = {}; people = {}; cur = editing = role = null; dirty = false; invite = '';
    $('vbox').textContent = $('list').textContent = $('pcard').textContent = $('pw').textContent = $('q').value = ''; clearLf(true);
    Object.values(FM).forEach((i) => { if ($(i).tagName !== 'SELECT') $(i).value = ''; }); whys = {}; setNat(''); setAges({}); Object.values(SM).forEach((i) => { $(i).value = ''; }); drawPay(); drawPicks();
  }
  function leave() { if (stopMe) stopMe(); stopMe = null; clear(); return F.signOut(auth); }

  function enter(user, tries = 0) {
    if (stopMe) stopMe();
    me = keyOf(user.email);
    let asked = false;
    stopMe = F.onValue(at('members/' + me), async (s) => {
      const r = s.val();
      if (r) {
        if (!role && r.role === 'accounts') tab = 'pay'; if (r.role === 'operation') tab = 'ops';
        role = r.role; if (tab === 'ops' && !seesOps()) { tab = 'res'; render(); } watchPay(); watchSup();
        /* Operation people only have their own part. */
        if (role === 'operation') { if (tab !== 'ops') { tab = 'ops'; render(); } rep = 'ops'; if (stops.length && !['aw', 'pw', 'lw', 'jw', 'qw', 'qg', 'qs', 'ew', 'iw', 'rw'].includes(view)) { dirty = false; cur = null; show('lw'); } }
        if (!stops.length) { gate('<small style="color:var(--mu)">Loading...</small>'); start(); return; }
        if (!canRun() && (view === 'sw' || view === 'dw')) { dirty = false; show('lw'); } else if (view === 'vw') openV(cur); else { if (view === 'pw') drawPeople(); if (view === 'hw') { if (canHotel()) drawHotels(); else show('lw'); } if (view === 'uw') { if (canPay()) drawSup(); else show('lw'); } if (view === 'kw') { if (canPay()) drawBanks(); else show('lw'); } if (view === 'xw') { if (canPay()) drawExpo(); else show('lw'); } if (view === 'zw') { if (canEdit()) drawImp(); else show('lw'); } if (view === 'yw') { if (HX[hxK].may()) drawHx(); else show('lw'); } if (view === 'bw') { if (canPay()) drawFile(); else show('lw'); } if (view === 'cw') { if (canPay()) drawOwn(); else show('lw'); } if (view === 'nw') { if (canPay()) drawNoms(); else show('lw'); } if (view === 'rw') drawReport(); if ((['jw', 'qw', 'qg', 'qs'].includes(view) && !seesReg()) || (view === 'iw' && !seesOps())) { dirty = false; show('lw'); } if (view === 'qw') { if (!canOps()) closeVo(); drawVo(); } if (view === 'qg') { if (!canOps()) closeGd(); drawGd(); } if (view === 'qs') { if (!canOps()) closeRg(); drawRg(); } if (view === 'iw') openSheet(shOn); if (view === 'ew' && !canOps()) { dirty = false; show('lw'); } if (view === 'tw') { if (canEdit()) drawStaff(); else show('lw'); } bar(); }
        return;
      }
      clear();
      if (!asked) {
        asked = true;
        /* Only the owner named in the database rules can do this; for everyone else it is refused. */
        const ok = await F.runTransaction(at('members/' + me), () => ({ role: 'owner', name: (user.displayName || 'Owner').slice(0, 80) }), { applyLocally: false }).then(() => true, () => false);
        if (ok || role) return;
      }
      if (auth.currentUser) waiting();
    }, () => {
      /* Just after confirming the email the database can still hold the old sign-in for a moment. */
      if (auth.currentUser !== user) return;
      if (tries < 4) { setTimeout(() => { if (auth.currentUser === user) enter(user, tries + 1); }, 1200); return; }
      gate('<h2>Could not open the bookings</h2>The database refused. If you are setting this up, check that the database rules are published.<div class="row"><button class="p" id="a_re">Try again</button><button class="lk" id="a_out">Sign out</button></div>');
      $('a_re').onclick = () => location.reload(); $('a_out').onclick = leave;
    });
  }
  function start() {
    const on = (path, use) => stops.push(F.onValue(at(path), (s) => { use(s.val() || {}); fresh(); }, () => {}));
    on('settings', (v) => { settings = v; if (view === 'gw') drawOurs(); });
    on('members', (v) => { people = v; });
    /* Refused until the database rules with the hotels part are published; the names in the bookings are used until then. */
    const until = (path, yes, no) => {
      let off = () => {}, again;
      const watch = () => { off = F.onValue(at(path), yes, () => { no(); again = setTimeout(watch, 5000); }); };
      watch(); stops.push(() => { clearTimeout(again); off(); });
    };
    until('hotels', (s) => { hotelsOff = false; hotels = Object.entries(s.val() || {}).map(([id, h]) => ({ ...h, id })).sort((a, b) => a.name.localeCompare(b.name)); fresh(); }, () => { const first = !hotelsOff; hotelsOff = true; hotels = []; if (first) fresh(); });
    /* Holds nothing: being allowed to read it means the published rules know hotel addresses and contact people. */
    until('hotelDetails', () => { moreOn = true; fresh(); }, () => { const first = moreOn !== false; moreOn = false; if (first) fresh(); });
    /* The same for the hotels' bank details. */
    until('hotelBank', () => { bankOn = true; fresh(); }, () => { const first = bankOn !== false; bankOn = false; if (first) fresh(); });
    until('lists', (s) => { staffOn = true; const v = s.val() || {}; gone = v.deletedVouchers || {}; sift(); savedNames = Object.fromEntries(Object.keys(PICKS).map((l) => [l, Object.entries({ ...startOf(l), ...v[l] }).filter(([, c]) => !c.off).map(([id, c]) => ({ id, name: c.name })).sort((a, b) => a.name.localeCompare(b.name))])); drawPickList(); [noms, dmcNoms] = Object.keys(NLISTS).map((l) => Object.entries(v[l] || {}).map(([id, x]) => ({ id, name: x.name, code: x.code || '' })).sort((a, b) => a.code.localeCompare(b.code, undefined, { numeric: true }))); drawNomSel(); guides = Object.entries(v.guides || {}).map(([id, o]) => ({ ...o, id })).sort((a, b) => String(a.name).localeCompare(String(b.name))); vOwners = Object.entries(v.vehicleOwners || {}).map(([id, o]) => ({ ...o, id })).sort((a, b) => String(a.name).localeCompare(String(b.name))); Object.values(RG).forEach((R) => { regL[R.list] = Object.entries(v[R.list] || {}).map(([id, o]) => ({ ...o, id })).sort((a, b) => String(a.name).localeCompare(String(b.name))); }); regMem = {}; sheets = Object.keys(OPL).flatMap((k) => Object.entries(v[OPL[k]] || {}).map(([id, o]) => oneFile({ ...o, id, kind: k }))); newCats = Object.entries(v.supplierCategories || {}).map(([id, c]) => ({ id, name: c.name })).sort((a, b) => a.name.localeCompare(b.name)); staff = Object.fromEntries(Object.keys(KINDS).map((k) => [k, Object.entries(v[k] || {}).map(([id, p]) => ({ ...p, id })).sort((a, b) => a.name.localeCompare(b.name))])); fresh(); }, () => { const first = staffOn !== false; staffOn = false; staff = {}; if (first) fresh(); });
    on('bookings', (v) => { allB = Object.entries(v).map(([id, b]) => ({ ...b, id, rooms: Object.values(b.rooms || {}).filter(Boolean) })); sift(); });
  }
  /* Something changed for everyone: bring this screen up to date, but never touch a form that is being filled in. */
  function fresh() {
    if (!bookings) return;
    render(); bar();
    if (view === 'aw') show('lw');
    else if (view === 'pw') drawPeople();
    else if (view === 'rw') drawReport();
    else if (view === 'hw') drawHotels();
    else if (view === 'uw') drawSup();
    else if (view === 'kw') { if (canPay()) drawBanks(); else show('lw'); }
    else if (view === 'dw') { if (canRun()) drawGone(); else show('lw'); }
    else if (view === 'yw') { if (HX[hxK].may()) drawHx(); else show('lw'); }
    else if (view === 'zw') { if (canEdit()) drawImp(); else show('lw'); }
    else if (view === 'xw') { if (canPay()) drawExpo(); else show('lw'); }
    else if (view === 'bw') { if (canPay()) drawFile(); else show('lw'); }
    else if (view === 'cw') { if (canPay()) drawOwn(); else show('lw'); }
    else if (view === 'nw') { if (canPay()) drawNoms(); else show('lw'); }
    else if (view === 'tw') drawStaff();
    else if (view === 'qw') drawVo();
    else if (view === 'qg') drawGd();
    else if (view === 'qs') drawRg();
    else if (view === 'iw') { const o = sheets.find((x) => x.id === shOn.id); if (o) openSheet(o); else show('lw'); }
    else if (view === 'ew') { if (shEd) shPicks(); shBanks(); shTotal(); }
    else if (view === 'sw') drawPicks();
    else if (view === 'gw') { if (!canPay()) { dirty = false; show('lw'); } else drawPayPicks(); }
    else if (view === 'fw') { fillHotels($('f_hotel').value); drawPicks(); clash(); }
    else if (view === 'vw') { const b = (cur.payTo ? payments || [] : bookings).find((x) => x.id === cur.id); if (b) openV(b); else { cur = null; $('vbox').textContent = ''; goBack(); } }
  }
  let netT;
  F.onValue(F.ref(db, '.info/connected'), (s) => { clearTimeout(netT); if (s.val()) { online = true; $('net').classList.add('hide'); } else netT = setTimeout(() => { online = false; $('net').classList.toggle('hide', !role); }, 2500); });
  F.onAuthStateChanged(auth, (u) => { if (!u || !u.email) { if (stopMe) stopMe(); stopMe = null; clear(); signIn(); } else if (!u.emailVerified) verify(u); else enter(u); });
  addEventListener('beforeunload', (e) => { if (dirty) e.preventDefault(); });

  /* ---------- a newer version ---------- */
  /* Publishing puts a version on the address of every script (pages.yml). An open page looks now and then whether the published page has another one. */
  const verOf = (t) => (/app\.js\?v=(\w+)/.exec(t) || [])[1], myVer = verOf([...document.scripts].map((x) => x.src).join(' '));
  let verAt = Date.now();
  async function checkVer() {
    if (!myVer || document.hidden) return;
    verAt = Date.now();
    try { const r = await fetch(location.pathname, { cache: 'no-store' }), v = r.ok && verOf(await r.text()); if (v) $('fresh').classList.toggle('hide', v === myVer); } catch (e) { /* offline: looked at again later */ }
  }
  setInterval(checkVer, 3e5);
  /* A page left open overnight moves the tours by itself. */
  setInterval(() => { if (role && bookings && view === 'lw' && tab === 'res' && drawnDay !== today()) render(); }, 6e4);
  const backAgain = () => { if (Date.now() - verAt > 3e4) checkVer(); };
  document.addEventListener('visibilitychange', backAgain); addEventListener('focus', backAgain);
  $('fresh_go').onclick = () => { if (leaveForm()) location.reload(); };

  /* ---------- the letters at the right of a long list ---------- */
  let azOrder = false, azFrame = 0;
  const newest = (a, b) => (b.created || 0) - (a.created || 0);
  const inOrder = (name) => (azOrder ? (a, b) => String(name(a) || '').trim().localeCompare(String(name(b) || '').trim(), undefined, { sensitivity: 'base' }) || newest(a, b) : newest);
  /* Names that begin with a number or a sign share the # at the top, where the sorting puts them too. */
  const letterOf = (t) => { const c = String(t || '').trim().normalize('NFD').charAt(0).toUpperCase(); return /[A-Z]/.test(c) ? c : '#'; };
  const AZ = ['#', ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'];
  function azRows() {
    const [rows, name] = view === 'lw' ? ['#list .b', '.l1'] : view === 'rw' && !$('rres').querySelector('.pt') ? ['#rres .hr', 'h3'] : view === 'hw' ? ['#hw .ho', '.hopen'] : view === 'uw' ? ['#ulist .ho', 'strong'] : view === 'qs' ? ['#rg_l .ho', 'strong'] : view === 'qw' ? ['#vo_l .ho', '.hopen'] : view === 'qg' ? ['#gd_l .ho', '.hopen'] : [];
    return rows ? [...document.querySelectorAll(rows)].map((el) => ({ el, l: letterOf((el.querySelector(name) || el).textContent) })) : [];
  }
  /* Shown only when the list is longer than the screen and holds more than one letter. */
  function drawAz() {
    if (lpSel && !lpSel.offsetParent) lpShut();
    azFrame = 0; const rows = azRows(), has = new Set(rows.map((r) => r.l)), on = !!role && has.size > 1 && document.documentElement.scrollHeight > innerHeight + 150;
    $('az').classList.toggle('hide', !on); $('order').classList.toggle('hide', view !== 'lw' || !(on || (azOrder && rows.length > 1)));
    $('o_new').setAttribute('aria-pressed', !azOrder); $('o_az').setAttribute('aria-pressed', azOrder);
    if (on) [...$('az').children].forEach((s) => s.classList.toggle('no1', !has.has(s.textContent)));
  }
  const soonAz = () => { if (!azFrame) azFrame = requestAnimationFrame(drawAz); };
  function setOrder(v) { if (azOrder === v) return; azOrder = v; render(); drawAz(); }
  /* To the first name with this letter, or the next one that has any. */
  function goLetter(l) {
    if (view === 'lw') setOrder(true);
    const rows = azRows().sort((x, y) => AZ.indexOf(x.l) - AZ.indexOf(y.l)), n = AZ.indexOf(l), r = rows.find((x) => AZ.indexOf(x.l) >= n) || rows[rows.length - 1]; if (!r) return;
    scrollTo(0, r.el.getBoundingClientRect().top + scrollY - 12);
    /* Near the end of a list the name cannot reach the top, so it is also marked for a moment. */
    document.querySelectorAll('.azhit').forEach((x) => x.classList.remove('azhit')); void r.el.offsetWidth; r.el.classList.add('azhit');
    $('azb').textContent = r.l; $('azb').classList.remove('hide');
  }
  /* Pressing a letter, or sliding over them, calls go with each letter that is reached. */
  function railOn(el, go, end = () => {}) {
    let held = '';
    const to = (e) => { const b = el.getBoundingClientRect(), i = Math.min(AZ.length - 1, Math.max(0, Math.floor((e.clientY - b.top) / b.height * AZ.length))); if (AZ[i] !== held) { held = AZ[i]; go(held); } };
    el.innerHTML = AZ.map((l) => `<span>${l}</span>`).join(''); 
    /* This, and not the same on pointerdown, keeps the cursor in the box whose list is open. */
    el.onmousedown = (e) => e.preventDefault();
    el.onpointerdown = (e) => { el.setPointerCapture(e.pointerId); held = ''; to(e); };
    el.onpointermove = (e) => { if (held) to(e); };
    el.onpointerup = el.onpointercancel = el.onlostpointercapture = () => { held = ''; end(); };
  }
  railOn($('az'), goLetter, () => $('azb').classList.add('hide'));
  $('o_new').onclick = () => setOrder(false); $('o_az').onclick = () => setOrder(true);
  new MutationObserver(soonAz).observe(document.querySelector('.wrap'), { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
  addEventListener('resize', soonAz);
  /* The same letters inside an open list. items gives its names as { el, l }, from A to Z. */
  function listRail(list, items) {
    const el = document.createElement('div'), big = document.createElement('div'); el.className = 'lrail hide'; big.className = 'lbig hide'; el.setAttribute('aria-hidden', 'true'); big.setAttribute('aria-hidden', 'true'); list.after(el, big);
    railOn(el, (l) => {
      const all = items(), n = AZ.indexOf(l), x = all.find((k) => AZ.indexOf(k.l) >= n) || all[all.length - 1]; if (!x) return;
      list.scrollTop += x.el.getBoundingClientRect().top - list.getBoundingClientRect().top - list.clientTop;
      list.querySelectorAll('.azhit').forEach((k) => k.classList.remove('azhit')); void x.el.offsetWidth; x.el.classList.add('azhit'); big.textContent = x.l; big.classList.remove('hide');
    }, () => big.classList.add('hide'));
    return (on) => { const has = new Set(on ? items().map((x) => x.l) : []), yes = has.size > 1; el.classList.toggle('hide', !yes); list.classList.toggle('railed', yes); if (!yes) big.classList.add('hide'); else [...el.children].forEach((k) => k.classList.toggle('no1', !has.has(k.textContent))); };
  }
  const LONG = 8;

  /* ---------- a dropdown with many names opens as a list with the letters beside it. The dropdown itself keeps the value, so the forms work as before ---------- */
  let lpSel = null, lpKeys = false, lpNow = -1, lpText = '', lpAt = 0, lpTop = 0;
  const lpItems = () => [...$('lpl').querySelectorAll('[data-i]')], lpNames = () => lpItems().filter((el) => el.dataset.l).map((el) => ({ el, l: el.dataset.l }));
  const lpRail = listRail($('lpl'), lpNames);
  /* The names in it, without the choices that are no name. Groups: only the last one is the full list. */
  const nameOpts = (s) => { const g = s.querySelectorAll('optgroup'); return [...(g.length ? g[g.length - 1] : s).querySelectorAll('option')].filter((o) => o.value && o.value !== '*'); };
  function lpMark(s) { const l = nameOpts(s); s.classList.toggle('lp', s.id === 'g_to' ? l.length > 1 : l.length >= LONG && new Set(l.map((o) => letterOf(o.text))).size > 1); if (lpSel === s) { if (s.matches('.lp')) lpDraw(); else lpShut(); } }
  function picker(s) {
    const w = document.createElement('span'); w.className = 'lw' + (s.matches('.nm') ? ' nmw' : ''); s.replaceWith(w); w.append(s);
    w.onclick = () => { if (s.matches('.lp')) lpOpen(s, false); };
    s.addEventListener('keydown', (e) => { if (s.matches('.lp') && ([' ', 'Enter', 'F4'].includes(e.key) || (e.altKey && /^Arrow(Up|Down)$/.test(e.key)))) { e.preventDefault(); lpOpen(s, true); } });
    new MutationObserver(() => lpMark(s)).observe(s, { childList: true, subtree: true }); lpMark(s);
  }
  function lpDraw() {
    const s = lpSel, names = new Set(nameOpts(s)), line = (o) => `<div role="option" id="lp${o.index}" data-i="${o.index}"${names.has(o) ? ` data-l="${letterOf(o.text)}"` : ''} aria-selected="${o.index === s.selectedIndex}">${esc(o.text)}</div>`;
    let html;
    if (s.querySelector('optgroup')) html = [...s.children].map((c) => (c.label && c.tagName === 'OPTGROUP' ? `<p>${esc(c.label)}</p>` + [...c.children].map(line).join('') : line(c))).join('');
    else { const all = [...s.options], a = all.filter((o) => names.has(o)).sort((x, y) => x.text.localeCompare(y.text, undefined, { sensitivity: 'base', numeric: true })); html = [...all.filter((o) => !o.value), ...a, ...all.filter((o) => o.value === '*')].map(line).join(''); }
    const top = $('lpl').scrollTop; $('lpl').innerHTML = html; $('lpl').scrollTop = top; lpNow = Math.max(0, lpItems().findIndex((x) => +x.dataset.i === s.selectedIndex)); lpRail(true); lpHere(false);
  }
  function lpHere(scroll = true) { const l = lpItems(); l.forEach((x, i) => x.classList.toggle('now', i === lpNow)); if (!l[lpNow]) return; $('lpl').setAttribute('aria-activedescendant', l[lpNow].id); if (scroll) l[lpNow].scrollIntoView({ block: 'nearest' }); }
  function lpOpen(s, keys) {
    if (s.matches(':disabled')) return;
    lpSel = s; lpKeys = keys; lpText = ''; const b = s.getBoundingClientRect(); lpTop = b.top; const p = $('lp'), phone = innerWidth <= 640;
    $('lpb').classList.remove('hide'); p.classList.remove('hide'); p.classList.toggle('sheet', phone); p.style.cssText = '';
    $('lpl').setAttribute('aria-label', s.getAttribute('aria-label') || (s.labels[0] || {}).textContent || 'Choose'); $('lpl').scrollTop = 0; lpDraw();
    if (!phone) {
      const w = Math.min(Math.max(b.width, 260), innerWidth - 16), under = innerHeight - b.bottom - 12, over = b.top - 12, up = under < 300 && over > under;
      p.style.cssText = `width:${w}px;left:${Math.max(8, Math.min(b.left, innerWidth - w - 8))}px;max-height:${Math.min(440, Math.max(160, up ? over : under))}px;${up ? `bottom:${innerHeight - b.top + 4}px` : `top:${b.bottom + 4}px`}`;
    }
    $('lpl').focus({ preventScroll: true }); const x = lpItems()[lpNow]; if (x && lpNow) $('lpl').scrollTop = x.offsetTop - $('lpl').clientHeight / 2;
  }
  function lpShut() { const s = lpSel; if (!s) return; lpSel = null; $('lp').classList.add('hide'); $('lpb').classList.add('hide'); $('lpl').textContent = ''; lpRail(false); if (lpKeys && s.isConnected) s.focus({ preventScroll: true }); }
  function lpTake(el) {
    const s = lpSel, i = el && +el.dataset.i; lpShut(); if (!el || i === s.selectedIndex) return;
    s.selectedIndex = i; s.dispatchEvent(new Event('input', { bubbles: true })); s.dispatchEvent(new Event('change', { bubbles: true }));
  }
  $('lpl').onclick = (e) => { const o = e.target.closest('[data-i]'); if (o) lpTake(o); };
  $('lpb').onclick = lpShut;
  $('lpl').onkeydown = (e) => {
    const l = lpItems(), k = e.key, go = { ArrowDown: lpNow + 1, ArrowUp: lpNow - 1, Home: 0, End: l.length - 1, PageDown: lpNow + 8, PageUp: lpNow - 8 }[k];
    if (go !== undefined) { e.preventDefault(); lpNow = Math.max(0, Math.min(l.length - 1, go)); lpHere(); }
    else if (k === 'Enter' || (k === ' ' && !lpText)) { e.preventDefault(); lpTake(l[lpNow]); }
    else if (k === 'Escape' || k === 'Tab') { e.preventDefault(); e.stopPropagation(); lpKeys = true; lpShut(); }
    else if (k.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); lpText = (e.timeStamp - lpAt < 900 ? lpText : '') + k.toLowerCase(); lpAt = e.timeStamp; const i = l.findIndex((x) => x.dataset.l && same(x.textContent).startsWith(lpText)); if (i >= 0) { lpNow = i; lpHere(); } }
  };
  addEventListener('resize', () => { if (lpSel && !$('lp').matches('.sheet')) lpShut(); });
  /* Only when the page has really moved: the last bit of an earlier scroll may still arrive after the list is open. */
  document.addEventListener('scroll', () => { if (lpSel && !$('lp').matches('.sheet') && Math.abs(lpSel.getBoundingClientRect().top - lpTop) > 30) lpShut(); });
  ['f_hotel', 'r_hotel', 'z_hotel', 'f_nat', 'f_fh_l', 'f_rs_l', 's_fh_l', 's_res_l', 'g_to'].forEach((i) => picker($(i)));

  /* ---------- list and voucher ---------- */
  /* The filter under the search box. Both lists go by voucher date; payment vouchers also by our company, bank and account. */
  const LF = ['lf_from', 'lf_to', 'lf_co', 'lf_bank', 'lf_acc'];
  function clearLf(shut) { LF.forEach((i) => { $(i).value = ''; }); if (shut) { showOnly(); $('lf_bank').textContent = $('lf_acc').textContent = ''; $('lf').classList.add('hide'); $('lf_b').setAttribute('aria-expanded', false); } }
  function sifted(all) {
    const pay = tab === 'pay', from = $('lf_from').value, to = $('lf_to').value; $('lf_pay').classList.toggle('hide', !pay); $('lf_res').classList.toggle('hide', pay);
    let fits = () => true;
    if (pay) {
      if (!$('lf_co').options.length) $('lf_co').innerHTML = coOpts('All companies');
      const co = $('lf_co').value, key = (code, name) => BF.which(code, name) || same(name), keyOf = (p) => bankOf(p) || same(p.ourBank), banks = new Map();
      owns().forEach((a) => banks.set(key(a.code, a.bank), a.bank)); all.forEach((p) => { const k = keyOf(p); if (k && !banks.has(k)) banks.set(k, p.ourBank || ''); });
      const bank = pickOf('lf_bank', 'All banks', [...banks].map(([k, t]) => [k, BF.BANKS[k] ? BF.BANKS[k].name : t])), acc = pickOf('lf_acc', 'All accounts', accsOf(all, co, bank, key, keyOf));
      fits = (p) => (!co || coOf(p) === co) && (!bank || keyOf(p) === bank) && (!acc || payAcc(p) === acc);
    }
    const on = LF.some((i) => $(i).value), rows = on ? all.filter((b) => (!from || (b.date || '') >= from) && (!to || (!!b.date && b.date <= to)) && fits(b)) : all;
    $('lf_b').textContent = on ? 'Filter (on)' : 'Filter'; $('lf_b').setAttribute('aria-pressed', on);
    return { rows, on, dated: !!(from || to), wrong: !!from && !!to && from > to };
  }
  const lfSay = (f, n) => { $('lf_n').textContent = f.wrong ? 'The From date is after the To date.' : f.on ? many(n, 'voucher') + ' found' : ''; };
  LF.forEach((i) => { $(i).oninput = () => render(); });
  $('lf_b').onclick = () => { const on = $('lf').classList.toggle('hide'); $('lf_b').setAttribute('aria-expanded', !on); };
  $('lf_x').onclick = () => { clearLf(); if (tab === 'res') showOnly(Object.keys(PARTS)); render(); };
  /* A tour is all the bookings with one tour number. It is active from its first check-in to its last check-out, and completed from the day after. Cancelled bookings do not count. */
  const PARTS = { on: 'Active Tours', next: 'Upcoming Tours', done: 'Completed Tours', off: 'Cancelled Tours' };
  let shown = new Set(['on', 'next']), drawnDay = '';
  const showOnly = (l = ['on', 'next']) => { shown = new Set(l); Object.keys(PARTS).forEach((k) => { $('lt_' + k).checked = shown.has(k); }); };
  Object.keys(PARTS).forEach((k) => { $('lt_' + k).onchange = (e) => { if (e.target.checked) shown.add(k); else shown.delete(k); render(); }; });
  function tourStates() {
    const now = today(), span = new Map(), keyOf = (b) => tourKey(b.tourNo) || ' ' + b.id, own = (b) => (b.checkin ? [b.checkin, checkout(b) || b.checkin] : null);
    bookings.forEach((b) => { const d = b.type !== 'Cancellation' && own(b); if (!d) return; const k = keyOf(b), s = span.get(k); span.set(k, s ? [s[0] < d[0] ? s[0] : d[0], s[1] > d[1] ? s[1] : d[1]] : d); });
    return (b) => { const s = span.get(keyOf(b)) || own(b); return !s ? '' : s[1] < now ? 'done' : s[0] <= now ? 'on' : 'next'; };
  }
  const DOTS = { on: 'Active tour', done: 'Completed tour', off: 'Cancelled' };
  const dotOf = (b, s) => { const k = b.type === 'Cancellation' ? 'off' : s; return DOTS[k] ? `<i class="tdot ${k}" role="img" aria-label="${DOTS[k]}" title="${DOTS[k]}"></i>` : ''; };
  function render() {
    if (!bookings) return;
    if (tab === 'ops') { drawOps(); return; }
    if (tab === 'pay') { renderPay(); return; }
    const q = $('q').value.toLowerCase().trim(), stateOf = tourStates();
    const f = sifted(bookings), all = f.rows.filter((b) => !q || [b.guest, b.hotel, b.tourNo, b.voucherNo, b.type === 'Cancellation' ? 'cancelled' : ''].join(' ').toLowerCase().includes(q)), part = (b) => (b.type === 'Cancellation' ? 'off' : stateOf(b) || 'next'), seen = (b) => shown.has(part(b)) || (part(b) === 'off' && q.startsWith('cancel')), rows = all.filter(seen).sort(inOrder((b) => b.hotel)); lfSay(f, rows.length);
    const rowHtml = (b) => `<div class="b" role="button" tabindex="0" data-id="${esc(b.id)}"><strong>${[b.hotel, b.guest || '(no name)'].filter(Boolean).map((t, i) => `<span class="${i ? 'l2' : 'l1'}">${i ? '' : dotOf(b, stateOf(b))}${esc(t)}</span>`).join('<span class="dt"> · </span>')}${b.type === 'Cancellation' ? '<span class="cx">Cancelled</span>' : ''}</strong><div><small>${vno(b) ? '<span class="vn">' + esc(vno(b)) + '</span><span class="dt"> · </span>' : ''}${[V.type(b), b.checkin ? 'Check-in ' + fd(b.checkin) : '', f.dated ? 'Voucher date ' + fd(b.date) : ''].filter(Boolean).map(esc).join(' · ')}</small></div></div>`;
    const gone1 = all.filter((b) => !seen(b)), off = gone1.length, words = Object.entries(PARTS).map(([k, t]) => [gone1.filter((b) => part(b) === k).length, t.split(' ')[0].toLowerCase()]).filter(([n]) => n).map(([n, t]) => n + ' ' + t);
    $('list').innerHTML = (rows.length ? Object.entries(PARTS).map(([k, t]) => { const l = rows.filter((b) => part(b) === k); return l.length ? `<section><h3 class="ch tsec">${t}</h3>${l.map(rowHtml).join('')}</section>` : ''; }).join('')
      : `<small style="color:var(--mu)">${!bookings.length ? 'No bookings yet.' + (canEdit() ? ' Tap + New.' : '') : off && !q && !f.on ? 'Nothing to show in the groups you ticked.' : 'No matches.'}</small>`)
      + (off ? `<div class="toff"><small>${words.length > 1 ? words.slice(0, -1).join(', ') + ' and ' + words.slice(-1) : words} ${off === 1 ? 'booking is' : 'bookings are'} hidden.</small> <button type="button" class="lk" id="lt_all">Show all</button></div>` : '');
    if (off) $('lt_all').onclick = () => { showOnly(Object.keys(PARTS)); render(); };
    drawnDay = today();
  }
  const openRow = (e) => { const r = e.target.closest('.b'); if (r) { backTo = 'lw'; openV((tab === 'pay' ? payments : bookings).find((b) => b.id === r.dataset.id)); scrollTo(0, 0); } };
  $('list').onclick = openRow;
  $('list').onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openRow(e); } };
  $('q').oninput = render;

  let armed = '', armT;
  /* The owner can always delete a payment voucher. The switch in Settings lets the hosts delete both kinds, and shows the owner Delete on reservation vouchers too. */
  const mayDel = (b) => (role === 'owner' && !!b.payTo) || (canRun() && settings.hostDel === '1');
  const disarm = () => { armed = ''; clearTimeout(armT); $('vdel').textContent = 'Delete'; };
  function openV(b) {
    if (!cur || cur.id !== b.id) { disarm(); say('vby', ''); say('vbank', ''); cancelBox(false); }
    cur = b; $('vbox').innerHTML = b.payTo ? PV.html(b, settings, ownLogo(b)) : V.html(b, settings);
    $('vpay').classList.toggle('hide', !canPay() || !!(b.payTo && !b.tourNo)); $('vpay').textContent = b.payTo ? 'Add another payment' : 'Create payment voucher'; $('vedit').classList.toggle('hide', !!b.payTo || !canEdit()); $('vdel').classList.toggle('hide', !mayDel(b));
    const noCan = b.payTo ? !!b.cancelled || !canPay() : b.type === 'Cancellation' || !canEdit();
    $('vcan').classList.toggle('hide', noCan); if (noCan) cancelBox(false);
    say('vby', `Added by ${nameOf(b.createdBy)}, ${when(b.created)}. ${b.cancelled ? `Cancelled by ${nameOf(b.cancelled.by)}, ${when(b.cancelled.at)}.` : b.payTo ? (nomsIn(b) ? `Nominal code: ${nomsIn(b)}. ` : '') + 'A saved payment voucher cannot be changed. If something is wrong, cancel it and make a new one.' + (b.sent ? (is1(b) ? ` Marked as a One2One Payment by ${nameOf(b.sent.by)}, ${when(b.sent.at)}.` : ` In the bank file ${b.sent.file}.`) : '') : `Last changed by ${nameOf(b.updatedBy)}, ${when(b.updated)}.`}`);
    show('vw');
  }
  /* Back returns to the report when the voucher was opened from there. */
  function goBack() { if (backTo === 'zw' && canEdit()) { show('zw'); drawImp(); } else if (backTo === 'rw') { show('rw'); drawReport(); } else show('lw'); }
  $('vback').onclick = goBack;
  /* On a phone the whole voucher is shrunk to fit; a tap shows it full size. The styles use this on small screens only. */
  function fitV() { const w = $('vfit').clientWidth; if (w) $('vfit').style.setProperty('--z', Math.min(1, w / (cur && cur.payTo ? 793 : 660)).toFixed(4)); }
  $('vfit').onclick = () => { $('vfit').classList.toggle('fit'); };
  addEventListener('resize', fitV);
  $('vprint').onclick = () => print();
  $('vedit').onclick = () => openForm(cur);
  /* A tour can have any number of payments. The next one keeps the tour, not who was paid. */
  $('vpay').onclick = () => { const p = cur; if (!p.payTo) openPay(p); else { openPay(null, { tourNo: p.tourNo, guest: p.guest }); payFrom = p; } };
  /* The voucher and its number stay; it only gets the status. */
  function cancelBox(on) { $('vcf').classList.toggle('hide', !on); $('vc_why').value = ''; say('vc_m', ''); if (on) { $('vc_s').textContent = cur.payTo ? 'It stays in the list, marked as cancelled, and is left out of the totals. This cannot be undone.' : 'It is kept, marked as cancelled, but hidden from the list until you press Show all. If this was a mistake, press Edit afterwards and change the voucher type back.'; $('vc_t').textContent = `Cancel ${cur.payTo ? cur.no : [vno(cur), cur.hotel, cur.guest].filter(Boolean).join(' · ')}?${cur.sent ? ` It is already ${sentAs(cur)}. Cancelling here does not stop the payment at the bank.` : ''}`; $('vc_why').focus(); } }
  $('vcan').onclick = () => {
    if (cur.payTo && payOff === false) { $('hw').textContent = $('tw').textContent = ''; $('vbank').classList.remove('err'); $('vbank').innerHTML = `<div class="note">${fixRules('Cancelling is not switched on yet.')}</div>`; wireRules(); return; }
    say('vbank', ''); cancelBox(true);
  };
  $('vc_x').onclick = () => cancelBox(false);
  $('vcf').onsubmit = async (e) => {
    e.preventDefault(); const p = cur, why2 = $('vc_why').value.trim();
    if (!why2) { say('vc_m', 'Type the reason for cancelling.', true); $('vc_why').focus(); return; }
    say('vc_m', ''); $('vc_go').disabled = true;
    try { await send(() => (p.payTo ? F.set(at('payCancels/' + p.id), { by: me, at: F.serverTimestamp(), why: why2 }) : F.update(at('bookings/' + p.id), { type: 'Cancellation', reason: why2, amendNo: '', voucherNo: p.type === 'Amendment' ? bareV(p) : vno(p), rev: p.rev + 1, updated: F.serverTimestamp(), updatedBy: me }))); if (cur && cur.id === p.id) { cancelBox(false); say('vbank', (p.payTo ? p.no : vno(p)) + ' is cancelled.'); } }
    catch (x) { if (cur && cur.id === p.id && !cur.cancelled && cur.type !== 'Cancellation') say('vbank', why(x), true); } finally { $('vc_go').disabled = false; }
  };
  $('vdel').onclick = () => {
    const id = cur.id, path = cur.payTo ? 'payments/' : 'bookings/';
    if (!mayDel(cur)) return;
    if (armed !== id) { if (cur.sent) say('vbank', `It is already ${sentAs(cur)}. Deleting it here does not stop the payment at the bank.`, true); armed = id; $('vdel').textContent = 'Tap again to confirm delete'; armT = setTimeout(disarm, 4000); return; }
    disarm();
    /* A host's delete only marks the voucher, which the database allows a host, and which can be undone. */
    if (role !== 'owner') { send(() => F.set(at('lists/deletedVouchers/' + id), { name: me, at: String(Date.now()) })).catch((e) => say('vby', why(e), true)); return; }
    send(() => (cur.cancelled || cur.sent ? F.update(F.ref(db, home), { [path + id]: null, ...(cur.cancelled ? { ['payCancels/' + id]: null } : {}), ...(cur.sent ? { ['paySent/' + id]: null } : {}) }) : F.remove(at(path + id)))).catch((e) => say('vby', why(e), true));
  };
  function dl(name, data, type) { const a = document.createElement('a'), u = URL.createObjectURL(new Blob([data], { type })); a.href = u; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(u), 5000); }
  $('vdl').onclick = () => dl(cur.payTo ? 'payment-voucher-' + payNoOf(cur).replace(/[^\w.-]+/g, '-') + '.html' : 'voucher-' + (vno(cur) + (V.type(cur) === 'New Booking' ? '' : '-' + V.type(cur))).replace(/[^\w.-]+/g, '-') + '.html', `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Voucher ${esc(cur.payTo ? cur.no : vno(cur))}</title><meta name="viewport" content="width=${cur.payTo ? 825 : 'device-width,initial-scale=1'}"><style>body{margin:0;padding:16px;background:#fff}.wrap{max-width:794px;margin:0 auto}${V.css}${cur.payTo ? PV.css + PV.page : '@page{size:A4;margin:12mm}'}.bar{text-align:center;margin-bottom:12px}@media print{.bar{display:none}body{padding:0}.wrap{max-width:none}.v{border:0}}</style></head><body><div class="wrap"><div class="bar"><button onclick="window.print()" style="padding:10px 18px;font-size:16px">Print voucher</button></div>${cur.payTo ? PV.html(cur, settings, ownLogo(cur)) : V.html(cur, settings)}</div></body></html>`, 'text/html');

  /* ---------- form ---------- */
  /* The ages of the children, one list for each. Kept in one text, such as 5|8|7m: years, or months with an m for a baby (0m is under 1 month). What was chosen stays while the number is being changed. */
  let ages = [];
  const ageN = () => Math.min(Math.max(Math.floor(Number($('f_ch').value)) || 0, 0), 30);
  const ageText = () => { const l = Array.from({ length: ageN() }, (_, i) => ages[i] || ''); return l.some(Boolean) ? l.join('|') : ''; };
  const ageOpts = (l, v) => l.map(([k, t]) => `<option value="${k}"${k === v ? ' selected' : ''}>${t}</option>`).join('');
  const isBaby = (a) => /^(0|\d+m)$/.test(a || '');
  function drawAges() {
    const n = ageN();
    $('f_ages').innerHTML = Array.from({ length: n }, (_, i) => {
      const a = ages[i] || '', baby = isBaby(a), y = baby ? '0' : a, who = 'Child' + (n > 1 ? ' ' + (i + 1) : ''), years = Array.from({ length: 18 }, (x, k) => String(k)); if (y && !years.includes(y)) years.push(y);
      return `<div><label for="age${i}">${who} age</label><select id="age${i}" data-i="${i}">${ageOpts([['', 'Choose...'], ...years.map((k) => [k, k + (k === '1' ? ' year' : ' years')])], y)}</select><div class="${baby ? '' : 'hide'}"><label for="mon${i}">${who}: how many months old?</label><select id="mon${i}" data-i="${i}">${ageOpts([['0', 'Choose...'], ...Array.from({ length: 12 }, (x, k) => [k + 'm', k ? many(k, 'month') : 'Under 1 month'])], baby ? a : '0')}</select></div></div>`;
    }).join('');
    $('f_ages').classList.toggle('hide', !n);
  }
  function setAges(d) { ages = String(d.childAges || '').split('|').map((v) => (/^(\d{1,3}|(\d|1[01])m)$/.test(v) ? v : '')); drawAges(); }
  setAges({});
  $('f_ch').addEventListener('input', drawAges);
  $('f_ages').addEventListener('input', (e) => {
    const { id, value, dataset: { i } } = e.target; ages[i] = value;
    if (id.startsWith('age')) { $('mon' + i).value = '0'; $('mon' + i).parentNode.classList.toggle('hide', value !== '0'); }
  });
  /* A box to type in, with a list of names under it. pick gets the chosen name, or nothing when Enter is pressed on what was typed. */
  function combo(box, list, id, names, pick, none, short = () => '') {
    let now = -1, all = true;
    const rail = listRail(list, () => [...list.querySelectorAll('[data-n]')].map((el) => ({ el, l: letterOf(el.dataset.n) })));
    const open = () => !list.classList.contains('hide');
    function shut() { list.classList.add('hide'); list.textContent = ''; rail(false); box.setAttribute('aria-expanded', 'false'); box.removeAttribute('aria-activedescendant'); now = -1; }
    /* Names that start with the typed letters come first, then those with a word that does, then the rest. */
    function draw() {
      const q = all ? '' : same(box.value), rank = (n) => { const l = [same(n), same(short(n))]; return l.some((s) => s && s.startsWith(q)) ? 0 : l.some((s) => s.includes(' ' + q)) ? 1 : 2; };
      const l = names().filter((n) => same(n).includes(q) || same(short(n)).includes(q)).sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
      if (!l.length) { shut(); const no = typeof none === 'function' ? none() : none; if (no && !q && !names().length) { list.innerHTML = `<p>${esc(no)}</p>`; list.classList.remove('hide'); } return; }
      now = Math.min(now, l.length - 1);
      list.innerHTML = l.map((n, i) => `<div role="option" id="${id}${i}" data-n="${esc(n)}" aria-selected="${i === now}">${esc(n)}${short(n) ? ` (${esc(short(n))})` : ''}</div>`).join('');
      list.classList.remove('hide'); box.setAttribute('aria-expanded', 'true'); rail(!q && l.length >= LONG);
      if (now >= 0) { box.setAttribute('aria-activedescendant', id + now); list.children[now].scrollIntoView({ block: 'nearest' }); } else box.removeAttribute('aria-activedescendant');
    }
    const show = () => { if (!open()) { all = true; now = -1; draw(); } };
    box.onfocus = box.onclick = show;
    box.oninput = () => { all = !box.value.trim(); now = -1; list.scrollTop = 0; draw(); };
    box.onkeydown = (e) => {
      const n = list.querySelectorAll('[data-n]').length;
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (open() && !n) return; if (!open()) { show(); return; } now = e.key === 'ArrowDown' ? (now + 1) % n : (now <= 0 ? n : now) - 1; draw(); }
      else if (e.key === 'Enter') { e.preventDefault(); pick(open() && now >= 0 ? list.children[now].dataset.n : undefined); }
      else if (e.key === 'Escape' && open()) { e.stopPropagation(); shut(); }
    };
    /* Pressing a name must not take the cursor out of the box first, because that closes the list. */
    list.onmousedown = (e) => e.preventDefault();
    list.onclick = (e) => { const o = e.target.closest('[data-n]'); if (o) pick(o.dataset.n); };
    return { shut, redraw: () => { if (open()) draw(); } };
  }

  /* ---------- room categories, room types and meal plans: saved names, suggested in the rooms of a reservation voucher ---------- */
  const PICKS = {
    roomCategories: { k: 'cat', btn: 'rknew', title: 'Room categories', one: 'room category', ph: 'Deluxe Garden View' },
    roomTypes: { k: 'type', btn: 'rtnew', title: 'Room types', one: 'room type', ph: 'DBL' },
    mealPlans: { k: 'basis', btn: 'mpnew', title: 'Meal plans', one: 'meal plan', ph: 'HB' },
    vehicleTypes: { btn: 'vtnew', title: 'Vehicle types', one: 'vehicle type', ph: 'Double cab', fixed: ['Car', 'Van', 'Mini coach', 'Coach', 'SUV'] },
  }, ROOMS = Object.keys(PICKS).filter((l) => PICKS[l].k);
  /* The names a list starts with, until somebody changes one. A changed one is saved under its own id; a deleted one is saved as off, so it does not come back. */
  const startOf = (l) => Object.fromEntries((PICKS[l].fixed || []).map((name, i) => ['start' + i, { name }]));
  let savedNames = {}, pickOn = null, pickEd = null, pickSure = '', boxNo = 0;
  const cleanPick = (v) => cut(String(v ?? '').replace(/\s+/g, ' '), 100), picksOf = (l) => savedNames[l] || [];
  const upper = (t) => t[0].toUpperCase() + t.slice(1);
  function pickForm(l) {
    pickOn = l; pickEd = null; pickSure = ''; $('rkf').classList.toggle('hide', !l); $('rk_name').value = ''; say('rk_msg', '');
    Object.keys(PICKS).forEach((x) => $(PICKS[x].btn).setAttribute('aria-expanded', x === l));
    /* The same form, on the page whose button opened it. */
    if (l) { if (PICKS[l].k) $('rkadd').append($('rkf')); else $('vo_top').after($('rkf')); $('rk_n').textContent = PICKS[l].k ? 'Saved for everyone, and suggested when you fill in the rooms of a reservation voucher.' : 'Saved for everyone. They show in the vehicle type list of Vehicle Registration and of the Log sheet & Tour expense form.'; $('rk_ti').textContent = PICKS[l].title; $('rk_l').textContent = upper(PICKS[l].one); $('rk_name').placeholder = PICKS[l].ph; }
    drawPickList();
  }
  function drawPickList() {
    if (!pickOn) { $('rk_list').textContent = ''; return; }
    const l = picksOf(pickOn), P = PICKS[pickOn];
    if (pickEd && !l.some((c) => c.id === pickEd)) { pickEd = null; $('rk_name').value = ''; }
    $('rk_go').textContent = pickEd ? 'Save changes' : 'Save ' + P.one;
    $('rk_list').innerHTML = l.map((c) => `<div class="xr"><span>${esc(c.name)}</span><span class="kb"><button type="button" data-e="${esc(c.id)}">Edit</button>${canRun() ? `<button type="button" class="d" data-d="${esc(c.id)}">${pickSure === c.id ? 'Sure?' : 'Delete'}</button>` : ''}</span></div>`).join('') || `<div class="m">No ${P.title.toLowerCase()} saved yet.</div>`;
  }
  Object.keys(PICKS).forEach((l) => { $(PICKS[l].btn).onclick = () => { if (pickOn === l) { pickForm(null); return; } pickForm(l); $('rk_name').focus(); }; });
  $('rk_x').onclick = () => pickForm(null);
  $('rkf').onsubmit = async (e) => {
    e.preventDefault(); if ($('rk_go').disabled) return;
    const on = pickOn, name = cleanPick($('rk_name').value), id = pickEd, was = picksOf(on).find((c) => c.id === id), had = picksOf(on).find((c) => same(c.name) === same(name) && c.id !== id);
    if (!name) { say('rk_msg', `Type the ${PICKS[on].one}.`, true); return; }
    if (had) { say('rk_msg', had.name + ' is already in the list.', true); return; }
    /* Emptied at once, so a name typed while this one is saving is never lost. */
    $('rk_go').disabled = true; pickEd = null; $('rk_name').value = ''; say('rk_msg', ''); drawPickList(); $('rk_name').focus();
    /* A vehicle type with a new name gets it on the registered vehicles too. */
    const up = { ['lists/' + on + '/' + (id || F.push(at('lists/' + on)).key)]: { name } }; let n = 0;
    if (on === 'vehicleTypes' && was && was.name !== name) vOwners.forEach((o) => Object.keys(o).forEach((k) => { if (/^v\d+t$/.test(k) && same(o[k]) === same(was.name)) { up[`lists/vehicleOwners/${o.id}/${k}`] = name; n += 1; } }));
    try { await send(() => F.update(F.ref(db, home), up)); if (pickOn) say('rk_msg', name + ' saved.' + (n ? ` Also changed on ${many(n, 'registered vehicle')}.` : '')); }
    catch (x) { if (pickOn === on && !$('rk_name').value) { $('rk_name').value = name; pickEd = id; drawPickList(); } if (pickOn) say('rk_msg', name + ' was not saved. ' + why(x), true); } finally { $('rk_go').disabled = false; }
  };
  $('rk_list').onclick = (e) => {
    const on = pickOn, { e: ed, d } = e.target.dataset, c = picksOf(on).find((x) => x.id === (ed || d)); if (!c) return;
    if (ed) { pickEd = ed; $('rk_name').value = c.name; say('rk_msg', ''); drawPickList(); $('rk_name').focus(); return; }
    if (pickSure !== d) { pickSure = d; drawPickList(); setTimeout(() => { if (pickSure === d) { pickSure = ''; drawPickList(); } }, 4000); return; }
    pickSure = ''; send(() => (startOf(on)[d] ? F.set(at('lists/' + on + '/' + d), { name: c.name, off: '1' }) : F.remove(at('lists/' + on + '/' + d)))).then(() => say('rk_msg', c.name + ` deleted from the list. ${PICKS[on].k ? 'Vouchers' : 'Registered vehicles'} keep it.`), (x) => say('rk_msg', why(x), true));
  };

  /* A currency typed in an older booking, or none at all, stays as it was. */
  const curOpts = (c) => { const l = [...$('g_cur').options].map((o) => o.value), up = String(c ?? '').trim().toUpperCase(), now = l.includes(up) ? up : String(c ?? ''); return [...new Set(['USD', ...l, now])].map((v) => `<option${v === now ? ' selected' : ''}>${esc(v)}</option>`).join(''); };
  function addRoom(r) {
    const d = document.createElement('div'); d.className = 'rr';
    d.innerHTML = [['cat', 'Room category', 'Room category'], ['type', 'DBL', 'Room type'], ['n', 'No', 'No. of rooms'], ['basis', 'HB', 'Meal plan'], ['cur', '', 'Currency'], ['rate', 'Amount', 'Amount']].map(([k, p, l]) => (['cat', 'type', 'basis'].includes(k) ? `<div class="cb"><input data-k="${k}" placeholder="${p}" aria-label="${l}" maxlength="100" autocomplete="off" role="combobox" aria-autocomplete="list" aria-expanded="false" value="${esc(r[k])}"><div class="hide" role="listbox" aria-label="Saved names"></div></div>` : k === 'cur' ? `<select data-k="cur" aria-label="${l}">${curOpts(r.cur)}</select>` : `<input data-k="${k}"${k === 'rate' ? ' inputmode="decimal"' : ''} placeholder="${p}" aria-label="${l}" maxlength="100" value="${esc(r[k])}">`)).join('') + '<button type="button" aria-label="Remove room">✕</button>';
    d.lastChild.onclick = () => { d.remove(); dirty = true; };
    ROOMS.forEach((l) => {
      const P = PICKS[l], box = d.querySelector(`[data-k=${P.k}]`), c = combo(box, box.nextSibling, 'pick' + (boxNo += 1) + '_', () => picksOf(l).map((x) => x.name), (n) => { if (n) { box.value = n; dirty = true; } c.shut(); }, `None saved yet. Add them with "+ ${upper(P.one)}" on the first page.`);
      box.onblur = c.shut;
    });
    $('rooms').append(d);
  }
  function openForm(b) {
    const s = settings, d = b || { type: 'New Booking', date: today(), adults: 2, children: 0, infants: 0, remarks: s.dreq, otherInstr: s.dinstr, avbBy: s.avb, rateBy: s.rate, fileHandler: current('fileHandlers', s.fh), reservation: current('reservation', s.res) };
    editing = b; newTour();
    fillHotels(d.hotel); amTyped = vnTyped = false; given = null;
    Object.keys(FM).forEach((k) => { if (k !== 'hotel') $(FM[k]).value = d[k] ?? ''; });
    /* No longer asked for. Only a voucher that already has them shows the box, so what it prints can still be changed. */
    $('f_ambox').classList.toggle('hide', !d.amend);
    const inf = Number(d.infants) > 0; $('f_infbox').classList.toggle('hide', !inf); $('f_pax').className = inf ? 'g3' : 'g2';
    whys = {}; whyOf = $('f_type').value;
    $('f_pt').value = V.terms; drawPicks();
    setNat(d.nationality); setAges(d); title();
    $('rooms').textContent = ''; 
    /* Older bookings have one category for all their rooms. */
    const oldCat = String((b && b.category) || '').slice(0, 100); (b && b.rooms.length ? b.rooms : [{ n: 1, cur: 'USD' }]).forEach((r) => addRoom({ ...r, cat: r.cat ?? oldCat }));
    $('clash').textContent = ''; say('msg', ''); dirty = false; show('fw'); recommend(); scrollTo(0, 0);
  }
  $('fw').oninput = () => { dirty = true; };
  $('bnew').onclick = () => { if (leaveForm()) { backTo = 'lw'; if (tab === 'pay') openPay(); else if (tab === 'ops') { shBack = 'lw'; newOps(); } else openForm(null); } };
  /* A new row stays in the category of the row above it; a new category starts empty. */
  $('addcat').onclick = () => { addRoom({ n: 1, cur: 'USD' }); dirty = true; $('rooms').lastElementChild.querySelector('[data-k=cat]').focus(); };
  $('fcancel').onclick = () => { if (leaveForm()) show('lw'); };
  /* One shared counter, so two people saving at once never get the same number. */
  const nextV = async (tno) => joinV(tno, await nextN(1));
  /* Takes n numbers in a row and gives the last one. */
  async function nextN(count) {
    const testing = window.SETUP.lastNumber; let top = testing || 1000;
    /* This app counts on from 9001 (lastNumber in setup.js). The previous app counts from 1001 and skips 9001 to 9999. */
    bookings.forEach((b) => { const m = /(\d+)$/.exec(bareV(b)); if (m && m[1].length < 10 && (testing || !(+m[1] > 9000 && +m[1] < 10000))) top = Math.max(top, +m[1]); });
    const r = await F.runTransaction(at('counter'), (n) => Math.max(n || 0, top) + count, { applyLocally: false });
    return r.snapshot.val();
  }
  async function save() {
    if (saving || clash()) return;
    const o = {}, was = editing;
    Object.keys(FM).forEach((k) => { const v = $(FM[k]).value.trim(); o[k] = NUM[k] && v !== '' ? Number(v) : v; });
    o.nationality = getNat();
    const baby = ages.slice(0, ageN()).indexOf('0'); if (baby >= 0) { say('msg', 'Choose how many months old the child is.', true); $('mon' + baby).focus(); return; }
    o.childAges = ageText();
    if (!V.hasReason(o.type)) o.reason = '';
    if (o.type !== 'Amendment') o.amendNo = '';
    else if (!(Number.isInteger(o.amendNo) && o.amendNo >= 1 && o.amendNo <= 999)) { say('msg', 'Type the amendment number: 1, 2, 3...', true); $('f_amno').focus(); return; }
    if (o.type === 'Cancellation' && !o.reason) { say('msg', 'Type the reason for cancellation.', true); $('f_why').focus(); return; }
    if (!o.guest || !o.hotel || !o.checkin) { say('msg', 'Guest name, hotel and check-in date are required.', true); return; }
    if (!o.tourNo && !(was && !was.tourNo)) { say('msg', 'Type the tour number. The voucher number starts with it.', true); $('f_tno').focus(); return; }
    if (!vnTyped) o.voucherNo = autoV();
    o.rooms = [...$('rooms').children].map((d) => Object.fromEntries([...d.querySelectorAll('[data-k]')].map((i) => [i.dataset.k, i.value.trim()]))).filter((r) => r.cat || r.type || r.rate || r.basis);
    o.category = [...new Set(o.rooms.map((r) => r.cat).filter(Boolean))].join(', ').slice(0, 4000);
    const id = was ? was.id : F.push(at('bookings')).key;
    saving = true; $('fsave').disabled = true; say('msg', 'Saving...');
    let bad = null;
    try {
      await send(async () => {
        /* The number is remembered, so trying again after a failed save does not use up another one. */
        if (!o.voucherNo) { given = { type: 'New Booking', tourNo: o.tourNo, voucherNo: await nextV(o.tourNo) }; o.voucherNo = given.voucherNo + (o.type === 'Amendment' ? ' - A' + o.amendNo : ''); }
        await F.set(at('bookings/' + id), { ...o, rev: was ? was.rev + 1 : 1, created: was ? was.created : F.serverTimestamp(), createdBy: was ? was.createdBy : me, updated: F.serverTimestamp(), updatedBy: me });
      });
    } catch (e) { bad = e; }
    saving = false; $('fsave').disabled = false;
    /* Only when they changed, so saving an old voucher again does not undo a correction by the owner. */
    if (!bad && !(was && was.tourNo === o.tourNo && was.guest === o.guest)) saveTour(o.tourNo, o.guest);
    if (view !== 'fw' || editing !== was) return;
    if (bad) { say('msg', ''); if (!clash()) say('msg', why(bad), true); return; }
    dirty = false; editing = null; openV(bookings.find((b) => b.id === id)); scrollTo(0, 0);
  }
  $('fsave').onclick = save;
  /* True if someone else changed or deleted the booking that is open in the form. */
  function clash() {
    if (!editing || saving) return false;
    const live = bookings.find((b) => b.id === editing.id), box = $('clash');
    if (live && live.rev === editing.rev) { box.textContent = ''; return false; }
    box.innerHTML = `<div class="note"><b>${live ? esc(nameOf(live.updatedBy)) + ' changed this booking while you were editing.' : 'This booking was deleted while you were editing.'}</b><div class="row">${live ? '<button type="button" id="ctheirs">Load their version</button>' : ''}<button type="button" id="cmine">${live ? 'Keep mine and replace theirs' : 'Keep mine as a new booking'}</button></div></div>`;
    if (live) $('ctheirs').onclick = () => openForm(live);
    $('cmine').onclick = () => { if (!live) given = { type: 'New Booking', tourNo: editing.tourNo, voucherNo: bareV(editing) }; editing = live || null; box.textContent = ''; save(); };
    return true;
  }

  /* ---------- reservation vouchers from and to Excel: zList what the file holds, zOn the rows that are ticked, zMade the vouchers just made ---------- */
  let zList = null, zOn = new Set(), zMade = [], zBusy = false, zKept = null, zRun = 0;
  function closeImp() { if (zBusy) return; zRun++; zList = null; zOn.clear(); zMade = []; ['zlist', 'z_ask', 'z_hotel'].forEach((i) => { $(i).textContent = ''; }); $('z_do').classList.add('hide'); say('zmsg', ''); say('z_msg', ''); }
  const hotelNames = () => (hotels.length ? hotels.map((h) => h.name) : usedNames());
  /* One row of the file as a booking: { b, bad: what must be put right, have: already in the app, twin: looks the same as this one }. */
  function fromRow(x) {
    const bad = [], s = settings, line = (v, n) => cut(String(v ?? '').replace(/\s+/g, ' '), n), whole = (k, most) => { const v = String(x[k] ?? '').trim(); if (!v) return ''; if (!/^\d+$/.test(v) || Number(v) > most) { bad.push(`${RF.title(k)} must be a number`); return ''; } return Number(v); };
    const had = x.voucherNo && bookings.find((b) => same(vno(b)) === same(x.voucherNo)); if (had) return { x, have: had, bad, b: had };
    if (x.voucherNo) bad.push('empty the Voucher No, the app gives the number');
    if (x.kind && !/^new( booking)?$/.test(same(x.kind))) bad.push('only a New Booking can be made from a file');
    const hotel = hotelNames().find((n) => same(n) === same(x.hotel)), long = (k, n) => { if (String(x[k] || '').length > n) bad.push(`${RF.title(k)} is too long`); };
    const b = { type: 'New Booking', amendNo: '', reason: '', hotel: hotel || line(x.hotel, 200), tourNo: line(x.tourNo, 100), voucherNo: '', guest: line(x.guest, 200), nationality: line(x.nationality, 100), date: x.date || today(), checkin: x.checkin || '', nights: whole('nights', 3650), adults: whole('adults', 999), children: whole('children', 999), infants: '', remarks: x.remarks || s.dreq || '', avbBy: line(x.avbBy || s.avb, 200), rateBy: line(x.rateBy || s.rate, 200), fileHandler: line(current('fileHandlers', x.fileHandler || s.fh), 300), reservation: line(current('reservation', x.reservation || s.res), 300), amend: '', payTerms: V.terms, otherInstr: x.otherInstr || s.dinstr || '' };
    if (!b.tourNo) bad.push('Tour No is missing'); if (!b.guest) bad.push('Guest Name is missing'); if (!b.hotel) bad.push('Hotel Name is missing'); else if (!hotel) bad.push(`the hotel "${b.hotel}" is not in the Hotels list`);
    x.badDates.forEach((k) => bad.push(`${RF.title(k)} is not a date`)); if (!b.checkin && !x.badDates.includes('checkin')) bad.push('Check-in Date is missing');
    long('guest', 200); long('tourNo', 100); long('remarks', 3000); long('otherInstr', 3000);
    const ag = x.ages ? RF.agesOf(x.ages) : ''; if (ag === null) bad.push('Child Ages cannot be read, write them like 5 yrs, 7 months'); else if (ag && ag.split('|').length > (b.children || 0)) bad.push('more Child Ages than Children'); b.childAges = ag ? [...ag.split('|'), ...Array(30).fill('')].slice(0, Math.min(b.children || 0, 30)).join('|') : '';
    const known = [...$('g_cur').options].map((o) => o.value), nat = [...NATIONALITIES.COMMON, ...NATIONALITIES.ALL].find((n) => same(n) === same(b.nationality)); if (nat) b.nationality = nat;
    b.rooms = x.rooms.slice(0, 99).map((r, i) => { const w = x.rooms.length > 1 ? ` (room ${i + 1})` : '', cur = String(r.cur || 'USD').trim().toUpperCase(); if (!known.includes(cur)) bad.push(`the currency "${line(r.cur, 20)}" is not known${w}`); if (!/^[1-9]\d{0,3}$/.test(r.n || '')) bad.push('No of Rooms must be a number' + w); return { cat: line(r.cat, 100), type: line(r.type, 100), n: line(r.n, 100), basis: line(r.basis, 100), cur, rate: line(r.rate, 100) }; });
    if (!b.rooms.length) bad.push('the room is missing'); if (x.rooms.length > 99) bad.push('more than 99 rooms');
    b.category = [...new Set(b.rooms.map((r) => r.cat).filter(Boolean))].join(', ').slice(0, 4000);
    return { x, b, bad };
  }
  const sameStay = (a, b) => tourKey(a.tourNo) === tourKey(b.tourNo) && ['guest', 'hotel', 'checkin'].every((k) => same(a[k]) === same(b[k]));
  function impRows() {
    const l = (zList || []).map(fromRow), seen = [];
    l.forEach((r) => { if (r.have || r.bad.length) return; r.twin = bookings.find((b) => b.type !== 'Cancellation' && sameStay(b, r.b)); const up = !r.twin && seen.find((o) => sameStay(o.b, r.b)); if (up) r.up = up.x.row; seen.push(r); });
    return l;
  }
  function expList() {
    const h = $('z_hotel').value, [a, z] = [$('z_from').value, $('z_to').value], [f, t] = a && z && a > z ? [z, a] : [a, z];
    return bookings.filter((b) => (!h || same(b.hotel) === h) && (!f || String(b.checkin || '') >= f) && (!t || (b.checkin && b.checkin <= t)) && ($('z_can').checked || b.type !== 'Cancellation')).sort((x, y) => String(x.checkin || '').localeCompare(String(y.checkin || '')) || vno(x).localeCompare(vno(y), undefined, { numeric: true }));
  }
  function drawImp() {
    const now = $('z_hotel').value, names = [...hotels.map((h) => h.name), ...notListed()].sort((a, b) => a.localeCompare(b));
    $('z_hotel').innerHTML = '<option value="">All hotels</option>' + names.map((n) => `<option value="${esc(same(n))}">${esc(n)}</option>`).join(''); $('z_hotel').value = now; if ($('z_hotel').selectedIndex < 0) $('z_hotel').value = '';
    const n = expList().length; $('z_exp').disabled = !n; $('z_exp').textContent = n ? `Export ${many(n, 'voucher')} to Excel` : 'No vouchers to export';
    if (zBusy) return;
    if (!zList) { $('z_do').classList.add('hide'); $('zlist').innerHTML = zMade.map((m) => bookings.find((b) => b.id === m)).filter(Boolean).map((b) => `<div class="pk"><span><button type="button" class="lk" data-id="${esc(b.id)}">${esc(vno(b))}</button><br><small>${[b.guest, b.hotel, fd(b.checkin)].filter(Boolean).map(esc).join(' · ')}</small></span></div>`).join(''); return; }
    const l = impRows(), ok = l.filter((r) => !r.have && !r.bad.length), bad = l.filter((r) => r.bad.length), have = l.filter((r) => r.have);
    const good = new Set(ok.map((r) => r.x.row)); [...zOn].forEach((i) => { if (!good.has(i)) { zOn.delete(i); $('z_ask').textContent = ''; } });
    const row = (r) => { const b = r.b, i = r.x.row, info = [b.tourNo, b.checkin && fd(b.checkin), b.nights !== '' && many(b.nights, 'night'), paxText(b), b.childAges && 'ages ' + RF.ageWords(b.childAges), b.nationality].filter(Boolean).map(esc).join(' · '), rooms = b.rooms.map((q) => [q.n, q.cat, q.type, q.basis, q.rate && q.cur + ' ' + q.rate].filter(Boolean).join(' ')).filter(Boolean).map(esc).join('<br>');
      return `<div class="pk"><input type="checkbox" id="z_${i}" data-i="${i}"${zOn.has(i) ? ' checked' : ''}${r.bad.length ? ' disabled' : ''}><label for="z_${i}"><b>${esc(b.guest || '(no name)')}</b> · ${esc(b.hotel || '(no hotel)')}<br><small>${info}${rooms ? '<br>' + rooms : ''}<br>Excel row ${i}</small>${r.bad.length ? `<br><small class="bad">Put right in Excel: ${esc(r.bad.join('; '))}.</small>` : r.twin || r.up ? `<br><small class="bad">${r.twin ? `Looks the same as voucher ${esc(vno(r.twin))}, already made.` : `Looks the same as Excel row ${r.up}.`} Tick it only if you want another one.</small>` : ''}</label></div>`; };
    $('zlist').innerHTML = `<p class="rcap"><b>${many(ok.length, 'voucher')} ready</b>${bad.length ? ` · ${bad.length} to put right` : ''}${have.length ? ` · ${have.length} already in the app, left alone` : ''}</p>${bad.map(row).join('')}${ok.map(row).join('')}`;
    $('z_do').classList.remove('hide'); $('z_go').disabled = !zOn.size; $('z_go').textContent = zOn.size ? `Make ${many(zOn.size, 'voucher')}` : 'Make the vouchers';
  }
  $('bres').onclick = () => { if (!canEdit() || !leaveForm()) return; closeImp(); $('z_from').value = $('z_to').value = ''; $('z_can').checked = true; show('zw'); drawImp(); scrollTo(0, 0); };
  $('z_back').onclick = () => { if (!zBusy) show('lw'); };
  $('z_x').onclick = () => { if (zBusy) return; zList = null; zOn.clear(); $('z_ask').textContent = ''; say('zmsg', ''); drawImp(); };
  $('z_blank').onclick = async () => { try { const f = await RF.blank({ Hotels: hotelNames(), ...Object.fromEntries(Object.entries(PICKS).map(([l, P]) => [P.title, picksOf(l).map((c) => c.name)])) }); dl('Reservations-blank.xlsx', f, XLSXT); say('zmsg', 'Reservations-blank.xlsx is downloaded. Fill it in, save it, then choose it here.'); } catch (x) { say('zmsg', why(x), true); } };
  const XLSXT = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  $('z_pick').onclick = () => { if (!zBusy) $('z_file').click(); };
  $('z_file').onchange = async function () {
    const f = this.files[0], buf = f && f.arrayBuffer(); this.value = ''; if (!f || zBusy) return;
    const run = ++zRun; zList = null; zMade = []; zOn.clear(); $('z_ask').textContent = ''; drawImp(); say('zmsg', 'Reading the file...');
    try {
      if (f.size > 1e7) throw new Error('That file is too big.');
      const { list, extra } = await RF.read(await buf); if (run !== zRun || view !== 'zw') return;
      if (!list.length) throw new Error('There are no rows to import in that file.');
      if (list.length > 300) throw new Error(`That file has ${list.length} vouchers. Import at most 300 at a time.`);
      zList = list; impRows().forEach((r) => { if (!r.have && !r.bad.length && !r.twin && !r.up) zOn.add(r.x.row); });
      say('zmsg', f.name + (extra.length ? ' · Columns not used: ' + extra.slice(0, 10).join(', ') : '')); drawImp();
    } catch (x) { if (run === zRun) say('zmsg', why(x), true); }
  };
  $('zlist').onchange = (e) => { const i = Number(e.target.dataset.i); if (!i || zBusy) return; if (e.target.checked) zOn.add(i); else zOn.delete(i); $('z_ask').textContent = ''; drawImp(); $('z_' + i).focus(); };
  $('zlist').onclick = (e) => { const b = e.target.closest('[data-id]'), v = b && bookings.find((x) => x.id === b.dataset.id); if (v) { backTo = 'zw'; openV(v); scrollTo(0, 0); } };
  $('z_go').onclick = () => {
    if (!zOn.size || zBusy) return;
    $('z_ask').innerHTML = `<div class="note"><b>Make ${many(zOn.size, 'reservation voucher')}?</b><div>Each one gets its own voucher number.</div><div class="row"><button type="button" class="p" id="z_yes">Yes, make ${zOn.size === 1 ? 'it' : 'them'}</button><button type="button" id="z_no">Go back</button></div></div>`;
    $('z_no').onclick = () => { $('z_ask').textContent = ''; };
    $('z_yes').onclick = async () => {
      const l = impRows().filter((r) => zOn.has(r.x.row) && !r.bad.length && !r.have).map((r) => r.b); if (!l.length || zBusy || !canEdit()) return;
      zBusy = true; $('z_ask').textContent = ''; $('z_go').disabled = true; say('zmsg', 'Making the vouchers...'); let bad = null; const ids = l.map(() => F.push(at('bookings')).key);
      try {
        await send(async () => {
          /* The numbers are remembered, so trying again after a failed save does not use up others. */
          if (!zKept || zKept.n < l.length) zKept = { n: l.length, last: await nextN(l.length) };
          const first = zKept.last - zKept.n + 1;
          /* All of them together, or none. */
          await F.update(F.ref(db, home), Object.fromEntries(l.map((b, i) => ['bookings/' + ids[i], { ...b, voucherNo: joinV(b.tourNo, first + i), rev: 1, created: F.serverTimestamp(), createdBy: me, updated: F.serverTimestamp(), updatedBy: me }])));
        });
      } catch (x) { bad = x; }
      zBusy = false; if (bad) { if (view === 'zw') { say('zmsg', 'No voucher was made. ' + why(bad), true); drawImp(); } return; }
      zKept = null; new Map(l.map((b) => [tourKey(b.tourNo), b])).forEach((b) => saveTour(b.tourNo, b.guest));
      if (view !== 'zw') { closeImp(); return; }
      zList = null; zOn.clear(); zMade = ids; say('zmsg', many(l.length, 'voucher') + (l.length === 1 ? ' is' : ' are') + ' made. Press a voucher number to open it.'); drawImp();
    };
  };
  ['z_hotel', 'z_from', 'z_to', 'z_can'].forEach((i) => { $(i).onchange = () => { say('z_msg', ''); drawImp(); }; });
  $('z_exp').onclick = async () => {
    const l = expList(); if (!l.length) return; const dot = (d) => d.split('-').reverse().join('.'), d = [$('z_from').value, $('z_to').value].filter(Boolean).sort();
    const file = ['Reservations', $('z_hotel').value && $('z_hotel').selectedOptions[0].text.replace(/[^\w]+/g, '-').replace(/^-|-$/g, ''), d.length === 2 ? (d[0] === d[1] ? dot(d[0]) : dot(d[0]) + '-to-' + dot(d[1])) : d.length ? ($('z_from').value ? 'from-' : 'to-') + dot(d[0]) : 'all'].filter(Boolean).join('-') + '.xlsx';
    say('z_msg', 'Making the file...'); try { dl(file, await RF.write(l), XLSXT); say('z_msg', file + ' is downloaded.'); } catch (x) { say('z_msg', why(x), true); }
  };

  /* ---------- hotels ---------- */
  const usedNames = () => byHotel(bookings.filter((b) => same(b.hotel))).map((h) => h.name);
  const notListed = () => usedNames().filter((n) => !hotels.some((h) => same(h.name) === same(n)));
  const RULES = 'The hotel list is not switched on yet.';
  /* The team can copy the rules here, with the owner's email already filled in, instead of handling a file. */
  let rulesText = '';
  const fixRules = (what) => `<b>${what}</b> Firebase is still using the old rules. Do this once:<ol style="padding-left:20px;margin:8px 0"><li>Press <b>Copy the rules</b>.</li><li>Press <b>Open Firebase</b>. It opens the Rules page.${role !== 'owner' ? ' If Firebase says you have no access, ask the owner to do these steps.' : ''}</li><li>Click inside the box with the code. Press Ctrl + A, then Ctrl + V (on a Mac: Command + A, then Command + V).</li><li>Press <b>Publish</b>, then come back here. This message goes away by itself.</li></ol><div class="row"><button type="button" class="p" id="ru_cp">Copy the rules</button><button type="button" id="ru_go">Open Firebase</button></div><div class="m" id="ru_msg" role="status"></div>`;
  async function getRules() {
    if (!rulesText) { const r = await fetch('database.rules.json', { cache: 'no-store' }); if (!r.ok) throw new Error(); const t = await r.text(); JSON.parse(t); const own = Object.keys(people).find((k) => people[k].role === 'owner'); if (!own) throw new Error(); /* Some phones and browsers cut a paste off at 20,000 characters, so the spaces are left out. */
      rulesText = JSON.stringify(JSON.parse(t)).replace(/,"(?=[\w$]+":\{"[.$])/g, ',\n"').replace('put-your-email-here', mailOf(own)); }
    return rulesText;
  }
  function wireRules() {
    if ($('ru_cp')) {
      getRules().catch(() => {});
      $('ru_go').onclick = () => open('https://console.firebase.google.com/project/' + cfg.projectId + '/database/' + cfg.projectId + '-default-rtdb/rules', '_blank', 'noopener');
      $('ru_cp').onclick = () => getRules().then((t) => navigator.clipboard.writeText(t)).then(() => say('ru_msg', 'Copied. Now press Open Firebase.'), () => say('ru_msg', 'Could not copy. Refresh the page and try again.', true));
    }
  }
  const hotelWhy = (e) => (hotelsOff ? RULES : why(e));
  function fillHotels(name) {
    const names = hotels.length ? hotels.map((h) => h.name) : usedNames(), known = names.find((n) => same(n) === same(name));
    /* A booking keeps its hotel even if that hotel was deleted from the list. */
    if (name && !known) names.unshift(name);
    $('f_hotel').innerHTML = `<option value="">${names.length ? 'Choose a hotel...' : 'No hotels yet - add them under Hotels at the top'}</option>` + names.map((n) => `<option value="${esc(n)}">${esc(n)}</option>`).join('');
    $('f_hotel').value = known || name || '';
  }
  /* What is stored for a hotel. Address and contact people are left out until the rules accept them. */
  const GROUPS = { sales: 'Sales person', accounts: 'Accounts person' }, PF = ['name', 'phone', 'email'], BANK = { accName: 'Account name', accNo: 'Account number', bank: 'Bank', bankCode: 'Bank code', branch: 'Branch', branchCode: 'Branch code' };
  const bankKeys = Object.keys(BANK), MOST = 10;
  /* The first account is stored as accNo, bank and so on, the next ones as accNo2, bank2... */
  const slotKey = (k, i) => k + (i > 1 ? i : ''), slotOf = (h, i) => Object.fromEntries(bankKeys.map((k) => [k, String((h && h[slotKey(k, i)]) || '').trim().slice(0, 200)]));
  const anyBank = (a) => bankKeys.some((k) => a[k]);
  const code = (name, c) => [name, c && (name ? `(${c})` : 'code ' + c)].filter(Boolean).join(' '), bankLine = (a) => [a.accName, a.accNo, code(a.bank, a.bankCode), code(a.branch, a.branchCode)].filter(Boolean).join(' · ');
  const accountsOf = (h) => Array.from({ length: MOST }, (_, i) => ({ ...slotOf(h, i + 1), slot: i + 1 })).filter(anyBank);
  const hasBank = (h) => !!h && accountsOf(h).length > 0;
  const bankFields = (l) => Object.assign(slotOf(null, 1), ...l.map((a) => slotOf(a, 1)).filter(anyBank).slice(0, MOST).map((a, i) => Object.fromEntries(bankKeys.map((k) => [slotKey(k, i + 1), a[k]]))));
  const cut = (v, n) => String(v || '').trim().slice(0, n), person = (p) => ({ name: cut(p.name, 200), phone: cut(p.phone, 100), email: cut(p.email, 200) });
  const persons = (h, g) => Object.values((h && h[g]) || {}).filter((p) => p && typeof p === 'object');
  const perGroup = (f) => Object.fromEntries(Object.keys(GROUPS).map((g) => [g, f(g)]));
  /* The hotel's registration numbers, allowed by the same database rules as its bank details. */
  const REGNO = { vat: 'VAT Registration No', sltda: 'SLTDA Registration No' }, regKeys = Object.keys(REGNO);
  const record = (h) => ({ name: cut(cut(h.name, 4000).replace(/\s+/g, ' '), 200), phone: cut(h.phone, 100), email: cut(h.email, 200), ...(moreOn ? { address: cut(h.address, 500), ...perGroup((g) => persons(h, g).map(person).filter((p) => p.name).slice(0, 50)) } : {}), ...(bankOn ? Object.fromEntries(regKeys.map((k) => [k, cut(h[k], 100)]).filter((x) => x[1])) : {}), ...(bankOn || hasBank(h) ? bankFields(h.banks || accountsOf(h)) : {}) });
  async function addHotels(list) {
    const up = {}, seen = new Set(hotels.map((h) => same(h.name)));
    list.forEach((h) => { const o = record(h); if (!o.name || seen.has(same(o.name))) return; seen.add(same(o.name)); up['hotels/' + F.push(at('hotels')).key] = o; });
    if (Object.keys(up).length) await send(() => F.update(F.ref(db, home), up));
    return Object.keys(up).length;
  }
  let hEdit = null, hNew = false; /* the form is only there while a hotel is being added (hNew) or edited (hEdit) */
  const openH = new Set();
  const val = (i) => ($(i) ? $(i).value : '');
  const readHotel = () => ({ name: val('h_name'), phone: val('h_phone'), email: val('h_email'), address: val('h_addr'), ...Object.fromEntries(regKeys.map((k) => [k, val('h_' + k)])), banks: $('h_accts') ? readBanks('h') : [], ...perGroup((g) => [...document.querySelectorAll('.sp.' + g)].map((_, i) => Object.fromEntries(PF.map((f) => [f, val(g + i + f)])))) });
  function drawPersons(g, list) {
    if (!$('h_' + g)) return;
    $('h_' + g).innerHTML = list.map((p, i) => `<div class="sp ${g}"><div class="hd"><b>${GROUPS[g]} ${i + 1}</b><button type="button" class="d" data-x="${i}">Remove</button></div><label for="${g}${i}name">Name</label><input id="${g}${i}name" maxlength="200"><div class="g2"><div><label for="${g}${i}phone">Phone</label><input id="${g}${i}phone" maxlength="100"></div><div><label for="${g}${i}email">Email</label><input id="${g}${i}email" maxlength="200"></div></div></div>`).join('');
    list.forEach((p, i) => PF.forEach((f) => { $(g + i + f).value = p[f] || ''; }));
    $('h_' + g).querySelectorAll('[data-x]').forEach((b) => { b.onclick = () => drawPersons(g, readHotel()[g].filter((_, i) => i !== Number(b.dataset.x))); });
    $('h_add_' + g).classList.toggle('hide', list.length >= 50);
  }
  /* One box for each bank account of a hotel (h) or supplier (u); there is always at least one to type in. */
  const readBanks = (pre) => [...$(pre + '_accts').querySelectorAll('.acct')].map((_, i) => Object.fromEntries(bankKeys.map((k) => [k, val(pre + '_' + slotKey(k, i + 1))])));
  function drawAccounts(pre, list) {
    if (!$(pre + '_accts')) return;
    const l = list.length ? list : [{}], id = (k, i) => pre + '_' + slotKey(k, i + 1);
    $(pre + '_accts').innerHTML = l.map((_, i) => `<div class="sp acct"><div class="hd"><b>Bank account${l.length > 1 ? ' ' + (i + 1) : ''}</b>${l.length > 1 ? `<button type="button" class="d" data-x="${i}">Remove</button>` : ''}</div><div class="g2">${bankKeys.map((k) => `<div><label for="${id(k, i)}">${BANK[k]}</label><input id="${id(k, i)}" maxlength="200"${/No|Code/.test(k) ? ' inputmode="numeric"' : ''} autocomplete="off"></div>`).join('')}</div></div>`).join('');
    l.forEach((a, i) => bankKeys.forEach((k) => { $(id(k, i)).value = a[k] || ''; }));
    $(pre + '_accts').querySelectorAll('[data-x]').forEach((b) => { b.onclick = () => drawAccounts(pre, readBanks(pre).filter((_, i) => i !== Number(b.dataset.x))); });
    $(pre + '_add_acct').classList.toggle('hide', l.length >= MOST);
    $(pre + '_add_acct').onclick = () => { const n = readBanks(pre); drawAccounts(pre, [...n, {}]); $(id('accName', n.length)).focus(); };
  }
  function fillHotel(h) {
    drawAccounts('h', (h && h.banks) || accountsOf(h));
    [['h_name', h.name], ['h_phone', h.phone], ['h_email', h.email], ['h_addr', h.address], ...regKeys.map((k) => ['h_' + k, h[k]])].forEach(([i, v]) => { if ($(i)) $(i).value = v || ''; });
    Object.keys(GROUPS).forEach((g) => drawPersons(g, persons(h, g)));
  }
  $('home').onclick = () => { if (role && bookings && leaveForm()) { hEdit = editing = null; hNew = false; sEdit = {}; backTo = 'lw'; show('lw'); scrollTo(0, 0); } };
  $('bhot').onclick = () => { if (leaveForm()) { hEdit = null; hNew = false; openH.clear(); $('hw').textContent = $('tw').textContent = ''; show('hw'); drawHotels(); } };
  /* Completed from the day after check-out. A guest who is staying now still counts as future. */
  function tally(name) {
    const l = bookings.filter((b) => same(b.hotel) === same(name)), off = l.filter((b) => b.type === 'Cancellation').length, now = today();
    const done = l.filter((b) => b.type !== 'Cancellation' && b.checkin && (checkout(b) || b.checkin) < now).length;
    return [['Future', l.length - off - done], ['Completed', done], ['Cancelled', off]];
  }
  function drawHotels() {
    const keep = $('h_name') ? readHotel() : {}, was = document.activeElement, focus = was && was.id, caret = was && was.selectionStart;
    /* The details were off when this hotel was opened, and have just been switched on. */
    if ($('h_name') && !$('h_addr') && hEdit) Object.assign(keep, { address: hEdit.address }, perGroup((g) => hEdit[g]));
    if ($('h_name') && !$('h_bank') && hEdit) { keep.banks = accountsOf(hEdit); regKeys.forEach((k) => { keep[k] = hEdit[k]; }); }
    if (hEdit && !hotels.some((h) => h.id === hEdit.id)) { hEdit = null; hNew = true; } /* deleted by someone else: what was typed stays */
    const count = (n) => bookings.filter((b) => same(b.hotel) === same(n)).length, more = hotelsOff ? [] : notListed(), used = hEdit ? count(hEdit.name) : 0;
    $('hw').innerHTML = `<h2>Hotels</h2>${hotelsOff ? '' : '<div class="row" style="margin:0 0 10px"><button type="button" id="h_xl">Import / Export (Excel)</button>' + (hNew || hEdit ? '' : '<button type="button" class="p" id="h_new">New hotel</button>') + '</div>'}${hotelsOff ? `<div class="note">${fixRules('The hotel list is not switched on yet.')}</div>` : `${moreOn === false ? `<div class="note" style="margin-bottom:12px">${fixRules('Hotel address, sales people and accounts people are not switched on yet.')}</div>` : bankOn === false ? `<div class="note" style="margin-bottom:12px">${fixRules('Hotel bank details are not switched on yet.')}</div>` : ''}${hNew || hEdit ? `<form id="hf"><label for="h_name">${hEdit ? 'Edit hotel name' : 'Hotel name'}</label><input id="h_name" maxlength="200" required><div class="g2"><div><label for="h_phone">Hotel phone</label><input id="h_phone" maxlength="100"></div><div><label for="h_email">Hotel email</label><input id="h_email" maxlength="200"></div></div>
${moreOn ? '<label for="h_addr">Hotel address</label><textarea id="h_addr" rows="2" maxlength="500"></textarea>' + (bankOn ? `<div class="g2">${regKeys.map((k) => `<div><label for="h_${k}">${REGNO[k]}</label><input id="h_${k}" maxlength="100" autocomplete="off"></div>`).join('')}</div>` + '<div id="h_accts"></div><div class="row"><button type="button" id="h_add_acct">+ Add bank account</button></div>' : '') + Object.keys(GROUPS).map((g) => `<div id="h_${g}"></div><div class="row"><button type="button" id="h_add_${g}">+ Add ${GROUPS[g].toLowerCase()}</button></div>`).join('') : ''}
${used ? `<div class="m">${canEdit() ? `A new name is also changed on ${many(used, 'booking')} for this hotel.` : 'The name is used in bookings, so only the reservation people can change it. You can change everything else.'}</div>` : ''}<div class="row"><button class="p" id="h_go">${hEdit ? 'Save changes' : 'Add hotel'}</button><button type="button" id="h_no">Cancel</button></div></form>` : ''}`}<div class="m" id="hmsg" role="alert"></div>
${more.length ? `<div class="note">${many(more.length, 'hotel')} used in bookings ${more.length === 1 ? 'is' : 'are'} not in this list: ${more.slice(0, 5).map(esc).join(', ')}${more.length > 5 ? '...' : ''}<div class="row"><button type="button" id="h_all">Add ${more.length === 1 ? 'it' : 'them all'}</button></div></div>` : ''}
<div style="margin-top:14px">${hotels.map((h) => `<div class="ho"><div class="hbox"><div class="hline"><button type="button" class="hopen" id="hn_${esc(h.id)}" data-o="${esc(h.id)}" aria-expanded="${openH.has(h.id)}">${esc(h.name)}</button><span class="cts">${tally(h.name).map(([t, n]) => `<span>${t}: <b>${n}</b></span>`).join('')}</span></div><div class="hinfo${openH.has(h.id) ? '' : ' hide'}"><small>${[h.address, [h.phone, h.email].filter(Boolean).join(' · '), ...regKeys.map((k) => h[k] && REGNO[k] + ': ' + h[k]), ...Object.keys(GROUPS).flatMap((g) => persons(h, g).map((p) => (g === 'sales' ? 'Sales: ' : 'Accounts: ') + PF.map((f) => p[f]).filter(Boolean).join(' · '))), ...accountsOf(h).map((a, i, l) => `Bank account${l.length > 1 ? ' ' + (i + 1) : ''}: ` + bankLine(a))].filter(Boolean).map(esc).join('<br>') || 'No details saved yet.'}</small></div></div><div class="row"><button data-b="${esc(h.id)}">Bookings</button><button data-e="${esc(h.id)}">Edit</button>${canRun() ? `<button class="d" data-d="${esc(h.id)}">Delete</button>` : ''}</div></div>`).join('') || (hotelsOff ? '' : '<small style="color:var(--mu)">No hotels saved yet.</small>')}</div><div class="row"><button id="hclose">Back</button></div>`;
    if ($('hf')) { fillHotel(keep); $('h_name').readOnly = used > 0 && !canEdit(); }
    if (focus && $(focus)) { $(focus).focus(); if (typeof caret === 'number') $(focus).setSelectionRange(caret, caret); }
    Object.keys(GROUPS).forEach((g) => { if ($('h_add_' + g)) $('h_add_' + g).onclick = () => { const l = readHotel()[g]; drawPersons(g, [...l, {}]); $(g + l.length + 'name').focus(); }; });
    wireRules();
    const tell = (t, bad) => { if ($('hmsg')) say('hmsg', t, bad); }, find = (id) => hotels.find((h) => h.id === id);
    const load = (h, add = false) => { hEdit = h; hNew = add; $('hw').textContent = ''; drawHotels(); if (h) { fillHotel(h); scrollTo(0, 0); } if ($('h_name')) $('h_name').focus(); };
    if ($('h_new')) $('h_new').onclick = () => load(null, true);
    if ($('h_xl')) $('h_xl').onclick = () => { hEdit = null; hNew = false; openHx('hotels'); };
    $('hclose').onclick = () => { hEdit = null; hNew = false; show('lw'); };
    if ($('h_no')) $('h_no').onclick = () => load(null);
    if ($('h_all')) $('h_all').onclick = () => addHotels(more.map((name) => ({ name }))).then((n) => tell(many(n, 'hotel') + ' added.'), (e) => tell(hotelWhy(e), true));
    if ($('hf')) $('hf').onsubmit = async (e) => {
      e.preventDefault();
      const typed = readHotel(), o = record(typed), was = hEdit;
      if (!o.name) { tell('Type the hotel name.', true); return; }
      if (hotels.some((h) => same(h.name) === same(o.name) && (!was || h.id !== was.id))) { tell(o.name + ' is already in the list.', true); return; }
      for (const g of Object.keys(GROUPS)) {
        const i = typed[g].findIndex((p) => !p.name.trim() && (p.phone.trim() || p.email.trim()));
        if (i >= 0) { tell(`Type the name of ${GROUPS[g].toLowerCase()} ${i + 1}.`, true); $(g + i + 'name').focus(); return; }
      }
      if (was && JSON.stringify(record(find(was.id))) !== JSON.stringify(record(was))) { tell('Someone else changed this hotel while you were editing. Press Cancel, then Edit again.', true); return; }
      /* Close the form at once, so the same hotel is never added twice while it is saving. */
      const before = hotels; load(null);
      try {
        if (was) {
          /* The hotel and its bookings change together, or not at all. */
          const up = { ['hotels/' + was.id]: o }, hit = was.name === o.name ? [] : bookings.filter((b) => same(b.hotel) === same(was.name));
          hit.forEach((b) => { const p = 'bookings/' + b.id + '/'; up[p + 'hotel'] = o.name; up[p + 'rev'] = b.rev + 1; up[p + 'updated'] = F.serverTimestamp(); up[p + 'updatedBy'] = me; });
          await send(() => F.update(F.ref(db, home), up));
        } else await addHotels([...(before.length ? [] : usedNames().filter((n) => same(n) !== same(o.name)).map((name) => ({ name }))), o]); /* The first hotel must not hide the ones that so far exist only in bookings. */
        tell(o.name + (was ? ' saved.' : ' added.'));
      } catch (x) {
        if (view === 'hw' && (!$('h_name') || !$('h_name').value)) { load(was, !was); fillHotel(typed); }
        tell(hotelWhy(x), true);
      }
    };
    $('hw').querySelectorAll('[data-o]').forEach((b) => { b.onclick = () => { const on = !openH.has(b.dataset.o); if (on) openH.add(b.dataset.o); else openH.delete(b.dataset.o); b.setAttribute('aria-expanded', on); b.parentElement.nextElementSibling.classList.toggle('hide', !on); }; });
    $('hw').querySelectorAll('[data-e]').forEach((b) => { b.onclick = () => load(find(b.dataset.e)); });
    $('hw').querySelectorAll('[data-b]').forEach((b) => { b.onclick = () => { const h = find(b.dataset.b); hEdit = null; hNew = false; blank(); rep = 'hot'; show('rw'); drawReport(); $('r_hotel').value = same(h.name); drawReport(); scrollTo(0, 0); }; });
    $('hw').querySelectorAll('[data-d]').forEach((b) => { b.onclick = () => {
      const h = find(b.dataset.d);
      if (b.textContent === 'Delete') { b.textContent = 'Sure?'; setTimeout(() => { b.textContent = 'Delete'; }, 4000); return; }
      send(() => F.remove(at('hotels/' + h.id))).then(() => tell(h.name + ' deleted from the list. Its bookings are kept.'), (x) => tell(hotelWhy(x), true));
    }; });
  }

  /* ---------- hotels and suppliers from and to Excel: hxK which of the two, hxList what the file holds, hxOn the rows that are ticked ---------- */
  const HX = {
    hotels: { one: 'hotel', Many: 'Hotels', all: () => hotels, may: () => canHotel(), why: (x) => hotelWhy(x), back: () => { show('hw'); drawHotels(); }, out: 'All saved hotels with their contact details, bank accounts and people, in the same columns as the blank file.', rows: () => hotels.map((h) => ({ ...h, banks: accountsOf(h), ...perGroup((g) => persons(h, g)) })) },
    suppliers: { one: 'supplier', Many: 'Suppliers', all: () => suppliers, may: () => canPay(), why: (x) => why(x), back: () => { show('uw'); drawSup(); }, out: 'All saved suppliers with their category and bank accounts, in the same columns as the blank file.', rows: () => suppliers.map((h) => ({ ...h, cat: catOf(h) === NOCAT ? '' : catOf(h), banks: accountsOf(h) })) },
  };
  let hxK = 'hotels';
  function openHx(k) {
    hxK = k; const K = HX[k], n = K.Many.toLowerCase(); $('y_h').textContent = K.Many + ' (Excel)'; $('y_h1').textContent = `Add ${n} from an Excel file`; $('y_h2').textContent = `Export ${n} to an Excel file`; $('y_t2').textContent = K.out;
    $('y_t1').textContent = `Fill in the blank Excel file, one row for each ${K.one}, then choose it here. ${K.Many} that are already saved are ignored. You see everything before anything is saved.`;
    show('yw'); drawHx(); scrollTo(0, 0);
  }
  let hxList = null, hxOn = new Set(), hxBusy = false, hxRun = 0;
  function closeHx() { if (hxBusy) return; hxRun++; hxList = null; hxOn.clear(); $('ylist').textContent = $('y_ask').textContent = ''; $('y_do').classList.add('hide'); say('ymsg', ''); say('y_msg', ''); }
  /* A row of the file as a hotel: { h, bad: what must be put right, dup: ignored, because that hotel is already saved or stands higher up in the file }. */
  function hxRow(x) { return hxK === 'hotels' ? hxHotel(x) : hxSup(x); }
  /* A category may be written a little differently: Guide, chauffeurs. An empty one is allowed and can be chosen later. */
  const catIs = (t) => { const f = (v) => same(v).replace(/ies$/, 'y').replace(/s$/, ''); return cats().find((c) => f(c) === f(t)) || ''; };
  function hxSup(x) {
    const bad = [...x.bad], one = (v, n = 200) => cut(String(v || '').replace(/\s+/g, ' '), n), h = { name: one(x.name), short: one(x.short, 60), cat: catIs(x.cat) };
    if (!x.name) bad.push('Supplier Name is missing'); if (String(x.name).length > 200) bad.push('Supplier Name is too long'); if (String(x.short || '').length > 60) bad.push('Short Name is too long');
    if (x.cat && same(x.cat) !== same(NOCAT) && !h.cat) bad.push(`Category "${one(x.cat, 40)}" is not one of ${cats().join(', ')}`);
    h.banks = x.banks.map((r) => Object.fromEntries(bankKeys.map((k) => [k, one(r[k])]))); if (h.banks.length > MOST) bad.push(`more than ${MOST} bank accounts`);
    return { x, h, bad };
  }
  function hxHotel(x) {
    const bad = [...x.bad], one = (v) => cut(String(v || '').replace(/\s+/g, ' '), 200), h = { name: one(x.name) };
    if (!x.name) bad.push('Hotel Name is missing'); if (String(x.name).length > 200) bad.push('Hotel Name is too long');
    [['phone', 'Hotel phone', 100], ['email', 'Hotel email', 200], ['address', 'Hotel address', 500], ...regKeys.map((k) => [k, REGNO[k], 100])].forEach(([k, t, n]) => { if (String(x[k] || '').length > n) bad.push(t + ' is too long'); h[k] = k === 'address' ? cut(x[k], n) : one(x[k]).slice(0, n); });
    h.banks = x.banks.map((r) => Object.fromEntries(bankKeys.map((k) => [k, one(r[k])]))); if (h.banks.length > MOST) bad.push(`more than ${MOST} bank accounts`);
    Object.keys(GROUPS).forEach((g) => { h[g] = x[g].map(person); if (h[g].length > 50) bad.push('more than 50 people'); });
    return { x, h, bad };
  }
  function hxRows() {
    const have = HX[hxK].all(), seen = new Set(have.map((h) => same(h.name))), used = new Map();
    /* As in the form: a short name stands for one supplier only. */
    if (hxK === 'suppliers') have.forEach((h) => [h.name, h.short].forEach((n) => { if (same(n)) used.set(same(n), h.name); }));
    return (hxList || []).map((x) => {
      const r = hxRow(x), k = same(x.name); r.dup = !!k && seen.has(k); if (k) seen.add(k);
      if (hxK === 'suppliers' && !r.dup) { const l = [r.h.name, r.h.short].filter((n) => same(n)); l.forEach((n) => { const o = used.get(same(n)); if (o) r.bad.push(`${n} is already used for ${o}`); }); if (!r.bad.length) l.forEach((n) => used.set(same(n), r.h.name)); }
      return r;
    });
  }
  function drawHx() {
    const K = HX[hxK], have = K.all().length, n = K.Many.toLowerCase(); $('y_exp').disabled = !have; $('y_exp').textContent = have ? `Export ${many(have, K.one)} to Excel` : `No ${n} to export`;
    if (hxBusy) return;
    if (!hxList) { $('y_do').classList.add('hide'); $('ylist').textContent = ''; return; }
    const l = hxRows(), dup = l.filter((r) => r.dup), bad = l.filter((r) => !r.dup && r.bad.length), add = l.filter((r) => !r.dup && !r.bad.length), good = new Set(add.map((r) => r.x.row));
    [...hxOn].forEach((i) => { if (!good.has(i)) { hxOn.delete(i); $('y_ask').textContent = ''; } });
    const row = (r) => { const i = r.x.row, h = r.h, info = [hxK === 'suppliers' && (h.cat || NOCAT), h.short && 'Short name: ' + h.short, h.address, [h.phone, h.email].filter(Boolean).join(' · '), ...regKeys.map((k) => h[k] && REGNO[k] + ': ' + h[k]), ...Object.keys(GROUPS).flatMap((g) => (h[g] || []).map((p) => `${GROUPS[g]}: ` + PF.map((f) => p[f]).filter(Boolean).join(' · '))), ...h.banks.map((a) => 'Bank account: ' + bankLine(a))].filter(Boolean);
      return `<div class="pk"><input type="checkbox" id="y_${i}" data-i="${i}"${hxOn.has(i) ? ' checked' : ''}${r.bad.length ? ' disabled' : ''}><label for="y_${i}"><b>${esc(h.name || '(no name)')}</b><br><small>${[...info, 'Excel row ' + i].map(esc).join('<br>')}</small>${r.bad.length ? `<br><small class="bad">Put right in Excel: ${esc([...new Set(r.bad)].join('; '))}.</small>` : ''}</label></div>`; };
    $('ylist').innerHTML = `<p class="rcap"><b>${many(add.length, 'new ' + K.one)}</b>${bad.length ? ` · ${bad.length} to put right` : ''}</p>${dup.length ? `<p class="rcap">${many(dup.length, 'duplicate')} ignored: ${dup.slice(0, 20).map((r) => esc(r.h.name)).join(', ')}${dup.length > 20 ? ` and ${dup.length - 20} more` : ''}</p>` : ''}${[...bad, ...add].map(row).join('')}`;
    $('y_do').classList.remove('hide'); $('y_go').disabled = !hxOn.size; $('y_go').textContent = hxOn.size ? `Add ${many(hxOn.size, K.one)}` : `No ${n} to add`;
  }
  $('y_back').onclick = () => { if (!hxBusy) HX[hxK].back(); };
  $('y_x').onclick = () => { if (hxBusy) return; hxList = null; hxOn.clear(); $('y_ask').textContent = ''; say('ymsg', ''); drawHx(); };
  $('y_blank').onclick = async () => { const f = HX[hxK].Many + '-blank.xlsx'; try { dl(f, await RF.blankList(hxK, hxK === 'suppliers' ? ['Category is one of: ' + cats().join(', ') + '. Left empty, it can be chosen later in the app.'] : []), XLSXT); say('ymsg', f + ' is downloaded. Fill it in, save it, then choose it here.'); } catch (x) { say('ymsg', why(x), true); } };
  $('y_pick').onclick = () => { if (!hxBusy) $('y_file').click(); };
  $('y_file').onchange = async function () {
    const f = this.files[0], buf = f && f.arrayBuffer(); this.value = ''; if (!f || hxBusy) return;
    const run = ++hxRun; hxList = null; hxOn.clear(); $('y_ask').textContent = ''; drawHx(); say('ymsg', 'Reading the file...');
    try {
      if (f.size > 1e7) throw new Error('That file is too big.');
      const { list, extra } = await RF.readList(hxK, await buf); if (run !== hxRun || view !== 'yw') return;
      if (!list.length) throw new Error('There are no rows to import in that file.');
      if (list.length > 500) throw new Error(`That file has ${list.length} ${HX[hxK].Many.toLowerCase()}. Import at most 500 at a time.`);
      hxList = list; hxRows().forEach((r) => { if (!r.bad.length && !r.dup) hxOn.add(r.x.row); });
      say('ymsg', f.name + (extra.length ? ' · Columns not used: ' + extra.slice(0, 10).join(', ') : '')); drawHx();
    } catch (x) { if (run === hxRun) say('ymsg', why(x), true); }
  };
  $('ylist').onchange = (e) => { const i = Number(e.target.dataset.i); if (!i || hxBusy) return; if (e.target.checked) hxOn.add(i); else hxOn.delete(i); $('y_ask').textContent = ''; drawHx(); $('y_' + i).focus(); };
  $('y_go').onclick = () => {
    const pick = () => hxRows().filter((r) => hxOn.has(r.x.row) && !r.bad.length && !r.dup), n = pick().length; if (!n || hxBusy) return;
    $('y_ask').innerHTML = `<div class="note"><b>Add ${many(n, HX[hxK].one)}?</b><div class="row"><button type="button" class="p" id="y_yes">Yes, add ${n === 1 ? 'it' : 'them'}</button><button type="button" id="y_no">Go back</button></div></div>`;
    $('y_no').onclick = () => { $('y_ask').textContent = ''; };
    $('y_yes').onclick = async () => {
      const now = pick(); if (!now.length || hxBusy || !HX[hxK].may()) return;
      hxBusy = true; $('y_ask').textContent = ''; $('y_go').disabled = true; say('ymsg', 'Saving...'); let bad = null; const up = {}, K = HX[hxK];
      now.forEach((r) => { up[hxK + '/' + F.push(at(hxK)).key] = hxK === 'hotels' ? record(r.h) : supOf(r.h); });
      /* The first saved hotel must not hide the ones that so far exist only in bookings. */
      if (hxK === 'hotels' && !hotels.length) usedNames().filter((u) => !now.some((r) => same(r.h.name) === same(u))).forEach((name) => { up['hotels/' + F.push(at('hotels')).key] = record({ name }); });
      try { await send(() => F.update(F.ref(db, home), up)); } catch (x) { bad = x; }
      hxBusy = false; if (view !== 'yw') { closeHx(); return; }
      if (bad) say('ymsg', 'Nothing was saved. ' + K.why(bad), true); else { hxList = null; hxOn.clear(); say('ymsg', many(now.length, K.one) + ' added.'); }
      drawHx();
    };
  };
  $('y_exp').onclick = async () => {
    const K = HX[hxK]; if (!K.all().length) return; const file = `${K.Many}-${today().split('-').reverse().join('.')}.xlsx`; say('y_msg', 'Making the file...');
    try { dl(file, await RF.writeList(hxK, K.rows()), XLSXT); say('y_msg', file + ' is downloaded.'); } catch (x) { say('y_msg', why(x), true); }
  };

  /* ---------- suppliers: names with their bank details, for people who make payments ---------- */
  function watchSup() {
    if (canPay() === !!supStop) return;
    if (!canPay()) { supStop(); supStop = null; suppliers = []; supOn = null; return; }
    let off = () => {}, again;
    /* Refused until the database rules with the suppliers part are published. */
    const watch = () => { off = F.onValue(at('suppliers'), (s) => { supOn = true; suppliers = Object.entries(s.val() || {}).map(([id, h]) => ({ ...h, id })).sort((a, b) => a.name.localeCompare(b.name)); fresh(); }, () => { const first = supOn !== false; supOn = false; suppliers = []; if (first) fresh(); again = setTimeout(watch, 5000); }); };
    supStop = () => { clearTimeout(again); off(); }; watch();
  }
  let uEdit = null, uNew = false, uSure = ''; /* like the hotels: the form is only there while a supplier is being added (uNew) or edited (uEdit) */
  /* The kinds of suppliers. uCat is the open one: '' shows all, NOCAT those saved before there were kinds. */
  const CATS = ['Chauffeur', 'Guides', 'Utility', 'Staff', 'Rent', 'Restaurants', 'Activities', 'Transfer vehicles', 'Vehicle owners', 'Other'], NOCAT = 'No category yet';
  /* newCats: the ones hosts added, shown before Other. */
  let newCats = [], ncSure = '';
  /* One category for transfer vehicles: the one a host made by hand (ownTV), else the built-in one. */
  const TV = 'Transfer vehicles', isTV = (n) => /^(transfer|transport)s? vehicles?( and owners)?$/.test(String(n || '').trim().toLowerCase().replace(/[\s_-]+/g, ' ')), ownTV = () => (newCats.find((c) => c.name !== TV && isTV(c.name)) || { name: TV }).name;
  const cats = () => [...CATS.slice(0, -1).filter((c) => c !== TV || ownTV() === TV), ...newCats.map((c) => c.name).filter((n) => !CATS.includes(n)), 'Other'], catOf = (h) => (cats().includes(h.cat) ? h.cat : isTV(h.cat) ? ownTV() : NOCAT);
  let uCat = '';
  /* What the operation people registered shows with the suppliers too. It is only read here: it is changed in the registration it comes from.
     The vehicles are named with their owner, who is paid for them. regMem keeps the lists until something changes. */
  let regL = {}, regMem = {};
  function regs() {
    if (regMem.all) return regMem.all; const own = (t) => 'Owner: ' + t.name, V1 = 'Vehicle Registration';
    regMem.all = [...vOwners.flatMap((o) => { const t = voTree(o); return [{ cat: 'Vehicle owners', from: V1, name: t.name, short: t.short, info: [o.tv && TV, t.phone, t.cars.length && `Vehicle${t.cars.length > 1 ? 's' : ''}: ` + t.cars.map((c) => (c.no && c.type ? `${c.no} (${c.type})` : c.no || c.type)).join(', ')], bank: t.bank }, ...t.drivers.map((d) => ({ cat: 'Chauffeur', from: V1, name: d.name, short: d.short, info: [d.phone, d.own ? 'Also the vehicle owner' : own(t)], bank: d.bank }))]; }),
      ...guides.map((g) => ({ cat: 'Guides', from: REGS.gui, name: g.name, short: g.short, info: [g.langs, g.phone], bank: bankIn(g, '') })), ...Object.entries(RG).flatMap(([k, R]) => (regL[R.list] || []).map((x) => ({ cat: R.cat, from: REGS[k], name: x.name, short: x.short, info: [x.place, x.phone], bank: bankIn(x, '') })))].filter((r) => r.name);
    return regMem.all;
  }
  /* The same as payees: one for each name, with every bank account that is saved for it. */
  function regPay(cat) {
    if (regMem[cat]) return regMem[cat]; const m = new Map();
    regs().filter((r) => r.cat === cat).forEach((r) => { const k = same(r.name); if (!m.has(k)) m.set(k, { name: r.name, short: [], banks: [] }); const x = m.get(k); if (r.short && !x.short.includes(r.short)) x.short.push(r.short); if (anyBank(r.bank) && !x.banks.some((b) => bankKeys.every((y) => b[y] === r.bank[y]))) x.banks.push(r.bank); });
    regMem[cat] = [...m.values()].map((x) => ({ name: x.name, short: x.short.join(', '), cat, ...bankFields(x.banks) })); return regMem[cat];
  }
  const regOf = (n, cat = '') => (same(n) && [cat, 'Vehicle owners', 'Chauffeur', 'Guides', 'Restaurants', 'Activities'].filter(Boolean).map((c) => regPay(c).find((r) => same(r.name) === same(n))).find(Boolean)) || null;
  /* Keeps what is chosen, unless that category was deleted meanwhile. */
  function drawCats(now = $('u_cat').value) {
    const t = '<option value="">Choose...</option>' + cats().map((c) => `<option>${esc(c)}</option>`).join(''); if ($('u_cat').dataset.was !== t) $('u_cat').innerHTML = $('u_cat').dataset.was = t;
    $('u_cat').value = cats().includes(now) ? now : '';
    const may = canRun() && staffOn === true; $('u_cnew').classList.toggle('hide', !may); if (!may) catForm(false);
    $('u_cl').innerHTML = newCats.map((c) => { const n = suppliers.filter((h) => catOf(h) === c.name).length; return `<div class="xr"><span>${esc(c.name)}</span>${n ? `<small style="color:var(--mu)">${many(n, 'supplier')}</small>` : `<button type="button" data-d="${esc(c.id)}">${ncSure === c.id ? 'Sure?' : 'Delete'}</button>`}</div>`; }).join('') + (newCats.length ? '<div class="m">A category with suppliers in it cannot be deleted.</div>' : '');
  }
  function catForm(on) { $('u_cf').classList.toggle('hide', !on); $('u_cnew').setAttribute('aria-expanded', on); $('u_cn').value = ncSure = ''; say('u_cm', ''); }
  $('u_cnew').onclick = () => { const on = $('u_cf').classList.contains('hide'); catForm(on); drawCats(); if (on) $('u_cn').focus(); };
  $('u_cx').onclick = () => catForm(false);
  $('u_cf').onsubmit = async (e) => {
    e.preventDefault(); if ($('u_cgo').disabled || !canRun()) return;
    const name = cut($('u_cn').value.replace(/\s+/g, ' '), 60), had = catIs(name) || [INNS, NOCAT, 'All'].find((c) => same(c).replace(/s$/, '') === same(name).replace(/s$/, ''));
    if (!name) { say('u_cm', 'Type the category name.', true); return; }
    if (had) { say('u_cm', had === 'All' || had === NOCAT ? `"${had}" is already used by the app. Choose another name.` : `There is already a category ${had}.`, true); return; }
    $('u_cgo').disabled = true;
    try { await send(() => F.set(at('lists/supplierCategories/' + F.push(at('lists/supplierCategories')).key), { name })); $('u_cn').value = ''; say('u_cm', name + ' added. It is now in the payment vouchers too.'); } catch (x) { say('u_cm', why(x), true); } finally { $('u_cgo').disabled = false; }
  };
  $('u_cl').onclick = (e) => {
    const { d } = e.target.dataset, c = newCats.find((x) => x.id === d); if (!c || !canRun()) return;
    if (ncSure !== d) { ncSure = d; drawCats(); setTimeout(() => { if (ncSure === d) { ncSure = ''; drawCats(); } }, 4000); return; }
    ncSure = ''; if (suppliers.some((h) => catOf(h) === c.name)) { drawCats(); return; }
    send(() => F.remove(at('lists/supplierCategories/' + d))).then(() => say('u_cm', c.name + ' deleted.'), (x) => say('u_cm', why(x), true));
  };
  const supOf = (o) => ({ name: cut(cut(o.name, 4000).replace(/\s+/g, ' '), 200), ...(cut(o.short, 60) ? { short: cut(cut(o.short, 200).replace(/\s+/g, ' '), 60) } : {}), ...(cut(o.nom, 30) ? { nom: cut(o.nom, 30) } : {}), ...(cut(o.cat, 60) ? { cat: cut(o.cat, 60) } : {}), ...bankFields(o.banks || accountsOf(o)) });
  /* nom: a nominal code given to a supplier when that was still possible. It is no longer shown, only kept. */
  const readSup = () => ({ name: val('u_name'), short: val('u_short'), nom: uEdit ? uEdit.nom : '', cat: $('u_cat').value, banks: readBanks('u') });
  const formSup = () => { $('uf').classList.toggle('hide', supOn !== true || !(uNew || uEdit)); $('u_top').classList.toggle('hide', supOn !== true); $('u_new').classList.toggle('hide', uNew || !!uEdit); };
  function editSup(h, add = false) {
    uEdit = h; uNew = add; formSup(); drawCats(h ? catOf(h) : uCat); $('u_name').value = h ? h.name : ''; $('u_short').value = (h && h.short) || ''; drawAccounts('u', accountsOf(h));
    $('u_nl').textContent = h ? 'Edit supplier name' : 'Supplier name'; $('u_go').textContent = h ? 'Save changes' : 'Add supplier';
  }
  /* ---------- nominal codes: each with its description, chosen for the expenses of a payment ---------- */
  /* Two lists on one page: the nominal codes, and the DMC nominal codes, for the vouchers of Seasons Holidays DMC. nList is the open one. */
  const NLISTS = { nominalCodes: 'Nominal codes', dmcNominalCodes: 'DMC Nominal codes' };
  let noms = [], dmcNoms = [], nList = 'nominalCodes', nEdit = null, nSure = '';
  const listNow = () => (nList === 'nominalCodes' ? noms : dmcNoms), oneNom = () => (nList === 'nominalCodes' ? 'nominal code' : 'DMC nominal code');
  const cleanNom = (v, n) => cut(cut(v, 400).replace(/\s+/g, ' '), n);
  function editNom(x) { nEdit = x; $('n_name').value = x ? x.name : ''; $('n_code').value = x ? x.code : ''; $('n_t').textContent = (x ? 'Edit ' : 'Add a ') + oneNom(); $('n_go').textContent = x ? 'Save changes' : 'Add ' + oneNom(); $('n_x').classList.toggle('hide', !x); }
  function drawNoms() {
    const run = canRun() && staffOn === true; $('nf').classList.toggle('hide', !run); $('n_h').textContent = NLISTS[nList]; $('n_note').textContent = 'The description says what the code is for.' + (nList === 'nominalCodes' ? ' The code is chosen for each expense on a payment voucher. Seasons Holidays DMC has its own list.' : ' The code is chosen for each expense on a Seasons Holidays DMC payment voucher.');
    $('nlist').innerHTML = staffOn === null ? '<small style="color:var(--mu)">Loading...</small>' : listNow().map((x) => `<div class="ho"><div><strong>${esc(nomTextOf(x))}</strong></div>${run ? `<div class="row"><button type="button" data-e="${esc(x.id)}">Edit</button><button type="button" class="d" data-d="${esc(x.id)}">${nSure === x.id ? 'Sure?' : 'Delete'}</button></div>` : ''}</div>`).join('') || `<small style="color:var(--mu)">No ${oneNom()}s saved yet. ${run ? 'Add one above.' : 'Ask a host or the owner to add them.'}</small>`;
  }
  function closeNom() { editNom(null); nSure = ''; say('nmsg', ''); }
  const openNoms = (l) => { if (!canPay() || !leaveForm()) return; nList = l; closeNom(); show('nw'); drawNoms(); };
  $('bnom').onclick = () => openNoms('nominalCodes'); $('bdnom').onclick = () => openNoms('dmcNominalCodes');
  $('n_back').onclick = () => show('lw'); $('n_x').onclick = closeNom;
  $('nlist').onclick = (e) => {
    const { e: ed, d } = e.target.dataset, x = listNow().find((k) => k.id === (ed || d)), list = nList, tell = (...m) => { if (nList === list) say('nmsg', ...m); }; if (!x) return;
    if (ed) { editNom(x); say('nmsg', ''); scrollTo(0, 0); $('n_code').focus(); return; }
    if (nSure !== d) { nSure = d; drawNoms(); setTimeout(() => { if (nSure === d) { nSure = ''; drawNoms(); } }, 4000); return; }
    nSure = ''; send(() => F.remove(at('lists/' + list + '/' + d))).then(() => { if (nEdit && nEdit.id === d) editNom(null); tell(`${nomTextOf(x)} deleted. Vouchers already made keep it.`); }, (y) => tell(why(y), true));
  };
  const nomTextOf = (x) => x.code + ' - ' + x.name;
  $('nf').onsubmit = async (e) => {
    e.preventDefault();
    const was = nEdit, o = { name: cleanNom($('n_name').value, 200), code: cleanNom($('n_code').value, 30) }, list = nList, tell = (...m) => { if (nList === list) say('nmsg', ...m); }, now = was && listNow().find((x) => x.id === was.id), had = listNow().find((x) => o.code && same(x.code) === same(o.code));
    if (!o.code) { say('nmsg', 'Type the nominal code.', true); return; }
    if (!o.name) { say('nmsg', 'Type the nominal description, such as Transport.', true); return; }
    if (had && (!was || had.id !== was.id)) { say('nmsg', `${o.code} is already in the list, for ${had.name}.`, true); return; }
    if (was && (!now || now.name !== was.name || now.code !== was.code)) { say('nmsg', 'Someone else changed this code while you were editing. Press Cancel, then Edit again.', true); return; }
    /* Emptied at once, so a code typed while this one is saving is never lost. */
    editNom(null); say('nmsg', ''); $('n_code').focus();
    try {
      const up = { [`lists/${list}/` + (was ? was.id : F.push(at('lists/' + list)).key)]: o };
      await send(() => F.update(F.ref(db, home), up)); tell(nomTextOf(o) + (was ? ' saved.' : ' added.'));
    } catch (x) { if (view === 'nw' && nList === list && !nEdit && !$('n_code').value && !$('n_name').value) { editNom(was); $('n_code').value = o.code; $('n_name').value = o.name; } tell(nomTextOf(o) + ' was not saved. ' + why(x), true); }
  };
  function closeSup() { uCat = ''; catForm(false); $('u_cats').textContent = ''; editSup(null); uSure = ''; $('u_q').value = $('u_note').textContent = $('ulist').textContent = ''; say('umsg', ''); }
  function drawSup() {
    formSup(); $('u_q').classList.toggle('hide', supOn !== true); $('u_cats').classList.toggle('hide', supOn !== true);
    if (supOn === false) { if (!$('u_note').firstChild) { $('u_note').innerHTML = `<div class="note">${fixRules('Supplier bank details are not switched on yet.')}</div>`; wireRules(); } $('ulist').textContent = ''; return; }
    $('u_note').textContent = '';
    if (!supOn) { $('ulist').innerHTML = '<small style="color:var(--mu)">Loading...</small>'; return; }
    drawCats();
    const left = suppliers.filter((h) => catOf(h) === NOCAT).length; if (uCat && !(uCat === NOCAT ? left : cats().includes(uCat))) uCat = '';
    const shown = [...suppliers, ...regs()].sort((a, b) => a.name.localeCompare(b.name)), tabs = [['', 'All', shown.length], ...cats().map((c) => [c, c, shown.filter((h) => catOf(h) === c).length]), ...(left ? [[NOCAT, NOCAT, left]] : [])].map(([c, t, n]) => `<button type="button" data-c="${esc(c)}" aria-pressed="${uCat === c}">${esc(t)} (${n})</button>`).join('');
    if ($('u_cats').dataset.was !== tabs || !$('u_cats').firstChild) { const on = $('u_cats').contains(document.activeElement); $('u_cats').innerHTML = $('u_cats').dataset.was = tabs; if (on) $('u_cats').querySelector('[aria-pressed=true]').focus(); }
    const q = $('u_q').value.toLowerCase().trim(), banks = (h) => (h.from ? [h.bank].filter(anyBank) : accountsOf(h)), l = shown.filter((h) => !uCat || catOf(h) === uCat).filter((h) => !q || [h.name, h.short, ...(h.info || []), ...banks(h).map(bankLine)].join(' ').toLowerCase().includes(q));
    $('ulist').innerHTML = l.map((h) => `<div class="ho"><div><strong>${esc(h.name)}${h.short ? ` (${esc(h.short)})` : ''}</strong><br><small>${uCat ? '' : `<span class="${catOf(h) === NOCAT ? 'bad' : 'uc'}">${esc(catOf(h))}</span><br>`}${h.from && h.info.some(Boolean) ? esc(h.info.filter(Boolean).join(' · ')) + '<br>' : ''}${banks(h).map((a, i, l) => `Bank account${l.length > 1 ? ' ' + (i + 1) : ''}: ${esc(bankLine(a))}`).join('<br>') || 'No bank details saved yet.'}</small></div>${h.from ? `<small class="rgf">From ${h.from}</small></div>` : `<div class="row"><button type="button" data-e="${esc(h.id)}">Edit</button>${canRun() ? `<button type="button" class="d" data-d="${esc(h.id)}">${uSure === h.id ? 'Sure?' : 'Delete'}</button>` : ''}</div></div>`}`).join('') || `<small style="color:var(--mu)">${q ? (uCat ? `No matches in ${esc(uCat)}. Press All to search everywhere.` : 'No matches.') : uCat ? `No suppliers in ${esc(uCat)} yet.` : 'No suppliers saved yet.'}</small>`;
  }
  $('bsup').onclick = () => { if (!canPay() || !leaveForm()) return; $('hw').textContent = $('tw').textContent = ''; closeSup(); show('uw'); drawSup(); };
  $('u_q').oninput = drawSup; $('u_back').onclick = () => show('lw'); $('u_x').onclick = () => { editSup(null); say('umsg', ''); };
  $('u_xl').onclick = () => openHx('suppliers');
  $('u_new').onclick = () => { editSup(null, true); say('umsg', ''); $($('u_cat').value ? 'u_name' : 'u_cat').focus(); };
  $('u_cats').onclick = (e) => { const b = e.target.closest('[data-c]'); if (!b) return; uCat = b.dataset.c; if (!uEdit && !$('u_name').value.trim()) $('u_cat').value = cats().includes(uCat) ? uCat : ''; drawSup(); };
  $('ulist').onclick = (e) => {
    const b = e.target.closest('[data-e],[data-d]'); if (!b) return;
    if (b.dataset.e) { editSup(suppliers.find((h) => h.id === b.dataset.e)); say('umsg', ''); scrollTo(0, 0); $('u_name').focus(); return; }
    const id = b.dataset.d, h = suppliers.find((x) => x.id === id);
    if (uSure !== id) { uSure = id; drawSup(); setTimeout(() => { if (uSure === id) { uSure = ''; drawSup(); } }, 4000); return; }
    uSure = ''; send(() => F.remove(at('suppliers/' + id))).then(() => { if (uEdit && uEdit.id === id) editSup(null); say('umsg', h.name + ' deleted. Payment vouchers already made are kept.'); }, (x) => say('umsg', why(x), true));
  };
  $('uf').onsubmit = async (e) => {
    e.preventDefault();
    const typed = readSup(), o = supOf(typed), was = uEdit, now = was && suppliers.find((h) => h.id === was.id);
    if (!o.name) { say('umsg', 'Type the supplier name.', true); return; }
    if (!o.cat) { say('umsg', 'Choose the category.', true); $('u_cat').focus(); return; }
    if (suppliers.some((h) => same(h.name) === same(o.name) && (!was || h.id !== was.id))) { say('umsg', o.name + ' is already in the list. Press Edit beside it to change it.', true); return; }
    /* A short name stands for one supplier only, so a payment never goes to the wrong one. */
    const taken = suppliers.find((h) => (!was || h.id !== was.id) && ((o.short && [h.name, h.short].some((n) => same(n) === same(o.short))) || (h.short && same(h.short) === same(o.name)))); if (taken) { say('umsg', `${o.short && [taken.name, taken.short].some((n) => same(n) === same(o.short)) ? o.short : o.name} is already used for ${taken.name}. Use another one.`, true); return; }
    if (was && (!now || JSON.stringify(supOf(now)) !== JSON.stringify(supOf(was)))) { say('umsg', 'Someone else changed this supplier while you were editing. Press Cancel, then Edit again.', true); return; }
    /* Emptied at once, so a name typed while this one is saving is never lost. */
    editSup(null);
    try { await send(() => F.set(at('suppliers/' + (was ? was.id : F.push(at('suppliers')).key)), o)); if (uCat && uCat !== o.cat) { uCat = o.cat; if (!uEdit && !$('u_name').value.trim()) $('u_cat').value = uCat; } drawSup(); say('umsg', `${o.name}${was ? ' saved in ' : ' added to '}${o.cat}.`); }
    catch (x) { if (view === 'uw' && !$('u_name').value) { editSup(was, !was); $('u_cat').value = typed.cat; $('u_name').value = typed.name; $('u_short').value = typed.short; drawAccounts('u', typed.banks); } say('umsg', why(x), true); }
  };

  /* ---------- the Excel files for the banks: kBank is the open one, kAcc the account that pays ---------- */
  const picks = new Set();
  let kBank = 'hnb', kAcc = '';
  let undoOk = '';
  /* Payments made one by one at the bank. They are kept in the same place as the ones in a bank file, under this name, so a voucher can never be in both. */
  const ONE = 'One2One Payments', is1 = (p) => !!p.sent && p.sent.file === ONE, sentAs = (p) => (is1(p) ? `marked as a One2One Payment` : 'in the bank file ' + p.sent.file);
  function closeFile() { picks.clear(); undoOk = kAcc = ''; ['klist', 'kold', 'k_ask', 'k_tot', 'k_note'].forEach((i) => { $(i).textContent = ''; }); $('k_date').value = ''; $('kf').classList.add('hide'); say('kmsg', ''); }
  /* The bank details on the voucher. A code that is missing there comes from the saved account with the same number. */
  function payBank(p) {
    const { o } = parseBank(p.bank), kept = o.accNo && [named(hotels, p.payTo), named(suppliers, p.payTo), ...cats().map((c) => named(regPay(c), p.payTo))].flatMap((h) => (h ? accountsOf(h) : [])).find((a) => digits(a.accNo) === digits(o.accNo));
    return Object.fromEntries(bankKeys.map((k) => [k, o[k] || (kept && kept[k]) || '']));
  }
  const byNo = (a, b) => String(a.no).localeCompare(String(b.no), undefined, { numeric: true });
  const forFile = (p) => { const b = payBank(p), c = PV.lkr(p); return { p, b, c, bad: BF.problems(p, b, c) }; };
  /* A voucher without our bank code is from before there was a choice, so it was paid from HNB. */
  const bankOf = (p) => (p.ourCode ? BF.which(p.ourCode, p.ourBank) : 'hnb'), inFile = (k) => owns().filter((a) => BF.which(a.code, a.bank) === k);
  const waitAll = (bank) => (payments || []).filter((p) => !p.cancelled && !p.sent && p.method === 'Bank transfer' && bankOf(p) === bank).sort(byNo);
  /* A voucher that does not say which account was paid from our HNB one. */
  const payAcc = (p) => p.ourAcc || hnbAcc();
  const waiting2 = () => waitAll(kBank).filter((p) => kAcc && payAcc(p) === kAcc).map(forFile);
  /* The company's own accounts, first added first. The numbers are kept with the payments, so people who only do reservations never get them.
     Until one is saved on this page, the single account from before (payFile) counts as the only one. */
  const HNB = '7083', oldOwn = () => (payFile && payFile.from ? [{ id: '', bank: settings.ourBank || 'Hatton National Bank (HNB)', accNo: payFile.from, code: settings.ourCode || HNB }] : []);
  /* The nominal code of an account is kept in the settings, because the published rules allow no other field in ourBanks. */
  const nomKey = (id) => 'nominal' + id;
  const owns = () => { const l = Object.entries(ourBanks || {}).map(([id, a]) => ({ ...a, nom: settings[nomKey(id)] || '', id })).sort((a, b) => (a.id < b.id ? -1 : 1)); return l.length ? l : oldOwn(); };
  /* The logo is looked up by account number, so adding one also shows it on vouchers already made. */
  const ownLogo = (p) => (p.ourAcc && (owns().find((a) => a.accNo === p.ourAcc) || {}).logo) || '';
  const hnbAcc = () => (inFile('hnb').find((a) => coOf(a) === 'sw') || inFile('hnb')[0] || {}).accNo || '';
  const isSet = (k = kBank) => (k === 'hnb' ? !!hnbAcc() : inFile(k).length > 0 || waitAll(k).length > 0);
  let ownPick = '', coPick = '', counts = null;
  /* Accounts saved before there were companies belong to Seasons Worldwide. Each company is offered only its own. */
  const coOf = (a) => a.co || 'sw';
  const coName = (k) => (COMPANIES[k] ? COMPANIES[k].name : '');
  const coOpts = (first) => `<option value="">${first}</option>` + Object.keys(COMPANIES).map((k) => `<option value="${k}">${esc(coName(k))}</option>`).join('');
  const coOwns = () => owns().filter((a) => coOf(a) === coPick);
  /* Every bank account counts its vouchers from 0001, so the bank is shown with the number. */
  const bookOf = (p) => (p.book ? p.ourBank || p.bookBank || '' : '');
  const payNoOf = (p) => p.no + (bookOf(p) ? ' · ' + bookOf(p) : '');
  const ours = () => { const l = coOwns(), a = l.find((x) => x.accNo === ownPick); return a ? { ourBank: a.bank, ourAcc: a.accNo, ourCode: a.code } : null; };
  function drawOurs() {
    /* Without the newest rules no voucher number can be made, so say it before anything is typed. */
    if (counts !== false) $('g_rules').textContent = '';
    else if (!$('g_rules').firstChild) { $('g_rules').innerHTML = `<div class="note" style="margin:10px 0">${canRun() ? fixRules('Payment vouchers cannot be saved yet.') : '<b>Payment vouchers cannot be saved yet.</b> Ask the owner to open this page and follow the steps shown here.'}</div>`; wireRules(); }
    const all = owns().length, l = coOwns(), o = ours() || { ourBank: '', ourAcc: '', ourCode: '' }, wait = payFile === null || ourBanks === null;
    if (!$('g_co').options.length) $('g_co').innerHTML = coOpts('Choose...'); $('g_co').value = coPick; $('g_own').disabled = !coPick;
    $('g_clogo').classList.toggle('hide', !coPick); if (coPick) $('g_clogo').src = COMPANIES[coPick].logo; else $('g_clogo').removeAttribute('src');
    $('g_ob').value = o.ourBank; $('g_oa').value = o.ourAcc; $('g_oc').value = o.ourCode;
    $('g_own').innerHTML = `<option value="">${!coPick ? 'Choose the company first' : l.length || !wait ? 'Choose...' : 'Loading...'}</option>` + l.map((a) => `<option value="${esc(a.accNo)}">${esc(a.bank + ' · ' + a.accNo)}</option>`).join(''); $('g_own').value = o.ourAcc;
    /* Nothing else can be filled in until our bank is chosen. What was already typed stays. */
    const logo = ownLogo(o); $('g_ologo').classList.toggle('hide', !logo); if (logo) $('g_ologo').src = logo; else $('g_ologo').removeAttribute('src');
    $('g_rest').disabled = !o.ourAcc || !payKind; if (!saving) $('gsave').disabled = !o.ourAcc || !payKind;
    const none = coPick ? `No bank account is saved for ${esc(coName(coPick))} yet. ` : 'Our bank account is not saved yet. ';
    const pick = all && !coPick ? 'Choose the company first, then our bank account. ' : l.length && !o.ourAcc ? 'Choose our bank account first. Then the rest of the voucher can be filled in. ' : '';
    $('g_onote').innerHTML = canRun() ? `${(coPick ? l.length : all) || wait ? pick : none + 'Add it first. '}<button type="button" class="lk" id="g_oset">${all ? 'Change our bank details' : 'Add our bank details'}</button>` : (coPick ? l.length : all) || wait ? pick : none + 'Ask a host or the owner to add it.';
    if ($('g_oset')) $('g_oset').onclick = () => { const k = coPick; $('bown').onclick(); if (view === 'cw') $('c_co').value = k; };
    drawTotal();
  }
  /* Choosing the bank alone is not yet something to lose, so it does not count as a change. */
  $('g_own').oninput = (e) => { e.stopPropagation(); ownPick = $('g_own').value; drawOurs(); };
  $('g_co').oninput = (e) => { e.stopPropagation(); coPick = $('g_co').value; if (!ours()) ownPick = ''; drawNomSel(); drawOurs(); };
  $('c_co').innerHTML = coOpts('Choose...');
  let cEdit = null, cSure = '', cLogo = '', cRead = 0;
  function setLogo(d) { cRead++; cLogo = d || ''; $('c_file').value = ''; $('c_lbox').classList.toggle('hide', !cLogo); if (cLogo) $('c_logo').src = cLogo; else $('c_logo').removeAttribute('src'); }
  /* Any picture becomes a small PNG, so vouchers stay quick to open and print. */
  async function readLogo(file) {
    const url = URL.createObjectURL(file), img = new Image();
    try {
      await new Promise((yes, no) => { img.onload = yes; img.onerror = no; img.src = url; });
      const w = img.naturalWidth || 300, h = img.naturalHeight || 100, c = document.createElement('canvas');
      for (let k = Math.min(1, 480 / w, 160 / h); ; k *= 0.75) {
        c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k)); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        const d = c.toDataURL('image/png'); if (d.length <= 140000) return d;
      }
    } catch (e) { throw new Error('This picture could not be opened. Use a PNG or JPG picture.'); } finally { URL.revokeObjectURL(url); }
  }
  $('c_file').onchange = async () => { const f = $('c_file').files[0]; if (!f) return; const n = ++cRead; say('cmsg', ''); try { const d = await readLogo(f); if (n === cRead) setLogo(d); } catch (x) { if (n === cRead) { $('c_file').value = ''; say('cmsg', x.message, true); } } };
  $('c_lx').onclick = () => setLogo('');
  function editOwn(a) { cEdit = a; setLogo(a && a.logo); $('c_co').value = a ? coOf(a) : ''; $('c_bank').value = a ? a.bank : ''; $('c_acc').value = a ? a.accNo : ''; $('c_code').value = a ? a.code : ''; $('c_nom').value = (a && a.nom) || ''; $('c_t').textContent = a ? 'Edit bank account' : 'Add a bank account'; $('c_go').textContent = a ? 'Save changes' : 'Add account'; $('c_x').classList.toggle('hide', !a); }
  function closeOwn() { editOwn(null); cSure = ''; $('c_note').textContent = $('clist').textContent = ''; say('cmsg', ''); }
  function drawOwn() {
    const on = !!(ourBanks && payFile), l = owns(); $('cf').classList.toggle('hide', !on || !canRun());
    if (ourBanks === false || payFile === false) { if (!$('c_note').querySelector('#ru_cp')) { $('c_note').innerHTML = `<div class="note" style="margin-bottom:12px">${fixRules('This page is not switched on yet.')}</div>`; wireRules(); } }
    else $('c_note').textContent = '';
    const row = (a) => `<div class="ho"><div>${a.logo ? `<img src="${esc(a.logo)}" alt="" style="display:block;max-width:150px;max-height:44px;margin-bottom:6px;background:#fff;border-radius:6px;padding:4px">` : ''}<strong>${esc(a.bank)}</strong><br><small>Account number: ${esc(a.accNo)} · Bank code: ${esc(a.code)}${a.nom ? ' · Nominal code: ' + esc(a.nom) : ''}</small></div>${on && canRun() ? `<div class="row"><button type="button" data-e="${esc(a.accNo)}">Edit</button><button type="button" class="d" data-d="${esc(a.accNo)}">${cSure === a.accNo ? 'Sure?' : 'Delete'}</button></div>` : ''}</div>`, wait = ourBanks === null || payFile === null;
    $('clist').innerHTML = wait ? '<small style="color:var(--mu)">Loading...</small>' : Object.keys(COMPANIES).map((k) => `<section class="cbox"><h3 class="ch">${esc(coName(k))}</h3>` + (l.filter((a) => coOf(a) === k).map(row).join('') || `<small style="color:var(--mu)">${canRun() ? 'No bank accounts saved yet. Add one above.' : 'No bank accounts saved yet. Ask a host or the owner to add them.'}</small>`) + '</section>').join('');
  }
  /* The account from before moves into the list with the first change. */
  const ownWrite = (more) => { const old = owns()[0], move = old && !old.id ? { ['ourBanks/' + F.push(at('ourBanks')).key]: { bank: old.bank, accNo: old.accNo, code: old.code } } : {}; return F.update(F.ref(db, home), { ...(payFile && payFile.from ? { payFile: null } : {}), ...more(move) }); };
  $('bown').onclick = $('k_own').onclick = () => { if (!canPay() || !leaveForm()) return; ['hw', 'tw', 'vbank', 'u_note', 'k_note'].forEach((i) => { $(i).textContent = ''; }); closeOwn(); show('cw'); drawOwn(); };
  $('c_back').onclick = () => show('lw'); $('c_x').onclick = () => { editOwn(null); say('cmsg', ''); };
  $('clist').onclick = async (e) => {
    const b = e.target.closest('[data-e],[data-d]'); if (!b) return; const a = owns().find((x) => x.accNo === (b.dataset.e || b.dataset.d)); if (!a) return;
    if (b.dataset.e) { editOwn(a); say('cmsg', ''); scrollTo(0, 0); $('c_bank').focus(); return; }
    if (cSure !== a.accNo) { cSure = a.accNo; drawOwn(); setTimeout(() => { if (cSure === a.accNo) { cSure = ''; drawOwn(); } }, 4000); return; }
    cSure = ''; try { await send(() => ownWrite(() => (a.id ? { ['ourBanks/' + a.id]: null, ['settings/' + nomKey(a.id)]: null } : {}))); if (cEdit && cEdit.accNo === a.accNo) editOwn(null); say('cmsg', `${a.bank}, ${a.accNo} deleted. Payment vouchers already made are kept.`); } catch (x) { say('cmsg', why(x), true); }
  };
  $('cf').onsubmit = async (e) => {
    e.preventDefault(); const was = cEdit, nom = cut($('c_nom').value.replace(/\s+/g, ' '), 30), o = { bank: $('c_bank').value.trim().replace(/\s+/g, ' '), accNo: $('c_acc').value.replace(/[\s-]/g, ''), code: $('c_code').value.trim(), ...($('c_co').value ? { co: $('c_co').value } : {}), ...(cLogo ? { logo: cLogo } : {}) };
    if (!o.co) { say('cmsg', 'Choose the company.', true); return; }
    if (!o.bank) { say('cmsg', 'Type the bank name.', true); return; }
    if (!/^\d{4,20}$/.test(o.accNo)) { say('cmsg', 'Type the account number, numbers only.', true); return; }
    if (!/^\d{4}$/.test(o.code)) { say('cmsg', 'Type the bank code, 4 numbers.', true); return; }
    if (owns().some((a) => a.accNo === o.accNo && (!was || a.accNo !== was.accNo))) { say('cmsg', 'This account number is already in the list.', true); return; }
    if (was && !owns().some((a) => a.id === was.id && a.accNo === was.accNo && a.bank === was.bank && a.code === was.code && (a.co || '') === (was.co || '') && (a.nom || '') === (was.nom || '') && (a.logo || '') === (was.logo || ''))) { say('cmsg', 'Someone else changed this account while you were editing. Press Cancel, then Edit again.', true); return; }
    $('c_go').disabled = true;
    try { await send(() => ownWrite((move) => { const id = was && was.id ? was.id : was ? Object.keys(move)[0].slice(9) : F.push(at('ourBanks')).key; return { ...(was ? {} : move), ['ourBanks/' + id]: o, ['settings/' + nomKey(id)]: nom || null }; })); editOwn(null); say('cmsg', `${o.bank}, ${o.accNo} ${was ? 'saved' : 'added'}.`); } catch (x) { if (denied(x) && (o.logo || o.co) && canRun()) { say('cmsg', 'Not saved. Paste the newest rules first.', true); $('c_note').innerHTML = `<div class="note" style="margin-bottom:12px">${fixRules('Companies and logos are not switched on yet.')}</div>`; wireRules(); } else say('cmsg', why(x), true); } finally { $('c_go').disabled = false; }
  };
  const CO_FILE = { sw: 'Worldwide', dmc: 'DMC', lb: 'LiteBlocks' };
  const fileOff = () => payOff === false || paySent === false || payFile === false, fileReady = () => !!(payments && payOff && paySent && payFile && ourBanks !== null);
  const accText = (a) => [coName(coOf(a)), a.bank, a.accNo].join(' · ');
  function drawBanks() {
    const on = !fileOff() && fileReady();
    $('kwl').innerHTML = Object.entries(BF.BANKS).map(([k, b]) => { const n = on ? waitAll(k).length : 0; return `<button type="button" class="kwb" data-bank="${k}"><b>Bank File (${b.name})</b><small>${!on ? 'Excel file' : n ? many(n, 'payment') + ' waiting' : 'No payments waiting'}${on ? inFile(k).map((a) => '<br>' + esc(accText(a))).join('') : ''}</small></button>`; }).join('');
    const rest = on ? inFile('') : [], none = on ? Object.keys(COMPANIES).filter((k) => !owns().some((a) => coOf(a) === k)) : [];
    $('kwn').innerHTML = [rest.length && `<b>No Excel file for these banks yet:</b><br>${rest.map((a) => esc(accText(a))).join('<br>')}`, none.length && `<b>No bank account saved yet:</b><br>${none.map((k) => esc(coName(k))).join('<br>')}`].filter(Boolean).map((t) => `<div style="margin-top:14px">${t}</div>`).join('');
  }
  /* The accounts of this bank, and any other that a waiting voucher was paid from. */
  function drawAccs() {
    const l = waitAll(kBank), m = new Map(inFile(kBank).map((a) => [a.accNo, [coName(coOf(a)), a.bank, a.accNo]]));
    l.forEach((p) => { const no = payAcc(p); if (no && !m.has(no)) m.set(no, [coName(p.co), p.ourBank, no]); });
    if (!m.has(kAcc)) kAcc = m.size === 1 ? [...m.keys()][0] : '';
    $('k_acc').innerHTML = (m.size === 1 ? '' : '<option value="">Choose...</option>') + [...m].map(([no, t]) => { const n = l.filter((p) => payAcc(p) === no).length; return `<option value="${esc(no)}">${esc(t.filter(Boolean).join(' · '))}${n ? ` (${n} waiting)` : ''}</option>`; }).join(''); $('k_acc').value = kAcc;
  }
  function drawFile() {
    const B = BF.BANKS[kBank], off = fileOff(), ready = fileReady();
    $('k_h').textContent = `Bank File (${B.name})`; $('k_bn').textContent = B.name;
    $('k_main').classList.toggle('hide', !ready);
    if (off) { if (!$('k_note').querySelector('#ru_cp')) { $('k_note').innerHTML = `<div class="note">${fixRules('The bank file is not switched on yet.')}</div>`; wireRules(); } return; }
    if (!ready) { $('k_note').innerHTML = '<small style="color:var(--mu)">Loading...</small>'; return; }
    $('k_note').innerHTML = isSet() ? '' : `<div class="note" style="margin-bottom:12px"><b>${canRun() ? `First add our ${B.name} account (bank code ${B.code}). Press Our bank details below.` : `Ask a host or the owner to add our ${B.name} account under Our bank details first.`}</b></div>`;
    drawAccs();
    const l = waiting2(), good = new Set(l.filter((x) => !x.bad.length).map((x) => x.p.id)); [...picks].forEach((id) => { if (!l.some((x) => x.p.id === id)) { picks.delete(id); $('k_ask').textContent = ''; } });
    $('k_all').classList.toggle('hide', !good.size); $('k_all').textContent = good.size && [...good].every((id) => picks.has(id)) ? 'Untick all' : 'Tick all that are ready';
    $('klist').innerHTML = [...l].sort((a, b) => !!a.bad.length - !!b.bad.length).map(({ p, b, c, bad }) => `<div class="pk"><input type="checkbox" id="k_${esc(p.id)}" data-id="${esc(p.id)}"${picks.has(p.id) ? ' checked' : ''}><label for="k_${esc(p.id)}"><b>${esc(p.payTo)}</b> · ${c === null ? esc(p.cur + ' ' + PV.money(PV.total(p))) : 'LKR ' + PV.money(c)}<br><small>${[bad.length ? '' : BF.kind({ ourCode: B.code }, b), p.no, coName(p.co), p.tourNo, b.accNo && 'Account ' + b.accNo, b.bank].filter(Boolean).map(esc).join(' · ')}</small>${bad.length ? `<br><small class="bad">Not ready for the Excel file. Missing or wrong: ${bad.join(', ')}. ${b.accNo && bad.every((t) => /code|account name/.test(t)) ? 'Add it to this account on the Hotels or Suppliers page.' : 'Cancel this voucher and make a new one.'}</small>` : ''}</label></div>`).join('') || `<small style="color:var(--mu)">${!kAcc && isSet() ? 'Choose the account first.' : 'No payment vouchers are waiting for a bank file.'}</small>`;
    const on = l.filter((x) => picks.has(x.p.id)); $('k_tot').textContent = on.length ? `${many(on.length, 'payment')} · LKR ${PV.money(on.reduce((t, x) => t + (x.c || 0), 0))}` : '';
    $('k_go').disabled = !on.length || !isSet(); $('k_one').disabled = !on.length;
    drawDone();
  }
  /* ---------- what is already done, for every bank: the files and the One2One payments, each in its own box, both through the same filter ---------- */
  const KF = ['kf_from', 'kf_to', 'kf_co', 'kf_bank', 'kf_acc'];
  function clearDone(bank = '') { KF.forEach((i) => { $(i).value = ''; }); if (!$('kf_co').options.length) $('kf_co').innerHTML = coOpts('All companies'); $('kf_bank').innerHTML = '<option value="">All banks</option>' + Object.entries(BF.BANKS).map(([k, b]) => `<option value="${k}">${b.name}</option>`).join(''); $('kf_co').value = ''; $('kf_bank').value = bank; }
  /* Our accounts to filter by: the saved ones and those on the vouchers in list, of this company and bank. key and keyOf name the bank of an account and of a voucher. */
  function accsOf(list, co, bank, key, keyOf) {
    const fits = (c, b) => b && (!co || c === co) && (!bank || b === bank), m = new Map();
    owns().forEach((a) => { if (fits(coOf(a), key(a.code, a.bank))) m.set(a.accNo, accText(a)); });
    list.forEach((p) => { const no = payAcc(p); if (no && !m.has(no) && fits(coOf(p), keyOf(p))) m.set(no, [coName(coOf(p)), p.ourBank, no].filter(Boolean).join(' · ')); });
    return [...m];
  }
  /* Fills a list to choose from and keeps the choice while it is still there. Untouched when nothing changed, so an open list does not close. */
  function pickOf(id, first, l) {
    const el = $(id), was = el.value, now = l.some(([k]) => k === was) ? was : '', h = `<option value="">${first}</option>` + l.map(([k, t]) => `<option value="${esc(k)}">${esc(t)}</option>`).join('');
    if (el.dataset.h !== h || !el.options.length) { el.innerHTML = h; el.dataset.h = h; } el.value = now; return now;
  }
  /* Several currencies are never added together. */
  function sums(l) { const t = new Map(); l.forEach((p) => { const c = PV.lkr(p), k = c === null ? p.cur : 'LKR'; t.set(k, (t.get(k) || 0) + (c === null ? PV.total(p) : c)); }); return [...t].map(([k, v]) => k + ' ' + PV.money(v)).join(' + '); }
  function drawDone() {
    const done = payments.filter((p) => p.sent), co = $('kf_co').value, bank = $('kf_bank').value, from = $('kf_from').value, to = $('kf_to').value;
    $('kf').classList.toggle('hide', !done.length); if (!done.length) { $('kold').textContent = ''; return; }
    /* Only the accounts of the chosen company and bank can be chosen. */
    const which = (code, name) => BF.which(code, name), acc = pickOf('kf_acc', 'All accounts', accsOf(done, co, bank, which, bankOf));
    const fits = (c, b) => (!co || c === co) && (!bank || b === bank);
    const hit = (p) => fits(coOf(p), bankOf(p)) && (!acc || payAcc(p) === acc) && (!from || p.sent.date >= from) && (!to || p.sent.date <= to);
    const m = new Map(); done.filter((p) => !is1(p)).forEach((p) => { if (!m.has(p.sent.batch)) m.set(p.sent.batch, []); m.get(p.sent.batch).push(p); });
    const files = [...m].filter(([, x]) => x.some(hit)).sort((a, b) => (b[1][0].sent.at || 0) - (a[1][0].sent.at || 0)), inFiles = files.flatMap(([, x]) => x).filter((p) => !p.cancelled);
    const ones = done.filter((p) => is1(p) && hit(p)).sort((a, b) => (b.sent.at || 0) - (a.sent.at || 0) || byNo(b, a)), paid = ones.filter((p) => !p.cancelled);
    const box = (id, title, head, rows, none) => `<section class="cbox" id="${id}"><h3 class="ch">${title}</h3>${rows ? `<p class="rcap"><b>${head}</b></p>${rows}` : `<small style="color:var(--mu)">${from && to && from > to ? 'The From date is after the To date.' : none}</small>`}</section>`;
    $('kold').innerHTML = box('kd_f', 'Batch files already made', [many(files.length, 'file'), many(inFiles.length, 'payment'), sums(inFiles)].filter(Boolean).map(esc).join(' · '), files.map(([id, x]) => { const s = x[0].sent, live = x.filter((p) => !p.cancelled); return `<div class="ho"><div><strong>${esc(s.file)}</strong><br><small>${many(live.length, 'payment')} · LKR ${PV.money(live.reduce((t, p) => t + (PV.lkr(p) || 0), 0))} ${[...new Set(x.filter((p) => p.ourAcc).map((p) => [coName(p.co), p.ourAcc].filter(Boolean).join(', ')))].map((t) => `· from ${esc(t)} `).join('')}· payment date ${esc(fd(s.date))} · made by ${esc(nameOf(s.by))}, ${esc(when(s.at))}${live.length < x.length ? ` · ${x.length - live.length} cancelled since` : ''}</small></div><div class="row">${live.length ? `<button type="button" data-g="${esc(id)}">Download again</button>` : ''}${canRun() ? `<button type="button" class="d" data-u="${esc(id)}">${undoOk === id ? 'Sure? Not paid by the bank?' : 'Undo'}</button>` : ''}</div></div>`; }).join(''), 'No batch files match.')
      + box('kd_o', ONE, [many(paid.length, 'payment'), sums(paid)].filter(Boolean).map(esc).join(' · '), ones.map((p) => `<div class="ho"><div><strong>${esc(p.payTo)}</strong> · ${PV.lkr(p) === null ? esc(p.cur + ' ' + PV.money(PV.total(p))) : 'LKR ' + PV.money(PV.lkr(p))}${p.cancelled ? ' (cancelled)' : ''}<br><small>${[p.no, p.tourNo, 'payment date ' + fd(p.sent.date), coName(p.co), p.ourBank, p.ourAcc].filter(Boolean).map(esc).join(' · ')}<br>Marked by ${esc(nameOf(p.sent.by))}, ${esc(when(p.sent.at))}</small></div>${canRun() ? `<div class="row"><button type="button" class="d" data-u="${esc(p.sent.batch)}">${undoOk === p.sent.batch ? 'Sure? Not paid?' : 'Undo'}</button></div>` : ''}</div>`).join(''), 'No One2One Payments match.');
  }
  KF.forEach((i) => { $(i).oninput = () => drawDone(); });
  $('kf_x').onclick = () => { clearDone(); drawDone(); };
  const saveXls = async (bank, l, date, file) => dl(file, await BF.file(bank, l, hnbAcc(), date), 'application/vnd.ms-excel');
  $('bfile').onclick = () => { if (!canPay() || !leaveForm()) return; $('hw').textContent = $('tw').textContent = $('vbank').textContent = ''; show('kw'); drawBanks(); scrollTo(0, 0); };
  $('kwl').onclick = (e) => { const b = e.target.closest('[data-bank]'); if (!b || !canPay()) return; closeFile(); kBank = b.dataset.bank; clearDone(kBank); $('k_date').value = today(); show('bw'); drawFile(); scrollTo(0, 0); };
  $('kw_back').onclick = () => show('lw'); $('k_back').onclick = () => { show('kw'); drawBanks(); };
  $('k_acc').onchange = () => { kAcc = $('k_acc').value; picks.clear(); $('k_ask').textContent = ''; say('kmsg', ''); drawFile(); };
  $('k_date').oninput = () => { $('k_ask').textContent = ''; };
  $('klist').onchange = (e) => { const id = e.target.dataset.id; if (!id) return; if (e.target.checked) picks.add(id); else picks.delete(id); $('k_ask').textContent = ''; say('kmsg', ''); drawFile(); $('k_' + id).focus(); };
  $('k_all').onclick = () => { const l = waiting2().filter((x) => !x.bad.length), all = l.every((x) => picks.has(x.p.id)); picks.clear(); if (!all) l.forEach((x) => picks.add(x.p.id)); $('k_ask').textContent = ''; drawFile(); };
  $('k_one').onclick = () => {
    const pick = () => waiting2().filter((x) => picks.has(x.p.id)), l = pick(), date = $('k_date').value;
    if (!isDate(date)) { say('kmsg', 'Choose the payment date.', true); return; }
    if (!l.length) return; say('kmsg', '');
    $('k_ask').innerHTML = `<div class="note"><b>Are you sure you want to mark ${l.length === 1 ? 'this voucher as a' : `these ${l.length} vouchers as`} One2One Payment${l.length === 1 ? '' : 's'}, for ${esc(fd(date))}?</b><div>${l.map((x) => `${esc(x.p.no)} · ${esc(x.p.payTo)} · ${x.c === null ? esc(x.p.cur + ' ' + PV.money(PV.total(x.p))) : 'LKR ' + PV.money(x.c)}`).join('<br>')}</div><div style="margin-top:8px">They will not go into an Excel file. Pay them at the bank yourself.</div><div class="row"><button type="button" class="p" id="k_yes1">Yes, mark ${l.length === 1 ? 'it' : 'them'}</button><button type="button" id="k_no">Go back</button></div></div>`;
    $('k_no').onclick = () => { $('k_ask').textContent = ''; }; $('k_ask').scrollIntoView({ block: 'nearest' });
    $('k_yes1').onclick = async () => {
      const now = pick(); if (!now.length) return; $('k_yes1').disabled = true;
      try {
        await send(() => F.update(at('paySent'), Object.fromEntries(now.map((x) => [x.p.id, { by: me, at: F.serverTimestamp(), file: ONE, batch: F.push(at('paySent')).key, date }]))));
        picks.clear(); $('k_ask').textContent = ''; say('kmsg', `${many(now.length, 'voucher')} marked as One2One Payment${now.length === 1 ? '' : 's'}.`); if (view === 'bw') drawFile();
      } catch (x) { $('k_ask').textContent = ''; say('kmsg', why(x), true); }
    };
  };
  $('k_go').onclick = () => {
    const not = waiting2().filter((x) => picks.has(x.p.id) && x.bad.length); if (not.length) { $('k_ask').textContent = ''; say('kmsg', `Not ready for the Excel file: ${not.map((x) => x.p.no).join(', ')}. Untick ${not.length === 1 ? 'it' : 'them'}, or put right what is missing.`, true); return; }
    say('kmsg', ''); const l = waiting2().filter((x) => picks.has(x.p.id) && !x.bad.length), date = $('k_date').value, bank = kBank;
    if (!isDate(date)) { say('kmsg', 'Choose the payment date.', true); return; }
    if (!l.length) return;
    $('k_ask').innerHTML = `<div class="note"><b>Make the file with ${many(l.length, 'payment')}, LKR ${PV.money(l.reduce((t, x) => t + x.c, 0))}, for ${esc(fd(date))}?</b><div>These vouchers are then marked, so they cannot go into another file by mistake.</div><div class="row"><button type="button" class="p" id="k_yes">Yes, make the file</button><button type="button" id="k_no">Go back</button></div></div>`;
    $('k_no').onclick = () => { $('k_ask').textContent = ''; };
    $('k_yes').onclick = async () => {
      $('k_yes').disabled = true; say('kmsg', 'Making the file...');
      const [y, m, d] = date.split('-'), base = `${BF.BANKS[bank].file}${CO_FILE[l[0].p.co || 'sw'] ? '-' + CO_FILE[l[0].p.co || 'sw'] : ''}-${kAcc.slice(-4)}-${d}.${m}.${y}`, n = new Set(payments.filter((p) => p.sent && p.sent.file.startsWith(base)).map((p) => p.sent.batch)).size, file = base + (n ? '-' + (n + 1) : '') + '.xls', batch = F.push(at('paySent')).key;
      try {
        /* Built first, so nothing is marked when Excel fails; marked before the download, so two people cannot both get the same payment. */
        await BF.file(bank, l, hnbAcc(), date);
        await send(() => F.update(at('paySent'), Object.fromEntries(l.map((x) => [x.p.id, { by: me, at: F.serverTimestamp(), file, batch, date }]))));
        await saveXls(bank, l, date, file); picks.clear(); $('k_ask').textContent = ''; say('kmsg', `${file} is downloaded. Check it in Excel, then upload it to the bank.`); if (view === 'bw') drawFile();
      } catch (x) { $('k_ask').textContent = ''; say('kmsg', why(x), true); }
    };
  };
  $('kold').onclick = async (e) => {
    const b = e.target.closest('[data-g],[data-u]'); if (!b) return; const id = b.dataset.g || b.dataset.u, l = payments.filter((p) => p.sent && p.sent.batch === id).sort(byNo);
    try {
      if (b.dataset.g) {
        const live = l.filter((p) => !p.cancelled).map(forFile); if (live.some((x) => x.bad.length) || !isSet(bankOf(l[0]))) { say('kmsg', 'The bank details or our own have changed, so this file cannot be made again.', true); return; }
        await saveXls(bankOf(l[0]), live, l[0].sent.date, l[0].sent.file); say('kmsg', l[0].sent.file + ' is downloaded again. Do not upload it twice.'); return;
      }
      if (undoOk !== id) { undoOk = id; drawFile(); setTimeout(() => { if (undoOk === id) { undoOk = ''; drawFile(); } }, 5000); return; }
      undoOk = ''; const one = l.every(is1); await send(() => F.update(at('paySent'), Object.fromEntries(l.map((p) => [p.id, null])))); say('kmsg', one ? 'Undone. The voucher is waiting in the list again.' : 'Undone. These payments can go into a new file.');
    } catch (x) { say('kmsg', why(x), true); }
  };

  /* ---------- the vouchers of one account as an Excel report: xAcc the account ---------- */
  let xAcc = '';
  const bankName = (code, bank) => { const k = BF.which(code, bank); return k ? BF.BANKS[k].name : String(bank || '').trim(); };
  const xBank = (p) => (p.ourCode || p.ourBank ? bankName(p.ourCode, p.ourBank) : 'HNB');
  /* late: vouchers in a foreign currency without an exchange rate, so their amount in rupees is not known. */
  function expoList() {
    const a = $('x_from').value || '0000-00-00', z = $('x_to').value || '9999-99-99', [f, t] = a > z ? [z, a] : [a, z], own = owns().find((x) => x.accNo === xAcc);
    const l = (payments || []).filter((p) => !p.cancelled && xAcc && payAcc(p) === xAcc && String(p.date || '') >= f && String(p.date || '') <= t).sort((x, y) => String(x.date).localeCompare(String(y.date)) || byNo(x, y));
    const good = l.filter((p) => PV.lkr(p) !== null), code = (own && own.nom) || '';
    return { good, late: l.filter((p) => PV.lkr(p) === null), code, own, rows: good.flatMap((p) => BF.expoOf({ p, b: payBank(p), c: PV.lkr(p), bank: xBank(p), code })) };
  }
  function drawExpo() {
    /* Without the cancelled ones being known, a cancelled voucher could get into the file. */
    if (!payments || payOff === null || payFile === null || ourBanks === null) { $('xres').innerHTML = '<p class="rcap">Loading...</p>'; $('x_dl').disabled = true; return; }
    const m = new Map(owns().map((a) => [a.accNo, [coName(coOf(a)), a.bank, a.accNo]]));
    (payments || []).forEach((p) => { const no = payAcc(p); if (!p.cancelled && no && !m.has(no)) m.set(no, [coName(p.co), p.ourBank, no]); });
    if (!m.has(xAcc)) xAcc = m.size === 1 ? [...m.keys()][0] : '';
    const co = (t) => Object.values(COMPANIES).findIndex((c) => c.name === t[0]);
    $('x_acc').innerHTML = (m.size === 1 ? '' : '<option value="">Choose...</option>') + [...m].sort((x, y) => String(x[1][1]).localeCompare(String(y[1][1])) || co(x[1]) - co(y[1])).map(([no, t]) => `<option value="${esc(no)}">${esc([t[1], t[0], t[2]].filter(Boolean).join(' · '))}</option>`).join(''); $('x_acc').value = xAcc;
    const { good, late, code, own, rows } = expoList(), fees = good.reduce((t, p) => t + PV.charge(p), 0), none = new Set(rows.filter((r) => r[11] === 0).map((r) => r[1])).size;
    $('x_dl').disabled = !good.length;
    $('xres').innerHTML = !xAcc ? `<p class="rcap">${m.size ? 'Choose the bank account first.' : 'No bank account saved yet. Add one under Our bank details.'}</p>` : `<div class="sum"><div><b>${good.length}</b>${good.length === 1 ? 'Voucher' : 'Vouchers'}</div><div style="grid-column:span 2"><b>LKR ${PV.money(good.reduce((t, p) => t + PV.lkr(p), 0))}</b>Total amount</div><div><b>${PV.money(fees)}</b>Bank charges</div></div>
${late.length ? `<p class="rcap"><b>Left out, because there is no exchange rate: ${esc(late.map((p) => p.no).join(', '))}.</b></p>` : ''}
${good.length && !code ? `<p class="rcap"><b>“Account Code” will be empty. ${own ? 'Add the nominal code of this account under Our bank details.' : 'This account is no longer under Our bank details.'}</b></p>` : ''}
${none ? `<p class="rcap">${many(none, 'voucher')} without a nominal code ${none === 1 ? 'shows' : 'show'} 0 in “Nominal Code”.</p>` : ''}
${rows.length ? `<div class="hr"><div class="rt pt"><table><thead><tr><th>Date</th><th>Voucher no</th><th>Payee</th><th>Tour no</th><th>Description</th><th>Nominal code</th><th class="num">Amount</th></tr></thead><tbody>${rows.map((r, i) => `<tr><td data-l="Date: ">${esc(fd(good.find((p) => p.no === r[1]).date))}</td><td data-l="Voucher: ">${esc(r[1])}</td><td class="tt">${esc(r[3])}</td><td data-l="Tour no: ">${esc(r[4])}</td><td data-l="For: ">${esc(r[5])}</td><td data-l="Nominal code: ">${esc(r[11])}</td><td class="num" data-l="LKR ">${PV.money(PV.cents(r[6]))}</td></tr>`).join('')}</tbody></table></div></div>` : '<p class="rcap">No payment vouchers for this account on these dates.</p>'}`;
  }
  $('bvx').onclick = () => { if (!canPay() || !leaveForm()) return; $('hw').textContent = $('tw').textContent = $('vbank').textContent = ''; xAcc = $('x_from').value = $('x_to').value = ''; say('xmsg', ''); show('xw'); drawExpo(); scrollTo(0, 0); };
  $('x_back').onclick = () => show('lw');
  $('x_acc').onchange = () => { xAcc = $('x_acc').value; say('xmsg', ''); drawExpo(); };
  $('x_from').onchange = $('x_to').onchange = () => { say('xmsg', ''); drawExpo(); };
  $('x_dl').onclick = async () => {
    const { good, rows, own } = expoList(); if (!good.length) return;
    const p = good[0], bank = own ? bankName(own.code, own.bank) : xBank(p), dot = (d) => d.split('-').reverse().join('.'), a = [$('x_from').value, $('x_to').value].filter(Boolean).sort();
    const file = ['Payments', bank.replace(/[^\w]+/g, '-').replace(/^-|-$/g, ''), CO_FILE[own ? coOf(own) : p.co || 'sw'], xAcc.slice(-4), a.length === 2 ? (a[0] === a[1] ? dot(a[0]) : dot(a[0]) + '-to-' + dot(a[1])) : a.length ? ($('x_from').value ? 'from-' : 'to-') + dot(a[0]) : 'all'].filter(Boolean).join('-') + '.xls';
    say('xmsg', 'Making the file...');
    try { dl(file, await BF.expo(bank, rows), 'application/vnd.ms-excel'); say('xmsg', `${file} is downloaded.`); } catch (x) { say('xmsg', why(x), true); }
  };

  /* ---------- staff: saved file handlers and reservation people ---------- */
  /* A booking stores the finished text, such as "Name - 070 000 0000", because that is what the voucher prints. */
  const KINDS = {
    fileHandlers: { title: 'File handlers', one: 'file handler', field: 'fileHandler', set: 'fh', sep: ' - ', inputs: ['f_fh', 's_fh'] },
    reservation: { title: 'Reservation', one: 'reservation person', field: 'reservation', set: 'res', sep: ' : ', inputs: ['f_rs', 's_res'] },
  };
  let sEdit = {};
  const textOf = (k, p) => p.name + (p.phone ? KINDS[k].sep + p.phone : '');
  const parts = (t) => { const v = String(t || '').trim().replace(/\s+/g, ' '), m = /^(.*?[^\s:–-])\s*[:–-]?\s*(\+?\d[\d\s-]{5,})$/.exec(v); return m ? { name: m[1], phone: m[2].trim() } : { name: v, phone: '' }; };
  const canon = (t) => { const p = parts(t); return same(p.name) + '|' + p.phone.replace(/\D/g, ''); };
  const inList = (k, t) => (staff[k] || []).find((p) => canon(textOf(k, p)) === canon(t));
  /* The default from Settings, with the phone number the list has now. */
  const current = (k, t) => { const p = t && (inList(k, t) || (staff[k] || []).find((x) => same(x.name) === same(parts(t).name))); return p ? textOf(k, p) : t; };
  const unlisted = (k) => { const m = new Map(); [settings[KINDS[k].set], ...bookings.map((b) => b[KINDS[k].field])].forEach((t) => { if (same(t) && !inList(k, t) && !m.has(canon(t))) m.set(canon(t), parts(t)); }); return [...m.values()]; };
  /* The text box holds the value. Once the lists are switched on it is hidden, and the dropdown beside it fills it. */
  function drawPicks() {
    Object.keys(KINDS).forEach((k) => KINDS[k].inputs.forEach((i) => {
      const box = $(i), sel = $(i + '_l'), v = box.value.trim(), hit = v && inList(k, v), label = document.querySelector(`label[for="${i}"],label[for="${i}_l"]`), l = (staff[k] || []).map((p) => textOf(k, p));
      box.classList.toggle('hide', staffOn === true); sel.classList.toggle('hide', staffOn !== true); label.htmlFor = staffOn === true ? i + '_l' : i;
      if (v && !hit) l.unshift(v);
      sel.innerHTML = `<option value="">${l.length ? 'Choose...' : 'Nobody saved yet - add them under File handlers at the top'}</option>` + l.map((t) => `<option value="${esc(t)}">${esc(t)}</option>`).join('');
      sel.value = hit ? textOf(k, hit) : v;
      sel.onchange = () => { box.value = sel.value; };
    }));
  }
  async function addStaff(k, list) {
    const up = {}, seen = new Set((staff[k] || []).map((p) => canon(textOf(k, p))));
    list.forEach((p) => { const o = { name: cut(p.name, 200), phone: cut(p.phone, 100) }, c = canon(textOf(k, o)); if (!o.name || seen.has(c)) return; seen.add(c); up['lists/' + k + '/' + F.push(at('lists/' + k)).key] = o; });
    if (Object.keys(up).length) await send(() => F.update(F.ref(db, home), up));
    return Object.keys(up).length;
  }
  $('bsta').onclick = () => { if (leaveForm()) { sEdit = {}; $('hw').textContent = $('tw').textContent = ''; show('tw'); drawStaff(); } };
  function drawStaff() {
    const ks = Object.keys(KINDS), id = (k, f) => 'st_' + k + '_' + f, keep = {}, was = document.activeElement, focus = was && was.id, caret = was && was.selectionStart;
    ks.forEach((k) => { if ($(id(k, 'name'))) keep[k] = [$(id(k, 'name')).value, $(id(k, 'phone')).value, $(id(k, 'msg')).textContent, $(id(k, 'msg')).className]; if (sEdit[k] && !(staff[k] || []).some((p) => p.id === sEdit[k].id)) sEdit[k] = null; });
    const count = (k, t) => bookings.filter((b) => same(b[KINDS[k].field]) && canon(b[KINDS[k].field]) === canon(t)).length;
    $('tw').innerHTML = (staffOn === true ? ks.map((k) => {
      const K = KINDS[k], ed = sEdit[k], n = ed ? count(k, textOf(k, ed)) : 0, more = unlisted(k);
      return `<section id="${id(k, 'box')}"${k === ks[0] ? '' : ' style="margin-top:28px"'}><h2>${K.title}</h2><form><div class="g2"><div><label for="${id(k, 'name')}">${ed ? 'Edit name' : 'Name'}</label><input id="${id(k, 'name')}" maxlength="200" required></div><div><label for="${id(k, 'phone')}">Phone</label><input id="${id(k, 'phone')}" maxlength="100"></div></div>
${n ? `<div class="m">Changes are also made on ${many(n, 'booking')} with this ${K.one}.</div>` : ''}<div class="row"><button class="p">${ed ? 'Save changes' : 'Add ' + K.one}</button>${ed ? '<button type="button" data-no>Cancel</button>' : ''}</div></form><div class="m" id="${id(k, 'msg')}" role="alert"></div>
${more.length ? `<div class="note">Already used, but not in this list: ${more.slice(0, 5).map((p) => esc(textOf(k, p))).join(', ')}${more.length > 5 ? '...' : ''}<div class="row"><button type="button" data-all>Add ${more.length === 1 ? 'this one' : 'them all'}</button></div></div>` : ''}
<div style="margin-top:14px">${(staff[k] || []).map((p) => `<div class="ho"><div><strong>${esc(p.name)}</strong><br><small>${[p.phone, many(count(k, textOf(k, p)), 'booking')].filter(Boolean).map(esc).join(' · ')}</small></div><div class="row"><button data-e="${esc(p.id)}">Edit</button>${canRun() ? `<button class="d" data-d="${esc(p.id)}">Delete</button>` : ''}</div></div>`).join('') || '<small style="color:var(--mu)">Nobody saved yet.</small>'}</div></section>`;
    }).join('') : staffOn === false ? `<h2>File handlers</h2><div class="note">${fixRules('The file handler lists are not switched on yet.')}</div>` : '<small style="color:var(--mu)">Loading...</small>') + '<div class="row"><button id="tclose">Back</button></div>';
    wireRules();
    $('tclose').onclick = () => { sEdit = {}; show('lw'); };
    if (staffOn !== true) return;
    ks.forEach((k) => {
      const K = KINDS[k], box = $(id(k, 'box')), q = (s, f) => box.querySelectorAll(s).forEach(f), tell = (t, bad) => { if ($(id(k, 'msg'))) say(id(k, 'msg'), t, bad); };
      const put = (n, p) => { $(id(k, 'name')).value = n || ''; $(id(k, 'phone')).value = p || ''; };
      const load = (p) => { sEdit[k] = p; drawStaff(); put(p && p.name, p && p.phone); tell(''); if (p) { $(id(k, 'box')).scrollIntoView({ block: 'nearest' }); $(id(k, 'name')).focus(); } };
      if (keep[k]) { put(keep[k][0], keep[k][1]); $(id(k, 'msg')).textContent = keep[k][2]; $(id(k, 'msg')).className = keep[k][3]; }
      q('[data-no]', (b) => { b.onclick = () => load(null); });
      q('[data-all]', (b) => { b.onclick = () => addStaff(k, unlisted(k)).then((n) => tell(n + ' added.'), (e) => tell(why(e), true)); });
      q('[data-e]', (b) => { b.onclick = () => load(staff[k].find((p) => p.id === b.dataset.e)); });
      q('[data-d]', (b) => { b.onclick = () => {
        const p = staff[k].find((x) => x.id === b.dataset.d);
        if (b.textContent === 'Delete') { b.textContent = 'Sure?'; setTimeout(() => { b.textContent = 'Delete'; }, 4000); return; }
        send(() => F.remove(at('lists/' + k + '/' + p.id))).then(() => tell(p.name + ' deleted from the list. Bookings are kept.'), (e) => tell(why(e), true));
      }; });
      q('form', (f) => { f.onsubmit = async (e) => {
        e.preventDefault();
        const ed = sEdit[k], o = { name: cut($(id(k, 'name')).value.replace(/\s+/g, ' '), 200), phone: cut($(id(k, 'phone')).value.replace(/\s+/g, ' '), 100) }, t = textOf(k, o), dup = inList(k, t);
        if (!o.name) { tell('Type the name.', true); return; }
        if (dup && (!ed || dup.id !== ed.id)) { tell(t + ' is already in the list.', true); return; }
        const now = ed && staff[k].find((p) => p.id === ed.id);
        if (ed && textOf(k, now) !== textOf(k, ed)) { tell('Someone else changed this while you were editing. Press Cancel, then Edit again.', true); return; }
        /* Empty the form at once, so a name typed while this one is saving is never taken for the same person. */
        load(null);
        try {
          if (ed) {
            /* The list, the bookings and the default in Settings change together, or not at all. */
            const old = textOf(k, ed), up = { ['lists/' + k + '/' + ed.id]: o };
            if (old !== t) {
              bookings.filter((b) => same(b[K.field]) && canon(b[K.field]) === canon(old)).forEach((b) => { const p = 'bookings/' + b.id + '/'; up[p + K.field] = t; up[p + 'rev'] = b.rev + 1; up[p + 'updated'] = F.serverTimestamp(); up[p + 'updatedBy'] = me; });
              if (canRun() && same(settings[K.set]) && canon(settings[K.set]) === canon(old)) up['settings/' + K.set] = t;
            }
            await send(() => F.update(F.ref(db, home), up));
          } else await addStaff(k, [o]);
          tell(o.name + (ed ? ' saved.' : ' added.'));
        } catch (x) {
          if (view === 'tw' && $(id(k, 'name')) && !$(id(k, 'name')).value) { if (ed) load(ed); put(o.name, o.phone); }
          tell(why(x), true);
        }
      }; });
    });
    if (focus && $(focus)) { $(focus).focus(); if (typeof caret === 'number') $(focus).setSelectionRange(caret, caret); }
  }

  /* ---------- report ---------- */
  const addDays = (s, n) => { const [y, m, d] = s.split('-').map(Number), x = new Date(Date.UTC(y, m - 1, d + n)); return x.toISOString().slice(0, 10); };
  const checkout = (b) => addDays(b.checkin, Math.min(Math.max(Math.round(Number(b.nights)) || 0, 0), 3650));
  const isDate = (s) => /^\d{4}-\d\d-\d\d$/.test(s || '');
  const same = (s) => String(s || '').trim().replace(/\s+/g, ' ').toLowerCase();
  const PRESET = {
    today: () => [today(), today()], tomorrow: () => [addDays(today(), 1), addDays(today(), 1)], next7: () => [today(), addDays(today(), 6)],
    week: () => { const t = today(), n = (new Date(t + 'T00:00:00Z').getUTCDay() + 6) % 7; return [addDays(t, -n), addDays(t, 6 - n)]; },
    month: () => monthOf(0), nextmonth: () => monthOf(1),
  };
  function monthOf(n) { const [y, m] = today().split('-').map(Number), f = (a, d) => new Date(Date.UTC(y, a, d)).toISOString().slice(0, 10); return [f(m - 1 + n, 1), f(m + n, 0)]; }
  /* Both boxes filled: that period, whichever way round. Only one filled: that single day. */
  function range() { const a = $('r_from').value, z = $('r_to').value; return [a || z, z || a].sort(); }
  function period() { const [a, z] = range(); return !a ? 'all dates' : a === z ? fd(a) : fd(a) + ' to ' + fd(z); }
  function blank() { ['r_hotel', 'r_from', 'r_to', 'r_q'].forEach((i) => { $(i).value = ''; }); $('r_by').value = 'stay'; $('r_can').checked = false; }
  function reportRows() {
    const r = range(), a = r[0] || '0000-00-00', z = r[1] || '9999-99-99', by = $('r_by').value, hotel = same($('r_hotel').value), q = same($('r_q').value), can = $('r_can').checked;
    return bookings.filter((b) => {
      if (!isDate(b.checkin) || (!can && b.type === 'Cancellation') || (hotel && same(b.hotel) !== hotel)) return false;
      if (q && !same([b.guest, b.hotel, b.nationality, b.tourNo, b.voucherNo].join(' ')).includes(q)) return false;
      const i = b.checkin, o = checkout(b);
      /* Nobody sleeps in the hotel on the day they check out, so that day does not count as staying. */
      return by === 'in' ? i >= a && i <= z : by === 'out' ? o >= a && o <= z : i <= z && (o > a || i >= a);
    }).sort((x, y) => (x.checkin < y.checkin ? -1 : x.checkin > y.checkin ? 1 : String(x.guest).localeCompare(String(y.guest))));
  }
  const pax = (b) => (Number(b.adults) || 0) + (Number(b.children) || 0) + (Number(b.infants) || 0);
  const paxText = (b) => [[b.adults, 'adult', 'adults'], [b.children, 'child', 'children'], [b.infants, 'infant', 'infants']].filter(([n]) => Number(n) > 0).map(([n, one, more]) => n + ' ' + (Number(n) === 1 ? one : more)).join(', ');
  const roomsOf = (b) => b.rooms.reduce((t, r) => t + (parseInt(r.n, 10) || 0), 0);
  /* Room nights: nights x rooms. For guests staying in a period, only the nights inside it; the night of the last day counts. */
  const daysTo = (a, z) => Math.max(0, Math.round((Date.parse(z) - Date.parse(a)) / 864e5));
  const inPeriod = () => $('r_by').value === 'stay' && !!range()[0];
  const allNights = (b) => daysTo(b.checkin, checkout(b));
  function nightsIn(b) { if (!inPeriod()) return allNights(b); const [a, z] = range(), o = checkout(b), end = addDays(z, 1); return daysTo(b.checkin > a ? b.checkin : a, o < end ? o : end); }
  const roomNights = (b) => nightsIn(b) * roomsOf(b);
  const roomText = (b) => b.rooms.map((r) => [r.n, r.type, r.basis].filter(Boolean).join(' ')).join(', ');
  const many = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');
  function byHotel(rows) {
    const m = new Map();
    rows.forEach((b) => { const k = same(b.hotel); if (!m.has(k)) m.set(k, { name: String(b.hotel || '').trim() || '(no hotel)', rows: [] }); m.get(k).rows.push(b); });
    return [...m.values()].sort((x, y) => x.name.localeCompare(y.name));
  }
  /* The payments of one tour number, added up. Only for people who may see payments. */
  let rep = 'hot';
  const tourPays = () => { const k = tourKey($('p_tno').value); return (payments || []).filter((p) => k && tourKey(p.tourNo) === k).sort((a, b) => String(a.date).localeCompare(String(b.date)) || (a.created || 0) - (b.created || 0)); };
  const inLkr = (l) => { const known = l.map(PV.paid).filter((n) => n !== null); return { sum: known.reduce((t, n) => t + n, 0), missing: l.length - known.length }; };
  const perCur = (l) => { const m = new Map(); l.forEach((p) => m.set(p.cur, (m.get(p.cur) || 0) + PV.full(p))); return [...m].map(([c, n]) => c + ' ' + PV.money(n)); };
  const lkrText = (l) => { const r = inLkr(l); return l.length && r.missing === l.length ? 'No exchange rate' : 'LKR ' + PV.money(r.sum); };
  function drawTourPay() {
    const no = $('p_tno').value.trim(), k = tourKey(no), every = tourPays(), l = every.filter((p) => !p.cancelled), gone = every.length - l.length, shown = $('p_can').checked ? every : l, out = $('rres');
    $('r_print').disabled = $('r_csv').disabled = !shown.length;
    if (!payments) { out.innerHTML = '<p class="rcap">Loading...</p>'; return; }
    if (!k) { out.innerHTML = '<p class="rcap">Type a tour number to see everything paid for it.</p>'; return; }
    const booked = bookings.filter((b) => tourKey(b.tourNo) === k);
    if (!every.length) {
      const near = [...new Map(payments.filter((p) => tourKey(p.tourNo).includes(k)).map((p) => [tourKey(p.tourNo), p])).values()].slice(0, 20);
      out.innerHTML = near.length ? `<p class="rcap">Choose the tour number:</p>${near.map((p) => `<div class="b" role="button" tabindex="0" data-t="${esc(p.tourNo)}"><strong>${esc(p.tourNo)}</strong><div><small>${esc(p.guest)}</small></div></div>`).join('')}` : `<p class="rcap">No payments for ${esc(no)} yet.${booked.length ? ' Guest: ' + esc(booked[0].guest) + '.' : ''}</p>`;
      return;
    }
    if (!shown.length) { out.innerHTML = `<p class="rcap">Every payment for ${esc(every[0].tourNo)} was cancelled. Tick “Include cancelled vouchers” to see ${gone === 1 ? 'it' : 'them'}.</p>`; return; }
    const guests = [...new Map(shown.map((p) => [same(p.guest), p.guest]).filter(([g]) => g)).values()], to = new Map(), all = inLkr(l);
    l.forEach((p) => { const n = same(p.payTo); if (!to.has(n)) to.set(n, []); to.get(n).push(p); });
    out.innerHTML = `<p class="rcap"><b>Tour no: ${esc(every[0].tourNo)}</b>${guests.length ? ' · ' + esc(guests.join(', ')) : ''}</p>
<div class="sum"><div><b>${l.length}</b>${l.length === 1 ? 'Payment' : 'Payments'}</div><div><b>${to.size}</b>${to.size === 1 ? 'Paid to' : 'Different payees'}</div><div style="grid-column:span 2"><b>${esc(lkrText(l))}</b>Total in LKR</div></div>
${gone && shown === l ? `<p class="rcap noprint">${many(gone, 'cancelled voucher')} not shown.</p>` : gone ? `<p class="rcap">Totals leave out ${many(gone, 'cancelled payment')}.</p>` : ''}
${perCur(l).length > 1 || (l[0] && l[0].cur !== 'LKR') ? `<p class="rcap">Total by currency: ${perCur(l).map(esc).join(' · ')}</p>` : ''}
${all.missing ? `<p class="rcap"><b>${many(all.missing, 'payment')} without an exchange rate ${all.missing === 1 ? 'is' : 'are'} not in the LKR total.</b></p>` : ''}
${!l.length ? '' : `<div class="hr"><h3>Total for each payee</h3><div class="rt pt"><table><thead><tr><th>Paid to</th><th>Payments</th><th>Amount</th><th class="num">LKR amount</th></tr></thead><tbody>${[...to.values()].map((x) => `<tr><td class="tt">${esc(x[0].payTo)}</td><td data-l="Payments: ">${x.length}</td><td data-l="Amount: ">${perCur(x).map(esc).join('<br>')}</td><td class="num" data-l="LKR amount: ">${esc(lkrText(x))}${inLkr(x).missing && inLkr(x).missing < x.length ? ' (part)' : ''}</td></tr>`).join('')}</tbody></table></div></div>`}
<div class="hr"><h3>All payments</h3><div class="rt pt"><table><thead><tr><th>Date</th><th>Voucher no</th><th>Paid to</th><th>Paid for</th><th>Amount</th><th>Payment by</th><th class="num">LKR amount</th></tr></thead><tbody>${shown.map((p) => `<tr class="${p.cancelled ? 'off' : ''}${bookOf(p) ? ' hb' : ''}"><td data-l="Date: ">${esc(fd(p.date))}</td><td data-l="Voucher: "><button class="lk" data-id="${esc(p.id)}">${esc(p.no)}</button>${p.cancelled ? ' (cancelled)' : ''}</td><td class="tt">${esc(p.payTo)}</td><td data-l="Paid for: ">${PV.what(p).map(esc).join('<br>')}</td><td data-l="Amount: ">${esc(p.cur + ' ' + PV.money(PV.full(p)))}</td><td data-l="Payment by: ">${[p.method, p.refNo].filter(Boolean).map(esc).join(' · ')}</td><td class="num" data-l="LKR amount: ">${p.cancelled ? 'Cancelled' : PV.paid(p) === null ? 'No rate' : PV.money(PV.paid(p))}</td></tr>${bookOf(p) ? `<tr class="bk"><td></td><td colspan="6">${esc(bookOf(p))}</td></tr>` : ''}`).join('')}</tbody><tfoot><tr><td colspan="6">Total in LKR</td><td class="num">${PV.money(all.sum)}</td></tr></tfoot></table></div></div>`;
  }
  /* The report of the operation vouchers: one kind at a time, with the tours that are on in the period. */
  function opsRep() {
    const k = $('ro_k').value, [a, z] = ((x, y) => [x || y, y || x].sort())($('ro_from').value, $('ro_to').value), q = same($('ro_q').value), log = k === 'log', all = !OPS[k] ? [] : sheets.filter((o) => (log ? o.kind !== 'exp' && !o.kGui : !o.kTrf));
    const days = (o) => [o.arr || o.dep, o.dep || o.arr], hit = all.filter((o) => !q || same([o.tourNo, o.name, o.guide, o.chf, o.driver, o.owner, o.vehicle, o.vtype, o.nat].join(' ')).includes(q)), l = hit.filter((o) => { const [x, y] = days(o); return !a || (x && x <= z && y >= a); });
    const by = (o) => String(days(o)[0] || '9999') + same(o.tourNo); l.sort((x, y) => by(x).localeCompare(by(y)));
    const km = (o) => OS.calc(o).km, sum = (f) => l.reduce((t, o) => t + (f(o) || 0), 0), txt = { l, k, when: !a ? 'all dates' : a === z ? fd(a) : fd(a) + ' to ' + fd(z), noDate: a ? hit.filter((o) => !days(o)[0]).length : 0 };
    const paid = (o, p) => [['Own', 'Owner'], ['Chf', 'Chauffeur'], ['Gui', 'Guide']].filter(([x]) => o[p + x]).map((x) => x[1]).join(''), who = (o) => (o.kTrf ? 'Transfer vehicle' : SFOR.find(([x]) => o[x]) || [])[1] || '', cash = (n) => (n === null ? '' : OS.money(n));
    /* Each column: title, text, number for the total and for Excel. Those marked x are only in the Excel file. */
    const both = [['Arrival', (o) => (o.arr ? fd(o.arr) : '')], ['Departure', (o) => (o.dep ? fd(o.dep) : '')]], more = [['For', who, 0, 'x'], ['Nationality', (o) => o.nat || '', 0, 'x'], ['Pax', (o) => o.pax || '', 0, 'x'], ['Contact no', (o) => o.guideTel || '', 0, 'x'], ['Prepared by', (o) => o.prep || '', 0, 'x'], ['Paid by', (o) => o.paid || '', 0, 'x']];
    txt.cols = log ? [...both, ['Driver', (o) => o.driver || o.guide || ''], ['Vehicle', (o) => o.vehicle || ''], ['Vehicle type', (o) => o.vtype || '', 0, 'x'], ['Vehicle owner', (o) => o.owner || '', 0, 'x'], ['Km', (o) => OS.plain(km(o)), km], ['Total cost', (o) => cash(OS.calc(o).total), (o) => OS.calc(o).total], ['Advance', (o) => cash(OS.calc(o).adv), (o) => OS.calc(o).adv], ['Balance', (o) => cash(OS.calc(o).bal), (o) => OS.calc(o).bal], ['Tour advance paid to', (o) => paid(o, 'lg'), 0, 'x'], ...more]
      : [...both, ['Guide / chauffeur', (o) => o.guide || ''], ['Advance paid to', (o) => paid(o, 'xp')], ['Total expenses', (o) => cash(OS.expTotal(o)), (o) => OS.expTotal(o)], ['Collected by', (o) => o.coll || '', 0, 'x'], ...more];
    txt.sum = (f) => sum(f); txt.km = log ? sum(km) : 0; return txt;
  }
  const roOne = (k, n) => `${n} ${(OPS[k] || OPV[k] || '').toLowerCase()}${n === 1 ? '' : 's'}`;
  function drawOpsRep() {
    if (!$('ro_k').options.length) $('ro_k').innerHTML = [...Object.entries(OPS), ...Object.entries(OPV).filter(([k]) => k !== 'she')].map(([k, t]) => `<option value="${k}">${t}</option>`).join('');
    const r = opsRep(), { l, k } = r, out = $('rres'), cols = r.cols.filter((c) => c[3] !== 'x'), money = (c) => c[2] && c[0] !== 'Km'; $('r_print').disabled = $('r_csv').disabled = !l.length;
    if (staffOn === null) { out.innerHTML = '<p class="rcap">Loading...</p>'; return; }
    if (!OPS[k]) { out.innerHTML = `<p class="rcap">No ${OPV[k].toLowerCase()}s yet.</p>`; return; }
    out.innerHTML = `<p class="rcap"><b>${OPS[k]}s: ${esc(r.when)}</b></p>` + (!l.length ? '<p class="rcap">Nothing found.</p>' : `<div class="sum"><div><b>${l.length}</b>${l.length === 1 ? 'File' : 'Files'}</div>${k === 'log' ? `<div><b>${OS.plain(r.km)}</b>Km</div>` : ''}<div style="grid-column:span 2"><b>Rs. ${OS.money(r.sum(cols.find((c) => c[0].startsWith('Total'))[2]))}</b>${k === 'log' ? 'Total cost' : 'Total expenses'}</div></div>
<div class="hr"><div class="rt pt op"><table><thead><tr><th>Tour no</th><th>Client / tour</th>${cols.map((c) => `<th${c[2] ? ' class="num"' : ''}>${c[0]}</th>`).join('')}</tr></thead><tbody>${l.map((o) => `<tr><td><button class="lk" data-id="${esc(o.id)}">${esc(o.tourNo || 'Open')}</button></td><td class="tt wr">${esc(o.name)}</td>${cols.map((c) => { const t = c[1](o); return `<td data-l="${t ? c[0] + ': ' : ''}"${c[2] ? ' class="num"' : iso[c[0]] ? '' : ' class="wr"'}>${esc(t)}</td>`; }).join('')}</tr>`).join('')}</tbody><tfoot><tr><td colspan="${2 + cols.findIndex((c) => c[2])}">Total${cols.some(money) ? ' (Rs.)' : ''}</td>${cols.filter((c) => c[2]).map((c) => `<td class="num" data-l="${c[0]}: ">${money(c) ? OS.money(r.sum(c[2])) : OS.plain(r.sum(c[2]))}</td>`).join('')}</tr></tfoot></table></div></div>`)
      + (r.noDate ? `<p class="rcap">${many(r.noDate, 'file')} without dates ${r.noDate === 1 ? 'is' : 'are'} not in this report.</p>` : '');
  }
  const iso = { Arrival: 'arr', Departure: 'dep' }, repOps = () => rep === 'ops' && seesOps();
  $('r_tp').onclick = $('r_th').onclick = $('r_to').onclick = (e) => { rep = { r_tp: 'pay', r_to: 'ops' }[e.target.id] || 'hot'; drawReport(); };
  $('p_tno').oninput = () => drawReport(); $('p_can').onchange = () => drawReport();
  function drawReport() {
    if (!bookings) return;
    if (role === 'operation') rep = 'ops'; const ops = repOps(), pay = rep === 'pay' && seesPay(); $('r_ops').classList.toggle('hide', !ops); $('r_to').classList.toggle('hide', !seesOps()); $('r_to').setAttribute('aria-pressed', ops);
    $('r_tabs').classList.toggle('hide', !seesPay()); $('r_tp').setAttribute('aria-pressed', pay); $('r_th').setAttribute('aria-pressed', !pay && !ops);
    $('r_pay').classList.toggle('hide', !pay); $('r_hot').classList.toggle('hide', pay || ops); $('r_ti').textContent = ops ? 'Operation Vouchers Report' : pay ? 'Payments by Tour Number' : 'Hotel Bookings Report';
    if (ops) { drawOpsRep(); bar(); return; } if (pay) { drawTourPay(); bar(); return; }
    const now = $('r_hotel').value, names = [...hotels.map((h) => h.name), ...notListed()].sort((a, b) => a.localeCompare(b));
    $('r_hotel').innerHTML = '<option value="">All hotels</option>' + names.map((n) => `<option value="${esc(same(n))}">${esc(n)}</option>`).join('');
    $('r_hotel').value = now; if ($('r_hotel').selectedIndex < 0) $('r_hotel').value = '';
    $('r_pre').querySelectorAll('button').forEach((b) => { const [a, z] = PRESET[b.dataset.p](); b.setAttribute('aria-pressed', String(a === $('r_from').value && z === $('r_to').value)); });
    const rows = reportRows(), groups = byHotel(rows), live = rows.filter((b) => b.type !== 'Cancellation'), sum = (f, l) => l.reduce((t, b) => t + f(b), 0);
    const by = { stay: 'Staying', in: 'Checking in', out: 'Checking out' }[$('r_by').value], q = $('r_q').value.trim();
    const unknown = live.filter((b) => !allNights(b) || !roomsOf(b)).length;
    const noDate = bookings.filter((b) => !isDate(b.checkin)).length;
    $('rres').innerHTML = `<p class="rcap"><b>${by}: ${esc(period())}</b>${$('r_hotel').value ? ' · ' + esc($('r_hotel').selectedOptions[0].text) : ''}${q ? ' · search “' + esc(q) + '”' : ''}</p>
<div class="sum"><div><b>${live.length}</b>Bookings</div><div><b>${new Set(live.map((b) => same(b.hotel))).size}</b>Hotels</div><div><b>${sum(roomNights, live)}</b>Room nights</div><div><b>${sum(pax, live)}</b>Guests</div></div>
${live.length ? `<p class="rcap">Room nights = number of nights × number of rooms.${inPeriod() ? ' Only the nights in this period are counted.' : ''}</p>` : ''}
${unknown ? `<p class="rcap"><b>${many(unknown, 'booking')} without a number of nights or rooms ${unknown === 1 ? 'counts' : 'count'} as 0 room nights.</b></p>` : ''}
${rows.length > live.length ? `<p class="rcap">Totals leave out ${many(rows.length - live.length, 'cancelled booking')}.</p>` : ''}
${groups.map((h) => { const l = h.rows.filter((b) => b.type !== 'Cancellation'); return `<div class="hr"><h3>${esc(h.name)}</h3><small>${many(l.length, 'booking')} · ${many(sum(roomNights, l), 'room night')} · ${many(sum(pax, l), 'guest')}</small><div class="rt"><table><thead><tr><th>Check-in</th><th>Check-out</th><th>Nights</th><th>Guest</th><th>People</th><th>Rooms</th><th>Room nights</th><th>Voucher no</th></tr></thead><tbody>${h.rows.map((b) => `<tr${b.type === 'Cancellation' ? ' class="off"' : ''}><td>${esc(fd(b.checkin))}</td><td>${esc(fd(checkout(b)))}</td><td>${nightsIn(b) === allNights(b) ? esc(b.nights) : nightsIn(b) + ' of ' + allNights(b)}</td><td><button class="lk" data-id="${esc(b.id)}">${esc(b.guest)}</button>${b.type === 'Cancellation' ? ' (cancelled)' : b.type === 'Amendment' ? ' (' + esc(V.type(b).toLowerCase()) + ')' : ''}</td><td>${esc(paxText(b))}</td><td>${esc(roomText(b))}</td><td>${b.type === 'Cancellation' ? '-' : roomNights(b)}</td><td>${esc(vno(b))}</td></tr>`).join('')}</tbody><tfoot><tr><td colspan="6">Total room nights</td><td colspan="2">${sum(roomNights, l)}</td></tr></tfoot></table></div></div>`; }).join('') || '<p class="rcap">No bookings match. Try another hotel or other dates.</p>'}
${noDate ? `<p class="rcap">${many(noDate, 'booking')} without a check-in date ${noDate === 1 ? 'is' : 'are'} not in this report.</p>` : ''}`;
    $('r_print').disabled = $('r_csv').disabled = !rows.length;
    bar();
  }
  $('brep').onclick = () => { if (!leaveForm()) return; rep = tab === 'ops' && seesOps() ? 'ops' : seesPay() && (role === 'accounts' || tab === 'pay') ? 'pay' : 'hot'; show('rw'); drawReport(); };
  $('r_back').onclick = () => show('lw');
  $('r_pre').onclick = (e) => { const p = e.target.dataset.p; if (p) { [$('r_from').value, $('r_to').value] = PRESET[p](); drawReport(); } };
  $('ro_q').oninput = drawReport; ['ro_k', 'ro_from', 'ro_to'].forEach((i) => { $(i).onchange = drawReport; });
  $('r_clear').onclick = () => { if (rep === 'ops') ['ro_from', 'ro_to', 'ro_q'].forEach((i) => { $(i).value = ''; }); else if (rep === 'pay') { $('p_tno').value = ''; $('p_can').checked = true; } else blank(); drawReport(); };
  $('r_q').oninput = drawReport; ['r_hotel', 'r_from', 'r_to', 'r_by', 'r_can'].forEach((i) => { $(i).onchange = drawReport; });
  $('r_print').onclick = () => print();
  $('rres').onclick = (e) => {
    const t = e.target.closest('[data-t]'), r = e.target.closest('[data-id]');
    if (t) { $('p_tno').value = t.dataset.t; drawReport(); }
    if (r && repOps()) { openSheet(sheets.find((o) => o.id === r.dataset.id)); shBack = 'rw'; scrollTo(0, 0); return; }
    if (r) { backTo = 'rw'; openV((rep === 'pay' && seesPay() ? payments : bookings).find((b) => b.id === r.dataset.id)); scrollTo(0, 0); }
  };
  $('rres').onkeydown = (e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target.dataset.t) { e.preventDefault(); e.target.click(); } };
  $('r_csv').onclick = () => {
    /* A leading = + - @ would run as a formula in Excel, so such text gets an apostrophe. */
    const cell = (v) => { let s = String(v ?? ''); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; };
    if (repOps()) {
      const r = opsRep();
      dl(`${r.k === 'log' ? 'log-sheets' : 'tour-expense-sheets'}-${r.when}`.replace(/[^\w-]+/g, '-') + '.csv', '\ufeff' + [['Tour no', 'Client / tour', ...r.cols.map((c) => c[0])], ...r.l.map((o) => [o.tourNo, o.name, ...r.cols.map((c) => (iso[c[0]] ? o[iso[c[0]]] : c[2] ? c[2](o) ?? '' : c[1](o)))]), ['Total', '', ...r.cols.map((c) => (c[2] ? r.sum(c[2]).toFixed(2) : ''))]].map((x) => x.map((v) => (typeof v === 'number' || /^-\d+(\.\d+)?$/.test(v) ? v : cell(v))).join(',')).join('\r\n'), 'text/csv'); return;
    }
    if (rep === 'pay' && seesPay()) {
      const l = tourPays().filter((p) => $('p_can').checked || !p.cancelled), n = (c) => (c / 100).toFixed(2), head = ['Tour no', 'Guest', 'Date', 'Voucher no', 'Paid to', 'Paid for', 'Nominal code', 'Payment by', 'Reference', 'Currency', 'Amount', 'Exchange rate', 'LKR amount', 'Status', 'Company', 'Paid from bank'];
      const rows = l.map((p) => [p.tourNo, p.guest, p.date, p.no, p.payTo, PV.what(p).join(', '), nomsIn(p), p.method, p.refNo, p.cur, n(PV.full(p)), p.cur === 'LKR' ? '' : p.rate, p.cancelled || PV.paid(p) === null ? '' : n(PV.paid(p)), p.cancelled ? 'Cancelled' : '', coName(p.co), bookOf(p)]);
      dl(('payments-' + l[0].tourNo).replace(/[^\w-]+/g, '-') + '.csv', '\ufeff' + [head, ...rows, ['Total in LKR', ...Array(11).fill(''), n(inLkr(l.filter((p) => !p.cancelled)).sum), '']].map((r) => r.map(cell).join(',')).join('\r\n'), 'text/csv'); return;
    }
    /* Only older vouchers have infants, so the column is there only for those. */
    const inf = reportRows().some((b) => Number(b.infants) > 0), cut2 = inPeriod(), sumN = reportRows().filter((b) => b.type !== 'Cancellation').reduce((t, b) => t + roomNights(b), 0);
    const lines = byHotel(reportRows()).flatMap((h) => h.rows.map((b) => [h.name, b.checkin, checkout(b), b.nights, ...(cut2 ? [nightsIn(b)] : []), b.guest, b.nationality, b.adults, b.children, ...(inf ? [b.infants] : []), roomsOf(b), roomText(b), b.type === 'Cancellation' ? 0 : roomNights(b), b.tourNo, vno(b), V.type(b)]));
    dl(('hotel-report-' + period()).replace(/[^\w-]+/g, '-') + '.csv', '\ufeff' + [['Hotel', 'Check-in', 'Check-out', 'Nights', ...(cut2 ? ['Nights in this period'] : []), 'Guest', 'Nationality', 'Adults', 'Children', ...(inf ? ['Infants'] : []), 'No of rooms', 'Rooms', 'Room nights', 'Tour no', 'Voucher no', 'Type'], ...lines, ['Total room nights', ...Array(9 + (cut2 ? 1 : 0) + (inf ? 1 : 0)).fill(''), sumN, '', '', '']].map((r) => r.map(cell).join(',')).join('\r\n'), 'text/csv');
  };

  /* ---------- accounts: payment vouchers ---------- */
  const GM = { no: 'g_no', date: 'g_date', tourNo: 'g_tno', guest: 'g_guest', resNo: 'g_res', payTo: 'g_to', cur: 'g_cur', rate: 'g_rate', method: 'g_how', refNo: 'g_ref', bank: 'g_bank', remarks: 'g_rem', prepBy: 'g_prep', appBy: 'g_app' };
  /* tour, other, or nothing until it is chosen. A payment that is not for a tour has no tour number, guest name or reservation voucher. Vouchers from before this question count as tour payments. */
  let payKind = '';
  function setKind(k) {
    payKind = k; $('g_kind').querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.k === k));
    ['g_tbox', 'g_tour'].forEach((i) => $(i).classList.toggle('hide', k === 'other')); say('g_kn', k ? '' : 'Choose one first. Then the rest of the voucher can be filled in.');
  }
  $('g_kind').onclick = (e) => { const k = e.target.dataset.k; if (!k || saving) return; $('gclash').textContent = ''; say('gmsg', ''); setKind(k); drawOurs(); };
  const newPayTour = tourFill('g_tno', 'g_guest', 'gghint');
  /* Follows the role: the database refuses payment vouchers to people who only do reservations. */
  function watchPay() {
    if (seesPay() === !!payStop) return;
    if (!seesPay()) { payStop(); payStop = allP = payments = payOff = paySent = payFile = ourBanks = expCodes = counts = null; tab = 'res'; if (view === 'gw' || (view === 'vw' && cur && cur.payTo)) { dirty = false; cur = null; show('lw'); } render(); return; }
    /* Cancelling is kept apart from the vouchers, because those never change. payOff: null not known yet, false not in the published rules. */
    const mark = () => { if (allP) allP.forEach((p) => { p.cancelled = (payOff && payOff[p.id]) || null; p.sent = (paySent && paySent[p.id]) || null; }); };
    let off = () => {}, again, ends = [];
    const side = (path, use) => { let o2 = () => {}, t2; const w2 = () => { o2 = F.onValue(at(path), (s) => { use(s.val() || {}); mark(); fresh(); }, () => { use(false); t2 = setTimeout(w2, 5000); }); }; w2(); ends.push(() => { clearTimeout(t2); o2(); }); };
    const watch = () => { off = F.onValue(at('payments'), (s) => { allP = Object.entries(s.val() || {}).map(([id, p]) => ({ ...p, id, lines: Object.values(p.lines || {}).filter(Boolean) })); sift(); mark(); fresh(); }, () => { allP = payments = null; again = setTimeout(watch, 5000); }); };
    payStop = () => { clearTimeout(again); off(); ends.forEach((f) => f()); }; watch();
    side('payCancels', (v) => { payOff = v; }); side('paySent', (v) => { paySent = v; }); side('payFile', (v) => { payFile = v; if (view === 'gw') drawOurs(); }); side('ourBanks', (v) => { ourBanks = v; if (view === 'gw') drawOurs(); }); side('payCounters', (v) => { counts = v; if (view === 'gw') drawOurs(); }); side('expenseCodes', (v) => { expCodes = v; drawCodes(); });
  }
  /* ---------- operation vouchers: the vehicle log sheets and the tour expenses sheets. opsheet.js prints them ---------- */
  const OPS = { log: 'Log sheet', exp: 'Tour expense sheet' }, OPL = { log: 'opLogSheets', exp: 'opExpenseSheets' };
  /* The sections of the operation vouchers. Only the first has its forms so far. */
  const OPV = { she: 'Log sheet & Tour expense', meal: 'Meal voucher', act: 'Activity voucher', shop: 'Shopping voucher', page: 'Paging board' };
  const plainPage = (title, text) => { tourForm(false); say('tmsg', ''); $('j_h').textContent = title; $('j_t').textContent = text; show('jw'); scrollTo(0, 0); };
  const newOps = () => { if (opTab === 'she') openSheetForm(); else plainPage(`New ${OPV[opTab].toLowerCase()}`, 'This form is not ready yet.'); };
  const canOps = () => seesReg() && role !== 'viewer';
  /* One file makes both sheets. New files are kept in the first list; the second only has the expense sheets from when the two were filled in separately,
     where the bank details were the guide's. sheets: all files. shOn: the one on screen. shDoc: the sheet being printed. shEd: { was } while the form is open. */
  const oneFile = (o) => { if (o.kind !== 'exp' || o.v) return o; const { bank, ...x } = o; return { ...x, v: '2', ...(bank ? { bankX: bank } : {}) }; };
  let sheets = [], shOn = null, shEd = null, iSure = false, shQ = '', shMine = {}, shT, shBank = {}, shDoc = '', shBack = 'lw'; /* shBack: the page that opened the file */
  const e$ = (k) => $('e_' + k), shDates = (o) => [o.arr, o.dep].filter(Boolean).map(fd).join(' to ');
  function drawOps() {
    $('list').textContent = ''; Object.keys(OPV).forEach((k) => $('o_' + k).setAttribute('aria-pressed', opTab === k));
    if (opTab !== 'she') { $('opw').dataset.k = ''; $('opw').innerHTML = `<h3 class="ch">${OPV[opTab]}</h3><small style="color:var(--mu)">No ${OPV[opTab].toLowerCase()}s yet.</small>`; return; }
    if (!$('ol_q') || $('opw').dataset.k !== opTab) {
      $('opw').dataset.k = opTab; shQ = '';
      $('opw').innerHTML = `<h3 class="ch">${esc(OPV.she)}</h3><input id="ol_q" type="search" placeholder="Search client, tour no, guide, vehicle..." aria-label="Search saved sheets"><div id="ol_l" style="margin-top:8px"></div>`;
      $('ol_q').oninput = () => { shQ = $('ol_q').value; drawOps(); };
      $('ol_l').onclick = (e) => { const b = e.target.closest('[data-id]'), o = b && sheets.find((x) => x.id === b.dataset.id); if (o) { shBack = 'lw'; openSheet(o); scrollTo(0, 0); } };
      $('ol_l').onkeydown = (e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target.dataset.id) { e.preventDefault(); e.target.click(); } };
    }
    const all = sheets, q = same(shQ), l = all.filter((o) => !q || same([o.name, o.tourNo, o.guide, o.driver, ...(o.kTrf ? [o.owner, o.chf] : []), o.vehicle, o.vtype, o.nat].join(' ')).includes(q)).sort((a, b) => (Number(b.made) || 0) - (Number(a.made) || 0));
    $('ol_q').classList.toggle('hide', !all.length);
    $('ol_l').innerHTML = l.map((o) => `<div class="b" role="button" tabindex="0" data-id="${esc(o.id)}"><strong><span class="l1">${esc(o.name)}</span>${o.tourNo ? `<span class="dt"> · </span><span class="l2">${esc(o.tourNo)}</span>` : ''}</strong><div><small>${[o.kTrf && 'Transfer', shDates(o), o.kTrf ? o.owner || o.chf : o.guide, o.vehicle, OS.calc(o).bal !== null && 'Log sheet balance ' + OS.money(OS.calc(o).bal), OS.expTotal(o) !== null && 'Tour expenses ' + OS.money(OS.expTotal(o))].filter(Boolean).map(esc).join(' · ')}</small></div></div>`).join('') || `<small style="color:var(--mu)">${staffOn === null ? 'Loading...' : all.length ? 'No matches.' : 'Nothing saved yet.' + (canOps() ? ' Tap + New.' : '')}</small>`;
  }
  function openSheet(o) {
    shOn = o; if (view !== 'iw') show('iw'); else bar();
    const h = `<style>${OS.css}</style>` + OS.html(o, settings); if ($('ivbox').dataset.h !== h || !$('ivbox').firstChild) { $('ivbox').innerHTML = h; $('ivbox').dataset.h = h; }
    fitI(); $('i_log').classList.toggle('hide', !!o.kGui); $('i_exp').classList.toggle('hide', !!o.kTrf); $('i_edit').classList.toggle('hide', !canOps()); $('i_del').classList.toggle('hide', !canRun()); $('i_del').textContent = iSure ? 'Sure? This cannot be undone' : 'Delete';
    $('i_by').textContent = `Added by ${nameOf(o.madeBy)}, ${when(Number(o.made))}.${o.at !== o.made ? ` Last changed by ${nameOf(o.by)}, ${when(Number(o.at))}.` : ''}`;
  }
  const fitI = () => { const w = $('iwf').clientWidth; if (w) $('iwf').style.setProperty('--z', Math.min(1, (w - 2) / 796).toFixed(4)); };
  addEventListener('resize', fitI); $('iwf').onclick = () => $('iwf').classList.toggle('fit');
  /* Each sheet is its own document, with its own file name. Ctrl + P prints both. */
  const printDoc = (d) => { shDoc = d; if (d) document.body.dataset.doc = d; else delete document.body.dataset.doc; bar(); };
  Object.keys(OPS).forEach((d) => { $('i_' + d).onclick = () => { printDoc(d); print(); }; }); addEventListener('afterprint', () => { if (shDoc) setTimeout(() => printDoc(''), 500); });
  $('i_back').onclick = () => { say('i_msg', ''); show(shBack); if (shBack === 'rw') drawReport(); }; $('i_edit').onclick = () => openSheetForm(shOn);
  $('i_del').onclick = async () => {
    if (!canRun() || !shOn) return; if (!iSure) { iSure = true; openSheet(shOn); setTimeout(() => { if (iSure) { iSure = false; if (view === 'iw') openSheet(shOn); } }, 4000); return; }
    iSure = false; const o = shOn; try { await send(() => F.remove(at(`lists/${OPL[o.kind]}/${o.id}`))); if (view === 'iw') show('lw'); } catch (x) { say('i_msg', why(x), true); }
  };

  /* The form. Each box is e_ and the name of its text in the record. */
  const shBox = (k, l, more = '') => `<div><label for="e_${k}">${l}</label><input id="e_${k}" maxlength="200" ${more}></div>`, NUMBER = 'type="number" step="0.01" inputmode="decimal"', DATE = 'type="date"';
  const shCb = (k, l) => shBox(k, l, 'placeholder="Choose or type"').replace(/<input.*>(?=<\/div>)/, cbIn);
  const shSign = (k) => `<h3 id="e_bh${k}">Bank details for the ${k === 'log' ? 'log sheet (driver)' : 'tour expense sheet (guide)'}</h3><label for="e_sel${k}">Fill in from the saved bank details</label><select id="e_sel${k}"></select><label for="e_${BK[k]}">Bank details</label><textarea id="e_${BK[k]}" rows="2" maxlength="500" placeholder="Account number - name - bank - branch"></textarea>`;
  const BK = { log: 'bank', exp: 'bankX' };
  /* What is saved in the registrations, for the lists in the form. */
  const allCars = () => vOwners.flatMap((o) => voTree(o).cars.filter((c) => c.no).map((c) => ({ ...c, o }))), allDrivers = () => vOwners.flatMap((o) => voTree(o).drivers.filter((d) => d.name).map((d) => ({ ...d, o })));
  const carOf = (no) => plate(no) && allCars().find((c) => plate(c.no) === plate(no));
  /* Two owners can have a driver with one name: the one who goes with the chosen vehicle comes first. */
  const driverOf = (name) => { const l = allDrivers().filter((d) => same(name) && same(d.name) === same(name)), c = carOf(e$('vehicle').value); return l.find((d) => same(d.o.name) === same(e$('owner').value)) || l.find((d) => c && d.o.id === c.o.id) || l.find((d) => anyBank(d.bank)) || l[0]; };
  const helpers = () => suppliers.filter((h) => ['Guides', 'Chauffeur', 'Staff'].includes(h.cat)).map((h) => h.name);
  const words = (...l) => l.filter(Boolean).join(' · '), guideOf = (n) => guides.find((g) => same(n) && same(g.name) === same(n)), aboutDriver = (n) => { const d = driverOf(n); return d ? words(d.short, same(d.o.name) !== same(d.name) && 'owner ' + d.o.name) : ''; };
  /* The row with the vehicle type, the owners who have that type, and the drivers of the chosen owner. */
  const isType = (c) => same(c.type) === same(e$('vtype').value), ownersOf = () => vOwners.filter((o) => voTree(o).cars.some(isType)), ownerNow = () => vOwners.find((o) => same(o.name) === same(e$('owner').value));
  const put = (k, v) => { const el = e$(k); el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); };
  const auto = (k, v) => { const now = e$(k).value; if (now && now !== shMine[k]) return; shMine[k] = v; if (now !== v) put(k, v); };
  /* The owner's only vehicle of this type fills in by itself. */
  const shCar = () => { if (isTrf()) return; const c = carOf(e$('vehicle').value), o = ownerNow(); if (c && ((e$('vtype').value && !isType(c)) || (o && o.id !== c.o.id))) shMine.vehicle = e$('vehicle').value; const l = o && e$('vtype').value ? voTree(o).cars.filter((c) => c.no && isType(c)) : []; auto('vehicle', l.length === 1 ? l[0].no : ''); };
  /* Chauffeur and coach need both sheets, a guide only the tour expense sheet. A file from before this choice stays open without one. */
  const SFOR = [['kChf', 'Chauffeur'], ['kCoa', 'Coach'], ['kGui', 'Guide']], isGui = () => !isTrf() && e$('kGui').checked;
  /* First of all: a fleet vehicle (kFlt) or a transfer vehicle (kTrf). A transfer only has the log sheet. Its supplier is an owner of transfer vehicles,
     or a chauffeur (sup chf, the name in chf). With an owner, the driver and the contact number are typed and stay in this file only. So they are with a chauffeur. */
  const isTrf = () => e$('kTrf').checked, byChf = () => e$('sup').value === 'chf', boxOf = (k) => e$(k).closest('.g2>div,.g3>div');
  const chfs = () => suppliers.filter((h) => h.cat === 'Chauffeur'), chfOf = (n) => { const l = allDrivers().filter((d) => same(n) && same(d.name) === same(n)), s = named(chfs(), n); return l.find((d) => anyBank(d.bank)) || (s ? { ...s, bank: accountsOf(s)[0] || {} } : l[0]); };
  /* The driver's two boxes of the log sheet stand in the top row for a transfer, in the place of the guide's. */
  function swap(a, b) { const x = document.createComment(''); a.replaceWith(x); b.replaceWith(a); x.replaceWith(b); }
  function shMode() {
    const trf = isTrf(), chf = trf && byChf(), see = (el, on) => el.classList.toggle('hide', !on);
    if (!!shEd.trf !== trf) { swap(boxOf('guide'), boxOf('driver')); swap(boxOf('guideTel'), boxOf('driverTel')); shEd.trf = trf; }
    see(e$('kind'), !trf); see($('e_fx'), !trf); see($('e_xpr'), !trf); ['guide', 'guideTel', 'vtype'].forEach((k) => see(boxOf(k), !trf)); see(e$('tRound').closest('label'), !trf); see(boxOf('sup'), trf); see(boxOf('chf'), chf); see(boxOf('owner'), !chf);
    $('e_h').textContent = trf ? 'Log sheet' : OPV.she; $('e_bhlog').textContent = `Bank details for the log sheet (${trf ? 'supplier' : 'driver'})`; $('e_ph').textContent = trf ? 'Details' : 'For both sheets'; document.querySelector('label[for=e_driver]').textContent = trf ? 'Driver name' : 'Driver';
    e$('driver').placeholder = trf ? 'Type the name' : 'Choose or type'; e$('vehicle').placeholder = trf && !chf ? 'Type the number' : 'Choose or type';
  }
  function shFleet(e) {
    const t = e.target, o = ownerNow(); if (t.checked) ['kFlt', 'kTrf'].forEach((k) => { if (e$(k) !== t) e$(k).checked = false; }); dirty = true; say('e_msg', ''); const trf = isTrf(), wasTrf = !!shEd.trf;
    if (!o || !!o.tv !== trf) { e$('owner').value = ''; shMine.tour = shMine.top = false; }
    /* A transfer has no round tour: that tick goes to Transfer, and comes back with a fleet vehicle. */
    { const [x, y] = trf ? ['tRound', 'tTrans'] : ['tTrans', 'tRound']; if (e$(x).checked && (trf || shMine.trans)) { e$(x).checked = false; e$(y).checked = true; shMine.trans = trf; } }
    shEd.gui = isGui(); shLock();
    /* What a fleet vehicle filled in by itself goes away for a transfer, and the other way round. */
    if (trf) { auto('vehicle', ''); shChf(); shOwnBank(); } else if (shBank.log && e$('bank').value === shBank.log) { e$('bank').value = shBank.log = ''; put('driver', e$('driver').value); }
    if (!trf && wasTrf) auto('vehicle', '');
    shTotal(); if (e$('tourNo').value) shFill();
  }
  /* The registered phone number of a driver: the one of the chosen owner first, and the owner's own when the driver is that owner. */
  const telOf = (n) => { const l = same(n) ? allDrivers().filter((d) => same(d.name) === same(n)) : [], at = e$('owner').value, mine = l.filter((d) => same(d.o.name) === same(at)), by = mine.length ? mine : l; return by.map((d) => d.phone || (same(d.o.name) === same(n) && d.o.phone)).find(Boolean) || (guideOf(n) || {}).phone || ''; };
  /* A chosen chauffeur fills in the vehicle number, when that is not typed yet. The driver's name and the contact number are always typed by hand. first: as in shOwnBank. */
  const chfCars = (n) => allDrivers().filter((d) => same(n) && same(d.name) === same(n)).flatMap((d) => voTree(d.o).cars).map((c) => c.no).filter(Boolean);
  function shChf(first) {
    if (!isTrf()) return; const n = byChf() ? e$('chf').value.trim() : '', d = n && chfOf(n), cars = d ? uniq(chfCars(n)) : [], v = cars.length === 1 ? cars[0] : '';
    if (!first) auto('vehicle', v); else if (v && e$('vehicle').value === v) shMine.vehicle = v;
  }
  /* The bank details of the chosen owner or chauffeur, never over ones that were typed. first: a saved file opens, so only see whether they are still those. */
  function shOwnBank(first) {
    if (!isTrf()) return; const x = byChf() ? chfOf(e$('chf').value) : ownerNow(), a = x && (byChf() ? x.bank : bankIn(x, '')), b = a && anyBank(a) ? bankOne(a) : '', el = e$('bank'); if (first) { if (el.value === b) shBank.log = b; } else if ((b || shBank.log) && (!el.value.trim() || el.value === shBank.log)) el.value = shBank.log = b;
  }
  function shLock() {
    const gui = isGui(), trf = isTrf(), fleet = e$('kFlt').checked, open = trf || (fleet && (SFOR.some(([k]) => e$(k).checked) || (!!shEd.was && !shEd.was.kTrf && !SFOR.some(([k]) => shEd.was[k]))));
    shMode(); SFOR.forEach(([k]) => { e$(k).disabled = !fleet; });
    $('e_fb').disabled = !open; $('e_fx').disabled = !open || trf; $('e_fl').disabled = !open || gui; $('e_go').disabled = !open || !!shEd.busy;
    e$('vtype').disabled = gui; $('e_lgr').classList.toggle('nu', gui); $('e_lgr').querySelectorAll('input').forEach((x) => { x.disabled = gui; }); shPicks();
    document.querySelector('label[for=e_guide]').textContent = gui ? 'Guide' : 'Driver (guide / chauffeur)'; $('e_go').textContent = shEd.was ? 'Save changes' : gui ? 'Save tour expense sheet' : trf ? 'Save log sheet' : 'Save both sheets';
    $('e_top').textContent = !open ? (fleet ? 'Now tick Chauffeur, Coach or Guide above. Then the form opens.' : 'First tick Fleet Vehicle or Transfer Vehicle above.') : trf ? 'For a transfer vehicle, only the log sheet is made.' : gui ? 'For a guide, only the tour expense sheet is made.' : 'Fill this in once. It makes both the log sheet and the tour expense sheet.'; $('e_no').textContent = gui ? 'Not needed for a guide. Anything typed in this part is not saved.' : '';
  }
  function shKind(e) {
    const had = shEd.gui, n = e$('guide').value; if (e.target.checked) SFOR.forEach(([k]) => { if (e$(k) !== e.target) e$(k).checked = false; }); dirty = true; say('e_msg', ''); const gui = shEd.gui = isGui(); shLock();
    /* A driver is not the guide, and a guide is not the driver. A name that is not saved anywhere stays. */
    if (n && had !== gui && (gui ? driverOf(n) && !guideOf(n) : guideOf(n) && !driverOf(n))) put('guide', '');
    shTotal(); if (e$('tourNo').value) shFill();
  }
  function shPicks(type = e$('vtype').value, owner = e$('owner').value) {
    const fill = (k, v, first, l) => { const t = `<option value="">${first}</option>` + uniq([...l, v]).map((n) => `<option>${esc(n)}</option>`).join(''), el = e$(k); if (el.dataset.was !== t) { el.innerHTML = t; el.dataset.was = t; } el.value = v; if (v && el.value !== v) el.value = [...el.options].map((x) => x.value).find((x) => same(x) === same(v)) || ''; };
    if (isTrf()) { const l = vOwners.filter((o) => o.tv).map((o) => o.name); fill('owner', owner, l.length ? 'Choose the owner' : 'No transfer vehicle owners saved yet', l); e$('owner').disabled = false; return; }
    fill('vtype', type, 'Choose the type', [...vTypes(), ...allCars().map((c) => c.type)]); const l = type ? ownersOf().map((o) => o.name).sort((a, b) => a.localeCompare(b)) : [];
    fill('owner', owner, !type ? 'Choose the type first' : l.length ? 'Choose the owner' : 'No owner has this type', l); e$('owner').disabled = (!type && !owner) || isGui();
  }
  function shLists() {
    cbOn(e$('chf'), () => uniq([...allDrivers(), ...chfs()].map((d) => d.name)), 'No chauffeurs saved yet. Add them in Vehicle Registration.', (n) => (chfOf(n) || {}).short || (allDrivers().find((d) => same(d.name) === same(n)) || {}).short || '');
    e$('chf').addEventListener('input', () => { shChf(); shOwnBank(); }); e$('sup').onchange = () => { shMode(); shChf(); shOwnBank(); };
    cbOn(e$('vehicle'), () => { if (isTrf()) return byChf() ? uniq(chfCars(e$('chf').value)) : []; const l = allCars(), of = shMine.top ? [] : l.filter((c) => (!e$('vtype').value || isType(c)) && (!e$('owner').value || same(c.o.name) === same(e$('owner').value))); return uniq((of.length ? of : l).map((c) => c.no)); }, () => (isTrf() ? '' : 'No vehicles saved yet. Add them in Vehicle Registration.'), (n) => { const c = carOf(n); return c ? words(c.type, c.o.short || c.o.name) : ''; });
    cbOn(e$('driver'), () => (isTrf() ? [] : uniq([...allDrivers().map((d) => d.name), ...helpers()])), () => (isTrf() ? '' : 'No drivers saved yet. Add them in Vehicle Registration.'), aboutDriver);
    cbOn(e$('guide'), () => { if (isGui()) return uniq([...guides.map((g) => g.name), ...suppliers.filter((h) => h.cat === 'Guides').map((h) => h.name)]); const o = ownerNow(); return o ? uniq(voTree(o).drivers.map((d) => d.name)) : []; }, () => (isGui() ? 'No guides saved yet. Add them in Guide Registration.' : 'Choose the owner first, or type a name.'), (n) => { const g = isGui() && guideOf(n); return g ? words(g.short, g.langs) : isGui() ? '' : (driverOf(n) || {}).short || ''; });
    /* Another type empties the owner, and another owner the driver and the vehicle, but never something that was typed by hand. */
    /* Only one in each row of tick boxes: ticking one unticks the others. */
    document.querySelectorAll('#e_form .adt,#e_form .tks').forEach((d) => { d.onchange = (e) => { if (e.target.checked) d.querySelectorAll('input').forEach((x) => { if (x !== e.target) x.checked = false; }); shTotal(); }; });
    const top = () => { shMine.top = shMine.tour = false; shPicks(); };
    e$('vtype').onchange = () => { if (!ownersOf().some((o) => o.name === e$('owner').value)) { e$('owner').value = ''; e$('owner').onchange(); } else { top(); shCar(); } };
    e$('owner').onchange = () => { if (isTrf()) { shOwnBank(); return; } top(); if (shMine.pick && e$('guide').value === shMine.pick) { put('guide', ''); shMine.pick = ''; } shCar(); ownDrives(); };
    /* An owner who is also the driver fills in as the driver. */
    const ownDrives = () => { const o = ownerNow(); if (o && o.od && !isGui() && !e$('guide').value) put('guide', o.name); };
    e$('guide').addEventListener('input', () => { const n = e$('guide').value, d = n && driverOf(n); shMine.pick = d ? n : ''; });
    /* The vehicle number first: its type and owner come along. */
    e$('vehicle').addEventListener('input', () => { const c = carOf(e$('vehicle').value); if (isTrf() || !c || !(shMine.top || (!e$('vtype').value && !e$('owner').value))) return; shPicks(c.type, c.o.name); shMine.top = true; ownDrives(); });
    e$('guide').addEventListener('input', () => { const g = guideOf(e$('guide').value), el = e$('guideTel'), v = isGui() ? (g && g.phone) || '' : telOf(e$('guide').value); if ((v || shMine.guideOwn) && (!el.value || el.value === shMine.guideTel)) { el.value = shMine.guideTel = v; shMine.guideOwn = !!v; } });
  }
  function openSheetForm(o = null) {
    if (!canOps()) return; const g = (...x) => `<div class="g2">${x.join('')}</div>`, g3 = (...x) => `<div class="g3">${x.join('')}</div>`, shSel = (k, l) => `<div><label for="e_${k}">${l}</label><select id="e_${k}" data-f></select></div>`, lines = (k) => `<div id="e_rows${k}" style="margin-top:8px"></div><button type="button" id="e_add${k}">+ Add line</button>`, part = (t) => `<h3 class="shp">${t}</h3>`;
    show('ew'); shEd = { was: o }; shMine = {}; shBank = { log: '', exp: '' }; $('e_h').textContent = OPV.she;
    $('e_flt').innerHTML = [['kFlt', 'Fleet Vehicle'], ['kTrf', 'Transfer Vehicle']].map(([k, t]) => `<label class="tick"><input type="checkbox" id="e_${k}"> ${t}</label>`).join(''); $('e_flt').onchange = shFleet;
    $('e_kind').innerHTML = SFOR.map(([k, t]) => `<label class="tick"><input type="checkbox" id="e_${k}"> ${t}</label>`).join(''); $('e_kind').onchange = shKind;
    $('e_form').innerHTML = '<div class="m" id="e_top" role="status"></div><fieldset id="e_fb">' + '<h3 class="shp" id="e_ph">For both sheets</h3>'
      + g(shBox('tourNo', 'Tour no', 'placeholder="26/ATD/3117" autocomplete="off"').replace(/<input.*>(?=<\/div>)/, cbIn), shBox('name', 'Name of client / tour')) + '<div class="m" id="e_hint" role="status"></div>'
      + g(shBox('arr', 'Arrival date', DATE), shBox('dep', 'Departure date', DATE)) + '<div class="m" id="e_dur"></div>'
      + g(shBox('pax', 'No. of pax'), shBox('nat', 'Nationality', 'list="e_nats"')) + `<datalist id="e_nats">${NATIONALITIES.ALL.map((n) => `<option>${esc(n)}</option>`).join('')}</datalist>`
      + g3('<div><label for="e_sup">Supplier</label><select id="e_sup" data-f><option value="">Transfer vehicle</option><option value="chf">Chauffeurs</option></select></div>', shSel('vtype', 'Vehicle type'), shSel('owner', 'Vehicle owner'), shCb('chf', 'Chauffeur'), shCb('guide', 'Driver (guide / chauffeur)')) + g3(shBox('guideTel', 'Contact no', 'type="tel"'), shBox('prep', 'Prepared by'), shBox('paid', 'Paid by'))
      + `<h3>Tour Advance paid to:</h3>${[['lg', 'Log sheet'], ['xp', 'Tour expense']].map(([p, t]) => `<div class="adt" id="e_${p}r" role="group" aria-label="Tour Advance paid to, ${t}"><span>${t}</span>${[['Own', 'Owner'], ['Chf', 'Chauffeur'], ...(p === 'xp' ? [['Gui', 'Guide']] : [])].map(([k, n]) => `<label class="tick"><input type="checkbox" id="e_${p}${k}"> ${n}</label>`).join('')}</div>`).join('')}`
      + '</fieldset><fieldset id="e_fl">' + part('Log sheet') + '<div class="m" id="e_no"></div>' + `<div class="tks" style="margin-top:8px">${[['tArr', 'Arrival'], ['tDep', 'Departure'], ['tRound', 'Round tour'], ['tTrans', 'Transfer']].map(([k, t]) => `<label class="tick"><input type="checkbox" id="e_${k}"> ${t}</label>`).join('')}</div>`
      + g(shBox('arrF', 'Arrival flight no'), shBox('arrT', 'Arrival time', 'type="time"')) + g(shBox('depF', 'Departure flight no'), shBox('depT', 'Departure time', 'type="time"'))
      + g(shCb('vehicle', 'Vehicle no'), shBox('pickup', 'Pickup from')) + g(shCb('driver', 'Driver'), shBox('driverTel', 'Contact no', 'type="tel"'))
      + '<div id="e_fuel"><h3>Fuel advances</h3>' + [1, 2].map((i) => `<div class="g3">${shBox('a' + i, `Amount paid ${i} (Rs.)`, NUMBER)}${shBox('d' + i, 'Date', DATE)}${shBox('r' + i, 'Ref')}</div>`).join('') + '</div>'
      + '<h3>Point to point mileage (km)</h3><div class="m" style="margin-bottom:8px">Can be left empty and written by hand on the printed sheet.</div>' + lines('log')
      + '<h3>Payment calculation</h3>' + g(shBox('km', 'Total mileage (km)', NUMBER), shBox('rate', 'Rate per km (Rs.)', NUMBER)) + g(shBox('bata', 'Bata (Rs.)', NUMBER), shBox('bataN', 'Bata: how many', NUMBER)) + g(shBox('park', 'Parking tickets (Rs.)', NUMBER), shBox('adj', 'Adjustments (Rs., minus to take off)', NUMBER))
      + '<div class="shs" id="e_sumlog" aria-live="polite"></div>' + shSign('log') + shBox('check', 'Checked by')
      + '</fieldset><fieldset id="e_fx">' + part('Tour expense sheet') + '<h3>Sites / activities / lunches</h3>' + lines('exp') + '<div class="shs" id="e_sumexp" aria-live="polite"></div>' + shSign('exp') + shBox('coll', 'Collected by')
      + `</fieldset><div class="row"><button class="p" id="e_go">${o ? 'Save changes' : 'Save both sheets'}</button><button type="button" id="e_x">Cancel</button></div><div class="m" id="e_msg" role="alert"></div>`;
    const d = o ? { ...o, ...(o.kTrf ? {} : { kFlt: '1' }) } : { prep: `${nameOf(me)}-${today().slice(5).replace('-', '/')}`, tRound: '1' };
    shFields().forEach((el) => { const k = el.id.slice(2); if (el.type === 'checkbox') el.checked = !!d[k]; else el.value = d[k] || ''; });
    /* The expenses are paid to the guide, the vehicle to its driver: their saved bank details come along, but never over ones that were typed. */
    [['log', 'driver'], ['exp', 'guide']].forEach(([k, who]) => {
      const l = OS.rows(k, d), bank = e$(BK[k]), sel = $('e_sel' + k); (l.length ? l : [{}]).forEach((r) => shRow(k, r)); picker(sel);
      $('e_add' + k).onclick = () => { shRow(k, {}); dirty = true; $('e_rows' + k).lastChild.querySelector('input').focus(); };
      sel.onchange = () => { if (sel.value) bank.value = shBank[k] = sel.value; sel.value = ''; };
      const bankBy = (n) => { const s = named(suppliers, n), r = driverOf(n), g = who === 'guide' && isGui() && guideOf(n); return g && anyBank(bankIn(g, '')) ? bankOne(bankIn(g, '')) : r && anyBank(r.bank) ? bankOne(r.bank) : s && hasBank(s) ? bankOne(accountsOf(s)[0]) : ''; };
      /* The driver of the log sheet is typed by hand, so its bank details come from the chauffeur chosen above, unless the typed driver has others. */
      const fill = () => { if (isTrf()) return; const b = bankBy(e$(who).value) || (k === 'log' && !isGui() && driverOf(e$('guide').value) ? bankBy(e$('guide').value) : ''); if ((b || shBank[k]) && (!bank.value.trim() || bank.value === shBank[k])) bank.value = shBank[k] = b; };
      e$(who).addEventListener('input', fill); if (k === 'log') e$('guide').addEventListener('input', fill);
    });
    shEd.gui = isGui(); shPicks(d.vtype || '', d.owner || ''); shLock(); shLists(); shBanks(); shChf(true); shOwnBank(true); if (d.guideTel && d.guideTel === (isGui() ? (guideOf(d.guide) || {}).phone : telOf(d.guide))) { shMine.guideTel = d.guideTel; shMine.guideOwn = true; } shTotal(); dirty = false;
    $('e_x').onclick = () => { if (leaveForm()) { if (o && sheets.some((x) => x.id === o.id)) openSheet(sheets.find((x) => x.id === o.id)); else show('lw'); } };
    e$('tourNo').addEventListener('input', () => { shEd.typed = true; clearTimeout(shT); shT = setTimeout(tourLook, 300); }); e$('tourNo').addEventListener('change', () => tourLook(true));
    cbOn(e$('tourNo'), () => { const q = tourLine(e$('tourNo').value), l = q ? toursOf().filter((t) => t.k.includes(q)) : []; return l.length === 1 && l[0].k === q ? [] : l.map((t) => t.no); }, '', (n) => (toursOf().find((t) => t.k === tourLine(n)) || {}).name || '');
    scrollTo(0, 0); if (!o) e$('kFlt').focus();
  }
  function closeSheet() { clearTimeout(shT); shEd = null; $('e_form').textContent = $('e_kind').textContent = $('e_flt').textContent = ''; }
  const shFields = () => [...$('ew').querySelectorAll('input[id],textarea[id],select[data-f]')];
  const bankOne = (a) => [a.accNo, a.accName, [a.bank, a.bankCode && `(${a.bankCode})`].filter(Boolean).join(' '), [a.branch, a.branchCode && `(${a.branchCode})`].filter(Boolean).join(' ')].filter(Boolean).join(' - ');
  function shBanks() {
    if (!shEd) return; const one = (a, n, what) => [bankOne(a), `${n} (${what}) · ${[a.bank, a.accNo].filter(Boolean).join(' · ')}`], l = [...vOwners.flatMap((o) => { const t = voTree(o); return [...(anyBank(t.bank) ? [one(t.bank, t.name, 'vehicle owner')] : []), ...t.drivers.filter((d) => !d.own && anyBank(d.bank)).map((d) => one(d.bank, d.name || t.name, 'driver'))]; }), ...guides.filter((g) => anyBank(bankIn(g, ''))).map((g) => one(bankIn(g, ''), g.name, 'guide')), ...suppliers.filter(hasBank).flatMap((h) => accountsOf(h).map((a) => [bankOne(a), `${h.name} · ${[a.bank, a.accNo].filter(Boolean).join(' · ')}`]))];
    const t = `<option value="">${l.length ? 'Choose whose bank details...' : 'No bank details saved yet'}</option>` + l.map(([v, n]) => `<option value="${esc(v)}">${esc(n)}</option>`).join(''); Object.keys(BK).forEach((k) => { const el = $('e_sel' + k); if (el.dataset.was !== t) el.innerHTML = el.dataset.was = t; });
  }
  function shRow(kind, r) {
    const log = kind === 'log', box = $('e_rows' + kind), d = document.createElement('div'), b = (k, l, more) => `<input data-k="${k}" aria-label="${l}" placeholder="${l}" ${more}>`; d.className = log ? 'er' : 'er xr2';
    d.innerHTML = (log ? b('d', 'Date', DATE) + b('t', 'From - to', 'maxlength="300"') + b('k', 'Km', NUMBER + ' min="0"') : b('d', 'Site, activity or lunch', 'maxlength="300"') + b('c', 'Cost per person', NUMBER) + b('u', 'Units', NUMBER + ' min="0"') + '<output></output>') + '<button type="button" aria-label="Remove line">✕</button>';
    d.querySelectorAll('[data-k]').forEach((x) => { x.value = r[x.dataset.k] || ''; }); d.lastChild.onclick = () => { d.remove(); if (!box.children.length) shRow(kind, {}); dirty = true; shTotal(); }; box.append(d);
  }
  function readSheet() {
    const o = {}, gui = isGui(), trf = isTrf(), not = trf ? ['tRound', 'vtype', 'guide', 'guideTel', 'kChf', 'kCoa', 'kGui', byChf() ? 'owner' : 'chf'] : ['sup', 'chf'], skip = (el) => not.includes(el.id.slice(2)) || ($('e_fuel').contains(el) && $('e_fuel').matches('.hide')) || (trf && ($('e_fx').contains(el) || $('e_xpr').contains(el))) || gui && ($('e_fl').contains(el) || $('e_lgr').contains(el) || ['e_vtype', 'e_owner'].includes(el.id));
    shFields().forEach((el) => { if (skip(el)) return; const v = el.type === 'checkbox' ? (el.checked ? '1' : '') : cut(el.value, 500); if (v) o[el.id.slice(2)] = v; });
    Object.entries(OS.ROWS).forEach(([kind, [p, ks]]) => { if (gui ? kind === 'log' : trf && kind === 'exp') return; let n = 0; [...$('e_rows' + kind).children].forEach((d) => { const r = ks.map((k) => cut(d.querySelector(`[data-k=${k}]`).value, 300)); if (r.some(Boolean)) { ks.forEach((k, i) => { if (r[i]) o[p + n + k] = r[i]; }); n += 1; } }); });
    return o;
  }
  /* A transfer has no fuel advances. What was typed there is then not saved or counted, and is back when the tick goes. A transfer saved with them before still shows them. */
  function shFuel() {
    const was = shEd.was, off = e$('tTrans').checked && !(was && was.tTrans && OS.fuel(was)); $('e_fuel').classList.toggle('hide', off); $('e_fuel').querySelectorAll('input').forEach((x) => { x.disabled = off; });
  }
  function shTotal() {
    if (!shEd) return; shFuel(); const o = readSheet(), row = (t, v, b) => (v === null ? '' : `<div>${b ? '<b>' : ''}${t}: Rs. ${OS.money(v)}${b ? '</b>' : ''}</div>`);
    [...$('e_rowsexp').children].forEach((d) => { const v = (k) => d.querySelector(`[data-k=${k}]`).value, t = OS.line({ c: v('c'), u: v('u') }); d.querySelector('output').textContent = t === null ? '' : OS.money(t); }); $('e_sumexp').innerHTML = `<b>Total: ${OS.money(OS.expTotal(o) ?? 0)}</b>`;
    /* Lines with km make the total themselves. */
    const own = OS.rows('log', o).some((r) => OS.num(r.k) !== null), c = OS.calc(o); if (own) { e$('km').value = c.own; shMine.km = true; } else if (shMine.km) { e$('km').value = ''; shMine.km = false; } e$('km').readOnly = own;
    const c2 = OS.calc(readSheet()); $('e_dur').textContent = OS.duration(o.arr, o.dep) ? 'Duration: ' + OS.duration(o.arr, o.dep) : '';
    $('e_sumlog').innerHTML = row('Mileage cost', c2.cost) + row('Bata', c2.bata) + row('Total cost', c2.total, 1) + row('Less advance paid', c2.adv) + row('Balance payment', c2.bal, 1);
  }
  $('e_form').oninput = () => { dirty = true; say('e_msg', ''); shTotal(); };
  /* The last numbers of a tour number are enough: 3117 finds 26/ATD/3117. The tours are those of the vouchers and sheets that this person can see. */
  const tourLine = (t) => String(t || '').replace(/\s+/g, '').toLowerCase();
  function toursOf() {
    const m = new Map(), add = (no, name, at) => { const k = tourLine(no), o = m.get(k); if (k && (!o || at > o.at)) m.set(k, { k, no: String(no).trim(), name: name || (o && o.name) || '', at }); };
    (bookings || []).forEach((b) => add(b.tourNo, b.guest, b.updated || 0)); (payments || []).forEach((p) => add(p.tourNo, p.guest, p.updated || 0)); const own = new Set(m.keys());
    sheets.forEach((o) => { if (/\D/.test(tourLine(o.tourNo)) && !own.has(tourLine(o.tourNo))) add(o.tourNo, o.name, Number(o.at) || 0); }); return [...m.values()];
  }
  /* The tours that end with what was typed; none when it is a whole tour number already. */
  function toursEnd(typed) {
    const q = tourLine(typed), l = q ? toursOf() : []; if (!q || l.some((t) => t.k === q)) return [];
    return l.filter((t) => t.k.endsWith(q) && !/^\d\d$/.test(t.k[t.k.length - q.length - 1] + q[0]));
  }
  /* sure: the person has left the box. Before that, only four numbers or more that cannot become another tour's. */
  function tourFull(sure) {
    const el = e$('tourNo'), q = tourLine(el.value), l = toursEnd(q); if (shEd.was && !shEd.typed) return [];
    if (l.length === 1 && (sure || (/^\d{4,}$/.test(q) && !toursOf().some((t) => t.k !== l[0].k && t.k.split(/\D+/).pop().startsWith(q))))) { el.value = l[0].no; if (document.activeElement === el) el.dispatchEvent(new Event('input', { bubbles: true })); dirty = true; return []; }
    return l;
  }
  function tourLook(sure) {
    clearTimeout(shT); if (!shEd || !e$('tourNo')) return; const l = tourFull(sure), q = e$('tourNo').value.trim(); clearTimeout(shT);
    shEd.note = l.length > 1 ? `${l.length} tours end with ${q}. Choose the right one from the list.` : sure && /^\d+$/.test(q) && !toursOf().some((t) => t.k === q) && !(shEd.was && same(shEd.was.tourNo) === q) ? `No saved tour ends with ${q}. Type the full tour number.` : '';
    say('e_hint', shEd.note); shFill();
  }
  /* From the tour number: the other sheets and the reservation vouchers of the same tour. Never over something that was typed. */
  async function shFill() {
    if (!shEd || shEd.was) return; const ed = shEd, asked = e$('tourNo').value, k = tourKey(asked), f = {}, gui = isGui(), trf = isTrf();
    if (k) {
      const s = sheets.filter((x) => tourKey(x.tourNo) === k).sort((a, b) => (Number(b.at) || 0) - (Number(a.at) || 0)), b = (bookings || []).filter((x) => tourKey(x.tourNo) === k && x.type !== 'Cancellation').sort((a, c) => (c.updated || 0) - (a.updated || 0)), from = (key, l = s) => (l.find((x) => x[key]) || {})[key], own = trf ? [] : s.filter((x) => !!x.kGui === gui && !x.kTrf);
      const ins = b.filter((x) => isDate(x.checkin)), outs = ins.map((x) => new Date(Date.parse(x.checkin) + (Number(x.nights) || 0) * 864e5).toISOString().slice(0, 10)).sort(), p = b.map((x) => ['adults', 'children', 'infants'].reduce((t, n) => t + (Number(x[n]) || 0), 0)).find(Boolean);
      Object.assign(f, { name: from('name'), arr: from('arr') || ins.map((x) => x.checkin).sort()[0], dep: from('dep') || outs[outs.length - 1], pax: from('pax') || (p ? String(p) : ''), nat: from('nat') || tourNat(asked), guide: from('guide', own), guideTel: from('guideTel', own) }); const last = !gui && own.find((x) => x.vtype && x.owner); f.last = last;
      if (!f.name) f.name = await findTour(asked); if (shEd !== ed || e$('tourNo').value !== asked || isGui() !== gui || isTrf() !== trf) return;
    }
    if (trf) shMine.tour = false; else if (f.last ? shMine.tour || (!e$('vtype').value && !e$('owner').value) : shMine.tour) { shPicks(f.last ? f.last.vtype : '', f.last ? f.last.owner : ''); shMine.tour = !!f.last; }
    let any = false; ['name', 'arr', 'dep', 'pax', 'nat', 'guide', 'guideTel'].forEach((x) => { const el = e$(x), v = f[x] || ''; if (x === 'guideTel' && shMine.guideOwn) return; /* the registered number */ if (el.value && el.value !== shMine[x]) return; if (el.value !== v) { el.value = v; if (x === 'guide') el.dispatchEvent(new Event('input', { bubbles: true })); } shMine[x] = v; if (v) any = true; });
    const twin = k && sheets.filter((x) => tourKey(x.tourNo) === k).length; say('e_hint', [ed.note, any && 'Filled in from the tour number. Please check.', twin && `This tour number is already saved${twin > 1 ? ` ${twin} times` : ''} in the list. To change it, open that one and press Edit.`].filter(Boolean).join(' ')); shTotal();
  }
  $('e_form').onsubmit = async (e) => {
    e.preventDefault(); if (!shEd || !canOps() || $('e_go').disabled) return; const ends = tourFull(true), { was } = shEd, kind = was ? was.kind : 'log', o = readSheet(), bad = (t, k) => { say('e_msg', t, true); if (k) e$(k).focus(); };
    if ([...$('e_form').querySelectorAll('input')].some((x) => !x.matches(':disabled') && x.validity.badInput)) { bad('One of the numbers, dates or times is not complete.'); return; }
    if (isTrf() && [...$('e_rowsexp').querySelectorAll('[data-k]')].some((x) => x.value.trim())) { bad('This file has tour expenses, and a transfer vehicle only has a log sheet. Tick Fleet Vehicle to keep them, or remove them there first.'); return; }
    if (ends.length > 1) { bad(`${ends.length} tours end with ${o.tourNo}: ${ends.slice(0, 5).map((t) => t.no).join(', ')}. Type the full tour number, or choose it from the list.`, 'tourNo'); return; }
    if (!o.tourNo) { bad('Type the tour number.', 'tourNo'); return; } if (!o.name) { bad('Type the name of the client or tour.', 'name'); return; }
    if (o.arr && o.dep && o.dep < o.arr) { bad('The departure date is before the arrival date.', 'dep'); return; }
    if (OS.rows('exp', o).some((r) => !r.d || !r.c !== !r.u)) { bad('Tour expense sheet: each line needs a description. Fill in both the cost and the units, or neither.'); return; }
    const now = was && sheets.find((x) => x.id === was.id); if (was && !now) { bad('Someone else has deleted this sheet. Copy what you need, then press Cancel.'); return; } if (was && now.at !== was.at) { bad('Someone else changed this sheet while you were typing. Press Cancel, open it again and make your changes there.'); return; }
    const id = was ? was.id : F.push(at('lists/' + OPL[kind])).key, t = String(Date.now()), rec = { ...o, name: o.name.slice(0, 200), v: '2', at: t, by: me, made: was ? was.made || t : t, madeBy: was ? was.madeBy || me : me };
    shEd.busy = $('e_go').disabled = true; say('e_msg', 'Saving...');
    try { await send(() => F.set(at(`lists/${OPL[kind]}/${id}`), rec)); } catch (x) { if ($('e_msg')) { say('e_msg', why(x), true); if (shEd) { shEd.busy = false; shLock(); } } return; }
    saveTour(o.tourNo, rec.name); if (view !== 'ew') return; dirty = false; openSheet({ ...rec, id, kind }); say('i_msg', was ? 'The changes are saved.' : o.kGui ? 'Saved. The tour expense sheet is ready to print.' : o.kTrf ? 'Saved. The log sheet is ready to print.' : 'Saved. Both sheets are ready to print.'); scrollTo(0, 0);
  };
  Object.keys(OPV).forEach((k) => { $('o_' + k).onclick = () => { opTab = k; drawOps(); }; });
  /* The registrations, each on its own page. The restaurants and activities have nothing to fill in yet. */
  const REGS = { veh: 'Vehicle Registration', gui: 'Guide Registration', res: 'Restaurant Registration', act: 'Activity Registration' };
  Object.keys(REGS).forEach((k) => { $('j_' + k).onclick = () => { if (!seesReg()) return; if (k === 'veh') { tourForm(false); say('tmsg', ''); show('qw'); tryGd(); drawVo(); scrollTo(0, 0); } else if (k === 'gui') { tourForm(false); say('tmsg', ''); show('qg'); tryGd(); drawGd(); scrollTo(0, 0); } else openRg(k); }; });

  /* ---------- vehicle registration: three parts, the owner, the owner's vehicles and the owner's drivers ----------
     One owner is one flat record of short texts: name, short, phone and the bank details; v0t, v0n the type and number of the first vehicle;
     d0n, d0s, d0t (phone) and d0accNo... the first driver. At first the drivers were kept under a vehicle (v0d0n...): those are read as the owner's too.
     od: the owner is a driver too, with the same details (voTree puts them first among the drivers, marked own) and the picture odp.
     v0p, d0p name a picture, kept in guideFiles/<that name>/photo. A changed picture gets a new name, so one that is loaded never goes out of date. */
  let vOwners = [], voEd = null, voSure = '', voN = 0;
  const vpGot = new Map(), vpNew = new Map(), vpOk = (k) => (/^pic[-\w]{10,40}$/.test(k || '') ? k : ''), voPics = (o) => { const t = voTree(o); return [...t.cars, ...t.drivers].map((x) => x.pic).filter(Boolean); };
  const voOpen = new Set(), plate = (t) => String(t || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const bankIn = (o, p) => Object.fromEntries(bankKeys.map((k) => [k, o[p + k] || '']));
  /* The record as an owner with vehicles and drivers, and back. */
  function voTree(o) { const t = voParts(o); if (o.od) t.drivers.unshift({ name: t.name, short: t.short, phone: t.phone, bank: t.bank, pic: vpOk(o.odp), own: true }); return t; }
  function voParts(o) {
    const idx = (re) => [...new Set(Object.keys(o).map((k) => (re.exec(k) || [])[1]).filter(Boolean))].sort((a, b) => a.localeCompare(b, undefined, { numeric: true })), seen = new Set();
    return { name: o.name || '', short: o.short || '', phone: o.phone || '', bank: bankIn(o, ''), cars: idx(/^(v\d+)[tnp]$/).map((p) => ({ type: o[p + 't'] || '', no: o[p + 'n'] || '', pic: vpOk(o[p + 'p']) })),
      drivers: [...idx(/^(d\d+)\D/), ...idx(/^(v\d+d\d+)/)].map((p) => ({ name: o[p + 'n'] || '', short: o[p + 's'] || '', phone: o[p + 't'] || '', bank: bankIn(o, p), pic: vpOk(o[p + 'p']) })).filter((d) => { const k = JSON.stringify(d); return !seen.has(k) && seen.add(k); }) };
  }
  function voFlat(t) {
    const o = { name: t.name, short: t.short, phone: t.phone, ...t.bank };
    t.cars.forEach((c, i) => { o[`v${i}t`] = c.type; o[`v${i}n`] = c.no; o[`v${i}p`] = c.pic; });
    t.drivers.forEach((d, i) => { const p = 'd' + i; o[p + 'n'] = d.name; o[p + 's'] = d.short; o[p + 't'] = d.phone; o[p + 'p'] = d.pic; bankKeys.forEach((k) => { o[p + k] = d.bank[k]; }); });
    return Object.fromEntries(Object.entries(o).filter(([, v]) => v));
  }
  const uniq = (l) => { const had = new Set(); return l.filter((t) => same(t) && !had.has(same(t)) && had.add(same(t))); };
  const vTypes = () => picksOf('vehicleTypes').map((c) => c.name);
  /* A box that can be typed in, with a list of the saved names under it. */
  const cbIn = (input) => `<div class="cb">${input.replace('<input', '<input role="combobox" aria-autocomplete="list" aria-expanded="false"')}<div class="hide" role="listbox" aria-label="Saved names"></div></div>`;
  function cbOn(box, names, none, short) { const c = combo(box, box.nextSibling, 'pick' + (boxNo += 1) + '_', names, (n) => { if (n) { box.value = n; box.dispatchEvent(new Event('input', { bubbles: true })); } c.shut(); }, none, short), typed = box.oninput; box.onblur = c.shut; /* Filled in by the page: the list stays shut. */ box.oninput = () => { if (document.activeElement === box) typed(); else c.shut(); }; }
  const voBox = (k, l, v, max = 200, more = '') => { voN += 1; return `<div><label for="vo_${voN}">${l}</label><input id="vo_${voN}" data-k="${k}" value="${esc(v || '')}" maxlength="${max}" autocomplete="off" ${more}></div>`; };
  const voBank = (b) => `<h3>Bank details</h3><div class="g2">${bankKeys.map((k) => voBox(k, BANK[k], b && b[k], 200, /No|Code/.test(k) ? 'inputmode="numeric"' : '')).join('')}</div>`;
  const bankRead = (box) => Object.fromEntries([...box.querySelectorAll('[data-k]')].filter((x) => bankKeys.includes(x.dataset.k)).map((x) => [x.dataset.k, cut(x.value, 200).replace(/\s+/g, ' ')]).filter(([, v]) => v));
  const voEl = (cls, h) => { const d = document.createElement('div'); d.className = cls; d.innerHTML = h; return d; };
  const voAdd = (box, cls, h, pic) => { const el = voEl('cbox ' + cls, h); el.dataset.pic = pic || ''; el.querySelector('.hd button').onclick = () => { el.remove(); dirty = true; voNames(); }; $(box).append(el); voNames(); drawVp(); const ty = el.querySelector('[data-k=type]'); if (ty) cbOn(ty, vTypes); return el; };
  const voCar = (c = {}) => voAdd('vo_cars', 'vc', `<div class="hd"><b></b><button type="button" class="d">Remove vehicle</button></div><div class="g2"><div class="pfr"><div class="pfw"></div>${voBox('type', 'Vehicle type', c.type, 100, 'placeholder="Choose or type"').replace(/<input.*>(?=<\/div>)/, cbIn)}</div>${voBox('no', 'Vehicle number', c.no, 40)}</div>`, c.pic);
  const voDriver = (d = {}) => voAdd('vo_drs', 'vd', `<div class="hd"><b></b><button type="button" class="d">Remove driver</button></div><div class="g2"><div class="pfr"><div class="pfw"></div>${voBox('name', 'Driver name', d.name)}</div>${voBox('short', 'Short name', d.short, 60)}${voBox('phone', 'Phone number', d.phone, 100, 'type="tel"')}</div>${voBank(d.bank)}`, d.pic);
  /* The very small picture in front of a vehicle or a driver. It opens on hover and stays open when pressed, like the people circle. */
  const PFI = { car: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 11l1.6-4.4A2.5 2.5 0 0 1 9 5h6a2.5 2.5 0 0 1 2.4 1.6L19 11a2 2 0 0 1 2 2v4h-2v1.5a1 1 0 0 1-1 1h-1a1 1 0 0 1-1-1V17H8v1.5a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V17H3v-4a2 2 0 0 1 2-2zm2.1 0h9.8l-1.2-3.5a.8.8 0 0 0-.7-.5H9a.8.8 0 0 0-.7.5z"/></svg>', man: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm0 2c-4 0-7.5 2-7.5 5v1h15v-1c0-3-3.5-5-7.5-5z"/></svg>' };
  const pfHtml = (kind, key, name, edit) => {
    const d = key ? vpGot.get(key) : '', icon = PFI[kind];
    if (d) return `<span class="vpic"><button type="button" class="pfb" aria-expanded="false" aria-label="Picture of ${esc(name)}"><img src="${d}" alt=""></button><span class="pfc"><img src="${d}" alt="${esc(name)}">${edit ? '<span class="row"><button type="button" data-pa>Change</button><button type="button" class="d" data-px>Remove</button></span>' : `<b>${esc(name)}</b>`}</span></span>`;
    return edit ? `<span class="vpic"><button type="button" class="pfb no" data-pa title="Add picture" aria-label="Add a picture of the ${name}" ${gdOn === true && (!key || d === '') ? '' : 'disabled'}>${icon}<i>+</i></button></span>` : `<span class="vpic"><span class="pfb no">${icon}</span></span>`;
  };
  function drawVp() {
    [['vo_cars', 'car', 'vehicle'], ['vo_odb', 'man', 'driver'], ['vo_drs', 'man', 'driver']].forEach(([box, kind, name]) => { if ($(box)) [...$(box).children].forEach((el) => { const h = pfHtml(kind, el.dataset.pic, name, true); if (el.pfh !== h) { el.pfh = h; el.querySelector('.pfw').innerHTML = h; } }); });
  }
  /* Pictures are fetched only for the owners that are open. */
  function getVp(keys) {
    if (gdOn !== true) return; const l = keys.filter((k) => k && !vpGot.has(k)); if (!l.length) return; l.forEach((k) => vpGot.set(k, null));
    Promise.all(l.map(async (k) => { let d = ''; try { d = okFiles((await F.get(at('guideFiles/' + k))).val()).photo || ''; } catch (x) { say('vo_msg', 'Some pictures could not be loaded. Close this page and try again later.', true); } vpGot.set(k, d); })).then(drawVo);
  }
  const pfPin = (el, on) => { if (!el) return; el.classList.toggle('on', on); el.querySelector('.pfb').setAttribute('aria-expanded', on); if (!on && el.matches(':hover')) { el.classList.add('shut'); el.onpointerleave = () => el.classList.remove('shut'); } };
  const pfOff = (but) => document.querySelectorAll('.vpic.on').forEach((x) => { if (x !== but) pfPin(x, false); });
  let vpFor = null;
  $('qw').addEventListener('click', (e) => {
    const b = e.target.closest('.vpic button'); if (!b) return; const el = b.closest('.cbox'), f = b.closest('.vpic');
    if (b.matches('[data-pa]')) { vpFor = el; $('vp_in').click(); } else if (b.matches('[data-px]')) { el.dataset.pic = ''; dirty = true; drawVp(); el.querySelector('.pfb').focus(); } else { pfOff(f); pfPin(f, !f.classList.contains('on')); }
  });
  document.addEventListener('pointerdown', (e) => pfOff(e.target.closest('.vpic')));
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') document.querySelectorAll('.vpic.on,.vpic:hover').forEach((x) => pfPin(x, false)); });
  $('vp_in').onchange = async function () {
    const x = this.files[0], el = vpFor; this.value = ''; if (!x || !el || !el.isConnected) return; say('vo_err', 'Opening the picture...'); const n = el.vpN = (el.vpN || 0) + 1;
    try { const d = await readPic(x, 480, 15e4); if (!el.isConnected || el.vpN !== n) return; const k = 'pic' + F.push(at('guideFiles')).key; vpGot.set(k, d); vpNew.set(k, d); el.dataset.pic = k; dirty = true; say('vo_err', ''); drawVp(); } catch (y) { if (el.isConnected) say('vo_err', y.message, true); }
  };
  /* Ticked: the empty driver boxes go out of sight, and one that only repeats the owner (its picture moves over). Unticked, they are back. */
  function voOwn() {
    const on = $('vo_od').checked, all = readVo(true), own = $('vo_odb').firstChild; $('vo_odb').classList.toggle('hide', !on);
    all.drivers.forEach((d) => { const bare = !d.name && !d.short && !d.phone && !d.pic && !anyBank(d.bank), twin = d.name && same(d.name) === same(all.name) && (!d.short || same(d.short) === same(all.short)) && (!d.phone || digits(d.phone) === digits(all.phone)) && bankKeys.every((k) => !d.bank[k] || digits(d.bank[k]) === digits(all.bank[k])); d.el.classList.toggle('hide', on && !!(bare || twin)); if (on && twin && d.pic && !own.dataset.pic) own.dataset.pic = d.pic; });
    if (!on && !all.drivers.length) voDriver(); voNames(); drawVp();
  }
  const voNames = () => [['vo_cars', 'Vehicle '], ['vo_drs', 'Driver ']].forEach(([box, t]) => [...$(box).children].filter((el) => !el.matches('.hide')).forEach((el, i) => { el.querySelector('.hd b').textContent = t + (i + 1); }));
  function openVo(was = null) {
    if (!canOps() || staffOn !== true) return; const t = was ? voParts(was) : { cars: [{}], drivers: [{}] }, part = (x) => `<h3 class="shp">${x}</h3>`; voEd = { was }; say('vo_msg', '');
    $('vo_f').innerHTML = `${part('Owner')}<div id="vo_own"><div class="g3">${voBox('name', 'Owner name', t.name)}${voBox('short', 'Short name', t.short, 60)}${voBox('phone', 'Phone number', t.phone, 100, 'type="tel"')}</div>${voBank(t.bank)}</div><div id="vo_more">${part('Vehicles')}<div id="vo_cars"></div><div class="row"><button type="button" id="vo_addv">+ Add vehicle</button></div>${part('<span>Drivers</span><label class="tick"><input type="checkbox" id="vo_od"> Owner is the driver</label>')}<div id="vo_odb"><div class="cbox vd"><div class="hd"><b>The owner</b></div><div class="pfr"><div class="pfw"></div><small style="color:var(--mu)">The name, phone number and bank details of the owner are used for this driver. Press + Add driver only for another driver.</small></div></div></div><div id="vo_drs"></div><div class="row"><button type="button" id="vo_addd">+ Add driver</button></div></div><div class="row"><button class="p" id="vo_go">${was ? 'Save changes' : 'Save'}</button><button type="button" id="vo_x">Cancel</button></div><div class="m" id="vo_err" role="alert"></div>`;
    t.cars.forEach((c) => voCar(c)); t.drivers.forEach((d) => voDriver(d)); dirty = false; [['vo_addv', voCar], ['vo_addd', voDriver]].forEach(([b, add]) => { $(b).onclick = () => { dirty = true; add().querySelector('input').focus(); }; }); $('vo_x').onclick = () => { if (leaveForm()) { closeVo(); drawVo(); } };
    /* Transfer vehicles (tv) only need the owner. One of the two is always ticked; what was typed stays when it is changed back. */
    $('vo_kind').innerHTML = [['fleet', 'Fleet Vehicles'], ['trans', 'Transfer Vehicles']].map(([k, x]) => `<label class="tick"><input type="checkbox" id="vo_${k}"> ${x}</label>`).join('');
    const kind = (tv) => { $('vo_fleet').checked = !tv; $('vo_trans').checked = tv; $('vo_more').classList.toggle('hide', tv); }; kind(!!(was && was.tv)); $('vo_kind').onchange = (e) => { const b = e.target; kind((b.id === 'vo_trans') === b.checked); dirty = true; say('vo_err', ''); };
    vpNew.clear(); $('vo_odb').firstChild.dataset.pic = vpOk(was && was.odp); $('vo_od').checked = !!(was && was.od); $('vo_od').onchange = voOwn; voOwn(); pickForm(null); $('vo_f').classList.remove('hide'); drawVo(); scrollTo(0, 0); $('vo_own').querySelector('input').focus();
  }
  function closeVo() { if (pickOn && !PICKS[pickOn].k) pickForm(null); voEd = null; vpNew.clear(); $('vo_kind').textContent = $('vo_f').textContent = ''; $('vo_f').classList.add('hide'); if (view !== 'qw') { $('vo_q').value = ''; voOpen.clear(); vpGot.clear(); voSure = ''; $('vo_note').textContent = ''; } say('vo_msg', ''); }
  /* every: with the empty and the hidden driver boxes. */
  function readVo(every) {
    const get = (el) => { const o = { el, pic: el.dataset.pic || '' }; el.querySelectorAll('[data-k]').forEach((x) => { o[x.dataset.k] = cut(x.value, Number(x.maxLength)).replace(/\s+/g, ' '); }); return { ...o, bank: Object.fromEntries(bankKeys.map((k) => [k, o[k] || ''])) }; };
    return { ...get($('vo_own')), cars: [...$('vo_cars').children].map(get).filter((c) => c.type || c.no || c.pic), drivers: [...$('vo_drs').children].filter((el) => every || !el.matches('.hide')).map(get).filter((d) => every || d.name || d.short || d.phone || d.pic || anyBank(d.bank)) };
  }
  function drawVo() {
    if (view !== 'qw') return; $('vo_top').classList.toggle('hide', !canOps() || staffOn !== true || !!voEd); $('vo_q').classList.toggle('hide', !vOwners.length);
    if (gdOn !== false) $('vo_note').textContent = ''; else if (!$('vo_note').firstChild) { $('vo_note').innerHTML = `<div class="note" style="margin-bottom:12px">${fixRules('The pictures are not switched on yet. Everything else on this page works.')}</div>`; wireRules(); }
    if (voEd) { drawVp(); if (voEd.was) getVp(voPics(voEd.was)); } getVp(vOwners.filter((o) => voOpen.has(o.id)).flatMap(voPics));
    const q = same($('vo_q').value), p = plate($('vo_q').value), bank = (b) => (anyBank(b) ? 'Bank: ' + esc(bankLine(b)) : ''), nm = (x) => esc(x.name) + (x.short ? ` (${esc(x.short)})` : '');
    const l = vOwners.map((o) => ({ o, t: voTree(o) })).filter(({ o, t }) => !q || same(Object.entries(o).filter(([k]) => !['id', 'at', 'by', 'made', 'madeBy', 'tv', 'od', 'odp'].includes(k) && !/^[vd]\d+p$/.test(k)).map(([, v]) => v).join(' ')).includes(q) || (p && t.cars.some((c) => plate(c.no).includes(p))));
    $('vo_l').innerHTML = l.map(({ o, t }) => { const on = voOpen.has(o.id), part = (x, l) => `<div style="margin-top:8px"><b>${x}</b>${l.length ? `<ul class="pfl">${l.map((y) => `<li>${y}</li>`).join('')}</ul>` : '<br>None added yet.'}</div>`;
      return `<div class="ho"><div class="hbox"><div class="hline"><button type="button" class="hopen" data-o="${esc(o.id)}" aria-expanded="${on}">${nm(t)}</button><span class="cts">${o.tv ? '<span>Transfer vehicles</span>' : `<span>Vehicles: <b>${t.cars.length}</b></span><span>Drivers: <b>${t.drivers.length}</b></span>`}</span></div><div class="hinfo${on ? '' : ' hide'}"><small>${[esc(t.phone), bank(t.bank)].filter(Boolean).join('<br>') || (o.tv ? 'No details saved yet.' : '')}${o.tv ? '' : part('Vehicles', t.cars.map((c) => pfHtml('car', c.pic, c.no || c.type) + `<span>${[c.no, c.type].filter(Boolean).map(esc).join(' · ')}</span>`)) + part('Drivers', t.drivers.map((d) => pfHtml('man', d.pic, d.name) + `<span>${nm(d)}${d.own ? '<br>The owner is the driver' : d.phone ? '<br>' + esc(d.phone) : ''}${!d.own && anyBank(d.bank) ? '<br>' + bank(d.bank) : ''}</span>`))}</small></div></div>${canOps() ? `<div class="row"><button type="button" data-e="${esc(o.id)}">Edit</button>${canRun() ? `<button type="button" class="d" data-d="${esc(o.id)}">${voSure === o.id ? 'Sure?' : 'Delete'}</button>` : ''}</div>` : ''}</div>`; }).join('') || `<small style="color:var(--mu)">${staffOn === null ? 'Loading...' : vOwners.length ? 'No matches.' : 'No owners saved yet.'}</small>`;
  }
  $('vo_new').onclick = () => openVo(); $('vo_q').oninput = drawVo; $('vo_back').onclick = () => { if (leaveForm()) show('lw'); };
  $('vo_f').oninput = () => { dirty = true; say('vo_err', ''); };
  $('vo_l').onclick = async (e) => {
    const b = e.target.closest('[data-o],[data-e],[data-d]'); if (!b) return; const { o: op, e: ed, d: id } = b.dataset;
    if (op) { if (voOpen.has(op)) voOpen.delete(op); else voOpen.add(op); drawVo(); const x = [...$('vo_l').querySelectorAll('[data-o]')].find((y) => y.dataset.o === op); if (x) x.focus(); return; }
    if (ed) { if (leaveForm()) openVo(vOwners.find((x) => x.id === ed)); return; }
    if (voSure !== id) { voSure = id; drawVo(); setTimeout(() => { if (voSure === id) { voSure = ''; drawVo(); } }, 4000); return; }
    voSure = ''; const o = vOwners.find((x) => x.id === id); if (!canRun() || !o) return;
    try { await send(() => F.update(F.ref(db, home), { ['lists/vehicleOwners/' + id]: null, ...(gdOn ? Object.fromEntries(voPics(o).map((k) => ['guideFiles/' + k, null])) : {}) })); say('vo_msg', `${o.name} is deleted, with their vehicles and drivers.`); } catch (x) { say('vo_msg', why(x), true); } drawVo();
  };
  $('vo_f').onsubmit = async (e) => {
    e.preventDefault(); if (!voEd || !canOps() || $('vo_go').disabled) return; const { was } = voEd, t = readVo(), bad = (m, el, k = 'name') => { say('vo_err', m, true); if (el) el.querySelector(`[data-k=${k}]`).focus(); };
    if (!t.name) { bad('Type the name of the owner.', $('vo_own')); return; }
    if (vOwners.some((x) => same(x.name) === same(t.name) && (!was || x.id !== was.id))) { bad(`${t.name} is already in the list. Press Cancel, then Edit beside that name.`); return; }
    const tv = $('vo_trans').checked; if (tv && t.cars.length + t.drivers.length) { bad('This form also has vehicles or drivers. Tick Fleet Vehicles to keep them, or remove them there first.'); return; }
    const mine = new Set();
    for (const c of t.cars) {
      if (!plate(c.no)) { bad('Type the vehicle number, or remove the vehicle.', c.el, 'no'); return; }
      const other = vOwners.find((x) => (!was || x.id !== was.id) && voTree(x).cars.some((y) => plate(y.no) === plate(c.no)));
      if (other || mine.has(plate(c.no))) { bad(other ? `Vehicle ${c.no} is already saved under ${other.name}.` : `Vehicle ${c.no} is in this form twice.`, c.el, 'no'); return; } mine.add(plate(c.no));
    }
    const od = !tv && $('vo_od').checked, twice = od && t.drivers.find((x) => same(x.name) === same(t.name)); if (twice) { bad('The owner is ticked as the driver, and is also in the drivers below with other details. Remove that driver, or take the tick away.', twice.el); return; }
    const noName = t.drivers.find((x) => !x.name); if (noName) { bad('Type the name of the driver, or remove the driver.', noName.el); return; }
    const now = was && vOwners.find((x) => x.id === was.id); if (was && (!now || now.at !== was.at)) { bad(`Someone else ${now ? 'changed' : 'deleted'} this owner while you were typing. Press Cancel${now ? ', then Edit again' : ''}.`); return; }
    const ms = String(Date.now()), rec = { ...voFlat(t), ...(tv ? { tv: '1' } : {}), ...(od ? { od: '1', ...(vpOk($('vo_odb').firstChild.dataset.pic) ? { odp: $('vo_odb').firstChild.dataset.pic } : {}) } : {}), at: ms, by: me, made: (was && was.made) || ms, madeBy: (was && was.madeBy) || me }, id = was ? was.id : F.push(at('lists/vehicleOwners')).key;
    $('vo_go').disabled = true; say('vo_err', 'Saving...');
    const up = { ['lists/vehicleOwners/' + id]: rec }, kept = voPics(rec); if (now && gdOn) voPics(now).forEach((k) => { if (!kept.includes(k)) up['guideFiles/' + k] = null; }); kept.forEach((k) => { if (vpNew.has(k)) up['guideFiles/' + k] = { photo: vpNew.get(k) }; });
    try { await send(() => F.update(F.ref(db, home), up)); } catch (x) { if ($('vo_err')) { say('vo_err', why(x), true); $('vo_go').disabled = false; } return; }
    if (view !== 'qw') return; dirty = false; closeVo(); voOpen.add(id); drawVo(); say('vo_msg', `${rec.name} is saved.`); scrollTo(0, 0);
  };

  /* ---------- restaurant and activity registration: one page for both, rgK is the open one ---------- */
  const RG = { res: { list: 'restaurants', one: 'restaurant', cat: 'Restaurants' }, act: { list: 'activities', one: 'activity', cat: 'Activities' } }, RGT = { name: 'Name', short: 'Short name', place: 'Location', phone: 'Phone number' };
  let rgK = 'res', rgEd = null, rgSure = '';
  const rgNow = () => regL[RG[rgK].list] || [];
  function openRg(k) { rgK = k; tourForm(false); say('tmsg', ''); closeRg(); $('rg_q').value = ''; show('qs'); drawRg(); scrollTo(0, 0); }
  function closeRg() { rgEd = null; rgSure = ''; $('rg_b').textContent = ''; $('rg_f').classList.add('hide'); say('rg_err', ''); say('rg_msg', ''); }
  function editRg(was = null) {
    if (!canOps() || staffOn !== true) return; closeRg(); rgEd = { was }; const b = (k, n, more) => voBox(k, RGT[k], was && was[k], n, more);
    $('rg_b').innerHTML = `<div class="g2">${b('name', 200)}${b('short', 60)}</div><div class="g2">${b('place', 300)}${b('phone', 100, 'type="tel"')}</div>${voBank(bankIn(was || {}, ''))}`;
    $('rg_go').textContent = was ? 'Save changes' : 'Save'; $('rg_go').disabled = false; $('rg_f').classList.remove('hide'); dirty = false; drawRg(); scrollTo(0, 0); $('rg_b').querySelector('input').focus();
  }
  function drawRg() {
    if (view !== 'qs') return; const R = RG[rgK], all = rgNow(), q = same($('rg_q').value), see = (x) => [x.place, x.phone, anyBank(bankIn(x, '')) && 'Bank: ' + bankLine(bankIn(x, ''))].filter(Boolean);
    $('rg_h').textContent = REGS[rgK]; $('rg_new').textContent = 'New ' + R.one; $('rg_top').classList.toggle('hide', !canOps() || staffOn !== true || !!rgEd); $('rg_q').classList.toggle('hide', !all.length);
    $('rg_l').innerHTML = all.filter((x) => !q || same([x.name, x.short, ...see(x)].join(' ')).includes(q)).map((x) => `<div class="ho"><div><strong>${esc(x.name)}${x.short ? ` (${esc(x.short)})` : ''}</strong><br><small>${see(x).map(esc).join('<br>') || 'No details saved yet.'}</small></div>${canOps() ? `<div class="row"><button type="button" data-e="${esc(x.id)}">Edit</button>${canRun() ? `<button type="button" class="d" data-d="${esc(x.id)}">${rgSure === x.id ? 'Sure?' : 'Delete'}</button>` : ''}</div>` : ''}</div>`).join('') || `<small style="color:var(--mu)">${staffOn === null ? 'Loading...' : all.length ? 'No matches.' : `No ${R.list} saved yet.`}</small>`;
  }
  $('rg_new').onclick = () => editRg(); $('rg_q').oninput = drawRg; $('rg_back').onclick = () => { if (leaveForm()) show('lw'); }; $('rg_x').onclick = () => { if (leaveForm()) { closeRg(); drawRg(); } };
  $('rg_f').oninput = () => { dirty = true; say('rg_err', ''); };
  $('rg_l').onclick = async (e) => {
    const b = e.target.closest('[data-e],[data-d]'); if (!b) return; const { e: ed, d: id } = b.dataset;
    if (ed) { if (leaveForm()) editRg(rgNow().find((x) => x.id === ed)); return; }
    if (rgSure !== id) { rgSure = id; drawRg(); setTimeout(() => { if (rgSure === id) { rgSure = ''; drawRg(); } }, 4000); return; }
    rgSure = ''; const x = rgNow().find((y) => y.id === id); if (!canRun() || !x) return;
    try { await send(() => F.remove(at(`lists/${RG[rgK].list}/${id}`))); if (rgEd && rgEd.was && rgEd.was.id === id) { dirty = false; closeRg(); } say('rg_msg', `${x.name} is deleted.`); } catch (y) { say('rg_msg', why(y), true); } drawRg();
  };
  $('rg_f').onsubmit = async (e) => {
    e.preventDefault(); if (!rgEd || !canOps() || $('rg_go').disabled) return; const ed = rgEd, { was } = ed, R = RG[rgK], o = bankRead($('rg_b')), bad = (m, f) => { say('rg_err', m, true); if (f) $('rg_b').querySelector('input').focus(); };
    Object.keys(RGT).forEach((k) => { const x = $('rg_b').querySelector(`[data-k=${k}]`), v = cut(x.value, x.maxLength).replace(/\s+/g, ' '); if (v) o[k] = v; });
    if (!o.name) { bad(`Type the name of the ${R.one}.`, 1); return; } if (rgNow().some((x) => same(x.name) === same(o.name) && (!was || x.id !== was.id))) { bad(`${o.name} is already in the list. Press Cancel, then Edit beside that name.`, 1); return; }
    const now = was && rgNow().find((x) => x.id === was.id); if (was && (!now || now.at !== was.at)) { bad(`Someone else ${now ? 'changed' : 'deleted'} this ${R.one} while you were typing. Press Cancel${now ? ', then Edit again' : ''}.`); return; }
    const ms = String(Date.now()), id = was ? was.id : F.push(at('lists/' + R.list)).key; $('rg_go').disabled = true; say('rg_err', 'Saving...');
    try { await send(() => F.set(at(`lists/${R.list}/${id}`), { ...o, at: ms, by: me, made: (was && was.made) || ms, madeBy: (was && was.madeBy) || me })); } catch (x) { if (rgEd === ed) { say('rg_err', why(x), true); $('rg_go').disabled = false; } return; }
    if (view !== 'qs' || rgEd !== ed) return; dirty = false; closeRg(); drawRg(); say('rg_msg', `${o.name} is saved.`); scrollTo(0, 0);
  };

  /* ---------- guide registration ---------- */
  /* The words of a guide are in lists/guides. The two pictures are in guideFiles and are fetched only when that guide is opened, so the app stays quick for everyone.
     gdOn: whether the database has the rules for the pictures. gdNew: pictures chosen in the form, '' when one is taken away. */
  let guides = [], gdEd = null, gdOn = null, gdNew = {}, gdSure = '', gdRead = 0, gdT;
  const gdOpen = new Set(), gdGot = new Map(), PIC = { p: 'photo', l: 'licence' }, GF = { name: 200, short: 60, langs: 300, phone: 100, lic: 100, exp: 10 };
  const okFiles = (f) => Object.fromEntries([['photo', /^data:image\/jpeg;base64,[\w+/=]+$/, 4e5], ['licence', /^data:(image\/jpeg|application\/pdf);base64,[\w+/=]+$/, 21e5]].filter(([k, re, n]) => f && typeof f[k] === 'string' && f[k].length <= n && re.test(f[k])).map(([k]) => [k, f[k]]));
  async function tryGd() {
    clearTimeout(gdT); try { await F.get(at('guideFiles/check')); gdOn = true; } catch (x) { if (denied(x)) gdOn = false; }
    if (view !== 'qg' && view !== 'qw') return; if (!gdOn) gdT = setTimeout(tryGd, 5000); drawGd(); drawVo();
  }
  /* A picture is made small enough to open quickly, but a licence stays readable. */
  async function readPic(file, side, most) {
    if (file.type === 'application/pdf') { if (most < 1e6) throw new Error('Choose a picture, not a PDF.'); if (file.size > 15e5) throw new Error('This PDF is too big. It can be 1.5 MB at most. A photo of the licence works too.'); return new Promise((yes, no) => { const r = new FileReader(); r.onload = () => yes(String(r.result).replace(/^data:[^,]*/, 'data:application/pdf;base64')); r.onerror = () => no(new Error('This file could not be opened.')); r.readAsDataURL(file); }); }
    const url = URL.createObjectURL(file), img = new Image();
    try {
      await new Promise((yes, no) => { img.onload = yes; img.onerror = no; img.src = url; });
      const c = document.createElement('canvas'), w = img.naturalWidth || 300, h = img.naturalHeight || 300;
      for (let k = Math.min(1, side / Math.max(w, h)); ; k *= 0.8) { c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k)); const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height); const d = c.toDataURL('image/jpeg', 0.85); if (d.length <= most) return d; }
    } catch (e) { throw new Error('This picture could not be opened. Use a JPG or PNG picture.'); } finally { URL.revokeObjectURL(url); }
  }
  /* Opened in a new tab from a copy in memory, because browsers do not open a data address. */
  const seePic = (d) => { const [head, b] = d.split(','), t = atob(b), u = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) u[i] = t.charCodeAt(i); const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([u], { type: /pdf/.test(head) ? 'application/pdf' : 'image/jpeg' })); a.target = '_blank'; a.rel = 'noopener'; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 6e4); };
  async function getPics(g) { const had = gdGot.get(g.id); if (had && had.at === g.at) return had.f; const f = okFiles((await F.get(at('guideFiles/' + g.id))).val()); gdGot.set(g.id, { at: g.at, f }); return f; }
  const picHtml = (d, what) => (!d ? '' : /^data:application/.test(d) ? '<b>PDF attached</b>' : `<img src="${d}" alt="${what}">`);
  function drawPics() {
    Object.entries(PIC).forEach(([k, f]) => { const d = gdNew[f] !== undefined ? gdNew[f] : gdEd && gdEd.pics ? gdEd.pics[f] || '' : ''; $(`gd_${k}_see`).innerHTML = gdEd && !gdEd.pics && gdNew[f] === undefined && gdEd.was[f] ? 'Loading...' : picHtml(d, f); $(`gd_${k}_x`).classList.toggle('hide', !d); $(`gd_${k}_add`).textContent = d ? 'Change' : k === 'p' ? 'Add image' : 'Attach licence copy'; $(`gd_${k}_add`).disabled = gdOn !== true; });
  }
  async function openGd(was = null) {
    if (!canOps() || staffOn !== true) return; closeGd(); const me1 = gdEd = { was, pics: was && (was.photo || was.licence) ? null : {} };
    Object.keys(GF).forEach((k) => { $('gd_' + k).value = (was && was[k]) || ''; }); $('gd_bank').innerHTML = voBank(bankIn(was || {}, '')); $('gd_go').textContent = was ? 'Save changes' : 'Save'; $('gd_go').disabled = false; $('gd_f').classList.remove('hide'); dirty = false; drawPics(); drawGd(); scrollTo(0, 0); $('gd_name').focus();
    if (!me1.pics) { try { me1.pics = await getPics(was); } catch (x) { me1.pics = {}; if (gdEd === me1 && gdOn) say('gd_err', 'The pictures could not be loaded. They stay as they are unless you change them.', true); } if (gdEd === me1) drawPics(); }
  }
  function closeGd() { gdRead += 1; gdEd = null; gdNew = {}; $('gd_bank').textContent = ''; $('gd_f').classList.add('hide'); Object.keys(GF).forEach((k) => { $('gd_' + k).value = ''; }); Object.keys(PIC).forEach((k) => { $(`gd_${k}_see`).textContent = $(`gd_${k}_in`).value = ''; }); say('gd_err', ''); say('gd_msg', ''); if (view !== 'qg') { clearTimeout(gdT); $('gd_q').value = $('gd_note').textContent = ''; gdOpen.clear(); gdGot.clear(); gdSure = ''; } }
  function drawGd() {
    if (view !== 'qg') return; $('gd_top').classList.toggle('hide', !canOps() || staffOn !== true || !!gdEd); $('gd_q').classList.toggle('hide', !guides.length); if (gdEd) drawPics();
    if (gdOn !== false) $('gd_note').textContent = ''; else if (!$('gd_note').firstChild) { $('gd_note').innerHTML = `<div class="note" style="margin-bottom:12px">${fixRules('The image and the licence copy are not switched on yet. Everything else on this page works.')}</div>`; wireRules(); }
    const q = same($('gd_q').value), l = guides.filter((g) => !q || same(Object.keys(GF).map((k) => g[k] || '').join(' ')).includes(q));
    $('gd_l').innerHTML = l.map((g) => { const on = gdOpen.has(g.id), had = gdGot.get(g.id), f = had && had.at === g.at ? had.f : null, old = g.exp && g.exp < today();
      return `<div class="ho"><div class="hbox"><div class="hline"><button type="button" class="hopen" data-o="${esc(g.id)}" aria-expanded="${on}">${esc(g.name)}${g.short ? ` (${esc(g.short)})` : ''}</button><span class="cts">${g.langs ? `<span>${esc(g.langs)}</span>` : ''}${old ? '<span class="bad">Licence expired</span>' : ''}</span></div>${on ? `<div class="hinfo"><small>${[g.phone && 'Phone: ' + esc(g.phone), g.lic && 'Licence number: ' + esc(g.lic), g.exp && `<span class="${old ? 'bad' : ''}">Expiry date: ${esc(fd(g.exp))}</span>`, anyBank(bankIn(g, '')) && 'Bank: ' + esc(bankLine(bankIn(g, '')))].filter(Boolean).join('<br>') || (g.photo || g.licence ? '' : 'No details saved yet.')}</small>${g.photo || g.licence ? `<div class="gds">${!f ? (gdOn === false ? '' : '<small>Loading the pictures...</small>') : picHtml(f.photo, 'Image of ' + esc(g.name))}</div>${f && f.licence ? `<button type="button" data-v="${esc(g.id)}">Open licence copy</button>` : ''}` : ''}</div>` : ''}</div>${canOps() ? `<div class="row"><button type="button" data-e="${esc(g.id)}">Edit</button>${canRun() ? `<button type="button" class="d" data-d="${esc(g.id)}">${gdSure === g.id ? 'Sure?' : 'Delete'}</button>` : ''}</div>` : ''}</div>`; }).join('') || `<small style="color:var(--mu)">${staffOn === null ? 'Loading...' : guides.length ? 'No matches.' : 'No guides saved yet.'}</small>`;
    guides.filter((g) => gdOpen.has(g.id) && (g.photo || g.licence) && gdOn && !(gdGot.get(g.id) || {}).asked && (gdGot.get(g.id) || {}).at !== g.at).forEach((g) => { gdGot.set(g.id, { asked: true }); getPics(g).then(drawGd, () => { gdGot.set(g.id, { at: g.at, f: {} }); say('gd_msg', 'The pictures could not be loaded. Close this guide and try again later.', true); drawGd(); }); });
  }
  Object.entries(PIC).forEach(([k, f]) => {
    $(`gd_${k}_add`).onclick = () => $(`gd_${k}_in`).click(); $(`gd_${k}_x`).onclick = () => { gdNew[f] = ''; dirty = true; drawPics(); };
    $(`gd_${k}_in`).onchange = async function () { const x = this.files[0], ed = gdEd, n = ++gdRead; if (!x || !ed) return; say('gd_err', 'Opening the file...'); try { const d = await readPic(x, k === 'p' ? 600 : 1800, k === 'p' ? 4e5 : 21e5); if (gdEd !== ed) return; gdNew[f] = d; dirty = true; say('gd_err', ''); drawPics(); } catch (y) { if (gdEd === ed) say('gd_err', y.message, true); } finally { if (n === gdRead) this.value = ''; } };
  });
  $('gd_new').onclick = () => openGd(); $('gd_q').oninput = drawGd; $('gd_back').onclick = () => { if (leaveForm()) show('lw'); }; $('gd_x').onclick = () => { if (leaveForm()) { closeGd(); drawGd(); } };
  $('gd_f').oninput = () => { dirty = true; say('gd_err', ''); };
  $('gd_l').onclick = async (e) => {
    const b = e.target.closest('[data-o],[data-e],[data-d],[data-v]'); if (!b) return; const { o: op, e: ed, d: id, v: see } = b.dataset;
    if (see) { seePic(gdGot.get(see).f.licence); return; }
    if (op) { if (gdOpen.has(op)) { gdOpen.delete(op); const h = gdGot.get(op); if (h && !h.asked && !Object.keys(h.f).length) gdGot.delete(op); } else gdOpen.add(op); drawGd(); const x = [...$('gd_l').querySelectorAll('[data-o]')].find((y) => y.dataset.o === op); if (x) x.focus(); return; }
    if (ed) { if (leaveForm()) openGd(guides.find((x) => x.id === ed)); return; }
    if (gdSure !== id) { gdSure = id; drawGd(); setTimeout(() => { if (gdSure === id) { gdSure = ''; drawGd(); } }, 4000); return; }
    gdSure = ''; const g = guides.find((x) => x.id === id); if (!canRun() || !g) return;
    try { await send(() => F.update(F.ref(db, home), { ['lists/guides/' + id]: null, ...(gdOn ? { ['guideFiles/' + id]: null } : {}) })); if (gdEd && gdEd.was && gdEd.was.id === id) { dirty = false; closeGd(); } say('gd_msg', `${g.name} is deleted.`); } catch (x) { say('gd_msg', why(x), true); } drawGd();
  };
  $('gd_f').onsubmit = async (e) => {
    e.preventDefault(); if (!gdEd || !canOps() || $('gd_go').disabled) return; const ed = gdEd, { was } = ed, o = {}, bad = (m, k) => { say('gd_err', m, true); if (k) $('gd_' + k).focus(); };
    Object.entries(GF).forEach(([k, n]) => { const v = cut($('gd_' + k).value, n).replace(/\s+/g, ' '); if (v) o[k] = v; }); Object.assign(o, bankRead($('gd_bank')));
    if (!o.name) { bad('Type the name of the guide.', 'name'); return; } if ($('gd_exp').validity.badInput) { bad('The expiry date is not complete.', 'exp'); return; }
    const other = (f) => guides.find((x) => (!was || x.id !== was.id) && f(x)); if (other((x) => same(x.name) === same(o.name))) { bad(`${o.name} is already in the list. Press Cancel, then Edit beside that name.`, 'name'); return; }
    const twin = o.lic && other((x) => plate(x.lic) && plate(x.lic) === plate(o.lic)); if (twin) { bad(`This licence number is already saved for ${twin.name}.`, 'lic'); return; }
    const now = was && guides.find((x) => x.id === was.id); if (was && (!now || now.at !== was.at)) { bad(`Someone else ${now ? 'changed' : 'deleted'} this guide while you were typing. Press Cancel${now ? ', then Edit again' : ''}.`); return; }
    const ms = String(Date.now()), id = was ? was.id : F.push(at('lists/guides')).key, up = {}; Object.values(PIC).forEach((f) => { const d = gdNew[f]; if (d !== undefined) up[`guideFiles/${id}/${f}`] = d || null; if (d !== undefined ? d : was && was[f]) o[f] = '1'; });
    const rec = { ...o, at: ms, by: me, made: (was && was.made) || ms, madeBy: (was && was.madeBy) || me }; up['lists/guides/' + id] = rec;
    $('gd_go').disabled = true; say('gd_err', 'Saving...');
    try { await send(() => F.update(F.ref(db, home), up)); } catch (x) { if (gdEd === ed) { say('gd_err', why(x), true); $('gd_go').disabled = false; } return; }
    if (view !== 'qg' || gdEd !== ed) return; dirty = false; closeGd(); gdOpen.add(id); drawGd(); say('gd_msg', `${rec.name} is saved.`); scrollTo(0, 0);
  };
  $('j_back').onclick = () => show('lw');
  $('t_res').onclick = $('t_ops').onclick = $('t_pay').onclick = (e) => { const was = tab; tab = { t_pay: 'pay', t_ops: 'ops' }[e.target.id] || 'res'; if (was !== tab) { tourForm(false); say('tmsg', ''); } $('q').value = ''; $('opw').dataset.k = ''; showOnly(); clearLf(); bar(); render(); };
  function renderPay() {
    if (!payments) { $('list').innerHTML = '<small style="color:var(--mu)">Loading...</small>'; return; }
    const q = $('q').value.toLowerCase().trim(), f = sifted(payments), rows = f.rows.filter((p) => !q || [p.payTo, shortOf(p.payTo), p.guest, p.tourNo, p.no, bookOf(p), coName(p.co), p.resNo, p.kind === 'other' ? 'other payment' : '', p.cancelled ? 'cancelled' : ''].join(' ').toLowerCase().includes(q)).sort(inOrder((p) => p.payTo)); lfSay(f, rows.length);
    $('list').innerHTML = rows.length ? rows.map((p) => `<div class="b" role="button" tabindex="0" data-id="${esc(p.id)}"><strong><span class="l1">${esc(p.payTo)}</span><span class="dt"> · </span><span class="l2">${esc(p.cur)} ${PV.money(PV.full(p))}</span>${p.cancelled ? '<span class="cx">Cancelled</span>' : p.sent ? '<span class="cx ok">In bank file</span>' : ''}</strong><div><small><span class="vn">${esc(payNoOf(p))}</span><span class="dt"> · </span>${[p.kind === 'other' && 'Other payment', p.guest, p.tourNo, fd(p.date)].filter(Boolean).map(esc).join(' · ')}</small></div></div>`).join('')
      : `<small style="color:var(--mu)">${payments.length ? 'No matches.' : 'No payment vouchers yet.' + (canPay() ? ' Tap + New.' : '')}</small>`;
  }
  const lineList = () => [...$('lines').children].map((d) => { const [a, b] = d.querySelectorAll('input'), c = d.querySelector('.ec').value, m = lineNoms().find((x) => x.id === d.querySelector('.nm').value); return { ...(m ? { n: m.code, nd: m.name } : {}), ...(c ? { c } : {}), d: a.value.trim(), a: b.value.trim() }; });
  /* Expense codes: these four are always there, the others are saved for everyone under expenseCodes. */
  const CODES = { TE: 'Tour Expense', FA: 'Fuel Advance', FS: 'Final Settlement', GF: 'Guide Fees' };
  let expCodes = null, xLine = null, xSure = '';
  const codes = () => ({ ...(expCodes || {}), ...CODES });
  const codeOpts = (now) => { const c = codes(); return '<option value="">Code</option>' + [...Object.keys(CODES), ...Object.keys(c).filter((k) => !CODES[k]).sort(), ...(now && !c[now] ? [now] : [])].map((k) => `<option value="${esc(k)}"${k === now ? ' selected' : ''}>${esc(k)}${c[k] ? ' - ' + esc(c[k]) : ''}</option>`).join('') + '<option value="*">Other (add a code)</option>'; };
  /* Each line can have a nominal code, chosen by its description. The voucher keeps its own copy of both, so changing the list later does not change it. */
  const lineNoms = () => (coPick === 'dmc' ? dmcNoms : noms);
  const nomOpts = (id) => `<option value="">${lineNoms().length ? 'Nominal code' : `No ${coPick === 'dmc' ? 'DMC ' : ''}nominal codes saved yet`}</option>` + lineNoms().map((x) => `<option value="${esc(x.id)}"${x.id === id ? ' selected' : ''}>${esc(nomTextOf(x))}</option>`).join('');
  function drawNomSel() { $('lines').querySelectorAll('.nm').forEach((s) => { s.innerHTML = nomOpts(s.value); }); }
  const nomLine = (l) => (l.n ? [l.n, l.nd].filter(Boolean).join(' - ') : ''), nomsIn = (p) => [...new Set((p.lines || []).map(nomLine).filter(Boolean))].join(', ');
  function drawCodes() {
    $('lines').querySelectorAll('.ec').forEach((s) => { if (s !== document.activeElement) s.innerHTML = codeOpts(s.value); });
    const mine = Object.keys(expCodes || {}).filter((k) => !CODES[k]).sort();
    $('x_list').innerHTML = !mine.length ? '' : '<div class="m" style="margin-top:12px">Codes added before</div>' + mine.map((k) => `<div class="xr"><span><b>${esc(k)}</b> - ${esc(expCodes[k])}</span>${canRun() ? `<button type="button" data-x="${esc(k)}">${xSure === k ? 'Press again to delete' : 'Delete'}</button>` : ''}</div>`).join('');
  }
  function codeBox(line) { xLine = line; xSure = ''; $('x_code').value = $('x_desc').value = ''; say('x_msg', ''); $('xc').classList.toggle('hide', !line); if (line) { drawCodes(); $('x_code').focus(); } }
  function useCode(d, k) { const s = d.querySelector('.ec'); s.innerHTML = codeOpts(k); s.value = s.dataset.was = k; d.querySelector('input').value = codes()[k] || ''; dirty = true; drawTotal(); }
  async function addCode() {
    if ($('x_go').disabled) return;
    const k = $('x_code').value.trim().toUpperCase(), d = $('x_desc').value.trim(), line = xLine;
    if (!/^[A-Z0-9-]{1,10}$/.test(k)) { say('x_msg', 'Type a code of 1 to 10 letters or numbers, without spaces.', true); return; }
    if (!d) { say('x_msg', 'Type the description.', true); return; }
    if (codes()[k]) { say('x_msg', `${k} is already used for ${codes()[k]}. Choose another code.`, true); return; }
    $('x_go').disabled = true; say('x_msg', 'Saving...');
    try { await send(() => F.set(at('expenseCodes/' + k), d)); } catch (e) { say('x_msg', denied(e) ? 'The code could not be saved. The newest database rules may not be published yet.' : why(e), true); return; } finally { $('x_go').disabled = false; }
    expCodes = { ...(expCodes || {}), [k]: d }; if (view !== 'gw' || !line || !line.isConnected) return;
    if (xLine === line) codeBox(null); useCode(line, k); drawCodes(); line.querySelectorAll('input')[1].focus();
  }
  $('x_go').onclick = addCode; $('x_no').onclick = () => codeBox(null);
  $('x_code').onkeydown = $('x_desc').onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); addCode(); } };
  $('x_list').onclick = async (e) => {
    const k = e.target.dataset.x; if (!k) return;
    if (xSure !== k) { xSure = k; drawCodes(); return; }
    xSure = ''; try { await send(() => F.remove(at('expenseCodes/' + k))); say('x_msg', `${k} deleted. Vouchers already made keep it.`); } catch (x) { say('x_msg', why(x), true); } drawCodes();
  };
  /* The Amount box and the lines are one figure: with one line they fill each other in, with more lines the box shows their total. */
  /* A CEFT payment costs LKR 25 at the bank; a payment within the same bank (WIB) is free. Null: not known without the bank code. */
  const CHARGE = 25;
  const chargeNow = () => { const o = ours(), b = bankTyped(); return $('g_how').value !== 'Bank transfer' || !o ? 0 : !/^\d{4}$/.test(digits(b.bankCode)) ? null : BF.kind(o, b) === 'CEFT' ? CHARGE : 0; };
  function drawTotal() {
    const l = lineList(), p = { lines: l, cur: $('g_cur').value, rate: $('g_rate').value }, t = PV.total(p), home = p.cur === 'LKR', r = PV.lkr(p);
    $('gclash').textContent = '';
    const fee = chargeNow(); p.charge = fee || 0;
    $('g_tot').innerHTML = (fee ? `<div style="font-weight:400">Bank charges (CEFT): LKR ${PV.money(PV.charge(p))}</div>` : fee === null ? '<div style="font-weight:400;color:var(--mu)">Type the bank code below, so the CEFT bank charges (LKR 25) can be added when they apply.</div>' : '') + `Total: ${esc(p.cur)} ${PV.money(PV.full(p))}` + (fee && !home && t && r !== null ? `<br>Total in LKR: ${PV.money(PV.paid(p))}` : '');
    $('g_amt').readOnly = l.length > 1;
    if (l.length > 1 || document.activeElement !== $('g_amt')) $('g_amt').value = t ? (t / 100).toFixed(2) : '';
    $('g_ratebox').classList.toggle('hide', home); $('g_rate').disabled = home; $('g_lkrbox').style.gridColumn = home ? '1/-1' : '';
    $('g_lkr').value = t && r !== null ? PV.money(r) : ''; $('g_lkr').placeholder = t && r === null ? 'Type the exchange rate' : '';
  }
  $('g_amt').oninput = () => { if (!$('lines').children.length) addLine({}); if ($('lines').children.length === 1) $('lines').querySelectorAll('input')[1].value = $('g_amt').value; };
  /* A rate belongs to one currency, so it is never kept for another. */
  $('g_cur').oninput = () => { $('g_rate').value = ''; };
  function addLine(l) {
    const d = document.createElement('div'); d.className = 'lr';
    d.innerHTML = `<select class="nm" aria-label="Nominal code">${nomOpts('')}</select><select class="ec" aria-label="Expense code">${codeOpts(l.c)}</select><input maxlength="300" placeholder="Description" aria-label="Description" value="${esc(l.d)}"><input type="number" min="0" step="0.01" inputmode="decimal" placeholder="Amount" aria-label="Amount" value="${esc(l.a)}"><button type="button" aria-label="Remove line">✕</button>`;
    d.querySelector('.nm').onchange = () => { dirty = true; };
    picker(d.querySelector('.nm')); picker(d.querySelector('.ec'));
    const s = d.querySelector('.ec'); s.dataset.was = s.value;
    s.onchange = () => { if (s.value === '*') { s.value = s.dataset.was; codeBox(d); return; } if (xLine === d) codeBox(null); const old = codes()[s.dataset.was]; if (s.value) useCode(d, s.value); else { const i = d.querySelector('input'); if (i.value === old) i.value = ''; s.dataset.was = ''; } };
    d.lastChild.onclick = () => { if (xLine === d) codeBox(null); d.remove(); dirty = true; drawTotal(); }; $('lines').append(d);
  }
  /* Pay to: first the category, which is Hotels or one of the suppliers' categories, then a saved name from it. Nothing is chosen at the start. */
  const INNS = 'Hotels', resOf = () => (bookings || []).find((b) => $('g_res').value && vno(b) === $('g_res').value);
  const shortOf = (n) => (named(suppliers, n) || {}).short || '';
  const payee = () => $('g_to').value, toCat = () => $('g_tcat').value;
  const inCat = (c) => (c === INNS ? hotels : ((own) => [...own, ...regPay(c).filter((r) => !named(own, r.name))])(suppliers.filter((h) => catOf(h) === c))).slice().sort((a, b) => a.name.localeCompare(b.name));
  /* What is chosen stays, also when the lists change meanwhile or a booking's hotel is not in the hotel list. */
  function drawTo(c = toCat(), n = payee()) {
    const opt = (v, t = v) => `<option value="${esc(v)}">${esc(t)}</option>`, l = c ? inCat(c) : [];
    $('g_tcat').innerHTML = opt('', 'Choose the category...') + [INNS, ...cats(), ...(c === NOCAT || inCat(NOCAT).length ? [NOCAT] : [])].map((x) => opt(x)).join(''); $('g_tcat').value = c;
    $('g_to').innerHTML = opt('', !c ? 'Choose the category first' : l.length || n ? 'Choose the name...' : 'No names in this category') + (n && !l.some((h) => h.name === n) ? opt(n) : '') + l.map((h) => opt(h.name, h.name + (c !== INNS && h.short ? ` (${h.short})` : ''))).join(''); $('g_to').value = n; $('g_to').disabled = !c;
    /* Other: the name is typed. The list behind it holds the same name, so the rest of the form works alike. */
    const free = c === 'Other', s = free && (named(suppliers, n) || regOf(n)); $('g_to').classList.toggle('hide', free); $('g_tonb').classList.toggle('hide', !free); $('g_tol1').htmlFor = free ? 'g_ton' : 'g_to'; if (!free) shutTo();
    if (toName($('g_ton').value) !== n) $('g_ton').value = n;
    if (free) say('g_tom', !n ? 'Type the name here, and the bank details in the boxes below.' : !s ? 'New name. Type the bank details in the boxes below. When you save the voucher, you are asked if you want to keep them in Suppliers.' : catOf(s) !== c ? `${s.name} is already saved in ${catOf(s)}.` : '');
    else say('g_tom', c && !l.length && !n ? `Nothing is saved here yet. Add it on the ${c === INNS ? 'Hotels' : 'Suppliers'} page first.` : '');
  }
  /* A typed name keeps its saved spelling, and a short name stands for the full one. */
  const toName = (v) => { const t = cut(String(v || '').replace(/\s+/g, ' '), 200), s = named(suppliers, t) || suppliers.find((h) => t && h.short && same(h.short) === same(t)), p = !s && t && (payments || []).find((x) => same(x.payTo) === same(t)); const r = !s && regOf(t); return s ? s.name : r ? r.name : p ? p.payTo : t; };
  function typedTo(v) { shutTo(); if (toCat() !== 'Other') return; $('g_ton').value = toName(v); drawTo('Other', $('g_ton').value); fillBank(); drawBank(); }
  const toBox = combo($('g_ton'), $('g_tol'), 'g_to', () => inCat('Other').map((h) => h.name), (n) => { if (n) dirty = true; typedTo(n ?? $('g_ton').value); }, '', shortOf), shutTo = toBox.shut;
  $('g_ton').addEventListener('input', () => { hotelTo = ''; drawTo('Other', toName($('g_ton').value)); });
  $('g_ton').onblur = () => typedTo($('g_ton').value);
  /* A hotel, for a reservation voucher; or nobody. */
  const setHotel = (v) => drawTo(v ? INNS : '', v ? (named(hotels, v) || { name: v }).name : '');
  /* The reservation vouchers of the tour number that is typed. */
  function setRes(v) {
    const k = tourKey($('g_tno').value), l = (bookings || []).filter((b) => k && tourKey(b.tourNo) === k && vno(b));
    $('g_res').innerHTML = `<option value="">${l.length ? 'Choose...' : 'No hotel booking for this tour number'}</option>` + (v && !l.some((b) => vno(b) === v) ? `<option value="${esc(v)}">${esc(v)}</option>` : '') + l.map((b) => `<option value="${esc(vno(b))}">${esc(vno(b) + ' · ' + b.hotel + (b.type === 'Cancellation' ? ' · Cancelled' : ''))}</option>`).join('');
    $('g_res').value = v || ''; return l;
  }
  /* What was already paid for the tour number that is typed, so nothing is paid twice by mistake. */
  function drawPrev() {
    const k = tourKey($('g_tno').value), l = (payments || []).filter((p) => k && tourKey(p.tourNo) === k && !p.cancelled).sort((a, b) => (a.created || 0) - (b.created || 0));
    $('g_prev').innerHTML = l.length ? `<div class="note"><b>${many(l.length, 'other payment')} for this tour number</b>${l.map((p) => `<div>${[payNoOf(p), p.payTo, p.cur + ' ' + PV.money(PV.full(p)), fd(p.date)].filter(Boolean).map(esc).join(' · ')}</div>`).join('')}</div>` : '';
  }
  const drawPayPicks = () => { drawPrev(); drawTo(); toBox.redraw(); setRes($('g_res').value); drawBank(); };
  /* Bank details belong to whoever is paid. The voucher stores them as one text, with a line for each box. */
  const BOX = { accName: 'g_accName', accNo: 'g_accNo', bank: 'g_bankn', bankCode: 'g_bankCode', branch: 'g_branch', branchCode: 'g_branchCode' };
  let bankFor = '', bankAuto = '';
  const bankTyped = () => Object.fromEntries(bankKeys.map((k) => [k, $(BOX[k]).value.trim()]));
  const bankText = (o, more) => [...bankKeys.filter((k) => o[k]).map((k) => BANK[k] + ': ' + o[k]), more].filter(Boolean).join('\n');
  const bankNow = () => bankText(bankTyped(), $('g_bank').value.trim());
  function parseBank(text) {
    const o = {}, more = [];
    String(text || '').split('\n').forEach((l) => { const k = bankKeys.find((x) => o[x] === undefined && l.startsWith(BANK[x] + ': ')); if (k) o[k] = l.slice(BANK[k].length + 2).trim(); else more.push(l); });
    return { o, more };
  }
  function setBank(text) {
    const { o, more } = parseBank(text);
    bankKeys.forEach((k) => { $(BOX[k]).value = o[k] || ''; }); $('g_bank').value = more.join('\n').trim();
    bankFor = same(payee()); bankAuto = bankNow();
  }
  const named = (l, name) => l.find((h) => name && same(h.name) === same(name));
  /* For a name in both lists, the chosen category says which one is paid. */
  const forHotel = () => toCat() === INNS;
  const lists = (name) => {
    const s = named(suppliers, name); if (forHotel()) return [named(hotels, name), s];
    const r = regOf(name, toCat()); return r && r.cat === toCat() && !(s && catOf(s) === toCat()) ? [r, s] : [s, r];
  };
  /* Where the bank details of this name are kept: the hotel list, or else the suppliers. */
  const keeper = (name) => { const s = named(suppliers, name), h = forHotel() ? named(hotels, name) : null; return h && canHotel() && bankOn ? { at: 'hotels/', h } : s && (forHotel() || lists(name)[0] === s) ? { at: 'suppliers/', h: s } : null; };
  /* From the hotel or supplier list, or else from the last payment to the same name, such as a transport company. */
  function savedBank(name) {
    const h = lists(name).find(hasBank); if (h) return bankText(accountsOf(h)[0]);
    const p = (payments || []).filter((x) => name && same(x.payTo) === same(name) && x.bank && !x.cancelled).sort((a, b) => (b.created || 0) - (a.created || 0))[0];
    return p ? p.bank : '';
  }
  /* Typed under Other and not saved yet. Correcting the spelling of such a name keeps the bank details typed for it. */
  const isNew = (n) => supOn === true && toCat() === 'Other' && !!n && !named(suppliers, n) && !regOf(n);
  /* Another payee gets their own details, so one hotel's account number is never left for another. */
  function fillBank() {
    if (same(payee()) === bankFor) return;
    const known = savedBank(payee()), kept = bankNow() !== bankAuto && (!bankFor || (!known && isNew(payee()) && isNew(bankFor)));
    if (kept) bankFor = same(payee()); else setBank(known);
    drawBank();
  }
  /* After another reservation voucher: a name in both lists may now be the other one. Details that someone typed stay. */
  function refill() { const n = payee(); if (named(hotels, n) && named(suppliers, n) && bankNow() === bankAuto) bankFor = ''; fillBank(); }
  /* What saving the voucher does to the saved accounts: '' nothing, 'add' fills in what is missing, 'ask' would change what is there, 'more' would be another account. */
  const digits = (v) => String(v || '').replace(/[\s-]/g, '').toLowerCase();
  function bankPlan() {
    const kp = keeper(payee()), o = bankTyped(), l = kp ? accountsOf(kp.h) : [];
    if (!kp || !anyBank(o)) return { how: '' };
    const to = (a) => ({ ...kp, slot: a.slot, how: !bankKeys.some((k) => o[k] && o[k] !== a[k]) ? '' : bankKeys.some((k) => o[k] && a[k] && o[k] !== a[k]) ? 'ask' : 'add' });
    if (!l.length) return { ...kp, slot: 1, how: 'add' };
    const hit = o.accNo && l.find((a) => digits(a.accNo) === digits(o.accNo)); if (hit) return to(hit);
    if (!o.accNo) return l.length === 1 ? to(l[0]) : { how: '' };
    const gap = l.find((a) => !a.accNo && to(a).how === 'add'); if (gap) return to(gap);
    const slot = Array.from({ length: MOST }, (_, n) => n + 1).find((n) => !l.some((a) => a.slot === n));
    return slot ? { ...kp, slot, how: 'more' } : { how: '' };
  }
  function drawBank() {
    const { how } = bankPlan(), tick = how === 'ask' || how === 'more';
    $('g_btick').classList.toggle('hide', !tick); if (!tick) $('g_bup').checked = false;
    $('g_btick').querySelector('span').textContent = how === 'ask' ? `These differ from the bank details saved for ${payee()}. Tick to change the saved ones too.` : how === 'more' ? `This bank account is not saved for ${payee()}. Tick to save it as another account.` : '';
    say('g_bmsg', how === 'add' ? `These bank details will also be saved for ${payee()}.` : '');
    /* Which account, when there are several. */
    const l = payAccounts(), o = bankTyped();
    $('g_abox').classList.toggle('hide', l.length < 2);
    $('g_acct').innerHTML = l.length < 2 ? '' : l.map((a) => `<option value="${a.slot}">${esc([a.bank, a.accNo, a.accName, a.branch].filter(Boolean).join(' · '))}</option>`).join('') + '<option value="">Other (type it)</option>';
    const now = l.find((a) => bankKeys.every((k) => a[k] === o[k])); $('g_acct').value = now ? now.slot : '';
  }
  const payAccounts = () => { const h = lists(payee()).find(hasBank); return h ? accountsOf(h) : []; };
  /* On input, not change: the form redraws this list on every input, after this. */
  $('g_acct').oninput = () => { const a = payAccounts().find((x) => String(x.slot) === $('g_acct').value); setBank(a ? bankText(a) : ''); drawBank(); if (!a) $('g_accName').focus(); };
  $('g_tcat').oninput = () => { hotelTo = ''; drawTo(toCat(), ''); fillBank(); drawBank(); };
  $('g_to').oninput = () => { hotelTo = ''; fillBank(); drawBank(); };
  /* The hotel is filled in only for a reservation voucher that someone chose, and goes again with that voucher. A name that someone picked stays. */
  let hotelTo = '';
  function hotelIn(b) { if (b) { setHotel(b.hotel); hotelTo = payee(); } else if (hotelTo && payee() === hotelTo) { setHotel(''); hotelTo = ''; } refill(); }
  $('g_res').onchange = () => hotelIn(resOf());
  $('g_tno').addEventListener('input', () => { drawPrev(); const l = setRes(''); hotelIn(null); if (l.length === 1) { setRes(vno(l[0])); refill(); } });
  $('gw').oninput = () => { dirty = true; drawTotal(); drawBank(); };
  $('addline').onclick = () => { addLine({}); dirty = true; drawTotal(); };
  $('gcancel').onclick = () => { if (leaveForm()) { if (payFrom) openV(payFrom); else show('lw'); } };
  /* A tour without a hotel booking, such as transport: only its number and guest are saved. */
  let tourOk = '';
  const tourForm = (on) => { $('tf').classList.toggle('hide', !on); $('tnew').classList.toggle('hide', on); $('tnew').setAttribute('aria-expanded', on); $('t_no').value = $('t_guest').value = tourOk = ''; $('t_go').textContent = 'Save tour no'; };
  $('tnew').onclick = () => { tourForm(true); say('tmsg', ''); $('t_no').focus(); };
  $('t_x').onclick = () => { tourForm(false); say('tmsg', ''); };
  $('tf').oninput = () => { tourOk = ''; $('t_go').textContent = 'Save tour no'; say('tmsg', ''); };
  $('tf').onsubmit = async (e) => {
    e.preventDefault();
    const no = $('t_no').value.trim(), guest = $('t_guest').value.trim(), k = tourKey(no), ask = k + '|' + guest;
    if (!no || !guest || k.length > 300) { say('tmsg', 'Type the tour number and the guest name.', true); return; }
    $('t_go').disabled = true;
    try {
      const had = await findTour(no);
      if ($('t_no').value.trim() !== no || $('t_guest').value.trim() !== guest) return;
      if (had && same(had) !== same(guest) && tourOk !== ask) { tourOk = ask; $('t_go').textContent = 'Yes, change the name'; say('tmsg', `${no} is already saved for ${had}. Change it to ${guest}?`, true); return; }
      await send(() => F.set(at('tours/' + k), guest));
      tourForm(false); $('tmsg').classList.remove('err');
      $('tmsg').innerHTML = `${esc(no)} is saved for ${esc(guest)}. <button type="button" class="lk" id="t_mk">Create its payment voucher</button>`;
      $('t_mk').onclick = () => { say('tmsg', ''); openPay(null, { tourNo: no, guest }); };
    } catch (x) { say('tmsg', why(x), true); } finally { $('t_go').disabled = false; }
  };
  function clearPay() { setKind(''); codeBox(null); $('x_list').textContent = ''; ['g_ob', 'g_oa', 'g_oc'].forEach((i) => { $(i).value = ''; }); $('g_onote').textContent = $('g_own').textContent = ''; Object.values(GM).forEach((i) => { if ($(i).tagName === 'SELECT') { if (i === 'g_res') $(i).textContent = ''; } else $(i).value = ''; }); setHotel(''); $('lines').textContent = $('g_tot').textContent = $('gclash').textContent = $('g_prev').textContent = ''; Object.values(BOX).forEach((i) => { $(i).value = ''; }); $('g_bup').checked = false; $('g_btick').classList.add('hide'); say('g_bmsg', ''); bankFor = bankAuto = ''; newPayTour(); }
  function openPay(from, start) {
    clearPay(); payFrom = from; if (from || (start && start.tourNo)) setKind('tour');
    const money = from && (from.rooms.find((r) => r.cur) || {}).cur, d = { date: today(), cur: 'LKR', method: 'Bank transfer', prepBy: nameOf(me), ...(from ? { tourNo: from.tourNo, guest: from.guest, resNo: vno(from), payTo: from.hotel } : start || {}) };
    Object.keys(GM).forEach((k) => { if (k !== 'payTo' && k !== 'resNo') $(GM[k]).value = d[k] ?? ''; });
    if (money && [...$('g_cur').options].some((o) => o.value === money.toUpperCase())) $('g_cur').value = money.toUpperCase();
    setHotel(d.payTo); hotelTo = payee(); setRes(d.resNo || ''); setBank(savedBank(payee())); drawBank();
    addLine({}); drawTotal(); drawPrev(); ownPick = coPick = ''; drawNomSel(); drawOurs();
    say('gmsg', ''); dirty = false; show('gw'); scrollTo(0, 0);
  }
  /* A saved payment voucher is never changed (the database refuses it too), so everything is shown once more first. */
  function askNew(o) {
    const b = bankTyped();
    $('gclash').innerHTML = `<div class="note"><b>Do you want to save ${esc(o.payTo)} in Suppliers?</b><div style="margin-top:8px">It is saved in the category Other, ${anyBank(b) ? 'with these bank details, so next time they are filled in for you.' : 'without bank details, because none are typed.'}</div>${anyBank(b) ? `<div style="margin-top:8px">${esc(bankLine(b))}</div>` : ''}<div class="row"><button type="button" class="p" id="g_keep">Save</button><button type="button" id="g_nokeep">Don't save</button><button type="button" id="g_no3">Go back and change</button></div></div>`;
    $('g_keep').onclick = () => askSave(o, o.payTo); $('g_nokeep').onclick = () => askSave(o); $('g_no3').onclick = () => { $('gclash').textContent = ''; };
    say('gmsg', ''); $('gclash').scrollIntoView({ block: 'nearest' }); $('g_keep').focus();
  }
  /* keep: the new name that also goes to Suppliers, together with the voucher. */
  function askSave(o, keep = '') {
    const lkr = PV.lkr(o), row = (k, v) => `<div>${k}: <b>${esc(v)}</b></div>`;
    $('gclash').innerHTML = `<div class="note"><b>Check this first. It cannot be changed after saving.</b><div style="margin-top:8px">${row('Type', payKind === 'other' ? 'Other payment' : 'Tour payment')}${row('Company', coName(o.co))}${o.ourAcc ? row('Paid from', o.ourBank + ' · ' + o.ourAcc) : ''}${row('Pay to', o.payTo)}${o.lines.filter((l) => l.n).map((l) => row('Nominal code for ' + esc(l.d), nomLine(l))).join('')}${row('Amount', o.cur + ' ' + PV.money(PV.total(o)))}${o.cur === 'LKR' ? '' : lkr === null ? '<div>No exchange rate typed, so there is no LKR amount.</div>' : row('LKR amount', 'LKR ' + PV.money(lkr))}${o.charge ? row('Bank charges (CEFT)', 'LKR ' + PV.money(PV.charge(o))) + (lkr === null ? '' : row('Total in LKR', 'LKR ' + PV.money(PV.paid(o)))) : chargeNow() === null ? row('Bank charges', 'not added, because the bank code is not typed') : ''}${row('Account number', [bankTyped().accNo || 'not typed', bankTyped().bank].filter(Boolean).join(' · '))}${keep ? row('Also saved in Suppliers', keep + ' (Other)') : ''}</div><div class="row"><button type="button" class="p" id="g_yes">Yes, save it</button><button type="button" id="g_no2">Go back and change</button></div></div>`;
    $('g_yes').onclick = () => savePay(true, keep); $('g_no2').onclick = () => { $('gclash').textContent = ''; };
    say('gmsg', ''); $('gclash').scrollIntoView({ block: 'nearest' }); $('g_yes').focus();
  }
  /* The number got for a voucher that could not be saved is kept for the next try, for the same bank account. */
  let payNo = null;
  async function savePay(sure, keep = '') {
    if (saving) return;
    const o = {}; Object.keys(GM).forEach((k) => { o[k] = $(GM[k]).value.trim(); });
    /* Kept on the voucher, so a later change never alters one already made. Cash does not come from the account. */
    if (!payKind) { say('gmsg', 'Choose Tour payment or Other payment first.', true); return; }
    o.kind = payKind; if (payKind === 'other') o.tourNo = o.guest = o.resNo = '';
    if (!coPick) { say('gmsg', 'Choose the company first.', true); return; }
    if (!ours()) { say('gmsg', 'Choose our bank account first.', true); return; }
    o.co = coPick; o.book = ours().ourAcc;
    if (o.method !== 'Cash') Object.assign(o, ours()); else o.bookBank = ours().ourBank;
    fillBank(); o.bank = bankNow(); o.payTo = payee(); o.lines = lineList().filter((l) => l.d || l.a);
    const fee = chargeNow(); if (fee) o.charge = String(fee);
    if (!o.payTo) { say('gmsg', toCat() ? 'Choose the name of who is being paid.' : 'Choose who is being paid: first the category, then the name.', true); return; }
    if (!o.date) { say('gmsg', 'Choose the date.', true); return; }
    if (!o.lines.length || o.lines.some((l) => !l.d || !(PV.cents(l.a) > 0))) { say('gmsg', 'Each line needs a description and an amount.', true); return; }
    if (o.cur === 'LKR') o.rate = '';
    else if ($('g_rate').validity.badInput || (o.rate && PV.lkr(o) === null)) { say('gmsg', 'Check the exchange rate.', true); return; }
    if (sure !== true) { if (isNew(o.payTo)) askNew(o); else askSave(o); return; }
    $('gclash').textContent = '';
    const plan = bankPlan(), toHotel = plan.how === 'add' || (plan.how && $('g_bup').checked) ? plan : null, bank = bankTyped(), fresh1 = keep && keep === o.payTo && isNew(keep) ? supOf({ name: keep, cat: 'Other', banks: [bank] }) : null;
    const id = F.push(at('payments')).key; let bad = null, told = '';
    saving = true; $('gsave').disabled = true; say('gmsg', 'Saving...');
    try {
      await send(async () => {
        if (!o.no) {
          /* Each of our bank accounts counts from 0001. Never below a number that is already used, for instance after importing a backup. */
          if (!payNo || payNo.book !== o.book) {
            const top = (payments || []).reduce((t, x) => (x.book === o.book ? Math.max(t, +((/(\d+)$/.exec(x.no) || [])[1] || 0)) : t), 0);
            let r; try { r = await F.runTransaction(at('payCounters/' + o.book), (n) => Math.max(n || 0, top) + 1, { applyLocally: false }); } catch (x) { throw denied(x) || /permission/i.test(String(x)) ? new Error('Not saved. The newest database rules have to be published first.') : x; }
            payNo = { book: o.book, no: 'PV-' + String(r.snapshot.val()).padStart(4, '0') };
          }
          o.no = payNo.no;
        }
        await F.set(at('payments/' + id), { ...o, rev: 1, created: F.serverTimestamp(), createdBy: me, updated: F.serverTimestamp(), updatedBy: me });
      });
    } catch (e) { bad = e; }
    if (!bad && toHotel) {
      /* An empty box never wipes what the hotel has. */
      try { await send(() => F.update(at(toHotel.at + toHotel.h.id), Object.fromEntries(bankKeys.filter((k) => bank[k]).map((k) => [slotKey(k, toHotel.slot), bank[k]])))); told = `Bank details saved for ${toHotel.h.name}.`; } catch (e) { told = `The voucher is saved, but the bank details could not be saved for ${toHotel.h.name}. Add them on the ${toHotel.at === 'hotels/' ? 'Hotels' : 'Supplier bank details'} page.`; }
    }
    if (!bad && fresh1 && !named(suppliers, keep)) {
      try { await send(() => F.set(at('suppliers/' + F.push(at('suppliers')).key), fresh1)); told = `${keep} is saved in Suppliers, under Other.`; } catch (e) { told = `The voucher is saved, but ${keep} could not be saved in Suppliers. Add it on the Suppliers page.`; }
    }
    saving = false; $('gsave').disabled = false;
    if (!bad) { payNo = null; saveTour(o.tourNo, o.guest); }
    if (view !== 'gw') return;
    if (bad) { say('gmsg', why(bad), true); return; }
    dirty = false; tab = 'pay'; backTo = 'lw'; render(); openV(payments.find((x) => x.id === id)); say('vbank', told); scrollTo(0, 0);
  }
  $('gsave').onclick = () => savePay();

  /* ---------- people ---------- */
  const opts = (now) => [...(role === 'owner' ? ['host'] : []), 'full', 'editor', 'accounts', 'operation', 'viewer'].map((r) => `<option value="${r}"${r === now ? ' selected' : ''}>${ROLES[r]}</option>`).join('');
  /* The database refuses the Operation user type until the rules that know it are published. */
  let opRules = false;
  const mayChange = (k) => k !== me && people[k].role !== 'owner' && (role === 'owner' || (role === 'host' && people[k].role !== 'host'));
  const byRole = () => { const order = Object.keys(ROLES); return Object.keys(people).sort((a, b) => order.indexOf(people[a].role) - order.indexOf(people[b].role) || nameOf(a).localeCompare(nameOf(b))); };
  /* The circle: hovering opens it (index.html), a click keeps it open; another click, Escape or a click elsewhere closes it. */
  function pin(on) { $('pc').classList.toggle('on', on); $('pc').classList.toggle('shut', !on && $('pc').matches(':hover')); $('pcb').setAttribute('aria-expanded', on); }
  $('pcb').onclick = () => pin(!$('pc').classList.contains('on'));
  $('pc').onpointerleave = () => $('pc').classList.remove('shut');
  document.addEventListener('pointerdown', (e) => { if ($('pc').classList.contains('on') && !$('pc').contains(e.target)) pin(false); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && $('pc').matches('.on,:hover')) pin(false); });
  let circleHtml = '';
  function drawCircle() {
    const h = role ? `<h2>People (${Object.keys(people).length})</h2><div class="pcl">${byRole().map((k) => `<div class="pcp"><i aria-hidden="true">${esc([...nameOf(k)][0].toUpperCase())}</i><span>${esc(nameOf(k))}${k === me ? ' (you)' : ''}</span><small>${ROLES[people[k].role] || ''}</small></div>`).join('')}</div><button type="button" id="pcm">${canRun() ? 'Add or change people' : 'Open the People page'}</button>` : '';
    if (circleHtml === h && $('pcard').firstChild) return;
    $('pcard').innerHTML = h; circleHtml = h;
    if (h) $('pcm').onclick = () => { pin(false); if (leaveForm()) { show('pw'); drawPeople(); } };
  }
  function drawPeople() {
    const keep = $('p_mail') ? ['p_name', 'p_mail', 'p_role'].map((i) => [i, $(i).value]) : [], focus = document.activeElement && document.activeElement.id;
    const keys = byRole();
    $('pw').innerHTML = `<h2>People</h2>${canRun() ? `<form id="pf"><div class="g3"><div><label for="p_name">Name</label><input id="p_name" maxlength="80" required></div><div><label for="p_mail">Email</label><input id="p_mail" type="email" required></div><div><label for="p_role">What they can use</label><select id="p_role">${opts('editor')}</select></div></div><div class="row"><button class="p">Add person</button></div></form>` : ''}<div class="m" id="pmsg" role="alert"></div>${opRules ? `<div class="note">${fixRules('The Operation user type is not switched on yet.').replace('This message goes away by itself.', 'Then choose Operation for this person again.')}</div>` : ''}
${invite ? `<div class="note"><b>Now send them this message:</b><br>${esc(invite)}<div class="row"><button id="i_cp">Copy message</button><button id="i_wa">Send on WhatsApp</button><button class="lk" id="i_ok">Done</button></div></div>` : ''}
<div style="margin-top:14px">${keys.map((k) => `<div class="pr"><div><strong>${esc(nameOf(k))}</strong>${k === me ? ' (you)' : ''}<br><small>${esc(mailOf(k))}</small></div>${mayChange(k) ? `<select data-r="${esc(k)}" aria-label="Role for ${esc(nameOf(k))}">${opts(people[k].role)}</select><button class="d" data-x="${esc(k)}">Remove</button>` : `<span>${ROLES[people[k].role] || ''}</span>`}</div>`).join('')}</div>
<p class="roles"><b>Host</b>: everything, including adding people, settings and deleting. Only the owner appoints hosts and deletes payment vouchers.<br><b>Do all</b>: adds and changes reservation vouchers, and adds payment vouchers.<br><b>Reservation</b>: adds and changes reservation vouchers. Cannot see payment vouchers.<br><b>Accounts</b>: adds payment vouchers, and adds and changes hotels and suppliers. A saved payment voucher can be cancelled, but not changed. Sees reservation vouchers and operation vouchers, with their reports, but cannot change them.<br><b>Operation</b>: sees only the operation part. Adds and changes the operation vouchers and the registrations, and opens their reports.<br><b>View all</b>: sees and prints everything, changes nothing.</p><button id="pclose">Back</button>`;
    keep.forEach(([i, v]) => { if ($(i)) $(i).value = v; });
    if (focus && $(focus)) $(focus).focus();
    wireRules(); $('pclose').onclick = () => { opRules = false; show('lw'); };
    const tell = (t, bad) => { if ($('pmsg')) say('pmsg', t, bad); };
    if ($('pf')) $('pf').onsubmit = async (e) => {
      e.preventDefault();
      const mail = $('p_mail').value.trim().toLowerCase(), name = $('p_name').value.trim(), r = $('p_role').value, k = keyOf(mail);
      if (!name || !/^[^@\s,#$[\]/]+@[^@\s,#$[\]/]+\.[^@\s,#$[\]/]+$/.test(mail)) { tell('Enter a name and a full email address.', true); return; }
      if (people[k]) { tell(nameOf(k) + ' is already on the list.', true); return; }
      $('p_name').value = $('p_mail').value = ''; $('p_role').value = 'editor'; tell('');
      try {
        await send(() => F.set(at('members/' + k), { role: r, name }));
        opRules = false; invite = `You can now ${r === 'operation' ? `use the ${settings.name ? settings.name + ' ' : ''}operation vouchers` : `${r === 'viewer' ? 'see' : 'manage'} the ${settings.name ? settings.name + ' ' : ''}reservations`}. Open ${location.origin + location.pathname} , press "Create an account" and use this email: ${mail}`;
        if (view === 'pw') drawPeople();
      } catch (x) { if ($('p_mail') && !$('p_mail').value) { $('p_name').value = name; $('p_mail').value = mail; $('p_role').value = r; } if (r === 'operation' && denied(x)) { opRules = true; if (view === 'pw') drawPeople(); } else tell(why(x), true); }
    };
    if (invite) {
      $('i_cp').onclick = () => navigator.clipboard.writeText(invite).then(() => { $('i_cp').textContent = 'Copied'; }, () => { $('i_cp').textContent = 'Select the text to copy it'; });
      $('i_wa').onclick = () => open('https://wa.me/?text=' + encodeURIComponent(invite), '_blank', 'noopener');
      $('i_ok').onclick = () => { invite = ''; drawPeople(); };
    }
    $('pw').querySelectorAll('[data-r]').forEach((s) => { s.onchange = () => send(() => F.update(at('members/' + s.dataset.r), { role: s.value })).then(() => { if (opRules) { opRules = false; if (view === 'pw') drawPeople(); } }, (x) => { const old = s.value === 'operation' && denied(x); if (old) opRules = true; drawPeople(); if (!old) tell(why(x), true); }); });
    $('pw').querySelectorAll('[data-x]').forEach((b) => { b.onclick = () => { if (b.textContent === 'Remove') { b.textContent = 'Sure?'; setTimeout(() => { b.textContent = 'Remove'; }, 4000); return; } send(() => F.remove(at('members/' + b.dataset.x))).catch((x) => tell(why(x), true)); }; });
  }

  /* ---------- the owner's list of saved tour numbers ---------- */
  let tours = null, tourOff = null, tourEdit = null, tourSure = '';
  const tourText = (k) => { try { return decodeURIComponent(k).toUpperCase(); } catch (e) { return k; } };
  function closeTours() { if (tourOff) tourOff(); tourOff = tours = null; tourSure = ''; $('olist').textContent = $('o_q').value = ''; editTour(null); say('omsg', ''); }
  function editTour(k) { tourEdit = k; $('o_no').value = k ? tourText(k) : ''; $('o_guest').value = k ? tours[k] : ''; $('o_go').textContent = k ? 'Save changes' : 'Add'; $('o_x').classList.toggle('hide', !k); }
  function drawTours() {
    if (!tours) return;
    const q = $('o_q').value.toLowerCase().trim(), l = Object.keys(tours).filter((k) => !q || (tourText(k) + ' ' + tours[k]).toLowerCase().includes(q)).sort((a, b) => tourText(a).localeCompare(tourText(b), undefined, { numeric: true }));
    $('olist').innerHTML = l.map((k) => `<div class="ho"><div><strong>${esc(tourText(k))}</strong><br><small>${esc(tours[k])}</small></div><div class="row"><button type="button" data-e="${esc(k)}">Edit</button><button type="button" class="d" data-d="${esc(k)}">${tourSure === k ? 'Sure?' : 'Delete'}</button></div></div>`).join('') || `<small style="color:var(--mu)">${q ? 'No matches.' : 'Nothing saved yet. Tour numbers are added when a voucher is saved.'}</small>`;
  }
  /* ---------- vouchers deleted by a host: kept here until the owner deletes them for good ---------- */
  let dSure = '';
  const goneList = () => [...(allB || []), ...(allP || [])].filter((b) => gone[b.id]).sort((a, b) => (Number(gone[b.id].at) || 0) - (Number(gone[a.id].at) || 0));
  function drawGone() {
    $('dlist').innerHTML = goneList().map((b) => { const g = gone[b.id]; return `<div class="ho"><div><strong>${esc(b.payTo ? b.no : vno(b))}</strong><br><small>${[b.payTo ? 'Payment voucher' : 'Reservation voucher', b.payTo || b.hotel, b.guest, b.payTo ? b.cur + ' ' + PV.money(PV.full(b)) : fd(b.checkin), b.payTo && b.tourNo].filter(Boolean).map(esc).join(' · ')}<br>Deleted by ${esc(nameOf(g.name))}, ${esc(when(Number(g.at)))}${b.sent ? '<br>Already ' + esc(sentAs(b)) : ''}</small></div><div class="row"><button type="button" data-r="${esc(b.id)}">Put back</button>${role === 'owner' ? `<button type="button" class="d" data-d="${esc(b.id)}">${dSure === b.id ? 'Sure? This cannot be undone' : 'Delete for good'}</button>` : ''}</div></div>`; }).join('') || '<small style="color:var(--mu)">No deleted vouchers.</small>';
  }
  $('bgone').onclick = () => { if (!canRun() || !leaveForm()) return; say('dmsg', ''); show('dw'); drawGone(); scrollTo(0, 0); };
  $('d_back').onclick = () => { fillS(); say('smsg', ''); show('sw'); };
  $('dlist').onclick = async (e) => {
    const { r, d } = e.target.dataset, b = goneList().find((x) => x.id === (r || d)); if (!b) return; const no = b.payTo ? b.no : vno(b), mark = 'lists/deletedVouchers/' + b.id;
    if (d && dSure !== d) { dSure = d; drawGone(); setTimeout(() => { if (dSure === d) { dSure = ''; drawGone(); } }, 5000); return; }
    dSure = '';
    try {
      await send(() => (r ? F.remove(at(mark)) : F.update(F.ref(db, home), { [mark]: null, [(b.payTo ? 'payments/' : 'bookings/') + b.id]: null, ...(b.cancelled ? { ['payCancels/' + b.id]: null } : {}), ...(b.sent ? { ['paySent/' + b.id]: null } : {}) })));
      say('dmsg', no + (r ? ' is back in the list.' : ' is deleted for good.'));
    } catch (x) { say('dmsg', why(x), true); }
  };
  $('btour').onclick = () => {
    if (role !== 'owner' || !leaveForm()) return;
    show('ow'); $('hw').textContent = $('tw').textContent = ''; $('olist').innerHTML = '<small style="color:var(--mu)">Loading...</small>';
    let off = () => {}, again;
    const watch = () => { off = F.onValue(at('tours'), (s) => { tours = s.val() || {}; drawTours(); }, () => { if (tours || !$('olist').querySelector('#ru_cp')) { tours = null; $('olist').innerHTML = `<div class="note">${fixRules('This list is not switched on yet.')}</div>`; wireRules(); } again = setTimeout(watch, 5000); }); };
    tourOff = () => { clearTimeout(again); off(); }; watch();
  };
  $('o_q').oninput = drawTours; $('o_x').onclick = () => { editTour(null); say('omsg', ''); }; $('o_back').onclick = () => show('lw');
  $('olist').addEventListener('click', (e) => {
    const b = e.target.closest('[data-e],[data-d]'); if (!b) return;
    if (b.dataset.e) { editTour(b.dataset.e); say('omsg', ''); $('o_guest').focus(); scrollTo(0, 0); return; }
    const k = b.dataset.d;
    if (tourSure !== k) { tourSure = k; drawTours(); setTimeout(() => { if (tourSure === k) { tourSure = ''; drawTours(); } }, 4000); return; }
    tourSure = ''; send(() => F.remove(at('tours/' + k))).then(() => { if (tourEdit === k) editTour(null); say('omsg', tourText(k) + ' deleted.'); }, (x) => say('omsg', why(x), true));
  });
  $('of').onsubmit = async (e) => {
    e.preventDefault();
    const was = tourEdit, no = $('o_no').value.trim(), k = tourKey(no), guest = $('o_guest').value.trim();
    if (!tours) return;
    if (!k || !guest || k.length > 300) { say('omsg', 'Type the tour number and the guest name.', true); return; }
    if (k !== was && tours[k]) { say('omsg', `${tourText(k)} is already saved for ${tours[k]}. Press Edit beside it to change it.`, true); return; }
    try { await send(() => F.update(at('tours'), { ...(was && was !== k ? { [was]: null } : {}), [k]: guest })); if (view === 'ow') { if ($('o_no').value.trim() === no && $('o_guest').value.trim() === guest) editTour(null); say('omsg', tourText(k) + ' saved.'); } } catch (x) { say('omsg', why(x), true); }
  };

  /* ---------- settings and backup ---------- */
  /* Two payment contacts, kept in the one hidden box as "Name : phone" lines. Any further lines from an old backup stay. */
  const payLines = () => $('s_pay').value.split('\n').filter((l) => l.trim());
  function drawPay() { const l = payLines(); [1, 2].forEach((n) => { const p = parts(l[n - 1]); $('s_pn' + n).value = p.name; $('s_pp' + n).value = p.phone; }); }
  [1, 2].forEach((n) => ['s_pn', 's_pp'].forEach((i) => { $(i + n).oninput = () => {
    const now = [1, 2].map((k) => [$('s_pn' + k).value.trim(), $('s_pp' + k).value.trim()].filter(Boolean).join(' : '));
    $('s_pay').value = [...now, ...more].filter(Boolean).join('\n');
  }; }));
  let more = [];
  const fillS = () => { Object.keys(SM).forEach((k) => { $(SM[k]).value = settings[k] || ''; }); more = payLines().slice(2); drawPay(); drawPicks(); $('s_tour').classList.toggle('hide', role !== 'owner'); $('s_hdel').checked = settings.hostDel === '1'; };
  $('bset').onclick = () => { if (leaveForm()) { fillS(); say('smsg', ''); show('sw'); } };
  $('sw').oninput = (e) => { if (e.target.id !== 'impf') dirty = true; };
  $('sclose').onclick = () => { if (leaveForm()) show('lw'); };
  $('ssave').onclick = async () => {
    const s = {}; Object.keys(SM).forEach((k) => { s[k] = $(SM[k]).value; }); s.hostDel = $('s_hdel').checked ? '1' : '';
    try { await send(() => F.update(at('settings'), s)); dirty = false; if (view === 'sw') show('lw'); } catch (e) { say('smsg', why(e), true); }
  };
  const backup = (files) => JSON.stringify({ bookings, payments: payments || [], settings, hotels, suppliers, staff, ...Object.fromEntries(Object.keys(PICKS).map((l) => [l, picksOf(l).map((c) => c.name)])), supplierCategories: newCats.map((c) => c.name), opSheets: sheets, vehicleOwners: vOwners, ...Object.fromEntries(Object.values(RG).map((R) => [R.list, regL[R.list] || []])), guides, guideFiles: files, nominalCodes: noms.map(({ name, code }) => ({ name, code })), dmcNominalCodes: dmcNoms.map(({ name, code }) => ({ name, code })), ourBanks: owns().map(({ id, ...a }) => a), expenseCodes: expCodes || {} });
  /* Chrome and Edge on a computer ask where to save it. Other browsers put it with their downloads. */
  $('bexp').onclick = async () => {
    if (!canRun() || $('bexp').disabled) return;
    if (!bookings || !payments || staffOn === null) { say('bmsg', 'The data is still loading. Try again in a moment.', true); return; }
    const name = 'reservation-backup-' + today() + '.json', got = () => `${many(bookings.length, 'reservation voucher')} and ${many(payments.length, 'payment voucher')}, with the hotels, suppliers and settings. Keep this file private, because it has bank details.`;
    /* The pictures of the guides, vehicles and drivers are only fetched when they are needed. */
    const files = async () => { if (!guides.some((g) => g.photo || g.licence) && !vOwners.some((v) => voPics(v).length)) return {}; say('bmsg', 'Getting the pictures...'); return (await F.get(at('guideFiles'))).val() || {}; };
    const load = async () => { const text = backup(await files()), n = got(); dl(name, text, 'application/json'); say('bmsg', `Backup saved in your Downloads as ${name}: ${n}`); };
    $('bexp').disabled = true;
    try {
      if (!window.showSaveFilePicker) { await load(); return; }
      let f; try { f = await showSaveFilePicker({ suggestedName: name, types: [{ description: 'Backup file', accept: { 'application/json': ['.json'] } }] }); }
      catch (e) { if (e.name === 'AbortError') say('bmsg', 'No backup was saved, because no place was chosen.', true); else await load(); return; }
      /* Signed out or no longer a host while the window was open. */
      if (!canRun() || !bookings || !payments) return;
      const pics = await files(); say('bmsg', 'Saving the backup...'); const text = backup(pics), n = got(), w = await f.createWritable(); await w.write(text); await w.close(); say('bmsg', `Backup saved as ${f.name}: ${n}`);
    } catch (e) { say('bmsg', 'The backup could not be saved there. Choose another place and try again.', true); } finally { $('bexp').disabled = false; }
  };
  $('bimp').onclick = () => $('impf').click();
  $('impf').onchange = async function () {
    const f = this.files[0]; if (!f) return;
    let o; try { o = JSON.parse(await f.text()); if (!o || typeof o !== 'object') throw 0; } catch (e) { say('bmsg', 'That file could not be read.', true); return; } finally { this.value = ''; }
    if (!leaveForm()) return;
    try { say('bmsg', await bringIn(o)); } catch (e) { say('bmsg', 'Stopped part-way: ' + why(e) + ' You can import the same file again; nothing is added twice.', true); }
    if (view === 'sw') fillS();
  };
  async function bringIn(o) {
    const list = Array.isArray(o.bookings) ? o.bookings : []; let add = 0;
    for (const b of list) {
      if (!b || typeof b !== 'object') continue;
      const id = /^[\w-]{4,60}$/.test(b.id || '') ? b.id : F.push(at('bookings')).key, n = {};
      if (allB.some((x) => x.id === id)) continue;
      [...Object.keys(FM), 'category', 'childAges'].forEach((k) => { const v = b[k]; if (v == null || v === '') return; if (!NUM[k]) n[k] = String(v).slice(0, 4000); else if (isFinite(v)) n[k] = Number(v); });
      if (n.type !== 'Amendment' || !(Number.isInteger(n.amendNo) && n.amendNo >= 1 && n.amendNo <= 999)) delete n.amendNo;
      n.guest = (n.guest || '(no name)').slice(0, 200); if (!n.voucherNo && b.ref) n.voucherNo = String(b.ref).slice(0, 4000);
      n.rooms = Object.values(b.rooms || {}).filter(Boolean).slice(0, 99).map((r) => Object.fromEntries(ROOM.filter((k) => k !== 'cat' || r.cat != null).map((k) => [k, String(r[k] ?? '').slice(0, 100)])));
      const made = Number(b.created) > 0 && b.created < Date.now() - 6e4 ? Number(b.created) : F.serverTimestamp();
      await send(() => F.set(at('bookings/' + id), { ...n, rev: 1, created: made, createdBy: me, updated: F.serverTimestamp(), updatedBy: me }));
      if (n.guest !== '(no name)') saveTour(n.tourNo, n.guest);
      add++; say('bmsg', `Importing ${add} of ${list.length}...`);
    }
    let paid = 0;
    for (const b of Array.isArray(o.payments) ? o.payments : []) {
      if (!b || typeof b !== 'object' || !b.payTo || !b.no || !/^[\w-]{4,60}$/.test(b.id || '') || !allP || allP.some((x) => x.id === b.id)) continue;
      const n = {}; [...Object.keys(GM), 'ourBank', 'ourAcc', 'ourCode', 'charge', 'co', 'book', 'bookBank', 'kind'].forEach((k) => { if (b[k] != null) n[k] = String(b[k]).slice(0, k === 'payTo' || k === 'guest' ? 200 : 2000); });
      n.lines = Object.values(b.lines || {}).filter(Boolean).slice(0, 99).map((l) => ({ ...(cleanNom(l.n, 30) ? { n: cleanNom(l.n, 30), nd: cleanNom(l.nd, 200) } : {}), ...(/^[A-Z0-9-]{1,10}$/.test(l.c || '') ? { c: l.c } : {}), d: String(l.d ?? '').slice(0, 300), a: String(PV.cents(l.a) / 100) }));
      await send(() => F.set(at('payments/' + b.id), { ...n, rev: 1, created: Number(b.created) > 0 && b.created < Date.now() - 6e4 ? Number(b.created) : F.serverTimestamp(), createdBy: me, updated: F.serverTimestamp(), updatedBy: me })); saveTour(n.tourNo, n.guest); paid++;
      if (b.cancelled) await send(() => F.set(at('payCancels/' + b.id), { by: me, at: F.serverTimestamp(), why: String(b.cancelled.why || '').slice(0, 500) }));
      else if (b.sent && b.sent.batch && isDate(b.sent.date)) await send(() => F.set(at('paySent/' + b.id), { by: me, at: F.serverTimestamp(), file: String(b.sent.file || '').slice(0, 100), batch: String(b.sent.batch).slice(0, 60), date: b.sent.date }));
    }
    const s = {}; [...Object.keys(SM), 'ourBank', 'ourCode'].forEach((k) => { if (o.settings && o.settings[k]) s[k] = String(o.settings[k]).slice(0, 3000); });
    if (Object.keys(s).length) await send(() => F.update(at('settings'), s));
    /* Hotels in the file, and any named in its bookings, join the list. */
    let h = 0;
    if (!hotelsOff) h = await addHotels([...(Array.isArray(o.hotels) ? o.hotels : []), ...list.map((b) => ({ name: b && b.hotel }))].filter((x) => x && typeof x === 'object'));
    /* A hotel that is already here gets the bank details from the file only if it has none. */
    if (bankOn) for (const x of Array.isArray(o.hotels) ? o.hotels : []) {
      const here = hasBank(x) && hotels.find((y) => same(y.name) === same(x.name));
      if (here && !hasBank(here)) await send(() => F.update(at('hotels/' + here.id), bankFields(accountsOf(x))));
    }
    let u = 0, nc = 0;
    if (ourBanks && payFile) for (const x of Array.isArray(o.ourBanks) ? o.ourBanks : []) {
      const a = { bank: String((x && x.bank) || '').slice(0, 200), accNo: String((x && x.accNo) || ''), code: String((x && x.code) || ''), ...(x && COMPANIES[x.co] ? { co: x.co } : {}), ...(x && /^data:image\/png;base64,[\w+/=]+$/.test(x.logo || '') && x.logo.length <= 150000 ? { logo: x.logo } : {}) };
      if (!a.bank || !/^\d{4,20}$/.test(a.accNo) || !/^\d{4}$/.test(a.code) || owns().some((k) => k.accNo === a.accNo)) continue;
      await send(() => ownWrite((move) => { const id = F.push(at('ourBanks')).key, nom = cut(x.nom, 30); return { ...move, ['ourBanks/' + id]: a, ...(nom ? { ['settings/' + nomKey(id)]: nom } : {}) }; }));
    }
    if (expCodes) for (const [k, d] of Object.entries(o.expenseCodes && typeof o.expenseCodes === 'object' ? o.expenseCodes : {})) if (/^[A-Z0-9-]{1,10}$/.test(k) && typeof d === 'string' && d.trim() && !codes()[k]) await send(() => F.set(at('expenseCodes/' + k), d.trim().slice(0, 200)));
    if (staffOn === true && canRun()) {
      const up = {};
      [['nominalCodes', noms], ['dmcNominalCodes', dmcNoms]].forEach(([l, have]) => { const seen = new Set(have.map((x) => same(x.code))); (Array.isArray(o[l]) ? o[l] : []).forEach((x) => { const n = { name: cleanNom(x && x.name, 200), code: cleanNom(x && x.code, 30) }; if (!n.name || !n.code || seen.has(same(n.code))) return; seen.add(same(n.code)); up[`lists/${l}/` + F.push(at('lists/' + l)).key] = n; }); });
      nc = Object.keys(up).length; if (nc) await send(() => F.update(F.ref(db, home), up));
    }
    if (staffOn === true && canRun()) {
      const up = {}, seen = new Set([...cats(), INNS, NOCAT].map(same));
      (Array.isArray(o.supplierCategories) ? o.supplierCategories : []).forEach((v) => { const name = cut(v, 60); if (!name || seen.has(same(name))) return; seen.add(same(name)); up['lists/supplierCategories/' + F.push(at('lists/supplierCategories')).key] = { name }; });
      if (Object.keys(up).length) await send(() => F.update(F.ref(db, home), up));
    }
    if (supOn) for (const x of Array.isArray(o.suppliers) ? o.suppliers : []) {
      if (!x || typeof x !== 'object') continue;
      const n = supOf(x), here = named(suppliers, n.name); if (!n.name || (here && (hasBank(here) || !hasBank(n)))) continue;
      if (here && here.short) n.short = here.short;
      if (here && here.nom) n.nom = here.nom;
      if (here && here.cat) n.cat = here.cat;
      await send(() => F.set(at('suppliers/' + (here ? here.id : F.push(at('suppliers')).key)), n)); if (!here) u++;
    }
    let m = 0, rc = '';
    if (staffOn === true && canOps()) {
      for (const [key, saved, pathOf, one] of [['opSheets', sheets, (x) => OPL[x.kind], 'operation sheet'], ['vehicleOwners', vOwners, () => 'vehicleOwners', 'vehicle owner'], ['guides', guides, () => 'guides', 'guide'], ...Object.values(RG).map((R) => [R.list, regL[R.list] || [], () => R.list, R.one + ' registration'])]) {
      const up = {}, have = new Set(saved.map((x) => x.id));
      (Array.isArray(o[key]) ? o[key] : []).forEach((x) => { if (!x || !pathOf(x) || (key !== 'opSheets' && saved.some((y) => same(y.name) === same(x.name))) || !/^[\w-]{4,60}$/.test(x.id || '') || have.has(x.id) || !String(x.name || '').trim()) return; up[`lists/${pathOf(x)}/${x.id}`] = Object.fromEntries(Object.entries(x).filter(([k, v]) => /^\w{1,20}$/.test(k) && !['id', 'kind'].includes(k) && typeof v === 'string' && v).map(([k, v]) => [k, v.slice(0, k === 'name' ? 200 : 500)])); });
      const n = Object.keys(up).length; if (n) { rc += ', ' + many(n, one); await send(() => F.update(F.ref(db, home), up)); }
      if (['vehicleOwners', 'guides'].includes(key)) { let lost = 0; for (const id of Object.entries(up).flatMap(([p, r]) => (key === 'guides' ? [p.split('/')[2]] : voPics(r)))) { const f = okFiles((o.guideFiles || {})[id]); if (Object.keys(f).length) try { await send(() => F.set(at('guideFiles/' + id), f)); } catch (x) { if (!denied(x)) throw x; lost += 1; } } if (lost) rc += ' (without their pictures, because Firebase still has the old rules)'; }
      }
    }
    if (staffOn === true && canEdit()) for (const l of Object.keys(PICKS)) {
      const seen = new Set(picksOf(l).map((c) => same(c.name))), up = {}; if (!Array.isArray(o[l])) continue;
      o[l].forEach((v) => { const name = cleanPick(v); if (!name || seen.has(same(name))) return; seen.add(same(name)); up['lists/' + l + '/' + F.push(at('lists/' + l)).key] = { name }; });
      const n = Object.keys(up).length; if (n) rc += ', ' + n + ' ' + PICKS[l].title.toLowerCase(); if (n) await send(() => F.update(F.ref(db, home), up));
    }
    if (staffOn === true) for (const k of Object.keys(SFOR)) m += await addStaff(k, [...Object.values((o.staff && o.staff[k]) || {}), ...[s[SFOR[k].set], ...list.map((b) => b && b[SFOR[k].field])].filter((t) => same(t)).map(parts)].filter((p) => p && typeof p === 'object'));
    return `Imported ${add} new booking(s)${paid ? ', ' + many(paid, 'payment voucher') : ''}${h ? ', ' + many(h, 'hotel') : ''}${u ? ', ' + many(u, 'supplier') : ''}${nc ? ', ' + many(nc, 'nominal code') : ''}${m ? ', ' + m + ' staff' : ''}${rc}${Object.keys(s).length ? ' and the company settings' : ''}.`;
  }
})();
