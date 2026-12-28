/* The printed payment voucher, in the same style as the reservation voucher (voucher.js holds the styles). */
window.PV = (function () {
  const { esc, fd } = V;
  const kv = (k, v) => `<div class="kv"><b>${k}</b><span>${esc(v)}</span></div>`;
  const cents = (a) => { const n = Math.round(Number(a) * 100); return Number.isFinite(n) ? n : 0; };
  const total = (p) => (p.lines || []).reduce((t, l) => t + cents(l.a), 0);
  const money = (c) => (c / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  /* The amount in rupees, in cents. Null when the exchange rate is not known. */
  const lkr = (p) => { if (!p.cur || p.cur === 'LKR') return total(p); const r = Number(p.rate); return r > 0 && Number.isFinite(r) ? Math.round(Number((total(p) * r).toFixed(4))) : null; };
  /* Bank charges in rupees for a CEFT payment, kept on the voucher. total and lkr are what the payee gets; full and paid also hold the charges. */
  const charge = (p) => cents(p.charge);
  const full = (p) => total(p) + (!p.cur || p.cur === 'LKR' ? charge(p) : 0);
  const paid = (p) => { const n = lkr(p); return n === null ? null : n + charge(p); };
  const what = (p) => [...(p.lines || []).map((l) => l.d), ...(charge(p) ? [`Bank charges (CEFT) LKR ${money(charge(p))}`] : [])];
  const ONES = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'], TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
  const small = (n) => [n > 99 ? ONES[Math.floor(n / 100)] + ' Hundred' : '', n % 100 < 20 ? ONES[n % 100] : (TENS[Math.floor((n % 100) / 10)] + ' ' + ONES[n % 10]).trim()].filter(Boolean).join(n > 99 ? ' and ' : '');
  function words(c) {
    let n = Math.floor(c / 100); const out = [];
    for (const [size, name] of [[1e9, 'Billion'], [1e6, 'Million'], [1e3, 'Thousand']]) { const k = Math.floor(n / size); if (k) out.push((k > 999 ? words(k * 100).replace(/ Only$/, '') : small(k)) + ' ' + name); n %= size; }
    if (n) out.push((out.length && n < 100 ? 'and ' : '') + small(n));
    return (out.join(' ') || 'Zero') + (c % 100 ? ' and Cents ' + small(c % 100) : '') + ' Only';
  }
  function html(p, S, mark) {
    const pic = /^data:image\/png;base64,[\w+/=]+$/.test(mark || '') ? `<img src="${mark}" alt="" style="height:36px;max-width:150px;object-fit:contain;vertical-align:middle;margin-right:12px">` : '';
    const t = full(p), fee = charge(p), away = p.cur && p.cur !== 'LKR', inLkr = away ? lkr(p) : null, rows = (p.lines || []).map((l) => `<tr><td style="text-align:left;white-space:pre-wrap">${esc(l.d)}</td><td style="text-align:right;white-space:nowrap">${money(cents(l.a))}</td></tr>`).join('') + (fee && !away ? `<tr><td style="text-align:left">Bank charges (CEFT)</td><td style="text-align:right;white-space:nowrap">${money(fee)}</td></tr>` : '');
    const sign = (k, v) => `<div style="flex:1;text-align:center"><div style="min-height:34px;display:flex;align-items:flex-end;justify-content:center;padding-bottom:3px">${esc(v)}</div><div style="border-top:1px solid #111;padding-top:4px;font-weight:700">${k}</div></div>`;
    return `<div class="v">${p.cancelled ? `<div style="border:3px solid #b3261e;color:#b3261e;font:700 20px Arial,sans-serif;text-align:center;letter-spacing:2px;padding:6px;margin-bottom:12px">CANCELLED${p.cancelled.why ? `<div style="font-size:12px;font-weight:400;letter-spacing:0">${esc(p.cancelled.why)}</div>` : ''}</div>` : ''}<div class="hd"><div class="co"><b>${esc(S.name)}</b>${esc(S.addr)}<br>Tel : ${esc(S.tel)}<br>Email : ${esc(S.email)}<br>Web : ${esc(S.web)}</div><div class="logo"><img src="${LOGO}" alt="${esc(S.name)}"></div></div>
<div class="ttl">PAYMENT VOUCHER</div>
${p.ourAcc ? `<div class="hn"><b${pic ? ' style="display:flex;align-items:center"' : ''}>Paid From</b><span>${pic}${[p.ourBank, 'Account ' + p.ourAcc, p.ourCode && 'Bank code ' + p.ourCode].filter(Boolean).map(esc).join(' &nbsp;·&nbsp; ')}</span></div>` : ''}<div class="hn"><b>Pay To</b><span>${esc(p.payTo)}</span></div>
<div class="info"><div>${kv('Tour No', p.tourNo)}${kv('Guest Name', p.guest)}${p.resNo ? kv('Reservation', p.resNo) : ''}</div><div>${kv('Date', fd(p.date))}${kv('Voucher No', p.no)}${kv('Payment By', p.method)}${kv('Cheque / Ref', p.refNo)}</div></div>
<table style="width:100%;margin-top:16px"><tr><th style="text-align:left">Description</th><th style="width:150px;text-align:right">Amount (${esc(p.cur)})</th></tr>${rows}<tr><th style="text-align:right">Total</th><th style="text-align:right;white-space:nowrap">${esc(p.cur)} ${money(t)}</th></tr></table>
${inLkr === null ? '' : kv('Exchange rate', `${p.cur} 1 = LKR ${Number(p.rate).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 6 })}`) + kv('LKR amount', 'LKR ' + money(inLkr))}${fee && away ? kv('Bank charges', 'LKR ' + money(fee) + ' (CEFT)') + (inLkr === null ? '' : kv('Total in LKR', 'LKR ' + money(inLkr + fee))) : ''}<div class="kv"><b>In words</b><span>${esc(p.cur)} ${words(t)}</span></div>
<div class="two" style="margin-top:14px"><div><div class="sec">Bank details</div><div class="rm" style="min-height:90px">${esc(p.bank)}</div></div><div><div class="sec">Remarks</div><div class="rm" style="min-height:90px">${esc(p.remarks)}</div></div></div>
<div style="display:flex;gap:26px;margin-top:44px">${sign('Prepared By', p.prepBy)}${sign('Approved By', p.appBy)}${sign('Received By', '')}</div></div>`;
  }
  return { html, total, lkr, charge, full, paid, what, money, words, cents };
})();
