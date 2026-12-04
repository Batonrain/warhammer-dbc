// module/combat/attack-mod-gates.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Запреты стрельбы от модов оружия — одна проверка на окно атаки и на бросок
//  (возврат QA 01.12: окно списывало ОД и лимит атак, а отказ приходил уже из
//  броска, combat/attack.mjs):
//    • Вторичные Триггеры (И-6) — «только в режиме одиночных выстрелов»;
//    • Ствол-рукоятка (core стр. 222) — «только держа оружие в Обратном Хвате»;
//    • Откладывающий Тепловой Банк (И-11) — брошенное при Перегреве оружие
//      1d5+1 Раундов не стреляет.
// ════════════════════════════════════════════════════════════════════════════

import { getActiveMods } from "./weapon-mods.mjs";
import { rofLockReason } from "../rules/weapon-mod-mode.mjs";
import { integratedGripBlock } from "../rules/integrated-gun.mjs";
import { currentMeleeGrip } from "../rules/hands.mjs";
import { weaponHot, HOT_FLAG } from "./plasma-heatsink.mjs";

/** Текст отказа стрелковой атаки этим оружием или "" — стрелять можно. */
export function rangedModGate(actor, item, { profile = null, rofMode = "" } = {}) {
  const lock = rofLockReason(getActiveMods(actor, item, { profile }), rofMode);
  if (lock) return lock;
  const grip = integratedGripBlock(profile, currentMeleeGrip(item));
  if (grip) return grip;
  // Взрыв Сердца Кровавого Черепа (core стр. 243): «если … находится в Ярости, он может за полудействие выпустить».
  if (item?.flags?.["warhammer-dbc"]?.requiresRage && !actor?.system?.inRage)
    return `«${item.name}» — только в Ярости.`;
  if (weaponHot(item?.getFlag?.("warhammer-dbc", HOT_FLAG), globalThis.game?.combat))
    return `«${item.name}» раскалено после Перегрева (Откладывающий Тепловой Банк) — пока не стреляет.`;
  return "";
}
