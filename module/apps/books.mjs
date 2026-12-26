// module/apps/books.mjs
// ════════════════════════════════════════════════════════════════════════
//  Книги системы как компендиумы Journal Entries.
//
//  Текст извлечён из PDF в packs-src/books/*.json (глава -> JournalEntry,
//  раздел -> JournalEntryPage). При заполнении названия предметов и акторов
//  из остальных компендиумов превращаются в ссылки @UUID — GUID берутся из
//  живых индексов паков, поэтому ничего не нужно прописывать вручную.
// ════════════════════════════════════════════════════════════════════════

import { isFeatureEnabled } from "../constants/features.mjs";

const SRC = "systems/warhammer-dbc/packs-src/books";

/** Книга -> компендиум. slug совпадает с именем JSON и хвостом id пака. */
export const BOOK_PACKS = [
  { slug: "logis",            pack: "book-logis",            label: "Логис-келья" },
  { slug: "core",             pack: "book-core",             label: "DoomBC — Основная книга" },
  { slug: "machines",         pack: "book-machines",         label: "DoomBC — Машины" },
  { slug: "chaos",            pack: "book-chaos",            label: "DoomBC — Хаос" },
  { slug: "void",             pack: "book-void",             label: "Книга Пустоты" },
  { slug: "aeldari",          pack: "book-aeldari",          label: "Книга Аэльдари" },
  { slug: "aeldari-branches", pack: "book-aeldari-branches", label: "Книга Аэльдари: Ответвления" },
  { slug: "eldar-vehicles",   pack: "book-eldar-vehicles",   label: "Книга Эльдар: Техника" },
  { slug: "battles",          pack: "book-battles",          label: "Книга Битв" },
  { slug: "origins-book",     pack: "book-homeworlds",       label: "Происхождения",   feature: "homeworlds" },
  { slug: "divinations-book", pack: "book-divinations",      label: "Предсказания",    feature: "divinations" },
  { slug: "power-armour",     pack: "book-power-armour",     label: "Силовая броня: без шлема и особенности" },
  { slug: "diseases",         pack: "book-diseases",         label: "Книга Болезней" },
  { slug: "daemonic-shells",  pack: "book-daemonic-shells",  label: "Книга Демонических Оболочек" },
  { slug: "toad-psykers",     pack: "book-toad-psykers",     label: "Жабья Книга Псайкеров" },
  { slug: "necrons",          pack: "book-necrons",          label: "Книга Некрон" },
  { slug: "tyranids",         pack: "book-tyranids",         label: "Тираниды DBC" }
];

/** Компендиумы, откуда берутся цели ссылок. */
const LINK_TYPES = new Set(["Item", "Actor"]);

/**
 * Слишком общие названия — ссылка на них только замусорит текст.
 * Сюда же попадает всё короче 4 символов.
 */
const STOP_NAMES = new Set([
  "Нож", "Меч", "Щит", "Броня", "Оружие", "Топор", "Копьё", "Копье", "Лук", "Дубина",
  "Сеть", "Плеть", "Кнут", "Яд", "Огонь", "Ужас", "Страх", "Сила", "Воля", "Тень",
  "Кровь", "Шок", "Металл", "Зверь", "Демон", "Псайкер", "Человек", "Мутация",
  "Knife", "Sword", "Shield", "Armour", "Armor", "Weapon", "Axe", "Spear", "Bow",
  "Net", "Whip", "Poison", "Fire", "Fear", "Force", "Will", "Blood", "Shock",
  "Beast", "Daemon", "Psyker", "Human", "Mutation", "Common", "Basic", "Melee",
  "Дракон", "Сосредоточение"   // корабль эльдар и ритуал Пустоты: в книгах это почти всегда другое
]);

// ── Индекс ссылок ────────────────────────────────────────────────────────

/**
 * name -> uuid по парам «название, uuid».
 * Имена вида «Bolt Pistol / Болт-пистолет» индексируются целиком и по частям.
 *
 * Половина индекса без обращений к Foundry: её же вызывает сборка паков в CI
 * (tools/book-docs.mjs), поэтому ссылки там расставляются ровно так же, как в
 * живом мире.
 */
export function indexNames(entries) {
  const map = new Map();
  const add = (name, uuid) => {
    const n = String(name || "").trim();
    if (n.length < 4 || STOP_NAMES.has(n)) return;
    if (!map.has(n)) map.set(n, uuid);            // первый найденный выигрывает
  };

  for (const { name, uuid } of entries) {
    add(name, uuid);
    // «Англ. / Рус.» — обе половины ведут на ту же запись.
    for (const part of String(name).split(/\s*\/\s*/)) add(part, uuid);
  }
  return map;
}

/** name -> uuid по всем предметным и акторным компендиумам системы. */
export async function buildLinkIndex() {
  const entries = [];
  for (const pack of game.packs) {
    if (pack.metadata.packageName !== "warhammer-dbc") continue;
    if (!LINK_TYPES.has(pack.metadata.type)) continue;
    let index;
    try { index = await pack.getIndex(); } catch (e) { continue; }
    for (const e of index) {
      entries.push({ name: e.name, uuid: `Compendium.${pack.collection}.${pack.metadata.type}.${e._id}` });
    }
  }
  return indexNames(entries);
}

/** Экранирование для вставки в регулярное выражение. */
const rx = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Регулярка по всем названиям строится один раз на индекс: страниц тысячи,
// пересобирать её на каждой было бы непозволительно дорого.
const PATTERNS = new WeakMap();
const CHUNK = 800;                       // запас против предела длины шаблона

function compile(names) {
  return new RegExp(`(?<![\\p{L}\\p{N}_])(${names.map(rx).join("|")})(?![\\p{L}\\p{N}_])`, "gu");
}

/** Один или несколько шаблонов по всем названиям индекса. */
function patternsFor(index) {
  let list = PATTERNS.get(index);
  if (list) return list;
  // Длинные названия проверяются первыми, иначе «Болтер» перебьёт «Тяжёлый болтер».
  const names = [...index.keys()].sort((a, b) => b.length - a.length);
  try {
    list = [compile(names)];
  } catch (e) {
    // Слишком длинный шаблон — режем на части, порядок «длинные раньше» сохраняется.
    list = [];
    for (let i = 0; i < names.length; i += CHUNK) list.push(compile(names.slice(i, i + CHUNK)));
  }
  PATTERNS.set(index, list);
  return list;
}

/**
 * Совпадение — лишь первое слово более длинного термина, а не сам термин:
 * «Rugged Hull» (свойство корабля) ≠ Черта «Rugged», «Enduring Spirit» ≠
 * «Enduring», жирное «Древний и мудрый» ≠ Талант «Древний», «Кузница Титана»
 * в кавычках ≠ инструмент «Кузница» (QA Книги Пустоты, 25.12).
 * @param {string} text   текстовый кусок между тегами
 * @param {number} at     где в нём начинается совпадение
 * @param {string} hit    само совпадение
 * @param {boolean} bold  кусок — весь текст жирного тега
 */
export function partOfLongerTerm(text, at, hit, bold) {
  const after = text.slice(at + hit.length);
  // Английский термин с заглавными словами: «Rugged Hull», «Void Shadow».
  if (/^[A-Za-z][A-Za-z'-]*$/.test(hit) && /^ [A-Z][a-z]/.test(after)) return true;
  // Название в «…» длиннее совпадения.
  const before = text.slice(0, at);   // само имя может начинаться с «: «Мучитель»
  if (before.lastIndexOf("«") > before.lastIndexOf("»") && !/^»/.test(after)) return true;
  // Жирный термин продолжается дальше совпадения словом (рейтинг «(5)», двоеточие, запятая —
  // не в счёт; перечень «Орки или Космодесант» — тоже: после «и/или» идёт новое имя с заглавной).
  return bold && /^ \p{L}/u.test(after) && !/^ (?:и|или) (?:\p{Lu}|т\.)/u.test(after);
}

/**
 * Расставляет ссылки @UUID в HTML страницы.
 * Каждое название линкуется один раз на страницу и только в тексте —
 * содержимое тегов и уже существующие ссылки не трогаются.
 */
export function linkify(html, index, { perPageLimit = 60 } = {}) {
  if (!index?.size) return html;

  const patterns = patternsFor(index);
  const used = new Set();
  let linked = 0;

  // Вставленные ссылки прячем под сентинел \0N\0: следующий шаблон
  // не должен найти совпадение внутри уже готового @UUID[...]{...}.
  const slots = [];
  let chunk = "", tail = "", bold = false;
  const link = (hit, _g, at) => {
    if (used.has(hit) || linked >= perPageLimit) return hit;
    if (partOfLongerTerm(chunk + tail, at, hit, bold)) return hit;
    const uuid = index.get(hit);
    if (!uuid) return hit;
    used.add(hit); linked++;
    slots.push(`@UUID[${uuid}]{${hit}}`);
    return `\0${slots.length - 1}\0`;
  };

  // Ссылки, уже стоящие в тексте (таблица эскадр Книги Пустоты), — тоже под
  // сентинел: имя внутри {…} не должно получить вторую ссылку.
  // Врезки и гайды «Логис-кельи» — целиком: подпись вкладки «Тело» не должна стать ссылкой на предмет.
  const pre = html.replace(/<(blockquote|section) class="wh-logis-(?:note|guide)">[\s\S]*?<\/\1>|@UUID\[[^\]]*\]\{[^}]*\}/g,
    m => { slots.push(m); return `\0${slots.length - 1}\0`; });

  // Режем на теги и текст: заменяем только в текстовых кусках.
  let prevTag = "";
  const out = pre.replace(/(<[^>]+>)|([^<]+)/g, (m, tag, text, off, all) => {
    if (tag) { prevTag = tag; return m; }
    if (!text) return m;
    // Импорт из docx режет жирное на куски: <strong>Rugged</strong><strong> </strong><strong>Hull</strong> —
    // термин читается по всем соседним кускам сразу.
    const rest = all.slice(off + text.length);
    const run = rest.match(/^(?:<\/(?:strong|b)>\s*<(?:strong|b)>[^<]*)*/i)[0];
    tail = run.replace(/<[^>]+>/g, "");
    bold = /^<(strong|b|h[1-6])\b/i.test(prevTag) && /^<\/(strong|b|h[1-6])>/i.test(rest.slice(run.length));
    let s = text;
    for (const p of patterns) { chunk = s; s = s.replace(p, link); }
    return s;
  });
  return out.replace(/\0(\d+)\0/g, (_, i) => slots[Number(i)]);
}

// ── Заполнение компендиумов ──────────────────────────────────────────────

/** Ждёт, пока опорные предметные компендиумы перестанут быть пустыми. */
async function waitForLibraries({ tries = 30, delay = 1000 } = {}) {
  const probes = ["warhammer-dbc.weapons", "warhammer-dbc.talents", "warhammer-dbc.traits"];
  for (let i = 0; i < tries; i++) {
    const packs = probes.map(id => game.packs.get(id)).filter(Boolean);
    if (!packs.length) return;                       // библиотек нет вовсе — ждать нечего
    if (packs.every(p => p.index.size > 0)) return;
    await new Promise(r => setTimeout(r, delay));
  }
  console.warn("Warhammer DBC | Библиотеки не наполнились вовремя — ссылок в книгах будет меньше.");
}

/**
 * Разметка разбора закладок PDF у раздела: где он заканчивается (`pdfEnd`),
 * какого уровня (`level`) и вычитан ли (`checked`). Нужна генератору книги, а
 * не игре, но обязана ехать в пак флагами: иначе извлечение её не вернёт, и
 * круговорот сборка → извлечение теряет разметку (на «Машинах» — 182 раздела).
 *
 * `title.level` для этого не годится: он пишется всегда (`p.level || 1`), и по
 * нему не отличить «уровень был 1» от «уровня не было вовсе».
 *
 * Ключ ставится ТОЛЬКО когда он есть в исходнике — иначе книги без разметки
 * (Хаос, Основная, Пустота) обросли бы ею на пустом месте, и круговорот показал
 * бы правку в каждой. Проверяется test/tools/book-roundtrip.test.mjs.
 *
 * Живёт здесь, а не в tools/: сборка компендиумов импортирует из этого файла
 * (indexNames, linkify), а не наоборот, и вторая копия разошлась бы с первой.
 */
export function outlineFlags(page) {
  const out = {};
  for (const key of ["pdfEnd", "level", "checked"]) {
    if (page?.[key] !== undefined) out[key] = page[key];
  }
  return out;
}

/**
 * Загружает книги в их компендиумы.
 * @param {boolean} force  перезалить даже непустые паки
 */
export async function fillBookPacks({ force = false, notify = true } = {}) {
  if (!game.user.isGM) return;

  const targets = [];
  for (const b of BOOK_PACKS) {
    // Книги подсистем (Происхождения/Предсказания) заполняются, только когда
    // соответствующая галочка в Дополнительном включена — как и их предметные
    // библиотеки (см. fillHomeworldPack/fillDivinationPack).
    if (b.feature && !isFeatureEnabled(b.feature)) continue;
    const pack = game.packs.get(`warhammer-dbc.${b.pack}`);
    if (!pack) { console.warn(`Warhammer DBC | Компендиум '${b.pack}' не найден.`); continue; }
    if (pack.index.size && !force) continue;
    targets.push({ ...b, pack });
  }
  if (!targets.length) return;

  if (notify) ui.notifications?.info(`Warhammer DBC: импорт книг (${targets.length})… это займёт время.`);

  // Предметные библиотеки наполняются своими хуками ready — дожидаемся их,
  // иначе ссылкам @UUID не на что указывать. Ждём ограниченно и не насмерть.
  await waitForLibraries();
  const index = await buildLinkIndex();
  let totalEntries = 0, totalLinks = 0;

  for (const t of targets) {
    let data;
    try {
      const res = await fetch(`${SRC}/${t.slug}.json`);
      if (!res.ok) throw new Error(res.statusText);
      data = await res.json();
    } catch (e) {
      console.error(`Warhammer DBC | Не удалось прочитать книгу ${t.slug}:`, e);
      continue;
    }

    try {
      if (t.pack.locked) await t.pack.configure({ locked: false });
      if (force && t.pack.index.size) {
        const old = t.pack.index.map(e => e._id);
        await JournalEntry.deleteDocuments(old, { pack: t.pack.collection });
      }

      const docs = data.entries.map((e, i) => ({
        name: e.name,
        pages: e.pages.map((p, j) => {
          const content = linkify(p.html, index);
          totalLinks += (content.match(/@UUID\[/g) || []).length;
          return {
            name: p.name,
            type: "text",
            title: { show: true, level: p.level || 1 },   // уровень раздела в закладках PDF
            sort: (j + 1) * 100,
            text: { format: 1, content },
            // Разметка разбора закладок (pdfEnd/level/checked) едет флагами —
            // тем же набором, что кладёт сборка (tools/book-docs.mjs). Иначе
            // книга, переимпортированная в мире, теряет её, и следующее
            // извлечение стирает разметку в исходнике.
            flags: { "warhammer-dbc": { book: t.slug, pdfPage: p.pdfPage, ...outlineFlags(p) } }
          };
        }),
        sort: (i + 1) * 100,
        flags: { "warhammer-dbc": { book: t.slug, pdfPage: e.pdfPage, source: data.file } }
      }));

      // Порциями: одна книга целиком может быть очень большой.
      for (let i = 0; i < docs.length; i += 20) {
        await JournalEntry.createDocuments(docs.slice(i, i + 20), { pack: t.pack.collection });
      }
      totalEntries += docs.length;
      console.log(`Warhammer DBC | Книга «${data.title}»: ${docs.length} глав.`);
    } catch (e) {
      console.error(`Warhammer DBC | Не удалось заполнить компендиум ${t.pack}:`, e);
    }
  }

  if (notify && totalEntries)
    ui.notifications?.info(`Warhammer DBC: загружено глав — ${totalEntries}, ссылок расставлено — ${totalLinks}.`);
}

/** Ручной перезапуск: game.warhammerDBC.importBooks({force:true}) */
export async function importBooks(opts = {}) { return fillBookPacks({ force: true, ...opts }); }
