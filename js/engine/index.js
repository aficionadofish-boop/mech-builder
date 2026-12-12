// Rules engine for the pilot and mech builder. Plain ES modules, no DOM, no dependencies.
// See ENGINE.md for the build object format and the API.
export { DATA_FILES, indexData, loadData } from './data.js';
export { partStats, listPrice, gradesFor, isWeapon, weaponIntegrity, SIZE_INDEX } from './parts.js';
export { weaponName, weaponNames, NAME_MODES } from './names.js';
export { derivePilot, defaultPilot, pathLegality, legalColumns, nextRow, withPick, cellOf, halfReflex, STAT_IDS, PATH_ROWS } from './pilot.js';
export { deriveMech, defaultMech, checkAdd, pickSlot, mountKind, FRAME_NAMES } from './mech.js';
export { deriveBuild, defaultBuild, sanitizeBuild, migratePilot, BUILD_FORMAT, BUILD_VERSION } from './build.js';
export { issue, hasErrors, ISSUE_CODES } from './issues.js';
