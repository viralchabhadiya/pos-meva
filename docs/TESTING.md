# Testing

## Automated
Needs Node 18+ (Node 22 used), Playwright with Chromium, PHP 8 with pdo_sqlite, OpenSSL, and `@zxing/library` for the barcode test.
```bash
npm install --no-save playwright @zxing/library && npx playwright install chromium
node tests/i18n.check.js            # every word in English, Gujarati, Hindi (439 words)
node tests/e2e.test.js              # a full shop day in the browser (95 checks)
node tests/native.test.js           # desktop-app and mobile-app code paths (20 checks)
node tests/barcode.test.js          # printed barcodes read back with a barcode reader (12 checks)
node tests/smtp.test.js             # email: plain / STARTTLS / SSL + PHP endpoint (16 checks)
node tests/sync.test.js             # Node server: 2 devices, email, offline PWA (20 checks)
BACKEND=php node tests/sync.test.js # PHP server (18 checks)
```
Each prints ✔ / ✖ per check and ends with `RESULT: PASS` (exit 0) or `RESULT: FAIL` (exit 1). Screenshots → `tests/out/`.
GitHub Actions runs all of them on every push, before building the apps.

| Suite | What it proves |
|---|---|
| `e2e` | setup wizard; weight / rupee / piece billing; MRP saving; stepper; discount; cash with notes and change; voice; print; USB scanner (packet, repeat, weight label, scan during a dialog, unknown code → new item); hold & resume; open bill survives restart; split payment; udhaar with new customer; wholesale rate; udhaar limit; repeat last bill; bill filters; return; cancel; stock in (galla/bank, expiry); wastage; make packets; weight labels; gift box made when sold; supplier dues; change rates; rate list WhatsApp; khata payment; ledger; reminder; expense; report numbers; day close & next day opening; Excel; Gujarati keyboard (scanner + keypad); stock warning; GST-off profit; reprint udhaar; duplicate phone; discounted return; CSV safety; scan into a form box; delete warning; scanner test in settings; PIN (also leading 0); Gujarati & Hindi screens; backup, delete all, restore; receipt; phone layout |
| `native` | desktop: print through app, direct print, SMTP email, offline outbox, daily email once. Mobile: share bill, backup file, rate list, WhatsApp link |
| `barcode` | EAN-13 item / weight / branded codes and Code 128 decode to the same text; scale weight and price stickers parse correctly |
| `smtp` | `server/smtp.js` in 3 security modes with login, Unicode subject, ₹ text, attachment, wrong password; PHP endpoint |
| `sync` | wrong password, push/pull, no duplicate items, price change, bill numbers, stock, cancelled bill, day close, email through server, server backup, path traversal / hidden config, PWA offline cache and offline start (Node) |

## Manual checklist (at the shop, with real hardware)
- [ ] Desktop icon opens the POS; setup wizard; shop name on top.
- [ ] Switch EN / ગુ / हि — every screen changes.
- [ ] USB scanner: scan a packet on the Sell screen without clicking anything → added. Also with Windows keyboard set to Gujarati.
- [ ] Kaju 250 g → ₹ correct; "₹100 of badam" → grams correct.
- [ ] Cash: tap ₹500 for ₹380 → "Give back ₹120"; voice speaks it.
- [ ] Bill on the real thermal printer: width OK, Gujarati readable. Desktop app: "Print directly" works.
- [ ] Label printer: 50×25 label prints; scanning the printed label adds the right weight & price.
- [ ] Weighing scale with stickers: set prefix/PLU in Settings → scan sticker → right weight.
- [ ] UPI QR scanned with a phone UPI app shows shop name and amount.
- [ ] Udhaar → Khata → money received → WhatsApp reminder.
- [ ] Stock in from galla → day close expected cash goes down by that amount.
- [ ] Day close: count notes → matches; next morning opening cash = cash kept.
- [ ] Email report arrives (Gmail App Password); unplug internet → report waits → plug in → arrives.
- [ ] PIN: staff cannot open Report / Settings or cancel bills.
- [ ] Backup → restore on another PC → same bills.
- [ ] (Sync) two counters A and B; bill on A appears on B.
- [ ] Phone app: install APK, bill, print via RawBT, backup to Drive.
