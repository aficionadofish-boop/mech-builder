// Instrument panel under the blueprint: painted metal with analogue instruments.
// Power: needle voltmeter (output mark, red zone over output) with a thin per-module strip.
// Heat: needle dial with shed mark and Hot / Venting / Meltdown arcs.
// Credits and space: rolling-digit odometer counters with a bar. Pips: indicator lamps.
// Chassis: riveted data plate. The drawing's ID plate is filled in by view.js (idPlate element).
import { h, s, clear } from '../ui/dom.js';

const prevState = { power: null, heat: null, credits: null, space: null };

export function createMeters(data, { onHoverUid }) {
  const root = h('div', { class: 'instruments', 'aria-label': 'Instrument panel' });
  const idPlate = h('div', { class: 'title-plate', 'aria-label': 'Drawing ID plate' });

  function render(r) {
    clear(root);
    const color = it => data.category[it.part.cat].color;

    // ---- Power voltmeter
    const pMax = Math.max(niceMax(Math.max(r.output * 1.4, r.draw + 2)), 10);
    const power = gauge({
      key: 'power', label: 'Power', value: r.draw, max: pMax, unit: `/ ${r.output || '–'}`,
      zones: r.output ? [{ from: 0, to: r.output, cls: 'z-ok' }, { from: r.output, to: pMax, cls: 'z-red' }] : [],
      marks: r.output ? [{ at: r.output, label: 'OUT' }] : [],
      readout: r.output ? `${r.draw}/${r.output}` : '—'
    });
    const onItems = r.items.filter(i => i.on && i.st.power > 0);
    const strip = h('div', { class: 'pw-strip', title: 'Power per switched-on module' },
      onItems.map(it => h('span', {
        class: ['pw-cell', it.problems.length ? 'bad' : ''], dataset: { uid: it.uid },
        style: { flexGrow: it.st.power, '--c': color(it) }, title: `${it.part.name}: ${it.st.power}`,
        onmouseenter: () => onHoverUid(it.uid), onmouseleave: () => onHoverUid(null)
      })));
    const pNote = !r.output ? 'NO REACTOR' : r.draw > r.output ? `${r.draw - r.output} OVER: SWITCH OFF` : `${r.output - r.draw} SPARE`;
    const powerBox = h('div', { class: ['inst', 'inst-gauge', r.draw > r.output && r.output ? 'alarm' : ''] },
      power, strip, h('div', { class: ['inst-note', r.draw > r.output && r.output ? 'bad' : ''] }, pNote));

    // ---- Heat dial
    const hMax = 30;
    const heat = gauge({
      key: 'heat', label: 'Heat', value: r.heat, max: hMax, unit: '',
      zones: [
        { from: 0, to: Math.min(r.heatShed, 10), cls: 'z-ok' },
        { from: 10, to: 15, cls: 'z-hot', label: 'HOT' },
        { from: 15, to: 25, cls: 'z-vent', label: 'VENT' },
        { from: 25, to: 30, cls: 'z-melt', label: 'MELT' }
      ],
      marks: [{ at: r.heatShed, label: 'SHED' }],
      readout: `${r.heat}`
    });
    const heatBox = h('div', { class: ['inst', 'inst-gauge', r.heat >= 15 ? 'alarm' : ''], title: r.heatLines.map(l => `${l.label} ${l.heat}${l.note ? ' (' + l.note + ')' : ''}`).join('\n') },
      heat, h('div', { class: 'inst-note' }, r.heat > r.heatShed ? `+${r.heat - r.heatShed} / ROUND, ALL FIRING` : r.heat ? 'SHEDS IT ALL' : 'NO WEAPONS'));

    // ---- Counters
    const credits = counter({
      key: 'credits', label: 'Credits', value: r.cost, of: r.budget, digits: 3,
      bar: { value: r.cost, max: r.budget }, note: r.cost > r.budget ? `${r.cost - r.budget} OVER` : `${r.budget - r.cost} LEFT`, bad: r.cost > r.budget
    });
    const space = counter({
      key: 'space', label: 'Space', value: r.spaceUsed, of: r.capacity, digits: 2,
      bar: { value: r.spaceUsed, max: r.capacity || 1 }, note: !r.frame ? 'NO FRAME' : r.spaceLeft >= 0 ? (r.spaceLeft ? `${r.spaceLeft} FREE` : 'FULL') : `${-r.spaceLeft} OVER`, bad: r.spaceLeft < 0
    });
    const counters = h('div', { class: 'inst inst-counters' }, credits, space);

    // ---- Pips lamps (lit in the colour of the pool they're in) + chassis plate
    const A = r.pipsAlloc || { WEP: 0, ENG: 0, SHD: 0 };
    const pools = [...Array(A.WEP).fill('wep'), ...Array(A.ENG).fill('eng'), ...Array(A.SHD).fill('shd')];
    const free = r.pips - pools.length;
    const lamps = h('div', { class: 'lamps', title: `WEP ${A.WEP} · ENG ${A.ENG} · SHD ${A.SHD} · ${free} free` },
      Array.from({ length: Math.max(7, pools.length) }, (_, i) => {
        const cls = i < r.pips ? ['on', pools[i] || 'free'] : i < pools.length ? ['on', 'over'] : i >= Math.max(r.pips, 4) ? ['spare'] : [];
        return h('span', { class: ['lamp', ...cls] });
      }));
    const poolText = r.pips ? `W${A.WEP} E${A.ENG} S${A.SHD}${free > 0 ? ` +${free}` : free < 0 ? ` ${free}` : ''}` : 'NO PIPS';
    const sh = r.shield;
    const plate = h('div', { class: 'data-plate' },
      r.frame ? h('dl', null,
        dt('ARMOR K/E/X', `${r.armor.K}/${r.armor.E}/${r.armor.X}`, 'armor'),
        dt('MOVE · DODGE', `${r.move} · ${r.dodge}`, 'move'),
        dt('SHIELD · THR', sh ? (sh.prismatic ? `HP ${sh.hp} · ${sh.threshold}` : `${sh.size}${sh.value} · ${sh.threshold}`) : '–', 'shield'),
        dt('TORSO/ARM/LEG', `${r.integrity.torso}/${r.integrity.arm}/${r.integrity.leg}`, 'int'),
        dt('LOCK RANGE', `${r.lock || '–'}`, 'lock')) : h('p', null, 'NO FRAME FITTED'));
    const pipsBox = h('div', { class: 'inst inst-pips', title: r.shift ? `Distributor shift ${r.shift} pips per round` : 'No distributor' },
      h('div', { class: 'inst-label' }, h('span', null, 'Pips'), h('span', { class: ['inst-sub', free < 0 ? 'bad' : ''] }, poolText)),
      lamps, plate);

    root.append(h('div', { class: 'hazard-edge', 'aria-hidden': 'true' }), powerBox, heatBox, counters, pipsBox, idPlate);
  }

  return { el: root, idPlate, render };
}

function niceMax(v) { return Math.ceil(v / 4) * 4; }
// Plate row; the value flashes when it changed since the last render (move, dodge, threshold follow the pips).
const plateMemo = {};
function dt(k, v, key) {
  const changed = key && plateMemo[key] != null && plateMemo[key] !== v;
  if (key) plateMemo[key] = v;
  return [h('dt', null, k), h('dd', { class: changed ? 'changed' : '' }, v)];
}

// ---------- Needle gauge (SVG) ----------
const CX = 80, CY = 100, R = 66, A0 = -150, A1 = -30;
const ang = t => A0 + (A1 - A0) * Math.max(0, Math.min(1, t));
const pt = (a, r) => [CX + r * Math.cos(a * Math.PI / 180), CY + r * Math.sin(a * Math.PI / 180)];
function arc(a0, a1, r) {
  const [x0, y0] = pt(a0, r), [x1, y1] = pt(a1, r);
  return `M${x0.toFixed(2)} ${y0.toFixed(2)} A${r} ${r} 0 0 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`;
}

function gauge({ key, label, value, max, zones, marks, readout }) {
  const svg = s('svg', { class: 'gauge', viewBox: '0 0 160 112', role: 'img', 'aria-label': `${label} ${readout}` });
  svg.append(s('rect', { class: 'g-face', x: 4, y: 4, width: 152, height: 104 }));
  for (const z of zones) {
    if (z.to <= z.from) continue;
    svg.append(s('path', { class: ['g-zone', z.cls], d: arc(ang(z.from / max), ang(z.to / max), R - 6) }));
    if (z.label) {
      const [lx, ly] = pt(ang(((z.from + z.to) / 2) / max), R - 17);
      svg.append(s('text', { class: 'g-zlabel', x: lx, y: ly + 2 }, z.label));
    }
  }
  svg.append(s('path', { class: 'g-scale', d: arc(A0, A1, R) }));
  const step = max <= 12 ? 2 : max <= 24 ? 4 : 5;
  for (let v = 0; v <= max + 0.001; v += step / 2) {
    const major = Math.abs(v / step - Math.round(v / step)) < 0.01;
    const a = ang(v / max);
    const [x0, y0] = pt(a, R), [x1, y1] = pt(a, R + (major ? 7 : 4));
    svg.append(s('line', { class: major ? 'g-tick major' : 'g-tick', x1: x0, y1: y0, x2: x1, y2: y1 }));
    if (major) {
      const [tx, ty] = pt(a, R + 15);
      svg.append(s('text', { class: 'g-num', x: tx, y: ty + 3 }, String(v)));
    }
  }
  for (const m of marks) {
    const a = ang(m.at / max);
    const [x0, y0] = pt(a, R - 12), [x1, y1] = pt(a, R + 2);
    svg.append(s('line', { class: 'g-mark', x1: x0, y1: y0, x2: x1, y2: y1 }));
  }
  // Title bottom left, readout window bottom right: both clear of the needle's sweep.
  svg.append(s('text', { class: 'g-title', x: 10, y: 103 }, label.toUpperCase()));
  svg.append(s('rect', { class: 'g-win', x: 106, y: 90, width: 46, height: 15 }));
  svg.append(s('text', { class: 'g-read', x: 129, y: 101.5 }, readout));
  // Needle: starts at the previous reading, swings to the new one.
  const to = ang(Math.min(value, max * 1.04) / max) + 90;
  const from = prevState[key] ?? ang(0) + 90;
  prevState[key] = to;
  const needle = s('g', { class: 'g-needle', style: `transform: rotate(${from}deg)` },
    s('path', { d: `M${CX - 2.2} ${CY} L${CX} ${CY - R + 2} L${CX + 2.2} ${CY} Z` }),
    s('path', { class: 'g-tip', d: `M${CX - 1.3} ${CY - R + 16} L${CX} ${CY - R + 2} L${CX + 1.3} ${CY - R + 16} Z` }));
  svg.append(needle, s('circle', { class: 'g-hub', cx: CX, cy: CY, r: 6 }), s('circle', { class: 'g-hub-cap', cx: CX, cy: CY, r: 2.4 }));
  requestAnimationFrame(() => requestAnimationFrame(() => { needle.style.transform = `rotate(${to}deg)`; }));
  return svg;
}

// ---------- Odometer counter ----------
function counter({ key, label, value, of, digits, bar, note, bad }) {
  const prev = prevState[key];
  prevState[key] = value;
  const str = String(Math.max(0, Math.min(value, 10 ** digits - 1))).padStart(digits, '0');
  const pstr = prev == null ? str : String(Math.max(0, Math.min(prev, 10 ** digits - 1))).padStart(digits, '0');
  const win = h('span', { class: 'odo', 'aria-label': `${label} ${value} of ${of}` });
  [...str].forEach((d, i) => {
    const roll = h('span', { class: 'odo-roll', style: { transform: `translateY(${-Number(pstr[i]) * 10}%)` } },
      Array.from({ length: 10 }, (_, n) => h('span', null, String(n))));
    win.append(h('span', { class: 'odo-d' }, roll));
    requestAnimationFrame(() => requestAnimationFrame(() => { roll.style.transform = `translateY(${-Number(d) * 10}%)`; }));
  });
  const pct = Math.min(100, (bar.value / Math.max(1, bar.max)) * 100);
  return h('div', { class: ['counter', bad ? 'bad' : ''] },
    h('div', { class: 'inst-label' }, h('span', null, label), h('span', { class: ['inst-sub', bad ? 'bad' : ''] }, note)),
    h('div', { class: 'odo-row' }, win, h('span', { class: 'odo-of' }, `/ ${of || '–'}`)),
    h('div', { class: 'mini-bar' }, h('span', { style: { width: `${pct}%` } }), bar.value > bar.max ? h('i', null) : null));
}
