# Orca UI foundation 6.2.1 — Vue, reka-ui and Tailwind CSS

Repository: https://github.com/bloodf/orca-ui-foundation (MIT; third-party licences in `licenses/`).

## Using it in a plugin

Since 5.0.8 the plugins no longer vendor a copy in `ui/shared/`. They depend on a release tag of this repository:

```json
{ "dependencies": { "@orca-plugins/ui-foundation": "github:bloodf/orca-ui-foundation#v6.2.1" } }
```

npm and pnpm install it straight from GitHub (no registry, no build step: the package is TypeScript and Vue sources that the plugin's own Vite build compiles). Imports:

```ts
import { installOrcaUI, applyOrcaTheme } from '@orca-plugins/ui-foundation';
import Button from '@orca-plugins/ui-foundation/src/ui/Button.vue';
import { OuiPanel, OuiIcon } from '@orca-plugins/ui-foundation/src/components';
import { refresh } from '@orca-plugins/ui-foundation/src/icons';
```

`vue`, `reka-ui`, `clsx` and `tailwind-merge` are peer dependencies with caret ranges (the versions the foundation is built and tested with are its dev dependencies); each plugin pins exact versions itself in its own `ui/package.json`, so the page bundles one Vue. The plugin also needs `tailwindcss` and `@tailwindcss/vite`, with `tailwindcss()` before `vue()` in its Vite config (see `MIGRATION-6.0.md`). Type-check with `node node_modules/@orca-plugins/ui-foundation/scripts/vue-tsc.mjs --noEmit` (vue-tsc on the TypeScript 6 compiler; the plugin needs `vue-tsc` and `@typescript/typescript6` as dev dependencies). Copy every entry in `manifest.json`'s `notices` map into the plugin's licences directory. Each key is the destination filename and its value is relative to the Foundation package root. Verify the bytes against `files`. For older releases without this map, copy the root `LICENSE` as `Orca-UI-Foundation.txt` and keep all `licenses/*.txt` under their original names. Single-file plugins embed the full texts instead.

## Releasing

1. Change the sources on a branch; add a section at the top of this README saying what changed and what a plugin has to do.
2. Bump `version` in `package.json` and `UI_VERSION` in `src/index.ts` to the same number.
3. `npm ci --ignore-scripts && npm run build && npm run check && node scripts/check-release.mjs` (the build regenerates `src/icons.ts`, `licenses/` and `manifest.json`; commit them). `node scripts/shots.mjs` for screenshots of the reference gallery when the look changed.
4. Open a PR; CI runs the build and the check and fails if a regenerated file differs from what is committed. Merge it.
5. Check out the reviewed merge commit and verify that the release tag matches the new version in `package.json` with a leading `v`. Create and push that tag once. Never move a published tag.
6. Renovate in each plugin sees the new tag, opens a PR bumping `github:bloodf/orca-ui-foundation#v…` and its lockfile, and merges it itself when the plugin's CI is green. A release that raises the lowest `vue`, `reka-ui`, `clsx` or `tailwind-merge` version in the peer ranges also needs the plugin's own pins raised in the same PR (a plugin below the range fails the install, so that PR stays open for a person). A Renovate PR that changes a hashed file after a release needs a version bump to pass `scripts/check-release.mjs`.

Tags are releases: never move or delete a pushed tag; fix forward with a new version. `scripts/check-release.mjs` fails when the tag `v<version>` exists and `manifest.json` differs from that tag's (a hashed file changed under a released number, as a Renovate update after a release does): bump the version first. CI runs it as a warning on branches and as an error on a tag push, where the tag must also be `v<version>`.


Version 6.2.1 (2026-12-29): toolhead filament preset fixes in `python/filmatch.py` (and `python/slim/filmatch.py`). A plain filament no longer takes a filled preset ("Fiberon PA6-CF20" or "Snapmaker PA-CF" for Nylon): a CF, GF or ESD preset loses as many points as a filled filament's plain preset already did, so it is picked only when nothing plain fits, and `fillers()` counts ESD with CF and GF, so an ESD filament prefers an ESD preset. A support preset ("Bambu Support For PA/PET", "Snapmaker Breakaway Support For PLA") goes last unless the filament's subtype or type says support or breakaway, for the toolhead pick and for Spooler's parent pick. More special-line words count against a filament that lacks them (translucent, transparent, clear, full spectrum, eco, aero, ESD, metallic, neon, satin, starlight, celestial, luminous, UV and temp shift, pure, dynamic, impact, benchy, support, breakaway), so plain Snapmaker PLA, PLA+ and PETG take "Snapmaker PLA @U1" and "Snapmaker PETG @U1" again and plain Bambu PLA takes "Bambu PLA Basic". Plugins bump the tag and refresh their vendored `python/filmatch.py` or `python/slim/filmatch.py`.

Version 6.2.0 (2026-12-29): French translation. `fr` joins the family languages: `OUI_LOCALES`, `OUI_TEXT.fr` (the default texts), `UI_TEXT.fr` (the primitives' own texts), `OrcaLocale`, and the Python texts of the start wizard (`python/wizard.py`, its slim copy) and `python/projectsync.py` (French plurals: 0 and 1 are singular). Tags `fr`, `fr-FR`, `fr_FR` and `fr-CA` read as French. French pages stay in Manrope: the subset already has Latin-1 and œ Œ, so no `:lang(fr)` font rule; French texts use the no-break space U+00A0 before `: ; ? !` and inside « », never the narrow U+202F (not in the subset). Plugins that vendor `python/slim/wizard.py` or `python/projectsync.py` refresh their copy. Additive: plugins bump the tag and rebuild.

Version 6.1.2: presence writes respect mesh session ownership, preset ranking separates printer names from materials, and queued replies take priority over events. Refresh vendored mesh, filmatch and pagehost modules. Overlays adapt to small windows and keyboard users can operate selection controls. The manifest lists the Foundation MIT licence alongside all twelve third-party notices.

Version 6.1.1 (2026-12-24): accessibility and data fixes on top of 6.1.0. A selectable DataTable keeps one Tab stop (the first selected row) and a multiple selection without `dataKey` can be unselected after the data reloads; the Password eye, the Select clear button and the MultiSelect select-all box have their own names in every language (new `UI_TEXT` keys `aria.showPassword`, `aria.hidePassword`, `aria.clear`, `aria.selectAll`, `aria.unselectAll`); only an error or warning Message is an assertive alert (so an info Message no longer flags its OuiSettingsPages page); OuiAppBar keeps a Tab stop when `modelValue` names no tab; a Dialog closed from its mask emits `hide`. Python: the start wizard and `projectsync.py` speak Italian, the wizard keeps focus inside a step when it redraws, and a `matches.json` of the wrong shape is set aside as `.bad` instead of being overwritten; `filmatch.py` reads the Spoolman materials `HT-PLA` and `High Speed PLA` as PLA and `High Speed PETG` as PETG, so they find a parent preset again (OrcaSlicer's HT-PLA presets have the material PLA) while other materials keep their own. Plugins bump the tag, rebuild, and refresh vendored `python/wizard.py`, `python/projectsync.py` and `python/filmatch.py` (or their `python/slim/` copies).

Version 6.1.0 (2026-12-24): Italian translation. `it` joins the family languages: `OUI_LOCALES`, `OUI_TEXT.it` (the default texts), `UI_TEXT.it` (the primitives' own texts) and `OrcaLocale`. Tags `it`, `it-IT` and `it_IT` read as Italian. The Python texts (start wizard, `projectsync.py`) stay in English for Italian pages. Additive: plugins bump the tag and rebuild.

Version 6.0.0: PrimeVue is gone. The controls are the foundation's own primitives in `src/ui/` (Tailwind CSS v4 and reka-ui, in the shadcn-vue manner), with the same palette, metrics and `.oui-*` layout classes. **A breaking change for every plugin:** follow `MIGRATION-6.0.md`. No PrimeUI licence key is needed and `scripts/license-check.mjs`, `scripts/trim-prime-css.mjs` and `src/license.ts` are removed. No Python file changed.

Version 5.28.0 (2026-12-15): bug fixes on top of 5.27.0 and one optional link row on start wizard form steps. Plugins bump the tag, rebuild, and refresh vendored `python/pagehost.py` and `python/wizard.py` (or `python/slim/wizard.py`); no other Python file changed.

- The start wizard's form step can offer a link (optional, a plugin that does not use it changes nothing). The step declares `load` and its own `action` (another action than `save`). The `load` answer is `{"values": {...}, "link": {"url", "open", "copy", "copied", "manual"}}`: `url` is a whole `https://` address (no spaces, no credentials, at most 2000 characters) and the other four are the plugin's own words for the Open and Copy buttons and for the feedback after a copy and when the page cannot copy. A link that is missing or not valid shows nothing. The page shows, right above the fields, one row with an Open button, a Copy button and the address in a read-only field that selects itself on focus or click. Open runs `action` with no arguments (never the address or the form's values) and shows the answer's `text` as feedback; the plugin opens the browser itself. An answer carrying `data.link` (an object, or `null`) replaces or removes the link. Copy happens in the page on the click (`navigator.clipboard.writeText`) and sends nothing; where it is missing or refused, the whole address is selected in the field and the `manual` text says to copy it by hand. The link is not part of the form's values, of `save`, of the state file or of the log; it is dropped when the form reloads or an earlier choice changed, and it survives a refused `save`. Without it the form works as before.

- `pagehost`: a poll whose last answer was lost replays that batch first and no longer pushes the newest replies out of the bounded queue; one answer carries at most `QUEUE_MAX` messages and the rest wait for the next poll.
- `OuiMenu`: opens from a keydown as well as a click or contextmenu; focus starts on the first enabled item, or on the menu itself when every item is disabled; the menu stays inside the visible page, follows a dock that resizes while it is open, and wraps long labels; a disabled or stale item cannot be picked; Escape and Tab no longer reach outer handlers.
- `OuiFileBrowser`: menus capture their targets when they open and drop them when the file, folder or access changes; the delete permission is checked after the selection changes; keyboard focus stays visible across refreshes and notices and clear of the sticky app bar; Page Up and Page Down keep the focused row in view across partial rows; short and zoomed panes lay out without clipping.
- `OuiConfirm`, `OuiSpoolPick`: focus is kept while a dialog opens (internal `dialogFocus.ts`); Escape closes only the dialog it was pressed in; long confirmations stay legible and scroll in short views.
- `OuiDashboard`: a layout removal question or menu is retired when the name or index it named is reused, and a stale removal request is discarded.
- `OuiPrinterList`: a removal only applies to the printer the question named (a refreshed list may reuse an id), and focus returns to the list after one.
- `OuiToastHost`: actions wrap, stacked notices stay inside the viewport, and messages use the full width of a narrow zoomed dock.
- `OuiAppBar`: the fit is measured on the next frame, outside the resize observer's delivery.
- Tests: new unit and browser tests for focus, dialogs, menus, toasts, file browser keys and the dashboard, and a `pagehost` replay test.

Version 5.27.0 (2026-12-14): fixes from the review of 2026-12-13 (FND-001 to FND-030, and KBR-007, KBR-024, ORG-004 from the plugin reviews), a slim `filmatch.py` without the Open Filament Database part, and a build that fails 90 days before the PrimeUI key expires. Plugins bump the tag, rebuild, and refresh their vendored Python copies (`filmatch.py`, `mesh.py`, `wizard.py`, `pagehost.py`, `projectsync.py` and the `python/slim/` copies); the public API only grows. Plugins can delete their own PrimeVue locale tables (`primeLocale` covers them), U1 Control can drop `agent._ungraded`, and Kobra Control can pass `PageHost(connect_src=...)` instead of patching `pagehost.CSP`.

- `filmatch.generic_family` / `generic_filament_id` read a nylon grade as its nylon: `PA6`, `PA12`, `PA612`, `PAHT` are `PA`, `PA12-CF`, `PA6-CF`, `PAHT-CF` are `PA-CF`, `PPA6-CF` is `PPA-CF` (it was no family, so an empty id, which OrcaSlicer turns into Generic PLA). `projectsync.generic_preset` follows. A plugin can drop its own ungrading wrapper (U1 Control `agent._ungraded`).
- `filmatch`: the OFD fetch refuses redirects; a reader of the kept OFD index no longer waits while another thread fetches; a bundle install a user folder refuses leaves no empty bundle folder (and no user folder or lock it created).
- `pagehost.PageHost(..., connect_src=[...])` adds host sources (`https://*.example.com:*`, `wss://host`) to the page's `connect-src`; anything else raises `ValueError`. Kobra Control can stop patching `pagehost.CSP` at import. One poll may wait per page kept (`POLLS_MAX = SESSIONS_MAX = 4`), and a poll on a closed channel gets 503 (the page backs off) instead of an empty answer at once.
- `pagehost` / `browserHost` (KBR-007): a poll answer carries a `seq`, and the page's next poll sends `ack` (the last `seq` it got); a batch whose answer was lost comes again. A page built with an older foundation sends no `ack` and works as before. A page that has not polled for up to 10 minutes (`SESSION_KEEP`, a laptop asleep) keeps its replies; `active()` still counts 60 s.
- `filmatch` (KBR-024): an empty printer hint gives no preset the same-printer bonus (or the other-printer penalty); written files are synced to disk before they replace the old one.
- The build fails 90 days before the PrimeUI key in `src/license.ts` expires (`scripts/license-check.mjs`, in `npm run check`).
- `browserHost`: each message has a deadline (20 s, `messageTimeoutMs`) and each poll one (35 s, `pollTimeoutMs`): one request that never completes no longer holds back the rest; a timed-out message gets its error reply.
- `mesh`: one failing mailbox handler no longer drops the other requests of that beat; a peer entry with fields of the wrong shape reads as empty instead of raising.
- The start wizard: a finished guide reopened and closed stays finished; a running action shows "Working…" in a status line (now the only live region), and one with no answer in 120 s (`ACTION_WAIT`) fails with "Try again" so Back works again; the companions step shows a waiting line, "No companion plugins found.", Check again, and an error when Open could not be sent; check results are worded ("Passed" / "Failed") for screen readers; a loaded select value that is no longer an option becomes the first option. New texts in all eight languages.
- `primeVueOptions(locale)` passes PrimeVue's own texts for every language of the family (`PRIME_TEXT`, `primeLocale(locale)`, exported); plugins can delete their copies of those tables.
- Components: a plain reload of the same folder keeps an open rename or delete question in `OuiFileBrowser` (one about a file no longer listed goes); `OuiDashboard` moves focus into the Remove layout question and back, and closes it when only one layout is left; `OuiPresetMatch` closes its list on Escape and when focus leaves, and focuses the first candidate; `OuiDashboard`, `OuiSettings` and `OuiFileBrowser` ids are per instance (the fixed `#oui-dash-name` id is now `data-test="dash-name"`); `OuiSettings` says `aria-orientation="horizontal"` when its tabs are a strip; `OuiLevel` without a label is hidden from assistive technology (no unnamed meter in `OuiSlot`); `OuiPanel` has no empty heading when it has only actions; `OuiPrinterList` and `OuiCompanions` insert names with `$` as they are.
- `OuiFileBrowser` refuses a name already used in another case (`benchy.gcode` next to `Benchy.gcode`) on purpose: stricter than a printer's case-sensitive storage, right for a FAT-formatted USB stick. Documented in the component; no behaviour change.
- README: the peer dependencies are caret ranges (as `package.json` has them), not exact pins.
- Tests: `testing/chrome.mjs` exports `chromeSkip()`: the page tests skip without Chrome locally and fail with `REQUIRE_CHROME=1` (set in CI).
- The start wizard (SPL-117): a required field left empty is marked `aria-invalid` and described by the error; a search step's choices are a radio group labelled with the step's title.
- `python/slim/filmatch.py`: a slim copy of `filmatch.py` (no docstrings or comments, about 19 KB instead of 52 KB) without the Open Filament Database part (`ofd_*`, `rank_ofd`, `flatten_ofd`, `install_bundle`, `user_folders`, no `urllib`). U1 Control and Kobra Control, which no longer offer OFD, vendor it instead of the full module; Spooler keeps the full one, whose API is unchanged. Their tests of `install_bundle` and `OFD_ORIGIN` go with it.
- Lucide icons updated to 1.91.0 (`lucide-static`), icons regenerated.

Version 5.26.1 (2026-12-11): review rounds 4 to 6 fixes. Plugins bump the tag, rebuild, and refresh their vendored Python copies (`filmatch.py`, `mesh.py`, `wizard.py` and the `python/slim/` copies); no API change.

- The mesh data folder is only taken from an `orca_plugins` folder inside OrcaSlicer's data directory.
- `OuiFileBrowser`: file actions are locked while a folder loads, nothing is selectable from another folder's files while one loads, and a folder opened before a file list is read correctly.
- Fixes from review rounds 4, 5 and 6 (#101 to #104), including a wizard test that no longer unloads a wizard that is not ready.
- Lucide icons updated to 1.90.0 (`lucide-static`), icons regenerated.

Version 5.26.0 (2026-12-09): review round 3 fixes. Plugins bump the tag, rebuild, and refresh their vendored Python copies (`filmatch.py`, `mesh.py`, `wizard.py` and the `python/slim/` copies); no API change.

- `filmatch.remember()` never replaces a matches file it couldn't read, or one of another version (it raises `OSError`; catch it as for a failed save). A damaged file is kept as `<file>.bad` once the new one is written.
- `filmatch`, `mesh` and `wizard` retry a file replace that Windows refuses while another window holds the file.
- The start wizard:
  - It finishes when its last step is a form or a search.
  - It runs one action at a time.
  - `Wizard.close()` from the plugin (on unload, OrcaSlicer quitting) no longer counts as skipped, so the guide shows again next time. The window's own close button still skips.
- `OuiFileBrowser`: a rename or new folder begun before `readonly`, and a folder drag under way then, change nothing.

Version 5.25.0 (2026-12-09): fixes from two review rounds, and links that never open inside OrcaSlicer. What a plugin has to do when it bumps the tag:

- Bind the link events. OrcaSlicer loads any link in the plugin's own tab, navigating the page away, so links no longer open themselves. `OuiRequirement` emits `@open` (its install address); `OuiCompanions` emits `@get` (a companion's Orca Cloud listing) and `@page` (a companion's `127.0.0.1` page). Bind each to the plugin's open-in-system-browser command; without a listener the address is shown as text to copy. The start wizard posts `open_url` and opens only an Orca Cloud listing or a local page (`Wizard(open_url=...)` replaces the opener; a failure shows the address).
- Update tests that match changed text. `projectsync` words `add_slots` with plural forms (no more "slot(s)"); `OuiSpoolPickLabels.spools` takes a plural function `(n) => string` as well as a string. New default texts: `files.rename`, `files.refresh`, `common.unknown`.
- Refresh vendored Python copies (`python/mesh.py`, `python/wizard.py`, their `python/slim/` copies, `projectsync.py`) the way earlier bumps did.

Fixes, no change needed: the wizard declares the page's language in `<html lang>`, keeps the list and "Search again" after a refused save, clears a picked printer when an address is typed, and starts a select with no value on its first option. Russian, Polish and Czech pages use the system font throughout (the Manrope subset is Latin-only), with Linux fallbacks in `--oui-font`. `Mesh`: a beat racing `leave()` no longer marks the presence active, an `update()` racing `leave()` or from an unloaded instance no longer rewrites the entry, and `leave()` then `join()` + `start()` keeps exactly one beat (a plugin's own workaround for that can go). `OuiSetpoint` sends nothing when the row turned disabled or invalid, or the field changed, while `validate` was pending. `OuiFileBrowser` confirmations check `readonly` again and close when it turns on. `OuiSpoolPick`'s dialog follows `spools` and never picks a spool that left it. `OuiDashboard` keeps each layout when switching during an edit. `toolheadSvg` keeps a `$` in its label as text.

Version 5.24.0 (2026-12-09): Russian translation. `ru` joins the family languages: `OUI_LOCALES`, `OUI_TEXT.ru` (the default texts), `OrcaLocale`, and the Python texts of the start wizard (`python/wizard.py`, `python/slim/wizard.py`) and of `python/projectsync.py`. Tags `ru`, `ru-RU` and `ru_RU` read as Russian. Gallery: `?screen=parts&lang=ru`. Additive: plugins bump the tag and rebuild; a plugin that ships Russian gets the foundation's texts in it with no other change.

Version 5.23.0 adds `OuiFleet`, every saved printer at once for a plugin that drives several: one card per printer in a responsive grid (name, address, state chip, a camera snapshot, the file printing with its progress and time left, a few facts such as temperatures). It is additive and plugin-agnostic.

- `printers` is `OuiFleetPrinter[]`: `id`, `name`, `address`, `state` (`OuiState`) with `stateLabel`, `file`, `progress` (0..100 or null), `left` (formatted), `facts` (`OuiFact[]`), `image` (an address or data URL; none shows `labels.noPicture` in the same box) and `active`. The page formats every value and names every state.
- `labels` (`OuiFleetLabels`, required): `open`, `inUse`, `noPicture`, `picture` (alt text, `{name}`), `label` (the list's accessible name).
- `open` (id) is emitted by the card's Open button and by a click on its picture: the page makes that printer the one in use and shows it. `#actions` (`{ printer }`) adds the page's own buttons before Open. The printer in use has the teal frame of a selected card.
- A print farm: `summary` adds a bar over the grid with a count per state present (`labels.states` words them, else the first card's label; `labels.summary` names the bar), `sort` puts what needs a look first (error, warning, paused, printing, then the rest, offline last), `dense` makes smaller cards, about twice as many to a row. `fleetSort` and `fleetCounts` (`fleet.ts`, tested in `scripts/fleet.test.mjs`) are the same rules for a page's own use.
- The picture is a snapshot the page renews every few seconds while the view shows, not a live stream per card. Reference gallery: `?screen=fleet` (`&state=farm`: twelve printers, dense, sorted).

Version 5.22.0 adds CIEDE2000 to `python/filmatch.py`: `delta_e(a, b)` says how different two hex colours look (0 the same, about 1 barely visible, 100 white against black; `DELTA_E_UNKNOWN = 1000` when one is not a colour), from `to_lab(hex)` (sRGB to CIELAB, D65) and `ciede2000(lab1, lab2)` (Sharma, Wu and Dalal 2005, checked against their 34 reference pairs). Two calibrated cut-offs come with it (`python/calibrate_colour.py`): `DELTA_E_NEAR = 15.0`, two colours that count as the same (it accepts as many nearby pairs as the plugins' redmean cap of 120 did), and `DELTA_E_FAR = 22.0`, a slot whose colour differs from the filament's (Kobra Control's plain RGB 0.25; U1 Control's page redmean 150 calibrates to the same value). **`colour_distance` does not change** (still redmean, 0 to 765; deprecated in its docstring), so a plugin that bumps keeps its `COLOUR_CAP = 120` and golden numbers until it moves to `delta_e` in its own PR. filmatch's own tie-break between equally scored toolhead presets (`rank_filament_presets`, `pick_filament_preset` with `colours`) now uses `delta_e`: 19 of U1 Control's 2940 recorded picks change, all a pure red head choosing between a black and a white preset (both far from red), which now goes to white; Spooler's 2054 recorded `best_parent` picks do not change.

Version 5.22.1 moves `ciede2000`'s `import math` to the top of `python/filmatch.py`. OrcaSlicer audits the bytecode-cache write of a module first imported inside a plugin's scope as a file open with no path, so the owner saw a permission prompt that could not name its target the first time a plugin computed a ΔE. `python/tests/test_imports.py` now fails on any import inside a function in `python/`. Plugins moving to ΔE should pin 5.22.1.

Version 5.22.2: the start wizard's search step offers "Search again" once it has answered (a failed or empty search could not be repeated without closing the guide), and `Wizard(..., before={action: function(args)})` runs a function on the thread that delivers the page's message, before the action's worker. OrcaSlicer shows a permission dialog only on its UI thread, so a plugin asks there for what its search needs; raising stops the action and the page shows the error. `python/slim/wizard.py` follows.

Version 5.22.5 (review fixes): `install_bundle` refuses a preset file name that is not a bare file name (`../`, an absolute path, a folder) and no longer replaces a preset it can't read first, so a rollback can't remove it. `Mesh.update` merges under the registry lock (two threads updating different fields keep both). `PageHost` answers a message whose handler raised with 500, so the browser page replies to it instead of waiting. The start wizard: a worker's answer only reaches the window that asked; picking another printer on a search step checks its connection and asks its permission again; a form whose values can't be loaded shows the error with "Try again" and can't be saved with its defaults; every companion state has its words in every language. `python/slim/` follows. Plugins bump the tag and rebuild.

Version 5.22.4: `python/projectsync.py` sets the project filaments' colours through `orca.host.preset.filament.set_slot_color` when OrcaSlicer refuses the plugin tools call (`filament_set_colour` without the tools permission). It used to drop that slot's colour and leave a "set them by hand" note. Plugins bump the tag and rebuild.

Version 5.22.3: `ciede2000` returns `DELTA_E_UNKNOWN` for a Lab value that is not a finite number (it used to return NaN, which is neither near nor far). Nothing to do in a plugin.

Moving a plugin to ΔE (in the plugin's own PR, after it bumps to 5.22.1):

- Use `delta_e(a, b)` with `DELTA_E_NEAR` / `DELTA_E_FAR` together, never `colour_distance` with them: the two scales differ (`colour_distance` stays redmean, 0 to 765, unknown `COLOUR_UNKNOWN = 765`; `delta_e` is 0 to about 100, unknown `DELTA_E_UNKNOWN = 1000`). Mixing them is the 5.19.6 kind of regression: a cap of 120 on the ΔE scale matches every colour.
- `COLOUR_CAP = 120` (redmean) becomes `DELTA_E_NEAR`; Kobra's `printsetup.COLOUR_FAR = 0.25` (plain RGB) becomes `DELTA_E_FAR`; another redmean value maps through `python3 python/calibrate_colour.py <values>` (150 → 22.0, 50 → 4.4, 25 → 1.8).
- Offsets added to a colour distance in a score (U1 and Kobra `spoolman.match_score`: `+50` for another material spelling, `+25` for another vendor) scale by 15/120 (`+6.25`, `+3.1`), or material and vendor outweigh colour about eight times more than before.
- Golden `colour_distance` numbers in a plugin's tests stay; numbers it records for `delta_e` are new.

Version 5.21.5 adds the U1 toolhead art (`assets/toolhead/`): an inline SVG for pages and shaded WebP images for the start wizard's window, each drawn with its filament in a slot's colour. See "Toolhead art" below. Nothing else changes, and a page that does not import it pays nothing.

## Toolhead art

Original illustrations made for this project from the owner's photo of the printer: the photo gave shape and proportions only; no photo pixels, caption, QR code, label, logo or branding were copied, and none of it is Snapmaker's or SnapSend's art. How they were made, the prompts and the checks are in `assets/toolhead/NOTES.md` and `assets/manifest.json`. The 1024 px masters stay outside the repository, like the other generated sources.

| File | Bytes | For |
|---|---:|---|
| `assets/toolhead/toolhead.svg` | 2,930 | pages, through `src/toolhead.ts` |
| `assets/toolhead/toolhead-dark-256.webp` | 5,370 | the wizard window, dark theme |
| `assets/toolhead/toolhead-light-256.webp` | 5,008 | the wizard window, light theme |
| `assets/toolhead/toolhead-filament-mask-256.webp` | 276 | the wizard window: the filament, tinted |

- **Page (opt-in).** `import { toolheadSvg } from '@orca-plugins/ui-foundation/src/toolhead'` and `<span v-html="toolheadSvg(colour, { size: 40, label: 'T1' })" />`. The filament (`g#filament`: the two edge stripes and the top stub) takes `colour` (`#rrggbb`-ish; `'none'` hides it for an empty slot; anything else keeps the drawn yellow). With `label` it is an image with that name, else decorative. Nothing in the package imports this file, so a page pays for it only when it does: **3,601 bytes minified, 1,473 gzipped**. U1 Control's page has less room than that.
- **Wizard window.** Copy the three WebP files next to your code (or vendor the folder) and pass `art=wizard.toolhead_art(folder)` to `Wizard(...)` (or to `html_for`). An `info`, `scan` or `check` step with `"heads": [{"colour": "#RRGGBB" or null, "label": "T1"}]` shows a row of toolheads with their filament in that colour; a `scan` or `check` action may answer `{"data": {"heads": [...]}}` as well (the heads it found). Light, dark and `auto` themes pick the matching art. Without `art`, heads are colour dots. **Cost: the three WebP files, 10,654 bytes in the wheel; `wizard.py` grows by about 0.9 kB deflated (slim copy 10.6 kB).** The images travel as `data:` URLs inside the window's page only.

Version 5.21.4: `wizard.Wizard(..., theme="auto")` (and `wizard.html_for(spec, lang, "auto")`) makes the guide follow the system's `prefers-color-scheme`, for a plugin with no host call for OrcaSlicer's dark mode (Spooler). `light` and `dark` are unchanged. The slim copy has it too. Plugins bump the tag and rebuild.

Version 5.21.3: in `python/mesh.py`, a legacy `presence.json` of another process reads as `other_process` ("running in another OrcaSlicer window") only when it is fresh and active. Before, the process id was checked first, so a file left by an earlier OrcaSlicer run, however old or stopped, made a long-gone Spooler look like it was running in another window. `companions()` counts a companion seen only in its file when that file is running or `other_process`; a stale or stopped file is `absent`. Plugins on 5.20 or 5.21 bump to 5.21.3.

Version 5.21.2: `python/mesh.py` no longer reads OrcaSlicer's `.install_state.json` files. OrcaSlicer denies plugins every file of that name and shows that it blocked the plugin, so in OrcaSlicer the scan failed and every companion read as "not installed". A companion that is not loaded is now `absent` ("isn't running in this OrcaSlicer"), with its Orca Cloud listing for Get; `off`, `not_loaded` and `missing` are gone (a plugin can't know them), and `installed()` returns `{}`. `OuiCompanions` (`OuiCompanionState`, `COMPANION_TONE`, `companionAction`) and the wizard's companions step and words follow: `absent` replaces the three, and Get shows for `absent` and `update`. Plugins on 5.20 or 5.21 bump straight to 5.21.2; a plugin that words `off`, `not_loaded` or `missing` labels words `absent` instead.

Version 5.21.1 adds three things for adopting the mesh and the wizard:

- **`OuiCompanions`** (optional component, `src/components/OuiCompanions.vue`): the family's other plugins as a Settings block, one row each with its state chip, one line of text, and Open (`open` event: send the companion `open_window` through the mesh; `page` event with its `127.0.0.1` page's address), Get (`get` event with the Orca Cloud listing address) or the name of its tab; an optional Check again (`check`). Rows are `Mesh.companions()` as the plugin's Python sends them; every text comes from the plugin (`labels: {open, get, tab: "Open the {name} tab.", check?, states: {running, off, missing, ...}}`), so it adds no strings to other pages. Links go only to `https://cloud.orcaslicer.com/p/` and `127.0.0.1`/`localhost` (`companionAction`, `companionTone` in `companions.ts`).
- **The companions panel** (`Wizard.open_companions(title)`): for a plugin whose page has no room for `OuiCompanions` (U1 Control), the start wizard's window shows the guide's companions step on its own, with Close instead of the step buttons. It records nothing (neither done nor skipped). Open it from a Plugins > Run entry or a page button.
- **Slim copies for the wheels** (`python/slim/mesh.py`, `python/slim/wizard.py`): the same code without docstrings and comments, made by `python/slim.py` in `npm run build`. Vendor these instead of `python/mesh.py` and `python/wizard.py` when the wheel is tight: together they are about 15 KB deflated instead of 20 KB (mesh 5.4 KB, wizard 9.8 KB). A test checks that each slim copy is up to date and parses to the same code as its original without docstrings, and the mesh and wizard tests run against the slim copies as well. A plugin test that compares its vendored copy with the foundation's should compare with `python/slim/<name>`. Each slim file starts with a "Generated by python/slim.py" line: edit the original, never the copy.

Version 5.21.0 adds `python/wizard.py`, the start wizard: a short setup guide in a window of its own, opened once right after a plugin is installed and again from Plugins > Run or Settings. Each plugin describes its steps as data; the page is plain HTML, CSS and JavaScript inside the Python file, so it adds nothing to the plugin's page. See "The start wizard (python/wizard.py)" below. Nothing else changes.

## The start wizard (python/wizard.py)

```python
import wizard
GUIDE = {"id": "u1control", "version": 1, "title": tr("Set up U1 Control"), "steps": [
    {"id": "welcome", "kind": "info", "title": tr("Welcome"), "body": [tr("..."), tr("...")]},
    {"id": "find", "kind": "scan", "title": tr("Find your U1"), "action": "find_printers", "save": "use_printer",
     "manual": {"label": tr("Address"), "placeholder": "192.0.2.10"}},
    {"id": "test", "kind": "check", "title": tr("Connection"), "action": "check_printer", "optional": True},
    {"id": "allow", "kind": "permission", "title": tr("Network access"), "action": "allow_printer"},
    {"id": "presets", "kind": "form", "title": tr("Presets"), "load": "preset_values", "save": "save_presets",
     "fields": [{"key": "pipeline", "kind": "switch", "label": tr("Add U1 print setup"), "value": True}]},
    {"id": "companions", "kind": "companions", "title": tr("Works with"), "needs": {"spooler": {"spool_source": 1}}},
    {"id": "done", "kind": "done", "title": tr("All set"), "body": tr("Change these later in Settings.")}]}
guide = wizard.Wizard(GUIDE, orca.host.ui, os.path.join(_storage(), "wizard.json"), actions={
    "find_printers": find_printers, "use_printer": use_printer, ...}, mesh=m, lang=ui_language(), theme=theme())
guide.activate(needs_setup=lambda: not store.printers())   # at activation: opens after ready(), once
...
orca.request_permissions(...)
guide.ready()                                                # with mesh.ready(): from here on it may write and open
```

- **Steps** (`validate(spec, actions)` raises `SpecError` naming the step): `info`; `form` (`fields` of kind `text`, `number`, `select` with `options`, `switch`; `load` gives `{"values"}`; `save` gets `{"values"}` on Next, and Next waits for `ok`); `scan` (`action` gives `{"items": [{"id", "label", "detail"}]}`; `save` gets `{"item"}` or `{"typed"}`; `manual` adds a typed field); `check` (`action` gives `{"rows": [{"label", "ok", "detail"}]}`, Check again, `optional` adds "Continue without checking"); `permission` (`action` causes OrcaSlicer's own prompt; Next waits for `ok`; while an action runs a status line says "Working…", and an action with no answer in `ACTION_WAIT` (120 s) fails so the step can be tried again); `companions` (rows from `mesh.companions(ids, needs)`, Open sends `open_window`, Get links the Orca Cloud listing); `done`. Every title, body, label and text comes from the plugin, already in the page's language; the guide's own words (Back, Next, Skip setup, Finish, Step n of m, Check again, states) are in `TEXT` for en, pt-BR, es, de, zh-CN, pl, cs and ru.
- **Actions** are the plugin's own functions, named in the spec and passed in `actions`. Each runs on a thread the wizard starts (never on OrcaSlicer's UI thread, never in another plugin) and returns `{"ok", "text", "data"}`; an exception or an answer that is not plain data reads as `ok: false` with its message. The page can only run actions its spec names.
- **When it shows.** `activate(needs_setup=None)` starts a thread that waits for `ready()` (up to 5 minutes), waits one more second for OrcaSlicer to finish loading the plugin, and opens the guide when this guide version was neither finished nor skipped and `needs_setup()` is true. Use `needs_setup` so that people who already set the plugin up never see it. `open()` shows it at any time (Plugins > Run entry, a Settings button); it returns False when the guide is already open. Finish writes `{"done": true, "version"}`, Skip or closing the window writes `{"skipped": true, "version"}` (a guide already finished at this version stays finished); either way it opens by itself again only when `"version"` in the spec goes up. With a joined mesh, Finish and Skip also publish `wizard: {"done", "version"}`.
- **Files and permissions.** The state file is written by path, through a temporary named for the process and thread, and never before `ready()`. Call `ready()` after `orca.request_permissions`. The window is `orca.host.ui.create_window(..., style=WINDOW_MODELESS)` (no style on a host without it), 640 x 560.
- **Page.** No network, no other script (`default-src 'none'`), text set with `textContent` only. A listing link must start with `https://cloud.orcaslicer.com/p/`, and a companion's own page must be on `127.0.0.1` or `localhost`. The theme is `light` or `dark` from the plugin, or `auto` to follow the system (since 5.21.4).
- **Size.** `wizard.py` is about 11 KB deflated in a wheel and `mesh.py` 8 KB. Since 5.21.1 the foundation ships slim copies without docstrings and comments (`python/slim/`, about 9.8 KB and 5.4 KB): vendor those when the wheel is tight.

Version 5.20.0 adds `python/mesh.py`, the plugin mesh: which companion plugins are loaded, installed or turned off in this OrcaSlicer, what they offer, and a mailbox to ask them for something. Standard library only, no `orca` import; each plugin's build copies it like `filmatch.py`. See "The plugin mesh (python/mesh.py)" below. Nothing else changes.

## The plugin mesh (python/mesh.py)

OrcaSlicer runs every plugin in one Python interpreter, so a module in `sys.modules` (`orca_plugin_mesh`) is shared by all plugins of one OrcaSlicer. It holds plain data only. Two layers answer through one `Peer` object:

- **Registry** (exact, in memory): each plugin publishes a snapshot of itself; `peer(id)` is `running`, or `stale` after 60 s without a beat.
- **Legacy files**: `<data folder>/<id>/presence.json` in the format older plugin versions read and write. Only the leader window writes it: the process whose pid the file holds, or anyone when it is absent, stopped, more than 20 s old or unreadable. Two OrcaSlicer windows no longer alternate the file. A plugin that is only in a file (an older version) reads as `Peer.source == "file"`.
- **Not used since 5.21.2: installed plugins.** OrcaSlicer refuses plugins every file named `.install_state.json` (its audit hook's denied file names) and tells the user it blocked the plugin, so mesh never opens one. Whether a companion that is not loaded is installed, turned off or missing can't be known; `installed()` returns `{}`.

```python
import mesh
m = mesh.Mesh("u1control", "U1 Control", VERSION, mesh.data_root(storage), foundation="5.20.0", log=log)  # on_load
orca.request_permissions(...)          # in register_capabilities, as today
m.ready()                              # from here on the mesh may write files (legacy presence)
m.join(caps={"slot_links": {"v": 1, "style": "<name> T<n>"}},
       printers=[{"host": "192.0.2.10", "name": "U1", "family": "u1", "connected": True}],
       page={"kind": "tab", "window": True}, wizard={"done": False, "version": 1})
m.start(handle=on_request, legacy=lambda: {"links": links_ms, "locations": locations})   # beat thread, every 5 s
m.update(printers=[...])               # whole-entry replace whenever the data changes
m.peer("spooler")                      # Peer or None: .state .running .version .caps .cap("spool_source", 1) .text
m.companions(needs={"spooler": {"spool_source": 1}})   # rows for a Companions list (state, text, url, open)
m.send("spooler", "open_window")       # mailbox: "open_window", "refresh" or "wizard"
m.leave()                              # on_unload
```

Rules:

- **Ids** are fixed lower-case names (`spooler`, `u1control`, `kobracontrol`, `embedder`, `organizer`, `print_calculator`), never a module name. `CATALOG` holds each plugin's display name, its name in OrcaSlicer's Plugins dialog (`plugin_name`), its Orca Cloud listing (`/p/<token>`), the companions that matter to it (`relevant`) and printer preset words that suggest it (`suggest_when`).
- **Plain data only.** `join`/`update`/`sync_legacy` accept dicts with text keys, lists, text, finite numbers, booleans and None (`plain()`); a function or object raises `TypeError`. OrcaSlicer's audit hook judges a file or network event by the plugin whose callback is running, so a function of plugin B run on plugin A's thread is judged as A. Never pass behaviour between plugins: publish data, and ask through the mailbox.
- **Mailbox.** `send(to, action, args)` queues `{from, action, args, ts}` for a loaded plugin (False when it isn't); `args` are small text, numbers, booleans or None, and names suggesting a path, file, directory, password, token, key or auth are refused. The receiver drains it on its own thread: `start(handle=...)` calls `handle(request)` each beat (or call `drain_inbox()` yourself). At most 50 requests wait per plugin.
- **Versions.** The registry module has `API = 1` (a v2 would be another module). An entry has `"mesh": 1`; a reader shows a higher value as `newer` and anything else as `incompatible`. A capability is `caps[name] = {"v": n, ...}`; `peer.cap(name, v)` returns it when `v` matches, else `caps["name@v"]`, which a provider that moved to a new version publishes for one release. `peer.cap_state(name, v)` is `ok`, `update` (the peer is older) or `newer`. Unknown fields are ignored; never give an old field a new meaning.
- **Files and permissions.** The registry touches no file. Nothing is written before `ready()`: call it after `orca.request_permissions`. Every file is opened by path inside the data folder (no `os.fdopen`, `tempfile`, `subprocess`), temporary files carry the process and thread id, the legacy write holds `.presence.json.lock` next to the file (skipped for that beat when the other window holds it), and no path part is named `conf`, `config`, `secret` or `cert`. `leave()` marks the legacy presence stopped only when the file still names this process and session.
- **Companions.** `companions(ids=None, needs=None)` gives one row per companion (default: the catalog's `relevant` list) with `state`: `running`, `stale`, `other_process`, `update`, `newer` or `absent` (not running in this OrcaSlicer: not installed, turned off or not loaded, which a plugin can't tell apart; offer Get, never say "not installed"); `text` (English, `STATE_TEXT`; word it through your own `tr()` by state), `version`, `url` (listing, for "Get"), `open` (`window`: send `open_window`; `url`: a link to the companion's local page in `page_url`; `tab`: name the tab, OrcaSlicer 2.5.3 cannot bring a tab forward) and `wizard_done`.

Version 5.19.9 fixes three findings of a second outside review. In `python/filmatch.py`, the same polymer with the same filler is a variant whatever the grade between (`PA-CF` for a `PA6-CF` or `PA12-CF` spool; before, those took plain `Generic PA` and `rank_ofd` offered nothing for them), and Spooler's parent choice now applies `FILLER_MISSING` too: a parent without the spool's filler (CF, GF, from its filament_type or its name, as OrcaSlicer's "Snapmaker PA-CF" is type PA) ranks below every filled one, with the reason `no_filler`. Against Spooler's parity fixture this changes 11 recorded picks, each a filled spool that took a plain parent by its name words and now takes a filled one. `scripts/trim-prime-css.mjs` no longer ends a quoted CSS string at an escaped quote. Plugins bump the tag and rebuild, which copies the new `filmatch.py`.

Version 5.19.8 fixes a regression of 5.19.6 in `python/filmatch.py`: a PET-CF spool took a plain PETG parent (Generic PETG, eSUN PETG) over the PET-CF presets, because `type_score` called any type of the same OrcaFilamentLibrary family a variant, and PET-CF's family is PETG. A variant now has to extend the material's name as well as share its polymer or family (`PETG` for `PET`, `PLA-CF` for `PLA`; not `PE` for `PETG`, not `PETG` or `PETG-CF` for `PET-CF`). Spooler's parity fixture (2054 recorded `best_parent` picks) gives the same picks as before 5.19.6 except the 22 PET and PET-CF spools that took "Generic PE". A toolhead's filler (CF, GF) now counts in `rank_filament_presets`: a preset without it loses 50 points (`FILLER_MISSING`), more than vendor and printer give, so `Generic PA-CF` beats `Bambu PA` for a Bambu PA-CF spool, and the plain one is still offered when nothing filled fits. `fillers()` is new. Plugins bump the tag and rebuild, which copies the new `filmatch.py`.

Version 5.19.7: `summary()` in `python/projectsync.py` no longer says "Project filaments already match the printer." next to a note or a failed slot when nothing changed ("already match" and "add 2 slots" read as a contradiction). The line is then the note or the failure alone; with nothing changed and nothing left to do it still says they match. Plugins bump the tag and rebuild, which copies the new `projectsync.py`.

Version 5.19.6 fixes five findings of an outside review. In `python/filmatch.py`, polymers that share a prefix are no longer taken for one another: `type_score` calls a type a variant only for the same polymer or OrcaFilamentLibrary family (`PLA-CF` for `PLA`, `PET` for `PETG`), not `PE` for `PETG`, `PC` for `PCTG` or `PP` for `PPA-CF`, and an empty type matches nothing; a toolhead's preset must name the whole polymer (`PA` no longer finds `Pastel PLA`); and a type with a space (`PLA Matte`) gets its own preset first. `OuiSpoolPick` no longer shows a spool id as a colour's name (`labels.unknown` instead; the rule is `colourGroupName` in `spoolPick.ts`). `scripts/trim-prime-css.mjs` keeps `/* ... */` inside a quoted CSS string. Plugins bump the tag and rebuild, which copies the new `filmatch.py`.

Version 5.19.5: `install_bundle()` in `python/filmatch.py` holds a lock file per bundle (`<data folder>/user/<account>/.<bundle id>.install.lock`, outside `_local`, so OrcaSlicer never reads it as part of a bundle). Before, when OrcaSlicer refused a bundle in one window, that window's rollback could remove a preset another window had just installed into the same bundle. Plugins bump the tag and rebuild, which copies the new `filmatch.py`.

Version 5.19.4 makes `python/filmatch.py` safe with two OrcaSlicer windows open (two processes). Temporary files were named for the thread id alone, which two processes can share, so their writes collided; they are now named for the process and the thread. `remember()` reads, changes and writes `matches.json` under a lock file next to it (`.matches.json.lock`: `flock`, or `msvcrt.locking` on Windows, released by the system when a process ends), so a match saved in one window is no longer lost to one saved in another at the same moment; it waits up to 10 s and then raises `TimeoutError` (an `OSError`). `ofd_index()` fetches under the index's lock and reads the index again first. Plugins bump the tag and rebuild, which copies the new `filmatch.py`.

Version 5.19.3: `python/pagehost.py` answers a channel request with 503 when the plugin can't read its own key (`key()` returns ""), instead of 403 counted as a wrong key: a transient read error no longer locks the page out for a minute. Plugins bump the tag and rebuild, which copies the new `pagehost.py`.

Version 5.19.2 fixes two more. `python/pagehost.py` puts the CSP nonce on script start tags only: before, every `<script` in the page got one, including text inside a script (a printer's name in the boot JSON, a string in the bundle), which changed that text. `testing/chrome.mjs` kills the Chrome a dead run left behind only while that pid is still one of its Chromes (its profile is in the command line); a pid since reused by another program is left alone and the slot is just reclaimed. Plugins bump the tag and rebuild, which copies the new `pagehost.py`.

Version 5.19.1 fixes five bugs found in a full review, and adds edge-case tests (filmatch, pagehost and projectsync at 100% line and branch coverage). `python/pagehost.py` answers a message body nested too deep with a 400 instead of dropping the connection (Python before 3.15 raises RecursionError there). `src/browserHost.ts` keeps sending messages after an `offlineText` that throws; before, every later message was lost. `python/filmatch.py` fetches the OFD index again when its saved fetch time is ahead of the clock (it was kept until that time came), and `user_folders` skips a preset file on another Windows drive instead of raising. `testing/chrome.mjs` no longer takes a slot from a process that has created the slot file but not yet written its pid, which let two browsers share one slot. Plugins bump the tag and rebuild, which copies the new Python files.

Version 5.19.0 lets a plugin page run in OrcaSlicer's Device tab. With printer agents off, that tab shows the printer preset's host URL in a web view (`MainFrame::load_printer_url` in OrcaSlicer 2.5.3). A plugin whose local print host bridge answers on that URL can serve its own page there. Two new pieces do this, and nothing else changes:

- `src/browserHost.ts` is `installBrowserHost(options)`. Call it first in the page's `main.ts`. Inside a plugin tab, `window.orca` already exists and the call does nothing. When the page was loaded over http without `window.orca`, it stands in for it:
  - each `postMessage` is a `POST /orca/message`, sent in order;
  - the plugin's messages arrive through a long `POST /orca/poll`;
  - every request carries a random session id in `X-Orca-Session`.

  OrcaSlicer's Device tab adds the preset's API key (`printhost_apikey`) as `X-API-Key` to every `fetch()` of the page (`PrinterWebView::SendAPIKey`), so the page never holds the key.

  Other exports:
  - `inBrowserHost()`: hide or explain what a browser can't do, such as host calls that only work in the plugin's tab.
  - `browserHostState()` and `onBrowserHostState(fn)`: `connecting`, `connected`, `refused` or `offline`.

  A 401 or 403 means `refused` (no key, or a wrong one): polling stops then, so it never counts wrong keys towards the plugin's lockout. A 429 (the plugin's one-minute lockout) or a 503 is tried again later. A message that could not be sent still gets a reply with `options.offlineText()` as its error, so a request never waits forever. Tests: `scripts/browserHost.test.mjs`.
- `python/pagehost.py` is `PageHost(page, on_message, key, limiter, log, connect_src=())`. Call it from the plugin's own threaded `http.server`: `if PageHost.handles(method, path): host.handle(handler, port)`.
  - `GET /` serves `page()` with a fresh nonce on each of its `<script>` tags, and a CSP header that allows exactly those scripts (`CSP % nonce`: `script-src 'nonce-…'`, `connect-src 'self'`, `frame-ancestors 'none'`), plus `X-Frame-Options: DENY` and `no-store`.
  - `POST /orca/message` calls `on_message(message)` on the request's thread. The page's message ids are rewritten so that a reply published through `host.channel.push(message)` reaches only the page that asked. `push` returns True for such a reply; anything else goes to every page and returns False, so the plugin also hands it to its own tab.
  - What is refused:
    - a `Host` other than `127.0.0.1:<port>` or `localhost:<port>` (DNS rebinding);
    - an `Origin` or `Referer` that is not one of those two, or a `Sec-Fetch-Site` other than `same-origin` (`none` too for `GET /`, a navigation);
    - a channel request without the key (401, not counted, because OrcaSlicer's first load comes before its key) or with a wrong one (403, counted with `limiter.wrong_key()`); while `limiter.locked()`, everything gets 429;
    - a body that is not `application/json`, or over `BODY_MAX`.
  - At most `POLLS_MAX` (4, one per page kept, `SESSIONS_MAX`) polls wait at once; one more gets a 503, and the page tries again later. A poll on a closed channel gets a 503 too.
  - `connect_src=[...]`: host sources the page may also fetch from or open a WebSocket to, added to the CSP's `connect-src` (a camera service); only `scheme://host[:port]` or `scheme://*.domain[:port|:*]` are accepted. A camera picture (`type: "frame"`) replaces the one a page has not taken yet, so a slow page gets the latest picture, not a backlog.
  - Standard library only. The plugin's build copies it next to `filmatch.py` and `projectsync.py`. Tests: `python/tests/test_pagehost.py`.

Version 5.18.3 rewords the colour note of `python/projectsync.py` in all seven languages. "Set the colours by hand: this OrcaSlicer doesn't let plugins change them." read as an error to users after a sync that worked; it now says "Only the colours are left to you: click each filament's colour to match, as this OrcaSlicer doesn't let plugins set colours." The code and the severity (`warn`, shown as info) are unchanged. Plugins bump the tag and rebuild, which copies the new `projectsync.py`.

Version 5.18.2 updates dependencies: Vue 3.5.47, @babel/parser 8.1.5 and lucide-static 1.87.0. The regenerated `src/icons.ts` writes arc flags with spaces (`a2 2 0 0 1` for `a2 2 0 012`) in `folderMove` and `link`; the icons draw the same. Plugins bump the tag; nothing else changes.

Version 5.18.1 fixes `testing/chrome.mjs` on Windows: it stopped Chrome by signalling its process group, which Windows does not have, so `close()` never returned and Node exited with code 13 after the last test. It now uses `taskkill /T` there. Plugins on 5.18.0 bump the tag; nothing else changes.

Version 5.18.0 adds `testing/chrome.mjs`, the one headless Chrome launcher for every plugin's page tests and screenshot scripts. Nothing in the Vue sources changes. Several agents running page tests at once had 74 Chrome processes and 10.5 GB on one machine; this caps it.

- At most 4 browsers on the machine, across repos and processes. `launch()` takes a slot file in `~/.cache/orca-plugins/chrome-slots/` (`<owner pid> <chrome pid>`) and, when all are taken, logs "waiting for a Chrome slot" once and waits. A slot whose owner pid is dead is reclaimed and the Chrome it left is killed. `ORCA_CHROME_SLOTS` lowers the cap (1 to 4).
- One browser per run. Workers are pages, each in its own browser context and window (own storage, never throttled as a background tab), never extra browsers. `workers()` reads `WORKERS`: default 2, clamped to 1..4.
- Chrome runs detached in its own process group with `--headless=new --use-mock-keychain --password-store=basic --disable-gpu --no-first-run --no-default-browser-check --disable-extensions --disable-component-extensions-with-background-pages --disable-background-networking --disable-sync --disable-features=Translate,MediaRouter,OptimizationHints --renderer-process-limit=4 --mute-audio` and the background-throttling switches off (`FLAGS`, exported). `launch({ gpu: true })` uses SwiftShader WebGL instead of `--disable-gpu`; `launch({ args })` adds flags (`--hide-scrollbars` for screenshots).
- `--single-process` is not used: with `--headless=new` (Chrome on macOS, 2026-12-02) the browser closed its DevTools connection as soon as `newPage()` opened a page in a browser context of its own, on the first page. `--renderer-process-limit=4` bounds the renderers instead.
- Cleanup always: `close()`, process exit, SIGINT, SIGTERM, SIGHUP, an uncaught exception or an unhandled rejection kill the group and remove the temp profile. Each launch first sweeps `$TMPDIR/orca-page-test-*` and `opc-cdp-*` profiles whose owner is dead (the launcher's `orca-owner.pid`, else Chrome's `SingletonLock`; a profile with neither is removed after 10 minutes).
- `ORCA_CHROME_WS=ws://127.0.0.1:<port>/devtools/browser/<id>` connects to that running browser instead of launching one; `close()` then closes only its own pages.
- API, the same as the plugins' own `ui/tests/page/cdp.mjs`: `launch()` gives `{ port, pid, profile, newPage(), close() }`; `newPage()` gives `{ call, events, init, goto, evaluate, size, screenshot, close }` and answers the page helpers' `__cdp` binding (`insert`, `type`, `key`, `clickAt`, `mouse`: a `mouseMoved` with no `held` is a drag step, as in U1 Control's `mmove`). Also exported: `findChrome`, `chromeSkip` (for `{ skip }`: false with Chrome, else "no Chrome", or a thrown error with `REQUIRE_CHROME=1`), `workers`, `FLAGS`, `acquireSlot`, `sweepProfiles`. Tests: `scripts/chrome.test.mjs` (5 concurrent slot takers on 4 slots, a dead slot reclaimed, stale profiles swept, `WORKERS` clamping, SIGTERM leaving no Chrome and no profile).
- `scripts/shots.mjs` and `scripts/verify-gallery.mjs` use it. Gallery shots (`node scripts/shots.mjs`, every screen, one browser), sampled with `ps` every 0.25 s over the Chrome processes under the run: 13 Chrome processes at peak before, 9 after; summed RSS about 2.1 GB either way (2063 MB before, 2103 MB after; RSS counts shared pages once per process). The run took the same time (383 s before, 388 s after). One run had one browser before too; the gain is in the plugins, whose page tests started one browser per worker (4 by default) and now run 2 pages in one browser, and in the machine-wide cap.

To adopt, in a plugin (Kobra Control, U1 Control, Spooler, Embedder):

1. Bump the dependency to `#v5.18.1`.
2. In `ui/tests/page/cdp.mjs`, delete `findChrome`, `launch`, `openPage`, `connect` and `KEYS` and their imports, and put this line in their place (`MOCK_HOST`, `HELPERS`, `CSP` and `preparePage` stay, they are the plugin's own):
   ```js
   export { launch, workers } from '@orca-plugins/ui-foundation/testing/chrome.mjs';
   ```
3. In `ui/tests/page/run.mjs` (and any `shots.mjs`), take the worker count from `workers()` instead of `Number(process.env.WORKERS) || 4`, and run every worker as a page of the one browser.
4. Scripts with a launcher of their own (Calculator `ui/e2e/cdp.mjs`, Organizer `ui/scripts/verify-browser.mjs` and `assets/marketing/render-screens.mjs`, `scripts/render_page.mjs`) import `launch` from the same path and drop their spawn code.
5. Run the page tests and shots, and compare peak Chrome processes and RSS before and after with `ps`.

Version 5.17.2 fixes two things the plugins found in 5.17.1. Nothing has to change.

- `OuiPrinterList` Edit: an address left as it was is never refused as taken, so two printers whose line reads the same (two cloud printers, "Anycubic Cloud") can each be renamed. Taking another printer's address is still refused.
- `OuiFileBrowser` `fill`: the height is set in the next frame after a resize, not inside the ResizeObserver callback, which raised "ResizeObserver loop completed with undelivered notifications" as a page error.

Version 5.17.1 fixes what the 2026-12-02 review found. Pages written for 5.17.0 keep working; the notes say what to adopt.

- One scroll owner per view. `OuiFileBrowser` `fill`: the browser takes the window's height under the page and the panes scroll, not the page; in one column or a short window it grows with its content and the page is the only scroller (every pane, the folder tree too). Replace `--oui-files-height: calc(100vh - N)` with `fill`. `scripts/shots.mjs` checks every screen at 420x800, 1280x720, 1900x1000 and a 380x700 dock for a scroller inside another scroller or inside a scrolling page (`NEST`, exported; `data-scroll-ok` marks a list meant to scroll on its own). Copy it into a plugin's page harness.
- `OuiPrinterList`: Edit replaces Rename. The row opens the printer's own form: name, `#fields`, address, `#after`, Save and Cancel (Enter saves, Escape cancels). `#fields` and `#after` now get `{ printer, values }`: `printer` is the one being edited (none in the Add form), `values` the form's own extra values, filled from the printer's new `extra` in Edit and empty in Add. Bind the page's fields to `values` (`v-model="values.apiKey"`) and they come back in the payload. New event `edit({ id, name, address, ...values })`, sent when anything changed; `rename(id, name)` still follows when the name changed, for old pages (listen to `edit` only). `add` now sends `{ name, address, ...values }`. Add and Edit check the same things and say what is wrong under the field: an empty address (and name, in Edit), another printer with that name or address (without case, extra space, scheme or trailing slash; `printerProblem()`), then the page's own `validate(entry)` (return a sentence, such as for an address it can't use). New labels `edit`, `save`, `nameEmpty`, `addressEmpty`, `nameTaken`, `addressTaken`, in every language. Test hooks: `printer-edit` (replaces `printer-rename`), `printer-edit-form`, `printer-edit-address`, `printer-edit-save`, `printer-edit-cancel`; rows carry `data-printer="<id>"`; `printer-name` is the edited name, `printer-add-name` the Add form's.
- `OuiSpoolPick`: the search asks the system for no spelling correction (`autocorrect`, `autocapitalize`, `spellcheck` off): macOS drew its correction bubble ("Tan ×") over the material tabs. Do the same on a page's own search and address fields. The spool dialog no longer shows a spool's Spoolman id; a spool with no name shows `labels.unknown`.
- `projectsync.summary(done, problems, lang)` returns `{"severity", "text"}`: `ok` (set, or nothing to change), `warn` (set, with a note: add slots, set colours by hand), `error` only when a slot failed. The line no longer lists the presets (the project shows them). Show `ok` as success and `warn` as info, never in an error's tone. `text()` returns the same line. `projectsync.preset_label(name)` is the Python twin of `presetDisplayName` (no `Spooler/` prefix, no ` @Printer` suffix).

Version 5.17.0 adds `python/projectsync.py`: U1 Control and Kobra Control sync the printer's loaded slots into the project's filament list without OrcaSlicer's printer-agent mode. It is additive; nothing in the Vue sources changes. A plugin's build copies it next to `filmatch.py` (it imports `filmatch`).

```python
import projectsync
planned = projectsync.plan(
    [{"type": "PLA", "colour": "#FF0000", "preset": "Brand PLA", "loaded": True},
     {"type": "PETG", "colour": "", "preset": "", "loaded": False}],   # the printer's slots, in its order
    [{"preset": "Generic PLA", "colour": "#FFFFFF"}],                    # the project's filaments now, slot 1 first
    available=None, keep_positions=False)
done, problems = projectsync.apply(planned, orca, log=log)              # on a plugin worker thread, never the UI thread
orca.host.ui.push_notification(projectsync.text(done, problems, language))
```

- `plan(printer, project, available=None, keep_positions=False)` is pure. Empty slots are skipped, so project slot i is the i-th loaded slot (Kobra; matches its print without a slot map); `keep_positions=True` keeps slot n = tool n instead (U1). A missing matched preset, or one not in `available` (the names the slot selector offers), falls back to `Generic <type>` (`generic_preset`; `Generic PLA @System` when that is what `available` has), else the slot keeps its preset. It returns `{"steps": [{"slot", "type", "preset", "colour", "current"}], "count", "add"}`; `preset` and `colour` are `None` where nothing changes.
- `apply(planned, orca, log=print)` feature-detects the host on every call. Preset: `orca.host.preset.filament.begin_update(slot, name).commit()` (OrcaSlicer 2.5). Colour: `orca.host.tools.call("filament_set_colour", …)`, else `orca.host.preset.filament.set_slot_color` (OrcaSlicer#17114), else `filament_colour` in the transaction (OrcaSlicer#17780 and before 2.5). Slot count: `orca.host.tools.call("filament_add")`. Extra project slots are never deleted. On OrcaSlicer 2.5.3 (no `orca.host.tools`) presets are set and the user gets one note to set colours by hand and, when the project is short, one to add N slots with +. A slot that fails doesn't stop the others. `orca.host.tools` needs `orca.request_permissions(tools=True)`, which raises `TypeError` on 2.5.x: wrap it as `network_http` is.
- It returns `(done, problems)`: `done` = `[[slot, preset name]]` of the slots changed, `problems` = `[code, value]` pairs (`add_slots`, `colour_by_hand`, `slot_failed`). Raw host errors go to `log` only. `text(done, problems, lang)` makes the one line for the tab or a notification, `problem_text(problem, lang)` one problem, in `en`, `pt-BR`, `es`, `de`, `zh-CN`, `pl`, `cs`, `ru` (tags read loosely: `pt_BR`, `de-AT`; anything else is English). Tests: `python/tests/test_projectsync.py`.

Version 5.16.1 adds three more fixes from the U1 Control review. Nothing has to change; one slot is new.

- `OuiAppBar` at phone width: the state chip keeps its whole word ("Printing", "Imprimindo"). When identity, the whole chip and the actions do not fit one line, the actions (a printer picker, Emergency stop) take a line of their own under them (`data-crowded`). This replaces 5.16.0's hiding of a state with no room.
- `OuiFileBrowser`: when the detail sits under the list (980 px and under) its actions span the pane, wrap, and stay at the foot of the pane while it scrolls, so Print / Save / Rename are never cut off at 320 px or 200 % zoom.
- `OuiPrinterList` `#after`: rows of the page's own after Printer address and Add, inside the Add form (U1 Control's optional API key). `#fields` stays before the address.

Version 5.16.0 fixes what the 2026-12-02 review of the six plugins found in the foundation. Every API is kept; additions are optional.

- Default texts in the page's language. The labels a page leaves out (banner and toast Close, Details, Settings Back, the printer list and picker, the dashboard's layout bar, the file browser's folder texts) now come in every language of the family: `en`, `pt-BR`, `es`, `de`, `zh-CN`, `pl`, `cs` (`OUI_TEXT`, tested key by key in `scripts/locale.test.mjs`). `installOrcaUI(app, locale)` sets the language and from then on follows `<html lang>`; a page that installs with `'en'` but sets `<html lang>` gets its language with no change. `setOuiLocale(tag)` sets it from code; tags read loosely (`pt_BR`, `zh_CN`, `de-AT`). `OrcaLocale` takes the seven codes (PrimeVue's own texts are still English and pt-BR here). `OUI_PRINTER_LABELS` and `OUI_DASHBOARD_LABELS` stay, in English. Plugins: drop labels that only repeated the default, or keep passing your own (they win).
- `OuiPrinterSelect`: no keyboard trap while `loading` (PrimeVue's `loading` swallowed Tab; it now shows its own spinner and `aria-busy`). One width whatever is picked (`clamp(132px, 30vw, 200px)`, long names end in an ellipsis), so the app bar no longer moves when the printer changes. `OuiPrinterChoice` takes optional `detail` (or `address`): a muted second line in the list, and after the name in the closed select when two printers share a name.
- `OuiPrinterList`: only the name gives way; "In use" and Use keep their size and line up in one column (any language). The full name is the name's tooltip.
- `OuiBanner`: at 640 px and under the actions take their own row under the text and never sit over the title. New `compact` (one line: title, text cut off, More / Less once it does not fit; `expanded` starts it open, `moreLabel`, `lessLabel`; `data-test="banner-more"`). Kobra Control's `KcAlert` can become `<OuiBanner compact dismissible :expanded="tone === 'error'">`.
- `OuiDisclosure` (new): a native details/summary section with chevron, `title` (or `#title`), `meta` (or `#meta`), `icon`, `boxed` (card look), `v-model:open`. For the hand-rolled disclosures in Spooler (usage, stats, spool groups) and Organizer (More options). `OuiDetails` stays the one for technical text.
- `OuiSettingsPages` narrow (under 700 px): the list of pages reads as a menu (rows with a chevron, no "selected" mark on a page that is not open), instead of a highlighted item over an empty screen.
- `OuiSettings`: `layout="stack"` is centred on a wide window; the save bar's raw shadow is gone (the hairline stays).
- `OuiSetpoint`: the reading column takes "Target 220.0 °C · at target" on one line (160 px or more; narrow, the larger share), and rows line up. Kobra's own heater row can copy the columns.
- Secondary button in light theme: an edge (`--oui-button-edge`), so an enabled grey button no longer looks disabled.
- `OuiAppBar` stacked: a state with no room left is hidden instead of cut to a sliver.
- `theme.ts` uses no `light-dark()`: the surface ramp, overlay shadow and dialog mask are `--oui-ramp-*`, `--oui-shadow-overlay` and `--oui-mask` from `base.css`, right also before `applyOrcaTheme()`.
- Gallery `?screen=parts` (`p1`, `p2` same-named, `p6`, `p6-long`; `?lang=de|es|pl|zh-CN|cs` shows the default texts) with checks in `scripts/shots.mjs`: equal picker widths, an even Use column, banner actions clear of the title, Tab leaves a busy picker.
- @vitejs/plugin-vue 6.1.1, lucide-static 1.86.0.

Version 5.15.3 keeps `/*!` licence notes inside PrimeVue's CSS exactly as written (`trimPrimeCss()` used to drop a space after a comma in Quill's note) and adds `scripts/trimPrimeCssReal.test.mjs`. That test runs every installed `primevue` and `@primeuix` module through the plugin: modules that are not style modules must come back untouched, and in a style module only string literals may change (compared token by token with `@babel/parser`), each giving the same CSS as before under lightningcss. It fails on both earlier bugs. U1 Control's and Kobra Control's pages build byte-identical to 5.15.2; nothing has to change.

Version 5.15.2 limits `trimPrimeCss()` to PrimeVue's style modules (`@primeuix/styles`, `@primeuix/themes`, `primevue/<component>/style`). It matched string-like text in minified code too: in `@primeuix/utils` it rewrote a regex's `\r\n\t` as spaces, which made a dashboard widget overflow in one plugin on Linux and Windows. Checked on U1 Control's and Kobra Control's pages: the build with the plugin differs from the build without it only in ASCII whitespace. Plugins on 5.15.0 or 5.15.1 rebuild.

Version 5.15.1 fixes `trimPrimeCss()`: it turned the no-break space of an icon-only button's `content` into a plain space, so icon-only buttons lost their line height, and it reached into quoted CSS strings. Now only ASCII whitespace outside quotes is collapsed, `/*!` licence notes stay, and a space at a literal's end stays unless a brace or semicolon ends it. Checked: every PrimeVue and @primeuix style string gives the same CSS before and after (parsed with lightningcss). Plugins on 5.15.0 rebuild; nothing else changes.

Version 5.15.0 adds the saved-printers parts that U1 Control and Kobra Control each carried. It is additive; a plugin adopts them by replacing its own printer select and Settings > Printers list.

- `OuiPrinterSelect`: which saved printer the page drives, for the app bar's `#actions` (`size="small"`) and beside a print window's send button. `printers` (`OuiPrinterChoice`: `id`, `name`; `id` is a string or a number, whatever the page keys printers by), `v-model` the id, `label` (its accessible name, default "Printer"), `disabled`, `loading`. With fewer than two printers it renders nothing (`hasChoice(list)`). Attributes such as `data-test` go to the select.
- `OuiPrinterList`: the body of a Settings > Printers page, inside the page's `OuiFormSection`. `printers` (`OuiPrinter`: `id`, `name`, `address`, the line under the name), `active` (the id in use, marked "In use"), `full` (the Add form is off). Each row has Use, Edit (5.17.1, replacing Rename: the printer's form in its row, see above) and Remove, which asks first (`OuiConfirm`). The Add form has Name, then `#fields` (rows of the page's own, such as an API key), then Printer address with Add. `#found` comes last: a "Find printers" row of the page's own, whose suggestions can use the list's classes (`<ul class="oui-printers">`, `<li class="oui-printer">`, `<span class="oui-printer-id">`). It saves nothing: events `use(id)`, `edit({ id, name, address, ...values })`, `rename(id, name)` (old pages), `remove(id)`, `add({ name, address, ...values })` (trimmed); the page saves and passes the new list back. The typed name and address clear once the list grows.
- Strings: `labels` (`Partial<OuiPrinterLabels>`) over the English `OUI_PRINTER_LABELS` (`printer`, `inUse`, `use`, `rename`, `remove`, `removeTitle` with `{name}`, `cancel`, `none`, `name`, `namePlaceholder`, `address`, `addressPlaceholder`, `add`). `cleanName(text)` is how a typed name is saved.
- `scripts/trim-prime-css.mjs` exports `trimPrimeCss()`, a Vite plugin for the page build: PrimeVue's component styles ship as indented CSS inside JavaScript strings, which the minifier keeps as written; it rewrites those strings in `@primeuix` and `primevue` modules with comments dropped and whitespace collapsed (a space goes only beside `{ } ; , >`). About 13 kB off a page, so adopting the two parts above leaves more room than before, not less. Add it first: `import { trimPrimeCss } from '@orca-plugins/ui-foundation/scripts/trim-prime-css.mjs'`, `plugins: [trimPrimeCss(), vue(), viteSingleFile(…)]`. Tested in `scripts/trimPrimeCss.test.mjs`.
- Page-test hooks (`data-test`): `printers`, `printer-active`, `printer-use`, `printer-rename`, `printer-name` (the rename field), `printer-remove`, `printer-add` (the form), `printer-address`, `printer-add-btn`; the remove question is `OuiConfirm`'s (`[data-dlg="confirm"]`, `[data-dlg="cancel"]`). The gallery shows the list at `?screen=kobra-settings` under Printers.

Version 5.14.5 updates lucide-static to 1.85.0, which redraws the `link` and `unlink` icons. Nothing has to change.

Version 5.14.4 fixes the `#name` slot of `OuiSlot`, which never rendered: it passed the slot prop `name`, which Vue takes as the slot's own name. The prop is now `text` (the name shown), beside `empty`.

Version 5.14.3 exposes `current` (the selected page id, a ref) on `OuiSettingsPages` beside `select`, so `pages.value?.current` works. Additive.

Version 5.14.2 updates lucide-static to 1.84.0 and adds one prop. It is additive: nothing has to change.

- `OuiSettingsPages` `home`: `Record<string, string>` mapping the id of a group inside a page (an older page id) to the id of the page that holds it. `select(id)`, a link or `#<id>` naming the group opens that page, also when narrow, and puts focus on the group's heading. Ids not listed name themselves. A plugin that kept its own `SettingsPages.vue` only for this mapping can now import `OuiSettingsPages` and pass `:home`.

Version 5.14.1 adds what the plugins asked for while adopting 5.14.0. It is additive: nothing has to change.

- `OuiSavedCopy`: `asked` (OrcaSlicer was already asked to open the copy: Open is a secondary button; label it "Open again"), `statusState` (the status line as a state with its mark and colour, wrapping) and a `#status` slot, `bare` (no card of its own, for inside a panel), `openId` (the Open button's id). `labels.heading` is optional: without it the title names the section.
- `OuiRequirement` `optional`: something the plugin works without. Missing, its chip is neutral, not a warning, and how to get it is still shown.
- `OuiSlot` `#name` slot (props `text`, `empty`): the name line as a control, such as a spool picker's trigger.
- `OuiPresetMatch` `inline`: one line, the name itself is the Change trigger.

Version 5.14.0 applies a review of all six plugins' pages: what was wrong in a shared part is fixed here once. Most of it arrives with the update; the list under "To update" is what a plugin has to change.

Layout and cost:

- `OuiDashboard` packs every column on its own outside edit mode. A widget that is not `fill` is as tall as its content, whatever its rows; a `fill` widget (camera, log) is as tall as its rows; each sits 12 px under the widget above it in its own columns (`packTops` in `layout.ts`, tested). A tall card no longer stretches the cards beside it or pushes a camera below the fold. The rows of 32 px are the edit grid, where a row still grows to fit its tallest widget. A camera in a widget taller than its picture sits at the top, not in the middle.
- Edit mode: the frame's bar names the widget and the module's own header is blank meanwhile (the chip no longer covers the title); the size in grid units shows only while resizing; a widget's settings open in a small panel on the widget under its gear (switches with their name after them, nothing above the grid moves); New, Rename and Delete layout are one labelled menu (`labels.layoutMenu`) beside the Select.
- `OuiDashboard` `editTo` (a selector or an element, e.g. a `<span>` in the page header's actions): the layout Select and "Edit layout" go there while the dashboard is not edited, instead of taking a row over the cards.
- `OuiWidget.narrowOrder`: a widget's place in the single column of a narrow window (lower first; the rest follow in reading order).
- `OuiStatus`: the busy chip's halo animates `transform` and `opacity` on a pseudo-element instead of `box-shadow`. Measured on the reference dashboards with two busy chips, 10 s, main thread: 126 ms and 600 style recalculations before, 6 ms and none after.
- `OuiAppBar` never cuts a tab. Whether identity, tabs, state and actions fit one line is measured from what is in the bar (not a 760 px breakpoint): the state text gives way first, then the tabs get a line of their own, and in a window narrower than the tabs they wrap. On that second layout the state stays on the first line.
- `OuiJob` between 640 and 1100 px: name and times together, actions beside them, the bar across the full width. A file name breaks after `_ - .` or a space before it breaks inside a word. New `progressText` (the bar's `aria-valuetext`) and `detailTitle`.
- `OuiReadout`: a value and its unit stay on one line. `OuiSpool`: a black or charcoal filament has a clear rim on the dark theme. `OuiSlot`: an empty slot is one light row (badge, label, actions), with no drawn spool.

Forms and settings:

- `OuiFormRow`: every control starts at the same left edge (switches and radio groups no longer hug the right edge while fields start on the left); a number field is 220 px wide and a select 220 to 340 px, not as wide as the panel (PrimeVue's `fluid` on either gives it the row's width back); `end` puts a row's control at the right edge as before.
- `OuiSettings` measures its height again whenever anything beside it or beside one of its ancestors comes, goes or changes size, so a banner over the page that leaves no longer leaves the save bar hanging above the window's edge. `layout="stack"`: every section on one scrolling page with no list of pages, for a plugin with a handful of settings (two columns from 1000 px; each `.oui-stack` in the slot is a column).
- `OuiSettingsPages` is the `SettingsPages.vue` that five plugins each carried a copy of (list and page take turns under 700 px, focus to the page's heading, a flag on a page with an invalid field), with the same props, `select(id)`, `spg` class and `settings-back` hook, plus `layout="stack"`.
- `OuiSaveBar` for `OuiSettings`' `#footer`: the unsaved chip, what changed, Discard and Save. Save is off while nothing has changed. It emits `save`, or with `form` (a form's id) submits that form.
- A heading that takes focus from code draws no focus ring.

Notices:

- `OuiToastHost` is bottom-right (was bottom-left, over the first column's buttons); `position` moves it (`bottom-left`, `top-right`, with `--oui-toast-top`).
- `OuiBanner` reads from the top: mark, first line, actions and close button share the first line. Without actions the close button's room is kept on the first line only. `delay` (ms) holds a banner back until its condition has lasted that long. `details` (text, or `#details`) puts raw error text behind a closed disclosure (`detailsLabel`, `copyLabel`, `copiedLabel`).
- `OuiEmpty`: `delay` and `details` the same; `compact` is centred in its place like the block form.
- `OuiMenu` takes a `label` and works as a menu button's menu (its own button's click closes it).
- `OuiDetails` is that disclosure on its own; `copyText(text, selectElement?)` is the clipboard helper it uses (async clipboard, then `execCommand`, then selecting the text); `useDelayed(on, ms)` is the delay.
- `OuiRequirement`: `checkLabel` is optional and `hideCheck` drops the row's button; the detail line is in the normal font. `OuiRequirementList` wraps the rows and has the one "Check again" for all of them.
- `OuiSavedCopy`: the card for a run that saved a copy of the project (title, when, "Open in OrcaSlicer", "Copy path", one status line, notes). The path shows only when opening failed or the clipboard is refused.

Filament:

- `OuiPresetMatch` shows the preset's name and Change, and nothing about how the match was made: no score chip, no reasons line, no source tags, on the match or on its candidates. When `confident` is false and `labels.review` is given, a small warning mark with that sentence as its tooltip sits beside the name. Names are shown without a plugin's prefix and without the printer (`presetDisplayName(name, keepPrinter?)`, exported and tested); `pick` still gives the real name.
- `OuiSpoolPick`: every swatch has its name under it up to 24 colours (swatches only above that); `colourName(group)` gives the colour's word in the page language; tooltips and the dialog never show a hex key; `labels.hint` is one line under the swatches; the material filter's buttons are the small control height; rows out of view in a colour's dialog are not laid out or painted.

Files and lists:

- `OuiFileBrowser`: a click on a row looks at the file (the row is marked with `aria-current`, the detail shows it, and it is still the page's `selected`) without ticking its box or offering Delete; the checkbox, Cmd/Ctrl-click and Space select (`aria-selected`). The Delete key acts on the ticked files, else on the row that has focus. `columns` (`OuiFileColumn`) and `OuiFile.cells` add plain columns between the name and the size, shown from 1100 px (880 px without a tree). `viewToggle` false leaves out the list/grid switch. An empty folder is one centred sentence with no header row; its "0 files" stays in the bar for screen readers only.
- `OuiListRow` (in `<ul class="oui-list">`): a list row with its actions, and `selectable` for a row that is a toggle. `.oui-table`: a read-only table on a plain `<table>` (`th`/`td.oui-num` for figures, `data-dense`).
- `relativeTime(ms, locale?, now?)`: "now", "5 minutes ago", "yesterday", the date alone after a week, in the page's language. New icon `chevronLeft`.

To update from 5.13:

- Nothing breaks a build: every prop and export of 5.13 is still accepted (the six plugins' sources type-check against 5.14 unchanged). `OuiPresetMatch`'s `score`, `reasons`, `badge`, `labels.score` and a candidate's `score`, `reasons`, `badge` are ignored now; stop passing them, delete the strings that worded them, and give `labels.review`. A candidate's `note` is only the tooltip of a disabled candidate.
- Page tests that looked for a score or reasons, for `[data-test="dash-new"]`, `dash-rename` or `dash-delete` (now `[data-menu="…"]` items behind `[data-test="dash-menu"]`), for the toast stack on the left, for a ticked box, `aria-selected` or the bulk bar after a plain click on a file row (it is `aria-current` now), for a visible "0 files", or for `style.gridRow` on a dashboard cell outside edit mode (every cell is on row 1 there; the place is its top margin) need the new expectation. A widget's settings are still `[data-test="dash-settings"]` with the same `data-setting` hooks, now inside the widget's cell.
- Dashboards: give content widgets their real rows only if you care how they sit in edit mode; drop `fill` from a widget whose content has its own shape (an `OuiCamera` keeps 16:9); CSS that stretched a module's content to fill its cell (`flex: 1` chains under `.oui-dash-grid`) no longer has a taller cell to fill.
- Replace the plugin's `SettingsPages.vue` with `OuiSettingsPages`; a plugin with few settings adds `layout="stack"`. Put `OuiSaveBar` in the footer, or at least bind Save's `disabled` to "nothing changed".
- Wrap requirement rows in `OuiRequirementList`; move raw error text from banner sentences into `details`; give "waiting" banners a `delay`; replace hand-made saved-copy cards with `OuiSavedCopy`.
- Remove CSS written around the old parts: a `float` in `.oui-banner-text`, `align-items: flex-start` on a tall banner, `flex-wrap`, `order` or `flex` rules for `.oui-appbar-row`, `.oui-appbar-tabs` and `.oui-appbar-status` (a page's own rules still win over the bar's, so until they are removed the bar looks as that page wrote it), right-aligning or widths for `.oui-formrow-control`, a hint laid over the spool picker's search.

Version 5.13.0 adds `OuiSpoolPick`, a spool picker that asks for the colour first. It is additive; a plugin adopts it by replacing its own spool list or spool Select.

- The picker draws one swatch per colour, with a count when several spools share it, so what it draws grows with the colours on the shelf, not the spools: 2000 spools in 15 colours are 15 CSS circles, no spool renders. A colour with one spool picks it at once; with several, a dialog lists that colour's spools fullest first (grams, a fill bar, vendor, material, `#id`, location) and one is chosen there. `pick` (`id, spool`) is emitted after the dialog has closed and focus is back on the swatch.
- Spools are `OuiPickSpool`: `id`, `name`, `vendor`, `material`, `colour`, `colours` (two or more: multi-colour), `remaining` and `initial` grams, `location`, `low`. `groupByColour` (in `spoolPick.ts`, tested in `scripts/spoolPick.test.mjs`) groups them by normalised hex, a multi-colour spool by its set of colours, and spools without a colour together; groups run greys, then by hue, then multi-colour, then no colour.
- Strings come from the page in `labels` (`OuiSpoolPickLabels`: `label`, `spools` with `{n}` or a function of the count for plural forms, `noColour`, `choose`, `unknown`, `empty`). The optional parts show when their label is given: `search` and `noMatch` (fuzzy over brand, name, material and location; a number or `#number` is a spool id), `allMaterials` (material chips with two or more materials, `v-model:material`) and `none` (a "no spool" choice that emits `pick` with null). `selected` marks the colour and the row of the current spool; `grams` formats a weight. Escape on the swatches emits `close`.
- The reference gallery has it at `?screen=spool-pick` (`&state=dialog` opens a colour's dialog).

Version 5.12.0 makes long lists fast: `longList(count, itemSize)` gives a PrimeVue Select only the rows in view once it has more than `LONG_LIST` (50) options, and `fuzzyFilter` folds each name once instead of on every keystroke. It is a drop-in update; 5.11.0 updated the Lucide icons to lucide-static 1.80.0 and 5.10.0 added installing an Open Filament Database preset to `python/filmatch.py`.

- `ofd_preset(folder, profile)` fetches one OFD preset once into `folder/presets/<id>.json` and checks it (`ofd_problem`): its name and parent as the index gives them, only settings a filament preset takes (`OFD_VALUE_KEYS`; anything else is refused), every value a list of text, numbers finite, and, when given, a parent OrcaSlicer has. A refused preset is not kept.
- `flatten_ofd(preset, parent_config, filament_id)` makes a standalone preset: the parent's settings, OFD's values over them, `inherits` empty and a `filament_id` of the plugin's own (`own_filament_id`), so OrcaSlicer's sync from AMS loads it and not the generic parent. `ofd_values` gives OFD's values alone, for a plugin that layers them into its own presets (Spooler).
- `install_bundle(root, folders, bundle_id, …)` writes presets into a plugin's own local bundle in the first account folder OrcaSlicer takes (`user_folders`), next to the presets it holds, and reloads it; every file it replaces is kept first and put back when OrcaSlicer refuses the bundle. `safe_preset_name` keeps a preset name a safe file name (no words OrcaSlicer blocks in plugin paths).

Version 5.9.1: `python/filmatch.py` passes ruff's E713 (`not in`), which the plugins lint their copy with. Nothing else changes.

Version 5.9.0 adds read-only proposals from the [Open Filament Database](https://openfilamentdatabase.org) (OFD, data under the MIT licence, © OpenFilamentCollective) to `python/filmatch.py`. It is a drop-in update.

- `ofd_index(folder)` fetches OFD's OrcaSlicer index (`https://api.openfilamentdatabase.org/orcaslicer/index.json`) into `folder/index.json`, keeps it for a day, asks again with `If-None-Match` / `If-Modified-Since`, and keeps using the last good index when the network fails or the answer is not an index. A plugin calls it only while its user has turned OFD on, from a worker thread. `ofd_profiles` checks every entry (relative `.json` path, every field text).
- `rank_ofd(profiles, vendor, material, name)` proposes OFD presets of the same manufacturer and material, scored with the same reason codes as the other rankings. Without a manufacturer it proposes nothing.

Version 5.8.0 adds remembered filament matches and the shared preset picker. It is a drop-in update.

- `python/filmatch.py` ranks candidates with the reasons for each score (`rank_parents`, `rank_filament_presets`, `confident`; reasons are `[code, value]` pairs for the page to word) and keeps the matches the user confirmed in `matches.json` (`observation_keys`, `toolhead_keys`, `recall`, `remember`, `load_matches`, and `overrides_as_matches` for U1 Control's old `profile_overrides`). The picks of `best_parent` and `pick_filament_preset` do not change.
- `OuiPresetMatch` shows the preset a spool or slot is matched to, its score as a state chip, the reasons, and Change, which lists the other candidates in place.

Version 5.7.0 adds `python/filmatch.py`, the filament matching that Spooler, U1 Control and Kobra Control share: colour distance, material names, OrcaFilamentLibrary generic ids, Spooler's parent-preset choice and U1 Control's toolhead preset choice. It is plain Python (standard library only, no `orca` import) and ships in the package; each of those plugins' builds copies `node_modules/@orca-plugins/ui-foundation/python/filmatch.py` into its own Python package and a test checks the committed copy. Its tests (`python/tests`) run in `npm run check`; `python/generic_ids.py` refreshes the pinned OrcaSlicer ids. Nothing in the Vue sources changes.

Version 5.6.2 fixes bugs found in a second review. It is a drop-in update.

- The file browser's folder tree can always be reached with Tab, also after the open folder is renamed, moved or deleted, or when no folder is open.
- Picking an item in a context menu gives focus back to what opened the menu, so a dialog that the item opens returns focus there too, instead of to the page.
- A context menu opened in a window narrower than the menu stays on screen.
- A file or a dashboard widget no longer starts dragging on its own when the button was released outside the window before the drag began.
- `OuiSpark` skips a value that is `NaN` or infinite instead of drawing nothing.
- `OuiSetpoint` shows no "0–" placeholder when it has no `max`.
- `OuiHint` stays open while the keyboard is on it, even when the pointer leaves.

Version 5.6.1 fixes bugs found in review. It is a drop-in update.

- A settings page opened with a malformed address hash (`#%`) starts at its first section instead of not showing at all.
- A filament given as a one-element `colors` list without `color` shows that colour on `OuiSwatch`, `OuiSlot` and `OuiSpool`, not the unknown pattern.
- Dragging a dashboard widget while the page scrolls drops it on the row under the pointer.
- A stored dashboard with a broken layout entry opens the layout that was open, not its neighbour.
- `edit()` on a dashboard does nothing while it is one column, like the Edit button.
- A folder list whose parents loop no longer freezes the file browser.
- `OuiSlot` writes grams in the browser's locale when the page's `lang` is not a valid language tag (`pt_BR`) instead of failing.
- `OuiConfirm` gives focus back to an opener that is `position: fixed`.

Version 5.6.0: dashboard rows grow to fit content, so a widget is never cut off and a layout has no holes at any window width.

- A row is at least 32 px and grows when a widget's content needs more (a narrower window wraps more). The widgets beside it grow with the row, so both sides of a layout still end on the same row. A widget's `h` is now its least height in rows.
- `fill: true` on a widget (a camera, a log, a remote screen) keeps the old behaviour: it fills whatever its rows give it and never makes them taller; its body is still a size container, so a camera keeps its picture's shape.
- A content widget's body is an `inline-size` container named `oui-widget`: width queries work as before; height queries only match in a `fill` widget.
- Dragging and resizing map the pointer to the rows as they are laid out.
- A stored layout keeps its sizes: a least height that depends on the width (`rowsByWidth`) applies only when resizing.

To update from 5.5.0: mark the filling widgets `fill: true`, give content widgets the height they need at a wide window (rows grow for narrower ones), and replace height container queries in content widgets with width ones.

Version 5.5.0 lets a dashboard widget never clip, and lets a page change its default layout. It is additive.

- A widget's `minH` can be a function of its width: content that wraps needs more rows when the widget is narrower. `rowsByWidth({ 4: 8, 8: 6, 12: 3 })` builds one from measured steps (the rows of the widest step not above the width). Resizing, adding and stored layouts all keep each widget at least that tall, so a size the grid allows never makes its content clip or scroll.
- `replaceRetired(stored, retired, items)`: a stored layout whose widgets are still exactly an earlier default (`retired`, places and sizes, no settings) gets today's default `items`; every other layout stays as it was. Give the page's v-model value through it.
- Edit mode: the frame's bar (name, size, settings, remove) sits at the top right instead of across the widget, so it no longer hides the top of a widget without a header (a status block).
- A camera in a widget is centred on the camera's own ground, so a widget of another shape shows bars instead of a gap under the picture.

Version 5.4.0 adds a dashboard the user arranges: `OuiDashboard`, its layout model and `OuiWidgetMaximize`. It is additive: nothing else changes, apart from `OuiCamera` taking its shape from two variables.

- `OuiDashboard` lays a page's modules (widgets) on 12 columns and 32 px rows; every widget rises as far as it can, so there are no holes. The page gives `widgets` (id, title, icon, the module's component, its default, least and most size in columns and rows, and its settings), `defaults` (the default layout) and `labels`, and stores what `update:modelValue` emits in its own settings (not the browser's storage), handing it back as `v-model`. A widget with settings gets them as its `config` prop, defaults filled in.
- **Edit layout** shows quiet grid dots and, on each widget, a frame: drag it to move the widget, drag an edge or a corner to resize it (snapped to the grid, within its least and most size), the gear for its settings, × to remove it. **Add widget** lists every widget; those on the layout are marked. Keyboard: arrow keys move a focused widget, Shift and arrow keys resize it, Delete removes it, and the new place is said. **Save layout** keeps the edit, **Cancel** drops it; Escape cancels a drag.
- Layouts are named: new (from the current edit), switch (the select, kept with the dashboard), rename, delete (it asks; the last one stays) and **Reset to default** (kept by Save). At most 12, names unique in any case.
- Dragging and resizing use pointer events, never HTML5 drag and drop, which OrcaSlicer swallows on macOS (see 5.1.0).
- What is stored is checked before it is shown (`validateLayout`): anything that is not a dashboard gives the default; unknown widgets, a second copy, unknown settings and values out of range are dropped; sizes are brought within each widget's limits and overlaps resolved. `scripts/layout.test.mjs` (in `npm run check`) covers place, move, resize, gravity, add, remove and validation.
- Each widget's module (an `OuiPanel`) fills its cell; its body scrolls inside and is a size container named `oui-widget`, so a widget can fit its content to its size with `@container oui-widget (...)`. An `OuiCamera` in a widget keeps its picture's shape and fits both ways.
- Narrower than `narrowAt` (640 px), the dashboard is one column in reading order, each widget as tall as its content, and is not edited.
- `OuiWidgetMaximize`, in a module's header actions, shows that widget alone, as tall as the window; Restore or Escape brings the grid back. Outside a dashboard it draws nothing.
- `OuiCamera`: `--oui-camera-w` and `--oui-camera-h` (16 and 9 by default) set its box's shape.
- New icons: `maximize`, `minimize`. New exports: `OuiDashboard`, `OuiWidgetMaximize`, `OUI_DASHBOARD_LABELS`, `validateLayout`, `COLS`, types `OuiWidget`, `OuiDashboardLabels`, `OuiDashboardState`, `OuiLayout`, `OuiLayoutItem`, `OuiWidgetSetting`, `OuiWidgetSize`, `OuiWidgetValue`.

To use it, replace the page's fixed dashboard grid with `<OuiDashboard v-model="stored" :widgets :defaults :labels />`, keep the value in the plugin's settings, and give each module that is worth enlarging an `OuiWidgetMaximize`.

Version 5.3.0 rounds out `OuiFileBrowser`'s context menus, lets folders be dragged, and fixes its icons and card names. It is additive: no prop, slot or event is removed.

- Right-click works everywhere in the browser. On a file or card it shows what it did in 5.2. On a folder it adds Refresh (a root offers only New folder and Refresh). The empty part of the list offers New folder, Select all, List/Grid and Refresh; the empty part of the tree offers New folder and Refresh. Refresh is a new `refresh` event, which `useFileBackend` handles by reading again; label it with `labels.refresh`.
- `OuiMenu` is the menu itself, now its own component (`open(event, items)`), so a page can give its other lists the same menu; U1 Control uses it on its time-lapses. `OuiFileMenuItem` is now an alias of `OuiMenuItem`, which adds `separator` and `id` (`data-menu`, a test hook).
- Folders can be dragged in the tree onto another folder of the same root, including the root itself, with the same ghost as files. Refused targets are dimmed: the folder itself, everything inside it, the folder it is already in, and other roots. The drop emits `move-folder`. This needs `foldersMovable`, which comes from `useFileBackend` when the backend has `moveFolder`. Files still drop on folders as before.
- Icons, one family at one size: Rename is `rename` (pencil-line), Move to… is `folderMove` (folder-input), New folder is `folderPlus`, Delete is `trash`, Select all is `selectAll` (list-checks), and the view switch is `viewList`/`viewGrid` (layout-list, layout-grid). Menu icons are 16 px and muted until the item is hovered or focused. The `list`, `grid`, `edit` and `move` icons are unchanged for the pages that use them.
- Grid cards show the name without its extension, on two lines at most with an ellipsis, breaking after `_`, `-`, `.` or a space rather than inside a word. The extension and the size go under the name, and the card's tooltip has the whole name.

Version 5.2.1 keeps `OuiFileBrowser`'s context menu open until focus moves elsewhere in the page or the pointer is pressed outside it: the list's own focus keeping (after rows change) could take focus from a menu just opened and close it. Nothing else changes.

Version 5.2.0 makes `OuiFileBrowser` work like a desktop file manager. It is additive: nothing is removed, and a page that passes none of the new props behaves as in 5.1.1, apart from the fixes.

- Naming in place, as in Finder. "New folder" (now a real button beside the path) adds the folder at the top of the list with its name selected; "New folder" on a folder's context menu adds it under that folder in the tree. Rename (context menu or F2) opens the name of a file (the name without its extension is selected) or a folder. Enter or a click elsewhere in the page commits, Escape cancels. A refused name (checked here, or rejected by the storage) is shown under the field, which stays open. Losing focus to another window commits nothing. 5.1 dropped the field on any blur, so in OrcaSlicer it could vanish before anything was typed; and with the button in the list, its field was found only in the tree.
- Context menus, by right-click or the keyboard's menu key, on files in the list or grid and on folders in the tree. A file in the selection acts for the whole selection. The menu holds the page's own items (`fileMenu`, `folderMenu`), then Rename, "Move to…" (a question with the folders it can go to) and Delete; on a folder, also New folder. Deleting a folder asks first and warns that what is in it goes too. Arrow keys move through the menu and Escape closes it.
- Grid view: a switch at the end of the bar shows the files as cards (picture, name, size) with the same selection, drag, menus and rename. Up and Down move a line of cards. The choice is kept in the browser's storage, per page and `viewKey`.
- Fuzzy search helpers, `fuzzyMatch(query, name)` and `fuzzyFilter(items, query, nameOf)`: case, accents and separators (`_ - .` and space) do not matter, the letters only have to be in order, and the results come best first (exact, prefix, word start, contiguous, then with gaps). Give the result's hits to `OuiFile.match` to mark the matched letters, and set `ranked` so the column sort does not reorder the results. `scripts/fuzzy.test.mjs` runs in `npm run check`.
- `longList(count, itemSize)` is the `virtualScrollerOptions` for a PrimeVue Select, MultiSelect or Listbox that can hold thousands of options (spools, filament presets): past `LONG_LIST` options only the rows in view are drawn, each `itemSize` px tall; shorter lists stay plain. Count a grouped Select's group headers as rows.
- Backend: `rename`, `moveFolder` and `removeFolder` on `OuiFileBackend` give the browser `renamable`, `foldersMovable` and `foldersRemovable`. `useFileBackend` passes `act`, so the name field shows a storage's refusal. The open folder follows a folder that is renamed or moved, and goes up when its folder is deleted. Use `defineExpose` methods `newFolder`, `rename`, `moveFolder` and `deleteFolder` to wire a page's own buttons.
- New labels: `rename`, `move`, `moveTitle`, `removeFolderTitle`, `removeFolderText`, `listView`, `gridView`. New types: `OuiFileOp`, `OuiFileMenuItem`, `OuiFileAction`. New icons: `grid`, `list`.

Version 5.1.1 draws the folder context menu of `OuiFileBrowser` itself (one item, at the pointer, Escape or leaving it closes it) instead of PrimeVue's `ContextMenu`, which added 36 kB to every page that has the file browser; nothing else changes.

Version 5.1.0 makes dragging files onto a folder work inside OrcaSlicer and lets `OuiFileBrowser` make folders. It is additive: no prop, slot or event is removed or changed.

- `OuiFileBrowser` drags with pointer events instead of HTML5 drag and drop. OrcaSlicer on macOS replaces WKWebView's drop handling for the whole app (`src/slic3r/Utils/MacDarkMode.mm`, category `WKWebView (DragDrop)`: `draggingEntered:`, `draggingUpdated:` and `performDragOperation:` are swapped for versions that never reach WebKit), so a page never got `dragover` or `drop` and a drop did nothing. Pointer events reach the page in WKWebView, WebView2 and WebKitGTK.
- While dragging, the file (its picture and name, and a count when several are dragged) follows the pointer; folders that cannot take the files are dimmed with a not-allowed cursor, and only the folder under the pointer is marked. A release on another place, or Escape, sends the file back to its row (at once with reduced motion). Rows no longer carry `draggable`; a storage without folders, or that cannot move, has no drag at all.
- New folder: a backend with `createFolder(parent, name)` (resolving to the new folder's id) gives the browser `creatable`, which offers "New folder" beside the path (in the open folder) and on a folder's context menu in the tree (in that folder). The name is typed in the tree, starting from `labels.newFolder` with a number added if a sibling has it; Enter makes it, Escape or leaving the field drops it. The browser refuses an empty name, '/', '.', '..', spaces at either end, more than 255 characters and a sibling's name (any case), saying why under the field (`labels.folderError(reason)`, English by default), and emits `create-folder` with `{ parent, name }`. `useFileBackend` runs it like a move (one at a time, the list read again after) and opens the new folder. New optional labels: `newFolder`, `folderName`, `folderError`; new type `OuiFolderNameError`; new icon `folderPlus`. `onError` and `onDone` can now be called with `'create'`.

Version 5.0.8 updates dependencies only; no source, style or API changes:

- Vue 3.5.45 → 3.5.46 (runtime dependency; consumers pin the same version in their own `ui/package.json`).
- lucide-static 1.73.0 → 1.77.0 (build-time icon source for `src/icons.ts`).
- PrimeVue and PrimeUIX stay as they were.

To update from 5.0.7, replace `ui/shared/` with the 5.0.8 snapshot, set `vue` to 3.5.46 in the plugin's `ui/package.json`, update its lockfile and rebuild.

## 5.0.7

Version 5.0.7 fixes `OuiFileBrowser` in narrow windows; nothing else changes:

- Stacked (the browser narrower than 980 px), the detail pane sat under the table in a row as tall as its content and took the height first: with a tall detail the table was left one row, or none. The detail now gets at most 40 % of the height (30 % when the tree is stacked above as well, which gets at most 26 %) and scrolls inside it; the table keeps the rest.
- A toolbar that wrapped to two lines was cut off by the rows below it. The toolbar, the selection bar and the foot keep their height; only the rows give way.
- With no folders, the `#toolbar` slot sat at the right end of the bar. It is now as wide as the bar and starts at its left; a page spreads its items with `.oui-spacer`.

To update from 5.0.6, replace `ui/shared/` with the 5.0.7 snapshot and rebuild. Remove any plugin rule on `.oui-files-grid`'s rows or on `.oui-files-tools`.

## 5.0.6

Version 5.0.6 fixes what the U1 Control migration found in `OuiSetpoint` and the file browser. Nothing is removed.

`OuiSetpoint`, fixes:

- A reading that changed while the user typed erased the field: every render gave PrimeVue's number field new objects for two of its props, so it redrew itself from its model, which did not yet hold what was being typed. A printer's status tick did it every second or two. The objects are now the same between renders and the model follows every keystroke.
- Set stayed disabled until the field was left. It is enabled from the first digit, and a click that does not take focus from the field (a test, a script) sends what was typed.
- Without `validate`, what is sent is always within `min`..`max`, however Set was reached.

`OuiSetpoint`, new and optional:

- `v-model:draft`: what the field holds at every keystroke (a number, or null when blank), so the page can judge a value while it is typed, and clear the field.
- `invalid`: the page's verdict on what is typed. Set is disabled and the field marked at once, with no press of Set; the reason goes in `error`. `errorId` sets the id of that reason line.
- `maxFractionDigits` (decimals; default none, as before), `locale` (the language numbers are typed in), `inputProps` (more props, attributes and listeners for the number field).
- `setAriaLabel` and `offAriaLabel`: accessible names for Set and Off on a page with several rows.

File browser:

- Focus after a delete or a move was lost when the storage answered after the question had closed (any real printer): the component could update twice in one flush and forget that it had focus. It now remembers until it has acted.
- `useFileBackend` asks for the open folder's files alongside the folder tree instead of after it.

To update from 5.0.5, replace `ui/shared/` with the 5.0.6 snapshot and rebuild.

## 5.0.5

Version 5.0.5 keeps a state chip whole in a narrow `OuiPanel` header; nothing else changes:

- In 5.0.4 the meta gave way first, so an `OuiStatus` in the header's meta could shrink to just its mark when the title and the actions still fitted on the line ("1 needs attention" became a lone warning triangle at 380 px). A meta that holds a state chip is now as wide as the chip, and it is the actions that go to the second line. Text meta still shortens with an ellipsis.
- This uses `:has()`. In a web view without it (WebKit before 15.4) the chip shrinks as it did in 5.0.4; nothing else is affected.

To update from 5.0.4, replace `ui/shared/` with the 5.0.5 snapshot and rebuild. A header with a state chip, a title and actions can be one line taller in a narrow dock than it was.

## 5.0.4

Version 5.0.4 fixes `OuiPanel`'s header in narrow places; nothing else changes:

- A header that could not shrink (a title, a state chip and two buttons; or one holding a select) set the least width of its whole column: a page in the 380 px dock came out about 445 px wide and scrolled sideways. The header now wraps inside its panel: the meta gives way first, then the actions go to a second line, then they wrap among themselves, and a long title breaks beside its icon. Where there is room it is one 40 px line, as before.

To update from 5.0.3, replace `ui/shared/` with the 5.0.4 snapshot and rebuild. Remove any `flex-wrap` a plugin put on `.oui-panel-head`.

## 5.0.3

Version 5.0.3 takes in what the Kobra Control and U1 Control migrations found. It is additive: no prop, slot or event is removed, and a component given none of the new props behaves as in 5.0.2, apart from the fixes.

Fixes:

- `OuiFileBrowser`, detail pane: when its content was taller than the browser, the picture's row shrank to nothing and the picture was drawn over the name and facts. Rows are now as tall as their content and the pane scrolls.
- `OuiFileBrowser`, Delete key: on a focused row with nothing selected, the first press selected the row and asked nothing. It now asks at once.
- `OuiFileBrowser`, focus: after a delete or a move, focus stays in the list (the first row, or the list when it is empty) instead of falling to the page.
- `OuiFileBrowser`, the last column is 168 px (was 132): a short date and time fits in English and pt-BR.
- `OuiConfirm`: once closed, focus goes back to what had it when the dialog opened, if that is still on the page; then it emits the new `closed` event.
- `OuiSetpoint`: `describedby` now reaches the number field itself (PrimeVue was putting it on the field's wrapper).

New, all optional:

- `OuiSetpoint`: `inputId` (an id for the field, and a real `<label>`), `error` (a line under the row, from the page), `validate` (asked before every `set`; it can refuse a value, with a reason shown in that line, and may be async; with it the field no longer clamps to `min`..`max`), `offAlways` (Off stays enabled with no target).
- `OuiFileBrowser`: `sort` (the order the list opens in, e.g. `{ key: 'modified', down: true }`); a `#folder` slot beside the path for what can be done to the open folder (rename, move, delete, new folder); `readonly` on a folder (its files can be looked at, not moved, deleted or added to).
- `OuiCamera`: a `frame` event each time the built-in picture has loaded; `fit="contain"` to show a picture that is not 16:9 whole; a `#picture` slot for a page's own player (`<video>`, canvas).
- `OuiPanel`: `hintId`, the id of the hint's text, for a control's `aria-describedby` (`OuiHint` takes `id`).

To update from 5.0.2, replace `ui/shared/` with the 5.0.3 snapshot and rebuild. Then remove what a plugin added to work around these: its own heater row, CSS on `.oui-files-detail`, `.oui-files-move` or the date column, a click on a column header at mount, folder actions in `#toolbar`, a `<video>` laid over `OuiCamera`, a captured `load` listener on the camera, and focus moved by hand after a delete.

## 5.0.2

Version 5.0.2 fixes `OuiHint` (and so every `OuiPanel` with a `hint`); nothing else changes:

- A closed bubble was only invisible, and still counted toward the page's width: an (i) near the right edge gave the page a horizontal scrollbar, and its open bubble was cut off by the window. Closed, the bubble is now `display: none` (it is still the button's `aria-describedby` text).
- Each time it opens, the bubble is placed against the window: under the button and starting at it when that fits, moved left as far as it must, and above the button when there is no room below. No prop is needed for an (i) near an edge. `end` still exists and is now only a preference.

To update from 5.0.1, replace `ui/shared/` with the 5.0.2 snapshot and rebuild. Remove any CSS a plugin added to move or hide `.oui-hint-bubble`, and any `end` added only to avoid the overflow.

## 5.0.1

Version 5.0.1 makes the Files tab one component for both printer plugins; nothing that 5.0.0 pages rely on changes:

- `useFileBackend(backend, options)` (new, `src/components/fileBackend.ts`) turns a storage adapter (`OuiFileBackend`: `folders()`, `list()`, `remove()`, `move()`) into the props and handlers of `OuiFileBrowser`: reading, the failure state with its retry, running a move or delete and reading again afterwards.
- `OuiFileBrowser` works over a storage with no folders (`folders` omitted or empty): no tree, no path, no "Move to", no dragging; the table takes the rail's place and multi-select, delete and the detail panel are unchanged. `movable` false keeps the tree and drops moving. New props `error`, `busy`, `movable`; new event `retry`; new optional labels `loadFailed`, `retry`. `folders` and `folder` are now optional.

To update from 5.0.0, replace `ui/shared/` with the 5.0.1 snapshot (one more file) and rebuild. `MIGRATION-5.0.md` has the adapter's contract.

## 5.0.0

Version 5.0.0 is a redesign and a breaking release: the pages take OrcaSlicer's own colours. `DESIGN.md` is the specification, `MIGRATION-5.0.md` the procedure for a plugin. In short:

- Every surface is one of OrcaSlicer's neutral greys, the same in all six plugins. Nothing is tinted by the plugin any more.
- The primary action, focus, selection and progress are OrcaSlicer's teal. The everyday button is its grey regular button.
- The plugin's hue (`installOrcaUI(app, locale, accent)`, unchanged) is only its mark tile and the line under the open app-bar tab.
- One page grammar: `OuiAppBar`, `OuiPageHeader`, at most one `OuiBanner`, then `.oui-dash`, `.oui-split` or `OuiSettings`. Modules are `OuiPanel` with a 40 px neutral header; what a module needs explained is its `hint`, not a paragraph under it.
- New components: `OuiPageHeader`, `OuiHint`, `OuiControlRow`, `OuiCamera`, `OuiFileBrowser`. `OuiJob` is now a compact status block with a 72 px picture.
- Removed: the per-accent surface roles, `--oui-band`, `--oui-on-band`, `.oui-on-band`, the filled `.oui-hero`, the solid icon tile and the solid state chip. `--oui-primary` is now the teal button fill: text and marks in the primary colour use `--oui-primary-text` and `--oui-primary-mark`.

To update from 4.2.2, follow `MIGRATION-5.0.md`. Dependencies do not change.

## 4.2.2

Version 4.2.2 draws a loaded spool whose amount is unknown as loaded, not as empty:

- `OuiSpool` with a `color` (or `colors`) and `fraction` null draws the full reel in that colour with a small "?" badge in its top-right corner, in the page's surface and text colours, and sets `data-unknown` (with `data-level="1"`). With no colour, `fraction` null is still the bare reel (`data-level="8"`), as is a fraction of 0. A known fraction draws as before. The spool stays `aria-hidden`: keep saying "weight unknown" in the text next to it.
- `OuiSlot` passes an unknown amount through as null instead of drawing a made-up 60 % level; an empty slot is still the bare reel. A slot with `#amount` still draws its spool from `remaining` and `initial`: a percent-only tray passes `:remaining="64" :initial="100"` alongside its `#amount`, or the spool shows the unknown badge next to a known percentage.

Plugins that passed `remaining` 0 of `initial` 1 (or a fraction of 0) to avoid the 60 % level should pass the real fraction, or null when unknown. To update from 4.2.1, replace `ui/shared/` with the 4.2.2 snapshot and rebuild.

## 4.2.1

Version 4.2.1 fixes the 4.2.0 notices; nothing is removed:

- When the stack is full, the toast that leaves is the oldest that is neither an error nor carries an action; only when every toast is one of those does the oldest leave.
- A toast's action runs, and the toast closes even if the action throws. A toast with an action stays 8 s by default.
- Toasts count down only while the page is visible and has focus (`document.visibilityState === 'visible'` and `document.hasFocus()`): switching to another OrcaSlicer tab or app holds every timer, and coming back resumes each with the time it had left. Hover and focus still hold a toast. Errors never leave by themselves, whatever timeout is passed. Pages tested in jsdom or headless Chrome must report focus (`document.hasFocus`) for timed toasts to leave.
- `OuiBanner` takes `show` (default true): pass the banner's condition there instead of `v-if`. When it turns false, or the `dismissKey` changes, the stored dismissal is forgotten, so the same problem coming back later shows again.
- Closing a toast that holds focus (its X, its action, from code, or the stack making room) puts focus back where it came from at that moment, not after the leave animation. A plugin's own focus workaround can go.
- A toast's title and body are separated by a space in the text, so they read as two sentences to screen readers and tests.
- `OuiRequirement` takes `disabled` (Check again off, for example while there is nothing to check against yet).
- `OuiSettings` lifts the toast stack above its save bar itself while the bar is on screen (`--oui-toast-bottom` on the root) and gives the space back when Settings is hidden or unmounted. Delete a plugin's own `--oui-toast-bottom` for Settings.

To update from 4.2.0, replace `ui/shared/` with the 4.2.1 snapshot and rebuild.

## 4.2.0

Version 4.2.0 adds notices that never stay on screen for good, and a row for what a feature needs:

- `OuiToastHost` and `useToast()` (`src/components/toast.ts`): one toast stack per page, bottom-left, newest at the bottom, at most four. `useToast().show({ tone, title, body?, action?, timeout?, key? })`; tones `info`, `success`, `warn`, `error`. Every toast has a close button (`closeLabel` on the host, default "Close"); info and success leave after 5 s, warnings after 8 s, errors stay until closed; hover or focus holds the timer; errors are `role="alert"`, the rest `role="status"`; a `key` replaces the toast with the same key instead of stacking a copy; motion follows `prefers-reduced-motion`. Mount `<OuiToastHost :close-label="…" :label="…" />` once at the end of the app root. A page with a bar along the bottom edge sets `--oui-toast-bottom`.
- `OuiBanner` takes `dismissible`, `dismissKey` and `closeLabel`, and emits `dismiss`. With `dismissKey` the dismissal is remembered for the session (`sessionStorage`); put what the banner is about in the key (`spoolman-down:<url>`, `unconfirmed:<count>`) so it comes back when that changes, not on every poll.
- `OuiRequirement`: one row for "this feature needs X" in a Settings section: `name`, `why`, `status` (`found`, `missing`, `checking`, `unknown`) with `statusLabel`, `detail` (where it was found), `installText`, `installUrl`, `installLabel`, `checkLabel`, `checking`; emits `check` ("Check again") and `open` (the install link: open the address in the system browser; without an `open` listener the address is shown as text).

Nothing that 4.1.0 pages rely on changes. To update, replace `ui/shared/` with the 4.2.0 snapshot and rebuild.

## 4.1.0

Version 4.1.0 draws the spool with the photo spool again: `OuiSpool` shows the product render of the reel (eight fill levels, `src/assets/spool/*.webp`, 72 kB) with the winding tinted to the filament colour or colours, as Spooler, Kobra Control and U1 Control drew it before 4.0.0. Its props are unchanged, plus an optional `direction` (`coaxial` or `longitudinal`) for how a multi-colour filament's colours run; without it they sit side by side. It also fixes the page height and turns settings into tabs:

- The page fills the whole tab at every height and follows it when the window is resized. `html` and `body` carry the page colour (OrcaSlicer's grey no longer shows under a short page), `body` is at least the viewport (`100dvh`, `100vh` where the web view lacks it) and `#app` and its root grow to fill it. The document keeps its one scrollbar. A plugin's own `html, body, #app { min-height }` or shell `min-height: 100vh` is no longer needed; delete it.
- `OuiSettings` shows one section at a time, picked from tabs: a side list when wide, a scrolling strip when narrow (`role="tablist"`/`tab`/`tabpanel`, arrow keys, Home and End). `.oui-stack` wrappers in its slot are flattened, so there are no columns left. It is as tall as the window under what sits above it, so the selected section scrolls inside and the save bar is always on screen, also after the window is made shorter: the height is CSS (`dvh`) and the offset is measured again on every resize. It remembers the last tab per page, opens `#<section id>` from the address, and `select(id)` (template ref) opens one from code. Section ids, props, slots and the `.oui-settings-link` / `.oui-settings-foot` classes are unchanged.

To update from 4.0.1, replace `ui/shared/` with the 4.1.0 snapshot (now including `src/assets/spool/`), delete any root height rules of your own and rebuild. Page tests that fill a field in a section other than the first must pick its tab first (`.oui-settings-link[data-section="<id>"]`).

Version 4.0.1 adds three things the Spooler migration needed, and changes nothing that 4.0.0 pages rely on: `OuiSlot` takes an `#amount` slot that replaces its weight line and level bar (percent-only trays, hidden weight or bar, other units), and its built-in line formats numbers in the page language instead of the browser's; an `OuiTab` can carry `attrs` (test hooks on the tab button) and `attention` (a dot with an accessible name). To update from 4.0.0, replace `ui/shared/` with the 4.0.1 snapshot and rebuild.

Version 4.0.0 is a redesign, not a patch: a colour system (one accent per plugin, seven hues, state colours), one icon set (`src/icons.ts`: 86 Lucide icons and 11 drawn for the family), a real type scale, denser controls, and for the first time shared Vue components (`src/components/`) for the structures the six plugin pages have in common. `DESIGN.md` is the specification. Runtime dependencies are unchanged (Vue 3.5.45, PrimeVue 5.0.5, @primeuix/themes 3.1.1); the icons are copied in at build time from the dev dependency `lucide-static` 1.73.0 (ISC, `licenses/Lucide.txt`), so consumers install nothing new. The typeface is Manrope, embedded as a 21,476 B subset (`src/fonts/Manrope.woff2`, SIL OFL 1.1, `licenses/Manrope.txt`). No image was added. Reference screens for all six plugins, with before/after pairs, are in `evidence-4.0.0/index.html` (MOCK data).

## Migrating a plugin from 3.1.0

`MIGRATION-4.0.md` is the full procedure for a roll-out (vendoring, accent, policy, icons, the component mapping per plugin, what must not change, per-repository risks, known limits). In short:

1. Replace `ui/shared/` with the 4.0.0 snapshot (every file in `manifest.json`, now including `src/components/*`) and run `node shared/scripts/check.mjs`.
2. Nothing else is required for the page to build: `installOrcaUI`, `applyOrcaTheme`, `primeVueOptions`, `OrcaPreset`, `UI_VERSION` and the licence handling are unchanged, and every 3.1.0 colour variable still exists (`--oui-background`, `--oui-surface`, `--oui-text`, `--oui-muted`, `--oui-border`, `--oui-control-border`, `--oui-primary`, `--oui-on-primary`, the three state pairs). Measured on a minimal page, this step alone adds 41.8 kB (26.1 kB gzip), of which 28.7 kB is the embedded font. The preset now reads the `--oui-*` variables, so `applyOrcaTheme()` has to run before the app mounts, as every plugin already does. Pass the plugin's accent as the third argument of `installOrcaUI` (Kobra Control `violet`, U1 Control `cobalt`, Spooler `magenta`, Print Calculator `lime`, Organizer `sky`, Embedder `teal`); without it the accent is teal, as in 3.1.0.
3. What changes without touching your code: body text is 13 px (was 14), controls are 32 px high (were 38) and small ones 26, panels have an 8 px radius, the default `secondary` button is a quiet raised key instead of an outlined one, status-coloured buttons are tinted, and solid `danger` is a saturated red in both themes. Re-take every screenshot and re-check any test that asserts a pixel size, a radius or a computed colour.
4. Removed: `--oui-danger-hover` and `--oui-on-danger` (use `--oui-danger-solid-hover`, `--oui-on-danger-solid`); the classes `.oui-header` (use `OuiAppBar`), `.oui-result` (`OuiReadout`), `.oui-section` and `.oui-empty` (`OuiEmpty`). `.oui-panel` and `.oui-toolbar` are now the classes of `OuiPanel` and `OuiToolbar`: use the components. `.oui-number` still works; `.oui-num` is the new name. `.oui-meta`, `.oui-muted`, `.oui-field`, `.oui-table-wrap` and `.oui-error-detail` are unchanged.
5. New variables: `--oui-raised`, `--oui-inset`, `--oui-primary-soft`, `--oui-band`, `--oui-on-band`, `--oui-on-state`, `--oui-info`, `--oui-info-bg`, `--oui-danger-solid` (+ hover, on), `--oui-tool1`…`4`, `--oui-on-tool`, and the seven hues `teal`, `sky`, `cobalt`, `violet`, `magenta`, `lime`, `orange`, each with `-soft`, `-hover` and `--oui-on-…`. The surface variables now differ per accent.
6. Then move the page onto the shared components and delete the local CSS they replace. Import them from `../shared/src/components` (they are not re-exported from `../shared/src`, so unused ones cost nothing): all twenty-one together add 48 kB (13 kB gzip). Import icons by name from `../shared/src/icons` (about 0.2 kB each) and delete the plugin's own icon files and its icon loader, keeping only the identity mark. `OuiSpool` draws the spool from the fifteen WebP layers Kobra Control, U1 Control and Spooler used to carry each; delete the plugin's own copies.
7. Do not write `light-dark()` in plugin CSS: the build rewrites it and it stops following the host theme. Use the `--oui-*` variables, or `.orca-dark` for anything else.
8. Every page policy must allow `font-src data:` for the embedded typeface: change `font-src 'none'` to `font-src data:` in `ui/tests/page/cdp.mjs` of Kobra Control, U1 Control, Spooler and Embedder, and add `font-src data:` to the Calculator's policy (`ui/vite.config.ts`) and the Organizer's (`ui/scripts/verify-browser.mjs`). Without it the browser reports a violation (which those tests fail on) and the page falls back to the system font. The Calculator's 960,000 B limit (`.github/workflows/ci.yml`, `publish-orcacloud.yml`, `ui/tests/build.test.ts`) does not hold the drop-in step (938,770 + about 41,800): raise it to 1,010,000 B and bring the page back down as its local CSS is deleted.
9. Surfaces are tinted by the accent, the app bar is a solid band, the default `OuiStatus` is a solid chip and `severity="danger"` is the standard destructive button: re-take every screenshot.

To rebuild the font subset (not part of the build; needs uv):

```sh
uvx --from fonttools --with brotli fonttools varLib.instancer Manrope.ttf wght=400:700 -o Manrope-400-700.ttf
uvx --from fonttools --with brotli pyftsubset Manrope-400-700.ttf --output-file=src/fonts/Manrope.woff2 --flavor=woff2 \
  --unicodes="U+0020-007E,U+00A0-00FF,U+0152,U+0153,U+2013,U+2014,U+2018,U+2019,U+201C,U+201D,U+2022,U+2026,U+2030,U+2032,U+2033,U+20AC,U+2190-2193,U+2212,U+2260,U+2264,U+2265,U+00D7" \
  --layout-features="kern,liga,tnum,lnum,case,ccmp,locl,mark,mkmk,calt" --no-hinting --desubroutinize
``` Keep `--use-mock-keychain --password-store=basic` on every headless Chrome.

## Earlier versions

Version 3.1.0 moves the build tools to TypeScript 7.0.2 (the native compiler). TypeScript 7 has no JS API and vue-tsc 3.3 needs one, so `scripts/vue-tsc.mjs` runs vue-tsc on the TypeScript 6 compiler from Microsoft's `@typescript/typescript6` package. Consumers add `typescript` 7.0.2 and `@typescript/typescript6` 6.0.2 as dev dependencies and type-check with `node shared/scripts/vue-tsc.mjs --noEmit`. The runtime, preset and palette are unchanged.

Version 3.0.2 restores the 4.x text metrics: the preset sets `typography.lineHeight: inherit` (aura-compat's `normal` reached whole views through Tabs and shrank fields from 38px to 35px), and `base.css` keeps the button label weight on `.p-button-label` instead of the `.p-button` root, so slot content is not bold.

Version 3.0.1 works around a PrimeVue 5.0.5 Tabs bug: `Tab` reads `$refs.tabs` from `TabList`, which 5.x renamed to `content`, so Home, End and arrow wrap-around threw. `installOrcaUI()` registers a global mixin that aliases the ref. Remove it once PrimeVue fixes `Tab`.

Version 3.0.0 moves to **PrimeVue 5.0.5 + @primeuix/themes 3.1.1** with the `aura-compat` base (Aura with the 4.x sizes, so layouts keep their measures). PrimeVue 5 is no longer MIT: it is under the PrimeUI License and needs a key. The Community License key lives in `src/license.ts` and is passed by `primeVueOptions()`; it is verified offline. It expires on 2027-11-13 (30 days grace): renew it, release a new foundation version and rebuild all six plugins, or every plugin page shows PrimeVue's "Invalid PrimeUI License" banner. PrimeVue 5 colours use CSS `light-dark()` with `color-scheme`, which `applyOrcaTheme()` sets: hosts need WebKit 17.5+ (macOS), WebView2 (Windows) or WebKitGTK 2.44+ (Linux).

Version 2.0.3 updates the build tools only (Vite 8.3.8, @vitejs/plugin-vue 6.0.11); the runtime, preset and palette are unchanged.

Version 2.0.2 omits the locale option for English so PrimeVue retains its built-in labels. Passing an explicit undefined locale erased those defaults and broke Tabs. Consumers should use installOrcaUI directly instead of filtering this option locally.

Version 2.0.1 fixes focus-ring contrast for secondary/info/success/warn buttons and ensures reduced-motion preferences override runtime-injected component styles. Remove equivalent temporary per-app motion overrides after updating the shared snapshot.

Plugin frontends use **Vue 3 with the primitives in `src/ui/`** (reka-ui and Tailwind CSS v4). Vue, reka-ui, Tailwind CSS, tailwind-merge and clsx are MIT; their licence texts, Lucide's (ISC) and Manrope's (OFL) are in `licenses/`. Bootstrap is not part of this foundation or an accepted implementation.

## Shared source and builds

Pin the reviewed Foundation release in `ui/package.json` and commit the lockfile. Build each plugin with its own locked dependencies.

Run `npm run check` in the Foundation repository to verify shared file hashes, palette contrast and tests. Changes to the primitives go through one shared release, not individual patches in a consumer. Local domain layout is allowed; separate palettes/component styles are not. Shared components live in `src/components/` and are imported per component.

This source project's `npm ci --ignore-scripts && npm run build && npm run check` builds the offline reference gallery (`?screen=tokens|kit|kobra-dash|u1-dash|kobra-stock|u1-stock|kobra-files|u1-files|kobra-settings|spooler-spools|calc-quote|organizer-dock|embedder-main|notices|spool-pick|fleet`, `&state=`, `&theme=dark|light`, `&lang=en|pt-BR`) and the manifest. `node scripts/shots.mjs` screenshots every reference screen into `evidence-5.0.7/after/` (or the directory set by `OUT`), fails on overflow, clipped labels, console errors or a licence banner, and drives `OuiFileBrowser` through its selection, keyboard, drag and delete paths; `node scripts/sizes.mjs` prints the built size of each shared component. `scripts/verify-gallery.mjs` and `scripts/contact-sheet.mjs` are the 4.0.0 evidence tools, kept for the record and not updated for 5.0. Applications compile the shared TypeScript with their own Vue components using Vite and `vite-plugin-singlefile`, or an equivalent self-contained build already used by the plugin. No CDN, runtime npm, remote font, iframe or sibling-plugin dependency. Include licenses in the plugin distribution.

## Application integration

```ts
import { createApp } from 'vue';
import App from './App.vue';
import { installOrcaUI, applyOrcaTheme } from '@orca-plugins/ui-foundation';
// in components: import { OuiAppBar, OuiPanel, OuiStatus } from '@orca-plugins/ui-foundation/src/components';

document.body.classList.add('orca-ui');
applyOrcaTheme('light'); // use the resolved host theme; keep it synchronized
const app = createApp(App);
installOrcaUI(app, 'pt-BR', 'violet'); // the plugin's identity hue: its mark tile and the open tab's line
app.mount('#app');
```

Neither the primitives nor reka-ui use Vue's Options API, so `__VUE_OPTIONS_API__: false` is fine when the plugin's own code does not use it either. Import only the primitives a page uses (`src/ui/<Name>.vue`); no PrimeFlex or paid add-on is needed.

`applyOrcaTheme()` applies `.orca-dark` and family tokens to the document root. The plugin's host adapter owns detecting the supported host theme changes and calling it; do not infer a private Orca API. This covers portaled dialogs and panels as well. The primitives' own texts follow the page's language (`ouiLocale`); validate the labels of each screen.

## Migration acceptance

The UI is genuinely Vue: SFC templates, reactive state, keyed lists, component handlers and lifecycle cleanup. Mounting Vue beside the old UI, injecting legacy HTML with `v-html`, or retaining the old imperative renderer as the main implementation does not satisfy the user's instruction. Migrate every user-facing surface: primary tabs, settings, setup dialogs, wizard and Organizer dock. Shared compiled applications can serve more than one capability via an explicit mode/initial-state payload.

Preserve Python services, protocol validation, existing message contracts where feasible, source/target generation, job identity, cancellation, single consumption owner and emergency routing. A UI migration is not permission to remove controls. Port behavioral tests from legacy fake-DOM harnesses to Vue/component or built-page tests before deleting obsolete renderer tests. Old code may only be removed once its callers and features are migrated.

Use the same bridge transport supplied by Orca. Keep CSP and permissions; Vue templates must be compiled ahead of time and must not need unsafe-eval. Test the actual single-file production artifact under its CSP, including dialogs and portaled panels. Measure bundle changes; do not inflate a budget blindly or disable coverage gates to finish.

Every headless Chrome invocation includes `--use-mock-keychain --password-store=basic`.
