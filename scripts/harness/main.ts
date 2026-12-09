// The harness scripts/components.test.mjs builds: window.mount(name, props, events) mounts one foundation component with
// reactive props the test changes (window.props), and records what it emits in window.emitted.
import { createApp, defineComponent, h, reactive } from 'vue';
import { installOrcaUI } from '../../src';
import { OuiDashboard, OuiFileBrowser, OuiSetpoint, OuiSpoolPick } from '../../src/components';

const COMPONENTS = { OuiDashboard, OuiFileBrowser, OuiSetpoint, OuiSpoolPick } as const;
const Widget = defineComponent({ props: { config: Object }, setup: () => () => h('div', { style: 'height: 40px' }, 'widget') });
const w = window as unknown as Record<string, unknown>;
w.Widget = Widget;
w.emitted = [];
w.mount = (name: keyof typeof COMPONENTS, initial: Record<string, unknown>, events: string[]) => {
  const props = reactive({ ...initial });
  w.props = props;
  const on = Object.fromEntries(events.map(e => [`on${e[0].toUpperCase()}${e.slice(1)}`, (...args: unknown[]) => {
    (w.emitted as unknown[]).push([e, JSON.parse(JSON.stringify(args ?? null))]);
    const model = /^update:(.+)$/.exec(e);   // v-model: the page takes the value
    if (model) (props as Record<string, unknown>)[model[1]] = args[0];
  }]));
  const app = createApp({ setup: () => () => h(COMPONENTS[name] as never, { ...props, ...on, ref: (r: unknown) => { w.component = r; } }) });
  installOrcaUI(app, 'en');
  app.mount('#app');
};
