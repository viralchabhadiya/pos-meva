#!/usr/bin/env node
/* Writes docs/CODE-HISTORY.md from git: every commit (date, version, files changed, lines added / removed)
 * and the size of the code base by part at every commit. Staged changes not yet committed are shown as "(next commit)".
 * Run from the repository:  git add -A && node tools/code-history.js
 * No npm packages. */
'use strict';
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const git = (...a) => execFileSync('git', a, { cwd: ROOT, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024, stdio: ['ignore', 'pipe', 'ignore'] });
const AREAS = [ // first match wins
  ['POS screens & logic', f => /^app\/(js\/|app\.js$)/.test(f)],
  ['POS words (3 languages)', f => f === 'app/i18n.js'],
  ['POS design (HTML / CSS)', f => /^app\/[^/]+\.(html|css)$/.test(f)],
  ['Bundled libraries', f => /^app\/lib\//.test(f)],
  ['Sync / email servers', f => /^server(-php)?\//.test(f) && !/data\//.test(f)],
  ['Desktop & mobile apps', f => /^(desktop|mobile)\/[^/]+\.(js|json)$/.test(f) && !/package-lock/.test(f)],
  ['Tests', f => /^tests\//.test(f)],
  ['Documents', f => /\.md$/.test(f)],
  ['Build / tools', f => /^(\.github\/|tools\/)|\.bat$/.test(f)]
];
const TEXT = /\.(js|json|html|css|md|php|yml|bat|svg|htaccess|webmanifest)$|^\.git(ignore|attributes)$|\.htaccess$/;
const areaOf = f => (AREAS.find(([, t]) => t(f)) || [null])[0];
const lines = s => (s.length ? s.split('\n').length - (s.endsWith('\n') ? 1 : 0) : 0);

function sizeAt(rev) { // lines per area at a commit (rev) or in the index (rev = null)
  const files = (rev ? git('ls-tree', '-r', '--name-only', rev) : git('ls-files', '--cached')).split('\n').filter(f => f && TEXT.test(path.basename(f)) && !/package-lock\.json$/.test(f));
  const out = {}; let total = 0;
  for (const f of files) {
    const a = areaOf(f); if (!a) continue;
    let n = 0; try { n = lines(rev ? git('show', `${rev}:${f}`) : git('show', `:${f}`)); } catch (e) { continue; }
    out[a] = (out[a] || 0) + n; total += n;
  }
  out.total = total; return out;
}
function shortstat(s) {
  const m = k => +((s.match(new RegExp('(\\d+) ' + k)) || [])[1] || 0);
  return { files: m('files? changed'), add: m('insertions?\\(\\+\\)'), del: m('deletions?\\(-\\)') };
}
function versionAt(rev) {
  for (const f of ['app/js/main.js', 'app/app.js']) {
    try { const m = (rev ? git('show', `${rev}:${f}`) : git('show', `:${f}`)).match(/APP_VERSION\s*=\s*'([^']+)'/); if (m) return m[1]; } catch (e) { /* not in this commit */ }
  }
  return '';
}

const commits = git('log', '--reverse', '--format=%H\t%ad\t%s', '--date=short').trim().split('\n').filter(Boolean).map(l => {
  const [h, date, subject] = l.split('\t');
  const st = shortstat(git('show', '--shortstat', '--format=', h));
  return { h, date, subject, v: versionAt(h), ...st, size: sizeAt(h) };
});
const staged = git('diff', '--cached', '--shortstat').trim();
if (staged) commits.push({ h: '(next commit)', date: new Date().toISOString().slice(0, 10), subject: 'staged changes, not committed yet', v: versionAt(null), ...shortstat(staged), size: sizeAt(null) });

const fmt = n => n.toLocaleString('en-IN');
const names = AREAS.map(a => a[0]);
let md = `# Code history — how the code base changed

Made from git by \`node tools/code-history.js\` (run it again after every commit; it also shows staged changes as "next commit").
Lines are counted in text files only (no fonts, images or lock files).

## Every commit
| Date | Version | Commit | What | Files | Lines + | Lines − | Code size after |
|---|---|---|---|---|---|---|---|
${commits.map(c => `| ${c.date} | ${c.v || '—'} | \`${c.h.slice(0, 7)}\` | ${c.subject.replace(/\|/g, '/').slice(0, 90)} | ${c.files} | ${fmt(c.add)} | ${fmt(c.del)} | ${fmt(c.size.total)} |`).join('\n')}

## Size of each part (lines) after each commit
| Commit | Version | ${names.join(' | ')} | Total |
|---|---|${names.map(() => '---').join('|')}|---|
${commits.map(c => `| \`${c.h.slice(0, 7)}\` | ${c.v || '—'} | ${names.map(n => fmt(c.size[n] || 0)).join(' | ')} | **${fmt(c.size.total)}** |`).join('\n')}

## Totals
- Commits: ${commits.filter(c => c.h !== '(next commit)').length}${staged ? ' (+ staged changes)' : ''}
- Lines added overall: ${fmt(commits.reduce((a, c) => a + c.add, 0))}, removed: ${fmt(commits.reduce((a, c) => a + c.del, 0))}
- Code base now: ${fmt(commits[commits.length - 1].size.total)} lines

Per-version details (what changed and why): [CHANGELOG.md](../CHANGELOG.md). Audits: [AUDIT.md](AUDIT.md).
`;
fs.writeFileSync(path.join(ROOT, 'docs', 'CODE-HISTORY.md'), md);
console.log('docs/CODE-HISTORY.md written —', commits.length, 'rows');
for (const c of commits) console.log(c.date, (c.v || '-').padEnd(6), c.h.slice(0, 7), String(c.files).padStart(4), ('+' + c.add).padStart(7), ('-' + c.del).padStart(7), String(c.size.total).padStart(7));
