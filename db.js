// Storage for accounts, sessions, favorites, history, rooms and friends.
//
// Two interchangeable backends, same SQL:
//   - DATABASE_URL set  -> PostgreSQL (permanent; e.g. a free Neon database)
//   - otherwise         -> SQLite file built into Node (DATA_DIR/huddle.db)
//
// Queries are written with `?` placeholders; they are rewritten to $1, $2…
// for Postgres. Times are stored as epoch milliseconds.

'use strict';
const path = require('path');
const fs = require('fs');

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  username TEXT NOT NULL UNIQUE,
  email TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  color TEXT NOT NULL,
  pass_hash TEXT NOT NULL,
  created_at BIGINT NOT NULL,
  banned INTEGER NOT NULL DEFAULT 0,
  avatar TEXT NOT NULL DEFAULT ''
);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  expires_at BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_user ON sessions (user_id);
CREATE TABLE IF NOT EXISTS favorites (
  user_id TEXT NOT NULL,
  feed TEXT NOT NULL,
  title TEXT NOT NULL,
  author TEXT NOT NULL,
  art TEXT NOT NULL,
  created_at BIGINT NOT NULL,
  PRIMARY KEY (user_id, feed)
);
CREATE TABLE IF NOT EXISTS history (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  media TEXT NOT NULL,
  room TEXT NOT NULL,
  played_at BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS history_user ON history (user_id, played_at);
CREATE TABLE IF NOT EXISTS user_rooms (
  user_id TEXT NOT NULL,
  code TEXT NOT NULL,
  last_at BIGINT NOT NULL,
  PRIMARY KEY (user_id, code)
);
CREATE TABLE IF NOT EXISTS reports (
  id TEXT PRIMARY KEY,
  reporter_id TEXT,
  reporter_name TEXT NOT NULL,
  reported_id TEXT,
  reported_name TEXT NOT NULL,
  room TEXT NOT NULL,
  reason TEXT NOT NULL,
  created_at BIGINT NOT NULL,
  resolved INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS friends (
  user_id TEXT NOT NULL,
  friend_id TEXT NOT NULL,
  created_at BIGINT NOT NULL,
  PRIMARY KEY (user_id, friend_id)
);
CREATE TABLE IF NOT EXISTS hidden_movies (
  id TEXT PRIMARY KEY,
  created_at BIGINT NOT NULL
);
CREATE TABLE IF NOT EXISTS api_cache (
  key TEXT PRIMARY KEY,
  data TEXT NOT NULL,
  t BIGINT NOT NULL
);
CREATE TABLE IF NOT EXISTS password_resets (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  expires_at BIGINT NOT NULL,
  created_at BIGINT NOT NULL
);
CREATE TABLE IF NOT EXISTS app_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS push_subs (
  endpoint TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  created_at BIGINT NOT NULL
);
CREATE TABLE IF NOT EXISTS feedback (
  id TEXT PRIMARY KEY,
  user_id TEXT,
  name TEXT NOT NULL,
  text TEXT NOT NULL,
  created_at BIGINT NOT NULL,
  resolved INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS invites (
  token TEXT PRIMARY KEY,
  room TEXT NOT NULL,
  inviter TEXT NOT NULL,
  title TEXT NOT NULL,
  art TEXT NOT NULL,
  created_at BIGINT NOT NULL
);
CREATE TABLE IF NOT EXISTS blocks (
  user_id TEXT NOT NULL,
  blocked_id TEXT NOT NULL,
  created_at BIGINT NOT NULL,
  PRIMARY KEY (user_id, blocked_id)
);
`;

async function open() {
  if (process.env.DATABASE_URL) return openPostgres(process.env.DATABASE_URL);
  return openSqlite(process.env.DATA_DIR || path.join(__dirname, 'data'));
}

function openSqlite(dir) {
  const { DatabaseSync } = require('node:sqlite');
  fs.mkdirSync(dir, { recursive: true });
  const db = new DatabaseSync(path.join(dir, 'huddle.db'));
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  db.exec(SCHEMA);
  // upgrade databases created before the `banned` column existed
  for (const col of ['banned INTEGER NOT NULL DEFAULT 0', "avatar TEXT NOT NULL DEFAULT ''", "google_sub TEXT NOT NULL DEFAULT ''"]) {
    try { db.exec('ALTER TABLE users ADD COLUMN ' + col); } catch (_) { /* already there */ }
  }
  db.exec(GOOGLE_INDEX);
  return {
    kind: 'sqlite',
    async all(sql, params = []) { return db.prepare(sql).all(...params); },
    async get(sql, params = []) { return db.prepare(sql).get(...params) || null; },
    async run(sql, params = []) { const r = db.prepare(sql).run(...params); return { changes: Number(r.changes) }; },
  };
}

// One Huddle account per Google account (accounts without Google keep google_sub = '').
const GOOGLE_INDEX = "CREATE UNIQUE INDEX IF NOT EXISTS users_google_sub ON users (google_sub) WHERE google_sub <> ''";

async function openPostgres(url) {
  let pg;
  try { pg = require('pg'); } catch (_) {
    throw new Error('DATABASE_URL is set but the "pg" package is missing. Run `npm install` first.');
  }
  // Accept the URL exactly as Neon shows it: drop surrounding quotes, a leading
  // `DATABASE_URL=`, and the channel_binding option the driver doesn't need.
  url = String(url).trim().replace(/^DATABASE_URL=/, '').replace(/^["']|["']$/g, '')
    .replace(/([?&])channel_binding=[^&]*&?/, '$1').replace(/[?&]$/, '');
  const pool = new pg.Pool({
    connectionString: url,
    ssl: /sslmode=disable/.test(url) ? false : { rejectUnauthorized: false },
    max: 5,
  });
  for (const stmt of SCHEMA.split(';').map((s) => s.trim()).filter(Boolean)) await pool.query(stmt);
  await pool.query('ALTER TABLE users ADD COLUMN IF NOT EXISTS banned INTEGER NOT NULL DEFAULT 0');
  await pool.query("ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar TEXT NOT NULL DEFAULT ''");
  await pool.query("ALTER TABLE users ADD COLUMN IF NOT EXISTS google_sub TEXT NOT NULL DEFAULT ''");
  await pool.query(GOOGLE_INDEX);
  const toPg = (sql) => { let i = 0; return sql.replace(/\?/g, () => '$' + (++i)); };
  return {
    kind: 'postgres',
    async all(sql, params = []) { return (await pool.query(toPg(sql), params)).rows; },
    async get(sql, params = []) { return (await pool.query(toPg(sql), params)).rows[0] || null; },
    async run(sql, params = []) { return { changes: (await pool.query(toPg(sql), params)).rowCount }; },
  };
}

module.exports = { open };
