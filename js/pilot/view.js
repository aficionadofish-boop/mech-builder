// Screen 1: the recruiter's front hall.
import { h, clear, loadSvg } from '../ui/dom.js';
import { tx } from '../ui/text.js';
import { getState, update } from '../state.js';
import { tally } from './tally.js';
import { createChart } from './chart.js';
import { createClipboard } from './clipboard.js';
import { createDesk } from './desk.js';

export function mountPilot(root, data) {
  let previewPilot = null;
  const clipboard = createClipboard(data);
  const desk = createDesk(data);
  const chart = createChart(data, {
    onPreview: hypo => { previewPilot = hypo; renderClipboard(); }
  });

  const figure = h('div', { class: 'figure' });
  const figArt = h('div', { class: 'figure-art' });
  const figTag = h('div', { class: 'figure-tag' });
  figure.append(figArt, h('div', { class: 'figure-shadow' }), figTag);

  const scene = h('div', { class: 'hall' },
    h('div', { class: 'hall-wall' }),
    h('div', { class: 'hall-light' }),
    h('div', { class: 'door' }, h('div', { class: 'door-gap' }), h('div', { class: 'door-frame' }), h('div', { class: 'door-leaf' }, h('span', { class: 'door-handle' }))),
    exitSign(),
    h('div', { class: 'skirting' }),
    h('div', { class: 'floor' }),
    h('div', { class: 'hall-stage' }, figure, chart.el, clipboard.el)
  );

  // Scroll cue: a lit plate at the bottom of the hall that points at the desk; it goes out once the desk is in view.
  const cue = h('button', {
    type: 'button', class: 'scroll-cue', 'aria-label': 'More below: stats, parts, traits, gear, implants, level',
    onclick: () => desk.el.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, h('span', { class: 'led amber on cue-led' }), h('span', { class: 'cue-text' }, 'More below'), h('span', { class: 'cue-sub' }, 'stats · traits · gear · implants · level'),
    h('span', { class: 'cue-arrows', 'aria-hidden': 'true' }, h('i'), h('i'), h('i')));
  scene.append(cue);
  const updateCue = () => {
    const visible = desk.el.getBoundingClientRect().top < window.innerHeight - 60;
    cue.classList.toggle('gone', visible || window.scrollY > 40);
  };
  window.addEventListener('scroll', updateCue, { passive: true });
  window.addEventListener('resize', updateCue);
  requestAnimationFrame(updateCue);

  root.append(scene, desk.el, h('div', { class: 'to-hangar' },
    h('button', { class: 'push amber big-btn', type: 'button', onclick: () => update(s => { s.view = 'mech'; window.scrollTo(0, 0); }) }, 'Continue to the hangar ›')));

  let lastSpecies;
  function renderFigure(t) {
    const sp = t.species;
    figTag.textContent = sp ? sp.name : tx('Pick a species');
    figure.classList.toggle('empty', !sp);
    if ((sp?.id ?? null) === lastSpecies) return;
    lastSpecies = sp?.id ?? null;
    const url = sp ? sp.art : 'art/species/human.svg';
    loadSvg(url).then(svg => {
      clear(figArt).append(svg);
      figArt.classList.remove('swap'); void figArt.offsetWidth; figArt.classList.add('swap');
    });
  }

  function renderClipboard() {
    const t = tally(data, getState().pilot, getState().mech.frame);
    const pv = previewPilot ? tally(data, previewPilot, getState().mech.frame) : null;
    clipboard.render(t, pv);
  }

  function render() {
    const t = tally(data, getState().pilot, getState().mech.frame);
    chart.render();
    renderFigure(t);
    clipboard.render(t, null);
    desk.render(t);
  }

  return { render, onShow: () => requestAnimationFrame(chart.redrawPath) };
}

function exitSign() {
  // Green fire-exit sign: running figure, door, arrow. Flicker and glow are in CSS.
  return h('div', { class: 'exit-sign', 'aria-hidden': 'true', html: `
    <svg viewBox="0 0 220 90">
      <rect x="2" y="2" width="216" height="86" rx="6" class="es-body"/>
      <rect x="10" y="10" width="200" height="70" rx="3" class="es-face"/>
      <g class="es-ink">
        <path d="M150 20 h36 v52 h-36 z" fill="none" stroke-width="5"/>
        <circle cx="122" cy="21" r="7.5"/>
        <g fill="none" stroke-width="7.5" stroke-linecap="round" stroke-linejoin="round">
          <path d="M117 33 L106 53"/>
          <path d="M116 36 L130 44 L140 37"/>
          <path d="M116 36 L102 38 L94 47"/>
          <path d="M106 53 L120 62 L117 77"/>
          <path d="M106 53 L95 66 L82 69"/>
        </g>
        <path d="M24 45 h40 M24 45 l15 -14 M24 45 l15 14" fill="none" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>
      </g>
    </svg>` });
}
