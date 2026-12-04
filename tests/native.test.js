/* Tests the desktop-app and mobile-app code paths of the POS in a normal browser,
 * by faking the bridges that Electron (window.posDesktop) and Capacitor (window.Capacitor) provide.
 * Run: node tests/native.test.js */
const { chromium } = require('playwright');
const path = require('path');
const URL_ = 'file://' + path.resolve(__dirname, '..', 'app', 'index.html');

const fails = []; let n = 0;
const check = (name, cond, info) => { n++; if (cond) console.log('  ✔', name); else { fails.push(name); console.log('  ✖ FAIL:', name, info !== undefined ? JSON.stringify(info) : ''); } };

async function sale(page) {
  await page.click('.tile[data-id="p_kaju"]');
  await page.click('[data-act="npset"][data-v="500"]');
  await page.click('[data-act="npok"]');
  await page.click('[data-act="pay"][data-m="card"]');
  await page.click('[data-act="finish"]');
  await page.waitForSelector('.done');
}

(async () => {
  const browser = await chromium.launch();
  const errors = [];

  console.log('\n— Desktop app (Electron bridge)');
  {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await ctx.newPage();
    page.on('pageerror', e => errors.push(e.message));
    await page.addInitScript(() => {
      window.__prints = [];
      window.posDesktop = { print: async o => { window.__prints.push(o); return true; } };
      window.print = () => { window.__browserPrint = true; };
    });
    await page.goto(URL_); await page.waitForSelector('.tile');
    await sale(page);
    await page.click('[data-act="printBill"]'); await page.waitForTimeout(150);
    const p1 = await page.evaluate(() => window.__prints);
    check('desktop print goes through the app (not browser dialog)', p1.length === 1 && p1[0].silent === false, p1);
    check('browser print not used', !(await page.evaluate(() => window.__browserPrint)));
    await page.click('#modalBox [data-act="close"]');
    await page.click('[data-act="go"][data-s="settings"]');
    check('silent print option visible', await page.isVisible('#sSilent'));
    await page.check('#sSilent'); await page.click('[data-act="saveSettings"]');
    await page.click('[data-act="go"][data-s="bills"]');
    await page.click('#main [data-act="printBill"]'); await page.waitForTimeout(150);
    const p2 = await page.evaluate(() => window.__prints);
    check('silent print used after setting', p2.length === 2 && p2[1].silent === true, p2);
    await ctx.close();
  }

  console.log('\n— Mobile app (Capacitor bridge)');
  {
    const ctx = await browser.newContext({ viewport: { width: 412, height: 900 }, isMobile: true, hasTouch: true });
    const page = await ctx.newPage();
    page.on('pageerror', e => errors.push(e.message));
    await page.addInitScript(() => {
      window.__files = []; window.__shares = [];
      window.Capacitor = {
        isNativePlatform: () => true,
        Plugins: {
          Filesystem: { writeFile: async o => { window.__files.push(o); return { uri: 'file:///data/cache/' + o.path }; } },
          Share: { share: async o => { window.__shares.push(o); } }
        }
      };
    });
    let waUrl = '';
    await page.route('https://wa.me/**', r => { waUrl = r.request().url(); r.fulfill({ status: 200, body: 'ok' }); });
    await page.goto(URL_); await page.waitForSelector('.tile');
    await sale(page);
    await page.click('[data-act="printBill"]'); await page.waitForTimeout(150);
    const sh = await page.evaluate(() => window.__shares);
    check('mobile print opens share with bill text', sh.length === 1 && /Total: ₹450/.test(sh[0].text || ''), sh);
    await page.click('#modalBox [data-act="close"]');
    await page.click('[data-act="go"][data-s="settings"]');
    check('mobile print help shown', /RawBT/.test(await page.textContent('#main')));
    check('no silent-print option on mobile', !(await page.isVisible('#sSilent')));
    await page.click('[data-act="backup"]'); await page.waitForTimeout(200);
    const files = await page.evaluate(() => window.__files), sh2 = await page.evaluate(() => window.__shares);
    check('backup saved as file in app cache', files.length === 1 && /^sukhameva-backup-.*\.json$/.test(files[0].path) && files[0].directory === 'CACHE', files.map(f => f.path));
    check('backup file shared', sh2.length === 2 && sh2[1].files && /\.json$/.test(sh2[1].files[0]), sh2[1]);
    const bk = JSON.parse(files[0].data);
    check('backup content valid', bk.app === 'sukhameva-pos' && bk.data.sales.length === 1);
    // WhatsApp link: app navigates, native side opens WhatsApp
    await page.click('[data-act="go"][data-s="bills"]');
    await page.click('[data-act="viewBill"]');
    await page.click('#modalBox [data-act="waBill"]');
    await page.keyboard.type('9876543210'); await page.keyboard.press('Enter');
    await page.waitForTimeout(500);
    check('WhatsApp opened via link', /^https:\/\/wa\.me\/919876543210\?text=/.test(waUrl), waUrl);
    await ctx.close();
  }

  check('no JavaScript errors', errors.length === 0, errors);
  await browser.close();
  console.log(fails.length ? `\nRESULT: FAIL — ${fails.length} of ${n}: ${fails.join(', ')}` : `\nRESULT: PASS — ${n} checks`);
  process.exit(fails.length ? 1 : 0);
})().catch(e => { console.error('CRASH', e); process.exit(1); });
