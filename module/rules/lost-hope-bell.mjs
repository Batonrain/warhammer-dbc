// module/rules/lost-hope-bell.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Колокол Утраченной Надежды (снаряжение, core стр. 251; справка Аудита
//  «Снаряжение» С-3): «Если его носит персонаж с Покровительством Нургла, в
//  Ход, когда он совершает любое Физическое действие, колокол выдаёт громкий
//  протяжный удар. До начала его следующего Хода персонажи с Покровительством
//  Нургла, слышавшие звон, автоматически проходят все тесты на Страх, Шок,
//  Панику и Подавление, а все прочие персонажи, слышавшие звон, получают штраф
//  –20 на эти же тесты». Poor.Q — «Не-Нурглиты не получают штрафов»; Good.Q —
//  «за полудействие сделать колокол бесшумным» (тумблер ВКЛ/выкл предмета).
//
//  Звон — метка bellRang на носителе (rules/turn-flags.mjs: живёт до начала его
//  следующего Хода), ставит combat/action-economy.mjs при Физическом действии.
//  «Слышавшие» — все на сцене: радиуса книга не даёт (Best.Q его ограничивает —
//  за столом). Тесты — область «morale» (rules/resolve-test.mjs): Страх, Шок,
//  Паника, Подавление, а с ними и встречные Запугивание/Пытки — у системы это
//  тоже тесты Морали; автоуспех — rules/morale-auto.mjs.
// ════════════════════════════════════════════════════════════════════════════

import { actorPatronKey } from "./talent-targets.mjs";

const NS = "warhammer-dbc";
export const BELL_RANG_FLAG = "bellRang";
export const BELL_PENALTY = -20;

const isNurglite = actor => actorPatronKey(actor) === "nurgle";

/**
 * Колокол надет: носимое — по тумблеру «надето», включаемое — включено (то же, что apps/effects.mjs::isItemActive
 * для снаряжения; сам apps/effects.mjs сюда не тянется — его импортирует граф правил, ревью 01.12).
 */
export const bellWorn = i => !(String(i?.system?.worn ?? "").trim() && !i?.system?.equipped)
  && !(i?.system?.activatable && !i?.system?.active);

/** Колокол носителя, который звонит при его Физическом действии (null — нет). */
export function ringingBellOf(actor, isActive = bellWorn) {
  if (!isNurglite(actor)) return null;
  return [...(actor?.items ?? [])].find(i => i?.flags?.[NS]?.lostHopeBell && isActive(i)
    && !(i.system?.activatable && !i.system?.active)) ?? null;
}

/** Колокола, звеневшие на сцене (носители с меткой bellRang): [{ bell, holder }]. */
export function bellsHeard(actors = [], isActive = bellWorn) {
  const out = [];
  for (const a of actors ?? []) {
    if (!a?.flags?.[NS]?.[BELL_RANG_FLAG]) continue;
    const bell = ringingBellOf(a, isActive);
    if (bell) out.push({ bell, holder: a });
  }
  return out;
}

/** Нурглит, слышавший звон, — автоуспех Морали. */
export function bellAutoPass(actor, heard = []) {
  return isNurglite(actor) && heard.length > 0;
}

/** Не-нурглит, слышавший звон, — −20 к тестам Морали (Poor.Q — штрафа нет). */
export function bellMoraleRules(actor, heard = []) {
  if (isNurglite(actor)) return [];
  const loud = heard.filter(h => h.bell.system?.quality !== "poor");
  if (!loud.length) return [];
  const label = `Колокол Утраченной Надежды (${loud[0].holder.name ?? ""}): Мораль ${BELL_PENALTY}`;
  return [{ id: "gear.lostHopeBell", label, when: {}, effects: [{ kind: "rollBonus", target: "morale", value: BELL_PENALTY, auto: true, label }] }];
}
