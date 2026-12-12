// Weapon names: standard (grade, code, nickname), German, or custom per weapon. Names come from the engine (js/engine/names.js).
import { h } from './ui/dom.js';
import { getState, update } from './state.js';
import { weaponName as engineWeaponName } from './engine/names.js';

export function isWeapon(part) { return !!part.names; }

export function weaponName(part, grade = 'C', mode = getState().nameMode) {
  return engineWeaponName(null, part, { grade, mode, custom: getState().customNames });
}

// A name element. In custom mode a click turns it into an inline editor.
export function nameEl(part, grade = 'C', { withType = true } = {}) {
  const mode = getState().nameMode;
  const label = weaponName(part, grade, mode);
  const typeLine = withType && part.names ? h('span', { class: 'name-type' }, part.name) : null;
  if (!part.names || mode !== 'custom') {
    return h('span', { class: 'part-name' }, h('span', { class: 'name-main' }, label), typeLine);
  }
  const main = h('span', {
    class: 'name-main editable', tabindex: 0, title: 'Click to rename',
    onclick: e => { e.stopPropagation(); startEdit(main, part, grade); },
    onkeydown: e => { if (e.key === 'Enter') { e.preventDefault(); startEdit(main, part, grade); } }
  }, label, h('span', { class: 'pen', 'aria-hidden': 'true' }, '✎'));
  return h('span', { class: 'part-name' }, main, typeLine);
}

function startEdit(el, part, grade) {
  const input = h('input', {
    class: 'name-input', value: weaponName(part, grade, 'custom'), maxlength: 32,
    'aria-label': `Name for ${part.name}`
  });
  let finished = false;
  const done = commit => {
    if (finished) return;   // Enter re-renders, which blurs the input: commit once
    finished = true;
    const v = input.value.trim();
    // Defer so the re-render doesn't run inside the input's own event.
    setTimeout(() => update(s => {
      if (!commit) return;
      if (v) s.customNames[part.id] = v; else delete s.customNames[part.id];
    }), 0);
  };
  input.addEventListener('keydown', e => {
    if (e.key === 'Enter') done(true);
    if (e.key === 'Escape') done(false);
    e.stopPropagation();
  });
  input.addEventListener('blur', () => done(true));
  input.addEventListener('click', e => e.stopPropagation());
  el.replaceWith(input);
  input.focus();
  input.select();
}
