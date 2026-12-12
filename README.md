# Mech TTRPG builder (rules v0.48)

A fan-made playtest tool for Square's mech tabletop RPG. It builds a pilot from the backstory chart and a mech from the parts list, checks both against the rules, and prints the pair on one landscape page.

It runs in the browser as a static site: plain HTML, CSS and JavaScript, no accounts, no server code, no tracking. Nothing you build leaves your browser unless you export a file or share a link.

The rules are still changing. Every number comes from the rules files of v0.48; where the builder and the rulebook disagree, the rulebook wins. Please report the difference.

## Using it

The header has three screens and a few keys that work everywhere:

| Key | What it does |
|---|---|
| 01 Pilot | The recruiter's hall: the backstory chart on a notice board, then the desk with stats, traits, Willpower, XP, gear and implants |
| 02 Mech | The hangar: the blueprint of your frame, the instrument panel, the installed parts and the catalogue |
| 03 Sheet | Pilot and mech side by side on one page, ready to print |
| Weapon names | Standard (C-RG-14 Gungnir), German (Schienenkanone 14L) or Custom. In Custom, click a weapon name in the hangar to rename it. The sheet follows the same setting |
| Roster | Saved builds, JSON files and share links (below). Its lamp is lit while the build on screen has changes the roster doesn't hold |
| Start over | Clears the pilot and the mech on screen after asking. Saved builds stay |

### 1. The pilot

1. Click a species card, then one card in each of the four rows. Cards you can pick next glow; the rest are dimmed. Hover a card to read it; the clipboard shows what it would change.
2. Clicking an earlier row goes back to it. Clicking your current pick again takes it back.
3. Scroll down to the desk. Fill in the name, callsign and player. Pick the stat dots and the choices your cards offer (a specialty, a generic trait, a weapon), then name your Hatred targets. Buy gear and implants last.
4. Each panel ends with its lamps: red for a rule error, amber for an open choice, blue for a note. Keys that would break a rule are locked, and their tooltip says why.

### 2. The mech

1. Pick a frame (Light, Medium or Heavy) and a bulkhead.
2. Choose the budget: the pre-built 175 credits, or your pilot's own credits (path parts then install for free from the tray).
3. Install parts from the catalogue. The filters show what fits, what you can afford and what the reactor can power. Weapons go to the first free hardpoint; click a hardpoint first to aim the next weapon at it, or drag a weapon to another hardpoint.
4. Under each installed part you set its grade (C, B, A), switch it on or off, and pick its settings (mount, torpedoes, amp damage type and keywords, the module a reinforcement sits on).
5. Share the reactor's pips between WEP, ENG and SHD in the distributor. The gauges follow.
6. The stamp on the blueprint counts the rule errors. "Passes inspection" means the build is legal.

### 3. The sheet

Everything you need at the table on one landscape page:

- Pilot: identity, path, stats, HP, dodge, move, initiative, armor, Willpower, Dehumanized, traits with their effects, implants, gear and credits, plus ruled lines for notes.
- Mech: frame, bulkhead, space, power, cost. Move, dodge, initiative, lock range, heat shed, free turns, pips, shield.
- Weapons: one line each with hit (your pilot bonus included), damage, Strength, heat, range, reload, ammo with boxes to tick, keywords, and the weapon module's integrity and armor.
- Modules: externals E1 to E6 for a d6, internals numbered for the random-internal roll (d10, or d20 past ten), with write-in boxes for damage and overflow.
- A heat track with the Hot, Venting and Meltdown bands, the pip allocation, and the overflow bands of the criticals table as a legend.

**Printing.** Press Print / PDF (Ctrl+P works too, from any screen). Pick the paper size first with the A4 / A3 keys on the sheet. In the print dialog:

- Printer: your printer, or "Save as PDF" for a file.
- Layout: landscape (already set). Margins: Default.
- Switch on "Background graphics" so the stripes, stamps and heat colours print.

A4 fits the page at about 6.5 pt text; A3 prints the same page at full size.

### Saving and sharing

Open **Roster** in the header.

- **Save** keeps the build on screen in this browser. Save as new adds a second entry. Each saved build has Load, Copy and Delete (Delete asks for a second press).
- **Export JSON** downloads the build as a `.mech.json` file. **Import JSON** reads one back. The builder checks the file first and lists anything it had to drop or fix (an unknown part, a broken field) and any rule errors, so you decide before it loads.
- **Share link** packs the whole build into the address (`…/index.html#b=…`, usually 400 to 800 characters) and copies it. Whoever opens it gets the build on the sheet. If they had an unsaved build on screen, it goes into their roster first.

Saved builds live in the browser's local storage: clearing site data removes them. Export a file to keep a build safe or move it to another computer.

### Demo builds

Add `?demo=<name>` to the address to open a prepared build. It replaces the build on screen.

| Demo | Build |
|---|---|
| `pregen-mara` | Mara Vance "Long Shot", Human, Heavy Bastion-rail |
| `pregen-tavik` | Tavik Orrun "Anvil", Tyrell, Heavy Grappler-hammer |
| `pregen-liora` | Liora Vey "Encore", Symph, Medium Symph-M |
| `pregen-sef` | Sef Talun "Hush", Kayarian, Light Stalker |
| `pregen-brakka` | Brakka "Clinch", Rekar, Medium Wrestler |
| `pregen-tally` | TALLY-9 "Nine", Artificial Being, Heavy Lancer |
| `pregen-ysolde` | Ysolde Carrow "Nightfall", Nocturn, Heavy missile boat |

These are the seven pregens of `pregens.md`. The pilot and mech screens have more demo states for design review (listed in `ENGINE.md`).

## Running it yourself

Browsers refuse to load the data files from a `file://` address, so open the folder through any local web server:

- Windows: double-click `serve.cmd`. It starts Python's web server in this folder and opens http://localhost:8000. Close the console window to stop it.
- Anywhere with Python 3: `python -m http.server 8000` in this folder, then open http://localhost:8000.
- Any other static server pointed at this folder works the same way.

To publish it, serve this folder as it is. For GitHub Pages: push the folder as the repository root and turn on Pages for the main branch (root). All paths are relative, `.nojekyll` keeps Pages from processing the files, and `404.html` sends stray addresses to the builder.

Fonts are bundled (Chakra Petch, Saira Stencil One, Share Tech Mono, all under the SIL Open Font License). Nothing is fetched from other sites.

## Where the numbers come from

The rules live in Markdown files next to this folder: `rules.md`, `building.md`, `origins.md`, `pilots.md`, `traits.md`, `implants.md` (and `pregens.md` for the test builds). `tools/extract.py` reads their tables and writes `data/*.json`. A few values that only exist as prose sit in `data/overrides.json`, each with the line it came from. The browser code computes every number from that data with the rules engine in `js/engine/`.

When the rules change:

```
python tools/extract.py           regenerate data/*.json (system Python, no packages)
python tools/extract.py --check   check that the data matches the rules files
node --test "tests/*.test.js"     run the tests (Node 18 or newer)
```

The tests rebuild all seven pregens and every sample mech of `building.md` and compare each number with the documents. Developer notes (the build format, the engine API, the data files, the screen code) are in `ENGINE.md`.

## Credits

- Game and setting: Square. Rules: Square and the playtest group (playtest v0.48).
- Builder: made for the playtest group as a fan tool. Not an official product.
- Fonts: Chakra Petch (Cadson Demak), Saira Stencil One (Omnibus-Type), Share Tech Mono (Carrois Apostrophe), all SIL Open Font License 1.1; license texts in `fonts/`.
- Mech and species drawings: generated for this site (`tools/make_mech_art.py`, `art/`).
