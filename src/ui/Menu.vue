<script setup lang="ts">
/*
 * A popup menu: ref.toggle($event) opens it under the control. Arrows, Home, End and type-ahead move, Enter or Space
 * runs the item, Escape and Tab close it; focus goes back to the opener before the item's command runs.
 */
import { computed, nextTick, ref, shallowRef, useAttrs, useId } from 'vue';
import { PopoverAnchor, PopoverContent, PopoverPortal, PopoverRoot } from 'reka-ui';
import { cn } from './utils';
import './overlay.css';

export interface MenuItem {
  label?: string | (() => string); icon?: string; command?: (event: { originalEvent: Event; item: MenuItem }) => void; url?: string; target?: string;
  disabled?: boolean | (() => boolean); visible?: boolean | (() => boolean); separator?: boolean; items?: MenuItem[]; key?: string; class?: string; style?: unknown;
  [extra: string]: unknown;
}

defineOptions({ inheritAttrs: false });
const props = withDefaults(defineProps<{ model?: MenuItem[]; popup?: boolean; id?: string; ariaLabel?: string; ariaLabelledby?: string }>(), { model: () => [], popup: true });
const emit = defineEmits<{ show: []; hide: []; focus: [event: Event]; blur: [event: Event] }>();
const attrs = useAttrs();
const uid = useId();
const listId = computed(() => `${props.id ?? uid}-list`);

const read = <T,>(v: T | (() => T) | undefined) => (typeof v === 'function' ? (v as () => T)() : v);
const shown = (item: MenuItem) => read(item.visible) !== false;
interface Entry { kind: 'item' | 'separator' | 'label'; item: MenuItem; id: string }
const entries = computed<Entry[]>(() => {
  const out: Entry[] = [];
  props.model.filter(shown).forEach((item, i) => {
    const id = `${listId.value}_${i}`;
    if (item.separator) out.push({ kind: 'separator', item, id });
    else if (item.items) {
      out.push({ kind: 'label', item, id });
      item.items.filter(shown).forEach((sub, j) => out.push({ kind: sub.separator ? 'separator' : 'item', item: sub, id: `${id}_${j}` }));
    } else out.push({ kind: 'item', item, id });
  });
  return out;
});
const choosable = computed(() => entries.value.filter(e => e.kind === 'item' && !read(e.item.disabled)));

const open = ref(false);
const anchor = shallowRef<HTMLElement | null>(null);
const focused = ref<string>();
const list = ref<HTMLElement | null>(null);

function show(event?: Event, target?: HTMLElement): void {
  anchor.value = target ?? (event?.currentTarget as HTMLElement | null) ?? (event?.target as HTMLElement | null) ?? anchor.value;
  if (open.value) return;
  focused.value = undefined;
  open.value = true;
  void nextTick(() => emit('show'));
}
function hide(refocus = false): void {
  if (!open.value) return;
  open.value = false;
  if (refocus) anchor.value?.focus();
  void nextTick(() => emit('hide'));
}
function toggle(event?: Event, target?: HTMLElement): void {
  if (open.value) hide(true); else show(event, target);
}

function run(entry: Entry, event: Event): void {
  if (read(entry.item.disabled)) { event.preventDefault(); return; }
  if (props.popup) hide(true);
  entry.item.command?.({ originalEvent: event, item: entry.item });
}
function move(to: number): void {
  const all = choosable.value;
  if (!all.length) return;
  focused.value = all[(to + all.length) % all.length].id;
  void nextTick(() => list.value?.querySelector(`[id="${focused.value}"]`)?.scrollIntoView({ block: 'nearest' }));
}
let typed = '', typedAt = 0;
function onKeydown(event: KeyboardEvent): void {
  const all = choosable.value;
  const at = all.findIndex(e => e.id === focused.value);
  const k = event.key;
  if (k === 'ArrowDown') { event.preventDefault(); move(at + 1); }
  else if (k === 'ArrowUp') { event.preventDefault(); move(at < 0 ? all.length - 1 : at - 1); }
  else if (k === 'Home' || k === 'PageUp') { event.preventDefault(); move(0); }
  else if (k === 'End' || k === 'PageDown') { event.preventDefault(); move(all.length - 1); }
  else if (k === 'Enter' || k === ' ') {
    event.preventDefault();
    if (at < 0) return;
    // Through the link, so a url is followed and the #item slot's own handlers run.
    const link = list.value?.querySelector<HTMLElement>(`[id="${focused.value}"] a, [id="${focused.value}"] button`);
    if (link) link.click(); else run(all[at], event);
  } else if (k === 'Escape') {
    if (!props.popup) return;
    event.preventDefault();
    event.stopPropagation();
    hide(true);
  } else if (k === 'Tab') { if (props.popup) hide(true); }
  else if (k.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
    typed = event.timeStamp - typedAt > 600 ? k : typed + k;
    typedAt = event.timeStamp;
    const start = typed.length > 1 ? Math.max(at, 0) : at + 1;
    for (let n = 0; n < all.length; n++) {
      const i = (start + n) % all.length;
      if (String(read(all[i].item.label) ?? '').toLocaleLowerCase().startsWith(typed.toLocaleLowerCase())) { move(i); break; }
    }
  }
}
function onListFocus(event: FocusEvent): void {
  emit('focus', event);
}
function onOpenFocus(event: Event): void {
  event.preventDefault();
  void nextTick(() => list.value?.focus({ preventScroll: true }));
}
function outside(event: Event): void {
  const target = (event as CustomEvent).detail?.originalEvent?.target as Node | null;
  if (target && anchor.value?.contains(target)) event.preventDefault();
}
defineExpose({ toggle, show, hide: () => hide(false) });
</script>

<template>
  <component :is="popup ? PopoverRoot : 'div'" v-bind="popup ? { open, 'onUpdate:open': (on: boolean) => { if (!on) hide(); } } : {}" class="oui-menu-host">
    <PopoverAnchor v-if="popup && anchor" :reference="anchor" />
    <component :is="popup ? PopoverPortal : 'div'">
      <component :is="popup ? PopoverContent : 'div'" v-bind="{ ...attrs, ...(popup ? { align: 'start', sideOffset: 2, collisionPadding: 8, sticky: 'always', role: 'presentation', 'data-oui-overlay': 'menu',
          onOpenAutoFocus: onOpenFocus, onCloseAutoFocus: (e: Event) => e.preventDefault(), onPointerDownOutside: outside, onFocusOutside: outside } : {}) }"
        :id="id" :class="cn('oui-menu', popup && 'oui-overlay oui-menu-overlay', attrs.class as never)">
        <slot name="start" />
        <ul :id="listId" ref="list" class="oui-menu-list" role="menu" tabindex="0" :aria-label="ariaLabel" :aria-labelledby="ariaLabelledby" :aria-activedescendant="focused"
          @keydown="onKeydown" @focus="onListFocus" @blur="(e: FocusEvent) => { if (!popup) focused = undefined; emit('blur', e); }">
          <template v-for="entry in entries" :key="entry.id">
            <li v-if="entry.kind === 'separator'" class="oui-menu-separator" role="separator" />
            <li v-else-if="entry.kind === 'label'" :id="entry.id" class="oui-menu-group" role="none">
              <slot name="submenulabel" :item="entry.item">{{ read(entry.item.label) }}</slot>
            </li>
            <li v-else :id="entry.id" :class="['oui-menu-item', entry.item.class, { 'oui-menu-item-focused': focused === entry.id, 'oui-menu-item-disabled': read(entry.item.disabled) }]"
              role="menuitem" :aria-label="String(read(entry.item.label) ?? '')" :aria-disabled="read(entry.item.disabled) || undefined">
              <div class="oui-menu-item-content" @click="run(entry, $event)" @mousemove="focused = read(entry.item.disabled) ? focused : entry.id" @mousedown.prevent>
                <slot name="item" :item="entry.item" :label="read(entry.item.label)" :props="{
                  action: { class: 'oui-menu-item-link', tabindex: -1, href: entry.item.url, target: entry.item.target },
                  icon: { class: ['oui-menu-item-icon', entry.item.icon] }, label: { class: 'oui-menu-item-label' } }">
                  <a class="oui-menu-item-link" tabindex="-1" :href="entry.item.url" :target="entry.item.target">
                    <slot name="itemicon" :item="entry.item"><span v-if="entry.item.icon" :class="['oui-menu-item-icon', entry.item.icon]" aria-hidden="true" /></slot>
                    <span class="oui-menu-item-label">{{ read(entry.item.label) }}</span>
                  </a>
                </slot>
              </div>
            </li>
          </template>
        </ul>
        <slot name="end" />
      </component>
    </component>
  </component>
</template>

<style>
@layer theme, base, components, utilities;
@layer components {
  .oui-menu { min-width: 162.5px; }
  .oui-menu:not(.oui-menu-overlay) { color: var(--oui-text); background: var(--oui-surface); border: 1px solid var(--oui-border); border-radius: 6px; }
  .oui-menu-overlay { min-width: min(162.5px, var(--oui-panel-width)); box-shadow: 0 4px 6px -1px rgb(0 0 0 / .1), 0 2px 4px -2px rgb(0 0 0 / .1); }
  .oui-menu-overlay > .oui-menu-list { overflow: auto; min-height: 0; }
  .oui-menu-list { display: flex; flex-direction: column; gap: 2px; margin: 0; padding: 3.25px; list-style: none; outline: none; }
  .oui-menu-item-content { border-radius: 4px; overflow: hidden; }
  .oui-menu-item-link { display: flex; align-items: center; gap: 6.5px; position: relative; overflow: hidden; padding: 6.5px 9.75px; color: var(--oui-primary-text);
    text-decoration: none; cursor: pointer; user-select: none; -webkit-user-select: none; }
  .oui-menu-item-icon { color: var(--oui-ramp-400); }
  .oui-menu-item-focused > .oui-menu-item-content { background: var(--oui-control); outline: 2px solid var(--oui-primary-text); outline-offset: -2px; }
  .oui-menu-list:not(:focus) .oui-menu-item-focused:not(:hover) > .oui-menu-item-content { background: transparent; outline: none; }
  .oui-menu-item-disabled { opacity: .45; cursor: not-allowed; pointer-events: none; }
  .oui-menu-separator { border-top: 1px solid var(--oui-border); }
  .oui-menu-group { padding: 6.5px 9.75px; color: var(--oui-muted); font-weight: 600; }
}
</style>
