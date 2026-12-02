// The saved-printers parts (OuiPrinterSelect, OuiPrinterList): types, English labels, pure helpers. No backend: the page
// keeps the list and saves what the events ask for.

/** A printer to pick: `id` is whatever the page keys printers by (an id, an address, an index). */
export interface OuiPrinterChoice { id: string | number; name: string }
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
