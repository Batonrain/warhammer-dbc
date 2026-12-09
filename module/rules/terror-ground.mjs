// module/rules/terror-ground.mjs
// ════════════════════════════════════════════════════════════════════════════
//  «Храм Ужаса» Братства Ночи (Основная книга, «Черты Легионов», VIII,
//  стр. 490): «+2 Успеха на ужасающую обстановку; +3 на ритуалы на такой
//  местности за каждую степень Успеха её создания, и держится это столько
//  дней, сколько было степеней Успеха».
//
//  Успешный тест создания обстановки (галочка правила successAdd с
//  markFlag "terrorGround", sheets/actor-sheet.mjs) ставит актору флаг
//  { deg, until, sceneId }; правило ниже даёт ритуалам этого актора на той же
//  Сцене +3×deg, пока срок не вышел. «Местность» — Сцена, где создавали.
//  Чистый модуль.
// ════════════════════════════════════════════════════════════════════════════

import { SECONDS_PER_DAY } from "../constants/imperial-calendar.mjs";

/** Флаг после успешного теста: Успехи, конец срока (Успехи суток), Сцена. */
export function terrorGroundFlag(deg, now, sceneId) {
  const d = Math.max(0, Math.floor(Number(deg) || 0));
  return { deg: d, until: (Number(now) || 0) + d * SECONDS_PER_DAY, sceneId: String(sceneId ?? "") };
}

/** Бонус к ритуалу: +3 за Успех, пока срок и Сцена совпадают; иначе 0. */
export function terrorGroundRitualBonus(flag, now, sceneId) {
  if (!flag || !(Number(flag.deg) > 0)) return 0;
  if (Number(now) > Number(flag.until)) return 0;
  if (flag.sceneId && sceneId && flag.sceneId !== sceneId) return 0;
  return 3 * Number(flag.deg);
}
