// The saved-printers parts (OuiPrinterSelect, OuiPrinterList): types, English labels, pure helpers. No backend: the page
// keeps the list and saves what the events ask for.

/** A printer to pick: `id` is whatever the page keys printers by (an id, an address, an index). `detail` (or, without it,
 *  `address`) is the muted second line under the name in the list, and follows the name in the closed select when another
 *  printer has the same name, so two "Kobra X" can be told apart. */
export interface OuiPrinterChoice { id: string | number; name: string; detail?: string; address?: string }
/** A saved printer: `address` is the line shown under the name. `extra`: the page's own fields for it (an API key, a
 *  connection mode), the values its Edit form opens with in the `#fields` / `#after` slots. */
export interface OuiPrinter { id: string; name: string; address: string; extra?: Record<string, unknown> }
/** What OuiPrinterList's Edit sends: the printer's id, its name, address and its extra fields as the user left them. */
export interface OuiPrinterEdit { id: string; name: string; address: string; [extra: string]: unknown }

export interface OuiPrinterLabels {
  /** The select's accessible name. */ printer: string; inUse: string; use: string; rename: string; remove: string;
  /** The remove question, with {name}. */ removeTitle: string; cancel: string; none: string;
  name: string; namePlaceholder: string; address: string; addressPlaceholder: string; add: string;
  edit: string; save: string; nameEmpty: string; addressEmpty: string; nameTaken: string; addressTaken: string;
}
export const OUI_PRINTER_LABELS: OuiPrinterLabels = {
  printer: 'Printer', inUse: 'In use', use: 'Use', rename: 'Rename', remove: 'Remove', removeTitle: 'Remove {name}?', cancel: 'Cancel',
  none: 'No saved printers', name: 'Name', namePlaceholder: 'Printer', address: 'Printer address',
  addressPlaceholder: '192.0.2.10', add: 'Add printer', edit: 'Edit', save: 'Save', nameEmpty: 'Type a name.',
  addressEmpty: 'Type the printer\u2019s address.', nameTaken: 'Another printer has this name.', addressTaken: 'Another printer has this address.',
};

/** A picker is only worth showing with a choice to make: two printers or more. */
export const hasChoice = (printers: readonly unknown[] | null | undefined): boolean => (printers?.length ?? 0) > 1;
/** A typed name as saved: inner runs of space are one space, no space at the ends. */
export const cleanName = (text: string): string => text.replace(/\s+/g, ' ').trim();
/** The second line of a choice: its `detail`, else its `address`, else nothing. */
export const choiceDetail = (p: OuiPrinterChoice): string => (p.detail ?? p.address ?? '').trim();
/** Whether another printer in the list has this one's name (the select then shows the detail after the name). */
export const nameTaken = (printers: readonly OuiPrinterChoice[], p: OuiPrinterChoice): boolean =>
  printers.some(o => o.id !== p.id && o.name.trim().toLowerCase() === p.name.trim().toLowerCase());

/** What is wrong with a printer about to be saved, as a label key; nothing when it can be saved. Add (no `id`) may leave
 *  the name empty (the page names it); Edit may not. Names compare without case and extra space, addresses also without
 *  a scheme or a trailing slash. */
export type OuiPrinterProblem = 'nameEmpty' | 'addressEmpty' | 'nameTaken' | 'addressTaken';
const host = (text: string): string => text.trim().toLowerCase().replace(/^[a-z]+:\/\//, '').replace(/\/+$/, '');
export function printerProblem(printers: readonly OuiPrinter[], entry: { id?: string; name: string; address: string }): OuiPrinterProblem | undefined {
  const name = cleanName(entry.name).toLowerCase(), address = host(entry.address);
  const others = printers.filter(p => p.id !== entry.id);
  if (entry.id !== undefined && !name) return 'nameEmpty';
  if (!address) return 'addressEmpty';
  if (name && others.some(p => cleanName(p.name).toLowerCase() === name)) return 'nameTaken';
  // An address left as it was is never refused: two printers with no host of their own (a cloud printer's line reads the
  // same for each) can still be renamed.
  const own = printers.find(p => p.id === entry.id);
  if (!(own && host(own.address) === address) && others.some(p => host(p.address) === address)) return 'addressTaken';
  return undefined;
}
