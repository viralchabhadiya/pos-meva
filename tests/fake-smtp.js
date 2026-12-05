/* A tiny fake email server for tests. Speaks enough SMTP (plain, STARTTLS, or SSL) and keeps what it receives. */
const net = require('net');
const tls = require('tls');
const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const os = require('os');

function selfSignedCert() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'smtpcert-'));
  execSync(`openssl req -x509 -newkey rsa:2048 -nodes -keyout ${dir}/k.pem -out ${dir}/c.pem -days 1 -subj "/CN=localhost"`, { stdio: 'ignore' });
  return { key: fs.readFileSync(`${dir}/k.pem`), cert: fs.readFileSync(`${dir}/c.pem`) };
}

/* mode: 'plain' | 'starttls' | 'ssl' */
function startFakeSmtp(port, mode, user, pass) {
  const got = [];
  const creds = mode === 'plain' ? null : selfSignedCert();
  const handle = (sock0) => {
    let sock = sock0, buf = '', inData = false, data = '', mail = { auth: false };
    const w = s => sock.write(s + '\r\n');
    const onData = d => {
      buf += d.toString('utf8');
      for (;;) {
        if (inData) {
          const i = buf.indexOf('\r\n.\r\n'); if (i < 0) return;
          data += buf.slice(0, i); buf = buf.slice(i + 5); inData = false;
          mail.data = data.replace(/^\.\./gm, '.'); got.push(mail); mail = { auth: mail.auth }; data = ''; w('250 OK queued');
          continue;
        }
        const i = buf.indexOf('\r\n'); if (i < 0) return;
        const line = buf.slice(0, i); buf = buf.slice(i + 2);
        const up = line.toUpperCase();
        if (up.startsWith('EHLO')) { sock.write('250-localhost\r\n' + (mode === 'starttls' && !sock.encrypted ? '250-STARTTLS\r\n' : '') + '250 AUTH PLAIN LOGIN\r\n'); }
        else if (up === 'STARTTLS') {
          w('220 go ahead'); sock.removeListener('data', onData);
          const s2 = new tls.TLSSocket(sock, { isServer: true, key: creds.key, cert: creds.cert });
          sock = s2; sock.on('data', onData); sock.on('error', () => {});
          return;
        } else if (up.startsWith('AUTH PLAIN ')) {
          const [, u, p] = Buffer.from(line.slice(11), 'base64').toString().split('\0');
          if (u === user && p === pass) { mail.auth = true; w('235 ok'); } else w('535 bad auth');
        } else if (up === 'AUTH LOGIN') { w('334 VXNlcm5hbWU6'); mail.step = 'u'; }
        else if (mail.step === 'u') { mail.u = Buffer.from(line, 'base64').toString(); mail.step = 'p'; w('334 UGFzc3dvcmQ6'); }
        else if (mail.step === 'p') { mail.step = ''; const p = Buffer.from(line, 'base64').toString(); if (mail.u === user && p === pass) { mail.auth = true; w('235 ok'); } else w('535 bad auth'); }
        else if (up.startsWith('MAIL FROM')) { if (user && !mail.auth) w('530 auth first'); else { mail.from = line; w('250 ok'); } }
        else if (up.startsWith('RCPT TO')) { mail.to = (mail.to || []).concat(line.match(/<([^>]+)>/)[1]); w('250 ok'); }
        else if (up === 'DATA') { inData = true; w('354 send'); }
        else if (up === 'QUIT') { w('221 bye'); sock.end(); return; }
        else w('250 ok');
      }
    };
    sock.on('data', onData); sock.on('error', () => {});
    sock.write('220 fake smtp ready\r\n');
  };
  const server = mode === 'ssl' ? tls.createServer({ key: creds.key, cert: creds.cert }, handle) : net.createServer(handle);
  return new Promise(res => server.listen(port, '127.0.0.1', () => res({ server, got, close: () => server.close() })));
}
/* decode a received message: subject, text, attachment names */
function decodeMail(raw) {
  const head = raw.split(/\r?\n\r?\n/)[0].replace(/\r?\n[ \t]+/g, ' '); // headers, folded lines joined (RFC 5322)
  const word = s => s.replace(/\?=\s+=\?/g, '?==?').replace(/=\?UTF-8\?B\?([^?]+)\?=/g, (m, b) => Buffer.from(b, 'base64').toString('utf8'));
  const subject = word((head.match(/^Subject: (.*)$/m) || [])[1] || '');
  const from = word((head.match(/^From: (.*)$/m) || [])[1] || '');
  const parts = raw.split(/\r\n--[^\r\n]+\r\n/);
  const texts = parts.filter(p => /Content-Type: text\/plain/.test(p)).map(p => Buffer.from(p.split('\r\n\r\n')[1].replace(/\s+/g, ''), 'base64').toString('utf8'));
  const files = [...raw.matchAll(/filename="([^"]+)"/g)].map(m => m[1]);
  return { subject, from, head, text: texts[0] || '', files };
}
module.exports = { startFakeSmtp, decodeMail };
