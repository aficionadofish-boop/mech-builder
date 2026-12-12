// Unit tests for single rules: path, stats, Dehumanized, give-up, level-ups, implants, gear,
// mech sizes, mounts, grades, one-of-each, power, budget, path parts, names, checkAdd.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadDataSync, parts } from './helpers.js';
import {
  derivePilot, deriveMech, deriveBuild, pathLegality, legalColumns, withPick, weaponName, weaponNames,
  checkAdd, pickSlot, partStats
} from '../js/engine/index.js';

const data = loadDataSync();
const codes = r => r.issues.map(i => i.code);
const human = (extra = {}) => ({ species: 'human', path: [3, 3, 3, 4], specialty: 'urban', armor: 'medium', hatred: { r4: 'x' }, ...extra });
const mechCore = (frame, ...more) => {
  const r = { light: 'reactor-s', medium: 'reactor-m', heavy: 'reactor-l' }[frame];
  return { frame, bulkhead: 'standard', budget: 'prebuilt', parts: parts(r, 'distributor', 'sensors', 'life-s', ...more) };
};

// ---------------------------------------------------------------- pilot

test('path: next row must be the same column or one to the side', () => {
  const p = { species: 'human', path: [3, null, null, null] };
  assert.equal(pathLegality(data, p, 1, 4).ok, true);
  assert.equal(pathLegality(data, p, 1, 5).ok, false);
  assert.deepEqual(legalColumns(data, p, 1), [2, 3, 4]);
  assert.deepEqual(legalColumns(data, { species: 'human', path: [1, null, null, null] }, 1), [1, 2]);
  assert.ok(codes(derivePilot(data, human({ path: [1, 3, 3, 3] }))).includes('PATH_ILLEGAL'));
  assert.deepEqual(withPick([3, 4, 3, 2], 1, 2), [3, 2, null, null]);
  assert.deepEqual(withPick([3, 4, 3, 2], 1, 4), [3, null, null, null]);
});

test('stats: dots from rows 1, 2 and 4, invalid dot choice flagged, level-up dots capped at 5', () => {
  const t = derivePilot(data, human({ dots: { species: 'willpower', r2: 'reflex', r4: 'willpower' } }));
  assert.deepEqual(t.stats, { fellowship: 0, reflex: 1, willpower: 2 });
  const bad = derivePilot(data, human({ dots: { r2: 'fellowship' } }));
  assert.ok(codes(bad).includes('DOT_INVALID'));
  const lv = derivePilot(data, human({ path: [4, 4, 4, 4], dots: { species: 'willpower', r2: 'reflex', r4: 'reflex' }, xp: 30,
    levelUps: [2, 3, 4, 5].map(() => ({ stat: 'reflex', trait: 'generic', choice: 'swift' })) }));
  assert.equal(lv.stats.reflex, 6);
  assert.ok(codes(lv).includes('STAT_OVER_MAX'));
});

test('credits: 40 + species + path; the celebrity has 185', () => {
  const t = derivePilot(data, { species: 'nocturn', path: [1, 2, 2, 2], choices: { 'r3c2:0:part': 'monoblade' } });
  assert.equal(t.credits, 185);
});

test('Dehumanized: baseline, minimum 1, Fellowship 2+ and Air of Authority do not stack, Rekar fixed, implants', () => {
  // Pampered + Scandal: Fellowship 2 and path +2. Renown adds Air of Authority: still only -1.
  const t = derivePilot(data, { species: 'symph', path: [1, 1, 1, 4] , dots: { r2: 'fellowship', r4: 'fellowship' } });
  assert.equal(t.stats.fellowship, 2);
  assert.equal(t.dehum, 3 + 2 - 1 - 1);
  const officer = derivePilot(data, { species: 'symph', path: [3, 3, 3, 4], dots: { r4: 'willpower' } });
  assert.equal(officer.dehum, 1);
  assert.ok(officer.dehumLines.includes('min 1'));
  const rekar = derivePilot(data, { species: 'rekar', path: [1, 1, 1, 1], implants: ['brain-stem-link', 'titanium-skeleton'] });
  assert.equal(rekar.dehum, 7);
  const dh = (species, implants) => derivePilot(data, { species, path: [2, 2, 2, 2], dots: { r2: 'reflex', r4: 'reflex' }, implants }).dehum;
  assert.equal(dh('human', ['brain-stem-link']) - dh('human', []), 2);
  assert.equal(dh('ab', ['brain-stem-link']) - dh('ab', []), 0);
  const hu = derivePilot(data, { species: 'human', path: [3, 3, 3, 3], implants: ['brain-stem-link'] });
  assert.equal(hu.flags.brainStemLink, true);
});

test('HP, dodge, move: armor, Sound Constitution, Swift, the 3-hex cap', () => {
  const t = derivePilot(data, { species: 'human', path: [3, 4, 3, 1], armor: 'light', dots: { r4: 'willpower' }, choices: { 'r3c4:trait': 'swift' } });
  assert.equal(t.hp, 1 + 2 + 1 + 2);           // base + Willpower 2 + light armor + Sound Constitution (Endurance)
  assert.equal(t.move, 3);                      // 1 + 2 thrusters + 1 Swift = 4, capped
  assert.ok(codes(t).includes('MOVE_CAPPED'));
  assert.equal(t.dodge, 1 + 2);
});

test('Hatred give-up: the given-up pick loses dot, credits, parts and trait; its Dehumanized stays', () => {
  const base = { species: 'human', path: [2, 2, 2, 2], dots: { r2: 'reflex', r4: 'reflex' }, choices: { 'r3c2:0:part': 'claws' } };
  const a = derivePilot(data, base);
  const b = derivePilot(data, { ...base, giveUp: { r4: 2 } });
  assert.equal(a.credits - b.credits, 15);
  assert.equal(a.stats.reflex - b.stats.reflex, 1);
  assert.equal(a.dehum, b.dehum + 0 - 0 + (a.stats.willpower - b.stats.willpower));
  assert.ok(!b.traits.some(t => t.id === 'muscle-memory'));
  const bad = derivePilot(data, { ...base, giveUp: { r4: 4 } });
  assert.ok(codes(bad).includes('GIVE_UP_INVALID'));
});

test('level-ups: XP thresholds, level 2 list, generic limits', () => {
  const t = derivePilot(data, human({ xp: 5, levelUps: [{ stat: 'reflex', trait: 'first-strike' }] }));
  assert.equal(t.level, 2);
  assert.ok(codes(t).includes('LEVEL_XP_SHORT'));
  const ok = derivePilot(data, human({ xp: 6, levelUps: [{ stat: 'reflex', trait: 'heat-tolerance' }] }));
  assert.ok(!codes(ok).includes('LEVEL_XP_SHORT'));
  assert.equal(ok.xp.toNext, 7);
  const bad = derivePilot(data, human({ xp: 6, levelUps: [{ stat: 'reflex', trait: 'cold-blood' }] }));
  assert.ok(codes(bad).includes('LEVEL_TRAIT_INVALID'));
  const twoMedic = derivePilot(data, { species: 'human', path: [4, 4, 5, 6], choices: { 'r3c4:trait': 'medic', 'r5c6:trait': 'medic' } });
  assert.ok(codes(twoMedic).includes('GENERIC_LIMIT'));
});

test('implants: fittings, conversion at half price, Nocturn blood system, mechadendrite port', () => {
  const psycho = derivePilot(data, { species: 'human', path: [3, 3, 3, 3], burned: 1,
    implants: ['full-conversion', 'extra-heart', 'extra-heart', 'titanium-skeleton', 'enhanced-muscles', 'sensory-shield-overhaul',
      'pneumatic-fists', 'heat-sight', 'mobility-hooks', 'calorie-storage', 'kill-counter'] });
  assert.equal(psycho.spend.implants, 39);      // implants.md, The Psycho
  const priest = derivePilot(data, { species: 'human', path: [3, 3, 3, 3],
    implants: ['mechadendrite-port', 'machine-link', 'night-vision-eyes', 'secondary-computer', 'mechadendrite-medical'] });
  assert.equal(priest.spend.implants, 29);      // The Priest
  assert.equal(priest.dehum - derivePilot(data, { species: 'human', path: [3, 3, 3, 3] }).dehum, 3);
  assert.ok(codes(derivePilot(data, { species: 'nocturn', path: [1, 1, 1, 1], implants: ['extra-heart'] })).includes('IMPLANT_FORBIDDEN'));
  assert.ok(codes(derivePilot(data, { species: 'human', path: [1, 1, 1, 1], implants: ['mechadendrite-medical'] })).includes('IMPLANT_NEEDS_PORT'));
  assert.ok(codes(derivePilot(data, { species: 'human', path: [1, 1, 1, 1], implants: ['full-conversion'] })).includes('CONVERSION_BURN'));
});

test('gear: two weapons, five item slots, three single-use items per slot, priced anti-mech gear', () => {
  const t = derivePilot(data, human({ gear: { weapons: ['rifle', 'pistol', 'knife'], items: [{ id: 'med-stim', qty: 7 }, { id: 'anti-mech-rocket', qty: 2 }] } }));
  assert.equal(t.gear.weaponSlots, 3);
  assert.ok(codes(t).includes('GEAR_WEAPONS_OVER'));
  assert.equal(t.gear.itemSlots, 3 + 1);
  assert.equal(t.spend.gear, 8);
});

// ---------------------------------------------------------------- mech

test('sizes: a Medium carries M; a stabilizer lifts one weapon one size; L on a Light is too big', () => {
  const noStab = deriveMech(data, mechCore('medium', 'hammer'));
  assert.ok(codes(noStab).includes('SIZE_NEEDS_STABILIZER'));
  const stab = deriveMech(data, mechCore('medium', 'stabilizer', 'hammer', 'punt-gun'));
  assert.ok(codes(stab).includes('STABILIZED'));
  assert.ok(codes(stab).includes('STABILIZER_TAKEN'));
  const big = deriveMech(data, mechCore('light', 'stabilizer', 'laser-l'));
  assert.ok(codes(big).includes('SIZE_TOO_BIG'));
  assert.ok(codes(big).includes('STABILIZER_UNUSED'));
  assert.ok(!codes(deriveMech(data, mechCore('light', 'force-blade'))).includes('SIZE_NEEDS_STABILIZER'));
});

test('mounts: 2 hands for fixed and melee, gimbals for gimbal weapons, claws take a hand, torpedoes need none', () => {
  const r = deriveMech(data, mechCore('heavy', 'railgun', 'mass-driver', 'claws'));
  assert.ok(codes(r).includes('NO_FREE_HAND'));
  const g = deriveMech(data, mechCore('light', 'rotary', 'rotary', 'laser-s', 'torpedo'));
  assert.ok(codes(g).includes('NO_FREE_GIMBAL'));
  assert.equal(g.noMount.length, 1);
  const saved = deriveMech(data, { ...mechCore('medium'), parts: [...mechCore('medium').parts, { uid: 9, id: 'autocannon', slot: 'gimbal-3' }] });
  assert.equal(saved.items.find(i => i.uid === 9).slotId, 'gimbal-3');
  assert.equal(pickSlot(saved, data.part.melta, 'hand-R'), 'hand-R');
});

test('grades: no A without an A step, life support has no grades, Echobone C only; B and A numbers', () => {
  assert.ok(codes(deriveMech(data, mechCore('light', 'heat-sink:A'))).includes('GRADE_NOT_AVAILABLE'));
  assert.ok(codes(deriveMech(data, { frame: 'light', parts: parts('reactor-s', 'distributor', 'sensors', 'life-s:B') })).includes('GRADE_NOT_AVAILABLE'));
  const b = partStats(data, data.part['shield-l'], 'B', 'heavy');
  assert.deepEqual([b.space, b.integrity, b.armor, b.cost], [9, 12, 1, 24]);
  const a = partStats(data, data.part['reactor-m'], 'A', 'medium');
  assert.deepEqual([a.output, a.pips, a.hitMod, a.cost], [18, 6, 2, 45]);
  assert.equal(partStats(data, data.part.autocannon, 'A').str, 5);
  assert.equal(partStats(data, data.part['missile-rack'], 'A').hit, 1);
  assert.equal(partStats(data, data.part['laser-m'], 'A').maxPips, 6);
  assert.equal(partStats(data, data.part.distributor, 'A').shift, 3);
  assert.equal(partStats(data, data.part.sensors, 'A').power, 2);
});

test('one of each optional internal, except heat sinks, ammo reserves and module reinforcements', () => {
  const r = deriveMech(data, mechCore('heavy', 'shield-m', 'shield-l', 'heat-sink', 'heat-sink', 'ammo-s', 'ammo-m', 'targeting', 'targeting'));
  assert.equal(r.issues.filter(i => i.code === 'ONE_PER_MECH').length, 2);
});

test('frame limits: torpedo Light only, experimental railgun Medium only, reactor size = frame size, shields', () => {
  assert.ok(codes(deriveMech(data, mechCore('medium', 'torpedo'))).includes('FRAME_ONLY'));
  assert.ok(codes(deriveMech(data, mechCore('heavy', 'xrail'))).includes('FRAME_ONLY'));
  assert.ok(codes(deriveMech(data, { frame: 'light', parts: parts('reactor-m', 'distributor', 'sensors', 'life-s') })).includes('REACTOR_SIZE'));
  assert.ok(codes(deriveMech(data, mechCore('light', 'shield-m'))).includes('FRAME_ONLY'));
  assert.ok(codes(deriveMech(data, mechCore('medium', 'shield-l'))).includes('FRAME_ONLY'));
});

test('Symph parts: amps need the Tempo cockpit and a Symph; the cockpit does nothing for others', () => {
  const sym = derivePilot(data, { species: 'symph', path: [1, 1, 1, 1] });
  const hum = derivePilot(data, { species: 'human', path: [1, 1, 1, 1] });
  assert.ok(codes(deriveMech(data, mechCore('medium', 'amp-m'), sym)).includes('NEEDS_TEMPO'));
  const r = deriveMech(data, mechCore('medium', 'tempo', 'amp-m'), hum);
  assert.ok(codes(r).includes('SPECIES_ONLY'));
  assert.equal(r.issues.find(i => i.code === 'TEMPO_NOT_SYMPH').level, 'warn');
  assert.ok(codes(deriveMech(data, mechCore('light', 'echobone'), hum)).includes('SPECIES_ONLY'));
});

test('power: over the output is allowed and lists what to switch off; heat sinks draw only when on', () => {
  const r = deriveMech(data, mechCore('light', 'laser-s', 'rotary', 'targeting', 'heat-sink', 'stabilizer', 'monoblade'));
  assert.equal(r.output, 8);
  assert.equal(r.draw, 3 + 2 + 1 + 1 + 1 + 1);
  assert.equal(r.issues.find(i => i.code === 'POWER_OVER').level, 'warn');
  assert.deepEqual(r.off.map(o => o.id), ['monoblade']);
  const on = deriveMech(data, { ...mechCore('light'), parts: [...mechCore('light').parts, { uid: 9, id: 'heat-sink', on: true }] });
  assert.equal(on.draw, 3 + 3);
});

test('pips: Medium ENG, Heavy pairs, Large shield threshold, over the reactor', () => {
  const m = deriveMech(data, { ...mechCore('medium'), pips: { ENG: 1 } });
  assert.deepEqual([m.move, m.dodge], [5, 2]);
  const h = deriveMech(data, { ...mechCore('heavy', 'shield-l'), pips: { ENG: 3, SHD: 3 } });
  assert.deepEqual([h.move, h.dodge, h.shield.threshold], [3, 1, 3]);
  assert.equal(h.issues.filter(i => i.code === 'PIPS_ODD').length, 2);
  assert.ok(codes(deriveMech(data, { ...mechCore('light'), pips: { ENG: 5 } })).includes('PIPS_OVER'));
  assert.equal(deriveMech(data, mechCore('heavy')).topSpeed, 5);
  assert.equal(deriveMech(data, mechCore('light')).topSpeed, 10);
});

test('module reinforcement: one per module, needs a target', () => {
  const r = deriveMech(data, mechCore('medium', { id: 'module-reinf', target: 3 }, { id: 'module-reinf', target: 'head' }, 'module-reinf'));
  assert.ok(codes(r).includes('MODULE_REINF_TWICE'));
  assert.ok(codes(r).includes('MODULE_REINF_NO_TARGET'));
  assert.equal(r.modules.find(m => m.kind === 'head').armor, 1);
});

test('budget: 175 pre-built; the pilot budget makes path parts free', () => {
  const over = deriveMech(data, mechCore('heavy', 'railgun', 'mass-driver', 'shield-l:A', 'missile-rack:A', 'autocannon:A'));
  assert.ok(codes(over).includes('BUDGET_OVER'));
  const res = deriveBuild(data, {
    pilot: { species: 'kayarian', path: [5, 5, 5, 6], specialty: 'space', choices: { 'r5c6:trait': 'nimble' }, hatred: { r4: 'x' } },
    mech: { frame: 'light', budget: 'pilot', parts: [
      { uid: 1, id: 'reactor-s', grade: 'B', free: true, src: 'r4c5:0' }, { uid: 2, id: 'distributor' }, { uid: 3, id: 'sensors' },
      { uid: 4, id: 'life-s' }, { uid: 5, id: 'torpedo', free: true, src: 'r3c5:1', torpedoes: 2, cascade: 1 }] }
  });
  assert.equal(res.mech.freeValue, 20 + 25);
  assert.ok(res.mech.issues.some(i => i.code === 'PATH_PART_UNUSED'));
  assert.ok(!codes(res.mech).includes('CASCADE_LOCKED'));
  assert.equal(res.mech.items.find(i => i.uid === 5).st.cost, 15 + 5 + 10);
});

test('Stole a Frame: free Light frame with the built-in reinforced bulkhead (armor +1, no move or space cost)', () => {
  const res = deriveBuild(data, {
    pilot: { species: 'human', path: [6, 6, 6, 6], specialty: 'urban', hatred: { r4: 'x' }, choices: { 'r5c6:trait': 'nimble', 'r4c6:0:part': 'rotary' } },
    mech: { frame: 'light', bulkhead: 'stolen', frameFree: true, budget: 'pilot', parts: parts('reactor-s', 'distributor', 'sensors', 'life-s') }
  });
  assert.equal(res.mech.capacity, 24);
  assert.equal(res.mech.moveBase, 6);
  assert.equal(res.mech.armor.K, 1);
  assert.equal(res.mech.freeValue, 15);
  assert.ok(!codes(res.mech).some(c => c.startsWith('STOLEN')));
  const notOnPath = deriveBuild(data, { pilot: human(), mech: { frame: 'light', bulkhead: 'stolen', frameFree: true, budget: 'pilot', parts: [] } });
  assert.ok(codes(notOnPath.mech).includes('STOLEN_FRAME_NOT_ON_PATH'));
});

test('selling path parts: half the list price, rounded up', () => {
  const t = derivePilot(data, { species: 'kayarian', path: [4, 5, 6, 6], sold: ['r2c4:0', 'r3c5:1'] }, { frame: 'light' });
  assert.deepEqual(t.sold.map(s => s.value), [6, 13]);
});

test('weapon names: standard, German, custom', () => {
  assert.equal(weaponName(data, 'railgun', { grade: 'C' }), 'C-RG-14 Gungnir');
  assert.equal(weaponName(data, 'railgun', { grade: 'A', mode: 'german' }), 'Schienenkanone 14L');
  assert.equal(weaponName(data, 'railgun', { mode: 'custom', custom: { railgun: 'Old Faithful' } }), 'Old Faithful');
  assert.equal(weaponName(data, 'railgun', { mode: 'custom' }), 'C-RG-14 Gungnir');
  assert.equal(weaponName(data, 'heat-sink'), 'Heat sink');
  assert.deepEqual(weaponNames(data, 'amp-s', 'B'), { standard: 'B-AS-3 Galdr', german: 'Klangwerfer 3S', custom: 'B-AS-3 Galdr' });
});

test('checkAdd: hard reasons block, budget and power only warn', () => {
  const mech = mechCore('medium', 'shield-m', 'frame-reinf', 'missile-rack', 'autocannon', 'laser-m', 'hammer');
  const rep = deriveMech(data, mech);
  assert.ok(checkAdd(data, mech, rep, data.part.torpedo).hard.includes('Light only'));
  assert.ok(checkAdd(data, mech, rep, data.part.rotary).hard.includes('No free gimbal mount'));
  const big = checkAdd(data, mech, rep, data.part['mass-driver']);
  assert.ok(big.hard.some(h => /space short/.test(h)));
  assert.ok(checkAdd(data, mech, rep, data.part['shield-m']).hard.includes('One per mech'));
  const ok = checkAdd(data, mech, rep, data.part['heat-sink']);
  assert.deepEqual(ok.hard, []);
});

test('heat estimate: lasers at their WEP pips, one amp voice, missiles and torpedoes counted apart', () => {
  const r = deriveMech(data, { ...mechCore('medium', 'tempo', 'amp-m', 'amp-s', 'laser-m', 'missile-rack'), pips: { WEP: { 8: 3 } } });
  assert.equal(r.heatBase, 2 + 4);
  assert.equal(r.heatMissiles, 6);
  assert.equal(r.heat, 12);
});

test('derived chassis numbers: initiative with A sensors and the brain-stem link, improvised attack, internals table', () => {
  const pilot = derivePilot(data, { species: 'rekar', path: [2, 2, 2, 2], dots: { r2: 'reflex', r4: 'reflex' }, implants: ['brain-stem-link'] });
  const r = deriveMech(data, mechCore('heavy', 'heat-sink', 'heat-sink', 'shield-m'), pilot);
  assert.equal(r.initiative.mod, 1 + 2 - 2 + 2);   // level, Reflex, Heavy, link at Dehumanized 5+
  assert.deepEqual([r.improvised.dmg, r.improvised.hit, r.improvised.str], [6, -1, 3]);
  assert.deepEqual(r.internalsTable.map(x => x.name), ['Reactor L', 'Power distributor', 'Life support S', 'Heat sink 1', 'Heat sink 2', 'Shield generator M']);
});
