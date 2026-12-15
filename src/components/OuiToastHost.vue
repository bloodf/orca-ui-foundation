<script setup lang="ts">
import { watch } from 'vue';
import OuiIcon from './OuiIcon.vue';
import { ouiText } from './locale';
import { check, error, info, warning, x as close } from '../icons';
import { dismissToast, pauseToast, resumeToast, toastList, type OuiToastTone } from './toast';
import type { OuiTone } from './tones';

/*
 * Where toasts appear: bottom-right, stacked, newest at the bottom. Mount once, at the end of the app's root. Errors are
 * role="alert", the rest role="status". Closing a focused toast returns focus to where it came from.
 *
 * Bottom-right is where a page has no primary actions: forms, slot cards and lists start at the left, and a settings
 * page's save bar lifts the stack above itself (--oui-toast-bottom). Up to 5.13 the stack was bottom-left, over the
 * first column's buttons. `position` moves it for a page whose own layout needs another corner; the same in every tab of
 * a plugin, please.
 */
const props = defineProps<{ /** Accessible name of each close button. */ closeLabel?: string; /** Accessible name of the region. */ label?: string;
  /** The corner of the window the stack sits in (default `bottom-right`). */ position?: 'bottom-right' | 'bottom-left' | 'top-right' }>();
const TONE: Record<OuiToastTone, OuiTone> = { info: 'info', success: 'success', warn: 'warn', error: 'danger' };
const ICON = { info, success: check, warn: warning, error };

const cameFrom = new Map<number, HTMLElement>();
function onFocusIn(id: number, event: FocusEvent) {
  pauseToast(id);
  const from = event.relatedTarget;
  if (from instanceof HTMLElement && !(event.currentTarget as HTMLElement).contains(from)) cameFrom.set(id, from);
}
function onLeave(id: number, event: Event) {
  const card = event.currentTarget as HTMLElement;
  queueMicrotask(() => { if (!card.matches(':hover') && !card.contains(document.activeElement)) resumeToast(id); });
}
function run(id: number, action: () => void) { try { action(); } finally { dismissToast(id); } }
// The moment a toast that holds focus is closed (its X, its action, code, or the stack making room), focus goes back to
// where it came from: synchronously, while the card is still in the page, not after its leave animation.
watch(() => toastList.list.map(t => t.id), (ids) => {
  const focused = document.activeElement instanceof HTMLElement ? document.activeElement.closest<HTMLElement>('[data-toast-id]') : null;
  const id = Number(focused?.dataset.toastId);
  if (focused && !ids.includes(id)) {
    const back = cameFrom.get(id);
    const target = back?.isConnected ? back : document.querySelector<HTMLElement>('main, #app');
    if (target && !target.hasAttribute('tabindex') && !target.matches('a[href], button, input, select, textarea')) target.setAttribute('tabindex', '-1');
    target?.focus({ preventScroll: true });
  }
  for (const key of cameFrom.keys()) if (!ids.includes(key)) cameFrom.delete(key);
}, { flush: 'sync' });
</script>
<template>
  <section class="oui-toasts" :data-position="props.position ?? 'bottom-right'" :aria-label="props.label ?? ouiText().common.notifications">
    <TransitionGroup name="oui-toast">
      <div v-for="t in toastList.list" :key="t.id" class="oui-toast" :class="{ 'oui-toast-compact': t.action && toastList.list.length >= 3 }"
        :data-toast-id="t.id" :data-tone="TONE[t.tone]" :data-toast-tone="t.tone"
        :role="t.tone === 'error' ? 'alert' : 'status'" :aria-live="t.tone === 'error' ? 'assertive' : 'polite'" aria-atomic="true"
        @mouseenter="pauseToast(t.id)" @mouseleave="onLeave(t.id, $event)" @focusin="onFocusIn(t.id, $event)" @focusout="onLeave(t.id, $event)">
        <OuiIcon :icon="ICON[t.tone]" :size="14" tile :tone="TONE[t.tone]" />
        <p class="oui-toast-text"><strong>{{ t.title }}</strong><span v-if="t.body" class="oui-toast-body">{{ ' ' + t.body }}</span></p>
        <button v-if="t.action" type="button" class="oui-toast-action" @click="run(t.id, t.action.run)">{{ t.action.label }}</button>
        <button type="button" class="oui-toast-close" :aria-label="props.closeLabel ?? ouiText().common.close" :title="props.closeLabel ?? ouiText().common.close" @click="dismissToast(t.id)">
          <OuiIcon :icon="close" :size="14" />
        </button>
      </div>
    </TransitionGroup>
  </section>
</template>
<style>
/* Bottom-right by default, over the page; the stack keeps a gutter on the narrow dock. A page with its own bar along the
   bottom edge lifts the stack above it with --oui-toast-bottom; at the top it starts under the app bar (--oui-toast-top). */
.oui-toasts { position: fixed; right: 16px; bottom: var(--oui-toast-bottom, 16px); z-index: 1100; display: flex; flex-direction: column; gap: var(--oui-s2);
  width: min(380px, calc(100% - 32px)); max-height: calc(100% - var(--oui-toast-bottom, 16px) - 16px); pointer-events: none; }
.oui-toasts[data-position='bottom-left'] { right: auto; left: 16px; }
.oui-toasts[data-position='top-right'] { bottom: auto; top: var(--oui-toast-top, 56px); max-height: calc(100% - var(--oui-toast-top, 56px) - 16px); }
/* A common flex basis shares space evenly between tall cards. Short ones stop at their natural height.
   Let the message scroll within its row so both controls stay in view. */
.oui-toast { pointer-events: auto; flex-basis: 100vh; max-height: max-content; min-height: 44px; overflow-y: auto; scroll-padding-block: var(--oui-s1);
  display: grid; grid-auto-flow: column; grid-template-columns: auto minmax(0, 1fr); align-items: start; gap: var(--oui-s2); padding: 8px 6px 8px 10px; border-radius: var(--oui-radius-lg);
  color: var(--oui-text); background: var(--oui-surface); box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--oui-tone) 50%, transparent), inset 3px 0 0 var(--oui-tone), var(--oui-shadow-overlay); }
.oui-toast > .oui-icon { margin-top: 1px; }
.oui-toast-text { max-height: 100%; overflow-y: auto; padding-top: 2px; overflow-wrap: anywhere; }
.oui-toast-text:focus-visible { outline: 2px solid var(--oui-primary-mark); outline-offset: 2px; }
.oui-toast-text > strong { font-weight: 700; }
.oui-toast-action, .oui-toast-close { display: inline-grid; place-items: center; min-height: 28px; border: 0; border-radius: var(--oui-radius); background: none; cursor: pointer; }
.oui-toast-action { max-width: 144px; overflow-wrap: anywhere; padding: 0 8px; font-weight: 650; color: var(--oui-primary-text); }
@media (max-width: 420px) {
  .oui-toast-action { grid-row: 2; grid-column: 1 / 4; justify-self: end; max-width: 100%; }
}
.oui-toast-close { width: 28px; color: var(--oui-muted); }
.oui-toast-action:hover, .oui-toast-close:hover { color: var(--oui-text); background: var(--oui-raised); }
/* Four full two-row cards and their gaps need 344px above the footer. In a short dock put
   Close beside both rows and leave at least one line of scrollable text above the action. */
@media (max-width: 420px) and (max-height: 440px) {
  .oui-toasts { gap: var(--oui-s1); }
  .oui-toast-compact { grid-template-rows: minmax(20px, 1fr) auto; gap: 2px var(--oui-s1); padding-block: 3px 4px; }
  .oui-toast-compact > .oui-tile { max-width: 20px; max-height: 20px; }
  .oui-toast-compact .oui-toast-action { grid-column: 1 / 3; min-height: 24px; padding-inline: var(--oui-s1); font-size: var(--oui-text-sm); }
  .oui-toast-compact .oui-toast-close { grid-area: 1 / 3 / 3; align-self: center; }
  .oui-toast-compact :is(.oui-toast-text, .oui-toast-action):focus-visible { outline-offset: 0; }
}
/* A 280px dock at 200% can leave just 7px between the tile and Close, before a scrollbar.
   Put them above the message so the text and optional action each get the full row. */
@media (max-width: 220px) {
  .oui-toast { grid-template-columns: minmax(0, 1fr) auto; grid-template-rows: auto minmax(20px, 1fr);
    gap: 2px var(--oui-s1); padding: 4px 4px 4px 6px; }
  .oui-toast .oui-toast-close { grid-area: 1 / 2; }
  .oui-toast-text { grid-area: 2 / 1 / 3 / -1; }
  .oui-toast .oui-toast-action { grid-area: 3 / 1 / 4 / -1; justify-self: stretch; padding: 1px 0; font-size: var(--oui-text-sm); line-height: 1.2; }
  .oui-toast :focus-visible { outline-offset: 0; }
  /* Keep a readable line and up to four lines of action text. A taller stack scrolls above the footer. */
  .oui-toasts:has(> .oui-toast + .oui-toast) { overflow-y: auto; pointer-events: auto; }
  .oui-toast:not(:only-child) { min-height: 60px; }
  .oui-toast:not(:only-child):has(> .oui-toast-action) { min-height: 114px; padding-block: 2px; row-gap: 1px; }
}
.oui-toast-enter-active, .oui-toast-leave-active { transition: opacity var(--oui-base) var(--oui-ease), transform var(--oui-base) var(--oui-ease); }
.oui-toast-enter-from, .oui-toast-leave-to { opacity: 0; transform: translateX(12px); }
.oui-toasts[data-position='bottom-left'] :is(.oui-toast-enter-from, .oui-toast-leave-to) { transform: translateX(-12px); }
.oui-toast-leave-active { position: absolute; width: 100%; }
.oui-toast-move { transition: transform var(--oui-base) var(--oui-ease); }
@media (prefers-reduced-motion: reduce) { .oui-toast-enter-active, .oui-toast-leave-active, .oui-toast-move { transition: none; }
  .oui-toasts[data-position] :is(.oui-toast-enter-from, .oui-toast-leave-to) { transform: none; } }
</style>
