// The designer's rulings of v0.49c (README change log), one test each.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadDataSync, parts } from './helpers.js';
import { derivePilot, deriveMech, deriveBuild, sanitizeBuild, migratePilot, BUILD_VERSION } from '../js/engine/index.js';
import { whatIf, pathPartSales, applyPackage, IMPLANT_PACKAGES, MECHADENDRITE_IDS } from '../js/engine/pilot.js';
import { compactBuild, expandBuild } from '../js/store.js';

const data = loadDataSync();
const codes = r => r.issues.map(i => i.code);
const itemCodes = (r, uid) => r.items.find(i => i.uid === uid).issues.map(i => i.code);
const human = extra => derivePilot(data, { species: 'human', path: [3, 3, 3, 3], ...extra });
const core = { light: 'reactor-s', medium: 'reactor-m', heavy: 'reactor-l' };
const mech = (frame, more, extra = {}) => ({ frame, bulkhead: 'standard', budget: 'prebuilt', parts: parts(core[frame], 'distributor', 'sensors', 'life-s', ...more), ...extra });

test('1. mechadendrites: several owned, one plugged in (default the first), the others spare', () => {
  const port = 'mechadendrite-port';
  const two = human({ implants: [port, 'mechadendrite-medical', 'mechadendrite-industrial'] });
  assert.ok(!two.issues.some(i => i.level === 'error'), codes(two).join());
  assert.deepEqual(two.mechadendrites.owned, ['mechadendrite-medical', 'mechadendrite-industrial']);
  assert.equal(two.mechadendrites.plugged, 'mechadendrite-medical');
  assert.ok(codes(two).includes('MECHADENDRITE_SPARE'));
  assert.deepEqual(two.implants.filter(i => i.kind === 'mechadendrite').map(i => i.plugged), [true, false]);
  const swapped = human({ implants: [port, 'mechadendrite-medical', 'mechadendrite-industrial'], plugged: 'mechadendrite-industrial' });
  assert.equal(swapped.mechadendrites.plugged, 'mechadendrite-industrial');
  assert.ok(codes(human({ implants: [port, 'mechadendrite-medical'], plugged: 'mechadendrite-manipulator' })).includes('MECHADENDRITE_NOT_OWNED'));
  assert.ok(!codes(human({ implants: [port, 'mechadendrite-medical'] })).includes('MECHADENDRITE_SPARE'));
});

test('2. the same implant twice: an error, except prosthetics and extra hearts (mechadendrites included)', () => {
  assert.ok(codes(human({ implants: ['heat-sight', 'heat-sight'] })).includes('IMPLANT_DUPLICATE'));
  assert.ok(codes(human({ implants: ['mechadendrite-port', 'mechadendrite-medical', 'mechadendrite-medical'] })).includes('IMPLANT_DUPLICATE'));
  assert.ok(codes(human({ implants: ['full-conversion', 'full-conversion'] })).includes('IMPLANT_DUPLICATE'));
  assert.ok(!codes(human({ implants: ['extra-heart', 'extra-heart', 'prosthetic-eye-or-ear', 'prosthetic-eye-or-ear'] })).includes('IMPLANT_DUPLICATE'));
  const w = whatIf(data, { species: 'human', path: [3, 3, 3, 3], implants: ['dermal-weave'] }, p => { p.implants.push('dermal-weave'); });
  assert.ok(w.errors.some(i => i.code === 'IMPLANT_DUPLICATE'));       // the desk locks the key with this reason
});

test('3. Nocturn blood vials take no carry slots', () => {
  const base = { species: 'nocturn', path: [1, 1, 1, 1], gear: { weapons: [], items: ['first-aid-kit', 'toolkit'] } };
  const none = derivePilot(data, base);
  const many = derivePilot(data, { ...base, vials: 12 });
  assert.equal(many.gear.itemSlots, none.gear.itemSlots);
  assert.deepEqual(many.gear.vials, { qty: 12, slots: 0 });
  assert.ok(!codes(many).includes('GEAR_ITEMS_OVER'));
  assert.equal(many.spend.vials, 12 * data.species.nocturn.vialCost);
});

test('4. Heirloom items and the stolen frame cannot be sold', () => {
  const pride = { species: 'human', path: [3, 3, 3, 5], specialty: 'urban', hatred: { r4: 'x' }, choices: { heirloom: 'prismatic' } };
  const t = derivePilot(data, pride, { frame: 'light' });
  const sale = pathPartSales(data, t, [], 'light').find(s => s.key === 'heirloom');
  assert.equal(sale.sellable, false);
  assert.match(sale.reason, /family/);
  const sold = derivePilot(data, { ...pride, sold: ['heirloom'] }, { frame: 'light' });
  assert.ok(codes(sold).includes('SOLD_HEIRLOOM'));
  assert.equal(sold.credits, t.credits);                                // no money for it
  const thief = { species: 'kayarian', path: [6, 6, 5, 5] };
  assert.equal(pathPartSales(data, derivePilot(data, thief), [], 'light').find(s => s.key === 'r3c6:0').sellable, false);
  assert.ok(codes(derivePilot(data, { ...thief, sold: ['r3c6:0'] })).includes('SOLD_NOT_SELLABLE'));
});

test('5. full conversion always burns 1 Willpower, on top of earlier burns', () => {
  const base = { species: 'human', path: [4, 4, 4, 4], dots: { species: 'willpower', r2: 'willpower', r4: 'reflex' } };   // Willpower 2
  const plain = derivePilot(data, base);
  const conv = derivePilot(data, { ...base, implants: ['full-conversion'] });
  assert.equal(plain.willpower.max - conv.willpower.max, 1);
  assert.equal(conv.willpower.burned, 1);
  assert.ok(codes(conv).includes('CONVERSION_BURNED'));
  const earlier = derivePilot(data, { ...base, burned: 1, implants: ['full-conversion'] });   // a dying burn before
  assert.equal(earlier.willpower.burned, 2);
  assert.equal(earlier.willpower.max, 0);
  assert.equal(earlier.willpower.burnedOther, 1);
  const none = derivePilot(data, { ...base, burned: 2, implants: ['full-conversion'] });
  assert.ok(codes(none).includes('CONVERSION_BURN_OVER'));
  // Older builds (version 1) stored the transplant burn in `burned`: it comes off once.
  const old = { species: 'human', burned: 2, implants: ['full-conversion'] };
  assert.match(migratePilot(old, 1), /conversion/);
  assert.equal(old.burned, 1);
  assert.equal(migratePilot(old, 2), null);
  const res = sanitizeBuild(data, { version: 1, pilot: { ...base, burned: 1, implants: ['full-conversion'] }, mech: {} });
  assert.equal(res.build.pilot.burned, 0);
  assert.equal(res.build.version, BUILD_VERSION);
  assert.equal(res.report.pilot.willpower.burned, 1);
  const res2 = sanitizeBuild(data, { version: 2, pilot: { ...base, burned: 1, implants: ['full-conversion'] }, mech: {} });
  assert.equal(res2.build.pilot.burned, 1);
  assert.equal(expandBuild(compactBuild(res2.build)).version, BUILD_VERSION);
});

test('6. Hatred gives +1 melee only when it gave up a pick', () => {
  const base = { species: 'human', path: [2, 2, 3, 3], dots: { r2: 'reflex' }, choices: { 'r3c2:0:part': 'claws' }, hatred: { r4: 'a', r5: 'b' } };
  const keep = derivePilot(data, base);
  assert.deepEqual(keep.traits.filter(x => x.id === 'hatred').map(x => x.melee), [0, 0]);
  assert.equal(keep.flags.hatredMelee, 0);
  const gave = derivePilot(data, { ...base, giveUp: { r5: 2 } });
  assert.deepEqual(gave.traits.filter(x => x.id === 'hatred').map(x => [x.giveUpKey, x.melee]), [['r4', 0], ['r5', 1]]);
  assert.equal(gave.flags.hatredMelee, 1);
});

test('7. Artificial Beings cannot take a full conversion', () => {
  const ab = { species: 'ab', path: [3, 3, 3, 3] };
  assert.ok(codes(derivePilot(data, { ...ab, implants: ['full-conversion'] })).includes('CONVERSION_NOT_AB'));
  const w = whatIf(data, ab, p => applyPackage(data, p, 'psycho'));
  assert.ok(w.errors.some(i => i.code === 'CONVERSION_NOT_AB'));       // the desk locks the switch and The Psycho
  assert.ok(!codes(human({ implants: ['full-conversion'] })).includes('CONVERSION_NOT_AB'));
});

test('8. The Priest includes one mechadendrite of the player\'s choice, free', () => {
  const pkg = IMPLANT_PACKAGES.find(p => p.id === 'priest');
  assert.deepEqual(pkg.choice.options, MECHADENDRITE_IDS);
  for (const id of MECHADENDRITE_IDS) assert.ok(data.implant[id], id);
  for (const choice of MECHADENDRITE_IDS) {
    const p = applyPackage(data, { species: 'human', path: [3, 3, 3, 3] }, 'priest', choice);
    const t = derivePilot(data, p);
    assert.equal(t.spend.implants, 29);
    assert.equal(t.mechadendrites.plugged, choice);
    assert.ok(!t.issues.some(i => i.level === 'error'), codes(t).join());
  }
  const dflt = applyPackage(data, { species: 'human', path: [3, 3, 3, 3] }, 'priest');
  assert.equal(derivePilot(data, dflt).mechadendrites.owned.length, 1);
  // A second choice adds a spare and plugs it in.
  const both = applyPackage(data, dflt, 'priest', 'mechadendrite-industrial');
  assert.deepEqual(derivePilot(data, both).mechadendrites, { owned: ['mechadendrite-medical', 'mechadendrite-industrial'], plugged: 'mechadendrite-industrial', atOnce: 1 });
});

test('9. amp keywords are picked at each mission briefing; the saved pick is the usual one', () => {
  const symph = { species: 'symph', path: [3, 3, 3, 4], dots: { species: 'willpower', r2: 'reflex', r4: 'willpower' }, hatred: { r4: 'x' } };
  const pilot = deriveBuild(data, { pilot: symph, mech: { frame: 'medium' } }).pilot;
  const r = deriveMech(data, mech('medium', ['tempo', { id: 'amp-m', dtype: 'E', keywords: ['brawler'] }]), pilot);
  const amp = r.items.find(i => i.part.id === 'amp-m');
  const open = amp.issues.find(i => i.code === 'AMP_KEYWORDS_OPEN');
  assert.equal(open.level, 'info');
  assert.match(open.text, /mission briefing/);
  const w = r.weapons.find(x => x.id === 'amp-m');
  assert.equal(w.keywordsAtBriefing, true);
  assert.ok(w.keywords.includes('Brawler'));
  assert.equal(r.weapons.find(x => x.id !== 'amp-m')?.keywordsAtBriefing ?? false, false);
});

test('10. WEP pips go only to lasers and Reload weapons', () => {
  const r = deriveMech(data, mech('medium', [{ id: 'laser-m' }, { id: 'railgun' }, { id: 'autocannon' }, { id: 'missile-rack' }],
    { pips: { WEP: { 5: 2, 6: 1, 7: 1, 8: 1 }, ENG: 0, SHD: 0 } }));
  assert.ok(!itemCodes(r, 5).includes('PIPS_NOT_ALLOWED'));
  assert.ok(!itemCodes(r, 6).includes('PIPS_NOT_ALLOWED'));
  for (const uid of [7, 8]) {
    const iss = r.items.find(i => i.uid === uid).issues.find(i => i.code === 'PIPS_NOT_ALLOWED');
    assert.equal(iss?.level, 'error');
  }
  const ok = deriveMech(data, mech('medium', [{ id: 'laser-m' }, { id: 'autocannon' }], { pips: { WEP: { 5: 2 } } }));
  assert.ok(!codes(ok).includes('PIPS_NOT_ALLOWED') && !ok.items.some(i => i.issues.some(x => x.code === 'PIPS_NOT_ALLOWED')));
});

test('11. a module reinforcement may go on life support', () => {
  const r = deriveMech(data, mech('medium', [{ id: 'module-reinf', target: 4 }]));
  const life = r.items.find(i => i.uid === 4);
  assert.equal(life.part.group, 'life');
  assert.ok(r.reinfTargets.some(t => t.uid === 4 && t.kind === 'internal'));
  assert.ok(!r.items.find(i => i.uid === 5).issues.some(i => i.level === 'error'));
  assert.equal(life.module.armor, 1);
  assert.equal(r.reinfTargets.find(t => t.uid === 4).by, 5);
});

test('12. sheet numbering: externals E1 to E6 for a d6, weapons W1 onward', () => {
  const r = deriveMech(data, mech('heavy', ['railgun', 'autocannon', 'missile-rack']));
  assert.equal(r.externalsDie, 'd6');
  assert.deepEqual(r.externalsTable.map(e => e.no), ['E1', 'E2', 'E3', 'E4', 'E5', 'E6']);
  assert.deepEqual(r.externalsTable.map(e => e.key), ['torso', 'arm-L', 'arm-R', 'leg-L', 'leg-R', r.externalsTable[5].key]);
  assert.equal(r.externalsTable[5].module.kind, 'head');
  assert.deepEqual(r.weapons.map(w => w.no), ['W1', 'W2', 'W3']);
});
