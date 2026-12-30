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
  /* One A5 page on its side: 210 x 148 mm with 8 mm around it leaves 733 x 498 px. Print windows often stay on A4 even with A5 paper
     in the printer, so the page takes whatever size is chosen there and the whole voucher grows with it (A4 has the same shape), filling the sheet.
     The space around it belongs to the voucher, not to the page, which also keeps the browser from printing the date and address. --a makes the writing smaller when there is more to say. */
  const page = '@page{size:landscape;margin:0}', W = 733, H = 496;
  const css = `.v.pv{box-sizing:border-box;width:793px;min-height:559px;padding:29px;font-size:12.5px;line-height:1.35}
.pv .pf{zoom:var(--a);min-height:calc(${H}px / var(--a));display:flex;flex-direction:column}.pv .pf>*{flex:none}
.pv .hd .co b{font-size:19px;margin-bottom:1px}.pv .hd .logo img{width:226px;height:50px}.pv .hd .logo img.cl{width:auto;height:84px;max-width:226px;object-fit:contain}.pv .ttl{font-size:16px;margin:8px 0 7px;padding-bottom:2px}
.pv .hn{margin-bottom:6px}.pv .hn b{box-sizing:border-box;width:92px;flex:none;padding:3px 9px;display:flex;align-items:center}.pv .hn span{padding:3px 12px;min-width:0;overflow-wrap:anywhere}
.pv .info>div{padding:3px 10px;min-width:0}.pv .kv{padding:1px 0}.pv .kv span{min-width:0;overflow-wrap:anywhere}.pv table{width:100%;margin:8px 0 5px}.pv td{overflow-wrap:anywhere}
.pv .two>div{display:flex;flex-direction:column;min-width:0}.pv .sec{margin:5px 0 3px}.pv .rm{flex:1;min-height:58px;padding:5px 8px;overflow-wrap:anywhere}
.pv .sg3{display:flex;gap:26px;margin-top:auto;padding-top:8px;break-inside:avoid}.pv .off{border:3px solid #b3261e;color:#b3261e;font:700 17px Arial,sans-serif;text-align:center;letter-spacing:2px;padding:3px;margin-bottom:7px}
@media print{.v.pv,.vs .v.pv{width:793px;min-height:0;padding:30px;border:0;zoom:min(tan(atan2(100vw,794px)),tan(atan2(100vh,561px)))!important;-webkit-box-decoration-break:clone;box-decoration-break:clone}.pv tr{break-inside:avoid}}`;
  /* The largest writing that still fits the page. A voucher too long even for the smallest goes on to a second page. */
  function fit(h) {
    const box = document.createElement('div'); box.style.cssText = `position:absolute;left:-9999px;top:0;width:${W}px;visibility:hidden`; box.innerHTML = h; document.body.append(box);
    const v = box.querySelector('.pv'), f = box.querySelector('.pf'); v.style.cssText = `width:${W}px;min-height:0;padding:0;border:0`; f.style.minHeight = '0';
    let a = 1; for (; a > 0.62; a -= 0.02) { f.style.setProperty('--a', a.toFixed(2)); if (v.getBoundingClientRect().height <= H) break; }
    box.remove(); return h.replace('--a:1"', `--a:${a.toFixed(2)}"`);
  }
  const html = (p, S, mark) => fit(draw(p, S, mark));
  function draw(p, S, mark) {
    const firm = COMPANIES[p.co], mine = firm && firm.logo; if (firm) S = { ...S, name: firm.name };
    const pic = /^data:image\/png;base64,[\w+/=]+$/.test(mark || '') ? `<img src="${mark}" alt="" style="height:28px;max-width:150px;object-fit:contain;vertical-align:middle;margin-right:12px">` : '';
    const t = full(p), fee = charge(p), away = p.cur && p.cur !== 'LKR', inLkr = away ? lkr(p) : null, coded = (p.lines || []).some((l) => l.c), rows = (p.lines || []).map((l) => `<tr>${coded ? `<td>${esc(l.c)}</td>` : ''}<td style="text-align:left;white-space:pre-wrap">${esc(l.d)}</td><td style="text-align:right;white-space:nowrap">${money(cents(l.a))}</td></tr>`).join('') + (fee && !away ? `<tr>${coded ? '<td></td>' : ''}<td style="text-align:left">Bank charges (CEFT)</td><td style="text-align:right;white-space:nowrap">${money(fee)}</td></tr>` : '');
    /* Under the total of a foreign currency: the same in rupees, and the bank charges, which are always in rupees. */
    const under = (k, v, b) => `<tr><${b}${coded ? ' colspan="2"' : ''} style="text-align:right">${k}</${b}><${b} style="text-align:right;white-space:nowrap">LKR ${money(v)}</${b}></tr>`;
    const conv = !away ? '' : (inLkr === null ? '' : under(`Exchange rate: ${esc(p.cur)} 1 = LKR ${Number(p.rate).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 6 })} &nbsp;·&nbsp; LKR amount`, inLkr, fee ? 'td' : 'th')) + (fee ? under('Bank charges (CEFT)', fee, 'td') + (inLkr === null ? '' : under('Total in LKR', inLkr + fee, 'th')) : '');
    const when = kv('Date', fd(p.date)) + kv('Voucher No', p.no); /* on the left when there is no tour to show there */
    const sign = (k, v) => `<div style="flex:1;text-align:center"><div style="min-height:26px;display:flex;align-items:flex-end;justify-content:center;padding-bottom:3px">${esc(v)}</div><div style="border-top:1px solid #111;padding-top:3px;font-weight:700">${k}</div></div>`;
    return `<div class="v pv"><div class="pf" style="--a:1">${p.cancelled ? `<div class="off">CANCELLED${p.cancelled.why ? `<div style="font-size:12px;font-weight:400;letter-spacing:0">${esc(p.cancelled.why)}</div>` : ''}</div>` : ''}<div class="hd"><div class="co"><b>${esc(S.name)}</b>${esc(S.addr)}<br>Tel : ${esc(S.tel)}<br>Email : ${esc(S.email)}<br>Web : ${esc(S.web)}</div><div class="logo"><img${mine ? ' class="cl"' : ''} src="${mine || LOGO}" alt="${esc(S.name)}"></div></div>
<div class="ttl">PAYMENT VOUCHER</div>
${p.ourAcc ? `<div class="hn"><b>Paid From</b><span>${pic}${[p.ourBank, 'Account ' + p.ourAcc, p.ourCode && 'Bank code ' + p.ourCode].filter(Boolean).map(esc).join(' &nbsp;·&nbsp; ')}</span></div>` : ''}<div class="hn"><b>Pay To</b><span>${esc(p.payTo)}</span></div>
<div class="info"><div>${p.kind === 'other' ? when : kv('Tour No', p.tourNo) + kv('Guest Name', p.guest) + (p.resNo ? kv('Reservation', p.resNo) : '')}</div><div>${p.kind === 'other' ? '' : when}${kv('Payment By', p.method)}${kv('Cheque / Ref', p.refNo)}</div></div>
<table><tr>${coded ? '<th style="width:90px">Expense code</th>' : ''}<th style="text-align:left">Description</th><th style="width:150px;text-align:right">Amount (${esc(p.cur)})</th></tr>${rows}<tr><th${coded ? ' colspan="2"' : ''} style="text-align:right">Total</th><th style="text-align:right;white-space:nowrap">${esc(p.cur)} ${money(t)}</th></tr>${conv}</table>
<div class="kv"><b>In words</b><span>${esc(p.cur)} ${words(t)}</span></div>
<div class="two"><div><div class="sec">Bank details</div><div class="rm">${esc(p.bank)}</div></div><div><div class="sec">Remarks</div><div class="rm">${esc(p.remarks)}</div></div></div>
<div class="sg3">${sign('Prepared By', p.prepBy)}${sign('Approved By', p.appBy)}${sign('Received By', '')}</div></div></div>`;
  }
  return { html, css, page, total, lkr, charge, full, paid, what, money, words, cents };
})();
