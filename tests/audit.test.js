/* Second audit (v2.1): one check for every bug found, the new features, the upgrade from v1,
 * the one-window rule, and invariants over many random bills and returns.
 * Run: node tests/audit.test.js → "RESULT: PASS" (exit 0) or "RESULT: FAIL" (exit 1). */
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const { OUT, APP_URL, checker, openApp, load, txt } = require('./helpers');
const { check, finish } = checker();

/* test helpers inside the page: make a bill the way the screens do (cart → payment → complete) */
const PAGE_HELPERS = () => {
  window.T = {
    sell(lines, m, vals, cust, disc) {
      closeModal(); S.cart = []; S.cust = cust || ''; S.disc = disc ? disc[0] : 0; S.discPct = !!(disc && disc[1]);
      for (const [pid, q, rate, fixedA] of lines) { const p = DB.get('products', pid); addLine(p, q, rate == null ? priceFor(p) : rate, fixedA == null ? null : fixedA); }
      const no = nextBillNo();
      startPay(m); Object.assign(PAY, vals || {}); payComplete();
      if (CONFIRM_CB) ACT.confirmYes();
      closeModal();
      return DB.all('sales').find(s => s.no === no) || null;
    },
    ret(id, qs, mode, conds) { // qs: quantity per line (null = all that is left); conds: 'ok' / 'waste' per line
      returnBill(id);
      RET.lines.forEach((l, i) => { const q = qs ? qs[i] : l.max; l.q = Math.max(0, Math.min(q == null ? l.max : q, l.max)); });
      if (mode) RET.mode = mode;
      if (conds) RET.lines.forEach((l, i) => { l.cond = conds[i] || 'ok'; });
      if (!RET.lines.some(l => l.q > 0)) { closeModal(); RET = null; return null; }
      const before = DB.all('sales').length; saveReturn(); closeModal();
      return DB.all('sales').length > before ? DB.all('sales').sort((a, b) => b.date - a.date)[0] : null;
    },
    text: html => { const d = document.createElement('div'); d.innerHTML = html; return d.textContent.replace(/\s+/g, ' '); }
  };
};

(async () => {
  const browser = await chromium.launch();
  const allErrors = [];
  const open = async (opts) => { const o = await openApp(browser, opts); allErrors.push(o.page.errors); return o; };

  /* ================= main shop ================= */
  const { ctx, page } = await open();
  await load(page);
  await page.evaluate(PAGE_HELPERS);
  const ev = (f, a) => page.evaluate(f, a);
  const click = s => page.locator(s).first().click();
  const go = s => click(`#nav [data-s="${s}"]`);

  console.log('\n— Gujarati / Hindi digits');
  await go('settings'); await click('[data-act="setSec"][data-k="security"]');
  await page.fill('#sPin', '૧૨૩૪'); await click('[data-act="saveSettings"]');
  check('PIN typed with Gujarati digits is saved as 1234', await ev(() => CFG.pin) === '1234');
  await click('[data-act="lock"]'); await go('report');
  await page.keyboard.type('1234', { delay: 40 }); await page.keyboard.press('Enter');
  check('that PIN unlocks the report', await ev(() => S.screen === 'report' && UNLOCKED));
  await go('stock'); await click('[data-act="editProd"][data-id=""]');
  await page.fill('#pfEn', 'Anjeer Box'); await page.selectOption('#pfUnit', 'pcs');
  await page.fill('#pfPrice', '૯૫૦'); await page.fill('#pfCost', '७००'); await page.fill('#pfStock', '૧૨');
  await click('[data-act="saveProd"]');
  const box = await ev(() => { const p = DB.all('products').find(x => x.name.en === 'Anjeer Box'); return p && { price: p.price, cost: p.cost, st: stockMap()[p.id] }; });
  check('item form takes Gujarati / Hindi digits (₹950, cost 700, stock 12)', box && box.price === 950 && box.cost === 700 && box.st === 12, box);
  await ev(() => DB.put('customers', { id: 'c_ram', name: 'Ramesh Patel', phone: '98765 43210', created: Date.now(), opening: 0, type: 'retail' }));
  await go('cust'); await page.fill('#custQ', '૯૮૭૬૫');
  check('khata search finds a phone typed in Gujarati digits', /Ramesh Patel/.test(await page.textContent('#main')));
  await page.fill('#custQ', '');
  const wa = await ev(() => [waPhone('૯૮૭૬૫ ૪૩૨૧૦'), waPhone('09876543210'), waPhone('+91 98765-43210'), money0(-0.3)]);
  check('WhatsApp number cleaned (Gujarati digits, leading 0, +91)', wa[0] === '919876543210' && wa[1] === '919876543210' && wa[2] === '919876543210', wa);
  check('no "-₹0" for tiny minus amounts', wa[3] === '₹0', wa[3]);

  console.log('\n— Bills: change on split bills, udhaar paid in full');
  const split = await ev(() => T.sell([['p_badam', 1.25, 800]], 'split', { upi: '600', cash: '500' }));
  const splitTxt = await ev(id => T.text(billHtml(DB.get('sales', id))), split.id);
  check('split bill: UPI 600 + cash 500 for ₹1000 → bill shows give back ₹100', split.pays.cash === 400 && split.pays.upi === 600 && /Give back\s*100\.00/.test(splitTxt), splitTxt.slice(-260));
  const full = await ev(() => T.sell([['p_kaju', 1, 900]], 'credit', { paidNow: '900' }, 'c_ram'));
  check('udhaar bill paid fully now is saved as a cash bill', full.mode === 'cash' && full.due === 0 && full.pays.cash === 900, full.mode);
  const part = await ev(() => T.sell([['p_kaju', 1, 900]], 'credit', { paidNow: '300' }, 'c_ram'));
  check('part-paid udhaar bill stays udhaar', part.mode === 'credit' && part.due === 600);

  console.log('\n— Returns');
  const bags = await ev(() => T.sell([['p_badam', 0.5, 800, 400], ['p_badam', 0.3, 800, 240]], 'cash'));
  check('two weighed bags of the same item stay two lines', bags.items.length === 2 && bags.total === 640);
  await ev(id => T.ret(id, [null, 0]), bags.id);
  const left2 = await ev(id => returnLeft(DB.get('sales', id)), bags.id);
  check('after returning bag 1, bag 2 can still be returned (bug: it could not)', left2[0] === 0 && left2[1] === 0.3, left2);
  await ev(id => T.ret(id, null), bags.id);
  check('everything returned = exactly the bill total, nothing more', await ev(id => refundLeft(DB.get('sales', id)), bags.id) === 0);
  const disc = await ev(() => T.sell([['p_pista', 0.1, 1400], ['p_akhrot', 0.1, 1200], ['p_anjeer', 0.1, 1300]], 'cash', null, '', [7, false]));
  for (let i = 0; i < 3; i++) await ev(([id, i]) => T.ret(id, [0, 1, 2].map(j => (j === i ? null : 0))), [disc.id, i]);
  const refunds = await ev(id => DB.all('sales').filter(r => r.ret === id).reduce((a, r) => a - r.total, 0), disc.id);
  check('3 returns of a discounted bill give back exactly its total (₹383)', disc.total === 383 && refunds === 383, refunds);
  // returning through the screen with Gujarati digits
  const k1 = await ev(() => T.sell([['p_kaju', 1, 900]], 'cash'));
  await go('bills'); await ev(id => viewBill(id), k1.id); await click('[data-act="returnBill"]');
  await page.fill('[data-ri="0"]', '૨૫૦'); await page.locator('[data-ri="0"]').dispatchEvent('input');
  check('return box takes Gujarati digits (250 g → ₹225)', /₹225/.test(await page.textContent('#retAmt')));
  await click('[data-act="retSave"]'); await page.waitForTimeout(100);
  check('return saved', await ev(id => DB.all('sales').some(r => r.ret === id && r.total === -225), k1.id));
  await ev(() => closeModal());
  const oldId = await ev(() => { const s = { ...DB.all('sales').find(x => !isReturn(x)), id: 'old1', no: 'OLD-1', date: Date.now() - 864e5 }; DB.put('sales', s); return s.id; });
  await ev(id => viewBill(id), oldId);
  check('yesterday\'s bill: no cancel button, return is offered instead', !(await page.isVisible('[data-act="cancelBill"]')) && await page.isVisible('[data-act="returnBill"]') && /cannot be cancelled/.test(await page.textContent('#modalBox')));
  await ev(id => ACT.cancelBill({ dataset: { id } }), oldId);
  check('old bill cannot be cancelled even by a stale button', !(await ev(id => DB.get('sales', id).deleted, oldId)));
  await ev(() => closeModal());
  await click('#nav [data-s="bills"]');
  await ev(id => returnBill(id), oldId);
  check('"Return everything" button in the return box', await page.isVisible('[data-act="retEverything"]') || (await ev(() => RET.lines.filter(l => l.max > 0).length)) < 2);
  await ev(() => closeModal());

  console.log('\n— Item form: stock is changed only when you change it');
  const st0 = await ev(() => stockMap().p_kaju);
  await go('stock'); await ev(() => editProd('p_kaju'));
  await ev(() => DB.put('sales', { id: 'fromB', no: 'B-1', dev: 'B', date: Date.now(), items: [{ pid: 'p_kaju', nm: { en: 'Kaju' }, u: 'kg', q: 1, r: 900, a: 900, c: 760 }], sub: 900, disc: 0, round: 0, total: 900, mode: 'cash', pays: { cash: 900, upi: 0, card: 0 }, paid: 900, due: 0, updatedAt: Date.now() }, true));
  await click('[data-act="saveProd"]');
  const adj1 = await ev(() => DB.all('stock').filter(m => m.pid === 'p_kaju' && m.type === 'adjust').length);
  check('a sale from another counter while the form was open is not undone', adj1 === 0 && await ev(() => stockMap().p_kaju) === st0 - 1, [adj1, st0]);
  await ev(() => editProd('p_kaju')); await page.fill('#pfStock', ''); await click('[data-act="saveProd"]');
  check('empty stock box changes nothing', await ev(() => DB.all('stock').filter(m => m.pid === 'p_kaju' && m.type === 'adjust').length) === 0);
  await ev(() => editProd('p_kaju')); await page.fill('#pfStock', '5'); await click('[data-act="saveProd"]');
  check('stock typed in the form is set', await ev(() => stockMap().p_kaju) === 5);

  console.log('\n— PLU and weight labels');
  const wl = await ev(() => { const p = DB.get('products', 'p_kaju'); return [weightLabelCode(p, 100000), weightLabelCode(p, 0), weightLabelCode(p, 99999), weightLabelCode({ plu: 'A1' }, 250), weightLabelCode({ plu: '123456' }, 250)]; });
  check('weight label only for 1 g … 99.999 kg and PLU 1 … 99999', wl[0] === null && wl[1] === null && /^28\d{11}$/.test(wl[2]) && wl[3] === null && wl[4] === null, wl);
  await ev(() => editProd('p_badam')); await page.fill('#pfPlu', 'A12'); await click('[data-act="saveProd"]');
  check('PLU with letters refused', /PLU must be/.test(await page.textContent('#toast')) && await ev(() => DB.get('products', 'p_badam').plu) !== 'A12');
  await ev(() => closeModal());
  await ev(() => { const p = DB.get('products', 'p_magaj'); p.plu = 'X9'; DB.put('products', p); });
  const printed0 = await ev(() => window.__printed);
  await ev(() => labelsDialog('p_magaj')); await click('[data-act="labelsPrint"]'); await page.waitForTimeout(150);
  check('labels with a bad PLU are not printed, the reason is shown', await ev(() => window.__printed) === printed0 && /PLU must be/.test(await page.textContent('#toast')));
  await ev(() => closeModal());
  await ev(() => labelsDialog('p_kaju')); await page.fill('#lbW', '150000'); await page.locator('#lbW').dispatchEvent('input');
  check('packet weight over 99.999 kg is held at 99999 g', /99999/.test(await ev(() => labelData(DB.get('products', 'p_kaju'))[0].code.slice(7, 12))));
  await ev(() => closeModal());

  console.log('\n— Scanner');
  const clash = await ev(() => weightLabelCode(DB.get('products', 'p_kaju'), 500));
  await ev(c => DB.put('products', { id: 'p_clash', name: { en: 'Imported Box', gu: '', hi: '' }, cat: 'gift', unit: 'pcs', price: 555, cost: 400, barcode: c, plu: '', opening: 5, active: true, gst: 5 }), clash);
  await go('sell'); await ev(() => { S.cart = []; renderCart(); });
  await page.keyboard.type(clash, { delay: 1 }); await page.keyboard.press('Enter');
  check('an item\'s own barcode wins over a weight label that looks the same', await ev(() => S.cart.length === 1 && S.cart[0].pid === 'p_clash'));
  await ev(() => { S.cart = []; renderCart(); });
  await go('stock'); await click('#pageTitle');
  await page.keyboard.type('2900000000018', { delay: 70 }); await page.keyboard.press('Enter');
  check('slow (Bluetooth) scanner with no box selected still opens the item', await ev(() => modalOpen()) && /Kaju 250g Pack/.test(await page.textContent('#modalBox')));
  await ev(() => closeModal());
  await go('sell'); await page.focus('#search');
  const w340 = await ev(() => weightLabelCode(DB.get('products', 'p_badam'), 340));
  await page.keyboard.type(w340, { delay: 70 }); await page.keyboard.press('Enter');
  check('slow scanner into the search box: weight label added', await ev(() => S.cart.length === 1 && S.cart[0].pid === 'p_badam' && S.cart[0].q === 0.34));
  await ev(() => { S.cart = []; renderCart(); });

  console.log('\n— Money: expenses paid from bank, day close');
  const r0 = await ev(() => calcReport(dayStart(Date.now()), addDays(dayStart(Date.now()), 1)));
  await go('exp'); await click('[data-act="addExp"][data-k="rent"]'); await click('[data-act="payFrom"][data-m="bank"]');
  await page.keyboard.type('5000'); await page.keyboard.press('Enter');
  await click('[data-act="addExp"][data-k="tea"]'); await page.keyboard.type('50'); await page.keyboard.press('Enter');
  const r1 = await ev(() => calcReport(dayStart(Date.now()), addDays(dayStart(Date.now()), 1)));
  check('rent paid from bank does not lower the galla, tea from galla does', r1.exp - r0.exp === 5050 && r1.expCash - r0.expCash === 50 && Math.round(r0.drawerIn - r1.drawerIn) === 50, [r1.exp - r0.exp, r1.expCash - r0.expCash, r0.drawerIn - r1.drawerIn]);
  await go('report'); await click('[data-act="dayClose"]');
  await page.fill('[data-den="500"]', '-3'); await page.locator('[data-den="500"]').dispatchEvent('input'); await page.fill('[data-den="100"]', '2'); await page.locator('[data-den="100"]').dispatchEvent('input');
  await page.fill('#dcKeep', '-100'); await click('[data-act="dcSave"]');
  const cl = await ev(() => DB.all('closings')[0]);
  check('day close: minus counts and minus "keep" become 0', cl && cl.counted === 200 && cl.keep === 0, cl && [cl.counted, cl.keep]);
  await click('[data-act="rep"][data-r="week"]');
  check('report shows the day close history', /Day close \(galla count\)/.test(await page.textContent('#main')));
  await ev(() => { S.rep = 'custom'; S.repFrom = ymd(Date.now()); S.repTo = ymd(addDays(Date.now(), -6)); RENDER.report(); });
  check('custom dates picked the wrong way round still give the report', await ev(() => { const [a, b] = repRange(); return b - a > 6 * 864e5 && calcReport(a, b).bills > 0; }));

  console.log('\n— Supplier ledger');
  await ev(() => { DB.put('stock', { id: 'si1', date: Date.now(), pid: 'p_badam', type: 'in', qty: 10, rate: 680, amount: 6800, paid: 0, supplier: 'Ravi Traders', payMode: 'bank' }); DB.put('supay', { id: 'sp1', date: Date.now(), sup: 'Ravi Traders', amt: 2000, mode: 'cash', note: 'part' }); });
  await go('stock'); await click('[data-act="stockTab"][data-t="sup"]'); await click('tr[data-act="supLedger"]');
  check('supplier ledger: purchase, payment and ₹4,800 pending', /Ravi Traders/.test(await page.textContent('#modalBox')) && /₹4,800/.test(await page.textContent('#modalBox .dlg-h')));
  await click('[data-act="delSupPay"]'); await click('[data-act="confirmYes"]');
  check('payment deleted → ₹6,800 pending', await ev(() => supplierTotals().find(x => x.name === 'Ravi Traders').due) === 6800 && /₹6,800/.test(await page.textContent('#modalBox .dlg-h')));
  await ev(() => closeModal());

  console.log('\n— Excel: items and customers');
  await go('stock');
  const [dl] = await Promise.all([page.waitForEvent('download'), ev(() => xlsExport('items'))]);
  const csv = fs.readFileSync(await dl.path(), 'utf8');
  check('items file: header and barcode kept as text for Excel', /^﻿Name \(English\),Name \(Gujarati\)/.test(csv) && csv.includes('"=""2900000000018"""'), csv.slice(0, 120));
  const back = await ev(text => {
    const rows = parseCsv(text); const h = rows[0];
    const kaju = rows.find(r => r[0] === 'Cashew (Kaju)'); kaju[h.indexOf('Sell price')] = '950'; kaju[h.indexOf('Stock now')] = '7';
    const blank = h.map(() => '');
    const nw = blank.slice(); nw[0] = 'Walnut Kernel Premium'; nw[h.indexOf('Sell price')] = '1500'; nw[h.indexOf('Unit (kg / pcs)')] = 'kg'; nw[h.indexOf('Stock now')] = '3'; nw[h.indexOf('Barcode')] = '2.9E+12';
    const bad = blank.slice(); bad[0] = 'No Price Item';
    const out = [h, kaju, nw, bad].map(r => r.map(c => (/[",]/.test(c) ? '"' + c.replace(/"/g, '""') + '"' : c)).join(',')).join('\r\n');
    const n = xlsImport('items', out);
    const w = DB.all('products').find(p => p.name.en === 'Walnut Kernel Premium');
    return { n, kaju: [DB.get('products', 'p_kaju').price, stockMap().p_kaju], w: w && [w.price, w.unit, stockMap()[w.id], w.barcode || ''], nItems: DB.all('products').length };
  }, csv);
  check('import: 1 new, 1 changed, 1 skipped', back.n && back.n.new === 1 && back.n.upd === 1 && back.n.skip === 1, back.n);
  check('import: kaju price ₹950 and stock 7 kg', back.kaju[0] === 950 && back.kaju[1] === 7, back.kaju);
  check('import: new item made, Excel\'s broken barcode (2.9E+12) ignored', back.w && back.w[0] === 1500 && back.w[1] === 'kg' && back.w[2] === 3 && back.w[3] === '', back.w);
  const cust = await ev(() => xlsImport('cust', 'Name,Phone,Udhaar now\r\nRamesh P.,+91 98765 43210,9999\r\nMahesh Shah,9825098250,500\r\n'));
  const cs = await ev(() => ({ ram: DB.get('customers', 'c_ram'), bal: balances().c_ram, mah: DB.all('customers').find(c => c.name === 'Mahesh Shah') }));
  check('customers import: same phone = changed (udhaar kept), new = new with old udhaar', cust.new === 1 && cust.upd === 1 && cs.ram.name === 'Ramesh P.' && cs.bal === 600 && cs.mah && cs.mah.opening === 500, [cust, cs.bal]);
  check('wrong file refused with a clear message', await ev(() => xlsImport('items', 'hello,world\r\n1,2')) === null && /File not understood/.test(await page.textContent('#toast')));

  console.log('\n— Settings & email outbox');
  await go('settings'); await click('[data-act="setSec"][data-k="mail"]');
  await page.fill('#mTo', 'owner-at-gmail'); await click('[data-act="saveSettings"]');
  check('wrong email address refused', /correct email/.test(await page.textContent('#toast')) && await ev(() => CFG.mail.to) === '');
  const ob = await ev(async () => {
    CFG.sync = { url: 'http://127.0.0.1:9', shop: 'x', key: 'k', auto: false };
    DB.setKV('outbox', []); queueMail({ to: 'a@b.co', subject: 'S', text: 't', attachments: [] }, true);
    for (let i = 0; i < 50 && mailing; i++) await new Promise(r => setTimeout(r, 100));
    const a = { ...outbox()[0] }; // copies: the outbox keeps one live object per email
    await processOutbox(); const b = { ...outbox()[0] };
    await processOutbox(true); const c = { ...outbox()[0] };
    return [a.tries, a.next > Date.now() + 60e3, b.tries, c.tries];
  });
  check('failed email waits longer each time (not every minute)', ob[0] === 1 && ob[1] && ob[2] === 1 && ob[3] === 2, ob);
  await ev(() => RENDER.settings()); await click('[data-act="delMail"]');
  check('a stuck email can be deleted', await ev(() => outbox().length) === 0);
  await ev(() => { CFG.sync = { url: '', shop: '', key: '', auto: true }; saveCfg(); });

  console.log('\n— Keyboard');
  await go('cust'); await click('[data-act="editCust"][data-id=""]');
  let inside = true;
  for (let i = 0; i < 25; i++) { await page.keyboard.press(i % 7 === 6 ? 'Shift+Tab' : 'Tab'); inside = inside && await ev(() => !!document.activeElement.closest('#modalBox')); }
  check('Tab stays inside the open dialog', inside);
  await ev(() => closeModal());

  const FUZZ = { seed: +process.env.FUZZ_SEED || 7, n: +process.env.FUZZ_N || 160 }; // more: FUZZ_SEED=3 FUZZ_N=600 node tests/audit.test.js
  console.log(`\n— Invariants over ${FUZZ.n} random bills, returns, payments (seed ${FUZZ.seed})`);
  const inv = await ev(({ seed, n: OPS }) => { const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, pick = a => a[Math.floor(rnd() * a.length)];
    const loose = DB.all('products').filter(p => p.unit === 'kg' && !isCombo(p)).map(p => p.id), pcs = ['p_kajupack250', 'p_giftsmall', 'p_kesar'];
    const custs = ['c_ram']; for (let i = 0; i < 4; i++) custs.push(DB.put('customers', { id: 'cf' + i, name: 'Cust ' + i, phone: '', created: Date.now(), opening: i * 100, type: i % 2 ? 'wholesale' : 'retail' }).id);
    for (let n = 0; n < OPS; n++) {
      const r = rnd();
      if (r < 0.62) {
        const lines = []; const k = 1 + Math.floor(rnd() * 4);
        for (let i = 0; i < k; i++) {
          if (rnd() < 0.7) { const pid = pick(loose), q = Math.round(50 + rnd() * 1500) / 1000, p = DB.get('products', pid); lines.push(rnd() < 0.3 ? [pid, q, p.price, Math.round(q * p.price * 100) / 100] : [pid, q, p.price]); }
          else lines.push([pick(pcs), 1 + Math.floor(rnd() * 3)]);
        }
        const disc = rnd() < 0.3 ? (rnd() < 0.5 ? [Math.floor(rnd() * 50), false] : [Math.floor(rnd() * 15), true]) : null;
        const m = pick(['cash', 'cash', 'upi', 'card', 'credit', 'split']), c = m === 'credit' || rnd() < 0.2 ? pick(custs) : '';
        const vals = m === 'cash' ? (rnd() < 0.5 ? { cash: String(Math.ceil(rnd() * 3000)) } : {}) : m === 'credit' ? { paidNow: String(Math.floor(rnd() * 500)) }
          : m === 'split' ? { upi: String(Math.floor(rnd() * 400)), card: String(Math.floor(rnd() * 200)), cash: String(Math.floor(rnd() * 2500)) } : {};
        T.sell(lines, m === 'credit' && !c ? 'cash' : m, vals, c, disc);
      } else if (r < 0.82) {
        const bills = DB.all('sales').filter(s => !isReturn(s) && refundLeft(s) > 0); if (!bills.length) continue;
        const s = pick(bills), left = returnLeft(s);
        T.ret(s.id, rnd() < 0.3 ? null : left.map(x => (rnd() < 0.5 ? Math.round(x * rnd() * 1000) / 1000 : 0)), s.cust && rnd() < 0.4 ? 'credit' : rnd() < 0.5 ? 'upi' : 'cash',
          left.map(() => (rnd() < 0.3 ? 'waste' : 'ok')));
      } else if (r < 0.9) DB.put('payments', { id: uid(), date: Date.now(), cust: pick(custs), amt: Math.floor(rnd() * 300) + 1, mode: rnd() < 0.5 ? 'cash' : 'upi' });
      else if (r < 0.96) { // v2.2 stock flows through their own screens
        const f = rnd(), pid = pick(loose), have = stockMap()[pid] || 0;
        if (f < 0.25) DB.put('stock', { id: uid(), date: Date.now(), pid, type: rnd() < 0.5 ? 'in' : 'waste', qty: (rnd() < 0.5 ? 1 : -1) * Math.round(rnd() * 3000) / 1000 });
        else if (f < 0.45 && have > 1) { // packing session: maybe a new size, a few packets, a little loss
          PK = null; if (rnd() < 0.4) newPackItem(DB.get('products', pid), pick([100, 200, 250, 300, 500, 1000]));
          packDialog(pid); $$('[data-pn]').forEach(i => { i.value = String(Math.floor(rnd() * 4)); }); $('#pkLoss').value = String(Math.floor(rnd() * 30)); packSave();
        } else if (f < 0.55) { const x = DB.all('products').find(q => q.packMode === 'pre' && isCombo(q) && (stockMap()[q.id] || 0) >= 1); if (x) { unpackDialog(x.id); NP.val = '1'; NP.ok(); } }
        else if (f < 0.7 && have > 0.5) { sortDialog(pid); $('#so_broken').value = String(Math.floor(rnd() * 200)); $('#so_powder').value = String(Math.floor(rnd() * 100)); $('#so_waste').value = String(1 + Math.floor(rnd() * 100));
          if ($('#sop_broken')) $('#sop_broken').value = '500'; if ($('#sop_powder')) $('#sop_powder').value = '300'; sortSave(pid); }
        else if (f < 0.8) { countStock(pid); NP.val = String(Math.max(0, Math.round(have * 1000) - Math.floor(rnd() * 80))); NP.ok(); }
        else if (f < 0.9 && have > 0.3) { supReturn(pid); $('#srSup').value = 'Fuzz Traders'; $('#srRate').value = '500'; NP.val = '0.2'; NP.ok(); }
        else { NB = { lines: [{ pid, u: 'kg', q: 0.1, raw: '100', r: 900, cond: rnd() < 0.5 ? 'waste' : 'ok' }], mode: rnd() < 0.5 ? 'upi' : 'cash', exp: '' }; drawNoBill(); nbSave(); }
      }
      else { const s = DB.all('sales').filter(x => !isReturn(x) && x.date >= dayStart(Date.now())).pop(); if (s) ACT.cancelBill({ dataset: { id: s.id } }), CONFIRM_CB && ACT.confirmYes(); }
      closeModal();
    }
    const bad = [], near = (a, b, e) => Math.abs(a - b) <= (e || 0.011);
    const sales = DB.all('sales');
    for (const s of sales) {
      const p = salePays(s);
      if (!near(s.total, s.sub - s.disc + s.round)) bad.push(['total≠sub−disc+round', s.no]);
      if (!near(s.due, s.total - s.paid)) bad.push(['due≠total−paid', s.no]);
      if (s.pays && !near(s.paid, p.cash + p.upi + p.card)) bad.push(['paid≠pays', s.no]);
      if (!isReturn(s) && !near(s.sub, s.items.reduce((a, i) => a + i.a, 0), 0.02)) bad.push(['sub≠items', s.no]);
      if (!isReturn(s)) {
        if (refundLeft(s) < 0 || -sales.filter(r => r.ret === s.id).reduce((a, r) => a + r.total, 0) > s.total + 0.001) bad.push(['refund>bill', s.no]);
        const sold = {}, back = {}; for (const it of s.items) sold[it.pid + '|' + it.r] = (sold[it.pid + '|' + it.r] || 0) + it.q;
        for (const r of sales) if (r.ret === s.id) for (const it of r.items) back[it.pid + '|' + it.r] = (back[it.pid + '|' + it.r] || 0) - it.q;
        for (const k in back) if (back[k] > (sold[k] || 0) + 1e-6) bad.push(['returned>sold', s.no, k]);
      }
    }
    // stock and udhaar recomputed here, independently
    const st = {}; for (const p of DB.raw('products')) st[p.id] = +p.opening || 0;
    for (const m of DB.all('stock')) st[m.pid] = (st[m.pid] || 0) + m.qty;
    for (const s of sales) for (const it of s.items) { if (it.cb && it.cb.length) for (const c of it.cb) st[c.pid] -= c.q * it.q; else st[it.pid] = (st[it.pid] || 0) - it.q; }
    const sm = stockMap(); for (const p of DB.raw('products')) if (!isOnSale(p) && !near(sm[p.id] || 0, st[p.id] || 0, 0.002)) bad.push(['stock', p.id, sm[p.id], st[p.id]]);
    const bl = {}; for (const c of DB.raw('customers')) bl[c.id] = +c.opening || 0;
    for (const s of sales) if (s.cust) bl[s.cust] += s.due; for (const p of DB.all('payments')) bl[p.cust] -= p.amt;
    const b = balances(); for (const id in bl) if (!near(b[id] || 0, bl[id], 0.02)) bad.push(['udhaar', id, b[id], bl[id]]);
    const R = calcReport(0, Date.now() + 864e5);
    if (!near(R.cash + R.upi + R.card + R.credit, R.total, 0.05)) bad.push(['cash+upi+card+udhaar≠total', R.cash + R.upi + R.card + R.credit, R.total]);
    if (R.bills + R.returns !== sales.length) bad.push(['bill count']);
    // v2.2: every damaged returned line has its loss move; packing / unpacking / sorting moves of one action keep the total kg
    for (const s of sales) if (isReturn(s)) for (const it of s.items) if (it.cond === 'waste' && !DB.all('stock').some(m => m.ref === s.id && m.type === 'waste')) bad.push(['damaged return without loss', s.no]);
    const refs = {};
    for (const m of DB.all('stock')) if (m.ref && (m.type === 'pack' || m.type === 'unpack' || m.type === 'grade')) {
      const x = DB.get('products', m.pid), kg = !x ? 0 : isCombo(x) ? m.qty * x.combo.reduce((a, c) => a + num(c.q), 0) : x.unit === 'kg' ? m.qty : 0;
      refs[m.ref] = (refs[m.ref] || 0) + kg;
    }
    for (const k in refs) if (Math.abs(refs[k]) > 1e-6) bad.push(['packing / sorting changed total kg', k, refs[k]]);
    if (new Set(sales.map(s => s.no)).size !== sales.length) bad.push(['same bill number twice']);
    return { bad, bills: R.bills, returns: R.returns };
  }, FUZZ);
  check(`invariants hold (${inv.bills} bills, ${inv.returns} returns)`, inv.bad.length === 0 && inv.bills > FUZZ.n * 0.35 && inv.returns > FUZZ.n * 0.08, inv.bad.slice(0, 8));

  console.log('\n— One POS window at a time');
  const p2 = await ctx.newPage(); p2.errors = []; allErrors.push(p2.errors);
  p2.on('pageerror', e => p2.errors.push('pageerror: ' + e.message));
  await p2.goto(APP_URL); await p2.waitForSelector('#lockscreen');
  check('second window waits: "already open in another window" (3 languages)', /another window/.test(await p2.textContent('#lockscreen')) && /બીજી વિન્ડો/.test(await p2.textContent('#lockscreen')));
  const salesBefore = await ev(() => DB.all('sales').length);
  await p2.click('#useHere'); await p2.waitForSelector('.tile');
  await page.waitForSelector('#lockscreen', { timeout: 5000 }).catch(() => {});
  check('"Use here" moves the POS to the new window, the old one stops', await page.isVisible('#lockscreen') && await ev(() => TAB.lost));
  check('new window has all the data', await p2.evaluate(() => DB.all('sales').length) === salesBefore);
  await p2.close();
  await page.click('#useHere'); await page.waitForSelector('.tile');
  check('old window can take the POS back', await ev(() => !TAB.lost && !document.querySelector('#lockscreen')));
  await page.reload(); await page.waitForSelector('.tile');
  check('reloading the only window does not lock it', !(await page.isVisible('#lockscreen')));
  await page.screenshot({ path: OUT + 'audit-end.png' });

  /* ================= upgrade from v1.0 data ================= */
  console.log('\n— Upgrade: data made by v1.0');
  {
    const seedFile = OUT + 'v1-seed.html';
    fs.writeFileSync(seedFile, `<!doctype html><script>
      const r = indexedDB.open('sukhamevaPOS', 1);
      r.onupgradeneeded = () => { const d = r.result; for (const c of ['products','customers','sales','payments','stock','expenses','supay']) d.createObjectStore(c, { keyPath: 'id' }); d.createObjectStore('kv', { keyPath: 'k' }); };
      r.onsuccess = () => {
        const d = r.result, tx = d.transaction(['products','customers','sales','payments','kv'], 'readwrite'), now = Date.now();
        tx.objectStore('products').put({ id: 'p_kaju', name: { en: 'Cashew (Kaju)', gu: 'કાજુ', hi: 'काजू' }, cat: 'dry', unit: 'kg', price: 900, cost: 760, icon: '🥜', gst: 5, hsn: '0801', opening: 10, low: 2, active: true, sort: 0, updatedAt: 1 });
        tx.objectStore('customers').put({ id: 'c1', name: 'Old Customer', phone: '9825012345', addr: '', opening: 100, created: now - 9e8, updatedAt: 1 });
        const it = { pid: 'p_kaju', nm: { en: 'Cashew (Kaju)', gu: 'કાજુ', hi: 'काजू' }, u: 'kg', q: 0.5, r: 900, a: 450, c: 760, g: 5, tx: 0 };
        tx.objectStore('sales').put({ id: 's1', no: '1', date: now - 3600e3, items: [it], sub: 450, disc: 0, round: 0, total: 450, mode: 'cash', paid: 450, due: 0, given: 500, cust: '', custName: '', custGst: '', tax: 0, dev: '', updatedAt: 1 });
        tx.objectStore('sales').put({ id: 's2', no: '2', date: now - 1800e3, items: [{ ...it, q: 1, a: 900 }], sub: 900, disc: 0, round: 0, total: 900, mode: 'credit', paid: 0, due: 900, given: 0, cust: 'c1', custName: 'Old Customer', custGst: '', tax: 0, dev: '', updatedAt: 1 });
        tx.objectStore('payments').put({ id: 'pay1', date: now - 600e3, cust: 'c1', amt: 200, mode: 'cash', updatedAt: 1 });
        tx.objectStore('kv').put({ k: 'settings', v: { shop: 'Old Shop', lang: 'gu', paper: '58', pin: '', dev: '', askCust: false, sync: { url: '', shop: '', key: '', auto: true } } });
        tx.objectStore('kv').put({ k: 'seeded', v: 1 });
        tx.oncomplete = () => { d.close(); document.title = 'seeded'; };
      };
    </script>`);
    const { page: u } = await open();
    await u.goto('file://' + path.resolve(seedFile)); await u.waitForFunction(() => document.title === 'seeded');
    await u.goto(APP_URL); await u.waitForSelector('.tile');
    const up = await u.evaluate(() => ({
      wizard: !!document.querySelector('[data-act="wizNext"]'), lang: LANG, shop: CFG.shop, label: CFG.label.size, mail: !!CFG.mail.smtp,
      bills: DB.all('sales').length, bal: balances().c1, stores: [...DB.idb.objectStoreNames].includes('closings'), ver: DB.idb.version,
      total: calcReport(0, Date.now() + 1).total, cash: calcReport(0, Date.now() + 1).cash, credit: calcReport(0, Date.now() + 1).credit,
      bill: (() => { const d = document.createElement('div'); d.innerHTML = billHtml(DB.get('sales', 's1')); return d.textContent.replace(/\s+/g, ' '); })()
    }));
    check('v1 data opens without the setup wizard, in Gujarati, shop name kept', !up.wizard && up.lang === 'gu' && up.shop === 'Old Shop', up);
    check('v1 settings get the new defaults (labels, email)', up.label === '50x25' && up.mail);
    check('database upgraded (v2, day close store added)', up.ver === 2 && up.stores);
    check('v1 bills, udhaar and report correct (₹1350, udhaar ₹800)', up.bills === 2 && up.bal === 800 && up.total === 1350 && up.cash === 450 && up.credit === 900, up);
    check('v1 bill reprint shows the change (₹500 given → ₹50)', /Give back\s*50\.00/.test(up.bill) && /Cash given by customer\s*500\.00/.test(up.bill), up.bill.slice(-220));
    await u.evaluate(() => DB.put('closings', { id: 'cl_up', day: ymd(Date.now()), dev: '', counted: 1, expected: 1, diff: 0, keep: 0 }));
    await u.waitForTimeout(200); await u.reload(); await u.waitForSelector('.tile');
    check('day close can be saved on upgraded data', await u.evaluate(() => DB.all('closings').length) === 1);
  }

  await browser.close();
  process.exit(finish(allErrors.flat()));
})().catch(e => { console.error('CRASH', e); process.exit(1); });
