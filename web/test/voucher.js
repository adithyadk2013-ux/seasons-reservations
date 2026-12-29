/* The printed voucher, taken from Reservation-Voucher-System-Offline.html, plus the amendment number in the title and the logo picture.
   The company settings are passed in instead of being a global. */
window.V=(function(){
var VCSS='.v{background:#fff;color:#111;font:13px/1.4 Cambria,Georgia,serif;padding:18px;border:1px solid #ccc}'
+'.v .hd{display:flex;justify-content:space-between;align-items:flex-start;gap:12px}.v .co b{font-size:21px;font-style:italic;display:block;margin-bottom:2px}'
+'.v .logo{font-size:23px;font-style:italic;font-weight:700;text-align:right;line-height:1.1;color:#333}'
+'.v .logo img{display:block;width:240px;height:auto}'
+'.v .ttl{font:700 17px Arial,Helvetica,sans-serif;border-bottom:3px solid #111;margin:18px 0 8px;padding-bottom:3px}'
+'.v .hn{display:flex;border:1.5px solid #111;margin-bottom:12px;font-style:italic}.v .hn b{padding:5px 9px;border-right:1.5px solid #111}.v .hn span{padding:5px 14px;font-weight:700}'
+'.v .info{display:grid;grid-template-columns:1.25fr 1fr;border:1.5px solid #111}.v .info>div{padding:6px 10px}.v .info>div:first-child{border-right:1.5px solid #111}'
+'.v .kv{display:flex;gap:6px;padding:2px 0}.v .kv b{width:105px;flex:none}.v .kv span{flex:1}'
+'.v .cat{margin-top:14px}.v .cat b{display:inline-block;width:110px}.v .cat i{border:1px solid #bbb;padding:3px 10px;display:inline-block;min-width:150px}'
+'.v table{border-collapse:collapse;margin:6px 0 12px;font-size:12px}.v th,.v td{border:1px solid #bbb;padding:3px 12px;text-align:center}.v th{font-weight:700}'
+'.v .two{display:grid;grid-template-columns:1.15fr 1fr;gap:16px}.v .rm{border:1px solid #bbb;min-height:120px;padding:8px;white-space:pre-wrap}'
+'.v .sec{font-weight:700;margin:12px 0 4px}.v .sg .kv{border-bottom:1px solid #ddd}.v .sg .kv b{width:95px}.v .pre{white-space:pre-wrap;margin:4px 0}'
+'.v .am{min-height:130px;white-space:pre-wrap;padding:4px 2px}.v .am.s{min-height:64px}.v .hl{background:#ffef5c;font-weight:700;padding:1px 3px;-webkit-box-decoration-break:clone;box-decoration-break:clone;-webkit-print-color-adjust:exact;print-color-adjust:exact}.v .why{white-space:pre-wrap;overflow-wrap:anywhere;padding:4px 2px}'
+'.v .pt{border:1px solid #bbb}.v .pt .r{display:flex}.v .pt .r+.r{border-top:1px solid #bbb}.v .pt .r>b{width:130px;padding:6px 8px;flex:none}.v .pt .r>div{padding:6px 8px;flex:1}'
+'.v .ft{text-align:center;font-weight:700;margin-top:14px}';
var TERMS='Payment by Seasons Holidays as per voucher without extras. Extras to be collect direct from client.';
function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
var MO=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
function fd(s){var m=/^(\d{4})-(\d\d)-(\d\d)$/.exec(s||'');return m?m[3]+'-'+MO[+m[2]-1]+'-'+m[1].slice(2):(s||'')}
function cnt(n){n=Number(n)||0;return n>0?String(n).padStart(2,'0'):'-'}
function today(){var d=new Date(),p=function(n){return String(n).padStart(2,'0')};return d.getFullYear()+'-'+p(d.getMonth()+1)+'-'+p(d.getDate())}
function vno(b){return b.voucherNo||b.ref||''}
function kv(k,v){return '<div class="kv"><b>'+k+'</b><span>'+esc(v)+'</span></div>'}
function type(b){var t=String(b.type||'New Booking');return t==='Amendment'&&b.amendNo?t+' '+b.amendNo:t}
/* Only these two can have a reason. It is optional: without one, nothing about it is printed. */
function hasReason(t){return t==='Amendment'||t==='Cancellation'}
function voucherHTML(b,S){
 var why=hasReason(b.type)?String(b.reason||'').trim():'';
 /* The category stands to the left of its rooms. A booking made before that has one category, printed above the table. */
 var list=b.rooms||[],cats=list.some(function(r){return r.cat});
 function cat(r,i){if(!cats||(i&&r.cat&&list[i-1].cat===r.cat))return '';var n=1;while(r.cat&&list[i+n]&&list[i+n].cat===r.cat)n++;return '<td'+(n>1?' rowspan="'+n+'"':'')+' style="overflow-wrap:anywhere">'+esc(r.cat)+'</td>'}
 var rooms=list.map(function(r,i){return '<tr>'+cat(r,i)+'<td>'+esc(r.type)+'</td><td>'+esc(r.n)+'</td><td>'+esc(r.basis)+'</td><td>'+esc(r.cur)+'</td><td>'+esc(r.rate)+'</td></tr>'}).join('');
 /* A child of 0 years is printed as an infant, with the months. Older vouchers have a number of infants of their own, added to these. */
 var age=b.childAges?String(b.childAges).split('|'):[],baby=age.filter(function(a){return /^(0|\d+m)$/.test(a)}),kids=age.filter(function(a){return baby.indexOf(a)<0}),had=Number(b.infants)||0,inf=baby.length+had;
 /* The ages, such as 02 (5 yrs, 8 yrs). */
 function old(t){return t.some(Boolean)?' ('+t.map(function(a){var m=/^(\d+)m$/.exec(a);return a===''?'-':m?(m[1]==='0'?'under 1 month':m[1]+(m[1]==='1'?' month':' months')):a==='0'?'under 1 yr':a+(a==='1'?' yr':' yrs')}).join(', ')+')':''}
 /* Printed on every voucher, whatever an old booking has saved. */
 var instr=String(b.otherInstr||'').split('\n').filter(function(x){return x.trim()}).map(function(x){return '• '+esc(x.trim())}).join('<br>');
 var sg=[['Avb Con By',b.avbBy||S.avb],['Rate Con By',b.rateBy||S.rate],['File Handler',b.fileHandler||S.fh],['Reservation',b.reservation||S.res]].map(function(x){return kv(x[0],x[1])}).join('');
 /* Only the words are marked, not the space around them. */
 function mark(t){return String(t||'').split('\n').map(function(l){return l.trim()?'<span class="hl">'+esc(l.trim())+'</span>':''}).join('\n')}
 /* The same red band as on a cancelled payment voucher; the reason stands in it. */
 var off=b.type==='Cancellation'?'<div style="border:3px solid #b3261e;color:#b3261e;font:700 20px Arial,sans-serif;text-align:center;letter-spacing:2px;padding:6px;margin-bottom:12px">CANCELLED'+(why?'<div style="font-size:12px;font-weight:400;letter-spacing:0;white-space:pre-wrap;overflow-wrap:anywhere">'+esc(why)+'</div>':'')+'</div>':'';
 return '<div class="v">'+off+'<div class="hd"><div class="co"><b>'+esc(S.name)+'</b>'+esc(S.addr)+'<br>Tel : '+esc(S.tel)+'<br>Email : '+esc(S.email)+'<br>Web : '+esc(S.web)+'</div><div class="logo"><img src="'+LOGO+'" alt="'+esc(S.logo||S.name)+'"></div></div>'
 +'<div class="ttl">RESERVATION VOUCHER &nbsp;&nbsp;–&nbsp;&nbsp; '+esc(type(b).toUpperCase())+'</div>'
 +'<div class="hn"><b>Hotel Name</b><span>'+esc(b.hotel)+'</span></div>'
 +'<div class="info"><div>'+kv('Tour No',b.tourNo)+kv('Guest Name',b.guest)+kv('Nationality',b.nationality)+kv('Check In Date',fd(b.checkin))+kv('No of Nights',b.nights)+'</div>'
 +'<div>'+kv('Date',fd(b.date))+kv('Voucher No',vno(b))+kv('Adults',cnt(b.adults))+kv('Children',cnt(baby.length?Math.max(0,(Number(b.children)||0)-baby.length):b.children)+old(kids))+(inf>0?kv('Infants',cnt(inf)+(had?'':old(baby))):'')+'</div></div>'
 +(cats?'<div style="height:8px"></div>':'<div class="cat"><b>Room Category</b><i>'+esc(b.category)+'</i></div>')
 +'<table><tr>'+(cats?'<th>Room Category</th>':'')+'<th>Room Type</th><th>No of Rooms</th><th>Basis</th><th>Currency</th><th>Room Rates</th></tr>'+rooms+'</table>'
 +'<div class="two"><div><div class="sec">Remarks / Special Requests</div><div class="rm">'+mark(b.remarks)+'</div></div>'
 +'<div class="sg" style="padding-top:22px">'+sg+'<div class="pre" style="margin-top:12px">For payment inquiries, please contact:</div><div class="pre" style="margin-top:10px">'+esc(S.pay)+'</div></div></div>'
 +(why&&!off?'<div class="sec" style="margin-top:16px">Reason for '+b.type+'</div><div class="why">'+mark(why)+'</div>':'')
 /* The reason says the same, so this is printed only for older vouchers that have it. */
 +(b.amend?'<div class="sec" style="margin-top:16px">Amendment Remarks</div><div class="am'+(why||off?' s':'')+'">'+esc(b.amend)+'</div>':'<div style="height:16px"></div>')
 +'<div class="pt"><div class="r"><b>Payments Terms</b><div><b>'+TERMS+'</b></div></div><div class="r"><b style="color:#444;font-weight:400">Other Instructions</b><div>'+instr+'</div></div></div>'
 +'<div class="ft">'+esc(S.foot)+'</div></div>';
}
return {terms:TERMS,css:VCSS,esc:esc,fd:fd,today:today,vno:vno,type:type,hasReason:hasReason,html:voucherHTML};
})();
