<script setup lang="ts">
/*
 * A select. Two forms with one look and one set of props:
 * - plain: reka-ui's Select (roving focus in the list);
 *   the box holds the role="combobox" element in both forms, as in 5.x.
 * - with filter, editable, showClear or virtualScrollerOptions: a popover listbox that keeps focus on the field or the
 *   filter box (aria-activedescendant).
 */
import { computed, nextTick, ref, useAttrs, useId, useSlots, watch } from 'vue';
import { PopoverAnchor, PopoverContent, PopoverPortal, PopoverRoot, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectPortal, SelectRoot, SelectTrigger } from 'reka-ui';
import Glyph from './Glyph.vue';
import OptionList from './OptionList.vue';
import { cn, resolve, same } from './utils';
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

const advanced = computed(() => props.filter || props.editable || props.showClear || props.virtualScrollerOptions !== undefined);
const rows = computed(() => rowsOf(props));
const options = computed(() => rows.value.filter(r => !r.group));
const isSelected = (row: Row) => !row.group && props.modelValue !== undefined && same(props.modelValue, row.value);
const selected = computed(() => options.value.find(isSelected));
const label = computed(() => (selected.value ? String(selected.value.label ?? '') : props.editable && props.modelValue != null ? String(props.modelValue) : ''));
// 5.x styled the closed field as a placeholder whenever its text equalled the placeholder, a chosen option included.
const placeholderShown = computed(() => !selected.value || (props.placeholder !== undefined && label.value === props.placeholder));
const hasValue = computed(() => !!selected.value || (props.modelValue !== null && props.modelValue !== undefined && props.modelValue !== ''));

function update(value: unknown, event?: Event): void {
  emit('update:modelValue', value);
  emit('change', { originalEvent: event, value });
}

const open = ref(false);
watch(open, on => (on ? emit('show') : emit('hide')));
const field = ref<HTMLElement | null>(null);
const combobox = () => (field.value?.matches('[role="combobox"]') ? field.value : field.value?.querySelector<HTMLElement>('[role="combobox"]')) ?? null;
const setField = (el: any) => { field.value = el?.$el ?? el; };

// ---- Plain form ----
/** reka-ui's values must be non-empty strings: each option stands for its position. */
const key = computed(() => (selected.value ? String(selected.value.index) : null));
function chooseKey(value: unknown): void {
  const row = options.value[Number(value)];
  if (row) update(row.value);
}
/** The combobox opens from its own pointer and key events (reka-ui). The rest of the box, and a click from code or
 *  assistive technology (no pointer events before it), are answered here. */
function boxClick(event: MouseEvent): void {
  if (props.disabled || (event.detail !== 0 && combobox()?.contains(event.target as Node))) return;
  combobox()?.focus();
  open.value = !open.value;
}
/** A press on the box outside the combobox is left to boxClick, which toggles. */
function pressedBox(event: Event): void {
  const target = (event as CustomEvent).detail?.originalEvent?.target as Node | null;
  if (target && field.value?.contains(target) && !combobox()?.contains(target)) event.preventDefault();
}
/** Tab leaves an open list for the next control, as it does from the closed field. */
async function plainTab(event: KeyboardEvent): Promise<void> {
  if (event.key !== 'Tab') return;
  event.preventDefault();
  event.stopPropagation();
  open.value = false;
  await nextTick();
  const at = combobox();
  if (at) focusNext(at, event.shiftKey);
}

// ---- Popover form ----
const filterText = ref('');
const shown = computed(() => (props.filter ? filterRows(rows.value, filterText.value, props.filterFields) : rows.value));
const focused = ref(-1);
const filterInput = ref<HTMLInputElement | null>(null);
let typed = '', typedAt = 0;

async function show(): Promise<void> {
  if (props.disabled || open.value) return;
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
    if (focused.value >= 0 && shown.value[focused.value] && !shown.value[focused.value].disabled) update(shown.value[focused.value].value, event);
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
  'aria-invalid': props.invalid || undefined,
  'aria-disabled': props.disabled ? true : undefined,
  ...nameAttrs.value,
  ...props.pt?.label,
}));
const classes = computed(() => cn('oui-select', { 'oui-select-sm': props.size === 'small', 'oui-select-lg': props.size === 'large', 'oui-select-fluid': props.fluid, 'oui-invalid': props.invalid,
  'oui-disabled': props.disabled, 'oui-select-loading': props.loading }, attrs.class as never));
const overlayClasses = computed(() => cn('oui-overlay oui-select-overlay app-chrome', props.overlayClass));
const chevronSize = computed(() => (props.size === 'small' ? 12 : 14));
const emptyText = computed(() => (filterText.value ? props.emptyFilterMessage ?? uiLocale().emptyFilterMessage : props.emptyMessage ?? uiLocale().emptyMessage));
const has = (name: string) => !!slots[name];
</script>

<template>
  <SelectRoot v-if="!advanced" v-model:open="open" :model-value="key" :disabled="disabled" @update:model-value="chooseKey">
    <div :ref="setField" v-bind="boxAttrs" :class="classes" @click="boxClick">
      <SelectTrigger as="span" v-bind="comboAttrs" :class="['oui-select-label', { 'oui-select-placeholder': placeholderShown }]" :tabindex="disabled ? -1 : 0"
        @focus="emit('focus', $event)" @blur="onBlur">
        <slot v-if="has('value')" name="value" :value="modelValue" :placeholder="placeholder">{{ label || placeholder || ' ' }}</slot>
        <template v-else>{{ label || placeholder || ' ' }}</template>
      </SelectTrigger>
      <span class="oui-select-dropdown" aria-hidden="true">
        <slot v-if="loading && has('loadingicon')" name="loadingicon" />
        <slot v-else-if="has('dropdownicon')" name="dropdownicon" class="oui-select-icon" />
        <Glyph v-else :name="loading ? 'spinner' : 'chevronDown'" :size="chevronSize" />
      </span>
    </div>
    <SelectPortal>
      <SelectContent position="popper" align="start" :reference="field ?? undefined" @pointer-down-outside="pressedBox" :side-offset="2" :collision-padding="0" :body-lock="false" :disable-outside-pointer-events="false" :class="overlayClasses"
        style="min-width: var(--reka-select-trigger-width)" data-oui-overlay="select" :data-oui-select="uid" :aria-labelledby="ariaLabelledby">
        <div class="oui-list-container" :style="{ maxHeight: scrollHeight }" @keydown.capture="plainTab">
          <slot name="header" :value="modelValue" :options="props.options" />
          <div class="oui-options">
            <template v-for="(row, i) in rows" :key="i">
              <SelectGroup v-if="row.group"><SelectLabel class="oui-option-group"><slot name="optiongroup" :option="row.option" :index="i">{{ row.label }}</slot></SelectLabel></SelectGroup>
              <SelectItem v-else :value="String(row.index)" :disabled="row.disabled" :text-value="String(row.label ?? '')" class="oui-option"
                :aria-selected="isSelected(row)">
                <slot name="option" :option="row.option" :index="row.index" :selected="isSelected(row)"><span class="oui-option-label">{{ row.label }}</span></slot>
              </SelectItem>
            </template>
            <div v-if="!rows.length" class="oui-option-empty" role="option" aria-disabled="true"><slot name="empty">{{ emptyText }}</slot></div>
          </div>
          <slot name="footer" :value="modelValue" :options="props.options" />
        </div>
      </SelectContent>
    </SelectPortal>
  </SelectRoot>

  <PopoverRoot v-else :open="open" @update:open="(on: boolean) => { if (!on) hide(); }">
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
        <span v-if="showClear && hasValue && !disabled" class="oui-select-clear" role="button" :aria-label="uiLocale().aria.close" @click.stop="clear" @mousedown.prevent>
          <Glyph name="times" :size="14" />
        </span>
        <span class="oui-select-dropdown" @click.stop="open ? hide(true) : (combobox()?.focus(), show())">
          <slot v-if="loading && has('loadingicon')" name="loadingicon" />
          <slot v-else-if="has('dropdownicon')" name="dropdownicon" class="oui-select-icon" />
          <Glyph v-else :name="loading ? 'spinner' : 'chevronDown'" :size="chevronSize" />
        </span>
      </div>
    </PopoverAnchor>
    <PopoverPortal>
      <PopoverContent align="start" :side-offset="2" :class="overlayClasses" style="min-width: var(--reka-popover-trigger-width)" data-oui-overlay="select" :data-oui-select="uid"
        role="presentation" @open-auto-focus="onOpenFocus" @close-auto-focus.prevent @pointer-down-outside="outside" @focus-outside="outside" @escape-key-down.prevent="hide(true)">
        <slot name="header" :value="modelValue" :options="props.options" />
        <div v-if="filter" class="oui-list-header">
          <div class="oui-list-filter">
            <input ref="filterInput" type="text" role="searchbox" class="oui-input" autocomplete="off" :value="filterText" :placeholder="filterPlaceholder"
              :aria-label="filterPlaceholder ?? uiLocale().choose" :aria-controls="listId" :aria-activedescendant="activeId" @input="onFilter" @keydown="onKeydown" @blur="onBlur">
            <Glyph name="search" />
          </div>
        </div>
        <OptionList :id="listId" :rows="shown" :focused="focused" :is-selected="isSelected" :scroll-height="scrollHeight" :item-size="virtualScrollerOptions?.itemSize"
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
