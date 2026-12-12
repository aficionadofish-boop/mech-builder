// The top strip of the desk (name, callsign and player on label tape; status lamps; the fault list)
// and the notes card at the bottom.
import { h } from '../ui/dom.js';
import { tapeField, issueLamps } from '../ui/controls.js';
import { panel } from './deskkit.js';

function bigLamp(label, value, color, on) {
  return h('div', { class: ['big-lamp', color, on ? 'on' : ''] },
    h('span', { class: 'big-lamp-bulb' }, value != null ? String(value) : ''), h('span', { class: 'big-lamp-l' }, label));
}

export function idStrip(ctx) {
  const { t, pilot } = ctx;
  const errs = t.issues.filter(i => i.level === 'error');
  const warns = t.issues.filter(i => i.level === 'warn');
  const ready = t.done && !errs.length && !warns.length;
  return h('section', { class: 'id-strip', 'aria-label': 'Pilot identification and status' },
    h('div', { class: 'id-plate' },
      h('div', { class: 'id-title' }, h('span', { class: 'stencil' }, 'Pilot ID'), h('span', { class: 'id-form' }, `Form 5-R · level ${t.level}`)),
      h('div', { class: 'tapes' },
        tapeField({ label: 'Name', value: pilot.name, fid: 'name', placeholder: 'name', onChange: v => ctx.set(p => { p.name = v; }) }),
        tapeField({ label: 'Callsign', value: pilot.callsign, fid: 'callsign', placeholder: 'callsign', tone: 'red', maxlength: 24, onChange: v => ctx.set(p => { p.callsign = v; }) }),
        tapeField({ label: 'Player', value: pilot.player, fid: 'player', placeholder: 'player', tone: 'blue', maxlength: 30, onChange: v => ctx.set(p => { p.player = v; }) }))),
    h('div', { class: 'status-board' },
      h('div', { class: 'big-lamps' },
        bigLamp('Faults', errs.length, 'red', errs.length > 0),
        bigLamp('Open', warns.length, 'amber', warns.length > 0),
        bigLamp('Ready', null, 'green', ready)),
      h('div', { class: 'status-list' }, issueLamps([...errs, ...warns], { empty: 'No faults or open choices.', max: 4 }))));
}

export function notesPanel(ctx) {
  const ta = h('textarea', { class: 'typed-card', rows: 5, 'data-fid': 'notes', placeholder: 'Notes: looks, history, contacts, grudges.', 'aria-label': 'Notes', spellcheck: 'false' });
  ta.value = ctx.pilot.notes || '';
  ta.addEventListener('change', () => ctx.set(p => { p.notes = ta.value; }));
  return panel('Notes', { cls: 'notes-panel' }, ta);
}
