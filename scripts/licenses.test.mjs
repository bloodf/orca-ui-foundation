// Every third-party package a plugin bundles through these sources ships its notice. node --test scripts/licenses.test.mjs
// (scripts/manifest.mjs copies them into licenses/; run npm run build after a dependency update.)
import { createHash } from 'node:crypto';
import { noticeMap } from './notices.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';
import vue from '@vitejs/plugin-vue';
import tailwindcss from '@tailwindcss/vite';

const at = path => fileURLToPath(new URL('../' + path, import.meta.url));
const read = path => readFileSync(at(path), 'utf8');

const COPIED = {
  Vue: 'vue/LICENSE', RekaUI: 'reka-ui/LICENSE', TailwindCSS: 'tailwindcss/LICENSE', TailwindMerge: 'tailwind-merge/LICENSE.md', Clsx: 'clsx/license',
  Lucide: 'lucide-static/LICENSE', FloatingUI: '@floating-ui/vue/LICENSE', VueUse: '@vueuse/core/LICENSE', TanStackVirtual: '@tanstack/vue-virtual/LICENSE',
  AriaHidden: 'aria-hidden/LICENSE', Ohash: 'ohash/LICENSE',
};
const NOTICES = [...Object.keys(COPIED), 'Manrope'].map(name => `licenses/${name}.txt`).sort();
// Which notice covers a bundled package.
const COVERED = [/^vue$/, /^@vue\//, /^reka-ui$/, /^tailwind-merge$/, /^clsx$/, /^@floating-ui\//, /^@vueuse\//, /^@tanstack\/(vue-virtual|virtual-core)$/,
  /^aria-hidden$/, /^ohash$/];

test('the copied notices are byte for byte the installed packages\'', () => {
  for (const [name, source] of Object.entries(COPIED)) {
    assert.ok(readFileSync(at(`licenses/${name}.txt`)).equals(readFileSync(at('node_modules/' + source))), `${name}: run npm run build`);
  }
});

test('the font\'s licence is there', () => {
  assert.ok(existsSync(at('licenses/Manrope.txt')));
  assert.match(read('licenses/Manrope.txt'), /SIL OPEN FONT LICENSE/);
});

test('the manifest and licenses/ hold exactly these twelve notices', () => {
  assert.deepEqual(readdirSync(at('licenses')).map(name => 'licenses/' + name).sort(), NOTICES);
  assert.deepEqual(Object.keys(JSON.parse(read('manifest.json')).files).filter(file => file.startsWith('licenses/')).sort(), NOTICES);
});

test('LICENSE names no dependency that is gone', () => {
  assert.doesNotMatch(read('LICENSE'), /PrimeVue|@primeuix|PrimeUI/i);
});

test('every package bundled from all the sources has a notice', async () => {
  const input = ['src', 'src/ui', 'src/components'].flatMap(dir => readdirSync(at(dir)).filter(name => /(?<!\.d)\.(vue|ts)$/.test(name)).map(name => at(`${dir}/${name}`)));
  const output = await build({ configFile: false, logLevel: 'silent', plugins: [tailwindcss(), vue()],
    build: { write: false, rolldownOptions: { input, preserveEntrySignatures: 'strict' } } });
  const bundled = new Set([output].flat().flatMap(o => o.output).flatMap(chunk => Object.keys(chunk.modules ?? {}))
    .map(id => [...id.matchAll(/node_modules\/((?:@[^/]+\/)?[^/]+)/g)].pop()?.[1]).filter(Boolean));
  assert.ok(bundled.has('reka-ui') && bundled.has('@floating-ui/core'), 'the build bundled nothing to check');
  assert.deepEqual([...bundled].filter(name => !COVERED.some(pattern => pattern.test(name))).sort(), []);
});

test('the distribution map includes the root MIT licence and hashes the exact bytes', async () => {
  const manifest = JSON.parse(read('manifest.json'));
  const expected = { 'Orca-UI-Foundation.txt': 'LICENSE', ...Object.fromEntries(NOTICES.map(path => [path.slice(9), path])) };
  assert.deepEqual(manifest.notices, expected);
  for (const source of Object.values(expected)) {
    assert.equal(manifest.files[source], createHash('sha256').update(readFileSync(at(source))).digest('hex'));
  }
  await assert.rejects(noticeMap(at(''), ['licenses/Missing.txt']), { code: 'ENOENT' });
  await assert.rejects(noticeMap(at('licenses'), []), { code: 'ENOENT' });
  await assert.rejects(noticeMap(at(''), ['licenses/Orca-UI-Foundation.txt']), /Duplicate notice/);
  await assert.rejects(noticeMap(at(''), ['licenses/Vue.txt', 'other/vue.txt']), /Duplicate notice/);
});
