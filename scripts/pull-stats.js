const dotenv = require('dotenv');
dotenv.config();
const { createClient } = require('@supabase/supabase-js');

const REGIONS = {
  NA: { platform: 'na1', routing: 'americas' },
  EUW: { platform: 'euw1', routing: 'europe' },
};
const RANK_LABEL = 'Master+';
const RANKED_QUEUE = 1100;
const MIN_PICKS = 15;
const MAX_ITEMS = 40;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function getArg(name, fallback) {
  const index = process.argv.indexOf(name);
  if (index === -1) return fallback;
  return process.argv[index + 1];
}

function getPatch(match) {
  const version = String(match.info.game_version || '');
  const found = version.match(/Releases\/(\d+)\.(\d+)/) || version.match(/(\d+)\.(\d+)/);

  if (found) return found[1] + '.' + found[2];
  if (match.info.tft_set_number) return 'Set ' + match.info.tft_set_number;
  return 'unknown';
}

function cleanItemId(id) {
  return id
    .replace(/^TFT\d*_?Item_?/i, '')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/_/g, ' ')
    .trim();
}

function aggregate(matches, getName, minPicks) {
  const gamesPerPatch = {};
  matches.forEach((match) => {
    const patch = getPatch(match);
    gamesPerPatch[patch] = (gamesPerPatch[patch] || 0) + 1;
  });

  let patch = 'unknown';
  let mostGames = 0;
  for (const name in gamesPerPatch) {
    if (gamesPerPatch[name] > mostGames) {
      mostGames = gamesPerPatch[name];
      patch = name;
    }
  }

  const items = {};
  let playerGames = 0;

  matches.forEach((match) => {
    if (getPatch(match) !== patch) return;

    match.info.participants.forEach((player) => {
      playerGames += 1;

      const itemsOfPlayer = [];
      player.units.forEach((unit) => {
        (unit.itemNames || []).forEach((itemId) => {
          const name = getName(itemId);
          if (!itemsOfPlayer.includes(name)) itemsOfPlayer.push(name);
        });
      });

      itemsOfPlayer.forEach((name) => {
        if (!items[name]) items[name] = { picks: 0, placementTotal: 0 };
        items[name].picks += 1;
        items[name].placementTotal += player.placement;
      });
    });
  });

  const rows = [];
  for (const name in items) {
    if (items[name].picks < minPicks) continue;

    rows.push({
      augment_name: name,
      avg_place: Math.round((items[name].placementTotal / items[name].picks) * 100) / 100,
      pick_rate: Math.round((items[name].picks / playerGames) * 10000) / 100,
      sample_size: mostGames,
      picks: items[name].picks,
    });
  }

  rows.sort((a, b) => b.picks - a.picks);
  const topRows = rows.slice(0, MAX_ITEMS);
  topRows.forEach((row) => delete row.picks);

  return { patch: patch, games: mostGames, rows: topRows };
}

async function riotGet(url) {
  await sleep(1300);

  const response = await fetch(url, { headers: { 'X-Riot-Token': process.env.RIOT_API_KEY } });

  if (response.status === 429) {
    console.log('Riot says slow down, waiting 20 seconds...');
    await sleep(20000);
    return riotGet(url);
  }

  if (response.status === 401 || response.status === 403) {
    throw new Error('Riot rejected the API key. Make a new one and put it in .env');
  }

  if (!response.ok) return null;
  return response.json();
}

async function getItemNames() {
  const names = {};

  try {
    const versionResponse = await fetch('https://ddragon.leagueoflegends.com/api/versions.json');
    const versions = await versionResponse.json();
    const itemResponse = await fetch(
      `https://ddragon.leagueoflegends.com/cdn/${versions[0]}/data/en_US/tft-item.json`
    );
    const itemJson = await itemResponse.json();

    for (const key in itemJson.data) {
      names[key] = itemJson.data[key].name;
    }
  } catch (err) {
    console.log('Could not get item names from Data Dragon, using the item ids instead.');
  }

  return names;
}

async function getTopPlayers(platform) {
  let entries = [];

  for (const tier of ['challenger', 'grandmaster', 'master']) {
    const league = await riotGet(`https://${platform}.api.riotgames.com/tft/league/v1/${tier}`);
    if (league) entries = entries.concat(league.entries);
  }

  entries.sort((a, b) => b.leaguePoints - a.leaguePoints);

  return entries.slice(0, 40).map((entry) => entry.puuid);
}

async function getMatches(region, games) {
  const players = await getTopPlayers(REGIONS[region].platform);
  console.log(`Found ${players.length} players, getting their match ids...`);

  const matchIds = [];
  for (const puuid of players) {
    if (matchIds.length >= games * 1.6) break;

    const ids = await riotGet(
      `https://${REGIONS[region].routing}.api.riotgames.com/tft/match/v1/matches/by-puuid/${puuid}/ids?count=20`
    );

    (ids || []).forEach((id) => {
      if (!matchIds.includes(id)) matchIds.push(id);
    });
  }

  console.log(`Got ${matchIds.length} match ids, downloading the matches (this takes a few minutes)...`);

  const matches = [];
  for (const id of matchIds) {
    if (matches.length >= games) break;

    const match = await riotGet(
      `https://${REGIONS[region].routing}.api.riotgames.com/tft/match/v1/matches/${id}`
    );

    if (match && match.info.queue_id === RANKED_QUEUE) {
      matches.push(match);
      if (matches.length % 20 === 0) console.log(`${matches.length} of ${games} games done`);
    }
  }

  return matches;
}

async function main() {
  const region = getArg('--region', 'NA').toUpperCase();
  const games = Number(getArg('--games', '200'));

  if (!REGIONS[region]) throw new Error('Region must be NA or EUW');
  if (!process.env.RIOT_API_KEY) throw new Error('RIOT_API_KEY is missing in .env');
  if (!process.env.SUPABASE_URL) throw new Error('SUPABASE_URL is missing in .env');
  if (!process.env.SUPABASE_SERVICE_KEY) throw new Error('SUPABASE_SERVICE_KEY is missing in .env');

  console.log(`Getting up to ${games} ranked games for ${region}...`);
  const matches = await getMatches(region, games);
  if (matches.length === 0) throw new Error('No ranked games were found');

  const itemNames = await getItemNames();
  const getName = (id) => itemNames[id] || cleanItemId(id);

  const result = aggregate(matches, getName, MIN_PICKS);
  if (result.rows.length === 0) throw new Error('Not enough games to work out the stats');

  const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY);

  const deleted = await supabase
    .from('augment_stats')
    .delete()
    .eq('patch', result.patch)
    .eq('rank', RANK_LABEL)
    .eq('region', region);
  if (deleted.error) throw new Error('Could not delete the old rows: ' + deleted.error.message);

  const newRows = result.rows.map((row) => {
    return { ...row, patch: result.patch, rank: RANK_LABEL, region: region };
  });
  const inserted = await supabase.from('augment_stats').insert(newRows);
  if (inserted.error) throw new Error('Could not save the rows: ' + inserted.error.message);

  console.log(`Done. Saved ${newRows.length} items from ${result.games} games on patch ${result.patch}.`);
}

if (require.main === module) {
  main().catch((err) => {
    console.log('Failed: ' + err.message);
    process.exitCode = 1;
  });
}

module.exports = { aggregate, getPatch, cleanItemId };
