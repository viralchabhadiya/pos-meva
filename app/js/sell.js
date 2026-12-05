/* Sukhameva POS — SELL screen: items, cart, quantity, customer, hold, payment, bill saved. */
'use strict';

RENDER.sell = function () {
  const cats = [...new Set(DB.all('products').filter(p => p.active !== false).map(p => p.cat || 'other'))];
  const noBackup = !CFG.sync.url && DB.all('sales').length > 20 && Date.now() - DB.getKV('lastBackup', 0) > 7 * 864e5;
  $('#main').innerHTML = `<div class="sell">
    <section class="catalog">
      ${noBackup ? `<div class="banner">${ic('triangle-alert')}<span class="grow">${t('backup_remind')}</span><button class="btn sm" data-act="backup">${ic('download', 'ic-sm')}${t('backup_now')}</button></div>` : ''}
      <div class="bar"><label class="search">${ic('search')}<input id="search" placeholder="${t('search_product')}" value="${esc(S.q)}" autocomplete="off" aria-label="${t('search_product')}"></label></div>
      <div class="chips" role="tablist"><button class="chip ${S.cat === 'all' ? 'on' : ''}" data-act="cat" data-c="all">${t('all')}</button>
        ${cats.map(c => `<button class="chip ${S.cat === c ? 'on' : ''}" data-act="cat" data-c="${esc(c)}">${esc(catName(c))}</button>`).join('')}</div>
      <div class="tiles" id="tiles"></div>
    </section>
    <section class="cart" id="cart" aria-label="${t('bill')}"></section>
    <button class="mobbar" id="mobbar" data-act="toCart"></button></div>`;
  renderTiles(); renderCart();
  const s = $('#search');
  s.addEventListener('input', () => { S.q = s.value; renderTiles(); });
  s.addEventListener('keydown', e => {
    if (e.key !== 'Enter') return;
    const raw = s.value.trim(), v = asciiDigits(raw); if (!v) return;
    const byCode = DB.all('products').find(p => p.barcode && (p.barcode === raw || p.barcode === v));
    // a long number typed (or a slow scanner) = barcode / weight label: handled like a scan
    if (!byCode && /^\d{8,14}$/.test(v)) { S.q = ''; s.value = ''; renderTiles(); return onScan(v); }
    const list = filteredProducts();
    const p = byCode || (list.length === 1 ? list[0] : null);
    if (!p) return;
    S.q = ''; s.value = ''; renderTiles();
    if (byCode && p.unit === 'pcs') addLine(p, 1, priceFor(p)); else openQty(p.id);
  });
  focusSearch();
};
function filteredProducts() {
  const q = normQ(S.q);
  return DB.all('products').filter(p => p.active !== false)
    .filter(p => S.cat === 'all' || (p.cat || 'other') === S.cat)
    .filter(p => matchQ(q, p.name.en, p.name.gu, p.name.hi, p.barcode, p.plu))
    .sort((a, b) => (a.sort ?? 999) - (b.sort ?? 999) || pname(a).localeCompare(pname(b)));
}
function renderTiles() {
  if (!$('#tiles')) return; // another screen is open
  const sm = stockMap(), list = filteredProducts();
  $('#tiles').innerHTML = list.length ? list.map(p => {
    const st = sm[p.id] || 0, low = isLow(p, st);
    return `<button class="tile" data-act="pick" data-id="${esc(p.id)}">
      ${pic(p)}<span class="nm">${esc(pname(p))}</span>
      <span class="pr">${money(priceFor(p))} <small>/ ${unitLbl(p.unit)}</small></span>
      ${low ? `<span class="badge ${st <= 0 ? 'bad' : 'warn'}">${st <= 0 ? t('out') : t('low')}</span>` : ''}</button>`;
  }).join('') : emptyBox('search', t('no_products'));
}

/* ---------- cart ---------- */
function cartTotals() {
  const sub = r2(S.cart.reduce((a, l) => a + l.a, 0));
  let disc = S.discPct ? r2(sub * S.disc / 100) : r2(S.disc);
  disc = Math.min(Math.max(disc, 0), sub);
  const raw = sub - disc, total = Math.round(raw);
  const saved = r2(S.cart.reduce((a, l) => a + (num(l.mrp) > l.r ? (num(l.mrp) - l.r) * l.q : 0), 0) + disc);
  return { sub, disc, total, round: r2(total - raw), saved };
}
const heldBills = () => DB.getKV('held', []);
function renderCart() {
  DB.setKV('cart', { cart: S.cart, cust: S.cust, disc: S.disc, discPct: S.discPct }); // survives power cut / closing the app
  const mb = $('#mobbar');
  if (mb) { const T0 = cartTotals(); mb.innerHTML = `${ic('shopping-cart')}<span class="grow">${S.cart.length} ${t('items')}</span><b class="num">${money(T0.total)}</b><span class="badge info">${t('view_bill')}</span>`; mb.classList.toggle('hidden', !S.cart.length); }
  if (!$('#cart')) return; // another screen is open: the bill is saved above, shown when Sell opens
  const T = cartTotals(), c = S.cust && DB.get('customers', S.cust);
  const bal = c ? balances()[c.id] || 0 : 0;
  const held = heldBills().length;
  const last = c && !S.cart.length ? DB.all('sales').filter(s => s.cust === c.id && !isReturn(s)).sort((a, b) => b.date - a.date)[0] : null;
  $('#cart').innerHTML = `
    <div class="cart-h">
      <button class="custsel ${c ? 'set' : ''}" data-act="pickCust">
        <span class="avatar ${c && c.type === 'wholesale' ? 'ws' : ''}">${c ? esc(c.name.slice(0, 1).toUpperCase()) : ic('user', 'ic-sm')}</span>
        <span class="who"><b>${c ? esc(c.name) : t('walkin')}</b><small>${c ? (c.type === 'wholesale' ? t('wholesale') + ' · ' : '') + (bal > 0 ? t('udhaar') + ' ' + money(bal) : esc(c.phone || '')) : t('tap_to_choose')}</small></span>
        ${ic('chevron-down', 'ic-sm')}</button>
      <button class="btn icon" data-act="heldList" title="${t('held_bills')}" aria-label="${t('held_bills')}">${ic('pause')}${held ? `<span class="held-n">${held}</span>` : ''}</button>
    </div>
    <div class="lines">${S.cart.length ? S.cart.map((l, i) => {
      const p = DB.get('products', l.pid);
      return `<div class="line">${pic(p || { icon: l.icon })}
        <div class="ln"><b>${esc(iname(l))}</b>
          ${l.u === 'pcs' ? `<span class="stepper"><button data-act="lineDec" data-i="${i}" aria-label="−">${ic('minus', 'ic-sm')}</button><span>${+l.q.toFixed(3)}</span><button data-act="lineInc" data-i="${i}" aria-label="+">${ic('plus', 'ic-sm')}</button></span> <small>× ${money(l.r)}</small>`
          : `<small>${fmtQty(l.q, l.u)} × ${money(l.r)}/${t('u_kg')}</small>`}</div>
        <div class="la">${money(l.a)}${num(l.mrp) > l.r ? `<small>MRP ${money(l.mrp * l.q)}</small>` : ''}</div>
        <div class="lact"><button class="btn sm icon ghost" data-act="editLine" data-i="${i}" aria-label="${t('edit')}">${ic('pencil', 'ic-sm')}</button>
          <button class="btn sm icon ghost" data-act="delLine" data-i="${i}" aria-label="${t('delete')}">${ic('trash-2', 'ic-sm')}</button></div></div>`;
    }).join('') : `<div class="cart-empty">${ic('shopping-cart')}<div>${t('tap_product')}</div><small>${t('or_scan')}</small></div>
      ${last ? `<button class="btn repeat" data-act="repeatLast" data-id="${last.id}">${ic('rotate-ccw')}${t('repeat_last')} · ${money(last.total)}</button>` : ''}`}</div>
    <div class="totals">
      <div class="r"><span>${t('items')}: ${S.cart.length}</span><span class="num">${money(T.sub)}</span></div>
      <div class="r"><button class="linkbtn" data-act="disc">${ic('percent', 'ic-sm')}${t('discount')}</button><span class="num">${T.disc ? '− ' + money(T.disc) : '—'}</span></div>
      ${T.round ? `<div class="r"><span>${t('round_off')}</span><span class="num">${T.round > 0 ? '+' : ''}${T.round}</span></div>` : ''}
      ${T.saved > 0.5 ? `<div class="r save"><span>${t('you_saved')}</span><span class="num">${money(T.saved)}</span></div>` : ''}
      <div class="r grand"><span>${t('total')}</span><span class="num" id="grandTotal">${money(T.total)}</span></div>
    </div>
    <div class="paygrid">
      <button class="pay cash" data-act="pay" data-m="cash">${ic('banknote')}${t('cash')}</button>
      <button class="pay upi" data-act="pay" data-m="upi">${ic('smartphone')}${t('upi')}</button>
      <button class="pay card" data-act="pay" data-m="card">${ic('credit-card')}${t('card')}</button>
      <button class="pay credit" data-act="pay" data-m="credit">${ic('book-open')}${t('udhaar')}</button>
    </div>
    <div class="cart-tools">
      <button class="btn sm" data-act="holdBill">${ic('pause', 'ic-sm')}${t('hold')}</button>
      <button class="btn sm" data-act="clearCart">${ic('x', 'ic-sm')}${t('clear')}</button>
    </div>`;
}

/* ---------- quantity dialog ---------- */
let Q = null;
function openQty(pid, editIdx) {
  const p = DB.get('products', pid); if (!p) return;
  const line = editIdx != null ? S.cart[editIdx] : null;
  Q = { pid, p, unit: p.unit, mode: 'w', rate: line ? line.r : priceFor(p), edit: editIdx };
  const start = line ? (p.unit === 'kg' ? String(Math.round(line.q * 1000)) : String(line.q)) : '';
  NP = { val: start, decimal: p.unit !== 'kg', update: qtyUpdate, ok: qtyOk };
  renderQty();
}
function qtyCalc() {
  const v = num(NP.val); let q, a;
  if (Q.unit === 'kg') {
    if (Q.mode === 'w') { q = v / 1000; a = r2(q * Q.rate); }
    else { a = r2(v); q = Q.rate ? r3(a / Q.rate) : 0; }
  } else { q = v; a = r2(q * Q.rate); }
  return { q, a };
}
function renderQty() {
  const p = Q.p, kg = Q.unit === 'kg', st = stockMap()[p.id] || 0;
  NP.decimal = !kg || Q.mode === 'a';
  const quick = kg ? (Q.mode === 'w'
      ? [50, 100, 200, 250, 500, 1000, 2000, 5000].map(g => [g, g < 1000 ? g + ' ' + t('u_g') : g / 1000 + ' ' + t('u_kg')])
      : [50, 100, 200, 300, 500, 1000].map(n => [n, '₹' + n]))
    : [1, 2, 3, 5, 10, 12].map(n => [n, String(n)]);
  openModal(`<div class="dlg-h">${pic(p, 'lg')}<div class="grow"><h2>${esc(pname(p))}</h2>
      <div class="qhead"><span class="rate num">${money(Q.rate)} / ${unitLbl(p.unit)}</span>
      <button class="linkbtn" data-act="qrate">${ic('pencil', 'ic-sm')}${t('change_rate')}</button>
      <span class="badge ${isLow(p, st) ? 'warn' : ''}">${ic('package')}${fmtQty(st, isOnSale(p) ? 'pcs' : p.unit)}</span></div></div>
      <button class="x" data-act="close" aria-label="${t('close')}">${ic('x')}</button></div>
    <div class="dlg-b">
      ${kg ? `<div class="seg"><button class="${Q.mode === 'w' ? 'on' : ''}" data-act="qmode" data-m="w">${ic('scale')}${t('by_weight')}</button>
        <button class="${Q.mode === 'a' ? 'on' : ''}" data-act="qmode" data-m="a">${ic('banknote')}${t('by_amount')}</button></div>` : ''}
      <div class="display"><div class="val"><span id="npv"></span><small>${kg ? (Q.mode === 'w' ? t('u_g') : '₹') : t('u_pcs')}</small></div><div class="calc" id="nph"></div></div>
      <div class="quick">${quick.map(q => `<button data-act="npset" data-v="${q[0]}">${q[1]}</button>`).join('')}
        ${kg && CFG.scale && Q.mode === 'w' ? `<button data-act="scale">${ic('weight', 'ic-sm')} ${t('read_scale')}</button>` : ''}</div>
      ${numpadHtml(NP.decimal)}</div>
    <div class="dlg-f">${btnCancel()}<button class="btn primary lg" data-act="npok">${ic('plus')}${Q.edit != null ? t('update') : t('add')}</button></div>`);
  qtyUpdate();
}
function qtyUpdate() {
  $('#npv').textContent = NP.val || '0';
  const { q, a } = qtyCalc();
  const inCart = S.cart.reduce((x, l, i) => x + (l.pid === Q.p.id && i !== Q.edit ? l.q : 0), 0);
  const st = stockMap()[Q.p.id] || 0, over = q > 0 && !isOnSale(Q.p) && q + inCart > st + 1e-9;
  const el = $('#nph');
  el.textContent = q > 0 ? `${fmtQty(q, Q.unit)} = ${money(a)}` + (over ? ` · ${t('only_in_stock', { q: fmtQty(Math.max(0, st - inCart), Q.unit) })}` : '') : '';
  el.className = 'calc' + (over ? ' err' : '');
}
function qtyOk() {
  const { q, a } = qtyCalc();
  if (!(q > 0) || !(a >= 0)) { beepErr(); return toast(t('enter_qty'), 'err'); }
  const p = Q.p, line = makeLine(p, q, Q.rate, a);
  if (Q.edit != null) S.cart[Q.edit] = line;
  else {
    const same = S.cart.find(l => l.pid === p.id && l.r === Q.rate);
    if (same) { same.q = r3(same.q + q); same.a = r2(same.a + a); } else S.cart.push(line);
  }
  closeModal(); beep(); renderCart(); focusSearch();
}
function makeLine(p, q, rate, a) {
  const l = { pid: p.id, nm: { ...p.name }, icon: p.icon || '🥜', u: p.unit, q, r: rate, a, c: unitCost(p), g: num(p.gst), hsn: p.hsn || '', mrp: num(p.mrp) };
  if (isOnSale(p)) l.cb = p.combo.map(c => ({ pid: c.pid, q: num(c.q) }));
  return l;
}
/* add from scanner / repeat: fixedA = exact amount from a price label */
function addLine(p, q, rate, fixedA) {
  const ex = fixedA == null && S.cart.find(l => l.pid === p.id && l.r === rate);
  if (ex) { ex.q = r3(ex.q + q); ex.a = r2(ex.q * rate); }
  else S.cart.push(makeLine(p, q, rate, fixedA != null ? fixedA : r2(q * rate)));
  beep(); renderCart();
}

/* ---------- weighing scale (Web Serial in Chrome/Edge/desktop app) ---------- */
const SCALE = { port: null };
async function readScale() {
  if (!('serial' in navigator)) return toast(t('scale_unsupported'), 'err');
  try {
    if (!SCALE.port) {
      const ports = await navigator.serial.getPorts();
      SCALE.port = ports[0] || await navigator.serial.requestPort();
      await SCALE.port.open({ baudRate: +CFG.baud || 9600 });
    }
    const reader = SCALE.port.readable.getReader(), dec = new TextDecoder();
    const timer = setTimeout(() => reader.cancel().catch(() => {}), 1500);
    let buf = '';
    try {
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += dec.decode(value);
        if (buf.split(/[\r\n]+/).filter(Boolean).length >= 3) break;
      }
    } catch (e) { /* timeout */ } finally { clearTimeout(timer); try { reader.releaseLock(); } catch (e) { /* ignore */ } }
    const lines = buf.split(/[\r\n]+/).map(x => x.trim()).filter(Boolean);
    const last = lines.length > 1 ? lines[lines.length - 2] : lines[0] || '';
    const m = last.match(/-?\d+(\.\d+)?/);
    if (!m) return toast(t('scale_noread'), 'err');
    const grams = /\bg\b/i.test(last) && !/kg/i.test(last) ? Math.round(+m[0]) : Math.round(+m[0] * 1000);
    if (NP && Q) { NP.val = String(Math.max(0, grams)); NP.update(); }
  } catch (e) { console.error(e); SCALE.port = null; toast(t('scale_noread'), 'err'); }
}

/* ---------- customer picker ---------- */
let AFTER_CUST = null;
function pickCust(after) {
  AFTER_CUST = after || null;
  openModal(dlg({
    title: t('select_customer'), icon: 'users',
    body: `<label class="search" style="max-width:none;margin-bottom:12px">${ic('search')}<input id="cq" placeholder="${t('search_name_phone')}" autofocus autocomplete="off"></label>
      <div class="plist" id="clist"></div>
      <div class="card" style="margin-top:14px"><div class="card-h">${ic('user-plus')}<b>${t('new_customer')}</b></div>
        <div class="card-b"><div class="form"><label class="field"><span>${t('name')}</span><input id="ncName"></label>
        <label class="field"><span>${t('phone')}</span><input id="ncPhone" inputmode="tel"></label>
        <label class="field"><span>${t('cust_type')}</span><select id="ncType"><option value="retail">${t('retail')}</option><option value="wholesale">${t('wholesale')}</option></select></label>
        <div class="field" style="justify-content:flex-end"><button class="btn primary" data-act="quickAddCust">${ic('check')}${t('save')}</button></div></div></div></div>`,
    foot: `${S.cust ? `<button class="btn lg" data-act="setCust" data-id="">${ic('user')}${t('walkin')}</button>` : ''}${btnCancel()}`
  }), 'mid');
  const draw = () => {
    const q = normQ($('#cq').value), qd = digitsOnly(q), b = balances();
    const list = DB.all('customers').filter(c => matchQ(q, c.name) || (qd.length >= 3 && digitsOnly(c.phone).includes(qd)))
      .sort((a, c) => a.name.localeCompare(c.name)).slice(0, 80);
    $('#clist').innerHTML = list.map(c => `<button class="pitem" data-act="setCust" data-id="${esc(c.id)}">
      <span class="avatar ${c.type === 'wholesale' ? 'ws' : ''}">${esc(c.name.slice(0, 1).toUpperCase())}</span>
      <span class="grow"><b>${esc(c.name)}</b>${c.type === 'wholesale' ? ` <span class="badge info">${t('wholesale')}</span>` : ''}<br><small class="muted">${esc(c.phone || '')}</small></span>
      ${b[c.id] > 0 ? `<span class="badge warn">${t('udhaar')} ${money(b[c.id])}</span>` : ''}</button>`).join('') || emptyBox('users', t('no_customers'));
  };
  $('#cq').addEventListener('input', draw); draw();
}
function setCust(id) {
  S.cust = id || ''; closeModal();
  for (const l of S.cart) { // retail ↔ wholesale rate (rates typed by hand stay)
    const p = DB.get('products', l.pid); if (!p) continue;
    const nr = priceFor(p);
    if (nr !== l.r && (l.r === num(p.price) || l.r === num(p.wprice))) { l.r = nr; l.a = r2(l.q * nr); }
  }
  renderCart(); if ($('#tiles')) renderTiles();
  if (AFTER_CUST && S.cust) { const f = AFTER_CUST; AFTER_CUST = null; f(); }
}

/* empty the open bill (after restore / delete all: its items and customer belong to the old data) */
function clearSell() { S.cart = []; S.cust = ''; S.disc = 0; S.discPct = false; PAY = null; }

/* ---------- hold / resume ---------- */
function holdBill(silent) {
  if (!S.cart.length) return false;
  const h = heldBills();
  h.push({ id: uid(), time: Date.now(), cust: S.cust, cart: S.cart, disc: S.disc, discPct: S.discPct });
  DB.setKV('held', h);
  S.cart = []; S.cust = ''; S.disc = 0; S.discPct = false;
  if (!silent) { toast(t('bill_held'), 'ok'); renderCart(); }
  return true;
}
function heldList() {
  const h = heldBills();
  openModal(dlg({
    title: t('held_bills'), icon: 'pause',
    body: h.length ? `<div class="plist">${h.map(x => `<button class="pitem" data-act="resumeHeld" data-id="${x.id}">
        <span class="avatar">${ic('pause', 'ic-sm')}</span><span class="grow"><b>${x.cust ? esc(custName(x.cust)) : t('walkin')}</b>
        <br><small class="muted">${fmtTime(x.time)} · ${x.cart.length} ${t('items')}</small></span>
        <b class="num">${money(x.cart.reduce((a, l) => a + l.a, 0))}</b></button>`).join('')}</div>` : emptyBox('pause', t('no_held')),
    foot: btnCancel()
  }));
}
function resumeHeld(id) {
  const h = heldBills(), x = h.find(y => y.id === id); if (!x) return;
  DB.setKV('held', h.filter(y => y.id !== id));
  if (S.cart.length) holdBill(true);
  S.cart = x.cart; S.cust = x.cust || ''; S.disc = x.disc || 0; S.discPct = !!x.discPct;
  closeModal(); renderCart();
}

/* ---------- payment ---------- */
let PAY = null;
function startPay(m) {
  if (!S.cart.length) { beepErr(); return toast(t('cart_empty'), 'err'); }
  const T = cartTotals();
  PAY = { m, total: T.total, cash: '', upi: '', card: '', paidNow: '', field: 'cash' };
  if (m === 'credit' && !S.cust) { toast(t('need_customer')); return pickCust(() => startPay('credit')); }
  speak(t('say_total', { amt: sayAmount(T.total) }));
  renderPay();
}
function payBind() {
  const key = PAY.m === 'cash' ? 'cash' : PAY.m === 'credit' ? 'paidNow' : PAY.m === 'split' ? PAY.field : null;
  NP = key ? { val: PAY[key], decimal: true, update: () => { PAY[key] = NP.val; payUpdate(); }, ok: payComplete } : { val: '', update: () => {}, ok: payComplete };
}
function renderPay() {
  const T = PAY.total, m = PAY.m, c = S.cust && DB.get('customers', S.cust);
  const meth = [['cash', 'banknote'], ['upi', 'smartphone'], ['card', 'credit-card'], ['credit', 'book-open'], ['split', 'layers']];
  let pane = '';
  if (m === 'cash') {
    pane = `<div class="notes">${[10, 20, 50, 100, 200, 500].map(n => `<button class="note n${n}" data-act="addNote" data-v="${n}">₹${n}</button>`).join('')}
        <button class="note coin" data-act="addNote" data-v="5">₹5</button><button class="note exact" data-act="exactCash">${t('exact')}</button></div>
      <div class="display" style="margin:0"><div class="val"><span id="npv"></span><small>₹ ${t('received')}</small></div></div>
      <div class="change" id="chg"></div>${numpadHtml(true)}`;
  } else if (m === 'upi') {
    pane = CFG.upi ? `<div class="qr">${qrSvg(upiLink(T, 'Bill ' + nextBillNo()), 6)}</div><p class="center muted">${t('scan_pay')} · <b>${esc(CFG.upi)}</b></p>`
      : `<div class="banner">${ic('info')}${t('no_upi')}</div>`;
    pane += `<div class="notice">${ic('smartphone', 'ic-lg')}<div>${t('upi_hint')}</div></div>`;
  } else if (m === 'card') {
    pane = `<div class="notice">${ic('credit-card', 'ic-lg')}<div><b>${t('card')}</b><br>${t('card_hint')}</div></div>`;
  } else if (m === 'credit') {
    pane = `<button class="custsel ${c ? 'set' : ''}" data-act="payCust"><span class="avatar">${c ? esc(c.name[0].toUpperCase()) : ic('user', 'ic-sm')}</span>
        <span class="who"><b>${c ? esc(c.name) : t('select_customer')}</b><small>${c ? t('udhaar') + ' ' + money(balances()[c.id] || 0) : ''}</small></span>${ic('chevron-down', 'ic-sm')}</button>
      <div class="display" style="margin:0"><div class="val"><span id="npv"></span><small>₹ ${t('paid_now')}</small></div></div>
      <div class="change" id="chg"></div>${numpadHtml(true)}`;
  } else {
    pane = ['cash', 'upi', 'card'].map(k => `<div class="splitrow"><span>${ic(MODE_ICON[k])}${t(k)}</span>
        <button class="${PAY.field === k ? 'on' : ''}" data-act="splitField" data-f="${k}" id="sp_${k}">${PAY[k] || '0'}</button></div>`).join('') +
      `<div class="change" id="chg"></div>${numpadHtml(true)}`;
  }
  openModal(`<div class="dlg-h">${ic('wallet', 'ic-lg')}<h2>${t('payment')}</h2><button class="x" data-act="close" aria-label="${t('close')}">${ic('x')}</button></div>
    <div class="paybox"><div class="methods"><div class="due"><small>${t('to_pay')}</small><b class="num">${money(T)}</b></div>
      ${meth.map(([k, i]) => `<button class="m-btn ${k} ${m === k ? 'on' : ''}" data-act="payMethod" data-m="${k}">${ic(i)}${t(k === 'credit' ? 'udhaar' : k)}</button>`).join('')}</div>
      <div class="pane">${pane}</div></div>
    <div class="dlg-f">${btnCancel()}<button class="btn primary xl" id="payDone" data-act="payDone">${ic('check')}${t('complete_sale')}</button></div>`, 'wide');
  payBind(); payUpdate();
}
/* check what was typed; returns {ok, msg, pays, given, due} */
function payState() {
  const T = PAY.total, m = PAY.m;
  if (m === 'cash') {
    const g = num(PAY.cash) || T;
    return g + 1e-9 >= T ? { ok: true, pays: { cash: T }, given: g, change: r2(g - T) } : { ok: false, msg: t('less_money') + ' ' + money(T - g), err: 1 };
  }
  if (m === 'upi') return { ok: true, pays: { upi: T } };
  if (m === 'card') return { ok: true, pays: { card: T } };
  if (m === 'credit') {
    const p = num(PAY.paidNow);
    if (!S.cust) return { ok: false, msg: t('need_customer'), err: 1 };
    if (p > T) return { ok: false, msg: t('too_much'), err: 1 };
    return { ok: true, pays: { cash: p }, credit: r2(T - p) };
  }
  const c = num(PAY.cash), u = num(PAY.upi), d = num(PAY.card), sum = r2(c + u + d);
  if (u + d > T + 1e-9) return { ok: false, msg: t('too_much'), err: 1 };
  if (sum + 1e-9 >= T) return { ok: true, pays: { cash: r2(T - u - d), upi: u, card: d }, given: c, change: r2(sum - T) };
  if (S.cust) return { ok: true, pays: { cash: c, upi: u, card: d }, credit: r2(T - sum) };
  return { ok: false, msg: t('remaining') + ' ' + money(T - sum) + ' · ' + t('need_customer'), err: 1 };
}
function payUpdate() {
  const v = $('#npv'); if (v && NP) v.textContent = NP.val || '0';
  if (PAY.m === 'split') for (const k of ['cash', 'upi', 'card']) { const b = $('#sp_' + k); if (b) b.textContent = PAY[k] || '0'; }
  const st = payState(), ch = $('#chg');
  if (ch) {
    if (!st.ok) { ch.className = 'change err'; ch.innerHTML = `<span>${esc(st.msg)}</span>`; }
    else if (st.change > 0) { ch.className = 'change'; ch.innerHTML = `<span>${t('give_back')}</span><span class="num">${money(st.change)}</span>`; }
    else if (st.credit > 0) { ch.className = 'change err'; ch.innerHTML = `<span>${t('udhaar')}</span><span class="num">${money(st.credit)}</span>`; }
    else { ch.className = 'change neutral'; ch.innerHTML = `<span>${PAY.m === 'cash' ? t('exact_hint') : t('fully_paid')}</span>`; }
  }
  const b = $('#payDone'); if (b) b.disabled = !st.ok;
}
function payComplete() {
  const st = payState();
  if (!st.ok) { beepErr(); return toast(st.msg, 'err'); }
  const doIt = () => finishSale(PAY.m, st);
  if (st.credit > 0) {
    const c = DB.get('customers', S.cust), after = (balances()[S.cust] || 0) + st.credit;
    if (c && num(c.limit) > 0 && after > num(c.limit)) return confirmBox(t('limit_cross', { amt: money(after), limit: money(c.limit) }), doIt, true);
  }
  doIt();
}
function finishSale(mode, st) {
  const T = cartTotals();
  const items = S.cart.map(l => ({ ...l }));
  const ratio = T.sub ? (T.total / T.sub) : 1;
  let tax = 0;
  for (const it of items) { const amt = it.a * ratio, g = CFG.gstOn ? num(it.g) : 0; it.tx = g ? r2(amt - amt / (1 + g / 100)) : 0; tax += it.tx; }
  const pays = { cash: r2(st.pays.cash || 0), upi: r2(st.pays.upi || 0), card: r2(st.pays.card || 0) };
  const paid = r2(pays.cash + pays.upi + pays.card);
  const used = ['cash', 'upi', 'card'].filter(k => pays[k] > 0);
  // the bill's mode tells how it was really paid: "udhaar" fully paid now = cash; split with one method = that method
  const m = st.credit > 0 ? 'credit' : mode === 'split' || mode === 'credit' ? (used.length > 1 ? 'split' : used[0] || 'cash') : mode;
  const cust = S.cust && DB.get('customers', S.cust);
  const balBefore = cust ? balances()[cust.id] || 0 : 0;
  const sale = {
    id: uid(), no: nextBillNo(), date: Date.now(), items, sub: T.sub, disc: T.disc, round: T.round, total: T.total,
    mode: m, pays, paid, due: r2(T.total - paid), given: r2(st.given || 0), cust: S.cust || '', custName: cust ? cust.name : '',
    custGst: cust ? cust.gstin || '' : '', tax: CFG.gstOn ? r2(tax) : 0, dev: CFG.dev || ''
  };
  if (cust) sale.bal = r2(balBefore + sale.due); // customer's total udhaar right after this bill (for reprints)
  DB.put('sales', sale);
  S.cart = []; S.cust = ''; S.disc = 0; S.discPct = false; PAY = null;
  closeModal(); beep(1200, .12); renderCart(); renderTiles();
  if (st.change > 0) speak(t('say_change', { amt: sayAmount(st.change) }));
  showDone(sale, st.change || 0);
  if (CFG.autoPrint) printBill(sale);
}
function showDone(s, change) {
  openModal(`<div class="dlg-b center" style="padding-top:24px">
      <div class="big-ok">${ic('check')}</div>
      <h2>${t('bill_saved')} · #${esc(s.no)}</h2>
      <div class="amount-xl" style="margin:10px 0">${money(s.total)}</div>
      ${change > 0 ? `<div class="change" style="max-width:420px;margin:0 auto 10px"><span>${ic('hand-coins')} ${t('give_back')}</span><span class="num">${money(change)}</span></div>` : ''}
      ${s.due > 0 ? `<div class="banner" style="max-width:420px;margin:0 auto">${ic('book-open')}<span class="grow">${t('udhaar')}: <b>${money(s.due)}</b> · ${esc(s.custName)}</span></div>` : ''}
    </div>
    <div class="dlg-f" style="justify-content:center">
      <button class="btn lg" data-act="printBill" data-id="${s.id}">${ic('printer')}${t('print')}</button>
      <button class="btn lg" data-act="waBill" data-id="${s.id}">${ic('message-circle')}WhatsApp</button>
      <button class="btn primary lg" data-act="close" autofocus>${ic('plus')}${t('new_bill')}</button></div>`);
}

/* ---------- actions ---------- */
Object.assign(ACT, {
  cat: el => { S.cat = el.dataset.c; RENDER.sell(); },
  toCart: () => $('#cart').scrollIntoView({ behavior: 'smooth', block: 'start' }),
  pick: el => openQty(el.dataset.id),
  qmode: el => { Q.mode = el.dataset.m; NP.val = ''; renderQty(); },
  qrate: () => {
    const keep = { Q: { ...Q }, val: NP.val };
    askNumber({ title: t('change_rate') + ' — ' + pname(Q.p), icon: 'pencil', unit: '₹ / ' + unitLbl(Q.unit), value: Q.rate,
      onOk: v => { if (!(v > 0)) return; Q = keep.Q; Q.rate = v; NP = { val: keep.val, decimal: true, update: qtyUpdate, ok: qtyOk }; renderQty(); } });
  },
  scale: () => readScale(),
  editLine: el => { const l = S.cart[+el.dataset.i]; if (l && DB.get('products', l.pid)) openQty(l.pid, +el.dataset.i); },
  delLine: el => { S.cart.splice(+el.dataset.i, 1); renderCart(); },
  lineInc: el => { const l = S.cart[+el.dataset.i]; if (l) { l.q = r3(l.q + 1); l.a = r2(l.q * l.r); renderCart(); } },
  lineDec: el => { const i = +el.dataset.i, l = S.cart[i]; if (!l) return; if (l.q <= 1) S.cart.splice(i, 1); else { l.q = r3(l.q - 1); l.a = r2(l.q * l.r); } renderCart(); },
  clearCart: () => { if (S.cart.length) confirmBox(t('clear_confirm'), () => { S.cart = []; S.cust = ''; S.disc = 0; S.discPct = false; renderCart(); if ($('#tiles')) renderTiles(); }); },
  holdBill: () => { if (!holdBill()) toast(t('cart_empty'), 'err'); },
  heldList: () => heldList(),
  resumeHeld: el => resumeHeld(el.dataset.id),
  repeatLast: el => {
    const s = DB.get('sales', el.dataset.id); if (!s) return;
    for (const it of s.items) { const p = DB.get('products', it.pid); if (p && p.active !== false && it.q > 0) addLine(p, it.q, priceFor(p)); }
    toast(t('repeat_done'), 'ok');
  },
  disc: () => {
    const T = cartTotals();
    askNumber({ title: t('discount'), icon: 'percent', unit: S.discPct ? '%' : '₹', value: S.disc || '',
      top: `<div class="seg"><button class="${!S.discPct ? 'on' : ''}" data-act="discMode" data-p="0">₹ ${t('rupees')}</button><button class="${S.discPct ? 'on' : ''}" data-act="discMode" data-p="1">% ${t('percent')}</button></div>`,
      hint: v => { const d = S.discPct ? T.sub * v / 100 : v; return d > T.sub ? { text: t('too_much'), err: 1 } : v ? t('total') + ': ' + money(Math.round(T.sub - d)) : ''; },
      onOk: v => { S.disc = v; closeModal(); renderCart(); } });
  },
  discMode: el => { S.discPct = el.dataset.p === '1'; $$('[data-act="discMode"]').forEach(b => b.classList.toggle('on', b === el)); $('.display small').textContent = S.discPct ? '%' : '₹'; NP.update(); },
  pickCust: () => pickCust(),
  setCust: el => setCust(el.dataset.id),
  quickAddCust: () => {
    const name = $('#ncName').value.trim(); if (!name) return toast(t('name_required'), 'err');
    const phone = asciiDigits($('#ncPhone').value).replace(/\D/g, '');
    const same = phone && DB.all('customers').find(c => asciiDigits(c.phone).replace(/\D/g, '').slice(-10) === phone.slice(-10));
    if (same) { toast(t('cust_exists') + ': ' + same.name); return setCust(same.id); }
    const c = DB.put('customers', { id: uid(), name, phone: $('#ncPhone').value.trim(), type: $('#ncType').value, addr: '', opening: 0, created: Date.now() });
    setCust(c.id);
  },
  pay: el => startPay(el.dataset.m),
  payMethod: el => {
    PAY.m = el.dataset.m;
    if (PAY.m === 'credit' && !S.cust) { const keep = PAY; return pickCust(() => { PAY = keep; renderPay(); }); }
    renderPay();
  },
  payCust: () => { const keep = PAY; pickCust(() => { PAY = keep; renderPay(); }); },
  addNote: el => { if (!NP) return; NP.val = String(r2(num(NP.val) + +el.dataset.v)); NP.update(); beep(660, .04); },
  exactCash: () => { if (!NP) return; NP.val = String(PAY.total); NP.update(); },
  splitField: el => { PAY.field = el.dataset.f; $$('.splitrow button').forEach(b => b.classList.toggle('on', b === el)); payBind(); payUpdate(); },
  payDone: () => payComplete(),
  printBill: el => { const s = DB.get('sales', el.dataset.id); if (s) printBill(s); },
  waBill: el => {
    const s = DB.get('sales', el.dataset.id); if (!s) return;
    const c = s.cust && DB.get('customers', s.cust);
    if (c && c.phone) return waOpen(c.phone, billText(s));
    askNumber({ title: 'WhatsApp — ' + t('phone'), icon: 'message-circle', decimal: false, maxLen: 12, keepZero: true,
      onOk: (v, raw) => { if (raw.length < 10) return toast(t('enter_phone'), 'err'); closeModal(); waOpen(raw, billText(s)); } });
  }
});
