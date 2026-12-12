// Physical controls: a flip toggle with an LED, and LED markup helpers.
import { h } from './dom.js';

export const led = (on, color = 'green') => h('span', { class: ['led', color, on ? 'on' : ''], 'aria-hidden': 'true' });

// Binary choice as a flip switch. With left/right labels the lever points at the active side;
// with a single label it is an on/off switch.
export function toggleSwitch({ on, onToggle, label, left, right, disabled = false, title = '', ledColor = 'green' }) {
  const btn = h('button', {
    type: 'button', role: 'switch', 'aria-checked': String(!!on), class: ['toggle', on ? 'on' : '', left ? 'two-way' : ''],
    disabled: disabled ? true : null, title,
    'aria-label': label || (left ? `${left} or ${right}` : 'Power'),
    onclick: () => { if (!disabled) onToggle(!on); }
  },
    led(left ? true : on, left ? (on ? 'amber' : 'green') : ledColor),
    left ? h('span', { class: ['tg-side', on ? '' : 'active'] }, left) : null,
    h('span', { class: 'flip' }, h('span', { class: 'lever' })),
    right ? h('span', { class: ['tg-side', on ? 'active' : ''] }, right) : null,
    label && !left ? h('span', { class: 'tg-label' }, label) : null);
  return btn;
}

// ---- Added for the mech screen (phase 2b). Styles in css/mech.css.

// Metal key row (one choice of several), the .seg look with an LED over the active key.
// options: [{ value, label, title, disabled }]; value: the active one (or null).
export function keyRow({ options, value, onPick, label = '', size = 'tiny', allowNone = false }) {
  return h('div', { class: ['seg', size], role: 'radiogroup', 'aria-label': label || null },
    options.map(o => {
      const on = o.value === value;
      return h('button', {
        type: 'button', role: 'radio', 'aria-checked': String(on), class: ['seg-btn', on ? 'on' : ''],
        disabled: o.disabled ? true : null, title: o.title || '',
        onclick: () => { if (!o.disabled) onPick(on && allowNone ? null : o.value); }
      }, o.label);
    }));
}

// A row of square lamp keys: click the k-th lamp to set the value to k, click the lit top lamp to take one back.
// count: lamps shown; cap: lamps past it are dead (dimmed, no click); pairs: a gap every 2 lamps (Heavy pips).
export function lampKeys({ count, value, onPick, color = 'amber', cap = count, pairs = false, label = '', ghost = 0 }) {
  const row = h('div', { class: ['lampkeys', color, pairs ? 'pairs' : ''], role: 'group', 'aria-label': label || null });
  for (let k = 1; k <= count; k++) {
    const dead = k > cap;
    row.append(h('button', {
      type: 'button', class: ['lampkey', k <= value ? 'on' : '', dead ? 'dead' : '', !dead && k > value && k <= value + ghost ? 'ghost' : ''],
      disabled: dead ? true : null, 'aria-label': `${label} ${k}`, 'aria-pressed': String(k <= value),
      onclick: e => onPick(value === k ? k - 1 : k, e)
    }));
  }
  return row;
}

// LED keys for a multi-select (the .chip look). options: [{ value, label, title, disabled }]; values: the active ones.
export function ledKeys({ options, values, onToggle, label = '' }) {
  return h('div', { class: 'chips small', role: 'group', 'aria-label': label || null },
    options.map(o => {
      const on = values.includes(o.value);
      return h('button', {
        type: 'button', class: ['chip', on ? 'on' : ''], 'aria-pressed': String(on), title: o.title || '',
        disabled: o.disabled && !on ? true : null, onclick: () => onToggle(o.value, !on)
      }, o.label);
    }));
}

// ---- Added for the pilot desk (phase 2a). Styles live in css/pilot.css (unscoped class names, usable on any screen).

// Badge for an engine issue: error = hard (red), warn = soft (amber), info = blue. Title carries the full sentence.
export function issueBadge(iss) {
  const cls = iss.level === 'error' ? 'hard' : iss.level === 'warn' ? 'soft' : 'info';
  return h('span', { class: ['badge', cls], title: iss.text }, iss.short);
}

// A list of engine issues as indicator lamps: blinking red for errors, amber for warnings, blue for notes.
export function issueLamps(issues, { empty = null, max = 0 } = {}) {
  const list = max ? issues.slice(0, max) : issues;
  if (!list.length) return empty ? h('div', { class: 'faults ok' }, led(true, 'green'), h('span', null, empty)) : null;
  return h('ul', { class: 'faults' }, list.map(i => h('li', { class: ['fault', i.level] },
    led(true, i.level === 'error' ? 'red' : i.level === 'warn' ? 'amber' : 'blue'), h('span', null, i.text))),
    max && issues.length > max ? h('li', { class: 'fault more' }, `+${issues.length - max} more`) : null);
}

// Metal key row with an LED over the active key, keyed by id. options: [{ id, label, disabled, title, sub, bad }].
export function pickRow({ options, value, onPick, label = '', size = '', wrap = false }) {
  return h('div', { class: ['seg', size, wrap ? 'wrap' : ''], role: 'radiogroup', 'aria-label': label },
    options.map(o => h('button', {
      type: 'button', role: 'radio', 'aria-checked': String(o.id === value), class: ['seg-btn', o.id === value ? 'on' : '', o.bad ? 'bad' : ''],
      disabled: o.disabled ? true : null, title: o.title || '',
      onclick: () => { if (!o.disabled) onPick(o.id); }
    }, o.label, o.sub ? h('small', { class: 'seg-sub' }, o.sub) : null)));
}

// Small metal key with an LED (multi-select or single pick). badge: an issue or a short text shown after the label.
export function ledKey({ on, label, onClick, disabled = false, title = '', badge = null, cls = '' }) {
  return h('button', {
    type: 'button', class: ['chip', on ? 'on' : '', disabled ? 'off' : '', cls], 'aria-pressed': String(!!on),
    disabled: disabled ? true : null, title, onclick: () => { if (!disabled) onClick(); }
  }, label, badge ? (typeof badge === 'string' ? h('span', { class: 'chip-badge' }, badge) : badge) : null);
}

// Rolling-drum counter: fixed-width digits in a black window.
export function drumCounter(value, { digits = 2, unit = '', tone = '' } = {}) {
  const neg = value < 0;
  const str = String(Math.abs(value)).padStart(digits, '0');
  return h('span', { class: ['drum', tone, neg ? 'neg' : ''], role: 'img', 'aria-label': `${value}${unit ? ' ' + unit : ''}` },
    neg ? h('span', { class: 'drum-d sign' }, '−') : null,
    [...str].map(c => h('span', { class: 'drum-d' }, c)),
    unit ? h('span', { class: 'drum-unit' }, unit) : null);
}

// Stepper: a minus key, a drum counter and a plus key. Disabled keys carry the engine's reason as a tooltip.
export function drumStepper({ value, onChange, min = 0, max = Infinity, label = '', digits = 2, unit = '', downTitle = '', upTitle = '', upDisabled = false, downDisabled = false, tone = '' }) {
  const dn = value <= min || downDisabled, up = value >= max || upDisabled;
  return h('span', { class: 'drum-stepper', role: 'group', 'aria-label': label },
    h('button', { type: 'button', class: 'drum-key', disabled: dn ? true : null, title: downTitle, 'aria-label': `${label} minus`, onclick: () => onChange(value - 1) }, '−'),
    drumCounter(value, { digits, unit, tone }),
    h('button', { type: 'button', class: 'drum-key', disabled: up ? true : null, title: upTitle, 'aria-label': `${label} plus`, onclick: () => onChange(value + 1) }, '+'));
}

// Embossed label-tape text field (name, callsign). Saves on change; data-fid lets a re-render restore focus.
export function tapeField({ value, onChange, placeholder = '', label, maxlength = 40, fid, tone = '' }) {
  const inp = h('input', { class: ['tape-input', tone], value: value || '', placeholder, maxlength, 'aria-label': label, 'data-fid': fid, spellcheck: 'false' });
  inp.addEventListener('change', () => onChange(inp.value.trim()));
  inp.addEventListener('keydown', e => { if (e.key === 'Enter') inp.blur(); });
  return h('label', { class: ['tape-field', tone] }, h('span', { class: 'tape-label' }, label), h('span', { class: 'tape' }, inp));
}
