<script setup lang="ts">
import { computed, nextTick, ref, useId, watch } from 'vue';
import Button from 'primevue/button';
import InputText from 'primevue/inputtext';
import OuiConfirm from './OuiConfirm.vue';
import OuiEmpty from './OuiEmpty.vue';
import OuiFormRow from './OuiFormRow.vue';
import OuiIcon from './OuiIcon.vue';
import OuiStatus from './OuiStatus.vue';
import { check, plus, rename as renameIcon, trash } from '../icons';
import { ouiText } from './locale';
import { cleanName, printerProblem, type OuiPrinter, type OuiPrinterEdit, type OuiPrinterLabels } from './printers';

/*
 * The body of a Settings > Printers page, inside an OuiFormSection: the saved printers (name, address, "In use" on the one
 * in use; Use, Edit, Remove after a question), then the Add form (name, the page's own #fields, address and Add, then the
 * page's own #after such as an optional API key), then #found: a "Find printers" row of the page's own, whose suggestions
 * can use the list's classes (`oui-printers`, `oui-printer`, `oui-printer-id`). It saves nothing: the page saves what the
 * events ask for and passes the new list back. The typed name and address are cleared once the list has grown.
 *
 * 5.17.1: Edit (replacing Rename) opens the printer's own form in its row: name, #fields, address, #after, Save and
 * Cancel. #fields and #after get `{ printer, values }`: `printer` is the one being edited (none in the Add form) and
 * `values` the form's extra values (the printer's `extra` in Edit, empty in Add): bind the page's fields to `values`,
 * and they come back in the `add` / `edit` payload. Both forms check the same things (an empty address, or name in Edit;
 * another printer with the name or the address; then the page's `validate`) and say what is wrong under the field.
 * `edit` sends `{ id, name, address, ...values }`; `rename` (id, name) still follows when the name changed, for pages
 * written before 5.17.1. Enter saves, Escape cancels.
 */
const props = defineProps<{ printers: OuiPrinter[]; /** The id of the printer in use. */ active?: string; labels?: Partial<OuiPrinterLabels>;
  /** No more printers can be saved: the Add form is off. */ full?: boolean;
  /** The page's own check after the list's own (an address it can't use): the sentence to show, or nothing. */
  validate?: (entry: { id?: string; name: string; address: string; [extra: string]: unknown }) => string | undefined | null }>();
const emit = defineEmits<{ use: [id: string]; rename: [id: string, name: string]; edit: [entry: OuiPrinterEdit]; remove: [id: string];
  add: [entry: { name: string; address: string; [extra: string]: unknown }] }>();
defineSlots<{ fields?(p: { printer?: OuiPrinter; values: Record<string, unknown> }): unknown; after?(p: { printer?: OuiPrinter; values: Record<string, unknown> }): unknown;
  found?(): unknown }>();
const L = computed<OuiPrinterLabels>(() => ({ ...ouiText().printers, ...props.labels }));
const uid = useId();

/** What is wrong with an entry, and under which field it is said (the page's own check goes under the address). */
type Problem = { field: 'name' | 'address'; text: string } | undefined;
function problem(entry: { id?: string; name: string; address: string; [extra: string]: unknown }): Problem {
  const code = printerProblem(props.printers, entry);
  if (code) return { field: code.startsWith('name') ? 'name' : 'address', text: L.value[code] };
  const text = props.validate?.(entry);
  return text ? { field: 'address', text } : undefined;
}

const name = ref(''), address = ref(''), addValues = ref<Record<string, unknown>>({}), addError = ref<Problem>();
watch(() => props.printers.length, (n, was) => { if (n > was) { name.value = address.value = ''; addValues.value = {}; addError.value = undefined; } });
watch([name, address], () => { addError.value = undefined; });
function add() {
  if (props.full) return;
  const entry = { ...addValues.value, name: cleanName(name.value), address: address.value.trim() };
  addError.value = problem(entry);
  if (!addError.value) emit('add', entry);
}

const editing = ref(''), draft = ref({ name: '', address: '' }), editValues = ref<Record<string, unknown>>({}), editError = ref<Problem>();
const editingPrinter = computed(() => props.printers.find(p => p.id === editing.value));
function startEdit(p: OuiPrinter) {
  editing.value = p.id; draft.value = { name: p.name, address: p.address }; editValues.value = { ...p.extra }; editError.value = undefined;
  nextTick(() => document.getElementById(uid + 'en')?.focus());
}
function cancelEdit() { const id = editing.value; editing.value = ''; nextTick(() => document.querySelector<HTMLElement>(`[data-printer="${CSS.escape(id)}"] [data-test="printer-edit"]`)?.focus()); }
watch(draft, () => { editError.value = undefined; }, { deep: true });
const list = ref<HTMLUListElement>();
watch(() => props.printers.map(p => p.id), ids => {
  if (editing.value && !editingPrinter.value) editing.value = '';
  // The save may finish after the question has returned focus to a row. Check it before Vue removes it.
  const focused = list.value?.querySelector<HTMLElement>(':scope > [data-printer]:focus-within')?.dataset.printer;
  if (focused !== undefined && !ids.includes(focused)) nextTick(afterRemove);
});
function save() {
  const p = editingPrinter.value; if (!p) return;
  const entry: OuiPrinterEdit = { ...editValues.value, id: p.id, name: cleanName(draft.value.name), address: draft.value.address.trim() };
  editError.value = problem(entry);
  if (editError.value) return;
  const extraChanged = Object.keys(editValues.value).some(k => editValues.value[k] !== p.extra?.[k]);
  if (entry.name !== p.name || entry.address !== p.address || extraChanged) emit('edit', entry);
  if (entry.name !== p.name) emit('rename', p.id, entry.name);
  cancelEdit();
}

// A refreshed list may reuse an id (even an array index). Only remove the printer the question named.
const removing = ref<Pick<OuiPrinter, 'id' | 'name' | 'address'> | null>(null);
const stillListed = computed(() => {
  const target = removing.value;
  return target && props.printers.some(p => p.id === target.id && p.name === target.name && p.address === target.address);
});
watch(stillListed, ok => { if (!ok) removing.value = null; });
function remove() { if (removing.value && stillListed.value) emit('remove', removing.value.id); removing.value = null; }
const addForm = ref<HTMLFormElement>();
function afterRemove() {
  if (document.activeElement === document.body) (addForm.value?.querySelector<HTMLElement>('input:enabled') ?? addForm.value)?.focus();
}
</script>
<template>
  <ul v-if="printers.length" ref="list" class="oui-printers" role="list" data-test="printers">
    <li v-for="p in printers" :key="p.id" class="oui-printer" :data-printer="p.id" :data-active="p.id === active || undefined" :data-editing="editing === p.id || undefined">
      <form v-if="editing === p.id" class="oui-printer-edit oui-formsection-rows" data-test="printer-edit-form" @submit.prevent="save" @keydown.esc.stop.prevent="cancelEdit">
        <OuiFormRow :label="L.name" :for="uid + 'en'" :error="editError?.field === 'name' ? editError.text : undefined">
          <InputText :id="uid + 'en'" v-model="draft.name" maxlength="56" data-test="printer-name" /></OuiFormRow>
        <slot name="fields" :printer="p" :values="editValues" />
        <OuiFormRow :label="L.address" :for="uid + 'ea'" :error="editError?.field === 'address' ? editError.text : undefined">
          <InputText :id="uid + 'ea'" v-model="draft.address" class="oui-mono" :placeholder="L.addressPlaceholder" data-test="printer-edit-address" autocomplete="off" autocorrect="off" autocapitalize="off" :spellcheck="false" /></OuiFormRow>
        <slot name="after" :printer="p" :values="editValues" />
        <div class="oui-printer-editactions">
          <Button type="button" size="small" severity="secondary" :label="L.cancel" data-test="printer-edit-cancel" @click="cancelEdit" />
          <Button type="submit" size="small" :label="L.save" data-test="printer-edit-save"><template #icon><OuiIcon :icon="check" :size="14" /></template></Button>
        </div>
      </form>
      <template v-else>
        <span class="oui-printer-id"><span class="oui-strong oui-truncate" :title="p.name">{{ p.name }}</span><span class="oui-meta oui-mono oui-truncate">{{ p.address }}</span></span>
        <OuiStatus v-if="p.id === active" state="ok" variant="plain" data-test="printer-active">{{ L.inUse }}</OuiStatus>
        <Button v-else size="small" severity="secondary" :label="L.use" data-test="printer-use" @click="emit('use', p.id)">
          <template #icon><OuiIcon :icon="check" :size="14" /></template></Button>
        <Button size="small" text rounded :aria-label="L.edit + ' ' + p.name" :title="L.edit" data-test="printer-edit" @click="startEdit(p)">
          <template #icon><OuiIcon :icon="renameIcon" :size="15" /></template></Button>
        <Button size="small" text rounded severity="danger" :aria-label="L.remove + ' ' + p.name" :title="L.remove" data-test="printer-remove" @click="removing = { id: p.id, name: p.name, address: p.address }">
          <template #icon><OuiIcon :icon="trash" :size="15" /></template></Button>
      </template>
    </li>
  </ul>
  <OuiEmpty v-else compact :title="L.none" />

  <form ref="addForm" tabindex="-1" class="oui-formsection-rows" data-test="printer-add" @submit.prevent="add">
    <OuiFormRow :label="L.name" :for="uid + 'n'" :error="addError?.field === 'name' ? addError.text : undefined">
      <InputText :id="uid + 'n'" v-model="name" maxlength="56" :placeholder="L.namePlaceholder" :disabled="full" data-test="printer-add-name" /></OuiFormRow>
    <slot name="fields" :values="addValues" />
    <OuiFormRow :label="L.address" :for="uid + 'a'" :error="addError?.field === 'address' ? addError.text : undefined">
      <InputText :id="uid + 'a'" v-model="address" class="oui-mono" :placeholder="L.addressPlaceholder" :disabled="full" data-test="printer-address" autocomplete="off" autocorrect="off" autocapitalize="off" :spellcheck="false" />
      <Button type="submit" size="small" :label="L.add" :disabled="full || !address.trim()" data-test="printer-add-btn">
        <template #icon><OuiIcon :icon="plus" :size="14" /></template></Button>
    </OuiFormRow>
    <slot name="after" :values="addValues" />
  </form>

  <slot name="found" />

  <OuiConfirm :visible="!!removing" :title="L.removeTitle.replace('{name}', () => removing?.name ?? '')" :confirm-label="L.remove" :cancel-label="L.cancel" danger
    @update:visible="v => v || (removing = null)" @confirm="remove" @closed="afterRemove" />
</template>
<style>
.oui-printers { display: grid; flex: 1 0 100%; margin: 0; padding: var(--oui-s2) var(--oui-s4) 0; list-style: none; }
.oui-formrow .oui-printers { padding: 0; }
.oui-printer { display: flex; align-items: center; gap: var(--oui-s2); min-height: 48px; border-bottom: 1px solid var(--oui-border); }
.oui-printer:last-child { border-bottom: 0; }
/* Edit: the row becomes the printer's form, as wide as the list, its rows flush with the Add form's. */
.oui-printer[data-editing] { display: block; padding-block: var(--oui-s2); }
.oui-printer-edit .oui-formrow { padding-inline: 0; }
.oui-printer-editactions { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: var(--oui-s2); padding-top: var(--oui-s1); }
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
