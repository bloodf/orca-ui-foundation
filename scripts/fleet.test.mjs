// OuiFleet (src/components/OuiFleet.vue): node --test scripts/*.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parse, compileScript, compileTemplate } from '@vue/compiler-sfc';

test('OuiFleet compiles with its hooks, emits open from the button and the picture, and passes the printer to #actions', () => {
  const file = 'OuiFleet.vue';
  const { descriptor, errors } = parse(readFileSync(new URL(`../src/components/${file}`, import.meta.url), 'utf8'), { filename: file });
  assert.deepEqual(errors, []);
  const script = compileScript(descriptor, { id: file, inlineTemplate: true }).content;
  const { code, errors: tplErrors } = compileTemplate({ source: descriptor.template.content, filename: file, id: file });
  assert.deepEqual(tplErrors, []);
  for (const hook of ['fleet', 'fleet-state', 'fleet-picture', 'fleet-open', 'fleet-active'])
    assert.ok(code.includes(`"data-test": "${hook}"`), `data-test="${hook}"`);
  assert.equal(script.match(/emit\('open', p\.id\)/g)?.length, 2, 'Open and the picture both emit open');
  assert.match(code, /renderSlot\(_ctx\.\$slots, "actions", \{ printer: p \}/);
  assert.match(code, /"aria-label": _ctx\.labels\.label/, 'the list has an accessible name');
});
