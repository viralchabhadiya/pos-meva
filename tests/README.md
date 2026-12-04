# Tests

See [../docs/TESTING.md](../docs/TESTING.md) for what each suite checks.

```bash
npm install --no-save playwright @zxing/library && npx playwright install chromium
node tests/i18n.check.js
node tests/e2e.test.js
node tests/native.test.js
node tests/barcode.test.js
node tests/smtp.test.js
node tests/sync.test.js
BACKEND=php node tests/sync.test.js
```

Helpers: `helpers.js` (open the app, `human()` typing, `scan()` like a USB scanner, checks) and `fake-smtp.js` (a small mail server for tests).
Each script ends with `RESULT: PASS` (exit 0) or `RESULT: FAIL` (exit 1); screenshots go to `tests/out/` (ignored by git).
