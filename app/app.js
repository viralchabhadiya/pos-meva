/* Sukhameva POS — offline-first point of sale for dry fruit shops.
 * Plain JavaScript, no build step. Data lives in the browser's IndexedDB on this PC.
 * Optional sync with server/server.js.  */
'use strict';

/* =====================================================================
 * 1. Small helpers
 * ===================================================================== */
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 9);
const r2 = n => Math.round((+n || 0) * 100) / 100;
const num = v => { const n = parseFloat(String(v ?? '').replace(/,/g, '')); return isFinite(n) ? n : 0; };
const money = n => (r2(n) < 0 ? '-₹' : '₹') + Math.abs(r2(n)).toLocaleString('en-IN', { maximumFractionDigits: 2 });
const pad = n => String(n).padStart(2, '0');
const ymd = ts => { const d = new Date(ts); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
const fromYmd = s => { const [y, m, d] = String(s).split('-').map(Number); return new Date(y, (m || 1) - 1, d || 1).getTime(); };
const fmtDate = ts => { const d = new Date(ts); return pad(d.getDate()) + '-' + pad(d.getMonth() + 1) + '-' + d.getFullYear(); };
const fmtTime = ts => { const d = new Date(ts); let h = d.getHours(); const ap = h < 12 ? 'AM' : 'PM'; h = h % 12 || 12; return h + ':' + pad(d.getMinutes()) + ' ' + ap; };
const dayStart = ts => { const d = new Date(ts); d.setHours(0, 0, 0, 0); return d.getTime(); };
const addDays = (ts, n) => { const d = new Date(ts); d.setDate(d.getDate() + n); return d.getTime(); };
const t = (k, vars) => {
  let s = (I18N[LANG] && I18N[LANG][k]) || I18N.en[k] || k;
  if (vars) for (const v in vars) s = s.split('{' + v + '}').join(vars[v]);
  return s;
};
let LANG = 'en';

/* Where are we running? Plain browser, desktop app (Electron) or mobile app (Capacitor) */
const NATIVE = {
  desktop: !!window.posDesktop,
  mobile: !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform())
};
/* mobile app: save a file and open the share sheet (WhatsApp, Drive, printer app…) */
async function mobileShareFile(name, text) {
  const P = window.Capacitor.Plugins || {};
  if (!P.Filesystem || !P.Share) throw new Error('share not available');
  const r = await P.Filesystem.writeFile({ path: name, data: text, directory: 'CACHE', encoding: 'utf8' });
  await P.Share.share({ title: name, files: [r.uri] });
}
async function mobileShareText(text) {
  const P = window.Capacitor.Plugins || {};
  if (P.Share) return P.Share.share({ text });
}

function fmtQty(q, u) {
  q = +q || 0;
  if (u === 'kg') return q < 1 ? Math.round(q * 1000) + ' ' + t('u_g') : (+q.toFixed(3)) + ' ' + t('u_kg');
  return (+q.toFixed(3)) + ' ' + t('u_pcs');
}
const unitLbl = u => t(u === 'kg' ? 'u_kg' : 'u_pcs');

/* =====================================================================
 * 2. Storage (IndexedDB) — everything loaded into memory at start
 * ===================================================================== */
const COLS = ['products', 'customers', 'sales', 'payments', 'stock', 'expenses', 'supay'];
const DB = {
  idb: null, mem: {}, kv: {},
  open() {
    return new Promise((res, rej) => {
      if (!window.indexedDB) return rej(new Error('IndexedDB not available'));
      const r = indexedDB.open('sukhamevaPOS', 1);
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
    for (const r of await DB.getAll('kv')) DB.kv[r.k] = r.v;
  },
  write(store, val) {
    try {
      const tx = DB.idb.transaction(store, 'readwrite');
      tx.objectStore(store).put(val);
      tx.onerror = () => toast('⚠️ ' + t('save_fail'), 'err');
    } catch (e) { console.error(e); toast('⚠️ ' + t('save_fail'), 'err'); }
  },
  /* save a record. local=true means "came from server, don't mark for upload" */
  put(col, rec, fromServer) {
    if (!fromServer) { rec.updatedAt = Date.now(); rec._d = 1; }
    DB.mem[col].set(rec.id, rec);
    DB.write(col, rec);
    if (!fromServer) { scheduleSync(); updateSyncDot(); }
    return rec;
  },
  del(col, id) { const r = DB.mem[col].get(id); if (r) { r.deleted = 1; DB.put(col, r); } },
  get: (col, id) => DB.mem[col].get(id),
  all: col => [...DB.mem[col].values()].filter(r => !r.deleted),
  raw: col => [...DB.mem[col].values()],
  getKV: (k, d) => (k in DB.kv ? DB.kv[k] : d),
  setKV(k, v) { DB.kv[k] = v; DB.write('kv', { k, v }); },
  clearAll() {
    return new Promise(res => {
      const tx = DB.idb.transaction([...COLS, 'kv'], 'readwrite');
      for (const c of [...COLS, 'kv']) tx.objectStore(c).clear();
      tx.oncomplete = res; tx.onerror = res;
    });
  }
};

/* =====================================================================
 * 3. Settings + first-run sample products
 * ===================================================================== */
const DEFAULT_CFG = {
  shop: 'My Dry Fruit Shop', addr: '', phone: '', gstin: '', upi: '', footer: 'Thank you! Visit again 🙏',
  paper: '80', autoPrint: false, gstOn: false, billLang: 'en', pin: '', dev: '', printQr: false,
  scale: false, baud: 9600, lang: 'en', askCust: false,
  sync: { url: '', shop: '', key: '', auto: true }
};
let CFG = {};
function saveCfg() { DB.setKV('settings', CFG); }

const CATS = ['dry', 'dates', 'seeds', 'berry', 'roast', 'gift', 'other'];
const catName = c => (CATS.includes(c) ? t('cat_' + c) : c);
const ICONS = ['🥜', '🌰', '🧠', '🍇', '🌴', '🍑', '🍒', '🔵', '🟢', '🟤', '🟫', '⚪', '⚫', '🍿', '🍈', '🎃', '🌻', '🌾', '🥥', '🍯', '🌶️', '🧂', '🥗', '🍫', '🍬', '🎁', '🛍️', '🌸', '⭐', '🍪'];

const SEED = [
  ['kaju', 'Cashew (Kaju)', 'કાજુ', 'काजू', 'dry', 'kg', 900, 760, '🥜'],
  ['badam', 'Almond (Badam)', 'બદામ', 'बादाम', 'dry', 'kg', 800, 680, '🌰'],
  ['pista', 'Pista', 'પિસ્તા', 'पिस्ता', 'dry', 'kg', 1400, 1180, '🟢'],
  ['akhrot', 'Walnut (Akhrot)', 'અખરોટ', 'अखरोट', 'dry', 'kg', 1200, 980, '🧠'],
  ['kishmish', 'Raisins (Kishmish)', 'કિસમિસ', 'किशमिश', 'dry', 'kg', 350, 280, '🍇'],
  ['kalidraksh', 'Black Raisins', 'કાળી દ્રાક્ષ', 'काली किशमिश', 'dry', 'kg', 500, 400, '🍇'],
  ['anjeer', 'Fig (Anjeer)', 'અંજીર', 'अंजीर', 'dry', 'kg', 1300, 1080, '🟤'],
  ['jardalu', 'Apricot (Jardalu)', 'જરદાળુ', 'खुबानी', 'dry', 'kg', 600, 480, '🍑'],
  ['makhana', 'Makhana', 'મખાના', 'मखाना', 'dry', 'kg', 1100, 900, '🍿'],
  ['chironji', 'Chironji', 'ચારોળી', 'चिरौंजी', 'dry', 'kg', 2400, 2000, '🟫'],
  ['mix', 'Mix Dry Fruit', 'મિક્સ ડ્રાય ફ્રૂટ', 'मिक्स ड्राई फ्रूट', 'dry', 'kg', 1000, 820, '🥗'],
  ['khajur', 'Dates (Khajur)', 'ખજૂર', 'खजूर', 'dates', 'kg', 300, 220, '🌴'],
  ['medjool', 'Medjool Dates', 'મેડજૂલ ખજૂર', 'मेडजूल खजूर', 'dates', 'kg', 1600, 1300, '🌴'],
  ['magaj', 'Melon Seeds (Magaj)', 'મગજ', 'मगज', 'seeds', 'kg', 900, 750, '🍈'],
  ['pumpkin', 'Pumpkin Seeds', 'કોળાના બીજ', 'कद्दू के बीज', 'seeds', 'kg', 800, 650, '🎃'],
  ['sunflower', 'Sunflower Seeds', 'સૂર્યમુખી બીજ', 'सूरजमुखी के बीज', 'seeds', 'kg', 500, 400, '🌻'],
  ['chia', 'Chia Seeds', 'ચિયા બીજ', 'चिया बीज', 'seeds', 'kg', 600, 450, '⚫'],
  ['alsi', 'Flax Seeds (Alsi)', 'અળસી', 'अलसी', 'seeds', 'kg', 300, 220, '🌾'],
  ['cranberry', 'Cranberry', 'ક્રેનબેરી', 'क्रैनबेरी', 'berry', 'kg', 900, 720, '🍒'],
  ['blueberry', 'Blueberry', 'બ્લુબેરી', 'ब्लूबेरी', 'berry', 'kg', 1800, 1500, '🔵'],
  ['masalakaju', 'Masala Kaju', 'મસાલા કાજુ', 'मसाला काजू', 'roast', 'kg', 1100, 880, '🌶️'],
  ['saltpista', 'Salted Pista', 'ખારા પિસ્તા', 'नमकीन पिस्ता', 'roast', 'kg', 1500, 1250, '🧂'],
  ['giftsmall', 'Gift Box Small', 'ગિફ્ટ બોક્સ નાનું', 'गिफ्ट बॉक्स छोटा', 'gift', 'pcs', 499, 380, '🎁'],
  ['giftbig', 'Gift Box Big', 'ગિફ્ટ બોક્સ મોટું', 'गिफ्ट बॉक्स बड़ा', 'gift', 'pcs', 999, 760, '🎁'],
  ['kesar', 'Saffron (Kesar) 1g', 'કેસર 1 ગ્રામ', 'केसर 1 ग्राम', 'other', 'pcs', 350, 280, '🌸']
];
function seedProducts() {
  SEED.forEach(([id, en, gu, hi, cat, unit, price, cost, icon], i) => {
    // fixed ids + old timestamp so two PCs that both seed never create duplicates when syncing
    const rec = { id: 'p_' + id, name: { en, gu, hi }, cat, unit, price, cost, icon, img: '', gst: 5, barcode: '',
      opening: unit === 'kg' ? 10 : 20, low: unit === 'kg' ? 2 : 5, active: true, sort: i, updatedAt: 1, _d: 1 };
    DB.mem.products.set(rec.id, rec); DB.write('products', rec);
  });
  // example of a pack made from loose stock (repacking): Kaju 250 g packet
  const pack = { id: 'p_kajupack250', name: { en: 'Kaju 250g Pack', gu: 'કાજુ 250 ગ્રામ પેકેટ', hi: 'काजू 250 ग्राम पैकेट' }, cat: 'gift', unit: 'pcs',
    price: 240, cost: 5, icon: '🛍️', img: '', gst: 5, barcode: '', opening: 0, low: 0, active: true, sort: SEED.length,
    combo: [{ pid: 'p_kaju', q: 0.25 }], updatedAt: 1, _d: 1 };
  DB.mem.products.set(pack.id, pack); DB.write('products', pack);
  DB.setKV('seeded', 1);
}

/* =====================================================================
 * 4. Derived numbers (stock, customer balance, bill numbers)
 * ===================================================================== */
const pname = p => (p && p.name && (p.name[LANG] || p.name.en)) || '?';
const iname = (it, lang) => (it.nm && (it.nm[lang || LANG] || it.nm.en)) || '?';

function stockMap() {
  const m = {};
  for (const p of DB.raw('products')) m[p.id] = num(p.opening);
  for (const s of DB.all('stock')) m[s.pid] = (m[s.pid] || 0) + num(s.qty);
  for (const s of DB.all('sales')) for (const it of s.items) {
    if (it.cb && it.cb.length) for (const c of it.cb) m[c.pid] = (m[c.pid] || 0) - num(c.q) * num(it.q);
    else m[it.pid] = (m[it.pid] || 0) - num(it.q);
  }
  for (const k in m) m[k] = Math.round(m[k] * 1000) / 1000;
  // a pack / gift box has no own stock: it is "how many can be made" from its items
  for (const p of DB.raw('products')) if (isCombo(p)) {
    let can = Infinity;
    for (const c of p.combo) if (num(c.q) > 0) can = Math.min(can, Math.floor((m[c.pid] || 0) / num(c.q) + 1e-9));
    m[p.id] = can === Infinity ? 0 : Math.max(0, can);
  }
  return m;
}
const isCombo = p => !!(p && p.combo && p.combo.length);
/* cost of one unit: for a pack = packing cost + cost of items inside */
function unitCost(p) {
  if (!isCombo(p)) return num(p.cost);
  return r2(num(p.cost) + p.combo.reduce((a, c) => a + num(c.q) * num((DB.get('products', c.pid) || {}).cost), 0));
}
const isWholesale = () => { const c = S.cust && DB.get('customers', S.cust); return !!(c && c.type === 'wholesale'); };
const priceFor = p => (isWholesale() && num(p.wprice) > 0 ? num(p.wprice) : num(p.price));
/* stock-in entries whose expiry is near (30 days) or past, for items still in stock */
function expiryAlerts() {
  const sm = stockMap(), soon = addDays(Date.now(), 30), seen = {};
  return DB.all('stock').filter(s => s.type === 'in' && s.exp && fromYmd(s.exp) <= soon && (sm[s.pid] || 0) > 0)
    .sort((a, b) => fromYmd(a.exp) - fromYmd(b.exp))
    .filter(s => (seen[s.pid + s.exp] ? false : (seen[s.pid + s.exp] = 1)));
}
function supplierTotals() {
  const m = {};
  const g = n => m[n] || (m[n] = { name: n, buy: 0, paid: 0 });
  for (const s of DB.all('stock')) if (s.type === 'in' && s.supplier) { const x = g(s.supplier); x.buy += num(s.amount); x.paid += num(s.paid); }
  for (const p of DB.all('supay')) g(p.sup).paid += num(p.amt);
  return Object.values(m).map(x => ({ ...x, due: r2(x.buy - x.paid) })).sort((a, b) => b.due - a.due);
}
function balances() {
  const b = {};
  for (const c of DB.raw('customers')) b[c.id] = num(c.opening);
  for (const s of DB.all('sales')) if (s.cust && s.due) b[s.cust] = (b[s.cust] || 0) + num(s.due);
  for (const p of DB.all('payments')) b[p.cust] = (b[p.cust] || 0) - num(p.amt);
  for (const k in b) b[k] = r2(b[k]);
  return b;
}
function nextBillNo() {
  const pre = CFG.dev ? CFG.dev + '-' : '';
  let max = 0;
  for (const s of DB.raw('sales')) {
    const no = String(s.no || '');
    if (pre ? no.startsWith(pre) : /^\d+$/.test(no)) max = Math.max(max, parseInt(no.slice(pre.length), 10) || 0);
  }
  return pre + (max + 1);
}
const custName = id => { const c = id && DB.get('customers', id); return c ? c.name : ''; };

/* =====================================================================
 * 5. UI basics: toast, beep, modal, numpad, confirm, PIN
 * ===================================================================== */
let toastTimer;
function toast(msg, kind) {
  const el = $('#toast'); el.textContent = msg; el.className = 'toast show ' + (kind || '');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => (el.className = 'toast'), 2600);
}
let actx;
function beep(f = 880, d = 0.07) {
  try {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    const o = actx.createOscillator(), g = actx.createGain();
    o.frequency.value = f; g.gain.value = 0.08; o.connect(g); g.connect(actx.destination);
    o.start(); o.stop(actx.currentTime + d);
  } catch (e) { /* no sound, fine */ }
}
let NP = null; // active numpad
function openModal(html, wide) {
  $('#modalBox').innerHTML = html;
  $('#modalBox').className = 'box' + (wide ? ' wide' : '');
  $('#modal').classList.remove('hidden');
  const f = $('#modalBox [autofocus]'); if (f) setTimeout(() => f.focus(), 30);
}
function closeModal() { $('#modal').classList.add('hidden'); $('#modalBox').innerHTML = ''; NP = null; }
const modalOpen = () => !$('#modal').classList.contains('hidden');

function numpadHtml(decimal) {
  const k = ['7', '8', '9', 'B', '4', '5', '6', 'C', '1', '2', '3', 'OK', decimal ? '.' : '', '0', '00'];
  return '<div class="numpad">' + k.map(x => {
    if (x === 'OK') return '<button class="ok" data-act="npok">✔</button>';
    if (x === 'B') return '<button data-act="nk" data-k="B">⌫</button>';
    if (x === 'C') return '<button class="c" data-act="nk" data-k="C">C</button>';
    if (!x) return '<button disabled></button>';
    return '<button data-act="nk" data-k="' + x + '">' + x + '</button>';
  }).join('') + '</div>';
}
function npKey(k) {
  if (!NP) return;
  let v = NP.val;
  if (k === 'C') v = '';
  else if (k === 'B') v = v.slice(0, -1);
  else if (k === '.') { if (NP.decimal && !v.includes('.')) v = (v || '0') + '.'; }
  else if (v.replace('.', '').length < (NP.maxLen || 9)) v = (v === '0' && !NP.keepZero ? '' : v) + k;
  NP.val = v; NP.update();
}
/* generic "type a number" popup */
function askNumber(o) {
  NP = {
    val: o.value != null && o.value !== '' ? String(o.value) : '', decimal: o.decimal !== false, maxLen: o.maxLen, keepZero: o.keepZero,
    update() {
      const v = NP.val;
      $('#npv').textContent = o.mask ? '●'.repeat(v.length) || '—' : (v || '0');
      const h = o.hint ? o.hint(num(v), v) : '';
      const he = $('#nph'); if (he) { he.textContent = (h && h.text) || h || ''; he.className = 'calc' + (h && h.err ? ' err' : ''); }
    },
    ok() { o.onOk(num(NP.val), NP.val); }
  };
  openModal(`<h2>${o.icon || ''} ${esc(o.title)}</h2>
    ${o.top || ''}
    <div class="qdisp"><div class="val"><span id="npv"></span> <small>${esc(o.unit || '')}</small></div><div class="calc" id="nph"></div></div>
    ${o.quick && o.quick.length ? '<div class="quick">' + o.quick.map(q => `<button data-act="npset" data-v="${q[0]}">${esc(q[1])}</button>`).join('') + '</div>' : ''}
    ${numpadHtml(NP.decimal)}
    <div class="row between"><button class="btn big" data-act="close">✖ ${t('cancel')}</button>
    <button class="btn green big" data-act="npok">${o.okText || '✅ ' + t('ok')}</button></div>`);
  NP.update();
}
function confirmBox(msg, onYes, danger) {
  CONFIRM_CB = onYes;
  openModal(`<div class="done">${danger ? '⚠️' : '❓'}</div><h2 style="text-align:center">${esc(msg)}</h2>
    <div class="row between"><button class="btn big" data-act="close">✖ ${t('no')}</button>
    <button class="btn big ${danger ? 'red' : 'green'}" data-act="confirmYes">✔ ${t('yes')}</button></div>`);
}
let CONFIRM_CB = null;
let UNLOCKED = false;
function needPin(cb) {
  if (!CFG.pin || UNLOCKED) return cb();
  askNumber({
    title: t('enter_pin'), icon: '🔒', decimal: false, mask: true, maxLen: 8, keepZero: true,
    onOk: (n, v) => {
      if (v === String(CFG.pin)) { UNLOCKED = true; closeModal(); renderTop(); cb(); }
      else { beep(200, 0.25); toast('❌ ' + t('wrong_pin'), 'err'); NP.val = ''; NP.update(); }
    }
  });
}

/* =====================================================================
 * 6. Top bar + navigation
 * ===================================================================== */
const SCREENS = [
  ['sell', '🧾', 'nav_sell'], ['bills', '📜', 'nav_bills'], ['stock', '📦', 'nav_stock'], ['cust', '👥', 'nav_cust'],
  ['exp', '💸', 'nav_exp'], ['report', '📊', 'nav_report', 1], ['settings', '⚙️', 'nav_settings', 1]
];
const S = { screen: 'sell', cart: [], cust: '', disc: 0, discPct: false, cat: 'all', q: '',
  billDay: ymd(Date.now()), billQ: '', stockQ: '', custQ: '', expMonth: ymd(Date.now()).slice(0, 7),
  rep: 'today', repFrom: ymd(Date.now()), repTo: ymd(Date.now()) };

function renderTop() {
  $('#shopName').textContent = CFG.shop || 'Sukhameva POS';
  document.title = (CFG.shop || 'Sukhameva') + ' — POS';
  $('#nav').innerHTML = SCREENS.map(([id, ic, k]) =>
    `<button class="${S.screen === id ? 'on' : ''}" data-act="go" data-s="${id}"><span class="i">${ic}</span>${t(k)}</button>`).join('');
  document.querySelectorAll('#langs button').forEach(b => b.classList.toggle('on', b.dataset.l === LANG));
  $('#lockBtn').classList.toggle('hidden', !(CFG.pin && UNLOCKED));
  updateSyncDot();
}
function go(s) {
  const def = SCREENS.find(x => x[0] === s);
  const show = () => { S.screen = s; render(); };
  if (def && def[3]) needPin(show); else show();
}
function render() {
  renderTop();
  const f = { sell: rSell, bills: rBills, stock: rStock, cust: rCust, exp: rExp, report: rReport, settings: rSettings }[S.screen];
  f();
  $('#main').scrollTop = 0;
}

/* =====================================================================
 * 7. SELL screen
 * ===================================================================== */
function rSell() {
  const cats = [...new Set(DB.all('products').filter(p => p.active !== false).map(p => p.cat || 'other'))];
  const noBackup = !CFG.sync.url && DB.all('sales').length > 20 && Date.now() - DB.getKV('lastBackup', 0) > 7 * 864e5;
  $('#main').innerHTML = `<div class="sell">
    <section class="prodside">
      ${noBackup ? `<div class="banner">⚠️ ${t('backup_remind')} <button class="btn small brown" data-act="backup">💾 ${t('backup_now')}</button></div>` : ''}
      <div class="searchrow"><input id="search" placeholder="🔍 ${t('search_product')}" value="${esc(S.q)}" autocomplete="off"></div>
      <div class="chips"><button class="chip ${S.cat === 'all' ? 'on' : ''}" data-act="cat" data-c="all">⭐ ${t('all')}</button>
        ${cats.map(c => `<button class="chip ${S.cat === c ? 'on' : ''}" data-act="cat" data-c="${esc(c)}">${esc(catName(c))}</button>`).join('')}</div>
      <div class="tiles" id="tiles"></div>
    </section>
    <section class="cart" id="cart"></section></div>`;
  renderTiles(); renderCart();
  const s = $('#search');
  s.addEventListener('input', () => { S.q = s.value; renderTiles(); });
  s.addEventListener('keydown', e => {
    if (e.key !== 'Enter') return;
    const v = s.value.trim(); if (!v) return;
    const byCode = DB.all('products').find(p => p.barcode && p.barcode === v);
    const list = filteredProducts();
    const p = byCode || (list.length === 1 ? list[0] : null);
    if (!p) return;
    S.q = ''; s.value = ''; renderTiles();
    if (byCode && p.unit === 'pcs') { addLine(p, 1, priceFor(p)); } else openQty(p.id);
  });
  if (matchMedia('(min-width: 951px)').matches) s.focus();
}
function filteredProducts() {
  const q = S.q.trim().toLowerCase();
  return DB.all('products').filter(p => p.active !== false)
    .filter(p => S.cat === 'all' || (p.cat || 'other') === S.cat)
    .filter(p => !q || [p.name.en, p.name.gu, p.name.hi, p.barcode].some(x => x && String(x).toLowerCase().includes(q)))
    .sort((a, b) => (a.sort ?? 999) - (b.sort ?? 999) || pname(a).localeCompare(pname(b)));
}
function prodIcon(p) { return p.img ? `<img src="${esc(p.img)}" alt="">` : esc(p.icon || '🥜'); }
function renderTiles() {
  const sm = stockMap(), list = filteredProducts();
  $('#tiles').innerHTML = list.length ? list.map(p => {
    const st = sm[p.id] || 0, low = isCombo(p) ? st <= 0 : st <= num(p.low);
    return `<button class="tile" data-act="pick" data-id="${esc(p.id)}">
      <div class="ic">${prodIcon(p)}</div><div class="nm">${esc(pname(p))}</div>
      <div class="pr">${money(priceFor(p))} / ${unitLbl(p.unit)}</div>
      ${low ? `<span class="lowdot">${st <= 0 ? t('out') : t('low')}</span>` : ''}</button>`;
  }).join('') : `<div class="empty">🤷 ${t('no_products')}</div>`;
}
function cartTotals() {
  const sub = r2(S.cart.reduce((a, l) => a + l.a, 0));
  let disc = S.discPct ? r2(sub * S.disc / 100) : r2(S.disc);
  disc = Math.min(Math.max(disc, 0), sub);
  const raw = sub - disc, total = Math.round(raw);
  return { sub, disc, total, round: r2(total - raw) };
}
function renderCart() {
  const T = cartTotals(), c = S.cust && DB.get('customers', S.cust);
  const bal = c ? balances()[c.id] || 0 : 0;
  $('#cart').innerHTML = `
    <div class="carthead">
      <button class="custbtn ${c ? 'set' : ''}" data-act="pickCust">${c && c.type === 'wholesale' ? '🏭' : '👤'} ${c ? esc(c.name) + (c.type === 'wholesale' ? ` <span class="tag blue">${t('wholesale')}</span>` : '') + (bal > 0 ? ` <span class="tag red">${t('udhaar')} ${money(bal)}</span>` : '') : t('walkin')}</button>
      <button class="btn" data-act="clearCart" title="${t('clear')}">🗑️</button>
    </div>
    <div class="lines">${S.cart.length ? S.cart.map((l, i) => `
      <div class="line"><div class="li">${esc(l.icon || '🥜')}</div>
        <div class="ln"><b>${esc(iname(l))}</b><small>${fmtQty(l.q, l.u)} × ${money(l.r)}</small></div>
        <div class="la">${money(l.a)}</div>
        <button data-act="editLine" data-i="${i}">✏️</button><button data-act="delLine" data-i="${i}">✖</button></div>`).join('')
      : `<div class="empty">👈 ${t('tap_product')}</div>`}</div>
    <div class="tot">
      <div class="r"><span>${t('items')}: ${S.cart.length}</span><span>${money(T.sub)}</span></div>
      <div class="r"><button data-act="disc">🏷️ ${t('discount')}</button><span>${T.disc ? '- ' + money(T.disc) : '—'}</span></div>
      ${T.round ? `<div class="r muted"><span>${t('round_off')}</span><span>${T.round > 0 ? '+' : ''}${T.round}</span></div>` : ''}
      <div class="r big"><span>${t('total')}</span><span>${money(T.total)}</span></div>
    </div>
    <div class="paygrid">
      <button class="pay cash" data-act="pay" data-m="cash"><span class="i">💵</span>${t('cash')}</button>
      <button class="pay upi" data-act="pay" data-m="upi"><span class="i">📱</span>${t('upi')}</button>
      <button class="pay card" data-act="pay" data-m="card"><span class="i">💳</span>${t('card')}</button>
      <button class="pay credit" data-act="pay" data-m="credit"><span class="i">📒</span>${t('udhaar')}</button>
    </div>`;
}

/* --- quantity popup --- */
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
    else { a = r2(v); q = Q.rate ? Math.round((a / Q.rate) * 1000) / 1000 : 0; }
  } else { q = v; a = r2(q * Q.rate); }
  return { q, a };
}
function renderQty() {
  const p = Q.p, kg = Q.unit === 'kg';
  NP.decimal = !kg || Q.mode === 'a';
  const quick = kg ? (Q.mode === 'w'
      ? [50, 100, 200, 250, 500, 1000, 2000, 5000].map(g => [g, g < 1000 ? g + ' ' + t('u_g') : g / 1000 + ' ' + t('u_kg')])
      : [[50, '₹50'], [100, '₹100'], [200, '₹200'], [300, '₹300'], [500, '₹500'], [1000, '₹1000']])
    : [[1, '1'], [2, '2'], [3, '3'], [5, '5'], [10, '10'], [12, '12']];
  openModal(`<div class="qhead"><div class="ic">${prodIcon(p)}</div>
      <div class="grow"><h2>${esc(pname(p))}</h2>
      <div>${money(Q.rate)} / ${unitLbl(p.unit)} <button class="btn small" data-act="qrate">✏️ ${t('change_rate')}</button></div></div></div>
    ${kg ? `<div class="seg"><button class="${Q.mode === 'w' ? 'on' : ''}" data-act="qmode" data-m="w">⚖️ ${t('by_weight')}</button>
      <button class="${Q.mode === 'a' ? 'on' : ''}" data-act="qmode" data-m="a">₹ ${t('by_amount')}</button></div>` : ''}
    <div class="qdisp"><div class="val"><span id="npv"></span> <small>${kg ? (Q.mode === 'w' ? t('u_g') : '₹') : t('u_pcs')}</small></div>
      <div class="calc" id="nph"></div></div>
    <div class="quick">${quick.map(q => `<button data-act="npset" data-v="${q[0]}">${q[1]}</button>`).join('')}
      ${kg && CFG.scale && Q.mode === 'w' ? `<button data-act="scale" style="background:#fff2cc;color:#7a5200">⚖️ ${t('read_scale')}</button>` : ''}</div>
    ${numpadHtml(NP.decimal)}
    <div class="row between"><button class="btn big" data-act="close">✖ ${t('cancel')}</button>
      <button class="btn green big" data-act="npok">✅ ${Q.edit != null ? t('update') : t('add')}</button></div>`);
  qtyUpdate();
}
function qtyUpdate() {
  $('#npv').textContent = NP.val || '0';
  const { q, a } = qtyCalc();
  $('#nph').textContent = q > 0 ? `${fmtQty(q, Q.unit)} = ${money(a)}` : '';
}
function qtyOk() {
  const { q, a } = qtyCalc();
  if (!(q > 0) || !(a >= 0)) { beep(200, .2); return toast('⚠️ ' + t('enter_qty'), 'err'); }
  const p = Q.p, line = makeLine(p, q, Q.rate, a);
  if (Q.edit != null) S.cart[Q.edit] = line;
  else {
    const same = S.cart.find(l => l.pid === p.id && l.r === Q.rate);
    if (same) { same.q = Math.round((same.q + q) * 1000) / 1000; same.a = r2(same.a + a); } else S.cart.push(line);
  }
  closeModal(); beep(); renderCart();
  const s = $('#search'); if (s && matchMedia('(min-width: 951px)').matches) s.focus();
}
function makeLine(p, q, rate, a) {
  const l = { pid: p.id, nm: { ...p.name }, icon: p.icon || '🥜', u: p.unit, q, r: rate, a, c: unitCost(p), g: num(p.gst), hsn: p.hsn || '' };
  if (isCombo(p)) l.cb = p.combo.map(c => ({ pid: c.pid, q: num(c.q) }));
  return l;
}
function addLine(p, q, rate) {
  const ex = S.cart.find(l => l.pid === p.id && l.r === rate);
  if (ex) { ex.q += q; ex.a = r2(ex.q * rate); }
  else S.cart.push(makeLine(p, q, rate, r2(q * rate)));
  beep(); renderCart();
}

/* --- weighing scale (Web Serial, Chrome/Edge) --- */
const SCALE = { port: null };
async function readScale() {
  if (!('serial' in navigator)) return toast('⚠️ ' + t('scale_unsupported'), 'err');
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
    const lines = buf.split(/[\r\n]+/).map(s => s.trim()).filter(Boolean);
    const last = lines.length > 1 ? lines[lines.length - 2] : lines[0] || '';
    const m = last.match(/-?\d+(\.\d+)?/);
    if (!m) return toast('⚠️ ' + t('scale_noread'), 'err');
    let w = parseFloat(m[0]);
    const grams = /\bg\b/i.test(last) && !/kg/i.test(last);
    const g = grams ? Math.round(w) : Math.round(w * 1000);
    if (NP && Q) { NP.val = String(Math.max(0, g)); NP.update(); }
  } catch (e) {
    console.error(e); SCALE.port = null; toast('⚠️ ' + t('scale_noread'), 'err');
  }
}

/* --- customer picker --- */
let AFTER_CUST = null;
function pickCust(after) {
  AFTER_CUST = after || null;
  openModal(`<h2>👤 ${t('select_customer')}</h2>
    <div class="row"><input id="cq" class="grow" placeholder="🔍 ${t('search_name_phone')}" autofocus autocomplete="off"></div>
    <div class="list" id="clist" style="margin:10px 0"></div>
    <div class="card"><b>➕ ${t('new_customer')}</b>
      <div class="form" style="margin-top:8px"><label>${t('name')}<input id="ncName"></label>
      <label>📞 ${t('phone')}<input id="ncPhone" inputmode="tel"></label></div>
      <div class="row end" style="margin-top:8px"><button class="btn green" data-act="quickAddCust">✅ ${t('save')}</button></div></div>
    <div class="row between" style="margin-top:10px"><button class="btn" data-act="close">✖ ${t('cancel')}</button>
      ${S.cust ? `<button class="btn orange" data-act="setCust" data-id="">🚶 ${t('walkin')}</button>` : ''}</div>`);
  const draw = () => {
    const q = ($('#cq').value || '').toLowerCase().trim(), b = balances();
    const list = DB.all('customers').filter(c => !q || c.name.toLowerCase().includes(q) || (c.phone || '').includes(q))
      .sort((a, c) => a.name.localeCompare(c.name)).slice(0, 60);
    $('#clist').innerHTML = list.map(c => `<button class="li-item" data-act="setCust" data-id="${esc(c.id)}">
      <span style="font-size:28px">${c.type === 'wholesale' ? '🏭' : '👤'}</span><span class="grow"><b>${esc(c.name)}</b>${c.type === 'wholesale' ? ` <span class="tag blue">${t('wholesale')}</span>` : ''}<br><small class="muted">${esc(c.phone || '')}</small></span>
      ${b[c.id] > 0 ? `<span class="tag red">${money(b[c.id])}</span>` : ''}</button>`).join('') || `<div class="muted">${t('no_customers')}</div>`;
  };
  $('#cq').addEventListener('input', draw); draw();
}
function setCust(id) {
  S.cust = id || ''; closeModal();
  // switch lines between retail and wholesale rate (custom typed rates are kept)
  for (const l of S.cart) {
    const p = DB.get('products', l.pid); if (!p) continue;
    const nr = priceFor(p);
    if (nr !== l.r && (l.r === num(p.price) || l.r === num(p.wprice))) { l.r = nr; l.a = r2(l.q * nr); }
  }
  renderCart(); if ($('#tiles')) renderTiles();
  if (AFTER_CUST && S.cust) { const f = AFTER_CUST; AFTER_CUST = null; f(); }
}

/* --- payment --- */
function startPay(mode) {
  if (!S.cart.length) { beep(200, .2); return toast('⚠️ ' + t('cart_empty'), 'err'); }
  const T = cartTotals();
  if (mode === 'cash') {
    const notes = [...new Set([T.total, Math.ceil(T.total / 100) * 100, Math.ceil(T.total / 500) * 500, Math.ceil(T.total / 2000) * 2000])].filter(v => v >= T.total).slice(0, 4);
    askNumber({
      title: t('cash_given'), icon: '💵', unit: '₹', quick: notes.map(n => [n, money(n)]),
      top: `<div class="bigamt">${t('total')}: ${money(T.total)}</div>`,
      hint: v => !v ? t('exact_hint') : v >= T.total ? { text: '↩️ ' + t('give_back') + ': ' + money(v - T.total) } : { text: t('less_money') + ': ' + money(T.total - v), err: 1 },
      okText: '✅ ' + t('save_bill'),
      onOk: v => {
        if (v && v < T.total) { beep(200, .2); return toast('⚠️ ' + t('less_money'), 'err'); }
        finishSale('cash', T.total, v || T.total);
      }
    });
  } else if (mode === 'upi') {
    const qr = CFG.upi ? qrSvg(upiLink(T.total, 'Bill ' + nextBillNo()), 6) : '';
    openModal(`<h2>📱 ${t('upi')} — ${money(T.total)}</h2>
      ${qr ? `<div class="qrbox">${qr}</div><p class="muted" style="text-align:center">${t('scan_pay')} • ${esc(CFG.upi)}</p>`
        : `<div class="banner">⚠️ ${t('no_upi')}</div>`}
      <div class="row between"><button class="btn big" data-act="close">✖ ${t('cancel')}</button>
      <button class="btn green big" data-act="finish" data-m="upi">✅ ${t('payment_received')}</button></div>`);
  } else if (mode === 'card') {
    openModal(`<h2>💳 ${t('card')}</h2><div class="bigamt">${money(T.total)}</div><p style="text-align:center">${t('card_hint')}</p>
      <div class="row between"><button class="btn big" data-act="close">✖ ${t('cancel')}</button>
      <button class="btn green big" data-act="finish" data-m="card">✅ ${t('payment_received')}</button></div>`);
  } else if (mode === 'credit') {
    if (!S.cust) { toast('👤 ' + t('need_customer')); return pickCust(() => startPay('credit')); }
    askNumber({
      title: t('paid_now'), icon: '📒', unit: '₹', quick: [[0, '₹0']],
      top: `<div class="bigamt">${t('total')}: ${money(T.total)}</div><p style="text-align:center">👤 <b>${esc(custName(S.cust))}</b></p>`,
      hint: v => v > T.total ? { text: t('too_much'), err: 1 } : t('udhaar') + ': ' + money(T.total - v),
      okText: '✅ ' + t('save_bill'),
      onOk: v => {
        if (v > T.total) return toast('⚠️ ' + t('too_much'), 'err');
        const c = DB.get('customers', S.cust), after = (balances()[S.cust] || 0) + T.total - v;
        if (c && num(c.limit) > 0 && after > num(c.limit))
          return confirmBox(t('limit_cross', { amt: money(after), limit: money(c.limit) }), () => finishSale('credit', v, v), true);
        finishSale('credit', v, v);
      }
    });
  }
}
function finishSale(mode, paid, given) {
  const T = cartTotals();
  const items = S.cart.map(l => ({ ...l }));
  // GST is included in prices; split it out for the bill
  let tax = 0;
  const ratio = T.sub ? (T.total / T.sub) : 1;
  for (const it of items) { const amt = it.a * ratio, g = num(it.g); it.tx = g ? r2(amt - amt / (1 + g / 100)) : 0; tax += it.tx; }
  const sale = {
    id: uid(), no: nextBillNo(), date: Date.now(), items, sub: T.sub, disc: T.disc, round: T.round, total: T.total,
    mode, paid: r2(paid), due: r2(T.total - paid), given: r2(given || 0), cust: S.cust || '', custName: custName(S.cust),
    custGst: (S.cust && (DB.get('customers', S.cust) || {}).gstin) || '',
    tax: CFG.gstOn ? r2(tax) : 0, dev: CFG.dev || ''
  };
  DB.put('sales', sale);
  S.cart = []; S.cust = ''; S.disc = 0; S.discPct = false;
  closeModal(); beep(1200, .12); renderCart(); renderTiles();
  showDone(sale);
  if (CFG.autoPrint) printBill(sale);
}
function showDone(s) {
  const ret = s.mode === 'cash' && s.given > s.total ? s.given - s.total : 0;
  openModal(`<div class="done">✅</div><h2 style="text-align:center">${t('bill_saved')} #${esc(s.no)}</h2>
    <div class="bigamt">${money(s.total)}</div>
    ${ret ? `<div class="banner" style="justify-content:center;font-size:1.4em">↩️ ${t('give_back')}: <b>${money(ret)}</b></div>` : ''}
    ${s.due > 0 ? `<div class="banner" style="justify-content:center">📒 ${t('udhaar')}: <b>${money(s.due)}</b> — ${esc(s.custName)}</div>` : ''}
    <div class="row" style="justify-content:center;margin-top:10px">
      <button class="btn blue big" data-act="printBill" data-id="${s.id}">🖨️ ${t('print')}</button>
      <button class="btn green big" data-act="waBill" data-id="${s.id}">📲 WhatsApp</button>
      <button class="btn brown big" data-act="close" autofocus>➕ ${t('new_bill')}</button></div>`);
}

/* =====================================================================
 * 8. Receipt, print, WhatsApp, QR
 * ===================================================================== */
function qrSvg(text, cell) {
  try { const q = qrcode(0, 'M'); q.addData(text); q.make(); return q.createSvgTag(cell || 4, 2); } catch (e) { return ''; }
}
function upiLink(amount, note) {
  let s = 'upi://pay?pa=' + encodeURIComponent(CFG.upi) + '&pn=' + encodeURIComponent(CFG.shop || 'Shop') + '&cu=INR';
  if (amount) s += '&am=' + r2(amount).toFixed(2);
  if (note) s += '&tn=' + encodeURIComponent(note);
  return s;
}
const MODE_ICON = { cash: '💵', upi: '📱', card: '💳', credit: '📒' };
function billHtml(s) {
  const L = CFG.billLang === 'ui' ? LANG : (CFG.billLang || 'en');
  const tl = k => (I18N[L] && I18N[L][k]) || I18N.en[k] || k;
  const fq = (q, u) => (u === 'kg' ? (q < 1 ? Math.round(q * 1000) + 'g' : (+q.toFixed(3)) + 'kg') : (+q.toFixed(3)) + '');
  const bal = s.cust ? balances()[s.cust] || 0 : 0;
  const gstRows = {};
  for (const it of s.items) if (it.g && it.tx) gstRows[it.g] = r2((gstRows[it.g] || 0) + it.tx);
  return `<div class="rcpt">
    <div class="c shop">${esc(CFG.shop)}</div>
    ${CFG.addr ? `<div class="c">${esc(CFG.addr)}</div>` : ''}
    ${CFG.phone ? `<div class="c">📞 ${esc(CFG.phone)}</div>` : ''}
    ${CFG.gstin ? `<div class="c">GSTIN: ${esc(CFG.gstin)}</div>` : ''}
    <hr><div class="tot"><span>${tl('bill_no')}: <b>${esc(s.no)}</b></span><span>${fmtDate(s.date)} ${fmtTime(s.date)}</span></div>
    ${s.custName ? `<div>${tl('customer')}: ${esc(s.custName)}</div>` : ''}
    ${s.custGst ? `<div>GSTIN: ${esc(s.custGst)}</div>` : ''}
    ${s.deleted ? `<div class="c" style="font-size:16px;font-weight:900">*** ${tl('cancelled')} ***</div>` : ''}
    <hr><table><tr><th>${tl('item')}</th><th class="n">${tl('qty')}</th><th class="n">${tl('rate')}</th><th class="n">${tl('amount')}</th></tr>
    ${s.items.map(it => `<tr><td>${esc(iname(it, L))}${s.tax && it.hsn ? '<br><small>HSN ' + esc(it.hsn) + '</small>' : ''}</td><td class="n">${fq(it.q, it.u)}</td><td class="n">${r2(it.r)}</td><td class="n">${r2(it.a).toFixed(2)}</td></tr>`).join('')}
    </table><hr>
    <div class="tot"><span>${tl('subtotal')}</span><span>${r2(s.sub).toFixed(2)}</span></div>
    ${s.disc ? `<div class="tot"><span>${tl('discount')}</span><span>-${r2(s.disc).toFixed(2)}</span></div>` : ''}
    ${s.round ? `<div class="tot"><span>${tl('round_off')}</span><span>${s.round > 0 ? '+' : ''}${r2(s.round).toFixed(2)}</span></div>` : ''}
    <div class="tot grand"><span>${tl('total')}</span><span>₹${r2(s.total).toFixed(2)}</span></div>
    <div class="tot"><span>${tl('paid')} (${tl(s.mode === 'credit' ? 'udhaar' : s.mode)})</span><span>${r2(s.paid).toFixed(2)}</span></div>
    ${s.mode === 'cash' && s.given > s.total ? `<div class="tot"><span>${tl('cash_given')}</span><span>${r2(s.given).toFixed(2)}</span></div><div class="tot"><span>${tl('give_back')}</span><span>${r2(s.given - s.total).toFixed(2)}</span></div>` : ''}
    ${s.due > 0 ? `<div class="tot"><b>${tl('udhaar')}</b><b>${r2(s.due).toFixed(2)}</b></div>` : ''}
    ${s.cust && bal > 0 ? `<div class="tot"><span>${tl('total_udhaar')}</span><span>${r2(bal).toFixed(2)}</span></div>` : ''}
    ${s.tax ? `<hr><div class="c">${tl('gst_incl')}</div>${Object.entries(gstRows).map(([g, v]) =>
      `<div class="tot"><span>CGST ${g / 2}% + SGST ${g / 2}%</span><span>${(v / 2).toFixed(2)} + ${(v / 2).toFixed(2)}</span></div>`).join('')}` : ''}
    <hr>${CFG.footer ? `<div class="c">${esc(CFG.footer)}</div>` : ''}
    ${CFG.printQr && CFG.upi ? `<div class="qr">${qrSvg(upiLink(s.due > 0 ? s.due : 0, 'Bill ' + s.no), 3)}<div>UPI: ${esc(CFG.upi)}</div></div>` : ''}
    <div class="c" style="font-size:10px;margin-top:4px">.</div></div>`;
}
function printBill(s) {
  // mobile app: share the bill text (to a Bluetooth printer app like RawBT, WhatsApp, etc.)
  if (NATIVE.mobile) { mobileShareText(billText(s)).catch(() => {}); return; }
  const el = $('#print');
  el.innerHTML = billHtml(s); el.className = 'p' + (CFG.paper || '80');
  setTimeout(() => {
    if (NATIVE.desktop) window.posDesktop.print({ silent: !!CFG.silentPrint }).catch(e => toast('❌ ' + e, 'err'));
    else window.print();
  }, 60);
}
function billText(s) {
  const lines = [`*${CFG.shop}*`, `${t('bill_no')}: ${s.no} | ${fmtDate(s.date)}`, ''];
  for (const it of s.items) lines.push(`${iname(it)} ${fmtQty(it.q, it.u)} = ₹${r2(it.a)}`);
  if (s.disc) lines.push(`${t('discount')}: -₹${r2(s.disc)}`);
  lines.push('', `*${t('total')}: ₹${r2(s.total)}*`);
  if (s.due > 0) lines.push(`${t('udhaar')}: ₹${r2(s.due)}`);
  if (CFG.upi && s.due > 0) lines.push(`UPI: ${CFG.upi}`);
  if (CFG.footer) lines.push('', CFG.footer);
  return lines.join('\n');
}
function waOpen(phone, text) {
  let p = String(phone || '').replace(/\D/g, '');
  if (p.length === 10) p = '91' + p;
  const url = 'https://wa.me/' + p + '?text=' + encodeURIComponent(text);
  if (NATIVE.mobile) location.href = url; // the app hands web links to WhatsApp / browser
  else window.open(url, '_blank');
}

/* =====================================================================
 * 9. BILLS screen (history)
 * ===================================================================== */
function rBills() {
  const from = fromYmd(S.billDay), to = addDays(from, 1), q = S.billQ.toLowerCase().trim();
  const list = DB.raw('sales').filter(s => s.date >= from && s.date < to)
    .filter(s => !q || String(s.no).toLowerCase().includes(q) || (s.custName || '').toLowerCase().includes(q))
    .sort((a, b) => b.date - a.date);
  const ok = list.filter(s => !s.deleted);
  $('#main').innerHTML = `<h2>📜 ${t('nav_bills')}</h2>
    <div class="row sec">
      <button class="btn" data-act="billDay" data-d="-1">◀</button>
      <input type="date" id="billDay" value="${S.billDay}" style="width:auto">
      <button class="btn" data-act="billDay" data-d="1">▶</button>
      <button class="btn" data-act="billDay" data-d="0">📅 ${t('today')}</button>
      <input id="billQ" class="grow" placeholder="🔍 ${t('search_bill')}" value="${esc(S.billQ)}" style="max-width:320px">
    </div>
    <div class="cards sec">
      <div class="stat g"><div class="k">🧾 ${t('bills')}</div><div class="v">${ok.length}</div></div>
      <div class="stat b"><div class="k">💰 ${t('total_sale')}</div><div class="v">${money(ok.reduce((a, s) => a + s.total, 0))}</div></div>
    </div>
    ${list.length ? `<table><tr><th>#</th><th>${t('time')}</th><th>${t('customer')}</th><th>${t('payment')}</th><th class="n">${t('total')}</th><th></th></tr>
    ${list.map(s => `<tr class="${s.deleted ? 'cancel' : ''}"><td><b>${esc(s.no)}</b></td><td>${fmtTime(s.date)}</td>
      <td>${esc(s.custName || '—')}</td><td>${MODE_ICON[s.mode] || ''} ${t(s.mode === 'credit' ? 'udhaar' : s.mode)}${s.due > 0 ? ` <span class="tag orange">${money(s.due)}</span>` : ''}</td>
      <td class="n"><b>${money(s.total)}</b></td>
      <td class="n"><button class="btn small" data-act="viewBill" data-id="${s.id}">👁️ ${t('view')}</button>
      <button class="btn small blue" data-act="printBill" data-id="${s.id}">🖨️</button></td></tr>`).join('')}</table>`
      : `<div class="empty">📭 ${t('no_bills')}</div>`}`;
  $('#billDay').addEventListener('change', e => { S.billDay = e.target.value || ymd(Date.now()); rBills(); });
  const bq = $('#billQ');
  bq.addEventListener('input', () => { S.billQ = bq.value; const p = bq.selectionStart; rBills(); const n = $('#billQ'); n.focus(); n.setSelectionRange(p, p); });
}
function viewBill(id) {
  const s = DB.get('sales', id); if (!s) return;
  const c = s.cust && DB.get('customers', s.cust);
  openModal(`<h2>🧾 ${t('bill_no')} ${esc(s.no)} ${s.deleted ? `<span class="tag red">${t('cancelled')}</span>` : ''}</h2>
    <div class="prev">${billHtml(s)}</div>
    <div class="row" style="margin-top:10px">
      <button class="btn blue" data-act="printBill" data-id="${s.id}">🖨️ ${t('print')}</button>
      <button class="btn green" data-act="waBill" data-id="${s.id}">📲 WhatsApp</button>
      ${!s.deleted ? `<button class="btn red" data-act="cancelBill" data-id="${s.id}">❌ ${t('cancel_bill')}</button>` : ''}
      <span class="grow"></span><button class="btn" data-act="close">✖ ${t('close')}</button></div>`, true);
  if (c) { /* phone available for WhatsApp */ }
}

/* =====================================================================
 * 10. STOCK screen (products, stock in, wastage)
 * ===================================================================== */
function rStock() {
  const sm = stockMap(), q = S.stockQ.toLowerCase().trim();
  const all = DB.all('products');
  const list = all.filter(p => !q || [p.name.en, p.name.gu, p.name.hi, p.barcode].some(x => x && String(x).toLowerCase().includes(q)))
    .sort((a, b) => (a.sort ?? 999) - (b.sort ?? 999) || pname(a).localeCompare(pname(b)));
  const lows = all.filter(p => p.active !== false && !isCombo(p) && (sm[p.id] || 0) <= num(p.low));
  const value = all.filter(p => !isCombo(p)).reduce((a, p) => a + Math.max(0, sm[p.id] || 0) * num(p.cost), 0);
  const exps = expiryAlerts();
  $('#main').innerHTML = `<div class="row between sec"><h2>📦 ${t('nav_stock')}</h2>
      <div class="row"><button class="btn" data-act="stockHist">📋 ${t('stock_history')}</button>
      <button class="btn" data-act="suppliers">🏪 ${t('suppliers')}</button>
      <button class="btn green big" data-act="editProd" data-id="">➕ ${t('new_product')}</button></div></div>
    <div class="cards sec">
      <div class="stat b"><div class="k">🥜 ${t('products')}</div><div class="v">${all.length}</div></div>
      <div class="stat ${lows.length ? 'r' : 'g'}"><div class="k">⚠️ ${t('low_stock')}</div><div class="v">${lows.length}</div></div>
      <div class="stat o"><div class="k">💰 ${t('stock_value')}</div><div class="v">${money(Math.round(value))}</div></div>
    </div>
    ${exps.length ? `<div class="banner">⏰ <b>${t('expiry_alert')}:</b> ${exps.map(s => { const p = DB.get('products', s.pid); const past = fromYmd(s.exp) < dayStart(Date.now());
      return `<span class="tag ${past ? 'red' : 'orange'}">${esc(pname(p))} — ${fmtDate(fromYmd(s.exp))}</span>`; }).join(' ')}</div>` : ''}
    <input id="stockQ" class="sec" placeholder="🔍 ${t('search_product')}" value="${esc(S.stockQ)}">
    <table><tr><th></th><th>${t('product')}</th><th class="n">${t('in_stock')}</th><th class="n">${t('sell_price')}</th><th class="n">${t('buy_price')}</th><th></th></tr>
    ${list.map(p => {
      const st = sm[p.id] || 0, low = st <= num(p.low);
      return `<tr${p.active === false ? ' style="opacity:.5"' : ''}><td style="font-size:30px;width:50px">${prodIcon(p).replace('<img', '<img style="width:40px;height:40px;border-radius:8px;object-fit:cover"')}</td>
      <td><b>${esc(pname(p))}</b><br><small class="muted">${esc(catName(p.cat))}${p.active === false ? ' • ' + t('hidden') : ''}${isCombo(p) ? ' • 🎁 ' + p.combo.map(c => esc(pname(DB.get('products', c.pid))) + ' ' + fmtQty(c.q, (DB.get('products', c.pid) || {}).unit)).join(' + ') : ''}</small></td>
      <td class="n">${isCombo(p) ? `<span class="tag blue" style="font-size:1em">${t('can_make')}: ${st}</span>` : `<span class="tag ${st <= 0 ? 'red' : low ? 'orange' : 'green'}" style="font-size:1em">${fmtQty(st, p.unit)}</span>`}</td>
      <td class="n">${money(p.price)}${num(p.wprice) ? `<br><small class="muted">🏭 ${money(p.wprice)}</small>` : ''}</td><td class="n muted">${money(unitCost(p))}</td>
      <td class="n">${isCombo(p) ? '' : `<button class="btn small green" data-act="stockIn" data-id="${p.id}">➕ ${t('stock_in')}</button>
        <button class="btn small orange" data-act="stockOut" data-id="${p.id}">➖ ${t('wastage')}</button>`}
        <button class="btn small" data-act="editProd" data-id="${p.id}">✏️</button></td></tr>`;
    }).join('')}</table>`;
  const sq = $('#stockQ');
  sq.addEventListener('input', () => { S.stockQ = sq.value; const pos = sq.selectionStart; rStock(); const n = $('#stockQ'); n.focus(); n.setSelectionRange(pos, pos); });
}
function stockMove(pid, kind) {
  const p = DB.get('products', pid); if (!p) return;
  const kg = p.unit === 'kg';
  askNumber({
    title: (kind === 'in' ? t('stock_in') : t('wastage')) + ' — ' + pname(p), icon: kind === 'in' ? '🚚' : '🗑️',
    unit: unitLbl(p.unit), decimal: true,
    quick: [1, 5, 10, 25, 50].map(n => [n, n + ' ' + unitLbl(p.unit)]),
    top: kind === 'in' ? `<div class="form"><label>💰 ${t('buy_rate')} / ${unitLbl(p.unit)}<input id="smRate" type="number" step="any" value="${num(p.cost) || ''}"></label>
      <label>🏪 ${t('supplier')}<input id="smSup" list="supList"><datalist id="supList">${supplierTotals().map(x => `<option value="${esc(x.name)}">`).join('')}</datalist></label>
      <label>💵 ${t('paid_now')} (₹)<input id="smPaid" type="number" step="any" placeholder="${t('blank_full')}"></label>
      <label>⏰ ${t('expiry')}<input id="smExp" type="date"></label></div>`
      : `<div class="seg" style="grid-template-columns:repeat(4,1fr)">${['dry_loss', 'damaged', 'pest', 'other'].map((r, i) =>
        `<button class="${i ? '' : 'on'}" data-act="wReason" data-r="${r}">${{ dry_loss: '☀️', damaged: '💥', pest: '🐛', other: '📝' }[r]} ${t('w_' + r)}</button>`).join('')}</div>
      <div class="form"><label class="full">📝 ${t('note')}<input id="smNote"></label></div>`,
    hint: v => v ? fmtQty(v, p.unit) : '',
    onOk: v => {
      if (!(v > 0)) return toast('⚠️ ' + t('enter_qty'), 'err');
      const rec = { id: uid(), date: Date.now(), pid, type: kind, qty: kind === 'in' ? v : -v };
      if (kind === 'in') {
        rec.rate = num($('#smRate').value); rec.supplier = $('#smSup').value.trim(); rec.amount = r2(rec.rate * v);
        const pv = $('#smPaid').value.trim(); rec.paid = pv === '' ? rec.amount : Math.min(num(pv), rec.amount);
        rec.exp = $('#smExp').value || '';
        if (rec.rate && rec.rate !== num(p.cost)) { p.cost = rec.rate; DB.put('products', p); }
      } else {
        rec.reason = document.querySelector('[data-act="wReason"].on')?.dataset.r || 'other';
        rec.note = $('#smNote').value.trim();
      }
      DB.put('stock', rec); closeModal(); beep(); toast('✅ ' + t('saved'), 'ok'); render();
    }
  });
}
function stockHist() {
  const list = DB.all('stock').sort((a, b) => b.date - a.date).slice(0, 300);
  const typ = { in: '🚚 ' + t('stock_in'), waste: '🗑️ ' + t('wastage'), out: '🗑️ ' + t('wastage'), adjust: '✏️ ' + t('adjust') };
  openModal(`<h2>📋 ${t('stock_history')}</h2>
    ${list.length ? `<table><tr><th>${t('date')}</th><th>${t('product')}</th><th>${t('type')}</th><th class="n">${t('qty')}</th><th class="n">${t('amount')}</th><th></th></tr>
    ${list.map(s => { const p = DB.get('products', s.pid); return `<tr><td>${fmtDate(s.date)}</td><td>${esc(pname(p))}</td><td>${typ[s.type] || s.type}${s.supplier ? '<br><small>🏪 ' + esc(s.supplier) + '</small>' : ''}${s.reason ? '<br><small>' + t('w_' + s.reason) + '</small>' : ''}${s.exp ? '<br><small>⏰ ' + fmtDate(fromYmd(s.exp)) + '</small>' : ''}${s.note ? '<br><small>' + esc(s.note) + '</small>' : ''}</td>
      <td class="n">${s.qty > 0 ? '+' : '-'}${fmtQty(Math.abs(s.qty), p ? p.unit : 'kg')}</td><td class="n">${s.amount ? money(s.amount) : ''}</td>
      <td><button class="btn small" data-act="delStock" data-id="${s.id}">🗑️</button></td></tr>`; }).join('')}</table>`
      : `<div class="empty">📭</div>`}
    <div class="row end" style="margin-top:10px"><button class="btn" data-act="close">✖ ${t('close')}</button></div>`, true);
}
function suppliers() {
  const list = supplierTotals();
  openModal(`<h2>🏪 ${t('suppliers')}</h2><p class="muted">${t('supplier_help')}</p>
    ${list.length ? `<table><tr><th>${t('name')}</th><th class="n">${t('total_purchase')}</th><th class="n">${t('paid')}</th><th class="n">${t('pending')}</th><th></th></tr>
    ${list.map(x => `<tr><td><b>${esc(x.name)}</b></td><td class="n">${money(x.buy)}</td><td class="n">${money(x.paid)}</td>
      <td class="n"><span class="tag ${x.due > 0 ? 'red' : 'green'}" style="font-size:1em">${money(x.due)}</span></td>
      <td class="n"><button class="btn small green" data-act="supPay" data-n="${esc(x.name)}">💸 ${t('pay')}</button></td></tr>`).join('')}</table>`
      : `<div class="empty">📭 ${t('no_suppliers')}</div>`}
    <div class="row end" style="margin-top:10px"><button class="btn" data-act="close">✖ ${t('close')}</button></div>`, true);
}
function supPay(name) {
  const x = supplierTotals().find(s => s.name === name); if (!x) return;
  askNumber({ title: t('pay') + ' — ' + name, icon: '💸', unit: '₹', quick: x.due > 0 ? [[x.due, money(x.due) + ' (' + t('full') + ')']] : [],
    top: `<div class="bigamt">${t('pending')}: ${money(x.due)}</div><div class="form"><label class="full">📝 ${t('note')}<input id="spNote"></label></div>`,
    onOk: v => {
      if (!(v > 0)) return toast('⚠️ ' + t('enter_amount'), 'err');
      DB.put('supay', { id: uid(), date: Date.now(), sup: name, amt: r2(v), note: $('#spNote').value.trim() });
      toast('✅ ' + t('saved'), 'ok'); suppliers();
    } });
}
let PIMG = '', PICON = '';
function editProd(id) {
  const p = id ? DB.get('products', id) : null;
  const sm = stockMap();
  PIMG = p ? p.img || '' : ''; PICON = p ? p.icon || '🥜' : '🥜';
  PCOMBO = p && p.combo ? p.combo.map(c => ({ ...c })) : []; PEDIT = p ? p.id : '';
  const cats = [...new Set([...CATS, ...DB.all('products').map(x => x.cat).filter(Boolean)])];
  openModal(`<h2>${p ? '✏️ ' + t('edit_product') : '➕ ' + t('new_product')}</h2>
    <div class="form">
      <label>🇬🇧 ${t('name_en')} *<input id="pfEn" value="${esc(p ? p.name.en : '')}" autofocus></label>
      <label>ગુ ${t('name_gu')}<input id="pfGu" value="${esc(p ? p.name.gu : '')}"></label>
      <label>हि ${t('name_hi')}<input id="pfHi" value="${esc(p ? p.name.hi : '')}"></label>
      <label>📂 ${t('category')}<input id="pfCat" list="catList" value="${esc(p ? catName(p.cat) : catName('dry'))}">
        <datalist id="catList">${cats.map(c => `<option value="${esc(catName(c))}">`).join('')}</datalist></label>
      <label>⚖️ ${t('sell_by')}<select id="pfUnit"><option value="kg" ${!p || p.unit === 'kg' ? 'selected' : ''}>${t('per_kg')}</option>
        <option value="pcs" ${p && p.unit === 'pcs' ? 'selected' : ''}>${t('per_pcs')}</option></select></label>
      <label>💰 ${t('sell_price')} (₹)<input id="pfPrice" type="number" step="any" value="${p ? p.price : ''}"></label>
      <label>🏭 ${t('wholesale_price')} (₹)<input id="pfWprice" type="number" step="any" value="${p && num(p.wprice) ? p.wprice : ''}" placeholder="${t('optional')}"></label>
      <label>🏷️ ${t('buy_price')} (₹) <small class="muted" id="pfCostHint">${p && isCombo(p) ? t('pack_cost_hint') : ''}</small><input id="pfCost" type="number" step="any" value="${p ? p.cost : ''}"></label>
      <label>📦 ${t('in_stock')}${p && isCombo(p) ? ` <small class="muted">(${t('can_make')})</small>` : ''}<input id="pfStock" type="number" step="any" value="${p ? sm[p.id] || 0 : 0}" ${p && isCombo(p) ? 'disabled' : ''}></label>
      <label>⚠️ ${t('low_alert')}<input id="pfLow" type="number" step="any" value="${p ? p.low : 2}"></label>
      <label>🧾 GST %<select id="pfGst">${[0, 5, 12, 18].map(g => `<option ${num(p ? p.gst : 5) === g ? 'selected' : ''}>${g}</option>`).join('')}</select></label>
      <label>🔢 ${t('barcode')}<input id="pfCode" value="${esc(p ? p.barcode || '' : '')}"></label>
      <label>🏛️ HSN<input id="pfHsn" value="${esc(p ? p.hsn || '' : '')}" placeholder="0801 / 0802 / 0813"></label>
      <div class="full card" style="grid-column:1/-1;background:#fffaf2"><b>🎁 ${t('pack_items')}</b><br><small class="muted">${t('pack_help')}</small>
        <div id="comboRows" style="margin:8px 0"></div><button type="button" class="btn small" data-act="comboAdd">➕ ${t('add_item')}</button></div>
      <label class="full">😀 ${t('icon')}<div class="iconpick" id="iconpick">${ICONS.map(i => `<button type="button" class="${i === PICON ? 'on' : ''}" data-act="pickIcon" data-i="${i}">${i}</button>`).join('')}</div></label>
      <label class="full">📷 ${t('photo')}<div class="row"><input type="file" id="pfImg" accept="image/*" style="max-width:300px">
        <span id="pfImgPrev">${PIMG ? `<img src="${esc(PIMG)}" style="width:50px;height:50px;border-radius:8px;object-fit:cover">` : ''}</span>
        <button type="button" class="btn small" data-act="clearImg">✖ ${t('remove_photo')}</button></div></label>
      <label class="chk full"><input type="checkbox" id="pfAct" ${!p || p.active !== false ? 'checked' : ''}> 👁️ ${t('show_in_sell')}</label>
    </div>
    <div class="row between" style="margin-top:14px">
      ${p ? `<button class="btn red" data-act="delProd" data-id="${p.id}">🗑️ ${t('delete')}</button>` : '<span></span>'}
      <div class="row"><button class="btn big" data-act="close">✖ ${t('cancel')}</button>
      <button class="btn green big" data-act="saveProd" data-id="${p ? p.id : ''}">✅ ${t('save')}</button></div></div>`, true);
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
        $('#pfImgPrev').innerHTML = `<img src="${PIMG}" style="width:50px;height:50px;border-radius:8px;object-fit:cover">`;
      };
      img.src = rd.result;
    };
    rd.readAsDataURL(f);
  });
  drawCombo();
}
let PCOMBO = [], PEDIT = '';
function readCombo() {
  document.querySelectorAll('#comboRows .crow').forEach((r, i) => {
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
    return `<div class="row crow" style="margin-bottom:6px"><select class="grow" data-i="${i}" style="width:auto">${opts.map(o =>
      `<option value="${o.id}" ${o.id === c.pid ? 'selected' : ''}>${esc(o.icon || '')} ${esc(pname(o))}</option>`).join('')}</select>
      <input type="number" step="any" style="width:110px" value="${c.q ? (kg ? Math.round(c.q * 1000) : c.q) : ''}" placeholder="${kg ? t('u_g') : t('u_pcs')}">
      <span class="muted" style="width:40px">${kg ? t('u_g') : t('u_pcs')}</span>
      <button type="button" class="btn small" data-act="comboDel" data-i="${i}">✖</button></div>`;
  }).join('');
  document.querySelectorAll('#comboRows select').forEach(sel => sel.addEventListener('change', () => { readCombo(); drawCombo(); }));
  document.querySelectorAll('#comboRows input').forEach(inp => inp.addEventListener('input', readCombo));
  const h = $('#pfCostHint'); if (h) h.textContent = PCOMBO.length ? t('pack_cost_hint') : '';
  const st = $('#pfStock'); if (st) st.disabled = PCOMBO.length > 0;
}
function saveProd(id) {
  const en = $('#pfEn').value.trim();
  if (!en) { toast('⚠️ ' + t('name_required'), 'err'); return $('#pfEn').focus(); }
  const price = num($('#pfPrice').value);
  if (!(price > 0)) { toast('⚠️ ' + t('price_required'), 'err'); return $('#pfPrice').focus(); }
  const catTxt = $('#pfCat').value.trim();
  const cat = CATS.find(c => catName(c) === catTxt || c === catTxt) || catTxt || 'other';
  const old = id ? DB.get('products', id) : null;
  const p = old || { id: uid(), opening: 0, sort: 999 };
  p.name = { en, gu: $('#pfGu').value.trim(), hi: $('#pfHi').value.trim() };
  Object.assign(p, {
    cat, unit: $('#pfUnit').value, price, cost: num($('#pfCost').value), low: num($('#pfLow').value),
    gst: num($('#pfGst').value), barcode: $('#pfCode').value.trim(), icon: PICON, img: PIMG, active: $('#pfAct').checked
  });
  readCombo();
  p.combo = PCOMBO.filter(c => c.pid && c.q > 0 && c.pid !== p.id).map(c => ({ pid: c.pid, q: Math.round(c.q * 1000) / 1000 }));
  p.wprice = num($('#pfWprice').value); p.hsn = $('#pfHsn').value.trim();
  if (p.combo.length) p.unit = 'pcs';
  const want = num($('#pfStock').value);
  DB.put('products', p);
  if (p.combo.length) { closeModal(); toast('✅ ' + t('saved'), 'ok'); return render(); }
  const now = stockMap()[p.id] || 0;
  const diff = Math.round((want - now) * 1000) / 1000;
  if (diff) DB.put('stock', { id: uid(), date: Date.now(), pid: p.id, type: 'adjust', qty: diff, note: t('stock_set') });
  closeModal(); toast('✅ ' + t('saved'), 'ok'); render();
}

/* =====================================================================
 * 11. CUSTOMERS screen (udhaar khata)
 * ===================================================================== */
function rCust() {
  const b = balances(), q = S.custQ.toLowerCase().trim();
  const list = DB.all('customers').filter(c => !q || c.name.toLowerCase().includes(q) || (c.phone || '').includes(q))
    .sort((a, c) => (b[c.id] || 0) - (b[a.id] || 0) || a.name.localeCompare(c.name));
  const totalDue = Object.entries(b).filter(([id]) => DB.get('customers', id) && !DB.get('customers', id).deleted).reduce((a, [, v]) => a + Math.max(0, v), 0);
  $('#main').innerHTML = `<div class="row between sec"><h2>👥 ${t('nav_cust')}</h2>
      <button class="btn green big" data-act="editCust" data-id="">➕ ${t('new_customer')}</button></div>
    <div class="cards sec">
      <div class="stat b"><div class="k">👥 ${t('customers')}</div><div class="v">${list.length}</div></div>
      <div class="stat r"><div class="k">📒 ${t('total_udhaar')}</div><div class="v">${money(totalDue)}</div></div></div>
    <input id="custQ" class="sec" placeholder="🔍 ${t('search_name_phone')}" value="${esc(S.custQ)}">
    ${list.length ? `<table><tr><th>${t('name')}</th><th>📞 ${t('phone')}</th><th class="n">📒 ${t('udhaar')}</th><th></th></tr>
    ${list.map(c => `<tr><td>${c.type === 'wholesale' ? '🏭' : '👤'} <b>${esc(c.name)}</b>${c.type === 'wholesale' ? ` <span class="tag blue">${t('wholesale')}</span>` : ''}${c.addr ? '<br><small class="muted">' + esc(c.addr) + '</small>' : ''}</td><td>${esc(c.phone || '')}</td>
      <td class="n">${(b[c.id] || 0) > 0 ? `<span class="tag red" style="font-size:1em">${money(b[c.id])}</span>` : (b[c.id] || 0) < 0 ? `<span class="tag green">${t('advance')} ${money(-b[c.id])}</span>` : '<span class="tag green">✔ 0</span>'}</td>
      <td class="n"><button class="btn small green" data-act="recvPay" data-id="${c.id}">💰 ${t('money_in')}</button>
      <button class="btn small" data-act="custLedger" data-id="${c.id}">📖 ${t('khata')}</button></td></tr>`).join('')}</table>`
      : `<div class="empty">👥 ${t('no_customers')}</div>`}`;
  const cq = $('#custQ');
  cq.addEventListener('input', () => { S.custQ = cq.value; const pos = cq.selectionStart; rCust(); const n = $('#custQ'); n.focus(); n.setSelectionRange(pos, pos); });
}
function editCust(id) {
  const c = id ? DB.get('customers', id) : null;
  openModal(`<h2>${c ? '✏️' : '➕'} ${t(c ? 'edit_customer' : 'new_customer')}</h2>
    <div class="form"><label>👤 ${t('name')} *<input id="cfName" value="${esc(c ? c.name : '')}" autofocus></label>
      <label>📞 ${t('phone')}<input id="cfPhone" inputmode="tel" value="${esc(c ? c.phone || '' : '')}"></label>
      <label class="full">🏠 ${t('address')}<input id="cfAddr" value="${esc(c ? c.addr || '' : '')}"></label>
      <label>📒 ${t('old_udhaar')} (₹)<input id="cfOpen" type="number" step="any" value="${c ? c.opening || 0 : 0}"></label>
      <label>🏷️ ${t('cust_type')}<select id="cfType"><option value="retail">👤 ${t('retail')}</option>
        <option value="wholesale" ${c && c.type === 'wholesale' ? 'selected' : ''}>🏭 ${t('wholesale')}</option></select></label>
      <label>🚧 ${t('credit_limit')} (₹)<input id="cfLimit" type="number" step="any" value="${c && num(c.limit) ? c.limit : ''}" placeholder="${t('no_limit')}"></label>
      <label>🧾 GSTIN<input id="cfGst" value="${esc(c ? c.gstin || '' : '')}" placeholder="${t('optional')}"></label></div>
    <div class="row between" style="margin-top:14px">${c ? `<button class="btn red" data-act="delCust" data-id="${c.id}">🗑️ ${t('delete')}</button>` : '<span></span>'}
      <div class="row"><button class="btn big" data-act="close">✖ ${t('cancel')}</button>
      <button class="btn green big" data-act="saveCust" data-id="${c ? c.id : ''}">✅ ${t('save')}</button></div></div>`);
}
function saveCust(id) {
  const name = $('#cfName').value.trim();
  if (!name) return toast('⚠️ ' + t('name_required'), 'err');
  const c = id ? DB.get('customers', id) : { id: uid(), created: Date.now() };
  Object.assign(c, { name, phone: $('#cfPhone').value.trim(), addr: $('#cfAddr').value.trim(), opening: num($('#cfOpen').value),
    type: $('#cfType').value, limit: num($('#cfLimit').value), gstin: $('#cfGst').value.trim().toUpperCase() });
  DB.put('customers', c); closeModal(); toast('✅ ' + t('saved'), 'ok');
  if (S.screen === 'cust') rCust();
}
function custLedger(id) {
  const c = DB.get('customers', id); if (!c) return;
  const rows = [];
  if (num(c.opening)) rows.push({ date: c.created || 0, txt: '📒 ' + t('old_udhaar'), plus: num(c.opening), minus: 0 });
  for (const s of DB.all('sales')) if (s.cust === id) rows.push({ date: s.date, txt: `🧾 ${t('bill_no')} ${s.no} (${money(s.total)})`, plus: num(s.due), minus: 0, sid: s.id });
  for (const p of DB.all('payments')) if (p.cust === id) rows.push({ date: p.date, txt: `💰 ${t('money_in')} ${MODE_ICON[p.mode] || ''}${p.note ? ' — ' + esc(p.note) : ''}`, plus: 0, minus: num(p.amt), pid: p.id });
  rows.sort((a, b) => a.date - b.date);
  let run = 0; for (const r of rows) { run = r2(run + r.plus - r.minus); r.bal = run; }
  openModal(`<div class="row between"><h2>📖 ${esc(c.name)}</h2><span class="tag ${run > 0 ? 'red' : 'green'}" style="font-size:1.2em">${t('udhaar')}: ${money(run)}</span></div>
    <p class="muted">📞 ${esc(c.phone || '—')} ${c.addr ? ' • 🏠 ' + esc(c.addr) : ''}</p>
    <div class="row sec"><button class="btn green" data-act="recvPay" data-id="${c.id}">💰 ${t('money_in')}</button>
      ${c.phone && run > 0 ? `<button class="btn" data-act="waRemind" data-id="${c.id}">📲 ${t('remind')}</button>` : ''}
      <button class="btn" data-act="editCust" data-id="${c.id}">✏️ ${t('edit')}</button>
      <span class="grow"></span><button class="btn" data-act="close">✖ ${t('close')}</button></div>
    ${rows.length ? `<table><tr><th>${t('date')}</th><th>${t('detail')}</th><th class="n">${t('udhaar')} +</th><th class="n">${t('paid')} −</th><th class="n">${t('balance')}</th><th></th></tr>
    ${rows.slice().reverse().map(r => `<tr><td>${r.date ? fmtDate(r.date) : ''}</td><td>${r.txt}</td><td class="n">${r.plus ? money(r.plus) : ''}</td>
      <td class="n">${r.minus ? money(r.minus) : ''}</td><td class="n"><b>${money(r.bal)}</b></td>
      <td>${r.sid ? `<button class="btn small" data-act="viewBill" data-id="${r.sid}">👁️</button>` : r.pid ? `<button class="btn small" data-act="delPay" data-id="${r.pid}">🗑️</button>` : ''}</td></tr>`).join('')}</table>`
      : `<div class="empty">📭</div>`}`, true);
}
function recvPay(id) {
  const c = DB.get('customers', id); if (!c) return;
  const bal = balances()[id] || 0;
  let mode = 'cash';
  askNumber({
    title: t('money_in') + ' — ' + c.name, icon: '💰', unit: '₹', quick: bal > 0 ? [[bal, money(bal) + ' (' + t('full') + ')']] : [],
    top: `<div class="bigamt">${t('udhaar')}: ${money(bal)}</div>
      <div class="seg"><button class="on" data-act="payMode" data-m="cash">💵 ${t('cash')}</button><button data-act="payMode" data-m="upi">📱 ${t('upi')}</button></div>`,
    hint: v => v ? t('balance') + ': ' + money(bal - v) : '',
    onOk: v => {
      if (!(v > 0)) return toast('⚠️ ' + t('enter_amount'), 'err');
      mode = document.querySelector('[data-act="payMode"].on')?.dataset.m || 'cash';
      DB.put('payments', { id: uid(), date: Date.now(), cust: id, amt: r2(v), mode });
      closeModal(); beep(1200, .12); toast('✅ ' + t('saved') + ' ' + money(v), 'ok');
      if (S.screen === 'cust') rCust();
    }
  });
}

/* =====================================================================
 * 12. EXPENSES screen
 * ===================================================================== */
const EXP = [['rent', '🏠'], ['salary', '👷'], ['light', '💡'], ['transport', '🚚'], ['tea', '☕'], ['packing', '🛍️'], ['repair', '🔧'], ['other', '📝']];
function rExp() {
  const [y, m] = S.expMonth.split('-').map(Number);
  const from = new Date(y, m - 1, 1).getTime(), to = new Date(y, m, 1).getTime();
  const list = DB.all('expenses').filter(e => e.date >= from && e.date < to).sort((a, b) => b.date - a.date);
  const today = dayStart(Date.now());
  const tToday = DB.all('expenses').filter(e => e.date >= today).reduce((a, e) => a + num(e.amt), 0);
  $('#main').innerHTML = `<h2>💸 ${t('nav_exp')}</h2>
    <p class="muted">👇 ${t('exp_tap')}</p>
    <div class="expgrid">${EXP.map(([k, i]) => `<button data-act="addExp" data-k="${k}"><span class="i">${i}</span>${t('exp_' + k)}</button>`).join('')}</div>
    <div class="row sec"><input type="month" id="expMonth" value="${S.expMonth}" style="width:auto"></div>
    <div class="cards sec"><div class="stat o"><div class="k">📅 ${t('today')}</div><div class="v">${money(tToday)}</div></div>
      <div class="stat r"><div class="k">🗓️ ${t('this_month')}</div><div class="v">${money(list.reduce((a, e) => a + num(e.amt), 0))}</div></div></div>
    ${list.length ? `<table><tr><th>${t('date')}</th><th>${t('type')}</th><th>${t('note')}</th><th class="n">${t('amount')}</th><th></th></tr>
      ${list.map(e => { const d = EXP.find(x => x[0] === e.cat) || EXP[7]; return `<tr><td>${fmtDate(e.date)}</td><td>${d[1]} ${t('exp_' + d[0])}</td><td>${esc(e.note || '')}</td>
      <td class="n"><b>${money(e.amt)}</b></td><td class="n"><button class="btn small" data-act="delExp" data-id="${e.id}">🗑️</button></td></tr>`; }).join('')}</table>`
      : `<div class="empty">📭 ${t('no_expense')}</div>`}`;
  $('#expMonth').addEventListener('change', e => { S.expMonth = e.target.value || ymd(Date.now()).slice(0, 7); rExp(); });
}
function addExp(k) {
  const d = EXP.find(x => x[0] === k);
  askNumber({
    title: t('exp_' + k), icon: d[1], unit: '₹', quick: [[50, '₹50'], [100, '₹100'], [500, '₹500'], [1000, '₹1000']],
    top: `<div class="form"><label class="full">📝 ${t('note')}<input id="exNote"></label></div>`,
    onOk: v => {
      if (!(v > 0)) return toast('⚠️ ' + t('enter_amount'), 'err');
      DB.put('expenses', { id: uid(), date: Date.now(), cat: k, amt: r2(v), note: $('#exNote').value.trim() });
      closeModal(); beep(); toast('✅ ' + t('saved'), 'ok'); rExp();
    }
  });
}

/* =====================================================================
 * 13. REPORT screen
 * ===================================================================== */
function repRange() {
  const today = dayStart(Date.now());
  switch (S.rep) {
    case 'today': return [today, addDays(today, 1)];
    case 'yest': return [addDays(today, -1), today];
    case 'week': return [addDays(today, -6), addDays(today, 1)];
    case 'month': { const d = new Date(today); return [new Date(d.getFullYear(), d.getMonth(), 1).getTime(), addDays(today, 1)]; }
    case 'lmonth': { const d = new Date(today); return [new Date(d.getFullYear(), d.getMonth() - 1, 1).getTime(), new Date(d.getFullYear(), d.getMonth(), 1).getTime()]; }
    default: return [fromYmd(S.repFrom), addDays(fromYmd(S.repTo), 1)];
  }
}
function calcReport(from, to) {
  const sales = DB.all('sales').filter(s => s.date >= from && s.date < to);
  const pays = DB.all('payments').filter(p => p.date >= from && p.date < to);
  const exps = DB.all('expenses').filter(e => e.date >= from && e.date < to);
  const R = { bills: sales.length, total: 0, cash: 0, upi: 0, card: 0, credit: 0, recv: 0, recvCash: 0, exp: 0, cost: 0, tax: 0, disc: 0, items: {}, days: {} };
  for (const s of sales) {
    R.total += s.total; R.tax += num(s.tax); R.disc += num(s.disc); R.credit += num(s.due);
    if (s.mode === 'upi') R.upi += s.paid; else if (s.mode === 'card') R.card += s.paid; else R.cash += num(s.paid);
    const d = ymd(s.date); R.days[d] = (R.days[d] || 0) + s.total;
    const ratio = s.sub ? s.total / s.sub : 1;
    for (const it of s.items) {
      const c = num(it.c) * num(it.q); R.cost += c;
      const k = it.pid, x = R.items[k] || (R.items[k] = { nm: it.nm, u: it.u, q: 0, a: 0, p: 0 });
      x.q += num(it.q); x.a += it.a * ratio; x.p += it.a * ratio - num(it.tx) - c;
    }
  }
  for (const p of pays) { R.recv += num(p.amt); if (p.mode !== 'upi') R.recvCash += num(p.amt); }
  for (const e of exps) R.exp += num(e.amt);
  // wastage (dried / damaged / insects) is a loss too
  R.waste = 0;
  for (const m of DB.all('stock')) if (m.date >= from && m.date < to && (m.type === 'waste' || m.type === 'out'))
    R.waste += Math.abs(num(m.qty)) * num((DB.get('products', m.pid) || {}).cost);
  R.waste = r2(R.waste);
  R.gross = R.total - R.tax - R.cost; R.net = R.gross - R.exp - R.waste;
  R.drawer = R.cash + R.recvCash - R.exp;
  R.sales = sales; R.exps = exps;
  return R;
}
function rReport() {
  const [from, to] = repRange(), R = calcReport(from, to);
  const sm = stockMap(), lows = DB.all('products').filter(p => p.active !== false && !isCombo(p) && (sm[p.id] || 0) <= num(p.low));
  const items = Object.values(R.items).sort((a, b) => b.a - a.a);
  const tc = {};
  for (const s of R.sales) if (s.cust) { const x = tc[s.cust] || (tc[s.cust] = { name: s.custName || custName(s.cust), n: 0, a: 0 }); x.n++; x.a += s.total; }
  const topC = Object.values(tc).sort((a, b) => b.a - a.a).slice(0, 10);
  const days = []; for (let d = from; d < to && days.length < 62; d = addDays(d, 1)) days.push([ymd(d), R.days[ymd(d)] || 0]);
  const maxDay = Math.max(1, ...days.map(d => d[1]));
  const rb = (k, l) => `<button class="chip ${S.rep === k ? 'on' : ''}" data-act="rep" data-r="${k}">${l}</button>`;
  $('#main').innerHTML = `<div class="row between"><h2>📊 ${t('nav_report')}</h2>
      <div class="row"><button class="btn" data-act="csvSales">📤 ${t('export_bills')}</button><button class="btn" data-act="csvItems">📤 ${t('export_items')}</button></div></div>
    <div class="chips">${rb('today', t('today'))}${rb('yest', t('yesterday'))}${rb('week', t('last7'))}${rb('month', t('this_month'))}${rb('lmonth', t('last_month'))}${rb('custom', '📅 ' + t('custom'))}</div>
    ${S.rep === 'custom' ? `<div class="row sec"><input type="date" id="rFrom" value="${S.repFrom}" style="width:auto"> → <input type="date" id="rTo" value="${S.repTo}" style="width:auto"></div>` : ''}
    <p class="muted">${fmtDate(from)} → ${fmtDate(addDays(to, -1))}</p>
    <div class="cards sec">
      <div class="stat b"><div class="k">💰 ${t('total_sale')}</div><div class="v">${money(R.total)}</div></div>
      <div class="stat"><div class="k">🧾 ${t('bills')}</div><div class="v">${R.bills}</div></div>
      <div class="stat g"><div class="k">📈 ${t('profit')}</div><div class="v">${money(Math.round(R.net))}</div></div>
      <div class="stat o"><div class="k">🗄️ ${t('cash_drawer')}</div><div class="v">${money(R.drawer)}</div></div>
    </div>
    <div class="cards sec">
      <div class="stat"><div class="k">💵 ${t('cash')}</div><div class="v">${money(R.cash)}</div></div>
      <div class="stat"><div class="k">📱 ${t('upi')}</div><div class="v">${money(R.upi)}</div></div>
      <div class="stat"><div class="k">💳 ${t('card')}</div><div class="v">${money(R.card)}</div></div>
      <div class="stat r"><div class="k">📒 ${t('udhaar_given')}</div><div class="v">${money(R.credit)}</div></div>
      <div class="stat g"><div class="k">💰 ${t('udhaar_recv')}</div><div class="v">${money(R.recv)}</div></div>
      <div class="stat r"><div class="k">💸 ${t('nav_exp')}</div><div class="v">${money(R.exp)}</div></div>
    </div>
    <div class="card sec"><b>🧮 ${t('profit_how')}</b><br>
      ${t('total_sale')} ${money(R.total)} − ${t('maal_cost')} ${money(Math.round(R.cost))}${R.tax ? ' − GST ' + money(R.tax) : ''} = ${t('gross_profit')} <b>${money(Math.round(R.gross))}</b><br>
      ${t('gross_profit')} − ${t('nav_exp')} ${money(R.exp)}${R.waste ? ' − ' + t('wastage') + ' ' + money(Math.round(R.waste)) : ''} = <b>${t('profit')} ${money(Math.round(R.net))}</b></div>
    ${days.length > 1 ? `<div class="card sec"><b>📅 ${t('daywise')}</b><div class="bars" style="margin-top:8px">${days.map(([d, v]) =>
      `<div class="bar"><span>${fmtDate(fromYmd(d)).slice(0, 5)}</span><span class="t"><i style="width:${(v / maxDay * 100).toFixed(1)}%"></i></span><span class="n" style="text-align:right">${money(v)}</span></div>`).join('')}</div></div>` : ''}
    <h3>🥜 ${t('itemwise')}</h3>
    ${items.length ? `<table><tr><th>${t('product')}</th><th class="n">${t('qty')}</th><th class="n">${t('amount')}</th><th class="n">${t('profit')}</th></tr>
      ${items.map(x => `<tr><td>${esc(iname(x))}</td><td class="n">${fmtQty(x.q, x.u)}</td><td class="n">${money(x.a)}</td><td class="n">${money(Math.round(x.p))}</td></tr>`).join('')}</table>`
      : `<div class="empty">📭 ${t('no_bills')}</div>`}
    <h3>🏆 ${t('top_customers')}</h3>
    ${topC.length ? `<table><tr><th>${t('customer')}</th><th class="n">${t('bills')}</th><th class="n">${t('amount')}</th></tr>
      ${topC.map(x => `<tr><td>${esc(x.name)}</td><td class="n">${x.n}</td><td class="n">${money(x.a)}</td></tr>`).join('')}</table>` : `<p class="muted">—</p>`}
    <h3>⚠️ ${t('low_stock')}</h3>
    ${lows.length ? `<div class="chips">${lows.map(p => `<span class="tag red" style="font-size:1em;padding:6px 12px">${esc(p.icon || '')} ${esc(pname(p))}: ${fmtQty(sm[p.id] || 0, p.unit)}</span>`).join('')}</div>` : `<p>✅ ${t('all_ok')}</p>`}`;
  if (S.rep === 'custom') {
    $('#rFrom').addEventListener('change', e => { S.repFrom = e.target.value; rReport(); });
    $('#rTo').addEventListener('change', e => { S.repTo = e.target.value; rReport(); });
  }
}
function download(name, text, type) {
  if (NATIVE.mobile) { mobileShareFile(name, text).catch(e => toast('❌ ' + e.message, 'err')); return; }
  const blob = new Blob([text], { type: type || 'text/plain' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}
const csvCell = v => { const s = String(v ?? ''); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
const toCsv = rows => '﻿' + rows.map(r => r.map(csvCell).join(',')).join('\r\n');
function csvSales() {
  const [from, to] = repRange(), R = calcReport(from, to);
  const rows = [['Bill No', 'Date', 'Time', 'Customer', 'Payment', 'Items', 'Subtotal', 'Discount', 'Total', 'Paid', 'Udhaar', 'GST']];
  for (const s of R.sales.sort((a, b) => a.date - b.date))
    rows.push([s.no, fmtDate(s.date), fmtTime(s.date), s.custName || '', s.mode, s.items.map(i => `${iname(i, 'en')} ${fmtQty(i.q, i.u)}`).join('; '), s.sub, s.disc, s.total, s.paid, s.due, s.tax || 0]);
  download(`bills_${ymd(from)}_${ymd(addDays(to, -1))}.csv`, toCsv(rows), 'text/csv');
}
function csvItems() {
  const [from, to] = repRange(), R = calcReport(from, to);
  const rows = [['Product', 'Qty', 'Unit', 'Amount', 'Profit']];
  for (const x of Object.values(R.items).sort((a, b) => b.a - a.a)) rows.push([iname(x, 'en'), +x.q.toFixed(3), x.u, r2(x.a), Math.round(x.p)]);
  download(`items_${ymd(from)}_${ymd(addDays(to, -1))}.csv`, toCsv(rows), 'text/csv');
}

/* =====================================================================
 * 14. SETTINGS screen (shop info, printer, PIN, backup, sync)
 * ===================================================================== */
function rSettings() {
  const sy = CFG.sync || {};
  const last = DB.getKV('lastSync', 0), lastB = DB.getKV('lastBackup', 0);
  $('#main').innerHTML = `<h2>⚙️ ${t('nav_settings')}</h2>
  <div class="card sec"><h3>🏪 ${t('shop_info')}</h3><div class="form">
    <label>🏪 ${t('shop_name')}<input id="sShop" value="${esc(CFG.shop)}"></label>
    <label>📞 ${t('phone')}<input id="sPhone" value="${esc(CFG.phone)}"></label>
    <label class="full">🏠 ${t('address')}<input id="sAddr" value="${esc(CFG.addr)}"></label>
    <label>🧾 GSTIN<input id="sGstin" value="${esc(CFG.gstin)}"></label>
    <label>📱 ${t('upi_id')}<input id="sUpi" value="${esc(CFG.upi)}" placeholder="shop@upi"></label>
    <label class="full">💬 ${t('bill_footer')}<input id="sFooter" value="${esc(CFG.footer)}"></label></div></div>
  <div class="card sec"><h3>🖨️ ${t('printer')}</h3><div class="form">
    <label>📏 ${t('paper_size')}<select id="sPaper">${[['58', '58 mm'], ['80', '80 mm'], ['A4', 'A4']].map(([v, l]) => `<option value="${v}" ${CFG.paper === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
    <label>🔤 ${t('bill_lang')}<select id="sBillLang">${[['en', 'English'], ['gu', 'ગુજરાતી'], ['hi', 'हिन्दी'], ['ui', t('same_as_screen')]].map(([v, l]) => `<option value="${v}" ${CFG.billLang === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
    <label class="chk"><input type="checkbox" id="sAuto" ${CFG.autoPrint ? 'checked' : ''}> 🖨️ ${t('auto_print')}</label>
    <label class="chk"><input type="checkbox" id="sGst" ${CFG.gstOn ? 'checked' : ''}> 🧾 ${t('gst_on_bill')}</label>
    <label class="chk"><input type="checkbox" id="sQr" ${CFG.printQr ? 'checked' : ''}> 🔳 ${t('qr_on_bill')}</label>
    ${NATIVE.desktop ? `<label class="chk"><input type="checkbox" id="sSilent" ${CFG.silentPrint ? 'checked' : ''}> ⚡ ${t('silent_print')}</label>` : ''}
    </div>${NATIVE.mobile ? `<p class="muted">📱 ${t('mobile_print_help')}</p>` : ''}<div class="row" style="margin-top:8px"><button class="btn" data-act="testPrint">🖨️ ${t('test_print')}</button></div></div>
  <div class="card sec"><h3>⚖️ ${t('scale')}</h3><div class="form">
    <label class="chk"><input type="checkbox" id="sScale" ${CFG.scale ? 'checked' : ''}> ⚖️ ${t('scale_use')}</label>
    <label>Baud rate<select id="sBaud">${[2400, 4800, 9600, 19200, 38400, 115200].map(b => `<option ${+CFG.baud === b ? 'selected' : ''}>${b}</option>`).join('')}</select></label></div>
    <p class="muted">${t('scale_help')}</p></div>
  <div class="card sec"><h3>🔒 ${t('security')}</h3><div class="form">
    <label>🔑 ${t('owner_pin')}<input id="sPin" type="password" inputmode="numeric" maxlength="8" value="${esc(CFG.pin)}" placeholder="${t('pin_empty')}"></label>
    <label>💻 ${t('device_code')}<input id="sDev" maxlength="4" value="${esc(CFG.dev)}" placeholder="A"></label></div>
    <p class="muted">${t('pin_help')}</p></div>
  <div class="row end sec"><button class="btn green big" data-act="saveSettings">✅ ${t('save_settings')}</button></div>
  <div class="card sec"><h3>💾 ${t('backup')}</h3>
    <p class="muted">${t('backup_help')}<br>${t('last_backup')}: <b>${lastB ? fmtDate(lastB) + ' ' + fmtTime(lastB) : t('never')}</b></p>
    <div class="row"><button class="btn brown" data-act="backup">💾 ${t('backup_now')}</button>
      <label class="btn">📂 ${t('restore')}<input type="file" id="restoreFile" accept=".json,application/json" style="display:none"></label></div></div>
  <div class="card sec"><h3>☁️ ${t('sync')}</h3>
    <p class="muted">${t('sync_help')}</p>
    <div class="form">
      <label class="full">🌐 ${t('server_url')}<input id="yUrl" value="${esc(sy.url || '')}" placeholder="http://192.168.1.10:8080"></label>
      <label>🏪 ${t('shop_id')}<input id="yShop" value="${esc(sy.shop || '')}" placeholder="myshop"></label>
      <label>🔑 ${t('password')}<input id="yKey" type="password" value="${esc(sy.key || '')}"></label>
      <label class="chk full"><input type="checkbox" id="yAuto" ${sy.auto !== false ? 'checked' : ''}> 🔄 ${t('auto_sync')}</label></div>
    <p>${t('last_sync')}: <b>${last ? fmtDate(last) + ' ' + fmtTime(last) : t('never')}</b> • ${t('pending')}: <b>${dirtyCount()}</b></p>
    <div class="row"><button class="btn green" data-act="saveSync">✅ ${t('save')}</button><button class="btn blue" data-act="syncNow">🔄 ${t('sync_now')}</button></div></div>
  <div class="card sec" style="border-color:#f5b3ad"><h3>⚠️ ${t('danger')}</h3>
    <div class="row"><button class="btn" data-act="reseed">🥜 ${t('add_sample')}</button>
    <button class="btn red" data-act="wipe">🗑️ ${t('delete_all')}</button></div></div>
  <p class="muted" style="text-align:center">Sukhameva POS v${APP_VERSION}</p>`;
  $('#restoreFile').addEventListener('change', e => { const f = e.target.files[0]; if (f) restore(f); });
}
function saveSettings() {
  Object.assign(CFG, {
    shop: $('#sShop').value.trim() || 'My Shop', phone: $('#sPhone').value.trim(), addr: $('#sAddr').value.trim(),
    gstin: $('#sGstin').value.trim(), upi: $('#sUpi').value.trim(), footer: $('#sFooter').value.trim(),
    paper: $('#sPaper').value, billLang: $('#sBillLang').value, autoPrint: $('#sAuto').checked, gstOn: $('#sGst').checked,
    printQr: $('#sQr').checked, silentPrint: $('#sSilent') ? $('#sSilent').checked : !!CFG.silentPrint, scale: $('#sScale').checked, baud: +$('#sBaud').value,
    pin: $('#sPin').value.replace(/\D/g, ''), dev: $('#sDev').value.trim().toUpperCase().replace(/[^A-Z0-9]/g, '')
  });
  saveCfg(); if (CFG.pin) UNLOCKED = true;
  toast('✅ ' + t('saved'), 'ok'); render();
}
function backup() {
  const data = {};
  for (const c of COLS) data[c] = DB.raw(c).map(r => { const x = { ...r }; delete x._d; return x; });
  const out = { app: 'sukhameva-pos', version: APP_VERSION, created: Date.now(), settings: { ...CFG, sync: { ...CFG.sync, key: '' } }, data };
  download(`sukhameva-backup-${ymd(Date.now())}.json`, JSON.stringify(out), 'application/json');
  DB.setKV('lastBackup', Date.now());
  toast('✅ ' + t('backup_done'), 'ok');
  if (S.screen === 'settings') rSettings();
}
function restore(file) {
  const rd = new FileReader();
  rd.onload = () => {
    let j; try { j = JSON.parse(rd.result); } catch (e) { return toast('❌ ' + t('bad_file'), 'err'); }
    if (!j || j.app !== 'sukhameva-pos' || !j.data) return toast('❌ ' + t('bad_file'), 'err');
    confirmBox(t('restore_confirm'), async () => {
      await DB.clearAll();
      for (const c of COLS) { DB.mem[c] = new Map(); for (const r of j.data[c] || []) { r._d = 1; DB.mem[c].set(r.id, r); DB.write(c, r); } }
      const keepSync = CFG.sync;
      CFG = { ...DEFAULT_CFG, ...(j.settings || {}) }; CFG.sync = keepSync; saveCfg();
      DB.setKV('seeded', 1); DB.setKV('syncRev', 0);
      closeModal(); toast('✅ ' + t('restored'), 'ok'); render();
    }, true);
  };
  rd.readAsText(file);
}

/* =====================================================================
 * 15. SYNC with server (optional)
 * ===================================================================== */
let syncTimer = null, syncing = false, syncErr = false;
const dirtyCount = () => COLS.reduce((a, c) => a + DB.raw(c).filter(r => r._d).length, 0);
function updateSyncDot() {
  const b = $('#syncBtn'); if (!b) return;
  const on = CFG.sync && CFG.sync.url && CFG.sync.shop;
  const n = on ? dirtyCount() : 0;
  b.innerHTML = '☁️<span class="dot ' + (!on ? '' : syncErr ? 'err' : n ? 'pend' : 'ok') + '"></span>';
  b.classList.toggle('spin', syncing);
  b.title = !on ? t('sync_off') : syncErr ? t('sync_fail') : n ? t('pending') + ': ' + n : t('synced');
}
function scheduleSync() {
  if (!CFG.sync || !CFG.sync.url || CFG.sync.auto === false) return;
  clearTimeout(syncTimer); syncTimer = setTimeout(() => syncNow(true), 4000);
}
async function syncNow(silent) {
  const y = CFG.sync || {};
  if (!y.url || !y.shop) { if (!silent) { toast('⚙️ ' + t('sync_setup')); go('settings'); } return; }
  if (syncing) return;
  syncing = true; updateSyncDot();
  try {
    const changes = [];
    for (const c of COLS) for (const r of DB.raw(c)) if (r._d) { const x = { ...r }; delete x._d; changes.push({ c, r: x }); }
    const base = y.url.replace(/\/+$/, '');
    const res = await fetch(/\.php$/i.test(base) ? base : base + '/api/sync', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ shop: y.shop, key: y.key, since: DB.getKV('syncRev', 0), changes })
    });
    const j = await res.json().catch(() => ({}));
    if (!res.ok || !j.ok) throw new Error(j.error || ('HTTP ' + res.status));
    // pushed records: clear the "dirty" mark unless they changed again meanwhile
    for (const { c, r } of changes) { const cur = DB.get(c, r.id); if (cur && cur._d && cur.updatedAt === r.updatedAt) { cur._d = 0; DB.write(c, cur); } }
    // pulled records: newest wins
    let n = 0;
    for (const { c, r } of j.changes || []) {
      if (!COLS.includes(c) || !r || !r.id) continue;
      const cur = DB.get(c, r.id);
      if (!cur || !cur._d || num(r.updatedAt) >= num(cur.updatedAt)) { r._d = 0; DB.put(c, r, true); n++; }
    }
    DB.setKV('syncRev', j.rev || 0); DB.setKV('lastSync', Date.now());
    syncErr = false;
    if (!silent) toast('✅ ' + t('synced') + (n ? ' (+' + n + ')' : ''), 'ok');
    if (n && !modalOpen()) render();
  } catch (e) {
    syncErr = true; console.warn('sync failed', e);
    if (!silent) toast('❌ ' + t('sync_fail') + ': ' + e.message, 'err');
  } finally { syncing = false; updateSyncDot(); if (S.screen === 'settings' && !modalOpen() && !silent) rSettings(); }
}

/* =====================================================================
 * 16. Click actions (one place for every button)
 * ===================================================================== */
const ACT = {
  go: el => go(el.dataset.s),
  lang: el => { LANG = el.dataset.l; CFG.lang = LANG; saveCfg(); document.documentElement.lang = LANG; closeModal(); render(); },
  lock: () => { UNLOCKED = false; if (SCREENS.find(x => x[0] === S.screen)[3]) S.screen = 'sell'; render(); toast('🔒 ' + t('locked')); },
  close: () => { closeModal(); if (S.screen === 'sell') { const s = $('#search'); if (s && matchMedia('(min-width: 951px)').matches) s.focus(); } },
  confirmYes: () => { const f = CONFIRM_CB; CONFIRM_CB = null; closeModal(); if (f) f(); },
  nk: el => npKey(el.dataset.k),
  npset: el => { if (NP) { NP.val = el.dataset.v; NP.update(); } },
  npok: () => NP && NP.ok(),
  cat: el => { S.cat = el.dataset.c; rSell(); },
  pick: el => openQty(el.dataset.id),
  qmode: el => { Q.mode = el.dataset.m; NP.val = ''; renderQty(); },
  qrate: () => {
    const keep = { Q: { ...Q }, val: NP.val };
    askNumber({ title: t('change_rate') + ' — ' + pname(Q.p), icon: '✏️', unit: '₹ / ' + unitLbl(Q.unit), value: Q.rate,
      onOk: v => { if (!(v > 0)) return; Q = keep.Q; Q.rate = v; NP = { val: keep.val, decimal: true, update: qtyUpdate, ok: qtyOk }; renderQty(); } });
  },
  scale: () => readScale(),
  editLine: el => { const l = S.cart[+el.dataset.i]; if (l && DB.get('products', l.pid)) openQty(l.pid, +el.dataset.i); },
  delLine: el => { S.cart.splice(+el.dataset.i, 1); renderCart(); },
  clearCart: () => { if (S.cart.length) confirmBox(t('clear_confirm'), () => { S.cart = []; S.cust = ''; S.disc = 0; renderCart(); }); },
  disc: () => {
    const T = cartTotals();
    askNumber({ title: t('discount'), icon: '🏷️', unit: S.discPct ? '%' : '₹', value: S.disc || '',
      top: `<div class="seg"><button class="${!S.discPct ? 'on' : ''}" data-act="discMode" data-p="0">₹ ${t('rupees')}</button><button class="${S.discPct ? 'on' : ''}" data-act="discMode" data-p="1">% ${t('percent')}</button></div>`,
      hint: v => { const d = S.discPct ? T.sub * v / 100 : v; return d > T.sub ? { text: t('too_much'), err: 1 } : v ? t('total') + ': ' + money(Math.round(T.sub - d)) : ''; },
      onOk: v => { S.disc = v; closeModal(); renderCart(); } });
  },
  discMode: el => { S.discPct = el.dataset.p === '1'; document.querySelectorAll('[data-act="discMode"]').forEach(b => b.classList.toggle('on', b === el)); document.querySelector('.qdisp small').textContent = S.discPct ? '%' : '₹'; NP.update(); },
  pickCust: () => pickCust(),
  setCust: el => setCust(el.dataset.id),
  quickAddCust: () => {
    const name = $('#ncName').value.trim(); if (!name) return toast('⚠️ ' + t('name_required'), 'err');
    const c = DB.put('customers', { id: uid(), name, phone: $('#ncPhone').value.trim(), addr: '', opening: 0, created: Date.now() });
    setCust(c.id);
  },
  pay: el => startPay(el.dataset.m),
  finish: el => { const T = cartTotals(); finishSale(el.dataset.m, T.total, 0); },
  printBill: el => { const s = DB.get('sales', el.dataset.id); if (s) printBill(s); },
  waBill: el => {
    const s = DB.get('sales', el.dataset.id); if (!s) return;
    const c = s.cust && DB.get('customers', s.cust);
    if (c && c.phone) return waOpen(c.phone, billText(s));
    askNumber({ title: 'WhatsApp ' + t('phone'), icon: '📲', decimal: false, maxLen: 12, keepZero: true, onOk: (v, raw) => { if (raw.length < 10) return toast('⚠️ ' + t('enter_phone'), 'err'); closeModal(); waOpen(raw, billText(s)); } });
  },
  viewBill: el => viewBill(el.dataset.id),
  cancelBill: el => needPin(() => confirmBox(t('cancel_confirm'), () => { DB.del('sales', el.dataset.id); toast('✅ ' + t('cancelled'), 'ok'); render(); }, true)),
  billDay: el => { const d = +el.dataset.d; S.billDay = d ? ymd(addDays(fromYmd(S.billDay), d)) : ymd(Date.now()); rBills(); },
  stockIn: el => stockMove(el.dataset.id, 'in'),
  stockOut: el => stockMove(el.dataset.id, 'waste'),
  stockHist: () => stockHist(),
  suppliers: () => suppliers(),
  supPay: el => supPay(el.dataset.n),
  wReason: el => document.querySelectorAll('[data-act="wReason"]').forEach(b => b.classList.toggle('on', b === el)),
  comboAdd: () => { readCombo(); const first = DB.all('products').find(x => !isCombo(x) && x.id !== PEDIT); if (first) { PCOMBO.push({ pid: first.id, q: 0 }); drawCombo(); } },
  comboDel: el => { readCombo(); PCOMBO.splice(+el.dataset.i, 1); drawCombo(); },
  delStock: el => needPin(() => confirmBox(t('delete_confirm'), () => { DB.del('stock', el.dataset.id); render(); stockHist(); }, true)),
  editProd: el => (el.dataset.id ? needPin(() => editProd(el.dataset.id)) : editProd('')),
  pickIcon: el => { PICON = el.dataset.i; PIMG = ''; $('#pfImgPrev').innerHTML = ''; document.querySelectorAll('#iconpick button').forEach(b => b.classList.toggle('on', b === el)); },
  clearImg: () => { PIMG = ''; $('#pfImgPrev').innerHTML = ''; $('#pfImg').value = ''; },
  saveProd: el => saveProd(el.dataset.id),
  delProd: el => confirmBox(t('delete_confirm'), () => { DB.del('products', el.dataset.id); toast('🗑️ ' + t('deleted')); render(); }, true),
  editCust: el => editCust(el.dataset.id),
  saveCust: el => saveCust(el.dataset.id),
  delCust: el => needPin(() => confirmBox(t('delete_confirm'), () => { DB.del('customers', el.dataset.id); render(); }, true)),
  custLedger: el => custLedger(el.dataset.id),
  recvPay: el => recvPay(el.dataset.id),
  payMode: el => document.querySelectorAll('[data-act="payMode"]').forEach(b => b.classList.toggle('on', b === el)),
  delPay: el => needPin(() => confirmBox(t('delete_confirm'), () => { const p = DB.get('payments', el.dataset.id); DB.del('payments', el.dataset.id); render(); if (p) custLedger(p.cust); }, true)),
  waRemind: el => {
    const c = DB.get('customers', el.dataset.id); if (!c) return;
    const bal = balances()[c.id] || 0;
    waOpen(c.phone, t('remind_msg', { name: c.name, amt: money(bal), shop: CFG.shop }) + (CFG.upi ? '\nUPI: ' + CFG.upi : ''));
  },
  addExp: el => addExp(el.dataset.k),
  delExp: el => needPin(() => confirmBox(t('delete_confirm'), () => { DB.del('expenses', el.dataset.id); rExp(); }, true)),
  rep: el => { S.rep = el.dataset.r; rReport(); },
  csvSales: () => csvSales(),
  csvItems: () => csvItems(),
  saveSettings: () => saveSettings(),
  testPrint: () => printBill({ no: 'TEST', date: Date.now(), items: [{ nm: { en: 'Cashew (Kaju)', gu: 'કાજુ', hi: 'काजू' }, u: 'kg', q: 0.25, r: 900, a: 225, g: 5, tx: 10.71 }],
    sub: 225, disc: 0, round: 0, total: 225, paid: 225, due: 0, given: 0, mode: 'cash', custName: '', tax: CFG.gstOn ? 10.71 : 0 }),
  backup: () => backup(),
  saveSync: () => {
    CFG.sync = { url: $('#yUrl').value.trim().replace(/\/+$/, ''), shop: $('#yShop').value.trim().toLowerCase(), key: $('#yKey').value, auto: $('#yAuto').checked };
    saveCfg(); toast('✅ ' + t('saved'), 'ok'); syncNow();
  },
  syncNow: () => {
    if (S.screen === 'settings' && $('#yUrl') && !CFG.sync.url) return ACT.saveSync();
    syncNow();
  },
  reseed: () => confirmBox(t('add_sample') + '?', () => { seedProducts(); render(); }),
  wipe: () => needPin(() => confirmBox(t('wipe_confirm'), () => confirmBox(t('wipe_confirm2'), async () => {
    await DB.clearAll(); for (const c of COLS) DB.mem[c] = new Map(); DB.kv = {};
    CFG = JSON.parse(JSON.stringify(DEFAULT_CFG)); CFG.lang = LANG; saveCfg(); DB.setKV('seeded', 1);
    S.cart = []; toast('🗑️ ' + t('deleted')); render();
  }, true), true))
};
document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]');
  if (!el || el.disabled) return;
  const f = ACT[el.dataset.act];
  if (f) { e.preventDefault(); f(el, e); }
});
document.addEventListener('keydown', e => {
  if (!modalOpen()) {
    if (e.key === 'F2') { e.preventDefault(); go('sell'); }
    return;
  }
  if (e.key === 'Escape') { e.preventDefault(); return ACT.close(); }
  const inInput = e.target.matches('input,textarea,select');
  if (!NP || inInput) return;
  if (/^[0-9]$/.test(e.key)) { e.preventDefault(); npKey(e.key); }
  else if (e.key === '.' || e.key === ',') { e.preventDefault(); npKey('.'); }
  else if (e.key === 'Backspace') { e.preventDefault(); npKey('B'); }
  else if (e.key === 'Delete') { e.preventDefault(); npKey('C'); }
  else if (e.key === 'Enter') { e.preventDefault(); NP.ok(); }
});

/* =====================================================================
 * 17. Start
 * ===================================================================== */
const APP_VERSION = '1.1.0';
async function start() {
  try { await DB.open(); await DB.load(); }
  catch (e) {
    $('#main').innerHTML = `<div class="empty">❌ ${esc(e.message)}<br><br>Please open this app in Google Chrome or Microsoft Edge.</div>`;
    return;
  }
  CFG = Object.assign(JSON.parse(JSON.stringify(DEFAULT_CFG)), DB.getKV('settings', {}));
  CFG.sync = Object.assign({ url: '', shop: '', key: '', auto: true }, CFG.sync || {});
  LANG = I18N[CFG.lang] ? CFG.lang : 'en';
  document.documentElement.lang = LANG;
  if (!DB.getKV('seeded', 0) && DB.mem.products.size === 0) seedProducts();
  saveCfg();
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  render();
  setInterval(() => { if (CFG.sync.url && CFG.sync.auto !== false && navigator.onLine) syncNow(true); }, 60000);
  window.addEventListener('online', () => scheduleSync());
  if (CFG.sync.url && CFG.sync.auto !== false) setTimeout(() => syncNow(true), 1500);
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
}
start();
