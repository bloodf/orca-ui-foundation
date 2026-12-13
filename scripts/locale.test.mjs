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
  assert.equal(ouiLocaleOf('ru'), 'ru'); assert.equal(ouiLocaleOf('ru-RU'), 'ru'); assert.equal(ouiLocaleOf('ru_RU'), 'ru');
  assert.equal(ouiLocaleOf('fr'), undefined); assert.equal(ouiLocaleOf(''), undefined);
  setOuiLocale('de_DE'); assert.equal(ouiLocale.value, 'de'); assert.equal(ouiText().common.close, 'Schließen');
  setOuiLocale('ru_RU'); assert.equal(ouiText().common.close, 'Закрыть');
  setOuiLocale('xx'); assert.equal(ouiLocale.value, 'en');
});

test('no component falls back to a hard-coded English label', () => {
  const dir = new URL('../src/components/', import.meta.url);
  for (const file of readdirSync(dir).filter(f => f.endsWith('.vue'))) {
    const src = readFileSync(new URL(file, dir), 'utf8');
    assert.doesNotMatch(src, /(Label|labels\.\w+|label) \?\? '[A-Za-z]/, file);
    assert.doesNotMatch(src, /\bL\('\w+', '[A-Za-z]/, file);   // OuiFileBrowser's context-menu labels
  }
});

test('followPageLocale: the page\'s <html lang> when the plugin says plain English, then every change of it', async () => {
  const { followPageLocale, ouiLocale: current } = await import(`../src/components/locale.ts?${Math.random()}`);
  followPageLocale('de');                      // no document: just the language given
  assert.equal(current.value, 'de');
  let observed;
  const html = { lang: 'pt-BR' };
  globalThis.document = { documentElement: html };
  globalThis.MutationObserver = class { constructor(fn) { observed = fn; } observe(target, opts) { assert.equal(target, html); assert.deepEqual(opts.attributeFilter, ['lang']); } };
  try {
    followPageLocale('en');
    assert.equal(current.value, 'pt-BR');
    followPageLocale('es');                    // the plugin's own language wins over the page's
    assert.equal(current.value, 'es');
    html.lang = 'de-AT'; observed();
    assert.equal(current.value, 'de');
    html.lang = 'xx'; observed();              // no such family: kept
    assert.equal(current.value, 'de');
    html.lang = '';
    followPageLocale('en');
    assert.equal(current.value, 'en');
  } finally { delete globalThis.document; delete globalThis.MutationObserver; }
});

test('every animation a component uses has its @keyframes in that component or base.css', () => {
  const dir = new URL('../src/components/', import.meta.url);
  const base = readFileSync(new URL('../src/base.css', import.meta.url), 'utf8');
  for (const file of readdirSync(dir).filter(f => f.endsWith('.vue'))) {
    const src = readFileSync(new URL(file, dir), 'utf8');
    for (const [, name] of src.matchAll(/animation:\s*(oui-[\w-]+)/g))
      assert.match(base + src, new RegExp(`@keyframes ${name}\\b`), `${file}: ${name}`);
  }
});

test('ru, pl and cs pages use the system font throughout (the Manrope subset has no Cyrillic or Latin Extended-A)', () => {
  const base = readFileSync(new URL('../src/base.css', import.meta.url), 'utf8');
  for (const lang of ['ru', 'pl', 'cs']) assert.match(base, new RegExp(`:root:lang\\(${lang}\\)[^{]*\\{ --oui-font: var\\(--oui-system-font\\); \\}`), lang);
  assert.match(base, /--oui-system-font:[^;]*'Noto Sans'[^;]*'DejaVu Sans'[^;]*sans-serif;/);
});

test('no component or wizard page opens a link itself (OrcaSlicer loads it in the plugin tab, navigating the page away)', () => {
  const dir = new URL('../src/components/', import.meta.url);
  const pages = readdirSync(dir).filter(f => f.endsWith('.vue')).map(f => [f, readFileSync(new URL(f, dir), 'utf8')]);
  pages.push(['python/wizard.py', readFileSync(new URL('../python/wizard.py', import.meta.url), 'utf8')]);
  for (const [file, src] of pages) assert.doesNotMatch(src, /target\s*=\s*["']_blank|\.target\s*=\s*["']|<a\s[^>]*:?href=/, file);
});

// FND-014: PrimeVue's own texts in every language of the family, from the foundation (no plugin copies).
test('PrimeVue texts: every translated language has every key, translated', async () => {
  const { PRIME_TEXT, primeLocale } = await import('../src/primeLocale.ts');
  const want = ['accept', 'reject', 'choose', 'upload', 'cancel', 'emptyMessage', 'emptyFilterMessage', 'emptySearchMessage',
    'searchMessage', 'selectionMessage', 'emptySelectionMessage', 'aria.close', 'aria.previous', 'aria.next', 'aria.firstPageLabel',
    'aria.lastPageLabel', 'aria.nextPageLabel', 'aria.prevPageLabel', 'aria.selectRow', 'aria.unselectRow'];
  const english = { accept: 'Yes', reject: 'No', choose: 'Choose', upload: 'Upload', cancel: 'Cancel', emptyMessage: 'No available options',
    emptyFilterMessage: 'No results found', emptySearchMessage: 'No results found', 'aria.close': 'Close', 'aria.previous': 'Previous', 'aria.next': 'Next' };
  for (const locale of OUI_LOCALES.filter(l => l !== 'en')) {
    const t = primeLocale(locale);
    assert.equal(t, PRIME_TEXT[locale], locale);
    for (const k of want) {
      const v = get(t, k);
      assert.ok(typeof v === 'string' && v.trim(), `${locale} ${k}`);
      if (english[k]) assert.notEqual(v, english[k], `${locale} ${k} is PrimeVue's English`);
    }
    for (const k of ['searchMessage', 'selectionMessage']) assert.match(get(t, k), /\{0\}/, `${locale} ${k}`);
  }
  assert.equal(primeLocale('en'), undefined);
  assert.equal(primeLocale('xx'), undefined);
});
