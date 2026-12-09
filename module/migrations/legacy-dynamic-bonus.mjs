// module/migrations/legacy-dynamic-bonus.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Бонус Оружия Наследия «+½Inf.b(окр.▲) к Dmg и Pen» — теперь в атаке, а не
//  в профиле (core-8 п.2.1, книга стр. 426).
//
//  ЧТО СЛУЧИЛОСЬ. Раньше бонус записывался в system.damage/penetration один
//  раз при Возвышении (system.legacy.bonus — сколько записано) и дальше не
//  менялся, хотя Бесчестие владельца росло; «Перебор» доплачивал его разово,
//  а временный 2×Inf.b до урона не доходил вовсе. Теперь атака сама прибавляет
//  rules/legacy-weapon.mjs::legacyAttackBonus от ТЕКУЩЕГО Inf.b.
//
//  ЧТО ДЕЛАЕТ. У уже возвышенного оружия снимает записанный бонус из профиля
//  (урон и Pen минус legacy.bonus) и обнуляет legacy.bonus — иначе бонус
//  сложился бы дважды. ИДЕМПОТЕНТНА: legacy.bonus 0 — делать нечего. Оружие
//  на акторах, в мире (вкладка Предметы) и у несвязанных токенов.
// ════════════════════════════════════════════════════════════════════════════

import { addFlatDamage } from "../constants/demon-weapon.mjs";
import { deltaOwnedItems, unlinkedTokens } from "./unlinked-tokens.mjs";

/** Правка одного оружия или null, если трогать нечего. Чистая — для теста. */
export function legacyUnbakeUpdate(item) {
  const sys = item?.system ?? {};
  const L = sys.legacy ?? {};
  const baked = Number(L.bonus) || 0;
  if (item?.type !== "weapon" || !L.active || !baked) return null;
  return {
    "system.damage": addFlatDamage(String(sys.damage ?? "").replace(/−/g, "-"), -baked),
    "system.penetration": (Number(sys.penetration) || 0) - baked,
    "system.legacy.bonus": 0
  };
}

async function migrateItems(items) {
  let n = 0;
  for (const item of items ?? []) {
    const upd = legacyUnbakeUpdate(item);
    if (!upd) continue;
    await item.update(upd);
    n++;
  }
  return n;
}

export async function migrateLegacyDynamicBonus({ tokensOnly = false } = {}) {
  if (!game.user?.isGM) { ui.notifications?.warn("Оружие Наследия: только для ГМа."); return; }
  let fixed = 0, failed = 0;
  const guarded = async (what, fn) => {
    try { fixed += await fn(); }
    catch (e) { failed++; console.error(`Warhammer DBC | Оружие Наследия: сбой на «${what}», пропущено:`, e); }
  };
  if (!tokensOnly) {
    await guarded("предметы мира", () => migrateItems(game.items));
    for (const actor of game.actors ?? []) await guarded(actor.name, () => migrateItems(actor.items));
  }
  // Несвязанный токен — только предметы его дельты: унаследованные прошли с базовым актором.
  for (const { scene, tokenDoc } of unlinkedTokens()) {
    await guarded(`${tokenDoc.name} (${scene.name})`, () => migrateItems(deltaOwnedItems(tokenDoc)));
  }
  const msg = `Оружие Наследия: бонус Бесчестия перенесён из профиля в атаку у ${fixed} оружия${failed ? `; ${failed} пропущено из-за ошибок — повторится при следующей загрузке мира` : ""}.`;
  console[failed ? "warn" : "log"]("Warhammer DBC |", msg);
  if (fixed || failed) ui.notifications?.[failed ? "warn" : "info"]("Warhammer DBC: " + msg);
  return { fixed, failed };
}
