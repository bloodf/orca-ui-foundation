// The start wizard's page (python/wizard.py) in headless Chrome, through the shared launcher (one browser): every step
// kind driven with a stand-in for OrcaSlicer's window.orca. node --test scripts/*.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromeSkip, launch } from '../testing/chrome.mjs';
import { writeFileSync as writeShot } from 'node:fs';

const PY = join(dirname(fileURLToPath(import.meta.url)), '..', 'python');
const skip = chromeSkip();

// Built by Python, as a plugin would: the spec of python/tests/test_wizard.py.
// steps: Python for a list of the spec's steps (by default all of them).
// wait: seconds the page waits for an action's answer (wizard.ACTION_WAIT).
function page(lang = 'en', theme = 'light', steps = 'S["steps"]', wait = null) {
  return execFileSync('python3', ['-c', `
import sys; sys.path.insert(0, sys.argv[1]); sys.path.insert(0, sys.argv[1] + "/tests")
import wizard, test_wizard
S = test_wizard.SPEC
${wait == null ? '' : `wizard.ACTION_WAIT = ${Number(wait)}`}
print(wizard.html_for(wizard.validate({**S, "steps": ${steps}}), sys.argv[2], sys.argv[3]))`, PY, lang, theme], { encoding: 'utf8' });
}

// window.orca: what the page posts goes to __sent; __reply(msg) answers as the plugin would.
const ORCA = `window.__sent = []; window.orca = { postMessage(m) { window.__sent.push(m.wizard); },
  onMessage(h) { window.__h = h; } }; window.__reply = m => window.__h({ wizard: m });`;

test('every step kind, with the plugin answering through window.orca', { skip }, async () => {
  const dir = mkdtempSync(join(tmpdir(), 'wizard-page-'));
  const b = await launch();
  try {
    const p = await b.newPage();
    await p.init(ORCA);
    const file = join(dir, 'wizard.html');
    writeFileSync(file, page());
    await p.goto(pathToFileURL(file).href);
    const ev = s => p.evaluate(s);
    const state = () => ev(`({ n: document.getElementById('n').textContent, t: document.getElementById('t').textContent,
      back: document.getElementById('back').disabled, next: document.getElementById('next').disabled,
      label: document.getElementById('next').textContent, text: document.getElementById('m').innerText })`);
    const sent = () => ev('window.__sent.splice(0)');
    const click = sel => ev(`document.querySelector(${JSON.stringify(sel)}).click()`);
    const lastRun = async () => (await sent()).filter(m => m.op === 'run').pop();

    // 1. info
    assert.deepEqual((await sent()).map(m => m.op), ['shown']);
    let s = await state();
    assert.deepEqual([s.n, s.t, s.back, s.next, s.label], ['Step 1 of 7', 'Welcome', true, false, 'Next']);
    assert.match(s.text, /One\.\s+Two\./);

    // 2. scan: the list comes from the plugin; nothing picked, nothing typed: Next waits
    await click('#next');
    let run = await lastRun();
    assert.equal(run.name, 'find');
    assert.equal((await state()).next, true);   // busy
    // a failed search says why and offers to search again; Back and Next keep the answer, the button asks anew
    await ev(`__reply({ op: 'result', id: ${run.id}, ok: false, text: 'Not allowed in OrcaSlicer' })`);
    assert.match((await state()).text, /Not allowed in OrcaSlicer/);
    assert.equal(await ev(`document.querySelector('main button.again').textContent`), 'Search again');
    await click('main button.again');
    run = await lastRun();
    assert.equal(run.name, 'find');
    assert.doesNotMatch((await state()).text, /Not allowed/);
    await ev(`__reply({ op: 'result', id: ${run.id}, ok: true, data: { items: [{ id: 'a', label: 'U1 at 192.0.2.10', detail: 'from the preset' }] } })`);
    s = await state();
    assert.match(s.text, /U1 at 192\.0\.2\.10\s+from the preset/);
    assert.equal(s.next, true);
    await click('input[type=radio]');
    assert.equal((await state()).next, false);
    // typing an address takes the pick off the radio; clearing it and picking the radio again works
    const type = v => ev(`(i => { i.value = ${JSON.stringify(v)}; i.dispatchEvent(new Event('input')); })(document.querySelector('main input[type=text]'))`);
    await type('192.0.2.20');
    assert.equal(await ev(`document.querySelector('input[type=radio]').checked`), false);
    await type('');
    assert.equal((await state()).next, true);
    await click('input[type=radio]');
    assert.equal((await state()).next, false);
    await type('192.0.2.20');
    await click('input[type=radio]');
    assert.equal(await ev(`document.querySelector('main input[type=text]').value`), '');
    await click('#next');
    run = await lastRun();
    assert.deepEqual([run.name, run.args], ['use_printer', { item: { id: 'a', label: 'U1 at 192.0.2.10', detail: 'from the preset' } }]);
    // a refused save keeps the list and "Search again", and does not search by itself
    await ev(`__reply({ op: 'result', id: ${run.id}, ok: false, text: 'Printer unreachable' })`);
    s = await state();
    assert.match(s.text, /U1 at 192\.0\.2\.10[\s\S]*Printer unreachable/);
    assert.equal(await ev(`document.querySelector('main button.again').textContent`), 'Search again');
    assert.deepEqual(await sent(), []);
    await click('#next');
    run = await lastRun();
    assert.equal(run.name, 'use_printer');
    await ev(`__reply({ op: 'result', id: ${run.id}, ok: true })`);

    // 3. check: a failing row keeps Next off until "Continue without checking"
    run = await lastRun();
    assert.equal(run.name, 'check');
    await ev(`__reply({ op: 'result', id: ${run.id}, ok: true, data: { rows: [{ label: 'Reachable', ok: false, detail: 'timed out' }] } })`);
    s = await state();
    assert.deepEqual([s.t, s.next], ['Connection', true]);
    assert.match(s.text, /Reachable\s+timed out\s+✕/);
    await click('label.sw input');
    assert.equal((await state()).next, false);
    await click('main button');   // Check again: the plugin answers all good
    run = await lastRun();
    await ev(`__reply({ op: 'result', id: ${run.id}, ok: true, data: { rows: [{ label: 'Reachable', ok: true }] } })`);
    s = await state();
    assert.equal(s.next, false);
    assert.doesNotMatch(s.text, /without checking/);
    await click('#next');

    // 4. permission
    s = await state();
    assert.deepEqual([s.t, s.next], ['Network', true]);
    await click('main button.pr');
    run = await lastRun();
    await ev(`__reply({ op: 'result', id: ${run.id}, ok: false, text: 'Refused in OrcaSlicer' })`);
    assert.match((await state()).text, /Refused in OrcaSlicer/);
    await click('main button.pr');
    run = await lastRun();
    await ev(`__reply({ op: 'result', id: ${run.id}, ok: true })`);
    s = await state();
    assert.deepEqual([s.next, await ev(`document.querySelector('main button').textContent`)], [false, 'Allowed']);
    await click('#next');

    // 5. form: values from the plugin, a required field, the save answer
    run = await lastRun();
    assert.equal(run.name, 'load');
    await ev(`__reply({ op: 'result', id: ${run.id}, ok: true, data: { values: { name: 'My U1', port: 7125, other: 1 } } })`);
    assert.equal(await ev(`[...document.querySelectorAll('input[type=text]')].map(i => i.value).join()`), 'My U1');
    await ev(`(i => { i.value = ''; i.dispatchEvent(new Event('input')); })(document.querySelector('input[type=text]'))`);
    await click('#next');
    assert.match((await state()).text, /Fill this in\./);
    assert.equal((await sent()).length, 0);
    await ev(`(i => { i.value = 'Shop U1'; i.dispatchEvent(new Event('input')); })(document.querySelector('input[type=text]'))`);
    assert.equal(await ev(`document.querySelector('select').value`), 'auto');   // no value given: the first option
    await ev(`(s => { s.value = 'expert'; s.dispatchEvent(new Event('change')); })(document.querySelector('select'))`);
    await click('label.sw input');   // the switch, on by default: off
    await click('#next');
    run = await lastRun();
    assert.deepEqual([run.name, run.args], ['save', { values: { pipeline: false, mode: 'expert', name: 'Shop U1', port: 7125 } }]);
    await ev(`__reply({ op: 'result', id: ${run.id}, ok: false, text: 'Name taken' })`);
    assert.match((await state()).text, /Name taken/);
    await click('#next');
    run = await lastRun();
    await ev(`__reply({ op: 'result', id: ${run.id}, ok: true })`);

    // 6. companions: rows from the mesh; text stays text; only the listing site is linked
    const asked = await sent();
    assert.deepEqual(asked, [{ op: 'companions', step: 'friends' }]);
    await ev(`__reply({ op: 'companions', step: 'friends', rows: [
      { id: 'spooler', name: 'Spooler', state: 'running', version: '0.40.0', open: 'window' },
      { id: 'kobracontrol', name: 'Kobra Control', state: 'absent', url: 'https://cloud.orcaslicer.com/p/59c786285255' },
      { id: 'x', name: '<img src=x onerror=alert(1)>', state: 'absent', url: 'https://evil.example/' },
      { id: 'y', name: 'Bridge', state: 'running', open: 'url', page_url: 'http://127.0.0.1:7125/' },
      { id: 'z', name: 'Far', state: 'running', open: 'url', page_url: 'https://evil.example/' },
      { id: 'w', name: 'Tabbed', state: 'running', open: 'tab' }] })`);
    s = await state();
    assert.match(s.text, /Spooler\s+0\.40\.0\s+Running/);
    assert.match(s.text, /Open the Tabbed tab\./);
    assert.match(s.text, /Kobra Control\s+Not running here\s+Get/);
    assert.equal(await ev(`document.querySelectorAll('main img').length`), 0);
    // no links: OrcaSlicer would load them in the guide's own window; the plugin opens the system browser
    assert.equal(await ev(`document.querySelectorAll('main a').length`), 0);
    await ev(`document.querySelectorAll('main button.lk').forEach(b => b.click())`);
    assert.deepEqual(await sent(), [{ op: 'open_url', url: 'https://cloud.orcaslicer.com/p/59c786285255' }, { op: 'open_url', url: 'http://127.0.0.1:7125/' }]);
    await ev(`__reply({ op: 'unopened', url: 'http://127.0.0.1:7125/' })`);   // OrcaSlicer refused the browser: the address to copy
    assert.match((await state()).text, /Couldn't open the browser\. The address: http:\/\/127\.0\.0\.1:7125\//);
    await click('main .row button');
    assert.deepEqual(await sent(), [{ op: 'open_companion', id: 'spooler' }]);
    await ev(`__reply({ op: 'opened', id: 'spooler', ok: true })`);
    assert.match((await state()).text, /Asked Spooler to open\./);

    // 7. done, Back and Finish
    await click('#next');
    s = await state();
    assert.deepEqual([s.n, s.label], ['Step 7 of 7', 'Finish']);
    await click('#back');
    assert.equal((await state()).t, 'Companions');
    assert.deepEqual(await sent(), []);   // companions already asked for: not again
    await click('#next');
    await click('#next');
    assert.deepEqual(await sent(), [{ op: 'finish' }]);
    await click('#skip');
    assert.deepEqual(await sent(), [{ op: 'skip' }]);

    // The companions panel alone (python: Wizard.open_companions): no step counter, no Skip or Back, Close.
    writeFileSync(file, execFileSync('python3', ['-c', `
import sys; sys.path.insert(0, sys.argv[1]); sys.path.insert(0, sys.argv[1] + "/tests")
import wizard, test_wizard
spec = wizard.validate(test_wizard.SPEC)
step = [s for s in spec["steps"] if s["kind"] == "companions"][0]
print(wizard.html_for({**spec, "panel": True, "steps": [step]}, "en", "light"))`, PY], { encoding: 'utf8' }));
    await p.goto(pathToFileURL(file).href);
    s = await state();
    assert.deepEqual([s.n, s.t, s.label, s.next], ['', 'Companions', 'Close', false]);
    assert.deepEqual(await ev(`[document.getElementById('skip').hidden, document.getElementById('back').hidden]`), [true, true]);
    assert.deepEqual((await sent()).map(m => m.op).sort(), ['companions', 'shown']);
    await click('#next');
    assert.deepEqual(await sent(), [{ op: 'close' }]);

    // Toolheads: on a step (with the art) and from a check action's answer; without the art, colour dots.
    const heads = (art, theme) => execFileSync('python3', ['-c', `
import sys; sys.path.insert(0, sys.argv[1])
import wizard
spec = wizard.validate({"id": "x", "version": 1, "title": "Heads", "steps": [
  {"id": "a", "kind": "info", "title": "Your toolheads", "heads": [{"colour": "#C12E1F", "label": "T1"}, {"colour": "#2B6CB0", "label": "T2"},
   {"colour": "#F2F2F2", "label": "T3"}, {"colour": None, "label": "T4"}]},
  {"id": "b", "kind": "check", "title": "Loaded", "action": "check"}]})
print(wizard.html_for(spec, "en", sys.argv[3], wizard.toolhead_art(sys.argv[2]) if sys.argv[2] else None))`,
      PY, art ? join(PY, '..', 'assets', 'toolhead') : '', theme], { encoding: 'utf8' });
    writeFileSync(file, heads(true, 'dark'));
    await p.size(640, 560);
    await p.goto(pathToFileURL(file).href);
    assert.deepEqual(await ev(`[...document.querySelectorAll('.hd')].map(d => [d.querySelector('small').textContent,
      getComputedStyle(d.querySelector('.fl')).backgroundColor, getComputedStyle(d.querySelector('.th')).backgroundImage.slice(0, 26)])`),
      [['T1', 'rgb(193, 46, 31)', 'url("data:image/webp;base6'], ['T2', 'rgb(43, 108, 176)', 'url("data:image/webp;base6'],
       ['T3', 'rgb(242, 242, 242)', 'url("data:image/webp;base6'], ['T4', 'rgba(0, 0, 0, 0)', 'url("data:image/webp;base6']]);
    assert.match(await ev(`getComputedStyle(document.querySelector('.fl')).webkitMaskImage`), /^url\("data:image\/webp/);
    if (process.env.WIZARD_SHOTS) writeShot(process.env.WIZARD_SHOTS + '/heads-dark.png', await p.screenshot());
    await click('#next');
    run = await lastRun();
    await ev(`__reply({ op: 'result', id: ${run.id}, ok: true, data: { heads: [{ colour: '#00FF00', label: 'T1' }], rows: [{ label: 'T1 PLA', ok: true }] } })`);
    assert.equal(await ev(`getComputedStyle(document.querySelector('.fl')).backgroundColor`), 'rgb(0, 255, 0)');
    writeFileSync(file, heads(true, 'light'));
    await p.goto(pathToFileURL(file).href);
    if (process.env.WIZARD_SHOTS) writeShot(process.env.WIZARD_SHOTS + '/heads-light.png', await p.screenshot());
    writeFileSync(file, heads(false, 'light'));
    await p.goto(pathToFileURL(file).href);
    assert.deepEqual(await ev(`[document.querySelectorAll('.th').length, [...document.querySelectorAll('.dot')].map(d => getComputedStyle(d).backgroundColor)]`),
      [0, ['rgb(193, 46, 31)', 'rgb(43, 108, 176)', 'rgb(242, 242, 242)', 'rgba(0, 0, 0, 0)']]);

    // theme "auto": the page follows prefers-color-scheme (Spooler has no host call for OrcaSlicer's dark mode).
    writeFileSync(file, page('en', 'auto'));
    for (const [scheme, colour] of [['dark', 'rgb(36, 36, 40)'], ['light', 'rgb(240, 240, 240)']]) {
      await p.call('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: scheme }] });
      await p.goto(pathToFileURL(file).href);
      assert.equal(await ev(`getComputedStyle(document.body).backgroundColor`), colour, scheme);
    }
    await p.call('Emulation.setEmulatedMedia', { features: [] });

    // Dark theme and another language.
    writeFileSync(file, page('pt_BR', 'dark'));
    await p.goto(pathToFileURL(file).href);
    s = await state();
    assert.deepEqual([s.n, s.label], ['Etapa 1 de 7', 'Avançar']);
    assert.equal(await ev(`getComputedStyle(document.body).backgroundColor`), 'rgb(36, 36, 40)');
    await p.close();
  } finally {
    await b.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

// Codex review 2026-12: another printer picked after its checks passed asks again; a form whose values can't be read
// is never saved with its defaults.
test('a new printer is checked again; a failed form load blocks Next', { skip }, async () => {
  const dir = mkdtempSync(join(tmpdir(), 'wizard-page-'));
  const b = await launch();
  try {
    const p = await b.newPage();
    await p.init(ORCA);
    const file = join(dir, 'wizard.html');
    writeFileSync(file, page());
    await p.goto(pathToFileURL(file).href);
    const ev = s => p.evaluate(s);
    const state = () => ev(`({ t: document.getElementById('t').textContent, next: document.getElementById('next').disabled,
      text: document.getElementById('m').innerText, inputs: document.querySelectorAll('main input, main select').length })`);
    const sent = () => ev('window.__sent.splice(0)');
    const click = sel => ev(`document.querySelector(${JSON.stringify(sel)}).click()`);
    const lastRun = async () => (await sent()).filter(m => m.op === 'run').pop();
    const reply = (run, o) => ev(`__reply(${JSON.stringify({ op: 'result', id: run.id, ...o })})`);
    const items = [{ id: 'a', label: 'U1 A' }, { id: 'b', label: 'U1 B' }];
    const use = async n => {   // on the scan step: pick item n and go on
      await click(`main label.row:nth-child(${n}) input`);
      await click('#next');
      const run = await lastRun();
      assert.deepEqual([run.name, run.args.item.id], ['use_printer', items[n - 1].id]);
      await reply(run, { ok: true });
    };

    await click('#next');
    await reply(await lastRun(), { ok: true, data: { items } });
    await use(1);
    let run = await lastRun();
    assert.equal(run.name, 'check');
    await reply(run, { ok: true, data: { rows: [{ label: 'Reachable', ok: true }] } });
    await click('#next');
    await click('main button.pr');
    await reply(await lastRun(), { ok: true });
    assert.deepEqual([(await state()).t, (await state()).next], ['Network', false]);

    // Back to the scan, another printer: its connection is checked anew and the permission asked again
    await click('#back');
    await click('#back');
    await use(2);
    run = await lastRun();
    assert.equal(run?.name, 'check');
    assert.equal((await state()).next, true);
    await reply(run, { ok: true, data: { rows: [{ label: 'Reachable', ok: true }] } });
    await click('#next');
    let s = await state();
    assert.deepEqual([s.t, s.next], ['Network', true]);
    assert.equal(await ev(`document.querySelector('main button.pr').disabled`), false);   // Allow, not Allowed
    // the same printer again keeps the answers
    await click('main button.pr');
    await reply(await lastRun(), { ok: true });
    await click('#back');
    await click('#back');
    await use(2);
    assert.deepEqual(await sent(), []);
    assert.equal((await state()).next, false);
    await click('#next');
    assert.deepEqual([(await state()).t, (await state()).next], ['Network', false]);
    await click('#next');

    // Form: the load fails: its error, no fields to fill, Next off; Try again loads again
    run = await lastRun();
    assert.equal(run.name, 'load');
    await reply(run, { ok: false, text: 'Permission denied' });
    s = await state();
    assert.match(s.text, /Permission denied/);
    assert.deepEqual([s.next, s.inputs], [true, 0]);
    await click('#next');
    assert.deepEqual(await sent(), []);   // nothing saved
    await click('main button.again');
    run = await lastRun();
    assert.equal(run.name, 'load');
    await reply(run, { ok: true, data: { values: { name: 'Mine' } } });
    s = await state();
    assert.equal(s.next, false);
    assert.doesNotMatch(s.text, /Permission denied/);
    assert.equal(await ev(`document.querySelector('input[type=text]').value`), 'Mine');
    await p.close();
  } finally {
    await b.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

// Codex review round 3: a guide whose last step is a form or a scan finishes once that step is saved.
test('a form or a scan as the last step finishes the guide', { skip }, async () => {
  const dir = mkdtempSync(join(tmpdir(), 'wizard-page-'));
  const b = await launch();
  try {
    for (const [steps, last] of [['[S["steps"][0], dict(S["steps"][4], load=None)]', 'form'], ['[S["steps"][0], S["steps"][1]]', 'scan']]) {
      const p = await b.newPage();
      await p.init(ORCA);
      const file = join(dir, `${last}.html`);
      writeFileSync(file, page('en', 'light', steps));
      await p.goto(pathToFileURL(file).href);
      const ev = s => p.evaluate(s);
      const sent = () => ev('window.__sent.splice(0)');
      const lastRun = async () => (await sent()).filter(m => m.op === 'run').pop();
      await ev(`document.getElementById('next').click()`);
      if (last === 'form') {
        await ev(`(i => { i.value = 'Mine'; i.dispatchEvent(new Event('input')); })(document.querySelector('main input[type=text]'))`);
      } else {
        const find = await lastRun();
        await ev(`__reply({ op: 'result', id: ${find.id}, ok: true, data: { items: [{ id: 'a', label: 'U1 A' }] } })`);
        await ev(`document.querySelector('main input[type=radio]').click()`);
      }
      assert.equal(await ev(`document.getElementById('next').textContent`), 'Finish', last);
      await ev(`document.getElementById('next').click()`);
      const save = await lastRun();
      assert.equal(save.name, last === 'form' ? 'save' : 'use_printer');
      await ev(`__reply({ op: 'result', id: ${save.id}, ok: true })`);
      assert.deepEqual((await sent()).map(m => m.op), ['finish'], last);
      await p.close();
    }
    // One action at a time: "Check again" or "Allow" clicked while one is pending asks nothing more.
    for (const [steps, button] of [['[S["steps"][2]]', 'main button:not(.again)'], ['[S["steps"][3]]', 'main button.pr']]) {
      const p = await b.newPage();
      await p.init(ORCA);
      const file = join(dir, 'one.html');
      writeFileSync(file, page('en', 'light', steps));
      await p.goto(pathToFileURL(file).href);
      const ev = s => p.evaluate(s);
      const runs = async () => (await ev('window.__sent.splice(0)')).filter(m => m.op === 'run');
      const first = await runs();
      if (first.length) await ev(`__reply({ op: 'result', id: ${first[0].id}, ok: true, data: { rows: [{ label: 'Reachable', ok: false }] } })`);
      await ev(`document.querySelector(${JSON.stringify(button)}).click()`);
      await ev(`document.querySelector(${JSON.stringify(button)}).click()`);
      assert.equal((await runs()).length, 1, steps);
      await p.close();
    }
  } finally {
    await b.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

// Review round 4: Search again forgets a printer no longer listed; a saved step shows no old error when you come back;
// a form saved with other values has the checks after it run again.
test('rescans, old errors and changed form values leave no stale state', { skip }, async () => {
  const dir = mkdtempSync(join(tmpdir(), 'wizard-page-'));
  const b = await launch();
  try {
    const open = async (name, steps) => {
      const p = await b.newPage();
      await p.init(ORCA);
      const file = join(dir, `${name}.html`);
      writeFileSync(file, page('en', 'light', steps));
      await p.goto(pathToFileURL(file).href);
      const ev = s => p.evaluate(s);
      const lastRun = async () => (await ev('window.__sent.splice(0)')).filter(m => m.op === 'run').pop();
      const reply = (run, o) => ev(`__reply(${JSON.stringify({ op: 'result', id: run.id, ...o })})`);
      const click = sel => ev(`document.querySelector(${JSON.stringify(sel)}).click()`);
      const state = () => ev(`({ t: document.getElementById('t').textContent, next: document.getElementById('next').disabled,
        text: document.getElementById('m').innerText })`);
      return { p, ev, lastRun, reply, click, state };
    };

    // Scan: A picked, Search again lists only B: nothing is picked and Next is off
    let x = await open('scan', '[S["steps"][1], S["steps"][0]]');
    await x.reply(await x.lastRun(), { ok: true, data: { items: [{ id: 'a', label: 'U1 A' }, { id: 'b', label: 'U1 B' }] } });
    await x.click('main label.row:nth-child(1) input');
    assert.equal((await x.state()).next, false);
    await x.click('main button.again');
    await x.reply(await x.lastRun(), { ok: true, data: { items: [{ id: 'b', label: 'U1 B' }] } });
    assert.equal((await x.state()).next, true);
    // a failed save, then a good one: back on the scan, the old error is gone
    await x.click('main label.row:nth-child(1) input');
    await x.click('#next');
    await x.reply(await x.lastRun(), { ok: false, text: 'Nope' });
    assert.match((await x.state()).text, /Nope/);
    await x.click('#next');
    await x.reply(await x.lastRun(), { ok: true });
    assert.equal((await x.state()).t, 'Welcome');
    await x.click('#back');
    assert.doesNotMatch((await x.state()).text, /Nope/);
    await x.p.close();

    // Form then check: a failed save's error goes once saved; other values saved run the check again
    x = await open('form', '[dict(S["steps"][4], load=None), S["steps"][2]]');
    const name = v => x.ev(`(i => { i.value = ${JSON.stringify(v)}; i.dispatchEvent(new Event('input')); })(document.querySelector('main input[type=text]'))`);
    await name('Mine');
    await x.click('#next');
    await x.reply(await x.lastRun(), { ok: false, text: 'Bad' });
    assert.match((await x.state()).text, /Bad/);
    await x.click('#next');
    await x.reply(await x.lastRun(), { ok: true });
    let run = await x.lastRun();
    assert.equal(run.name, 'check');
    await x.reply(run, { ok: true, data: { rows: [{ label: 'Reachable', ok: true }] } });
    assert.equal((await x.state()).next, false);
    await x.click('#back');
    assert.doesNotMatch((await x.state()).text, /Bad/);
    await name('Other');
    await x.click('#next');
    await x.reply(await x.lastRun(), { ok: true });
    run = await x.lastRun();
    assert.equal(run?.name, 'check');   // asked again, not the old pass
    assert.equal((await x.state()).next, true);
    await x.p.close();
  } finally {
    await b.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

// Review 2026-12-13 (FND-003, FND-004, FND-015, FND-026).
test('working line and timeout, companions feedback, worded check results, stale select values', { skip }, async () => {
  const dir = mkdtempSync(join(tmpdir(), 'wizard-page-'));
  const b = await launch();
  try {
    const p = await b.newPage();
    await p.init(ORCA);
    const file = join(dir, 'fable.html');
    const ev = s => p.evaluate(s);
    const sent = () => ev('window.__sent.splice(0)');
    const lastRun = async () => (await sent()).filter(m => m.op === 'run').pop();
    const status = () => ev(`document.getElementById('st').textContent`);
    const text = () => ev(`document.getElementById('m').innerText`);
    const tick = ms => new Promise(r => setTimeout(r, ms));

    // FND-003: "Working…" in the live status while an action runs; no answer in time is a failure and Back works again.
    writeFileSync(file, page('en', 'light', '[S["steps"][0], S["steps"][2]]', 0.4));
    await p.goto(pathToFileURL(file).href);
    assert.equal(await ev(`document.getElementById('m').hasAttribute('aria-live')`), false);
    assert.equal(await ev(`document.getElementById('st').getAttribute('aria-live')`), 'polite');
    await ev(`document.getElementById('next').click()`);
    let run = await lastRun();
    assert.equal(run.name, 'check');
    assert.equal(await status(), 'Working…');
    assert.equal(await ev(`document.getElementById('back').disabled`), true);
    await tick(700);
    assert.equal(await ev(`document.getElementById('back').disabled`), false);
    assert.match(await text(), /This is taking too long\. Try again\./);
    assert.equal(await status(), 'This is taking too long. Try again.');   // announced, not shown twice
    assert.equal(await ev(`document.getElementById('st').className`), 'vh');
    await ev(`__reply({ op: 'result', id: ${run.id}, ok: true, data: { rows: [{ label: 'Late', ok: true }] } })`);
    assert.doesNotMatch(await text(), /Late/);   // a late answer is dropped
    // FND-015: each check result is worded for assistive technology, the glyph hidden from it.
    await ev(`document.querySelector('main button:not(.again)').click()`);
    run = await lastRun();
    await ev(`__reply({ op: 'result', id: ${run.id}, ok: true, data: { rows: [{ label: 'Reachable', ok: true }, { label: 'Ports', ok: false }] } })`);
    assert.equal(await status(), '');
    assert.deepEqual(await ev(`[...document.querySelectorAll('main .chip')].map(c => [c.querySelector('[aria-hidden=true]').textContent, c.querySelector('.vh').textContent])`),
      [['✓', 'Passed'], ['✕', 'Failed']]);

    // FND-026: a loaded select value that is no longer an option shows and saves the first option.
    writeFileSync(file, page('en', 'light', '[S["steps"][4]]'));
    await p.goto(pathToFileURL(file).href);
    run = await lastRun();
    await ev(`__reply({ op: 'result', id: ${run.id}, ok: true, data: { values: { mode: 'removed', name: 'Mine' } } })`);
    assert.equal(await ev(`document.querySelector('select').value`), 'auto');
    await ev(`document.getElementById('next').click()`);
    run = await lastRun();
    assert.equal(run.args.values.mode, 'auto');

    // SPL-117: an empty required field is invalid and described by the error; the scan's choices are a labelled radio group.
    writeFileSync(file, page('en', 'light', '[dict(S["steps"][4], load=None), S["steps"][1]]'));
    await p.goto(pathToFileURL(file).href);
    await ev(`document.getElementById('next').click()`);
    assert.match(await text(), /Fill this in\./);
    assert.deepEqual(await ev(`[...document.querySelectorAll('[aria-invalid=true]')].map(i => [i.type, i.getAttribute('aria-describedby')])`), [['text', 'err']]);
    assert.equal(await ev(`document.getElementById('err').textContent`), 'Fill this in.');
    await ev(`(i => { i.value = 'Mine'; i.dispatchEvent(new Event('input')); })(document.querySelector('main input[type=text]'))`);
    await ev(`document.getElementById('next').click()`);
    run = await lastRun();
    await ev(`__reply({ op: 'result', id: ${run.id}, ok: true })`);
    run = await lastRun();
    await ev(`__reply({ op: 'result', id: ${run.id}, ok: true, data: { items: [{ id: 'a', label: 'U1 A' }, { id: 'b', label: 'U1 B' }] } })`);
    assert.deepEqual(await ev(`(g => [g.getAttribute('aria-label'), g.querySelectorAll('input[type=radio]').length])(document.querySelector('[role=radiogroup]'))`), ['Find your U1', 2]);

    // FND-004: a waiting line, a line for no rows, Check again asks anew, and an Open that could not be sent says so.
    writeFileSync(file, page('en', 'light', '[S["steps"][5]]'));
    await p.goto(pathToFileURL(file).href);
    assert.deepEqual((await sent()).filter(m => m.op === 'companions'), [{ op: 'companions', step: 'friends' }]);
    assert.match(await text(), /Working…/);
    await ev(`__reply({ op: 'companions', step: 'friends', rows: [] })`);
    assert.match(await text(), /No companion plugins found\./);
    await ev(`document.querySelector('main button.again').click()`);
    assert.deepEqual(await sent(), [{ op: 'companions', step: 'friends' }]);
    await ev(`__reply({ op: 'companions', step: 'friends', rows: [{ id: 'spooler', name: 'Spooler', state: 'running', open: 'window' }] })`);
    await ev(`document.querySelector('main .row button').click()`);
    assert.deepEqual(await sent(), [{ op: 'open_companion', id: 'spooler' }]);
    await ev(`__reply({ op: 'opened', id: 'spooler', ok: false })`);
    assert.match(await text(), /Couldn't ask Spooler to open\./);
    await p.close();
  } finally {
    await b.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

// An optional link on a form step (load answers data.link, the step's own "action" opens it): Open runs the action with
// nothing, Copy is local, the address sits in a read-only field, and the link never joins the form's values.
test('a form step shows an optional link: open through the action, copy locally, a read-only address', { skip }, async () => {
  const dir = mkdtempSync(join(tmpdir(), 'wizard-page-'));
  const b = await launch();
  try {
    const LINK = { url: 'https://example.com/login?t=1', open: 'Open in browser', copy: 'Copy link', copied: 'Link copied', manual: 'Select the address and copy it' };
    const file = join(dir, 'link.html');
    const tick = ms => new Promise(r => setTimeout(r, ms));
    const open = async (steps = '[dict(S["steps"][4], action="link")]', link = LINK, theme = 'light') => {
      const p = await b.newPage();
      await p.init(ORCA);
      writeFileSync(file, page('en', theme, steps));
      await p.goto(pathToFileURL(file).href);
      const ev = s => p.evaluate(s);
      const sent = () => ev('window.__sent.splice(0)');
      const lastRun = async () => (await sent()).filter(m => m.op === 'run').pop();
      const reply = (run, o) => ev(`__reply(${JSON.stringify({ op: 'result', id: run.id, ...o })})`);
      const click = sel => ev(`document.querySelector(${JSON.stringify(sel)}).click()`);
      const text = () => ev(`document.getElementById('m').innerText`);
      const name = v => ev(`(i => { i.value = ${JSON.stringify(v)}; i.dispatchEvent(new Event('input')); })(document.querySelector('main label.f input'))`);
      const clipboard = impl => ev(`Object.defineProperty(navigator, 'clipboard', { value: ${impl}, configurable: true })`);
      const load = await lastRun();
      assert.equal(load.name, 'load');
      await reply(load, { ok: true, data: { values: { name: 'Mine' }, ...(link === 'absent' ? {} : { link }) } });
      return { p, ev, sent, lastRun, reply, click, text, name, clipboard };
    };

    // The row: Open, Copy and the address, before the fields; native look in both themes, no overflow in a narrow window.
    let x = await open();
    assert.deepEqual(await x.ev(`[...document.querySelectorAll('#lb > *')].map(e => e.tagName + ':' + (e.tagName === 'INPUT' ? e.value : e.textContent))`),
      ['BUTTON:Open in browser', 'BUTTON:Copy link', 'INPUT:https://example.com/login?t=1']);
    assert.equal(await x.ev(`document.getElementById('lb').nextElementSibling.tagName`), 'LABEL');   // the fields follow it
    assert.deepEqual(await x.ev(`(i => [i.readOnly, i.getAttribute('aria-labelledby')])(document.querySelector('#lb input'))`), [true, 'lo']);
    await x.p.size(320, 560);
    assert.deepEqual(await x.ev(`[document.documentElement.scrollWidth <= innerWidth, document.getElementById('lb').getBoundingClientRect().right <= innerWidth,
      document.querySelector('#lb input').getBoundingClientRect().right <= innerWidth]`), [true, true, true]);
    await x.p.size(640, 560);

    // Copy without the clipboard API: the address is selected in the read-only field and the page says to copy it by hand;
    // nothing is asked of the plugin, and the edit stays.
    await x.name('Edited');
    await x.clipboard('undefined');
    await x.click('#lb button:nth-child(2)');
    assert.equal(await x.ev(`document.getElementById('lf').textContent`), LINK.manual);
    assert.equal(await x.ev(`document.getElementById('st').textContent`), LINK.manual);   // the live status says it too
    assert.deepEqual(await x.ev(`(i => [document.activeElement === i, i.selectionStart, i.selectionEnd])(document.querySelector('#lb input'))`), [true, 0, LINK.url.length]);
    assert.doesNotMatch(await x.text(), new RegExp(LINK.copied));
    assert.deepEqual(await x.sent(), []);
    // a denied write says the same, no success; a good one says "copied" after writing exactly the address
    await x.clipboard(`{ writeText: () => Promise.reject(new Error('denied')) }`);
    await x.click('#lb button:nth-child(2)');
    await tick(50);
    assert.equal(await x.ev(`document.getElementById('lf').textContent`), LINK.manual);
    await x.clipboard(`{ writeText: t => { window.__written = t; return Promise.resolve(); } }`);
    await x.click('#lb button:nth-child(2)');
    await tick(50);
    assert.equal(await x.ev(`document.getElementById('lf').textContent`), LINK.copied);
    assert.equal(await x.ev(`document.querySelectorAll('#lf').length`), 1);
    assert.equal(await x.ev(`window.__written`), LINK.url);
    assert.deepEqual(await x.sent(), []);

    // Open: the action runs with no arguments (no address, no values); one at a time; its text is shown; the edit stays.
    await x.click('#lo');
    await x.click('#lo');
    let sent = await x.sent();
    assert.equal(sent.length, 1);
    assert.deepEqual([sent[0].op, sent[0].name, sent[0].args], ['run', 'link', {}]);
    assert.equal(await x.ev(`document.getElementById('lo').disabled`), true);
    await x.reply(sent[0], { ok: true, text: 'Opened the browser' });
    assert.equal(await x.ev(`document.getElementById('lf').textContent`), 'Opened the browser');
    assert.equal(await x.ev(`document.querySelector('main label.f input').value`), 'Edited');
    assert.equal(await x.ev(`document.getElementById('lo').disabled`), false);
    // an answer with a new link replaces it; one with null (and a text) removes it, the form stays editable
    await x.click('#lo');
    await x.reply(await x.lastRun(), { ok: true, data: { link: { ...LINK, url: 'https://example.org/next' } } });
    assert.equal(await x.ev(`document.querySelector('#lb input').value`), 'https://example.org/next');
    await x.click('#lo');
    await x.reply(await x.lastRun(), { ok: false, text: 'Not signed in', data: { link: null } });
    assert.equal(await x.ev(`document.getElementById('lb')`), null);
    assert.match(await x.text(), /Not signed in/);
    assert.equal(await x.ev(`document.querySelector('main label.f input').value`), 'Edited');
    await x.p.close();

    // A refused save keeps the link; the saved values and the answer never carry it.
    x = await open();
    await x.click('#next');
    const save = await x.lastRun();
    assert.equal(save.name, 'save');
    assert.doesNotMatch(JSON.stringify(save), /example\.com|https:/);
    await x.reply(save, { ok: false, text: 'Name taken' });
    assert.match(await x.text(), /Name taken/);
    assert.equal(await x.ev(`document.querySelector('#lb input').value`), LINK.url);
    await x.p.close();

    // No link, or one that is not valid, shows nothing: other schemes, malformed or whitespace addresses, credentials,
    // missing or empty words, and a step without its own action (or one that is the save action).
    for (const bad of [{ ...LINK, url: 'http://example.com/' }, { ...LINK, url: 'https://' }, { ...LINK, url: 'https://a b.example/' },
      { ...LINK, url: 'https://user:pass@example.com/' }, { ...LINK, url: 'javascript:alert(1)' }, { ...LINK, url: 5 }, { ...LINK, open: '' },
      { ...LINK, copied: undefined }, { ...LINK, manual: 7 }, 'https://example.com/', [LINK], null, 'absent']) {
      x = await open(undefined, bad);
      assert.equal(await x.ev(`document.getElementById('lb')`), null, JSON.stringify(bad));
      assert.equal(await x.ev(`document.querySelector('main label.f input').value`), 'Mine');   // the form is unaffected
      await x.p.close();
    }
    for (const steps of ['[S["steps"][4]]', '[dict(S["steps"][4], action="save")]']) {
      x = await open(steps);
      assert.equal(await x.ev(`document.getElementById('lb')`), null, steps);
      await x.p.close();
    }
    x = await open(undefined, LINK, 'dark');   // the same row in the dark theme: readable colours from the page's tokens
    assert.deepEqual(await x.ev(`(i => [getComputedStyle(i).color, getComputedStyle(i).backgroundColor])(document.querySelector('#lb input'))`),
      ['rgb(239, 239, 240)', 'rgb(39, 39, 42)']);
    await x.p.close();
  } finally {
    await b.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test('focus inside a step stays inside it when the step redraws, also after waiting on an answer; focus outside is left alone', { skip }, async () => {
  const dir = mkdtempSync(join(tmpdir(), 'wizard-page-'));
  const b = await launch();
  try {
    const p = await b.newPage();
    await p.init(ORCA);
    const file = join(dir, 'wizard.html');
    writeFileSync(file, page());
    await p.goto(pathToFileURL(file).href);
    const ev = s => p.evaluate(s);
    const lastRun = async () => (await ev('window.__sent.splice(0)')).filter(m => m.op === 'run').pop();
    const reply = (run, o) => ev(`__reply(${JSON.stringify({ op: 'result', id: run.id, ...o })})`);
    const focused = () => ev(`(a => [document.getElementById('m').contains(a), a.tagName, a.type || a.id || ''])(document.activeElement)`);

    await ev(`document.getElementById('next').focus(); document.getElementById('next').click()`);
    await reply(await lastRun(), { ok: false, text: 'Not allowed' });
    assert.equal((await focused())[0], false);   // focus was in the footer: the redraw does not pull it into the step
    await ev(`(a => { a.focus(); a.click(); })(document.querySelector('main button.again'))`);   // empties the step while it searches
    await reply(await lastRun(), { ok: true, data: { items: [{ id: 'a', label: 'U1 A' }] } });
    assert.deepEqual(await focused(), [true, 'INPUT', 'radio']);
    await ev(`(a => { a.focus(); a.click(); })(document.querySelector('main button.again'))`);
    await reply(await lastRun(), { ok: false, text: 'Gone' });
    assert.deepEqual(await focused(), [true, 'INPUT', 'text']);   // no list now: the address field is the first control
  } finally {
    await b.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
