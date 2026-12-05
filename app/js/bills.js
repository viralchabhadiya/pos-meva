/* Sukhameva POS — BILLS: day list, filters, bill view, reprint, WhatsApp, cancel, return items. */
'use strict';

RENDER.bills = function () {
  const from = fromYmd(S.billDay), to = addDays(from, 1), q = S.billQ.toLowerCase().trim();
  const day = DB.raw('sales').filter(s => s.date >= from && s.date < to);
  const F = {
    all: () => true, cash: s => salePays(s).cash > 0 && !isReturn(s), upi: s => salePays(s).upi > 0, card: s => salePays(s).card > 0,
    credit: s => s.due > 0, returns: s => isReturn(s), cancelled: s => s.deleted
  };
  const list = day.filter(F[S.billF] || F.all)
    .filter(s => !q || String(s.no).toLowerCase().includes(q) || (s.custName || '').toLowerCase().includes(q))
    .sort((a, b) => b.date - a.date);
  const live = day.filter(s => !s.deleted);
  const sale = live.filter(s => !isReturn(s));
  const chip = (k, label) => `<button class="chip ${S.billF === k ? 'on' : ''}" data-act="billF" data-f="${k}">${label}</button>`;
  $('#main').innerHTML = `
    <div class="toolbar">
      <div class="row" style="gap:6px"><button class="btn icon" data-act="billDay" data-d="-1" aria-label="${t('previous_day')}">${ic('chevron-left')}</button>
        <input type="date" id="billDay" value="${S.billDay}" aria-label="${t('date')}">
        <button class="btn icon" data-act="billDay" data-d="1" aria-label="${t('next_day')}">${ic('chevron-right')}</button>
        <button class="btn" data-act="billDay" data-d="0">${ic('calendar', 'ic-sm')}${t('today')}</button></div>
      <label class="search">${ic('search')}<input id="billQ" placeholder="${t('search_bill')}" value="${esc(S.billQ)}"></label>
    </div>
    <div class="kpis">
      ${kpi('receipt', t('bills'), sale.length, 'info')}
      ${kpi('wallet', t('total_sale'), money(live.reduce((a, s) => a + num(s.total), 0)), 'brand')}
      ${kpi('book-open', t('udhaar_given'), money(live.reduce((a, s) => a + Math.max(0, num(s.due)), 0)), 'warn')}
      ${kpi('rotate-ccw', t('returns'), money(live.filter(isReturn).reduce((a, s) => a - num(s.total), 0)), 'bad')}
    </div>
    <div class="chips" style="margin-bottom:12px">${chip('all', t('all'))}${chip('cash', t('cash'))}${chip('upi', t('upi'))}${chip('card', t('card'))}${chip('credit', t('udhaar'))}${chip('returns', t('returns'))}${chip('cancelled', t('cancelled'))}</div>
    ${list.length ? `<div class="table-wrap"><table><thead><tr><th>${t('bill_no')}</th><th>${t('time')}</th><th>${t('customer')}</th><th>${t('payment')}</th><th class="n">${t('total')}</th><th></th></tr></thead><tbody>
    ${list.map(s => `<tr class="click ${s.deleted ? 'void' : ''}" data-act="viewBill" data-id="${s.id}">
      <td><b class="strike">${esc(s.no)}</b>${isReturn(s) ? ` <span class="badge bad">${t('return')}</span>` : ''}${s.deleted ? ` <span class="badge">${t('cancelled')}</span>` : ''}</td>
      <td class="num">${fmtTime(s.date)}</td><td>${esc(s.custName || t('walkin'))}</td>
      <td><span class="row" style="gap:6px">${ic(MODE_ICON[s.mode] || 'wallet', 'ic-sm')}${modeName(s.mode)}${s.due > 0 ? ` <span class="badge warn">${t('udhaar')} ${money(s.due)}</span>` : ''}</span></td>
      <td class="n"><b class="strike">${money(s.total)}</b></td>
      <td class="n"><button class="btn sm icon" data-act="printBill" data-id="${s.id}" aria-label="${t('print')}">${ic('printer', 'ic-sm')}</button></td></tr>`).join('')}
    </tbody></table></div>` : emptyBox('receipt', t('no_bills'))}`;
  $('#billDay').addEventListener('change', e => { S.billDay = e.target.value || ymd(Date.now()); RENDER.bills(); });
  const bq = $('#billQ');
  bq.addEventListener('input', () => { S.billQ = bq.value; const p = bq.selectionStart; RENDER.bills(); const n = $('#billQ'); n.focus(); n.setSelectionRange(p, p); });
};

function viewBill(id) {
  const s = DB.get('sales', id); if (!s) return;
  const canReturn = !s.deleted && !isReturn(s);
  // only today's bills can be cancelled: cancelling an old bill would change an old day's (already counted) galla.
  // Old bills use "Return items" → "Everything", which gives the money back today.
  const canCancel = !s.deleted && s.date >= dayStart(Date.now());
  const rets = DB.all('sales').filter(r => r.ret === s.id);
  openModal(dlg({
    title: `${t(isReturn(s) ? 'return' : 'bill')} ${esc(s.no)}`, icon: 'receipt',
    extra: s.deleted ? `<span class="badge bad">${t('cancelled')}</span>` : '',
    body: `<div class="grid2"><div class="card" style="padding:14px;max-height:60vh;overflow:auto">${billHtml(s)}</div>
      <div class="stack">
        <div class="atiles">
          <button class="atile" data-act="printBill" data-id="${s.id}">${ic('printer')}${t('print')}</button>
          <button class="atile" data-act="waBill" data-id="${s.id}">${ic('message-circle')}WhatsApp</button>
          ${canReturn ? `<button class="atile" data-act="returnBill" data-id="${s.id}">${ic('rotate-ccw')}${t('return_items')}<small>${t('return_help')}</small></button>` : ''}
          ${canCancel ? `<button class="atile" data-act="cancelBill" data-id="${s.id}" style="color:var(--danger)">${ic('ban')}${t('cancel_bill')}<small>${t('cancel_help')}</small></button>` : ''}
        </div>
        ${!s.deleted && !canCancel && canReturn ? `<div class="notice">${ic('info')}<div>${t('old_bill_help')}</div></div>` : ''}
        ${rets.length ? `<div class="notice">${ic('rotate-ccw')}<div>${t('returns')}: ${rets.map(r => `<b>${esc(r.no)}</b> (${money(-r.total)})`).join(', ')}</div></div>` : ''}
      </div></div>`
  }), 'wide');
}

/* ---------- return part of a bill ---------- */
let RET = null;
function returnBill(id) {
  const s = DB.get('sales', id); if (!s) return;
  const left = returnLeft(s);
  RET = { s, lines: s.items.map((it, i) => ({ it, max: left[i], q: 0 })), mode: s.cust ? 'credit' : 'cash' };
  drawReturn();
}
/* money given back: the items' share of the bill after its discount, never more than what is left of the bill;
 * when everything still on the bill comes back, exactly what is left (so a bill can never be refunded twice) */
function retAmount() {
  const s = RET.s, ratio = s.sub ? s.total / s.sub : 1, left = refundLeft(s);
  const open = RET.lines.filter(l => l.max > 0);
  if (open.length && open.every(l => l.q >= l.max - 1e-9)) return left;
  const a = Math.round(RET.lines.reduce((x, l) => x + (l.it.q ? num(l.it.a) * (l.q / num(l.it.q)) : 0), 0) * ratio);
  return Math.max(0, Math.min(a, left));
}
function drawReturn() {
  const s = RET.s;
  openModal(dlg({
    title: t('return_items') + ' — ' + esc(s.no), icon: 'rotate-ccw',
    body: `<div class="table-wrap"><table><thead><tr><th>${t('item')}</th><th class="n">${t('sold')}</th><th class="n">${t('return_qty')}</th><th></th></tr></thead><tbody>
      ${RET.lines.map((l, i) => `<tr><td><div class="cell-item">${pic(DB.get('products', l.it.pid) || { icon: l.it.icon })}<div><b>${esc(iname(l.it))}</b><small>${money(l.it.r)} / ${unitLbl(l.it.u)}</small></div></div></td>
        <td class="n">${fmtQty(l.it.q, l.it.u)}</td>
        <td class="n" style="width:170px">${l.max > 0 ? `<input inputmode="decimal" autocomplete="off" data-ri="${i}" value="${l.q ? (l.it.u === 'kg' ? Math.round(l.q * 1000) : l.q) : ''}" placeholder="${l.it.u === 'kg' ? t('u_g') : t('u_pcs')}" style="text-align:right">` : `<span class="badge">${t('all_returned')}</span>`}</td>
        <td>${l.max > 0 ? `<button class="btn sm" data-act="retAll" data-i="${i}">${t('all')}</button>` : ''}</td></tr>`).join('')}
      </tbody></table></div>
      ${RET.lines.filter(l => l.max > 0).length > 1 ? `<button class="btn" data-act="retEverything" style="margin-top:10px">${ic('rotate-ccw', 'ic-sm')}${t('return_everything')}</button>` : ''}
      <div class="seg" style="margin-top:14px"><button class="${RET.mode === 'cash' ? 'on' : ''}" data-act="retMode" data-m="cash">${ic('banknote')}${t('cash_back')}</button>
        ${s.cust ? `<button class="${RET.mode === 'credit' ? 'on' : ''}" data-act="retMode" data-m="credit">${ic('book-open')}${t('less_udhaar')}</button>` : ''}</div>
      <div class="change neutral" id="retAmt"></div>`,
    foot: `${btnCancel()}<button class="btn primary lg" data-act="retSave">${ic('check')}${t('save_return')}</button>`
  }), 'mid');
  $$('[data-ri]').forEach(inp => inp.addEventListener('input', () => {
    const l = RET.lines[+inp.dataset.ri]; let v = num(inp.value);
    if (l.it.u === 'kg') v = v / 1000;
    l.q = Math.max(0, Math.min(v, l.max)); updRet();
  }));
  updRet();
}
function updRet() { const a = retAmount(), el = $('#retAmt'); if (el) el.innerHTML = `<span>${t('refund')}</span><span class="num">${money(a)}</span>`; }
function saveReturn() {
  const s = RET.s, lines = RET.lines.filter(l => l.q > 0);
  if (!lines.length) { beepErr(); return toast(t('enter_qty'), 'err'); }
  const items = lines.map(l => {
    const share = l.q / num(l.it.q);
    const it = { ...l.it, q: -r3(l.q), a: -r2(num(l.it.a) * share), tx: -r2(num(l.it.tx) * share) };
    if (it.cb) it.cb = it.cb.map(c => ({ ...c }));
    return it;
  });
  const refund = retAmount(), sub = r2(items.reduce((a, i) => a + i.a, 0)); // sub is negative
  const ratio = s.sub ? s.total / s.sub : 1, afterDisc = r2(-sub * ratio);       // what the items cost after the bill's discount
  const disc = r2(-(-sub - afterDisc));                                          // the discount share given back (negative, like sub)
  const credit = RET.mode === 'credit' && s.cust;
  const balBefore = s.cust ? balances()[s.cust] || 0 : 0;
  const rec = {
    id: uid(), kind: 'return', ret: s.id, no: nextNo(true), date: Date.now(), items, sub, disc, round: r2(-refund + afterDisc), total: -refund,
    mode: credit ? 'credit' : 'cash', pays: { cash: credit ? 0 : -refund, upi: 0, card: 0 }, paid: credit ? 0 : -refund, due: credit ? -refund : 0,
    given: 0, cust: s.cust || '', custName: s.custName || '', custGst: s.custGst || '', tax: s.tax ? r2(items.reduce((a, i) => a + i.tx, 0)) : 0, dev: CFG.dev || ''
  };
  if (s.cust) rec.bal = r2(balBefore + rec.due);
  DB.put('sales', rec);
  RET = null; closeModal(); beep();
  toast(t('return_saved') + ' ' + money(refund), 'ok');
  if (!credit) speak(t('say_change', { amt: sayAmount(refund) }));
  render(); viewBill(rec.id);
}

Object.assign(ACT, {
  billF: el => { S.billF = el.dataset.f; RENDER.bills(); },
  billDay: el => { const d = +el.dataset.d; S.billDay = d ? ymd(addDays(fromYmd(S.billDay), d)) : ymd(Date.now()); RENDER.bills(); },
  viewBill: (el, e) => { if (e && e.target.closest('[data-act="printBill"]')) return; viewBill(el.dataset.id); },
  cancelBill: el => needPin(() => (((DB.get('sales', el.dataset.id) || {}).date || 0) < dayStart(Date.now()) ? toast(t('old_bill_help'), 'err') : confirmBox(t('cancel_confirm'), () => {
    DB.del('sales', el.dataset.id);
    for (const r of DB.all('sales')) if (r.ret === el.dataset.id) DB.del('sales', r.id); // returns of a cancelled bill go too
    toast(t('cancelled'), 'ok'); render();
  }, true, t('cancel_bill')))),
  returnBill: el => needPin(() => returnBill(el.dataset.id)),
  retAll: el => { const l = RET.lines[+el.dataset.i]; l.q = l.max; const inp = $(`[data-ri="${el.dataset.i}"]`); if (inp) inp.value = l.it.u === 'kg' ? Math.round(l.q * 1000) : l.q; updRet(); },
  retEverything: () => RET.lines.forEach((l, i) => { if (l.max > 0) ACT.retAll({ dataset: { i: String(i) } }); }),
  retMode: el => { RET.mode = el.dataset.m; $$('[data-act="retMode"]').forEach(b => b.classList.toggle('on', b === el)); },
  retSave: () => saveReturn()
});
