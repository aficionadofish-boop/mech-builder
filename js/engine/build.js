// A whole character: pilot + mech. Derives the pilot first (the mech needs its stats, path parts and credits),
// then the mech, then the money balance.
import { derivePilot, defaultPilot } from './pilot.js';
import { deriveMech, defaultMech } from './mech.js';

// Build format version. 2 (v0.49c): `pilot.burned` no longer holds the full conversion's burn; the engine adds it.
export const BUILD_VERSION = 2;

export function defaultBuild() {
  return { version: BUILD_VERSION, pilot: defaultPilot(), mech: defaultMech(), customNames: {} };
}

// Brings an older pilot up to the current format (mutates it). Version 1 counted the conversion's burn inside
// `burned`; from version 2 the engine adds it, so it comes off here. Returns a text line when something changed.
export function migratePilot(pilot, version) {
  if (!pilot || (version ?? 1) >= 2) return null;
  const conv = (pilot.implants || []).some(x => (typeof x === 'string' ? x : x?.id) === 'full-conversion');
  if (conv && Number.isInteger(pilot.burned) && pilot.burned > 0) {
    pilot.burned -= 1;
    return 'Older build: the full conversion\'s Willpower burn is now counted on its own (burned −1, the total is the same).';
  }
  return null;
}

export function deriveBuild(data, build) {
  const b = build || {};
  const pilot = derivePilot(data, b.pilot, { frame: b.mech?.frame || null });
  const mech = deriveMech(data, b.mech, pilot);
  const pilotMode = mech.budgetMode === 'pilot';
  const money = {
    credits: pilot.credits,                 // earned: base + species + path + sold path parts
    spend: pilot.spend,                     // vials, implant fittings, priced gear
    available: pilot.available,             // left for the mech
    mechList: mech.listCost,                // list price of the whole mech
    mechFree: mech.freeValue,               // path parts (and a stolen frame), free on the pilot budget
    mechPaid: mech.cost,
    budget: mech.budget,
    savings: pilotMode ? pilot.available - mech.cost : null
  };
  const issues = [
    ...pilot.issues.map(i => ({ ...i, scope: 'pilot' })),
    ...mech.issues.map(i => ({ ...i, scope: 'mech' }))
  ];
  return {
    pilot, mech, money, issues,
    errors: issues.filter(i => i.level === 'error'),
    warnings: issues.filter(i => i.level === 'warn'),
    legal: !issues.some(i => i.level === 'error')
  };
}

// ---- Import checks (JSON files, share links, the roster)

export const BUILD_FORMAT = 'mech-ttrpg-build';

const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v);
const nonNegInt = v => Number.isInteger(v) && v >= 0;

// Reads a build from anything a user might load: the export wrapper { format, build }, a bare build object,
// or a saved site state. Unknown ids are dropped and broken fields reset, each with a problem line; then the
// engine derives the result and its rule errors are listed too. Never throws.
// Returns { build, problems: [{ level: 'fatal' | 'fixed' | 'error' | 'warn', text }], report }.
export function sanitizeBuild(data, raw) {
  const problems = [];
  const fatal = text => ({ build: null, problems: [{ level: 'fatal', text }], report: null });
  const fixed = text => problems.push({ level: 'fixed', text });
  if (!isObj(raw)) return fatal('The file holds no build object.');
  const b = isObj(raw.build) ? raw.build : raw;
  if (raw.format && raw.format !== BUILD_FORMAT) fixed(`Unknown format "${raw.format}"; read as a build anyway.`);
  if (!isObj(b.pilot) && !isObj(b.mech)) return fatal('Neither a pilot nor a mech in the file.');
  const def = defaultBuild();
  const pilot = { ...def.pilot, ...(isObj(b.pilot) ? structuredClone(b.pilot) : {}) };
  const version = Number.isInteger(b.version) ? b.version : Number.isInteger(raw.version) ? raw.version : 1;
  const mech = { ...def.mech, ...(isObj(b.mech) ? structuredClone(b.mech) : {}) };

  // Pilot
  for (const k of ['name', 'callsign', 'player', 'notes']) {
    if (typeof pilot[k] !== 'string') { if (pilot[k] != null) fixed(`Pilot ${k} was not text: cleared.`); pilot[k] = ''; }
  }
  if (pilot.species != null && !data.species[pilot.species]) {
    fixed(`Unknown species "${pilot.species}": the species and the path were cleared.`);
    pilot.species = null; pilot.path = [null, null, null, null];
  }
  if (!Array.isArray(pilot.path) || pilot.path.length !== 4) {
    fixed('The backstory path was not four picks: cleared.');
    pilot.path = [null, null, null, null];
  } else {
    pilot.path = pilot.path.map((c, i) => {
      if (c == null) return null;
      if (Number.isInteger(c) && c >= 1 && c <= 6) return c;
      fixed(`Row ${i + 2} pick "${c}" is not a column 1 to 6: cleared.`);
      return null;
    });
    // A gap in the path drops the picks after it.
    const gap = pilot.path.indexOf(null);
    if (gap >= 0 && pilot.path.slice(gap).some(c => c != null)) {
      fixed(`Row ${gap + 2} is empty: the picks after it were cleared.`);
      pilot.path = pilot.path.map((c, i) => (i < gap ? c : null));
    }
  }
  if (!data.armor[pilot.armor]) { fixed(`Unknown pilot armor "${pilot.armor}": set to medium.`); pilot.armor = 'medium'; }
  for (const k of ['dots', 'choices', 'hatred', 'giveUp']) if (!isObj(pilot[k])) { if (pilot[k] != null) fixed(`Pilot ${k} was not a list of choices: cleared.`); pilot[k] = {}; }
  for (const k of ['xp', 'vials', 'marks', 'burned', 'spent']) if (!nonNegInt(pilot[k])) { if (pilot[k] != null) fixed(`Pilot ${k} "${pilot[k]}" is not a whole number: set to 0.`); pilot[k] = 0; }
  if (pilot.plugged != null && typeof pilot.plugged !== 'string') { fixed('Plugged-in mechadendrite unreadable: cleared.'); pilot.plugged = null; }
  if (!Array.isArray(pilot.levelUps)) pilot.levelUps = [];
  if (!Array.isArray(pilot.sold)) pilot.sold = [];
  if (!Array.isArray(pilot.implants)) pilot.implants = [];
  pilot.implants = pilot.implants.filter(x => {
    const id = typeof x === 'string' ? x : x?.id;
    if (id === 'full-conversion' || data.implant[id]) return true;
    fixed(`Unknown implant "${id}": dropped.`);
    return false;
  });
  const migrated = migratePilot(pilot, version);
  if (migrated) fixed(migrated);
  if (!isObj(pilot.gear)) pilot.gear = { weapons: [], items: [] };
  for (const k of ['weapons', 'items']) {
    const list = Array.isArray(pilot.gear[k]) ? pilot.gear[k] : [];
    pilot.gear[k] = list.filter(x => {
      const id = typeof x === 'string' ? x : x?.id;
      if (data.gearItem[id] || id === data.rules.signatureInstrument?.id) return true;
      fixed(`Unknown pilot gear "${id}": dropped.`);
      return false;
    });
  }

  // Mech
  if (mech.frame != null && !data.frame[mech.frame]) { fixed(`Unknown frame "${mech.frame}": cleared.`); mech.frame = null; }
  if (!data.bulkhead[mech.bulkhead]) { fixed(`Unknown bulkhead "${mech.bulkhead}": set to standard issue.`); mech.bulkhead = 'standard'; }
  if (!['pilot', 'prebuilt'].includes(mech.budget)) mech.budget = 'prebuilt';
  if (!Array.isArray(mech.parts)) { if (mech.parts != null) fixed('Mech parts were not a list: cleared.'); mech.parts = []; }
  const uids = new Set();
  let next = 1 + Math.max(0, ...mech.parts.map(p => (Number.isInteger(p?.uid) ? p.uid : 0)));
  mech.parts = mech.parts.filter(p => {
    if (!isObj(p) || !data.part[p.id]) { fixed(`Unknown mech part "${isObj(p) ? p.id : p}": dropped.`); return false; }
    if (!['A', 'B', 'C'].includes(p.grade)) { if (p.grade != null) fixed(`${data.part[p.id].name}: grade "${p.grade}" set to C.`); p.grade = 'C'; }
    if (!Number.isInteger(p.uid) || uids.has(p.uid)) p.uid = next++;
    uids.add(p.uid);
    return true;
  });
  mech.nextUid = Math.max(Number.isInteger(mech.nextUid) ? mech.nextUid : 1, next, 1 + Math.max(0, ...uids));
  if (mech.pips != null && !isObj(mech.pips)) { fixed('Pip allocation unreadable: cleared.'); mech.pips = null; }

  const customNames = {};
  if (isObj(b.customNames)) {
    for (const [k, v] of Object.entries(b.customNames)) {
      if (data.part[k] && typeof v === 'string' && v.trim()) customNames[k] = v.trim().slice(0, 32);
      else fixed(`Custom name for "${k}" dropped.`);
    }
  }
  const build = { version: BUILD_VERSION, pilot, mech, customNames };

  let report = null;
  try {
    report = deriveBuild(data, build);
    for (const i of report.errors) problems.push({ level: 'error', text: `${i.scope === 'pilot' ? 'Pilot' : 'Mech'}: ${i.text}` });
    const w = report.warnings.length;
    if (w) problems.push({ level: 'warn', text: `${w} open choice${w === 1 ? '' : 's'} or warning${w === 1 ? '' : 's'} (see the pilot desk and the hangar).` });
  } catch (e) {
    problems.push({ level: 'error', text: `The rules engine could not read this build (${e.message}). Loading it may break the screens.` });
  }
  return { build, problems, report };
}
