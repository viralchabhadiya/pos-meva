/* Email sending: server/smtp.js (used by desktop app + Node server) against a fake mail server,
 * in plain, STARTTLS and SSL modes, plus the PHP email endpoint. Run: node tests/smtp.test.js */
const path = require('path');
const { spawn } = require('child_process');
const { startFakeSmtp, decodeMail } = require('./fake-smtp');
const os = require('os');
const fs = require('fs');
const { sendMail, buildMessage } = require('../server/smtp');
const { checker } = require('./helpers');
const { check, finish } = checker();

(async () => {
  console.log('— message headers');
  {
    const long = 'સુકામેવા ભંડાર — રિપોર્ટ ' + 'કાજુ બદામ પિસ્તા અખરોટ '.repeat(8) + '₹12,345';
    const raw = buildMessage({ from: 'સુકામેવા ભંડાર <shop@example.com>' }, { to: 'owner@example.com', subject: long, text: 'x', attachments: [] });
    const d = decodeMail(raw.replace(/\r?\n/g, '\r\n'));
    const headLines = raw.split('\r\n\r\n')[0].split('\r\n');
    check('long Gujarati subject arrives whole', d.subject === long, d.subject);
    check('every header line is short (folded, ≤ 78 chars)', headLines.every(l => l.length <= 78), headLines.filter(l => l.length > 78).map(l => l.length));
    check('sender name encoded, address kept readable', /<shop@example\.com>$/m.test(d.head) && d.from === 'સુકામેવા ભંડાર <shop@example.com>', d.from);
    const evil = buildMessage({ from: 'shop@example.com' }, { to: 'owner@example.com', subject: 'Report\r\nBcc: someone@evil.test', text: 'x', attachments: [{ filename: 'a"\r\nX-Bad: 1.csv', content: 'a' }] });
    const eh = decodeMail(evil).head;
    check('a new line in subject / file name cannot add a header', !/^Bcc:/mi.test(eh) && !/^X-Bad:/mi.test(evil), eh);
  }
  const msgLong = { to: 'owner@example.com', subject: 'દૈનિક રિપોર્ટ — ' + 'વેચાણ '.repeat(30), text: 'ok', html: '', attachments: [] };

  const msg = { to: 'owner@example.com', subject: 'Sukhameva — रिपोर्ट 04-12', text: 'Total sale: ₹2,716\n.line starting with dot', html: '<b>₹2,716</b>',
    attachments: [{ filename: 'bills.csv', content: 'Bill,Total\n1,905\n', contentType: 'text/csv' }] };

  for (const [mode, port] of [['plain', 2525], ['starttls', 2587], ['ssl', 2465]]) {
    console.log('\n— smtp.js ' + mode);
    const fake = await startFakeSmtp(port, mode, 'shop@example.com', 'app-pass');
    try {
      await sendMail({ host: '127.0.0.1', port, secure: mode === 'plain' ? 'none' : mode, user: 'shop@example.com', pass: 'app-pass', insecure: true }, msg);
      const m = fake.got[0], d = decodeMail(m.data);
      check(`${mode}: mail delivered with login`, m && m.auth && m.to[0] === 'owner@example.com');
      check(`${mode}: Hindi subject and ₹ text intact`, d.subject === msg.subject && d.text === msg.text, d);
      check(`${mode}: Excel file attached`, d.files.includes('bills.csv'));
      if (mode === 'plain') {
        await sendMail({ host: '127.0.0.1', port, secure: 'none', user: 'shop@example.com', pass: 'app-pass' }, msgLong);
        check('plain: long Gujarati subject delivered whole', decodeMail(fake.got[1].data).subject === msgLong.subject);
      }
    } catch (e) { check(`${mode}: send`, false, e.message); }
    try {
      await sendMail({ host: '127.0.0.1', port, secure: mode === 'plain' ? 'none' : mode, user: 'shop@example.com', pass: 'wrong', insecure: true }, msg);
      check(`${mode}: wrong password refused`, false);
    } catch (e) { check(`${mode}: wrong password refused`, /535/.test(e.message), e.message); }
    fake.close();
  }

  console.log('\n— PHP email endpoint');
  const fake = await startFakeSmtp(2526, 'plain', 'php@example.com', 'pw');
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pos-php-mail-'));
  const php = spawn('php', ['-S', '127.0.0.1:8097', 'router.php'], { cwd: path.join(__dirname, '..', 'server-php'),
    env: { ...process.env, SYNC_PASSWORD: 'secret1', DATA_DIR: dataDir, SMTP_HOST: '127.0.0.1', SMTP_PORT: '2526', SMTP_SECURE: 'none', SMTP_USER: 'php@example.com', SMTP_PASS: 'pw' } });
  await new Promise(r => setTimeout(r, 700));
  const post = body => fetch('http://127.0.0.1:8097/api/email', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then(r => r.json());
  const bad = await post({ shop: 'myshop', key: 'nope', msg });
  check('PHP: wrong password refused', bad.ok === false && /Wrong password/.test(bad.error));
  const ok = await post({ shop: 'myshop', key: 'secret1', msg });
  check('PHP: email sent', ok.ok === true, ok);
  const d = fake.got[0] && decodeMail(fake.got[0].data);
  check('PHP: subject, text and file arrive', d && d.subject === msg.subject && d.text.replace(/\r/g, '') === msg.text && d.files.includes('bills.csv'), d);
  const badTo = await post({ shop: 'myshop', key: 'secret1', msg: { ...msg, to: 'not-an-email' } });
  check('PHP: bad address refused (not counted)', badTo.ok === false && /Bad email/.test(badTo.error));
  let last = null;
  for (let i = 0; i < 30; i++) last = await post({ shop: 'myshop', key: 'secret1', msg: { ...msg, attachments: [] } });
  check('PHP: at most 30 emails an hour per shop', last && last.ok === false && /Too many/.test(last.error) && fake.got.length === 30, { last, sent: fake.got.length });
  const other = await post({ shop: 'othershop', key: 'secret1', msg: { ...msg, attachments: [] } });
  check('PHP: limit is per shop', other.ok === true, other);
  php.kill(); fake.close();
  fs.rmSync(dataDir, { recursive: true, force: true });
  process.exit(finish([]));
})().catch(e => { console.error('CRASH', e); process.exit(1); });
