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
      <span class="grow"></span><button class="btn" data-act="noBillReturn">${ic('rotate-ccw')}${t('return_no_bill')}</button>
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
  RET = { s, lines: s.items.map((it, i) => ({ it, max: left[i], q: 0, cond: 'ok' })), mode: s.cust ? 'credit' : 'cash', exp: '' };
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
    body: `<div class="table-wrap"><table><thead><tr><th>${t('item')}</th><th class="n">${t('sold')}</th><th class="n">${t('return_qty')}</th><th></th><th>${t('condition')}</th></tr></thead><tbody>
      ${RET.lines.map((l, i) => `<tr><td><div class="cell-item">${pic(DB.get('products', l.it.pid) || { icon: l.it.icon })}<div><b>${esc(iname(l.it))}</b><small>${money(l.it.r)} / ${unitLbl(l.it.u)}</small></div></div></td>
        <td class="n">${fmtQty(l.it.q, l.it.u)}</td>
        <td class="n" style="width:170px">${l.max > 0 ? `<input inputmode="decimal" autocomplete="off" data-ri="${i}" value="${l.q ? (l.it.u === 'kg' ? Math.round(l.q * 1000) : l.q) : ''}" placeholder="${l.it.u === 'kg' ? t('u_g') : t('u_pcs')}" style="text-align:right">` : `<span class="badge">${t('all_returned')}</span>`}</td>
        <td>${l.max > 0 ? `<button class="btn sm" data-act="retAll" data-i="${i}">${t('all')}</button>` : ''}</td>
        <td>${l.max > 0 ? condBtn('retCond', i, l.cond) : ''}</td></tr>`).join('')}
      </tbody></table></div>
      ${RET.lines.filter(l => l.max > 0).length > 1 ? `<button class="btn" data-act="retEverything" style="margin-top:10px">${ic('rotate-ccw', 'ic-sm')}${t('return_everything')}</button>` : ''}
      ${refundSeg('retMode', RET.mode, !!s.cust)}
      <label class="field" style="margin-top:12px;max-width:320px"><span>${t('return_expiry')} <small>${t('optional')}</small></span><input id="retExp" type="date" value="${esc(RET.exp)}" style="width:100%"></label>
      <div class="change neutral" id="retAmt"></div>`,
    foot: `${btnCancel()}<button class="btn primary lg" data-act="retSave">${ic('check')}${t('save_return')}</button>`
  }), 'wide');
  $$('[data-ri]').forEach(inp => inp.addEventListener('input', () => {
    const l = RET.lines[+inp.dataset.ri]; let v = num(inp.value);
    if (l.it.u === 'kg') v = v / 1000;
    l.q = Math.max(0, Math.min(v, l.max)); updRet();
  }));
  updRet();
}
function updRet() { const a = retAmount(), el = $('#retAmt'); if (el) el.innerHTML = `<span>${t('refund')}</span><span class="num">${money(a)}</span>`; }
/* shared by both return windows */
const condBtn = (act, i, cond) => `<button class="btn sm ${cond === 'waste' ? 'danger-ghost' : ''}" data-act="${act}" data-i="${i}">${cond === 'waste' ? ic('triangle-alert', 'ic-sm') + t('cond_damaged') : ic('check', 'ic-sm') + t('cond_good')}</button>`;
const refundSeg = (act, mode, cust) => `<div class="seg" style="margin-top:14px"><button class="${mode === 'cash' ? 'on' : ''}" data-act="${act}" data-m="cash">${ic('banknote')}${t('cash_back')}</button>
  <button class="${mode === 'upi' ? 'on' : ''}" data-act="${act}" data-m="upi">${ic('smartphone')}${t('upi_back')}</button>
  ${cust ? `<button class="${mode === 'credit' ? 'on' : ''}" data-act="${act}" data-m="credit">${ic('book-open')}${t('less_udhaar')}</button>` : ''}</div>`;
/* money back: cash leaves the galla, UPI / bank does not, udhaar lowers the khata */
const refundPays = (mode, refund) => ({
  mode, pays: { cash: mode === 'cash' ? -refund : 0, upi: mode === 'upi' ? -refund : 0, card: 0 },
  paid: mode === 'credit' ? 0 : -refund, due: mode === 'credit' ? -refund : 0
});
/* damaged goods that came back: in the stock for a moment (the return), then out as a loss at cost */
function returnWaste(rec) {
  for (const it of rec.items) {
    if (it.cond !== 'waste') continue;
    const back = -num(it.q), parts = it.cb && it.cb.length ? it.cb.map(c => [c.pid, num(c.q) * back]) : [[it.pid, back]];
    for (const [pid, q] of parts) if (q > 0) DB.put('stock', { id: uid(), date: rec.date, pid, type: 'waste', qty: -r3(q), reason: 'returned', ref: rec.id, note: rec.no });
  }
}
function saveReturn() {
  const s = RET.s, lines = RET.lines.filter(l => l.q > 0), exp = ($('#retExp') || {}).value || '';
  if (!lines.length) { beepErr(); return toast(t('enter_qty'), 'err'); }
  const items = lines.map(l => {
    const share = l.q / num(l.it.q);
    const it = { ...l.it, q: -r3(l.q), a: -r2(num(l.it.a) * share), tx: -r2(num(l.it.tx) * share), cond: l.cond };
    if (it.cb) it.cb = it.cb.map(c => ({ ...c }));
    if (exp && l.cond !== 'waste') it.exp = exp; else delete it.exp;
    return it;
  });
  const refund = retAmount(), sub = r2(items.reduce((a, i) => a + i.a, 0)); // sub is negative
  const ratio = s.sub ? s.total / s.sub : 1, afterDisc = r2(-sub * ratio);       // what the items cost after the bill's discount
  const disc = r2(-(-sub - afterDisc));                                          // the discount share given back (negative, like sub)
  const mode = RET.mode === 'credit' && !s.cust ? 'cash' : RET.mode;
  const balBefore = s.cust ? balances()[s.cust] || 0 : 0;
  const rec = {
    id: uid(), kind: 'return', ret: s.id, no: nextNo(true), date: Date.now(), items, sub, disc, round: r2(-refund + afterDisc), total: -refund,
    ...refundPays(mode, refund),
    given: 0, cust: s.cust || '', custName: s.custName || '', custGst: s.custGst || '', tax: s.tax ? r2(items.reduce((a, i) => a + i.tx, 0)) : 0, dev: CFG.dev || ''
  };
  if (s.cust) rec.bal = r2(balBefore + rec.due);
  DB.put('sales', rec); returnWaste(rec);
  RET = null; closeModal(); beep();
  toast(t('return_saved') + ' ' + money(refund), 'ok');
  if (mode === 'cash') speak(t('say_change', { amt: sayAmount(refund) }));
  render(); viewBill(rec.id);
}

/* ---------- return without the bill (customer lost it): items at today's rate ---------- */
let NB = null;
function noBillReturn() { NB = { lines: [], mode: 'cash', exp: '' }; drawNoBill(); }
const nbTotal = () => NB.lines.reduce((a, l) => a + r2(num(l.q) * num(l.r)), 0);
function nbRead() {
  if (!NB) return;
  $$('[data-nq]').forEach(i => { const l = NB.lines[+i.dataset.nq], v = num(i.value); l.q = l.u === 'kg' ? v / 1000 : v; l.raw = i.value; });
  $$('[data-nr]').forEach(i => { NB.lines[+i.dataset.nr].r = num(i.value); });
  const e = $('#nbExp'); if (e) NB.exp = e.value;
}
function drawNoBill() {
  openModal(dlg({
    title: t('return_no_bill'), icon: 'rotate-ccw',
    body: `<p class="muted" style="margin-top:0">${t('return_no_bill_help')}</p>
      <label class="search" style="max-width:none">${ic('search')}<input id="nbQ" placeholder="${t('search_product')}" autocomplete="off" autofocus></label>
      <div class="plist" id="nbList" style="margin:8px 0 12px"></div>
      ${NB.lines.length ? `<div class="table-wrap"><table><thead><tr><th>${t('item')}</th><th class="n">${t('return_qty')}</th><th class="n">${t('rate')} ₹</th><th>${t('condition')}</th><th></th></tr></thead><tbody>
        ${NB.lines.map((l, i) => { const p = DB.get('products', l.pid); return `<tr><td><div class="cell-item">${pic(p)}<b>${esc(pname(p))}</b></div></td>
          <td class="n"><input data-nq="${i}" inputmode="decimal" autocomplete="off" value="${esc(l.raw ?? '')}" placeholder="${l.u === 'kg' ? t('u_g') : t('u_pcs')}" style="width:100px;text-align:right"></td>
          <td class="n"><input data-nr="${i}" inputmode="decimal" autocomplete="off" value="${num(l.r)}" style="width:100px;text-align:right"><small class="muted"> / ${unitLbl(l.u)}</small></td>
          <td>${condBtn('nbCond', i, l.cond)}</td>
          <td class="n"><button class="btn sm icon ghost" data-act="nbDel" data-i="${i}" aria-label="${t('delete')}">${ic('trash-2', 'ic-sm')}</button></td></tr>`; }).join('')}
        </tbody></table></div>` : ''}
      ${refundSeg('nbMode', NB.mode, false)}
      <label class="field" style="margin-top:12px;max-width:320px"><span>${t('return_expiry')} <small>${t('optional')}</small></span><input id="nbExp" type="date" value="${esc(NB.exp)}" style="width:100%"></label>
      <div class="change neutral" id="nbAmt"></div>`,
    foot: `${btnCancel()}<button class="btn primary lg" data-act="nbSave">${ic('check')}${t('save_return')}</button>`
  }), 'wide');
  const q = $('#nbQ'), list = () => {
    const v = normQ(q.value), code = asciiDigits(q.value.trim());
    const exact = code && DB.all('products').find(p => p.barcode && p.barcode === code);
    if (exact) { q.value = ''; return nbAdd(exact.id); }
    const found = v ? DB.all('products').filter(p => matchQ(v, p.name.en, p.name.gu, p.name.hi, p.barcode, p.plu)).slice(0, 6) : [];
    $('#nbList').innerHTML = found.map(p => `<button class="pitem" data-act="nbAdd" data-id="${esc(p.id)}">${pic(p)}<span class="grow"><b>${esc(pname(p))}</b></span><span class="num">${money(p.price)} / ${unitLbl(p.unit)}</span>${ic('plus', 'ic-sm')}</button>`).join('');
  };
  q.addEventListener('input', list);
  $$('[data-nq],[data-nr]').forEach(i => i.addEventListener('input', () => { nbRead(); nbUpd(); }));
  nbUpd();
}
function nbUpd() { const el = $('#nbAmt'); if (el) el.innerHTML = `<span>${t('refund')}</span><span class="num">${money(Math.round(nbTotal()))}</span>`; }
function nbAdd(pid) {
  nbRead();
  const p = DB.get('products', pid); if (!p) return;
  NB.lines.push({ pid, u: p.unit, q: p.unit === 'kg' ? 0 : 1, raw: p.unit === 'kg' ? '' : '1', r: num(p.price), cond: 'ok' });
  drawNoBill();
}
function nbSave() {
  nbRead();
  const lines = NB.lines.filter(l => num(l.q) > 0 && num(l.r) >= 0);
  if (!lines.length) { beepErr(); return toast(t('enter_qty'), 'err'); }
  let sumA = 0, tax = 0;
  const items = lines.map(l => {
    const p = DB.get('products', l.pid), q = r3(l.q), a = r2(q * num(l.r)), it = makeLine(p, -q, num(l.r), -a), g = CFG.gstOn ? num(it.g) : 0;
    it.tx = g ? -r2(a - a / (1 + g / 100)) : 0; it.cond = l.cond;
    if (NB.exp && l.cond !== 'waste') it.exp = NB.exp;
    sumA += a; tax += it.tx; return it;
  });
  sumA = r2(sumA);
  const refund = Math.round(sumA);
  const rec = { id: uid(), kind: 'return', ret: '', no: nextNo(true), date: Date.now(), items, sub: -sumA, disc: 0, round: r2(-refund + sumA), total: -refund,
    ...refundPays(NB.mode, refund), given: 0, cust: '', custName: '', custGst: '', tax: CFG.gstOn ? r2(tax) : 0, dev: CFG.dev || '' };
  DB.put('sales', rec); returnWaste(rec);
  const mode = NB.mode; NB = null; closeModal(); beep();
  toast(t('return_saved') + ' ' + money(refund), 'ok');
  if (mode === 'cash') speak(t('say_change', { amt: sayAmount(refund) }));
  render(); viewBill(rec.id);
}

Object.assign(ACT, {
  billF: el => { S.billF = el.dataset.f; RENDER.bills(); },
  billDay: el => { const d = +el.dataset.d; S.billDay = d ? ymd(addDays(fromYmd(S.billDay), d)) : ymd(Date.now()); RENDER.bills(); },
  viewBill: (el, e) => { if (e && e.target.closest('[data-act="printBill"]')) return; viewBill(el.dataset.id); },
  cancelBill: el => needPin(() => (((DB.get('sales', el.dataset.id) || {}).date || 0) < dayStart(Date.now()) ? toast(t('old_bill_help'), 'err') : confirmBox(t('cancel_confirm'), () => {
    const gone = [el.dataset.id];
    DB.del('sales', el.dataset.id);
    for (const r of DB.all('sales')) if (r.ret === el.dataset.id) { DB.del('sales', r.id); gone.push(r.id); } // returns of a cancelled bill go too
    for (const m of DB.all('stock')) if (m.ref && gone.includes(m.ref)) DB.del('stock', m.id);       // and their damaged-goods moves
    toast(t('cancelled'), 'ok'); render();
  }, true, t('cancel_bill')))),
  returnBill: el => needPin(() => returnBill(el.dataset.id)),
  retAll: el => { const l = RET.lines[+el.dataset.i]; l.q = l.max; const inp = $(`[data-ri="${el.dataset.i}"]`); if (inp) inp.value = l.it.u === 'kg' ? Math.round(l.q * 1000) : l.q; updRet(); },
  retEverything: () => RET.lines.forEach((l, i) => { if (l.max > 0) ACT.retAll({ dataset: { i: String(i) } }); }),
  retMode: el => { RET.mode = el.dataset.m; $$('[data-act="retMode"]').forEach(b => b.classList.toggle('on', b === el)); },
  retCond: el => { const l = RET.lines[+el.dataset.i]; l.cond = l.cond === 'waste' ? 'ok' : 'waste'; el.outerHTML = condBtn('retCond', el.dataset.i, l.cond); },
  noBillReturn: () => needPin(() => noBillReturn()),
  nbAdd: el => nbAdd(el.dataset.id),
  nbDel: el => { nbRead(); NB.lines.splice(+el.dataset.i, 1); drawNoBill(); },
  nbCond: el => { const l = NB.lines[+el.dataset.i]; l.cond = l.cond === 'waste' ? 'ok' : 'waste'; el.outerHTML = condBtn('nbCond', el.dataset.i, l.cond); },
  nbMode: el => { NB.mode = el.dataset.m; $$('[data-act="nbMode"]').forEach(b => b.classList.toggle('on', b === el)); },
  nbSave: () => nbSave(),
  retSave: () => saveReturn()
});
