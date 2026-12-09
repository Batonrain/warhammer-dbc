// module/migrations/integral-weapon-mods.mjs
// ════════════════════════════════════════════════════════════════════════════
//  595-r0 (возврат QA 01.12.2026): встроенные моды у УЖЕ купленного оружия.
//
//  ЧТО СЛУЧИЛОСЬ. Встроенный мод (Оптический Прицел Игловинтовки и т.п.)
//  выдавался, но оружие, попавшее к актору не надетым (покупка, перенос,
//  выдача в рюкзак), тут же его теряло: syncGrantedEquipment снимал выдачи
//  неактивного источника. Сама выдача уже починена (isIntegralWeaponPart в
//  apps/mechanics.mjs), а потерянные моды сами не вернутся — запись в
//  mechanicsApplied стоит, повторной выдачи не будет.
//
//  ЧТО ДЕЛАЕТ. Каждому оружию со встроенными модами — syncGrantedEquipment:
//  он досоздаёт только недостающие (по equipEntryId), так что ИДЕМПОТЕНТНА.
// ════════════════════════════════════════════════════════════════════════════

import { getItemMechanics, isIntegralWeaponPart, syncGrantedEquipment } from "../apps/mechanics.mjs";
import { unlinkedTokens } from "./unlinked-tokens.mjs";

/** Есть ли у оружия встроенные части в Механике (в любой И-группе). Чистая функция. */
export function hasIntegralParts(item, groups = getItemMechanics(item)) {
  if (item?.type !== "weapon") return false;
  const walk = entries => (entries || []).some(e =>
    (e.kind === "group" && e.group && e.group.operator !== "OR" && walk(e.group.entries))
    || (e.kind === "equipment" && isIntegralWeaponPart(e, item)));
  return (groups || []).some(g => g.operator !== "OR" && walk(g.entries));
}

async function migrateOneActor(actor) {
  let n = 0;
  for (const item of [...(actor.items ?? [])]) {
    if (!hasIntegralParts(item)) continue;
    const before = actor.items.size ?? actor.items.length;
    await syncGrantedEquipment(item);
    if ((actor.items.size ?? actor.items.length) !== before) n++;
  }
  return n;
}

export async function migrateIntegralWeaponMods({ tokensOnly = false } = {}) {
  if (!game.user?.isGM) return { fixed: 0, failed: 0 };
  let fixed = 0, failed = 0;
  const guarded = async (what, fn) => {
    try { fixed += await fn(); }
    catch (e) { failed++; console.error(`Warhammer DBC | Встроенные моды оружия: сбой на «${what}», пропущено:`, e); }
  };
  if (!tokensOnly) for (const actor of game.actors ?? []) await guarded(actor.name, () => migrateOneActor(actor));
  for (const { scene, tokenDoc, actor } of unlinkedTokens()) await guarded(`${tokenDoc.name} (${scene.name})`, () => migrateOneActor(actor));
  if (fixed || failed) console[failed ? "warn" : "log"]("Warhammer DBC |", `Встроенные моды: возвращены на ${fixed} стволов${failed ? `, ${failed} пропущено` : ""}.`);
  return { fixed, failed };
}
