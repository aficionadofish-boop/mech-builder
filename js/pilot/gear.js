// Desk panel for pilot gear: armor, the weapon and item bays (3 of the same single-use item share a slot),
// the gear catalogue as LED keys, the Symph instrument, Nocturn blood vials and the credit balance.
import { h } from '../ui/dom.js';
import { pickRow, ledKey, toggleSwitch, drumStepper, led } from '../ui/controls.js';
import { panel, faults, reasons, signedNum } from './deskkit.js';

const idOf = x => (typeof x === 'object' ? x.id : x);
const qtyOf = x => (typeof x === 'object' ? x.qty ?? 1 : 1);

// Add one of an item: single-use items stack in one entry ({ id, qty }), weapons go to the weapon list, the rest to items.
function addGear(data, p, id) {
  const def = data.gearItem[id];
  p.gear = { weapons: [...(p.gear?.weapons || [])], items: [...(p.gear?.items || [])] };
  if (def.singleUse) {
    const i = p.gear.items.findIndex(x => idOf(x) === id);
    if (i >= 0) p.gear.items[i] = { id, qty: qtyOf(p.gear.items[i]) + 1 };
    else p.gear.items.push({ id, qty: 1 });
  } else if (data.gear.weapons.some(w => w.id === id)) p.gear.weapons.push(id);
  else p.gear.items.push(id);
}

// Take one out (the last one of that id; one unit off a stack).
function removeGear(p, id) {
  p.gear = { weapons: [...(p.gear?.weapons || [])], items: [...(p.gear?.items || [])] };
  for (const list of [p.gear.items, p.gear.weapons]) {
    const i = list.map(idOf).lastIndexOf(id);
    if (i < 0) continue;
    const q = qtyOf(list[i]);
    if (q > 1) list[i] = { id, qty: q - 1 }; else list.splice(i, 1);
    return;
  }
}

export function gearCard(ctx) {
  const { data, t, pilot } = ctx;
  const G = t.gear, C = G.limits;
  const card = panel('Pilot gear', {
    cls: 'gear-card',
    note: `Printed on demand: free, except anything that hurts mechs. Carry your armor, ${C.weapons} weapons and ${C.items} other items; up to ${C.stack} of the same single-use item fill one slot.`
  });

  // Armor
  card.append(h('div', { class: 'gear-armor' },
    h('span', { class: 'ctl-label' }, 'Armor'),
    pickRow({
      size: 'small', label: 'Pilot armor', value: pilot.armor,
      options: data.gear.armor.map(a => ({ id: a.id, label: a.name.replace(' suit', ''), sub: `+${a.hp} HP${a.thrusters ? `, dodge +${a.dodge}, move +${a.move}` : ''}` })),
      onPick: v => ctx.set(p => { p.armor = v; })
    }),
    h('span', { class: 'ctl-note' }, `HP ${t.hp} · dodge ${t.dodge} · move ${t.move}. HP only: pilot armor has no armor value.`)));

  // Bays
  const weaponSlots = [], itemSlots = [];
  for (const w of G.weapons) {
    if (w.slots === 0) continue;
    if (w.singleUse) pushStack(itemSlots, w, C.stack);
    else for (let k = 0; k < w.qty; k++) weaponSlots.push({ id: w.id, name: w.name, line: `${signedNum(w.hit)} · ${w.dmg} ${w.dtype} · Str ${w.str} · ${w.rangeText || `range ${w.range}`}` });
  }
  for (const it of G.items) {
    if (it.singleUse) pushStack(itemSlots, it, C.stack);
    else for (let k = 0; k < it.qty; k++) itemSlots.push({ id: it.id, name: it.name });
  }
  const builtIn = [
    ...t.implants.filter(d => d.weapon).map(d => ({ name: d.name, note: 'implant, no slot' })),
    ...G.weapons.filter(w => w.slots === 0).map(w => ({ name: w.name, note: 'summoned, no slot' }))
  ];
  card.append(h('div', { class: 'bays' },
    bay(ctx, 'Weapons', weaponSlots, C.weapons, builtIn),
    bay(ctx, 'Items', itemSlots, C.items, [])));

  // Catalogue
  const carried = {};
  for (const x of [...(pilot.gear?.weapons || []), ...(pilot.gear?.items || [])]) carried[idOf(x)] = (carried[idOf(x)] || 0) + qtyOf(x);
  const key = def => {
    const n = carried[def.id] || 0;
    const w = ctx.what(p => addGear(data, p, def.id));
    const price = def.price ? `${def.price} cr` : null;
    return ledKey({
      on: n > 0, label: `${def.name}${n ? ` ×${n}` : ''}`, badge: price, disabled: !!w.errors.length,
      title: w.errors.length ? reasons(w) : (def.special || def.text || ''),
      onClick: () => ctx.set(p => addGear(data, p, def.id))
    });
  };
  const weapons = data.gear.weapons.filter(w => !w.singleUse);
  const single = [...data.gear.weapons, ...data.gear.items].filter(x => x.singleUse);
  const items = data.gear.items.filter(x => !x.singleUse);
  card.append(h('div', { class: 'gear-cat' },
    h('div', { class: 'gear-group' }, h('span', { class: 'ctl-label' }, 'Weapons'), h('div', { class: 'chips small' }, weapons.map(key))),
    h('div', { class: 'gear-group' }, h('span', { class: 'ctl-label' }, `Single use, ${C.stack} per slot`), h('div', { class: 'chips small' }, single.map(key))),
    h('div', { class: 'gear-group' }, h('span', { class: 'ctl-label' }, 'Equipment'), h('div', { class: 'chips small' }, items.map(key)))));

  // Species extras
  const extras = h('div', { class: 'gear-extras' });
  if (t.flags.symph || (pilot.gear?.weapons || []).includes(data.rules.signatureInstrument.id)) {
    const si = data.rules.signatureInstrument;
    const on = (pilot.gear?.weapons || []).includes(si.id);
    const w = ctx.what(p => { p.gear = { ...p.gear, weapons: on ? p.gear.weapons.filter(x => x !== si.id) : [...p.gear.weapons, si.id] }; });
    extras.append(h('div', { class: 'extra-line' },
      toggleSwitch({ on, label: si.name, title: reasons(w), onToggle: () => ctx.set(p => { p.gear = { ...p.gear, weapons: on ? p.gear.weapons.filter(x => x !== si.id) : [...p.gear.weapons, si.id] }; }) }),
      h('span', { class: 'ctl-note' }, `+${si.hit}, ${si.dmg} damage, Str ${si.str}, range ${si.range}. ${si.special}`)));
  }
  if (t.species?.vialCost || pilot.vials) {
    const cost = t.species?.vialCost || 0;
    const w = ctx.what(p => { p.vials = (p.vials || 0) + 1; });
    extras.append(h('div', { class: 'extra-line' },
      h('span', { class: 'ctl-label' }, 'Blood vials'),
      drumStepper({ value: pilot.vials || 0, max: 99, label: 'Blood vials', digits: 2, upDisabled: !!w.errors.length, upTitle: reasons(w) || `${cost} credits each.`, onChange: v => ctx.set(p => { p.vials = Math.max(0, v); }) }),
      h('span', { class: 'ctl-note' }, `${cost} cr each, ${t.spend.vials} cr spent. Drinking one is free, even in the cockpit: heals 2 HP; the first in a fight also gives +1 Reflex. Vials take no carry slots.`)));
  }
  if (extras.childElementCount) card.append(extras);

  card.append(h('div', { class: 'money-line' },
    moneyCell('Earned', t.credits), moneyCell('Gear', -t.spend.gear), moneyCell('Implants', -t.spend.implants),
    t.spend.vials ? moneyCell('Vials', -t.spend.vials) : null, moneyCell('Left for the mech', t.available, t.available < 0 ? 'bad' : 'total')));
  card.append(faults(ctx.issues('gear')));
  return card;
}

function pushStack(slots, def, stack) {
  for (let left = def.qty; left > 0; left -= stack) slots.push({ id: def.id, name: def.name, count: Math.min(stack, left), stack });
}

function bay(ctx, title, slots, limit, builtIn) {
  const n = Math.max(limit, slots.length);
  const row = h('div', { class: 'bay-slots' });
  for (let i = 0; i < n; i++) {
    const s = slots[i];
    const over = i >= limit;
    if (!s) { row.append(h('div', { class: 'slot empty' }, h('span', { class: 'slot-no' }, String(i + 1)), h('span', { class: 'slot-empty' }, 'empty'))); continue; }
    row.append(h('div', { class: ['slot', over ? 'over' : ''] },
      h('span', { class: 'slot-no' }, String(i + 1)),
      h('span', { class: 'slot-name' }, s.name),
      s.line ? h('span', { class: 'slot-line' }, s.line) : null,
      s.stack ? h('span', { class: 'slot-stack' }, Array.from({ length: s.stack }, (_, k) => led(k < s.count, 'amber'))) : null,
      h('button', { type: 'button', class: 'slot-x', title: s.stack ? 'Take one out' : 'Take it out', 'aria-label': `Remove ${s.name}`, onclick: () => ctx.set(p => removeGear(p, s.id)) }, '×')));
  }
  return h('div', { class: 'bay' },
    h('div', { class: 'bay-head' }, h('span', { class: 'ctl-label' }, title), h('span', { class: ['bay-count', slots.length > limit ? 'bad' : ''] }, `${slots.length} / ${limit}`)),
    row,
    builtIn.length ? h('div', { class: 'built-in' }, builtIn.map(b => h('span', { class: 'built-tag' }, led(true, 'green'), ` ${b.name} `, h('small', null, b.note)))) : null);
}

function moneyCell(label, v, tone = '') {
  return h('div', { class: ['money-cell', tone] }, h('span', { class: 'money-l' }, label), h('span', { class: 'money-v' }, `${v < 0 ? '−' : ''}${Math.abs(v)}`));
}
