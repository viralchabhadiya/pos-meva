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
| `i18n.js` | all words in `en`, `gu`, `hi` (439 keys, checked by `tests/i18n.check.js`) |
| `lib/barcode.js` | EAN-13 and Code 128 → SVG (own code), check digits |
| `js/core.js` | helpers (`money`, `fmtQty`, `t`, `asciiDigits`), `DB` (IndexedDB + Maps + `ver`), settings `CFG`, sample items, **all calculations**: `stockMap`, `balances`, `salePays`, `nextNo`, `returnedQty`, `supplierTotals`, `expiryAlerts`, barcode helpers (`newItemCode`, `newPlu`, `weightLabelCode`, `parseWeightLabel`), `calcReport`, `openingCash` |
| `js/ui.js` | icons `ic()`, toast, beep, `speak()`, dialogs `openModal`/`dlg`/`askNumber`/`confirmBox`, number pad, `needPin`, app shell, `ACT` click registry, **barcode scanner capture**, keyboard, download/share |
| `js/print.js` | `billHtml`, `printBill`, `printHtml`, labels, lists, WhatsApp text, UPI link & QR |
| `js/sell.js` | sell screen, cart, quantity dialog, scale reading, customer picker, hold/resume, payment dialog, `finishSale` |
| `js/bills.js` | bills list & filters, bill window, cancel, returns |
| `js/stock.js` | items, item window, item form (packs), stock in / wastage, make packets, labels, suppliers, history, rate list, change rates, order list |
| `js/khata.js` | customers, ledger, money received, reminders |
| `js/expense.js` | expenses |
| `js/report.js` | report screen, CSV, email report content, day close |
| `js/settings.js` | settings sections, backup / restore, first-run wizard |
| `js/sync.js` | sync, sync status, email outbox, daily auto email |
| `js/main.js` | start-up, timers, `APP_VERSION` |

Every button has `data-act="name"`; one click listener calls `ACT[name](element, event)`. Screens are `RENDER.<screen>()`.

## Data (IndexedDB `sukhamevaPOS` v2)
All records: `id`, `updatedAt` (ms), `_d` (1 = not uploaded yet), `deleted` (soft delete).

| Store | Fields |
|---|---|
| `products` | `name{en,gu,hi}`, `cat`, `unit` (`kg`/`pcs`), `price`, `wprice`, `mrp`, `cost`, `gst`, `hsn`, `barcode`, `plu`, `shelf` (days), `icon`, `img`, `opening`, `low`, `active`, `sort`, `combo[{pid,q}]`, `packMode` (`pre`/`onsale`) |
| `sales` | `no`, `kind` (`return`), `ret` (original bill id), `date`, `items[{pid,nm,icon,u,q,r,a,c,g,tx,hsn,mrp,cb}]`, `sub`, `disc`, `round`, `total`, `mode` (`cash/upi/card/credit/split`), `pays{cash,upi,card}`, `paid`, `due`, `given`, `bal` (customer udhaar after this bill), `cust`, `custName`, `custGst`, `tax`, `dev` |
| `customers` | `name`, `phone`, `addr`, `gstin`, `type` (`retail`/`wholesale`), `opening`, `limit`, `created` |
| `payments` | `cust`, `amt`, `mode` (`cash`/`upi`), `date`, `note` — udhaar received |
| `stock` | `pid`, `type` (`in`/`waste`/`adjust`/`pack`), `qty` (±), `date`, `rate`, `amount`, `supplier`, `paid`, `payMode` (`cash` = from galla / `bank`), `exp`, `reason`, `ref`, `note` |
| `expenses` | `cat`, `amt`, `date`, `note` |
| `supay` | `sup`, `amt`, `mode` (`cash`/`bank`), `date`, `note` |
| `closings` | `day` (YYYY-MM-DD), `dev`, `opening`, `expected`, `counted`, `diff`, `keep`, `notes{500:n,…}`, `sale`, `cash`, `upi`, `card`, `note` |
| `kv` | `settings`, `seeded`, `setupDone`, `cart` (open bill), `held` (bills on hold), `outbox` (emails waiting), `syncRev`, `lastSync`, `lastBackup`, `lastAutoMail`, `lastScan` |

Equations kept by every bill (sales and returns): `total = sub − disc + round`, `due = total − paid`, `paid = pays.cash + pays.upi + pays.card`.
Returns are stored with negative quantities and amounts, so every sum (stock, udhaar, report) works without special cases.

### Derived numbers (never stored → sync can never make them wrong)
- `stockMap()` = opening + Σ stock.qty − Σ sold qty (made-when-sold packs subtract their contents; returns add back).
- `balances()` = customer.opening + Σ sale.due − Σ payments.
- Both are cached until `DB.ver` changes (every save, load, restore, sync).
- Profit = Σ total − GST − Σ (unit cost × qty) − expenses − wastage × full unit cost.
- Cash expected in drawer = opening cash (this counter's last day-close "keep") + cash in bills (incl. negative refunds) + udhaar received in cash − expenses − supplier payments from galla.

## Barcodes
- Item codes made by the POS: `29` + 10 digits + EAN check digit.
- Weight labels made by the POS: `28` + PLU (5) + grams (5) + check → `parseWeightLabel` gives item and kg.
- Weighing-scale stickers: configurable prefix (default `20`), PLU length (4–6), value = grams or price in paise.
- Scanner capture (`ui.js`): keys < 35 ms apart, ≥ 6 characters, ending with Enter/Tab = a scan. Digits are read from the physical key
  (`e.code`), so Indian keyboard layouts work. Inside a form box the code is typed into that box; otherwise `onScan()` adds the item
  (or opens it on the Stock screen, or shows it in the Settings scan test).

## Printing
`printHtml()` writes into `#print` with an `@page` rule (bill 58/80 mm or A4, label size, A4 lists) and calls `window.print()`,
or `posDesktop.print({silent})` in the desktop app. Phone app: shares text instead.

## Sync protocol
`POST /api/sync` `{shop, key, since, changes:[{c, r}]}` → `{ok, rev, changes}`.
Server keeps a record if its `updatedAt` ≥ the stored one (newest wins), numbers changes with `rev`, returns everything newer than `since`
except what was just accepted. Client sends records with `_d=1`, clears `_d` if unchanged meanwhile, accepts pulled records unless its own
copy is newer and not yet uploaded. Runs 4 s after a change, every 60 s, on `online`, and on the cloud button.
A server address ending in `.php` is called directly (`…/sync.php`, `…/email.php`).

## Email
- `POST /api/email` `{shop, key, msg:{to, subject, text, html, attachments}}` — Node (`server/smtp.js`, 30/hour/shop) or PHP (`email.php`, SMTP or `mail()`).
- Desktop app: `posDesktop.sendMail({smtp, msg})` → IPC → `lib/smtp.js` (copied from `server/smtp.js` at build).
- `queueMail()` puts mails in the outbox; `processOutbox()` sends when a route exists and the device is online; `checkAutoMail()` sends the day
  report once a day after the chosen time (or at the next start if the PC was off).

## Desktop & mobile
- `desktop/main.js`: window, external links (http, mailto, tel, whatsapp) to the system, print IPC, mail IPC, serial port auto-pick.
  Context isolation + sandbox; the page gets only `posDesktop.print` and `posDesktop.sendMail`.
- `mobile/`: Capacitor 9; `copy-app.js` copies `../app` into `www/` (without the service worker); `patch-native.js` allows http sync on Wi-Fi;
  Filesystem + Share plugins via `window.Capacitor.Plugins`.

## Adding a feature (checklist)
1. New fields on records are fine. New collection → add to `COLS` in `core.js`, `server/server.js` and `server-php/api/sync.php`,
   bump the IndexedDB version in `DB.open`.
2. Every word → `i18n.js` in en, gu, hi (`node tests/i18n.check.js`).
3. Buttons → `data-act` + `ACT` entry. Owner-only → `needPin()`. User text in HTML → `esc()`.
4. Changing records → `DB.put`/`DB.del` (never edit `DB.mem` directly, or bump `DB.ver`).
5. Tests in `tests/`; update CHANGELOG, FEATURES, `APP_VERSION`, `sw.js` file list & cache name, desktop/mobile `package.json` version.
