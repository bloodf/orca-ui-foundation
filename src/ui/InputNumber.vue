<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useAttrs, watch, type StyleValue } from 'vue';
import Glyph from './Glyph.vue';
import { cn } from './utils';
import { numberFormat } from './number';
import './field.css';

/*
 * A number field with the locale's grouping and decimal signs, a prefix and a suffix.
 * - `input` fires on every change of the typed number ({ originalEvent, value }).
 * - `update:modelValue` fires when the number is committed: on blur, Enter and the step buttons or arrow keys.
 * Keys are read at keypress (and pasted text at paste), so a page may hand the field another key in their place
 * (the plugins' v-decimal does); edits that arrive only as `input` (IME, drag, cut) are read from the field's text.
 */
defineOptions({ inheritAttrs: false });
const props = withDefaults(defineProps<{
  modelValue?: number | null;
  min?: number; max?: number; step?: number;
  minFractionDigits?: number; maxFractionDigits?: number; useGrouping?: boolean;
  locale?: string; mode?: 'decimal' | 'currency'; currency?: string;
  prefix?: string; suffix?: string;
  allowEmpty?: boolean; showButtons?: boolean;
  size?: 'small'; invalid?: boolean; disabled?: boolean; readonly?: boolean; fluid?: boolean;
  placeholder?: string; inputId?: string; inputClass?: string; inputStyle?: StyleValue; inputProps?: Record<string, unknown>;
  ariaLabel?: string; ariaLabelledby?: string;
  pt?: { pcInputText?: { root?: Record<string, unknown> } };
}>(), { step: 1, useGrouping: true, mode: 'decimal', allowEmpty: true, modelValue: null });
const emit = defineEmits<{
  'update:modelValue': [value: number | null];
  input: [event: { originalEvent: Event; value: number | null }];
  blur: [event: { originalEvent: Event; value: string }];
  focus: [event: Event];
}>();
const attrs = useAttrs();
const field = ref<HTMLInputElement | null>(null);

const format = computed(() => numberFormat(props));
const clamp = (v: number | null) => {
  if (v === null) return props.allowEmpty ? null : Math.max(0, props.min ?? 0);
  if (props.min !== undefined && props.min !== null && v < props.min) return props.min;
  if (props.max !== undefined && props.max !== null && v > props.max) return props.max;
  return v;
};

// The field's text is the state while it is edited; the model (from outside) rewrites it.
const current = ref<number | null>(props.modelValue ?? null);
const text = ref(format.value.display(current.value));
function write(value: number | null): void {
  current.value = value;
  text.value = format.value.display(value);
  if (field.value) field.value.value = text.value;
}
watch(() => props.modelValue, v => write(v ?? null));
watch(format, () => write(current.value));

function report(originalEvent: Event, value: number | null): void {
  if (Object.is(value, current.value)) return;
  current.value = value;
  emit('input', { originalEvent, value });
}
/** Puts an edited number string (canonical: "-1234.5", "62.") into the field, with the caret after `before` of its
 *  significant characters. */
function apply(event: Event, canonical: string, before: number): void {
  const f = format.value;
  const { shown, value } = f.typed(canonical, props.allowEmpty);
  text.value = shown;
  const input = field.value!;
  input.value = shown;
  // A field that may not be empty shows 0 when cleared: the caret goes after it.
  const caret = f.caretAfter(shown, /\d/.test(canonical) ? before : shown.length);
  input.setSelectionRange(caret, caret);
  report(event, value);
}

const locked = () => props.disabled || props.readonly;
/** Replaces the selection (or the character a delete key removes) by `insert`. */
function edit(event: Event, insert: string, remove?: 'back' | 'forward'): void {
  const input = field.value!, f = format.value;
  const shown = input.value;
  let start = input.selectionStart ?? shown.length, end = input.selectionEnd ?? start;
  let head = f.canonical(shown.slice(0, start)), tail = f.canonical(shown.slice(end));
  if (start === end && remove === 'back') head = head.slice(0, -1);
  if (start === end && remove === 'forward') tail = tail.slice(1);
  let added = f.canonical(insert, true);
  if (added === '.' || (added === '-' && !remove)) {
    if (added === '.' && (!f.decimals || props.readonly)) return;
    // A second decimal sign moves the caret past the one already there.
    if (added === '.' && (head + tail).includes('.')) {
      const at = f.caretAfter(shown, (head + tail).indexOf('.') + 1);
      input.setSelectionRange(at, at);
      return;
    }
    if (added === '-' && (!f.negative || head !== '' || tail.startsWith('-'))) return;
  }
  const joined = f.tidy(head + added + tail);
  if (added && !remove && f.tooLong(head + added + tail)) return;
  apply(event, joined, Math.max(0, head.length + added.length));
}

function onKeypress(event: KeyboardEvent): void {
  if (locked() || event.ctrlKey || event.metaKey || event.altKey) return;
  if (event.key === 'Enter' || event.key.length !== 1) return;
  event.preventDefault();
  const f = format.value;
  if (/\d/.test(event.key) || event.key === '-' || event.key === f.decimalSign) edit(event, event.key);
}

function onKeydown(event: KeyboardEvent): void {
  if (props.disabled || event.defaultPrevented) return;
  const key = event.key;
  if (key === 'Enter') { commit(event); return; }
  if (key === 'ArrowUp' || key === 'ArrowDown') {
    event.preventDefault();
    if (!props.readonly) spin(event, key === 'ArrowUp' ? 1 : -1);
    return;
  }
  // The spinbutton keys: Home and End go to the ends of the range, when it has them; otherwise they move the caret.
  const end = key === 'Home' ? props.min : key === 'End' ? props.max : undefined;
  if (end !== undefined && end !== null && !props.readonly && !event.shiftKey) {
    event.preventDefault();
    step(event, end);
    return;
  }
  if (props.readonly || (key !== 'Backspace' && key !== 'Delete') || event.ctrlKey || event.metaKey || event.altKey) return;
  event.preventDefault();
  edit(event, '', key === 'Backspace' ? 'back' : 'forward');
}

function onPaste(event: ClipboardEvent): void {
  event.preventDefault();
  if (locked()) return;
  const pasted = event.clipboardData?.getData('text/plain') ?? '';
  const value = format.value.parse(pasted);
  if (value === null) return;
  edit(event, format.value.plain(value));
}

/** Edits the other handlers did not take: IME composition, drag and drop, cut, undo, some virtual keyboards. */
function onNativeInput(event: Event): void {
  const input = event.target as HTMLInputElement, f = format.value;
  if (locked()) { input.value = text.value; return; }
  const caret = input.selectionStart ?? input.value.length;
  apply(event, f.tidy(f.canonical(input.value)), f.canonical(input.value.slice(0, caret)).length);
}

function commit(event: Event): void {
  const f = format.value;
  const value = clamp(f.parse(field.value!.value));
  write(value);
  emit('update:modelValue', value);
}
function onBlur(event: FocusEvent): void {
  if (!props.readonly) {
    const raw = field.value!.value;
    emit('blur', { originalEvent: event, value: raw });
    commit(event);
  } else emit('blur', { originalEvent: event, value: field.value!.value });
}

function spin(event: Event, direction: 1 | -1): void {
  if (locked()) return;
  const f = format.value;
  const from = f.parse(field.value!.value) ?? 0;
  // Decimal steps add without binary noise (0.2 + 0.1 is 0.3).
  const scale = 10 ** Math.max(digitsOf(from), digitsOf(props.step));
  step(event, clamp((Math.round(from * scale) + Math.round(props.step * scale) * direction) / scale));
}
/** A step or a jump: shown, committed and reported at once. */
function step(event: Event, value: number | null): void {
  const changed = !Object.is(value, current.value);
  write(value);
  emit('update:modelValue', value);
  if (changed) emit('input', { originalEvent: event, value });
}
const digitsOf = (v: number) => (String(v).split('.')[1] ?? '').length;

// Holding a step button repeats it.
let repeat: ReturnType<typeof setTimeout> | undefined;
function stop(): void { clearTimeout(repeat); repeat = undefined; }
function hold(event: MouseEvent, direction: 1 | -1): void {
  if (locked() || event.button !== 0) return;
  event.preventDefault();
  field.value?.focus();
  const next = (delay: number) => { repeat = setTimeout(() => { spin(event, direction); next(40); }, delay); };
  spin(event, direction);
  stop();
  next(500);
}
onBeforeUnmount(stop);
onMounted(() => { if (field.value) field.value.value = text.value; void nextTick(); });

const rootAttrs = computed(() => Object.fromEntries(Object.entries(attrs).filter(([k]) => !k.startsWith('aria-') && k !== 'class')));
const inputAttrs = computed(() => ({
  ...Object.fromEntries(Object.entries(attrs).filter(([k]) => k.startsWith('aria-'))),
  ...(props.ariaLabel ? { 'aria-label': props.ariaLabel } : {}),
  ...(props.ariaLabelledby ? { 'aria-labelledby': props.ariaLabelledby } : {}),
  ...props.inputProps,
  ...props.pt?.pcInputText?.root,
}));
const rootClasses = computed(() => cn('oui-inputnumber', { 'oui-inputnumber-fluid': props.fluid, 'oui-inputnumber-stacked': props.showButtons,
  'oui-inputnumber-sm': props.size === 'small', 'oui-invalid': props.invalid }, attrs.class as never));
const inputClasses = computed(() => cn('oui-input oui-inputnumber-input', { 'oui-input-sm': props.size === 'small', 'oui-input-fluid': props.fluid, 'oui-invalid': props.invalid }, props.inputClass));
defineExpose({ input: field });
</script>

<template>
  <span v-bind="rootAttrs" :class="rootClasses">
    <input :id="inputId" ref="field" type="text" role="spinbutton" autocomplete="off" :inputmode="min !== undefined && min >= 0 ? (format.decimals ? 'decimal' : 'numeric') : 'text'"
      :class="inputClasses" :style="inputStyle" :placeholder="placeholder" :disabled="disabled" :readonly="readonly" :aria-valuenow="current ?? undefined"
      :aria-valuemin="min" :aria-valuemax="max" :aria-invalid="invalid || undefined" :data-invalid="invalid || undefined"
      v-bind="inputAttrs" @keypress="onKeypress" @keydown="onKeydown" @paste="onPaste" @input="onNativeInput" @focus="emit('focus', $event)" @blur="onBlur">
    <span v-if="showButtons" class="oui-inputnumber-buttons">
      <button v-for="[direction, name] in ([[1, 'up'], [-1, 'down']] as const)" :key="name" type="button" tabindex="-1" aria-hidden="true"
        :class="['oui-inputnumber-button', 'oui-inputnumber-' + name]" :disabled="disabled" @mousedown="hold($event, direction)" @mouseup="stop" @mouseleave="stop">
        <Glyph :name="direction > 0 ? 'angleUp' : 'angleDown'" :size="size === 'small' ? 12 : 14" />
      </button>
    </span>
  </span>
</template>

<style>
@layer theme, base, components, utilities;
@layer components {
  .oui-inputnumber { display: inline-flex; position: relative; }
  .oui-inputnumber-input { flex: 1 1 auto; }
  .oui-inputnumber-fluid { width: 100%; }
  .oui-inputnumber-fluid > .oui-inputnumber-input { width: 1%; }
  .oui-inputnumber-stacked > .oui-inputnumber-input { padding-inline-end: 36px; }
  .oui-inputnumber-buttons { display: flex; flex-direction: column; position: absolute; top: 1px; bottom: 1px; inset-inline-end: 1px; width: 26px; z-index: 1; }
  .oui-inputnumber-button { display: flex; flex: 1 1 auto; align-items: center; justify-content: center; position: relative; margin: 0; padding: 0; border: 0;
    background: transparent; color: var(--oui-ramp-400); cursor: pointer; transition: background .12s, color .12s; }
  .oui-inputnumber-up { border-radius: 0 4px 0 0; }
  .oui-inputnumber-down { border-radius: 0 0 4px 0; }
  .oui-inputnumber-button:not(:disabled):hover { background: var(--oui-raised); color: var(--oui-control-border); }
  .oui-inputnumber-button:disabled { opacity: .45; cursor: default; }
}
</style>
