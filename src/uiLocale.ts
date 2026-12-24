// The texts the UI primitives show on their own (dialog close, empty lists, filter and selection messages) in every
// language of the family, so a translated page never shows English. They follow the same language as the components'
// default texts (components/locale.ts): installOrcaUI, setOuiLocale and <html lang>.
import { ouiLocale, ouiLocaleOf, type OuiLocale } from './components/locale';

/** What every language has (checked by the type and by scripts/locale.test.mjs). */
export interface UiTexts {
  accept: string; reject: string; choose: string; upload: string; cancel: string;
  emptyMessage: string; emptyFilterMessage: string; emptySearchMessage: string; searchMessage: string;
  selectionMessage: string; emptySelectionMessage: string;
  aria: { close: string; previous: string; next: string; firstPageLabel: string; lastPageLabel: string;
    nextPageLabel: string; prevPageLabel: string; selectRow: string; unselectRow: string };
}

export const UI_TEXT: Record<OuiLocale, UiTexts> = {
  en: {
    accept: 'Yes', reject: 'No', choose: 'Choose', upload: 'Upload', cancel: 'Cancel',
    emptyMessage: 'No available options', emptyFilterMessage: 'No results found',
    emptySearchMessage: 'No results found', searchMessage: '{0} results are available',
    selectionMessage: '{0} items selected', emptySelectionMessage: 'No selected item',
    aria: { close: 'Close', previous: 'Previous', next: 'Next', firstPageLabel: 'First Page', lastPageLabel: 'Last Page',
      nextPageLabel: 'Next Page', prevPageLabel: 'Previous Page', selectRow: 'Row Selected', unselectRow: 'Row Unselected' },
  },
  'pt-BR': {

    accept: 'Confirmar', reject: 'Voltar', choose: 'Selecionar', upload: 'Enviar', cancel: 'Cancelar',
    emptyMessage: 'Nenhum item encontrado', emptyFilterMessage: 'Nenhum resultado para estes filtros',
    emptySearchMessage: 'Nenhum resultado encontrado', searchMessage: '{0} resultados encontrados',
    selectionMessage: '{0} itens selecionados', emptySelectionMessage: 'Nenhum item selecionado',
    aria: { close: 'Fechar', previous: 'Anterior', next: 'Próximo', firstPageLabel: 'Primeira página', lastPageLabel: 'Última página',
      nextPageLabel: 'Próxima página', prevPageLabel: 'Página anterior', selectRow: 'Selecionar linha', unselectRow: 'Desmarcar linha' },
  },
  es: {
    accept: 'Confirmar', reject: 'Volver', choose: 'Seleccionar', upload: 'Subir', cancel: 'Cancelar',
    emptyMessage: 'No hay elementos', emptyFilterMessage: 'Ningún resultado con estos filtros',
    emptySearchMessage: 'No se encontraron resultados', searchMessage: '{0} resultados encontrados',
    selectionMessage: '{0} elementos seleccionados', emptySelectionMessage: 'Ningún elemento seleccionado',
    aria: { close: 'Cerrar', previous: 'Anterior', next: 'Siguiente', firstPageLabel: 'Primera página', lastPageLabel: 'Última página',
      nextPageLabel: 'Página siguiente', prevPageLabel: 'Página anterior', selectRow: 'Seleccionar fila', unselectRow: 'Deseleccionar fila' },
  },
  de: {
    accept: 'Bestätigen', reject: 'Zurück', choose: 'Auswählen', upload: 'Hochladen', cancel: 'Abbrechen',
    emptyMessage: 'Keine Einträge', emptyFilterMessage: 'Keine Ergebnisse für diese Filter',
    emptySearchMessage: 'Keine Ergebnisse gefunden', searchMessage: '{0} Ergebnisse gefunden',
    selectionMessage: '{0} Einträge ausgewählt', emptySelectionMessage: 'Kein Eintrag ausgewählt',
    aria: { close: 'Schließen', previous: 'Zurück', next: 'Weiter', firstPageLabel: 'Erste Seite', lastPageLabel: 'Letzte Seite',
      nextPageLabel: 'Nächste Seite', prevPageLabel: 'Vorherige Seite', selectRow: 'Zeile auswählen', unselectRow: 'Zeilenauswahl aufheben' },
  },
  'zh-CN': {
    accept: '确定', reject: '返回', choose: '选择', upload: '上传', cancel: '取消',
    emptyMessage: '没有项目', emptyFilterMessage: '没有符合这些筛选条件的结果',
    emptySearchMessage: '未找到结果', searchMessage: '找到 {0} 个结果',
    selectionMessage: '已选择 {0} 项', emptySelectionMessage: '未选择任何项目',
    aria: { close: '关闭', previous: '上一个', next: '下一个', firstPageLabel: '第一页', lastPageLabel: '最后一页',
      nextPageLabel: '下一页', prevPageLabel: '上一页', selectRow: '选择行', unselectRow: '取消选择行' },
  },
  pl: {
    accept: 'Potwierdź', reject: 'Wróć', choose: 'Wybierz', upload: 'Wyślij', cancel: 'Anuluj',
    emptyMessage: 'Brak elementów', emptyFilterMessage: 'Brak wyników dla tych filtrów',
    emptySearchMessage: 'Nie znaleziono wyników', searchMessage: 'Znalezione wyniki: {0}',
    selectionMessage: 'Zaznaczone elementy: {0}', emptySelectionMessage: 'Nie zaznaczono żadnego elementu',
    aria: { close: 'Zamknij', previous: 'Poprzedni', next: 'Następny', firstPageLabel: 'Pierwsza strona', lastPageLabel: 'Ostatnia strona',
      nextPageLabel: 'Następna strona', prevPageLabel: 'Poprzednia strona', selectRow: 'Zaznacz wiersz', unselectRow: 'Odznacz wiersz' },
  },
  cs: {
    accept: 'Potvrdit', reject: 'Zpět', choose: 'Vybrat', upload: 'Nahrát', cancel: 'Zrušit',
    emptyMessage: 'Žádné položky', emptyFilterMessage: 'Těmto filtrům nic neodpovídá',
    emptySearchMessage: 'Nic nenalezeno', searchMessage: 'Nalezené výsledky: {0}',
    selectionMessage: 'Vybrané položky: {0}', emptySelectionMessage: 'Není vybrána žádná položka',
    aria: { close: 'Zavřít', previous: 'Předchozí', next: 'Další', firstPageLabel: 'První stránka', lastPageLabel: 'Poslední stránka',
      nextPageLabel: 'Další stránka', prevPageLabel: 'Předchozí stránka', selectRow: 'Vybrat řádek', unselectRow: 'Zrušit výběr řádku' },
  },
  ru: {
    accept: 'Подтвердить', reject: 'Назад', choose: 'Выбрать', upload: 'Загрузить', cancel: 'Отмена',
    emptyMessage: 'Нет элементов', emptyFilterMessage: 'Ничего не найдено по этим фильтрам',
    emptySearchMessage: 'Ничего не найдено', searchMessage: 'Найдено результатов: {0}',
    selectionMessage: 'Выбрано элементов: {0}', emptySelectionMessage: 'Ничего не выбрано',
    aria: { close: 'Закрыть', previous: 'Предыдущий', next: 'Следующий', firstPageLabel: 'Первая страница', lastPageLabel: 'Последняя страница',
      nextPageLabel: 'Следующая страница', prevPageLabel: 'Предыдущая страница', selectRow: 'Выбрать строку', unselectRow: 'Снять выбор строки' },
  },
  it: {
    accept: 'Conferma', reject: 'Indietro', choose: 'Seleziona', upload: 'Carica', cancel: 'Annulla',
    emptyMessage: 'Nessun elemento', emptyFilterMessage: 'Nessun risultato con questi filtri',
    emptySearchMessage: 'Nessun risultato trovato', searchMessage: '{0} risultati trovati',
    selectionMessage: '{0} elementi selezionati', emptySelectionMessage: 'Nessun elemento selezionato',
    aria: { close: 'Chiudi', previous: 'Precedente', next: 'Successivo', firstPageLabel: 'Prima pagina', lastPageLabel: 'Ultima pagina',
      nextPageLabel: 'Pagina successiva', prevPageLabel: 'Pagina precedente', selectRow: 'Seleziona riga', unselectRow: 'Deseleziona riga' },
  },
};


/** The texts of `locale` (a loose tag: "pt_BR", "de-AT"; anything else is English), or of the current language. Reactive
 *  when called without a tag from a template or a computed. */
export function uiLocale(locale?: string): UiTexts {
  return UI_TEXT[locale === undefined ? ouiLocale.value : ouiLocaleOf(locale) ?? 'en'];
}
