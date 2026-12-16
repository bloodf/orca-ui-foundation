import { createApp } from 'vue';
// The foundation before the app, as every plugin imports it: base.css comes first and each component's own styles win.
import { installOrcaUI, applyOrcaTheme, type OrcaAccent, type OrcaLocale } from '../src';
import App from './App.vue';
import { lang, param } from './i18n';

// The screens' own text is English or pt-BR; any other ?lang (de, es, pl, zh-CN, cs, ru) shows the foundation's default texts in it.
const pageLang = param('lang', lang);
document.documentElement.lang = pageLang;
// ?font=system shows the page as it is without the optional brand face.
if (param('font', 'brand') === 'system') document.documentElement.style.setProperty('--oui-font', "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif");
document.body.classList.add('orca-ui');
// One accent hue per plugin: its tab is recognisable before anything is read.
export const ACCENTS: Record<string, OrcaAccent> = { kobra: 'violet', u1: 'cobalt', spooler: 'magenta', calc: 'lime', organizer: 'sky', embedder: 'teal' };
const app = createApp(App);
installOrcaUI(app, pageLang as OrcaLocale, ACCENTS[param('screen', 'kit').split('-')[0]] ?? 'teal');
applyOrcaTheme(param('theme', 'light') === 'dark' ? 'dark' : 'light');
app.mount('#app');
