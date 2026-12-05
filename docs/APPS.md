# Apps — Windows, Mac, Linux, Android, iOS

All apps show **the same POS** (`app/` folder). Change the POS once, every app gets it.

| Platform | Made with | File | Data stored |
|---|---|---|---|
| Windows | Electron | `SukhamevaPOS-<ver>-win-x64.exe` (installer) or `…-portable.exe` | `%APPDATA%\Sukhameva POS` |
| Mac | Electron | `SukhamevaPOS-<ver>-mac-arm64.dmg` (M1/M2/M3…) / `…-mac-x64.dmg` (Intel) | `~/Library/Application Support/Sukhameva POS` |
| Linux | Electron | `.AppImage` / `.deb` | `~/.config/Sukhameva POS` |
| Android | Capacitor | `SukhamevaPOS-android.apk` | inside the app |
| iOS (iPhone/iPad) | Capacitor | `SukhamevaPOS-ios-unsigned.ipa` | inside the app |
| Any browser | — | `app/index.html` or the sync server address | that browser |

> Each device keeps its own data. To share data between devices, turn on **Online sync** (Settings) on each one.

## Where do I get the files?
They are built automatically by GitHub Actions (`.github/workflows/build-apps.yml`) every time code is pushed:
1. Open the repository on GitHub → **Actions** → latest **Build apps** run → **Artifacts** at the bottom → download.
2. Or push a version tag (e.g. `git tag v1.1.0 && git push --tags`): all files appear under **Releases**.

## Install

### Windows
Double-click `SukhamevaPOS-…-win-x64.exe` → Next → Install. A **Sukhameva POS** icon is made on the Desktop.
Windows may say "Windows protected your PC" (the app is not code-signed): click **More info → Run anyway**.
No installer allowed? Use the `…-portable.exe` (runs without installing).

Desktop-app extras: **Print directly** (Settings → Printer & bill) prints with no print window; choose a **bill printer** and a
**label printer** there (labels get their own paper size);
**email reports** are sent by the app itself (Settings → Email reports → SMTP); F11 = full screen; weighing scale (first serial/USB port).

### Mac
Open the `.dmg`, drag **Sukhameva POS** to Applications. First time: right-click the app → **Open** → **Open**
(the app is not notarised by Apple). If Mac says the app is "damaged": run in Terminal
`xattr -cr "/Applications/Sukhameva POS.app"`.

### Android
Copy `SukhamevaPOS-android.apk` to the phone (WhatsApp to yourself / USB / Drive) → tap it → allow
"Install unknown apps" for that app → Install. Works on Android 8 and newer.

On mobile:
- **Print** opens the Share menu. For a Bluetooth thermal printer install the free **RawBT** app and choose it.
- **Backup** opens Share: save to Google Drive or send on WhatsApp. **Restore**: Settings → Restore → pick the file.
- Spoken total / change does not work in the Android app (Android's web view has no speech engine); the amounts are always shown big.

### iPhone / iPad
Apple allows installing only signed apps. Options:
1. **App Store / TestFlight (best):** needs a paid Apple Developer account (yearly fee) and a Mac with Xcode:
   `cd mobile && npm ci && npm run add:ios && npm run icons && npx cap open ios` → set your Team in *Signing* → Product → Archive → Distribute.
2. **Sideload the unsigned `.ipa`** with a free Apple ID using AltStore or Sideloadly (app must be refreshed every 7 days).
3. **No app needed:** open the sync server address in Safari → Share → **Add to Home Screen**. Works like an app.

## Build yourself (developers)

### Desktop (needs Node 22+)
```bash
cd desktop
npm ci
npm start            # run on this computer
npm run dist:win     # on Windows  → desktop/dist/*.exe
npm run dist:mac     # on a Mac    → desktop/dist/*.dmg
npm run dist:linux   # on Linux    → desktop/dist/*.AppImage, *.deb
```
`copy-app.js` copies `../app` into `desktop/www` before every run/build. Code signing: set `CSC_LINK` / `CSC_KEY_PASSWORD`
(Windows) or an Apple Developer ID (Mac) — see electron-builder docs. Without them the apps are unsigned (work fine).

### Mobile (needs Node 24+, Android Studio / JDK 21 for Android, Xcode for iOS)
```bash
cd mobile
npm ci
npm run add:android   # makes mobile/android (also fixes http sync on Wi-Fi)
npm run add:ios       # makes mobile/ios (on a Mac)
npm run icons         # app icon + splash from assets/logo.png
npm run apk           # → mobile/android/app/build/outputs/apk/debug/app-debug.apk
npx cap open android  # or: npx cap open ios
```
After changing `app/`: `npm run sync` copies it into the native projects.

**Play Store:** make a keystore once (`keytool -genkey -v -keystore release.keystore -alias pos -keyalg RSA -keysize 2048 -validity 10000`),
keep it safe, and add GitHub secrets `ANDROID_KEYSTORE_BASE64` (`base64 -w0 release.keystore`), `ANDROID_KEYSTORE_PASSWORD`,
`ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`. The workflow then also builds `SukhamevaPOS-android-release.apk`.
For the Play Store upload an AAB: `npx cap build android --androidreleasetype AAB …`.

## How the apps talk to the POS
The POS checks what it runs in (`NATIVE` in `app/js/core.js`):
- Desktop: `window.posDesktop.print({silent, deviceName, pageSize})` and `posDesktop.printers()` from `desktop/preload.js` → Electron prints
  on the chosen bill / label printer. `posDesktop.sendMail` sends report emails. Web links open in the normal browser.
- Mobile: `Capacitor.Plugins.Filesystem` + `Share` for backup, Excel and bill sharing; WhatsApp links open the WhatsApp app.
- Browser: normal print dialog and downloads.
Tested by `tests/native.test.js` (fakes both bridges).
