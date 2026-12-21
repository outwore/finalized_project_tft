const test = require('node:test');
const assert = require('node:assert');
const { aggregate, getPatch, cleanItemId } = require('../scripts/pull-stats.js');

function fakeMatch(version, players) {
  return {
    info: {
      game_version: version,
      participants: players.map((player) => {
        return { placement: player[0], units: [{ itemNames: player[1] }] };
      }),
    },
  };
}

test('getPatch reads the patch from the game version', () => {
  const match = fakeMatch('Linux Version 16.4.123 <Releases/16.4>', []);
  assert.strictEqual(getPatch(match), '16.4');
});

test('getPatch uses the set number when there is no game version', () => {
  const match = { info: { tft_set_number: 19, participants: [] } };
  assert.strictEqual(getPatch(match), 'Set 19');
});

test('cleanItemId makes item ids readable', () => {
  assert.strictEqual(cleanItemId('TFT_Item_InfinityEdge'), 'Infinity Edge');
});

test('aggregate works out the average placement and only uses the patch with the most games', () => {
  const matches = [
    fakeMatch('<Releases/16.1>', [[1, ['Old']]]),
    fakeMatch('<Releases/16.2>', [
      [1, ['Alpha']],
      [3, ['Alpha']],
      [8, ['Beta']],
    ]),
    fakeMatch('<Releases/16.2>', [[5, ['Alpha']]]),
  ];

  const result = aggregate(matches, (id) => id, 1);

  assert.strictEqual(result.patch, '16.2');
  assert.strictEqual(result.games, 2);

  const alpha = result.rows.find((row) => row.augment_name === 'Alpha');
  assert.strictEqual(alpha.avg_place, 3);
  assert.strictEqual(alpha.pick_rate, 75);

  const old = result.rows.find((row) => row.augment_name === 'Old');
  assert.strictEqual(old, undefined);
});

test('an item on two champions of the same player only counts once', () => {
  const match = {
    info: {
      game_version: '<Releases/16.2>',
      participants: [{ placement: 2, units: [{ itemNames: ['Twice'] }, { itemNames: ['Twice'] }] }],
    },
  };

  const result = aggregate([match], (id) => id, 1);
  assert.strictEqual(result.rows[0].pick_rate, 100);
});

test('items that are picked too few times are left out', () => {
  const matches = [fakeMatch('<Releases/16.2>', [[4, ['Rare']]])];
  const result = aggregate(matches, (id) => id, 5);
  assert.strictEqual(result.rows.length, 0);
});
