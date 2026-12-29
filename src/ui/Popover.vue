<script setup lang="ts">
// A panel anchored to the control that opened it, driven from code: ref.toggle($event), show($event, target?), hide().
import { computed, nextTick, ref, shallowRef, useAttrs } from 'vue';
import { PopoverAnchor, PopoverArrow, PopoverContent, PopoverPortal, PopoverRoot } from 'reka-ui';
import { cn } from './utils';
import './overlay.css';

defineOptions({ inheritAttrs: false });
const props = withDefaults(defineProps<{ pt?: { content?: Record<string, unknown>; root?: Record<string, unknown> }; dismissable?: boolean }>(), { dismissable: true });
const emit = defineEmits<{ show: []; hide: [] }>();
const attrs = useAttrs();

const open = ref(false);
const anchor = shallowRef<HTMLElement | null>(null);
const panel = ref<any>(null);
let shown = false;

function show(event?: Event, target?: HTMLElement): void {
  anchor.value = target ?? (event?.currentTarget as HTMLElement | null) ?? (event?.target as HTMLElement | null) ?? anchor.value;
  if (open.value) return;
  shown = false;
  open.value = true;
}
function hide(): void {
  if (!open.value) return;
  const inside = panelElement()?.contains(document.activeElement);
  shown = false;
  open.value = false;
  if (inside) anchor.value?.focus();
  void nextTick(() => emit('hide'));
}
function toggle(event?: Event, target?: HTMLElement): void {
  if (open.value) hide(); else show(event, target);
}
const panelElement = (): HTMLElement | null => panel.value?.$el ?? null;
// Focus moves in only to an [autofocus]; otherwise it stays on the opener, and Escape still closes.
// 'show' is emitted from here: reka-ui loads the panel asynchronously, so only now are the slot's refs there.
function onOpenFocus(event: Event): void {
  event.preventDefault();
  (event.target as HTMLElement | null)?.querySelector<HTMLElement>('[autofocus]')?.focus({ preventScroll: true });
  if (shown) return;
  shown = true;
  emit('show');
}
// The opener's own click toggles; a mouse press on it must not dismiss first.
function outside(event: Event): void {
  const target = (event as CustomEvent).detail?.originalEvent?.target as Node | null;
  if (!props.dismissable || (target && anchor.value?.contains(target))) event.preventDefault();
}
const content = computed(() => ({ role: 'dialog', 'aria-modal': 'false', ...attrs, ...props.pt?.root, ...props.pt?.content }));
defineExpose({ toggle, show, hide });
</script>

<template>
  <PopoverRoot :open="open" @update:open="(on: boolean) => { if (!on) hide(); }">
    <PopoverAnchor v-if="anchor" :reference="anchor" />
    <PopoverPortal>
      <PopoverContent ref="panel" v-bind="content" :class="cn('oui-overlay oui-popover', attrs.class as never)" align="start" :side-offset="0" :collision-padding="8" sticky="always" data-oui-overlay="popover"
        tabindex="-1" @open-auto-focus="onOpenFocus" @close-auto-focus.prevent @pointer-down-outside="outside" @focus-outside.prevent>
        <div class="oui-popover-content"><slot /></div>
        <PopoverArrow as-child :width="20" :height="10">
          <svg class="oui-popover-arrow" viewBox="0 0 20 10" width="20" height="10" preserveAspectRatio="none" aria-hidden="true">
            <path d="M0 0 10 10 20 0" />
          </svg>
        </PopoverArrow>
      </PopoverContent>
    </PopoverPortal>
  </PopoverRoot>
</template>

<style>
@layer theme, base, components, utilities;
@layer components {
  .oui-popover { outline: none; }
  .oui-popover-content { overflow: auto; min-height: 0; padding: 12px; }
  .oui-popover-arrow { display: block; overflow: visible; margin-top: -1px; fill: var(--oui-surface); stroke: var(--oui-border); stroke-width: 1; }
}
</style>
