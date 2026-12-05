/* Sync between two devices through the sync server (Node by default, PHP with BACKEND=php),
 * plus emailing a report through the server. Run: node tests/sync.test.js  |  BACKEND=php node tests/sync.test.js */
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const { OUT, APP_URL, checker, openApp, load } = require('./helpers');
const { startFakeSmtp, decodeMail } = require('./fake-smtp');
const { check, finish } = checker();
const PHP = process.env.BACKEND === 'php';
const DATA = OUT + 'srvdata-' + (PHP ? 'php' : 'node');
fs.rmSync(DATA, { recursive: true, force: true });

(async () => {
  console.log('BACKEND', PHP ? 'php' : 'node');
  const fake = await startFakeSmtp(2527, 'plain', 'srv@example.com', 'pw');
  const env = { ...process.env, SYNC_PASSWORD: 'secret1', DATA_DIR: DATA, SMTP_HOST: '127.0.0.1', SMTP_PORT: '2527', SMTP_SECURE: 'none', SMTP_USER: 'srv@example.com', SMTP_PASS: 'pw' };
  const srv = PHP
    ? spawn('php', ['-S', 'localhost:8099', 'router.php'], { cwd: path.join(__dirname, '..', 'server-php'), env })
    : spawn('node', [path.join(__dirname, '..', 'server', 'server.js')], { env: { ...env, PORT: '8099' } });
  let log = ''; srv.stdout.on('data', d => log += d); srv.stderr.on('data', d => log += d);
  await new Promise(r => setTimeout(r, 900));
  const browser = await chromium.launch();
  const errors = [];
  async function device(url) { const { page } = await openApp(browser); await load(page, url); return page; }
  const A = await device(APP_URL);
  const B = await device(PHP ? APP_URL : 'http://localhost:8099/');
  async function setup(p, url, key) {
    await p.click('#nav [data-s="settings"]'); await p.click('[data-act="setSec"][data-k="sync"]');
    await p.fill('#yUrl', url); await p.fill('#yShop', 'TestShop'); await p.fill('#yKey', key || 'secret1');
    await p.click('[data-act="saveSync"]');
    await p.waitForFunction(() => DB.getKV('lastSync', 0) > 0 || /fail/i.test(document.querySelector('#toast').textContent), null, { timeout: 8000 }).catch(() => {});
    return p.evaluate(() => ({ last: DB.getKV('lastSync', 0), pend: dirtyCount(), toast: document.querySelector('#toast').textContent }));
  }
  async function sale(p, pid, grams) {
    await p.click('#nav [data-s="sell"]');
    await p.click(`.tile[data-id="${pid}"]`); await p.click(`[data-act="npset"][data-v="${grams}"]`); await p.click('.dlg-f [data-act="npok"]');
    await p.click('[data-act="pay"][data-m="card"]'); await p.click('#payDone'); await p.click('#modalBox [data-act="close"]');
  }
  const wrong = await setup(A, 'http://localhost:8099', 'bad');
  check('wrong password refused', /Wrong password/.test(wrong.toast), wrong.toast);
  await sale(A, 'p_kaju', 500);
  const sa = await setup(A, 'http://localhost:8099'); check('device A synced', sa.last > 0 && sa.pend === 0, sa);
  const sb = await setup(B, PHP ? 'http://localhost:8099/api/sync.php' : 'http://localhost:8099/'); check('device B synced', sb.last > 0 && sb.pend === 0, sb);
  check('B got A\'s bill, no duplicate items', await B.evaluate(() => DB.all('sales').length) === 1 && await B.evaluate(() => DB.all('products').length) === 26);
  await sale(B, 'p_badam', 1000);
  await B.evaluate(() => { const p = DB.get('products', 'p_pista'); p.price = 1450; DB.put('products', p); });
  await B.evaluate(() => syncNow(true)); await B.waitForTimeout(500);
  await A.evaluate(() => syncNow(true)); await A.waitForTimeout(700);
  const as = await A.evaluate(() => DB.all('sales').map(s => s.no + ':' + s.total).sort());
  check('A got B\'s bill', JSON.stringify(as) === '["1:450","2:800"]', as);
  check('price change synced', await A.evaluate(() => DB.get('products', 'p_pista').price) === 1450);
  check('bill numbers continue', await A.evaluate(() => nextBillNo()) === '3');
  const st = await A.evaluate(() => { const m = stockMap(); return [m.p_kaju, m.p_badam]; });
  check('stock correct after sync', st[0] === 9.5 && st[1] === 9, st);
  await A.evaluate(() => { const s = DB.all('sales')[0]; DB.del('sales', s.id); return syncNow(true); }); await A.waitForTimeout(500);
  await B.evaluate(() => syncNow(true)); await B.waitForTimeout(500);
  check('cancelled bill synced', await B.evaluate(() => DB.all('sales').length) === 1);
  await A.evaluate(() => { DB.put('closings', { id: 'cl_test', day: ymd(Date.now()), dev: '', counted: 100, expected: 100, diff: 0, keep: 50 }); return syncNow(true); }); await A.waitForTimeout(400);
  await B.evaluate(() => syncNow(true)); await B.waitForTimeout(400);
  check('day close synced', await B.evaluate(() => DB.all('closings').length) === 1);
  check('status shows synced', /ok/.test(await A.getAttribute('#syncPill .dot', 'class')));
  // email through the server (browser has no SMTP of its own)
  await B.evaluate(() => { CFG.mail.to = 'owner@example.com'; saveCfg(); });
  await B.click('#nav [data-s="report"]'); await B.click('[data-act="mailReport"]'); await B.waitForTimeout(1200);
  check('report email sent through the server', fake.got.length === 1 && fake.got[0].to[0] === 'owner@example.com', fake.got.length);
  const d = fake.got[0] && decodeMail(fake.got[0].data);
  check('email has report text and Excel files', d && /Total sale/.test(d.text) && d.files.length === 2, d);
  check('outbox empty', await B.evaluate(() => outbox().length) === 0);
  const files = fs.readdirSync(DATA);
  check('server keeps a daily backup', fs.readdirSync(DATA + '/backups').length === 1, files);
  if (!PHP) {
    const r = await fetch('http://localhost:8099/../server/server.js'); check('cannot read server files (../)', r.status === 404);
    const r2 = await fetch('http://localhost:8099/%2e%2e/server/config.json'); check('cannot read config (%2e%2e)', r2.status === 404);
  } else {
    const r = await fetch('http://localhost:8099/config.php'); check('config.php hidden', r.status === 403);
    const p = await (await fetch('http://localhost:8099/api/ping')).json(); check('ping ok', p.ok === true);
  }
  if (!PHP) { // phone/tablet opening the POS from the server: works offline after the first visit
    const cached = await B.evaluate(async () => { await navigator.serviceWorker.ready; await new Promise(r => setTimeout(r, 800)); const k = await caches.keys(); const c = await caches.open(k[0]); return (await c.keys()).length; });
    check('offline cache has the whole POS (' + cached + ' files)', cached >= 35, cached);
    await B.context().setOffline(true);
    await B.reload(); await B.waitForSelector('.tile', { timeout: 8000 }).catch(() => {});
    check('POS opens with no internet', await B.locator('.tile').count() === 26);
    await B.context().setOffline(false);
  }
  // big shops: changes come in parts ("max" per answer, "more" = ask again), each record exactly once
  {
    const api = PHP ? 'http://localhost:8099/api/sync.php' : 'http://localhost:8099/api/sync';
    const call = body => fetch(api, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ shop: 'bigshop', key: 'secret1', ...body }) }).then(r => r.json());
    const changes = []; for (let i = 0; i < 25; i++) changes.push({ c: 'expenses', r: { id: 'e' + i, date: i, cat: 'tea', amt: i + 1, updatedAt: 1000 + i } });
    const up = await call({ since: 0, changes, max: 10 });
    check('server takes 25 changes in one request', up.ok && up.more === false && up.changes.length === 0, up);
    let since = 0, pages = 0; const got = [];
    for (;;) { const j = await call({ since, changes: [], max: 10 }); pages++; got.push(...j.changes.map(x => x.r.id)); since = j.rev; if (!j.more || pages > 10) break; }
    check('25 changes come back in 3 parts of ≤ 10, each once', pages === 3 && got.length === 25 && new Set(got).size === 25, { pages, n: got.length });
    const old = await call({ since: 0, changes: [] });
    check('old devices (no "max") still get everything at once', old.changes.length === 25 && !old.more);
    // a device with many unsent bills (e.g. after a restore) sends them in parts
    const n = await A.evaluate(async () => {
      for (let i = 0; i < 2300; i++) DB.put('expenses', { id: 'bulk' + i, date: Date.now(), cat: 'other', amt: 1, mode: 'bank', note: '' });
      await syncNow(true); return dirtyCount();
    });
    check('2300 unsent records go up in parts, nothing left', n === 0, n);
    await B.evaluate(() => { SYNC_SIZE.page = 400; return syncNow(true); }); // receive in parts too
    check('the other device receives all 2300 (in parts of 400)', await B.evaluate(() => DB.all('expenses').filter(e => e.id.startsWith('bulk')).length) === 2300);
  }
  errors.push(...A.errors, ...B.errors);
  await browser.close(); srv.kill(); fake.close();
  process.exit(finish(errors));
})().catch(e => { console.error('CRASH', e); process.exit(1); });
