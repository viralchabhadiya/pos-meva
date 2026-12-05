/* Sukhameva POS — EXCEL: download items / customers as a CSV file (opens in Excel), change or add rows there,
 * and bring the file back. Matching: items by barcode or English name, customers by phone or name.
 * Empty cells keep what the POS has. Udhaar is taken only for new customers (old udhaar stays in the khata). */
'use strict';

/* read a CSV file (Excel "CSV UTF-8", also ; or tab separated) → rows of text cells */
function parseCsv(text) {
  text = String(text || '').replace(/^﻿/, '');
  const first = text.split(/\r?\n/, 1)[0] || '';
  const count = ch => first.split(ch).length - 1;
  const sep = count(';') > count(',') ? ';' : count('\t') > count(',') ? '\t' : ',';
  const rows = []; let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) {
      if (ch !== '"') cell += ch;
      else if (text[i + 1] === '"') { cell += '"'; i++; } else q = false;
    } else if (ch === '"' && cell === '') q = true;
    else if (ch === sep) { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += ch;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows.filter(r => r.some(c => c.trim() !== ''));
}
/* a cell back from Excel: our '="…"' text cells and '-safe prefix removed; Excel's 9.88E+11 (a lost long number) → '' */
const xlsCell = s => {
  const v = String(s ?? '').trim().replace(/^="(.*)"$/, '$1').replace(/^'(?=[=+\-@])/, '');
  return /^\d+(\.\d+)?e\+\d+$/i.test(v) ? '' : v;
};
const catEn = c => (CATS.includes(c) ? I18N.en['cat_' + c] : c || '');
const catFrom = s => CATS.find(c => [c, I18N.en['cat_' + c], I18N.gu['cat_' + c], I18N.hi['cat_' + c]].some(x => normQ(x) === normQ(s))) || s;

const XLS = {
  items: {
    title: 'products', icon: 'package', need: 'en',
    cols: [['en', 'Name (English)'], ['gu', 'Name (Gujarati)'], ['hi', 'Name (Hindi)'], ['cat', 'Category'], ['unit', 'Unit (kg / pcs)'],
      ['price', 'Sell price'], ['wprice', 'Wholesale price'], ['mrp', 'MRP'], ['cost', 'Buy price'], ['gst', 'GST %'], ['hsn', 'HSN'],
      ['barcode', 'Barcode'], ['plu', 'PLU'], ['stock', 'Stock now'], ['low', 'Low stock alert'], ['shelf', 'Shelf life (days)']],
    rows() {
      const sm = stockMap();
      return DB.all('products').sort((a, b) => (a.sort ?? 999) - (b.sort ?? 999) || pname(a).localeCompare(pname(b))).map(p => [
        p.name.en, p.name.gu || '', p.name.hi || '', catEn(p.cat), p.unit, num(p.price), num(p.wprice) || '', num(p.mrp) || '', num(p.cost), num(p.gst),
        { text: p.hsn || '' }, { text: p.barcode || '' }, p.plu || '', isOnSale(p) ? '' : r3(sm[p.id] || 0), num(p.low), num(p.shelf) || '']);
    },
    apply(v) {
      if (!v.en) return 'skip';
      const all = DB.all('products'), code = asciiDigits(v.barcode || '').replace(/\s+/g, '');
      let p = (code && all.find(x => x.barcode === code)) || all.find(x => normQ(x.name.en) === normQ(v.en));
      const isNew = !p;
      if (isNew && !(num(v.price) > 0)) return 'skip';
      if (isNew) p = { id: uid(), opening: 0, sort: 999, icon: '🥜', img: '', active: true, gst: 5, shelf: 180, low: 0, unit: 'kg', cat: 'dry', cost: 0, name: { en: v.en, gu: '', hi: '' } };
      const st0 = isNew ? 0 : stockMap()[p.id] || 0, has = k => v[k] != null && v[k] !== '';
      p.name = { en: v.en, gu: has('gu') ? v.gu : p.name.gu || '', hi: has('hi') ? v.hi : p.name.hi || '' };
      if (has('cat')) p.cat = catFrom(v.cat);
      if (has('unit') && !isCombo(p)) p.unit = /^(p|n|ન|न)|pc|piece|નંગ|नग/i.test(v.unit) ? 'pcs' : 'kg';
      for (const k of ['price', 'wprice', 'mrp', 'cost', 'low', 'shelf']) if (has(k) && num(v[k]) >= 0) p[k] = num(v[k]);
      if (!(num(p.price) > 0)) return 'skip';
      if (has('gst') && [0, 5, 12, 18].includes(num(v.gst))) p.gst = num(v.gst);
      if (has('hsn')) p.hsn = v.hsn;
      if (code && !all.some(x => x.id !== p.id && x.barcode === code)) p.barcode = code;
      const plu = asciiDigits(v.plu || '');
      if (plu && pluOk(plu) && !all.some(x => x.id !== p.id && x.plu && +x.plu === +plu)) p.plu = plu;
      DB.put('products', p);
      if (has('stock') && !isOnSale(p) && (isNew || num(v.stock) !== st0)) {
        const diff = r3(num(v.stock) - (stockMap()[p.id] || 0));
        if (diff) DB.put('stock', { id: uid(), date: Date.now(), pid: p.id, type: 'adjust', qty: diff, note: 'Excel' });
      }
      return isNew ? 'new' : 'upd';
    }
  },
  cust: {
    title: 'customers', icon: 'users', need: 'name',
    cols: [['name', 'Name'], ['phone', 'Phone'], ['addr', 'Address'], ['type', 'Type (retail / wholesale)'], ['udhaar', 'Udhaar now'], ['limit', 'Credit limit'], ['gstin', 'GSTIN']],
    rows() {
      const b = balances();
      return DB.all('customers').sort((a, c) => a.name.localeCompare(c.name)).map(c => [c.name, { text: c.phone || '' }, c.addr || '', c.type === 'wholesale' ? 'wholesale' : 'retail',
        r2(b[c.id] || 0), num(c.limit) || '', c.gstin || '']);
    },
    apply(v) {
      if (!v.name) return 'skip';
      const all = DB.all('customers'), ph = digitsOnly(v.phone || '');
      let c = (ph.length >= 10 && all.find(x => digitsOnly(x.phone).slice(-10) === ph.slice(-10))) || all.find(x => normQ(x.name) === normQ(v.name));
      const isNew = !c, has = k => v[k] != null && v[k] !== '';
      if (isNew) c = { id: uid(), created: Date.now(), opening: num(v.udhaar), addr: '', type: 'retail', phone: '' };
      c.name = v.name;
      if (has('phone')) c.phone = v.phone;
      if (has('addr')) c.addr = v.addr;
      if (has('type')) c.type = ['wholesale', I18N.gu.wholesale, I18N.hi.wholesale, 'જથ્થાબંધ', 'थोक'].some(w => normQ(v.type).includes(normQ(w))) ? 'wholesale' : 'retail';
      if (has('limit')) c.limit = Math.max(0, num(v.limit));
      if (has('gstin')) c.gstin = v.gstin.toUpperCase();
      DB.put('customers', c);
      return isNew ? 'new' : 'upd';
    }
  }
};

function xlsDialog(k) {
  const X = XLS[k];
  openModal(dlg({
    title: 'Excel — ' + t(X.title), icon: 'file-spreadsheet',
    body: `<p class="muted" style="margin-top:0">${t('xls_help')}</p>
      <div class="atiles">
        <button class="atile" data-act="xlsExport" data-k="${k}">${ic('download')}${t('xls_download')}<small>${t('xls_download_help')}</small></button>
        <label class="atile" style="cursor:pointer">${ic('upload')}${t('xls_import')}<small>${t(k === 'cust' ? 'xls_import_cust' : 'xls_import_help')}</small>
          <input type="file" id="xlsFile" accept=".csv,text/csv,text/plain" style="display:none"></label>
      </div>`,
    foot: btnCancel()
  }), 'mid');
  $('#xlsFile').addEventListener('change', e => {
    const f = e.target.files[0]; if (!f) return;
    const rd = new FileReader();
    rd.onload = () => xlsImport(k, String(rd.result || ''));
    rd.readAsText(f);
  });
}
function xlsExport(k) {
  const X = XLS[k];
  download(`${k === 'cust' ? 'customers' : 'items'}_${ymd(Date.now())}.csv`, toCsv([X.cols.map(c => c[1]), ...X.rows()]), 'text/csv');
}
/* returns {new, upd, skip} (also used by the tests) */
function xlsImport(k, text) {
  const X = XLS[k], rows = parseCsv(text), key = s => normQ(s).replace(/[^a-z0-9%]/g, '');
  const head = (rows[0] || []).map(key), idx = {};
  X.cols.forEach(([c, label]) => { const i = head.findIndex(h => h === key(label) || h === c.toLowerCase()); if (i >= 0) idx[c] = i; });
  if (rows.length < 2 || idx[X.need] == null) { beepErr(); toast(t('xls_bad'), 'err'); return null; }
  const n = { new: 0, upd: 0, skip: 0 };
  for (const r of rows.slice(1)) {
    const v = {}; for (const c in idx) v[c] = xlsCell(r[idx[c]]);
    n[X.apply(v)]++;
  }
  if (modalOpen()) closeModal();
  toast(t('xls_done', n), n.new + n.upd ? 'ok' : 'err'); render();
  return n;
}

Object.assign(ACT, {
  xlsDialog: el => needPin(() => xlsDialog(el.dataset.k)),
  xlsExport: el => xlsExport(el.dataset.k)
});
