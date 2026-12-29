// scripts/check-release.mjs (FND-017): a released version's files never change under the same number.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { releaseProblems, tagManifest } from './check-release.mjs';

const m = (version, files, dependencies = { vue: '^3' }) => ({ version, files, dependencies });

test('not released yet, or equal to its tag: fine', () => {
  assert.deepEqual(releaseProblems(m('5.27.0', { a: '1' }), null), []);
  assert.deepEqual(releaseProblems(m('5.26.1', { a: '1' }), JSON.stringify(m('5.26.1', { a: '1' }))), []);
});

test('a hashed file or a peer range changed under a released number', () => {
  const tag = JSON.stringify(m('5.26.1', { 'src/icons.ts': '1', 'manifest.json': '2' }));
  const [p] = releaseProblems(m('5.26.1', { 'src/icons.ts': 'X', 'manifest.json': '2', 'src/new.ts': '3' }), tag);
  assert.match(p, /5\.26\.1 is released \(v5\.26\.1\).*src\/icons\.ts, src\/new\.ts\. Bump the version\./);
  assert.match(releaseProblems(m('5.26.1', { 'src/icons.ts': '1', 'manifest.json': '2' }, { vue: '^4' }), tag)[0], /peer dependencies/);
});

test('a tag push must be the package version', () => {
  assert.deepEqual(releaseProblems(m('5.27.0', {}), null, { type: 'tag', name: 'v5.27.0' }), []);
  assert.match(releaseProblems(m('5.27.0', {}), null, { type: 'tag', name: 'v5.27.1' })[0], /not the package version v5\.27\.0/);
  assert.deepEqual(releaseProblems(m('5.27.0', {}), null, { type: 'branch', name: 'main' }), []);
});

test('only a confirmed missing ref means unreleased', () => {
  const failure = status => { throw Object.assign(new Error('git failed'), { status }); };
  assert.equal(tagManifest('v1', () => failure(2)), null);
  for (const status of [1, 128, undefined]) assert.throws(() => tagManifest('v1', () => failure(status)), /git failed/);
});

test('an existing tag without a readable manifest fails closed', () => {
  const calls = [];
  assert.throws(() => tagManifest('v1', (_, args) => {
    calls.push(args);
    if (args[0] === 'show') throw Object.assign(new Error('missing manifest'), { status: 2 });
  }), /missing manifest/);
  assert.deepEqual(calls, [['show-ref', '--exists', 'refs/tags/v1'], ['show', 'refs/tags/v1:manifest.json']]);
});
