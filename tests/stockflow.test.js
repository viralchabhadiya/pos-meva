/* v2.2 stock flows — the owner's three stories, through the screens:
 * 1. 50 kg kaju → packets of 200 g, 250 g, 300 g, 500 g, 1 kg + loose; open packets back to loose
 * 2. goods coming back: good / damaged, cash / UPI refund, expiry, without bill, to the supplier; galla stays right
 * 3. 50 kg akhrot: 48 kg sold, broken pieces & powder sold cheaper, dust thrown, stock count, loss report
 * Run: node tests/stockflow.test.js → "RESULT: PASS" */
const { chromium } = require('playwright');
const { OUT, checker, openApp, load, scan, txt } = require('./helpers');
const { check, finish } = checker();
const r3 = n => Math.round(n * 1000) / 1000;

(async () => {
  const browser = await chromium.launch();
  const { page } = await openApp(browser);
  await load(page);
  const ev = (f, a) => page.evaluate(f, a);
  const click = s => page.locator(s).first().click();
  const go = s => click(`#nav [data-s="${s}"]`);
  const sm = () => ev(() => stockMap());
  const today = () => ev(() => calcReport(dayStart(Date.now()), addDays(dayStart(Date.now()), 1)));
  await ev(() => {
    window.T = { sell(lines, m, vals, cust) { // a bill the way the Sell screen makes it
      closeModal(); S.cart = []; S.cust = cust || ''; S.disc = 0;
      for (const [pid, q, rate] of lines) { const p = DB.get('products', pid); addLine(p, q, rate == null ? priceFor(p) : rate, null); }
      const no = nextBillNo(); startPay(m); Object.assign(PAY, vals || {}); payComplete(); closeModal();
      return DB.all('sales').find(s => s.no === no);
    } };
  });

  /* ============ 1. packing ============ */
  console.log('\n— Story 1: 50 kg kaju → packets of 5 sizes + loose');
  await ev(() => { DB.put('stock', { id: 'in_kaju', date: Date.now(), pid: 'p_kaju', type: 'in', qty: 40, rate: 760, amount: 30400, paid: 30400, supplier: 'Mandi Traders', payMode: 'bank' }); });
  check('kaju loose: 50 kg', (await sm()).p_kaju === 50);
  await go('stock'); await ev(() => itemDetail('p_kaju'));
  check('loose item window has Packing, Sort, Count stock, Return to supplier', await page.isVisible('[data-act="packStation"]') && await page.isVisible('[data-act="sortGrade"]') && await page.isVisible('[data-act="countStock"]') && await page.isVisible('[data-act="supReturn"]'));
  await click('[data-act="packStation"]');
  check('packing window lists the existing 250 g packet', /250g/.test(await page.textContent('#modalBox tbody')));
  for (const g of [200, 300, 500, 1000]) await click(`[data-act="packAddSize"][data-g="${g}"]`);
  const sizes = await ev(() => packSizesOf('p_kaju').map(x => ({ id: x.id, g: gramsOf(x), price: x.price, en: x.name.en, gu: x.name.gu, code: x.barcode })));
  check('4 new sizes made with names, price and barcode', sizes.length === 5 && sizes.find(x => x.g === 200).price === 180 && sizes.find(x => x.g === 1000).en === 'Cashew (Kaju) 1kg Pack'
    && /200 ગ્રામ પેકેટ/.test(sizes.find(x => x.g === 200).gu) && sizes.every(x => /^29\d{11}$/.test(x.code)), sizes);
  const id = g => sizes.find(x => x.g === g).id;
  for (const [g, n] of [[200, 40], [250, 40], [300, 20], [500, 20], [1000, 10]]) await page.fill(`[data-pn="${id(g)}"]`, String(n));
  await page.fill('#pkLoss', '50'); await page.locator('#pkLoss').dispatchEvent('input');
  check('window shows 130 packets, uses 44.05 kg, 5.95 kg loose left', /130 packets · uses 44.05 kg/.test(txt(await page.textContent('#pkSum'))) && /5.95 kg/.test(await page.textContent('#pkSum')), txt(await page.textContent('#pkSum')));
  await page.screenshot({ path: OUT + 'v22-packing.png' });
  const printed0 = await ev(() => window.__printed);
  await click('[data-act="packSave"]'); await page.waitForTimeout(200);
  let s = await sm();
  check('stock: loose 5.95 kg; packets 40 / 50 / 20 / 20 / 10', s.p_kaju === 5.95 && s[id(200)] === 40 && s[id(250)] === 50 && s[id(300)] === 20 && s[id(500)] === 20 && s[id(1000)] === 10, [s.p_kaju, s[id(200)], s[id(250)]]);
  check('packing loss 50 g booked as wastage (packing loss)', await ev(() => DB.all('stock').some(m => m.pid === 'p_kaju' && m.type === 'waste' && m.reason === 'packing' && m.qty === -0.05)));
  check('labels for all 130 packets printed in one go', await ev(() => window.__printed) === printed0 + 1 && (await ev(() => (window.__printHtml.match(/class="lbl"/g) || []).length)) === 130);
  await go('sell');
  const code500 = sizes.find(x => x.g === 500).code;
  await scan(page, code500);
  check('scanning the new 500 g packet adds it (₹450)', await ev(() => S.cart.length === 1 && cartTotals().total === 450));
  await ev(() => { S.cart = []; renderCart(); });
  await ev(i => T.sell([['p_kaju', 0.25], [i, 1]], 'cash'), id(500));
  s = await sm(); check('loose and packets sold side by side', s.p_kaju === 5.7 && s[id(500)] === 19, [s.p_kaju, s[id(500)]]);
  await go('stock'); await ev(i => itemDetail(i), id(1000));
  check('packet window has Open packets, no Packing / supplier return', await page.isVisible('[data-act="unpack"]') && !(await page.isVisible('[data-act="packStation"]')) && !(await page.isVisible('[data-act="supReturn"]')));
  await click('[data-act="unpack"]'); await page.keyboard.type('2'); await page.keyboard.press('Enter');
  s = await sm(); check('open 2 × 1 kg packets → loose +2 kg', s.p_kaju === 7.7 && s[id(1000)] === 8, [s.p_kaju, s[id(1000)]]);
  check('no kaju lost or made up: loose + packets × weight + sold + loss = 50 kg + 10 sample packets (52.5 kg)', await ev(ids => {
    const m = stockMap(); let kg = m.p_kaju;
    for (const x of packSizesOf('p_kaju')) kg += (m[x.id] || 0) * num(x.combo[0].q);
    for (const b of DB.all('sales')) for (const it of b.items) { if (it.pid === 'p_kaju') kg += it.q; const x = DB.get('products', it.pid); if (x && isPacketOf(x, 'p_kaju')) kg += it.q * num(x.combo[0].q); }
    for (const w of DB.all('stock')) if (w.pid === 'p_kaju' && w.type === 'waste') kg -= w.qty;
    return Math.abs(kg - 52.5) < 1e-6;
  }));

  /* ============ 2. returns ============ */
  console.log('\n— Story 2: goods coming back');
  await ev(() => DB.put('customers', { id: 'c_ram', name: 'Ramesh', phone: '9876543210', created: Date.now(), opening: 0, type: 'retail' }));
  const bill = await ev(() => T.sell([['p_kajupack250', 2], ['p_kaju', 0.5]], 'cash', null, 'c_ram'));
  const before = { st: await sm(), R: await today() };
  await go('bills'); await ev(i => viewBill(i), bill.id); await click('[data-act="returnBill"]');
  await page.fill('[data-ri="0"]', '1'); await page.locator('[data-ri="0"]').dispatchEvent('input');
  await page.fill('[data-ri="1"]', '200'); await page.locator('[data-ri="1"]').dispatchEvent('input');
  await click('[data-act="retCond"][data-i="1"]');
  check('return line marked Damaged', /Damaged/.test(await page.textContent('[data-act="retCond"][data-i="1"]')));
  await click('[data-act="retMode"][data-m="upi"]');
  const exp = await ev(() => ymd(addDays(Date.now(), 20)));
  await page.fill('#retExp', exp);
  await page.screenshot({ path: OUT + 'v22-return.png' });
  await click('[data-act="retSave"]'); await page.waitForTimeout(150);
  const ret = await ev(i => DB.all('sales').find(r => r.ret === i), bill.id);
  const after = { st: await sm(), R: await today() };
  check('refund ₹420 by UPI (240 packet + 180 kaju), not from galla', ret.total === -420 && ret.pays.upi === -420 && ret.pays.cash === 0 && ret.mode === 'upi', ret.pays);
  check('galla (cash in drawer) unchanged, UPI down by 420', after.R.drawerIn === before.R.drawerIn && Math.round(before.R.upi - after.R.upi) === 420, [before.R.drawerIn, after.R.drawerIn]);
  check('good packet back in stock (+1)', after.st.p_kajupack250 === before.st.p_kajupack250 + 1);
  check('damaged kaju NOT back in stock, counted as loss', after.st.p_kaju === before.st.p_kaju && await ev(i => DB.all('stock').some(m => m.ref === i && m.type === 'waste' && m.reason === 'returned' && m.qty === -0.2), ret.id) && after.R.waste > before.R.waste);
  check('expiry of the returned packet in Expiry alerts', await ev(e => expiryAlerts().some(a => a.pid === 'p_kajupack250' && a.exp === e), exp));
  check('return slip says Damaged', /Damaged/.test(await ev(i => billHtml(DB.get('sales', i)), ret.id)));
  await ev(() => closeModal());
  const bill2 = await ev(() => T.sell([['p_badam', 1]], 'cash'));
  const d0 = (await today()).drawerIn;
  await ev(i => { returnBill(i); RET.lines[0].q = 0.5; RET.mode = 'cash'; saveReturn(); closeModal(); }, bill2.id);
  check('cash refund comes out of the galla (₹400)', Math.round(d0 - (await today()).drawerIn) === 400);
  await ev(i => { ACT.cancelBill({ dataset: { id: i } }); ACT.confirmYes(); }, bill.id);
  check('cancelling the bill also removes its return and the damaged-goods loss', await ev(r => !DB.all('sales').some(x => x.id === r) && !DB.all('stock').some(m => m.ref === r), ret.id));
  // without bill
  await go('bills'); await click('[data-act="noBillReturn"]');
  await page.fill('#nbQ', 'pista'); await click('[data-act="nbAdd"]');
  await page.fill('[data-nq="0"]', '250'); await page.locator('[data-nq="0"]').dispatchEvent('input');
  await page.fill('#nbQ', code500); await page.locator('#nbQ').dispatchEvent('input');
  check('scanning a barcode into the search adds the packet', await ev(() => NB.lines.length === 2));
  await click('[data-act="nbCond"][data-i="1"]');
  check('refund shown ₹800 (250 g pista 350 + packet 450)', /₹800/.test(await page.textContent('#nbAmt')), await page.textContent('#nbAmt'));
  const sb = await sm();
  await click('[data-act="nbSave"]'); await page.waitForTimeout(150);
  const nb = await ev(() => DB.all('sales').filter(r => isReturn(r) && !r.ret).pop());
  const sa = await sm();
  check('return without bill saved: R-number, ₹800 cash', nb && /^R\d+$/.test(nb.no) && nb.total === -800 && nb.pays.cash === -800 && Math.abs(nb.total - (nb.sub - nb.disc + nb.round)) < 0.011, nb && [nb.no, nb.total]);
  check('pista +250 g back; damaged packet not back', r3(sa.p_pista - sb.p_pista) === 0.25 && sa[id(500)] === sb[id(500)]);
  await ev(() => closeModal());
  // to the supplier
  await ev(() => DB.put('stock', { id: 'in_badam', date: Date.now(), pid: 'p_badam', type: 'in', qty: 20, rate: 680, amount: 13600, paid: 0, supplier: 'Ravi Traders', payMode: 'bank' }));
  const b0 = (await sm()).p_badam;
  await go('stock'); await ev(() => itemDetail('p_badam')); await click('[data-act="supReturn"]');
  check('supplier and last buy rate filled in', await page.inputValue('#srSup') === 'Ravi Traders' && await page.inputValue('#srRate') === '680');
  await page.fill('#srNote', 'insects'); await page.keyboard.press('Tab'); await page.click('#npv');
  await page.keyboard.type('2'); await page.keyboard.press('Enter');
  check('2 kg back to supplier: stock −2, owed ₹13,600 → ₹12,240', r3(b0 - (await sm()).p_badam) === 2 && await ev(() => supplierTotals().find(x => x.name === 'Ravi Traders').due) === 12240);
  await click('[data-act="stockTab"][data-t="sup"]'); await click('tr[data-act="supLedger"] >> text=Ravi Traders');
  check('supplier ledger shows the return', /Return to supplier/.test(await page.textContent('#modalBox')));
  await ev(() => closeModal());

  /* ============ 3. sorting & loss ============ */
  console.log('\n— Story 3: 50 kg akhrot, 48 kg sold, broken / powder / dust');
  await ev(() => { const p = DB.get('products', 'p_akhrot'); p.opening = 0; DB.put('products', p);
    DB.put('stock', { id: 'in_akh', date: Date.now(), pid: 'p_akhrot', type: 'in', qty: 50, rate: 980, amount: 49000, paid: 49000, supplier: 'Ravi Traders', payMode: 'bank' }); });
  for (const kg of [20, 18, 10]) await ev(k => T.sell([['p_akhrot', k]], 'cash'), kg);
  check('48 kg sold, 2 kg left', (await sm()).p_akhrot === 2);
  await go('stock'); await ev(() => itemDetail('p_akhrot')); await click('[data-act="sortGrade"]');
  check('suggested price: broken 60 %, powder 40 % of ₹1200', await page.inputValue('#sop_broken') === '720' && await page.inputValue('#sop_powder') === '480');
  await page.fill('#so_broken', '1200'); await page.fill('#so_powder', '300'); await page.fill('#so_waste', '400'); await page.locator('#so_waste').dispatchEvent('input');
  check('window: 1.9 kg taken out, 100 g left', /1.9 kg/.test(await page.textContent('#soSum')) && /100 g/.test(await page.textContent('#soSum')), txt(await page.textContent('#soSum')));
  await page.fill('#soNote', 'bhusa'); await page.screenshot({ path: OUT + 'v22-sort.png' });
  await click('[data-act="sortSave"]'); await page.waitForTimeout(150);
  const by = await ev(() => ({ b: byProductsOf('p_akhrot', 'broken')[0], p: byProductsOf('p_akhrot', 'powder')[0], s: stockMap() }));
  check('new items: "Walnut (Akhrot) Broken" ₹720 and Powder ₹480, buy price ₹980', by.b && by.b.name.en === 'Walnut (Akhrot) Broken' && by.b.price === 720 && by.b.cost === 980 && by.p.price === 480 && by.b.name.gu.includes('તૂટેલા'));
  check('stock: akhrot 100 g, broken 1.2 kg, powder 300 g', by.s.p_akhrot === 0.1 && by.s[by.b.id] === 1.2 && by.s[by.p.id] === 0.3);
  await ev(() => itemDetail('p_akhrot')); await click('[data-act="countStock"]');
  await page.keyboard.type('0');
  check('count stock: "Short 100 g"', /Short 100 g/.test(await page.textContent('#nph')), await page.textContent('#nph'));
  await page.keyboard.press('Enter');
  check('shortage booked as loss (count shortage), akhrot now 0', (await sm()).p_akhrot === 0 && await ev(() => DB.all('stock').some(m => m.pid === 'p_akhrot' && m.reason === 'count' && m.qty === -0.1)));
  await ev(b => T.sell([[b, 1]], 'cash'), by.b.id);
  check('broken pieces sold by weight (1 kg = ₹720)', await ev(b => DB.all('sales').some(x => x.items.some(i => i.pid === b && i.a === 720)), by.b.id));
  const L = await ev(() => lossRows(dayStart(Date.now()), addDays(dayStart(Date.now()), 1)).find(x => x.pid === 'p_akhrot'));
  check('loss report: bought 50, sold 48, broken/powder 1.5, waste 0.5 kg, 1 %, ₹490', L && L.bought === 50 && L.sold === 48 && L.by === 1.5 && L.waste === 0.5 && L.pct === 1 && L.loss === 490, L);
  check('reasons: sorting dust 0.4 kg, count shortage 0.1 kg', L && L.why.sort === 0.4 && L.why.count === 0.1);
  const K = await ev(() => lossRows(dayStart(Date.now()), addDays(dayStart(Date.now()), 1)).find(x => x.pid === 'p_kaju'));
  // sold 0.25 loose + 0.5 (500 g packet) − 0.5 (packet returned without bill); loss: packing 50 g + damaged 500 g packet
  // (the damaged 200 g return went away with its cancelled bill)
  check('kaju row: packets counted in kg, net of returns; packing + returned-damaged loss', K && K.sold === 0.25 && K.waste === 0.55 && K.pct === 1.4 && K.why.packing === 0.05 && K.why.returned === 0.5, K);
  await go('report');
  check('Report shows the Loss & sorting table', /Loss & sorting/.test(await page.textContent('#main')) && /Walnut \(Akhrot\)/.test(await page.textContent('#main')));
  await page.evaluate(() => { const m = document.getElementById('main'); m.scrollTop = m.scrollHeight; }); await page.waitForTimeout(200);
  await page.screenshot({ path: OUT + 'v22-loss-report.png' });
  check('profit counts the loss: wastage in report ≥ ₹490 + kaju losses', (await today()).waste >= 490);
  await go('stock'); await ev(() => itemDetail('p_akhrot'));
  check('stock history shows sorting', /Sort \/ grade/.test(await page.textContent('#modalBox')) || /Sorting dust/.test(await page.textContent('#modalBox')));
  await ev(() => closeModal());
  await ev(() => { LANG = 'gu'; render(); itemDetail('p_kaju'); });
  check('Gujarati: પેકિંગ, છટણી tiles', /પેકિંગ/.test(await page.textContent('#modalBox')) && /છટણી/.test(await page.textContent('#modalBox')));
  await ev(() => { closeModal(); LANG = 'en'; render(); });

  await browser.close();
  process.exit(finish(page.errors));
})().catch(e => { console.error('CRASH', e); process.exit(1); });
