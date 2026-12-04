# Tests

Browser tests use Playwright + Chromium (`npm i -D playwright && npx playwright install chromium` if you don't have it).

```bash
node tests/e2e.test.js    # billing, udhaar, stock, packs, expense, report, PIN, UPI QR, backup, reload
node tests/sync.test.js   # starts the sync server on port 8099 and syncs two browsers
```

Screenshots are written to `tests/out/` (ignored by git). Each script prints what it checked and ends with `ERRORS []` when the page had no JavaScript errors.
