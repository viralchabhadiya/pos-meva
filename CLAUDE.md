# Project memory — Sukhameva POS

Read this first before changing anything.

## What this is
Offline-first POS for small **dry fruit (sukha meva) shops** in India (Gujarat). Users have little English and little
computer experience → the UI must stay **very simple**: big buttons, emoji + one word, number pads, no typing where a tap works.
Languages: English (default), Gujarati, Hindi — every visible word goes through `t('key')`.

## Rules (decided with the owner — keep them)
1. **No build step, no frameworks, no npm packages in the app.** Plain `app/index.html` + `style.css` + `i18n.js` + `app.js`.
   It must work by double-clicking `index.html` (file://) in Edge/Chrome, fully offline.
2. **Server is optional** and has **zero dependencies**: `server/server.js` (Node 18+) and `server-php/api/sync.php`
   (PHP 7.4+, PDO SQLite) speak the same protocol — change both together.
2b. **Apps wrap `app/`, never fork it.** `desktop/` (Electron) and `mobile/` (Capacitor 9, Node 24) copy `../app` at build.
   Platform differences live only in `NATIVE` checks in app.js and in `desktop/main.js` / `preload.js`.
   `mobile/android` and `mobile/ios` are generated (not committed); CI makes them (`.github/workflows/build-apps.yml`).
3. Every new text → add the key to **all three** blocks in `app/i18n.js` (en, gu, hi). Check with the key script in docs/TESTING.md.
4. Never store a running total that two PCs could both change. **Stock and udhaar are always calculated** from records
   (`stockMap()`, `balances()`), so sync merge is simply "newest `updatedAt` wins" per record.
5. Never hard-delete synced records: set `deleted: 1` via `DB.del()` (so the delete syncs). Cancelled bill = deleted sale.
6. A sale stores a **snapshot** of names, rate, cost, GST, HSN and pack contents (`cb`) — later item edits must not change old bills.
7. Owner-only actions go through `needPin()`: Report, Settings, cancel bill, edit/delete records.
8. Keep `APP_VERSION` (app.js), `CHANGELOG.md` and `sw.js` cache name in step when releasing.
9. Before committing run `node tests/e2e.test.js`, `node tests/native.test.js`, `node tests/sync.test.js` and
   `BACKEND=php node tests/sync.test.js`; all must end with `RESULT: PASS`.
10. Tech stack choice (owner said: pick the simplest): plain JS app + Electron + Capacitor + Node/PHP sync.
   Laravel was considered and dropped (heavier to host and maintain for one shop).

## Code map (app/app.js, in order)
1 helpers (`money`, `fmtQty`, `t`) · 2 `DB` (IndexedDB + in-memory Maps) · 3 settings `CFG`, seed items · 4 derived numbers
(`stockMap`, `balances`, `nextBillNo`, packs `isCombo/unitCost`, wholesale `priceFor`, `expiryAlerts`, `supplierTotals`) ·
5 UI basics (toast, modal, numpad `askNumber`, `confirmBox`, `needPin`) · 6 nav · 7 Sell · 8 receipt/print/WhatsApp/QR ·
9 Bills · 10 Stock (+ suppliers, product form, pack builder) · 11 Khata · 12 Expense · 13 Report + CSV · 14 Settings/backup ·
15 Sync · 16 `ACT` = every button (`data-act="name"`) · 17 start.

## Data (IndexedDB `sukhamevaPOS`, stores = collections, `kv` for settings/meta)
products, customers, sales, payments (udhaar received), stock (in / waste / adjust moves), expenses, supay (supplier payments).
Every record: `id`, `updatedAt`, `_d` (1 = not yet uploaded), optional `deleted`. Details: docs/TECHNICAL.md.

## Known limits / ideas
See docs/ROADMAP.md. Bill numbers are per counter code; two PCs with the same code while offline can repeat a number.
