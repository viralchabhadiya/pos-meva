# START — Sukhameva POS ko naye Claude account mein chalu karo

Project ki poori memory isi repo mein hai (`CLAUDE.md`, `docs/HANDOFF.md`). Purani chat ki zaroorat nahi hai.

---

## Step 1 — GitHub jodo (5 minute)
1. Naye Claude account se **claude.ai** par login karo.
2. **Settings → Connectors → GitHub → Connect** (ya seedha https://claude.ai/connect-github).
3. Wahin se **Claude GitHub App** ko repo **`viralchabhadiya/pos-meva`** par install karo.
   - Same GitHub account (viralchabhadiya) ho to bas itna kaafi hai.
   - Alag GitHub account ho to pehle: GitHub → repo → **Settings → Collaborators** → us account ko add karo.

## Step 2 — Claude Code session kholo
1. **claude.ai/code** ya **Claude desktop app** → **New session**.
2. Repository chuno: **`viralchabhadiya/pos-meva`**, branch **`main`**.
3. `CLAUDE.md` apne aap padh liya jaata hai.

## Step 3 — Pehla message (copy-paste karo)
```
Yeh Sukhameva POS project hai (dry fruit dukaan ka offline POS).
Pehle yeh files padho: CLAUDE.md, START.md, docs/HANDOFF.md, docs/TECHNICAL.md, docs/AUDIT.md, CHANGELOG.md.
Phir docs/TESTING.md ke hisaab se saare tests chalao
(npm install --no-save playwright @zxing/library, PHP 8 + pdo_sqlite) aur batao sab PASS hai ya nahi.
Mujhse kuch mat puchna, khud sahi faisla lo. Har kaam: design → build → test → audit → docs
(training Gujarati / Hindi / English bhi) → `git add -A && node tools/code-history.js` → commit → push.
Jawab simple Hinglish mein dena.
```

## Step 4 (optional) — Sirf baat-cheet ke liye claude.ai Project
1. claude.ai → **Projects → New project** ("Sukhameva POS").
2. **Project knowledge** mein upload karo: `CLAUDE.md`, `START.md`, `docs/HANDOFF.md`, `docs/PRD.md`, `docs/FEATURES.md`,
   `docs/TECHNICAL.md`, `docs/AUDIT.md`, `CHANGELOG.md`, `docs/CODE-HISTORY.md`, `docs/design/*.md`.
3. **Project instructions** mein `docs/HANDOFF.md` ke section **1B** wala text paste karo.

---

## Agar GitHub na jude — zip se chalao
1. `SukhamevaPOS-complete-v2.2.0.zip` unzip karo (Mac / PC par).
2. Terminal kholo, us folder mein jaake:
   ```bash
   git clone pos-meva-git-history.bundle pos-meva
   ```
3. `pos-meva` folder ko **Claude desktop app → Claude Code** mein kholo, aur Step 3 wala message bhejo.
4. Baad mein GitHub par bhejna ho: `git remote set-url origin https://github.com/viralchabhadiya/pos-meva.git` → `git push origin main`.

---

## Abhi project kahan hai (6 Dec 2026)
| | |
|---|---|
| Version | **v2.2.0** — commit `038f129`, sab tests PASS (304 checks), saare apps CI mein build |
| Apps download | GitHub → **Actions** → latest "Build apps" → **Artifacts** (.exe, .dmg, .apk, AppImage, iOS) |
| Bina install chalana | `app/index.html` Chrome / Edge mein kholo, ya Windows par `START-POS.bat` |
| Poori memory | `docs/HANDOFF.md` — owner kaun hai, kya maanga, kya bana, har faisla, kya baki hai |
| Rules | `CLAUDE.md` |
| Kya badla | `CHANGELOG.md`, `docs/CODE-HISTORY.md` |
| Audit | `docs/AUDIT.md` (3 audits) |

## Aage kya karna hai
1. Dukaan par asli hardware se test (scanner, printers, kaanta, UPI, Gmail) — `docs/TESTING.md` checklist.
2. Asli items / bhaav (Stock → Excel), owner PIN, GST rate CA se, 2+ PC ho to counter code.
3. Release page chahiye to: `git tag v2.2.0 && git push origin v2.2.0`.
4. Agle features (`docs/ROADMAP.md`): lot / batch-wise stock, pen drive auto-backup, supplier bill mein kai items + GST,
   Gujarati / Hindi email report, Android awaaz.
