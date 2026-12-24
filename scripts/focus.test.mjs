// node --test scripts/focus.test.mjs
// Drive the public panels with trusted keys. Only the fixture changes data while an action is pending.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { chromeSkip } from '../testing/chrome.mjs';
import { start } from './focus/browser.mjs';

const skip = chromeSkip();
let browser;
before(async () => { if (!skip) browser = await start(); });
after(async () => { await browser?.close(); });

function journey(name, panel, initial, run) {
  test(name, { skip, timeout: 20000 }, async () => {
    const p = await browser.mount(panel, initial);
    const { ev, active, settle, key, tabTo } = p;
    const press = async (...keys) => { for (const k of keys) await key(k); await settle(); };
    const change = async expression => { await ev(expression + '; void 0'); await settle(); };
    const focus = async selector => assert.ok(await active(selector),
      `Expected focus on ${selector}, got ${await ev("document.activeElement.outerHTML.split('>')[0].slice(0, 180)")}`);
    const dialogs = async n => assert.equal(await ev('document.querySelectorAll("[role=dialog]").length'), n);
    const events = async expected => assert.deepEqual(await ev('received'), expected);
    const open = async selector => { await tabTo(selector); await press('Enter'); };
    try {
      await run({ ev, press, focus, tabTo, open, change, dialogs, events, size: p.size });
      assert.ok(await ev('inputTrust.length > 0 && inputTrust.every(Boolean)'), 'Expected trusted browser input');
      assert.deepEqual(p.events.filter(e => e.method === 'Runtime.exceptionThrown').map(e => e.params.exceptionDetails.text), []);
      assert.deepEqual(p.events.filter(e => e.method === 'Network.requestWillBeSent' && !e.params.request.url.startsWith('data:')).map(e => e.params.type), []);
    } finally { await p.close(); }
  });
}

test('App bar: reflow after a size change avoids a ResizeObserver loop', { skip, timeout: 20000 }, async () => {
  const p = await browser.mount('appbar', {}, 1120, 580);
  try {
    await p.settle();
    await p.ev("window.failures = []; addEventListener('error', e => failures.push(e.message)); void 0");
    for (const width of [320, 800, 280, 1120]) {
      await p.size(width, 580);
      await p.settle();
      const result = await p.ev(`(() => {
        const bar = document.querySelector('.oui-appbar-row');
        const outside = [...bar.querySelectorAll('button')].filter(button => {
          const rect = button.getBoundingClientRect();
          return !rect.width || rect.left < -1 || rect.right > innerWidth + 1;
        }).map(button => button.textContent);
        return [!!bar.dataset.stacked, outside, failures];
      })()`);
      assert.deepEqual(result, [width < 400, [], []], 'reflow at ' + width);
    }
  } finally { await p.close(); }
});

const stops = ev => ev(`[...document.querySelectorAll('[tabindex="0"]')].map(e => e.dataset.index ?? e.dataset.tab)`);

journey('DataTable: the selected row is the one Tab stop, and Tab comes back to it', 'table', { selection: { id: 2, name: 'Two' } },
  async ({ tabTo, press, focus, change, ev }) => {
    assert.deepEqual(await stops(ev), ['1']);   // selected by the page, before any key
    await tabTo('tr[data-index="1"]');
    await press('ArrowDown', 'Space');
    assert.equal(await ev('state.selection.name'), 'Three');
    assert.deepEqual(await stops(ev), ['2']);
    await press('Tab');
    await focus('#outside');
    await press('Shift+Tab');
    await focus('tr[data-index="2"]');
    await change('state.selection = null');
    assert.deepEqual(await stops(ev), ['0']);
  });

journey('DataTable: a multiple selection without dataKey unselects after the data reloads', 'table', { mode: 'multiple', selection: [] },
  async ({ tabTo, press, change, ev }) => {
    await tabTo('tr[data-index="0"]');
    await press('ArrowDown', 'Space');
    assert.deepEqual(await ev('state.selection.map(r => r.name)'), ['Two']);
    await change('state.rows = state.rows.map(r => ({ ...r }))');   // the same rows as new objects
    assert.deepEqual(await stops(ev), ['1']);
    await tabTo('tr[data-index="1"]');
    await press('Space');
    assert.deepEqual(await ev('[...state.selection].map(r => r.name)'), []);
  });

for (const [what, tab] of [['unset', null], ['naming no tab', 'gone']])
  journey(`App bar: a modelValue ${what} leaves the first tab as the Tab stop, and ArrowLeft wraps to the last`, 'appbar', { tab },
    async ({ tabTo, press, focus, ev }) => {
      assert.deepEqual(await stops(ev), ['0']);
      await tabTo('[data-tab="0"]');
      await press('ArrowLeft');
      await focus('[data-tab="3"]');
      assert.equal(await ev('state.tab'), '3');
      assert.deepEqual(await stops(ev), ['3']);
    });

const row = '[data-file=alpha]';
const cancel = '[data-dlg=cancel]';
const confirm = '[data-dlg=confirm]';
const remove = '[data-printer=p0] [data-test=printer-remove]';

journey('Files: a menu of disabled items owns Enter, arrows and Escape', 'files', { readonly: true, allOff: true },
  async ({ tabTo, press, ev, events, focus }) => {
    await tabTo(row);
    await press('ArrowDown', 'Shift+F10');
    assert.ok(await ev("document.querySelector('[role=menu]') && !document.querySelector('[role=menuitem]:enabled')"));
    await press('Enter', 'ArrowDown', 'Space');
    await events([]);
    await focus('[role=menu]');
    await press('Escape');
    assert.equal(await ev("!!document.querySelector('[role=menu]')"), false);
    await focus('[data-file=beta]');
  });

journey('Files: skip disabled actions, wrap and return to the grid with either Tab direction', 'files', {},
  async ({ tabTo, press, focus, events }) => {
    await tabTo(row);
    for (const exit of ['Tab', 'Shift+Tab']) {
      await press('Shift+F10');
      await focus('[data-menu=copy]');
      await press('ArrowDown');
      await focus('[data-menu=rename]');
      await press('End', 'ArrowDown');
      await focus('[data-menu=copy]');
      await press('ArrowUp');
      await focus('[data-menu=delete]');
      await press(exit);
      await focus(row);
    }
    await events([]);
  });

journey('Files: menu reads the new row permission in both directions', 'files', { protectedId: 'beta' },
  async ({ tabTo, press, ev, dialogs, events }) => {
    await tabTo(row);
    await press('ArrowDown', 'Shift+F10');
    assert.equal(await ev("document.querySelector('[data-menu=delete]').disabled"), true);
    await press('Escape', 'ArrowDown', 'Shift+F10');
    assert.equal(await ev("document.querySelector('[data-menu=delete]').disabled"), false);
    await press('End', 'Enter');
    await dialogs(1);
    assert.equal(await ev("document.querySelector('[role=dialog] li').textContent"), 'gamma.gcode');
    await events([]);
  });

journey('Files: direct Delete reads the new row permission after leaving a protected preview', 'files', { protectedId: 'beta' },
  async ({ tabTo, press, ev, dialogs, events }) => {
    await tabTo(row);
    await press('ArrowDown', 'Delete');
    await dialogs(0);
    await press('ArrowDown', 'Delete');
    await dialogs(1);
    assert.equal(await ev("document.querySelector('[role=dialog] li').textContent"), 'gamma.gcode');
    await events([]);
  });

journey('Files: deleting follows the names in the question when the parent changes selection', 'files', { selected: ['beta'] },
  async ({ tabTo, press, change, ev, focus, events }) => {
    await tabTo(row);
    await press('Delete');
    await focus(cancel);
    await change('state.selected = ["gamma"]');
    assert.equal(await ev("document.querySelector('[role=dialog] li').textContent"), 'beta.gcode');
    await press('Tab', 'Enter');
    await events([['delete', ['beta']]]);
    await focus(row);
  });

for (const action of ['menu', 'move', 'delete']) {
  journey(`Files: losing the ${action} opener leaves a keyboard-navigable row`, 'files', {},
    async ({ tabTo, press, change, ev, focus, dialogs, events }) => {
      await tabTo(row);
      await press('ArrowDown', action === 'delete' ? 'Delete' : 'Shift+F10');
      if (action === 'move') await press('End', 'ArrowUp', 'Enter');
      await focus(action === 'menu' ? '[data-menu=copy]' : action === 'move' ? confirm : cancel);
      await change('state.files = state.files.filter(f => f.id !== "beta")');
      await dialogs(0);
      assert.equal(await ev("!!document.querySelector('[role=menu]')"), false);
      await focus(row);
      await press('ArrowDown', 'Enter');
      await events([['open', 'gamma']]);
    });
}

journey('Files: a disappearing folder cancels its delete question and restores the tree stop', 'files', {},
  async ({ tabTo, press, change, dialogs, focus, events }) => {
    await tabTo('[data-folder=root]');
    await press('ArrowDown', 'Shift+F10', 'End', 'ArrowUp', 'Enter');
    await focus(cancel);
    await change('state.folders = state.folders.filter(f => f.id !== "one")');
    await dialogs(0);
    await focus('[data-folder=root]');
    await press('ArrowDown');
    await focus('[data-folder=two]');
    await events([]);
  });

journey('Move to: Escape on the open destination list leaves the question open', 'files', {},
  async ({ tabTo, press, focus, dialogs, events, ev }) => {
    await tabTo(row);
    await press('Shift+F10', 'End', 'ArrowUp', 'Enter');
    await tabTo('[data-files-moveto] [role=combobox]');
    await press('Space');
    assert.ok(await ev("!!document.querySelector('[role=listbox]')"));
    await press('Escape');
    await dialogs(1);
    assert.equal(await ev("!!document.querySelector('[role=listbox]')"), false);
    await press('Escape');
    await dialogs(0);
    await focus(row);
    await events([]);
  });

for (const [panel, trigger, initialFocus] of [['menu', '#actions', '[data-menu=copy]'], ['confirm', '#ask', cancel], ['pick', '[data-colour]', '[data-spool="1"]']]) {
  journey(`Nested ${panel}: one Escape only dismisses the focused layer`, panel, { nested: true },
    async ({ open, focus, press, dialogs, events }) => {
      await open('#launch');
      await open(trigger);
      await focus(initialFocus);
      await dialogs(panel === 'menu' ? 1 : 2);
      await press('Escape');
      await dialogs(1);
      await focus(trigger);
      await events(panel === 'confirm' ? [['cancel'], ['closed']] : []);
      await press('Escape');
      await dialogs(0);
      await focus('#launch');
    });
}

for (const busy of [false, true]) {
  journey(`Confirm: busy ${busy ? 'on open' : 'after submit'} keeps focus and still allows Escape after recovery`, 'confirm', { busy },
    async ({ open, press, focus, change, dialogs, events, ev }) => {
      await open('#ask');
      if (!busy) {
        await focus(cancel);
        await press('Tab', 'Enter');
      }
      const expected = busy ? [] : [['confirm']];
      for (const key of ['Tab', 'Shift+Tab', 'Escape', 'Enter']) {
        await press(key);
        await dialogs(1);
        assert.ok(await ev(`document.activeElement.closest('[role=dialog]') &&
          !document.activeElement.matches('[aria-hidden=true], :disabled')`), 'No focus on the page or a hidden focus sentinel after ' + key);
        await events(expected);
      }
      await change('state.busy = false');
      await focus(cancel);
      await press('Escape');
      await dialogs(0);
      await events([...expected, ['cancel'], ['closed']]);
      await focus('#ask');
    });
}

journey('Confirm: long names and action labels fit, and Tab wraps both ways at 320 px', 'confirm', {
  title: 'Remove ' + 'Q'.repeat(54) + '?', cancelLabel: 'Keep the original file on this device', confirmLabel: 'Permanently delete this selected file',
}, async ({ open, ev, press, focus, events }) => {
  await open('#ask');
  await focus(cancel);
  const close = '[role=dialog] button[aria-label=Close]';
  for (const [key, target] of [['Shift+Tab', close], ['Shift+Tab', confirm], ['Tab', close], ['Tab', cancel]]) {
    await press(key);
    await focus(target);
    assert.ok(await ev(`[...document.querySelectorAll('[role=dialog], .oui-dialog-title, [role=dialog] button')].every(el => {
      const b = el.getBoundingClientRect();
      return b.left >= 0 && b.right <= innerWidth && b.top >= 0 && b.bottom <= innerHeight && el.scrollWidth <= el.clientWidth + 1;
    })`), 'Title and button text must fit with the focused control on screen');
  }
  await press('Escape');
  await events([['cancel'], ['closed']]);
});

for (const [why, update] of [
  ['removed', 'state.printers = state.printers.slice(1)'],
  ['replaced', 'state.printers = [{id: "p0", name: "New printer", address: "192.0.2.8"}]'],
]) {
  journey(`Printer list: a ${why} target cannot be removed by the old prompt`, 'printers', {},
    async ({ open, focus, change, dialogs, events, press, ev }) => {
      await open(remove);
      await focus(cancel);
      await change(update);
      if (await ev('!!document.querySelector("[role=dialog]")')) await press('Tab', 'Enter');
      await events([]);
      await dialogs(0);
      assert.ok(await ev('document.activeElement.closest("[data-printer], [data-test=printer-add]") !== null'));
    });
}

journey('Printer list: removing a printer returns focus to an operable control in the panel', 'printers', {},
  async ({ open, press, change, dialogs, events, focus }) => {
    await open(remove);
    await change('state.printers = state.printers.map(p => ({ ...p })).reverse()');
    await focus(cancel);
    await press('Tab', 'Enter');
    await dialogs(0);
    await events([['remove', 'p0']]);
    await focus('[data-printer=p1] [data-test=printer-edit], [data-test=printer-add-name]');
  });

journey('Spool picker: losing the highlighted spool keeps the remaining choice reachable', 'pick', {},
  async ({ open, press, change, focus, events }) => {
    await open('[data-colour]');
    await press('ArrowDown');
    await focus('[data-spool="2"]');
    await change('state.spools = state.spools.filter(s => s.id !== 2)');
    await focus('[data-spool="1"]');
    await press('Escape');
    await focus('[data-colour]');
    await events([]);
  });

journey('Spool picker: losing the entire colour returns focus to the picker', 'pick', {},
  async ({ open, change, dialogs, focus, events }) => {
    await open('[data-colour]');
    await focus('[data-spool="1"]');
    await change('state.spools = state.spools.slice(2)');
    await dialogs(0);
    await focus('[data-colour], [data-spick=search]');
    await events([]);
  });

journey('Files: changing selection during an actual pending delete does not retarget or repeat it', 'backend', {},
  async ({ tabTo, press, focus, change, ev, dialogs, events }) => {
    await tabTo(row);
    await press('ArrowDown', 'Space', 'Delete');
    await focus(cancel);
    await press('Tab', 'Enter');
    await dialogs(0);
    assert.equal(await ev('storageFixture.busy'), true);
    await focus('[data-file=beta]');
    await press('ArrowDown', 'Space', 'Delete');
    await dialogs(0);
    await events([['remove', ['beta'], '']]);
    await change('finishDelete()');
    assert.equal(await ev('storageFixture.busy'), false);
    assert.deepEqual(await ev('[...storageFixture.selected]'), ['gamma']);
    await focus('[data-file=gamma]');
    await press('Enter');
    await events([['remove', ['beta'], ''], ['open', 'gamma']]);
  });

for (const action of ['move', 'delete']) {
  journey(`Files: an in-place removal retires a pending ${action} and its selection`, 'files', {},
    async ({ tabTo, press, change, dialogs, focus, events, ev }) => {
      await tabTo(row);
      await press('ArrowDown', 'Space');
      if (action === 'move') await press('Shift+F10', 'End', 'ArrowUp', 'Enter');
      else await press('Delete');
      await dialogs(1);
      await change('state.files.splice(1, 1)');
      await dialogs(0);
      await focus(row);
      assert.deepEqual(await ev('[...state.selected]'), []);
      await events([]);
    });
}

journey('Files: a replacement under the same id does not inherit permission to delete', 'files', {},
  async ({ tabTo, press, change, dialogs, focus, events, ev }) => {
    await tabTo(row);
    await press('Delete');
    await focus(cancel);
    await change('state.files = state.files.map(f => ({ ...f, sizeText: "12 KB" }))');
    await focus(cancel);
    await change('state.files = [{ id: "alpha", name: "replacement.gcode", size: 22 }]');
    if (await ev('!!document.querySelector("[role=dialog]")')) await press('Tab', 'Enter');
    await events([]);
    await dialogs(0);
    await focus(row);
  });

journey('Files: the card grid keeps a tab stop when its context menu loses the invoking card', 'files', {},
  async ({ tabTo, open, press, change, focus, events }) => {
    await open('[data-files-view=grid]');
    await tabTo(row);
    await press('ArrowRight', 'ContextMenu');
    await focus('[data-menu=copy]');
    await change('state.files.splice(1, 1)');
    await focus(row);
    await press('ArrowRight', 'Enter');
    await events([['open', 'gamma']]);
  });

journey('Folders: an in-place lock invalidates a destructive question', 'files', {},
  async ({ tabTo, press, change, dialogs, focus, events }) => {
    await tabTo('[data-folder=root]');
    await press('ArrowDown', 'Shift+F10', 'End', 'ArrowUp', 'Enter');
    await focus(cancel);
    await change('state.folders[1].locked = true');
    await dialogs(0);
    await focus('[data-folder=one]');
    await events([]);
  });

journey('Nested confirm: an asynchronous completion removes the trigger but leaves focus in the parent', 'confirm', { nested: true },
  async ({ open, press, change, focus, dialogs, events, ev }) => {
    await open('#launch');
    await open('#ask');
    await press('Tab', 'Enter');
    await events([['confirm']]);
    await change('state.trigger = false; state.open = false');
    await dialogs(1);
    assert.ok(await ev("document.activeElement.closest('[role=dialog]') !== null"));
    await events([['confirm'], ['closed']]);
    await press('Escape');
    await dialogs(0);
    await focus('#launch');
  });

for (const action of ['menu', 'move']) {
  journey(`Folders: a missing ${action} opener restores the tree instead of moving into the files`, 'files', {},
    async ({ tabTo, press, change, focus, dialogs, events }) => {
      await tabTo('[data-folder=root]');
      await press('ArrowDown', 'Shift+F10');
      if (action === 'move') await press('End', 'ArrowUp', 'ArrowUp', 'Enter');
      await focus(action === 'move' ? confirm : '[data-menu=rename]');
      await change('state.folders = state.folders.filter(f => f.id !== "one")');
      await dialogs(0);
      await focus('[data-folder=root]');
      await press('ArrowDown');
      await focus('[data-folder=two]');
      await events([]);
    });
}

journey('Files: replacing one pending target keeps only the unchanged files in the question', 'files', { selected: ['alpha', 'beta'] },
  async ({ tabTo, press, change, focus, events, ev }) => {
    await tabTo(row);
    await press('Delete');
    await focus(cancel);
    await change('state.files[1].modified = 20');
    assert.deepEqual(await ev(`[...document.querySelectorAll('[role=dialog] li')].map(n => n.textContent)`), ['alpha.gcode']);
    await press('Tab', 'Enter');
    await events([['delete', ['alpha']]]);
  });

for (const { scenario, full, move, target } of [
  { scenario: 'returns to Add', target: '[data-test=printer-add-name]' },
  { scenario: 'skips disabled inputs', full: true, target: '[data-test=printer-add]' },
  { scenario: 'respects newer focus', move: true, target: '[data-printer=p1] [data-test=printer-use]' },
]) {
  journey(`Printer list: delayed removal ${scenario}`, 'printers', { delayed: true, full },
    async ({ open, press, focus, events, change, dialogs }) => {
      await open(remove);
      await focus(cancel);
      await press('Tab', 'Enter');
      await dialogs(0);
      await focus(remove);
      if (move) { await press('Tab'); await focus(target); }
      await change('state.printers.splice(0, 1)');
      await focus(target);
      await events([['remove', 'p0']]);
    });
}

// A scroll offset is rounded to whole CSS pixels, while a bounding box can have fractional edges.
const onScreen = `(() => {
  const el = document.activeElement, b = el.getBoundingClientRect();
  return b.left >= -1 && b.right <= innerWidth + 1 && b.top >= -1 && b.bottom <= innerHeight + 1 &&
    el.contains(document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2));
})()`;

for (const [panel, opener, data] of [
  ['confirm', '#ask', { lead: 'W'.repeat(1600) }],
  ['storage', '#print', { files: [{ id: 'job', name: 'W'.repeat(480) + '.gcode' }], selected: ['job'] }],
]) {
  journey(`Restored focus: ${panel} opener remains visible after the page scrollbar returns`, panel, data,
    async ({ tabTo, press, focus, dialogs, ev, events }) => {
      await tabTo(opener);
      assert.ok(await ev('scrollY > 0'), 'The page needs to scroll to the opener');
      assert.ok(await ev(onScreen), 'Opener visible before the question');
      await press('Enter');
      await dialogs(1);
      await press('Escape');
      await dialogs(0);
      await focus(opener);
      assert.ok(await ev(onScreen), 'Opener visible after closing');
      await events(panel === 'confirm' ? [['cancel'], ['closed']] : []);
    });
}

journey('Files: narrow toolbar keeps the list and cards inside their grid', 'storage', {},
  async ({ tabTo, press, ev, focus, events }) => {
    for (const mode of ['list', 'grid']) {
      if (mode === 'grid') {
        await tabTo('[data-files-view=grid]');
        await press('Enter');
      }
      await tabTo('[data-file][tabindex="0"]');
      await press('End');
      await focus(mode === 'grid' ? '.oui-files-card[data-file=gamma]' : 'tr[data-file=gamma]');
      assert.ok(await ev(`(() => {
        const grid = document.querySelector('.oui-files-grid');
        return grid.scrollLeft === 0 && grid.scrollWidth <= grid.clientWidth + 1 &&
          [...grid.querySelectorAll('.oui-files-tools button, .oui-files-tools input, [data-file]')].every(el => {
            const b = el.getBoundingClientRect(), g = grid.getBoundingClientRect();
            return b.left >= g.left && b.right <= g.right;
          });
      })()`), mode);
    }
    await events([]);
  });

journey('Files: delete question shows the distinguishing suffix of each long name', 'files', {
  files: ['alpha', 'beta'].map((id, i) => ({ id, name: 'W'.repeat(145) + (i ? 'B' : 'A') + '.gcode' })),
  selected: ['alpha', 'beta'],
}, async ({ tabTo, press, focus, ev, events }) => {
  await tabTo(row);
  await press('Delete');
  await focus(cancel);
  assert.ok(await ev(`(() => {
    const names = [...document.querySelectorAll('[role=dialog] .oui-files-names li')];
    const content = document.querySelector('.oui-dialog-content');
    return content.scrollWidth <= content.clientWidth + 1 && names.length === 2 &&
      names.every((el, i) => el.textContent === state.files[i].name &&
        el.scrollWidth <= el.clientWidth + 1 && el.scrollHeight <= el.clientHeight + 1 &&
        el.clientHeight > 2 * parseFloat(getComputedStyle(el).lineHeight));
  })()`), 'Both full names wrap within the question');
  await press('Escape');
  await focus(row);
  assert.deepEqual(await ev('[...state.selected]'), ['alpha', 'beta']);
  await events([]);
});

for (const height of [360, 210]) {
  journey(`Confirm: readable warning and reachable actions at 140 × ${height}, scale 2`, 'confirm', {
    title: 'Переместить старые копии?', cancelLabel: 'Оставить', confirmLabel: 'Переместить',
    body: 'Переместить 987 копий старше 7 дней в папку восстановления плагина? Чтобы освободить место, удалите файлы из этой папки вручную.',
  }, async ({ size, change, open, ev, focus, press, events }) => {
    await size(140, height, 2);
    await change('document.documentElement.lang = "ru"');
    await open('#ask');
    await focus(cancel);
    assert.ok(await ev(`(() => {
      const dialog = document.querySelector('[role=dialog]'), content = dialog.querySelector('.oui-dialog-content');
      const body = content.querySelector('.oui-confirm-body');
      return content.clientHeight >= 2 * parseFloat(getComputedStyle(body).lineHeight) &&
        [dialog, content, body, ...dialog.querySelectorAll('button')].every(el => el.scrollWidth <= el.clientWidth + 1) &&
        (innerHeight > 210 || (dialog.scrollHeight > dialog.clientHeight && content.scrollHeight <= content.clientHeight + 1));
    })()`), 'The warning fits horizontally and the short window can scroll the entire dialog');
    for (const [key, target] of [['Tab', confirm], ['Shift+Tab', cancel]]) {
      await press(key);
      await focus(target);
      assert.ok(await ev(onScreen), target + ' must be fully visible and unobstructed');
    }
    await press('Escape');
    await focus('#ask');
    await events([['cancel'], ['closed']]);
  });
}
