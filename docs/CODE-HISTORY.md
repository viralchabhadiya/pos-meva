# Code history — how the code base changed

Made from git by `node tools/code-history.js` (run it again after every commit; it also shows staged changes as "next commit").
Lines are counted in text files only (no fonts, images or lock files).

## Every commit
| Date | Version | Commit | What | Files | Lines + | Lines − | Code size after |
|---|---|---|---|---|---|---|---|
| 2026-12-04 | 1.0.0 | `7dfed06` | Sukhameva POS v1.0.0: offline dry fruit shop POS with optional sync | 30 | 5,392 | 0 | 5,358 |
| 2026-12-04 | 1.1.0 | `23be6da` | v1.1.0: Windows/Mac/Linux/Android/iOS apps, PHP sync, asserted tests | 43 | 7,128 | 128 | 6,279 |
| 2026-12-04 | 1.1.0 | `deeacf5` | Pack items: lock stock field, keep typed pack quantities | 1 | 3 | 1 | 6,281 |
| 2026-12-04 | 2.0.0 | `3a65e79` | v2.0.0: professional redesign, barcode & packing, payments, email reports, full audit | 72 | 4,962 | 2,464 | 8,769 |
| 2026-12-05 | 2.1.0 | `fcb96d0` | v2.1.0: second full audit — 32 fixes, 8 gaps closed, new audit test suite | 48 | 1,359 | 222 | 9,906 |
| 2026-12-06 | 2.2.0 | `(next c` | staged changes, not committed yet | 34 | 1,327 | 44 | 11,189 |

## Size of each part (lines) after each commit
| Commit | Version | POS screens & logic | POS words (3 languages) | POS design (HTML / CSS) | Bundled libraries | Sync / email servers | Desktop & mobile apps | Tests | Documents | Build / tools | Total |
|---|---|---|---|---|---|---|---|---|---|---|---|
| `7dfed06` | 1.0.0 | 1,457 | 201 | 250 | 2,297 | 185 | 0 | 248 | 674 | 46 | **5,358** |
| `23be6da` | 1.1.0 | 1,484 | 207 | 251 | 2,297 | 317 | 208 | 453 | 846 | 216 | **6,279** |
| `deeacf5` | 1.1.0 | 1,486 | 207 | 251 | 2,297 | 317 | 208 | 453 | 846 | 216 | **6,281** |
| `3a65e79` | 2.0.0 | 2,472 | 359 | 496 | 2,459 | 537 | 219 | 794 | 1,214 | 219 | **8,769** |
| `fcb96d0` | 2.1.0 | 2,828 | 422 | 509 | 2,460 | 589 | 225 | 1,202 | 1,451 | 220 | **9,906** |
| `(next c` | 2.2.0 | 3,235 | 584 | 510 | 2,460 | 589 | 226 | 1,395 | 1,886 | 304 | **11,189** |

## Totals
- Commits: 5 (+ staged changes)
- Lines added overall: 20,171, removed: 2,859
- Code base now: 11,189 lines

Per-version details (what changed and why): [CHANGELOG.md](../CHANGELOG.md). Audits: [AUDIT.md](AUDIT.md).
