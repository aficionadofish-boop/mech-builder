// Page text replacements (js/ui/text.js): exact texts, {n} patterns, surrounding spaces, reset.
import test from 'node:test';
import assert from 'node:assert/strict';
import { setText, tx } from '../js/ui/text.js';

test('page text: exact and pattern replacements', () => {
  setText({ 'Sell +{1} cr': 'Sell for {1} credits', '{1} of {2} used': '{2} max, {1} used', Pilot: 'Driver', 'a.b (c)?': 'ok' });
  assert.equal(tx('Sell +12 cr'), 'Sell for 12 credits');
  assert.equal(tx('3 of 9 used'), '9 max, 3 used');
  assert.equal(tx('  Pilot '), '  Driver ');
  assert.equal(tx('Pilots'), 'Pilots');
  assert.equal(tx('a.b (c)?'), 'ok');
  assert.equal(tx('axb (c)?'), 'axb (c)?');
  assert.equal(tx(42), 42);
  setText({});
  assert.equal(tx('Pilot'), 'Pilot');
});
