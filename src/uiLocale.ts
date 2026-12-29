// The texts the UI primitives show on their own (dialog close, empty lists, filter and selection messages) in every
// language of the family, so a translated page never shows English. They follow the same language as the components'
// default texts (components/locale.ts): installOrcaUI, setOuiLocale and <html lang>.
import { ouiLocale, ouiLocaleOf, type OuiLocale } from './components/locale';

/** What every language has (checked by the type and by scripts/locale.test.mjs). */
export interface UiTexts {
  loading: string; colourArea: string; saturation: string; brightness: string; hue: string;
  accept: string; reject: string; choose: string; upload: string; cancel: string;
  emptyMessage: string; emptyFilterMessage: string; emptySearchMessage: string; searchMessage: string;
  selectionMessage: string; emptySelectionMessage: string;
  aria: { close: string; previous: string; next: string; firstPageLabel: string; lastPageLabel: string;
    nextPageLabel: string; prevPageLabel: string; selectRow: string; unselectRow: string;
    showPassword: string; hidePassword: string; clear: string; selectAll: string; unselectAll: string };
}

export const UI_TEXT: Record<OuiLocale, UiTexts> = {
  en: {
    loading: 'Loading…', colourArea: 'Colour area', saturation: 'Saturation', brightness: 'Brightness', hue: 'Hue',
    accept: 'Yes', reject: 'No', choose: 'Choose', upload: 'Upload', cancel: 'Cancel',
    emptyMessage: 'No available options', emptyFilterMessage: 'No results found',
    emptySearchMessage: 'No results found', searchMessage: '{0} results are available',
    selectionMessage: '{0} items selected', emptySelectionMessage: 'No selected item',
    aria: { close: 'Close', previous: 'Previous', next: 'Next', firstPageLabel: 'First Page', lastPageLabel: 'Last Page',
      nextPageLabel: 'Next Page', prevPageLabel: 'Previous Page', selectRow: 'Row Selected', unselectRow: 'Row Unselected',
      showPassword: 'Show password', hidePassword: 'Hide password', clear: 'Clear', selectAll: 'Select all', unselectAll: 'Unselect all' },
  },
  'pt-BR': {

    loading: 'Carregando…', colourArea: 'Área de cor', saturation: 'Saturação', brightness: 'Brilho', hue: 'Matiz',
    accept: 'Confirmar', reject: 'Voltar', choose: 'Selecionar', upload: 'Enviar', cancel: 'Cancelar',
    emptyMessage: 'Nenhum item encontrado', emptyFilterMessage: 'Nenhum resultado para estes filtros',
    emptySearchMessage: 'Nenhum resultado encontrado', searchMessage: '{0} resultados encontrados',
    selectionMessage: '{0} itens selecionados', emptySelectionMessage: 'Nenhum item selecionado',
    aria: { close: 'Fechar', previous: 'Anterior', next: 'Próximo', firstPageLabel: 'Primeira página', lastPageLabel: 'Última página',
      nextPageLabel: 'Próxima página', prevPageLabel: 'Página anterior', selectRow: 'Selecionar linha', unselectRow: 'Desmarcar linha',
      showPassword: 'Mostrar senha', hidePassword: 'Ocultar senha', clear: 'Limpar', selectAll: 'Selecionar tudo', unselectAll: 'Desmarcar tudo' },
  },
  es: {
    loading: 'Cargando…', colourArea: 'Área de color', saturation: 'Saturación', brightness: 'Brillo', hue: 'Matiz',
    accept: 'Confirmar', reject: 'Volver', choose: 'Seleccionar', upload: 'Subir', cancel: 'Cancelar',
    emptyMessage: 'No hay elementos', emptyFilterMessage: 'Ningún resultado con estos filtros',
    emptySearchMessage: 'No se encontraron resultados', searchMessage: '{0} resultados encontrados',
    selectionMessage: '{0} elementos seleccionados', emptySelectionMessage: 'Ningún elemento seleccionado',
    aria: { close: 'Cerrar', previous: 'Anterior', next: 'Siguiente', firstPageLabel: 'Primera página', lastPageLabel: 'Última página',
      nextPageLabel: 'Página siguiente', prevPageLabel: 'Página anterior', selectRow: 'Seleccionar fila', unselectRow: 'Deseleccionar fila',
      showPassword: 'Mostrar contraseña', hidePassword: 'Ocultar contraseña', clear: 'Borrar', selectAll: 'Seleccionar todo', unselectAll: 'Deseleccionar todo' },
  },
  de: {
    loading: 'Wird geladen…', colourArea: 'Farbfeld', saturation: 'Sättigung', brightness: 'Helligkeit', hue: 'Farbton',
    accept: 'Bestätigen', reject: 'Zurück', choose: 'Auswählen', upload: 'Hochladen', cancel: 'Abbrechen',
    emptyMessage: 'Keine Einträge', emptyFilterMessage: 'Keine Ergebnisse für diese Filter',
    emptySearchMessage: 'Keine Ergebnisse gefunden', searchMessage: '{0} Ergebnisse gefunden',
    selectionMessage: '{0} Einträge ausgewählt', emptySelectionMessage: 'Kein Eintrag ausgewählt',
    aria: { close: 'Schließen', previous: 'Zurück', next: 'Weiter', firstPageLabel: 'Erste Seite', lastPageLabel: 'Letzte Seite',
      nextPageLabel: 'Nächste Seite', prevPageLabel: 'Vorherige Seite', selectRow: 'Zeile auswählen', unselectRow: 'Zeilenauswahl aufheben',
      showPassword: 'Passwort anzeigen', hidePassword: 'Passwort verbergen', clear: 'Leeren', selectAll: 'Alle auswählen', unselectAll: 'Alle abwählen' },
  },
  'zh-CN': {
    loading: '加载中…', colourArea: '颜色区域', saturation: '饱和度', brightness: '亮度', hue: '色相',
    accept: '确定', reject: '返回', choose: '选择', upload: '上传', cancel: '取消',
    emptyMessage: '没有项目', emptyFilterMessage: '没有符合这些筛选条件的结果',
    emptySearchMessage: '未找到结果', searchMessage: '找到 {0} 个结果',
    selectionMessage: '已选择 {0} 项', emptySelectionMessage: '未选择任何项目',
    aria: { close: '关闭', previous: '上一个', next: '下一个', firstPageLabel: '第一页', lastPageLabel: '最后一页',
      nextPageLabel: '下一页', prevPageLabel: '上一页', selectRow: '选择行', unselectRow: '取消选择行',
      showPassword: '显示密码', hidePassword: '隐藏密码', clear: '清除', selectAll: '全选', unselectAll: '取消全选' },
  },
  pl: {
    loading: 'Ładowanie…', colourArea: 'Obszar koloru', saturation: 'Nasycenie', brightness: 'Jasność', hue: 'Barwa',
    accept: 'Potwierdź', reject: 'Wróć', choose: 'Wybierz', upload: 'Wyślij', cancel: 'Anuluj',
    emptyMessage: 'Brak elementów', emptyFilterMessage: 'Brak wyników dla tych filtrów',
    emptySearchMessage: 'Nie znaleziono wyników', searchMessage: 'Znalezione wyniki: {0}',
    selectionMessage: 'Zaznaczone elementy: {0}', emptySelectionMessage: 'Nie zaznaczono żadnego elementu',
    aria: { close: 'Zamknij', previous: 'Poprzedni', next: 'Następny', firstPageLabel: 'Pierwsza strona', lastPageLabel: 'Ostatnia strona',
      nextPageLabel: 'Następna strona', prevPageLabel: 'Poprzednia strona', selectRow: 'Zaznacz wiersz', unselectRow: 'Odznacz wiersz',
      showPassword: 'Pokaż hasło', hidePassword: 'Ukryj hasło', clear: 'Wyczyść', selectAll: 'Zaznacz wszystko', unselectAll: 'Odznacz wszystko' },
  },
  cs: {
    loading: 'Načítání…', colourArea: 'Barevná plocha', saturation: 'Sytost', brightness: 'Jas', hue: 'Odstín',
    accept: 'Potvrdit', reject: 'Zpět', choose: 'Vybrat', upload: 'Nahrát', cancel: 'Zrušit',
    emptyMessage: 'Žádné položky', emptyFilterMessage: 'Těmto filtrům nic neodpovídá',
    emptySearchMessage: 'Nic nenalezeno', searchMessage: 'Nalezené výsledky: {0}',
    selectionMessage: 'Vybrané položky: {0}', emptySelectionMessage: 'Není vybrána žádná položka',
    aria: { close: 'Zavřít', previous: 'Předchozí', next: 'Další', firstPageLabel: 'První stránka', lastPageLabel: 'Poslední stránka',
      nextPageLabel: 'Další stránka', prevPageLabel: 'Předchozí stránka', selectRow: 'Vybrat řádek', unselectRow: 'Zrušit výběr řádku',
      showPassword: 'Zobrazit heslo', hidePassword: 'Skrýt heslo', clear: 'Vymazat', selectAll: 'Vybrat vše', unselectAll: 'Zrušit výběr všech' },
  },
  ru: {
    loading: 'Загрузка…', colourArea: 'Область цвета', saturation: 'Насыщенность', brightness: 'Яркость', hue: 'Оттенок',
    accept: 'Подтвердить', reject: 'Назад', choose: 'Выбрать', upload: 'Загрузить', cancel: 'Отмена',
    emptyMessage: 'Нет элементов', emptyFilterMessage: 'Ничего не найдено по этим фильтрам',
    emptySearchMessage: 'Ничего не найдено', searchMessage: 'Найдено результатов: {0}',
    selectionMessage: 'Выбрано элементов: {0}', emptySelectionMessage: 'Ничего не выбрано',
    aria: { close: 'Закрыть', previous: 'Предыдущий', next: 'Следующий', firstPageLabel: 'Первая страница', lastPageLabel: 'Последняя страница',
      nextPageLabel: 'Следующая страница', prevPageLabel: 'Предыдущая страница', selectRow: 'Выбрать строку', unselectRow: 'Снять выбор строки',
      showPassword: 'Показать пароль', hidePassword: 'Скрыть пароль', clear: 'Очистить', selectAll: 'Выбрать все', unselectAll: 'Снять выбор со всех' },
  },
  it: {
    loading: 'Caricamento…', colourArea: 'Area colore', saturation: 'Saturazione', brightness: 'Luminosità', hue: 'Tonalità',
    accept: 'Conferma', reject: 'Indietro', choose: 'Seleziona', upload: 'Carica', cancel: 'Annulla',
    emptyMessage: 'Nessun elemento', emptyFilterMessage: 'Nessun risultato con questi filtri',
    emptySearchMessage: 'Nessun risultato trovato', searchMessage: '{0} risultati trovati',
    selectionMessage: '{0} elementi selezionati', emptySelectionMessage: 'Nessun elemento selezionato',
    aria: { close: 'Chiudi', previous: 'Precedente', next: 'Successivo', firstPageLabel: 'Prima pagina', lastPageLabel: 'Ultima pagina',
      nextPageLabel: 'Pagina successiva', prevPageLabel: 'Pagina precedente', selectRow: 'Seleziona riga', unselectRow: 'Deseleziona riga',
      showPassword: 'Mostra password', hidePassword: 'Nascondi password', clear: 'Cancella', selectAll: 'Seleziona tutto', unselectAll: 'Deseleziona tutto' },
  },
  fr: {
    loading: 'Chargement…', colourArea: 'Zone de couleur', saturation: 'Saturation', brightness: 'Luminosité', hue: 'Teinte',
    accept: 'Confirmer', reject: 'Retour', choose: 'Sélectionner', upload: 'Envoyer', cancel: 'Annuler',
    emptyMessage: 'Aucun élément', emptyFilterMessage: 'Aucun résultat avec ces filtres',
    emptySearchMessage: 'Aucun résultat trouvé', searchMessage: '{0} résultats trouvés',
    selectionMessage: '{0} éléments sélectionnés', emptySelectionMessage: 'Aucun élément sélectionné',
    aria: { close: 'Fermer', previous: 'Précédent', next: 'Suivant', firstPageLabel: 'Première page', lastPageLabel: 'Dernière page',
      nextPageLabel: 'Page suivante', prevPageLabel: 'Page précédente', selectRow: 'Sélectionner la ligne', unselectRow: 'Désélectionner la ligne',
      showPassword: 'Afficher le mot de passe', hidePassword: 'Masquer le mot de passe', clear: 'Effacer', selectAll: 'Tout sélectionner', unselectAll: 'Tout désélectionner' },
  },
};


/** The texts of `locale` (a loose tag: "pt_BR", "de-AT"; anything else is English), or of the current language. Reactive
 *  when called without a tag from a template or a computed. */
export function uiLocale(locale?: string): UiTexts {
  return UI_TEXT[locale === undefined ? ouiLocale.value : ouiLocaleOf(locale) ?? 'en'];
}
