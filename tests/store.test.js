// Phase 3: import checks (sanitizeBuild), compact builds and share links, demo builds for the pregens,
// extracted amp keywords, critical bands and species feature names.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadDataSync } from './helpers.js';
import { deriveBuild, sanitizeBuild, BUILD_FORMAT } from '../js/engine/index.js';
import { compactBuild, expandBuild, encodeShare, decodeShare, sameBuild } from '../js/store.js';
import { PREGENS } from './pregens.js';

const data = loadDataSync();
const pregenDemos = Object.keys(data.demos).filter(k => k.startsWith('pregen-'));
const buildOfDemo = d => ({ version: 1, pilot: d.pilot, mech: d.mech, customNames: d.customNames || {} });
const numbers = r => JSON.stringify({ p: [r.pilot.hp, r.pilot.stats, r.pilot.credits, r.pilot.dehum], m: [r.mech.spaceUsed, r.mech.cost, r.mech.move, r.mech.weapons.map(w => [w.name, w.hit, w.dmg])], e: r.errors.length });

test('demos: all 7 pregens load as legal builds with their callsigns', () => {
  assert.equal(pregenDemos.length, 7);
  for (const k of pregenDemos) {
    const d = data.demos[k];
    const r = deriveBuild(data, buildOfDemo(d));
    assert.deepEqual(r.errors.map(e => e.text), [], k);
    assert.ok(d.pilot.callsign, `${k} callsign`);
    assert.ok(d.mech.nextUid > Math.max(...d.mech.parts.map(p => p.uid)), `${k} nextUid`);
    assert.ok(PREGENS.some(p => p.build.pilot.name === d.pilot.name), `${k} matches pregens.js`);
  }
});

test('share: compact + deflate round trip keeps every number; links stay short', async () => {
  for (const k of pregenDemos) {
    const b = buildOfDemo(data.demos[k]);
    const back = expandBuild(compactBuild(b));
    assert.equal(numbers(deriveBuild(data, back)), numbers(deriveBuild(data, b)), k);
    assert.ok(sameBuild(b, back), `${k} sameBuild`);
    const code = await encodeShare(b);
    assert.equal(code[0], 'z');
    assert.ok(code.length < 1200, `${k}: ${code.length} characters`);
    const dec = await decodeShare(code);
    assert.equal(numbers(deriveBuild(data, dec)), numbers(deriveBuild(data, b)), `${k} decoded`);
  }
});

test('share: plain base64url fallback decodes', async () => {
  const b = buildOfDemo(data.demos['pregen-mara']);
  const json = Buffer.from(JSON.stringify(compactBuild(b))).toString('base64url');
  const dec = await decodeShare('j' + json);
  assert.equal(dec.pilot.name, 'Mara Vance');
  await assert.rejects(() => decodeShare('qabc'));
});

test('import: the export wrapper, a bare build and a saved state are all read', () => {
  const b = buildOfDemo(data.demos['pregen-sef']);
  for (const raw of [{ format: BUILD_FORMAT, version: 1, build: b }, b, { view: 'sheet', nameMode: 'german', ui: {}, ...b }]) {
    const r = sanitizeBuild(data, structuredClone(raw));
    assert.ok(r.build, 'build read');
    assert.deepEqual(r.problems, []);
    assert.equal(r.report.mech.spaceUsed, deriveBuild(data, b).mech.spaceUsed);
  }
});

test('import: junk is refused with a sentence; unknown ids are dropped and listed', () => {
  for (const raw of [null, 7, 'text', [], {}, { foo: 1 }]) {
    const r = sanitizeBuild(data, raw);
    assert.equal(r.build, null);
    assert.equal(r.problems[0].level, 'fatal');
  }
  const b = structuredClone(buildOfDemo(data.demos['pregen-mara']));
  b.pilot.species = 'elf';
  b.mech.parts.push({ uid: 99, id: 'death-ray', grade: 'C' }, { uid: 1, id: 'rotary', grade: 'Z' });
  b.mech.frame = 'titan';
  b.pilot.implants = ['brain-stem-link', 'laser-eyes'];
  b.pilot.xp = -4;
  const r = sanitizeBuild(data, b);
  assert.ok(r.build);
  const text = r.problems.map(p => p.text).join('\n');
  for (const s of ['Unknown species "elf"', 'Unknown mech part "death-ray"', 'grade "Z" set to C', 'Unknown frame "titan"', 'Unknown implant "laser-eyes"', 'xp "-4"']) assert.ok(text.includes(s), s);
  assert.equal(r.build.pilot.species, null);
  assert.deepEqual(r.build.pilot.path, [null, null, null, null]);
  assert.equal(new Set(r.build.mech.parts.map(p => p.uid)).size, r.build.mech.parts.length, 'uids unique');
  assert.ok(r.build.mech.nextUid > Math.max(...r.build.mech.parts.map(p => p.uid)));
});

test('import: a gap in the path clears the picks after it; rule errors are listed', () => {
  const b = structuredClone(buildOfDemo(data.demos['pregen-mara']));
  b.pilot.path = [3, null, 3, 2];
  const r = sanitizeBuild(data, b);
  assert.deepEqual(r.build.pilot.path, [3, null, null, null]);
  const over = structuredClone(buildOfDemo(data.demos['pregen-mara']));
  over.mech.frame = 'light';
  const r2 = sanitizeBuild(data, over);
  assert.ok(r2.problems.some(p => p.level === 'error'), 'engine errors listed');
});

test('data: amp keywords, critical bands and species feature names come from the rules files', () => {
  assert.deepEqual(data.amp.banned, ['Penetrating', 'Wind-up', 'Force', 'Saturating', 'Shieldbreaker', 'Focused beam']);
  assert.ok(data.amp.keywords.every(k => k.text && k.src.startsWith('building.md:')));
  assert.equal(data.critBands.length, 6);
  assert.deepEqual(data.critBands.map(b => b.torso), ['Strained', 'Breach', 'Stunned', 'Structural failure: move halved, dodge −2', 'Core hit', 'Wrecked']);
  assert.deepEqual(data.species.symph.feature.names, ['Pathfinder', 'Link']);
  assert.ok(data.species.symph.feature.text.includes('Link: telepathy'));
  // Link's +1 Reflex is situational: the engine leaves base Reflex alone.
  const liora = deriveBuild(data, buildOfDemo(data.demos['pregen-liora']));
  assert.equal(liora.pilot.stats.reflex, 0);
});
