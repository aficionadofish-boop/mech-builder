// Desk panels for what changes in play: Willpower (spent, burned), Dehumanized marks, XP and level-ups.
import { h } from '../ui/dom.js';
import { drumStepper, pickRow, ledKey, led } from '../ui/controls.js';
import { STAT_IDS } from '../engine/pilot.js';
import { panel, faults, reasons, dhLeds, signedNum } from './deskkit.js';
import { subKeys } from './intake.js';

// ---------------------------------------------------------------- Willpower and marks

export function willCard(ctx) {
  const { data, t, pilot } = ctx;
  const W = t.willpower;
  const card = panel('Willpower', { aside: `pool ${W.pool} / ${W.max}` });

  // One lamp per point of the stat: ready (green), spent (amber), burned for good (red, crossed).
  const lamps = h('div', { class: 'will-lamps', role: 'img', 'aria-label': `Willpower ${W.pool} ready, ${W.spent} spent, ${W.burned} burned` });
  for (let i = 1; i <= Math.max(W.stat, 1); i++) {
    const state = W.stat === 0 ? 'none' : i > W.stat - Math.min(W.burned, W.stat) ? 'burned' : i > W.max - W.spent ? 'spent' : 'ready';
    lamps.append(h('span', { class: ['will-lamp', state] }));
  }
  card.append(h('div', { class: 'will-top' }, lamps,
    h('div', { class: 'will-legend' },
      h('span', null, led(true, 'green'), ' ready'), h('span', null, led(true, 'amber'), ' spent'), h('span', null, led(true, 'red'), ' burned'))));

  const burnW = ctx.what(p => { p.burned = (p.burned || 0) + 1; });
  const conv = W.burnedConversion > 0;
  const unburnW = W.burnedOther > 0 ? ctx.what(p => { p.burned = Math.max(0, (p.burned || 0) - 1); }) : null;
  card.append(h('div', { class: 'ctl-grid' },
    h('span', { class: 'ctl-label' }, 'Spent'),
    drumStepper({
      value: W.spent, max: W.max, label: 'Willpower spent', digits: 1,
      upTitle: W.spent >= W.max ? 'The pool is empty.' : 'Spend 1: reroll one of your own rolls.', downTitle: 'Refresh 1 (points refresh between missions).',
      onChange: v => ctx.set(p => { p.spent = Math.max(0, v); })
    }),
    h('span', { class: 'ctl-note' }, `${W.spends === 2 ? 'Two spends per fight, the first free' : 'One spend per fight'}; outside fights once per scene.${W.allyReroll ? ' The reroll can go to an ally.' : ''}`),
    h('span', { class: 'ctl-label' }, 'Burned'),
    drumStepper({
      value: W.burnedOther, max: Math.max(0, W.stat - W.burnedConversion), label: 'Willpower burned (besides the conversion)', digits: 1, tone: 'red',
      upTitle: burnW.errors.length ? reasons(burnW) : `Burn 1 to survive: max HP ${signedNum(burnW.delta.hp)}, Dehumanized ${signedNum(burnW.delta.dehum)}.`,
      downTitle: unburnW?.warns.length ? reasons(unburnW) : 'Take back a burn (a correction, not a rule).',
      onChange: v => ctx.set(p => { p.burned = Math.max(0, v); })
    }),
    h('span', { class: 'ctl-note' }, W.stat === 0 ? 'No Willpower to burn.'
      : `Next burn: max HP ${signedNum(burnW.delta.hp)}, Dehumanized ${signedNum(burnW.delta.dehum)}.${conv ? ` The full conversion burns ${W.burnedConversion} more on top (counted here: ${W.burned} burned in all).` : ''}${t.traits.some(x => x.id === 'fortune') ? ' Fortune: roll d10, 1–4 keeps the point.' : ''}`)
  ));

  // Dehumanized and marks
  const fixed = t.species?.dehumFixed != null;
  const markW = ctx.what(p => { p.marks = (p.marks || 0) + 1; });
  card.append(h('div', { class: 'dh-block' },
    h('div', { class: 'dh-head' }, h('span', { class: 'ctl-label' }, 'Dehumanized'), h('b', { class: 'dh-num' }, t.dehum ?? '–'), h('span', { class: 'ctl-note' }, t.dehumBand ? t.dehumBand.label : '')),
    dhLeds(data, t.dehum),
    h('p', { class: 'ctl-note' }, t.dehumLines.join(' ')),
    h('div', { class: 'ctl-grid' },
      h('span', { class: 'ctl-label' }, 'Marks'),
      drumStepper({
        value: pilot.marks || 0, max: 10, label: 'Dehumanized marks', digits: 2, tone: 'red',
        upTitle: fixed ? `${t.species.name}: fixed at ${t.species.dehumFixed}, marks change nothing.` : `+1 mark: Dehumanized ${signedNum(markW.delta.dehum)}.`,
        onChange: v => ctx.set(p => { p.marks = Math.max(0, v); })
      }),
      h('span', { class: 'ctl-note' }, fixed ? `Fixed at ${t.species.dehumFixed}: marks, implants and the path never change it.`
        : 'Deeds: an atrocity, killing an ejected or surrendered pilot, trampling one, ejecting by choice, your mech wrecked while linked. At most +1 per scene.'))
  ));
  card.append(faults(ctx.issues('will')));
  return card;
}

// ---------------------------------------------------------------- XP and level-ups

const MISSION_LABEL = m => (m.bonus ? 'Roleplay' : ['', 'Short', 'Medium', 'Long'][m.length] || m.name);

export function levelCard(ctx) {
  const { data, t, pilot } = ctx;
  const X = t.xp, R = data.rules;
  const xp = pilot.xp || 0;
  const card = panel('Level and XP', { aside: `level ${t.level}` });

  const lamps = h('div', { class: 'level-lamps' }, Array.from({ length: R.levelMax }, (_, i) =>
    h('span', { class: ['level-lamp', i < t.level ? 'on' : ''] }, String(i + 1))));
  const need = X.needForLevel ?? 0, next = X.nextLevelAt;
  const segN = next != null ? next - need : 0;
  const lit = Math.max(0, Math.min(segN, xp - need));
  const bar = h('div', { class: 'xp-bar', role: 'img', 'aria-label': `${lit} of ${segN} XP toward the next level` },
    Array.from({ length: segN }, (_, i) => h('span', { class: ['xp-seg', i < lit ? 'on' : ''] })));

  card.append(h('div', { class: 'xp-top' },
    h('div', { class: 'xp-readout' }, h('span', { class: 'ctl-label' }, 'XP'),
      drumStepper({ value: xp, max: 999, digits: 3, label: 'XP', onChange: v => ctx.set(p => { p.xp = Math.max(0, v); }) })),
    lamps));
  card.append(h('div', { class: 'mission-keys' }, data.xp.missions.map(m =>
    h('button', { type: 'button', class: 'push small', title: m.name, onclick: () => ctx.set(p => { p.xp = (p.xp || 0) + m.xp; }) }, `+${m.xp} ${MISSION_LABEL(m)}`))));
  card.append(bar, h('p', { class: 'ctl-note' }, next != null
    ? (xp >= next ? `Enough XP for level ${t.level + 1}.` : `${X.toNext} XP to level ${t.level + 1} (${next} in total). XP above it carries over.`)
    : `Level ${R.levelMax} is the top.`));

  const canLevel = next != null && xp >= next && t.level < R.levelMax;
  card.append(h('button', {
    type: 'button', class: ['push', 'amber', 'level-btn'], disabled: canLevel ? null : true,
    title: canLevel ? `+1 stat dot (max ${R.statMax}) and one trait from the level ${t.level + 1} list.` : (next == null ? 'Top level reached.' : `${X.toNext} XP to go.`),
    onclick: () => ctx.set(p => { p.levelUps = [...(p.levelUps || []), { stat: null, trait: null }]; })
  }, led(canLevel, 'green'), `Level up to ${Math.min(t.level + 1, R.levelMax)}`));

  (pilot.levelUps || []).forEach((lu, n) => card.append(levelBlock(ctx, lu, n, n === pilot.levelUps.length - 1)));
  card.append(faults(ctx.issues('level')));
  return card;
}

function levelBlock(ctx, lu, n, last) {
  const { data, t } = ctx;
  const lv = n + 2;
  const setLu = patch => p => { p.levelUps = [...p.levelUps]; p.levelUps[n] = { ...p.levelUps[n], ...patch }; };
  const block = h('div', { class: 'lv-block' },
    h('div', { class: 'lv-head' }, h('b', null, `Level ${lv}`),
      last ? h('button', { type: 'button', class: 'push red small', title: 'Take this level-up back.', onclick: () => ctx.set(p => { p.levelUps = p.levelUps.slice(0, -1); }) }, 'Undo') : null));

  block.append(h('div', { class: 'lv-row' }, h('span', { class: 'ctl-label' }, '+1 dot'),
    pickRow({
      size: 'small', label: `Level ${lv} stat dot`, value: lu.stat,
      options: STAT_IDS.map(id => {
        const w = lu.stat === id ? null : ctx.what(setLu({ stat: id }));
        return { id, label: data.chart.stats.find(s => s.id === id).name, disabled: !!w?.errors.length, title: w ? reasons(w) : '' };
      }),
      onPick: v => ctx.set(setLu({ stat: v }))
    })));

  const list = data.traits.levels[String(lv)] || [];
  if (!list.length) {
    block.append(h('div', { class: 'next-release' }, h('span', { class: 'stencil' }, 'Next release'), h('span', null, `The level ${lv} trait list isn't written yet. The stat dot counts now.`)));
    return block;
  }
  block.append(h('div', { class: 'chips small lv-traits' }, list.map(def => {
    const on = lu.trait === def.id;
    const w = on ? null : ctx.what(setLu({ trait: def.id, choice: null, sub: null }));
    return ledKey({
      on, label: def.name, disabled: !!w?.errors.length, title: w && (w.errors.length || w.warns.length) ? reasons(w) : def.text,
      badge: w?.warns.some(i => i.code === 'UNIQUE_DUPLICATE') ? 'taken' : null,
      onClick: () => ctx.set(setLu({ trait: def.id, choice: null, sub: null }))
    });
  })));
  const def = list.find(d => d.id === lu.trait);
  if (def) block.append(h('p', { class: 'lv-text' }, def.text));
  if (def?.choice === 'generic') {
    block.append(h('div', { class: 'chips small' }, Object.entries(data.traits.generic).map(([gid, g]) => {
      const on = lu.choice === gid;
      const w = on ? null : ctx.what(setLu({ choice: gid, sub: null }));
      return ledKey({ on, label: g.name, disabled: !!w?.errors.length, title: w?.errors.length ? reasons(w) : g.text, onClick: () => ctx.set(setLu({ choice: gid, sub: null })) });
    })));
    const tr = t.traits.find(x => x.key === `level${lv}:${lu.choice}`);
    if (tr?.subOptions) block.append(subKeys(ctx, tr));
    if (lu.choice) block.append(h('p', { class: 'lv-text' }, data.traits.generic[lu.choice].text));
  }
  return block;
}

