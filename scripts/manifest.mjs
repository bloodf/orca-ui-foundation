import { createHash } from 'node:crypto';
import { mkdir, readdir, readFile, writeFile, copyFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
await mkdir(resolve(root, 'licenses'), { recursive: true });
for (const [name, path] of Object.entries({ RekaUI: 'reka-ui/LICENSE', TailwindCSS: 'tailwindcss/LICENSE', TailwindMerge: 'tailwind-merge/LICENSE.md', Clsx: 'clsx/license', Vue: 'vue/LICENSE', Lucide: 'lucide-static/LICENSE',
  FloatingUI: '@floating-ui/vue/LICENSE', VueUse: '@vueuse/core/LICENSE', TanStackVirtual: '@tanstack/vue-virtual/LICENSE', AriaHidden: 'aria-hidden/LICENSE', Ohash: 'ohash/LICENSE' })) {
  await copyFile(resolve(root, 'node_modules', path), resolve(root, 'licenses', name + '.txt'));
}
const components = (await readdir(resolve(root, 'src/components'))).filter(name => /\.(vue|ts)$/.test(name)).sort().map(name => 'src/components/' + name);
const ui = (await readdir(resolve(root, 'src/ui'))).filter(name => /\.(vue|ts|css)$/.test(name)).sort().map(name => 'src/ui/' + name);
const spoolArt = (await readdir(resolve(root, 'src/assets/spool'))).filter(name => name.endsWith('.webp')).sort().map(name => 'src/assets/spool/' + name);
const files = ['src/index.ts', 'src/theme.ts', 'src/palette.json', 'src/base.css', 'src/fonts/Manrope.woff2', 'src/icons.ts', 'src/browserHost.ts', 'src/uiLocale.ts', 'src/toolhead.ts', 'assets/toolhead/toolhead.svg', 'assets/toolhead/toolhead-dark-256.webp', 'assets/toolhead/toolhead-light-256.webp', 'assets/toolhead/toolhead-filament-mask-256.webp', ...components, ...ui, ...spoolArt, 'python/filmatch.py', 'python/projectsync.py', 'python/pagehost.py', 'python/mesh.py', 'python/wizard.py', 'python/slim/mesh.py', 'python/slim/wizard.py', 'python/slim/filmatch.py', 'testing/chrome.mjs',
  'package.json', 'package-lock.json', 'scripts/check.mjs', 'scripts/vue-tsc.mjs',
  'README.md', 'DESIGN.md', 'MIGRATION-5.0.md', 'MIGRATION-6.0.md', 'licenses/RekaUI.txt', 'licenses/TailwindCSS.txt', 'licenses/TailwindMerge.txt', 'licenses/Clsx.txt', 'licenses/Vue.txt', 'licenses/Lucide.txt', 'licenses/FloatingUI.txt', 'licenses/VueUse.txt', 'licenses/TanStackVirtual.txt', 'licenses/AriaHidden.txt', 'licenses/Ohash.txt', 'licenses/Manrope.txt'];
const hashes = {};
const packageInfo = JSON.parse(await readFile(resolve(root, 'package.json'), 'utf8'));
for (const file of files) hashes[file] = createHash('sha256').update(await readFile(resolve(root, file))).digest('hex');
await writeFile(resolve(root, 'manifest.json'), JSON.stringify({
  version: packageInfo.version, dependencies: packageInfo.peerDependencies, files: hashes,
}, null, 2) + '\n');
console.log(`Manifest: ${files.length} shared source files. Consumers compile these sources into their own offline Vue applications.`);
