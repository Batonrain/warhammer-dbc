// module/migrations/dangling-weapon-mods.mjs
// ════════════════════════════════════════════════════════════════════════════
//  QA R4 08.12: моды оружия, оставшиеся на листе после удаления (передачи,
//  продажи) самого оружия, держали installedOn на несуществующий id. Теперь их
//  освобождает хук удаления оружия (hooks.mjs → freeDanglingMods); эта миграция —
//  для уже висящих. Ствол внутри другого оружия (Тандем, Древкопушка, подствольник)
//  свои моды держит — их не трогает (rules/integrated-gun.mjs::danglingModIds).
//  ИДЕМПОТЕНТНА: второй прогон висячих не находит.
// ════════════════════════════════════════════════════════════════════════════

import { freeDanglingMods } from "../combat/integrated-gun.mjs";
import { unlinkedTokens } from "./unlinked-tokens.mjs";

export async function migrateDanglingWeaponMods({ tokensOnly = false } = {}) {
  if (!game.user?.isGM) return { fixed: 0, failed: 0 };
  let fixed = 0, failed = 0;
  const guarded = async (what, actor) => {
    try { fixed += (await freeDanglingMods(actor)).length; }
    catch (e) { failed++; console.error(`Warhammer DBC | Моды без оружия: сбой на «${what}», пропущено:`, e); }
  };
  if (!tokensOnly) for (const actor of game.actors ?? []) await guarded(actor.name, actor);
  for (const { scene, tokenDoc, actor } of unlinkedTokens()) await guarded(`${tokenDoc.name} (${scene.name})`, actor);
  if (fixed || failed) console[failed ? "warn" : "log"]("Warhammer DBC |", `Моды без оружия: освобождено ${fixed}${failed ? `, ${failed} пропущено` : ""}.`);
  return { fixed, failed };
}
