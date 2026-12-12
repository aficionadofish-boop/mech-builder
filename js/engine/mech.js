// Mech rules (building.md, rules.md): space, power, pips, cost, mounts, sizes, armor, integrity, shield, heat, legality.
import { issue } from './issues.js';
import { partStats, isWeapon, SIZE_INDEX, gradesFor } from './parts.js';
import { weaponName } from './names.js';

export const FRAME_NAMES = { light: 'Light', medium: 'Medium', heavy: 'Heavy' };
const SPECIES_LABEL = { symph: 'Symph', kayarian: 'Kayarian' };
const DMG_TYPES = ['K', 'E', 'X'];

export function defaultMech() {
  return { frame: null, bulkhead: 'standard', parts: [], budget: 'prebuilt', pips: null, nextUid: 1 };
}

// Which hardpoint kind a part needs: 'hand', 'gimbal' or null (no mount).
export function mountKind(part) {
  if (!isWeapon(part)) return null;
  if (part.mount === 'gimbal') return 'gimbal';
  if (part.mount === 'hand' || part.mount === 'claw') return 'hand';
  return null;
}

// Does the frame's weapon size limit apply to this part? (Melee weapons fit any frame, except Large ones.)
function sizeLimited(part) {
  if (part.cat === 'melee') return !!part.largeMelee;
  return part.cat === 'ranged' || part.cat === 'amp';
}

// WEP allocation: a number, or { uid: pips } per weapon.
function wepTotal(w) {
  if (w == null) return 0;
  if (typeof w === 'number') return w;
  return Object.values(w).reduce((a, b) => a + (Number(b) || 0), 0);
}

// ---------------------------------------------------------------- deriveMech

// pilot: the result of derivePilot() or null (enemy / pre-built mech with no pilot).
export function deriveMech(data, mechIn, pilot = null) {
  const M = { ...defaultMech(), ...(mechIn || {}) };
  const R = data.rules;
  const issues = [];
  const frame = M.frame ? data.frame[M.frame] || null : null;
  if (M.frame && !frame) issues.push(issue('FRAME_UNKNOWN', { id: M.frame }));
  let bulk = data.bulkhead[M.bulkhead || 'standard'];
  if (!bulk) { issues.push(issue('BULKHEAD_UNKNOWN', { id: M.bulkhead })); bulk = data.bulkhead.standard; }
  const fid = frame?.id || null;
  const species = pilot?.pilot?.species ?? null;
  const pilotMode = M.budget === 'pilot' && !!pilot?.species;
  const endurance = pilot?.flags?.endurance || 0;

  const r = {
    frame, bulk, items: [], issues, slots: [], noMount: [], modules: [], weapons: [], internalsTable: [], externalsTable: [], externalsDie: 'd6',
    capacity: 0, spaceUsed: 0, spaceLeft: 0,
    output: 0, pips: 0, shift: 0, reallocations: 0, draw: 0, drawAll: 0, powerLeft: 0, off: [],
    listCost: 0, freeValue: 0, cost: 0, budget: R.prebuiltBudget, budgetMode: pilotMode ? 'pilot' : 'prebuilt', creditsLeft: 0,
    heat: 0, heatBase: 0, heatMissiles: 0, heatTorpedoes: 0, heatLines: [], heatShed: frame?.heatShed ?? 0,
    integrity: null, armor: null, move: 0, moveBase: 0, dodge: 0, topSpeed: 0, charge: 0,
    pipsAlloc: null, shield: null, lock: 0, initiative: null, improvised: null, freeTurns: frame?.freeTurns ?? 0,
    pathParts: [], endurance, stabCandidates: [], stabUid: null, reinfTargets: []
  };
  if (!frame) issues.push(issue('NO_FRAME'));

  // ---- frame and bulkhead
  const stolenBulk = bulk.pathOnly;
  const pathStolen = !!pilot?.parts?.some(p => p.special === 'stolen-frame');
  if (frame) {
    r.capacity = frame.space + (bulk.space || 0);
    if (stolenBulk && bulk.frame && fid !== bulk.frame) issues.push(issue('STOLEN_FRAME_ONLY'));
    if (M.frameFree && !stolenBulk) issues.push(issue('STOLEN_FRAME_BULKHEAD'));
    const frameFree = pilotMode && (M.frameFree || stolenBulk) && pathStolen;
    if ((M.frameFree || stolenBulk) && pilotMode && !pathStolen) issues.push(issue('STOLEN_FRAME_NOT_ON_PATH'));
    r.frameFree = frameFree;
    r.listCost += frame.cost + (bulk.cost || 0);
    if (frameFree) r.freeValue += frame.cost + (bulk.cost || 0);
    const hands = [{ id: 'hand-L', kind: 'hand', label: 'Left hand' }, { id: 'hand-R', kind: 'hand', label: 'Right hand' }].slice(0, frame.hands ?? 2);
    const gimbals = Array.from({ length: frame.gimbal }, (_, i) => ({ id: `gimbal-${i + 1}`, kind: 'gimbal', label: `Gimbal ${i + 1}` }));
    r.slots = [...hands, ...gimbals].map(sl => ({ ...sl, uid: null }));
  }

  // ---- parts
  const addItemIssue = (item, code, params) => {
    const is = issue(code, { uid: item.uid, name: item.part?.name, ...params });
    item.issues.push(is);
    issues.push(is);
    return is;
  };
  const hasGroup = g => (M.parts || []).some(p => data.part[p.id]?.group === g);
  const hasTempo = hasGroup('tempo');
  // The Tempo cockpit has to be switched on for the amps to sing (building.md, Tempo cockpit).
  const tempoOn = (M.parts || []).some(p => data.part[p.id]?.group === 'tempo' && (p.on == null ? !data.part[p.id].defaultOff : !!p.on));
  const seen = new Map();
  for (const it of M.parts || []) {
    const part = data.part[it.id];
    if (!part) { issues.push(issue('PART_UNKNOWN', { id: it.id, uid: it.uid })); continue; }
    const grade = it.grade || part.fixedGrade || 'C';
    const opts = { torpedoes: it.torpedoes, cascade: it.cascade, dtype: it.dtype };
    const st = partStats(data, part, data.grades[grade] ? grade : 'C', fid, opts);
    const on = it.on == null ? !part.defaultOff : !!it.on;
    const item = { ...it, grade, part, st, on, issues: [], problems: [], warnings: [], slotId: null, stabilized: false, free: !!it.free };
    r.items.push(item);

    const grades = gradesFor(part);
    if (!grades.includes(grade)) addItemIssue(item, 'GRADE_NOT_AVAILABLE', { grade, grades });
    if (part.frames && frame && !part.frames.includes(fid)) {
      if (part.group === 'reactor' && part.id !== 'echobone') addItemIssue(item, 'REACTOR_SIZE', { frame: frame.name, want: data.part[frame.reactor]?.name || frame.reactor });
      else addItemIssue(item, 'FRAME_ONLY', { frames: part.frames.map(f => FRAME_NAMES[f]) });
    }
    if (part.species) {
      const label = part.species.map(s => SPECIES_LABEL[s] || s).join(' or ');
      if (!species) addItemIssue(item, 'SPECIES_UNSET', { species: label });
      else if (!part.species.includes(species)) {
        if (part.tempo) addItemIssue(item, 'TEMPO_NOT_SYMPH', {});
        else addItemIssue(item, 'SPECIES_ONLY', { species: label });
      }
    }
    if (part.needs === 'tempo' && !hasTempo) addItemIssue(item, 'NEEDS_TEMPO', {});
    if (part.unique) {
      if (seen.has(part.group)) addItemIssue(item, 'ONE_PER_MECH', { group: part.group });
      else seen.set(part.group, item);
    }
    if (part.cat === 'amp') {
      // Damage type and keywords, both picked at the mission briefing (building.md Symphony amps). The saved pick is the usual one.
      const AMP = data.amp;
      if (it.dtype == null) addItemIssue(item, 'AMP_TYPE_MISSING', {});
      else if (!AMP.dtypes.includes(it.dtype)) addItemIssue(item, 'AMP_TYPE_BAD', { dtype: it.dtype });
      const kws = Array.isArray(it.keywords) ? it.keywords : [];
      let slots = 0;
      const seenKw = new Set();
      for (const k of kws) {
        const def = AMP.keyword[k];
        if (!def) { addItemIssue(item, 'AMP_KEYWORD_UNKNOWN', { keyword: k }); continue; }
        if (seenKw.has(k)) { addItemIssue(item, 'AMP_KEYWORD_TWICE', { keyword: def.name }); continue; }
        seenKw.add(k);
        slots += def.slots;
        if (def.dtype && it.dtype !== def.dtype) addItemIssue(item, 'AMP_SCORCH_NOT_E', {});
      }
      if (slots > AMP.slots) addItemIssue(item, 'AMP_KEYWORDS_OVER', { used: slots, max: AMP.slots });
      else if (slots < AMP.slots) addItemIssue(item, 'AMP_KEYWORDS_OPEN', { open: AMP.slots - slots });
      item.ampKeywords = [...seenKw].map(k => AMP.keyword[k].name);
      if (hasTempo && !tempoOn) addItemIssue(item, 'AMP_SILENT', {});
      if (pilot?.flags?.noVoice) addItemIssue(item, 'AMP_NO_VOICE', {});
    }
    if (part.torpedo) {
      const n = it.torpedoes ?? part.torpedo.max;
      if (n < 0 || n > part.torpedo.max) addItemIssue(item, 'TORPEDO_COUNT', { max: part.torpedo.max, count: n });
      else if (n === 0) addItemIssue(item, 'TORPEDO_EMPTY', {});
      if (it.cascade) {
        if (!pilot?.flags?.cascade) addItemIssue(item, 'CASCADE_LOCKED', { unlock: 'Navy Deckhand and Sole Survivor' });
        if (it.cascade > n) addItemIssue(item, 'CASCADE_COUNT', { cascade: it.cascade, count: n });
      }
    }

    r.spaceUsed += st.space;
    r.drawAll += st.power;
    if (on) r.draw += st.power;
    r.listCost += st.cost;
  }
  const valid = item => !item.issues.some(i => i.level === 'error');

  // ---- core internals: reactor, distributor, sensors
  const reactor = r.items.find(i => i.part.group === 'reactor' && valid(i)) || null;
  if (reactor) { r.output = reactor.st.output; r.pips = reactor.st.pips; }
  const dist = r.items.find(i => i.part.group === 'distributor' && valid(i));
  if (dist) { r.shift = dist.st.shift; r.reallocations = dist.st.reallocations; }
  const sensors = r.items.find(i => i.part.group === 'sensors' && valid(i));
  r.lock = sensors ? sensors.st.lockRange : 0;
  if (frame) {
    const missing = [];
    const names = { reactor: 'a reactor', distributor: 'a power distributor', sensors: 'sensors', life: 'life support' };
    for (const g of R.coreGroups) if (!r.items.some(i => i.part.group === g && valid(i))) missing.push(names[g] || g);
    if (missing.length) issues.push(issue('CORE_MISSING', { missing }));
  }

  // ---- weapon sizes and the stabilizer
  if (frame) {
    const maxIdx = SIZE_INDEX[frame.maxWeapon];
    const stab = r.items.find(i => i.part.group === 'stabilizer' && valid(i));
    const steps = stab?.part.sizeSteps || 1;
    const candidates = [];
    for (const item of r.items) {
      if (!isWeapon(item.part) || !sizeLimited(item.part)) continue;
      const diff = SIZE_INDEX[item.part.size] - maxIdx;
      if (diff <= 0) continue;
      if (diff > steps) addItemIssue(item, 'SIZE_TOO_BIG', { size: item.part.size, frame: frame.name });
      else candidates.push(item);
    }
    const wanted = M.stabilizerTarget != null ? candidates.find(c => String(c.uid) === String(M.stabilizerTarget))
      : candidates.find(c => c.stabilized === true || M.parts.find(p => p.uid === c.uid)?.stabilized);
    if (M.stabilizerTarget != null && !wanted && stab) issues.push(issue('STABILIZER_TARGET_BAD', { target: M.stabilizerTarget }));
    r.stabCandidates = candidates.map(c => c.uid);
    if (stab) {
      const chosen = wanted || candidates[0] || null;
      r.stabUid = chosen?.uid ?? null;
      for (const c of candidates) {
        if (c === chosen) { c.stabilized = true; addItemIssue(c, 'STABILIZED', {}); }
        else addItemIssue(c, 'STABILIZER_TAKEN', { size: c.part.size, other: chosen.part.name });
      }
      if (!chosen) issues.push(issue('STABILIZER_UNUSED', { uid: stab.uid }));
    } else {
      for (const c of candidates) addItemIssue(c, 'SIZE_NEEDS_STABILIZER', { size: c.part.size, frame: frame.name, max: frame.maxWeapon });
    }
  }

  // ---- mounts: saved slots first, then the first free slot of the right kind
  if (frame) {
    const weapons = r.items.filter(i => isWeapon(i.part));
    for (const item of weapons) {
      const kind = mountKind(item.part);
      if (!kind || item.slot == null) continue;
      const saved = r.slots.find(sl => sl.id === item.slot && sl.kind === kind && !sl.uid);
      if (saved) { saved.uid = item.uid; saved.claw = item.part.mount === 'claw'; item.slotId = saved.id; }
    }
    for (const item of weapons) {
      const kind = mountKind(item.part);
      if (!kind) { r.noMount.push(item); continue; }
      if (item.slotId) continue;
      const free = r.slots.find(sl => sl.kind === kind && !sl.uid);
      if (free) {
        if (item.slot != null && item.slot !== free.id) addItemIssue(item, 'SLOT_MOVED', { from: item.slot, to: free.label });
        free.uid = item.uid; free.claw = item.part.mount === 'claw'; item.slotId = free.id;
      } else addItemIssue(item, kind === 'hand' ? 'NO_FREE_HAND' : 'NO_FREE_GIMBAL', { count: frame.gimbal });
    }
  }

  // ---- module reinforcements: +1 armor to one module each, one per module
  const reinfOn = new Map();   // target uid -> reinforcement item
  for (const item of r.items.filter(i => i.part.group === 'module-reinf')) {
    if (item.target == null) { addItemIssue(item, 'MODULE_REINF_NO_TARGET', {}); continue; }
    const tgt = item.target === 'head' ? r.items.find(i => i.part.group === 'sensors')
      : r.items.find(i => String(i.uid) === String(item.target));
    if (!tgt || tgt.part.group === 'module-reinf' || tgt.part.group === 'frame-reinf') { addItemIssue(item, 'MODULE_REINF_BAD_TARGET', { target: item.target }); continue; }
    if (reinfOn.has(tgt.uid)) { addItemIssue(item, 'MODULE_REINF_TWICE', { target: tgt.part.group === 'sensors' ? 'The head' : tgt.part.name }); continue; }
    reinfOn.set(tgt.uid, item);
    item.targetUid = tgt.uid;
  }
  // Modules a reinforcement can go on: the head, every weapon and every internal, life support included (rules.md §4), with who holds each.
  r.reinfTargets = r.items
    .filter(i => i.st.integrity != null && i.part.group !== 'module-reinf' && i.part.group !== 'frame-reinf')
    .map(i => ({ key: i.part.group === 'sensors' ? 'head' : i.uid, uid: i.uid, kind: i.part.group === 'sensors' ? 'head' : isWeapon(i.part) ? 'weapon' : 'internal', by: reinfOn.get(i.uid)?.uid ?? null }));

  // ---- power: over the output is allowed; list what gets switched off (last installed first, never core parts)
  r.powerLeft = r.output - r.draw;
  if (frame && !reactor) issues.push(issue('NO_OUTPUT'));
  if (reactor && r.draw > r.output) {
    let over = r.draw - r.output;
    const cands = [...r.items].reverse().filter(i => i.on && i.st.power > 0 && !R.coreGroups.includes(i.part.group));
    for (const c of cands) {
      if (over <= 0) break;
      c.wouldSwitchOff = true;
      r.off.push({ uid: c.uid, id: c.id, name: c.part.name, power: c.st.power });
      over -= c.st.power;
    }
    issues.push(issue('POWER_OVER', { draw: r.draw, output: r.output, over: r.draw - r.output, off: r.off.map(o => o.name) }));
  }

  // ---- pips (rules.md §6)
  const A = M.pips || {};
  const alloc = { WEP: A.WEP ?? 0, ENG: A.ENG ?? 0, SHD: A.SHD ?? 0 };
  const wep = wepTotal(alloc.WEP);
  r.pipsAlloc = { WEP: wep, ENG: alloc.ENG, SHD: alloc.SHD, wepBy: typeof alloc.WEP === 'object' ? { ...alloc.WEP } : null };
  const usedPips = wep + alloc.ENG + alloc.SHD;
  if (usedPips > r.pips) issues.push(issue('PIPS_OVER', { used: usedPips, max: r.pips, over: usedPips - r.pips }));
  if (typeof alloc.WEP === 'object' && alloc.WEP) {
    for (const [k, v] of Object.entries(alloc.WEP)) {
      const n = Number(v) || 0;
      const w = r.items.find(i => String(i.uid) === String(k) && isWeapon(i.part));
      if (!w) { if (n) issues.push(issue('PIPS_BAD_TARGET', { target: k })); continue; }
      if (!n) continue;
      // rules.md §6: a laser's damage = its pips (up to its max); each pip on a Reload weapon cuts Reload by 1.
      if (w.part.laser) { if (n > w.st.maxPips) addItemIssue(w, 'PIPS_OVER_WEAPON', { pips: n, max: w.st.maxPips }); }
      else if (w.part.reload) { if (n > w.part.reload) addItemIssue(w, 'PIPS_OVER_WEAPON', { pips: n, max: w.part.reload }); }
      else addItemIssue(w, 'PIPS_NOT_ALLOWED', {});   // only lasers and Reload weapons take WEP pips
    }
  }

  // ---- chassis: armor, integrity, move, dodge, shield, initiative
  if (frame) {
    const eng = R.engPips[fid];
    const engHexes = Math.floor(alloc.ENG / eng.pipsPerHex);
    const engDodge = alloc.ENG >= eng.dodgeAt ? R.engPips.dodgeMax : 0;
    if (eng.pipsPerHex > 1 && alloc.ENG % eng.pipsPerHex) issues.push(issue('PIPS_ODD', { pool: 'ENG' }));
    r.moveBase = frame.move + (bulk.move || 0);
    r.move = r.moveBase + engHexes;
    r.charge = r.move * R.chargeMultiplier;
    r.topSpeed = r.moveBase + Math.floor(r.pips / eng.pipsPerHex);
    r.dodge = frame.dodge + engDodge;
    r.engine = { hexes: engHexes, dodge: engDodge };

    const base = frame.armor + (bulk.armor || 0);
    r.armor = {};
    for (const t of DMG_TYPES) r.armor[t] = Math.max(0, base + (bulk.vs?.[t] || 0));

    const reinf = r.items.find(i => i.part.group === 'frame-reinf' && valid(i));
    const k = reinf ? reinf.part.integrityMult : 1;
    r.integrity = {
      torso: Math.ceil(frame.torso * k) + endurance,
      arm: Math.ceil(frame.arm * k) + endurance,
      leg: Math.ceil(frame.leg * k) + endurance
    };

    const sh = r.items.find(i => i.part.group === 'shield' && valid(i));
    if (sh) {
      const size = sh.part.variantByFrame ? data.part[sh.part.variantByFrame[fid]].size : sh.part.size;
      if (sh.part.prismatic) {
        r.shield = { size, prismatic: true, hp: sh.part.shieldHP?.[fid] ?? null, value: null, threshold: alloc.SHD + sh.st.threshold, uid: sh.uid };
      } else {
        const th = R.shieldThreshold[size];
        if (th.pipsPerPoint > 1 && alloc.SHD % th.pipsPerPoint) issues.push(issue('PIPS_ODD', { pool: 'SHD (Large shield)' }));
        r.shield = { size, value: sh.st.shieldValue, threshold: th.base + Math.floor(alloc.SHD / th.pipsPerPoint) + sh.st.threshold, uid: sh.uid };
      }
    }

    const imp = data.improvised;
    r.improvised = { name: imp.name, hit: imp.hit, dmg: imp.dmgByFrame[fid], dtype: imp.dtype, str: imp.str, heat: imp.heat };

    const lines = [];
    let mod = 0;
    if (pilot) {
      mod += pilot.level; lines.push(`${pilot.level} level`);
      mod += pilot.stats.reflex; lines.push(`${pilot.stats.reflex} Reflex`);
    }
    mod += frame.initiative; lines.push(`${frame.initiative} ${frame.name}`);
    if (sensors?.st.initiative) { mod += sensors.st.initiative; lines.push(`+${sensors.st.initiative} A sensors`); }
    if (pilot?.initiative?.brainStemLink) { mod += pilot.initiative.brainStemLink; lines.push(`+${pilot.initiative.brainStemLink} brain-stem link`); }
    r.initiative = { mod, lines, conditional: pilot?.initiative?.conditional || [] };
  }

  // ---- modules (sheet order) and the random internal table
  const modArmor = item => (item.st.armor || 0) + (reinfOn.has(item.uid) ? (reinfOn.get(item.uid).part.moduleArmor || 1) : 0);
  const mm = data.moduleMods;
  if (frame) {
    r.modules.push({ key: 'torso', name: 'Torso', integrity: r.integrity.torso, armor: { ...r.armor }, mod: mm.torso });
    for (const side of ['L', 'R']) r.modules.push({ key: `arm-${side}`, name: `Arm ${side}`, integrity: r.integrity.arm, armor: { ...r.armor }, mod: mm.arm });
    for (const side of ['L', 'R']) r.modules.push({ key: `leg-${side}`, name: `Leg ${side}`, integrity: r.integrity.leg, armor: { ...r.armor }, mod: mm.leg });
    let sinkNo = 0;
    const internals = [];
    for (const item of r.items) {
      const p = item.part;
      if (item.st.integrity == null) continue;
      const m = { key: `u${item.uid}`, uid: item.uid, name: p.name, integrity: item.st.integrity + endurance, armor: modArmor(item) };
      if (p.group === 'sensors') { m.name = 'Head (sensors)'; m.mod = mm.head; m.kind = 'head'; }
      else if (isWeapon(p)) { m.kind = 'weapon'; m.mod = p.cat === 'melee' ? (p.largeMelee ? mm.meleeLarge : mm.melee) : mm.weapon[p.size]; }
      else {
        m.kind = 'internal';
        m.core = R.coreGroups.includes(p.group);
        m.mod = p.group === 'reactor' ? item.st.hitMod : p.group === 'life' ? null : mm.internal;
        if (p.group === 'heat-sink') m.name = `Heat sink ${++sinkNo}`;
        internals.push(m);
      }
      item.module = m;
      r.modules.push(m);
    }
    const order = ['reactor', 'distributor', 'life'];
    const coreFirst = [...internals].sort((a, b) => {
      const ga = r.items.find(i => i.uid === a.uid).part.group, gb = r.items.find(i => i.uid === b.uid).part.group;
      const ia = order.indexOf(ga), ib = order.indexOf(gb);
      return (ia < 0 ? 9 : ia) - (ib < 0 ? 9 : ib);
    });
    r.internalsTable = coreFirst.map((m, i) => ({ roll: i + 1, name: m.name, uid: m.uid, core: m.core }));
    r.internalsDie = r.internalsTable.length > 10 ? 'd20' : 'd10';
    // Externals for the d6 roll, numbered E1 to E6 in sheet order: torso, arms, legs, head (weapons are W1 onward).
    const extOrder = ['torso', 'arm-L', 'arm-R', 'leg-L', 'leg-R'];
    const head = r.modules.find(m => m.kind === 'head');
    r.externalsTable = [...extOrder.map(k => r.modules.find(m => m.key === k)), head || { key: 'head', name: 'Head (no sensors)', integrity: null, armor: null, mod: mm.head, kind: 'head' }]
      .map((m, i) => ({ no: `E${i + 1}`, roll: i + 1, key: m.key, uid: m.uid ?? null, name: m.name, module: m }));
  }

  // ---- weapons (sheet lines): hit with the pilot bonus, damage, Strength after grade
  const reflex = pilot?.stats?.reflex ?? 0;
  const half = Math.ceil(reflex / 2);
  const bsl = !!pilot?.flags?.brainStemLink;
  const smartBonus = bsl ? ((pilot.dehum ?? 0) >= 8 ? reflex : half) : 0;
  const targeting = r.items.find(i => i.part.group === 'targeting' && valid(i));
  const refills = r.items.filter(i => i.part.group === 'ammo' && valid(i)).reduce((a, i) => a + (i.part.refills || 0), 0);
  for (const item of r.items.filter(i => isWeapon(i.part))) {
    const p = item.part, st = item.st;
    let bonus = 0, hitText = null;
    if (p.aim === 'fixed') bonus = half;
    else if (p.aim === 'gimbal' && p.smart) bonus = smartBonus;
    let hit = st.hit != null ? st.hit + bonus : null;
    if (p.grapple) { hit = (bsl ? reflex : half); hitText = null; }
    if (p.laser) hitText = 'auto (lock)';
    const wepPips = r.pipsAlloc.wepBy ? (Number(r.pipsAlloc.wepBy[item.uid]) || 0) : null;
    const w = {
      no: `W${r.weapons.length + 1}`,
      uid: item.uid, id: p.id, name: weaponName(data, p, { grade: item.grade }), type: p.name, grade: item.grade,
      size: p.size, cat: p.cat, aim: p.aim, mount: p.mount, slotId: item.slotId, stabilized: item.stabilized,
      hit, hitText, pilotBonus: p.grapple ? (bsl ? reflex : half) : bonus,
      hitLocked: targeting && p.aim === 'gimbal' && !p.laser && hit != null ? hit + (targeting.part.lockedGimbalHit || 1) : null,
      dmg: st.dmg, dtype: st.dtype, str: st.str, strText: p.strText || null, range: st.range,
      ammo: st.ammo, refills: st.ammo != null && !p.torpedo ? refills : 0,
      heat: st.heat, heatText: p.heatText || null, reload: p.reload ?? null, keywords: [...(p.keywords || []), ...(item.ampKeywords || [])],
      integrity: item.module?.integrity ?? null, armor: item.module?.armor ?? 0, maxPips: st.maxPips,
      wep: wepPips,
      // With WEP pips: the laser's damage this round and the Reload left after the cut (rules.md §6).
      dmgNow: p.laser ? Math.min(wepPips ?? 0, st.maxPips) : st.dmg,
      reloadNow: p.reload != null ? Math.max(0, p.reload - (wepPips ?? 0)) : null,
      silent: item.issues.some(i => i.code === 'AMP_SILENT' || i.code === 'AMP_NO_VOICE'),
      // Amps: the keywords are the usual pick, chosen again at each mission briefing.
      keywordsAtBriefing: p.cat === 'amp'
    };
    if (p.laser && w.wep === 0) issues.push(issue('LASER_NO_PIPS', { uid: item.uid, name: p.name }));
    r.weapons.push(w);
  }

  // ---- heat: one full round, every working weapon firing (estimate)
  let ampHeat = null;
  for (const item of r.items) {
    const p = item.part;
    if (!isWeapon(p) || !item.on || !valid(item)) continue;
    if (p.cat === 'amp') {
      if (item.issues.some(i => i.code === 'AMP_SILENT' || i.code === 'AMP_NO_VOICE')) continue;
      if (!ampHeat || item.st.heat > ampHeat.heat) ampHeat = { label: p.name, heat: item.st.heat, note: 'one amp sings per round' };
      continue;
    }
    if (p.salvo) {
      const h = (p.heatPer || 1) * p.salvo.max;
      r.heatMissiles += h;
      r.heatLines.push({ label: p.name, heat: h, note: `${p.salvo.max}-missile salvo`, kind: 'missiles' });
      continue;
    }
    if (p.torpedo) {
      if (!item.st.torpedoes) continue;   // an empty tube fires nothing
      r.heatTorpedoes += p.heatPer;
      r.heatLines.push({ label: p.name, heat: p.heatPer, note: 'one torpedo', kind: 'torpedoes' });
      continue;
    }
    if (p.laser) {
      const pips = r.pipsAlloc.wepBy ? Math.min(Number(r.pipsAlloc.wepBy[item.uid]) || 0, item.st.maxPips) : R.laserHeatEstimatePips;
      const h = pips ? pips * p.heatPerPip + p.heatBase : 0;
      r.heatBase += h;
      r.heatLines.push({ label: p.name, heat: h, note: `${pips} WEP pips + 1` });
      continue;
    }
    r.heatBase += item.st.heat || 0;
    r.heatLines.push({ label: p.name, heat: item.st.heat || 0, note: '' });
  }
  if (ampHeat) { r.heatBase += ampHeat.heat; r.heatLines.push(ampHeat); }
  r.heat = r.heatBase + r.heatMissiles + r.heatTorpedoes;
  r.heatNet = r.heat - r.heatShed;

  // ---- path parts (pilot budget): free, keep their grade, each used at most qty times (installed or sold)
  if (pilot && pilot.parts) {
    const soldCount = {};
    for (const s of pilot.sold || []) soldCount[s.key] = (soldCount[s.key] || 0) + 1;
    const installed = {};
    for (const item of r.items) {
      if (!item.free) continue;
      if (!pilotMode) { continue; }
      const pp = pilot.parts.find(p => p.key === item.src);
      if (!pp) { addItemIssue(item, 'PATH_PART_NOT_ON_PATH', { src: item.src }); item.free = false; continue; }
      if (pp.part !== item.id) {
        addItemIssue(item, 'PATH_PART_WRONG', { label: pp.src, want: pp.part ? data.part[pp.part]?.name : 'a choice not made yet' });
        item.free = false; continue;
      }
      if ((pp.grade || 'C') !== item.grade) addItemIssue(item, 'PATH_PART_GRADE', { want: pp.grade || 'C' });
      installed[pp.key] = (installed[pp.key] || 0) + 1;
      if (installed[pp.key] + (soldCount[pp.key] || 0) > pp.qty) {
        addItemIssue(item, 'PATH_PART_OVERUSED', { label: pp.label, qty: pp.qty, used: installed[pp.key] + (soldCount[pp.key] || 0) });
        item.free = false; continue;
      }
      // Free up to the part as the path hands it out (extras such as reverse cascade torpedoes are paid).
      const given = partStats(data, item.part, pp.grade || 'C', fid, { torpedoes: pp.torpedoes }).cost;
      r.freeValue += Math.min(item.st.cost, given);
    }
    if (!pilotMode && r.items.some(i => i.free)) issues.push(issue('PATH_PART_PREBUILT'));
    for (const pp of pilot.parts) {
      const usedN = pp.special === 'stolen-frame' ? (r.frameFree ? 1 : 0) : (installed[pp.key] || 0);
      const entry = { ...pp, installed: usedN, sold: soldCount[pp.key] || 0 };
      entry.remaining = Math.max(0, pp.qty - entry.installed - entry.sold);
      r.pathParts.push(entry);
      if (pilotMode && entry.remaining > 0 && (pp.part || pp.special === 'stolen-frame')) issues.push(issue('PATH_PART_UNUSED', { label: pp.label, src: pp.src }));
    }
  }

  // ---- money
  r.cost = r.listCost - r.freeValue;
  r.budget = pilotMode ? pilot.available : R.prebuiltBudget;
  r.creditsLeft = r.budget - r.cost;
  if (frame && r.cost > r.budget) issues.push(issue('BUDGET_OVER', { cost: r.cost, budget: r.budget, over: r.cost - r.budget }));

  // ---- space
  r.spaceLeft = r.capacity - r.spaceUsed;
  if (frame && r.spaceUsed > r.capacity) issues.push(issue('SPACE_OVER', { used: r.spaceUsed, max: r.capacity, over: r.spaceUsed - r.capacity }));

  for (const item of r.items) {
    item.problems = item.issues.filter(i => i.level === 'error').map(i => i.short);
    item.warnings = item.issues.filter(i => i.level !== 'error').map(i => i.short);
  }
  return r;
}

// ---------------------------------------------------------------- catalogue helpers

// The slot a new weapon should go to: the targeted hardpoint if legal, else the first free one of its kind.
export function pickSlot(report, part, target = null) {
  const kind = mountKind(part);
  if (!kind) return null;
  const t = report.slots.find(sl => sl.id === target && sl.kind === kind && !sl.uid);
  if (t) return t.id;
  return report.slots.find(sl => sl.kind === kind && !sl.uid)?.id ?? null;
}

// Could this part be added now? hard = rule breaks (block adding); soft = budget or power (allowed, shown).
export function checkAdd(data, mech, report, part, grade = 'C', pilot = null) {
  const fid = report.frame?.id || null;
  const st = partStats(data, part, grade, fid);
  if (!report.frame) return { hard: ['Pick a frame first'], soft: [], st };
  const uid = '__check';
  const test = { ...mech, parts: [...(mech.parts || []), { uid, id: part.id, grade, slot: pickSlot(report, part) }] };
  const r2 = deriveMech(data, test, pilot);
  const item = r2.items.find(i => i.uid === uid);
  const hard = item ? item.issues.filter(i => i.level === 'error' && !i.code.startsWith('PATH_PART')).map(i => i.short) : [];
  if (st.space > report.spaceLeft) hard.unshift(`${st.space - Math.max(0, report.spaceLeft)} space short`);
  const soft = [];
  if (st.cost > report.creditsLeft) {
    const over = st.cost - Math.max(0, report.creditsLeft);
    soft.push({ key: 'affordable', text: `${over} credit${over === 1 ? '' : 's'} over` });
  }
  const pw = part.defaultOff ? 0 : st.power;
  if (pw > 0 && pw > report.powerLeft) soft.push({ key: 'powered', text: `${pw - Math.max(0, report.powerLeft)} power over` });
  return { hard, soft, st };
}
