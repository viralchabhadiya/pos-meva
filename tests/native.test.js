/* Desktop-app and mobile-app code paths, tested in a normal browser by faking the bridges that
 * Electron (window.posDesktop) and Capacitor (window.Capacitor) give the page. Run: node tests/native.test.js */
const { chromium } = require('playwright');
const { checker, openApp, load } = require('./helpers');
const { check, finish } = checker();

async function sale(page) {
  await page.click('.tile[data-id="p_kaju"]'); await page.click('[data-act="npset"][data-v="500"]'); await page.click('.dlg-f [data-act="npok"]');
  await page.click('[data-act="pay"][data-m="card"]'); await page.click('#payDone'); await page.waitForSelector('.big-ok');
}

(async () => {
  const browser = await chromium.launch();
  const errors = [];

  console.log('\n— Desktop app (Electron bridge)');
  {
    const { ctx, page } = await openApp(browser);
    await page.addInitScript(() => {
      window.__prints = []; window.__mails = [];
      window.posDesktop = { print: async o => { window.__prints.push(o); return true; }, sendMail: async job => { window.__mails.push(job); return true; },
        printers: async () => [{ name: 'TVS RP3160 (bill)', isDefault: true }, { name: 'TSC TE244 (labels)', isDefault: false }] };
    });
    await load(page);
    await sale(page);
    await page.click('#modalBox [data-act="printBill"]'); await page.waitForTimeout(150);
    const p1 = await page.evaluate(() => window.__prints);
    check('print goes through the desktop app', p1.length === 1 && p1[0].silent === false, p1);
    check('browser print dialog not used', await page.evaluate(() => window.__printed) === 0);
    await page.click('#modalBox [data-act="close"]');
    await page.click('#nav [data-s="settings"]'); await page.click('[data-act="setSec"][data-k="bill"]');
    check('direct print option shown', await page.isVisible('#sSilent'));
    await page.check('#sSilent'); await page.click('[data-act="saveSettings"]');
    await page.click('#nav [data-s="bills"]'); await page.click('#main [data-act="printBill"]'); await page.waitForTimeout(150);
    const p2 = await page.evaluate(() => window.__prints);
    check('direct (silent) print after setting', p2.length === 2 && p2[1].silent === true, p2);
    // two printers: bills on the thermal printer, barcode labels on the label printer (own paper size)
    await page.click('#nav [data-s="settings"]'); await page.click('[data-act="setSec"][data-k="bill"]');
    await page.waitForSelector('#sPrnLabel option[value="TSC TE244 (labels)"]', { state: 'attached' });
    await page.selectOption('#sPrnBill', 'TVS RP3160 (bill)'); await page.selectOption('#sPrnLabel', 'TSC TE244 (labels)'); await page.click('[data-act="saveSettings"]');
    await page.click('#nav [data-s="bills"]'); await page.click('#main [data-act="printBill"]'); await page.waitForTimeout(150);
    await page.evaluate(() => { labelsDialog('p_kajupack250'); }); await page.click('[data-act="labelsPrint"]'); await page.waitForTimeout(150);
    const p3 = await page.evaluate(() => window.__prints.slice(-2));
    check('bill goes to the bill printer', p3[0].deviceName === 'TVS RP3160 (bill)' && p3[0].silent === true && !p3[0].pageSize, p3[0]);
    check('labels go to the label printer, 50×25 mm paper', p3[1].deviceName === 'TSC TE244 (labels)' && p3[1].silent === true && p3[1].pageSize.width === 50000 && p3[1].pageSize.height === 25000, p3[1]);
    await page.evaluate(() => { CFG.printer.label = ''; saveCfg(); labelsDialog('p_kajupack250'); }); await page.click('[data-act="labelsPrint"]'); await page.waitForTimeout(150);
    const p4 = await page.evaluate(() => window.__prints.slice(-1)[0]);
    check('no label printer chosen: labels show the print window (never silently on the bill printer)', p4.silent === false && !p4.deviceName, p4);
    await page.click('#nav [data-s="settings"]'); await page.click('[data-act="setSec"][data-k="mail"]');
    check('SMTP settings shown in desktop app', await page.isVisible('#mHost'));
    await page.fill('#mTo', 'owner@example.com'); await page.fill('#mHost', 'smtp.gmail.com'); await page.fill('#mUser', 'shop@gmail.com'); await page.fill('#mPass', 'app-pass');
    await page.click('[data-act="saveSettings"]');
    await page.click('#nav [data-s="report"]'); await page.click('[data-act="mailReport"]'); await page.waitForTimeout(400);
    const mails = await page.evaluate(() => window.__mails);
    check('report emailed by desktop app with SMTP settings', mails.length === 1 && mails[0].smtp.host === 'smtp.gmail.com' && mails[0].msg.to === 'owner@example.com', mails.map(m => m.smtp.host));
    check('email has 2 Excel files and the sale total', mails[0] && mails[0].msg.attachments.length === 2 && /₹450/.test(mails[0].msg.html));
    check('outbox empty after sending', await page.evaluate(() => outbox().length) === 0);
    // offline: email waits, then goes
    await ctx.setOffline(true);
    await page.click('[data-act="mailReport"]'); await page.waitForTimeout(300);
    check('offline: report waits in outbox', await page.evaluate(() => outbox().length) === 1);
    await ctx.setOffline(false); await page.evaluate(() => window.dispatchEvent(new Event('online'))); await page.waitForTimeout(400);
    check('back online: waiting email sent', await page.evaluate(() => outbox().length) === 0 && (await page.evaluate(() => window.__mails.length)) === 2);
    // daily auto email: time already passed today → sent once
    await page.evaluate(() => { CFG.mail.auto = true; CFG.mail.time = '00:00'; saveCfg(); checkAutoMail(); checkAutoMail(); });
    await page.waitForTimeout(400);
    check('daily report sent once', await page.evaluate(() => window.__mails.length) === 3);
    errors.push(...page.errors); await ctx.close();
  }

  console.log('\n— Mobile app (Capacitor bridge)');
  {
    const { ctx, page } = await openApp(browser, { viewport: { width: 412, height: 900 }, isMobile: true, hasTouch: true });
    await page.addInitScript(() => {
      window.__files = []; window.__shares = [];
      window.Capacitor = { isNativePlatform: () => true, Plugins: {
        Filesystem: { writeFile: async o => { window.__files.push(o); return { uri: 'file:///data/cache/' + o.path }; } },
        Share: { share: async o => { window.__shares.push(o); } } } };
    });
    let waUrl = '';
    await page.route('https://wa.me/**', r => { waUrl = r.request().url(); r.fulfill({ status: 200, body: 'ok' }); });
    await load(page);
    await sale(page);
    await page.click('#modalBox [data-act="printBill"]'); await page.waitForTimeout(150);
    const sh = await page.evaluate(() => window.__shares);
    check('mobile print opens Share with bill text', sh.length === 1 && /Total: ₹450/.test(sh[0].text || ''), sh);
    await page.click('#modalBox [data-act="close"]');
    await page.click('#nav [data-s="settings"]'); await page.click('[data-act="setSec"][data-k="bill"]');
    check('mobile print help shown', /RawBT/.test(await page.textContent('#main')));
    check('no direct-print option on mobile', !(await page.isVisible('#sSilent')));
    await page.click('[data-act="setSec"][data-k="backup"]'); await page.click('#setBody [data-act="backup"]'); await page.waitForTimeout(200);
    const files = await page.evaluate(() => window.__files), sh2 = await page.evaluate(() => window.__shares);
    check('backup saved as a file in the app', files.length === 1 && /^sukhameva-backup-.*\.json$/.test(files[0].path) && files[0].directory === 'CACHE');
    check('backup file shared', sh2.length === 2 && /\.json$/.test(sh2[1].files[0]));
    check('backup content valid', JSON.parse(files[0].data).data.sales.length === 1);
    await page.click('#nav [data-s="stock"]'); await page.click('[data-act="rateList"]'); await page.click('[data-act="ratePrint"]'); await page.waitForTimeout(150);
    const sh3 = await page.evaluate(() => window.__shares);
    check('mobile: rate list "Print" opens Share with the list', sh3.length === 3 && /Rate list[\s\S]*Cashew \(Kaju\): ₹900/.test(sh3[2].text || ''), sh3[2]);
    await page.click('#modalBox [data-act="close"]');
    await page.click('#nav [data-s="bills"]'); await page.click('#main tbody tr'); await page.click('#modalBox [data-act="waBill"]');
    await page.keyboard.type('9876543210', { delay: 90 }); await page.keyboard.press('Enter'); await page.waitForTimeout(500);
    check('WhatsApp opens through a link', /^https:\/\/wa\.me\/919876543210\?text=/.test(waUrl), waUrl);
    errors.push(...page.errors); await ctx.close();
  }
  await browser.close();
  process.exit(finish(errors));
})().catch(e => { console.error('CRASH', e); process.exit(1); });
