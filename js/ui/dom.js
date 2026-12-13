// Tiny DOM helpers: h() for HTML, s() for SVG. No framework.
// Text and the title/placeholder/aria-label/alt attributes pass through tx() (page text replacements, ui/text.js).
import { tx, TEXT_ATTRS, translateTree } from './text.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

function apply(el, attrs) {
  if (!attrs) return el;
  for (const [k, v] of Object.entries(attrs)) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'class') el.setAttribute('class', Array.isArray(v) ? v.filter(Boolean).join(' ') : v);
    else if (k === 'style' && typeof v === 'object') {
      for (const [p, pv] of Object.entries(v)) {
        if (p.startsWith('--')) el.style.setProperty(p, pv); else el.style[p] = pv;
      }
    }
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'html') { el.innerHTML = v; translateTree(el); }
    else if (TEXT_ATTRS.includes(k) && typeof v === 'string') el.setAttribute(k, tx(v));
    else el.setAttribute(k, v === true ? '' : v);
  }
  return el;
}

function append(el, children) {
  for (const c of children.flat(Infinity)) {
    if (c === null || c === undefined || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(tx(String(c))));
  }
  return el;
}

export function h(tag, attrs, ...children) {
  return append(apply(document.createElement(tag), attrs), children);
}

export function s(tag, attrs, ...children) {
  return append(apply(document.createElementNS(SVG_NS, tag), attrs), children);
}

export function clear(el) {
  while (el.firstChild) el.removeChild(el.firstChild);
  return el;
}

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

// Fetch an SVG file and return it as an inline <svg> element (so CSS and filters reach it).
const svgCache = new Map();
export async function loadSvg(url) {
  if (!svgCache.has(url)) {
    svgCache.set(url, fetch(url).then(r => r.text()));
  }
  const text = await svgCache.get(url);
  const doc = new DOMParser().parseFromString(text, 'image/svg+xml');
  return document.importNode(doc.documentElement, true);
}

// Seeded random (mulberry32) so generated scratches stay the same between renders.
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const signed = n => (n > 0 ? `+${n}` : n < 0 ? `−${Math.abs(n)}` : '0');

// Crop an inline mech SVG's viewBox to its hull (for thumbnails). Call after it is in the DOM.
// Hidden thumbnails have no box yet: retry for a while, then again when shown (see mech/view.js onShow).
export function fitToHull(svg, pad = 12, tries = 30) {
  const hull = svg.querySelector('#hull');
  if (!hull) return;
  const b = hull.getBBox();
  if (!b.width) { if (tries > 0) setTimeout(() => fitToHull(svg, pad, tries - 1), 200); return; }
  svg.setAttribute('viewBox', `${b.x - pad} ${b.y - pad} ${b.width + pad * 2} ${b.height + pad * 2}`);
}
