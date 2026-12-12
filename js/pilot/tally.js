// Backstory chart rules for the hall screen. Thin adapter over the rules engine (js/engine/pilot.js).
import { derivePilot, pathLegality, nextRow as engineNextRow, cellOf as engineCellOf, withPick, STAT_IDS, PATH_ROWS } from '../engine/index.js';

export const ROWS = PATH_ROWS;
export const statIds = STAT_IDS;

export function cellOf(data, rowIdx, col) { return engineCellOf(data, rowIdx, col); }

// Can the pilot pick column `col` in row index `i`? Returns { ok, reason }.
export function legality(data, pilot, i, col) { return pathLegality(data, pilot, i, col); }

export function nextRow(pilot) { return engineNextRow(pilot); }

// Applies a pick to the (mutable) pilot state, clearing everything after it; picking the current pick again un-picks it.
export function pick(pilot, i, col) { pilot.path = withPick(pilot.path, i, col); }

// The running tally. `pilot` may be a hypothetical copy (hover preview). frame: the mech's frame id, if any.
export function tally(data, pilot, frame = null) {
  const t = derivePilot(data, pilot, { frame });
  return { ...t, unlocks: t.unlocks.map(u => u.text), unlockIds: t.unlocks.map(u => u.id) };
}
