// Mech rules added in phase 2b: amps (damage type, keywords, Tempo switch), WEP pips per weapon,
// torpedo counts, module reinforcement targets, stabilizer target, mount swaps, Heirloom parts, selling path parts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadDataSync, parts } from './helpers.js';
import { deriveMech, deriveBuild, partStats } from '../js/engine/index.js';

const data = loadDataSync();
const codes = r => r.issues.map(i => i.code);
const itemCodes = (r, uid) => r.items.find(i => i.uid === uid).issues.map(i => i.code);
const symph = { species: 'symph', path: [3, 3, 3, 4], dots: { species: 'willpower', r2: 'reflex', r4: 'willpower' }, armor: 'medium', hatred: { r4: 'x' } };
const core = { light: 'reactor-s', medium: 'reactor-m', heavy: 'reactor-l' };
const mech = (frame, more, extra = {}) => ({ frame, bulkhead: 'standard', budget: 'prebuilt', parts: parts(core[frame], 'distributor', 'sensors', 'life-s', ...more), ...extra });
const symphPilot = () => deriveBuild(data, { pilot: symph, mech: { frame: 'medium' } }).pilot;

test('amp: damage type picked at the briefing goes on the weapon line', () => {
  const r = deriveMech(data, mech('medium', ['tempo', { id: 'amp-m', dtype: 'E', keywords: ['brawler', 'precise'] }]), symphPilot());
  const w = r.weapons.find(x => x.id === 'amp-m');
  assert.equal(w.dtype, 'E');
  assert.deepEqual(w.keywords, ['Song', 'Brawler', 'Precise']);
  assert.ok(!codes(r).some(c => c.startsWith('AMP_')), codes(r).join());
  assert.equal(partStats(data, data.part['amp-s'], 'C', 'light', { dtype: 'X' }).dtype, 'X');
});

test('amp: missing type and open keyword slots are notes; bad type, unknown keyword and twice are errors', () => {
  const r = deriveMech(data, mech('medium', ['tempo', 'amp-m']), symphPilot());
  assert.deepEqual(itemCodes(r, 6).filter(c => c.startsWith('AMP')), ['AMP_TYPE_MISSING', 'AMP_KEYWORDS_OPEN']);
  assert.ok(r.issues.filter(i => i.code.startsWith('AMP')).every(i => i.level === 'info'));
  const bad = deriveMech(data, mech('medium', ['tempo', { id: 'amp-m', dtype: 'Q', keywords: ['tag', 'tag', 'nope'] }]), symphPilot());
  for (const c of ['AMP_TYPE_BAD', 'AMP_KEYWORD_TWICE', 'AMP_KEYWORD_UNKNOWN']) assert.ok(itemCodes(bad, 6).includes(c), c);
});

test('amp: Knockback 2 takes both slots; a third keyword is too many; Scorch needs E', () => {
  const kb2 = deriveMech(data, mech('medium', ['tempo', { id: 'amp-m', dtype: 'K', keywords: ['knockback-2'] }]), symphPilot());
  assert.ok(!itemCodes(kb2, 6).some(c => c.startsWith('AMP')));
  const over = deriveMech(data, mech('medium', ['tempo', { id: 'amp-m', dtype: 'K', keywords: ['knockback-2', 'tag'] }]), symphPilot());
  assert.ok(itemCodes(over, 6).includes('AMP_KEYWORDS_OVER'));
  const scorchK = deriveMech(data, mech('medium', ['tempo', { id: 'amp-m', dtype: 'K', keywords: ['scorch', 'tag'] }]), symphPilot());
  assert.ok(itemCodes(scorchK, 6).includes('AMP_SCORCH_NOT_E'));
  const scorchE = deriveMech(data, mech('medium', ['tempo', { id: 'amp-m', dtype: 'E', keywords: ['scorch', 'tag'] }]), symphPilot());
  assert.ok(!itemCodes(scorchE, 6).some(c => c.startsWith('AMP')));
  assert.equal(data.amp.keywords.length, 9);
  assert.equal(data.amp.slots, 2);
  assert.deepEqual(data.amp.dtypes, ['K', 'E', 'X']);
  assert.equal(data.amp.keyword['knockback-2'].slots, 2);
  assert.equal(data.amp.keyword.scorch.dtype, 'E');
});

test('amp: Tempo cockpit switched off silences every amp (no amp heat); two amps get the one-voice note', () => {
  const off = deriveMech(data, mech('medium', [{ id: 'tempo', on: false }, { id: 'amp-s', dtype: 'E', keywords: ['brawler', 'tag'] }]), symphPilot());
  assert.ok(itemCodes(off, 6).includes('AMP_SILENT'));
  assert.equal(off.weapons[0].silent, true);
  assert.equal(off.heatBase, 0);
  const two = deriveMech(data, mech('medium', ['tempo', { id: 'amp-s', dtype: 'E', keywords: ['brawler', 'tag'] }, { id: 'amp-m', dtype: 'K', keywords: ['knockback-2'] }]), symphPilot());
  assert.equal(two.heatBase, 2);   // one amp sings: the hotter one (amp M, heat 2)
});

test('WEP pips per weapon: laser damage and heat follow its pips, Reload drops by the pips, extras are flagged', () => {
  const r = deriveMech(data, mech('medium', [{ id: 'laser-m' }, { id: 'xrail' }, { id: 'autocannon' }], { pips: { WEP: { 5: 3, 6: 2, 7: 1 }, ENG: 0, SHD: 0 } }));
  const laser = r.weapons.find(w => w.id === 'laser-m'), rail = r.weapons.find(w => w.id === 'xrail');
  assert.equal(laser.dmgNow, 3);
  assert.equal(rail.reloadNow, 0);
  assert.equal(r.heatLines.find(l => l.label === 'Laser M').heat, 4);
  assert.ok(itemCodes(r, 7).includes('PIPS_NOT_ALLOWED'));
  const over = deriveMech(data, mech('medium', [{ id: 'laser-s' }, { id: 'railgun' }], { frame: 'heavy', pips: { WEP: { 5: 4, 6: 2 } } }));
  assert.ok(itemCodes(over, 5).includes('PIPS_OVER_WEAPON'));
  assert.equal(over.weapons.find(w => w.id === 'laser-s').dmgNow, 3);
  assert.equal(over.heatLines.find(l => l.label === 'Laser S').heat, 4);   // 3 pips count, + 1
});

test('pips: move, dodge and shield threshold follow the pools, Heavy pairs', () => {
  const m = deriveMech(data, mech('medium', ['shield-m'], { pips: { ENG: 2, SHD: 3 } }));
  assert.equal(m.move, 6); assert.equal(m.dodge, 3); assert.equal(m.shield.threshold, 3);
  const h = deriveMech(data, mech('heavy', ['shield-l'], { pips: { ENG: 3, SHD: 3 } }));
  assert.equal(h.move, 3); assert.equal(h.dodge, 1); assert.equal(h.shield.threshold, 3);
  assert.ok(codes(h).includes('PIPS_ODD'));
  assert.ok(codes(deriveMech(data, mech('medium', [], { pips: { ENG: 6 } }))).includes('PIPS_OVER'));
});

test('torpedoes: count 0 to 2 sets cost and ammo; an empty tube makes no heat; cascade needs the unlock', () => {
  const r = deriveMech(data, mech('light', [{ id: 'torpedo', torpedoes: 1 }, { id: 'torpedo', torpedoes: 0 }]));
  assert.equal(r.items[4].st.cost, 20);
  assert.equal(r.items[5].st.cost, 15);
  assert.equal(r.heatTorpedoes, 3);
  assert.ok(itemCodes(r, 6).includes('TORPEDO_EMPTY'));
  assert.ok(itemCodes(deriveMech(data, mech('light', [{ id: 'torpedo', torpedoes: 3 }])), 5).includes('TORPEDO_COUNT'));
  const monkey = { species: 'kayarian', path: [5, 5, 5, 6], dots: { species: 'reflex', r2: 'reflex', r4: 'willpower' }, specialty: 'space' };
  const locked = deriveMech(data, mech('light', [{ id: 'torpedo', torpedoes: 2, cascade: 1 }]));
  assert.ok(itemCodes(locked, 5).includes('CASCADE_LOCKED'));
  const res = deriveBuild(data, { pilot: monkey, mech: mech('light', [{ id: 'torpedo', torpedoes: 2, cascade: 2 }]) });
  assert.ok(!res.mech.items[4].issues.some(i => i.code.startsWith('CASCADE')));
  assert.equal(res.mech.items[4].st.cost, 15 + 20);
});

test('module reinforcement targets: head, weapons and internals listed with who holds them', () => {
  const r = deriveMech(data, mech('medium', ['autocannon', { id: 'module-reinf', target: 5 }, { id: 'module-reinf', target: 'head' }]));
  const t = Object.fromEntries(r.reinfTargets.map(x => [x.key, x.by]));
  assert.equal(t.head, 7);
  assert.equal(t[5], 6);
  assert.equal(t[1], null);
  assert.equal(r.items[4].module.armor, 1);
  const twice = deriveMech(data, mech('medium', ['autocannon', { id: 'module-reinf', target: 5 }, { id: 'module-reinf', target: 5 }]));
  assert.ok(itemCodes(twice, 7).includes('MODULE_REINF_TWICE'));
});

test('stabilizer target: picks among oversized weapons; a stale target without a stabilizer is ignored', () => {
  const r = deriveMech(data, mech('medium', ['stabilizer', 'punt-gun', 'hammer'], { stabilizerTarget: 7 }));
  assert.deepEqual(r.stabCandidates, [6, 7]);
  assert.equal(r.stabUid, 7);
  assert.ok(itemCodes(r, 6).includes('STABILIZER_TAKEN'));
  assert.ok(!codes(deriveMech(data, mech('medium', ['autocannon'], { stabilizerTarget: 9 }))).includes('STABILIZER_TARGET_BAD'));
});

test('mounts: saved slots win, so two weapons can swap hardpoints', () => {
  const r = deriveMech(data, mech('medium', [{ id: 'autocannon', slot: 'gimbal-3' }, { id: 'rotary', slot: 'gimbal-1' }, { id: 'claws', slot: 'hand-R' }, { id: 'xrail', slot: 'hand-L' }]));
  const at = id => r.slots.find(s => s.id === id).uid;
  assert.equal(at('gimbal-3'), 5); assert.equal(at('gimbal-1'), 6); assert.equal(at('hand-R'), 7); assert.equal(at('hand-L'), 8);
  const full = deriveMech(data, mech('medium', ['claws', 'monoblade', 'stiletto']));
  assert.ok(itemCodes(full, 7).includes('NO_FREE_HAND'));
});

test('Heirloom: prismatic shield fits a Light (shield HP 8, B grade, free); divine bolt gun is A grade', () => {
  const pride = { species: 'human', path: [3, 3, 3, 5], specialty: 'urban', dots: { species: 'willpower', r2: 'reflex', r4: 'willpower' }, hatred: { r4: 'x' }, choices: { heirloom: 'prismatic' } };
  const res = deriveBuild(data, { pilot: pride, mech: { ...mech('light', [{ id: 'prismatic', grade: 'B', free: true, src: 'heirloom' }]), budget: 'pilot' } });
  assert.deepEqual({ hp: res.mech.shield.hp, prismatic: res.mech.shield.prismatic }, { hp: 8, prismatic: true });
  const it = res.mech.items.find(i => i.id === 'prismatic');
  assert.equal(it.st.cost, 0);
  assert.ok(!it.issues.some(i => i.level === 'error'), it.issues.map(i => i.code).join());
  assert.equal(partStats(data, data.part['divine-bolt'], 'A', 'medium').str, data.part['bolt-gun'].str + 1);
});

test('selling a path part: half its list price joins the credits, and it can no longer be installed', () => {
  const mara = { species: 'human', path: [3, 4, 3, 2], dots: { species: 'willpower', r2: 'reflex', r4: 'willpower' }, specialty: 'urban', choices: { 'r3c4:trait': 'sound-constitution' }, hatred: { r4: 'x' } };
  const base = deriveBuild(data, { pilot: mara, mech: { frame: 'heavy', budget: 'pilot', parts: [] } });
  const sold = deriveBuild(data, { pilot: { ...mara, sold: ['r3c4:1'] }, mech: { frame: 'heavy', budget: 'pilot', parts: parts({ id: 'autocannon', free: true, src: 'r3c4:1' }) } });
  assert.equal(sold.pilot.credits - base.pilot.credits, 5);
  assert.ok(sold.mech.items[0].issues.some(i => i.code === 'PATH_PART_OVERUSED'));
  assert.equal(sold.mech.pathParts.find(p => p.key === 'r3c4:1').remaining, 0);
});
