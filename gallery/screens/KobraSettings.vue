<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import Button from '../../src/ui/Button.vue';
import InputNumber from '../../src/ui/InputNumber.vue';
import InputText from '../../src/ui/InputText.vue';
import Select from '../../src/ui/Select.vue';
import ToggleSwitch from '../../src/ui/ToggleSwitch.vue';
import { OuiBanner, OuiFormRow, OuiFormSection, OuiIcon, OuiKeyValue, OuiPrinterList, OuiSaveBar, OuiSettingsPages, OuiStatus, OuiToastHost, useToast, type OuiPrinter, type OuiPrinterEdit } from '../../src/components';
import { UI_VERSION } from '../../src';
import * as I from '../../src/icons';
import { t } from '../i18n';
import PrinterBar from '../v5/PrinterBar.vue';

// MOCK — Kobra Control settings: section tabs, one section at a time, one save bar (OuiSettingsPages, OuiSaveBar).
// state: '' (two fields changed) | 'clean' (nothing to save: Save and Discard are off) | 'stack' (a small plugin's
// settings: every section on one page, no list) | 'banner' (a banner over the page that leaves after a moment: the
// save bar follows the page back down) | 'home' (#booking, a group inside the Spoolman page, is in the address: the page opens at it
// through `home`).
const props = defineProps<{ state: string }>();
// A toast while the save bar is up: the stack sits above the bar (OuiSettings lifts it), never under it.
const toast = useToast();
onMounted(() => toast.show({ tone: 'success', title: t('Certificate found.', 'Certificado encontrado.'), body: 'Anycubic Slicer Next', timeout: 0 }));
if (props.state === 'home') location.hash = 'booking'; // before OuiSettingsPages mounts, as a link to the group would
// 5.17.1: printers-edit (the in-use printer's Edit form, its address changed), printers-error (the address of another
// printer: the inline message), printers-remove (the question for the printer in use). The page opens at Printers.
const printerState = props.state.startsWith('printers') ? props.state : '';
if (printerState) location.hash = 'printers';
const home = props.state === 'home' ? { booking: 'spoolman' } : undefined;
const sections = [
  { id: 'connection', label: t('Connection', 'Conexão'), icon: I.link },
  { id: 'printers', label: t('Printers', 'Impressoras'), icon: I.printer },
  { id: 'certificate', label: t('Certificate', 'Certificado'), icon: I.shieldCheck },
  { id: 'print', label: t('Print setup', 'Preparo da impressão'), icon: I.printer },
  { id: 'camera', label: t('Camera', 'Câmera'), icon: I.camera, state: 'warn' as const },
  { id: 'spoolman', label: 'Spoolman', icon: I.spoolman },
  { id: 'interface', label: t('Interface', 'Interface'), icon: I.languages },
  { id: 'about', label: t('About', 'Sobre'), icon: I.info },
];
const name = ref('Bench Kobra'); const host = ref('192.0.2.50'); const language = ref('auto'); const refresh = ref(30);
// What is stored: the two fields differ from it unless state=clean.
const stored = ref(props.state === 'clean' ? { name: name.value, host: host.value } : { name: 'Kobra', host: '192.0.2.49' });
const changed = computed(() => [name.value !== stored.value.name && t('Printer name', 'Nome da impressora'), host.value !== stored.value.host && t('Address', 'Endereço')].filter(Boolean).join(', '));
const waiting = ref(props.state === 'banner');
onMounted(() => { if (waiting.value) setTimeout(() => { waiting.value = false; }, 700); });
const leveling = ref(true); const vibration = ref(true); const camera = ref(true); const ffmpeg = ref('');
// Settings > Printers (OuiPrinterList): two saved, the first in use; #found holds the page's own "Find printers" row.
// Each printer has a page field of its own (how it connects), in the Add and Edit forms through the slots' `values`.
const printers = ref<OuiPrinter[]>([{ id: 'a', name: 'Bench Kobra', address: '192.0.2.10', extra: { mode: 'lan' } }, { id: 'b', name: 'Garage Kobra', address: '192.0.2.11', extra: { mode: 'cloud' } }]);
const inUse = ref('a');
const modes = [{ value: 'lan', label: t('Local network', 'Rede local') }, { value: 'cloud', label: t('Anycubic cloud', 'Nuvem da Anycubic') }];
const validHost = (e: { address: string }) => /^[\w.-]+(:\d+)?$/.test(e.address) ? undefined : t('Type an IP address or a host name.', 'Digite um endereço IP ou um nome na rede.');
function saveEdit(e: OuiPrinterEdit) { const { id, name, address, ...extra } = e; printers.value = printers.value.map(p => p.id === id ? { id, name, address, extra: { ...p.extra, ...extra } } : p); }
onMounted(async () => {
  if (!printerState) return;
  await new Promise(r => setTimeout(r, 60));
  const row = document.querySelector<HTMLElement>('[data-printer="a"]');
  if (printerState === 'printers-remove') { row?.querySelector<HTMLElement>('[data-test="printer-remove"]')?.click(); return; }
  row?.querySelector<HTMLElement>('[data-test="printer-edit"]')?.click();
  await new Promise(r => setTimeout(r, 60));
  const field = document.querySelector<HTMLInputElement>('[data-test="printer-edit-address"]');
  if (field) { field.value = printerState === 'printers-error' ? '192.0.2.11' : '192.0.2.20'; field.dispatchEvent(new Event('input')); }
  if (printerState === 'printers-error') { await new Promise(r => setTimeout(r, 30)); document.querySelector<HTMLElement>('[data-test="printer-edit-save"]')?.click(); }
});
const spoolman = ref('http://192.0.2.10:7912'); const auto = ref(true); const report = ref(true);
</script>

<template>
  <PrinterBar plugin="kobra" tab="settings" state="ok" :state-label="t('Connected', 'Conectada')" />
  <div v-if="state === 'banner'" style="padding: 12px 16px 0"><OuiBanner :show="waiting" tone="info" :title="t('Saving: waiting for the plugin…', 'Salvando: aguardando o plugin…')" data-test="waiting" /></div>
  <OuiSettingsPages :sections="sections" :nav-label="t('Settings sections', 'Seções dos ajustes')" :back-label="t('Back', 'Voltar')" :error-label="t('has an error', 'tem um erro')" :layout="state === 'stack' ? 'stack' : undefined" :home="home">
    <div class="oui-stack">
      <OuiFormSection id="connection" :icon="I.link" tone="cobalt" :title="t('Connection', 'Conexão')"
        :description="t('Kobra Control talks to the printer on your network. It never uses the cloud.', 'O Kobra Control fala com a impressora pela sua rede. Nunca usa a nuvem.')">
        <template #status><OuiStatus state="ok">{{ t('Answering · firmware 1.0', 'Respondendo · firmware 1.0') }}</OuiStatus></template>
        <OuiFormRow :label="t('Printer name', 'Nome da impressora')" for="ks-name"><InputText id="ks-name" v-model="name" /></OuiFormRow>
        <OuiFormRow :label="t('Address', 'Endereço')" for="ks-host" :hint="t('IP address or host name', 'Endereço IP ou nome na rede')">
          <InputText id="ks-host" v-model="host" class="oui-mono" /><Button :label="t('Test', 'Testar')" severity="secondary"><template #icon><OuiIcon :icon="I.plug" :size="14" /></template></Button>
        </OuiFormRow>
      </OuiFormSection>

      <OuiFormSection id="printers" :icon="I.printer" tone="cobalt" :title="t('Printers', 'Impressoras')" :description="t('Choose which saved printer Kobra Control drives.', 'Escolha qual impressora salva o Kobra Control controla.')">
        <OuiPrinterList :printers="printers" :active="inUse" @use="inUse = $event" @remove="id => printers = printers.filter(p => p.id !== id)"
          :validate="validHost" @edit="saveEdit"
          @add="({ name, address, ...extra }) => printers = [...printers, { id: String(Date.now()), name, address, extra }]">
          <template #after="{ values }">
            <OuiFormRow :label="t('Connection', 'Conexão')"><Select v-model="values.mode" :options="modes" option-label="label" option-value="value" :placeholder="modes[0].label" /></OuiFormRow>
          </template>
          <template #found>
            <OuiFormRow :label="t('Found printers', 'Impressoras encontradas')" stacked>
              <ul class="oui-printers" role="list"><li class="oui-printer"><span class="oui-printer-id"><span class="oui-strong oui-truncate">Kobra X</span><span class="oui-meta oui-mono oui-truncate">192.0.2.12</span></span>
                <Button size="small" severity="secondary" :label="t('Add printer', 'Adicionar impressora')"><template #icon><OuiIcon :icon="I.plus" :size="14" /></template></Button></li></ul>
            </OuiFormRow>
          </template>
        </OuiPrinterList>
      </OuiFormSection>

      <OuiFormSection id="certificate" :icon="I.shieldCheck" tone="teal" :title="t('Certificate', 'Certificado')"
        :description="t('The printer only accepts a connection signed with Anycubic\'s certificate, read from a slicer installed on this computer.', 'A impressora só aceita conexões assinadas com o certificado da Anycubic, lido de um fatiador instalado neste computador.')">
        <template #status><OuiStatus state="ok">{{ t('Found', 'Encontrado') }}</OuiStatus></template>
        <OuiFormRow :label="t('Source', 'Origem')"><span>Anycubic Slicer Next</span><Button :label="t('Look again', 'Procurar de novo')" severity="secondary"><template #icon><OuiIcon :icon="I.search" :size="14" /></template></Button></OuiFormRow>
      </OuiFormSection>

      <OuiFormSection id="print" :icon="I.printer" :title="t('Print setup', 'Preparo da impressão')"
        :description="t('Defaults for prints sent from OrcaSlicer. You can change them for one print in the print window.', 'Padrões para impressões enviadas do OrcaSlicer. Dá para mudar em uma impressão na janela de envio.')">
        <OuiFormRow :label="t('Auto bed leveling', 'Nivelamento automático')" for="ks-level"><ToggleSwitch v-model="leveling" input-id="ks-level" /></OuiFormRow>
        <OuiFormRow :label="t('Vibration compensation', 'Compensação de vibração')" for="ks-vib"><ToggleSwitch v-model="vibration" input-id="ks-vib" /></OuiFormRow>
      </OuiFormSection>
    </div>

    <div class="oui-stack">
      <OuiFormSection id="camera" :icon="I.camera" tone="sky" :title="t('Camera', 'Câmera')">
        <template #status><OuiStatus state="warn">{{ t('ffmpeg not found', 'ffmpeg não encontrado') }}</OuiStatus></template>
        <OuiFormRow :label="t('Show the camera', 'Mostrar a câmera')" for="ks-cam"><ToggleSwitch v-model="camera" input-id="ks-cam" /></OuiFormRow>
        <OuiFormRow :label="t('ffmpeg program', 'Programa ffmpeg')" for="ks-ffmpeg" :hint="t('Leave empty to search the system', 'Deixe vazio para procurar no sistema')"
          :error="t('No ffmpeg on this computer. Install it or give its path.', 'Não há ffmpeg neste computador. Instale ou informe o caminho.')">
          <InputText id="ks-ffmpeg" v-model="ffmpeg" class="oui-mono" placeholder="/opt/homebrew/bin/ffmpeg" invalid /><Button :label="t('Choose…', 'Escolher…')" severity="secondary"><template #icon><OuiIcon :icon="I.folder" :size="14" /></template></Button>
        </OuiFormRow>
      </OuiFormSection>

      <OuiFormSection id="spoolman" :icon="I.spoolman" tone="magenta" title="Spoolman"
        :description="t('Links slots to spools and books the filament each print used.', 'Vincula slots a bobinas e registra o filamento usado em cada impressão.')">
        <template #status><OuiStatus state="ok">{{ t('Same as Spooler', 'O mesmo do Spooler') }}</OuiStatus></template>
        <div v-if="state === 'home'" id="booking"><h3 class="oui-panel-title">{{ t('Booking', 'Registro') }}</h3></div>
        <OuiFormRow :label="t('Use Spooler\'s address', 'Usar o endereço do Spooler')" for="ks-auto"><ToggleSwitch v-model="auto" input-id="ks-auto" /></OuiFormRow>
        <OuiFormRow :label="t('Spoolman address', 'Endereço do Spoolman')" for="ks-spoolman"><InputText id="ks-spoolman" v-model="spoolman" class="oui-mono" :disabled="auto" /></OuiFormRow>
        <OuiFormRow :label="t('Book filament use', 'Registrar consumo de filamento')" for="ks-report" :hint="t('When a print finishes', 'Quando a impressão termina')"><ToggleSwitch v-model="report" input-id="ks-report" /></OuiFormRow>
        <OuiFormRow :label="t('Read the stock every', 'Ler o estoque a cada')" for="ks-refresh"><InputNumber v-model="refresh" input-id="ks-refresh" :min="5" :max="600" suffix=" s" /></OuiFormRow>
      </OuiFormSection>

      <OuiFormSection id="interface" :icon="I.languages" tone="neutral" :title="t('Interface', 'Interface')">
        <OuiFormRow :label="t('Language', 'Idioma')" for="ks-lang">
          <Select v-model="language" input-id="ks-lang" option-label="label" option-value="value"
            :options="[{ value: 'auto', label: t('Same as OrcaSlicer', 'O mesmo do OrcaSlicer') }, { value: 'en', label: 'English' }, { value: 'pt_BR', label: 'Português (Brasil)' }]" />
        </OuiFormRow>
      </OuiFormSection>

      <OuiFormSection id="about" :icon="I.info" tone="neutral" :title="t('About', 'Sobre')">
        <div class="ks-about">
          <OuiKeyValue :items="[{ label: 'Kobra Control', value: '0.2.0' }, { label: t('Interface kit', 'Kit de interface'), value: UI_VERSION }, { label: 'Spooler', value: '0.20.1' }]" />
          <Button :label="t('Licences', 'Licenças')" severity="secondary" text size="small"><template #icon><OuiIcon :icon="I.external" :size="14" /></template></Button>
        </div>
      </OuiFormSection>
    </div>

    <template #footer>
      <OuiSaveBar :dirty="!!changed" :changed="changed" :labels="{ unsaved: t('Unsaved changes', 'Alterações não salvas'), discard: t('Discard', 'Descartar'), save: t('Save settings', 'Salvar ajustes') }"
        @save="stored = { name, host }" @discard="name = stored.name; host = stored.host" />
    </template>
  </OuiSettingsPages>
  <OuiToastHost :close-label="t('Close', 'Fechar')" />
</template>

<style>
.ks-about { display: flex; flex-wrap: wrap; align-items: flex-end; justify-content: space-between; gap: var(--oui-s3); padding: var(--oui-s3) var(--oui-s4) var(--oui-s4); }
</style>
