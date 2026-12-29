// module/rules/earth-curse.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Проклятье Земли (VI Космические Волки, Основная книга, «Черты Легионов»;
//  М3В, Сергей 26.12): «Если вы в течение 20 лет не посещали родную планету,
//  за каждый месяц после этого срока вы получаете 1 Порчи, пока не посетите
//  её. Пребывание в Стазисе и в саркофаге Дредноута останавливает этот
//  отсчёт». Покровительство любого Бога или Одержимость подавляет проклятья
//  легиона.
//
//  Метка актора earthCurse { since, notified }: since — worldTime последнего
//  посещения (первый такт ставит «сейчас»: прошлое движок не знает), notified —
//  сколько месяцев сверх срока уже показано ГМу. Саркофаг Дредноута сдвигает
//  since вперёд на прошедшее время; Стазис система не знает — кнопка ГМа на
//  карточке «Был дома / в Стазисе». [допущение] Родной мир — Фенрис.
//  Чистый модуль: такт и карточка — combat/earth-curse.mjs.
// ════════════════════════════════════════════════════════════════════════════

import { SECONDS_PER_MONTH, SECONDS_PER_YEAR } from "../constants/imperial-calendar.mjs";
import { isPossessed } from "./predicates.mjs";

export const EARTH_CURSE_FLAG = "earthCurse";
export const EARTH_CURSE_YEARS = 20;
const GRACE = EARTH_CURSE_YEARS * SECONDS_PER_YEAR;

/** Несёт ли актор Проклятье Земли (геносемя VI). */
export function hasEarthCurse(actor) {
  return actor?.system?.race === "astartes" && actor?.system?.geneSeed?.legion === "VI";
}

/** Чем подавлено ("" — не подавлено): Покровительство или Одержимость. */
export function earthCurseSuppressed(actor) {
  if (String(actor?.system?.patronGod ?? "").trim()) return "Покровительство";
  return isPossessed(actor) ? "Одержимость" : "";
}

/** Целых месяцев сверх 20 лет с момента since. */
export function earthCurseMonthsOver(since, now) {
  const over = (Number(now) || 0) - (Number(since) || 0) - GRACE;
  return over > 0 ? Math.floor(over / SECONDS_PER_MONTH) : 0;
}

/** «20 л 1 мес» — срок вдали от дома. */
export function awayText(seconds) {
  const sec = Math.max(0, Number(seconds) || 0);
  const y = Math.floor(sec / SECONDS_PER_YEAR);
  const m = Math.floor((sec - y * SECONDS_PER_YEAR) / SECONDS_PER_MONTH);
  return y ? `${y} л ${m} мес` : `${m} мес`;
}

/**
 * Шаг такта по времени мира. Ничего не пишет — говорит, что записать и показать.
 * @param {object|null} state  метка earthCurse
 * @param {{now:number, dt?:number, entombed?:boolean}} o
 * @returns {{state:object, pending:number}|null} null — писать нечего; pending — сколько новых месяцев показать ГМу
 */
export function earthCurseStep(state, { now, dt = 0, entombed = false }) {
  if (!state) return { state: { since: now, notified: 0 }, pending: 0 };
  // Саркофаг/подавление: отсчёт стоит. Пишем дважды — метку паузы при входе и сдвиг
  // даты посещения на длину паузы при выходе, а не на каждом такте.
  if (entombed) return state.pausedAt != null ? null : { state: { ...state, pausedAt: now }, pending: 0 };
  if (state.pausedAt != null) {
    // pausedAt: null, а не удаление ключа: setFlag сливает объект, удалённый ключ остался бы.
    return { state: { ...state, since: (Number(state.since) || 0) + Math.max(0, now - state.pausedAt), pausedAt: null }, pending: 0 };
  }
  const over = earthCurseMonthsOver(state.since, now);
  const notified = Number(state.notified) || 0;
  if (over <= notified) return null;
  return { state: { ...state, notified: over }, pending: over - notified };
}

/** «Был дома / в Стазисе» на карточке: месяцы не в счёт, но не больше ещё не прощённых (после «Побывал дома» — ноль). */
export function earthCurseSkip(state, months) {
  const notified = Number(state?.notified) || 0;
  const k = Math.min(Math.max(0, months), notified);
  return { ...state, since: (Number(state?.since) || 0) + k * SECONDS_PER_MONTH, notified: notified - k };
}

/** Строка Досье: { world, away, note } или null, если проклятья нет. */
export function earthCurseDossier(actor, now) {
  if (!hasEarthCurse(actor)) return null;
  const st = actor?.flags?.["warhammer-dbc"]?.[EARTH_CURSE_FLAG];
  const since = st ? Number(st.since) || 0 : Number(now) || 0;
  const away = (st?.pausedAt != null ? Number(st.pausedAt) : Number(now) || 0) - since;
  const sup = earthCurseSuppressed(actor);
  const over = earthCurseMonthsOver(since, since + away);
  const note = sup ? `Проклятье Земли подавлено (${sup}).`
    : over > 0 ? "Проклятье Земли: +1 Порчи за каждый месяц, пока не побывает дома."
    : `Проклятье Земли: Порча пойдёт через ${awayText(GRACE - away + SECONDS_PER_MONTH - 1)}.`;
  return { world: "Фенрис", away: awayText(away), note };
}
