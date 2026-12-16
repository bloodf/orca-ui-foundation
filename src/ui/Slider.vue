<script setup lang="ts">
// One handle on reka-ui's Slider; its value is a number, not a list.
import { computed, useAttrs } from 'vue';
import { SliderRange, SliderRoot, SliderThumb, SliderTrack } from 'reka-ui';
import { cn } from './utils';

defineOptions({ inheritAttrs: false });
const props = withDefaults(defineProps<{ modelValue?: number | null; min?: number; max?: number; step?: number; disabled?: boolean; ariaLabel?: string; ariaLabelledby?: string }>(),
  { min: 0, max: 100, step: 1 });
const emit = defineEmits<{ 'update:modelValue': [value: number]; change: [value: number]; slideend: [event: { value: number }] }>();
const attrs = useAttrs();
const values = computed(() => [Math.min(props.max, Math.max(props.min, Number(props.modelValue ?? props.min)))]);
function update(next: number[] | undefined): void {
  if (!next) return;
  emit('update:modelValue', next[0]);
  emit('change', next[0]);
}
const passed = computed(() => { const { class: _, ...rest } = attrs; return rest; });
</script>

<template>
  <SliderRoot v-bind="passed" :class="cn('oui-slider', disabled && 'oui-disabled', attrs.class as never)" :model-value="values" :min="min" :max="max" :step="step"
    :disabled="disabled" thumb-alignment="overflow" @update:model-value="update" @value-commit="(v: number[]) => emit('slideend', { value: v[0] })">
    <SliderTrack class="oui-slider-track"><SliderRange class="oui-slider-range" /></SliderTrack>
    <SliderThumb class="oui-slider-handle" :aria-label="ariaLabel" :aria-labelledby="ariaLabelledby" />
  </SliderRoot>
</template>

<style>
@layer theme, base, components, utilities;
@layer components {
  .oui-slider { display: flex; position: relative; align-items: center; height: 20px; touch-action: none; user-select: none; -webkit-user-select: none; }
  .oui-slider-track { position: relative; flex: 1 1 auto; height: 3px; border-radius: 6px; background: var(--oui-border); }
  .oui-slider-range { position: absolute; height: 100%; border-radius: 6px; background: var(--oui-primary); }
  .oui-slider-handle { display: block; position: relative; width: 20px; height: 20px; border-radius: 50%; background: var(--oui-border); cursor: grab; }
  .oui-slider-handle::before { content: ''; position: absolute; top: 2px; left: 2px; width: 16px; height: 16px; border-radius: 50%; background: var(--oui-surface);
    box-shadow: 0 .5px 0 rgb(0 0 0 / .08), 0 1px 1px rgb(0 0 0 / .14); }
  .oui-slider.oui-disabled { opacity: .45; }
  .oui-slider.oui-disabled .oui-slider-handle { cursor: default; }
}
</style>
