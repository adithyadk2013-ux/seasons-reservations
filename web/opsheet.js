/* The two printed sheets of the operation vouchers: the vehicle log sheet (two A4 pages) and the tour expenses sheet (one).
   Both come from one record, which is one flat record of short texts. Its rows are m0d, m0t, m0k (date, route, km) and x0d, x0c, x0u (what, cost, units). */
window.OS = (() => {
  const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const num = (v) => { const t = String(v ?? '').replace(/,/g, '').trim(), n = Number(t); return t && Number.isFinite(n) ? n : null; };
  const c2 = (n) => Math.round((n + Math.sign(n) * 1e-9) * 100) / 100;
  const money = (n) => (n === null ? '' : n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
  const plain = (n) => (n === null ? '' : n.toLocaleString('en-US', { maximumFractionDigits: 2 }));
  /* 29th December 2026, or 29th Dec 2026 */
  function day(s, short) {
    const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(s || ''); if (!m) return s || '';
    const d = +m[3], th = d > 3 && d < 21 ? 'th' : ['th', 'st', 'nd', 'rd'][d % 10] || 'th', name = MONTHS[+m[2] - 1] || '';
    return `${String(d).padStart(2, '0')}${th} ${short ? name.slice(0, 3) : name} ${m[1]}`;
  }
  const hrs = (t) => (/^\d\d:\d\d$/.test(t || '') ? t.replace(':', '.') + ' hrs' : t || '');
  const pax = (t) => (/^\d+$/.test(t || '') ? t + ' Pax' : t || '');
  const dm = (s) => { const m = /^\d{4}-(\d\d)-(\d\d)$/.exec(s || ''); return m ? m[2] + '/' + m[1] : s || ''; };
  function duration(a, b) { const n = Math.round((Date.parse(b) - Date.parse(a)) / 864e5); return n >= 0 ? `${n}N - ${n + 1}D` : ''; }
  const ROWS = { log: ['m', ['d', 't', 'k']], exp: ['x', ['d', 'c', 'u']] };
  function rows(kind, o) { const [p, ks] = ROWS[kind], l = []; for (let i = 0; i < 200; i++) { const r = Object.fromEntries(ks.map((k) => [k, o[p + i + k] || ''])); if (ks.some((k) => r[k])) l.push(r); } return l; }
  const sum = (l) => (l.some((x) => x !== null) ? c2(l.reduce((t, x) => t + (x || 0), 0)) : null), times = (a, b) => (a === null || b === null ? null : c2(a * b));
  /* Every amount of a log sheet. null is not filled in yet: it stays an empty line, to be written by hand. */
  /* Is anything typed in the fuel advances? */
  const fuel = (o) => [1, 2].some((i) => o['a' + i] || o['d' + i] || o['r' + i]);
  function calc(o) {
    const own = sum(rows('log', o).map((r) => num(r.k))), km = own === null ? num(o.km) : own, cost = times(km, num(o.rate)), bata = times(num(o.bata), num(o.bataN)), park = num(o.park), adj = num(o.adj);
    const total = sum([cost, bata, park, adj]), adv = sum([num(o.a1), num(o.a2)]);
    return { own, km, cost, bata, park, adj, total, adv, bal: total === null ? null : c2(total - (adv || 0)) };
  }
  const line = (r) => times(num(r.c), num(r.u)), expTotal = (o) => sum(rows('exp', o).map(line));

  const css = `.osp{position:relative;box-sizing:border-box;width:794px;min-height:1122px;padding:48px 60px 30px 78px;background:#fff;color:#111;font:14px/1.3 "Segoe UI",Calibri,Carlito,Arial,sans-serif;text-align:left}.osp *{box-sizing:border-box}.osp+.osp,.od+.od{margin-top:14px}
.osp.xp .sg{margin-top:12px}.osp.xp{padding:50px 58px 26px 64px}.osp .oh{display:flex;justify-content:space-between;align-items:flex-start;gap:16px}.osp .oh b.n{display:block;font-size:20.5px;line-height:1.35}.osp .oh .ad{font-size:12.8px;line-height:1.34}.osp .oh img{width:292px;height:auto;filter:grayscale(1);margin:-6px -18px 0 0}.osp.xp .oh b.n{font-size:22px}
.osp h1{margin:18px 0 0;font-size:20.5px;line-height:1.2;text-decoration:underline;text-underline-offset:3px;text-decoration-thickness:1.5px}.osp.xp h1{margin:0;font-size:22px}
.osp .tn{display:flex;border:1px solid #222;height:35px;line-height:33px;min-width:222px}.osp .tn b{background:#d7d7d7;border-right:1px solid #222;padding:0 8px;flex:none;-webkit-print-color-adjust:exact;print-color-adjust:exact}.osp .tn span{flex:1;padding:0 6px;font-size:20px;white-space:nowrap;text-align:center}
.osp .hr{display:flex;justify-content:space-between;align-items:center;gap:12px}.osp .tk{display:flex;gap:10px}.osp .tk i{display:inline-block;width:14px;height:14px;border:1px solid #222;margin-right:5px;font:700 18px/10px Arial;vertical-align:-1px}
.osp .tk span{white-space:nowrap}.osp .pt{display:flex;align-items:center;gap:16px;font-size:13.5px;line-height:19px}.osp.xp .pt{margin-top:7px}
.osp .f{display:flex;align-items:flex-end;min-width:0;height:31.4px}.osp .f>span:first-child{flex:none;white-space:nowrap}.osp .f .v1{flex:1;min-width:0;border-bottom:1.5px dotted #333;padding:0 6px 0 8px;height:22px;line-height:21px;font-size:14.5px;white-space:nowrap;overflow:hidden}.osp .f .big{font-size:17px;height:24px;line-height:23px}
.osp .two{display:grid;grid-template-columns:278px 300px;justify-content:space-between}.osp .w>span:first-child{width:108px;display:flex}.osp .w>span:first-child::after{content:":";margin-left:auto;padding-right:4px}.osp .r2{display:grid;grid-template-columns:156px 120px;gap:24px}
.osp hr{border:0;border-top:2px solid #111;margin:17px 0 12px}.osp h2{margin:0;font-size:14.5px;line-height:1.3}.osp .adv{display:grid;grid-template-columns:224px 144px 146px;justify-content:space-between}
.osp .pc{display:grid;grid-template-columns:274px 358px;justify-content:space-between;margin-top:10px}.osp .pc .f{height:36px}.osp .pc .f>span:first-child{width:158px;display:flex;align-items:flex-end;white-space:pre}.osp .pc .f>span:first-child::after{content:":";margin-left:auto;padding:0 6px 0 3px}.osp .pc .v1{text-align:right}
.osp .km{display:flex;align-items:flex-end;height:36px;white-space:nowrap;font-size:13.5px}.osp .km u,.osp .bt u{display:inline-block;text-decoration:none;border-bottom:1.5px dotted #333;text-align:center;height:19px;line-height:18px;vertical-align:bottom;overflow:hidden}.osp .of{border:1px solid #444;height:236px;margin-top:10px;padding:4px 6px;font-weight:700;font-size:13px}
.osp .bd{border:1px solid #222;min-height:70px;margin:12px -4px 0 -5px;padding:6px 10px;white-space:pre-wrap;overflow-wrap:anywhere}.osp .bd b{font-size:13px}.osp .bd div{font-size:14.5px;color:#333}.osp .sg{display:flex;justify-content:space-between;gap:24px;margin-top:24px;font-size:13.5px}.osp .sg>div{display:flex;align-items:flex-end;flex:1;min-width:0;font-weight:700;white-space:nowrap}.osp .sg span{flex:1;min-width:0;border-bottom:1.5px dotted #333;margin-left:5px;padding:0 3px;height:21px;line-height:20px;font-weight:400;font-size:14.5px;overflow:hidden}
.osp table{width:100%;border-collapse:collapse;table-layout:fixed}.osp th,.osp td{border:1px solid #222;height:27.3px;padding:2px 6px;font-size:14px;line-height:1.2;overflow-wrap:anywhere}.osp th,.osp .gt{background:#d7d7d7;-webkit-print-color-adjust:exact;print-color-adjust:exact}.osp th{text-align:center;color:#111;font-weight:700}.osp .nr{text-align:right}.osp .ct{text-align:center}.osp.xp td{height:26.4px}.osp .ol{white-space:nowrap;width:0}.osp tr{break-inside:avoid}.osp .gt td{font-weight:700}
@media print{.osp{width:210mm;min-height:0;zoom:1!important;margin:0!important}.od+.od{margin:0}.osp+.osp{break-before:page}body[data-doc=log] .od[data-d=exp],body[data-doc=exp] .od[data-d=log]{display:none}body:not([data-doc]) .od+.od{break-before:page}}`;
  const page = '@page{size:A4;margin:0}';

  const v1 = (v, c = '') => `<span class="v1 ${c}">${esc(v)}</span>`, f = (l, v, c = 'w', big = '') => `<div class="f ${c}"><span>${l}</span>${v1(v, big)}</div>`;
  const tourNo = (o) => `<div class="tn"><b>Tour No</b><span${String(o.tourNo || '').length > 14 ? ' style="font-size:14px"' : ''}>${esc(o.tourNo)}</span></div>`;
  const office = (S) => [['Registered Office', S.opReg || S.addr], ['Operations Office', S.opOff]].filter((x) => x[1]).map(([l, t]) => `<div><b>${l} :</b> ${esc(t)}</div>`).join('');
  const contact = (S) => [['Help Line', S.opTel || S.tel], ['E-mail', S.email], ['Web', S.web]].filter((x) => x[1]).map(([l, t]) => `<b>${l} :</b> ${esc(t)}`);
  const COMPANY = () => (window.COMPANIES && COMPANIES.sw ? COMPANIES.sw.name : ''), logo = () => `<img src="${window.LOGO}" alt="Seasons Holidays">`;
  const sign = (l) => `<div class="sg">${l.map(([t, v]) => `<div>${t} : <span>${esc(v)}</span></div>`).join('')}</div>`;

  const ticks = (l) => `<div class="tk">${l.map(([v, t]) => `<span><i>${v ? '&#10003;' : ''}</i>${t}</span>`).join('')}</div>`;
  /* Printed only when one of them is ticked. The tour expense sheet has the guide too. */
  const paidTo = (o, p) => { const l = [['Own', 'Owner'], ['Chf', 'Chauffeur'], ...(p === 'xp' ? [['Gui', 'Guide']] : [])].map(([k, t]) => [o[p + k], t]); return l.some((x) => x[0]) ? `<div class="pt"><b>Tour Advance paid to :</b>${ticks(l)}</div>` : ''; };

  function log(o, S) {
    const c = calc(o), list = rows('log', o), more = Math.max(0, 32 - list.length), u = (v, w) => `<u style="width:${w}px">${esc(v)}</u>`;
    return `<div class="osp"><div class="oh"><div><b class="n">${esc(COMPANY())}</b><div class="ad">${office(S)}${contact(S).map((t) => `<div>${t}</div>`).join('')}</div></div>${logo()}</div>
<h1>VEHICLE LOG SHEET</h1><div class="hr"><div class="tk">${[['tArr', 'ARRIVAL'], ['tDep', 'DEPARTURE'], ['tRound', 'ROUND TOUR'], ['tTrans', 'TRANSFER']].filter(([k]) => !o.kTrf || k !== 'tRound').map(([k, t]) => `<span><i>${o[k] ? '&#10003;' : ''}</i>${t}</span>`).join('')}</div>${tourNo(o)}</div>
<div class="f"><span><b>Name of Client / Tour:</b></span>${v1(o.name, 'big')}</div>
<div class="two">${f('Duration', duration(o.arr, o.dep))}${f('Pickup From', o.pickup)}
${f('Arrival Date', day(o.arr))}<div class="r2">${f('Flight No :', o.arrF, '')}${f('Time :', hrs(o.arrT), '')}</div>
${f('Departure Date', day(o.dep))}<div class="r2">${f('Flight No :', o.depF, '')}${f('Time :', hrs(o.depT), '')}</div>
${f('No. Of PAX', pax(o.pax))}${f('Nationality', o.nat)}${f('Guide / Chauffeur :', o.kTrf ? o.chf : o.guide, '')}${f('Contact No', o.guideTel)}${f('Driver', o.driver)}${f('Contact No', o.driverTel)}${f('Vehicle No', o.vehicle)}</div>
${o.tTrans && !fuel(o) ? (paidTo(o, 'lg') ? `<hr>${paidTo(o, 'lg')}` : '') : `<hr><div class="hr"><h2>FUEL ADVANCES :</h2>${paidTo(o, 'lg')}</div>` + [1, 2].map((i) => `<div class="adv">${f('Amount Paid', num(o['a' + i]) === null ? '' : 'Rs.' + plain(num(o['a' + i])))}${f('Date :', o['d' + i] ? dm(o['d' + i]) + '/' + o['d' + i].slice(0, 4) : '', '')}${f('Ref :', o['r' + i], '')}</div>`).join('')}
<hr style="margin-bottom:14px"><h2>PAYMENT CALCULATION :</h2><div class="pc"><div>${f('Milage Cost', money(c.cost), '')}<div class="f bt"><span>Bata (Rs.${u(plain(num(o.bata)), 46)} x ${u(plain(num(o.bataN)), 24)} )</span>${v1(money(c.bata))}</div>${f('Parking Tickets', money(c.park), '')}${f('Adjustments', money(c.adj), '')}${f('<b>Total Cost</b>', money(c.total), '')}${f('(Less - Advance Paid)', c.total === null ? '' : money(c.adv), '')}${f('<b>Balance Payment</b>', money(c.bal), '')}</div>
<div><div class="km"><span style="font-size:22px;line-height:20px">[</span>Total Milage : ${u(plain(c.km), 62)}&nbsp;&nbsp; X &nbsp;Rate per km : Rs. ${u(plain(num(o.rate)), 44)} <span style="font-size:22px;line-height:20px">]</span></div><div class="of">Office Use Only :</div></div></div>
<div class="bd"><b>Bank Details</b><div>${esc(o.bank)}</div></div>${sign([['Prepared By', o.prep], ['Checked By', o.check], ['Paid By', o.paid]])}</div>
<div class="osp"><h2 style="margin-bottom:8px">POINT TO POINT MILAGE (KM)</h2><table><colgroup><col style="width:70px"><col><col style="width:91px"></colgroup><thead><tr><th>Date</th><th>Point to Point Milage</th><th style="padding:2px 0">Milage (km)</th></tr></thead><tbody>${list.map((r) => `<tr><td class="ct">${esc(dm(r.d))}</td><td>${esc(r.t)}</td><td class="nr">${esc(plain(num(r.k)))}</td></tr>`).join('')}${'<tr><td></td><td></td><td></td></tr>'.repeat(more)}<tr class="gt"><td colspan="2" class="nr">TOTAL MILAGE</td><td class="nr">${plain(c.own)}</td></tr></tbody></table>
<div class="sg" style="margin-top:46px;gap:90px"><div style="font-weight:400">Chauffeur/Driver Signature : <span></span></div><div style="font-weight:400">Checked By : <span></span></div></div></div>`;
  }
  function exp(o, S) {
    const list = rows('exp', o), pt = paidTo(o, 'xp'), more = Math.max(0, (pt ? 21 : 22) - list.length);
    return `<div class="osp xp"><div class="oh"><div><b class="n">${esc(COMPANY())}.</b><div class="ad">${office(S)}<div class="ol">${contact(S).join(' | ')}</div></div></div>${logo()}</div>
<div class="hr" style="margin:20px 0 6px"><h1>TOUR EXPENSES SHEET</h1>${tourNo(o)}</div>
<div class="f"><span><b>Name of Client / Tour:</b></span>${v1(o.name, 'big')}</div>
<div class="two" style="grid-template-columns:292px 340px;margin-bottom:18px">${f('Arrival Date', day(o.arr, 1))}${f('Departure Date', day(o.dep, 1))}${f('No. Of PAX', pax(o.pax))}${f('Nationality', o.nat)}${f('Guide / Chauffeur :', o.guide, '')}${f('Contact No', o.guideTel)}</div>
<table><colgroup><col><col style="width:108px"><col style="width:91px"><col style="width:139px"></colgroup><thead><tr style="height:46px"><th>Sites / Activities / Lunches</th><th>Cost per Person</th><th>Units</th><th>Total</th></tr></thead><tbody>${list.map((r) => `<tr><td>${esc(r.d)}</td><td class="nr">${money(num(r.c))}</td><td class="ct">${esc(plain(num(r.u)))}</td><td class="nr">${money(line(r))}</td></tr>`).join('')}${'<tr><td></td><td></td><td></td><td></td></tr>'.repeat(more)}<tr class="gt"><td colspan="3" class="nr" style="font-size:19px">TOTAL</td><td class="nr" style="font-size:15px">${money(expTotal(o))}</td></tr></tbody></table>${pt}
<div class="bd" style="margin:8px 0 0;min-height:58px"><b>Bank Details :</b> <span style="font-size:15px;color:#333">${esc(o.bankX)}</span></div>${sign([['Prepared By', o.prep], ['Paid By', o.paid], ['Collected By', o.coll]])}</div>`;
  }
  return { css, page, ROWS, rows, num, money, plain, calc, fuel, line, expTotal, duration, day, html: (o, S = {}) => `${o.kGui ? '' : `<div class="od" data-d="log">${log(o, S)}</div>`}${o.kTrf ? '' : `<div class="od" data-d="exp">${exp(o, S)}</div>`}` };
})();
