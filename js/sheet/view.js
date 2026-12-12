// Screen 3: the single-screen sheet. Pilot and mech side by side on one landscape page, styled as a printed
// service record. Every number comes from the engine (deriveBuild); the sheet only lays it out.
// Prints on one A4 or A3 landscape page (css/sheet.css, @media print).
import { h, clear, signed } from '../ui/dom.js';
import { getState, update, buildOf } from '../state.js';
import { deriveBuild } from '../engine/index.js';
import { weaponName } from '../names.js';
import { keyRow, led } from '../ui/controls.js';
import { featureTitle, featureText } from '../ui/feature.js';

export const SHEET_W = 1400;
export const SHEET_H = 966;

const DTYPE = { K: 'Kinetic', E: 'Energy', X: 'Explosive' };
const SLOT = { 'hand-L': 'L hand', 'hand-R': 'R hand' };
const slotName = id => (id ? SLOT[id] || id.replace('gimbal-', 'Gimbal ') : null);
const dash = '–';
const val = v => (v == null || v === '' ? dash : v);
const firstSentence = t => {
  if (!t) return '';
  const m = t.match(/^(.+?[.;])(\s|$)/);
  return (m ? m[1] : t).replace(/[.;]$/, '');
};
const boxes = (n, cls = '') => h('span', { class: ['boxes', cls] }, Array.from({ length: Math.max(0, n) }, () => h('i')));
const armorText = a => (typeof a === 'object' && a ? `${a.K}/${a.E}/${a.X}` : `${a ?? 0}`);

export function mountSheet(root, data, { onPrint, onShare, onExport }) {
  const paperKeys = h('div', { class: 'sheet-tool' });
  const status = h('div', { class: 'sheet-status', 'aria-live': 'polite' });
  const tools = h('div', { class: 'sheet-tools', role: 'toolbar', 'aria-label': 'Sheet tools' },
    h('div', { class: 'sheet-tool' }, h('span', { class: 'tool-label' }, 'Paper'), paperKeys),
    h('button', {
      type: 'button', class: 'push amber', id: 'btn-print',
      title: 'Opens the print dialog with only the sheet on one landscape page.\nFor a PDF pick "Save as PDF" as the printer.\nSet margins to Default and switch Background graphics on for the stripes and stamps.',
      onclick: () => onPrint()
    }, led(true, 'amber'), 'Print / PDF'),
    h('button', { type: 'button', class: 'push', title: 'Copy a link that opens this build (pilot, mech and names) on any computer', onclick: () => onShare() }, 'Share link'),
    h('button', { type: 'button', class: 'push', title: 'Download the build as a JSON file (load it again from the roster)', onclick: () => onExport() }, 'Export JSON'),
    status);
  const desk = h('div', { class: 'sheet-desk' });
  const frame = h('div', { class: 'sheet-frame' });
  desk.append(frame);
  root.append(tools, desk);

  function fit() {
    if (root.hidden) return;
    const w = desk.clientWidth - 48;
    const hgt = window.innerHeight - desk.getBoundingClientRect().top - 28;
    const byW = w / SHEET_W, byH = hgt / SHEET_H;
    let z = Math.min(byW, byH);
    if (z < 0.9) z = byW;                // too short for the whole page: fit the width and scroll
    z = Math.max(0.6, Math.min(z, 1.8));
    frame.style.setProperty('--z', z.toFixed(3));
  }
  window.addEventListener('resize', fit);

  function render() {
    const st = getState();
    clear(paperKeys).append(keyRow({
      label: 'Paper size', value: st.ui.paper || 'A4', size: 'small',
      options: [
        { value: 'A4', label: 'A4', title: 'A4 landscape: compact (about 6.5 pt text)' },
        { value: 'A3', label: 'A3', title: 'A3 landscape: the same page at full size' }
      ],
      onPick: v => update(s => { s.ui.paper = v; })
    }));
    const res = deriveBuild(data, buildOf(st));
    const errs = res.errors.length;
    clear(status).append(
      h('span', { class: 'st-lamp' }, led(errs > 0, 'red'), errs ? `${errs} rule error${errs === 1 ? '' : 's'}` : 'No rule errors'),
      h('span', { class: 'st-lamp' }, led(res.warnings.length > 0, 'amber'), `${res.warnings.length} open`));
    clear(frame).append(sheet(data, st, res));
    requestAnimationFrame(fit);
  }

  return { render, onShow: () => requestAnimationFrame(fit), sheetFor: st => sheet(data, st, deriveBuild(data, buildOf(st))) };
}

// ---------------------------------------------------------------- the page

function sheet(data, st, res) {
  const P = res.pilot, M = res.mech;
  const p = st.pilot;
  return h('article', { class: 'sheet', 'aria-label': 'Character sheet' },
    head(data, st, res),
    h('div', { class: 'sh-body' },
      pilotCol(data, p, P, res),
      mechCol(data, st, M, P, res)),
    h('footer', { class: 'sh-foot' },
      h('span', null, `Mech TTRPG playtest rules v${data.rules.versions['rules.md']} · building v${data.rules.versions['building.md']} · origins v${data.rules.versions['origins.md']}`),
      h('span', null, 'Fan-made builder for Square\'s game · numbers from the rules engine'),
      h('span', null, new Date().toISOString().slice(0, 10))));
}

function head(data, st, res) {
  const P = res.pilot, M = res.mech, p = st.pilot;
  const errs = res.errors.length;
  const done = P.done && M.frame;
  const stamp = errs ? { cls: 'bad', big: `${errs} rule error${errs === 1 ? '' : 's'}`, small: res.errors.slice(0, 2).map(e => e.short || e.text).join(' · ') }
    : !done ? { cls: 'draft', big: 'Draft', small: !P.done ? 'backstory unfinished' : 'no frame chosen' }
    : { cls: 'ok', big: 'Passes inspection', small: `${res.warnings.length} open choice${res.warnings.length === 1 ? '' : 's'}` };
  return h('header', { class: 'sh-head' },
    h('div', { class: 'sh-form' },
      h('span', { class: 'sh-org' }, 'HFI mercenary registry'),
      h('b', null, 'Pilot and mech service record'),
      h('span', { class: 'sh-formno' }, `Form MT-${data.rules.versions['rules.md'].replace('.', '')} · one page`)),
    h('div', { class: 'sh-ident' },
      cell('Pilot', p.name || ' ', 'xl'),
      cell('Callsign', p.callsign ? `"${p.callsign}"` : ' ', 'l'),
      cell('Player', p.player || ' '),
      cell('Mech', M.frame ? `${M.frame.name}${M.bulk && M.bulk.id !== 'standard' ? ` · ${M.bulk.name}` : ''}` : ' ', 'l')),
    h('div', { class: ['sh-stamp', stamp.cls] }, h('b', null, stamp.big), stamp.small ? h('span', null, stamp.small) : null));
}

const cell = (k, v, size = '') => h('div', { class: ['sh-cell', size] }, h('span', { class: 'k' }, k), h('span', { class: 'v' }, v));
const section = (title, cls, ...kids) => h('section', { class: ['sh-sec', cls] }, h('h3', null, h('span', null, title)), ...kids);

// ---------------------------------------------------------------- pilot

function pilotCol(data, p, P, res) {
  const sp = P.species;
  const specName = P.specialty ? (data.chart.specialties.names[P.specialty] || P.specialty) : dash;
  const statRow = id => {
    const def = data.chart.stats.find(s => s.id === id);
    const v = P.stats[id] ?? 0;
    return h('div', { class: 'stat' },
      h('span', { class: 'stat-k' }, def.name),
      h('span', { class: 'stat-v' }, v),
      h('span', { class: 'dots' }, Array.from({ length: data.rules.statMax }, (_, i) => h('i', { class: i < v ? 'on' : '' }))));
  };
  const xp = P.xp || {};
  const pathLine = P.cells.length
    ? P.cells.map(c => h('span', { class: ['path-step', c.givenUp ? 'gone' : ''] }, h('small', null, `R${c.row.n}`), c.cell.name))
    : [h('span', { class: 'muted' }, 'no backstory picked')];

  // Traits: species feature first, then chart and level traits.
  const traits = [];
  if (sp) traits.push({ name: featureTitle(sp), from: sp.short || sp.name, text: featureText(sp), full: true, cls: 'species' });
  for (const t of P.traits) {
    if (t.id === 'hatred') {
      const parts = (t.text || '').split(/(?<=\.)\s+/);
      traits.push({ name: `Hatred: ${t.target || '(name a group)'}`, from: t.src, text: parts[1] ? parts[1].replace(/\.$/, '') : firstSentence(t.text), extra: t.melee ? '+1 melee against them' : null });
    } else if (t.picked) traits.push({ name: t.picked.name, from: t.src, text: t.picked.text, sub: t.sub, full: true });
    else if (t.kind === 'level' && !t.text) traits.push({ name: `Level ${t.key.replace(/\D/g, '') || ''} trait`, from: 'Level up', text: 'the rules have no list for this level yet', full: true });
    else traits.push({ name: t.name, from: t.kind === 'level' ? 'Level up' : t.src, text: t.text, sub: t.sub, full: true });
  }

  const W = P.willpower || {};
  const dehumMax = data.rules.dehumanized.max;
  return h('div', { class: 'sh-pilot' },
    section('Pilot', 'sec-ident',
      h('div', { class: 'grid-ident' },
        cell('Species', sp ? sp.name : dash),
        cell('Specialty', P.specialty ? `${specName} +${data.rules.specialtyBonus}` : dash),
        cell('Level', `${P.level}`),
        cell('XP', `${xp.total ?? 0}${P.level < data.rules.levelMax ? ` / next at ${xp.nextLevelAt}` : ''}`)),
      h('div', { class: 'path' }, h('span', { class: 'k' }, 'Path'), pathLine)),
    h('div', { class: 'pilot-split' },
      section('Stats', 'sec-stats', statRow('willpower'), statRow('reflex'), statRow('fellowship')),
      section('On foot', 'sec-vitals',
        h('div', { class: 'vitals' },
          cell('HP', `${P.hp ?? dash}`, 'big'),
          cell('Dodge', `${P.dodge ?? dash}`, 'big'),
          cell('Move', `${P.move ?? dash}`, 'big'),
          cell('Init.', P.initiative ? signed(P.initiative.base + (P.initiative.brainStemLink || 0)) : dash, 'big')),
        h('div', { class: 'track' }, h('span', { class: 'k' }, 'HP lost'), boxes(P.hp || 0)),
        h('p', { class: 'fine' }, `Armor: ${P.armor?.name || dash}${P.armor ? ` (HP +${P.armor.hp}, dodge ${P.armor.dodge}, move ${P.armor.move}${P.armor.thrusters ? ', thrusters' : ''})` : ''}`))),
    section('Willpower and Dehumanized', 'sec-will',
      h('div', { class: 'will' },
        h('div', { class: 'track' }, h('span', { class: 'k' }, `Willpower ${W.pool ?? 0}`), boxes(W.pool || 0, 'big'),
          h('span', { class: 'fine' }, `${W.spends ?? 1} spend${W.spends === 1 ? '' : 's'}/fight${W.firstFree ? ', first free' : ''}${W.allyReroll ? ' · reroll can go to an ally' : ''}${W.burned ? ` · ${W.burned} burned` : ''}`)),
        h('div', { class: 'dehum' },
          h('span', { class: 'k' }, `Dehumanized ${P.dehum ?? dash}`),
          h('span', { class: 'scale' }, Array.from({ length: dehumMax }, (_, i) => {
            const n = i + 1;
            const band = data.rules.dehumBands.find(b => n >= b.from && n <= b.to);
            return h('i', { class: [n <= (P.dehum || 0) ? 'on' : '', band && band.from === n && n > 1 ? 'edge' : ''], title: band?.label }, n);
          })),
          h('span', { class: 'fine' }, P.dehumBand ? P.dehumBand.label : '')))),
    section('Traits', 'sec-traits',
      traits.length ? h('ul', { class: 'traits' }, traits.map(t => h('li', { class: t.cls || null },
        h('b', null, t.name), t.sub ? ` (${t.sub})` : '', h('span', { class: 'from' }, t.from), ' ', t.full ? t.text : firstSentence(t.text), t.extra ? `; ${t.extra}` : '')))
        : h('p', { class: 'muted' }, 'none')),
    P.implants.length ? section('Implants', 'sec-implants',
      h('ul', { class: 'traits' }, P.implants.map(im => h('li', null, h('b', null, im.name), im.kind === 'mechadendrite' ? h('span', { class: 'from' }, im.plugged ? 'plugged in' : 'spare') : null, im.dehum ? h('span', { class: 'from' }, `D +${im.dehum}`) : null, ' ', firstSentence(im.text))))) : null,
    gearSec(data, P),
    section('Credits', 'sec-credits',
      h('div', { class: 'credits' },
        cell('Earned', `${P.credits ?? 0}`),
        cell('Gear, implants', `${P.spend?.total ?? 0}`),
        cell('Mech paid', `${res.money.mechPaid ?? 0}`),
        cell(res.money.savings != null ? 'Left over' : 'Pre-built budget', res.money.savings != null ? `${res.money.savings}` : `${res.money.budget}`))),
    section('Notes', 'sec-notes', h('div', { class: 'notes' }, p.notes || '')));
}

function gearSec(data, P) {
  const g = P.gear || { weapons: [], items: [] };
  const rows = g.weapons.map(w => h('tr', null,
    h('td', { class: 'nm' }, w.name),
    h('td', null, w.hit != null ? signed(w.hit) : dash),
    h('td', null, `${w.dmg ?? dash}${w.dtype ? ` ${w.dtype}` : ''}`),
    h('td', null, val(w.str)),
    h('td', null, w.rangeText || val(w.range)),
    h('td', { class: 'kw' }, firstSentence(w.special) || '')));
  return section('Gear', 'sec-gear',
    g.weapons.length ? h('table', { class: 'tbl mini' },
      h('thead', null, h('tr', null, ['Weapon', 'Hit', 'Dmg', 'Str', 'Rng', 'Note'].map(x => h('th', null, x)))),
      h('tbody', null, rows)) : null,
    g.items.length ? h('ul', { class: 'items' }, g.items.map(it => h('li', null,
      h('b', null, it.name), it.singleUse ? boxes(it.qty || 1) : it.qty > 1 ? ` ×${it.qty}` : '', ' ',
      h('span', { class: 'fine' }, firstSentence(it.text))))) : null,
    !g.weapons.length && !g.items.length ? h('p', { class: 'muted' }, 'none') : null);
}

// ---------------------------------------------------------------- mech

function mechCol(data, st, M, P, res) {
  if (!M.frame) {
    return h('div', { class: 'sh-mech empty' }, section('Mech', 'sec-none', h('p', { class: 'muted' }, 'No frame chosen yet. Pick one in the hangar (02 Mech).')));
  }
  const pa = M.pipsAlloc || {};
  const wepPips = typeof pa.WEP === 'number' ? pa.WEP : 0;
  const shield = M.shield;
  const shieldText = !shield ? 'none' : shield.prismatic ? `${shield.hp} HP` : `${shield.size} · ${shield.value}`;
  const readouts = [
    ['Move', `${M.move}`, `charge ${M.charge}`],
    ['Dodge', `${M.dodge}`, ''],
    ['Initiative', signed(M.initiative?.mod ?? 0), (M.initiative?.conditional || []).map(c => `${signed(c.value)} ${c.label}`).join('; ')],
    ['Lock', `${M.lock ?? dash}`, 'hexes'],
    ['Heat shed', `${M.heatShed}`, 'per round'],
    ['Free turns', `${M.freeTurns}`, ''],
    ['Pips', `${M.pips}`, `W${wepPips} E${pa.ENG || 0} S${pa.SHD || 0}`],
    ['Shield', shieldText, shield ? `${shield.prismatic ? 'prismatic, ' : 'size · value, '}threshold ${shield.threshold}` : '']
  ];
  return h('div', { class: 'sh-mech' },
    h('div', { class: 'mhead' },
      cell('Frame', M.frame.name, 'l'),
      cell('Bulkhead', `${M.bulk ? M.bulk.name : 'Standard issue'}${M.bulk?.effect ? ` · ${M.bulk.effect}` : ''}`),
      cell('Space', `${M.spaceUsed}/${M.capacity}`),
      cell('Power', `${M.draw}/${M.output}`),
      cell('Cost', `${M.cost} of ${M.budget} cr`)),
    h('div', { class: 'readouts' }, readouts.map(([k, v, n]) => h('div', { class: 'ro' }, h('span', { class: 'k' }, k), h('span', { class: 'v' }, v), n ? h('span', { class: 'n', title: n }, n) : null))),
    weaponsSec(data, st, M, P),
    h('div', { class: 'mech-split' },
      h('div', { class: 'mods' }, externalsSec(M), internalsSec(M), section('Repairs and field notes', 'sec-notes', h('div', { class: 'notes' }))),
      h('div', { class: 'mech-right' }, heatSec(data, M), pipsSec(data, M), bandsSec(data))));
}

function weaponsSec(data, st, M, P) {
  const mode = st.nameMode;
  const ws = M.weapons;
  const rows = ws.map((w, i) => {
    const part = data.part[w.id];
    const name = weaponName(part, w.grade, mode);
    const hit = w.hitText ? w.hitText : w.hit == null ? dash : signed(w.hit);
    const hitNote = [w.pilotBonus ? `incl. ${signed(w.pilotBonus)} pilot` : null, w.hitLocked != null ? `${signed(w.hitLocked)} locked` : null].filter(Boolean).join(', ');
    const dmg = part.laser ? `pips ≤${w.maxPips}` : `${w.dmg ?? dash}`;
    const dtype = w.dtype || (w.cat === 'amp' ? 'K/E/X' : '');
    const mount = w.slotId ? `${part.mount === 'claw' ? 'over ' : ''}${slotName(w.slotId)}` : 'no mount';
    const heat = w.heatText ? `${w.heatText}` : val(w.heat);
    const ammo = w.ammo == null ? dash : w.ammo;
    return h('tr', { class: w.silent ? 'silent' : '' },
      h('td', { class: 'no' }, w.no || `W${i + 1}`),
      h('td', { class: 'nm' }, h('b', null, name), mode !== 'standard' || name !== w.name ? h('small', null, `${w.type} · ${w.grade}`) : h('small', null, w.type)),
      h('td', null, w.size || dash),
      h('td', null, mount, w.stabilized ? h('small', null, 'stabilizer') : null),
      h('td', { class: 'num' }, hit, hitNote ? h('small', null, hitNote) : null),
      h('td', { class: 'num' }, dmg, dtype ? ` ${dtype}` : ''),
      h('td', { class: 'num' }, w.strText || val(w.str)),
      h('td', { class: 'num' }, heat),
      h('td', { class: 'num' }, val(w.range)),
      h('td', { class: 'num' }, val(w.reload)),
      h('td', { class: 'ammo' }, h('span', { class: 'ammo-n' }, ammo, w.refills ? h('em', null, ` +${w.refills} refill${w.refills === 1 ? '' : 's'}`) : null), typeof ammo === 'number' && ammo <= 12 ? boxes(ammo) : null),
      h('td', { class: 'kw' }, w.keywords.join(' · ') || dash, w.keywordsAtBriefing ? h('small', null, 'usual pick; set at each briefing') : null, w.silent ? h('small', { class: 'warn' }, 'silent: Tempo cockpit off') : null),
      h('td', { class: 'num' }, `${val(w.integrity)}`),
      h('td', { class: 'num' }, `${w.armor || 0}`),
      h('td', { class: 'num' }, signed(moduleMod(data, part))));
  });
  const imp = M.improvised;
  return section('Weapons', 'sec-weapons',
    h('table', { class: 'tbl weapons' },
      h('thead', null, h('tr', null, ['#', 'Weapon', 'Size', 'Mount', 'Hit', 'Damage', 'Str', 'Heat', 'Range', 'Reload', 'Ammo', 'Keywords', 'Int', 'Arm', 'Mod'].map(x => h('th', null, x)))),
      h('tbody', null, rows.length ? rows : h('tr', null, h('td', { colspan: 15, class: 'muted' }, 'No weapons installed')))),
    imp ? h('p', { class: 'fine improv' }, h('b', null, imp.name), ` hit ${signed(imp.hit)}, damage ${imp.dmg} ${imp.dtype}, Str ${imp.str}, heat ${imp.heat}. Hit includes the pilot's bonus where the weapon takes one. Damage types ${Object.entries(DTYPE).map(([k, v]) => `${k} ${v}`).join(', ')}. Int, Arm: the weapon module's integrity and armor. Mod: added to attacks that target a module.`) : null);
}

function moduleMod(data, part) {
  const mm = data.moduleMods;
  if (part.cat === 'melee') return part.largeMelee ? mm.meleeLarge : mm.melee;
  return mm.weapon[part.size] ?? 0;
}

function externalsSec(M) {
  // E1 to E6 from the engine (torso, arms, legs, head) for the d6 roll.
  const list = (M.externalsTable || []).map(e => ({ ...e.module, no: e.no }));
  return section(`Externals · roll ${M.externalsDie || 'd6'}`, 'sec-ext',
    h('table', { class: 'tbl mods-t' },
      h('thead', null, h('tr', null, ['#', 'Module', 'Int', 'Armor K/E/X', 'Mod', 'Damage', 'Overflow'].map(x => h('th', null, x)))),
      h('tbody', null, list.map((m, i) => h('tr', null,
        h('td', { class: 'no' }, m.no || `E${i + 1}`), h('td', { class: 'nm' }, m.name), h('td', { class: 'num' }, val(m.integrity)),
        h('td', { class: 'num' }, m.armor == null ? dash : armorText(m.armor)), h('td', { class: 'num' }, m.mod == null ? dash : signed(m.mod)),
        h('td', { class: 'write' }), h('td', { class: 'write' }))))));
}

function internalsSec(M) {
  const byUid = Object.fromEntries(M.modules.filter(m => m.uid != null).map(m => [m.uid, m]));
  return section(`Internals · roll ${M.internalsDie || 'd10'}`, 'sec-int',
    h('table', { class: 'tbl mods-t' },
      h('thead', null, h('tr', null, ['#', 'Module', 'Int', 'Armor', 'Mod', 'Damage', 'Overflow'].map(x => h('th', null, x)))),
      h('tbody', null, M.internalsTable.length ? M.internalsTable.map(r => {
        const m = byUid[r.uid] || {};
        return h('tr', { class: r.core ? 'core' : '' },
          h('td', { class: 'no' }, `${r.roll}`),
          h('td', { class: 'nm' }, r.name, r.core ? h('small', null, 'core') : m.name?.startsWith('Heat sink') ? h('small', null, 'optional') : null),
          h('td', { class: 'num' }, val(m.integrity)), h('td', { class: 'num' }, `${m.armor ?? 0}`),
          h('td', { class: 'num' }, m.mod == null ? 'no' : signed(m.mod)),
          h('td', { class: 'write' }), h('td', { class: 'write' }));
      }) : h('tr', null, h('td', { colspan: 7, class: 'muted' }, 'No internals')))),
    h('p', { class: 'fine' }, 'Re-roll a number with no module. Life support (Mod: no) is reached only by a torso Breach or Core hit.'));
}

function heatSec(data, M) {
  const bands = data.heatBands;
  const max = 30;
  const bandOf = n => [...bands].reverse().find(b => n >= b.from);
  return section('Heat', 'sec-heat',
    h('div', { class: 'heat-track' }, Array.from({ length: max }, (_, i) => {
      const n = i + 1, b = bandOf(n);
      return h('i', { class: [b ? `hb-${b.label.toLowerCase()}` : '', n === M.heatShed ? 'shed' : ''], title: b?.label }, n);
    })),
    h('p', { class: 'fine' },
      bands.map(b => `${b.label} ${b.from}+`).join(' · '),
      ` · sheds ${M.heatShed} per round · everything firing: ${M.heat} (${signed(M.heatNet)} after shedding)`));
}

function pipsSec(data, M) {
  const pa = M.pipsAlloc || {};
  const e = M.engine || {};
  const lines = [];
  lines.push(h('span', null, h('b', null, 'WEP'), ` ${typeof pa.WEP === 'number' ? pa.WEP : 0}: lasers fire at their pips, Reload weapons cut Reload`));
  lines.push(h('span', null, h('b', null, 'ENG'), ` ${pa.ENG || 0}: move +${e.hexes ?? 0}${e.dodge ? `, dodge +${e.dodge}` : ''}`));
  const sh = M.shield;
  lines.push(h('span', null, h('b', null, 'SHD'), ` ${pa.SHD || 0}: ${sh ? `threshold ${sh.threshold}` : 'no shield'}`));
  return section(`Power pips · ${M.pips} from the reactor`, 'sec-pips',
    h('div', { class: 'pip-row' }, Array.from({ length: M.pips || 0 }, (_, i) => {
      const w = typeof pa.WEP === 'number' ? pa.WEP : 0;
      const pool = i < w ? 'w' : i < w + (pa.ENG || 0) ? 'e' : i < w + (pa.ENG || 0) + (pa.SHD || 0) ? 's' : '';
      return h('i', { class: pool });
    }), h('span', { class: 'fine' }, `shift ${M.shift ?? 0} per round${M.reallocations ? `, ${M.reallocations} extra reallocation` : ''}`)),
    h('div', { class: 'pip-lines' }, lines));
}

function bandsSec(data) {
  const rows = data.critBands || [];
  const rng = b => (b.to == null ? `${b.from}+` : `${b.from}–${b.to}`);
  return section('Overflow past 0 integrity', 'sec-bands',
    h('table', { class: 'tbl bands' },
      h('thead', null, h('tr', null, ['Overflow', 'Minor', 'Major', 'Torso'].map(x => h('th', null, x)))),
      h('tbody', null, rows.map(b => h('tr', null,
        h('td', { class: 'num' }, rng(b)),
        h('td', { title: b.minorText || '' }, b.minor || dash),
        h('td', { title: b.majorText || '' }, b.major || dash),
        h('td', { title: b.torsoText || '' }, b.torso || dash))))),
    h('p', { class: 'fine' }, 'Minor: weapons, optional internals. Major: limbs, head, core internals. Overflow adds up per module; effects stack. Strained: a used module takes +1 DoS on the next hit. Major modules pass overflow past Destroyed to the parent (limb to torso).'));
}
