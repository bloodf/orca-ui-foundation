<script setup lang="ts">
import { nextTick, ref, watch } from 'vue';
import OuiIcon from './OuiIcon.vue';
import type { OuiIconData } from '../icons';

/*
 * A context menu: a short list of actions at the pointer (right-click), or under the element (the keyboard's menu key or
 * Shift+F10, passed as a keydown or a contextmenu event with no coordinates). One instance per component:
 *   <OuiMenu ref="menu" />   @contextmenu="menu.open($event, items)"
 * Focus starts on the first enabled item or the menu itself if all items are disabled. Arrows move, Enter picks,
 * Escape closes. Picking or Escape restores focus to the opener. The menu closes on focus moving to another element
 * or a pointer press outside. Losing focus to another window keeps it open.
 * Opened by a button's click (`@click="menu.isOpen ? menu.close(true) : menu.open($event, items)"`), a press on that button
 * does not close it first, so the click can: give the button `aria-haspopup="menu"` and `:aria-expanded="menu?.isOpen"`.
 * `label` names the menu for screen readers.
 * Its own few lines rather than a context-menu library.
 */
export interface OuiMenuItem { label: string; icon?: OuiIconData; danger?: boolean; disabled?: boolean; /** A line above this item. */ separator?: boolean; run: () => void;
  /** A test hook, set as data-menu on the item. */ id?: string }

defineProps<{ /** The menu's accessible name. */ label?: string }>();
const state = ref<{ x: number; y: number; items: OuiMenuItem[]; back: HTMLElement | null; /** Opened by a click on `back` (a menu button), not a right-click. */ button: boolean } | null>(null);
const el = ref<HTMLElement>();
/** Opens at the event; no items: nothing opens and the browser's own menu is left alone. */
function open(event: MouseEvent | KeyboardEvent, items: OuiMenuItem[]) {
  if (!items.length) return;
  event.preventDefault(); event.stopPropagation();
  const target = event.type === 'keydown' ? event.target : event.currentTarget;
  const at = target instanceof HTMLElement ? target : null; const r = at?.getBoundingClientRect();
  const { clientX, clientY } = 'clientX' in event ? event : { clientX: 0, clientY: 0 };
  const keyboard = !clientX && !clientY && r;
  const button = event.type === 'click';
  // A right-click opens at the pointer; the menu key under the element; a menu button's click under the button, at its left.
  const [x, y] = button && r ? [r.left, r.bottom + 4] : keyboard ? [r.left + 16, r.bottom] : [clientX, clientY];
  state.value = { x, y, items, back: at, button };
  nextTick(() => { position(); (el.value?.querySelector<HTMLElement>('button:not(:disabled)') ?? el.value)?.focus(); });
}
// Fixed, from wherever the containing block puts (0, 0). A dock can resize while the menu is open.
function position() {
  const m = el.value; if (!m || !state.value) return;
  // Size and place against the same viewport, excluding the document's scrollbars.
  const { clientWidth, clientHeight } = document.documentElement;
  m.style.setProperty('--oui-menu-width', `${clientWidth - 8}px`);
  m.style.maxHeight = `${clientHeight - 8}px`;
  m.style.transform = 'none'; const box = m.getBoundingClientRect();
  const x = Math.max(4, Math.min(state.value.x, clientWidth - box.width - 4)); const y = Math.max(4, Math.min(state.value.y, clientHeight - box.height - 4));
  m.style.transform = `translate(${x - box.left}px, ${y - box.top}px)`;
}
function close(refocus = false) { const back = state.value?.back; state.value = null; if (refocus) back?.focus(); }
// Focus goes back to the opener first, so an action that opens a dialog or a field takes it from there, and one that does not leaves it there.
function pick(item: OuiMenuItem) {
  if (item.disabled || !state.value?.items.includes(item)) return;
  close(true); item.run();
}
function onKey(event: KeyboardEvent) {
  if (event.key === 'Escape' || event.key === 'Tab') { event.preventDefault(); event.stopPropagation(); close(true); return; }
  if (event.target === el.value && (event.key === 'Enter' || event.key === ' ')) { event.preventDefault(); event.stopPropagation(); return; }
  if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp' && event.key !== 'Home' && event.key !== 'End') return;
  event.preventDefault();
  const items = [...(el.value?.querySelectorAll<HTMLElement>('button:not(:disabled)') ?? [])]; const at = items.indexOf(document.activeElement as HTMLElement);
  if (!items.length) return;
  const next = event.key === 'Home' ? 0 : event.key === 'End' ? items.length - 1 : (at + (event.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length;
  items[next]?.focus();
}
function onOut(event: FocusEvent) { const to = event.relatedTarget; if (to instanceof Node && !el.value?.contains(to)) close(); }
function onOutside(event: PointerEvent) {
  const target = event.target instanceof Node ? event.target : null;
  if (!state.value || (target && el.value?.contains(target))) return;
  if (state.value.button && target && state.value.back?.contains(target)) {
    // Keep focus in the menu until the button's click can toggle it. An earlier focusout would reopen it.
    if (event.button === 0) event.preventDefault();
    return;
  }
  close();
}
watch(state, (on, _, cleanup) => {
  if (!on) return;
  // Placed on the next frame: resizing the menu inside the observer's callback can loop another ResizeObserver.
  let frame = 0;
  const viewport = new ResizeObserver(() => { cancelAnimationFrame(frame); frame = requestAnimationFrame(position); });
  viewport.observe(document.documentElement);   // a scrollbar can appear without a window resize
  window.addEventListener('pointerdown', onOutside, true);
  window.addEventListener('resize', position);
  cleanup(() => {
    viewport.disconnect();
    cancelAnimationFrame(frame);
    window.removeEventListener('pointerdown', onOutside, true);
    window.removeEventListener('resize', position);
  });
});
defineExpose({ open, close, contains: (node: Node | null) => !!node && !!el.value?.contains(node), get isOpen() { return !!state.value; } });
</script>
<template>
  <div v-if="state" ref="el" class="oui-menu" role="menu" tabindex="-1" :aria-label="label" @keydown="onKey" @focusout="onOut" @contextmenu.prevent>
    <template v-for="(item, i) in state.items" :key="i"><hr v-if="item.separator && i" class="oui-menu-sep" role="separator">
      <button type="button" role="menuitem" class="oui-menu-item" :data-danger="item.danger || undefined" :data-menu="item.id" :disabled="item.disabled"
        @mousedown.prevent @click="pick(item)"><OuiIcon v-if="item.icon" :icon="item.icon" :size="16" />{{ item.label }}</button></template>
  </div>
</template>
<style>
/* Scoped by role: src/ui/Menu.vue uses .oui-menu and .oui-menu-item too, on a box without role="menu" and on <li>s.
   Above a modal Dialog's mask (1101), and clickable while its scroll lock holds <body> at pointer-events: none. */
.oui-menu[role="menu"] { position: fixed; top: 0; left: 0; z-index: 1102; pointer-events: auto; box-sizing: border-box; padding: 4px; border-radius: var(--oui-radius); background: var(--oui-raised);
  min-width: min(176px, var(--oui-menu-width)); max-width: var(--oui-menu-width); overflow: auto; overscroll-behavior: contain;
  box-shadow: inset 0 0 0 1px var(--oui-border), var(--oui-shadow-overlay); }
.oui-menu[role="menu"] > .oui-menu-item { display: flex; align-items: center; gap: var(--oui-s2); width: 100%; min-height: 30px; padding: 4px 8px; border: 0; border-radius: var(--oui-radius-sm);
  font: inherit; color: var(--oui-text); background: none; cursor: pointer; text-align: start; white-space: normal; overflow-wrap: anywhere; }
.oui-menu[role="menu"] > .oui-menu-item > .oui-icon { flex: none; color: var(--oui-muted); }
.oui-menu[role="menu"] > .oui-menu-item:hover, .oui-menu[role="menu"] > .oui-menu-item:focus-visible { background: var(--oui-control); }
.oui-menu[role="menu"] > .oui-menu-item:hover > .oui-icon, .oui-menu[role="menu"] > .oui-menu-item:focus-visible > .oui-icon { color: var(--oui-text); }
.oui-menu[role="menu"] > .oui-menu-item:disabled { opacity: .45; cursor: not-allowed; }
.oui-menu[role="menu"] > .oui-menu-item[data-danger], .oui-menu[role="menu"] > .oui-menu-item[data-danger] > .oui-icon { color: var(--oui-danger); }
.oui-menu[role="menu"] > .oui-menu-sep { height: 1px; margin: 4px 2px; border: 0; background: var(--oui-border); }
</style>
