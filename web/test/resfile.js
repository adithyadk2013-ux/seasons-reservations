/* Reservation vouchers in Excel: the same columns for making vouchers from a file and for exporting them. One row for each room; the further rooms of a voucher leave the other columns empty. */
window.RF = (function () {
  /* key, heading, width, other headings that mean the same */
  const COLS = [
    ['tourNo', 'Tour No', 14, 'tour number,tour,file no'], ['guest', 'Guest Name', 26, 'guest,name of guest,client,client name'], ['nationality', 'Nationality', 14, ''], ['hotel', 'Hotel Name', 26, 'hotel'],
    ['checkin', 'Check-in Date', 13, 'check in,arrival,arrival date'], ['nights', 'No of Nights', 12, 'nights,number of nights,no nights'], ['adults', 'Adults', 8, 'no of adults,adult'], ['children', 'Children', 9, 'no of children,child'], ['ages', 'Child Ages', 18, 'children ages,ages,age of children'],
    ['cat', 'Room Category', 20, 'category'], ['type', 'Room Type', 11, 'type of room'], ['n', 'No of Rooms', 12, 'rooms,number of rooms,no rooms'], ['basis', 'Meal Plan', 10, 'basis,meal basis,meal'], ['cur', 'Currency', 9, ''], ['rate', 'Amount', 12, 'room rate,room rates,rate'],
    ['remarks', 'Remarks / Special Requests', 40, 'remarks,special requests,special request'], ['avbBy', 'Avb Con By', 16, ''], ['rateBy', 'Rate Con By', 16, ''], ['fileHandler', 'File Handler', 24, ''], ['reservation', 'Reservation', 24, ''], ['otherInstr', 'Other Instructions', 40, ''],
    ['date', 'Voucher Date', 13, ''], ['voucherNo', 'Voucher No', 24, 'voucher number'], ['kind', 'Voucher Type', 16, ''], ['reason', 'Reason', 30, ''],
  ];
  const ROOM = ['cat', 'type', 'n', 'basis', 'cur', 'rate'], DATES = ['checkin', 'date'], MO = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
  const flat = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '');
  const BY = new Map(COLS.flatMap(([k, h, , more]) => [h, ...more.split(',')].filter(Boolean).map((t) => [flat(t), k])));
  const two = (n) => String(n).padStart(2, '0');
  function ymd(y, m, d) { const t = new Date(Date.UTC(y, m - 1, d)); return y >= 1990 && y < 2100 && t.getUTCMonth() === m - 1 && t.getUTCDate() === d ? `${y}-${two(m)}-${two(d)}` : null; }
  /* A real Excel date, or typed text with the day first: 5/1/2027, 05.01.27, 5 Jan 2027. Null when it is no date. */
  function dateOf(c, X, old) {
    if (c.t === 'n') { const p = X.SSF.parse_date_code(c.v, { date1904: old }); return p ? ymd(p.y, p.m, p.d) : null; }
    const s = String(c.v).trim().toLowerCase(), year = (y) => (y.length === 2 ? 2000 + Number(y) : Number(y)); let m;
    if ((m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s))) return ymd(+m[1], +m[2], +m[3]);
    if ((m = /^(\d{1,2})[./ -](\d{1,2})[./ -](\d{4}|\d\d)$/.exec(s))) return ymd(year(m[3]), +m[2], +m[1]);
    if ((m = /^(\d{1,2})(?:st|nd|rd|th)?[\s./-]*([a-z]{3,9})[\s.,/-]*(\d{4}|\d\d)$/.exec(s)) && MO.includes(m[2].slice(0, 3))) return ymd(year(m[3]), MO.indexOf(m[2].slice(0, 3)) + 1, +m[1]);
    return null;
  }
  /* "5 yrs, 7 months" is 5|7m, the way a booking keeps it. Null when it cannot be read. */
  function agesOf(t) {
    const l = String(t).toLowerCase().split(/[,;&+/|\n]+|\band\b/).map((x) => x.trim()).filter(Boolean), out = [];
    for (const x of l) {
      if (/^(under|below|less than) (1|one) month$/.test(x)) { out.push('0m'); continue; }
      const m = /^(\d{1,2})\s*(y|yr|yrs|year|years|m|mth|mths|month|months)?\.?(\s*old)?$/.exec(x); if (!m) return null;
      const n = +m[1], mon = /^m/.test(m[2] || ''); if (mon ? n > 11 : n < 1 || n > 17) return null; out.push(n + (mon ? 'm' : ''));
    }
    return out.join('|');
  }
  const ageWords = (t) => String(t || '').split('|').map((a) => { const m = /^(\d+)m$/.exec(a); return !a ? '-' : m ? (m[1] === '0' ? 'under 1 month' : m[1] + (m[1] === '1' ? ' month' : ' months')) : a + (a === '1' ? ' yr' : ' yrs'); }).join(', ');
  /* The vouchers in a file: { list, extra }. Each has row (its row in Excel), the texts of the columns, rooms, and badDates. extra: headings that are not used. */
  async function read(buf) {
    const X = await BF.load(); let wb; try { wb = X.read(buf, { type: 'array', raw: true }); } catch (e) { throw new Error('That file could not be read. Choose an Excel file (.xlsx or .xls).'); }
    const old = !!(wb.Workbook && wb.Workbook.WBProps && wb.Workbook.WBProps.date1904);
    for (const name of wb.SheetNames) {
      const ws = wb.Sheets[name]; if (!ws || !ws['!ref']) continue;
      const R = X.utils.decode_range(ws['!ref']), at = (r, c) => { const v = ws[X.utils.encode_cell({ r, c })]; return v && v.t !== 'e' && v.t !== 'z' && String(v.v ?? '').trim() !== '' ? v : null; }, wide = Math.min(R.e.c, 99), last = Math.min(R.e.r, R.s.r + 5000);
      for (let h = R.s.r; h <= Math.min(last, R.s.r + 20); h++) {
        const cols = new Map(), extra = [];
        for (let c = R.s.c; c <= wide; c++) { const v = at(h, c); if (!v) continue; const k = BY.get(flat(v.v)); if (k && ![...cols.values()].includes(k)) cols.set(c, k); else extra.push(String(v.v).trim()); }
        const has = [...cols.values()]; if (!['guest', 'hotel', 'checkin'].every((k) => has.includes(k))) continue;
        const list = []; let now = null;
        for (let r = h + 1; r <= last; r++) {
          const o = {}, bad = [];
          cols.forEach((k, c) => { const v = at(r, c); if (!v) return; if (DATES.includes(k)) { const d = dateOf(v, X, old); if (d) o[k] = d; else { bad.push(k); o[k] = ''; } } else o[k] = String(v.v).replace(/\r\n?/g, '\n').trim(); });
          if (!Object.keys(o).length) continue;
          const room = Object.fromEntries(ROOM.filter((k) => o[k]).map((k) => [k, o[k]])), some = Object.keys(room).length > 0, main = Object.keys(o).filter((k) => !ROOM.includes(k)), key = (x) => ['tourNo', 'guest', 'hotel', 'checkin', 'voucherNo'].map((k) => flat(x[k])).join('|');
          /* Only room columns, or the same voucher written again: one more room of the voucher above. */
          if (now && some && !bad.length && (!main.length || key(o) === key(now))) { now.rooms.push(room); continue; }
          now = { ...Object.fromEntries(main.map((k) => [k, o[k]])), row: r + 1, rooms: some ? [room] : [], badDates: bad }; list.push(now);
        }
        return { list, extra };
      }
    }
    throw new Error('The headings were not found. The file needs at least Guest Name, Hotel Name and Check-in Date. Use the blank Excel file from this page.');
  }
  const day = (s) => (/^\d{4}-\d\d-\d\d$/.test(s || '') ? Date.parse(s + 'T00:00:00Z') / 864e5 + 25569 : ''), num = (v) => (/^(0|[1-9]\d{0,11})(\.\d{1,6})?$/.test(String(v ?? '').trim()) ? Number(v) : String(v ?? '').trim());
  function sheet(X, heads, rows, widths, dates) {
    const ws = {}; [heads, ...rows].forEach((r, i) => r.forEach((v, j) => { if (v === '' || v == null) return; ws[X.utils.encode_cell({ r: i, c: j })] = typeof v === 'number' ? { t: 'n', v, z: dates.includes(j) ? 'dd-mmm-yyyy' : 'General' } : { t: 's', v: String(v).slice(0, 32000) }; }));
    ws['!ref'] = 'A1:' + X.utils.encode_cell({ r: rows.length, c: heads.length - 1 }); ws['!cols'] = widths.map((wch) => ({ wch })); return ws;
  }
  const out = (X, sheets) => X.write({ SheetNames: Object.keys(sheets), Sheets: sheets }, { bookType: 'xlsx', type: 'array', compression: true });
  const at2 = COLS.map((c, i) => (DATES.includes(c[0]) ? i : -1)).filter((i) => i >= 0);
  /* Only older vouchers have infants or amendment remarks of their own, so those columns are there only for them. */
  async function write(list) {
    const X = await BF.load(), more = [['infants', 'Infants', 8], ['amend', 'Amendment Remarks', 30]].filter(([k]) => list.some((b) => (k === 'infants' ? Number(b.infants) > 0 : b.amend)));
    const rows = list.flatMap((b) => {
      const rooms = b.rooms && b.rooms.length ? b.rooms : [{}], o = { ...b, checkin: day(b.checkin), date: day(b.date), nights: num(b.nights), adults: num(b.adults), children: num(b.children), ages: b.childAges ? ageWords(b.childAges) : '', voucherNo: V.vno(b), kind: V.type(b), reason: V.hasReason(b.type) ? b.reason : '' };
      return rooms.map((r, i) => [...COLS.map(([k]) => (k === 'cat' ? r.cat ?? b.category : k === 'n' || k === 'rate' ? num(r[k]) : ROOM.includes(k) ? r[k] : i ? '' : o[k])), ...more.map(([k]) => (i ? '' : k === 'infants' ? num(b[k]) : b[k]))]);
    });
    return out(X, { Reservations: sheet(X, [...COLS.map((c) => c[1]), ...more.map((c) => c[1])], rows, [...COLS, ...more].map((c) => c[2]), at2) });
  }
  /* A blank file to fill in, with a second page that explains it. lists: the names saved in the app, by title. */
  async function blank(lists) {
    const X = await BF.load(), use = COLS.slice(0, 22), T = [['Fill in the page "Reservations". One row makes one reservation voucher.'], ['More than one room: put each room on its own row below, and fill only the room columns (Room Category to Amount).'], ['Always needed: Tour No, Guest Name, Hotel Name and Check-in Date.'], ['Hotel Name must be written the same as in the app.'], ['Dates: day first, such as 05-Jan-2027.'], ['Child Ages: such as 5 yrs, 8 yrs, 7 months.'], ['Currency left empty means USD. Voucher Date left empty means today.'], ['Remarks, Avb Con By, Rate Con By, File Handler, Reservation and Other Instructions left empty are filled in from Settings.'], ['The app gives each voucher its number.'], ['']];
    const cols = Object.entries(lists).filter(([, l]) => l.length), deep = Math.max(0, ...cols.map(([, l]) => l.length)), rows = [...T.slice(1), ...(deep ? [cols.map(([t]) => t), ...Array.from({ length: deep }, (_, i) => cols.map(([, l]) => l[i] ?? ''))] : [])], wide = Math.max(1, cols.length);
    return out(X, { Reservations: sheet(X, use.map((c) => c[1]), [], use.map((c) => c[2]), []), 'How to fill': sheet(X, [T[0][0], ...Array(wide - 1).fill('')], rows, Array(wide).fill(30), []) });
  }
  return { read, write, blank, agesOf, ageWords, title: (k) => COLS.find((c) => c[0] === k)[1] };
})();
