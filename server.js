// Huddle server.
// Serves the app, runs accounts, keeps each room's playback in sync, relays the
// voice/video call handshake (the media itself goes browser-to-browser), and
// proxies podcast / YouTube lookups.
//
// Run:  npm start             (Node 22.13 or newer)
// Env:  see README.md — PORT, DATABASE_URL, DATA_DIR, DONATE_URL, GOOGLE_CLIENT_ID,
//       YOUTUBE_API_KEY, TURN_URL / TURN_USERNAME / TURN_CREDENTIAL

'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { open } = require('./db');
const catalog = require('./catalog');
const sports = require('./sports');
const google = require('./google');
const push = require('./push');
const { createAccounts, CHARACTERS } = require('./accounts');

let accounts; // set once the database is open (see bottom of file)
let store = null; // the database, also used to keep YouTube results across restarts
const hiddenMovies = new Set(); // films the owner has hidden from Huddle

const PORT = Number(process.env.PORT) || 3000;
const PUBLIC_DIR = path.join(__dirname, 'public');
const MAX_PEERS = 4;
const COLORS = ['#ff5e3a', '#ffc46b', '#8ab4ff', '#ff8fb1'];

const rooms = new Map(); // code -> room

function getRoom(code) {
  let room = rooms.get(code);
  if (!room) {
    room = {
      code,
      peers: new Map(), // id -> peer
      state: { media: null, playing: false, pos: 0, at: Date.now() },
      queue: [],
      log: [],
    };
    rooms.set(code, room);
  }
  return room;
}

function publicPeer(p) {
  return { id: p.id, name: p.name, color: p.color, avatar: p.avatar, muted: p.muted, cam: p.cam, guest: !p.userId };
}

function sse(res, msg) {
  try { res.write('data: ' + JSON.stringify(msg) + '\n\n'); } catch (_) { /* closed */ }
}

function broadcast(room, msg, exceptId) {
  for (const p of room.peers.values()) if (p.id !== exceptId) sse(p.res, msg);
}

function addLog(room, text) {
  const entry = { t: Date.now(), text };
  room.log.push(entry);
  if (room.log.length > 60) room.log.shift();
  broadcast(room, { type: 'log', entry });
}

function currentPos(state) {
  return state.playing ? state.pos + (Date.now() - state.at) / 1000 : state.pos;
}

function clean(str, max) {
  return String(str == null ? '' : str).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, max);
}

function cleanMedia(m) {
  if (!m || typeof m !== 'object') return null;
  const kind = ['youtube', 'video', 'twitch', 'vimeo'].includes(m.kind) ? m.kind : 'audio';
  const src = clean(m.src, 2000);
  if (!src) return null;
  if (kind === 'youtube' && !/^[A-Za-z0-9_-]{6,20}$/.test(src)) return null;
  if (kind === 'twitch' && !/^[A-Za-z0-9_]{2,30}$/.test(src)) return null;
  if (kind === 'vimeo' && !/^[0-9]{3,12}$/.test(src)) return null;
  if ((kind === 'audio' || kind === 'video') && !/^https?:\/\//i.test(src)) return null;
  const art = clean(m.art, 1000);
  return {
    kind, src,
    title: clean(m.title, 200) || 'Untitled',
    show: clean(m.show, 200),
    art: /^https:\/\//i.test(art) ? art : '',
    ...(kind === 'youtube' && m.short === true ? { short: true } : {}),
  };
}

function iceServers() {
  const list = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }];
  if (process.env.TURN_URL) {
    list.push({
      urls: process.env.TURN_URL.split(',').map((s) => s.trim()),
      username: process.env.TURN_USERNAME || '',
      credential: process.env.TURN_CREDENTIAL || '',
    });
  }
  return list;
}

// ---- live connection (Server-Sent Events) ----
// ---- moderation ----
const closedRooms = new Map(); // code -> reopen time

function kick(room, peer, type) {
  sse(peer.res, { type });   // the app stops reconnecting when it sees this
  try { peer.res.end(); } catch (_) { /* already closed */ }
}

function closeRoom(code) {
  const room = rooms.get(code);
  if (!room) throw Object.assign(new Error('That room isn’t open.'), { status: 404 });
  for (const p of [...room.peers.values()]) kick(room, p, 'closed');
  rooms.delete(code);
  closedRooms.set(code, Date.now() + 30 * 60 * 1000);
}

function kickUser(userId) {
  for (const room of rooms.values()) for (const p of [...room.peers.values()]) if (p.userId === userId) kick(room, p, 'kicked');
}

function liveRooms() {
  return [...rooms.values()].filter((r) => r.peers.size).map((r) => ({
    code: r.code,
    people: [...r.peers.values()].map((p) => ({ name: p.name, guest: !p.userId, userId: p.userId })),
    nowPlaying: r.state.media ? { title: r.state.media.title, show: r.state.media.show, kind: r.state.media.kind, playing: r.state.playing } : null,
  }));
}

// The room a signed-in user is in right now, if any (for the friends list).
function roomOf(userId) {
  for (const room of rooms.values()) for (const p of room.peers.values()) if (p.userId === userId) return room.code;
  return null;
}

function recordPlays(room, media) {
  for (const p of room.peers.values()) {
    if (p.userId) accounts.recordPlay(p.userId, media, room.code).catch((e) => console.error('history:', e.message));
  }
}

// ---- "Your friend is online" phone notifications ----
// Sent when someone with an account opens a room after being away 10+ minutes, to friends who added
// them back, at most once every 30 minutes per pair. Reloads and reconnects don't count.
const lastLeft = new Map();   // userId -> when they were last in a room
const lastPushed = new Map(); // recipientId:userId -> when
function friendsOnlinePush(user, code) {
  const now = Date.now();
  if (now - (lastLeft.get(user.id) || 0) < 10 * 60 * 1000) return;
  if (lastPushed.size > 20000) lastPushed.clear();
  accounts.pushTargetsFor(user.id).then((subs) => {
    const allowed = new Set();
    for (const id of new Set(subs.map((s) => s.user_id))) {
      const key = id + ':' + user.id;
      if (roomOf(id) === code || now - (lastPushed.get(key) || 0) < 30 * 60 * 1000) continue; // together already, or told recently
      lastPushed.set(key, now); allowed.add(id);
    }
    for (const s of subs) {
      if (!allowed.has(s.user_id)) continue;
      push.send(s, { title: user.name + ' is online', body: 'Tap to join them in room ' + code, url: '/?r=' + code, tag: 'friend-' + user.id })
        .then((r) => { if (r === 'gone') accounts.forgetPushSub(s.endpoint).catch(() => {}); });
    }
  }).catch((e) => console.error('push:', e.message));
}

async function handleEvents(req, res, url, user) {
  const code = clean(url.searchParams.get('room'), 16).toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!code) { res.writeHead(400); return res.end('missing room'); }
  // Guests can only join a room an account holder is already in (the account holder is who invited them).
  // A guest never opens a room, so a blocked person can't slip back into an empty one.
  const existing = rooms.get(code);
  const guestNeedsAccount = !user && !(existing && [...existing.peers.values()].some((p) => p.userId));
  const room = guestNeedsAccount ? null : getRoom(code);

  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
  });
  res.write('retry: 3000\n\n');

  if ((closedRooms.get(code) || 0) > Date.now()) {
    sse(res, { type: 'closed' });
    return res.end();
  }
  if (!room) {
    sse(res, { type: 'needaccount' });
    return res.end();
  }
  const ip = clientIp(req);
  if (room.banned && room.banned.has(ip)) { // removed by someone in this room; applies to guests and signed-in people alike
    sse(res, { type: 'blocked' });
    return res.end();
  }
  if (user) {
    let blocked = false;
    try { blocked = await accounts.blockedWithAny(user.id, [...room.peers.values()].map((p) => p.userId)); }
    catch (e) { console.error('blocks:', e.message); }
    if (blocked) {
      sse(res, { type: 'blocked' });
      return res.end();
    }
  }
  if (room.peers.size >= MAX_PEERS) {
    sse(res, { type: 'full', max: MAX_PEERS });
    return res.end();
  }

  const used = new Set([...room.peers.values()].map((p) => p.color));
  const peer = {
    id: crypto.randomUUID(),
    token: crypto.randomBytes(16).toString('hex'),
    userId: user ? user.id : null,
    name: user ? user.name : (clean(url.searchParams.get('name'), 24) || 'Guest'),
    username: user ? user.username : null,
    color: user && !used.has(user.color) ? user.color : (COLORS.find((c) => !used.has(c)) || COLORS[0]),
    avatar: user ? (user.avatar || '') : (CHARACTERS.includes(url.searchParams.get('avatar')) ? url.searchParams.get('avatar') : ''),
    muted: false,
    cam: false,
    ip,
    res,
  };
  if (user) accounts.recordRoom(user.id, code).catch((e) => console.error('rooms:', e.message));
  if (user && !roomOf(user.id)) friendsOnlinePush(user, code);

  sse(res, {
    type: 'welcome',
    you: peer.id,
    token: peer.token,
    color: peer.color,
    serverTime: Date.now(),
    peers: [...room.peers.values()].map(publicPeer),
    state: room.state,
    queue: room.queue,
    log: room.log,
    config: { iceServers: iceServers(), youtubeSearch: !!process.env.YOUTUBE_API_KEY, maxPeers: MAX_PEERS },
  });

  room.peers.set(peer.id, peer);
  broadcast(room, { type: 'join', peer: publicPeer(peer) }, peer.id);
  addLog(room, '@' + peer.name + ' joined the room');

  const ping = setInterval(() => sse(res, { type: 'ping', t: Date.now() }), 15000);

  req.on('close', () => {
    clearInterval(ping);
    if (peer.userId) lastLeft.set(peer.userId, Date.now());
    if (room.peers.get(peer.id) !== peer) return;
    room.peers.delete(peer.id);
    broadcast(room, { type: 'leave', id: peer.id });
    addLog(room, '@' + peer.name + ' left');
    if (room.peers.size === 0) {
      // keep an empty room around for 30 minutes so people can come back
      setTimeout(() => { if (room.peers.size === 0) rooms.delete(code); }, 30 * 60 * 1000);
    }
  });
}

// ---- actions sent by a browser ----
function handleSend(body) {
  const room = rooms.get(String(body.room || '').toUpperCase());
  if (!room) return [404, { error: 'no such room' }];
  const peer = room.peers.get(body.id);
  if (!peer || peer.token !== body.token) return [403, { error: 'not in room' }];
  const st = room.state;

  switch (body.type) {
    case 'signal': {
      const target = room.peers.get(body.to);
      if (target) sse(target.res, { type: 'signal', from: peer.id, data: body.data });
      return [200, { ok: true }];
    }
    case 'control': {
      const now = Date.now();
      if (body.action === 'load') {
        const media = cleanMedia(body.media);
        if (!media) return [400, { error: 'bad media' }];
        room.state = { media, playing: true, pos: 0, at: now };
        addLog(room, '@' + peer.name + ' started "' + media.title + '"');
        recordPlays(room, media);
      } else if (body.action === 'shorts') {
        // Watch shorts together: the first plays now, the rest line up next (swiping up = next for everyone).
        const list = (Array.isArray(body.list) ? body.list : []).slice(0, 30).map(cleanMedia).filter((x) => x && x.short);
        if (!list.length) return [400, { error: 'bad media' }];
        room.state = { media: list[0], playing: true, pos: 0, at: now };
        room.queue = [...list.slice(1), ...room.queue.filter((x) => !x.short)].slice(0, 50);
        addLog(room, '@' + peer.name + ' started Shorts');
        recordPlays(room, list[0]);
        broadcast(room, { type: 'queue', queue: room.queue });
      } else if (!st.media) {
        return [200, { ok: true }];
      } else if (body.action === 'play') {
        st.pos = Number.isFinite(body.pos) ? Math.max(0, body.pos) : currentPos(st);
        st.playing = true; st.at = now;
        addLog(room, '@' + peer.name + ' hit play');
      } else if (body.action === 'pause') {
        st.pos = Number.isFinite(body.pos) ? Math.max(0, body.pos) : currentPos(st);
        st.playing = false; st.at = now;
        addLog(room, '@' + peer.name + ' paused at ' + fmt(st.pos));
      } else if (body.action === 'seek') {
        if (!Number.isFinite(body.pos)) return [400, { error: 'bad pos' }];
        st.pos = Math.max(0, body.pos); st.at = now;
        addLog(room, '@' + peer.name + ' jumped to ' + fmt(st.pos));
      } else if (body.action === 'next') {
        // only advance if the thing that ended is still what's playing
        if (body.src && body.src !== st.media.src) return [200, { ok: true }];
        const next = room.queue.shift();
        room.state = next ? { media: next, playing: true, pos: 0, at: now }
                          : { media: st.media, playing: false, pos: 0, at: now };
        if (next) { addLog(room, 'up next: "' + next.title + '"'); recordPlays(room, next); }
        broadcast(room, { type: 'queue', queue: room.queue });
      } else {
        return [400, { error: 'bad action' }];
      }
      broadcast(room, { type: 'state', state: room.state, t: now });
      return [200, { ok: true }];
    }
    case 'queue': {
      if (body.action === 'add') {
        const media = cleanMedia(body.media);
        if (!media) return [400, { error: 'bad media' }];
        if (room.queue.length >= 50) return [400, { error: 'queue full' }];
        room.queue.push(media);
        addLog(room, '@' + peer.name + ' queued "' + media.title + '"');
      } else if (body.action === 'remove') {
        const i = Number(body.index);
        if (Number.isInteger(i) && i >= 0 && i < room.queue.length) room.queue.splice(i, 1);
      }
      broadcast(room, { type: 'queue', queue: room.queue });
      return [200, { ok: true }];
    }
    case 'invite': {
      // A share link that shows what's playing and who's inviting (see serveInvite).
      peer.invites = (peer.invites || 0) + 1;
      if (peer.invites > 30) return [429, { error: 'Too many invites. Try again later.' }];
      const tok = crypto.randomBytes(9).toString('base64url');
      const media = room.state.media;
      const row = [tok, room.code, peer.username ? '@' + peer.username : peer.name, media ? clean(media.title, 120) : '',
        media && /^https:\/\//.test(media.art || '') ? String(media.art).slice(0, 500) : '', Date.now()];
      if (store) {
        store.run('INSERT INTO invites (token, room, inviter, title, art, created_at) VALUES (?, ?, ?, ?, ?, ?)', row)
          .then(() => (Math.random() < 0.05 ? store.run('DELETE FROM invites WHERE created_at < ?', [Date.now() - 7 * 864e5]) : null))
          .catch((e) => console.error('invite:', e.message));
      }
      return [200, { invite: tok, inviter: row[2], title: row[3] }];
    }
    case 'chat': {
      const text = clean(body.text, 300);
      if (text) broadcast(room, { type: 'chat', from: peer.id, name: peer.name, color: peer.color, avatar: peer.avatar, text, t: Date.now() });
      return [200, { ok: true }];
    }
    case 'mute': {
      peer.muted = !!body.on;
      broadcast(room, { type: 'peer', peer: publicPeer(peer) });
      return [200, { ok: true }];
    }
    case 'cam': {
      peer.cam = !!body.on;
      broadcast(room, { type: 'peer', peer: publicPeer(peer) });
      return [200, { ok: true }];
    }
    case 'block': {
      const target = room.peers.get(body.to);
      if (!peer.userId) return [403, { error: 'Sign up to block people.' }];
      if (!target || target === peer) return [400, { error: 'Nobody to block' }];
      if (target.userId) accounts.block(peer.userId, target.userId).catch((e) => console.error('block:', e.message));
      // Remove them from this room now, and keep that device out of it until the room closes.
      if (!room.banned) room.banned = new Set();
      if (target.ip) room.banned.add(target.ip);
      room.peers.delete(target.id);
      kick(room, target, 'kicked');
      broadcast(room, { type: 'leave', id: target.id });
      addLog(room, '@' + target.name + ' was removed');
      return [200, { ok: true }];
    }
    case 'report': {
      const target = room.peers.get(body.to);
      if (!target || target === peer) return [400, { error: 'Nobody to report' }];
      accounts.addReport({
        reporterId: peer.userId, reporterName: peer.name,
        reportedId: target.userId, reportedName: target.name,
        room: room.code, reason: body.reason,
      }).catch((e) => console.error('report:', e.message));
      return [200, { ok: true }];
    }
    default:
      return [400, { error: 'unknown type' }];
  }
}

function fmt(s) {
  s = Math.floor(s);
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(sec).padStart(2, '0');
}

// ---- search ----
// Where the viewer is, so charts and YouTube rows can be local (sent by the app as X-Region / X-Lang).
const regionOf = (req) => { const v = String(req.headers['x-region'] || '').toUpperCase(); return /^[A-Z]{2}$/.test(v) ? v : 'US'; };
const langOf = (req) => { const v = String(req.headers['x-lang'] || '').toLowerCase(); return /^[a-z]{2}$/.test(v) ? v : ''; };

async function searchPodcasts(q, genreId, cc) {
  const r = await fetch('https://itunes.apple.com/search?media=podcast&entity=podcast&limit=' + (genreId ? 50 : 20) + '&term=' + encodeURIComponent(q) +
    (genreId ? '&genreId=' + encodeURIComponent(genreId) : '') + '&country=' + encodeURIComponent(cc || 'US'));
  if (!r.ok) throw new Error('podcast search failed');
  const j = await r.json();
  return (j.results || []).filter((x) => x.feedUrl).map((x) => ({
    id: x.collectionId,
    title: x.collectionName,
    author: x.artistName,
    art: x.artworkUrl600 || x.artworkUrl100 || '',
    feed: x.feedUrl,
  }));
}

// ---- browse: Apple's top shows per genre, cached ----
const GENRES = {
  top: { name: 'Top Charts', id: null },
  comedy: { name: 'Comedy', id: 1303 },
  truecrime: { name: 'True Crime', id: 1488 },
  news: { name: 'News', id: 1489 },
  tech: { name: 'Technology', id: 1318 },
  islamic: { name: 'Islamic', id: 1440, q: 'islam' },
  society: { name: 'Society & Culture', id: 1324 },
  sports: { name: 'Sports', id: 1545 },
  business: { name: 'Business', id: 1321 },
  history: { name: 'History', id: 1487 },
  science: { name: 'Science', id: 1533 },
  health: { name: 'Health & Fitness', id: 1512 },
  tv: { name: 'TV & Film', id: 1309 },
  music: { name: 'Music', id: 1310 },
  education: { name: 'Education', id: 1304 },
  fiction: { name: 'Fiction', id: 1483 },
  arts: { name: 'Arts', id: 1301 },
};
const browseCache = new Map(); // key -> {t, data}

function bigArt(url) {
  // Apple artwork URLs end in e.g. /100x100bb.jpg — ask for a sharper one
  return String(url || '').replace(/\/\d+x\d+(bb)?\.(jpg|png)$/i, '/600x600bb.$2');
}

const BROWSE_PAGE = 40;
async function browseGenre(key, page, q, cc) {
  const g = GENRES[key];
  if (!g) throw new Error('unknown genre');
  if (q) { // search inside this category
    const shows = await searchPodcasts(g.id ? q : q + ' ' + (g.q || ''), g.id || null, cc);
    return { key, name: g.name, shows: shows.map((x) => Object.assign(x, { art: bigArt(x.art) })), next: null };
  }
  let all = await browseGenreAll(key, g, cc || 'US');
  if (!all.length && cc && cc !== 'US') all = await browseGenreAll(key, g, 'US'); // no chart for that country
  const p = Math.max(0, Math.min(20, parseInt(page, 10) || 0));
  const shows = all.slice(p * BROWSE_PAGE, (p + 1) * BROWSE_PAGE);
  return { key, name: g.name, shows, next: all.length > (p + 1) * BROWSE_PAGE ? String(p + 1) : null };
}

// Apple's top chart for a genre (up to 200 shows), cached for 6 hours.
async function browseGenreAll(key, g, cc) {
  const cacheKey = key + ':' + cc;
  const hit = browseCache.get(cacheKey);
  if (hit && Date.now() - hit.t < 6 * 3600 * 1000) return hit.data;

  let shows = [];
  try {
    const r = await fetch('https://itunes.apple.com/' + cc.toLowerCase() + '/rss/toppodcasts/limit=200/' + (g.id ? 'genre=' + g.id + '/' : '') + 'json');
    if (r.ok) {
      const j = await r.json();
      const entries = (j.feed && j.feed.entry) || [];
      const ids = entries.map((e) => e.id && e.id.attributes && e.id.attributes['im:id']).filter(Boolean);
      const byId = new Map();
      for (let i = 0; i < ids.length; i += 100) {
        const look = await fetch('https://itunes.apple.com/lookup?entity=podcast&country=' + cc + '&id=' + ids.slice(i, i + 100).join(','));
        const lj = look.ok ? await look.json() : { results: [] };
        for (const x of lj.results || []) byId.set(String(x.collectionId), x);
      }
      shows = ids.map((id) => byId.get(String(id))).filter((x) => x && x.feedUrl).map((x) => ({
        id: x.collectionId, title: x.collectionName, author: x.artistName,
        art: bigArt(x.artworkUrl600 || x.artworkUrl100), feed: x.feedUrl,
      }));
    }
  } catch (_) { /* fall back below */ }

  if (shows.length < 6) {
    // fallback: plain search on the genre name
    const more = await searchPodcasts(g.q || (g.id ? g.name : 'podcast'), null, cc);
    const seen = new Set(shows.map((s) => s.id));
    for (const s of more) if (!seen.has(s.id)) { shows.push(Object.assign({}, s, { art: bigArt(s.art) })); seen.add(s.id); }
  }
  if (shows.length) browseCache.set(cacheKey, { t: Date.now(), data: shows });
  return shows;
}

function isPrivateHost(host) {
  host = host.toLowerCase().replace(/^\[|\]$/g, '').replace(/\.$/, '');
  if (host.includes(':')) return true; // no IPv6 address literals at all (mapped, unspecified, link-local ...)
  return host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') || host.endsWith('.internal') ||
    /^(127\.|10\.|0\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.)/.test(host);
}

function pick(block, re) {
  const m = block.match(re);
  if (!m) return '';
  return decode(m[1].replace(/^<!\[CDATA\[([\s\S]{0,6000}?)\]\]>$/, '$1')).trim();
}

function decode(s) {
  return s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&amp;/g, '&');
}

async function fetchEpisodes(feedUrl) {
  let u;
  try { u = new URL(feedUrl); } catch (_) { throw new Error('bad feed url'); }
  if (!/^https?:$/.test(u.protocol) || isPrivateHost(u.hostname)) throw new Error('bad feed url');
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 12000);
  let text = '';
  try {
    // Follow redirects by hand (max 3) so every hop gets the same host check.
    let r;
    for (let hop = 0; ; hop++) {
      r = await fetch(u, { signal: ctrl.signal, redirect: 'manual', headers: { 'User-Agent': 'Huddle/1.0' } });
      if (r.status >= 300 && r.status < 400 && r.headers.get('location')) {
        if (hop >= 3) throw new Error('too many redirects');
        try { u = new URL(r.headers.get('location'), u); } catch (_) { throw new Error('bad feed url'); }
        if (!/^https?:$/.test(u.protocol) || isPrivateHost(u.hostname)) throw new Error('bad feed url');
        try { await r.body?.cancel(); } catch (_) {}
        continue;
      }
      break;
    }
    if (!r.ok) throw new Error('feed returned ' + r.status);
    // Read at most 2 MB, then stop.
    const MAX = 1024 * 1024; const dec = new TextDecoder(); let size = 0;
    const reader = r.body.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      text += dec.decode(value, { stream: true });
      if (size >= MAX) { try { await reader.cancel(); } catch (_) {} break; }
    }
    text = text.slice(0, MAX);
  } finally { clearTimeout(timer); }
  const channelArt = (text.match(/<itunes:image[^>]{0,400}href="([^"]+)"/i) || [])[1] || '';
  const head = text.split(/<item[\s>]/i)[0];
  const show = pick(head, /<title[^>]{0,400}>([\s\S]{0,6000}?)<\/title>/i);
  const about = stripHtml(pick(head, /<itunes:summary[^>]{0,400}>([\s\S]{0,6000}?)<\/itunes:summary>/i) ||
    pick(head, /<description[^>]{0,400}>([\s\S]{0,6000}?)<\/description>/i)).slice(0, 1200);
  const items = text.split(/<item[\s>]/i).slice(1, 101);
  const episodes = [];
  for (const block of items) {
    const enc = block.match(/<enclosure[^>]{0,400}url="([^"]+)"/i);
    if (!enc) continue;
    episodes.push({
      title: pick(block, /<title[^>]{0,400}>([\s\S]{0,6000}?)<\/title>/i) || 'Untitled episode',
      about: stripHtml(pick(block, /<itunes:summary[^>]{0,400}>([\s\S]{0,6000}?)<\/itunes:summary>/i) ||
        pick(block, /<description[^>]{0,400}>([\s\S]{0,6000}?)<\/description>/i)).slice(0, 280),
      src: decode(enc[1]),
      date: pick(block, /<pubDate[^>]{0,400}>([\s\S]{0,6000}?)<\/pubDate>/i),
      duration: pick(block, /<itunes:duration[^>]{0,400}>([\s\S]{0,6000}?)<\/itunes:duration>/i),
      art: decode((block.match(/<itunes:image[^>]{0,400}href="([^"]+)"/i) || [])[1] || channelArt),
    });
  }
  return { show: decode(show), art: decode(channelArt), about, episodes };
}

function stripHtml(s) {
  return decode(String(s || '').replace(/<br\s*\/?>/gi, ' ').replace(/<\/p>/gi, ' ').replace(/<[^>]+>/g, ''))
    .replace(/\s+/g, ' ').trim();
}

const ytCache = new Map();
// YouTube's free quota is about 100 searches a day for the whole app, so results are kept for 14 days,
// saved in the database (the free server sleeps and forgets its memory), and served even when stale if YouTube says no.
const YT_MAX_PAGES = 3;
const YT_FRESH_MS = 14 * 24 * 3600 * 1000, YT_LIVE_MS = 3 * 3600 * 1000; // rows: 14 days; live streams: 3 hours
async function cacheGet(key) {
  const hit = ytCache.get(key);
  if (hit) return hit;
  if (!store) return null;
  try {
    const row = await store.get('SELECT data, t FROM api_cache WHERE key = ?', [key]);
    if (!row) return null;
    const entry = { t: Number(row.t), data: JSON.parse(row.data) };
    ytCache.set(key, entry);
    return entry;
  } catch (_) { return null; }
}
async function cacheSet(key, data) {
  const entry = { t: Date.now(), data };
  ytCache.set(key, entry);
  if (ytCache.size > 500) ytCache.delete(ytCache.keys().next().value);
  if (!store) return;
  try {
    await store.run('INSERT INTO api_cache (key, data, t) VALUES (?, ?, ?) ON CONFLICT (key) DO UPDATE SET data = excluded.data, t = excluded.t',
      [key, JSON.stringify(data), entry.t]);
    if (Math.random() < 0.05) {
      await store.run('DELETE FROM api_cache WHERE t < ?', [Date.now() - 30 * 864e5]); // never keep YouTube data past 30 days
      await store.run('DELETE FROM api_cache WHERE key IN (SELECT key FROM api_cache ORDER BY t DESC LIMIT -1 OFFSET 5000)'.replace('LIMIT -1 OFFSET', process.env.DATABASE_URL ? 'OFFSET' : 'LIMIT -1 OFFSET')); // keep the newest 5000
    }
  } catch (e) { console.error('cache save:', e.message); }
}

// One page of YouTube results plus the token for the next page (null at the end).
const ytSpend = new Map(); // ip -> { n, until }: fresh YouTube searches (the ones that use the daily quota)
function ytAllow(ip) {
  if (!ip) return true;
  const now = Date.now();
  if (ytSpend.size > 5000) for (const [k, v] of ytSpend) if (v.until < now) ytSpend.delete(k);
  let a = ytSpend.get(ip);
  if (!a || a.until < now) { a = { n: 0, until: now + 3600 * 1000 }; ytSpend.set(ip, a); }
  return ++a.n <= 25; // 25 new searches per person per hour; repeats come from the cache and are free
}

async function searchYouTubePage(q, opts, pageToken, ip) {
  opts = opts || {};
  const key = process.env.YOUTUBE_API_KEY;
  if (!key) throw new Error('YouTube search is not set up on this server');
  const token = /^[A-Za-z0-9_-]{1,64}$/.test(String(pageToken || '')) ? String(pageToken) : '';
  const cacheKey = 'yt:' + JSON.stringify([q, { ...opts, title: opts.title ? String(opts.title) : '' }, token]);
  const hit = await cacheGet(cacheKey);
  if (hit && Date.now() - hit.t < (opts.live ? YT_LIVE_MS : YT_FRESH_MS)) return hit.data;
  if (!ytAllow(ip)) throw Object.assign(new Error('You’ve searched a lot just now. Try again in a little while.'), { status: 429 });
  // only videos that can play inside another site, so nothing shows up that won't play in Huddle
  let u = 'https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&videoEmbeddable=true&maxResults=50&safeSearch=' + (opts.strict ? 'strict' : 'moderate') + '&q=' +
    encodeURIComponent(q) + '&key=' + encodeURIComponent(key);
  if (opts.live) u += '&eventType=live';
  if (opts.long) u += '&videoDuration=long';
  if (opts.short) u += '&videoDuration=short';
  if (opts.region) u += '&regionCode=' + encodeURIComponent(opts.region);
  if (opts.lang || opts.hl) u += '&relevanceLanguage=' + encodeURIComponent(opts.lang || opts.hl);
  if (token) u += '&pageToken=' + encodeURIComponent(token);
  let r;
  try { r = await fetch(u); } catch (_) { r = null; }
  if (!r || !r.ok) {
    let reason = '';
    try { const e = await r.json(); reason = (e.error && e.error.errors && e.error.errors[0] && e.error.errors[0].reason) || ''; } catch (_) { /* no body */ }
    console.error('YouTube search failed:', r ? r.status : 'network', reason);
    if (hit) return hit.data; // older results beat an error
    if (reason === 'quotaExceeded' || reason === 'dailyLimitExceeded' || reason === 'rateLimitExceeded') {
      throw Object.assign(new Error('YouTube has reached its daily limit for Huddle. It resets at midnight Pacific time. Podcasts, movies and sports still work.'), { status: 503 });
    }
    throw Object.assign(new Error('YouTube search failed'), { status: 502 });
  }
  const j = await r.json();
  const videos = (j.items || []).filter((x) => x.id && x.id.videoId).map((x) => ({
    id: x.id.videoId,
    title: decode(x.snippet.title),
    channel: decode(x.snippet.channelTitle),
    about: decode(x.snippet.description || ''),
    live: x.snippet.liveBroadcastContent === 'live',
    thumb: (x.snippet.thumbnails.high || x.snippet.thumbnails.medium || x.snippet.thumbnails.default || {}).url || '',
  }));
  const kept = opts.title ? videos.filter((v) => opts.title.test(v.title)) : videos;
  const data = { videos: kept, next: typeof j.nextPageToken === 'string' && videos.length ? j.nextPageToken : null };
  await cacheSet(cacheKey, data);
  return data;
}
const searchYouTube = async (q, opts, ip) => (await searchYouTubePage(q, opts, '', ip)).videos;

const YT_SHELVES = {
  podcasts: { name: 'Video podcasts', q: 'full podcast episode', long: true },
  live: { name: 'Live now', q: 'live podcast talk show', live: true },
  anime: { name: 'Anime episodes', q: 'anime full episode english sub', long: true, strict: true },
  animemovies: { name: 'Anime movies', q: 'anime movie full english', long: true, strict: true },
  // Spanish rows: YouTube can't filter by audio or subtitle language, so the title has to say it.
  animedub: {
    name: 'Anime: doblaje en español', q: 'anime capitulo completo audio latino doblaje español',
    long: true, strict: true, lang: 'es', title: /\b(latino|castellano|doblaje|doblado|audio español|español latino)\b/i,
  },
  animesub: {
    name: 'Anime: subtitulado en español', q: 'anime capitulo completo sub español subtitulado',
    long: true, strict: true, lang: 'es', title: /\b(sub español|sub espanol|subtitulado|subtítulos|subtitulos|sub esp)\b/i,
  },
  comedy: { name: 'Comedy', q: 'comedy podcast full episode', long: true },
  islamic: { name: 'Islamic', q: 'islamic lecture podcast', long: true },
  interviews: { name: 'Interviews', q: 'interview full episode', long: true },
  gaming: { name: 'Gaming', q: 'gaming podcast full episode', long: true },
  music: { name: 'Music', q: 'music podcast full episode', long: true },
  tech: { name: 'Tech', q: 'tech podcast full episode', long: true },
  truecrime: { name: 'True crime', q: 'true crime podcast full episode', long: true },
};

// The main language of each country, used when someone picks a country by hand.
const COUNTRY_LANG = {
  JP: 'ja', KR: 'ko', DE: 'de', AT: 'de', CH: 'de', FR: 'fr', BE: 'fr', IT: 'it', NL: 'nl', SE: 'sv', PL: 'pl', TR: 'tr',
  ES: 'es', MX: 'es', CO: 'es', AR: 'es', PE: 'es', CL: 'es', VE: 'es', EC: 'es', DO: 'es', PR: 'es', GT: 'es',
  BR: 'pt', PT: 'pt', SA: 'ar', AE: 'ar', EG: 'ar', MA: 'ar', ID: 'id', MY: 'ms', PK: 'ur', IN: 'hi',
};
// YouTube rows searched in the viewer's language, so a row shows that country's videos (not English ones).
// Rows missing here fall back to the English search, still ranked for the viewer's country.
const YT_LOCAL = {
  es: { podcasts: 'podcast episodio completo', live: 'en vivo podcast', anime: 'anime capitulo completo', animemovies: 'pelicula anime completa',
    comedy: 'comedia stand up', islamic: 'charla islámica', interviews: 'entrevista completa', sports: 'deportes resumen', news: 'noticias en vivo',
    gaming: 'gameplay en español', music: 'música en vivo', tech: 'tecnología review', truecrime: 'casos reales crimen' },
  pt: { podcasts: 'podcast episódio completo', live: 'ao vivo podcast', anime: 'anime episódio completo', animemovies: 'filme anime completo',
    comedy: 'stand up comédia', islamic: 'palestra islâmica', interviews: 'entrevista completa', sports: 'esportes melhores momentos', news: 'notícias ao vivo',
    gaming: 'gameplay português', music: 'música ao vivo', tech: 'tecnologia review', truecrime: 'casos reais crime' },
  fr: { podcasts: 'podcast épisode complet', live: 'en direct podcast', anime: 'anime épisode complet vf', animemovies: 'film anime complet',
    comedy: 'humour stand up', islamic: 'conférence islam', interviews: 'interview complète', sports: 'résumé match', news: 'actualités en direct',
    gaming: 'gameplay fr', music: 'musique live', tech: 'tech test', truecrime: 'faits divers affaire' },
  de: { podcasts: 'podcast ganze folge', live: 'live podcast talk', anime: 'anime folge 1 german', animemovies: 'anime film deutsch',
    comedy: 'comedy deutsch', islamic: 'islam vortrag deutsch', interviews: 'interview deutsch', sports: 'highlights fußball', news: 'nachrichten live',
    gaming: 'lets play deutsch', music: 'musik live', tech: 'technik test deutsch', truecrime: 'true crime deutsch' },
  it: { podcasts: 'podcast puntata completa', live: 'diretta podcast', anime: 'anime episodio completo ita', animemovies: 'film anime ita',
    comedy: 'comicità stand up', interviews: 'intervista completa', sports: 'highlights calcio serie a', news: 'notizie in diretta',
    gaming: 'gameplay ita', music: 'musica live', tech: 'tecnologia recensione', truecrime: 'cronaca nera caso' },
  ja: { podcasts: 'ポッドキャスト', live: 'ライブ配信 雑談', anime: 'アニメ 第1話 公式', animemovies: 'アニメ映画 本編', comedy: 'お笑い 漫才 コント',
    islamic: 'イスラム 講演', interviews: 'インタビュー 対談', sports: 'スポーツ ハイライト', news: 'ニュース ライブ', gaming: 'ゲーム実況',
    music: '音楽 ライブ', tech: 'ガジェット レビュー', truecrime: '事件 解説' },
  ko: { podcasts: '팟캐스트', live: '라이브 방송', anime: '애니메이션 1화', animemovies: '애니메이션 영화', comedy: '코미디', interviews: '인터뷰',
    sports: '스포츠 하이라이트', news: '뉴스 라이브', gaming: '게임 실황', music: '라이브 음악', tech: '테크 리뷰', truecrime: '사건 실화' },
  ar: { podcasts: 'بودكاست حلقة كاملة', live: 'بث مباشر', anime: 'انمي الحلقة 1 مدبلج', animemovies: 'فيلم انمي مدبلج', comedy: 'كوميديا',
    islamic: 'محاضرة اسلامية', interviews: 'مقابلة كاملة', sports: 'ملخص مباراة', news: 'أخبار مباشر', gaming: 'تختيم لعبة', music: 'موسيقى',
    tech: 'مراجعة تقنية', truecrime: 'قصص جرائم حقيقية' },
  tr: { podcasts: 'podcast bölüm', live: 'canlı yayın', anime: 'anime 1. bölüm türkçe', animemovies: 'anime film türkçe', comedy: 'komedi stand up',
    islamic: 'islami sohbet', interviews: 'röportaj', sports: 'maç özeti', news: 'haber canlı', gaming: 'oyun oynanış', music: 'canlı müzik',
    tech: 'teknoloji inceleme', truecrime: 'gerçek suç hikayeleri' },
  id: { podcasts: 'podcast full', live: 'live streaming', anime: 'anime episode 1 sub indo', animemovies: 'film anime sub indo', comedy: 'komedi stand up',
    islamic: 'kajian islam', interviews: 'wawancara', sports: 'highlight pertandingan', news: 'berita terkini', gaming: 'gameplay indonesia',
    music: 'musik live', tech: 'review teknologi', truecrime: 'kasus kriminal' },
};

// ---- Android app (Google Play) ----
// The Play Store version opens this site full screen. Android only allows that when the
// site lists the app's package name and signing fingerprint(s) here.
//   ANDROID_PACKAGE   e.g. com.genxzvisionmedia.huddle
//   ANDROID_SHA256    one or more SHA-256 fingerprints, comma separated
// The defaults are the public package name and upload-key fingerprint of the Play Store build;
// env values add to them (e.g. Google's Play App Signing fingerprint).
const DEFAULT_ANDROID_PACKAGE = 'com.genxzvisionmedia.huddle';
const DEFAULT_ANDROID_SHA256 = '6A:74:DD:E3:77:6C:CD:D0:8E:BB:B0:7F:13:5D:AB:88:F6:15:93:20:31:AC:35:C7:CC:C9:2F:F3:EF:04:13:21';
function assetLinks() {
  const pkg = String(process.env.ANDROID_PACKAGE || DEFAULT_ANDROID_PACKAGE).trim();
  const prints = [...new Set(`${DEFAULT_ANDROID_SHA256},${process.env.ANDROID_SHA256 || ''}`.split(',')
    .map((x) => x.trim().toUpperCase()).filter((x) => /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/.test(x)))];
  if (!pkg || !prints.length) return [];
  return [{
    relation: ['delegate_permission/common.handle_all_urls'],
    target: { namespace: 'android_app', package_name: pkg, sha256_cert_fingerprints: prints },
  }];
}

// ---- http plumbing ----
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json' };

function json(res, status, obj) {
  res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(obj));
}

// Invite links (/?r=CODE&i=TOKEN): the page is the normal app, but the preview card that
// messaging apps show is filled in with who's inviting and what's playing.
const escHtml = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
async function serveInvite(req, res, url) {
  const tok = url.searchParams.get('i') || '';
  let inv = null;
  if (store && /^[A-Za-z0-9_-]{8,16}$/.test(tok)) {
    try { inv = await store.get('SELECT room, inviter, title, art FROM invites WHERE token = ? AND created_at > ?', [tok, Date.now() - 7 * 864e5]); }
    catch (e) { console.error('invite:', e.message); }
  }
  let html;
  try { html = await fs.promises.readFile(path.join(PUBLIC_DIR, 'index.html'), 'utf8'); }
  catch (_) { res.writeHead(404); return res.end('not found'); }
  if (inv) {
    const live = rooms.get(inv.room);
    const media = live && live.state.media;
    const title = (media && clean(media.title, 120)) || inv.title;
    const art = (media && /^https:\/\//.test(media.art || '') ? media.art : '') || inv.art;
    const head = 'Come watch with ' + inv.inviter;
    const desc = title ? 'Now playing: ' + title + '. Join on Huddle.' : 'Join the room on Huddle and watch together.';
    const base = (process.env.PUBLIC_URL || process.env.RENDER_EXTERNAL_URL || '').replace(/\/$/, '');
    const img = art || (base ? base + '/icons/icon-512.png' : '');
    const tags = [
      '<meta property="og:type" content="website">',
      '<meta property="og:site_name" content="Huddle">',
      '<meta property="og:title" content="' + escHtml(head) + '">',
      '<meta property="og:description" content="' + escHtml(desc) + '">',
      img ? '<meta property="og:image" content="' + escHtml(img) + '">' : '',
      '<meta name="twitter:card" content="' + (art ? 'summary_large_image' : 'summary') + '">',
    ].filter(Boolean).join('\n');
    html = html.replace(/<!--og-->[\s\S]*?<!--\/og-->/, '<!--og-->\n' + tags + '\n<!--/og-->');
  }
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(html);
}

function serveStatic(req, res, url) {
  let p = decodeURIComponent(url.pathname);
  if (p === '/' || !path.extname(p)) p = '/index.html';
  const file = path.normalize(path.join(PUBLIC_DIR, p));
  if (!file.startsWith(PUBLIC_DIR)) { res.writeHead(403); return res.end(); }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); return res.end('not found'); }
    const type = TYPES[path.extname(file)] || 'application/octet-stream';
    const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
    if (range) {
      const start = range[1] ? Number(range[1]) : Math.max(0, data.length - Number(range[2]));
      const end = range[1] && range[2] ? Math.min(Number(range[2]), data.length - 1) : data.length - 1;
      res.writeHead(206, { 'Content-Type': type, 'Accept-Ranges': 'bytes', 'Content-Range': 'bytes ' + start + '-' + end + '/' + data.length });
      return res.end(data.subarray(start, end + 1));
    }
    res.writeHead(200, { 'Content-Type': type, 'Accept-Ranges': 'bytes' });
    res.end(data);
  });
}

async function readJson(req) {
  // JSON only: browsers can't send this content type cross-site without permission (CSRF guard)
  if (!/^application\/json/i.test(req.headers['content-type'] || '')) throw Object.assign(new Error('Expected JSON'), { status: 415 });
  let raw = '';
  for await (const chunk of req) { raw += chunk; if (raw.length > 64 * 1024) throw Object.assign(new Error('Too big'), { status: 413 }); }
  try { return JSON.parse(raw || '{}'); } catch (_) { throw Object.assign(new Error('Bad JSON'), { status: 400 }); }
}

const clientIp = (req) => String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
// Where every Donate button goes. DONATE_URL overrides the built-in Ko-fi page.
const DEFAULT_DONATE_URL = 'https://ko-fi.com/genxzvisionmedia_huddle';
const donateUrl = () => (/^https:\/\//i.test(process.env.DONATE_URL || '') ? process.env.DONATE_URL : DEFAULT_DONATE_URL);

// Account and profile routes. Returns true if it handled the request.
async function handleAccountRoutes(req, res, url) {
  const p = url.pathname, m = req.method;
  if (p === '/api/me' && m === 'GET') {
    const u = await accounts.userFromRequest(req);
    json(res, 200, { user: accounts.publicUser(u), donateUrl: donateUrl(), googleClientId: google.enabled() ? google.clientId() : '', pushKey: push.publicKey() });
  } else if (p === '/api/push/subscribe' && m === 'POST') {
    const sub = push.cleanSubscription((await readJson(req)).subscription);
    if (!sub) return json(res, 400, { error: 'This phone can’t get alerts.' }), true;
    await accounts.savePushSub(req, sub); json(res, 200, { ok: true });
  } else if (p === '/api/push/unsubscribe' && m === 'POST') {
    await accounts.removePushSub(req, (await readJson(req)).endpoint); json(res, 200, { ok: true });
  } else if (p === '/api/feedback' && m === 'POST') {
    await accounts.addFeedback(req, await readJson(req), clientIp(req)); json(res, 200, { ok: true });
  } else if (p === '/api/me' && m === 'PATCH') {
    json(res, 200, { user: await accounts.updateProfile(req, await readJson(req)) });
  } else if (p === '/api/auth/signup' && m === 'POST') {
    json(res, 200, { user: await accounts.signup(req, res, await readJson(req), clientIp(req)) });
  } else if (p === '/api/auth/forgot' && m === 'POST') {
    // The link's address comes from config, never from the request, so it can't be pointed elsewhere.
    await accounts.requestReset(await readJson(req), clientIp(req), process.env.PUBLIC_URL || process.env.RENDER_EXTERNAL_URL || '');
    json(res, 200, { ok: true });
  } else if (p === '/api/auth/reset' && m === 'POST') {
    await accounts.resetPassword(await readJson(req), clientIp(req)); json(res, 200, { ok: true });
  } else if (p === '/api/auth/google' && m === 'POST') {
    const body = await readJson(req);
    const g = await google.verifyIdToken(body.credential);
    json(res, 200, { user: await accounts.googleSignIn(req, res, g, body.avatar) });
  } else if (p === '/api/auth/login' && m === 'POST') {
    json(res, 200, { user: await accounts.login(req, res, await readJson(req), clientIp(req)) });
  } else if (p === '/api/auth/logout' && m === 'POST') {
    await accounts.logout(req, res); json(res, 200, { ok: true });
  } else if (p === '/api/favorites' && m === 'GET') {
    json(res, 200, await accounts.favorites(req));
  } else if (p === '/api/favorites' && m === 'POST') {
    await accounts.addFavorite(req, await readJson(req)); json(res, 200, { ok: true });
  } else if (p === '/api/favorites' && m === 'DELETE') {
    await accounts.removeFavorite(req, url.searchParams.get('feed')); json(res, 200, { ok: true });
  } else if (p === '/api/history' && m === 'GET') {
    json(res, 200, await accounts.history(req));
  } else if (p === '/api/rooms' && m === 'GET') {
    json(res, 200, await accounts.rooms(req));
  } else if (p === '/api/friends' && m === 'GET') {
    json(res, 200, await accounts.friends(req, roomOf));
  } else if (p === '/api/friends' && m === 'POST') {
    json(res, 200, await accounts.addFriend(req, await readJson(req)));
  } else if (p === '/api/friends' && m === 'DELETE') {
    await accounts.removeFriend(req, url.searchParams.get('id')); json(res, 200, { ok: true });
  } else if (p === '/api/blocks' && m === 'GET') {
    json(res, 200, await accounts.blocks(req));
  } else if (p === '/api/blocks' && m === 'POST') {
    await accounts.blockById(req, (await readJson(req)).id); json(res, 200, { ok: true });
  } else if (p === '/api/blocks' && m === 'DELETE') {
    await accounts.unblock(req, url.searchParams.get('id')); json(res, 200, { ok: true });
  } else if (p === '/api/me/password' && m === 'POST') {
    await accounts.changePassword(req, await readJson(req), clientIp(req)); json(res, 200, { ok: true });
  } else if (p === '/api/me/delete' && m === 'POST') {
    const u = await accounts.userFromRequest(req);
    await accounts.deleteAccount(req, res, await readJson(req), clientIp(req));
    if (u) kickUser(u.id);
    json(res, 200, { ok: true });
  } else if (p.startsWith('/api/admin/')) {
    await accounts.requireAdmin(req);
    if (p === '/api/admin/overview' && m === 'GET') {
      const live = liveRooms();
      const people = live.reduce((n, r) => n + r.people.length, 0);
      json(res, 200, Object.assign(await accounts.admin.stats(), { liveRooms: live.length, online: people }));
    } else if (p === '/api/admin/rooms' && m === 'GET') {
      json(res, 200, liveRooms());
    } else if (p === '/api/admin/rooms/close' && m === 'POST') {
      closeRoom(clean((await readJson(req)).code, 16).toUpperCase()); json(res, 200, { ok: true });
    } else if (p === '/api/admin/users' && m === 'GET') {
      const list = await accounts.admin.users(url.searchParams.get('q') || '');
      json(res, 200, list.map((u) => Object.assign(u, { room: roomOf(u.id) })));
    } else if (p === '/api/admin/movies/hide' && m === 'POST') {
      const id = String((await readJson(req)).id || '');
      if (!/^[A-Za-z0-9._-]{1,120}$/.test(id)) throw Object.assign(new Error('Bad movie'), { status: 400 });
      await store.run('INSERT INTO hidden_movies (id, created_at) VALUES (?, ?) ON CONFLICT (id) DO NOTHING', [id, Date.now()]);
      hiddenMovies.add(id);
      json(res, 200, { ok: true });
    } else if (p === '/api/admin/users/ban' && m === 'POST') {
      const body = await readJson(req);
      const me = await accounts.userFromRequest(req);
      if (me && me.id === body.id) throw Object.assign(new Error('You can’t ban yourself.'), { status: 400 });
      await accounts.admin.setBanned(body.id, !!body.banned);
      if (body.banned) kickUser(String(body.id));
      json(res, 200, { ok: true });
    } else if (p === '/api/admin/reports' && m === 'GET') {
      json(res, 200, await accounts.admin.reports());
    } else if (p === '/api/admin/feedback' && m === 'GET') {
      json(res, 200, await accounts.admin.feedback());
    } else if (p === '/api/admin/feedback/resolve' && m === 'POST') {
      await accounts.admin.resolveFeedback((await readJson(req)).id); json(res, 200, { ok: true });
    } else if (p === '/api/admin/reports/resolve' && m === 'POST') {
      await accounts.admin.resolveReport((await readJson(req)).id); json(res, 200, { ok: true });
    } else {
      json(res, 404, { error: 'Not found' });
    }
  } else {
    return false;
  }
  return true;
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  try {
    if (url.pathname === '/api/events' && req.method === 'GET') return handleEvents(req, res, url, await accounts.userFromRequest(req));
    if (url.pathname === '/api/send' && req.method === 'POST') {
      const [status, out] = handleSend(await readJson(req));
      return json(res, status, out);
    }
    if (await handleAccountRoutes(req, res, url)) return;
    if (url.pathname === '/api/podcasts') return json(res, 200, await searchPodcasts(clean(url.searchParams.get('q'), 100), null, regionOf(req)));
    if (url.pathname === '/api/genres') return json(res, 200, Object.entries(GENRES).map(([key, g]) => ({ key, name: g.name })));
    if (url.pathname === '/api/browse') return json(res, 200, await browseGenre(url.searchParams.get('genre') || 'top', url.searchParams.get('page'), clean(url.searchParams.get('q'), 80), regionOf(req)));
    if (url.pathname === '/api/episodes') return json(res, 200, await fetchEpisodes(url.searchParams.get('feed') || ''));
    if (url.pathname === '/api/youtube') return json(res, 200, await searchYouTube(clean(url.searchParams.get('q'), 100), { region: regionOf(req), hl: langOf(req) || COUNTRY_LANG[regionOf(req)] || '' }, clientIp(req)));
    if (url.pathname === '/api/movieshelves') return json(res, 200, catalog.movieShelves());
    if (url.pathname === '/api/movies') {
      const shelf = await catalog.movieShelf(url.searchParams.get('shelf') || 'popular', url.searchParams.get('page'), clean(url.searchParams.get('q'), 80), langOf(req) || COUNTRY_LANG[regionOf(req)] || 'en');
      return json(res, 200, { ...shelf, movies: shelf.movies.filter((x) => !hiddenMovies.has(x.id)) });
    }
    if (url.pathname === '/api/movie') {
      if (hiddenMovies.has(String(url.searchParams.get('id')))) return json(res, 404, { error: 'This film isn’t available on Huddle.' });
      return json(res, 200, await catalog.movieDetails(url.searchParams.get('id')));
    }
    if (url.pathname === '/api/sportshelves') return json(res, 200, sports.shelves(regionOf(req)));
    if (url.pathname === '/api/sports') return json(res, 200, await sports.shelf(url.searchParams.get('shelf') || 'today', regionOf(req)));
    if (url.pathname === '/api/vimeoshelves') return json(res, 200, await catalog.vimeoShelves());
    if (url.pathname === '/api/vimeo') return json(res, 200, await catalog.vimeoShelf(url.searchParams.get('shelf'), url.searchParams.get('page'), clean(url.searchParams.get('q'), 80)));
    if (url.pathname === '/api/liveshelves') return json(res, 200, catalog.liveShelves());
    if (url.pathname === '/api/live') return json(res, 200, await catalog.liveShelf(url.searchParams.get('shelf') || 'top'));
    if (url.pathname === '/api/ytshelves') return json(res, 200, process.env.YOUTUBE_API_KEY ? Object.entries(YT_SHELVES).map(([key, s]) => ({ key, name: s.name })) : []);
    if (url.pathname === '/api/ytbrowse') {
      const s = YT_SHELVES[url.searchParams.get('shelf')];
      if (!s) return json(res, 404, { error: 'unknown shelf' });
      const within = clean(url.searchParams.get('q'), 80); // search inside this category
      const region = regionOf(req), hl = langOf(req) || COUNTRY_LANG[region] || 'en';
      const base = (!s.lang && YT_LOCAL[hl] && YT_LOCAL[hl][url.searchParams.get('shelf')]) || s.q; // Spanish rows keep their own search
      // "See all" stops after YT_MAX_PAGES pages (50 videos each) to save the daily YouTube searches.
      // The page id sent back is "<page number>~<YouTube's token>".
      const m = /^([1-9])~([A-Za-z0-9_-]{1,64})$/.exec(url.searchParams.get('page') || '');
      const pageNo = m ? Number(m[1]) : 1;
      const page = await searchYouTubePage(within ? within + ' ' + base : base, { live: !!s.live, long: !!s.long, short: !!s.short, strict: !!s.strict, lang: s.lang || '', title: s.title || null, region, hl }, m ? m[2] : '', clientIp(req));
      const next = page.next && pageNo < YT_MAX_PAGES ? (pageNo + 1) + '~' + page.next : null;
      return json(res, 200, { name: s.name, videos: page.videos, next });
    }
    if (url.pathname === '/.well-known/assetlinks.json') return json(res, 200, assetLinks());
    if (url.pathname === '/privacy') { url.pathname = '/privacy.html'; return serveStatic(req, res, url); }
    if (url.pathname === '/healthz') return json(res, 200, { ok: true, rooms: rooms.size });
    if (req.method === 'GET' && url.pathname === '/' && url.searchParams.get('i')) return serveInvite(req, res, url);
    if (req.method === 'GET') return serveStatic(req, res, url);
    res.writeHead(405); res.end();
  } catch (e) {
    if (!e.status) console.error(e);
    if (!res.headersSent) json(res, e.status || 502, { error: e.message || 'Something went wrong' });
  }
});

open().then((db) => {
  accounts = createAccounts(db);
  store = db;
  push.init(db).catch((e) => console.error('push keys:', e.message));
  db.all('SELECT id FROM hidden_movies').then((rows) => rows.forEach((r) => hiddenMovies.add(r.id))).catch((e) => console.error('hidden movies:', e.message));
  server.listen(PORT, () => console.log('Huddle running on http://localhost:' + PORT + ' (database: ' + db.kind + ')'));
}).catch((e) => {
  console.error('Could not open the database:', e.message);
  process.exit(1);
});
