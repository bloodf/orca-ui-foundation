<script setup lang="ts">
import { computed } from 'vue';
import Select from 'primevue/select';
import { ouiText } from './locale';
import { choiceDetail, hasChoice, nameTaken, type OuiPrinterChoice } from './printers';

/*
 * Which saved printer the page drives: a select of `printers` by name, `v-model` their `id`. Not rendered with fewer than
 * two printers (no choice to make). For the app bar's #actions (`size="small"`) and beside a print window's send button.
 * Attributes (class, data-test) go to the select.
 *
 * Each option shows the printer's `detail` (or `address`) as a muted second line; the closed select adds it after the name
 * only when another printer has the same name. The select is one width whatever is picked (an app bar does not move when
 * the printer changes); a long name ends in an ellipsis.
 *
 * `loading` (the pick is being applied) shows a spinner and sets aria-busy; the select stays usable from the keyboard
 * (PrimeVue's own `loading` swallows every key, Tab included, which traps focus in it).
 */
const props = defineProps<{ printers: OuiPrinterChoice[]; modelValue?: string | number | null; /** Its accessible name (default "Printer"). */ label?: string;
  disabled?: boolean; /** The pick is being applied (the chosen printer's data is on its way). */ loading?: boolean; size?: 'small' | 'large' }>();
const emit = defineEmits<{ 'update:modelValue': [id: string | number] }>();
const picked = computed(() => props.printers.find(p => p.id === props.modelValue));
</script>
<template>
  <Select v-if="hasChoice(printers)" :model-value="modelValue" :options="printers" option-label="name" option-value="id" :size="size" :disabled="disabled"
    :aria-label="label ?? ouiText().printers.printer" :aria-busy="loading || undefined" class="oui-printer-select" :data-loading="loading || undefined"
    @update:model-value="emit('update:modelValue', $event)">
    <template #value="{ placeholder }">
      <span v-if="picked" class="oui-printer-select-value" :title="picked.name + (choiceDetail(picked) ? ' · ' + choiceDetail(picked) : '')">{{ picked.name }}<span
        v-if="nameTaken(printers, picked) && choiceDetail(picked)" class="oui-printer-select-detail"> · {{ choiceDetail(picked) }}</span></span>
      <span v-else>{{ placeholder ?? ' ' }}</span>
    </template>
    <template #option="{ option }">
      <span class="oui-printer-option"><span class="oui-truncate">{{ option.name }}</span><span v-if="choiceDetail(option)" class="oui-meta oui-mono oui-truncate">{{ choiceDetail(option) }}</span></span>
    </template>
    <template v-if="loading" #dropdownicon><span class="oui-printer-select-spin" aria-hidden="true" /></template>
  </Select>
</template>
<style>
/* One width whatever is picked: the app bar keeps its place when the printer changes. Narrower in a narrow window. */
.oui-printer-select { width: clamp(132px, 30vw, 200px); }
.oui-printer-select .p-select-label { min-width: 0; }
.oui-printer-select-value { display: block; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.oui-printer-select-detail { color: var(--oui-muted); }
.oui-printer-option { display: grid; min-width: 0; line-height: 1.3; }
.oui-printer-select-spin { width: 12px; height: 12px; border-radius: 50%; border: 2px solid currentColor; border-right-color: transparent; animation: oui-turn .9s linear infinite; }
@keyframes oui-turn { to { transform: rotate(1turn); } }
</style>
