// Desk panels for what the chart hands out: path parts (choices, selling at half price) and traits
// (Hatred targets and give-ups, generic trait picks with their terrain or species, the Heirloom item).
import { h } from '../ui/dom.js';
import { featureTitle, featureText } from '../ui/feature.js';
import { ledKey, pickRow, led, issueBadge } from '../ui/controls.js';
import { weaponName } from '../names.js';
import { pathPartSales, genericSubName } from '../engine/pilot.js';
import { panel, faults, reasons, setSub, signedNum } from './deskkit.js';

// ---------------------------------------------------------------- path parts

export function partsCard(ctx) {
  const { data, t, st } = ctx;
  const sales = pathPartSales(data, t, st.mech.parts, ctx.opts.frame);
  const card = panel('Parts from your path', {
    note: 'Free, C grade unless stated. They still take space and power. Install them in the hangar, or sell spare ones here for half the list price.'
  });
  if (!t.parts.length) card.append(h('p', { class: 'desk-empty' }, 'No parts yet. Hangar Apprentice, Navy Deckhand and others hand some out.'));
  for (const p of t.parts) {
    const sale = sales.find(s => s.key === p.key);
    const box = h('div', { class: 'part-line' }, h('span', { class: 'part-src' }, p.src));
    if (p.choiceKey) {
      box.append(h('b', null, p.label),
        h('div', { class: 'chips small' }, (p.options || []).map(id => ledKey({
          on: p.part === id, label: data.part[id].name, title: weaponName(data.part[id]),
          onClick: () => ctx.set(q => { q.choices = { ...q.choices, [p.choiceKey]: id }; })
        }))));
    } else {
      const part = p.part ? data.part[p.part] : null;
      const name = p.special && !part ? p.label : `${p.qty > 1 ? p.qty + '× ' : ''}${p.grade !== 'C' ? p.grade + '-grade ' : ''}${part ? part.name : p.label}`;
      box.append(h('b', null, name));
      if (p.special === 'reactor-by-frame') box.append(h('span', { class: 'desk-note tight' }, 'Matches the size of the frame you pick.'));
      if (p.special === 'stolen-frame') box.append(h('span', { class: 'desk-note tight' }, 'Reinforced bulkhead built in: armor +1, no move or space penalty.'));
    }
    if (sale) box.append(saleKeys(ctx, sale));
    card.append(box);
  }
  if (t.unlocks.length) card.append(h('p', { class: 'unlock-line' }, led(true, 'amber'), ` Unlocked: ${t.unlocks.join(', ')}`));
  if (t.sold.length) card.append(h('p', { class: 'sold-line' }, `Sold: ${t.sold.map(s => `${s.label} +${s.value}`).join(', ')} cr`));
  const stale = t.issues.some(i => i.code === 'SOLD_UNKNOWN');
  card.append(faults(ctx.issues('parts')));
  if (stale) card.append(h('button', { type: 'button', class: 'push small', onclick: () => ctx.set(q => { q.sold = q.sold.filter(k => t.parts.some(pp => pp.key === k)); }) }, 'Clear old sales'));
  return card;
}

// One key per unit the path gives: installed in the mech (locked), sold (click to keep), spare (click to sell).
function saleKeys(ctx, sale) {
  const row = h('div', { class: 'unit-keys' });
  if (!sale.sellable) { row.append(h('span', { class: 'unit-note' }, sale.reason)); return row; }
  for (let u = 0; u < sale.qty; u++) {
    if (u < sale.installed) {
      row.append(ledKey({ on: true, cls: 'unit in', label: 'In the mech', disabled: true, title: 'Installed in the hangar. Remove it there to sell it.' }));
    } else if (u < sale.installed + sale.sold) {
      row.append(ledKey({
        on: true, cls: 'unit sold', label: `Sold +${sale.value} cr`, title: 'Click to keep it instead.',
        onClick: () => ctx.set(p => { const i = p.sold.lastIndexOf(sale.key); if (i >= 0) p.sold.splice(i, 1); })
      }));
    } else {
      const w = ctx.what(p => { p.sold = [...(p.sold || []), sale.key]; });
      row.append(ledKey({
        on: false, cls: 'unit', label: `Sell +${sale.value} cr`, disabled: !!w.errors.length, title: reasons(w) || `Sell for half the list price: +${sale.value} credits.`,
        onClick: () => ctx.set(p => { p.sold = [...(p.sold || []), sale.key]; })
      }));
    }
  }
  return row;
}

// ---------------------------------------------------------------- traits

export function traitsCard(ctx) {
  const { t } = ctx;
  const card = panel('Traits', { cls: 'traits-card' });
  const cards = h('div', { class: 'trait-cards' });
  if (t.species) cards.append(traitShell({ name: featureTitle(t.species), src: t.species.name, kind: 'species' }, h('p', null, featureText(t.species))));
  for (const tr of t.traits) cards.append(traitCardEl(ctx, tr));
  if (!cards.childElementCount) cards.append(h('p', { class: 'desk-empty' }, 'Traits come from the chart. Hover a card on the board to read them.'));
  card.append(cards, faults(ctx.issues('traits')));
  return card;
}

function traitShell(tr, ...body) {
  return h('article', { class: ['trait-card', tr.kind || '', tr.id === 'hatred' || tr.id === 'infamous' ? 'hatred' : ''] },
    h('header', null, h('b', null, tr.title || tr.name), h('span', { class: 'trait-src' }, tr.src)), ...body);
}

function traitCardEl(ctx, tr) {
  const { data } = ctx;
  const fromLevel = /^level/.test(tr.key);
  const shown = tr.picked || tr;
  const title = `${shown.name}${tr.sub ? ` (${genericSubName(data, data.traits.generic[tr.chosen || tr.id], tr.sub)})` : ''}`;
  const body = [];
  if (tr.targetKey) {
    const inp = h('input', { class: 'trait-input', value: tr.target, placeholder: tr.hint, 'aria-label': `${tr.name} target`, 'data-fid': `target-${tr.key}` });
    inp.addEventListener('change', () => ctx.set(p => { p.hatred = { ...p.hatred, [tr.targetKey]: inp.value.trim() }; }));
    body.push(h('label', { class: 'trait-target' }, h('span', null, tr.id === 'infamous' ? 'Infamous with' : 'Hates'), inp));
  }
  body.push(h('p', null, shown.text));
  if (!fromLevel) {
    if (tr.giveUpKey) body.push(giveUpRow(ctx, tr));
    if (tr.choiceKey) body.push(choiceKeys(ctx, tr));
    if (tr.subOptions) body.push(subKeys(ctx, tr));
  }
  return traitShell({ ...tr, title }, ...body);
}

// Hatred: give up one earlier pick for +1 melee against the target. Each key previews the credits it costs.
function giveUpRow(ctx, tr) {
  const opts = [{ id: 'none', label: 'Keep all' }];
  for (const o of tr.giveUpOptions) {
    const w = ctx.what(p => { p.giveUp = { ...p.giveUp, [tr.giveUpKey]: o.row }; });
    const cr = tr.giveUpRequested === o.row ? null : w.delta.credits;
    opts.push({ id: String(o.row), label: `R${o.row} ${o.name}`, sub: cr ? `${signedNum(cr)} cr` : '', disabled: !!w.errors.length, title: reasons(w) });
  }
  const box = h('div', { class: 'give-up' },
    h('div', { class: 'desk-label' }, 'Give up an earlier pick'),
    pickRow({
      size: 'small', wrap: true, label: 'Give up an earlier pick', value: tr.giveUpRequested != null ? String(tr.giveUpRequested) : 'none', options: opts,
      onPick: v => ctx.set(p => { p.giveUp = { ...p.giveUp }; if (v === 'none') delete p.giveUp[tr.giveUpKey]; else p.giveUp[tr.giveUpKey] = Number(v); })
    }));
  if (tr.giveUp != null) {
    const name = tr.giveUpOptions.find(o => o.row === tr.giveUp)?.name;
    box.append(h('p', { class: 'give-up-state' }, led(true, 'red'), ` Row ${tr.giveUp} (${name}) given up: its dot, credits, parts, trait and unlocks are gone, its Dehumanized stays. +1 to melee attacks against ${tr.target || 'the target'}.`));
  } else if (tr.giveUpRequested != null) {
    const iss = ctx.t.issues.find(i => i.area === 'traits' && /GIVE_UP/.test(i.code) && (i.row === tr.giveUpRequested || i.row === Number(tr.giveUpKey.slice(1))));
    if (iss) box.append(h('p', { class: 'give-up-state' }, issueBadge(iss), ' ', iss.text));
  } else box.append(h('p', { class: 'give-up-state' }, led(false), ' Nothing given up: no melee bonus (the +1 comes only with a give-up).'));
  return box;
}

// Generic trait or Heirloom item: one key per option; keys that would break a limit are locked with the reason.
function choiceKeys(ctx, tr) {
  const { data } = ctx;
  const pool = tr.choiceKey === 'heirloom' ? data.traits.heirloom : data.traits.generic;
  return h('div', { class: 'chips small' }, tr.options.map(o => {
    const on = tr.chosen === o;
    const w = on ? null : ctx.what(p => { p.choices = { ...p.choices, [tr.choiceKey]: o }; });
    const limit = pool[o].limitText && pool[o].limitText !== 'no limit' && pool[o].limitText !== 'not set' ? `limit ${pool[o].limitText}` : '';
    return ledKey({
      on, label: pool[o].name, disabled: !!w?.errors.length,
      title: w?.errors.length ? reasons(w) : `${pool[o].text}${limit ? ` (${limit})` : ''}`,
      onClick: () => ctx.set(p => { p.choices = { ...p.choices, [tr.choiceKey]: o }; })
    });
  }));
}

// Learned Survivor (terrain) and Linguist (species): the trait's limit counts per pick.
export function subKeys(ctx, tr) {
  const { data } = ctx;
  const def = data.traits.generic[tr.chosen || tr.id];
  return h('div', { class: 'sub-choice' },
    h('div', { class: 'desk-label' }, def.limitPer === 'terrain' ? 'Terrain' : 'Language'),
    h('div', { class: 'chips small' }, tr.subOptions.map(s => {
      const on = tr.sub === s;
      const w = on ? null : ctx.what(p => setSub(p, tr.subKey, s));
      return ledKey({
        on, label: genericSubName(data, def, s), disabled: !!w?.errors.length, title: w ? reasons(w) : '',
        onClick: () => ctx.set(p => setSub(p, tr.subKey, s))
      });
    })));
}
