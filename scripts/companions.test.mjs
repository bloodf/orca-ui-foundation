// The rules of OuiCompanions (src/components/companions.ts): node --test scripts/*.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { COMPANION_TONE, companionAction, companionTone } from '../src/components/companions.ts';

const LISTING = 'https://cloud.orcaslicer.com/p/50c35dcbd6f3';

test('what a row offers, by state and how the companion opens', () => {
  const row = (state, extra = {}) => companionAction({ id: 'spooler', name: 'Spooler', state, ...extra });
  assert.equal(row('running', { open: 'window' }), 'open');
  assert.equal(row('running', { open: 'url', page_url: 'http://127.0.0.1:7125/' }), 'page');
  assert.equal(row('running', { open: 'url', page_url: 'http://localhost/' }), 'page');
  assert.equal(row('running', { open: 'url', page_url: 'https://evil.example/' }), null);
  assert.equal(row('running', { open: 'url', page_url: 'http://127.0.0.1.evil.example/' }), null);
  assert.equal(row('running', { open: 'url' }), null);
  assert.equal(row('running', { open: 'tab' }), 'tab');
  assert.equal(row('running'), null);
  assert.equal(row('stale', { open: 'window' }), null);
  assert.equal(row('missing', { url: LISTING }), 'get');
  assert.equal(row('update', { url: LISTING }), 'get');
  assert.equal(row('missing', { url: 'https://evil.example/p/x' }), null);
  assert.equal(row('missing'), null);
  assert.equal(row('off', { url: LISTING }), null);
});

test('every mesh state has a tone; an unknown one is neutral', () => {
  for (const state of ['running', 'stale', 'other_process', 'update', 'newer', 'off', 'not_loaded', 'missing']) assert.ok(COMPANION_TONE[state], state);
  assert.equal(companionTone({ id: 'x', name: 'X', state: 'running' }), 'ok');
  assert.equal(companionTone({ id: 'x', name: 'X', state: 'later' }), 'idle');
});
