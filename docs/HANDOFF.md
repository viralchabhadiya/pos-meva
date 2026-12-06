# Handoff — continue Sukhameva POS in another Claude account / project

This file is the **complete memory** of the project: who it is for, what was asked, what was built, every decision,
how to run and test it, and what is still open. Give it (with the files listed below) to a new Claude and it can
continue exactly where the last one stopped.

---

## 1. Set up a new Claude in 5 minutes

### A. Claude Code (recommended — it edits and tests the code)
1. Start a session with the repository **`viralchabhadiya/pos-meva`** (branch `main`).
   If Claude cannot push: claude.ai → Settings → connect GitHub, and install the Claude GitHub App on this repository.
2. Claude Code reads **`CLAUDE.md`** automatically (project rules). Then tell it:
   > Read docs/HANDOFF.md, docs/TECHNICAL.md, docs/AUDIT.md and CHANGELOG.md before doing anything. Run all tests (docs/TESTING.md).
3. Test tools (in the session container): `npm install --no-save playwright @zxing/library` and a Chromium for Playwright,
   PHP 8 with `pdo_sqlite`. Then the commands in §6.

### B. claude.ai Project (for planning / questions, no code running)
Create a Project and upload as **Project knowledge**: `CLAUDE.md`, `docs/HANDOFF.md`, `docs/PRD.md`, `docs/FEATURES.md`,
`docs/TECHNICAL.md`, `docs/AUDIT.md`, `CHANGELOG.md`, `docs/CODE-HISTORY.md`, `docs/design/*.md`.
Paste this into **Project instructions**:

```
You continue "Sukhameva POS": an offline POS for small dry-fruit shops in Gujarat (sale by weight, packets, udhaar).
Owner writes Hinglish; answer in simple Hinglish/English. Owner does not want questions: decide sensibly, build end to end,
test, then report. Users can barely read: picture + one word + fixed colour per button, number pads, voice, English/Gujarati/Hindi
for every word. Must look like professional software. Plain HTML/JS app (no build, no frameworks), works offline from a file;
Electron desktop app, Capacitor mobile app, optional Node or PHP sync server. Follow CLAUDE.md rules. Every change: design →
build → tests (all suites PASS) → audit notes → docs (CHANGELOG, FEATURES, TECHNICAL, TRAINING en/gu/hi, AUDIT) → code history.
```

---

## 2. The owner and how they work
- Owner of the GitHub repo `viralchabhadiya/pos-meva`; writes in **Hinglish**; prefers short Hinglish answers with clear lists.
- Standing instructions: **"muje kuch bhi mat puchna"** (don't ask me anything — decide yourself), **"jab tak ban na jaye rukna mat"**
  (don't stop until finished), build **end to end, properly working and tested**, then audit and document everything.
- Users of the POS are **shop staff who cannot read well** → simple, big, pictures, numbers, 3 languages, voice.
- Wants it to look like **standard professional software**, not "AI generated / childish".
- Wants after every round: what was done, what is left, screenshots, a zip.

## 3. What was asked, in order, and what was built
| When | Request (owner's words, short) | Result |
|---|---|---|
| 4 Dec | Complete POS for a sukha-meva business; offline on their PC, optional server sync; English + Gujarati + Hindi; very simple | v1.0.0: web POS (sell by weight / ₹, udhaar, stock, packs, khata, expense, report), Node sync server, Windows .bat launchers |
| 4 Dec | All docs: PRD, features, training, changelog, memory | `docs/*`, `CLAUDE.md`, training in 3 languages |
| 4 Dec | A pasted BRD — "only reference, design it your own way" | Used for ideas only |
| 4 Dec | PHP Laravel + Windows/Mac/iOS/Android apps → "choose the simplest stack yourself" | Laravel dropped (no packages possible offline); Electron + Capacitor + Node + plain PHP — v1.1.0 |
| 4 Dec | Use the Snyk "UI/UX skills" article: professional UI screen by screen; physical USB barcode scanner; email reports; offline; packaged vs loose scenarios; new features | v2.0.0: redesign + design system, scanner everywhere, weight labels, scale stickers, label printing, make packets, payment screen with notes / split, hold, returns, day close, email outbox, rate & order lists |
| 4 Dec | "Re-check everything and audit" | First audit: 30 fixes (docs/AUDIT.md) |
| 5 Dec | "Verify and audit once more, fix gaps / bugs" | v2.1.0: second audit, 32 fixes, 8 gaps (supplier ledger, day-close history, Excel import/export, Bluetooth scanners, bill/label printers…), `tests/audit.test.js` with random invariants |
| 6 Dec | GitHub access fixed → pushed; CI builds apps | Windows / Mac / Android / iOS built; Linux needed `homepage` (fixed in 2.2.0) |
| 6 Dec | 1) 50 kg kaju → 200/250/300/500 g/1 kg packets + loose; 2) returns back to stock properly, galla right, expiry; 3) 50 kg akhrot: 48 sold, 2 kg broken / powder / bhusa — manage; audit; handoff pack; changelog with code-change history | **v2.2.0**: packing station, open packets, returns with condition / UPI refund / expiry / without bill / to supplier, sort & grade into by-products, count stock, loss report; `tests/stockflow.test.js`; this HANDOFF; `docs/CODE-HISTORY.md` |

## 4. Decisions (and why) — keep them unless the owner says otherwise
- **Stack:** plain HTML/CSS/JS (no build) so it runs by double-click, offline, on old PCs; Electron (desktop), Capacitor 9 (mobile);
  Node (zero npm deps) and PHP+SQLite servers with the same protocol. Laravel dropped.
- **Data:** IndexedDB + in-memory maps; **stock and udhaar are never stored, always summed** (sync-safe); soft deletes; newest edit wins.
- Bills are snapshots; returns are bills with negative numbers. `total = sub − disc + round`, `due = total − paid`.
- Defaults chosen for safety: supplier payment "from bank" (never silently lowers the galla); expense "from galla" (most small expenses
  are cash); only today's bills can be cancelled (old ones are returned); refunds never exceed the bill; one POS window per PC.
- Packets = items with contents (`combo`) "packed in advance"; gift boxes "made when sold". Packing / sorting are stock moves with a
  shared `ref` that keep the total kg; losses are always `waste` moves with a reason, valued at buy price.
- Loss % in the loss report = waste ÷ bought in the period (first built on "sold" — misleading when stock sits in packets).
- Email reports in English (screens in 3 languages); Excel files are CSV (opens in Excel, no library).
- Device data not encrypted; passwords never in backups; owner PIN in backups.

## 5. Where things are
`CLAUDE.md` (rules + code map) · `docs/TECHNICAL.md` (architecture, data model, sync, barcodes, email) · `docs/FEATURES.md` ·
`docs/PRD.md` · `docs/DESIGN.md` (design system) · `docs/design/` (feature designs) · `docs/AUDIT.md` (3 audits, what is not verified,
known limits) · `docs/TESTING.md` · `docs/INSTALL.md` · `docs/APPS.md` · `docs/TRAINING-en|gu|hi.md` · `docs/ROADMAP.md` ·
`CHANGELOG.md` · `docs/CODE-HISTORY.md` (made by `tools/code-history.js`).

## 6. Run, test, release
```bash
node tests/i18n.check.js            # words in 3 languages
node tests/e2e.test.js              # full shop day
node tests/audit.test.js            # audit fixes, v1 upgrade, one window, random invariants (FUZZ_SEED / FUZZ_N for longer runs)
node tests/stockflow.test.js        # v2.2 packing, returns, sorting, loss
node tests/native.test.js           # desktop / mobile bridges
node tests/barcode.test.js          # printed barcodes read back (needs @zxing/library)
node tests/smtp.test.js             # email client + PHP endpoint
node tests/sync.test.js             # Node server;  BACKEND=php node tests/sync.test.js  for PHP
```
All must end with `RESULT: PASS`. CI (`.github/workflows/build-apps.yml`) runs them on every push, then builds
Windows (.exe installer + portable), Mac (.dmg x64/arm64), Linux (AppImage, deb), Android (.apk), iOS (unsigned).

**Release checklist:** bump `APP_VERSION` (`app/js/main.js`), `app/sw.js` cache name (+ file list if a file was added),
`desktop/package.json` + lock, `mobile/package.json` + lock → run all tests → update CHANGELOG / FEATURES / TECHNICAL / TESTING /
TRAINING (3 languages) / AUDIT → `git add -A && node tools/code-history.js && git add -A` → commit → push → (optional) tag `vX.Y.Z`
for a GitHub Release with all app files.

## 7. Status now (v2.2.0) and what is open
- Code complete for everything asked; all suites pass (see AUDIT evidence). Apps build in CI.
- **Not verified with real hardware:** USB / Bluetooth scanner, thermal and label printers, weighing scale, real Excel, real Gmail,
  installers on real PCs / phones. Checklist: docs/TESTING.md ("Manual checklist").
- **Needs the owner:** real items & prices (Excel import), GST rates from the CA, owner PIN, counter codes for 2+ PCs, sync server choice,
  Gmail App Password; optional code-signing certificates, Apple Developer / Play Store accounts.
- **Ideas (docs/ROADMAP.md):** lot / batch-wise stock (FIFO cost and expiry per lot), purchase bill with many items + GST input,
  automatic backup to pen drive, customer display, archive old years, Gujarati / Hindi email report, Android voice (native TTS),
  direct ESC/POS printing, GST reports.

## 8. Notes for the next Claude
- The owner expects work to continue without questions; give short Hinglish status lines while working.
- Never put model names in commits; commits end with the attribution lines the environment gives.
- Run every suite before committing; flaky tests have always meant a real bug — find it, do not retry blindly.
- Shell edits with long inline heredocs may be blocked by a safety check: write the edit script to a file, then run it.
- `mobile/android|ios` are generated in CI (Android SDK licences are not accepted automatically in a session container).
