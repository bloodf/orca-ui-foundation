<script setup lang="ts">
import { computed, useAttrs, useSlots } from 'vue';
import Glyph from './Glyph.vue';
import { cn } from './utils';

defineOptions({ inheritAttrs: false });
const props = withDefaults(defineProps<{
  label?: string;
  severity?: 'primary' | 'secondary' | 'success' | 'info' | 'warn' | 'danger' | 'help' | 'contrast';
  size?: 'small';
  variant?: 'text' | 'outlined' | 'link';
  text?: boolean; outlined?: boolean; link?: boolean; rounded?: boolean;
  loading?: boolean; disabled?: boolean; fluid?: boolean;
  type?: 'button' | 'submit' | 'reset';
  /** Another element instead of <button> ("a" with an href). */
  as?: string;
}>(), { type: 'button', as: 'button', disabled: undefined });
const attrs = useAttrs(), slots = useSlots();

// As in PrimeVue 5: `loading` disables only a button given no `disabled`; a given one decides alone. The `undefined` default
// keeps Vue from casting an omitted boolean to false.
const off = computed(() => (props.disabled === undefined ? props.loading : props.disabled));
const iconOnly = computed(() => !props.label && !!slots.icon && !slots.default);
const classes = computed(() => cn('oui-btn',
  props.severity && props.severity !== 'primary' && `oui-btn-${props.severity}`,
  props.variant && `oui-btn-${props.variant}`,
  { 'oui-btn-text': props.text, 'oui-btn-outlined': props.outlined, 'oui-btn-link': props.link, 'oui-btn-rounded': props.rounded,
    'oui-btn-sm': props.size === 'small', 'oui-btn-icon-only': iconOnly.value, 'oui-btn-loading': props.loading, 'oui-btn-fluid': props.fluid },
  attrs.class as never));
</script>

<template>
  <component :is="as" v-bind="attrs" :class="classes" :type="as === 'button' ? type : undefined" :disabled="off || undefined"
    :aria-label="(attrs['aria-label'] as string | undefined) ?? (label || undefined)">
    <slot>
      <Glyph v-if="loading" name="spinner" class="oui-btn-icon" />
      <slot v-else name="icon" class="oui-btn-icon" />
      <span v-if="label" class="oui-btn-label">{{ label }}</span>
    </slot>
  </component>
</template>

<style>
@layer theme, base, components, utilities;
@layer components {
  .oui-btn {
    --oui-btn-bg: var(--oui-primary); --oui-btn-fg: var(--oui-on-primary); --oui-btn-edge: var(--oui-primary);
    --oui-btn-bg-hover: var(--oui-primary-hover); --oui-btn-edge-hover: var(--oui-primary-hover); --oui-btn-bg-active: var(--oui-btn-bg-hover);
    display: inline-flex; align-items: center; justify-content: center; position: relative; overflow: hidden; gap: 6px;
    margin: 0; padding: 6px 12px; font: inherit; font-size: 13px; font-weight: normal; line-height: 18px; white-space: nowrap; text-decoration: none;
    color: var(--oui-btn-fg); background: var(--oui-btn-bg); border: 1px solid var(--oui-btn-edge); border-radius: 4px;
    cursor: pointer; user-select: none; -webkit-user-select: none;
    transition: background .12s, color .12s, border-color .12s, outline-color .12s, box-shadow .12s;
  }
  .oui-btn:not(:disabled):hover { background: var(--oui-btn-bg-hover); border-color: var(--oui-btn-edge-hover); }
  .oui-btn:not(:disabled):active { background: var(--oui-btn-bg-active); border-color: var(--oui-btn-edge-hover); }
  .oui-btn:disabled { opacity: .45; cursor: not-allowed; }
  .oui-btn-label { font-weight: 600; }
  .oui-btn-sm { padding: 3px 8px; font-size: 12px; }
  .oui-btn-icon-only { width: 32px; height: 32px; padding-inline: 0; gap: 0; }
  .oui-btn-icon-only.oui-btn-sm { width: 26px; height: 26px; }
  .oui-btn-rounded { border-radius: 2rem; }
  .oui-btn-rounded.oui-btn-icon-only { border-radius: 50%; }
  .oui-btn-fluid { width: 100%; }

  .oui-btn-danger { --oui-btn-bg: var(--oui-danger-solid); --oui-btn-fg: var(--oui-on-danger-solid); --oui-btn-edge: var(--oui-danger-solid);
    --oui-btn-bg-hover: var(--oui-danger-solid-hover); --oui-btn-edge-hover: var(--oui-danger-solid-hover); }
  /* The everyday button: OrcaSlicer's neutral grey, with an edge so an enabled one never reads as disabled. */
  .oui-btn-secondary { --oui-btn-bg: var(--oui-control); --oui-btn-fg: var(--oui-text); --oui-btn-edge: var(--oui-control-hover);
    --oui-btn-bg-hover: var(--oui-control-hover); --oui-btn-edge-hover: var(--oui-button-edge); }
  /* Status-coloured buttons are tinted, never solid. */
  .oui-btn-success { --oui-btn-tone: var(--oui-success); --oui-btn-tint: var(--oui-success-bg); }
  .oui-btn-info, .oui-btn-help, .oui-btn-contrast { --oui-btn-tone: var(--oui-info); --oui-btn-tint: var(--oui-info-bg); }
  .oui-btn-warn { --oui-btn-tone: var(--oui-warning); --oui-btn-tint: var(--oui-warning-bg); }
  .oui-btn-success, .oui-btn-info, .oui-btn-help, .oui-btn-contrast, .oui-btn-warn {
    --oui-btn-bg: var(--oui-btn-tint); --oui-btn-fg: var(--oui-btn-tone); --oui-btn-edge: color-mix(in srgb, var(--oui-btn-tone) 32%, transparent);
    --oui-btn-bg-hover: var(--oui-btn-tint); --oui-btn-edge-hover: var(--oui-btn-tone); }

  .oui-btn-outlined { --oui-btn-bg: transparent; --oui-btn-fg: var(--oui-primary-text); --oui-btn-edge: color-mix(in srgb, var(--oui-primary-text) 56%, transparent);
    --oui-btn-bg-hover: var(--oui-primary-soft); --oui-btn-edge-hover: var(--oui-btn-edge); }
  .oui-btn-outlined.oui-btn-danger { --oui-btn-fg: var(--oui-danger); --oui-btn-edge: color-mix(in srgb, var(--oui-danger) 56%, transparent); --oui-btn-bg-hover: var(--oui-danger-bg); }
  .oui-btn-outlined.oui-btn-secondary { --oui-btn-fg: var(--oui-text); --oui-btn-edge: var(--oui-control-border); --oui-btn-bg-hover: var(--oui-raised); }
  .oui-btn-outlined:is(.oui-btn-success, .oui-btn-info, .oui-btn-help, .oui-btn-contrast, .oui-btn-warn) {
    --oui-btn-fg: var(--oui-btn-tone); --oui-btn-edge: color-mix(in srgb, var(--oui-btn-tone) 56%, transparent); --oui-btn-bg-hover: var(--oui-btn-tint); }

  .oui-btn-text { --oui-btn-bg: transparent; --oui-btn-fg: var(--oui-primary-text); --oui-btn-edge: transparent;
    --oui-btn-bg-hover: var(--oui-primary-soft); --oui-btn-edge-hover: transparent; }
  .oui-btn-text.oui-btn-danger { --oui-btn-fg: var(--oui-danger); --oui-btn-bg-hover: var(--oui-danger-bg); }
  .oui-btn-text.oui-btn-secondary { --oui-btn-fg: var(--oui-text); --oui-btn-bg-hover: var(--oui-control); --oui-btn-bg-active: var(--oui-control-hover); }
  .oui-btn-text:is(.oui-btn-success, .oui-btn-info, .oui-btn-help, .oui-btn-contrast, .oui-btn-warn) { --oui-btn-fg: var(--oui-btn-tone); --oui-btn-bg-hover: var(--oui-btn-tint); }

  .oui-btn-link { --oui-btn-bg: transparent; --oui-btn-fg: var(--oui-primary); --oui-btn-edge: transparent; --oui-btn-bg-hover: transparent; --oui-btn-edge-hover: transparent; }
  .oui-btn-link:not(:disabled):hover .oui-btn-label { text-decoration: underline; }

  .oui-btn:focus-visible { outline: 2px solid var(--oui-primary-mark); outline-offset: 2px; }
}
</style>
