// module/apps/compendium-filters.mjs
//
// Отбор предметов для режима выбора в Обозревателе компендиумов
// (module/apps/compendium-browser.mjs).
//
// Раньше сужение выдачи описывалось объектом с жёстко зашитым набором полей
// (weaponFolderId/weaponProp/armorType/maxAvailability), и каждое новое условие
// значило новую ветку в теле окна. Теперь условия — реестр: имя → чистая
// функция (предмет, значение) => boolean, ровно как предикаты правил
// (module/rules/predicates.mjs). Добавить условие = дописать строку сюда.
//
// Файл намеренно без обращений к Foundry: сам обозреватель без игры не
// запустить (Dialog, game.packs, хук на вкладке компендиумов), а отбор —
// можно, и он проверяется тестом без заглушки.
//
// «Предмет» здесь — узел дерева из buildPackTree, а не документ Foundry: в нём
// лежит то, что даёт индекс компендиума, без загрузки самих предметов.

import { normalizeBudget, BUDGET_COUNT } from "../rules/pick-budget.mjs";

/**
 * Редкость записи индекса компендиума (для узла дерева Обозревателя).
 *
 * У Ритуала своего system.availability нет: Редкость Записи ритуала — это
 * system.record (wdbc-zaesd; core.json, «Анатомия ритуала»: «X в Записи
 * отображает Редкость ритуала аналогична Редкости снаряжения»). record 0 —
 * Ритуал без требования «Запись»: Записи, которую можно добыть реквизицией, у
 * него нет, значит и Редкости нет — null, а не «R 0 Дефицит» (иначе такие
 * Ритуалы проходили бы потолок и весили ноль в сумме Редкости).
 * У остальных типов — собственное поле как было (undefined/null/0 не меняются).
 *
 * @param {{type?:string, system?:object}} entry  запись индекса компендиума
 */
export function indexAvailability(entry) {
  if (entry?.type === "ritual") {
    const record = Number(entry.system?.record) || 0;
    return record > 0 ? record : null;
  }
  return entry?.system?.availability;
}

/**
 * Типы, у которых «нет Редкости» — законное состояние, а не R0 (r0, 23.10.2026).
 * Имплант без книжной Редкости (26 штук: стартовая кибернетика людей и органы
 * геносемени Астартес) в продаже не стоит; Ритуал без Записи (record 0) Редкости
 * не имеет. Отдельный список, а не «поля нет — значит нет Редкости»: у Талантов,
 * Психосил, Черт и Мутаций поля Редкости нет вовсе, а выбор Конструктора кладёт
 * им потолок 5 («Любая») — для них пустое значение должно по-прежнему проходить.
 */
export const UNRATED_TYPES = new Set(["implant", "ritual"]);

/**
 * У записи «нет Редкости» (в отличие от настоящего R0)? Принимает узел
 * Обозревателя или `{type, availability}` предмета на листе.
 * @param {{type?:string, availability?:*}} it
 */
export function isUnrated(it) {
  const av = it?.availability;
  return UNRATED_TYPES.has(it?.type) && (av == null || av === "");
}

export const ITEM_FILTERS = {
  /** Тип предмета: "faction" либо список ["weapon","ammo"]. */
  type: (it, want) => (Array.isArray(want) ? want : [want]).includes(it?.type),
  /** Папка компендиума — «Тип» оружия в этом проекте задаётся именно папкой.
   *  Список вместо одной строки — «любое рукопашное/стрелковое» (целая ветка,
   *  см. weaponTypeFolderIds в compendium-browser.mjs): предметы лежат только
   *  в листьях, поэтому ветка раскрывается в список её листьев ДО фильтра. */
  folderId: (it, want) => (Array.isArray(want) ? want : [want]).includes(it?.folderId),
  /** Свойство оружия по ключу (system.properties[].key). */
  weaponProp: (it, want) => (it?.properties || []).some(p => p?.key === want),
  /** Тип брони (system.armorType). */
  armorType: (it, want) => it?.armorType === want,
  /** Доступность не выше указанной. Предмет без Редкости (isUnrated) потолок не проходит.
   *  { max, relief(it) } — поблажка Культуры: Редкость предмета считается на relief ниже (М3В п.1). */
  maxAvailability: (it, want) => !isUnrated(it)
    && (Number(it?.availability) || 0) - (Number(want?.relief?.(it)) || 0) <= Number(want?.max ?? want),
  /** Доступность не ниже указанной — для диапазона («Редкость 2-4» — Очки Снаряжения, стр. 24). */
  minAvailability: (it, want) => !isUnrated(it) && (Number(it?.availability) || 0) >= Number(want),
  /** Ступень Таланта: «7 талантов 1 уровня» — это ступень, а не цена. */
  talentTier: (it, want) => Number(it?.tier) === Number(want),
  /** Категория импланта: «Мехадендрит» — это system.category, а не папка.
   *  Список — «Бионики или Кибернетики» стартового снаряжения (rules/creation-gear.mjs). */
  implantCategory: (it, want) => (Array.isArray(want) ? want : [want]).includes(it?.category),
  /** Боеприпас под тип оружия (system.weaponTypes): «4 магазина болтов» — это
   *  и стандартные «Болты», и спецболты из своей папки, по папке не отобрать. */
  ammoType: (it, want) => (it?.weaponTypes || []).includes(want),
  /** Пси-Рейтинг силы не выше указанного: system.cost — цена в опыте, Пси-Рейтинг лежит в system.prRequired. */
  maxPsyRating: (it, want) => (Number(it?.prRequired) || 0) <= Number(want),
  /** Закрытый список предметов по id — книга перечисляет, из чего выбирать
   *  («мутация из списка: Циклоп, Хвост, …» у Мутанта), и ни папка, ни
   *  свойство этот список не описывают. */
  ids: (it, want) => (Array.isArray(want) ? want : [want]).includes(it?.id)
};

/**
 * Подходит ли предмет под ВСЕ условия сразу. Пустой набор условий пропускает
 * всё: «фильтров не задано» и «ничего не подходит» — разные вещи.
 *
 * Неизвестное имя условия — ошибка в консоль и «не подходит». Молча показать
 * всё подряд, как будто фильтра и не было, нельзя: опечатка в имени условия
 * тогда осталась бы незамеченной до жалобы игрока.
 */
export function matchesFilters(item, filters = {}) {
  return Object.entries(filters).every(([key, want]) => {
    if (want == null) return true;
    const fn = ITEM_FILTERS[key];
    if (!fn) {
      console.error(`Warhammer DBC | обозреватель: неизвестное условие отбора «${key}»`);
      return false;
    }
    return fn(item, want);
  });
}

/**
 * Приводит режим выбора к одному виду.
 *
 * Понимает и прежнюю плоскую форму (weaponFolderId/weaponProp/armorType/
 * maxAvailability) — её шлёт kind:"equipment" Конструктора, и переписывать
 * рабочий вызов ради формы записи не стоит.
 *
 * Бюджет («сколько можно взять») приводится к общему виду тем же проходом:
 * штуками или опытом, см. rules/pick-budget.mjs. Прежняя форма `count: N`
 * остаётся и означает бюджет в штуках — переписывать рабочие вызовы незачем.
 *
 * @returns {{pack:?string, filters:object, count:number, budget:object, prompt:string}|null}
 */
export function normalizePick(pick) {
  if (!pick) return null;
  const filters = { ...(pick.filters || {}) };
  if (pick.weaponFolderId  != null) filters.folderId        = pick.weaponFolderId;
  if (pick.weaponProp      != null) filters.weaponProp      = pick.weaponProp;
  if (pick.armorType       != null) filters.armorType       = pick.armorType;
  if (pick.maxAvailability != null) filters.maxAvailability = pick.maxAvailability;
  const count  = Math.max(1, Number(pick.count) || 1);
  const budget = normalizeBudget(pick.budget ?? { mode: BUDGET_COUNT, value: count });
  return {
    pack:   pick.pack ?? null,
    filters,
    count,
    budget,
    prompt: String(pick.prompt || "")
  };
}
