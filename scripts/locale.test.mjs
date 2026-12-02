// The foundation's default texts (src/components/locale.ts): every language has every text, and tags read loosely.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { OUI_LOCALES, OUI_TEXT, ouiLocale, ouiLocaleOf, ouiText, setOuiLocale } from '../src/components/locale.ts';
import { OUI_PRINTER_LABELS } from '../src/components/printers.ts';

const keys = (o, at = '') => Object.entries(o).flatMap(([k, v]) => (v && typeof v === 'object' ? keys(v, at + k + '.') : [at + k]));
const get = (o, path) => path.split('.').reduce((x, k) => x?.[k], o);

test('every language has every English text, filled in and of the same kind', () => {
  const english = keys(OUI_TEXT.en);
  assert.ok(english.length > 60);
  for (const locale of OUI_LOCALES) {
    assert.deepEqual(keys(OUI_TEXT[locale]).sort(), [...english].sort(), locale);
    for (const k of english) {
      const v = get(OUI_TEXT[locale], k), en = get(OUI_TEXT.en, k);
      assert.equal(typeof v, typeof en, `${locale} ${k}`);
      const text = typeof v === 'function' ? v('Name', 1, 2, 3, 4) : v;
      assert.ok(String(text).trim(), `${locale} ${k} is empty`);
      if (typeof v === 'function') assert.match(text, /Name/, `${locale} ${k} drops its argument`);
    }
    assert.match(OUI_TEXT[locale].printers.removeTitle, /\{name\}/, locale);
  }
});

test('English printer texts are the exported defaults', () => assert.deepEqual(OUI_TEXT.en.printers, OUI_PRINTER_LABELS));

test('tags name a family language loosely; anything else is English', () => {
  assert.equal(ouiLocaleOf('pt_BR'), 'pt-BR'); assert.equal(ouiLocaleOf('pt'), 'pt-BR'); assert.equal(ouiLocaleOf('zh_CN'), 'zh-CN');
  assert.equal(ouiLocaleOf('zh-TW'), 'zh-CN'); assert.equal(ouiLocaleOf('de-AT'), 'de'); assert.equal(ouiLocaleOf('CS'), 'cs'); assert.equal(ouiLocaleOf('pl_PL'), 'pl');
  assert.equal(ouiLocaleOf('fr'), undefined); assert.equal(ouiLocaleOf(''), undefined);
  setOuiLocale('de_DE'); assert.equal(ouiLocale.value, 'de'); assert.equal(ouiText().common.close, 'Schließen');
  setOuiLocale('xx'); assert.equal(ouiLocale.value, 'en');
});

test('no component falls back to a hard-coded English label', () => {
  const dir = new URL('../src/components/', import.meta.url);
  for (const file of readdirSync(dir).filter(f => f.endsWith('.vue'))) {
    const src = readFileSync(new URL(file, dir), 'utf8');
    assert.doesNotMatch(src, /(Label|labels\.\w+|label) \?\? '[A-Z][a-z]/, file);
  }
});
