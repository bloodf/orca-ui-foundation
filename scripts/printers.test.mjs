// OuiPrinterSelect / OuiPrinterList (src/components/printers.ts and the two SFCs): node --test scripts/*.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parse, compileScript, compileTemplate } from '@vue/compiler-sfc';
import { OUI_PRINTER_LABELS, cleanName, hasChoice } from '../src/components/printers.ts';

test('a printer choice needs two printers or more', () => {
  assert.equal(hasChoice(undefined), false);
  assert.equal(hasChoice(null), false);
  assert.equal(hasChoice([]), false);
  assert.equal(hasChoice([{ id: 'a', name: 'A' }]), false);
  assert.equal(hasChoice([{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }]), true);
});

test('a typed name is saved without extra space', () => {
  assert.equal(cleanName('  Bench   U1 \n'), 'Bench U1');
  assert.equal(cleanName('   '), '');
});

test('English defaults: Kobra wording, every label set, {name} in the remove question', () => {
  assert.equal(OUI_PRINTER_LABELS.inUse, 'In use');
  assert.equal(OUI_PRINTER_LABELS.address, 'Printer address');
  assert.match(OUI_PRINTER_LABELS.removeTitle, /\{name\}/);
  for (const [k, v] of Object.entries(OUI_PRINTER_LABELS)) assert.ok(v.trim(), `${k} is empty`);
});

function compile(file) {
  const source = readFileSync(new URL(`../src/components/${file}`, import.meta.url), 'utf8');
  const { descriptor, errors } = parse(source, { filename: file });
  assert.deepEqual(errors, []);
  const script = compileScript(descriptor, { id: file, inlineTemplate: true });
  const { code, errors: tplErrors } = compileTemplate({ source: descriptor.template.content, filename: file, id: file });
  assert.deepEqual(tplErrors, []);
  return { script: script.content, code };
}

test('OuiPrinterSelect compiles, renders only with a choice and keys options by id', () => {
  const { script } = compile('OuiPrinterSelect.vue');
  assert.match(script, /hasChoice\)\(__props\.printers\)/);
  assert.match(script, /"option-value": "id"/);
  assert.match(script, /emit\('update:modelValue', \$event\)/);
});

test('OuiPrinterList compiles with the hooks the plugins\' page tests use', () => {
  const { script, code } = compile('OuiPrinterList.vue');
  for (const hook of ['printers', 'printer-active', 'printer-use', 'printer-edit', 'printer-name', 'printer-remove',
    'printer-add', 'printer-address', 'printer-add-btn', 'printer-edit-form', 'printer-edit-address', 'printer-edit-save', 'printer-edit-cancel'])
    assert.ok(code.includes(`"data-test": "${hook}"`), `data-test="${hook}"`);
  for (const ev of ['use', 'rename', 'edit', 'remove', 'add']) assert.match(script, new RegExp(`emit\\('${ev}'`), ev);
  assert.match(code, /renderSlot\(_ctx\.\$slots, "fields"/, 'the #fields slot keeps its literal name');
  assert.match(code, /renderSlot\(_ctx\.\$slots, "after", \{\s*printer: p,\s*values:/, 'Edit passes the printer and its values to #after');
  assert.match(code, /renderSlot\(_ctx\.\$slots, "found"/, 'the #found slot keeps its literal name');
});

test('same-name printers: the detail (or address) tells them apart', async () => {
  const { choiceDetail, nameTaken } = await import('../src/components/printers.ts');
  const list = [{ id: 1, name: 'Kobra X', address: '192.0.2.10' }, { id: 2, name: 'kobra x ', detail: 'Garage' }, { id: 3, name: 'U1' }];
  assert.equal(choiceDetail(list[0]), '192.0.2.10'); assert.equal(choiceDetail(list[1]), 'Garage'); assert.equal(choiceDetail(list[2]), '');
  assert.equal(nameTaken(list, list[0]), true); assert.equal(nameTaken(list, list[2]), false);
});

test('OuiPrinterSelect never passes `loading` to PrimeVue Select (it swallows Tab: a keyboard trap)', () => {
  const src = readFileSync(new URL('../src/components/OuiPrinterSelect.vue', import.meta.url), 'utf8');
  assert.doesNotMatch(src.split('<template>')[1], /:loading=/);
  assert.match(src, /aria-busy/);
});

test('Add and Edit refuse the same things: empty, another printer\'s name or address; Add may leave the name to the page', async () => {
  const { printerProblem } = await import('../src/components/printers.ts');
  const list = [{ id: 'a', name: 'Bench Kobra', address: '192.0.2.10' }, { id: 'b', name: 'Garage', address: 'http://192.0.2.11/' }];
  assert.equal(printerProblem(list, { name: '', address: '192.0.2.12' }), undefined);
  assert.equal(printerProblem(list, { name: 'x', address: '  ' }), 'addressEmpty');
  assert.equal(printerProblem(list, { name: ' bench  kobra', address: '192.0.2.12' }), 'nameTaken');
  assert.equal(printerProblem(list, { name: 'New', address: '192.0.2.11' }), 'addressTaken');
  assert.equal(printerProblem(list, { id: 'a', name: '', address: '192.0.2.10' }), 'nameEmpty');
  assert.equal(printerProblem(list, { id: 'a', name: 'Bench Kobra', address: '192.0.2.10' }), undefined, 'its own name and address');
  assert.equal(printerProblem(list, { id: 'a', name: 'Garage', address: '192.0.2.10' }), 'nameTaken');
  assert.equal(printerProblem(list, { id: 'a', name: 'Bench', address: 'HTTP://192.0.2.11' }), 'addressTaken');
  // Two cloud printers read the same line: renaming either keeps its address and is allowed; taking the other's is not.
  const cloud = [{ id: 'c1', name: 'Kobra 1', address: 'Anycubic Cloud' }, { id: 'c2', name: 'Kobra 2', address: 'Anycubic Cloud' }, { id: 'l', name: 'LAN', address: '192.0.2.10' }];
  assert.equal(printerProblem(cloud, { id: 'c1', name: 'Kobra One', address: 'Anycubic Cloud' }), undefined);
  assert.equal(printerProblem(cloud, { id: 'l', name: 'LAN', address: 'Anycubic Cloud' }), 'addressTaken');
});
