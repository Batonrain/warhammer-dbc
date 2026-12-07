// module/rules/shared-domes.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Купола в одном пространстве (core стр. 240, 3-core-0139): «Если два существа
//  со щитами-куполами одной природы оказываются в одном пространстве (при
//  Борьбе, если нести раненого товарища, при езде верхом), и разница в их
//  Размерах не больше 1, это вызывает взаимную перегрузку как если бы эти
//  щиты были на одном персонаже». На одном персонаже взаимно перегружаются
//  перегружаемые не-дефлекторы одной природы (combat/shield.mjs); Сквозной
//  щит здесь не участвует — книга говорит о куполах. Чистая логика.
// ════════════════════════════════════════════════════════════════════════════

import { sizeOf } from "./predicates.mjs";

/**
 * Встроенный Рефрактор (core стр. 263): «может быть активен одновременно с другим технологическим
 * щитом, не вызывая взаимную перегрузку» — ни на одном персонаже, ни в одном пространстве.
 */
export const isEmbeddedRefractor = i => /Embedded Refractor/i.test(i?.name ?? "");

/** Включённые перегружаемые купола актора (кроме Рефрактора). */
function activeDomes(actor) {
  return [...(actor?.items ?? [])].filter(i => i?.type === "forcefield" && i.system?.status === "active" && !isEmbeddedRefractor(i)
    && (i.system?.shieldType || "dome") === "dome" && (Number(i.system?.overloadThreshold) || 0) > 0);
}

/**
 * Какие купола гаснут от соседства a и b: [{actor, item}] (пусто — никаких).
 */
export function sharedDomeOverloads(a, b) {
  if (!a || !b || a === b) return [];
  if (Math.abs((Number(sizeOf(a)) || 0) - (Number(sizeOf(b)) || 0)) > 1) return [];
  const da = activeDomes(a), db = activeDomes(b);
  const nat = i => i.system?.shieldNature || "technological";
  const out = [];
  for (const x of da) if (db.some(y => nat(y) === nat(x))) out.push({ actor: a, item: x });
  for (const y of db) if (da.some(x => nat(x) === nat(y))) out.push({ actor: b, item: y });
  return out;
}
