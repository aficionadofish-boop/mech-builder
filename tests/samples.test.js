// building.md "Sample builds": the pregen mechs at list price and the pre-built samples (175 budget, no pilot).
// Checks space, output, pips, move, dodge and cost as the table lists them, and that no rule is broken.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadDataSync, mismatches } from './helpers.js';
import { deriveMech } from '../js/engine/index.js';

const data = loadDataSync();

// Compact part list: 'id', 'id:A', 'id*2' (two copies); module reinforcements target by index with { reinf: n } (0-based) or 'head'.
function build(frame, bulkhead, specs, pips) {
  const parts = [];
  let uid = 1;
  for (const s of specs) {
    if (typeof s === 'object') { parts.push({ uid: uid++, grade: 'C', ...s }); continue; }
    const [idg, n] = s.split('*');
    const [id, grade] = idg.split(':');
    for (let k = 0; k < Number(n || 1); k++) parts.push({ uid: uid++, id, grade: grade || 'C' });
  }
  const p = { ...pips };
  if (p.WEP && typeof p.WEP === 'object') {
    const w = {};
    for (const [id, v] of Object.entries(p.WEP)) w[parts.find(x => x.id === id).uid] = v;
    p.WEP = w;
  }
  return { frame, bulkhead, parts, pips: p, budget: 'prebuilt' };
}

const CORE = { light: 'reactor-s', medium: 'reactor-m', heavy: 'reactor-l' };
const core = (frame, reactorGrade = 'C', sensorGrade = 'C') => [`${CORE[frame]}:${reactorGrade}`, 'distributor', `sensors:${sensorGrade}`];

const SAMPLES = [
  // pregen mechs (list price)
  ['Bastion-rail', build('heavy', 'military', [...core('heavy'), 'life-m', 'shield-l', 'heat-sink', 'frame-reinf', 'railgun', 'missile-rack', 'autocannon'], { WEP: { railgun: 2 }, ENG: 4 }),
    { space: '50/50', power: '15/16', pips: 6, move: 4, dodge: 2, cost: 143 }],
  ['Grappler-hammer', build('heavy', 'reinforced', [...core('heavy'), 'life-m', 'shield-l:B', 'frame-reinf', 'heat-sink*2', 'hammer', 'claws', 'rotary*2'], { WEP: { hammer: 1 }, ENG: 4, SHD: 1 }),
    { space: '46/46', power: '15/16', pips: 6, move: 3, dodge: 2, cost: 152 }],
  ['Symph-M', build('medium', 'reactive', [...core('medium'), 'life-m', 'tempo', 'frame-reinf', 'heat-sink*2', 'ammo-s', { id: 'module-reinf', target: 3 }, 'amp-m', 'autocannon', 'missile-rack', 'rotary'], { ENG: 5 }),
    { space: '41/42', power: '14/14', pips: 5, move: 9, dodge: 3, cost: 143 }],
  ['Stalker', build('light', 'lightweight', ['echobone', 'distributor', 'sensors', 'life-s', 'targeting', 'frame-reinf', 'heat-sink', 'ammo-s', 'rotary', 'laser-s', 'torpedo*2'], { WEP: { 'laser-s': 2 }, ENG: 2 }),
    { space: '26/26', power: '7/8', pips: 4, move: 9, dodge: 5, cost: 134 }],
  ['Wrestler', build('medium', 'reactive', [...core('medium'), 'life-s', 'shield-m', 'heat-sink', 'ammo-s', 'frame-reinf', 'bolt-gun', 'claws', 'autocannon:A', 'missile-rack', 'rotary'], { ENG: 3, SHD: 2 }),
    { space: '41/42', power: '14/14', pips: 5, move: 7, dodge: 3, cost: 154 }],
  ['Lancer', build('heavy', 'military', [...core('heavy'), 'life-m', 'shield-m', 'heat-sink*2', 'ammo-s', 'railgun', 'mass-driver', 'missile-rack', 'rotary'], { WEP: { railgun: 2 }, ENG: 4 }),
    { space: '49/50', power: '16/16', pips: 6, move: 4, dodge: 2, cost: 153 }],
  ['Missile boat', build('heavy', 'reinforced', [...core('heavy', 'C', 'A'), 'life-s', 'ammo-m', 'heat-sink*5', 'missile-rack*4'], { ENG: 6 }),
    { space: '46/46', power: '8/16', pips: 6, move: 4, dodge: 2, cost: 153 }],
  // pre-built samples
  ['Wisp-gun', build('light', 'lightweight', [...core('light', 'A', 'A'), 'life-s', 'frame-reinf', 'heat-sink', 'targeting', 'ammo-s', 'rotary:A', 'laser-s', 'torpedo', 'monoblade'], { WEP: { 'laser-s': 3 }, ENG: 2 }),
    { space: '26/26', power: '10/10', pips: 5, move: 9, dodge: 5, cost: 161 }],
  ['Wisp-force', build('light', 'lightweight', [...core('light', 'A', 'A'), 'life-s', 'frame-reinf', 'heat-sink', 'ammo-s', 'rotary:A', 'laser-s', 'torpedo', 'force-blade'], { WEP: { 'laser-s': 3 }, ENG: 2 }),
    { space: '25/26', power: '10/10', pips: 5, move: 9, dodge: 5, cost: 150 }],
  ['Warden', build('medium', 'reactive', [...core('medium'), 'life-m', 'shield-m', 'heat-sink*2', 'ammo-s', 'frame-reinf', 'missile-rack', 'autocannon:A', 'laser-m'], { WEP: { 'laser-m': 3 }, ENG: 2 }),
    { space: '42/42', power: '14/14', pips: 5, move: 6, dodge: 3, cost: 150 }],
  ['Warden-rail', build('medium', 'reactive', [...core('medium', 'A'), 'life-m', 'shield-m', 'heat-sink*3', 'ammo-s', 'xrail', 'laser-m', 'missile-rack'], { WEP: { xrail: 2, 'laser-m': 2 }, ENG: 2 }),
    { space: '39/42', power: '16/18', pips: 6, move: 6, dodge: 3, cost: 175 }],
  ['Bastion', build('heavy', 'military', [...core('heavy'), 'life-m', 'shield-l', 'heat-sink', 'frame-reinf', 'mass-driver', 'autocannon:A', 'missile-rack'], { WEP: { 'mass-driver': 1 }, ENG: 4, SHD: 1 }),
    { space: '50/50', power: '15/16', pips: 6, move: 4, dodge: 2, cost: 158 }],
  ['Bulwark', build('medium', 'reactive', [...core('medium'), 'life-m', 'shield-m', 'heat-sink*2', 'frame-reinf', 'stabilizer', 'punt-gun', 'autocannon:A', 'rotary'], { WEP: { 'punt-gun': 1 }, ENG: 2, SHD: 2 }),
    { space: '42/42', power: '13/14', pips: 5, move: 6, dodge: 3, cost: 154 }],
  ['Hammer', build('heavy', 'military', [...core('heavy'), 'life-m', 'shield-l', 'frame-reinf', 'heat-sink', 'hammer', 'mass-driver', 'missile-rack'], { WEP: { hammer: 1, 'mass-driver': 1 }, ENG: 4 }),
    { space: '50/50', power: '16/16', pips: 6, move: 4, dodge: 2, cost: 146 }],
  ['Symph-L', build('light', 'lightweight', [...core('light', 'A'), 'life-s', 'tempo', 'frame-reinf', 'heat-sink', 'ammo-s', 'amp-s', 'rotary', 'monoblade', 'torpedo'], { ENG: 5 }),
    { space: '25/26', power: '10/10', pips: 5, move: 12, dodge: 5, cost: 145 }],
  ['Symph-H', build('heavy', 'military', [...core('heavy'), 'life-m', 'tempo', 'frame-reinf', 'ammo-m', 'heat-sink*2', { id: 'module-reinf', target: 12 }, { id: 'module-reinf', target: 'head' }, 'amp-l', 'autocannon', 'missile-rack'], { ENG: 6 }),
    { space: '48/50', power: '16/16', pips: 6, move: 5, dodge: 2, cost: 159 }]
];

// Notes that are fine on a pre-built mech with no pilot.
const OK = new Set(['SPECIES_UNSET', 'PIPS_ODD', 'STABILIZED']);

for (const [name, mech, exp] of SAMPLES) {
  test(`building.md sample: ${name}`, () => {
    const r = deriveMech(data, mech, null);
    const rows = [
      ['space', `${r.spaceUsed}/${r.capacity}`, exp.space],
      ['power', `${r.draw}/${r.output}`, exp.power],
      ['pips', r.pips, exp.pips],
      ['move', r.move, exp.move],
      ['dodge', r.dodge, exp.dodge],
      ['cost', r.cost, exp.cost]
    ];
    const bad = mismatches(rows);
    const issues = r.issues.filter(i => i.level !== 'info' && !OK.has(i.code)).map(i => `issue ${i.code}: ${i.text}`);
    assert.deepEqual([...bad, ...issues], [], `\n  ${[...bad, ...issues].join('\n  ')}`);
  });
}
