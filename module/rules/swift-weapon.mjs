// module/rules/swift-weapon.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Быстрая и Молниеносная Атака — «только одним оружием в Ход» (core-12-m
//  п.10, constants/combat.mjs: «Swift Attack или этот»). Метка на акторе —
//  Ход (rules/cooldown.mjs::turnValue) и оружие, которым приём уже сделан:
//  flags.warhammer-dbc.swiftWeapon = { combatId, turn, itemId }. Тем же
//  оружием — сколько угодно (ОД и так ограничивают), другим — нет. Вне боя
//  Ходов нет — ограничения тоже.
// ════════════════════════════════════════════════════════════════════════════

import { turnValue } from "./cooldown.mjs";

export const SWIFT_WEAPON_FLAG = "swiftWeapon";

/** Почему приём этим оружием сейчас нельзя: строка или "". */
export function swiftWeaponBlock(actor, itemId, combat = globalThis.game?.combat) {
  if (!combat || !itemId) return "";
  const mark = actor?.getFlag?.("warhammer-dbc", SWIFT_WEAPON_FLAG);
  if (!mark || mark.combatId !== combat.id || mark.turn !== turnValue(combat, actor)) return "";
  return mark.itemId && mark.itemId !== itemId
    ? "Быстрая/Молниеносная Атака в этот Ход уже сделана другим оружием — только одним оружием в Ход."
    : "";
}

/** Отметить приём этим оружием в текущем Ходу. */
export async function markSwiftWeapon(actor, itemId, combat = globalThis.game?.combat) {
  if (!combat || !itemId || !actor?.setFlag) return;
  await actor.setFlag("warhammer-dbc", SWIFT_WEAPON_FLAG, { combatId: combat.id, turn: turnValue(combat, actor), itemId });
}
