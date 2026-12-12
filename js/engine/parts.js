// One part at one grade on one frame: space, power, cost and performance after the grade.
// building.md, Grades: B = integrity ×2, armor +1, space +50 % (round up), cost ×2;
// A = +1 step (A-step table), power draw +50 % (round up), cost ×3.

export const SIZE_INDEX = { S: 0, M: 1, L: 2 };

// Symphony amps: damage types, keyword slots and keywords are extracted from building.md (parts.json ampRules);
// indexData() puts them on data.amp = { dtypes, slots, keywords, keyword (by id), banned }.

export const isWeapon = p => !!p && (p.cat === 'ranged' || p.cat === 'melee' || p.cat === 'amp');

const byFrame = (v, frameId) => (v && typeof v === 'object') ? v[frameId || 'medium'] : v;

// Grades a part can be bought in.
export function gradesFor(part) {
  return part.fixedGrade ? [part.fixedGrade] : (part.grades || ['C']);
}

// Integrity of a weapon module before grade (building.md: S 4 / M 6 / L 10, melee 6, power hammer 10).
export function weaponIntegrity(data, part) {
  const w = data.rules.weaponIntegrity;
  if (part.cat === 'melee') return part.largeMelee ? w.meleeLarge : w.melee;
  return w[part.size] ?? w.M;
}

// opts: { torpedoes, cascade } for torpedo tubes; { dtype } for amps (the damage type picked at the briefing).
export function partStats(data, part, grade = 'C', frameId = null, opts = {}) {
  if (part.variantByFrame) {
    const v = data.part[part.variantByFrame[frameId || 'medium']];
    part = { ...part, space: v.space, power: v.power, cost: v.cost, integrity: v.integrity, size: v.size };
  }
  const g = data.grades[grade] || data.grades.C;
  const baseSpace = byFrame(part.space, frameId) ?? 0;
  const baseCost = byFrame(part.cost, frameId) ?? 0;
  const baseInt = isWeapon(part) ? weaponIntegrity(data, part) : part.integrity;
  const st = {
    grade,
    space: Math.ceil(baseSpace * g.spaceMult),
    power: Math.ceil((part.power || 0) * g.powerMult),
    cost: baseCost * g.costMult,
    integrity: baseInt == null ? null : baseInt * g.integrityMult,
    armor: g.armor || 0,
    hit: part.hit ?? null, dmg: part.dmg ?? null, dtype: part.dtype ?? null, str: part.str ?? null,
    heat: part.heat ?? null, range: part.range ?? null, ammo: part.ammo ?? null,
    output: part.output ?? null, pips: part.pips ?? null, shift: part.shift ?? null,
    lockRange: part.lockRange ?? null, maxPips: part.maxPips ?? null, shieldValue: part.shieldValue ?? null,
    initiative: 0, threshold: 0, hitMod: null, reallocations: 0
  };
  if (part.heirloom) st.cost = 0;   // yours from the start (Heirloom), never bought
  if (part.cat === 'amp' && data.amp?.dtypes.includes(opts.dtype)) st.dtype = opts.dtype;

  // Torpedo tubes: tube price + per torpedo (reverse cascade torpedoes cost their own price).
  if (part.torpedo) {
    const n = opts.torpedoes ?? part.torpedo.max;
    const cascade = opts.cascade || 0;
    const cascadeCost = data.rules.cascadeTorpedoCost ?? 10;
    st.cost = part.torpedo.base * g.costMult + part.torpedo.per * (n - cascade) + cascadeCost * cascade;
    st.ammo = n;
    st.torpedoes = n;
  }

  if (grade === 'A') {
    const a = data.aSteps;
    if (part.group === 'reactor' && a.reactor) {
      st.output = Math.ceil(part.output * a.reactor.outputMult);
      st.pips = part.pips + a.reactor.pips;
      st.hitMod = a.reactor.hitMod;
    } else if (part.group === 'distributor' && a.distributor) {
      st.shift = a.distributor.shift;
      st.reallocations = a.distributor.reallocations;
    } else if (part.group === 'sensors' && a.sensors) {
      st.lockRange = a.sensors.lockRange;
      st.initiative = a.sensors.initiative;
    } else if (part.group === 'shield' && a.shield) {
      st.threshold = a.shield.threshold;
    } else if (isWeapon(part) && a.weapons) {
      const ex = data.aStepWeapon[part.base || part.id];
      if (ex?.stat === 'hit') st.hit = (st.hit ?? 0) + ex.bonus;
      else if (ex?.stat === 'maxPips') { st.maxPips += ex.bonus; st.dmg = st.maxPips; }
      else if (st.str != null && !part.noStrCap) st.str += a.weapons.str;
    }
  }
  if (part.group === 'reactor' && st.hitMod == null) st.hitMod = data.moduleMods.reactor;
  return st;
}

// List price of a part as the path hands it out (for selling at half price).
export function listPrice(data, partId, grade, frameId, opts) {
  const p = data.part[partId];
  return p ? partStats(data, p, grade, frameId, opts).cost : 0;
}
