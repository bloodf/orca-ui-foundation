// The options of a list control as flat rows, and the keyboard movement over them.
import { resolve } from './utils';

export interface Row { group: boolean; option: any; value: any; label: any; disabled: boolean; /** Position among the options (group headers not counted). */ index: number; position?: number }
export interface OptionProps {
  options?: any[]; optionLabel?: string | ((o: any) => unknown); optionValue?: string | ((o: any) => unknown); optionDisabled?: string | ((o: any) => unknown);
  optionGroupLabel?: string | ((o: any) => unknown); optionGroupChildren?: string | ((o: any) => unknown);
}

export function rowsOf(props: OptionProps): Row[] {
  let index = 0;
  const option = (o: any): Row => ({ group: false, option: o, value: resolve(o, props.optionValue), label: resolve(o, props.optionLabel),
    disabled: props.optionDisabled !== undefined && !!resolve(o, props.optionDisabled, false), index: index++ });
  if (props.optionGroupLabel === undefined && props.optionGroupChildren === undefined) return (props.options ?? []).map(option);
  return (props.options ?? []).flatMap(group => [
    { group: true, option: group, value: undefined, label: resolve(group, props.optionGroupLabel), disabled: true, index: -1 } as Row,
    ...((resolve(group, props.optionGroupChildren, []) as any[]) ?? []).map(option),
  ]);
}

const fold = (s: unknown) => String(s ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase();
/** The rows matching a filter text (case and accent blind), keeping the headers of the groups that have a match. */
export function filterRows(rows: Row[], text: string, fields?: string[]): Row[] {
  const needle = fold(text.trim());
  if (!needle) return rows;
  const match = (r: Row) => (fields?.length ? fields.map(f => resolve(r.option, f, '')) : [r.label]).some(v => fold(v).includes(needle));
  const out: Row[] = [];
  let position = 0;
  let header: Row | null = null;
  for (const r of rows) {
    if (r.group) header = r;
    else if (match(r)) {
      if (header) { out.push(header); header = null; }
      out.push({ ...r, position: ++position });
    }
  }
  return out;
}

const enabled = (r: Row | undefined) => !!r && !r.group && !r.disabled;
/** The next choosable row from `from` in `direction`; `from` itself when there is none. */
export function step(rows: Row[], from: number, direction: 1 | -1): number {
  for (let i = from + direction; i >= 0 && i < rows.length; i += direction) if (enabled(rows[i])) return i;
  return from;
}
export const firstRow = (rows: Row[]) => step(rows, -1, 1);
export const lastRow = (rows: Row[]) => { const i = step(rows, rows.length, -1); return i === rows.length ? -1 : i; };
/** Type-ahead: the next row after `from` whose label starts with `typed`. */
export function search(rows: Row[], from: number, typed: string): number {
  const needle = fold(typed), start = typed.length > 1 ? Math.max(from, 0) : from + 1;
  for (let n = 0; n < rows.length; n++) {
    const i = (start + n) % rows.length;
    if (enabled(rows[i]) && fold(rows[i].label).startsWith(needle)) return i;
  }
  return -1;
}
