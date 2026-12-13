// Unit tests of installBrowserHost (src/browserHost.ts) against a scripted fetch: node --test scripts/*.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';

const flush = () => new Promise(r => setTimeout(r, 0));

/** A fresh copy of the module (its state is per page), a window double and a scripted server. */
async function setup({ protocol = 'http:', orca, answer } = {}) {
  const mod = await import(`../src/browserHost.ts?${Math.random()}`);
  const calls = [];
  const polls = [];
  const win = {
    orca, location: { protocol },
    crypto: { getRandomValues: a => a.fill(171) },
    // Retry waits (at most 10 s) run at once; request deadlines (longer) are real timers that never hold the run open.
    setTimeout: (fn, ms) => setTimeout(fn, ms > 10000 ? ms : 0).unref(),
    clearTimeout: id => clearTimeout(id),
    fetch: async (path, init) => {
      calls.push({ path, init, body: JSON.parse(init.body) });
      if (answer) return answer(path, init);
      if (path === '/orca/poll') return new Promise(resolve => polls.push(resolve));
      return { status: 204, ok: true };
    },
  };
  return { mod, win, calls, polls };
}
const ok = messages => ({ status: 200, ok: true, json: async () => ({ messages }) });

test('not installed inside OrcaSlicer\'s plugin tab, nor for a page that is not served over http', async () => {
  const orca = { postMessage() {}, onMessage() {} };
  const a = await setup({ orca });
  assert.equal(a.mod.installBrowserHost({}, a.win), false);
  assert.equal(a.win.orca, orca);
  const b = await setup({ protocol: 'file:' });
  assert.equal(b.mod.installBrowserHost({}, b.win), false);
  assert.equal(b.mod.inBrowserHost(), false);
});

test('messages are posted in order with the session; the plugin\'s come from the poll', async () => {
  const { mod, win, calls, polls } = await setup();
  assert.equal(mod.installBrowserHost({}, win), true);
  assert.equal(mod.inBrowserHost(), true);
  const got = [];
  win.orca.onMessage(m => got.push(m));
  win.orca.postMessage({ type: 'hello', id: 1 });
  win.orca.postMessage({ type: 'lease' });
  await flush(); await flush();
  const posted = calls.filter(c => c.path === '/orca/message');
  assert.deepEqual(posted.map(c => c.body), [{ type: 'hello', id: 1 }, { type: 'lease' }]);
  assert.equal(posted[0].init.method, 'POST');
  assert.equal(posted[0].init.headers['X-Orca-Session'], 'ab'.repeat(16));
  assert.equal(posted[0].init.headers['Content-Type'], 'application/json');
  assert.equal(posted[0].init.headers['X-Api-Key'], undefined);   // OrcaSlicer's fetch wrapper adds it, never the page
  polls.shift()(ok([{ type: 'reply', id: 1, result: 'hi' }, { type: 'status' }]));
  await flush(); await flush();
  assert.deepEqual(got, [{ type: 'reply', id: 1, result: 'hi' }, { type: 'status' }]);
  assert.equal(mod.browserHostState(), 'connected');
  assert.equal(polls.length, 1);   // polls again at once
});

test('refused: the poll stops (no wrong-key lockout) and waiting requests get a reply', async () => {
  const { mod, win, calls } = await setup({ answer: () => ({ status: 401, ok: false }) });
  const states = [];
  mod.onBrowserHostState(s => states.push(s));
  mod.installBrowserHost({ offlineText: () => 'not answering' }, win);
  const got = [];
  win.orca.onMessage(m => got.push(m));
  win.orca.postMessage({ type: 'cmd', id: 3 });
  for (let i = 0; i < 5; i++) await flush();
  assert.deepEqual(states, ['refused']);
  assert.deepEqual(got, [{ type: 'reply', id: 3, error: 'not answering' }]);
  assert.equal(calls.filter(c => c.path === '/orca/poll').length, 1);
});

test('offline: the poll retries and connects again', async () => {
  let n = 0;
  const { mod, win } = await setup({
    answer: async path => {
      if (path !== '/orca/poll') throw new Error('down');
      n++;
      if (n < 3) throw new Error('down');
      if (n === 3) return ok([{ type: 'status' }]);
      return new Promise(() => {});
    },
  });
  const got = [];
  mod.installBrowserHost({}, win);
  win.orca.onMessage(m => got.push(m));
  win.orca.postMessage({ type: 'cmd', id: 9 });
  for (let i = 0; i < 30 && mod.browserHostState() !== 'connected'; i++) await new Promise(r => setTimeout(r, 5));
  assert.equal(mod.browserHostState(), 'connected');
  assert.deepEqual(got, [{ type: 'reply', id: 9, error: 'offline' }, { type: 'status' }]);
});

test('locked (429) or busy (503): the poll waits and tries again', async () => {
  let n = 0;
  const { mod, win } = await setup({
    answer: async path => {
      if (path !== '/orca/poll') return { status: 429, ok: false };
      n++;
      if (n === 1) return { status: 429, ok: false };
      if (n === 2) return { status: 503, ok: false };
      if (n === 3) return ok([{ type: 'status' }]);
      return new Promise(() => {});
    },
  });
  const got = [];
  mod.installBrowserHost({}, win);
  win.orca.onMessage(m => got.push(m));
  for (let i = 0; i < 30 && mod.browserHostState() !== 'connected'; i++) await new Promise(r => setTimeout(r, 5));
  assert.equal(mod.browserHostState(), 'connected');
  assert.deepEqual(got, [{ type: 'status' }]);
});

test('an offlineText that throws does not stop later messages from being sent', async () => {
  let down = true;
  const { mod, win, calls } = await setup({
    answer: async path => {
      if (path === '/orca/poll') return new Promise(() => {});
      if (down) throw new Error('down');
      return { status: 204, ok: true };
    },
  });
  mod.installBrowserHost({ offlineText: () => { throw new Error('no translation'); } }, win);
  win.orca.postMessage({ type: 'cmd', id: 1 });
  for (let i = 0; i < 5; i++) await flush();
  down = false;
  win.orca.postMessage({ type: 'cmd', id: 2 });
  for (let i = 0; i < 5; i++) await flush();
  assert.deepEqual(calls.filter(c => c.path === '/orca/message').map(c => c.body.id), [1, 2]);
});

test('edges: second install, throwing handlers and listeners, odd messages and answers', async () => {
  let n = 0, sent = 0;
  const { mod, win, calls } = await setup({
    answer: async path => {
      if (path === '/orca/message') return sent++ ? { status: 500, ok: false } : { status: 204, ok: true };
      if (++n === 1) return { status: 503, ok: false };
      if (n === 2) return { status: 200, ok: true, json: async () => ({ messages: 'not a list' }) };
      if (n === 3) return { status: 200, ok: true, json: async () => null };
      if (n === 4) return ok([{ type: 'status' }]);
      return new Promise(() => {});
    },
  });
  const states = [];
  const stop = mod.onBrowserHostState(() => { throw new Error('a listener\'s own problem'); });
  mod.onBrowserHostState(s => states.push(s));
  assert.equal(mod.installBrowserHost({}, win), true);
  assert.equal(mod.installBrowserHost({}, win), true);   // already installed
  const got = [];
  win.orca.onMessage('not a function');
  win.orca.onMessage(() => { throw new Error('the page\'s own problem'); });
  win.orca.onMessage(m => got.push(m));
  win.orca.postMessage(undefined);            // sent as null
  win.orca.postMessage({ type: 'cmd', id: null });   // no id: no reply when it fails
  win.orca.postMessage('text');
  win.orca.postMessage({ type: 'cmd', id: 0 });       // id 0 is an id
  for (let i = 0; i < 30 && mod.browserHostState() !== 'connected'; i++) await new Promise(r => setTimeout(r, 5));
  stop();
  await flush(); await flush();
  assert.equal(calls.filter(c => c.path === '/orca/message')[0].init.body, 'null');
  assert.deepEqual(got, [{ type: 'reply', id: 0, error: 'offline' }, { type: 'status' }]);
  assert.equal(states.at(-1), 'connected');
});

test('a refused message (403) or a locked plugin (429) gives the waiting reply and the state', async () => {
  for (const [status, state] of [[403, 'refused'], [429, 'offline']]) {
    const { mod, win } = await setup({ answer: async path => (path === '/orca/poll' ? new Promise(() => {}) : { status, ok: false }) });
    mod.installBrowserHost({ offlineText: () => 'gone' }, win);
    const got = [];
    win.orca.onMessage(m => got.push(m));
    win.orca.postMessage({ id: 'x' });
    for (let i = 0; i < 5; i++) await flush();
    assert.deepEqual([mod.browserHostState(), got], [state, [{ type: 'reply', id: 'x', error: 'gone' }]]);
  }
});

test('a message that never completes is lost after its deadline and does not hold back the next one (FND-006)', async () => {
  const { mod, win, calls } = await setup({ answer: (path, init) => {
    if (path === '/orca/poll') return new Promise(() => {});
    return JSON.parse(init.body).id === 1 ? new Promise(() => {}) : { status: 204, ok: true };
  } });
  mod.installBrowserHost({ messageTimeoutMs: 5, offlineText: () => 'Not sent' }, win);
  const got = [];
  win.orca.onMessage(m => got.push(m));
  win.orca.postMessage({ type: 'cmd', id: 1 });
  win.orca.postMessage({ type: 'cmd', id: 2 });
  for (let i = 0; i < 10; i++) await flush();
  assert.deepEqual(got, [{ type: 'reply', id: 1, error: 'Not sent' }]);
  assert.deepEqual(calls.filter(c => c.path === '/orca/message').map(c => c.body.id), [1, 2]);
  assert.ok(calls[0].init.signal, 'the request can be aborted');
});

test('a poll that hangs goes offline and polls again (FND-006)', async () => {
  let n = 0;
  // The first poll hangs, the second answers, the rest wait (as the plugin's long poll does).
  const { mod, win } = await setup({ answer: path => path !== '/orca/poll' ? { status: 204, ok: true }
    : ++n === 2 ? ok([]) : new Promise(() => {}) });
  mod.installBrowserHost({ pollTimeoutMs: 5 }, win);
  const states = [];
  mod.onBrowserHostState(s => states.push(s));
  for (let i = 0; i < 10; i++) await flush();
  assert.deepEqual(states.slice(0, 2), ['offline', 'connected']);
});

test('each poll acknowledges the last batch it got, so the plugin can send a lost one again (KBR-007)', async () => {
  const { mod, win, calls, polls } = await setup();
  mod.installBrowserHost({}, win);
  await flush();
  polls.shift()({ status: 200, ok: true, json: async () => ({ messages: [{ type: 'status' }], seq: 4 }) });
  await flush(); await flush();
  polls.shift()({ status: 200, ok: true, json: async () => ({ messages: [] }) });   // an older plugin: no seq
  await flush(); await flush();
  assert.deepEqual(calls.filter(c => c.path === '/orca/poll').map(c => c.body), [{ ack: 0 }, { ack: 4 }, { ack: 4 }]);
});
