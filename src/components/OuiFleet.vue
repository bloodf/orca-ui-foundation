<script setup lang="ts">
import Button from 'primevue/button';
import OuiCamera from './OuiCamera.vue';
import OuiIcon from './OuiIcon.vue';
import OuiJob from './OuiJob.vue';
import OuiKeyValue, { type OuiFact } from './OuiKeyValue.vue';
import OuiStatus, { type OuiState } from './OuiStatus.vue';
import { chevronRight } from '../icons';

/*
 * Every saved printer at once: one card each in a responsive grid. A card is the printer's name and address, its state
 * chip, the camera picture (a snapshot the page renews, never a live stream per card), the file it prints with its
 * progress and time left, and a few facts (temperatures). Plugin-agnostic: the page says what each state is called and
 * formats every value; the card only lays them out.
 *
 * `open` (the printer's id) asks the page to make that printer the one in use and show it: the Open button, or a click
 * on the picture (the button is the keyboard's way). #actions (scoped: `{ printer }`) holds the page's own per-card
 * buttons, before Open. The printer in use is framed in teal and says so.
 */
export interface OuiFleetPrinter { id: string; name: string; address?: string; state: OuiState; stateLabel: string;
  /** The file being printed; no file, no job block. */ file?: string | null; /** 0..100, or null when unknown. */ progress?: number | null;
  /** Formatted time left ("1 h 20 min"), shown under the file. */ left?: string | null; facts?: OuiFact[];
  /** A picture address or data URL; none shows `labels.noPicture` in the same box. */ image?: string | null; active?: boolean }
export interface OuiFleetLabels { /** The Open button ("Open"); its accessible name adds the printer's. */ open: string; inUse: string;
  noPicture: string; /** The picture's alt text; {name} is the printer's. */ picture: string; /** The list's accessible name. */ label: string }
defineProps<{ printers: OuiFleetPrinter[]; labels: OuiFleetLabels }>();
const emit = defineEmits<{ open: [id: string] }>();
defineSlots<{ actions?(p: { printer: OuiFleetPrinter }): unknown }>();
</script>
<template>
  <ul class="oui-fleet" role="list" :aria-label="labels.label" data-test="fleet">
    <li v-for="p in printers" :key="p.id" class="oui-fleet-card" :data-printer="p.id" :data-active="p.active || undefined" :data-state="p.state">
      <div class="oui-fleet-head">
        <span class="oui-fleet-id"><span class="oui-strong oui-truncate" :title="p.name">{{ p.name }}</span>
          <span v-if="p.address" class="oui-meta oui-mono oui-truncate">{{ p.address }}</span></span>
        <OuiStatus :state="p.state" data-test="fleet-state">{{ p.stateLabel }}</OuiStatus>
      </div>
      <div class="oui-fleet-pic" data-test="fleet-picture" @click="emit('open', p.id)">
        <OuiCamera :src="p.image" :alt="labels.picture.replace('{name}', p.name)" :title="labels.noPicture" fit="contain" />
      </div>
      <OuiJob v-if="p.file" compact :name="p.file" :progress="p.progress" :detail="p.left ?? undefined" :progress-label="p.name + ': ' + p.file" />
      <OuiKeyValue v-if="p.facts?.length" inline :items="p.facts" />
      <div class="oui-fleet-foot">
        <OuiStatus v-if="p.active" state="ok" variant="plain" data-test="fleet-active">{{ labels.inUse }}</OuiStatus>
        <span class="oui-fleet-actions"><slot name="actions" :printer="p" />
          <Button size="small" severity="secondary" :label="labels.open" :aria-label="labels.open + ' ' + p.name" data-test="fleet-open" @click="emit('open', p.id)">
            <template #icon><OuiIcon :icon="chevronRight" :size="14" /></template></Button></span>
      </div>
    </li>
  </ul>
</template>
<style>
.oui-fleet { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 300px), 1fr)); gap: var(--oui-s3); margin: 0; padding: 0; list-style: none; }
.oui-fleet-card { display: grid; align-content: start; gap: var(--oui-s3); min-width: 0; padding: var(--oui-s3); background: var(--oui-surface);
  border: 1px solid var(--oui-border); border-radius: var(--oui-radius-lg); }
/* The printer in use: the selected card's teal frame (DESIGN: primaryMark), drawn inside so the grid does not move. */
.oui-fleet-card[data-active] { border-color: var(--oui-primary-mark); box-shadow: inset 0 0 0 1px var(--oui-primary-mark); }
.oui-fleet-head { display: flex; align-items: center; gap: var(--oui-s2); min-width: 0; }
.oui-fleet-id { display: grid; flex: 1 1 auto; min-width: 0; }
.oui-fleet-head > .oui-status { flex: none; }
.oui-fleet-pic { cursor: pointer; border-radius: var(--oui-radius); overflow: hidden; }
.oui-fleet-pic > .oui-camera { border-radius: var(--oui-radius); }
.oui-fleet-foot { display: flex; align-items: center; gap: var(--oui-s2); min-height: 26px; }
.oui-fleet-actions { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: var(--oui-s2); margin-inline-start: auto; }
</style>
