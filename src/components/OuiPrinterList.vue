<script setup lang="ts">
import { computed, ref, useId, watch } from 'vue';
import Button from 'primevue/button';
import InputText from 'primevue/inputtext';
import OuiConfirm from './OuiConfirm.vue';
import OuiEmpty from './OuiEmpty.vue';
import OuiFormRow from './OuiFormRow.vue';
import OuiIcon from './OuiIcon.vue';
import OuiStatus from './OuiStatus.vue';
import { check, plus, rename as renameIcon, trash } from '../icons';
import { ouiText } from './locale';
import { cleanName, type OuiPrinter, type OuiPrinterLabels } from './printers';

/*
 * The body of a Settings > Printers page, inside an OuiFormSection: the saved printers (name, address, "In use" on the one
 * in use; Use, Rename in place (Enter or leaving the field saves, Escape cancels), Remove after a question), then the Add
 * form (name, the page's own #fields, address and Add, then the page's own #after such as an optional API key), then #found: a "Find printers" row of the
 * page's own, whose suggestions can use the list's classes (`oui-printers`, `oui-printer`, `oui-printer-id`). It saves
 * nothing: the page saves what the events ask for and passes the new list back. The typed name and address are cleared
 * once the list has grown (the add was saved).
 */
const props = defineProps<{ printers: OuiPrinter[]; /** The id of the printer in use. */ active?: string; labels?: Partial<OuiPrinterLabels>;
  /** No more printers can be saved: the Add form is off. */ full?: boolean }>();
const emit = defineEmits<{ use: [id: string]; rename: [id: string, name: string]; remove: [id: string];
  add: [entry: { name: string; address: string }] }>();
const L = computed<OuiPrinterLabels>(() => ({ ...ouiText().printers, ...props.labels }));
const uid = useId();

const name = ref(''), address = ref('');
watch(() => props.printers.length, (n, was) => { if (n > was) name.value = address.value = ''; });
function add() { if (!props.full && address.value.trim()) emit('add', { name: cleanName(name.value), address: address.value.trim() }); }

const renaming = ref(''), newName = ref('');
function startRename(p: OuiPrinter) { renaming.value = p.id; newName.value = p.name; }
function rename(p: OuiPrinter) {
  const next = cleanName(newName.value);
  if (renaming.value && next && next !== p.name) emit('rename', p.id, next);
  renaming.value = '';
}

const removing = ref<OuiPrinter | null>(null);
function remove() { if (removing.value) emit('remove', removing.value.id); removing.value = null; }
</script>
<template>
  <ul v-if="printers.length" class="oui-printers" role="list" data-test="printers">
    <li v-for="p in printers" :key="p.id" class="oui-printer" :data-active="p.id === active || undefined">
      <template v-if="renaming === p.id">
        <InputText v-model="newName" maxlength="56" :aria-label="L.rename + ' ' + p.name" autofocus data-test="printer-name"
          @keydown.enter.prevent="rename(p)" @keydown.esc.stop="renaming = ''" @blur="rename(p)" />
      </template>
      <template v-else>
        <span class="oui-printer-id"><span class="oui-strong oui-truncate" :title="p.name">{{ p.name }}</span><span class="oui-meta oui-mono oui-truncate">{{ p.address }}</span></span>
        <OuiStatus v-if="p.id === active" state="ok" variant="plain" data-test="printer-active">{{ L.inUse }}</OuiStatus>
        <Button v-else size="small" severity="secondary" :label="L.use" data-test="printer-use" @click="emit('use', p.id)">
          <template #icon><OuiIcon :icon="check" :size="14" /></template></Button>
        <Button size="small" text rounded :aria-label="L.rename + ' ' + p.name" :title="L.rename" data-test="printer-rename" @click="startRename(p)">
          <template #icon><OuiIcon :icon="renameIcon" :size="15" /></template></Button>
        <Button size="small" text rounded severity="danger" :aria-label="L.remove + ' ' + p.name" :title="L.remove" data-test="printer-remove" @click="removing = p">
          <template #icon><OuiIcon :icon="trash" :size="15" /></template></Button>
      </template>
    </li>
  </ul>
  <OuiEmpty v-else compact :title="L.none" />

  <form class="oui-formsection-rows" data-test="printer-add" @submit.prevent="add">
    <OuiFormRow :label="L.name" :for="uid + 'n'"><InputText :id="uid + 'n'" v-model="name" maxlength="56" :placeholder="L.namePlaceholder" :disabled="full" /></OuiFormRow>
    <slot name="fields" />
    <OuiFormRow :label="L.address" :for="uid + 'a'">
      <InputText :id="uid + 'a'" v-model="address" class="oui-mono" :placeholder="L.addressPlaceholder" :disabled="full" data-test="printer-address" />
      <Button type="submit" size="small" :label="L.add" :disabled="full || !address.trim()" data-test="printer-add-btn">
        <template #icon><OuiIcon :icon="plus" :size="14" /></template></Button>
    </OuiFormRow>
    <slot name="after" />
  </form>

  <slot name="found" />

  <OuiConfirm :visible="!!removing" :title="L.removeTitle.replace('{name}', removing?.name ?? '')" :confirm-label="L.remove" :cancel-label="L.cancel" danger
    @update:visible="v => v || (removing = null)" @confirm="remove" />
</template>
<style>
.oui-printers { display: grid; flex: 1 0 100%; margin: 0; padding: var(--oui-s2) var(--oui-s4) 0; list-style: none; }
.oui-formrow .oui-printers { padding: 0; }
.oui-printer { display: flex; align-items: center; gap: var(--oui-s2); min-height: 48px; border-bottom: 1px solid var(--oui-border); }
.oui-printer:last-child { border-bottom: 0; }
.oui-printer > .p-inputtext { flex: 1 1 140px; min-width: 0; }
.oui-printer-id { display: grid; flex: 1 1 auto; min-width: 0; }
/* Only the name gives way: "In use" and the buttons keep their size, so the action column lines up row by row. */
.oui-printer > :not(.oui-printer-id, .p-inputtext) { flex: none; }
.oui-printer > [data-test='printer-use'], .oui-printer > [data-test='printer-active'] { min-width: 72px; justify-content: center; }
/* Where subgrid is supported every row shares one set of columns: "In use" and Use are one width in any language. */
@supports (grid-template-columns: subgrid) {
  .oui-printers { grid-template-columns: minmax(0, 1fr) repeat(3, auto); column-gap: var(--oui-s2); }
  .oui-printer { display: grid; grid-column: 1 / -1; grid-template-columns: subgrid; }
  .oui-printer > .p-inputtext { grid-column: 1 / -1; }
  .oui-printer > [data-test='printer-use'], .oui-printer > [data-test='printer-active'] { justify-self: stretch; width: auto; }
}
</style>
