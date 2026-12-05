// Accounts, sessions and the per-user data behind the "You" tab.

'use strict';
const crypto = require('crypto');
const mailer = require('./mailer');

const SESSION_DAYS = 60;
const COOKIE = 'lr_session';
// Keys of the characters in public/characters.js
const CHARACTERS = ['huddy', 'bubs', 'pip', 'mo', 'zee', 'kiki', 'sprout', 'dot'];
const validAvatar = (a) => (CHARACTERS.includes(a) ? a : '');
const COLORS = ['#ff5e3a', '#ffc46b', '#8ab4ff', '#ff8fb1', '#3ddc97', '#c9a7ff'];

class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

// ---------- passwords ----------
function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(password, salt, 64);
  return 'scrypt$' + salt.toString('hex') + '$' + hash.toString('hex');
}

// Accounts made with "Continue with Google" have no password until they set one by email.
const NO_PASSWORD = '!';

function checkPassword(password, stored) {
  if (stored === NO_PASSWORD) return false;
  const [scheme, saltHex, hashHex] = String(stored).split('$');
  if (scheme !== 'scrypt' || !saltHex || !hashHex) return false;
  const expected = Buffer.from(hashHex, 'hex');
  const actual = crypto.scryptSync(password, Buffer.from(saltHex, 'hex'), expected.length);
  return crypto.timingSafeEqual(actual, expected);
}

// ---------- validation ----------
const clean = (s, max) => String(s == null ? '' : s).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, max);

function validUsername(u) {
  u = clean(u, 40).toLowerCase().replace(/^@/, '');
  if (!/^[a-z0-9_]{3,20}$/.test(u)) throw new HttpError(400, 'Usernames are 3–20 letters, numbers or underscores.');
  return u;
}
function validEmail(e) {
  e = clean(e, 200).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) throw new HttpError(400, 'That email doesn’t look right.');
  return e;
}
function validPassword(p) {
  p = String(p == null ? '' : p);
  if (p.length < 8) throw new HttpError(400, 'Passwords need at least 8 characters.');
  if (p.length > 200) throw new HttpError(400, 'That password is too long.');
  return p;
}
function validName(n) {
  n = clean(n, 24);
  if (!n) throw new HttpError(400, 'Please add a display name.');
  return n;
}

// ---------- brute-force protection (per IP, in memory) ----------
const attempts = new Map(); // ip -> { count, until }
function checkRate(ip) {
  const a = attempts.get(ip);
  if (a && a.until > Date.now() && a.count >= 8) throw new HttpError(429, 'Too many tries. Wait a few minutes and try again.');
}
function noteFailure(ip) {
  const a = attempts.get(ip);
  if (!a || a.until < Date.now()) attempts.set(ip, { count: 1, until: Date.now() + 10 * 60 * 1000 });
  else a.count++;
}

// Owners are the accounts whose email is listed in ADMIN_EMAILS (comma separated).
function isAdmin(u) {
  if (!u) return false;
  const list = String(process.env.ADMIN_EMAILS || '').toLowerCase().split(',').map((s) => s.trim()).filter(Boolean);
  return list.includes(String(u.email).toLowerCase());
}

function publicUser(u) {
  return u && { id: u.id, username: u.username, name: u.name, color: u.color, avatar: u.avatar || '', email: u.email, admin: isAdmin(u),
    google: !!u.google_sub, hasPassword: u.pass_hash !== NO_PASSWORD };
}

function parseCookies(req) {
  const out = {};
  for (const part of String(req.headers.cookie || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0) { try { out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim()); } catch (_) { /* ignore a broken cookie */ } }
  }
  return out;
}

const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');

function createAccounts(db) {
  async function startSession(res, req, userId) {
    const token = crypto.randomBytes(32).toString('hex');
    const maxAge = SESSION_DAYS * 24 * 3600;
    await db.run('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)', [sha256(token), userId, Date.now() + maxAge * 1000]);
    const secure = req.headers['x-forwarded-proto'] === 'https' || req.socket.encrypted ? '; Secure' : '';
    res.setHeader('Set-Cookie', COOKIE + '=' + token + '; HttpOnly; Path=/; SameSite=Lax; Max-Age=' + maxAge + secure);
  }

  async function userFromRequest(req) {
    const token = parseCookies(req)[COOKIE];
    if (!token || !/^[a-f0-9]{64}$/.test(token)) return null;
    const row = await db.get(
      'SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires_at > ? AND u.banned = 0',
      [sha256(token), Date.now()]);
    return row || null;
  }

  async function requireUser(req) {
    const u = await userFromRequest(req);
    if (!u) throw new HttpError(401, 'Please log in first.');
    return u;
  }

  async function requireAdmin(req) {
    const u = await requireUser(req);
    if (!isAdmin(u)) throw new HttpError(403, 'Owners only.');
    return u;
  }

  return {
    HttpError,
    userFromRequest,
    publicUser,
    requireAdmin,

    async signup(req, res, body, ip) {
      checkRate(ip);
      const username = validUsername(body.username);
      const email = validEmail(body.email);
      const password = validPassword(body.password);
      const name = validName(body.name || body.username);
      if (await db.get('SELECT id FROM users WHERE username = ?', [username])) throw new HttpError(409, 'That username is taken.');
      if (await db.get('SELECT id FROM users WHERE email = ?', [email])) throw new HttpError(409, 'There’s already an account with that email. Try logging in.');
      const user = {
        id: crypto.randomUUID(), username, email, name,
        color: COLORS[crypto.randomInt(COLORS.length)],
        pass_hash: hashPassword(password), created_at: Date.now(),
        avatar: validAvatar(body.avatar) || CHARACTERS[crypto.randomInt(CHARACTERS.length)],
      };
      await db.run('INSERT INTO users (id, username, email, name, color, pass_hash, created_at, avatar) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        [user.id, user.username, user.email, user.name, user.color, user.pass_hash, user.created_at, user.avatar]);
      await startSession(res, req, user.id);
      return publicUser(user);
    },

    async login(req, res, body, ip) {
      checkRate(ip);
      const login = clean(body.login, 200).toLowerCase().replace(/^@/, '');
      const user = await db.get('SELECT * FROM users WHERE email = ? OR username = ?', [login, login]);
      if (!user || !checkPassword(String(body.password || ''), user.pass_hash)) {
        noteFailure(ip);
        throw new HttpError(401, 'Wrong username/email or password.');
      }
      if (user.banned) throw new HttpError(403, 'This account has been suspended.');
      await startSession(res, req, user.id);
      return publicUser(user);
    },

    // "Continue with Google". `g` is the verified token from google.js: { sub, email, name }.
    // Finds the account by Google ID, else by the same (Google-verified) email, else makes a new one.
    async googleSignIn(req, res, g, avatarPick) {
      let user = await db.get('SELECT * FROM users WHERE google_sub = ?', [g.sub]);
      if (!user) {
        user = await db.get('SELECT * FROM users WHERE email = ?', [g.email]);
        if (user) {
          if (user.google_sub) throw new HttpError(409, 'That email is linked to a different Google account.');
          if (user.banned) throw new HttpError(403, 'This account has been suspended.');
          // Google just proved who owns this email. Anything set up before that proof (a password,
          // a reset link, a signed-in session) may belong to someone else, so throw it all away.
          // The owner can add a new password with "Forgot password?".
          await db.run('UPDATE users SET google_sub = ?, pass_hash = ? WHERE id = ?', [g.sub, NO_PASSWORD, user.id]);
          await db.run('DELETE FROM password_resets WHERE user_id = ?', [user.id]);
          await db.run('DELETE FROM sessions WHERE user_id = ?', [user.id]);
          user.google_sub = g.sub; user.pass_hash = NO_PASSWORD;
        }
      }
      if (!user) {
        const base = (g.email.split('@')[0] || 'friend').toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 14) || 'friend';
        let username = base.length >= 3 ? base : (base + '___').slice(0, 3);
        for (let i = 0; await db.get('SELECT id FROM users WHERE username = ?', [username]); i++) {
          if (i > 20) throw new HttpError(500, 'Couldn’t pick a username. Please try again.');
          username = base.slice(0, 14) + '_' + crypto.randomInt(100000);
        }
        user = {
          id: crypto.randomUUID(), username, email: g.email,
          name: clean(g.name, 24) || username,
          color: COLORS[crypto.randomInt(COLORS.length)],
          pass_hash: NO_PASSWORD, created_at: Date.now(),
          avatar: validAvatar(avatarPick) || CHARACTERS[crypto.randomInt(CHARACTERS.length)],
          google_sub: g.sub,
        };
        await db.run('INSERT INTO users (id, username, email, name, color, pass_hash, created_at, avatar, google_sub) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
          [user.id, user.username, user.email, user.name, user.color, user.pass_hash, user.created_at, user.avatar, user.google_sub]);
      }
      if (user.banned) throw new HttpError(403, 'This account has been suspended.');
      await startSession(res, req, user.id);
      return publicUser(user);
    },

    async logout(req, res) {
      const token = parseCookies(req)[COOKIE];
      if (token) await db.run('DELETE FROM sessions WHERE token_hash = ?', [sha256(token)]);
      res.setHeader('Set-Cookie', COOKIE + '=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0');
    },

    async updateProfile(req, body) {
      const u = await requireUser(req);
      const name = body.name != null ? validName(body.name) : u.name;
      const color = COLORS.includes(body.color) ? body.color : u.color;
      const avatar = body.avatar != null ? (validAvatar(body.avatar) || u.avatar) : u.avatar;
      await db.run('UPDATE users SET name = ?, color = ?, avatar = ? WHERE id = ?', [name, color, avatar, u.id]);
      return publicUser(Object.assign(u, { name, color, avatar }));
    },

    // ---- favorites ----
    async favorites(req) {
      const u = await requireUser(req);
      return db.all('SELECT feed, title, author, art FROM favorites WHERE user_id = ? ORDER BY created_at DESC', [u.id]);
    },
    async addFavorite(req, body) {
      const u = await requireUser(req);
      const feed = clean(body.feed, 2000);
      if (!/^https?:\/\//i.test(feed)) throw new HttpError(400, 'Bad show');
      const art = clean(body.art, 1000);
      await db.run('INSERT INTO favorites (user_id, feed, title, author, art, created_at) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT (user_id, feed) DO NOTHING',
        [u.id, feed, clean(body.title, 200) || 'Podcast', clean(body.author, 200), /^https:\/\//i.test(art) ? art : '', Date.now()]);
    },
    async removeFavorite(req, feed) {
      const u = await requireUser(req);
      await db.run('DELETE FROM favorites WHERE user_id = ? AND feed = ?', [u.id, String(feed || '')]);
    },

    // ---- history & rooms (written by the room server) ----
    async recordPlay(userId, media, room) {
      await db.run('INSERT INTO history (id, user_id, media, room, played_at) VALUES (?, ?, ?, ?, ?)',
        [crypto.randomUUID(), userId, JSON.stringify(media), room, Date.now()]);
      // Keep 30 days of history (YouTube's rules limit how long its data is kept).
      await db.run('DELETE FROM history WHERE user_id = ? AND played_at < ?', [userId, Date.now() - 30 * 864e5]);
    },
    async recordRoom(userId, code) {
      await db.run('INSERT INTO user_rooms (user_id, code, last_at) VALUES (?, ?, ?) ON CONFLICT (user_id, code) DO UPDATE SET last_at = excluded.last_at',
        [userId, code, Date.now()]);
    },
    async history(req) {
      const u = await requireUser(req);
      const rows = await db.all('SELECT media, room, played_at FROM history WHERE user_id = ? AND played_at > ? ORDER BY played_at DESC LIMIT 30', [u.id, Date.now() - 30 * 864e5]);
      return rows.map((r) => ({ media: JSON.parse(r.media), room: r.room, at: Number(r.played_at) }));
    },
    async rooms(req) {
      const u = await requireUser(req);
      const rows = await db.all('SELECT code, last_at FROM user_rooms WHERE user_id = ? ORDER BY last_at DESC LIMIT 10', [u.id]);
      return rows.map((r) => ({ code: r.code, at: Number(r.last_at) }));
    },

    // ---- friends ----
    // Friend lists are one-way, but whether someone is online (and which room they're in)
    // is only shared when both people have added each other.
    async friends(req, roomOf) {
      const u = await requireUser(req);
      const rows = await db.all(
        'SELECT u.id, u.username, u.name, u.color, u.avatar, b.user_id AS back FROM friends f ' +
        'JOIN users u ON u.id = f.friend_id ' +
        'LEFT JOIN friends b ON b.user_id = f.friend_id AND b.friend_id = f.user_id ' +
        'WHERE f.user_id = ? ORDER BY u.name',
        [u.id]);
      return rows.map(({ back, ...f }) => {
        const mutual = !!back;
        const room = mutual ? roomOf(f.id) || null : null;
        return Object.assign(f, { mutual, online: !!room, room });
      });
    },
    async addFriend(req, body) {
      const u = await requireUser(req);
      const username = validUsername(body.username);
      const f = await db.get('SELECT id, username, name, color, avatar FROM users WHERE username = ?', [username]);
      if (!f || await this.blockedEither(u.id, f.id)) throw new HttpError(404, 'No one with that username.');
      if (f.id === u.id) throw new HttpError(400, 'That’s you!');
      await db.run('INSERT INTO friends (user_id, friend_id, created_at) VALUES (?, ?, ?) ON CONFLICT (user_id, friend_id) DO NOTHING', [u.id, f.id, Date.now()]);
      return f;
    },
    async removeFriend(req, id) {
      const u = await requireUser(req);
      await db.run('DELETE FROM friends WHERE user_id = ? AND friend_id = ?', [u.id, String(id || '')]);
    },

    // ---- blocking ----
    // A block ends the friendship both ways, hides each from the other, and keeps them out of the same room.
    async block(userId, blockedId) {
      if (!userId || !blockedId || userId === blockedId) throw new HttpError(400, 'Nobody to block.');
      await db.run('INSERT INTO blocks (user_id, blocked_id, created_at) VALUES (?, ?, ?) ON CONFLICT (user_id, blocked_id) DO NOTHING', [userId, blockedId, Date.now()]);
      await db.run('DELETE FROM friends WHERE (user_id = ? AND friend_id = ?) OR (user_id = ? AND friend_id = ?)', [userId, blockedId, blockedId, userId]);
    },
    async blockById(req, id) {
      const u = await requireUser(req);
      const t = await db.get('SELECT id FROM users WHERE id = ?', [String(id || '')]);
      if (!t) throw new HttpError(404, 'No one to block.');
      await this.block(u.id, t.id);
    },
    async unblock(req, id) {
      const u = await requireUser(req);
      await db.run('DELETE FROM blocks WHERE user_id = ? AND blocked_id = ?', [u.id, String(id || '')]);
    },
    async blocks(req) {
      const u = await requireUser(req);
      return db.all('SELECT u.id, u.username, u.name, u.color, u.avatar FROM blocks b JOIN users u ON u.id = b.blocked_id WHERE b.user_id = ? ORDER BY u.name', [u.id]);
    },
    async blockedEither(a, b) {
      return !!await db.get('SELECT 1 AS x FROM blocks WHERE (user_id = ? AND blocked_id = ?) OR (user_id = ? AND blocked_id = ?)', [a, b, b, a]);
    },
    // True when the user and anyone in the list have blocked each other (either way).
    async blockedWithAny(userId, others) {
      for (const o of others) if (o && o !== userId && await this.blockedEither(userId, o)) return true;
      return false;
    },

    // ---- account settings ----
    async changePassword(req, body, ip) {
      const u = await requireUser(req);
      checkRate(ip);
      if (u.pass_hash === NO_PASSWORD) throw new HttpError(400, 'You sign in with Google, so there’s no password yet. Use “Forgot password?” on the log-in screen to add one.');
      if (!checkPassword(String(body.current || ''), u.pass_hash)) { noteFailure(ip); throw new HttpError(401, 'Your current password is wrong.'); }
      const next = validPassword(body.next);
      await db.run('UPDATE users SET pass_hash = ? WHERE id = ?', [hashPassword(next), u.id]);
      // Sign out every other device, keep this one.
      const mine = parseCookies(req)[COOKIE];
      await db.run('DELETE FROM sessions WHERE user_id = ? AND token_hash <> ?', [u.id, mine ? sha256(mine) : '']);
    },

    // ---- forgot password ----
    // Always answers the same way, so nobody can use it to find out which emails have accounts.
    async requestReset(body, ip, baseUrl) {
      checkRate(ip);
      noteFailure(ip); // counts toward the per-IP limit, so this can't be used to spam inboxes
      if (!mailer.enabled() || !baseUrl) throw new HttpError(503, 'Password reset by email isn’t set up yet. Ask the owner of Huddle for help.');
      const email = String(body.email || '').trim().toLowerCase();
      if (!email) throw new HttpError(400, 'Type the email you signed up with.');
      const u = await db.get('SELECT id, email, name FROM users WHERE lower(email) = ? AND banned = 0', [email]);
      if (!u) return;
      const recent = await db.get('SELECT 1 AS x FROM password_resets WHERE user_id = ? AND created_at > ?', [u.id, Date.now() - 2 * 60 * 1000]);
      if (recent) return; // one email every 2 minutes per account
      const token = crypto.randomBytes(32).toString('hex');
      await db.run('DELETE FROM password_resets WHERE user_id = ? OR expires_at < ?', [u.id, Date.now()]);
      await db.run('INSERT INTO password_resets (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)',
        [sha256(token), u.id, Date.now() + 30 * 60 * 1000, Date.now()]);
      const link = baseUrl.replace(/\/+$/, '') + '/?reset=' + token;
      mailer.send({
        to: u.email,
        subject: 'Reset your Huddle password',
        text: 'Hi ' + u.name + ',\n\nSomeone (hopefully you) asked to reset your Huddle password. ' +
          'Open this link within 30 minutes to choose a new one:\n\n' + link +
          '\n\nIf you didn’t ask for this, you can ignore this email. Your password stays the same.\n\nHuddle',
      }).catch((e) => console.error('reset email:', e.message));
    },
    async resetPassword(body, ip) {
      checkRate(ip);
      const token = String(body.token || '');
      const row = /^[0-9a-f]{64}$/.test(token) &&
        await db.get('SELECT user_id FROM password_resets WHERE token_hash = ? AND expires_at > ?', [sha256(token), Date.now()]);
      if (!row) { noteFailure(ip); throw new HttpError(400, 'This reset link has expired or was already used. Ask for a new one.'); }
      const next = validPassword(body.password);
      await db.run('UPDATE users SET pass_hash = ? WHERE id = ?', [hashPassword(next), row.user_id]);
      await db.run('DELETE FROM password_resets WHERE user_id = ?', [row.user_id]);
      await db.run('DELETE FROM sessions WHERE user_id = ?', [row.user_id]); // sign out everywhere
    },
    async deleteAccount(req, res, body, ip) {
      const u = await requireUser(req);
      checkRate(ip);
      if (u.pass_hash === NO_PASSWORD) {
        // Google-only accounts have no password to type, so they confirm by typing DELETE.
        if (String(body.confirm || '') !== 'DELETE') throw new HttpError(400, 'Type DELETE to confirm.');
      } else if (!checkPassword(String(body.password || ''), u.pass_hash)) { noteFailure(ip); throw new HttpError(401, 'Wrong password.'); }
      for (const [sql, args] of [
        ['DELETE FROM sessions WHERE user_id = ?', [u.id]],
        ['DELETE FROM favorites WHERE user_id = ?', [u.id]],
        ['DELETE FROM history WHERE user_id = ?', [u.id]],
        ['DELETE FROM user_rooms WHERE user_id = ?', [u.id]],
        ['DELETE FROM friends WHERE user_id = ? OR friend_id = ?', [u.id, u.id]],
        ['DELETE FROM blocks WHERE user_id = ? OR blocked_id = ?', [u.id, u.id]],
        ['DELETE FROM push_subs WHERE user_id = ?', [u.id]],
        ['DELETE FROM password_resets WHERE user_id = ?', [u.id]],
        ['DELETE FROM users WHERE id = ?', [u.id]],
      ]) await db.run(sql, args);
      res.setHeader('Set-Cookie', COOKIE + '=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0');
    },

    // ---- reports (sent from inside a room) ----
    async addReport(r) {
      await db.run('INSERT INTO reports (id, reporter_id, reporter_name, reported_id, reported_name, room, reason, created_at, resolved) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0)',
        [crypto.randomUUID(), r.reporterId, clean(r.reporterName, 40), r.reportedId, clean(r.reportedName, 40), r.room, clean(r.reason, 300) || 'No reason given', Date.now()]);
    },

    // ---- phone notifications (Web Push) ----
    async savePushSub(req, sub) {
      const u = await requireUser(req);
      const n = Number((await db.get('SELECT COUNT(*) AS n FROM push_subs WHERE user_id = ?', [u.id])).n);
      if (n >= 10) await db.run('DELETE FROM push_subs WHERE endpoint IN (SELECT endpoint FROM push_subs WHERE user_id = ? ORDER BY created_at LIMIT 1)', [u.id]);
      await db.run('INSERT INTO push_subs (endpoint, user_id, p256dh, auth, created_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT (endpoint) DO UPDATE SET user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth, created_at = excluded.created_at',
        [sub.endpoint, u.id, sub.p256dh, sub.auth, Date.now()]);
    },
    async removePushSub(req, endpoint) {
      const u = await requireUser(req);
      await db.run('DELETE FROM push_subs WHERE endpoint = ? AND user_id = ?', [String(endpoint || ''), u.id]);
    },
    async forgetPushSub(endpoint) { await db.run('DELETE FROM push_subs WHERE endpoint = ?', [endpoint]); },
    // Phones to tell when this user comes online: friends who added them back (both ways), not blocked.
    async pushTargetsFor(userId) {
      return db.all('SELECT s.endpoint, s.p256dh, s.auth, s.user_id FROM friends a ' +
        'JOIN friends b ON b.user_id = a.friend_id AND b.friend_id = a.user_id ' +
        'JOIN push_subs s ON s.user_id = a.friend_id ' +
        'JOIN users u ON u.id = a.friend_id AND u.banned = 0 ' +
        'WHERE a.user_id = ?', [userId]);
    },

    // ---- feedback and questions (from the You screen) ----
    async addFeedback(req, body, ip) {
      checkRate(ip);
      noteFailure(ip); // counts toward the per-IP limit, so it can't be used to flood the owner
      const text = String(body.text || '').replace(/[\u0000-\u0008\u000b-\u001f]/g, ' ').trim().slice(0, 1000);
      if (text.length < 3) throw new HttpError(400, 'Please write a little more.');
      const u = await userFromRequest(req);
      const name = u ? '@' + u.username : (clean(body.name, 24) || 'Guest');
      await db.run('INSERT INTO feedback (id, user_id, name, text, created_at, resolved) VALUES (?, ?, ?, ?, ?, 0)',
        [crypto.randomUUID(), u ? u.id : null, name, text, Date.now()]);
    },

    // ---- owner dashboard ----
    admin: {
      async stats() {
        const week = Date.now() - 7 * 24 * 3600 * 1000;
        const n = async (sql, args) => Number((await db.get(sql, args || [])).n);
        return {
          users: await n('SELECT COUNT(*) AS n FROM users'),
          newUsers7d: await n('SELECT COUNT(*) AS n FROM users WHERE created_at > ?', [week]),
          plays7d: await n('SELECT COUNT(*) AS n FROM history WHERE played_at > ?', [week]),
          openReports: await n('SELECT COUNT(*) AS n FROM reports WHERE resolved = 0'),
          openFeedback: await n('SELECT COUNT(*) AS n FROM feedback WHERE resolved = 0'),
          banned: await n('SELECT COUNT(*) AS n FROM users WHERE banned = 1'),
        };
      },
      async users(q) {
        q = clean(q, 100).toLowerCase();
        const like = '%' + q.replace(/[%_]/g, '') + '%';
        const rows = await db.all(
          'SELECT id, username, name, email, color, avatar, created_at, banned FROM users WHERE LOWER(username) LIKE ? OR LOWER(email) LIKE ? OR LOWER(name) LIKE ? ORDER BY created_at DESC LIMIT 100',
          [like, like, like]);
        return rows.map((r) => Object.assign(r, { created_at: Number(r.created_at), banned: !!Number(r.banned) }));
      },
      async setBanned(id, banned) {
        const r = await db.run('UPDATE users SET banned = ? WHERE id = ?', [banned ? 1 : 0, String(id || '')]);
        if (!r.changes) throw new HttpError(404, 'No such user.');
        if (banned) await db.run('DELETE FROM sessions WHERE user_id = ?', [String(id)]);
      },
      async reports() {
        const rows = await db.all('SELECT * FROM reports WHERE resolved = 0 ORDER BY created_at DESC LIMIT 100');
        return rows.map((r) => Object.assign(r, { created_at: Number(r.created_at) }));
      },
      async feedback() {
        const rows = await db.all('SELECT id, user_id, name, text, created_at FROM feedback WHERE resolved = 0 ORDER BY created_at DESC LIMIT 100');
        return rows.map((r) => Object.assign(r, { created_at: Number(r.created_at) }));
      },
      async resolveFeedback(id) {
        await db.run('UPDATE feedback SET resolved = 1 WHERE id = ?', [String(id || '')]);
      },
      async resolveReport(id) {
        await db.run('UPDATE reports SET resolved = 1 WHERE id = ?', [String(id || '')]);
      },
    },
  };
}

module.exports = { createAccounts, HttpError, CHARACTERS };
