const { chromium } = require('playwright');
const fs = require('fs');
const { spawn } = require('child_process');

const path = require('path'); const OUT = path.join(__dirname, 'out') + '/'; fs.mkdirSync(OUT, { recursive: true });
const DATA = OUT + 'srvdata'; fs.rmSync(DATA, { recursive: true, force: true });
(async () => {
  const srv = spawn('node', [path.join(__dirname, '..', 'server', 'server.js')], { env: { ...process.env, PORT: '8099', SYNC_PASSWORD: 'secret1', DATA_DIR: DATA } });
  let log = ''; srv.stdout.on('data', d => log += d); srv.stderr.on('data', d => log += d);
  await new Promise(r => setTimeout(r, 800));
  const browser = await chromium.launch();
  const errors = [];
  async function mk(url) {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 760 } });
    const p = await ctx.newPage();
    p.on('pageerror', e => errors.push(url + ' ' + e.message));
    await p.addInitScript(() => { window.print = () => {}; });
    await p.goto(url); await p.waitForSelector('.tile');
    return p;
  }
  const A = await mk('file://' + path.join(__dirname, '..', 'app', 'index.html'));
  const B = await mk('http://localhost:8099/');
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
  console.log('wrong pw toast:', await A.textContent('#toast'));
  await sale(A, 'p_kaju', 500);
  console.log('A setup', await setup(A, 'http://localhost:8099'));
  console.log('B setup', await setup(B, 'http://localhost:8099/'));
  console.log('B sales', await B.evaluate(() => DB.all('sales').length), 'B products', await B.evaluate(() => DB.all('products').length));
  // B: sale + new customer + price change
  await sale(B, 'p_badam', 1000);
  await B.evaluate(() => { const p = DB.get('products', 'p_pista'); p.price = 1450; DB.put('products', p); });
  await B.evaluate(() => syncNow(true)); await B.waitForTimeout(500);
  await A.evaluate(() => syncNow(true)); await A.waitForTimeout(700);
  console.log('A sales', await A.evaluate(() => DB.all('sales').map(s => s.no + ':' + s.total)), 'A pista price', await A.evaluate(() => DB.get('products', 'p_pista').price));
  console.log('A bill nos next', await A.evaluate(() => nextBillNo()));
  console.log('A stock kaju/badam', await A.evaluate(() => { const m = stockMap(); return [m.p_kaju, m.p_badam]; }));
  // cancel on A -> B
  await A.evaluate(() => { const s = DB.all('sales')[0]; DB.del('sales', s.id); return syncNow(true); }); await A.waitForTimeout(500);
  await B.evaluate(() => syncNow(true)); await B.waitForTimeout(500);
  console.log('B active sales after cancel', await B.evaluate(() => DB.all('sales').length));
  console.log('sync dots', await A.getAttribute('#syncBtn .dot', 'class'), await B.getAttribute('#syncBtn .dot', 'class'));
  const files = fs.readdirSync(DATA); console.log('server files', files, fs.readdirSync(DATA + '/backups'));
  const d = JSON.parse(fs.readFileSync(DATA + '/testshop.json')); console.log('server rev', d.rev, Object.keys(d.cols).map(c => c + ':' + Object.keys(d.cols[c]).length).join(' '));
  // static traversal check
  const r = await fetch('http://localhost:8099/../server/server.js'); console.log('traversal status', r.status);
  const r2 = await fetch('http://localhost:8099/%2e%2e/server/config.json'); console.log('traversal2 status', r2.status);
  console.log('ERRORS', errors);
  await browser.close(); srv.kill();
  console.log(log.split('\n').slice(0, 14).join('\n'));
})().catch(e => { console.error('FAIL', e); process.exit(1); });
