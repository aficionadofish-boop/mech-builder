// The clipboard: live tally of the backstory path.
import { h, clear, signed } from '../ui/dom.js';
import { featureTitle } from '../ui/feature.js';
import { tweenNumber, floatDelta } from '../ui/anim.js';
import { getState, update } from '../state.js';
import { statIds } from './tally.js';
import { statPips } from './stats.js';

export function createClipboard(data) {
  const root = h('aside', { class: 'clipboard', 'aria-label': 'Pilot file' });
  const paper = h('div', { class: 'paper' });
  root.append(h('div', { class: 'clip' }, h('div', { class: 'clip-jaw' })), paper);
  let shown = null; // last committed tally (for animations)

  function render(t, preview) {
    const st = getState();
    clear(paper);
    const pv = preview || null;
    const delta = (a, b) => (pv ? b - a : 0);

    paper.append(
      h('div', { class: 'paper-head' },
        h('span', { class: 'form-id' }, 'PILOT FILE'),
        h('span', { class: 'form-no' }, `Form 5-R · Level ${t.level}`)
      ),
      field('Name', nameInput(st.pilot.name)),
      field('Species', h('span', { class: 'hand' }, t.species ? t.species.name : '…')),
      field('Path', pathLine(t))
    );

    // Stats
    const statsBox = h('div', { class: 'cb-stats' });
    for (const id of statIds) {
      const v = t.stats[id];
      const pvv = pv ? pv.stats[id] : v;
      statsBox.append(h('div', { class: 'cb-stat' },
        h('span', { class: 'cb-stat-name' }, data.chart.stats.find(x => x.id === id).name),
        statPips(data, id, t, { preview: pv ? pvv : null, small: true }),
        pv && pvv !== v ? h('span', { class: 'ghost-delta' }, signed(pvv - v)) : null
      ));
    }
    paper.append(section('Stat dots', statsBox, `${t.dotSources.length} of 3`));

    // Credits
    const credEl = h('span', { class: 'cr-num hand' }, String(shown ? shown.credits : t.credits));
    const crd = delta(t.credits, pv?.credits ?? t.credits);
    paper.append(section('Credits',
      h('div', { class: 'cr-row' },
        credEl, h('span', { class: 'cr-unit' }, 'cr'),
        crd ? h('span', { class: ['ghost-delta', crd > 0 ? 'up' : 'down'] }, signed(crd)) : null
      ),
      null,
      h('div', { class: 'cr-lines' }, t.creditLines.map(l => `${l.label} ${l.amount}`).join(' · '))
    ));

    // Dehumanized
    paper.append(section('Dehumanized', dehumGauge(data, t, pv), t.dehum != null ? t.dehumBand.label : ''));

    // Specialty, HP
    const specName = t.specialty ? data.chart.specialties.names[t.specialty] : (t.specialtyPick ? 'choose below' : '…');
    paper.append(h('div', { class: 'cb-pair' },
      field('Specialty', h('span', { class: 'hand small' }, specName)),
      field('HP', h('span', { class: 'hand small' }, t.species ? String(pv ? pv.hp : t.hp) : '…'))
    ));

    // Parts and traits
    const parts = (pv || t).parts;
    const traits = (pv || t).traits;
    const newKeys = pv ? new Set([...pv.parts, ...pv.traits].map(x => x.key).filter(k => ![...t.parts, ...t.traits].some(y => y.key === k))) : new Set();
    paper.append(section('Parts (free)', parts.length
      ? h('ul', { class: 'cb-list' }, parts.map(p => h('li', { class: newKeys.has(p.key) ? 'ghost' : '' }, partLabel(data, p))))
      : h('p', { class: 'cb-empty' }, 'none yet')));
    paper.append(section('Traits', traits.length
      ? h('ul', { class: 'cb-list traits' }, traits.map(tr => h('li', { class: newKeys.has(tr.key) ? 'ghost' : '' }, traitLabel(tr))))
      : h('p', { class: 'cb-empty' }, t.species ? featureTitle(t.species) : 'none yet')));
    if ((pv || t).unlocks.length) paper.append(section('Unlocks', h('p', { class: 'cb-unlock' }, (pv || t).unlocks.join(', '))));

    paper.classList.toggle('done', t.done);
    if (t.done) paper.append(h('div', { class: 'stamp' }, 'Intake complete'));

    // Animate committed changes (not previews).
    if (!pv && shown && shown.credits !== t.credits) {
      tweenNumber(credEl, shown.credits, t.credits);
      floatDelta(credEl.parentElement, t.credits - shown.credits, { unit: ' cr' });
    }
    if (!pv && shown && shown.dehum !== t.dehum && shown.dehum != null && t.dehum != null) {
      const g = paper.querySelector('.dh-value');
      floatDelta(g, t.dehum - shown.dehum, { good: t.dehum < shown.dehum });
    }
    if (!pv) shown = t;
  }

  return { el: root, render };
}

function field(label, content) {
  return h('div', { class: 'cb-field' }, h('span', { class: 'cb-label' }, label), content);
}

function section(title, content, aside, foot) {
  return h('div', { class: 'cb-section' },
    h('div', { class: 'cb-title' }, h('span', null, title), aside ? h('span', { class: 'cb-aside' }, aside) : null),
    content, foot || null);
}

function nameInput(value) {
  const inp = h('input', { class: 'hand name-field', value: value || '', placeholder: 'write a name', maxlength: 40, 'aria-label': 'Pilot name' });
  inp.addEventListener('change', () => update(s => { s.pilot.name = inp.value.trim(); }));
  return inp;
}

function pathLine(t) {
  if (!t.cells.length) return h('span', { class: 'hand small muted' }, 'no picks yet');
  return h('span', { class: 'path-line' }, t.cells.map((c, n) => [n ? h('span', { class: 'arrow-sep' }, '›') : null, c.cell.name]));
}

function partLabel(data, p) {
  if (p.choiceKey && !p.part) return `${p.label}`;
  if (p.part && data.part[p.part]) {
    const name = data.part[p.part].name;
    return `${p.qty > 1 ? `${p.qty}× ` : ''}${p.grade !== 'C' ? `${p.grade}-grade ` : ''}${name}`;
  }
  return p.label;
}

function traitLabel(tr) {
  if (tr.targetKey) return `${tr.name}: ${tr.target || '(' + tr.hint + ')'}`;
  if (tr.choiceKey) return tr.picked ? tr.picked.name : `${tr.name} (choose)`;
  return tr.name;
}

export function dehumGauge(data, t, pv) {
  const v = t.dehum;
  const pvv = pv ? pv.dehum : null;
  const wrap = h('div', { class: 'dh-gauge', role: 'img', 'aria-label': `Dehumanized ${v ?? 'not set'} of 10` });
  const bar = h('div', { class: 'dh-bar' });
  for (let i = 1; i <= 10; i++) {
    const band = data.chart.dehumBands.find(b => i >= b.from && i <= b.to);
    bar.append(h('span', {
      class: ['dh-seg', `band-${data.chart.dehumBands.indexOf(band)}`, v != null && i <= v ? 'on' : '',
        pvv != null && pvv !== v && i <= pvv && (v == null || i > v) ? 'ghost-on' : '',
        pvv != null && v != null && pvv < v && i > pvv && i <= v ? 'ghost-off' : '']
    }));
  }
  const ticks = h('div', { class: 'dh-ticks' }, [3, 6, 9, 10].map(n => h('span', { style: { left: `${(n - 1) * 10}%` } }, String(n))));
  wrap.append(
    h('div', { class: 'dh-top' },
      h('span', { class: 'dh-value hand' }, v != null ? String(v) : '…'),
      pvv != null && pvv !== v ? h('span', { class: ['ghost-delta', pvv > v ? 'down' : 'up'] }, signed(pvv - (v ?? 0))) : null,
      h('span', { class: 'dh-lines' }, t.dehumLines ? t.dehumLines.join(' ') : '')
    ),
    bar, ticks);
  return wrap;
}
