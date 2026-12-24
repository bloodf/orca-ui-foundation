<script setup lang="ts">
// A password field with an optional eye to read what was typed.
import { computed, ref, useAttrs } from 'vue';
import InputText from './InputText.vue';
import Glyph from './Glyph.vue';
import { cn } from './utils';
import { uiLocale } from '../uiLocale';

defineOptions({ inheritAttrs: false });
const props = defineProps<{
  modelValue?: string | null; toggleMask?: boolean; feedback?: boolean; inputId?: string; inputProps?: Record<string, unknown>; inputClass?: unknown; inputStyle?: unknown;
  placeholder?: string; disabled?: boolean; invalid?: boolean; fluid?: boolean; size?: 'small';
}>();
const emit = defineEmits<{ 'update:modelValue': [value: string] }>();
const attrs = useAttrs();
const shown = ref(false);
const input = ref<InstanceType<typeof InputText> | null>(null);
const classes = computed(() => cn('oui-password', { 'oui-password-fluid': props.fluid, 'oui-password-toggle': props.toggleMask, 'oui-disabled': props.disabled }, attrs.class as never));
const passed = computed(() => { const { class: _, ...rest } = attrs; return rest; });
defineExpose({ focus: () => (input.value?.$el as HTMLElement | undefined)?.focus() });
</script>

<template>
  <div v-bind="passed" :class="classes">
    <InputText ref="input" :id="inputId" :type="shown ? 'text' : 'password'" :model-value="modelValue ?? ''" :class="inputClass as never" :style="inputStyle as never"
      :placeholder="placeholder" :disabled="disabled" :invalid="invalid" :fluid="fluid" :size="size" v-bind="inputProps"
      @update:model-value="(v: any) => emit('update:modelValue', String(v ?? ''))" />
    <button v-if="toggleMask" type="button" class="oui-password-eye" :aria-label="shown ? uiLocale().aria.hidePassword : uiLocale().aria.showPassword" :disabled="disabled"
      :data-shown="shown || undefined" @click="shown = !shown">
      <slot :name="shown ? 'maskicon' : 'unmaskicon'"><Glyph :name="shown ? 'eyeOff' : 'eye'" /></slot>
    </button>
  </div>
</template>

<style>
@layer theme, base, components, utilities;
@layer components {
  .oui-password { display: inline-flex; position: relative; }
  .oui-password-fluid { display: flex; }
  .oui-password-fluid > .oui-input { flex: 1 1 auto; width: 100%; }
  .oui-password-toggle > .oui-input { padding-inline-end: 34px; }
  .oui-password-eye { position: absolute; top: 50%; right: 10px; display: flex; margin-top: -7px; padding: 0; border: 0; background: transparent;
    color: var(--oui-muted); cursor: pointer; }
}
</style>
