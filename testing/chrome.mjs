// The one headless Chrome launcher for every Orca plugin's page tests and screenshot scripts, over the DevTools
// protocol (no Puppeteer/Playwright, no npm dependency).
//
// - At most 4 browsers on the machine, across repos and processes: launch() takes a slot file in
//   ~/.cache/orca-plugins/chrome-slots/ (ORCA_CHROME_SLOTS lowers the cap) and waits while all are taken.
//   A slot whose owner pid is dead is reclaimed, and the Chrome it left behind is killed (only while that pid is still
//   a Chrome with one of our profiles: a pid reused by another program is left alone).
// - One browser per run: workers are pages (each in its own browser context and window), never more browsers.
//   workers() reads WORKERS, default 2, at most 4.
// - Chrome runs in its own process group. Exit, SIGINT, SIGTERM, SIGHUP, an uncaught exception or an unhandled
//   rejection kill the group and remove the temporary profile; profiles left by dead runs are swept on launch.
// - ORCA_CHROME_WS=ws://127.0.0.1:<port>/devtools/browser/<id> uses that browser instead of launching one.
// Chrome always gets --use-mock-keychain --password-store=basic.
import { spawn, spawnSync, execFileSync } from 'node:child_process';
import { mkdtemp, readFile, readdir, rm, stat, readlink } from 'node:fs/promises';
import { existsSync, mkdirSync, openSync, writeSync, closeSync, readFileSync, unlinkSync, rmSync, writeFileSync, statSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';

export const MAX_BROWSERS = 4;
export const SLOT_DIR = join(homedir(), '.cache', 'orca-plugins', 'chrome-slots');
const PROFILE_PREFIXES = ['orca-page-test-', 'opc-cdp-'];
const OWNER_FILE = 'orca-owner.pid';

// --single-process is not used: in headless=new the browser dropped its DevTools connection when a page opened in a browser context
// (README, "Shared Chrome launcher"). --renderer-process-limit bounds the renderers instead.
export const FLAGS = ['--headless=new', '--use-mock-keychain', '--password-store=basic', '--no-first-run', '--no-default-browser-check',
  '--disable-extensions', '--disable-component-extensions-with-background-pages', '--disable-background-networking', '--disable-sync',
  '--disable-features=Translate,MediaRouter,OptimizationHints', '--renderer-process-limit=4', '--mute-audio',
  // Pages in other windows must run in real time (background throttling made setTimeout(10) take ~400 ms).
  '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows',
  '--allow-file-access-from-files', '--remote-debugging-port=0'];

const clamp = (n, fallback) => Math.min(MAX_BROWSERS, Math.max(1, Math.floor(Number(n)) || fallback));
/** Pages to run at once: WORKERS, default 2, between 1 and 4. */
export const workers = () => clamp(process.env.WORKERS, 2);
const delay = ms => new Promise(r => setTimeout(r, ms));

export function findChrome() {
  const env = process.env.CHROME;
  if (env) return env;
  for (const p of ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe', '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser']) {
    if (existsSync(p)) return p;
  }
  for (const name of ['google-chrome', 'chromium', 'chromium-browser']) {
    try { return execFileSync('which', [name], { encoding: 'utf8' }).trim(); } catch { /* next */ }
  }
  throw new Error('Chrome/Chromium is needed for the page tests: install it or set CHROME=/path/to/chrome');
}

// For node:test's { skip }: false when Chrome is found, else a reason to skip. With REQUIRE_CHROME=1 (set in CI) a
// missing Chrome throws instead, so the page tests cannot pass by skipping themselves.
export function chromeSkip(env = process.env, find = findChrome) {
  try { find(); return false; } catch (e) {
    if (env.REQUIRE_CHROME === '1') throw e;
    return 'no Chrome';
  }
}

export const alive = pid => {
  if (!(pid > 0)) return false;
  try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; }
};
// Windows has no process groups (a negative pid does nothing there): taskkill /T stops Chrome and its helpers.
const killTree = (pid, signal) => {
  if (!(pid > 0)) return;
  if (process.platform === 'win32') spawnSync('taskkill', ['/pid', String(pid), '/T', '/F'], { stdio: 'ignore' });
  else { try { process.kill(-pid, signal); } catch { /* gone */ } }
};
const killGroup = pid => killTree(pid, 'SIGKILL');

// ---- Slots: one file per running browser, "<owner pid> <chrome pid>". ----

const OUR_PROFILE = /--user-data-dir=\S*orca-page-test-/;
/** Whether pid is still a Chrome launch() started (its profile is in the command line), not a program that got the
 *  pid after it: on POSIX any process of its group (helpers can outlive the browser), on Windows the process itself.
 *  Unknown (ps or PowerShell missing) counts as no. */
export function ourChrome(pid) {
  if (!(pid > 0)) return false;
  if (process.platform === 'win32') {
    const filter = `ProcessId=${Math.floor(pid)}`;
    const out = spawnSync('powershell', ['-NoProfile', '-NonInteractive', '-Command',
      `(Get-CimInstance Win32_Process -Filter '${filter}').CommandLine`], { encoding: 'utf8', windowsHide: true }).stdout;
    return OUR_PROFILE.test(out ?? '');
  }
  const out = spawnSync('ps', ['-A', '-o', 'pgid=,args='], { encoding: 'utf8' }).stdout ?? '';
  return out.split('\n').some(line => {
    const [, group, args] = /^\s*(\d+)\s+(.*)$/.exec(line) ?? [];
    return Number(group) === pid && OUR_PROFILE.test(args);
  });
}

function tryTake(file) {
  try {
    const fd = openSync(file, 'wx');
    writeSync(fd, `${process.pid} 0`); closeSync(fd);
    return true;
  } catch (e) { if (e.code !== 'EEXIST') throw e; }
  let owner, chrome, age;
  try {
    [owner, chrome] = readFileSync(file, 'utf8').split(' ').map(Number);
    age = Date.now() - statSync(file).mtimeMs;
  } catch { return false; }
  // No owner yet: another process opened the slot and is writing its pid. Only an old one was left by a crash.
  if (alive(owner) || (!(owner > 0) && age < 10_000)) return false;
  // ponytail: read-then-unlink can race another process reclaiming the same dead slot within microseconds; worst case
  // one slot is briefly double-booked (5 browsers). Use a lock directory if that ever shows up.
  if (ourChrome(chrome)) killGroup(chrome);   // a pid reused by another program is left alone
  try { unlinkSync(file); } catch { /* another process reclaimed it */ }
  return false;   // retaken on the next pass with 'wx', so only one process wins it
}

/** Wait for a free slot in `dir` (at most `max`); returns { file, set(chromePid), release() }. */
export async function acquireSlot({ dir = SLOT_DIR, max = clamp(process.env.ORCA_CHROME_SLOTS, MAX_BROWSERS), poll = 250, log = console.error } = {}) {
  mkdirSync(dir, { recursive: true });
  let told = false;
  for (;;) {
    for (let i = 0; i < max; i++) {
      const file = join(dir, `slot-${i}`);
      if (tryTake(file) || tryTake(file)) {
        return {
          file,
          set(chromePid) { writeFileSync(file, `${process.pid} ${chromePid}`); },
          release() { try { if (readFileSync(file, 'utf8').startsWith(`${process.pid} `)) unlinkSync(file); } catch { /* gone */ } },
        };
      }
    }
    if (!told) { log(`waiting for a Chrome slot (${max} browsers already running on this machine; see ${dir})`); told = true; }
    await delay(poll);
  }
}

// ---- Cleanup of this process's browsers, whatever way it ends. ----

const live = new Set();   // { pid, profile, slot }
function cleanupSync() {
  for (const b of live) {
    killGroup(b.pid);
    try { rmSync(b.profile, { recursive: true, force: true }); } catch { /* best effort */ }
    b.slot?.release();
  }
  live.clear();
}
let hooked = false;
function hookExit() {
  if (hooked) return;
  hooked = true;
  process.on('exit', cleanupSync);
  for (const [sig, n] of [['SIGINT', 2], ['SIGTERM', 15], ['SIGHUP', 1]]) process.on(sig, () => { cleanupSync(); process.exit(128 + n); });
  for (const ev of ['uncaughtException', 'unhandledRejection']) process.on(ev, err => { console.error(err); cleanupSync(); process.exit(1); });
}

/** Remove temp profiles of runs that are gone: our owner file's pid, else Chrome's SingletonLock pid, is dead. */
export async function sweepProfiles(dir = tmpdir()) {
  let names;
  try { names = await readdir(dir); } catch { return; }
  for (const name of names.filter(n => PROFILE_PREFIXES.some(p => n.startsWith(p)))) {
    const path = join(dir, name);
    let pid = Number((await readFile(join(path, OWNER_FILE), 'utf8').catch(() => '')).trim());
    if (!pid) pid = Number((await readlink(join(path, 'SingletonLock')).catch(() => '')).split('-').pop());
    if (pid ? alive(pid) : Date.now() - ((await stat(path).catch(() => null))?.mtimeMs ?? Date.now()) < 10 * 60_000) continue;
    await rm(path, { recursive: true, force: true }).catch(() => {});
  }
}

// ---- Launch / connect. ----

/**
 * One browser for the run. `gpu`: software WebGL (SwiftShader) instead of --disable-gpu. `args`: extra Chrome flags.
 * Returns { port, newPage(), close() }; newPage() gives { call, events, init, goto, evaluate, size, screenshot, close }.
 */
export async function launch({ gpu = false, args = [] } = {}) {
  if (process.env.ORCA_CHROME_WS) return attach(process.env.ORCA_CHROME_WS);
  hookExit();
  await sweepProfiles();
  const slot = await acquireSlot();
  const entry = { pid: 0, profile: '', slot };
  live.add(entry);
  try {
    entry.profile = await mkdtemp(join(tmpdir(), 'orca-page-test-'));
    writeFileSync(join(entry.profile, OWNER_FILE), String(process.pid));
    const graphics = gpu ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : ['--disable-gpu'];
    const proc = spawn(findChrome(), [...FLAGS, ...graphics, ...args, `--user-data-dir=${entry.profile}`, 'about:blank'],
      { stdio: ['ignore', 'ignore', 'pipe'], detached: true });
    entry.pid = proc.pid;
    slot.set(proc.pid);
    let log = '';
    proc.stderr.on('data', c => { log = (log + c).slice(-4000); });
    proc.unref(); proc.stderr.unref?.();
    let port;
    // A fresh macOS runner verifies Chrome on first launch, which can take well over 6 s: wait up to 30 s, unless it exits.
    const deadline = Date.now() + 30_000;
    while (!port && Date.now() < deadline && proc.exitCode === null && proc.signalCode === null) {
      try { port = (await readFile(join(entry.profile, 'DevToolsActivePort'), 'utf8')).split('\n')[0]; } catch { await delay(20); }
    }
    if (!port) throw new Error('headless Chrome did not start: ' + log.slice(-500));
    const browser = await connect((await (await fetch(`http://127.0.0.1:${port}/json/version`)).json()).webSocketDebuggerUrl);
    let closed;
    return {
      port, pid: proc.pid, profile: entry.profile,
      newPage: () => openPage(port, browser),
      close: () => (closed ??= (async () => {
        browser.ws.close();
        proc.ref();   // keep the loop alive until Chrome has exited (it was unref'd so a forgotten close() cannot hang a run)
        killTree(proc.pid, 'SIGTERM');
        const exited = new Promise(r => (proc.exitCode !== null || proc.signalCode !== null ? r() : proc.once('exit', r)));
        if (await Promise.race([exited.then(() => true), delay(5000)]) !== true) killGroup(proc.pid);
        await exited;
        killGroup(proc.pid);   // helpers that outlived the browser
        proc.stderr.destroy();
        await rm(entry.profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
        slot.release();
        live.delete(entry);
      })()),
    };
  } catch (e) {
    killGroup(entry.pid);
    await rm(entry.profile, { recursive: true, force: true }).catch(() => {});
    slot.release(); live.delete(entry);
    throw e;
  }
}

async function attach(url) {
  const port = new URL(url).port;
  const browser = await connect(url);
  const pages = new Set();
  return {
    port,
    async newPage() { const p = await openPage(port, browser); pages.add(p); return p; },
    async close() { await Promise.all([...pages].map(p => p.close())); browser.ws.close(); },   // the browser is not ours to stop
  };
}

// One DevTools connection: call(method, params) answers by id; events go to `events` and the handlers.
async function connect(url) {
  const ws = new WebSocket(url);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  let next = 0;
  const waiting = new Map();
  const events = [];
  const handlers = new Set();
  ws.onmessage = ({ data }) => {
    const m = JSON.parse(data);
    if (m.id && waiting.has(m.id)) { const w = waiting.get(m.id); waiting.delete(m.id); m.error ? w.rej(new Error(JSON.stringify(m.error))) : w.res(m.result); return; }
    if (m.method) { events.push(m); handlers.forEach(h => h(m)); }
  };
  ws.onclose = () => { for (const w of waiting.values()) w.rej(new Error('DevTools connection closed')); waiting.clear(); };
  const call = (method, params = {}) => new Promise((res, rej) => { const id = ++next; waiting.set(id, { res, rej }); ws.send(JSON.stringify({ id, method, params })); });
  return { ws, call, events, handlers };
}

// Each page gets a browser context and a window of its own: tabs in one window share it, so only the newest is in
// front (the others get a few frames a second) and, being file: pages, they share one localStorage.
async function openPage(port, browser) {
  const { browserContextId } = await browser.call('Target.createBrowserContext', { disposeOnDetach: true });
  const { targetId } = await browser.call('Target.createTarget', { url: 'about:blank', browserContextId, newWindow: true });
  const { ws, call, events, handlers } = await connect(`ws://127.0.0.1:${port}/devtools/page/${targetId}`);
  await call('Page.enable');
  await call('Runtime.enable');
  await call('Runtime.addBinding', { name: '__cdp' });
  await call('Emulation.setFocusEmulationEnabled', { enabled: true });
  // Page-side helpers ask for trusted input through the binding; we answer by marking the request done.
  handlers.add(async m => {
    if (m.method !== 'Runtime.bindingCalled' || m.params.name !== '__cdp') return;
    const req = JSON.parse(m.params.payload);
    try { await input(call, req); } finally {
      await call('Runtime.evaluate', { expression: `window.__t.acks.add(${JSON.stringify(req.id)})` }).catch(() => {});
    }
  });
  return {
    call,
    events,
    async init(script) { await call('Page.addScriptToEvaluateOnNewDocument', { source: script }); },
    async goto(url) {
      const loaded = new Promise(r => { const h = m => { if (m.method === 'Page.loadEventFired') { handlers.delete(h); r(); } }; handlers.add(h); });
      await call('Page.navigate', { url });
      await loaded;
    },
    async evaluate(expression) {
      const r = await call('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
      if (r.exceptionDetails) {
        const d = r.exceptionDetails;
        throw new Error((d.exception && (d.exception.description || d.exception.value)) || d.text);
      }
      return r.result.value;
    },
    async size(width, height, scale = 1) { await call('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: scale, mobile: false }); },
    async screenshot() { return Buffer.from((await call('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })).data, 'base64'); },
    async close() { ws.close(); await browser.call('Target.disposeBrowserContext', { browserContextId }).catch(() => {}); },
  };
}

// Trusted input asked for by the page helpers: insert, type, key, clickAt, mouse.
async function input(call, req) {
  if (req.op === 'insert') await call('Input.insertText', { text: req.text });
  if (req.op === 'type') {   // real key events per character, like a keyboard (keydown/keypress/input)
    for (const ch of req.text) {
      await call('Input.dispatchKeyEvent', { type: 'keyDown', key: ch, text: ch, unmodifiedText: ch });
      await call('Input.dispatchKeyEvent', { type: 'keyUp', key: ch });
    }
  }
  if (req.op === 'key') {
    const k = KEYS[req.key] ?? { key: req.key, code: req.key, keyCode: 0 };
    const modifiers = req.shift ? 8 : 0;
    await call('Input.dispatchKeyEvent', { type: k.text ? 'keyDown' : 'rawKeyDown', modifiers, windowsVirtualKeyCode: k.keyCode, key: k.key, code: k.code,
      ...(k.text ? { text: k.text, unmodifiedText: k.text } : {}) });
    await call('Input.dispatchKeyEvent', { type: 'keyUp', modifiers, windowsVirtualKeyCode: k.keyCode, key: k.key, code: k.code });
  }
  if (req.op === 'clickAt') {
    // The pointer arrives before it presses, as a real one does: hover state and pointermove listeners see it.
    await call('Input.dispatchMouseEvent', { type: 'mouseMoved', x: req.x, y: req.y, button: 'none' });
    for (const type of ['mousePressed', 'mouseReleased']) await call('Input.dispatchMouseEvent', { type, x: req.x, y: req.y, button: 'left', clickCount: 1 });
  }
  if (req.op === 'mouse') {
    // One real mouse event: mousePressed, mouseMoved or mouseReleased. `held`: moving with the button down; a move
    // without `held` (the older drag helpers) is a drag step too.
    const moved = req.type === 'mouseMoved';
    const down = req.type === 'mousePressed' || (moved && (req.held ?? true));
    await call('Input.dispatchMouseEvent', { type: req.type, x: req.x, y: req.y, button: moved && !down ? 'none' : 'left', buttons: down ? 1 : 0, clickCount: moved ? 0 : 1 });
  }
}

const KEYS = {
  Tab: { key: 'Tab', code: 'Tab', keyCode: 9 }, Escape: { key: 'Escape', code: 'Escape', keyCode: 27 },
  Enter: { key: 'Enter', code: 'Enter', keyCode: 13, text: '\r' }, ArrowDown: { key: 'ArrowDown', code: 'ArrowDown', keyCode: 40 },
  ArrowUp: { key: 'ArrowUp', code: 'ArrowUp', keyCode: 38 }, Space: { key: ' ', code: 'Space', keyCode: 32, text: ' ' },
  Backspace: { key: 'Backspace', code: 'Backspace', keyCode: 8 },
};
