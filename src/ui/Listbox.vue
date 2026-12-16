<script setup lang="ts">
// An always-open list: reka-ui's Listbox (arrows, Home/End, type-ahead, Enter), with an optional filter box and a
// virtualised list for long ones.
import { computed, ref, useAttrs, useSlots } from 'vue';
import { ListboxContent, ListboxFilter, ListboxItem, ListboxRoot, ListboxVirtualizer } from 'reka-ui';
import Glyph from './Glyph.vue';
import { cn, same } from './utils';
import { filterRows, rowsOf, type OptionProps, type Row } from './options';
import { uiLocale } from '../uiLocale';
import './field.css';
import './overlay.css';

defineOptions({ inheritAttrs: false });
const props = withDefaults(defineProps<{
  modelValue?: any; options?: any[]; optionLabel?: OptionProps['optionLabel']; optionValue?: OptionProps['optionValue']; optionDisabled?: OptionProps['optionDisabled'];
  optionGroupLabel?: OptionProps['optionGroupLabel']; optionGroupChildren?: OptionProps['optionGroupChildren'];
  filter?: boolean; filterPlaceholder?: string; filterFields?: string[]; scrollHeight?: string; virtualScrollerOptions?: { itemSize: number };
  multiple?: boolean; disabled?: boolean; invalid?: boolean; emptyMessage?: string; emptyFilterMessage?: string; id?: string;
  ariaLabel?: string; ariaLabelledby?: string;
}>(), { options: () => [], scrollHeight: '14rem', modelValue: undefined });
const emit = defineEmits<{
  'update:modelValue': [value: any]; change: [event: { originalEvent: Event | undefined; value: any }];
  'option-dblclick': [event: { originalEvent: Event; value: any }]; filter: [event: { value: string }];
}>();
const attrs = useAttrs(), slots = useSlots();

const filterText = ref('');
const rows = computed(() => rowsOf(props));
const shown = computed(() => (props.filter ? filterRows(rows.value, filterText.value, props.filterFields) : rows.value));
const options = computed(() => rows.value.filter(r => !r.group));
const isSelected = (row: Row) => !row.group && (props.multiple
  ? Array.isArray(props.modelValue) && props.modelValue.some((v: unknown) => same(v, row.value))
  : props.modelValue !== undefined && same(props.modelValue, row.value));
// reka-ui holds each option's position; the values themselves stay here, so any value works.
const keys = computed(() => {
  const at = options.value.filter(isSelected).map(r => String(r.index));
  return props.multiple ? at : at[0] ?? null;
});
function choose(next: unknown): void {
  const value = (key: unknown) => options.value[Number(key)]?.value;
  const result = props.multiple ? (next as unknown[]).map(value) : next === undefined || next === null ? null : value(next);
  emit('update:modelValue', result);
  emit('change', { originalEvent: undefined, value: result });
}
function onFilter(value: string): void {
  filterText.value = value;
  emit('filter', { value });
}
/*
 * Enter still reaches the page, as it did with PrimeVue: a form around the filter submits and its own listeners run
 * (reka-ui would stop both). Arrows pressed on a row of a filtered list go through the filter box, which is where
 * reka-ui moves the highlight from once it has one.
 */
function onKeydownCapture(event: KeyboardEvent): void {
  if (event.key === 'Enter') {
    event.stopPropagation = () => {};
    if (event.target instanceof HTMLInputElement) event.preventDefault = () => {};
    return;
  }
  if (!props.filter || event.target instanceof HTMLInputElement || !['ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) return;
  const input = (event.currentTarget as HTMLElement).querySelector<HTMLInputElement>('.oui-list-filter input');
  if (!input) return;
  event.preventDefault();
  event.stopPropagation();
  input.focus({ preventScroll: true });
  input.dispatchEvent(new KeyboardEvent('keydown', { key: event.key, bubbles: true, cancelable: true }));
}
/** Choosing moves focus to the row; put it back in the filter box before the browser's implicit submit. */
function onKeydownAfter(event: KeyboardEvent): void {
  const target = event.target as HTMLElement;
  if (event.key === 'Enter' && target instanceof HTMLInputElement && document.activeElement !== target) target.focus({ preventScroll: true });
}
const empty = computed(() => (filterText.value ? props.emptyFilterMessage ?? uiLocale().emptyFilterMessage : props.emptyMessage ?? uiLocale().emptyMessage));

const rootAttrs = computed(() => Object.fromEntries(Object.entries(attrs).filter(([k]) => k !== 'class' && !k.startsWith('aria-'))));
const listAttrs = computed(() => ({
  ...Object.fromEntries(Object.entries(attrs).filter(([k]) => k.startsWith('aria-'))),
  ...(props.ariaLabel ? { 'aria-label': props.ariaLabel } : {}),
  ...(props.ariaLabelledby ? { 'aria-labelledby': props.ariaLabelledby } : {}),
  'aria-invalid': props.invalid || undefined,
}));
// ListboxRoot has no as-child: the root's own <div> takes the parent's scoped-style attribute, so its :deep() overrides
// apply. It must stay the template's only child: a comment beside it makes a fragment in dev mode, which drops it.
const classes = computed(() => cn('oui-listbox', { 'oui-invalid': props.invalid, 'oui-disabled': props.disabled }, attrs.class as never));
</script>

<template>
  <ListboxRoot :id="id" v-bind="rootAttrs" :class="classes" :model-value="keys" :multiple="multiple" :disabled="disabled" highlight-on-hover
    @update:model-value="choose" @keydown.capture="onKeydownCapture" @keydown="onKeydownAfter">
    <slot name="header" :value="modelValue" :options="options" />
    <div v-if="filter" class="oui-list-header">
      <div class="oui-list-filter">
        <ListboxFilter :model-value="filterText" class="oui-input" autocomplete="off" :placeholder="filterPlaceholder" :disabled="disabled"
          :aria-label="filterPlaceholder ?? uiLocale().choose" @update:model-value="onFilter" />
        <Glyph name="search" />
      </div>
    </div>
    <ListboxContent class="oui-list-container oui-options oui-listbox-list" :style="{ maxHeight: scrollHeight }" v-bind="listAttrs">
      <ListboxVirtualizer v-if="virtualScrollerOptions && shown.length" v-slot="{ option: row }" :options="shown" :estimate-size="virtualScrollerOptions.itemSize + 1"
        :text-content="(r: any) => String(r.label ?? '')">
        <ListboxItem :value="String((row as Row).index)" :disabled="(row as Row).disabled || (row as Row).group" class="oui-option oui-listbox-option"
          :style="{ height: virtualScrollerOptions.itemSize + 'px', width: 'calc(100% - 8px)', left: '4px' }"
          @dblclick="emit('option-dblclick', { originalEvent: $event, value: (row as Row).option })">
          <slot name="option" :option="(row as Row).option" :index="(row as Row).index" :selected="isSelected(row as Row)">
            <span class="oui-option-label">{{ (row as Row).label }}</span>
          </slot>
        </ListboxItem>
      </ListboxVirtualizer>
      <template v-else>
        <template v-for="(row, i) in shown" :key="i">
          <div v-if="row.group" class="oui-option-group" role="presentation">
            <slot name="optiongroup" :option="row.option" :index="i">{{ row.label }}</slot>
          </div>
          <ListboxItem v-else :value="String(row.index)" :disabled="row.disabled" class="oui-option oui-listbox-option"
            @dblclick="emit('option-dblclick', { originalEvent: $event, value: row.option })">
            <slot name="option" :option="row.option" :index="row.index" :selected="isSelected(row)"><span class="oui-option-label">{{ row.label }}</span></slot>
          </ListboxItem>
        </template>
      </template>
      <div v-if="!shown.length" class="oui-option-empty" role="option" aria-disabled="true">
        <slot v-if="filterText && slots.emptyfilter" name="emptyfilter" />
        <slot v-else-if="!filterText && slots.empty" name="empty" />
        <template v-else>{{ empty }}</template>
      </div>
    </ListboxContent>
    <slot name="footer" :value="modelValue" :options="options" />
  </ListboxRoot>
</template>

<style>
@layer theme, base, components, utilities;
@layer components {
  .oui-listbox { display: block; color: var(--oui-text); background: var(--oui-surface); border: 1px solid var(--oui-control-border); border-radius: 4px; }
  .oui-listbox.oui-invalid { border-color: var(--oui-danger); }
  .oui-listbox.oui-disabled { background: var(--oui-raised); opacity: .45; }
  .oui-listbox-list { position: relative; }
  /* The list is a flex column: the virtualiser must keep its full height, or the rows out of view cannot be scrolled to. */
  .oui-listbox-list > [data-reka-virtualizer] { flex-shrink: 0; }
  /* Hovering highlights; the chosen row keeps its own colour under the highlight. */
  .oui-listbox-option[data-state='checked'] { background: var(--oui-primary-soft); }
}
</style>
