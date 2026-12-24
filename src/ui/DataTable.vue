<script setup lang="ts">
/*
 * A table from <Column> children: sorting, single or multiple row selection with the keyboard, group header rows,
 * a sticky header and a scroll height. `pt.bodyRow({ context: { index } })` adds attributes to a row.
 */
import { computed, ref, useAttrs, useSlots, watch } from 'vue';
import Column from './Column.vue';
import Glyph from './Glyph.vue';
import { cn, same } from './utils';
import { cell, columnsOf, compare, type ColumnSpec } from './table';
import { uiLocale } from '../uiLocale';

defineOptions({ inheritAttrs: false });
type Pt = Record<string, unknown> | ((o: { context: { index: number; selected: boolean; selectable: boolean } }) => Record<string, unknown> | undefined);
const props = withDefaults(defineProps<{
  value?: any[] | null; dataKey?: string; size?: 'small'; scrollable?: boolean; scrollHeight?: string; lazy?: boolean;
  sortField?: string; sortOrder?: number | null; rowGroupMode?: 'subheader'; groupRowsBy?: string;
  selection?: any; selectionMode?: 'single' | 'multiple'; rowClass?: (row: any) => unknown; rowHover?: boolean; tableClass?: unknown; tableStyle?: unknown;
  pt?: { table?: Pt; tableContainer?: Pt; thead?: Pt; tbody?: Pt; bodyRow?: Pt };
}>(), { value: () => [], scrollHeight: undefined });
const emit = defineEmits<{
  sort: [event: { originalEvent: Event; sortField: string; sortOrder: number }];
  'update:sortField': [field: string]; 'update:sortOrder': [order: number];
  'update:selection': [selection: any];
  'row-click': [event: { originalEvent: Event; data: any; index: number }];
  'row-select': [event: { originalEvent: Event; data: any; index: number }];
  'row-unselect': [event: { originalEvent: Event; data: any; index: number }];
}>();
const attrs = useAttrs();
const slots = useSlots();

// The slot is read in render, so a column added, removed or renamed redraws the table.
const columns = (): ColumnSpec[] => columnsOf(slots.default?.(), Column);

const field = ref(props.sortField), order = ref(props.sortOrder ?? null);
watch(() => props.sortField, v => (field.value = v));
watch(() => props.sortOrder, v => (order.value = v ?? null));
const rows = computed<any[]>(() => {
  const list = props.value ?? [];
  if (props.lazy || !field.value || !order.value) return list;
  const by = field.value, way = order.value;
  return [...list].sort((a, b) => way * compare(cell(a, by), cell(b, by)));
});

const sortKey = (column: ColumnSpec) => column.sortField ?? column.field;
const sorted = (column: ColumnSpec) => column.sortable && !!order.value && sortKey(column) === field.value;
function sort(column: ColumnSpec, event: Event): void {
  if (!column.sortable) return;
  const key = sortKey(column)!;
  const next = key === field.value && order.value ? -order.value : 1;
  field.value = key;
  order.value = next;
  emit('update:sortField', key);
  emit('update:sortOrder', next);
  emit('sort', { originalEvent: event, sortField: key, sortOrder: next });
}

const identity = (row: any) => (props.dataKey ? cell(row, props.dataKey) : row);
const isSelected = (row: any): boolean => {
  const s = props.selection;
  if (!props.selectionMode || s === null || s === undefined) return false;
  const eq = (other: any) => (props.dataKey ? identity(other) === identity(row) : same(other, row));
  return Array.isArray(s) ? s.some(eq) : eq(s);
};

function activate(row: any, index: number, event: Event): void {
  // A control inside a row does its own work; it does not also select the row.
  const target = event.target as HTMLElement;
  if (target !== event.currentTarget && target.closest('a, button, input, select, textarea, label, [role="button"], [role="checkbox"], [role="switch"], [role="combobox"]')) return;
  emit('row-click', { originalEvent: event, data: row, index });
  if (!props.selectionMode) return;
  const selected = isSelected(row);
  if (props.selectionMode === 'single') {
    emit('update:selection', selected ? null : row);
  } else {
    const list: any[] = Array.isArray(props.selection) ? props.selection : [];
    emit('update:selection', selected ? list.filter(o => !(props.dataKey ? identity(o) === identity(row) : same(o, row))) : [...list, row]);
  }
  const payload = { originalEvent: event, data: row, index };
  if (selected) emit('row-unselect', payload); else emit('row-select', payload);
}
function onRowKey(event: KeyboardEvent, row: any, index: number): void {
  if (!props.selectionMode || event.target !== event.currentTarget) return;
  const at = event.currentTarget as HTMLElement;
  const all = () => [...at.parentElement!.querySelectorAll<HTMLElement>(':scope > tr[data-selectable]')];
  let to: HTMLElement | undefined;
  if (event.key === 'ArrowDown') to = all()[all().indexOf(at) + 1];
  else if (event.key === 'ArrowUp') to = all()[all().indexOf(at) - 1];
  else if (event.key === 'Home') to = all()[0];
  else if (event.key === 'End') to = all().pop();
  else if (event.key === 'Enter' || event.key === ' ') activate(row, index, event);
  else return;
  event.preventDefault();
  if (to && to !== at) { at.tabIndex = -1; to.tabIndex = 0; to.focus(); }
}
// The one Tab stop: the first selected row, else the first row.
const tabStop = computed(() => { const i = rows.value.findIndex(isSelected); return i < 0 ? 0 : i; });
const tabindex = (index: number) => (props.selectionMode ? (index === tabStop.value ? 0 : -1) : undefined);

const groupKey = (row: any) => cell(row, props.groupRowsBy);
const startsGroup = (index: number) => !!props.rowGroupMode && (index === 0 || !same(groupKey(rows.value[index - 1]), groupKey(rows.value[index])));

const part = (name: keyof NonNullable<typeof props.pt>, context = { index: -1, selected: false, selectable: false }) => {
  const p = props.pt?.[name];
  return typeof p === 'function' ? p({ context }) : p;
};
const classes = computed(() => cn('oui-datatable', { 'oui-datatable-sm': props.size === 'small', 'oui-datatable-scrollable': props.scrollable,
  'oui-datatable-hoverable': props.rowHover || !!props.selectionMode }, attrs.class as never));
const passed = computed(() => { const { class: _, ...rest } = attrs; return rest; });
const rowKey = (row: any, index: number) => (props.dataKey ? identity(row) : index);
</script>

<template>
  <div v-bind="passed" :class="classes">
    <div class="oui-datatable-container" :style="scrollHeight ? { maxHeight: scrollHeight } : undefined" v-bind="part('tableContainer')">
      <table :class="['oui-datatable-table', tableClass]" :style="tableStyle as never" v-bind="part('table')">
        <thead class="oui-datatable-thead" v-bind="part('thead')">
          <tr>
            <th v-for="column in columns()" :key="column.key" :class="['oui-datatable-header-cell', column.headClass,
                { 'oui-datatable-sortable-column': column.sortable, 'oui-datatable-column-sorted': sorted(column) }]" :style="column.style as never"
              :tabindex="column.sortable ? 0 : undefined" :aria-sort="column.sortable ? (sorted(column) ? (order! > 0 ? 'ascending' : 'descending') : 'none') : undefined"
              @click="sort(column, $event)" @keydown.enter.prevent="sort(column, $event)" @keydown.space.prevent="sort(column, $event)">
              <div class="oui-datatable-column-header-content">
                <component :is="column.slots.header" v-if="column.slots.header" />
                <span v-else-if="column.header" class="oui-datatable-column-title">{{ column.header }}</span>
                <span v-if="column.sortable" class="oui-datatable-sort">
                  <Glyph :name="sorted(column) ? (order! > 0 ? 'sortUp' : 'sortDown') : 'sort'" :size="12" />
                </span>
              </div>
            </th>
          </tr>
        </thead>
        <tbody class="oui-datatable-tbody" v-bind="part('tbody')">
          <template v-for="(row, i) in rows" :key="rowKey(row, i)">
            <tr v-if="startsGroup(i) && slots.groupheader" class="oui-datatable-row-group-header">
              <td :colspan="columns().length"><slot name="groupheader" :data="row" :index="i" /></td>
            </tr>
            <tr :class="[rowClass?.(row) as never, { 'oui-datatable-selectable-row': selectionMode, 'oui-datatable-row-selected': isSelected(row) }]"
              :data-index="i" :data-selectable="selectionMode ? '' : undefined" :tabindex="tabindex(i)" :aria-selected="selectionMode ? isSelected(row) : undefined"
              v-bind="part('bodyRow', { index: i, selected: isSelected(row), selectable: !!selectionMode })" @click="activate(row, i, $event)" @keydown="onRowKey($event, row, i)">
              <td v-for="column in columns()" :key="column.key" :class="column.cellClass || undefined" :style="column.style as never">
                <component :is="column.slots.body" v-if="column.slots.body" :data="row" :index="i" />
                <template v-else>{{ cell(row, column.field) }}</template>
              </td>
            </tr>
          </template>
          <tr v-if="!rows.length" class="oui-datatable-empty-message">
            <td :colspan="columns().length"><slot name="empty">{{ slots.empty ? '' : uiLocale().emptyMessage }}</slot></td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>

<style>
@layer theme, base, components, utilities;
@layer components {
  .oui-datatable { position: relative; }
  .oui-datatable-container { overflow: auto; }
  .oui-datatable-table { width: 100%; border-collapse: separate; border-spacing: 0; }
  .oui-datatable-header-cell { position: sticky; top: 0; z-index: 1; padding: 8px 12px; border-bottom: 1px solid var(--oui-border); background: var(--oui-raised);
    color: var(--oui-muted); font-weight: 400; text-align: start; white-space: nowrap; }
  .oui-datatable-header-cell:is(.oui-num, .oui-end) { text-align: end; }
  .oui-datatable-sm .oui-datatable-header-cell { padding: 6px 12px; }
  .oui-datatable-column-header-content { display: flex; align-items: center; gap: 4px; }
  .oui-datatable-header-cell.oui-num .oui-datatable-column-header-content,
  .oui-datatable-header-cell.oui-end .oui-datatable-column-header-content { justify-content: flex-end; }
  /* No line-height: the inherited 1.4 is 5.x's header height (Chrome rounds "15.4px" 1/64 px taller). */
  .oui-datatable-column-title { display: block; font-size: 11px; font-weight: 600; letter-spacing: .05em; text-transform: uppercase; }
  .oui-datatable-sort { display: block; }
  .oui-datatable-sort > .oui-glyph { display: inline-block; vertical-align: middle; transition: color var(--oui-transition); }
  .oui-datatable-sortable-column { cursor: pointer; user-select: none; -webkit-user-select: none; }
  .oui-datatable-sortable-column:hover, .oui-datatable-column-sorted { color: var(--oui-text); }
  .oui-datatable-sortable-column:focus-visible, .oui-datatable-selectable-row:focus-visible { outline: 2px solid var(--oui-primary-mark); outline-offset: -2px; }
  .oui-datatable-tbody > tr > td { padding: 8px 12px; border-bottom: 1px solid var(--oui-border); vertical-align: middle; }
  .oui-datatable-sm .oui-datatable-tbody > tr > td { padding: 5px 12px; }
  .oui-datatable-tbody > tr:last-child > td { border-bottom: 0; }
  .oui-datatable-selectable-row { cursor: pointer; }
  .oui-datatable-hoverable .oui-datatable-tbody > tr:not(.oui-datatable-row-selected, .oui-datatable-row-group-header, .oui-datatable-empty-message):hover { background: var(--oui-raised); }
  .oui-datatable-row-selected { background: var(--oui-primary-soft); }
}
</style>
