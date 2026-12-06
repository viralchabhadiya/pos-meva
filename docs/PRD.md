# PRD — Sukhameva POS

**Version:** 2.2 · **Date:** 6 Dec 2026 · **Status:** Built (v2.2.0) — audited three times, see AUDIT.md

## 1. Problem
Small dry fruit shops sell most items **loose by weight** (250 g kaju, "₹200 ka badam"), give **udhaar** to known customers,
make **packets and festive gift boxes** from loose stock, and lose weight to drying and insects.
Most keep this in a notebook. Existing billing software is English-heavy, needs training, monthly fees or internet,
and is built for kirana / supermarkets, not weight + udhaar + gift boxes.

## 2. Goal
A POS that a person who reads only Gujarati or Hindi can use **after 10 minutes of training**, that works **without internet**
on the shop's existing Windows PC, and that answers the owner's daily questions:
*How much did I sell? How much profit? How much cash should be in the galla? Who owes me? What stock is low or expiring?*

## 3. Users
| User | Needs | Access |
|---|---|---|
| **Owner** (Admin) | profit, cash, udhaar, stock value, control over staff | everything (owner PIN) |
| **Billing staff / cashier** | fast billing, udhaar entry, maal aaya | Sell, Bills (view/print), Stock, Khata, Expense |
| **Owner on mobile** (optional) | see sales from home | via sync server |

## 4. Principles
1. **Tap, don't type** — tiles, emoji, big number pads, quick buttons.
2. **Every word in 3 languages**; switch with one tap.
3. **Offline first** — the PC is the source of truth; sync is an add-on.
4. **No install, no build, no fee** — double-click to run.
5. **Never lose data** — local DB + persistent storage request + backup file + optional server with daily copies.
6. **Owner control** — staff cannot see profit or delete/cancel without the PIN.

## 5. Scope (v1)
### Must have (all done)
- Weight billing (grams or rupees), piece billing, barcode, discount, round-off
- Cash (change to give back), UPI QR, card, udhaar (full/part), wholesale rate
- Thermal print 58/80 mm and A4, WhatsApp bill, GST-inclusive split (CGST/SGST), HSN
- Stock in (supplier, rate, paid, expiry), wastage with reason, stock correction, low-stock and expiry alerts
- Packs & gift boxes made from loose items (repacking)
- Customer khata with ledger, payments, limit, WhatsApp reminder; supplier khata
- Expenses; reports (sale, profit, cash in drawer, item-wise, day-wise, top customers), Excel export
- Owner PIN, backup/restore, optional multi-PC sync server
- English / Gujarati / Hindi

### Added in v2 (owner feedback: "must look like standard software, and do more")
- Professional design system (DESIGN.md), bundled Indian-language fonts, first-run setup wizard
- USB barcode scanner on every screen, weight labels for hand-packed bags, weighing-scale stickers, barcode label printing, make packets
- Payment screen with note buttons and spoken change, split payment, hold bills, returns, repeat last bill, MRP savings
- Day close (galla count), email reports (offline outbox, daily), rate list & bulk rate change, order list, supplier paid-from
- Apps for Windows / Mac / Linux / Android / iOS; Node and PHP servers

### Added in v2.1 (second audit: "check everything again")
- Supplier ledger, day-close history, Excel download / import of items and customers (udhaar list to Excel)
- Expenses paid from galla or bank; bill printer and label printer in the desktop app; slow / Bluetooth scanners
- Safety: one POS window per PC, returns never above the bill, old bills returned instead of cancelled, Gujarati / Hindi digits in every box,
  sync in parts for big shops, email retries that slow down

### Added in v2.2 (owner's stock stories — docs/design/v2.2-stock-flows.md)
- Packing station (all packet sizes from one loose item at once, packing loss, open packets)
- Returns: good / damaged, cash / UPI / udhaar refund, expiry, without bill, to supplier
- Sort / grade into broken pieces & powder, count stock, loss & sorting report

### Not yet (see ROADMAP)
Batch-wise FIFO costing, purchase invoices with tax credit, e-invoice / e-way bill, SMS, loyalty points,
multi-shop dashboards, user accounts per staff member, direct ESC/POS printing without the browser dialog.

## 6. Key flows
1. **Loose sale:** tap Kaju → tap 250 g (or "Rupees" 200) → Add → Cash → tap the ₹500 note → "Give back ₹275" (shown + spoken) → Complete sale → Print.
2. **Packet sale:** scan the packet (nothing else to tap) → Cash / UPI → Complete sale.
3. **Udhaar:** add items → Udhaar → pick/add customer → paid now (or empty) → Complete sale.
4. **Udhaar back:** Khata → Money received → amount → ✔.
5. **Stock in:** Stock → item → Stock in → kg → rate, supplier, paid now, paid from galla / bank, expiry → ✔.
6. **Packets:** Stock → Kaju 250g Pack → Make packets → 20 → labels print.
7. **Diwali box:** Stock → New item → items inside (200 g kaju + 200 g badam) + box cost → "Made when sold" → sell like a piece.
8. **Return:** Bills → bill → Return items → All / quantity (or Return everything) → cash back or less udhaar. Today's wrong bill: Cancel bill.
9. **Day end:** Report → Today → Close day → count notes → matches / short / extra → cash kept for tomorrow.

## 7. Success measures
- New staff makes a correct weight bill in < 30 seconds after one demo; a packet bill in < 10 seconds with the scanner.
- Owner sees day's profit and galla cash in 2 taps.
- Zero data loss across PC restarts and power cuts (open bill comes back); restore from backup works.
- Day close matches the galla on normal days (difference shown when not).

## 8. Constraints & assumptions
- Windows 10/11 PC with Microsoft Edge (pre-installed) or Chrome. Also runs on Linux/Mac/Android browsers.
- Thermal printer installed as a normal Windows printer.
- Prices are **GST-inclusive** (common in retail); GST is shown split on the bill when enabled. Most dry fruits are 5% GST
  (owner must confirm rates with their CA).
- Profit uses the **current buy price** of an item at the time of sale (simple average-free method).
