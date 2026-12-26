// tools/unpack.mjs
// ════════════════════════════════════════════════════════════════════════
//  Извлекает компендиумы из LevelDB в исходники: npm run packs:unpack.
//  Обратная операция — npm run packs:build.
//
//  Библиотеки: packs-src/<имя пака>/ — по файлу на документ, как их пишет
//  инструмент Foundry.
//  Книги: packs-src/books/<slug>.json — по файлу на книгу, формат прежний,
//  его же читает импорт книг в живом мире (module/apps/books.mjs).
//
//  extractPack идёт с clean:true — папка исходника пака перезаписывается
//  целиком содержимым базы. Любая правка packs-src, которую не успели
//  закоммитить (а тем более — которую вообще не открывали в git add),
//  исчезла бы молча и без возможности восстановления. Поэтому перед
//  извлечением — сторож: незакоммиченные пути под packs-src останавливают
//  команду, пока их не сохранят или не подтвердят потерю флагом --force
//  (wdbc-bncx: словесное предупреждение в dbc-workflow уже не сработало
//  один раз, и требовать от каждого вызова помнить об этом руками — не план).
//
//  --force и --force-drift — два РАЗНЫХ согласия, не одно (wdbc-aje). --force
//  отвечает только за сторож выше: «снеси мою незакоммиченную правку».
//  --force-drift отвечает за отдельный сторож ниже (обратный рассинхрон,
//  wdbc-uozs): «сотри закоммиченные документы/главы книг, которых нет в
//  базе». До разделения один --force обслуживал оба — разработчик,
//  согласившийся снести свою мелкую правку, неожиданно давал согласие и на
//  стирание чужого закоммиченного контента, о котором не думал вовсе.
//
//  --pack=имя1,имя2 — снять только перечисленные паки (имена как в
//  system.json), не все LIBRARY_PACKS/JOURNAL_PACKS разом. Сторож дирти тоже
//  сужается до исходников этих паков: дрейф в одном паке больше не требует
//  вслепую трогать остальные и не может стереть чужой WIP в них (wdbc-3i9g,
//  инцидент 2026-09-03 — unpack без --pack затёр незакоммиченные правки в
//  packs-src/weapons, хотя дрейф был только в vehicles/bestiary/книгах).
// ════════════════════════════════════════════════════════════════════════

import { extractPack } from "@foundryvtt/foundryvtt-cli";
import { cpSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { NAME_LIMIT, safe } from "./pack-file-name.mjs";
import { JOURNAL_PACKS, LIBRARY_PACKS, ROOT, SRC_ROOT, abs, isPacksBusy, reportBusy } from "./packs.mjs";
import { bookSource } from "./book-source.mjs";
import { bookDocIds, linkIndexFrom } from "./book-docs.mjs";
import { currentSourceFingerprints, readStamp, recordSources, sourcesChangedSince, writeStamp } from "./pack-stamp.mjs";
import { allFingerprints } from "./pack-fingerprint.mjs";
import { uncommittedPacksSrc } from "./git-status.mjs";
import { docIdsIn, docsMissingInDb, shouldStopOnDrift } from "./pack-drift.mjs";

// ── --pack=имя1,имя2: сузить набор паков ──
const packArg = process.argv.find((a) => a.startsWith("--pack="));
const packFilter = packArg ? packArg.slice("--pack=".length).split(",").map((s) => s.trim()).filter(Boolean) : null;

const libraryPacks = packFilter ? LIBRARY_PACKS.filter((p) => packFilter.includes(p.name)) : LIBRARY_PACKS;
const journalPacks = packFilter ? JOURNAL_PACKS.filter((p) => packFilter.includes(p.name)) : JOURNAL_PACKS;

if (packFilter) {
  const known = new Set([...LIBRARY_PACKS, ...JOURNAL_PACKS].map((p) => p.name));
  const unknown = packFilter.filter((name) => !known.has(name));
  if (unknown.length) {
    console.error(`Неизвестные паки в --pack: ${unknown.join(", ")}`);
    console.error("Имена — как в system.json (поле packs[].name).");
    process.exit(1);
  }
}

// ── Сторож несохранённых правок packs-src ──
const FORCE = process.argv.includes("--force");
// ── Сторож ОБРАТНОГО рассинхрона (см. блок комментариев выше) — своё,
// отдельное от FORCE согласие: снести закоммиченные документы/главы книг,
// которых нет в базе (wdbc-aje).
const FORCE_DRIFT = process.argv.includes("--force-drift");
const guardRoots = packFilter
  ? [...libraryPacks.map((p) => p.src), ...journalPacks.map((b) => `${SRC_ROOT}/books/${b.slug}.json`)]
  : [SRC_ROOT];
const dirty = uncommittedPacksSrc(guardRoots);

if (dirty.length && !FORCE) {
  console.error(`В ${guardRoots.join(", ")} есть незакоммиченные правки — unpack перезапишет их содержимым живого компендиума:`);
  for (const path of dirty) console.error(`  ${path}`);
  console.error("");
  console.error("Сохраните их первым делом: git add -- packs-src && git commit");
  console.error("Если эти правки не нужны — снимите поверх них: npm run packs:unpack -- --force");
  process.exit(1);
}

// ── Сторож устаревшей базы: исходники менялись после последней сверки ──
// (wdbc-6dps). Сторож дрейфа ниже сравнивает только СОСТАВ документов и
// молчит, если база устарела по содержимому, а состав тот же: извлечение
// тогда тихо возвращает в packs-src старые значения полей. Так прошла вторая
// половина инцидента 14.09.2026. Здесь сверяются отпечатки исходников с теми,
// что сборка/извлечение записали в отметку: не совпали — packs-src ушёл
// вперёд (пулл, правка, другая ветка), а база не пересобрана.
//
// Согласие то же, что у сторожа дрейфа, --force-drift: оба про одно —
// «перепиши закоммиченные исходники тем, что лежит в базе».
const stalePacks = [...libraryPacks, ...journalPacks].filter(p => existsSync(abs(p.dir, "CURRENT")));
const sourceDrift = sourcesChangedSince(readStamp(), currentSourceFingerprints(stalePacks));
if ((sourceDrift === null || sourceDrift.length) && stalePacks.length && !FORCE_DRIFT) {
  if (sourceDrift === null) {
    console.error("Не с чем сверить исходники: отметка синхронизации записана до того, как в неё");
    console.error("стали класть отпечатки packs-src (или её нет вовсе). Устарела ли база — не видно.");
  } else {
    console.error("Исходники менялись после последней сверки с базой — база, похоже, УСТАРЕЛА:");
    console.error(`  ${sourceDrift.join(", ")}`);
    console.error("Извлечение вернуло бы в packs-src её старое содержимое, даже там, где состав документов совпадает.");
  }
  console.error("");
  console.error("Правок в игре не было — соберите базу из исходников: npm run packs:build");
  console.error("Правки в игре были, а исходники в этих паках не нужны — снимите поверх: npm run packs:unpack -- --force-drift");
  console.error("Правки есть с обеих сторон — снимите с --force-drift и верните нужное из git: git diff -- packs-src");
  process.exit(1);
}

// ── Имена файлов исходника ────────────────────────────────────────────────
const transformFolderName = (doc) => (doc.name ? safe(doc.name) : doc._id);

const transformName = (doc, { documentType, folder }) => {
  // Папку именует transformFolderName, её «_Folder.json» собирает сам CLI.
  if (documentType === "Folder") return null;
  const stem = doc.name ? `${safe(doc.name).slice(0, NAME_LIMIT)}_${doc._id}` : doc._id;
  return folder ? join(folder, `${stem}.json`) : `${stem}.json`;
};

const hasDb = (p) => {
  if (existsSync(abs(p.dir, "CURRENT"))) return true;
  console.warn(`пропущен ${p.name}: в ${p.dir} нет базы LevelDB`);
  return false;
};

// Сторож ОБРАТНОГО рассинхрона: исходники новее базы (wdbc-uozs).
//
// Извлечение идёт с clean:true — папка исходника перезаписывается составом
// базы целиком, поэтому документ, которого в базе НЕТ, из packs-src молча
// исчезает. Раньше это проверялось только в одну сторону (сборка не сносит
// ручные правки), и обратный случай стоил 45 удалённых файлов: ветка
// психосил «Мировой Певец» лежала в исходниках и отсутствовала в собранном
// компендиуме.
//
// Поэтому извлекаем СНАЧАЛА во временный каталог, сравниваем состав по
// идентификаторам документов и только потом переносим на место.
//
//  И — отдельно от сверки состава — извлечение НИЧЕГО не пишет в исходники,
//  пока не проверены ВСЕ паки. Раньше запись шла внутри того же цикла: пак
//  без расхождения перезаписывался сразу, а отказ печатался только после
//  цикла, когда часть исходников уже была затёрта. Из-за этого wdbc-aje
//  дважды выглядел как «обе команды напечатали отказ, ничего не
//  форсировали — и packs-src всё равно переписан»: 10.09.2026 на 510
//  файлах, 14.09.2026 на 1226 файлах и 150 тысячах удалённых строк.
//  Теперь сначала стадия для всех паков, потом общее решение, и только
//  затем перенос на место.
const libTmp = mkdtempSync(join(tmpdir(), "dbc-unpack-lib-"));
const behind = [];
const staged = [];   // {pack, src, stage} — готовы к переносу, если отказа не будет

let done = 0;
try {
  for (const p of libraryPacks) {
    if (!hasDb(p)) continue;
    const stage = join(libTmp, p.name);
    // Временный каталог наполняется КОПИЕЙ текущего исходника, и это не
    // оптимизация, а условие правильности: `omitVolatile` не переписывает
    // файл, только если ему есть с чем сравнить. Извлечение в пустой каталог
    // сравнивать не с чем, поэтому каждый файл пишется заново — и порядок
    // ключей в JSON может разойтись с тем, что лежит в репозитории. Ровно так
    // и вышло: круговорот компендиумов на CI покраснел на одном документе,
    // у которого поле `_key` переехало в конец объекта, хотя данные те же.
    if (existsSync(abs(p.src))) cpSync(abs(p.src), stage, { recursive: true });
    // clean снимает файлы удалённых документов, omitVolatile не переписывает
    // файл, если изменились только метки времени в _stats.
    try {
      await extractPack(abs(p.dir), stage, {
        folders: true, clean: true, omitVolatile: true, transformFolderName, transformName
      });
    } catch (e) {
      // Запущенная Foundry держит базы открытыми — из стека ядра это не следует.
      if (isPacksBusy(e)) { reportBusy(e, "снять"); process.exit(1); }
      throw e;
    }

    const srcIds = docIdsIn(abs(p.src));
    const lost = docsMissingInDb(srcIds.keys(), docIdsIn(stage).keys());
    if (shouldStopOnDrift(lost.length, FORCE_DRIFT)) {
      behind.push({ pack: p.name, files: lost.map(id => srcIds.get(id)) });
      continue;
    }
    staged.push({ pack: p.name, src: p.src, stage });
  }

  // Перенос на место — только когда ни один пак не дал расхождения.
  if (!behind.length) {
    for (const { pack, src, stage } of staged) {
      rmSync(abs(src), { recursive: true, force: true });
      cpSync(stage, abs(src), { recursive: true });
      console.log(`извлечён ${pack} → ${src}`);
      done++;
    }
  }
} finally {
  rmSync(libTmp, { recursive: true, force: true });
}

if (behind.length) {
  console.error("База ОТСТАЁТ от исходников — извлечение стёрло бы то, чего в ней нет:");
  for (const { pack, files } of behind) {
    console.error(`  ${pack}: ${files.length} докум. только в packs-src`);
    for (const file of files.slice(0, 5)) console.error(`    ${file.replace(ROOT, "")}`);
    if (files.length > 5) console.error(`    …и ещё ${files.length - 5}`);
  }
  console.error("");
  console.error("Похоже, packs-src правили и не собирали. Соберите базу: npm run packs:build");
  console.error("Если эти документы не нужны — снимите поверх них: npm run packs:unpack -- --force-drift");
  process.exit(1);
}

// Книги извлекаются во временную папку по документу на файл, а в исходник
// пишутся одним файлом на книгу: так их читает импорт в мире.
const tmp = mkdtempSync(join(tmpdir(), "dbc-unpack-"));
// Тот же индекс, что у сборки: по нему извлечение узнаёт её ссылки (book-source.mjs, unlink).
const linkIndex = linkIndexFrom(LIBRARY_PACKS.map(p => ({ ...p, dir: abs(p.src) })));
const bookBehind = [];
const stagedBooks = [];   // {slug, file, source} — записываются только без отказа
try {
  for (const b of journalPacks) {
    if (!hasDb(b)) continue;
    const stage = join(tmp, b.name);
    await extractPack(abs(b.dir), stage, {});
    const docs = readdirSync(stage)
      .filter(f => f.endsWith(".json"))
      .map(f => JSON.parse(readFileSync(join(stage, f), "utf8")));
    const file = abs(`${SRC_ROOT}/books/${b.slug}.json`);
    const existing = JSON.parse(readFileSync(file, "utf8"));

    // Тот же сторож обратного рассинхрона, что и у библиотек чуть выше
    // (wdbc-uozs, теперь и wdbc-aje): bookSource строит книгу ЦЕЛИКОМ из
    // того, что нашлось в базе — глава или раздел, дописанные в исходник, но
    // ещё не собранные (npm run packs:build не гоняли), молча исчезли бы.
    const oldIds = bookDocIds(b, existing);
    const dbIds = new Map();
    for (const doc of docs) {
      dbIds.set(String(doc._id), doc.name);
      for (const page of doc.pages ?? []) dbIds.set(String(page._id), `${doc.name} → ${page.name}`);
    }
    const lost = docsMissingInDb(oldIds.keys(), dbIds.keys());
    if (shouldStopOnDrift(lost.length, FORCE_DRIFT)) {
      bookBehind.push({ book: b.slug, items: lost.map(id => oldIds.get(id)) });
      continue;
    }

    stagedBooks.push({ slug: b.slug, file, source: bookSource(existing, docs, linkIndex) });
  }

  // Та же отсрочка записи, что и у библиотек выше: ни одна книга не
  // перезаписывается, пока не проверены все.
  if (!bookBehind.length) {
    for (const { slug, file, source } of stagedBooks) {
      // Перевод строки в конце — как у extractPack (CLI пишет `JSON.stringify(...) + "\n"`,
      // lib/package.mjs). Без него круговорот сборка → извлечение показывал правку в каждой
      // книге, а тест ниже сверяет исходники именно с тем, что пишут инструменты.
      writeFileSync(file, JSON.stringify(source, null, 1) + "\n", "utf8");
      const pages = source.entries.reduce((n, e) => n + e.pages.length, 0);
      console.log(`извлечена книга ${slug}: глав — ${source.entries.length}, разделов — ${pages}`);
      done++;
    }
  }
} finally {
  rmSync(tmp, { recursive: true, force: true });
}

if (bookBehind.length) {
  console.error("Исходники книг ОБГОНЯЮТ базу — извлечение стёрло бы главы/разделы, которых там ещё нет:");
  for (const { book, items } of bookBehind) {
    console.error(`  ${book}: ${items.length} шт. только в packs-src`);
    for (const name of items.slice(0, 5)) console.error(`    ${name}`);
    if (items.length > 5) console.error(`    …и ещё ${items.length - 5}`);
  }
  console.error("");
  console.error("Похоже, книгу правили и не собирали. Соберите базу: npm run packs:build");
  console.error("Если эти главы/разделы не нужны — снимите поверх них: npm run packs:unpack -- --force-drift");
  process.exit(1);
}

// Правки сняты в исходники — базы и packs-src снова сведены. Сборка сверяется
// с этой отметкой и без неё считала бы ручные правки несохранёнными вечно.
// Отметка одна на весь packs-src (не по паку) — при --pack сдвигать её нельзя:
// это скрыло бы от следующей ПОЛНОЙ сборки уже существующий, не тронутый
// сейчас дрейф в паках вне фильтра. Цена — следующий packs:build может
// потребовать --force именно для только что снятых паков (их база не старше
// новой отметки не станет), это не опасно: --force там примет ровно то, что
// мы только что записали в исходники.
//
// Отпечатки исходников считаются ПОСЛЕ записи: это то, что теперь лежит в
// packs-src и совпадает с базой. При --pack сверка обновляется только у снятых
// паков — время и отпечатки баз остаются прежними (wdbc-6dps).
if (packFilter) {
  recordSources(currentSourceFingerprints([...libraryPacks, ...journalPacks]));
  console.log("--pack задан: отметка синхронизации не сдвинута (сдвигает только полный запуск).");
} else {
  await writeStamp(Date.now(), await allFingerprints([...libraryPacks, ...journalPacks], abs),
    currentSourceFingerprints([...libraryPacks, ...journalPacks]));
}

console.log(`Готово: ${done} из ${libraryPacks.length + journalPacks.length}.`);
console.log("Правки в исходниках — их можно коммитить: git add packs-src");
