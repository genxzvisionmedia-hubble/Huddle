// Sports scores from ESPN's public scoreboard feed (free, no key).
// The feed is unofficial, so every field is read defensively and anything odd is dropped.

'use strict';

const LEAGUES = {
  nfl: { name: 'NFL', path: 'football/nfl', weekly: true },
  nba: { name: 'NBA', path: 'basketball/nba' },
  epl: { name: 'Premier League', path: 'soccer/eng.1' },
  ucl: { name: 'Champions League', path: 'soccer/uefa.champions' },
  laliga: { name: 'La Liga', path: 'soccer/esp.1' },
  seriea: { name: 'Serie A', path: 'soccer/ita.1' },
  bundesliga: { name: 'Bundesliga', path: 'soccer/ger.1' },
  ligue1: { name: 'Ligue 1', path: 'soccer/fra.1' },
  ligamx: { name: 'Liga MX', path: 'soccer/mex.1' },
  mls: { name: 'MLS', path: 'soccer/usa.1' },
  ncaaf: { name: 'College Football', path: 'football/college-football', weekly: true },
  mlb: { name: 'MLB', path: 'baseball/mlb' },
  nhl: { name: 'NHL', path: 'hockey/nhl' },
  // Shown only in the countries that follow them (see LOCAL).
  jpn1: { name: 'J1 League', path: 'soccer/jpn.1', only: true },
  kor1: { name: 'K League', path: 'soccer/kor.1', only: true },
  bra1: { name: 'Brasileirão', path: 'soccer/bra.1', only: true },
  arg1: { name: 'Liga Profesional Argentina', path: 'soccer/arg.1', only: true },
  col1: { name: 'Liga Colombiana', path: 'soccer/col.1', only: true },
  por1: { name: 'Primeira Liga', path: 'soccer/por.1', only: true },
  ned1: { name: 'Eredivisie', path: 'soccer/ned.1', only: true },
  tur1: { name: 'Süper Lig', path: 'soccer/tur.1', only: true },
  sau1: { name: 'Saudi Pro League', path: 'soccer/sau.1', only: true },
  aus1: { name: 'A-League', path: 'soccer/aus.1', only: true },
};

const cache = new Map(); // key -> { t, data }
async function cached(key, ms, fn) {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.t < ms) return hit.data;
  const data = await fn();
  cache.set(key, { t: Date.now(), data });
  return data;
}

async function getJSON(url) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 10000);
  try {
    const r = await fetch(url, { signal: ctrl.signal });
    if (!r.ok) throw Object.assign(new Error('Scores are unavailable right now.'), { status: 502 });
    return await r.json();
  } finally { clearTimeout(timer); }
}

const ymd = (d) => d.toISOString().slice(0, 10).replace(/-/g, '');
const str = (v, max = 80) => (typeof v === 'string' ? v.slice(0, max) : '');
const logo = (u) => (typeof u === 'string' && /^https:\/\/a\.espncdn\.com\//.test(u) ? u : '');

function team(c) {
  const t = (c && c.team) || {};
  return {
    name: str(t.shortDisplayName || t.displayName, 40),
    full: str(t.displayName, 60),
    abbr: str(t.abbreviation, 6),
    logo: logo(t.logo),
    score: /^\d{1,3}$/.test(String(c && c.score)) ? String(c.score) : '',
    winner: !!(c && c.winner),
  };
}

function game(e, leagueKey) {
  const comp = e && e.competitions && e.competitions[0];
  const type = (e && e.status && e.status.type) || {};
  const sides = (comp && comp.competitors) || [];
  const home = sides.find((c) => c.homeAway === 'home');
  const away = sides.find((c) => c.homeAway === 'away');
  if (!home || !away || !e.date) return null;
  const state = ['pre', 'in', 'post'].includes(type.state) ? type.state : 'pre';
  return {
    id: str(e.id, 20),
    league: leagueKey,
    leagueName: LEAGUES[leagueKey].name,
    date: str(e.date, 30),
    state,
    detail: str(type.shortDetail || type.detail, 40),
    home: team(home),
    away: team(away),
  };
}

// Live games first, then upcoming (soonest first), then finished (latest first).
const RANK = { in: 0, pre: 1, post: 2 };
function sortGames(list) {
  return list.sort((a, b) => RANK[a.state] - RANK[b.state] ||
    (a.state === 'post' ? b.date.localeCompare(a.date) : a.date.localeCompare(b.date)));
}

async function league(key) {
  const l = LEAGUES[key];
  if (!l) throw Object.assign(new Error('Unknown league'), { status: 404 });
  return cached('league:' + key, 2 * 60 * 1000, async () => {
    // Football boards already cover the whole week; other sports are asked for yesterday, today and tomorrow.
    const base = 'https://site.api.espn.com/apis/site/v2/sports/' + l.path + '/scoreboard';
    const now = Date.now();
    const urls = l.weekly ? [base] : [-1, 0, 1].map((d) => base + '?dates=' + ymd(new Date(now + d * 864e5)));
    const boards = await Promise.all(urls.map((u) => getJSON(u).catch(() => ({ events: [] }))));
    const seen = new Set();
    const games = boards.flatMap((j) => j.events || []).map((e) => game(e, key))
      .filter((g) => g && !seen.has(g.id) && seen.add(g.id));
    return { key, name: l.name, games: sortGames(games).slice(0, 30) };
  });
}

// "Live & today": games in progress, or starting/finishing within about 12 hours, across every league.
async function today(cc) {
  return cached('today:' + (cc || ''), 60 * 1000, async () => {
    const all = await Promise.all(orderFor(cc).map((k) => league(k).catch(() => ({ games: [] }))));
    const now = Date.now();
    const games = all.flatMap((x) => x.games)
      .filter((g) => g.state === 'in' || Math.abs(Date.parse(g.date) - now) < 12 * 3600 * 1000);
    return { key: 'today', name: 'Live & today', games: sortGames(games).slice(0, 30) };
  });
}

// Leagues people in each country care about most come first.
const LOCAL = {
  US: ['nfl', 'nba', 'ncaaf', 'mlb', 'nhl', 'mls'], CA: ['nhl', 'nba', 'nfl', 'mlb', 'mls'], MX: ['ligamx', 'nfl', 'laliga'],
  GB: ['epl', 'ucl'], IE: ['epl', 'ucl'], ES: ['laliga', 'ucl'], IT: ['seriea', 'ucl'], DE: ['bundesliga', 'ucl'], AT: ['bundesliga', 'ucl'],
  FR: ['ligue1', 'ucl'], BE: ['ligue1', 'ucl'], PT: ['por1', 'ucl'], BR: ['bra1', 'ucl'], AR: ['arg1', 'laliga', 'ucl'],
  CO: ['col1', 'laliga', 'ucl'], NL: ['ned1', 'ucl'], TR: ['tur1', 'ucl'], SA: ['sau1', 'ucl', 'epl'], AE: ['sau1', 'epl', 'ucl'],
  JP: ['jpn1', 'mlb', 'nba', 'epl'], KR: ['kor1', 'mlb', 'epl'], AU: ['aus1', 'epl', 'nba'],
};
function orderFor(cc) {
  const first = LOCAL[cc] || ['ucl', 'epl', 'laliga'];
  return [...new Set([...first, ...Object.keys(LEAGUES).filter((k) => !LEAGUES[k].only)])];
}

module.exports = {
  shelves: (cc) => [{ key: 'today', name: 'Live & today' }].concat(orderFor(cc).map((key) => ({ key, name: LEAGUES[key].name }))),
  shelf: (key, cc) => (key === 'today' ? today(cc) : league(key)),
};
