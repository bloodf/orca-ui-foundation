// OuiFleet (src/components/OuiFleet.vue): node --test scripts/*.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parse, compileScript, compileTemplate } from '@vue/compiler-sfc';
import { fleetCounts, fleetSort } from '../src/components/fleet.ts';

test('OuiFleet compiles with its hooks, emits open from the button and the picture, and passes the printer to #actions', () => {
  const file = 'OuiFleet.vue';
  const { descriptor, errors } = parse(readFileSync(new URL(`../src/components/${file}`, import.meta.url), 'utf8'), { filename: file });
  assert.deepEqual(errors, []);
  const script = compileScript(descriptor, { id: file, inlineTemplate: true }).content;
  const { code, errors: tplErrors } = compileTemplate({ source: descriptor.template.content, filename: file, id: file });
  assert.deepEqual(tplErrors, []);
  for (const hook of ['fleet', 'fleet-summary', 'fleet-state', 'fleet-picture', 'fleet-open', 'fleet-active'])
    assert.ok(code.includes(`"data-test": "${hook}"`), `data-test="${hook}"`);
  assert.equal(script.match(/emit\('open', p\.id\)/g)?.length, 2, 'Open and the picture both emit open');
  assert.match(code, /renderSlot\(_ctx\.\$slots, "actions", \{ printer: p \}/);
  assert.match(code, /"aria-label": _ctx\.labels\.label/, 'the list has an accessible name');
  assert.match(code, /role: "heading",\s*"aria-level": "3"/, 'each printer name is a heading to jump by');
  assert.match(code, /replace\('\{name\}', \(\) => p\.name\)/, 'a $ in a name is not a replacement pattern');
});

const farm = [{ id: 'a', state: 'ok', stateLabel: 'Ready' }, { id: 'b', state: 'offline', stateLabel: 'Offline' }, { id: 'c', state: 'busy', stateLabel: 'Printing' },
  { id: 'd', state: 'error', stateLabel: 'Error' }, { id: 'e', state: 'busy', stateLabel: 'Printing' }, { id: 'f', state: 'pending', stateLabel: 'Paused' }];

test('sort: what needs a look first, offline last, the given order within a state, the input untouched', () => {
  assert.deepEqual(fleetSort(farm).map(p => p.id), ['d', 'f', 'c', 'e', 'a', 'b']);
  assert.deepEqual(farm.map(p => p.id), ['a', 'b', 'c', 'd', 'e', 'f']);
});

test('summary: one count per state present, in the same order, worded by the page or the first card', () => {
  assert.deepEqual(fleetCounts(farm, { busy: 'Busy' }), [{ state: 'error', count: 1, label: 'Error' }, { state: 'pending', count: 1, label: 'Paused' },
    { state: 'busy', count: 2, label: 'Busy' }, { state: 'ok', count: 1, label: 'Ready' }, { state: 'offline', count: 1, label: 'Offline' }]);
  assert.deepEqual(fleetCounts([]), []);
});
