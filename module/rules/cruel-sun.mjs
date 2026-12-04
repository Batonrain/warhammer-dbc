// module/rules/cruel-sun.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Жестокое Солнце (снаряжение, core стр. 243; справка Аудита «Снаряжение» С-3б):
//  «персонаж с Cor 60+ может за полное действие потратить Очко Бесчестия, до
//  конца боя или сцены манифестируя у себя над головой пылающее черное солнце …
//  Все персонажи, верящие в божественность Императора, что могут видеть
//  персонажа, получают штраф –20 на сопротивление Запугиванию, Страху, Шоку,
//  Панике и Подавлению, не могут использовать Очки Судьбы и Чудеса Веры, а их
//  священное оружие теряет свойство Sanctified и прочие особые свойства,
//  вызванные верой».
//
//  Включение — кнопка предмета (kind:"script" с ценой 1 Очко Бесчестия и
//  проверкой Порчи 60+), флаг activated до конца боя/сцены
//  (rules/item-activation.mjs). Пока солнце горит:
//    • −20 к тестам области «morale» (Страх, Шок, Паника, Подавление и встречные
//      Запугивание/Пытки — у системы это тесты Морали) — источник правил cruelSun;
//    • трата Очков Судьбы/Бесчестия запрещена — apps/infamy-points.mjs::
//      spendFromInfamyPool и combat/capability-cost.mjs (тот же гейт, что у
//      Пустоты Парии);
//    • оружие теряет Sanctified — combat/attack.mjs.
//  «Верящий в Императора» — Лоялист по Мировоззрению (тот же признак, что
//  «Имперец» у Иконы Богохульства, rules/icon-of-blasphemy.mjs). «Видят» —
//  стоят на той же сцене (как у Колокола Утраченной Надежды: линии взгляда
//  у правил нет). Чудес Веры в системе нет — за столом.
// ════════════════════════════════════════════════════════════════════════════

import { isItemActivated } from "./item-activation.mjs";

const NS = "warhammer-dbc";
export const CRUEL_SUN_FLAG = "cruelSun";
export const CRUEL_SUN_PENALTY = -20;
export const CRUEL_SUN_MIN_COR = 60;

const isBeliever = actor => actor?.system?.alignment === "loyalist";

/** Горящее Жестокое Солнце актора (null — нет или не включено). */
export function burningCruelSunOf(actor) {
  return [...(actor?.items ?? [])].find(i => i?.flags?.[NS]?.[CRUEL_SUN_FLAG] && isItemActivated(i)) ?? null;
}

/**
 * Над кем-то на сцене горит солнце и актор в него верит (Лоялист) — носитель
 * солнца; иначе null. Своё солнце на носителя не действует.
 */
export function cruelSunOver(actor, sceneActors = []) {
  if (!isBeliever(actor)) return null;
  for (const a of sceneActors ?? []) {
    if (!a || a === actor || (a.id != null && a.id === actor.id)) continue;
    if (burningCruelSunOf(a)) return a;
  }
  return null;
}

/** −20 к Морали верящему под солнцем. */
export function cruelSunMoraleRules(holder) {
  if (!holder) return [];
  const label = `Жестокое Солнце (${holder.name ?? ""}): Мораль`;
  return [{ id: "gear.cruelSun", label, when: {}, effects: [{ kind: "rollBonus", target: "morale", value: CRUEL_SUN_PENALTY, auto: true, label }] }];
}

/** Отказ кнопки включения (строка) или null: Порча ниже 60. */
export function cruelSunActivationBlock(actor) {
  const cor = Number(actor?.system?.corruption?.value) || 0;
  return cor < CRUEL_SUN_MIN_COR ? `Жестокое Солнце: нужна Порча ${CRUEL_SUN_MIN_COR}+ (сейчас ${cor}).` : null;
}

/** Свойства оружия без Sanctified (верящий под солнцем). */
export function stripFaithProps(entries = []) {
  return entries.filter(e => e?.key !== "sanctified");
}

/** Акторы токенов текущей сцены (вне Foundry — пусто). */
export function sceneActorsNow() {
  // «что могут видеть персонажа» — скрытый ГМом токен не в счёт (ревью #24: иначе засада раскрыта отказом Судьбы).
  return [...(globalThis.canvas?.scene?.tokens ?? [])].filter(t => !t.hidden).map(t => t.actor).filter(Boolean);
}

/** Верящий под горящим солнцем: Очки Судьбы/Бесчестия тратить нельзя — носитель солнца или null. */
export function cruelSunBlocksFate(actor) {
  return cruelSunOver(actor, sceneActorsNow());
}
