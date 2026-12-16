// What a DataTable reads from its <Column> children, and how it reads a row.
import { Comment, Fragment, camelize, normalizeClass, normalizeStyle, type Component, type Slot, type VNode } from 'vue';

export interface ColumnSpec {
  key: string | number; field?: string; header?: string; sortable: boolean; sortField?: string; headClass: string; cellClass: string; style: unknown;
  slots: Record<string, Slot | undefined>;
}

export function columnsOf(nodes: VNode[] | undefined, column: Component, out: ColumnSpec[] = []): ColumnSpec[] {
  for (const node of nodes ?? []) {
    if (node.type === Fragment) columnsOf(node.children as VNode[], column, out);
    else if (node.type !== Comment && node.type === column) {
      const p: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(node.props ?? {})) p[camelize(k)] = v;
      out.push({
        key: (node.key as string | number | null) ?? out.length,
        field: p.field as string | undefined,
        header: p.header as string | undefined,
        sortable: p.sortable === '' || p.sortable === true,
        sortField: p.sortField as string | undefined,
        headClass: normalizeClass([p.class, p.headerClass]),
        cellClass: normalizeClass([p.class, p.bodyClass]),
        style: p.style ? normalizeStyle(p.style as never) : undefined,
        slots: (node.children ?? {}) as ColumnSpec['slots'],
      });
    }
  }
  return out;
}

/** `a.b.c` of a row. */
export const cell = (row: any, field: string | undefined): any => (field ? field.split('.').reduce((v, k) => v?.[k], row) : undefined);

/** Ascending order of two cell values: empty ones first, numbers as numbers, text by the reader's collation. */
export function compare(a: unknown, b: unknown): number {
  if (a === null || a === undefined) return b === null || b === undefined ? 0 : -1;
  if (b === null || b === undefined) return 1;
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  if (typeof a === 'string' && typeof b === 'string') return a.localeCompare(b, undefined, { numeric: true });
  return a < b ? -1 : a > b ? 1 : 0;
}
