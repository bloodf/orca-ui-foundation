<script setup lang="ts">
import { computed, nextTick, onMounted, ref, useAttrs, watch } from 'vue';
import { cn, same } from './utils';

// The browser's own radio, transparent over the drawn dot: arrow keys within the name group, <label for> and forms work.
defineOptions({ inheritAttrs: false });
const props = defineProps<{ modelValue?: unknown; value?: unknown; binary?: boolean; name?: string; inputId?: string; invalid?: boolean; disabled?: boolean; readonly?: boolean; size?: 'small' }>();
const emit = defineEmits<{ 'update:modelValue': [value: any]; change: [event: Event] }>();
const attrs = useAttrs();
const input = ref<HTMLInputElement | null>(null);
const checked = computed(() => (props.binary ? !!props.modelValue : props.modelValue !== undefined && same(props.modelValue, props.value)));

async function onChange(event: Event): Promise<void> {
  if (!props.readonly) {
    emit('update:modelValue', props.binary ? true : props.value);
    emit('change', event);
  }
  await nextTick();
  // The browser has already unchecked the rest of the group: every radio of it shows the model again.
  const group = input.value?.name
    ? document.querySelectorAll<HTMLInputElement>(`input.oui-radio-input[name="${CSS.escape(input.value.name)}"]`)
    : input.value ? [input.value] : [];
  for (const radio of group) radio.checked = radio.dataset.checked === 'true';
}
const sync = () => { if (input.value) input.value.checked = checked.value; };
watch(checked, sync, { flush: 'post' });
onMounted(sync);

const rootAttrs = computed(() => Object.fromEntries(Object.entries(attrs).filter(([k]) => k === 'style' || k === 'title' || k.startsWith('data-'))));
const inputAttrs = computed(() => Object.fromEntries(Object.entries(attrs).filter(([k]) => !(k === 'class' || k === 'style' || k === 'title' || k.startsWith('data-')))));
const classes = computed(() => cn('oui-radio', { 'oui-invalid': props.invalid, 'oui-disabled': props.disabled }, attrs.class as never));
</script>

<template>
  <span v-bind="rootAttrs" :class="classes" :data-checked="checked || undefined" :data-disabled="disabled || undefined">
    <input v-bind="inputAttrs" :id="inputId" ref="input" type="radio" class="oui-radio-input" :name="name" :checked="checked" :data-checked="checked" :disabled="disabled"
      :aria-invalid="invalid || undefined" @change="onChange">
    <span class="oui-radio-box" aria-hidden="true"><span class="oui-radio-dot" /></span>
  </span>
</template>

<style>
@layer theme, base, components, utilities;
@layer components {
  .oui-radio { display: inline-flex; flex: none; position: relative; width: 16px; height: 16px; vertical-align: bottom; user-select: none; -webkit-user-select: none; }
  .oui-radio-input { position: absolute; inset: 0; width: 100%; height: 100%; margin: 0; padding: 0; opacity: 0; z-index: 1; cursor: pointer; appearance: none; -webkit-appearance: none; }
  .oui-radio-box { display: flex; align-items: center; justify-content: center; width: 16px; height: 16px; border: 1px solid var(--oui-control-border); border-radius: 50%;
    background: var(--oui-surface); transition: background .12s, color .12s, border-color .12s, box-shadow .12s, outline-color .12s; }
  .oui-radio-dot { width: 9.75px; height: 9.75px; border-radius: 50%; background: transparent; transform: scale(.1); transition: transform .12s; }
  .oui-radio[data-checked] > .oui-radio-box { border-color: var(--oui-primary); background: var(--oui-primary); }
  .oui-radio[data-checked] .oui-radio-dot { background: var(--oui-on-primary); transform: scale(1); }
  .oui-radio-input:enabled:hover + .oui-radio-box { border-color: var(--oui-primary-mark); }
  .oui-radio-input:focus-visible + .oui-radio-box { outline: 2px solid var(--oui-primary-mark); outline-offset: 2px; }
  .oui-radio.oui-invalid > .oui-radio-box { border-color: var(--oui-danger); }
  .oui-radio.oui-disabled, .oui-radio-input:disabled { cursor: not-allowed; }
  .oui-radio.oui-disabled > .oui-radio-box { border-color: var(--oui-control-border); background: var(--oui-raised); }
  .oui-radio.oui-disabled[data-checked] .oui-radio-dot { background: var(--oui-muted); }
}
</style>
