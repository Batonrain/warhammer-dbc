// module/apps/content-sync.mjs
// ════════════════════════════════════════════════════════════════════════════
//  «Обновить мир» — сверка предметов на актёрах с текущими данными пака и
//  выборочное применение изменений (кнопка в системных Настройках).
//
//  Сопоставление: сперва _stats.compendiumSource, затем имя (двуязычное
//  «A / Б» матчится целиком и любой половиной) — приём, уже используемый в
//  module/migrations/ship-hulls.mjs и tech-power-costs.mjs, здесь обобщён на
//  все типы предметов сразу.
//
//  Диффинг — трёхсторонний per-field, БЕЗ жёсткого списка «эти поля можно
//  трогать» по типу предмета (см. doombc-race-def-field-whitelist — ловушка
//  ручных списков полей). У каждого поля своя опорная точка —
//  flags.warhammer-dbc.contentSync.baseline.<path>: значение system.<path> на
//  момент, когда его в последний раз явно приняли из пака (или, если поля там
//  ещё нет, — просто текущее значение на предмете: считаем его «уже
//  актуальным», пока пак не докажет обратное). Поле:
//    • пак не менял относительно опоры            → не показываем вовсе;
//    • пак поменял, актёр не менял (== опоре)      → "clean", применимо;
//    • пак поменял И актёр поменял (оба ≠ опоре)   → "conflict", решает ГМ.
//  Такая опора на поле, а не на целый предмет, автоматически воспроизводит
//  уже существующее правило из tech-power-costs.mjs («цена, правленная
//  руками, не трогается») для абсолютно любого поля любого из 41 типа, без
//  отдельного спецкейса — и самовосстанавливается для предметов, попавших на
//  актёра позже: у них опоры ещё нет, так что первое расхождение с паком
//  тоже безопасно считается «чистым».
//
//  Область — только предметы актёров (game.actors → actor.items), включая
//  выданные автоматически (flags.warhammer-dbc.grantedByItem): их содержимое
//  не обновляет никто — syncGrantedEquipment/syncGrantedAbilities
//  (module/apps/mechanics.mjs) при существующей записи её просто пропускают.
// ════════════════════════════════════════════════════════════════════════════

import { ITEM_TYPES } from "../constants/items.mjs";
import { contribOf } from "../rules/flesh-is-weak.mjs";
import { isGrantedPower } from "../rules/granted-powers.mjs";

const FLAG = "warhammer-dbc";
const BASELINE_PATH = "contentSync.baseline";

// ────────────────────────────────────────────────────────────────────────────
//  Механика Конструктора (wdbc-lddr) участвует в сверке НАРАВНЕ с полями
//  system — как отдельное виртуальное «поле».
//
//  Почему это понадобилось. Механика предмета живёт не в system, а во
//  flags.warhammer-dbc.mechanics, и сверка её не видела вовсе. У персонажа,
//  созданного ДО правки пака, Талант обновлял ОПИСАНИЕ (system.notes в сверку
//  входит) и не получал самой механики: на листе было написано, что работает,
//  а работать было нечему. Хуже, чем «не работает», — текст врал.
//
//  Почему безопасно. Механика получает свою опору, как и любое поле: правка,
//  сделанная ГМом на конкретном предмете актёра, расходится с опорой и уходит
//  в «конфликт» (решает ГМ), а не затирается паком молча. Опора лежит
//  отдельным флагом, а не ключом внутри baseline: baseline — это снимок
//  system целиком (см. migrations/content-sync-baseline.mjs), и подмешивать
//  туда не-system значение значило бы сломать его смысл.
// ────────────────────────────────────────────────────────────────────────────

/** Виртуальный путь «поля» Механики. «@» не встречается в ключах system. */
export const MECH_PATH = "@mechanics";
const MECH_BASELINE_PATH = "contentSync.mechanicsBaseline";

// ────────────────────────────────────────────────────────────────────────────
//  ActiveEffect предмета (wdbc-9aj9) — третье виртуальное «поле», наравне с
//  system и Механикой.
//
//  Почему понадобилось. Сверка сравнивала только system.* и Механику, а
//  встроенную коллекцию эффектов не смотрела вовсе — и любая поломка, осевшая
//  в эффекте, «Обновить мир» не лечила и даже не показывала: окно рапортовало,
//  что расхождений нет. Так вышло с Боевыми Латами Скитарии: одноразовая
//  миграция (module/migrations/item-effects.mjs) перенесла очки брони в
//  ActiveEffect на предмете, пак потом починили, у нового персонажа всё верно,
//  а у старого броня по-прежнему задваивалась — 12/14/12/10 вместо 6/7/5/5.
//
//  ЧТО СРАВНИВАЕТСЯ, а что нет. Только содержательная часть эффекта: имя,
//  changes, перенос на актора и статусы. Остальное — состояние конкретной
//  копии, и сравнивать его значило бы завалить окно ложными строками:
//    • `disabled` ведёт syncItemEffectsDisabled (module/apps/effects.mjs) по
//      надетости предмета — у снятого предмета он всегда разойдётся с паком;
//    • `_id`, `origin`, `_stats`, `sort` уникальны для копии;
//    • эффекты с флагом `mechEntry` ведёт сам Конструктор
//      (syncMechanicsEffects) — их в паке может не быть вовсе, и трогать их
//      отсюда значило бы драться с ним за одну и ту же коллекцию.
// ────────────────────────────────────────────────────────────────────────────

/** Виртуальный путь «поля» эффектов предмета. */
export const EFFECTS_PATH = "@effects";
const EFFECTS_BASELINE_PATH = "contentSync.effectsBaseline";

// ────────────────────────────────────────────────────────────────────────────
//  Название — четвёртое виртуальное «поле», только у корабельных предметов
//  (Книга Пустоты v4, ответ Сергея 3А: корабли мира получают «новые числа и
//  имена»). v4 переименовала корпуса и узлы, а предмет на корабле хранит имя
//  копией. Без своей опоры строка всегда «решает ГМ»: имя на корабле могли
//  поменять руками, а сравнивать не с чем.
// ────────────────────────────────────────────────────────────────────────────

/** Виртуальный путь названия предмета. */
export const NAME_PATH = "@name";
const NAME_BASELINE_PATH = "contentSync.nameBaseline";
const NAME_SYNC_TYPES = new Set(["component", "smallCraft", "shipHull", "cargo"]);

/** Список эффектов документа: настоящая коллекция Foundry или простой массив. */
function effectDocs(doc) {
  const raw = doc?.effects;
  return Array.isArray(raw) ? raw : (raw?.contents ?? []);
}

/** Флаг эффекта — у документа Foundry он за getFlag, у слепка пака в data. */
function effectFlag(fx, key) {
  return fx?.getFlag?.(FLAG, key) ?? fx?.flags?.[FLAG]?.[key];
}

/** Одна правка эффекта без служебных полей. */
function normalizeChange(c) {
  return {
    key: String(c?.key ?? ""),
    type: String(c?.type ?? c?.mode ?? ""),
    value: c?.value ?? "",
    phase: String(c?.phase ?? ""),
    priority: Number(c?.priority) || 0
  };
}

/**
 * Содержательный слепок эффектов документа — то, что вообще имеет смысл
 * сверять с паком. Порядок эффектов в коллекции не значим (он зависит от
 * порядка создания копии), поэтому список сортируется по имени.
 */
export function effectsOf(doc) {
  return effectDocs(doc)
    .filter(fx => !effectFlag(fx, "mechEntry"))
    .map(fx => ({
      name: String(fx?.name ?? ""),
      transfer: fx?.transfer !== false,
      statuses: [...(fx?.statuses ?? [])].map(String).sort(),
      changes: (fx?.system?.changes ?? fx?.changes ?? []).map(normalizeChange)
    }))
    .sort((a, b) => a.name.localeCompare(b.name, "ru"));
}

/** Механика документа (предмета актёра или документа пака) — всегда массив. */
function mechanicsOf(doc) {
  const arr = doc?.flags?.[FLAG]?.mechanics;
  return Array.isArray(arr) ? arr : [];
}

/** Подпись поля для окна: у виртуального поля Механики она человеческая. */
export function fieldLabel(path) {
  if (path === MECH_PATH)    return "МЕХАНИКА (Конструктор)";
  if (path === EFFECTS_PATH) return "Эффекты предмета (ActiveEffect)";
  if (path === NAME_PATH)    return "Название";
  return path;
}

/**
 * Значение поля для показа в окне. Механика — дерево групп и записей, её JSON
 * занял бы весь экран и ничего бы не сказал: показываем сводку по записям.
 */
export function describeValue(path, value) {
  if (path === EFFECTS_PATH) return describeEffects(value);
  if (path !== MECH_PATH) return null;
  const groups = Array.isArray(value) ? value : [];
  const labels = [];
  const walk = entries => {
    for (const e of entries || []) {
      if (e?.kind === "group") walk(e.group?.entries);
      else if (e) labels.push(String(e.label || e.kind || "запись"));
    }
  };
  for (const g of groups) walk(g.entries);
  if (!labels.length) return "—";
  const head = labels.slice(0, 4).join(", ");
  return labels.length > 4
    ? `${labels.length} записей: ${head}…`
    : `${labels.length} ${labels.length === 1 ? "запись" : "записи"}: ${head}`;
}

/**
 * Эффекты для окна: имя эффекта и что именно он правит. Полный JSON занял бы
 * весь экран, а важно ровно одно — какие поля меняются и на сколько.
 */
function describeEffects(value) {
  const list = Array.isArray(value) ? value : [];
  if (!list.length) return "—";
  return list.map(fx => {
    const what = (fx.changes || [])
      .map(c => `${c.key} ${c.type === "add" ? "+" : ""}${c.value}`)
      .join(", ");
    return `${fx.name}${what ? ` (${what})` : ""}`;
  }).join("; ");
}

/**
 * Ключи для поиска по имени: полное имя + обе половины двуязычного "A / Б" —
 * без учёта регистра, как в matchHullDoc (module/migrations/ship-hulls.mjs).
 */
export function nameKeys(name) {
  const n = String(name || "").trim().toLowerCase();
  if (!n) return [];
  const keys = new Set([n]);
  for (const part of n.split("/").map(s => s.trim()).filter(Boolean)) keys.add(part);
  return [...keys];
}

/** Глубокое сравнение значений поля (примитив/массив/plain-object). */
export function sameValue(a, b) {
  if (a === b) return true;
  if (typeof a !== typeof b || a == null || b == null) return false;
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
    return a.every((v, i) => sameValue(v, b[i]));
  }
  if (typeof a === "object") {
    const ak = Object.keys(a), bk = Object.keys(b);
    if (ak.length !== bk.length) return false;
    return ak.every(k => Object.prototype.hasOwnProperty.call(b, k) && sameValue(a[k], b[k]));
  }
  return false;
}

/**
 * Метка «под этим именем в паке лежат РАЗНЫЕ документы» — имя ничего не решает
 * (task-8d6a; то же правило, что module/migrations/pack-source.mjs::AMBIGUOUS).
 * Граната «Rad / Рад» (2d10) и ракета «Rad / Ракета: Рад» (4d10) обе отзываются
 * на «rad»: раньше побеждал последний попавшийся, и копия с именем просто «Rad»
 * без uuid источника сверялась с чужими числами.
 */
const AMBIGUOUS = Symbol("ambiguous");

/** Что в документе важно для сверки: поля system, Механика, эффекты. */
const packAnswer = doc => ({ system: doc?.system ?? {}, mech: mechanicsOf(doc), effects: effectsOf(doc) });

/**
 * Индекс документов пака: по uuid и по "type::имя" (для отката по имени).
 * Ключ имени, под которым лежат документы с РАЗНЫМ содержимым, помечается
 * неоднозначным; одинаковое содержимое (одна запись в двух паках) не мешает.
 */
export function buildPackIndex(docs, actorDocs = []) {
  const byUuid = new Map();
  // Акторы паков (существа, машины): предмет копии сверяется с тем же предметом своего актора
  // компендиума, а не с одноимённой вещью библиотеки (аудит 25.12, порция 5, п.1в).
  const actorsByUuid = new Map(actorDocs.filter(a => a?.uuid).map(a => [a.uuid, a]));
  const byTypeName = new Map();
  for (const doc of docs) {
    if (!doc?.uuid) continue;
    byUuid.set(doc.uuid, doc);
    for (const k of nameKeys(doc.name)) {
      const key = `${doc.type}::${k}`;
      const prev = byTypeName.get(key);
      if (prev === undefined) byTypeName.set(key, doc);
      else if (prev !== AMBIGUOUS && !sameValue(packAnswer(prev), packAnswer(doc))) byTypeName.set(key, AMBIGUOUS);
    }
  }
  return { byUuid, byTypeName, actorsByUuid };
}

/**
 * Документ пака для предмета актёра: сперва compendiumSource, затем имя того же
 * типа (целиком, потом половинами). Неоднозначный ключ пропускается — решить
 * может другая половина; не решила никто — null («Без соответствия в паке»).
 */
export function matchPackSource(item, index) {
  const src = item._stats?.compendiumSource;
  if (src && index.byUuid.has(src)) return index.byUuid.get(src);
  for (const key of nameKeys(item.name)) {
    const doc = index.byTypeName.get(`${item.type}::${key}`);
    if (doc && doc !== AMBIGUOUS) return doc;
  }
  return null;
}

/**
 * Источник предмета с тем, КАК он найден (аудит 25.12, порция 5, п.1в). Актёр из компендиума —
 * тот же предмет (по _id) его актора в паке; иначе compendiumSource; иначе имя (byName: true —
 * галочка по умолчанию не ставится, совпадение по имени не доказывает, что это та же вещь).
 */
export function matchPackSourceFor(item, index, actor = null) {
  const aSrc = actor?._stats?.compendiumSource;
  const packActor = aSrc ? index.actorsByUuid?.get(aSrc) : null;
  if (packActor) {
    // Тот же id — ещё не та же вещь: «Вариант орудия» машины меняет предмет, сохраняя id
    // (аудит 25.12, порция 6, п.1). Свой — только при том же типе и общей половине имени.
    const emb = [...(packActor.items ?? [])].find(i => (i.id ?? i._id) === item.id);
    const own = nameKeys(item.name);
    if (emb && emb.type === item.type && nameKeys(emb.name).some(k => own.includes(k))) return { doc: emb, byName: false };
  }
  const src = item._stats?.compendiumSource;
  if (src && index.byUuid.has(src)) return { doc: index.byUuid.get(src), byName: false };
  const doc = matchPackSource(item, index);
  return { doc, byName: !!doc };
}

/**
 * Поля СОСТОЯНИЯ копии — их меняет игра или ГМ (надето, мод на стволе, патроны в магазине,
 * степень болезни, место стрелка на машине). Пак им не источник: «Обновить мир» их не
 * предлагает никогда (аудит 25.12, порция 5, п.1а — одно «Применить» снимало оружие и броню).
 */
export const STATE_FIELDS = new Set(["equipped", "installedOn", "specialization", "purchased", "granted", "quality",
  "magazineCur", "quantity", "loadedAmmoId", "currentRating", "status", "active", "severity", "isSustained", "charges",
  "legacyWeapon", "daemonWeapon", "vehicleMount",
  // порция 6, п.4: тоже меняет игра
  "jammed", "destroyed", "stored", "needsRecharge", "rechargeTurnsRemaining", "sustained", "compiled", "sustainedDegree",
  "activeEffect", "spent", "wear", "breached", "submutation", "infectedAt", "comaAt", "damaged", "onFire", "depressurized", "state", "qty"]);
const RATING_FIELDS = new Set(["rating", "rating2", "rating3"]);

/** Своя опора поля — та, что записала сама сверка при применении (не снимок миграции с предмета). */
export function hasOwnBaseline(item, path) {
  const cs = item.flags?.[FLAG]?.contentSync ?? {};
  // Опору «МЕХАНИКИ» пишут и миграции (daemonic-radiation, machine-immunities…) — сама по себе она
  // не доказывает «принято сверкой». Своя — только с отметкой accepted (возврат QA 25.12:
  // первое открытие отмечало поля МЕХАНИКА у настоящих персонажей).
  if (path === MECH_PATH) return Array.isArray(cs.mechanicsBaseline) && cs.accepted?.[MECH_PATH] === true;
  if (path === EFFECTS_PATH) return Array.isArray(cs.effectsBaseline);
  if (path === NAME_PATH) return cs.nameBaseline !== undefined;
  return cs.accepted?.[path] === true;
}

/** Снимок-опора для конкретного поля: сохранённый флаг либо (если его ещё нет) текущее значение на предмете. */
function baselineFor(item, path) {
  if (path === MECH_PATH) {
    const stored = item.flags?.[FLAG]?.contentSync?.mechanicsBaseline;
    return Array.isArray(stored) ? stored : mechanicsOf(item);
  }
  if (path === EFFECTS_PATH) {
    const stored = item.flags?.[FLAG]?.contentSync?.effectsBaseline;
    return Array.isArray(stored) ? stored : effectsOf(item);
  }
  if (path === NAME_PATH) return item.flags?.[FLAG]?.contentSync?.nameBaseline ?? item.name;

  const stored = item.flags?.[FLAG]?.contentSync?.baseline;
  if (stored && Object.prototype.hasOwnProperty.call(stored, path)) return stored[path];
  return item.system?.[path];
}

/** Значение поля на предмете актёра или в документе пака. */
function valueAt(doc, path) {
  if (path === MECH_PATH)    return mechanicsOf(doc);
  if (path === EFFECTS_PATH) return effectsOf(doc);
  if (path === NAME_PATH)    return doc?.name;
  return doc?.system?.[path];
}

/**
 * Различия одного предмета актёра относительно найденного документа пака,
 * по верхнеуровневым ключам system. Только поля, где пак реально разошёлся
 * с опорой — остальные не интересны, даже если актёр их правил сам.
 */
export function diffItemAgainstPack(item, packDoc) {
  if (!packDoc) return [];
  const out = [];
  // Механика и эффекты идут последними и на равных правах с полями system
  // (wdbc-lddr, wdbc-9aj9).
  const virtual = NAME_SYNC_TYPES.has(packDoc.type) ? [MECH_PATH, EFFECTS_PATH, NAME_PATH] : [MECH_PATH, EFFECTS_PATH];
  for (const path of [...Object.keys(packDoc.system || {}), ...virtual]) {
    // Выданная сила бесплатна (cost 0): книжная цена пака ей не «обновление», иначе
    // первый же прогон вернул бы списание опыта (rules/granted-powers.mjs).
    if (path === "cost" && isGrantedPower(item)) continue;
    if (STATE_FIELDS.has(path)) continue;
    // Степень Черты (и любого шаблона «(X)») вписана в копию под конкретное существо/персонажа:
    // Страх, Демоническое Присутствие (X/Y), Многоногая (порция 6, п.4).
    if (RATING_FIELDS.has(path) && (packDoc.type === "trait" || /\(X\)/.test(String(packDoc.name ?? "")))) continue;
    const packVal = valueAt(packDoc, path);
    const baseVal = baselineFor(item, path);
    // Рейтинг Machine несёт +N от Таланта «Плоть Слаба» (флаг вклада). Опора рейтинга
    // бывает трёх видов: значение пака (без +N — её пишет сама сверка), неявная
    // (текущее значение на предмете — с +N) и снятая миграцией с актора (тоже с +N).
    // Без поправки рейтинг «не равен опоре» и строка висела бы конфликтом с ГМом при
    // каждом прогоне, хотя руками рейтинг никто не правил.
    const fiw = path === "rating" && typeof baseVal === "number" ? contribOf(item) : 0;
    if (sameValue(packVal, baseVal)) continue;
    // Неявная опора включает +N: пак, равный опоре без +N, не менялся — строки нет.
    // Только для неявной: у записанной опоры «пак упал ровно на N» — настоящая правка.
    const explicit = Object.prototype.hasOwnProperty.call(item.flags?.[FLAG]?.contentSync?.baseline ?? {}, path);
    if (fiw && !explicit && sameValue(packVal, baseVal - fiw)) continue;
    const actorVal = valueAt(item, path);
    // Чисто, если актёр — это опора (с +N) или опора + вклад Таланта.
    const status0 = sameValue(actorVal, baseVal) || (fiw > 0 && sameValue(actorVal - fiw, baseVal));
    let status = status0 ? "clean" : "conflict";

    // Эффекты БЕЗ сохранённой опоры — всегда «решает ГМ», даже когда по
    // формуле выходит «чисто» (wdbc-9aj9, найдено живой проверкой).
    //
    // Опора у поля без своего снимка берётся равной текущему значению, и тогда
    // любое расхождение с паком автоматически считается «чистым» — то есть
    // «актёр не правил». Для полей system это приемлемо: их правит ГМ через
    // лист, и снимок опоры у старых предметов уже проставлен миграцией. Для
    // эффектов снимка нет ни у одного предмета в мире, а правка руками —
    // штатный способ работы с шаблонными Чертами вида «Сверхъестественная
    // Сила (X)»: в паке лежит дефолтный +1, а ГМ вписывает степень конкретного
    // персонажа. Замер на живом мире: у двух персонажей стояло верное +2, и
    // строка предлагала «безопасно» откатить его на паковый +1.
    //
    // Утверждать «актёр не правил», когда сравнивать не с чем, значит врать.
    // Один прогон с применением проставит опору, и дальше поле заработает как
    // все остальные.
    if (path === EFFECTS_PATH && !Array.isArray(item.flags?.[FLAG]?.contentSync?.effectsBaseline))
      status = "conflict";
    if (path === NAME_PATH && item.flags?.[FLAG]?.contentSync?.nameBaseline === undefined)
      status = "conflict";

    out.push({ path, baseVal, actorVal, packVal, status });
  }
  return out;
}

/**
 * Отчёт по набору {id,name,items[]} (актёры или их упрощённые слепки — чистая
 * функция, без обращения к game.*). Строки группируются по (packDoc.uuid,
 * поле) для читаемого превью; реальная единица применения — запись
 * entries[] (один предмет одного актёра), не вся группа.
 */
export function buildSyncReport(actors, index) {
  const rows = new Map();
  const unmatched = [];
  for (const actor of actors) {
    for (const item of actor.items || []) {
      const { doc: packDoc, byName } = matchPackSourceFor(item, index, actor);
      if (!packDoc) {
        unmatched.push({
          actorId: actor.id, actorName: actor.name,
          itemId: item.id, itemName: item.name, itemType: item.type,
          itemTypeLabel: ITEM_TYPES[item.type] || item.type
        });
        continue;
      }
      for (const d of diffItemAgainstPack(item, packDoc)) {
        const key = `${packDoc.uuid}::${d.path}`;
        if (!rows.has(key)) {
          rows.set(key, {
            key, packUuid: packDoc.uuid, packName: packDoc.name,
            itemType: packDoc.type, itemTypeLabel: ITEM_TYPES[packDoc.type] || packDoc.type,
            path: d.path, packVal: d.packVal, packActive: packDoc.system?.active, entries: []
          });
        }
        rows.get(key).entries.push({
          // С id актора: копии из компендиума несут одинаковые id предметов (порция 6, п.2).
          entryKey: `${actor.id}::${item.id}::${d.path}`,
          actorId: actor.id, actorName: actor.name, actorType: actor.type, itemId: item.id,
          actorVal: d.actorVal, baseVal: d.baseVal, status: d.status,
          // Без своей опоры или найдено только по имени — сверке нечем доказать «актёр не правил»:
          // строку видно, галочка не ставится (аудит 25.12, порция 5, п.1б).
          soft: byName || !hasOwnBaseline(item, d.path), byName
        });
      }
    }
  }
  return { rows: [...rows.values()], unmatched };
}

/**
 * Что отмечено в окне сразу: чистые записи, кроме кораблей. Узлы игрового
 * корабля ГМ подбирает под кампанию, одно «Применить» переписало бы их (QA 24.12).
 */
export function defaultSyncSelection(rows) {
  const out = new Set();
  for (const row of rows) for (const e of row.entries)
    if (e.status === "clean" && !e.soft && e.actorType !== "ship") out.add(e.entryKey);
  return out;
}

/**
 * Кнопка «Отметить без правок»: поле на персонаже не меняли, источник найден точно, не корабль.
 * Сама сверка их не отмечает (опора не своя, см. soft) — решает МИ одним нажатием, а не построчно.
 */
export function cleanSyncSelection(rows) {
  return new Set(rows.flatMap(r => r.entries)
    .filter(e => e.status === "clean" && !e.byName && e.actorType !== "ship").map(e => e.entryKey));
}

/** Полные документы всех паков-библиотек предметов системы (Document Item). */
export async function allItemPackDocs() {
  const packs = game.packs.filter(p => p.documentName === "Item" && p.metadata.packageName === "warhammer-dbc");
  const lists = await Promise.all(packs.map(p => p.getDocuments()));
  return lists.flat();
}

/** Полные документы паков-акторов системы (существа, машины) — источник предметов их копий. */
export async function allActorPackDocs() {
  const packs = game.packs.filter(p => p.documentName === "Actor" && p.metadata.packageName === "warhammer-dbc");
  const lists = await Promise.all(packs.map(p => p.getDocuments()));
  return lists.flat();
}

/** Живой отчёт по всем актёрам мира. */
export async function buildLiveSyncReport() {
  const index = buildPackIndex(await allItemPackDocs(), await allActorPackDocs());
  return buildSyncReport(game.actors.contents, index);
}

function isPlainObj(v) {
  return v !== null && typeof v === "object" && !Array.isArray(v);
}

/**
 * wdbc-daz (п.5): у ObjectField (system.charBonus, system.propRatings,
 * system.zones и т.п.) присвоение целиком через update({"system.path": val})
 * СЛИВАЕТ новое значение со старым, а не заменяет — Foundry
 * (common/data/fields.mjs, ObjectField#_updateDiff) считает diff через
 * diffObject/mergeObject, который не трогает ключи, отсутствующие в новом
 * значении. Подтверждено эмпирически на настоящем DataModel этой Foundry:
 * {a,b,c} + update(value:{a,b}) → результат {a,b,c}, ключ c выживает. Значит
 * подключ, убранный в паке, оставался бы на актёре навсегда и подсвечивался
 * бы как «есть обновление» при каждом следующем прогоне «Обновить мир».
 * Лечится тем же приёмом, что и остальной код уже использует для flags —
 * явным ключом-удалением "-=<имя>": null рядом с новыми значениями.
 * Работает на глубину ровно один уровень — ровно та глубина, на которой
 * diffItemAgainstPack вообще способен заметить расхождение (Object.keys
 * пробегает только верхний уровень system).
 */
function withDeletedStaleKeys(actorVal, packVal) {
  if (!isPlainObj(packVal) || !isPlainObj(actorVal)) return packVal;
  const stale = Object.keys(actorVal).filter(k => !(k in packVal));
  if (!stale.length) return packVal;
  const out = { ...packVal };
  for (const k of stale) out[`-=${k}`] = null;
  return out;
}

// Разовые записи с последствиями: applyMechEntry (apps/mechanics.mjs)
// отыгрывает их по одному разу — бросок Порчи/Ран, выдача предмета, Код «При
// выдаче», наложение Состояния, Лояльность миньонов. Здесь, а не импортом из
// mechanics.mjs: тот тянет за собой весь Foundry-граф.
const ONE_SHOT_MECH_KINDS = new Set(["corruption", "wounds", "script", "condition", "equipment", "integralAttack", "loyalty"]);

/** Листья Механики (без узлов-подгрупп) — [{id, kind}]. */
function mechLeaves(groups, out = []) {
  for (const g of groups || []) {
    for (const e of g?.entries || []) {
      if (e?.kind === "group") mechLeaves([e.group], out);
      else if (e?.id) out.push(e);
    }
  }
  return out;
}

const nameHalves = n => String(n ?? "").toLowerCase().split("/").map(p => p.trim()).filter(Boolean);

/**
 * Ревью #581 п.2: ветки НОВЫХ ИЛИ-групп (ни одной ветки не было на копии),
 * чей Талант/Черта уже лежит у актора (ГМ вписал руками) — их id. Иначе
 * applyItemMechanics всплыл бы окном выбора и мог выдать вторую копию.
 * Совпадение по любой половине двуязычного имени. Ни одной ветки на листе —
 * ничего: выбор нужен, окно уместно (как у прочих новых выдач Талантов/Черт).
 */
function ownedOrBranches(groups, known, actorItems) {
  const have = new Set([...(actorItems ?? [])]
    .filter(i => i?.type === "talent" || i?.type === "trait").flatMap(i => nameHalves(i.name)));
  const out = [];
  const walk = gs => {
    for (const g of gs || []) {
      const leaves = (g?.entries || []).filter(e => e?.kind !== "group");
      if (g?.operator === "OR" && !mechLeaves([g]).some(e => known.has(e.id))) {
        const hit = leaves.find(e => (e.kind === "talent" || e.kind === "trait") && nameHalves(e.sourceName).some(h => have.has(h)));
        if (hit) out.push(hit.id);
      }
      walk((g?.entries || []).filter(e => e?.kind === "group").map(e => e.group));
    }
  };
  walk(groups);
  return out;
}

/**
 * Выдачи, которые «Обновить мир» НЕ отменяет: атаки Медузы (Черта Эмпат,
 * Таланты Эмоциональный Взрыв и Материальное Крушение, приёмка #597). Это не
 * снаряжение, которое ГМ мог внести руками или продать, а сама способность —
 * без выдачи у Медузы, взятой до записей, атак нет вовсе. Атака с тем же
 * именем уже на листе (ГМ перетащил) — отменяется, как прочие.
 */
const GRANT_ON_SYNC = new Set([
  "Ls4Km6wHuHZxMj7y", "aJcqy9xLgUuSH5Lu", "uIm9hBaXlD6ZfkTq", "qFtyF6dpYVhSMHx9", "JqXOBi9OfTh110r5", // Эмпат
  "5jsWGZmxWsUJf8WZ",                                                                                 // Эмоциональный Взрыв
  "W90bAwjpOOuU8nPd",                                                                                 // Материальное Крушение
  // Встроенные атаки Клыков, Сердца, Жилета: копии старше записи остались бы без оружия. Пара того же имени на листе — выдачи нет.
  "ia08fv72FjBT3Z", "bskBlast0000001", "demoVestAtk0001",
  // Импланты 05.12: Когти-Лезвия и Звуковой Крикун (встроенные атаки), Встроенный Рефрактор (щит) — по Качеству.
  "i500nFV6Or2LPv", "i501nFV6Or2LPv", "i502nFV6Or2LPv", "i503nFV6Or2LPv", "i500t9ncnfJySL",
  "i500Tz0o9t0KWZ", "i501Tz0o9t0KWZ", "i502Tz0o9t0KWZ", "i503Tz0o9t0KWZ"
]);

/**
 * PR #568: перенос Механики на УЖЕ купленную копию будит updateItem →
 * applyItemMechanics, и разовая запись, которой в копии не было (Порча
 * архетипа, Раны, выдача брони/импланта/Гнили), отыгралась бы поверх того,
 * что ГМ давно внёс по книге руками. Такие записи помечаются применёнными в
 * том же update; прямые выдачи снаряжения ещё и вносятся в equipWaived —
 * syncGrantedEquipment создаёт недостающее независимо от mechanicsApplied.
 * Таланты/Черты/постоянные записи не трогаются: им выдача и пересборка нужны.
 */
export function waiveNewOneShots(upd, item, entry, packVal) {
  const known = new Set([...mechLeaves(entry.actorVal), ...mechLeaves(entry.baseVal)].map(e => e.id));
  const others = [...(item?.parent?.items ?? [])].filter(i => i !== item && (i?.id ?? null) !== (item?.id ?? undefined));
  const heldAll = new Set(others.flatMap(i => nameHalves(i?.name)));
  const heldWeapons = new Set(others.filter(i => i?.type === "weapon").flatMap(i => nameHalves(i?.name)));
  // Встроенная атака — оружие: одноимённое снаряжение (сам предмет и его двойник) её не заменяет.
  const held = e => e.kind === "integralAttack" ? heldWeapons : heldAll;
  const fresh = mechLeaves(packVal).filter(e => ONE_SHOT_MECH_KINDS.has(e.kind) && !known.has(e.id)
    && !(GRANT_ON_SYNC.has(e.id) && !nameHalves(e.equipSourceName).some(h => held(e).has(h))));
  const picked = item ? ownedOrBranches(packVal, known, item.parent?.items) : [];
  if ((!fresh.length && !picked.length) || !item) return;
  const flag = item.getFlag?.(FLAG, "mechanicsApplied");
  // Старое `true` = «всё, что лежало на предмете» (appliedEntryIds в mechanics.mjs).
  const applied = Array.isArray(flag) ? flag : flag === true ? mechLeaves(entry.actorVal).map(e => e.id) : [];
  upd[`flags.${FLAG}.mechanicsApplied`] = [...new Set([...applied, ...fresh.map(e => e.id), ...picked])];
  const equip = fresh.filter(e => e.kind === "equipment" || e.kind === "integralAttack").map(e => e.id);
  if (equip.length) {
    upd[`flags.${FLAG}.equipWaived`] = [...new Set([...(item.getFlag?.(FLAG, "equipWaived") || []), ...equip])];
  }
}

/**
 * Применяет отмеченные записи (Set entryKey = "<itemId>::<path>"): пишет
 * новое значение поля и одновременно продвигает опору этого поля на то же
 * значение пака — снятая галочка ничего не трогает и не запоминает отказ,
 * та же строка просто предложится снова при следующем прогоне.
 */
export async function applySyncReport(report, selectedKeys) {
  const byActor = new Map();   // actorId -> Map(itemId -> updateObj)
  const effectJobs = [];       // {actorId, itemId, packUuid} — своя механика применения
  // Что сверка перезаписала у предмета: нужно, чтобы вернуть вклад Таланта «Плоть
  // Слаба» в Machine (restoreFleshIsWeakAfterSync). Ключ — "<actorId>::<itemId>".
  const overwrote = new Map();
  const mark = (entry, what) => {
    const k = `${entry.actorId}::${entry.itemId}`;
    overwrote.set(k, { actorId: entry.actorId, itemId: entry.itemId, ...overwrote.get(k), [what]: true });
  };
  for (const row of report.rows) {
    for (const entry of row.entries) {
      if (!selectedKeys.has(entry.entryKey)) continue;
      // Эффекты — встроенная коллекция, а не поле: их не «записать» вместе с
      // system одним updateEmbeddedDocuments. Собираем отдельным списком и
      // применяем ниже пересозданием, тем же приёмом, что миграция эффектов.
      if (row.path === EFFECTS_PATH) {
        effectJobs.push({ actorId: entry.actorId, itemId: entry.itemId, packUuid: row.packUuid });
        mark(entry, "effectsReplaced");
        continue;
      }
      if (row.path === "rating") mark(entry, "ratingOverwritten");
      const actorUpdates = byActor.get(entry.actorId) || new Map();
      byActor.set(entry.actorId, actorUpdates);
      const upd = actorUpdates.get(entry.itemId) || { _id: entry.itemId };
      // Опора пишется тем же приёмом, что и само поле. flags — тот же
      // ObjectField, который СЛИВАЕТ, а не заменяет (см. withDeletedStaleKeys):
      // без ключей-удалений снятый в паке подключ оставался в опоре навсегда,
      // строка возвращалась при каждом прогоне и, поскольку поле-то уже
      // почищено, помечалась «конфликт» — то есть врала, будто её правили
      // руками. Сравнивать надо с ПРЕЖНЕЙ опорой (entry.baseVal), а не со
      // значением на предмете: чистим именно то, что лежит в опоре.
      if (row.path === NAME_PATH) {
        upd.name = row.packVal;
        upd[`flags.${FLAG}.${NAME_BASELINE_PATH}`] = row.packVal;
      } else if (row.path === MECH_PATH) {
        upd[`flags.${FLAG}.mechanics`] = withDeletedStaleKeys(entry.actorVal, row.packVal);
        upd[`flags.${FLAG}.${MECH_BASELINE_PATH}`] = withDeletedStaleKeys(entry.baseVal, row.packVal);
        upd[`flags.${FLAG}.contentSync.accepted.${MECH_PATH}`] = true;
        waiveNewOneShots(upd, game.actors.get(entry.actorId)?.items?.get?.(entry.itemId), entry, row.packVal);
      } else {
        upd[`system.${row.path}`] = withDeletedStaleKeys(entry.actorVal, row.packVal);
        // Израсходованный боезапас орудия корабля — состояние внутри поля weapon: паком не обнуляется.
        if (row.path === "weapon" && entry.actorVal?.spent !== undefined) upd["system.weapon"] = { ...upd["system.weapon"], spent: entry.actorVal.spent };
        upd[`flags.${FLAG}.${BASELINE_PATH}.${row.path}`] = withDeletedStaleKeys(entry.baseVal, row.packVal);
        upd[`flags.${FLAG}.contentSync.accepted.${row.path}`] = true;   // своя опора: принято из пака сверкой
        // У предмета появился выключатель (Авточувства, 28.12): раньше он действовал всегда, а прежнее active:false
        // значило «выключателя нет». Состояние берётся из пака, иначе предмет молча погас бы.
        if (row.path === "activatable" && row.packVal === true && !entry.actorVal) upd["system.active"] = !!row.packActive;
      }
      actorUpdates.set(entry.itemId, upd);
    }
  }

  let applied = 0;
  for (const [actorId, updates] of byActor) {
    const actor = game.actors.get(actorId);
    if (!actor) continue;
    const list = [...updates.values()];
    await actor.updateEmbeddedDocuments("Item", list);
    applied += list.length;
  }

  const touched = new Set(byActor.keys());
  for (const job of effectJobs) {
    const actor = game.actors.get(job.actorId);
    const item  = actor?.items?.get(job.itemId);
    const packDoc = item ? await fromUuid(job.packUuid) : null;
    if (!item || !packDoc) continue;
    await replaceItemEffects(item, packDoc);
    touched.add(job.actorId);
    applied += 1;
  }

  // «Плоть Слаба» (Механикум): рейтинг и броня Machine, перезаписанные паком, теряют
  // +N от Таланта, а флаг вклада остаётся и сам его не вернёт. Пересчёт — только
  // здесь, по факту правки сверкой (решение владельца 26.10.2026, вариант B).
  for (const { actorId, itemId, ratingOverwritten, effectsReplaced } of overwrote.values()) {
    const item = game.actors.get(actorId)?.items?.get(itemId);
    if (!item || !contribOf(item)) continue;
    const { restoreFleshIsWeakAfterSync } = await import("./flesh-is-weak.mjs");
    await restoreFleshIsWeakAfterSync(item, { ratingOverwritten, effectsReplaced });
  }
  return { actors: touched.size, items: applied };
}

/**
 * Заменяет содержательные эффекты предмета на эффекты документа пака.
 *
 * Эффекты Конструктора (флаг `mechEntry`) не трогаются вовсе: их ведёт
 * syncMechanicsEffects, и удалять их отсюда значило бы драться с ним за одну
 * коллекцию. Всё остальное — включая перенесённые старой миграцией эффекты,
 * ради которых сверка и научилась их видеть, — сносится и создаётся заново по
 * паку: точечно править ActiveEffect нечем, у эффекта нет «поля», это документ.
 */
export async function replaceItemEffects(item, packDoc) {
  const old = effectDocs(item).filter(fx => !effectFlag(fx, "mechEntry"));
  // Погашенный эффект — это штатный способ ВЫКЛЮЧИТЬ механику предмета
  // (module/migrations/item-effects.mjs: «чтобы механику выключить, эффект
  // гасят»). В сверку `disabled` намеренно не входит (см. шапку блока), и
  // пересоздание по паку возвращало погашенное включённым: ГМ выключил
  // правило руками, а «Обновить мир» включало его обратно (wdbc-0ky).
  const wasDisabled = new Set(old.filter(fx => fx.disabled).map(fx => String(fx.name ?? fx.label ?? "")));
  const stale = old.map(fx => fx.id);
  if (stale.length) await item.deleteEmbeddedDocuments("ActiveEffect", stale);

  const fresh = effectDocs(packDoc)
    .filter(fx => !effectFlag(fx, "mechEntry"))
    .map(fx => {
      const data = fx.toObject ? fx.toObject() : foundry.utils.deepClone(fx);
      // Свой _id копии: id документа пака в другой коллекции ничего не значит и
      // может столкнуться с уже существующим.
      delete data._id;
      delete data._key;
      if (wasDisabled.has(String(data.name ?? data.label ?? ""))) data.disabled = true;
      return data;
    });
  if (fresh.length) await item.createEmbeddedDocuments("ActiveEffect", fresh);

  // Предмет остался вовсе без эффектов, а флаг «механика перенесена» на нём
  // стоит — актор из-за флага не читает и старое system.effects
  // (module/rules/character.mjs), и предмет потерял бы механику совсем.
  // Флаг снимается: старое поле снова в деле, пока эффекты не вернутся.
  if (!fresh.length && (item.getFlag?.(FLAG, "migratedEffect") ?? item.flags?.[FLAG]?.migratedEffect))
    await item.update({ [`flags.${FLAG}.-=migratedEffect`]: null });

  // Опора двигается на новое значение — как у любого другого поля. Плоский
  // путь с точками, а не setFlag: setFlag кладёт ключ в объект как есть
  // (`{flags:{scope:{"contentSync.effectsBaseline":…}}}`), и вложенность из
  // точки в нём не разворачивается.
  await item.update({ [`flags.${FLAG}.${EFFECTS_BASELINE_PATH}`]: effectsOf(packDoc) });
  return { removed: stale.length, added: fresh.length };
}
