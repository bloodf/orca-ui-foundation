// trimPrimeCss against the PrimeVue that is installed: node --test scripts/*.test.mjs
// Every module under node_modules/primevue and node_modules/@primeuix goes through the plugin's transform. A style module
// may change only inside its string literals, and each changed string must give the same CSS as before (lightningcss);
// every other module must come back untouched. Tokens come from @babel/parser, not from the plugin's own string pattern,
// so a match that runs across code (5.15.0/5.15.1 rewrote a regex in @primeuix/utils this way) fails here.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from '@babel/parser';
import { transform as css } from 'lightningcss';
import { trimPrimeCss } from './trim-prime-css.mjs';

const modules = fileURLToPath(new URL('../node_modules/', import.meta.url));
const STYLE = /[\\/](?:@primeuix[\\/](?:styles|themes)|primevue[\\/][^\\/]+[\\/]style)[\\/]/;
const files = ['primevue', '@primeuix'].flatMap(function walk(dir) {
  return readdirSync(join(modules, dir), { withFileTypes: true }).flatMap(e =>
    e.isDirectory() ? (e.name === 'node_modules' ? [] : walk(join(dir, e.name))) : /\.(?:m?js|cjs)$/.test(e.name) ? [join(modules, dir, e.name)] : []);
});
const { transform } = trimPrimeCss();
const tokens = code => parse(code, { sourceType: 'unambiguous', tokens: true, errorRecovery: true }).tokens
  .map(t => [t.type.label ?? t.type, typeof t.value === 'string' ? t.value : t.value?.value ?? null]);
// The same CSS: lightningcss's minified output. Values it does not parse (PrimeVue's dt("token") calls) keep their own
// spacing, so a space beside a comma outside quotes and /*! notes does not count.
const canon = text => css({ filename: 'x.css', code: Buffer.from(text), minify: true, errorRecovery: true }).code.toString()
  .split(/('(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*"|\/\*![^]*?\*\/)/).map((part, i) => (i % 2 ? part : part.replace(/\s*,\s*/g, ','))).join('');

test('installed PrimeVue modules were found', () => {
  assert.ok(files.length > 300, `${files.length} modules`);
  assert.ok(files.filter(f => STYLE.test(f)).length > 100, 'style modules');
});

test('modules that are not style modules come back untouched', () => {
  const touched = files.filter(f => !STYLE.test(f)).filter(f => transform(readFileSync(f, 'utf8'), f) !== null);
  assert.deepEqual(touched, []);
});

test('style modules change only in strings, and every changed string gives the same CSS', () => {
  let changed = 0;
  const problems = [];
  for (const f of files.filter(f => STYLE.test(f))) {
    const before = readFileSync(f, 'utf8'), out = transform(before, f);
    if (!out) continue;
    const a = tokens(before), b = tokens(out.code);
    if (a.length !== b.length) { problems.push(`${f}: ${a.length} tokens, ${b.length} after`); continue; }
    a.forEach(([label, value], i) => {
      const [label2, value2] = b[i];
      if (label !== label2 || (value !== value2 && label !== 'string')) problems.push(`${f}: token ${i} ${label} ${JSON.stringify(value)} -> ${label2} ${JSON.stringify(value2)}`);
      else if (value !== value2) {
        changed++;
        if (canon(value) !== canon(value2)) problems.push(`${f}: string ${i} gives other CSS:\n  ${canon(value).slice(0, 300)}\n  ${canon(value2).slice(0, 300)}`);
      }
    });
  }
  assert.deepEqual(problems, []);
  assert.ok(changed > 100, `${changed} strings trimmed`);
});
