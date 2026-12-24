// Components whose props change while a question is open (scripts/harness, built here): what they emit afterwards must
// follow the props as they are now. node --test scripts/*.test.mjs
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'vite';
import vue from '@vitejs/plugin-vue';
import tailwindcss from '@tailwindcss/vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { chromeSkip, launch } from '../testing/chrome.mjs';

const HARNESS = join(dirname(fileURLToPath(import.meta.url)), 'harness');
const skip = chromeSkip();
const chrome = !skip;

let out, browser, page;
before(async () => {
  if (!chrome) return;
  out = mkdtempSync(join(tmpdir(), 'oui-harness-'));
  await build({ root: HARNESS, configFile: false, logLevel: 'silent', plugins: [tailwindcss(), vue(), viteSingleFile()],
    define: { __VUE_OPTIONS_API__: false, __VUE_PROD_DEVTOOLS__: false }, build: { outDir: out, emptyOutDir: true } });
  browser = await launch();
});
after(async () => { await browser?.close(); if (out) rmSync(out, { recursive: true, force: true }); });

const ev = s => page.evaluate(s);
const tick = (ms = 50) => new Promise(r => setTimeout(r, ms));
async function until(expr, ms = 5000) {
  const end = Date.now() + ms;
  while (!(await ev(`!!(${expr})`))) { if (Date.now() > end) throw new Error('timed out: ' + expr); await tick(); }
}
async function mount(name, props, events, slots = {}, copies = 1) {
  page = await browser.newPage();
  await page.goto(pathToFileURL(join(out, 'index.html')).href);
  await ev(`window.mount(${JSON.stringify(name)}, ${props}, ${JSON.stringify(events)}, ${JSON.stringify(slots)}, ${copies})`);
  await tick();
}
const emitted = name => ev(`window.emitted.filter(e => e[0] === ${JSON.stringify(name)}).map(e => e[1])`);
const click = sel => ev(`document.querySelector(${JSON.stringify(sel)}).click()`);

test('OuiSetpoint: a row disabled while validate is pending sends nothing', { skip }, async () => {
  for (const change of ['props.disabled = true', 'props.invalid = true', 'props.draft = 70', '']) {
    await mount('OuiSetpoint', `{ label: 'Bed', unit: '°C', setLabel: 'Set', offLabel: 'Off', targetLabel: 'Target', offText: 'off',
      inputLabel: 'Bed target', name: 'bed', draft: 60, validate: () => new Promise(r => { window.answer = r; }) }`, ['set', 'update:draft']);
    await click('[data-set="bed"]');
    await until('window.answer');
    await ev(change ? `window.props.${change.slice(6)}` : '0');
    await ev('window.answer(true)');
    await tick();
    assert.deepEqual(await emitted('set'), change ? [] : [[60]], change || 'nothing changed');
    await page.close();
  }
});

test('OuiDashboard: choosing another layout while editing and saving keeps that layout', { skip }, async () => {
  const items = id => `[{ id: '${id}', x: 0, y: 0, w: 6, h: 2 }]`;
  await mount('OuiDashboard', `{ widgets: ['a', 'b'].map(id => ({ id, title: id, w: 6, h: 2, component: window.Widget })),
    defaults: { name: 'A', items: ${items('a')} },
    modelValue: { v: 1, active: 0, layouts: [{ name: 'A', items: ${items('a')} }, { name: 'B', items: ${items('b')} }] } }`, ['update:modelValue']);
  await click('[data-test="dash-edit"]');
  await tick();
  await ev(`window.props.modelValue = { ...window.props.modelValue, active: 1 }`);   // what choosing B in the Select stores
  await tick();
  await click('[data-test="dash-save"]');
  const saved = (await emitted('update:modelValue')).pop()[0];
  assert.deepEqual(saved.layouts.map(l => [l.name, l.items.map(i => i.id)]), [['A', ['a']], ['B', ['b']]]);
});

const FILE_LABELS = `{ folders: 'Folders', files: 'Files', name: 'Name', size: 'Size', modified: 'Changed', selectAll: 'All', select: n => n,
  items: c => c + ' files', selected: c => c + ' selected', clear: 'Clear', moveTo: 'Move to', remove: 'Delete', removeTitle: c => 'Delete ' + c + '?',
  removeText: 'Gone.', andMore: c => '+' + c, cancel: 'Keep', empty: 'Empty', loading: 'Loading', nothingSelected: 'None' }`;

test('OuiFileBrowser: a delete question asked before a print started sends nothing', { skip }, async () => {
  await mount('OuiFileBrowser', `{ files: [{ id: 'f1', name: 'cube.gcode', size: 10, modified: 0 }], selected: ['f1'], labels: ${FILE_LABELS} }`,
    ['delete', 'update:selected']);
  await ev(`[...document.querySelectorAll('button')].find(b => b.textContent.trim() === 'Delete').click()`);
  await until(`document.querySelector('[data-dlg="confirm"]')`);
  await ev('window.props.readonly = true');
  await tick();
  await ev(`document.querySelector('[data-dlg="confirm"]')?.click()`);
  await tick();
  assert.deepEqual(await emitted('delete'), []);
});

// Codex review round 3: a rename or new folder begun before a print started, and a folder drag under way then, send nothing.
test('OuiFileBrowser: a rename, a new folder or a folder drag begun before a print started sends nothing', { skip }, async () => {
  const folders = `[{ id: 'r', name: 'Root' }, { id: 'a', name: 'A', parent: 'r' }, { id: 'b', name: 'B', parent: 'r' }]`;
  const base = `{ files: [{ id: 'f1', name: 'cube.gcode', size: 10, modified: 0 }], folders: ${folders}, folder: 'r', selected: [],
    renamable: true, creatable: true, foldersMovable: true, labels: ${FILE_LABELS} }`;
  const events = ['rename', 'create-folder', 'move-folder', 'update:selected', 'update:folder'];
  for (const start of [`window.component.rename('f1')`, `window.component.rename('a')`, `window.component.newFolder('r')`]) {
    await mount('OuiFileBrowser', base, events);
    await ev(start);
    await until(`document.querySelector('[data-files-newname]')`);
    await ev(`(i => { i.value = 'other'; i.dispatchEvent(new Event('input')); })(document.querySelector('[data-files-newname]'))`);
    await ev('window.props.readonly = true');
    await tick();
    await ev(`document.querySelector('[data-files-newname]')?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))`);
    await tick();
    assert.deepEqual([...await emitted('rename'), ...await emitted('create-folder')], [], start);
    await page.close();
  }
  await mount('OuiFileBrowser', base, events);
  const at = id => ev(`(r => ({ x: r.left + r.width / 2, y: r.top + r.height / 2 }))(document.querySelector('[data-folder="${id}"]').getBoundingClientRect())`);
  const from = await at('a'); const to = await at('b');
  const ptr = (type, p, target = 'window') => ev(`${target === 'window' ? 'window' : `document.querySelector('[data-folder="${target}"]')`}.dispatchEvent(new PointerEvent('${type}',
    { bubbles: true, isPrimary: true, pointerId: 1, button: 0, buttons: ${type === 'pointerup' ? 0 : 1}, clientX: ${p.x}, clientY: ${p.y} }))`);
  await ptr('pointerdown', from, 'a');
  await ptr('pointermove', { x: from.x + 20, y: from.y + 20 });
  await ptr('pointermove', to);
  await ev('window.props.readonly = true');
  await tick();
  await ptr('pointerup', to);
  await tick();
  assert.deepEqual(await emitted('move-folder'), []);
});

// Review round 4: a folder that is read only or locked cannot be moved, also through moveFolder() or a dialog opened before.
test('OuiFileBrowser: a read-only or locked folder is not moved', { skip }, async () => {
  const folders = ro => `[{ id: 'r', name: 'Root' }, { id: 'a', name: 'A', parent: 'r'${ro ? ', readonly: true' : ''} }, { id: 'b', name: 'B', parent: 'r' }]`;
  const base = ro => `{ files: [], folders: ${folders(ro)}, folder: 'r', selected: [], foldersMovable: true, labels: ${FILE_LABELS} }`;
  await mount('OuiFileBrowser', base(true), ['move-folder']);
  await ev(`window.component.moveFolder('a')`);
  await tick();
  assert.equal(await ev(`!!document.querySelector('[data-files-moveto]')`), false);
  await page.close();
  await mount('OuiFileBrowser', base(false), ['move-folder']);
  await ev(`window.component.moveFolder('a')`);
  await until(`document.querySelector('[data-files-moveto]')`);
  await click('[data-files-moveto]');
  await until(`document.querySelector('[role="option"]')`);
  await ev(`[...document.querySelectorAll('[role="option"]')].find(o => o.textContent.includes('B')).click()`);
  await tick();
  assert.equal(await ev(`!!document.querySelector('[data-dlg="confirm"]')`), true);
  await ev(`window.props.folders = window.props.folders.map(f => (f.id === 'a' ? { ...f, locked: true } : f))`);
  await until(`!document.querySelector('[data-files-moveto]')`);   // the question goes
  await ev(`document.querySelector('[data-dlg="confirm"]')?.click()`);
  await tick();
  assert.deepEqual(await emitted('move-folder'), []);
});

// Review round 4: leaving edit mode, or the layout changing, mid-drag ends the drag (no window listeners, no moved card).
test('OuiDashboard: a drag under way ends when editing stops or the layout changes', { skip }, async () => {
  const items = ids => `[${ids.map((id, n) => `{ id: '${id}', x: ${n * 6}, y: 0, w: 6, h: 2 }`).join(', ')}]`;
  for (const stop of ['window.component.cancel()', `window.props.modelValue = { v: 1, active: 0, layouts: [{ name: 'A', items: ${items(['b'])} }] }`]) {
    await mount('OuiDashboard', `{ widgets: ['a', 'b'].map(id => ({ id, title: id, w: 6, h: 2, component: window.Widget })),
      defaults: { name: 'A', items: ${items(['a', 'b'])} }, modelValue: { v: 1, active: 0, layouts: [{ name: 'A', items: ${items(['a', 'b'])} }] } }`, ['update:modelValue']);
    await click('[data-test="dash-edit"]');
    await until(`document.querySelector('[data-frame="a"]')`);
    const at = await ev(`(r => ({ x: r.left + 20, y: r.top + 20 }))(document.querySelector('[data-frame="a"]').getBoundingClientRect())`);
    const ptr = (type, target, p) => ev(`${target}.dispatchEvent(new PointerEvent('${type}', { bubbles: true, isPrimary: true, pointerId: 1, button: 0,
      buttons: 1, clientX: ${p.x}, clientY: ${p.y} }))`);
    await ptr('pointerdown', `document.querySelector('[data-frame="a"]')`, at);
    await ptr('pointermove', 'window', { x: at.x + 40, y: at.y + 40 });
    await tick();
    assert.equal(await ev(`!!document.querySelector('[data-dragged]')`), true);
    await ev(`window.onerror = (m) => { window.errors = (window.errors || []).concat(String(m)); }`);
    await ev(stop);
    await tick();
    await ptr('pointermove', 'window', { x: at.x + 80, y: at.y + 80 });
    await tick();
    assert.equal(await ev(`!!document.querySelector('[data-dragged]')`), false, stop);
    assert.deepEqual(await ev('window.errors || []'), [], stop);
    await page.close();
  }
});

test('OuiSpoolPick: a spool taken off the list leaves the open dialog and cannot be picked', { skip }, async () => {
  const spool = id => `{ id: ${id}, name: 'PLA ${id}', colour: '#112233', remaining: ${id * 100}, initial: 1000 }`;
  await mount('OuiSpoolPick', `{ spools: [${spool(1)}, ${spool(2)}], labels: { label: 'Spool', spools: '{n} spools', noColour: 'None',
    choose: 'Choose', unknown: '?', empty: 'Empty' } }`, ['pick']);
  await click('[data-colour="#112233"]');
  await until(`document.querySelector('[data-spool="2"]')`);
  await ev(`window.props.spools = window.props.spools.filter(s => s.id !== 2)`);
  await tick();
  assert.equal(await ev(`!!document.querySelector('[data-spool="2"]')`), false);
  await click('[data-spool="1"]');
  await until(`window.emitted.length`);
  assert.deepEqual((await emitted('pick')).map(a => a[0]), [1]);
});

// Review round 5: Off pressed while a Set is being validated drops that Set, so it cannot turn the heater back on.
test('OuiSetpoint: Off pressed while validate is pending drops the Set', { skip }, async () => {
  await mount('OuiSetpoint', `{ label: 'Bed', unit: '°C', setLabel: 'Set', offLabel: 'Off', targetLabel: 'Target', offText: 'off',
    inputLabel: 'Bed target', name: 'bed', draft: 60, target: 50, validate: () => new Promise(r => { window.answer = r; }) }`, ['set', 'off']);
  await click('[data-set="bed"]');
  await until('window.answer');
  await click('[data-off="bed"]');
  await ev('window.answer(true)');
  await tick();
  assert.deepEqual(await emitted('set'), []);
  assert.equal((await emitted('off')).length, 1);
  await ev('window.answer = null');
  await click('[data-set="bed"]');   // a later Set still goes
  await until('window.answer');
  await ev('window.answer(true)');
  await tick();
  assert.deepEqual(await emitted('set'), [[60]]);
});

// Review round 5: a file only looked at (plain click) is not ticked, so ticking or shift-ticking another leaves it out.
test('OuiFileBrowser: ticking after looking at a file selects only what was ticked', { skip }, async () => {
  const files = ['a', 'b', 'c', 'd'].map(id => `{ id: '${id}', name: '${id}.gcode', size: 1, modified: 0 }`).join(', ');
  const box = id => `document.querySelector('[data-file="${id}"] input[type="checkbox"]')`;
  for (const [how, want] of [['tick', ['b']], ['shift', ['b', 'c', 'd']]]) {
    await mount('OuiFileBrowser', `{ files: [${files}], selected: [], labels: ${FILE_LABELS} }`, ['update:selected']);
    await click('[data-file="a"]');
    await until(`window.props.selected.join() === 'a'`);
    if (how === 'tick') await ev(`${box('b')}.click()`);
    else {
      await ev(`document.querySelector('[data-file="a"]').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }))`);
      await tick();
      await ev(`${box('d')}.dispatchEvent(new MouseEvent('click', { bubbles: true, shiftKey: true }))`);
    }
    await tick();
    assert.deepEqual(await ev('[...window.props.selected].sort()'), want, how);
    await page.close();
  }
});

// Review round 6: while a folder is read the rows on hand are not its files, so neither the header box nor Cmd/Ctrl-A selects them.
test('OuiFileBrowser: nothing can be selected while the list is loading', { skip }, async () => {
  const files = ['a', 'b'].map(id => `{ id: '${id}', name: '${id}.gcode', size: 1, modified: 0 }`).join(', ');
  await mount('OuiFileBrowser', `{ files: [${files}], selected: [], loading: true, labels: ${FILE_LABELS} }`, ['update:selected', 'delete']);
  assert.equal(await ev(`document.querySelector('.oui-files-table thead input[type="checkbox"]').disabled`), true);
  await ev(`document.querySelector('.oui-files-table thead input[type="checkbox"]').click()`);
  await ev(`document.querySelector('.oui-files-table').dispatchEvent(new KeyboardEvent('keydown', { key: 'a', ctrlKey: true, bubbles: true }))`);
  await tick();
  assert.deepEqual(await emitted('update:selected'), []);
  // Loaded: the same key selects (so the test above is not passing by accident).
  await ev(`window.props.loading = false`);
  await tick();
  await ev(`document.querySelector('.oui-files-table').dispatchEvent(new KeyboardEvent('keydown', { key: 'a', ctrlKey: true, bubbles: true }))`);
  await until(`window.props.selected.length === 2`);
  // A page that opens another folder itself: the selection, and a delete question about it, go with the old folder.
  await ev(`[...document.querySelectorAll('button')].find(b => b.textContent.trim() === 'Delete').click()`);
  await until(`document.querySelector('[data-dlg="confirm"]')`);
  await ev(`window.props.folder = 'other'`);
  await until(`window.props.selected.length === 0 && !document.querySelector('[data-dlg="confirm"]')`);
  assert.deepEqual(await emitted('delete'), []);
  await page.close();
});

// Review round 5: a widget the page stops offering during an edit with changes leaves the draft instead of breaking it.
test('OuiDashboard: a widget dropped from widgets during a changed edit leaves the draft', { skip }, async () => {
  const items = ids => `[${ids.map((id, n) => `{ id: '${id}', x: ${n * 6}, y: 0, w: 6, h: 2 }`).join(', ')}]`;
  await mount('OuiDashboard', `{ widgets: ['a', 'b', 'c'].map(id => ({ id, title: id, w: 6, h: 2, component: window.Widget })),
    defaults: { name: 'A', items: ${items(['a', 'b', 'c'])} }, modelValue: { v: 1, active: 0, layouts: [{ name: 'A', items: ${items(['a', 'b', 'c'])} }] } }`, ['update:modelValue']);
  await ev(`window.onerror = (m) => { window.errors = (window.errors || []).concat(String(m)); }`);
  await ev(`window.addEventListener('unhandledrejection', e => { window.errors = (window.errors || []).concat(String(e.reason)); })`);
  await click('[data-test="dash-edit"]');
  await until(`document.querySelector('[data-remove="a"]')`);
  await click('[data-remove="a"]');   // the draft now differs from the stored layout
  await tick();
  await ev(`window.props.widgets = window.props.widgets.filter(w => w.id !== 'c')`);
  await tick();
  assert.deepEqual(await ev('window.errors || []'), []);
  assert.deepEqual(await ev(`[...document.querySelectorAll('[data-widget]')].map(e => e.dataset.widget)`), ['b']);
  await click('[data-test="dash-save"]');
  assert.deepEqual((await emitted('update:modelValue')).pop()[0].layouts[0].items.map(i => i.id), ['b']);
});

// ---- Review 2026-12-13 (FND-xxx) ----------------------------------------------------------------------------------

test('OuiFileBrowser: a plain reload of the same folder keeps an open rename and an open delete question (FND-007)', { skip }, async () => {
  const files = `[{ id: 'f1', name: 'cube.gcode', size: 10, modified: 0 }, { id: 'f2', name: 'boat.gcode', size: 10, modified: 0 }]`;
  await mount('OuiFileBrowser', `{ files: ${files}, selected: [], renamable: true, labels: ${FILE_LABELS} }`, ['rename', 'delete', 'update:selected']);
  await ev(`window.component.rename('f1')`);
  await until(`document.querySelector('[data-files-newname]')`);
  await ev(`(i => { i.value = 'cube-2.gcode'; i.dispatchEvent(new Event('input')); })(document.querySelector('[data-files-newname]'))`);
  await ev('window.props.loading = true'); await tick();
  await ev(`window.props.files = window.props.files.map(f => ({ ...f }))`);
  await ev('window.props.loading = false'); await tick();
  assert.equal(await ev(`document.querySelector('[data-files-newname]')?.value`), 'cube-2.gcode');
  await ev(`document.querySelector('[data-files-newname]').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))`);
  await tick();
  assert.deepEqual((await emitted('rename')).map(([p]) => [p.id, p.name]), [['f1', 'cube-2.gcode']]);
  await page.close();
  // The file being renamed is gone from the new list: the field goes.
  await mount('OuiFileBrowser', `{ files: ${files}, selected: [], renamable: true, labels: ${FILE_LABELS} }`, ['rename']);
  await ev(`window.component.rename('f1')`);
  await until(`document.querySelector('[data-files-newname]')`);
  await ev('window.props.loading = true'); await tick();
  await ev(`window.props.files = window.props.files.filter(f => f.id !== 'f1')`);
  await ev('window.props.loading = false'); await tick();
  assert.equal(await ev(`!!document.querySelector('[data-files-newname]')`), false);
  await page.close();
  // A delete question survives a reload that keeps its file.
  await mount('OuiFileBrowser', `{ files: ${files}, selected: ['f2'], labels: ${FILE_LABELS} }`, ['delete', 'update:selected']);
  await ev(`[...document.querySelectorAll('button')].find(b => b.textContent.trim() === 'Delete').click()`);
  await until(`document.querySelector('[data-dlg="confirm"]')`);
  await ev('window.props.loading = true'); await tick();
  await ev('window.props.loading = false'); await tick();
  await ev(`document.querySelector('[data-dlg="confirm"]')?.click()`);
  await tick();
  assert.deepEqual(await emitted('delete'), [[['f2']]]);
  await page.close();
});

async function contextMenu(selector) {
  await ev(`document.querySelector(${JSON.stringify(selector)}).dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }))`);
  await until(`document.querySelector('[role="menuitem"]')`);
}

test('OuiFileBrowser: file actions cannot outlive their selection, folder or permissions', { skip }, async () => {
  for (const change of [
    'props.files = props.files.slice(1)', 'props.files[0].name = "other.gcode"', 'props.files[0].modified++',
    'props.folder = "another"', 'props.selected = ["b"]', 'props.readonly = true', 'props.loading = true',
  ]) {
    await mount('OuiFileBrowser', `{ files: [{ id:'a', name:'a.gcode', modified:0 }, { id:'b', name:'b.gcode' }],
      selected: ['a', 'b'], labels: ${FILE_LABELS}, fileMenu: ids => [{ label:'Print', id:'print', run:() => { window.printed = ids; } }] }`,
      ['delete', 'update:selected']);
    try {
      await contextMenu('[data-file="a"]');
      await ev(change);
      await tick();
      assert.equal(await ev(`!!document.querySelector('[role="menu"]')`), false, change);
      await ev(`document.querySelector('[data-menu="delete"]')?.click()`);
      await tick();
      await ev(`document.querySelector('[data-dlg="confirm"]')?.click()`);
      assert.deepEqual(await emitted('delete'), [], change);
    } finally { await page.close(); }
  }
});

test('OuiFileBrowser: a thumbnail can arrive without dismissing a valid action, a replacement file cannot', { skip }, async () => {
  await mount('OuiFileBrowser', `{ files: [{ id:'a', name:'a.gcode', size:1 }], selected: [], labels: ${FILE_LABELS},
    fileMenu: ids => [{ label:'Print', id:'print', run:() => { window.printed = ids; } }] }`, ['update:selected']);
  try {
    await contextMenu('[data-file="a"]');
    await ev(`props.files = [{ ...props.files[0], thumb:'data:,' }]`);
    await tick();
    await click('[data-menu="print"]');
    assert.deepEqual(await ev('window.printed'), ['a']);
    await contextMenu('[data-file="a"]');
    await ev('window.printed = null; props.files = [{ ...props.files[0], size: 2 }]');
    await tick();
    await ev(`document.querySelector('[data-menu="print"]')?.click()`);
    assert.equal(await ev('window.printed'), null);
  } finally { await page.close(); }
});

test('OuiFileBrowser: a locked or removed folder loses its context menu', { skip }, async () => {
  for (const change of ['props.folders[0].locked = true', 'props.folders = []']) {
    await mount('OuiFileBrowser', `{ files: [], selected: [], folders: [{id:'r', name:'Root'}], folder:'r', labels:${FILE_LABELS},
      folderMenu: () => [{ label:'Copy', id:'copy', run:() => { window.copied = true; } }] }`, []);
    try {
      await contextMenu('[data-folder="r"]');
      await ev(change);
      await tick();
      await ev(`document.querySelector('[data-menu="copy"]')?.click()`);
      assert.equal(await ev('!!window.copied'), false, change);
    } finally { await page.close(); }
  }
});

test('OuiMenu: long labels fit a short window and the last item is reachable', { skip }, async () => {
  await mount('OuiFileBrowser', `{ files: [{id:'a', name:'a.gcode'}], selected:['a'], labels:${FILE_LABELS},
    fileMenu: () => Array.from({length:7}, (_,i) => ({id:'item'+i, label:i ? 'Save the selected recording to your computer' : 'x'.repeat(60), run:()=>{}})) }`,
    ['update:selected']);
  try {
    await page.size(1280, 720, 1);
    await ev(`document.querySelector('[data-file="a"]').dispatchEvent(new MouseEvent('contextmenu', { bubbles:true, cancelable:true, clientX:1170, clientY:660 }))`);
    await until(`document.activeElement?.dataset.menu === 'item0'`);
    await page.size(280, 180, 1);
    await until(`document.querySelector('.oui-menu')?.getBoundingClientRect().right <= innerWidth`);
    const key = key => ev(`document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key:'${key}', bubbles:true }))`);
    await key('End');
    await until(`document.activeElement?.dataset.menu === 'delete'`);
    const fits = await ev(`(() => {
      const m = document.querySelector('.oui-menu'), b = m.getBoundingClientRect(), last = document.activeElement.getBoundingClientRect();
      return b.left >= 0 && b.top >= 0 && b.right <= innerWidth && b.bottom <= innerHeight && m.scrollWidth <= m.clientWidth
        && last.top >= b.top && last.bottom <= b.bottom && m.scrollTop > 0;
    })()`);
    assert.ok(fits);
    await key('ArrowDown');
    assert.equal(await ev('document.activeElement.dataset.menu'), 'item0');
    await key('Escape');
    assert.equal(await ev('document.activeElement.dataset.file'), 'a');
  } finally { await page.close(); }
});

test('OuiDashboard: Remove layout moves focus into its question and back to the menu after (FND-008, FND-028)', { skip }, async () => {
  const items = id => `[{ id: '${id}', x: 0, y: 0, w: 6, h: 2 }]`;
  await mount('OuiDashboard', `{ widgets: ['a', 'b'].map(id => ({ id, title: id, w: 6, h: 2, component: window.Widget })),
    defaults: { name: 'A', items: ${items('a')} },
    modelValue: { v: 1, active: 0, layouts: [{ name: 'A', items: ${items('a')} }, { name: 'B', items: ${items('b')} }] } }`, ['update:modelValue']);
  await click('[data-test="dash-edit"]');
  await tick();
  await click('[data-test="dash-menu"]');
  await until(`document.querySelector('[data-menu="dash-delete"]')`);
  await click('[data-menu="dash-delete"]');
  await until(`document.querySelector('[role="alertdialog"]')`);
  await tick();
  assert.equal(await ev(`document.querySelector('[role="alertdialog"]').contains(document.activeElement)`), true, 'focus in the question');
  assert.equal(await ev(`document.activeElement.textContent.trim()`), 'Keep it');
  await ev('document.activeElement.click()');
  await tick();
  assert.equal(await ev(`document.activeElement?.dataset.test`), 'dash-menu');
  // FND-028: the question open while another window leaves one layout: it closes instead of throwing.
  await click('[data-test="dash-menu"]');
  await until(`document.querySelector('[data-menu="dash-delete"]')`);
  await click('[data-menu="dash-delete"]');
  await until(`document.querySelector('[role="alertdialog"]')`);
  await ev(`window.props.modelValue = { v: 1, active: 0, layouts: [{ name: 'A', items: ${items('a')} }] }`);
  await tick();
  assert.equal(await ev(`!!document.querySelector('[role="alertdialog"]')`), false);
  await page.close();
});

test('OuiSlot / OuiLevel: the level bar is named or hidden, never an unnamed meter (FND-009)', { skip }, async () => {
  await mount('OuiLevel', `{ fraction: 0.5 }`, []);
  assert.equal(await ev(`document.querySelector('.oui-level').getAttribute('aria-hidden')`), 'true');
  assert.equal(await ev(`document.querySelector('.oui-level').getAttribute('role')`), null);
  await ev(`window.props.label = 'Left'`); await tick();
  assert.deepEqual(await ev(`(l => [l.getAttribute('role'), l.getAttribute('aria-label'), l.getAttribute('aria-hidden')])(document.querySelector('.oui-level'))`), ['meter', 'Left', null]);
  await page.close();
  await mount('OuiSlot', `{ label: 'T1', name: 'PLA', material: 'PLA', remaining: 500, initial: 1000, unit: 'g', emptyLabel: 'Empty' }`, []);
  assert.equal(await ev(`document.querySelectorAll('[role="meter"]:not([aria-label]), [role="meter"][aria-label=""]').length`), 0);
  await page.close();
});

test('OuiPresetMatch: Escape and leaving close the list, focus moves in and back (FND-019)', { skip }, async () => {
  await mount('OuiPresetMatch', `{ name: 'Generic PLA', candidates: [{ name: 'Generic PLA' }, { name: 'Generic PETG' }], labels: { change: 'Change', none: 'None' } }`, ['pick']);
  assert.equal(await ev(`document.querySelector('.oui-match-change').hasAttribute('aria-controls')`), false);
  await click('.oui-match-change');
  await tick();
  assert.equal(await ev(`document.activeElement.classList.contains('oui-match-option')`), true, 'focus on the first candidate');
  const controls = await ev(`document.querySelector('.oui-match-change').getAttribute('aria-controls')`);
  assert.equal(await ev(`!!document.getElementById(${JSON.stringify(controls)})`), true);
  await ev(`document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))`);
  await tick();
  assert.equal(await ev(`!!document.querySelector('.oui-match-list')`), false);
  assert.equal(await ev(`document.activeElement.classList.contains('oui-match-change')`), true, 'focus back on Change');
  await click('.oui-match-change');
  await tick();
  await ev(`(b => { document.body.appendChild(b); b.focus(); })(Object.assign(document.createElement('button'), { textContent: 'elsewhere' }))`);
  await tick();
  assert.equal(await ev(`!!document.querySelector('.oui-match-list')`), false, 'focus left: closed');
  // WKWebView: pressing a candidate blurs to nothing before the click; the pick still lands. A press outside closes.
  await click('.oui-match-change');
  await tick();
  await ev(`document.activeElement.blur()`);
  await tick();
  await ev(`document.querySelectorAll('.oui-match-option')[1].click()`);
  assert.deepEqual(await emitted('pick'), [['Generic PETG']]);
  await click('.oui-match-change');
  await tick();
  await ev(`document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))`);
  await tick();
  assert.equal(await ev(`!!document.querySelector('.oui-match-list')`), false, 'pressed outside: closed');
  await page.close();
});

test('two instances on one page get distinct ids (FND-020); OuiSettings orientation follows its layout (FND-022)', { skip }, async () => {
  const sections = `[{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }]`;
  await mount('OuiSettings', `{ sections: ${sections}, navLabel: 'Settings' }`, [], {}, 2);
  await tick(150);
  const ids = await ev(`[...document.querySelectorAll('[id]')].map(e => e.id)`);
  assert.equal(new Set(ids).size, ids.length, 'duplicate ids: ' + ids.join());
  const refs = await ev(`[...document.querySelectorAll('[aria-controls],[aria-labelledby]')].flatMap(e => [e.getAttribute('aria-controls'), e.getAttribute('aria-labelledby')]).filter(Boolean)`);
  for (const id of refs) assert.equal(await ev(`!!document.getElementById(${JSON.stringify(id)})`), true, id);
  await ev(`document.body.style.width = '1100px'`);
  await tick(200);
  assert.equal(await ev(`document.querySelector('[role="tablist"]').getAttribute('aria-orientation')`), 'vertical');
  for (const [name, props, start] of [['OuiFileBrowser', `{ files: [{ id: 'f1', name: 'a.gcode', size: 1, modified: 0 }, { id: 'f2', name: 'b.gcode', size: 1, modified: 0 }], selected: [], renamable: true, labels: ${FILE_LABELS} }`,
    `(i => { i.value = 'b.gcode'; i.dispatchEvent(new Event('input')); i.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); })`]]) {
    const other = await browser.newPage();
    await other.goto(pathToFileURL(join(out, 'index.html')).href);
    await other.evaluate(`window.mount(${JSON.stringify(name)}, ${props}, [], {}, 2)`);
    await other.evaluate(`window.component.rename('f1')`);
    await other.evaluate(`new Promise(r => setTimeout(r, 100))`);
    await other.evaluate(`${start}(document.querySelector('[data-files-newname]'))`);
    await other.evaluate(`new Promise(r => setTimeout(r, 100))`);
    const described = await other.evaluate(`document.querySelector('[data-files-newname]').getAttribute('aria-describedby')`);
    assert.ok(described && described !== 'oui-files-nameerror', name + ' ' + described);
    assert.equal(await other.evaluate(`document.querySelectorAll('[id=' + JSON.stringify(${JSON.stringify(described)}) + ']').length`), 1);
    await other.close();
  }
  await ev(`document.body.style.width = '600px'`);
  await tick(200);
  assert.equal(await ev(`document.querySelector('[role="tablist"]').getAttribute('aria-orientation')`), 'horizontal');
  await page.close();
});

test('OuiPrinterList and OuiCompanions put a name with $ signs in as it is (FND-021)', { skip }, async () => {
  await mount('OuiPrinterList', `{ printers: [{ id: 'p', name: "$& $' $$", address: '192.0.2.10' }] }`, ['remove']);
  await click('[data-test="printer-remove"]');
  await until(`document.querySelector('[role="dialog"], [role="alertdialog"]')`);
  assert.match(await ev(`document.querySelector('[role="dialog"], [role="alertdialog"]').textContent`), /\$& \$' \$\$/);
  await page.close();
  await mount('OuiCompanions', `{ rows: [{ id: 'x', name: '$&', state: 'running', open: 'tab' }], labels: { open: 'Open', get: 'Get', tab: 'Open the {name} tab.', states: {} } }`, []);
  assert.match(await ev(`document.body.textContent`), /Open the \$& tab\./);
  await page.close();
});

test('OuiPanel: no empty heading when it has only actions (FND-029)', { skip }, async () => {
  await mount('OuiPanel', `{}`, [], { actions: 'Refresh' });
  assert.equal(await ev(`!!document.querySelector('.oui-panel-head')`), true);
  assert.equal(await ev(`document.querySelectorAll('h2').length`), 0);
  await page.close();
  await mount('OuiPanel', `{ title: 'Camera' }`, [], { actions: 'Refresh' });
  assert.equal(await ev(`document.querySelector('h2').textContent`), 'Camera');
  await page.close();
});

test('Password: the eye is named by what it does, in the page language, and the name follows it', { skip }, async () => {
  await mount('Password', `{ modelValue: 'secret', toggleMask: true, placeholder: 'Access code' }`, ['update:modelValue']);
  const eye = `document.querySelector('.oui-password-eye')`;
  assert.deepEqual(await ev(`[${eye}.getAttribute('aria-label'), document.querySelector('input').type]`), ['Show password', 'password']);
  await click('.oui-password-eye');
  await tick();
  assert.deepEqual(await ev(`[${eye}.getAttribute('aria-label'), document.querySelector('input').type]`), ['Hide password', 'text']);
  await page.close();
});

test('Select clear and MultiSelect select-all carry action names, not Close or Row Selected', { skip }, async () => {
  await mount('Select', `{ options: ['A', 'B'], modelValue: 'A', showClear: true, ariaLabel: 'Letter' }`, ['update:modelValue']);
  assert.equal(await ev(`document.querySelector('.oui-select-clear').getAttribute('aria-label')`), 'Clear');
  await page.close();
  await mount('MultiSelect', `{ options: ['A', 'B'], modelValue: [], showToggleAll: true, ariaLabel: 'Letters' }`, ['update:modelValue']);
  await click('.oui-multiselect');
  await until(`document.querySelector('.oui-multiselect-all input')`);
  const all = `document.querySelector('.oui-multiselect-all input')`;
  assert.equal(await ev(`${all}.getAttribute('aria-label')`), 'Select all');
  await click('.oui-multiselect-all input');
  await until(`${all}.getAttribute('aria-label') === 'Unselect all'`);
  assert.deepEqual(await emitted('update:modelValue'), [[['A', 'B']]]);
  await page.close();
});

test('Message: only error and warn are assertive alerts; an info or success one does not flag its settings page', { skip }, async () => {
  await mount('SettingsMessage', `{ severity: 'info' }`, []);
  const read = `[document.querySelector('.oui-message').getAttribute('role'), document.querySelector('.oui-message').getAttribute('aria-live'),
    !!document.querySelector('.oui-settings-flag'), document.querySelector('.oui-settings-link[data-section="a"]').getAttribute('aria-label')]`;
  await tick(150);
  assert.deepEqual(await ev(read), ['status', 'polite', false, null]);
  for (const [severity, want] of [['success', ['status', 'polite', false, null]], ['error', ['alert', 'assertive', true, 'A, has an error']],
    ['warn', ['alert', 'assertive', true, 'A, has an error']], ['info', ['status', 'polite', false, null]]]) {
    await ev(`window.props.severity = '${severity}'`);
    await tick(150);
    assert.deepEqual(await ev(read), want, severity);
  }
  await page.close();
});

test('Dialog: a press on its own mask closes it with update:visible and hide, as Escape does', { skip }, async () => {
  await mount('Dialog', `{ visible: true, header: 'Mask', dismissableMask: true }`, ['update:visible', 'hide']);
  await until(`document.querySelector('.oui-dialog-mask')`);
  await tick(300);
  for (const type of ['mousePressed', 'mouseReleased']) await page.call('Input.dispatchMouseEvent', { type, x: 4, y: 4, button: 'left', buttons: type === 'mousePressed' ? 1 : 0, clickCount: 1 });
  await until(`window.emitted.some(e => e[0] === 'hide')`);
  assert.deepEqual(await emitted('update:visible'), [[false]]);
  assert.deepEqual(await emitted('hide'), [[]]);
  await page.close();
});
