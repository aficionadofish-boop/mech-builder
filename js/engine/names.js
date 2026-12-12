// Weapon names (building.md, Weapon names): standard = grade, code, nickname (C-RG-14 Gungnir);
// German alternative (Schienenkanone 14L); custom = the player's own name, falling back to standard.

export const NAME_MODES = ['standard', 'german', 'custom'];

// part: a part object or id. custom: the custom name for this weapon (or a map id/uid -> name).
export function weaponName(data, part, { grade = 'C', mode = 'standard', custom = null, key = null } = {}) {
  const p = typeof part === 'string' ? data.part[part] : part;
  if (!p) return String(part);
  if (!p.names) return p.name;
  const std = `${grade}-${p.names.code} ${p.names.nick}`;
  if (mode === 'german') return p.names.german;
  if (mode === 'custom') {
    const c = custom && typeof custom === 'object' ? (custom[key ?? p.id] ?? custom[p.id]) : custom;
    return c || std;
  }
  return std;
}

// All three names at once (for sheets and tooltips).
export function weaponNames(data, part, grade = 'C', custom = null) {
  const p = typeof part === 'string' ? data.part[part] : part;
  if (!p?.names) return { standard: p?.name ?? '', german: p?.name ?? '', custom: custom || p?.name || '' };
  const standard = `${grade}-${p.names.code} ${p.names.nick}`;
  return { standard, german: p.names.german, custom: custom || standard };
}
