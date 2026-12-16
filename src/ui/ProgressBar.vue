<script setup lang="ts">
import { computed } from 'vue';
import { ProgressIndicator, ProgressRoot } from 'reka-ui';

const props = withDefaults(defineProps<{ value?: number | null; mode?: 'determinate' | 'indeterminate'; showValue?: boolean }>(), { mode: 'determinate', showValue: true });
const indeterminate = computed(() => props.mode === 'indeterminate');
const value = computed(() => Math.min(100, Math.max(0, Number(props.value) || 0)));
</script>

<template>
  <ProgressRoot :class="['oui-progressbar', { 'oui-progressbar-indeterminate': indeterminate }]" :model-value="indeterminate ? null : value" :max="100"
    aria-valuemin="0" :aria-valuenow="indeterminate ? undefined : value" aria-valuemax="100" aria-label="">
    <ProgressIndicator class="oui-progressbar-value" :style="indeterminate ? undefined : { width: value + '%' }">
      <div v-if="!indeterminate && showValue && value" class="oui-progressbar-label"><slot>{{ value }}%</slot></div>
    </ProgressIndicator>
  </ProgressRoot>
</template>

<style>
@layer theme, base, components, utilities;
@layer components {
  .oui-progressbar { position: relative; height: 8px; overflow: hidden; border-radius: 4px; background: var(--oui-border); }
  .oui-progressbar-value { display: flex; align-items: center; justify-content: center; height: 100%; width: 0; overflow: hidden; border-radius: 4px;
    background: var(--oui-primary-mark); transition: width 1s ease-in-out; }
  .oui-progressbar-label { color: var(--oui-surface); font-size: .75rem; font-weight: 600; white-space: nowrap; }
  .oui-progressbar-indeterminate .oui-progressbar-value { position: static; width: auto; background: none; }
  .oui-progressbar-indeterminate .oui-progressbar-value::before, .oui-progressbar-indeterminate .oui-progressbar-value::after {
    content: ''; position: absolute; top: 0; bottom: 0; border-radius: 4px; background: var(--oui-primary-mark); }
  .oui-progressbar-indeterminate .oui-progressbar-value::before { animation: oui-progress-long 2.1s cubic-bezier(.65, .815, .735, .395) infinite; }
  .oui-progressbar-indeterminate .oui-progressbar-value::after { animation: oui-progress-short 2.1s cubic-bezier(.165, .84, .44, 1) 1.15s infinite both; }
}
@keyframes oui-progress-long { 0% { left: -35%; right: 100%; } 60% { left: 100%; right: -90%; } 100% { left: 100%; right: -90%; } }
@keyframes oui-progress-short { 0% { left: -200%; right: 100%; } 60% { left: 107%; right: -8%; } 100% { left: 107%; right: -8%; } }
</style>
