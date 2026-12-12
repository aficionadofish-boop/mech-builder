// Issue catalogue: every legality message the engine can produce.
// An issue is { code, level, text, short, ...params }.
//   level: 'error' (the build breaks a rule), 'warn' (allowed but worth fixing, or unfinished), 'info' (a note).
//   text:  a full sentence for lists; short: a few words for badges.
// Texts follow the rulebook style: plain statements, no flourishes.

const list = a => a.join(', ');

const CATALOGUE = {
  // ---- mech: frame and budget
  NO_FRAME: ['warn', () => 'No frame yet: pick Light, Medium or Heavy.', () => 'No frame'],
  CORE_MISSING: ['error', p => `Missing core parts: ${list(p.missing)}. Every mech needs a reactor, a power distributor, sensors and life support.`, p => `Needs ${list(p.missing)}`],
  SPACE_OVER: ['error', p => `Space ${p.used}/${p.max}: ${p.over} over the limit.`, p => `${p.over} space short`],
  POWER_OVER: ['warn', p => `Power ${p.draw}/${p.output}: ${p.over} over the output. In the Power step switch off ${list(p.off)}.`, p => `${p.over} power over`],
  NO_OUTPUT: ['warn', () => 'No working reactor: the output is 0.', () => 'No reactor'],
  BUDGET_OVER: ['error', p => `Cost ${p.cost}, budget ${p.budget}: ${p.over} credits over.`, p => `${p.over} credit${p.over === 1 ? '' : 's'} over`],
  FRAME_UNKNOWN: ['error', p => `Unknown frame "${p.id}".`, () => 'Unknown frame'],
  BULKHEAD_UNKNOWN: ['error', p => `Unknown bulkhead "${p.id}".`, () => 'Unknown bulkhead'],
  STOLEN_FRAME_ONLY: ['error', () => 'The built-in reinforced bulkhead comes only with the Light frame from Stole a Frame.', () => 'Stole a Frame only'],
  STOLEN_FRAME_NOT_ON_PATH: ['error', () => 'The frame is marked as stolen, but the path has no Stole a Frame.', () => 'Not on the path'],
  STOLEN_FRAME_BULKHEAD: ['error', () => 'A stolen frame keeps its built-in reinforced bulkhead: no other bulkhead.', () => 'Built-in bulkhead'],

  // ---- mech: parts
  PART_UNKNOWN: ['error', p => `Unknown part id "${p.id}".`, () => 'Unknown part'],
  GRADE_NOT_AVAILABLE: ['error', p => `${p.name} has no ${p.grade} grade (available: ${list(p.grades)}).`, p => `No ${p.grade} grade`],
  FRAME_ONLY: ['error', p => `${p.name}: ${list(p.frames)} frames only.`, p => `${list(p.frames)} only`],
  REACTOR_SIZE: ['error', p => `${p.name} doesn't fit a ${p.frame}: the reactor size must match the frame (${p.want}).`, p => `Needs reactor ${p.want}`],
  SPECIES_ONLY: ['error', p => `${p.name}: ${p.species} pilots only.`, p => `${p.species} pilot only`],
  SPECIES_UNSET: ['warn', p => `${p.name} needs a ${p.species} pilot; no pilot species is set.`, p => `Needs a ${p.species} pilot`],
  TEMPO_NOT_SYMPH: ['warn', () => 'The Tempo cockpit does nothing for a pilot who isn\'t a Symph.', () => 'Symph pilot only'],
  NEEDS_TEMPO: ['error', p => `${p.name} needs a Tempo cockpit to fire.`, () => 'Needs a Tempo cockpit'],
  ONE_PER_MECH: ['error', p => `${p.name}: one per mech.`, p => p.group === 'reactor' ? 'Has a reactor' : 'One per mech'],
  SIZE_NEEDS_STABILIZER: ['error', p => `${p.name} is size ${p.size}; a ${p.frame} frame carries up to ${p.max}. It needs a weapon stabilizer.`, p => `Size ${p.size}: needs a stabilizer`],
  STABILIZER_TAKEN: ['error', p => `${p.name} is size ${p.size}, and the weapon stabilizer already carries the ${p.other}.`, () => 'Stabilizer already used'],
  SIZE_TOO_BIG: ['error', p => `${p.name} is size ${p.size}: too big for a ${p.frame} frame, even with a stabilizer.`, p => `Size ${p.size}: too big`],
  STABILIZED: ['info', p => `${p.name} rides on the weapon stabilizer.`, () => 'On the weapon stabilizer'],
  STABILIZER_UNUSED: ['warn', () => 'The weapon stabilizer carries no oversized weapon.', () => 'Stabilizer unused'],
  STABILIZER_TARGET_BAD: ['error', p => `The stabilizer target ${p.target} is not an installed weapon one size over the frame limit.`, () => 'Bad stabilizer target'],
  NO_FREE_HAND: ['error', p => `${p.name} needs a hand, and both hands are taken.`, () => 'No free hand'],
  NO_FREE_GIMBAL: ['error', p => `${p.name} needs a gimbal mount, and all ${p.count} are taken.`, () => 'No free gimbal mount'],
  SLOT_MOVED: ['info', p => `${p.name} can't use ${p.from}; it goes to ${p.to}.`, p => `Moved to ${p.to}`],
  TORPEDO_COUNT: ['error', p => `${p.name}: 0 to ${p.max} torpedoes per tube (has ${p.count}).`, p => `Max ${p.max} torpedoes`],
  CASCADE_LOCKED: ['error', p => `Reverse cascade torpedoes need the path unlock (${p.unlock}).`, () => 'Not unlocked'],
  CASCADE_COUNT: ['error', p => `${p.name}: ${p.cascade} reverse cascade torpedoes but only ${p.count} torpedoes in the tube.`, () => 'Too many cascade'],
  MODULE_REINF_NO_TARGET: ['warn', p => `A module reinforcement (${p.name}) has no module picked.`, () => 'Pick a module'],
  MODULE_REINF_BAD_TARGET: ['error', p => `A module reinforcement targets "${p.target}", which is not an installed weapon, internal or the head.`, () => 'Bad target'],
  MODULE_REINF_TWICE: ['error', p => `${p.target} already has a module reinforcement: one per module.`, () => 'Already reinforced'],

  // ---- mech: pips
  PIPS_OVER: ['error', p => `Pips ${p.used}/${p.max}: ${p.over} more than the reactor gives.`, p => `${p.over} pips over`],
  PIPS_BAD_TARGET: ['error', p => `WEP pips assigned to "${p.target}", which is not an installed weapon.`, () => 'Bad WEP target'],
  PIPS_ODD: ['info', p => `A Heavy counts ${p.pool} pips in pairs: the odd pip does nothing until a second joins it.`, () => 'Odd pip idle'],
  LASER_NO_PIPS: ['info', p => `${p.name} has no WEP pips assigned: it can't fire.`, () => 'No WEP pips'],

  // ---- mech: path parts
  PATH_PART_NOT_ON_PATH: ['error', p => `${p.name} is marked free, but no pick on the path gives it (${p.src || 'no source'}).`, () => 'Not on the path'],
  PATH_PART_WRONG: ['error', p => `${p.name} is marked free from ${p.label}, which gives ${p.want}.`, () => 'Wrong path part'],
  PATH_PART_GRADE: ['error', p => `${p.name} from the path keeps its grade (${p.want}).`, p => `Path grade ${p.want}`],
  PATH_PART_OVERUSED: ['error', p => `${p.label} gives ${p.qty}; ${p.used} installed or sold.`, () => 'Used too often'],
  PATH_PART_UNUSED: ['info', p => `${p.label} (${p.src}) is neither installed nor sold.`, () => 'Unused path part'],
  PATH_PART_PREBUILT: ['info', () => 'Pre-built budget: path parts are charged at list price.', () => 'Charged'],

  // ---- pilot: path and stats
  SPECIES_MISSING: ['warn', () => 'No species yet: pick one in Row 1.', () => 'No species'],
  SPECIES_UNKNOWN: ['error', p => `Unknown species "${p.id}".`, () => 'Unknown species'],
  PATH_INCOMPLETE: ['warn', p => `The path stops at Row ${p.row - 1}: pick Row ${p.row}.`, p => `Pick Row ${p.row}`],
  PATH_GAP: ['error', p => `Row ${p.row} is picked but Row ${p.row - 1} isn't.`, () => 'Gap in the path'],
  PATH_ILLEGAL: ['error', p => `Row ${p.row}: ${p.name} is too far from ${p.prev}. Pick column ${p.lo}–${p.hi}.`, p => `Column ${p.lo}–${p.hi}`],
  PATH_COLUMN_UNKNOWN: ['error', p => `Row ${p.row} has no column ${p.col}.`, () => 'No such column'],
  DOT_INVALID: ['error', p => `${p.label} gives ${list(p.options)}, not ${p.chosen}.`, () => 'Invalid dot'],
  STAT_OVER_CREATION: ['error', p => `${p.stat} ${p.value} at creation: the most is ${p.max}.`, p => `Max ${p.max} at creation`],
  STAT_OVER_MAX: ['error', p => `${p.stat} ${p.value}: the most is ${p.max}.`, p => `Max ${p.max}`],
  SPECIALTY_MISSING: ['warn', () => 'Pick a specialty.', () => 'Pick a specialty'],
  SPECIALTY_INVALID: ['error', p => `${p.specialty} is not a specialty this species can pick.`, () => 'Invalid specialty'],
  CHOICE_MISSING: ['warn', p => `${p.label}: make the choice.`, () => 'Choose'],
  CHOICE_INVALID: ['error', p => `${p.label}: "${p.value}" is not one of the options.`, () => 'Invalid choice'],
  HATRED_TARGET_MISSING: ['warn', p => `Name the target of ${p.name} (${p.src}).`, () => 'Name a target'],
  GIVE_UP_INVALID: ['error', p => `${p.src}: Hatred can give up one earlier pick (Rows 2 to ${p.maxRow}), not Row ${p.row}.`, () => 'Invalid give-up'],
  GIVE_UP_TWICE: ['error', p => `Row ${p.row} is given up twice.`, () => 'Given up twice'],
  GENERIC_LIMIT: ['error', p => `${p.name} taken ${p.count} times; the limit is ${p.limit}.`, p => `Limit ${p.limit}`],
  UNIQUE_DUPLICATE: ['warn', p => `${p.name} would come a second time: take a generic trait instead.`, () => 'Duplicate trait'],

  // ---- pilot: level and XP
  LEVEL_OVER_MAX: ['error', p => `Level ${p.lv}: the most is ${p.max}.`, p => `Max level ${p.max}`],
  LEVEL_XP_SHORT: ['warn', p => `Level ${p.lv} needs ${p.need} XP in total; the pilot has ${p.xp}.`, p => `${p.need - p.xp} XP short`],
  LEVEL_TRAIT_INVALID: ['error', p => `Level ${p.lv}: "${p.trait}" is not on that level's trait list.`, () => 'Invalid level trait'],
  LEVEL_TRAIT_MISSING: ['warn', p => `Level ${p.lv}: pick a trait.`, () => 'Pick a trait'],
  LEVEL_LIST_EMPTY: ['info', p => `The level ${p.lv} trait list isn't written yet.`, () => 'List not written'],
  LEVEL_STAT_MISSING: ['warn', p => `Level ${p.lv}: pick the stat for the extra dot.`, () => 'Pick a stat'],

  // ---- pilot: implants, gear, money
  IMPLANT_UNKNOWN: ['error', p => `Unknown implant "${p.id}".`, () => 'Unknown implant'],
  IMPLANT_FORBIDDEN: ['error', p => `${p.name}: Nocturn can't take anything that replaces or adds to the blood system.`, () => 'Not for Nocturn'],
  IMPLANT_NO_VOICE: ['warn', p => `${p.name} ruins a Symph's singing voice: no Song, so no amps and no signature instrument.`, () => 'No voice'],
  IMPLANT_NEEDS_PORT: ['error', p => `${p.name} needs a mechadendrite port.`, () => 'Needs a port'],
  MECHADENDRITE_SPARE: ['info', p => `${p.count} mechadendrites owned; ${p.plugged} is plugged in. One at a time: swap them outside a fight.`, p => `${p.plugged} plugged in`],
  MECHADENDRITE_NOT_OWNED: ['error', p => `The plugged-in mechadendrite "${p.id}" is not one the pilot owns.`, () => 'Not owned'],
  CONVERSION_BURNED: ['info', p => `Full conversion: the transplant burns ${p.burn} Willpower, on top of any earlier burns.`, p => `Burns ${p.burn} Willpower`],
  CONVERSION_BURN_OVER: ['error', p => `Full conversion burns ${p.burn} Willpower on top of earlier burns, and none is left (stat ${p.stat}, ${p.other} burned before).`, () => 'No Willpower left to burn'],
  CONVERSION_NOT_AB: ['error', () => 'Artificial Beings can\'t take a full conversion: they\'re already in a built body.', () => 'Not for Artificial Beings'],
  VIALS_NOT_NOCTURN: ['error', () => 'Blood vials are for Nocturn pilots.', () => 'Nocturn only'],
  GEAR_UNKNOWN: ['error', p => `Unknown pilot gear "${p.id}".`, () => 'Unknown gear'],
  GEAR_WEAPONS_OVER: ['error', p => `${p.count} pilot weapons carried; the limit is ${p.max}.`, p => `Max ${p.max} weapons`],
  GEAR_ITEMS_OVER: ['error', p => `${p.count} item slots used; the limit is ${p.max}.`, p => `Max ${p.max} items`],
  ARMOR_UNKNOWN: ['error', p => `Unknown pilot armor "${p.id}".`, () => 'Unknown armor'],
  INSTRUMENT_NOT_SYMPH: ['error', () => 'The signature instrument is for Symph pilots.', () => 'Symph only'],
  SOLD_UNKNOWN: ['error', p => `Sold part "${p.key}" is not a part from the path.`, () => 'Not a path part'],
  CREDITS_NEGATIVE: ['error', p => `Spent ${p.spent} of ${p.credits} credits: ${p.over} over.`, p => `${p.over} over`],
  MOVE_CAPPED: ['info', p => `Pilot movement ${p.raw} is capped at ${p.max} hexes.`, p => `Capped at ${p.max}`],

  // ---- mech: amps, WEP pips, mounts, torpedoes (phase 2b)
  AMP_TYPE_MISSING: ['info', p => `${p.name}: pick its damage type (K, E or X) at the mission briefing.`, () => 'Pick a damage type'],
  AMP_TYPE_BAD: ['error', p => `${p.name}: "${p.dtype}" is not a damage type (K, E or X).`, () => 'Bad damage type'],
  AMP_KEYWORD_UNKNOWN: ['error', p => `${p.name}: "${p.keyword}" is not an amp keyword.`, p => `No keyword ${p.keyword}`],
  AMP_KEYWORDS_OVER: ['error', p => `${p.name}: the keywords take ${p.used} slots; an amp has ${p.max}.`, p => `${p.used}/${p.max} keyword slots`],
  AMP_KEYWORD_TWICE: ['error', p => `${p.name}: ${p.keyword} is picked twice.`, () => 'Keyword twice'],
  AMP_SCORCH_NOT_E: ['error', p => `${p.name}: Scorch needs the energy damage type (E).`, () => 'Scorch needs E'],
  AMP_KEYWORDS_OPEN: ['info', p => `${p.name}: ${p.open} keyword slot${p.open === 1 ? '' : 's'} open (picked at each mission briefing; the builder keeps the usual pick).`, p => `${p.open} keyword slot${p.open === 1 ? '' : 's'} open`],
  AMP_SILENT: ['warn', p => `${p.name} is silent: the Tempo cockpit is switched off.`, () => 'Silent: Tempo off'],
  AMP_NO_VOICE: ['warn', p => `${p.name} is silent: the pilot's implant took the singing voice.`, () => 'No voice'],
  AMP_ONE_VOICE: ['info', p => `${p.count} amps installed: a Symph fires one amp per round and picks which one sings.`, () => 'One amp per round'],
  PIPS_OVER_WEAPON: ['warn', p => `${p.name} takes up to ${p.max} WEP pips; ${p.pips} assigned, ${p.pips - p.max} do nothing.`, p => `Max ${p.max} pips`],
  PIPS_NOT_ALLOWED: ['error', p => `${p.name} can't take WEP pips: only lasers and Reload weapons can.`, () => 'No WEP pips allowed'],
  TORPEDO_EMPTY: ['warn', p => `${p.name} has no torpedoes loaded.`, () => 'No torpedoes'],

  // ---- pilot: phase 2a (give-up chains, duplicates, Willpower, selling path parts)
  GIVE_UP_LAPSED: ['warn', p => `${p.name} (Row ${p.row}) is itself given up by a later Hatred, so its own give-up no longer applies.`, () => 'Give-up lapsed'],
  IMPLANT_DUPLICATE: ['error', p => `${p.name} is fitted twice; only prosthetics and extra hearts can be fitted more than once.`, () => 'Already fitted'],
  INSTRUMENT_NO_VOICE: ['warn', () => 'The signature instrument needs a singing voice; the Black Mamba gland took it.', () => 'No voice'],
  BURN_OVER: ['error', p => `${p.burned} Willpower burned, but the stat is only ${p.stat}.`, () => 'Nothing left to burn'],
  WILLPOWER_SPENT_OVER: ['warn', p => `${p.spent} Willpower spent from a pool of ${p.max}.`, () => 'Pool is empty'],
  SOLD_NOT_SELLABLE: ['error', p => `${p.label}: the stolen frame can't be sold.`, () => "Can't be sold"],
  SOLD_HEIRLOOM: ['error', p => `${p.label} is an Heirloom item: it belongs to the family and can't be sold.`, () => 'Heirloom: not for sale'],
  SOLD_NEEDS_FRAME: ['warn', p => `${p.label}: its size follows the mech's frame. Pick a frame in the hangar before selling it.`, () => 'Pick a frame first'],
  SOLD_NEEDS_CHOICE: ['warn', p => `${p.label}: make the choice before selling it.`, () => 'Choose first'],
  SOLD_OVER: ['error', p => `${p.label}: the path gives ${p.qty}, ${p.sold} sold.`, () => 'Sold too often']
};

export const ISSUE_CODES = Object.keys(CATALOGUE);

export function issue(code, params = {}) {
  const def = CATALOGUE[code];
  if (!def) throw new Error(`Unknown issue code ${code}`);
  const [level, text, short] = def;
  return { ...params, code, level, text: text(params), short: short ? short(params) : text(params) };
}

export function hasErrors(issues) { return issues.some(i => i.level === 'error'); }
