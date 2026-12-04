/* Do the barcodes we print really scan? Draws every kind of code we make and reads it back with ZXing
 * (the barcode reader used in many scanner apps). Needs: npm install --no-save @zxing/library
 * Run: node tests/barcode.test.js */
const { chromium } = require('playwright');
const { checker, openApp, load } = require('./helpers');
const { check, finish } = checker();

(async () => {
  const zx = require.resolve('@zxing/library/umd/index.min.js');
  const browser = await chromium.launch();
  const { page } = await openApp(browser);
  await load(page);
  await page.addScriptTag({ path: zx });
  const decode = code => page.evaluate(async c => {
    const svg = BARCODE.svg(c, { height: 60 });
    const img = new Image(); img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    await img.decode();
    const vb = svg.match(/viewBox="0 0 (\d+) (\d+)"/), w = +vb[1] * 3, h = 180;
    const cv = document.createElement('canvas'); cv.width = w + 40; cv.height = h + 40;
    const g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height); g.imageSmoothingEnabled = false; g.drawImage(img, 20, 20, w, h);
    const d = g.getImageData(0, 0, cv.width, cv.height), lum = new Uint8ClampedArray(cv.width * cv.height);
    for (let i = 0; i < lum.length; i++) lum[i] = (d.data[i * 4] + d.data[i * 4 + 1] + d.data[i * 4 + 2]) / 3;
    const Z = ZXing;
    const src = new Z.RGBLuminanceSource(lum, cv.width, cv.height);
    const hints = new Map(); hints.set(Z.DecodeHintType.TRY_HARDER, true);
    try { const r = new Z.MultiFormatReader().decode(new Z.BinaryBitmap(new Z.HybridBinarizer(src)), hints); return { text: r.getText(), fmt: Z.BarcodeFormat[r.getBarcodeFormat()] }; }
    catch (e) { return { err: String(e) }; }
  }, code);

  const cases = [
    ['2900000000018', 'EAN_13', 'sample packet code'],
    [await page.evaluate(() => newItemCode()), 'EAN_13', 'new item code (29…)'],
    [await page.evaluate(() => weightLabelCode(DB.get('products', 'p_kaju'), 340)), 'EAN_13', 'weight label 340 g (28…)'],
    [await page.evaluate(() => weightLabelCode(DB.get('products', 'p_badam'), 1250)), 'EAN_13', 'weight label 1.25 kg'],
    ['8901725181222', 'EAN_13', 'branded product EAN'],
    ['KAJU-W320-A1', 'CODE_128', 'text code (Code 128)'],
    ['123456789012345', 'CODE_128', 'long number (Code 128 set C)'],
    ['A1b2-C3', 'CODE_128', 'mixed text']
  ];
  for (const [code, fmt, label] of cases) {
    const r = await decode(code);
    check(`${label}: ${code} reads back as ${fmt}`, r.text === code && r.fmt === fmt, r);
  }
  // the code read back from a weight label gives the right item and weight
  const w = await page.evaluate(() => { const c = weightLabelCode(DB.get('products', 'p_kaju'), 340), x = parseWeightLabel(c); return [x.p.id, x.q]; });
  check('weight label → kaju, 0.34 kg', w[0] === 'p_kaju' && w[1] === 0.34, w);
  // weighing-scale sticker (prefix 20, PLU 5 digits, weight in grams)
  const s = await page.evaluate(() => { CFG.scaleLabel = { on: true, prefix: '20', plu: 5, value: 'weight' }; const c = BARCODE.makeEan('20' + '00102' + '01500'); const x = parseWeightLabel(c); return [x.p.id, x.q]; });
  check('scale sticker 20-00102-01500 → badam 1.5 kg', s[0] === 'p_badam' && s[1] === 1.5, s);
  const pr = await page.evaluate(() => { CFG.scaleLabel = { on: true, prefix: '21', plu: 5, value: 'price' }; const c = BARCODE.makeEan('21' + '00101' + '22500'); const x = parseWeightLabel(c); return [x.p.id, x.q, x.a]; });
  check('price sticker → kaju ₹225 = 0.25 kg', pr[0] === 'p_kaju' && pr[1] === 0.25 && pr[2] === 225, pr);
  await browser.close();
  process.exit(finish(page.errors));
})().catch(e => { console.error('CRASH', e); process.exit(1); });
