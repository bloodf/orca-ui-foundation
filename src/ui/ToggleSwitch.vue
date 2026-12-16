<script setup lang="ts">
import { computed, getCurrentInstance, nextTick, onMounted, ref, useAttrs, watch } from 'vue';
import { cn, same } from './utils';

// The browser's own checkbox with role="switch", transparent over the drawn track, as in 5.x: Space, <label for>, forms,
// .checked and aria-checked behave natively, and the state shown is always the model's. class and style go to the track,
// every other attribute to the input.
defineOptions({ inheritAttrs: false });
const props = defineProps<{
  modelValue?: unknown; inputId?: string; disabled?: boolean; readonly?: boolean; invalid?: boolean; name?: string; trueValue?: unknown; falseValue?: unknown;
  /** Attributes for the switch element itself (`input`), as before. */
  pt?: { input?: Record<string, unknown> };
}>();
const emit = defineEmits<{ 'update:modelValue': [value: any]; change: [event: { value: unknown }] }>();
const attrs = useAttrs();
const input = ref<HTMLInputElement | null>(null);

const vnodeProps = getCurrentInstance()!.vnode.props ?? {};
const controlled = 'modelValue' in vnodeProps || 'model-value' in vnodeProps;
const local = ref(props.modelValue);
const yes = computed(() => (props.trueValue === undefined ? true : props.trueValue));
const checked = computed(() => same(controlled ? props.modelValue : local.value, yes.value));
const sync = () => { if (input.value) input.value.checked = checked.value; };
async function onChange(): Promise<void> {
  if (!props.readonly) {
    const value = checked.value ? (props.falseValue === undefined ? false : props.falseValue) : yes.value;
    local.value = value;
    emit('update:modelValue', value);
    emit('change', { value });
  }
  await nextTick();   // a page that kept its value keeps the switch as it was
  sync();
}
watch(checked, sync, { flush: 'post' });
onMounted(sync);

const inputAttrs = computed(() => Object.fromEntries(Object.entries(attrs).filter(([k]) => k !== 'class' && k !== 'style')));
const classes = computed(() => cn('oui-switch', { 'oui-invalid': props.invalid }, attrs.class as never));
</script>

<template>
  <span :class="classes" :style="attrs.style as never" :data-state="checked ? 'checked' : 'unchecked'" :data-disabled="disabled || undefined">
    <input :id="inputId" v-bind="{ ...inputAttrs, ...pt?.input }" ref="input" type="checkbox" role="switch" class="oui-switch-input" :name="name" :checked="checked" :disabled="disabled"
      :data-state="checked ? 'checked' : 'unchecked'" :aria-checked="checked" :aria-invalid="invalid || undefined" :aria-readonly="readonly || undefined" @change="onChange">
    <span class="oui-switch-thumb" aria-hidden="true" />
  </span>
</template>

<style>
@layer theme, base, components, utilities;
@layer components {
  .oui-switch { display: inline-block; flex: none; position: relative; width: 32px; height: 18px; margin: 0; padding: 0; border: 1px solid transparent; border-radius: 30px;
    background: var(--oui-control-border); vertical-align: middle; transition: background .12s, color .12s, border-color .12s, outline-color .12s, box-shadow .12s; }
  .oui-switch-input { position: absolute; top: -1px; left: -1px; width: 32px; height: 18px; margin: 0; padding: 0; opacity: 0; z-index: 1; border-radius: 30px; cursor: pointer; appearance: none; -webkit-appearance: none; }
  .oui-switch:not([data-disabled]):hover { background: var(--oui-muted); }
  .oui-switch[data-state='checked'], .oui-switch[data-state='checked']:not([data-disabled]):hover { background: var(--oui-primary-mark); }
  .oui-switch-thumb { display: block; position: absolute; top: 2px; left: 2.25px; width: 12px; height: 12px; border-radius: 50%; background: var(--oui-surface);
    transition: background .12s, color .12s, left .2s, box-shadow .2s; }
  .oui-switch[data-state='checked'] > .oui-switch-thumb { left: 15.75px; background: var(--oui-on-primary); }
  .oui-switch.oui-invalid { border-color: var(--oui-danger); }
  .oui-switch:has(> .oui-switch-input:focus-visible) { outline: 2px solid var(--oui-primary-mark); outline-offset: 2px; }
  .oui-switch[data-disabled] { background: var(--oui-raised); }
  .oui-switch-input:disabled { cursor: not-allowed; }
  .oui-switch[data-disabled] > .oui-switch-thumb { background: var(--oui-muted); }
  .orca-dark .oui-switch[data-disabled] { background: var(--oui-ramp-600); }
  .orca-dark .oui-switch[data-disabled] > .oui-switch-thumb { background: var(--oui-ramp-900); }
}
</style>
