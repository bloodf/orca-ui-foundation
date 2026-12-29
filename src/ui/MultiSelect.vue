<script setup lang="ts">
// A select of several: the field shows the chosen labels (or chips, or their number), the panel a checkbox list.
import { computed, nextTick, ref, useAttrs, useId, useSlots, watch } from 'vue';
import { PopoverAnchor, PopoverContent, PopoverPortal, PopoverRoot } from 'reka-ui';
import Glyph from './Glyph.vue';
import OptionList from './OptionList.vue';
import { cn, same } from './utils';
import { filterRows, firstRow, lastRow, rowsOf, search, step, type OptionProps, type Row } from './options';
import { focusNext } from './focus';
import { uiLocale } from '../uiLocale';
import './field.css';
import './overlay.css';
import './select.css';
import './checkbox.css';

defineOptions({ inheritAttrs: false });
const props = withDefaults(defineProps<{
  modelValue?: any[] | null; options?: any[]; optionLabel?: OptionProps['optionLabel']; optionValue?: OptionProps['optionValue']; optionDisabled?: OptionProps['optionDisabled'];
  optionGroupLabel?: OptionProps['optionGroupLabel']; optionGroupChildren?: OptionProps['optionGroupChildren'];
  placeholder?: string; display?: 'comma' | 'chip'; maxSelectedLabels?: number; selectedItemsLabel?: string; showToggleAll?: boolean;
  filter?: boolean; filterPlaceholder?: string; filterFields?: string[]; disabled?: boolean; invalid?: boolean; size?: 'small'; fluid?: boolean;
  scrollHeight?: string; virtualScrollerOptions?: { itemSize: number }; inputId?: string; ariaLabel?: string; ariaLabelledby?: string;
  emptyMessage?: string; emptyFilterMessage?: string; overlayClass?: string;
}>(), { options: () => [], display: 'comma', showToggleAll: true, scrollHeight: '14rem' });
const emit = defineEmits<{
  'update:modelValue': [value: any[]]; change: [event: { originalEvent: Event | undefined; value: any[] }];
  focus: [event: Event]; blur: [event: Event]; show: []; hide: []; filter: [event: { value: string }];
}>();
const attrs = useAttrs(), slots = useSlots();
const uid = useId();
const listId = `${uid}-list`;

const rows = computed(() => rowsOf(props));
const options = computed(() => rows.value.filter(r => !r.group));
const chosen = computed<any[]>(() => props.modelValue ?? []);
const isSelected = (row: Row) => !row.group && chosen.value.some(v => same(v, row.value));
const labels = computed(() => chosen.value.map(v => ({ value: v, label: String(options.value.find(r => same(r.value, v))?.label ?? v) })));
const overflow = computed(() => props.maxSelectedLabels !== undefined && props.maxSelectedLabels !== null && chosen.value.length > props.maxSelectedLabels);
const counted = computed(() => (props.selectedItemsLabel ?? uiLocale().selectionMessage).replace('{0}', String(chosen.value.length)));
const summary = computed(() => (overflow.value ? counted.value : labels.value.map(l => l.label).join(', ')));

function update(value: any[], event?: Event): void {
  if (props.disabled) return;
  emit('update:modelValue', value);
  emit('change', { originalEvent: event, value });
}
function toggleValue(value: unknown, event?: Event): void {
  update(chosen.value.some(v => same(v, value)) ? chosen.value.filter(v => !same(v, value)) : [...chosen.value, value], event);
}

const open = ref(false);
/*
 * The panel is at least as wide as the box, by its layout width: --reka-popover-trigger-width is the box as drawn, which
 * changes every frame inside a Dialog's scaling entrance and loops Floating UI's ResizeObserver (a page error).
 */
const overlayMinWidth = ref('var(--reka-popover-trigger-width)');
watch(() => props.disabled, disabled => { if (disabled) hide(); });
watch(open, on => (on ? emit('show') : emit('hide')));
const field = ref<HTMLElement | null>(null);
const combobox = ref<HTMLElement | null>(null);
const allInput = ref<HTMLInputElement | null>(null);
const filterInput = ref<HTMLInputElement | null>(null);
const filterText = ref('');
const shown = computed(() => (props.filter ? filterRows(rows.value, filterText.value, props.filterFields) : rows.value));
const focused = ref(-1);
const choosable = computed(() => shown.value.filter(r => !r.group && !r.disabled));
const allChosen = computed(() => choosable.value.length > 0 && choosable.value.every(isSelected));
function toggleAll(event: Event): void {
  const values = choosable.value.map(r => r.value);
  update(allChosen.value ? chosen.value.filter(v => !values.some(x => same(x, v))) : [...chosen.value, ...values.filter(x => !chosen.value.some(v => same(v, x)))], event);
}

async function show(): Promise<void> {
  if (props.disabled || open.value) return;
  const width = field.value?.offsetWidth;
  overlayMinWidth.value = width ? `${width}px` : 'var(--reka-popover-trigger-width)';
  filterText.value = '';
  open.value = true;
  focused.value = Math.max(shown.value.findIndex(isSelected), firstRow(shown.value));
  await nextTick();
}
function hide(refocus = false): void {
  open.value = false;
  if (refocus) combobox.value?.focus();
}
function toggle(event: MouseEvent): void {
  if (props.disabled || (event.target as HTMLElement).closest('.oui-chip-remove')) return;
  if (open.value) { hide(true); return; }
  combobox.value?.focus();
  void show();
}
function choose(index: number, event: Event): void {
  const row = shown.value[index];
  if (!row || row.group || row.disabled) return;
  focused.value = index;
  toggleValue(row.value, event);
}
let typed = '', typedAt = 0;
function onKeydown(event: KeyboardEvent): void {
  if (props.disabled || event.isComposing) return;
  const inText = event.target instanceof HTMLInputElement && (event.target as HTMLInputElement).type === 'text';
  const k = event.key;
  if (k === ' ' && event.target === allInput.value) return;
  if (k === 'ArrowDown' || k === 'ArrowUp') {
    event.preventDefault();
    if (!open.value) { void show(); return; }
    focused.value = step(shown.value, focused.value, k === 'ArrowDown' ? 1 : -1);
  } else if ((k === 'Home' || k === 'End') && !inText) {
    event.preventDefault();
    if (!open.value) void show();
    focused.value = k === 'Home' ? firstRow(shown.value) : lastRow(shown.value);
  } else if (k === 'Enter' || (k === ' ' && !inText)) {
    event.preventDefault();
    if (!open.value) void show(); else if (focused.value >= 0) choose(focused.value, event);
  } else if (k === 'Escape') {
    if (!open.value) return;
    event.preventDefault();
    event.stopPropagation();
    hide(true);
  } else if (k === 'Tab') {
    if (!open.value) return;
    const at = combobox.value;
    const next = event.shiftKey ? (inText ? allInput.value : null)
      : event.target === at ? allInput.value ?? filterInput.value : event.target === allInput.value ? filterInput.value : null;
    if (next) { event.preventDefault(); next.focus(); return; }
    if (at && event.target !== at) { event.preventDefault(); hide(); void nextTick(() => focusNext(at, event.shiftKey)); }
    else hide();
  } else if (!inText && k.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
    event.preventDefault();
    typed = event.timeStamp - typedAt > 600 ? k : typed + k;
    typedAt = event.timeStamp;
    if (!open.value) void show();
    const at = search(shown.value, focused.value, typed);
    if (at >= 0) focused.value = at;
  }
}
function onFilter(event: Event): void {
  filterText.value = (event.target as HTMLInputElement).value;
  focused.value = firstRow(shown.value);
  emit('filter', { value: filterText.value });
}
const activeId = computed(() => {
  const row = open.value ? shown.value[focused.value] : undefined;
  return row && !row.group ? `${listId}_${row.index}` : undefined;
});
function onOpenFocus(event: Event): void {
  event.preventDefault();
  if (props.filter) void nextTick(() => filterInput.value?.focus());
}
function outside(event: Event): void {
  const target = (event as CustomEvent).detail?.originalEvent?.target as Node | null;
  if (target && field.value?.contains(target)) event.preventDefault();
}
function onBlur(event: FocusEvent): void {
  const to = event.relatedTarget as HTMLElement | null;
  if (to && (field.value?.contains(to) || to.closest(`[data-oui-select="${uid}"]`))) return;
  emit('blur', event);
}

// aria-describedby goes on both: screen readers read it from the combobox, 5.x had it on the box.
const boxed = (k: string) => k === 'class' || k === 'style' || k === 'title' || k === 'aria-busy' || k.startsWith('data-');
const boxAttrs = computed(() => Object.fromEntries(Object.entries(attrs).filter(([k]) => (boxed(k) && k !== 'class') || k === 'aria-describedby')));
const nameAttrs = computed(() => Object.fromEntries(Object.entries(attrs).filter(([k]) => !boxed(k))));
const classes = computed(() => cn('oui-multiselect', { 'oui-select-sm': props.size === 'small', 'oui-select-fluid': props.fluid, 'oui-invalid': props.invalid,
  'oui-disabled': props.disabled, 'oui-multiselect-chips': props.display === 'chip' && chosen.value.length > 0 && !overflow.value }, attrs.class as never));
const emptyText = computed(() => (filterText.value ? props.emptyFilterMessage ?? uiLocale().emptyFilterMessage : props.emptyMessage ?? uiLocale().emptyMessage));
const setField = (el: any) => { field.value = el?.$el ?? el; };
</script>

<template>
  <PopoverRoot :open="open" @update:open="(on: boolean) => { if (!on) hide(); }">
    <PopoverAnchor as-child>
      <div :ref="setField" v-bind="boxAttrs" :class="classes" @click="toggle" @keydown="onKeydown">
        <span :id="inputId" ref="combobox" :class="['oui-multiselect-label', { 'oui-select-placeholder': !chosen.length }]" role="combobox" :tabindex="disabled ? -1 : 0"
          aria-haspopup="listbox" :aria-expanded="open" :aria-controls="open ? listId : undefined" :aria-activedescendant="open && !filter ? activeId : undefined"
          :aria-label="ariaLabel" :aria-labelledby="ariaLabelledby" :aria-invalid="invalid || undefined" :aria-disabled="disabled || undefined" v-bind="nameAttrs"
          @focus="emit('focus', $event)" @blur="onBlur">
          <slot v-if="slots.value" name="value" :value="modelValue" :placeholder="placeholder" />
          <template v-else-if="!chosen.length">{{ placeholder || ' ' }}</template>
          <template v-else-if="display === 'chip' && !overflow">
            <span v-for="(item, i) in labels" :key="i" class="oui-multiselect-chip">
              <slot name="chip" :value="item.value" :label="item.label"><span class="oui-multiselect-chip-label">{{ item.label }}</span></slot>
              <span v-if="!disabled" class="oui-chip-remove" aria-hidden="true" @click.stop="toggleValue(item.value, $event)" @mousedown.prevent><Glyph name="timesCircle" :size="13" /></span>
            </span>
          </template>
          <template v-else>{{ summary }}</template>
        </span>
        <span class="oui-multiselect-dropdown" aria-hidden="true"><Glyph name="chevronDown" :size="size === 'small' ? 12 : 14" /></span>
      </div>
    </PopoverAnchor>
    <PopoverPortal>
      <PopoverContent align="start" :side-offset="2" :collision-padding="8" sticky="always" :class="cn('oui-overlay oui-select-overlay oui-multiselect-overlay app-chrome', overlayClass)"
        :style="{ '--oui-anchor-width': overlayMinWidth }" data-oui-overlay="multiselect" :data-oui-select="uid" role="presentation"
        @open-auto-focus="onOpenFocus" @close-auto-focus.prevent @pointer-down-outside="outside" @focus-outside="outside" @escape-key-down.prevent="hide(true)">
        <slot name="header" :value="modelValue" :options="options" />
        <div v-if="showToggleAll || filter" class="oui-list-header oui-multiselect-header">
          <span v-if="showToggleAll" class="oui-checkbox oui-multiselect-all" :data-checked="allChosen || undefined">
            <input ref="allInput" type="checkbox" class="oui-checkbox-input" :checked="allChosen" :aria-label="allChosen ? uiLocale().aria.unselectAll : uiLocale().aria.selectAll"
              @change="toggleAll" @keydown="onKeydown">
            <span class="oui-checkbox-box" aria-hidden="true"><Glyph v-if="allChosen" name="check" :size="11" /></span>
          </span>
          <div v-if="filter" class="oui-list-filter">
            <input ref="filterInput" type="text" role="searchbox" class="oui-input" autocomplete="off" :value="filterText" :placeholder="filterPlaceholder"
              :aria-label="filterPlaceholder ?? uiLocale().choose" :aria-controls="listId" :aria-activedescendant="activeId" @input="onFilter" @keydown="onKeydown" @blur="onBlur">
            <Glyph name="search" />
          </div>
        </div>
        <OptionList :id="listId" :rows="shown" :focused="focused" :is-selected="isSelected" :scroll-height="scrollHeight" :item-size="virtualScrollerOptions?.itemSize"
          multiple :aria-label="ariaLabel" :aria-labelledby="ariaLabelledby" :empty-text="emptyText" @choose="choose" @hover="(i: number) => (focused = i)">
          <template #option="{ option, index, selected }">
            <span class="oui-checkbox-box" :data-on="selected || undefined" aria-hidden="true"><Glyph v-if="selected" name="check" :size="11" /></span>
            <slot name="option" :option="option" :index="index" :selected="selected"><span class="oui-option-label">{{ options[index]?.label }}</span></slot>
          </template>
          <template v-if="slots.optiongroup" #optiongroup="slot"><slot name="optiongroup" v-bind="slot" /></template>
          <template v-if="filterText ? slots.emptyfilter : slots.empty" #empty><slot :name="filterText ? 'emptyfilter' : 'empty'" /></template>
        </OptionList>
        <slot name="footer" :value="modelValue" :options="options" />
      </PopoverContent>
    </PopoverPortal>
  </PopoverRoot>
</template>

<style>
@layer theme, base, components, utilities;
@layer components {
  .oui-multiselect-label { display: block; flex: 1 1 auto; min-width: 0; padding: 6px 10px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; outline: none; }
  .oui-multiselect-chips .oui-multiselect-label { display: flex; flex-wrap: wrap; align-items: center; gap: 3px; padding: 3px 5px; }
  .oui-multiselect-chip { display: inline-flex; align-items: center; gap: 6.5px; padding: 3px 6.5px 3px 9.75px; border-radius: 4px; background: var(--oui-raised); font-size: .875rem; }
  .oui-chip-remove { display: flex; cursor: pointer; border-radius: 50%; }
  .oui-multiselect > .oui-multiselect-dropdown { width: 32.5px; }
  .oui-multiselect-header { display: flex; align-items: center; }
  .oui-multiselect-header > .oui-list-filter { flex: 1 1 auto; }
  .oui-multiselect-all { display: flex; margin-inline-end: 6.5px; }
  /* A chosen option is marked by its box, not by a tinted row. */
  .oui-multiselect-overlay .oui-option-selected { background: transparent; }
  .oui-multiselect-overlay .oui-option-selected.oui-option-focused { background: var(--oui-control); }
  .oui-option > .oui-checkbox-box[data-on] { border-color: var(--oui-primary-mark); background: var(--oui-primary-mark); }
}
</style>
