// The backstory chart, pinned to the wall as a notice board.
import { h, s, clear, loadSvg, rng } from '../ui/dom.js';
import { featureTitle, featureText } from '../ui/feature.js';
import { shake, toast } from '../ui/anim.js';
import { getState, update } from '../state.js';
import { legality, nextRow, pick, cellOf, tally } from './tally.js';
import { prunePilot } from './deskkit.js';

const statShort = { fellowship: 'FEL', reflex: 'REF', willpower: 'WIL' };

export function createChart(data, { onPreview }) {
  const root = h('div', { class: 'noticeboard' });
  const grid = h('div', { class: 'chart' });
  const overlay = s('svg', { class: 'path-overlay', 'aria-hidden': 'true' });
  const tip = h('div', { class: 'cell-tip', role: 'tooltip' });
  const cellEls = new Map(); // 'species:id' | 'r{i}c{col}' -> element
  let lastPathLen = 0;

  root.append(
    h('div', { class: 'pin pin-tl' }), h('div', { class: 'pin pin-tr' }),
    h('header', { class: 'poster-head' },
      h('div', { class: 'poster-kicker' }, 'Mercenary intake · Form 5-R'),
      h('h2', null, 'Backstory chart'),
      h('p', { class: 'poster-rule' }, 'Pick a species, then one card per row. Each next card sits in the same column or one to the side.')
    ),
    h('div', { class: 'chart-wrap' }, grid, overlay),
    tip
  );

  // Column header
  const colHead = h('div', { class: 'chart-cols' },
    h('span', { class: 'row-tab ghost' }),
    ...[1, 2, 3, 4, 5, 6].map(c => h('span', { class: 'col-num' }, String(c))),
  );
  const axis = h('div', { class: 'chart-axis' },
    h('span', null, '◂ wealthy and connected'), h('span', null, 'poor and hands-on ▸'));

  // Species row
  const speciesRow = h('div', { class: 'chart-row species-row' },
    h('span', { class: 'row-tab' }, h('b', null, '1'), ' Species'));
  const speciesCards = h('div', { class: 'species-cards' });
  speciesRow.append(speciesCards);
  for (const sp of data.chart.species) {
    const art = h('div', { class: 'sp-art' });
    loadSvg(sp.art).then(svg => art.append(svg));
    const card = h('button', {
      class: 'cell species-card', type: 'button', dataset: { key: `species:${sp.id}` },
      'aria-label': `Species: ${sp.name}`,
      onclick: () => clickSpecies(sp.id),
      onmouseenter: () => preview({ species: sp.id }, card),
      onmouseleave: () => preview(null),
      onfocus: () => preview({ species: sp.id }, card),
      onblur: () => preview(null)
    },
      art,
      h('span', { class: 'cell-name' }, sp.short || sp.name),
      h('span', { class: 'cell-chips' },
        h('span', { class: 'chip-dot' }, sp.dot.map(d => statShort[d]).join('/')),
        h('span', { class: 'chip-cr' }, `+${sp.credits}`)
      )
    );
    cellEls.set(`species:${sp.id}`, card);
    speciesCards.append(card);
  }

  grid.append(colHead, speciesRow);

  data.chart.rows.forEach((row, i) => {
    const rowEl = h('div', { class: 'chart-row' },
      h('span', { class: 'row-tab' }, h('b', null, String(row.n)), ` ${row.name}`));
    for (const cell of row.cells) {
      const el = h('button', {
        class: 'cell', type: 'button', dataset: { key: `r${i}c${cell.col}` },
        'aria-label': `Row ${row.n}, ${cell.name}`,
        onclick: () => clickCell(i, cell.col, el),
        onmouseenter: () => preview({ row: i, col: cell.col }, el),
        onmouseleave: () => preview(null),
        onfocus: () => preview({ row: i, col: cell.col }, el),
        onblur: () => preview(null)
      }, ...cellBody(data, cell, row));
      cellEls.set(`r${i}c${cell.col}`, el);
      rowEl.append(el);
    }
    grid.append(rowEl);
  });
  grid.append(axis);

  function clickSpecies(id) {
    update(st => { st.pilot.species = st.pilot.species === id && st.pilot.path.every(c => c == null) ? null : id; prunePilot(data, st.pilot); });
  }

  function clickCell(i, col, el) {
    const pilot = getState().pilot;
    const lg = legality(data, pilot, i, col);
    if (!lg.ok) { shake(el); toast(lg.reason); return; }
    update(st => { pick(st.pilot, i, col); prunePilot(data, st.pilot); });
  }

  function preview(target, el) {
    if (!target) { tip.classList.remove('show'); onPreview(null); return; }
    const pilot = getState().pilot;
    const hypo = structuredClone(pilot);
    let html, legal = true, reason = '';
    if (target.species) {
      hypo.species = target.species;
      html = speciesTip(data, data.species[target.species]);
    } else {
      const lg = legality(data, pilot, target.row, target.col);
      legal = lg.ok; reason = lg.reason || '';
      if (legal) pick(hypo, target.row, target.col);
      if (pilot.path[target.row] === target.col) { legal = false; reason = 'Click again to take this pick back (and everything after it).'; }
      html = cellTip(data, cellOf(data, target.row, target.col), data.chart.rows[target.row]);
    }
    clear(tip).append(html);
    if (reason) tip.append(h('p', { class: ['tip-reason', legal ? '' : 'bad'] }, reason));
    tip.classList.add('show');
    placeTip(el);
    onPreview(legal ? hypo : null);
  }

  function placeTip(el) {
    const rb = root.getBoundingClientRect();
    const cb = el.getBoundingClientRect();
    const tw = 250;
    let x = cb.right - rb.left + 10;
    if (cb.right + 10 + tw > window.innerWidth - 8) x = cb.left - rb.left - tw - 10;
    let y = cb.top - rb.top;
    tip.style.left = `${Math.max(6, x)}px`;
    tip.style.top = `${Math.max(6, Math.min(y, rb.height - tip.offsetHeight - 6))}px`;
  }

  // Refresh classes and the marker path.
  function render() {
    const pilot = getState().pilot;
    const nr = nextRow(pilot);
    root.classList.toggle('has-species', !!pilot.species);
    const gone = new Set(tally(data, pilot, getState().mech.frame).cells.filter(c => c.givenUp).map(c => `r${c.row.n - 2}c${c.cell.col}`));
    for (const [key, el] of cellEls) {
      el.classList.remove('picked', 'legal', 'illegal', 'future', 'alt', 'next');
      if (key.startsWith('species:')) {
        const id = key.slice(8);
        if (pilot.species === id) el.classList.add('picked');
        else if (!pilot.species) el.classList.add('legal', 'next');
        else el.classList.add('alt');
        continue;
      }
      const [, i, col] = key.match(/r(\d)c(\d)/).map(Number);
      el.classList.toggle('given-up', gone.has(key));
      if (pilot.path[i] === col) { el.classList.add('picked'); continue; }
      const lg = legality(data, pilot, i, col);
      if (i === nr) el.classList.add(lg.ok ? 'legal' : 'illegal', 'next');
      else if (pilot.path[i] != null) el.classList.add(lg.ok ? 'alt' : 'illegal');
      else el.classList.add('future');
    }
    requestAnimationFrame(drawPath);
  }

  function drawPath() {
    const pilot = getState().pilot;
    const wrap = overlay.parentElement;
    const wb = wrap.getBoundingClientRect();
    overlay.setAttribute('viewBox', `0 0 ${wb.width} ${wb.height}`);
    overlay.setAttribute('width', wb.width);
    overlay.setAttribute('height', wb.height);
    clear(overlay);
    const els = [];
    if (pilot.species) els.push(cellEls.get(`species:${pilot.species}`));
    pilot.path.forEach((col, i) => { if (col != null) els.push(cellEls.get(`r${i}c${col}`)); });
    const boxes = els.map(el => {
      const b = el.getBoundingClientRect();
      return { x: b.left - wb.left, y: b.top - wb.top, w: b.width, h: b.height };
    });
    // Conspiracy-board yarn: a thin twisted red string from pin to pin, sagging a little, with a shadow and loose fibres.
    const pins = boxes.map(b => ({ x: b.x + b.w / 2, y: b.y + 2 }));
    const rand = rng(7 + pins.length);
    const shadowG = s('g', { class: 'yarn-shadow' });
    const g = s('g', { class: 'yarn' });
    for (let n = 1; n < pins.length; n++) {
      const a = pins[n - 1], b = pins[n];
      const dist = Math.hypot(b.x - a.x, b.y - a.y);
      const sag = Math.min(24, dist * 0.1);
      const cx = (a.x + b.x) / 2 + (n % 2 ? 6 : -6), cy = (a.y + b.y) / 2 + sag;
      const d = `M${a.x} ${a.y} Q${cx} ${cy} ${b.x} ${b.y}`;
      const isNew = n >= lastPathLen;
      shadowG.append(s('path', { d, transform: 'translate(3 5)', class: isNew ? 'draw' : '' }));
      const seg = s('g', { class: isNew ? 'seg new' : 'seg' });
      seg.append(s('path', { class: 'y-main', d }), s('path', { class: 'y-twist', d }));
      // a few frayed fibres
      for (let k = 0; k < 3; k++) {
        const t = 0.15 + rand() * 0.7;
        const px = (1 - t) * (1 - t) * a.x + 2 * (1 - t) * t * cx + t * t * b.x;
        const py = (1 - t) * (1 - t) * a.y + 2 * (1 - t) * t * cy + t * t * b.y;
        const ang = rand() * Math.PI * 2, len = 3 + rand() * 5;
        seg.append(s('path', { class: 'y-fibre', d: `M${px.toFixed(1)} ${py.toFixed(1)} q${(Math.cos(ang) * len / 2).toFixed(1)} ${(Math.sin(ang) * len / 2 + 1.5).toFixed(1)} ${(Math.cos(ang) * len).toFixed(1)} ${(Math.sin(ang) * len).toFixed(1)}` }));
      }
      g.append(seg);
    }
    // Pins on top of the yarn
    for (const p of pins) {
      g.append(
        s('ellipse', { class: 'pin-shadow', cx: p.x + 2.5, cy: p.y + 4, rx: 5.5, ry: 4.5 }),
        s('circle', { class: 'pin-head', cx: p.x, cy: p.y, r: 5.2 }),
        s('circle', { class: 'pin-shine', cx: p.x - 1.7, cy: p.y - 1.9, r: 1.6 }));
    }
    overlay.append(shadowG);
    overlay.append(g);
    lastPathLen = boxes.length;
  }

  window.addEventListener('resize', () => requestAnimationFrame(drawPath));
  return { el: root, render, redrawPath: drawPath };
}

function cellBody(data, cell, row) {
  const out = [h('span', { class: 'cell-name' }, cell.name)];
  const chips = h('span', { class: 'cell-chips' });
  if (row.hasDot && cell.dot) chips.append(h('span', { class: 'chip-dot' }, cell.dot.map(d => statShort[d]).join('/')));
  if (cell.credits) chips.append(h('span', { class: 'chip-cr' }, `+${cell.credits}`));
  if (cell.dehum) chips.append(h('span', { class: 'chip-dh' }, `Dh +${cell.dehum}`));
  out.push(chips);
  const extras = [];
  (cell.parts || []).forEach(p => extras.push(h('span', { class: 'cell-part' }, p.label)));
  (cell.traits || []).forEach(t => {
    const def = data.traits.unique[t] || data.traits.generic[t];
    if (t === 'hatred') extras.push(h('span', { class: 'cell-trait hatred' }, 'Hatred'));
    else extras.push(h('span', { class: 'cell-trait' }, def.name === 'Generic trait' ? 'Generic trait' : def.name));
  });
  if (extras.length) out.push(h('span', { class: 'cell-extras' }, ...extras));
  return out;
}

const statName = { fellowship: 'Fellowship', reflex: 'Reflex', willpower: 'Willpower' };

function cellTip(data, cell, row) {
  const lines = [];
  if (row.hasDot && cell.dot) lines.push(['Dot', cell.dot.map(d => statName[d]).join(' or ')]);
  lines.push(['Credits', cell.credits ? `+${cell.credits}` : 'none']);
  if (cell.dehum) lines.push(['Dehumanized', `+${cell.dehum}`]);
  (cell.parts || []).forEach(p => lines.push(['Part', `${p.label} (free)`]));
  const traits = (cell.traits || []).map(t => data.traits.unique[t] || data.traits.generic[t]);
  return h('div', null,
    h('div', { class: 'tip-row' }, `Row ${row.n} · ${row.name}`),
    h('h4', null, cell.name),
    cell.note ? h('p', { class: 'tip-note' }, cell.note) : null,
    h('dl', null, ...lines.flatMap(([k, v]) => [h('dt', null, k), h('dd', null, v)])),
    ...traits.map(t => h('p', { class: 'tip-trait' }, h('b', null, t.name), ' ', t.text)),
    cell.unlock ? h('p', { class: 'tip-trait' }, h('b', null, 'Unlock'), ' ', cell.unlock.text) : null
  );
}

function speciesTip(data, sp) {
  const spec = sp.specialty.fixed ? data.chart.specialties.names[sp.specialty.fixed]
    : sp.specialty.pick === 'any' ? 'any one, your choice' : sp.specialty.pick === 'terrain' ? 'their tribe’s biome' : 'their House';
  return h('div', null,
    h('div', { class: 'tip-row' }, 'Row 1 · Species'),
    h('h4', null, sp.name),
    h('dl', null,
      h('dt', null, 'Dot'), h('dd', null, sp.dot.map(d => statName[d]).join(' or ')),
      h('dt', null, 'Credits'), h('dd', null, sp.credits ? `+${sp.credits}` : 'none'),
      h('dt', null, 'Specialty'), h('dd', null, spec),
      ...(sp.parts || []).flatMap(p => [h('dt', null, 'Part'), h('dd', null, `${p.label} (free)`)])
    ),
    h('p', { class: 'tip-trait' }, h('b', null, featureTitle(sp)), ' ', featureText(sp))
  );
}
