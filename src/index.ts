import type { App } from 'vue';
import { palette } from './theme';
import { followPageLocale, type OuiLocale } from './components/locale';
import './base.css';

/** The page's language. The primitives' own texts (uiLocale) and the components' default texts come in every language of
 *  the family (OuiLocale). */
export type OrcaLocale = 'en' | 'pt-BR' | OuiLocale;
export type OrcaTheme = 'light' | 'dark';
export const UI_VERSION = '6.0.0';
export { UI_TEXT, uiLocale, type UiTexts } from './uiLocale';
// Shared components (./components) and primitives (./ui) are separate entries, so a page only pays for what it imports.
export { palette };
export { metrics } from './theme';

/** Sets the page's language and accent. The primitives are plain components, so there is no plugin to register. */
export function installOrcaUI(_app: App, locale: OrcaLocale, pluginAccent?: OrcaAccent): void {
  followPageLocale(locale);   // the default texts: this language, then <html lang> as the page switches
  if (pluginAccent) setOrcaAccent(pluginAccent);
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
// --oui-on-accent and --oui-accent-solid (the mark tile, with --oui-on-solid on it). base.css maps them to Tailwind colours.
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
