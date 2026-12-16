// node --test scripts/dash-actions.test.mjs — real key and pointer activation in the component harness.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';
import vue from '@vitejs/plugin-vue';
import tailwindcss from '@tailwindcss/vite';
import { chromeSkip, launch } from '../testing/chrome.mjs';

const skip = chromeSkip();
let browser, code, css;
before(async () => {
  if (skip) return;
  const entry = fileURLToPath(new URL('./harness/main.ts', import.meta.url));
  const [bundle] = await build({ configFile: false, logLevel: 'silent', plugins: [tailwindcss(), vue()],
    define: { __VUE_OPTIONS_API__: false, __VUE_PROD_DEVTOOLS__: false, 'process.env.NODE_ENV': '"production"' },
    build: { write: false, lib: { entry, name: 'Harness', formats: ['iife'] } } });
  code = bundle.output.find(o => o.type === 'chunk').code;
  css = bundle.output.find(o => o.fileName.endsWith('.css')).source;
  browser = await launch({ args: ['--host-resolver-rules=MAP * ~NOTFOUND', '--disable-component-update', '--no-pings'] });
});
after(async () => { await browser?.close(); });

async function fixture(t, width = 1024, height = 620) {
  const p = await browser.newPage();
  t.after(async () => {
    await p.close();
    assert.deepEqual(p.events.filter(e => e.method === 'Runtime.exceptionThrown' ||
      (e.method === 'Network.requestWillBeSent' && !e.params.request.url.startsWith('data:'))), []);
  });
  await p.size(width, height);
  await p.call('Network.enable');
  await p.call('Network.setBlockedURLs', { urls: ['http://*', 'https://*', 'ws://*', 'wss://*', 'file://*'] });
  const { frameTree } = await p.call('Page.getFrameTree');
  await p.call('Page.setDocumentContent', { frameId: frameTree.frame.id, html: `<!doctype html><html lang="en"><style>${css}</style><body class="orca-ui"></body></html>` });
  const ev = p.evaluate;
  await ev(code + '\nwindow.q = s => document.querySelector(s); void 0');
  const down = async code => {
    const [key, windowsVirtualKeyCode, text = ''] = { Space: [' ', 32, ' '], Enter: ['Enter', 13, '\r'], Escape: ['Escape', 27] }[code];
    const args = { code, key, windowsVirtualKeyCode };
    await p.call('Input.dispatchKeyEvent', { ...args, type: text ? 'keyDown' : 'rawKeyDown', text });
    return () => p.call('Input.dispatchKeyEvent', { ...args, type: 'keyUp' });
  };
  const pointer = async (selector, button = 'left') => {
    const r = await ev(`q('${selector}').getBoundingClientRect().toJSON()`);
    const args = { x: button === 'right' ? r.right - 8 : r.x + r.width / 2, y: r.y + r.height / 2, button, clickCount: 1 };
    await p.call('Input.dispatchMouseEvent', { ...args, type: 'mousePressed', buttons: button === 'right' ? 2 : 1 });
    return () => p.call('Input.dispatchMouseEvent', { ...args, type: 'mouseReleased' });
  };
  return { ev, down, pointer };
}

async function tap(press) { const release = await press; await release(); }
const menu = '[data-test=dash-menu]', remove = '[data-menu=dash-delete]', yes = '[data-test=dash-delete-ok]';
async function dashboard(t, names = 'ABC') {
  const page = await fixture(t);
  await page.ev(`const layouts = [...'${names}'].map(name => ({ name, items: [] }));
    mount('OuiDashboard', { widgets: [], defaults: layouts[0], modelValue: { v: 1, active: 0, layouts } }, ['update:modelValue']);
    q('[data-test=dash-edit]').click()`);
  await tap(page.pointer(menu));
  return page;
}

for (const [name, change, input] of [
  ['switch during Space', 'props.modelValue.active = 1', 'space'],
  ['reorder before Enter', 'props.modelValue.layouts.reverse()', 'enter'],
  ['replacement with the same title', 'props.modelValue.layouts[0] = { name: "A", items: [] }', 'space'],
  ['target disappears before pointer release', 'props.modelValue.layouts.shift()', 'pointer'],
]) test('dash-actions / cancel on ' + name, { skip }, async t => {
  const { ev, down, pointer } = await dashboard(t);
  await ev(`q('${remove}').click()`);
  assert.equal(await ev('document.activeElement.textContent.trim()'), 'Keep it');
  await ev(`q('${yes}').focus()`);
  const release = input === 'pointer' ? await pointer(yes) : input === 'space' ? await down('Space') : null;
  await ev(change + '; void 0');
  if (release) await release();
  else await tap(down('Enter'));
  assert.deepEqual(await ev('emitted'), []);
  assert.equal(await ev('!!q("[role=alertdialog]")'), false);
});

test('dash-actions / the layout changes while pressing the menu item', { skip }, async t => {
  const { ev, pointer } = await dashboard(t);
  const release = await pointer(remove);
  await ev('props.modelValue.active = 1');
  await release();
  assert.deepEqual(await ev('[!!q("[role=alertdialog]"), emitted]'), [false, []]);
});

test('dash-actions / a parent update already queued at click time wins', { skip }, async t => {
  const { ev } = await dashboard(t);
  await ev(`q('${remove}').click()`);
  await ev(`props.modelValue = { ...props.modelValue, layouts: props.modelValue.layouts.slice(0, 1) }; q('${yes}').click()`);
  assert.deepEqual(await ev('[props.modelValue.layouts.map(l => l.name), emitted]'), [['A'], []]);
});

test('dash-actions / an unchanged question deletes just its target once', { skip }, async t => {
  const { ev, down } = await dashboard(t);
  await ev(`q('${remove}').click()`);
  await ev(`q('${yes}').focus()`);
  await tap(down('Space'));
  assert.deepEqual(await ev('emitted.map(([event, [value]]) => [event, value.layouts.map(l => l.name)])'), [['update:modelValue', ['B', 'C']]]);
  assert.equal(await ev('document.activeElement.dataset.test'), 'dash-menu');
});

test('dash-actions / a disabled item cannot ask for deletion', { skip }, async t => {
  const { ev } = await dashboard(t, 'A');
  assert.ok(await ev(`q('${remove}').disabled`));
  await ev(`q('${remove}').dispatchEvent(new MouseEvent('click', { bubbles: true }))`);
  assert.equal(await ev('!!q("[role=alertdialog]")'), false);
});

test('dash-actions / second click closes the menu', { skip }, async t => {
  const { ev, pointer } = await dashboard(t);
  assert.equal(await ev('document.activeElement.dataset.menu'), 'dash-new');
  await tap(pointer(menu));
  assert.deepEqual(await ev(`[!!q('[role=menu]'), q('${menu}').getAttribute('aria-expanded'), document.activeElement.dataset.test]`),
    [false, 'false', 'dash-menu']);
});

test('dash-actions / Escape on Delete restores the opener', { skip }, async t => {
  const { ev, down } = await dashboard(t);
  await ev(`q('${remove}').click()`);
  await ev(`q('${yes}').focus()`);
  await tap(down('Escape'));
  assert.deepEqual(await ev('[!!q("[role=alertdialog]"), document.activeElement.dataset.test, emitted]'), [false, 'dash-menu', []]);
});

test('dash-actions / a naturally scrolling file list leaves room for the entire menu', { skip }, async t => {
  const { ev, pointer } = await fixture(t, 320, 420);
  await ev(`mount('OuiFileBrowser', { files: Array.from({ length: 18 }, (_, i) => ({ id: 'f' + i, name: i + '.gcode' })),
    selected: [], labels: { folders: 'Folders', files: 'Files', name: 'Name', size: 'Size', modified: 'Date', selectAll: 'All',
      select: n => n, items: String, selected: String, clear: 'Clear', moveTo: 'Move', remove: 'Delete', removeTitle: String,
      removeText: 'Gone', andMore: String, cancel: 'Keep', empty: 'Empty', loading: 'Loading', nothingSelected: 'None' } }, ['update:selected'])`);
  assert.ok(await ev('document.documentElement.scrollHeight > innerHeight'));
  await tap(pointer('[data-file=f0]', 'right'));
  const [right, available] = await ev(`[q('[role=menu]').getBoundingClientRect().right, document.documentElement.clientWidth]`);
  assert.ok(right <= available - 4, `menu ends at ${right} in ${available} usable pixels`);
});
