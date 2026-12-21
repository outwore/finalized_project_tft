# TFT Item Delta Analyzer

**Author:** Axel Balestrieri

## Description

TFT Item Delta Analyzer is a website for Teamfight Tactics (TFT) players. It shows how each in-game item performs by comparing its average placement to the average finish of an 8-player game (4.50). That difference is called the delta: a negative delta means the item places better than average.

Players can filter by patch, rank and region, read a sortable table and a bar chart of delta, save a view of the filters they are looking at, and see the live top of the Challenger ladder pulled from the Riot Games API. A Help page and hover tooltips explain every term.

The site has four pages: home, stats, about, and help.

Item statistics are calculated from a sample of recent ranked games (Master+ players) collected through the Riot Games API by `scripts/pull-stats.js`.

## Browsers

The site is built for the latest versions Chrome, Edge, Firefox, and Brave.

The layout is responsive and should also work on iOS and Android but mobile browsers were not part of the testing.

## Dev Manual

The full developer manual is in [`docs/DEVELOPER_MANUAL.md`](docs/DEVELOPER_MANUAL.md). It covers installation, running the server, tests, the API reference, known bugs and the roadmap.

---

## Dev Manual (quick start)

For future developers. Details and the complete API reference are in [`docs/DEVELOPER_MANUAL.md`](docs/DEVELOPER_MANUAL.md).

```bash
git clone <your-repo-url>
cd tft-delta-analyzer
npm install
cp .env.example .env     # then fill in your keys IMPORTANT
npm start                # http://localhost:3000
npm test                 # runs the tests
```

1. Create the database tables by running `supabase/schema.sql` in the Supabase SQL Editor, then load real data with `npm run pull-stats`.
2. Put `SUPABASE_URL`, `SUPABASE_KEY` (the publishable key), `RIOT_API_KEY` and `SUPABASE_SERVICE_KEY` in `.env`.
3. Deploy by importing the GitHub repo into Vercel and adding the same three environment variables.
