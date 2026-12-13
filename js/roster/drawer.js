// The roster drawer: several named builds in localStorage (load, duplicate, delete with an armed second press),
// JSON export and import (checked by the engine's sanitizeBuild, problems listed before loading), share links,
// and the About plate. Opens from the header's Roster key.
import { h, clear } from '../ui/dom.js';
import { tx } from '../ui/text.js';
import { led } from '../ui/controls.js';
import { toast } from '../ui/anim.js';
import { getState, update, buildOf, loadBuild, hasContent } from '../state.js';
import { sanitizeBuild } from '../engine/index.js';
import {
  readRoster, saveEntry, duplicateEntry, deleteEntry, getEntry, sameBuild, entryName,
  shareUrl, exportFile, pickJsonFile
} from '../store.js';

export function createRoster(data) {
  let open = false;
  let armed = null;          // id of the entry whose Delete key is armed
  let armTimer = null;
  let shareText = '';        // last share link
  let pending = null;        // { name, result } from an import, waiting for a decision
  let scrim = null, panel = null, lastFocus = null;
  const rulesVersion = data.rules.versions['rules.md'];

  const status = () => {
    const st = getState();
    const entry = st.rosterId ? getEntry(st.rosterId) : null;
    if (!entry) return { entry: null, state: hasContent(st) ? 'unsaved' : 'empty' };
    return { entry, state: sameBuild(entry.build, buildOf(st)) ? 'saved' : 'changed' };
  };

  function save(asNew = false) {
    const st = getState();
    const s = status();
    const entry = saveEntry(data, buildOf(st), { id: asNew ? null : s.entry?.id, name: asNew || !s.entry ? null : entryName(buildOf(st)) });
    if (!entry) { toast('The browser refused to store the build (storage full or blocked).', 'warn'); return; }
    update(x => { x.rosterId = entry.id; });
    toast(`Saved to the roster: ${entry.name}`, 'ok');
    render();
  }

  function confirmReplace() {
    const s = status();
    if (s.state === 'unsaved' || s.state === 'changed') {
      return window.confirm(tx('The build on screen has changes that are not in the roster. Replace it anyway?'));
    }
    return true;
  }

  function load(id) {
    const e = getEntry(id);
    if (!e || !confirmReplace()) return;
    const res = sanitizeBuild(data, e.build);
    if (!res.build) { toast(res.problems[0].text, 'warn'); return; }
    loadBuild(res.build, { rosterId: e.id });
    toast(`Loaded ${e.name}`, 'ok');
    render();
  }

  function del(id) {
    if (armed !== id) {
      armed = id;
      clearTimeout(armTimer);
      armTimer = setTimeout(() => { armed = null; render(); }, 4000);
      render();
      return;
    }
    armed = null;
    const e = getEntry(id);
    deleteEntry(id);
    if (getState().rosterId === id) update(x => { x.rosterId = null; });
    toast(`Deleted ${e ? e.name : 'the build'}`, 'ok');
    render();
  }

  async function share() {
    try {
      shareText = await shareUrl(buildOf(getState()));
    } catch (e) {
      toast(`Could not make the link: ${e.message}`, 'warn');
      return;
    }
    let copied = false;
    try { await navigator.clipboard.writeText(shareText); copied = true; } catch (e) { /* no clipboard access: the field below shows it */ }
    if (!open) openDrawer(); else render();
    toast(copied ? `Share link copied (${shareText.length} characters)` : 'Share link ready: copy it from the roster panel', 'ok');
    requestAnimationFrame(() => panel?.querySelector('.share-out input')?.select());
  }

  function exportJson() {
    const name = exportFile(buildOf(getState()), rulesVersion);
    toast(`Downloading ${name}`, 'ok');
  }

  async function importJson() {
    const f = await pickJsonFile();
    if (!f) return;
    let raw;
    try { raw = JSON.parse(f.text); } catch (e) {
      pending = { name: f.name, result: { build: null, problems: [{ level: 'fatal', text: `Not a JSON file: ${e.message}` }] } };
      render();
      return;
    }
    pending = { name: f.name, result: sanitizeBuild(data, raw) };
    if (!open) openDrawer(); else render();
  }

  function acceptImport(keep) {
    if (!pending?.result.build) return;
    if (!confirmReplace()) return;
    const b = pending.result.build;
    let id = null;
    if (keep) {
      const e = saveEntry(data, b);
      id = e?.id || null;
    }
    loadBuild(b, { rosterId: id });
    toast(`Loaded ${entryName(b)}${keep ? ' and saved it to the roster' : ''}`, 'ok');
    pending = null;
    render();
  }

  // ---- drawing

  function render() {
    if (!open || !panel) return;
    const st = getState();
    const s = status();
    const list = readRoster();
    const now = entryName(buildOf(st));
    const lamp = { saved: ['green', 'Saved in the roster'], changed: ['amber', 'Changed since the last save'], unsaved: ['amber', 'Not in the roster yet'], empty: [null, 'Nothing built yet'] }[s.state];
    const fmt = t => new Date(t).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });

    // Element.append would print null as text: drop the empty sections first.
    const parts = [
      h('div', { class: 'drawer-head' },
        h('h2', { id: 'drawer-title' }, 'Roster'),
        h('button', { type: 'button', class: 'push small', onclick: closeDrawer, title: 'Close (Esc)' }, 'Close')),

      h('section', { class: 'dr-sec', 'aria-label': 'The build on screen' },
        h('h3', null, led(!!lamp[0], lamp[0] || 'green'), 'On screen'),
        h('div', { class: 'dr-row' }, h('span', { class: 'dr-now' }, now), h('span', { class: 'dr-note' }, lamp[1])),
        h('div', { class: 'dr-row' },
          h('button', { type: 'button', class: 'push amber', onclick: () => save(false), disabled: s.state === 'empty' ? true : null, title: s.entry ? `Overwrite "${s.entry.name}" in the roster` : 'Add this build to the roster' }, s.entry ? 'Save' : 'Save to roster'),
          s.entry ? h('button', { type: 'button', class: 'push', onclick: () => save(true), title: 'Keep the saved one and add this as a new entry' }, 'Save as new') : null)),

      pending ? importPanel() : null,

      h('section', { class: 'dr-sec', 'aria-label': 'Saved builds' },
        h('h3', null, `Saved builds · ${list.length}`),
        list.length ? h('ul', { class: 'roster-list' }, list.map(e => {
          const sm = e.summary || {};
          const active = e.id === st.rosterId;
          const meta = [sm.species, sm.frame, sm.level ? `level ${sm.level}` : null, fmt(e.savedAt)].filter(Boolean).join(' · ');
          return h('li', { class: ['roster-item', active ? 'active' : ''] },
            led(active, 'amber'),
            h('div', { style: { minWidth: 0 } }, h('div', { class: 'ri-name' }, e.name), h('div', { class: 'ri-meta' }, meta)),
            h('div', { class: 'ri-keys' },
              h('button', { type: 'button', class: 'push small', onclick: () => load(e.id), title: 'Load this build (replaces the one on screen)' }, 'Load'),
              h('button', { type: 'button', class: 'push small', onclick: () => { duplicateEntry(data, e.id); render(); }, title: 'Add a copy to the roster' }, 'Copy'),
              h('button', {
                type: 'button', class: ['push small red', armed === e.id ? 'armed' : ''], onclick: () => del(e.id),
                title: armed === e.id ? 'Press again to delete for good' : 'Delete (asks for a second press)'
              }, armed === e.id ? 'Confirm' : 'Delete')));
        })) : h('p', { class: 'dr-note' }, 'Nothing saved yet. Builds stay in this browser only; export a JSON file to move one to another computer.')),

      h('section', { class: 'dr-sec', 'aria-label': 'Files and links' },
        h('h3', null, 'Files and links'),
        h('div', { class: 'dr-row' },
          h('button', { type: 'button', class: 'push', onclick: exportJson, title: 'Download the build on screen as a .mech.json file' }, 'Export JSON'),
          h('button', { type: 'button', class: 'push', onclick: importJson, title: 'Load a .mech.json file; problems are listed before anything changes' }, 'Import JSON'),
          h('button', { type: 'button', class: 'push', onclick: share, title: 'Make a link that opens this build anywhere (the whole build is packed into the address)' }, 'Share link')),
        shareText ? h('div', { class: 'share-out' },
          h('input', { type: 'text', readonly: true, value: shareText, 'aria-label': 'Share link', onfocus: e => e.target.select() }),
          h('button', { type: 'button', class: 'push small', onclick: async () => {
            try { await navigator.clipboard.writeText(shareText); toast('Copied', 'ok'); } catch (e) { panel.querySelector('.share-out input').select(); toast('Press Ctrl+C to copy', 'warn'); }
          } }, 'Copy')) : null,
        shareText ? h('p', { class: 'dr-note' }, `${shareText.length} characters. Opening the link loads the build; a build on screen that isn't in the roster is saved there first.`) : null),

      h('section', { class: 'dr-sec about-plate', id: 'about', 'aria-label': 'About' },
        h('h3', null, 'About'),
        h('p', null, h('b', null, `Mech TTRPG builder, rules v${rulesVersion}.`), ' A fan-made playtest tool for Square\'s mech game: it builds a pilot from the backstory chart and a mech from the parts list, checks both against the rules and prints a one-page sheet.'),
        h('p', null, 'Every number comes from the rules files (building.md, rules.md, origins.md, pilots.md, traits.md, implants.md). The rules are still changing; where this tool and the rulebook disagree, the rulebook wins.'),
        h('p', null, 'Nothing is sent anywhere: builds stay in this browser until you export them or share a link.'))];
    clear(panel).append(...parts.filter(Boolean));
  }

  function importPanel() {
    const r = pending.result;
    const color = { fatal: 'red', error: 'red', warn: 'amber', fixed: 'amber' };
    const errs = r.problems.filter(p => p.level === 'error').length;
    return h('section', { class: 'dr-sec', 'aria-label': 'Import' },
      h('h3', null, led(true, r.build ? (errs ? 'red' : 'green') : 'red'), `Import: ${pending.name}`),
      r.build ? h('p', { class: 'dr-note' }, `${entryName(r.build)}. ${r.problems.length ? 'Read before loading:' : 'No problems found.'}`) : null,
      r.problems.length ? h('ul', { class: 'import-issues' }, r.problems.map(p => h('li', null, led(true, color[p.level] || 'amber'), h('span', null, p.text)))) : null,
      h('div', { class: 'dr-row' },
        r.build ? h('button', { type: 'button', class: 'push amber', onclick: () => acceptImport(true) }, 'Load and save') : null,
        r.build ? h('button', { type: 'button', class: 'push', onclick: () => acceptImport(false) }, 'Load only') : null,
        h('button', { type: 'button', class: 'push', onclick: () => { pending = null; render(); } }, r.build ? 'Cancel' : 'Close')));
  }

  function onKey(e) { if (e.key === 'Escape') closeDrawer(); }

  function openDrawer({ focus = null } = {}) {
    if (open) { render(); return; }
    open = true;
    lastFocus = document.activeElement;
    scrim = h('div', { class: 'drawer-scrim', onclick: closeDrawer });
    panel = h('aside', { class: 'drawer', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'drawer-title' });
    document.body.append(scrim, panel);
    document.addEventListener('keydown', onKey);
    render();
    requestAnimationFrame(() => {
      if (focus) panel.querySelector(focus)?.scrollIntoView({ block: 'start' });
      panel.querySelector('button')?.focus();
    });
    document.getElementById('btn-roster')?.setAttribute('aria-expanded', 'true');
  }

  function closeDrawer() {
    if (!open) return;
    open = false;
    scrim?.remove(); panel?.remove();
    scrim = panel = null;
    document.removeEventListener('keydown', onKey);
    document.getElementById('btn-roster')?.setAttribute('aria-expanded', 'false');
    lastFocus?.focus?.();
  }

  return { open: openDrawer, close: closeDrawer, render, share, exportJson, importJson, status, isOpen: () => open };
}
