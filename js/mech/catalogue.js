// Parts catalogue: sortable table, filter chips, per-row grade toggle, reason badges.
import { h, clear, signed } from '../ui/dom.js';
import { shake, toast } from '../ui/anim.js';
import { getState, update } from '../state.js';
import { nameEl } from '../names.js';
import { checkAdd, partStats } from './derive.js';
import { toggleSwitch } from '../ui/controls.js';

const COLS = [
  { key: 'name', label: 'Part', sort: true },
  { key: 'grade', label: 'Grade' },
  { key: 'space', label: 'Sp', title: 'Space', sort: true, num: true },
  { key: 'power', label: 'Pw', title: 'Power', sort: true, num: true },
  { key: 'cost', label: 'Cr', title: 'Cost', sort: true, num: true },
  { key: 'dmg', label: 'Dmg', title: 'Damage', sort: true, num: true },
  { key: 'str', label: 'Str', title: 'Strength', sort: true, num: true },
  { key: 'range', label: 'Rng', title: 'Range', sort: true, num: true },
  { key: 'heat', label: 'Heat', sort: true, num: true },
  { key: 'add', label: '' }
];

const MOUNT_LABEL = { gimbal: 'Gimbal', hand: 'Hand', claw: 'Over a hand', none: 'No mount' };
const activeFilters = ui => Object.values(ui.filters).filter(Boolean).length + ui.cats.length + ui.sizes.length + (ui.sort.key !== 'cat' ? 1 : 0);

export function createCatalogue(data, { onAdd, onHoverPart }) {
  const root = h('section', { class: 'catalogue', 'aria-label': 'Parts catalogue' });

  function render(report, ctx) {
    const st = getState();
    const ui = st.ui;
    clear(root);
    const rowGrade = ui.rowGrade || {};

    // Controls
    const filt = (key, label) => toggleSwitch({
      on: !!ui.filters[key], label, ledColor: 'amber',
      onToggle: v => update(s => { s.ui.filters[key] = v; })
    });
    const toggleIn = (listKey, id) => update(s => {
      const l = s.ui[listKey];
      const i = l.indexOf(id);
      if (i >= 0) l.splice(i, 1); else l.push(id);
    });
    const controls = h('div', { class: 'cat-controls' },
      h('div', { class: 'cat-title' }, h('h3', { class: 'shop-h' }, 'Parts catalogue'), h('span', { class: 'cat-sub' }, 'Grade toggles change the row. Click a header to sort.')),
      h('div', { class: 'chip-group' }, h('span', { class: 'chip-label' }, 'Show'), filt('fits', 'Fits'), filt('affordable', 'Affordable'), filt('powered', 'Powered')),
      h('div', { class: 'chip-group' }, h('span', { class: 'chip-label' }, 'Type'),
        data.categories.map(c => h('button', {
          type: 'button', class: ['chip', 'cat', ui.cats.includes(c.id) ? 'on' : ''], style: `--c:${c.color}`,
          'aria-pressed': String(ui.cats.includes(c.id)), onclick: () => toggleIn('cats', c.id)
        }, c.name))),
      h('div', { class: 'chip-group' }, h('span', { class: 'chip-label' }, 'Size'),
        ['S', 'M', 'L'].map(sz => h('button', {
          type: 'button', class: ['chip', ui.sizes.includes(sz) ? 'on' : ''], 'aria-pressed': String(ui.sizes.includes(sz)),
          onclick: () => toggleIn('sizes', sz)
        }, sz))),
      h('div', { class: 'chip-group' }, h('span', { class: 'chip-label' }, 'Failing'),
        toggleSwitch({ left: 'Dim', right: 'Hide', on: ui.failMode === 'hide', onToggle: v => update(s => { s.ui.failMode = v ? 'hide' : 'dim'; }) })),
      h('button', {
        type: 'button', class: 'push small cat-reset', disabled: activeFilters(ui) ? null : true, title: 'Clear every filter and the sort',
        onclick: () => update(s => { s.ui.filters = { fits: false, affordable: false, powered: false }; s.ui.cats = []; s.ui.sizes = []; s.ui.sort = { key: 'cat', dir: 1 }; })
      }, `Reset${activeFilters(ui) ? ` (${activeFilters(ui)})` : ''}`)
    );
    root.append(controls);

    if (ui.targetSlot && report.frame) {
      const sl = report.slots.find(x => x.id === ui.targetSlot);
      if (sl) root.append(h('div', { class: 'target-banner' },
        `Fitting to ${sl.label}: ${sl.kind === 'hand' ? 'fixed weapons, melee weapons or grapple claws' : 'gimbal weapons of any size'}.`,
        h('button', { type: 'button', class: 'link-btn', onclick: () => update(s => { s.ui.targetSlot = null; }) }, 'Clear')));
    }
    if (!report.frame) root.append(h('div', { class: 'target-banner' }, 'Pick a frame on the board first. Sizes, mounts and space depend on it.'));

    // Rows
    let rows = data.parts.map(part => {
      const grade = part.grades.includes(rowGrade[part.id]) ? rowGrade[part.id] : 'C';
      const stt = partStats(data, part, grade, report.frame?.id);
      const chk = report.frame ? checkAdd(data, st.mech, report, part, grade, ctx) : { hard: [], soft: [] };
      const slotKind = part.mount === 'gimbal' ? 'gimbal' : (part.mount === 'hand' || part.mount === 'claw') ? 'hand' : null;
      const tgt = ui.targetSlot && report.slots.find(x => x.id === ui.targetSlot);
      let hard = [...chk.hard];
      // A targeted hardpoint narrows the list: a wrong mount is the only reason worth showing.
      if (tgt && slotKind !== tgt.kind) hard = [slotKind ? `Not for a ${tgt.kind === 'hand' ? 'hand' : 'gimbal mount'}` : 'Not a mounted weapon'];
      const failing = [];
      if (ui.filters.fits && hard.length) failing.push('fits');
      if (tgt && hard.length && !failing.includes('fits')) failing.push('target');
      const soft = tgt && slotKind !== tgt.kind ? [] : chk.soft;
      for (const sft of soft) if (ui.filters[sft.key]) failing.push(sft.key);
      return { part, grade, stt, hard, soft, failing, slotKind };
    });
    if (ui.targetSlot && report.frame) rows = rows.filter(r => r.part.cat !== 'core' && r.part.cat !== 'internal');
    if (ui.cats.length) rows = rows.filter(r => ui.cats.includes(r.part.cat));
    if (ui.sizes.length) rows = rows.filter(r => r.part.size && ui.sizes.includes(r.part.size));
    if (ui.failMode === 'hide') rows = rows.filter(r => !r.failing.length);

    const catOrder = Object.fromEntries(data.categories.map((c, i) => [c.id, i]));
    const { key, dir } = ui.sort;
    const val = r => {
      if (key === 'name') return r.part.name;
      if (key === 'cat') return catOrder[r.part.cat] * 1000 + data.parts.indexOf(r.part);
      const v = r.stt[key];
      return v == null ? -Infinity : v;
    };
    rows.sort((a, b) => {
      const va = val(a), vb = val(b);
      const c = typeof va === 'string' ? va.localeCompare(vb) : va - vb;
      return c * dir || catOrder[a.part.cat] - catOrder[b.part.cat];
    });

    const thead = h('thead', null, h('tr', null, COLS.map(c => {
      const active = ui.sort.key === c.key;
      if (!c.sort) return h('th', { class: c.num ? 'num' : '', title: c.title || '' }, c.label);
      return h('th', { title: c.title || '', class: [c.num ? 'num' : '', 'sortable', active ? 'active' : ''], 'aria-sort': active ? (dir > 0 ? 'ascending' : 'descending') : 'none' },
        h('button', {
          type: 'button', class: 'th-btn',
          onclick: () => update(s => {
            if (s.ui.sort.key === c.key) {
              if (s.ui.sort.dir === 1) s.ui.sort.dir = -1; else s.ui.sort = { key: 'cat', dir: 1 };
            } else s.ui.sort = { key: c.key, dir: 1 };
          })
        }, c.label, h('span', { class: 'sort-arrow' }, active ? (dir > 0 ? '▲' : '▼') : '↕')));
    })));

    const tbody = h('tbody');
    let lastCat = null;
    for (const r of rows) {
      if (ui.sort.key === 'cat' && r.part.cat !== lastCat) {
        lastCat = r.part.cat;
        const c = data.category[r.part.cat];
        tbody.append(h('tr', { class: 'cat-row' }, h('td', { colspan: COLS.length, style: `--c:${c.color}` }, c.name)));
      }
      tbody.append(rowEl(data, r, report, onAdd, onHoverPart));
    }
    if (!rows.length) tbody.append(h('tr', null, h('td', { colspan: COLS.length, class: 'empty-row' }, 'Nothing matches these filters.')));

    root.append(h('div', { class: 'table-wrap' }, h('table', { class: 'parts' }, thead, tbody)));
  }
  return { el: root, render };
}

function rowEl(data, r, report, onAdd, onHoverPart) {
  const { part, grade, stt } = r;
  const color = data.category[part.cat].color;
  const fail = r.failing.length > 0;
  const gradeSeg = part.grades.length > 1
    ? h('div', { class: 'seg tiny', role: 'radiogroup', 'aria-label': `${part.name} grade` }, part.grades.map(g => h('button', {
      type: 'button', role: 'radio', 'aria-checked': String(g === grade), class: ['seg-btn', g === grade ? 'on' : ''],
      title: data.grades[g].note,
      onclick: e => { e.stopPropagation(); update(s => { s.ui.rowGrade = { ...(s.ui.rowGrade || {}), [part.id]: g }; }); }
    }, g)))
    : h('span', { class: 'muted small' }, 'C only');
  const n = v => (v == null ? '–' : v);
  const hit = part.hitText ?? (part.hit == null ? '–' : signed(stt.hit));
  const dt = part.dtype ? ` ${part.dtype}` : part.cat === 'amp' ? ' K/E/X' : '';
  const dmg = part.laser ? `≤${stt.maxPips}${dt}` : part.dmgText ? `${part.dmgText}${dt}` : part.dmg != null ? `${stt.dmg}${dt}` : '–';
  const str = part.strText ? (part.strText === 'no cap' ? '∞' : part.strText) : n(stt.str);
  const heat = part.heatText ? part.heatText.replace('pips + 1', 'p+1').replace('1/missile', '1/m').replace('3/torpedo', '3/t') : n(part.heat);
  const badges = r.hard.length || r.soft.length ? h('div', { class: 'badges' },
    r.hard.slice(0, 2).map(t => h('span', { class: 'badge hard' }, t)),
    r.hard.length > 2 ? h('span', { class: 'badge hard', title: r.hard.slice(2).join(' · ') }, `+${r.hard.length - 2}`) : null,
    r.soft.map(t => h('span', { class: ['badge', 'soft', r.failing.includes(t.key) ? 'active' : ''] }, t.text))) : null;
  const blocked = r.hard.length > 0;
  const addBtn = h('button', {
    type: 'button', class: ['add-btn', 'push', 'small', blocked ? 'blocked' : 'amber'], 'aria-disabled': String(blocked),
    'aria-label': `Fit ${part.name}`,
    onclick: e => {
      e.stopPropagation();
      const tr = e.currentTarget.closest('tr');
      if (blocked) { shake(tr); toast(`${part.name}: ${r.hard.join(' · ')}`); return; }
      onAdd(part, grade, tr);
    }
  }, '+');
  const kind = part.cat === 'core' || part.cat === 'internal' ? 'Internal' : `${part.size} · ${MOUNT_LABEL[part.mount]}`;
  const notes = part.special || part.effect || '';
  return h('tr', {
    class: ['part-row', fail ? 'failing' : '', blocked ? 'blocked' : ''], style: `--c:${color}`, dataset: { part: part.id },
    onmouseenter: () => onHoverPart(r.slotKind), onmouseleave: () => onHoverPart(null)
  },
    h('td', { class: 'name-td' }, h('div', { class: 'name-cell' }, h('span', { class: 'swatch' }),
      h('div', { class: 'name-stack' }, nameEl(part, grade, { withType: false }),
        h('span', { class: 'sub', title: notes }, part.names ? `${part.name} · ` : '', kind, part.hit != null || part.hitText ? ` · hit ${hit}` : '', notes ? ` · ${notes}` : ''),
        badges))),
    h('td', null, gradeSeg),
    h('td', { class: 'num' }, stt.space),
    h('td', { class: 'num' }, part.defaultOff ? `${stt.power}*` : stt.power),
    h('td', { class: 'num' }, stt.cost),
    h('td', { class: 'num' }, dmg),
    h('td', { class: 'num' }, str),
    h('td', { class: 'num' }, part.range ? n(part.range) : '–'),
    h('td', { class: 'num' }, heat),
    h('td', { class: 'add' }, addBtn)
  );
}
