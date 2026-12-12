// Pilot rules added in phase 2a: generic trait sub-choices, give-up chains, implant duplicates and packages,
// Willpower spent and burned, selling path parts, whatIf previews.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadDataSync } from './helpers.js';
import { derivePilot } from '../js/engine/index.js';
import {
  whatIf, pathPartSales, applyPackage, implantTiers, genericSubOptions, implantRepeatable, IMPLANT_PACKAGES
} from '../js/engine/pilot.js';

const data = loadDataSync();
const codes = r => r.issues.map(i => i.code);
// Conscripted (generic) and Prestige (generic): two generic trait choices.
const twoGeneric = (choices, extra = {}) => derivePilot(data, { species: 'human', path: [4, 4, 5, 6], specialty: 'urban', hatred: { r4: 'x' }, choices, ...extra });

test('generic traits with a limit per terrain or species: counted per sub-choice', () => {
  const ok = twoGeneric({ 'r3c4:trait': 'learned-survivor', 'r3c4:trait:sub': 'space', 'r5c6:trait': 'learned-survivor', 'r5c6:trait:sub': 'desert' });
  assert.ok(!codes(ok).includes('GENERIC_LIMIT'));
  assert.deepEqual(ok.traits.filter(t => t.chosen === 'learned-survivor').map(t => t.sub), ['space', 'desert']);
  const twice = twoGeneric({ 'r3c4:trait': 'learned-survivor', 'r3c4:trait:sub': 'space', 'r5c6:trait': 'learned-survivor', 'r5c6:trait:sub': 'space' });
  assert.ok(twice.issues.some(i => i.code === 'GENERIC_LIMIT' && /Space/.test(i.text)));
  const missing = twoGeneric({ 'r3c4:trait': 'learned-survivor' });
  assert.ok(missing.issues.some(i => i.code === 'CHOICE_MISSING' && i.key === 'r3c4:trait:sub'));
  const bad = twoGeneric({ 'r3c4:trait': 'learned-survivor', 'r3c4:trait:sub': 'moon' });
  assert.ok(codes(bad).includes('CHOICE_INVALID'));
  // Linguist: not the own language; Symphs speak the human one.
  const ling = data.traits.generic.linguist;
  assert.ok(!genericSubOptions(data, ling, 'nocturn').includes('nocturn'));
  assert.ok(!genericSubOptions(data, ling, 'symph').includes('human'));
  assert.ok(!genericSubOptions(data, ling, 'tyrell').includes('symph'));
  // Level-up generic trait with a sub-choice.
  const lv = derivePilot(data, { species: 'human', path: [4, 4, 5, 6], xp: 6, choices: { 'r3c4:trait': 'linguist', 'r3c4:trait:sub': 'rekar', 'r5c6:trait': 'medic' },
    levelUps: [{ stat: 'reflex', trait: 'generic', choice: 'linguist', sub: 'rekar' }] });
  assert.ok(lv.issues.some(i => i.code === 'GENERIC_LIMIT' && /Rekar/.test(i.text)));
});

test('Hatred give-up: a later Hatred that gives up the earlier Hatred voids its give-up', () => {
  // Sim Prodigy, Arena Circuit, Long Siege (Hatred), Vengeance (Hatred).
  const base = { species: 'human', path: [2, 2, 3, 3], dots: { r2: 'reflex' }, choices: { 'r3c2:0:part': 'claws' }, hatred: { r4: 'a', r5: 'b' } };
  const t = derivePilot(data, { ...base, giveUp: { r4: 2, r5: 4 } });
  assert.ok(codes(t).includes('GIVE_UP_LAPSED'));
  assert.ok(t.traits.some(x => x.id === 'muscle-memory'));          // Row 2 kept
  assert.ok(!t.parts.some(p => p.part === 'frame-reinf'));           // Row 4 gone
  assert.equal(t.cells.find(c => c.row.n === 4).givenUp, true);
  assert.equal(t.flags.hatredMelee, 1);
  const hat5 = t.traits.find(x => x.id === 'hatred' && x.giveUpKey === 'r5');
  assert.equal(hat5.giveUp, 4);
  assert.deepEqual(hat5.giveUpOptions.map(o => o.row), [2, 3, 4]);
  const same = derivePilot(data, { ...base, giveUp: { r4: 2, r5: 2 } });
  assert.ok(codes(same).includes('GIVE_UP_TWICE'));
  assert.equal(derivePilot(data, base).flags.hatredMelee, 0);       // no give-up, no melee bonus
});

test('implants: duplicates, repeatable prosthetics and hearts, Symph instrument without a voice, tiers', () => {
  const p = implants => derivePilot(data, { species: 'human', path: [3, 3, 3, 3], implants });
  assert.ok(codes(p(['dermal-weave', 'dermal-weave'])).includes('IMPLANT_DUPLICATE'));
  assert.ok(!codes(p(['extra-heart', 'extra-heart', 'prosthetic-hand', 'prosthetic-hand'])).includes('IMPLANT_DUPLICATE'));
  assert.equal(implantRepeatable(data.implant['extra-heart']), true);
  assert.equal(implantRepeatable(data.implant['titanium-skeleton']), false);
  const symph = derivePilot(data, { species: 'symph', path: [3, 3, 3, 3], implants: ['black-mamba-gland'], gear: { weapons: ['signature-instrument'], items: [] } });
  assert.ok(codes(symph).includes('INSTRUMENT_NO_VOICE'));
  assert.deepEqual(implantTiers(data, data.implant['brain-stem-link']).map(x => x.at), [5, 8]);
  assert.equal(implantTiers(data, data.implant['machine-link']).length, 2);
  assert.equal(implantTiers(data, data.implant['dermal-weave']).length, 0);
});

test('implant packages: The Psycho burns 1 and costs 39, The Priest 29 with a free mechadendrite', () => {
  const psy = applyPackage(data, { species: 'human', path: [3, 3, 3, 3], implants: ['extra-heart'] }, 'psycho');
  assert.equal(psy.implants.length, IMPLANT_PACKAGES[0].implants.length);   // the heart already fitted counts
  assert.equal(psy.burned ?? 0, 0);                                     // the engine counts the transplant burn
  const t = derivePilot(data, psy);
  assert.equal(t.spend.implants, 39);
  assert.equal(t.willpower.burnedConversion, 1);
  assert.equal(applyPackage(data, psy, 'psycho').implants.length, psy.implants.length);   // applying again changes nothing
  const pri = applyPackage(data, { species: 'human', path: [3, 3, 3, 3] }, 'priest', 'mechadendrite-medical');
  assert.equal(derivePilot(data, pri).spend.implants, 29);
});

test('Willpower: spent lowers the pool, burned lowers max, HP and raises Dehumanized; burning more than the stat is an error', () => {
  const base = { species: 'human', path: [4, 4, 4, 4], dots: { species: 'willpower', r2: 'willpower', r4: 'reflex' } };
  const a = derivePilot(data, base);
  const b = derivePilot(data, { ...base, burned: 1, spent: 1 });
  assert.equal(a.willpower.max - b.willpower.max, 1);
  assert.equal(b.willpower.pool, 0);
  assert.equal(a.hp - b.hp, 1);
  assert.equal(b.dehum - a.dehum, 1);
  assert.ok(codes(derivePilot(data, { ...base, burned: 3 })).includes('BURN_OVER'));
  assert.ok(codes(derivePilot(data, { ...base, spent: 3 })).includes('WILLPOWER_SPENT_OVER'));
});

test('selling path parts: units per key, installed units, frame-sized reactor, stolen frame', () => {
  // Salvage Clan (2 heat sinks), Stole a Frame, Sole Survivor (B reactor).
  const pilot = { species: 'kayarian', path: [6, 6, 5, 5], sold: ['r2c6:0', 'r2c6:0', 'r2c6:0'] };
  const t = derivePilot(data, pilot, { frame: 'light' });
  assert.ok(codes(t).includes('SOLD_OVER'));
  const sales = pathPartSales(data, derivePilot(data, { ...pilot, sold: ['r2c6:0'] }, { frame: 'light' }),
    [{ uid: 1, id: 'heat-sink', free: true, src: 'r2c6:0' }], 'light');
  const hs = sales.find(s => s.key === 'r2c6:0');
  assert.deepEqual([hs.qty, hs.installed, hs.sold, hs.spare], [2, 1, 1, 0]);
  assert.ok(hs.value > 0);
  assert.equal(sales.find(s => s.key === 'r3c6:0').sellable, false);    // the stolen frame
  const noFrame = pathPartSales(data, derivePilot(data, pilot), [], null);
  assert.equal(noFrame.find(s => s.key === 'r4c5:0').sellable, false);  // reactor size unknown
  assert.ok(codes(derivePilot(data, { ...pilot, sold: ['r4c5:0'] })).includes('SOLD_NEEDS_FRAME'));
  assert.ok(codes(derivePilot(data, { ...pilot, sold: ['r3c6:0'] })).includes('SOLD_NOT_SELLABLE'));
});

test('whatIf: the issues a change adds and the change in numbers', () => {
  const pilot = { species: 'nocturn', path: [1, 1, 1, 1], implants: ['dermal-weave'] };
  const w = whatIf(data, pilot, p => { p.implants.push('dermal-weave'); });
  assert.ok(w.errors.some(i => i.code === 'IMPLANT_DUPLICATE'));
  const heart = whatIf(data, pilot, p => { p.implants.push('extra-heart'); });
  assert.ok(heart.errors.some(i => i.code === 'IMPLANT_FORBIDDEN'));
  assert.equal(heart.delta.implants, 5);
  const ok = whatIf(data, pilot, p => { p.implants.push('titanium-skeleton'); });
  assert.equal(ok.errors.length, 0);
  assert.equal(ok.delta.dehum, 2);
  assert.equal(pilot.implants.length, 1);                              // the input is not touched
});
