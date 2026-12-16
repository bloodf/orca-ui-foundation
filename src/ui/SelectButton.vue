<script setup lang="ts">
import { computed, useAttrs } from 'vue';
import { ToggleGroupItem, ToggleGroupRoot } from 'reka-ui';
import { cn, resolve, same } from './utils';

defineOptions({ inheritAttrs: false });
const props = withDefaults(defineProps<{
  modelValue?: any; options?: any[]; optionLabel?: string | ((o: any) => unknown); optionValue?: string | ((o: any) => unknown);
  optionDisabled?: string | ((o: any) => unknown); multiple?: boolean; allowEmpty?: boolean; disabled?: boolean; invalid?: boolean; size?: 'small'; fluid?: boolean;
}>(), { allowEmpty: true, options: () => [] });
const emit = defineEmits<{ 'update:modelValue': [value: any]; change: [event: { value: any }] }>();
const attrs = useAttrs();

const items = computed(() => props.options.map((option, index) => ({ option, index,
  value: resolve(option, props.optionValue) as any, label: resolve(option, props.optionLabel) as any,
  disabled: props.optionDisabled !== undefined && !!resolve(option, props.optionDisabled, false) })));
const pressed = computed(() => items.value.map(i => (props.multiple
  ? Array.isArray(props.modelValue) && props.modelValue.some((v: unknown) => same(v, i.value))
  : same(props.modelValue, i.value))));

function press(i: number): void {
  const { value } = items.value[i];
  let next: unknown;
  if (props.multiple) {
    const list: unknown[] = Array.isArray(props.modelValue) ? props.modelValue : [];
    next = pressed.value[i] ? list.filter(v => !same(v, value)) : [...list, value];
    if (!props.allowEmpty && !(next as unknown[]).length) return;
  } else {
    if (pressed.value[i] && !props.allowEmpty) return;
    next = pressed.value[i] ? null : value;
  }
  emit('update:modelValue', next);
  emit('change', { value: next });
}
// The group only draws: which item is pressed comes from the model, by position, so any option value works.
const group = computed(() => pressed.value.flatMap((on, i) => (on ? [String(i)] : [])));
const classes = computed(() => cn('oui-selectbutton', { 'oui-selectbutton-sm': props.size === 'small', 'oui-selectbutton-fluid': props.fluid, 'oui-invalid': props.invalid }, attrs.class as never));
</script>

<template>
  <ToggleGroupRoot v-bind="attrs" :class="classes" type="multiple" :model-value="group" :rovingFocus="false" :disabled="disabled" :aria-invalid="invalid || undefined">
    <ToggleGroupItem v-for="(item, i) in items" :key="i" :value="String(i)" :disabled="disabled || item.disabled" class="oui-toggle" @click="press(i)">
      <span class="oui-toggle-content">
        <slot name="option" :option="item.option" :index="item.index"><span class="oui-toggle-label">{{ item.label }}</span></slot>
      </span>
    </ToggleGroupItem>
  </ToggleGroupRoot>
</template>

<style>
@layer theme, base, components, utilities;
@layer components {
  .oui-selectbutton { display: inline-flex; border-radius: 4px; vertical-align: bottom; user-select: none; -webkit-user-select: none; }
  .oui-selectbutton.oui-invalid { outline: 1px solid var(--oui-danger); }
  .oui-toggle { display: flex; position: relative; overflow: hidden; margin: 0; padding: 2px; font: inherit; font-weight: 600; text-align: center; color: var(--oui-muted);
    background: var(--oui-inset); border: 1px solid var(--oui-border); border-inline-start-width: 0; border-radius: 0; cursor: pointer;
    transition: background .12s, color .12s, border-color .12s, outline-color .12s, box-shadow .12s; }
  .oui-toggle:first-child { border-inline-start-width: 1px; border-start-start-radius: 4px; border-end-start-radius: 4px; }
  .oui-toggle:last-child { border-start-end-radius: 4px; border-end-end-radius: 4px; }
  .oui-toggle-content { display: flex; flex: 1 1 auto; align-items: center; justify-content: center; gap: 6.5px; padding: 3px 10px; border-radius: 3px; }
  .oui-toggle-label { position: relative; }
  .oui-toggle:not(:disabled):hover { color: var(--oui-text); }
  .oui-toggle[data-state='on'], .oui-toggle[data-state='on']:not(:disabled):hover { color: var(--oui-on-primary); }
  .oui-toggle[data-state='on'] > .oui-toggle-content { background: var(--oui-primary); }
  .oui-toggle:focus-visible { outline: 2px solid var(--oui-primary-mark); outline-offset: 2px; z-index: 1; }
  .oui-toggle:disabled { cursor: default; background: var(--oui-raised); border-color: var(--oui-raised); }
  /* A disabled group still shows which option is chosen. */
  .oui-toggle[data-state='on']:disabled { color: var(--oui-on-primary); }
  .oui-selectbutton-sm > .oui-toggle { font-size: 12px; padding: 3.25px; }
  .oui-selectbutton-sm .oui-toggle-content { padding: 3.25px 9.75px; }
  .oui-selectbutton-fluid { display: flex; }
  .oui-selectbutton-fluid > .oui-toggle { flex: 1 1 0; }
}
</style>
