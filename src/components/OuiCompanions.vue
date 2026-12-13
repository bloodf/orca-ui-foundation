<script setup lang="ts">
import { getCurrentInstance } from 'vue';
import OuiIcon from './OuiIcon.vue';
import OuiStatus from './OuiStatus.vue';
import { link, refresh } from '../icons';
import { companionAction, companionTone, type OuiCompanionRow, type OuiCompanionState } from './companions';

/*
 * The family's other plugins, for a Settings page: one row each with its state, one line about what it does here, and
 * Open (its own window, or its local page), Get (its Orca Cloud listing) or the name of its tab. Optional: a plugin
 * whose page has no room shows the same list in the start wizard's window (python/wizard.py) instead.
 * Rows come from python/mesh.py's Mesh.companions(), sent by the plugin; all text comes from the plugin, in the page's
 * language (`labels.states` words each state; a row's own `text` is its line). `open` asks the plugin to send the
 * companion "open_window" through the mesh; `page` its local page's address and `get` the listing address, for the
 * plugin to open in the system browser (without that listener the address is shown as text). No link here opens itself: OrcaSlicer loads a link (new window or not) in
 * the plugin's own tab, which navigates the page away.
 */
const props = defineProps<{ rows: OuiCompanionRow[];
  labels: { open: string; get: string; /** "Open the {name} tab." */ tab: string; check?: string;
    states: Partial<Record<OuiCompanionState, string>> };
  checking?: boolean }>();
const emit = defineEmits<{ open: [id: string]; page: [url: string]; get: [url: string]; check: [] }>();
const tab = (name: string) => props.labels.tab.replace('{name}', () => name);
const heard = getCurrentInstance()?.vnode.props ?? {};
const listens = { page: !!heard.onPage, get: !!heard.onGet };
</script>
<template>
  <div class="oui-companions">
    <div v-for="row in rows" :key="row.id" class="oui-companion" :data-state="row.state">
      <div class="oui-companion-id">
        <p class="oui-companion-name">{{ row.name }}<span v-if="row.version" class="oui-meta oui-companion-version">{{ row.version }}</span></p>
        <p v-if="row.text" class="oui-meta">{{ row.text }}</p>
      </div>
      <div class="oui-companion-side">
        <OuiStatus :state="companionTone(row)">{{ labels.states[row.state as OuiCompanionState] ?? row.state }}</OuiStatus>
        <button v-if="companionAction(row) === 'open'" type="button" class="oui-companion-btn" @click="emit('open', row.id)">{{ labels.open }}</button>
        <template v-else-if="companionAction(row) === 'page' || companionAction(row) === 'get'">
          <button v-if="companionAction(row) === 'page' ? listens.page : listens.get" type="button" class="oui-companion-link"
            @click="companionAction(row) === 'page' ? emit('page', row.page_url!) : emit('get', row.url!)"><OuiIcon :icon="link" :size="13" />{{ companionAction(row) === 'page' ? labels.open : labels.get }}</button>
          <span v-else class="oui-companion-url">{{ companionAction(row) === 'page' ? row.page_url : row.url }}</span>
        </template>
        <span v-else-if="companionAction(row) === 'tab'" class="oui-meta">{{ tab(row.name) }}</span>
      </div>
    </div>
    <button v-if="labels.check" type="button" class="oui-companion-btn oui-companions-check" :disabled="checking" @click="emit('check')">
      <OuiIcon :icon="refresh" :size="14" /><span>{{ labels.check }}</span>
    </button>
  </div>
</template>
<style>
.oui-companions { display: grid; }
.oui-companion { display: flex; flex-wrap: wrap; align-items: flex-start; gap: var(--oui-s2) var(--oui-s4); padding: var(--oui-s3) var(--oui-s4); border-top: 1px solid var(--oui-border); }
.oui-companion:first-child { border-top: 0; }
.oui-companion-id { flex: 1 1 220px; display: grid; gap: 2px; min-width: 0; }
.oui-companion-name { font-weight: 650; }
.oui-companion-version { margin-inline-start: .5em; font-weight: 400; }
.oui-companion-side { flex: none; display: flex; flex-wrap: wrap; align-items: center; gap: var(--oui-s2); margin-inline-start: auto; }
.oui-companion-link { display: inline-flex; align-items: center; gap: 4px; padding: 0; border: 0; background: none; font: inherit; font-weight: 600; color: var(--oui-primary-text); cursor: pointer; }
.oui-companion-link:hover { text-decoration: underline; }
.oui-companion-url { font-family: var(--oui-mono); overflow-wrap: anywhere; user-select: all; }
.oui-companion-btn { display: inline-flex; align-items: center; gap: 6px; height: var(--oui-control-sm); padding: 0 10px; border: 1px solid var(--oui-control-border);
  border-radius: var(--oui-radius); font-weight: 600; color: var(--oui-text); background: var(--oui-surface); cursor: pointer; }
.oui-companion-btn:hover:not(:disabled) { background: var(--oui-raised); }
.oui-companion-btn:disabled { opacity: .55; cursor: not-allowed; }
.oui-companions-check { justify-self: end; margin: var(--oui-s2) var(--oui-s4) var(--oui-s3); }
</style>
