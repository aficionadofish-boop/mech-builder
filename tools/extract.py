"""Extract the rules data for the builder site from the Markdown rules files.

Run with the system Python from anywhere:  python site/tools/extract.py
                     (--check: write nothing, exit 1 if a data file is out of date)
Reads   ../../{building,rules,pilots,origins,traits,implants}.md  (the rules folder)
        ../data/overrides.json     hand-written values that live only in prose (each with a source line)
        ../data/presentation.json  hand-written ids, short labels, art and colours (no rules numbers)
Writes  ../data/{frames,parts,chart,traits,implants,gear,xp,rules}.json

Every number comes from a Markdown table or from overrides.json. The run prints a report:
tables it could not find or parse, cells it could not read, and overrides whose source text moved.
Exit code 1 if anything is listed under ERRORS. Running it twice gives the same files.
"""
import json
import math
import re
import sys
from pathlib import Path

SITE = Path(__file__).resolve().parents[1]
RULES = SITE.parent
DATA = SITE / 'data'

errors = []
notes = []


def err(msg):
    errors.append(msg)


def note(msg):
    notes.append(msg)


# ---------------------------------------------------------------- Markdown

class Table:
    def __init__(self, file, line, heading, headers, rows, context):
        self.file, self.line, self.heading = file, line, heading
        self.headers, self.rows, self.context = headers, rows, context

    def where(self, i=None):
        return f'{self.file}:{self.line + (i + 2 if i is not None else 0)}'

    def col(self, row, *names):
        """Cell by header name (case-insensitive prefix match)."""
        for n in names:
            for k, h in enumerate(self.headers):
                if h.lower() == n.lower():
                    return row[k] if k < len(row) else ''
            for k, h in enumerate(self.headers):
                if h.lower().startswith(n.lower()):
                    return row[k] if k < len(row) else ''
        raise KeyError(f'{self.where()}: no column {names} in {self.headers}')


def clean(s):
    s = s.replace('**', '').replace('`', '').replace('⚠', '')
    return re.sub(r'\s+', ' ', s).strip()


def split_row(line):
    s = line.strip()
    if s.startswith('|'):
        s = s[1:]
    if s.endswith('|'):
        s = s[:-1]
    return [c.strip() for c in s.split('|')]


def read_md(name):
    path = RULES / name
    text = path.read_text(encoding='utf-8')
    lines = text.splitlines()
    tables = []
    heading = ''
    i = 0
    while i < len(lines):
        ln = lines[i]
        if ln.startswith('#'):
            heading = clean(ln.lstrip('#'))
        if ln.strip().startswith('|') and i + 1 < len(lines) and re.match(r'^\s*\|[\s:\-|]+\|\s*$', lines[i + 1]):
            headers = [clean(c) for c in split_row(ln)]
            rows = []
            j = i + 2
            while j < len(lines) and lines[j].strip().startswith('|'):
                rows.append([clean(c) for c in split_row(lines[j])])
                j += 1
            # Text just above the table (back to the heading) helps tell tables apart.
            k = i - 1
            ctx = []
            while k >= 0 and not lines[k].startswith('#') and len(ctx) < 4:
                if lines[k].strip():
                    ctx.append(lines[k].strip())
                k -= 1
            tables.append(Table(name, i + 1, heading, headers, rows, ' '.join(reversed(ctx))))
            i = j
            continue
        i += 1
    version = re.search(r'\(v([\d.]+[a-z]?)', lines[0])
    return {'name': name, 'lines': lines, 'text': text, 'tables': tables,
            'version': version.group(1) if version else '?'}


def find_table(doc, first_header, heading=None, context=None):
    found = [t for t in doc['tables']
             if t.headers and t.headers[0].lower().startswith(first_header.lower())
             and (heading is None or heading.lower() in t.heading.lower())
             and (context is None or context.lower() in t.context.lower())]
    if not found:
        err(f'{doc["name"]}: table "{first_header}" (heading {heading!r}, context {context!r}) not found')
        return None
    if len(found) > 1:
        note(f'{doc["name"]}: {len(found)} tables match "{first_header}" under {heading!r}; using the first ({found[0].where()})')
    return found[0]


# ---------------------------------------------------------------- values

def num(s, where=''):
    """'+3' / '−2' / '12' -> int. '–', '-', '' -> None."""
    t = clean(s).replace('−', '-')
    if t in ('', '–', '-', '—'):
        return None
    m = re.fullmatch(r'([+-]?\d+)(?:\.\d+)?', t)
    if not m:
        err(f'{where}: expected a number, got "{s}"')
        return None
    return int(m.group(1))


def nums(s):
    """'6 / 9 / 12' -> [6, 9, 12] (any separators)."""
    return [int(x) for x in re.findall(r'[+−-]?\d+', s.replace('−', '-'))]


def per_size(s, n):
    """A cell that is either one value or 'a / b / c' for n sizes."""
    if '/' in s:
        parts = [p.strip() for p in s.split('/')]
        if len(parts) != n:
            return None
        return parts
    return [s] * n


def sentence(s):
    """Table prose as a sentence: file references dropped, capital first letter, final period."""
    s = re.sub(r'\s*\((?:[a-z]+\.md|below)[^)]*\)', '', s).strip()
    s = s[:1].upper() + s[1:]
    return s if s.endswith('.') else s + '.'


def slug(s):
    s = re.sub(r'\(.*?\)', '', s)
    s = s.lower().replace('&', 'and')
    s = re.sub(r'[^a-z0-9]+', '-', s).strip('-')
    return s


def first_int(pattern, text, where, default=None, flags=re.I):
    m = re.search(pattern, text, flags)
    if not m:
        if default is None:
            err(f'{where}: pattern {pattern!r} not found in "{text}"')
        return default
    return int(m.group(1))


# ---------------------------------------------------------------- overrides

DOCS = {}
LABELS = {}


def doc_lines(fname):
    if fname not in DOCS:
        DOCS[fname] = (RULES / fname).read_text(encoding='utf-8').splitlines()
    return DOCS[fname]


def check_override(key, entry):
    src = entry.get('src')
    match = entry.get('match')
    if not src or not match:
        err(f'overrides.json {key}: needs "src" and "match"')
        return
    fname, line = src.rsplit(':', 1)
    line = int(line)
    try:
        lines = doc_lines(fname)
    except FileNotFoundError:
        err(f'overrides.json {key}: source file {fname} not found')
        return
    window = '\n'.join(lines[max(0, line - 4): line + 3])
    if match not in window:
        anywhere = [i + 1 for i, l in enumerate(lines) if match in l]
        if anywhere:
            err(f'overrides.json {key}: text moved from {src} to line {anywhere[0]}; update "src"')
        else:
            err(f'overrides.json {key}: "{match}" no longer in {fname}: check the value by hand')


def load_overrides():
    ov = json.loads((DATA / 'overrides.json').read_text(encoding='utf-8'))
    for section, entries in ov.items():
        if section.startswith('_'):
            continue
        for key, entry in entries.items():
            check_override(f'{section}.{key}', entry)
    return ov


# ---------------------------------------------------------------- frames, bulkheads, grades

def extract_frames(b, rules_md, pres, ov):
    R = ov['rules']
    t = find_table(b, 'Frame', heading='Frames')
    frames = []
    if t:
        for i, r in enumerate(t.rows):
            w = t.where(i)
            name = t.col(r, 'Frame')
            fid = name.lower()
            shield = t.col(r, 'Shield')
            imp = t.col(r, 'Improvised')
            m = re.fullmatch(r'(\d+) ([KEX])', imp)
            if not m:
                err(f'{w}: improvised "{imp}"')
            f = {
                'id': fid, 'name': name,
                'space': num(t.col(r, 'Space'), w), 'maxWeapon': t.col(r, 'Max weapon'),
                'gimbal': num(t.col(r, 'Gimbal'), w), 'dodge': num(t.col(r, 'Dodge'), w),
                'move': num(t.col(r, 'Move'), w), 'armor': num(t.col(r, 'Armor'), w),
                'heatShed': num(t.col(r, 'Heat shed'), w),
                'torso': num(t.col(r, 'Torso'), w), 'arm': num(t.col(r, 'Arm'), w), 'leg': num(t.col(r, 'Leg'), w),
                'shield': shield,
                'shields': [] if shield.lower() == 'none' else re.findall(r'\b([SML])\b', shield),
                'improvised': imp,
                'improvisedDmg': int(m.group(1)) if m else None, 'improvisedType': m.group(2) if m else None,
                'cost': num(t.col(r, 'Cost'), w),
                'hands': R['hands']['value'],
                'reactor': 'reactor-' + R['reactorSizeByFrame']['value'][fid].lower(),
                'initiative': R['initiativeSize']['value'][fid],
                'freeTurns': R['freeTurns']['value'][fid],
                'src': w,
            }
            f.update(pres['frames'].get(fid, {}))
            frames.append(f)

    bulks = []
    t = find_table(b, 'Bulkhead', heading='Bulkheads')
    vs_names = {'energy': 'E', 'explosive': 'X', 'kinetic': 'K'}
    if t:
        for i, r in enumerate(t.rows):
            w = t.where(i)
            raw = t.col(r, 'Bulkhead')
            name = pres['bulkheadNames'].get(raw, raw)
            bid = pres['bulkheadIds'].get(name) or slug(name)
            eff = t.col(r, 'Effect')
            e = eff.replace('−', '-')
            cost_s = t.col(r, 'Cost')
            bk = {
                'id': bid, 'name': name, 'effect': eff,
                'cost': 0 if cost_s.lower() == 'free' else num(cost_s, w),
                'armor': 0, 'move': 0, 'space': 0, 'vs': {},
            }
            for m in re.finditer(r'vs (Energy|Explosive|Kinetic) (?:armor )?([+-]\d+)', e):
                bk['vs'][vs_names[m.group(1).lower()]] = int(m.group(2))
            plain = re.sub(r'vs (Energy|Explosive|Kinetic) (?:armor )?[+-]\d+', '', e)
            for key in ('armor', 'move', 'space'):
                m = re.search(key + r' ([+-]\d+)', plain)
                if m:
                    bk[key] = int(m.group(1))
            if 'min 0' in e:
                bk['armorMin'] = 0
            if bid == 'standard':
                bk['standard'] = True
            if not any([bk['armor'], bk['move'], bk['space'], bk['vs']]) and bid != 'standard':
                err(f'{w}: bulkhead effect "{eff}" gave no numbers')
            bk['src'] = w
            bulks.append(bk)
    bulks.append(dict(ov['bulkheads']['stolen']['value'], src=ov['bulkheads']['stolen']['src']))

    grades = {}
    t = find_table(b, 'Grade', heading='Grades')
    if t:
        for i, r in enumerate(t.rows):
            w = t.where(i)
            g = t.col(r, 'Grade')
            perf, tough, space, power, cost = (t.col(r, 'Performance'), t.col(r, 'Toughness'), t.col(r, 'Space'),
                                               t.col(r, 'Power'), t.col(r, 'Cost'))

            def pct(s):
                m = re.search(r'\+(\d+) ?%', s)
                return 1 + int(m.group(1)) / 100 if m else 1

            cm = re.search(r'×(\d+)', cost)
            if not cm:
                err(f'{w}: grade cost "{cost}"')
            im = re.search(r'integrity ×(\d+)', tough)
            am = re.search(r'armor \+(\d+)', tough)
            notes_ = [x for x in (perf, tough, space, power) if x not in ('normal', 'baseline (the tables below)')]
            grades[g] = {
                'label': g, 'costMult': int(cm.group(1)) if cm else 1,
                'spaceMult': pct(space), 'powerMult': pct(power),
                'integrityMult': int(im.group(1)) if im else 1, 'armor': int(am.group(1)) if am else 0,
                'aStep': 'step' in perf, 'roundUp': 'round up' in (space + power),
                'note': ', '.join(notes_) if notes_ else 'baseline', 'src': w,
            }

    a_steps = {}
    t = find_table(b, 'Component', heading='Grades')
    if t:
        for i, r in enumerate(t.rows):
            w = t.where(i)
            comp, step = t.col(r, 'Component'), t.col(r, 'A step')
            c = comp.lower()
            if c.startswith('reactor'):
                a_steps['reactor'] = {
                    'text': step,
                    'outputMult': 1 + first_int(r'output \+(\d+) ?%', step, w) / 100,
                    'pips': first_int(r'pips \+(\d+)', step, w),
                    'hitMod': first_int(r'\(\+(\d+) instead of', step, w),
                }
            elif c.startswith('distributor'):
                a_steps['distributor'] = {'text': step, 'shift': first_int(r'shift (\d+)', step, w),
                                          'reallocations': first_int(r'\((\d+)/fight\)', step, w)}
            elif c.startswith('sensors'):
                a_steps['sensors'] = {'text': step, 'lockRange': first_int(r'range (\d+)', step, w),
                                      'initiative': first_int(r'\+(\d+) initiative', step, w)}
            elif c.startswith('shield'):
                a_steps['shield'] = {'text': step, 'threshold': first_int(r'threshold \+(\d+)', step, w)}
            elif c.startswith('weapons'):
                a_steps['weapons'] = {'text': step, 'str': first_int(r'^\+(\d+) Strength', step, w), 'instead': []}
                rest = step.split('Instead:', 1)[1] if 'Instead:' in step else ''
                for piece in re.split(r',\s*', rest):
                    m = re.search(r'(.*?)\+(\d+) (to hit|max pips)', piece)
                    if m:
                        a_steps['weapons']['instead'].append({'who': m.group(1).strip(), 'bonus': int(m.group(2)),
                                                              'stat': 'hit' if m.group(3) == 'to hit' else 'maxPips'})
                if not a_steps['weapons']['instead']:
                    err(f'{w}: no "Instead" exceptions read from "{step}"')
            else:
                err(f'{w}: unknown A-step component "{comp}"')
            a_steps.setdefault(c.split()[0].rstrip(','), {})['src'] = w

    # Module to-hit modifiers (rules.md §4).
    mods = {}
    ext = find_table(rules_md, 'Module', heading='Modules', context='External modules')
    if ext:
        for i, r in enumerate(ext.rows):
            w = ext.where(i)
            name, v = ext.col(r, 'Module').lower(), ext.col(r, 'Modifier')
            if name.startswith('torso'):
                mods['torso'] = num(v, w)
            elif name.startswith('arm'):
                mods['arm'] = mods['leg'] = num(v, w)
            elif name.startswith('weapon'):
                vals = nums(v)
                sizes = re.findall(r'(Large|Medium|Small)', ext.col(r, 'Module'))
                mods['weapon'] = {s[0]: vals[k] for k, s in enumerate(sizes)}
            elif name.startswith('melee'):
                mods['melee'] = num(v, w)
                m = re.search(r'Large, ([+−-]\d+)', ext.col(r, 'Module'))
                mods['meleeLarge'] = int(m.group(1).replace('−', '-')) if m else None
            elif name.startswith('head'):
                mods['head'] = num(v, w)
            else:
                err(f'{w}: unknown module "{name}"')
    inn = find_table(rules_md, 'Module', heading='Modules', context='Internal modules')
    if inn:
        for i, r in enumerate(inn.rows):
            w = inn.where(i)
            name, v = inn.col(r, 'Module').lower(), inn.col(r, 'Modifier')
            if name.startswith('reactor'):
                vals = nums(v)
                mods['reactor'] = vals[0]
                mods['reactorA'] = vals[1] if len(vals) > 1 else vals[0]
            elif name.startswith('distributor'):
                mods['internal'] = num(v, w)
            elif name.startswith('life'):
                mods['lifeSupport'] = None
            else:
                err(f'{w}: unknown internal module "{name}"')

    return {
        '_source': f'building.md v{b["version"]} (Frames, Bulkheads, Grades), rules.md v{rules_md["version"]} §4 (module modifiers), §5 (critical bands, added in main). Generated by tools/extract.py: do not edit.',
        'frames': frames, 'bulkheads': bulks, 'grades': grades, 'aSteps': a_steps,
        'sizeOrder': ['S', 'M', 'L'], 'heatBands': R['heatBands']['value'], 'moduleMods': mods,
    }


# ---------------------------------------------------------------- critical bands

def short_effect(cell):
    """'Destroyed. With ammo left: …' -> 'Destroyed'; 'Breach: every later …' -> 'Breach';
    'Structural failure: move halved, dodge −2' stays (short after the colon). '–' -> None."""
    t = clean(re.sub(r'\s*\([^)]*\)', '', cell))
    if t in ('', '–', '-'):
        return None
    t = t.split('. ')[0].rstrip('.')
    if ':' in t:
        head, tail = [x.strip() for x in t.split(':', 1)]
        t = t if len(tail) <= 24 else head
    return t


def extract_crit_bands(rules_md):
    """rules.md §5 Criticals: overflow bands for minor modules, major modules and the torso."""
    t = find_table(rules_md, 'Overflow', heading='Criticals')
    if not t:
        return []
    out = []
    for i, r in enumerate(t.rows):
        w = t.where(i)
        rng = clean(t.col(r, 'Overflow')).replace('–', '-')
        m = re.fullmatch(r'(\d+)(?:-(\d+)|(\+))', rng)
        if not m:
            err(f'{w}: overflow band "{rng}" not read')
            continue
        lo = int(m.group(1))
        hi = int(m.group(2)) if m.group(2) else None
        row = {'from': lo, 'to': hi, 'src': w}
        for key, col in (('minor', 'Minor'), ('major', 'Major'), ('torso', 'Torso')):
            cell = t.col(r, col)
            row[key] = short_effect(cell)
            row[key + 'Text'] = None if row[key] is None else sentence(clean(cell))
        out.append(row)
    return out


# ---------------------------------------------------------------- parts

KEYWORDS = ['Tracers', 'Saturating', 'Reload', 'Knockback', 'Penetrating', 'Focused beam', 'Scorch', 'Salvo',
            'Shieldbreaker', 'Smart', 'Brawler', 'Stopper', 'Tag', 'Needs lock', 'Wind-up', 'Precise', 'Force',
            'Clamped', 'Large', 'Shatter', 'Finisher', 'Song']


def keywords(text):
    out = []
    for k in KEYWORDS:
        m = re.search(r'\b' + re.escape(k) + r'\b(?: (\d+))?', text)
        if m:
            out.append(k + (f' {m.group(1)}' if m.group(1) and k in ('Reload', 'Knockback') else ''))
    return out


def size_name(name):
    """'Reactor S / M / L (size = frame size)' -> ('Reactor', ['S','M','L'], '(size = frame size)')."""
    m = re.match(r'^(.*?)\s+([SML](?:\s*/\s*[SML])+)\s*(\(.*\))?$', name)
    if m:
        return m.group(1), [x.strip() for x in m.group(2).split('/')], (m.group(3) or '')
    return name, None, ''


def frames_only(text):
    m = re.search(r'\b(Light|Medium|Heavy) frames only', text)
    return [m.group(1).lower()] if m else None


def extract_parts(b, pres, ov, frames_data):
    R = ov['rules']
    ids = pres['partIds']
    parts = []
    a_groups = {'reactor', 'distributor', 'sensors', 'shield'}

    def pid(name, w):
        if name in ids:
            return ids[name]
        s = slug(name)
        note(f'{w}: no id for "{name}" in presentation.json; using "{s}"')
        return s

    def finish(p):
        p['group'] = pres['partGroups'].get(p['id'], p.get('group', p['id']))
        p['short'] = pres['partShort'].get(p['id'], p['name'][:6].upper())
        # One of each core and optional internal (building.md Limits); weapons repeat freely.
        p['unique'] = p['cat'] in ('core', 'internal') and p['group'] not in R['repeatableGroups']['value']
        if 'grades' not in p:
            if p['id'] in R['noGradeParts']['value']:
                p['grades'] = ['C']
            elif p['group'] in a_groups or p['cat'] in ('ranged', 'melee', 'amp'):
                p['grades'] = ['C', 'B', 'A']
            else:
                p['grades'] = ['C', 'B']
        parts.append(p)

    # Core internals
    t = find_table(b, 'Component', heading='Core internals')
    if t:
        for i, r in enumerate(t.rows):
            w = t.where(i)
            raw = t.col(r, 'Component')
            base, sizes, paren = size_name(raw)
            n = len(sizes) if sizes else 1
            cells = {k: per_size(t.col(r, k), n) for k in ('Space', 'Power', 'Cost', 'Integrity')}
            eff = t.col(r, 'Effect')
            for k, v in cells.items():
                if v is None:
                    err(f'{w}: column {k} does not split into {n} sizes')
            for j in range(n):
                name = f'{base} {sizes[j]}' if sizes else re.sub(r'\s*\(.*\)$', '', raw)
                p = {'id': pid(name, w), 'name': name, 'cat': 'core',
                     'space': num(cells['Space'][j], w), 'power': num(cells['Power'][j], w) or 0,
                     'cost': num(cells['Cost'][j], w), 'integrity': num(cells['Integrity'][j], w),
                     'effect': eff, 'src': w}
                if base.lower() == 'reactor':
                    out = per_size(re.search(r'output ([\d /]+)', eff).group(1).strip(), n)
                    pips = per_size(re.search(r'pips ([\d /]+)', eff).group(1).strip(), n)
                    p['output'], p['pips'] = int(out[j]), int(pips[j])
                    size_frame = {v: k for k, v in R['reactorSizeByFrame']['value'].items()}
                    p['frames'] = [size_frame[sizes[j]]]
                    p['size'] = sizes[j]
                    p['effect'] = f'Output {p["output"]} · {p["pips"]} pips'
                elif base.lower().startswith('life'):
                    p['size'] = sizes[j]
                elif name.lower().startswith('power distributor'):
                    p['shift'] = first_int(r'shift (\d+)', eff, w)
                elif name.lower().startswith('sensors'):
                    p['lockRange'] = first_int(r'lock range (\d+)', eff, w)
                    p['headHit'] = first_int(r'\+(\d+) to hit', raw, w)
                    p['effect'] = f'Lock range {p["lockRange"]} hexes. In the head: +{p["headHit"]} to hit, no armor'
                finish(p)
    e = ov['parts']['echobone']
    finish(dict(e['value'], src=e['src']))

    # Optional internals
    t = find_table(b, 'Component', heading='Optional internals')
    if t:
        for i, r in enumerate(t.rows):
            w = t.where(i)
            raw = t.col(r, 'Component')
            base, sizes, paren = size_name(raw)
            fits = t.col(r, 'Fits')
            space_s = t.col(r, 'Space')
            by_class = 'by class' in space_s
            n = len(sizes) if sizes else 1
            eff = t.col(r, 'Effect')
            power_s = t.col(r, 'Power')
            for j in range(n):
                name = f'{base} {sizes[j]}' if sizes else raw
                p = {'id': pid(name, w), 'name': name, 'cat': 'internal', 'effect': eff, 'src': w}
                if by_class:
                    order = [f['id'] for f in frames_data['frames']]
                    p['space'] = dict(zip(order, nums(space_s)))
                    p['cost'] = dict(zip(order, nums(t.col(r, 'Cost'))))
                else:
                    p['space'] = num(per_size(space_s, n)[j], w)
                    p['cost'] = num(per_size(t.col(r, 'Cost'), n)[j], w)
                pm = re.match(r'(\d+)', power_s)
                p['power'] = int(pm.group(1)) if pm else 0
                if 'while switched on' in power_s:
                    p['defaultOff'] = True
                integ = per_size(t.col(r, 'Integrity'), n)[j]
                p['integrity'] = num(integ, w)
                if not fits.lower().startswith('any'):
                    p['frames'] = [f.strip().lower() for f in fits.split(',')]
                lname = name.lower()
                if lname.startswith('shield'):
                    p['size'] = sizes[j] if sizes else name.split()[-1]
                    p['shieldValue'] = first_int(r'value (\d+)', eff, w)
                    p['effect'] = f'Shield value {p["shieldValue"]}'
                elif 'reinforcement (frame)' in lname:
                    p['integrityMult'] = 1 + first_int(r'\+(\d+) ?%', eff, w) / 100
                elif 'reinforcement (module)' in lname:
                    p['moduleArmor'] = first_int(r'\+(\d+) armor', eff, w)
                elif lname.startswith('weapon stabilizer'):
                    p['sizeSteps'] = 1 if 'one size over' in eff else first_int(r'(\d+) sizes? over', eff, w)
                elif lname.startswith('heat sink'):
                    p['singleUse'] = 'single use' in eff.lower()
                elif lname.startswith('targeting'):
                    p['lockedGimbalHit'] = first_int(r'\+(\d+) to hit', eff, w)
                elif lname.startswith('ammo reserve'):
                    word = per_size(re.search(r'weapon (\w+(?: / \w+)?) per fight', eff).group(1), n)[j]
                    p['refills'] = {'once': 1, 'twice': 2, 'three times': 3}[word]
                    p['cookoff'] = int(per_size(re.search(r'cook-off ([\d /]+) X', eff).group(1).strip(), n)[j])
                    p['size'] = sizes[j]
                elif lname.startswith('tempo'):
                    if 'Symph pilot only' in eff:
                        p['species'] = ['symph']
                    p['tempo'] = True
                finish(p)

    # Weapon names
    names = {}
    t = find_table(b, 'Weapon', heading='Weapon names')
    if t:
        for i, r in enumerate(t.rows):
            w = t.where(i)
            weap = t.col(r, 'Weapon')
            german = t.col(r, 'German')
            names[ids.get(weap, slug(weap))] = {'code': t.col(r, 'Code'), 'nick': t.col(r, 'Nickname'), 'german': german,
                                                'germanSize': german[-1] if german[-1] in 'SML' else None, 'src': w}
            if weap not in ids:
                note(f'{w}: weapon name row "{weap}" has no id in presentation.json')

    def attach_names(p):
        nm = names.get(p['id'])
        if not nm:
            err(f'{p["src"]}: weapon "{p["name"]}" has no row in the Weapon names table')
            return
        p['names'] = {'code': nm['code'], 'nick': nm['nick'], 'german': nm['german']}
        if p.get('size') and nm['germanSize'] and nm['germanSize'] != p['size']:
            note(f'{p["src"]}: {p["name"]} is size {p["size"]} but its German name says {nm["germanSize"]} ({nm["german"]})')
        if not p.get('size'):
            p['size'] = nm['germanSize']
        m = re.search(r'-(\d+)$', nm['code'])
        if m and p.get('range') and int(m.group(1)) != p['range']:
            note(f'{p["src"]}: {p["name"]} range {p["range"]} but code {nm["code"]}')

    def dmg_cell(s, w, p):
        m = re.fullmatch(r'(\d+) ([KEX])', s)
        if m:
            p['dmg'], p['dtype'] = int(m.group(1)), m.group(2)
            return
        m = re.match(r'(\d+) ([KEX]) at (\d+) DoS', s)
        if m:
            p['dmg'], p['dtype'], p['fixedDoS'] = int(m.group(1)), m.group(2), int(m.group(3))
            p['dmgText'] = f'{m.group(1)}/rd'
            return
        if re.fullmatch(r'\d+', s):
            p['dmg'], p['dtype'] = int(s), None
            return
        err(f'{w}: damage "{s}"')

    def hit_cell(s, w, p):
        if s.startswith('auto'):
            p['hit'], p['hitText'] = None, 'auto'
        elif s in ('–', '-'):
            p['hit'], p['hitText'] = None, '–'
        else:
            p['hit'] = num(s, w)

    def str_cell(s, w, p):
        if s == 'no cap':
            p['str'], p['strText'], p['noStrCap'] = None, 'no cap', True
        elif s in ('–', '-'):
            p['str'], p['strText'] = None, '–'
        elif s == 'salvo':
            p['str'], p['strText'] = None, 'salvo'
        else:
            p['str'] = num(s, w)

    # Ranged weapons
    t = find_table(b, 'Weapon', heading='Ranged weapons')
    if t:
        for i, r in enumerate(t.rows):
            w = t.where(i)
            raw = re.sub(r'\s*\(".*?"\)', '', t.col(r, 'Weapon')).strip()
            nick = re.search(r'\("(.*?)"\)', t.col(r, 'Weapon'))
            base, sizes, _ = size_name(raw)
            n = len(sizes) if sizes else 1
            special = t.col(r, 'Special')
            mount = t.col(r, 'Mount')
            size_cells = t.col(r, 'Size').split('/') if n > 1 else [t.col(r, 'Size')]
            for j in range(n):
                name = f'{base} {sizes[j]}' if sizes else raw
                cell = lambda k: per_size(t.col(r, k), n)[j] if per_size(t.col(r, k), n) else t.col(r, k)
                p = {'id': pid(name, w), 'name': name, 'cat': 'ranged', 'size': size_cells[j].strip(),
                     'mount': 'none' if 'no mount' in mount.lower() else ('gimbal' if mount.lower().startswith('gimbal') else 'hand'),
                     'aim': 'gimbal' if mount.lower().startswith('gimbal') else 'fixed',
                     'space': num(cell('Space'), w), 'power': num(cell('Power'), w) or 0,
                     'special': special, 'keywords': keywords(special), 'src': w}
                if nick:
                    p['nickname'] = nick.group(1)
                cost_s = t.col(r, 'Cost')
                tm = re.match(r'(\d+) \+ (\d+) per torpedo', cost_s)
                if tm:
                    mx = first_int(r'Max (\d+) torpedoes per tube', special, w)
                    p['torpedo'] = {'base': int(tm.group(1)), 'per': int(tm.group(2)), 'max': mx}
                    p['cost'] = p['torpedo']['base'] + p['torpedo']['per'] * mx
                    p['costText'] = f'{tm.group(1)} + {mx}×{tm.group(2)}'
                else:
                    p['cost'] = num(cell('Cost'), w)
                hit_cell(t.col(r, 'Hit'), w, p)
                dmg_s = t.col(r, 'Damage')
                lm = re.match(r'WEP pips, max ([\d /]+), ([KEX])', dmg_s)
                if lm:
                    mp = int(per_size(lm.group(1).strip(), n)[j])
                    p.update({'dmg': mp, 'maxPips': mp, 'dtype': lm.group(2), 'dmgText': f'pips ≤{mp}', 'laser': True})
                else:
                    dmg_cell(dmg_s, w, p)
                str_cell(t.col(r, 'Str'), w, p)
                if p.get('strText') == 'salvo':
                    sm = re.search(r'fire (\d+)–(\d+) missiles', special)
                    p['salvo'] = {'min': int(sm.group(1)), 'max': int(sm.group(2))}
                    p['str'], p['strText'] = p['salvo']['max'], f'{sm.group(1)}–{sm.group(2)}'
                heat_s = t.col(r, 'Heat')
                if heat_s == 'pips + 1':
                    p['heatPerPip'], p['heatBase'] = 1, 1
                    p['heat'] = R['laserHeatEstimatePips']['value'] + 1
                    p['heatText'] = 'pips + 1'
                elif 'per missile' in heat_s:
                    p['heatPer'] = first_int(r'(\d+) per missile', heat_s, w)
                    p['heat'] = p['heatPer'] * p['salvo']['max']
                    p['heatText'] = f'{p["heatPer"]}/missile'
                elif 'per torpedo' in heat_s:
                    p['heatPer'] = first_int(r'(\d+) per torpedo', heat_s, w)
                    p['heat'] = p['heatPer']
                    p['heatText'] = f'{p["heatPer"]}/torpedo'
                else:
                    p['heat'] = num(heat_s, w)
                p['range'] = num(cell('Range'), w)
                ammo_s = t.col(r, 'Ammo')
                am = re.match(r'(\d+)', ammo_s)
                p['ammo'] = int(am.group(1)) if am else None
                if am and ammo_s != am.group(1):
                    p['ammoText'] = ammo_s
                rm = re.search(r'Reload (\d+)', special)
                if rm:
                    p['reload'] = int(rm.group(1))
                km = re.search(r'Knockback (\d+)', special)
                if km:
                    p['knockback'] = int(km.group(1))
                fo = frames_only(special)
                if fo:
                    p['frames'] = fo
                if 'Smart' in p['keywords']:
                    p['smart'] = True
                attach_names(p)
                finish(p)

    # Melee weapons
    t = find_table(b, 'Weapon', heading='Melee weapons')
    improvised = None
    if t:
        for i, r in enumerate(t.rows):
            w = t.where(i)
            raw = t.col(r, 'Weapon')
            special = t.col(r, 'Special')
            if raw.lower().startswith('improvised'):
                dm = re.search(r'by frame: ([\d /]+) ([KEX])', t.col(r, 'Damage'))
                order = [f['id'] for f in frames_data['frames']]
                improvised = {'name': raw, 'hit': num(t.col(r, 'Hit'), w), 'str': num(t.col(r, 'Str'), w),
                              'heat': num(t.col(r, 'Heat'), w), 'dtype': dm.group(2),
                              'dmgByFrame': dict(zip(order, nums(dm.group(1)))), 'special': special, 'src': w}
                continue
            name = raw
            p = {'id': pid(name, w), 'name': name, 'cat': 'melee', 'mount': 'hand', 'aim': 'melee',
                 'space': num(t.col(r, 'Space'), w), 'power': num(t.col(r, 'Power'), w) or 0,
                 'cost': num(t.col(r, 'Cost'), w), 'range': 1, 'ammo': None,
                 'special': special, 'keywords': keywords(special), 'src': w}
            hit_cell(t.col(r, 'Hit'), w, p)
            dmg_cell(t.col(r, 'Damage'), w, p)
            str_cell(t.col(r, 'Str'), w, p)
            p['heat'] = num(t.col(r, 'Heat'), w)
            if 'Fitted over a hand' in special:
                p['mount'] = 'claw'
                p['grapple'] = True
            if re.search(r'\bLarge:', special):
                p['largeMelee'] = True
            rm = re.search(r'Reload (\d+)', special)
            if rm:
                p['reload'] = int(rm.group(1))
            attach_names(p)
            if p.get('largeMelee') and p.get('size') != 'L':
                note(f'{w}: {name} is Large but its German name size is {p.get("size")}')
            finish(p)
    if improvised and frames_data['frames']:
        for f in frames_data['frames']:
            if f['improvisedDmg'] != improvised['dmgByFrame'].get(f['id']):
                note(f'Improvised damage for {f["name"]}: frames table {f["improvisedDmg"]}, melee table {improvised["dmgByFrame"].get(f["id"])}')

    # Amps
    t = find_table(b, 'Amp', heading='Symphony amps')
    if t:
        sec = b['text'].split('## Symphony amps', 1)[1].split('\n## ', 1)[0]
        symph_only = 'Symph pilots only' in t.heading
        needs_tempo = 'Tempo cockpit' in sec.split('|', 1)[0]
        for i, r in enumerate(t.rows):
            w = t.where(i)
            name = t.col(r, 'Amp')
            p = {'id': pid(name, w), 'name': name, 'cat': 'amp', 'size': name.split()[-1], 'mount': 'none', 'aim': 'fixed',
                 'space': num(t.col(r, 'Space'), w), 'power': num(t.col(r, 'Power'), w) or 0,
                 'cost': num(t.col(r, 'Cost'), w), 'ammo': None, 'range': num(t.col(r, 'Range'), w),
                 'special': 'Song: ignores shields. Floats beside the mech, no mount', 'keywords': ['Song'], 'src': w}
            hit_cell(t.col(r, 'Hit'), w, p)
            dmg_cell(t.col(r, 'Damage'), w, p)
            str_cell(t.col(r, 'Str'), w, p)
            p['heat'] = num(t.col(r, 'Heat'), w)
            if symph_only:
                p['species'] = ['symph']
            if needs_tempo:
                p['needs'] = 'tempo'
            attach_names(p)
            finish(p)

    # A-grade "instead" exceptions resolved to part ids.
    a = frames_data['aSteps'].get('weapons')
    if a:
        weapons = [p for p in parts if p['cat'] in ('ranged', 'melee', 'amp')]
        for ex in a['instead']:
            who = ex['who'].lower()
            hit = [p['id'] for p in weapons if p['name'].lower() in who]
            if not hit and who.rstrip('s').endswith('laser'):
                hit = [p['id'] for p in weapons if p.get('laser')]
            if not hit:
                err(f'{a["src"]}: A-step exception "{ex["who"]}" matches no weapon')
            ex['parts'] = hit

    return {
        '_source': f'building.md v{b["version"]}: core and optional internals, ranged and melee weapons, amps, weapon names. Generated by tools/extract.py: do not edit.',
        'categories': pres['categories'], 'parts': parts, 'improvised': improvised,
    }


# ---------------------------------------------------------------- amp keywords

WORD_NUMS = {'one': 1, 'two': 2, 'three': 3, 'four': 4}


def keyword_definition(name, b, rules_md):
    """Short effect text for a weapon keyword, from its definition elsewhere in the rules.
    Order: '**Name:** text' in a building.md table, a '- Name (...): text' bullet in building.md,
    '**Name N:** text' in rules.md (N replaced by the keyword's number). Returns (text, src) or (None, None)."""
    base, n = re.fullmatch(r'(.+?)(?: (\d+))?', name).groups()
    for i, ln in enumerate(b['lines']):
        m = re.search(r'\*\*' + re.escape(base) + r':\*\*\s*(.+?)(?:\.\s|\s\*\*|\s*\||\.?$)', ln)
        if m:
            return clean(m.group(1)), f'building.md:{i + 1}'
    for i, ln in enumerate(b['lines']):
        m = re.match(r'\s*-\s+' + re.escape(base) + r'\b[^:]*:\s*(.+?)(?:\.\s|\.?$)', ln)
        if m:
            return clean(m.group(1)), f'building.md:{i + 1}'
    for i, ln in enumerate(rules_md['lines']):
        m = re.search(r'\*\*' + re.escape(base) + r' N:\*\*\s*(.+?)(?:\s\(|\.\s|\.?$)', ln)
        if m:
            t = clean(m.group(1))
            if n:
                t = t.replace('N hexes', f'{n} hex' + ('' if n == '1' else 'es'))
            return t, f'rules.md:{i + 1}'
    return None, None


def extract_amp_rules(b, rules_md):
    """Symphony amp keywords (building.md, Symphony amps): the damage types picked at the briefing, the number of
    keyword slots, the keyword list with slot costs and type limits, and the keywords amps can't take."""
    sec_start = next((i for i, ln in enumerate(b['lines']) if ln.startswith('## Symphony amps')), None)
    if sec_start is None:
        err('building.md: "## Symphony amps" section not found')
        return None
    sec = []
    for i in range(sec_start + 1, len(b['lines'])):
        if b['lines'][i].startswith('## '):
            break
        sec.append((i + 1, b['lines'][i]))
    text = ' '.join(ln.strip() for _, ln in sec)
    out = {'src': f'building.md:{sec_start + 1}'}

    m = re.search(r'pick its damage type \(([^)]+)\)', text)
    if not m:
        err(f'building.md:{sec_start + 1}: amp damage types ("pick its damage type (K, E or X)") not found')
        return None
    out['dtypes'] = re.findall(r'\b([KEX])\b', m.group(1))

    m = re.search(r'pick (\w+) keywords', text)
    slots = WORD_NUMS.get(m.group(1).lower()) if m else None
    if not slots:
        err(f'building.md:{sec_start + 1}: amp keyword count ("pick two keywords") not found')
        return None
    out['slots'] = slots

    # The keyword line may wrap onto the next line.
    kw_line = next(((no, ln) for no, ln in sec if ln.lstrip().startswith('- Keywords:')), None)
    if not kw_line:
        err(f'building.md:{sec_start + 1}: amp "- Keywords:" line not found')
        return None
    no, ln = kw_line
    body = ln.split('Keywords:', 1)[1]
    idx = [k for k, (n2, _) in enumerate(sec) if n2 == no][0]
    for n2, nxt in sec[idx + 1:]:
        if nxt.startswith('  ') and not nxt.lstrip().startswith('-'):
            body += ' ' + nxt.strip()
        else:
            break
    kws = []
    for item in [clean(x) for x in body.rstrip('. ').split('·') if clean(x)]:
        m = re.fullmatch(r'(.+?)(?:\s*\((.+)\))?', item.rstrip('.'))
        name, paren = m.group(1).strip(), (m.group(2) or '').strip()
        kw = {'id': slug(name), 'name': name, 'slots': 1, 'src': f'building.md:{no}'}
        extra = None
        if paren:
            m2 = re.fullmatch(r'(\w+(?: \d+)?) takes both slots', paren)
            m3 = re.fullmatch(r'([KEX]) only', paren)
            if m2:
                extra = {'id': slug(m2.group(1)), 'name': m2.group(1), 'slots': slots, 'src': f'building.md:{no}'}
            elif m3:
                kw['dtype'] = m3.group(1)
            else:
                kw['inline'] = paren
        kws.append(kw)
        if extra:
            kws.append(extra)
    for kw in kws:
        defn, src = keyword_definition(kw['name'], b, rules_md)
        inline = kw.pop('inline', None)
        if inline:   # the amp section's own words win over the keyword's definition on another weapon
            kw['text'] = inline
        elif defn:
            kw['text'] = defn
            kw['textSrc'] = src
        else:
            err(f'{kw["src"]}: amp keyword "{kw["name"]}" has no definition in building.md or rules.md')
            kw['text'] = ''
        if kw.get('dtype'):
            kw['text'] += f' ({kw["dtype"]} only)'
        if kw['slots'] > 1:
            kw['text'] += '; takes both slots' if kw['slots'] == 2 else f'; takes {kw["slots"]} slots'
    out['keywords'] = kws

    m = re.search(r'Not allowed:\s*([^.]+)\.', text)
    out['banned'] = [clean(x) for x in m.group(1).split(',')] if m else []
    return out


# ---------------------------------------------------------------- chart

def resolve_parts_text(text, parts, w):
    """'Power distributor, autocannon' -> [{part, qty, grade, label}, ...]."""
    if text in ('–', '-', ''):
        return []
    pieces, depth, cur = [], 0, ''
    for ch in text:
        if ch == '(':
            depth += 1
        elif ch == ')':
            depth -= 1
        if ch == ',' and depth == 0:
            pieces.append(cur.strip())
            cur = ''
        else:
            cur += ch
    pieces.append(cur.strip())
    by_name = sorted(parts, key=lambda p: -len(p['name']))
    out = []
    for piece in pieces:
        low = piece.lower()
        e = {}
        qm = re.search(r'×(\d+)', piece)
        e['qty'] = int(qm.group(1)) if qm else 1
        gm = re.search(r'\b([ABC])-grade\b', piece) or re.search(r'\(([ABC]) grade\)', piece)
        e['grade'] = gm.group(1) if gm else 'C'
        tm = re.search(r'\((\d+) torpedoes\)', piece)
        if tm:
            e['torpedoes'] = int(tm.group(1))
        cm = re.search(r'of choice \(([^)]*)\)', piece)
        wm = re.search(r'weapon worth up to (\d+)', piece)
        if cm:
            opts = []
            for nm in re.split(r',\s*|\s+or\s+', cm.group(1)):
                hit = next((p for p in by_name if p['name'].lower() == nm.strip().lower()), None)
                if not hit:
                    err(f'{w}: choice "{nm}" is not a part name')
                else:
                    opts.append(hit['id'])
            e['choice'] = opts
            e['label'] = re.sub(r'^(One )?(C-grade )?', '', piece.split(' of choice')[0]).capitalize() + ' (pick)'
        elif wm:
            cap = int(wm.group(1))
            e['choiceRule'] = f'weapon-max-{cap}'
            e['maxCost'] = cap
            e['choice'] = [p['id'] for p in parts if p['cat'] in ('ranged', 'melee') and isinstance(p['cost'], int)
                           and p['cost'] <= cap and not p.get('species')]
            e['label'] = f'Weapon up to {cap} cr (pick)'
        else:
            hit = next((p for p in by_name if p['name'].lower() in low), None)
            if not hit:
                err(f'{w}: no part name found in "{piece}"')
                continue
            e['part'] = hit['id']
            nm = LABELS.get(hit['id']) or (hit['name'] if e['grade'] == 'C' else hit['name'][:1].lower() + hit['name'][1:])
            e['label'] = (f'{e["grade"]}-grade ' if e['grade'] != 'C' else '') + nm + (f' ×{e["qty"]}' if e['qty'] > 1 else '')
        if e['grade'] == 'C':
            del e['grade']
        if e['qty'] == 1:
            del e['qty']
        out.append(e)
    return out


def resolve_traits_text(text, trait_names, w):
    """Trait ids in the order they appear in the text."""
    if text in ('–', '-', ''):
        return []
    found = []
    low = text.lower()
    for name, tid in trait_names.items():
        for m in re.finditer(r'\b' + re.escape(name.lower()) + r'\b', low):
            found.append((m.start(), tid))
    if re.search(r'generic trait of your choice', low):
        found.append((low.index('generic trait of your choice'), 'generic'))
    found.sort()
    out = []
    for _, tid in found:
        if tid not in out:
            out.append(tid)
    if not out:
        err(f'{w}: no trait found in "{text}"')
    return out


def extract_chart(o, pilots, traits_out, parts_out, gear_out, pres, ov):
    R = ov['rules']
    parts = parts_out['parts']
    stat_ids = {s['name'].lower(): s['id'] for s in pres['stats']}

    def dots(s, w):
        out = []
        for nm in re.split(r'\s+or\s+|,\s*', s):
            nm = nm.strip().lower()
            if nm in ('', '–', '-'):
                continue
            if nm not in stat_ids:
                err(f'{w}: unknown stat "{nm}"')
            else:
                out.append(stat_ids[nm])
        return out

    # Specialty list (prose, origins.md "Specialty list:").
    m = re.search(r'Specialty list: the terrains \(([^)]*)\) ·(.*?)\.\s*\n', o['text'], re.S)
    specialties = {'terrain': [], 'names': {}, 'all': []}

    def spec_id(label):
        label = label.strip().lower()
        return pres['specialtyIds'].get(label) or slug(label.split()[0])

    if not m:
        err('origins.md: "Specialty list:" line not found or changed shape')
    else:
        for lab in m.group(1).split(','):
            sid = spec_id(lab)
            specialties['terrain'].append(sid)
            specialties['names'][sid] = lab.strip().capitalize()
        for lab in m.group(2).split('·'):
            lab = re.sub(r'\s+', ' ', lab).strip()
            only = re.search(r'\((\w+) only\)', lab)
            lab = re.sub(r'\s*\(.*?\)', '', lab)
            sid = spec_id(lab)
            specialties['names'][sid] = lab.capitalize()
            if only:
                specialties.setdefault('only', {})[sid] = only.group(1).lower()
        specialties['names'].update(pres['specialtyLabels'])
        specialties['all'] = list(specialties['names'].keys())
        specialties['any'] = [s for s in specialties['all'] if s not in specialties.get('only', {})]

    trait_names = {v['name']: k for k, v in traits_out['unique'].items() if k != 'generic'}
    trait_names.update({v['name']: k for k, v in traits_out['generic'].items()})

    # Species
    species = []
    t = find_table(o, 'Species', heading='Row 1')
    if t:
        for i, r in enumerate(t.rows):
            w = t.where(i)
            name = t.col(r, 'Species')
            sid = pres['speciesIds'].get(name) or slug(name)
            sp = {'id': sid, 'name': name, 'dot': dots(t.col(r, 'Dot'), w), 'credits': num(t.col(r, 'Credits'), w),
                  'src': w}
            sp.update(pres['species'].get(sid, {}))
            starts = t.col(r, 'Starts with')
            if starts not in ('–', '-'):
                ps = resolve_parts_text(starts, parts, w)
                if ps:
                    sp['parts'] = ps
            spec = t.col(r, 'Specialty')
            sl = spec.lower()
            if sl.startswith('any one'):
                sp['specialty'] = {'pick': 'any'}
            elif 'biome' in sl:
                sp['specialty'] = {'pick': 'terrain', 'text': spec}
                ex = re.search(r'\((.*?)\)', spec)
                if ex:
                    odd = [x.strip(' …') for x in ex.group(1).split(',') if spec_id(x.strip(' …')) not in specialties['terrain']]
                    if odd:
                        note(f'{w}: {name} biome examples not in the terrain list: {", ".join(odd)}')
            elif ':' in spec:
                opts = [spec_id(x) for x in re.split(r',\s*|\s+or\s+', spec.split(':', 1)[1])]
                sp['specialty'] = {'pick': opts, 'text': spec}
            else:
                sp['specialty'] = {'fixed': spec_id(spec)}
            for key in ([sp['specialty'].get('fixed')] if sp['specialty'].get('fixed') else
                        sp['specialty']['pick'] if isinstance(sp['specialty'].get('pick'), list) else []):
                if key not in specialties['names']:
                    err(f'{w}: specialty "{key}" is not in the specialty list')
            feat = t.col(r, 'Feature')
            if feat not in ('–', '-'):
                fn, ft = feat.split(':', 1)
                sp['feature'] = {'name': fn.strip(), 'text': sentence(ft)}
                # Every bold label in the raw cell names a feature (Symph: Pathfinder, Link).
                raw = o['lines'][int(w.rsplit(':', 1)[1]) - 1]
                labels = [clean(x) for x in re.findall(r'\*\*([^*:]+):\*\*', raw)]
                sp['feature']['names'] = labels or [fn.strip()]
                fx = re.search(r'fixed at (\d+)', ft)
                if fx:
                    sp['dehumFixed'] = int(fx.group(1))
                vc = re.search(r'blood vials are bought \((\d+) credits each\)', ft)
                if vc:
                    sp['vialCost'] = int(vc.group(1))
                    vr = re.search(r'gives \+(\d+) Reflex', ft)
                    sp['vitaeReflex'] = int(vr.group(1)) if vr else None
                pf = re.search(r'\+(\d+) initiative in darkness', ft)
                if pf:
                    sp['pathfinder'] = int(pf.group(1))
                if 'Tempo cockpit' in ft:
                    sp['symph'] = True
                if re.search(r'Willpower spends per fight', ft):
                    sp['willpowerSpends'] = R['willpowerSpends']['value'].get(sid, R['willpowerSpends']['value']['default'])
                    sp['firstSpendFree'] = 'first is free' in ft
                if 'Core revival' in fn:
                    sp['coreRevival'] = True
            so = ov['species'].get(sid)
            if so:
                for k, v in so.items():
                    if k not in ('src', 'match'):
                        sp[k] = v
            sp['baseHP'] = R['pilotBaseHP']['value'].get(sid, R['pilotBaseHP']['value']['default'])
            if 'feature' not in sp:
                err(f'{w}: {name} has no feature and no override')
            elif 'names' not in sp['feature']:
                sp['feature']['names'] = [sp['feature']['name']]
            species.append(sp)

    # Rows 2-5
    rows = []
    cell_names = {}
    for n in (2, 3, 4, 5):
        t = find_table(o, 'Col', heading=f'Row {n}')
        if not t:
            continue
        row_name = t.heading.split(':', 1)[1].strip() if ':' in t.heading else t.heading
        has_dot = any(h.lower() == 'dot' for h in t.headers)
        cells = []
        for i, r in enumerate(t.rows):
            w = t.where(i)
            col = num(t.col(r, 'Col'), w)
            opt = t.col(r, 'Option')
            nm = re.match(r'^(.*?)\s*\((.*)\)$', opt)
            c = {'col': col, 'name': nm.group(1) if nm else opt}
            if nm:
                c['note'] = nm.group(2)
            if has_dot:
                c['dot'] = dots(t.col(r, 'Dot'), w)
            c['credits'] = num(t.col(r, 'Credits'), w) or 0
            c['dehum'] = num(t.col(r, 'Dehum'), w) or 0
            key = f'r{n}c{col}'
            if any(h.lower().startswith('parts') for h in t.headers):
                ptext = t.col(r, 'Parts')
                po = ov['pathParts'].get(key)
                if po:
                    c['parts'] = po['value']
                else:
                    ps = resolve_parts_text(ptext, parts, w)
                    if ps:
                        c['parts'] = ps
                um = re.search(r'With ([A-Z][A-Za-z ]+?): unlocks ([^.]+)', ptext)
                if um:
                    c['unlock'] = {'withName': um.group(1), 'text': f'With {um.group(1)}: {um.group(2)}'}
            ttext = t.col(r, 'Trait') if any(h.lower().startswith('trait') for h in t.headers) else t.col(r, 'Gets')
            tr = resolve_traits_text(ttext, trait_names, w) if ttext not in ('–', '-') else []
            if tr:
                c['traits'] = tr
            hm = re.search(r'Hatred(?: again)?(?::\s*e\.g\.\s*([^|]+)|\s*\(([^)]*)\))', ttext)
            if hm:
                c['hatredHint'] = (hm.group(1) or hm.group(2)).strip()
            c['src'] = w
            cell_names[c['name']] = key
            cells.append(c)
        rows.append({'n': n, 'name': row_name, 'hasDot': has_dot, 'cells': cells})
    for row in rows:
        for c in row['cells']:
            if 'unlock' in c:
                k = cell_names.get(c['unlock'].pop('withName'))
                if not k:
                    err(f'{c["src"]}: unlock partner not found')
                c['unlock']['with'] = k

    # Stat descriptions (pilots.md "| Stat | Used for |").
    stats = []
    t = find_table(pilots, 'Stat')
    uses = {}
    if t:
        for r in t.rows:
            uses[t.col(r, 'Stat').lower()] = t.col(r, 'Used for')
    for s in pres['stats']:
        stats.append(dict(s, use=uses.get(s['name'].lower(), '')))
        if s['name'].lower() not in uses:
            err(f'pilots.md: no "Used for" row for {s["name"]}')

    return {
        '_source': f'origins.md v{o["version"]} (backstory chart), pilots.md v{pilots["version"]} (stats, armor). Generated by tools/extract.py: do not edit.',
        'baseCredits': R['baseCredits']['value'],
        'columns': pres['columns'],
        'species': species, 'rows': rows, 'stats': stats, 'specialties': specialties,
        'armor': gear_out['armor'], 'dehumBands': R['dehumBands']['value'],
    }


# ---------------------------------------------------------------- traits

def extract_traits(tr, pres):
    out = {'unique': {}, 'generic': {}, 'heirloom': {}, 'levels': {}}

    def tid(name):
        return pres['traitIds'].get(name) or slug(name)

    t = find_table(tr, 'Trait', heading='Generic traits')
    if t:
        for i, r in enumerate(t.rows):
            w = t.where(i)
            name = t.col(r, 'Trait')
            eff = t.col(r, 'Effect')
            lim = t.col(r, 'Limit')
            g = {'name': name, 'text': eff, 'limitText': lim, 'src': w}
            lm = re.fullmatch(r'(\d+)', lim)
            if lim.startswith('no limit'):
                g['limit'] = None
            elif lm:
                g['limit'] = int(lm.group(1))
            elif re.match(r'1 per (\w+)', lim):
                g['limit'] = 1
                g['limitPer'] = re.match(r'1 per (\w+)', lim).group(1)
            else:
                g['limit'] = None
                note(f'{w}: {name} limit "{lim}" read as no limit')
            hp = re.match(r'\+(\d+) pilot HP', eff)
            if hp:
                g['hp'] = int(hp.group(1))
            mv = re.match(r'\+(\d+) pilot movement', eff)
            if mv:
                g['move'] = int(mv.group(1))
            out['generic'][tid(name)] = g

    t = find_table(tr, 'Trait', heading='Unique traits')
    if t:
        for i, r in enumerate(t.rows):
            w = t.where(i)
            name = t.col(r, 'Trait')
            eff = t.col(r, 'Effect')
            u = {'name': re.sub(r':\s*\(.*\)$', '', name), 'from': t.col(r, 'From'), 'text': eff, 'src': w}
            if re.search(r':\s*\(', name):
                u['named'] = True
            m = re.search(r'has \+(\d+) integrity', eff)
            if m:
                u['moduleIntegrity'] = int(m.group(1))
            m = re.search(r'\+(\d+) initiative in the first round', eff)
            if m:
                u['initRound1'] = int(m.group(1))
            m = re.search(r'everyone in it gets \+(\d+) initiative in round 1', eff)
            if m:
                u['squadInitRound1'] = int(m.group(1))
            if 'Fellowship 2+ effects' in eff:
                u['asFellowship2'] = True
            if name.startswith('Heirloom'):
                u['choice'] = 'heirloom'
            if 'give up all upsides of one earlier pick' in eff:
                u['giveUp'] = True
            out['unique'][tid(name)] = u
    g = dict(pres['genericChoiceTrait'])
    out['unique'][g.pop('id')] = g

    # Heirloom items: bullet list after "Heirloom items (choose one):".
    lines = tr['lines']
    try:
        k = next(i for i, l in enumerate(lines) if l.startswith('Heirloom items'))
    except StopIteration:
        err('traits.md: "Heirloom items" list not found')
        k = None
    if k is not None:
        cur = None
        for j in range(k + 1, len(lines)):
            l = lines[j]
            if not l.strip():
                if cur:
                    break
                continue
            if l.startswith('- '):
                nm, txt = clean(l[2:]).split(':', 1)
                hid = pres['heirloomIds'].get(nm.strip()) or slug(nm)
                cur = {'name': nm.strip(), 'text': txt.strip(), 'src': f'traits.md:{j + 1}'}
                if re.search(r'\bB grade\b', txt):
                    cur['grade'] = 'B'
                elif re.search(r'\bA grade\b', txt):
                    cur['grade'] = 'A'
                out['heirloom'][hid] = cur
            elif l.startswith('  ') and cur:
                cur['text'] += ' ' + clean(l.strip().lstrip('- '))
            else:
                break
        pm = out['heirloom'].get('prismatic')
        if pm:
            hp = re.search(r'shield HP: (\d+) / (\d+) / (\d+)', pm['text'])
            if hp:
                pm['shieldHP'] = {'light': int(hp.group(1)), 'medium': int(hp.group(2)), 'heavy': int(hp.group(3))}
                pm['anyFrame'] = 'fits any frame' in pm['text']
            else:
                err(f'{pm["src"]}: prismatic shield HP not found')
        db = out['heirloom'].get('divine-bolt')
        if db:
            db['part'] = 'bolt-gun'

    # Level-up traits
    lvl_tables = [x for x in tr['tables'] if x.heading.lower().startswith('level-up')]
    for x in lvl_tables:
        lm = re.search(r'Level (\d+):', x.context)
        if not lm:
            err(f'{x.where()}: level-up table without a "Level N:" line')
            continue
        lv = lm.group(1)
        lst = []
        for i, r in enumerate(x.rows):
            name = x.col(r, 'Trait')
            eff = x.col(r, 'Effect')
            e = {'id': 'generic' if name.lower().startswith('a generic trait') else slug(name), 'name': name, 'text': eff,
                 'src': x.where(i)}
            if 'more than once' in eff:
                e['repeatable'] = True
            if e['id'] == 'generic':
                e['choice'] = 'generic'
            m = re.search(r'Meltdown at (\d+)\+', eff)
            if m:
                e['meltdownAt'] = int(m.group(1))
            lst.append(e)
        out['levels'][lv] = lst
    if re.search(r'Levels 3 to 5: their trait lists come in the next release', tr['text']):
        for lv in ('3', '4', '5'):
            out['levels'].setdefault(lv, [])
        note('traits.md: level 3 to 5 trait lists are not written yet (empty lists)')

    out['_source'] = f'traits.md v{tr["version"]}. Generated by tools/extract.py: do not edit.'
    return out


# ---------------------------------------------------------------- implants, gear, xp

def extract_implants(im, pilots, ov):
    R = ov['rules']
    out = []

    def add(t, kind):
        if not t:
            return
        for i, r in enumerate(t.rows):
            w = t.where(i)
            name = t.col(r, t.headers[0])
            fit = t.col(r, 'Fitting')
            e = {'id': (kind + '-' if kind in ('prosthetic', 'mechadendrite') else '') + slug(name),
                 'name': name, 'kind': kind,
                 'fitting': 0 if fit.lower() == 'free' else num(fit, w), 'src': w}
            e['dehum'] = num(t.col(r, 'Dehum'), w) if any(h.lower().startswith('dehum') for h in t.headers) else 0
            if any(h.lower() == 'effect' for h in t.headers):
                eff = t.col(r, 'Effect')
                e['text'] = eff
                m = re.search(r'\+(\d+) pilot HP', eff)
                if m:
                    e['hp'] = int(m.group(1))
                m = re.search(r'\+(\d+) pilot movement', eff)
                if m:
                    e['move'] = int(m.group(1))
                if 'takes no weapon slot' in eff or 'take no weapon slot' in eff:
                    e['weapon'] = True
                if 'brain-stem link' in eff.lower() or e['id'] == 'brain-stem-link':
                    e['brainStemLink'] = True
                m = re.search(r'Armor (\d+) against all human-scale', eff)
                if m:
                    e['pilotArmor'] = int(m.group(1))
            else:
                e['text'] = 'Restores a lost part. No Dehumanized.'
            out.append(e)

    add(find_table(im, 'Prosthetic', heading='Prosthetics'), 'prosthetic')
    add(find_table(im, 'Implant', heading='Enhanced implants'), 'body')
    add(find_table(im, 'Mechadendrite', heading='Enhanced implants'), 'mechadendrite')
    add(find_table(im, 'Implant', heading='Brain implants'), 'brain')
    port = next((e for e in out if 'mechadendrite-port' in e['id']), None)
    for e in out:
        if e['kind'] == 'mechadendrite' and port:
            e['needs'] = port['id']
    for fid in R['nocturnForbiddenImplants']['value'] + R['symphVoiceImplants']['value']:
        if not any(e['id'] == fid for e in out):
            err(f'overrides.json: implant id "{fid}" does not exist')

    # Cross-check pilots.md's copy of the brain-stem link row.
    t = find_table(pilots, 'Implant', heading='Implants')
    if t:
        for r in t.rows:
            nm = t.col(r, 'Implant')
            mine = next((e for e in out if e['name'] == nm), None)
            if not mine:
                note(f'pilots.md implant "{nm}" is not in implants.md')
                continue
            pf = first_int(r'(\d+)', t.col(r, 'Price'), 'pilots.md implants')
            pd = num(t.col(r, 'Dehumanized'), 'pilots.md implants')
            if pf != mine['fitting'] or pd != mine['dehum']:
                note(f'pilots.md {nm}: fitting {pf}, Dehumanized {pd}; implants.md: {mine["fitting"]}, {mine["dehum"]}')

    return {
        '_source': f'implants.md v{im["version"]}. Generated by tools/extract.py: do not edit.',
        'implants': out,
        'fullConversion': R['fullConversion']['value'],
        'nocturnForbidden': R['nocturnForbiddenImplants']['value'],
        'symphVoice': R['symphVoiceImplants']['value'],
        'mechadendritesAtOnce': R['mechadendritesAtOnce']['value'],
        'conversionForbidden': R['conversionForbidden']['value'],
    }


def extract_gear(pilots, ov):
    R = ov['rules']
    armor, weapons, items = [], [], []
    t = find_table(pilots, 'Armor', heading='Pilot gear')
    if t:
        for i, r in enumerate(t.rows):
            w = t.where(i)
            name = t.col(r, 'Armor')
            th = t.col(r, 'Thrusters')
            dm = re.search(r'dodge \+(\d+)', th)
            mm = re.search(r'move \+(\d+)', th)
            price = t.col(r, 'Price')
            armor.append({'id': name.split()[0].lower(), 'name': name, 'hp': num(t.col(r, 'HP'), w),
                          'dodge': int(dm.group(1)) if dm else 0, 'move': int(mm.group(1)) if mm else 0,
                          'thrusters': bool(dm), 'price': 0 if price.lower() == 'free' else first_int(r'(\d+)', price, w),
                          'src': w})

    def price(s, w):
        return 0 if s.lower() == 'free' else first_int(r'(\d+)', s, w)

    t = find_table(pilots, 'Weapon', heading='Pilot gear')
    if t:
        for i, r in enumerate(t.rows):
            w = t.where(i)
            name = t.col(r, 'Weapon')
            sp = t.col(r, 'Special')
            dm = re.fullmatch(r'(\d+) ([KEX])', t.col(r, 'Damage'))
            rng = t.col(r, 'Range')
            e = {'id': slug(name), 'name': name, 'hit': num(t.col(r, 'Hit'), w),
                 'dmg': int(dm.group(1)) if dm else None, 'dtype': dm.group(2) if dm else None,
                 'str': num(t.col(r, 'Str'), w), 'range': 0 if rng == 'same hex' else num(rng, w),
                 'special': '' if sp in ('–', '-') else sp, 'price': price(t.col(r, 'Price'), w),
                 'singleUse': 'single use' in sp.lower(), 'antiMech': 'anti-mech' in sp.lower(), 'src': w}
            if rng == 'same hex':
                e['rangeText'] = rng
            weapons.append(e)
    t = find_table(pilots, 'Item', heading='Pilot gear')
    if t:
        for i, r in enumerate(t.rows):
            w = t.where(i)
            name = t.col(r, 'Item')
            eff = t.col(r, 'Effect')
            items.append({'id': slug(name), 'name': name, 'text': eff, 'price': price(t.col(r, 'Price'), w),
                          'singleUse': 'single use' in eff.lower() or name.lower() in ('demolition charge',),
                          'antiMech': name.lower() == 'demolition charge', 'src': w})
    return {
        '_source': f'pilots.md v{pilots["version"]} (Pilot gear). Generated by tools/extract.py: do not edit.',
        'carry': R['carry']['value'], 'armor': armor, 'weapons': weapons, 'items': items,
        'signatureInstrument': R['signatureInstrument']['value'],
    }


def extract_xp(pilots, ov):
    R = ov['rules']
    t = find_table(pilots, 'Mission', heading='Experience')
    missions = []
    if t:
        for i, r in enumerate(t.rows):
            w = t.where(i)
            m = t.col(r, 'Mission')
            xp = t.col(r, 'XP')
            lm = re.search(r'Length (\d+)', m)
            missions.append({'name': m, 'length': int(lm.group(1)) if lm else None, 'xp': num(xp, w),
                             'bonus': xp.startswith('+'), 'src': w})
    base = R['levelUpBase']['value']
    mx = R['levelMax']['value']
    to_next = {str(lv): base + lv for lv in range(1, mx)}
    total, cum = 0, {'1': 0}
    for lv in range(1, mx):
        total += base + lv
        cum[str(lv + 1)] = total
    m = re.search(r'\((\d+) XP to level (\d+)\)', pilots['text'])
    if m and cum.get(m.group(2)) != int(m.group(1)):
        err(f'pilots.md: "{m.group(0)}" disagrees with 5 + level ({cum.get(m.group(2))})')
    return {
        '_source': f'pilots.md v{pilots["version"]} (Experience). Level-up cost from overrides.json levelUpBase. Generated by tools/extract.py: do not edit.',
        'missions': missions, 'levelMax': mx, 'toNext': to_next, 'totalForLevel': cum,
    }


# ---------------------------------------------------------------- main

def write(name, obj, check=False):
    path = DATA / name
    text = json.dumps(obj, ensure_ascii=False, indent=1) + '\n'
    old = path.read_text(encoding='utf-8') if path.exists() else None
    if old == text:
        return 'unchanged'
    if check:
        return 'OUT OF DATE'
    path.write_text(text, encoding='utf-8', newline='\n')
    return 'new' if old is None else 'updated'


def main():
    building = read_md('building.md')
    rules_md = read_md('rules.md')
    pilots = read_md('pilots.md')
    origins = read_md('origins.md')
    traits = read_md('traits.md')
    implants = read_md('implants.md')
    pres = json.loads((DATA / 'presentation.json').read_text(encoding='utf-8'))
    LABELS.update(pres.get('partLabels', {}))
    ov = load_overrides()

    frames = extract_frames(building, rules_md, pres, ov)
    parts = extract_parts(building, pres, ov, frames)
    parts['ampRules'] = extract_amp_rules(building, rules_md)
    frames['critBands'] = extract_crit_bands(rules_md)
    traits_out = extract_traits(traits, pres)
    gear = extract_gear(pilots, ov)
    chart = extract_chart(origins, pilots, traits_out, parts, gear, pres, ov)
    imp = extract_implants(implants, pilots, ov)
    xp = extract_xp(pilots, ov)
    rules = {'_source': 'overrides.json (rules values that live only in prose). Generated by tools/extract.py: do not edit.'}
    rules.update({k: v['value'] for k, v in ov['rules'].items()})
    rules['versions'] = {d['name']: d['version'] for d in (building, rules_md, pilots, origins, traits, implants)}

    out = {'frames.json': frames, 'parts.json': parts, 'chart.json': chart, 'traits.json': traits_out,
           'implants.json': imp, 'gear.json': gear, 'xp.json': xp, 'rules.json': rules}
    if errors:
        print('ERRORS (files not written):')
        for e in errors:
            print('  ' + e)
    else:
        check = '--check' in sys.argv
        for name, obj in out.items():
            status = write(name, obj, check)
            print(f'{name:15} {status}')
            if status == 'OUT OF DATE':
                errors.append(f'{name} differs from the rules files: run python tools/extract.py')
    print(f'\n{len(parts["parts"])} parts, {len(frames["frames"])} frames, {len(frames["bulkheads"])} bulkheads, '
          f'{len(chart["species"])} species, {sum(len(r["cells"]) for r in chart["rows"])} chart cells, '
          f'{len(traits_out["unique"])} unique + {len(traits_out["generic"])} generic traits, '
          f'{len(imp["implants"])} implants, {len(gear["weapons"])} pilot weapons, {len(gear["items"])} items')
    if notes:
        print('\nNOTES (read and decide):')
        for n in notes:
            print('  ' + n)
    return 1 if errors else 0


if __name__ == '__main__':
    sys.exit(main())
