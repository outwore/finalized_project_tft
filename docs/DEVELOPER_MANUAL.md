# Developer Manual

This is the manual for the TFT Item Delta Analyzer. The site runs on Node.js and Express. The front end is plain HTML, CSS and JavaScript. The data is stored in Supabase and the site is hosted on Vercel. This manual is meant for whoever works on the project next.

## 1. How the project is laid out

The browser only talks to our own `/api` routes. The Express server then talks to Supabase, the Riot API and Data Dragon.

| File or folder | What it does |
|----------------|--------------|
| `index.js` | The Express server and all of the API routes |
| `public/` | The pages the server hands out: `index.html`, `stats.html`, `about.html`, `help.html` |
| `public/js/common.js` | Functions used on more than one page (fetching, icons, delta colors, tooltips) |
| `public/js/home.js` | Code for the home page |
| `public/js/stats.js` | Code for the stats page: filters, table, chart, saved views and the ladder |
| `scripts/pull-stats.js` | Script that pulls match data from Riot and puts it in Supabase |
| `supabase/schema.sql` | The table setup and security policies , EDIT: forgot to add, lists out as augments but are items, flaw on my part (originally intended project to be augments viewer)|
| `test/` | The automated tests |
| `vercel.json` | Tells Vercel how to run the project |

The front end uses two libraries, Chart.js for the bar chart and Tippy.js for tooltips. Both are loaded from a CDN.

## 2. Installing

You need:

- Node.js 20 or newer (I used Node 22) and npm
- A Supabase project
- A Riot development API key
- A GitHub account and a Vercel account

Steps:

1. Clone the repo and install the packages.
   ```bash
   git clone <your-repo-url>
   cd tft-delta-analyzer
   npm install
   ```
2. In Supabase go to SQL Editor, make a new query, paste in everything from `supabase/schema.sql` and run it.
3. Copy `.env.example` to a new file called `.env` and fill in these values:

   | Variable | Where to get it |
   |----------|-----------------|
   | `SUPABASE_URL` | Supabase, Project Settings, API, Project URL |
   | `SUPABASE_KEY` | Supabase, Project Settings, API, Publishable key |
   | `RIOT_API_KEY` | developer.riotgames.com (development keys expire every 24 hours) |
   | `SUPABASE_SERVICE_KEY` | Supabase, Project Settings, API, Secret key |

   `SUPABASE_SERVICE_KEY` is only used by `scripts/pull-stats.js` on your own computer. Do not put it in Vercel, in the front end or on GitHub. `.env` is already in `.gitignore`, so it should never be committed.
4. Load the data with `npm run pull-stats` (see section 6).

## 3. Running it

Locally:

```bash
npm start
npm run dev
```

`npm start` runs `node index.js` and the site is at http://localhost:3000. `npm run dev` does the same thing but restarts when you change a file.

On Vercel:

1. Push the repo to GitHub.
2. In Vercel click Add New, then Project, and import the repo. You don't need to pick a framework. `vercel.json` already tells Vercel to run `index.js` and to include the `public/` folder.
3. In Settings, Environment Variables, add `SUPABASE_URL`, `SUPABASE_KEY` and `RIOT_API_KEY`, then redeploy.
4. Open the Vercel link and check that the Stats page loads.

`index.js` exports the Express app so Vercel can use it, and it only calls `listen()` when you run it directly with node.

## 4. Tests

```bash
npm test
```

This runs the tests in `test/` with Node's built-in test runner. `api.test.js` starts the server with fake keys and checks the validation, the error messages and that the home page loads. `aggregate.test.js` checks the math that works out average placement and pick rate. None of the tests need a real database or a real Riot key.

The tests do not cover the routes that read from or write to a real Supabase project, and they do not cover the front end. I tested those by hand with the real keys.

## 5. API reference

Every route returns JSON. When something goes wrong the response looks like `{ "message": "..." }`. The front end uses every one of these routes with `fetch()`.

### GET /api/filters
Reads from Supabase. Returns the patches, ranks and regions that are in the database.

```json
{ "patches": ["Set 19"], "ranks": ["Master+"], "regions": ["EUW", "NA"] }
```

### GET /api/stats
Reads from Supabase. Returns item stats sorted by `avg_place`, best first.

| Query parameter | Required | Example |
|-----------------|----------|---------|
| `patch` | no | `Set 19` |
| `rank` | no | `Master+` |
| `region` | no | `NA` |

The response is an array of rows with `id`, `patch`, `rank`, `region`, `augment_name`, `avg_place`, `delta`, `pick_rate` and `sample_size`.

### POST /api/snapshot
Writes to Supabase. Saves a view.

Body: `{ "patch": "Set 19", "rank": "Master+", "region": "NA", "note": "optional" }`

- `201` and the saved row if it worked
- `400` if `patch`, `rank` or `region` is missing
- `500` if the database gives an error

### GET /api/snapshots
Reads from Supabase. Returns the 10 most recent saved views, newest first.

### GET /api/riot/ladder
Gets data from the Riot API (the Challenger league). Returns the top 10 players by league points.

| Query parameter | Default | Allowed values |
|-----------------|---------|----------------|
| `platform` | `na1` | `na1`, `euw1` |

The response is `{ "tier": "CHALLENGER", "entries": [ { "position", "leaguePoints", "wins", "losses", "winRate" } ] }`.

- `400` if the platform is not allowed
- `500` if `RIOT_API_KEY` is not set
- `502` if Riot rejects the key (usually because it expired) or can't be reached

### GET /api/ddragon/items
Gets data from Riot's Data Dragon, which does not need a key. Returns `{ "version": "...", "icons": { "Item Name": "https://...png" } }`. The icons are only for looks. If this route fails, the site shows a letter in place of each icon.

## 6. Database

There are two tables.

`augment_stats` holds the item stats. I named it before I switched the project from augments to items, so the table and its `augment_name` column keep the old names. `augment_name` holds the item name. The columns are `id`, `patch`, `rank`, `region`, `augment_name`, `avg_place`, `delta`, `pick_rate`, `sample_size` and `created_at`. The database works out `delta` on its own as `avg_place - 4.50`.

`saved_views` holds the views people save. The columns are `id`, `patch`, `rank`, `region`, `note` and `created_at`.

### Loading data with scripts/pull-stats.js

```bash
npm run pull-stats
npm run pull-stats -- --region EUW
npm run pull-stats -- --games 100
```

The first line gets 200 games for NA. The second does EUW. The third uses a smaller sample so it finishes faster.

What the script does:

1. Gets the Masters+ players for the region and keeps the top 40 players by league points.
2. Gets their recent match IDs and downloads ranked matches until it has enough games (200 unless you change it). It waits about 1.3 seconds between requests because the development key only allows 100 requests every 2 minutes, so 200 games takes around 5 to 6 minutes.
3. Keeps the matches from the patch that has the most games. For each item it works out the average placement of players who had it, the pick rate, and the number of games. Items picked fewer than 15 times are dropped, and the 40 most picked items are kept.
4. Deletes the old rows for that patch, rank and region and saves the new ones using the Supabase secret key. The rank is saved as `Master+`.

Item IDs in the match data are turned into names using Data Dragon. If a name can't be found, the ID is cleaned up and used instead, and that item won't get an icon.

The `aggregate` function that does the math is tested in `test/aggregate.test.js`. The Riot and Supabase calls are not tested.

## 7. Known bugs and limits

- **Small samples.** The stats come from about 200 games of Master+ players, so items that are picked less often can have noisy averages. It also says nothing about lower ranks. (which is then described later in the road map)
- **The data is a snapshot.** It only changes when someone runs `npm run pull-stats`.
- **Pulling data is slow...** It takes 5 to 6 minutes for 200 games because of Riot's rate limit.
- **Riot dev keys expire every 24 hours.** After that the ladder panel says "Live ladder unavailable" until the key is replaced (in `.env` and in Vercel). The data script won't run either.
- **Icons need matching names.** An item only gets an icon if its name matches the name in Data Dragon. If not, it shows a letter.
- **Anyone can save a view.** `POST /api/snapshot` has no login and no rate limit, so someone could fill the list with junk.
- **Limited tests.** See section 4.

## 8. Roadmap

1. Sample Diamond players too, so the data matches the original Diamond+ goal.
2. Keep one row per patch and chart how an item's delta changes over time.
3. Refresh the data automatically after each patch with Vercel Cron.
4. Add rate limiting and a length limit to the save view route.
5. Write more tests, including route tests against a test database.
6. Test and fix the site on phones.
