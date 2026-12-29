// module/rules/psy-focus.mjs
// ════════════════════════════════════════════════════════════════════════
//  Фокус Дисциплины (wdbc-l6zg, core.json стр.293): «Фокус Дисциплины
//  выбирается, как правило, при создании персонажа... Псайкер может изучать
//  психосилы дисциплины своего фокуса без всякого изучения». В системе пока
//  нет механизма «изучения» психосил вообще (drag-and-drop без гейта, см.
//  wdbc-1rno) — упрощать пока нечего, поэтому Фокус здесь ЧИСТО ДАННЫЕ:
//  выбор игрока (actor.system.psyker.focusDisciplines) плюс дисциплины,
//  дарованные способностями вроде Perfect Sorcerer, — видимые на вкладке
//  МИСТИКА (sheets/sheet-helpers.mjs → templates/actor/parts/tab-psy.hbs).
//  Когда появится механика изучения психосил, она читает отсюда же.
// ════════════════════════════════════════════════════════════════════════

import { perfectSorcererFocusDisciplines } from "./perfect-sorcerer.mjs";
import { vampireFocusDisciplines } from "./vampire-thirst.mjs";

/** Фокусы, дарованные актору способностями (в обход обычного выбора игрока). */
export function grantedFocusDisciplines(actor) {
  return [...perfectSorcererFocusDisciplines(actor), ...vampireFocusDisciplines(actor)];
}

/** Игроком выбранные Фокусы — сырое поле актора, без дарованных способностями. */
export function ownFocusDisciplines(actor) {
  const list = actor?.system?.psyker?.focusDisciplines;
  return Array.isArray(list) ? list.filter(Boolean) : [];
}

/** Итоговый набор ключей дисциплин с Фокусом — выбор игрока ∪ дарованное способностями. */
export function effectiveFocusDisciplines(actor) {
  return Array.from(new Set([...ownFocusDisciplines(actor), ...grantedFocusDisciplines(actor)]));
}

// ════════════════════════════════════════════════════════════════════════
//  Качество предмета-Психофокуса (Psy Focus / Психофокус, core.json стр.243)
//  — это НЕ «Фокус Дисциплины» выше, а вещь в руке/на теле, ради которой
//  Путь Силы «Психофокус» вообще работает.
//
//    Good.Q: «Резонирует с одной из Дисциплин и увеличивает бонус от
//            психофокуса на +5 для психосил этой дисциплины».
//    Best.Q: «Так же, как Good.Q, но также игнорирует штрафы от Крит. Провала
//            на психофокус».
//    Poor.Q: «работает только в руках псайкера» — механики нет, это и так
//            условие Пути («психофокус в руке/контакте с кожей»).
//
//  Какой предмет сейчас в деле, система сама не угадывает: игрок привязывает
//  его на вкладке МИСТИКА (actor.system.psyker.focusItemId), а Дисциплину
//  резонанса выбирает там же (…focusResonance) — на предмете такого поля нет,
//  а у Свинцовой Клети резонанс — «родная дисциплина псайкера», то есть тоже
//  выбор игрока.
//
//  «+5» прибавляется к УЖЕ полученному бонусу (+10 успех, +15 крит. успех):
//  на провале бонуса нет — увеличивать нечего (решение владельца).
// ════════════════════════════════════════════════════════════════════════

/** По чему опознаётся предмет, годный в Психофокусы (имя, описание, эффект). */
const FOCUS_ITEM_RE = /psy\s*focus|психофокус|lead\s*cage|свинцов\S*\s+клет/i;
const FOCUS_ITEM_TYPES = ["gear", "weapon"];

function stripTags(s) {
  return String(s ?? "").replace(/<[^>]*>/g, " ");
}

// Огонь Власти (руническая вязь, стр. 434, core-9): «в оружие можно встроить
// психофокус на один из кончиков древка и использовать само оружие как этот
// фокус». Оружие с невыгоревшей вязью — кандидат в Психофокус.
export const FIRE_OF_POWER_KEY = "runicWeave.fireOfPower";

/** На оружии нанесена невыгоревшая вязь «Огонь Власти». */
export function hasFireOfPowerWeave(item) {
  if (item?.type !== "weapon") return false;
  return Array.from(item.parent?.items ?? []).some(w => w?.type === "runicWeave"
    && w.system?.installedOn === item.id && !w.flags?.["warhammer-dbc"]?.runeBurnedOut
    && (w.flags?.["warhammer-dbc"]?.mechanics ?? []).some(g => (g?.entries ?? [])
      .some(e => e?.kind === "capability" && e.capabilityKey === FIRE_OF_POWER_KEY)));
}

/** Выглядит ли предмет как Психофокус (по тексту; окончательно решает игрок выбором). */
export function isPsyFocusItem(item) {
  if (!item || !FOCUS_ITEM_TYPES.includes(item.type)) return false;
  if (hasFireOfPowerWeave(item)) return true;
  const s = item.system ?? {};
  // У оружия «может служить Психофокусом» пишется в special (посохи; отчёт игроков 25.12).
  return FOCUS_ITEM_RE.test(`${item.name ?? ""} ${stripTags(s.description)} ${stripTags(s.effect)} ${stripTags(s.special)}`);
}

/** Привязанный игроком предмет-Психофокус или null (в т.ч. если предмет удалён). */
export function activeFocusItem(actor) {
  const id = actor?.system?.psyker?.focusItemId;
  return (id && actor?.items?.get?.(id)) || null;
}

/** Предметы для выпадающего списка привязки: опознанные по тексту + уже выбранный. */
export function psyFocusCandidates(actor) {
  const chosen = activeFocusItem(actor);
  const list = Array.from(actor?.items ?? []).filter(i => isPsyFocusItem(i) || i === chosen);
  return list;
}

/**
 * Что даёт привязанный предмет психотесту силы `power`.
 *
 * `path` — запись Пути из PSY_PATHS: если Путь сам «считается Good.Q/Best.Q
 * Психофокусом на все Дисциплины» (`focusQuality` + `focusAllDisciplines`,
 * Руны Сигиллитов), он даёт +5 на любой силе и, при Best.Q, снимает штраф
 * крит. провала без всякого предмета. С реальным предметом берётся лучшее
 * из двух, а не сумма: +5 один раз.
 * @returns {{item: object|null, quality: string, resonates: boolean,
 *            bonus: number, ignoresCritFail: boolean, pathGranted: boolean}}
 */
export function focusQualityEffect(actor, power, path = null) {
  const item = activeFocusItem(actor);
  // Свинцовая Клеть (core стр. 243): «психофокусом Good.Q с резонансом родной дисциплины» при любом
  // своём Качестве; её Good/Best — «игнорирует штрафы от Крит. Провала на психофокус».
  const leadCage = !!item?.flags?.["warhammer-dbc"]?.leadCage;
  const ownQuality = item?.system?.quality ?? "";
  const quality = leadCage ? (ownQuality === "good" || ownQuality === "best" ? "best" : "good") : ownQuality;
  const aboveCommon = quality === "good" || quality === "best";
  const resonance = actor?.system?.psyker?.focusResonance || "";
  const discipline = power?.system?.discipline || "";
  const itemResonates = aboveCommon && !!resonance && resonance === discipline;
  const pathQuality = path?.focusAllDisciplines ? path.focusQuality : "";
  const pathGranted = pathQuality === "good" || pathQuality === "best";
  const resonates = itemResonates || pathGranted;
  return {
    item, quality, resonates, pathGranted,
    bonus: resonates ? 5 : 0,
    ignoresCritFail: quality === "best" || pathQuality === "best"
  };
}

/**
 * Итог броска Психофокуса (W+0): модификатор к психотесту.
 * Без предмета (`effect.bonus` и `ignoresCritFail` нулевые) — прежние
 * +10 / +15 / 0 / −10.
 * @param {{pass: boolean, double: boolean}} roll
 * @param {{bonus: number, ignoresCritFail: boolean}} effect
 */
export function focusRollResult({ pass, double }, effect) {
  let base = 0;
  if (pass && double) base = 15;
  else if (pass)      base = 10;
  else if (double)    base = -10;
  const critFailIgnored = !pass && double && !!effect?.ignoresCritFail;
  if (critFailIgnored) base = 0;
  const itemBonus = pass ? (effect?.bonus || 0) : 0;
  return { mod: base + itemBonus, itemBonus, critFailIgnored };
}
