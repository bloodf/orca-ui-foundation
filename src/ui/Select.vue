<script setup lang="ts">
/*
 * A select: reka-ui's Popover holding a listbox. The box holds the role="combobox" element, which keeps the focus while the
 * list is open (or the filter box does) and names the highlighted option with aria-activedescendant, as in 5.x. An option
 * is chosen by its click alone, so no earlier pointer movement over it is needed (touch, assistive technology, tests).
 */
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

defineOptions({ inheritAttrs: false });
const props = withDefaults(defineProps<{
  modelValue?: any; options?: any[]; optionLabel?: OptionProps['optionLabel']; optionValue?: OptionProps['optionValue']; optionDisabled?: OptionProps['optionDisabled'];
  optionGroupLabel?: OptionProps['optionGroupLabel']; optionGroupChildren?: OptionProps['optionGroupChildren'];
  placeholder?: string; disabled?: boolean; invalid?: boolean; loading?: boolean; size?: 'small' | 'large'; fluid?: boolean;
  filter?: boolean; filterPlaceholder?: string; filterFields?: string[]; editable?: boolean; showClear?: boolean;
  scrollHeight?: string; virtualScrollerOptions?: { itemSize: number };
  inputId?: string; labelId?: string; ariaLabel?: string; ariaLabelledby?: string; emptyMessage?: string; emptyFilterMessage?: string; overlayClass?: string;
  /** Attributes for the element with role="combobox" (`label`), as before. */
  pt?: { label?: Record<string, unknown> };
}>(), { options: () => [], scrollHeight: '14rem' });
const emit = defineEmits<{
  'update:modelValue': [value: any]; change: [event: { originalEvent: Event | undefined; value: any }];
  focus: [event: Event]; blur: [event: Event]; show: []; hide: []; filter: [event: { value: string }];
}>();
const attrs = useAttrs(), slots = useSlots();
const uid = useId();
const listId = `${uid}-list`;

const rows = computed(() => rowsOf(props));
const options = computed(() => rows.value.filter(r => !r.group));
const isSelected = (row: Row) => !row.group && props.modelValue !== undefined && same(props.modelValue, row.value);
const selected = computed(() => options.value.find(isSelected));
const label = computed(() => (selected.value ? String(selected.value.label ?? '') : props.editable && props.modelValue != null ? String(props.modelValue) : ''));
// 5.x styled the closed field as a placeholder whenever its text equalled the placeholder, a chosen option included.
const placeholderShown = computed(() => !selected.value || (props.placeholder !== undefined && label.value === props.placeholder));
const hasValue = computed(() => !!selected.value || (props.modelValue !== null && props.modelValue !== undefined && props.modelValue !== ''));

function update(value: unknown, event?: Event): void {
  if (props.disabled) return;
  emit('update:modelValue', value);
  emit('change', { originalEvent: event, value });
}

const open = ref(false);
watch(() => props.disabled, disabled => { if (disabled) hide(); });
/*
 * The panel is at least as wide as the box, by its layout width: --reka-popover-trigger-width is the box as drawn, which
 * changes every frame inside a Dialog's scaling entrance and loops Floating UI's ResizeObserver (a page error).
 */
const overlayMinWidth = ref('var(--reka-popover-trigger-width)');
watch(open, on => (on ? emit('show') : emit('hide')));
const field = ref<HTMLElement | null>(null);
const combobox = () => (field.value?.matches('[role="combobox"]') ? field.value : field.value?.querySelector<HTMLElement>('[role="combobox"]')) ?? null;
const setField = (el: any) => { field.value = el?.$el ?? el; };

const filterText = ref('');
const shown = computed(() => (props.filter ? filterRows(rows.value, filterText.value, props.filterFields) : rows.value));
const focused = ref(-1);
const filterInput = ref<HTMLInputElement | null>(null);
let typed = '', typedAt = 0;

async function show(): Promise<void> {
  if (props.disabled || open.value) return;
  const width = field.value?.offsetWidth;
  overlayMinWidth.value = width ? `${width}px` : 'var(--reka-popover-trigger-width)';
  filterText.value = '';
  open.value = true;
  focused.value = shown.value.findIndex(isSelected);
  if (focused.value < 0 && !props.editable) focused.value = firstRow(shown.value);
  await nextTick();
}
function hide(refocus = false): void {
  open.value = false;
  if (refocus) combobox()?.focus();
}
/** A click anywhere on the box, the arrow included, or from code or assistive technology. */
function toggle(event: MouseEvent): void {
  if (props.disabled) return;
  if ((event.target as HTMLElement).closest('.oui-select-clear')) return;
  if (open.value) { if (!(event.target instanceof HTMLInputElement)) hide(true); return; }
  if (event.target instanceof HTMLInputElement) return;   // an editable field is for typing; its arrow opens the list
  combobox()?.focus();
  void show();
}
function choose(index: number, event: Event): void {
  const row = shown.value[index];
  if (!row || row.group || row.disabled) return;
  update(row.value, event);
  hide(true);
}
function clear(event: Event): void {
  update(null, event);
  combobox()?.focus();
}
function onKeydown(event: KeyboardEvent): void {
  if (props.disabled || event.isComposing) return;
  const inText = event.target instanceof HTMLInputElement;
  const k = event.key;
  if (k === 'ArrowDown' || k === 'ArrowUp') {
    event.preventDefault();
    if (!open.value) { void show(); return; }
    focused.value = step(shown.value, focused.value, k === 'ArrowDown' ? 1 : -1);
  } else if ((k === 'Home' || k === 'End') && !inText) {
    event.preventDefault();
    if (!open.value) void show();
    focused.value = k === 'Home' ? firstRow(shown.value) : lastRow(shown.value);
  } else if (k === 'Enter' || (k === ' ' && !inText)) {
    if (!open.value) { if (props.editable && k === 'Enter') return; event.preventDefault(); void show(); return; }
    event.preventDefault();
    if (focused.value >= 0) choose(focused.value, event); else hide(true);
  } else if (k === 'Escape') {
    if (!open.value) return;
    event.preventDefault();
    event.stopPropagation();
    hide(true);
  } else if (k === 'Tab') {
    if (!open.value) return;
    const at = shown.value[focused.value];
    if (at && !at.disabled && !isSelected(at)) update(at.value, event);   // Tab takes the highlighted option, as in 5.x
    if (inText && event.target === filterInput.value) { event.preventDefault(); hide(); void nextTick(() => { const at = combobox(); if (at) focusNext(at, event.shiftKey); }); }
    else hide();
  } else if (k === 'Backspace' && props.showClear && !inText && !open.value && hasValue.value) {
    event.preventDefault();
    clear(event);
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
function onType(event: Event): void {
  const value = (event.target as HTMLInputElement).value;
  update(value, event);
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
  if (target && field.value?.contains(target)) event.preventDefault();   // the field's own click toggles
}
/** `focus` and `blur` of the control as a whole, the portaled list included. */
function onBlur(event: FocusEvent): void {
  const to = event.relatedTarget as HTMLElement | null;
  if (to && (field.value?.contains(to) || to.closest(`[data-oui-select="${uid}"]`))) return;
  emit('blur', event);
}

// ---- Attributes: the box gets class, style, data-* and the busy state; the rest names the combobox. ----
// aria-describedby goes on both: screen readers read it from the combobox, 5.x had it on the box.
const boxed = (k: string) => k === 'class' || k === 'style' || k === 'title' || k === 'aria-busy' || k.startsWith('data-');
const boxAttrs = computed(() => Object.fromEntries(Object.entries(attrs).filter(([k]) => (boxed(k) && k !== 'class') || k === 'aria-describedby')));
const nameAttrs = computed(() => Object.fromEntries(Object.entries(attrs).filter(([k]) => !boxed(k))));
const comboAttrs = computed(() => ({
  id: props.labelId ?? props.inputId,
  'aria-label': props.ariaLabel ?? (props.ariaLabelledby ? undefined : label.value || props.placeholder || undefined),
  'aria-labelledby': props.ariaLabelledby,
  'aria-busy': props.loading || attrs['aria-busy'] === true || attrs['aria-busy'] === 'true' || undefined,
  'aria-invalid': props.invalid || undefined,
  'aria-disabled': props.disabled ? true : undefined,
  ...nameAttrs.value,
  ...props.pt?.label,
}));
const classes = computed(() => cn('oui-select', { 'oui-select-sm': props.size === 'small', 'oui-select-lg': props.size === 'large', 'oui-select-fluid': props.fluid, 'oui-invalid': props.invalid,
  'oui-disabled': props.disabled, 'oui-select-loading': props.loading, 'oui-select-open': open.value }, attrs.class as never));
const overlayClasses = computed(() => cn('oui-overlay oui-select-overlay app-chrome', props.overlayClass));
const chevronSize = computed(() => (props.size === 'small' ? 12 : 14));
const emptyText = computed(() => (filterText.value ? props.emptyFilterMessage ?? uiLocale().emptyFilterMessage : props.emptyMessage ?? uiLocale().emptyMessage));
const has = (name: string) => !!slots[name];
</script>

<template>
  <PopoverRoot :open="open" @update:open="(on: boolean) => { if (!on) hide(); }">
    <PopoverAnchor as-child>
      <div :ref="setField" v-bind="boxAttrs" :class="classes" @click="toggle" @keydown="onKeydown">
        <input v-if="editable" v-bind="comboAttrs" class="oui-select-label" type="text" role="combobox" autocomplete="off" aria-haspopup="listbox" aria-autocomplete="list"
          :aria-expanded="open" :aria-controls="open ? listId : undefined" :aria-activedescendant="activeId" :value="modelValue ?? ''" :placeholder="placeholder"
          :disabled="disabled" @input="onType" @focus="emit('focus', $event)" @blur="onBlur">
        <span v-else v-bind="comboAttrs" :class="['oui-select-label', { 'oui-select-placeholder': placeholderShown }]" role="combobox" :tabindex="disabled ? -1 : 0"
          aria-haspopup="listbox" :aria-expanded="open" :aria-controls="open ? listId : undefined" :aria-activedescendant="open && !filter ? activeId : undefined"
          @focus="emit('focus', $event)" @blur="onBlur">
          <slot v-if="has('value')" name="value" :value="modelValue" :placeholder="placeholder">{{ label || placeholder || ' ' }}</slot>
          <template v-else>{{ label || placeholder || ' ' }}</template>
        </span>
        <button v-if="showClear && hasValue && !disabled" type="button" class="oui-select-clear" @keydown.stop :aria-label="uiLocale().aria.clear" @click.stop="clear" @mousedown.prevent>
          <Glyph name="times" :size="14" />
        </button>
        <span class="oui-select-dropdown" aria-hidden="true">
          <slot v-if="loading && has('loadingicon')" name="loadingicon" />
          <slot v-else-if="has('dropdownicon')" name="dropdownicon" class="oui-select-icon" />
          <Glyph v-else :name="loading ? 'spinner' : 'chevronDown'" :size="chevronSize" />
        </span>
      </div>
    </PopoverAnchor>
    <PopoverPortal>
      <PopoverContent align="start" :side-offset="2" :collision-padding="8" sticky="always" :class="overlayClasses" :style="{ '--oui-anchor-width': overlayMinWidth }" data-oui-overlay="select" :data-oui-select="uid"
        role="presentation" @open-auto-focus="onOpenFocus" @close-auto-focus.prevent @pointer-down-outside="outside" @focus-outside="outside" @escape-key-down.prevent="hide(true)">
        <slot name="header" :value="modelValue" :options="props.options" />
        <div v-if="filter" class="oui-list-header">
          <div class="oui-list-filter">
            <input ref="filterInput" type="text" role="searchbox" class="oui-input" autocomplete="off" :value="filterText" :placeholder="filterPlaceholder"
              :aria-label="filterPlaceholder ?? uiLocale().choose" :aria-controls="listId" :aria-activedescendant="activeId" @input="onFilter" @keydown="onKeydown" @blur="onBlur">
            <Glyph name="search" />
          </div>
        </div>
        <OptionList :loading="loading" :id="listId" :aria-label="ariaLabel" :aria-labelledby="ariaLabelledby" :rows="shown" :focused="focused" :is-selected="isSelected" :scroll-height="scrollHeight" :item-size="virtualScrollerOptions?.itemSize"
          :empty-text="emptyText" @choose="choose" @hover="(i: number) => (focused = i)">
          <template v-if="has('option')" #option="slot"><slot name="option" v-bind="slot" /></template>
          <template v-if="has('optiongroup')" #optiongroup="slot"><slot name="optiongroup" v-bind="slot" /></template>
          <template v-if="filterText ? has('emptyfilter') : has('empty')" #empty><slot :name="filterText ? 'emptyfilter' : 'empty'" /></template>
        </OptionList>
        <slot name="footer" :value="modelValue" :options="props.options" />
      </PopoverContent>
    </PopoverPortal>
  </PopoverRoot>
</template>
