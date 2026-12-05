/* Huddle — client */
(() => {
'use strict';

/* =========================================================================
   Helpers
   ========================================================================= */
const $ = (id) => document.getElementById(id);

function el(tag, props, ...kids) {
  const n = document.createElement(tag);
  if (props) for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k === 'class') n.className = v;
    else if (k === 'text') n.textContent = v;
    else if (k === 'html') n.innerHTML = v; // only ever used with our own static SVG strings
    else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else n.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat()) if (kid != null) n.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
  return n;
}

const safeImg = (u) => (typeof u === 'string' && /^https:\/\//i.test(u) ? u : '');
const cssUrl = (u) => (safeImg(u) ? 'url("' + u.replace(/["\\\n]/g, '') + '")' : 'none');

function img(src, cls) {
  const i = el('img', { class: cls || null, alt: '', loading: 'lazy', decoding: 'async' });
  if (safeImg(src)) i.src = src;
  return i;
}

function fmt(s) {
  if (!Number.isFinite(s) || s < 0) return '0:00';
  s = Math.floor(s);
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60;
  return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(x).padStart(2, '0');
}
function clock(t) { return new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }); }
function niceDuration(d) {
  if (!d) return '';
  let s = /^\d+$/.test(d) ? Number(d) : d.split(':').reduce((a, b) => a * 60 + Number(b), 0);
  if (!Number.isFinite(s) || s <= 0) return '';
  const h = Math.floor(s / 3600), m = Math.round((s % 3600) / 60);
  return h ? h + ' hr ' + (m ? m + ' min' : '') : m + ' min';
}
function niceDate(d) {
  const t = Date.parse(d);
  if (!t) return '';
  return new Date(t).toLocaleDateString([], { month: 'short', day: 'numeric', year: new Date(t).getFullYear() === new Date().getFullYear() ? undefined : 'numeric' });
}

let toastTimer;
function toast(msg) {
  const t = $('toast');
  t.textContent = msg; t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, 2600);
}

const store = {
  get(k) { try { return localStorage.getItem(k); } catch (_) { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch (_) { /* private mode */ } },
};

// Where content should come from: the phone's own region.
const REGION_KEY = 'huddle.region';
// Where the phone is, from its time zone (no location permission, nothing sent anywhere).
const TZ_COUNTRY = {
  'America/Bogota': 'CO', 'America/Mexico_City': 'MX', 'America/Monterrey': 'MX', 'America/Merida': 'MX', 'America/Cancun': 'MX', 'America/Tijuana': 'MX',
  'America/Chihuahua': 'MX', 'America/Mazatlan': 'MX', 'America/Hermosillo': 'MX', 'America/Lima': 'PE', 'America/Santiago': 'CL', 'America/Caracas': 'VE',
  'America/Guayaquil': 'EC', 'America/Santo_Domingo': 'DO', 'America/Puerto_Rico': 'PR', 'America/Guatemala': 'GT', 'America/El_Salvador': 'SV',
  'America/Tegucigalpa': 'HN', 'America/Managua': 'NI', 'America/Costa_Rica': 'CR', 'America/Panama': 'PA', 'America/Havana': 'CU', 'America/La_Paz': 'BO',
  'America/Asuncion': 'PY', 'America/Montevideo': 'UY', 'America/Sao_Paulo': 'BR', 'America/Fortaleza': 'BR', 'America/Recife': 'BR', 'America/Bahia': 'BR',
  'America/Manaus': 'BR', 'America/Belem': 'BR', 'America/Toronto': 'CA', 'America/Vancouver': 'CA', 'America/Edmonton': 'CA', 'America/Winnipeg': 'CA',
  'America/Halifax': 'CA', 'America/Regina': 'CA', 'America/St_Johns': 'CA', 'Europe/Madrid': 'ES', 'Atlantic/Canary': 'ES', 'Europe/Lisbon': 'PT',
  'Europe/London': 'GB', 'Europe/Dublin': 'IE', 'Europe/Paris': 'FR', 'Europe/Brussels': 'BE', 'Europe/Berlin': 'DE', 'Europe/Vienna': 'AT',
  'Europe/Zurich': 'CH', 'Europe/Rome': 'IT', 'Europe/Amsterdam': 'NL', 'Europe/Stockholm': 'SE', 'Europe/Warsaw': 'PL', 'Europe/Istanbul': 'TR',
  'Asia/Riyadh': 'SA', 'Asia/Dubai': 'AE', 'Africa/Cairo': 'EG', 'Africa/Casablanca': 'MA', 'Africa/Lagos': 'NG', 'Africa/Johannesburg': 'ZA',
  'Asia/Kolkata': 'IN', 'Asia/Calcutta': 'IN', 'Asia/Karachi': 'PK', 'Asia/Jakarta': 'ID', 'Asia/Kuala_Lumpur': 'MY', 'Asia/Manila': 'PH',
  'Asia/Tokyo': 'JP', 'Asia/Seoul': 'KR', 'Pacific/Auckland': 'NZ',
};
function detectRegion() {
  let tz = '';
  try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (_) { /* old browsers */ }
  if (TZ_COUNTRY[tz]) return TZ_COUNTRY[tz];
  if (/^Australia\//.test(tz)) return 'AU';
  if (/^America\/Argentina\//.test(tz) || tz === 'America/Buenos_Aires') return 'AR';
  if (/^(America\/(New_York|Chicago|Denver|Los_Angeles|Phoenix|Anchorage|Detroit|Boise|Indiana\/|Kentucky\/|North_Dakota\/)|Pacific\/Honolulu)/.test(tz)) {
    // In the US, a phone set to another US-region language (e.g. es-US) still means the US
    return 'US';
  }
  for (const l of navigator.languages || [navigator.language || '']) {
    const m = /^[a-z]{2,3}-([A-Z]{2})\b/i.exec(l);
    if (m) return m[1].toUpperCase();
  }
  return 'US';
}
// Content always follows where the phone is (picking another country used up YouTube searches).
try { localStorage.removeItem(REGION_KEY); } catch (_) { /* ignore */ }
const contentRegion = () => detectRegion();
const contentLang = () => String(navigator.language || 'en').slice(0, 2).toLowerCase();

async function getJSON(url) {
  const headers = { 'X-Region': contentRegion(), 'X-Lang': contentLang() };
  const r = await fetch(url, url.startsWith('/') ? { headers } : undefined);
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || 'Something went wrong');
  return j;
}

const ICON = {
  play: '<svg width="30" height="30" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 4.5v15a1 1 0 0 0 1.5.86l12-7.5a1 1 0 0 0 0-1.72l-12-7.5A1 1 0 0 0 7 4.5z"/></svg>',
  pause: '<svg width="30" height="30" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="4" width="4" height="16" rx="1.2"/><rect x="14" y="4" width="4" height="16" rx="1.2"/></svg>',
  mic: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10v2a7 7 0 0 0 14 0v-2M12 19v4"/></svg>',
  micOff: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M1 1l22 22M9 9v3a3 3 0 0 0 5.1 2.1M15 9.3V4a3 3 0 0 0-5.9-.6M17 16.9A7 7 0 0 1 5 12v-2m14 0v2c0 .8-.1 1.5-.4 2.2M12 19v4"/></svg>',
  cam: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M23 7l-7 5 7 5V7z"/><rect x="1" y="5" width="15" height="14" rx="2"/></svg>',
  camOff: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M16 16v1a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h2m5.7 0H14a2 2 0 0 1 2 2v3.3l1 1L23 7v10M1 1l22 22"/></svg>',
  flag: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 22V4c4-2 7 2 11 0s5 0 5 0v10s-1-2-5 0-7-2-11 0"/></svg>',
  micSmall: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" aria-hidden="true"><path d="M1 1l22 22M9 9v3a3 3 0 0 0 5.1 2.1M15 9.3V4a3 3 0 0 0-5.9-.6M17 16.9A7 7 0 0 1 5 12v-2m14 0v2c0 .8-.1 1.5-.4 2.2M12 19v4"/></svg>',
  prev: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" aria-hidden="true"><path d="M15 18l-6-6 6-6"/></svg>',
  next: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" aria-hidden="true"><path d="M9 18l6-6-6-6"/></svg>',
  music: '<svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>',
};

/* =========================================================================
   State
   ========================================================================= */
const S = {
  room: '', name: '', me: null, token: null, color: '#ff5e3a',
  peers: new Map(),
  state: null,
  queue: [],
  offset: 0,
  config: { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }], youtubeSearch: false, maxPeers: 4 },
  es: null,
  screen: 'screenHome',
  searchKind: 'podcasts',
  muted: false, ptt: false, talking: false, cam: false,
  user: null, favs: new Set(), donateUrl: '', googleClientId: '',
  avatar: '', // guest's chosen character
  duck: true, volume: 0.8,
};
const serverNow = () => Date.now() + S.offset;

/* =========================================================================
   Welcome screen
   ========================================================================= */
function randomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let s = '';
  for (const b of crypto.getRandomValues(new Uint8Array(6))) s += chars[b % chars.length];
  return s;
}

const urlRoom = (new URLSearchParams(location.search).get('r') || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12);
$('roomInput').value = urlRoom;

/* =========================================================================
   Accounts: sign up, log in, or join as a guest
   ========================================================================= */
const FIELDS = {
  name: { label: 'Display name', attrs: { maxlength: 24, autocomplete: 'nickname', placeholder: 'e.g. Daniel' } },
  username: { label: 'Username', attrs: { maxlength: 20, autocomplete: 'username', autocapitalize: 'none', spellcheck: 'false', placeholder: 'letters, numbers or _' } },
  email: { label: 'Email', attrs: { type: 'email', maxlength: 200, autocomplete: 'email', inputmode: 'email', placeholder: 'you@example.com' } },
  login: { label: 'Username or email', attrs: { maxlength: 200, autocomplete: 'username', autocapitalize: 'none', spellcheck: 'false' } },
  password: { label: 'Password', attrs: { type: 'password', maxlength: 200 } },
};
const MODE_FIELDS = { signup: ['name', 'username', 'email', 'password'], login: ['login', 'password'], guest: ['name'] };

function renderAuthFields(box, mode, prefix) {
  box.replaceChildren(...MODE_FIELDS[mode].map((f) => {
    const attrs = Object.assign({ id: prefix + f, name: f }, FIELDS[f].attrs);
    if (f === 'password') {
      attrs.autocomplete = mode === 'signup' ? 'new-password' : 'current-password';
      if (mode === 'signup') attrs.placeholder = 'At least 8 characters';
    }
    const input = el('input', attrs);
    if (f === 'name' && mode === 'guest') input.value = store.get('lr.name') || '';
    return el('label', { class: 'field' }, el('span', { text: FIELDS[f].label }), input);
  }));
  if (mode !== 'guest' && S.googleClientId) box.prepend(googleRow(prefix, mode));
  if (mode !== 'login') box.append(el('div', { class: 'field' }, el('span', { text: 'Pick your character' }), charPicker(prefix, store.get('lr.avatar') || 'huddy')));
  if (mode === 'login') box.append(el('button', { type: 'button', class: 'link-btn forgot', text: 'Forgot password?', onclick: openForgot }));
}

// ---- "Continue with Google" (shown only when the server has GOOGLE_CLIENT_ID) ----
let gisLoading = null;
function loadGoogle() {
  if (window.google && window.google.accounts && window.google.accounts.id) return Promise.resolve();
  if (!gisLoading) {
    gisLoading = new Promise((resolve, reject) => {
      const sc = document.createElement('script');
      sc.src = 'https://accounts.google.com/gsi/client'; sc.async = true;
      sc.onload = () => resolve(); sc.onerror = () => { gisLoading = null; reject(new Error('Google sign-in couldn’t load')); };
      document.head.append(sc);
    }).then(() => {
      window.google.accounts.id.initialize({ client_id: S.googleClientId, callback: onGoogleCredential, ux_mode: 'popup', auto_select: false, cancel_on_tap_outside: true });
    });
  }
  return gisLoading;
}
let googlePrefix = 'lobby-';
async function onGoogleCredential(resp) {
  const errEl = googlePrefix === 'you-' ? $('youAuthError') : $('lobbyError');
  errEl.hidden = true;
  try {
    const chars = $(googlePrefix + 'chars');
    const { user } = await postJSON('/api/auth/google', { credential: resp && resp.credential, avatar: chars ? chars.dataset.value : '' });
    setUser(user);
    toast('Signed in as ' + user.name);
  } catch (ex) { errEl.textContent = ex.message; errEl.hidden = false; }
}
function googleRow(prefix, mode) {
  const slot = el('div', { class: 'google-btn', 'data-noi18n': '' });
  const row = el('div', { class: 'google-row' }, slot, el('p', { class: 'or-line', text: 'or' }));
  loadGoogle().then(() => {
    if (!slot.isConnected) return;
    slot.addEventListener('click', () => { googlePrefix = prefix; }, true);
    slot.addEventListener('pointerdown', () => { googlePrefix = prefix; }, true);
    window.google.accounts.id.renderButton(slot, {
      type: 'standard', theme: 'outline', size: 'large', shape: 'pill',
      text: mode === 'signup' ? 'signup_with' : 'continue_with',
      width: Math.min(400, Math.max(240, Math.round(slot.getBoundingClientRect().width) || 300)),
      locale: window.HuddleI18n.lang,
    });
  }).catch(() => { row.hidden = true; });
  return row;
}

// ---- Forgot password: email a link, then choose a new password from it ----
function openForgot() {
  $('forgotSub').textContent = 'Type the email you signed up with and we’ll send you a link to choose a new one.';
  $('forgotField').hidden = false; $('forgotSend').hidden = false; $('forgotError').hidden = true;
  $('forgotSheet').hidden = false;
  $('forgotEmail').focus();
}
document.querySelectorAll('[data-close-forgot]').forEach((b) => b.addEventListener('click', () => { $('forgotSheet').hidden = true; }));
$('forgotForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const email = $('forgotEmail').value.trim();
  if (!email) return;
  try {
    await postJSON('/api/auth/forgot', { email });
    $('forgotSub').textContent = 'If ' + email + ' has a Huddle account, a link is on its way. It works for 30 minutes. Check your spam folder too.';
    $('forgotField').hidden = true; $('forgotSend').hidden = true;
  } catch (ex) { $('forgotError').textContent = ex.message; $('forgotError').hidden = false; }
});

const resetToken = new URLSearchParams(location.search).get('reset');
if (resetToken) {
  history.replaceState(null, '', '/'); // keep the one-time link out of history
  $('resetSheet').hidden = false;
}
$('resetCancel').addEventListener('click', () => { $('resetSheet').hidden = true; });
$('resetForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const a = $('resetPass').value, b = $('resetPass2').value, err = $('resetError');
  err.hidden = true;
  if (a !== b) { err.textContent = 'Those passwords don’t match.'; err.hidden = false; return; }
  try {
    await postJSON('/api/auth/reset', { token: resetToken, password: a });
    $('resetSheet').hidden = true;
    toast('Password changed. Log in with your new one.');
    const login = document.querySelector('#authSeg [data-mode="login"]');
    if (login) login.click();
  } catch (ex) { err.textContent = ex.message; err.hidden = false; }
});

// A row of characters to choose from; the picked key is kept on the grid element.
function charPicker(id, current) {
  const grid = el('div', { class: 'char-grid', id: id + 'chars', role: 'radiogroup', 'aria-label': 'Characters' });
  grid.dataset.value = current;
  for (const c of window.HuddleCharacters.list) {
    const b = el('button', { type: 'button', class: 'char-opt', role: 'radio', 'aria-pressed': String(c.key === current), 'aria-checked': String(c.key === current), 'aria-label': c.name },
      el('span', { class: 'char-face', html: window.HuddleCharacters.svg(c.key) }), el('span', { text: c.name }));
    b.addEventListener('click', () => {
      grid.dataset.value = c.key;
      grid.querySelectorAll('.char-opt').forEach((x) => { const on = x === b; x.setAttribute('aria-pressed', on); x.setAttribute('aria-checked', on); });
    });
    grid.append(b);
  }
  return grid;
}
function readAuth(mode, prefix) {
  const out = {};
  for (const f of MODE_FIELDS[mode]) out[f] = $(prefix + f).value;
  const chars = $(prefix + 'chars');
  if (chars) out.avatar = chars.dataset.value;
  return out;
}
function segSelect(selector, mode) {
  document.querySelectorAll(selector + ' .seg-btn').forEach((b) => {
    const on = b.dataset.mode === mode;
    b.classList.toggle('active', on); b.setAttribute('aria-selected', on);
  });
}
async function postJSON(url, body, method) {
  const r = await fetch(url, { method: method || 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || 'Something went wrong');
  return j;
}

let lobbyMode = 'guest';
function setLobbyMode(mode) {
  lobbyMode = mode;
  segSelect('#authSeg', mode);
  renderAuthFields($('authFields'), mode, 'lobby-');
  $('joinBtn').textContent = mode === 'signup' ? 'Create account & start' : mode === 'login' ? 'Log in & start' : (urlRoom ? 'Join room ' + urlRoom : 'Join a friend’s room');
  // Guests can only join a room a friend with an account is already in.
  $('roomInput').placeholder = mode === 'guest' ? 'Room code from your friend' : 'Leave blank to start a new room';
  $('lobbyError').hidden = true;
}
document.querySelectorAll('#authSeg .seg-btn').forEach((b) => b.addEventListener('click', () => setLobbyMode(b.dataset.mode)));

function renderLobby() {
  const u = S.user;
  $('welcomeBack').hidden = !u; $('authSeg').hidden = !!u; $('lobbyLogout').hidden = !u;
  if (u) {
    $('welcomeBack').replaceChildren(avatar(u), el('div', null, el('strong', { text: 'Welcome back, ' + u.name }), el('span', { class: 'muted', text: '@' + u.username })));
    $('authFields').replaceChildren();
    $('joinBtn').textContent = urlRoom ? 'Join room ' + urlRoom : 'Start listening';
  } else {
    setLobbyMode(lobbyMode);
  }
}

// Google-only accounts have no password: they confirm deletion by typing DELETE instead.
function applyAccountKind() {
  const noPw = !!(S.user && S.user.hasPassword === false);
  const lab = $('delPassword').closest('label').querySelector('span');
  lab.textContent = noPw ? 'Type DELETE to confirm' : 'Type your password to confirm';
  $('delPassword').type = noPw ? 'text' : 'password';
  $('delPassword').autocomplete = noPw ? 'off' : 'current-password';
  $('pwForm').closest('details').hidden = noPw;
}

function setUser(u) {
  const was = S.user && S.user.id;
  S.user = u || null;
  applyAccountKind();
  if (S.user && S.user.id !== was && S.pushKey && alertsOn() && 'Notification' in window && Notification.permission === 'granted') enablePush();
  S.favs = new Set();
  if (S.user) getJSON('/api/favorites').then((f) => { S.favs = new Set(f.map((x) => x.feed)); }).catch(() => {});
  if (S.user) checkFriends();
  if (!$('lobby').hidden) renderLobby();
  if (S.screen === 'screenYou') renderYou();
}

// Donate buttons everywhere point at DONATE_URL (set on the server)
function applyDonate() {
  document.querySelectorAll('.donate, .donate-card').forEach((a) => {
    if (S.donateUrl) { a.href = S.donateUrl; a.onclick = null; return; }
    a.removeAttribute('href'); a.setAttribute('role', 'button'); a.tabIndex = 0;
    a.onclick = (e) => { e.preventDefault(); toast('Donations are opening soon. Thank you!'); };
  });
}

renderLobby();
applyDonate();
{
  const notice = new URLSearchParams(location.search).get('notice');
  const NOTICES = { closed: 'The owner closed that room.', kicked: 'You were removed from the room.' };
  if (NOTICES[notice]) { $('lobbyError').textContent = NOTICES[notice]; $('lobbyError').hidden = false; history.replaceState(null, '', '/'); }
}
getJSON('/api/me').then((d) => {
  S.donateUrl = d.donateUrl || ''; applyDonate();
  S.googleClientId = /^[0-9]+-[a-z0-9]+\.apps\.googleusercontent\.com$/.test(d.googleClientId || '') ? d.googleClientId : '';
  S.pushKey = /^[A-Za-z0-9_-]{80,100}$/.test(d.pushKey || '') ? d.pushKey : '';
  setUser(d.user); // also re-sends this phone's alert subscription, so it stays current
  if (S.googleClientId && !S.user && S.screen === 'screenYou') setYouMode(youMode);
}).catch(() => {});

$('lobbyLogout').addEventListener('click', async () => {
  await disablePush();
  await postJSON('/api/auth/logout').catch(() => {});
  setUser(null);
});

// Language pickers (welcome screen and Settings)
document.querySelectorAll('.language-select').forEach((sel) => {
  const i18n = window.HuddleI18n;
  for (const [code, name] of Object.entries(i18n.languages)) sel.append(el('option', { value: code, text: name }));
  sel.value = i18n.lang;
  sel.addEventListener('change', () => {
    i18n.setLang(sel.value);
    document.querySelectorAll('.language-select').forEach((x) => { x.value = sel.value; });
  });
});

// "Content from": shown, not picked. It is the country the phone is in.
function renderRegionAuto() {
  let names = null;
  try { names = new Intl.DisplayNames([window.HuddleI18n.lang, 'en'], { type: 'region' }); } catch (_) { /* old browsers */ }
  const cc = contentRegion();
  document.querySelectorAll('.region-auto').forEach((x) => { x.textContent = names ? names.of(cc) : cc; });
}
renderRegionAuto();
document.querySelectorAll('.language-select').forEach((x) => x.addEventListener('change', () => setTimeout(renderRegionAuto, 0)));

// The country and language button at the top of Home
function renderPrefPill() {
  let names = null;
  try { names = new Intl.DisplayNames([window.HuddleI18n.lang, 'en'], { type: 'region' }); } catch (_) { /* old browsers */ }
  const cc = contentRegion();
  $('prefPillText').textContent = (names ? names.of(cc) : cc) + ' · ' + window.HuddleI18n.languages[window.HuddleI18n.lang];
}
$('prefPill').addEventListener('click', () => { $('prefSheet').hidden = false; });
document.querySelectorAll('[data-close-pref]').forEach((b) => b.addEventListener('click', () => { $('prefSheet').hidden = true; }));
document.querySelectorAll('.language-select').forEach((x) => x.addEventListener('change', () => setTimeout(renderPrefPill, 0)));
renderPrefPill();

// Welcome-screen background: a mix of everything Huddle plays (podcasts, movies, YouTube, sports).
async function refreshLobbyArt() {
  const pick = (url, map) => getJSON(url).then(map).catch(() => []);
  const [pods, movies, videos, games] = await Promise.all([
    pick('/api/browse?genre=top', (d) => d.shows.map((x) => x.art)),
    pick('/api/movies?shelf=popular', (d) => d.movies.map((x) => x.poster)),
    pick('/api/ytbrowse?shelf=anime', (d) => d.videos.map((x) => x.thumb)),
    pick('/api/sports?shelf=today', (d) => d.games.flatMap((g) => [g.home.logo, g.away.logo])),
  ]);
  const lists = [pods, movies, videos, [...new Set(games)]].map((l) => l.filter(safeImg));
  const kinds = ['', 'poster', 'video', 'logo'];
  const tiles = [];
  for (let i = 0; tiles.length < 24 && lists.some((l) => l.length > i); i++) {
    lists.forEach((l, k) => { if (l[i] && tiles.length < 24) tiles.push(el('div', { class: 'mo ' + kinds[k] }, img(l[i]))); });
  }
  if (tiles.length) $('lobbyArt').replaceChildren(...tiles);
}
refreshLobbyArt();

// "Add to home screen" help
let installEvent = null;
const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault(); installEvent = e;
  const hint = $('installHint');
  hint.replaceChildren(el('button', { class: 'btn small', text: 'Install the app', onclick: async () => { installEvent.prompt(); installEvent = null; hint.replaceChildren(); } }));
});
if (!standalone && /iphone|ipad|ipod/i.test(navigator.userAgent)) {
  $('installHint').textContent = 'Tip: tap Share, then “Add to Home Screen” to install Huddle as an app.';
}
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});

$('joinForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const err = $('lobbyError'), btn = $('joinBtn'), label = btn.textContent;
  err.hidden = true;
  unlockAudio(); // inside the tap, so phones allow sound later
  try {
    if (!S.user) {
      const v = readAuth(lobbyMode, 'lobby-');
      if (lobbyMode === 'guest') {
        const name = v.name.trim().slice(0, 24);
        if (!name) throw new Error('Please type a name.');
        if (!$('roomInput').value.trim()) throw new Error('Guests join a friend’s room. Type their room code, or sign up free to start your own.');
        store.set('lr.name', name);
        S.name = name;
        S.avatar = v.avatar || 'huddy';
        store.set('lr.avatar', S.avatar);
      } else {
        btn.disabled = true; btn.textContent = 'One sec…';
        setUser((await postJSON('/api/auth/' + lobbyMode, v)).user);
      }
    }
    if (S.user) S.name = S.user.name;
    S.room = ($('roomInput').value.trim().toUpperCase().replace(/[^A-Z0-9]/g, '') || randomCode()).slice(0, 12);
    history.replaceState({ base: true }, '', '?r=' + S.room);
    btn.disabled = true; btn.textContent = 'Connecting…';
    await startMic();
    connect();
  } catch (ex) {
    err.textContent = ex.message; err.hidden = false;
    btn.disabled = false; btn.textContent = label;
  }
});

/* =========================================================================
   Connection
   ========================================================================= */
function connect() {
  if (S.es) S.es.close();
  const es = new EventSource('/api/events?room=' + encodeURIComponent(S.room) + '&name=' + encodeURIComponent(S.name) + '&avatar=' + encodeURIComponent(S.avatar || store.get('lr.avatar') || ''));
  S.es = es;
  es.onmessage = (ev) => { let m; try { m = JSON.parse(ev.data); } catch (_) { return; } handle(m); };
  es.onerror = () => setSync('Reconnecting…', 'warn');
}

async function send(type, payload) {
  if (!S.me) return false;
  try {
    const r = await fetch('/api/send', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(Object.assign({ room: S.room, id: S.me, token: S.token, type }, payload)),
    });
    if (!r.ok && type !== 'signal') { const j = await r.json().catch(() => ({})); toast(j.error || 'That didn’t work'); }
    return r.ok;
  } catch (_) {
    if (type !== 'signal') toast('No connection');
    return false;
  }
}

function handle(m) {
  switch (m.type) {
    case 'blocked':
      S.es.close();
      $('lobbyError').textContent = 'You can’t join this room.';
      $('lobbyError').hidden = false;
      $('joinBtn').disabled = false;
      return;
    case 'needaccount':
      S.es.close();
      $('lobbyError').textContent = 'That room isn’t open yet. Ask a friend with an account to start it, or sign up free to start your own.';
      $('lobbyError').hidden = false;
      $('joinBtn').disabled = false;
      return;
    case 'full':
      S.es.close();
      $('lobbyError').textContent = 'That room is full (' + m.max + ' people max). Try another code.';
      $('lobbyError').hidden = false;
      $('joinBtn').disabled = false;
      renderLobby();
      $('lobbyError').hidden = false;
      return;
    case 'welcome': {
      S.me = m.you; S.token = m.token; S.color = m.color;
      S.offset = m.serverTime - Date.now();
      S.config = m.config || S.config;
      teardownAllPeers();
      S.peers.clear();
      for (const p of m.peers) S.peers.set(p.id, p);
      S.peers.set(S.me, { id: S.me, name: S.name, color: S.color, avatar: S.user ? S.user.avatar : S.avatar, muted: S.muted, cam: S.cam });
      S.queue = m.queue || [];
      $('log').replaceChildren();
      (m.log || []).forEach((e) => addEvent(e.text));
      enterRoom();
      applyState(m.state);
      renderQueue(); renderPeers();
      for (const p of m.peers) callPeer(p.id, true); // the newcomer calls everyone already here
      if (S.muted) send('mute', { on: true });
      if (S.cam) send('cam', { on: true });
      return;
    }
    case 'kicked':
    case 'closed':
      // removed by the owner: stop reconnecting and go back to the welcome screen
      S.es.close();
      location.href = '/?notice=' + m.type;
      return;
    case 'ping': S.offset = m.t - Date.now(); return;
    case 'join': S.peers.set(m.peer.id, m.peer); renderPeers(); greet(m.peer.id); toast(m.peer.name + ' joined'); return;
    case 'leave': S.peers.delete(m.id); closePeer(m.id); renderPeers(); return;
    case 'peer': S.peers.set(m.peer.id, m.peer); renderPeers(); return;
    case 'state': applyState(m.state); return;
    case 'queue': S.queue = m.queue || []; renderQueue(); return;
    case 'log': addEvent(m.entry.text); return;
    case 'chat': addChat(m); return;
    case 'signal': onSignal(m.from, m.data); return;
  }
}

let entered = false;
function enterRoom() {
  $('lobby').hidden = true; $('app').hidden = false;
  $('roomCode').textContent = S.room;
  document.title = 'Huddle · ' + S.room;
  if (!entered) { entered = true; loadHome(); }
}

// ---- Share sheet: a QR code to scan in person, plus the phone's own share menu ----
const share = { link: '', text: '' };

function setShareLink(link) {
  share.link = link;
  $('shareLink').textContent = link.replace(/^https?:\/\//, '');
  $('shareQr').innerHTML = window.HuddleQR ? window.HuddleQR.svg(link) : '';
}

function openShare(kind) {
  const room = kind === 'room' && S.room;
  share.link = room ? location.origin + '/?r=' + S.room : location.origin + '/';
  share.text = room ? 'Come watch with me on Huddle' : 'Watch and listen together with friends on Huddle';
  if (room) {
    // Ask for an invite link whose preview card shows who's inviting and what's playing.
    const asked = S.room;
    fetch('/api/send', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ room: S.room, id: S.me, token: S.token, type: 'invite' }),
    }).then((r) => (r.ok ? r.json() : null)).then((j) => {
      if (!j || !j.invite || asked !== S.room || $('shareSheet').hidden) return;
      share.text = j.title ? 'Come watch “' + j.title + '” with ' + j.inviter + ' on Huddle' : 'Come watch with ' + j.inviter + ' on Huddle';
      setShareLink(location.origin + '/?r=' + S.room + '&i=' + encodeURIComponent(j.invite));
    }).catch(() => {});
  }
  $('shareTitle').textContent = room ? 'Invite to room ' + S.room : 'Share Huddle';
  $('shareSub').textContent = room
    ? 'Friends can scan this with their phone camera to join your room.'
    : 'Point a phone camera at the code to open Huddle.';
  $('shareLink').textContent = share.link.replace(/^https?:\/\//, '');
  $('shareQr').innerHTML = window.HuddleQR ? window.HuddleQR.svg(share.link) : '';
  $('shareNative').hidden = !navigator.share;
  $('shareSheet').hidden = false;
}
function closeShare() { $('shareSheet').hidden = true; }

$('shareNative').addEventListener('click', async () => {
  try { await navigator.share({ title: 'Huddle', text: share.text, url: share.link }); closeShare(); }
  catch (_) { /* cancelled */ }
});
$('shareCopy').addEventListener('click', async () => {
  try { await navigator.clipboard.writeText(share.link); toast('Link copied'); }
  catch (_) { prompt('Copy this link:', share.link); }
});
document.querySelectorAll('[data-close-share]').forEach((b) => b.addEventListener('click', closeShare));
document.querySelectorAll('[data-share-app]').forEach((b) => b.addEventListener('click', () => openShare('app')));

function invite() { openShare('room'); }
$('inviteBtn').addEventListener('click', invite);
$('inviteBtn2').addEventListener('click', invite);
$('leaveBtn').addEventListener('click', () => { if (confirm('Leave this room?')) location.href = '/'; });

/* =========================================================================
   Navigation: tabs, full-screen pages, Android back button
   ========================================================================= */
document.querySelectorAll('.tab').forEach((t) => t.addEventListener('click', () => showScreen(t.dataset.screen)));

function showScreen(id) {
  S.screen = id;
  for (const s of ['screenHome', 'screenSearch', 'screenRoom', 'screenYou']) $(s).hidden = s !== id;
  if (id === 'screenYou') renderYou();
  document.querySelectorAll('.tab').forEach((t) => {
    const on = t.dataset.screen === id;
    t.classList.toggle('active', on);
    if (on) t.setAttribute('aria-current', 'page'); else t.removeAttribute('aria-current');
  });
  if (id === 'screenRoom') { $('roomBadge').hidden = true; $('chatDot').hidden = true; scrollLog(); }
  if (id === 'screenSearch' && !$('results').children.length) searchIntro();
  window.scrollTo(0, 0);
}

const overlays = []; // stack of open full-screen layers
const OVERLAY_IDS = { np: 'np', show: 'showPage', admin: 'adminPage', legal: 'legalPage' };
function openOverlay(name) {
  const node = $(OVERLAY_IDS[name]);
  node.classList.add('open'); node.setAttribute('aria-hidden', 'false');
  if (name === 'np') placeSplit();
  if (!overlays.includes(name)) { overlays.push(name); history.pushState({ overlay: name }, ''); }
  document.body.style.overflow = 'hidden';
}
function closeOverlay(name, fromPop) {
  const node = $(OVERLAY_IDS[name]);
  node.classList.remove('open'); node.setAttribute('aria-hidden', 'true');
  if (name === 'np') placeSplit();
  const i = overlays.lastIndexOf(name);
  if (i >= 0) { overlays.splice(i, 1); if (!fromPop) history.back(); }
  if (!overlays.length) document.body.style.overflow = '';
}
// ---- Split screen: on a wide screen (an opened foldable, a tablet) the player sits on one half
// and the faces and chat on the other. The same elements are moved, so nothing is duplicated.
const SPLIT = window.matchMedia('(min-width: 700px), (horizontal-viewport-segments: 2)');
const SWAP_KEY = 'huddle.swapSides';
function placeSplit() {
  const split = SPLIT.matches && $('np').classList.contains('open');
  const faces = $('npFaces'), chat = $('chatPane');
  if (split) {
    if (faces.parentNode !== $('npSideFaces')) $('npSideFaces').append(faces);
    if (chat.parentNode !== $('npSideChat')) { $('npSideChat').append(chat); chat.hidden = false; }
  } else {
    if (faces.parentNode !== $('npFaces_home')) $('npFaces_home').append(faces);
    if (chat.parentNode !== $('chatPane_home')) {
      $('chatPane_home').append(chat);
      chat.hidden = !document.querySelector('[data-pane="chatPane"]').classList.contains('active');
    }
  }
}
// placeholders that remember where the moved elements live on a phone
$('npFaces').before(el('span', { id: 'npFaces_home', class: 'slot' }));
$('npFaces_home').append($('npFaces'));
$('chatPane').before(el('span', { id: 'chatPane_home', class: 'slot' }));
$('chatPane_home').append($('chatPane'));
SPLIT.addEventListener('change', placeSplit);
try { $('np').classList.toggle('swap', localStorage.getItem(SWAP_KEY) === '1'); } catch (_) { /* ignore */ }
$('npSwap').addEventListener('click', () => {
  const on = $('np').classList.toggle('swap');
  try { localStorage.setItem(SWAP_KEY, on ? '1' : '0'); } catch (_) { /* ignore */ }
});

window.addEventListener('popstate', () => { const top = overlays[overlays.length - 1]; if (top) closeOverlay(top, true); });

$('miniOpen').addEventListener('click', () => openOverlay('np'));
$('npClose').addEventListener('click', () => closeOverlay('np'));
$('npRoom').addEventListener('click', () => { closeOverlay('np'); showScreen('screenRoom'); });
$('showBack').addEventListener('click', () => closeOverlay('show'));
document.querySelectorAll('[data-back]').forEach((b) => b.addEventListener('click', () => closeOverlay(b.dataset.back)));
document.querySelectorAll('[data-legal]').forEach((b) => b.addEventListener('click', () => openOverlay('legal')));

/* =========================================================================
   Home: categories, featured carousel, flip-page shelves
   ========================================================================= */
let genres = [];
let ytShelves = [];
let movieShelves = [];
let liveShelves = [];
let vimeoShelves = [];
let sportShelves = [];
let homeMode = 'podcasts';

async function loadHome() {
  try { genres = await getJSON('/api/genres'); } catch (_) { genres = []; }
  try { ytShelves = await getJSON('/api/ytshelves'); } catch (_) { ytShelves = []; }
  try { movieShelves = await getJSON('/api/movieshelves'); } catch (_) { movieShelves = []; }
  try { liveShelves = await getJSON('/api/liveshelves'); } catch (_) { liveShelves = []; }
  try { sportShelves = await getJSON('/api/sportshelves'); } catch (_) { sportShelves = []; }
  try { vimeoShelves = await getJSON('/api/vimeoshelves'); } catch (_) { vimeoShelves = []; }
  document.querySelector('#modeSeg [data-mode="live"]').hidden = !liveShelves.length; // Twitch is optional
  document.querySelector('#modeSeg [data-mode="vimeo"]').hidden = !vimeoShelves.length; // Vimeo is optional
  loadSpotlight();
  renderHome();
}

document.querySelectorAll('#modeSeg .seg-btn').forEach((b) => b.addEventListener('click', () => {
  homeMode = b.dataset.mode;
  document.querySelectorAll('#modeSeg .seg-btn').forEach((x) => { const on = x === b; x.classList.toggle('active', on); x.setAttribute('aria-selected', on); });
  renderHome();
}));

// What each Home tab shows: its category chips, its rows, and a full category grid.
// Each tab's fetch(key, page) returns one page of tiles plus the next page's id (null at the end).
const MODES = {
  podcasts: {
    wide: false,
    chips: () => genres.filter((g) => g.key !== 'top'),
    fetch: (key, page, q) => getJSON('/api/browse?genre=' + key + pageParam(page) + qParam(q)).then((d) => ({ tiles: d.shows.map(showTile), next: d.next || null })),
    rows: () => genres,
  },
  youtube: {
    wide: true,
    chips: () => ytShelves.filter((y) => y.key !== 'shorts'),
    fetch: (key, page, q) => getJSON('/api/ytbrowse?shelf=' + key + pageParam(page) + qParam(q)).then((d) => ({ tiles: d.videos.map(videoTile), next: d.next || null })),
    rows: () => ytShelves.filter((y) => y.key !== 'shorts'),
    empty: 'YouTube rows (live streams, video podcasts and categories) appear once a YouTube key is added to the server. Until then, paste any YouTube link above.',
  },
  // Vimeo: many categories, so they sit in a drop-down instead of a row of chips.
  vimeo: {
    wide: true,
    dropdown: true,
    chips: () => vimeoShelves.filter((v) => v.key !== 'staffpicks'),
    fetch: (key, page, q) => getJSON('/api/vimeo?shelf=' + key + pageParam(page) + qParam(q)).then((d) => ({ tiles: d.videos.map(vimeoTile), next: d.next || null })),
    rows: () => vimeoShelves.slice(0, 6),
    empty: 'Vimeo shows up here once it’s connected to Huddle (it’s free; see the README).',
  },
  movies: {
    wide: true,
    chips: () => movieShelves.filter((m) => m.key !== 'popular'),
    fetch: (key, page, q) => getJSON('/api/movies?shelf=' + key + pageParam(page) + qParam(q)).then((d) => ({ tiles: d.movies.map(movieTile), next: d.next || null })),
    rows: () => movieShelves,
    empty: 'Movies couldn’t load right now. Try again in a minute.',
  },
  sports: {
    wide: true,
    chips: () => sportShelves.filter((l) => l.key !== 'today'),
    fetch: (key, page, q) => getJSON('/api/sports?shelf=' + key).then((d) => ({ tiles: d.games.filter((g) => gameMatches(g, q)).map(gameTile), next: null })),
    rows: () => sportShelves,
    empty: 'Scores couldn’t load right now. Try again in a minute.',
  },
  live: {
    wide: true,
    chips: () => liveShelves.filter((l) => l.key !== 'top'),
    fetch: (key, page, q) => getJSON('/api/live?shelf=' + key).then((d) => ({ tiles: d.streams.filter((x) => !q || (x.name + ' ' + x.title).toLowerCase().includes(q.toLowerCase())).map(liveTile), next: null })),
    rows: () => liveShelves,
    empty: 'Live streamers show up here once Twitch is connected to Huddle (it’s free; see the README). Until then, you can watch YouTube live streams by pasting their link in the YouTube tab.',
  },
};
const pageParam = (page) => (page ? '&page=' + encodeURIComponent(page) : '');
const qParam = (q) => (q ? '&q=' + encodeURIComponent(q) : '');
const gameMatches = (g, q) => !q || [g.home.full, g.away.full, g.home.abbr, g.away.abbr].join(' ').toLowerCase().includes(q.toLowerCase());

function renderHome() {
  catRun++; // stop any category grid that's still loading
  const mode = MODES[homeMode];
  $('catView').hidden = true; $('homeMain').hidden = false;
  $('spotlight').hidden = homeMode !== 'podcasts' || !spotCount;
  $('ytForm').hidden = homeMode !== 'podcasts';
  $('ytSearchForm').hidden = homeMode !== 'youtube';
  $('homeMain').prepend(homeMode === 'youtube' ? $('ytSearchForm') : $('spotlight'));
  if (homeMode !== 'youtube') $('spotlight').after($('ytForm'));
  renderCats();
  $('catBack').hidden = !!mode.grid;
  if (mode.grid) {
    if (!ytShelves.length) { $('browse').replaceChildren(el('p', { class: 'empty', text: mode.empty })); return; }
    showCategory({ key: 'shorts', name: 'Shorts' });
    return;
  }
  const rows = mode.rows();
  $('browse').replaceChildren(...(rows.length
    ? rows.map((r) => makeShelf({ title: r.name, wide: mode.wide, live: homeMode === 'live' || r.key === 'live' || r.key === 'today', load: () => mode.fetch(r.key).then((x) => x.tiles), more: () => openCategory(r) }))
    : [el('p', { class: 'empty', text: mode.empty || 'Nothing here yet.' })]));
  window.scrollTo(0, 0);
}

function renderCats() {
  const cats = $('cats');
  const chips = [{ key: '', name: 'For you' }].concat(MODES[homeMode].chips());
  if (MODES[homeMode].dropdown) {
    // A drop-down (the phone's own picker) for tabs with lots of categories
    cats.hidden = chips.length < 2;
    const sel = el('select', { class: 'cat-select', 'aria-label': 'Pick a category' },
      ...chips.map((c) => el('option', { value: c.key, text: c.key ? c.name : 'All categories' })));
    sel.addEventListener('change', () => {
      const c = chips.find((x) => x.key === sel.value);
      if (!c || !c.key) closeCategory(); else showCategory(c);
    });
    cats.replaceChildren(sel);
    return;
  }
  cats.hidden = chips.length < 2;
  cats.scrollLeft = 0;
  cats.replaceChildren(...chips.map((c) => el('button', {
    class: 'cat' + (c.key === '' ? ' active' : ''), text: (c.key === 'live' ? '● ' : '') + c.name, 'data-key': c.key,
    onclick: (e) => pickCategory(c, e.currentTarget),
  })));
}

function pickCategory(c, btn) {
  document.querySelectorAll('.cat').forEach((b) => b.classList.toggle('active', b === btn));
  btn.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
  if (!c.key) { closeCategory(); return; }
  showCategory(c);
}

// "See all" on a row: the same full page as its category chip.
function openCategory(c) {
  const chip = [...document.querySelectorAll('.cat')].find((b) => b.dataset.key === c.key);
  document.querySelectorAll('.cat').forEach((b) => b.classList.toggle('active', b === chip));
  if (chip) chip.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
  showCategory(c);
}

function closeCategory() {
  catRun++;
  $('catView').hidden = true; $('homeMain').hidden = false;
  document.querySelectorAll('.cat').forEach((b) => b.classList.toggle('active', b.dataset.key === ''));
}
$('catSearch').addEventListener('submit', (e) => {
  e.preventDefault();
  $('catQuery').blur();
  if (catCurrent) showCategory(catCurrent, $('catQuery').value.trim().slice(0, 80));
});
$('catBack').addEventListener('click', () => { closeCategory(); window.scrollTo(0, 0); });

// A grid of big covers that keeps loading the next page as you scroll down.
let catRun = 0;
let catCurrent = null;
async function showCategory(c, query) {
  const run = ++catRun;
  catCurrent = c;
  if (!query) $('catQuery').value = '';
  $('catQuery').placeholder = 'Search in ' + c.name;
  const mode = MODES[homeMode];
  $('homeMain').hidden = true; $('catView').hidden = false;
  $('catTitle').textContent = query ? '“' + query + '” in ' + c.name : c.name;
  const grid = $('catGrid');
  grid.className = 'grid-tiles' + (mode.wide ? ' wide' : '');
  grid.replaceChildren(...skeletons(6, mode.wide));
  window.scrollTo(0, 0);
  const sentinel = el('div', { class: 'grid-more', 'aria-hidden': 'true' });
  let next = null, busy = false, first = true;
  const io = 'IntersectionObserver' in window
    ? new IntersectionObserver((es) => { if (es.some((x) => x.isIntersecting)) more(); }, { rootMargin: '600px' }) : null;
  async function more() {
    if (busy || run !== catRun || (!first && !next)) return;
    busy = true;
    try {
      const page = await mode.fetch(c.key, first ? null : next, query || '');
      if (run !== catRun) return;
      if (first) grid.replaceChildren(...(page.tiles.length ? page.tiles : [el('p', { class: 'empty', text: query ? 'Nothing found for “' + query + '” here. Try another word.' : 'Nothing here right now.' })]));
      else grid.append(...page.tiles);
      first = false; next = page.next;
      sentinel.remove();
      if (next) { grid.after(sentinel); if (io) { io.disconnect(); io.observe(sentinel); } }
      else if (io) io.disconnect();
    } catch (e) {
      if (run === catRun && first) grid.replaceChildren(el('p', { class: 'empty', text: e.message }));
      next = null;
    } finally { busy = false; }
  }
  await more();
  if (!io) while (next && run === catRun) await more();
}

function skeletons(n, wide) {
  return Array.from({ length: n }, () => el('div', { class: 'tile skeleton' + (wide ? ' wide' : ''), 'aria-hidden': 'true' }, el('div', { class: 'tile-art' }), el('div', { class: 'tile-title' })));
}

function showTile(s) {
  return el('button', { class: 'tile', 'aria-label': s.title + ' by ' + s.author, onclick: () => openShow(s) },
    el('div', { class: 'tile-art' }, img(s.art)),
    el('span', { class: 'tile-title', text: s.title }),
    el('span', { class: 'tile-sub', text: s.author || '' }));
}

function movieTile(m) {
  return el('button', { class: 'tile wide', 'aria-label': m.title, onclick: () => openMovie(m) },
    el('div', { class: 'tile-art' }, img(m.poster)),
    el('span', { class: 'tile-title', text: m.title }),
    el('span', { class: 'tile-sub', text: m.year ? 'Classic film · ' + m.year : 'Classic film' }));
}

function liveTile(x) {
  return el('button', { class: 'tile wide', 'aria-label': x.name + ' is live: ' + x.title, onclick: () => openLive(x) },
    el('div', { class: 'tile-art' }, img(x.thumb), el('span', { class: 'live-pill', text: 'LIVE' }),
      el('span', { class: 'viewers', text: compact(x.viewers) + ' watching' })),
    el('span', { class: 'tile-title', text: x.name }),
    el('span', { class: 'tile-sub', text: [x.game, x.title].filter(Boolean).join(' · ') }));
}
const compact = (n) => (n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : n >= 1e3 ? (n / 1e3).toFixed(n >= 1e4 ? 0 : 1) + 'K' : String(n));

// A score card. Tapping it looks up the game's highlights on YouTube to watch together.
function gameTile(g) {
  const when = g.state === 'pre'
    ? new Date(g.date).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' })
    : g.detail;
  const side = (t) => el('div', { class: 'gm-team' + (g.state === 'post' && t.winner ? ' won' : '') },
    safeImg(t.logo) ? img(t.logo, 'gm-logo') : el('span', { class: 'gm-logo blank', text: t.abbr.slice(0, 3) }),
    el('span', { class: 'gm-name', text: t.name }),
    el('span', { class: 'gm-score', text: g.state === 'pre' ? '' : t.score }));
  return el('button', {
    class: 'tile wide', 'aria-label': g.away.full + ' at ' + g.home.full + ', ' + (when || ''),
    onclick: () => openGame(g),
  },
  el('div', { class: 'tile-art game-card' },
    g.state === 'in' ? el('span', { class: 'live-pill', text: 'LIVE' }) : null,
    el('div', { class: 'gm-rows' }, side(g.away), side(g.home)),
    el('span', { class: 'gm-when', text: when || '' })),
  el('span', { class: 'tile-title', text: g.away.name + ' at ' + g.home.name }),
  el('span', { class: 'tile-sub', text: g.leagueName + (g.state === 'post' ? ' · Tap for highlights' : '') }));
}

// Plain YouTube search at the top of the YouTube tab: opens the search screen on YouTube.
function searchYouTubeFor(q) {
  const kindBtn = document.querySelector('[data-kind="youtube"]');
  if (kindBtn) kindBtn.click();
  $('searchInput').value = q;
  showScreen('screenSearch');
  runSearch();
}
// One box: a pasted YouTube link plays, anything else searches YouTube.
$('ytSearchForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const q = $('ytSearchInput').value.trim();
  if (!q) return;
  $('ytSearchInput').blur();
  const id = parseYouTube(q);
  if (id) { $('ytSearchInput').value = ''; openVideo(await videoFromId(id)); return; }
  if (!S.config.youtubeSearch && !ytShelves.length) return toast('That doesn’t look like a YouTube link');
  searchYouTubeFor(q);
});

function openGame(g) {
  if (!S.config.youtubeSearch) return toast('Highlights need YouTube search on this server');
  const kindBtn = document.querySelector('[data-kind="youtube"]');
  if (kindBtn) kindBtn.click();
  $('searchInput').value = g.away.full + ' vs ' + g.home.full + ' highlights';
  showScreen('screenSearch');
  runSearch();
}

let shortsList = [];
function shortTile(v, i) {
  return el('button', { class: 'tile short', 'aria-label': v.title, onclick: () => startShorts(i) },
    el('div', { class: 'tile-art' }, img(v.thumb)),
    el('span', { class: 'tile-title', text: v.title }),
    el('span', { class: 'tile-sub', text: v.channel || '' }));
}
function startShorts(i) {
  unlockAudio();
  const list = shortsList.slice(i, i + 30).map((v) => Object.assign(videoMedia(v), { short: true }));
  send('control', { action: 'shorts', list }).then((ok) => { if (ok) openOverlay('np'); });
}

function vimeoTile(v) {
  return el('button', { class: 'tile wide', 'aria-label': v.title, onclick: () => openVimeo(v) },
    el('div', { class: 'tile-art' }, img(v.thumb), v.duration ? el('span', { class: 'viewers', text: fmt(v.duration) }) : null),
    el('span', { class: 'tile-title', text: v.title }),
    el('span', { class: 'tile-sub', text: v.by || 'Vimeo' }));
}
function openVimeo(v) {
  openMediaPage({
    eyebrow: 'Vimeo', title: v.title, sub: v.by || '', about: '', art: v.thumb,
    media: { kind: 'vimeo', src: v.id, title: v.title, show: (v.by ? v.by + ' · ' : '') + 'Vimeo', art: safeImg(v.thumb) },
  });
}

function videoTile(v) {
  return el('button', { class: 'tile wide', 'aria-label': v.title, onclick: () => openVideo(v) },
    el('div', { class: 'tile-art' }, img(v.thumb), v.live ? el('span', { class: 'live-pill', text: 'LIVE' }) : null),
    el('span', { class: 'tile-title', text: v.title }),
    el('span', { class: 'tile-sub', text: v.channel || '' }));
}

// A shelf = a title, page-flip buttons and a horizontal row that snaps page by page.
function makeShelf({ title, wide, live, load, more }) {
  const row = el('div', { class: 'row' + (wide ? ' wide' : ''), role: 'list' }, skeletons(wide ? 2 : 3, wide));
  const seeAll = more ? el('button', { class: 'see-all', type: 'button', text: 'See all', 'aria-label': 'See all ' + title, onclick: more }) : null;
  const prev = el('button', { class: 'pg', 'aria-label': 'Previous page of ' + title, html: ICON.prev, disabled: true });
  const next = el('button', { class: 'pg', 'aria-label': 'Next page of ' + title, html: ICON.next });
  const shelf = el('section', { class: 'shelf', 'aria-label': title },
    el('div', { class: 'section-head' },
      el('div', { class: 'shelf-title' }, live ? el('span', { class: 'live-dot', 'aria-hidden': 'true' }) : null, el('h2', { text: title })),
      el('div', { class: 'pager' }, seeAll, prev, next)),
    row);

  const update = () => {
    prev.disabled = row.scrollLeft < 8;
    next.disabled = row.scrollLeft + row.clientWidth >= row.scrollWidth - 8;
  };
  prev.addEventListener('click', () => row.scrollBy({ left: -row.clientWidth, behavior: 'smooth' }));
  next.addEventListener('click', () => row.scrollBy({ left: row.clientWidth, behavior: 'smooth' }));
  row.addEventListener('scroll', () => requestAnimationFrame(update), { passive: true });

  let loaded = false;
  const go = async () => {
    if (loaded) return; loaded = true;
    try {
      const tiles = await load();
      if (!tiles.length) { shelf.remove(); return; }
      row.replaceChildren(...tiles);
    } catch (_) { shelf.remove(); return; }
    update();
  };
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver((es) => { if (es.some((x) => x.isIntersecting)) { io.disconnect(); go(); } }, { rootMargin: '400px' });
    io.observe(shelf);
  } else go();
  return shelf;
}

// ---- featured carousel ----
let spotIndex = 0, spotTimer = null, spotCount = 0;
const aboutCache = new Map();

async function loadSpotlight() {
  let shows;
  try { shows = (await getJSON('/api/browse?genre=top')).shows.filter((s) => safeImg(s.art)).slice(0, 6); } catch (_) { return; }
  if (!shows.length) return;
  spotCount = shows.length;
  const track = $('spotTrack'), dots = $('spotDots');
  track.replaceChildren(...shows.map((s, i) => {
    const about = el('p', { class: 'spot-about', text: '' });
    const slide = el('article', { class: 'spot', 'aria-roledescription': 'slide', 'aria-label': (i + 1) + ' of ' + shows.length },
      el('div', { class: 'spot-bg', style: 'background-image:' + cssUrl(s.art) }),
      img(s.art, 'spot-art'),
      el('div', { class: 'spot-body' },
        el('span', { class: 'spot-kicker', text: '#' + (i + 1) + ' in Top Charts' }),
        el('h2', { class: 'spot-title', text: s.title }),
        el('span', { class: 'spot-author', text: s.author || '' }),
        about,
        el('div', { class: 'spot-btns' },
          el('button', { class: 'btn primary', text: 'Play latest', onclick: () => playLatest(s) }),
          el('button', { class: 'btn', text: 'Episodes', onclick: () => openShow(s) }))));
    fetchAbout(s).then((t) => { about.textContent = t || 'Tap Episodes to see what this show is about.'; });
    return slide;
  }));
  dots.replaceChildren(...shows.map((s, i) => el('button', { 'aria-label': 'Show ' + (i + 1), onclick: () => goSpot(i, true) })));
  $('spotlight').hidden = homeMode !== 'podcasts';
  goSpot(0);
  restartSpotTimer();

  // swipe
  let x0 = null;
  track.addEventListener('touchstart', (e) => { x0 = e.touches[0].clientX; }, { passive: true });
  track.addEventListener('touchend', (e) => {
    if (x0 == null) return;
    const dx = e.changedTouches[0].clientX - x0; x0 = null;
    if (Math.abs(dx) > 40) goSpot(spotIndex + (dx < 0 ? 1 : -1), true);
  });
}
function goSpot(i, user) {
  spotIndex = (i + spotCount) % spotCount;
  $('spotTrack').style.transform = 'translateX(' + (-100 * spotIndex) + '%)';
  [...$('spotDots').children].forEach((d, k) => d.setAttribute('aria-current', k === spotIndex ? 'true' : 'false'));
  if (user) restartSpotTimer();
}
function restartSpotTimer() {
  clearInterval(spotTimer);
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) spotTimer = setInterval(() => { if (!document.hidden) goSpot(spotIndex + 1); }, 7000);
}
$('spotPrev').addEventListener('click', () => goSpot(spotIndex - 1, true));
$('spotNext').addEventListener('click', () => goSpot(spotIndex + 1, true));

async function fetchFeed(feed) {
  if (aboutCache.has(feed)) return aboutCache.get(feed);
  const p = getJSON('/api/episodes?feed=' + encodeURIComponent(feed));
  aboutCache.set(feed, p);
  p.catch(() => aboutCache.delete(feed));
  return p;
}
async function fetchAbout(s) { try { return (await fetchFeed(s.feed)).about; } catch (_) { return ''; } }

async function playLatest(s) {
  try {
    const d = await fetchFeed(s.feed);
    const ep = d.episodes[0];
    if (!ep) return toast('No episodes found');
    playNow(episodeMedia(ep, d, s));
  } catch (e) { toast(e.message); }
}

function episodeMedia(ep, feed, show) {
  return { kind: 'audio', src: ep.src, title: ep.title, show: feed.show || show.title || '', art: safeImg(ep.art) || safeImg(feed.art) || safeImg(show.art) };
}

/* =========================================================================
   YouTube links
   ========================================================================= */
function parseYouTube(s) {
  try {
    const u = new URL(String(s).trim());
    const host = u.hostname.replace(/^www\.|^m\.|^music\./, '');
    let id = null;
    if (host === 'youtu.be') id = u.pathname.slice(1).split('/')[0];
    else if (host.endsWith('youtube.com')) id = u.searchParams.get('v') || (u.pathname.match(/^\/(?:shorts|embed|live)\/([^/?]+)/) || [])[1];
    return id && /^[A-Za-z0-9_-]{6,20}$/.test(id) ? id : null;
  } catch (_) { return null; }
}

async function videoFromId(id) {
  const v = { id, title: 'YouTube video', channel: 'YouTube', thumb: 'https://i.ytimg.com/vi/' + id + '/hqdefault.jpg', about: '' };
  try {
    const r = await fetch('https://www.youtube.com/oembed?format=json&url=' + encodeURIComponent('https://www.youtube.com/watch?v=' + id));
    if (r.ok) { const j = await r.json(); v.title = String(j.title || v.title).slice(0, 200); v.channel = String(j.author_name || v.channel).slice(0, 200); }
  } catch (_) { /* fine, keep defaults */ }
  return v;
}

$('ytForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const id = parseYouTube($('ytInput').value);
  if (!id) return toast('That doesn’t look like a YouTube link');
  $('ytInput').value = '';
  openVideo(await videoFromId(id));
});

const videoMedia = (v) => ({ kind: 'youtube', src: v.id, title: v.title, show: v.channel, art: safeImg(v.thumb) });

/* =========================================================================
   Search
   ========================================================================= */
document.querySelectorAll('#searchTabs .seg-btn').forEach((b) => b.addEventListener('click', () => {
  S.searchKind = b.dataset.kind;
  document.querySelectorAll('#searchTabs .seg-btn').forEach((x) => { const on = x === b; x.classList.toggle('active', on); x.setAttribute('aria-selected', on); });
  if ($('searchInput').value.trim()) runSearch(); else searchIntro();
}));

function searchIntro() {
  const r = $('results'); r.className = 'grid-tiles';
  if (S.searchKind === 'youtube' && !S.config.youtubeSearch) {
    r.replaceChildren(el('p', { class: 'empty', text: 'Paste any YouTube link above and it plays for everyone. (Searching YouTube by name needs a free key, see the README.)' }));
  } else {
    r.replaceChildren(el('p', { class: 'empty', text: S.searchKind === 'youtube' ? 'Search YouTube for videos and live streams, or paste a link.' : 'Search millions of shows from the Apple Podcasts directory.' }));
  }
}

$('searchForm').addEventListener('submit', (e) => { e.preventDefault(); $('searchInput').blur(); runSearch(); });

async function runSearch() {
  const q = $('searchInput').value.trim();
  if (!q) return searchIntro();
  const r = $('results');
  const id = parseYouTube(q);
  if (id) { openVideo(await videoFromId(id)); return; }
  if (/^https?:\/\//i.test(q)) return openLink(q);
  const yt = S.searchKind === 'youtube';
  if (yt && !S.config.youtubeSearch) return toast('Paste a YouTube link instead');
  r.className = 'grid-tiles' + (yt ? ' wide' : '');
  r.replaceChildren(...skeletons(6, yt));
  try {
    const list = await getJSON((yt ? '/api/youtube?q=' : '/api/podcasts?q=') + encodeURIComponent(q));
    r.replaceChildren(...(list.length ? list.map(yt ? videoTile : (s) => showTile(Object.assign({}, s, { art: bigArt(s.art) })))
      : [el('p', { class: 'empty', text: 'No results for “' + q + '”.' })]));
  } catch (e) { r.replaceChildren(el('p', { class: 'empty', text: e.message })); }
}
const bigArt = (u) => String(u || '').replace(/\/\d+x\d+(bb)?\.(jpg|png)$/i, '/600x600bb.$2');

function openLink(q) {
  if (/\.(mp3|m4a|aac|ogg|opus|wav)(\?|#|$)/i.test(q)) {
    const name = decodeURIComponent(q.split('/').pop().split('?')[0]) || 'Audio';
    return playNow({ kind: 'audio', src: q, title: name, show: 'Direct link', art: '' });
  }
  openShow({ title: 'Podcast', author: '', art: '', feed: q }); // treat it as an RSS feed
}

/* =========================================================================
   Show / video page
   ========================================================================= */
async function openShow(s) {
  $('modalArt').removeAttribute('src');
  $('modalArt').style.aspectRatio = ''; $('modalArt').style.width = ''; // undo the video layout
  if (safeImg(s.art)) $('modalArt').src = s.art;
  $('showBg').style.backgroundImage = cssUrl(s.art);
  $('modalArt').className = 'show-art';
  document.querySelector('#showPage .eyebrow').textContent = 'Podcast';
  $('modalTitle').textContent = s.title;
  $('modalAuthor').textContent = s.author || '';
  $('modalAbout').textContent = '';
  $('modalAbout').className = 'about';
  setFavButton({ feed: s.feed, title: s.title, author: s.author || '', art: safeImg(s.art) });
  const btn = $('modalPlayLatest'); btn.disabled = true; btn.textContent = 'Play latest for everyone'; btn.onclick = null;
  document.querySelector('#showPage .ep-head').hidden = false;
  const box = $('modalEpisodes');
  box.replaceChildren(el('div', { class: 'loading' }, el('span', { class: 'spinner' }), 'Loading episodes…'));
  $('showPage').querySelector('.page-scroll').scrollTop = 0;
  openOverlay('show');
  try {
    const d = await fetchFeed(s.feed);
    if (!s.title || s.title === 'Podcast') $('modalTitle').textContent = d.show || 'Podcast';
    if (!safeImg(s.art) && safeImg(d.art)) { $('modalArt').src = d.art; $('showBg').style.backgroundImage = cssUrl(d.art); }
    setAbout(d.about);
    const show = Object.assign({}, s, { art: safeImg(s.art) || safeImg(d.art) });
    if (currentShow && currentShow.feed === s.feed) Object.assign(currentShow, { title: $('modalTitle').textContent, art: show.art });
    if (d.episodes.length) { btn.disabled = false; btn.onclick = () => { playNow(episodeMedia(d.episodes[0], d, show)); closeOverlay('show'); }; }
    box.replaceChildren(...(d.episodes.length ? d.episodes.map((ep) => {
      const media = episodeMedia(ep, d, show);
      return el('article', { class: 'ep' },
        el('span', { class: 'ep-meta', text: [niceDate(ep.date), niceDuration(ep.duration)].filter(Boolean).join(' · ') }),
        el('h3', { class: 'ep-title', text: ep.title }),
        ep.about ? el('p', { class: 'ep-about', text: ep.about }) : null,
        el('div', { class: 'ep-btns' },
          el('button', { class: 'btn primary', text: '▶ Play for everyone', onclick: () => { playNow(media); closeOverlay('show'); } }),
          el('button', { class: 'btn', text: '+ Add to queue', onclick: () => addToQueue(media) })));
    }) : [el('p', { class: 'empty', text: 'No playable episodes in this feed.' })]));
  } catch (e) {
    box.replaceChildren(el('p', { class: 'empty', text: 'Couldn’t load episodes: ' + e.message }));
  }
}

function setAbout(text) {
  const a = $('modalAbout');
  a.textContent = text || '';
  a.className = 'about';
  const old = a.nextElementSibling;
  if (old && old.classList.contains('more')) old.remove();
  if (text && text.length > 220) {
    a.classList.add('clamp');
    a.after(el('button', { class: 'more', text: 'Read more', onclick: (e) => { a.classList.remove('clamp'); e.currentTarget.remove(); } }));
  }
}

// The full-screen detail page, shared by videos, films and live streams.
function openMediaPage({ eyebrow, title, sub, about, art, media, playLabel, queue }) {
  setFavButton(null); // favorites are for podcast shows
  const a = $('modalArt');
  a.src = safeImg(art) || ''; a.className = 'show-art wide'; a.style.aspectRatio = '16 / 9'; a.style.width = '100%';
  $('showBg').style.backgroundImage = cssUrl(art);
  document.querySelector('#showPage .eyebrow').textContent = eyebrow;
  $('modalTitle').textContent = title;
  $('modalAuthor').textContent = sub || '';
  setAbout(about || '');
  const btn = $('modalPlayLatest');
  const ready = (m) => {
    btn.disabled = false; btn.textContent = playLabel || '▶ Play for everyone';
    btn.onclick = () => { playNow(m); closeOverlay('show'); };
    $('modalEpisodes').replaceChildren(queue === false ? el('span') :
      el('div', { class: 'ep-btns' }, el('button', { class: 'btn wide', text: '+ Add to queue', onclick: () => addToQueue(m) })));
  };
  document.querySelector('#showPage .ep-head').hidden = true;
  $('showPage').querySelector('.page-scroll').scrollTop = 0;
  if (media && typeof media.then === 'function') {
    btn.disabled = true; btn.textContent = 'Loading…'; btn.onclick = null;
    $('modalEpisodes').replaceChildren(el('div', { class: 'loading' }, el('span', { class: 'spinner' }), 'Getting the film ready…'));
    media.then(ready).catch((e) => { btn.textContent = 'Can’t play this one'; $('modalEpisodes').replaceChildren(el('p', { class: 'empty', text: e.message })); });
  } else ready(media);
  openOverlay('show');
}

function openMovie(m) {
  const media = getJSON('/api/movie?id=' + encodeURIComponent(m.id)).then((d) => {
    $('modalAuthor').textContent = [d.year, d.runtime].filter(Boolean).join(' · ');
    if (d.about) setAbout(d.about);
    return { kind: 'video', src: d.src, title: d.title, show: d.year ? 'Classic film · ' + d.year : 'Classic film', art: d.poster };
  });
  openMediaPage({ eyebrow: 'Free classic film', title: m.title, sub: m.year || '', about: m.about, art: m.poster, media });
  // Owner only: remove a film from Huddle for everyone
  if (S.user && S.user.admin) {
    media.catch(() => {}).finally(() => setTimeout(() => $('modalEpisodes').append(el('button', {
      class: 'btn danger wide', type: 'button', text: 'Hide this film from Huddle',
      onclick: async () => {
        if (!confirm('Hide “' + m.title + '” from Huddle for everyone?')) return;
        try { await postJSON('/api/admin/movies/hide', { id: m.id }); toast('Hidden from Huddle'); closeOverlay('show'); loadHome(); } catch (e) { toast(e.message); }
      },
    })), 0));
  }
}

function openLive(x) {
  openMediaPage({
    eyebrow: '● Live on Twitch', title: x.name, sub: [x.game, compact(x.viewers) + ' watching'].filter(Boolean).join(' · '),
    about: x.title, art: x.thumb, playLabel: '● Watch live together', queue: false,
    media: { kind: 'twitch', src: x.channel, title: x.name + ' (live)', show: x.game || 'Twitch', art: x.thumb },
  });
}

function openVideo(v) {
  setFavButton(null); // favorites are for podcast shows
  $('modalArt').src = v.thumb || '';
  $('modalArt').className = 'show-art wide';
  $('modalArt').style.aspectRatio = '16 / 9';
  $('modalArt').style.width = '100%';
  $('showBg').style.backgroundImage = cssUrl(v.thumb);
  document.querySelector('#showPage .eyebrow').textContent = v.live ? '● Live on YouTube' : 'YouTube';
  $('modalTitle').textContent = v.title;
  $('modalAuthor').textContent = v.channel || '';
  setAbout(v.about || '');
  const media = videoMedia(v);
  const btn = $('modalPlayLatest');
  btn.disabled = false; btn.textContent = '▶ Play for everyone';
  btn.onclick = () => { playNow(media); closeOverlay('show'); };
  document.querySelector('#showPage .ep-head').hidden = true;
  $('modalEpisodes').replaceChildren(el('div', { class: 'ep-btns' }, el('button', { class: 'btn wide', text: '+ Add to queue', onclick: () => addToQueue(media) })));
  $('showPage').querySelector('.page-scroll').scrollTop = 0;
  openOverlay('show');
}
function playNow(media) {
  unlockAudio();
  send('control', { action: 'load', media }).then((ok) => { if (ok) toast('Playing for everyone'); });
}
function addToQueue(media) {
  send('queue', { action: 'add', media }).then((ok) => { if (ok) toast('Added to Up next'); });
}

/* =========================================================================
   Queue
   ========================================================================= */
function renderQueue() {
  const q = $('queue');
  $('queueCount').textContent = S.queue.length;
  q.replaceChildren(...S.queue.map((m, i) => el('li', { class: 'q-item' },
    safeImg(m.art) ? img(m.art) : el('span', { class: 'q-ph' }),
    el('div', { class: 'q-text' }, el('span', { class: 'q-title', text: m.title }), el('span', { class: 'q-sub', text: (m.kind === 'youtube' ? 'YouTube · ' : '') + (m.show || '') })),
    el('button', { class: 'x', 'aria-label': 'Remove ' + m.title + ' from queue', text: '×', onclick: () => send('queue', { action: 'remove', index: i }) }))));
  $('skipBtn').disabled = !S.queue.length;
}
// Shorts: swipe up (or scroll down) anywhere below the video for the next short, for everyone.
(() => {
  const np = $('np');
  let y0 = null, lastWheel = 0;
  const isShort = () => np.classList.contains('is-short') && S.state && S.state.media && S.state.media.short;
  const nextShort = () => { if (isShort()) send('control', { action: 'next', src: S.state.media.src }); };
  np.addEventListener('touchstart', (e) => { y0 = isShort() && !e.target.closest('#ytWrap') ? e.touches[0].clientY : null; }, { passive: true });
  np.addEventListener('touchend', (e) => {
    if (y0 == null) return;
    const dy = e.changedTouches[0].clientY - y0; y0 = null;
    if (dy < -50) nextShort();
  });
  np.addEventListener('wheel', (e) => {
    if (!isShort()) return;
    e.preventDefault();
    if (e.deltaY > 40 && Date.now() - lastWheel > 900) { lastWheel = Date.now(); nextShort(); }
  }, { passive: false });
})();

$('skipBtn').addEventListener('click', () => send('control', { action: 'next', src: S.state && S.state.media ? S.state.media.src : '' }));

document.querySelectorAll('#screenRoom .seg-btn').forEach((b) => b.addEventListener('click', () => {
  document.querySelectorAll('#screenRoom .seg-btn').forEach((x) => { const on = x === b; x.classList.toggle('active', on); x.setAttribute('aria-selected', on); });
  $('chatPane').hidden = b.dataset.pane !== 'chatPane';
  $('queuePane').hidden = b.dataset.pane !== 'queuePane';
  if (b.dataset.pane === 'chatPane') { $('chatDot').hidden = true; scrollLog(); }
}));

/* =========================================================================
   Chat
   ========================================================================= */
function scrollLog() { const l = $('log'); l.scrollTop = l.scrollHeight; }
function pushLog(node) {
  const log = $('log');
  const atBottom = log.scrollHeight - log.scrollTop - log.clientHeight < 40;
  log.append(node);
  while (log.children.length > 200) log.firstChild.remove();
  if (atBottom) scrollLog();
}
function addEvent(text) { pushLog(el('div', { class: 'event', text })); }
function addChat(m) {
  const av = avatar(m);
  pushLog(el('div', { class: 'msg' }, av, el('div', { class: 'msg-body' },
    el('span', { class: 'msg-name', text: m.from === S.me ? 'You' : m.name }), el('span', { class: 'msg-time', text: clock(m.t) }),
    el('div', { text: m.text }))));
  if (m.from !== S.me) {
    if (S.screen !== 'screenRoom') $('roomBadge').hidden = false;
    if ($('chatPane').hidden) $('chatDot').hidden = false;
    if (S.screen !== 'screenRoom' || overlays.length) toast(m.name + ': ' + m.text.slice(0, 60));
  }
}
$('chatForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const v = $('chatInput').value.trim();
  if (v) send('chat', { text: v });
  $('chatInput').value = '';
});

/* =========================================================================
   "You" tab: account, favorites, friends, history, rooms
   ========================================================================= */
let youMode = 'signup';

function ago(t) {
  const s = Math.max(1, Math.round((Date.now() - t) / 1000));
  if (s < 60) return 'just now';
  if (s < 3600) return Math.round(s / 60) + ' min ago';
  if (s < 86400) return Math.round(s / 3600) + ' hr ago';
  return Math.round(s / 86400) + ' d ago';
}

function setYouMode(mode) {
  youMode = mode;
  segSelect('#youAuthSeg', mode);
  renderAuthFields($('youAuthFields'), mode, 'you-');
  $('youAuthBtn').textContent = mode === 'signup' ? 'Create account' : 'Log in';
  $('youAuthError').hidden = true;
}
document.querySelectorAll('#youAuthSeg .seg-btn').forEach((b) => b.addEventListener('click', () => setYouMode(b.dataset.mode)));

$('youAuthForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const err = $('youAuthError'), btn = $('youAuthBtn');
  err.hidden = true; btn.disabled = true;
  try {
    const { user } = await postJSON('/api/auth/' + youMode, readAuth(youMode, 'you-'));
    setUser(user);
    S.name = user.name;
    connect(); // rejoin so the room knows who you are (history, friends)
    toast('Welcome, ' + user.name + '!');
  } catch (ex) { err.textContent = ex.message; err.hidden = false; }
  btn.disabled = false;
});

function renderYou() {
  const u = S.user;
  $('youGuest').hidden = !!u; $('youUser').hidden = !u; $('logoutBtn').hidden = !u;
  if (!u) { setYouMode(youMode); return; }
  const av = avatar(u); av.classList.add('xl'); av.id = 'youAv'; $('youAv').replaceWith(av);
  $('youName').textContent = u.name;
  $('youHandle').textContent = '@' + u.username;
  $('editForm').hidden = true;
  $('ownerBtn').hidden = !u.admin;
  loadFavs(); loadFriends(); loadHistory(); loadRooms();
}

async function loadFavs() {
  const row = $('favRow');
  try {
    const favs = await getJSON('/api/favorites');
    S.favs = new Set(favs.map((f) => f.feed));
    row.className = favs.length ? 'row' : '';
    row.replaceChildren(...(favs.length ? favs.map(showTile) : [el('p', { class: 'empty', text: 'Tap the heart on any show to save it here.' })]));
  } catch (e) { row.replaceChildren(el('p', { class: 'empty', text: e.message })); }
}

async function loadFriends() {
  const ul = $('friendList');
  try {
    const list = await getJSON('/api/friends');
    noteFriends(list);
    ul.replaceChildren(...(list.length ? list.map((f) => el('li', { class: 'li' },
      avatar(f),
      el('div', { class: 'li-text' },
        el('span', { class: 'li-title', text: f.name }),
        el('span', {
          class: 'li-sub' + (f.room ? ' live' : ''),
          text: f.room ? '● Online now' : f.mutual ? '@' + f.username : '@' + f.username + ' · hasn’t added you back',
        })),
      f.room && f.room !== S.room ? el('button', { class: 'btn primary', text: 'Join', onclick: () => { location.href = '/?r=' + f.room; } }) : null,
      el('button', { class: 'link-btn small-text', text: 'Block', onclick: () => blockFriend(f) }),
      el('button', { class: 'x', 'aria-label': 'Remove ' + f.name, text: '×', onclick: async () => { await fetch('/api/friends?id=' + encodeURIComponent(f.id), { method: 'DELETE' }); loadFriends(); } })))
      : [el('li', { class: 'empty', text: 'Add friends by their username. Once they add you back, you’ll see when they’re online.' })]));
  } catch (e) { ul.replaceChildren(el('li', { class: 'empty', text: e.message })); }
  loadBlocked();
}

async function blockFriend(f) {
  if (!confirm('Block ' + f.name + '? They won’t be able to add you, see when you’re online, or join rooms you’re in.')) return;
  try { await postJSON('/api/blocks', { id: f.id }); toast(f.name + ' is blocked'); } catch (e) { toast(e.message); }
  loadFriends();
}

async function loadBlocked() {
  const ul = $('blockedList');
  try {
    const list = await getJSON('/api/blocks');
    ul.replaceChildren(...(list.length ? list.map((b) => el('li', { class: 'li' },
      avatar(b),
      el('div', { class: 'li-text' }, el('span', { class: 'li-title', text: b.name }), el('span', { class: 'li-sub', text: '@' + b.username })),
      el('button', { class: 'btn small', text: 'Unblock', onclick: async () => { await fetch('/api/blocks?id=' + encodeURIComponent(b.id), { method: 'DELETE' }); loadBlocked(); } })))
      : [el('li', { class: 'empty', text: 'You haven’t blocked anyone.' })]));
  } catch (_) { ul.replaceChildren(); }
}

// ---- Friend alerts: a pop-up (and, if allowed, a phone notification) when a friend comes online ----
const ALERTS_KEY = 'huddle.friendAlerts';
let friendsOnline = null; // id -> room, null until the first check
function alertsOn() { try { return localStorage.getItem(ALERTS_KEY) !== 'off'; } catch (_) { return true; } }

function noteFriends(list) {
  const now = new Map(list.filter((f) => f.room).map((f) => [f.id, f.room]));
  if (friendsOnline && alertsOn()) {
    for (const f of list) if (f.room && !friendsOnline.has(f.id) && f.room !== S.room) friendAlert(f);
  }
  friendsOnline = now;
}

let popTimer = null;
function friendAlert(f) {
  const pop = $('friendPop');
  pop.replaceChildren(avatar(f),
    el('div', { class: 'li-text' }, el('span', { class: 'li-title', text: f.name + ' is online' }), el('span', { class: 'li-sub', text: 'In room ' + f.room })),
    el('button', { class: 'btn primary small', text: 'Join', onclick: () => { location.href = '/?r=' + f.room; } }),
    el('button', { class: 'x', 'aria-label': 'Dismiss', text: '×', onclick: () => { pop.hidden = true; } }));
  pop.hidden = false;
  clearTimeout(popTimer);
  popTimer = setTimeout(() => { pop.hidden = true; }, 10000);
  if (document.hidden && 'Notification' in window && Notification.permission === 'granted' && navigator.serviceWorker) {
    navigator.serviceWorker.ready.then((reg) => reg.showNotification(f.name + ' is online', {
      body: 'Tap to join them in room ' + f.room, icon: '/icons/icon-192.png', tag: 'friend-' + f.id, data: { url: '/?r=' + f.room },
    })).catch(() => {});
  }
}

async function checkFriends() {
  if (!S.user) return;
  try { noteFriends(await getJSON('/api/friends')); } catch (_) { /* offline for a moment */ }
}
setInterval(checkFriends, 30000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) checkFriends(); });

// Phone alerts that arrive even when Huddle is closed (Web Push). On iPhone this needs Huddle on the Home Screen.
const pushSupported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
function keyBytes(b64) {
  const s = atob(b64.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (b64.length % 4)) % 4));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
}
async function enablePush() {
  if (!S.user || !S.pushKey || !pushSupported() || Notification.permission !== 'granted') return false;
  try {
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.getSubscription() || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(S.pushKey) });
    await postJSON('/api/push/subscribe', { subscription: sub.toJSON() });
    return true;
  } catch (_) { return false; }
}
async function disablePush() {
  if (!pushSupported()) return;
  try {
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.getSubscription();
    if (!sub) return;
    if (S.user) await postJSON('/api/push/unsubscribe', { endpoint: sub.endpoint }).catch(() => {});
    await sub.unsubscribe();
  } catch (_) { /* nothing to undo */ }
}

$('alertsToggle').checked = alertsOn();
$('alertsToggle').addEventListener('change', (e) => {
  try { localStorage.setItem(ALERTS_KEY, e.target.checked ? 'on' : 'off'); } catch (_) { /* ignore */ }
  if (e.target.checked) enablePush(); else disablePush();
});
function renderNotifyBtn() {
  const b = $('notifyBtn');
  if (!('Notification' in window)) { b.hidden = true; return; }
  b.disabled = Notification.permission !== 'default';
  b.textContent = Notification.permission === 'granted' ? 'Phone alerts are on'
    : Notification.permission === 'denied' ? 'Phone alerts are off in Settings' : 'Turn on phone alerts';
}
$('notifyBtn').addEventListener('click', async () => {
  try { await Notification.requestPermission(); } catch (_) { /* old browsers */ }
  renderNotifyBtn();
  if (Notification.permission === 'granted' && alertsOn()) {
    if (await enablePush()) toast('You’ll get an alert when a friend comes online');
    else if (/iPhone|iPad/.test(navigator.userAgent) && !navigator.standalone) toast('On iPhone, add Huddle to your Home Screen to get alerts');
  }
});
renderNotifyBtn();

$('friendForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const v = $('friendInput').value.trim();
  if (!v) return;
  try {
    const f = await postJSON('/api/friends', { username: v });
    $('friendInput').value = '';
    toast(f.name + ' added');
    loadFriends();
  } catch (ex) { toast(ex.message); }
});

async function loadHistory() {
  const ul = $('historyList');
  try {
    const list = await getJSON('/api/history');
    ul.replaceChildren(...(list.length ? list.map((h) => el('li', { class: 'li' },
      safeImg(h.media.art) ? img(h.media.art) : el('span', { class: 'q-ph' }),
      el('div', { class: 'li-text' },
        el('span', { class: 'li-title', text: h.media.title }),
        el('span', { class: 'li-sub', text: [h.media.kind === 'youtube' ? 'YouTube' : h.media.show, ago(h.at)].filter(Boolean).join(' · ') })),
      el('button', { class: 'btn', text: 'Play', onclick: () => playNow(h.media) })))
      : [el('li', { class: 'empty', text: 'Shows you play in a room will show up here.' })]));
  } catch (e) { ul.replaceChildren(el('li', { class: 'empty', text: e.message })); }
}

async function loadRooms() {
  const box = $('roomList');
  try {
    const list = await getJSON('/api/rooms');
    box.replaceChildren(...(list.length ? list.map((r) => el('button', {
      class: 'chip', text: r.code, title: 'Last here ' + ago(r.at),
      onclick: () => { if (r.code === S.room) toast('You’re in this room now'); else location.href = '/?r=' + r.code; },
    })) : [el('p', { class: 'empty', text: 'Rooms you join will show up here.' })]));
  } catch (e) { box.replaceChildren(el('p', { class: 'empty', text: e.message })); }
}

$('youEdit').addEventListener('click', () => {
  const f = $('editForm');
  f.hidden = !f.hidden;
  if (f.hidden) return;
  $('editName').value = S.user.name;
  $('editChars').replaceChildren(charPicker('edit', S.user.avatar || 'huddy'));
  $('editName').focus();
});
$('editCancel').addEventListener('click', () => { $('editForm').hidden = true; });
$('editForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    const { user } = await postJSON('/api/me', { name: $('editName').value, avatar: $('editchars').dataset.value }, 'PATCH');
    setUser(user);
    S.name = user.name;
    connect(); // rejoin so the room shows your new name and character
    toast('Profile saved');
  } catch (ex) { toast(ex.message); }
});

$('logoutBtn').addEventListener('click', async () => {
  await disablePush();
  await postJSON('/api/auth/logout').catch(() => {});
  setUser(null);
  connect(); // stay in the room, now as a guest
  toast('Logged out');
});

// Heart on a show page
let currentShow = null;
$('favBtn').addEventListener('click', async () => {
  if (!currentShow) return;
  if (!S.user) {
    toast('Create a free account to save favorites');
    closeOverlay('show'); showScreen('screenYou');
    return;
  }
  const on = S.favs.has(currentShow.feed);
  try {
    if (on) { await fetch('/api/favorites?feed=' + encodeURIComponent(currentShow.feed), { method: 'DELETE' }); S.favs.delete(currentShow.feed); }
    else { await postJSON('/api/favorites', currentShow); S.favs.add(currentShow.feed); }
    $('favBtn').setAttribute('aria-pressed', !on);
    $('favBtn').setAttribute('aria-label', on ? 'Save to favorites' : 'Remove from favorites');
    toast(on ? 'Removed from favorites' : 'Saved to favorites');
  } catch (ex) { toast(ex.message); }
});
function setFavButton(show) {
  currentShow = show;
  const b = $('favBtn');
  b.hidden = !show;
  if (!show) return;
  const on = S.favs.has(show.feed);
  b.setAttribute('aria-pressed', on);
  b.setAttribute('aria-label', on ? 'Remove from favorites' : 'Save to favorites');
}

/* =========================================================================
   Account settings
   ========================================================================= */
$('pwForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    await postJSON('/api/me/password', { current: $('pwCurrent').value, next: $('pwNext').value });
    $('pwCurrent').value = ''; $('pwNext').value = '';
    $('pwForm').closest('details').open = false;
    toast('Password updated');
  } catch (ex) { toast(ex.message); }
});
$('delForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!confirm('Delete your account for good?')) return;
  try {
    await postJSON('/api/me/delete', S.user && S.user.hasPassword === false ? { confirm: $('delPassword').value.trim() } : { password: $('delPassword').value });
    location.href = '/';
  } catch (ex) { toast(ex.message); }
});

/* =========================================================================
   Report someone in the room
   ========================================================================= */
const REASONS = ['Harassment', 'Hate or threats', 'Sexual content', 'Spam', 'Something else'];
let reportTarget = null, reportReason = null;
function openReport(p) {
  reportTarget = p; reportReason = null;
  $('reportTitle').textContent = 'Report ' + p.name;
  $('reportDetail').value = '';
  $('reportReasons').replaceChildren(...REASONS.map((r) => el('button', {
    type: 'button', class: 'reason', role: 'radio', 'aria-checked': 'false', text: r,
    onclick: (e) => {
      reportReason = r;
      document.querySelectorAll('#reportReasons .reason').forEach((b) => b.setAttribute('aria-checked', b === e.currentTarget ? 'true' : 'false'));
    },
  })));
  $('blockBtn').hidden = !S.user;
  $('blockBtn').textContent = (p.guest ? 'Remove ' : 'Block ') + p.name;
  $('reportSheet').hidden = false;
}
$('blockBtn').addEventListener('click', async () => {
  if (!reportTarget || !confirm((reportTarget.guest ? 'Remove ' : 'Block ') + reportTarget.name + '? They’ll be taken out of this room and can’t come back to it.')) return;
  const ok = await send('block', { to: reportTarget.id });
  $('reportSheet').hidden = true;
  if (ok) toast(reportTarget.name + (reportTarget.guest ? ' was removed' : ' is blocked'));
});
document.querySelectorAll('[data-close-report]').forEach((b) => b.addEventListener('click', () => { $('reportSheet').hidden = true; }));
$('reportForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!reportReason) return toast('Pick a reason');
  const detail = $('reportDetail').value.trim();
  const ok = await send('report', { to: reportTarget.id, reason: reportReason + (detail ? ': ' + detail : '') });
  $('reportSheet').hidden = true;
  if (ok) toast('Thanks. The owner will take a look.');
});

/* =========================================================================
   Owner dashboard (only for accounts listed in ADMIN_EMAILS)
   ========================================================================= */
$('ownerBtn').addEventListener('click', () => { openOverlay('admin'); loadAdmin(); });
$('adminRefresh').addEventListener('click', loadAdmin);
$('adminSearch').addEventListener('submit', (e) => { e.preventDefault(); $('adminQ').blur(); loadAdminUsers(); });

async function adminPost(url, body) {
  try { await postJSON(url, body); return true; } catch (ex) { toast(ex.message); return false; }
}

$('feedbackForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const text = $('feedbackText').value.trim();
  if (text.length < 3) return toast('Please write a little more.');
  try {
    await postJSON('/api/feedback', { text, name: S.name || '' });
    $('feedbackText').value = '';
    toast('Thanks! The owner will read it.');
  } catch (ex) { toast(ex.message); }
});

function loadAdmin() { loadAdminStats(); loadAdminReports(); loadAdminFeedback(); loadAdminRooms(); loadAdminUsers(); }

async function loadAdminFeedback() {
  const ul = $('adminFeedback');
  try {
    const list = await getJSON('/api/admin/feedback');
    ul.replaceChildren(...(list.length ? list.map((f) => el('li', { class: 'li' },
      el('div', { class: 'li-text' },
        el('span', { class: 'report-reason', text: f.text }),
        el('span', { class: 'li-sub', text: f.name + ' · ' + ago(f.created_at) })),
      el('div', { class: 'li-actions' },
        el('button', { class: 'btn', text: 'Done', onclick: async () => { if (await adminPost('/api/admin/feedback/resolve', { id: f.id })) loadAdmin(); } }))))
      : [el('li', { class: 'empty', text: 'No new feedback.' })]));
  } catch (ex) { ul.replaceChildren(el('li', { class: 'empty', text: ex.message })); }
}

async function loadAdminStats() {
  try {
    const s = await getJSON('/api/admin/overview');
    const stat = (n, label, alert) => el('div', { class: 'stat' + (alert ? ' alert' : '') }, el('strong', { text: String(n) }), el('span', { text: label }));
    $('adminStats').replaceChildren(
      stat(s.users, 'Accounts'), stat(s.newUsers7d, 'New this week'),
      stat(s.online, 'Listening now'), stat(s.liveRooms, 'Live rooms'),
      stat(s.plays7d, 'Plays this week'), stat(s.openReports, 'Open reports', s.openReports > 0),
      stat(s.openFeedback || 0, 'New feedback', s.openFeedback > 0));
  } catch (ex) { $('adminStats').replaceChildren(el('p', { class: 'empty', text: ex.message })); }
}

async function loadAdminReports() {
  const ul = $('adminReports');
  try {
    const list = await getJSON('/api/admin/reports');
    ul.replaceChildren(...(list.length ? list.map((r) => el('li', { class: 'li' },
      el('div', { class: 'li-text' },
        el('span', { class: 'li-title', text: r.reported_name + (r.reported_id ? '' : ' (guest)') }),
        el('span', { class: 'report-reason', text: r.reason }),
        el('span', { class: 'li-sub', text: 'by ' + r.reporter_name + ' · room ' + r.room + ' · ' + ago(r.created_at) })),
      el('div', { class: 'li-actions' },
        r.reported_id ? el('button', { class: 'btn danger', text: 'Ban', onclick: async () => {
          if (!confirm('Ban ' + r.reported_name + '? They will be removed and can’t log in.')) return;
          if (await adminPost('/api/admin/users/ban', { id: r.reported_id, banned: true })) {
            await adminPost('/api/admin/reports/resolve', { id: r.id }); toast(r.reported_name + ' banned'); loadAdmin();
          }
        } }) : null,
        el('button', { class: 'btn', text: 'Dismiss', onclick: async () => { if (await adminPost('/api/admin/reports/resolve', { id: r.id })) loadAdmin(); } }))))
      : [el('li', { class: 'empty', text: 'No open reports.' })]));
  } catch (ex) { ul.replaceChildren(el('li', { class: 'empty', text: ex.message })); }
}

async function loadAdminRooms() {
  const ul = $('adminRooms');
  try {
    const list = await getJSON('/api/admin/rooms');
    ul.replaceChildren(...(list.length ? list.map((r) => el('li', { class: 'li' },
      el('div', { class: 'li-text' },
        el('span', { class: 'li-title', text: 'Room ' + r.code + ' · ' + r.people.length + ' in' }),
        el('span', { class: 'li-sub', text: r.people.map((p) => p.name + (p.guest ? ' (guest)' : '')).join(', ') }),
        el('span', { class: 'li-sub', text: r.nowPlaying ? (r.nowPlaying.playing ? '▶ ' : '❚❚ ') + r.nowPlaying.title : 'Nothing playing' })),
      el('button', { class: 'btn danger', text: 'Close', onclick: async () => {
        if (!confirm('Close room ' + r.code + '? Everyone in it will be sent out.')) return;
        if (await adminPost('/api/admin/rooms/close', { code: r.code })) { toast('Room ' + r.code + ' closed'); loadAdmin(); }
      } })))
      : [el('li', { class: 'empty', text: 'No one is listening right now.' })]));
  } catch (ex) { ul.replaceChildren(el('li', { class: 'empty', text: ex.message })); }
}

async function loadAdminUsers() {
  const ul = $('adminUsers');
  try {
    const list = await getJSON('/api/admin/users?q=' + encodeURIComponent($('adminQ').value.trim()));
    ul.replaceChildren(...(list.length ? list.map((u) => {
      const isMe = S.user && u.id === S.user.id;
      const title = el('span', { class: 'li-title', text: u.name });
      if (u.banned) title.append(el('span', { class: 'pill banned', text: 'BANNED' }));
      else if (u.room) title.append(el('span', { class: 'pill online', text: 'IN ' + u.room }));
      if (isMe) title.append(el('span', { class: 'pill owner', text: 'YOU' }));
      return el('li', { class: 'li' }, avatar(u),
        el('div', { class: 'li-text' }, title,
          el('span', { class: 'li-sub', text: '@' + u.username + ' · ' + u.email }),
          el('span', { class: 'li-sub', text: 'Joined ' + new Date(u.created_at).toLocaleDateString() })),
        isMe ? null : el('button', { class: 'btn' + (u.banned ? '' : ' danger'), text: u.banned ? 'Unban' : 'Ban', onclick: async () => {
          if (!u.banned && !confirm('Ban ' + u.name + '? They will be removed and can’t log in.')) return;
          if (await adminPost('/api/admin/users/ban', { id: u.id, banned: !u.banned })) { toast(u.name + (u.banned ? ' unbanned' : ' banned')); loadAdmin(); }
        } }));
    }) : [el('li', { class: 'empty', text: 'No users found.' })]));
  } catch (ex) { ul.replaceChildren(el('li', { class: 'empty', text: ex.message })); }
}

/* =========================================================================
   Playback: audio element + YouTube player, kept in sync with the room
   ========================================================================= */
// One <video> element plays podcasts (audio only, kept hidden) and films (shown).
const audio = $('mediaEl');
let tw = null, twReady = false, twApiPromise = null, twChannel = null;
let yt = null, ytReady = false, ytApiPromise = null, ytLoadedId = null, lastApply = 0;

function loadYouTubeApi() {
  if (ytApiPromise) return ytApiPromise;
  ytApiPromise = new Promise((resolve) => {
    window.onYouTubeIframeAPIReady = resolve;
    document.head.append(el('script', { src: 'https://www.youtube.com/iframe_api' }));
  });
  return ytApiPromise;
}
async function ensureYouTube(id) {
  await loadYouTubeApi();
  if (!yt) {
    await new Promise((resolve) => {
      yt = new YT.Player('ytPlayer', {
        videoId: id,
        playerVars: { controls: 1, modestbranding: 1, rel: 0, playsinline: 1, ...ccPlayerVars() }, // YouTube's own controls; changes are copied to the room
        events: { onReady: () => { ytReady = true; resolve(); }, onStateChange: onYouTubeState, onApiChange: onYouTubeApiChange },
      });
    });
    ytLoadedId = id;
  } else if (ytLoadedId !== id) { yt.cueVideoById(id); ytLoadedId = id; }
}
let ytPlayedOnce = false; // iPhones need one tap on YouTube's own player before it can play
function onYouTubeState(e) {
  if (e.data === YT.PlayerState.PLAYING && !ytPlayedOnce) { ytPlayedOnce = true; renderNow(); }
  if (!S.state || !S.state.media || S.state.media.kind !== 'youtube') return;
  if (e.data === YT.PlayerState.ENDED) return send('control', { action: 'next', src: S.state.media.src });
  if (Date.now() - lastApply < 1500) return; // that change was us
  if (e.data === YT.PlayerState.PAUSED && S.state.playing) send('control', { action: 'pause', pos: yt.getCurrentTime() });
  if (e.data === YT.PlayerState.PLAYING && !S.state.playing) send('control', { action: 'play', pos: yt.getCurrentTime() });
}

// ---- Captions: personal, never synced. Saved per device and re-applied to every new video. ----
const CC_KEY = 'huddle.captions';
const CC_LANGS = [['es', 'Spanish'], ['en', 'English'], ['ar', 'Arabic'], ['fr', 'French'], ['pt', 'Portuguese'], ['ur', 'Urdu'], ['tr', 'Turkish'], ['id', 'Indonesian']];
function ccPref() { try { return JSON.parse(localStorage.getItem(CC_KEY)); } catch (_) { return null; } }
function saveCc(v) { try { localStorage.setItem(CC_KEY, JSON.stringify(v)); } catch (_) { /* private mode */ } }
function ccLang(p) { return p && p.track ? (p.track.translationLanguage ? p.track.translationLanguage.languageCode : p.track.languageCode) : ''; }
function ccPlayerVars() {
  const lang = ccLang(ccPref());
  return lang ? { cc_load_policy: 1, cc_lang_pref: lang } : {};
}
function onYouTubeApiChange() {
  const p = ccPref();
  if (!p || !p.track) return;
  try { yt.setOption('captions', 'track', p.track); } catch (_) { /* module not ready */ }
}
function applyCc(p) {
  saveCc(p);
  try {
    if (!p.track) { yt.setOption('captions', 'track', {}); yt.unloadModule('captions'); }
    else { yt.loadModule('captions'); yt.setOption('captions', 'track', p.track); }
  } catch (_) { /* player gone */ }
  renderCcList(lastTracks);
  $('npCc').classList.toggle('cam-on', !!p.track);
}

let lastTracks = [];
let ccNote = '';
async function openCaptions() {
  if (!yt || !ytReady) return;
  $('ccList').replaceChildren(el('p', { class: 'muted', text: 'Looking for captions…' }));
  $('ccSheet').hidden = false;
  try { yt.loadModule('captions'); } catch (_) { /* ignore */ }
  // YouTube can take a few seconds to list a video's caption tracks, and often only once it's playing.
  let tracks = [];
  for (let i = 0; i < 32 && !tracks.length; i++) {
    await new Promise((r) => setTimeout(r, 250));
    try { tracks = yt.getOption('captions', 'tracklist') || []; } catch (_) { tracks = []; }
  }
  let playing = false;
  try { playing = yt.getPlayerState() === YT.PlayerState.PLAYING; } catch (_) { /* ignore */ }
  ccNote = tracks.length ? '' : playing
    ? 'YouTube doesn’t list captions for this video. Many anime uploads have the subtitles built into the picture, so they show up on their own.'
    : 'Captions usually show up once the video is playing. Press play, then tap CC again.';
  if (!ccPref() || !ccPref().track) { try { yt.unloadModule('captions'); } catch (_) { /* ignore */ } }
  lastTracks = tracks;
  renderCcList(tracks);
}
function renderCcList(tracks) {
  const cur = JSON.stringify((ccPref() || {}).track || null);
  const opt = (label, track) => el('button', {
    type: 'button', class: 'reason', role: 'radio', 'aria-checked': String(JSON.stringify(track) === cur),
    text: label, onclick: () => applyCc({ track }),
  });
  const list = [el('div', { class: 'reasons' }, opt('Off', null))];
  if (!tracks.length) {
    list.push(el('p', { class: 'muted', text: ccNote || 'This video has no captions on YouTube.' }));
  } else {
    list[0].append(...tracks.map((t) => opt(t.displayName || t.languageName || t.languageCode, { languageCode: t.languageCode })));
    const base = tracks[0].languageCode;
    list.push(el('p', { class: 'muted small-text', text: 'Auto-translate (by YouTube)' }),
      el('div', { class: 'reasons' }, CC_LANGS.filter(([c]) => !tracks.some((t) => t.languageCode === c))
        .map(([c, name]) => opt(name, { languageCode: base, translationLanguage: { languageCode: c, languageName: name } }))));
  }
  $('ccList').replaceChildren(...list);
}
$('npCc').addEventListener('click', openCaptions);
document.querySelectorAll('[data-close-cc]').forEach((b) => b.addEventListener('click', () => { $('ccSheet').hidden = true; }));

// ---- Vimeo: Vimeo's own player, driven through its official player API ----
let vm = null, vmReady = false, vmApiPromise = null, vmId = null;
const vmState = { t: 0, d: NaN, paused: true };
function loadVimeoApi() {
  if (vmApiPromise) return vmApiPromise;
  vmApiPromise = new Promise((resolve, reject) => {
    const s = el('script', { src: 'https://player.vimeo.com/api/player.js' });
    s.onload = resolve; s.onerror = () => { vmApiPromise = null; reject(new Error('Vimeo player failed to load')); };
    document.head.append(s);
  });
  return vmApiPromise;
}
async function ensureVimeo(id) {
  await loadVimeoApi();
  if (!vm) {
    vm = new Vimeo.Player('vmPlayer', { id: Number(id), playsinline: true, dnt: true, title: false, byline: false, portrait: false });
    vmId = id;
    vm.on('timeupdate', (d) => { vmState.t = d.seconds; vmState.d = d.duration; });
    vm.on('play', () => { vmState.paused = false; onVimeoUser('play'); });
    vm.on('pause', () => { vmState.paused = true; onVimeoUser('pause'); });
    vm.on('seeked', (d) => { vmState.t = d.seconds; onVimeoUser('seek'); });
    vm.on('ended', () => { vmState.paused = true; if (S.state && S.state.media && S.state.media.kind === 'vimeo') send('control', { action: 'next', src: S.state.media.src }); });
    await vm.ready();
    vmReady = true;
  } else if (vmId !== id) {
    vmReady = false; vmState.t = 0; vmState.paused = true;
    await vm.loadVideo(Number(id));
    vmId = id; vmReady = true;
  }
  applyVolume();
}
// Someone used Vimeo's own buttons: copy that to the whole room (like YouTube).
function onVimeoUser(what) {
  if (!S.state || !S.state.media || S.state.media.kind !== 'vimeo' || !vmReady) return;
  if (Date.now() - lastApply < 1500) return; // that change was us
  if (what === 'pause' && S.state.playing) send('control', { action: 'pause', pos: vmState.t });
  else if (what === 'play' && !S.state.playing) send('control', { action: 'play', pos: vmState.t });
  else if (what === 'seek' && Math.abs(vmState.t - expectedPos()) > 2) send('control', { action: 'seek', pos: vmState.t });
}

function loadTwitchApi() {
  if (twApiPromise) return twApiPromise;
  twApiPromise = new Promise((resolve, reject) => {
    const s = el('script', { src: 'https://player.twitch.tv/js/embed/v1.js' });
    s.onload = resolve; s.onerror = () => { twApiPromise = null; reject(new Error('Twitch player failed to load')); };
    document.head.append(s);
  });
  return twApiPromise;
}
async function ensureTwitch(channel) {
  await loadTwitchApi();
  if (!tw) {
    tw = new Twitch.Player('twPlayer', { channel, parent: [location.hostname], width: '100%', height: '100%', autoplay: true, muted: false });
    tw.addEventListener(Twitch.Player.READY, () => { twReady = true; applyVolume(); });
  } else if (twChannel !== channel) { tw.setChannel(channel); }
  twChannel = channel;
}

audio.addEventListener('ended', () => { if (S.state && S.state.media) send('control', { action: 'next', src: S.state.media.src }); });
audio.addEventListener('error', () => { if (S.state && S.state.media && ['audio', 'video'].includes(S.state.media.kind) && audio.src) toast(S.state.media.kind === 'video' ? 'This film couldn’t be loaded' : 'This episode couldn’t be loaded'); });

const P = {
  kind() { return S.state && S.state.media ? S.state.media.kind : null; },
  time() {
    const k = this.kind();
    if (k === 'twitch') return 0;
    if (k === 'vimeo') return vmState.t;
    return k === 'youtube' ? (ytReady && yt.getCurrentTime ? yt.getCurrentTime() : 0) : audio.currentTime;
  },
  duration() {
    const k = this.kind();
    if (k === 'twitch') return NaN;
    if (k === 'vimeo') return vmState.d;
    return k === 'youtube' ? (ytReady && yt.getDuration ? yt.getDuration() : NaN) : audio.duration;
  },
  paused() {
    const k = this.kind();
    if (k === 'twitch') return !twReady || tw.isPaused();
    if (k === 'vimeo') return !vmReady || vmState.paused;
    if (k === 'youtube') { if (!ytReady) return true; const s = yt.getPlayerState(); return s !== 1 && s !== 3; }
    return audio.paused;
  },
};

function expectedPos() {
  const st = S.state;
  if (!st || !st.media) return 0;
  return st.playing ? st.pos + (serverNow() - st.at) / 1000 : st.pos;
}

let currentSrc = null;
async function applyState(st) {
  S.state = st;
  const media = st && st.media;
  renderNow();
  if (!media) { audio.pause(); return; }
  if (media.src !== currentSrc) {
    currentSrc = media.src;
    const k = media.kind;
    // stop whatever was playing before
    if (k !== 'youtube' && yt && ytReady) yt.stopVideo();
    if (k !== 'twitch' && tw && twReady) tw.pause();
    if (k !== 'vimeo' && vm && vmReady) vm.pause().catch(() => {});
    if (k === 'youtube' || k === 'twitch' || k === 'vimeo') { audio.pause(); audio.removeAttribute('src'); audio.load(); }
    // show the right screen: cover art, film, YouTube or Twitch
    $('art').hidden = k !== 'audio';
    audio.hidden = k !== 'video';
    $('npFs').hidden = k !== 'video';
    $('ytWrap').hidden = k !== 'youtube';
    $('twWrap').hidden = k !== 'twitch';
    $('vmWrap').hidden = k !== 'vimeo';
    $('np').classList.toggle('parked', k !== 'audio');
    if (k === 'audio' || k === 'video') audio.src = media.src;
    else if (k === 'youtube') await ensureYouTube(media.src);
    else if (k === 'vimeo') { try { await ensureVimeo(media.src); } catch (e) { toast(e.message || 'This Vimeo video can’t play here'); } }
    else {
      try { await ensureTwitch(media.src); } catch (e) { toast(e.message); }
    }
    updateMediaSession(media);
  }
  sync(true);
}

// Full screen for classic films (YouTube's own player has its own button). The room's play, seek and volume
// still work; iPhones use their own full-screen player, which pauses and plays for you only until you close it.
$('npFs').addEventListener('click', () => {
  try {
    if (audio.requestFullscreen) audio.requestFullscreen();
    else if (audio.webkitEnterFullscreen) audio.webkitEnterFullscreen();
    else if (audio.webkitRequestFullscreen) audio.webkitRequestFullscreen();
  } catch (_) { toast('Full screen isn’t available here'); }
});

let unlocked = false, askedForSound = false;
function unlockAudio() {
  // runs inside a tap so phones allow sound later
  if (!unlocked) { unlocked = true; try { audio.play().catch(() => {}); audio.pause(); } catch (_) { /* ignore */ } }
  getAudioCtx();
}

// A jump in YouTube's position that neither time passing nor Huddle explains is a seek by hand.
// (A stall from a slow connection doesn't jump, it just falls behind, so it isn't mistaken for one.)
let ytSample = null;
function ytSeekedByHand() {
  const now = Date.now(), cur = P.time(), prev = ytSample;
  if (!prev || prev.src !== S.state.media.src || now - lastApply < 1500) return false;
  const moved = cur - prev.t, expected = P.paused() ? 0 : (now - prev.at) / 1000;
  if (Math.abs(moved - expected) < 3) return false;
  ytSample = { t: cur, at: now, src: prev.src };
  lastApply = now;
  send('control', { action: 'seek', pos: cur });
  return true;
}

function sync(force) {
  const st = S.state;
  if (!st || !st.media) return;
  const kind = st.media.kind;
  if (kind === 'youtube' && !ytReady) return;
  if (kind === 'vimeo' && !vmReady) return;
  if (kind === 'twitch') {
    // live: everyone is already at "now", so only play/pause matters
    if (!twReady) return;
    if (st.playing && tw.isPaused()) tw.play(); else if (!st.playing && !tw.isPaused()) tw.pause();
    applyVolume();
    setSync(st.playing ? '● Live together' : 'Paused for everyone', st.playing ? 'ok' : 'warn');
    return;
  }
  // Someone used YouTube's own timeline: the position jumped without us moving it, so move everyone there.
  if (kind === 'youtube' && !force && ytSeekedByHand()) return;
  const want = expectedPos();
  const drift = Math.abs(P.time() - want);
  if (force || drift > 1.0) {
    if (kind === 'youtube') { lastApply = Date.now(); yt.seekTo(want, true); }
    else if (kind === 'vimeo') { lastApply = Date.now(); vmState.t = want; vm.setCurrentTime(want).catch(() => {}); }
    else { try { audio.currentTime = want; } catch (_) { /* not ready */ } }
  }
  if (st.playing && P.paused()) {
    if (kind === 'youtube') { lastApply = Date.now(); yt.playVideo(); }
    else if (kind === 'vimeo') { lastApply = Date.now(); vm.play().catch(() => { $('unlock').hidden = false; }); }
    else audio.play().then(() => { $('unlock').hidden = true; }).catch(() => {
      $('unlock').hidden = false;
      if (!askedForSound) { askedForSound = true; openOverlay('np'); } // show the "turn on sound" button once
    });
  } else if (!st.playing && !P.paused()) {
    if (kind === 'youtube') { lastApply = Date.now(); yt.pauseVideo(); }
    else if (kind === 'vimeo') { lastApply = Date.now(); vm.pause().catch(() => {}); }
    else audio.pause();
  }
  ytSample = kind === 'youtube' ? { t: P.time(), at: Date.now(), src: st.media.src } : null;
  applyVolume();
  if (st.playing) setSync(drift < 1.2 ? 'In sync' : 'Syncing…', drift < 1.2 ? 'ok' : 'warn');
  else setSync('Paused for everyone', 'warn');
}
setInterval(() => sync(false), 1000);
$('unlockBtn').addEventListener('click', () => { unlocked = false; unlockAudio(); sync(true); });
function setSync(text, cls) { const b = $('syncBadge'); b.textContent = text; b.className = 'sync ' + (cls || ''); }

function updateMediaSession(m) {
  if (!('mediaSession' in navigator)) return;
  try {
    navigator.mediaSession.metadata = new MediaMetadata({ title: m.title, artist: m.show || '', album: 'Huddle', artwork: safeImg(m.art) ? [{ src: m.art, sizes: '600x600' }] : [] });
    navigator.mediaSession.setActionHandler('play', () => send('control', { action: 'play', pos: P.time() }));
    navigator.mediaSession.setActionHandler('pause', () => send('control', { action: 'pause', pos: P.time() }));
  } catch (_) { /* not supported */ }
}

/* ---- now playing + mini player UI ---- */
function renderNow() {
  const m = S.state && S.state.media;
  $('mini').hidden = !m;
  const live = !!m && m.kind === 'twitch';
  $('playBtn').disabled = !m; $('back15').disabled = !m || live; $('fwd30').disabled = !m || live;
  $('progress').hidden = live;
  $('npCc').hidden = !m || m.kind !== 'youtube';
  const short = !!(m && m.short);
  $('np').classList.toggle('is-short', short);
  // Nothing covers YouTube's player (its rules); swiping works on everything below the video.
  $('swipeLayer').hidden = true; $('shortHint').hidden = !short;
  $('shortHint').textContent = ytPlayedOnce ? 'Swipe up for the next short' : 'Tap the video to start';
  $('npCc').classList.toggle('cam-on', !!(ccPref() && ccPref().track));
  if (!m) return;
  const playing = S.state.playing;
  const art = $('art');
  art.replaceChildren(safeImg(m.art) ? img(m.art) : el('span', { html: ICON.music }));
  $('npBg').style.backgroundImage = cssUrl(m.art);
  $('nowKind').textContent = m.kind === 'twitch' ? '● Live together' : m.kind === 'audio' ? 'Listening together' : 'Watching together';
  $('nowTitle').textContent = m.title;
  $('nowShow').textContent = m.show || '';
  $('miniArt').replaceChildren(safeImg(m.art) ? img(m.art) : el('span'));
  $('miniTitle').textContent = m.title;
  $('miniShow').textContent = m.show || '';
  for (const b of [$('playBtn'), $('miniPlay')]) {
    b.innerHTML = playing ? ICON.pause : ICON.play;
    b.setAttribute('aria-label', playing ? 'Pause for everyone' : 'Play for everyone');
  }
}

function togglePlay() {
  unlockAudio();
  if (!S.state || !S.state.media) return;
  send('control', { action: S.state.playing ? 'pause' : 'play', pos: P.time() });
}
$('playBtn').addEventListener('click', togglePlay);
$('miniPlay').addEventListener('click', togglePlay);
$('back15').addEventListener('click', () => send('control', { action: 'seek', pos: Math.max(0, P.time() - 15) }));
$('fwd30').addEventListener('click', () => send('control', { action: 'seek', pos: P.time() + 30 }));

// drag / tap to seek
(function setupSeek() {
  const bar = $('progress');
  let dragging = false, frac = 0;
  const fracAt = (x) => { const r = bar.getBoundingClientRect(); return Math.max(0, Math.min(1, (x - r.left) / r.width)); };
  bar.addEventListener('pointerdown', (e) => { dragging = true; bar.setPointerCapture(e.pointerId); frac = fracAt(e.clientX); drawProgress(frac); });
  bar.addEventListener('pointermove', (e) => { if (dragging) { frac = fracAt(e.clientX); drawProgress(frac); } });
  bar.addEventListener('pointerup', () => {
    if (!dragging) return; dragging = false;
    const d = P.duration();
    if (!Number.isFinite(d) || d <= 0) return toast('Still loading, try again in a second');
    send('control', { action: 'seek', pos: Math.min(d - 1, frac * d) });
  });
  bar.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight') { e.preventDefault(); send('control', { action: 'seek', pos: P.time() + 10 }); }
    if (e.key === 'ArrowLeft') { e.preventDefault(); send('control', { action: 'seek', pos: Math.max(0, P.time() - 10) }); }
  });
  setupSeek.isDragging = () => dragging;
})();

function drawProgress(frac) {
  const pct = (frac * 100).toFixed(2) + '%';
  $('progressFill').style.width = pct;
  $('progressKnob').style.left = pct;
  $('miniFill').style.width = pct;
}

function tick() {
  const m = S.state && S.state.media;
  if (m) {
    const pos = Math.max(0, P.time() || expectedPos());
    const d = P.duration();
    $('tNow').textContent = m.kind === 'twitch' ? '' : fmt(pos);
    $('tDur').textContent = Number.isFinite(d) && d > 0 ? '-' + fmt(d - pos) : (m.kind === 'audio' ? '0:00' : 'Live');
    const frac = Number.isFinite(d) && d > 0 ? Math.min(1, pos / d) : 0;
    if (!document.querySelector('#progress:active')) drawProgress(frac);
    $('progress').setAttribute('aria-valuenow', Math.round(frac * 100));
  }
  renderMeters();
  requestAnimationFrame(tick);
}
requestAnimationFrame(tick);

$('volume').value = Number(store.get('lr.vol') || 80);
S.volume = $('volume').value / 100;
$('volume').addEventListener('input', (e) => { S.volume = e.target.value / 100; store.set('lr.vol', e.target.value); applyVolume(); });
$('duckToggle').addEventListener('change', (e) => { S.duck = e.target.checked; applyVolume(); });

let ducked = false;
function applyVolume() {
  const v = S.volume * (ducked && S.duck ? 0.3 : 1);
  audio.volume = Math.max(0, Math.min(1, v));
  if (yt && ytReady && yt.setVolume) yt.setVolume(Math.round(v * 100));
  if (tw && twReady) tw.setVolume(Math.max(0, Math.min(1, v)));
  if (vm && vmReady) vm.setVolume(Math.max(0, Math.min(1, v))).catch(() => {});
}

/* =========================================================================
   Voice: a direct WebRTC call between everyone in the room
   ========================================================================= */
let localStream = null, audioCtx = null;
let camStream = null, camTrack = null;
const videoEls = new Map(); // peerId -> <video>, reused across re-renders so playback never restarts
const pcs = new Map();        // peerId -> { pc, audioEl, pending }
const analysers = new Map();  // peerId|'self' -> AnalyserNode

function getAudioCtx() {
  if (!audioCtx) { try { audioCtx = new (window.AudioContext || window.webkitAudioContext)(); } catch (_) { /* none */ } }
  if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
  return audioCtx;
}

async function startMic() {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { updateVoiceUi(); return; }
  try {
    localStream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    watchLevel(localStream, 'self');
    setMicEnabled();
  } catch (_) {
    localStream = null;
    toast('Mic is off. You can still listen and chat.');
  }
  updateVoiceUi();
}

function watchLevel(stream, id) {
  const ctx = getAudioCtx(); if (!ctx) return;
  try {
    const src = ctx.createMediaStreamSource(stream);
    const an = ctx.createAnalyser(); an.fftSize = 512;
    src.connect(an);
    analysers.set(id, an);
  } catch (_) { /* ignore */ }
}

const levelBuf = new Uint8Array(512);
function levelOf(an) {
  an.getByteTimeDomainData(levelBuf);
  let sum = 0;
  for (let i = 0; i < an.fftSize; i++) { const x = (levelBuf[i] - 128) / 128; sum += x * x; }
  return Math.sqrt(sum / an.fftSize);
}

const lastLoud = new Map();
const speakingNow = new Set();
function renderMeters() {
  let anyone = false;
  for (const [id, an] of analysers) {
    const key = id === 'self' ? S.me : id;
    const peer = S.peers.get(key);
    const silent = id === 'self' ? !micLive() : (peer && peer.muted);
    const lvl = silent ? 0 : levelOf(an);
    if (lvl > 0.035) lastLoud.set(key, performance.now());
    const speaking = performance.now() - (lastLoud.get(key) || 0) < 350;
    if (speaking) anyone = true;
    if (speaking !== speakingNow.has(key)) {
      if (speaking) speakingNow.add(key); else speakingNow.delete(key);
      updateGaze();
      document.querySelectorAll('[data-peer="' + CSS.escape(key || '') + '"]').forEach((n) => {
        n.classList.toggle('speaking', speaking);
        const st = n.querySelector('.person-status');
        if (st) st.textContent = speaking ? 'Talking…' : st.dataset.base;
      });
    }
  }
  if (anyone !== ducked) { ducked = anyone; applyVolume(); }
}

function micLive() { return !!localStream && !S.muted && (S.ptt ? S.talking : true); }
function setMicEnabled() {
  if (localStream) localStream.getAudioTracks().forEach((t) => { t.enabled = micLive(); });
  updateVoiceUi();
}
function updateVoiceUi() {
  for (const b of [$('muteBtn'), $('npMute')]) {
    b.innerHTML = S.muted ? ICON.micOff : ICON.mic;
    b.classList.toggle('on', S.muted);
    b.setAttribute('aria-pressed', S.muted);
    b.setAttribute('aria-label', S.muted ? 'Unmute microphone' : 'Mute microphone');
  }
  for (const b of [$('camBtn'), $('npCam')]) {
    b.innerHTML = S.cam ? ICON.cam : ICON.camOff;
    b.classList.toggle('cam-on', S.cam);
    b.setAttribute('aria-pressed', S.cam);
    b.setAttribute('aria-label', S.cam ? 'Turn camera off' : 'Turn camera on');
  }
  const tb = $('talkBtn');
  tb.disabled = !localStream || !S.ptt;
  tb.classList.toggle('live', S.ptt && S.talking);
  tb.textContent = !localStream ? 'Mic off · listening only' : S.ptt ? (S.talking ? 'Talking…' : 'Hold to talk') : (S.muted ? 'You’re muted' : 'Mic is on');
  const n = [...pcs.values()].filter((x) => x.pc.connectionState === 'connected').length;
  $('voiceState').textContent = n ? 'Voice connected with ' + n + (n === 1 ? ' person' : ' people') + '. Wear headphones so the show doesn’t echo.' : 'Voice connects when friends join. Wear headphones so the show doesn’t echo.';
  const me = S.peers.get(S.me);
  if (me && me.muted !== S.muted) { me.muted = S.muted; }
  renderPeers();
}
function toggleMute() { S.muted = !S.muted; setMicEnabled(); send('mute', { on: S.muted }); }
$('muteBtn').addEventListener('click', toggleMute);
$('npMute').addEventListener('click', toggleMute);

async function toggleCam() {
  if (S.cam) {
    S.cam = false;
    for (const e of pcs.values()) if (e.videoTx) e.videoTx.sender.replaceTrack(null).catch(() => {});
    if (camStream) camStream.getTracks().forEach((t) => t.stop());
    camStream = null; camTrack = null; forgetVideos(S.me);
  } else {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return toast('This browser can’t use the camera');
    try {
      camStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 480 }, height: { ideal: 640 }, frameRate: { ideal: 24 } } });
    } catch (_) { return toast('Camera is blocked. Allow it in your browser settings.'); }
    camTrack = camStream.getVideoTracks()[0];
    S.cam = true;
    for (const e of pcs.values()) if (e.videoTx) e.videoTx.sender.replaceTrack(camTrack).catch(() => {});
  }
  const me = S.peers.get(S.me);
  if (me) me.cam = S.cam;
  send('cam', { on: S.cam });
  updateVoiceUi();
}
$('camBtn').addEventListener('click', toggleCam);
$('npCam').addEventListener('click', toggleCam);
$('pttToggle').addEventListener('change', (e) => { S.ptt = e.target.checked; S.talking = false; setMicEnabled(); });
function talk(on) { if (!S.ptt || !localStream) return; S.talking = on; setMicEnabled(); }
$('talkBtn').addEventListener('pointerdown', (e) => { e.preventDefault(); talk(true); });
['pointerup', 'pointerleave', 'pointercancel'].forEach((t) => $('talkBtn').addEventListener(t, () => talk(false)));
$('talkBtn').addEventListener('contextmenu', (e) => e.preventDefault());
const typing = () => { const a = document.activeElement; return a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA'); };
document.addEventListener('keydown', (e) => { if (e.code === 'Space' && S.ptt && !typing() && !e.repeat) { e.preventDefault(); talk(true); } });
document.addEventListener('keyup', (e) => { if (e.code === 'Space' && S.ptt && !typing()) { e.preventDefault(); talk(false); } });

function callPeer(id, initiator) {
  if (pcs.has(id)) return pcs.get(id);
  const pc = new RTCPeerConnection({ iceServers: S.config.iceServers });
  const entry = { pc, audioEl: null, pending: [] };
  pcs.set(id, entry);
  if (localStream) localStream.getTracks().forEach((t) => pc.addTrack(t, localStream));
  else pc.addTransceiver('audio', { direction: 'recvonly' });
  // A video slot is always negotiated, so turning a camera on/off later is just a track swap.
  if (initiator) {
    entry.videoTx = pc.addTransceiver('video', { direction: 'sendrecv' });
    if (camTrack) entry.videoTx.sender.replaceTrack(camTrack).catch(() => {});
  }

  pc.onicecandidate = (e) => { if (e.candidate) send('signal', { to: id, data: { ice: e.candidate } }); };
  pc.ontrack = (e) => {
    if (e.track.kind === 'video') {
      entry.videoStream = new MediaStream([e.track]);
      renderPeers();
      return;
    }
    const stream = e.streams[0] || new MediaStream([e.track]);
    if (!entry.audioEl) { entry.audioEl = el('audio', { autoplay: true, playsinline: true }); document.body.append(entry.audioEl); }
    entry.audioEl.srcObject = stream;
    entry.audioEl.play().catch(() => { $('unlock').hidden = false; });
    watchLevel(stream, id);
  };
  pc.onconnectionstatechange = () => {
    if (pc.connectionState === 'failed') toast('Voice couldn’t connect on this network');
    updateVoiceUi();
  };
  if (initiator) {
    (async () => {
      try {
        await pc.setLocalDescription(await pc.createOffer());
        send('signal', { to: id, data: { sdp: pc.localDescription } });
      } catch (_) { /* ignore */ }
    })();
  }
  return entry;
}

async function onSignal(from, data) {
  if (!data) return;
  const entry = pcs.get(from) || callPeer(from, false);
  const pc = entry.pc;
  try {
    if (data.sdp) {
      await pc.setRemoteDescription(data.sdp);
      for (const c of entry.pending.splice(0)) await pc.addIceCandidate(c).catch(() => {});
      if (data.sdp.type === 'offer') {
        if (!entry.videoTx) {
          entry.videoTx = pc.getTransceivers().find((t) => t.receiver.track && t.receiver.track.kind === 'video') || null;
          if (entry.videoTx) {
            entry.videoTx.direction = 'sendrecv';
            if (camTrack) await entry.videoTx.sender.replaceTrack(camTrack).catch(() => {});
          }
        }
        await pc.setLocalDescription(await pc.createAnswer());
        send('signal', { to: from, data: { sdp: pc.localDescription } });
      }
    } else if (data.ice) {
      if (pc.remoteDescription) await pc.addIceCandidate(data.ice).catch(() => {});
      else entry.pending.push(data.ice);
    }
  } catch (_) { /* ignore */ }
}

function closePeer(id) {
  const entry = pcs.get(id);
  if (!entry) return;
  try { entry.pc.close(); } catch (_) { /* ignore */ }
  if (entry.audioEl) entry.audioEl.remove();
  pcs.delete(id); analysers.delete(id); lastLoud.delete(id); speakingNow.delete(id); forgetVideos(id);
  updateVoiceUi();
}
function teardownAllPeers() { for (const id of [...pcs.keys()]) closePeer(id); }

/* ---- people ---- */
function initials(n) {
  const parts = String(n).replace(/[^\p{L}\p{N} _-]/gu, '').split(/[\s_-]+/).filter(Boolean);
  return ((parts[0] || '?')[0] + (parts[1] ? parts[1][0] : '')).toUpperCase();
}
// A person's picture: their chosen character, or their initials on their colour.
function avatar(p, extra) {
  const C = window.HuddleCharacters;
  if (C && C.has(p.avatar)) return el('span', { class: 'av char' + (extra ? ' ' + extra : ''), html: C.svg(p.avatar), 'aria-hidden': 'true' });
  const a = el('span', { class: 'av' + (extra ? ' ' + extra : ''), text: initials(p.name), 'aria-hidden': 'true' });
  a.style.background = p.color;
  return a;
}
function forgetVideos(id) { for (const k of [...videoEls.keys()]) if (k.startsWith(id + ':')) videoEls.delete(k); }

// The camera stream to show for a person, or null if their camera is off.
function streamFor(p) {
  if (p.id === S.me) return S.cam ? camStream : null;
  const e = pcs.get(p.id);
  return p.cam && e && e.videoStream ? e.videoStream : null;
}

// One <video> per person, kept and reused so re-rendering never interrupts it.
function videoFor(p, stream, cls, place) {
  const key = p.id + ':' + place;
  let v = videoEls.get(key);
  if (!v) {
    v = el('video', { autoplay: true, playsinline: true, muted: true });
    v.muted = true; // voices play through their own audio element
    videoEls.set(key, v);
  }
  if (v.srcObject !== stream) v.srcObject = stream;
  v.className = cls + (p.id === S.me ? ' mirror' : '');
  v.play().catch(() => {});
  return v;
}

// ---- Characters look at each other ----
// Everyone looks at whoever is talking; when nobody is, they glance around now and then.
const gaze = { focus: null, until: 0, waveUntil: 0, idle: new Map() };
function updateGaze() {
  const now = Date.now();
  for (const box of [$('people'), $('npFaces')]) {
    if (!box) continue;
    const items = [...box.querySelectorAll(':scope > [data-peer]')];
    const ids = items.map((n) => n.dataset.peer);
    const talker = ids.find((id) => speakingNow.has(id) && id !== S.me) || ids.find((id) => speakingNow.has(id));
    const focus = gaze.until > now && ids.includes(gaze.focus) ? gaze.focus : talker;
    const fi = ids.indexOf(focus);
    items.forEach((n, i) => {
      n.classList.toggle('waving', gaze.waveUntil > now);
      const av = n.querySelector('.av.char');
      if (!av) return;
      if (!av.style.getPropertyValue('--blink-delay')) av.style.setProperty('--blink-delay', (-Math.random() * 5).toFixed(2) + 's');
      let x = 0, y = 0;
      const idle = gaze.idle.get(ids[i]);
      if (fi >= 0 && fi !== i) x = fi > i ? 6 : -6;            // look toward the talker (or a newcomer)
      else if (fi === i) { x = 0; y = 0; }                     // the talker looks ahead
      else if (idle && idle.until > now) { x = idle.x; y = idle.y; } // a little glance
      av.style.setProperty('--look-x', x + 'px');
      av.style.setProperty('--look-y', y + 'px');
    });
  }
}
// Now and then, someone glances at a neighbour or looks down for a moment.
setInterval(() => {
  if (document.hidden || S.peers.size === 0) return;
  const ids = [...S.peers.keys()];
  const id = ids[Math.floor(Math.random() * ids.length)];
  const pick = [[6, 0], [-6, 0], [0, 5], [4, 4], [-4, 4]][Math.floor(Math.random() * 5)];
  gaze.idle.set(id, { x: pick[0], y: pick[1], until: Date.now() + 1600 });
  updateGaze();
  setTimeout(updateGaze, 1700);
}, 4500);
// Someone joined: everyone turns to them and waves hello.
function greet(id) {
  gaze.focus = id; gaze.until = Date.now() + 2500; gaze.waveUntil = Date.now() + 1900;
  updateGaze();
  setTimeout(updateGaze, 2000);
  setTimeout(updateGaze, 2600);
}

function renderPeers() {
  const max = S.config.maxPeers || 4;
  const list = [...S.peers.values()].sort((a, b) => (a.id === S.me ? -1 : b.id === S.me ? 1 : 0));

  // Room screen: a card per person, showing their camera when it's on
  const ul = $('people');
  ul.replaceChildren(...list.map((p) => {
    const isMe = p.id === S.me;
    const link = isMe ? null : pcs.get(p.id);
    const conn = link ? link.pc.connectionState : 'new';
    const base = p.muted ? 'Muted'
      : isMe ? (localStream ? 'That’s you' : 'Listening only')
      : conn === 'connected' ? 'Listening' : conn === 'failed' ? 'No voice' : 'Connecting…';
    const status = el('span', { class: 'person-status', text: speakingNow.has(p.id) ? 'Talking…' : base });
    status.dataset.base = base;
    const stream = streamFor(p);
    return el('li', { class: 'person' + (stream ? ' has-cam' : '') + (p.muted ? ' is-muted' : '') + (speakingNow.has(p.id) ? ' speaking' : ''), 'data-peer': p.id },
      stream ? videoFor(p, stream, 'cam-video', 'room') : avatar(p),
      el('span', { class: 'person-name', text: isMe ? p.name + ' (you)' : p.name }), status,
      isMe ? null : el('button', { class: 'report-btn', 'aria-label': 'Report ' + p.name, title: 'Report', html: ICON.flag, onclick: () => openReport(p) }));
  }));
  for (let i = list.length; i < max; i++) {
    ul.append(el('li', { class: 'person slot' }, el('span', { class: 'av', text: '+', 'aria-hidden': 'true' }),
      el('span', { class: 'person-name', text: 'Open seat' }), el('button', { class: 'btn small', text: 'Invite', onclick: invite })));
  }
  $('peerCount').textContent = list.length + '/' + max;

  // Now playing: a strip of faces under the artwork
  const faces = list.map((p) => {
    const stream = streamFor(p);
    return el('div', { class: 'face' + (speakingNow.has(p.id) ? ' speaking' : ''), 'data-peer': p.id },
      stream ? videoFor(p, stream, '', 'np') : avatar(p),
      p.muted ? el('span', { class: 'face-flag', html: ICON.micSmall, title: 'Muted' }) : null,
      el('span', { class: 'face-name', text: p.id === S.me ? 'You' : p.name }));
  });
  for (let i = list.length; i < max; i++) {
    faces.push(el('button', { class: 'face empty-seat', 'aria-label': 'Invite a friend', text: '+', onclick: invite }));
  }
  $('npFaces').replaceChildren(...faces);
  updateGaze();
}

updateVoiceUi();
})();
