// Saving builds: the roster (several named builds in localStorage), JSON files, and share links in the URL hash.
// Browser only (localStorage, CompressionStream, Blob). The rules checks on import are the engine's sanitizeBuild.
import { BUILD_FORMAT, BUILD_VERSION, defaultPilot, defaultMech } from './engine/index.js';

const ROSTER_KEY = 'mech-ttrpg-roster-v1';

// ---- Roster: [{ id, name, savedAt (ms), build, summary }]

export function readRoster() {
  try {
    const raw = JSON.parse(localStorage.getItem(ROSTER_KEY) || '[]');
    return Array.isArray(raw) ? raw.filter(e => e && e.id && e.build) : [];
  } catch (e) { return []; }
}

function writeRoster(list) {
  try { localStorage.setItem(ROSTER_KEY, JSON.stringify(list)); return true; } catch (e) { return false; }
}

const newId = () => `b${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

// A few words for the roster list.
export function summarize(data, build) {
  const p = build.pilot || {}, m = build.mech || {};
  const sp = p.species ? data.species[p.species] : null;
  return {
    pilot: p.name || '',
    callsign: p.callsign || '',
    species: sp ? (sp.short || sp.name) : '',
    frame: m.frame ? data.frame[m.frame]?.name || m.frame : '',
    parts: (m.parts || []).length,
    level: 1 + (p.levelUps || []).length
  };
}

export const entryName = build => {
  const p = build.pilot || {};
  return [p.name, p.callsign && `"${p.callsign}"`].filter(Boolean).join(' ') || 'Unnamed pilot';
};

// Save a build: overwrite the entry `id` if it exists, else add a new one. Returns the entry (or null when storage fails).
export function saveEntry(data, build, { id = null, name = null } = {}) {
  const list = readRoster();
  const at = id ? list.findIndex(e => e.id === id) : -1;
  const entry = {
    id: at >= 0 ? id : newId(),
    name: name || entryName(build),
    savedAt: Date.now(),
    build: structuredClone(build),
    summary: summarize(data, build)
  };
  if (at >= 0) list[at] = entry; else list.unshift(entry);
  return writeRoster(list) ? entry : null;
}

export function duplicateEntry(data, id) {
  const src = readRoster().find(e => e.id === id);
  return src ? saveEntry(data, src.build, { name: `${src.name} (copy)` }) : null;
}

export function deleteEntry(id) {
  writeRoster(readRoster().filter(e => e.id !== id));
}

export const getEntry = id => readRoster().find(e => e.id === id) || null;

// Same build? (Compared as JSON after dropping default values.)
const sortKeys = v => (Array.isArray(v) ? v.map(sortKeys)
  : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map(k => [k, sortKeys(v[k])])) : v);
export const sameBuild = (a, b) => JSON.stringify(sortKeys(compactBuild(a))) === JSON.stringify(sortKeys(compactBuild(b)));

// ---- Compact form: drop fields that equal the defaults (shorter links and files stay readable)

export function compactBuild(build) {
  const out = { v: BUILD_VERSION };
  const dp = defaultPilot(), dm = defaultMech();
  const strip = (obj, def) => {
    const o = {};
    for (const [k, v] of Object.entries(obj || {})) {
      if (v === undefined) continue;
      if (k in def && JSON.stringify(v) === JSON.stringify(def[k])) continue;
      if (!(k in def) && (v === '' || v === null || (Array.isArray(v) && !v.length) || (typeof v === 'object' && v && !Array.isArray(v) && !Object.keys(v).length))) continue;
      o[k] = v;
    }
    return o;
  };
  const p = strip(build.pilot, dp);
  delete p.level;   // derived from levelUps; older states carry it
  const m = strip(build.mech, dm);
  // Parts: grade C and a uid equal to the position are the usual case; leave them out.
  if (Array.isArray(m.parts)) {
    m.parts = m.parts.map((x, i) => {
      const o = strip(x, { on: undefined });
      if (o.grade === 'C') delete o.grade;
      if (o.uid === i + 1) delete o.uid;
      return o;
    });
    if (m.nextUid === m.parts.length + 1) delete m.nextUid;
  }
  if (Object.keys(p).length) out.p = p;
  if (Object.keys(m).length) out.m = m;
  if (build.customNames && Object.keys(build.customNames).length) out.n = build.customNames;
  return out;
}

export function expandBuild(c) {
  if (!c || typeof c !== 'object') return null;
  if (c.pilot || c.mech || c.build) return c;   // already a full build (or an export wrapper)
  const mech = { ...defaultMech(), ...(c.m || {}) };
  mech.parts = (mech.parts || []).map((x, i) => ({ uid: i + 1, grade: 'C', ...x }));
  if (!c.m?.nextUid) mech.nextUid = mech.parts.length + 1;
  return { version: Number.isInteger(c.v) ? c.v : 1, pilot: { ...defaultPilot(), ...(c.p || {}) }, mech, customNames: c.n || {} };
}

// ---- Share links: #b=z<base64url of deflate-raw JSON>, or #b=j<base64url JSON> where CompressionStream is missing

const b64url = bytes => {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const fromB64url = str => {
  const s = str.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(s + '='.repeat((4 - s.length % 4) % 4));
  return Uint8Array.from(bin, ch => ch.charCodeAt(0));
};

async function pipe(bytes, stream) {
  const res = new Response(new Blob([bytes]).stream().pipeThrough(stream));
  return new Uint8Array(await res.arrayBuffer());
}

export async function encodeShare(build) {
  const json = new TextEncoder().encode(JSON.stringify(compactBuild(build)));
  if (typeof CompressionStream === 'function') {
    try { return 'z' + b64url(await pipe(json, new CompressionStream('deflate-raw'))); } catch (e) { /* fall through */ }
  }
  return 'j' + b64url(json);
}

export async function decodeShare(code) {
  const kind = code[0], body = code.slice(1);
  let bytes = fromB64url(body);
  if (kind === 'z') {
    if (typeof DecompressionStream !== 'function') throw new Error('This browser cannot unpack compressed links.');
    bytes = await pipe(bytes, new DecompressionStream('deflate-raw'));
  } else if (kind !== 'j') throw new Error('Unknown link format.');
  return expandBuild(JSON.parse(new TextDecoder().decode(bytes)));
}

export async function shareUrl(build) {
  const code = await encodeShare(build);
  const base = location.href.split('#')[0].split('?')[0];
  return `${base}#b=${code}`;
}

// The share code in the current address, if any.
export function shareCodeInUrl() {
  const m = location.hash.match(/^#b=([zj][A-Za-z0-9_-]+)$/);
  return m ? m[1] : null;
}

// ---- Files

export function exportFile(build, rulesVersion) {
  const wrapper = { format: BUILD_FORMAT, version: BUILD_VERSION, rules: rulesVersion, exported: new Date().toISOString(), name: entryName(build), build };
  const slugName = entryName(build).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'build';
  const blob = new Blob([JSON.stringify(wrapper, null, 1) + '\n'], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `${slugName}.mech.json`;
  document.body.append(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  return a.download;
}

// Opens the file picker; resolves with { name, text } or null when cancelled.
export function pickJsonFile() {
  return new Promise(resolve => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json,application/json';
    input.hidden = true;
    document.body.append(input);   // some browsers only open the picker for an input in the page
    input.addEventListener('change', async () => {
      const f = input.files?.[0];
      input.remove();
      resolve(f ? { name: f.name, text: await f.text() } : null);
    });
    input.addEventListener('cancel', () => { input.remove(); resolve(null); });
    input.click();
  });
}
