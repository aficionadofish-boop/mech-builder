// One state object for the whole site, saved to localStorage.
import { BUILD_VERSION, migratePilot } from './engine/build.js';

const KEY = 'mech-ttrpg-builder-v1';

export function defaultState() {
  return {
    version: BUILD_VERSION,
    view: 'pilot',                 // pilot | mech | sheet
    rosterId: null,                // roster entry this build was last saved to or loaded from (js/store.js)
    nameMode: 'standard',          // standard | german | custom
    customNames: {},               // part id -> custom weapon name
    pilot: {
      name: '',
      species: null,
      path: [null, null, null, null],  // chosen column for rows 2..5
      dots: {},                    // source key -> stat id, for cells offering a choice
      specialty: null,
      armor: 'medium',
      choices: {},                 // 'r3c4:trait' -> generic id, 'heirloom' -> id, 'r3c2:part' -> part id ...
      hatred: {},                  // 'r4' / 'r5' -> group text
      level: 1,
      // phase 2a (pilot desk): see ENGINE.md, the build object
      callsign: '', player: '', notes: '',
      giveUp: {},                  // 'r4' / 'r5' -> row number given up by that Hatred
      sold: [],                    // path part keys sold at half price (one entry per unit)
      implants: [],                // ids, or { id, conversion: false } for a body implant fitted after the conversion
      gear: { weapons: [], items: [] },   // ids, or { id, qty } for single-use items
      vials: 0,                    // Nocturn blood vials bought
      xp: 0,
      levelUps: [],                // { stat, trait, choice, sub } per level above 1
      spent: 0,                    // Willpower spent (refreshes between missions)
      burned: 0,                   // Willpower burned for good
      marks: 0                     // Dehumanized marks (deeds)
    },
    mech: {
      frame: null,
      bulkhead: 'standard',
      parts: [],                   // { uid, id, grade, on, slot, free, src }
      budget: 'prebuilt',          // prebuilt (175) | pilot (backstory credits)
      nextUid: 1,
      // parts also carry: target (module reinforcement), torpedoes / cascade (tubes), dtype / keywords (amps)
      pips: null,                  // { WEP: { uid: pips }, ENG, SHD }
      stabilizerTarget: null       // uid of the oversized weapon on the stabilizer
    },
    ui: {
      sort: { key: 'cat', dir: 1 },
      filters: { fits: false, affordable: false, powered: false },
      cats: [],
      sizes: [],
      failMode: 'dim',
      targetSlot: null,
      rowGrade: {},
      paper: 'A4'                  // sheet print size: A4 | A3
    }
  };
}

let state = load();
const listeners = new Set();

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const saved = JSON.parse(raw);
      migratePilot(saved.pilot, saved.version);   // older saves: see engine/build.js
      saved.version = BUILD_VERSION;
      return merge(defaultState(), saved);
    }
  } catch (e) { /* ignore broken saves */ }
  return defaultState();
}

// Deep-merge saved data over the defaults so new fields get sensible values.
function merge(base, saved) {
  if (Array.isArray(base) || typeof base !== 'object' || base === null) return saved ?? base;
  const out = { ...base };
  for (const k of Object.keys(saved || {})) {
    out[k] = (k in base && base[k] && typeof base[k] === 'object' && !Array.isArray(base[k]))
      ? merge(base[k], saved[k]) : saved[k];
  }
  return out;
}

export const getState = () => state;

// update(fn): fn mutates a draft (the state itself); listeners get (state, prev snapshot).
export function update(fn, { save = true } = {}) {
  const prev = structuredClone(state);
  fn(state);
  if (save) persist();
  for (const l of listeners) l(state, prev);
}

export function replaceState(next) {
  const prev = structuredClone(state);
  state = merge(defaultState(), next);
  persist();
  for (const l of listeners) l(state, prev);
}

export function persist() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* storage full or blocked */ }
}

export function subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); }

// The build object (ENGINE.md) of the current state: pilot, mech and custom weapon names.
export function buildOf(st = state) {
  return { version: BUILD_VERSION, pilot: structuredClone(st.pilot), mech: structuredClone(st.mech), customNames: structuredClone(st.customNames || {}) };
}

// Replace the build (pilot, mech, names) and keep the screen, weapon-name mode and catalogue settings.
export function loadBuild(build, { rosterId = null, view = null } = {}) {
  const base = defaultState();
  replaceState({
    ...base,
    view: view || state.view,
    nameMode: state.nameMode,
    ui: { ...state.ui, targetSlot: null, rowGrade: {} },
    rosterId,
    pilot: { ...base.pilot, ...(build.pilot || {}) },
    mech: { ...base.mech, ...(build.mech || {}) },
    customNames: { ...(build.customNames || {}) }
  });
}

// Has the build anything in it (a species, a frame or a name)?
export function hasContent(st = state) {
  const p = st.pilot, m = st.mech;
  return !!(p.species || p.name || p.callsign || m.frame || (m.parts && m.parts.length));
}
