<script setup lang="ts">
import { computed, getCurrentInstance, ref, useAttrs } from 'vue';
import { SwitchRoot, SwitchThumb } from 'reka-ui';
import { cn, same } from './utils';

// A button with role="switch". With a model-value it is strictly controlled: a change the page does not take never shows.
defineOptions({ inheritAttrs: false });
const props = defineProps<{
  modelValue?: unknown; inputId?: string; disabled?: boolean; readonly?: boolean; invalid?: boolean; name?: string; trueValue?: unknown; falseValue?: unknown;
  /** Attributes for the switch element itself (`input`), as before. */
  pt?: { input?: Record<string, unknown> };
}>();
const emit = defineEmits<{ 'update:modelValue': [value: any]; change: [event: { value: unknown }] }>();
const attrs = useAttrs();

const vnodeProps = getCurrentInstance()!.vnode.props ?? {};
const controlled = 'modelValue' in vnodeProps || 'model-value' in vnodeProps;
const local = ref(props.modelValue);
const yes = computed(() => (props.trueValue === undefined ? true : props.trueValue));
const checked = computed(() => same(controlled ? props.modelValue : local.value, yes.value));
function onToggle(on: unknown): void {
  if (props.readonly) return;
  const value = on ? yes.value : props.falseValue === undefined ? false : props.falseValue;
  local.value = value;
  emit('update:modelValue', value);
  emit('change', { value });
}
const classes = computed(() => cn('oui-switch', { 'oui-invalid': props.invalid }, attrs.class as never));
</script>

<template>
  <SwitchRoot :id="inputId" v-bind="{ ...attrs, ...pt?.input }" :class="classes" :model-value="checked" :disabled="disabled" :name="name"
    :aria-invalid="invalid || undefined" :aria-readonly="readonly || undefined" @update:model-value="onToggle">
    <SwitchThumb class="oui-switch-thumb" />
  </SwitchRoot>
</template>

<style>
@layer theme, base, components, utilities;
@layer components {
  .oui-switch { display: inline-block; flex: none; position: relative; width: 32px; height: 18px; margin: 0; padding: 0; border: 1px solid transparent; border-radius: 30px;
    background: var(--oui-control-border); cursor: pointer; vertical-align: middle; transition: background .12s, color .12s, border-color .12s, outline-color .12s, box-shadow .12s; }
  .oui-switch:not(:disabled):hover { background: var(--oui-muted); }
  .oui-switch[data-state='checked'], .oui-switch[data-state='checked']:not(:disabled):hover { background: var(--oui-primary-mark); }
  .oui-switch-thumb { display: block; position: absolute; top: 2px; left: 2.25px; width: 12px; height: 12px; border-radius: 50%; background: var(--oui-surface);
    transition: background .12s, color .12s, left .2s, box-shadow .2s; }
  .oui-switch[data-state='checked'] > .oui-switch-thumb { left: 15.75px; background: var(--oui-on-primary); }
  .oui-switch.oui-invalid { border-color: var(--oui-danger); }
  .oui-switch:focus-visible { outline: 2px solid var(--oui-primary-mark); outline-offset: 2px; }
  .oui-switch:disabled { cursor: not-allowed; background: var(--oui-raised); }
  .oui-switch:disabled > .oui-switch-thumb { background: var(--oui-muted); }
  .orca-dark .oui-switch:disabled { background: var(--oui-ramp-600); }
  .orca-dark .oui-switch:disabled > .oui-switch-thumb { background: var(--oui-ramp-900); }
}
</style>
