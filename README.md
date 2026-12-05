# Huddle

Watch and listen together: podcasts, YouTube, movies, anime and live sports with friends at the exact same moment, while you talk to each other.

Huddle is a phone-first web app. Open it in Chrome on Android or Safari on iPhone and add it to your home screen, and it runs full screen like a native app.

## Features

- **Browse like a streaming app** — a featured carousel with show descriptions, plus rows of cover art by category that you flip through page by page.
- **Categories** — Comedy, True Crime, News, Islamic, Sports, Technology and more. Tap one to see every top show in it.
- **Podcasts / YouTube switch** — the YouTube side has its own rows and categories: Video podcasts, Live now, Anime episodes, Anime movies, Anime in Spanish (dubbed, and subtitled), Comedy, Islamic, Interviews, Sports, News, Gaming, Music, Tech and True crime.
- **Movies** — free classic films (comedy, horror, sci-fi, noir, westerns, cartoons, silent films…) from the Internet Archive's public-domain collection, watched together in sync. No setup needed.
- **Shorts** — a tall grid of YouTube Shorts; tap one and the whole room watches a run of shorts with the tall video on top (nothing covers YouTube's player) and the faces and buttons below it. Anyone swipes up for the next one, for everyone.
- **Sports** — live scores and today's games for the NFL, NBA, Premier League, Champions League, La Liga, Serie A, Bundesliga, Ligue 1, Liga MX, MLS, college football, MLB and NHL, from ESPN's free public scoreboard. Tap a game to find its highlights on YouTube and watch them together.
- **Live** — popular Twitch streamers by category (Just Chatting, music, sports, gaming…). Needs free Twitch keys, see below; the tab stays hidden until they're set.
- **Captions** — on YouTube videos, each person picks their own subtitles or a YouTube auto-translation (Spanish, Arabic, French…) without changing anyone else's.
- **Friend alerts & blocking** — when two people add each other, each gets a pop-up (and, if allowed, a phone notification while Huddle is open) when the other comes online, with a Join button. Blocking someone ends the friendship, hides them from each other and keeps them out of the same room.
- **Languages** — English, Spanish, Portuguese, French and Japanese. Picked from the phone's language, changeable on the welcome screen and the You tab. Translations live in `public/i18n.js` (one row per phrase); names, titles and chat are never translated.
- **Local content** — podcast charts, YouTube rows (searched in the local language), films in the local language first, and local sports leagues (J1, Brasileirão, Süper Lig…) follow the viewer's country (from the phone's region, or "Content from" on the You tab).
- **Search inside a category** — every See all page has its own search box, e.g. "Naruto" inside the Spanish-dub anime row only finds dubbed Naruto.
- **Split screen** — on wide screens (an opened foldable like a Galaxy Z Fold, or a tablet) the player sits on one half and the faces and chat on the other, with a Swap sides button.
- **Continue with Google** — one-tap sign up / log in once `GOOGLE_CLIENT_ID` is set; an existing account with the same (Google-verified) email is linked.
- **Forgot password** — a log-in link emails a one-time reset link (valid 30 minutes) once an email account is set up; see `SMTP_USER` below.
- **Share** — a QR code and the phone's share menu for the app link or a room invite.
- **Search** — millions of shows from the Apple Podcasts directory, or paste any YouTube link.
- **Always in sync** — play, pause, skip and seek apply to everyone. Late joiners land at the right spot.
- **Voice and video** — a live call for up to 4 people, with open mic or push-to-talk. Turn your camera on and everyone's faces appear in a strip under the show. The show gets quieter when someone speaks.
- **Chat and a shared queue.**
- **Accounts or guest** — join instantly as a guest, or sign up to save favorite shows, see what you've played, keep your rooms, and add friends (you can see which room they're in and join them).
- **Donate button on every screen** — "Buy Huddle a coffee", one-time or monthly, through your Ko-fi page (paid out to PayPal) or any donation link.
- **Owner dashboard** — for the accounts you list in `ADMIN_EMAILS`: sign-ups, who's listening now, live rooms (close any room), a searchable user list (ban / unban), and reports.
- **Safety** — anyone in a room can privately report someone; banned accounts are removed from rooms and can't log in.
- **Account settings** — change password, delete account, plus a Privacy & Terms page.
- **One-tap invites** — share a link that drops friends straight into your room.

## Project layout

| File | What it does |
| --- | --- |
| `catalog.js` | Movies (Internet Archive) and live streams (Twitch) for the browse screens. |
| `sports.js` | Scores from ESPN's public scoreboard feed (unofficial; no key). |
| `public/vendor/qrcode.js` | QR code encoder (Kazuhiko Arase, MIT) for the share sheet. |
| `server.js` | HTTP server: serves the app, room sync, the voice/video call handshake, podcast and YouTube lookups. |
| `accounts.js` | Sign-up, log-in, sessions, profiles, favorites, history, rooms, friends, reports and the owner tools. |
| `db.js` | Storage. Built-in SQLite by default, or PostgreSQL when `DATABASE_URL` is set. |
| `public/` | The app: `index.html`, `app.css`, `app.js`, install manifest, icons and an offline service worker. |

Voice and video travel directly between browsers (WebRTC); the server only introduces them. Passwords are hashed with scrypt, sessions use secure HTTP-only cookies, and log-in attempts are rate limited.

## Run it locally

Requires **Node 22.13 or newer**.

```bash
npm start
```

Open <http://localhost:3000> in two browser tabs and join the same room. Accounts are stored in `data/huddle.db`. To try the owner dashboard locally: `ADMIN_EMAILS=you@example.com npm start`, then sign up with that email.

## Deploy (free) on Render + Neon

Render runs the app; Neon keeps accounts permanently. (Render's free servers wipe their disk on every restart, so without a database like Neon, accounts would be lost.)

1. **Database:** create a free project at [neon.tech](https://neon.tech) and copy its connection string (it starts with `postgresql://`).
2. **Code:** put this folder in a GitHub repository.
3. **App:** on [render.com](https://render.com) create a **Web Service** from the repository.
   - Build command: `npm install`
   - Start command: `npm start`
   - Instance type: Free
4. In the service's **Environment** tab add:
   - `DATABASE_URL` — the Neon string
   - `ADMIN_EMAILS` — the email you'll sign up with, so you get the owner dashboard
5. Deploy. Render gives you a public `https://….onrender.com` address — that's your app.

Render's free tier sleeps after 15 minutes without visitors; the first visit after that takes about 30 seconds.

## Android app (Google Play)

Huddle can be published to Google Play as a Trusted Web Activity: an Android app that opens this site full screen.

1. Deploy the latest version, then go to [pwabuilder.com](https://www.pwabuilder.com), enter your Huddle address and choose **Package for stores → Android → Google Play**.
2. Use the package ID `com.genxzvisionmedia.huddle`. Download the package and keep the **signing key file and its passwords** somewhere safe; you need them for every future update.
3. The package ID and upload-key fingerprint are built into `server.js` (`DEFAULT_ANDROID_PACKAGE`, `DEFAULT_ANDROID_SHA256`), so `/.well-known/assetlinks.json` works with no setup. After uploading to Play, add the **App signing key** fingerprint from Play Console (*Setup → App signing*) to `ANDROID_SHA256` on Render; it is added alongside the built-in one.
4. In [Play Console](https://play.google.com/console) (one-time $25 fee), create the app, upload the `.aab`, and use `https://YOUR-HUDDLE-ADDRESS/privacy` as the privacy policy link.

## Configuration

All optional, set as environment variables.

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | PostgreSQL connection string. Without it, accounts are stored in a local SQLite file. |
| `DATA_DIR` | Folder for the SQLite file (default `./data`). Use a persistent disk if you're not using Postgres. |
| `ADMIN_EMAILS` | Comma-separated emails of owner accounts. They see the Owner dashboard in the You tab. |
| `DONATE_URL` | Overrides where the Donate buttons go. Defaults to https://ko-fi.com/genxzvisionmedia_huddle. Must start with `https://`. |
| `YOUTUBE_API_KEY` | Turns on YouTube search, rows and categories. Create one in the [Google Cloud console](https://console.cloud.google.com) with *YouTube Data API v3* enabled. Results are cached (6 hours; 30 minutes for live) to stay inside Google's free daily quota. |
| `TWITCH_CLIENT_ID`, `TWITCH_CLIENT_SECRET` | Turns on the **Live** tab. Free: sign in at [dev.twitch.tv/console](https://dev.twitch.tv/console), *Register Your Application* (category: Website Integration, OAuth redirect `http://localhost`), then copy the Client ID and create a Client Secret. |
| `VIMEO_TOKEN` | Turns on the **Vimeo** tab (short films, documentaries, music videos; categories in a drop-down). Free: sign in at [developer.vimeo.com](https://developer.vimeo.com/apps), *Create an app*, then under *Generate an access token* pick **Unauthenticated** (public) and copy the token. Only videos whose owners allow embedding are shown. |
| `VAPID_EMAIL` | Optional. A contact email sent with phone alerts ("your friend is online"). Alerts work without any setup: Huddle makes its own alert keys and keeps them in the database. To use your own keys instead, set `VAPID_PUBLIC_KEY` and `VAPID_PRIVATE_KEY`. |
| `ANDROID_PACKAGE`, `ANDROID_SHA256` | Optional. Override the built-in package ID or add extra fingerprints (comma separated) for the Google Play app. See *Android app* above. |
| `SMTP_USER`, `SMTP_PASS` | Turns on "Forgot password?" emails. For Gmail: the address and a 16-letter app password (Google Account → Security → 2-Step Verification → App passwords). Use a separate Gmail for Huddle, since people see the sender address. |
| `GOOGLE_CLIENT_ID` | Turns on "Continue with Google". In Google Cloud → APIs & Services → Credentials, create an OAuth client ID of type *Web application* and add your site (e.g. `https://huddle-k7m1.onrender.com`) under *Authorized JavaScript origins*. Paste the client ID here (it ends in `.apps.googleusercontent.com`). It is not a secret. |
| `SMTP_HOST`, `SMTP_PORT`, `MAIL_FROM` | Optional. Default to `smtp.gmail.com`, `465` and `Huddle <SMTP_USER>`. |
| `PUBLIC_URL` | Optional. The site address used in reset links. Render fills in `RENDER_EXTERNAL_URL` automatically, so you rarely need it. |
| `TURN_URL`, `TURN_USERNAME`, `TURN_CREDENTIAL` | A TURN relay for voice/video on strict networks (some offices and mobile carriers). |
| `PORT` | Port to listen on. Defaults to `3000`; Render sets it for you. |

## Tips

- Wear headphones so the show doesn't echo into the call.
- Cameras use more data and battery; turn yours off with the camera button any time.
- If a phone blocks sound at first, tap **Tap to turn on sound** on the player.
- The Privacy & Terms text is a plain-language starting point. Have it reviewed for your country before a public launch.

## License

MIT
