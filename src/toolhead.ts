/*
 * The U1 toolhead as a small inline SVG, its filament (the two edge stripes and the top stub) in a slot's colour.
 * Opt-in: nothing imports this file, so a page pays for it (about 2.9 kB, 1.1 kB gzipped) only when it does:
 *   import { toolheadSvg } from '@orca-plugins/ui-foundation/src/toolhead';
 *   <span v-html="toolheadSvg(slot.colour, { size: 40, label: 'T1' })" />
 * Original art made for this project from the owner's photo of the printer (assets/toolhead/NOTES.md); not
 * Snapmaker's or SnapSend's art, no logo. The shaded raster versions (assets/toolhead/*.webp) are for the start
 * wizard's window (python/wizard.py). The SVG's ids (body, steel, lever, screw, filament) repeat when several heads
 * are on one page; they define the same things, so that is harmless.
 */
export const TOOLHEAD_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">
<defs>
<linearGradient id="body" x1="0%" y1="0%" x2="100%" y2="100%"><stop stop-color="#414347"/><stop offset=".34" stop-color="#292b2e"/><stop offset="1" stop-color="#191b1e"/></linearGradient>
<linearGradient id="steel" x1="0%" y1="0%" x2="100%" y2="100%"><stop stop-color="#dadde0"/><stop offset=".5" stop-color="#92979d"/><stop offset="1" stop-color="#c5c9ce"/></linearGradient>
<linearGradient id="lever" x1="0%" y1="0%" x2="100%" y2="100%"><stop stop-color="#ffb044"/><stop offset="1" stop-color="#ed720d"/></linearGradient>
<g id="screw"><rect width="62" height="63" rx="11" fill="url(#steel)" stroke="#6b7076" stroke-width="2"/><circle cx="31" cy="31.5" r="17" fill="#55595e"/><path d="m31 19 11 6v13l-11 6-11-6V25Z" fill="#222428" stroke="#91969a" stroke-width="1.5"/></g>
</defs>
<g transform="translate(64 38) scale(.875)">
<path d="M410 891h201l-13 70-41 28h-93l-43-28Z" fill="#24262a" stroke="#45484d" stroke-width="3"/>
<path d="M491 971h44v23l-22 24-22-24Z" fill="url(#steel)"/><path d="M513 993v18" stroke="#71767c" stroke-width="2"/>
<rect x="288" y="117" width="444" height="783" rx="57" fill="url(#body)" stroke="#575b61" stroke-width="3"/>
<path d="M291 250v-58q0-72 59-72h315q64 0 64 72v58q-39-62-88-62H370q-51 0-79 62Z" fill="#383b3f"/>
<path d="M291 193q-17 9-10-36 10-52 72-62 38-6 35 10-1 10-22 20-51 20-60 55-5 15-15 13Z" fill="url(#lever)" stroke="#c3640d" stroke-width="2"/>
<rect x="483" y="107" width="61" height="18" rx="7" fill="#202225" stroke="#51545a" stroke-width="2"/>
<rect x="437" y="214" width="153" height="78" rx="16" fill="#151619" stroke="#56595e" stroke-width="3"/>
<rect x="448" y="225" width="131" height="56" rx="9" fill="#090a0c" stroke="#25282d" stroke-width="3"/>
<g fill="#d7aa55" stroke="#8d682c" stroke-width="2"><circle cx="478" cy="253" r="7"/><circle cx="513" cy="253" r="7"/><circle cx="548" cy="253" r="7"/></g>
<use href="#screw" x="483" y="315"/><use href="#screw" x="346" y="713"/><use href="#screw" x="618" y="713"/>
<g fill="#08090b" stroke="#494c50" stroke-width="2"><circle cx="367" cy="479" r="16"/><circle cx="358" cy="836" r="16"/><rect x="362" y="615" width="110" height="38" rx="17"/><rect x="496" y="590" width="70" height="73" rx="13"/></g>
<path d="M500 638h62v19q-1 4-9 4h-43q-10 0-10-5Z" fill="#8e2529"/>
<path d="M509 716q4-7 8 0l42 69q4 7-5 7h-82q-8 0-4-7Z" fill="#f5d138" stroke="#a5871b" stroke-width="2"/>
<path d="M509 735v10m-4-4 4 5 4-5" fill="none" stroke="#212326" stroke-width="2" stroke-linejoin="round"/>
<path d="M510 755h8l8-3q3-1 5 2l3 3 7 3-8 15h-21l-14-5q-3-2-1-4l13 3v-3h-15q-3 0-3-3t3-3h15v-2h-10q-3 0-3-2t3-2h10Z" fill="#212326"/>
<g id="filament" fill="#f6cf27"><rect x="316" y="204" width="11" height="654" rx="5.5"/><rect x="700" y="204" width="12" height="654" rx="6"/><rect x="499" y="68" width="26" height="41" rx="3"/></g>
</g></svg>`;
const DRAWN = '#f6cf27';
const hex = (v: unknown) => { const m = /^#?([0-9a-f]{6})(?:[0-9a-f]{2})?$/i.exec(String(v ?? '').trim()); return m ? '#' + m[1].toLowerCase() : ''; };
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** The toolhead with its filament in `colour` (any '#rrggbb'-ish text; 'none' for an empty slot; anything else keeps the
 *  drawn yellow). `size` in px (default 1024, the viewBox: scale it with CSS instead if you like); `label` makes it an
 *  image with that accessible name, else it is decorative (aria-hidden). */
export function toolheadSvg(colour?: string | null, opts: { size?: number; label?: string } = {}): string {
  const fill = colour === 'none' ? 'none' : hex(colour) || DRAWN;
  const size = Math.max(1, Math.round(opts.size ?? 1024));
  const a11y = opts.label ? `role="img" aria-label="${esc(opts.label)}"` : 'aria-hidden="true"';
  return TOOLHEAD_SVG
    // Functions, not strings: a "$'" or "$&" in the label is text, not a replacement pattern.
    .replace('<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024"', () => `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" ${a11y}`)
    .replace(`<g id="filament" fill="${DRAWN}">`, () => `<g id="filament" fill="${fill}">`);
}
