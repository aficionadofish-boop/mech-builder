// Stat pips (clickable, also on the clipboard), the stat-dot panel and the pilot numbers panel.
import { h } from '../ui/dom.js';
import { shake, toast } from '../ui/anim.js';
import { update } from '../state.js';
import { statIds } from './tally.js';
import { pickRow, ledKey } from '../ui/controls.js';
import { panel, faults, setDot, reasons } from './deskkit.js';

const MAX = 5;

// Five pips for one stat. Clicking moves a flexible dot to (or away from) this stat.
export function statPips(data, id, t, { preview = null, small = false } = {}) {
  const v = t.stats[id];
  const row = h('span', { class: ['pips', small ? 'small' : ''], role: 'group', 'aria-label': `${id} ${v}` });
  for (let i = 1; i <= MAX; i++) {
    const on = i <= v;
    const ghost = preview != null && preview !== v && i <= preview && i > v;
    const fade = preview != null && preview < v && i > preview && i <= v;
    const b = h('button', {
      type: 'button', class: ['pip', on ? 'on' : '', ghost ? 'ghost-on' : '', fade ? 'ghost-off' : ''],
      'aria-label': `${id} pip ${i}`,
      onclick: e => { e.stopPropagation(); clickPip(data, id, i, t, row); }
    });
    row.append(b);
  }
  return row;
}

function clickPip(data, id, i, t, row) {
  const flexibleTo = t.dotSources.filter(d => d.options.includes(id) && d.chosen !== id);
  const flexibleFrom = t.dotSources.filter(d => d.chosen === id && d.options.length > 1);
  if (i > t.stats[id] && flexibleTo.length) {
    const src = flexibleTo[flexibleTo.length - 1];
    update(s => setDot(s.pilot, src, id));
  } else if (i <= t.stats[id] && flexibleFrom.length) {
    const src = flexibleFrom[flexibleFrom.length - 1];
    const other = src.options.find(o => o !== id);
    update(s => setDot(s.pilot, src, other));
  } else {
    shake(row);
    const name = data.chart.stats.find(x => x.id === id).name;
    toast(t.dotSources.length
      ? `No dot can move ${i > t.stats[id] ? 'to' : 'away from'} ${name}. Dots come from rows 1, 2 and 4 and from level-ups; some cards offer a choice.`
      : 'Dots come from the chart: rows 1, 2 and 4 each give one.');
  }
}

const statName = (data, id) => data.chart.stats.find(x => x.id === id).name;

export function statCard(ctx) {
  const { data, t } = ctx;
  const R = data.rules;
  const card = panel('Stat dots', { note: `Three dots from rows 1, 2 and 4, max ${R.creationStatMax} at creation; each level-up adds one (max ${R.statMax}). Click a pip to move a dot when its source offers a choice.` });
  for (const id of statIds) {
    const def = data.chart.stats.find(x => x.id === id);
    card.append(h('div', { class: 'stat-row' },
      h('div', { class: 'stat-head' }, h('b', null, def.name), h('span', { class: 'stat-val' }, String(t.stats[id]))),
      statPips(data, id, t),
      h('p', { class: 'stat-use' }, def.use)));
  }
  if (t.dotSources.length) {
    card.append(h('div', { class: 'dot-sources' }, t.dotSources.map(d => h('div', { class: 'dot-src' },
      h('span', { class: 'dot-src-name' }, d.label),
      d.options.length > 1
        ? pickRow({
          size: 'small', label: `Dot from ${d.label}`, value: d.chosen,
          options: d.options.map(o => {
            const w = o === d.chosen ? null : ctx.what(p => setDot(p, d, o));
            return { id: o, label: statName(data, o), disabled: !!w?.errors.length, title: w ? reasons(w) : '' };
          }),
          onPick: v => ctx.set(p => setDot(p, d, v))
        })
        : h('span', { class: 'dot-fixed' }, statName(data, d.chosen))
    ))));
  }
  card.append(faults(ctx.issues('stats')));
  return card;
}

function num(label, v, note, tone = '') {
  return h('div', { class: ['numbox', tone] }, h('span', { class: 'numbox-v' }, String(v)), h('span', { class: 'numbox-l' }, label), note ? h('span', { class: 'numbox-n' }, note) : null);
}

export function pilotCard(ctx) {
  const { data, t } = ctx;
  const card = panel('Pilot', { aside: `Level ${t.level}` },
    h('div', { class: 'numbox-grid' },
      num('HP', t.species ? t.hp : '–', t.hpLines.join(' + ')),
      num('Dodge', t.dodge, `Reflex ${t.stats.reflex} + armor ${t.armor.dodge}`),
      num('Move', t.move, t.moveLines.join(' + ') + ' (max 3)'),
      num('Initiative', `d10+${t.initiative.base}`, `level ${t.level} + Reflex ${t.stats.reflex}, then mech size`),
      num('Dehumanized', t.dehum ?? '–', t.dehumBand ? t.dehumBand.label : ''),
      num('Credits left', t.species ? t.available : '–', `earned ${t.credits}, spent ${t.spend.total}`, t.available < 0 ? 'bad' : '')
    ));
  if (t.specialtyPick) {
    const names = data.chart.specialties.names;
    card.append(h('div', { class: 'desk-label' }, `Specialty (+${data.rules.specialtyBonus} where it applies)`),
      h('div', { class: 'chips' }, t.specialtyPick.map(k => ledKey({
        on: t.specialty === k, label: names[k], onClick: () => ctx.set(p => { p.specialty = k; })
      }))));
  } else if (t.specialty) {
    card.append(h('div', { class: 'desk-label' }, 'Specialty'), h('p', { class: 'desk-fixed' }, `${data.chart.specialties.names[t.specialty]} (+${data.rules.specialtyBonus} where it applies)`));
  }
  card.append(faults(ctx.issues('pilot')));
  return card;
}
