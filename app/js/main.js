/* Sukhameva POS — start up. */
'use strict';

const APP_VERSION = '2.0.0';
Object.assign(ACT, { syncNow: () => syncNow() });

async function start() {
  try { await DB.open(); await DB.load(); }
  catch (e) {
    $('#main').innerHTML = `<div class="empty">${esc(e.message)}<br><br>Please open this app in Google Chrome or Microsoft Edge.</div>`;
    return;
  }
  loadCfg();
  LANG = I18N[CFG.lang] ? CFG.lang : 'en';
  document.documentElement.lang = LANG;
  // older versions: already set up if there is data
  if (!DB.getKV('setupDone', 0) && (DB.all('sales').length || DB.getKV('seeded', 0))) DB.setKV('setupDone', 1);
  saveCfg();
  const open = DB.getKV('cart', null); // bill that was open when the app closed
  if (open && open.cart && open.cart.length) { S.cart = open.cart; S.cust = open.cust || ''; S.disc = open.disc || 0; S.discPct = !!open.discPct; }
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  render();
  if (!DB.getKV('setupDone', 0)) startWizard();
  setInterval(() => {
    const c = $('#clock'); if (c) c.textContent = fmtTime(Date.now());
    if (CFG.sync.url && CFG.sync.auto !== false && navigator.onLine) syncNow(true);
    processOutbox(); checkAutoMail();
  }, 60000);
  window.addEventListener('online', () => { updateSyncStatus(); scheduleSync(); processOutbox(); });
  window.addEventListener('offline', updateSyncStatus);
  if (CFG.sync.url && CFG.sync.auto !== false) setTimeout(() => syncNow(true), 1500);
  setTimeout(() => { processOutbox(); checkAutoMail(); }, 3000);
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
  if (window.speechSynthesis) speechSynthesis.getVoices(); // load voices early
}
start();
