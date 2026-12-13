// Page text replacements. data/text.json maps the site's built-in English text to new text:
//   { "Pick a species": "Choose a species", "Sold +{1} cr": "Sold for {1} credits" }
// {1}, {2} ... stand for the parts that change (numbers, names). The file is written by the site kit's
// "Update website" program; a missing or empty file changes nothing.
// Every text node made by h()/s() and the title, placeholder, aria-label and alt attributes pass through tx().

let exact = new Map();
let patterns = [];

export async function loadText(url = 'data/text.json') {
  try {
    const r = await fetch(url, { cache: 'no-cache' });
    if (r.ok) setText(await r.json());
  } catch (e) {
    // no replacements: the built-in text stays
  }
}

export function setText(map) {
  exact = new Map();
  patterns = [];
  for (const [from, to] of Object.entries(map || {})) {
    if (from.startsWith('_') || typeof to !== 'string') continue;
    const key = from.trim();
    if (!key || to.trim() === key) continue;
    if (/\{\d+\}/.test(key)) {
      const src = key.split(/(\{\d+\})/).map(part => {
        const m = part.match(/^\{(\d+)\}$/);
        return m ? `(?<g${m[1]}>.+?)` : part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      }).join('');
      patterns.push({ re: new RegExp(`^${src}$`, 's'), to });
    } else {
      exact.set(key, to);
    }
  }
}

export function tx(s) {
  if (typeof s !== 'string' || (!exact.size && !patterns.length)) return s;
  const core = s.trim();
  if (!core) return s;
  const lead = s.slice(0, s.length - s.trimStart().length);
  const trail = s.slice(s.trimEnd().length);
  const hit = exact.get(core);
  if (hit !== undefined) return lead + hit + trail;
  for (const p of patterns) {
    const m = core.match(p.re);
    if (m) return lead + p.to.replace(/\{(\d+)\}/g, (all, n) => (m.groups && m.groups[`g${n}`] !== undefined ? m.groups[`g${n}`] : all)) + trail;
  }
  return s;
}

export const TEXT_ATTRS = ['title', 'placeholder', 'aria-label', 'alt'];

// Replace text already in the page (index.html, innerHTML).
export function translateTree(root) {
  if (!exact.size && !patterns.length) return;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const nodes = [];
  while (walker.nextNode()) nodes.push(walker.currentNode);
  for (const n of nodes) {
    if (n.parentNode && /^(SCRIPT|STYLE)$/.test(n.parentNode.nodeName)) continue;
    const t = tx(n.nodeValue);
    if (t !== n.nodeValue) n.nodeValue = t;
  }
  const els = root.querySelectorAll ? [root, ...root.querySelectorAll('[title],[placeholder],[aria-label],[alt]')] : [];
  for (const el of els) {
    if (!el.getAttribute) continue;
    for (const a of TEXT_ATTRS) {
      const v = el.getAttribute(a);
      if (v) { const t = tx(v); if (t !== v) el.setAttribute(a, t); }
    }
  }
}
