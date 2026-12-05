/* Sukhameva POS — SETTINGS (shop, bill & printer, barcode & scale, email, voice, security, backup, sync, about)
 * and the first-run setup wizard. */
'use strict';

const SET_SECTIONS = [['shop', 'store', 'shop_info'], ['bill', 'printer', 'printer'], ['barcode', 'scan-barcode', 'barcode_scale'], ['mail', 'mail', 'email_reports'],
  ['voice', 'volume-2', 'voice_sound'], ['security', 'lock', 'security'], ['backup', 'download', 'backup'], ['sync', 'cloud', 'sync'], ['about', 'info', 'about']];
const fld = (label, inner, full, help) => `<label class="field ${full ? 'full' : ''}"><span>${label}${help ? ` <small>${help}</small>` : ''}</span>${inner}</label>`;
const chk = (id, on, label, help) => `<label class="check"><input type="checkbox" id="${id}" ${on ? 'checked' : ''}><span>${label}${help ? `<small>${help}</small>` : ''}</span></label>`;
const saveBar = () => `<div class="row end" style="margin-top:16px"><button class="btn primary lg" data-act="saveSettings">${ic('check')}${t('save_settings')}</button></div>`;

RENDER.settings = function () {
  $('#main').innerHTML = `<div class="settings"><nav class="snav">${SET_SECTIONS.map(([k, i, l]) => `<button class="${S.set === k ? 'on' : ''}" data-act="setSec" data-k="${k}">${ic(i)}${t(l)}</button>`).join('')}</nav>
    <div class="card"><div class="card-h">${ic((SET_SECTIONS.find(x => x[0] === S.set) || SET_SECTIONS[0])[1])}<h2>${t((SET_SECTIONS.find(x => x[0] === S.set) || SET_SECTIONS[0])[2])}</h2></div>
    <div class="card-b" id="setBody"></div></div></div>`;
  const y = CFG.sync, m = CFG.mail, sl = CFG.scaleLabel;
  const last = DB.getKV('lastSync', 0), lastB = DB.getKV('lastBackup', 0);
  const body = {
    shop: () => `<div class="form">
      ${fld(t('shop_name'), `<input id="sShop" value="${esc(CFG.shop)}">`)}${fld(t('phone'), `<input id="sPhone" value="${esc(CFG.phone)}" inputmode="tel">`)}
      ${fld(t('address'), `<input id="sAddr" value="${esc(CFG.addr)}">`, 1)}
      ${fld('GSTIN', `<input id="sGstin" value="${esc(CFG.gstin)}">`, 0, t('optional'))}${fld(t('upi_id'), `<input id="sUpi" value="${esc(CFG.upi)}" placeholder="shop@upi">`, 0, t('upi_help'))}
      ${fld(t('bill_footer'), `<input id="sFooter" value="${esc(CFG.footer)}">`, 1)}</div>${saveBar()}`,
    bill: () => `<div class="form">
      ${fld(t('paper_size'), `<select id="sPaper">${[['58', '58 mm'], ['80', '80 mm'], ['A4', 'A4']].map(([v, l]) => `<option value="${v}" ${CFG.paper === v ? 'selected' : ''}>${l}</option>`).join('')}</select>`)}
      ${fld(t('bill_lang'), `<select id="sBillLang">${[['en', 'English'], ['gu', 'ગુજરાતી'], ['hi', 'हिन्दी'], ['ui', t('same_as_screen')]].map(([v, l]) => `<option value="${v}" ${CFG.billLang === v ? 'selected' : ''}>${l}</option>`).join('')}</select>`)}
      ${chk('sAuto', CFG.autoPrint, t('auto_print'))}
      ${NATIVE.desktop ? chk('sSilent', CFG.silentPrint, t('silent_print')) : ''}
      ${NATIVE.desktop && window.posDesktop.printers ? [['bill_printer', 'sPrnBill', CFG.printer.bill], ['label_printer', 'sPrnLabel', CFG.printer.label]].map(([l, id, cur]) =>
        fld(t(l), `<select id="${id}"><option value="">${t('default_printer')}</option>${cur ? `<option value="${esc(cur)}" selected>${esc(cur)}</option>` : ''}</select>`)).join('') : ''}
      ${chk('sGst', CFG.gstOn, t('gst_on_bill'))}${chk('sQr', CFG.printQr, t('qr_on_bill'))}
      ${fld(t('label_size'), `<select id="sLabel">${Object.keys(LABEL_SIZES).map(k => `<option ${CFG.label.size === k ? 'selected' : ''}>${k}</option>`).join('')}</select>`)}
      ${chk('sLabelShop', CFG.label.showShop, t('label_shop'))}</div>
      ${NATIVE.mobile ? `<div class="notice" style="margin-top:14px">${ic('smartphone')}<div>${t('mobile_print_help')}</div></div>` : ''}
      <div class="row" style="margin-top:16px"><button class="btn" data-act="testPrint">${ic('printer')}${t('test_print')}</button><span class="grow"></span>
      <button class="btn primary lg" data-act="saveSettings">${ic('check')}${t('save_settings')}</button></div>`,
    barcode: () => `<p class="muted" style="margin-top:0">${t('scanner_help')}</p>
      <div class="scanbox">${ic('scan-barcode', 'ic-xl')}<span id="scanTest">${esc(DB.getKV('lastScan', '') || t('scan_test'))}</span></div>
      <h3 style="margin:22px 0 10px">${t('scale_labels')}</h3><p class="muted">${t('scale_labels_help')}</p>
      <div class="form">${chk('slOn', sl.on, t('scale_labels_on'))}
        ${fld(t('prefix'), `<input id="slPrefix" value="${esc(sl.prefix)}" inputmode="numeric" maxlength="3">`)}
        ${fld(t('plu_digits'), `<select id="slPlu">${[4, 5, 6].map(n => `<option ${+sl.plu === n ? 'selected' : ''}>${n}</option>`).join('')}</select>`)}
        ${fld(t('label_value'), `<select id="slVal"><option value="weight" ${sl.value === 'weight' ? 'selected' : ''}>${t('weight_grams')}</option><option value="price" ${sl.value === 'price' ? 'selected' : ''}>${t('price_paise')}</option></select>`)}</div>
      <h3 style="margin:22px 0 10px">${t('scale')}</h3>
      <div class="form">${chk('sScale', CFG.scale, t('scale_use'), t('scale_help'))}
        ${fld('Baud rate', `<select id="sBaud">${[2400, 4800, 9600, 19200, 38400, 115200].map(b => `<option ${+CFG.baud === b ? 'selected' : ''}>${b}</option>`).join('')}</select>`)}</div>${saveBar()}`,
    mail: () => `<p class="muted" style="margin-top:0">${t('mail_help')}</p>
      ${!mailRoute() ? `<div class="banner">${ic('triangle-alert')}<span class="grow">${t('no_mail_route')}</span></div>` : ''}<div class="form">
      ${fld(t('mail_to'), `<input id="mTo" type="email" value="${esc(m.to)}" placeholder="owner@gmail.com">`, 1)}
      ${chk('mAuto', m.auto, t('mail_auto'), t('mail_auto_help'))}
      ${fld(t('mail_time'), `<input id="mTime" type="time" value="${esc(m.time)}" style="width:100%">`)}</div>
      ${NATIVE.desktop ? `<h3 style="margin:22px 0 10px">${t('smtp')}</h3><p class="muted">${t('smtp_help')}</p><div class="form">
        ${fld(t('smtp_host'), `<input id="mHost" value="${esc(m.smtp.host)}" placeholder="smtp.gmail.com">`)}
        ${fld(t('smtp_port'), `<input id="mPort" inputmode="numeric" autocomplete="off" value="${esc(m.smtp.port)}">`)}
        ${fld(t('smtp_secure'), `<select id="mSec">${[['ssl', 'SSL (465)'], ['starttls', 'STARTTLS (587)'], ['none', t('none')]].map(([v, l]) => `<option value="${v}" ${m.smtp.secure === v ? 'selected' : ''}>${l}</option>`).join('')}</select>`)}
        ${fld(t('smtp_user'), `<input id="mUser" value="${esc(m.smtp.user)}" autocomplete="off">`)}
        ${fld(t('smtp_pass'), `<input id="mPass" type="password" value="${esc(m.smtp.pass)}" autocomplete="off">`, 0, t('app_password'))}
        ${fld(t('smtp_from'), `<input id="mFrom" value="${esc(m.smtp.from)}" placeholder="${t('optional')}">`)}</div>`
      : `<div class="notice" style="margin-top:14px">${ic('info')}<div>${t('mail_route_help')}</div></div>`}
      <div class="row" style="margin-top:16px"><button class="btn" data-act="mailTest">${ic('send')}${t('send_test')}</button>
        <span class="muted">${t('outbox')}: <b id="outboxN">${outbox().length}</b></span><span class="grow"></span>
        <button class="btn primary lg" data-act="saveSettings">${ic('check')}${t('save_settings')}</button></div>
      ${outbox().length ? `<h3 style="margin:22px 0 10px">${t('outbox')}</h3><div class="table-wrap"><table><tbody>${outbox().map(x => `<tr>
        <td class="num">${fmtDate(x.at)} ${fmtTime(x.at)}</td><td>${esc(x.msg.subject || '')}<br><small class="muted">${esc(x.msg.to || '')}${x.err ? ' · ' + esc(x.err) : ''}</small></td>
        <td class="n">${x.tries ? x.tries + '×' : ''}</td><td class="n"><button class="btn sm icon ghost" data-act="delMail" data-id="${x.id}" aria-label="${t('delete')}">${ic('trash-2', 'ic-sm')}</button></td></tr>`).join('')}
        </tbody></table></div><div class="row" style="margin-top:10px"><button class="btn" data-act="sendOutbox">${ic('send')}${t('send_now')}</button></div>` : ''}`,
    voice: () => `<div class="form">${chk('sVoice', CFG.voice, t('voice_on'), t('voice_help'))}${chk('sSound', CFG.sound !== false, t('sound_on'))}</div>
      <div class="row" style="margin-top:16px"><button class="btn" data-act="testVoice">${ic('volume-2')}${t('test_voice')}</button><span class="grow"></span>
      <button class="btn primary lg" data-act="saveSettings">${ic('check')}${t('save_settings')}</button></div>`,
    security: () => `<div class="form">${fld(t('owner_pin'), `<input id="sPin" type="password" inputmode="numeric" maxlength="8" value="${esc(CFG.pin)}" placeholder="${t('pin_empty')}">`)}
      ${fld(t('device_code'), `<input id="sDev" maxlength="4" value="${esc(CFG.dev)}" placeholder="A">`)}</div>
      <div class="notice" style="margin-top:14px">${ic('lock')}<div>${t('pin_help')}</div></div>${saveBar()}`,
    backup: () => `<p class="muted" style="margin-top:0">${t('backup_help')}</p>
      <div class="kpis">${kpi('clock', t('last_backup'), lastB ? fmtDate(lastB) : t('never'), lastB && Date.now() - lastB < 7 * 864e5 ? 'ok' : 'warn')}</div>
      <div class="row"><button class="btn primary lg" data-act="backup">${ic('download')}${t('backup_now')}</button>
        <label class="btn lg">${ic('upload')}${t('restore')}<input type="file" id="restoreFile" accept=".json,application/json" style="display:none"></label></div>`,
    sync: () => `<p class="muted" style="margin-top:0">${t('sync_help')}</p>
      ${dupBills() ? `<div class="banner">${ic('triangle-alert')}<span class="grow">${t('dup_bills')}</span></div>` : ''}<div class="form">
      ${fld(t('server_url'), `<input id="yUrl" value="${esc(y.url || '')}" placeholder="http://192.168.1.10:8080">`, 1)}
      ${fld(t('shop_id'), `<input id="yShop" value="${esc(y.shop || '')}" placeholder="myshop">`)}${fld(t('password'), `<input id="yKey" type="password" value="${esc(y.key || '')}">`)}
      ${fld(t('device_code'), `<input id="yDev" maxlength="4" value="${esc(CFG.dev)}" placeholder="A">`, 0, t('device_help'))}
      ${chk('yAuto', y.auto !== false, t('auto_sync'))}</div>
      <div class="kpis" style="margin-top:14px">${kpi('refresh-cw', t('last_sync'), last ? fmtTime(last) + ' · ' + fmtDate(last) : t('never'), last ? 'ok' : '')}${kpi('cloud', t('pending'), dirtyCount(), dirtyCount() ? 'warn' : 'ok')}</div>
      <div class="row"><button class="btn primary lg" data-act="saveSync">${ic('check')}${t('save')}</button><button class="btn lg" data-act="syncNow">${ic('refresh-cw')}${t('sync_now')}</button></div>`,
    about: () => `<div class="row" style="align-items:flex-start;gap:16px"><img src="icon.png" alt="" style="width:72px;height:72px;border-radius:16px">
      <div><h2>Sukhameva POS</h2><div class="muted">v${APP_VERSION} · ${NATIVE.desktop ? t('desktop_app') : NATIVE.mobile ? t('mobile_app') : t('browser')}</div>
      <p>${t('about_text')}</p></div></div>
      <h3 style="margin:18px 0 10px">${t('keyboard')}</h3><div class="notice">${ic('info')}<div>F2 = ${t('nav_sell')} · F4 = ${t('cash')} · Esc = ${t('close')} · 0–9 / Enter = ${t('numpad')}</div></div>
      <h3 style="margin:18px 0 10px">${t('danger')}</h3>
      <div class="row"><button class="btn" data-act="startWizard">${ic('sparkles')}${t('run_setup')}</button><button class="btn" data-act="reseed">${ic('package-plus')}${t('add_sample')}</button>
      <button class="btn danger-ghost" data-act="wipe">${ic('trash-2')}${t('delete_all')}</button></div>`
  };
  $('#setBody').innerHTML = (body[S.set] || body.shop)();
  const rf = $('#restoreFile'); if (rf) rf.addEventListener('change', e => { const f = e.target.files[0]; if (f) restore(f); });
  if ($('#sPrnBill')) fillPrinters();
};
/* desktop app: pick the bill printer and the label printer (a shop often has both) */
async function fillPrinters() {
  let list = [];
  try { list = await window.posDesktop.printers(); } catch (e) { /* no printers: default only */ }
  const P = CFG.printer || {};
  for (const [id, cur] of [['#sPrnBill', P.bill], ['#sPrnLabel', P.label]]) {
    const sel = $(id); if (!sel) continue;
    const names = list.map(x => x.name);
    if (cur && !names.includes(cur)) names.push(cur); // chosen printer not connected now: keep it
    sel.innerHTML = `<option value="">${t('default_printer')}</option>` + names.map(n => `<option value="${esc(n)}" ${n === cur ? 'selected' : ''}>${esc(n)}</option>`).join('');
  }
}
/* device code for sync: every counter needs its own, or two counters print the same bill numbers (seen by dupBills) */
const cleanDev = x => asciiDigits(x).trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4);
function saveSettings() {
  const v = id => { const el = $('#' + id); return el ? (el.type === 'checkbox' ? el.checked : el.value) : undefined; };
  const set = (obj, key, id, fn) => { const x = v(id); if (x !== undefined) obj[key] = fn ? fn(x) : x; };
  const mTo = v('mTo'); // check first: nothing is saved when the email address is wrong
  if (mTo !== undefined && mTo.trim() && !validEmail(mTo)) { toast(t('bad_email'), 'err'); $('#mTo').focus(); return false; }
  set(CFG, 'shop', 'sShop', x => x.trim() || 'My Shop'); set(CFG, 'phone', 'sPhone', x => x.trim()); set(CFG, 'addr', 'sAddr', x => x.trim());
  set(CFG, 'gstin', 'sGstin', x => x.trim().toUpperCase()); set(CFG, 'upi', 'sUpi', x => x.trim()); set(CFG, 'footer', 'sFooter', x => x.trim());
  set(CFG, 'paper', 'sPaper'); set(CFG, 'billLang', 'sBillLang'); set(CFG, 'autoPrint', 'sAuto'); set(CFG, 'silentPrint', 'sSilent');
  set(CFG, 'gstOn', 'sGst'); set(CFG, 'printQr', 'sQr'); set(CFG.label, 'size', 'sLabel'); set(CFG.label, 'showShop', 'sLabelShop');
  set(CFG.scaleLabel, 'on', 'slOn'); set(CFG.scaleLabel, 'prefix', 'slPrefix', x => digitsOnly(x).slice(0, 3) || '20'); set(CFG.scaleLabel, 'plu', 'slPlu', Number);
  set(CFG.scaleLabel, 'value', 'slVal'); set(CFG, 'scale', 'sScale'); set(CFG, 'baud', 'sBaud', Number);
  set(CFG.mail, 'to', 'mTo', x => x.trim()); set(CFG.mail, 'auto', 'mAuto'); set(CFG.mail, 'time', 'mTime', x => x || '21:00');
  set(CFG.mail.smtp, 'host', 'mHost', x => x.trim()); set(CFG.mail.smtp, 'port', 'mPort', x => Math.round(num(x)) || 0); set(CFG.mail.smtp, 'secure', 'mSec');
  set(CFG.mail.smtp, 'user', 'mUser', x => x.trim()); set(CFG.mail.smtp, 'pass', 'mPass'); set(CFG.mail.smtp, 'from', 'mFrom', x => x.trim());
  set(CFG, 'voice', 'sVoice'); set(CFG, 'sound', 'sSound');
  CFG.printer = CFG.printer || {}; set(CFG.printer, 'bill', 'sPrnBill'); set(CFG.printer, 'label', 'sPrnLabel');
  // PIN typed with a Gujarati / Hindi keyboard (૧૨૩૪ / १२३४) is the same PIN as 1234
  set(CFG, 'pin', 'sPin', x => digitsOnly(x)); set(CFG, 'dev', 'sDev', cleanDev);
  saveCfg(); if (CFG.pin) UNLOCKED = true;
  toast(t('saved'), 'ok'); render();
  return true;
}

/* ---------- backup / restore ---------- */
function backup() {
  const data = {};
  for (const c of COLS) data[c] = DB.raw(c).map(r => { const x = { ...r }; delete x._d; return x; });
  const settings = clone(CFG); settings.sync.key = ''; settings.mail.smtp.pass = '';
  download(`sukhameva-backup-${ymd(Date.now())}.json`, JSON.stringify({ app: 'sukhameva-pos', version: APP_VERSION, created: Date.now(), settings, data }), 'application/json');
  DB.setKV('lastBackup', Date.now());
  toast(t('backup_done'), 'ok');
  if (S.screen === 'settings') RENDER.settings();
}
function restore(file) {
  const rd = new FileReader();
  rd.onload = () => {
    let j; try { j = JSON.parse(rd.result); } catch (e) { return toast(t('bad_file'), 'err'); }
    if (!j || j.app !== 'sukhameva-pos' || !j.data) return toast(t('bad_file'), 'err');
    confirmBox(t('restore_confirm'), async () => {
      await DB.clearAll();
      for (const c of COLS) { DB.mem[c] = new Map(); for (const r of j.data[c] || []) { r._d = 1; DB.mem[c].set(r.id, r); DB.write(c, r); } }
      DB.ver++;
      const keepSync = CFG.sync, keepMail = CFG.mail.smtp.pass, keepPrn = CFG.printer; // this PC's own settings stay
      DB.kv = {}; DB.setKV('settings', Object.assign({}, j.settings || {}));
      loadCfg(); CFG.sync = keepSync; CFG.printer = keepPrn; if (!CFG.mail.smtp.pass) CFG.mail.smtp.pass = keepMail; saveCfg();
      DB.setKV('seeded', 1); DB.setKV('setupDone', 1); DB.setKV('syncRev', 0);
      clearSell(); // the open bill belonged to the old data
      toast(t('restored'), 'ok'); render();
    }, true, t('restore'));
  };
  rd.readAsText(file);
}

/* ---------- first-run setup wizard ---------- */
let W = null;
function startWizard() {
  W = { step: 0, lang: LANG, shop: CFG.shop === DEFAULT_CFG.shop ? '' : CFG.shop, phone: CFG.phone, upi: CFG.upi, paper: CFG.paper, sample: DB.all('products').length === 0 };
  drawWizard();
}
function drawWizard() {
  const s = W.step, steps = 4;
  const bodies = [
    () => `<h2 style="margin-bottom:6px">${t('wiz_lang')}</h2><p class="muted">${t('wiz_lang_help')}</p>
      <div class="choice">${[['en', 'English', 'Sell · Stock · Khata'], ['gu', 'ગુજરાતી', 'વેચાણ · સ્ટોક · ખાતું'], ['hi', 'हिन्दी', 'बिक्री · स्टॉक · खाता']].map(([k, n, s2]) =>
        `<button class="${W.lang === k ? 'on' : ''}" data-act="wizLang" data-l="${k}">${ic('languages')}<b>${n}</b><small>${s2}</small></button>`).join('')}</div>`,
    () => `<h2 style="margin-bottom:6px">${t('wiz_shop')}</h2><p class="muted">${t('wiz_shop_help')}</p><div class="form">
      ${fld(t('shop_name') + ' *', `<input id="wShop" value="${esc(W.shop)}" autofocus>`, 1)}
      ${fld(t('phone'), `<input id="wPhone" value="${esc(W.phone)}" inputmode="tel">`)}${fld(t('upi_id'), `<input id="wUpi" value="${esc(W.upi)}" placeholder="shop@upi">`, 0, t('optional'))}</div>`,
    () => `<h2 style="margin-bottom:6px">${t('wiz_printer')}</h2><p class="muted">${t('wiz_printer_help')}</p>
      <div class="choice">${[['58', '58 mm', t('small_printer')], ['80', '80 mm', t('big_printer')], ['A4', 'A4', t('normal_printer')], ['none', t('no_printer'), t('whatsapp_only')]].map(([k, n, s2]) =>
        `<button class="${W.paper === k ? 'on' : ''}" data-act="wizPaper" data-p="${k}">${ic(k === 'none' ? 'message-circle' : 'printer')}<b>${n}</b><small>${s2}</small></button>`).join('')}</div>
      ${DB.all('products').length === 0 ? `<label class="check" style="margin-top:16px"><input type="checkbox" id="wSample" ${W.sample ? 'checked' : ''}><span>${t('wiz_sample')}<small>${t('wiz_sample_help')}</small></span></label>` : ''}`,
    () => `<div class="center"><div class="big-ok">${ic('check')}</div><h2>${t('wiz_done')}</h2><p class="muted">${t('wiz_done_help')}</p>
      <div class="atiles" style="text-align:left;margin-top:16px">
        <div class="atile">${ic('shopping-cart')}${t('nav_sell')}<small>${t('wiz_tip_sell')}</small></div>
        <div class="atile">${ic('scan-barcode')}${t('barcode')}<small>${t('wiz_tip_scan')}</small></div>
        <div class="atile">${ic('book-open')}${t('nav_cust')}<small>${t('wiz_tip_khata')}</small></div>
        <div class="atile">${ic('download')}${t('backup')}<small>${t('wiz_tip_backup')}</small></div></div></div>`
  ];
  openModal(`<div class="dlg-h">${ic('sparkles', 'ic-lg')}<h2>${t('wiz_title')}</h2><button class="btn ghost sm" data-act="wizSkip">${t('skip')}</button></div>
    <div class="steps" style="padding:12px 20px 0">${new Array(steps).fill(0).map((_, i) => `<i class="${i <= s ? 'on' : ''}"></i>`).join('')}</div>
    <div class="dlg-b">${bodies[s]()}</div>
    <div class="dlg-f">${s > 0 && s < 3 ? `<button class="btn lg" data-act="wizBack">${ic('chevron-left')}${t('back')}</button>` : ''}<span class="grow"></span>
      <button class="btn primary lg" data-act="wizNext">${s === 3 ? ic('shopping-cart') + t('start_billing') : t('next') + ic('chevron-right')}</button></div>`, 'wiz');  MODAL_ON_CLOSE = () => { if (W) finishWizard(true); };
}
function wizRead() {
  if ($('#wShop')) { W.shop = $('#wShop').value.trim(); W.phone = $('#wPhone').value.trim(); W.upi = $('#wUpi').value.trim(); }
  if ($('#wSample')) W.sample = $('#wSample').checked;
}
function finishWizard(skip) {
  if (!skip) {
    CFG.shop = W.shop || CFG.shop; CFG.phone = W.phone; CFG.upi = W.upi;
    if (W.paper === 'none') { CFG.paper = '80'; CFG.autoPrint = false; } else CFG.paper = W.paper;
  }
  saveCfg();
  if ((skip || W.sample) && DB.all('products').length === 0) seedProducts();
  DB.setKV('setupDone', 1); W = null;
  if (modalOpen()) closeModal();
  render();
}

Object.assign(ACT, {
  setSec: el => { S.set = el.dataset.k; RENDER.settings(); },
  saveSettings: () => saveSettings(),
  backup: () => backup(),
  testPrint: () => printBill({ no: 'TEST', date: Date.now(), items: [{ nm: { en: 'Cashew (Kaju)', gu: 'કાજુ', hi: 'काजू' }, u: 'kg', q: 0.25, r: 900, a: 225, g: 5, tx: 10.71 }],
    sub: 225, disc: 0, round: 0, total: 225, pays: { cash: 225 }, paid: 225, due: 0, given: 0, mode: 'cash', custName: '', tax: CFG.gstOn ? 10.71 : 0 }),
  testVoice: () => { const keep = CFG.voice; CFG.voice = true; speak(t('say_total', { amt: '450' })); CFG.voice = keep; },
  saveSync: () => {
    CFG.sync = { url: $('#yUrl').value.trim().replace(/\/+$/, ''), shop: $('#yShop').value.trim().toLowerCase(), key: $('#yKey').value, auto: $('#yAuto').checked };
    if ($('#yDev')) CFG.dev = cleanDev($('#yDev').value);
    saveCfg(); toast(t('saved'), 'ok'); syncNow();
  },
  mailTest: () => {
    if (!saveSettings()) return;
    if (!CFG.mail.to) return toast(t('mail_setup'), 'err');
    queueMail({ to: CFG.mail.to, subject: `${CFG.shop} — test email`, text: 'Sukhameva POS test email. Reports will come like this.', html: `<p>Sukhameva POS test email.</p><p><b>${esc(CFG.shop)}</b></p>`, attachments: [] });
  },
  reseed: () => confirmBox(t('add_sample') + '?', () => { seedProducts(); render(); }),
  wipe: () => needPin(() => confirmBox(t('wipe_confirm'), () => confirmBox(t('wipe_confirm2'), async () => {
    await DB.clearAll(); for (const c of COLS) DB.mem[c] = new Map(); DB.kv = {}; DB.ver++;
    const lang = LANG; loadCfg(); CFG.lang = lang; saveCfg(); DB.setKV('seeded', 1); DB.setKV('setupDone', 1);
    clearSell(); toast(t('deleted')); render();
  }, true, t('delete_all')), true, t('delete_all'))),
  delMail: el => { DB.setKV('outbox', outbox().filter(x => x.id !== el.dataset.id)); RENDER.settings(); },
  sendOutbox: () => { if (!mailRoute()) return toast(t('no_mail_route'), 'err'); processOutbox(true).then(() => { if (S.screen === 'settings' && !modalOpen()) RENDER.settings(); }); },
  startWizard: () => startWizard(),
  wizLang: el => { W.lang = el.dataset.l; LANG = W.lang; CFG.lang = LANG; document.documentElement.lang = LANG; renderShell(); drawWizard(); },
  wizPaper: el => { wizRead(); W.paper = el.dataset.p; drawWizard(); },
  wizBack: () => { wizRead(); W.step = Math.max(0, W.step - 1); drawWizard(); },
  wizNext: () => {
    wizRead();
    if (W.step === 1 && !W.shop) { toast(t('name_required'), 'err'); return $('#wShop').focus(); }
    if (W.step === 3) return finishWizard(false);
    W.step++; drawWizard();
  },
  wizSkip: () => finishWizard(true)
});
