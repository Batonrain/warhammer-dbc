// module/migrations/granted-power-costs.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Выданные архетипом психосилы и техночудеса: цена 0 уже созданным (t qcvh).
//
//  ЧТО СЛУЧИЛОСЬ. «500хр на Психосилы» Чародея (и ещё пяти архетипов) клали на
//  лист копию с книжной ценой, а статьи «На психосилы»/«На техночудеса» её
//  складывали: бесплатная сила списывала до 1250 опыта. Новым выдачам цену
//  обнуляет apps/mechanics.mjs, у прежних персонажей она лежит на листе.
//
//  ЧТО ДЕЛАЕТ. Ставит system.cost = 0 силе с меткой grantedByItem, чей источник
//  лежит на том же листе. Без источника (силу перетащили с чужого листа вместе с
//  меткой) и без метки выданную от купленной не отличить — такие не трогает.
//  Плату за Руну Сигиллитов (runeLearnCost) не трогает: её заплатил игрок.
//  ИДЕМПОТЕНТНА: обнулённая сила в отбор не попадает.
// ════════════════════════════════════════════════════════════════════════════

import { deltaOwnedItems, unlinkedTokens } from "./unlinked-tokens.mjs";
import { isGrantedPower } from "../rules/granted-powers.mjs";

const NS = "warhammer-dbc";

/**
 * Правки цен для предметов `items`. Источник выдачи ищется в `owned` — всём
 * листе: у несвязанного токена в дельте лежит сила, а архетип унаследован.
 */
export function grantedPowerCostUpdates(items, owned = items) {
  const ids = new Set([...(owned ?? [])].map(i => i.id));
  return [...(items ?? [])]
    .filter(i => isGrantedPower(i) && Number(i.system?.cost) > 0 && ids.has(i.flags[NS].grantedByItem))
    .map(i => ({ _id: i.id, "system.cost": 0 }));
}

async function migrateOne(actor, items = actor.items) {
  const updates = grantedPowerCostUpdates(items, actor.items);
  if (updates.length) await actor.updateEmbeddedDocuments("Item", updates);
  return updates.length;
}

export async function migrateGrantedPowerCosts({ tokensOnly = false } = {}) {
  if (!game.user?.isGM) { ui.notifications?.warn("Цены выданных сил: только для ГМа."); return; }
  let updated = 0, failed = 0;
  const guarded = async (what, fn) => {
    try { updated += await fn(); }
    catch (e) { failed++; console.error(`Warhammer DBC | Цены выданных сил: сбой на «${what}», пропущено:`, e); }
  };
  if (!tokensOnly) for (const actor of game.actors ?? []) await guarded(actor.name, () => migrateOne(actor));
  for (const { scene, tokenDoc, actor } of unlinkedTokens()) {
    await guarded(`${tokenDoc.name} (${scene.name})`, () => migrateOne(actor, deltaOwnedItems(tokenDoc)));
  }
  const msg = `Психосилы и техночудеса, выданные архетипом, больше не списывают опыт — исправлено: ${updated}${failed ? `; ${failed} пропущено из-за ошибок — повторится при следующей загрузке мира` : ""}.`;
  console[failed ? "warn" : "log"]("Warhammer DBC |", msg);
  if (updated || failed) ui.notifications?.[failed ? "warn" : "info"]("Warhammer DBC: " + msg);
  return { updated, failed };
}
