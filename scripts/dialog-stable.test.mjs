// node --test scripts/dialog-stable.test.mjs
// Use real input during the entrance, before the first call to settle().
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';
import vue from '@vitejs/plugin-vue';
import tailwindcss from '@tailwindcss/vite';
import { chromeSkip, launch } from '../testing/chrome.mjs';

const skip = chromeSkip();
let browser, css, js;
before(async () => {
  if (skip) return;
  const entry = fileURLToPath(new URL('./dialog-stable-fixture.js', import.meta.url));
  const fixture = {
    name: 'dialog-stable-fixture',
    resolveId(id) { if (id === entry) return id; },
    load(id) {
      if (id === entry) return `
        import { createApp, h, ref } from 'vue';
        import { installOrcaUI } from '../src';
        import Confirm from '../src/components/OuiConfirm.vue';
        import Pick from '../src/components/OuiSpoolPick.vue';
        import Host from '../src/components/OuiToastHost.vue';
        import Dialog from '../src/ui/Dialog.vue';
        import Select from '../src/ui/Select.vue';
        import MultiSelect from '../src/ui/MultiSelect.vue';
        import { showToast } from '../src/components/toast';
        const open = ref(panel === 'dialog-overlay'), results = window.results = [];
        const letter = ref(null), printers = ref([]);
        const spools = [1, 2].map(id => ({ id, name: 'Roll ' + id, colour: '#d00000', remaining: 500 - id }));
        const labels = { label: 'Colour', spools: '{n} rolls', noColour: 'None', choose: 'Pick', unknown: '?', empty: 'Empty' };
        const app = createApp(() => {
          if (panel === 'pick') return h(Pick, { spools, labels, selected, onPick: id => results.push(id) });
          if (panel === 'toast') return [h('button', { id: 'save' }, 'Guardar'), h(Host, { closeLabel: 'Cerrar' })];
          if (panel === 'dialog-overlay') return h(Dialog, { visible: open.value, header: 'Overlays', 'onUpdate:visible': v => { open.value = v; } }, () => [
            h(Select, { class: 'pick-letter', options: ['A', 'B'], ariaLabel: 'Letter', modelValue: letter.value,
              'onUpdate:modelValue': v => { letter.value = v; results.push(v); } }),
            h(MultiSelect, { class: 'pick-printers', options: ['P1', 'P2'], ariaLabel: 'Printers', modelValue: printers.value,
              'onUpdate:modelValue': v => { printers.value = v; results.push(v); } }),
          ]);
          return [
            h('button', { id: 'ask', onClick: () => { open.value = true; } }, 'Ask'),
            h(Confirm, { visible: open.value, title: 'Apply changes?', danger: panel === 'danger',
              confirmLabel: 'Apply', cancelLabel: 'Cancel', 'onUpdate:visible': v => { open.value = v; },
              onCancel: () => results.push('cancel'), onConfirm: () => { results.push('confirm'); open.value = false; } },
              () => 'Keep the new settings?'),
          ];
        });
        installOrcaUI(app, 'en');
        app.mount('#app');
        if (panel === 'toast') for (const tag of ['A', 'B', 'C', 'D']) showToast({
          tone: 'error', title: 'El presupuesto se modificó o se eliminó. No se aplicó ningún cambio.',
          body: 'No se pudo volver a cargar la lista. Los presupuestos que se muestran pueden estar desactualizados. '.repeat(tag === 'B' ? 12 : 1),
          action: { label: 'Volver a cargar presupuestos', run: () => results.push(tag) },
        });`;
    },
  };
  const [bundle] = await build({ configFile: false, logLevel: 'silent', plugins: [tailwindcss(), vue(), fixture],
    define: { __VUE_OPTIONS_API__: false, __VUE_PROD_DEVTOOLS__: false, 'process.env.NODE_ENV': '"production"' },
    build: { write: false, lib: { entry, name: 'DialogStableFixture', formats: ['iife'] } } });
  css = bundle.output.find(o => o.fileName.endsWith('.css')).source;
  js = bundle.output.find(o => o.type === 'chunk').code;
  browser = await launch({ args: ['--host-resolver-rules=MAP * ~NOTFOUND', '--disable-component-update', '--no-pings', '--disable-domain-reliability', '--disable-default-apps'] });
});
after(async () => { await browser?.close(); });

async function mount(t, panel, selected = null) {
  const page = await browser.newPage();
  t.after(() => page.close());
  const { call, evaluate: ev, events } = page;
  await page.size(280, panel === 'toast' ? 320 : 510);
  await call('Network.enable');
  await call('Network.setBlockedURLs', { urls: ['http://*', 'https://*', 'ws://*', 'wss://*', 'file://*'] });
  await call('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: panel === 'toast' ? 'reduce' : 'no-preference' }] });
  const { frameTree } = await call('Page.getFrameTree');
  await call('Page.setDocumentContent', { frameId: frameTree.frame.id, html:
    `<!doctype html><html lang="en"><meta charset="UTF-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; font-src data:; img-src data:">
    <style>${css}html { --oui-toast-bottom: 80px; } html::-webkit-scrollbar { width: 15px; } body.orca-ui { min-height: 200vh; }</style>
    <body class="orca-ui"><div id="app"></div></body></html>` });
  await ev(`window.panel = ${JSON.stringify(panel)}; window.selected = ${selected}; window.trust = [];
    for (const type of ['keydown', 'click']) addEventListener(type, e => trust.push(e.isTrusted), true);
    ${js}\n;void 0`);
  await ev('document.fonts.ready.then(() => true)');
  const key = async name => {
    const code = name.replace('Shift+', ''), modifiers = name === code ? 0 : 8;
    const props = { key: code, code, modifiers, windowsVirtualKeyCode: { Tab: 9, Enter: 13, Escape: 27, ArrowDown: 40, ArrowUp: 38 }[code] };
    await call('Input.dispatchKeyEvent', { ...props, ...(code === 'Enter' ? { type: 'keyDown', text: '\r' } : { type: 'rawKeyDown' }) });
    await call('Input.dispatchKeyEvent', { ...props, type: 'keyUp' });
  };
  const settle = () => ev(`(async () => {
    const frame = () => new Promise(r => requestAnimationFrame(r));
    await frame(); await frame();
    await Promise.allSettled(document.getAnimations().filter(a => a.effect.getTiming().iterations !== Infinity).map(a => a.finished));
    await frame();
  })()`);
  const check = async expected => {
    assert.deepEqual(await ev('results'), expected);
    assert.ok(await ev('trust.length > 0 && trust.every(Boolean)'));
    assert.deepEqual(events.filter(e => e.method === 'Runtime.exceptionThrown' ||
      (e.method === 'Network.requestWillBeSent' && !e.params.request.url.startsWith('data:'))).map(e => e.method), []);
  };
  return { call, ev, key, settle, check };
}

for (const [panel, selected, move, from, to, reopen] of [
  ['neutral', null, 'Shift+Tab', 'confirm', 'cancel'],
  ['danger', null, 'Tab', 'cancel', 'confirm'],
  ['pick', null, 'ArrowDown', 1, 2],
  ['pick', 2, 'ArrowUp', 2, 1],
  ['pick', null, 'ArrowDown', 1, 2, true],
]) {
  test(`${panel}${reopen ? ' reopened during exit' : ''}: ${move} during entrance keeps the chosen action through Enter`, { skip, timeout: 20000 }, async t => {
    const { ev, key, settle, check } = await mount(t, panel, selected);
    const focused = () => ev('document.activeElement.dataset.dlg || Number(document.activeElement.dataset.spool)');
    await key('Tab');
    await key('Enter');
    if (reopen) {
      assert.equal(await focused(), from);
      await key('Escape');
      assert.ok(await ev('document.activeElement.matches("[data-colour]")'));
      await key('Enter');
    }
    await ev('new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => r(true))))');
    assert.equal(await focused(), from);
    assert.ok(await ev('document.querySelector("[role=dialog]").getAnimations().some(a => a.playState === "running")'));
    await key(move);
    assert.equal(await focused(), to);
    await ev('window.refocused = false; addEventListener("focusin", () => { refocused = true; }, true)');
    await settle();
    const refocused = await ev('refocused');
    await key('Enter');
    await settle();
    await check([to]);
    assert.equal(refocused, false, 'focus moved again before Enter');
    assert.ok(await ev('document.activeElement.matches("#ask, [data-colour]")'));
  });
}

async function toastStack(t) {
  const page = await mount(t, 'toast');
  await page.settle();
  assert.ok(await page.ev('innerWidth > document.documentElement.clientWidth'), 'expected a classic scrollbar');
  return page;
}

test('Four toasts at 280 × 320: all controls fit before Tab above an 80 px footer', { skip, timeout: 20000 }, async t => {
  const { ev, key, check } = await toastStack(t);
  const cards = await ev(`[...document.querySelectorAll('.oui-toast')].map(card => {
    const r = card.getBoundingClientRect(), p = card.querySelector('p');
    return {
      inside: r.left >= 16 && r.right <= document.documentElement.clientWidth - 16 && r.top >= 16 && r.bottom <= innerHeight - 80,
      readable: p.clientWidth > 100 && p.clientHeight >= 20 && p.scrollWidth <= p.clientWidth,
      buttons: [...card.querySelectorAll('button')].map(b => {
        const q = b.getBoundingClientRect();
        return q.top >= r.top + 4 && q.bottom <= r.bottom - 4 && q.left >= r.left + 4 && q.right <= r.right - 4 &&
          q.width >= 24 && q.height >= 24 && b.scrollWidth <= b.clientWidth && b.scrollHeight <= b.clientHeight &&
          b.contains(document.elementFromPoint(q.x + q.width / 2, q.y + q.height / 2));
      }),
    };
  })`);
  assert.deepEqual(cards, Array(4).fill({ inside: true, readable: true, buttons: [true, true] }));
  await key('Tab');
  assert.ok(await ev('document.activeElement.matches("#save")'));
  await check([]);
});

// The first pointer click must work without Tab scrolling a clipped button into view.
for (const [input, id, button] of [['pointer', 1, 'action'], ['pointer', 4, 'close'], ['keyboard', 2, 'action'], ['keyboard', 3, 'close']]) {
  test(`Four toasts at 280 × 320: ${input} activates ${button} on toast ${id} only`, { skip, timeout: 20000 }, async t => {
    const { call, ev, key, settle, check } = await toastStack(t);
    const selector = `[data-toast-id="${id}"] .oui-toast-${button}`;
    if (input === 'pointer') {
      const [x, y] = await ev(`(() => {
        const r = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect();
        return [r.x + r.width / 2, r.y + r.height / 2];
      })()`);
      for (const type of ['mousePressed', 'mouseReleased']) await call('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 });
    } else {
      const focused = () => ev(`document.activeElement.matches(${JSON.stringify(selector + ':focus-visible')})`);
      for (let i = 0; i < 16 && !await focused(); i++) await key('Tab');
      assert.ok(await focused());
      await key('Enter');
    }
    await settle();
    await check(button === 'action' ? ['ABCD'[id - 1]] : []);
    assert.deepEqual(await ev('[...document.querySelectorAll("[data-toast-id]")].map(c => Number(c.dataset.toastId))'),
      [1, 2, 3, 4].filter(n => n !== id));
  });
}

test('Select and MultiSelect in a modal Dialog take real clicks, and Escape closes only the list', { skip, timeout: 20000 }, async t => {
  const { call, ev, key, settle, check } = await mount(t, 'dialog-overlay');
  const click = async selector => {
    const [x, y] = await ev(`(() => {
      const r = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect();
      return [r.x + r.width / 2, r.y + r.height / 2];
    })()`);
    await call('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'none' });
    for (const type of ['mousePressed', 'mouseReleased']) await call('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 });
    await settle();
  };
  const overlay = name => `.oui-overlay[data-oui-overlay="${name}"]`;
  const pointer = name => ev(`getComputedStyle(document.querySelector('${overlay(name)}')).pointerEvents`);
  const locked = async () => {
    assert.ok(await ev('!!document.querySelector("[role=dialog]")'), 'the dialog closed');
    assert.equal(await ev('document.body.style.pointerEvents'), 'none');
  };
  await settle();
  await locked();

  await click('.pick-letter');
  assert.equal(await pointer('select'), 'auto');
  await click(`${overlay('select')} [role=option][aria-label="B"]`);
  assert.equal(await ev('document.querySelector(".pick-letter [role=combobox]").textContent.trim()'), 'B');
  await locked();

  await click('.pick-printers');
  assert.equal(await pointer('multiselect'), 'auto');
  await click(`${overlay('multiselect')} [role=option][aria-label="P1"]`);
  assert.equal(await ev(`document.querySelector('${overlay('multiselect')} [aria-label="P1"]').getAttribute('aria-selected')`), 'true');
  await locked();

  await key('Escape');
  await settle();
  assert.equal(await ev(`document.querySelector('${overlay('multiselect')}')`), null);
  await locked();
  await check(['B', ['P1']]);
});
