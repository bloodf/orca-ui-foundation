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
        import { applyOrcaTheme, installOrcaUI } from '../src';
        import Confirm from '../src/components/OuiConfirm.vue';
        import Pick from '../src/components/OuiSpoolPick.vue';
        import Host from '../src/components/OuiToastHost.vue';
        import Dialog from '../src/ui/Dialog.vue';
        import ContextMenu from '../src/components/OuiMenu.vue';
        import Listbox from '../src/ui/Listbox.vue';
        import Menu from '../src/ui/Menu.vue';
        import Popover from '../src/ui/Popover.vue';
        import ColorPicker from '../src/ui/ColorPicker.vue';
        import Select from '../src/ui/Select.vue';
        import MultiSelect from '../src/ui/MultiSelect.vue';
        import Button from '../src/ui/Button.vue';
        import InputText from '../src/ui/InputText.vue';
        import { showToast } from '../src/components/toast';
        const open = ref(panel === 'dialog-overlay'), results = window.results = [];
        const letter = ref(null), printers = ref([]);
        const spools = [1, 2].map(id => ({ id, name: 'Roll ' + id, colour: '#d00000', remaining: 500 - id }));
        const labels = { label: 'Colour', spools: '{n} rolls', noColour: 'None', choose: 'Pick', unknown: '?', empty: 'Empty' };
        const pop = ref(null), field = ref(null), menu = ref(null), context = ref(null);
        // A parent with a scope id, as a plugin component with <style scoped> has.
        const Scoped = { __scopeId: 'data-v-parent', render: () => h(Listbox, { id: 'lb', class: 'mine', 'data-x': 'kept', ariaLabel: 'Files',
          scrollHeight: '120px', options: Array.from({ length: 14 }, (_, i) => 'File ' + i) },
          { option: ({ option }) => h('div', [h('div', option), h('div', 'Two lines tall')]) }) };
        const state = window.state = ref({ busy: true, disabled: false, options: [], error: false });
        const many = Array.from({ length: 80 }, (_, i) => ({ label: 'Option ' + i + ' ' + 'long'.repeat(35), id: i, disabled: i === 19 }));
        const app = createApp(() => {
          if (panel.startsWith('resize-')) {
            const kind = panel.slice(7);
            const props = { options: many, filter: true, optionLabel: 'label', ariaLabel: 'Long', style: 'width:480px;max-width:100%' };
            if (kind === 'menu' || kind === 'popover') return h('div', [
              h('button', { onClick: e => pop.value.show(e) }, 'Open'),
              kind === 'menu' ? h(Menu, { ref: pop, model: many, popup: true, ariaLabel: 'Long' })
                : h(Popover, { ref: pop }, () => h('div', { style: 'width:480px;height:800px' }, many[0].label)),
            ]);
            return h('div', [h(kind === 'select' ? Select : MultiSelect, props)]);
          }
          if (panel === 'controls') return h('div', [
            h('span', { id: 'external' }, 'External name'),
            h(MultiSelect, { style: 'width:480px;max-width:100%', display: 'chip', ariaLabelledby: 'external', filter: true,
              options: [{ title: 'First', items: many.slice(0, 15) }, { title: 'Next', items: many.slice(15) }],
              optionGroupLabel: 'title', optionGroupChildren: 'items', optionLabel: 'label', optionValue: 'id', optionDisabled: 'disabled',
              disabled: state.value.disabled, virtualScrollerOptions: { itemSize: 32 }, modelValue: printers.value,
              'onUpdate:modelValue': v => { printers.value = v; results.push(v); } }),
            h(Select, { style: 'width:480px;max-width:100%', disabled: state.value.disabled, ariaLabel: 'Choice', showClear: true, filter: true,
              modelValue: letter.value, loading: state.value.busy, options: state.value.options,
              'onUpdate:modelValue': v => { letter.value = v; results.push(v); } },
              state.value.error ? { empty: () => 'Try again' } : {}),
            h(ColorPicker, { disabled: state.value.disabled, ariaLabel: 'Ink', 'onUpdate:modelValue': v => results.push(v) }),
          ]);
          if (panel === 'slot') return h('div', [
            h('button', { id: 'trigger', onClick: () => open.value = true }, 'Ask'),
            h(Dialog, { visible: open.value, closable: false, 'onUpdate:visible': v => open.value = v }, {
              header: () => 'Title'.repeat(20),
              default: () => [h(MultiSelect, { filter: true, options: ['A', 'B'], ariaLabel: 'Test' }),
                h('button', { id: 'done', onClick: () => open.value = false }, 'Done')],
            }),
          ]);
          if (panel === 'listbox') return h(Scoped);
          if (panel === 'host') return h('div', [h(Button, null, () => 'Save'), h(InputText, { modelValue: 'abc' }), h('button', { id: 'plain' }, 'Plain')]);
          if (panel === 'virtual') return h(Listbox, { ariaLabel: 'Many', scrollHeight: '220px', virtualScrollerOptions: { itemSize: 38 },
            options: Array.from({ length: 200 }, (_, i) => 'Row ' + i) });
          // Wrapped: as the app root's only element the button would grow to the page's 200vh, its centre off screen.
          if (panel === 'popover') return h('div', [h('button', { id: 'open', onClick: e => pop.value.show(e) }, 'Open'),
            h(Popover, { ref: pop, onShow: () => { results.push(!!field.value?.isConnected); field.value?.focus(); } },
              () => h('input', { id: 'field', ref: field }))]);
          if (panel === 'menu') return [
            h('button', { id: 'actions', onClick: e => menu.value.toggle(e) }, 'Actions'),
            h('button', { id: 'context', onClick: e => context.value.open(e, [{ label: 'Copy', run: () => {} }]) }, 'Context'),
            h(Menu, { ref: menu, popup: true, ariaLabel: 'Actions', model: [{ label: 'Open' }, { label: 'Delete' }] }),
            h(ContextMenu, { ref: context, label: 'Context' }),
          ];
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
        applyOrcaTheme('light');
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

async function mount(t, panel, selected = null, hostCss = null) {
  const page = await browser.newPage();
  t.after(() => page.close());
  const { call, evaluate: ev, events } = page;
  await page.size(280, panel === 'toast' ? 320 : 510);
  await call('Network.enable');
  await call('Network.setBlockedURLs', { urls: ['http://*', 'https://*', 'ws://*', 'wss://*', 'file://*'] });
  await call('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: panel === 'toast' || panel === 'host' ? 'reduce' : 'no-preference' }] });
  const { frameTree } = await call('Page.getFrameTree');
  await call('Page.setDocumentContent', { frameId: frameTree.frame.id, html:
    `<!doctype html><html lang="en"><meta charset="UTF-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; font-src data:; img-src data:">
    <style>${css}html { --oui-toast-bottom: 80px; } html::-webkit-scrollbar { width: 15px; } body.orca-ui { min-height: 200vh; }</style>
    <body class="orca-ui"><div id="app"></div></body></html>` });
  if (hostCss) await ev(addHostStyle(hostCss, 'prepend'));   // where OrcaSlicer puts it: before the page's own styles
  await ev(`window.panel = ${JSON.stringify(panel)}; window.selected = ${selected}; window.trust = [];
    window.errors = []; addEventListener('error', e => errors.push(e.message));
    addEventListener('securitypolicyviolation', e => errors.push('CSP ' + e.violatedDirective));
    for (const type of ['keydown', 'click']) addEventListener(type, e => trust.push(e.isTrusted), true);
    ${js}\n;void 0`);
  await ev('document.fonts.ready.then(() => true)');
  const key = async name => {
    const code = name.replace('Shift+', ''), modifiers = name === code ? 0 : 8;
    const props = { key: code === 'Space' ? ' ' : code, code, modifiers, windowsVirtualKeyCode: { Space: 32, Tab: 9, Enter: 13, Escape: 27, ArrowDown: 40, ArrowUp: 38 }[code] };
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
  return { call, ev, key, settle, check, events, size: page.size };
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

async function click({ call, ev, settle }, selector) {
  const [x, y] = await ev(`(() => {
    const r = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect();
    return [r.x + r.width / 2, r.y + r.height / 2];
  })()`);
  await call('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'none' });
  for (const type of ['mousePressed', 'mouseReleased']) await call('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 });
  await settle();
}

test('A Listbox capped at 120px scrolls full-height rows and keeps its parent\'s scope and attributes', { skip, timeout: 20000 }, async t => {
  const page = await mount(t, 'listbox');
  const { ev, settle } = page;
  await settle();
  const heights = await ev('[...document.querySelectorAll(".oui-listbox-option")].map(o => o.getBoundingClientRect().height)');
  assert.equal(heights.length, 14);
  assert.ok(heights.every(h => h >= 36), `rows were squashed: ${heights}`);
  assert.ok(await ev('(l => l.scrollHeight > l.clientHeight && l.clientHeight <= 120)(document.querySelector(".oui-listbox-list"))'));
  assert.deepEqual(await ev('(r => [r.tagName, r.id, r.dataset.x, r.classList.contains("mine"), r.hasAttribute("data-v-parent")])(document.querySelector(".oui-listbox"))'),
    ['DIV', 'lb', 'kept', true, true]);
  // What a parent's `.oui-listbox :deep(.oui-listbox-option)` compiles to.
  await ev(`document.head.appendChild(document.createElement('style')).textContent = '.oui-listbox[data-v-parent] .oui-listbox-option { letter-spacing: 2px }'`);
  assert.equal(await ev('getComputedStyle(document.querySelector(".oui-listbox-option")).letterSpacing'), '2px');
});

test('Popover emits show once its panel is mounted, so @show can focus a field on the first open', { skip, timeout: 20000 }, async t => {
  const page = await mount(t, 'popover');
  const { ev, check } = page;
  await click(page, '#open');
  assert.equal(await ev('document.activeElement.id'), 'field');
  await check([true]);
});

test('A popup Menu keeps its own look next to OuiMenu, and highlights nothing until an arrow key', { skip, timeout: 20000 }, async t => {
  const page = await mount(t, 'menu');
  const { ev, key, settle, check } = page;
  const colour = name => ev(`(() => { const e = document.body.appendChild(document.createElement('div'));
    e.style.background = 'var(${name})'; const c = getComputedStyle(e).backgroundColor; e.remove(); return c; })()`);
  const background = selector => ev(`getComputedStyle(document.querySelector('${selector}')).backgroundColor`);
  const focused = () => ev('[...document.querySelectorAll(".oui-menu-list .oui-menu-item")].map(i => i.classList.contains("oui-menu-item-focused"))');
  const [surface, raised] = [await colour('--oui-surface'), await colour('--oui-raised')];
  assert.notEqual(surface, raised);

  await click(page, '#actions');
  assert.equal(await background('.oui-menu.oui-menu-overlay'), surface);
  assert.ok(await ev('parseFloat(getComputedStyle(document.querySelector(".oui-menu.oui-menu-overlay")).minWidth)') >= 162);
  assert.ok(await ev('document.activeElement.matches(".oui-menu-list")'));
  assert.deepEqual(await focused(), [false, false]);
  await key('ArrowDown');
  await settle();
  assert.deepEqual(await focused(), [true, false]);
  await key('Escape');
  await settle();

  await click(page, '#context');
  assert.equal(await background('.oui-menu[role="menu"]'), raised);
  await check([]);
});

test('A virtualised Listbox of 200 rows keeps the scroll height of all of them', { skip, timeout: 20000 }, async t => {
  const { ev, settle } = await mount(t, 'virtual');
  await settle();
  const [scroll, client] = await ev('(l => [l.scrollHeight, l.clientHeight])(document.querySelector(".oui-listbox-list"))');
  assert.ok(client <= 220, `the list is ${client} high`);
  assert.ok(scroll >= 7600, `the rows were squashed to ${scroll}`);
});

test('A Select opened during a Dialog\'s entrance takes a pick with no ResizeObserver loop', { skip, timeout: 20000 }, async t => {
  const page = await mount(t, 'dialog-overlay');
  const { ev, settle, check } = page;
  const frames = () => ev('new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => r(true))))');
  const now = { ...page, settle: frames };
  await frames();
  await click(now, '.pick-letter');
  assert.ok(await ev('document.querySelector("[role=dialog]").getAnimations().some(a => a.playState === "running")'), 'the entrance was already over');
  await click(now, '.oui-overlay[data-oui-overlay="select"] [role=option][aria-label="B"]');
  await settle();
  assert.equal(await ev('document.querySelector(".pick-letter [role=combobox]").textContent.trim()'), 'B');
  assert.deepEqual(await ev('errors.filter(m => m.includes("ResizeObserver loop"))'), []);
  await check(['B']);
});

// OrcaSlicer's own element rules, verbatim, with the variables it defines for them.
const hostRules = (accent) => `:root{--orca-accent:${accent};--orca-accent-fg:#ffffff;--orca-fg:#000000;--orca-bg:#ffffff;--orca-border:#ff0000;--orca-muted:#888888;}
button{font:inherit;color:var(--orca-accent-fg);background:var(--orca-accent);border:1px solid var(--orca-accent);border-radius:4px;padding:5px 14px;cursor:pointer;}
input,select,textarea{font:inherit;color:var(--orca-fg);background:var(--orca-bg);border:1px solid var(--orca-border);border-radius:4px;padding:4px 8px;}
th{color:var(--orca-muted);font-weight:600;}
h1,h2,h3,h4,h5,h6{color:var(--orca-fg);font-weight:600;}`;
function addHostStyle(css, where) {
  return `void document.head.${where}(Object.assign(document.createElement('style'), { id: 'orca-plugin-defaults', textContent: ${JSON.stringify(css)} }))`;
}

test('OrcaSlicer\'s host styles leave the Button and InputText alone: injected before, after, and rewritten', { skip, timeout: 20000 }, async t => {
  const read = ({ ev }) => ev(`['.oui-btn', '.oui-input'].map(selector => {
    const c = getComputedStyle(document.querySelector(selector));
    return Object.fromEntries(['color', 'backgroundColor', 'borderTopColor', 'borderTopWidth', 'borderTopLeftRadius', 'paddingTop', 'paddingLeft',
      'fontFamily', 'fontSize', 'fontWeight', 'lineHeight', 'cursor'].map(name => [name, c[name]]));
  })`);
  const assertLayered = async (page, baseline, accent) => {
    await page.settle();
    assert.deepEqual(await read(page), baseline);
    // The host's rules are live: an unclassed button, which nothing else styles, takes them.
    assert.equal(await page.ev('getComputedStyle(document.querySelector("#plain")).backgroundColor'), accent);
    assert.ok(await page.ev('/^@layer orca-host /.test(document.getElementById("orca-plugin-defaults").textContent)'));
    assert.equal(await page.ev('document.querySelectorAll("#oui-host-layer-order").length'), 1);
    assert.deepEqual(await page.ev('errors'), []);
    assert.deepEqual(page.events.filter(e => e.method === 'Runtime.exceptionThrown' ||
      (e.method === 'Runtime.consoleAPICalled' && e.params.type === 'error')), []);
  };
  const mounted = async hostCss => {
    const page = await mount(t, 'host', null, hostCss);
    await page.settle();
    return page;
  };
  const clean = await mounted();
  const baseline = await read(clean);
  assert.equal(await clean.ev('document.querySelectorAll("#oui-host-layer-order").length'), 0);

  const before = await mounted(hostRules('#009688'));
  await assertLayered(before, baseline, 'rgb(0, 150, 136)');

  await clean.ev(addHostStyle(hostRules('#009688'), 'append'));
  await assertLayered(clean, baseline, 'rgb(0, 150, 136)');
  await clean.ev(`void (document.getElementById('orca-plugin-defaults').textContent = ${JSON.stringify(hostRules('#8000ff'))})`);
  await assertLayered(clean, baseline, 'rgb(128, 0, 255)');
});

test('MultiSelect preserves filtered positions, native select-all and disabled chips', { skip }, async t => {
  const { ev, key, settle, call } = await mount(t, 'controls');
  await ev('document.querySelector(".oui-multiselect").click()');
  await settle();
  await call('Input.insertText', { text: '9 ' });
  await settle();
  assert.deepEqual(await ev('Array.from(document.querySelectorAll("[role=option]"), x => [x.id.split("_").pop(), x.ariaPosInSet, x.ariaSetSize]).slice(0,2)'),
    [['9', '1', '8'], ['19', '2', '8']]);
  assert.equal(await ev('document.querySelector("[role=listbox]").getAttribute("aria-labelledby")'), 'external');
  await key('Shift+Tab');
  assert.equal(await ev('document.activeElement.type'), 'checkbox');
  await key('Space');
  assert.deepEqual(await ev('results'), [[9, 29, 39, 49, 59, 69, 79]]);
  await key('Tab');
  assert.equal(await ev('document.activeElement.type'), 'text');
  await ev('state.value.disabled = true');
  await settle();
  assert.equal(await ev('!!document.querySelector(".oui-chip-remove, .oui-multiselect-overlay")'), false);
  await ev('document.querySelector(".oui-multiselect-chip").click()');
  assert.equal(await ev('results.length'), 1);
  assert.deepEqual(await ev('errors'), []);
});

for (const [control, target] of [['.oui-select', '.oui-option'], ['.oui-colorpicker-preview', '.oui-colorpicker-area']]) {
  test(control + ' closes and stops accepting input when disabled', { skip }, async t => {
    const { ev, key, settle, call } = await mount(t, 'controls');
    await ev('Object.assign(state.value, { busy: false, options: ["Alpha", "Beta"] })');
    await ev(`document.querySelector("${control}").click()`);
    await settle();
    const [x, y] = await ev(`(() => {
      const r = document.querySelector("${target}").getBoundingClientRect();
      return [r.x + r.width / 2, r.y + r.height / 2];
    })()`);
    const mouse = (type, offset = 0) => call('Input.dispatchMouseEvent', { type, x: x + offset, y, button: 'left', clickCount: 1 });
    const dragging = target === '.oui-colorpicker-area';
    if (dragging) {
      await mouse('mousePressed');
      assert.equal(await ev('results.length'), 1);
    }
    const before = await ev('results');
    await ev('state.value.disabled = true');
    if (dragging) {
      await mouse('mouseMoved', 20);
      await mouse('mouseReleased', 20);
    }
    await key(dragging ? 'ArrowDown' : 'Enter');
    await mouse('mousePressed');
    await mouse('mouseReleased');
    await settle();
    assert.equal(await ev(`document.querySelector("${target}") === null`), true);
    assert.deepEqual(await ev('results'), before);
    assert.deepEqual(await ev('errors'), []);
  });
}

test('Select distinguishes loading, errors, retry and filtering, then clears from the keyboard', { skip }, async t => {
  const { ev, key, settle, call } = await mount(t, 'controls');
  await ev('document.querySelector(".oui-select").click()');
  await settle();
  const message = () => ev('document.querySelector("[role=listbox]").textContent.trim()');
  assert.equal(await message(), 'Loading…');
  assert.equal(await ev('document.querySelector("[role=listbox]").ariaBusy'), 'true');
  await ev('state.value.busy = false');
  assert.equal(await message(), 'No available options');
  await ev('state.value.error = true');
  assert.equal(await message(), 'Try again');
  await ev('state.value.busy = true');
  assert.equal(await message(), 'Loading…');
  await ev('Object.assign(state.value, { busy: false, error: false, options: ["A"] })');
  await call('Input.insertText', { text: 'Z' });
  assert.equal(await message(), 'No results found');
  await key('Escape');
  await settle();
  await key('ArrowDown');
  await settle();
  await key('Enter');
  await settle();
  await key('Tab');
  assert.equal(await ev('document.activeElement.matches("button.oui-select-clear")'), true);
  await key('Enter');
  assert.deepEqual(await ev('results'), ['A', null]);
  assert.equal(await ev('!!document.querySelector(".oui-select-overlay")'), false);
});

test('Dialog uses its visible slot title and keeps focus through nested Escape', { skip }, async t => {
  const { ev, key, settle, call } = await mount(t, 'slot');
  await ev('document.querySelector("#trigger").focus()');
  await key('Enter');
  await settle();
  const tree = await call('Accessibility.getFullAXTree');
  assert.equal(tree.nodes.find(n => n.role.value === 'dialog')?.name.value, 'Title'.repeat(20));
  assert.ok(await ev('document.activeElement.matches(".oui-dialog") && document.activeElement.scrollWidth <= innerWidth'));
  await key('Tab');
  await key('ArrowDown');
  await settle();
  await key('Escape');
  await settle();
  assert.ok(await ev('document.activeElement.matches("[role=combobox]") && !document.querySelector(".oui-multiselect-overlay")'));
  await key('Shift+Tab');
  assert.equal(await ev('document.activeElement.id'), 'done');
  await key('Tab');
  assert.ok(await ev('document.activeElement.matches("[role=combobox]")'));
  await key('Tab');
  await key('Enter');
  await settle();
  assert.equal(await ev('document.activeElement.id'), 'trigger');
});

test('Colour sliders stay in range in a short window', { skip }, async t => {
  const { ev, key, settle, size, call } = await mount(t, 'controls');
  await size(320, 225);
  await ev('document.querySelector(".oui-colorpicker-preview").click()');
  await settle();
  const [x, y, bottom] = await ev('(() => { const r = document.querySelector(".oui-colorpicker-hue").getBoundingClientRect(); return [r.x+5,r.y,r.bottom] })()');
  assert.ok(y >= 0 && bottom <= 225 && bottom > y);
  for (const type of ['mousePressed', 'mouseReleased']) await call('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 });
  assert.equal(await ev('document.activeElement.ariaValueNow'), '359');
  await key('ArrowUp');
  assert.equal(await ev('document.activeElement.ariaValueNow'), '1');
  await ev('document.querySelector(".oui-colorpicker-area").focus()');
  await key('Shift+ArrowDown');
  await key('ArrowLeft');
  assert.match(await ev('document.activeElement.ariaValueText'), /Saturation 99%, Brightness 90%/);
  assert.deepEqual(await ev('Array.from(document.querySelectorAll("[role=slider]"), e => e.ariaLabel)'), ['Ink · Colour area', 'Ink · Hue']);
});

for (const kind of ['select', 'multiselect', 'menu', 'popover']) {
  test(kind + ' stays open with internal scrolling through diagonal resize and zoom', { skip }, async t => {
    const { ev, key, size, settle, call } = await mount(t, 'resize-' + kind);
    await size(1024, 768);
    await ev('document.querySelector("button, [role=combobox]").click()');
    await settle();
    if (kind === 'menu') {
      await key('ArrowDown');
      await call('Emulation.setEmulatedMedia', { features: [{ name: 'forced-colors', value: 'active' }] });
      assert.equal(await ev('getComputedStyle(document.querySelector(".oui-menu-item-focused > div")).outlineWidth'), '2px');
    }
    await ev('window.initialFocus = document.activeElement; void 0');
    for (const [width, height, zoom] of [[1024, 768, 1], [320, 225, 1], [320, 225, 1.25], [1024, 768, 1]]) {
      await size(width, height);
      await ev('document.querySelector("#app").style.zoom = ' + zoom);
      await settle();
      const metrics = await ev(`(() => {
        const panel = document.querySelector('[data-oui-overlay="${kind}"]');
        const r = panel.getBoundingClientRect();
        const scroll = panel.querySelector('.oui-list-container,.oui-menu-list,.oui-popover-content');
        return [r.left, r.top, r.right, r.bottom, scroll.clientHeight, scroll.scrollHeight, initialFocus === document.activeElement];
      })()`);
      t.diagnostic(JSON.stringify({ kind, width, height, zoom, metrics }));
      const [left, top, right, bottom, visible, total, sameFocus] = metrics;
      assert.ok(left >= 0 && top >= 0 && right <= width && bottom <= height && visible > 0 && total > visible && sameFocus);
      assert.deepEqual(await ev('errors'), []);
    }
  });
}
