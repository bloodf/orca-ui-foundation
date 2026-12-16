// Button's `disabled` with `loading`, as PrimeVue 5 had it, compiled from real parent templates so that Vue's boolean
// casting applies: node --test scripts/button.test.mjs
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import vue from '@vitejs/plugin-vue';
import { createSSRApp } from 'vue';
import { renderToString } from 'vue/server-renderer';

let server, Button;
before(async () => {
  server = await createServer({ root: fileURLToPath(new URL('..', import.meta.url)), configFile: false, logLevel: 'silent', plugins: [vue()],
    server: { middlewareMode: true, ws: false, watch: null }, optimizeDeps: { noDiscovery: true, include: [] } });
  Button = (await server.ssrLoadModule('/src/ui/Button.vue')).default;
});
after(async () => { await server?.close(); });

for (const [template, disabled, spinner] of [
  ['<Button />', false, false],
  ['<Button loading />', true, true],
  ['<Button loading :disabled="false" />', false, true],
  ['<Button loading :disabled="true" />', true, true],
  ['<Button disabled />', true, false],
  ['<Button :disabled="false" />', false, false],
]) {
  test(`${template} is ${disabled ? 'disabled' : 'enabled'}`, async () => {
    const html = await renderToString(createSSRApp({ components: { Button }, template }));
    const tag = /^<button\b[^>]*>/.exec(html)?.[0];
    assert.ok(tag, html);
    assert.equal(/\sdisabled(?=[\s=>])/.test(tag), disabled, tag);
    assert.equal(html.includes('oui-btn-loading'), spinner, html);
    assert.equal(html.includes('<svg'), spinner, html);
  });
}
