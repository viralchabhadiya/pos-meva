/* Checks that every word the POS shows exists in English, Gujarati and Hindi.
 * Run: node tests/i18n.check.js  (no browser needed) */
const fs = require('fs');
const path = require('path');
const APP = path.join(__dirname, '..', 'app');
global.I18N = null;
eval(fs.readFileSync(path.join(APP, 'i18n.js'), 'utf8').replace('const I18N', 'global.I18N'));

const code = fs.readdirSync(path.join(APP, 'js')).map(f => fs.readFileSync(path.join(APP, 'js', f), 'utf8')).join('\n');
const used = new Set();
for (const m of code.matchAll(/\b(?:t|tl)\('([a-zA-Z0-9_]+)'/g)) if (!m[1].endsWith('_')) used.add(m[1]);
// keys built from parts at run time (menu, categories, expense types, wastage reasons, settings sections, payment modes)
const dynamic = ['nav_sell', 'nav_bills', 'nav_stock', 'nav_cust', 'nav_exp', 'nav_report', 'nav_settings',
  'cat_dry', 'cat_dates', 'cat_seeds', 'cat_berry', 'cat_roast', 'cat_gift', 'cat_other',
  'exp_rent', 'exp_salary', 'exp_light', 'exp_transport', 'exp_tea', 'exp_packing', 'exp_repair', 'exp_other',
  'w_dry_loss', 'w_damaged', 'w_pest', 'w_other', 'w_expired', 'w_packing', 'w_sort', 'w_returned', 'w_count', 'by_broken', 'by_powder', 'cash', 'upi', 'card', 'udhaar', 'split',
  'shop_info', 'printer', 'barcode_scale', 'email_reports', 'voice_sound', 'security', 'backup', 'sync', 'about',
  'stock_in', 'wastage', 'adjust', 'packing', 'return', 'bill', 'edit_customer', 'new_customer', 'packet', 'gift_box', 'lock', 'locked'];
for (const k of dynamic) used.add(k);

let bad = 0;
for (const L of ['en', 'gu', 'hi']) {
  const miss = [...used].filter(k => !I18N[L][k]);
  console.log(`${L}: ${used.size - miss.length}/${used.size} words` + (miss.length ? ' — MISSING: ' + miss.join(' ') : ''));
  bad += miss.length;
}
for (const L of ['gu', 'hi']) {
  const miss = Object.keys(I18N.en).filter(k => !I18N[L][k]);
  if (miss.length) { console.log(`${L} lacks English keys: ${miss.join(' ')}`); bad += miss.length; }
  // placeholders like {amt} must be the same in every language
  for (const k of Object.keys(I18N.en)) {
    const ph = s => (String(s).match(/\{\w+\}/g) || []).sort().join();
    if (I18N[L][k] && ph(I18N.en[k]) !== ph(I18N[L][k])) { console.log(`${L}.${k}: placeholders differ`); bad++; }
  }
}
console.log(bad ? `\nRESULT: FAIL — ${bad} problems` : '\nRESULT: PASS — all words in 3 languages');
process.exit(bad ? 1 : 0);
