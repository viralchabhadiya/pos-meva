/* Sukhameva POS — start up. */
'use strict';

const APP_VERSION = '2.1.0';
Object.assign(ACT, { syncNow: () => syncNow() });

/* ---------- one POS window at a time ----------
 * Two windows (or tabs) on one PC would each keep their own copy of the data in memory: same bill numbers,
 * wrong stock, settings overwritten. The open window keeps a small "I am open" mark fresh; another window waits. */
const TAB = { id: uid(), key: 'sukhameva-pos-open', lost: false, timer: null };
function tabMark() { try { return JSON.parse(localStorage.getItem(TAB.key) || 'null'); } catch (e) { return null; } }
function otherWindow() { const m = tabMark(); return !!(m && m.id !== TAB.id && Date.now() - m.t < 6000); }
function holdTab() { try { localStorage.setItem(TAB.key, JSON.stringify({ id: TAB.id, t: Date.now() })); } catch (e) { /* no storage: run anyway */ } }
function tabScreen(onTake) {
  const tri = k => ['en', 'gu', 'hi'].map(l => `<div lang="${l}">${esc(I18N[l][k])}</div>`).join('');
  let el = $('#lockscreen');
  if (!el) { el = document.createElement('div'); el.id = 'lockscreen'; el.className = 'lockscreen'; document.body.appendChild(el); }
  el.innerHTML = `<div class="box">${ic('monitor', 'ic-xl')}<h2>${tri('other_window')}</h2><button class="btn primary xl" id="useHere">${ic('check')}${esc(I18N.en.use_here)} · ${esc(I18N.gu.use_here)} · ${esc(I18N.hi.use_here)}</button></div>`;
  $('#useHere').onclick = onTake;
}
function watchTab() {
  holdTab();
  TAB.timer = setInterval(holdTab, 2000);
  window.addEventListener('storage', e => {
    if (e.key !== TAB.key || TAB.lost) return;
    const m = tabMark();
    if (m && m.id !== TAB.id) { // another window took over: stop here, keep nothing in memory
      TAB.lost = true; clearInterval(TAB.timer); if (modalOpen()) closeModal();
      tabScreen(() => { try { sessionStorage.setItem('posTake', '1'); } catch (x) { /* ignore */ } location.reload(); });
    }
  });
  window.addEventListener('pagehide', () => { const m = tabMark(); if (m && m.id === TAB.id) try { localStorage.removeItem(TAB.key); } catch (e) { /* ignore */ } });
}

async function start() {
  let take = false;
  try { take = sessionStorage.getItem('posTake') === '1'; sessionStorage.removeItem('posTake'); } catch (e) { /* ignore */ }
  if (!take && otherWindow()) { // wait until the other window closes, or "use here"
    const wait = setInterval(() => { if (!otherWindow()) { clearInterval(wait); const el = $('#lockscreen'); if (el) el.remove(); start(); } }, 2000);
    tabScreen(() => { clearInterval(wait); try { sessionStorage.setItem('posTake', '1'); } catch (x) { /* ignore */ } location.reload(); });
    return;
  }
  watchTab();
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
    if (TAB.lost) return;
    const c = $('#clock'); if (c) c.textContent = fmtTime(Date.now());
    if (CFG.sync.url && CFG.sync.auto !== false && navigator.onLine) syncNow(true);
    processOutbox(); checkAutoMail();
  }, 60000);
  window.addEventListener('online', () => { if (TAB.lost) return; updateSyncStatus(); scheduleSync(); processOutbox(); });
  window.addEventListener('offline', updateSyncStatus);
  if (CFG.sync.url && CFG.sync.auto !== false) setTimeout(() => syncNow(true), 1500);
  setTimeout(() => { if (!TAB.lost) { processOutbox(); checkAutoMail(); } }, 3000);
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
  if (window.speechSynthesis) speechSynthesis.getVoices(); // load voices early
}
start();
