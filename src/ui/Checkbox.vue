<script setup lang="ts">
import { computed, getCurrentInstance, nextTick, onMounted, ref, useAttrs, watch } from 'vue';
import Glyph from './Glyph.vue';
import { cn, same } from './utils';
import './checkbox.css';

// The control is the browser's own checkbox, transparent over the drawn box: Space, <label for>, forms and
// input[type=checkbox] behave as they always do, and the state shown is always the model's.
defineOptions({ inheritAttrs: false });
const props = defineProps<{
  modelValue?: unknown; value?: unknown; binary?: boolean; indeterminate?: boolean; inputId?: string;
  size?: 'small'; invalid?: boolean; disabled?: boolean; readonly?: boolean; trueValue?: unknown; falseValue?: unknown;
}>();
const emit = defineEmits<{ 'update:modelValue': [value: any]; 'update:indeterminate': [value: boolean]; change: [event: Event] }>();
const attrs = useAttrs();
const input = ref<HTMLInputElement | null>(null);

const vnodeProps = getCurrentInstance()!.vnode.props ?? {};
const controlled = 'modelValue' in vnodeProps || 'model-value' in vnodeProps;
const local = ref<unknown>(props.modelValue);
const model = computed(() => (controlled ? props.modelValue : local.value));
const yes = computed(() => (props.trueValue === undefined ? true : props.trueValue));
const no = computed(() => (props.falseValue === undefined ? false : props.falseValue));
const multiple = computed(() => !props.binary && (Array.isArray(model.value) || model.value instanceof Set || props.value !== undefined));
const checked = computed(() => {
  if (props.indeterminate) return false;
  if (!multiple.value) return same(model.value, yes.value);
  if (model.value instanceof Set) return model.value.has(props.value);
  return Array.isArray(model.value) && model.value.some(v => same(v, props.value));
});

function toggled(): unknown {
  if (!multiple.value) return checked.value ? no.value : yes.value;
  if (model.value instanceof Set) {
    const next = new Set(model.value);
    if (checked.value) next.delete(props.value); else next.add(props.value);
    return next;
  }
  const list = Array.isArray(model.value) ? model.value : [];
  return checked.value ? list.filter(v => !same(v, props.value)) : [...list, props.value];
}
function sync(): void {
  if (!input.value) return;
  input.value.checked = checked.value;
  input.value.indeterminate = !!props.indeterminate;
}
async function onChange(event: Event): Promise<void> {
  if (!props.readonly) {
    const next = toggled();
    local.value = next;
    if (props.indeterminate) emit('update:indeterminate', false);
    emit('update:modelValue', next);
    emit('change', event);
  }
  await nextTick();   // a page that kept its value keeps the box as it was
  sync();
}
watch([checked, () => props.indeterminate], () => sync(), { flush: 'post' });
onMounted(sync);

const rootAttrs = computed(() => Object.fromEntries(Object.entries(attrs).filter(([k]) => k === 'style' || k === 'title' || k.startsWith('data-'))));
const inputAttrs = computed(() => Object.fromEntries(Object.entries(attrs).filter(([k]) => !(k === 'class' || k === 'style' || k === 'title' || k.startsWith('data-')))));
const classes = computed(() => cn('oui-checkbox', { 'oui-checkbox-sm': props.size === 'small', 'oui-invalid': props.invalid, 'oui-disabled': props.disabled }, attrs.class as never));
</script>

<template>
  <span v-bind="rootAttrs" :class="classes" :data-checked="checked || undefined" :data-indeterminate="indeterminate || undefined" :data-disabled="disabled || undefined">
    <input v-bind="inputAttrs" :id="inputId" ref="input" type="checkbox" class="oui-checkbox-input" :checked="checked" :disabled="disabled" :aria-invalid="invalid || undefined"
      :aria-checked="indeterminate ? 'mixed' : undefined" @change="onChange">
    <span class="oui-checkbox-box" aria-hidden="true">
      <Glyph v-if="indeterminate" name="minus" :size="size === 'small' ? 9 : 11" />
      <Glyph v-else-if="checked" name="check" :size="size === 'small' ? 9 : 11" />
    </span>
  </span>
</template>

<style>
@layer theme, base, components, utilities;
@layer components {
  .oui-checkbox { display: inline-flex; flex: none; position: relative; width: 16px; height: 16px; vertical-align: bottom; user-select: none; -webkit-user-select: none; }
  .oui-checkbox-input { position: absolute; inset: 0; width: 100%; height: 100%; margin: 0; padding: 0; opacity: 0; z-index: 1; cursor: pointer; appearance: none; -webkit-appearance: none; }
  .oui-checkbox[data-indeterminate] > .oui-checkbox-box { color: var(--oui-text); }
  .oui-checkbox-input:enabled:hover + .oui-checkbox-box { border-color: var(--oui-primary-mark); }
  .oui-checkbox-input:focus-visible + .oui-checkbox-box { outline: 2px solid var(--oui-primary-mark); outline-offset: 2px; }
  .oui-checkbox.oui-invalid > .oui-checkbox-box { border-color: var(--oui-danger); }
  .oui-checkbox-sm, .oui-checkbox-sm > .oui-checkbox-box { width: 13px; height: 13px; }
  .oui-checkbox.oui-disabled, .oui-checkbox-input:disabled { cursor: not-allowed; }
  .oui-checkbox.oui-disabled > .oui-checkbox-box { border-color: var(--oui-control-border); background: var(--oui-raised); color: var(--oui-muted); }
}
</style>
