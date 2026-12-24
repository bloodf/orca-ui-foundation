// Synthetic panel data. Use the shipped styles and controls, with no app, storage or bridge.
import { createApp, reactive, ref, h } from 'vue';
import { palette } from '../../src';
import Dialog from '../../src/ui/Dialog.vue';
import DataTable from '../../src/ui/DataTable.vue';
import Column from '../../src/ui/Column.vue';
import '../../src/base.css';
import { useFileBackend } from '../../src/components/fileBackend';
import OuiAppBar from '../../src/components/OuiAppBar.vue';
import OuiFileBrowser from '../../src/components/OuiFileBrowser.vue';
import OuiMenu from '../../src/components/OuiMenu.vue';
import OuiConfirm from '../../src/components/OuiConfirm.vue';
import OuiPrinterList from '../../src/components/OuiPrinterList.vue';
import OuiSpoolPick from '../../src/components/OuiSpoolPick.vue';

const labels = {
  folders: 'Folders', files: 'Files', name: 'Name', size: 'Size', modified: 'Changed', selectAll: 'All', select: n => 'Select ' + n,
  items: n => n + ' files', selected: n => n + ' selected', clear: 'Clear', moveTo: 'Move to', remove: 'Delete',
  removeTitle: n => 'Delete ' + n + '?', removeText: 'Gone.', andMore: n => '+' + n, cancel: 'Keep', empty: 'Empty',
  loading: 'Loading', nothingSelected: 'None', removeFolderTitle: name => 'Delete ' + name + '?',
};
const spoolLabels = { label: 'Colour', spools: '{n} spools', noColour: 'None', choose: 'Choose a spool', unknown: 'Unknown', empty: 'Empty', search: 'Find' };
const button = (id, onClick) => h('button', { id, type: 'button', onClick }, id);
const menu = ref();
const events = window.received = [];
const record = name => (...args) => events.push([name, ...JSON.parse(JSON.stringify(args))]);
const fileMenu = () => [
  { id: 'first', label: 'Unavailable', disabled: true, run: record('disabled') },
  { id: 'copy', label: 'Download', disabled: s.allOff, run: record('copy') },
  { id: 'skip', label: 'Unavailable too', disabled: true, run: record('disabled') },
];
const s = window.state = reactive({
  files: ['alpha', 'beta', 'gamma'].map(id => ({ id, name: id + '.gcode' })), selected: [],
  folder: 'root', folders: [{ id: 'root', name: 'Root' }, { id: 'one', parent: 'root', name: 'One' }, { id: 'two', parent: 'root', name: 'Two' }],
  printers: ['East', 'West'].map((name, i) => ({ id: 'p' + i, name, address: '192.0.2.' + (i + 1) })),
  spools: [1, 2, 3].map(id => ({ id, name: 'Roll ' + id, colour: id === 3 ? '#008844' : '#d00000', remaining: 500 - id })),
  busy: false, readonly: false, allOff: false, loading: false, open: false, outer: false, trigger: true, title: 'Delete item?',
  confirmLabel: 'Delete', cancelLabel: 'Keep', rows: ['One', 'Two', 'Three'].map((name, i) => ({ id: i + 1, name })), selection: null, mode: 'single',
  ...window.initial,
});
// Same binding as the Files panel, with an explicitly released local operation instead of a printer.
const backend = window.panel === 'backend' && (window.storageFixture = useFileBackend({
  list: async () => [...s.files],
  async remove(ids, folder) {
    record('remove')(ids, folder);
    await new Promise(resolve => { window.finishDelete = resolve; });
    s.files = s.files.filter(f => !ids.includes(f.id));
  },
}, { onError: record('error') }));
const panels = {
  appbar: () => h(OuiAppBar, { name: 'Kobra Control', modelValue: s.tab === null ? undefined : s.tab ?? '0', 'onUpdate:modelValue': v => { s.tab = v; },
    tabs: ['Dashboard', 'Files', 'Filament', 'Settings'].map((label, i) => ({ label, value: String(i) })) },
    { status: () => h('span', { class: 'oui-status' }, 'Connected'), actions: () => button('printer', record('printer')) }),
  table: () => h(DataTable, { value: s.rows, selection: s.selection, selectionMode: s.mode, dataKey: s.dataKey,
    'onUpdate:selection': v => { s.selection = v; } }, () => h(Column, { field: 'name', header: 'Name' })),
  backend: () => h(OuiFileBrowser, { ...backend.props, labels, onDelete: backend.on.delete,
    'onUpdate:selected': backend.on['update:selected'], onOpen: record('open') }),
  files: () => h(OuiFileBrowser, {
    files: s.files, selected: s.selected, labels: { ...labels, ...s.labels }, readonly: s.readonly || s.selected.some(id => id === s.protectedId), busy: s.busy, loading: s.loading,
    folders: s.folders, folder: s.folder, renamable: true, foldersMovable: true, foldersRemovable: true, fileMenu,
    'onUpdate:selected': ids => { s.selected = ids; }, 'onUpdate:folder': id => { s.folder = id; },
    onDelete: record('delete'), onMove: record('move'), onDeleteFolder: record('delete-folder'), onOpen: record('open'),
  }),
  storage: () => [
    h(OuiFileBrowser, { files: s.files, selected: s.selected, labels, fill: true }, {
      toolbar: () => [
        h('span', { role: 'group', 'aria-label': 'Storage', style: { display: 'inline-flex', whiteSpace: 'nowrap' } },
          ['Printer storage', 'Local storage', 'Removable storage'].map(label => h('button', { type: 'button', onClick: record('storage') }, label))),
        h('input', { type: 'search', 'aria-label': 'Search' }),
      ],
      actions: () => button('print', () => { s.open = true; }),
    }),
    h(Dialog, { visible: s.open, modal: true, header: 'Start print?', 'onUpdate:visible': v => { s.open = v; } }),
  ],
  printers: () => h(OuiPrinterList, { printers: s.printers, active: 'p0', full: s.full, onRemove: id => {
    record('remove')(id);
    if (!s.delayed) s.printers = s.printers.filter(p => p.id !== id);
  } }),
  pick: () => h(OuiSpoolPick, { spools: s.spools, labels: spoolLabels, onPick: record('pick'), onClose: () => { record('close')(); s.outer = false; } }),
  confirm: () => [
    s.lead && h('p', { style: { overflowWrap: 'anywhere' } }, s.lead),
    s.trigger && button('ask', () => { s.open = true; }),
    h(OuiConfirm, { visible: s.open, danger: true, busy: s.busy, title: s.title,
      confirmLabel: s.confirmLabel, cancelLabel: s.cancelLabel,
      'onUpdate:visible': v => { s.open = v; }, onConfirm: () => { record('confirm')(); s.busy = true; },
      onCancel: record('cancel'), onClosed: record('closed') }, () => s.body || 'This cannot be undone.'),
  ],
  menu: () => [
    button('actions', e => menu.value.open(e, fileMenu())),
    h(OuiMenu, { ref: menu, label: 'Actions' }),
  ],
};
const panel = panels[window.panel];
const render = () => s.nested ? [
  button('launch', () => { s.outer = true; }),
  h(Dialog, { visible: s.outer, modal: true, header: 'Panel', style: { width: '90vw' },
    'onUpdate:visible': v => { record('outer')(v); s.outer = v; } }, { default: panel }),
] : panel();
for (const [role, colour] of Object.entries(palette.light))
  document.documentElement.style.setProperty('--oui-' + role.replace(/[A-Z]/g, c => '-' + c.toLowerCase()), colour);
document.body.className = 'orca-ui';
createApp(() => [render(), button('outside', record('outside'))]).mount('#app');
