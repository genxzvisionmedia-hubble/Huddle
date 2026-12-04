// Sends plain-text email over SMTP with TLS (port 465), with no dependencies.
// Works with Gmail using an app password, or any provider that offers SMTP on port 465.
//   SMTP_USER   the account to send from, e.g. you@gmail.com
//   SMTP_PASS   its app password (Gmail: Google Account → Security → App passwords)
//   SMTP_HOST   defaults to smtp.gmail.com
//   SMTP_PORT   defaults to 465
//   MAIL_FROM   optional "Huddle <you@gmail.com>"; defaults to SMTP_USER

'use strict';

const tls = require('node:tls');

const enabled = () => !!(process.env.SMTP_USER && process.env.SMTP_PASS);
const ADDRESS = /^[^\s@<>"',;:\\]+@[^\s@<>"',;:\\]+\.[^\s@<>"',;:\\]+$/;
const oneLine = (s) => String(s).replace(/[\r\n]+/g, ' ').trim();

function send({ to, subject, text }) {
  if (!enabled()) return Promise.reject(new Error('Email is not set up'));
  const user = String(process.env.SMTP_USER).trim();
  const from = oneLine(process.env.MAIL_FROM || 'Huddle <' + user + '>');
  const fromAddr = (from.match(/<([^>]+)>/) || [null, from])[1];
  if (!ADDRESS.test(to) || !ADDRESS.test(fromAddr)) return Promise.reject(new Error('Bad email address'));

  const body = String(text).replace(/\r?\n/g, '\r\n').replace(/^\./gm, '..'); // dot-stuffing
  const message = [
    'From: ' + from,
    'To: <' + to + '>',
    'Subject: ' + oneLine(subject),
    'Date: ' + new Date().toUTCString(),
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=utf-8',
    'Content-Transfer-Encoding: 8bit',
    '',
    body,
  ].join('\r\n');

  // Each step: [command to send (null = just read the greeting), reply code we expect]
  const steps = [
    [null, 220],
    ['EHLO huddle', 250],
    ['AUTH LOGIN', 334],
    [Buffer.from(user).toString('base64'), 334],
    [Buffer.from(String(process.env.SMTP_PASS).replace(/\s+/g, '')).toString('base64'), 235],
    ['MAIL FROM:<' + fromAddr + '>', 250],
    ['RCPT TO:<' + to + '>', 250],
    ['DATA', 354],
    [message + '\r\n.', 250],
    ['QUIT', 221],
  ];

  return new Promise((resolve, reject) => {
    const socket = tls.connect({
      host: process.env.SMTP_HOST || 'smtp.gmail.com',
      port: Number(process.env.SMTP_PORT) || 465,
      servername: process.env.SMTP_HOST || 'smtp.gmail.com',
    });
    let buf = '', i = 0, done = false;
    const finish = (err) => { if (done) return; done = true; clearTimeout(timer); socket.destroy(); err ? reject(err) : resolve(); };
    const timer = setTimeout(() => finish(new Error('Email server timed out')), 20000);
    const next = () => { const cmd = steps[i] && steps[i][0]; if (cmd != null) socket.write(cmd + '\r\n'); };

    socket.setEncoding('utf8');
    socket.on('error', (e) => finish(new Error('Email server error: ' + e.message)));
    socket.on('close', () => finish(i >= steps.length - 1 ? null : new Error('Email server closed the connection')));
    socket.on('data', (chunk) => {
      buf += chunk;
      // a reply ends with a line like "250 ok" (a dash after the code means more lines follow)
      let m;
      while ((m = buf.match(/^(\d{3})([ -])[^\r\n]*\r?\n/m))) {
        const end = buf.indexOf(m[0]) + m[0].length;
        buf = buf.slice(end);
        if (m[2] === '-') continue;
        const code = Number(m[1]);
        if (code !== steps[i][1]) return finish(new Error('Email server said ' + code + (i === 4 ? ' (check SMTP_USER / SMTP_PASS)' : '')));
        i++;
        if (i >= steps.length) return finish();
        next();
      }
    });
  });
}

module.exports = { enabled, send };
