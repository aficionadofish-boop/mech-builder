// Boot: load data, apply a shared build (#b=...) or a demo state (?demo=...), wire the header, mount the three screens.
import { h, $ } from './ui/dom.js';
import { loadText, translateTree, tx } from './ui/text.js';
import { toast } from './ui/anim.js';
import { getState, update, subscribe, replaceState, defaultState, buildOf, loadBuild, hasContent } from './state.js';
import { loadData } from './data.js';
import { sanitizeBuild } from './engine/index.js';
import { mountPilot } from './pilot/view.js';
import { mountMech } from './mech/view.js';
import { mountSheet } from './sheet/view.js';
import { createRoster } from './roster/drawer.js';
import { shareCodeInUrl, decodeShare, readRoster, sameBuild, saveEntry } from './store.js';

const VIEWS = ['pilot', 'mech', 'sheet'];
// Print zoom per paper: the 1400 x 966 px sheet onto the printable area with 8 mm margins (96 px per inch).
const PAPER = { A4: { size: 'A4 landscape', zoom: 0.755 }, A3: { size: 'A3 landscape', zoom: 1.088 } };

let roster = null;

// Errors: noted on <body data-error> for the site kit's check; shown as a banner only in a local preview.
function showError(msg) {
  document.body.dataset.error = msg;
  if (!/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) return;
  let el = document.getElementById('site-error');
  if (!el) { el = h('div', { id: 'site-error', class: 'boot-error', role: 'alert' }); document.body.prepend(el); }
  el.textContent = `Something went wrong on this page: ${msg}`;
}
window.addEventListener('error', e => { if (!e.filename || e.filename.startsWith(location.origin)) showError(e.message); });
window.addEventListener('unhandledrejection', e => showError(String((e.reason && e.reason.message) || e.reason)));

async function boot() {
  await loadText();
  translateTree(document.body);
  document.title = tx(document.title);
  let data;
  try {
    data = await loadData();
  } catch (e) {
    $('#app').append(h('div', { class: 'boot-error' },
      h('h2', null, 'The data files did not load'),
      h('p', null, 'Browsers block loading files from a file:// address. Start the site with serve.cmd (double-click), or any local web server, then open http://localhost:8000.'),
      h('pre', null, String(e))));
    document.body.dataset.error = `data did not load: ${e}`;
    return;
  }

  const params = new URLSearchParams(location.search);
  if (params.has('still')) document.body.classList.add('still');
  const demo = params.get('demo');
  const code = shareCodeInUrl();
  let afterBoot = null;
  if (code) {
    afterBoot = await openShared(data, code);
  } else if (demo && data.demos[demo]) {
    const d = structuredClone(data.demos[demo]);
    const base = defaultState();
    replaceState({ ...base, nameMode: getState().nameMode, ...d, pilot: { ...base.pilot, ...(d.pilot || {}) }, mech: { ...base.mech, ...(d.mech || {}) }, ui: { ...base.ui, ...(d.ui || {}) } });
    params.delete('demo');
    if (VIEWS.includes(params.get('view'))) update(s => { s.view = params.get('view'); });
    const keep = params.get('preview');
    history.replaceState(null, '', location.pathname + (keep ? `?preview=${keep}` : '') + (params.has('still') ? `${keep ? '&' : '?'}still=1` : ''));
    if (params.has('scroll')) setTimeout(() => window.scrollTo(0, Number(params.get('scroll'))), 300);
  } else if (VIEWS.includes(params.get('view'))) {
    update(s => { s.view = params.get('view'); });
  }
  if (!VIEWS.includes(getState().view)) update(s => { s.view = 'pilot'; });
  if (['standard', 'german', 'custom'].includes(params.get('names'))) update(s => { s.nameMode = params.get('names'); });

  roster = createRoster(data);
  const roots = { pilot: $('#screen-pilot'), mech: $('#screen-mech'), sheet: $('#screen-sheet') };
  const screens = {
    pilot: mountPilot(roots.pilot, data),
    mech: mountMech(roots.mech, data),
    sheet: mountSheet(roots.sheet, data, { onPrint: printSheet, onShare: () => roster.share(), onExport: () => roster.exportJson() })
  };

  let shown = null;
  const show = () => {
    const v = getState().view;
    for (const k of VIEWS) roots[k].hidden = k !== v;
    document.body.dataset.view = v;
    screens[v].render();
    if (shown !== v) { screens[v].onShow?.(); shown = v; }
    renderHeader();
    setPaper();
    roster.render();
  };
  subscribe(show);
  show();

  // Printing from any screen (Ctrl+P too) prints the sheet: render it first, it is hidden on the other screens.
  window.addEventListener('beforeprint', () => { if (getState().view !== 'sheet') screens.sheet.render(); setPaper(); });
  if (afterBoot) afterBoot();
  // A share link pasted into the address bar of an open builder only changes the hash: load it too.
  window.addEventListener('hashchange', async () => {
    const c = shareCodeInUrl();
    if (!c) return;
    const done = await openShared(data, c);
    done?.();
  });

  // Screenshot helper: ?preview=r2c4 shows the hover preview for that cell.
  const pv = params.get('preview');
  if (pv) {
    setTimeout(() => {
      const m = pv.match(/r(\d)c(\d)/);
      const key = m ? `r${Number(m[1]) - 2}c${m[2]}` : `species:${pv}`;
      document.querySelector(`[data-key="${key}"]`)?.dispatchEvent(new MouseEvent('mouseenter'));
    }, 400);
  }
  if (params.has('roster')) roster.open();
}

// A share link: decode, check with the engine, keep an unsaved build on screen in the roster, then load.
async function openShared(data, code) {
  history.replaceState(null, '', location.pathname + location.search);
  let raw;
  try { raw = await decodeShare(code); } catch (e) {
    return () => toast(`The share link could not be read (${e.message}).`, 'warn');
  }
  const res = sanitizeBuild(data, raw);
  if (!res.build) return () => toast(`The share link holds no build: ${res.problems[0].text}`, 'warn');
  const st = getState();
  let stashed = null;
  if (hasContent(st) && !readRoster().some(e => sameBuild(e.build, buildOf(st)))) {
    stashed = saveEntry(data, buildOf(st), { name: `Kept before a shared link (${new Date().toLocaleDateString()})` });
  }
  loadBuild(res.build, { view: 'sheet', rosterId: null });
  const errs = res.problems.filter(p => p.level === 'error' || p.level === 'fixed').length;
  return () => toast(`Opened a shared build${errs ? ` (${errs} problem${errs === 1 ? '' : 's'}: see the pilot desk and the hangar)` : ''}.${stashed ? ' Your previous build is in the roster.' : ''}`, errs ? 'warn' : 'ok');
}

function setPaper() {
  const p = PAPER[getState().ui.paper] || PAPER.A4;
  const el = document.getElementById('page-style');
  const css = `@page { size: ${p.size}; margin: 8mm; } :root { --print-z: ${p.zoom}; }`;
  if (el && el.textContent !== css) el.textContent = css;
}

function printSheet() {
  setPaper();
  window.print();
}

function renderHeader() {
  const st = getState();
  $('#nav').querySelectorAll('button').forEach(b => {
    const on = b.dataset.view === st.view;
    b.classList.toggle('on', on);
    b.querySelector('.led')?.classList.toggle('on', on);
    b.setAttribute('aria-current', on ? 'page' : 'false');
  });
  $('#name-mode').querySelectorAll('button').forEach(b => {
    const on = b.dataset.mode === st.nameMode;
    b.classList.toggle('on', on);
    b.setAttribute('aria-checked', String(on));
  });
  // Roster lamp: lit amber while the build on screen has changes the roster doesn't hold.
  const s = roster?.status();
  const lamp = $('#roster-led');
  if (lamp && s) {
    lamp.classList.toggle('on', s.state === 'unsaved' || s.state === 'changed');
    $('#btn-roster').title = tx(`Saved builds, JSON export and import, share links${s.state === 'saved' ? ' · saved' : s.state === 'empty' ? '' : ' · unsaved changes'}`);
  }
}

document.addEventListener('click', e => {
  const v = e.target.closest('#nav button');
  if (v) update(s => { s.view = v.dataset.view; window.scrollTo(0, 0); });
  const m = e.target.closest('#name-mode button');
  if (m) update(s => { s.nameMode = m.dataset.mode; });
  if (e.target.closest('#btn-roster')) roster?.open();
  if (e.target.closest('#btn-about')) roster?.open({ focus: '#about' });
  if (e.target.closest('#reset-all') && window.confirm(tx('Start over? This clears the pilot and the mech on screen. Builds saved in the roster stay.'))) {
    const keep = getState();
    replaceState({ ...defaultState(), view: keep.view === 'sheet' ? 'pilot' : keep.view, nameMode: keep.nameMode });
  }
});

boot();
