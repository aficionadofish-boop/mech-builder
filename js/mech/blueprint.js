// Blueprint planning paper: dark blue sheet, fine grid with heavier major lines, paper grain,
// faded edges, a drawing border with zone letters and numbers. Redrawn at pixel size on resize.
import { s, clear } from '../ui/dom.js';

export function createBlueprint(host) {
  const svg = s('svg', { class: 'blueprint', 'aria-hidden': 'true' });
  host.prepend(svg);
  let lastW = 0, lastH = 0;

  function draw() {
    const W = Math.round(host.clientWidth), H = Math.round(host.clientHeight);
    if (!W || !H || (W === lastW && H === lastH)) return;
    lastW = W; lastH = H;
    clear(svg);
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.setAttribute('width', W); svg.setAttribute('height', H);
    const minor = 14, major = minor * 5;

    svg.append(s('defs', null,
      s('pattern', { id: 'bp-minor', width: minor, height: minor, patternUnits: 'userSpaceOnUse' },
        s('path', { d: `M${minor} 0 L0 0 0 ${minor}`, fill: 'none', stroke: 'rgba(190,220,255,.11)', 'stroke-width': 0.7 })),
      s('pattern', { id: 'bp-major', width: major, height: major, patternUnits: 'userSpaceOnUse' },
        s('path', { d: `M${major} 0 L0 0 0 ${major}`, fill: 'none', stroke: 'rgba(190,220,255,.24)', 'stroke-width': 1.1 })),
      s('radialGradient', { id: 'bp-fade', cx: '.5', cy: '.48', r: '.75' },
        s('stop', { offset: '.55', 'stop-color': '#04101f', 'stop-opacity': 0 }),
        s('stop', { offset: '1', 'stop-color': '#04101f', 'stop-opacity': 0.62 })),
      s('linearGradient', { id: 'bp-base', x1: 0, y1: 0, x2: 0.3, y2: 1 },
        s('stop', { offset: 0, 'stop-color': '#17447a' }),
        s('stop', { offset: 1, 'stop-color': '#0f3361' }))
    ));

    svg.append(
      s('rect', { width: W, height: H, fill: 'url(#bp-base)' }),
      s('rect', { width: W, height: H, filter: 'url(#paper-grain)' }),
      s('rect', { width: W, height: H, fill: 'url(#bp-minor)' }),
      s('rect', { width: W, height: H, fill: 'url(#bp-major)' }),
      s('rect', { width: W, height: H, filter: 'url(#paper-mottle)' }),
      s('rect', { width: W, height: H, fill: 'url(#bp-fade)' })
    );

    // Drawing border with zone markers, as on an engineering sheet.
    const b = s('g', { class: 'bp-border' });
    const m = 9, m2 = 22;
    b.append(s('rect', { x: m, y: m, width: W - m * 2, height: H - m * 2 }));
    b.append(s('rect', { x: m2, y: m2, width: W - m2 * 2, height: H - m2 * 2, class: 'inner' }));
    const cols = Math.max(4, Math.round(W / 160)), rows = Math.max(3, Math.round(H / 160));
    for (let i = 1; i < cols; i++) {
      const x = m2 + ((W - m2 * 2) / cols) * i;
      b.append(s('line', { x1: x, y1: m, x2: x, y2: m2 }), s('line', { x1: x, y1: H - m2, x2: x, y2: H - m }));
    }
    for (let i = 0; i < cols; i++) {
      const x = m2 + ((W - m2 * 2) / cols) * (i + 0.5);
      b.append(s('text', { x, y: m + 10 }, String(i + 1)), s('text', { x, y: H - m - 3 }, String(i + 1)));
    }
    for (let i = 1; i < rows; i++) {
      const y = m2 + ((H - m2 * 2) / rows) * i;
      b.append(s('line', { x1: m, y1: y, x2: m2, y2: y }), s('line', { x1: W - m2, y1: y, x2: W - m, y2: y }));
    }
    for (let i = 0; i < rows; i++) {
      const y = m2 + ((H - m2 * 2) / rows) * (i + 0.5) + 4;
      const L = String.fromCharCode(65 + i);
      b.append(s('text', { x: m + 6.5, y }, L), s('text', { x: W - m - 6.5, y }, L));
    }
    svg.append(b);
  }

  new ResizeObserver(() => draw()).observe(host);
  draw();
  return { redraw: () => { lastW = 0; draw(); } };
}
