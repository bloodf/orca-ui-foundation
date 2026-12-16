<script setup lang="ts">
import { nextTick, ref, watch } from 'vue';
import Button from '../ui/Button.vue';
import Dialog from '../ui/Dialog.vue';
import { dialogFocus } from './dialogFocus';

/*
 * The protected-decision dialog: what will happen, in the user's terms, with the action named on its button.
 * For a destructive action focus starts on the way back, and the confirm button is the only solid red on the page.
 * Once it has closed, focus goes back to what had it when it opened, if that is still on the page; then `closed` is
 * emitted, so a page whose action removed that element can put focus somewhere sensible itself.
 */
const props = defineProps<{ visible: boolean; title: string; confirmLabel: string; cancelLabel: string; danger?: boolean; busy?: boolean }>();
const emit = defineEmits<{ 'update:visible': [value: boolean]; confirm: []; cancel: []; closed: [] }>();
function cancel() { if (!props.busy && props.visible) { emit('cancel'); emit('update:visible', false); } }
// The dialog layer listens on document. Consume Escape in this dialog before an enclosing dialog can also close.
function escape(event: KeyboardEvent) {
  if (!event.isComposing) { event.preventDefault(); cancel(); }
}
const body = ref<HTMLElement>();
// When the footer becomes disabled, keep a real tab stop inside the dialog. Restore the safe action on retry.
watch(() => props.busy, busy => {
  const dialog = body.value?.closest('[role="dialog"]');
  if (!props.visible || !dialog?.contains(document.activeElement)) return;
  nextTick(() => {
    if (!props.visible || (document.activeElement !== document.body && !dialog.contains(document.activeElement))) return;
    if (busy) body.value?.focus();
    else if (document.activeElement === body.value || document.activeElement === document.body) dialog.querySelector<HTMLElement>('button[autofocus]')?.focus();
  });
});
let opener: HTMLElement | null = null;
let parentDialog: HTMLElement | null = null;
// Remembered before the dialog takes focus, and given back only after it has gone (the dialog keeps focus inside it until then).
watch(() => props.visible, on => {
  if (!on) return;
  opener = document.activeElement instanceof HTMLElement && document.activeElement !== document.body ? document.activeElement : null;
  parentDialog = opener?.closest<HTMLElement>('[role="dialog"]') ?? null;
});
function afterHide() {
  const back = opener, parent = parentDialog;
  opener = null; parentDialog = null;
  if (document.activeElement === document.body && back?.isConnected && back.getClientRects().length) back.focus();
  // The opener can be focused before the scroll lock is released. Its position can change on unlock.
  if (back && document.activeElement === back) back.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  emit('closed');
  // Give the owner first choice of a replacement, then keep focus inside a still-open parent dialog.
  if (document.activeElement === document.body && parent?.isConnected) {
    parent.querySelector<HTMLElement>('button:enabled, input:enabled, [tabindex="0"]:not([aria-hidden])')?.focus();
  }
}
</script>
<template>
  <Dialog :visible="visible" modal :pt="dialogFocus" :header="title" :closable="!busy" :close-on-escape="false" @keydown.esc.stop="escape"
    data-dlg @update:visible="(v: boolean) => v || cancel()" @after-hide="afterHide">
    <div ref="body" class="oui-confirm-body" :tabindex="busy ? 0 : undefined" :autofocus="busy || undefined" :aria-busy="busy || undefined"><slot /></div>
    <template #footer>
      <Button :label="cancelLabel" severity="secondary" :autofocus="danger && !busy" :disabled="busy" data-dlg="cancel" @click="cancel" />
      <Button :label="confirmLabel" :severity="danger ? 'danger' : undefined" :autofocus="!danger && !busy" :loading="busy" data-dlg="confirm" @click="emit('confirm')" />
    </template>
  </Dialog>
</template>
<style>
.oui-dialog[data-dlg] { width: 420px; max-width: calc(100vw - 32px); overflow-y: auto; }
.oui-confirm-body { display: grid; gap: var(--oui-s2); overflow-wrap: anywhere; color: var(--oui-text); }
.orca-ui .oui-dialog[data-dlg] .oui-dialog-title { min-width: 0; overflow-wrap: anywhere; }
.orca-ui .oui-dialog[data-dlg] .oui-dialog-footer { flex-wrap: wrap; }
.orca-ui .oui-dialog-footer .oui-btn[data-dlg] { white-space: normal; overflow-wrap: anywhere; }
/* At high zoom give the warning room between the title and the actions. */
@media (max-width: 240px), (max-height: 320px) {
  .oui-dialog[data-dlg] { max-width: calc(100vw - 12px); }
  .orca-ui .oui-dialog[data-dlg] :is(.oui-dialog-header, .oui-dialog-content, .oui-dialog-footer) { padding: var(--oui-s2); }
  .orca-ui .oui-dialog[data-dlg] .oui-dialog-footer .oui-btn { flex-grow: 1; padding-inline: var(--oui-s1); }
}
/* When even the header and footer may not fit, scroll the whole question instead of just its text. */
@media (max-height: 320px), (max-width: 128px) {
  .orca-ui .oui-dialog[data-dlg] .oui-dialog-content { flex: none; overflow: visible; }
}
</style>
