<script setup lang="ts">
import Select from 'primevue/select';
import { OUI_PRINTER_LABELS, hasChoice, type OuiPrinterChoice } from './printers';

/*
 * Which saved printer the page drives: a select of `printers` by name, `v-model` their `id`. Not rendered with fewer than
 * two printers (no choice to make). For the app bar's #actions (`size="small"`) and beside a print window's send button.
 * Attributes (class, data-test) go to the select.
 */
defineProps<{ printers: OuiPrinterChoice[]; modelValue?: string | number | null; /** Its accessible name (default "Printer"). */ label?: string;
  disabled?: boolean; /** The pick is being applied (the chosen printer's data is on its way). */ loading?: boolean; size?: 'small' | 'large' }>();
const emit = defineEmits<{ 'update:modelValue': [id: string | number] }>();
</script>
<template>
  <Select v-if="hasChoice(printers)" :model-value="modelValue" :options="printers" option-label="name" option-value="id" :size="size" :disabled="disabled"
    :loading="loading" :aria-label="label ?? OUI_PRINTER_LABELS.printer" class="oui-printer-select" @update:model-value="emit('update:modelValue', $event)" />
</template>
<style>
.oui-printer-select { max-width: 220px; }
</style>
