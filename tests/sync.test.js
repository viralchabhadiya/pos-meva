const { chromium } = require('playwright');
const fs = require('fs');
const { spawn } = require('child_process');

const path = require('path'); const OUT = path.join(__dirname, 'out') + '/'; fs.mkdirSync(OUT, { recursive: true });
const DATA = OUT + 'srvdata'; fs.rmSync(DATA, { recursive: true, force: true });
(async () => {
  const PHP = process.env.BACKEND === 'php';
  console.log('BACKEND', PHP ? 'php' : 'node');
  const srv = PHP
    ? spawn('php', ['-S', 'localhost:8099', 'router.php'], { cwd: path.join(__dirname, '..', 'server-php'), env: { ...process.env, SYNC_PASSWORD: 'secret1', DATA_DIR: DATA } })
    : spawn('node', [path.join(__dirname, '..', 'server', 'server.js')], { env: { ...process.env, PORT: '8099', SYNC_PASSWORD: 'secret1', DATA_DIR: DATA } });
  let log = ''; srv.stdout.on('data', d => log += d); srv.stderr.on('data', d => log += d);
  await new Promise(r => setTimeout(r, 800));
  const browser = await chromium.launch();
  const errors = [];
  const fails = []; const check = (n, c) => { if (!c) { fails.push(n); console.log('  ✖ FAIL:', n); } };
  async function mk(url) {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 760 } });
    const p = await ctx.newPage();
    p.on('pageerror', e => errors.push(url + ' ' + e.message));
    await p.addInitScript(() => { window.print = () => {}; });
    await p.goto(url); await p.waitForSelector('.tile');
    return p;
  }
  const A = await mk('file://' + path.join(__dirname, '..', 'app', 'index.html'));
  const B = PHP ? await mk('file://' + path.join(__dirname, '..', 'app', 'index.html')) : await mk('http://localhost:8099/');
  async function setup(p, url) {
    await p.click('[data-act="go"][data-s="settings"]');
    await p.fill('#yUrl', url); await p.fill('#yShop', 'TestShop'); await p.fill('#yKey', 'secret1');
    await p.click('[data-act="saveSync"]');
    await p.waitForFunction(() => DB.getKV('lastSync', 0) > 0 || document.querySelector('.toast.err'), null, { timeout: 8000 });
    return p.evaluate(() => ({ last: DB.getKV('lastSync', 0), pend: dirtyCount(), toast: document.querySelector('#toast').textContent }));
  }
  async function sale(p, pid, grams) {
    await p.click('[data-act="go"][data-s="sell"]');
    await p.click(`.tile[data-id="${pid}"]`); await p.click(`[data-act="npset"][data-v="${grams}"]`); await p.click('[data-act="npok"]');
    await p.click('[data-act="pay"][data-m="card"]'); await p.click('[data-act="finish"]'); await p.click('#modalBox [data-act="close"]');
  }
  // wrong password first
  await A.click('[data-act="go"][data-s="settings"]');
  await A.fill('#yUrl', 'http://localhost:8099'); await A.fill('#yShop', 'testshop'); await A.fill('#yKey', 'bad');
  await A.click('[data-act="saveSync"]'); await A.waitForTimeout(800);
  const wt = await A.textContent('#toast'); console.log('wrong pw toast:', wt); check('wrong password refused', /Wrong password/.test(wt));
  await sale(A, 'p_kaju', 500);
  const sa = await setup(A, 'http://localhost:8099'); console.log('A setup', sa); check('A synced', sa.last > 0 && sa.pend === 0);
  const sb = await setup(B, PHP ? 'http://localhost:8099/api/sync.php' : 'http://localhost:8099/'); console.log('B setup', sb); check('B synced', sb.last > 0 && sb.pend === 0);
  const bs = await B.evaluate(() => DB.all('sales').length), bp = await B.evaluate(() => DB.all('products').length);
  console.log('B sales', bs, 'B products', bp); check('B got sale', bs === 1); check('no duplicate products', bp === 26);
  // B: sale + new customer + price change
  await sale(B, 'p_badam', 1000);
  await B.evaluate(() => { const p = DB.get('products', 'p_pista'); p.price = 1450; DB.put('products', p); });
  await B.evaluate(() => syncNow(true)); await B.waitForTimeout(500);
  await A.evaluate(() => syncNow(true)); await A.waitForTimeout(700);
  const as = await A.evaluate(() => DB.all('sales').map(s => s.no + ':' + s.total).sort()), pp = await A.evaluate(() => DB.get('products', 'p_pista').price);
  console.log('A sales', as, 'A pista price', pp); check('A got B sale', JSON.stringify(as) === '["1:450","2:800"]'); check('price change synced', pp === 1450);
  const nb = await A.evaluate(() => nextBillNo()); console.log('A bill nos next', nb); check('bill no continues', nb === '3');
  const st = await A.evaluate(() => { const m = stockMap(); return [m.p_kaju, m.p_badam]; }); console.log('A stock kaju/badam', st); check('stock after sync', st[0] === 9.5 && st[1] === 9);
  // cancel on A -> B
  await A.evaluate(() => { const s = DB.all('sales')[0]; DB.del('sales', s.id); return syncNow(true); }); await A.waitForTimeout(500);
  await B.evaluate(() => syncNow(true)); await B.waitForTimeout(500);
  const ba = await B.evaluate(() => DB.all('sales').length); console.log('B active sales after cancel', ba); check('cancel synced', ba === 1);
  const d1 = await A.getAttribute('#syncBtn .dot', 'class'), d2 = await B.getAttribute('#syncBtn .dot', 'class');
  console.log('sync dots', d1, d2); check('green dots', d1 === 'dot ok' && d2 === 'dot ok');
  const files = fs.readdirSync(DATA); console.log('server files', files, fs.readdirSync(DATA + '/backups'));
  if (!PHP) {
    const d = JSON.parse(fs.readFileSync(DATA + '/testshop.json')); console.log('server rev', d.rev, Object.keys(d.cols).map(c => c + ':' + Object.keys(d.cols[c]).length).join(' '));
    const r = await fetch('http://localhost:8099/../server/server.js'); console.log('traversal status', r.status); check('traversal blocked', r.status === 404);
    const r2 = await fetch('http://localhost:8099/%2e%2e/server/config.json'); console.log('traversal2 status', r2.status); check('traversal2 blocked', r2.status === 404);
  } else {
    const r = await fetch('http://localhost:8099/config.php'); console.log('config.php status', r.status); check('config.php hidden', r.status === 403);
    const p = await (await fetch('http://localhost:8099/api/ping')).json(); check('php ping', p.ok === true);
  }
  check('server backup made', fs.readdirSync(DATA + '/backups').length === 1);
  console.log('ERRORS', errors);
  await browser.close(); srv.kill();
  check('no page errors', errors.length === 0);
  console.log(fails.length ? `\nRESULT: FAIL (${fails.length}) ` + fails.join(', ') : '\nRESULT: PASS');
  process.exit(fails.length ? 1 : 0);
})().catch(e => { console.error('FAIL', e); process.exit(1); });
