/* Minimal SMTP client (no npm packages) used by the sync server and the desktop app to email reports.
 * cfg: { host, port, secure: 'ssl' | 'starttls' | 'none', user, pass, from, insecure (tests only) }
 * msg: { to, subject, text, html, attachments: [{ filename, content, contentType }] } */
'use strict';
const net = require('net');
const tls = require('tls');
const os = require('os');
const crypto = require('crypto');

function b64(s) { return Buffer.from(String(s), 'utf8').toString('base64'); }
function wrap76(s) { return s.replace(/.{1,76}/g, '$&\r\n').trimEnd(); }
function encHeader(s) { return /^[\x20-\x7e]*$/.test(s) ? s : '=?UTF-8?B?' + b64(s) + '?='; }
function addrOnly(s) { const m = String(s).match(/<([^>]+)>/); return (m ? m[1] : String(s)).trim(); }

function buildMessage(cfg, msg) {
  const from = cfg.from || cfg.user;
  const to = [].concat(msg.to).join(', ');
  const id = crypto.randomBytes(12).toString('hex');
  const mix = 'mix_' + id, alt = 'alt_' + id;
  const h = [
    `From: ${encHeader(from)}`, `To: ${to}`, `Subject: ${encHeader(msg.subject || '')}`, `Date: ${new Date().toUTCString()}`,
    `Message-ID: <${id}@sukhameva-pos>`, 'MIME-Version: 1.0', `Content-Type: multipart/mixed; boundary="${mix}"`
  ];
  const parts = [
    `--${mix}`, `Content-Type: multipart/alternative; boundary="${alt}"`, '',
    `--${alt}`, 'Content-Type: text/plain; charset=UTF-8', 'Content-Transfer-Encoding: base64', '', wrap76(b64(msg.text || '')),
    `--${alt}`, 'Content-Type: text/html; charset=UTF-8', 'Content-Transfer-Encoding: base64', '', wrap76(b64(msg.html || (msg.text || ''))),
    `--${alt}--`
  ];
  for (const a of msg.attachments || []) {
    parts.push(`--${mix}`, `Content-Type: ${a.contentType || 'application/octet-stream'}; name="${encHeader(a.filename)}"`,
      'Content-Transfer-Encoding: base64', `Content-Disposition: attachment; filename="${encHeader(a.filename)}"`, '',
      wrap76(Buffer.from(a.content || '', 'utf8').toString('base64')));
  }
  parts.push(`--${mix}--`, '');
  return h.join('\r\n') + '\r\n\r\n' + parts.join('\r\n');
}

function sendMail(cfg, msg) {
  return new Promise((resolve, reject) => {
    if (!cfg || !cfg.host) return reject(new Error('SMTP server not set'));
    const rcpts = [].concat(msg.to).map(addrOnly).filter(Boolean);
    if (!rcpts.length) return reject(new Error('No email address'));
    const secure = cfg.secure || (+cfg.port === 465 ? 'ssl' : 'starttls');
    const port = +cfg.port || (secure === 'ssl' ? 465 : 587);
    const tlsOpts = { servername: net.isIP(cfg.host) ? undefined : cfg.host, rejectUnauthorized: !cfg.insecure };
    let sock = secure === 'ssl' ? tls.connect({ host: cfg.host, port, ...tlsOpts }) : net.connect({ host: cfg.host, port });
    let buf = '', waiter = null, done = false;
    const timer = setTimeout(() => fail(new Error('SMTP timeout')), 30000);
    function fail(e) { if (done) return; done = true; clearTimeout(timer); try { sock.destroy(); } catch (x) { /* ignore */ } reject(e); }
    let reply = [];
    function onData(d) {
      buf += d.toString('utf8');
      let i;
      while ((i = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, i).replace(/\r$/, ''); buf = buf.slice(i + 1);
        reply.push(line);
        if (/^\d{3}(?: |$)/.test(line)) { // last line of a reply
          const r = { code: +line.slice(0, 3), text: reply.join('\n') }; reply = [];
          if (waiter) { const w = waiter; waiter = null; w(r); }
        }
      }
    }
    function attach(s) { s.on('data', onData); s.on('error', fail); s.on('close', () => { if (!done) fail(new Error('SMTP connection closed')); }); }
    attach(sock);
    const read = () => new Promise(res => { waiter = res; });
    async function cmd(line, ok) {
      if (line != null) sock.write(line + '\r\n');
      const r = await read();
      if (!ok.includes(r.code)) throw new Error('SMTP ' + r.code + ': ' + r.text.split('\n').pop().slice(4));
      return r;
    }
    (async () => {
      await cmd(null, [220]);
      const host = os.hostname().replace(/[^a-zA-Z0-9.-]/g, '') || 'localhost';
      let ehlo = await cmd('EHLO ' + host, [250]);
      if (secure === 'starttls') {
        await cmd('STARTTLS', [220]);
        sock.removeAllListeners('data'); sock.removeAllListeners('close'); sock.removeAllListeners('error');
        sock = tls.connect({ socket: sock, ...tlsOpts }); attach(sock);
        await new Promise((res, rej) => { sock.once('secureConnect', res); sock.once('error', rej); });
        ehlo = await cmd('EHLO ' + host, [250]);
      }
      if (cfg.user) {
        if (/AUTH[^\n]*PLAIN/i.test(ehlo.text)) await cmd('AUTH PLAIN ' + Buffer.from('\0' + cfg.user + '\0' + (cfg.pass || '')).toString('base64'), [235]);
        else { await cmd('AUTH LOGIN', [334]); await cmd(b64(cfg.user), [334]); await cmd(b64(cfg.pass || ''), [235]); }
      }
      await cmd(`MAIL FROM:<${addrOnly(cfg.from || cfg.user || 'pos@localhost')}>`, [250]);
      for (const r of rcpts) await cmd(`RCPT TO:<${r}>`, [250, 251]);
      await cmd('DATA', [354]);
      const body = buildMessage(cfg, msg).replace(/\r?\n/g, '\r\n').replace(/^\./gm, '..');
      await cmd(body + '\r\n.', [250]);
      try { sock.write('QUIT\r\n'); } catch (e) { /* ignore */ }
      done = true; clearTimeout(timer); sock.end(); resolve(true);
    })().catch(fail);
  });
}

module.exports = { sendMail, buildMessage };
