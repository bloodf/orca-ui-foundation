# Migrating a plugin from 5.x to 6.0

6.0 replaces PrimeVue with the foundation's own primitives (Tailwind CSS v4, reka-ui, in the shadcn-vue manner). The palette, the theme functions, the `.oui-*` classes and the `Oui*` components keep their names.

## Build

```sh
npm uninstall primevue @primeuix/themes
npm install --save-exact reka-ui@2.12.0 clsx@2.1.1 tailwind-merge@3.7.3
npm install --save-exact --save-dev tailwindcss@4.3.5 @tailwindcss/vite@4.3.5
```

```ts
// vite.config.ts: tailwindcss() goes before vue()
import tailwindcss from '@tailwindcss/vite';
export default defineConfig({
  plugins: [tailwindcss(), vue(), viteSingleFile()],
  define: { __VUE_OPTIONS_API__: false }, // unless your own code uses the Options API
  build: { target: 'safari14', cssTarget: ['chrome111', 'safari16.4'] },
});
```

Without the Tailwind plugin `base.css` is not compiled. Every test build that imports the foundation needs it too.

Tailwind CSS v4 needs Safari 16.4, Chrome 111 or Firefox 128 (cascade layers, `@property`, `color-mix`).

`build.cssTarget` follows that floor while `build.target` (the JavaScript) may stay at `safari14`. Without it, a `safari14` target is used for CSS too, and logical properties (`inset-inline-start`, `border-start-start-radius` and the like) are rewritten into `:not(:lang(ae,…))` / `:lang(ae,…)` rule pairs. Their higher specificity beats the state rules that should override them. The foundation's own components use physical properties, so they build correctly either way; your own logical properties do not.

## Imports

| 5.x | 6.0 |
|---|---|
| `primevue/<name>` | `@orca-plugins/ui-foundation/src/ui/<Name>.vue` |
| `app.use(PrimeVue, primeVueOptions(locale))` | nothing: `installOrcaUI(app, locale, accent)` is all |
| `primeVueOptions`, `OrcaPreset`, `PRIMEUI_LICENSE_EXPIRES` | removed |
| `PRIME_TEXT`, `primeLocale(locale)` | `UI_TEXT`, `uiLocale(locale)` |

Primitives: `Button`, `InputText`, `Textarea`, `InputNumber`, `Checkbox`, `RadioButton`, `ToggleSwitch`, `SelectButton`, `Select`, `MultiSelect`, `Listbox`, `Menu`, `Popover`, `Dialog`, `DataTable`, `Column`, `VirtualScroller`, `ProgressBar`, `Message`, `Password`, `Slider`, `ColorPicker`, `IconField`, `InputIcon`, `InputGroup`, `InputGroupAddon`.

They cover the props, events and slots the plugins and the shared components use, not PrimeVue's whole API. A prop a primitive does not declare lands on its root element and does nothing. Type-check and run each screen.

- `Tabs`, `Toast`, `Tooltip`, `ContextMenu`, confirm services and filtering, pagination or multi-column sort in `DataTable` have no replacement. Toasts are `useToast` and `OuiToastHost`, as before.
- `pt` is read only for the parts a primitive lists in its props (for example `DataTable`: `table`, `tableContainer`, `thead`, `tbody`, `bodyRow`).
- When the focused element inside a modal `Dialog` is removed, focus moves to the dialog itself. 5.x left it on `<body>`: a check for `document.activeElement === document.body` must accept the dialog too.
- `Dialog` and `Menu` default to `modal` and `popup`. PrimeVue defaulted both to false: pass `:modal="false"` or `:popup="false"` where you relied on that.
- `Select`, `InputText` and the other sizes are `small` or unset. `Select size="large"` has no style of its own.

## Selectors

Component classes changed prefix: `.p-button` is `.oui-btn`, `.p-inputtext` is `.oui-input`, `.p-textarea` is `.oui-textarea`, `.p-dialog*` is `.oui-dialog*`, `.p-select*` is `.oui-select*`, `.p-multiselect*` is `.oui-multiselect*`, `.p-listbox*` is `.oui-listbox*` (`.p-listbox-list` is `.oui-listbox-list`), `.p-datatable*` is `.oui-datatable*`, `.p-checkbox` is `.oui-checkbox`, `.p-toggleswitch` is `.oui-switch`, `.p-radiobutton` is `.oui-radio`, `.p-togglebutton` is `.oui-selectbutton` items, `.p-progressbar*` is `.oui-progressbar*`. Read the primitive's template for an inner part; search your sources and tests for `\.p-`.

Every panel portaled into `<body>` (select, multiselect, popover, menu, colour picker, dialog) carries `data-oui-overlay="<kind>"`: use it to ask whether something is open over the page.

## CSS

- The foundation's styles sit in cascade layers. **A plugin's unlayered CSS now beats every primitive, whatever its specificity.** A broad rule such as `.row > .oui-btn { width: 100% }` also widens icon-only buttons, which PrimeVue's later-loaded styles used to protect. Narrow it (`:not(.oui-btn-icon-only)`).
- Preflight is loaded and then undone (`revert-layer`), so your own markup keeps the browser defaults it had. One exception: an element with `hidden` stays hidden even if your CSS gives it a `display`.
- Tailwind scans your project for class names. A class of yours that is also a utility (`grid`, `hidden`, `grow`, `container`, `table`, `ring`, `filter`, `transition`) now gets that utility too. It is harmless when your own rule sets the same property; otherwise rename your class.

## Looks the same as 5.28.0

- Text fields are 32.19 px high and small ones 24.8 px, as 5.x drew them.
- `.oui-mono` on an `InputText` or `Textarea` shows in the page font, as in 5.x (PrimeVue's font rule won there). Put the class on other elements for monospace.
- A `Select` whose chosen option reads the same as its `placeholder` is drawn muted, as in 5.x.
- 5.x loaded its base rules after the shared components' styles, so several component sizes and weights never applied (app bar name and tabs, panel titles, plain buttons in components, some margins). 6.0 removes those declarations or gives them the values 5.x rendered.

## Small visible differences

- The controls' marks (chevron, check, cross, spinner) are the foundation's own drawings.
- The foundation's controls position with `left` and `right`, so they do not mirror in a right-to-left page. None of the shipped locales is right-to-left.
