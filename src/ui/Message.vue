<script setup lang="ts">
import { computed, ref } from 'vue';
import Glyph from './Glyph.vue';
import { uiLocale } from '../uiLocale';

const props = withDefaults(defineProps<{ severity?: 'success' | 'info' | 'warn' | 'error' | 'secondary' | 'contrast'; closable?: boolean; size?: 'small' }>(), { severity: 'info' });
const emit = defineEmits<{ close: [event: Event] }>();
const visible = ref(true);
// Only an error or a warning interrupts (and flags an OuiSettingsPages page); the rest is announced politely.
const urgent = computed(() => props.severity === 'error' || props.severity === 'warn');
function close(event: Event): void {
  visible.value = false;
  emit('close', event);
}
</script>

<template>
  <div v-if="visible" :class="['oui-message', `oui-message-${props.severity}`, { 'oui-message-sm': size === 'small' }]" :role="urgent ? 'alert' : 'status'" :aria-live="urgent ? 'assertive' : 'polite'" aria-atomic="true">
    <div class="oui-message-content">
      <slot name="icon" />
      <div class="oui-message-text"><slot /></div>
      <button v-if="closable" type="button" class="oui-message-close" :aria-label="uiLocale().aria.close" @click="close">
        <slot name="closeicon"><Glyph name="times" :size="13" /></slot>
      </button>
    </div>
  </div>
</template>

<style>
@layer theme, base, components, utilities;
@layer components {
  .oui-message { --oui-msg-fg: var(--oui-info); --oui-msg-bg: var(--oui-info-bg); border-radius: 4px; outline: 1px solid color-mix(in srgb, var(--oui-msg-fg) 32%, transparent);
    background: var(--oui-msg-bg); color: var(--oui-text); }
  .oui-message-success { --oui-msg-fg: var(--oui-success); --oui-msg-bg: var(--oui-success-bg); }
  .oui-message-warn { --oui-msg-fg: var(--oui-warning); --oui-msg-bg: var(--oui-warning-bg); }
  .oui-message-error { --oui-msg-fg: var(--oui-danger); --oui-msg-bg: var(--oui-danger-bg); }
  .oui-message-secondary, .oui-message-contrast { --oui-msg-fg: var(--oui-muted); --oui-msg-bg: var(--oui-raised); }
  .oui-message-content { display: flex; align-items: center; gap: 8px; padding: 6px 10px; }
  .oui-message-text { min-width: 0; font-weight: 500; }
  .oui-message-sm { font-size: .875rem; }
  .oui-message-sm .oui-message-content { padding: 4.875px 8.125px; }
  .oui-message-close { display: flex; flex: none; align-items: center; justify-content: center; width: 22.8px; height: 22.8px; margin-inline-start: auto; padding: 0;
    border: 0; border-radius: 50%; background: transparent; color: inherit; cursor: pointer; transition: background var(--oui-transition); }
  .oui-message-close:hover { background: color-mix(in srgb, var(--oui-msg-fg) 16%, transparent); }
}
</style>
