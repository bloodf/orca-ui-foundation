import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, readdirSync, existsSync, mkdirSync, readFileSync, utimesSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { acquireSlot, alive, chromeSkip, findChrome, sweepProfiles, workers } from '../testing/chrome.mjs';

const quiet = () => {};
const delay = ms => new Promise(r => setTimeout(r, ms));
const deadPid = () => { let p = 99999; while (alive(p)) p--; return p; };

test('5 concurrent launches share 4 slots: the fifth waits until one is released', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'chrome-slots-test-'));
  const order = [];
  const takes = Array.from({ length: 5 }, (_, i) => acquireSlot({ dir, max: 4, poll: 20, log: quiet }).then(s => { order.push(i); return s; }));
  await delay(150);
  assert.equal(order.length, 4, 'four slots taken');
  assert.equal(readdirSync(dir).length, 4);
  const first = await takes[order[0]];
  first.release();
  const fifth = await Promise.race([Promise.all(takes), delay(2000).then(() => null)]);
  assert.ok(fifth, 'the fifth got the released slot');
  assert.equal(readdirSync(dir).length, 4, 'never more than four');
  for (const s of fifth) s.release();
  assert.equal(readdirSync(dir).length, 0);
});

test('a slot held by a dead pid is reclaimed, a live one is not', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'chrome-slots-test-'));
  writeFileSync(join(dir, 'slot-0'), `${deadPid()} 0`);
  writeFileSync(join(dir, 'slot-1'), `${process.ppid} 0`);
  const s = await acquireSlot({ dir, max: 2, poll: 20, log: quiet });
  assert.equal(s.file, join(dir, 'slot-0'));
  s.release();
});

test('profiles of dead runs are swept, live ones kept', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'chrome-sweep-test-'));
  for (const [name, pid] of [['orca-page-test-dead', deadPid()], ['orca-page-test-live', process.pid], ['opc-cdp-dead', deadPid()], ['other-dead', deadPid()]]) {
    mkdirSync(join(dir, name)); writeFileSync(join(dir, name, 'orca-owner.pid'), String(pid));
  }
  await sweepProfiles(dir);
  assert.deepEqual(readdirSync(dir).sort(), ['orca-page-test-live', 'other-dead']);
});

test('WORKERS defaults to 2 and is clamped to 1..4', () => {
  const was = process.env.WORKERS;
  try {
    for (const [v, want] of [[undefined, 2], ['3', 3], ['9', 4], ['0', 2], ['x', 2]]) {
      if (v === undefined) delete process.env.WORKERS; else process.env.WORKERS = v;
      assert.equal(workers(), want, `WORKERS=${v}`);
    }
  } finally { if (was === undefined) delete process.env.WORKERS; else process.env.WORKERS = was; }
});

const skip = chromeSkip();

test('SIGTERM to the test process leaves no Chrome and no profile', { skip }, async () => {
  const script = `import { launch } from ${JSON.stringify(new URL('../testing/chrome.mjs', import.meta.url).href)};
    const b = await launch(); const p = await b.newPage(); await p.goto('data:text/html,<p>hi');
    console.log(JSON.stringify({ pid: b.pid, profile: b.profile })); setInterval(() => {}, 1000);`;
  const child = spawn(process.execPath, ['--input-type=module', '-e', script], { stdio: ['ignore', 'pipe', 'inherit'], env: { ...process.env, ORCA_CHROME_WS: '' } });
  let out = '';
  child.stdout.on('data', c => { out += c; });
  const deadline = Date.now() + 60_000;
  while (!out.includes('\n') && Date.now() < deadline) await delay(50);
  const { pid, profile } = JSON.parse(out);
  assert.ok(alive(pid) && existsSync(profile), 'Chrome running with its profile');
  child.kill('SIGTERM');
  await new Promise(r => child.once('exit', r));
  for (let i = 0; i < 50 && alive(pid); i++) await delay(100);
  assert.ok(!alive(pid), 'Chrome is gone');
  assert.ok(!existsSync(profile), 'profile removed');
  assert.equal(spawnSync('pgrep', ['-f', profile]).status, 1, 'no Chrome helper left with that profile');
});

test('a slot file still being written (empty: opened, not yet written) is not taken from its owner', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'chrome-slots-test-'));
  writeFileSync(join(dir, 'slot-0'), '');
  const s = await Promise.race([acquireSlot({ dir, max: 1, poll: 20, log: quiet }), delay(150).then(() => null)]);
  assert.equal(s, null, 'waits instead of stealing the slot');
  assert.equal(readFileSync(join(dir, 'slot-0'), 'utf8'), '');
});

test('an empty slot file left by a crash long ago is reclaimed', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'chrome-slots-test-'));
  writeFileSync(join(dir, 'slot-0'), '');
  const old = new Date(Date.now() - 60_000);
  utimesSync(join(dir, 'slot-0'), old, old);
  const s = await acquireSlot({ dir, max: 1, poll: 20, log: quiet });
  assert.equal(readFileSync(s.file, 'utf8'), `${process.pid} 0`);
  s.release();
});

test('a Chrome that exits at once: launch fails with its log, leaves no slot and no profile', { skip: process.platform === 'win32' && 'POSIX false' }, async () => {
  const { launch } = await import('../testing/chrome.mjs');
  const was = [process.env.CHROME, process.env.ORCA_CHROME_WS];
  process.env.CHROME = '/usr/bin/false'; delete process.env.ORCA_CHROME_WS;
  try { await assert.rejects(launch(), /did not start/); }
  finally {
    if (was[0] === undefined) delete process.env.CHROME; else process.env.CHROME = was[0];
    if (was[1] !== undefined) process.env.ORCA_CHROME_WS = was[1];
  }
  assert.equal(readdirSync(tmpdir()).filter(n => n.startsWith('orca-page-test-') && existsSync(join(tmpdir(), n, 'orca-owner.pid'))
    && readFileSync(join(tmpdir(), n, 'orca-owner.pid'), 'utf8') === String(process.pid)).length, 0);
});

test('one browser: pages, scripts, errors, trusted input, screenshots, attaching, and close', { skip }, async () => {
  const { launch } = await import('../testing/chrome.mjs');
  const was = process.env.ORCA_CHROME_WS;
  delete process.env.ORCA_CHROME_WS;
  const b = await launch({ args: ['--hide-scrollbars'] });
  try {
    const p = await b.newPage();
    await p.init(`window.__t = { acks: new Set(), n: 0 };
      window.ask = req => new Promise(r => { const id = ++__t.n; __cdp(JSON.stringify({ ...req, id }));
        const t = setInterval(() => { if (__t.acks.has(id)) { clearInterval(t); r(); } }, 5); });`);
    await p.goto('data:text/html,<input id=i><button id=b onclick="this.textContent=1">x</button><div id=k></div>'
      + '<script>addEventListener("keydown",e=>k.textContent+=e.key+(e.shiftKey?"+":""))</script>');
    assert.equal(await p.evaluate('1 + 1'), 2);
    await assert.rejects(p.evaluate('throw new Error("boom")'), /boom/);
    await assert.rejects(p.evaluate('throw 5'), /5|Uncaught/);
    await p.evaluate('i.focus()');
    await p.evaluate('ask({ op: "insert", text: "ab" })');
    await p.evaluate('ask({ op: "type", text: "c" })');
    assert.equal(await p.evaluate('i.value'), 'abc');
    for (const key of ['Tab', 'Escape', 'ArrowDown', 'F2']) await p.evaluate(`ask({ op: "key", key: "${key}", shift: ${key === 'Tab'} })`);
    assert.match(await p.evaluate('k.textContent'), /^.*Tab\+Escape.*ArrowDownF2$/);
    const box = await p.evaluate('(r => ({ x: r.x + 2, y: r.y + 2 }))(b.getBoundingClientRect())');
    await p.evaluate(`ask({ op: "clickAt", x: ${box.x}, y: ${box.y} })`);
    assert.equal(await p.evaluate('b.textContent'), '1');
    for (const type of ['mousePressed', 'mouseMoved', 'mouseReleased']) await p.evaluate(`ask({ op: "mouse", type: "${type}", x: 5, y: 5, held: ${type !== 'mouseMoved'} })`);
    await p.size(320, 200, 2);
    const png = await p.screenshot();
    assert.equal(png.subarray(1, 4).toString(), 'PNG');
    assert.equal(png.readUInt32BE(16), 640);
    process.env.ORCA_CHROME_WS = (await (await fetch(`http://127.0.0.1:${b.port}/json/version`)).json()).webSocketDebuggerUrl;
    const other = await launch();   // attaches to this browser instead of launching one
    const q = await other.newPage();
    await q.goto('data:text/html,<p>hi');
    assert.equal(await q.evaluate('document.querySelector("p").textContent'), 'hi');
    await other.close();
    assert.ok(alive(b.pid), 'attaching and closing does not stop the browser');
    await p.close();
  } finally {
    if (was === undefined) delete process.env.ORCA_CHROME_WS; else process.env.ORCA_CHROME_WS = was;
    await b.close();
    await b.close();   // twice: the same close
  }
  assert.ok(!alive(b.pid), 'Chrome stopped');
  assert.ok(!existsSync(b.profile), 'profile removed');
});

// A detached process (its own group, like the Chrome a launch starts) with these arguments; killed after the test.
function detached(t, args) {
  const child = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)', '--', ...args], { detached: true, stdio: 'ignore' });
  child.unref();
  t.after(() => { try { process.kill(-child.pid, 'SIGKILL'); } catch { /* gone */ } });
  // Our own child stays a zombie until reaped, so alive() can't tell: watch its exit instead.
  child.ended = new Promise(r => child.once('exit', () => r(true)));
  return child;
}
const endsWithin = (child, ms) => Promise.race([child.ended, delay(ms).then(() => false)]);

test('a dead run\'s Chrome pid now used by another program: the slot is reclaimed, the program is not killed', { skip: process.platform === 'win32' && 'POSIX groups' }, async t => {
  const dir = mkdtempSync(join(tmpdir(), 'chrome-slots-test-'));
  const other = detached(t, ['--not-chrome']);
  writeFileSync(join(dir, 'slot-0'), `${deadPid()} ${other.pid}`);
  const s = await acquireSlot({ dir, max: 1, poll: 20, log: quiet });
  assert.equal(s.file, join(dir, 'slot-0'));
  assert.equal(await endsWithin(other, 300), false, 'the unrelated program still runs');
  s.release();
});

test('a dead run\'s own Chrome (its profile in the command line) is killed with its group', { skip: process.platform === 'win32' && 'POSIX groups' }, async t => {
  const dir = mkdtempSync(join(tmpdir(), 'chrome-slots-test-'));
  const left = detached(t, [`--user-data-dir=${join(tmpdir(), 'orca-page-test-abc123')}`]);
  writeFileSync(join(dir, 'slot-0'), `${deadPid()} ${left.pid}`);
  const s = await acquireSlot({ dir, max: 1, poll: 20, log: quiet });
  assert.equal(await endsWithin(left, 2000), true, 'the left-behind Chrome is gone');
  s.release();
});

test('chromeSkip: skips locally without Chrome, throws when REQUIRE_CHROME=1', () => {
  const none = () => { throw new Error('Chrome/Chromium is needed'); };
  assert.equal(chromeSkip({}, none), 'no Chrome');
  assert.throws(() => chromeSkip({ REQUIRE_CHROME: '1' }, none), /Chrome\/Chromium is needed/);
  assert.equal(chromeSkip({ REQUIRE_CHROME: '1' }, () => '/bin/chrome'), false);
});
