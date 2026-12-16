import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

/** Class names joined, with Tailwind conflicts resolved in favour of the later one. */
export const cn = (...inputs: ClassValue[]): string => twMerge(clsx(inputs));

/** Every panel portaled into <body> carries this, with its kind (select, multiselect, popover, menu, colorpicker,
 *  dialog): what a page asks to know whether something is open over it. */
export const OVERLAY_ATTR = 'data-oui-overlay';

/** A value out of an option: `field` is a key, a dotted path or a function; without one the option is its own value. */
export function resolve(option: unknown, field: string | ((o: any) => unknown) | undefined, fallback: unknown = option): unknown {
  if (field === undefined) return fallback;
  if (typeof field === 'function') return field(option);
  if (option === null || typeof option !== 'object') return fallback;
  return field.split('.').reduce<any>((v, k) => (v == null ? v : v[k]), option);
}

/** Equality of two option values: identical, or structurally equal plain objects and arrays. */
export function same(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (a === null || b === null || typeof a !== 'object' || typeof b !== 'object') return false;
  if (a instanceof Date || b instanceof Date) return a instanceof Date && b instanceof Date && a.getTime() === b.getTime();
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every(k => k in (b as object) && same((a as any)[k], (b as any)[k]));
}
