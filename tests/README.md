# Tests

Browser tests use Playwright + Chromium (`npm i -D playwright && npx playwright install chromium` if you don't have it).

```bash
node tests/e2e.test.js              # billing, udhaar, stock, packs, expense, report, PIN, UPI QR, backup/restore
node tests/native.test.js           # desktop-app (Electron) and mobile-app (Capacitor) code paths
node tests/sync.test.js             # starts the Node sync server on port 8099 and syncs two browsers
BACKEND=php node tests/sync.test.js # same with the PHP sync server (php -S)
```

Screenshots are written to `tests/out/` (ignored by git). Each script prints ✔ / ✖ per check and ends with `RESULT: PASS` (exit 0) or `RESULT: FAIL` (exit 1).
