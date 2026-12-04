// Unit tests of the toast store (src/components/toast.ts): node --test scripts/*.test.mjs
import { test, mock } from 'node:test';
import assert from 'node:assert/strict';

/** A fresh copy of the store (its state is per page), with a document double when `page` is given. */
async function store(page) {
  if (page) {
    page.listening = [];
    const listen = name => page.listening.push(name);
    globalThis.document = { visibilityState: 'visible', hasFocus: () => page.focus, addEventListener: listen };
    globalThis.window = { addEventListener: listen };
  }
  try { return await import(`../src/components/toast.ts?${Math.random()}`); }
  finally { delete globalThis.document; delete globalThis.window; }
}
const titles = t => t.toastList.list.map(x => x.title);

test('timeouts per tone; an error never leaves by itself; an action gets at least 8 s', async t => {
  mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  t.after(() => mock.timers.reset());
  const s = await store();
  const toast = s.useToast();
  toast.show({ title: 'info' });
  s.showToast({ tone: 'success', title: 'ok', timeout: 2000 });
  s.showToast({ tone: 'warn', title: 'warn' });
  s.showToast({ tone: 'error', title: 'err', timeout: 10 });
  assert.deepEqual(s.toastList.list.map(x => x.timeout), [5000, 2000, 8000, 0]);
  mock.timers.tick(2000);
  assert.deepEqual(titles(s), ['info', 'warn', 'err']);
  mock.timers.tick(3000);
  assert.deepEqual(titles(s), ['warn', 'err']);
  mock.timers.tick(3000);
  assert.deepEqual(titles(s), ['err']);
  mock.timers.tick(60_000);
  assert.deepEqual(titles(s), ['err']);
  toast.clear();
  assert.deepEqual(titles(s), []);
  s.showToast({ title: 'undo', action: { label: 'Undo', run() {} } });
  s.showToast({ title: 'sticky', timeout: 0 });
  assert.deepEqual(s.toastList.list.map(x => x.timeout), [s.TOAST_ACTION_TIMEOUT, 0]);
});

test('a key replaces its toast; past four the oldest quiet one goes, else the oldest', async () => {
  const s = await store();
  s.showToast({ title: 'a', key: 'k' });
  s.showToast({ title: 'b', key: 'k' });
  assert.deepEqual(titles(s), ['b']);
  s.clearToasts();
  s.showToast({ tone: 'error', title: 'e1' });
  s.showToast({ title: 'q1' });
  s.showToast({ title: 'act', action: { label: 'x', run() {} } });
  s.showToast({ tone: 'error', title: 'e2' });
  s.showToast({ title: 'new' });
  assert.deepEqual(titles(s), ['e1', 'act', 'e2', 'new']);
  s.showToast({ tone: 'error', title: 'e3' });
  assert.deepEqual(titles(s), ['e1', 'act', 'e2', 'e3']);
  s.showToast({ tone: 'error', title: 'e4' });
  assert.deepEqual(titles(s), ['act', 'e2', 'e3', 'e4']);
  s.clearToasts();
});

test('a held toast keeps the time it had left (at least a second)', async t => {
  mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  t.after(() => mock.timers.reset());
  const s = await store();
  const id = s.showToast({ title: 'held' });
  mock.timers.tick(4500);
  s.pauseToast(id);
  mock.timers.tick(60_000);
  assert.deepEqual(titles(s), ['held']);
  s.resumeToast(id);
  mock.timers.tick(999);
  assert.deepEqual(titles(s), ['held']);
  mock.timers.tick(1);
  assert.deepEqual(titles(s), []);
  s.pauseToast(999); s.resumeToast(999); s.dismissToast(999);   // unknown ids: nothing happens
});

test('the countdown holds while the page is hidden or unfocused and resumes after', async t => {
  mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  t.after(() => mock.timers.reset());
  const page = { focus: true };
  const s = await store(page);
  assert.deepEqual(page.listening, ['visibilitychange', 'focus', 'blur', 'pointerdown', 'keydown']);
  globalThis.document = { visibilityState: 'visible', hasFocus: () => page.focus };
  t.after(() => { delete globalThis.document; });
  s.showToast({ title: 'a' });
  mock.timers.tick(3000);
  page.focus = false;
  s.syncToastClock();
  s.syncToastClock();   // no change: nothing to do
  s.showToast({ title: 'b' });   // shown while away: waits too
  mock.timers.tick(60_000);
  assert.deepEqual(titles(s), ['a', 'b']);
  page.focus = true;
  s.syncToastClock();
  mock.timers.tick(2000);
  assert.deepEqual(titles(s), ['b']);
  mock.timers.tick(3000);
  assert.deepEqual(titles(s), []);
});
