// Rebuilds the pregens (pregens.md) and the origins.md examples and checks every number the documents list.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadDataSync, mismatches } from './helpers.js';
import { deriveBuild } from '../js/engine/index.js';
import { PREGENS } from './pregens.js';

const data = loadDataSync();

// Engine values for the keys an expectation lists.
function actual(res, key, exp) {
  const { pilot: p, mech: m, money } = res;
  const byId = (id, field) => {
    const it = m.items.find(i => i.id === id);
    return it ? field(it) : undefined;
  };
  switch (key) {
    case 'stats': return Object.fromEntries(Object.keys(exp).map(k => [k, p.stats[k]]));
    case 'hp': return p.hp;
    case 'pilotDodge': return p.dodge;
    case 'pilotMove': return p.move;
    case 'initiative': return m.initiative?.mod;
    case 'willpowerPool': return p.willpower.pool;
    case 'willpowerSpends': return p.willpower.spends;
    case 'allyReroll': return p.willpower.allyReroll;
    case 'dehum': return p.dehum;
    case 'fellowshipPenalty': return p.fellowshipPenalty;
    case 'specialty': return p.specialty;
    case 'traits': return p.traits.map(t => t.chosen || t.id);
    case 'unlocks': return p.unlocks.map(u => u.id);
    case 'pathParts': return p.parts.map(x => x.part);
    case 'credits': return p.credits;
    case 'spendVials': return p.spend.vials;
    case 'paid': return m.cost;
    case 'listCost': return m.listCost;
    case 'savings': return money.savings;
    case 'space': return `${m.spaceUsed}/${m.capacity}`;
    case 'power': return `${m.draw}/${m.output}`;
    case 'pips': return m.pips;
    case 'move': return m.move;
    case 'charge': return m.charge;
    case 'mechDodge': return m.dodge;
    case 'armor': return m.armor ? `${m.armor.K}/${m.armor.E}/${m.armor.X}` : null;
    case 'integrity': return m.integrity ? `${m.integrity.torso}/${m.integrity.arm}/${m.integrity.leg}` : null;
    case 'shield': return m.shield ? { size: m.shield.size, value: m.shield.value, threshold: m.shield.threshold } : null;
    case 'lock': return m.lock;
    case 'heatShed': return m.heatShed;
    case 'freeTurns': return m.freeTurns;
    case 'heatBase': return m.heatBase;
    case 'heatMissiles': return m.heatMissiles;
    case 'internals': return Object.fromEntries(Object.keys(exp).map(id => [id, byId(id, it => it.module?.integrity)]));
    case 'moduleArmor': return Object.fromEntries(Object.keys(exp).map(id => [id, byId(id, it => it.module?.armor)]));
    case 'hits': return Object.fromEntries(Object.keys(exp).map(id => [id, m.weapons.find(w => w.id === id)?.hit]));
    case 'hitsLocked': return Object.fromEntries(Object.keys(exp).map(id => [id, m.weapons.find(w => w.id === id)?.hitLocked]));
    case 'strength': return Object.fromEntries(Object.keys(exp).map(id => [id, m.weapons.find(w => w.id === id)?.str]));
    case 'gear': return { weaponSlots: p.gear.weaponSlots, itemSlots: p.gear.itemSlots };
    default: throw new Error(`no actual() for ${key}`);
  }
}

// Issues that are expected on finished pregens (notes, not rule breaks).
const OK_CODES = new Set(['PIPS_ODD', 'STABILIZED']);

for (const pg of PREGENS) {
  test(pg.name, () => {
    const res = deriveBuild(data, pg.build);
    const rows = Object.entries(pg.expect).map(([k, v]) => [k, actual(res, k, v), v]);
    const bad = mismatches(rows);
    const errors = res.issues.filter(i => i.level === 'error' || (i.level === 'warn' && !OK_CODES.has(i.code)))
      .filter(i => !(pg.build.mech.frame == null && i.code === 'NO_FRAME'))
      .filter(i => !(pg.build.mech.parts == null && i.code === 'CORE_MISSING'))
      .filter(i => !(pg.name.includes('pilot only') && i.scope === 'mech'));
    const issueLines = errors.map(i => `issue ${i.code}: ${i.text}`);
    assert.deepEqual([...bad, ...issueLines], [], `\n  ${[...bad, ...issueLines].join('\n  ')}`);
  });
}
