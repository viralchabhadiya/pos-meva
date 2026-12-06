# Technical Guide

## Architecture
```
┌──────── Any device (offline) ─────────┐              ┌────── optional ───────┐
│ app/ (HTML + CSS + plain JS)          │   HTTPS/HTTP  │ server/server.js (Node)│
│  in-memory Maps ⇄ IndexedDB           │ ── /api/sync ─▶│  data/<shop>.json      │
│  scanner, print, labels, QR, voice    │ ── /api/email ▶│  smtp.js → mail server │
│ wrapped by: desktop/ (Electron)       │              │ or server-php/ (SQLite) │
│             mobile/  (Capacitor 9)    │              └────────────────────────┘
└───────────────────────────────────────┘
```
No build step, no npm packages in the POS. The only third-party code: `lib/qrcode.js` (MIT), `lib/icons.js` (Lucide, ISC),
fonts (Hind, OFL).

## Code map (`app/`)
| File | What is in it |
|---|---|
| `index.html` | shell: side menu, top bar, `#main`, `#modal`, `#toast`, `#print`; loads the scripts below in order |
| `style.css`, `fonts.css` | design system (see DESIGN.md), print styles for bills / labels / lists |
| `i18n.js` | all words in `en`, `gu`, `hi` (454 used keys, checked by `tests/i18n.check.js`) |
| `lib/barcode.js` | EAN-13 and Code 128 → SVG (own code), check digits |
| `js/core.js` | helpers (`money`, `fmtQty`, `t`, `asciiDigits`, `digitsOnly`, `normQ`/`matchQ` for search, `validEmail`), `DB` (IndexedDB + Maps + `ver`), settings `CFG`, sample items, **all calculations**: `stockMap`, `balances`, `salePays`, `nextNo`, `returnLeft` / `refundLeft` (what can still be returned), `supplierTotals`, `expiryAlerts`, barcode helpers (`newItemCode`, `newPlu`, `pluOk`, `weightLabelCode`, `parseWeightLabel`), `calcReport`, `openingCash` |
| `js/ui.js` | icons `ic()`, toast, beep, `speak()`, dialogs `openModal`/`dlg`/`askNumber`/`confirmBox`, number pad, `needPin`, app shell, `ACT` click registry, **barcode scanner capture**, keyboard, download/share |
| `js/print.js` | `billHtml`, `printBill`, `printHtml` (bill printer / label printer in the desktop app), labels, lists, WhatsApp text & `waPhone`, UPI link & QR |
| `js/sell.js` | sell screen, cart, quantity dialog, scale reading, customer picker, hold/resume, payment dialog, `finishSale` |
| `js/bills.js` | bills list & filters, bill window, cancel, returns |
| `js/stock.js` | items, item window, item form (packs), stock in / wastage, make packets, labels, suppliers & supplier ledger, history, rate list, change rates, order list |
| `js/khata.js` | customers, ledger, money received, reminders |
| `js/excel.js` | CSV reader (`parseCsv`), Excel download / bring back for items and customers (`XLS`, `xlsImport`) |
| `js/stockflow.js` | v2.2: packing station (`packDialog`, `newPackItem`, `packSave`), open packets (`unpackDialog`), sort / grade (`sortDialog`, `newByProduct`), count stock, return to supplier (`supReturn`), loss report numbers (`lossRows`) — design in docs/design/v2.2-stock-flows.md |
| `js/expense.js` | expenses |
| `js/report.js` | report screen, day close history, CSV, email report content, day close |
| `js/settings.js` | settings sections (incl. printer choice, outbox list), backup / restore, first-run wizard |
| `js/sync.js` | sync in parts (`SYNC_SIZE`), sync status, double bill number check (`dupBills`), email outbox with back-off, daily auto email |
| `js/main.js` | start-up, **one window at a time** (`TAB`: a mark in localStorage kept fresh every 2 s; a second window waits; the window that gives way stops writing), timers, `APP_VERSION` |

Every button has `data-act="name"`; one click listener calls `ACT[name](element, event)`. Screens are `RENDER.<screen>()`.

## Data (IndexedDB `sukhamevaPOS` v2)
All records: `id`, `updatedAt` (ms), `_d` (1 = not uploaded yet), `deleted` (soft delete).

| Store | Fields |
|---|---|
| `products` | `name{en,gu,hi}`, `cat`, `unit` (`kg`/`pcs`), `price`, `wprice`, `mrp`, `cost`, `gst`, `hsn`, `barcode`, `plu`, `shelf` (days), `icon`, `img`, `opening`, `low`, `active`, `sort`, `combo[{pid,q}]`, `packMode` (`pre`/`onsale`), `parent` (packet / by-product of), `size` (packet grams), `byKind` (`broken`/`powder`) |
| `sales` | `no`, `kind` (`return`), `ret` (original bill id), `date`, `items[{pid,nm,icon,u,q,r,a,c,g,tx,hsn,mrp,cb,cond,exp}]` (`cond` `ok`/`waste` and `exp` on returned lines; `ret` empty = return without bill; UPI refund = negative `pays.upi`), `sub`, `disc`, `round`, `total`, `mode` (`cash/upi/card/credit/split`), `pays{cash,upi,card}`, `paid`, `due`, `given`, `bal` (customer udhaar after this bill), `cust`, `custName`, `custGst`, `tax`, `dev` |
| `customers` | `name`, `phone`, `addr`, `gstin`, `type` (`retail`/`wholesale`), `opening`, `limit`, `created` |
| `payments` | `cust`, `amt`, `mode` (`cash`/`upi`), `date`, `note` — udhaar received |
| `stock` | `pid`, `type` (`in`/`waste`/`adjust`/`pack`/`unpack`/`grade`/`sret` = return to supplier); waste `reason` also `expired`/`packing`/`sort`/`returned`/`count`; `qty` (±), `date`, `rate`, `amount`, `supplier`, `paid`, `payMode` (`cash` = from galla / `bank`), `exp`, `reason`, `ref`, `note` |
| `expenses` | `cat`, `amt`, `date`, `note`, `mode` (`cash` = from galla, default / `bank`) |
| `supay` | `sup`, `amt`, `mode` (`cash`/`bank`), `date`, `note` |
| `closings` | `day` (YYYY-MM-DD), `dev`, `opening`, `expected`, `counted`, `diff`, `keep`, `notes{500:n,…}`, `sale`, `cash`, `upi`, `card`, `note` |
| `kv` | `settings` (incl. `printer{bill,label}`), `seeded`, `setupDone`, `cart` (open bill), `held` (bills on hold), `outbox` (emails waiting: `tries`, `next` = earliest retry, `err`), `syncRev`, `lastSync`, `lastBackup`, `lastAutoMail`, `lastScan` |

Equations kept by every bill (sales and returns): `total = sub − disc + round`, `due = total − paid`, `paid = pays.cash + pays.upi + pays.card`.
Returns are stored with negative quantities and amounts, so every sum (stock, udhaar, report) works without special cases.
A return can never take back more than is left: `returnLeft(bill)` per line (lines of the same item and rate are filled in order),
`refundLeft(bill)` in money; returning everything left refunds exactly what is left. Only today's bills can be cancelled.
`tests/audit.test.js` checks these equations and 6 more rules over random bills and returns.

### Derived numbers (never stored → sync can never make them wrong)
- `stockMap()` = opening + Σ stock.qty − Σ sold qty (made-when-sold packs subtract their contents; returns add back).
- `balances()` = customer.opening + Σ sale.due − Σ payments.
- Both are cached until `DB.ver` changes (every save, load, restore, sync).
- Profit = Σ total − GST − Σ (unit cost × qty) − expenses − wastage × full unit cost.
- Cash expected in drawer = opening cash (this counter's last day-close "keep") + cash in bills (incl. negative refunds) + udhaar received in cash − expenses paid from galla − supplier payments from galla.

## Stock flows (v2.2)
- Packing: per size `pack +N` (packet) and `pack −N×kg` (loose), one `ref`; loss → `waste` reason `packing`. Open packets: `unpack`.
- Sort: `grade −kg` (loose) / `grade +kg` (by-product, made on first use with `parent`, `byKind`, buy price of the loose item); dust → `waste` reason `sort`.
- Count stock: shortage → `waste` reason `count`, extra → `adjust`.
- Return: damaged lines → after the return record, `waste` reason `returned` with `ref` = return id (gift-box contents for boxes made at sale);
  cancelling the bill deletes returns and moves with those `ref`s.
- Return to supplier: `sret` (qty −, `amount`, `supplier`) → `supplierTotals` lowers `buy`; ledger row.
- `lossRows(from, to)`: per loose root item (packets ×kg, by-products under `parent`): bought (`in` + `sret`), sold (net of returns),
  by-products made, waste by reason, loss ₹ at buy price, loss % = waste ÷ bought.

## Barcodes
- Item codes made by the POS: `29` + 10 digits + EAN check digit.
- Weight labels made by the POS: `28` + PLU (5) + grams (5) + check → `parseWeightLabel` gives item and kg.
- Weighing-scale stickers: configurable prefix (default `20`), PLU length (4–6), value = grams or price in paise.
- Scanner capture (`ui.js`): keys < 35 ms apart, ≥ 6 characters, ending with Enter/Tab = a scan. Digits are read from the physical key
  (`e.code`), so Indian keyboard layouts work. Inside a form box the code is typed into that box; otherwise `onScan()` adds the item
  (or opens it on the Stock screen, or shows it in the Settings scan test). Any other key (not Shift) or a tap ends a code.
- Slow / Bluetooth scanners: with no box selected, 8–14 digits within 400 ms gaps + Enter = a scan; in the Sell search box, Enter on 8–14 digits = a scan.
- `onScan()` looks for an item with exactly this barcode first; only then reads the code as a weight label / scale sticker.
- PLU: digits, 1–99999 (`pluOk`); a weight label needs 1 g … 99999 g, otherwise `weightLabelCode()` returns null and nothing is printed.

## Printing
`printHtml()` writes into `#print` with an `@page` rule (bill 58/80 mm or A4, label size, A4 lists) and calls `window.print()`,
or `posDesktop.print({silent, deviceName, pageSize})` in the desktop app: bills go to `CFG.printer.bill`, labels to `CFG.printer.label`
with the label size in microns; labels print silently only when a label printer is chosen. Phone app: shares text instead.

## Sync protocol
`POST /api/sync` `{shop, key, since, changes:[{c, r}], max}` → `{ok, rev, more, changes}`.
Server keeps a record if its `updatedAt` ≥ the stored one (newest wins), numbers changes with `rev`, returns everything newer than `since`
except what was just accepted. Client sends records with `_d=1`, clears `_d` if unchanged meanwhile, accepts pulled records unless its own
copy is newer and not yet uploaded. Runs 4 s after a change, every 60 s, on `online`, and on the cloud button.
**In parts:** the client sends at most 1000 records per request and asks for at most `max` = 3000; the server answers the oldest
`max` changes with `more: true` and `rev` = the last one sent, and the client asks again until everything is up and down.
Without `max` (older apps) the server answers everything at once.
A server address ending in `.php` is called directly (`…/sync.php`, `…/email.php`).

## Email
- `POST /api/email` `{shop, key, msg:{to, subject, text, html, attachments}}` — Node (`server/smtp.js`) or PHP (`email.php`, SMTP or `mail()`);
  both allow 30 emails per shop per hour (only real send attempts count). Headers: subject / name in folded UTF-8 encoded words, no new lines.
- Desktop app: `posDesktop.sendMail({smtp, msg})` → IPC → `lib/smtp.js` (copied from `server/smtp.js` at build).
- `queueMail()` puts mails in the outbox; `processOutbox()` sends when a route exists and the device is online; a failed mail waits
  2, 4, 8 … 60 minutes before the next try ("Send now" in Settings tries at once); `checkAutoMail()` sends the day report once a day after
  the chosen time (or at the next start if the PC was off); a day close sends it at once and the daily one then skips that day.

## Desktop & mobile
- `desktop/main.js`: window, external links (http, mailto, tel, whatsapp) to the system, print IPC (`deviceName`, `pageSize`), printer list IPC,
  mail IPC, serial port auto-pick. Context isolation + sandbox; the page gets only `posDesktop.print`, `posDesktop.printers` and `posDesktop.sendMail`.
- `mobile/`: Capacitor 9; `copy-app.js` copies `../app` into `www/` (without the service worker); `patch-native.js` allows http sync on Wi-Fi;
  Filesystem + Share plugins via `window.Capacitor.Plugins`.

## Adding a feature (checklist)
1. New fields on records are fine. New collection → add to `COLS` in `core.js`, `server/server.js` and `server-php/api/sync.php`,
   bump the IndexedDB version in `DB.open`.
2. Every word → `i18n.js` in en, gu, hi (`node tests/i18n.check.js`).
3. Buttons → `data-act` + `ACT` entry. Owner-only → `needPin()`. User text in HTML → `esc()`.
4. Changing records → `DB.put`/`DB.del` (never edit `DB.mem` directly, or bump `DB.ver`).
5. Tests in `tests/`; update CHANGELOG, FEATURES, `APP_VERSION`, `sw.js` file list & cache name, desktop/mobile `package.json` version.
