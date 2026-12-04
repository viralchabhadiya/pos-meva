/* End-to-end test of a full shop day in the web POS (opened as a file, like on the shop PC).
 * Run: node tests/e2e.test.js   → ends with "RESULT: PASS" (exit 0) or "RESULT: FAIL" (exit 1). */
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const OUT = path.join(__dirname, 'out') + '/'; fs.mkdirSync(OUT, { recursive: true });
const URL_ = 'file://' + path.resolve(__dirname, '..', 'app', 'index.html');

const fails = [];
let n = 0;
function check(name, cond, info) {
  n++;
  if (cond) console.log('  ✔', name);
  else { fails.push(name); console.log('  ✖ FAIL:', name, info !== undefined ? '→ ' + JSON.stringify(info) : ''); }
}
const txt = s => String(s || '').replace(/\s+/g, ' ').trim();
const nos = s => String(s || '').replace(/\s+/g, '');

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 }, acceptDownloads: true });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  await page.addInitScript(() => { window.print = () => { window.__printed = (window.__printed || 0) + 1; }; window.open = u => { window.__opened = u; }; });
  await page.goto(URL_);
  await page.waitForSelector('.tile');
  const click = s => page.locator(s).first().click();
  const ev = f => page.evaluate(f);
  const closeModal = () => click('#modalBox [data-act="close"]');

  console.log('\n— Sell');
  check('26 sample items shown', await page.locator('.tile').count() === 26);
  await page.screenshot({ path: OUT + '1-sell.png' });
  await click('.tile[data-id="p_kaju"]');
  await click('[data-act="npset"][data-v="250"]');
  check('250 g kaju = ₹225', txt(await page.textContent('#nph')) === '250 g = ₹225');
  await click('[data-act="npok"]');
  await click('.tile[data-id="p_badam"]');
  await click('[data-act="qmode"][data-m="a"]');
  await page.keyboard.type('200');
  check('₹200 badam = 250 g', txt(await page.textContent('#nph')) === '250 g = ₹200');
  await page.keyboard.press('Enter');
  await click('.tile[data-id="p_kajupack250"]');
  await click('[data-act="npset"][data-v="2"]');
  await click('[data-act="npok"]');
  check('3 lines in cart', await page.locator('.line').count() === 3);
  check('total ₹905', nos(await page.textContent('.tot .r.big')) === 'Total₹905');
  // edit a line: kaju 250 g -> 500 g
  await click('[data-act="editLine"][data-i="0"]');
  await click('[data-act="npset"][data-v="500"]'); await click('[data-act="npok"]');
  check('edit line → total ₹1,130', nos(await page.textContent('.tot .r.big')) === 'Total₹1,130');
  await click('[data-act="editLine"][data-i="0"]');
  await click('[data-act="npset"][data-v="250"]'); await click('[data-act="npok"]');
  // discount 5 rupees
  await click('[data-act="disc"]'); await page.keyboard.type('5'); await page.keyboard.press('Enter');
  check('discount ₹5 → total ₹900', nos(await page.textContent('.tot .r.big')) === 'Total₹900');
  await click('[data-act="disc"]'); await click('[data-act="nk"][data-k="C"]'); await page.keyboard.press('Enter');
  // search + Enter
  await page.fill('#search', 'chia'); await page.press('#search', 'Enter');
  check('search + Enter opens item', /Chia/.test(await page.textContent('#modalBox h2')));
  await closeModal(); await page.fill('#search', ''); await page.dispatchEvent('#search', 'input');
  // pay cash 1000
  await click('[data-act="pay"][data-m="cash"]');
  await page.keyboard.type('1000');
  check('give back ₹95', /Give back: ₹95/.test(await page.textContent('#nph')));
  await click('.modal [data-act="npok"].btn');
  await page.waitForSelector('.done');
  check('bill #1 saved', /Bill saved #1/.test(await page.textContent('#modalBox')));
  await page.screenshot({ path: OUT + '2-done.png' });
  await click('[data-act="printBill"]'); await page.waitForTimeout(150);
  check('print called', await ev(() => window.__printed) === 1);
  await closeModal();
  check('cart empty after save', await page.locator('.line').count() === 0);

  console.log('\n— Udhaar');
  await click('.tile[data-id="p_pista"]');
  await click('[data-act="npset"][data-v="500"]'); await click('[data-act="npok"]');
  await click('[data-act="pay"][data-m="credit"]');
  check('udhaar asks for customer', await page.isVisible('#ncName'));
  await page.fill('#ncName', 'Ramesh Bhai'); await page.fill('#ncPhone', '9876543210');
  await click('[data-act="quickAddCust"]');
  await page.keyboard.type('200');
  check('udhaar hint ₹500', /Udhaar: ₹500/.test(await page.textContent('#nph')));
  await click('.modal [data-act="npok"].btn');
  await page.waitForSelector('.done');
  check('bill #2 with udhaar ₹500', /Bill saved #2.*Udhaar: ₹500/.test(txt(await page.textContent('#modalBox'))));
  await closeModal();

  console.log('\n— Wholesale + udhaar limit');
  await ev(() => { const c = DB.all('customers')[0]; c.type = 'wholesale'; c.limit = 600; DB.put('customers', c);
    const p = DB.get('products', 'p_badam'); p.wprice = 700; DB.put('products', p); });
  await click('.tile[data-id="p_badam"]'); await click('[data-act="npset"][data-v="1000"]'); await click('[data-act="npok"]');
  check('retail rate first (₹800)', nos(await page.textContent('.tot .r.big')) === 'Total₹800');
  await click('[data-act="pickCust"]'); await click('[data-act="setCust"][data-id]:not([data-id=""])');
  check('wholesale rate applied (₹700)', nos(await page.textContent('.tot .r.big')) === 'Total₹700');
  await click('[data-act="pay"][data-m="credit"]'); await page.keyboard.press('Enter');
  check('limit warning shown', /limit/.test(await page.textContent('#modalBox')));
  await click('#modalBox [data-act="close"]');
  await click('[data-act="clearCart"]'); await click('[data-act="confirmYes"]');
  check('cart cleared', await page.locator('.line').count() === 0);

  console.log('\n— Bills');
  await click('[data-act="go"][data-s="bills"]');
  check('2 bills today', await page.locator('#main table tr').count() - 1 === 2);
  await page.screenshot({ path: OUT + '3-bills.png' });
  await click('[data-act="viewBill"]');
  check('bill preview shows shop', /My Dry Fruit Shop/.test(await page.textContent('#modalBox .prev')));
  await closeModal();

  console.log('\n— Stock');
  await click('[data-act="go"][data-s="stock"]');
  const stock = () => ev(() => stockMap());
  let sm = await stock();
  check('kaju 10 − 0.25 − 2 packs×0.25 = 9.25 kg', sm.p_kaju === 9.25, sm.p_kaju);
  await click('[data-act="stockIn"][data-id="p_kaju"]');
  await page.keyboard.type('5');
  await page.fill('#smSup', 'Mandi Traders'); await page.fill('#smPaid', '1000'); const expDay = new Date(Date.now() + 10 * 864e5); const expStr = expDay.getFullYear() + '-' + String(expDay.getMonth() + 1).padStart(2, '0') + '-' + String(expDay.getDate()).padStart(2, '0');
  await page.fill('#smExp', expStr);
  await click('.modal [data-act="npok"].btn');
  await click('[data-act="stockOut"][data-id="p_badam"]');
  await click('[data-act="wReason"][data-r="pest"]');
  await page.keyboard.type('0.5');
  await click('.modal [data-act="npok"].btn');
  sm = await stock();
  check('maal aaya +5 kg → 14.25', sm.p_kaju === 14.25, sm.p_kaju);
  check('wastage −0.5 kg badam → 9.25', sm.p_badam === 9.25, sm.p_badam);
  check('expiry banner', /Expiry near: Cashew \(Kaju\)/.test(txt(await page.locator('.banner').first().textContent())));
  await click('[data-act="suppliers"]');
  check('supplier pending ₹2,800', /MandiTraders₹3,800₹1,000₹2,800/.test(nos(await page.textContent('#modalBox table'))));
  await closeModal();
  await click('[data-act="editProd"][data-id=""]');
  await page.fill('#pfEn', 'Diwali Box'); await page.fill('#pfPrice', '799'); await page.fill('#pfCost', '60');
  await click('[data-act="comboAdd"]'); await click('[data-act="comboAdd"]');
  const rows = page.locator('#comboRows .crow');
  await rows.nth(0).locator('select').selectOption('p_kaju'); await rows.nth(0).locator('input').fill('200');
  await rows.nth(1).locator('select').selectOption('p_badam'); await rows.nth(1).locator('input').fill('200');
  await page.screenshot({ path: OUT + '4-pack-form.png' });
  await click('[data-act="saveProd"]');
  const drow = txt(await page.locator('tr', { hasText: 'Diwali Box' }).first().textContent());
  check('gift box can make 46, cost ₹348', /Can make: 46/.test(drow) && /₹348/.test(drow), drow);
  // stock correction by hand
  await click('[data-act="editProd"][data-id="p_akhrot"]');
  await page.fill('#pfStock', '7.5'); await click('[data-act="saveProd"]');
  check('stock set by hand 7.5', (await stock()).p_akhrot === 7.5);
  await page.screenshot({ path: OUT + '5-stock.png', fullPage: true });

  console.log('\n— Khata');
  await click('[data-act="go"][data-s="cust"]');
  check('Ramesh udhaar ₹500', /Ramesh Bhai.*₹500/.test(txt(await page.textContent('#main table'))));
  await click('[data-act="recvPay"]');
  await page.keyboard.type('300');
  await click('.modal [data-act="npok"].btn');
  check('balance now ₹200', await ev(() => balances()[DB.all('customers')[0].id]) === 200);
  await click('[data-act="custLedger"]');
  await page.screenshot({ path: OUT + '6-ledger.png' });
  await click('[data-act="waRemind"]');
  check('WhatsApp reminder link', /wa\.me\/919876543210\?text=Namaste%20Ramesh/.test(await ev(() => window.__opened || '')));
  await closeModal();

  console.log('\n— Expense');
  await click('[data-act="go"][data-s="exp"]');
  await click('[data-act="addExp"][data-k="tea"]');
  await page.keyboard.type('50'); await page.keyboard.press('Enter');
  check('expense ₹50 listed', /Tea \/ Snacks.*₹50/.test(txt(await page.textContent('#main table'))));

  console.log('\n— Report');
  await click('[data-act="go"][data-s="report"]');
  const R = await ev(() => { const [f, t] = repRange(); const r = calcReport(f, t); return { total: r.total, drawer: r.drawer, cost: Math.round(r.cost), waste: r.waste, net: Math.round(r.net) }; });
  check('total sale ₹1,605', R.total === 1605, R);
  check('cash in drawer ₹1,355 (905 + 200 + 300 − 50)', R.drawer === 1355, R);
  check('wastage loss 0.5 kg × ₹680 = ₹340', R.waste === 340, R);
  check('profit = 1605 − 1340 − 50 − 340 = −125', R.net === -125, R);
  check('negative money shown as -₹125', /Profit -₹125/.test(txt(await page.textContent('#main'))));
  await page.screenshot({ path: OUT + '7-report.png', fullPage: true });
  const [csv] = await Promise.all([page.waitForEvent('download'), click('[data-act="csvSales"]')]);
  await csv.saveAs(OUT + 'bills.csv');
  const csvTxt = fs.readFileSync(OUT + 'bills.csv', 'utf8');
  check('Excel CSV has 2 bills', csvTxt.trim().split('\n').length === 3, csvTxt.slice(0, 120));

  console.log('\n— Cancel bill');
  await click('[data-act="go"][data-s="bills"]');
  await click('[data-act="viewBill"]');
  await click('[data-act="cancelBill"]'); await click('[data-act="confirmYes"]');
  check('cancelled bill removed from sale', await ev(() => DB.all('sales').length) === 1);
  check('stock returned after cancel', (await stock()).p_pista === 10);

  console.log('\n— Languages');
  for (const l of ['gu', 'hi']) {
    await click(`[data-act="lang"][data-l="${l}"]`);
    await click('[data-act="go"][data-s="sell"]');
    await page.screenshot({ path: OUT + `8-sell-${l}.png` });
  }
  check('Gujarati/Hindi switch (हि text visible)', /बिक्री/.test(await page.textContent('#nav')));
  await click('[data-act="lang"][data-l="en"]');

  console.log('\n— Settings + PIN');
  await click('[data-act="go"][data-s="settings"]');
  await page.fill('#sShop', 'Shree Sukhameva Bhandar'); await page.fill('#sUpi', 'shop@okaxis'); await page.fill('#sPin', '1234');
  await page.check('#sGst');
  await click('[data-act="saveSettings"]');
  check('shop name saved', (await page.textContent('#shopName')) === 'Shree Sukhameva Bhandar');
  await click('[data-act="lock"]');
  await click('[data-act="go"][data-s="report"]');
  check('report asks PIN', await page.isVisible('#npv'));
  await page.keyboard.type('1111'); await page.keyboard.press('Enter');
  check('wrong PIN refused', /Wrong PIN/.test(await page.textContent('#toast')));
  await page.keyboard.press('Escape');
  await click('[data-act="go"][data-s="report"]');
  await page.keyboard.type('1234'); await page.keyboard.press('Enter');
  check('right PIN opens report', await page.isVisible('text=How profit is counted'));

  console.log('\n— UPI');
  await click('[data-act="go"][data-s="sell"]');
  await click('.tile[data-id="p_khajur"]'); await click('[data-act="npset"][data-v="1000"]'); await click('[data-act="npok"]');
  await click('[data-act="pay"][data-m="upi"]');
  check('UPI QR shown', await page.locator('.qrbox svg').count() === 1);
  await page.screenshot({ path: OUT + '9-upi.png' });
  await click('[data-act="finish"]');
  await closeModal();
  const last = await ev(() => DB.all('sales').sort((a, b) => b.date - a.date)[0]);
  check('UPI bill with GST ₹14.29', last.mode === 'upi' && last.tax === 14.29, last.tax);

  console.log('\n— Backup / restore / reload');
  await click('[data-act="go"][data-s="settings"]');
  const [dl] = await Promise.all([page.waitForEvent('download'), click('[data-act="backup"]')]);
  await dl.saveAs(OUT + 'backup.json');
  const bk = JSON.parse(fs.readFileSync(OUT + 'backup.json', 'utf8'));
  check('backup has 3 sales (1 cancelled) and 27 items', bk.data.sales.length === 3 && bk.data.products.length === 27);
  check('backup has no sync password', bk.settings.sync.key === '');
  await page.reload(); await page.waitForSelector('.tile');
  check('data kept after reload', await ev(() => DB.all('sales').length) === 2);
  // wipe then restore
  await ev(() => { UNLOCKED = true; });
  await click('[data-act="go"][data-s="settings"]');
  await click('[data-act="wipe"]'); await click('[data-act="confirmYes"]'); await click('[data-act="confirmYes"]');
  await page.waitForTimeout(300);
  check('wipe removed data', await ev(() => DB.all('sales').length + DB.all('products').length) === 0);
  await click('[data-act="go"][data-s="settings"]');
  await page.setInputFiles('#restoreFile', OUT + 'backup.json');
  await click('[data-act="confirmYes"]'); await page.waitForTimeout(400);
  check('restore brings back bills & items', await ev(() => DB.all('sales').length === 2 && DB.all('products').length === 27));
  await page.reload(); await page.waitForSelector('.tile');
  check('restored data survives reload', await ev(() => DB.all('sales').length) === 2);

  console.log('\n— Receipt');
  await ev(() => { const s = DB.all('sales').sort((a, b) => b.date - a.date)[0]; document.body.insertAdjacentHTML('beforeend', '<div id="rp" style="position:fixed;top:0;left:0;background:#fff;z-index:999;width:300px;padding:6px">' + billHtml(s) + '</div>'); });
  await page.locator('#rp').screenshot({ path: OUT + '10-receipt.png' });
  check('receipt shows CGST/SGST', /CGST 2.5% \+ SGST 2.5%/.test(await page.textContent('#rp')));

  console.log('\n— Mobile size');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => document.getElementById('rp').remove());
  await click('[data-act="go"][data-s="sell"]');
  const navH = await page.evaluate(() => document.getElementById('top').offsetHeight);
  check('top bar compact on phone (< 160px)', navH < 160, navH);
  await page.screenshot({ path: OUT + '11-mobile.png' });

  check('no JavaScript errors', errors.length === 0, errors);
  await browser.close();
  console.log(fails.length ? `\nRESULT: FAIL — ${fails.length} of ${n}: ${fails.join(', ')}` : `\nRESULT: PASS — ${n} checks`);
  process.exit(fails.length ? 1 : 0);
})().catch(e => { console.error('CRASH', e); process.exit(1); });
