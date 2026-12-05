/* Sukhameva POS — online sync (optional) and email outbox.
 * Everything works offline; sync and emails simply wait and go when the internet / server is back. */
'use strict';

/* ---------- sync ---------- */
let syncTimer = null, syncing = false, syncErr = false;
const dirtyCount = () => COLS.reduce((a, c) => a + DB.raw(c).filter(r => r._d).length, 0);
function updateSyncStatus() {
  const b = $('#syncPill'); if (!b) return;
  const on = CFG.sync && CFG.sync.url && CFG.sync.shop, n = on ? dirtyCount() : 0, online = navigator.onLine !== false;
  const [cls, label, icon] = !on ? ['', t('sync_off'), online ? 'cloud' : 'cloud-off'] : !online ? ['pend', t('offline'), 'cloud-off']
    : syncErr ? ['err', t('sync_fail'), 'cloud-off'] : n ? ['pend', t('pending') + ' ' + n, 'cloud'] : ['ok', t('synced'), 'cloud'];
  b.innerHTML = `${syncing ? ic('refresh-cw', 'spin') : ic(icon)}<span class="dot ${cls}"></span><span class="lbl">${label}</span>`;
  b.title = label;
}
function scheduleSync() {
  if (!CFG.sync || !CFG.sync.url || CFG.sync.auto === false) return;
  clearTimeout(syncTimer); syncTimer = setTimeout(() => syncNow(true), 4000);
}
const apiUrl = (what) => { const base = CFG.sync.url.replace(/\/+$/, ''); return /\.php$/i.test(base) ? base.replace(/[^/]+\.php$/i, what + '.php') : base + '/api/' + what; };
/* two counters without their own device code print the same bill numbers: count such numbers */
const dupBills = () => { const seen = new Set(); let n = 0; for (const s of DB.all('sales')) { if (seen.has(s.no)) n++; else seen.add(s.no); } return n; };
/* sent in parts: a big shop (years of bills, or after a restore) never makes one huge request */
const SYNC_SIZE = { batch: 1000, page: 3000 }; // records sent / received per request
async function syncNow(silent) {
  const y = CFG.sync || {};
  if (!y.url || !y.shop) { if (!silent) { toast(t('sync_setup')); S.set = 'sync'; go('settings'); } return; }
  if (syncing) return;
  syncing = true; updateSyncStatus();
  try {
    let n = 0;
    for (let round = 0; round < 1000; round++) {
      const changes = [];
      pick: for (const c of COLS) for (const r of DB.raw(c)) if (r._d) { const x = { ...r }; delete x._d; changes.push({ c, r: x }); if (changes.length >= SYNC_SIZE.batch) break pick; }
      const res = await fetch(apiUrl('sync'), {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ shop: y.shop, key: y.key, since: DB.getKV('syncRev', 0), changes, max: SYNC_SIZE.page })
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok || !j.ok) throw new Error(j.error || ('HTTP ' + res.status));
      for (const { c, r } of changes) { const cur = DB.get(c, r.id); if (cur && cur._d && cur.updatedAt === r.updatedAt) { cur._d = 0; DB.write(c, cur); } }
      for (const { c, r } of j.changes || []) {
        if (!COLS.includes(c) || !r || !r.id) continue;
        const cur = DB.get(c, r.id);
        if (!cur || !cur._d || num(r.updatedAt) >= num(cur.updatedAt)) { r._d = 0; DB.put(c, r, true); n++; }
      }
      DB.setKV('syncRev', j.rev || 0);
      if (!j.more && changes.length < SYNC_SIZE.batch) break; // all sent and all received
    }
    DB.setKV('lastSync', Date.now());
    syncErr = false;
    if (!silent) { if (n && dupBills()) toast(t('dup_bills'), 'err'); else toast(t('synced') + (n ? ' (+' + n + ')' : ''), 'ok'); }
    if (n && !modalOpen()) render();
  } catch (e) {
    syncErr = true; console.warn('sync failed', e);
    if (!silent) toast(t('sync_fail') + ': ' + e.message, 'err');
  } finally {
    syncing = false; updateSyncStatus();
    if (S.screen === 'settings' && S.set === 'sync' && !modalOpen() && !silent) RENDER.settings();
  }
}

/* ---------- email outbox ----------
 * Desktop app: sends itself with the SMTP settings. Browser / mobile: asks the sync server to send.
 * Offline or failed: the mail waits in the outbox and is tried again every minute. */
const outbox = () => DB.getKV('outbox', []);
function mailRoute() {
  if (NATIVE.desktop && window.posDesktop.sendMail && CFG.mail.smtp.host) return 'desktop';
  if (CFG.sync.url && CFG.sync.shop) return 'server';
  return '';
}
async function sendMail(msg) {
  const route = mailRoute();
  if (route === 'desktop') return window.posDesktop.sendMail({ smtp: CFG.mail.smtp, msg });
  if (route === 'server') {
    const res = await fetch(apiUrl('email'), { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ shop: CFG.sync.shop, key: CFG.sync.key, msg }) });
    const j = await res.json().catch(() => ({}));
    if (!res.ok || !j.ok) throw new Error(j.error || 'HTTP ' + res.status);
    return true;
  }
  throw new Error('no_route');
}
function queueMail(msg, quiet) {
  if (!mailRoute()) { // nothing can send it: open the email app with the summary instead
    if (!quiet) {
      location.href = 'mailto:' + encodeURIComponent(msg.to || '') + '?subject=' + encodeURIComponent(msg.subject) + '&body=' + encodeURIComponent(msg.text || '');
      for (const a of msg.attachments || []) download(a.filename, a.content, a.contentType);
      toast(t('mail_app_opened'));
    }
    return;
  }
  const box = outbox(); box.push({ id: uid(), at: Date.now(), tries: 0, msg }); DB.setKV('outbox', box);
  if (!quiet) toast(t('mail_queued'));
  processOutbox(!quiet);
}
let mailing = false;
async function processOutbox(loud) {
  if (mailing) return;
  const box = outbox(); if (!box.length || navigator.onLine === false || !mailRoute()) return;
  mailing = true;
  try {
    for (const item of box.slice()) {
      if (!loud && item.next && Date.now() < item.next) continue; // failed before: wait a little longer each time
      try {
        await sendMail(item.msg);
        DB.setKV('outbox', outbox().filter(x => x.id !== item.id));
        if (loud) toast(t('mail_sent') + ' · ' + item.msg.to, 'ok');
      } catch (e) {
        const b = outbox(), x = b.find(y => y.id === item.id);
        if (x) { x.tries = (x.tries || 0) + 1; x.err = String(e.message || e).slice(0, 200); x.next = Date.now() + Math.min(60, 2 ** Math.min(x.tries, 6)) * 60000; DB.setKV('outbox', b); }
        if (loud) toast(t('mail_fail') + ': ' + (e.message || e), 'err');
      }
    }
  } finally { mailing = false; const n = $('#outboxN'); if (n) n.textContent = outbox().length; }
}
/* daily report: after the set time, once a day (if the PC was off, it is sent the next time the POS opens) */
function checkAutoMail() {
  const m = CFG.mail; if (!m.auto || !m.to || !mailRoute()) return; // nothing can send it yet: try again later
  const now = new Date(), [hh, mm] = (m.time || '21:00').split(':').map(Number);
  const at = new Date(now); at.setHours(hh || 0, mm || 0, 0, 0);
  const day = now >= at ? dayStart(now.getTime()) : addDays(dayStart(now.getTime()), -1);
  const last = DB.getKV('lastAutoMail', '');
  if (last && last >= ymd(day)) return;
  if (!last && now < at) return; // first day: wait for the time
  DB.setKV('lastAutoMail', ymd(day));
  queueMail(reportMail(day, addDays(day, 1)), true);
}
