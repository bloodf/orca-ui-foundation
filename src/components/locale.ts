import { ref } from 'vue';
import type { OuiDashboardLabels } from './OuiDashboard.vue';
import type { OuiFolderNameError } from './OuiFileBrowser.vue';
import type { OuiPrinterLabels } from './printers';

/*
 * The language of the foundation's own default texts (Close, Details, Back, the printer list, the dashboard's layout
 * bar, the file browser's folder texts): every language a plugin of the family ships. A label the page passes always
 * wins; these are what a page gets for a label it leaves out, so a forgotten one is in the page's language, not English.
 *
 * installOrcaUI(app, locale) sets it, and from then on it follows the page's <html lang> (a plugin that switches
 * language at run time sets that already); setOuiLocale(tag) sets it from code. Tags are read loosely: "pt_BR", "pt",
 * "zh_CN", "zh-TW", "de-AT", "fr-CA" all name a language here; anything else is English.
 */
export const OUI_LOCALES = ['en', 'pt-BR', 'es', 'de', 'zh-CN', 'pl', 'cs', 'ru', 'it', 'fr'] as const;
export type OuiLocale = typeof OUI_LOCALES[number];

const BY_LANGUAGE: Record<string, OuiLocale> = { en: 'en', pt: 'pt-BR', es: 'es', de: 'de', zh: 'zh-CN', pl: 'pl', cs: 'cs', ru: 'ru', it: 'it', fr: 'fr' };
/** The family language a tag names ("pt_BR" → "pt-BR", "de-AT" → "de"), or undefined. */
export function ouiLocaleOf(tag: string | null | undefined): OuiLocale | undefined {
  return tag ? BY_LANGUAGE[tag.trim().toLowerCase().split(/[-_]/)[0]] : undefined;
}

/** The current language of the default texts (reactive). */
export const ouiLocale = ref<OuiLocale>('en');
/** Sets the language of the default texts; a tag naming no family language means English. */
export function setOuiLocale(tag: string | null | undefined): void { ouiLocale.value = ouiLocaleOf(tag) ?? 'en'; }

let following = false;
/** installOrcaUI's part: start from `locale` (or the page's <html lang> when the page installs with plain "en") and follow <html lang> from then on. */
export function followPageLocale(locale: string): void {
  if (typeof document === 'undefined') { setOuiLocale(locale); return; }
  const html = document.documentElement;
  const page = ouiLocaleOf(html.lang);
  setOuiLocale(ouiLocaleOf(locale) === 'en' && page ? page : locale);
  if (following || typeof MutationObserver === 'undefined') return;
  following = true;
  new MutationObserver(() => { const next = ouiLocaleOf(html.lang); if (next) ouiLocale.value = next; })
    .observe(html, { attributes: true, attributeFilter: ['lang'] });
}

export interface OuiCommonText { details: string; close: string; back: string; notifications: string; more: string; less: string; /** A value that isn't known (OuiReadout's dash, read aloud). */ unknown: string }
export interface OuiFileText { newFolder: string; rename: string; refresh: string; name: string; move: string; listView: string; gridView: string; removeFolderText: string;
  removeFolderTitle: (name: string) => string; folderError: Record<OuiFolderNameError, string> }
export interface OuiText { common: OuiCommonText; printers: OuiPrinterLabels; files: OuiFileText; dashboard: Required<OuiDashboardLabels> }

const ADDRESS = '192.0.2.10';

export const OUI_TEXT: Record<OuiLocale, OuiText> = {
  en: {
    common: { details: 'Details', close: 'Close', back: 'Back', notifications: 'Notifications', more: 'More', less: 'Less', unknown: 'Unknown' },
    printers: { printer: 'Printer', inUse: 'In use', use: 'Use', rename: 'Rename', remove: 'Remove', removeTitle: 'Remove {name}?', cancel: 'Cancel',
      none: 'No saved printers', name: 'Name', namePlaceholder: 'Printer', address: 'Printer address', addressPlaceholder: ADDRESS, add: 'Add printer',
      edit: 'Edit', save: 'Save', nameEmpty: 'Type a name.', addressEmpty: 'Type the printer’s address.', nameTaken: 'Another printer has this name.', addressTaken: 'Another printer has this address.' },
    files: { newFolder: 'New folder', rename: 'Rename', refresh: 'Refresh', name: 'Name', move: 'Move', listView: 'List', gridView: 'Grid', removeFolderText: 'Everything in it is deleted too. This can’t be undone.',
      removeFolderTitle: n => `Delete ${n}?`,
      folderError: { empty: 'Type a name.', invalid: "A name can't contain / or be . or ..", spaces: "A name can't start or end with a space.",
        long: 'A name has at most 255 characters.', taken: 'This folder already has one with that name.' } },
    dashboard: {
      toolbar: 'Dashboard layout', layout: 'Layout', edit: 'Edit layout', save: 'Save layout', cancel: 'Cancel', add: 'Add widget', addTitle: 'Widgets', added: 'On the dashboard', close: 'Close',
      newLayout: 'New layout', rename: 'Rename layout', remove: 'Delete layout', reset: 'Reset to default', create: 'Create', apply: 'Rename', keep: 'Keep it',
      removeAsk: name => `Delete the layout “${name}”? This cannot be undone.`, nameEmpty: 'Type a name.', nameTaken: 'Another layout has this name.',
      settings: w => `${w} settings`, removeWidget: w => `Remove ${w}`, widget: w => `${w}: drag to move, arrow keys move, Shift and arrow keys resize, Delete removes`,
      place: (w, x, y, cw, ch) => `${w}: column ${x}, row ${y}, ${cw} by ${ch}`, removed: w => `${w} removed`,
      hint: 'Drag a widget to move it and its edges or corners to resize it. Keyboard: arrow keys move, Shift and arrow keys resize, Delete removes.',
      narrow: 'Widen the window to edit the layout.', empty: 'No widgets on this layout. Edit the layout to add some.', maximize: 'Maximise', restore: 'Restore', layoutMenu: 'Layout actions',
    },
  },
  'pt-BR': {
    common: { details: 'Detalhes', close: 'Fechar', back: 'Voltar', notifications: 'Notificações', more: 'Mais', less: 'Menos', unknown: 'Desconhecido' },
    printers: { printer: 'Impressora', inUse: 'Em uso', use: 'Usar', rename: 'Renomear', remove: 'Remover', removeTitle: 'Remover {name}?', cancel: 'Cancelar',
      none: 'Nenhuma impressora salva', name: 'Nome', namePlaceholder: 'Impressora', address: 'Endereço da impressora', addressPlaceholder: ADDRESS, add: 'Adicionar impressora',
      edit: 'Editar', save: 'Salvar', nameEmpty: 'Digite um nome.', addressEmpty: 'Digite o endereço da impressora.', nameTaken: 'Outra impressora já tem este nome.', addressTaken: 'Outra impressora já tem este endereço.' },
    files: { newFolder: 'Nova pasta', rename: 'Renomear', refresh: 'Atualizar', name: 'Nome', move: 'Mover', listView: 'Lista', gridView: 'Grade', removeFolderText: 'Tudo o que está dentro também é excluído. Isso não pode ser desfeito.',
      removeFolderTitle: n => `Excluir ${n}?`,
      folderError: { empty: 'Digite um nome.', invalid: 'Um nome não pode conter / nem ser . ou ..', spaces: 'Um nome não pode começar nem terminar com espaço.',
        long: 'Um nome tem no máximo 255 caracteres.', taken: 'Esta pasta já tem um item com esse nome.' } },
    dashboard: {
      toolbar: 'Layout do painel', layout: 'Layout', edit: 'Editar layout', save: 'Salvar layout', cancel: 'Cancelar', add: 'Adicionar widget', addTitle: 'Widgets', added: 'No painel', close: 'Fechar',
      newLayout: 'Novo layout', rename: 'Renomear layout', remove: 'Excluir layout', reset: 'Restaurar o padrão', create: 'Criar', apply: 'Renomear', keep: 'Manter',
      removeAsk: name => `Excluir o layout “${name}”? Isso não pode ser desfeito.`, nameEmpty: 'Digite um nome.', nameTaken: 'Já existe um layout com este nome.',
      settings: w => `Configurações de ${w}`, removeWidget: w => `Remover ${w}`, widget: w => `${w}: arraste para mover; as setas movem, Shift e setas redimensionam, Delete remove`,
      place: (w, x, y, cw, ch) => `${w}: coluna ${x}, linha ${y}, ${cw} por ${ch}`, removed: w => `${w} removido`,
      hint: 'Arraste um widget para movê-lo e as bordas ou os cantos para redimensioná-lo. Teclado: as setas movem, Shift e setas redimensionam, Delete remove.',
      narrow: 'Aumente a janela para editar o layout.', empty: 'Nenhum widget neste layout. Edite o layout para adicionar.', maximize: 'Maximizar', restore: 'Restaurar', layoutMenu: 'Ações do layout',
    },
  },
  es: {
    common: { details: 'Detalles', close: 'Cerrar', back: 'Atrás', notifications: 'Notificaciones', more: 'Más', less: 'Menos', unknown: 'Desconocido' },
    printers: { printer: 'Impresora', inUse: 'En uso', use: 'Usar', rename: 'Cambiar nombre', remove: 'Quitar', removeTitle: '¿Quitar {name}?', cancel: 'Cancelar',
      none: 'No hay impresoras guardadas', name: 'Nombre', namePlaceholder: 'Impresora', address: 'Dirección de la impresora', addressPlaceholder: ADDRESS, add: 'Añadir impresora',
      edit: 'Editar', save: 'Guardar', nameEmpty: 'Escribe un nombre.', addressEmpty: 'Escribe la dirección de la impresora.', nameTaken: 'Otra impresora ya tiene este nombre.', addressTaken: 'Otra impresora ya tiene esta dirección.' },
    files: { newFolder: 'Nueva carpeta', rename: 'Cambiar nombre', refresh: 'Actualizar', name: 'Nombre', move: 'Mover', listView: 'Lista', gridView: 'Cuadrícula', removeFolderText: 'También se elimina todo lo que contiene. No se puede deshacer.',
      removeFolderTitle: n => `¿Eliminar ${n}?`,
      folderError: { empty: 'Escribe un nombre.', invalid: 'Un nombre no puede contener / ni ser . o ..', spaces: 'Un nombre no puede empezar ni terminar con un espacio.',
        long: 'Un nombre tiene como máximo 255 caracteres.', taken: 'Esta carpeta ya tiene un elemento con ese nombre.' } },
    dashboard: {
      toolbar: 'Diseño del panel', layout: 'Diseño', edit: 'Editar diseño', save: 'Guardar diseño', cancel: 'Cancelar', add: 'Añadir widget', addTitle: 'Widgets', added: 'En el panel', close: 'Cerrar',
      newLayout: 'Nuevo diseño', rename: 'Cambiar nombre del diseño', remove: 'Eliminar diseño', reset: 'Restablecer el predeterminado', create: 'Crear', apply: 'Cambiar nombre', keep: 'Conservarlo',
      removeAsk: name => `¿Eliminar el diseño «${name}»? No se puede deshacer.`, nameEmpty: 'Escribe un nombre.', nameTaken: 'Ya hay otro diseño con este nombre.',
      settings: w => `Ajustes de ${w}`, removeWidget: w => `Quitar ${w}`, widget: w => `${w}: arrastra para mover; las flechas mueven, Mayús y flechas cambian el tamaño, Supr lo quita`,
      place: (w, x, y, cw, ch) => `${w}: columna ${x}, fila ${y}, ${cw} por ${ch}`, removed: w => `${w} quitado`,
      hint: 'Arrastra un widget para moverlo y sus bordes o esquinas para cambiar su tamaño. Teclado: las flechas mueven, Mayús y flechas cambian el tamaño, Supr lo quita.',
      narrow: 'Amplía la ventana para editar el diseño.', empty: 'Este diseño no tiene widgets. Edita el diseño para añadir alguno.', maximize: 'Maximizar', restore: 'Restaurar', layoutMenu: 'Acciones del diseño',
    },
  },
  de: {
    common: { details: 'Details', close: 'Schließen', back: 'Zurück', notifications: 'Benachrichtigungen', more: 'Mehr', less: 'Weniger', unknown: 'Unbekannt' },
    printers: { printer: 'Drucker', inUse: 'In Verwendung', use: 'Verwenden', rename: 'Umbenennen', remove: 'Entfernen', removeTitle: '{name} entfernen?', cancel: 'Abbrechen',
      none: 'Keine gespeicherten Drucker', name: 'Name', namePlaceholder: 'Drucker', address: 'Druckeradresse', addressPlaceholder: ADDRESS, add: 'Drucker hinzufügen',
      edit: 'Bearbeiten', save: 'Speichern', nameEmpty: 'Gib einen Namen ein.', addressEmpty: 'Gib die Adresse des Druckers ein.', nameTaken: 'Ein anderer Drucker hat diesen Namen.', addressTaken: 'Ein anderer Drucker hat diese Adresse.' },
    files: { newFolder: 'Neuer Ordner', rename: 'Umbenennen', refresh: 'Aktualisieren', name: 'Name', move: 'Verschieben', listView: 'Liste', gridView: 'Raster', removeFolderText: 'Alles darin wird ebenfalls gelöscht. Das kann nicht rückgängig gemacht werden.',
      removeFolderTitle: n => `${n} löschen?`,
      folderError: { empty: 'Gib einen Namen ein.', invalid: 'Ein Name darf kein / enthalten und nicht . oder .. sein.', spaces: 'Ein Name darf nicht mit einem Leerzeichen beginnen oder enden.',
        long: 'Ein Name hat höchstens 255 Zeichen.', taken: 'In diesem Ordner gibt es schon etwas mit diesem Namen.' } },
    dashboard: {
      toolbar: 'Dashboard-Layout', layout: 'Layout', edit: 'Layout bearbeiten', save: 'Layout speichern', cancel: 'Abbrechen', add: 'Widget hinzufügen', addTitle: 'Widgets', added: 'Auf dem Dashboard', close: 'Schließen',
      newLayout: 'Neues Layout', rename: 'Layout umbenennen', remove: 'Layout löschen', reset: 'Auf Standard zurücksetzen', create: 'Erstellen', apply: 'Umbenennen', keep: 'Behalten',
      removeAsk: name => `Layout „${name}“ löschen? Das kann nicht rückgängig gemacht werden.`, nameEmpty: 'Gib einen Namen ein.', nameTaken: 'Ein anderes Layout hat diesen Namen.',
      settings: w => `Einstellungen: ${w}`, removeWidget: w => `${w} entfernen`, widget: w => `${w}: ziehen zum Verschieben, Pfeiltasten verschieben, Umschalt und Pfeiltasten ändern die Größe, Entf entfernt`,
      place: (w, x, y, cw, ch) => `${w}: Spalte ${x}, Zeile ${y}, ${cw} × ${ch}`, removed: w => `${w} entfernt`,
      hint: 'Ziehe ein Widget, um es zu verschieben, und seine Kanten oder Ecken, um die Größe zu ändern. Tastatur: Pfeiltasten verschieben, Umschalt und Pfeiltasten ändern die Größe, Entf entfernt.',
      narrow: 'Vergrößere das Fenster, um das Layout zu bearbeiten.', empty: 'Keine Widgets in diesem Layout. Bearbeite das Layout, um welche hinzuzufügen.', maximize: 'Maximieren', restore: 'Wiederherstellen', layoutMenu: 'Layout-Aktionen',
    },
  },
  'zh-CN': {
    common: { details: '详情', close: '关闭', back: '返回', notifications: '通知', more: '展开', less: '收起', unknown: '未知' },
    printers: { printer: '打印机', inUse: '使用中', use: '使用', rename: '重命名', remove: '移除', removeTitle: '移除 {name}？', cancel: '取消',
      none: '没有已保存的打印机', name: '名称', namePlaceholder: '打印机', address: '打印机地址', addressPlaceholder: ADDRESS, add: '添加打印机',
      edit: '编辑', save: '保存', nameEmpty: '请输入名称。', addressEmpty: '请输入打印机地址。', nameTaken: '已有打印机使用此名称。', addressTaken: '已有打印机使用此地址。' },
    files: { newFolder: '新建文件夹', rename: '重命名', refresh: '刷新', name: '名称', move: '移动', listView: '列表', gridView: '网格', removeFolderText: '其中的所有内容也会被删除。此操作无法撤销。',
      removeFolderTitle: n => `删除 ${n}？`,
      folderError: { empty: '请输入名称。', invalid: '名称不能包含 /，也不能是 . 或 ..', spaces: '名称不能以空格开头或结尾。',
        long: '名称最多 255 个字符。', taken: '此文件夹中已有同名项目。' } },
    dashboard: {
      toolbar: '仪表板布局', layout: '布局', edit: '编辑布局', save: '保存布局', cancel: '取消', add: '添加小组件', addTitle: '小组件', added: '已在仪表板上', close: '关闭',
      newLayout: '新建布局', rename: '重命名布局', remove: '删除布局', reset: '恢复默认', create: '创建', apply: '重命名', keep: '保留',
      removeAsk: name => `删除布局“${name}”？此操作无法撤销。`, nameEmpty: '请输入名称。', nameTaken: '已有其他布局使用此名称。',
      settings: w => `${w} 设置`, removeWidget: w => `移除 ${w}`, widget: w => `${w}：拖动以移动，方向键移动，Shift 加方向键调整大小，Delete 移除`,
      place: (w, x, y, cw, ch) => `${w}：第 ${x} 列，第 ${y} 行，${cw} × ${ch}`, removed: w => `已移除 ${w}`,
      hint: '拖动小组件可移动它，拖动其边缘或角落可调整大小。键盘：方向键移动，Shift 加方向键调整大小，Delete 移除。',
      narrow: '请加宽窗口以编辑布局。', empty: '此布局中没有小组件。编辑布局以添加。', maximize: '最大化', restore: '还原', layoutMenu: '布局操作',
    },
  },
  pl: {
    common: { details: 'Szczegóły', close: 'Zamknij', back: 'Wstecz', notifications: 'Powiadomienia', more: 'Więcej', less: 'Mniej', unknown: 'Nieznane' },
    printers: { printer: 'Drukarka', inUse: 'W użyciu', use: 'Użyj', rename: 'Zmień nazwę', remove: 'Usuń', removeTitle: 'Usunąć {name}?', cancel: 'Anuluj',
      none: 'Brak zapisanych drukarek', name: 'Nazwa', namePlaceholder: 'Drukarka', address: 'Adres drukarki', addressPlaceholder: ADDRESS, add: 'Dodaj drukarkę',
      edit: 'Edytuj', save: 'Zapisz', nameEmpty: 'Wpisz nazwę.', addressEmpty: 'Wpisz adres drukarki.', nameTaken: 'Inna drukarka ma już tę nazwę.', addressTaken: 'Inna drukarka ma już ten adres.' },
    files: { newFolder: 'Nowy folder', rename: 'Zmień nazwę', refresh: 'Odśwież', name: 'Nazwa', move: 'Przenieś', listView: 'Lista', gridView: 'Siatka', removeFolderText: 'Cała zawartość też zostanie usunięta. Tego nie można cofnąć.',
      removeFolderTitle: n => `Usunąć ${n}?`,
      folderError: { empty: 'Wpisz nazwę.', invalid: 'Nazwa nie może zawierać / ani być . lub ..', spaces: 'Nazwa nie może zaczynać się ani kończyć spacją.',
        long: 'Nazwa może mieć najwyżej 255 znaków.', taken: 'W tym folderze jest już element o tej nazwie.' } },
    dashboard: {
      toolbar: 'Układ pulpitu', layout: 'Układ', edit: 'Edytuj układ', save: 'Zapisz układ', cancel: 'Anuluj', add: 'Dodaj widżet', addTitle: 'Widżety', added: 'Na pulpicie', close: 'Zamknij',
      newLayout: 'Nowy układ', rename: 'Zmień nazwę układu', remove: 'Usuń układ', reset: 'Przywróć domyślny', create: 'Utwórz', apply: 'Zmień nazwę', keep: 'Zachowaj',
      removeAsk: name => `Usunąć układ „${name}”? Tego nie można cofnąć.`, nameEmpty: 'Wpisz nazwę.', nameTaken: 'Inny układ ma już tę nazwę.',
      settings: w => `Ustawienia: ${w}`, removeWidget: w => `Usuń: ${w}`, widget: w => `${w}: przeciągnij, aby przenieść; strzałki przenoszą, Shift i strzałki zmieniają rozmiar, Delete usuwa`,
      place: (w, x, y, cw, ch) => `${w}: kolumna ${x}, wiersz ${y}, ${cw} na ${ch}`, removed: w => `Usunięto: ${w}`,
      hint: 'Przeciągnij widżet, aby go przenieść, a jego krawędzie lub narożniki, aby zmienić rozmiar. Klawiatura: strzałki przenoszą, Shift i strzałki zmieniają rozmiar, Delete usuwa.',
      narrow: 'Poszerz okno, aby edytować układ.', empty: 'Ten układ nie ma widżetów. Edytuj układ, aby je dodać.', maximize: 'Maksymalizuj', restore: 'Przywróć', layoutMenu: 'Działania układu',
    },
  },
  cs: {
    common: { details: 'Podrobnosti', close: 'Zavřít', back: 'Zpět', notifications: 'Oznámení', more: 'Více', less: 'Méně', unknown: 'Neznámé' },
    printers: { printer: 'Tiskárna', inUse: 'Používá se', use: 'Použít', rename: 'Přejmenovat', remove: 'Odebrat', removeTitle: 'Odebrat {name}?', cancel: 'Zrušit',
      none: 'Žádné uložené tiskárny', name: 'Název', namePlaceholder: 'Tiskárna', address: 'Adresa tiskárny', addressPlaceholder: ADDRESS, add: 'Přidat tiskárnu',
      edit: 'Upravit', save: 'Uložit', nameEmpty: 'Zadejte název.', addressEmpty: 'Zadejte adresu tiskárny.', nameTaken: 'Jiná tiskárna už má tento název.', addressTaken: 'Jiná tiskárna už má tuto adresu.' },
    files: { newFolder: 'Nová složka', rename: 'Přejmenovat', refresh: 'Obnovit', name: 'Název', move: 'Přesunout', listView: 'Seznam', gridView: 'Mřížka', removeFolderText: 'Smaže se i vše, co obsahuje. Tuto akci nelze vrátit.',
      removeFolderTitle: n => `Smazat ${n}?`,
      folderError: { empty: 'Zadejte název.', invalid: 'Název nesmí obsahovat / ani být . nebo ..', spaces: 'Název nesmí začínat ani končit mezerou.',
        long: 'Název může mít nejvýše 255 znaků.', taken: 'V této složce už je položka s tímto názvem.' } },
    dashboard: {
      toolbar: 'Rozvržení nástěnky', layout: 'Rozvržení', edit: 'Upravit rozvržení', save: 'Uložit rozvržení', cancel: 'Zrušit', add: 'Přidat widget', addTitle: 'Widgety', added: 'Na nástěnce', close: 'Zavřít',
      newLayout: 'Nové rozvržení', rename: 'Přejmenovat rozvržení', remove: 'Smazat rozvržení', reset: 'Obnovit výchozí', create: 'Vytvořit', apply: 'Přejmenovat', keep: 'Ponechat',
      removeAsk: name => `Smazat rozvržení „${name}“? Tuto akci nelze vrátit.`, nameEmpty: 'Zadejte název.', nameTaken: 'Jiné rozvržení už má tento název.',
      settings: w => `Nastavení: ${w}`, removeWidget: w => `Odebrat: ${w}`, widget: w => `${w}: přetažením přesunete, šipky přesouvají, Shift a šipky mění velikost, Delete odebere`,
      place: (w, x, y, cw, ch) => `${w}: sloupec ${x}, řádek ${y}, ${cw} × ${ch}`, removed: w => `Odebráno: ${w}`,
      hint: 'Přetažením widget přesunete, tažením jeho okrajů nebo rohů změníte velikost. Klávesnice: šipky přesouvají, Shift a šipky mění velikost, Delete odebere.',
      narrow: 'Pro úpravu rozvržení okno rozšiřte.', empty: 'Toto rozvržení nemá žádné widgety. Upravte rozvržení a nějaké přidejte.', maximize: 'Maximalizovat', restore: 'Obnovit', layoutMenu: 'Akce rozvržení',
    },
  },
  ru: {
    common: { details: 'Подробности', close: 'Закрыть', back: 'Назад', notifications: 'Уведомления', more: 'Ещё', less: 'Скрыть', unknown: 'Неизвестно' },
    printers: { printer: 'Принтер', inUse: 'Используется', use: 'Использовать', rename: 'Переименовать', remove: 'Удалить', removeTitle: 'Удалить {name}?', cancel: 'Отмена',
      none: 'Нет сохранённых принтеров', name: 'Название', namePlaceholder: 'Принтер', address: 'Адрес принтера', addressPlaceholder: ADDRESS, add: 'Добавить принтер',
      edit: 'Изменить', save: 'Сохранить', nameEmpty: 'Введите название.', addressEmpty: 'Введите адрес принтера.', nameTaken: 'У другого принтера уже есть такое название.', addressTaken: 'У другого принтера уже есть такой адрес.' },
    files: { newFolder: 'Новая папка', rename: 'Переименовать', refresh: 'Обновить', name: 'Имя', move: 'Переместить', listView: 'Список', gridView: 'Сетка', removeFolderText: 'Всё её содержимое тоже будет удалено. Это действие нельзя отменить.',
      removeFolderTitle: n => `Удалить ${n}?`,
      folderError: { empty: 'Введите имя.', invalid: 'Имя не может содержать «/» и не может быть «.» или «..»', spaces: 'Имя не может начинаться или заканчиваться пробелом.',
        long: 'Имя может содержать не более 255 символов.', taken: 'В этой папке уже есть элемент с таким именем.' } },
    dashboard: {
      toolbar: 'Макет панели', layout: 'Макет', edit: 'Изменить макет', save: 'Сохранить макет', cancel: 'Отмена', add: 'Добавить виджет', addTitle: 'Виджеты', added: 'На панели', close: 'Закрыть',
      newLayout: 'Новый макет', rename: 'Переименовать макет', remove: 'Удалить макет', reset: 'Сбросить по умолчанию', create: 'Создать', apply: 'Переименовать', keep: 'Оставить',
      removeAsk: name => `Удалить макет «${name}»? Это действие нельзя отменить.`, nameEmpty: 'Введите название.', nameTaken: 'Макет с таким названием уже есть.',
      settings: w => `Настройки: ${w}`, removeWidget: w => `Удалить: ${w}`, widget: w => `${w}: перетащите, чтобы переместить; стрелки перемещают, Shift и стрелки меняют размер, Delete удаляет`,
      place: (w, x, y, cw, ch) => `${w}: столбец ${x}, строка ${y}, ${cw} × ${ch}`, removed: w => `Удалено: ${w}`,
      hint: 'Перетащите виджет, чтобы переместить его, а его края или углы — чтобы изменить размер. Клавиатура: стрелки перемещают, Shift и стрелки меняют размер, Delete удаляет.',
      narrow: 'Расширьте окно, чтобы изменить макет.', empty: 'В этом макете нет виджетов. Измените макет, чтобы добавить их.', maximize: 'Развернуть', restore: 'Восстановить', layoutMenu: 'Действия с макетом',
    },
  },
  it: {
    common: { details: 'Dettagli', close: 'Chiudi', back: 'Indietro', notifications: 'Notifiche', more: 'Altro', less: 'Meno', unknown: 'Sconosciuto' },
    printers: { printer: 'Stampante', inUse: 'In uso', use: 'Usa', rename: 'Rinomina', remove: 'Rimuovi', removeTitle: 'Rimuovere {name}?', cancel: 'Annulla',
      none: 'Nessuna stampante salvata', name: 'Nome', namePlaceholder: 'Stampante', address: 'Indirizzo della stampante', addressPlaceholder: ADDRESS, add: 'Aggiungi stampante',
      edit: 'Modifica', save: 'Salva', nameEmpty: 'Inserisci un nome.', addressEmpty: 'Inserisci l’indirizzo della stampante.', nameTaken: 'Un’altra stampante ha già questo nome.', addressTaken: 'Un’altra stampante ha già questo indirizzo.' },
    files: { newFolder: 'Nuova cartella', rename: 'Rinomina', refresh: 'Aggiorna', name: 'Nome', move: 'Sposta', listView: 'Elenco', gridView: 'Griglia', removeFolderText: 'Verrà eliminato anche tutto il suo contenuto. L’operazione non può essere annullata.',
      removeFolderTitle: n => `Eliminare ${n}?`,
      folderError: { empty: 'Inserisci un nome.', invalid: 'Un nome non può contenere / né essere . o ..', spaces: 'Un nome non può iniziare o finire con uno spazio.',
        long: 'Un nome può avere al massimo 255 caratteri.', taken: 'In questa cartella c’è già un elemento con questo nome.' } },
    dashboard: {
      toolbar: 'Layout della dashboard', layout: 'Layout', edit: 'Modifica layout', save: 'Salva layout', cancel: 'Annulla', add: 'Aggiungi widget', addTitle: 'Widget', added: 'Nella dashboard', close: 'Chiudi',
      newLayout: 'Nuovo layout', rename: 'Rinomina layout', remove: 'Elimina layout', reset: 'Ripristina predefinito', create: 'Crea', apply: 'Rinomina', keep: 'Mantieni',
      removeAsk: name => `Eliminare il layout «${name}»? L’operazione non può essere annullata.`, nameEmpty: 'Inserisci un nome.', nameTaken: 'Esiste già un layout con questo nome.',
      settings: w => `Impostazioni di ${w}`, removeWidget: w => `Rimuovi ${w}`, widget: w => `${w}: trascina per spostare; le frecce spostano, Maiusc e frecce ridimensionano, Canc rimuove`,
      place: (w, x, y, cw, ch) => `${w}: colonna ${x}, riga ${y}, ${cw} per ${ch}`, removed: w => `${w} rimosso`,
      hint: 'Trascina un widget per spostarlo e trascinane i bordi o gli angoli per ridimensionarlo. Tastiera: le frecce spostano, Maiusc e frecce ridimensionano, Canc rimuove.',
      narrow: 'Allarga la finestra per modificare il layout.', empty: 'Nessun widget in questo layout. Modifica il layout per aggiungerne.', maximize: 'Ingrandisci', restore: 'Ripristina', layoutMenu: 'Azioni del layout',
    },
  },
  fr: {
    // French spacing: a no-break space (U+00A0, in the Manrope subset; U+202F is not) before : ; ? and inside « ».
    common: { details: 'Détails', close: 'Fermer', back: 'Retour', notifications: 'Notifications', more: 'Plus', less: 'Moins', unknown: 'Inconnu' },
    printers: { printer: 'Imprimante', inUse: 'Utilisée', use: 'Utiliser', rename: 'Renommer', remove: 'Retirer', removeTitle: 'Retirer {name}\u00a0?', cancel: 'Annuler',
      none: 'Aucune imprimante enregistrée', name: 'Nom', namePlaceholder: 'Imprimante', address: 'Adresse de l’imprimante', addressPlaceholder: ADDRESS, add: 'Ajouter une imprimante',
      edit: 'Modifier', save: 'Enregistrer', nameEmpty: 'Saisissez un nom.', addressEmpty: 'Saisissez l’adresse de l’imprimante.', nameTaken: 'Une autre imprimante porte déjà ce nom.', addressTaken: 'Une autre imprimante a déjà cette adresse.' },
    files: { newFolder: 'Nouveau dossier', rename: 'Renommer', refresh: 'Actualiser', name: 'Nom', move: 'Déplacer', listView: 'Liste', gridView: 'Grille', removeFolderText: 'Tout son contenu est aussi supprimé. Cette action est irréversible.',
      removeFolderTitle: n => `Supprimer ${n}\u00a0?`,
      folderError: { empty: 'Saisissez un nom.', invalid: 'Un nom ne peut pas contenir / ni être . ou ..', spaces: 'Un nom ne peut pas commencer ni finir par un espace.',
        long: 'Un nom compte au plus 255 caractères.', taken: 'Ce dossier contient déjà un élément portant ce nom.' } },
    dashboard: {
      toolbar: 'Disposition du tableau de bord', layout: 'Disposition', edit: 'Modifier la disposition', save: 'Enregistrer la disposition', cancel: 'Annuler', add: 'Ajouter un widget', addTitle: 'Widgets', added: 'Sur le tableau de bord', close: 'Fermer',
      newLayout: 'Nouvelle disposition', rename: 'Renommer la disposition', remove: 'Supprimer la disposition', reset: 'Rétablir par défaut', create: 'Créer', apply: 'Renommer', keep: 'La conserver',
      removeAsk: name => `Supprimer la disposition «\u00a0${name}\u00a0»\u00a0? Cette action est irréversible.`, nameEmpty: 'Saisissez un nom.', nameTaken: 'Une autre disposition porte déjà ce nom.',
      settings: w => `Paramètres de ${w}`, removeWidget: w => `Retirer ${w}`, widget: w => `${w}\u00a0: faites glisser pour déplacer\u00a0; les flèches déplacent, Maj et flèches redimensionnent, Suppr retire`,
      place: (w, x, y, cw, ch) => `${w}\u00a0: colonne ${x}, ligne ${y}, ${cw} × ${ch}`, removed: w => `Widget retiré\u00a0: ${w}`,
      hint: 'Faites glisser un widget pour le déplacer, et ses bords ou ses coins pour le redimensionner. Clavier\u00a0: les flèches déplacent, Maj et flèches redimensionnent, Suppr retire.',
      narrow: 'Agrandissez la fenêtre pour modifier la disposition.', empty: 'Aucun widget dans cette disposition. Modifiez la disposition pour en ajouter.', maximize: 'Agrandir', restore: 'Restaurer', layoutMenu: 'Actions de la disposition',
    },
  },
};

/** The default texts in the current language (reactive: read it inside a computed or a template). */
export const ouiText = (): OuiText => OUI_TEXT[ouiLocale.value];
