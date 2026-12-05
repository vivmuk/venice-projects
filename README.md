# Venice Projects

A living archive of every project built on the [Venice API](https://venice.ai) over 18 months — from the original 70s birthday-card generator to **KinderQuill** (the Venice-funded flagship) and a fleet of 50+ live deployments.

## Live site
https://venice.up.railway.app

## Launch films
`/films` is a reel of 20-second launch films — one app a day, newest first, with a progress meter against the whole catalogue.

- `films/index.html` — the reel (poster grid, click to play, modal player)
- `films.json` — the catalogue: slug, name, date, tagline, video, poster, live URL
- `films/<slug>.mp4` + `films/<slug>.jpg` — a film and its poster
- `scripts/publish-film.mjs` — publish one film: copies files, updates the catalogue, commits, pushes, deploys
- `scripts/check-live.mjs <slug>` — proves it is really live (page, catalogue entry, ranged 206 video, poster)

```bash
node scripts/publish-film.mjs --slug my-app --name "My App" \
  --tagline "One sentence in the app's own words" \
  --live https://my-app.up.railway.app \
  --video ~/Projects/viv-brag/my-app/brag-output/brag.mp4
node scripts/check-live.mjs my-app
```

Films are made with the `brag-slim` skill: six scenes at 1920×1080, 30fps, 20.0s exactly, cuts on the beat of the bundled track, every line of copy taken from the app itself.

## What's inside
- `server.js` — public static host: gzip, ETags/304s, per-type cache headers, range requests for films, no key gate
- `index.html` + `app.js` — Three.js particle cosmos, scroll reveals, animated counters, scramble hero, searchable catalog
- `projects.json` — the catalog: 30 Railway deployments plus 26 Netlify-era apps, each with a real screenshot
- `screenshots/` — live captures of every running app

## Access
The archive is **public** — open the site and read it. There is no key, no cookie and no login. Old `/login` links redirect home.
Static files are served with gzip and ETags, HTML is revalidated on every load, images cache for a day and films for a week.
The cosmos renders at 30 fps, pauses when the tab is hidden or the canvas scrolls out of view, and is skipped entirely for `prefers-reduced-motion`.

Run locally: `PORT=8080 node server.js`.

## Highlights
- **KinderQuill** — AI children's storybooks (Venice-funded flagship): https://kinderquill.up.railway.app
- **Venice Video** — model-aware video generation UI: https://venicevideo.up.railway.app
- **Designviv** — 100 design styles + 226 technique compendium: https://designviv.up.railway.app
- **ViviIndex Benchmark** — real-API model benchmarking: https://benchmarkviv.up.railway.app
