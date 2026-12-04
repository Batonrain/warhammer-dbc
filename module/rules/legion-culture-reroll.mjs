// module/rules/legion-culture-reroll.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Переброс Культуры Легиона «раз за сцену или бой» (core-11 п.4.2, Основная
//  книга, «Черты Легионов» стр. 489–506). Сами перебросы — правила
//  rules/library/legion-cultures.mjs (rollMode с effect.limit, как Охотники на
//  Ангелов); здесь ограничитель: один переброс Культуры на сцену, метка на
//  акторе (rules/cooldown.mjs, usageLimits.<ключ>, сбрасывает «Новая сцена»).
//  Тратится на подтверждении броска — combat/angel-hunters.mjs::commitRerollUse.
// ════════════════════════════════════════════════════════════════════════════

import { registerRerollLimiter } from "./roll-mods.mjs";
import { isThrottleReady, markThrottleUsed } from "./cooldown.mjs";

import { LEGION_CULTURE_LIMIT, LEGION_CULTURE_USAGE } from "./legion-culture-keys.mjs";

export { LEGION_CULTURE_LIMIT, LEGION_CULTURE_USAGE };

/** Чьим перебросом пользуется актор — только своим, если ещё не потрачен в этой сцене. */
export function legionCultureRerollSource(actor) {
  if (!actor || !isThrottleReady(actor, LEGION_CULTURE_USAGE, "scene")) return null;
  return { uuid: actor.uuid ?? "", name: actor.name ?? "", borrowed: false };
}

registerRerollLimiter(LEGION_CULTURE_LIMIT, legionCultureRerollSource);

/** Отметить переброс Культуры потраченным до конца сцены. */
export async function spendLegionCultureReroll(actor) {
  if (actor) await markThrottleUsed(actor, LEGION_CULTURE_USAGE, "scene");
}
