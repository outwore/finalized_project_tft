const express = require('express');
const dotenv = require('dotenv');
const { createClient } = require('@supabase/supabase-js');

dotenv.config();

const app = express();
const port = process.env.PORT || 3000;

app.use(express.json());
app.use(express.static(__dirname + '/public'));

const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_KEY);

app.get('/api/filters', async (req, res) => {
  const { data, error } = await supabase.from('augment_stats').select('patch, rank, region');

  if (error) {
    console.log(error);
    res.status(500).json({ message: 'Could not load the filters' });
    return;
  }

  const patches = [];
  const ranks = [];
  const regions = [];

  data.forEach((row) => {
    if (!patches.includes(row.patch)) patches.push(row.patch);
    if (!ranks.includes(row.rank)) ranks.push(row.rank);
    if (!regions.includes(row.region)) regions.push(row.region);
  });

  res.json({
    patches: patches.sort().reverse(),
    ranks: ranks.sort(),
    regions: regions.sort(),
  });
});

app.get('/api/stats', async (req, res) => {
  let query = supabase.from('augment_stats').select('*');

  if (req.query.patch) query = query.eq('patch', req.query.patch);
  if (req.query.rank) query = query.eq('rank', req.query.rank);
  if (req.query.region) query = query.eq('region', req.query.region);

  const { data, error } = await query.order('avg_place', { ascending: true });

  if (error) {
    console.log(error);
    res.status(500).json({ message: 'Could not load the stats' });
    return;
  }

  res.json(data);
});

app.post('/api/snapshot', async (req, res) => {
  const body = req.body || {};

  if (!body.patch || !body.rank || !body.region) {
    res.status(400).json({ message: 'patch, rank and region are required' });
    return;
  }

  const { data, error } = await supabase
    .from('saved_views')
    .insert([{ patch: body.patch, rank: body.rank, region: body.region, note: body.note || null }])
    .select();

  if (error) {
    console.log(error);
    res.status(500).json({ message: 'Could not save your view' });
    return;
  }

  res.status(201).json(data[0]);
});

app.get('/api/snapshots', async (req, res) => {
  const { data, error } = await supabase
    .from('saved_views')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(10);

  if (error) {
    console.log(error);
    res.status(500).json({ message: 'Could not load the saved views' });
    return;
  }

  res.json(data);
});

app.get('/api/riot/ladder', async (req, res) => {
  const platform = req.query.platform || 'na1';

  if (platform !== 'na1' && platform !== 'euw1') {
    res.status(400).json({ message: 'platform must be na1 or euw1' });
    return;
  }

  if (!process.env.RIOT_API_KEY) {
    res.status(500).json({ message: 'RIOT_API_KEY is not set' });
    return;
  }

  try {
    const response = await fetch(`https://${platform}.api.riotgames.com/tft/league/v1/challenger`, {
      headers: { 'X-Riot-Token': process.env.RIOT_API_KEY },
    });

    if (response.status === 401 || response.status === 403) {
      res.status(502).json({ message: 'Riot rejected the API key. Development keys expire every 24 hours.' });
      return;
    }

    if (!response.ok) {
      res.status(502).json({ message: `Riot API returned status ${response.status}` });
      return;
    }

    const league = await response.json();
    const sorted = league.entries.sort((a, b) => b.leaguePoints - a.leaguePoints).slice(0, 10);

    const entries = [];
    sorted.forEach((entry, index) => {
      const games = entry.wins + entry.losses;
      let winRate = 0;
      if (games > 0) winRate = Math.round((entry.wins / games) * 1000) / 10;

      entries.push({
        position: index + 1,
        leaguePoints: entry.leaguePoints,
        wins: entry.wins,
        losses: entry.losses,
        winRate: winRate,
      });
    });

    res.json({ tier: league.tier, entries: entries });
  } catch (err) {
    console.log(err);
    res.status(502).json({ message: 'Could not reach the Riot API' });
  }
});

app.get('/api/ddragon/items', async (req, res) => {
  try {
    const versionResponse = await fetch('https://ddragon.leagueoflegends.com/api/versions.json');
    const versions = await versionResponse.json();
    const version = versions[0];

    const itemResponse = await fetch(
      `https://ddragon.leagueoflegends.com/cdn/${version}/data/en_US/tft-item.json`
    );
    const itemJson = await itemResponse.json();

    const icons = {};
    for (const key in itemJson.data) {
      const item = itemJson.data[key];
      if (!item.image) continue;

      const url = `https://ddragon.leagueoflegends.com/cdn/${version}/img/tft-item/${item.image.full}`;
      icons[item.name] = url;
      icons[key.replace(/^TFT\d*_?Item_?/i, '')] = url;
    }

    res.json({ version: version, icons: icons });
  } catch (err) {
    console.log(err);
    res.status(502).json({ message: 'Could not load item icons from Data Dragon' });
  }
});

if (require.main === module) {
  app.listen(port, () => {
    console.log(`App is available on port: ${port}`);
  });
}

module.exports = app;
