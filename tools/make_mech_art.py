"""Generates art/mechs/{light,medium,heavy}.svg: chalk-and-ruler blueprint silhouettes.

Each shape is a polygon; right-side limbs are mirrored to the left (centre x = 400).
Output contract (used by js/mech/centerpiece.js):
  #hull       closed <path>s, no transforms: the glass the space fill pours into (also the clip)
  #lines      ruled chalk lines, one per polygon edge, overshooting the corners
  #construct  construction lines and dimension marks
  #anchors    <circle> per hardpoint (hand-L, hand-R, gimbal-1..N), data-tx / data-ty = tag centre
Run: python tools/make_mech_art.py   (from the site folder)
"""
import random
from pathlib import Path

CX = 400
TAG_W, TAG_H = 172, 46
TAG_GAP = 18


def mirror(poly):
    return [(2 * CX - x, y) for x, y in poly]


def half(poly):
    """Centre piece from its right half (first and last points on the centre line)."""
    left = [(2 * CX - x, y) for x, y in reversed(poly[1:-1])]
    return poly + left


FRAMES = {
    'light': {
        'centre': [
            half([(400, 150), (420, 152), (434, 166), (424, 182), (400, 188)]),                 # head wedge
            half([(400, 192), (436, 196), (464, 212), (470, 238), (450, 288), (428, 318), (400, 324)]),  # chest
            half([(400, 328), (424, 332), (436, 350), (414, 366), (400, 368)]),                 # pelvis
        ],
        'side': [
            [(444, 204), (478, 146), (468, 210)],                                               # thruster fin
            [(466, 206), (506, 198), (530, 222), (520, 248), (482, 252)],                       # shoulder plate
            [(498, 252), (518, 252), (522, 312), (506, 320), (496, 312)],                       # upper arm
            [(504, 320), (526, 318), (538, 384), (520, 394), (506, 386)],                       # forearm
            [(512, 394), (536, 392), (540, 414), (518, 420)],                                   # hand
            # Digitigrade leg seen from the front: every segment steps slightly outward, never back in.
            [(414, 356), (440, 350), (464, 444), (448, 456), (426, 448)],                       # thigh
            [(442, 450), (466, 448), (474, 560), (456, 568), (446, 556)],                       # shin, down to the hock
            [(452, 566), (474, 562), (482, 638), (462, 644)],                                   # metatarsal (raised heel)
            [(446, 640), (490, 636), (504, 658), (436, 660)],                                   # foot, toes splayed out
        ],
        'joints': [(455, 450, 9), (464, 564, 7)],
        'details': [[(434, 200), (400, 246), (366, 200)], [(452, 284), (348, 284)]],
        'side_details': [[(482, 212), (518, 236)]],
        'anchors': {'gimbal-2': (506, 204), 'hand-R': (526, 406)},
    },
    'medium': {
        'centre': [
            half([(400, 108), (424, 112), (438, 132), (428, 152), (400, 158)]),                 # head
            half([(400, 162), (452, 166), (494, 190), (502, 218), (486, 264), (458, 302), (436, 332), (400, 340)]),  # chest
            half([(400, 344), (432, 346), (448, 366), (436, 392), (412, 402), (400, 402)]),     # pelvis
        ],
        'side': [
            [(488, 176), (540, 168), (568, 194), (562, 232), (522, 244), (498, 224)],           # pauldron
            [(530, 240), (556, 236), (562, 314), (540, 324), (528, 316)],                       # upper arm
            [(534, 322), (568, 318), (578, 400), (552, 412), (536, 404)],                       # forearm
            [(542, 410), (574, 406), (578, 436), (548, 442)],                                   # hand
            [(412, 398), (452, 388), (472, 404), (464, 494), (434, 502), (418, 492)],           # thigh
            [(428, 498), (468, 494), (476, 514), (454, 528), (430, 520)],                       # knee plate
            [(432, 522), (472, 516), (478, 604), (464, 644), (440, 646), (430, 604)],           # shin
            [(420, 644), (482, 642), (498, 668), (412, 670)],                                   # foot
        ],
        'extra': [[(446, 150), (476, 146), (482, 166), (452, 170)]],                            # dorsal mount (right only)
        'joints': [(452, 512, 8)],
        'details': [[(452, 170), (400, 216), (348, 170)], [(466, 290), (334, 290)], [(424, 360), (376, 360)]],
        'side_details': [[(506, 186), (556, 222)], [(440, 560), (474, 556)]],
        'anchors': {'gimbal-2': (540, 174), 'gimbal-3': (466, 150), 'hand-R': (560, 424)},
    },
    'heavy': {
        'centre': [
            half([(400, 138), (426, 142), (438, 158), (430, 176), (400, 182)]),                 # head, sunk
            half([(400, 178), (470, 172), (530, 190), (552, 222), (540, 274), (506, 324), (470, 354), (400, 362)]),  # chest
            half([(400, 364), (452, 362), (478, 382), (468, 412), (432, 426), (400, 428)]),     # pelvis
        ],
        'side': [
            [(522, 184), (580, 160), (632, 180), (652, 232), (624, 272), (566, 278), (540, 242)],  # pauldron
            [(590, 274), (628, 270), (636, 352), (604, 364), (588, 352)],                       # upper arm
            [(590, 360), (642, 352), (658, 454), (624, 472), (596, 462)],                       # forearm
            [(600, 468), (650, 460), (656, 496), (608, 502)],                                   # fist
            [(416, 420), (474, 404), (510, 420), (506, 520), (464, 538), (428, 524)],           # thigh
            [(450, 530), (510, 518), (522, 546), (488, 568), (456, 558)],                       # knee
            [(448, 562), (516, 552), (532, 622), (514, 670), (462, 672), (446, 622)],           # shin
            [(430, 670), (532, 666), (556, 702), (416, 706)],                                   # foot
        ],
        'joints': [(486, 546, 10)],
        'details': [[(470, 178), (400, 240), (330, 178)], [(500, 300), (300, 300)], [(440, 394), (360, 394)]],
        'side_details': [[(576, 166), (598, 276)], [(540, 242), (650, 232)], [(454, 600), (522, 594)]],
        'anchors': {'gimbal-2': (594, 166), 'gimbal-4': (506, 184), 'hand-R': (628, 484)},
    },
}

LEFT_OF = {'gimbal-2': 'gimbal-1', 'gimbal-4': 'gimbal-3', 'hand-R': 'hand-L'}


def path_d(poly):
    return 'M' + ' L'.join(f'{x:.1f} {y:.1f}' for x, y in poly) + ' Z'


def ruled_lines(poly, rnd, over=3.6, closed=True):
    out = []
    n = len(poly)
    for i in range(n if closed else n - 1):
        (x1, y1), (x2, y2) = poly[i], poly[(i + 1) % n]
        dx, dy = x2 - x1, y2 - y1
        length = (dx * dx + dy * dy) ** 0.5 or 1
        ux, uy = dx / length, dy / length
        a = over * (0.3 + rnd.random()) if rnd.random() < 0.75 else 0
        b = over * (0.3 + rnd.random()) if rnd.random() < 0.75 else 0
        j = lambda: (rnd.random() - 0.5) * 0.9
        out.append(f'<line x1="{x1 - ux * a + j():.1f}" y1="{y1 - uy * a + j():.1f}" '
                   f'x2="{x2 + ux * b + j():.1f}" y2="{y2 + uy * b + j():.1f}"/>')
    return out


def spread(items, gap):
    """items: list of [y] sorted; push apart to keep `gap` between centres."""
    items.sort(key=lambda t: t[1])
    for i in range(1, len(items)):
        if items[i][1] - items[i - 1][1] < gap:
            items[i][1] = items[i - 1][1] + gap
    return items


def build(name, spec):
    rnd = random.Random(name)
    polys = list(spec['centre'])
    for p in spec['side']:
        polys += [p, mirror(p)]
    polys += spec.get('extra', [])
    xs = [x for p in polys for x, _ in p]
    ys = [y for p in polys for _, y in p]
    x0, x1, y0, y1 = min(xs), max(xs), min(ys), max(ys)

    anchors = dict(spec['anchors'])
    for right, left in LEFT_OF.items():
        if right in anchors:
            x, y = anchors[right]
            anchors[left] = (2 * CX - x, y)
    # Tags: left anchors to the left column, right anchors to the right, spread vertically.
    lx = x0 - TAG_GAP - TAG_W / 2
    rx = x1 + TAG_GAP + TAG_W / 2
    left = spread([[k, v[1] - 34] for k, v in anchors.items() if v[0] < CX - 30], TAG_H + 10)
    right = spread([[k, v[1] - 34] for k, v in anchors.items() if v[0] >= CX - 30], TAG_H + 10)
    tags = {k: (lx, y) for k, y in left}
    tags.update({k: (rx, y) for k, y in right})

    vb_x0 = lx - TAG_W / 2 - 4
    vb_x1 = rx + TAG_W / 2 + 4
    vb_y0 = min(y0 - 34, min(t[1] for t in tags.values()) - TAG_H / 2 - 4)
    vb_y1 = y1 + 50

    hull = '\n    '.join(f'<path class="hull" d="{path_d(p)}"/>' for p in polys)
    lines = []
    for p in polys:
        lines += ruled_lines(p, rnd)
    details = list(spec.get('details', []))
    for d in spec.get('side_details', []):
        details += [d, mirror(d)]
    for d in details:
        lines += [l.replace('<line ', '<line class="d" ') for l in ruled_lines(d, rnd, over=2.0, closed=False)]
    construct = []
    construct.append(f'<line class="c-dash" x1="{CX}" y1="{y0 - 30}" x2="{CX}" y2="{y1 + 24}"/>')
    shoulder_y = min(y for p in spec['side'][:3] for _, y in p) + 6
    construct.append(f'<line class="c-dash" x1="{x0 - 20}" y1="{shoulder_y}" x2="{x1 + 20}" y2="{shoulder_y}"/>')
    # width dimension under the feet
    dy = y1 + 32
    construct.append(f'<line x1="{x0}" y1="{dy}" x2="{x1}" y2="{dy}"/>')
    for x in (x0, x1):
        construct.append(f'<line x1="{x}" y1="{dy - 9}" x2="{x}" y2="{dy + 9}"/>')
    construct.append(f'<path d="M{x0 + 12} {dy - 5} L{x0} {dy} L{x0 + 12} {dy + 5} M{x1 - 12} {dy - 5} L{x1} {dy} L{x1 - 12} {dy + 5}"/>')
    construct.append(f'<text x="{CX}" y="{dy + 22}">W</text>')
    # height dimension on the right of the body (inside the tag gap)
    hx = x1 + 9
    construct.append(f'<line x1="{hx}" y1="{y0}" x2="{hx}" y2="{y1}"/>')
    for y in (y0, y1):
        construct.append(f'<line x1="{hx - 8}" y1="{y}" x2="{hx + 8}" y2="{y}"/>')
    construct.append(f'<path d="M{hx - 5} {y0 + 12} L{hx} {y0} L{hx + 5} {y0 + 12} M{hx - 5} {y1 - 12} L{hx} {y1} L{hx + 5} {y1 - 12}"/>')
    construct.append(f'<text x="{hx + 14}" y="{(y0 + y1) / 2 + 5}">H</text>')
    for jx, jy, r in spec.get('joints', []):
        for x in (jx, 2 * CX - jx):
            construct.append(f'<circle cx="{x}" cy="{jy}" r="{r}"/>')
            construct.append(f'<line x1="{x - r - 5}" y1="{jy}" x2="{x + r + 5}" y2="{jy}"/>')

    anchor_xml = []
    for k in sorted(anchors):
        x, y = anchors[k]
        tx, ty = tags[k]
        anchor_xml.append(f'<circle id="{k}" cx="{x}" cy="{y}" r="10" data-tx="{tx:.0f}" data-ty="{ty:.0f}"/>')

    svg = f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="{vb_x0:.0f} {vb_y0:.0f} {vb_x1 - vb_x0:.0f} {vb_y1 - vb_y0:.0f}" data-frame="{name}" data-tag-w="{TAG_W}" data-tag-h="{TAG_H}">
  <!-- {name.title()} frame, chalk and ruler on blueprint. Generated by tools/make_mech_art.py; swappable art.
       Contract: #hull (closed paths, the glass and its clip), #lines (ruled strokes), #construct, #anchors. -->
  <style>
    .hull {{ fill: rgba(234,242,255,.06); stroke: none; }}
    #lines line {{ stroke: #eaf2ff; stroke-width: 2.4; stroke-linecap: round; }}
    #lines line.d {{ stroke-width: 1.4; opacity: .7; }}
    #construct * {{ stroke: #eaf2ff; stroke-width: 1; fill: none; opacity: .45; }}
    #construct .c-dash {{ stroke-dasharray: 14 5 3 5; }}
    #construct text {{ fill: #eaf2ff; stroke: none; font: 14px sans-serif; text-anchor: middle; }}
  </style>
  <g id="construct">
    {chr(10).join('    ' + c for c in construct).strip()}
  </g>
  <g id="hull">
    {hull}
  </g>
  <g id="lines">
    {chr(10).join('    ' + l for l in lines).strip()}
  </g>
  <g id="anchors" fill="none">
    {chr(10).join('    ' + a for a in anchor_xml).strip()}
  </g>
</svg>
'''
    out = Path(__file__).resolve().parent.parent / 'art' / 'mechs' / f'{name}.svg'
    out.write_text(svg, encoding='utf-8')
    print(out.name, f'body {x1 - x0}x{y1 - y0}', 'anchors', len(anchors))


for n, s in FRAMES.items():
    build(n, s)
