// base.css undoes Tailwind's Preflight, so plugins' own markup keeps the browser defaults it was written against.
// A Tailwind upgrade that adds a reset must not slip through unnoticed. node --test scripts/base.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

// Innermost rules of a stylesheet: [selector, property] pairs. At-rule wrappers are dropped with their braces.
function declarations(css) {
  const pairs = [];
  for (const [, head, body] of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const selector = head.split(';').pop().trim();
    const properties = body.replace(/\([^()]*(\([^()]*\))*[^()]*\)/g, '').split(';').map(d => d.split(':')[0].trim()).filter(Boolean);
    for (const one of selector.split(/,(?![^()]*\))/)) for (const property of properties) pairs.push([one.trim(), property]);
  }
  return pairs;
}

test('every Preflight declaration is reverted', () => {
  const base = read('../src/base.css');
  const reverted = new Set();
  for (const [, head, body] of base.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const properties = [...body.matchAll(/([\w-]+)\s*:\s*revert-layer/g)].map(m => m[1]);
    for (const selector of head.split(';').pop().split(/,(?![^()]*\))/)) for (const property of properties) reverted.add(`${selector.trim()} ${property}`);
  }
  const missing = declarations(read('../node_modules/tailwindcss/preflight.css'))
    // Kept on purpose: border-box (the 5.x pages had it everywhere) and `hidden` staying hidden.
    .filter(([selector, property]) => property !== 'box-sizing' && !selector.startsWith('[hidden]'))
    .filter(([selector, property]) => !reverted.has(`${selector} ${property}`))
    .map(([selector, property]) => `${selector} { ${property} }`);
  assert.deepEqual(missing, []);
});
