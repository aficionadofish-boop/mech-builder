# Rules engine and data

The builder has three layers:

1. **Rules files** (the truth): `rules.md`, `building.md`, `pilots.md`, `origins.md`, `traits.md`, `implants.md` in the folder above `site/`.
2. **Data** (`site/data/*.json`): generated from the rules files by `tools/extract.py`. Never edit the generated files by hand.
3. **Engine** (`site/js/engine/`): plain ES modules, no DOM, no dependencies. Pure functions from a build object (pilot + mech) to derived numbers and a list of issues. The UI calls the engine and draws what it returns; it computes no rules itself.

`pregens.md` is the test oracle: `tests/` rebuilds every pregen and checks every number the document lists.

## Data files

| File | Made by | Contents |
|---|---|---|
| `frames.json` | extract | frames, bulkheads (effects parsed to numbers), grades, A steps, module to-hit modifiers, heat bands, critical overflow bands (`critBands`, `rules.md` §5) |
| `parts.json` | extract | core and optional internals, reactors, Echobone, ranged and melee weapons, amps with their weapon names, the improvised attack, catalogue categories, amp rules (`ampRules`: damage types, keyword slots, keywords with slot cost, type limit and effect text, banned keywords) |
| `chart.json` | extract | species, Rows 2 to 5 (dots, credits, Dehumanized, parts, traits, Hatred hints, unlocks), stat descriptions, specialties, pilot armor, Dehumanized bands |
| `traits.json` | extract | unique, generic (with limits) and Heirloom traits, level-up lists by level |
| `implants.json` | extract | prosthetics, body implants, mechadendrites, brain implants, full conversion, species limits |
| `gear.json` | extract | pilot armor, weapons, equipment, carry limits, the Symph signature instrument |
| `xp.json` | extract | XP per mission, XP to the next level, total XP per level |
| `rules.json` | extract | every rules value that lives only in prose (copied from `overrides.json`) and the rules file versions |
| `overrides.json` | by hand | rules values from prose, each with its source line and a text snippet the extractor checks |
| `presentation.json` | by hand | ids, short labels, part groups, colours, art paths, blurbs, specialty labels. No rules numbers |
| `demos.json` | by hand | sample states (`?demo=<name>`); the `pregen-*` entries are written from `tests/pregens.js` |

Every generated record carries `src` (file:line of the table row it came from).

### What is extracted and what is overridden

Read from Markdown tables:
- `building.md`: frames, bulkheads, grades, A steps, core internals, optional internals, ranged weapons, melee weapons, amps, weapon names.
- `building.md`, Symphony amps prose: damage types ("pick its damage type (K, E or X)"), slot count ("pick two keywords"), the `- Keywords:` line ("takes both slots" and "E only" read as rules), "Not allowed". Each keyword's effect text is its own words on that line if it has any, else its `**Name:**` definition on another weapon in `building.md`, else its `**Name N:**` entry in `rules.md`.
- `rules.md` §4: module to-hit modifiers. §5: the overflow table (minor, major, torso), with a short label per cell (text before the first full stop; a colon label unless the rest is short).
- `origins.md` species features: every bold `**Label:**` in the Feature cell is listed in `feature.names` (Symph: Pathfinder, Link); the text stays whole. Link's +1 Reflex depends on positions in a fight, so the engine doesn't add it.
- `origins.md`: the species table and Rows 2 to 5. Part names are matched to part ids; choices come from "of choice (…)"; Hatred hints and the Sole Survivor unlock are read too.
- `pilots.md`: stats, XP, pilot armor, pilot weapons, equipment.
- `traits.md`: generic, unique and level-up traits, the Heirloom list.
- `implants.md`: prosthetics, enhanced implants, mechadendrites, brain implants.

Numbers inside table cells read with patterns:
- Species: Rekar "fixed at 7", the vial price, Pathfinder +1, Vitae +1 Reflex.
- Traits: Sound Constitution +2 HP, Swift +1 move, Endurance +3 integrity, Muscle Memory +2, Battle Plan +1, the prismatic shield HP.
- Parts: torpedo price and count, salvo size, Reload, Knockback, "X frames only".
- Implants: HP and move bonuses.
- The specialty list comes from its prose line in `origins.md`.

Taken from `overrides.json` (prose only, each entry names its line):
- Money: the 175 pre-built budget, 40 base credits, half-price selling, the reverse cascade torpedo price.
- Mech limits: 2 hands, reactor size per frame, weapon module integrity, which internals repeat, the core groups, life support without grades.
- Mech numbers: ENG pip effects per frame, the shield threshold formula, initiative by size, free turns, heat bands, half Reflex rounded up, charge ×2.
- Pilot numbers: base HP, move and its cap, stat caps, level cap, level-up cost, Dehumanized baseline and bands, the specialty bonus, Willpower spends, carry limits.
- Special items: the signature instrument, full conversion, the Nocturn and Symph implant limits, the brain-stem link bonuses.
- Records with no table row: the Echobone reactor, the built-in bulkhead of a stolen frame, the two special path parts (Stole a Frame, Sole Survivor's reactor), the Tyrell and Kayarian feature names, Artificial Being implants at 0 Dehumanized.
- One engine assumption: lasers fire at 2 WEP pips in the heat estimate when no pips are assigned.

### Regenerating

```
python tools/extract.py          (from site/, or with the full path from anywhere; system Python, no packages)
python tools/extract.py --check  (writes nothing; exit 1 if a data file is out of date)
```

The run prints one line per file (`unchanged`, `updated`, `new`). Then come **ERRORS**: a table or cell it could not read, or an override whose text moved; nothing is written. Last come **NOTES**: things to decide, for example a size letter in a German name that disagrees with the Size column. Running it twice gives the same files.

After regenerating, reload the site with the cache bypassed (Ctrl+F5): Python's test server lets the browser cache JSON.

When a rules table gains a column or row, the extractor usually picks it up. A new part needs an id in `presentation.json` `partIds` (otherwise it gets a slug and a note). A changed prose value needs its `overrides.json` entry updated; the `match` check reports when the sentence moved or changed.

## The build object

The saved state of one character. The mockup's `state.pilot` and `state.mech` already have this shape.

```js
{
  version: 2,                      // 2 since v0.49c: `burned` no longer holds the full conversion's burn (older builds are migrated on load)
  pilot: {
    name: 'Mara Vance',
    species: 'human',              // human | symph | tyrell | rekar | ab | nocturn | kayarian
    path: [3, 4, 3, 2],            // chosen column (1-6) for Rows 2..5; null = not picked
    dots: { species: 'willpower', r2: 'reflex', r4: 'willpower' },   // dot choice where a card offers two
    specialty: 'urban',            // needed when the species picks one
    armor: 'medium',               // flight | light | medium | heavy
    choices: {                     // keys come from the derived pilot (choiceKey)
      'r3c4:trait': 'sound-constitution',  // generic trait from Conscripted / Prestige
      'species:0:part': 'hammer',          // Tyrell weapon; 'r3c2:0:part' Arena Circuit; 'r4c6:0:part' Deserter
      heirloom: 'prismatic'                // Pride: prismatic | divine-bolt
    },
    hatred: { r4: 'the besiegers', r5: '…' },   // Hatred targets by row
    giveUp: { r4: 2 },             // Hatred of Row 4 gives up the Row 2 pick (optional)
    xp: 0,
    levelUps: [ { stat: 'reflex', trait: 'first-strike' }, { stat: 'willpower', trait: 'generic', choice: 'medic' } ],
    implants: ['brain-stem-link', { id: 'full-conversion' }, { id: 'dermal-weave', conversion: false }],
    plugged: null,                 // the mechadendrite plugged in (an implant id); null = the first one owned
    gear: { weapons: ['marksman-rifle', 'pistol'], items: ['first-aid-kit', { id: 'med-stim', qty: 3 }] },
    vials: 2,                      // Nocturn blood vials bought
    marks: 0,                      // Dehumanized marks (deeds)
    burned: 0,                     // Willpower burned for good, besides the full conversion's (the engine adds that one)
    sold: ['r2c4:0']               // path parts sold at half price (one entry per unit)
  },
  mech: {
    frame: 'heavy',                // light | medium | heavy | null
    bulkhead: 'military',          // standard | lightweight | reinforced | reflective | military | reactive | stolen
    frameFree: false,              // true with bulkhead 'stolen': the Light frame from Stole a Frame
    budget: 'pilot',               // 'pilot' (backstory credits, path parts free) | 'prebuilt' (175)
    parts: [
      { uid: 1, id: 'reactor-l', grade: 'C' },
      { uid: 2, id: 'distributor', grade: 'C', free: true, src: 'r3c4:0' },   // from the path
      { uid: 6, id: 'heat-sink', grade: 'C', on: false },                     // switched off (heat sinks default off)
      { uid: 8, id: 'railgun', grade: 'C', slot: 'hand-R' },                  // hand-L | hand-R | gimbal-1..4
      { uid: 9, id: 'module-reinf', grade: 'C', target: 'head' },             // a part uid, or 'head'
      { uid: 11, id: 'torpedo', grade: 'C', torpedoes: 2, cascade: 1 },       // reverse cascade torpedoes need the unlock
      { uid: 12, id: 'amp-m', grade: 'C', dtype: 'E', keywords: ['brawler', 'precise'] }   // amp: type K | E | X, keyword ids (parts.js AMP_KEYWORDS)
    ],
    stabilizerTarget: null,        // uid of the oversized weapon on the stabilizer (default: the first one)
    pips: { WEP: { 8: 2 }, ENG: 4, SHD: 0 },   // WEP may be a number or { uid: pips }
    nextUid: 12
  },
  customNames: { railgun: 'Old Faithful' }   // custom weapon names (the mockup keys them by part id)
}
```

Path part keys (`src`, `sold`, `choices`): `species:N` for the species' parts, `rRcC:N` for the N-th part of the card in Row R, column C, `heirloom` for the Pride item. The derived pilot lists them in `parts[].key`.

Missing fields take defaults (`defaultPilot()`, `defaultMech()`, `defaultBuild()`).

## API

```js
import * as E from './js/engine/index.js';
const data = await E.loadData('data/');            // browser; Node: E.indexData({ frames, parts, ... }) from the JSON files
const res = E.deriveBuild(data, build);            // { pilot, mech, money, issues, errors, warnings, legal }
```

| Function | Returns |
|---|---|
| `loadData(base, { demos })` / `indexData(raw)` | the data object: lists plus lookups (`frame`, `bulkhead`, `part`, `species`, `implant`, `gearItem`, `armor`, `category`), `rules`, `xp`, `traits`, `grades`, `aSteps`, `moduleMods` |
| `deriveBuild(data, build)` | pilot report, mech report, `money` (credits, spend, available, mechList, mechFree, mechPaid, budget, savings), all issues with `scope` |
| `derivePilot(data, pilot, { frame })` | the pilot report (below). `frame` sizes Sole Survivor's reactor and prices sold frame-class parts |
| `deriveMech(data, mech, pilotReport)` | the mech report (below). Pass `null` for a pre-built mech with no pilot |
| `partStats(data, part, grade, frameId, { torpedoes, cascade })` | space, power, cost, integrity, armor and performance of one part after its grade |
| `checkAdd(data, mech, report, part, grade, pilotReport)` | `{ hard: [short texts], soft: [{ key: 'affordable' or 'powered', text }], st }` for a catalogue row |
| `pickSlot(report, part, target)` | the hardpoint a new weapon goes to |
| `pathLegality(data, pilot, rowIndex, col)`, `legalColumns`, `nextRow`, `withPick(path, rowIndex, col)` | chart moves (row index 0 = Row 2) |
| `weaponName(data, part, { grade, mode, custom })`, `weaponNames(data, part, grade, custom)` | standard (C-RG-14 Gungnir), German, custom |
| `issue(code, params)`, `ISSUE_CODES` | the issue catalogue (`js/engine/issues.js`) |
| `gradesFor(part)`, `isWeapon(part)`, `mountKind(part)`, `listPrice(...)` | helpers |

### Pilot report (main fields)

- Path: `species`, `cells` (picked cards, `givenUp`), `dotSources`, `stats`, `statsCreation`, `done`.
- Money: `credits` (base + species + path + sold parts) with `creditLines`; `spend` (vials, implants, gear, total); `available` (left for the mech); `sold`.
- Path parts: `parts` (`key`, `part`, `grade`, `qty`, `choiceKey`, `options`, `special`); `unlocks` (`{ id, text }`).
- Traits: `traits` (`kind` unique, generic or level; `choiceKey`, `options`, `chosen`, `targetKey`); `specialty`, `specialtyPick`.
- Numbers: `hp` and `hpLines`, `armor`, `dodge`, `move` and `moveLines`, `willpower` (max, pool, spends, firstFree, allyReroll), `initiative` (base, brainStemLink, conditional bonuses).
- Dehumanized: `dehum`, `dehumLines`, `dehumBand`, `fellowshipPenalty`.
- Growth: `level`, `xp` (total, needForLevel, nextLevelAt, toNext), `implants`, `gear` (weapons, items, slot counts, limits).
- `flags` (endurance, airOfAuthority, symph, brainStemLink, cascade, muscleMemory, battlePlan, pathfinder, vitae), `issues`.

### Mech report (main fields)

- Parts: `items` (each installed part: `part`, `st`, `on`, `slotId`, `stabilized`, `free`, `issues`, short `problems` and `warnings`, `module`, `wouldSwitchOff`, amps: `ampKeywords`), `slots` (hardpoints and the `uid` each holds), `noMount`, `pathParts` (installed, sold, remaining), `stabCandidates` and `stabUid` (oversized weapons, the one on the stabilizer), `reinfTargets` (`{ key: 'head' or uid, uid, kind, by }`: every module a reinforcement can go on and the reinforcement holding it).
- Space and power: `capacity`, `spaceUsed`, `spaceLeft`, `output`, `draw` (switched-on parts), `drawAll`, `powerLeft`, `off` (what to switch off when over).
- Pips: `pips`, `shift`, `reallocations`, `pipsAlloc`, `engine`.
- Chassis: `move`, `moveBase`, `charge`, `topSpeed`, `dodge`, `armor` (K, E, X on torso and limbs), `integrity` (torso, arm, leg), `shield` (size, value, threshold; prismatic: hp), `lock`, `initiative` (mod, lines, conditional), `improvised`, `freeTurns`.
- Weapon lines also carry `wep` (its WEP pips), `dmgNow` (a laser's damage at those pips), `reloadNow` (Reload after the pip cut) and `silent` (an amp with the Tempo cockpit off or no voice).
- Heat: `heatShed`, `heat` (full round), `heatBase` (without missiles and torpedoes), `heatMissiles`, `heatTorpedoes`, `heatNet`, `heatLines`.
- Sheet: `modules` (torso, limbs, head, internals, weapons with integrity, armor, to-hit modifier), `internalsTable` (d10 or d20 numbers for random internal hits), `externalsTable` (E1 to E6 for the d6), `weapons` (`no` W1 onward, name, hit with the pilot bonus, `hitLocked` with a targeting computer, damage, Strength, range, ammo and refills, heat, keywords, integrity, armor).
- Money: `listCost`, `freeValue`, `cost` (paid), `budget`, `budgetMode`, `creditsLeft`. Then `issues`.

### Issues

`{ code, level, text, short, ...params }`. `level` is `error` (breaks a rule), `warn` (allowed but unfinished or wasteful, such as over power or a missing choice) or `info` (a note, such as an idle odd pip). `text` is a full sentence for lists, `short` a few words for badges. Part issues carry the part's `uid`. The codes and texts are in `js/engine/issues.js`.

### Readings the engine makes

Marked ⚠ in the rules or not written there; change them in the engine if the designer decides otherwise.
- Path parts are free only on the pilot budget. On the 175 budget a part marked free is charged.
- Over the output, the parts to switch off are picked from the last installed backwards, never core parts.
- Heat estimate: every working weapon fires once; lasers at their WEP pips (2 when none are assigned), missiles as full 6-missile salvos and torpedoes one per tube, both counted apart from `heatBase`; one amp sings.
- The brain-stem link gives +2 initiative at Dehumanized 5+ (the final value, implants included).
- A module reinforcement may go on the head (Symph-M and Symph-H do), as `rules.md` §4 allows.
- The stabilizer carries `stabilizerTarget`, else the first oversized weapon.
- A torpedo tube's grade multiplies the tube price only; torpedoes stay 5 each. Reverse cascade torpedoes cost 10 each instead of 5; on a path tube the extra is paid.
- Several ammo reserves add their refills.
- Grenades and anti-mech rockets count as single-use items (3 to a slot), not as weapons.
- The Deserter's "weapon worth up to 12" excludes amps (Symph only).
- Body implants fitted with a full conversion cost half (round up the total) unless marked `conversion: false`.
- The prismatic shield threshold is SHD pips (it's B grade, so no grade modifier).
- Amp keywords and damage types come from `building.md`, Symphony amps (`parts.json` `ampRules`, indexed as `data.amp`). A missing type or an open keyword slot is a note (both are picked at each mission briefing; the stored pick is the usual one).
- WEP pips on a weapon that isn't a laser or a Reload weapon are an error (designer ruling); more than a laser's max pips or a weapon's Reload is a warning.
- An empty torpedo tube makes no heat. An amp whose Tempo cockpit is switched off is silent (warning) and makes no heat.

### Pilot additions (phase 2a)

Build object, `pilot`: `callsign`, `player`, `notes` (text, no rules); `spent` (Willpower spent, refreshes between missions);
`choices['<choiceKey>:sub']` and `levelUps[n].sub` (terrain for Learned Survivor, species for Linguist: their limit counts per pick).

In `js/engine/pilot.js` (import from there):

| Function | Returns |
|---|---|
| `whatIf(data, pilot, mutate, opts, before)` | derives the pilot before and after `mutate(copy)`: `added` / `removed` issues, `errors`, `warns`, `delta` (credits, available, dehum, hp, move, dodge, willpower, implants, gear, level). The desk uses it for every lock and tooltip |
| `pathPartSales(data, report, mechParts, frameId)` | per path part: qty, installed in the mech (free, same `src`), sold, spare, sale value, sellable and the reason |
| `IMPLANT_PACKAGES`, `applyPackage(data, pilot, id, choice)` | The Psycho and The Priest; adds the missing implants (repeats counted). The Priest adds the mechadendrite `choice` (`MECHADENDRITE_IDS`, default medical) and plugs it in |
| `implantRepeatable(def)` | prosthetics and extra hearts |
| `implantTiers(data, def)` | the 5+ / 8+ effects of the brain-stem link (and the Machine link) |
| `genericSubOptions(data, def, species)`, `genericSubName` | terrains, or species languages (not the own one; Symphs speak the human one) |

Report additions: `willpower.spent`, `.burned` (all burns), `.burnedOther`, `.burnedConversion`, `.stat`; `mechadendrites` (`owned`, `plugged`, `atOnce`), plugged-in flags on mechadendrite implants; `gear.vials` (`qty`, `slots: 0`); Hatred traits carry `giveUpKey`, `giveUp` (applied row), `giveUpRequested`, `giveUpOptions`, `melee`; generic traits carry `sub`, `subOptions`, `subKey`; `genericCounts`; `flags.hatredMelee` counts Hatreds that gave up a pick.
Issues from choices carry `area` (`parts`, `traits`, `level`) and `key`, so a panel can show its own.

Readings added: Hatred give-ups apply from the last row up, so a Hatred whose own pick is given up loses its give-up (`GIVE_UP_LAPSED`).
Only prosthetics and extra hearts may be fitted twice (`IMPLANT_DUPLICATE`). The stolen frame and Heirloom items can't be sold (`SOLD_NOT_SELLABLE`, `SOLD_HEIRLOOM`). The +1 melee of Hatred needs a given-up pick.

### Designer rulings (v0.49c)

| Ruling | Engine |
|---|---|
| Several mechadendrites owned, one plugged in; swap outside a fight | `pilot.plugged`, `MECHADENDRITE_SPARE` (info), `MECHADENDRITE_NOT_OWNED` |
| The same implant only once, except prosthetics and extra hearts | `IMPLANT_DUPLICATE` |
| Blood vials take no carry slots | `gear.vials.slots` 0; item slots unchanged |
| Heirloom items and the stolen frame can't be sold | `SOLD_HEIRLOOM`, `SOLD_NOT_SELLABLE`; `pathPartSales` locks the key with the reason |
| Full conversion always burns 1 Willpower, on top of earlier burns | added by the engine (`CONVERSION_BURNED` info, `CONVERSION_BURN_OVER`); `migratePilot` takes it out of version 1 builds |
| Hatred's +1 melee only with a give-up | trait `melee`, `flags.hatredMelee` |
| No full conversion for Artificial Beings | `CONVERSION_NOT_AB` (`rules.conversionForbidden`) |
| The Priest includes one mechadendrite of choice | `applyPackage(..., 'priest', choice)` |
| Amp keywords picked at each mission briefing; the site keeps the usual pick | `AMP_KEYWORDS_OPEN` text, weapon line `keywordsAtBriefing` |
| WEP pips only on lasers and Reload weapons | `PIPS_NOT_ALLOWED` (error) |
| Module reinforcement may go on life support | `reinfTargets` lists life support as an internal |
| Sheet numbering: externals E1 to E6 (d6), weapons W1 onward | `externalsTable`, `externalsDie`, weapon line `no` |

## Tests

Node is installed, so the tests run in Node (no browser needed):

```
cd site
node --test "tests/*.test.js"      (or: npm test)
```

| File | Checks |
|---|---|
| `tests/pregens.test.js` + `pregens.js` | the 7 pregens of `pregens.md` and the 3 examples of `origins.md` as build objects. Every pilot and mech number the documents list (stats to gear slots, space to every module's integrity), and no rule errors |
| `tests/samples.test.js` | the 16 mechs of the `building.md` sample tables: space, output, pips, move, dodge, cost, no rule errors |
| `tests/mech.test.js` | phase 2b mech rules: amp damage type and keywords (slots, Knockback 2, Scorch needs E), Tempo switched off, WEP pips per weapon (laser damage and heat, Reload cut, extras), pools and Heavy pairs, torpedo count and cascade, reinforcement targets, stabilizer target, slot swaps, the prismatic shield on a Light, selling a path part |
| `tests/engine.test.js` | one test per rule: path, stats, money, Dehumanized, Hatred give-up, level-ups, implants (The Psycho, The Priest), gear, sizes, mounts, grades, one-of-each, frame limits, Symph parts, power, pips, path parts, names, `checkAdd`, heat |
| `tests/pilot2.test.js` | generic sub-choices, give-up chains, implant duplicates and packages, Willpower spent and burned, selling path parts, `whatIf` |
| `tests/extract.test.js` | `tools/extract.py --check`: the data files match the rules files |
| `tests/rulings.test.js` | one test per designer ruling of v0.49c (mechadendrites, duplicates, vials, selling, conversion burn and migration, Hatred melee, Artificial Beings, The Priest, amp keywords, WEP pips, life support reinforcement, sheet numbering) |
| `tests/store.test.js` | phase 3: the 7 pregen demos are legal; compact builds and share links round-trip every number and stay under 1,200 characters; `sanitizeBuild` reads the export wrapper, a bare build and a saved state, refuses junk and lists dropped ids; amp keywords, critical bands and the Symph feature names come from the rules files |

A failing pregen test lists each number as "engine X, expected Y". If the engine is right and the document is wrong, the document needs fixing (the tests copy the documents' numbers on purpose).

## How the mockup uses it

- `js/data.js` calls `loadData` (data files plus `demos.json`).
- `js/mech/derive.js` and `js/pilot/tally.js` keep their old function names as thin adapters over the engine, so the mockup's screens draw engine values. `tally()` returns the pilot report with `unlocks` as plain texts.
- `js/names.js` uses the engine's `weaponName`.
- The mech screen passes the derived pilot to the engine; the pilot budget is `available` (credits after vials, implants and priced gear).

### Saving and the sheet (phase 3)

Engine (`js/engine/build.js`):

| Function | Returns |
|---|---|
| `sanitizeBuild(data, raw)` | `{ build, problems, report }`. Reads `{ format: 'mech-ttrpg-build', build }`, a bare build or a saved site state. Unknown species, frames, bulkheads, parts, implants and gear are dropped or reset, bad grades become C, duplicate uids are renumbered, a gap in the path clears the picks after it; each fix is a `fixed` problem. Then the build is derived: rule errors become `error` problems and the warnings one `warn` line. Junk gives `build: null` and one `fatal` problem. Never throws |
| `BUILD_FORMAT` | `'mech-ttrpg-build'`, the export file's format tag |

Browser (`js/store.js`, no rules):
- Roster: `localStorage['mech-ttrpg-roster-v1']` = `[{ id, name, savedAt, build, summary }]`. `state.rosterId` links the build on screen to its entry; `sameBuild` compares builds after `compactBuild` (key order ignored), which lights the header's Roster lamp.
- `compactBuild(build)` drops defaults (`{ v, p, m, n }`; parts lose grade C and a uid equal to their position). `expandBuild` restores them.
- Share links: `#b=z<base64url of deflate-raw JSON>` (`CompressionStream`), or `#b=j<base64url JSON>` without it. About 550 to 700 characters for the pregens. `main.js` reads the hash on load and on `hashchange`, checks it with `sanitizeBuild`, stores an unsaved build on screen in the roster, loads the shared one on the sheet and clears the hash.
- Files: `exportFile` downloads `<name>.mech.json` (the wrapper plus `rules` and `exported`); `pickJsonFile` opens the picker.

The sheet (`js/sheet/view.js`, `css/sheet.css`) is laid out at 1400 × 966 px (the ratio of A4 minus 8 mm margins) and shown with CSS `zoom`: it fits the window when that keeps at least 90 %, otherwise it fits the width and scrolls. Print CSS hides everything else and zooms the page to 0.755 (A4) or 1.088 (A3); `main.js` writes the `@page` size into `#page-style` from `ui.paper`. `beforeprint` renders the sheet, so Ctrl+P prints it from any screen. The sheet reads `deriveBuild` only: externals are E1 to E6 from `externalsTable` (torso, arms, legs, head), internals use `internalsTable`, weapons `mech.weapons` with the name from `names.js` (the header toggle).

## The screens (UI notes)

### File layout

```
index.html             page shell, header, shared SVG filters and patterns (chalk, paper grain, hatching)
404.html, .nojekyll    GitHub Pages: unknown paths go to index.html; no Jekyll processing
favicon.svg            mech head on a gear
serve.cmd              local server for Windows (not needed at runtime)
fonts/                 bundled OFL fonts, fonts.css, license texts
css/base.css           tokens, header, push buttons, metal key rows, flip switches, LEDs, chips, badges, toasts
css/pilot.css          hall scene, notice board, index cards, yarn and pins, clipboard, desk
css/mech.css           hangar layout, blueprint, glass layers, legend, hardpoints, instrument panel, shop, catalogue
css/sheet.css          the sheet, its toolbar, the roster drawer, print rules
js/main.js             boot, share links, demo states, header, screen switching, printing
js/state.js            the one state object, localStorage, subscribe/update, buildOf, loadBuild
js/store.js            roster, compact builds, share links, JSON files
js/data.js             loads data/*.json through the engine (loadData)
js/engine/             the rules engine: pure ES modules, no DOM
js/names.js            weapon naming modes and inline rename
js/ui/                 dom.js (h, s helpers), anim.js, controls.js (shared widgets), feature.js (species feature labels)
js/pilot/              the hall and the desk (tally, chart, clipboard, stats, desk, deskkit, idstrip, intake, growth, gear, implants, view)
js/mech/               the hangar (derive, blueprint, centerpiece, meters, catalogue, distributor, options, view)
js/sheet/view.js       screen 3
js/roster/drawer.js    the roster drawer, import panel, share field, About plate
data/*.json            generated by tools/extract.py (overrides.json, presentation.json and demos.json by hand)
data/text.json         page text replacements ({} here; the site kit writes it), applied by js/ui/text.js in h()/s()
tools/extract.py       rules Markdown -> data/*.json
tools/make_mech_art.py the three mech drawings
tests/                 Node tests
art/mechs, art/species SVG drawings
```

### Look and controls

The scenes (the navy hall with its notice board and clipboard, the blueprint sheet, the printed sheet) carry their own style. Everything around them is an industrial control panel:
- black panels with hard edges, chamfered corners and screws; signal colours (amber, red, LED green);
- push buttons that press in; metal key rows with an LED over the active key;
- flip switches with an LED for binary choices; LED keys for multi-select;
- no dropdown menus anywhere.

Pilot screen: species card, then one card per row; legal cards glow; pins and red yarn link the picks; hover shows an index card and ghost changes on the clipboard. The desk asks the engine (`whatIf`) before every action: a key that would break a rule is locked with the engine's sentence as its tooltip. Panels: ID strip and status board, stat dots, pilot numbers and specialty, path parts (choices, selling), traits (Hatred targets and give-ups, generic and Heirloom picks), Willpower and marks, level and XP, gear bays, implants, notes.

Mech screen, left: the blueprint (chalk drawing, glass filled by area, legend, hardpoints with name tags, drag or click to move weapons, no-mount tray, error stamp). Under it the instrument panel (voltmeter, heat dial, odometers, pip lamps, data plate, title plate).
Mech screen, right: the shop. Budget switch, frames, bulkheads, warnings with a Switch off key, the path parts tray, the installed list (grade keys, power switches, per-part settings), the distributor, the catalogue (sorting, filters, reason badges).

Sheet screen: toolbar (paper A4 / A3, Print / PDF, Share link, Export JSON, error and open-choice lamps), then the page.

Swapping the mech art: the drawings in `art/mechs/` come from `tools/make_mech_art.py`. A replacement keeps `#hull` (closed paths, no transforms; their union is the glass), `#lines` (visible strokes), `#construct` (hidden on thumbnails) and `#anchors` (circles `hand-L`, `hand-R`, `gimbal-1` to `gimbal-N`, with `data-tx` / `data-ty` for the name tag). Species silhouettes use `.fig`, `.glow` and `.glowline`.

### Demo states

`?demo=<name>` replaces the state; `&view=pilot|mech|sheet`, `&names=standard|german|custom`, `&still=1` (no animation), `&roster` (open the drawer). Besides the seven `pregen-*` builds: `pilot-empty`, `pilot-mid` (add `&preview=r4c4` for the hover preview), `pilot-done`, `pilot-nocturn`, `mech-empty`, `mech-mid`, `mech-nearly-full`, `mech-full`, `mech-over`.

### Mock or simplified

- The heat gauge is one full round with every working weapon firing (lasers at their WEP pips, 2 when none are assigned; a full missile salvo; one torpedo per loaded tube; one amp).
- The pips are one allocation (the first of a fight).
- Amp keywords are stored on the amp as the usual pick; in play they are picked again at each mission briefing.
- Path parts are free only with the pilot budget; on the 175 budget they are charged.

### Decisions and open questions

Confirmed by the designer: grapple claws take a hand; changing the frame swaps the reactor to the new size; path parts install free and keep their grade; the heat gauge assumptions above; the bulkhead stays optional, shown as "Standard issue".

Still to confirm: layer order in the glass by category; power as a needle voltmeter plus a per-module strip; the installed list above the catalogue; "Stole a Frame" sets a Light with a built-in reinforced bulkhead and frame cost 0; the sheet layout (below).

### Screenshots

Kept in `screenshots/` locally (not in the repository). Phase 3: `sheet-*` (the sheet at 1440 × 900 and 1920 × 1080, German names, an illegal build, the A4 and A3 print PDFs rasterised, 1366 and 2560 widths) and `save-*` (roster drawer, armed delete, import problems, share link, a shared link opened). Earlier phases: `pilot-*`, `mech-*`, `controls-*`.

### Still missing

- Pilot: level 3 to 5 trait lists (rules not written yet), current HP and Dying tracking.
- Mech: heat per round as a choice of what fires.
- Mobile layout (below 1200 px the page scrolls sideways; the hangar needs about 680 px of height).
