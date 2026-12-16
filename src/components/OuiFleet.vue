<script setup lang="ts">
import { computed } from 'vue';
import Button from '../ui/Button.vue';
import OuiCamera from './OuiCamera.vue';
import OuiIcon from './OuiIcon.vue';
import OuiJob from './OuiJob.vue';
import OuiKeyValue, { type OuiFact } from './OuiKeyValue.vue';
import OuiStatus, { type OuiState } from './OuiStatus.vue';
import { chevronRight } from '../icons';
import { fleetCounts, fleetSort } from './fleet';

/*
 * Every saved printer at once: one card each in a responsive grid. A card is the printer's name and address, its state
 * chip, the camera picture (a snapshot the page renews, never a live stream per card), the file it prints with its
 * progress and time left, and a few facts (temperatures). Plugin-agnostic: the page says what each state is called and
 * formats every value; the card only lays them out.
 *
 * `open` (the printer's id) asks the page to make that printer the one in use and show it: the Open button, or a click
 * on the picture (the button is the keyboard's way). #actions (scoped: `{ printer }`) holds the page's own per-card
 * buttons, before Open. The printer in use is framed in teal and says so.
 *
 * A print farm: `summary` puts a bar over the grid with one chip per state present and its count (worded by
 * `labels.states`, else the first card's own label); `sort` orders the cards by what needs a look first (error,
 * warning, paused, printing, then the rest, offline last; the given order within a state); `dense` makes smaller cards,
 * about twice as many to a row, for a wall of printers.
 */
export interface OuiFleetPrinter { id: string; name: string; address?: string; state: OuiState; stateLabel: string;
  /** The file being printed; no file, no job block. */ file?: string | null; /** 0..100, or null when unknown. */ progress?: number | null;
  /** Formatted time left ("1 h 20 min"), shown under the file. */ left?: string | null; facts?: OuiFact[];
  /** A picture address or data URL; none shows `labels.noPicture` in the same box. */ image?: string | null; active?: boolean }
export interface OuiFleetLabels { /** The Open button ("Open"); its accessible name adds the printer's. */ open: string; inUse: string;
  noPicture: string; /** The picture's alt text; {name} is the printer's. */ picture: string; /** The list's accessible name. */ label: string;
  /** The summary bar's accessible name ("Printers by state"). */ summary?: string; /** The summary's word for each state ("Printing"). */ states?: Partial<Record<OuiState, string>> }
const props = defineProps<{ printers: OuiFleetPrinter[]; labels: OuiFleetLabels; /** The count per state over the grid. */ summary?: boolean;
  /** What needs a look first. */ sort?: boolean; /** Smaller cards, more to a row. */ dense?: boolean }>();
const emit = defineEmits<{ open: [id: string] }>();
defineSlots<{ actions?(p: { printer: OuiFleetPrinter }): unknown }>();
const shown = computed(() => (props.sort ? fleetSort(props.printers) : props.printers));
const counts = computed(() => fleetCounts(props.printers, props.labels.states));
</script>
<template><div class="oui-fleet-wrap">
  <ul v-if="summary" class="oui-fleet-summary" role="list" :aria-label="labels.summary ?? labels.label" data-test="fleet-summary">
    <li v-for="c in counts" :key="c.state" :data-state="c.state"><OuiStatus :state="c.state"><span class="oui-num">{{ c.count }}</span> {{ c.label }}</OuiStatus></li>
  </ul>
  <ul class="oui-fleet" role="list" :aria-label="labels.label" :data-dense="dense || undefined" data-test="fleet">
    <li v-for="p in shown" :key="p.id" class="oui-fleet-card" :data-printer="p.id" :data-active="p.active || undefined" :data-state="p.state">
      <div class="oui-fleet-head">
        <span class="oui-fleet-id"><span class="oui-strong oui-truncate" role="heading" aria-level="3" :title="p.name">{{ p.name }}</span>
          <span v-if="p.address" class="oui-meta oui-mono oui-truncate">{{ p.address }}</span></span>
        <OuiStatus :state="p.state" data-test="fleet-state">{{ p.stateLabel }}</OuiStatus>
      </div>
      <div class="oui-fleet-pic" data-test="fleet-picture" @click="emit('open', p.id)">
        <OuiCamera :src="p.image" :alt="labels.picture.replace('{name}', () => p.name)" :title="labels.noPicture" fit="contain" />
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
</div></template>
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
.oui-fleet-foot { display: flex; flex-wrap: wrap; align-items: center; gap: var(--oui-s2); min-height: 26px; }
.oui-fleet-foot > .oui-status { flex: none; }
.oui-fleet-actions { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: var(--oui-s2); margin-inline-start: auto; }
.oui-fleet-summary { display: flex; flex-wrap: wrap; gap: var(--oui-s2); margin: 0 0 var(--oui-s3); padding: 0; list-style: none; }
.oui-fleet-summary .oui-num { font-weight: 700; }
/* Dense: a wall of printers. Smaller cards, the facts and actions tighter; the picture stays the card's widest part. */
.oui-fleet[data-dense] { grid-template-columns: repeat(auto-fill, minmax(min(100%, 210px), 1fr)); gap: var(--oui-s2); }
.oui-fleet[data-dense] .oui-fleet-card { gap: var(--oui-s2); padding: var(--oui-s2); }
.oui-fleet[data-dense] .oui-kv[data-inline] { gap: var(--oui-s1) var(--oui-s4); }
.oui-fleet[data-dense] .oui-camera { min-height: 0; }
</style>
