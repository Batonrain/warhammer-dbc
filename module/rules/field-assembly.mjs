// module/rules/field-assembly.mjs
// ════════════════════════════════════════════════════════════════════════
//  Field Assembly / Полевая Сборка (Талант Оружейника, core стр. 84): «За
//  полное действие персонаж может пересобрать один пистолет, винтовку или
//  длинную винтовку, поменяв на них штык, прицел или комби-подствольник».
//
//  Обычная установка штыка и прицела — тест Tech-Use+0 / Trade (Weaponsmith)+20
//  (требования модов в паке), то есть не в бою. Поэтому в идущем бою смена
//  штыка/прицела на пистолете или ручном оружии разрешена только с Талантом и
//  стоит полное действие (2 ОД) — одно на оружие за Ход: снять старый прицел и
//  поставить новый — одна пересборка. Вне боя ничего не меняется.
//
//  Комби-подствольник и штык встраиваются кнопкой мода «Встроить/Извлечь»
//  (combat/integrated-gun.mjs) через этот же шлюз. Перезарядка подствольника
//  за полное действие — вручную (обычная перезарядка профиля по его Rld).
// ════════════════════════════════════════════════════════════════════════

import { itemHasName } from "./predicates.mjs";

export const FIELD_ASSEMBLY_AP = 2;
/** Метка оружия: в этом Ходу уже пересобрано (combatId/round/turn). */
export const FIELD_ASSEMBLY_FLAG = "fieldAssembly";

export const hasFieldAssembly = actor =>
  [...(actor?.items ?? [])].some(i => i?.type === "talent" && (itemHasName(i, "Field Assembly") || itemHasName(i, "Полевая Сборка")));

/** Штык или прицел (модгруппы паков weapon-mods: «sights», штыки в «melee»). */
export function fieldSwapMod(mod) {
  if (mod?.type !== "weaponMod") return false;
  // Мод Комби: подствольник встраивается кнопкой «Встроить» (rules/integrated-gun.mjs) — та же пересборка.
  if (mod.system?.effects?.integratesWeapon === "combi") return true;
  const g = mod.system?.modGroup;
  if (g === "sights") return true;
  return g === "melee" && /bayonet|штык/i.test(String(mod.name ?? ""));
}

/** Пистолет, винтовка или длинная винтовка (класс «Ручное» — с longRifle и без). */
export const fieldSwapHost = weapon =>
  weapon?.type === "weapon" && ["pistol", "basic"].includes(weapon.system?.weaponClass);

const sameTurn = (a, b) => !!a && !!b && a.combatId === b.combatId && a.round === b.round && a.turn === b.turn;

/**
 * Что делать со сменой мода в бою.
 * @param {{inCombat:boolean, hasTalent:boolean, mod:object, host:object|null, turn?:object|null}} p
 *   turn — {combatId, round, turn} текущего Хода; метка оружия — host.flags[FIELD_ASSEMBLY_FLAG]
 * @returns {{applies:boolean, allowed?:boolean, cost?:number, reason?:string}}
 */
export function fieldAssemblyVerdict({ inCombat, hasTalent, mod, host, turn = null }) {
  if (!inCombat || !host || !fieldSwapMod(mod) || !fieldSwapHost(host)) return { applies: false };
  const word = mod.system?.modGroup === "sights" ? "прицел" : mod.system?.effects?.integratesWeapon === "combi" ? "подствольник" : "штык";
  if (!hasTalent) {
    return { applies: true, allowed: false,
      reason: `В бою сменить ${word} на «${host.name}» можно только с Талантом «Полевая Сборка» (полное действие). Вне боя — обычной установкой.` };
  }
  const paid = sameTurn(host.flags?.["warhammer-dbc"]?.[FIELD_ASSEMBLY_FLAG], turn);
  return { applies: true, allowed: true, cost: paid ? 0 : FIELD_ASSEMBLY_AP };
}
