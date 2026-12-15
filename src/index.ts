import type { App } from 'vue';
import PrimeVue, { type PrimeVueConfiguration } from 'primevue/config';
import { OrcaPreset, palette } from './theme';
import { PRIMEUI_LICENSE } from './license';
import { followPageLocale, type OuiLocale } from './components/locale';
import { primeLocale } from './primeLocale';
import './base.css';

/** The page's language. PrimeVue's own texts (primeLocale) and the foundation's default texts come in every language of
 *  the family (OuiLocale). */
export type OrcaLocale = 'en' | 'pt-BR' | OuiLocale;
export type OrcaTheme = 'light' | 'dark';
export const UI_VERSION = '5.28.0';
export { PRIMEUI_LICENSE_EXPIRES } from './license';
export { PRIME_TEXT, primeLocale, type PrimeTexts } from './primeLocale';
// Shared components are a separate entry (./components) so a page only pays for the ones it imports.
export { OrcaPreset, palette };

export function primeVueOptions(locale: OrcaLocale): PrimeVueConfiguration {
  return {
    ripple: false,
    license: PRIMEUI_LICENSE,
    theme: { preset: OrcaPreset, options: { darkModeSelector: '.orca-dark', cssLayer: false } },
    // PrimeVue merges these over its English defaults, so a partial set is enough (its type lists every key as required).
    ...(primeLocale(locale) ? { locale: primeLocale(locale) as PrimeVueConfiguration['locale'] } : {}),
  };
}

// PrimeVue 5.0.5 bug: Tab's Home/End and arrow wrap-around read `$pcTabList.$refs.tabs`, but TabList 5
// renamed that element ref to `content`, so those keys throw. Alias it until PrimeVue fixes Tab.
const tabListRefsAlias = {
  mounted(this: { $options: { name?: string }; $refs: Record<string, unknown> }) {
    if (this.$options.name !== 'TabList' || 'tabs' in this.$refs) return;
    const refs = this.$refs;
    Object.defineProperty(refs, 'tabs', { configurable: true, enumerable: false, get: () => refs.content });
  },
};

export function installOrcaUI(app: App, locale: OrcaLocale, pluginAccent?: OrcaAccent): void {
  followPageLocale(locale);   // the components' default texts: this language, then <html lang> as the page switches
  if (pluginAccent) setOrcaAccent(pluginAccent);
  app.use(PrimeVue, primeVueOptions(locale));
  app.mixin(tabListRefsAlias);
}

/** The family's hues. Each plugin takes one as its identity accent (its mark, the active tab); all seven are available as icon and chip colours. */
export type OrcaAccent = 'teal' | 'sky' | 'cobalt' | 'violet' | 'magenta' | 'lime' | 'orange';
let accent: OrcaAccent = 'teal';

/** Sets the plugin's identity accent (once, at start-up) and re-applies the current theme if there is one. */
export function setOrcaAccent(next: OrcaAccent, root: HTMLElement = document.documentElement): void {
  accent = next;
  const theme = root.dataset.orcaUiTheme;
  if (theme === 'light' || theme === 'dark') applyOrcaTheme(theme, root);
}

// The host adapter owns detecting theme changes; this function applies its resolved mode.
// Every palette role becomes --oui-<role>. Surfaces are OrcaSlicer's neutral greys and the primary action is OrcaSlicer's
// teal, the same in every plugin. The plugin's accent only supplies --oui-accent (lines and text), --oui-accent-soft,
// --oui-on-accent and --oui-accent-solid (the mark tile, with --oui-on-solid on it). The preset reads these variables.
export function applyOrcaTheme(theme: OrcaTheme, root: HTMLElement = document.documentElement): void {
  root.classList.toggle('orca-dark', theme === 'dark');
  root.dataset.orcaUiTheme = theme;
  root.dataset.orcaUiAccent = accent;
  root.style.colorScheme = theme;
  const roles: Record<string, string> = palette[theme];
  const all: Record<string, string> = { ...roles, accent: roles[accent], accentSoft: roles[accent + 'Soft'], accentSolid: roles[accent + 'Solid'],
    onAccent: roles['on' + accent[0].toUpperCase() + accent.slice(1)] };
  for (const [name, color] of Object.entries(all)) root.style.setProperty(`--oui-${name.replace(/[A-Z]/g, c => '-' + c.toLowerCase())}`, color);
}
