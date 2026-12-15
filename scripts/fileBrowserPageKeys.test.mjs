// node --test scripts/fileBrowserPageKeys.test.mjs
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { chromeSkip } from '../testing/chrome.mjs';
import { start } from './focus/browser.mjs';

const skip = chromeSkip();
let browser;
before(async () => { if (!skip) browser = await start(); });
after(async () => { await browser?.close(); });

const files = Array.from({ length: 200 }, (_, i) => ({ id: String(i + 1), name: 'Plate ' + (i + 1) }));
const stop = '[data-file][tabindex="0"]';
function scenario(name, run, { grid = false, height, width = 1280, windowHeight = 900 } = {}) {
  test(name, { skip, timeout: 20000 }, async () => {
    const p = await browser.mount('files', { folders: [], files }, width, windowHeight);
    try {
      const { ev, tabTo, key, settle, call } = p;
      await ev("addEventListener('keydown', e => { window.lastKey = e; }, true)");
      if (height) await ev(`document.querySelector('.oui-files').style.setProperty('--oui-files-height', '${height}px')`);
      const press = async (...keys) => { for (const k of keys) { await key(k); await settle(); } };
      // Send native page keys so a missed preventDefault really scrolls the document.
      const page = async (key, modifiers = 0) => {
        for (const type of ['rawKeyDown', 'keyUp'])
          await call('Input.dispatchKeyEvent', { type, key, code: key, modifiers, windowsVirtualKeyCode: key === 'PageUp' ? 33 : 34 });
        await settle();
        assert.equal(await ev('lastKey.key'), key);
        return ev('lastKey.defaultPrevented');
      };
      const focus = async (id, full = true) => {
        const result = await ev(`(() => {
          const el = document.activeElement, r = el.getBoundingClientRect();
          const hit = y => el.contains(document.elementFromPoint(r.left + r.width / 2, y));
          return { id: el.dataset.file, keyboard: el.matches(':focus-visible'),
            stops: [...document.querySelectorAll('${stop}')].map(e => e.dataset.file),
            visible: ${full} ? hit(r.top + 2) && hit(r.bottom - 2) : hit(r.top + r.height / 2) };
        })()`);
        assert.deepEqual(result, { id: String(id), keyboard: true, stops: [String(id)], visible: true });
      };
      if (grid) { await tabTo('[data-files-view=grid]'); await press('Enter'); }
      await tabTo(stop);
      await settle();
      await run({ ...p, press, page, focus });
      assert.ok(await ev('inputTrust.length > 0 && inputTrust.every(Boolean)'));
      assert.deepEqual(await ev('received'), []);
      assert.deepEqual(p.events.filter(e => e.method === 'Runtime.exceptionThrown'), []);
    } finally { await p.close(); }
  });
}

scenario('PageUp after cancelling deletion moves the focus and leaves both files marked',
  async ({ press, page, focus, active, ev }) => {
    await press('End', 'Space', 'ArrowUp', 'Space', 'Delete');
    assert.ok(await active('[data-dlg=cancel]'));
    await press('Escape');
    await focus(199);
    await press('ArrowDown', 'ArrowUp');
    // The detail below the last row is already on screen. Count only the exposed lines.
    const lines = await ev(`[...document.querySelectorAll('[data-file]')].filter(row => {
      const r = row.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight;
    }).length`);
    assert.ok(lines > 0);
    assert.ok(await page('PageUp'));
    await focus(199 - lines);
    assert.ok(await page('PageDown'));
    await focus(200);
    assert.ok(await page('PageDown'));
    await focus(200);
    assert.deepEqual(await ev('[...state.selected]'), ['200', '199']);
  }, { width: 320, windowHeight: 180 });

for (const grid of [false, true]) {
  const view = grid ? 'cards' : 'list';
  scenario('Page keys count visible lines of ' + view + ' and preserve a single selection',
    async ({ press, page, focus, ev }) => {
      await press('Space');
      const [columns, step] = await ev(`(() => {
        const rows = [...document.querySelectorAll('[data-file]')];
        const bottom = document.querySelector('.oui-files-scroll').getBoundingClientRect().bottom;
        return [rows.filter(r => r.offsetTop === rows[0].offsetTop).length,
          rows.filter(r => r.getBoundingClientRect().bottom <= bottom).length];
      })()`);
      assert.ok(step > columns && (!grid || columns > 1));
      assert.ok(await page('PageUp'));
      await focus(1);
      await press('ArrowDown');
      await focus(1 + columns);
      assert.ok(await page('PageDown'));
      await focus(1 + columns + step);
      await press('ArrowUp');
      await focus(1 + step);
      assert.ok(await page('PageUp'));
      await focus(1);
      assert.deepEqual(await ev('[...state.selected]'), ['1']);
    }, { grid, height: 680 });

  scenario('A shallow ' + view + ' pane still moves by one line',
    async ({ page, focus, ev }) => {
      const columns = await ev(`[...document.querySelectorAll('[data-file]')].filter(r => r.offsetTop === document.activeElement.offsetTop).length`);
      assert.ok(await page('PageDown'));
      await focus(1 + columns, false);
      assert.ok(await page('PageUp'));
      await focus(1, false);
    }, { grid, height: grid ? 158 : 110 });
}

scenario('A taller last card does not shorten the page of visible lines',
  async ({ ev, press, page, focus }) => {
    await ev("state.files[199].name = 'Z'.repeat(80)");
    await press('End');
    const [columns, lines, heights] = await ev(`(() => {
      const cards = [...document.querySelectorAll('[data-file]')];
      const pane = document.querySelector('.oui-files-scroll').getBoundingClientRect();
      const shown = cards.map(c => c.getBoundingClientRect()).filter(r => r.top >= pane.top && r.bottom <= pane.bottom);
      return [cards.filter(c => c.offsetTop === cards[0].offsetTop).length,
        new Set(shown.map(r => r.top)).size, new Set(shown.map(r => r.height)).size];
    })()`);
    assert.ok(lines > 1 && heights > 1);
    assert.ok(await page('PageUp'));
    await focus(200 - lines * columns);
  }, { grid: true, width: 1180, height: 530 });

scenario('Page keys leave shortcuts, nested controls and inline editing alone',
  async ({ page, press, active, ev }) => {
    for (const modifier of [1, 2, 4, 8]) { // Alt, Control, Meta, Shift
      assert.equal(await page('PageDown', modifier), false);
      assert.ok(await active(stop));
    }
    await press('Shift+Tab');
    assert.ok(await active('.oui-files-sort'));
    assert.equal(await page('PageUp'), false);
    await press('Tab', 'F2');
    assert.ok(await active('[data-files-newname]'));
    assert.equal(await page('PageDown'), false);
    assert.ok(await active('[data-files-newname]'));
    await press('Escape');
    assert.ok(await active(stop));
    assert.deepEqual(await ev('[...state.selected]'), []);
  });

scenario('Wheel scrolling can leave the focused row behind until another page key',
  async ({ call, ev, press, page, focus }) => {
    await press('End');
    const { x, y } = await ev(`(() => { const r = document.activeElement.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
    await call('Input.dispatchMouseEvent', { type: 'mouseWheel', x, y, deltaX: 0, deltaY: -800 });
    await ev('new Promise(resolve => setTimeout(resolve, 400))');
    assert.ok(await ev('document.activeElement.dataset.file === "200" && document.activeElement.getBoundingClientRect().top > innerHeight'));
    assert.ok(await page('PageDown'));
    await focus(200);
  }, { width: 400, windowHeight: 340 });
