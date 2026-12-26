// tools/book-source.mjs
// ════════════════════════════════════════════════════════════════════════
//  Обратная сторона tools/book-docs.mjs: документы компендиума -> исходник
//  packs-src/books/<slug>.json.
//
//  Нужна потому, что текст книг в паках правился руками: сырая выгрузка из
//  PDF идёт двумя столбцами вперемешку, и вычитанные разделы живут только в
//  компендиуме. Извлечение возвращает их в исходник, и дальше книга
//  собирается из него.
//
//  Ссылки @UUID снимаются до подписи: их расставляет сборка (linkify), и
//  сохранённая ссылка попала бы внутрь новой при следующей.
// ════════════════════════════════════════════════════════════════════════

const NS = "warhammer-dbc";

/**
 * Текст страницы без ссылок: @UUID[...]{Подпись} -> Подпись.
 * Ссылка с подписью целиком в «ёлочках» бывает ручной (таблица эскадр Книги Пустоты,
 * врезки «Логис-кельи») и тогда остаётся. Но и сборка ставит такие: корабли зовутся
 * «Мясник» вместе с кавычками. Своя — та, чью подпись индекс сборки ведёт на тот же uuid.
 * @param {string} html
 * @param {Map<string,string>} [index]  индекс ссылок сборки (linkIndexFrom)
 */
export const unlink = (html, index = new Map()) => String(html ?? "").replace(/@UUID\[([^\]]+)\]\{([^}]*)\}/g,
  (m, uuid, label) => /^«[^«»]*»$/.test(label) && index.get(label) !== uuid ? m : label);

const bySort = (a, b) => (a.sort ?? 0) - (b.sort ?? 0);

/** Разметка разбора закладок PDF, если она у раздела была. Порядок — как в исходнике. */
function outline(page) {
  const flags = page.flags?.[NS] ?? {};
  const out = {};
  for (const key of ["pdfEnd", "level", "checked"]) {
    if (flags[key] !== undefined) out[key] = flags[key];
  }
  return out;
}

/**
 * Исходник книги по документам её компендиума.
 * @param {object} existing  прежний исходник — из него берётся описание книги
 * @param {object[]} docs    документы компендиума (JournalEntry со страницами)
 * @param {Map<string,string>} [index]  индекс ссылок сборки — см. unlink
 */
export function bookSource(existing, docs, index) {
  return {
    slug: existing.slug,
    title: existing.title,
    file: existing.file,
    pdfPages: existing.pdfPages,
    // _id — замороженный идентификатор (wdbc-bjy1.10): едет обратно в исходник,
    // иначе первое же извлечение вернуло бы id «по позиции».
    entries: [...docs].sort(bySort).map(doc => ({
      _id: doc._id,
      name: doc.name,
      pdfPage: doc.flags?.[NS]?.pdfPage,
      pages: [...(doc.pages ?? [])].sort(bySort).map(page => ({
        _id: page._id,
        name: page.name,
        pdfPage: page.flags?.[NS]?.pdfPage,
        // Разметка разбора закладок (см. outlineFlags в tools/book-docs.mjs).
        // Ключи ставятся по одному и только если они пришли из пака: порядок
        // здесь тот же, что в исходнике, а лишний ключ со значением undefined
        // JSON.stringify выбросит — но у книг без разметки не должно появиться
        // и его, иначе круговорот покажет правку на ровном месте.
        ...outline(page),
        html: unlink(page.text?.content, index)
      }))
    }))
  };
}
