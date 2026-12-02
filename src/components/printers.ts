// The saved-printers parts (OuiPrinterSelect, OuiPrinterList): types, English labels, pure helpers. No backend: the page
// keeps the list and saves what the events ask for.

/** A printer to pick: `id` is whatever the page keys printers by (an id, an address, an index). `detail` (or, without it,
 *  `address`) is the muted second line under the name in the list, and follows the name in the closed select when another
 *  printer has the same name, so two "Kobra X" can be told apart. */
export interface OuiPrinterChoice { id: string | number; name: string; detail?: string; address?: string }
/** A saved printer: `address` is the line shown under the name. */
export interface OuiPrinter { id: string; name: string; address: string }

export interface OuiPrinterLabels {
  /** The select's accessible name. */ printer: string; inUse: string; use: string; rename: string; remove: string;
  /** The remove question, with {name}. */ removeTitle: string; cancel: string; none: string;
  name: string; namePlaceholder: string; address: string; addressPlaceholder: string; add: string;
}
export const OUI_PRINTER_LABELS: OuiPrinterLabels = {
  printer: 'Printer', inUse: 'In use', use: 'Use', rename: 'Rename', remove: 'Remove', removeTitle: 'Remove {name}?', cancel: 'Cancel',
  none: 'No saved printers', name: 'Name', namePlaceholder: 'Printer', address: 'Printer address',
  addressPlaceholder: '192.0.2.10', add: 'Add printer',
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
