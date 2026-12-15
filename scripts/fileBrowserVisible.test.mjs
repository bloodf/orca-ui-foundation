// node --test scripts/fileBrowserVisible.test.mjs
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { chromeSkip } from '../testing/chrome.mjs';
import { start } from './focus/browser.mjs';

const skip = chromeSkip();
let browser;
before(async () => { if (!skip) browser = await start(); });
after(async () => { await browser?.close(); });

const files = Array.from({ length: 98 }, (_, i) => ({ id: 'p' + i, name: 'Plate ' + i }));
files.push({ id: '/1/0', name: 'Twin.gcode' }, { id: '/1/1', name: 'Twin.gcode' }, { id: 'tail', name: 'Z.gcode' });
const stop = '[data-file][tabindex="0"]';
function scenario(name, run, { panel = 'files', width = 320, height = 640, bar = 152 } = {}) {
  test(name, { skip, timeout: 20000 }, async () => {
    const p = await browser.mount(panel, { folders: [], files }, width, height);
    try {
      const change = async code => { await p.ev(code + '; void 0'); await p.settle(); };
      const press = async (...keys) => { for (const key of keys) { await p.key(key); await p.settle(); } };
      // The consumer owns this sticky bar. Use the observed narrow-window heights, without a printer or bridge.
      await change(`const bar = document.createElement('header');
        bar.className = 'oui-appbar'; bar.style.height = '${bar}px'; document.body.prepend(bar)`);
      async function visible(selector) {
        const result = await p.ev(`(() => {
          const el = document.activeElement, r = el.getBoundingClientRect();
          const x = r.left + r.width / 2, y = r.top + r.height / 2;
          const hit = (x, y) => el.contains(document.elementFromPoint(x, y));
          return { target: el.matches(${JSON.stringify(selector)}), keyboard: el.matches(':focus-visible'),
            exposed: hit(x, y) && hit(x, r.top + 2) && hit(x, r.bottom - 2),
            left: document.querySelector('.oui-files-grid').scrollLeft };
        })()`);
        assert.deepEqual(result, { target: true, keyboard: true, exposed: true, left: 0 }, selector);
      }
      await run({ ...p, press, change, visible });
      assert.ok(await p.ev('inputTrust.length > 0 && inputTrust.every(Boolean)'));
      assert.deepEqual(p.events.filter(e => e.method === 'Runtime.exceptionThrown'), []);
    } finally { await p.close(); }
  });
}

for (const grid of [false, true]) {
  scenario('Files reload retains the same namesake after reordering in ' + (grid ? 'grid' : 'list'),
    async ({ tabTo, press, change, visible, ev }) => {
      if (grid) { await tabTo('[data-files-view=grid]'); await press('Enter'); }
      await tabTo(stop);
      await press('End', grid ? 'ArrowLeft' : 'ArrowUp', 'Shift+F10', 'Escape');
      await visible('[data-file="/1/1"]');
      await press('Shift+F10');
      // A consumer-provided command starts a reload when the menu returns focus to its opener.
      await change(`document.querySelector('[data-menu=copy]').addEventListener('click', () => { state.loading = true; })`);
      await press('Enter');
      assert.ok(await ev("document.activeElement.matches('.oui-files-list') && !document.querySelector('[data-file]')"));
      await change('state.files.splice(98, 2, state.files[99], state.files[98]); state.loading = false');
      await visible('[data-file="/1/1"]');
      assert.deepEqual(await ev(`[...document.querySelectorAll('[data-file]')].flatMap((r, i) => r.tabIndex === 0 ? [i + 1] : [])`), [99]);
      assert.deepEqual(await ev('received'), [['copy']]);
    });
}

scenario('A newer toolbar choice owns focus when the list returns', async ({ tabTo, change, press, visible, ev }) => {
  await tabTo(stop);
  await press('End');
  await change('state.loading = true');
  await press('Tab');
  await visible('[data-files-view=list]');
  await change('state.loading = false');
  await visible('[data-files-view=list]');
  assert.equal(await ev(`document.querySelector('${stop}').dataset.file`), 'tail');
});

scenario('An empty response keeps the keyboard indicator until the user leaves the list', async ({ tabTo, change, ev }) => {
  await tabTo(stop);
  for (const update of ['state.loading = true', 'state.files = []; state.loading = false']) {
    await change(update);
    assert.ok(await ev(`document.activeElement.matches('.oui-files-list:focus-visible') &&
      getComputedStyle(document.activeElement).outlineStyle !== 'none' && !document.querySelector('[data-file]')`));
  }
  await tabTo('#outside');
  await change("state.files = [{id: 'new', name: 'New.gcode'}]");
  assert.ok(await ev("document.activeElement.matches('#outside')"));
});

scenario('Keyboard traversal reveals the toolbar even when the browser considers it on screen',
  async ({ tabTo, change, press, visible }) => {
    await tabTo('.oui-files-tools input');
    await change('window.scrollBy(0, document.querySelector(".oui-files-list").getBoundingClientRect().top - 16)');
    await press('Tab');
    await visible('[data-files-view=list]');
    await press('Shift+Tab');
    await visible('.oui-files-tools input');
  }, { panel: 'storage', width: 280, height: 360, bar: 188 });

scenario('The row above the last one stays clear of the app bar before and after Escape',
  async ({ tabTo, press, visible, ev }) => {
    await tabTo(stop);
    await press('End', 'Space', 'ArrowUp', 'Space');
    await visible('[data-file="/1/1"]');
    await press('Delete', 'Escape');
    await visible('[data-file="/1/1"]');
    assert.deepEqual(await ev('[...state.selected]'), ['tail', '/1/1']);
    assert.deepEqual(await ev('received'), []);
  }, { width: 280, height: 360, bar: 188 });

scenario('The active card remains visible on resize and End reveals it again after manual scrolling',
  async ({ tabTo, press, visible, change, ev, size, settle }) => {
    await tabTo('[data-files-view=grid]');
    await press('Enter');
    await tabTo(stop);
    await press('End');
    await size(280, 360);
    await settle();
    await visible('[data-file=tail]');
    await size(320, 640);
    await settle();
    await visible('[data-file=tail]');
    await change('window.scrollBy(0, -800)');
    assert.ok(await ev('document.activeElement.getBoundingClientRect().top > innerHeight'));
    await press('End');
    await visible('[data-file=tail]');
  }, { bar: 188 });

scenario('An overlay at the bottom leaves room to see the selected row after Cancel',
  async ({ tabTo, press, visible, change, ev }) => {
    await tabTo(stop);
    await press('End', 'Space', 'ArrowUp', 'Space', 'Delete');
    await change(`const stack = document.createElement('section');
      stack.className = 'oui-toasts'; stack.style.cssText = 'position:fixed;inset:auto 16px 16px;height:262px;z-index:1100;pointer-events:auto';
      document.body.append(stack)`);
    await press('Escape');
    await visible('[data-file="/1/1"]');
    assert.deepEqual(await ev('[...state.selected]'), ['tail', '/1/1']);
    assert.ok(await ev(`document.querySelector('[data-file=tail]').getBoundingClientRect().bottom <=
      document.querySelector('.oui-toasts').getBoundingClientRect().top`));
    assert.ok(await ev('document.querySelector(".oui-toasts").offsetHeight === 262'));
    assert.deepEqual(await ev('received'), []);
  }, { width: 300, height: 580, bar: 188 });

scenario('The sticky column headings do not cover the row in a bounded pane',
  async ({ tabTo, press, visible, change, ev }) => {
    await change(`document.querySelector('.oui-files').style.height = '600px'`);
    await tabTo(stop);
    await press('End');
    for (let i = 0; i < 13; i++) {
      await press('ArrowUp');
      await visible(stop);
    }
    assert.ok(await ev('!scrollY && document.querySelector(".oui-files-scroll").scrollTop > 0'));
  }, { width: 1280, height: 900, bar: 44 });

scenario('A notification arriving over a bounded pane moves its scroll position and leaves the page alone',
  async ({ tabTo, press, change, visible, ev }) => {
    // Mount the browser with an empty host already on the page, as in the app.
    await change('state.nested = true');
    await change(`const stack = document.createElement('section');
      stack.className = 'oui-toasts'; stack.style.cssText = 'position:fixed;bottom:16px;right:16px;width:380px;height:0;z-index:1100';
      document.body.append(stack); state.nested = false`);
    await change("document.querySelector('.oui-files').style.height = '600px'");
    await tabTo(stop);
    await press('End');
    const sizes = () => ev(`(() => {
      const p = document.querySelector('.oui-files-scroll');
      return [scrollY, p.clientHeight, p.scrollHeight, p.scrollTop];
    })()`);
    const before = await sizes();
    await change("document.querySelector('.oui-toasts').style.height = '350px'");
    await visible('[data-file=tail]');
    assert.ok(await ev(`document.activeElement.getBoundingClientRect().bottom <= document.querySelector('.oui-toasts').getBoundingClientRect().top`));
    const during = await sizes();
    assert.deepEqual(during.slice(0, 2), before.slice(0, 2));
    assert.ok(during[3] > before[3]);
    await change("document.querySelector('.oui-toasts').style.height = '0'");
    await visible('[data-file=tail]');
    assert.deepEqual(await sizes(), before);
  }, { width: 1280, height: 900, bar: 44 });
