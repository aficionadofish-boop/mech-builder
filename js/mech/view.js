// Screen 2: the hangar. Blueprint sheet with the frame drawn in chalk, meters, installed list, catalogue.
import { h, clear, loadSvg, fitToHull } from '../ui/dom.js';
import { tx } from '../ui/text.js';
import { shake, toast } from '../ui/anim.js';
import { getState, update } from '../state.js';
import { nameEl, weaponName } from '../names.js';
import { tally } from '../pilot/tally.js';
import { derive, pickSlot, checkAdd } from './derive.js';
import { createBlueprint } from './blueprint.js';
import { createCenterpiece, prepArt } from './centerpiece.js';
import { createMeters } from './meters.js';
import { createCatalogue } from './catalogue.js';
import { createDistributor } from './distributor.js';
import { partOptions, moduleLabels, mutPart } from './options.js';
import { toggleSwitch } from '../ui/controls.js';
import { listPrice, partStats } from '../engine/parts.js';

export function mountMech(root, data) {
  // Weapon picked up from a hardpoint (click it, then click where it goes). Not saved.
  let moveUid = null;

  // Left column, never scrolls: the blueprint sheet (mech, legend, no-mount tray) over the instrument panel.
  const board = h('section', { class: 'board', 'aria-label': 'Blueprint' });
  const rack = h('div', { class: 'rack' });
  const hover = uid => highlightUid(uid);
  const center = createCenterpiece(data, { onSlotClick, onHoverUid: hover, onPickFrame: id => selectFrame(id), onDrop: (uid, slotId) => moveWeapon(uid, slotId), getMoveUid: () => moveUid });
  const meters = createMeters(data, { onHoverUid: hover });
  const titleBlock = meters.idPlate;
  board.append(h('div', { class: 'board-inner' }, h('div', { class: 'board-main' }, center.el), rack));
  const blueprint = createBlueprint(board);

  // Right: one scrolling shop panel.
  const shop = h('aside', { class: 'shop', 'aria-label': 'Frame, bulkhead, installed parts and catalogue' });
  const rail = h('div', { class: 'frame-rail', role: 'radiogroup', 'aria-label': 'Frame' });
  const bulkRow = h('div', { class: 'bulk-row', role: 'radiogroup', 'aria-label': 'Bulkhead' });
  const bulkNote = h('p', { class: 'shop-note' });
  const budgetRow = h('div', { class: 'budget-row' });
  const tray = h('div', { class: 'tray' });
  const issues = h('div', { class: 'issues', 'aria-live': 'polite' });
  const manifest = h('div', { class: 'manifest' });
  const distributor = createDistributor(data, { onHoverUid: hover });
  const catalogue = createCatalogue(data, { onAdd: addPart, onHoverPart: kind => center.showLegal(kind) });
  const sec = (title, ...kids) => h('div', { class: 'shop-sec' }, h('h3', { class: 'shop-h' }, title), ...kids);
  shop.append(budgetRow, sec('Frame', rail), sec('Bulkhead', bulkRow, bulkNote), issues, tray, manifest, distributor.el, catalogue.el);
  root.append(h('div', { class: 'hangar' }, h('div', { class: 'left-col' }, board, meters.el), shop));

  // Frame rail: three empty silhouettes.
  const railCards = {};
  for (const f of data.frames) {
    const art = h('div', { class: 'rail-art' });
    loadSvg(f.art).then(svg => { prepArt(svg); art.append(svg); requestAnimationFrame(() => fitToHull(svg, 14)); });
    const card = h('button', {
      type: 'button', class: 'rail-card', role: 'radio', dataset: { frame: f.id },
      onclick: () => selectFrame(f.id), title: f.blurb
    }, art,
      h('span', { class: 'rail-name' }, f.name, h('span', { class: 'rail-cost' }, `${f.cost} cr`)),
      h('span', { class: 'rail-stats' }, `${f.space} space · ${f.gimbal} gimbal`),
      h('span', { class: 'rail-stats' }, `max ${f.maxWeapon} · armor ${f.armor}`),
      h('span', { class: 'rail-stats' }, `move ${f.move} · dodge ${f.dodge}`));
    railCards[f.id] = card;
    rail.append(card);
  }

  // Pilot context for the engine: the derived pilot (species, stats, path parts, credits after vials and implants).
  function ctx() {
    const st = getState();
    const t = tally(data, st.pilot, st.mech.frame);
    return {
      pilot: t,
      species: st.pilot.species,
      credits: t.species ? t.available : null,
      endurance: t.flags.endurance > 0,
      tally: t
    };
  }
  const report = () => derive(data, getState().mech, ctx());

  function selectFrame(id) {
    update(s => {
      const m = s.mech;
      if (m.frame === id) return;
      m.frame = id;
      m.frameFree = false;
      if (m.bulkhead === 'stolen') m.bulkhead = 'standard';
      // Reactor follows the frame size (same grade).
      const want = data.frame[id].reactor;
      for (const p of m.parts) {
        if (/^reactor-[sml]$/.test(p.id) && p.id !== want) {
          p.id = want;
          if (p.src) p.free = true;
        }
      }
      s.ui.targetSlot = null;
    });
    moveUid = null;
  }

  function addPart(part, grade, rowEl, opts = {}) {
    const st = getState();
    const r = report();
    const slot = pickSlot(r, part, st.ui.targetSlot);
    update(s => {
      const p = { uid: s.mech.nextUid++, id: part.id, grade, on: !part.defaultOff, slot, free: !!opts.free, src: opts.src || null };
      if (part.torpedo && opts.torpedoes != null) p.torpedoes = opts.torpedoes;
      s.mech.parts.push(p);
      s.ui.targetSlot = null;
    });
    const label = part.names ? `${part.name} fitted${slot ? ' to ' + r.slots.find(x => x.id === slot).label.toLowerCase() : ''}` : `${part.name} installed`;
    toast(label, 'ok');
  }

  // Remove a part and every setting that points at it (WEP pips, stabilizer, module reinforcements).
  function removePart(uid) {
    update(s => {
      const m = s.mech;
      m.parts = m.parts.filter(p => p.uid !== uid);
      if (m.pips?.WEP && typeof m.pips.WEP === 'object') delete m.pips.WEP[uid];
      if (String(m.stabilizerTarget) === String(uid)) m.stabilizerTarget = null;
      for (const p of m.parts) if (p.id === 'module-reinf' && String(p.target) === String(uid)) p.target = null;
    });
    if (moveUid === uid) moveUid = null;
  }

  // Put a weapon on a hardpoint; a weapon already there swaps to the old hardpoint.
  function moveWeapon(uid, slotId) {
    const r = report();
    const it = r.items.find(i => i.uid === uid);
    const target = r.slots.find(sl => sl.id === slotId);
    moveUid = null;
    if (!it || !target) { render(); return; }
    const kind = it.part.mount === 'gimbal' ? 'gimbal' : 'hand';
    if (target.kind !== kind) { toast(`${it.part.name} needs ${kind === 'hand' ? 'a hand' : 'a gimbal mount'}.`); render(); return; }
    if (it.slotId === slotId) { render(); return; }
    const other = target.uid && target.uid !== uid ? target.uid : null;
    update(s => {
      // Pin every weapon where it is now, so the auto-assignment doesn't shuffle the others into the freed hardpoint.
      for (const q of s.mech.parts) { const ri = r.items.find(i => i.uid === q.uid); if (ri?.slotId) q.slot = ri.slotId; }
      const p = s.mech.parts.find(x => x.uid === uid);
      if (p) p.slot = slotId;
      if (other) { const q = s.mech.parts.find(x => x.uid === other); if (q) q.slot = it.slotId; }
    });
    toast(other ? `Swapped: ${weaponName(it.part, it.grade)} to ${target.label.toLowerCase()}` : `${weaponName(it.part, it.grade)} to ${target.label.toLowerCase()}`, 'ok');
  }

  // Heat sink count: add C-grade sinks (off), remove bought ones before path ones.
  function setHeatSinks(n) {
    update(s => {
      const m = s.mech;
      const sinks = m.parts.filter(p => p.id === 'heat-sink');
      if (n > sinks.length) {
        const grade = sinks.length ? sinks[sinks.length - 1].grade || 'C' : 'C';
        // New sinks go right after the last one, so the list keeps them together.
        let at = sinks.length ? m.parts.indexOf(sinks[sinks.length - 1]) + 1 : m.parts.length;
        for (let i = sinks.length; i < n; i++) m.parts.splice(at++, 0, { uid: m.nextUid++, id: 'heat-sink', grade: sinks[sinks.length - 1]?.free ? 'C' : grade, on: false, slot: null, free: false, src: null });
      } else {
        const order = [...sinks.filter(p => !p.free).reverse(), ...sinks.filter(p => p.free).reverse()];
        const gone = new Set(order.slice(0, sinks.length - n).map(p => p.uid));
        m.parts = m.parts.filter(p => !gone.has(p.uid));
      }
    });
  }

  function switchOffOver() {
    const r = report();
    const uids = new Set(r.off.map(o => o.uid));
    update(s => { for (const p of s.mech.parts) if (uids.has(p.uid)) p.on = false; });
    toast(`Switched off: ${r.off.map(o => o.name).join(', ')}`, 'ok');
  }

  function onSlotClick(slot, item) {
    // Moving a weapon: the next hardpoint click places it.
    if (moveUid != null) {
      if (item && item.uid === moveUid) { moveUid = null; render(); return; }
      moveWeapon(moveUid, slot.id);
      return;
    }
    if (item) {
      moveUid = item.uid;
      highlightUid(item.uid, true);
      const row = manifest.querySelector(`[data-uid="${item.uid}"]`);
      row?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      render();
      return;
    }
    update(s => { s.ui.targetSlot = s.ui.targetSlot === slot.id ? null : slot.id; });
    if (getState().ui.targetSlot) shop.scrollTo({ top: catalogue.el.offsetTop - 8, behavior: 'smooth' });
  }
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && moveUid != null) { moveUid = null; render(); } });

  function highlightUid(uid, flash = false) {
    center.highlight(uid);
    root.querySelectorAll('[data-uid]').forEach(el => {
      if (el.closest('.mech-svg')) return;
      el.classList.toggle('hl', uid != null && el.dataset.uid == uid);
      if (flash && el.dataset.uid == uid) { el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash'); }
    });
  }

  async function render() {
    const st = getState();
    const c = ctx();
    const r = derive(data, st.mech, c);
    if (moveUid != null && !r.items.some(i => i.uid === moveUid && i.slotId)) moveUid = null;

    for (const [id, card] of Object.entries(railCards)) {
      card.classList.toggle('on', st.mech.frame === id);
      card.setAttribute('aria-checked', String(st.mech.frame === id));
    }
    board.classList.toggle('no-frame', !st.mech.frame);

    renderBulkheads(st, c);
    renderTitleBlock(st, c, r);
    renderBudget(st, c, r);
    renderTray(st, c, r);
    meters.render(r);
    renderIssues(r);
    renderManifest(r, c);
    distributor.render(r);
    catalogue.render(r, c);
    await center.render(r);
    renderRack(r);
  }

  function renderBulkheads(st, c) {
    clear(bulkRow);
    const cur = st.mech.bulkhead || 'standard';
    const list = data.bulkheads.filter(b => !b.pathOnly || cur === b.id);
    for (const b of list) {
      const on = cur === b.id;
      bulkRow.append(h('button', {
        type: 'button', role: 'radio', class: ['chip', 'bulk-chip', on ? 'on' : ''], 'aria-checked': String(on),
        disabled: !st.mech.frame || (cur === 'stolen' && b.id !== 'stolen') ? true : null,
        title: b.effect,
        onclick: () => update(s => { s.mech.bulkhead = on ? 'standard' : b.id; })
      }, b.name, h('span', { class: 'bulk-cost' }, b.cost ? `${b.cost}` : 'free')));
    }
    const sel = data.bulkhead[cur];
    bulkNote.textContent = tx(`${sel.name}: ${sel.effect}.`);
  }

  // Stamped metal ID plate at the end of the instrument panel.
  function renderTitleBlock(st, c, r) {
    clear(titleBlock);
    const cell = (k, v, cls) => h('div', { class: ['tb-cell', cls || ''] }, h('span', { class: 'tb-k' }, k), h('span', { class: 'tb-v' }, v));
    titleBlock.append(
      h('div', { class: 'tb-title' }, h('span', { class: 'tb-org' }, 'Mercenary intake · bay 3'), h('b', null, 'Frame fitting')),
      h('div', { class: 'tb-grid' },
        cell('Pilot', st.pilot.name || '–', 'wide'),
        cell('Frame', r.frame ? r.frame.name : '–'),
        cell('Bulkhead', r.frame ? r.bulk.name : '–'),
        cell('Space', r.frame ? `${r.spaceUsed} / ${r.capacity}` : '–'),
        cell('Cost', `${r.cost} cr`),
        cell('Sheet', '2 of 2'),
        cell('Rev', 'v0.48'))
    );
  }

  function renderBudget(st, c, r) {
    clear(budgetRow);
    const pilotLabel = c.credits != null ? `Pilot ${c.credits}` : 'Pilot (no species)';
    budgetRow.append(
      h('span', { class: 'budget-label' }, 'Budget'),
      toggleSwitch({
        left: 'Pre-built 175', right: pilotLabel, on: st.mech.budget === 'pilot',
        disabled: c.credits == null && st.mech.budget !== 'pilot',
        title: c.credits == null ? 'Pick a species on the Pilot screen to use the pilot\'s credits' : '',
        onToggle: v => update(s => { s.mech.budget = v ? 'pilot' : 'prebuilt'; })
      }),
      h('button', { type: 'button', class: 'push red small', onclick: () => { if (confirmClear()) { moveUid = null; update(s => { s.mech.parts = []; s.mech.frame = null; s.mech.bulkhead = 'standard'; s.mech.frameFree = false; s.mech.pips = null; s.mech.stabilizerTarget = null; s.ui.targetSlot = null; }); } } }, 'Strip the frame')
    );
  }

  function confirmClear() { return getState().mech.parts.length < 3 || window.confirm(tx('Remove every part and the frame?')); }

  // Free parts from the backstory path: install (free, their grade) or sell at half the list price.
  function renderTray(st, c, r) {
    clear(tray);
    if (st.mech.budget !== 'pilot' || !c.tally.parts.length) { tray.hidden = true; return; }
    tray.hidden = false;
    tray.append(h('div', { class: 'tray-title' }, 'From your backstory', h('span', null, 'free: click to install, or sell for half')));
    const list = h('div', { class: 'tray-list' });
    const sold = st.pilot.sold || [];
    for (const p of c.tally.parts) {
      const qty = p.qty || 1;
      const used = st.mech.parts.filter(x => x.src === p.key).length + (p.special === 'stolen-frame' && st.mech.frameFree ? 1 : 0);
      const soldN = sold.filter(k => k === p.key).length;
      let partId = p.part;
      if (p.special === 'reactor-by-frame') partId = r.frame ? r.frame.reactor : null;
      const done = used + soldN >= qty;
      const name = partId ? `${p.grade && p.grade !== 'C' ? p.grade + '-grade ' : ''}${data.part[partId].name}` : null;
      const label = p.special === 'stolen-frame' ? 'Stolen Light frame'
        : partId ? `${name}${qty > 1 ? ` ${used}/${qty}` : ''}`
          : p.special === 'reactor-by-frame' ? 'B-grade reactor (pick a frame)' : `${p.label}: choose on the Pilot screen`;
      const install = h('button', {
        type: 'button', class: ['chip', 'tray-chip', done ? 'done' : '', used ? 'on' : ''], disabled: done ? true : null,
        title: p.heirloom ? 'Heirloom: yours from the start' : `From ${p.src}`,
        onclick: e => {
          if (p.special === 'stolen-frame') { update(s => { s.mech.frame = 'light'; s.mech.bulkhead = 'stolen'; s.mech.frameFree = true; }); return; }
          if (!partId) { shake(e.currentTarget); toast(p.special === 'reactor-by-frame' ? 'Pick a frame first: the reactor matches its size.' : 'Make this choice on the Pilot screen first.'); return; }
          const part = data.part[partId];
          const r2 = report();
          const chk = checkAdd(data, getState().mech, r2, part, p.grade || 'C', ctx());
          if (chk.hard.length) { shake(e.currentTarget); toast(`${part.name}: ${chk.hard.join(' · ')}`); return; }
          addPart(part, p.grade || 'C', null, { free: true, src: p.key, torpedoes: p.torpedoes });
        }
      }, done && used ? '✓ ' : '+ ', label);
      // Selling: half the list price (pilot credits); the engine counts it (pilot.sold).
      const canSell = !!(p.part || (p.special === 'reactor-by-frame' && partId)) && p.special !== 'stolen-frame';
      let sellEl = null;
      if (canSell) {
        const value = Math.ceil(listPrice(data, partId, p.grade || 'C', r.frame?.id, { torpedoes: p.torpedoes }) * data.rules.saleFraction);
        sellEl = h('span', { class: 'tray-sell' },
          soldN ? h('span', { class: 'tray-sold' }, `sold${soldN > 1 ? ' ×' + soldN : ''} +${value * soldN} cr`) : null,
          soldN ? h('button', { type: 'button', class: 'link-btn', onclick: () => update(s => { const i = (s.pilot.sold || []).lastIndexOf(p.key); if (i >= 0) s.pilot.sold.splice(i, 1); }) }, 'Buy back') : null,
          !done ? h('button', {
            type: 'button', class: 'push small sell-btn', title: `Sell for half the list price: ${value} credits`,
            onclick: () => update(s => { s.pilot.sold = [...(s.pilot.sold || []), p.key]; })
          }, `Sell ${value} cr`) : null);
      }
      list.append(h('div', { class: 'tray-item' }, install, sellEl));
    }
    tray.append(list);
  }

  function renderIssues(r) {
    clear(issues);
    for (const i of r.issues) {
      const line = h('p', { class: ['issue', i.level] }, h('span', null, i.text));
      if (i.code === 'POWER_OVER' && r.off.length) line.append(h('button', { type: 'button', class: 'push amber small', onclick: switchOffOver }, `Switch off ${r.off.length}`));
      issues.append(line);
    }
  }

  function renderManifest(r, c) {
    clear(manifest);
    manifest.append(h('div', { class: 'manifest-title' }, h('span', null, 'Installed'), h('span', { class: 'muted' }, `${r.items.length} parts`)));
    if (!r.items.length) {
      manifest.append(h('p', { class: 'manifest-empty' }, r.frame ? 'Nothing installed. Start with the core internals: reactor, power distributor, sensors, life support.' : 'Pick a frame, then fit parts from the catalogue below.'));
      return;
    }
    const labels = moduleLabels(r);
    const octx = { data, report: r, pilot: c.tally, mech: getState().mech, labels, actions: { moveWeapon, setHeatSinks } };
    const list = h('ul', { class: 'manifest-list' });
    for (const it of r.items) {
      const color = data.category[it.part.cat].color;
      const grades = it.part.grades;
      const offNote = it.wouldSwitchOff ? h('span', { class: 'badge soft active', title: 'Over the reactor output: this part is switched off in the Power step' }, 'Switch off') : null;
      const li = h('li', {
        class: ['m-row', it.problems.length ? 'bad' : '', it.on ? '' : 'off', it.wouldSwitchOff ? 'shed' : '', moveUid === it.uid ? 'moving' : ''], dataset: { uid: it.uid }, style: `--c:${color}`,
        onmouseenter: () => highlightUid(it.uid), onmouseleave: () => highlightUid(null)
      },
        h('span', { class: 'swatch' }),
        h('div', { class: 'm-name' }, nameEl(it.part, it.grade, { withType: !!it.part.names }),
          it.slotId ? h('span', { class: 'm-slot' }, r.slots.find(s => s.id === it.slotId)?.label) : null,
          it.free ? h('span', { class: 'm-free' }, it.part.heirloom ? 'heirloom' : 'path') : null,
          offNote,
          it.issues.filter(i => i.level === 'error').map(i => h('span', { class: 'badge hard', title: i.text }, i.short)),
          it.issues.filter(i => i.level !== 'error').map(i => h('span', { class: ['badge', i.level === 'warn' ? 'soft' : 'info'], title: i.text }, i.short))),
        grades.length > 1 ? h('div', { class: 'seg tiny' }, grades.map(g => h('button', {
          type: 'button', class: ['seg-btn', g === it.grade ? 'on' : ''], 'aria-label': `${it.part.name} grade ${g}`,
          disabled: it.free ? true : null, title: it.free ? 'Path parts keep their grade' : gradeTitle(it.part, g, r),
          onclick: () => mutPart(it.uid, p => { p.grade = g; })
        }, g))) : h('span', { class: 'm-grade', title: it.part.heirloom ? 'Heirloom grade' : 'One grade only' }, it.grade),
        it.st.power > 0 ? toggleSwitch({
          on: it.on, label: '', ledColor: it.wouldSwitchOff ? 'red' : 'green',
          title: it.on ? `Draws ${it.st.power}. Click to switch off` : `Off. Click to switch on (${it.st.power})`,
          onToggle: () => mutPart(it.uid, p => { p.on = !it.on; })
        }) : h('span', { class: 'switch-none' }),
        h('span', { class: 'm-num' }, `${it.st.space}`),
        h('span', { class: ['m-num', 'cost'] }, it.free ? 'free' : `${it.st.cost}`),
        h('button', { type: 'button', class: 'x-btn', 'aria-label': `Remove ${it.part.name}`, onclick: () => removePart(it.uid) }, '×'),
        partOptions(it, octx));
      list.append(li);
    }
    manifest.append(h('div', { class: 'm-head' }, h('span', null, ''), h('span', null, 'Part'), h('span', null, 'Grade'), h('span', null, 'On'), h('span', null, 'Sp'), h('span', null, 'Cr'), h('span', null, '')), list);
  }

  // Grade key tooltip: what this part becomes at that grade.
  function gradeTitle(part, g, r) {
    const st = partStats(data, part, g, r.frame?.id);
    const base = `${g}: ${st.space} space, ${st.power} power, ${st.cost} cr`;
    if (g === 'B') return `${base}; integrity ×2, armor +1`;
    if (g === 'A') return `${base}; ${data.aSteps[part.group]?.text || data.aSteps.weapons.text}`;
    return base;
  }

  function renderRack(r) {
    clear(rack);
    if (!r.frame) return;
    const items = r.noMount;
    const tray = h('div', { class: 'rack-tray' }, h('span', { class: 'chalk-label' }, 'No mount'));
    if (!items.length) tray.append(h('span', { class: 'rack-empty' }, 'Torpedo tubes and amps attach here'));
    for (const it of items) {
      tray.append(h('span', { class: ['rack-item', it.problems.length ? 'bad' : ''], dataset: { uid: it.uid }, style: `--c:${data.category[it.part.cat].color}`,
        onmouseenter: () => highlightUid(it.uid), onmouseleave: () => highlightUid(null) },
        nameEl(it.part, it.grade, { withType: false }),
        it.part.torpedo ? h('span', { class: 'rack-sub' }, `${it.st.torpedoes} torp.${it.cascade ? ` (${it.cascade} cascade)` : ''}`) : null,
        it.part.cat === 'amp' ? h('span', { class: 'rack-sub' }, [it.dtype, ...(it.ampKeywords || [])].filter(Boolean).join(' · ') || 'no type yet') : null));
    }
    rack.append(tray);

    // Rubber stamp for rule errors: what breaks the build, in a few words. Click: the full list in the shop.
    const errs = r.issues.filter(i => i.level === 'error');
    const warns = r.issues.filter(i => i.level === 'warn');
    if (errs.length || moveUid != null) {
      const stamp = h('button', { type: 'button', class: ['bp-stamp', errs.length ? 'bad' : 'move'], title: 'Show the full list',
        onclick: () => shop.scrollTo({ top: issues.offsetTop - 8, behavior: 'smooth' }) });
      if (moveUid != null) {
        const it = r.items.find(i => i.uid === moveUid);
        stamp.className = 'bp-stamp move';
        stamp.append(h('b', null, 'Moving'), h('span', null, `${weaponName(it.part, it.grade)}: click a ${it.part.mount === 'gimbal' ? 'gimbal mount' : 'hand'} (Esc cancels)`));
        stamp.onclick = () => { moveUid = null; render(); };
      } else {
        stamp.append(h('b', null, `${errs.length} rule error${errs.length === 1 ? '' : 's'}`),
          ...errs.slice(0, 3).map(i => h('span', null, `✕ ${i.uid != null ? (r.items.find(x => x.uid === i.uid)?.part.short || '') + ': ' : ''}${i.short}`)));
        if (errs.length > 3) stamp.append(h('span', null, `+${errs.length - 3} more`));
      }
      rack.append(stamp);
    } else if (warns.length) {
      rack.append(h('span', { class: 'bp-ok warn' }, `${warns.length} to check`));
    } else if (r.items.length) {
      rack.append(h('span', { class: 'bp-ok' }, 'Passes inspection'));
    }
  }

  function refit() { root.querySelectorAll('.rail-art svg, .choice-art svg').forEach(svg => fitToHull(svg, svg.closest('.rail-art') ? 14 : 20)); }
  return { render: () => { render(); requestAnimationFrame(refit); }, onShow: () => { blueprint.redraw(); requestAnimationFrame(refit); } };
}
