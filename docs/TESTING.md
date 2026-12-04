# Testing

## Automated (developer)
Needs Node 18+ and Playwright with Chromium.
```bash
node tests/e2e.test.js              # full shop day in one browser (56 checks)
node tests/native.test.js           # desktop-app and mobile-app code paths (12 checks)
node tests/sync.test.js             # Node sync server + two browsers (15 checks)
BACKEND=php node tests/sync.test.js # same with the PHP sync server (needs php with pdo_sqlite)
```
Each prints ✔ / ✖ per check and ends with `RESULT: PASS` (exit code 0) or `RESULT: FAIL` (exit code 1).
Screenshots go to `tests/out/`. GitHub Actions runs all of them on every push before building the apps.

`e2e.test.js` covers: product tiles, weight entry (250 g = ₹225), rupee entry (₹200 badam = 250 g), pack sale,
cash with change, print call, udhaar with new customer and part payment, bills list & view, stock after sale,
maal aaya with supplier/paid/expiry, wastage with reason, expiry banner, supplier pending, pack builder (cost and
"can make"), khata balance, money received, ledger, WhatsApp reminder link, expense, report numbers
(sale, profit, cash in drawer), Gujarati & Hindi screens, settings save, PIN lock (wrong + right PIN), UPI QR,
backup download, data after reload, receipt with GST split.

`sync.test.js` covers: wrong password, first push, second device pull (no duplicate items), sale + price change on
device B arriving on A, bill-number continuation, stock after sync, cancelled bill sync, server files & daily backup,
path-traversal blocked.

### Translation check
```bash
cd app && node -e "eval(require('fs').readFileSync('i18n.js','utf8').replace('const I18N','global.I18N'));
const en=Object.keys(I18N.en);for(const L of ['gu','hi'])console.log(L,'missing:',en.filter(k=>!I18N[L][k]).join(' ')||'none')"
```

## Manual checklist (before giving to a shop)
- [ ] Open with Desktop icon; shop name shows at top.
- [ ] Switch EN / ગુ / हि — all words change, nothing in English left except numbers/UPI.
- [ ] Kaju 250 g → ₹ correct. Badam "₹100" → grams correct. Pack sale reduces kaju stock.
- [ ] Cash 500 for ₹380 → "give back ₹120". Print on the real thermal printer: width OK, Gujarati readable.
- [ ] UPI QR scanned with a phone UPI app shows shop name and amount.
- [ ] Udhaar bill → Khata shows balance → money received → balance down → WhatsApp reminder opens.
- [ ] Maal aaya 10 kg → stock +10; wastage 0.5 kg → stock −0.5; report profit includes wastage.
- [ ] Set PIN → Lock → Report asks PIN; staff cannot cancel bill.
- [ ] Backup file downloads; restore on another PC shows same bills.
- [ ] Close and reopen PC → data still there.
- [ ] (If sync) two PCs with counter codes A and B; bill on A appears on B within a minute.
- [ ] Windows app: installs, Desktop icon, print + ⚡ direct print, WhatsApp opens in browser.
- [ ] Android app: installs from APK, Print → Share → RawBT prints, Backup → Drive, sync with server address.
- [ ] iPhone (if signed): opens, bills, sync over https.
