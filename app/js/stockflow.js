/* Sukhameva POS — STOCK FLOWS (v2.2): packing station (many packet sizes from one loose item), open packets,
 * sort / grade into broken pieces & powder, count stock, return to supplier, loss report numbers.
 * Design and the owner's stories: docs/design/v2.2-stock-flows.md */
'use strict';

const PACK_SIZES = [100, 200, 250, 300, 500, 1000];
const isLoose = p => !!p && p.unit === 'kg' && !isCombo(p);
const isPacketOf = (x, pid) => x.packMode === 'pre' && x.combo && x.combo.length === 1 && x.combo[0].pid === pid;
/* packet items made from this loose item (packed in advance, only this item inside), small to big */
const packSizesOf = pid => DB.all('products').filter(x => isPacketOf(x, pid)).sort((a, b) => num(a.combo[0].q) - num(b.combo[0].q));
const gramsOf = x => Math.round(num(x.combo[0].q) * 1000);
/* 250 → "250g" / "250 ગ્રામ" / "250 ग्राम"; 1000 → "1kg" / "1 કિલો" / "1 किलो" */
const gLabel = (g, L) => (g >= 1000 && g % 1000 === 0
  ? (g / 1000) + ({ gu: ' કિલો', hi: ' किलो' }[L] || 'kg')
  : g + ({ gu: ' ગ્રામ', hi: ' ग्राम' }[L] || 'g'));
const byProductsOf = (pid, kind) => DB.all('products').filter(x => x.parent === pid && x.byKind === kind);

/* ---------- packing station ---------- */
function newPackItem(loose, grams) {
  const q = r3(grams / 1000), n = loose.name;
  return DB.put('products', {
    id: uid(), name: { en: `${n.en} ${gLabel(grams, 'en')} Pack`, gu: `${n.gu || n.en} ${gLabel(grams, 'gu')} પેકેટ`, hi: `${n.hi || n.en} ${gLabel(grams, 'hi')} पैकेट` },
    cat: loose.cat, unit: 'pcs', price: Math.max(1, Math.round(num(loose.price) * q)), mrp: 0, wprice: 0, cost: 0, gst: num(loose.gst), hsn: loose.hsn || '',
    barcode: newItemCode(), plu: '', opening: 0, low: 5, shelf: num(loose.shelf), icon: '🛍️', img: '', active: true,
    sort: num(loose.sort ?? 999) + grams / 100000, combo: [{ pid: loose.id, q }], packMode: 'pre', parent: loose.id, size: grams
  });
}
let PK = null; // { pid, n: {packetId: count}, price: {packetId: price}, loss }
function packDialog(pid) {
  const p = DB.get('products', pid); if (!isLoose(p)) return;
  if (!PK || PK.pid !== pid) PK = { pid, n: {}, price: {}, loss: '' };
  const sm = stockMap(), sizes = packSizesOf(pid), have = new Set(sizes.map(gramsOf));
  openModal(dlg({
    title: t('packing_station') + ' — ' + esc(pname(p)), icon: 'boxes',
    extra: `<span class="badge info" style="height:30px;font-size:15px">${t('loose_now')}: ${fmtQty(sm[pid] || 0, 'kg')}</span>`,
    body: `<p class="muted" style="margin-top:0">${t('packing_help')}</p>
      ${sizes.length ? `<div class="table-wrap"><table><thead><tr><th>${t('packet')}</th><th class="n">${t('sell_price')} ₹</th><th class="n">${t('in_stock')}</th><th class="n">${t('make_n')}</th></tr></thead><tbody>
        ${sizes.map(x => `<tr><td><div class="cell-item">${pic(x)}<div><b>${esc(gLabel(gramsOf(x), LANG))}</b><small>${esc(pname(x))}</small></div></div></td>
          <td class="n"><input data-pp="${x.id}" inputmode="decimal" autocomplete="off" value="${esc(PK.price[x.id] ?? num(x.price))}" style="width:100px;text-align:right"></td>
          <td class="n">${Math.max(0, sm[x.id] || 0)}</td>
          <td class="n"><input data-pn="${x.id}" inputmode="numeric" autocomplete="off" value="${esc(PK.n[x.id] || '')}" placeholder="0" style="width:90px;text-align:right"></td></tr>`).join('')}
        </tbody></table></div>` : `<div class="notice">${ic('info')}<div>${t('packing_no_sizes')}</div></div>`}
      <div class="row" style="margin:12px 0;flex-wrap:wrap;gap:8px"><span class="muted">${t('add_size')}:</span>
        ${PACK_SIZES.filter(g => !have.has(g)).map(g => `<button class="chip" data-act="packAddSize" data-g="${g}">${ic('plus', 'ic-sm')}${esc(gLabel(g, LANG))}</button>`).join('')}
        <input id="pkCustom" inputmode="numeric" autocomplete="off" placeholder="${t('u_g')}" style="width:90px"><button class="btn sm" data-act="packAddSize" data-g="">${ic('plus', 'ic-sm')}${t('add')}</button></div>
      <div class="form"><label class="field"><span>${t('packing_loss')} (${t('u_g')}) <small>${t('optional')}</small></span><input id="pkLoss" inputmode="numeric" autocomplete="off" value="${esc(PK.loss)}" placeholder="0"></label>
        <label class="check" style="align-self:end"><input type="checkbox" id="pkLabels" checked><span>${t('print_labels_too')}</span></label></div>
      <div class="change neutral" id="pkSum" style="margin-top:12px"></div>`,
    foot: `${btnCancel()}<button class="btn primary lg" data-act="packSave">${ic('check')}${t('save')}</button>`
  }), 'wide');
  $$('[data-pn],[data-pp],#pkLoss').forEach(i => i.addEventListener('input', () => { packRead(); packSum(); }));
  packSum();
}
function packRead() {
  if (!PK) return;
  $$('[data-pn]').forEach(i => { PK.n[i.dataset.pn] = i.value; });
  $$('[data-pp]').forEach(i => { PK.price[i.dataset.pp] = i.value; });
  const l = $('#pkLoss'); if (l) PK.loss = l.value;
}
/* kg the packing will take out of the loose stock */
function packUse() {
  let kg = 0, n = 0;
  for (const x of packSizesOf(PK.pid)) { const c = Math.max(0, Math.floor(num(PK.n[x.id]))); kg += c * num(x.combo[0].q); n += c; }
  return { kg: r3(kg + Math.max(0, num(PK.loss)) / 1000), n };
}
function packSum() {
  const el = $('#pkSum'); if (!el || !PK) return;
  const loose = stockMap()[PK.pid] || 0, u = packUse(), left = r3(loose - u.kg);
  el.className = 'change ' + (left < -1e-9 ? 'err' : 'neutral');
  el.innerHTML = `<span>${u.n} ${t('packets')} · ${t('uses')} ${fmtQty(u.kg, 'kg')}</span><span class="num">${left < -1e-9 ? t('not_enough_stock') : t('loose_left') + ' ' + fmtQty(left, 'kg')}</span>`;
}
function packAddSize(el) {
  packRead();
  const p = DB.get('products', PK.pid), g = Math.round(num(el.dataset.g) || num(($('#pkCustom') || {}).value));
  if (!(g >= 5 && g <= 50000)) { beepErr(); return toast(t('size_bad'), 'err'); }
  if (packSizesOf(p.id).some(x => gramsOf(x) === g)) return toast(t('size_exists'), 'err');
  const x = newPackItem(p, g);
  toast(t('saved') + ' · ' + pname(x), 'ok');
  packDialog(p.id);
}
function packSave() {
  packRead();
  const p = DB.get('products', PK.pid), sizes = packSizesOf(p.id), loose = stockMap()[p.id] || 0, u = packUse();
  if (!(u.kg > 0)) { beepErr(); return toast(t('enter_qty'), 'err'); }
  if (u.kg > loose + 1e-9) { beepErr(); return toast(t('not_enough_stock'), 'err'); }
  const ref = uid(), now = Date.now(), labels = [];
  for (const x of sizes) {
    const np = num(PK.price[x.id]);
    if (np > 0 && np !== num(x.price)) { x.price = np; DB.put('products', x); }
    const c = Math.max(0, Math.floor(num(PK.n[x.id]))); if (!c) continue;
    const q = num(x.combo[0].q), shelf = num(x.shelf) || num(p.shelf);
    DB.put('stock', { id: uid(), date: now, pid: x.id, type: 'pack', qty: c, ref, exp: shelf ? ymd(addDays(now, shelf)) : '' });
    DB.put('stock', { id: uid(), date: now, pid: p.id, type: 'pack', qty: -r3(q * c), ref, note: pname(x) });
    labels.push([x, c, shelf]);
  }
  const loss = Math.max(0, Math.round(num(PK.loss)));
  if (loss) DB.put('stock', { id: uid(), date: now, pid: p.id, type: 'waste', qty: -r3(loss / 1000), reason: 'packing', ref, note: t('packing_station') });
  const print = $('#pkLabels') && $('#pkLabels').checked;
  PK = null; closeModal(); beep(); toast(t('packets_made', { n: u.n }), 'ok'); render();
  if (print && labels.length) {
    const list = [];
    for (const [x, c, shelf] of labels) { ensureCodes(x); list.push(...labelData(x, c).map(o => ({ ...o, packed: fmtDate(now), best: shelf ? fmtDate(addDays(now, shelf)) : '' }))); }
    printLabelList(list.slice(0, 1000));
  }
}

/* ---------- open packets back to loose ---------- */
function unpackDialog(pid) {
  const p = DB.get('products', pid); if (!p || p.packMode !== 'pre' || !isCombo(p)) return;
  const have = Math.max(0, Math.floor((stockMap()[pid] || 0) + 1e-9));
  const inside = n => p.combo.map(c => fmtQty(num(c.q) * n, (DB.get('products', c.pid) || {}).unit) + ' ' + pname(DB.get('products', c.pid))).join(' + ');
  askNumber({
    title: t('open_packets') + ' — ' + pname(p), icon: 'package', decimal: false, unit: t('u_pcs'), size: 'mid',
    quick: [1, 2, 5, 10].filter(n => n <= have).map(n => [n, String(n)]).concat(have ? [[have, t('all') + ' ' + have]] : []),
    top: `<div class="notice" style="margin-bottom:12px">${ic('info', 'ic-lg')}<div>${t('open_packets_help')}<br>${t('in_stock')}: <b>${have}</b></div></div>`,
    hint: v => (v > have ? { text: t('not_enough_stock'), err: 1 } : v ? '→ ' + inside(v) : ''),
    onOk: v => {
      v = Math.floor(v);
      if (!(v > 0)) return toast(t('enter_qty'), 'err');
      if (v > have) { beepErr(); return toast(t('not_enough_stock'), 'err'); }
      const ref = uid(), now = Date.now();
      DB.put('stock', { id: uid(), date: now, pid: p.id, type: 'unpack', qty: -v, ref });
      for (const c of p.combo) DB.put('stock', { id: uid(), date: now, pid: c.pid, type: 'unpack', qty: r3(num(c.q) * v), ref, note: pname(p) });
      closeModal(); beep(); toast(t('saved') + ' · ' + inside(v), 'ok'); render();
    }
  });
}

/* ---------- sort / grade: broken pieces, powder, dust ---------- */
const BY_NAMES = { broken: { en: 'Broken', gu: 'તૂટેલા', hi: 'टूटे' }, powder: { en: 'Powder', gu: 'પાવડર', hi: 'पाउडर' } };
const BY_PRICE = { broken: 0.6, powder: 0.4 }; // suggested share of the loose price
function newByProduct(parent, kind, price) {
  const n = parent.name, w = BY_NAMES[kind];
  return DB.put('products', {
    id: uid(), name: { en: `${n.en} ${w.en}`, gu: `${n.gu || n.en} ${w.gu}`, hi: `${n.hi || n.en} ${w.hi}` },
    cat: parent.cat, unit: 'kg', price: r2(price), mrp: 0, wprice: 0, cost: num(parent.cost), gst: num(parent.gst), hsn: parent.hsn || '',
    barcode: '', plu: newPlu(), opening: 0, low: 0, shelf: num(parent.shelf), icon: parent.icon || '🥜', img: '', active: true,
    sort: num(parent.sort ?? 999) + 0.5, parent: parent.id, byKind: kind
  });
}
function sortDialog(pid) {
  const p = DB.get('products', pid); if (!isLoose(p) || p.byKind) return; // broken pieces are not sorted again
  const sm = stockMap();
  const row = kind => {
    const x = byProductsOf(pid, kind)[0];
    return `<div class="card" style="padding:12px"><div class="row between" style="margin-bottom:8px"><b>${t('by_' + kind)}</b>
        <small class="muted">→ ${x ? esc(pname(x)) + ' · ' + money(x.price) + '/' + t('u_kg') : t('new_item_made')}</small></div>
      <div class="form"><label class="field"><span>${t('weight_grams')}</span><input id="so_${kind}" inputmode="numeric" autocomplete="off" placeholder="0"></label>
        ${x ? '' : `<label class="field"><span>${t('sell_price')} (₹ / ${t('u_kg')})</span><input id="sop_${kind}" inputmode="decimal" autocomplete="off" value="${Math.round(num(p.price) * BY_PRICE[kind])}"></label>`}</div></div>`;
  };
  openModal(dlg({
    title: t('sort_grade') + ' — ' + esc(pname(p)), icon: 'tag',
    extra: `<span class="badge info" style="height:30px;font-size:15px">${t('loose_now')}: ${fmtQty(sm[pid] || 0, 'kg')}</span>`,
    body: `<p class="muted" style="margin-top:0">${t('sort_help')}</p><div class="stack">${row('broken')}${row('powder')}
      <div class="card" style="padding:12px"><b>${t('by_waste')}</b><div class="form" style="margin-top:8px">
        <label class="field"><span>${t('weight_grams')}</span><input id="so_waste" inputmode="numeric" autocomplete="off" placeholder="0"></label>
        <label class="field"><span>${t('note')}</span><input id="soNote"></label></div></div></div>
      <div class="change neutral" id="soSum" style="margin-top:12px"></div>`,
    foot: `${btnCancel()}<button class="btn primary lg" data-act="sortSave" data-id="${p.id}">${ic('check')}${t('save')}</button>`
  }), 'mid');
  const upd = () => {
    const g = k => Math.max(0, Math.round(num(($('#so_' + k) || {}).value)));
    const tot = g('broken') + g('powder') + g('waste'), left = r3((stockMap()[pid] || 0) - tot / 1000), el = $('#soSum');
    el.className = 'change ' + (left < -1e-9 ? 'err' : 'neutral');
    el.innerHTML = `<span>${t('taken_out')} ${fmtQty(tot / 1000, 'kg')}</span><span class="num">${left < -1e-9 ? t('not_enough_stock') : t('loose_left') + ' ' + fmtQty(left, 'kg')}</span>`;
  };
  $$('#so_broken,#so_powder,#so_waste').forEach(i => i.addEventListener('input', upd)); upd();
}
function sortSave(pid) {
  const p = DB.get('products', pid); if (!p) return;
  const g = k => Math.max(0, Math.round(num(($('#so_' + k) || {}).value)));
  const out = { broken: g('broken'), powder: g('powder'), waste: g('waste') }, tot = out.broken + out.powder + out.waste;
  if (!tot) { beepErr(); return toast(t('enter_qty'), 'err'); }
  if (tot / 1000 > (stockMap()[pid] || 0) + 1e-9) { beepErr(); return toast(t('not_enough_stock'), 'err'); }
  const ref = uid(), now = Date.now(), note = ($('#soNote') || {}).value ? $('#soNote').value.trim() : '';
  for (const kind of ['broken', 'powder']) {
    if (!out[kind]) continue;
    let x = byProductsOf(pid, kind)[0];
    if (!x) { const pr = num(($('#sop_' + kind) || {}).value); if (!(pr > 0)) { beepErr(); return toast(t('price_required'), 'err'); } x = newByProduct(p, kind, pr); }
    else if (num(x.cost) !== num(p.cost)) { x.cost = num(p.cost); DB.put('products', x); } // by-product carries the loose item's buy price
    const kg = r3(out[kind] / 1000);
    DB.put('stock', { id: uid(), date: now, pid: p.id, type: 'grade', qty: -kg, ref, note: pname(x) });
    DB.put('stock', { id: uid(), date: now, pid: x.id, type: 'grade', qty: kg, ref, note: pname(p) });
  }
  if (out.waste) DB.put('stock', { id: uid(), date: now, pid: p.id, type: 'waste', qty: -r3(out.waste / 1000), reason: 'sort', ref, note });
  closeModal(); beep(); toast(t('saved'), 'ok'); render();
}

/* ---------- count stock: shortage = loss, extra = correction ---------- */
function countStock(pid) {
  const p = DB.get('products', pid); if (!p || isOnSale(p)) return;
  const kg = p.unit === 'kg', cur = stockMap()[pid] || 0;
  const want = v => (kg ? v / 1000 : v);
  askNumber({
    title: t('count_stock') + ' — ' + pname(p), icon: 'clipboard-list', decimal: !kg, unit: kg ? t('u_g') : t('u_pcs'), size: 'mid', keepZero: true,
    top: `<div class="notice" style="margin-bottom:12px">${ic('info', 'ic-lg')}<div>${t('count_help')}<br>${t('pos_shows')}: <b>${fmtQty(cur, p.unit)}</b></div></div>`,
    hint: (v, raw) => { if (raw === '' || raw == null) return ''; const d = r3(want(v) - cur); return d ? { text: (d < 0 ? t('count_short') : t('count_extra')) + ' ' + fmtQty(Math.abs(d), p.unit), err: d < 0 } : t('count_same'); },
    onOk: (v, raw) => {
      if (raw === '' || raw == null) return toast(t('enter_qty'), 'err');
      const d = r3(want(v) - cur);
      if (d) DB.put('stock', d < 0
        ? { id: uid(), date: Date.now(), pid, type: 'waste', qty: d, reason: 'count', note: t('count_stock') }
        : { id: uid(), date: Date.now(), pid, type: 'adjust', qty: d, note: t('count_stock') });
      closeModal(); beep(); toast(d ? t('saved') : t('count_same'), 'ok'); render();
    }
  });
}

/* ---------- return to supplier (credit note: lowers what you owe him) ---------- */
function supReturn(pid) {
  const p = DB.get('products', pid); if (!p || isOnSale(p)) return;
  const last = DB.all('stock').filter(m => m.pid === pid && m.type === 'in' && m.supplier).sort((a, b) => b.date - a.date)[0];
  askNumber({
    title: t('sup_return') + ' — ' + pname(p), icon: 'rotate-ccw', unit: unitLbl(p.unit), decimal: true, size: 'mid',
    top: `<div class="form" style="margin-bottom:12px">
      <label class="field"><span>${t('supplier')} *</span><input id="srSup" list="srList" value="${esc(last ? last.supplier : '')}"><datalist id="srList">${supplierTotals().map(x => `<option value="${esc(x.name)}">`).join('')}</datalist></label>
      <label class="field"><span>${t('buy_rate')} / ${unitLbl(p.unit)}</span><input id="srRate" inputmode="decimal" autocomplete="off" value="${num(last ? last.rate : p.cost) || ''}"></label>
      <label class="field full"><span>${t('note')}</span><input id="srNote" placeholder="${t('sup_return_note')}"></label></div>`,
    hint: v => (v ? fmtQty(v, p.unit) + (num(($('#srRate') || {}).value) ? ' = ' + money(v * num($('#srRate').value)) : '') : ''),
    onOk: v => {
      if (!(v > 0)) return toast(t('enter_qty'), 'err');
      const sup = $('#srSup').value.trim(); if (!sup) { $('#srSup').focus(); return toast(t('supplier_required'), 'err'); }
      if (v > (stockMap()[pid] || 0) + 1e-9) { beepErr(); return toast(t('not_enough_stock'), 'err'); }
      const rate = num($('#srRate').value);
      DB.put('stock', { id: uid(), date: Date.now(), pid, type: 'sret', qty: -r3(v), rate, amount: r2(rate * v), supplier: sup, note: $('#srNote').value.trim() });
      closeModal(); beep(); toast(t('saved'), 'ok'); render();
    }
  });
}

/* ---------- loss report numbers (per loose item; its packets and by-products are counted under it, in kg) ---------- */
function lossRows(from, to) {
  const P = id => DB.get('products', id);
  const rootOf = p => { // → [loose item id, kg in one unit, kind]
    if (!p) return null;
    if (p.packMode === 'pre' && p.combo && p.combo.length === 1) {
      const c = P(p.combo[0].pid); if (!c || c.unit !== 'kg') return null;
      return [c.byKind && c.parent ? c.parent : c.id, num(p.combo[0].q), c.byKind ? 'by' : 'pack'];
    }
    if (p.unit !== 'kg' || isCombo(p)) return null;
    return p.byKind && p.parent ? [p.parent, 1, 'by'] : [p.id, 1, ''];
  };
  const rows = {}, row = id => rows[id] || (rows[id] = { pid: id, bought: 0, sold: 0, by: 0, waste: 0, loss: 0, why: {} });
  for (const m of DB.all('stock')) {
    if (m.date < from || m.date >= to) continue;
    const r = rootOf(P(m.pid)); if (!r) continue;
    const [id, k, kind] = r, q = num(m.qty) * k;
    if ((m.type === 'in' || m.type === 'sret') && kind === '') row(id).bought += q;
    if (m.type === 'grade' && kind === 'by') row(id).by += q;
    if (m.type === 'waste' || m.type === 'out') {
      const x = row(id), w = -q, why = m.reason || 'other';
      x.waste += w; x.why[why] = (x.why[why] || 0) + w; x.loss += -num(m.qty) * unitCost(P(m.pid) || {});
    }
  }
  for (const s of DB.all('sales')) {
    if (s.date < from || s.date >= to) continue;
    for (const it of s.items) {
      const parts = it.cb && it.cb.length ? it.cb.map(c => [c.pid, num(c.q) * num(it.q)]) : [[it.pid, num(it.q)]];
      for (const [pid, q] of parts) { const r = rootOf(P(pid)); if (r && r[2] !== 'by') row(r[0]).sold += q * r[1]; }
    }
  }
  return Object.values(rows).filter(x => x.waste > 1e-9 || x.by > 1e-9).map(x => {
    for (const k of ['bought', 'sold', 'by', 'waste']) x[k] = r3(x[k]);
    for (const k in x.why) x.why[k] = r3(x.why[k]);
    const base = x.bought > 0 ? x.bought : x.sold + x.waste + x.by; // loss out of what was bought in the period
    return { ...x, loss: r2(x.loss), pct: base > 0 ? Math.round(x.waste / base * 1000) / 10 : 0 };
  }).sort((a, b) => b.loss - a.loss);
}

Object.assign(ACT, {
  packStation: el => { PK = null; packDialog(el.dataset.id); },
  packAddSize: el => packAddSize(el),
  packSave: () => packSave(),
  unpack: el => unpackDialog(el.dataset.id),
  sortGrade: el => sortDialog(el.dataset.id),
  sortSave: el => sortSave(el.dataset.id),
  countStock: el => countStock(el.dataset.id),
  supReturn: el => supReturn(el.dataset.id)
});
