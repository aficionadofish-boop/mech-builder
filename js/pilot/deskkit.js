// Shared pieces of the pilot desk: the render context, issue routing per panel, panel shells, the Dehumanized LED bar,
// and state helpers that keep the build object tidy. No rules here: legality comes from the engine (whatIf, issues).
import { h } from '../ui/dom.js';
import { issueLamps } from '../ui/controls.js';
import { getState, update } from '../state.js';
import { whatIf, cellOf } from '../engine/pilot.js';

// Which panel shows which issue codes. Issues that carry an `area` (choices, Hatred, generic limits) go by that instead.
const AREA = {
  path: ['SPECIES_MISSING', 'SPECIES_UNKNOWN', 'PATH_INCOMPLETE', 'PATH_GAP', 'PATH_ILLEGAL', 'PATH_COLUMN_UNKNOWN'],
  stats: ['DOT_INVALID', 'STAT_OVER_CREATION', 'STAT_OVER_MAX'],
  pilot: ['SPECIALTY_MISSING', 'SPECIALTY_INVALID', 'MOVE_CAPPED'],
  parts: ['SOLD_UNKNOWN', 'SOLD_NOT_SELLABLE', 'SOLD_HEIRLOOM', 'SOLD_NEEDS_FRAME', 'SOLD_NEEDS_CHOICE', 'SOLD_OVER'],
  traits: ['HATRED_TARGET_MISSING', 'GIVE_UP_INVALID', 'GIVE_UP_TWICE', 'GIVE_UP_LAPSED', 'GENERIC_LIMIT'],
  level: ['LEVEL_OVER_MAX', 'LEVEL_XP_SHORT', 'LEVEL_TRAIT_INVALID', 'LEVEL_TRAIT_MISSING', 'LEVEL_LIST_EMPTY', 'LEVEL_STAT_MISSING', 'UNIQUE_DUPLICATE'],
  will: ['BURN_OVER', 'WILLPOWER_SPENT_OVER', 'CONVERSION_BURN_OVER'],
  implants: ['IMPLANT_UNKNOWN', 'IMPLANT_FORBIDDEN', 'IMPLANT_NO_VOICE', 'IMPLANT_NEEDS_PORT', 'MECHADENDRITE_SPARE', 'MECHADENDRITE_NOT_OWNED',
    'CONVERSION_BURNED', 'CONVERSION_BURN_OVER', 'CONVERSION_NOT_AB', 'IMPLANT_DUPLICATE'],
  gear: ['GEAR_UNKNOWN', 'GEAR_WEAPONS_OVER', 'GEAR_ITEMS_OVER', 'ARMOR_UNKNOWN', 'INSTRUMENT_NOT_SYMPH', 'INSTRUMENT_NO_VOICE', 'VIALS_NOT_NOCTURN', 'CREDITS_NEGATIVE']
};

export function makeCtx(data, t) {
  const st = getState();
  const opts = { frame: st.mech.frame || null };
  return {
    data, t, st, pilot: st.pilot, opts,
    // What a change to the pilot would do (engine): added errors / warnings and number deltas.
    what: mutate => whatIf(data, st.pilot, mutate, opts, t),
    set: fn => update(s => { fn(s.pilot); prunePilot(data, s.pilot); }),
    issues: area => t.issues.filter(i => (i.area ? i.area === area : (AREA[area] || []).includes(i.code)))
  };
}

// A desk panel: black plate, screws, a stencilled heading with an amber LED.
export function panel(title, { cls = '', note = '', aside = null } = {}, ...children) {
  return h('section', { class: ['desk-card', cls] },
    h('h3', null, title, aside ? h('span', { class: 'h3-aside' }, aside) : null),
    note ? h('p', { class: 'desk-note' }, note) : null,
    ...children);
}

// Issue lamps at the foot of a panel.
export function faults(issues, empty = null) {
  const el = issueLamps(issues, { empty });
  return el ? h('div', { class: 'panel-faults' }, el) : document.createDocumentFragment();
}

// Title text for a control from a whatIf result: the reasons it would add.
export function reasons(w) { return [...w.errors, ...w.warns].map(i => i.text).join(' '); }

// Dot sources: chart dots live in pilot.dots, level-up dots in pilot.levelUps.
export function setDot(p, src, stat) {
  if (src.level) { p.levelUps = [...(p.levelUps || [])]; p.levelUps[src.level - 2] = { ...(p.levelUps[src.level - 2] || {}), stat }; }
  else p.dots = { ...(p.dots || {}), [src.key]: stat };
}

// Generic trait sub-choice (terrain / species): cell traits keep it in choices, level-ups in their entry.
export function setSub(p, subKey, v) {
  const m = /^level(\d+):sub$/.exec(subKey || '');
  if (m) { p.levelUps = [...(p.levelUps || [])]; p.levelUps[Number(m[1]) - 2] = { ...p.levelUps[Number(m[1]) - 2], sub: v }; }
  else p.choices = { ...(p.choices || {}), [subKey]: v };
}

// Drop sales, give-ups and choices that point at picks no longer on the path (after a rewind or a species change),
// and a plugged-in mechadendrite the pilot no longer owns.
export function prunePilot(data, p) {
  if (p.plugged != null && !(p.implants || []).some(x => (typeof x === 'string' ? x : x.id) === p.plugged)) p.plugged = null;
  const onPath = key => {
    const m = /^r(\d)c(\d)/.exec(key);
    if (!m) return true;
    return p.path?.[Number(m[1]) - 2] === Number(m[2]);
  };
  const speciesOk = key => !/^species:/.test(key) || !!p.species;
  if (p.sold?.length) p.sold = p.sold.filter(k => onPath(k) && speciesOk(k));
  if (p.choices) for (const k of Object.keys(p.choices)) if (!onPath(k)) delete p.choices[k];
  if (p.giveUp) {
    for (const [k, row] of Object.entries(p.giveUp)) {
      const src = Number(k.replace(/^r/, ''));
      const cell = p.path?.[src - 2] != null ? cellOf(data, src - 2, p.path[src - 2]) : null;
      if (!cell?.traits?.includes('hatred') || p.path?.[row - 2] == null) delete p.giveUp[k];
    }
  }
}

// Dehumanized as ten LED segments in the band colours, with an optional ghost value (hover preview).
export function dhLeds(data, value, { ghost = null } = {}) {
  const bands = data.chart.dehumBands;
  const bar = h('div', { class: 'dh-leds', role: 'img', 'aria-label': `Dehumanized ${value ?? 'not set'} of 10` });
  const segs = [];
  for (let i = 1; i <= 10; i++) {
    const b = bands.findIndex(x => i >= x.from && i <= x.to);
    const el = h('span', { class: ['dh-led', `band-${b}`, value != null && i <= value ? 'on' : ''] }, h('i', null, String(i)));
    segs.push(el);
    bar.append(el);
  }
  const setGhost = g => segs.forEach((el, n) => {
    const i = n + 1;
    el.classList.toggle('ghost-on', g != null && value != null && g > value && i > value && i <= g);
    el.classList.toggle('ghost-off', g != null && value != null && g < value && i > g && i <= value);
  });
  setGhost(ghost);
  bar.setGhost = setGhost;
  return bar;
}

export const signedNum = n => (n > 0 ? `+${n}` : n < 0 ? `−${Math.abs(n)}` : '±0');
