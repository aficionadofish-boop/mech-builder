// Mech rules for the hangar screen. Thin adapter: every number comes from the rules engine (js/engine/).
// ctx (from view.js): { pilot: derivePilot() result or null, species, credits, endurance, tally }.
import { deriveMech, checkAdd as engineCheckAdd, pickSlot, partStats as enginePartStats, isWeapon, FRAME_NAMES } from '../engine/index.js';

export const PREBUILT_BUDGET = 175;

export function partStats(data, part, grade = 'C', frameId = null) {
  return enginePartStats(data, part, grade, frameId);
}

export function derive(data, mech, ctx = {}) {
  return deriveMech(data, mech, ctx.pilot ?? ctx.tally ?? null);
}

export function checkAdd(data, mech, report, part, grade = 'C', ctx = {}) {
  return engineCheckAdd(data, mech, report, part, grade, ctx.pilot ?? ctx.tally ?? null);
}

export { pickSlot, isWeapon as isWeaponPart, FRAME_NAMES };
