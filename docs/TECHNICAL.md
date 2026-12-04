# Technical Guide

## Architecture
```
┌──────────────── Shop PC (offline) ────────────────┐        ┌──── optional ────┐
│ Edge/Chrome  →  app/index.html (file://)           │  HTTP  │ server/server.js │
│   app.js  ── in-memory Maps ── IndexedDB           │ ─────► │  data/<shop>.json │
│   (all logic, render, print, QR)                   │ /api/  │  data/backups/    │
└────────────────────────────────────────────────────┘  sync  └──────────────────┘
```
- **No build, no dependencies.** `app/lib/qrcode.js` (MIT) is the only third-party file.
- At start, every IndexedDB store is loaded into a `Map` (`DB.mem`). Reads are synchronous; writes go to memory and
  are written to IndexedDB in the background (`DB.put`). A small shop's data (tens of thousands of bills) fits easily.
- UI: each screen is a function (`rSell`, `rBills`, …) that writes HTML into `#main`. All buttons carry
  `data-act="name"` and are handled by one click listener → `ACT[name](el)`.
- Popups use `openModal()`. Number input uses the `NP` object (`askNumber()`), also driven by the physical keyboard.
- Text: `t('key')` from `app/i18n.js`, fallback English.

## Platforms
`app/` is the single source. Wrappers copy it in at build time:
- `desktop/` Electron: `main.js` (window, external links, print IPC, serial port picker), `preload.js` exposes
  `window.posDesktop.print({silent})`. Context isolation + sandbox on, no Node in the page.
- `mobile/` Capacitor 9: `copy-app.js` → `www/`, `patch-native.js` (cleartext http on Android, ATS on iOS),
  plugins `@capacitor/filesystem` + `@capacitor/share` used through `window.Capacitor.Plugins` (no bundler needed).
- In `app.js`, `NATIVE.desktop` / `NATIVE.mobile` switch print, file download and WhatsApp behaviour.
- `server-php/api/sync.php`: same protocol as `server/server.js`, stored in SQLite (`records(shop,col,id,rev,updated_at,data)`),
  daily `VACUUM INTO` backup. The client posts straight to a URL ending in `.php`, otherwise to `<url>/api/sync`.

## Data model
All records: `id` (string), `updatedAt` (ms), `_d` (1 = needs upload, local only), `deleted` (1 = soft delete).

| Store | Fields |
|---|---|
| `products` | `name{en,gu,hi}`, `cat`, `unit` (`kg`/`pcs`), `price`, `wprice`, `cost`, `gst`, `hsn`, `barcode`, `icon`, `img` (data URL 160 px), `opening`, `low`, `active`, `sort`, `combo[{pid,q}]` |
| `sales` | `no`, `date`, `items[{pid,nm,icon,u,q,r,a,c,g,tx,hsn,cb}]`, `sub`, `disc`, `round`, `total`, `mode` (`cash/upi/card/credit`), `paid`, `due`, `given`, `cust`, `custName`, `custGst`, `tax`, `dev` |
| `customers` | `name`, `phone`, `addr`, `gstin`, `opening` (old udhaar), `type` (`retail/wholesale`), `limit`, `created` |
| `payments` | `cust`, `amt`, `mode`, `date`, `note` — udhaar received |
| `stock` | `pid`, `type` (`in/waste/adjust`), `qty` (+/−, kg or pcs), `date`, `rate`, `amount`, `supplier`, `paid`, `exp` (YYYY-MM-DD), `reason`, `note` |
| `expenses` | `cat`, `amt`, `date`, `note` |
| `supay` | `sup` (supplier name), `amt`, `date`, `note` |
| `kv` | `settings` (CFG), `seeded`, `syncRev`, `lastSync`, `lastBackup` |

Item line: `q` quantity (kg for weight items), `r` rate, `a` amount, `c` unit cost at sale time, `g` GST %, `tx` GST amount
in the line (after bill discount), `cb` pack contents snapshot.

### Derived values (never stored)
- `stockMap()` = opening + Σ stock.qty − Σ sold qty (packs subtract their contents). Pack "stock" = how many can be made.
- `balances()` = customer.opening + Σ sale.due − Σ payments.
- `supplierTotals()` = Σ stock-in amount − Σ paid at entry − Σ supay.
- Profit (report) = Σ total − Σ GST − Σ (cost × qty) − expenses − wastage × buy price.

## Sync protocol
`POST /api/sync`  body `{ shop, key, since, changes: [{ c: collection, r: record }] }`
1. Server checks shop id (`[a-z0-9_-]{1,40}`) and password (constant-time; 10 failures / 10 min per IP → 429).
2. For each change: accept if `r.updatedAt >= stored.updatedAt` (newest wins); give it `rev = ++shop.rev`.
3. Save file atomically (tmp + rename); first save each day also copies to `backups/`.
4. Reply `{ ok, rev, changes }` = every record with `rev > since` except the ones just accepted from this client.

Client: sends all records with `_d=1`; after success clears `_d` if the record did not change meanwhile; applies pulled
records unless the local copy is dirty **and** newer; stores `rev` as `syncRev`. Runs 4 s after any change, every 60 s,
on `online`, and on the ☁️ button. Because totals are derived and deletes are soft, this simple rule is safe.

Seed items use fixed ids (`p_kaju`…) and `updatedAt: 1` so fresh PCs never create duplicates and never overwrite edits.

`GET /api/ping` → `{ ok: true }`. Other GET paths serve `app/` (for LAN/mobile use and PWA install; `sw.js` caches files).

## Printing
`printBill()` renders `billHtml()` into `#print`; print CSS hides everything else and sets the receipt width
(48 mm for 58 mm paper, 72 mm for 80 mm, 180 mm for A4). Uses the browser print dialog (silent with `--kiosk-printing`).

## Weighing scale
`readScale()` uses Web Serial: opens the port at `CFG.baud`, reads ~1.5 s, takes the last full line, first number →
kg (or grams if the line ends with `g`).

## Adding a feature (checklist)
1. Data: new fields are fine (old records just lack them). New collection → add to `COLS` in app.js, server.js **and** server-php/api/sync.php,
   bump the IndexedDB version in `DB.open` with an `onupgradeneeded` store creation.
2. UI text → `app/i18n.js` in en/gu/hi.
3. Buttons → `data-act` + entry in `ACT`.
4. Owner-only → wrap in `needPin()`.
5. Tests → extend `tests/e2e.test.js`; update CHANGELOG, FEATURES, APP_VERSION, `sw.js` cache name and the
   `version` in `desktop/package.json` + `mobile/package.json`.
