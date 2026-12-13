// scripts/license-check.mjs: the build fails 90 days before the PrimeUI key expires (Organizer review ORG-004).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { licenseProblems } from './license-check.mjs';

const key = exp => Buffer.from(JSON.stringify({ type: 'dev', exp })).toString('base64url') + '.sig';
const source = (exp, said) => `export const PRIMEUI_LICENSE =\n  '${key(exp)}';\nexport const PRIMEUI_LICENSE_EXPIRES = '${said}';`;
const day = 86400000, exp = Date.UTC(2027, 10, 13) / 1000;

test('fine with more than 90 days left and the date said right', () => {
  assert.deepEqual(licenseProblems(source(exp, '2027-11-13'), exp * 1000 - 91 * day), []);
});

test('fails within 90 days, and when the stated date is wrong', () => {
  assert.match(licenseProblems(source(exp, '2027-11-13'), exp * 1000 - 89 * day)[0], /type dev\) expires 2027-11-13, in 89 days/);
  assert.match(licenseProblems(source(exp, '2027-12-01'), 0)[0], /PRIMEUI_LICENSE_EXPIRES is 2027-12-01, the key expires 2027-11-13/);
  assert.deepEqual(licenseProblems('nothing'), ['src/license.ts has no PRIMEUI_LICENSE']);
});

test('the shipped key passes today', () => {
  assert.deepEqual(licenseProblems(readFileSync(new URL('../src/license.ts', import.meta.url), 'utf8')), []);
});
