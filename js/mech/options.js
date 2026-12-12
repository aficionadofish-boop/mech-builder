// Per-part settings under each installed row: mount, module reinforcement target, stabilizer target,
// torpedo count and reverse cascade torpedoes, ammo reserve size, heat sink count, amp damage type and keywords,
// and the grade's effect for this part. Writes go to the build object (state.mech); the engine checks them.
import { h } from '../ui/dom.js';
import { update } from '../state.js';
import { keyRow, pickRow, ledKeys, drumStepper } from '../ui/controls.js';
import { weaponName } from '../names.js';

const SLOT_SHORT = { 'hand-L': 'L hand', 'hand-R': 'R hand' };
const slotShort = id => SLOT_SHORT[id] || id.replace('gimbal-', 'G');
const DTYPE_NAME = { K: 'Kinetic', E: 'Energy', X: 'Explosive' };

export const mutPart = (uid, fn) => update(s => { const p = s.mech.parts.find(x => x.uid === uid); if (p) fn(p, s); });

// Short label for a module (target pickers): HS 1, RC 2, Head ...
export function moduleLabels(report) {
  const count = {}, seen = {};
  for (const it of report.items) count[it.part.short] = (count[it.part.short] || 0) + 1;
  const out = {};
  for (const it of report.items) {
    const s = it.part.short || it.part.name;
    seen[s] = (seen[s] || 0) + 1;
    out[it.uid] = it.part.group === 'sensors' ? 'Head' : count[s] > 1 ? `${s} ${seen[s]}` : s;
  }
  return out;
}

// What the chosen grade does for this part, in a few words (A steps and B toughness).
export function gradeEffect(data, it) {
  const p = it.part, g = it.grade, st = it.st;
  if (g === 'C') return '';
  if (g === 'B') return `B: integrity ${st.integrity ?? '–'}, armor +1, space ${st.space}`;
  if (p.group === 'reactor') return `A: output ${st.output}, ${st.pips} pips, hit +${st.hitMod}`;
  if (p.group === 'distributor') return `A: shift ${st.shift}, second reallocation`;
  if (p.group === 'sensors') return `A: lock range ${st.lockRange}, initiative +${st.initiative}`;
  if (p.group === 'shield') return `A: threshold +${st.threshold}`;
  const ex = data.aStepWeapon[p.base || p.id];
  if (ex?.stat === 'hit') return `A: hit ${st.hit >= 0 ? '+' : ''}${st.hit}`;
  if (ex?.stat === 'maxPips') return `A: max ${st.maxPips} pips`;
  if (st.str != null) return `A: Strength ${st.str}`;
  return 'A';
}

// Settings for one installed part. ctx: { data, report, pilot (derived), mech (state), labels, actions }.
export function partOptions(it, ctx) {
  const { data, report, pilot, mech, labels, actions } = ctx;
  const p = it.part;
  const lines = [];
  const opt = (label, ...kids) => lines.push(h('div', { class: 'opt' }, h('span', { class: 'opt-k' }, label), ...kids));
  const note = text => lines.push(h('p', { class: 'opt-note' }, text));

  // Mount: the hardpoints of the right kind; a filled one swaps.
  const kind = p.mount === 'gimbal' ? 'gimbal' : (p.mount === 'hand' || p.mount === 'claw') ? 'hand' : null;
  if (kind && report.frame) {
    const slots = report.slots.filter(sl => sl.kind === kind);
    opt(p.mount === 'claw' ? 'Over' : 'Mount', keyRow({
      label: `${p.name} hardpoint`, value: it.slotId,
      options: slots.map(sl => {
        const occ = sl.uid && sl.uid !== it.uid ? report.items.find(i => i.uid === sl.uid) : null;
        return { value: sl.id, label: slotShort(sl.id), title: occ ? `${sl.label}: swap with ${weaponName(occ.part, occ.grade)}` : sl.label };
      }),
      onPick: v => actions.moveWeapon(it.uid, v)
    }));
  }

  // Module reinforcement: one module each (rules.md §4).
  if (p.group === 'module-reinf') {
    opt('On', pickRow({
      label: 'Reinforced module', value: it.targetUid != null ? (report.reinfTargets.find(t => t.uid === it.targetUid)?.key ?? null) : null, wrap: true, size: 'tiny',
      options: report.reinfTargets.map(t => {
        const holder = t.by != null && t.by !== it.uid;
        const tgt = report.items.find(i => i.uid === t.uid);
        return { id: t.key, label: labels[t.uid], disabled: holder, title: holder ? `${tgt.part.name}: already reinforced` : `+1 armor on ${t.kind === 'head' ? 'the head' : tgt.part.name}` };
      }),
      onPick: v => mutPart(it.uid, q => { q.target = v; })
    }));
    if (!report.reinfTargets.length) note('Nothing to reinforce yet: fit a weapon or an internal.');
  }

  // Weapon stabilizer: which oversized weapon it carries.
  if (p.group === 'stabilizer') {
    const cands = report.stabCandidates || [];
    if (cands.length) {
      opt('Carries', keyRow({
        label: 'Stabilized weapon', value: report.stabUid,
        options: cands.map(uid => { const w = report.items.find(i => i.uid === uid); return { value: uid, label: labels[uid], title: `${weaponName(w.part, w.grade)}, size ${w.part.size}` }; }),
        onPick: v => update(s => { s.mech.stabilizerTarget = v; })
      }));
    } else note(`Carries nothing: no weapon is one size over the ${report.frame?.name || 'frame'} limit.`);
  }

  // Torpedo tube: 0 to 2 torpedoes, some of them reverse cascade with the unlock.
  if (p.torpedo) {
    const n = it.torpedoes ?? p.torpedo.max;
    const cascade = it.cascade || 0;
    opt('Torpedoes', drumStepper({
      value: n, min: 0, max: p.torpedo.max, digits: 1, label: 'Torpedoes',
      upTitle: `Max ${p.torpedo.max} per tube`,
      onChange: v => mutPart(it.uid, q => { q.torpedoes = v; if ((q.cascade || 0) > v) q.cascade = v; })
    }), h('span', { class: 'opt-v' }, `${p.torpedo.per} cr each`));
    if (pilot?.flags?.cascade || cascade) {
      opt('Cascade', drumStepper({
        value: cascade, min: 0, max: n, digits: 1, label: 'Reverse cascade torpedoes',
        upTitle: n ? `At most ${n} (the torpedoes in the tube)` : 'Load a torpedo first',
        onChange: v => mutPart(it.uid, q => { q.cascade = v; })
      }), h('span', { class: 'opt-v' }, `${data.rules.cascadeTorpedoCost} cr each · ignores the shield's cut, always pops it`));
    }
  }

  // Ammo reserve: S or M (a path part keeps its size).
  if (p.group === 'ammo') {
    opt('Size', keyRow({
      label: 'Ammo reserve size', value: p.size,
      options: ['S', 'M'].map(sz => ({ value: sz, label: sz, disabled: it.free && sz !== p.size, title: it.free ? 'A path part keeps its size' : `${data.part['ammo-' + sz.toLowerCase()].effect}` })),
      onPick: v => mutPart(it.uid, q => { q.id = `ammo-${v.toLowerCase()}`; })
    }), h('span', { class: 'opt-v' }, `${p.refills} refill${p.refills === 1 ? '' : 's'} per ammo weapon`));
  }

  // Heat sinks: a count on the last one.
  if (p.group === 'heat-sink') {
    const sinks = report.items.filter(i => i.part.group === 'heat-sink');
    if (sinks[sinks.length - 1] === it) {
      opt('Count', drumStepper({
        value: sinks.length, min: 0, max: 20, digits: 2, label: 'Heat sinks',
        upTitle: `${data.part['heat-sink'].space} space, ${data.part['heat-sink'].cost} credits each`,
        onChange: v => actions.setHeatSinks(v)
      }), h('span', { class: 'opt-v' }, 'single use: sets heat to 0 in the Damage step; off until then'));
    }
  }

  // Symphony amp: damage type and two keyword slots, both picked at each mission briefing; the saved pick is the usual one.
  if (p.cat === 'amp') {
    const { dtypes: AMP_DTYPES, keywords: AMP_KEYWORDS, keyword: AMP_KEYWORD, slots: AMP_KEYWORD_SLOTS } = data.amp;
    const chosen = Array.isArray(it.keywords) ? it.keywords.filter(k => AMP_KEYWORD[k]) : [];
    const slots = chosen.reduce((a, k) => a + AMP_KEYWORD[k].slots, 0);
    opt('Type', keyRow({
      label: 'Amp damage type', value: it.dtype ?? null, allowNone: true,
      options: AMP_DTYPES.map(t => ({ value: t, label: t, title: `${DTYPE_NAME[t]}, picked at the mission briefing` })),
      onPick: v => mutPart(it.uid, q => {
        q.dtype = v;
        if (v !== 'E' && Array.isArray(q.keywords)) q.keywords = q.keywords.filter(k => !AMP_KEYWORD[k]?.dtype);
      })
    }), h('span', { class: 'opt-v' }, 'briefing, whole mission'));
    opt(`Keys ${slots}/${AMP_KEYWORD_SLOTS}`, ledKeys({
      label: 'Amp keywords (usual pick)', values: chosen,
      options: AMP_KEYWORDS.map(k => ({
        value: k.id, label: k.name, title: k.text,
        disabled: slots + k.slots > AMP_KEYWORD_SLOTS || (k.dtype && it.dtype !== k.dtype)
      })),
      onToggle: (k, on) => mutPart(it.uid, q => {
        const list = Array.isArray(q.keywords) ? q.keywords.filter(x => x !== k) : [];
        q.keywords = on ? [...list, k] : list;
      })
    }));
    note('Song: ignores every shield. One voice: one amp sings per round. Amps M and L fire at −2 while engaged unless Brawler. Keywords are picked at each mission briefing, like the damage type; the builder keeps your usual pick.');
  }

  if (p.tempo && pilot?.species && !pilot.flags?.symph) note('Does nothing for a pilot who isn\'t a Symph.');
  if (p.prismatic && report.shield?.prismatic) note(`Shield HP ${report.shield.hp} instead of a value; down for the fight at 0. Threshold = SHD pips.`);
  if (p.heirloom && p.base === 'bolt-gun') note('Divine: hits phased, spectral or otherwise untouchable creatures in melee range, and can charge them.');

  const ge = gradeEffect(data, it);
  if (ge) lines.push(h('p', { class: 'opt-grade' }, ge));
  if (!lines.length) return null;
  return h('div', { class: 'm-opts' }, lines);
}
