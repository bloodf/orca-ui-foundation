<script setup lang="ts">
import { ref } from 'vue';
import Button from '../../src/ui/Button.vue';
import { OuiAppBar, OuiBanner, OuiDetails, OuiDisclosure, OuiFormSection, OuiIcon, OuiMenu, OuiPanel, OuiPrinterList, OuiPrinterSelect, OuiSetpoint, OuiStatus } from '../../src/components';
import * as I from '../../src/icons';
import { MARKS } from '../marks';
import { param } from '../i18n';

// 5.16: the parts no other screen shows, with the foundation's own default texts (no labels passed, so ?lang=de etc.
// shows them in that language): printers with 1, 2 (same name) and 6 (long names), the picker in the app bar, compact
// banners, the disclosure, setpoint rows, secondary buttons, the menu. States: p1, p2, p6, p6-long (a long name in use).
const props = defineProps<{ state: string }>();
const NAMES = ['Kobra X', 'Garage Kobra S1 Combo with the enclosure and the long name', 'Workshop bench printer number three', 'Printer 4', 'Küche Drucker', 'Impressora da sala de estar do segundo andar'];
const n = Number(props.state.slice(1, 2)) || 2;
const names = n === 2 ? ['Kobra X', 'Kobra X'] : NAMES.slice(0, n);
const printers = ref(names.map((name, i) => ({ id: 'id' + i, name, address: `192.0.2.${10 + i}` })));
const sel = ref(props.state.includes('long') ? 'id1' : 'id0');
const tab = ref('dashboard'); const menu = ref<InstanceType<typeof OuiMenu>>();
const tabs = [{ value: 'dashboard', label: 'Dashboard', icon: I.dashboard }, { value: 'stock', label: 'Stock', icon: I.spool, count: 57 }, { value: 'files', label: 'Files', icon: I.files }, { value: 'settings', label: 'Settings', icon: I.settings }];
const items = [{ label: 'Rename', icon: I.rename, run() {} }, { label: 'Archive spool', icon: I.trash, danger: true, separator: true, run() {} }, { label: 'Disabled', disabled: true, run() {} }];
const heat = { set: 'Set', off: 'Turn off', target: 'Target', offText: 'off', at: 'at target' };
const open = ref(false);
</script>
<template>
  <OuiAppBar v-model="tab" name="Kobra Control" :tabs="tabs">
    <template #mark><span v-html="MARKS.kobra" /></template>
    <template #status><OuiStatus state="ok">Connected</OuiStatus></template>
    <template #actions>
      <OuiPrinterSelect v-model="sel" :printers="printers" size="small" data-test="bar-select" />
      <Button label="Stop" severity="danger" size="small"><template #icon><OuiIcon :icon="I.power" :size="14" /></template></Button>
    </template>
  </OuiAppBar>

  <div class="oui-page" style="padding: 12px 16px">
    <div class="oui-stack">
      <OuiBanner compact tone="warn" title="1 filament use is not confirmed" dismissible data-test="banner-compact">
        Spoolman did not answer when the print finished, so 12.4 g of PLA was not taken off spool #7. Review it before the next print.
        <template #actions><Button label="Review" severity="secondary" size="small"><template #icon><OuiIcon :icon="I.eye" :size="14" /></template></Button></template>
      </OuiBanner>
      <OuiBanner compact expanded tone="error" title="The printer refused the job" dismissible>
        <p>The file is for another nozzle size.</p><ol><li>Slice it again for 0.4 mm.</li><li>Send it again.</li></ol>
      </OuiBanner>
      <OuiBanner tone="info" title="A firmware update is ready for this printer, and the long title wraps on a phone" dismissible data-test="banner-actions">
        It installs when the printer is idle.
        <template #actions><Button label="Update now" size="small" /><Button label="Later" severity="secondary" size="small" /></template>
      </OuiBanner>

      <div class="oui-row">
        <OuiPrinterSelect v-model="sel" :printers="printers" data-test="select" />
        <OuiPrinterSelect v-model="sel" :printers="printers" disabled />
        <OuiPrinterSelect v-model="sel" :printers="printers" loading data-test="select-loading" />
      </div>

      <OuiFormSection id="printers" :icon="I.printer" tone="cobalt" title="Printers" description="Choose which saved printer drives.">
        <OuiPrinterList :printers="printers" :active="sel" @use="sel = $event" @remove="id => printers = printers.filter(p => p.id !== id)" />
      </OuiFormSection>

      <OuiPanel title="Controls" :icon="I.nozzle">
        <div class="oui-stack" style="padding: 8px 16px">
          <OuiSetpoint label="Nozzle" :icon="I.nozzle" name="nozzle" :current="219.6" :target="220" unit="°C" :digits="1" :min="0" :max="320" phase="target" :phase-label="heat.at"
            :history="[210, 215, 218, 220, 219, 220, 220, 219.6]" :set-label="heat.set" :off-label="heat.off" :target-label="heat.target" :off-text="heat.offText" input-label="Nozzle target" />
          <OuiSetpoint label="Bed" :icon="I.bed" name="bed" :current="60" :target="60" unit="°C" :digits="1" :min="0" :max="120" phase="target" :phase-label="heat.at"
            :set-label="heat.set" :off-label="heat.off" :target-label="heat.target" :off-text="heat.offText" input-label="Bed target" />
        </div>
      </OuiPanel>

      <OuiDisclosure v-model:open="open" title="More options" meta="3 set" data-test="disclosure" ><p class="oui-meta">Rotation, spacing and the plate to fill.</p></OuiDisclosure>
      <OuiDisclosure boxed open title="PLA · Generic" meta="1,240 g" :icon="I.spool"><p>Four spools, two opened.</p></OuiDisclosure>
      <OuiDisclosure boxed title="PETG · Basic, a group with a long name that has to wrap on a phone" meta="320 g" />

      <div class="oui-row">
        <Button label="Fill plate 2" severity="secondary" />
        <Button label="Disabled" severity="secondary" disabled />
        <Button label="Primary" />
        <Button label="Open menu" severity="secondary" aria-haspopup="menu" @click="menu?.isOpen ? menu.close(true) : menu?.open($event, items)" />
      </div>
      <OuiMenu ref="menu" label="Actions" />
      <OuiDetails label="Technical details" copy-label="Copy" copied-label="Copied" text="Traceback (most recent call last): ValueError: a very long line that goes on and on" />
      <OuiBanner tone="error" title="Could not read the printer" details="Error: ECONNREFUSED 192.0.2.10:18910" />
    </div>
  </div>
</template>
