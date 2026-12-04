// Unit tests of the small page helpers: copyText, useDelayed, longList, materialTone. node --test scripts/*.test.mjs
import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { nextTick, ref } from 'vue';
import { copyText } from '../src/components/clipboard.ts';
import { useDelayed } from '../src/components/delay.ts';
import { LONG_LIST, longList } from '../src/components/longList.ts';
import { materialTone } from '../src/components/tones.ts';

/** navigator, document and getSelection doubles; `clip` and `exec` say what works. */
function page({ clip, exec }) {
  const log = [];
  class El { focus(o) { log.push(['focus', this.id, o]); } }
  const button = Object.assign(new El(), { id: 'button' });
  const field = Object.assign(new El(), { id: 'field', style: {}, setAttribute: k => log.push(['attr', k]), select: () => log.push(['select']), remove: () => log.push(['remove']) });
  const selection = { removeAllRanges: () => log.push(['clear']), addRange: r => log.push(['range', r.node]) };
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { clipboard: { writeText: async t => { if (!clip) throw new Error('denied'); log.push(['clip', t]); } } } });
  globalThis.HTMLElement = El;
  globalThis.document = {
    activeElement: button, body: { appendChild: f => log.push(['append', f.value]) },
    createElement: () => field,
    execCommand: () => { if (exec === 'throw') throw new Error('no'); return exec; },
    createRange: () => ({ selectNodeContents(n) { this.node = n; } }),
  };
  globalThis.getSelection = () => selection;
  return log;
}
function unpage() { for (const k of ['navigator', 'HTMLElement', 'document', 'getSelection']) delete globalThis[k]; }

test('copyText: the async clipboard, else the hidden field, else the text selected for Ctrl/Cmd+C', async t => {
  t.after(unpage);
  let log = page({ clip: true });
  assert.equal(await copyText('a'), true);
  assert.deepEqual(log, [['clip', 'a']]);
  log = page({ clip: false, exec: true });
  assert.equal(await copyText('b'), true);
  assert.deepEqual(log.map(x => x[0]), ['attr', 'append', 'select', 'remove', 'focus']);
  assert.deepEqual(log.at(-1), ['focus', 'button', { preventScroll: true }]);   // focus goes back to the button
  log = page({ clip: false, exec: false });
  assert.equal(await copyText('c', 'node'), false);
  assert.deepEqual(log.slice(-2), [['clear'], ['range', 'node']]);
  log = page({ clip: false, exec: 'throw' });
  assert.equal(await copyText('d'), false);
  assert.deepEqual(log.at(-1)[0], 'focus');
  log = page({ clip: false, exec: false });
  globalThis.document.activeElement = null;
  globalThis.getSelection = () => null;
  assert.equal(await copyText('e', 'node'), false);
  assert.ok(!log.some(x => x[0] === 'range' || x[0] === 'focus'));
});

test('useDelayed: true only once on() has held for ms(), false at once; no delay follows on()', async t => {
  mock.timers.enable({ apis: ['setTimeout'] });
  const warn = console.warn;
  console.warn = () => {};   // onBeforeUnmount outside a component
  t.after(() => { mock.timers.reset(); console.warn = warn; });
  const on = ref(false);
  const due = useDelayed(() => on.value, () => 300);
  assert.equal(due.value, false);
  on.value = true; await nextTick();
  mock.timers.tick(299);
  assert.equal(due.value, false);
  on.value = false; await nextTick();
  mock.timers.tick(1000);
  assert.equal(due.value, false);   // over before 300 ms: never shown
  on.value = true; await nextTick();
  mock.timers.tick(300);
  assert.equal(due.value, true);
  on.value = false; await nextTick();
  assert.equal(due.value, false);
  const now = useDelayed(() => true, () => undefined);
  assert.equal(now.value, true);
});

test('longList and materialTone', () => {
  assert.equal(longList(LONG_LIST, 38), undefined);
  assert.deepEqual(longList(LONG_LIST + 1, 38), { itemSize: 38 });
  assert.equal(materialTone('PLA'), 'neutral');
  assert.equal(materialTone(null), 'neutral');
});
