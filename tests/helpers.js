// Loads data/*.json from disk and indexes it the same way the browser does.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { indexData, DATA_FILES } from '../js/engine/index.js';

const here = dirname(fileURLToPath(import.meta.url));
export const SITE = join(here, '..');

export function loadDataSync() {
  const raw = {};
  for (const f of [...DATA_FILES, 'demos']) raw[f] = JSON.parse(readFileSync(join(SITE, 'data', `${f}.json`), 'utf8'));
  return indexData(raw);
}

// Compare [label, actual, expected] rows; returns the mismatches as text lines.
export function mismatches(rows) {
  const bad = [];
  for (const [label, actual, expected] of rows) {
    const a = JSON.stringify(actual), e = JSON.stringify(expected);
    if (a !== e) bad.push(`${label}: engine ${a}, expected ${e}`);
  }
  return bad;
}

// Builds a parts list with uids from compact specs: 'id', 'id:A', or { id, ...extra }.
export function parts(...specs) {
  return specs.map((s, i) => {
    const o = typeof s === 'string' ? { id: s.split(':')[0], grade: s.split(':')[1] || 'C' } : { grade: 'C', ...s };
    return { uid: i + 1, ...o };
  });
}
