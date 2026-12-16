// The built stylesheet keeps the components' cascade: node --test scripts/css.test.mjs (after npm run build).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';
import vue from '@vitejs/plugin-vue';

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

// A list capped by max-height is a flex column: rows that may shrink are squashed to fit instead of scrolling.
test('option rows and group headings never shrink in a capped list', () => {
  const source = readFileSync(at('../src/ui/overlay.css'), 'utf8');
  assert.match(source, /\.oui-option\s*\{[^}]*\bflex-shrink:\s*0\s*;/);
  assert.match(source, /\.oui-option-group\s*\{[^}]*\bflex-shrink:\s*0\s*;/);
  assert.ok(existsSync(at('../dist/index.html')), 'run npm run build first');
  assert.match(readFileSync(at('../dist/index.html'), 'utf8'), /\.oui-option\{[^}]*\bflex-shrink:0[;}]/);
});

// The listbox is a flex column too: a virtualiser that may shrink loses the scroll height of the rows out of view.
// The gallery page has no Listbox, so the component is built here as a plugin would build it.
test('a virtualised listbox keeps its full scroll height', async () => {
  assert.match(readFileSync(at('../src/ui/Listbox.vue'), 'utf8'), /\.oui-listbox-list > \[data-reka-virtualizer\]\s*\{[^}]*\bflex-shrink:\s*0\s*;/);
  const [bundle] = await build({ configFile: false, logLevel: 'silent', plugins: [vue()],
    build: { write: false, lib: { entry: at('../src/ui/Listbox.vue'), formats: ['es'] }, rolldownOptions: { external: ['vue', 'reka-ui'] } } });
  assert.match(String(bundle.output.find(o => o.fileName.endsWith('.css')).source), /\.oui-listbox-list>\[data-reka-virtualizer\]\{[^}]*\bflex-shrink:0[;}]/);
});

// src/ui/Menu.vue uses .oui-menu on a box without a role and .oui-menu-item on <li>s; OuiMenu's unlayered rules must miss both.
test("OuiMenu's styles are scoped to its own role=menu box and its direct children", () => {
  const style = readFileSync(at('../src/components/OuiMenu.vue'), 'utf8').split('<style>')[1].split('</style>')[0];
  const selectors = style.replace(/\/\*[\s\S]*?\*\//g, '').split('}').flatMap(rule => (rule.includes('{') ? rule.split('{')[0].split(',') : [])).map(x => x.trim());
  assert.ok(selectors.includes('.oui-menu[role="menu"]'));
  assert.deepEqual(selectors.filter(x => !/^\.oui-menu\[role="menu"\]( > \.oui-menu-(item|sep)\b.*)?$/.test(x)), []);
});
