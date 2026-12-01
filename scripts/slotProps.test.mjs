// A <slot name="x" :name="..."> binds `name` as the slot's own name: Vue compiles it to renderSlot($slots, _ctx.name, …)
// and the #x slot never renders. Compile every component template and assert renderSlot gets a literal name.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { parse, compileTemplate } from '@vue/compiler-sfc';

const dir = new URL('../src/components/', import.meta.url);
for (const file of readdirSync(dir).filter(f => f.endsWith('.vue'))) {
  test(`${file}: named slots keep their literal name`, () => {
    const { descriptor } = parse(readFileSync(new URL(file, dir), 'utf8'), { filename: file });
    if (!descriptor.template) return;
    const { code, errors } = compileTemplate({ source: descriptor.template.content, filename: file, id: file });
    assert.deepEqual(errors, []);
    const dynamic = [...code.matchAll(/renderSlot\(\s*_ctx\.\$slots\s*,\s*([^,)]+)/g)].filter(m => !/^["']/.test(m[1].trim()));
    assert.deepEqual(dynamic.map(m => m[1]), [], 'a slot prop called "name" replaces the slot name; call it something else');
  });
}
