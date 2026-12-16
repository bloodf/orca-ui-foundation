<script setup lang="ts">
import OuiIcon from './OuiIcon.vue';
import { chevronRight, type OuiIconData } from '../icons';

/*
 * A section that opens and closes: a header row (chevron, optional icon, title, then `meta` or #meta on the right) over
 * its content. A native <details>/<summary>, so the open state, Enter/Space and aria-expanded come from the browser.
 * `v-model:open` follows it. For "More options" under a form, a group of rows in a list, a usage breakdown. OuiDetails
 * stays the one for raw technical text (an error) with Copy.
 *
 * `boxed` draws it as a card (a hairline and a raised header); without it the header is a plain full-width row.
 * The summary's own box is a plain block and the row is a flex span inside it (older WebKit does not toggle a flex summary).
 */
defineProps<{ /** The header's text; or the #title slot. */ title?: string; /** Short text on the right of the header (a count, a total); or the #meta slot. */ meta?: string;
  icon?: OuiIconData; boxed?: boolean }>();
const open = defineModel<boolean>('open', { default: false });
</script>
<template>
  <details class="oui-disclosure" :data-boxed="boxed || undefined" :open="open || undefined" @toggle="open = ($event.target as HTMLDetailsElement).open">
    <summary class="oui-disclosure-summary"><span class="oui-disclosure-head">
      <OuiIcon class="oui-disclosure-chevron" :icon="chevronRight" :size="14" />
      <OuiIcon v-if="icon" :icon="icon" :size="15" />
      <span class="oui-disclosure-title"><slot name="title">{{ title }}</slot></span>
      <span v-if="meta || $slots.meta" class="oui-disclosure-meta oui-meta"><slot name="meta">{{ meta }}</slot></span>
    </span></summary>
    <div class="oui-disclosure-body"><slot /></div>
  </details>
</template>
<style>
.oui-disclosure { min-width: 0; }
.oui-disclosure-summary { display: block; list-style: none; cursor: pointer; border-radius: var(--oui-radius); user-select: none; -webkit-user-select: none; }
.oui-disclosure-summary::-webkit-details-marker { display: none; }
.oui-disclosure-head { display: flex; align-items: center; gap: var(--oui-s2); min-height: 32px; padding: 0 var(--oui-s2) 0 var(--oui-s1); }
.oui-disclosure-summary:hover { background: var(--oui-raised); }
.oui-disclosure-chevron { flex: none; color: var(--oui-muted); transition: transform var(--oui-fast) var(--oui-ease); }
.oui-disclosure[open] > .oui-disclosure-summary .oui-disclosure-chevron { transform: rotate(90deg); }
.oui-disclosure-title { flex: 1 1 auto; min-width: 0; font-weight: 600; overflow-wrap: anywhere; }
.oui-disclosure-meta { flex: none; margin-inline-start: auto; }
.oui-disclosure-body { padding: var(--oui-s2) 0 var(--oui-s1) calc(var(--oui-s1) + 14px + var(--oui-s2)); }
.oui-disclosure[data-boxed] { border-radius: var(--oui-radius-lg); background: var(--oui-surface); box-shadow: inset 0 0 0 1px var(--oui-border); }
.oui-disclosure[data-boxed] > .oui-disclosure-summary { border-radius: var(--oui-radius-lg); }
.oui-disclosure[data-boxed] > .oui-disclosure-summary > .oui-disclosure-head { min-height: 40px; padding-inline: var(--oui-s3); }
.oui-disclosure[data-boxed][open] > .oui-disclosure-summary { border-bottom-left-radius: 0; border-bottom-right-radius: 0; box-shadow: inset 0 -1px 0 var(--oui-border); }
.oui-disclosure[data-boxed] > .oui-disclosure-body { padding: var(--oui-s3); }
@media (prefers-reduced-motion: reduce) { .oui-disclosure-chevron { transition: none; } }
</style>
