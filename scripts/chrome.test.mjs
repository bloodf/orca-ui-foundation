import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, readdirSync, existsSync, mkdirSync, readFileSync, utimesSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { acquireSlot, alive, findChrome, sweepProfiles, workers } from '../testing/chrome.mjs';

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

let chrome = true;
try { findChrome(); } catch { chrome = false; }

test('SIGTERM to the test process leaves no Chrome and no profile', { skip: !chrome && 'no Chrome' }, async () => {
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
