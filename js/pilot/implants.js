// Desk panel for implants: the catalogue as cards (fitting fee, Dehumanized, effect, the 5+ / 8+ tiers),
// the full conversion switch with its Willpower burn, the two packages, species limits and a Dehumanized LED bar
// that previews each card on hover.
import { h } from '../ui/dom.js';
import { ledKey, toggleSwitch, drumStepper, drumCounter, led, issueBadge } from '../ui/controls.js';
import { IMPLANT_PACKAGES, applyPackage, implantRepeatable, implantTiers } from '../engine/pilot.js';
import { panel, faults, reasons, dhLeds, signedNum } from './deskkit.js';

const idOf = x => (typeof x === 'string' ? x : x.id);

const GROUPS = [
  { kind: 'prosthetic', title: 'Prosthetics', note: 'Restore a lost part. No Dehumanized.' },
  { kind: 'body', title: 'Enhanced implants', note: 'Dehumanized 0 for small parts, 1 for a limb or a body system, 2 for the skeleton.' },
  { kind: 'mechadendrite', title: 'Mechadendrites', note: 'Need a port. They plug in: no surgery, no fee. Own several, one plugged in at a time; swap them outside a fight.' },
  { kind: 'brain', title: 'Brain implants', note: 'Still cost their Dehumanized after a full conversion.' }
];

// Species rules from implants.md, shown as a plate.
const SPECIES_NOTE = {
  rekar: 'Rekar: Dehumanized is fixed at 7. Implants never change it.',
  ab: 'Artificial Being: implants go in as body modules and add no Dehumanized at all.',
  nocturn: 'Nocturn: nothing that replaces or adds to the blood system (synthetic circulation, extra hearts, bio-dynamo).',
  symph: 'Symph: anything that replaces the throat ruins the singing voice. No voice: no Song, no amps, no instrument magic.'
};

export function implantsPanel(ctx) {
  const { data, t, pilot } = ctx;
  const fitted = {};
  for (const x of pilot.implants || []) fitted[idOf(x)] = (fitted[idOf(x)] || 0) + 1;
  const conv = !!fitted['full-conversion'];
  const card = panel('Implants', { cls: 'implants-panel' });

  // ---- header: species plate, conversion, packages, fees, Dehumanized
  const gauge = dhLeds(data, t.dehum);
  const preview = v => { gauge.setGhost(v); ghostNum.textContent = v != null && v !== t.dehum ? `→ ${v}` : ''; };
  const ghostNum = h('span', { class: 'dh-ghost' });

  const cd = data.implantRules.fullConversion;
  const convW = ctx.what(p => toggleConversion(p, !conv));
  const convLocked = !conv && convW.errors.length > 0;
  const convBox = h('div', { class: 'conv-box' },
    toggleSwitch({ on: conv, label: cd.name, ledColor: 'red', disabled: convLocked, title: convLocked ? reasons(convW) : reasons(convW) || `Burns ${cd.burn} Willpower on top of any earlier burns.`, onToggle: v => ctx.set(p => toggleConversion(p, v)) }),
    h('span', { class: 'ctl-note' }, `Brain and spine into a new body. Dehumanized +${cd.dehum}, fee ${cd.fitting}, always burns ${cd.burn} Willpower on top of earlier burns. Body implants then add no Dehumanized; fitted with it they cost half.`));
  convBox.addEventListener('mouseenter', () => preview(convW.after.dehum));
  convBox.addEventListener('mouseleave', () => preview(null));

  // One key per package; The Priest gets one key per mechadendrite it can include (the player's choice).
  const pkgKey = (pkg, choice) => {
    const w = ctx.what(p => applyPackage(data, p, pkg.id, choice));
    const nothing = w.pilot.implants.length === (pilot.implants || []).length && w.after.mechadendrites?.plugged === t.mechadendrites?.plugged;
    const label = choice ? data.implant[choice]?.name || choice : null;
    const btn = h('button', {
      type: 'button', class: 'push small pkg', disabled: w.errors.length || nothing ? true : null,
      title: nothing ? 'Already fitted.' : (w.errors.length ? reasons(w) : `Adds the missing implants${label ? ` with the ${label.toLowerCase()} mechadendrite (free)` : ''}: fee ${signedNum(w.delta.implants)} cr, Dehumanized ${signedNum(w.delta.dehum)}.`),
      onclick: () => ctx.set(p => applyPackage(data, p, pkg.id, choice))
    }, choice ? label : `Fit ${pkg.name}`, h('small', null, nothing ? 'fitted' : `${signedNum(w.delta.implants)} cr`));
    btn.addEventListener('mouseenter', () => preview(w.after.dehum));
    btn.addEventListener('mouseleave', () => preview(null));
    return btn;
  };
  const pkgs = h('div', { class: 'pkg-keys' }, IMPLANT_PACKAGES.map(pkg => (pkg.choice
    ? h('span', { class: 'pkg-choice', title: `${pkg.name}: pick its ${pkg.choice.label}` }, h('span', { class: 'ctl-label' }, `Fit ${pkg.name} with`), pkg.choice.options.map(c => pkgKey(pkg, c)))
    : pkgKey(pkg, null))));

  card.append(h('div', { class: 'imp-head' },
    h('div', { class: 'imp-head-l' },
      t.species && SPECIES_NOTE[t.species.id] ? h('p', { class: 'species-plate' }, led(true, 'amber'), ' ', SPECIES_NOTE[t.species.id]) : h('p', { class: 'species-plate' }, led(false), ' The parts are free; the fitting is surgery and costs credits.'),
      convBox,
      h('div', { class: 'pkg-row' }, h('span', { class: 'ctl-label' }, 'Packages'), pkgs,
        (pilot.implants || []).length ? h('button', { type: 'button', class: 'push red small', title: 'Remove every implant (the conversion\'s Willpower burn goes with it).', onclick: () => ctx.set(p => { p.implants = []; p.plugged = null; }) }, 'Remove all') : null)),
    h('div', { class: 'imp-meters' },
      h('div', { class: 'meter' }, h('span', { class: 'ctl-label' }, 'Fees'), drumCounter(t.spend.implants, { digits: 3, unit: 'cr' })),
      h('div', { class: 'meter dh' },
        h('div', { class: 'dh-head' }, h('span', { class: 'ctl-label' }, 'Dehumanized'), h('b', { class: 'dh-num' }, t.dehum ?? '–'), ghostNum),
        gauge,
        h('span', { class: 'ctl-note' }, t.dehumBand ? `${t.dehumBand.label}. Machine parts work better the higher it is.` : 'Pick a species first.')))));

  // ---- catalogue
  for (const g of GROUPS) {
    const defs = data.implants.filter(d => d.kind === g.kind);
    card.append(h('div', { class: 'imp-group' },
      h('div', { class: 'imp-group-head' }, h('b', null, g.title), h('span', { class: 'ctl-note' }, g.note)),
      h('div', { class: 'imp-cards' }, defs.map(def => implantCard(ctx, def, fitted[def.id] || 0, conv, preview)))));
  }
  card.append(faults(ctx.issues('implants')));
  return card;
}

// The conversion's Willpower burn is counted by the engine (always 1, on top of other burns).
function toggleConversion(p, on) {
  p.implants = [...(p.implants || [])];
  const has = p.implants.some(x => idOf(x) === 'full-conversion');
  if (on && !has) p.implants.unshift('full-conversion');
  if (!on && has) p.implants = p.implants.filter(x => idOf(x) !== 'full-conversion');
}

function removeOne(p, id) {
  p.implants = [...(p.implants || [])];
  const i = p.implants.map(idOf).lastIndexOf(id);
  if (i >= 0) p.implants.splice(i, 1);
  if (p.plugged === id && !p.implants.some(x => idOf(x) === id)) p.plugged = null;
}

function implantCard(ctx, def, n, conv, preview) {
  const { t, pilot } = ctx;
  const rep = implantRepeatable(def);
  const add = ctx.what(p => { p.implants = [...(p.implants || []), def.id]; });
  const rem = n ? ctx.what(p => removeOne(p, def.id)) : null;
  // Dehumanized and fee for this pilot: what one more (or the fitted one) changes.
  const dh = n && !rep ? -rem.delta.dehum : add.delta.dehum;
  const fee = n && !rep ? -rem.delta.implants : add.delta.implants;
  const blocked = !n && add.errors.length > 0;
  const cardEl = h('article', { class: ['imp-card', n ? 'fitted' : '', blocked ? 'blocked' : ''] });

  const dhBadge = h('span', { class: ['imp-tag', 'dh', dh !== def.dehum ? 'changed' : ''], title: dh !== def.dehum ? `Listed +${def.dehum}; +${dh} for this pilot.` : 'Dehumanized' },
    `Dh +${dh}`, dh !== def.dehum ? h('s', null, `+${def.dehum}`) : null);
  const feeBadge = h('span', { class: ['imp-tag', 'fee', fee !== def.fitting ? 'changed' : ''], title: fee !== def.fitting ? `Listed fee ${def.fitting}; ${fee} here (half with the conversion, rounded up over the total).` : 'Fitting fee' },
    def.fitting ? `${fee} cr` : 'free', fee !== def.fitting && def.fitting ? h('s', null, `${def.fitting}`) : null);
  cardEl.append(h('header', null, h('b', null, def.name), h('span', { class: 'imp-tags' }, dhBadge, feeBadge)));
  cardEl.append(h('p', { class: 'imp-text' }, def.text.replace(/^pilots\.md: /, '')));

  const tiers = implantTiers(ctx.data, def);
  if (tiers.length) {
    cardEl.append(h('div', { class: 'imp-tiers' }, tiers.map(tr => {
      const on = t.dehum != null && t.dehum >= tr.at;
      return h('div', { class: ['tier', on && n ? 'on' : '', on ? 'reached' : ''] }, led(on && n > 0, 'green'), h('b', null, `${tr.at}+`), ` ${tr.text}`);
    })));
  }

  const foot = h('footer', null);
  if (rep) {
    foot.append(drumStepper({
      value: n, max: 9, digits: 1, label: def.name, upDisabled: add.errors.length > 0,
      upTitle: add.errors.length ? reasons(add) : `Fit one more: fee ${signedNum(add.delta.implants)} cr.`, downTitle: 'Remove one.',
      onChange: v => ctx.set(p => { if (v > n) p.implants = [...(p.implants || []), def.id]; else removeOne(p, def.id); })
    }), h('span', { class: 'ctl-note' }, def.id === 'extra-heart' ? 'Each adds one use.' : 'One per lost part.'));
  } else {
    foot.append(ledKey({
      on: n > 0, label: n ? 'Fitted' : 'Fit', disabled: blocked, title: n ? 'Click to remove.' : (blocked ? reasons(add) : `Fee ${fee} cr, Dehumanized +${dh}.`),
      onClick: () => ctx.set(p => { if (n) removeOne(p, def.id); else p.implants = [...(p.implants || []), def.id]; })
    }));
  }
  // Mechadendrites: several may be owned, one is plugged in (swap outside a fight).
  if (def.kind === 'mechadendrite' && n) {
    const isPlugged = t.mechadendrites?.plugged === def.id;
    foot.append(ledKey({
      on: isPlugged, label: isPlugged ? 'Plugged in' : 'Plug in', disabled: isPlugged,
      title: isPlugged ? 'This one is plugged in. Plug in another to swap (outside a fight).' : 'Swap: plug this one in instead (outside a fight). The other stays as a spare.',
      onClick: () => ctx.set(p => { p.plugged = def.id; })
    }));
  }
  if (conv && def.kind === 'body' && n) {
    const entries = (pilot.implants || []).filter(x => idOf(x) === def.id);
    const withConv = entries.every(x => typeof x === 'string' || x.conversion !== false);
    foot.append(toggleSwitch({
      on: withConv, label: 'With the conversion', title: 'Fitted during the conversion: half the fee. Off: fitted later at the full fee.',
      onToggle: v => ctx.set(p => { p.implants = p.implants.map(x => (idOf(x) === def.id ? (v ? def.id : { id: def.id, conversion: false }) : x)); })
    }));
  }
  const shown = n ? [] : [...add.errors, ...add.warns];
  for (const iss of shown.slice(0, 2)) foot.append(issueBadge(iss));
  cardEl.append(foot);

  cardEl.addEventListener('mouseenter', () => preview(n && !rep ? rem.after.dehum : add.after.dehum));
  cardEl.addEventListener('mouseleave', () => preview(null));
  return cardEl;
}
