/* Sukhameva POS — core: helpers, storage, settings, sample items, all calculations.
 * Plain JavaScript, no build step. Everything is global on purpose (simple to read and debug). */
'use strict';

/* ---------- helpers ---------- */
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 9);
const r2 = n => Math.round((+n || 0) * 100) / 100;
const r3 = n => Math.round((+n || 0) * 1000) / 1000;
/* Gujarati (૦-૯) and Devanagari (०-९) digits → 0-9, so numbers work with an Indian keyboard layout too */
const asciiDigits = s => String(s ?? '').replace(/[\u0966-\u096F\u0AE6-\u0AEF]/g, c => String((c.charCodeAt(0) - 0x0966) % 0x180));
const num = v => { const n = parseFloat(asciiDigits(v).replace(/,/g, '')); return isFinite(n) ? n : 0; };
const digitsOnly = s => asciiDigits(s).replace(/\D/g, '');
/* search text: same digits whatever keyboard typed them, no case */
const normQ = s => asciiDigits(s).toLowerCase().trim();
const matchQ = (q, ...fields) => !q || fields.some(x => x != null && x !== '' && normQ(x).includes(q));
const validEmail = s => /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(String(s || '').trim());
const money = n => (r2(n) < 0 ? '-₹' : '₹') + Math.abs(r2(n)).toLocaleString('en-IN', { maximumFractionDigits: 2 });
const money0 = n => { const v = Math.round(+n || 0); return (v < 0 ? '-₹' : '₹') + Math.abs(v).toLocaleString('en-IN'); };
const pad = n => String(n).padStart(2, '0');
const ymd = ts => { const d = new Date(ts); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
const fromYmd = s => { const [y, m, d] = String(s).split('-').map(Number); return new Date(y, (m || 1) - 1, d || 1).getTime(); };
const fmtDate = ts => { const d = new Date(ts); return pad(d.getDate()) + '-' + pad(d.getMonth() + 1) + '-' + d.getFullYear(); };
const fmtTime = ts => { const d = new Date(ts); let h = d.getHours(); const ap = h < 12 ? 'AM' : 'PM'; h = h % 12 || 12; return h + ':' + pad(d.getMinutes()) + ' ' + ap; };
const dayStart = ts => { const d = new Date(ts); d.setHours(0, 0, 0, 0); return d.getTime(); };
const addDays = (ts, n) => { const d = new Date(ts); d.setDate(d.getDate() + n); return d.getTime(); };
let LANG = 'en';
const t = (k, vars) => {
  let s = (I18N[LANG] && I18N[LANG][k]) || I18N.en[k] || k;
  if (vars) for (const v in vars) s = s.split('{' + v + '}').join(vars[v]);
  return s;
};
function fmtQty(q, u) {
  q = +q || 0;
  const neg = q < 0 ? '-' : ''; q = Math.abs(q);
  if (u === 'kg') return neg + (q < 1 ? Math.round(q * 1000) + ' ' + t('u_g') : (+q.toFixed(3)) + ' ' + t('u_kg'));
  return neg + (+q.toFixed(3)) + ' ' + t('u_pcs');
}
const unitLbl = u => t(u === 'kg' ? 'u_kg' : 'u_pcs');

/* Where are we running? browser, desktop app (Electron) or mobile app (Capacitor) */
const NATIVE = {
  desktop: !!window.posDesktop,
  mobile: !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform())
};

/* ---------- storage: IndexedDB, everything also kept in memory ---------- */
const COLS = ['products', 'customers', 'sales', 'payments', 'stock', 'expenses', 'supay', 'closings'];
const DB = {
  idb: null, mem: {}, kv: {}, ver: 0, // ver goes up on every change → cached sums are recomputed

  open() {
    return new Promise((res, rej) => {
      if (!window.indexedDB) return rej(new Error('IndexedDB not available'));
      const r = indexedDB.open('sukhamevaPOS', 2);
      r.onupgradeneeded = () => {
        const d = r.result;
        for (const c of COLS) if (!d.objectStoreNames.contains(c)) d.createObjectStore(c, { keyPath: 'id' });
        if (!d.objectStoreNames.contains('kv')) d.createObjectStore('kv', { keyPath: 'k' });
      };
      r.onsuccess = () => { DB.idb = r.result; res(); };
      r.onerror = () => rej(r.error);
    });
  },
  getAll(store) {
    return new Promise((res, rej) => {
      const q = DB.idb.transaction(store).objectStore(store).getAll();
      q.onsuccess = () => res(q.result || []); q.onerror = () => rej(q.error);
    });
  },
  async load() {
    for (const c of COLS) { DB.mem[c] = new Map(); for (const r of await DB.getAll(c)) DB.mem[c].set(r.id, r); }
    DB.ver++;
    for (const r of await DB.getAll('kv')) DB.kv[r.k] = r.v;
  },
  write(store, val) {
    if (typeof TAB !== 'undefined' && TAB.lost) return; // this window gave way to another one: it must not write
    try {
      const tx = DB.idb.transaction(store, 'readwrite');
      tx.objectStore(store).put(val);
      tx.onerror = () => toast(t('save_fail'), 'err');
    } catch (e) { console.error(e); toast(t('save_fail'), 'err'); }
  },
  /* save a record; fromServer = came from sync, do not mark for upload */
  put(col, rec, fromServer) {
    DB.ver++;
    if (!fromServer) { rec.updatedAt = Date.now(); rec._d = 1; }
    DB.mem[col].set(rec.id, rec);
    DB.write(col, rec);
    if (!fromServer && typeof scheduleSync === 'function') { scheduleSync(); updateSyncStatus(); }
    return rec;
  },
  del(col, id) { const r = DB.mem[col].get(id); if (r) { r.deleted = 1; DB.put(col, r); } },
  get: (col, id) => DB.mem[col].get(id),
  all: col => [...DB.mem[col].values()].filter(r => !r.deleted),
  raw: col => [...DB.mem[col].values()],
  getKV: (k, d) => (k in DB.kv ? DB.kv[k] : d),
  setKV(k, v) { DB.kv[k] = v; DB.write('kv', { k, v }); },
  clearAll() {
    DB.ver++;
    return new Promise(res => {
      const tx = DB.idb.transaction([...COLS, 'kv'], 'readwrite');
      for (const c of [...COLS, 'kv']) tx.objectStore(c).clear();
      tx.oncomplete = res; tx.onerror = res;
    });
  }
};

/* ---------- settings ---------- */
const DEFAULT_CFG = {
  shop: 'My Dry Fruit Shop', addr: '', phone: '', gstin: '', upi: '', footer: 'Thank you! Visit again',
  paper: '80', autoPrint: false, silentPrint: false, gstOn: false, billLang: 'en', pin: '', dev: '', printQr: false,
  scale: false, baud: 9600, lang: 'en', voice: true, sound: true,
  label: { size: '50x25', showShop: true }, printer: { bill: '', label: '' },
  scaleLabel: { on: false, prefix: '20', plu: 5, value: 'weight' },
  mail: { to: '', auto: false, time: '21:00', smtp: { host: '', port: 465, secure: 'ssl', user: '', pass: '', from: '' } },
  sync: { url: '', shop: '', key: '', auto: true }
};
let CFG = {};
const clone = o => JSON.parse(JSON.stringify(o));
function loadCfg() {
  const saved = DB.getKV('settings', {});
  CFG = Object.assign(clone(DEFAULT_CFG), saved);
  for (const k of ['label', 'printer', 'scaleLabel', 'mail', 'sync']) CFG[k] = Object.assign(clone(DEFAULT_CFG[k]), saved[k] || {});
  CFG.mail.smtp = Object.assign(clone(DEFAULT_CFG.mail.smtp), (saved.mail || {}).smtp || {});
}
function saveCfg() { DB.setKV('settings', CFG); }

/* ---------- items ---------- */
const CATS = ['dry', 'dates', 'seeds', 'berry', 'roast', 'gift', 'other'];
const catName = c => (CATS.includes(c) ? t('cat_' + c) : c);
const PICS = ['🥜', '🌰', '🍇', '🌴', '🍑', '🍒', '🔵', '🟢', '🟤', '⚪', '⚫', '🍿', '🍈', '🎃', '🌻', '🌾', '🥥', '🍯', '🌶️', '🧂', '🥗', '🍫', '🍬', '🎁', '🛍️', '🌸', '📦', '🍪'];
const SEED = [
  ['kaju', 'Cashew (Kaju)', 'કાજુ', 'काजू', 'dry', 'kg', 900, 760, '🥜', '0801'],
  ['badam', 'Almond (Badam)', 'બદામ', 'बादाम', 'dry', 'kg', 800, 680, '🌰', '0802'],
  ['pista', 'Pista', 'પિસ્તા', 'पिस्ता', 'dry', 'kg', 1400, 1180, '🟢', '0802'],
  ['akhrot', 'Walnut (Akhrot)', 'અખરોટ', 'अखरोट', 'dry', 'kg', 1200, 980, '🟤', '0802'],
  ['kishmish', 'Raisins (Kishmish)', 'કિસમિસ', 'किशमिश', 'dry', 'kg', 350, 280, '🍇', '0806'],
  ['kalidraksh', 'Black Raisins', 'કાળી દ્રાક્ષ', 'काली किशमिश', 'dry', 'kg', 500, 400, '🍇', '0806'],
  ['anjeer', 'Fig (Anjeer)', 'અંજીર', 'अंजीर', 'dry', 'kg', 1300, 1080, '🟤', '0804'],
  ['jardalu', 'Apricot (Jardalu)', 'જરદાળુ', 'खुबानी', 'dry', 'kg', 600, 480, '🍑', '0813'],
  ['makhana', 'Makhana', 'મખાના', 'मखाना', 'dry', 'kg', 1100, 900, '🍿', '0802'],
  ['chironji', 'Chironji', 'ચારોળી', 'चिरौंजी', 'dry', 'kg', 2400, 2000, '🟤', '0802'],
  ['mix', 'Mix Dry Fruit', 'મિક્સ ડ્રાય ફ્રૂટ', 'मिक्स ड्राई फ्रूट', 'dry', 'kg', 1000, 820, '🥗', '0813'],
  ['khajur', 'Dates (Khajur)', 'ખજૂર', 'खजूर', 'dates', 'kg', 300, 220, '🌴', '0804'],
  ['medjool', 'Medjool Dates', 'મેડજૂલ ખજૂર', 'मेडजूल खजूर', 'dates', 'kg', 1600, 1300, '🌴', '0804'],
  ['magaj', 'Melon Seeds (Magaj)', 'મગજ', 'मगज', 'seeds', 'kg', 900, 750, '🍈', '1207'],
  ['pumpkin', 'Pumpkin Seeds', 'કોળાના બીજ', 'कद्दू के बीज', 'seeds', 'kg', 800, 650, '🎃', '1207'],
  ['sunflower', 'Sunflower Seeds', 'સૂર્યમુખી બીજ', 'सूरजमुखी के बीज', 'seeds', 'kg', 500, 400, '🌻', '1206'],
  ['chia', 'Chia Seeds', 'ચિયા બીજ', 'चिया बीज', 'seeds', 'kg', 600, 450, '⚫', '1207'],
  ['alsi', 'Flax Seeds (Alsi)', 'અળસી', 'अलसी', 'seeds', 'kg', 300, 220, '🌾', '1204'],
  ['cranberry', 'Cranberry', 'ક્રેનબેરી', 'क्रैनबेरी', 'berry', 'kg', 900, 720, '🍒', '0813'],
  ['blueberry', 'Blueberry', 'બ્લુબેરી', 'ब्लूबेरी', 'berry', 'kg', 1800, 1500, '🔵', '0813'],
  ['masalakaju', 'Masala Kaju', 'મસાલા કાજુ', 'मसाला काजू', 'roast', 'kg', 1100, 880, '🌶️', '2008'],
  ['saltpista', 'Salted Pista', 'ખારા પિસ્તા', 'नमकीन पिस्ता', 'roast', 'kg', 1500, 1250, '🧂', '2008'],
  ['giftsmall', 'Gift Box Small', 'ગિફ્ટ બોક્સ નાનું', 'गिफ्ट बॉक्स छोटा', 'gift', 'pcs', 499, 380, '🎁', '0813'],
  ['giftbig', 'Gift Box Big', 'ગિફ્ટ બોક્સ મોટું', 'गिफ्ट बॉक्स बड़ा', 'gift', 'pcs', 999, 760, '🎁', '0813'],
  ['kesar', 'Saffron (Kesar) 1g', 'કેસર 1 ગ્રામ', 'केसर 1 ग्राम', 'other', 'pcs', 350, 280, '🌸', '0910']
];
function seedProducts() {
  DB.ver++;
  SEED.forEach(([id, en, gu, hi, cat, unit, price, cost, icon, hsn], i) => {
    // fixed ids + old timestamp: two PCs that both start fresh never make duplicates when syncing
    const rec = { id: 'p_' + id, name: { en, gu, hi }, cat, unit, price, cost, icon, img: '', gst: 5, hsn, barcode: '', plu: String(101 + i),
      mrp: 0, opening: unit === 'kg' ? 10 : 20, low: unit === 'kg' ? 2 : 5, shelf: 180, active: true, sort: i, updatedAt: 1, _d: 1 };
    DB.mem.products.set(rec.id, rec); DB.write('products', rec);
  });
  // packet made in advance from loose kaju (repacking) — has its own barcode and stock
  const pack = { id: 'p_kajupack250', name: { en: 'Kaju 250g Pack', gu: 'કાજુ 250 ગ્રામ પેકેટ', hi: 'काजू 250 ग्राम पैकेट' }, cat: 'gift', unit: 'pcs',
    price: 240, mrp: 260, cost: 5, icon: '🛍️', img: '', gst: 5, hsn: '0801', barcode: '2900000000018', plu: '', opening: 10, low: 3, shelf: 120,
    active: true, sort: SEED.length, combo: [{ pid: 'p_kaju', q: 0.25 }], packMode: 'pre', updatedAt: 1, _d: 1 };
  DB.mem.products.set(pack.id, pack); DB.write('products', pack);
  DB.setKV('seeded', 1);
}

/* ---------- names ---------- */
const pname = p => (p && p.name && (p.name[LANG] || p.name.en)) || '?';
const iname = (it, lang) => (it.nm && (it.nm[lang || LANG] || it.nm.en)) || '?';
const custName = id => { const c = id && DB.get('customers', id); return c ? c.name : ''; };

/* ---------- packs & gift boxes ----------
 * combo = items inside. packMode 'pre' = packed in advance (has its own stock, made with "Make packets"),
 * 'onsale' (default) = made when sold (inside items go down at sale time). */
const isCombo = p => !!(p && p.combo && p.combo.length);
const isOnSale = p => isCombo(p) && p.packMode !== 'pre';
function unitCost(p) {
  if (!isCombo(p)) return num(p.cost);
  return r2(num(p.cost) + p.combo.reduce((a, c) => a + num(c.q) * num((DB.get('products', c.pid) || {}).cost), 0));
}

/* ---------- stock = opening + moves − sold (never stored, so sync is always safe) ---------- */
/* remember a result until the data changes (stock and udhaar are summed from all records) */
const cached = (fn) => { let ver = -1, val; return () => { if (ver !== DB.ver) { val = fn(); ver = DB.ver; } return val; }; };
const stockMap = cached(function () {
  const m = {};
  for (const p of DB.raw('products')) m[p.id] = num(p.opening);
  for (const s of DB.all('stock')) m[s.pid] = (m[s.pid] || 0) + num(s.qty);
  for (const s of DB.all('sales')) for (const it of s.items) {
    if (it.cb && it.cb.length) for (const c of it.cb) m[c.pid] = (m[c.pid] || 0) - num(c.q) * num(it.q);
    else m[it.pid] = (m[it.pid] || 0) - num(it.q);
  }
  for (const k in m) m[k] = r3(m[k]);
  for (const p of DB.raw('products')) if (isOnSale(p)) {
    let can = Infinity;
    for (const c of p.combo) if (num(c.q) > 0) can = Math.min(can, Math.floor((m[c.pid] || 0) / num(c.q) + 1e-9));
    m[p.id] = can === Infinity ? 0 : Math.max(0, can);
  }
  return m;
});
const isLow = (p, st) => (isOnSale(p) ? st <= 0 : st <= num(p.low));

/* ---------- customers ---------- */
const balances = cached(function () {
  const b = {};
  for (const c of DB.raw('customers')) b[c.id] = num(c.opening);
  for (const s of DB.all('sales')) if (s.cust && s.due) b[s.cust] = (b[s.cust] || 0) + num(s.due);
  for (const p of DB.all('payments')) b[p.cust] = (b[p.cust] || 0) - num(p.amt);
  for (const k in b) b[k] = r2(b[k]);
  return b;
});
const isWholesale = () => { const c = S.cust && DB.get('customers', S.cust); return !!(c && c.type === 'wholesale'); };
const priceFor = p => (isWholesale() && num(p.wprice) > 0 ? num(p.wprice) : num(p.price));

/* ---------- bills ---------- */
/* money taken in a bill, by method (older bills only had one mode) */
function salePays(s) {
  if (s.pays) return { cash: num(s.pays.cash), upi: num(s.pays.upi), card: num(s.pays.card) };
  const p = num(s.paid);
  return { cash: s.mode === 'cash' || s.mode === 'credit' ? p : 0, upi: s.mode === 'upi' ? p : 0, card: s.mode === 'card' ? p : 0 };
}
const isReturn = s => s.kind === 'return';
function nextNo(ret) {
  const pre = (CFG.dev ? CFG.dev + '-' : '') + (ret ? 'R' : '');
  let max = 0;
  for (const s of DB.raw('sales')) {
    const no = String(s.no || ''); if (!no.startsWith(pre)) continue;
    const rest = no.slice(pre.length);
    if (/^\d+$/.test(rest)) max = Math.max(max, +rest);
  }
  return pre + (max + 1);
}
const nextBillNo = () => nextNo(false);
/* how much of each line of a bill can still come back. Returns are matched to the bill's lines in order,
 * so two lines of the same item at the same rate (e.g. two weighed bags) are both returnable. */
function returnLeft(s) {
  const back = {};
  for (const r of DB.all('sales')) if (r.ret === s.id) for (const it of r.items) { const k = it.pid + '|' + it.r; back[k] = (back[k] || 0) - num(it.q); }
  return s.items.map(it => {
    const k = it.pid + '|' + it.r, used = Math.max(0, Math.min(num(it.q), back[k] || 0));
    back[k] = (back[k] || 0) - used;
    return Math.max(0, r3(num(it.q) - used));
  });
}
/* money of a bill not yet given back by returns (never refund more than the bill) */
const refundLeft = s => Math.max(0, r2(num(s.total) + DB.all('sales').filter(r => r.ret === s.id).reduce((a, r) => a + num(r.total), 0)));

/* ---------- suppliers, expiry ---------- */
function supplierTotals() {
  const m = {};
  const g = n => m[n] || (m[n] = { name: n, buy: 0, paid: 0, last: 0 });
  for (const s of DB.all('stock')) if (s.type === 'in' && s.supplier) { const x = g(s.supplier); x.buy += num(s.amount); x.paid += num(s.paid); x.last = Math.max(x.last, s.date); }
  // goods sent back to the supplier lower what is owed (credit note)
  for (const s of DB.all('stock')) if (s.type === 'sret' && s.supplier) { const x = g(s.supplier); x.buy -= num(s.amount); x.last = Math.max(x.last, s.date); }
  for (const p of DB.all('supay')) g(p.sup).paid += num(p.amt);
  return Object.values(m).map(x => ({ ...x, due: r2(x.buy - x.paid) })).sort((a, b) => b.due - a.due);
}
function expiryAlerts() {
  const sm = stockMap(), soon = addDays(Date.now(), 30), seen = {};
  const list = DB.all('stock').filter(s => (s.type === 'in' || s.type === 'pack') && s.qty > 0 && s.exp).map(s => ({ pid: s.pid, exp: s.exp }));
  // goods that came back in good condition with their expiry date
  for (const s of DB.all('sales')) if (isReturn(s)) for (const it of s.items) if (it.exp && it.cond !== 'waste') list.push({ pid: it.pid, exp: it.exp });
  return list.filter(s => fromYmd(s.exp) <= soon && (sm[s.pid] || 0) > 0)
    .sort((a, b) => fromYmd(a.exp) - fromYmd(b.exp))
    .filter(s => (seen[s.pid + s.exp] ? false : (seen[s.pid + s.exp] = 1)));
}

/* ---------- barcodes ---------- */
/* our own codes: 29 + 10 digits + check (unique per item) */
function newItemCode() {
  const used = new Set(DB.raw('products').map(p => p.barcode));
  let base = String(Date.now()).slice(-10), code;
  do { code = BARCODE.makeEan('29' + base); base = String((+base + 1) % 1e10).padStart(10, '0'); } while (used.has(code));
  return code;
}
function newPlu() {
  const used = new Set(DB.raw('products').map(p => +p.plu || 0));
  let n = 101; while (used.has(n)) n++;
  return String(n);
}
/* PLU = short item number used by weight labels and weighing scales: digits only, 1 to 99999 */
const pluOk = plu => /^\d{1,6}$/.test(String(plu)) && +plu >= 1 && +plu <= 99999;
/* weight label made by this POS: 28 + PLU(5) + grams(5) + check. null when it cannot be made (bad PLU, 0 g or over 99.999 kg) */
const weightLabelCode = (p, grams) => {
  const g = Math.round(+grams || 0);
  if (!p || !pluOk(p.plu) || g < 1 || g > 99999) return null;
  return BARCODE.makeEan('28' + String(+p.plu).padStart(5, '0') + String(g).padStart(5, '0'));
};
/* read a weighing-scale or POS weight label → {p, q (kg), a (₹ or null)} */
function parseWeightLabel(code) {
  if (!/^\d{13}$/.test(code)) return null;
  const byPlu = plu => DB.all('products').find(p => p.plu && +p.plu === +plu);
  if (code.startsWith('28')) {
    const p = byPlu(code.slice(2, 7)); if (!p) return null;
    return { p, q: +code.slice(7, 12) / 1000, a: null };
  }
  const sl = CFG.scaleLabel;
  if (sl && sl.on && code.startsWith(sl.prefix)) {
    const L = +sl.plu || 5, s = sl.prefix.length;
    const p = byPlu(code.slice(s, s + L)); if (!p) return null;
    const v = +code.slice(s + L, 12);
    if (sl.value === 'price') { const a = v / 100; return { p, q: num(p.price) ? r3(a / num(p.price)) : 0, a }; }
    return { p, q: v / 1000, a: null };
  }
  return null;
}

/* ---------- report numbers ---------- */
function calcReport(from, to) {
  const sales = DB.all('sales').filter(s => s.date >= from && s.date < to);
  const R = { bills: 0, returns: 0, retAmt: 0, total: 0, cash: 0, upi: 0, card: 0, credit: 0, recv: 0, recvCash: 0, exp: 0, expCash: 0, cost: 0, tax: 0, disc: 0,
    waste: 0, items: {}, days: {}, custs: {}, sales, hours: new Array(24).fill(0) };
  for (const s of sales) {
    if (isReturn(s)) { R.returns++; R.retAmt += -num(s.total); } else R.bills++;
    R.total += num(s.total); R.tax += num(s.tax); R.disc += num(s.disc); R.credit += num(s.due);
    const p = salePays(s); R.cash += p.cash; R.upi += p.upi; R.card += p.card;
    const d = ymd(s.date); R.days[d] = (R.days[d] || 0) + num(s.total);
    if (!isReturn(s)) R.hours[new Date(s.date).getHours()] += num(s.total);
    if (s.cust) { const x = R.custs[s.cust] || (R.custs[s.cust] = { name: s.custName || custName(s.cust), n: 0, a: 0 }); if (!isReturn(s)) x.n++; x.a += num(s.total); }
    const ratio = s.sub ? s.total / s.sub : 1;
    for (const it of s.items) {
      const c = num(it.c) * num(it.q); R.cost += c;
      const x = R.items[it.pid] || (R.items[it.pid] = { nm: it.nm, u: it.u, q: 0, a: 0, p: 0 });
      x.q += num(it.q); x.a += num(it.a) * ratio; x.p += num(it.a) * ratio - num(it.tx) - c;
    }
  }
  for (const p of DB.all('payments')) if (p.date >= from && p.date < to) { R.recv += num(p.amt); if (p.mode !== 'upi') R.recvCash += num(p.amt); }
  // expenses: all lower the profit, only those paid from the galla (cash) lower the drawer
  for (const e of DB.all('expenses')) if (e.date >= from && e.date < to) { R.exp += num(e.amt); if (e.mode !== 'bank') R.expCash += num(e.amt); }
  // money paid to suppliers in cash (from the galla) — at stock-in or later
  R.supCash = 0; R.supPaid = 0;
  for (const m of DB.all('stock')) if (m.type === 'in' && m.date >= from && m.date < to && num(m.paid)) { R.supPaid += num(m.paid); if (m.payMode === 'cash') R.supCash += num(m.paid); }
  for (const p of DB.all('supay')) if (p.date >= from && p.date < to) { R.supPaid += num(p.amt); if (p.mode === 'cash') R.supCash += num(p.amt); }
  for (const m of DB.all('stock')) if (m.date >= from && m.date < to && (m.type === 'waste' || m.type === 'out'))
    R.waste += Math.abs(num(m.qty)) * unitCost(DB.get('products', m.pid) || {});
  for (const k of ['total', 'cash', 'upi', 'card', 'credit', 'recv', 'recvCash', 'exp', 'expCash', 'tax', 'disc', 'waste', 'retAmt', 'supCash', 'supPaid']) R[k] = r2(R[k]);
  R.gross = R.total - R.tax - R.cost; R.net = R.gross - R.exp - R.waste;
  R.drawerIn = r2(R.cash + R.recvCash - R.expCash - R.supCash);
  return R;
}
/* opening cash in drawer for a day = what was kept at the last day-close before it */
function openingCash(dayTs) {
  const prev = DB.all('closings').filter(c => (c.dev || '') === (CFG.dev || '') && fromYmd(c.day) < dayTs).sort((a, b) => fromYmd(b.day) - fromYmd(a.day))[0];
  return prev ? num(prev.keep) : 0;
}
