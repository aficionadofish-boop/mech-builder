// The data files must match the rules Markdown: tools/extract.py --check writes nothing and fails if a file would change.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { SITE } from './helpers.js';

const py = ['python', 'python3', 'py'].find(c => spawnSync(c, ['--version']).status === 0);

test('data/*.json is up to date with the rules files', { skip: !py && 'no Python found' }, () => {
  const r = spawnSync(py, [join(SITE, 'tools', 'extract.py'), '--check'], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stdout + r.stderr);
});
