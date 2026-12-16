<script setup lang="ts">
import { computed, nextTick, onMounted, onUpdated, ref, useAttrs, watch } from 'vue';
import { cn } from './utils';
import './field.css';

defineOptions({ inheritAttrs: false });
const props = defineProps<{ modelValue?: string | null; rows?: number | string; autoResize?: boolean; size?: 'small'; invalid?: boolean; fluid?: boolean }>();
const emit = defineEmits<{ 'update:modelValue': [value: string] }>();
const attrs = useAttrs();
const el = ref<HTMLTextAreaElement | null>(null);

const value = ref(props.modelValue);
watch(() => props.modelValue, v => { value.value = v; void nextTick(resize); });
/** As tall as its text (autoResize): measured, so it needs to be laid out. */
function resize(): void {
  const area = el.value;
  if (!props.autoResize || !area || !area.offsetParent) return;
  area.style.height = 'auto';
  const border = area.offsetHeight - area.clientHeight;
  area.style.height = area.scrollHeight + border + 'px';
}
onMounted(resize);
onUpdated(resize);
function onInput(event: Event): void {
  const next = (event.target as HTMLTextAreaElement).value;
  value.value = next;
  resize();
  emit('update:modelValue', next);
}
// The page's own listeners run after the model is updated, as they are bound after it.
const bound = computed(() => {
  const { class: _, ...rest } = attrs;
  return value.value === undefined ? rest : { ...rest, value: value.value ?? '' };
});
const classes = computed(() => cn('oui-textarea', { 'oui-input-sm': props.size === 'small', 'oui-input-fluid': props.fluid, 'oui-invalid': props.invalid,
  'oui-textarea-auto': props.autoResize }, attrs.class as never));
</script>

<template>
  <textarea ref="el" :rows="rows" :aria-invalid="invalid || undefined" :data-invalid="invalid || undefined" @input="onInput" v-bind="bound" :class="classes" />
</template>

<style>
@layer theme, base, components, utilities;
@layer components {
  .oui-textarea-auto { overflow: hidden; resize: none; }
}
</style>
