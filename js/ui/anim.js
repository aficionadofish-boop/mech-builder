// Small animation helpers: number tweens and floating "+10" deltas.
import { h, signed } from './dom.js';
import { tx } from './text.js';

const reduce = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// Count an element's text from one number to another.
export function tweenNumber(el, from, to, { duration = 600, format = String } = {}) {
  if (!el) return;
  if (from === to || reduce()) { el.textContent = format(to); return; }
  const t0 = performance.now();
  const step = now => {
    const k = Math.min(1, (now - t0) / duration);
    const e = 1 - Math.pow(1 - k, 3);
    el.textContent = format(Math.round(from + (to - from) * e));
    if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

// A "+10" chip that slides into the anchor element and fades out.
export function floatDelta(anchor, delta, { unit = '', good = delta > 0 } = {}) {
  if (!anchor || !delta || reduce()) return;
  const chip = h('span', { class: ['float-delta', good ? 'good' : 'bad'] }, `${signed(delta)}${unit}`);
  anchor.style.position ||= 'relative';
  anchor.append(chip);
  chip.addEventListener('animationend', () => chip.remove());
}

// Shake an element to say "no".
export function shake(el) {
  if (!el) return;
  el.classList.remove('shake');
  void el.offsetWidth;
  el.classList.add('shake');
}

// A toast near the top of the screen.
let toastTimer;
export function toast(text, kind = 'warn') {
  let el = document.getElementById('toast');
  if (!el) { el = h('div', { id: 'toast', role: 'status' }); document.body.append(el); }
  el.className = `toast ${kind} show`;
  el.textContent = tx(text);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2600);
}
