/* Sukhameva POS — UI building blocks: icons, toast, sound & voice, dialogs, number pad, PIN,
 * app shell (side menu + top bar), one click handler for every button, keyboard and barcode scanner. */
'use strict';

const ic = (name, cls) => `<svg class="ic ${cls || ''}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[name] || ''}</svg>`;

/* ---------- toast, sound, voice ---------- */
let toastTimer;
function toast(msg, kind) {
  const el = $('#toast');
  el.innerHTML = ic(kind === 'err' ? 'circle-alert' : kind === 'ok' ? 'circle-check' : 'info') + '<span>' + esc(msg) + '</span>';
  el.className = 'toast show ' + (kind || '');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => (el.className = 'toast'), 2800);
}
let actx;
function beep(f = 880, d = 0.07) {
  if (CFG.sound === false) return;
  try {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    const o = actx.createOscillator(), g = actx.createGain();
    o.frequency.value = f; g.gain.value = 0.07; o.connect(g); g.connect(actx.destination);
    o.start(); o.stop(actx.currentTime + d);
  } catch (e) { /* no sound card: fine */ }
}
const beepErr = () => beep(220, 0.22);
/* speak the amount in the screen language (helps people who cannot read) */
function speak(text) {
  if (!CFG.voice || !window.speechSynthesis || !window.SpeechSynthesisUtterance) return;
  try {
    const u = new SpeechSynthesisUtterance(text);
    const want = { en: 'en-IN', hi: 'hi-IN', gu: 'gu-IN' }[LANG];
    const vs = speechSynthesis.getVoices();
    const v = vs.find(x => x.lang === want) || vs.find(x => x.lang && x.lang.startsWith(LANG)) || (LANG !== 'en' && vs.find(x => x.lang === 'hi-IN')) || vs.find(x => x.lang === 'en-IN');
    if (v) { u.voice = v; u.lang = v.lang; } else u.lang = want;
    u.rate = 0.95;
    speechSynthesis.cancel(); speechSynthesis.speak(u);
  } catch (e) { /* no voice: fine */ }
}
const sayAmount = n => Math.round(Math.abs(n)).toLocaleString('en-IN');

/* ---------- dialogs ---------- */
let NP = null;              // active number pad
let MODAL_ON_CLOSE = null;
function openModal(html, size) {
  $('#modalBox').innerHTML = html;
  $('#modalBox').className = 'box' + (size ? ' ' + size : '');
  $('#modal').classList.remove('hidden');
  const h = $('#modalBox h2'); $('#modal').setAttribute('aria-label', h ? h.textContent.trim() : '');
  // focus the first box right away (a late focus could steal typing that already started in another box)
  const f = $('#modalBox [autofocus]'); if (f) f.focus({ preventScroll: true });
}
function closeModal() {
  $('#modal').classList.add('hidden'); $('#modalBox').innerHTML = ''; NP = null;
  const f = MODAL_ON_CLOSE; MODAL_ON_CLOSE = null; if (f) f();
}
const modalOpen = () => !$('#modal').classList.contains('hidden');
/* standard dialog frame */
function dlg(o) {
  return `<div class="dlg-h">${o.icon ? ic(o.icon, 'ic-lg') : ''}<h2>${o.title}</h2>${o.extra || ''}<button class="x" data-act="close" aria-label="${t('close')}">${ic('x')}</button></div>
    <div class="dlg-b">${o.body || ''}</div>${o.foot ? `<div class="dlg-f">${o.foot}</div>` : ''}`;
}
const btnCancel = () => `<button class="btn lg" data-act="close">${t('cancel')}</button>`;

/* ---------- number pad ---------- */
function numpadHtml(decimal) {
  const k = ['7', '8', '9', 'B', '4', '5', '6', 'C', '1', '2', '3', 'OK', decimal ? '.' : '', '0', '00'];
  return '<div class="numpad">' + k.map(x => {
    if (x === 'OK') return `<button class="ok" data-act="npok" aria-label="OK">${ic('check', 'ic-xl')}</button>`;
    if (x === 'B') return `<button data-act="nk" data-k="B" aria-label="Back">${ic('arrow-left', 'ic-lg')}</button>`;
    if (x === 'C') return '<button class="c" data-act="nk" data-k="C">C</button>';
    if (!x) return '<button disabled></button>';
    return `<button data-act="nk" data-k="${x}">${x}</button>`;
  }).join('') + '</div>';
}
function npKey(k) {
  if (!NP) return;
  let v = NP.val;
  if (k === 'C') v = '';
  else if (k === 'B') v = v.slice(0, -1);
  else if (k === '.') { if (NP.decimal && !v.includes('.')) v = (v || '0') + '.'; }
  else {
    for (const ch of k) if (v.replace('.', '').length < (NP.maxLen || 9)) v = (v === '0' && !NP.keepZero ? '' : v) + ch;
  }
  NP.val = v; NP.update();
}
/* "type a number" dialog */
function askNumber(o) {
  NP = {
    val: o.value != null && o.value !== '' ? String(o.value) : '', decimal: o.decimal !== false, maxLen: o.maxLen, keepZero: o.keepZero,
    update() {
      const v = NP.val;
      $('#npv').textContent = o.mask ? '●'.repeat(v.length) || '–' : (v || '0');
      const h = o.hint ? o.hint(num(v), v) : '';
      const he = $('#nph'); if (he) { he.textContent = (h && h.text) || h || ''; he.className = 'calc' + (h && h.err ? ' err' : ''); }
    },
    ok() { o.onOk(num(NP.val), NP.val); }
  };
  openModal(dlg({
    title: esc(o.title), icon: o.icon,
    body: `${o.top || ''}
      <div class="display"><div class="val"><span id="npv"></span><small>${esc(o.unit || '')}</small></div><div class="calc" id="nph"></div></div>
      ${o.quick && o.quick.length ? '<div class="quick">' + o.quick.map(q => `<button data-act="npset" data-v="${q[0]}">${esc(q[1])}</button>`).join('') + '</div>' : ''}
      ${numpadHtml(NP.decimal)}`,
    foot: `${btnCancel()}<button class="btn primary lg" data-act="npok">${o.okText || t('ok')}</button>`
  }), o.size);
  NP.update();
}
let CONFIRM_CB = null;
function confirmBox(msg, onYes, danger, yesText) {
  CONFIRM_CB = onYes;
  openModal(`<div class="dlg-b center" style="padding-top:26px">
      <div class="big-ok ${danger ? 'big-warn' : ''}">${ic(danger ? 'triangle-alert' : 'circle-help')}</div>
      <h2 style="margin-bottom:6px">${esc(msg)}</h2></div>
    <div class="dlg-f"><button class="btn lg" data-act="close">${t('no')}</button>
      <button class="btn lg ${danger ? 'danger' : 'primary'}" data-act="confirmYes">${yesText || t('yes')}</button></div>`);
}
let UNLOCKED = false;
function needPin(cb) {
  if (!CFG.pin || UNLOCKED) return cb();
  askNumber({
    title: t('enter_pin'), icon: 'lock', decimal: false, mask: true, maxLen: 8, keepZero: true, okText: t('unlock'),
    onOk: (n, v) => {
      if (v === String(CFG.pin)) { UNLOCKED = true; closeModal(); renderShell(); cb(); }
      else { beepErr(); toast(t('wrong_pin'), 'err'); NP.val = ''; NP.update(); }
    }
  });
}

/* ---------- app shell ---------- */
const SCREENS = [
  ['sell', 'shopping-cart', 'nav_sell'], ['bills', 'receipt', 'nav_bills'], ['stock', 'package', 'nav_stock'], ['cust', 'book-open', 'nav_cust'],
  ['exp', 'wallet', 'nav_exp'], ['report', 'chart-column', 'nav_report', 1], ['settings', 'settings', 'nav_settings', 1]
];
const S = { screen: 'sell', cart: [], cust: '', disc: 0, discPct: false, cat: 'all', q: '',
  billDay: ymd(Date.now()), billQ: '', billF: 'all', stockQ: '', stockCat: 'all', stockLow: false, stockTab: 'items', custQ: '',
  expMonth: ymd(Date.now()).slice(0, 7), rep: 'today', repFrom: ymd(Date.now()), repTo: ymd(Date.now()), set: 'shop' };

function renderShell() {
  $('#shopName').textContent = (CFG.shop || 'Sukhameva POS') + ' · ' + fmtDate(Date.now());
  document.title = (CFG.shop || 'Sukhameva') + ' — POS';
  $('#pageTitle').textContent = t('nav_' + S.screen);
  $('#nav').innerHTML = SCREENS.map(([id, icon, k, lock]) =>
    `<button class="${S.screen === id ? 'on' : ''}" data-act="go" data-s="${id}" aria-current="${S.screen === id ? 'page' : 'false'}">${ic(icon)}<span>${t(k)}</span></button>`).join('');
  $('#tools').innerHTML = `
    <span class="pill scan" id="scanPill" title="${t('scanner_ready')}">${ic('scan-barcode')}<span class="lbl">${t('scanner_ready')}</span></span>
    <button class="pill" id="syncPill" data-act="syncNow"></button>
    ${CFG.pin ? `<button class="pill" data-act="lock" title="${t(UNLOCKED ? 'lock' : 'locked')}">${ic(UNLOCKED ? 'lock-open' : 'lock')}<span class="lbl">${t(UNLOCKED ? 'lock' : 'locked')}</span></button>` : ''}
    <div class="langs" role="group" aria-label="Language">
      <button class="${LANG === 'en' ? 'on' : ''}" data-act="lang" data-l="en" aria-label="English" aria-pressed="${LANG === 'en'}">EN</button>
      <button class="${LANG === 'gu' ? 'on' : ''}" data-act="lang" data-l="gu" aria-label="ગુજરાતી" aria-pressed="${LANG === 'gu'}">ગુ</button>
      <button class="${LANG === 'hi' ? 'on' : ''}" data-act="lang" data-l="hi" aria-label="हिन्दी" aria-pressed="${LANG === 'hi'}">हि</button></div>`;
  $('#sideFoot').innerHTML = `<span id="clock">${fmtTime(Date.now())}</span><span>v${APP_VERSION}</span>`;
  updateSyncStatus();
}
function go(s) {
  const def = SCREENS.find(x => x[0] === s);
  const show = () => { S.screen = s; render(); };
  if (def && def[3]) needPin(show); else show();
}
const RENDER = {};
function render() {
  renderShell();
  (RENDER[S.screen] || RENDER.sell)();
  $('#main').scrollTop = 0;
}
const emptyBox = (icon, text) => `<div class="empty">${ic(icon)}<div>${esc(text)}</div></div>`;
const pic = (p, cls) => `<span class="pic c-${esc((p && p.cat && CATS.includes(p.cat)) ? p.cat : 'other')} ${cls || ''}">${p && p.img ? `<img src="${esc(p.img)}" alt="">` : esc((p && p.icon) || '🥜')}</span>`;
const kpi = (icon, label, value, tone) => `<div class="kpi ${tone || ''}"><span class="kic">${ic(icon)}</span><div><div class="k">${label}</div><div class="v">${value}</div></div></div>`;

/* ---------- every button: data-act="name" → ACT.name(el) ---------- */
const ACT = {
  go: el => go(el.dataset.s),
  lang: el => { LANG = el.dataset.l; CFG.lang = LANG; saveCfg(); document.documentElement.lang = LANG; if (!modalOpen()) render(); else renderShell(); },
  lock: () => {
    if (!UNLOCKED) return needPin(() => render());
    UNLOCKED = false; if ((SCREENS.find(x => x[0] === S.screen) || [])[3]) S.screen = 'sell';
    render(); toast(t('locked'));
  },
  close: () => { closeModal(); focusSearch(); },
  confirmYes: () => { const f = CONFIRM_CB; CONFIRM_CB = null; closeModal(); if (f) f(); },
  nk: el => npKey(el.dataset.k),
  npset: el => { if (NP) { NP.val = el.dataset.v; NP.update(); } },
  npok: () => NP && NP.ok()
};
document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]');
  if (!el || el.disabled) return;
  const f = ACT[el.dataset.act];
  if (f) { e.preventDefault(); f(el, e); }
});
function focusSearch() {
  if (S.screen !== 'sell' || modalOpen()) return;
  const s = $('#search'); if (s && matchMedia('(min-width: 901px)').matches) s.focus();
}

/* ---------- physical barcode scanner (USB "keyboard" scanner) ----------
 * A scanner types very fast (a few ms per key) and ends with Enter/Tab. People type slower.
 * Works on every screen, even when no box is selected. */
const SCAN = { buf: '', first: 0, last: 0, snap: null, input: null, inputStart: 0 };
/* slow (e.g. Bluetooth) scanners type too slowly for the check above: when no box is selected,
 * 8 to 14 digits followed by Enter are still taken as a scan */
const SLOW = { buf: '', last: 0 };
/* the digit a key stands for, even when Windows is set to a Gujarati / Hindi keyboard (which types ૧૨૩ / १२३) */
const keyChar = e => { const m = /^(?:Digit|Numpad)(\d)$/.exec(e.code || ''); return m ? m[1] : e.key; };
document.addEventListener('keydown', e => {
  const now = performance.now();
  const free = !modalOpen() && !(e.target && e.target.matches && e.target.matches('input,textarea,select,[contenteditable]'));
  if (e.key && e.key.length === 1 && !e.ctrlKey && !e.altKey && !e.metaKey) {
    if (!SCAN.buf || now - SCAN.last > 50) { // a new burst starts
      SCAN.buf = ''; SCAN.first = now; SCAN.snap = NP ? NP.val : null;
      SCAN.input = e.target.matches && e.target.matches('input,textarea') ? e.target : null;
      SCAN.inputStart = SCAN.input ? (SCAN.input.value || '').length : 0;
    }
    SCAN.buf += keyChar(e); SCAN.last = now;
    if (free) { SLOW.buf = (now - SLOW.last > 400 ? '' : SLOW.buf) + keyChar(e); SLOW.last = now; }
    return;
  }
  if (e.key === 'Enter' && free && now - SLOW.last < 400 && /^\d{8,14}$/.test(SLOW.buf) &&
      !(SCAN.buf.length >= 6 && (SCAN.last - SCAN.first) / Math.max(1, SCAN.buf.length - 1) < 35)) {
    const code = SLOW.buf; SLOW.buf = ''; SCAN.buf = '';
    e.preventDefault(); e.stopImmediatePropagation();
    return onScan(code);
  }
  if ((e.key === 'Enter' || e.key === 'Tab') && SCAN.buf.length >= 6 && now - SCAN.last < 80 &&
      (SCAN.last - SCAN.first) / Math.max(1, SCAN.buf.length - 1) < 35) {
    const code = SCAN.buf.trim(); SCAN.buf = ''; SLOW.buf = '';
    const inp = SCAN.input;
    // typing in a box of an open form (e.g. barcode box of the item form): keep the code there, don't close the form
    if (inp && (inp.dataset.scan === 'keep' || inp.closest('#modalBox'))) {
      e.preventDefault(); e.stopImmediatePropagation();
      inp.value = (inp.value || '').slice(0, SCAN.inputStart) + code; inp.dispatchEvent(new Event('input')); inp.dispatchEvent(new Event('change'));
      return;
    }
    e.preventDefault(); e.stopImmediatePropagation();
    if (inp) { inp.value = (inp.value || '').slice(0, SCAN.inputStart); inp.dispatchEvent(new Event('input')); }
    if (NP && SCAN.snap != null) { NP.val = SCAN.snap; NP.update(); }
    onScan(code);
    return;
  }
  // any other key (Enter, Backspace, Esc…) ends what was typed: the next keys start a new code.
  // Shift / Ctrl / Alt do not: a scanner presses Shift for capital letters in the middle of a code.
  if (!/^(Shift|Control|Alt|AltGraph|Meta|CapsLock)$/.test(e.key)) { SCAN.buf = ''; SLOW.buf = ''; }
}, true);
// a tap or click also starts a new code (typing before and after a click is never one barcode)
document.addEventListener('pointerdown', () => { SCAN.buf = ''; SLOW.buf = ''; }, true);
function flashScan(code) {
  const p = $('#scanPill'); if (!p) return;
  p.classList.add('flash'); p.querySelector('.lbl') && (p.querySelector('.lbl').textContent = code);
  setTimeout(() => { p.classList.remove('flash'); const l = p.querySelector('.lbl'); if (l) l.textContent = t('scanner_ready'); }, 1500);
}
function onScan(code) {
  flashScan(code);
  DB.setKV('lastScan', code);
  if (S.screen === 'settings' && $('#scanTest')) { $('#scanTest').textContent = code; $('#scanTest').parentElement.classList.add('got'); beep(); return; }
  // an item's own barcode always wins; only then is the code read as a weight / scale label
  const own = DB.all('products').find(x => x.barcode && x.barcode === code);
  const w = own ? null : parseWeightLabel(code);
  const p = own || (w && w.p);
  if (!p) { beepErr(); return unknownCode(code); }
  if (S.screen === 'stock') { if (modalOpen()) closeModal(); return itemDetail(p.id); }
  if (modalOpen()) closeModal();
  if (S.screen !== 'sell') { S.screen = 'sell'; render(); }
  if (w) addLine(p, w.q, w.a != null && w.q ? r2(w.a / w.q) : priceFor(p), w.a != null ? r2(w.a) : null);
  else if (p.unit === 'pcs') addLine(p, 1, priceFor(p));
  else openQty(p.id);
}
function unknownCode(code) {
  CONFIRM_CB = null;
  openModal(dlg({
    title: t('unknown_code'), icon: 'scan-barcode',
    body: `<div class="notice">${ic('barcode', 'ic-lg')}<div><b class="num" style="font-size:20px">${esc(code)}</b><div class="muted">${t('unknown_code_help')}</div></div></div>`,
    foot: `${btnCancel()}<button class="btn primary lg" data-act="newWithCode" data-code="${esc(code)}">${ic('plus')}${t('new_product')}</button>`
  }));
}
ACT.newWithCode = el => { const c = el.dataset.code; closeModal(); editProd('', { barcode: c }); };

/* ---------- keyboard ---------- */
document.addEventListener('keydown', e => {
  if (!modalOpen()) {
    if (e.key === 'F2') { e.preventDefault(); go('sell'); }
    if (e.key === 'F4' && S.screen === 'sell' && S.cart.length) { e.preventDefault(); startPay('cash'); }
    return;
  }
  if (e.key === 'Escape') { e.preventDefault(); return ACT.close(); }
  if (e.key === 'Tab') { // keep Tab inside the open dialog
    const f = $$('#modalBox button:not([disabled]),#modalBox input:not([disabled]):not([type=hidden]),#modalBox select:not([disabled]),#modalBox textarea')
      .filter(x => x.offsetParent !== null);
    const i = f.indexOf(document.activeElement);
    if (f.length && (e.shiftKey ? i <= 0 : i === -1 || i === f.length - 1)) { e.preventDefault(); f[e.shiftKey ? f.length - 1 : 0].focus(); }
    return;
  }
  const tg = e.target;
  if (!NP || (tg && tg.matches && tg.matches('input:not([type=checkbox]):not([type=radio]),textarea,select'))) return;
  const k = keyChar(e);
  if (/^[0-9]$/.test(k)) { e.preventDefault(); npKey(k); }
  else if (e.key === '.' || e.key === ',') { e.preventDefault(); npKey('.'); }
  else if (e.key === 'Backspace') { e.preventDefault(); npKey('B'); }
  else if (e.key === 'Delete') { e.preventDefault(); npKey('C'); }
  else if (e.key === 'Enter') { e.preventDefault(); NP.ok(); }
});

/* ---------- files: download (browser/desktop) or share (mobile app) ---------- */
async function mobileShareFile(name, text) {
  const P = window.Capacitor.Plugins || {};
  if (!P.Filesystem || !P.Share) throw new Error('share not available');
  const r = await P.Filesystem.writeFile({ path: name, data: text, directory: 'CACHE', encoding: 'utf8' });
  await P.Share.share({ title: name, files: [r.uri] });
}
async function mobileShareText(text) { const P = window.Capacitor.Plugins || {}; if (P.Share) return P.Share.share({ text }); }
function download(name, text, type) {
  if (NATIVE.mobile) { mobileShareFile(name, text).catch(e => toast(e.message, 'err')); return; }
  const blob = new Blob([text], { type: type || 'text/plain' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}
/* Excel cell: numbers stay numbers; text that starts like a formula (= + - @) is made harmless */
const csvCell = v => {
  if (typeof v === 'number') return String(v);
  if (v && typeof v === 'object') { // {text}: digits Excel must keep exactly (barcode, phone, HSN 0801), not turn into 2.9E+12
    const s = String(v.text ?? '');
    return /^\d+$/.test(s) ? '"=""' + s + '"""' : csvCell(s);
  }
  let s = String(v ?? ''); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
};
const toCsv = rows => '﻿' + rows.map(r => r.map(csvCell).join(',')).join('\r\n');
