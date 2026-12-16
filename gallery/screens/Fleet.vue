<script setup lang="ts">
import { ref } from 'vue';
import Button from '../../src/ui/Button.vue';
import { OuiFleet, OuiIcon, OuiPageHeader, type OuiFleetLabels, type OuiFleetPrinter } from '../../src/components';
import { pause } from '../../src/icons';
import { t } from '../i18n';

// MOCK — 5.23: every saved printer at once. The pictures are drawn stand-ins for camera snapshots.
// state=farm: twelve printers, dense, sorted, with the summary bar.
const props = defineProps<{ state: string }>();
const picture = (bg: string, fg: string) => 'data:image/svg+xml,' + encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 90"><rect width="160" height="90" fill="${bg}"/><rect x="40" y="62" width="80" height="6" fill="${fg}"/><rect x="66" y="40" width="28" height="22" rx="2" fill="${fg}" opacity=".7"/></svg>`);
const labels: OuiFleetLabels = { open: t('Open', 'Abrir'), inUse: t('In use', 'Em uso'), noPicture: t('No camera picture', 'Sem imagem da câmera'),
  picture: t('Camera picture of {name}', 'Imagem da câmera de {name}'), label: t('Printers', 'Impressoras'), summary: t('Printers by state', 'Impressoras por estado') };
const temps = (nozzle: string, bed: string) => [{ label: t('Nozzle', 'Bico'), value: nozzle }, { label: t('Bed', 'Mesa'), value: bed }];
const active = ref('printer-1');
const printers = (): OuiFleetPrinter[] => ([
  { id: 'printer-1', name: 'Bench U1', address: '192.0.2.10', state: 'busy', stateLabel: t('Printing', 'Imprimindo'), file: 'benchy_PLA_0.2mm_1h20m.gcode',
    progress: 42, left: t('1 h 12 min left', 'faltam 1 h 12 min'), facts: temps('220 / 220 °C', '60 / 60 °C'), image: picture('#3a3f44', '#c9ced2') },
  { id: 'printer-2', name: 'Garage U1', address: '192.0.2.11', state: 'pending', stateLabel: t('Paused', 'Pausada'), file: 'bracket_PETG.gcode',
    progress: 77, left: t('18 min left', 'faltam 18 min'), facts: temps('180 / 0 °C', '70 / 70 °C'), image: picture('#2f3236', '#9aa1a6') },
  { id: 'printer-3', name: 'Office U1', address: '192.0.2.12', state: 'ok', stateLabel: t('Ready', 'Pronta'), facts: temps('24 °C', '23 °C'), image: picture('#43484d', '#d8dcdf') },
  { id: 'printer-4', name: 'Lab printer with a long name', address: '192.0.2.13', state: 'offline', stateLabel: t('Offline', 'Desconectada') },
] as OuiFleetPrinter[]).flatMap(p => props.state === 'farm' ? [1, 2, 3].map(n => ({ ...p, id: p.id + '-' + n, name: p.name + ' ' + n })) : [p])
  .map(p => ({ ...p, active: p.id === active.value || p.id === active.value + '-1' }));
</script>
<template>
  <main class="oui-page">
    <OuiPageHeader :title="t('Printers', 'Impressoras')" />
    <OuiFleet :printers="printers()" :labels="labels" summary :sort="state === 'farm'" :dense="state === 'farm'" @open="active = $event">
      <template #actions="{ printer }">
        <Button v-if="printer.state === 'busy'" size="small" severity="secondary" text :label="t('Pause', 'Pausar')">
          <template #icon><OuiIcon :icon="pause" :size="14" /></template></Button>
      </template>
    </OuiFleet>
  </main>
</template>
