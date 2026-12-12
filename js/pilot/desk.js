// The desk below the hall: every pilot control on black panels. Rebuilt on each render; focus and the caret
// in text fields survive the rebuild (data-fid).
import { h, clear } from '../ui/dom.js';
import { makeCtx } from './deskkit.js';
import { idStrip, notesPanel } from './idstrip.js';
import { statCard, pilotCard } from './stats.js';
import { partsCard, traitsCard } from './intake.js';
import { willCard, levelCard } from './growth.js';
import { gearCard } from './gear.js';
import { implantsPanel } from './implants.js';

export function createDesk(data) {
  const root = h('section', { class: 'desk', 'aria-label': 'Pilot desk: stats, parts, traits, Willpower, level, gear, implants' });

  function render(t) {
    const act = document.activeElement;
    const fid = act && root.contains(act) ? act.dataset?.fid : null;
    const caret = fid && typeof act.selectionStart === 'number' ? [act.selectionStart, act.selectionEnd] : null;
    const draft = fid ? act.value : null;

    const ctx = makeCtx(data, t);
    clear(root).append(
      idStrip(ctx),
      h('div', { class: 'desk-row r-intake' }, statCard(ctx), pilotCard(ctx), partsCard(ctx), traitsCard(ctx)),
      h('div', { class: 'desk-row r-play' }, willCard(ctx), levelCard(ctx), gearCard(ctx)),
      implantsPanel(ctx),
      notesPanel(ctx)
    );

    if (fid) {
      const el = root.querySelector(`[data-fid="${CSS.escape(fid)}"]`);
      if (el) {
        if (draft != null && el.value !== draft) el.value = draft;
        el.focus({ preventScroll: true });
        if (caret) try { el.setSelectionRange(caret[0], caret[1]); } catch (e) { /* not a text field */ }
      }
    }
  }
  return { el: root, render };
}
