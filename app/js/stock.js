/* Sukhameva POS — STOCK: items, item detail, item form, stock in / wastage, make packets, labels,
 * suppliers, stock history, rate list, order list. */
'use strict';

RENDER.stock = function () {
  const tab = (k, icon, label) => `<button class="${S.stockTab === k ? 'on' : ''}" data-act="stockTab" data-t="${k}">${ic(icon)}${label}</button>`;
  $('#main').innerHTML = `<div class="tabs">${tab('items', 'package', t('products'))}${tab('moves', 'history', t('stock_history'))}${tab('sup', 'truck', t('suppliers'))}</div><div id="stockBody"></div>`;
  ({ items: stockItems, moves: stockMoves, sup: stockSuppliers })[S.stockTab]();
};

function stockItems() {
  const sm = stockMap(), q = normQ(S.stockQ), all = DB.all('products');
  const list = all.filter(p => matchQ(q, p.name.en, p.name.gu, p.name.hi, p.barcode, p.plu))
    .filter(p => S.stockCat === 'all' || (p.cat || 'other') === S.stockCat)
    .filter(p => !S.stockLow || isLow(p, sm[p.id] || 0))
    .sort((a, b) => (a.sort ?? 999) - (b.sort ?? 999) || pname(a).localeCompare(pname(b)));
  const lows = all.filter(p => p.active !== false && isLow(p, sm[p.id] || 0));
  const value = all.filter(p => !isOnSale(p)).reduce((a, p) => a + Math.max(0, sm[p.id] || 0) * unitCost(p), 0);
  const exps = expiryAlerts();
  const cats = [...new Set(all.map(p => p.cat || 'other'))];
  $('#stockBody').innerHTML = `
    <div class="kpis">${kpi('package', t('products'), all.length, 'info')}${kpi('triangle-alert', t('low_stock'), lows.length, lows.length ? 'bad' : 'ok')}
      ${kpi('wallet', t('stock_value'), money0(value), 'brand')}${kpi('clock', t('expiry_alert'), exps.length, exps.length ? 'warn' : 'ok')}</div>
    ${exps.length ? `<div class="banner">${ic('clock')}<span class="grow"><b>${t('expiry_alert')}:</b> ${exps.slice(0, 6).map(s => `${esc(pname(DB.get('products', s.pid)))} (${fmtDate(fromYmd(s.exp))})`).join(', ')}</span></div>` : ''}
    <div class="toolbar">
      <label class="search">${ic('search')}<input id="stockQ" placeholder="${t('search_product')}" value="${esc(S.stockQ)}"></label>
      <select id="stockCat" style="width:auto"><option value="all">${t('all')}</option>${cats.map(c => `<option value="${esc(c)}" ${S.stockCat === c ? 'selected' : ''}>${esc(catName(c))}</option>`).join('')}</select>
      <button class="chip ${S.stockLow ? 'on' : ''}" data-act="stockLow">${ic('triangle-alert', 'ic-sm')}${t('low_stock')}</button>
      <span class="grow"></span>
      <button class="btn" data-act="rateList">${ic('list')}${t('rate_list')}</button>
      <button class="btn" data-act="orderList">${ic('clipboard-list')}${t('order_list')}</button>
      <button class="btn" data-act="xlsDialog" data-k="items">${ic('file-spreadsheet')}Excel</button>
      <button class="btn primary" data-act="editProd" data-id="">${ic('plus')}${t('new_product')}</button>
    </div>
    ${list.length ? `<div class="table-wrap"><table><thead><tr><th>${t('product')}</th><th class="n">${t('in_stock')}</th><th class="n">${t('sell_price')}</th><th class="n hide-sm">${t('buy_price')}</th><th></th></tr></thead><tbody>
    ${list.map(p => {
      const st = sm[p.id] || 0, low = isLow(p, st);
      return `<tr class="click" data-act="itemDetail" data-id="${p.id}" ${p.active === false ? 'style="opacity:.55"' : ''}>
        <td><div class="cell-item">${pic(p)}<div><b>${esc(pname(p))}</b><small>${esc(catName(p.cat))}${isCombo(p) ? ' · ' + t(p.packMode === 'pre' ? 'packet' : 'gift_box') : ''}${p.active === false ? ' · ' + t('hidden') : ''}${p.barcode ? ' · ' + esc(p.barcode) : ''}</small></div></div></td>
        <td class="n">${isOnSale(p) ? `<span class="badge info">${t('can_make')} ${st}</span>` : `<span class="badge ${st <= 0 ? 'bad' : low ? 'warn' : 'ok'}">${fmtQty(st, p.unit)}</span>`}</td>
        <td class="n"><b>${money(p.price)}</b>${num(p.wprice) ? `<br><small class="muted">${t('wholesale')} ${money(p.wprice)}</small>` : ''}</td>
        <td class="n muted hide-sm">${money(unitCost(p))}</td>
        <td class="n"><div class="acts">${isOnSale(p) ? '' : p.packMode === 'pre'
          ? `<button class="btn sm" data-act="makePackets" data-id="${p.id}">${ic('package-plus', 'ic-sm')}${t('make_packets')}</button>`
          : `<button class="btn sm" data-act="stockIn" data-id="${p.id}">${ic('package-plus', 'ic-sm')}${t('stock_in')}</button>`}</div></td></tr>`;
    }).join('')}</tbody></table></div>` : emptyBox('package', t('no_products'))}`;
  const sq = $('#stockQ');
  sq.addEventListener('input', () => { S.stockQ = sq.value; const pos = sq.selectionStart; stockItems(); const n = $('#stockQ'); n.focus(); n.setSelectionRange(pos, pos); });
  $('#stockCat').addEventListener('change', e => { S.stockCat = e.target.value; stockItems(); });
}

/* ---------- item detail: big action tiles ---------- */
function itemDetail(id) {
  const p = DB.get('products', id); if (!p) return;
  const st = stockMap()[p.id] || 0;
  const moves = DB.all('stock').filter(m => m.pid === id).sort((a, b) => b.date - a.date).slice(0, 6);
  const tile = (act, icon, label, help) => `<button class="atile" data-act="${act}" data-id="${p.id}">${ic(icon)}${label}${help ? `<small>${help}</small>` : ''}</button>`;
  openModal(dlg({
    title: esc(pname(p)), icon: null,
    extra: `<span class="badge ${isLow(p, st) ? 'warn' : 'ok'}">${isOnSale(p) ? t('can_make') + ' ' + st : fmtQty(st, p.unit)}</span>`,
    body: `<div class="row" style="margin-bottom:16px;align-items:flex-start">${pic(p, 'lg')}
        <div class="grow"><div class="muted">${esc(catName(p.cat))}${p.barcode ? ' · ' + ic('barcode', 'ic-sm') + ' ' + esc(p.barcode) : ''}${p.plu ? ' · PLU ' + esc(p.plu) : ''}</div>
        <div style="font-size:22px;font-weight:700">${money(p.price)} <small class="muted">/ ${unitLbl(p.unit)}</small></div>
        <div class="muted">${t('buy_price')} ${money(unitCost(p))}${num(p.mrp) ? ' · MRP ' + money(p.mrp) : ''}${num(p.wprice) ? ' · ' + t('wholesale') + ' ' + money(p.wprice) : ''}</div>
        ${isCombo(p) ? `<div class="muted">${ic('layers', 'ic-sm')} ${p.combo.map(c => esc(pname(DB.get('products', c.pid))) + ' ' + fmtQty(c.q, (DB.get('products', c.pid) || {}).unit)).join(' + ')}</div>` : ''}</div></div>
      <div class="atiles">
        ${isOnSale(p) ? '' : p.packMode === 'pre' ? tile('makePackets', 'package-plus', t('make_packets'), t('make_packets_help')) : tile('stockIn', 'package-plus', t('stock_in'), t('stock_in_help'))}
        ${isLoose(p) ? tile('packStation', 'boxes', t('packing_station'), t('packing_tile_help')) : ''}
        ${p.packMode === 'pre' && isCombo(p) ? tile('unpack', 'package', t('open_packets'), t('open_packets_tile')) : ''}
        ${isLoose(p) && !p.byKind ? tile('sortGrade', 'tag', t('sort_grade'), t('sort_tile_help')) : ''}
        ${isOnSale(p) ? '' : tile('stockOut', 'package-minus', t('wastage'), t('wastage_help'))}
        ${isOnSale(p) ? '' : tile('countStock', 'clipboard-list', t('count_stock'), t('count_tile_help'))}
        ${isOnSale(p) || p.packMode === 'pre' ? '' : tile('supReturn', 'rotate-ccw', t('sup_return'), t('sup_return_help'))}
        ${tile('labels', 'barcode', t('print_labels'), p.unit === 'kg' ? t('labels_help_kg') : t('labels_help'))}
        ${tile('editProd', 'pencil', t('edit_product'), '')}
      </div>
      ${moves.length ? `<h3 style="margin:18px 0 8px">${t('stock_history')}</h3><div class="table-wrap"><table><tbody>${moves.map(moveRow).join('')}</tbody></table></div>` : ''}`
  }), 'mid');
}
const MOVE = { in: ['package-plus', 'stock_in'], waste: ['package-minus', 'wastage'], out: ['package-minus', 'wastage'], adjust: ['pencil', 'adjust'], pack: ['layers', 'packing'],
  unpack: ['package', 'open_packets'], grade: ['tag', 'sort_grade'], sret: ['rotate-ccw', 'sup_return'] };
function moveRow(m) {
  const p = DB.get('products', m.pid), d = MOVE[m.type] || ['package', m.type];
  return `<tr><td class="num">${fmtDate(m.date)}</td><td><span class="row" style="gap:6px">${ic(d[0], 'ic-sm')}${t(d[1])}</span>
    <small class="muted">${[m.supplier, m.reason && t('w_' + m.reason), m.exp && t('expiry') + ' ' + fmtDate(fromYmd(m.exp)), m.note].filter(Boolean).map(esc).join(' · ')}</small></td>
    <td class="n"><b style="color:${m.qty < 0 ? 'var(--danger)' : 'var(--ok)'}">${m.qty > 0 ? '+' : ''}${fmtQty(m.qty, p ? p.unit : 'kg')}</b></td>
    <td class="n">${m.amount ? money(m.amount) : ''}</td></tr>`;
}

/* ---------- stock in / wastage ---------- */
function stockMove(pid, kind) {
  const p = DB.get('products', pid); if (!p) return;
  askNumber({
    title: (kind === 'in' ? t('stock_in') : t('wastage')) + ' — ' + pname(p), icon: kind === 'in' ? 'truck' : 'package-minus',
    unit: unitLbl(p.unit), decimal: true, size: 'mid',
    quick: [1, 5, 10, 25, 50].map(n => [n, n + ' ' + unitLbl(p.unit)]),
    top: kind === 'in' ? `<div class="form" style="margin-bottom:12px">
        <label class="field"><span>${t('buy_rate')} / ${unitLbl(p.unit)}</span><input id="smRate" inputmode="decimal" autocomplete="off" value="${num(p.cost) || ''}"></label>
        <label class="field"><span>${t('supplier')}</span><input id="smSup" list="supList"><datalist id="supList">${supplierTotals().map(x => `<option value="${esc(x.name)}">`).join('')}</datalist></label>
        <label class="field"><span>${t('paid_now')} (₹)</span><input id="smPaid" inputmode="decimal" autocomplete="off" placeholder="${t('blank_full')}"><div class="seg" style="margin-top:8px"><button type="button" data-act="payFrom" data-m="cash">${ic('coins')}${t('from_galla')}</button><button class="on" type="button" data-act="payFrom" data-m="bank">${ic('smartphone')}${t('from_bank')}</button></div></label>
        <label class="field"><span>${t('expiry')} <small>${t('optional')}</small></span><input id="smExp" type="date" style="width:100%"></label></div>`
      : `<div class="seg">${['dry_loss', 'damaged', 'pest', 'expired', 'other'].map((r, i) => `<button class="${i ? '' : 'on'}" data-act="wReason" data-r="${r}">${t('w_' + r)}</button>`).join('')}</div>
        <label class="field" style="margin-bottom:12px"><span>${t('note')}</span><input id="smNote"></label>`,
    hint: v => v ? fmtQty(v, p.unit) + (kind === 'in' && num(($('#smRate') || {}).value) ? ' = ' + money(v * num($('#smRate').value)) : '') : '',
    onOk: v => {
      if (!(v > 0)) return toast(t('enter_qty'), 'err');
      const rec = { id: uid(), date: Date.now(), pid, type: kind, qty: kind === 'in' ? v : -v };
      if (kind === 'in') {
        rec.rate = num($('#smRate').value); rec.supplier = $('#smSup').value.trim(); rec.amount = r2(rec.rate * v);
        const pv = $('#smPaid').value.trim(); rec.paid = pv === '' ? rec.amount : Math.min(num(pv), rec.amount);
        rec.payMode = ($('[data-act="payFrom"].on') || {}).dataset?.m || 'bank';
        rec.exp = $('#smExp').value || '';
        if (rec.rate && rec.rate !== num(p.cost)) { p.cost = rec.rate; DB.put('products', p); }
      } else { rec.reason = ($('[data-act="wReason"].on') || {}).dataset?.r || 'other'; rec.note = $('#smNote').value.trim(); }
      DB.put('stock', rec); closeModal(); beep(); toast(t('saved'), 'ok'); render();
    }
  });
}

/* ---------- make packets from loose stock ---------- */
function makePackets(pid) {
  const p = DB.get('products', pid); if (!p || !isCombo(p)) return;
  const sm = stockMap();
  const can = Math.max(0, Math.min(...p.combo.map(c => Math.floor((sm[c.pid] || 0) / num(c.q) + 1e-9))));
  askNumber({
    title: t('make_packets') + ' — ' + pname(p), icon: 'package-plus', decimal: false, unit: t('u_pcs'), size: 'mid',
    quick: [5, 10, 20, 50].filter(n => n <= can).map(n => [n, String(n)]).concat(can ? [[can, t('all') + ' ' + can]] : []),
    top: `<div class="notice" style="margin-bottom:12px">${ic('layers', 'ic-lg')}<div>${t('make_packets_help')}<br><b>${p.combo.map(c => esc(pname(DB.get('products', c.pid))) + ' ' + fmtQty(c.q, (DB.get('products', c.pid) || {}).unit) + ' × N').join(' + ')}</b>
      <br>${t('can_make')}: <b>${can}</b></div></div>
      <label class="check" style="margin-bottom:12px"><input type="checkbox" id="mpLabels" checked><span>${t('print_labels_too')}</span></label>`,
    hint: v => v > can ? { text: t('not_enough_stock'), err: 1 } : v ? p.combo.map(c => fmtQty(c.q * v, (DB.get('products', c.pid) || {}).unit) + ' ' + pname(DB.get('products', c.pid))).join(', ') : '',
    onOk: v => {
      v = Math.floor(v);
      if (!(v > 0)) return toast(t('enter_qty'), 'err');
      if (v > can) { beepErr(); return toast(t('not_enough_stock'), 'err'); }
      const ref = uid(), now = Date.now(), exp = p.shelf ? ymd(addDays(now, +p.shelf)) : '';
      DB.put('stock', { id: uid(), date: now, pid: p.id, type: 'pack', qty: v, ref, exp });
      for (const c of p.combo) DB.put('stock', { id: uid(), date: now, pid: c.pid, type: 'pack', qty: -r3(num(c.q) * v), ref, note: pname(p) });
      const lbl = $('#mpLabels').checked;
      closeModal(); beep(); toast(t('packets_made', { n: v }), 'ok'); render();
      if (lbl) labelsFor(p, v);
    }
  });
}

/* ---------- labels ---------- */
function labelsDialog(pid) {
  const p = DB.get('products', pid); if (!p) return;
  ensureCodes(p); // give the item its barcode / PLU now, so the preview shows the real code
  const kg = p.unit === 'kg';
  openModal(dlg({
    title: t('print_labels') + ' — ' + esc(pname(p)), icon: 'barcode',
    body: `<div class="form">
      ${kg ? `<label class="field"><span>${t('packet_weight')} (${t('u_g')})</span><input id="lbW" inputmode="numeric" autocomplete="off" value="250"></label>` : ''}
      <label class="field"><span>${t('copies')}</span><input id="lbN" inputmode="numeric" autocomplete="off" value="10"></label>
      <label class="field"><span>${t('packed_on')}</span><input id="lbPk" type="date" value="${ymd(Date.now())}" style="width:100%"></label>
      <label class="field"><span>${t('best_before')}</span><input id="lbBb" type="date" value="${p.shelf ? ymd(addDays(Date.now(), +p.shelf)) : ''}" style="width:100%"></label>
      <label class="field"><span>${t('label_size')}</span><select id="lbSize">${Object.keys(LABEL_SIZES).map(k => `<option ${CFG.label.size === k ? 'selected' : ''}>${k}</option>`).join('')}</select></label></div>
      <div class="notice" style="margin-top:14px">${ic('info')}<div>${kg ? t('labels_help_kg') : t('labels_help')}</div></div>
      <div id="lbPrev" style="margin-top:14px;display:flex;justify-content:center"></div>`,
    foot: `${btnCancel()}<button class="btn primary lg" data-act="labelsPrint" data-id="${p.id}">${ic('printer')}${t('print')}</button>`
  }), 'mid');
  const prev = () => { const o = labelData(p); $('#lbPrev').innerHTML = `<div style="border:1px dashed var(--line-2);transform:scale(1.6);transform-origin:top;margin-bottom:60px">${labelHtml(o[0])}</div>`; };
  $$('#lbW,#lbN,#lbPk,#lbBb,#lbSize').forEach(el => el.addEventListener('input', () => { CFG.label.size = $('#lbSize').value; prev(); }));
  prev();
}
function ensureCodes(p) {
  let ch = false;
  if (!p.barcode) { p.barcode = newItemCode(); ch = true; }
  if (p.unit === 'kg' && !p.plu) { p.plu = newPlu(); ch = true; }
  if (ch) DB.put('products', p);
}
function labelData(p, n) {
  // packet weight 1 g … 99.999 kg (the most a weight label can carry)
  const kg = p.unit === 'kg', g = kg ? Math.min(99999, Math.max(1, Math.round(num(($('#lbW') || {}).value) || 250))) : 0;
  const pk = ($('#lbPk') || {}).value, bb = ($('#lbBb') || {}).value;
  const one = {
    name: pname(p), line2: kg ? fmtQty(g / 1000, 'kg') : (p.hsn ? 'HSN ' + p.hsn : ''),
    price: kg ? r2(num(p.price) * g / 1000) : num(p.price), mrp: kg ? 0 : num(p.mrp),
    code: (kg ? weightLabelCode(p, g) : p.barcode) || '', // '' = cannot be made (bad PLU): nothing is printed
    packed: pk ? fmtDate(fromYmd(pk)) : '', best: bb ? fmtDate(fromYmd(bb)) : ''
  };
  return new Array(Math.max(1, Math.min(500, Math.round(n || num(($('#lbN') || {}).value) || 1)))).fill(one);
}
/* print labels, or say why not (a weight label needs a PLU of 1 to 99999) */
function printLabelList(list) {
  if (!list.length || !list[0].code) { beepErr(); toast(t('plu_bad'), 'err'); return false; }
  printLabels(list); return true;
}
function labelsFor(p, n) {
  ensureCodes(p);
  printLabelList(labelData(p, n).map(o => ({ ...o, packed: fmtDate(Date.now()), best: p.shelf ? fmtDate(addDays(Date.now(), +p.shelf)) : '' })));
}

/* ---------- item form ---------- */
let PIMG = '', PICON = '', PCOMBO = [], PEDIT = '', PSTOCK0 = 0;
function editProd(id, preset) {
  const p = id ? DB.get('products', id) : null;
  const sm = stockMap(), v = (k, d) => esc(p && p[k] != null && p[k] !== 0 ? p[k] : (preset && preset[k]) || d || '');
  PSTOCK0 = p ? sm[p.id] || 0 : 0; // stock shown in the form: only a change typed by the user corrects the stock
  PIMG = p ? p.img || '' : ''; PICON = p ? p.icon || '🥜' : '🥜';
  PCOMBO = p && p.combo ? p.combo.map(c => ({ ...c })) : []; PEDIT = p ? p.id : '';
  const cats = [...new Set([...CATS, ...DB.all('products').map(x => x.cat).filter(Boolean)])];
  const combo = p && isCombo(p);
  openModal(dlg({
    title: p ? t('edit_product') : t('new_product'), icon: p ? 'pencil' : 'plus',
    body: `<div class="form">
      <label class="field"><span>${t('name_en')} *</span><input id="pfEn" value="${esc(p ? p.name.en : '')}" autofocus></label>
      <label class="field"><span>${t('name_gu')}</span><input id="pfGu" value="${esc(p ? p.name.gu : '')}"></label>
      <label class="field"><span>${t('name_hi')}</span><input id="pfHi" value="${esc(p ? p.name.hi : '')}"></label>
      <label class="field"><span>${t('category')}</span><input id="pfCat" list="catList" value="${esc(p ? catName(p.cat) : catName('dry'))}">
        <datalist id="catList">${cats.map(c => `<option value="${esc(catName(c))}">`).join('')}</datalist></label>
      <label class="field"><span>${t('sell_by')}</span><select id="pfUnit"><option value="kg" ${!p || p.unit === 'kg' ? 'selected' : ''}>${t('per_kg')}</option>
        <option value="pcs" ${p && p.unit === 'pcs' ? 'selected' : ''}>${t('per_pcs')}</option></select></label>
      <label class="field"><span>${t('sell_price')} (₹) *</span><input id="pfPrice" inputmode="decimal" autocomplete="off" value="${v('price')}"></label>
      <label class="field"><span>MRP (₹) <small>${t('optional')}</small></span><input id="pfMrp" inputmode="decimal" autocomplete="off" value="${v('mrp')}"></label>
      <label class="field"><span>${t('wholesale_price')} (₹) <small>${t('optional')}</small></span><input id="pfWprice" inputmode="decimal" autocomplete="off" value="${v('wprice')}"></label>
      <label class="field"><span>${t('buy_price')} (₹) <small id="pfCostHint">${combo ? t('pack_cost_hint') : ''}</small></span><input id="pfCost" inputmode="decimal" autocomplete="off" value="${v('cost')}"></label>
      <label class="field"><span>${t('in_stock')} ${combo && isOnSale(p) ? `<small>(${t('can_make')})</small>` : ''}</span><input id="pfStock" inputmode="decimal" autocomplete="off" value="${PSTOCK0}" ${combo && isOnSale(p) ? 'disabled' : ''}></label>
      <label class="field"><span>${t('low_alert')}</span><input id="pfLow" inputmode="decimal" autocomplete="off" value="${p ? num(p.low) : 2}"></label>
      <label class="field"><span>GST %</span><select id="pfGst">${[0, 5, 12, 18].map(g => `<option ${num(p ? p.gst : 5) === g ? 'selected' : ''}>${g}</option>`).join('')}</select></label>
      <label class="field"><span>HSN</span><input id="pfHsn" value="${v('hsn')}" placeholder="0801 / 0802 / 0813"></label>
      <label class="field"><span>${ic('barcode', 'ic-sm')}${t('barcode')} <small>${t('scan_here')}</small></span><input id="pfCode" data-scan="keep" value="${v('barcode')}"></label>
      <label class="field"><span>PLU <small>${t('plu_help')}</small></span><input id="pfPlu" inputmode="numeric" value="${v('plu')}"></label>
      <label class="field"><span>${t('shelf_days')}</span><input id="pfShelf" inputmode="numeric" autocomplete="off" value="${v('shelf', '180')}"></label>
      <div class="field full"><span>${t('icon')}</span><div class="iconpick" id="iconpick">${PICS.map(i => `<button type="button" class="${i === PICON ? 'on' : ''}" data-act="pickIcon" data-i="${i}">${i}</button>`).join('')}</div></div>
      <div class="field full"><span>${t('photo')}</span><div class="row"><input type="file" id="pfImg" accept="image/*" style="max-width:320px;height:auto;padding:8px">
        <span id="pfImgPrev">${PIMG ? `<span class="pic"><img src="${esc(PIMG)}" alt=""></span>` : ''}</span>
        <button type="button" class="btn sm" data-act="clearImg">${t('remove_photo')}</button></div></div>
      <div class="field full card" style="padding:14px"><span>${ic('layers', 'ic-sm')}${t('pack_items')}</span><small class="help">${t('pack_help')}</small>
        <div class="seg" style="margin:10px 0" id="pfMode"><button type="button" class="${!p || p.packMode === 'pre' ? 'on' : ''}" data-act="packMode" data-m="pre">${t('mode_pre')}</button>
          <button type="button" class="${p && isCombo(p) && p.packMode !== 'pre' ? 'on' : ''}" data-act="packMode" data-m="onsale">${t('mode_onsale')}</button></div>
        <div id="comboRows"></div><button type="button" class="btn sm" data-act="comboAdd" style="align-self:flex-start">${ic('plus', 'ic-sm')}${t('add_item')}</button></div>
      <label class="check"><input type="checkbox" id="pfAct" ${!p || p.active !== false ? 'checked' : ''}><span>${t('show_in_sell')}</span></label>
    </div>`,
    foot: `${p ? `<button class="btn danger-ghost lg" data-act="delProd" data-id="${p.id}" style="margin-right:auto">${ic('trash-2')}${t('delete')}</button>` : ''}
      ${btnCancel()}<button class="btn primary lg" data-act="saveProd" data-id="${p ? p.id : ''}">${ic('check')}${t('save')}</button>`
  }), 'wide');
  $('#pfImg').addEventListener('change', e => {
    const f = e.target.files[0]; if (!f) return;
    const rd = new FileReader();
    rd.onload = () => {
      const img = new Image();
      img.onload = () => {
        const c = document.createElement('canvas'), s = 160, k = Math.min(img.width, img.height);
        c.width = c.height = s;
        c.getContext('2d').drawImage(img, (img.width - k) / 2, (img.height - k) / 2, k, k, 0, 0, s, s);
        PIMG = c.toDataURL('image/jpeg', 0.8);
        $('#pfImgPrev').innerHTML = `<span class="pic"><img src="${PIMG}" alt=""></span>`;
      };
      img.src = rd.result;
    };
    rd.readAsDataURL(f);
  });
  drawCombo();
}
function readCombo() {
  $$('#comboRows .crow').forEach((r, i) => {
    if (!PCOMBO[i]) return;
    PCOMBO[i].pid = r.querySelector('select').value;
    const p = DB.get('products', PCOMBO[i].pid), v = num(r.querySelector('input').value);
    PCOMBO[i].q = p && p.unit === 'kg' ? v / 1000 : v;
  });
}
function drawCombo() {
  const opts = DB.all('products').filter(x => !isCombo(x) && x.id !== PEDIT).sort((a, b) => pname(a).localeCompare(pname(b)));
  $('#comboRows').innerHTML = PCOMBO.map((c, i) => {
    const p = DB.get('products', c.pid), kg = !p || p.unit === 'kg';
    return `<div class="row crow" style="margin-bottom:8px;flex-wrap:nowrap"><select class="grow" style="width:auto">${opts.map(o =>
      `<option value="${o.id}" ${o.id === c.pid ? 'selected' : ''}>${esc(o.icon || '')} ${esc(pname(o))}</option>`).join('')}</select>
      <input inputmode="decimal" autocomplete="off" style="width:110px" value="${c.q ? (kg ? Math.round(c.q * 1000) : c.q) : ''}" placeholder="${kg ? t('u_g') : t('u_pcs')}">
      <span class="muted" style="width:44px">${kg ? t('u_g') : t('u_pcs')}</span>
      <button type="button" class="btn sm icon" data-act="comboDel" data-i="${i}" aria-label="${t('delete')}">${ic('x', 'ic-sm')}</button></div>`;
  }).join('');
  $$('#comboRows select').forEach(sel => sel.addEventListener('change', () => { readCombo(); drawCombo(); }));
  $$('#comboRows input').forEach(inp => inp.addEventListener('input', readCombo));
  const h = $('#pfCostHint'); if (h) h.textContent = PCOMBO.length ? t('pack_cost_hint') : '';
  $('#pfMode').style.display = PCOMBO.length ? '' : 'none';
  const onsale = PCOMBO.length && ($('#pfMode .on') || {}).dataset?.m === 'onsale';
  const st = $('#pfStock'); if (st) st.disabled = !!onsale;
}
function saveProd(id) {
  const en = $('#pfEn').value.trim();
  if (!en) { toast(t('name_required'), 'err'); return $('#pfEn').focus(); }
  const price = num($('#pfPrice').value);
  if (!(price > 0)) { toast(t('price_required'), 'err'); return $('#pfPrice').focus(); }
  const code = asciiDigits($('#pfCode').value).replace(/\s+/g, ''), plu = asciiDigits($('#pfPlu').value.trim());
  if (plu && !pluOk(plu)) { toast(t('plu_bad'), 'err'); return $('#pfPlu').focus(); }
  const dup = DB.all('products').find(x => x.id !== id && ((code && x.barcode === code) || (plu && x.plu && +x.plu === +plu)));
  if (dup) { toast(t('code_used_by') + ' ' + pname(dup), 'err'); return; }
  const catTxt = $('#pfCat').value.trim();
  const cat = CATS.find(c => catName(c) === catTxt || c === catTxt) || catTxt || 'other';
  const old = id ? DB.get('products', id) : null;
  const p = old || { id: uid(), opening: 0, sort: 999 };
  p.name = { en, gu: $('#pfGu').value.trim(), hi: $('#pfHi').value.trim() };
  readCombo();
  p.combo = PCOMBO.filter(c => c.pid && c.q > 0 && c.pid !== p.id).map(c => ({ pid: c.pid, q: r3(c.q) }));
  p.packMode = p.combo.length ? (($('#pfMode .on') || {}).dataset?.m || 'pre') : '';
  Object.assign(p, {
    cat, unit: p.combo.length ? 'pcs' : $('#pfUnit').value, price, mrp: num($('#pfMrp').value), wprice: num($('#pfWprice').value),
    cost: num($('#pfCost').value), low: num($('#pfLow').value), gst: num($('#pfGst').value), hsn: $('#pfHsn').value.trim(),
    barcode: code, plu, shelf: num($('#pfShelf').value), icon: PICON, img: PIMG, active: $('#pfAct').checked
  });
  const sv = $('#pfStock').value.trim(), want = num(sv);
  DB.put('products', p);
  // correct the stock only when the number was changed here (an empty box or a sale on another counter meanwhile changes nothing)
  if (!isOnSale(p) && sv !== '' && want !== PSTOCK0) {
    const diff = r3(want - (stockMap()[p.id] || 0));
    if (diff) DB.put('stock', { id: uid(), date: Date.now(), pid: p.id, type: 'adjust', qty: diff, note: t('stock_set') });
  }
  closeModal(); toast(t('saved'), 'ok'); render();
}

/* ---------- history & suppliers ---------- */
function stockMoves() {
  const list = DB.all('stock').sort((a, b) => b.date - a.date).slice(0, 400);
  $('#stockBody').innerHTML = list.length ? `<div class="table-wrap"><table><thead><tr><th>${t('date')}</th><th>${t('type')}</th><th class="n">${t('qty')}</th><th class="n">${t('amount')}</th><th>${t('product')}</th><th></th></tr></thead><tbody>
    ${list.map(m => moveRow(m).replace('</tr>', `<td>${esc(pname(DB.get('products', m.pid)))}</td><td class="n"><button class="btn sm icon ghost" data-act="delStock" data-id="${m.id}" aria-label="${t('delete')}">${ic('trash-2', 'ic-sm')}</button></td></tr>`)).join('')}
    </tbody></table></div>` : emptyBox('history', t('no_moves'));
}
function stockSuppliers() {
  const list = supplierTotals();
  $('#stockBody').innerHTML = `<p class="muted">${t('supplier_help')}</p>` + (list.length ? `<div class="table-wrap"><table><thead><tr><th>${t('name')}</th><th class="n hide-sm">${t('total_purchase')}</th><th class="n hide-sm">${t('paid')}</th><th class="n">${t('pending')}</th><th></th></tr></thead><tbody>
    ${list.map(x => `<tr class="click" data-act="supLedger" data-n="${esc(x.name)}"><td><div class="cell-item"><span class="avatar">${ic('truck', 'ic-sm')}</span><div><b>${esc(x.name)}</b><small>${x.last ? fmtDate(x.last) : ''}</small></div></div></td>
      <td class="n hide-sm">${money(x.buy)}</td><td class="n hide-sm">${money(x.paid)}</td>
      <td class="n"><span class="badge ${x.due > 0 ? 'bad' : 'ok'}">${money(x.due)}</span></td>
      <td class="n"><button class="btn sm primary" data-act="supPay" data-n="${esc(x.name)}">${ic('send', 'ic-sm')}${t('pay')}</button></td></tr>`).join('')}
    </tbody></table></div>` : emptyBox('truck', t('no_suppliers')));
}
/* one supplier: every purchase and payment, with the running balance */
function supLedger(name) {
  const rows = [];
  for (const s of DB.all('stock')) if (s.type === 'in' && s.supplier === name) {
    const p = DB.get('products', s.pid);
    rows.push({ date: s.date, icon: 'package-plus', txt: `${esc(pname(p))} · ${fmtQty(s.qty, p ? p.unit : 'kg')}${num(s.rate) ? ' × ' + money(s.rate) : ''}${num(s.paid) ? ' · ' + t(s.payMode === 'cash' ? 'from_galla' : 'from_bank') : ''}`,
      plus: num(s.amount), minus: num(s.paid) });
  }
  for (const s of DB.all('stock')) if (s.type === 'sret' && s.supplier === name) {
    const p = DB.get('products', s.pid);
    rows.push({ date: s.date, icon: 'rotate-ccw', txt: `${t('sup_return')} · ${esc(pname(p))} · ${fmtQty(-s.qty, p ? p.unit : 'kg')}${s.note ? ' · ' + esc(s.note) : ''}`, plus: -num(s.amount), minus: 0 });
  }
  for (const x of DB.all('supay')) if (x.sup === name) rows.push({ date: x.date, icon: 'send', txt: `${t('pay')} · ${t(x.mode === 'cash' ? 'from_galla' : 'from_bank')}${x.note ? ' · ' + esc(x.note) : ''}`, plus: 0, minus: num(x.amt), payId: x.id });
  rows.sort((a, b) => a.date - b.date);
  let run = 0; for (const r of rows) { run = r2(run + r.plus - r.minus); r.bal = run; }
  openModal(dlg({
    title: esc(name), icon: 'truck',
    extra: `<span class="badge ${run > 0 ? 'bad' : 'ok'}" style="height:30px;font-size:15px">${t('pending')} ${money(run)}</span>`,
    body: `<div class="row" style="margin-bottom:14px"><button class="btn primary lg" data-act="supPay" data-n="${esc(name)}">${ic('send')}${t('pay')}</button></div>
      ${rows.length ? `<div class="table-wrap"><table class="ledger"><thead><tr><th class="d">${t('date')}</th><th>${t('detail')}</th><th class="n">${t('total_purchase')} +</th><th class="n">${t('paid')} −</th><th class="n">${t('balance')}</th><th></th></tr></thead><tbody>
      ${rows.slice().reverse().map(r => `<tr><td class="num d">${fmtDate(r.date)}</td><td><span class="row" style="gap:6px;flex-wrap:nowrap">${ic(r.icon, 'ic-sm')}${r.txt}</span><small class="dsub muted num">${fmtDate(r.date)}</small></td>
        <td class="n">${r.plus ? money(r.plus) : ''}</td><td class="n">${r.minus ? money(r.minus) : ''}</td><td class="n"><b>${money(r.bal)}</b></td>
        <td class="n">${r.payId ? `<button class="btn sm icon ghost" data-act="delSupPay" data-id="${r.payId}" aria-label="${t('delete')}">${ic('trash-2', 'ic-sm')}</button>` : ''}</td></tr>`).join('')}
      </tbody></table></div>` : emptyBox('truck', t('no_entries'))}`
  }), 'wide');
}
function supPay(name) {
  const x = supplierTotals().find(s => s.name === name); if (!x) return;
  askNumber({ title: t('pay') + ' — ' + name, icon: 'send', unit: '₹', quick: x.due > 0 ? [[x.due, money(x.due) + ' (' + t('full') + ')']] : [],
    top: `<div class="amount-xl" style="font-size:28px;margin-bottom:10px">${t('pending')}: ${money(x.due)}</div><div class="seg" style="margin-top:8px"><button type="button" data-act="payFrom" data-m="cash">${ic('coins')}${t('from_galla')}</button><button class="on" type="button" data-act="payFrom" data-m="bank">${ic('smartphone')}${t('from_bank')}</button></div><label class="field" style="margin:12px 0"><span>${t('note')}</span><input id="spNote"></label>`,
    onOk: v => {
      if (!(v > 0)) return toast(t('enter_amount'), 'err');
      DB.put('supay', { id: uid(), date: Date.now(), sup: name, amt: r2(v), mode: ($('[data-act="payFrom"].on') || {}).dataset?.m || 'bank', note: $('#spNote').value.trim() });
      closeModal(); toast(t('saved'), 'ok'); render();
    } });
}

/* ---------- rate list & order list ---------- */
function rateList() {
  const list = DB.all('products').filter(p => p.active !== false).sort((a, b) => (a.sort ?? 999) - (b.sort ?? 999));
  openModal(dlg({
    title: t('rate_list') + ' · ' + fmtDate(Date.now()), icon: 'list',
    body: `<div class="table-wrap"><table><thead><tr><th>${t('product')}</th><th class="n">${t('rate')}</th></tr></thead><tbody>
      ${list.map(p => `<tr><td><div class="cell-item">${pic(p)}<b>${esc(pname(p))}</b></div></td><td class="n"><b>${money(p.price)}</b> / ${unitLbl(p.unit)}</td></tr>`).join('')}</tbody></table></div>`,
    foot: `<button class="btn lg" data-act="rateEdit" style="margin-right:auto">${ic('pencil')}${t('change_rates')}</button>${btnCancel()}<button class="btn lg" data-act="rateShare">${ic('message-circle')}WhatsApp</button><button class="btn primary lg" data-act="ratePrint">${ic('printer')}${t('print')}</button>`
  }), 'mid');
}
/* change today's rates of many items at once */
function rateEdit() {
  const list = DB.all('products').filter(p => p.active !== false).sort((a, b) => (a.sort ?? 999) - (b.sort ?? 999));
  openModal(dlg({
    title: t('change_rates'), icon: 'pencil',
    body: `<p class="muted" style="margin-top:0">${t('change_rates_help')}</p><div class="table-wrap"><table><thead><tr><th>${t('product')}</th><th class="n">${t('sell_price')} (₹)</th><th class="n">${t('wholesale_price')} (₹)</th></tr></thead><tbody>
      ${list.map(p => `<tr><td><div class="cell-item">${pic(p)}<div><b>${esc(pname(p))}</b><small>/ ${unitLbl(p.unit)}</small></div></div></td>
        <td class="n" style="width:150px"><input inputmode="decimal" autocomplete="off" data-rp="${p.id}" value="${num(p.price)}" style="text-align:right"></td>
        <td class="n" style="width:150px"><input inputmode="decimal" autocomplete="off" data-rw="${p.id}" value="${num(p.wprice) || ''}" style="text-align:right"></td></tr>`).join('')}</tbody></table></div>`,
    foot: `${btnCancel()}<button class="btn primary lg" data-act="rateSave">${ic('check')}${t('save')}</button>`
  }), 'mid');
}
function rateSave() {
  let n = 0;
  for (const p of DB.all('products')) {
    const ip = $(`[data-rp="${p.id}"]`), iw = $(`[data-rw="${p.id}"]`); if (!ip) continue;
    const np = num(ip.value), nw = num(iw.value);
    if (np > 0 && (np !== num(p.price) || nw !== num(p.wprice))) { p.price = np; p.wprice = nw; DB.put('products', p); n++; }
  }
  closeModal(); toast(t('rates_saved', { n }), 'ok'); render();
}
const rateRows = () => DB.all('products').filter(p => p.active !== false).sort((a, b) => (a.sort ?? 999) - (b.sort ?? 999)).map(p => [pname(p), money(p.price) + ' / ' + unitLbl(p.unit)]);
function orderRows() {
  const sm = stockMap();
  return DB.all('products').filter(p => p.active !== false && !isOnSale(p) && p.packMode !== 'pre' && isLow(p, sm[p.id] || 0))
    .map(p => ({ p, st: sm[p.id] || 0, q: Math.max(num(p.low) * 2 - (sm[p.id] || 0), num(p.low) || 1) }));
}
function orderList() {
  const rows = orderRows();
  openModal(dlg({
    title: t('order_list'), icon: 'clipboard-list',
    body: rows.length ? `<p class="muted">${t('order_help')}</p><div class="table-wrap"><table><thead><tr><th>${t('product')}</th><th class="n">${t('in_stock')}</th><th class="n">${t('order_qty')}</th></tr></thead><tbody>
      ${rows.map((r, i) => `<tr><td><div class="cell-item">${pic(r.p)}<b>${esc(pname(r.p))}</b></div></td><td class="n"><span class="badge ${r.st <= 0 ? 'bad' : 'warn'}">${fmtQty(r.st, r.p.unit)}</span></td>
        <td class="n" style="width:160px"><input inputmode="decimal" autocomplete="off" data-oq="${i}" value="${r3(r.q)}" style="text-align:right"></td></tr>`).join('')}</tbody></table></div>
      <label class="field" style="margin-top:12px"><span>${t('supplier')} ${t('phone')} <small>${t('optional')}</small></span><input id="olPhone" inputmode="tel"></label>`
      : emptyBox('circle-check', t('all_ok')),
    foot: rows.length ? `${btnCancel()}<button class="btn lg" data-act="orderPrint">${ic('printer')}${t('print')}</button><button class="btn primary lg" data-act="orderShare">${ic('message-circle')}WhatsApp</button>` : btnCancel()
  }), 'mid');
}
function orderPicked() {
  return orderRows().map((r, i) => ({ ...r, q: num(($(`[data-oq="${i}"]`) || {}).value) })).filter(r => r.q > 0);
}

Object.assign(ACT, {
  stockTab: el => { S.stockTab = el.dataset.t; RENDER.stock(); },
  stockLow: () => { S.stockLow = !S.stockLow; stockItems(); },
  itemDetail: (el, e) => { if (e && e.target.closest('button[data-act]') && e.target.closest('button[data-act]') !== el) return; itemDetail(el.dataset.id); },
  stockIn: el => stockMove(el.dataset.id, 'in'),
  stockOut: el => stockMove(el.dataset.id, 'waste'),
  makePackets: el => makePackets(el.dataset.id),
  labels: el => labelsDialog(el.dataset.id),
  labelsPrint: el => { const p = DB.get('products', el.dataset.id); CFG.label.size = $('#lbSize').value; saveCfg(); ensureCodes(p); if (printLabelList(labelData(p))) closeModal(); },
  wReason: el => $$('[data-act="wReason"]').forEach(b => b.classList.toggle('on', b === el)),
  payFrom: el => $$('[data-act="payFrom"]').forEach(b => b.classList.toggle('on', b === el)),
  delStock: el => needPin(() => confirmBox(t('delete_confirm'), () => { DB.del('stock', el.dataset.id); render(); }, true, t('delete'))),
  editProd: el => (el.dataset.id ? needPin(() => editProd(el.dataset.id)) : editProd('')),
  pickIcon: el => { PICON = el.dataset.i; PIMG = ''; $('#pfImgPrev').innerHTML = ''; $$('#iconpick button').forEach(b => b.classList.toggle('on', b === el)); },
  clearImg: () => { PIMG = ''; $('#pfImgPrev').innerHTML = ''; $('#pfImg').value = ''; },
  packMode: el => { $$('#pfMode button').forEach(b => b.classList.toggle('on', b === el)); drawCombo(); },
  comboAdd: () => { readCombo(); const first = DB.all('products').find(x => !isCombo(x) && x.id !== PEDIT); if (first) { PCOMBO.push({ pid: first.id, q: 0 }); drawCombo(); } },
  comboDel: el => { readCombo(); PCOMBO.splice(+el.dataset.i, 1); drawCombo(); },
  saveProd: el => saveProd(el.dataset.id),
  delProd: el => confirmBox(t('delete_confirm'), () => { DB.del('products', el.dataset.id); toast(t('deleted')); render(); }, true, t('delete')),
  supPay: el => supPay(el.dataset.n),
  supLedger: (el, e) => { if (e && e.target.closest('button[data-act]') && e.target.closest('button[data-act]') !== el) return; supLedger(el.dataset.n); },
  delSupPay: el => needPin(() => confirmBox(t('delete_confirm'), () => {
    const x = DB.get('supay', el.dataset.id); DB.del('supay', el.dataset.id); render(); if (x) supLedger(x.sup);
  }, true, t('delete'))),
  rateList: () => rateList(),
  rateEdit: () => needPin(() => rateEdit()),
  rateSave: () => rateSave(),
  ratePrint: () => printList(t('rate_list'), [t('product'), t('rate')], rateRows()),
  rateShare: () => {
    const text = `*${CFG.shop}* — ${t('rate_list')} ${fmtDate(Date.now())}\n\n` + rateRows().map(r => `${r[0]}: ${r[1]}`).join('\n') + (CFG.phone ? `\n\n${t('phone')}: ${CFG.phone}` : '');
    if (NATIVE.mobile) mobileShareText(text); else window.open('https://wa.me/?text=' + encodeURIComponent(text), '_blank');
  },
  orderList: () => orderList(),
  orderPrint: () => printList(t('order_list'), [t('product'), t('order_qty')], orderPicked().map(r => [pname(r.p), fmtQty(r.q, r.p.unit)])),
  orderShare: () => {
    const text = `*${CFG.shop}* — ${t('order_list')} ${fmtDate(Date.now())}\n\n` + orderPicked().map(r => `${r.p.name.en}${r.p.name.hi ? ' (' + r.p.name.hi + ')' : ''}: ${fmtQty(r.q, r.p.unit)}`).join('\n');
    waOpen(($('#olPhone') || {}).value || '', text);
  }
});
