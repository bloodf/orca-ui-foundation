// node --test scripts/toast-zoom.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';
import vue from '@vitejs/plugin-vue';
import tailwindcss from '@tailwindcss/vite';
import { chromeSkip, launch } from '../testing/chrome.mjs';

const warning = 'Não foi possível copiar automaticamente. O caminho está selecionado: pressione Ctrl+C (⌘C no Mac).';
const success = 'Caminho copiado.';

// The Organizer dock at 200% has 140 CSS pixels, including the page scrollbar. A 7px
// text track can contain the entire accessible name while painting no complete letters.
test('zoomed dock keeps toast text readable and both controls reachable', { skip: chromeSkip(), timeout: 30000 }, async t => {
  const entry = fileURLToPath(new URL('./toast-zoom-entry.js', import.meta.url));
  const fixture = {
    name: 'toast-zoom-fixture',
    resolveId(id) { if (id === entry) return id; },
    load(id) {
      if (id === entry) return `
        import { createApp } from 'vue';
        import '../src/base.css';
        import Host from '../src/components/OuiToastHost.vue';
        import { showToast, clearToasts } from '../src/components/toast';
        createApp(Host, { position: 'bottom-left', closeLabel: 'Fechar' }).mount('#app');
        window.runs = 0;
        window.notify = (title, action, count = 1) => {
          clearToasts();
          document.querySelector('footer').hidden = !action;
          document.documentElement.style.setProperty('--oui-toast-bottom', action ? '80px' : '16px');
          if (action) document.querySelector('#save').focus({ preventScroll: true });
          for (let i = 0; i < count; i++) showToast({ title, tone: action ? 'error' : 'info', timeout: 0,
            action: action ? { label: 'Tentar de novo', run: () => window.runs++ } : undefined });
        };`;
    },
  };
  const [bundle] = await build({
    root: fileURLToPath(new URL('..', import.meta.url)), configFile: false, logLevel: 'silent', plugins: [tailwindcss(), vue(), fixture],
    define: { __VUE_OPTIONS_API__: false, __VUE_PROD_DEVTOOLS__: false, 'process.env.NODE_ENV': '"production"' },
    build: { write: false, lib: { entry, name: 'ToastZoom', formats: ['iife'] } },
  });
  const browser = await launch();
  t.after(() => browser.close());
  const { call, evaluate, size, events } = await browser.newPage();
  await call('Network.enable');
  await call('Network.setBlockedURLs', { urls: ['http://*', 'https://*', 'ws://*', 'wss://*', 'file://*'] });
  await call('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  const { frameTree } = await call('Page.getFrameTree');
  const css = bundle.output.find(o => o.fileName.endsWith('.css')).source;
  await call('Page.setDocumentContent', { frameId: frameTree.frame.id, html:
    `<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; font-src data:">
    <style>${css}html::-webkit-scrollbar { width: 15px; } body.orca-ui { min-height: 200vh; }
      footer { position: fixed; bottom: 0; width: 100%; height: 64px; }</style>
    <body class="orca-ui"><footer><button id="save">Salvar</button></footer><div id="app"></div></body></html>` });
  await evaluate(bundle.output.find(o => o.type === 'chunk').code + '\n;void 0');
  const settle = () => evaluate(`(async () => {
    const frame = () => new Promise(r => requestAnimationFrame(r));
    for (let i = 0; i < 60; i++) {
      await frame();
      if (!document.querySelector('.oui-toast-enter-active, .oui-toast-leave-active')) return;
    }
    throw new Error('Toast transition did not settle');
  })()`);
  const key = async name => {
    const props = { key: name, code: name, windowsVirtualKeyCode: { Tab: 9, Enter: 13, End: 35, Home: 36 }[name] };
    await call('Input.dispatchKeyEvent', { ...props, ...(name === 'Enter' ? { type: 'keyDown', text: '\r' } : { type: 'rawKeyDown' }) });
    await call('Input.dispatchKeyEvent', { ...props, type: 'keyUp' });
  };
  const inspect = () => evaluate(`(() => {
    const card = document.querySelector('.oui-toast'), p = card.querySelector('.oui-toast-text');
    const box = card.getBoundingClientRect(), text = p.getBoundingClientRect(), doc = document.documentElement;
    const range = new Range();
    range.selectNodeContents(p.querySelector('strong'));
    const lines = [...range.getClientRects()].filter(r => r.width > 0);
    const visible = r => !!r && r.top >= text.top - 1 && r.bottom <= text.top + p.clientHeight + 1;
    const hit = b => {
      const r = b.getBoundingClientRect();
      return r.left >= box.left && r.right <= box.right && r.top >= box.top && r.bottom <= box.bottom &&
        r.width >= 24 && r.height >= 24 && b.scrollWidth <= b.clientWidth && b.scrollHeight <= b.clientHeight &&
        b.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
    };
    return {
      title: p.innerText, width: p.clientWidth, inside: box.left === 16 && box.right <= doc.clientWidth - 16 && box.top >= 15.5 &&
        doc.scrollWidth === doc.clientWidth && Math.abs(innerHeight - box.bottom - (document.querySelector('footer').hidden ? 16 : 80)) < .5,
      readable: p.scrollWidth <= p.clientWidth && lines.length > 0 &&
        lines.every(r => r.left >= text.left - .5 && r.right <= text.left + p.clientWidth + .5),
      first: visible(lines[0]), last: visible(lines.at(-1)), buttons: [...card.querySelectorAll('button')].map(hit),
    };
  })()`);
  const show = async (width, height, title, action = false) => {
    await size(width, height, width === 140 ? 2 : 1);
    await evaluate(`notify(${JSON.stringify(title)}, ${action}); document.fonts.ready.then(() => true)`);
    await settle();
    const box = await inspect();
    assert.equal(box.title, title);
    assert.ok(box.inside && box.width >= 48 && box.readable && box.first, JSON.stringify(box));
    assert.deepEqual(box.buttons, action ? [true, true] : [true]);
    return box;
  };

  for (const [w, h] of [[140, 360], [140, 210], [280, 320], [320, 568], [1280, 720]]) {
    for (const [kind, title] of [['success', success], ['warning', warning]]) {
      await t.test(`${w} × ${h} shows the copy ${kind}`, async () => {
        const box = await show(w, h, title);
        if (kind === 'success' || h !== 210) assert.ok(box.last);
      });
    }
  }
  for (const input of ['keyboard', 'pointer']) for (const button of ['action', 'close']) {
    await t.test(`${input} activates only ${button} above the footer`, async () => {
      const before = await evaluate('runs');
      const box = await show(140, 210, warning, true);
      const selector = '.oui-toast-' + button;
      if (input === 'keyboard') {
        await key('Tab');
        if (!box.last) {
          assert.ok(await evaluate("document.activeElement.matches('.oui-toast-text:focus-visible')"));
          for (const [name, edge] of [['End', 'last'], ['Home', 'first']]) {
            // Let Chrome finish scrolling before sending the opposite key.
            await evaluate(`window.scrolled = new Promise(resolve => {
              document.activeElement.addEventListener('scrollend', () => resolve(true), { once: true });
              setTimeout(() => resolve(false), 2000);
            }); void 0`);
            await key(name);
            assert.ok(await evaluate('scrolled'), name);
            assert.ok((await inspect())[edge], name);
          }
          await key('Tab');
        }
        if (button === 'close') await key('Tab');
        assert.ok(await evaluate(`document.activeElement.matches('${selector}:focus-visible')`));
        await key('Enter');
      } else {
        const { x, y, width, height } = await evaluate(`document.querySelector('${selector}').getBoundingClientRect().toJSON()`);
        for (const type of ['mousePressed', 'mouseReleased']) await call('Input.dispatchMouseEvent',
          { type, x: x + width / 2, y: y + height / 2, button: 'left', clickCount: 1 });
      }
      await settle();
      assert.deepEqual(await evaluate("[document.querySelectorAll('.oui-toast').length, runs, document.activeElement.id]"),
        [0, before + (button === 'action' ? 1 : 0), 'save']);
    });
  }
  await t.test('the last action stays reachable when the stack is taller than the space above Save', async () => {
    await size(140, 210, 2);
    const before = await evaluate('runs');
    await evaluate(`notify(${JSON.stringify(warning)}, true, 4)`);
    await settle();
    const focused = () => evaluate("document.activeElement.matches('.oui-toast:last-child .oui-toast-action:focus-visible')");
    for (let i = 0; i < 16 && !await focused(); i++) await key('Tab');
    assert.ok(await focused());
    const reachable = await evaluate(`(() => {
      const hit = b => {
        const r = b.getBoundingClientRect();
        return b.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
      };
      const r = document.activeElement.getBoundingClientRect();
      return r.top >= 16 && r.bottom <= innerHeight - 80 && hit(document.activeElement) && hit(document.querySelector('#save'));
    })()`);
    assert.ok(reachable, 'Last action and Save must both be visible and clickable');
    await key('Enter');
    await settle();
    assert.deepEqual(await evaluate("[document.querySelectorAll('.oui-toast').length, runs]"), [3, before + 1]);
  });
  assert.deepEqual(events.filter(e => e.method === 'Runtime.exceptionThrown' ||
    (e.method === 'Network.requestWillBeSent' && !e.params.request.url.startsWith('data:'))), []);
});
