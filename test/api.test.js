const test = require('node:test');
const assert = require('node:assert');

process.env.SUPABASE_URL = 'http://localhost:9';
process.env.SUPABASE_KEY = 'fake-key';
process.env.RIOT_API_KEY = '';

const app = require('../index.js');

let server;
let base;

test.before(async () => {
  await new Promise((resolve) => {
    server = app.listen(0, resolve);
  });
  base = `http://localhost:${server.address().port}`;
});

test.after(() => server.close());

test('POST /api/snapshot without patch, rank and region returns 400', async () => {
  const res = await fetch(`${base}/api/snapshot`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({}),
  });
  assert.strictEqual(res.status, 400);
});

test('GET /api/riot/ladder with a bad platform returns 400', async () => {
  const res = await fetch(`${base}/api/riot/ladder?platform=nowhere`);
  assert.strictEqual(res.status, 400);
});

test('GET /api/riot/ladder without a Riot key returns 500', async () => {
  const res = await fetch(`${base}/api/riot/ladder?platform=na1`);
  assert.strictEqual(res.status, 500);
  const body = await res.json();
  assert.match(body.message, /RIOT_API_KEY/);
});

test('the home page loads', async () => {
  const res = await fetch(`${base}/`);
  assert.strictEqual(res.status, 200);
  assert.match(await res.text(), /TFT Delta Analyzer/);
});
