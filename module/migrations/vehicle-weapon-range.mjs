// module/migrations/vehicle-weapon-range.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Дальность встроенных орудий техники (Sahara «30», найдено в PR #595).
//
//  ЧТО СЛУЧИЛОСЬ. У 90 орудий, встроенных в акторы техники компендиума
//  (packs-src/vehicles/**, items[]), Rng стоял ровно вдвое меньше книжного:
//  Волькитовый Разрядник Триароса 75 вместо 150 (Книга Машин стр. 78),
//  Сотрясатель 3500 вместо 7000. Библиотека vehicle-weapons с книгой сходится.
//  Пак исправлен; машины, уже перетащенные в мир, — снимки старого пака.
//
//  ЧТО ДЕЛАЕТ. Орудию на актор-технике, чьё имя есть в библиотеке
//  vehicle-weapons и чья дальность ровно вдвое меньше библиотечной, ставит
//  библиотечную. ИДЕМПОТЕНТНА: после правки дальности равны. Иные расхождения
//  (ручная правка ГМа, другие числа) не трогает.
// ════════════════════════════════════════════════════════════════════════════

import { deltaOwnedItems, unlinkedTokens } from "./unlinked-tokens.mjs";

/** Правка одного орудия или null. Чистая — для теста. libByName: имя (нижний регистр) → range. */
export function vehicleWeaponRangeUpdate(item, libByName) {
  if (item?.type !== "weapon") return null;
  const lib = Number(libByName.get(String(item.name ?? "").trim().toLowerCase())) || 0;
  const own = Number(item.system?.range) || 0;
  if (!lib || !own || own * 2 !== lib) return null;
  return { _id: item.id, "system.range": lib };
}

async function migrateOne(owner, items, lib) {
  const updates = [...(items ?? [])].map(i => vehicleWeaponRangeUpdate(i, lib)).filter(Boolean);
  if (!updates.length) return 0;
  await owner.updateEmbeddedDocuments("Item", updates);
  return updates.length;
}

export async function migrateVehicleWeaponRange({ tokensOnly = false } = {}) {
  if (!game.user?.isGM) { ui.notifications?.warn("Дальность орудий техники: только для ГМа."); return; }
  const pack = game.packs?.get("warhammer-dbc.vehicle-weapons");
  const docs = pack ? await pack.getDocuments() : [];
  const lib = new Map(docs.filter(d => d.type === "weapon").map(d => [d.name.trim().toLowerCase(), Number(d.system?.range) || 0]));
  if (!lib.size) return { fixed: 0, failed: 0 };
  let fixed = 0, failed = 0;
  const guarded = async (what, fn) => {
    try { fixed += await fn(); }
    catch (e) { failed++; console.error(`Warhammer DBC | Дальность орудий техники: сбой на «${what}», пропущено:`, e); }
  };
  if (!tokensOnly) {
    for (const actor of game.actors ?? []) {
      if (actor.type !== "vehicle") continue;
      await guarded(actor.name, () => migrateOne(actor, actor.items, lib));
    }
  }
  for (const { scene, tokenDoc, actor } of unlinkedTokens()) {
    if (actor?.type !== "vehicle") continue;
    await guarded(`${tokenDoc.name} (${scene.name})`, () => migrateOne(actor, deltaOwnedItems(tokenDoc), lib));
  }
  const msg = `Дальность орудий техники: исправлено по книге у ${fixed} орудий${failed ? `; ${failed} пропущено из-за ошибок — повторится при следующей загрузке мира` : ""}.`;
  console[failed ? "warn" : "log"]("Warhammer DBC |", msg);
  if (fixed || failed) ui.notifications?.[failed ? "warn" : "info"]("Warhammer DBC: " + msg);
  return { fixed, failed };
}
