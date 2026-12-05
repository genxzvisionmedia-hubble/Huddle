// "Continue with Google": checks the ID token Google Identity Services gives the browser.
// No libraries: the token is a JWT signed with RS256 by one of Google's published keys.
//   GOOGLE_CLIENT_ID  the OAuth client ID from Google Cloud (Web application). Unset = the button is hidden.

'use strict';
const crypto = require('crypto');

const ISSUERS = ['accounts.google.com', 'https://accounts.google.com'];
const CERTS_URL = 'https://www.googleapis.com/oauth2/v3/certs';

const clientId = () => String(process.env.GOOGLE_CLIENT_ID || '').trim();
const enabled = () => /^[0-9]+-[a-z0-9]+\.apps\.googleusercontent\.com$/.test(clientId());

let keys = { at: 0, ttl: 0, byKid: new Map() };
let lastForced = 0; // an unknown key id can only trigger one refetch a minute
async function googleKeys(force) {
  if (!force && keys.byKid.size && Date.now() - keys.at < keys.ttl) return keys.byKid;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 8000);
  try {
    const r = await fetch(CERTS_URL, { signal: ctrl.signal });
    if (!r.ok) throw new Error('Google keys unavailable');
    const j = await r.json();
    const byKid = new Map();
    for (const k of (j && j.keys) || []) {
      if (k && k.kty === 'RSA' && typeof k.kid === 'string' && (!k.alg || k.alg === 'RS256')) {
        byKid.set(k.kid, crypto.createPublicKey({ key: { kty: 'RSA', n: k.n, e: k.e }, format: 'jwk' }));
      }
    }
    const age = Number((/max-age=(\d+)/.exec(r.headers.get('cache-control') || '') || [])[1]) || 3600;
    keys = { at: Date.now(), ttl: Math.min(Math.max(age, 300), 24 * 3600) * 1000, byKid };
    return byKid;
  } finally { clearTimeout(timer); }
}

const b64json = (part) => JSON.parse(Buffer.from(part, 'base64url').toString('utf8'));

// Returns { sub, email, name } for a valid token meant for this app, or throws.
async function verifyIdToken(token) {
  if (!enabled()) throw Object.assign(new Error('Google sign-in isn’t set up yet.'), { status: 503 });
  const bad = () => Object.assign(new Error('Google sign-in didn’t work. Please try again.'), { status: 401 });
  if (typeof token !== 'string' || token.length > 4096) throw bad();
  const parts = token.split('.');
  if (parts.length !== 3) throw bad();
  let header, claims;
  try { header = b64json(parts[0]); claims = b64json(parts[1]); } catch (_) { throw bad(); }
  if (!header || header.alg !== 'RS256' || typeof header.kid !== 'string') throw bad();
  let key = (await googleKeys(false)).get(header.kid);
  if (!key && Date.now() - lastForced > 60000) { // Google may have rotated its keys
    lastForced = Date.now();
    key = (await googleKeys(true)).get(header.kid);
  }
  if (!key) throw bad();
  const ok = crypto.verify('RSA-SHA256', Buffer.from(parts[0] + '.' + parts[1]), key, Buffer.from(parts[2], 'base64url'));
  if (!ok) throw bad();
  const now = Math.floor(Date.now() / 1000);
  if (!claims || !ISSUERS.includes(claims.iss)) throw bad();
  const aud = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
  if (!aud.includes(clientId())) throw bad();
  if (typeof claims.exp !== 'number' || claims.exp < now - 60) throw bad();
  if (typeof claims.iat === 'number' && claims.iat > now + 300) throw bad();
  if (typeof claims.sub !== 'string' || !/^[0-9]{1,64}$/.test(claims.sub)) throw bad();
  if (claims.email_verified !== true && claims.email_verified !== 'true') {
    throw Object.assign(new Error('Please verify your Google email first.'), { status: 401 });
  }
  if (typeof claims.email !== 'string') throw bad();
  return { sub: claims.sub, email: claims.email.toLowerCase(), name: typeof claims.name === 'string' ? claims.name : '' };
}

module.exports = { enabled, clientId, verifyIdToken };
