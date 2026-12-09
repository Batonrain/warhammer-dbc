// module/rules/sanctus-battery.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Санктус Батарея (Sanctus Battery, Техночудо Кибертеургии, «Санктус»,
//  книга стр. 380; core-7 п.6):
//
//    «При активации техножрец получает бонус +5×I.b на тесты Компенсатора,
//     но за каждый предыдущий тест Компенсатора в тот же Ход этот бонус
//     уменьшается на 10 (т.е. первый тест в Ход идет с бонусом +5×I.b,
//     второй – с +5×I.b–10, третий – с +5×I.b–20, и т.п.).»
//
//  Батарея — Процесс (1 ⚙, Уникальный): бонус действует, пока чудо держится
//  в Процессах (system.sustained). Тесты Компенсатора бросает
//  sheets/tabs/tech.mjs::rollCompensator — он спрашивает здесь бонус ДО броска
//  и отмечает тест ПОСЛЕ.
//
//  Счётчик тестов Хода — метка актора `compensatorTests` = { stamp, n }:
//   • в бою «Ход» — текущий ход трекера (бой + раунд + номер хода): тест на
//     чужом ходу (Реакцией, на Процесс в начале Хода) считается в том ходу,
//     когда брошен;
//   • вне боя «Ход» — 5 секунд игрового времени (тот же приём, что у Ярости,
//     rules/rage-behavior.mjs::worldTurnIndex).
//  Метка другого Хода читается как 0 — сбрасывать её отдельно не нужно.
//  Считаются тесты только у того, у кого Батарея есть на листе (держится она
//  или нет: «каждый предыдущий тест в тот же Ход» — и до активации тоже);
//  у остальных лишней записи в актора нет.
//
//  УМОЛЧАНИЕ (вопрос Сергею через «Вопросы и ответы»): бонус не уходит ниже
//  нуля — «бонус уменьшается», а не превращается в штраф. При I.b 3 третий
//  тест идёт с +0, а не с −5.
//
//  Модуль чистый: актор и «сейчас» передаются снаружи.
// ════════════════════════════════════════════════════════════════════════════

import { itemHasName } from "./predicates.mjs";
import { worldTurnIndex } from "./rage-behavior.mjs";

export const COMPENSATOR_TESTS_FLAG = "compensatorTests";
const NS = "warhammer-dbc";

const isBattery = i => i?.type === "techPower" && itemHasName(i, "Sanctus Battery");

/** Батарея на листе (любая, держится или нет). */
export const hasSanctusBattery = actor => [...(actor?.items ?? [])].some(isBattery);

/** Батарея держится в Процессах — бонус действует. */
export const sanctusBatteryActive = actor => [...(actor?.items ?? [])].some(i => isBattery(i) && i.system?.sustained);

/**
 * Отметка «какой сейчас Ход».
 * @param {{combatId?:string, round?:number, turn?:number, worldTime?:number}} now
 */
export function compensatorTurnStamp({ combatId = "", round = 0, turn = 0, worldTime = 0 } = {}) {
  return combatId
    ? `c:${combatId}:${Number(round) || 0}:${Number(turn) || 0}`
    : `w:${worldTurnIndex(worldTime)}`;
}

/** Сколько тестов Компенсатора уже было в этом Ходу. */
export function compensatorTestsThisTurn(actor, now) {
  const v = actor?.flags?.[NS]?.[COMPENSATOR_TESTS_FLAG];
  if (!v || typeof v !== "object") return 0;
  return v.stamp === compensatorTurnStamp(now) ? Math.max(0, Number(v.n) || 0) : 0;
}

/** Значение метки после ещё одного теста. */
export function compensatorTestMark(actor, now) {
  return { stamp: compensatorTurnStamp(now), n: compensatorTestsThisTurn(actor, now) + 1 };
}

/**
 * Бонус Батареи к тесту Компенсатора: 5×I.b − 10×(предыдущие тесты этого Хода),
 * не ниже 0. 0 — Батарея не держится.
 */
export function sanctusBatteryBonus(actor, now) {
  if (!sanctusBatteryActive(actor)) return 0;
  const ib = Number(actor?.system?.characteristics?.int?.bonus) || 0;
  return Math.max(0, 5 * ib - 10 * compensatorTestsThisTurn(actor, now));
}
