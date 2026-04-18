# 🏀 NBA Live Scores

A fast, no-dependency web app for tracking live NBA scores and player box scores — built with plain HTML, CSS, and JavaScript.

## Features

- **Live scores** — real-time game scores with quarter-by-quarter breakdown
- **Player box scores** — click any game to see full player stats (PTS, REB, AST, STL, BLK, TO, FG, 3PT, FT, MIN)
- **Auto-refresh** — scores update every 30 seconds automatically
- **Filter by status** — view All, Live, Upcoming, or Final games
- **Stat highlights** — 20+ PTS, 10+ REB, and 10+ AST are highlighted automatically
- **Responsive** — works on mobile, tablet, and desktop
- **Zero dependencies** — no frameworks, no build tools, no API key required

## Preview

![NBA Live Scores](https://github.com/V4Vern/nba-live-scores/raw/main/preview.png)

## Getting Started

Just open `index.html` in your browser — no server or installation needed.

```bash
git clone https://github.com/V4Vern/nba-live-scores.git
cd nba-live-scores
open index.html   # macOS
# or double-click index.html on Windows/Linux
```

> **Note:** Some browsers block cross-origin requests from `file://` URLs. If scores don't load, serve the files locally:
> ```bash
> npx serve .
> ```
> Then open `http://localhost:3000`.

## Data Source

Scores and box scores are fetched from [ESPN's public scoreboard API](https://site.api.espn.com/apis/site/v2/sports/basketball/nba/scoreboard). No API key required.

## Security

- All API data is HTML-escaped before rendering to prevent XSS
- Image URLs are validated against an ESPN CDN allowlist
- Event IDs are validated as numeric before use in fetch URLs
- A Content Security Policy restricts scripts, images, and connections to known-safe origins

## License

MIT
