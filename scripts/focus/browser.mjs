// One sandboxed Chrome. Fresh browser context per case, no server, app or network.
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';
import vue from '@vitejs/plugin-vue';
import tailwindcss from '@tailwindcss/vite';
import { launch } from '../../testing/chrome.mjs';

export async function start() {
  const entry = fileURLToPath(new URL('./fixture.js', import.meta.url));
  const [bundle] = await build({ configFile: false, logLevel: 'silent', plugins: [tailwindcss(), vue()],
    define: { __VUE_OPTIONS_API__: false, __VUE_PROD_DEVTOOLS__: false, 'process.env.NODE_ENV': '"production"' },
    build: { write: false, lib: { entry, name: 'FocusFixture', formats: ['iife'] } } });
  const code = bundle.output.find(o => o.type === 'chunk').code;
  const css = bundle.output.find(o => o.fileName.endsWith('.css')).source;
  const browser = await launch({ args: ['--host-resolver-rules=MAP * ~NOTFOUND', '--disable-component-update', '--no-pings', '--disable-domain-reliability', '--disable-default-apps'] });
  return { close: browser.close, async mount(panel, initial = {}, width = 320, height = 640) {
    const p = await browser.newPage();
    try {
      await p.size(width, height);
      await p.call('Network.enable');
      await p.call('Network.setBlockedURLs', { urls: ['http://*', 'https://*', 'ws://*', 'wss://*', 'file://*'] });
      const { frameTree } = await p.call('Page.getFrameTree');
      await p.call('Page.setDocumentContent', { frameId: frameTree.frame.id, html:
        `<!doctype html><html lang="en"><meta charset="UTF-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; font-src data:; img-src data:"><style>${css}</style><body><div id="app"></div></body></html>` });
      const ev = p.evaluate;
      await ev(`window.inputTrust = [];
        for (const type of ['keydown', 'contextmenu']) addEventListener(type, e => inputTrust.push(e.isTrusted), true);`);
      await ev(`window.panel=${JSON.stringify(panel)};window.initial=${JSON.stringify(initial)};\n${code}\n;void 0`);
      await ev('document.fonts.ready.then(() => true)');
      const active = selector => ev(`document.activeElement.matches(${JSON.stringify(selector)})`);
      const key = async name => {
        const [code, modifiers] = name.startsWith('Shift+') ? [name.slice(6), 8] : [name, 0];
        const windowsVirtualKeyCode = keys[code];
        assert.ok(windowsVirtualKeyCode, 'Unknown key ' + code);
        const props = { code, key: code === 'Space' ? ' ' : code, windowsVirtualKeyCode, modifiers };
        const text = code === 'Enter' ? '\r' : code === 'Space' ? ' ' : '';
        await p.call('Input.dispatchKeyEvent', { ...props, type: text ? 'keyDown' : 'rawKeyDown', ...(text && { text, unmodifiedText: text }) });
        await p.call('Input.dispatchKeyEvent', { ...props, type: 'keyUp' });
      };
      const tabTo = async selector => {
        for (let i = 0; i < 20; i++) {
          if (await active(selector)) return;
          await key('Tab');
        }
        assert.fail('Tab did not reach ' + selector);
      };
      // Let Vue flush, then wait for both frames of a transition and any finite CSS animations.
      const settle = () => ev(`(async () => {
        const frame = () => new Promise(resolve => requestAnimationFrame(resolve));
        await frame(); await frame();
        await Promise.allSettled(document.getAnimations()
          .filter(a => a.effect.getTiming().iterations !== Infinity).map(a => a.finished));
        await frame();
      })()`);
      return { ...p, ev, key, active, tabTo, settle };
    } catch (error) { await p.close(); throw error; }
  } };
}
const keys = { Tab: 9, Enter: 13, Escape: 27, Space: 32, End: 35, Home: 36, ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40, Delete: 46, ContextMenu: 93, F2: 113, F10: 121 };
