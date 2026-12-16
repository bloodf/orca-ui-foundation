// node --test scripts/toastHost.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';
import vue from '@vitejs/plugin-vue';
import tailwindcss from '@tailwindcss/vite';
import { chromeSkip, launch } from '../testing/chrome.mjs';

// Mount only the shared host and store. The page reserves space for a bottom bar and a classic scrollbar.
test('translated toast controls stay reachable on a narrow dock and in a full stack', { skip: chromeSkip(), timeout: 20000 }, async t => {
  const entry = fileURLToPath(new URL('./toast-entry.js', import.meta.url));
  const fixture = {
    name: 'toast-fixture',
    resolveId(id) { if (id === entry) return entry; },
    load(id) {
      if (id === entry) return `
        import { createApp } from 'vue';
        import '../src/base.css';
        import Host from '../src/components/OuiToastHost.vue';
        import { showToast } from '../src/components/toast';
        createApp(Host, { closeLabel: 'Cerrar' }).mount('#app');
        window.runs = 0;
        window.notify = (copies = 1) => showToast({ tone: 'error',
          title: 'El presupuesto se modificó o se eliminó. No se aplicó ningún cambio.',
          body: 'No se pudo volver a cargar la lista. Los presupuestos que se muestran pueden estar desactualizados. '.repeat(copies),
          action: { label: 'Volver a cargar presupuestos', run() { window.runs++; } },
        });
        window.notify();`;
    },
  };
  const [bundle] = await build({
    root: fileURLToPath(new URL('..', import.meta.url)), configFile: false, logLevel: 'silent', plugins: [tailwindcss(), vue(), fixture],
    define: { __VUE_OPTIONS_API__: false, __VUE_PROD_DEVTOOLS__: false, 'process.env.NODE_ENV': '"production"' },
    build: { write: false, lib: { entry, name: 'ToastFixture', formats: ['iife'] } },
  });
  const browser = await launch();
  t.after(() => browser.close());
  const { call, evaluate, size, events } = await browser.newPage();
  await call('Network.enable');
  await call('Network.setBlockedURLs', { urls: ['http://*', 'https://*', 'ws://*', 'wss://*', 'file://*'] });
  await call('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await size(280, 568);
  const { frameTree } = await call('Page.getFrameTree');
  const css = bundle.output.find(o => o.fileName.endsWith('.css')).source;
  await call('Page.setDocumentContent', { frameId: frameTree.frame.id, html:
    `<!doctype html><html lang="es"><meta charset="UTF-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; font-src data:">
     <style>${css}html { --oui-toast-bottom: 80px; } body.orca-ui { min-height: 200vh; }</style>
     <body class="orca-ui"><button id="save">Save</button><div id="app"></div></body></html>` });
  await evaluate(bundle.output.find(o => o.type === 'chunk').code + '\n;void 0');
  await evaluate('document.fonts.ready.then(() => true)');
  const check = async count => {
    const cards = await evaluate(`[...document.querySelectorAll('.oui-toast')].map(card => {
      const r = card.getBoundingClientRect(), p = card.querySelector('p');
      return {
        inside: r.left >= 16 && r.right <= document.documentElement.clientWidth - 16 && r.top >= 16 && r.bottom <= innerHeight - 80,
        readable: p.clientWidth > 100 && p.clientHeight >= 20 && p.scrollWidth <= p.clientWidth && (${count} > 1 || p.scrollHeight <= p.clientHeight),
        buttons: [...card.querySelectorAll('button')].map(b => {
          const q = b.getBoundingClientRect();
          return q.top >= r.top + 4 && q.bottom <= r.bottom - 4 && q.left >= r.left + 4 && q.right <= r.right - 4 &&
            b.scrollWidth <= b.clientWidth && b.contains(document.elementFromPoint(q.x + q.width / 2, q.y + q.height / 2));
        }),
      };
    })`);
    assert.deepEqual(cards, Array(count).fill({ inside: true, readable: true, buttons: [true, true] }));
  };
  const key = async name => {
    const enter = name === 'Enter';
    const props = { key: name, code: name, windowsVirtualKeyCode: enter ? 13 : 9 };
    await call('Input.dispatchKeyEvent', { ...props, ...(enter ? { type: 'keyDown', text: '\r' } : { type: 'rawKeyDown' }) });
    await call('Input.dispatchKeyEvent', { ...props, type: 'keyUp' });
  };
  await check(1);
  for (const selector of ['#save', '.oui-toast-action', '.oui-toast-close']) {
    await key('Tab');
    assert.ok(await evaluate(`document.activeElement.matches('${selector}:focus-visible')`));
  }
  await evaluate('notify(12); notify(); notify();');
  await evaluate('new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => r(true))))');
  await check(4);
  await size(640, 450, 2);
  await check(4);
  await key('Enter');
  assert.deepEqual(await evaluate('[document.activeElement.id, runs]'), ['save', 0]);
  assert.deepEqual(events.filter(e => e.method === 'Runtime.exceptionThrown' ||
    (e.method === 'Network.requestWillBeSent' && !e.params.request.url.startsWith('data:'))), []);
});
