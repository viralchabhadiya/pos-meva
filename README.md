# 🥜 Sukhameva POS

Billing, stock and khata software for **dry fruit (sukha meva) shops** — loose items by weight, packets, gift boxes, udhaar.
Works **offline**, no monthly fee. Looks like professional software, yet simple enough for staff who cannot read well:
every button is a picture + one word + a fixed colour, numbers are typed on big number pads, and the total and change are spoken.

Screens in **English · ગુજરાતી · हिन्दी** (switch any time, top-right).

| Sell | Bills | Stock | Khata | Expense | Report | Settings |
|---|---|---|---|---|---|---|
| Tap item → grams or ₹; **USB / Bluetooth scanner** anywhere; cash by tapping notes, UPI QR, card, udhaar, split; hold; voice | reprint, WhatsApp, **return items**, cancel, filters | stock in, wastage, **make packets**, **barcode labels**, rate list, order list, **packing (all sizes)**, **sort broken / powder**, count stock, return to supplier, **supplier ledger**, expiry, **Excel import** | udhaar ledger, money received, WhatsApp reminders, **udhaar list to Excel** | one-tap expenses (galla or bank) | profit, cash in drawer, **day close (galla count)** + history, **loss & sorting**, Excel, **email report** | shop, **bill & label printer**, scanner & scale stickers, email, voice, PIN, backup, sync |

## 📲 Get it
| Windows | Mac | Linux | Android | iPhone / iPad | No install |
|---|---|---|---|---|---|
| `.exe` installer / portable | `.dmg` | `.AppImage` / `.deb` | `.apk` | `.ipa` (needs Apple signing) | `START-POS.bat` or open `app/index.html` |

App files are built automatically by GitHub Actions (repo → **Actions → Build apps → Artifacts**, or **Releases** for a version tag).
Install steps: [docs/APPS.md](docs/APPS.md).

### Start without installing (Windows PC)
1. GitHub → **Code → Download ZIP** → unzip (e.g. `C:\SukhamevaPOS`).
2. Double-click **`MAKE-DESKTOP-ICON.bat`** once → **Sukhameva POS** icon on the Desktop.
3. Open it → a short setup asks language, shop name, printer → start billing.

> Data stays on this PC. Take a **Backup** every week (Settings → Backup) or turn on **Online sync**.

## ☁️ Sync & email (optional)
- **Shop Wi-Fi:** install Node.js LTS on one PC, double-click **`START-SERVER.bat`** (shows the address and password).
- **Online:** upload `server-php/` to any PHP hosting (set the password in `config.php`).
- Every PC / phone: **Settings → Online sync** → address, Shop ID, password. Give each billing PC its own **counter code** (A, B…).
- **Email reports:** desktop app sends by itself (SMTP, e.g. Gmail App Password); browser/phone via the server. Offline → sent later.

Full guide: [docs/INSTALL.md](docs/INSTALL.md)

## 📚 Documents
| Document | For whom |
|---|---|
| [docs/TRAINING-hi.md](docs/TRAINING-hi.md) · [TRAINING-gu.md](docs/TRAINING-gu.md) · [TRAINING-en.md](docs/TRAINING-en.md) | owner & staff — step by step |
| [docs/INSTALL.md](docs/INSTALL.md) | PC, printer, **scanner, label printer, scale stickers, email**, sync server, problems |
| [docs/APPS.md](docs/APPS.md) | Windows / Mac / Linux / Android / iOS apps |
| [docs/FEATURES.md](docs/FEATURES.md) | everything the POS does |
| [docs/DESIGN.md](docs/DESIGN.md) | design system: colours, type, components, accessibility |
| [docs/PRD.md](docs/PRD.md) | product requirements |
| [docs/TECHNICAL.md](docs/TECHNICAL.md) | developers: code map, data model, sync, barcodes, email |
| [docs/TESTING.md](docs/TESTING.md) | 8 automated test suites (259 checks) + shop checklist |
| [docs/AUDIT.md](docs/AUDIT.md) | three audits: 65 findings fixed, gaps closed, what is not verified yet |
| [START.md](START.md) | naye Claude account mein shuru karne ke steps (Hinglish) |
| [docs/HANDOFF.md](docs/HANDOFF.md) | full project memory — continue in another Claude account / project |
| [docs/CODE-HISTORY.md](docs/CODE-HISTORY.md) | how much code changed in every commit and version |
| [docs/ROADMAP.md](docs/ROADMAP.md) | next ideas |
| [CHANGELOG.md](CHANGELOG.md) | what changed |
| [CLAUDE.md](CLAUDE.md) | project memory / rules for future development |

## 🗂️ Folder
```
app/          the POS (plain HTML/CSS/JS, no build) — js/ modules, lib/ (QR, barcode, icons), fonts/
desktop/      Windows / Mac / Linux app (Electron) — wraps app/
mobile/       Android / iOS app (Capacitor) — wraps app/
server/       sync + email server (Node.js, no npm packages)
server-php/   sync + email for normal PHP hosting (SQLite)
tests/        automated tests (Playwright etc.)
docs/         all documents
.github/      GitHub Actions: tests + builds all apps
START-POS.bat  START-SERVER.bat  MAKE-DESKTOP-ICON.bat
```

Third-party: [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) (MIT), [Lucide](https://lucide.dev) icons (ISC),
[Hind](https://github.com/itfoundry/hind) fonts (SIL OFL) — all included, nothing downloaded at run time.
