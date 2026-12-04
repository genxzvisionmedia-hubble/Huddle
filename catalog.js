// Browsable catalogs beyond podcasts:
//   - Movies: free, public-domain feature films from the Internet Archive (no key needed)
//   - Live:   popular live streams on Twitch (needs a free TWITCH_CLIENT_ID / TWITCH_CLIENT_SECRET)

'use strict';

const cache = new Map(); // key -> { t, data }
async function cached(key, ms, fn) {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.t < ms) return hit.data;
  const data = await fn();
  cache.set(key, { t: Date.now(), data });
  if (cache.size > 500) cache.delete(cache.keys().next().value);
  return data;
}

async function getJSON(url, opts) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 12000);
  try {
    const r = await fetch(url, Object.assign({ signal: ctrl.signal }, opts));
    if (!r.ok) throw Object.assign(new Error('Lookup failed (' + r.status + ')'), { status: 502 });
    return await r.json();
  } finally { clearTimeout(timer); }
}

const text = (v) => (Array.isArray(v) ? v[0] : v) == null ? '' : String(Array.isArray(v) ? v[0] : v);
const stripHtml = (s) => text(s).replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]+>/g, '')
  .replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>')
  .replace(/\s+/g, ' ').trim();

// ---------------- Movies (Internet Archive) ----------------
const MOVIE_SHELVES = {
  popular: { name: 'Most watched', q: '' },
  comedy: { name: 'Comedy', q: 'subject:(comedy)' },
  horror: { name: 'Horror', q: 'subject:(horror)' },
  scifi: { name: 'Sci-Fi', q: 'subject:("science fiction" OR sci-fi)' },
  noir: { name: 'Film Noir', q: 'subject:(noir)' },
  mystery: { name: 'Mystery & Crime', q: 'subject:(mystery OR crime)' },
  western: { name: 'Westerns', q: 'subject:(western)' },
  action: { name: 'Action & Adventure', q: 'subject:(action OR adventure)' },
  drama: { name: 'Drama', q: 'subject:(drama)' },
  romance: { name: 'Romance', q: 'subject:(romance)' },
  cartoons: { name: 'Cartoons', q: 'subject:(cartoon OR animation)', collection: 'animationandcartoons' },
  silent: { name: 'Silent Films', q: 'subject:(silent)' },
};

const posterOf = (id) => 'https://archive.org/services/img/' + encodeURIComponent(id);

const MOVIE_PAGE = 40;
// How the Internet Archive labels each language, so a viewer's own films come first.
const ARCHIVE_LANG = {
  es: 'spanish OR spa OR español', pt: 'portuguese OR por', fr: 'french OR fre OR fra', de: 'german OR ger OR deu', it: 'italian OR ita',
  ja: 'japanese OR jpn', ko: 'korean OR kor', ar: 'arabic OR ara', tr: 'turkish OR tur', ru: 'russian OR rus', hi: 'hindi OR hin', id: 'indonesian OR ind',
};

async function movieShelf(key, page, search, hl) {
  const local = ARCHIVE_LANG[hl];
  if (local) {
    // The viewer's language first; fall back to everything when there are too few films in it.
    const mine = await movieShelfIn(key, page, search, local).catch(() => null);
    if (mine && (mine.movies.length >= 8 || (parseInt(page, 10) || 1) > 1)) return mine;
  }
  return movieShelfIn(key, page, search, '');
}

// The Archive's film collection includes old adult and exploitation titles. Huddle is for ages 13 and up,
// so they're kept out twice: by the search itself, and by checking each film's title, tags and description.
// Words that start an adult word (nude, nudist, nudity…) and whole words that are adult on their own.
const ADULT_STEMS = ['nud', 'naked', 'erot', 'érot', 'sexplo', 'sexy', 'porn', 'xxx', 'striptease', 'stripper', 'burlesq', 'desnud', 'lust',
  'seduc', 'prostitu', 'brothel', 'orgy', 'orgies', 'topless', 'lingerie', 'softcore', 'grindhouse', 'playboy', 'hooker', 'nackt', 'nsfw'];
const ADULT_EXACT = ['sex', 'sexo', 'sexe', 'stag', 'peep', 'adult', 'adults', 'nu', 'nue', 'x-rated', 'exploitation', 'pin-up', 'pinup'];
const ADULT_RX = new RegExp('(^|[^\\p{L}])((' + ADULT_STEMS.join('|') + ')\\p{L}*|(' + ADULT_EXACT.map((w) => w.replace('-', '[- ]?')).join('|') + '))(?=$|[^\\p{L}])', 'iu');
const ADULT_QUERY = 'NOT subject:(nudity OR nude OR erotic OR erotica OR sexploitation OR exploitation OR adult OR striptease OR burlesque OR stag OR nudist OR sex OR porn) ' +
  'AND NOT title:(nude OR nudist OR erotic OR sexploitation OR striptease OR burlesque OR stag OR sex OR porn) ' +
  'AND NOT description:(nudity OR nude OR nudist OR erotic OR sexploitation OR striptease OR pornographic)';
const text2 = (v) => (Array.isArray(v) ? v.join(' ') : String(v || ''));
const isAdult = (d) => ADULT_RX.test([text2(d.title), text2(d.subject), text2(d.description)].join(' '));

async function movieShelfIn(key, page, search, language) {
  const s = MOVIE_SHELVES[key];
  if (!s) throw Object.assign(new Error('Unknown category'), { status: 404 });
  const p = Math.max(1, Math.min(50, parseInt(page, 10) || 1));
  const words = String(search || '').replace(/[^\p{L}\p{N} ]+/gu, ' ').trim().slice(0, 80);
  return cached('movies:' + key + ':' + p + ':' + words + ':' + language, 12 * 3600 * 1000, async () => {
    const q = ['collection:(' + (s.collection || 'feature_films') + ')', 'mediatype:(movies)', s.q,
      words && '(title:(' + words + ') OR description:(' + words + '))', language && 'language:(' + language + ')', ADULT_QUERY,
      // Films up to 1959: Hollywood's rules of the time banned nudity, and explicit films mostly came later
      'year:[1900 TO 1959]'].filter(Boolean).join(' AND ');
    const u = 'https://archive.org/advancedsearch.php?q=' + encodeURIComponent(q) +
      '&fl[]=identifier&fl[]=title&fl[]=year&fl[]=description&fl[]=subject&sort[]=downloads+desc&rows=' + MOVIE_PAGE + '&page=' + p + '&output=json';
    const j = await getJSON(u);
    const docs = (j.response && j.response.docs) || [];
    const total = Number(j.response && j.response.numFound) || 0;
    return {
      key, name: s.name,
      movies: docs.filter((d) => d.identifier && !isAdult(d)).map((d) => ({
        id: String(d.identifier),
        title: text(d.title) || String(d.identifier),
        year: text(d.year),
        about: stripHtml(d.description).slice(0, 300),
        poster: posterOf(d.identifier),
      })),
      next: p * MOVIE_PAGE < total && p < 50 ? String(p + 1) : null,
    };
  });
}

// Full details plus the actual video file to play.
async function movieDetails(id) {
  if (!/^[A-Za-z0-9._-]{1,120}$/.test(String(id || ''))) throw Object.assign(new Error('Bad movie'), { status: 400 });
  return cached('movie:' + id, 24 * 3600 * 1000, async () => {
    const j = await getJSON('https://archive.org/metadata/' + encodeURIComponent(id));
    const md = j.metadata || {};
    if (isAdult(md)) throw Object.assign(new Error('This film isn’t available on Huddle.'), { status: 404 });
    const files = (j.files || []).filter((f) => /\.mp4$/i.test(f.name || ''));
    // prefer a full-quality h.264 file, then any mp4
    files.sort((a, b) => rank(b) - rank(a));
    function rank(f) { return (/h\.264/i.test(f.format) ? 3 : 0) + (/512kb/i.test(f.format) ? -1 : 0) + Math.min(2, Number(f.height || 0) / 400); }
    const f = files[0];
    if (!f) throw Object.assign(new Error('This film has no playable video.'), { status: 404 });
    return {
      id,
      title: text(md.title) || id,
      year: text(md.year || md.date).slice(0, 4),
      runtime: text(md.runtime),
      about: stripHtml(md.description).slice(0, 1500),
      poster: posterOf(id),
      src: 'https://archive.org/download/' + encodeURIComponent(id) + '/' + f.name.split('/').map(encodeURIComponent).join('/'),
    };
  });
}

// ---------------- Live (Twitch) ----------------
const LIVE_SHELVES = {
  top: { name: 'Popular right now', game: null },
  chatting: { name: 'Just Chatting', game: 'Just Chatting' },
  podcasts: { name: 'Talk Shows & Podcasts', game: 'Talk Shows & Podcasts' },
  music: { name: 'Music', game: 'Music' },
  sports: { name: 'Sports', game: 'Sports' },
  irl: { name: 'IRL', game: 'IRL' },
  fortnite: { name: 'Fortnite', game: 'Fortnite' },
  gta: { name: 'GTA V', game: 'Grand Theft Auto V' },
  minecraft: { name: 'Minecraft', game: 'Minecraft' },
  cod: { name: 'Call of Duty', game: 'Call of Duty: Warzone' },
  valorant: { name: 'Valorant', game: 'VALORANT' },
  lol: { name: 'League of Legends', game: 'League of Legends' },
};

const twitchEnabled = () => !!(process.env.TWITCH_CLIENT_ID && process.env.TWITCH_CLIENT_SECRET);
let twitchToken = null; // { value, expires }

async function twitch(path) {
  if (!twitchEnabled()) throw Object.assign(new Error('Live streams aren’t set up on this server yet.'), { status: 404 });
  if (!twitchToken || twitchToken.expires < Date.now() + 60000) {
    const r = await fetch('https://id.twitch.tv/oauth2/token?client_id=' + encodeURIComponent(process.env.TWITCH_CLIENT_ID) +
      '&client_secret=' + encodeURIComponent(process.env.TWITCH_CLIENT_SECRET) + '&grant_type=client_credentials', { method: 'POST' });
    if (!r.ok) throw Object.assign(new Error('Twitch sign-in failed. Check the Twitch keys.'), { status: 502 });
    const j = await r.json();
    twitchToken = { value: j.access_token, expires: Date.now() + (j.expires_in || 3600) * 1000 };
  }
  return getJSON('https://api.twitch.tv/helix/' + path, {
    headers: { 'Client-Id': process.env.TWITCH_CLIENT_ID, Authorization: 'Bearer ' + twitchToken.value },
  });
}

async function liveShelf(key) {
  const s = LIVE_SHELVES[key];
  if (!s) throw Object.assign(new Error('Unknown category'), { status: 404 });
  return cached('live:' + key, 3 * 60 * 1000, async () => {
    let q = 'streams?first=40';
    if (s.game) {
      const g = await cached('game:' + s.game, 7 * 24 * 3600 * 1000, () => twitch('games?name=' + encodeURIComponent(s.game)));
      const id = g.data && g.data[0] && g.data[0].id;
      if (!id) return { key, name: s.name, streams: [] };
      q += '&game_id=' + encodeURIComponent(id);
    }
    const j = await twitch(q);
    return {
      key, name: s.name,
      streams: (j.data || []).filter((x) => x.user_login).map((x) => ({
        channel: x.user_login,
        name: x.user_name || x.user_login,
        title: x.title || '',
        game: x.game_name || '',
        viewers: Number(x.viewer_count) || 0,
        thumb: String(x.thumbnail_url || '').replace('{width}', '640').replace('{height}', '360'),
        mature: !!x.is_mature,
      })).filter((x) => !x.mature),
    };
  });
}

module.exports = {
  movieShelves: () => Object.entries(MOVIE_SHELVES).map(([key, s]) => ({ key, name: s.name })),
  movieShelf, movieDetails,
  liveShelves: () => (twitchEnabled() ? Object.entries(LIVE_SHELVES).map(([key, s]) => ({ key, name: s.name })) : []),
  liveShelf,
};
