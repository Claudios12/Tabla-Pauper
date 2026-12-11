// A place weighed by how many played: "Rivales superados" (Analytics.fieldSize, placeShare and the deck stats that add them up).
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { boot, entry, plain } = require('./helpers');

// A night's table of n invented players.
const table = (n) => Array.from({ length: n }, (_, i) => ({ name: `Jugador ${String.fromCharCode(65 + (i % 26))}${i}`, pts: 12 - (i % 12) }));

test('the same place is worth more in a bigger tournament', () => {
  const A = boot().Analytics;
  assert.deepStrictEqual(plain(A.placeShare(5, 30)), { beaten: 25, rivals: 29, rate: (25 / 29) * 100 });
  assert.strictEqual(Math.round(A.placeShare(5, 8).rate), 43);
  assert.strictEqual(A.placeShare(1, 8).rate, 100, 'winning is all of them');
  assert.strictEqual(A.placeShare(8, 8).rate, 0, 'last is none');
  assert.strictEqual(A.placeShare(9, 8), null, 'a place past the field cannot be');
  assert.strictEqual(A.placeShare(null, 8), null);
  assert.strictEqual(A.placeShare(1, 1), null, 'one player is no tournament');
});

test('how many played: the typed number first, else the night\'s table, never one that cannot hold the place', () => {
  const A = boot().Analytics;
  assert.deepStrictEqual(plain(A.fieldSize(entry('2026-10-01', 'Burn', 9, '3-1-0', { rank: '5°', players: 30, playerResults: table(12) }))), { n: 30, from: 'typed' });
  assert.deepStrictEqual(plain(A.fieldSize(entry('2026-10-01', 'Burn', 9, '3-1-0', { rank: '5°', playerResults: table(12) }))), { n: 12, from: 'table' });
  assert.deepStrictEqual(plain(A.fieldSize(entry('2026-10-01', 'Burn', 9, '3-1-0', { rank: '5°', players: '16' }))), { n: 16, from: 'typed' }, 'a number kept as text');
  assert.deepStrictEqual(plain(A.fieldSize(entry('2026-10-01', 'Burn', 9, '3-1-0', { rank: '5°', players: 3, playerResults: table(9) }))), { n: 9, from: 'table' }, 'fewer than the place is not believed');
  assert.strictEqual(A.fieldSize(entry('2026-10-01', 'Burn', 9, '3-1-0', { rank: '5°', playerResults: table(4) })), null, 'a table cut short is not the field');
  assert.strictEqual(A.fieldSize(entry('2026-10-01', 'Burn', 9, '3-1-0', { players: 'muchos' })), null);
  assert.strictEqual(A.fieldSize(entry('2026-10-01', 'Burn', 9, '3-1-0', { players: 5000 })), null);
  assert.strictEqual(A.fieldSize(entry('2026-10-01', 'Burn', 9, '3-1-0')), null);
});

test('every rival counts once: a big night weighs more, and the rows add up to the deck figure', () => {
  const A = boot().Analytics;
  const entries = [
    entry('2026-10-01', 'Burn', 9, '3-1-0', { rank: '5°', players: 30 }),
    entry('2026-10-08', 'Burn', 12, '4-0-0', { rank: '1°', playerResults: table(8) }),
    entry('2026-10-15', 'Burn', 6, '2-2-0', { rank: '—', players: 20 }),
    entry('2026-10-22', 'Burn', 3, '1-3-0', { rank: '7°' }),
    entry('2026-10-29', 'Elves', 6, '2-2-0', { rank: '2°', players: 10 })
  ];
  const stat = A.computeDeckStats('Burn', entries);
  assert.deepStrictEqual([stat.beaten, stat.rivals, stat.sharedCount], [32, 36, 2], 'only the tournaments with a place and a field');
  assert.strictEqual(stat.beatRate, (32 / 36) * 100);
  const t = A.explainTotals(A.explainRows(entries, 'Burn'));
  assert.deepStrictEqual([t.beaten, t.rivals, t.shares], [stat.beaten, stat.rivals, stat.sharedCount], 'the dialog and the card agree');
  assert.strictEqual(A.computeDeckStats('Elves', entries).beatRate, (8 / 9) * 100);
  assert.strictEqual(A.computeDeckStats('Faeries', entries).beatRate, null, 'no tournaments, no figure');
});

test('a screenshot says how many played: the rows read, or the last place printed when a row was missed', () => {
  const A = boot().Analytics;
  const rows = n => Array.from({ length: n }, (_, i) => ({ name: `Jugador S${i}`, rank: i + 1, pts: 9 - (i % 4) }));
  assert.strictEqual(A.tableField(rows(14)), 14);
  const missed = rows(14).filter(row => row.rank !== 6);
  assert.strictEqual(A.tableField(missed), 14, 'a row the reader missed still played');
  assert.strictEqual(A.tableField([...rows(5), { name: 'Jugador S9', rank: null, pts: 3 }]), 6, 'a row with no place counts by its name');
  assert.strictEqual(A.tableField([{ name: '', rank: null, pts: null }, { name: 'Jugador S1', rank: null, pts: 3 }]), null, 'one player is no tournament');
  assert.strictEqual(A.tableField([]), null);
  assert.strictEqual(A.tableField('basura'), null);
  assert.strictEqual(A.tableField([{ name: 'Jugador S1', rank: 900 }, { name: 'Jugador S2', rank: 2 }]), null, 'past the most a tournament can have');
});
