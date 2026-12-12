// Pilot rules: backstory path (origins.md), stats, credits, HP, Dehumanized, traits, implants, gear, level (pilots.md, traits.md, implants.md).
import { issue } from './issues.js';
import { listPrice } from './parts.js';

export const STAT_IDS = ['fellowship', 'reflex', 'willpower'];
export const PATH_ROWS = 4;   // rows 2..5 (path index 0..3)

const halfUp = n => Math.ceil(n / 2);

export function defaultPilot() {
  return {
    name: '', callsign: '', player: '', notes: '',
    species: null, path: [null, null, null, null], dots: {}, specialty: null, armor: 'medium',
    choices: {}, hatred: {}, giveUp: {}, xp: 0, levelUps: [], implants: [], gear: { weapons: [], items: [] },
    vials: 0, marks: 0, burned: 0, spent: 0, sold: [], plugged: null
  };
}

// Implant packages (implants.md, Packages): fitting fees as a set. `burn`: the transplant burn of a full conversion
// (the engine counts it on its own, see derivePilot). `choice`: The Priest's one mechadendrite of the player's choice (free).
export const MECHADENDRITE_IDS = ['mechadendrite-medical', 'mechadendrite-industrial', 'mechadendrite-manipulator'];
export const IMPLANT_PACKAGES = [
  {
    id: 'psycho', name: 'The Psycho', src: 'implants.md:76', burn: 1,
    implants: ['full-conversion', 'extra-heart', 'extra-heart', 'titanium-skeleton', 'enhanced-muscles', 'sensory-shield-overhaul',
      'pneumatic-fists', 'heat-sight', 'mobility-hooks', 'calorie-storage', 'kill-counter']
  },
  { id: 'priest', name: 'The Priest', src: 'implants.md:81', burn: 0, implants: ['mechadendrite-port', 'machine-link', 'night-vision-eyes', 'secondary-computer'],
    choice: { label: 'mechadendrite', options: MECHADENDRITE_IDS } }
];

// Implants that can be fitted more than once: prosthetics (two hands, two eyes) and extra hearts (implants.md: each adds one use).
export function implantRepeatable(def) { return !!def && (def.kind === 'prosthetic' || def.id === 'extra-heart'); }

// Adds a package's implants that the pilot lacks (counting repeats) to a mutable pilot. The conversion's Willpower burn
// is counted by derivePilot, so `burned` stays as it is. `choice`: The Priest's mechadendrite (default: the first option);
// it is added unless the pilot owns it already, and it becomes the plugged-in one.
export function applyPackage(data, pilot, pkgId, choice = null) {
  const pkg = IMPLANT_PACKAGES.find(p => p.id === pkgId);
  if (!pkg) return pilot;
  pilot.implants = [...(pilot.implants || [])];
  const have = {};
  for (const x of pilot.implants) { const id = typeof x === 'string' ? x : x.id; have[id] = (have[id] || 0) + 1; }
  const want = {};
  for (const id of pkg.implants) want[id] = (want[id] || 0) + 1;
  if (pkg.choice) {
    const pick = pkg.choice.options.includes(choice) ? choice : pkg.choice.options[0];
    want[pick] = Math.max(want[pick] || 0, 1);
    pilot.plugged = pick;
  }
  for (const [id, n] of Object.entries(want)) for (let k = have[id] || 0; k < n; k++) pilot.implants.push(id);
  return pilot;
}

// Effects that switch on at Dehumanized 5+ and 8+ (pilots.md, Implants table): the brain-stem link and the Machine link (works as one).
export function implantTiers(data, def) {
  if (!def?.brainStemLink) return [];
  const B = data.rules.brainStemLink;
  return [
    { at: 5, text: `+${B.initiativeAt5} initiative (instead of +${B.initiative})` },
    { at: 8, text: `Smart weapons add ${B.smartAt8} Reflex (instead of ${B.smart})` }
  ];
}

// Options for a generic trait that has a limit per terrain or per species (Learned Survivor, Linguist).
export function genericSubOptions(data, def, speciesId) {
  if (!def?.limitPer) return null;
  if (def.limitPer === 'terrain') return data.chart.specialties.terrain;
  if (def.limitPer === 'species') {
    // Symphs are human: one language. The pilot's own language doesn't count.
    const own = speciesId === 'symph' ? 'human' : speciesId;
    return data.chart.species.map(s => s.id).filter(id => id !== 'symph' && id !== own);
  }
  return null;
}

export function genericSubName(data, def, sub) {
  if (!sub) return '';
  if (def?.limitPer === 'terrain') return data.chart.specialties.names[sub] || sub;
  if (def?.limitPer === 'species') return data.species[sub]?.name || sub;
  return sub;
}

// What a change would do: derives the pilot before and after `mutate(copy)`. Returns the issues the change adds
// (errors and warnings separately) and removes, and the change in the main numbers. The UI uses it for legality
// badges and previews, so it never computes a rule itself.
export function whatIf(data, pilot, mutate, opts = {}, before = null) {
  const b = before || derivePilot(data, pilot, opts);
  const next = structuredClone({ ...defaultPilot(), ...(pilot || {}) });
  mutate(next);
  const a = derivePilot(data, next, opts);
  const sig = i => `${i.code}|${i.text}`;
  const had = new Set(b.issues.map(sig));
  const has = new Set(a.issues.map(sig));
  const added = a.issues.filter(i => !had.has(sig(i)));
  const removed = b.issues.filter(i => !has.has(sig(i)));
  const d = (x, y) => (x == null || y == null ? null : y - x);
  return {
    before: b, after: a, pilot: next, added, removed,
    errors: added.filter(i => i.level === 'error'),
    warns: added.filter(i => i.level === 'warn'),
    delta: {
      credits: d(b.credits, a.credits), available: d(b.available, a.available), dehum: d(b.dehum, a.dehum),
      hp: d(b.hp, a.hp), move: d(b.move, a.move), dodge: d(b.dodge, a.dodge), willpower: d(b.willpower.max, a.willpower.max),
      implants: d(b.spend.implants, a.spend.implants), gear: d(b.spend.gear, a.spend.gear), level: d(b.level, a.level)
    }
  };
}

// Sale status of every path part: units installed in the mech (free, from that key), sold, spare; value at half price.
// mechParts: the mech's parts list (state), frameId: its frame (sizes Sole Survivor's reactor).
export function pathPartSales(data, t, mechParts = [], frameId = null) {
  const R = data.rules;
  const soldN = {};
  for (const k of t.pilot.sold || []) soldN[k] = (soldN[k] || 0) + 1;
  return t.parts.map(pp => {
    const installed = pp.special === 'stolen-frame' ? 0 : (mechParts || []).filter(m => m.free && m.src === pp.key).length;
    const sold = soldN[pp.key] || 0;
    const out = { key: pp.key, label: pp.label, src: pp.src, qty: pp.qty, installed, sold, spare: Math.max(0, pp.qty - installed - sold), value: null, sellable: true, reason: '' };
    if (pp.special === 'stolen-frame') { out.sellable = false; out.reason = issue('SOLD_NOT_SELLABLE', { label: pp.label }).text; }
    else if (pp.heirloom) { out.sellable = false; out.reason = issue('SOLD_HEIRLOOM', { label: pp.label }).text; }
    else if (pp.special === 'reactor-by-frame' && !pp.part) { out.sellable = false; out.reason = issue('SOLD_NEEDS_FRAME', { label: pp.label }).text; }
    else if (!pp.part) { out.sellable = false; out.reason = issue('SOLD_NEEDS_CHOICE', { label: pp.label }).text; }
    else out.value = Math.ceil(listPrice(data, pp.part, pp.grade, frameId, { torpedoes: pp.torpedoes }) * R.saleFraction);
    return out;
  });
}

export function cellOf(data, rowIdx, col) {
  return data.chart.rows[rowIdx]?.cells.find(c => c.col === col) || null;
}

// Can the pilot pick column `col` in path row index i (0 = Row 2)? Returns { ok, reason }.
export function pathLegality(data, pilot, i, col) {
  if (!pilot.species) return { ok: false, reason: 'Pick a species in Row 1 first.' };
  if (!cellOf(data, i, col)) return { ok: false, reason: `Row ${i + 2} has no column ${col}.` };
  if (i === 0) return { ok: true };
  const prev = pilot.path[i - 1];
  if (prev == null) return { ok: false, reason: `Pick Row ${i + 1} first.` };
  if (Math.abs(col - prev) <= 1) return { ok: true };
  const lo = Math.max(1, prev - 1), hi = Math.min(6, prev + 1);
  return { ok: false, reason: `Too far from ${cellOf(data, i - 1, prev).name}: Row ${i + 2} must be column ${lo}–${hi}.` };
}

// Columns open in path row index i.
export function legalColumns(data, pilot, i) {
  return data.chart.rows[i].cells.map(c => c.col).filter(col => pathLegality(data, pilot, i, col).ok);
}

// Next row index to pick (0..3), -1 when complete, -2 without a species.
export function nextRow(pilot) {
  if (!pilot.species) return -2;
  return pilot.path.findIndex(c => c == null);
}

// The path after picking (i, col): later rows are cleared; picking the current pick again un-picks it.
export function withPick(path, i, col) {
  const out = [...path];
  if (out[i] === col) { for (let k = i; k < PATH_ROWS; k++) out[k] = null; return out; }
  out[i] = col;
  for (let k = i + 1; k < PATH_ROWS; k++) out[k] = null;
  return out;
}

function unlockId(text) { return /cascade/i.test(text) ? 'cascade' : text.toLowerCase().replace(/[^a-z0-9]+/g, '-'); }

// ---------------------------------------------------------------- derivePilot

// opts.frame: the mech's frame id (sizes the Sole Survivor reactor and prices sold frame-class parts).
export function derivePilot(data, pilotIn, opts = {}) {
  const P = { ...defaultPilot(), ...(pilotIn || {}) };
  for (const k of ['dots', 'choices', 'hatred', 'giveUp']) P[k] = P[k] || {};
  P.gear = { weapons: [], items: [], ...(P.gear || {}) };
  const R = data.rules;
  const issues = [];
  const frameId = opts.frame || null;
  const sp = P.species ? data.species[P.species] || null : null;
  if (!P.species) issues.push(issue('SPECIES_MISSING'));
  else if (!sp) issues.push(issue('SPECIES_UNKNOWN', { id: P.species }));

  const t = {
    pilot: P, species: sp, cells: [], dotSources: [],
    stats: { fellowship: 0, reflex: 0, willpower: 0 }, statsCreation: null,
    credits: data.chart.baseCredits, creditLines: [{ label: 'Base', amount: data.chart.baseCredits }],
    dehumPath: 0, dehum: null, dehumLines: [], dehumBand: null, fellowshipPenalty: 0,
    parts: [], traits: [], unlocks: [], specialty: null, specialtyPick: null,
    hp: 0, hpLines: [], armor: null, dodge: 0, move: 0, moveLines: [],
    level: 1, xp: null, willpower: null, initiative: null, implants: [], gear: null,
    spend: { vials: 0, implants: 0, gear: 0, total: 0 }, sold: [], available: 0,
    flags: {}, issues, done: false
  };

  // ---- path
  const path = (P.path || []).slice(0, PATH_ROWS);
  while (path.length < PATH_ROWS) path.push(null);
  const lastPicked = path.reduce((a, c, i) => (c != null ? i : a), -1);
  for (let i = 0; i < PATH_ROWS; i++) {
    const col = path[i];
    if (col == null) {
      if (i < lastPicked) issues.push(issue('PATH_GAP', { row: i + 3 }));
      continue;
    }
    const cell = cellOf(data, i, col);
    if (!cell) { issues.push(issue('PATH_COLUMN_UNKNOWN', { row: i + 2, col })); path[i] = null; continue; }
    const prev = i > 0 ? path[i - 1] : null;
    if (i > 0 && prev != null && Math.abs(col - prev) > 1) {
      issues.push(issue('PATH_ILLEGAL', { row: i + 2, name: cell.name, prev: cellOf(data, i - 1, prev).name, lo: Math.max(1, prev - 1), hi: Math.min(6, prev + 1) }));
    }
  }
  const firstEmpty = path.findIndex(c => c == null);
  if (sp && firstEmpty >= 0) issues.push(issue('PATH_INCOMPLETE', { row: firstEmpty + 2 }));

  // ---- Hatred: give up one earlier pick (traits.md)
  // Later rows first: a Hatred whose own pick is given up by a later Hatred loses its give-up too (it's one of that pick's upsides).
  const givenUp = new Set();
  const giveUpBy = {};   // source row -> row it gives up
  const giveUps = Object.entries(P.giveUp).filter(([, r]) => r != null)
    .map(([k, r]) => [Number(String(k).replace(/^r/, '')), Number(r)]).sort((a, b) => b[0] - a[0]);
  for (const [srcRow, rowN] of giveUps) {
    const srcCell = path[srcRow - 2] != null ? cellOf(data, srcRow - 2, path[srcRow - 2]) : null;
    const hasHatred = srcCell?.traits?.includes('hatred');
    if (!hasHatred || rowN < 2 || rowN >= srcRow || path[rowN - 2] == null) {
      issues.push(issue('GIVE_UP_INVALID', { src: srcCell ? `${srcCell.name} (Row ${srcRow})` : `Row ${srcRow}`, row: rowN, maxRow: srcRow - 1, area: 'traits' }));
      continue;
    }
    if (givenUp.has(srcRow)) { issues.push(issue('GIVE_UP_LAPSED', { row: srcRow, name: srcCell.name, area: 'traits' })); continue; }
    if (givenUp.has(rowN)) { issues.push(issue('GIVE_UP_TWICE', { row: rowN, area: 'traits' })); continue; }
    givenUp.add(rowN);
    giveUpBy[srcRow] = rowN;
  }

  // ---- dots, credits, Dehumanized, parts, traits
  const addDot = (key, label, options) => {
    if (!options || !options.length) return;
    const want = P.dots[key];
    if (want != null && !options.includes(want)) issues.push(issue('DOT_INVALID', { label, options, chosen: want }));
    const chosen = options.includes(want) ? want : options[0];
    t.dotSources.push({ key, label, options, chosen });
    t.stats[chosen] += 1;
  };
  const addPart = (p, key, srcLabel) => {
    const out = { key, src: srcLabel, label: p.label, qty: p.qty || 1, grade: p.grade || 'C' };
    if (p.part) out.part = p.part;
    if (p.torpedoes != null) out.torpedoes = p.torpedoes;
    if (p.special) out.special = p.special;
    if (p.choice || p.choiceRule) {
      out.choiceKey = `${key}:part`;
      out.options = p.choice || null;
      out.choiceRule = p.choiceRule || null;
      const v = P.choices[out.choiceKey];
      if (v != null && out.options && !out.options.includes(v)) issues.push(issue('CHOICE_INVALID', { label: `${srcLabel}: ${p.label}`, value: v, area: 'parts', key: out.choiceKey }));
      out.part = v != null && (!out.options || out.options.includes(v)) ? v : null;
      if (!out.part) issues.push(issue('CHOICE_MISSING', { label: `${srcLabel}: ${p.label}`, area: 'parts', key: out.choiceKey }));
    }
    if (p.special === 'reactor-by-frame') out.part = frameId ? data.frame[frameId]?.reactor : null;
    t.parts.push(out);
  };
  // Generic traits are counted per id, or per id and terrain / species for Learned Survivor and Linguist.
  const genericCount = {};
  const countGeneric = (id, sub, label, subKey) => {
    const def = data.traits.generic[id];
    const opts = genericSubOptions(data, def, P.species);
    let ck = id;
    if (opts) {
      if (sub != null && !opts.includes(sub)) issues.push(issue('CHOICE_INVALID', { label: `${label}: ${def.name}`, value: sub, area: 'traits', key: subKey }));
      if (sub != null && opts.includes(sub)) ck = `${id}:${sub}`;
      else issues.push(issue('CHOICE_MISSING', { label: `${label}: ${def.name}, pick a ${def.limitPer}`, area: 'traits', key: subKey }));
    }
    genericCount[ck] = (genericCount[ck] || 0) + 1;
    return { sub: ck === id ? null : sub, subOptions: opts, subKey };
  };
  const addGeneric = (id, src, key, sub = null, subKey = null) => {
    const def = data.traits.generic[id];
    if (!def) return null;
    const tr = { key, kind: 'generic', id, ...def, src, ...countGeneric(id, sub, src, subKey) };
    t.traits.push(tr);
    return tr;
  };

  if (sp) {
    const label = sp.short || sp.name;
    addDot('species', label, sp.dot);
    t.credits += sp.credits;
    t.creditLines.push({ label, amount: sp.credits });
    (sp.parts || []).forEach((p, n) => addPart(p, `species:${n}`, label));
    const spec = sp.specialty || {};
    if (spec.fixed) t.specialty = spec.fixed;
    else {
      const list = spec.pick === 'any' ? data.chart.specialties.any
        : spec.pick === 'terrain' ? data.chart.specialties.terrain : (spec.pick || []);
      t.specialtyPick = list;
      if (P.specialty != null && !list.includes(P.specialty)) issues.push(issue('SPECIALTY_INVALID', { specialty: P.specialty }));
      t.specialty = list.includes(P.specialty) ? P.specialty : null;
      if (!t.specialty) issues.push(issue('SPECIALTY_MISSING'));
    }
  }

  path.forEach((col, i) => {
    if (col == null || !sp) return;
    const row = data.chart.rows[i];
    const cell = cellOf(data, i, col);
    if (!cell) return;
    const srcCell = `r${row.n}c${col}`;
    const rowKey = `r${row.n}`;
    const gone = givenUp.has(row.n);
    t.cells.push({ row, cell, src: srcCell, givenUp: gone });
    t.dehumPath += cell.dehum || 0;            // downsides stay even when given up
    if (gone) return;
    if (row.hasDot) addDot(rowKey, cell.name, cell.dot);
    t.credits += cell.credits || 0;
    if (cell.credits) t.creditLines.push({ label: cell.name, amount: cell.credits });
    (cell.parts || []).forEach((p, n) => addPart(p, `${srcCell}:${n}`, cell.name));
    (cell.traits || []).forEach(tid => {
      if (data.traits.generic[tid]) { addGeneric(tid, cell.name, `${srcCell}:${tid}`, P.choices[`${srcCell}:${tid}:sub`], `${srcCell}:${tid}:sub`); return; }
      const def = data.traits.unique[tid];
      if (!def) return;
      const tr = { key: `${srcCell}:${tid}`, kind: 'unique', id: tid, ...def, src: cell.name };
      if (def.named) {
        tr.target = P.hatred[rowKey] || '';
        tr.hint = cell.hatredHint || 'name a group';
        tr.targetKey = rowKey;
        if (!tr.target && tid === 'hatred') issues.push(issue('HATRED_TARGET_MISSING', { name: def.name, src: cell.name, area: 'traits', key: rowKey }));
      }
      if (tid === 'hatred') {
        // Give up one earlier pick (not the species) for +1 melee against the target.
        tr.giveUpKey = rowKey;
        tr.giveUp = giveUpBy[row.n] ?? null;
        tr.giveUpRequested = P.giveUp[rowKey] ?? null;
        tr.giveUpOptions = [];
        for (let r = 2; r < row.n; r++) if (path[r - 2] != null) tr.giveUpOptions.push({ row: r, name: cellOf(data, r - 2, path[r - 2]).name });
        tr.melee = tr.giveUp != null ? 1 : 0;
      }
      if (def.choice === 'generic') {
        tr.choiceKey = `${srcCell}:trait`;
        tr.options = Object.keys(data.traits.generic);
        const v = P.choices[tr.choiceKey];
        if (v != null && !data.traits.generic[v]) issues.push(issue('CHOICE_INVALID', { label: `${cell.name}: generic trait`, value: v, area: 'traits', key: tr.choiceKey }));
        tr.chosen = data.traits.generic[v] ? v : null;
        if (tr.chosen) {
          tr.picked = data.traits.generic[tr.chosen];
          Object.assign(tr, countGeneric(tr.chosen, P.choices[`${tr.choiceKey}:sub`], cell.name, `${tr.choiceKey}:sub`));
        } else issues.push(issue('CHOICE_MISSING', { label: `${cell.name}: generic trait`, area: 'traits', key: tr.choiceKey }));
      }
      if (def.choice === 'heirloom') {
        tr.choiceKey = 'heirloom';
        tr.options = Object.keys(data.traits.heirloom);
        const v = P.choices.heirloom;
        tr.chosen = data.traits.heirloom[v] ? v : null;
        if (tr.chosen) {
          tr.picked = data.traits.heirloom[tr.chosen];
          const part = data.part[tr.chosen];
          if (part) t.parts.push({ key: 'heirloom', src: cell.name, label: tr.picked.name, qty: 1, grade: part.fixedGrade || 'C', part: part.id, heirloom: true });
        } else issues.push(issue('CHOICE_MISSING', { label: `${cell.name}: Heirloom item`, area: 'traits', key: 'heirloom' }));
      }
      t.traits.push(tr);
    });
    if (cell.unlock) {
      const m = cell.unlock.with.match(/r(\d)c(\d)/);
      const partnerRow = Number(m[1]);
      if (path[partnerRow - 2] === Number(m[2]) && !givenUp.has(partnerRow)) {
        t.unlocks.push({ id: unlockId(cell.unlock.text), text: cell.unlock.text, src: srcCell });
      }
    }
  });
  t.statsCreation = { ...t.stats };

  // ---- level-ups (pilots.md, Experience): +1 stat dot and one trait from that level's list
  const levelUps = P.levelUps || [];
  t.level = 1 + levelUps.length;
  if (t.level > R.levelMax) issues.push(issue('LEVEL_OVER_MAX', { lv: t.level, max: R.levelMax }));
  levelUps.forEach((lu, n) => {
    const lv = n + 2;
    const src = `Level ${lv}`;
    if (lu.stat && STAT_IDS.includes(lu.stat)) {
      t.stats[lu.stat] += 1;
      t.dotSources.push({ key: `level${lv}`, label: src, options: STAT_IDS, chosen: lu.stat, level: lv });
    } else issues.push(issue('LEVEL_STAT_MISSING', { lv }));
    const list = data.traits.levels[String(lv)] || [];
    if (!list.length) { if (lu.trait) t.traits.push({ key: `level${lv}`, kind: 'level', id: lu.trait, name: lu.trait, text: '', src }); else issues.push(issue('LEVEL_LIST_EMPTY', { lv })); return; }
    if (!lu.trait) { issues.push(issue('LEVEL_TRAIT_MISSING', { lv })); return; }
    const def = list.find(x => x.id === lu.trait);
    if (!def) { issues.push(issue('LEVEL_TRAIT_INVALID', { lv, trait: lu.trait })); return; }
    if (def.choice === 'generic') {
      if (!data.traits.generic[lu.choice]) { issues.push(issue('CHOICE_MISSING', { label: `${src}: generic trait`, area: 'level', key: `level${lv}` })); return; }
      addGeneric(lu.choice, src, `level${lv}:${lu.choice}`, lu.sub ?? null, `level${lv}:sub`);
      return;
    }
    if (!def.repeatable && t.traits.some(x => x.kind === 'level' && x.id === def.id)) issues.push(issue('UNIQUE_DUPLICATE', { name: def.name }));
    t.traits.push({ key: `level${lv}:${def.id}`, kind: 'level', ...def, src });
  });
  for (const [ck, count] of Object.entries(genericCount)) {
    const [id, sub] = ck.split(':');
    const def = data.traits.generic[id];
    const name = sub ? `${def.name} (${genericSubName(data, def, sub)})` : def.name;
    if (def.limit != null && count > def.limit) issues.push(issue('GENERIC_LIMIT', { name, count, limit: def.limit, area: 'traits' }));
  }
  t.genericCounts = genericCount;

  // ---- stat caps
  for (const id of STAT_IDS) {
    const name = data.chart.stats.find(s => s.id === id)?.name || id;
    if (t.statsCreation[id] > R.creationStatMax) issues.push(issue('STAT_OVER_CREATION', { stat: name, value: t.statsCreation[id], max: R.creationStatMax }));
    if (t.stats[id] > R.statMax) issues.push(issue('STAT_OVER_MAX', { stat: name, value: t.stats[id], max: R.statMax }));
  }

  // ---- traits that change numbers
  const hasTrait = id => t.traits.some(x => x.id === id || x.chosen === id);
  const genericTotal = key => t.traits.reduce((a, x) => {
    const g = x.kind === 'generic' ? x : (x.chosen && data.traits.generic[x.chosen]) || null;
    return a + ((g && g[key]) || 0);
  }, 0);
  const air = hasTrait('air-of-authority');
  const endurance = t.traits.find(x => x.id === 'endurance');
  t.flags = {
    airOfAuthority: air,
    endurance: endurance ? endurance.moduleIntegrity || 0 : 0,
    muscleMemory: t.traits.find(x => x.id === 'muscle-memory')?.initRound1 || 0,
    battlePlan: t.traits.find(x => x.id === 'battle-plan')?.squadInitRound1 || 0,
    symph: !!sp?.symph, kayarian: P.species === 'kayarian',
    pathfinder: sp?.pathfinder || 0, vitae: sp?.vitaeReflex || 0,
    cascade: t.unlocks.some(u => u.id === 'cascade'),
    hatredMelee: t.traits.filter(x => x.id === 'hatred' && x.melee).length   // Hatreds that gave up a pick: +1 melee against their target
  };

  // ---- implants (implants.md)
  const imps = (P.implants || []).map(x => (typeof x === 'string' ? { id: x } : x));
  const conv = imps.some(x => x.id === 'full-conversion');
  const convDef = data.implantRules.fullConversion;
  let impDehum = 0, impFitting = 0, convBodyFitting = 0, impHP = 0, impMove = 0;
  const dendrites = [];   // mechadendrites owned (implants.md: several owned, one plugged in at a time)
  const hasPort = imps.some(x => /mechadendrite-port/.test(x.id));
  const seen = {};
  for (const x of imps) {
    seen[x.id] = (seen[x.id] || 0) + 1;
    if (seen[x.id] === 2 && !implantRepeatable(data.implant[x.id])) {
      issues.push(issue('IMPLANT_DUPLICATE', { name: x.id === 'full-conversion' ? convDef.name : data.implant[x.id]?.name || x.id }));
    }
    if (x.id === 'full-conversion') {
      if (sp && data.implantRules.conversionForbidden.includes(P.species)) issues.push(issue('CONVERSION_NOT_AB'));
      t.implants.push({ ...convDef, kind: 'conversion' });
      impFitting += convDef.fitting;
      impDehum += convDef.dehum;
      continue;
    }
    const def = data.implant[x.id];
    if (!def) { issues.push(issue('IMPLANT_UNKNOWN', { id: x.id })); continue; }
    if (def.kind === 'mechadendrite') { dendrites.push(def.id); t.implants.push({ ...def }); }
    else t.implants.push(def);
    if (P.species === 'nocturn' && data.implantRules.nocturnForbidden.includes(def.id)) issues.push(issue('IMPLANT_FORBIDDEN', { name: def.name }));
    if (P.species === 'symph' && data.implantRules.symphVoice.includes(def.id)) { issues.push(issue('IMPLANT_NO_VOICE', { name: def.name })); t.flags.noVoice = true; }
    if (def.kind === 'mechadendrite' && !hasPort) issues.push(issue('IMPLANT_NEEDS_PORT', { name: def.name }));
    const dh = conv && def.kind === 'body' ? 0 : def.dehum || 0;
    impDehum += dh;
    if (conv && def.kind === 'body' && x.conversion !== false) convBodyFitting += def.fitting;
    else impFitting += def.fitting;
    impHP += def.hp || 0;
    impMove += def.move || 0;
    if (def.brainStemLink) t.flags.brainStemLink = true;
  }
  impFitting += Math.ceil(convBodyFitting * convDef.bodyImplantFittingFraction);
  // One mechadendrite plugged in (`pilot.plugged`, default the first owned); the others are spares.
  if (P.plugged != null && !dendrites.includes(P.plugged)) issues.push(issue('MECHADENDRITE_NOT_OWNED', { id: P.plugged }));
  const plugged = dendrites.includes(P.plugged) ? P.plugged : dendrites[0] ?? null;
  for (const im of t.implants) if (im.kind === 'mechadendrite') im.plugged = im.id === plugged;
  t.mechadendrites = { owned: [...new Set(dendrites)], plugged, atOnce: data.implantRules.mechadendritesAtOnce };
  if (t.mechadendrites.owned.length > data.implantRules.mechadendritesAtOnce) {
    issues.push(issue('MECHADENDRITE_SPARE', { count: t.mechadendrites.owned.length, plugged: data.implant[plugged]?.name || plugged }));
  }
  // The transplant always burns its point, on top of any earlier burns (`pilot.burned` holds the other burns).
  const convBurn = conv ? convDef.burn : 0;
  if (conv) issues.push(issue('CONVERSION_BURNED', { burn: convBurn }));
  if (sp && (sp.implantDehum === 0 || sp.dehumFixed != null)) impDehum = 0;

  // ---- willpower, HP, dodge, move
  const otherBurns = P.burned || 0;
  const burnedTotal = otherBurns + convBurn;
  const wilMax = Math.max(0, t.stats.willpower - burnedTotal);
  if (otherBurns > t.stats.willpower) issues.push(issue('BURN_OVER', { burned: otherBurns, stat: t.stats.willpower }));
  else if (burnedTotal > t.stats.willpower) issues.push(issue('CONVERSION_BURN_OVER', { burn: convBurn, stat: t.stats.willpower, other: otherBurns }));
  const spent = Math.max(0, P.spent || 0);
  if (spent > wilMax) issues.push(issue('WILLPOWER_SPENT_OVER', { spent, max: wilMax }));
  t.willpower = {
    max: wilMax, pool: Math.max(0, wilMax - spent), spent: Math.min(spent, wilMax), burned: burnedTotal, burnedOther: otherBurns, burnedConversion: convBurn, stat: t.stats.willpower,
    spends: sp?.willpowerSpends || R.willpowerSpends.default,
    firstFree: !!sp?.firstSpendFree,
    allyReroll: t.stats.fellowship >= R.dehumanized.fellowshipAt || air
  };
  const armor = data.armor[P.armor] || null;
  if (P.armor && !armor) issues.push(issue('ARMOR_UNKNOWN', { id: P.armor }));
  t.armor = armor || data.gear.armor[0];
  const baseHP = sp ? sp.baseHP : R.pilotBaseHP.default;
  const sc = genericTotal('hp');
  t.hp = baseHP + wilMax + t.armor.hp + sc + impHP;
  t.hpLines = [`${baseHP} base`, `${wilMax} Willpower`, `${t.armor.hp} ${t.armor.name.toLowerCase()} armor`];
  if (sc) t.hpLines.push(`${sc} Sound Constitution`);
  if (impHP) t.hpLines.push(`${impHP} implants`);
  t.dodge = t.stats.reflex + t.armor.dodge;
  const swift = genericTotal('move');
  const rawMove = R.pilotMove.base + t.armor.move + swift + impMove;
  t.move = Math.min(R.pilotMove.max, rawMove);
  t.moveLines = [`${R.pilotMove.base} base`, `${t.armor.move} thrusters`];
  if (swift) t.moveLines.push(`${swift} Swift`);
  if (impMove) t.moveLines.push(`${impMove} implants`);
  if (rawMove > R.pilotMove.max) issues.push(issue('MOVE_CAPPED', { raw: rawMove, max: R.pilotMove.max }));
  t.pilotArmor = t.implants.reduce((a, d) => Math.max(a, d.pilotArmor || 0), 0);

  // ---- Dehumanized (pilots.md)
  const D = R.dehumanized;
  if (sp?.dehumFixed != null) {
    t.dehum = sp.dehumFixed;
    t.dehumBaseline = sp.dehumFixed;
    t.dehumLines = [`fixed at ${sp.dehumFixed} (${sp.feature.name})`];
  } else if (sp) {
    const fel = (t.stats.fellowship >= D.fellowshipAt || air) ? D.fellowshipCut : 0;
    const raw = D.baseline + t.dehumPath - wilMax - fel;
    t.dehumBaseline = Math.max(D.min, raw);
    t.dehum = Math.min(D.max, t.dehumBaseline + (P.marks || 0) + impDehum);
    t.dehumLines = [`${D.baseline} pilot`, `+${t.dehumPath} path`, `−${wilMax} Willpower`];
    if (fel) t.dehumLines.push(air && t.stats.fellowship < D.fellowshipAt ? '−1 Air of Authority' : '−1 Fellowship 2+');
    if (raw < D.min) t.dehumLines.push(`min ${D.min}`);
    if (P.marks) t.dehumLines.push(`+${P.marks} marks`);
    if (impDehum) t.dehumLines.push(`+${impDehum} implants`);
  }
  t.dehumBand = t.dehum == null ? null : data.chart.dehumBands.find(b => t.dehum >= b.from && t.dehum <= b.to) || null;
  t.fellowshipPenalty = t.dehumBand ? t.dehumBand.fel : 0;

  // ---- initiative (pilot part; the mech adds size, A sensors and the brain-stem link)
  const bsl = t.flags.brainStemLink ? (t.dehum >= 5 ? R.brainStemLink.initiativeAt5 : R.brainStemLink.initiative) : 0;
  t.initiative = {
    base: t.level + t.stats.reflex, brainStemLink: bsl,
    conditional: [
      t.flags.muscleMemory ? { label: 'Muscle Memory, round 1', value: t.flags.muscleMemory } : null,
      t.flags.battlePlan ? { label: 'Battle Plan, round 1, whole squad, with a plan', value: t.flags.battlePlan } : null,
      t.flags.pathfinder ? { label: 'Pathfinder, darkness or bad weather', value: t.flags.pathfinder } : null,
      t.flags.vitae ? { label: 'Vitae, after the first blood vial (+1 Reflex)', value: t.flags.vitae } : null
    ].filter(Boolean)
  };

  // ---- gear (pilots.md, Pilot gear): armor, two weapons, five other items; 3 of the same single-use item fill one slot
  const C = R.carry;
  const weapons = [], items = [];
  let weaponSlots = 0, itemSlots = 0, gearSpend = 0;
  const qtyOf = x => (typeof x === 'object' ? x.qty ?? 1 : 1);
  const idOf = x => (typeof x === 'object' ? x.id : x);
  for (const x of [...P.gear.weapons, ...P.gear.items]) {
    const id = idOf(x), qty = qtyOf(x);
    if (id === R.signatureInstrument.id) {
      if (!t.flags.symph) issues.push(issue('INSTRUMENT_NOT_SYMPH'));
      else if (t.flags.noVoice) issues.push(issue('INSTRUMENT_NO_VOICE'));
      weapons.push({ ...R.signatureInstrument, qty: 1, slots: 0 });
      continue;
    }
    const def = data.gearItem[id];
    if (!def) { issues.push(issue('GEAR_UNKNOWN', { id })); continue; }
    const isWeaponRow = data.gear.weapons.some(w => w.id === id);
    let slots;
    if (def.singleUse) { slots = Math.ceil(qty / C.stack); itemSlots += slots; }
    else if (isWeaponRow) { slots = qty; weaponSlots += qty; }
    else { slots = qty; itemSlots += qty; }
    gearSpend += (def.price || 0) * qty;
    (isWeaponRow ? weapons : items).push({ ...def, qty, slots });
  }
  if (weaponSlots > C.weapons) issues.push(issue('GEAR_WEAPONS_OVER', { count: weaponSlots, max: C.weapons }));
  if (itemSlots > C.items) issues.push(issue('GEAR_ITEMS_OVER', { count: itemSlots, max: C.items }));
  // Nocturn blood vials take no carry slots (pilots.md, Pilot gear).
  t.gear = { armor: t.armor, weapons, items, weaponSlots, itemSlots, limits: C, vials: { qty: P.vials || 0, slots: 0 } };

  // ---- money: earned (base + species + path + sold path parts) minus vials, implant fittings, priced gear
  const soldKeys = P.sold || [];
  const soldN = {};
  for (const key of soldKeys) {
    const pp = t.parts.find(p => p.key === key);
    if (!pp) { issues.push(issue('SOLD_UNKNOWN', { key })); continue; }
    if (pp.special === 'stolen-frame') { issues.push(issue('SOLD_NOT_SELLABLE', { label: pp.label })); continue; }
    if (pp.heirloom) { issues.push(issue('SOLD_HEIRLOOM', { label: pp.label })); continue; }
    if (!pp.part) { issues.push(issue(pp.special === 'reactor-by-frame' ? 'SOLD_NEEDS_FRAME' : 'SOLD_NEEDS_CHOICE', { label: pp.label })); continue; }
    soldN[key] = (soldN[key] || 0) + 1;
    if (soldN[key] > pp.qty) { issues.push(issue('SOLD_OVER', { label: pp.label, qty: pp.qty, sold: soldN[key] })); continue; }
    const value = Math.ceil(listPrice(data, pp.part, pp.grade, frameId, { torpedoes: pp.torpedoes }) * R.saleFraction);
    t.sold.push({ key, part: pp.part, label: pp.label, value });
    t.credits += value;
    t.creditLines.push({ label: `Sold: ${data.part[pp.part].name}`, amount: value });
  }
  if (P.vials) {
    if (!sp?.vialCost) issues.push(issue('VIALS_NOT_NOCTURN'));
    else t.spend.vials = P.vials * sp.vialCost;
  }
  t.spend.implants = impFitting;
  t.spend.gear = gearSpend;
  t.spend.total = t.spend.vials + t.spend.implants + t.spend.gear;
  t.available = t.credits - t.spend.total;
  if (t.available < 0) issues.push(issue('CREDITS_NEGATIVE', { spent: t.spend.total, credits: t.credits, over: -t.available }));

  // ---- XP
  const need = data.xp.totalForLevel[String(t.level)] ?? null;
  const nextNeed = data.xp.totalForLevel[String(t.level + 1)] ?? null;
  t.xp = { total: P.xp || 0, needForLevel: need, nextLevelAt: nextNeed, toNext: nextNeed != null ? Math.max(0, nextNeed - (P.xp || 0)) : null };
  if (need != null && (P.xp || 0) < need) issues.push(issue('LEVEL_XP_SHORT', { lv: t.level, need, xp: P.xp || 0 }));

  t.done = !!sp && path.every(c => c != null);
  return t;
}

// Stat bonus a pilot adds to fixed mech weapons (rules.md §2: half Reflex, rounded up).
export function halfReflex(reflex) { return halfUp(reflex); }
