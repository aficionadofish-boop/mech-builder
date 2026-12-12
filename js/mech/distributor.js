// Distributor board in the shop: the reactor's pips split into WEP / ENG / SHD (rules.md §6).
// ENG and SHD are lamp rows; WEP pips go to single weapons (lasers: damage; Reload weapons: Reload −1 per pip).
// Every number shown comes from the engine report; the instrument panel redraws from the same report.
import { h, clear } from '../ui/dom.js';
import { shake, toast } from '../ui/anim.js';
import { getState, update } from '../state.js';
import { weaponName } from '../names.js';
import { lampKeys, led } from '../ui/controls.js';

// The engine's reason for pips on a weapon that can't take them (rules.md §6: lasers and Reload weapons only).
const issueText = it => it.issues.find(i => i.code === 'PIPS_NOT_ALLOWED')?.text || 'Only lasers and Reload weapons take WEP pips.';

// Normalised copy of the saved allocation: WEP always an object { uid: pips }.
export function readPips(mech) {
  const p = mech.pips || {};
  return { WEP: p.WEP && typeof p.WEP === 'object' ? { ...p.WEP } : {}, ENG: p.ENG || 0, SHD: p.SHD || 0, legacyWep: typeof p.WEP === 'number' ? p.WEP : 0 };
}
const wepSum = w => Object.values(w).reduce((a, b) => a + (Number(b) || 0), 0);

export function createDistributor(data, { onHoverUid }) {
  const root = h('div', { class: 'distributor', 'aria-label': 'Pip allocation' });

  function setPool(report, pool, value, uid, el) {
    const st = getState();
    const cur = readPips(st.mech);
    const used = wepSum(cur.WEP) + cur.ENG + cur.SHD + cur.legacyWep;
    const old = uid != null ? (Number(cur.WEP[uid]) || 0) : cur[pool];
    if (used - old + value > report.pips) {
      shake(el);
      toast(`All ${report.pips} pips are in use. Take one from another pool first.`);
      return;
    }
    update(s => {
      const n = readPips(s.mech);
      if (uid != null) { if (value) n.WEP[uid] = value; else delete n.WEP[uid]; }
      else n[pool] = value;
      s.mech.pips = { WEP: n.WEP, ENG: n.ENG, SHD: n.SHD };
    });
  }

  function render(report) {
    clear(root);
    const st = getState();
    const cur = readPips(st.mech);
    const frame = report.frame;
    root.append(h('h3', { class: 'shop-h' }, 'Distributor'));
    const panel = h('div', { class: 'dist-panel' });
    root.append(panel);
    if (!frame) { panel.append(h('p', { class: 'dist-empty' }, 'Pick a frame first.')); return; }
    if (!report.pips) { panel.append(h('p', { class: 'dist-empty' }, 'No working reactor: no pips to share out.')); return; }

    const used = wepSum(cur.WEP) + cur.ENG + cur.SHD + cur.legacyWep;
    const free = report.pips - used;
    const R = data.rules;
    const eng = R.engPips[frame.id];
    const sh = report.shield;
    const shPairs = sh && !sh.prismatic && R.shieldThreshold[sh.size]?.pipsPerPoint > 1;

    // Head: reactor pips, free pips, shift limit, clear key.
    panel.append(h('div', { class: 'dist-head' },
      h('span', { class: 'dist-k' }, 'Reactor'), h('b', { class: 'dist-big' }, String(report.pips)), h('span', { class: 'dist-k' }, 'pips'),
      h('span', { class: ['dist-free', free < 0 ? 'bad' : free === 0 ? 'zero' : ''] }, led(free !== 0, free < 0 ? 'red' : 'amber'), free < 0 ? `${-free} over` : `${free} free`),
      h('button', { type: 'button', class: 'push small', disabled: used ? null : true, onclick: () => update(s => { s.mech.pips = { WEP: {}, ENG: 0, SHD: 0 }; }) }, 'Clear')));

    const row = (key, color, title, control, effect, extra = {}) => h('div', { class: ['dist-row', extra.sub ? 'sub' : '', extra.dim ? 'dim' : ''], dataset: extra.uid ? { uid: extra.uid } : {},
      onmouseenter: extra.uid ? () => onHoverUid(extra.uid) : null, onmouseleave: extra.uid ? () => onHoverUid(null) : null },
      h('span', { class: ['dist-pool', color] }, key), h('span', { class: 'dist-title' }, title), control, h('span', { class: 'dist-eff' }, effect));

    // ENG
    const engNow = report.engine || { hexes: 0, dodge: 0 };
    const nextDodge = cur.ENG < eng.dodgeAt ? `dodge +1 at ${eng.dodgeAt}` : `dodge +${engNow.dodge}`;
    panel.append(row('ENG', 'eng', 'Engine',
      lampKeys({ count: report.pips, value: cur.ENG, cap: cur.ENG + Math.max(0, free), pairs: eng.pipsPerHex > 1, color: 'green', label: 'ENG pips',
        onPick: (v, e) => setPool(report, 'ENG', v, null, e.currentTarget) }),
      `move ${engNow.hexes ? `${report.moveBase} + ${engNow.hexes} = ` : ''}${report.move} · ${nextDodge}${eng.pipsPerHex > 1 ? ' · 2 pips a hex' : ''}`));

    // SHD
    if (sh) {
      const eff = sh.prismatic ? `threshold ${sh.threshold} · shield HP ${sh.hp}` : `threshold ${sh.threshold} · value ${sh.value}${shPairs ? ' · 2 pips a point' : ''}`;
      panel.append(row('SHD', 'shd', sh.prismatic ? 'Prismatic shield' : `Shield ${sh.size}`,
        lampKeys({ count: report.pips, value: cur.SHD, cap: cur.SHD + Math.max(0, free), pairs: shPairs, color: 'blue', label: 'SHD pips',
          onPick: (v, e) => setPool(report, 'SHD', v, null, e.currentTarget) }), eff));
    } else {
      panel.append(row('SHD', 'shd', 'Shield', h('span', { class: 'dist-none' }, cur.SHD ? `${cur.SHD} pips, no generator` : 'No shield generator'), '', { dim: true }));
      if (cur.SHD) panel.lastChild.append(h('button', { type: 'button', class: 'link-btn', onclick: () => update(s => { s.mech.pips = { ...readPips(s.mech), SHD: 0 }; delete s.mech.pips.legacyWep; }) }, 'Release'));
    }

    // WEP: one sub-row per weapon that uses pips.
    const wepTotal = wepSum(cur.WEP) + cur.legacyWep;
    panel.append(row('WEP', 'wep', 'Weapons',
      h('span', { class: 'lampstrip wep' }, Array.from({ length: report.pips }, (_, i) => h('i', { class: i < wepTotal ? 'on' : '' }))),
      wepTotal ? `${wepTotal} on weapons` : 'assign to weapons below'));
    const users = report.items.filter(i => i.part.laser || i.part.reload);
    for (const it of users) {
      const w = report.weapons.find(x => x.uid === it.uid);
      const v = Number(cur.WEP[it.uid]) || 0;
      const max = it.part.laser ? it.st.maxPips : it.part.reload;
      const eff = it.part.laser
        ? (v ? `damage ${w.dmgNow} ${w.dtype} · heat ${w.dmgNow + it.part.heatBase}` : 'no pips: can\'t fire')
        : `Reload ${it.part.reload}${v ? ` → ${w.reloadNow}` : ''}`;
      panel.append(row('', 'wep', weaponName(it.part, it.grade),
        lampKeys({ count: Math.max(max, v), value: v, cap: Math.min(Math.max(max, v), v + Math.max(0, free)), color: 'red', label: `WEP pips for ${it.part.name}`,
          onPick: (nv, e) => setPool(report, 'WEP', nv, it.uid, e.currentTarget) }), eff, { sub: true, uid: it.uid }));
    }
    // Pips left on weapons that don't use them (or on removed weapons).
    const stray = Object.entries(cur.WEP).filter(([uid, n]) => n && !users.some(u => String(u.uid) === uid));
    for (const [uid, n] of stray) {
      const it = report.items.find(i => String(i.uid) === uid);
      panel.append(row('', 'wep', it ? weaponName(it.part, it.grade) : `Part ${uid} (removed)`, h('span', { class: 'dist-none bad', title: it ? issueText(it) : 'The weapon is gone.' }, `${n} pip${n === 1 ? '' : 's'}, not allowed`),
        h('button', { type: 'button', class: 'link-btn', onclick: () => setPool(report, 'WEP', 0, uid, null) }, 'Release'), { sub: true }));
    }
    if (!users.length) panel.append(h('p', { class: 'dist-note' }, 'No laser or Reload weapon installed: WEP pips have nothing to do.'));

    // Shift limit and reallocation.
    const notes = [`Shift ${report.shift || 0}: after the first allocation of a fight (free), move up to ${report.shift || 0} pips between pools per round; moves between weapons inside WEP don't count.`];
    if (report.reallocations > 1) notes.push('A-grade distributor: twice per fight, a full re-allocation at the start of the Damage step (+2 heat).');
    if (!report.shift) notes[0] = 'No working distributor: the allocation can\'t shift during a fight.';
    panel.append(h('p', { class: 'dist-note' }, notes.join(' ')));
  }

  return { el: root, render };
}
