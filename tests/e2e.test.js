const { chromium } = require('playwright');
const path = require('path');
const OUT = path.join(__dirname, 'out') + '/'; require('fs').mkdirSync(OUT, { recursive: true });
const URL_ = 'file://' + path.resolve(__dirname, '..', 'app', 'index.html');
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  page.on('dialog', d => d.dismiss());
  await page.addInitScript(() => { window.print = () => { window.__printed = (window.__printed || 0) + 1; }; window.open = (u) => { window.__opened = u; }; });
  await page.goto(URL_);
  await page.waitForSelector('.tile');
  console.log('tiles', await page.locator('.tile').count());
  await page.screenshot({ path: OUT + '1-sell.png' });
  const click = s => page.locator(s).first().click();
  // add kaju 250g by weight
  await click('.tile[data-id="p_kaju"]');
  await click('[data-act="npset"][data-v="250"]');
  console.log('calc', await page.textContent('#nph'));
  await page.screenshot({ path: OUT + '2-qty.png' });
  await click('[data-act="npok"]');
  // add badam by amount ₹200
  await click('.tile[data-id="p_badam"]');
  await click('[data-act="qmode"][data-m="a"]');
  await page.keyboard.type('200');
  console.log('calc2', await page.textContent('#nph'));
  await page.keyboard.press('Enter');
  // gift pack (combo)
  await click('.tile[data-id="p_kajupack250"]');
  await click('[data-act="npset"][data-v="2"]');
  await click('[data-act="npok"]');
  console.log('cart lines', await page.locator('.line').count(), 'total', await page.textContent('.tot .r.big'));
  await page.screenshot({ path: OUT + '3-cart.png' });
  // pay cash 1000
  await click('[data-act="pay"][data-m="cash"]');
  await page.keyboard.type('1000');
  console.log('hint', await page.textContent('#nph'));
  await click('.modal [data-act="npok"].btn');
  await page.waitForSelector('.done');
  console.log('done', (await page.textContent('#modalBox')).replace(/\s+/g, ' ').slice(0, 120));
  await page.screenshot({ path: OUT + '4-done.png' });
  await click('[data-act="printBill"]');
  console.log('printed', await page.evaluate(() => window.__printed));
  await click('#modalBox [data-act="close"]');

  // udhaar sale with new customer
  await click('.tile[data-id="p_pista"]');
  await click('[data-act="npset"][data-v="500"]'); await click('[data-act="npok"]');
  await click('[data-act="pay"][data-m="credit"]');
  await page.fill('#ncName', 'Ramesh Bhai'); await page.fill('#ncPhone', '9876543210');
  await click('[data-act="quickAddCust"]');
  await page.keyboard.type('200');
  console.log('credit hint', await page.textContent('#nph'));
  await click('.modal [data-act="npok"].btn');
  await page.waitForSelector('.done');
  console.log('credit done', (await page.textContent('#modalBox')).replace(/\s+/g, ' ').slice(0, 140));
  await click('#modalBox [data-act="close"]');

  // bills screen
  await click('[data-act="go"][data-s="bills"]');
  console.log('bills rows', await page.locator('#main table tr').count() - 1);
  await page.screenshot({ path: OUT + '5-bills.png' });
  await click('[data-act="viewBill"]');
  await page.screenshot({ path: OUT + '5b-billview.png' });
  await click('#modalBox [data-act="close"]');

  // stock
  await click('[data-act="go"][data-s="stock"]');
  const kajuRow = await page.locator('tr', { hasText: 'Cashew (Kaju)' }).first().textContent();
  console.log('kaju row', kajuRow.replace(/\s+/g, ' '));
  await click('[data-act="stockIn"][data-id="p_kaju"]');
  await page.keyboard.type('5');
  await page.fill('#smSup', 'Mandi Traders'); await page.fill('#smPaid', '1000'); await page.fill('#smExp', '2026-12-20');
  await click('.modal [data-act="npok"].btn');
  await click('[data-act="stockOut"][data-id="p_badam"]');
  await click('[data-act="wReason"][data-r="pest"]');
  await page.keyboard.type('0.5');
  await click('.modal [data-act="npok"].btn');
  console.log('kaju row after', (await page.locator('tr', { hasText: 'Cashew (Kaju)' }).first().textContent()).replace(/\s+/g, ' '));
  console.log('banner', (await page.locator('.banner').first().textContent()).replace(/\s+/g, ' '));
  await page.screenshot({ path: OUT + '6-stock.png', fullPage: true });
  await click('[data-act="suppliers"]');
  console.log('suppliers', (await page.textContent('#modalBox table')).replace(/\s+/g, ' '));
  await click('#modalBox [data-act="close"]');
  // new product: pack builder
  await click('[data-act="editProd"][data-id=""]');
  await page.fill('#pfEn', 'Diwali Box'); await page.fill('#pfPrice', '799'); await page.fill('#pfCost', '60');
  await click('[data-act="comboAdd"]'); await click('[data-act="comboAdd"]');
  const rows = page.locator('#comboRows .crow');
  await rows.nth(0).locator('select').selectOption('p_kaju'); await rows.nth(0).locator('input').fill('200');
  await rows.nth(1).locator('select').selectOption('p_badam'); await rows.nth(1).locator('input').fill('200');
  await page.screenshot({ path: OUT + '7-prodform.png' });
  await click('[data-act="saveProd"]');
  console.log('diwali row', (await page.locator('tr', { hasText: 'Diwali Box' }).first().textContent()).replace(/\s+/g, ' '));

  // customers
  await click('[data-act="go"][data-s="cust"]');
  console.log('cust', (await page.textContent('#main table')).replace(/\s+/g, ' '));
  await click('[data-act="recvPay"]');
  await page.keyboard.type('300');
  await click('.modal [data-act="npok"].btn');
  await click('[data-act="custLedger"]');
  console.log('ledger', (await page.textContent('#modalBox table')).replace(/\s+/g, ' '));
  await page.screenshot({ path: OUT + '8-ledger.png' });
  await click('[data-act="waRemind"]');
  console.log('wa', await page.evaluate(() => decodeURIComponent(window.__opened || '')).then(s => s.slice(0, 90)));
  await click('#modalBox [data-act="close"]');

  // expense
  await click('[data-act="go"][data-s="exp"]');
  await click('[data-act="addExp"][data-k="tea"]');
  await page.keyboard.type('50'); await page.keyboard.press('Enter');
  console.log('exp', (await page.textContent('#main table')).replace(/\s+/g, ' '));

  // report
  await click('[data-act="go"][data-s="report"]');
  console.log('report cards', (await page.locator('.cards').first().textContent()).replace(/\s+/g, ' '));
  console.log('profit how', (await page.locator('.card').first().textContent()).replace(/\s+/g, ' '));
  await page.screenshot({ path: OUT + '9-report.png', fullPage: true });

  // languages
  for (const l of ['gu', 'hi']) {
    await click(`[data-act="lang"][data-l="${l}"]`);
    await click('[data-act="go"][data-s="sell"]');
    await page.screenshot({ path: OUT + `10-sell-${l}.png` });
  }
  await click('[data-act="lang"][data-l="en"]');

  // settings + PIN
  await click('[data-act="go"][data-s="settings"]');
  await page.fill('#sShop', 'Shree Sukhameva Bhandar'); await page.fill('#sUpi', 'shop@okaxis'); await page.fill('#sPin', '1234');
  await page.check('#sGst');
  await click('[data-act="saveSettings"]');
  await page.screenshot({ path: OUT + '11-settings.png', fullPage: true });
  await click('[data-act="lock"]');
  await click('[data-act="go"][data-s="report"]');
  console.log('pin modal', await page.isVisible('#npv'));
  await page.keyboard.type('1111'); await page.keyboard.press('Enter');
  await page.keyboard.press('Escape');
  console.log('screen after wrong pin is sell', await page.isVisible('#tiles'));
  await click('[data-act="go"][data-s="report"]');
  await page.keyboard.type('1234'); await page.keyboard.press('Enter');
  console.log('report open after pin', await page.isVisible('text=Profit'));

  // UPI QR flow
  await click('[data-act="go"][data-s="sell"]');
  await click('.tile[data-id="p_khajur"]'); await click('[data-act="npset"][data-v="1000"]'); await click('[data-act="npok"]');
  await click('[data-act="pay"][data-m="upi"]');
  console.log('qr svg', await page.locator('.qrbox svg').count());
  await page.screenshot({ path: OUT + '12-upi.png' });
  await click('[data-act="finish"]');
  await click('#modalBox [data-act="close"]');

  // backup download
  await click('[data-act="go"][data-s="settings"]');
  const [dl] = await Promise.all([page.waitForEvent('download'), click('[data-act="backup"]')]);
  await dl.saveAs(OUT + 'backup.json');
  const bk = require(OUT + 'backup.json');
  console.log('backup sales', bk.data.sales.length, 'products', bk.data.products.length);

  // reload persistence
  await page.reload(); await page.waitForSelector('.tile');
  await page.evaluate(() => 0);
  console.log('after reload shop', await page.textContent('#shopName'), 'sales', await page.evaluate(() => DB.all('sales').length));
  // receipt preview with GST
  await page.evaluate(() => { const s = DB.all('sales').sort((a,b)=>b.date-a.date)[0]; document.body.insertAdjacentHTML('beforeend', '<div id="rp" style="position:fixed;top:0;left:0;background:#fff;z-index:999;width:300px;padding:6px">' + billHtml(s) + '</div>'); });
  await page.locator('#rp').screenshot({ path: OUT + '13-receipt.png' });
  console.log('ERRORS', errors);
  await browser.close();
})().catch(e => { console.error('FAIL', e); process.exit(1); });
