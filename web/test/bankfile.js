/* The Excel file for the bank (HNB): one row for each payment voucher, no heading row, columns A to L. */
window.BF = (function () {
  const tour = (t) => String(t || '').trim().toUpperCase().replace(/[^A-Z0-9]+/g, '_').replace(/^_|_$/g, '');
  const num = (v) => String(v || '').replace(/[\s-]/g, '');
  /* The same bank code on both sides is a payment within the bank (WIB); every other one is CEFT. A voucher without our code was paid from HNB. */
  const kind = (p, b) => (num(b.bankCode) === (num(p.ourCode) || '7083') ? 'WIB' : 'CEFT');
  /* What is missing or wrong, in words. b holds the bank details, c the amount in LKR cents. */
  function problems(p, b, c) {
    const l = [];
    if (c === null) l.push('exchange rate'); else if (!(c > 0)) l.push('amount');
    if (!b.accName) l.push('account name');
    if (!/^\d{4,20}$/.test(num(b.accNo))) l.push('account number (numbers only)');
    if (!/^\d{4}$/.test(num(b.bankCode))) l.push('bank code (4 numbers)');
    if (!/^\d{1,3}$/.test(num(b.branchCode))) l.push('branch code (up to 3 numbers)');
    if (!tour(p.tourNo)) l.push('tour number');
    return l;
  }
  /* A short name for the reference: HABARANA WALK INN LTD gives HABARANA, CITY CONSTRUCTION gives CITYCONST. */
  const PLAIN = /^(THE|HOTELS?|PVT|PRIVATE|LTD|LIMITED|PLC|CO|COMPANY|AND)$/;
  function short(name) {
    const all = String(name).toUpperCase().replace(/[^A-Z0-9]+/g, ' ').trim().split(' '), own = all.filter((w) => !PLAIN.test(w)), l = own.length ? own : all;
    return l[0].length >= 6 ? l[0].slice(0, 12) : l.join('').slice(0, 9);
  }
  /* from: the company's own account, for vouchers that do not say which. date: 2026-12-28. */
  function rows(list, from, date) {
    const [y, m, d] = date.split('-'), day = d + m + y.slice(2);
    return list.map(({ p, b, c }) => {
      const t = tour(p.tourNo), bank = num(b.bankCode);
      return ['P', num(p.ourAcc || from), b.accName.toUpperCase(), bank, num(b.branchCode).padStart(3, '0'), num(b.accNo), c / 100, day, t + '_SEASONS', kind(p, b), t, t + '_' + short(b.accName)];
    });
  }
  let lib;
  const load = () => lib || (lib = new Promise((yes, no) => { const s = document.createElement('script'); s.src = 'vendor/xlsx.full.min.js'; s.onload = () => yes(window.XLSX); s.onerror = () => { lib = null; s.remove(); no(new Error('The Excel part could not be loaded. Check the internet connection and try again.')); }; document.head.append(s); }));
  /* An .xls file laid out like the ones the bank gets now. Everything but the amount is stored as text, so no leading 0 is lost. */
  async function file(data) {
    const X = await load(), ws = {};
    data.forEach((r, i) => r.forEach((v, j) => { if (v !== '') ws[X.utils.encode_cell({ r: i, c: j })] = typeof v === 'number' ? { t: 'n', v, z: '@' } : { t: 's', v, z: '@' }; }));
    ws['!ref'] = 'A1:' + X.utils.encode_cell({ r: data.length - 1, c: 11 });
    ws['!cols'] = [5, 14, 41, 7, 7, 15, 11, 8, 21, 8, 14, 27].map((wch) => ({ wch }));
    return X.write({ SheetNames: ['FILE UPLOAD'], Sheets: { 'FILE UPLOAD': ws } }, { bookType: 'biff8', type: 'array' });
  }
  return { problems, kind, rows, file };
})();
