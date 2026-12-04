# Design system — Sukhameva POS

The look of standard business software, but usable by people who cannot read well.
Rule of thumb: **every action = icon + one word + a colour that always means the same thing.**

## Principles
1. **Tap, don't type.** Number pads, quick buttons (250 g, ₹200, ₹500 note), lists to pick from.
2. **One colour = one meaning, everywhere.** Never colour alone — always with an icon and a word (WCAG 1.4.1).
3. **Calm screens.** Neutral greys, one brand colour (teal), white cards. No emoji in menus or buttons — emoji only as item pictures.
4. **Big numbers.** Money and weights are the largest text on the screen, with aligned digits (tabular numbers).
5. **Forgiving.** Confirm before deleting / cancelling, undo by returns, warnings that do not block (stock lower than sale).
6. **Same everywhere.** Every dialog has the same header (icon + title + ✕), body and footer (Cancel left, main action right).

## Colours (CSS variables in `app/style.css`)
| Token | Value | Used for |
|---|---|---|
| `--brand` | `#0f766e` | main buttons, active menu, focus ring |
| `--ink` / `--ink-2` / `--ink-3` | `#111827` / `#374151` / `#6b7280` | text, secondary text, hints (all ≥ 4.5:1 on white) |
| `--bg` / `--surface` / `--line` | `#f3f4f6` / `#fff` / `#e5e7eb` | page, cards, borders |
| `--cash` | `#15803d` | Cash button & cash money |
| `--upi` | `#1d4ed8` | UPI |
| `--card` | `#334155` | Card |
| `--credit` | `#b45309` | Udhaar (credit) and warnings |
| `--danger` | `#dc2626` | delete, cancel bill, out of stock, cash short |
| `--side` | `#111827` | side menu |

Payment colours are fixed so that staff learn them by colour and picture: **green = cash, blue = UPI, dark = card, orange = udhaar**.

## Type
- **Hind** (Latin + Devanagari) and **Hind Vadodara** (Gujarati) by Indian Type Foundry, SIL OFL — bundled in `app/fonts/`, so every PC looks the same, offline.
- Sizes: 13 (labels, table heads) · 14–16 (body) · 19–22 (titles) · 24–28 (KPI numbers, total) · 40–44 (amount displays).
- `font-variant-numeric: tabular-nums` everywhere, so columns of money line up.

## Shape & space
- Radius 6 / 10 / 14 px (small controls / buttons & inputs / cards & dialogs).
- Spacing on a 4 px grid (6, 8, 10, 12, 14, 16, 18, 20).
- Touch targets ≥ 44 px (≥ 40 px for small buttons on touch screens), number-pad keys 56 px.
- Shadows only on cards (very light) and dialogs (stronger).

## Icons
Lucide line icons (ISC licence), 76 of them, inlined from `app/lib/icons.js` with `ic('name')`. Stroke 2 px, `currentColor`, `aria-hidden`.

## Layout
- **PC / tablet:** dark side menu (7 screens) · white top bar (screen name, shop & date, scanner status, sync status, lock, language) · content.
- **Sell screen:** item grid left, bill panel right (customer, lines, totals, 4 payment buttons, Hold / Clear).
- **Phone (≤ 760 px):** menu moves to the bottom, items above the bill, a dark "N items · ₹total · View bill" bar sticks to the bottom, dialogs slide up from the bottom, KPIs in two columns, payment methods in one row of five.

## Components
| Component | Class | Notes |
|---|---|---|
| Buttons | `.btn` + `.primary` / `.danger` / `.danger-ghost` / `.ghost`, sizes `.sm` `.lg` `.xl`, `.icon` | main action is always `.primary` |
| Payment buttons | `.pay.cash/.upi/.card/.credit` | 64 px tall, icon + word |
| Dialog | `dlg({title, icon, body, foot})` | header, scrolling body, footer |
| Number pad | `numpadHtml()` / `askNumber()` | works with mouse, touch, keyboard, Gujarati/Hindi keyboard digits |
| KPI card | `kpi(icon, label, value, tone)` | tones: ok, warn, bad, info, brand |
| Badge | `.badge.ok/.warn/.bad/.info` | stock level, udhaar, status |
| Table | `.table-wrap > table` | header row grey, rows clickable (`tr.click`) |
| Tabs / chips / segmented | `.tabs` `.chips` `.seg` | one selected item, dark or white-on-grey |
| Notes | `.note.n10 … .n500` | colours of real Indian notes, so cash can be tapped like counting notes |
| Item picture | `pic(p)` | photo or emoji on a soft category colour |

## Motion
Short (120–200 ms) fade/slide for dialogs and toasts; nothing else moves. `prefers-reduced-motion` turns it off.

## Accessibility checklist (what the code does)
- Visible focus ring (`:focus-visible`), dialogs have `role="dialog"`, `aria-modal`, and their title as `aria-label`.
- Every icon-only button has `aria-label`; language buttons have the language name and `aria-pressed`.
- Text contrast ≥ 4.5:1 (muted text `#6b7280` on white = 4.8:1).
- Status never by colour alone (stock badge shows the quantity / "Low" / "Out").
- Voice: the total and the change are spoken in the screen language (can be turned off).

## Do / don't
- ✅ Icon + word on every button. ❌ Emoji in buttons or menus.
- ✅ One primary button per dialog. ❌ Two green buttons side by side.
- ✅ Numbers right-aligned in tables. ❌ Centered money.
- ✅ Warnings that explain ("only 2 kg in stock"). ❌ Blocking the sale.
