// module/rules/brotherhood-arms.mjs
// ════════════════════════════════════════════════════════════════════════
//  Дар Одержимого «Братство» (корбук, «Одержимый», стр. 131–132): «Одержимый
//  отращивает дополнительную пару рук (и Трейт Multiple Arms+2), но эти руки
//  используют WS, BS, S и A демона, а не хоста».
//
//  Руки и +1 Атака уже есть (rules/hands.mjs::brotherhoodArms). Здесь —
//  характеристики демона для действия «рукой демона»: галочка в окне теста
//  или атаки (askOnly — какой рукой бьёт, знает только игрок). Тест получает
//  разницу «демон − хост» по WS/BS/S/A — тот же итог, что подмена
//  характеристики (приём Подмены Двойного Духа, rules/twin-spirit.mjs).
//  Урон рукопашной рукой демона — с S.b демона: id правила читает окно атаки
//  (sheets/attack/form.mjs), подставляет S.b combat/attack.mjs.
//
//  Нужен связанный лист демона (system.possession.demonUuid, кнопка
//  «Лист демона» вкладки Одержимости): без него чисел демона нет — галочки нет.
//  Оружие Daemonic Armament в руках демона — за столом.
// ════════════════════════════════════════════════════════════════════════

import { manifestedGift, itemHasName } from "./predicates.mjs";
import { twinDemonOf } from "./twin-spirit.mjs";

/** id правила-галочки «рукой демона» — по нему окно атаки узнаёт выбор. */
export const BROTHERHOOD_ARM_RULE = "possession.brotherhood.demonArm";

const CHARS = ["ws", "bs", "s", "ag"];
const LABEL = { ws: "WS", bs: "BS", s: "S", ag: "A" };
const num = v => Number(v) || 0;
const total = (a, k) => num(a?.system?.characteristics?.[k]?.total);
const bonus = (a, k) => {
  const b = a?.system?.characteristics?.[k]?.bonus;
  return b !== null && b !== "" && Number.isFinite(Number(b)) ? Number(b) : Math.floor(total(a, k) / 10);
};

/** Дар «Братство» действует: Дар взят, демон проявлен, Дар проявлен. */
export function brotherhoodActive(actor) {
  if (!actor?.system?.possession?.manifested) return false;
  const has = [...(actor?.items ?? [])].some(i => i?.type === "talent" && itemHasName(i, "Brotherhood"));
  return has && manifestedGift(actor, "Братство");
}

/** Лист демона, когда Братство действует; иначе null. */
export function brotherhoodDemon(actor, resolve) {
  if (!brotherhoodActive(actor)) return null;
  return (resolve ? twinDemonOf(actor, resolve) : twinDemonOf(actor)) ?? null;
}

/**
 * S.b для рукопашного урона рукой демона; null — Братства или демона нет
 * (тогда урон считается как обычно, со своим S.b).
 */
export function brotherhoodArmSb(actor, resolve) {
  const demon = brotherhoodDemon(actor, resolve);
  return demon ? bonus(demon, "s") : null;
}

/**
 * Источник правил: галочка «рукой демона» в тесте/атаке на WS, BS, S или A.
 * Разница с хостом может быть и минусом — выбор игрока, какой рукой действовать.
 * Подмена Двойного Духа (галочки swapWs/swapBs) уже дала демоническое WS/BS —
 * второй раз разницу не прибавляем.
 */
export function brotherhoodArmRules(actor, ctx = {}, resolve) {
  const ch = String(ctx?.char ?? "").toLowerCase();
  if (!CHARS.includes(ch)) return [];
  const demon = brotherhoodDemon(actor, resolve);
  if (!demon) return [];
  const p = actor.system.possession;
  const swapped = (ch === "ws" && p.swapWs) || (ch === "bs" && p.swapBs);
  const delta = swapped ? 0 : total(demon, ch) - total(actor, ch);
  const melee = ctx?.kind === "attack" && !!ctx?.isMelee;
  const sbDelta = melee ? bonus(demon, "s") - bonus(actor, "s") : 0;
  if (!delta && !sbDelta) return [];
  const L = LABEL[ch];
  const parts = [swapped ? `${L} демона уже подменён` : `${L} демона ${total(demon, ch)} вместо ${total(actor, ch)}`];
  if (melee) parts.push(`урон с S.b демона ${bonus(demon, "s")}`);
  return [{ id: BROTHERHOOD_ARM_RULE, label: "Братство: рукой демона", when: {},
    effects: [{ kind: "rollBonus", target: "all", value: delta, askOnly: true,
      label: `Братство: рукой демона (${parts.join(", ")})` }] }];
}
