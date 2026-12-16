// The built stylesheet keeps the components' cascade: node --test scripts/css.test.mjs (after npm run build).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const at = path => fileURLToPath(new URL(path, import.meta.url));

// A CSS target without logical properties turns them into :lang() rule pairs, which outrank the components' state rules.
test('the built page has no :lang() rewrites of logical properties', () => {
  assert.ok(existsSync(at('../dist/index.html')), 'run npm run build first');
  assert.equal(readFileSync(at('../dist/index.html'), 'utf8').split(':lang(ae,').length - 1, 0);
});

// The same for a plugin that builds these sources with its own CSS target: they must not depend on ours.
test('src/ uses no logical position or corner properties', () => {
  const found = readdirSync(at('../src'), { recursive: true }).filter(name => /\.(vue|css)$/.test(name)).flatMap(name =>
    [...readFileSync(at('../src/' + name), 'utf8').matchAll(/\b(inset-(inline|block)(-(start|end))?|border-(start|end)-(start|end)-radius)\s*:/g)].map(m => `${name}: ${m[1]}`));
  assert.deepEqual(found, []);
});

// The panels are portaled into <body>, which a modal Dialog's scroll lock sets to pointer-events: none.
test('portaled overlay panels stay clickable inside a modal dialog', () => {
  assert.match(readFileSync(at('../src/ui/overlay.css'), 'utf8'), /\.oui-overlay\s*\{[^}]*\bpointer-events:\s*auto\s*;/);
  assert.ok(existsSync(at('../dist/index.html')), 'run npm run build first');
  assert.match(readFileSync(at('../dist/index.html'), 'utf8'), /\.oui-overlay\{[^}]*\bpointer-events:auto[;}]/);
});
