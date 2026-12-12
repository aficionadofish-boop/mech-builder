// Species features: one table cell may hold several named features (Symph: Pathfinder and Link).
// The extractor lists every bold label in feature.names; the text keeps the later labels inline.
import { h } from './dom.js';

export const featureTitle = sp => (sp?.feature?.names || [sp?.feature?.name]).filter(Boolean).join(' · ');

// The feature text with the inline labels ("Link:") set in bold.
export function featureText(sp) {
  const f = sp?.feature;
  if (!f) return [];
  const labels = (f.names || []).slice(1);
  if (!labels.length) return [f.text];
  const re = new RegExp(`(${labels.map(l => l.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')}):`, 'g');
  const out = [];
  let last = 0;
  for (const m of f.text.matchAll(re)) {
    if (m.index > last) out.push(f.text.slice(last, m.index));
    out.push(h('b', null, `${m[1]}:`));
    last = m.index + m[0].length;
  }
  out.push(f.text.slice(last));
  return out;
}
