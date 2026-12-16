<script setup lang="ts">
import { computed, ref, useAttrs, watch } from 'vue';
import { cn } from './utils';
import './field.css';

defineOptions({ inheritAttrs: false });
const props = defineProps<{ modelValue?: string | number | null; size?: 'small'; invalid?: boolean; fluid?: boolean }>();
const emit = defineEmits<{ 'update:modelValue': [value: string] }>();
const attrs = useAttrs();

// The field keeps what was typed until the model changes, also when the page leaves the model as it was.
const value = ref(props.modelValue);
watch(() => props.modelValue, v => { value.value = v; });
function onInput(event: Event): void {
  const next = (event.target as HTMLInputElement).value;
  value.value = next;
  emit('update:modelValue', next);
}
// The page's own listeners run after the model is updated, as they are bound after it.
const bound = computed(() => {
  const { class: _, ...rest } = attrs;
  return value.value === undefined ? rest : { ...rest, value: value.value ?? '' };
});
const classes = computed(() => cn('oui-input', { 'oui-input-sm': props.size === 'small', 'oui-input-fluid': props.fluid, 'oui-invalid': props.invalid }, attrs.class as never));
</script>

<template>
  <input type="text" :aria-invalid="invalid || undefined" :data-invalid="invalid || undefined" @input="onInput" v-bind="bound" :class="classes">
</template>
