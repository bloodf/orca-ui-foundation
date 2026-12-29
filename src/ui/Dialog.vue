<script setup lang="ts">
/*
 * A dialog on reka-ui's Dialog (nested layers, Escape, focus return). Focus goes to the first [autofocus] (footer, body,
 * header), else the close button, once, as it opens; nothing moves it later.
 * A modal one is modal as 5.x's was: a mask over the page, a scroll lock and Tab wrapping inside, but focus the page's
 * own code puts behind the mask stays there. So reka's DialogRoot is never modal (its modal content pulls such focus back
 * and hides the page from assistive technology); the mask and the scroll lock are drawn here.
 */
import { computed, nextTick, ref, useAttrs, useSlots, watch } from 'vue';
import { DialogContent, DialogPortal, DialogRoot, DialogTitle, useBodyScrollLock } from 'reka-ui';
import Button from './Button.vue';
import Glyph from './Glyph.vue';
import { cn } from './utils';
import { uiLocale } from '../uiLocale';

defineOptions({ inheritAttrs: false });
const props = withDefaults(defineProps<{
  visible?: boolean; header?: string; modal?: boolean; closable?: boolean; closeOnEscape?: boolean; dismissableMask?: boolean; draggable?: boolean;
  closeButtonProps?: Record<string, unknown>; maskClass?: string; contentClass?: string; contentStyle?: unknown;
  pt?: { transition?: { onAfterAppear?: (el: Element) => void } };
}>(), { modal: true, closable: true, closeOnEscape: true });
const emit = defineEmits<{ 'update:visible': [visible: boolean]; show: []; hide: []; 'after-hide': [] }>();
const attrs = useAttrs(), slots = useSlots();

// As in 5.x: the default close button is a 32px square, and a page's own closeButtonProps replace that shape unless they
// say iconOnly, which leaves a text button around the icon (40 by 28px).
const closeAttrs = computed(() => {
  const { iconOnly = !props.closeButtonProps, ...rest } = props.closeButtonProps ?? {};
  return { severity: 'secondary' as const, text: true, rounded: true, ...rest, class: cn('oui-dialog-close-button', !!iconOnly && 'oui-btn-icon-only', rest.class as never) };
});

const scrollLock = useBodyScrollLock(false);
watch(() => !!props.visible && props.modal, on => { scrollLock.value = on; }, { immediate: true });
const mask = ref<HTMLElement>();
const content = ref<any>(null);
const element = (): HTMLElement | null => content.value?.$el ?? null;
const close = () => { emit('update:visible', false); emit('hide'); };

function onOpenFocus(event: Event): void {
  event.preventDefault();
  const dialog = element();
  if (!dialog) return;
  // Focus the page already put inside (a child that focuses itself on mount) stays.
  if (!dialog.contains(document.activeElement)) {
    const target = ['.oui-dialog-footer', '.oui-dialog-content', '.oui-dialog-header']
      .map(part => dialog.querySelector<HTMLElement>(`${part} [autofocus]:not(:disabled)`)).find(Boolean)
      ?? dialog.querySelector<HTMLElement>('.oui-dialog-close-button') ?? dialog;
    target.focus({ preventScroll: true });
  }
  emit('show');
  appeared(dialog);
}
function appeared(dialog: HTMLElement): void {
  const done = () => { if (dialog.isConnected) props.pt?.transition?.onAfterAppear?.(dialog); };
  const running = dialog.getAnimations?.() ?? [];
  if (running.length) Promise.all(running.map(a => a.finished)).then(done, () => {}); else done();
}
// after-hide: once the panel is out of the page and its scroll lock is released.
let mounted = false;
watch(content, async now => {
  if (now) { mounted = true; return; }
  if (!mounted) return;
  mounted = false;
  await nextTick();
  emit('after-hide');
});

function onEscape(event: Event): void {
  if (!props.closeOnEscape || !props.closable) event.preventDefault();
  else emit('hide');
}
// Only a main-button press on this dialog's own mask dismisses it, never one on a toast or another layer over it.
function onOutside(event: CustomEvent<{ originalEvent: PointerEvent }>): void {
  const press = event.detail.originalEvent;
  if (!props.dismissableMask || !props.closable || press.button !== 0 || press.ctrlKey || press.target !== mask.value) event.preventDefault();
  else emit('hide');
}
const classes = computed(() => cn('oui-dialog', attrs.class as never));
const passed = computed(() => { const { class: _, ...rest } = attrs; return rest; });
</script>

<template>
  <DialogRoot :open="!!visible" :modal="false" @update:open="(on: boolean) => { if (!on) emit('update:visible', false); }">
    <DialogPortal>
      <div v-if="visible" ref="mask" :class="cn('oui-dialog-mask', !modal && 'oui-dialog-mask-clear', maskClass)" data-oui-overlay="dialog" @pointerdown.left.self.prevent>
        <DialogContent ref="content" tabindex="-1" v-bind="passed" :class="classes" :aria-describedby="undefined" :aria-modal="modal ? 'true' : undefined"
          @open-auto-focus="onOpenFocus" @escape-key-down="onEscape" @pointer-down-outside="onOutside" @focus-outside.prevent>
          <div class="oui-dialog-header">
            <template v-if="slots.header && header">
              <slot name="header" />
              <DialogTitle as="span" class="oui-sr">{{ header }}</DialogTitle>
            </template>
            <DialogTitle v-else as="div" :class="slots.header ? 'oui-dialog-slot-title' : 'oui-dialog-title'">
              <slot name="header">{{ header }}</slot>
            </DialogTitle>
            <div class="oui-dialog-header-actions">
              <Button v-if="closable" :aria-label="uiLocale().aria.close" v-bind="closeAttrs" @click="close">
                <slot name="closeicon"><Glyph name="times" /></slot>
              </Button>
            </div>
          </div>
          <div :class="cn('oui-dialog-content', contentClass)" :style="contentStyle as never"><slot /></div>
          <div v-if="slots.footer" class="oui-dialog-footer"><slot name="footer" /></div>
        </DialogContent>
      </div>
    </DialogPortal>
  </DialogRoot>
</template>

<style>
@layer theme, base, components, utilities;
@layer components {
  .oui-dialog-mask { position: fixed; inset: 0; display: flex; align-items: center; justify-content: center; background: var(--oui-mask); z-index: 1101; font-size: 13px; line-height: 1.4;
    pointer-events: auto;
    color: var(--oui-text); animation: oui-fade-in .18s var(--oui-ease); }
  .oui-dialog-mask-clear { background: transparent; pointer-events: none; animation: none; }
  /* The resting transform is 5.x's: it keeps the dialog on its own layer, so its rows snap to the same pixels. */
  .oui-dialog { transform: translate(0); will-change: transform; display: flex; flex-direction: column; max-width: calc(100% - 16px); max-height: 90%; pointer-events: auto; color: var(--oui-text); background: var(--oui-surface);
    border: 1px solid var(--oui-border); border-radius: 8px; box-shadow: var(--oui-shadow-overlay); outline: none; animation: oui-dialog-in .18s var(--oui-ease); }
  .oui-dialog-header { overflow-wrap: anywhere; overflow: auto; max-height: 50vh; display: flex; flex: 0 0 auto; align-items: center; justify-content: space-between; padding: 16px 20px 12px; }
  .oui-dialog-title, .oui-dialog-slot-title { min-width: 0; }
  .oui-dialog-title { font-size: 15px; font-weight: 600; }
  .oui-dialog-header-actions { display: flex; align-items: center; gap: 6.5px; }
  .oui-dialog-content { flex: 1 1 auto; overflow: auto; padding: 0 20px 20px; }
  .oui-dialog-footer { display: flex; flex: 0 0 auto; justify-content: flex-end; gap: 8px; padding: 0 20px 16px; }
}
@keyframes oui-fade-in { from { opacity: 0; } }
@keyframes oui-dialog-in { from { opacity: 0; transform: scale(.93); } }
</style>
