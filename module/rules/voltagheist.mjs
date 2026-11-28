// module/rules/voltagheist.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Вольтагейст: Щит, Капелла, Риза, Воздаяние (Мотивотеургия, книга стр. 367–392;
//  core-7 п.6). Чистые функции — без Foundry. Проводка: combat/voltagheist.mjs
//  (выдача щита-предмета, плата ⚡ за отражение, заряды), combat/damage.mjs
//  (_rollActiveShield спрашивает профиль и отчитывается о броске).
//
//   • Щит: «не перегружающийся технологический щит-купол 1-(½I(окр.▲)+10)»,
//     пока чудо в Процессах; «каждый раз, когда щит успешно отражает атаку,
//     он тратит 1 ⚡ (Компенсатор применим)» — Компенсатор (0).
//   • Капелла: союзнику тот же купол «против этой атаки и до начала следующего
//     Хода техножреца»; платит техножрец, кроме первого отражения;
//     Компенсатор (1). Только с Щитом в Процессах.
//   • Риза (пассивное): «до броска на щит… может увеличить цену срабатывания
//     в ⚡ и рейтинг Компенсатор на +1, чтобы увеличить рейтинг щита до 1-I».
//   • Воздаяние: «когда Щит (но не Капелла) успешно отражает атаку — 1 заряд
//     щита до максимума в 5»; активация тратит все заряды, X = их число.
//
//  УМОЛЧАНИЯ (вопросы Сергею через «Вопросы и ответы»):
//   • «выбирает, применять щит или нет после броска на урон» — щит бросается
//     сам, как любой купол; не хочешь — выключи его на листе (Состояние щита).
//   • Риза включается сама, когда поднимает рейтинг (I > ½I+10, т.е. I > 20), —
//     хотя каждое отражение тогда стоит 2 ⚡ и Компенсатор +1; отказаться от неё
//     на конкретный бросок нельзя (книга: «может»).
//   • I — Интеллект техножреца на момент броска, без поправки Железа.
// ════════════════════════════════════════════════════════════════════════════

import { itemHasName } from "./predicates.mjs";

/** Метка на выданном щите-предмете: { kind: "shield"|"chapel", casterUuid, freeBlock }. */
export const VOLTAGHEIST_FLAG = "voltagheistShield";
/** Метка на техножреце: заряды щита для Воздаяния (0…5). */
export const VOLTAGHEIST_CHARGES_FLAG = "voltagheistCharges";
export const MAX_CHARGES = 5;

const isTech = i => i?.type === "techPower";
const named = (name) => (item) => isTech(item) && itemHasName(item, name);
export const isVoltagheistShieldMiracle = named("Voltagheist Shield");
export const isVoltagheistChapel = named("Voltagheist Chapel");
export const isVoltagheistRetribution = named("Voltagheist Retribution");
export const isVoltagheistVestments = named("Voltagheist Vestments");

const items = actor => [...(actor?.items ?? [])];

/** Вольтагейст Щит в Процессах. */
export const voltagheistShieldSustained = actor => items(actor).some(i => isVoltagheistShieldMiracle(i) && i.system?.sustained);
export const hasVoltagheistVestments = actor => items(actor).some(isVoltagheistVestments);

/** Рейтинг купола: ½I (окр.▲) + 10; с Ризой — I. */
export function voltagheistRating(intTotal, { vestments = false } = {}) {
  const i = Math.max(0, Number(intTotal) || 0);
  return vestments ? i : Math.ceil(i / 2) + 10;
}

/** Включать ли Ризу: есть и поднимает рейтинг (цена отражения при этом +1 ⚡ — см. шапку). */
export function useVestments(intTotal, hasVestments) {
  return !!hasVestments && voltagheistRating(intTotal, { vestments: true }) > voltagheistRating(intTotal);
}

/**
 * Профиль щита на этот бросок.
 * @param {{kind:string}} mark  метка щита-предмета
 * @param {object} caster       техножрец (для Щита — сам носитель)
 * @returns {{rating:number, vestments:boolean}}
 */
export function voltagheistProfile(mark, caster) {
  const intTotal = Number(caster?.system?.characteristics?.int?.total) || 0;
  const vestments = useVestments(intTotal, hasVoltagheistVestments(caster));
  return { rating: voltagheistRating(intTotal, { vestments }), vestments };
}

/**
 * Цена успешного отражения: ⚡ и X Компенсатора.
 * Первое отражение Капеллы («которое и вызвало активацию») — бесплатно.
 */
export function voltagheistBlockCost(mark, { vestments = false } = {}) {
  if (mark?.kind === "chapel" && mark.freeBlock) return { energy: 0, compX: 0, free: true };
  const v = vestments ? 1 : 0;
  return { energy: 1 + v, compX: (mark?.kind === "chapel" ? 1 : 0) + v, free: false };
}

/**
 * Срок Капеллы: «против этой атаки и до начала следующего Хода техножреца».
 *  • жрец в бою — метка боя combatId: щит живёт, пока этот бой есть (снимает
 *    начало его Хода, hooks.mjs); бой удалён — истёк;
 *  • вне боя (или жреца нет в трекере) — oneShot: только «эта атака», щит
 *    уходит после первого отражения; и не дольше Раунда игрового времени
 *    (expiresAt), если первая атака так и не пришла.
 * @param {{combatExists?:(id:string)=>boolean, worldTime?:number}} ctx
 */
export function chapelExpired(mark, { combatExists = () => false, worldTime = 0 } = {}) {
  if (mark?.kind !== "chapel") return false;
  if (mark.combatId) return !combatExists(mark.combatId);
  if (mark.oneShot && !mark.freeBlock) return true;
  return Number.isFinite(mark.expiresAt) && worldTime > mark.expiresAt;
}

/** Метка щита Капеллы при выдаче. */
export function chapelMark(casterUuid, { combatId = "", worldTime = 0 } = {}) {
  return combatId
    ? { kind: "chapel", casterUuid, freeBlock: true, combatId }
    : { kind: "chapel", casterUuid, freeBlock: true, oneShot: true, expiresAt: (Number(worldTime) || 0) + 6 };
}

/** Заряды техножреца. */
export const voltagheistCharges = actor =>
  Math.max(0, Math.min(MAX_CHARGES, Number(actor?.flags?.["warhammer-dbc"]?.[VOLTAGHEIST_CHARGES_FLAG]) || 0));

/** Заряды после успешного отражения: +1 только у Щита, не у Капеллы. */
export function chargesAfterBlock(current, kind) {
  const c = Math.max(0, Number(current) || 0);
  return kind === "shield" ? Math.min(MAX_CHARGES, c + 1) : Math.min(MAX_CHARGES, c);
}

/**
 * Почему чудо Вольтагейст нельзя активировать сейчас, или "".
 * Капелла — только с Щитом в Процессах; Воздаяние — хотя бы 1 заряд.
 */
export function voltagheistActivationBlock(actor, item) {
  if (isVoltagheistChapel(item) && !voltagheistShieldSustained(actor))
    return "Вольтагейст Капелла активируется только с Вольтагейст Щитом в Процессах";
  if (isVoltagheistRetribution(item) && voltagheistCharges(actor) < 1)
    return "Вольтагейст Воздаяние: нет зарядов щита (их даёт Вольтагейст Щит, отражая атаки)";
  return "";
}
