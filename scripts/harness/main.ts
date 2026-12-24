// The harness scripts/components.test.mjs builds: window.mount(name, props, events) mounts one foundation component with
// reactive props the test changes (window.props), and records what it emits in window.emitted.
import { createApp, defineComponent, h, reactive } from 'vue';
import { installOrcaUI } from '../../src';
import { OuiCompanions, OuiDashboard, OuiFileBrowser, OuiLevel, OuiPanel, OuiPresetMatch, OuiPrinterList, OuiSettings, OuiSettingsPages, OuiSetpoint, OuiSlot, OuiSpoolPick } from '../../src/components';
import { Dialog, Message, MultiSelect, Password, Select } from '../../src/ui';

// OuiSettingsPages with a Message of the given severity on page "a".
const SettingsMessage = defineComponent({ props: { severity: String }, setup: props => () => h(OuiSettingsPages,
  { sections: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }], navLabel: 'Settings', errorLabel: 'has an error' },
  () => [h('section', { id: 'a' }, h(Message, { severity: props.severity as never }, () => 'Note')), h('section', { id: 'b' }, 'B')]) });
const COMPONENTS = { OuiCompanions, OuiDashboard, OuiFileBrowser, OuiLevel, OuiPanel, OuiPresetMatch, OuiPrinterList, OuiSettings, OuiSetpoint, OuiSlot, OuiSpoolPick,
  Dialog, MultiSelect, Password, Select, SettingsMessage } as const;
const Widget = defineComponent({ props: { config: Object }, setup: () => () => h('div', { style: 'height: 40px' }, 'widget') });
const w = window as unknown as Record<string, unknown>;
w.Widget = Widget;
w.emitted = [];
// slots: {name: text} for components that need one (a panel's actions).
// copies: that many instances in the one app (ids must differ between them).
w.mount = (name: keyof typeof COMPONENTS, initial: Record<string, unknown>, events: string[], slots: Record<string, string> = {}, copies = 1) => {
  const props = reactive({ ...initial });
  w.props = props;
  const on = Object.fromEntries(events.map(e => [`on${e[0].toUpperCase()}${e.slice(1)}`, (...args: unknown[]) => {
    (w.emitted as unknown[]).push([e, JSON.parse(JSON.stringify(args ?? null))]);
    const model = /^update:(.+)$/.exec(e);   // v-model: the page takes the value
    if (model) (props as Record<string, unknown>)[model[1]] = args[0];
  }]));
  const one = () => h(COMPONENTS[name] as never, { ...props, ...on, ref: (r: unknown) => { w.component = r; } },
    Object.fromEntries(Object.entries(slots).map(([k, text]) => [k, () => h('span', text)])));
  const app = createApp({ setup: () => () => (copies > 1 ? h('div', Array.from({ length: copies }, one)) : one()) });
  installOrcaUI(app, 'en');
  const at = document.createElement('div');
  document.body.appendChild(at);
  app.mount(at);
};
