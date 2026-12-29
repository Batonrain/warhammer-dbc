// module/rules/temperature-hazard.mjs
// ════════════════════════════════════════════════════════════════════════
//  Тест на Жару/Холод (корбук, «Опасности», стр. 483) — сама формула
//  (constants/environment.mjs::tempEffect, штраф к тесту T + частота) уже
//  существовала, но была подключена ТОЛЬКО к окну/виджету ГМа (apps/
//  environment.mjs) — ни один тест в игре её не читал, штрафа не было ни у
//  кого. Найдено при разборе находки Breeze/Бриз (wdbc-1rno, 12.09.2026,
//  пользователь прямо указал сверить систему Окружающей среды заново) —
//  чинится здесь как отдельная, самостоятельная механика (не только под
//  эту Мутацию), тем же общим приёмом worldTime-кулдауна, что уже даёт
//  Лучевая болезнь (combat/radiation.mjs) — кнопка жмётся вручную по
//  готовности, не автоматический тик по ходу времени.
//
//  «Каждый Ход» переводится в секунды через SECONDS_PER_ROUND (rules/
//  condition-duration.mjs, «длина боевого Раунда — умолчание Foundry»),
//  остальные частоты — прямой перевод минут/часов книги.
// ════════════════════════════════════════════════════════════════════════

import { SECONDS_PER_ROUND } from "./condition-duration.mjs";

export const BREEZE_CAPABILITY = "mutation.breeze";
/** Burning Body / Пылающее Тело (wdbc-1rno.16): «иммунитет к экстремальным температурам». */
export const BURNING_BODY_CAPABILITY = "mutation.burningBody";
/** Иммунитет только к экстремальному холоду (Холодная Кровь, стр. 351). */
export const COLD_IMMUNE_CAPABILITY = "env.coldImmune";
/** Иммунитет к экстремальному холоду и жаре (Клеточный Контроль, стр. 332). */
export const TEMPERATURE_IMMUNE_CAPABILITY = "env.temperatureImmune";
/** Иммунитет только к экстремальной жаре (Охладитель, стр. 231). */
export const HEAT_IMMUNE_CAPABILITY = "env.heatImmune";

/** Частота теста (constants/environment.mjs::tempEffect().freq) → секунды кулдауна. */
const FREQ_SECONDS = {
  "каждый Ход":      SECONDS_PER_ROUND,
  "каждую минуту":   60,
  "раз в 5 минут":   5 * 60,
  "раз в 15 минут":  15 * 60,
  "раз в 30 минут":  30 * 60,
  "каждый час":      3600,
  "раз в 2 часа":    2 * 3600,
  "раз в 4 часа":    4 * 3600,
  "раз в 8 часов":   8 * 3600,
  "раз в 12 часов":  12 * 3600,
  "раз в сутки":     24 * 3600
};

/** Частоты на выбор ГМу (Холод, Удушье — core-11): подписи в том же виде, что у Жары. */
export const HAZARD_FREQ_OPTIONS = Object.keys(FREQ_SECONDS);

/** null — неизвестная строка частоты (защита от рассинхрона с environment.mjs). */
export function tempHazardIntervalSeconds(freq) {
  return FREQ_SECONDS[freq] ?? null;
}
