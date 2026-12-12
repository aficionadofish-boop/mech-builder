// The chosen frame drawn on the blueprint. Its outline is a glass: installed parts pour in from the bottom
// as coloured layers, and the fill level is space used / space max measured by AREA of the silhouette.
// Hardpoints sit on the outline; a legend beside the mech names each layer with a leader line.
import { h, s, clear, loadSvg, fitToHull } from '../ui/dom.js';
import { weaponName } from '../names.js';
import { getState } from '../state.js';

const CAT_ORDER = { core: 0, internal: 1, ranged: 2, melee: 3, amp: 4 };
const SHADES = [0, 18, -14, 30, -24, 9, -6];   // per-part lightness shifts inside one category

export function createCenterpiece(data, { onSlotClick, onHoverUid, onPickFrame, onDrop = () => {}, getMoveUid = () => null }) {
  const root = h('div', { class: 'centerpiece' });

  // Dragging a weapon from one hardpoint to another (pointer events; a short press is a click).
  let drag = null, suppressClick = false;
  function startDrag(e, slot, item) {
    if (e.button !== 0) return;
    e.preventDefault();   // no text selection while dragging
    drag = { uid: item.uid, kind: slot.kind, from: slot.id, x: e.clientX, y: e.clientY, moved: false, ghost: null, label: weaponName(item.part, item.grade) };
  }
  window.addEventListener('pointermove', e => {
    if (!drag) return;
    if (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 6) return;
    if (!drag.moved) {
      drag.moved = true;
      drag.ghost = h('div', { class: 'hp-ghost' }, drag.label);
      document.body.append(drag.ghost);
      svg?.querySelectorAll('.hardpoint').forEach(g => {
        const same = g.classList.contains(drag.kind) && g.dataset.slot !== drag.from;
        g.classList.toggle('legal', same && g.classList.contains('empty'));
        g.classList.toggle('swap', same && g.classList.contains('filled'));
      });
    }
    drag.ghost.style.transform = `translate(${e.clientX + 12}px, ${e.clientY + 10}px)`;
    const over = document.elementFromPoint(e.clientX, e.clientY)?.closest?.('.hardpoint');
    svg?.querySelectorAll('.hardpoint').forEach(g => g.classList.toggle('drop-over', g === over && (g.classList.contains('legal') || g.classList.contains('swap'))));
  });
  window.addEventListener('pointerup', e => {
    if (!drag) return;
    const d = drag;
    drag = null;
    if (!d.moved) return;
    d.ghost?.remove();
    suppressClick = true;
    setTimeout(() => { suppressClick = false; }, 0);
    const over = document.elementFromPoint(e.clientX, e.clientY)?.closest?.('.hardpoint');
    svg?.querySelectorAll('.hardpoint').forEach(g => g.classList.remove('legal', 'swap', 'drop-over'));
    if (over && over.dataset.slot !== d.from && over.classList.contains(d.kind)) onDrop(d.uid, over.dataset.slot);
  });

  // Empty state: the three frames to choose from.
  const choices = h('div', { class: 'frame-choices' });
  for (const f of data.frames) {
    const art = h('div', { class: 'choice-art' });
    loadSvg(f.art).then(svg => { prepArt(svg); art.append(svg); requestAnimationFrame(() => fitToHull(svg, 24)); });
    choices.append(h('button', { type: 'button', class: 'frame-choice', onclick: () => onPickFrame(f.id) },
      art,
      h('span', { class: 'choice-name' }, f.name),
      h('span', { class: 'choice-blurb' }, f.blurb),
      h('span', { class: 'choice-stats' }, `${f.space} space · ${f.gimbal} gimbal · move ${f.move} · ${f.cost} cr`)));
  }
  const empty = h('div', { class: 'centerpiece-empty' }, h('p', { class: 'chalk-title' }, 'Pick a frame'), choices);

  const mechBox = h('div', { class: 'cp-mech' });
  const legend = h('div', { class: 'cp-legend' });
  const leaders = s('svg', { class: 'cp-leaders', 'aria-hidden': 'true' });
  const stage = h('div', { class: 'cp-stage' }, leaders, mechBox, legend);
  root.append(empty, stage);

  let svg = null, frameId = null, profile = null;
  let prevTops = new Map(), lastFrame = null, lastLayers = [];

  async function ensureFrame(id) {
    if (id === frameId) return svg;
    frameId = id;
    if (!id) { svg?.remove(); svg = null; profile = null; return null; }
    const el = await loadSvg(data.frame[id].art);
    if (frameId !== id) return svg;
    svg?.remove();
    svg = el;
    svg.classList.add('mech-svg', 'draw-in');
    prepArt(svg);
    // Layers go between the hull and the ruled lines; marks and hardpoints on top.
    const lines = svg.querySelector('#lines');
    const clipId = `glass-${id}`;
    const clip = s('clipPath', { id: clipId });
    svg.querySelectorAll('#hull path').forEach(p => clip.append(s('path', { d: p.getAttribute('d') })));
    svg.prepend(s('defs', null, clip));
    svg.insertBefore(s('g', { class: 'glass', 'clip-path': `url(#${clipId})` }), lines);
    svg.append(s('g', { class: 'mark-layer' }), s('g', { class: 'hp-layer' }));
    mechBox.append(svg);
    profile = measure(svg);
    return svg;
  }

  async function render(report) {
    const st = getState();
    empty.hidden = !!report.frame;
    stage.hidden = !report.frame;
    root.classList.toggle('has-frame', !!report.frame);
    const el = await ensureFrame(report.frame?.id ?? null);
    if (!el || !report.frame || !profile) return;
    const frameChanged = lastFrame !== report.frame.id;
    lastFrame = report.frame.id;
    drawGlass(el, report, frameChanged);
    drawHardpoints(el, report, st);
    drawLegend(report);
    requestAnimationFrame(drawLeaders);
  }

  function drawGlass(el, report, frameChanged) {
    const glassG = clear(el.querySelector('.glass'));
    const marks = clear(el.querySelector('.mark-layer'));
    const frame = report.frame;
    const glass = Math.max(frame.space, report.capacity);
    const { vx, vw, bottomY } = profile;
    const x0 = vx - 80, x1 = vx + vw + 80;

    // Layers: grouped by category (core at the bottom), install order inside a category.
    const items = [...report.items].filter(it => it.st.space > 0)
      .sort((a, b) => CAT_ORDER[a.part.cat] - CAT_ORDER[b.part.cat] || a.uid - b.uid);
    const shadeIdx = {};
    let acc = 0;
    const layers = items.map(it => {
      const s0 = acc, s1 = acc + it.st.space;
      acc = s1;
      const k = shadeIdx[it.part.cat] = (shadeIdx[it.part.cat] ?? -1) + 1;
      return {
        it, s0, s1,
        yBottom: levelY(profile, Math.min(1, s0 / glass)),
        yTop: levelY(profile, Math.min(1, s1 / glass)),
        color: shade(data.category[it.part.cat].color, SHADES[k % SHADES.length]),
        over: s1 > report.capacity
      };
    });
    lastLayers = layers;

    // Space the bulkhead takes: a hatched band at the very top of the glass.
    if (report.capacity < glass) {
      const yCap = levelY(profile, report.capacity / glass), yFull = levelY(profile, 1);
      glassG.append(s('rect', { class: 'lost-space', x: x0, y: yFull - 40, width: x1 - x0, height: yCap - yFull + 40 }));
      glassG.append(s('line', { class: 'lost-line', x1: x0, y1: yCap, x2: x1, y2: yCap }));
    }

    // Draw from the top layer down, so each lower layer's wavy surface sits over the one above.
    const top = layers.length - 1;
    for (let i = top; i >= 0; i--) {
      const L = layers[i];
      const thin = L.yBottom - L.yTop;
      const amp = Math.min(3.2, Math.max(0.8, thin / 3));
      const wave = wavePath(x0, x1, L.yTop, amp, 38 + (i % 3) * 7, i * 1.7);
      const bad = L.it.problems.length || L.over;
      const unpowered = !bad && (L.it.wouldSwitchOff || (!L.it.on && L.it.st.power > 0 && !L.it.part.defaultOff));
      const g = s('g', {
        class: ['layer', `cat-${L.it.part.cat}`, bad ? 'bad' : '', unpowered ? 'unpowered' : '', i === top ? 'surface' : ''],
        dataset: { uid: L.it.uid }, style: `--c:${L.color}`
      });
      const inner = s('g', { class: 'slosh' });
      const body = `${wave} L${x1} ${bottomY + 900} L${x0} ${bottomY + 900} Z`;
      inner.append(s('path', { class: 'liquid', d: body }));
      // Errors: red hatching over the layer's band; parts that get switched off: grey hatching.
      if (bad || unpowered) inner.append(s('path', { class: bad ? 'layer-err' : 'layer-off', d: body }));
      inner.append(s('path', { class: 'meniscus', d: wave }));
      const why = bad ? `: ${L.it.problems.join(' · ') || 'over the space limit'}` : unpowered ? (L.it.wouldSwitchOff ? ': switch off (over power)' : ': switched off') : '';
      g.append(inner, s('title', null, `${labelOf(L.it)}: ${L.it.st.space} space${why}`));
      g.addEventListener('mouseenter', () => onHoverUid(L.it.uid));
      g.addEventListener('mouseleave', () => onHoverUid(null));
      // Pour: start where the layer was (or at its own floor when new), then ease to the new level.
      const from = frameChanged ? bottomY : (prevTops.has(L.it.uid) ? prevTops.get(L.it.uid) : L.yBottom);
      const dy = from - L.yTop;
      if (Math.abs(dy) > 0.5) {
        g.style.transform = `translateY(${dy}px)`;
        requestAnimationFrame(() => requestAnimationFrame(() => { g.classList.add('pouring'); g.style.transform = 'translateY(0px)'; }));
      }
      glassG.append(g);
    }
    prevTops = new Map(layers.map(L => [L.it.uid, L.yTop]));

    // Fill mark: a ruled line across the glass at the level, with "used / max".
    const used = report.spaceUsed;
    const fillY = levelY(profile, Math.min(1, used / glass));
    const { left, right } = profile.span;
    marks.append(
      s('line', { class: ['fill-mark', used > report.capacity ? 'bad' : ''], x1: left - 26, y1: fillY, x2: right + 26, y2: fillY }),
      s('path', { class: 'fill-tick', d: `M${left - 26} ${fillY - 7} L${left - 26} ${fillY + 7} M${right + 26} ${fillY - 7} L${right + 26} ${fillY + 7}` })
    );
    const txt = `${used} / ${report.capacity}${used > report.capacity ? ' over' : used === report.capacity ? ' full' : ''}`;
    // Label sits on the centre line just above the level, clear of the hardpoint tags at the sides.
    const w = txt.length * 8.4 + 14, cx = (left + right) / 2;
    marks.append(s('rect', { class: 'fill-chip', x: cx - w / 2, y: fillY - 27, width: w, height: 22, rx: 4 }));
    marks.append(s('text', { class: 'fill-label', x: cx, y: fillY - 11 }, txt));
  }

  function drawHardpoints(el, report, st) {
    const layer = clear(el.querySelector('.hp-layer'));
    for (const slot of report.slots) {
      const a = el.querySelector(`#${slot.id}`);
      if (!a) continue;
      const cx = +a.getAttribute('cx'), cy = +a.getAttribute('cy');
      const tx = +a.dataset.tx, ty = +a.dataset.ty;
      const item = slot.uid ? report.items.find(i => i.uid === slot.uid) : null;
      const target = st.ui.targetSlot === slot.id;
      // Pick-up mode: the weapon being moved, and where it may go.
      const moving = getMoveUid();
      const movingItem = moving != null ? report.items.find(i => i.uid === moving) : null;
      const movingKind = movingItem ? (movingItem.part.mount === 'gimbal' ? 'gimbal' : 'hand') : null;
      const isMoving = item && item.uid === moving;
      const g = s('g', {
        class: ['hardpoint', slot.kind, item ? 'filled' : 'empty', target ? 'target' : '', isMoving ? 'moving' : '',
          movingKind === slot.kind && !isMoving ? (item ? 'swap' : 'legal') : '', item?.wouldSwitchOff ? 'shed' : ''],
        dataset: item ? { slot: slot.id, uid: item.uid } : { slot: slot.id },
        tabindex: 0, role: 'button', 'aria-label': `${slot.label}${item ? ': ' + item.part.name + '. Click or drag to move it' : ', empty'}`
      });
      g.addEventListener('click', () => { if (!suppressClick) onSlotClick(slot, item); });
      if (item) g.addEventListener('pointerdown', e => startDrag(e, slot, item));
      g.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSlotClick(slot, item); } });
      if (item) {
        g.style.setProperty('--c', data.category[item.part.cat].color);
        g.addEventListener('mouseenter', () => onHoverUid(item.uid));
        g.addEventListener('mouseleave', () => onHoverUid(null));
      }
      const tagW = +(el.dataset.tagW || 160), tagH = +(el.dataset.tagH || 44);
      const ex = tx < cx ? tx + tagW / 2 : tx - tagW / 2;
      g.append(s('path', { class: 'hp-leader', d: `M${cx} ${cy} L${ex + (tx < cx ? 14 : -14)} ${ty} L${ex} ${ty}` }));
      g.append(s('circle', { class: 'hp-ring', cx, cy, r: 13 }));
      g.append(s('circle', { class: 'hp-core', cx, cy, r: 5.5 }));
      const fo = s('foreignObject', { x: tx - tagW / 2, y: ty - tagH / 2, width: tagW, height: tagH, class: 'hp-fo' });
      const slotText = item?.problems.length ? `✕ ${item.problems[0]}`
        : isMoving ? 'Moving: click a target' : movingKind === slot.kind ? (item ? `${slot.label} · swap` : `${slot.label} · drop here`)
          : item?.wouldSwitchOff ? 'Switch off' : slot.label;
      fo.append(h('div', { class: ['hp-tag', item ? '' : 'empty', item?.problems.length ? 'bad' : '', item?.wouldSwitchOff ? 'shed' : ''] },
        h('span', { class: 'hp-slot', title: item?.problems.join(' · ') || '' }, slotText),
        h('span', { class: 'hp-name' }, item ? weaponName(item.part, item.grade) : (slot.kind === 'hand' ? 'Fixed or melee' : 'Gimbal weapon'))));
      g.append(fo);
      layer.append(g);
    }
  }

  function drawLegend(report) {
    clear(legend);
    const glass = Math.max(report.frame.space, report.capacity);
    legend.append(h('div', { class: 'lg-head' }, h('span', null, 'Space'), h('b', null, `${report.spaceUsed} / ${report.capacity}`)));
    const list = h('ul', { class: 'lg-list' });
    if (report.capacity < glass) {
      list.append(h('li', { class: 'lg-item lost', dataset: { key: 'lost' } },
        h('span', { class: 'lg-swatch' }), h('span', { class: 'lg-name' }, `${report.bulk.name} bulkhead`), h('span', { class: 'lg-sp' }, `−${glass - report.capacity}`)));
    }
    for (const L of [...lastLayers].reverse()) {
      const it = L.it;
      list.append(h('li', {
        class: ['lg-item', it.problems.length || L.over ? 'bad' : '', it.free ? 'free' : ''], dataset: { uid: it.uid }, style: `--c:${L.color}`,
        onmouseenter: () => onHoverUid(it.uid), onmouseleave: () => onHoverUid(null),
        title: it.problems.join(' · ')
      }, h('span', { class: 'lg-swatch' }), h('span', { class: 'lg-name' }, labelOf(it)), h('span', { class: 'lg-sp' }, String(it.st.space))));
    }
    if (!lastLayers.length) list.append(h('li', { class: 'lg-empty' }, 'Empty. Parts pour in from the bottom as you fit them.'));
    legend.append(list);
  }

  // Leader lines from each layer's right edge to its legend entry (HTML overlay, below the mech).
  function drawLeaders() {
    clear(leaders);
    if (!svg || !profile || stage.hidden) return;
    const sb = stage.getBoundingClientRect();
    leaders.setAttribute('viewBox', `0 0 ${sb.width} ${sb.height}`);
    leaders.setAttribute('width', sb.width); leaders.setAttribute('height', sb.height);
    const ctm = svg.getScreenCTM();
    if (!ctm) return;
    const pt = svg.createSVGPoint();
    const toStage = (x, y) => { pt.x = x; pt.y = y; const p = pt.matrixTransform(ctm); return [p.x - sb.left, p.y - sb.top]; };
    const items = legend.querySelectorAll('.lg-item');
    const layerByUid = new Map(lastLayers.map(L => [String(L.it.uid), L]));
    const bendX = legend.getBoundingClientRect().left - sb.left - 22;
    items.forEach(li => {
      let midY;
      if (li.dataset.key === 'lost') midY = (levelY(profile, 1) + levelY(profile, getStateCapFrac())) / 2;
      else {
        const L = layerByUid.get(li.dataset.uid);
        if (!L) return;
        midY = (L.yTop + Math.min(L.yBottom, profile.bottomY)) / 2;
      }
      const rx = profile.rightAt(midY) + 6;
      const [ax, ay] = toStage(rx, midY);
      const lb = li.getBoundingClientRect();
      const lx = lb.left - sb.left - 4, ly = lb.top - sb.top + lb.height / 2;
      const color = li.classList.contains('lost') ? 'rgba(234,242,255,.8)' : getComputedStyle(li).getPropertyValue('--c');
      leaders.append(
        s('path', { class: 'leader', d: `M${ax} ${ay} L${Math.max(ax + 10, bendX)} ${ay} L${lx} ${ly}` }),
        s('circle', { class: 'leader-dot', cx: ax, cy: ay, r: 3, style: `fill:${color}` })
      );
    });
  }
  let capFrac = 1;
  const getStateCapFrac = () => capFrac;
  const origRender = render;

  function highlight(uid) {
    if (!svg) return;
    svg.querySelectorAll('.layer, .hardpoint').forEach(m => m.classList.toggle('hl', uid != null && m.dataset.uid == uid));
    legend.querySelectorAll('.lg-item').forEach(m => m.classList.toggle('hl', uid != null && m.dataset.uid == uid));
  }
  function showLegal(kind) {
    if (!svg) return;
    svg.querySelectorAll('.hardpoint').forEach(g => g.classList.toggle('legal', !!kind && g.classList.contains(kind) && g.classList.contains('empty')));
  }

  new ResizeObserver(() => requestAnimationFrame(drawLeaders)).observe(root);
  return {
    el: root,
    render: async r => { if (r.frame) capFrac = r.capacity / Math.max(r.frame.space, r.capacity); return origRender(r); },
    highlight, showLegal
  };
}

// Chalk filter on the ruled strokes of any mech art (centrepiece and thumbnails).
export function prepArt(svg) {
  svg.querySelector('#lines')?.setAttribute('filter', 'url(#chalk)');
  svg.querySelector('#construct')?.setAttribute('filter', 'url(#chalk)');
}

function labelOf(it) { return it.part.names ? weaponName(it.part, it.grade) : it.part.name; }

// Rasterises the hull once: per-row filled width and right edge, cumulative area from the bottom.
function measure(svg) {
  const [vx, vy, vw, vh] = svg.getAttribute('viewBox').split(/[\s,]+/).map(Number);
  const W = Math.ceil(vw), H = Math.ceil(vh);
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const ctx = c.getContext('2d');
  ctx.translate(-vx, -vy);
  svg.querySelectorAll('#hull path').forEach(p => ctx.fill(new Path2D(p.getAttribute('d'))));
  const img = ctx.getImageData(0, 0, W, H).data;
  const count = new Float64Array(H), right = new Float64Array(H), leftA = new Float64Array(H);
  let top = H, bottom = 0, minL = W, maxR = 0;
  for (let r = 0; r < H; r++) {
    let n = 0, rr = -1, ll = -1;
    for (let x = 0; x < W; x++) {
      if (img[(r * W + x) * 4 + 3] > 127) { n++; rr = x; if (ll < 0) ll = x; }
    }
    count[r] = n; right[r] = rr; leftA[r] = ll;
    if (n) { top = Math.min(top, r); bottom = r; minL = Math.min(minL, ll); maxR = Math.max(maxR, rr); }
  }
  const cum = new Float64Array(H + 1); // cum[r] = area of rows r..H-1
  for (let r = H - 1; r >= 0; r--) cum[r] = cum[r + 1] + count[r];
  return {
    vx, vy, vw, vh, cum, total: cum[0], topY: vy + top, bottomY: vy + bottom + 1,
    span: { left: vx + minL, right: vx + maxR },
    rightAt(y) {
      let r = Math.round(y - vy);
      for (let d = 0; d < 40; d++) {
        for (const k of [r - d, r + d]) if (k >= 0 && k < H && right[k] >= 0 && count[k]) return vx + right[k];
      }
      return vx + maxR;
    }
  };
}

// Y where the filled area from the bottom reaches fraction f of the silhouette's area.
function levelY(p, f) {
  const target = f * p.total;
  let lo = 0, hi = p.cum.length - 1;           // cum is non-increasing
  while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (p.cum[mid] >= target) lo = mid; else hi = mid - 1; }
  // interpolate inside row lo
  const rowArea = p.cum[lo] - p.cum[lo + 1] || 1;
  const frac = (p.cum[lo] - target) / rowArea;
  return p.vy + lo + Math.min(1, Math.max(0, frac));
}

function wavePath(x0, x1, y, amp, len, phase) {
  const half = len / 2;
  let x = x0 - ((phase * 13) % len);
  let d = `M${x.toFixed(1)} ${y.toFixed(1)}`;
  for (let k = 0; x < x1; k++, x += half) {
    const cy = y + (k % 2 ? -2 : 2) * amp;
    d += ` Q${(x + half / 2).toFixed(1)} ${cy.toFixed(1)} ${(x + half).toFixed(1)} ${y.toFixed(1)}`;
  }
  return d;
}

function shade(hex, pct) {
  if (!pct) return hex;
  const mix = pct > 0 ? 'white' : 'black';
  return `color-mix(in srgb, ${hex} ${100 - Math.abs(pct)}%, ${mix})`;
}
