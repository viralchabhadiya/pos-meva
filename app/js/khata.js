/* Sukhameva POS — KHATA: customers, udhaar ledger, money received, WhatsApp reminders. */
'use strict';

RENDER.cust = function () {
  const b = balances(), q = normQ(S.custQ), qd = digitsOnly(q);
  const list = DB.all('customers').filter(c => matchQ(q, c.name, c.addr) || (qd.length >= 3 && digitsOnly(c.phone).includes(qd)))
    .sort((a, c) => (b[c.id] || 0) - (b[a.id] || 0) || a.name.localeCompare(c.name));
  const live = DB.all('customers');
  const totalDue = live.reduce((a, c) => a + Math.max(0, b[c.id] || 0), 0);
  const nDue = live.filter(c => (b[c.id] || 0) > 0).length;
  $('#main').innerHTML = `
    <div class="kpis">${kpi('users', t('customers'), live.length, 'info')}${kpi('book-open', t('total_udhaar'), money(totalDue), 'warn')}
      ${kpi('user', t('with_udhaar'), nDue, nDue ? 'bad' : 'ok')}</div>
    <div class="toolbar"><label class="search">${ic('search')}<input id="custQ" placeholder="${t('search_name_phone')}" value="${esc(S.custQ)}"></label>
      <span class="grow"></span>
      ${nDue ? `<button class="btn" data-act="remindAll">${ic('message-circle')}${t('remind_all')}</button>` : ''}
      <button class="btn" data-act="xlsDialog" data-k="cust">${ic('file-spreadsheet')}Excel</button>
      <button class="btn primary" data-act="editCust" data-id="">${ic('user-plus')}${t('new_customer')}</button></div>
    ${list.length ? `<div class="table-wrap"><table><thead><tr><th>${t('name')}</th><th>${t('phone')}</th><th class="n">${t('udhaar')}</th><th></th></tr></thead><tbody>
    ${list.map(c => `<tr class="click" data-act="custLedger" data-id="${c.id}"><td><div class="cell-item"><span class="avatar ${c.type === 'wholesale' ? 'ws' : ''}">${esc(c.name.slice(0, 1).toUpperCase())}</span>
        <div><b>${esc(c.name)}</b><small>${c.type === 'wholesale' ? t('wholesale') : t('retail')}${c.addr ? ' · ' + esc(c.addr) : ''}</small></div></div></td>
      <td class="num">${esc(c.phone || '—')}</td>
      <td class="n">${(b[c.id] || 0) > 0 ? `<span class="badge warn">${money(b[c.id])}</span>` : (b[c.id] || 0) < 0 ? `<span class="badge info">${t('advance')} ${money(-b[c.id])}</span>` : `<span class="badge ok">${ic('check', 'ic-sm')}0</span>`}</td>
      <td class="n"><button class="btn sm primary" data-act="recvPay" data-id="${c.id}">${ic('hand-coins', 'ic-sm')}${t('money_in')}</button></td></tr>`).join('')}
    </tbody></table></div>` : emptyBox('users', t('no_customers'))}`;
  const cq = $('#custQ');
  cq.addEventListener('input', () => { S.custQ = cq.value; const pos = cq.selectionStart; RENDER.cust(); const n = $('#custQ'); n.focus(); n.setSelectionRange(pos, pos); });
};

function editCust(id) {
  const c = id ? DB.get('customers', id) : null;
  openModal(dlg({
    title: t(c ? 'edit_customer' : 'new_customer'), icon: c ? 'pencil' : 'user-plus',
    body: `<div class="form"><label class="field"><span>${t('name')} *</span><input id="cfName" value="${esc(c ? c.name : '')}" autofocus></label>
      <label class="field"><span>${t('phone')}</span><input id="cfPhone" inputmode="tel" value="${esc(c ? c.phone || '' : '')}"></label>
      <label class="field full"><span>${t('address')}</span><input id="cfAddr" value="${esc(c ? c.addr || '' : '')}"></label>
      <label class="field"><span>${t('cust_type')}</span><select id="cfType"><option value="retail">${t('retail')}</option>
        <option value="wholesale" ${c && c.type === 'wholesale' ? 'selected' : ''}>${t('wholesale')}</option></select></label>
      <label class="field"><span>${t('old_udhaar')} (₹)</span><input id="cfOpen" inputmode="decimal" autocomplete="off" value="${c ? c.opening || 0 : 0}"></label>
      <label class="field"><span>${t('credit_limit')} (₹)</span><input id="cfLimit" inputmode="decimal" autocomplete="off" value="${c && num(c.limit) ? c.limit : ''}" placeholder="${t('no_limit')}"></label>
      <label class="field"><span>GSTIN <small>${t('optional')}</small></span><input id="cfGst" value="${esc(c ? c.gstin || '' : '')}"></label></div>`,
    foot: `${c ? `<button class="btn danger-ghost lg" data-act="delCust" data-id="${c.id}" style="margin-right:auto">${ic('trash-2')}${t('delete')}</button>` : ''}
      ${btnCancel()}<button class="btn primary lg" data-act="saveCust" data-id="${c ? c.id : ''}">${ic('check')}${t('save')}</button>`
  }), 'mid');
}
function saveCust(id) {
  const name = $('#cfName').value.trim();
  if (!name) return toast(t('name_required'), 'err');
  const c = id ? DB.get('customers', id) : { id: uid(), created: Date.now() };
  Object.assign(c, { name, phone: $('#cfPhone').value.trim(), addr: $('#cfAddr').value.trim(), opening: num($('#cfOpen').value),
    type: $('#cfType').value, limit: num($('#cfLimit').value), gstin: $('#cfGst').value.trim().toUpperCase() });
  DB.put('customers', c); closeModal(); toast(t('saved'), 'ok');
  if (S.screen === 'cust') RENDER.cust();
}
function custLedger(id) {
  const c = DB.get('customers', id); if (!c) return;
  const rows = [];
  if (num(c.opening)) rows.push({ date: c.created || 0, txt: t('old_udhaar'), icon: 'book-open', plus: num(c.opening), minus: 0 });
  for (const s of DB.all('sales')) if (s.cust === id) rows.push({ date: s.date, icon: isReturn(s) ? 'rotate-ccw' : 'receipt',
    txt: `${t(isReturn(s) ? 'return' : 'bill')} ${esc(s.no)} · ${money(Math.abs(s.total))}`, plus: Math.max(0, num(s.due)), minus: Math.max(0, -num(s.due)), sid: s.id });
  for (const p of DB.all('payments')) if (p.cust === id) rows.push({ date: p.date, icon: 'hand-coins', txt: `${t('money_in')} · ${t(p.mode === 'upi' ? 'upi' : 'cash')}${p.note ? ' · ' + esc(p.note) : ''}`, plus: 0, minus: num(p.amt), pid: p.id });
  rows.sort((a, b) => a.date - b.date);
  let run = 0; for (const r of rows) { run = r2(run + r.plus - r.minus); r.bal = run; }
  const bought = DB.all('sales').filter(s => s.cust === id).reduce((a, s) => a + num(s.total), 0);
  openModal(dlg({
    title: esc(c.name), icon: 'book-open',
    extra: `<span class="badge ${run > 0 ? 'warn' : 'ok'}" style="height:30px;font-size:15px">${t('udhaar')} ${money(run)}</span>`,
    body: `<div class="row" style="margin-bottom:14px"><span class="muted">${ic('phone', 'ic-sm')} ${esc(c.phone || '—')}${c.addr ? ' · ' + esc(c.addr) : ''} · ${t('total_bought')} ${money(bought)}${num(c.limit) ? ' · ' + t('credit_limit') + ' ' + money(c.limit) : ''}</span></div>
      <div class="row" style="margin-bottom:14px">
        <button class="btn primary lg" data-act="recvPay" data-id="${c.id}">${ic('hand-coins')}${t('money_in')}</button>
        ${c.phone && run > 0 ? `<button class="btn lg" data-act="waRemind" data-id="${c.id}">${ic('message-circle')}${t('remind')}</button>` : ''}
        <button class="btn lg" data-act="editCust" data-id="${c.id}">${ic('pencil')}${t('edit')}</button></div>
      ${rows.length ? `<div class="table-wrap"><table class="ledger"><thead><tr><th class="d">${t('date')}</th><th>${t('detail')}</th><th class="n">${t('udhaar')} +</th><th class="n">${t('paid')} −</th><th class="n">${t('balance')}</th><th></th></tr></thead><tbody>
      ${rows.slice().reverse().map(r => `<tr><td class="num d">${r.date ? fmtDate(r.date) : ''}</td><td><span class="row" style="gap:6px;flex-wrap:nowrap">${ic(r.icon, 'ic-sm')}${r.txt}</span>${r.date ? `<small class="dsub muted num">${fmtDate(r.date)}</small>` : ''}</td>
        <td class="n">${r.plus ? money(r.plus) : ''}</td><td class="n">${r.minus ? money(r.minus) : ''}</td><td class="n"><b>${money(r.bal)}</b></td>
        <td class="n">${r.sid ? `<button class="btn sm icon ghost" data-act="viewBill" data-id="${r.sid}" aria-label="${t('view')}">${ic('eye', 'ic-sm')}</button>` : r.pid ? `<button class="btn sm icon ghost" data-act="delPay" data-id="${r.pid}" aria-label="${t('delete')}">${ic('trash-2', 'ic-sm')}</button>` : ''}</td></tr>`).join('')}
      </tbody></table></div>` : emptyBox('book-open', t('no_entries'))}`
  }), 'wide');
}
function recvPay(id) {
  const c = DB.get('customers', id); if (!c) return;
  const bal = balances()[id] || 0;
  askNumber({
    title: t('money_in') + ' — ' + c.name, icon: 'hand-coins', unit: '₹', quick: bal > 0 ? [[bal, money(bal) + ' (' + t('full') + ')']] : [],
    top: `<div class="amount-xl" style="font-size:28px;margin-bottom:10px">${t('udhaar')}: ${money(bal)}</div>
      <div class="seg"><button class="on" data-act="payMode" data-m="cash">${ic('banknote')}${t('cash')}</button><button data-act="payMode" data-m="upi">${ic('smartphone')}${t('upi')}</button></div>`,
    hint: v => v ? t('balance') + ': ' + money(bal - v) : '',
    onOk: v => {
      if (!(v > 0)) return toast(t('enter_amount'), 'err');
      const mode = ($('[data-act="payMode"].on') || {}).dataset?.m || 'cash';
      DB.put('payments', { id: uid(), date: Date.now(), cust: id, amt: r2(v), mode });
      closeModal(); beep(1200, .12); toast(t('saved') + ' ' + money(v), 'ok');
      if (S.screen === 'cust') RENDER.cust();
    }
  });
}
const remindText = c => t('remind_msg', { name: c.name, amt: money(balances()[c.id] || 0), shop: CFG.shop }) + (CFG.upi ? '\nUPI: ' + CFG.upi : '');

Object.assign(ACT, {
  editCust: el => editCust(el.dataset.id),
  saveCust: el => saveCust(el.dataset.id),
  delCust: el => needPin(() => {
    const bal = balances()[el.dataset.id] || 0;
    confirmBox(bal ? t('udhaar_left', { amt: money(bal) }) : t('delete_confirm'), () => { DB.del('customers', el.dataset.id); render(); }, true, t('delete'));
  }),
  custLedger: el => custLedger(el.dataset.id),
  recvPay: el => recvPay(el.dataset.id),
  payMode: el => $$('[data-act="payMode"]').forEach(b => b.classList.toggle('on', b === el)),
  delPay: el => needPin(() => confirmBox(t('delete_confirm'), () => { const p = DB.get('payments', el.dataset.id); DB.del('payments', el.dataset.id); render(); if (p) custLedger(p.cust); }, true, t('delete'))),
  waRemind: el => { const c = DB.get('customers', el.dataset.id); if (c) waOpen(c.phone, remindText(c)); },
  remindAll: () => {
    const b = balances(), list = DB.all('customers').filter(c => (b[c.id] || 0) > 0 && c.phone);
    openModal(dlg({ title: t('remind_all'), icon: 'message-circle',
      body: list.length ? `<p class="muted">${t('remind_all_help')}</p><div class="plist">${list.map(c => `<button class="pitem" data-act="waRemind" data-id="${c.id}">
        <span class="avatar">${esc(c.name[0].toUpperCase())}</span><span class="grow"><b>${esc(c.name)}</b><br><small class="muted">${esc(c.phone)}</small></span>
        <span class="badge warn">${money(b[c.id])}</span>${ic('send', 'ic-sm')}</button>`).join('')}</div>` : emptyBox('phone', t('no_phone_due')),
      foot: btnCancel() }), 'mid');
  }
});
