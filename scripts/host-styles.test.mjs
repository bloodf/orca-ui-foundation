// OrcaSlicer's injected element styles go into the lowest cascade layer, so foundation 6's layered ones win.
// A small fake DOM; the computed styles in a real page are in scripts/dialog-stable.test.mjs. node --test scripts/host-styles.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';

// The sources import each other without extensions, and CSS and JSON, as Vite resolves them.
registerHooks({
  resolve(specifier, context, next) {
    if (specifier.endsWith('.css')) return { url: 'data:text/javascript,', shortCircuit: true };
    // Only for the sources: vue's own CommonJS requires resolve as usual.
    const ours = context.parentURL?.startsWith(new URL('../src/', import.meta.url).href);
    return next(ours && /^\.{1,2}\/(.*\/)?[^./]+$/.test(specifier) ? specifier + '.ts' : specifier, context);
  },
  load(url, context, next) {
    if (url.endsWith('.json')) return { format: 'module', source: 'export default ' + readFileSync(new URL(url), 'utf8'), shortCircuit: true };
    return next(url, context);
  },
});
const { installOrcaUI, layerHostStyles } = await import('../src/index.ts');

const HOST = 'button{color:#fff;background:teal}';
const WRAPPED = `@layer orca-host { ${HOST} }`;

// Mutation records are delivered in a microtask, as in a browser, so a callback that rewrote every time would never settle.
const registrations = [];   // { observer, node, options }
let observers = 0, callbacks = 0;
class FakeNode {
  children = []; parentNode = null; id = ''; writes = 0; #text = '';
  constructor(tag) { this.tag = tag; }
  get textContent() { return this.#text; }
  set textContent(value) {
    assert.ok(++this.writes < 50, 'the observer is looping');
    this.#text = String(value); changed(this);
  }
  contains(node) { return node === this || this.children.some(child => child.contains(node)); }
  append(node) { node.remove(); node.parentNode = this; this.children.push(node); changed(this); }
  prepend(node) { node.remove(); node.parentNode = this; this.children.unshift(node); changed(this); }
  remove() {
    const parent = this.parentNode; if (!parent) return;
    parent.children.splice(parent.children.indexOf(this), 1); this.parentNode = null; changed(parent);
  }
}
function changed(target) {
  for (const { observer, node, options } of registrations) {
    if (node === target || (options.subtree && node.contains(target))) observer.schedule();
  }
}
class FakeObserver {
  queued = false;
  constructor(callback) { this.callback = callback; observers++; }
  observe(node, options) {
    const at = registrations.find(r => r.observer === this && r.node === node);
    if (at) at.options = options; else registrations.push({ observer: this, node, options });
  }
  schedule() {
    if (this.queued) return;
    this.queued = true;
    queueMicrotask(() => { this.queued = false; callbacks++; this.callback([], this); });
  }
}
globalThis.Node = FakeNode;
globalThis.MutationObserver = FakeObserver;
const settled = () => new Promise(resolve => setImmediate(resolve));

function element(tag, id = '', text = '') {
  const node = new FakeNode(tag);
  node.id = id;
  if (text) node.textContent = text;
  return node;
}
function fakeDoc({ head = true } = {}) {
  const documentElement = element('html');
  const doc = {
    documentElement, head: null, dataset: {},
    createElement: tag => element(tag),
    getElementById(id) {
      const find = node => (node.id === id ? node : node.children.map(find).find(Boolean) ?? null);
      return find(documentElement);
    },
  };
  if (head) { doc.head = element('head'); documentElement.append(doc.head); }
  return doc;
}
const hostStyle = (css = HOST) => element('style', 'orca-plugin-defaults', css);
const all = node => [node, ...node.children.flatMap(all)];
const styles = doc => all(doc.documentElement).filter(node => node.tag === 'style');
const orders = doc => styles(doc).filter(node => node.id === 'oui-host-layer-order');
const options = node => registrations.filter(r => r.node === node).map(r => r.options);

test('the host\'s default styles move into a layer declared before all others', () => {
  const doc = fakeDoc(), host = hostStyle();
  doc.head.append(element('style', 'app', '@layer base { a { color: red } }'));
  doc.head.append(host);
  layerHostStyles(doc);
  assert.equal(host.textContent, WRAPPED);
  assert.equal(doc.head.children[0].id, 'oui-host-layer-order');
  assert.equal(doc.head.children[0].textContent, '@layer orca-host;');
});

test('calling it again wraps nothing twice and adds no second order statement or observer', async () => {
  const doc = fakeDoc(), host = hostStyle();
  doc.head.append(host);
  const before = observers;
  layerHostStyles(doc); layerHostStyles(doc); layerHostStyles(doc);
  await settled();
  assert.equal(host.textContent, WRAPPED);
  assert.equal(orders(doc).length, 1);
  assert.equal(observers - before, 1);
});

test('without the host\'s styles, or with an empty one, the page adds no <style>', async () => {
  const none = fakeDoc();
  layerHostStyles(none);
  const empty = fakeDoc();
  empty.head.append(hostStyle(''));
  layerHostStyles(empty);
  await settled();
  assert.equal(styles(none).length, 0);
  assert.equal(styles(empty).length, 1);
  assert.equal(styles(empty)[0].textContent, '');
});

test('a host style added, rewritten or replaced later in <head> is layered again, without looping', async () => {
  const doc = fakeDoc();
  layerHostStyles(doc);
  assert.deepEqual(options(doc.head), [{ childList: true, subtree: true, characterData: true }]);
  assert.deepEqual(options(doc.documentElement), []);
  let host = hostStyle();
  doc.head.append(host);
  await settled();
  assert.equal(host.textContent, WRAPPED);
  host.textContent = 'button{color:#000}';   // a theme switch
  await settled();
  assert.equal(host.textContent, '@layer orca-host { button{color:#000} }');
  host.remove();
  host = hostStyle();
  doc.head.append(host);
  await settled();
  assert.equal(host.textContent, WRAPPED);
  assert.equal(orders(doc).length, 1);
  const count = callbacks;
  await settled();
  assert.equal(callbacks, count, 'still being called with nothing changing');
});

test('a host style outside <head> is watched itself', async () => {
  const doc = fakeDoc(), host = hostStyle();
  doc.documentElement.prepend(host);
  layerHostStyles(doc);
  assert.equal(host.textContent, WRAPPED);
  assert.deepEqual(options(doc.documentElement), []);
  host.textContent = 'a{color:red}';
  await settled();
  assert.equal(host.textContent, '@layer orca-host { a{color:red} }');
});

test('with no <head> yet only the root\'s children are watched, then the <head> that arrives', async () => {
  const doc = fakeDoc({ head: false });
  layerHostStyles(doc);
  assert.deepEqual(options(doc.documentElement), [{ childList: true }]);
  doc.head = element('head');
  doc.documentElement.append(doc.head);
  await settled();
  const host = hostStyle();
  doc.head.append(host);
  await settled();
  assert.equal(host.textContent, WRAPPED);
});

test('installOrcaUI() layers the page\'s host styles', () => {
  const doc = fakeDoc(), host = hostStyle();
  doc.head.append(host);
  globalThis.document = doc;
  try {
    installOrcaUI({}, 'en');
    assert.equal(host.textContent, WRAPPED);
  } finally { delete globalThis.document; }
});
