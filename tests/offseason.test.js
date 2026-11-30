// The off-season mode: tournaments out of season count for the decks, never for a season, and live under their own key.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { boot, entry, plain } = require('./helpers');

test('a tournament out of season is saved apart, comes back on load, and stays out of every season', () => {
  const app = boot();
  const { State, Analytics, League } = app;
  const off = entry('2026-12-20', 'Mono Rojo', 9, '3-0-0', { season: 'fuera', playerResults: [{ name: 'Lucía Prado', pts: 9 }] });
  State.historic = [entry('2026-11-05', 'Mono Rojo', 6, '2-1-0', { playerResults: [{ name: 'Lucía Prado', pts: 6 }] }), off];
  State.save();
  // The history key, the one a release before the mode reads, holds only the tournament of the season.
  assert.strictEqual(JSON.parse(app.store.get('pauper_arena_historic')).length, 1);
  assert.strictEqual(JSON.parse(app.store.get('pauper_arena_offseason')).length, 1);
  State.historic = [];
  State.load();
  assert.strictEqual(State.historic.length, 2);
  // The deck counts both; the season's league counts only its own night.
  assert.strictEqual(Analytics.computeDeckStats('Mono Rojo', State.historic).count, 2);
  const season = State.historic.filter(item => item.season === '2026-2');
  assert.strictEqual(League.standings(season).players[0].pts, 6);
  // With none left, the key goes.
  State.historic = State.historic.filter(item => item.season !== 'fuera');
  State.save();
  assert.strictEqual(app.store.has('pauper_arena_offseason'), false);
});

test('the store table never takes a tournament out of season for the league night of its day', () => {
  const { Monthly } = boot();
  const off = entry('2026-12-20', 'Mono Rojo', 9, '3-0-0', { season: 'fuera' });
  assert.strictEqual(Monthly.entryFor('2026-12-20', [off]), null);
});

test('the mode is kept with who the person is, and a day after its season closed is out of season by itself', () => {
  const app = boot({ arena: ['arena-profile'] });
  const { State, Arena } = app;
  assert.strictEqual(plain(app.State.profile).offSeason, false);
  State.seasonEnds = { '2026-2': '2026-12-10' };
  assert.deepStrictEqual(plain(Arena.offSeasonFor('2026-12-03')), { on: false, why: '' });
  assert.strictEqual(Arena.offSeasonFor('2026-12-17').why, 'closed');
  State.profile = { name: '', leagueDay: null, offSeason: true };
  assert.strictEqual(Arena.offSeasonFor('2027-01-14').why, 'mode');
  // The person's own word for one day wins.
  Arena._offChoice = { iso: '2027-01-14', on: false };
  assert.strictEqual(Arena.offSeasonFor('2027-01-14').on, false);
  State.saveProfile();
  State.profile = null;
  State.loadProfile();
  assert.strictEqual(State.profile.offSeason, true);
});
