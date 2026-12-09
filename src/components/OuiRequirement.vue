<script lang="ts">
import type { InjectionKey } from 'vue';
/** Set by OuiRequirementList: its rows leave "Check again" to the list. */
export const OUI_REQ_LIST: InjectionKey<true> = Symbol('oui-req-list');
</script>
<script setup lang="ts">
import { getCurrentInstance, inject } from 'vue';
import OuiIcon from './OuiIcon.vue';
import OuiStatus from './OuiStatus.vue';
import { link, refresh } from '../icons';

/*
 * "This feature needs X": one row of a Settings section for a tool or file the plugin looks for on this computer
 * (ffmpeg, a certificate, Spoolman, the other plugin). It says what it is, what it is needed for, whether it was found
 * (and where), how to get it when it is missing, and lets the user look again after installing it.
 * All text comes from the plugin, in the page language. `check` is emitted by "Check again"; `open` by the install link
 * (the plugin opens the address in the system browser). Without an `open` listener the address is shown as text to copy:
 * OrcaSlicer loads any link (target="_blank" or not) in the plugin's own tab, which navigates the page away.
 *
 * "Check again" looks at everything again, so a list of rows has one, not one per row: put the rows in an
 * OuiRequirementList (its rows drop their own button), or leave out `checkLabel` (or set `hideCheck`) and render one
 * yourself. A row on its own keeps its button.
 * `optional`: something the plugin works without (another plugin, a stock server). Missing, it is not a warning: the chip
 * is neutral, and how to get it is still shown.
 */
defineProps<{ name: string; /** What the plugin uses it for. */ why?: string;
  status: 'found' | 'missing' | 'checking' | 'unknown'; /** The status chip text ("Found", "Not found"). */ statusLabel: string;
  /** Where it was found, or what was found ("/usr/bin/ffmpeg · 7.1"). */ detail?: string;
  /** How to install it, one line. */ installText?: string; installUrl?: string; installLabel?: string;
  /** The row's own "Check again"; without it (or with `hideCheck`, or in an OuiRequirementList) the row has no button. */ checkLabel?: string; hideCheck?: boolean;
  checking?: boolean; /** Check again is off (nothing to check against yet); the row still shows. */ disabled?: boolean;
  /** The plugin works without it: missing is a neutral chip, not a warning. */ optional?: boolean }>();
const inList = inject(OUI_REQ_LIST, undefined);
const emit = defineEmits<{ check: []; open: [url: string] }>();
const STATE = { found: 'ok', missing: 'warn', checking: 'busy', unknown: 'idle' } as const;
const listens = !!getCurrentInstance()?.vnode.props?.onOpen;
</script>
<template>
  <div class="oui-req" :data-status="status" :data-optional="optional || undefined">
    <div class="oui-req-id">
      <p class="oui-req-name">{{ name }}</p>
      <p v-if="why" class="oui-meta">{{ why }}</p>
      <p v-if="detail" class="oui-meta oui-req-detail">{{ detail }}</p>
      <p v-if="status === 'missing' && (installText || installUrl)" class="oui-req-install">
        <span v-if="installText">{{ installText }}</span>
        <button v-if="installUrl && listens" type="button" class="oui-req-link" @click="emit('open', installUrl)"><OuiIcon :icon="link" :size="13" />{{ installLabel ?? installUrl }}</button>
        <span v-else-if="installUrl" class="oui-req-url">{{ installUrl }}</span>
      </p>
    </div>
    <div class="oui-req-side">
      <OuiStatus :state="optional && status === 'missing' ? 'idle' : STATE[status]">{{ statusLabel }}</OuiStatus>
      <button v-if="checkLabel && !hideCheck && !inList" type="button" class="oui-req-check" :disabled="disabled || checking || status === 'checking'" @click="emit('check')">
        <OuiIcon :icon="refresh" :size="14" /><span>{{ checkLabel }}</span>
      </button>
    </div>
  </div>
</template>
<style>
.oui-req { container: oui-req / inline-size; display: flex; flex-wrap: wrap; align-items: flex-start; gap: var(--oui-s2) var(--oui-s4); padding: var(--oui-s3) var(--oui-s4); }
.oui-req-id { flex: 1 1 240px; display: grid; gap: 2px; min-width: 0; }
.oui-req-name { font-weight: 650; }
.oui-req-detail { overflow-wrap: anywhere; }
.oui-req-install { display: flex; flex-wrap: wrap; align-items: center; gap: 2px var(--oui-s2); margin-top: 2px; }
.oui-req-link { display: inline-flex; align-items: center; gap: 4px; padding: 0; border: 0; background: none; font: inherit; font-weight: 600;
  color: var(--oui-primary-text); text-align: start; overflow-wrap: anywhere; cursor: pointer; }
.oui-req-link:hover { text-decoration: underline; }
.oui-req-url { font-family: var(--oui-mono); overflow-wrap: anywhere; user-select: all; }
.oui-req-side { flex: none; display: flex; flex-wrap: wrap; align-items: center; gap: var(--oui-s2); margin-inline-start: auto; }
.oui-req-check { display: inline-flex; align-items: center; gap: 6px; height: var(--oui-control-sm); padding: 0 10px; border: 1px solid var(--oui-control-border);
  border-radius: var(--oui-radius); font-weight: 600; color: var(--oui-text); background: var(--oui-surface); cursor: pointer; }
.oui-req-check:hover:not(:disabled) { background: var(--oui-raised); }
.oui-req-check:disabled { opacity: .55; cursor: not-allowed; }
</style>
