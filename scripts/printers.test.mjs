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
  for (const hook of ['printers', 'printer-active', 'printer-use', 'printer-rename', 'printer-name', 'printer-remove',
    'printer-add', 'printer-address', 'printer-add-btn'])
    assert.ok(code.includes(`"data-test": "${hook}"`), `data-test="${hook}"`);
  for (const ev of ['use', 'rename', 'remove', 'add']) assert.match(script, new RegExp(`emit\\('${ev}'`), ev);
  assert.match(code, /renderSlot\(_ctx\.\$slots, "fields"/, 'the #fields slot keeps its literal name');
  assert.match(code, /renderSlot\(_ctx\.\$slots, "found"/, 'the #found slot keeps its literal name');
});
