// module/rules/trait-rating-rescale.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Смена рейтинга уже выданной Черты «(X)» двигает её эффекты (core-12 п.3,
//  находка QA 28.11.2026: Страх (X) и Естественная Броня (X) 2→4 оставляли
//  fearRating и armorBonus на 2).
//
//  При ВЫДАЧЕ Черты рейтинг подставляет apps/mechanics.mjs::rescaleTraitByRating
//  (значения, равные базовому рейтингу шаблона, меняются на новый). Здесь — тот
//  же приём на смену поля system.rating у Черты, уже лежащей на акторе: старый
//  рейтинг — база, новый — цель. Отрицательные рейтинги приём не берёт (см.
//  dbc-mechanics, wdbc-vew0) — как и при выдаче.
// ════════════════════════════════════════════════════════════════════════════

import { rescaleTraitByRating } from "../apps/mechanics.mjs";

const OLD_KEY = "whTraitOldRating";

/**
 * Что поменять у Черты при смене рейтинга old → next.
 * @param {{system:object, effects:Iterable<{id?:string,_id?:string,changes:object[]}>}} item
 * @returns {{systemEffects:object|null, effectUpdates:object[]}|null}
 */
export function traitRescaleUpdates(item, oldRating, nextRating) {
  const base = Number(oldRating) || 0;
  const next = Number(nextRating) || 0;
  if (!base || !next || base === next) return null;
  // Foundry v14 держит изменения эффекта в system.changes, старые данные — в changes.
  // В живом v14 элемент изменения несёт обратную ссылку .effect (кольцо для
  // JSON.stringify, QA 28.11) — берём только собственные данные изменения.
  const plainChange = c => {
    const own = typeof c?.toObject === "function" ? c.toObject() : { ...c };
    delete own.effect; delete own.parent;
    return structuredClone(own);
  };
  const effects = [...(item?.effects ?? [])].map(e => ({
    _id: e.id ?? e._id, v14: Array.isArray(e.system?.changes),
    changes: [...(e.system?.changes ?? e.changes ?? [])].map(plainChange)
  }));
  const data = {
    system: { rating: base, effects: item?.system?.effects ? structuredClone(item.system.effects) : null },
    effects: effects.map(e => ({ _id: e._id, changes: structuredClone(e.changes) }))
  };
  const before = JSON.stringify(data);
  rescaleTraitByRating(data, next);
  if (JSON.stringify(data) === before) return null;
  const effectUpdates = data.effects
    .map((e, i) => ({ e, i }))
    .filter(({ e, i }) => JSON.stringify(e.changes) !== JSON.stringify(effects[i].changes))
    .map(({ e, i }) => (effects[i].v14 ? { _id: e._id, "system.changes": e.changes } : { _id: e._id, changes: e.changes }));
  const systemEffects = JSON.stringify(data.system.effects) !== JSON.stringify(item?.system?.effects ?? null)
    ? data.system.effects : null;
  return { systemEffects, effectUpdates };
}

/** Хуки: запомнить старый рейтинг до записи и пересчитать эффекты после. */
export function initTraitRatingRescale() {
  Hooks.on("preUpdateItem", (item, changes, options) => {
    if (item?.type !== "trait" || !item.parent) return;
    const next = foundry.utils.getProperty(changes, "system.rating");
    if (next === undefined || Number(next) === Number(item.system?.rating)) return;
    options[OLD_KEY] = Number(item.system?.rating) || 0;
  });
  Hooks.on("updateItem", async (item, changes, options, userId) => {
    if (options?.[OLD_KEY] === undefined || userId !== game.user?.id) return;
    const upd = traitRescaleUpdates(item, options[OLD_KEY], item.system?.rating);
    if (!upd) return;
    if (upd.systemEffects) await item.update({ "system.effects": upd.systemEffects });
    if (upd.effectUpdates.length) await item.updateEmbeddedDocuments("ActiveEffect", upd.effectUpdates);
  });
}
