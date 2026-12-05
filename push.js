// Web Push with no libraries: phone notifications that arrive even when Huddle is closed.
//   - VAPID (RFC 8292): the server signs each push with its own key pair, made once and kept in the database
//     (or set VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY yourself).
//   - Encryption (RFC 8291, aes128gcm): only the phone that subscribed can read the message.
// Pushes go only to the browser makers' own push services (Google, Apple, Mozilla, Microsoft).

'use strict';
const crypto = require('crypto');

const b64u = (buf) => Buffer.from(buf).toString('base64url');
const PUSH_HOSTS = /^(fcm\.googleapis\.com|android\.googleapis\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com|[a-z0-9-]+\.notify\.windows\.com)$/;

let vapid = null; // { publicKey (base64url, raw 65 bytes), privateKey (KeyObject) }

async function init(db) {
  let pub = process.env.VAPID_PUBLIC_KEY || '', jwk = null;
  if (pub && process.env.VAPID_PRIVATE_KEY) {
    const raw = Buffer.from(pub, 'base64url');
    jwk = { kty: 'EC', crv: 'P-256', x: b64u(raw.subarray(1, 33)), y: b64u(raw.subarray(33, 65)), d: process.env.VAPID_PRIVATE_KEY };
  } else {
    const row = await db.get('SELECT value FROM app_settings WHERE key = ?', ['vapid']);
    if (row) jwk = JSON.parse(row.value);
    else {
      const { privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
      jwk = privateKey.export({ format: 'jwk' });
      await db.run('INSERT INTO app_settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO NOTHING', ['vapid', JSON.stringify(jwk)]);
      const again = await db.get('SELECT value FROM app_settings WHERE key = ?', ['vapid']); // another instance may have won
      jwk = JSON.parse(again.value);
    }
  }
  const privateKey = crypto.createPrivateKey({ key: jwk, format: 'jwk' });
  const publicRaw = Buffer.concat([Buffer.from([4]), Buffer.from(jwk.x, 'base64url'), Buffer.from(jwk.y, 'base64url')]);
  vapid = { publicKey: b64u(publicRaw), privateKey };
}

const publicKey = () => (vapid ? vapid.publicKey : '');

// A subscription from the browser, checked before it's stored.
function cleanSubscription(s) {
  if (!s || typeof s !== 'object' || !s.keys) return null;
  let u;
  try { u = new URL(String(s.endpoint || '')); } catch (_) { return null; }
  if (u.protocol !== 'https:' || u.port || !PUSH_HOSTS.test(u.hostname) || u.href.length > 1000) return null;
  const p256dh = String(s.keys.p256dh || ''), auth = String(s.keys.auth || '');
  if (!/^[A-Za-z0-9_-]{80,100}$/.test(p256dh) || Buffer.from(p256dh, 'base64url').length !== 65) return null;
  if (!/^[A-Za-z0-9_-]{16,32}$/.test(auth) || Buffer.from(auth, 'base64url').length !== 16) return null;
  return { endpoint: u.href, p256dh, auth };
}

// RFC 8291: encrypt one message for one subscription.
function encrypt(sub, payload) {
  const uaPublic = Buffer.from(sub.p256dh, 'base64url');
  const authSecret = Buffer.from(sub.auth, 'base64url');
  const ecdh = crypto.createECDH('prime256v1');
  const asPublic = ecdh.generateKeys();
  const shared = ecdh.computeSecret(uaPublic);
  const ikm = Buffer.from(crypto.hkdfSync('sha256', shared, authSecret, Buffer.concat([Buffer.from('WebPush: info\0'), uaPublic, asPublic]), 32));
  const salt = crypto.randomBytes(16);
  const cek = Buffer.from(crypto.hkdfSync('sha256', ikm, salt, Buffer.from('Content-Encoding: aes128gcm\0'), 16));
  const nonce = Buffer.from(crypto.hkdfSync('sha256', ikm, salt, Buffer.from('Content-Encoding: nonce\0'), 12));
  const cipher = crypto.createCipheriv('aes-128-gcm', cek, nonce);
  const body = Buffer.concat([cipher.update(Buffer.concat([Buffer.from(payload), Buffer.from([2])])), cipher.final(), cipher.getAuthTag()]);
  const rs = Buffer.alloc(4); rs.writeUInt32BE(4096);
  return Buffer.concat([salt, rs, Buffer.from([asPublic.length]), asPublic, body]);
}

function vapidHeader(endpoint) {
  const aud = new URL(endpoint).origin;
  const sub = 'mailto:' + (process.env.VAPID_EMAIL || 'noreply@huddle.app');
  const head = b64u(JSON.stringify({ typ: 'JWT', alg: 'ES256' }));
  const body = b64u(JSON.stringify({ aud, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub }));
  const sig = crypto.sign('sha256', Buffer.from(head + '.' + body), { key: vapid.privateKey, dsaEncoding: 'ieee-p1363' });
  return 'vapid t=' + head + '.' + body + '.' + b64u(sig) + ', k=' + vapid.publicKey;
}

// Sends one notification. Returns 'gone' when the phone has unsubscribed, so the caller can forget it.
async function send(sub, message) {
  if (!vapid) return 'off';
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 10000);
  try {
    const r = await fetch(sub.endpoint, {
      method: 'POST', signal: ctrl.signal, redirect: 'error',
      headers: { Authorization: vapidHeader(sub.endpoint), 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', TTL: '1800', Urgency: 'normal' },
      body: encrypt(sub, JSON.stringify(message)),
    });
    if (r.status === 404 || r.status === 410) return 'gone';
    return r.ok ? 'ok' : 'error';
  } catch (_) { return 'error'; } finally { clearTimeout(timer); }
}

module.exports = { init, publicKey, cleanSubscription, send, encrypt, _vapidHeader: vapidHeader };
